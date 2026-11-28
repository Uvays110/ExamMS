// JARVIS conversation engine.
//
// One continuous loop, no button presses between sentences:
//   listening ──(voice activity ends)──▶ thinking: transcribe → stream Claude's reply
//   thinking ──(first sentence voiced)──▶ speaking ──(queue drained)──▶ listening
// The student can interrupt at any time — by voice (barge-in) or by tapping —
// and only what JARVIS actually said is kept in the conversation memory.
import * as api from "./api.js";
import { AudioEngine, AudioError, BrowserRecognizer, MicCapture, Speaker } from "./audio.js";
import { SentenceChunker, TagStreamParser, cleanForSpeech, isLikelyNoise } from "./text.js";
import { sessionStore, store } from "./store.js";

export const COMMANDS = {
  practice: "JARVIS, let's practice English.",
  questions: "JARVIS, ask me questions.",
  correct: "JARVIS, correct my mistakes.",
  explain: "JARVIS, explain a word for me.",
  conversation: "JARVIS, let's have a conversation.",
};

const MODES = ["practice", "questions", "correction", "vocabulary", "conversation"];
const LEVEL_RE = /^(A1|A2|B1|B2|C1|C2)$/;
const HISTORY_MAX = 48;
const HISTORY_KEEP = 32;
const HISTORY_STEP = 16;

let seq = 0;
const uid = (p = "m") => `${p}${Date.now().toString(36)}${(seq++).toString(36)}`;

export class JarvisSession extends EventTarget {
  constructor({ settings }) {
    super();
    this.settings = settings;
    this.engine = new AudioEngine();
    this.mic = new MicCapture(this.engine);
    this.speaker = new Speaker(this.engine, {
      fetchAudio: (text, previous, signal) => api.synthesize(text, previous, { slow: this.settings.slow, signal }),
      useBrowser: () => this.ttsMode === "browser",
      slow: () => this.settings.slow,
    });
    this.recognizer = null;
    this.state = "idle";
    this.sub = "";
    this.active = false;
    this.turn = null;
    this.carry = null;
    this.config = null;
    this.configError = null;
    this.sttMode = "server";
    this.ttsMode = "server";
    this.simMic = 0;
    this.history = sessionStore.get("history", []) || [];
    this.sentSettings = sessionStore.get("sentSettings", null);
    this.estimatedLevel = sessionStore.get("estimatedLevel", null);
    this.mode = sessionStore.get("mode", null);
    this.noticeShown = new Set();
    this.bind();
  }

  emit(type, detail = {}) {
    this.dispatchEvent(new CustomEvent(type, { detail }));
  }

  // ── Wiring ──────────────────────────────────────────────────────────────
  bind() {
    this.speaker.addEventListener("chunkstart", (e) => {
      const { item } = e.detail;
      const turn = item.turn;
      if (!turn || turn !== this.turn || turn.finished) return;
      turn.spoken.push(item.display);
      turn.hadAudio = true;
      if (this.state !== "speaking") this.setState("speaking");
      this.emit("assistant-text", { id: turn.id, text: item.display });
      this.emit("live", { text: item.display });
    });
    this.speaker.addEventListener("drain", () => {
      const turn = this.turn;
      if (turn && turn.done && !turn.finished) this.finishTurn(turn);
    });
    this.speaker.addEventListener("degraded", (e) => {
      const code = String(e.detail.code || "");
      this.notice(code.includes("quota") ? "quota" : "tts");
      // Lasting problems (no credits, bad key, not configured): stop retrying the
      // premium voice for this visit and use the device voice straight away.
      if (/quota|auth|unavailable|not_configured|http_501/.test(code)) this.ttsMode = "browser";
    });

    this.mic.addEventListener("speechstart", () => this.onSpeechStart());
    this.mic.addEventListener("speechend", (e) => this.onSpeechEnd(e.detail));
    this.mic.addEventListener("speechcancel", () => {
      if (this.state === "listening") this.setState("listening", "waiting");
    });
    this.mic.addEventListener("lost", () => this.onMicLost());
    this.mic.addEventListener("muted", () => {
      if (this.active) this.setState("idle", "paused");
    });
    this.mic.addEventListener("unmuted", () => {
      if (this.active && this.state === "idle") this.setState("listening", "waiting");
    });

    this.engine.onStateChange = (s) => {
      if (s === "running") this.emit("clear-error", { kind: "audio" });
      else if (this.active && (s === "interrupted" || s === "suspended")) this.emit("error", { kind: "audio", tone: "warn" });
    };

    window.addEventListener("offline", () => {
      this.interrupt("offline");
      this.emit("error", { kind: "offline", tone: "warn" });
      this.setState("error");
    });
    window.addEventListener("online", () => {
      this.emit("clear-error", { kind: "offline" });
      if (this.state === "error") this.setState(this.active ? "listening" : "idle", "waiting");
      if (!this.config) this.loadConfig();
    });
    document.addEventListener("visibilitychange", () => {
      if (document.hidden && this.state === "speaking") this.interrupt("hidden");
      if (!document.hidden && this.active) {
        this.engine.ensure();
        if (this.state === "idle") this.setState("listening", "waiting");
      }
    });
  }

  // ── Config / preflight ──────────────────────────────────────────────────
  async loadConfig() {
    try {
      this.config = await api.getConfig();
      this.configError = null;
    } catch (err) {
      this.config = null;
      this.configError = err;
    }
    const c = this.config;
    if (c) {
      this.sttMode = c.stt.provider === "browser" ? (BrowserRecognizer.supported() ? "browser" : "none") : "server";
      this.ttsMode = c.tts.provider === "browser" ? "browser" : "server";
    }
    this.emit("config", { config: c, error: this.configError, sttMode: this.sttMode, ttsMode: this.ttsMode });
    return c;
  }

  preflight() {
    if (!this.config) {
      const code = this.configError?.code;
      this.fail(code === "offline" || navigator.onLine === false ? "offline" : code === "network" ? "net" : "noapi", { tone: "danger" });
      return false;
    }
    if (!this.config.llm.configured) {
      this.fail("config", { tone: "danger" });
      return false;
    }
    if (this.config.access.required && !store.get("accessCode")) {
      this.fail("access", { actions: ["settings"] });
      return false;
    }
    return true;
  }

  // ── State ───────────────────────────────────────────────────────────────
  setState(state, sub = "") {
    const prev = this.state;
    this.state = state;
    this.sub = sub;
    if (this.sttMode === "server" && this.mic.active) {
      if (state === "speaking") this.mic.setMode(this.settings.barge ? "barge" : "off");
      else this.mic.setMode("listen");
      if (prev === "speaking" && state !== "speaking") this.mic.holdOff(350);
    }
    if (this.recognizer) {
      if (state === "speaking") this.recognizer.pause();
      else if (this.active) this.recognizer.resume();
    }
    if (state !== "error") clearTimeout(this.errorTimer);
    this.emit("state", { state, sub });
  }

  get inputLevel() {
    if (this.sttMode === "browser") {
      this.simMic *= 0.94;
      return this.simMic;
    }
    return this.mic.level;
  }

  // Audio level that drives the 3D core.
  coreLevel() {
    if (this.state === "speaking") return this.engine.outputLevel();
    if (this.state === "listening") return this.sub === "hearing" ? this.inputLevel : this.inputLevel * 0.5;
    return 0;
  }

  // ── Session control ─────────────────────────────────────────────────────
  async startVoice({ greet = true, command = null } = {}) {
    this.engine.unlock(); // keep first: must run inside the user's tap
    if (this.active) {
      if (command) this.sendText(COMMANDS[command]);
      return true;
    }
    if (!this.config) await this.loadConfig();
    if (!this.preflight()) return false;
    try {
      if (this.sttMode === "server") await this.mic.start();
      else if (this.sttMode === "browser") this.startRecognizer();
      else throw new AudioError("unsupported");
    } catch (err) {
      this.handleMicError(err);
      // A tapped command still gets a spoken answer, even without a microphone.
      if (command) this.sendText(COMMANDS[command]);
      return false;
    }
    this.active = true;
    this.emit("active", { active: true });
    this.emit("clear-error", { kind: "mic" });
    if (this.sttMode === "browser") this.notice("browserEars");
    this.setState("listening", "waiting");
    if (command) this.sendText(COMMANDS[command]);
    else if (greet && !this.history.some((e) => e.role === "assistant")) this.greet();
    return true;
  }

  stopVoice() {
    this.active = false;
    this.interrupt("stop");
    this.sttController?.abort();
    this.carry = null;
    this.mic.stop();
    this.recognizer?.stop();
    this.recognizer = null;
    this.emit("active", { active: false });
    this.setState("idle");
  }

  greet() {
    this.runTurn({ text: "Hello, JARVIS.", hidden: true, event: "session_start" });
  }

  async sendText(text, { bubbleId } = {}) {
    const clean = String(text || "").trim().slice(0, 600);
    if (!clean) return;
    this.engine.unlock();
    if (!this.config) await this.loadConfig();
    if (!this.preflight()) return;
    this.carry = null;
    this.runTurn({ text: clean, bubbleId });
  }

  retryLast() {
    const last = [...this.history].reverse().find((e) => e.role !== "settings");
    if (!last || last.role !== "user") return;
    this.emit("clear-error", { kind: "any" });
    if (!this.preflight()) return;
    this.runTurn({ text: last.text, retry: true, bubbleId: last.bubbleId });
  }

  clearConversation() {
    this.interrupt("clear");
    this.history = [];
    this.sentSettings = null;
    this.estimatedLevel = null;
    this.mode = null;
    this.carry = null;
    this.save();
    this.emit("cleared");
    this.emit("level", { level: null });
    this.emit("mode", { mode: null });
  }

  // ── Microphone input ────────────────────────────────────────────────────
  startRecognizer() {
    const rec = new BrowserRecognizer();
    this.recognizer = rec;
    rec.addEventListener("interim", (e) => {
      if (!this.active || this.state === "speaking") return;
      if (this.state === "thinking" && this.turn && !this.turn.hadAudio) this.interrupt("barge");
      if (this.state !== "listening" || this.sub !== "hearing") this.setState("listening", "hearing");
      this.simMic = 0.75;
      this.emit("live", { text: e.detail.text });
    });
    rec.addEventListener("final", (e) => {
      if (!this.active) return;
      const text = [this.carry?.text, e.detail.text].filter(Boolean).join(" ").trim();
      const bubbleId = this.carry?.bubbleId;
      this.carry = null;
      this.emit("live", { text: "" });
      if (isLikelyNoise(text, 2000)) {
        this.setState("listening", "waiting");
        return;
      }
      this.runTurn({ text, bubbleId });
    });
    rec.addEventListener("error", (e) => {
      if (e.detail.code === "denied") this.handleMicError(new AudioError("denied"));
      else if (e.detail.code === "notfound") this.handleMicError(new AudioError("notfound"));
      else if (e.detail.code === "network") this.fail("stt");
    });
    rec.start("en-US");
  }

  onSpeechStart() {
    if (!this.active) return;
    if (this.state === "speaking") {
      if (!this.settings.barge) return;
      this.interrupt("barge");
    } else if (this.state === "thinking" && this.sub === "thinking" && this.turn && !this.turn.hadAudio) {
      this.interrupt("barge"); // the student simply kept talking — merge both parts
    }
    if (this.state === "thinking" && this.sub === "transcribing") return; // the earlier part is still being transcribed
    this.setState("listening", "hearing");
  }

  async onSpeechEnd({ wav, durationMs }) {
    if (!this.active) return;
    const bubbleId = this.carry?.bubbleId || uid("u");
    const carried = this.carry?.text || "";
    this.carry = { text: carried, bubbleId };
    this.emit("user-pending", { id: bubbleId, text: carried });
    if (this.state !== "speaking") this.setState("thinking", "transcribing");

    this.sttController?.abort();
    const controller = new AbortController();
    this.sttController = controller;
    let text = "";
    try {
      const res = await api.transcribe(wav, controller.signal);
      text = String(res.text || "").trim();
    } catch (err) {
      if (controller.signal.aborted || !this.active) return;
      this.carry = null;
      if (carried) {
        this.runTurn({ text: carried, bubbleId });
        return;
      }
      this.emit("user-discard", { id: bubbleId });
      this.failApi(err, { stage: "stt" });
      return;
    }
    if (controller !== this.sttController || !this.active) return;
    if (isLikelyNoise(text, durationMs)) text = "";
    const merged = [carried, text].filter(Boolean).join(" ").trim();

    // Still talking? Keep collecting and answer once the student pauses.
    if (this.mic.vad.inSpeech) {
      this.carry = { text: merged, bubbleId };
      this.emit("user-pending", { id: bubbleId, text: merged });
      this.setState("listening", "hearing");
      return;
    }
    this.carry = null;
    if (!merged) {
      this.emit("user-discard", { id: bubbleId });
      if (this.state === "thinking") this.setState("listening", "waiting");
      return;
    }
    this.runTurn({ text: merged, bubbleId });
  }

  onMicLost() {
    if (!this.active) return;
    this.stopVoice();
    this.emit("error", { kind: "mic.lost", actions: ["reconnect"], tone: "danger" });
    this.setState("error");
  }

  handleMicError(err) {
    const code = err?.code || "unsupported";
    this.active = false;
    this.mic.stop();
    this.recognizer?.stop();
    this.recognizer = null;
    this.emit("active", { active: false });
    const actions = code === "denied" || code === "unsupported" || code === "insecure" ? ["type"] : ["reconnect", "type"];
    this.emit("error", { kind: `mic.${code}`, actions, tone: "danger" });
    this.setState("error");
    clearTimeout(this.errorTimer);
    this.errorTimer = setTimeout(() => this.state === "error" && this.setState("idle"), 3200);
  }

  // ── A conversational turn ───────────────────────────────────────────────
  currentSettings() {
    return { level: this.settings.level, lang: this.settings.lang };
  }

  settingsEntry(event) {
    const s = this.currentSettings();
    const first = !this.history.some((e) => e.role === "settings");
    const changed = !this.sentSettings || s.level !== this.sentSettings.level || s.lang !== this.sentSettings.lang;
    if (!first && !changed && !event) return null;
    const entry = { role: "settings", level: s.level, lang: s.lang };
    if (first || event) {
      const now = new Date();
      entry.time = `${now.getHours()}:${String(now.getMinutes()).padStart(2, "0")}`;
      entry.event = event || "session_start";
    }
    this.sentSettings = s;
    return entry;
  }

  async runTurn({ text, hidden = false, event = null, retry = false, bubbleId }) {
    if (this.turn) this.interrupt("superseded");
    const turn = {
      id: uid("j"),
      controller: new AbortController(),
      chunks: [],
      spoken: [],
      cards: [],
      stream: "",
      done: false,
      finished: false,
      hadAudio: false,
      userText: text,
      hidden,
      retry,
      bubbleId: bubbleId || uid("u"),
    };
    this.turn = turn;

    if (!retry) {
      const userEntry = { role: "user", text, id: uid("h"), bubbleId: turn.bubbleId, hidden };
      turn.userEntryId = userEntry.id;
      this.history.push(userEntry);
      const s = this.settingsEntry(event);
      if (s) this.history.push(s);
      this.save();
    } else {
      turn.userEntryId = [...this.history].reverse().find((e) => e.role === "user")?.id;
    }
    if (!hidden) this.emit("user", { id: turn.bubbleId, text });
    this.emit("assistant-start", { id: turn.id });
    this.setState("thinking", "thinking");

    const voice = this.settings.voice;
    if (voice) this.speaker.begin();
    let previous = "";
    const chunker = new SentenceChunker((chunk) => {
      if (turn.finished) return;
      turn.chunks.push(chunk);
      if (voice) {
        const item = this.speaker.say(cleanForSpeech(chunk), previous);
        item.turn = turn;
        item.display = chunk;
        previous = chunk;
      } else {
        turn.spoken.push(chunk);
        this.emit("assistant-text", { id: turn.id, text: chunk });
      }
    });
    const parser = new TagStreamParser({
      onText: (t) => chunker.push(t),
      onTag: (tag) => this.handleTag(turn, tag),
    });

    try {
      const result = await api.chat(this.historyForApi(), {
        signal: turn.controller.signal,
        onDelta: (d) => {
          if (turn.finished) return;
          turn.stream += d;
          parser.feed(d);
        },
      });
      if (turn.finished) return;
      parser.end();
      chunker.end();
      turn.done = true;
      if (result.stopReason === "refusal") {
        this.emit("system", { code: "refusal" });
        if (!turn.chunks.length) {
          this.removeHistory(turn.userEntryId);
          this.emit("user-failed", { id: turn.bubbleId });
        }
      }
      if (!turn.chunks.length || !voice) this.finishTurn(turn);
      else this.speaker.seal();
    } catch (err) {
      if (turn.finished || turn.controller.signal.aborted) return;
      turn.finished = true;
      this.speaker.stop();
      if (this.turn === turn) this.turn = null;
      this.emit("assistant-end", { id: turn.id, failed: true });
      this.emit("user-failed", { id: turn.bubbleId });
      this.failApi(err, { stage: "chat" });
    }
  }

  handleTag(turn, tag) {
    const a = tag.attrs || {};
    if (tag.name === "fix") {
      const card = { type: "fix", wrong: a.wrong || "", right: a.right || "", why: tag.body || "" };
      if (!card.right) return;
      turn.cards.push(card);
      this.emit("card", { id: turn.id, card });
    } else if (tag.name === "word") {
      const card = { type: "word", en: a.en || "", ru: a.ru || "", example: tag.body || "" };
      if (!card.en) return;
      turn.cards.push(card);
      this.emit("card", { id: turn.id, card });
    } else if (tag.name === "level") {
      const level = String(tag.body || "").trim().toUpperCase();
      if (LEVEL_RE.test(level)) {
        this.estimatedLevel = level;
        sessionStore.set("estimatedLevel", level);
        this.emit("level", { level });
      }
    } else if (tag.name === "mode") {
      const mode = String(tag.body || "").trim().toLowerCase();
      if (MODES.includes(mode)) {
        this.mode = mode;
        sessionStore.set("mode", mode);
        this.emit("mode", { mode });
      }
    }
  }

  finishTurn(turn) {
    if (turn.finished) return;
    turn.finished = true;
    const text = (turn.spoken.length ? turn.spoken : turn.chunks).join(" ").trim();
    if (text) {
      this.history.push({ role: "assistant", text, raw: turn.stream.trim() || text, cards: turn.cards, id: uid("h") });
      this.save();
    }
    if (this.turn === turn) this.turn = null;
    this.emit("assistant-end", { id: turn.id, empty: !text });
    this.emit("live", { text: "" });
    this.setState(this.active ? "listening" : "idle", "waiting");
  }

  // Stop JARVIS mid-thought or mid-sentence.
  interrupt(reason = "user") {
    const turn = this.turn;
    if (!turn || turn.finished) return false;
    turn.finished = true;
    turn.controller.abort();
    this.speaker.stop();
    this.turn = null;
    const spoken = turn.spoken.join(" ").trim();
    if (spoken) {
      this.history.push({ role: "assistant", text: spoken, raw: `${spoken} —`, cards: turn.cards, interrupted: true, id: uid("h") });
    } else if (turn.hidden) {
      this.removeHistory(turn.userEntryId); // an unanswered greeting is simply dropped
    } else if (reason === "barge") {
      // Nothing was said yet and the student kept talking: merge both parts into one turn.
      this.removeHistory(turn.userEntryId);
      this.carry = { text: turn.userText, bubbleId: turn.bubbleId };
    }
    // Otherwise the unanswered message stays in memory; the server merges it with the next one.
    this.save();
    this.emit("assistant-end", { id: turn.id, interrupted: true, empty: !spoken });
    this.emit("live", { text: "" });
    if (reason === "user" || reason === "tap") this.setState(this.active ? "listening" : "idle", "waiting");
    return true;
  }

  // ── Errors & notices ────────────────────────────────────────────────────
  fail(kind, { actions = [], tone = "warn", detail = "" } = {}) {
    this.emit("error", { kind, actions, tone, detail });
    this.setState("error");
    clearTimeout(this.errorTimer);
    if (this.active && kind !== "offline") {
      this.errorTimer = setTimeout(() => {
        if (this.state === "error") this.setState("listening", "waiting");
      }, 2800);
    } else if (!this.active) {
      this.errorTimer = setTimeout(() => this.state === "error" && this.setState("idle"), 3200);
    }
  }

  failApi(err, { stage }) {
    const code = String(err?.code || "error");
    if (code === "offline") return this.fail("offline");
    if (code === "network") return this.fail("net", { actions: stage === "chat" ? ["retry"] : [] });
    if (code === "no_api" || code === "http_404") return this.fail("noapi", { tone: "danger" });
    if (code === "access_required") {
      store.remove("accessCode");
      return this.fail("access", { actions: ["settings"] });
    }
    if (code.endsWith("rate_limited") || code === "http_429") return this.fail("rate", { actions: stage === "chat" ? ["retry"] : [] });
    if (code === "llm_not_configured") return this.fail("config", { tone: "danger" });
    if (stage === "stt" || code.startsWith("stt_")) return this.fail(code === "stt_quota" ? "quota" : "stt");
    return this.fail("ai", { actions: ["retry"], detail: code, tone: "danger" });
  }

  notice(code) {
    if (this.noticeShown.has(code)) return;
    this.noticeShown.add(code);
    this.emit("notice", { code });
  }

  // ── Memory ──────────────────────────────────────────────────────────────
  removeHistory(id) {
    if (!id) return;
    const i = this.history.findIndex((e) => e.id === id);
    if (i !== -1) this.history.splice(i, 1);
  }

  save() {
    if (this.history.length > 160) this.history = this.history.slice(-120);
    sessionStore.set("history", this.history);
    sessionStore.set("sentSettings", this.sentSettings);
  }

  historyForApi() {
    let list = [];
    for (const e of this.history) {
      if (e.role === "user") list.push({ role: "user", text: e.text });
      else if (e.role === "assistant") list.push({ role: "assistant", text: e.raw || e.text });
      else if (e.role === "settings") list.push({ role: "settings", level: e.level, lang: e.lang, time: e.time, event: e.event });
    }
    if (list.length > HISTORY_MAX) {
      // Trim in fixed steps so the cached prompt prefix stays stable for many turns.
      const start = Math.floor((list.length - HISTORY_KEEP) / HISTORY_STEP) * HISTORY_STEP;
      list = list.slice(start);
      while (list.length && list[0].role !== "user") list.shift();
      if (!list.some((e) => e.role === "settings")) {
        const s = this.currentSettings();
        list.splice(1, 0, { role: "settings", level: s.level, lang: s.lang });
      }
    }
    return list;
  }
}
