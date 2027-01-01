/**
 * ============================================================================
 * AutomateMind Voice Engine - Standalone External Website Embed SDK
 * ============================================================================
 * 
 * Purpose:
 *   Self-contained, zero-dependency client SDK injected onto external websites
 *   (WordPress, Webflow, Shopify, custom HTML) to render the floating AI voice
 *   assistant button and manage bidirectional Web Audio streaming.
 * 
 * Features:
 *   - Automatic script origin detection (reads currentScript.src to locate backend).
 *   - Built-in authentic office background noise ambience player.
 *   - Web Audio API hardware downsampling (16kHz PCM linear downsampler).
 *   - Shadow DOM isolated floating call button and state badges.
 * 
 * Embed Command / Usage:
 *   <script src="https://YOUR_BACKEND_HOST/widget/embed.js" data-site-id="YOUR_AGENT_ID" defer></script>
 * 
 * Programmatic Command / Usage:
 *   AutomateMind.startCall();
 *   AutomateMind.endCall();
 *   AutomateMind.on('stateChange', (state) => console.log('State:', state));
 * 
 * Architecture Role: Standalone Client Integration SDK (Zero-Dependency Bundle)
 */

(function (window, document) {
  'use strict';

  // Prevent multiple initializations
  if (window.AutomateMind && window.AutomateMind._initialized) {
    return;
  }

  // Detect script tag attributes
  var currentScript = document.currentScript || (function() {
    var scripts = document.getElementsByTagName('script');
    for (var i = 0; i < scripts.length; i++) {
      if (scripts[i].src && scripts[i].src.indexOf('/widget/embed.js') !== -1) {
        return scripts[i];
      }
    }
    return null;
  })();

  var scriptSiteId = currentScript ? currentScript.getAttribute('data-site-id') : null;
  var scriptHost = currentScript ? (new URL(currentScript.src)).origin : window.location.origin;
  var autoRender = currentScript ? currentScript.getAttribute('data-auto-render') !== 'false' : true;

  // Authentic Real Office Ambience Manager for Widget
  function createOfficeAmbiencePlayer(host) {
    var audioEl = null;
    var isPlaying = false;
    var fadeInterval = null;
    var baseHost = (host || window.location.origin).replace(/\/+$/, '');
    var audioUrl = baseHost + '/assets/aistudio/office_background_noise_b58532d6.mp3';

    function getAudio() {
      if (!audioEl && typeof Audio !== 'undefined') {
        try {
          var audio = new Audio();
          audio.loop = true;
          audio.preload = 'auto';
          audio.crossOrigin = 'anonymous';
          audio.src = audioUrl;
          audioEl = audio;
        } catch (e) {
          console.warn('Embed ambience Audio initialization note:', e);
        }
      }
      return audioEl;
    }

    return {
      play: function (volumePercent) {
        var audio = getAudio();
        if (!audio) return;
        if (fadeInterval) {
          clearInterval(fadeInterval);
          fadeInterval = null;
        }
        var targetVol = Math.max(0, Math.min(1.0, (Number(volumePercent != null ? volumePercent : 20) / 100) * 0.85));
        if (targetVol <= 0) {
          this.stop();
          return;
        }
        audio.volume = 0.001;
        var p = audio.play();
        if (p !== undefined) {
          p.then(function () {
            isPlaying = true;
            var step = 0;
            var steps = 8;
            var volStep = targetVol / steps;
            fadeInterval = setInterval(function () {
              step++;
              if (audio) {
                audio.volume = Math.min(targetVol, volStep * step);
              }
              if (step >= steps) {
                clearInterval(fadeInterval);
                fadeInterval = null;
              }
            }, 30);
          }).catch(function (e) {
            console.warn('Embed office ambience autoplay note:', e.message);
          });
        }
      },
      setVolume: function (volumePercent) {
        var audio = getAudio();
        if (!audio) return;
        var targetVol = Math.max(0, Math.min(1.0, (Number(volumePercent != null ? volumePercent : 20) / 100) * 0.85));
        audio.volume = targetVol;
      },
      stop: function () {
        if (fadeInterval) {
          clearInterval(fadeInterval);
          fadeInterval = null;
        }
        var audio = audioEl;
        if (!audio) return;
        isPlaying = false;
        try {
          var current = audio.volume;
          var step = 0;
          var steps = 4;
          var stepVal = current / steps;
          var fadeOut = setInterval(function () {
            step++;
            if (audio) {
              audio.volume = Math.max(0, current - (stepVal * step));
            }
            if (step >= steps) {
              clearInterval(fadeOut);
              try { audio.pause(); audio.currentTime = 0; } catch (e) {}
            }
          }, 20);
        } catch (e) {
          try { audio.pause(); } catch (err) {}
        }
      },
      isPlaying: function () {
        return isPlaying;
      }
    };
  }

  // Procedural Telecom Audio Synthesizers (Web Audio Oscillators - 0ms Latency)
  function playAttendBeep(audioCtx, volume) {
    var vol = volume != null ? volume : 0.65;
    return new Promise(function (resolve) {
      if (!audioCtx) { resolve(); return; }
      try {
        if (audioCtx.state === 'suspended') { audioCtx.resume().catch(function () {}); }
        var now = audioCtx.currentTime;
        var duration = 0.12;
        var osc = audioCtx.createOscillator();
        var gain = audioCtx.createGain();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(1000, now);
        gain.gain.setValueAtTime(0.0001, now);
        gain.gain.exponentialRampToValueAtTime(Math.min(1.0, vol), now + 0.015);
        gain.gain.setValueAtTime(Math.min(1.0, vol), now + duration - 0.02);
        gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);
        osc.connect(gain);
        gain.connect(audioCtx.destination);
        osc.start(now);
        osc.stop(now + duration + 0.02);
        setTimeout(function () {
          try { osc.disconnect(); gain.disconnect(); } catch (e) {}
          resolve();
        }, (duration + 0.04) * 1000);
      } catch (e) {
        resolve();
      }
    });
  }

  function playCallDropTone(audioCtx, volume) {
    var vol = volume != null ? volume : 0.65;
    return new Promise(function (resolve) {
      if (!audioCtx) { resolve(); return; }
      try {
        if (audioCtx.state === 'suspended') { audioCtx.resume().catch(function () {}); }
        var now = audioCtx.currentTime;
        var burst1Duration = 0.18;
        var pauseDuration = 0.08;
        var burst2Duration = 0.18;
        var totalDuration = burst1Duration + pauseDuration + burst2Duration;

        var gain = audioCtx.createGain();
        gain.gain.setValueAtTime(0.0001, now);
        gain.gain.exponentialRampToValueAtTime(Math.min(1.0, vol), now + 0.015);
        gain.gain.setValueAtTime(Math.min(1.0, vol), now + burst1Duration - 0.02);
        gain.gain.exponentialRampToValueAtTime(0.0001, now + burst1Duration);

        var b2Start = now + burst1Duration + pauseDuration;
        gain.gain.setValueAtTime(0.0001, b2Start);
        gain.gain.exponentialRampToValueAtTime(Math.min(1.0, vol), b2Start + 0.015);
        gain.gain.setValueAtTime(Math.min(1.0, vol), b2Start + burst2Duration - 0.02);
        gain.gain.exponentialRampToValueAtTime(0.0001, b2Start + burst2Duration);

        var osc1 = audioCtx.createOscillator();
        osc1.type = 'sine';
        osc1.frequency.setValueAtTime(480, now);

        var osc2 = audioCtx.createOscillator();
        osc2.type = 'sine';
        osc2.frequency.setValueAtTime(620, now);

        osc1.connect(gain);
        osc2.connect(gain);
        gain.connect(audioCtx.destination);

        osc1.start(now);
        osc2.start(now);

        var stopTime = b2Start + burst2Duration + 0.03;
        osc1.stop(stopTime);
        osc2.stop(stopTime);

        setTimeout(function () {
          try { osc1.disconnect(); osc2.disconnect(); gain.disconnect(); } catch (e) {}
          resolve();
        }, (totalDuration + 0.05) * 1000);
      } catch (e) {
        resolve();
      }
    });
  }

  // Audio DSP Graph Helper (Zero artificial hum or keyboard noise)
  function createDspChain(audioCtx, dspConfig) {
    var config = dspConfig || {
      bass: 50, lowMidWarmth: 50, vocalBody: 50, presence: 50,
      treble: 50, airiness: 50, resonance: 20, compression: 30, volume: 80
    };

    // Bass low-shelf (~120Hz, range -6dB to +8dB)
    var bassNode = audioCtx.createBiquadFilter();
    bassNode.type = 'lowshelf';
    bassNode.frequency.value = 120;
    bassNode.gain.value = ((config.bass - 50) / 50) * 8;

    // Low-mid warmth peaking (~280Hz, Q 1.0, range -4dB to +6dB)
    var lowMidNode = audioCtx.createBiquadFilter();
    lowMidNode.type = 'peaking';
    lowMidNode.frequency.value = 280;
    lowMidNode.Q.value = 1.0;
    lowMidNode.gain.value = ((config.lowMidWarmth - 50) / 50) * 6;

    // Vocal body peaking (~650Hz, Q 1.2, range -4dB to +5dB)
    var bodyNode = audioCtx.createBiquadFilter();
    bodyNode.type = 'peaking';
    bodyNode.frequency.value = 650;
    bodyNode.Q.value = 1.2;
    bodyNode.gain.value = ((config.vocalBody - 50) / 50) * 5;

    // Presence / clarity peaking (~3200Hz, Q 1.4, range -5dB to +7dB)
    var presenceNode = audioCtx.createBiquadFilter();
    presenceNode.type = 'peaking';
    presenceNode.frequency.value = 3200;
    presenceNode.Q.value = 1.4;
    presenceNode.gain.value = ((config.presence - 50) / 50) * 7;

    // Treble / brightness high-shelf (~7500Hz, range -6dB to +6dB)
    var trebleNode = audioCtx.createBiquadFilter();
    trebleNode.type = 'highshelf';
    trebleNode.frequency.value = 7500;
    trebleNode.gain.value = ((config.treble - 50) / 50) * 6;

    // Airiness high-shelf (~12500Hz, range -4dB to +8dB)
    var airNode = audioCtx.createBiquadFilter();
    airNode.type = 'highshelf';
    airNode.frequency.value = 12500;
    airNode.gain.value = ((config.airiness - 50) / 50) * 7;

    // Formant resonance peaking (~1800Hz, controlled Q)
    var resNode = audioCtx.createBiquadFilter();
    resNode.type = 'peaking';
    resNode.frequency.value = 1800;
    resNode.Q.value = 1.5 + (config.resonance / 100) * 1.5;
    resNode.gain.value = (config.resonance / 100) * 3.5;

    // Dynamics Compressor
    var compNode = audioCtx.createDynamicsCompressor();
    var compRatio = 1 + (config.compression / 100) * 4; // 1:1 to 5:1
    var compThreshold = -12 - (config.compression / 100) * 20; // -12dB down to -32dB
    compNode.threshold.value = compThreshold;
    compNode.knee.value = 6;
    compNode.ratio.value = compRatio;
    compNode.attack.value = 0.015;
    compNode.release.value = 0.15;

    // Master Output Gain Node
    var gainNode = audioCtx.createGain();
    gainNode.gain.value = Math.max(0, Math.min(1.5, (config.volume / 100) * 1.25));

    // Connect DSP chain
    bassNode.connect(lowMidNode);
    lowMidNode.connect(bodyNode);
    bodyNode.connect(presenceNode);
    presenceNode.connect(trebleNode);
    trebleNode.connect(airNode);
    airNode.connect(resNode);
    resNode.connect(compNode);
    compNode.connect(gainNode);

    return {
      inputNode: bassNode,
      outputNode: gainNode,
      gainNode: gainNode
    };
  }

  // Audio Resampler / PCM Helper
  function floatTo16BitPCM(input) {
    var output = new Int16Array(input.length);
    for (var i = 0; i < input.length; i++) {
      var s = Math.max(-1, Math.min(1, input[i]));
      output[i] = s < 0 ? s * 0x8000 : s * 0x7FFF;
    }
    return output;
  }

  function resampleTo16k(inputData, inputSampleRate) {
    if (!inputData || inputData.length === 0) return new Float32Array(0);
    if (inputSampleRate === 16000) return inputData;
    var ratio = inputSampleRate / 16000;
    var outputLength = Math.max(1, Math.round(inputData.length / ratio));
    var result = new Float32Array(outputLength);
    for (var i = 0; i < outputLength; i++) {
      var start = Math.floor(i * ratio);
      var end = Math.min(inputData.length, Math.floor((i + 1) * ratio));
      var sum = 0;
      var count = 0;
      for (var j = start; j < end; j++) {
        sum += inputData[j];
        count++;
      }
      result[i] = count > 0 ? sum / count : (inputData[start] || 0);
    }
    return result;
  }

  function int16ToBase64(int16Array) {
    var bytes = new Uint8Array(int16Array.buffer, int16Array.byteOffset, int16Array.byteLength);
    var binary = '';
    var len = bytes.byteLength;
    for (var i = 0; i < len; i++) {
      binary += String.fromCharCode(bytes[i]);
    }
    return btoa(binary);
  }

  function base64ToInt16(base64) {
    var binary = atob(base64);
    var bytes = new Uint8Array(binary.length);
    for (var i = 0; i < binary.length; i++) {
      bytes[i] = binary.charCodeAt(i);
    }
    return new Int16Array(bytes.buffer);
  }

  // Core AutomateMind Engine
  var AutomateMind = {
    _initialized: true,
    siteId: scriptSiteId || 'default',
    host: scriptHost,
    state: 'idle', // idle, requesting_microphone, connecting, initializing, listening, speaking, ending, error
    siteConfig: null,
    listeners: {},
    activeWs: null,
    inputAudioCtx: null,
    outputAudioCtx: null,
    mediaStream: null,
    processor: null,
    dspChain: null,
    ambiencePlayer: null,
    isCallCompleteSignaled: false,
    isCallerGoodbyeDetected: false,
    isCustomerActivelySpeaking: false,
    scheduledSources: [],
    nextScheduledTime: 0,
    silenceTimer: null,
    callStartTimestamp: 0,
    maxDurationTimer: null,
    isStartingLock: false,
    isEndingLock: false,
    farewellAudioStreamFinished: false,
    isDisconnecting: false,

    _startOfficeAmbience: function () {
      if (!this.siteConfig) return;
      var dsp = this.siteConfig.dsp || {};
      if (dsp.ambienceEnabled === false) return;
      var vol = dsp.officeAmbience != null ? dsp.officeAmbience : (dsp.overallAmbience != null ? dsp.overallAmbience : 20);
      if (vol <= 0) return;
      if (!this.ambiencePlayer) {
        this.ambiencePlayer = createOfficeAmbiencePlayer(this.host);
      }
      this.ambiencePlayer.play(vol);
    },

    _stopOfficeAmbience: function () {
      if (this.ambiencePlayer) {
        this.ambiencePlayer.stop();
      }
    },

    on: function (event, cb) {
      if (!this.listeners[event]) this.listeners[event] = [];
      this.listeners[event].push(cb);
    },

    off: function (event, cb) {
      if (!this.listeners[event]) return;
      this.listeners[event] = this.listeners[event].filter(function (fn) { return fn !== cb; });
    },

    _emit: function (event, data) {
      var cbs = this.listeners[event] || [];
      for (var i = 0; i < cbs.length; i++) {
        try { cbs[i](data); } catch (e) { console.error('AutomateMind listener error:', e); }
      }
    },

    setState: function (newState, meta) {
      if (this.state === newState) return;
      var prevState = this.state;
      this.state = newState;
      this._emit('stateChange', { state: newState, previousState: prevState, meta: meta });
      this._updateUi();
    },

    getState: function () {
      return this.state;
    },

    getConfig: function () {
      return this.siteConfig;
    },

    init: function (options) {
      var opts = options || {};
      if (opts.siteId) this.siteId = opts.siteId;
      if (opts.host) this.host = opts.host;
      if (opts.onStateChange) this.on('stateChange', opts.onStateChange);
      if (opts.onTranscript) this.on('transcript', opts.onTranscript);
      if (opts.onError) this.on('error', opts.onError);

      this._fetchConfig();
      if (autoRender && opts.autoRender !== false) {
        this._renderDefaultUi();
      }
      return this;
    },

    _fetchConfig: function () {
      var self = this;
      var url = this.host + '/api/sites/' + encodeURIComponent(this.siteId) + '/public';
      fetch(url)
        .then(function (res) { return res.json(); })
        .then(function (data) {
          if (data && data.site) {
            self.siteConfig = data.site;
            self._emit('configLoaded', data.site);
            self._applyWidgetCustomization();
            self._updateUi();
          }
        })
        .catch(function (err) {
          console.warn('AutomateMind: Failed to load public site config:', err);
        });
    },

    startCall: async function () {
      var self = this;
      if (this.isStartingLock || this.state !== 'idle') {
        console.warn('AutomateMind: startCall ignored, current state is', this.state);
        return;
      }
      this.isStartingLock = true;
      this.setState('requesting_microphone');

      try {
        // Step 1: Request microphone permission with noise suppression & echo cancellation
        var stream = await navigator.mediaDevices.getUserMedia({
          audio: {
            channelCount: 1,
            echoCancellation: true,
            noiseSuppression: true,
            autoGainControl: true,
            sampleRate: 16000
          }
        });
        this.mediaStream = stream;

        // Step 2: Initialize Web Audio Contexts
        var AudioCtx = window.AudioContext || window.webkitAudioContext;
        this.inputAudioCtx = new AudioCtx({ sampleRate: 16000 });
        this.outputAudioCtx = new AudioCtx({ sampleRate: 24000 });

        if (this.inputAudioCtx.state === 'suspended') {
          await this.inputAudioCtx.resume();
        }
        if (this.outputAudioCtx.state === 'suspended') {
          await this.outputAudioCtx.resume();
        }

        // Setup DSP Chain for Output Playback
        var dspConfig = (this.siteConfig && this.siteConfig.dsp) ? this.siteConfig.dsp : null;
        this.dspChain = createDspChain(this.outputAudioCtx, dspConfig);
        this.dspChain.outputNode.connect(this.outputAudioCtx.destination);

        this.setState('connecting');

        // Step 3: Authorize session & get token
        var authUrl = this.host + '/api/session/token';
        var authRes = await fetch(authUrl, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ siteId: this.siteId, origin: window.location.origin })
        });
        if (!authRes.ok) {
          var errData = await authRes.json().catch(function () { return {}; });
          if (authRes.status === 429 && errData.quotaExceeded) {
            self.lastErrorMessage = 'Daily call limit reached. Please try again tomorrow.';
            throw new Error(self.lastErrorMessage);
          }
          throw new Error(errData.error || 'Failed to authenticate session');
        }
        var authJson = await authRes.json();
        var token = authJson.token;
        if (authJson.siteConfig) {
          this.siteConfig = authJson.siteConfig;
        }

        // Step 4: Open WebSocket to Gemini Live server
        var wsProtocol = window.location.protocol === 'https:' || this.host.startsWith('https:') ? 'wss:' : 'ws:';
        var hostWithoutProtocol = this.host.replace(/^https?:\/\//, '');
        var wsUrl = wsProtocol + '//' + hostWithoutProtocol + '/ws/live?siteId=' + encodeURIComponent(this.siteId) + '&token=' + encodeURIComponent(token);

        var ws = new WebSocket(wsUrl);
        this.activeWs = ws;
        this.scheduledSources = [];
        this.nextScheduledTime = 0;
        this.callStartTimestamp = Date.now();

        // Max Call Duration auto-stop
        var maxDurationMs = ((this.siteConfig && this.siteConfig.maxCallDurationMinutes) || 10) * 60 * 1000;
        this.maxDurationTimer = setTimeout(function () {
          console.log('AutomateMind: Maximum call duration reached');
          self.endCall();
        }, maxDurationMs);

        ws.onopen = function () {
          self.setState('initializing');
          // Start capturing audio from mic
          self._startMicCapture();
        };

        ws.onmessage = function (event) {
          try {
            var msg = JSON.parse(event.data);
            self._handleServerMessage(msg);
          } catch (e) {
            console.error('AutomateMind WS parse error:', e);
          }
        };

        ws.onerror = function (err) {
          var errorDesc = self.lastErrorMessage || 'WebSocket connection to the voice engine could not be established.';
          console.warn('AutomateMind WebSocket error event:', err);
          self._emit('error', { type: 'ws_error', message: errorDesc });
          self.setState('error', { message: errorDesc });
        };

        ws.onclose = function (evt) {
          console.log('AutomateMind WebSocket closed (code: ' + evt.code + ', reason: ' + (evt.reason || 'none') + ')');
          if (evt.code !== 1000 && evt.code !== 1005 && self.state !== 'idle' && self.state !== 'ending') {
            var reasonMsg = evt.reason || self.lastErrorMessage || 'Call connection closed unexpectedly';
            self._emit('error', { type: 'ws_close', message: reasonMsg });
            self.setState('error', { message: reasonMsg });
          }
          self._cleanupResources();
          self.setState('idle');
        };

      } catch (err) {
        console.error('AutomateMind: Error starting call:', err);
        var isPerm = err && (err.name === 'NotAllowedError' || err.name === 'PermissionDeniedError' || String(err.message || '').toLowerCase().indexOf('permission') !== -1);
        var friendlyErr = isPerm
          ? 'Microphone access blocked. Allow mic permissions and retry.'
          : ((err && err.message) || 'Microphone or connection failed');
        self.lastErrorMessage = friendlyErr;
        this._cleanupResources();
        this.setState('error', { message: friendlyErr });
        this._emit('error', { message: friendlyErr, raw: err });
      } finally {
        this.isStartingLock = false;
      }
    },

    _startMicCapture: function () {
      var self = this;
      if (!this.inputAudioCtx || !this.mediaStream) return;

      var source = this.inputAudioCtx.createMediaStreamSource(this.mediaStream);
      var bufferSize = 2048;
      var processor = this.inputAudioCtx.createScriptProcessor(bufferSize, 1, 1);
      this.processor = processor;

      processor.onaudioprocess = function (e) {
        if (self.state === 'ending' || self.state === 'idle') return;
        var inputData = e.inputBuffer.getChannelData(0);

        // Acoustic RMS volume calculation
        var sumSquares = 0;
        for (var i = 0; i < inputData.length; i++) {
          sumSquares += inputData[i] * inputData[i];
        }
        var rms = Math.sqrt(sumSquares / inputData.length);
        self._emit('micVolume', rms);

        var isAiSpeaking = (self.state === 'speaking');

        // Immediate interruption on user speech
        if (isAiSpeaking && rms >= 0.022) {
          self.silenceFollowupCount = 0;
          self.isCustomerActivelySpeaking = true;
          self._handleInterruption('local_voice_activity');
          self._resetSilenceTimer();
        } else if (!isAiSpeaking) {
          if (rms >= 0.020) {
            self.clearSpeechFrames = (self.clearSpeechFrames || 0) + 1;
            self.isCustomerActivelySpeaking = true;
            self.silenceFollowupCount = 0;
            self._resetSilenceTimer();
          } else {
            self.clearSpeechFrames = 0;
            if (self.isCustomerActivelySpeaking) {
              self.isCustomerActivelySpeaking = false;
              self._startSilenceTimer();
            } else if (!self.silenceTimer && self.state === 'listening') {
              self._startSilenceTimer();
            }
          }
        }

        // Continuous unbroken 16kHz audio stream to Gemini Live
        if (self.activeWs && self.activeWs.readyState === WebSocket.OPEN) {
          var currentRate = (self.inputAudioCtx && self.inputAudioCtx.sampleRate) || 16000;
          var resampled = resampleTo16k(inputData, currentRate);
          var pcm16 = floatTo16BitPCM(resampled);
          var base64 = int16ToBase64(pcm16);
          self.activeWs.send(JSON.stringify({
            type: 'audio_input',
            audio: base64
          }));
        }
      };

      source.connect(processor);
      processor.connect(this.inputAudioCtx.destination);
    },

    _handleServerMessage: function (msg) {
      var self = this;
      if (!msg) return;

      if (msg.type === 'ready') {
        // Play classic telecom single high-pitch connection beep (1000Hz, 120ms, 65% volume)
        if (this.outputAudioCtx) {
          playAttendBeep(this.outputAudioCtx, 0.65).catch(function () {});
        }
        this.setState('listening');
        // Activate office background recording ONLY after voice agent is connected and ready
        this._startOfficeAmbience();
        this._startSilenceTimer();
        this._emit('ready', msg);
        return;
      }

      if (msg.type === 'audio_chunk' || msg.audio) {
        var base64Audio = msg.audio || msg.data;
        if (base64Audio) {
          this._queueAudioChunk(base64Audio);
          this.setState('speaking');
          this._resetSilenceTimer();
        }
      }

      if (msg.type === 'interrupted' || msg.interrupted) {
        this._handleInterruption('server_interrupted');
      }

      if (msg.type === 'caller_said_goodbye') {
        this.isCallerGoodbyeDetected = true;
        this.isCallCompleteSignaled = true;
      }

      if (msg.type === 'transcript') {
        if (msg.sender === 'caller') {
          if (this.lastCallerTranscript && this.lastCallerTranscript.toLowerCase() === String(msg.text).toLowerCase().trim()) {
            return;
          }
          this.lastCallerTranscript = String(msg.text).trim();
        }
        this._emit('transcript', msg);
        if (msg.sender === 'agent' && msg.text) {
          var isFarewell = /\b(goodbye|bye[- ]?bye|have a (great|wonderful|good|fantastic|nice) day|thank you for (calling|connecting|reaching out|your time)|take care|pleasure (talking|speaking|helping)|let you go for now|talk to you soon)\b/i.test(msg.text);
          if (isFarewell) {
            this.isCallCompleteSignaled = true;
          }
        }
      }

      if (msg.type === 'call_complete_signaled') {
        this.isCallCompleteSignaled = true;
        return;
      }

      if (msg.type === 'closing_turn_complete' || (msg.type === 'turn_complete' && (msg.isClosingTurn || this.isCallCompleteSignaled))) {
        this.isCallCompleteSignaled = true;
        this.farewellAudioStreamFinished = true;
        if (this.scheduledSources.length === 0 && this.state !== 'idle') {
          this._triggerGracefulDisconnect();
        } else if (!this._farewellWatchdog) {
          this._farewellWatchdog = setTimeout(function () {
            if (self.state !== 'idle') {
              self._triggerGracefulDisconnect();
            }
          }, 4500);
        }
        return;
      }

      if (msg.type === 'closing_done') {
        this._triggerGracefulDisconnect();
        return;
      }

      if (msg.type === 'turn_complete') {
        if (this.scheduledSources.length === 0 && this.state === 'speaking') {
          this.setState('listening');
          this._startSilenceTimer();
        }
      }

      if (msg.type === 'error') {
        this.lastErrorMessage = msg.message || 'Gemini Live engine error';
        this._emit('error', { type: 'server_error', message: this.lastErrorMessage });
        this.setState('error', { message: this.lastErrorMessage });
      }
    },

    _queueAudioChunk: function (base64Pcm) {
      var self = this;
      if (!this.outputAudioCtx || !this.dspChain) return;

      var int16Data = base64ToInt16(base64Pcm);
      var floatData = new Float32Array(int16Data.length);
      for (var i = 0; i < int16Data.length; i++) {
        floatData[i] = int16Data[i] / 32768.0;
      }

      // Gemini Live output sample rate is 24000Hz mono
      var audioBuffer = this.outputAudioCtx.createBuffer(1, floatData.length, 24000);
      audioBuffer.getChannelData(0).set(floatData);

      var source = this.outputAudioCtx.createBufferSource();
      source.buffer = audioBuffer;

      // Connect through custom DSP chain
      source.connect(this.dspChain.inputNode);

      var currentTime = this.outputAudioCtx.currentTime;
      if (this.nextScheduledTime < currentTime) {
        this.nextScheduledTime = currentTime + 0.005; // 5ms ultra-low latency cushion
      }

      source.start(this.nextScheduledTime);
      this.nextScheduledTime += audioBuffer.duration;
      this.scheduledSources.push(source);

      source.onended = function () {
        var idx = self.scheduledSources.indexOf(source);
        if (idx !== -1) self.scheduledSources.splice(idx, 1);

        // Automatic cut-off ONLY after farewell greeting has 100% completed
        if (self.scheduledSources.length === 0) {
          if (self.isCallCompleteSignaled && self.farewellAudioStreamFinished) {
            console.log('AutomateMind: Farewell greeting ended. Triggering graceful disconnect.');
            self._triggerGracefulDisconnect();
            return;
          }

          if (self.state === 'speaking') {
            self.setState('listening');
            self._startSilenceTimer();
          }
        }
      };
    },

    _handleInterruption: function (reason) {
      console.log('AutomateMind: Interruption triggered (' + reason + ')');
      // Halt all queued output audio buffers immediately (0ms instant stop)
      for (var i = 0; i < this.scheduledSources.length; i++) {
        try {
          this.scheduledSources[i].stop(0);
        } catch (e) {}
      }
      this.scheduledSources = [];

      // Clamp output gain to zero immediately to eliminate all audio bleed
      if (this.dspChain && this.dspChain.gainNode && this.outputAudioCtx) {
        try {
          var now = this.outputAudioCtx.currentTime;
          this.dspChain.gainNode.gain.cancelScheduledValues(now);
          this.dspChain.gainNode.gain.setValueAtTime(0, now);
          var targetVol = Math.max(0, Math.min(1.5, (((this.siteConfig && this.siteConfig.dsp && this.siteConfig.dsp.volume) || 80) / 100) * 1.25));
          this.dspChain.gainNode.gain.setValueAtTime(targetVol, now + 0.04);
        } catch (e) {}
      }

      if (this.outputAudioCtx) {
        this.nextScheduledTime = this.outputAudioCtx.currentTime;
      }

      // Tell server if local detection
      if (reason === 'local_voice_activity' && this.activeWs && this.activeWs.readyState === WebSocket.OPEN) {
        this.activeWs.send(JSON.stringify({ type: 'client_interrupted' }));
      }

      this.setState('listening');
      this._resetSilenceTimer();
      this._emit('interrupted', { reason: reason, timestamp: Date.now() });
    },

    _startSilenceTimer: function () {
      var self = this;
      this._resetSilenceTimer();
      var config = this.siteConfig;
      if (!config || config.silenceFollowupEnabled === false) return;
      if (this.state !== 'listening' || this.isEndingLock) return;

      var seconds = Math.max(1.0, Math.min(60, Number(config.silenceTimeoutSeconds || 2.5)));
      this.silenceTimer = setTimeout(function () {
        if (self.state === 'listening' && self.activeWs && self.activeWs.readyState === WebSocket.OPEN && !self.isEndingLock) {
          self.silenceFollowupCount = (self.silenceFollowupCount || 0) + 1;
          var currentStrike = self.silenceFollowupCount;
          console.log('AutomateMind: Silence / unclear sound trigger expired after ' + seconds + 's (Strike ' + currentStrike + '/3)');

          self.activeWs.send(JSON.stringify({
            type: 'silence_followup',
            strike: currentStrike,
            mode: config.silenceFollowupMode || 'dynamic',
            prompt: config.silenceFollowupPrompt || "Take your time. Is there anything else you'd like to know?",
            closingMessage: config.silenceClosingMessage || "I haven't heard from you in a moment, so I'll let you go for now. Feel free to reach back out anytime. Have a wonderful day!"
          }));

          if (currentStrike >= 3) {
            self.isCallCompleteSignaled = true;
            self.setState('ending');
            self._resetSilenceTimer();
          }
        }
      }, seconds * 1000);
    },

    _resetSilenceTimer: function () {
      if (this.silenceTimer) {
        clearTimeout(this.silenceTimer);
        this.silenceTimer = null;
      }
    },

    _triggerGracefulDisconnect: function () {
      var self = this;
      if (this.isDisconnecting || this.state === 'idle') return;
      this.isDisconnecting = true;
      this.setState('ending');
      this._resetSilenceTimer();

      // Immediately stop mic so ambient sounds do not trigger anything while closing
      if (this.mediaStream) {
        try {
          var tracks = this.mediaStream.getTracks();
          for (var j = 0; j < tracks.length; j++) tracks[j].stop();
        } catch (e) {}
        this.mediaStream = null;
      }
      if (this.processor) {
        try { this.processor.disconnect(); } catch (e) {}
        this.processor = null;
      }

      // Natural 300ms polite pause after the last greeting syllable finishes
      setTimeout(async function () {
        console.log('AutomateMind: 300ms post-greeting pause elapsed. Playing telecom call-drop tone sequence.');
        if (self.outputAudioCtx) {
          await playCallDropTone(self.outputAudioCtx, 0.65);
        }
        self._finishCallClose();
        self.isDisconnecting = false;
      }, 300);
    },

    endCall: async function () {
      if (this.state === 'idle' || this.isEndingLock || this.isDisconnecting) return;
      this.isEndingLock = true;
      this.setState('ending');
      this._resetSilenceTimer();

      if (this.maxDurationTimer) {
        clearTimeout(this.maxDurationTimer);
        this.maxDurationTimer = null;
      }

      // Stop mic immediately
      if (this.mediaStream) {
        try {
          var tracks = this.mediaStream.getTracks();
          for (var j = 0; j < tracks.length; j++) tracks[j].stop();
        } catch (e) {}
        this.mediaStream = null;
      }
      if (this.processor) {
        try { this.processor.disconnect(); } catch (e) {}
        this.processor = null;
      }

      // Stop playing speech
      for (var i = 0; i < this.scheduledSources.length; i++) {
        try { this.scheduledSources[i].stop(0); } catch (e) {}
      }
      this.scheduledSources = [];

      if (this.activeWs && this.activeWs.readyState === WebSocket.OPEN) {
        try {
          this.activeWs.send(JSON.stringify({ type: 'end_call_request' }));
        } catch (e) {}
      }

      console.log('AutomateMind: Manual endCall clicked. Playing telecom cut tone.');
      if (this.outputAudioCtx) {
        await playCallDropTone(this.outputAudioCtx, 0.65);
      }
      this._finishCallClose();
    },

    _finishCallClose: function () {
      this._stopOfficeAmbience();
      this._cleanupResources();
      this.setState('idle');
      this.isEndingLock = false;
      this.isDisconnecting = false;
      this.isCallCompleteSignaled = false;
      this._emit('callEnded');
    },

    _cleanupResources: function () {
      this._stopOfficeAmbience();
      this.isCallCompleteSignaled = false;
      this.farewellAudioStreamFinished = false;
      this.isDisconnecting = false;
      this._resetSilenceTimer();
      if (this.maxDurationTimer) {
        clearTimeout(this.maxDurationTimer);
        this.maxDurationTimer = null;
      }

      // Stop sources
      for (var i = 0; i < this.scheduledSources.length; i++) {
        try { this.scheduledSources[i].stop(0); } catch (e) {}
      }
      this.scheduledSources = [];

      // Stop mic tracks
      if (this.mediaStream) {
        var tracks = this.mediaStream.getTracks();
        for (var j = 0; j < tracks.length; j++) {
          tracks[j].stop();
        }
        this.mediaStream = null;
      }

      // Disconnect processor
      if (this.processor) {
        try { this.processor.disconnect(); } catch (e) {}
        this.processor = null;
      }

      // Close Audio Contexts
      if (this.inputAudioCtx) {
        try { this.inputAudioCtx.close(); } catch (e) {}
        this.inputAudioCtx = null;
      }
      if (this.outputAudioCtx) {
        try { this.outputAudioCtx.close(); } catch (e) {}
        this.outputAudioCtx = null;
      }

      // Close WebSocket
      if (this.activeWs) {
        try {
          this.activeWs.onclose = null;
          this.activeWs.onerror = null;
          this.activeWs.close();
        } catch (e) {}
        this.activeWs = null;
      }
    },

    // SVG Icon generator
    _getIconSvg: function (iconType) {
      switch (iconType) {
        case 'mic':
          return '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 2a3 3 0 0 0-3 3v7a3 3 0 0 0 6 0V5a3 3 0 0 0-3-3Z"></path><path d="M19 10v2a7 7 0 0 1-14 0v-2"></path><line x1="12" x2="12" y1="19" y2="22"></line></svg>';
        case 'waveform':
          return '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M2 10v4"></path><path d="M6 6v12"></path><path d="M10 3v18"></path><path d="M14 8v8"></path><path d="M18 5v14"></path><path d="M22 10v4"></path></svg>';
        case 'sparkle':
          return '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="m12 3-1.912 5.813a2 2 0 0 1-1.275 1.275L3 12l5.813 1.912a2 2 0 0 1 1.275 1.275L12 21l1.912-5.813a2 2 0 0 1 1.275-1.275L21 12l-5.813-1.912a2 2 0 0 1-1.275-1.275L12 3Z"></path></svg>';
        case 'bot':
          return '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 8V4H8"></path><rect width="16" height="12" x="4" y="8" rx="2"></rect><path d="M2 14h2"></path><path d="M20 14h2"></path><path d="M15 13v2"></path><path d="M9 13v2"></path></svg>';
        case 'phone':
        default:
          return '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M22 16.92v3a2 2 0 0 1-2.18 2 19.79 19.79 0 0 1-8.63-3.07 19.5 19.5 0 0 1-6-6 19.79 19.79 0 0 1-3.07-8.67A2 2 0 0 1 4.11 2h3a2 2 0 0 1 2 1.72 12.84 12.84 0 0 0 .7 2.81 2 2 0 0 1-.45 2.11L8.09 9.91a16 16 0 0 0 6 6l1.27-1.27a2 2 0 0 1 2.11-.45 12.84 12.84 0 0 0 2.81.7A2 2 0 0 1 22 16.92z"></path></svg>';
      }
    },

    // Apply custom styling, theme, positions, and CSS overrides
    _applyWidgetCustomization: function () {
      var wConfig = (this.siteConfig && this.siteConfig.widgetConfig) || {};
      var root = document.getElementById('automatemind-widget-root');
      if (!root) return;

      var theme = wConfig.theme || 'modern';
      var position = wConfig.position || 'bottom-right';
      var size = wConfig.size || 'standard';
      var pulseStyle = wConfig.pulseStyle || 'ping';

      // Coordinates
      var bottomOffset = wConfig.bottomOffset != null ? wConfig.bottomOffset : 24;
      var sideOffset = wConfig.sideOffset != null ? wConfig.sideOffset : 24;
      var zIndex = wConfig.zIndex != null ? wConfig.zIndex : 999999;

      var posStyles = '';
      if (position === 'bottom-left') {
        posStyles = 'bottom: ' + bottomOffset + 'px; left: ' + sideOffset + 'px; right: auto; top: auto;';
      } else if (position === 'top-right') {
        posStyles = 'top: ' + bottomOffset + 'px; right: ' + sideOffset + 'px; bottom: auto; left: auto;';
      } else if (position === 'bottom-center') {
        posStyles = 'bottom: ' + bottomOffset + 'px; left: 50%; transform: translateX(-50%); right: auto; top: auto;';
      } else {
        // bottom-right
        posStyles = 'bottom: ' + bottomOffset + 'px; right: ' + sideOffset + 'px; left: auto; top: auto;';
      }

      // Sizing
      var padStyle = 'padding: 12px 20px; font-size: 14px;';
      if (size === 'compact') padStyle = 'padding: 8px 14px; font-size: 12px;';
      if (size === 'spacious') padStyle = 'padding: 16px 26px; font-size: 16px;';
      if (theme === 'orb') padStyle = 'width: 56px; height: 56px; padding: 0; justify-content: center;';

      // Theme colors
      var bgStyle = 'background: linear-gradient(135deg, #4f46e5 0%, #7c3aed 100%); color: #ffffff;';
      var borderStyle = 'border: none;';
      var shadowStyle = 'box-shadow: 0 10px 25px -5px rgba(79, 70, 229, 0.4);';
      var radiusStyle = 'border-radius: ' + (wConfig.borderRadius != null ? wConfig.borderRadius + 'px' : '9999px') + ';';
      var activeBg = wConfig.activeColor || '#ef4444';

      if (wConfig.primaryColor) {
        var end = wConfig.gradientEnd || wConfig.primaryColor;
        bgStyle = 'background: linear-gradient(135deg, ' + wConfig.primaryColor + ' 0%, ' + end + ' 100%); color: ' + (wConfig.textColor || '#ffffff') + ';';
        shadowStyle = 'box-shadow: 0 10px 25px -5px ' + wConfig.primaryColor + '66;';
      } else if (theme === 'cyberpunk') {
        bgStyle = 'background: #090d16; color: #22d3ee;';
        borderStyle = 'border: 1px solid #06b6d4;';
        shadowStyle = 'box-shadow: 0 0 20px rgba(6, 182, 212, 0.35);';
        activeBg = '#f43f5e';
      } else if (theme === 'minimal') {
        bgStyle = 'background: #ffffff; color: #0f172a;';
        borderStyle = 'border: 1px solid #e2e8f0;';
        shadowStyle = 'box-shadow: 0 10px 25px -5px rgba(0, 0, 0, 0.1);';
        activeBg = '#dc2626';
      } else if (theme === 'emerald') {
        bgStyle = 'background: linear-gradient(135deg, #064e3b 0%, #059669 100%); color: #ffffff;';
        shadowStyle = 'box-shadow: 0 10px 25px -5px rgba(5, 150, 105, 0.4);';
        activeBg = '#e11d48';
      } else if (theme === 'sunset') {
        bgStyle = 'background: linear-gradient(135deg, #e11d48 0%, #ea580c 100%); color: #ffffff;';
        shadowStyle = 'box-shadow: 0 10px 25px -5px rgba(234, 88, 12, 0.4);';
        activeBg = '#7c2d12';
      } else if (theme === 'orb') {
        bgStyle = 'background: linear-gradient(135deg, #4f46e5 0%, #7c3aed 100%); color: #ffffff;';
        radiusStyle = 'border-radius: 50%;';
        shadowStyle = 'box-shadow: 0 12px 28px -4px rgba(79, 70, 229, 0.5);';
      }

      // Generate dynamic style
      var styleEl = document.getElementById('am-widget-dynamic-style');
      if (!styleEl) {
        styleEl = document.createElement('style');
        styleEl.id = 'am-widget-dynamic-style';
        document.head.appendChild(styleEl);
      }

      styleEl.innerHTML = [
        '.am-widget-btn {',
        '  position: fixed; z-index: ' + zIndex + '; ' + posStyles,
        '  display: flex; align-items: center; gap: 10px;',
        '  max-width: calc(100vw - 24px); max-height: 100dvh; box-sizing: border-box;',
        '  margin-bottom: env(safe-area-inset-bottom, 0px);',
        '  font-family: system-ui, -apple-system, sans-serif; font-weight: 600;',
        '  cursor: pointer; transition: transform 0.2s, box-shadow 0.2s, background 0.2s;',
        '  ' + padStyle,
        '  ' + bgStyle,
        '  ' + borderStyle,
        '  ' + radiusStyle,
        '  ' + shadowStyle,
        '}',
        '.am-widget-btn:hover { transform: translateY(-2px); }',
        '.am-widget-btn.active { background: ' + activeBg + ' !important; box-shadow: 0 10px 25px -5px rgba(239, 68, 68, 0.4); }',
        '.am-pulse { width: 10px; height: 10px; border-radius: 50%; background: #22c55e; ' + (pulseStyle === 'none' ? 'display: none !important;' : 'animation: am-ping 1.5s cubic-bezier(0, 0, 0.2, 1) infinite;') + ' }',
        '.am-pulse.speaking { background: #38bdf8; }',
        '.am-pulse.ending { background: #f59e0b; }',
        '@keyframes am-ping { 75%, 100% { transform: scale(2); opacity: 0; } }',
        '.am-widget-tooltip {',
        '  position: fixed; z-index: ' + (zIndex - 1) + ';',
        '  background: #0f172a; color: #f8fafc; font-family: system-ui, sans-serif;',
        '  font-size: 12px; font-weight: 500; padding: 10px 14px; border-radius: 12px;',
        '  border: 1px solid #334155; box-shadow: 0 10px 25px -5px rgba(0,0,0,0.5);',
        '  display: flex; align-items: center; gap: 8px; max-width: min(280px, calc(100vw - 32px)); cursor: pointer;',
        '  margin-bottom: env(safe-area-inset-bottom, 0px);',
        '  animation: am-fade-in 0.25s cubic-bezier(0.16, 1, 0.3, 1);',
        '}',
        '.am-widget-tooltip::after {',
        '  content: ""; position: absolute; width: 10px; height: 10px;',
        '  background: #0f172a; transform: rotate(45deg); pointer-events: none;',
        '}',
        '.am-widget-tooltip.am-pos-bottom-right::after { bottom: -6px; right: 20px; border-right: 1px solid #334155; border-bottom: 1px solid #334155; }',
        '.am-widget-tooltip.am-pos-bottom-left::after { bottom: -6px; left: 20px; border-right: 1px solid #334155; border-bottom: 1px solid #334155; }',
        '.am-widget-tooltip.am-pos-top-right { animation: am-fade-in-down 0.25s cubic-bezier(0.16, 1, 0.3, 1); }',
        '.am-widget-tooltip.am-pos-top-right::after { top: -6px; right: 20px; border-left: 1px solid #334155; border-top: 1px solid #334155; }',
        '.am-widget-tooltip.am-pos-bottom-center { animation: am-fade-in-center 0.25s cubic-bezier(0.16, 1, 0.3, 1); }',
        '.am-widget-tooltip.am-pos-bottom-center::after { bottom: -6px; left: 50%; margin-left: -5px; border-right: 1px solid #334155; border-bottom: 1px solid #334155; }',
        '@media (max-width: 640px) {',
        '  .am-widget-btn { padding: 10px 16px; font-size: 13px; }',
        '  .am-widget-tooltip { font-size: 11px; padding: 8px 12px; }',
        '}',
        '@keyframes am-fade-in { from { opacity: 0; transform: translateY(6px); } to { opacity: 1; transform: translateY(0); } }',
        '@keyframes am-fade-in-down { from { opacity: 0; transform: translateY(-6px); } to { opacity: 1; transform: translateY(0); } }',
        '@keyframes am-fade-in-center { from { opacity: 0; transform: translate(-50%, 6px); } to { opacity: 1; transform: translate(-50%, 0); } }',
        '.am-tooltip-close { margin-left: auto; opacity: 0.6; cursor: pointer; padding: 2px 4px; border-radius: 4px; font-size: 14px; line-height: 1; flex-shrink: 0; }',
        '.am-tooltip-close:hover { opacity: 1; background: rgba(255,255,255,0.1); }'
      ].join('\n');

      // Update Icon SVG
      var iconContainer = document.getElementById('am-btn-icon');
      if (iconContainer) {
        iconContainer.innerHTML = this._getIconSvg(wConfig.iconType || 'phone');
      }

      // Update Tooltip Callout Bubble
      var tooltipEl = document.getElementById('am-widget-tooltip');
      if (tooltipEl) tooltipEl.remove();

      var tooltipText = wConfig.tooltipText || '';
      var tooltipEnabled = wConfig.tooltipEnabled !== false && tooltipText.trim().length > 0;

      if (tooltipEnabled) {
        var tip = document.createElement('div');
        tip.id = 'am-widget-tooltip';
        var posClass = 'am-pos-bottom-right';
        if (position === 'bottom-left') posClass = 'am-pos-bottom-left';
        else if (position === 'top-right') posClass = 'am-pos-top-right';
        else if (position === 'bottom-center') posClass = 'am-pos-bottom-center';
        tip.className = 'am-widget-tooltip ' + posClass;

        var textSpan = document.createElement('span');
        textSpan.textContent = tooltipText;
        textSpan.style.lineHeight = '1.35';
        var closeSpan = document.createElement('span');
        closeSpan.className = 'am-tooltip-close';
        closeSpan.id = 'am-tip-close';
        closeSpan.textContent = '\u00d7';
        tip.appendChild(textSpan);
        tip.appendChild(closeSpan);

        var self = this;
        tip.addEventListener('click', function (e) {
          if (e.target && e.target.id === 'am-tip-close') {
            e.stopPropagation();
            tip.style.display = 'none';
          } else {
            self.startCall();
          }
        });

        root.appendChild(tip);

        // Measure actual rendered button height so gap is always clean across Compact/Standard/Spacious/Orb
        var btnEl = document.getElementById('am-widget-btn');
        var btnHeight = btnEl ? Math.ceil(btnEl.getBoundingClientRect().height) : 0;
        var gapPx = (btnHeight > 0 ? btnHeight : 52) + 12;

        if (position === 'bottom-left') {
          tip.style.bottom = (bottomOffset + gapPx) + 'px';
          tip.style.left = sideOffset + 'px';
          tip.style.right = 'auto';
          tip.style.top = 'auto';
        } else if (position === 'top-right') {
          tip.style.top = (bottomOffset + gapPx) + 'px';
          tip.style.right = sideOffset + 'px';
          tip.style.bottom = 'auto';
          tip.style.left = 'auto';
        } else if (position === 'bottom-center') {
          tip.style.bottom = (bottomOffset + gapPx) + 'px';
          tip.style.left = '50%';
          tip.style.transform = 'translateX(-50%)';
          tip.style.right = 'auto';
          tip.style.top = 'auto';
        } else {
          tip.style.bottom = (bottomOffset + gapPx) + 'px';
          tip.style.right = sideOffset + 'px';
          tip.style.left = 'auto';
          tip.style.top = 'auto';
        }
      }

      // Inject 100% Manual Arbitrary Custom CSS
      var customCssEl = document.getElementById('am-widget-custom-css');
      if (!customCssEl) {
        customCssEl = document.createElement('style');
        customCssEl.id = 'am-widget-custom-css';
        document.head.appendChild(customCssEl);
      }
      customCssEl.innerHTML = wConfig.customCss || '';
    },

    // Optional floating widget UI
    _renderDefaultUi: function () {
      var existing = document.getElementById('automatemind-widget-root');
      if (existing) return;

      var root = document.createElement('div');
      root.id = 'automatemind-widget-root';
      root.innerHTML = [
        '<button id="am-call-btn" class="am-widget-btn">',
        '  <span id="am-status-dot" class="am-pulse" style="display:none;"></span>',
        '  <span id="am-btn-icon"></span>',
        '  <span id="am-btn-text">Voice Agent</span>',
        '</button>'
      ].join('');

      document.body.appendChild(root);

      this._applyWidgetCustomization();

      var btn = document.getElementById('am-call-btn');
      var self = this;
      btn.addEventListener('click', function () {
        if (self.state === 'idle') {
          self.startCall();
        } else {
          self.endCall();
        }
      });
    },

    _updateUi: function () {
      var btn = document.getElementById('am-call-btn');
      var text = document.getElementById('am-btn-text');
      var dot = document.getElementById('am-status-dot');
      if (!btn || !text || !dot) return;

      var agentTitle = (this.siteConfig && this.siteConfig.agentName) || 'Voice Agent';
      var wConfig = (this.siteConfig && this.siteConfig.widgetConfig) || {};
      var isOrb = wConfig.theme === 'orb';

      // Custom or default state text
      var idleTxt = isOrb ? '' : (wConfig.idleLabel ? wConfig.idleLabel.replace('{agent}', agentTitle) : 'Talk to ' + agentTitle);
      var connectingTxt = isOrb ? '' : 'Connecting...';
      var listeningTxt = isOrb ? '' : (wConfig.activeLabel || 'Listening (End Call)');
      var speakingTxt = isOrb ? '' : (wConfig.speakingLabel ? wConfig.speakingLabel.replace('{agent}', agentTitle) : agentTitle + ' Speaking...');
      var endingTxt = isOrb ? '' : 'Ending Call...';

      switch (this.state) {
        case 'idle':
          btn.className = 'am-widget-btn';
          text.textContent = idleTxt;
          dot.style.display = 'none';
          break;
        case 'requesting_microphone':
          btn.className = 'am-widget-btn active';
          text.textContent = isOrb ? '' : 'Allow Microphone...';
          dot.style.display = 'inline-block';
          break;
        case 'connecting':
        case 'initializing':
          btn.className = 'am-widget-btn active';
          text.textContent = connectingTxt;
          dot.style.display = 'inline-block';
          break;
        case 'listening':
          btn.className = 'am-widget-btn active';
          text.textContent = listeningTxt;
          dot.style.display = 'inline-block';
          dot.className = 'am-pulse';
          break;
        case 'speaking':
          btn.className = 'am-widget-btn active';
          text.textContent = speakingTxt;
          dot.style.display = 'inline-block';
          dot.className = 'am-pulse speaking';
          break;
        case 'ending':
          btn.className = 'am-widget-btn active';
          text.textContent = endingTxt;
          dot.style.display = 'inline-block';
          dot.className = 'am-pulse ending';
          break;
        case 'error':
          btn.className = 'am-widget-btn';
          var shortErr = this.lastErrorMessage && this.lastErrorMessage.toLowerCase().indexOf('daily call limit') !== -1
            ? 'Daily Limit Reached'
            : (this.lastErrorMessage && this.lastErrorMessage.toLowerCase().indexOf('microphone') !== -1
                ? 'Enable Mic (Retry)'
                : 'Error (Retry)');
          text.textContent = isOrb ? '' : shortErr;
          dot.style.display = 'none';
          break;
      }
    }
  };

  window.AutomateMind = AutomateMind;

  // Auto-init if script tag present
  if (scriptSiteId) {
    if (document.readyState === 'loading') {
      document.addEventListener('DOMContentLoaded', function () { AutomateMind.init(); });
    } else {
      AutomateMind.init();
    }
  }

})(window, document);
