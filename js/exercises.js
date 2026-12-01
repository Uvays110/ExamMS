// Exercise screens. Each one renders into the lesson body and resolves with
// { score: 0..1, xp } when the learner taps "Далее". Learners are never
// blocked: they can always move on, but every attempt gets clear feedback.
import { checkAnswer, checkStory, checkWord, compareSentence, stars as starCount } from "./check.js?v=2.1.0";
import * as progress from "./progress.js?v=2.1.0";
import * as speech from "./speech.js?v=2.1.0";
import { sessionStore } from "./store.js?v=2.1.0";
import { el, esc, icon, plural, sleep, starsHtml } from "./ui.js?v=2.1.0";

const PRAISE = ["Great!", "Well done!", "Perfect!", "Excellent!", "Nice one!", "Brilliant!"];
const pick = (list) => list[Math.floor(Math.random() * list.length)];

// ── Shared pieces ────────────────────────────────────────────────────────
function polish(text) {
  let t = String(text || "").trim().replace(/\s+/g, " ");
  if (!t) return t;
  t = t.replace(/\bi\b/g, "I");
  t = t[0].toUpperCase() + t.slice(1);
  if (!/[.!?]$/.test(t)) t += ".";
  return t;
}

function ruHtml(ru, ctx) {
  if (!ru) return "";
  if (ctx.translations) return `<p class="ru">${esc(ru)}</p>`;
  return `<button class="ru-reveal" type="button" data-ru="${esc(ru)}">${icon("eye")}Показать перевод</button>`;
}

function bindReveal(root) {
  root.querySelectorAll(".ru-reveal").forEach((b) =>
    b.addEventListener("click", () => {
      const p = el(`<p class="ru">${esc(b.dataset.ru)}</p>`);
      b.replaceWith(p);
    }),
  );
}

function listenButtons() {
  return `<button class="pill-btn" type="button" data-listen>${icon("volume")}<span>Слушать</span></button>
          <button class="pill-btn" type="button" data-slow>${icon("snail")}<span>Медленно</span></button>`;
}

function bindListen(root, text) {
  root.querySelector("[data-listen]")?.addEventListener("click", () => {
    speech.unlock();
    speech.speak(text);
  });
  root.querySelector("[data-slow]")?.addEventListener("click", () => {
    speech.unlock();
    speech.speak(text, { slow: true });
  });
}

function chipsHtml(words) {
  return words.map((w) => `<span class="w w-${w.status}">${esc(w.word)}</span>`).join(" ");
}

// Bring new feedback (or the next control) into view inside the lesson.
function reveal(node) {
  if (!node) return;
  const smooth = !matchMedia("(prefers-reduced-motion: reduce)").matches;
  requestAnimationFrame(() => node.scrollIntoView({ block: "nearest", behavior: smooth ? "smooth" : "auto" }));
}

function feedback(slot, { tone = "info", title, text = "", say = "" }) {
  slot.replaceChildren(
    el(`<div class="fb fb-${tone}">
      <div class="fb-head">${icon(tone === "ok" ? "check" : tone === "warn" ? "lightbulb" : "spark")}<b>${esc(title)}</b></div>
      ${text ? `<p>${esc(text)}</p>` : ""}
      ${say ? `<button class="say" type="button">${icon("volume")}<span lang="en">${esc(say)}</span></button>` : ""}
    </div>`),
  );
  slot.querySelector(".say")?.addEventListener("click", () => speech.speak(say));
  reveal(slot);
}

function bestCompare(target, candidates) {
  let best = null;
  for (const c of candidates) {
    if (!c) continue;
    const r = compareSentence(target, c);
    if (!best || r.score > best.score) best = { ...r, said: c };
  }
  return best || compareSentence(target, "");
}

// Big microphone with live transcript, errors and a typing fallback.
// Works with a quick tap (tap again or just stop talking to finish) and with
// press-and-hold like a voice message (release to finish), for touch, mouse,
// keyboard and screen readers. On iPhone a long touch must never select text
// or open the callout, so touches on the button are handled here directly.
const HOLD_MS = 450;
const micStartMode = () => sessionStore.get("micStart", "press");

export function micBlock(ctx, { prompt = "Нажмите и говорите", maxMs = 20000, onResult }) {
  const box = el(`<div class="mic-block">
    <button class="mic" type="button" aria-label="Говорить" aria-pressed="false">${icon("mic")}<span class="mic-ring" aria-hidden="true"></span></button>
    <p class="rec-status" aria-hidden="true"><span class="rec-dot"></span><span class="rec-time">0:00</span><span class="eq"><i></i><i></i><i></i><i></i><i></i></span></p>
    <p class="mic-label">${esc(prompt)}</p>
    <p class="mic-live" aria-live="polite"></p>
    <p class="mic-error" role="alert" hidden></p>
    <form class="type-form" hidden>
      <input type="text" autocomplete="off" autocapitalize="sentences" spellcheck="false" lang="en" enterkeyhint="done" placeholder="Напишите ответ по-английски" aria-label="Ответ текстом">
      <button class="btn btn-small btn-primary" type="submit">OK</button>
    </form>
    <button class="link-btn type-toggle" type="button">${icon("keyboard")}Ответить текстом</button>
  </div>`);
  const mic = box.querySelector(".mic");
  const label = box.querySelector(".mic-label");
  const live = box.querySelector(".mic-live");
  const err = box.querySelector(".mic-error");
  const recTime = box.querySelector(".rec-time");
  const form = box.querySelector(".type-form");
  const input = form.querySelector("input");
  let session = null;
  let busy = false;
  let pressAt = 0; // when the current press began (0 = finger/mouse is up)
  let mode = "tap"; // "tap" or "hold" (push-to-talk)
  let holdTimer = 0;
  let retryOnRelease = false;
  let lastPointer = -1e9;
  let clock = 0;
  let hearTimer = 0;

  const showError = (text) => {
    if (!text) return;
    err.textContent = text;
    err.hidden = false;
  };
  const openTyping = () => {
    form.hidden = false;
    box.querySelector(".type-toggle").hidden = true;
  };
  const setLabel = () => {
    label.textContent = !session ? prompt : mode === "hold" ? "Говорите… Отпустите, чтобы закончить" : "Говорите… Нажмите ещё раз, чтобы закончить";
  };
  const setListening = (on) => {
    box.classList.toggle("listening", on);
    box.classList.remove("hearing");
    mic.setAttribute("aria-pressed", String(on));
    mic.setAttribute("aria-label", on ? "Закончить запись" : "Говорить");
    clearInterval(clock);
    if (on) {
      const t0 = performance.now();
      recTime.textContent = "0:00";
      clock = setInterval(() => {
        const sec = Math.floor((performance.now() - t0) / 1000);
        recTime.textContent = `${Math.floor(sec / 60)}:${String(sec % 60).padStart(2, "0")}`;
      }, 250);
    }
    setLabel();
  };
  const hearing = () => {
    box.classList.add("hearing");
    clearTimeout(hearTimer);
    hearTimer = setTimeout(() => box.classList.remove("hearing"), 700);
  };
  const handle = async (text, alts, typed) => {
    busy = true;
    mic.disabled = true;
    try {
      await onResult(text, alts, typed);
    } finally {
      busy = false;
      mic.disabled = !speech.STT_OK;
    }
  };

  async function start(from) {
    if (busy || session || mic.disabled || ctx.aborted) return;
    err.hidden = true;
    live.textContent = "";
    const s = speech.listen({ maxMs, onInterim: (t) => (live.textContent = t), onActivity: hearing });
    session = s;
    setListening(true);
    if (mode === "hold") s.hold(true);
    const r = await s.promise;
    if (session === s) session = null;
    setListening(false);
    if (ctx.aborted || r.error === "aborted") return;
    if (!r.text) {
      // Some browsers only open the microphone from a completed tap. If a
      // start on touch-down was refused, start on release from now on.
      if (r.error === "not-allowed" && from === "press" && !r.started) {
        sessionStore.set("micStart", "release");
        if (pressAt) {
          retryOnRelease = true;
          return;
        }
        showError("Нажмите на микрофон ещё раз.");
        return;
      }
      showError(speech.listenError(r.error || "no-speech"));
      if (["not-allowed", "service-not-allowed", "unsupported", "language-not-supported"].includes(r.error)) openTyping();
      return;
    }
    live.textContent = `«${r.text}»`;
    progress.countSpoken();
    await handle(r.text, r.alternatives.flat(), false);
  }

  const press = () => {
    lastPointer = performance.now();
    if (mic.disabled || busy) return;
    if (session) {
      // A second tap while listening finishes the answer.
      pressAt = 0;
      session.stop();
      return;
    }
    pressAt = performance.now();
    mode = "tap";
    retryOnRelease = false;
    clearTimeout(holdTimer);
    holdTimer = setTimeout(() => {
      if (!pressAt || !session) return;
      mode = "hold";
      session.hold(true);
      setLabel();
    }, HOLD_MS);
    if (micStartMode() === "press") start("press");
  };
  const release = () => {
    lastPointer = performance.now();
    clearTimeout(holdTimer);
    if (!pressAt) return;
    pressAt = 0;
    if (retryOnRelease || micStartMode() === "release") {
      retryOnRelease = false;
      if (!session) {
        mode = "tap";
        start("release");
      }
      return;
    }
    if (mode === "hold" && session) session.stop(); // push-to-talk: release = done
  };

  if (window.PointerEvent) {
    mic.addEventListener("pointerdown", (e) => {
      if (!e.isPrimary || (e.pointerType === "mouse" && e.button !== 0)) return;
      e.preventDefault();
      try {
        mic.setPointerCapture(e.pointerId);
      } catch {
        /* ignore */
      }
      press();
    });
    mic.addEventListener("pointerup", (e) => e.isPrimary && release());
    mic.addEventListener("pointercancel", (e) => e.isPrimary && release());
    // iOS: stop the long-press text selection, callout and double-tap zoom.
    mic.addEventListener("touchstart", (e) => e.preventDefault(), { passive: false });
  } else {
    mic.addEventListener(
      "touchstart",
      (e) => {
        e.preventDefault();
        press();
      },
      { passive: false },
    );
    mic.addEventListener("touchend", (e) => {
      e.preventDefault();
      release();
    });
    mic.addEventListener("touchcancel", release);
    mic.addEventListener("mousedown", (e) => {
      if (e.button !== 0) return;
      e.preventDefault();
      press();
    });
    mic.addEventListener("mouseup", release);
  }
  mic.addEventListener("contextmenu", (e) => e.preventDefault());
  box.addEventListener("selectstart", (e) => {
    if (!e.target.closest?.("input")) e.preventDefault();
  });
  // Keyboard (Enter/Space) and screen readers activate the button with a plain click.
  mic.addEventListener("click", () => {
    if (performance.now() - lastPointer < 1000) return; // already handled by touch/mouse
    if (mic.disabled || busy) return;
    if (session) session.stop();
    else {
      mode = "tap";
      start("click");
    }
  });

  box.querySelector(".type-toggle").addEventListener("click", () => {
    openTyping();
    input.focus();
  });
  form.addEventListener("submit", async (e) => {
    e.preventDefault();
    const text = input.value.trim();
    if (!text || busy) return;
    session?.stop();
    live.textContent = `«${text}»`;
    input.value = "";
    await handle(text, [], true);
  });

  if (!speech.STT_OK) {
    mic.disabled = true;
    showError(speech.listenError("unsupported"));
    openTyping();
  }
  return box;
}

function fillPlaceholders(text, values) {
  return text.replace(/\{(\w+)\}/g, (_, k) => values[k] || "___");
}

// Keep names and places capitalised in sentences the learner said or typed.
function withValue(sentence, value) {
  if (!value) return sentence;
  const at = sentence.toLowerCase().indexOf(value.toLowerCase());
  return at < 0 ? sentence : sentence.slice(0, at) + value + sentence.slice(at + value.length);
}

// ── 1. Intro card for a daily lesson ─────────────────────────────────────
const PLAN = [
  ["words", "book", "Новые слова"],
  ["repeat", "repeat", "Listen & Repeat — повторяем фразы"],
  ["qa", "smile", "Отвечаем на вопросы о себе"],
  ["dialogue", "users", "Диалог из жизни"],
  ["sound", "wave", "Произношение"],
  ["talk", "growth", "Build Your Speaking — свой рассказ"],
];

async function intro(step, body, ctx) {
  const { unit, day } = step;
  const kinds = ctx.steps.map((s) => (s.kind.startsWith("sound") ? "sound" : s.kind));
  const items = PLAN.filter(([k]) => kinds.includes(k))
    .map(([k, ic, label]) => {
      const n = kinds.filter((x) => x === k).length;
      return `<li>${icon(ic)}<span>${esc(label)}</span>${n > 1 && k !== "sound" ? `<em>×${n}</em>` : ""}</li>`;
    })
    .join("");
  body.append(
    el(`<div class="ex ex-intro">
      <p class="kicker">${esc(ctx.label)}</p>
      <h2 class="ex-title" lang="en">${esc(unit.title)}</h2>
      <p class="ex-sub">${esc(unit.ru)}</p>
      <div class="goal">${icon("target")}<div><b>Цель урока</b><p>${esc(unit.goal)}</p></div></div>
      <ul class="plan">${items}</ul>
      <p class="note">${icon("headphones")}<span>Говорите вслух, даже если не уверены. Ошибки — это нормально: так учатся говорить.</span></p>
    </div>`),
  );
  speech.speak(["Let's start!", "Let's practise!", "Let's speak!"][day] + ` ${unit.title}`);
  await ctx.next("Начать");
  return { score: 1, xp: 0, skip: true };
}

// ── 2. Words (vocabulary helper) ─────────────────────────────────────────
async function words(step, body, ctx) {
  const root = el(`<div class="ex">
    <p class="kicker">Vocabulary · Слова урока</p>
    <h2 class="ex-q">Нажмите на слово и повторите его вслух</h2>
    <div class="word-grid">${step.words.map(([en, ru], i) => `<button class="word-card" type="button" data-i="${i}"><b lang="en">${esc(en)}</b><span>${esc(ru)}</span></button>`).join("")}</div>
    <div class="listen-row"><button class="pill-btn" type="button" data-all>${icon("volume")}<span>Слушать все</span></button></div>
  </div>`);
  root.querySelectorAll(".word-card").forEach((b) =>
    b.addEventListener("click", () => {
      speech.unlock();
      speech.speak(step.words[Number(b.dataset.i)][0]);
      b.classList.add("played");
    }),
  );
  root.querySelector("[data-all]").addEventListener("click", () => {
    speech.unlock();
    speech.speakAll(step.words.map((w) => w[0]), 450);
  });
  body.append(root);
  await ctx.next();
  return { score: 1, xp: 5 };
}

// ── 3. Listen & Repeat ───────────────────────────────────────────────────
async function repeat(step, body, ctx) {
  const { en, ru } = step.item;
  let best = 0;
  const root = el(`<div class="ex">
    <p class="kicker">Listen & Repeat · Слушайте и повторяйте</p>
    <div class="phrase-card">
      <p class="phrase" lang="en">${esc(en)}</p>
      ${ruHtml(ru, ctx)}
    </div>
    <div class="listen-row">${listenButtons()}</div>
    <div class="mic-slot"></div>
    <div class="fb-slot" aria-live="polite"></div>
  </div>`);
  const phrase = root.querySelector(".phrase");
  const fb = root.querySelector(".fb-slot");
  bindListen(root, en);
  bindReveal(root);
  root.querySelector(".mic-slot").append(
    micBlock(ctx, {
      prompt: "Нажмите и повторите фразу",
      onResult: async (text, alts) => {
        const r = bestCompare(en, [text, ...alts]);
        best = Math.max(best, r.score);
        phrase.innerHTML = chipsHtml(r.words);
        const st = starCount(r.score);
        if (st === 3) feedback(fb, { tone: "ok", title: "Отлично!", text: "Всё понятно и чётко." });
        else if (st === 2) feedback(fb, { tone: "ok", title: "Хорошо!", text: "Почти идеально. Можно повторить ещё раз." });
        else if (st === 1) feedback(fb, { tone: "info", title: "Неплохо!", text: "Послушайте медленно и повторите выделенные слова." });
        else feedback(fb, { tone: "warn", title: "Попробуйте ещё раз", text: "Нажмите «Медленно», послушайте и повторите." });
        fb.firstElementChild.insertAdjacentHTML("beforeend", starsHtml(st));
        if (st >= 2) {
          ctx.core.wave(0.6);
          speech.speak(pick(PRAISE));
        }
      },
    }),
  );
  body.append(root);
  await sleep(250);
  if (!ctx.aborted) speech.speak(en);
  await ctx.next();
  return { score: best, xp: best ? 5 + starCount(best) * 5 : 0 };
}

// ── 4. Questions: Everyday Speaking / Answer the Question / Build steps ──
const QA_MODES = {
  frames: { kicker: "Everyday Speaking · Ответьте о себе", hint: "Ответьте о себе. Можно по шаблону:" },
  open: { kicker: "Answer the Question · Ответьте своими словами", hint: "Ответьте своими словами. Если трудно — откройте подсказку." },
  short: { kicker: "Build Your Speaking · Шаг 1 — коротко", hint: "Ответьте коротко: 1–3 слова." },
  full: { kicker: "Build Your Speaking · Шаг 2 — предложением", hint: "Ответьте полным предложением, как в шаблоне:" },
};

async function qa(step, body, ctx) {
  const q = step.item;
  const mode = step.mode || "frames";
  const m = QA_MODES[mode];
  let best = 0;
  const showFrames = mode === "frames" || mode === "full";
  const framesHtml = `<div class="frames">${q.frames
    .map((f) => `<button class="frame" type="button" data-say="${esc(f)}" lang="en">${esc(f).replace(/___/g, "<i>___</i>")}</button>`)
    .join("")}</div>`;
  const root = el(`<div class="ex">
    <p class="kicker">${esc(step.review ? "Повторение · Review" : m.kicker)}</p>
    <div class="question-card">
      <button class="q-say" type="button" aria-label="Послушать вопрос">${icon("volume")}</button>
      <p class="question" lang="en">${esc(q.q)}</p>
      ${ruHtml(q.ru, ctx)}
    </div>
    <p class="instr">${esc(m.hint)}</p>
    ${showFrames ? framesHtml : `<button class="link-btn hint-btn" type="button">${icon("lightbulb")}Подсказка</button><div class="hint-slot"></div>`}
    <div class="mic-slot"></div>
    <div class="fb-slot" aria-live="polite"></div>
    <button class="link-btn model-btn" type="button">${icon("volume")}Пример ответа</button>
  </div>`);
  const fb = root.querySelector(".fb-slot");
  bindReveal(root);
  root.querySelector(".q-say").addEventListener("click", () => speech.speak(q.q));
  root.querySelector(".model-btn").addEventListener("click", (e) => {
    speech.speak(q.model);
    e.currentTarget.innerHTML = `${icon("volume")}<span lang="en">${esc(q.model)}</span>`;
  });
  root.querySelector(".hint-btn")?.addEventListener("click", (e) => {
    root.querySelector(".hint-slot").innerHTML = framesHtml;
    bindFrames(root);
    e.currentTarget.remove();
  });
  const bindFrames = (r) =>
    r.querySelectorAll(".frame").forEach((b) => b.addEventListener("click", () => speech.speak(b.dataset.say)));
  bindFrames(root);

  root.querySelector(".mic-slot").append(
    micBlock(ctx, {
      prompt: mode === "short" ? "Нажмите и ответьте коротко" : "Нажмите и ответьте",
      onResult: async (text) => {
        ctx.core.think();
        const r = checkAnswer(q, text);
        let score;
        let say;
        const mistake = r.mistakes[0];
        if (mistake && !(mode === "short" && r.level !== "none")) {
          score = 0.5;
          say = mistake.fix;
          feedback(fb, { tone: "warn", title: "Почти! Маленькая поправка", text: mistake.hint, say: mistake.fix });
          saveProfile(q, mistake.fix, r.value);
        } else if (r.level === "full") {
          score = 1;
          say = pick(PRAISE);
          feedback(fb, { tone: "ok", title: "Отлично!", text: mode === "short" ? "Даже полным предложением — супер!" : "Полный и правильный ответ." });
          saveProfile(q, withValue(polish(text), r.value), r.value);
        } else if (r.level === "short") {
          const open = !r.suggestion || r.suggestion.includes("___");
          saveProfile(q, open ? "" : r.suggestion, r.value);
          say = open ? q.model : r.suggestion;
          if (mode === "short") {
            score = 1;
            feedback(fb, { tone: "ok", title: "Хорошо!", text: "Полным предложением это звучит так:", say });
          } else {
            score = 0.6;
            feedback(fb, { tone: "info", title: "Хорошо, но коротко", text: "Теперь скажите целым предложением:", say });
          }
        } else {
          score = 0.2;
          say = q.model;
          feedback(fb, { tone: "warn", title: "Попробуйте ещё раз", text: "Ответ можно построить так:", say: q.model });
        }
        best = Math.max(best, score);
        if (score >= 0.6) ctx.core.wave(0.6);
        await sleep(150);
        speech.speak(say);
      },
    }),
  );
  body.append(root);
  await sleep(250);
  if (!ctx.aborted) speech.speak(q.q);
  await ctx.next();
  return { score: best, xp: Math.round(best * 15) };
}

function saveProfile(q, sentence, value) {
  if (!q.profile || !sentence) return;
  progress.setProfile(q.profile, sentence, value);
}

// ── 5. Daily Conversations ───────────────────────────────────────────────
async function dialogue(step, body, ctx) {
  const d = step.item;
  let mode = step.mode || "text";
  const values = progress.values();
  const scores = [];
  const root = el(`<div class="ex ex-dialogue">
    <p class="kicker">Daily Conversation · ${esc(d.ru)}</p>
    <div class="dlg-head">
      <h2 class="ex-q" lang="en">${esc(d.title)}</h2>
      <button class="chip-toggle" type="button" aria-pressed="${mode === "text"}">${icon("eye")}<span>Текст реплик</span></button>
    </div>
    <div class="chat"></div>
    <div class="turn" aria-live="polite"></div>
  </div>`);
  const chat = root.querySelector(".chat");
  const turn = root.querySelector(".turn");
  const toggle = root.querySelector(".chip-toggle");
  let rerender = null;
  toggle.addEventListener("click", () => {
    mode = mode === "text" ? "hint" : "text";
    toggle.setAttribute("aria-pressed", String(mode === "text"));
    rerender?.();
  });
  body.append(root);

  const bubble = (who, en, ru, extra = "") => {
    const b = el(`<div class="bubble bubble-${who}">
      <p lang="en">${esc(en)}${extra}</p>
      ${ru && ctx.translations ? `<small>${esc(ru)}</small>` : ""}
    </div>`);
    chat.append(b);
    b.scrollIntoView({ behavior: "smooth", block: "nearest" });
  };

  for (const line of d.lines) {
    if (ctx.aborted) return { score: 0, xp: 0 };
    if (line.who === "app") {
      const text = fillPlaceholders(line.en, values);
      bubble("app", text, line.ru);
      await speech.speak(text);
      await sleep(200);
      continue;
    }
    const s = await new Promise((resolve) => {
      let tries = 0;
      const shown = fillPlaceholders(line.en, values);
      const holes = [...line.en.matchAll(/\{(\w+)\}/g)].map((x) => x[1]).filter((k) => !values[k]);
      const render = () => {
        turn.replaceChildren(
          el(`<div class="your-turn">
            <p class="kicker">Ваша реплика</p>
            ${
              mode === "text"
                ? `<p class="your-line" lang="en">${esc(shown).replace(/___/g, "<i>___</i>")}</p><p class="ru">${esc(line.ru)}</p>`
                : `<p class="your-line ru-big">${esc(line.ru)}</p><p class="muted">Скажите это по-английски.</p><button class="link-btn peek" type="button">${icon("eye")}Подсказка</button>`
            }
            ${holes.length ? `<p class="muted small">Вместо ___ скажите: ${esc(holes.map((h) => PLACEHOLDER_LABELS[h] || h).join(", "))}</p>` : ""}
            <div class="listen-row"><button class="pill-btn" type="button" data-listen>${icon("volume")}<span>Как сказать</span></button></div>
            <div class="mic-slot"></div>
            <div class="fb-slot"></div>
          </div>`),
        );
        const box = turn.firstElementChild;
        box.querySelector(".peek")?.addEventListener("click", (e) => {
          e.currentTarget.replaceWith(el(`<p class="your-line" lang="en">${esc(shown).replace(/___/g, "<i>___</i>")}</p>`));
        });
        box.querySelector("[data-listen]").addEventListener("click", () => speech.speak(shown));
        const fb = box.querySelector(".fb-slot");
        box.querySelector(".mic-slot").append(
          micBlock(ctx, {
            prompt: "Нажмите и скажите свою реплику",
            onResult: async (text, alts) => {
              let best = null;
              for (const target of [line.en, ...line.alts]) {
                const r = bestCompare(target, [text, ...alts]);
                if (!best || r.score > best.score) best = r;
              }
              if (best.score >= 0.6) {
                bubble("you", polish(best.said), "", ` ${icon("check", "ok-mark")}`);
                turn.replaceChildren();
                ctx.core.wave(0.5);
                resolve(best.score);
                return;
              }
              tries++;
              feedback(fb, { tone: "warn", title: "Попробуйте ещё раз", text: "Скажите, например, так:", say: shown });
              speech.speak(shown);
              if (tries >= 2 && !box.querySelector(".skip")) {
                const skip = el(`<button class="link-btn skip" type="button">${icon("arrow-right")}Пропустить реплику</button>`);
                skip.addEventListener("click", () => {
                  bubble("you", shown, "", "");
                  turn.replaceChildren();
                  resolve(0.3);
                });
                box.append(skip);
              }
            },
          }),
        );
      };
      rerender = render;
      render();
      reveal(turn);
    });
    rerender = null;
    scores.push(s);
    await sleep(250);
  }

  const all = d.lines.map((l) => fillPlaceholders(l.en, values).replace(/___/g, "…"));
  turn.replaceChildren(
    el(`<div class="fb fb-ok">
      <div class="fb-head">${icon("check")}<b>Диалог завершён!</b></div>
      <p>Прослушайте весь диалог ещё раз и повторяйте за диктором.</p>
      <button class="pill-btn" type="button" data-all>${icon("play")}<span>Прослушать весь диалог</span></button>
    </div>`),
  );
  turn.querySelector("[data-all]").addEventListener("click", () => speech.speakAll(all, 400));
  ctx.core.wave(0.8);
  await ctx.next();
  const avg = scores.length ? scores.reduce((a, b) => a + b, 0) / scores.length : 0;
  return { score: avg, xp: Math.round(avg * 30) };
}

const PLACEHOLDER_LABELS = { name: "ваше имя", country: "вашу страну", city: "ваш город", number: "число", month: "месяц", any: "свой вариант" };

// ── 6. Pronunciation ─────────────────────────────────────────────────────
async function soundIntro(step, body, ctx) {
  const s = step.set;
  const root = el(`<div class="ex">
    <p class="kicker">Pronunciation · Произношение</p>
    <h2 class="ex-title small">${esc(s.title)}</h2>
    <p class="ipa">${esc(s.ipa)}</p>
    <div class="tip">${icon("lightbulb")}<p>${esc(s.tip)}</p></div>
    <p class="instr">Нажмите на слово, послушайте и повторите:</p>
    <div class="word-grid">${s.words.map((w, i) => `<button class="word-card" type="button" data-i="${i}"><b lang="en">${esc(w)}</b>${icon("volume")}</button>`).join("")}</div>
    <div class="listen-row">
      <button class="pill-btn" type="button" data-all>${icon("volume")}<span>Все слова</span></button>
      <button class="pill-btn" type="button" data-slow>${icon("snail")}<span>Медленно</span></button>
    </div>
  </div>`);
  root.querySelectorAll(".word-card").forEach((b) =>
    b.addEventListener("click", () => {
      speech.speak(s.words[Number(b.dataset.i)]);
      b.classList.add("played");
    }),
  );
  root.querySelector("[data-all]").addEventListener("click", () => speech.speakAll(s.words, 450));
  root.querySelector("[data-slow]").addEventListener("click", async () => {
    for (const w of s.words) {
      await speech.speak(w, { slow: true });
      await sleep(400);
    }
  });
  body.append(root);
  await ctx.next();
  return { score: 1, xp: 5 };
}

async function soundWord(step, body, ctx) {
  const { set: s, word } = step;
  let best = 0;
  const root = el(`<div class="ex">
    <p class="kicker">Pronunciation · ${esc(s.title)}</p>
    <div class="phrase-card"><p class="phrase big" lang="en">${esc(word)}</p><p class="ipa">${esc(s.ipa)}</p></div>
    <div class="listen-row">${listenButtons()}</div>
    <div class="tip">${icon("lightbulb")}<p>${esc(s.tip)}</p></div>
    <div class="mic-slot"></div>
    <div class="fb-slot" aria-live="polite"></div>
  </div>`);
  const fb = root.querySelector(".fb-slot");
  bindListen(root, word);
  root.querySelector(".mic-slot").append(
    micBlock(ctx, {
      prompt: "Нажмите и скажите слово",
      maxMs: 6000,
      onResult: async (text, alts) => {
        const rank = { ok: 3, close: 2, other: 1, miss: 0 };
        const res = [text, ...alts].map((t) => checkWord(word, t)).sort((a, b) => rank[b.status] - rank[a.status])[0];
        if (res.status === "ok") {
          best = 1;
          feedback(fb, { tone: "ok", title: "Отлично! Звук получился.", text: `Телефон услышал: «${res.heard}».` });
          ctx.core.wave(0.6);
          speech.speak(pick(PRAISE));
        } else if (res.status === "close") {
          best = Math.max(best, 0.6);
          feedback(fb, { tone: "info", title: "Почти!", text: `Телефон услышал «${res.heard}». Послушайте ещё раз и повторите.`, say: word });
        } else {
          best = Math.max(best, 0.2);
          feedback(fb, { tone: "warn", title: "Ещё раз", text: `Телефон услышал «${res.heard || "…"}». ${s.tip}`, say: word });
        }
      },
    }),
  );
  body.append(root);
  await sleep(250);
  if (!ctx.aborted) speech.speak(word);
  await ctx.next();
  return { score: best, xp: Math.round(best * 10) };
}

async function soundPair(step, body, ctx) {
  const { set: s, pair } = step;
  const [a, b] = pair;
  const target = Math.random() < 0.5 ? a : b;
  let listenScore = 0;
  let sayScore = 0;
  const root = el(`<div class="ex">
    <p class="kicker">Pronunciation · Слушаем разницу</p>
    <h2 class="ex-q">Какое слово прозвучало?</h2>
    <div class="listen-row"><button class="pill-btn" type="button" data-play>${icon("play")}<span>Послушать ещё раз</span></button></div>
    <div class="choices">
      <button class="choice" type="button" data-w="${esc(a)}" lang="en">${esc(a)}</button>
      <button class="choice" type="button" data-w="${esc(b)}" lang="en">${esc(b)}</button>
    </div>
    <div class="fb-slot" aria-live="polite"></div>
    <div class="say-part" hidden>
      <p class="instr">Теперь скажите слово <b lang="en">«${esc(a)}»</b>:</p>
      <div class="mic-slot"></div>
      <div class="fb2-slot" aria-live="polite"></div>
    </div>
  </div>`);
  const fb = root.querySelector(".fb-slot");
  const fb2 = root.querySelector(".fb2-slot");
  root.querySelector("[data-play]").addEventListener("click", () => speech.speak(target));
  let chosen = false;
  root.querySelectorAll(".choice").forEach((btn) =>
    btn.addEventListener("click", () => {
      if (chosen) {
        speech.speak(btn.dataset.w);
        return;
      }
      chosen = true;
      const right = btn.dataset.w === target;
      listenScore = right ? 0.5 : 0;
      root.querySelectorAll(".choice").forEach((c) => c.classList.add(c.dataset.w === target ? "right" : "dim"));
      if (!right) btn.classList.add("wrong");
      feedback(fb, right ? { tone: "ok", title: `Верно! Это «${target}».`, text: "Нажимайте на слова, чтобы сравнить их ещё раз." } : { tone: "warn", title: `Это было «${target}».`, text: "Нажмите на оба слова и послушайте разницу." });
      if (right) ctx.core.wave(0.5);
      root.querySelector(".say-part").hidden = false;
      reveal(root.querySelector(".say-part"));
    }),
  );
  root.querySelector(".mic-slot").append(
    micBlock(ctx, {
      prompt: `Нажмите и скажите «${a}»`,
      maxMs: 6000,
      onResult: async (text, alts) => {
        const rank = { ok: 3, close: 2, other: 1, miss: 0 };
        const res = [text, ...alts].map((t) => checkWord(a, t, b)).sort((x, y) => rank[y.status] - rank[x.status])[0];
        if (res.status === "ok") {
          sayScore = 0.5;
          feedback(fb2, { tone: "ok", title: "Отлично!", text: `Телефон услышал «${res.heard}» — то, что нужно.` });
          ctx.core.wave(0.6);
        } else if (res.status === "other") {
          sayScore = Math.max(sayScore, 0.1);
          feedback(fb2, { tone: "warn", title: `Получилось «${b}»`, text: s.tip, say: a });
        } else if (res.status === "close") {
          sayScore = Math.max(sayScore, 0.3);
          feedback(fb2, { tone: "info", title: "Почти!", text: `Телефон услышал «${res.heard}».`, say: a });
        } else {
          feedback(fb2, { tone: "warn", title: "Ещё раз", text: `Телефон услышал «${res.heard || "…"}».`, say: a });
        }
      },
    }),
  );
  body.append(root);
  await sleep(300);
  if (!ctx.aborted) speech.speak(target);
  await ctx.next();
  return { score: listenScore + sayScore, xp: Math.round((listenScore + sayScore) * 12) };
}

async function soundSentence(step, body, ctx) {
  const s = step.set;
  let best = 0;
  let clip = null;
  const root = el(`<div class="ex">
    <p class="kicker">Pronunciation · Фраза целиком</p>
    <div class="phrase-card"><p class="phrase" lang="en">${esc(s.sentence)}</p></div>
    <div class="listen-row">${listenButtons()}</div>
    <div class="mic-slot"></div>
    <div class="fb-slot" aria-live="polite"></div>
    ${
      speech.REC_OK
        ? `<div class="compare">
            <p class="kicker">Сравните себя с диктором</p>
            <div class="compare-row">
              <button class="pill-btn rec" type="button" data-rec>${icon("record")}<span>Записать себя</span></button>
              <button class="pill-btn" type="button" data-model>${icon("volume")}<span>Диктор</span></button>
              <button class="pill-btn" type="button" data-me disabled>${icon("play")}<span>Я</span></button>
            </div>
          </div>`
        : ""
    }
  </div>`);
  const phrase = root.querySelector(".phrase");
  const fb = root.querySelector(".fb-slot");
  bindListen(root, s.sentence);
  root.querySelector(".mic-slot").append(
    micBlock(ctx, {
      prompt: "Нажмите и скажите фразу",
      onResult: async (text, alts) => {
        const r = bestCompare(s.sentence, [text, ...alts]);
        best = Math.max(best, r.score);
        phrase.innerHTML = chipsHtml(r.words);
        const st = starCount(r.score);
        feedback(fb, st >= 2 ? { tone: "ok", title: "Хорошо получилось!" } : { tone: "info", title: "Ещё немного практики", text: "Повторите медленно, обращая внимание на выделенные слова." });
        fb.firstElementChild.insertAdjacentHTML("beforeend", starsHtml(st));
        if (st >= 2) ctx.core.wave(0.6);
      },
    }),
  );
  const recBtn = root.querySelector("[data-rec]");
  if (recBtn) {
    let rec = null;
    recBtn.addEventListener("click", async () => {
      speech.unlock();
      if (rec) {
        const out = await rec.stop();
        rec = null;
        clip = out.url;
        recBtn.classList.remove("recording");
        recBtn.querySelector("span").textContent = "Записать заново";
        root.querySelector("[data-me]").disabled = false;
        return;
      }
      try {
        rec = await speech.record({ maxMs: 7000 });
        recBtn.classList.add("recording");
        recBtn.querySelector("span").textContent = "Стоп";
        rec.finished.then((out) => {
          if (!rec) return;
          rec = null;
          clip = out.url;
          recBtn.classList.remove("recording");
          recBtn.querySelector("span").textContent = "Записать заново";
          root.querySelector("[data-me]").disabled = false;
        });
      } catch {
        feedback(fb, { tone: "warn", title: "Запись недоступна", text: speech.listenError("not-allowed") });
      }
    });
    root.querySelector("[data-model]").addEventListener("click", () => speech.speak(s.sentence));
    root.querySelector("[data-me]").addEventListener("click", () => clip && speech.playUrl(clip));
  }
  body.append(root);
  await sleep(250);
  if (!ctx.aborted) speech.speak(s.sentence);
  await ctx.next();
  return { score: best, xp: Math.round(best * 15) };
}

// ── 7. Build Your Speaking — mini talk / short story ─────────────────────
async function talk(step, body, ctx) {
  const t = step.task;
  const parts = [];
  let result = null;
  const frames = t.frame.split(/(?<=\.)\s+/);
  const root = el(`<div class="ex">
    <p class="kicker">Build Your Speaking · ${t.stage === 3 ? "Шаг 3 — три предложения" : "Шаг 4 — рассказ"}</p>
    <h2 class="ex-q" lang="en">${esc(t.title)}</h2>
    <p class="instr">${esc(t.ru)}</p>
    <ol class="frame-list">${frames.map((f) => `<li lang="en">${esc(f).replace(/___/g, "<i>___</i>")}</li>`).join("")}</ol>
    <ul class="checklist">${t.checklist.map((c, i) => `<li data-i="${i}">${icon("check")}<span>${esc(c.label)}</span></li>`).join("")}</ul>
    <div class="transcript" aria-live="polite"><p class="muted">Говорите по одному предложению: нажмите на микрофон, скажите фразу, затем следующую.</p></div>
    <div class="talk-tools">
      <button class="pill-btn" type="button" data-sample>${icon("volume")}<span>Пример рассказа</span></button>
      <button class="pill-btn" type="button" data-undo disabled>${icon("undo")}<span>Стереть последнее</span></button>
    </div>
    <div class="mic-slot"></div>
    <button class="btn wide" type="button" data-finish disabled>${icon("check")}Готово — проверить рассказ</button>
    <div class="fb-slot" aria-live="polite"></div>
  </div>`);
  const transcript = root.querySelector(".transcript");
  const fb = root.querySelector(".fb-slot");
  const undo = root.querySelector("[data-undo]");
  const finish = root.querySelector("[data-finish]");
  const update = () => {
    transcript.innerHTML = parts.length ? parts.map((p) => `<p lang="en">${esc(p)}</p>`).join("") : `<p class="muted">Говорите по одному предложению.</p>`;
    const live = checkStory(t, parts.join(" "));
    root.querySelectorAll(".checklist li").forEach((li, i) => li.classList.toggle("done", live.items[i].done));
    undo.disabled = !parts.length;
    finish.disabled = !parts.length;
  };
  root.querySelector("[data-sample]").addEventListener("click", () => speech.speak(t.sample));
  undo.addEventListener("click", () => {
    parts.pop();
    update();
  });
  root.querySelector(".mic-slot").append(
    micBlock(ctx, {
      prompt: "Нажмите и скажите следующее предложение",
      maxMs: 14000,
      onResult: async (text) => {
        parts.push(polish(text));
        update();
        reveal(finish);
      },
    }),
  );
  finish.addEventListener("click", () => {
    result = checkStory(t, parts.join(" "));
    const st = starCount(result.score);
    const missing = result.items.filter((i) => !i.done).map((i) => i.label);
    const mistakes = result.mistakes.slice(0, 2);
    feedback(
      fb,
      st >= 2
        ? { tone: "ok", title: st === 3 ? "Отличный рассказ!" : "Хороший рассказ!", text: missing.length ? `Можно добавить: ${missing.join("; ")}.` : "Вы рассказали обо всём из плана." }
        : { tone: "info", title: "Хорошее начало!", text: `Добавьте ещё: ${missing.join("; ")}.` },
    );
    const box = fb.firstElementChild;
    box.insertAdjacentHTML("beforeend", starsHtml(st));
    for (const m of mistakes) {
      const fix = el(`<button class="say" type="button">${icon("lightbulb")}<span><b>${esc(m.hint)}</b> <span lang="en">${esc(m.fix)}</span></span></button>`);
      fix.addEventListener("click", () => speech.speak(m.fix));
      box.append(fix);
    }
    if (st >= 2) {
      ctx.core.wave(0.9);
      speech.speak(pick(PRAISE));
    }
  });
  body.append(root);
  await ctx.next();
  if (!result && parts.length) result = checkStory(t, parts.join(" "));
  const score = result ? result.score : 0;
  return { score, xp: Math.round(score * 40) };
}

// ── 8. Summary ───────────────────────────────────────────────────────────
async function summary(step, body, ctx) {
  const { score, xp } = ctx.totals;
  const st = starCount(score);
  const streak = progress.streak();
  const story = progress.myStory();
  const titles = ["Хорошее начало!", "Неплохо!", "Отличная работа!", "Великолепно!"];
  const root = el(`<div class="ex ex-summary">
    <div class="big-stars">${starsHtml(st)}</div>
    <h2 class="ex-title">${esc(titles[st])}</h2>
    <p class="ex-sub">${esc(ctx.doneText || "Урок пройден.")}</p>
    <div class="stats-row">
      <div><b>+${xp}</b><span>XP</span></div>
      <div><b>${icon("flame", "flame")}${streak}</b><span>${plural(streak, "день", "дня", "дней")} подряд</span></div>
      <div><b>${Math.round(score * 100)}%</b><span>точность</span></div>
    </div>
    ${
      story.length
        ? `<div class="story-card">
            <p class="kicker">Ваш рассказ о себе растёт</p>
            <p lang="en">${esc(story.slice(0, 4).join(" "))}${story.length > 4 ? " …" : ""}</p>
            <button class="pill-btn" type="button" data-story>${icon("volume")}<span>Послушать</span></button>
          </div>`
        : ""
    }
  </div>`);
  root.querySelector("[data-story]")?.addEventListener("click", () => speech.speakAll(story, 300));
  body.append(root);
  ctx.core.wave(1);
  speech.speak(st >= 2 ? "Well done! See you tomorrow." : "Good job! Keep practising.");
  await ctx.next(ctx.finishLabel || "Готово");
  return { score: 1, xp: 0, skip: true };
}

export const EXERCISES = {
  intro,
  words,
  repeat,
  qa,
  dialogue,
  "sound-intro": soundIntro,
  "sound-word": soundWord,
  "sound-pair": soundPair,
  "sound-sentence": soundSentence,
  talk,
  summary,
};
