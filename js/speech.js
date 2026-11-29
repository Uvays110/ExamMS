// Free speech engine: everything runs inside the phone's browser.
//   speak()   — British voice via the built-in speech synthesis
//   listen()  — speech recognition (Safari on iPhone, Chrome on Android/desktop)
//   record()  — record yourself to compare with the model (MediaRecorder)
//   level()   — 0..1 activity used to animate the 3D core
import { store } from "./store.js";

const Rec = typeof window !== "undefined" ? window.SpeechRecognition || window.webkitSpeechRecognition : null;
export const TTS_OK = typeof window !== "undefined" && "speechSynthesis" in window && typeof SpeechSynthesisUtterance !== "undefined";
export const STT_OK = Boolean(Rec);
export const REC_OK = typeof MediaRecorder !== "undefined" && Boolean(navigator.mediaDevices?.getUserMedia);

const state = { speaking: false, listening: false, level: 0, voices: [], finish: null, rec: null };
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
export function unlock() {
  if (!TTS_OK || state.unlocked) return;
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

// ── Listening ────────────────────────────────────────────────────────────
// Returns { promise, stop } — promise resolves with { text, alternatives, error }.
export function listen({ onInterim, maxMs = 9000, continuous = false } = {}) {
  if (!STT_OK) return { promise: Promise.resolve({ text: "", alternatives: [], error: "unsupported" }), stop() {} };
  stopSpeaking();
  abortListening();
  const rec = new Rec();
  rec.lang = store.get("recLang", "en-GB");
  rec.interimResults = true;
  rec.maxAlternatives = 5;
  rec.continuous = continuous;
  state.rec = rec;
  let finalText = "";
  let interim = "";
  let error = null;
  const alternatives = [];
  const promise = new Promise((resolve) => {
    let ended = false;
    const finish = () => {
      if (ended) return;
      ended = true;
      clearTimeout(timer);
      state.listening = false;
      if (state.rec === rec) state.rec = null;
      resolve({ text: (finalText || interim).replace(/\s+/g, " ").trim(), alternatives, error });
    };
    rec.onresult = (e) => {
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
      onInterim?.(`${finalText} ${interim}`.replace(/\s+/g, " ").trim());
    };
    rec.onerror = (e) => {
      error = e.error || "error";
    };
    rec.onend = finish;
    const timer = setTimeout(() => {
      try {
        rec.stop();
      } catch {
        finish();
      }
      setTimeout(finish, 1500);
    }, maxMs);
    try {
      rec.start();
      state.listening = true;
      state.level = 0.4;
    } catch {
      error = "busy";
      finish();
    }
  });
  return {
    promise,
    stop() {
      try {
        rec.stop();
      } catch {
        /* ignore */
      }
    },
  };
}

export function abortListening() {
  try {
    state.rec?.abort();
  } catch {
    /* ignore */
  }
  state.rec = null;
  state.listening = false;
}

// Friendly Russian explanations for recognition problems.
export function listenError(code) {
  switch (code) {
    case "not-allowed":
      return "Нет доступа к микрофону. В Safari нажмите «аА» в адресной строке → Настройки веб-сайта → Микрофон → Разрешить.";
    case "service-not-allowed":
      return "Распознавание речи выключено. На iPhone включите диктовку: Настройки → Основные → Клавиатура → «Включение диктовки».";
    case "no-speech":
      return "Я ничего не услышал. Нажмите на микрофон и говорите громче, ближе к телефону.";
    case "audio-capture":
      return "Микрофон не найден или занят другим приложением.";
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

// ── Recording yourself (pronunciation compare) ───────────────────────────
export async function record({ maxMs = 6000 } = {}) {
  if (!REC_OK) throw new Error("unsupported");
  stopSpeaking();
  abortListening();
  const stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true } });
  const types = ["audio/mp4", "audio/webm;codecs=opus", "audio/webm", "audio/ogg"];
  const type = types.find((t) => MediaRecorder.isTypeSupported?.(t)) || "";
  const mr = new MediaRecorder(stream, type ? { mimeType: type } : undefined);
  const chunks = [];
  mr.ondataavailable = (e) => e.data && e.data.size && chunks.push(e.data);
  state.listening = true;
  const finished = new Promise((resolve) => {
    mr.onstop = () => {
      stream.getTracks().forEach((t) => t.stop());
      state.listening = false;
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
