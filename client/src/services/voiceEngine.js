/**
 * ============================================================================
 * AutomateMind Voice Platform - Web Audio DSP Processing Engine
 * ============================================================================
 * 
 * Purpose:
 *   Builds and operates real-time audio filter graphs using the browser's native
 *   Web Audio API (`AudioContext`).
 * 
 * Key Audio Signal Chain Architecture:
 *   Incoming Audio Stream (PCM16 / Speech)
 *      │
 *      ▼
 *   1. High-Pass Filter (80Hz rumble cut)
 *      │
 *      ▼
 *   2. Low-Shelf Filter (Bass weight ~120Hz)
 *      │
 *      ▼
 *   3. Peaking Filter (Low-mid warmth ~450Hz)
 *      │
 *      ▼
 *   4. Peaking Filter (Vocal body & intelligibility ~1.1kHz)
 *      │
 *      ▼
 *   5. Peaking Filter (Presence & consonant articulation ~3.2kHz)
 *      │
 *      ▼
 *   6. High-Shelf Filter (Treble brilliance ~7.5kHz)
 *      │
 *      ▼
 *   7. High-Shelf Filter (Airiness & breath shimmer ~14kHz)
 *      │
 *      ▼
 *   8. Dynamics Compressor (Leveler preventing harsh telephone peaks)
 *      │
 *      ▼
 *   9. Master Output Gain -> audioCtx.destination (Speakers / Headphones)
 * 
 * Architecture Role: Digital Signal Processing (DSP) & Audio Engine (Service Layer)
 */

/**
 * Builds a chain of Web Audio API BiquadFilterNodes matching user DSP settings.
 * 
 * @param {AudioContext} audioCtx - Active Web Audio context
 * @param {Object} dsp - DSP slider settings (0 to 100 for each frequency band)
 * @returns {Object} Input node, output node, and references to filter nodes for live tweaking
 */
export function buildDspChain(audioCtx, dsp = {}) {
  // Normalize slider values (defaults to 50% neutral)
  const bassVal = dsp.bass != null ? dsp.bass : 50;
  const warmthVal = dsp.lowMidWarmth != null ? dsp.lowMidWarmth : 50;
  const bodyVal = dsp.vocalBody != null ? dsp.vocalBody : 50;
  const presenceVal = dsp.presence != null ? dsp.presence : 50;
  const trebleVal = dsp.treble != null ? dsp.treble : 50;
  const airinessVal = dsp.airiness != null ? dsp.airiness : 50;
  const volumeVal = dsp.volume != null ? dsp.volume : 80;

  // 1. High-Pass Rumble Filter: Cleans sub-audible mic pops below 75Hz
  const highPass = audioCtx.createBiquadFilter();
  highPass.type = 'highpass';
  highPass.frequency.value = 75;

  // 2. Low-Shelf Filter: Bass warmth and chest resonance (~120Hz)
  // Maps 0-100 slider to -12dB to +12dB
  const bassFilter = audioCtx.createBiquadFilter();
  bassFilter.type = 'lowshelf';
  bassFilter.frequency.value = 120;
  bassFilter.gain.value = ((bassVal - 50) / 50) * 12;

  // 3. Low-Mid Peaking Filter: Proximity warmth (~450Hz)
  const warmthFilter = audioCtx.createBiquadFilter();
  warmthFilter.type = 'peaking';
  warmthFilter.frequency.value = 450;
  warmthFilter.Q.value = 1.0;
  warmthFilter.gain.value = ((warmthVal - 50) / 50) * 10;

  // 4. Vocal Body Filter: Core speech intelligibility (~1100Hz)
  const bodyFilter = audioCtx.createBiquadFilter();
  bodyFilter.type = 'peaking';
  bodyFilter.frequency.value = 1100;
  bodyFilter.Q.value = 1.2;
  bodyFilter.gain.value = ((bodyVal - 50) / 50) * 9;

  // 5. Presence Filter: Consonant crispness & diction (~3200Hz)
  const presenceFilter = audioCtx.createBiquadFilter();
  presenceFilter.type = 'peaking';
  presenceFilter.frequency.value = 3200;
  presenceFilter.Q.value = 1.1;
  presenceFilter.gain.value = ((presenceVal - 50) / 50) * 11;

  // 6. Treble High-Shelf: Upper clarity (~7500Hz)
  const trebleFilter = audioCtx.createBiquadFilter();
  trebleFilter.type = 'highshelf';
  trebleFilter.frequency.value = 7500;
  trebleFilter.gain.value = ((trebleVal - 50) / 50) * 12;

  // 7. Airiness High-Shelf: Silky top-end sheen (~13500Hz)
  const airinessFilter = audioCtx.createBiquadFilter();
  airinessFilter.type = 'highshelf';
  airinessFilter.frequency.value = 13500;
  airinessFilter.gain.value = ((airinessVal - 50) / 50) * 14;

  // 8. Dynamics Compressor: Smooths sudden loud audio spikes
  const compressor = audioCtx.createDynamicsCompressor();
  compressor.threshold.setValueAtTime(-18, audioCtx.currentTime);
  compressor.knee.setValueAtTime(12, audioCtx.currentTime);
  compressor.ratio.setValueAtTime(4, audioCtx.currentTime);
  compressor.attack.setValueAtTime(0.003, audioCtx.currentTime);
  compressor.release.setValueAtTime(0.15, audioCtx.currentTime);

  // 9. Master Gain
  const masterGain = audioCtx.createGain();
  const targetGain = Math.max(0, Math.min(2.0, (volumeVal / 100) * 1.25));
  masterGain.gain.setValueAtTime(targetGain, audioCtx.currentTime);

  // Connect the entire filter graph serially
  highPass.connect(bassFilter);
  bassFilter.connect(warmthFilter);
  warmthFilter.connect(bodyFilter);
  bodyFilter.connect(presenceFilter);
  presenceFilter.connect(trebleFilter);
  trebleFilter.connect(airinessFilter);
  airinessFilter.connect(compressor);
  compressor.connect(masterGain);

  const updateParameters = (newDsp = {}) => {
    const b = newDsp.bass != null ? newDsp.bass : 50;
    const w = newDsp.lowMidWarmth != null ? newDsp.lowMidWarmth : 50;
    const bo = newDsp.vocalBody != null ? newDsp.vocalBody : 50;
    const p = newDsp.presence != null ? newDsp.presence : 50;
    const t = newDsp.treble != null ? newDsp.treble : 50;
    const a = newDsp.airiness != null ? newDsp.airiness : 50;
    const v = newDsp.volume != null ? newDsp.volume : 80;

    bassFilter.gain.setValueAtTime(((b - 50) / 50) * 12, audioCtx.currentTime);
    warmthFilter.gain.setValueAtTime(((w - 50) / 50) * 10, audioCtx.currentTime);
    bodyFilter.gain.setValueAtTime(((bo - 50) / 50) * 8, audioCtx.currentTime);
    presenceFilter.gain.setValueAtTime(((p - 50) / 50) * 10, audioCtx.currentTime);
    trebleFilter.gain.setValueAtTime(((t - 50) / 50) * 12, audioCtx.currentTime);
    airinessFilter.gain.setValueAtTime(((a - 50) / 50) * 14, audioCtx.currentTime);
    masterGain.gain.setValueAtTime(Math.max(0, Math.min(2.0, (v / 100) * 1.25)), audioCtx.currentTime);
  };

  return {
    inputNode: highPass,
    outputNode: masterGain,
    updateParameters,
    filters: {
      highPass,
      bassFilter,
      warmthFilter,
      bodyFilter,
      presenceFilter,
      trebleFilter,
      airinessFilter,
      compressor,
      masterGain,
    },
  };
}

/**
 * Background Office Ambience Layer Player
 * Manages looping authentic office background audio with soft fading and subscriber state.
 */
class RealOfficeAmbienceManager {
  constructor() {
    this.audio = null;
    this.isPlaying = false;
    this.listeners = new Set();
  }

  subscribe(listener) {
    if (typeof listener === 'function') {
      this.listeners.add(listener);
      listener(this.isPlaying);
      return () => {
        this.listeners.delete(listener);
      };
    }
    return () => {};
  }

  _notify() {
    for (const listener of this.listeners) {
      try {
        listener(this.isPlaying);
      } catch (e) {}
    }
  }

  getAudio() {
    if (!this.audio && typeof Audio !== 'undefined') {
      try {
        const audio = new Audio('/assets/aistudio/office_background_noise_b58532d6.mp3');
        audio.loop = true;
        audio.preload = 'auto';
        audio.crossOrigin = 'anonymous';
        this.audio = audio;
      } catch (e) {
        console.warn('[VoiceEngine] Ambience audio element notice:', e);
      }
    }
    return this.audio;
  }

  play(volumePercent = 18) {
    const audio = this.getAudio();
    if (!audio) return;
    const vol = Math.max(0, Math.min(1.0, (Number(volumePercent) / 100) * 0.75));
    if (vol <= 0) {
      this.stop();
      return;
    }
    audio.volume = vol;
    audio.play().catch((err) => {
      console.warn('[VoiceEngine] Background ambience autoplay notice:', err?.message || err);
    });
    this.isPlaying = true;
    this._notify();
  }

  setVolume(volumePercent) {
    const audio = this.getAudio();
    if (!audio) return;
    const vol = Math.max(0, Math.min(1.0, (Number(volumePercent) / 100) * 0.75));
    audio.volume = vol;
    if (this.isPlaying && vol <= 0) {
      this.stop();
    }
  }

  stop() {
    if (this.audio) {
      try {
        this.audio.pause();
        this.audio.currentTime = 0;
      } catch (e) {}
    }
    this.isPlaying = false;
    this._notify();
  }
}

export const realOfficeAmbience = new RealOfficeAmbienceManager();

/**
 * Voice Sample Player for Studio Auditioning
 * Plays base64 WAV speech chunks through dry or processed DSP chains.
 */
class SamplePlayer {
  constructor() {
    this.audioCtx = null;
    this.currentSource = null;
    this.currentDspChain = null;
  }

  getDspChain() {
    return this.currentDspChain;
  }

  getAudioContext() {
    if (!this.audioCtx) {
      const AudioCtxClass = window.AudioContext || window.webkitAudioContext;
      this.audioCtx = new AudioCtxClass();
    }
    if (this.audioCtx.state === 'suspended') {
      this.audioCtx.resume();
    }
    return this.audioCtx;
  }

  async play(base64Wav, dspSettings = null, onEnded = null) {
    this.stop();
    const ctx = this.getAudioContext();

    // Decode base64 into binary ArrayBuffer
    const binaryStr = window.atob(base64Wav);
    const bytes = new Uint8Array(binaryStr.length);
    for (let i = 0; i < binaryStr.length; i++) {
      bytes[i] = binaryStr.charCodeAt(i);
    }

    const audioBuffer = await ctx.decodeAudioData(bytes.buffer.slice(0));
    const source = ctx.createBufferSource();
    source.buffer = audioBuffer;

    if (dspSettings) {
      // Connect through studio DSP filter chain
      this.currentDspChain = buildDspChain(ctx, dspSettings);
      source.connect(this.currentDspChain.inputNode);
      this.currentDspChain.outputNode.connect(ctx.destination);
    } else {
      this.currentDspChain = null;
      // Dry un-processed reference output
      source.connect(ctx.destination);
    }

    source.onended = () => {
      this.currentSource = null;
      this.currentDspChain = null;
      if (onEnded) onEnded();
    };

    this.currentSource = source;
    source.start(0);
  }

  /**
   * Plays an audio sample supporting both legacy positional and modern options arguments.
   * 
   * @param {string} base64Wav - Base64 encoded WAV audio buffer
   * @param {Object} [options={}] - Playback configuration
   * @param {boolean} [options.bypassDsp=false] - When true, routes dry directly to destination
   * @param {Object} [options.dspConfig=null] - Equalization and compressor profile
   * @param {Function} [options.onEnded=null] - Callback invoked when playback finishes
   * @returns {Promise<void>}
   */
  async playSample(base64Wav, options = {}) {
    const { bypassDsp = false, dspConfig = null, onEnded = null } = options;
    const dspSettings = bypassDsp ? null : (dspConfig || {});
    return this.play(base64Wav, dspSettings, onEnded);
  }

  stop() {
    if (this.currentSource) {
      try {
        this.currentSource.stop();
      } catch (e) {}
      this.currentSource = null;
    }
    this.currentDspChain = null;
  }
}

export const samplePlayer = new SamplePlayer();
