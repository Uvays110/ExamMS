// Free speech engine: everything runs inside the phone's browser.
//   speak()   — British voice via the built-in speech synthesis
//   listen()  — speech recognition (Safari on iPhone, Chrome on Android/desktop)
//   record()  — record yourself to compare with the model (MediaRecorder)
//   level()   — 0..1 activity used to animate the 3D core
import { store } from "./store.js?v=2.1.0";

const Rec = typeof window !== "undefined" ? window.SpeechRecognition || window.webkitSpeechRecognition : null;
export const TTS_OK = typeof window !== "undefined" && "speechSynthesis" in window && typeof SpeechSynthesisUtterance !== "undefined";
export const STT_OK = Boolean(Rec);
export const REC_OK = typeof MediaRecorder !== "undefined" && Boolean(navigator.mediaDevices?.getUserMedia);

const state = { speaking: false, listening: false, level: 0, voices: [], finish: null, session: null, recorder: null };
const BRITISH = /Daniel|Arthur|Oliver|George|Malcolm|Serena|Kate|Martha|Stephanie|Fiona|Google UK English|Sonia|Libby|Ryan|Thomas|Hazel|Susan|Emily|Harry|Jamie|Maisie/i;

// ── Voices ───────────────────────────────────────────────────────────────
function loadVoices() {
  try {
    state.voices = window.speechSynthesis.getVoices() || [];
  } catch {
    state.voices = [];
  }
  return state.voices;
}
if (TTS_OK) {
  loadVoices();
  try {
    window.speechSynthesis.addEventListener("voiceschanged", loadVoices);
  } catch {
    window.speechSynthesis.onvoiceschanged = loadVoices;
  }
}

export function voicesReady(timeout = 1500) {
  return new Promise((resolve) => {
    if (!TTS_OK || loadVoices().length) return resolve(state.voices);
    let done = false;
    const finish = () => {
      if (done) return;
      done = true;
      resolve(loadVoices());
    };
    try {
      window.speechSynthesis.addEventListener("voiceschanged", finish, { once: true });
    } catch {
      /* ignore */
    }
    setTimeout(finish, timeout);
  });
}

const score = (v) =>
  (/^en[-_]GB/i.test(v.lang) ? 100 : 0) + (BRITISH.test(v.name) ? 20 : 0) + (/enhanced|premium|natural|neural/i.test(v.name) ? 10 : 0) + (v.localService ? 2 : 0);

export function englishVoices() {
  return loadVoices()
    .filter((v) => /^en[-_]/i.test(v.lang))
    .sort((a, b) => score(b) - score(a));
}

export function currentVoice() {
  const voices = englishVoices();
  const saved = store.get("voiceURI");
  return voices.find((v) => v.voiceURI === saved) || voices[0] || null;
}

export const isBritish = (v) => Boolean(v && /^en[-_]GB/i.test(v.lang));

export function rate() {
  return store.get("speed", "normal") === "slow" ? 0.72 : 0.92;
}

// iOS only allows speech after a tap: call this inside the first tap.
// Never while the microphone is open — it would disturb the recording.
export function unlock() {
  if (!TTS_OK || state.unlocked || state.listening) return;
  try {
    const u = new SpeechSynthesisUtterance(" ");
    u.volume = 0;
    window.speechSynthesis.speak(u);
    state.unlocked = true;
  } catch {
    /* ignore */
  }
}

// ── Speaking ─────────────────────────────────────────────────────────────
export function stopSpeaking() {
  if (!TTS_OK) return;
  try {
    window.speechSynthesis.cancel();
  } catch {
    /* ignore */
  }
  state.finish?.();
}

export function speak(text, { slow = false, onWord } = {}) {
  if (!TTS_OK || !text) return Promise.resolve();
  const wasBusy = state.speaking || window.speechSynthesis.speaking;
  stopSpeaking();
  return new Promise((resolve) => {
    const start = () => {
      const u = new SpeechSynthesisUtterance(String(text).replace(/___/g, "…"));
      const voice = currentVoice();
      if (voice) u.voice = voice;
      u.lang = voice?.lang || "en-GB";
      u.rate = slow ? 0.68 : rate();
      u.pitch = 1;
      let finished = false;
      const done = () => {
        if (finished) return;
        finished = true;
        clearTimeout(timer);
        state.speaking = false;
        if (state.finish === done) state.finish = null;
        resolve();
      };
      u.onstart = () => {
        state.speaking = true;
        state.level = 0.6;
      };
      u.onboundary = () => {
        state.level = 0.5 + Math.random() * 0.45;
        onWord?.();
      };
      u.onend = done;
      u.onerror = done;
      // Some mobile browsers never fire "end" — never hang the lesson.
      const timer = setTimeout(done, 2000 + (String(text).length * 95) / u.rate);
      state.finish = done;
      state.speaking = true;
      window.speechSynthesis.speak(u);
      try {
        window.speechSynthesis.resume();
      } catch {
        /* ignore */
      }
    };
    // Chrome drops an utterance queued in the same tick as cancel().
    if (wasBusy) setTimeout(start, 80);
    else start();
  });
}

export async function speakAll(lines, gap = 350) {
  for (const line of lines) {
    await speak(line);
    await new Promise((r) => setTimeout(r, gap));
  }
}

// ── Listening (speech recognition) ───────────────────────────────────────
// Returns { promise, stop, hold }. The promise resolves with
// { text, alternatives, error, started }.
//   stop()    — finish now and use what has been heard so far
//   hold(on)  — push-to-talk: while held, keep listening through pauses
// iOS Safari does not always end recognition by itself when the learner
// stops talking, so a session also ends after a short silence. Timers start
// only once the browser reports that the microphone is really capturing, so
// time spent on the permission prompt is not counted.
export function listen({ onInterim, onActivity, onStart, maxMs = 20000, silenceMs = 2000, noSpeechMs = 8000 } = {}) {
  if (!STT_OK) return { promise: Promise.resolve({ text: "", alternatives: [], error: "unsupported", started: false }), stop() {}, hold() {} };
  stopSpeaking();
  stopRecording();
  abortListening();
  const rec = new Rec();
  rec.lang = store.get("recLang", "en-GB");
  rec.interimResults = true;
  rec.maxAlternatives = 5;
  rec.continuous = false;

  let finalText = "";
  let interim = "";
  let error = null;
  let started = false; // the browser reported that the microphone is capturing
  let heard = false; // at least one result arrived
  let holding = false;
  let stopping = false;
  let ended = false;
  const alternatives = [];
  const timers = { silence: 0, noSpeech: 0, cap: 0, fallback: 0, safety: 0 };
  const clear = (name) => {
    clearTimeout(timers[name]);
    timers[name] = 0;
  };
  let resolve;
  const promise = new Promise((r) => (resolve = r));
  const session = { rec, finish: null };

  const finish = (code) => {
    if (ended) return;
    ended = true;
    Object.keys(timers).forEach(clear);
    if (code && !error) error = code;
    if (state.session === session) {
      state.session = null;
      state.listening = false;
    }
    const text = (finalText || interim).replace(/\s+/g, " ").trim();
    resolve({ text, alternatives, error: text ? null : error, started });
  };
  session.finish = finish;

  const stop = () => {
    if (ended || stopping) return;
    stopping = true;
    ["silence", "noSpeech", "cap", "safety"].forEach(clear);
    try {
      rec.stop();
    } catch {
      finish();
      return;
    }
    timers.fallback = setTimeout(() => finish(), 1500); // iOS may never send "end"
  };
  const armSilence = () => {
    clear("silence");
    if (!holding && !stopping) timers.silence = setTimeout(stop, silenceMs);
  };
  const armNoSpeech = () => {
    clear("noSpeech");
    if (holding || heard || stopping) return;
    timers.noSpeech = setTimeout(() => {
      if (!heard) {
        error = error || "no-speech";
        stop();
      }
    }, noSpeechMs);
  };
  const capturing = () => {
    if (started || ended) return;
    started = true;
    clear("safety");
    armNoSpeech();
    timers.cap = setTimeout(stop, holding ? Math.max(maxMs, 30000) : maxMs);
    onStart?.();
  };

  rec.onstart = capturing;
  rec.onaudiostart = capturing;
  rec.onsoundstart = rec.onspeechstart = () => {
    capturing();
    state.level = 0.7;
    onActivity?.();
  };
  rec.onresult = (e) => {
    capturing();
    heard = true;
    clear("noSpeech");
    interim = "";
    for (let i = e.resultIndex; i < e.results.length; i++) {
      const r = e.results[i];
      if (r.isFinal) {
        finalText += ` ${r[0].transcript}`;
        alternatives.push(Array.from(r).map((a) => a.transcript));
      } else {
        interim += r[0].transcript;
      }
    }
    state.level = 0.85;
    onActivity?.();
    onInterim?.(`${finalText} ${interim}`.replace(/\s+/g, " ").trim());
    armSilence();
  };
  rec.onerror = (e) => {
    error = e.error || "error";
  };
  rec.onend = () => finish();

  state.session = session;
  // If capture never begins (a permission prompt left open, a stuck
  // service), give up eventually instead of hanging.
  timers.safety = setTimeout(() => {
    if (!started) {
      error = error || "no-speech";
      stop();
    }
  }, 45000);
  try {
    rec.start();
    state.listening = true;
    state.level = 0.4;
  } catch {
    finish("busy");
  }
  return {
    promise,
    stop,
    hold(on) {
      holding = Boolean(on);
      if (ended || stopping) return;
      if (holding) {
        clear("silence");
        clear("noSpeech");
        if (started) {
          clear("cap");
          timers.cap = setTimeout(stop, Math.max(maxMs, 30000));
        }
      } else if (heard) armSilence();
      else armNoSpeech();
    },
  };
}

export function abortListening() {
  const s = state.session;
  state.session = null;
  state.listening = false;
  if (!s) return;
  try {
    s.rec.abort();
  } catch {
    /* ignore */
  }
  s.finish("aborted");
}

export const isListening = () => Boolean(state.session);

// Friendly Russian explanations for recognition problems.
export function listenError(code) {
  switch (code) {
    case "aborted":
      return "";
    case "not-allowed":
      return "Нет доступа к микрофону. На iPhone нажмите «аА» слева в адресной строке Safari → «Настройки веб-сайта» → «Микрофон» → «Разрешить». Потом нажмите на микрофон ещё раз.";
    case "service-not-allowed":
      return "Распознавание речи выключено. На iPhone включите диктовку: Настройки → Основные → Клавиатура → «Включение диктовки».";
    case "no-speech":
      return "Я ничего не услышал. Нажмите на микрофон и говорите громче, ближе к телефону.";
    case "audio-capture":
      return "Микрофон занят или не найден. Закончите звонок или запись в другом приложении и попробуйте снова.";
    case "network":
      return "Для распознавания речи нужен интернет. Проверьте подключение.";
    case "language-not-supported":
      return "Этот язык распознавания не поддерживается. Смените язык в настройках (en-GB / en-US).";
    case "unsupported":
      return "Этот браузер не умеет распознавать речь. Откройте сайт в Safari на iPhone или в Chrome на Android. Пока можно ответить текстом.";
    case "busy":
      return "Микрофон ещё занят. Подождите секунду и попробуйте снова.";
    default:
      return "Не получилось распознать речь. Попробуйте ещё раз.";
  }
}

// Microphone permission as far as the browser tells us: granted, denied, prompt or unknown.
export async function micPermission() {
  try {
    const p = await navigator.permissions?.query({ name: "microphone" });
    return p?.state || "unknown";
  } catch {
    return "unknown";
  }
}

// ── Microphone check: permission + live input level ──────────────────────
// Call from a tap. Records from the microphone for `ms` and reports the
// level (0..1) so the learner can see that the phone really hears them.
// Returns { promise → { ok, peak, error }, stop() }.
export function testMicrophone({ ms = 5000, onLevel } = {}) {
  let stopped = false;
  const AC = window.AudioContext || window.webkitAudioContext;
  let ctx = null;
  try {
    ctx = AC ? new AC() : null; // created inside the tap so iOS lets it run
    ctx?.resume?.();
  } catch {
    ctx = null;
  }
  const promise = (async () => {
    if (!navigator.mediaDevices?.getUserMedia) {
      ctx?.close?.();
      return { ok: false, peak: 0, error: "unsupported" };
    }
    stopSpeaking();
    stopRecording();
    abortListening();
    let stream;
    try {
      stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true } });
    } catch (e) {
      ctx?.close?.();
      const name = e?.name || "";
      return { ok: false, peak: 0, error: name === "NotAllowedError" || name === "SecurityError" ? "not-allowed" : "audio-capture" };
    }
    state.listening = true;
    let peak = -1;
    try {
      if (ctx) {
        if (ctx.state === "suspended") await ctx.resume().catch(() => {});
        const analyser = ctx.createAnalyser();
        analyser.fftSize = 1024;
        ctx.createMediaStreamSource(stream).connect(analyser);
        const buf = new Uint8Array(analyser.fftSize);
        peak = 0;
        const t0 = performance.now();
        await new Promise((done) => {
          const step = () => {
            analyser.getByteTimeDomainData(buf);
            let sum = 0;
            for (let i = 0; i < buf.length; i++) {
              const v = (buf[i] - 128) / 128;
              sum += v * v;
            }
            const rms = Math.sqrt(sum / buf.length);
            peak = Math.max(peak, rms);
            const lvl = Math.min(1, rms * 6);
            state.level = Math.max(state.level, lvl);
            onLevel?.(lvl);
            if (stopped || performance.now() - t0 >= ms) done();
            else requestAnimationFrame(step);
          };
          step();
        });
      } else {
        await new Promise((done) => setTimeout(done, Math.min(ms, 2000)));
      }
    } finally {
      stream.getTracks().forEach((t) => t.stop());
      ctx?.close?.();
      state.listening = false;
      onLevel?.(0);
    }
    return { ok: true, peak, error: null };
  })();
  return {
    promise,
    stop() {
      stopped = true;
    },
  };
}

// ── Recording yourself (pronunciation compare) ───────────────────────────
function stopRecording() {
  const mr = state.recorder;
  state.recorder = null;
  try {
    if (mr && mr.state !== "inactive") mr.stop();
  } catch {
    /* ignore */
  }
}

export async function record({ maxMs = 7000 } = {}) {
  if (!REC_OK) throw new Error("unsupported");
  stopSpeaking();
  abortListening();
  stopRecording();
  const stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true } });
  const types = ["audio/mp4", "audio/webm;codecs=opus", "audio/webm", "audio/ogg"];
  const type = types.find((t) => MediaRecorder.isTypeSupported?.(t)) || "";
  const mr = new MediaRecorder(stream, type ? { mimeType: type } : undefined);
  const chunks = [];
  mr.ondataavailable = (e) => e.data && e.data.size && chunks.push(e.data);
  state.recorder = mr;
  state.listening = true;
  const finished = new Promise((resolve) => {
    mr.onstop = () => {
      stream.getTracks().forEach((t) => t.stop());
      if (state.recorder === mr) state.recorder = null;
      if (!state.session) state.listening = false;
      const blob = new Blob(chunks, { type: mr.mimeType || type || "audio/mp4" });
      resolve({ blob, url: URL.createObjectURL(blob) });
    };
  });
  mr.start();
  const timer = setTimeout(() => mr.state !== "inactive" && mr.stop(), maxMs);
  return {
    finished,
    stop() {
      clearTimeout(timer);
      if (mr.state !== "inactive") mr.stop();
      return finished;
    },
  };
}

export function playUrl(url) {
  return new Promise((resolve) => {
    const a = new Audio(url);
    a.onended = resolve;
    a.onerror = resolve;
    state.speaking = true;
    a.play().catch(resolve);
  }).finally(() => {
    state.speaking = false;
  });
}

// ── Activity level for the 3D core ───────────────────────────────────────
export function level() {
  const t = performance.now();
  if (state.speaking) {
    state.level *= 0.93;
    return Math.min(1, 0.22 + state.level + Math.abs(Math.sin(t / 95)) * 0.12);
  }
  if (state.listening) {
    state.level *= 0.95;
    return Math.min(1, 0.12 + state.level + Math.abs(Math.sin(t / 160)) * 0.08);
  }
  return 0;
}

export function status() {
  if (state.speaking) return "speaking";
  if (state.listening) return "listening";
  return "idle";
}
