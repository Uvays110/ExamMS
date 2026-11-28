// Voice I/O for JARVIS.
//   AudioEngine   — one shared AudioContext + output analyser (drives the core)
//   MicCapture    — microphone → 16 kHz frames → voice-activity detection
//   Speaker       — ordered playback queue for synthesized sentences
//   speakBrowser  — device voice (speechSynthesis) fallback
//   BrowserRecognizer — browser speech recognition fallback

export class AudioError extends Error {
  constructor(code, message) {
    super(message || code);
    this.code = code;
  }
}

// ── Shared audio context ────────────────────────────────────────────────
export class AudioEngine {
  constructor() {
    this.ctx = null;
    this.simLevel = 0;
    this.browserSpeaking = false;
  }

  ensure() {
    if (!this.ctx) {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) throw new AudioError("unsupported");
      this.ctx = new AC({ latencyHint: "interactive" });
      this.out = this.ctx.createGain();
      this.analyser = this.ctx.createAnalyser();
      this.analyser.fftSize = 1024;
      this.analyser.smoothingTimeConstant = 0.4;
      this.out.connect(this.analyser);
      this.analyser.connect(this.ctx.destination);
      this.buf = new Float32Array(this.analyser.fftSize);
      this.ctx.addEventListener?.("statechange", () => this.onStateChange?.(this.ctx.state));
    }
    if (this.ctx.state !== "running") this.ctx.resume().catch(() => {});
    return this.ctx;
  }

  // Call from a user gesture (tap/click): unlocks Web Audio and speechSynthesis on iOS.
  unlock() {
    try {
      const ctx = this.ensure();
      const b = ctx.createBuffer(1, 1, ctx.sampleRate);
      const src = ctx.createBufferSource();
      src.buffer = b;
      src.connect(ctx.destination);
      src.start(0);
    } catch {
      /* ignore */
    }
    try {
      if ("speechSynthesis" in window && !this.ttsUnlocked) {
        const u = new SpeechSynthesisUtterance(" ");
        u.volume = 0;
        window.speechSynthesis.speak(u);
        this.ttsUnlocked = true;
      }
    } catch {
      /* ignore */
    }
  }

  get running() {
    return this.ctx?.state === "running";
  }

  // 0..1 loudness of what JARVIS is saying right now.
  outputLevel() {
    if (this.browserSpeaking) {
      this.simLevel *= 0.92;
      return Math.min(1, 0.18 + this.simLevel + Math.random() * 0.08);
    }
    if (!this.analyser || !this.playing) return 0;
    this.analyser.getFloatTimeDomainData(this.buf);
    let sum = 0;
    for (let i = 0; i < this.buf.length; i++) sum += this.buf[i] * this.buf[i];
    const rms = Math.sqrt(sum / this.buf.length);
    const db = 20 * Math.log10(rms + 1e-7);
    return Math.max(0, Math.min(1, (db + 48) / 36));
  }
}

// ── WAV encoding (16-bit PCM mono) ──────────────────────────────────────
export function encodeWav(frames, rate = 16000) {
  const total = frames.reduce((n, f) => n + f.length, 0);
  let peak = 0;
  for (const f of frames) for (let i = 0; i < f.length; i++) peak = Math.max(peak, Math.abs(f[i]));
  const gain = peak > 0 && peak < 0.35 ? Math.min(4, 0.7 / peak) : 1; // gentle normalisation of quiet speech
  const buffer = new ArrayBuffer(44 + total * 2);
  const v = new DataView(buffer);
  const str = (o, s) => [...s].forEach((c, i) => v.setUint8(o + i, c.charCodeAt(0)));
  str(0, "RIFF");
  v.setUint32(4, 36 + total * 2, true);
  str(8, "WAVE");
  str(12, "fmt ");
  v.setUint32(16, 16, true);
  v.setUint16(20, 1, true);
  v.setUint16(22, 1, true);
  v.setUint32(24, rate, true);
  v.setUint32(28, rate * 2, true);
  v.setUint16(32, 2, true);
  v.setUint16(34, 16, true);
  str(36, "data");
  v.setUint32(40, total * 2, true);
  let o = 44;
  for (const f of frames) {
    for (let i = 0; i < f.length; i++) {
      const s = Math.max(-1, Math.min(1, f[i] * gain));
      v.setInt16(o, s < 0 ? s * 0x8000 : s * 0x7fff, true);
      o += 2;
    }
  }
  return new Blob([buffer], { type: "audio/wav" });
}

function mapGetUserMediaError(err) {
  const name = err?.name || "";
  if (name === "NotAllowedError" || name === "PermissionDeniedError" || name === "SecurityError") return new AudioError("denied");
  if (name === "NotFoundError" || name === "DevicesNotFoundError" || name === "OverconstrainedError") return new AudioError("notfound");
  if (name === "NotReadableError" || name === "TrackStartError" || name === "AbortError") return new AudioError("busy");
  return new AudioError("unsupported", err?.message);
}

// ── Microphone + voice-activity detection ───────────────────────────────
// Events: level(not dispatched; read .level), speechstart, speechend {wav, durationMs},
//         speechcancel, lost, muted, unmuted
export class MicCapture extends EventTarget {
  constructor(engine) {
    super();
    this.engine = engine;
    this.level = 0;
    this.mode = "listen"; // "listen" | "barge" | "off"
    this.silenceMs = 850;
    this.maxMs = 30_000;
    this.active = false;
    this.resetVad();
  }

  resetVad() {
    this.vad = { noise: 0.004, echo: 0.004, above: 0, inSpeech: false, frames: [], pre: [], voiced: 0, silent: 0 };
  }

  emit(type, detail) {
    this.dispatchEvent(new CustomEvent(type, { detail }));
  }

  async start() {
    if (this.active) return;
    if (!window.isSecureContext) throw new AudioError("insecure");
    if (!navigator.mediaDevices?.getUserMedia) throw new AudioError("unsupported");
    const ctx = this.engine.ensure();
    let stream;
    try {
      stream = await navigator.mediaDevices.getUserMedia({
        audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true, channelCount: 1 },
      });
    } catch (err) {
      throw mapGetUserMediaError(err);
    }
    this.stream = stream;
    const track = stream.getAudioTracks()[0];
    if (!track) throw new AudioError("notfound");
    this.track = track;
    track.addEventListener("ended", () => {
      if (this.active) this.emit("lost");
    });
    track.addEventListener("mute", () => this.active && this.emit("muted"));
    track.addEventListener("unmute", () => this.active && this.emit("unmuted"));

    this.source = ctx.createMediaStreamSource(stream);
    this.sink = ctx.createGain();
    this.sink.gain.value = 0;
    this.sink.connect(ctx.destination);
    if (ctx.audioWorklet && typeof AudioWorkletNode !== "undefined") {
      if (!this.engine.workletReady) this.engine.workletReady = ctx.audioWorklet.addModule("/js/capture-worklet.js");
      await this.engine.workletReady;
      this.node = new AudioWorkletNode(ctx, "jarvis-capture", { numberOfInputs: 1, numberOfOutputs: 1, outputChannelCount: [1] });
      this.node.port.onmessage = (e) => this.onFrame(e.data);
    } else {
      this.node = this.scriptProcessorFallback(ctx);
    }
    this.source.connect(this.node);
    this.node.connect(this.sink);
    this.resetVad();
    this.active = true;
  }

  scriptProcessorFallback(ctx) {
    const node = ctx.createScriptProcessor(2048, 1, 1);
    const ratio = ctx.sampleRate / 16000;
    let pos = 0;
    let prev = 0;
    let frame = new Float32Array(320);
    let idx = 0;
    node.onaudioprocess = (e) => {
      const ch = e.inputBuffer.getChannelData(0);
      const n = ch.length;
      while (pos < n - 1) {
        const i0 = Math.floor(pos);
        const f = pos - i0;
        const s0 = i0 < 0 ? prev : ch[i0];
        frame[idx++] = s0 + (ch[i0 + 1] - s0) * f;
        if (idx === 320) {
          this.onFrame(frame);
          frame = new Float32Array(320);
          idx = 0;
        }
        pos += ratio;
      }
      pos -= n;
      prev = ch[n - 1];
    };
    return node;
  }

  stop() {
    this.active = false;
    try {
      this.source?.disconnect();
      this.node?.disconnect();
      this.sink?.disconnect();
    } catch {
      /* ignore */
    }
    if (this.node?.port) this.node.port.onmessage = null;
    this.stream?.getTracks().forEach((t) => t.stop());
    this.stream = null;
    this.node = null;
    this.level = 0;
    this.resetVad();
  }

  // Ignore speech onsets for a moment (e.g. the room echo right after JARVIS stops talking).
  holdOff(ms) {
    this.deafUntil = performance.now() + ms;
  }

  setMode(mode) {
    if (mode === this.mode) return;
    const wasOff = this.mode === "off";
    this.mode = mode;
    if (mode === "barge") {
      this.bargeSince = performance.now();
      this.vad.echo = this.vad.noise;
    }
    if (mode === "off" || wasOff) {
      // drop any half-captured utterance when (re)enabling
      const v = this.vad;
      v.inSpeech = false;
      v.frames = [];
      v.pre = [];
      v.above = 0;
    }
  }

  onFrame(frame) {
    let sum = 0;
    for (let i = 0; i < frame.length; i++) sum += frame[i] * frame[i];
    const rms = Math.sqrt(sum / frame.length);
    const db = 20 * Math.log10(rms + 1e-7);
    this.level = Math.max(0, Math.min(1, (db + 58) / 40));
    if (!this.active || this.mode === "off") return;

    const v = this.vad;
    const barge = this.mode === "barge";
    const now = performance.now();
    // While JARVIS talks, the first moments only measure how much of its own
    // voice leaks into the microphone (echo floor) before barge-in is allowed.
    const warming = barge && now - this.bargeSince < 450;
    const startThr = barge ? Math.max(v.noise * 4.5, v.echo * 2.6, 0.03) : Math.max(v.noise * 3.2, 0.012);
    const stopThr = Math.max(v.noise * 2.0, barge ? 0.018 : 0.008);
    const need = barge ? 12 : 4;
    if (!v.inSpeech && (rms < startThr || warming)) {
      // Floors only learn from frames that don't look like the student's voice.
      v.noise = rms < v.noise ? v.noise * 0.9 + rms * 0.1 : v.noise * 0.997 + rms * 0.003;
      v.noise = Math.min(0.05, Math.max(0.0015, v.noise));
      if (barge) v.echo = warming ? Math.max(v.echo * 0.9 + rms * 0.1, v.echo * 0.98) : v.echo * 0.97 + rms * 0.03;
    }
    if (warming && !v.inSpeech) {
      v.above = 0;
      v.pre.push(frame);
      if (v.pre.length > 24) v.pre.shift();
      return;
    }

    v.pre.push(frame);
    if (v.pre.length > 24) v.pre.shift();

    if (!v.inSpeech) {
      if (this.deafUntil && performance.now() < this.deafUntil) {
        v.above = 0;
        return;
      }
      v.above = rms > startThr ? v.above + 1 : Math.max(0, v.above - 1);
      if (v.above >= need) {
        v.inSpeech = true;
        v.frames = v.pre.slice();
        v.voiced = v.above;
        v.silent = 0;
        this.emit("speechstart", { barge });
      }
      return;
    }

    v.frames.push(frame);
    if (rms > stopThr) {
      v.voiced++;
      v.silent = 0;
    } else {
      v.silent++;
    }
    const durationMs = v.frames.length * 20;
    if (v.silent * 20 >= this.silenceMs || durationMs >= this.maxMs) {
      const keepTail = Math.max(0, v.silent - 12); // keep ~240 ms of trailing silence
      const frames = v.frames.slice(0, v.frames.length - keepTail);
      const voiced = v.voiced;
      v.inSpeech = false;
      v.above = 0;
      v.frames = [];
      v.pre = [];
      if (voiced >= 10) this.emit("speechend", { wav: encodeWav(frames), durationMs: frames.length * 20 });
      else this.emit("speechcancel");
    }
  }
}

// ── Device voice (speechSynthesis) ──────────────────────────────────────
let voicesCache = [];
function loadVoices() {
  try {
    voicesCache = window.speechSynthesis?.getVoices() || [];
  } catch {
    voicesCache = [];
  }
  return voicesCache;
}
if ("speechSynthesis" in window) {
  loadVoices();
  window.speechSynthesis.addEventListener?.("voiceschanged", loadVoices);
}

function pickVoice(lang) {
  const voices = voicesCache.length ? voicesCache : loadVoices();
  if (lang === "ru") {
    return voices.find((v) => /^ru/i.test(v.lang) && /Yuri|Milena|Google/i.test(v.name)) || voices.find((v) => /^ru/i.test(v.lang)) || null;
  }
  const gb = voices.filter((v) => /^en[-_]GB/i.test(v.lang));
  return (
    gb.find((v) => /Daniel|Arthur|Oliver|George|Malcolm|Google UK English Male|Ryan|Thomas/i.test(v.name)) ||
    gb[0] ||
    voices.find((v) => /^en[-_]US/i.test(v.lang) && /Google|Samantha|Alex|Aaron/i.test(v.name)) ||
    voices.find((v) => /^en/i.test(v.lang)) ||
    null
  );
}

// Split mixed English/Russian text so each part gets a fitting voice.
function scriptRuns(text) {
  const runs = [];
  const re = /[«“"'(]?[Ѐ-ӿ][Ѐ-ӿ\s,.;:!?«»"'—–\-()0-9]*/g;
  let last = 0;
  let m;
  while ((m = re.exec(text))) {
    if (m.index > last) runs.push({ lang: "en", text: text.slice(last, m.index) });
    runs.push({ lang: "ru", text: m[0] });
    last = m.index + m[0].length;
  }
  if (last < text.length) runs.push({ lang: "en", text: text.slice(last) });
  return runs.filter((r) => /[\p{L}\p{N}]/u.test(r.text));
}

export function browserTtsAvailable() {
  return "speechSynthesis" in window && typeof SpeechSynthesisUtterance !== "undefined";
}

export function speakBrowser(engine, text, { slow = false, signal } = {}) {
  return new Promise((resolve) => {
    if (!browserTtsAvailable()) return resolve();
    const synth = window.speechSynthesis;
    const runs = scriptRuns(text);
    let i = 0;
    let done = false;
    let timer;
    const finish = () => {
      if (done) return;
      done = true;
      clearTimeout(timer);
      engine.browserSpeaking = false;
      signal?.removeEventListener("abort", onAbort);
      resolve();
    };
    const onAbort = () => {
      try {
        synth.cancel();
      } catch {
        /* ignore */
      }
      finish();
    };
    signal?.addEventListener("abort", onAbort, { once: true });
    const next = () => {
      if (done) return;
      if (i >= runs.length) return finish();
      const run = runs[i++];
      const u = new SpeechSynthesisUtterance(run.text.trim());
      const voice = pickVoice(run.lang);
      if (voice) u.voice = voice;
      u.lang = voice?.lang || (run.lang === "ru" ? "ru-RU" : "en-GB");
      u.rate = slow ? 0.82 : 0.98;
      u.pitch = 0.95;
      u.onboundary = () => (engine.simLevel = 0.55 + Math.random() * 0.4);
      u.onstart = () => {
        engine.browserSpeaking = true;
        engine.simLevel = 0.6;
      };
      u.onend = () => next();
      u.onerror = () => next();
      clearTimeout(timer);
      // iOS sometimes never fires onend — guard with a generous estimate.
      timer = setTimeout(next, 2500 + run.text.length * 95);
      synth.speak(u);
    };
    if (synth.speaking || synth.pending) synth.cancel();
    next();
  });
}

// ── Playback queue for synthesized sentences ────────────────────────────
// Each item fetches its audio as soon as it is queued (so sentence N+1
// downloads while N plays) and items always play in order.
// Events: chunkstart {item}, chunkend {item}, drain, degraded {code}
export class Speaker extends EventTarget {
  constructor(engine, { fetchAudio, useBrowser = () => false, slow = () => false }) {
    super();
    this.engine = engine;
    this.fetchAudio = fetchAudio;
    this.useBrowser = useBrowser;
    this.slow = slow;
    this.queue = [];
    this.playing = null;
    this.sealed = true;
    this.generation = 0;
  }

  emit(type, detail) {
    this.dispatchEvent(new CustomEvent(type, { detail }));
  }

  get busy() {
    return Boolean(this.playing) || this.queue.length > 0 || !this.sealed;
  }

  begin() {
    this.stop();
    this.sealed = false;
    this.drained = false;
  }

  say(text, previous = "") {
    const item = { text, previous, controller: new AbortController(), gen: this.generation };
    if (!this.useBrowser()) {
      item.ready = this.fetchAudio(text, previous, item.controller.signal)
        .then((arrayBuffer) => this.decode(arrayBuffer))
        .catch((err) => {
          if (item.controller.signal.aborted) return null;
          item.error = err;
          return null;
        });
    }
    this.queue.push(item);
    this.pump();
    return item;
  }

  seal() {
    this.sealed = true;
    this.checkDrain();
  }

  decode(arrayBuffer) {
    const ctx = this.engine.ensure();
    return new Promise((resolve, reject) => {
      const p = ctx.decodeAudioData(arrayBuffer, resolve, reject);
      if (p && typeof p.then === "function") p.then(resolve, reject);
    });
  }

  async pump() {
    if (this.playing || !this.queue.length) return this.checkDrain();
    const item = this.queue[0];
    this.playing = item;
    const gen = this.generation;
    let buffer = null;
    if (item.ready) buffer = await item.ready;
    if (gen !== this.generation) return;
    this.emit("chunkstart", { item });
    if (buffer) {
      await this.playBuffer(buffer, item);
    } else {
      if (item.ready && item.error) this.emit("degraded", { code: item.error.code || "tts_failed", error: item.error });
      await speakBrowser(this.engine, item.text, { slow: this.slow(), signal: item.controller.signal });
    }
    if (gen !== this.generation) return;
    this.queue.shift();
    this.playing = null;
    this.emit("chunkend", { item });
    this.pump();
  }

  playBuffer(buffer, item) {
    return new Promise((resolve) => {
      const ctx = this.engine.ensure();
      const src = ctx.createBufferSource();
      src.buffer = buffer;
      src.connect(this.engine.out);
      item.source = src;
      this.engine.playing = true;
      let settled = false;
      const done = () => {
        if (settled) return;
        settled = true;
        this.engine.playing = false;
        clearTimeout(guard);
        resolve();
      };
      src.onended = done;
      item.controller.signal.addEventListener("abort", done, { once: true });
      // Guard against a suspended context never firing `ended`.
      const guard = setTimeout(done, buffer.duration * 1000 + 4000);
      try {
        src.start();
      } catch {
        done();
      }
    });
  }

  checkDrain() {
    if (!this.playing && !this.queue.length && this.sealed && !this.drained) {
      this.drained = true;
      this.emit("drain");
    }
    if (this.playing || this.queue.length || !this.sealed) this.drained = false;
  }

  // Stop immediately and forget everything queued.
  stop() {
    this.generation++;
    for (const item of [this.playing, ...this.queue]) {
      if (!item) continue;
      item.controller.abort();
      try {
        item.source?.stop();
      } catch {
        /* ignore */
      }
    }
    try {
      if (this.engine.browserSpeaking || window.speechSynthesis?.speaking) window.speechSynthesis.cancel();
    } catch {
      /* ignore */
    }
    this.engine.playing = false;
    this.engine.browserSpeaking = false;
    this.queue = [];
    this.playing = null;
    this.sealed = true;
    this.drained = true;
  }
}

// ── Browser speech recognition fallback ─────────────────────────────────
// Events: interim {text}, final {text}, error {code}
export class BrowserRecognizer extends EventTarget {
  static supported() {
    return Boolean(window.SpeechRecognition || window.webkitSpeechRecognition);
  }

  constructor() {
    super();
    this.active = false;
    this.paused = false;
    this.buffer = "";
  }

  emit(type, detail) {
    this.dispatchEvent(new CustomEvent(type, { detail }));
  }

  start(lang = "en-US") {
    this.lang = lang;
    this.active = true;
    this.paused = false;
    this.spawn();
  }

  spawn() {
    if (!this.active || this.paused) return;
    const R = window.SpeechRecognition || window.webkitSpeechRecognition;
    const rec = new R();
    rec.lang = this.lang;
    rec.continuous = true;
    rec.interimResults = true;
    rec.maxAlternatives = 1;
    rec.onresult = (e) => {
      let interim = "";
      for (let i = e.resultIndex; i < e.results.length; i++) {
        const r = e.results[i];
        if (r.isFinal) this.buffer += `${r[0].transcript} `;
        else interim += r[0].transcript;
      }
      this.emit("interim", { text: (this.buffer + interim).trim() });
      clearTimeout(this.flushTimer);
      this.flushTimer = setTimeout(() => this.flush(), interim ? 1400 : 700);
    };
    rec.onerror = (e) => {
      if (e.error === "not-allowed" || e.error === "service-not-allowed") {
        this.active = false;
        this.emit("error", { code: "denied" });
      } else if (e.error === "network") {
        this.emit("error", { code: "network" });
      } else if (e.error === "audio-capture") {
        this.emit("error", { code: "notfound" });
      }
    };
    rec.onend = () => {
      if (this.rec === rec) this.rec = null;
      if (this.active && !this.paused) setTimeout(() => this.spawn(), 250);
    };
    this.rec = rec;
    try {
      rec.start();
    } catch {
      /* already started */
    }
  }

  flush() {
    const text = this.buffer.trim();
    this.buffer = "";
    if (text) this.emit("final", { text });
  }

  pause() {
    this.paused = true;
    clearTimeout(this.flushTimer);
    this.buffer = "";
    try {
      this.rec?.abort();
    } catch {
      /* ignore */
    }
  }

  resume() {
    if (!this.active) return;
    this.paused = false;
    if (!this.rec) this.spawn();
  }

  stop() {
    this.active = false;
    this.pause();
  }
}
