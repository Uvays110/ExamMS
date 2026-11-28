// J.A.R.V.I.S. Speaking System — UI controller.
import { applyI18n, bindLangSwitches, getLang, onLangChange, t } from "./i18n.js";
import { COMMANDS, JarvisSession } from "./jarvis.js";
import { store } from "./store.js";

const $ = (sel, root = document) => root.querySelector(sel);
const $$ = (sel, root = document) => [...root.querySelectorAll(sel)];

// ── Settings (persisted per device) ───────────────────────────────────────
const settings = {
  get level() {
    return store.get("level", "auto");
  },
  get lang() {
    return getLang();
  },
  get voice() {
    return store.get("voice", true);
  },
  get barge() {
    return store.get("barge", true);
  },
  get slow() {
    return store.get("slow", false);
  },
};

const session = new JarvisSession({ settings });
let core = null;

// ── DOM refs ──────────────────────────────────────────────────────────────
const els = {
  home: $("#view-home"),
  jarvis: $("#view-jarvis"),
  stateLabel: $("#state-label"),
  caption: $("#stage-caption"),
  live: $("#stage-live"),
  modeBadge: $("#mode-badge"),
  messages: $("#messages"),
  empty: $("#empty"),
  transcript: $("#transcript"),
  expand: $("#btn-expand"),
  banner: $("#banner"),
  bannerTitle: $("#banner-title"),
  bannerText: $("#banner-text"),
  bannerActions: $("#banner-actions"),
  mic: $("#btn-mic"),
  stop: $("#btn-stop"),
  keyboard: $("#btn-keyboard"),
  composer: $("#composer"),
  input: $("#composer-input"),
  chips: $("#chips"),
  hint: $("#dock-hint"),
  coreHit: $("#core-hit"),
  levelBtn: $("#btn-level"),
  levelValue: $("#level-value"),
  levelKey: $("#btn-level .level-k"),
  settings: $("#settings"),
  toast: $("#toast"),
};

// ── Routing ───────────────────────────────────────────────────────────────
function currentView() {
  return location.hash.startsWith("#/jarvis") ? "jarvis" : "home";
}

function showView(view) {
  document.documentElement.dataset.view = view;
  els.home.hidden = view !== "home";
  els.jarvis.hidden = view !== "jarvis";
  document.title = view === "jarvis" ? "J.A.R.V.I.S. · Voice session" : "J.A.R.V.I.S. · Speaking System";
  core?.setAnchor($(view === "home" ? "#core-anchor-home" : "#core-anchor-jarvis"), { focus: view === "home" ? 0.85 : 1 });
  if (view === "home") {
    if (session.active) session.stopVoice();
    core?.setState("idle");
    docked = false;
    requestAnimationFrame(() => updateDock());
  } else {
    window.scrollTo(0, 0);
    core?.setState(session.state);
    if (!session.config) session.loadConfig();
  }
}

function go(view) {
  const hash = view === "jarvis" ? "#/jarvis" : "#/";
  if (location.hash !== hash) location.hash = hash;
  else showView(view);
}

window.addEventListener("hashchange", () => showView(currentView()));

// ── Transcript rendering (all model text goes through textContent) ────────
const bubbles = new Map();
const nearBottom = () => els.messages.scrollHeight - els.messages.scrollTop - els.messages.clientHeight < 80;
function scrollDown(force = false) {
  if (force || nearBottom()) requestAnimationFrame(() => (els.messages.scrollTop = els.messages.scrollHeight));
}
function updateEmpty() {
  els.empty.hidden = els.messages.querySelector(".msg") !== null;
}

function el(tag, cls, text) {
  const node = document.createElement(tag);
  if (cls) node.className = cls;
  if (text != null) node.textContent = text;
  return node;
}

function meta(key) {
  const m = el("div", "msg-meta");
  const label = el("span", "", t(key));
  label.dataset.i18n = key;
  m.append(label);
  return m;
}

function userBubble(id, text, { pending = false } = {}) {
  let node = bubbles.get(id);
  const wasNear = nearBottom();
  if (!node) {
    node = el("div", "msg msg-user");
    node.dataset.id = id;
    node.append(meta("transcript.you"), el("div", "msg-text"));
    els.messages.append(node);
    bubbles.set(id, node);
  }
  node.classList.toggle("is-pending", pending);
  node.classList.remove("is-failed");
  $(".msg-text", node).textContent = text || (pending ? "· · ·" : "");
  updateEmpty();
  scrollDown(wasNear || !pending);
  return node;
}

function jarvisBubble(id) {
  let node = bubbles.get(id);
  if (!node) {
    const stick = nearBottom();
    node = el("div", "msg msg-jarvis is-pending");
    node.dataset.id = id;
    node.append(meta("transcript.jarvis"), el("div", "msg-text"));
    els.messages.append(node);
    bubbles.set(id, node);
    updateEmpty();
    scrollDown(stick);
  }
  return node;
}

function appendJarvisText(id, text) {
  const stick = nearBottom();
  const node = jarvisBubble(id);
  node.classList.remove("is-pending");
  node.classList.add("is-live");
  const box = $(".msg-text", node);
  box.textContent = box.textContent ? `${box.textContent} ${text}` : text;
  scrollDown(stick);
}

function cardNode(card) {
  const box = el("div", `card card-${card.type}`);
  if (card.type === "fix") {
    const k = el("span", "card-k", t("card.fix"));
    k.dataset.i18n = "card.fix";
    const row = el("div", "card-row");
    if (card.wrong) row.append(el("span", "wrong", card.wrong), el("span", "arrow", "→"));
    row.append(el("span", "right", card.right));
    box.append(k, row);
    if (card.why) box.append(el("p", "card-why", card.why));
  } else {
    const k = el("span", "card-k", t("card.word"));
    k.dataset.i18n = "card.word";
    const row = el("div", "card-row");
    row.append(el("span", "en", card.en));
    if (card.ru) row.append(el("span", "ru", card.ru));
    box.append(k, row);
    if (card.example) box.append(el("p", "ex", card.example));
  }
  return box;
}

function addCard(id, card) {
  const stick = nearBottom();
  jarvisBubble(id).append(cardNode(card));
  scrollDown(stick);
}

function endJarvis(id, { interrupted = false, empty = false, failed = false } = {}) {
  const node = bubbles.get(id);
  if (!node) return;
  node.classList.remove("is-live", "is-pending");
  const hasText = $(".msg-text", node).textContent.trim().length > 0;
  if ((failed || empty || !hasText) && !node.querySelector(".card")) {
    node.remove();
    bubbles.delete(id);
    updateEmpty();
    return;
  }
  if (interrupted) {
    node.classList.add("interrupted");
    const tag = el("span", "msg-tag", t("transcript.interrupted"));
    tag.dataset.i18n = "transcript.interrupted";
    $(".msg-meta", node).append(tag);
  }
}

function systemLine(text) {
  const node = el("div", "msg msg-system", text);
  els.messages.append(node);
  updateEmpty();
  scrollDown(true);
}

function clearTranscript() {
  $$(".msg", els.messages).forEach((n) => n.remove());
  bubbles.clear();
  updateEmpty();
}

function restoreTranscript() {
  clearTranscript();
  for (const e of session.history) {
    if (e.role === "user" && !e.hidden) userBubble(e.bubbleId || e.id, e.text);
    else if (e.role === "assistant") {
      const node = jarvisBubble(e.id);
      node.classList.remove("is-pending");
      $(".msg-text", node).textContent = e.text;
      (e.cards || []).forEach((c) => node.append(cardNode(c)));
      if (e.interrupted) endJarvis(e.id, { interrupted: true });
    }
  }
  scrollDown(true);
}

// ── State presentation ────────────────────────────────────────────────────
function captionFor(state, sub) {
  if (state === "idle") return session.active ? t("caption.listening") : t("caption.idle");
  if (state === "listening") return sub === "hearing" ? t("caption.hearing") : t("caption.listening");
  if (state === "thinking") return sub === "transcribing" ? t("caption.transcribing") : t("caption.thinking");
  if (state === "speaking") return settings.barge && session.sttMode === "server" ? t("caption.speaking") : t("caption.speakingTap");
  return t("caption.error");
}

function renderState() {
  const { state, sub } = session;
  els.jarvis.dataset.state = state;
  els.stateLabel.textContent = t(`state.${state}`);
  els.caption.textContent = session.active || state !== "idle" ? captionFor(state, sub) : els.composer.hidden ? t("caption.idle") : t("caption.text");
  els.stop.disabled = !(state === "speaking" || state === "thinking");
  els.mic.setAttribute("aria-pressed", String(session.active));
  els.mic.setAttribute("aria-label", t(session.active ? "dock.mic.stop" : "dock.mic.start"));
  els.hint.textContent = t(session.active ? "dock.hint.active" : "dock.hint.idle");
  if (currentView() === "jarvis") core?.setState(state);
}

function renderLevel() {
  const level = settings.level;
  const auto = level === "auto";
  els.levelValue.textContent = auto ? session.estimatedLevel || t("level.auto").toUpperCase() : level;
  els.levelKey.textContent = auto && session.estimatedLevel ? `${t("level.btn")} · ${t("level.auto")}` : t("level.btn");
}

function renderMode() {
  const mode = session.mode;
  els.modeBadge.hidden = !mode;
  if (mode) els.modeBadge.textContent = `${t("card.mode")} · ${t(`mode.${mode}`)}`;
  $$(".chip[data-command]", els.chips).forEach((c) => {
    const map = { practice: "practice", questions: "questions", correct: "correction", explain: "vocabulary", conversation: "conversation" };
    c.setAttribute("aria-pressed", String(map[c.dataset.command] === mode));
  });
}

// ── Errors & notices ──────────────────────────────────────────────────────
const ERRORS = {
  "mic.denied": "err.mic.denied",
  "mic.notfound": "err.mic.notfound",
  "mic.busy": "err.mic.busy",
  "mic.lost": "err.mic.lost",
  "mic.insecure": "err.mic.insecure",
  "mic.unsupported": "err.mic.unsupported",
  offline: "err.offline",
  net: "err.net",
  noapi: "err.noapi",
  config: "err.config",
  stt: "err.stt",
  rate: "err.rate",
  access: "err.access",
  quota: "err.quota",
  audio: "err.audio",
};
let bannerKind = null;

function showBanner({ kind, actions = [], tone = "warn", detail = "" }) {
  bannerKind = kind;
  const base = ERRORS[kind];
  els.bannerTitle.textContent = base ? t(`${base}.t`) : t("err.ai.t");
  els.bannerText.textContent = base ? t(`${base}.d`) : t(`api.${detail}`) !== `api.${detail}` ? t(`api.${detail}`) : t("api.default");
  els.banner.dataset.tone = tone;
  els.bannerActions.replaceChildren();
  const make = (label, fn, primary = false) => {
    const b = el("button", `btn${primary ? " btn-primary" : ""}`, label);
    b.type = "button";
    b.addEventListener("click", fn);
    els.bannerActions.append(b);
  };
  for (const a of actions) {
    if (a === "retry") make(t("act.retry"), () => session.retryLast(), true);
    if (a === "reconnect")
      make(t("act.reconnect"), () => {
        hideBanner();
        session.startVoice({ greet: false });
      }, true);
    if (a === "type") make(t("act.type"), () => openComposer(true));
    if (a === "settings") make(t("act.settings"), () => openSettings("#opt-access"));
  }
  els.banner.hidden = false;
  if (window.matchMedia("(max-width: 1023px)").matches) setExpanded(true);
}

function hideBanner() {
  bannerKind = null;
  els.banner.hidden = true;
}

let toastTimer;
function toast(text) {
  els.toast.textContent = text;
  els.toast.hidden = false;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => (els.toast.hidden = true), 3200);
}

const NOTICES = {
  tts: "err.tts.d",
  quota: "err.quota.t",
  browserEars: "notice.browserEars",
  browserVoice: "notice.browserVoice",
};

// ── Session events → UI ───────────────────────────────────────────────────
session.addEventListener("state", renderState);
session.addEventListener("active", renderState);
session.addEventListener("user-pending", (e) => userBubble(e.detail.id, e.detail.text, { pending: true }));
session.addEventListener("user", (e) => userBubble(e.detail.id, e.detail.text));
session.addEventListener("user-discard", (e) => {
  bubbles.get(e.detail.id)?.remove();
  bubbles.delete(e.detail.id);
  updateEmpty();
});
session.addEventListener("user-failed", (e) => bubbles.get(e.detail.id)?.classList.add("is-failed"));
session.addEventListener("assistant-start", (e) => jarvisBubble(e.detail.id));
session.addEventListener("assistant-text", (e) => appendJarvisText(e.detail.id, e.detail.text));
session.addEventListener("card", (e) => addCard(e.detail.id, e.detail.card));
session.addEventListener("assistant-end", (e) => {
  endJarvis(e.detail.id, e.detail);
  if (!e.detail.failed && ["net", "ai", "rate", "stt", "offline"].includes(bannerKind)) hideBanner();
});
session.addEventListener("system", (e) => systemLine(t(`err.${e.detail.code}`)));
session.addEventListener("live", (e) => (els.live.textContent = e.detail.text || ""));
session.addEventListener("level", renderLevel);
session.addEventListener("mode", renderMode);
session.addEventListener("error", (e) => showBanner(e.detail));
session.addEventListener("clear-error", (e) => {
  const k = e.detail.kind;
  if (!bannerKind) return;
  if (k === "any" || k === bannerKind || (k === "mic" && bannerKind.startsWith("mic."))) hideBanner();
});
session.addEventListener("notice", (e) => toast(t(NOTICES[e.detail.code] || e.detail.code)));
session.addEventListener("cleared", () => {
  clearTranscript();
  hideBanner();
  toast(t("notice.newchat"));
});
session.addEventListener("config", (e) => renderStatus(e.detail));

// ── Controls ──────────────────────────────────────────────────────────────
function startFromGesture(opts = {}) {
  session.engine.unlock();
  go("jarvis");
  return session.startVoice(opts);
}

els.mic.addEventListener("click", () => {
  session.engine.unlock();
  if (session.active) session.stopVoice();
  else session.startVoice();
});
els.stop.addEventListener("click", () => session.interrupt("user"));

function openComposer(focus = false) {
  els.composer.hidden = false;
  els.keyboard.setAttribute("aria-pressed", "true");
  els.chips.hidden = window.matchMedia("(max-width: 1023px)").matches;
  renderState();
  if (focus) setTimeout(() => els.input.focus(), 30);
}
function closeComposer() {
  els.composer.hidden = true;
  els.keyboard.setAttribute("aria-pressed", "false");
  els.chips.hidden = false;
  renderState();
}
els.keyboard.addEventListener("click", () => (els.composer.hidden ? openComposer(true) : closeComposer()));
els.composer.addEventListener("submit", (e) => {
  e.preventDefault();
  const text = els.input.value.trim();
  if (!text) return;
  els.input.value = "";
  session.sendText(text);
});

$$("[data-command]", els.chips).forEach((chip) =>
  chip.addEventListener("click", () => {
    session.engine.unlock();
    const cmd = chip.dataset.command;
    if (session.active) session.sendText(COMMANDS[cmd]);
    else session.startVoice({ command: cmd });
  }),
);

$$("[data-start-session]").forEach((a) =>
  a.addEventListener("click", (e) => {
    e.preventDefault();
    startFromGesture({ greet: true });
  }),
);
$$(".command[data-command]").forEach((b) => b.addEventListener("click", () => startFromGesture({ command: b.dataset.command })));

// On wide screens the core follows the reader down the home page and rests
// in the corner, so the state previews below stay visible.
const homeAnchor = $("#core-anchor-home");
const dockAnchor = $("#core-anchor-dock");
const wide = window.matchMedia("(min-width: 1100px)");
let docked = false;
let scrollTick = false;
function updateDock() {
  scrollTick = false;
  if (currentView() !== "home" || !core) return;
  const r = homeAnchor.getBoundingClientRect();
  const shouldDock = wide.matches && r.bottom < window.innerHeight * 0.42;
  if (shouldDock === docked) return;
  docked = shouldDock;
  core.setAnchor(docked ? dockAnchor : homeAnchor, { focus: docked ? 0.75 : 0.85 });
}
window.addEventListener(
  "scroll",
  () => {
    if (!scrollTick) {
      scrollTick = true;
      requestAnimationFrame(updateDock);
    }
  },
  { passive: true },
);
wide.addEventListener?.("change", () => {
  docked = !docked;
  updateDock();
});

// Flow steps preview the core's states on the home page.
$$(".flow-step[data-step]").forEach((step) => {
  const preview = () => currentView() === "home" && core?.setState(step.dataset.step);
  const reset = () => currentView() === "home" && core?.setState("idle");
  step.addEventListener("pointerenter", preview);
  step.addEventListener("pointerleave", reset);
  step.addEventListener("click", () => {
    preview();
    clearTimeout(step._t);
    step._t = setTimeout(reset, 3200);
  });
});

// Core: tap to start / interrupt, drag to spin.
let drag = null;
let dragged = false;
els.coreHit.addEventListener("pointerdown", (e) => {
  drag = { x: e.clientX, y: e.clientY, lx: e.clientX, ly: e.clientY };
  dragged = false;
  try {
    els.coreHit.setPointerCapture(e.pointerId);
  } catch {
    /* ignore */
  }
});
els.coreHit.addEventListener("pointermove", (e) => {
  if (!drag) return;
  if (Math.hypot(e.clientX - drag.x, e.clientY - drag.y) > 8) dragged = true;
  if (dragged) core?.dragBy(e.clientX - drag.lx, e.clientY - drag.ly);
  drag.lx = e.clientX;
  drag.ly = e.clientY;
});
const endDrag = () => (drag = null);
els.coreHit.addEventListener("pointerup", endDrag);
els.coreHit.addEventListener("pointercancel", endDrag);
els.coreHit.addEventListener("click", () => {
  if (dragged) {
    dragged = false;
    return;
  }
  session.engine.unlock();
  if (!session.active) session.startVoice();
  else if (session.state === "speaking" || session.state === "thinking") session.interrupt("tap");
  else core?.emitWave(0.5);
});

// Transcript sheet (phones)
function setExpanded(on) {
  els.transcript.dataset.expanded = String(on);
  els.expand.setAttribute("aria-expanded", String(on));
  els.expand.setAttribute("aria-label", t(on ? "transcript.collapse" : "transcript.expand"));
  scrollDown(true);
}
els.expand.addEventListener("click", () => setExpanded(els.transcript.dataset.expanded !== "true"));

// Keep the audio context alive after iOS interruptions.
document.addEventListener("pointerdown", () => session.engine.ctx && session.engine.ensure(), { passive: true });
document.addEventListener("keydown", (e) => {
  if (e.key === "Escape" && currentView() === "jarvis" && (session.state === "speaking" || session.state === "thinking")) session.interrupt("user");
});

// ── Settings sheet ────────────────────────────────────────────────────────
const opt = {
  voice: $("#opt-voice"),
  barge: $("#opt-barge"),
  slow: $("#opt-slow"),
  access: $("#opt-access"),
  accessField: $("#access-field"),
};

function openSettings(focusSel) {
  $$('#levels input[name="level"]').forEach((r) => (r.checked = r.value === settings.level));
  opt.voice.checked = settings.voice;
  opt.barge.checked = settings.barge;
  opt.slow.checked = settings.slow;
  opt.access.value = store.get("accessCode", "") || "";
  if (!session.config) session.loadConfig();
  if (typeof els.settings.showModal === "function") els.settings.showModal();
  else els.settings.setAttribute("open", "");
  if (focusSel) setTimeout(() => $(focusSel)?.focus(), 60);
}

$("#btn-settings").addEventListener("click", () => openSettings());
els.levelBtn.addEventListener("click", () => openSettings('#levels input:checked'));
$$('#levels input[name="level"]').forEach((r) =>
  r.addEventListener("change", () => {
    store.set("level", r.value);
    renderLevel();
  }),
);
opt.voice.addEventListener("change", () => store.set("voice", opt.voice.checked));
opt.barge.addEventListener("change", () => {
  store.set("barge", opt.barge.checked);
  renderState();
});
opt.slow.addEventListener("change", () => store.set("slow", opt.slow.checked));
opt.access.addEventListener("change", () => {
  const v = opt.access.value.trim();
  if (v) store.set("accessCode", v);
  else store.remove("accessCode");
  if (bannerKind === "access") hideBanner();
});
els.settings.addEventListener("click", (e) => {
  if (e.target === els.settings) els.settings.close(); // tap on backdrop
});
const newChat = () => {
  session.clearConversation();
  if (els.settings.open) els.settings.close();
};
$("#btn-new").addEventListener("click", newChat);
$("#btn-new-2").addEventListener("click", newChat);

function renderStatus({ config, error, sttMode, ttsMode } = {}) {
  const set = (id, text, ok = true) => {
    const node = $(id);
    node.removeAttribute("data-i18n");
    node.textContent = text;
    node.dataset.ok = String(ok);
  };
  if (!config) {
    const txt = t("status.offline");
    set("#status-brain", txt, false);
    set("#status-ears", txt, false);
    set("#status-voice", txt, false);
    return;
  }
  set("#status-brain", config.llm.configured ? config.llm.model : t("status.missing"), config.llm.configured);
  const ears = { server: config.stt.provider, browser: t("status.browser"), none: t("status.missing") }[sttMode] || config.stt.provider;
  set("#status-ears", ears, sttMode !== "none");
  set("#status-voice", ttsMode === "browser" ? t("status.browser") : config.tts.provider, true);
  opt.accessField.hidden = !config.access.required;
  if (ttsMode === "browser" && currentView() === "jarvis") session.notice("browserVoice");
  void error;
}

// ── Language ──────────────────────────────────────────────────────────────
onLangChange(() => {
  renderState();
  renderLevel();
  renderMode();
  if (session.config || session.configError) renderStatus({ config: session.config, sttMode: session.sttMode, ttsMode: session.ttsMode });
  els.expand.setAttribute("aria-label", t(els.transcript.dataset.expanded === "true" ? "transcript.collapse" : "transcript.expand"));
});

// ── Mic button level meter ────────────────────────────────────────────────
function meterLoop() {
  if (currentView() === "jarvis") {
    const level = core && typeof core.level === "number" ? core.level : session.coreLevel();
    els.mic.style.setProperty("--level", level.toFixed(3));
  }
  requestAnimationFrame(meterLoop);
}

// ── 3D core (loaded after first paint) ────────────────────────────────────
async function initCore() {
  const canvas = $("#core-canvas");
  const anchor = $(currentView() === "home" ? "#core-anchor-home" : "#core-anchor-jarvis");
  try {
    const mod = await import("./core3d.js");
    if (!mod.supportsWebGL()) throw new Error("WebGL unavailable");
    core = new mod.AICore(canvas, { levelProvider: () => session.coreLevel() });
    core.onContextLost = () => {
      document.documentElement.classList.add("no-webgl");
      document.documentElement.classList.remove("core-ready");
      core = new mod.FallbackCore();
      showView(currentView());
    };
    core.setAnchor(anchor, { focus: currentView() === "home" ? 0.85 : 1 });
    core.setState(currentView() === "jarvis" ? session.state : "idle");
    core.start();
    updateDock();
    requestAnimationFrame(() => document.documentElement.classList.add("core-ready"));
  } catch (err) {
    console.warn("[core] falling back to CSS core:", err);
    document.documentElement.classList.add("no-webgl");
    const { FallbackCore } = await import("./core3d.js").catch(() => ({}));
    core = FallbackCore ? new FallbackCore() : null;
    core?.setAnchor(anchor);
  }
}

// ── Boot ──────────────────────────────────────────────────────────────────
applyI18n();
bindLangSwitches();
restoreTranscript();
renderLevel();
renderMode();
showView(currentView());
renderState();
requestAnimationFrame(meterLoop);
initCore();
session.loadConfig();
