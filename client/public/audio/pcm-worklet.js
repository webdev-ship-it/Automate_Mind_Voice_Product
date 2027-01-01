/**
 * AutomateMind Voice Platform - Off-Main-Thread PCM16 AudioWorklet Processor
 *
 * Captures mono Float32 microphone samples on the dedicated audio rendering thread,
 * computes RMS volume level, downsamples smoothly to 16kHz Linear PCM16 using
 * box-filter averaging (reduces aliasing on mobile mics), and transfers Int16
 * frames back to the main thread in ~20-40ms chunks for low-latency streaming.
 */

class Pcm16DownsampleProcessor extends AudioWorkletProcessor {
  constructor() {
    super();
    this.targetSampleRate = 16000;
    // Emit chunks of ~512 16kHz samples (~32ms per packet) for responsive VAD & barge-in
    this.chunkSize = 512;
    this.outBuffer = new Int16Array(this.chunkSize);
    this.outIndex = 0;
    this.sumSquares = 0;
    this.sampleCount = 0;
    this.ratio = sampleRate / this.targetSampleRate;
    this.phase = 0;
    this.acc = 0;
    this.accCount = 0;
  }

  process(inputs) {
    const input = inputs[0];
    if (!input || !input[0] || input[0].length === 0) {
      return true;
    }

    const channel = input[0];

    for (let i = 0; i < channel.length; i++) {
      const sample = channel[i];
      this.sumSquares += sample * sample;
      this.sampleCount += 1;

      if (sampleRate === this.targetSampleRate) {
        const clamped = Math.max(-1, Math.min(1, sample));
        this.outBuffer[this.outIndex++] = clamped < 0 ? clamped * 0x8000 : clamped * 0x7fff;
      } else {
        this.acc += sample;
        this.accCount += 1;
        this.phase += 1;
        if (this.phase >= this.ratio) {
          this.phase -= this.ratio;
          const avg = this.accCount > 0 ? this.acc / this.accCount : sample;
          const clamped = Math.max(-1, Math.min(1, avg));
          this.outBuffer[this.outIndex++] = clamped < 0 ? clamped * 0x8000 : clamped * 0x7fff;
          this.acc = 0;
          this.accCount = 0;
        }
      }

      if (this.outIndex >= this.chunkSize) {
        const rms = this.sampleCount > 0 ? Math.sqrt(this.sumSquares / this.sampleCount) : 0;
        const packet = this.outBuffer.slice(0, this.outIndex);
        this.port.postMessage({ pcm16: packet.buffer, rms }, [packet.buffer]);
        this.outIndex = 0;
        this.sumSquares = 0;
        this.sampleCount = 0;
      }
    }

    return true;
  }
}

registerProcessor('pcm16-downsample-processor', Pcm16DownsampleProcessor);
