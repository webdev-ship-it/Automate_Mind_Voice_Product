/**
 * ============================================================================
 * AutomateMind Voice Platform - Telecom Audio Sound Generator
 * ============================================================================
 * 
 * Purpose:
 *   Synthesizes authentic telecom audio signals directly via the browser's Web
 *   Audio API without requiring external audio asset files:
 *     1. Telecom Hangup / Call Drop Tone: Authentic dual-frequency tone burst
 *        (480Hz + 620Hz standard US telephone busy signal) that plays when a call ends.
 *     2. Line Connect Chime: Soft rising chord confirming audio line establishment.
 * 
 * Architecture Role: Audio Synthesis & Telecom Signal Generator (Service Layer)
 */

/**
 * Plays an authentic telephone line-drop tone sequence.
 * Generates two simultaneous sine oscillators (480Hz and 620Hz) pulsed three times
 * with rapid envelope decays to signal that the telecom line has cleared.
 * 
 * @param {AudioContext} [audioCtx=null] - Active Web Audio context (creates one if null)
 * @param {number} [volume=0.5] - Volume level (0.0 to 1.0)
 * @returns {Promise<void>} Resolves when the tone sequence finishes
 */
export function playCallDropTone(audioCtx = null, volume = 0.5) {
  return new Promise((resolve) => {
    let internalCtx = false;
    let ctx = audioCtx;

    if (!ctx && typeof window !== 'undefined') {
      try {
        const AudioCtxClass = window.AudioContext || window.webkitAudioContext;
        ctx = new AudioCtxClass();
        internalCtx = true;
      } catch {
        resolve();
        return;
      }
    }

    if (!ctx) {
      resolve();
      return;
    }

    try {
      if (ctx.state === 'suspended') {
        ctx.resume().catch(() => {});
      }

      const now = ctx.currentTime;
      const burstDuration = 0.12;
      const pauseDuration = 0.08;
      const totalPulses = 3;

      for (let i = 0; i < totalPulses; i++) {
        const startTime = now + i * (burstDuration + pauseDuration);
        const stopTime = startTime + burstDuration;

        // Dual Tone Multi-Frequency (DTMF) 480Hz & 620Hz call-progress busy tones
        const osc1 = ctx.createOscillator();
        const osc2 = ctx.createOscillator();
        const gain = ctx.createGain();

        osc1.type = 'sine';
        osc1.frequency.setValueAtTime(480, startTime);

        osc2.type = 'sine';
        osc2.frequency.setValueAtTime(620, startTime);

        // Exponential volume envelope for click-free tone onset and release
        gain.gain.setValueAtTime(0.001, startTime);
        gain.gain.linearRampToValueAtTime(volume * 0.4, startTime + 0.015);
        gain.gain.setValueAtTime(volume * 0.4, stopTime - 0.02);
        gain.gain.exponentialRampToValueAtTime(0.0001, stopTime);

        osc1.connect(gain);
        osc2.connect(gain);
        gain.connect(ctx.destination);

        osc1.start(startTime);
        osc2.start(startTime);
        osc1.stop(stopTime);
        osc2.stop(stopTime);
      }

      const totalTime = totalPulses * (burstDuration + pauseDuration);
      setTimeout(() => {
        if (internalCtx && ctx) {
          try { ctx.close(); } catch {}
        }
        resolve();
      }, totalTime * 1000 + 40);
    } catch {
      if (internalCtx && ctx) {
        try { ctx.close(); } catch {}
      }
      resolve();
    }
  });
}

/**
 * Plays a pleasant line connection chime when user answers or starts a call.
 * 
 * @param {AudioContext} audioCtx - Active Web Audio context
 * @param {number} [volume=0.4] - Volume level (0.0 to 1.0)
 * @returns {Promise<void>} Resolves when chime finishes
 */
export function playLineConnectChime(audioCtx, volume = 0.4) {
  return new Promise((resolve) => {
    if (!audioCtx) {
      resolve();
      return;
    }

    try {
      const now = audioCtx.currentTime;
      const osc = audioCtx.createOscillator();
      const gain = audioCtx.createGain();

      osc.type = 'sine';
      osc.frequency.setValueAtTime(523.25, now); // C5
      osc.frequency.exponentialRampToValueAtTime(659.25, now + 0.12); // E5

      gain.gain.setValueAtTime(0.001, now);
      gain.gain.linearRampToValueAtTime(volume * 0.35, now + 0.03);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.25);

      osc.connect(gain);
      gain.connect(audioCtx.destination);

      osc.start(now);
      osc.stop(now + 0.26);

      setTimeout(resolve, 280);
    } catch (e) {
      resolve();
    }
  });
}
