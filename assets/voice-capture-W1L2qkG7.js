// Runs on the audio rendering thread in a mono, 16 kHz AudioContext.
class VoiceCapture extends AudioWorkletProcessor {
  constructor() {
    super();
    this.parts = [];
    this.length = 0;
    this.startFrame = undefined;
    this.done = false;
    this.port.onmessage = ({ data: endFrame }) => {
      this.done = true;
      // The main thread stopped the microphone at endFrame. A render quantum
      // can race that event, so trim to the frame captured on release.
      const length = Math.max(0, Math.min(this.length, endFrame - (this.startFrame ?? endFrame)));
      const samples = new Int16Array(length);
      for (let offset = 0; offset < length; offset += sampleRate) {
        samples.set(this.parts[offset / sampleRate].subarray(0, length - offset), offset);
      }
      this.parts = [];
      this.port.postMessage(samples, [samples.buffer]);
    };
  }

  process(inputs) {
    if (this.done) return false;
    const input = inputs[0][0];
    const limit = 300 * sampleRate;
    if (!input || this.length >= limit) return true;
    this.startFrame ??= currentFrame;
    const count = Math.min(input.length, limit - this.length);
    for (let i = 0; i < count; i++, this.length++) {
      const offset = this.length % sampleRate;
      if (offset === 0) this.parts.push(new Int16Array(sampleRate));
      const value = Math.max(-1, Math.min(1, input[i]));
      this.parts[this.parts.length - 1][offset] = Math.round(value * (value < 0 ? 32768 : 32767));
    }
    if (this.length === limit) this.port.postMessage('limit');
    // Leave the output silent to avoid playing the microphone through speakers.
    return true;
  }
}

registerProcessor('ddraw-voice-capture', VoiceCapture);
