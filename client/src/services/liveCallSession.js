/**
 * ============================================================================
 * AutomateMind Voice Platform - Live Real-Time Call Session Client
 * ============================================================================
 * 
 * Purpose:
 *   Manages the client-side bidirectional audio session with the Gemini Live engine:
 *     1. Microphone Capture & Hardware Downsampling:
 *        Captures browser mic audio (typically 44.1kHz or 48kHz Float32) and
 *        downsamples it to 16kHz Linear PCM16 before streaming to server.
 *     2. WebSocket Audio Streaming: Transmits raw PCM16 base64 packets.
 *     3. Low-Latency Response Playback: Queues and plays incoming Gemini speech
 *        chunks with precise Web Audio API timing and zero gap clicking.
 *     4. Instant Barge-In / Interruption Flushing:
 *        When the user speaks or the server detects interruption, all queued
 *        audio sources are stopped instantly.
 *     5. Telecom Audio Ambience & Hangup Chimes: Synchronizes office ambience
 *        and call-drop tone sequences.
 * 
 * Architecture Role: Real-Time Audio Streaming Client & DSP Driver (Service Layer)
 */

import { buildDspChain, realOfficeAmbience } from './voiceEngine';
import { playCallDropTone } from './telecomAudio';
import { WS_BASE_URL } from '../config/api';

/**
 * Resamples browser Float32 audio samples to 16kHz 16-bit Signed Integer PCM.
 * 
 * @param {Float32Array} float32Array - Raw microphone samples (-1.0 to +1.0)
 * @param {number} inputSampleRate - Current AudioContext hardware sample rate
 * @param {number} targetSampleRate - Desired output sample rate (16000 Hz)
 * @returns {Int16Array} 16-bit PCM integer buffer
 */
function downsampleTo16kHzPCM(float32Array, inputSampleRate, targetSampleRate = 16000) {
  if (inputSampleRate === targetSampleRate) {
    const pcm16 = new Int16Array(float32Array.length);
    for (let i = 0; i < float32Array.length; i++) {
      const s = Math.max(-1, Math.min(1, float32Array[i]));
      pcm16[i] = s < 0 ? s * 0x8000 : s * 0x7fff;
    }
    return pcm16;
  }

  const ratio = inputSampleRate / targetSampleRate;
  const newLength = Math.round(float32Array.length / ratio);
  const pcm16 = new Int16Array(newLength);

  for (let i = 0; i < newLength; i++) {
    const srcIndex = Math.min(Math.floor(i * ratio), float32Array.length - 1);
    const s = Math.max(-1, Math.min(1, float32Array[srcIndex]));
    pcm16[i] = s < 0 ? s * 0x8000 : s * 0x7fff;
  }
  return pcm16;
}

/**
 * Encodes an ArrayBuffer or TypedArray into a standard Base64 string.
 */
function arrayBufferToBase64(buffer) {
  let binary = '';
  const bytes = new Uint8Array(buffer);
  const len = bytes.byteLength;
  for (let i = 0; i < len; i++) {
    binary += String.fromCharCode(bytes[i]);
  }
  return window.btoa(binary);
}

/**
 * Decodes a Base64 string into 16-bit PCM samples.
 */
function base64ToInt16Array(base64) {
  const binaryString = window.atob(base64);
  const len = binaryString.length;
  const bytes = new Uint8Array(len);
  for (let i = 0; i < len; i++) {
    bytes[i] = binaryString.charCodeAt(i);
  }
  return new Int16Array(bytes.buffer);
}

export class LiveCallSession {
  constructor(options = {}) {
    this.siteId = options.siteId || 'default';
    this.token = options.token || '';
    this.host = options.host || '';
    this.dspSettings = options.dsp || null;
    this.onStateChange = options.onStateChange || (() => {});
    this.onVolumeChange = options.onVolumeChange || (() => {});
    this.onLeadCaptured = options.onLeadCaptured || (() => {});
    this.onSilenceCheckin = options.onSilenceCheckin || (() => {});
    this.onError = options.onError || (() => {});

    this.state = 'idle'; // idle | requesting_microphone | connecting | listening | speaking | ending | error
    this.ws = null;
    this.audioInputCtx = null;
    this.audioOutputCtx = null;
    this.micStream = null;
    this.micSource = null;
    this.processor = null;
    this.workletNode = null;
    this.silentGain = null;
    this.usingAudioWorklet = false;
    this.scheduledSources = [];
    this.nextAudioTime = 0;
    this.dspChain = null;
    this.isEnding = false;
    this.isMuted = false;

    // Client-side silence fallback watchdog
    this.silenceTimeoutMs = 2500;
    this.silenceTimer = null;
    this.silenceStrikeCount = 0;

    // Graceful closing turn tracking (waits for full speech drain + 1.5s pause + telecom tone)
    this.isClosingCallPending = false;
    this.isClosingStreamCompleted = false;
    this.closingHangupScheduled = false;
  }

  _scheduleGracefulHangup() {
    if (this.closingHangupScheduled || this.isEnding) return;
    this.closingHangupScheduled = true;
    this._disarmClientSilenceWatchdog();
    this.setState('ending');

    // 1.5-second natural trailing pause after speech completely finishes
    setTimeout(async () => {
      if (this.state === 'idle') return;

      if (this.audioOutputCtx && this.audioOutputCtx.state !== 'closed') {
        try {
          await playCallDropTone(this.audioOutputCtx, 0.6);
        } catch {
          // AudioContext might already be closing
        }
      }

      this.endCall(false);
    }, 1500);
  }

  _armClientSilenceWatchdog() {
    if (this.silenceTimer) return;
    if (this.state !== 'listening' || this.isEnding || !this.ws || this.ws.readyState !== WebSocket.OPEN) return;

    this.silenceTimer = setTimeout(() => {
      this.silenceTimer = null;
      if (this.state === 'listening' && !this.isEnding && this.ws && this.ws.readyState === WebSocket.OPEN) {
        this.silenceStrikeCount += 1;
        this.ws.send(
          JSON.stringify({
            type: 'silence_followup',
            strike: this.silenceStrikeCount,
          })
        );
      }
    }, this.silenceTimeoutMs);
  }

  _disarmClientSilenceWatchdog() {
    if (this.silenceTimer) {
      clearTimeout(this.silenceTimer);
      this.silenceTimer = null;
    }
  }

  setMuted(muted) {
    this.isMuted = Boolean(muted);
    if (this.micStream) {
      for (const track of this.micStream.getAudioTracks()) {
        track.enabled = !this.isMuted;
      }
    }
    if (this.isMuted) {
      this.onVolumeChange(0);
    }
  }

  setState(newState, meta = {}) {
    if (this.state === newState) return;
    this.state = newState;
    this.onStateChange(newState, meta);
  }

  async start() {
    if (this.state !== 'idle') return;
    this.isEnding = false;
    this.setState('requesting_microphone');

    try {
      // 1. Request microphone access
      this.micStream = await navigator.mediaDevices.getUserMedia({
        audio: {
          echoCancellation: true,
          noiseSuppression: true,
          autoGainControl: true,
          channelCount: 1,
        },
      });

      this.setState('connecting');

      // 2. Initialize Audio Contexts
      const AudioCtxClass = window.AudioContext || window.webkitAudioContext;
      try {
        this.audioInputCtx = new AudioCtxClass({ sampleRate: 16000 });
      } catch (e) {
        this.audioInputCtx = new AudioCtxClass();
      }
      this.audioOutputCtx = new AudioCtxClass({ sampleRate: 24000 });

      if (this.audioInputCtx.state === 'suspended') await this.audioInputCtx.resume();
      if (this.audioOutputCtx.state === 'suspended') await this.audioOutputCtx.resume();

      // 3. Connect output DSP equalizer chain
      this.dspChain = buildDspChain(this.audioOutputCtx, this.dspSettings || {});
      this.dspChain.outputNode.connect(this.audioOutputCtx.destination);

      // 4. Connect WebSocket to live engine (supporting decoupled backend gateway)
      let wsEndpoint = WS_BASE_URL;
      if (this.host && this.host.includes('://')) {
        wsEndpoint = this.host.replace(/^http:/, 'ws:').replace(/^https:/, 'wss:');
      } else if (this.host) {
        const wsProtocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
        wsEndpoint = `${wsProtocol}//${this.host}`;
      }
      const wsUrl = `${wsEndpoint}/ws/live?siteId=${encodeURIComponent(this.siteId)}&token=${encodeURIComponent(this.token)}`;

      this.ws = new WebSocket(wsUrl);

      this.ws.onopen = () => {
        this._startMicStreaming();
      };

      this.ws.onmessage = (event) => {
        this._handleServerMessage(event.data);
      };

      this.ws.onerror = (err) => {
        console.error('[LiveCallSession] WebSocket error:', err);
        this.onError('Live WebSocket connection encountered an error');
      };

      this.ws.onclose = (evt) => {
        if (evt && evt.code === 4001) {
          this.setState('error', { error: 'Session authorization expired or invalid. Please retry.' });
          this.onError('Session authorization expired or invalid (4001).');
        }
        if (!this.isEnding) {
          this.endCall();
        }
      };
    } catch (err) {
      console.error('[LiveCallSession] Failed to start live call:', err);
      const isPerm =
        err?.name === 'NotAllowedError' ||
        err?.name === 'PermissionDeniedError' ||
        String(err?.message || '').toLowerCase().includes('permission');
      const friendlyMsg = isPerm
        ? 'Microphone permission denied. Please enable microphone access in browser settings.'
        : (err?.message || 'Microphone access denied or audio error');
      this.setState('error', { error: friendlyMsg });
      this.onError(friendlyMsg);
      this.endCall();
    }
  }

  _sendPcmChunk(pcm16Buffer, rms) {
    if (this.state === 'ending' || this.isEnding) return;
    if (!this.ws || this.ws.readyState !== WebSocket.OPEN) return;

    if (this.isMuted) {
      this.onVolumeChange(0);
      return;
    }

    const volume = Math.min(100, Math.round(rms * 160));
    this.onVolumeChange(volume);

    const isSpeaking = !this.isMuted && rms >= 0.012;
    if (isSpeaking) {
      this._disarmClientSilenceWatchdog();
      this.silenceStrikeCount = 0;
    } else if (this.state === 'listening' && !this.isMuted) {
      this._armClientSilenceWatchdog();
    }

    const base64Chunk = arrayBufferToBase64(pcm16Buffer);
    this.ws.send(
      JSON.stringify({
        type: 'audio_chunk',
        audio: base64Chunk,
        isSpeaking,
        volume,
        rms: Number(rms.toFixed(5)),
      })
    );
  }

  async _startMicStreaming() {
    if (!this.audioInputCtx || !this.micStream) return;

    try {
      if (this.audioInputCtx.state === 'suspended') {
        await this.audioInputCtx.resume();
      }
    } catch {}

    this.micSource = this.audioInputCtx.createMediaStreamSource(this.micStream);

    // Preferred path: off-main-thread AudioWorklet for glitch-free mobile audio
    if (this.audioInputCtx.audioWorklet && typeof window.AudioWorkletNode !== 'undefined') {
      try {
        await this.audioInputCtx.audioWorklet.addModule('/audio/pcm-worklet.js');
        if (this.isEnding || !this.audioInputCtx || this.audioInputCtx.state === 'closed') return;

        const workletNode = new window.AudioWorkletNode(this.audioInputCtx, 'pcm16-downsample-processor', {
          numberOfInputs: 1,
          numberOfOutputs: 1,
          channelCount: 1,
        });

        workletNode.port.onmessage = (event) => {
          const payload = event.data;
          if (!payload || !payload.pcm16) return;
          this._sendPcmChunk(payload.pcm16, payload.rms || 0);
        };

        // Route through a zero-gain node so worklet stays active without mic loopback
        this.silentGain = this.audioInputCtx.createGain();
        this.silentGain.gain.value = 0;

        this.micSource.connect(workletNode);
        workletNode.connect(this.silentGain);
        this.silentGain.connect(this.audioInputCtx.destination);
        this.workletNode = workletNode;
        this.usingAudioWorklet = true;
        return;
      } catch (workletErr) {
        console.warn('[LiveCallSession] AudioWorklet unavailable, falling back to ScriptProcessor:', workletErr?.message || workletErr);
      }
    }

    // Fallback path: ScriptProcessorNode for older browsers
    const bufferSize = 2048;
    this.processor = this.audioInputCtx.createScriptProcessor(bufferSize, 1, 1);
    this.usingAudioWorklet = false;

    this.processor.onaudioprocess = (e) => {
      const inputData = e.inputBuffer.getChannelData(0);
      let sum = 0;
      for (let i = 0; i < inputData.length; i++) {
        sum += inputData[i] * inputData[i];
      }
      const rms = Math.sqrt(sum / inputData.length);
      const pcm16 = downsampleTo16kHzPCM(inputData, this.audioInputCtx.sampleRate, 16000);
      this._sendPcmChunk(pcm16.buffer, rms);
    };

    this.micSource.connect(this.processor);
    this.processor.connect(this.audioInputCtx.destination);
  }

  _handleServerMessage(rawMessage) {
    try {
      const data = JSON.parse(rawMessage);

      if (data.type === 'ready') {
        if (data.silenceTimeoutSeconds) {
          this.silenceTimeoutMs = Math.max(1500, Number(data.silenceTimeoutSeconds) * 1000);
        }
        this.setState('listening', {
          ready: true,
          model: data.model,
          activeTier: data.activeTier || data.keySource,
          maskedKeyUsed: data.maskedKeyUsed,
          fallbackUsed: Boolean(data.fallbackUsed),
          fallbackWarning: data.fallbackWarning || null,
        });
        this._armClientSilenceWatchdog();

        // Start constant background office ambience throughout the entire call
        const ambienceVol = this.dspSettings?.officeAmbience != null ? this.dspSettings.officeAmbience : 18;
        const isAmbienceEnabled = this.dspSettings?.ambienceEnabled !== false;
        if (isAmbienceEnabled && ambienceVol > 0) {
          realOfficeAmbience.play(ambienceVol);
        }
      } else if (data.type === 'audio_chunk') {
        this._disarmClientSilenceWatchdog();
        this.setState('speaking');
        this._playIncomingAudioChunk(data.audio);
      } else if (data.type === 'interrupted') {
        // User barged in: clear queued speech buffers instantly
        this._flushAudioBuffers();
        this._disarmClientSilenceWatchdog();
        this.setState('listening');
      } else if (data.type === 'turn_complete') {
        if (!data.isClosingTurn) {
          this.setState('listening');
          this._armClientSilenceWatchdog();
        } else {
          this.isClosingCallPending = true;
          this.isClosingStreamCompleted = true;
          this._disarmClientSilenceWatchdog();
          const isQueueFinished = this.scheduledSources.length === 0 && (!this.audioOutputCtx || this.audioOutputCtx.currentTime >= this.nextAudioTime);
          if (isQueueFinished) {
            this._scheduleGracefulHangup();
          }
        }
      } else if (data.type === 'silence_checkin_triggered') {
        this._disarmClientSilenceWatchdog();
        this.setState('speaking', { isSilenceCheckin: true, strike: data.strike });
        if (typeof this.onSilenceCheckin === 'function') {
          this.onSilenceCheckin(data);
        }
      } else if (data.type === 'lead_captured') {
        if (typeof this.onLeadCaptured === 'function') {
          this.onLeadCaptured(data.lead, data);
        }
      } else if (data.type === 'closing_turn_initiated' || data.type === 'call_complete_signaled') {
        this._disarmClientSilenceWatchdog();
        this.isClosingCallPending = true;
      } else if (data.type === 'closing_turn_complete') {
        this._disarmClientSilenceWatchdog();
        this.isClosingCallPending = true;
        this.isClosingStreamCompleted = true;
        const isQueueFinished = this.scheduledSources.length === 0 && (!this.audioOutputCtx || this.audioOutputCtx.currentTime >= this.nextAudioTime);
        if (isQueueFinished) {
          this._scheduleGracefulHangup();
        }
      } else if (data.type === 'error') {
        console.warn('[LiveCallSession] Engine warning:', data.message);
      }
    } catch (e) {
      console.warn('[LiveCallSession] Message parse warning:', e);
    }
  }

  _playIncomingAudioChunk(base64Audio) {
    if (!this.audioOutputCtx || !this.dspChain) return;

    try {
      const pcm16 = base64ToInt16Array(base64Audio);
      const float32 = new Float32Array(pcm16.length);

      for (let i = 0; i < pcm16.length; i++) {
        float32[i] = pcm16[i] / 32768.0;
      }

      // Create audio buffer at 24kHz (Gemini audio sample rate)
      const audioBuffer = this.audioOutputCtx.createBuffer(1, float32.length, 24000);
      audioBuffer.copyToChannel(float32, 0);

      const source = this.audioOutputCtx.createBufferSource();
      source.buffer = audioBuffer;
      source.connect(this.dspChain.inputNode);

      const now = this.audioOutputCtx.currentTime;
      if (this.nextAudioTime < now) {
        this.nextAudioTime = now + 0.02; // Tiny safety lead to avoid clicks
      }

      source.start(this.nextAudioTime);
      this.nextAudioTime += audioBuffer.duration;
      this.scheduledSources.push(source);

      source.onended = () => {
        this.scheduledSources = this.scheduledSources.filter((s) => s !== source);
        if (this.scheduledSources.length === 0) {
          if (this.isClosingCallPending && this.isClosingStreamCompleted) {
            this._scheduleGracefulHangup();
          } else if (this.state === 'speaking') {
            this.setState('listening');
          }
        }
      };
    } catch (err) {
      console.warn('[LiveCallSession] Audio playback chunk error:', err);
    }
  }

  _flushAudioBuffers() {
    for (const source of this.scheduledSources) {
      try {
        source.stop(0);
      } catch (e) {}
    }
    this.scheduledSources = [];
    if (this.audioOutputCtx) {
      this.nextAudioTime = this.audioOutputCtx.currentTime;
    }
  }

  async endCall(shouldPlayTone = true) {
    if (this.isEnding || this.state === 'idle') return;
    this.isEnding = true;
    this.setState('ending');

    this._disarmClientSilenceWatchdog();
    this._flushAudioBuffers();

    // Stop background office ambience
    try {
      realOfficeAmbience.stop();
    } catch (e) {}

    // 1. Stop mic tracks immediately
    if (this.micStream) {
      try {
        for (const track of this.micStream.getTracks()) track.stop();
      } catch (e) {}
      this.micStream = null;
    }

    if (this.workletNode) {
      try {
        this.workletNode.port.onmessage = null;
        this.workletNode.disconnect();
      } catch (e) {}
      this.workletNode = null;
    }

    if (this.silentGain) {
      try {
        this.silentGain.disconnect();
      } catch (e) {}
      this.silentGain = null;
    }

    if (this.micSource) {
      try {
        this.micSource.disconnect();
      } catch (e) {}
      this.micSource = null;
    }

    if (this.processor) {
      try {
        this.processor.disconnect();
      } catch (e) {}
      this.processor = null;
    }

    // 2. Play telecom hang-up tone
    if (shouldPlayTone && this.audioOutputCtx && this.audioOutputCtx.state !== 'closed') {
      try {
        await playCallDropTone(this.audioOutputCtx, 0.6);
      } catch (e) {}
    }

    // 3. Close WebSocket
    if (this.ws) {
      try {
        if (this.ws.readyState === WebSocket.OPEN) {
          this.ws.send(JSON.stringify({ type: 'end_call_request' }));
        }
        this.ws.close();
      } catch (e) {}
      this.ws = null;
    }

    // 4. Close audio contexts
    if (this.audioInputCtx) {
      try {
        this.audioInputCtx.close();
      } catch (e) {}
      this.audioInputCtx = null;
    }
    if (this.audioOutputCtx) {
      try {
        this.audioOutputCtx.close();
      } catch (e) {}
      this.audioOutputCtx = null;
    }

    this.setState('idle');
  }

  // Alias for endCall for backwards/forwards API compatibility
  async end() {
    return this.endCall();
  }
}
