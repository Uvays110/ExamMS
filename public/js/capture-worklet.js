// AudioWorklet: microphone → 16 kHz mono frames of 20 ms (320 samples).
// A one-pole low-pass (≈7 kHz) runs before linear-interpolation resampling,
// which is plenty for speech recognition and voice-activity detection.
class JarvisCapture extends AudioWorkletProcessor {
  constructor() {
    super();
    this.ratio = sampleRate / 16000;
    this.alpha = Math.min(1, 1 - Math.exp((-2 * Math.PI * 7000) / sampleRate));
    this.lp = 0;
    this.prev = 0;
    this.pos = 0;
    this.frame = new Float32Array(320);
    this.idx = 0;
    this.tmp = new Float32Array(128);
  }

  process(inputs) {
    const input = inputs[0];
    const ch = input && input[0];
    if (!ch || ch.length === 0) return true;
    const n = ch.length;
    if (this.tmp.length !== n) this.tmp = new Float32Array(n);
    const tmp = this.tmp;
    let lp = this.lp;
    for (let i = 0; i < n; i++) {
      lp += this.alpha * (ch[i] - lp);
      tmp[i] = lp;
    }
    this.lp = lp;

    let pos = this.pos;
    while (pos < n - 1) {
      const i0 = Math.floor(pos);
      const f = pos - i0;
      const s0 = i0 < 0 ? this.prev : tmp[i0];
      const s1 = tmp[i0 + 1];
      this.frame[this.idx++] = s0 + (s1 - s0) * f;
      if (this.idx === 320) {
        const out = this.frame;
        this.port.postMessage(out, [out.buffer]);
        this.frame = new Float32Array(320);
        this.idx = 0;
      }
      pos += this.ratio;
    }
    this.pos = pos - n;
    this.prev = tmp[n - 1];
    return true;
  }
}

registerProcessor("jarvis-capture", JarvisCapture);
