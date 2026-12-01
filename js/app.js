// SpeakCore — app shell: router, views, lesson runner, settings and the 3D core.
// Everything runs in the browser: no server, no accounts, no paid APIs.
import { checkWord, stars as starCount } from "./check.js?v=2.1.0";
import { BUILD_STAGES, DAY_NAMES, DAYS_PER_UNIT, SOUNDS, TOTAL_DAYS, UNITS, lessonSteps, questionsUpTo } from "./content.js?v=2.1.0";
import { EXERCISES, micBlock } from "./exercises.js?v=2.1.0";
import * as progress from "./progress.js?v=2.1.0";
import * as speech from "./speech.js?v=2.1.0";
import { store } from "./store.js?v=2.1.0";
import { $, $$, confirmSheet, el, esc, greeting, icon, openSheet, plural, starsHtml, toast } from "./ui.js?v=2.1.0";

const html = document.documentElement;
const shuffle = (list) => {
  const a = [...list];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
};
const pick = (list) => list[Math.floor(Math.random() * list.length)];

// ── 3D core ──────────────────────────────────────────────────────────────
// CSS orb used when WebGL (or the three.js bundle) is not available.
class CssCore {
  constructor() {
    this.el = $(".core-fallback");
    const place = () => this.place();
    addEventListener("resize", place, { passive: true });
    addEventListener("scroll", place, { passive: true, capture: true });
  }
  setAnchor(anchor) {
    this.anchor = anchor;
    this.place();
  }
  place() {
    if (!this.anchor || !this.el) return;
    const r = this.anchor.getBoundingClientRect();
    const size = Math.min(r.width, r.height) * 0.72;
    this.el.style.setProperty("--fx", `${r.left + r.width / 2}px`);
    this.el.style.setProperty("--fy", `${r.top + r.height / 2}px`);
    this.el.style.setProperty("--fs", `${size}px`);
  }
  setState(state) {
    if (this.el) this.el.dataset.state = state;
  }
  emitWave() {}
  dragBy() {}
}

const core = {
  impl: null,
  anchor: null,
  focus: 1,
  thinkUntil: 0,
  set(anchor, focus = 1) {
    this.anchor = anchor;
    this.focus = focus;
    this.impl?.setAnchor(anchor, { focus });
  },
  wave(strength = 0.6) {
    this.impl?.emitWave(strength);
  },
  think(ms = 380) {
    this.thinkUntil = performance.now() + ms;
  },
  drag(dx, dy) {
    this.impl?.dragBy(dx, dy);
  },
};

function hasWebGL() {
  try {
    const c = document.createElement("canvas");
    return Boolean(window.WebGLRenderingContext && (c.getContext("webgl2") || c.getContext("webgl")));
  } catch {
    return false;
  }
}

function useCssCore() {
  html.classList.remove("core-ready");
  html.classList.add("no-webgl");
  core.impl = new CssCore();
  if (core.anchor) core.impl.setAnchor(core.anchor);
}

async function initCore() {
  if (store.get("core", "on") === "off" || !hasWebGL()) return useCssCore();
  try {
    const { AICore } = await import("./core3d.js?v=2.1.0");
    const impl = new AICore($("#core-canvas"), { levelProvider: () => speech.level() });
    impl.onContextLost = useCssCore;
    impl.start();
    core.impl = impl;
    if (core.anchor) impl.setAnchor(core.anchor, { focus: core.focus });
    requestAnimationFrame(() => html.classList.add("core-ready"));
  } catch (err) {
    console.warn("3D core unavailable:", err);
    useCssCore();
  }
}

const STATE_LABEL = { idle: "готов", speaking: "говорит", listening: "слушает", thinking: "проверяет", error: "ошибка" };
setInterval(() => {
  const state = performance.now() < core.thinkUntil ? "thinking" : speech.status();
  core.impl?.setState(state);
  const tag = $("[data-core-state]");
  if (tag && tag.textContent !== STATE_LABEL[state]) tag.textContent = STATE_LABEL[state];
}, 120);

// ── Router ───────────────────────────────────────────────────────────────
const ROUTES = {
  "": viewToday,
  course: viewCourse,
  practice: viewPractice,
  "practice/repeat": viewRepeat,
  "practice/dialogues": viewDialogues,
  "practice/build": viewBuild,
  "practice/sounds": viewSounds,
  "practice/words": viewWords,
  me: viewMe,
  help: viewHelp,
};
const TAB_OF = { help: "me" };

function currentPath() {
  return decodeURIComponent(location.hash.replace(/^#\/?/, "")).replace(/\/+$/, "");
}

function navigate(hash) {
  if (location.hash === hash || (!location.hash && hash === "#/")) render();
  else location.hash = hash;
}

function render() {
  const path = currentPath();
  const view = ROUTES[path] || viewToday;
  const root = $("#view");
  root.classList.remove("view-in");
  root.replaceChildren();
  window.scrollTo(0, 0);
  const result = view(root) || {};
  void root.offsetWidth;
  root.classList.add("view-in");
  const first = path.split("/")[0];
  const tab = TAB_OF[first] ?? (ROUTES[path] ? first : "");
  $$(".tabbar a").forEach((a) => {
    if (a.dataset.tab === tab) a.setAttribute("aria-current", "page");
    else a.removeAttribute("aria-current");
  });
  updateStreak();
  core.set(result.anchor || $(".core-park"), result.focus ?? 0.5);
  result.after?.();
}

function updateStreak() {
  const n = progress.streak();
  const pill = $(".streak-pill");
  pill.querySelector("[data-streak]").textContent = n;
  pill.toggleAttribute("data-zero", n === 0);
  pill.setAttribute("aria-label", `Дней подряд: ${n}`);
}

function backLink(href, label) {
  return `<a class="back-link" href="${href}">${icon("chevron-left")}${esc(label)}</a>`;
}

// ── Today ────────────────────────────────────────────────────────────────
const COACH_LINES = [
  "Hello! Let's speak English today.",
  "Hi there! Are you ready to practise?",
  "Good to see you! Let's start.",
  "Practice makes perfect. Let's go!",
  "Every day a little bit. You can do it!",
];

function viewToday(root) {
  const name = progress.values().name;
  const finished = progress.doneCount() >= TOTAL_DAYS;
  const idx = progress.nextDayIndex();
  const u = Math.floor(idx / DAYS_PER_UNIT);
  const d = idx % DAYS_PER_UNIT;
  const unit = UNITS[u];
  const sound = SOUNDS[unit.sound];
  const today = progress.practicedToday();
  const streak = progress.streak();
  const lvl = progress.level();
  const story = progress.myStory();
  const startLabel = finished ? "Выбрать урок для повторения" : idx === 0 && !today ? "Начать первый урок" : today ? "Следующий урок" : "Начать урок";

  root.innerHTML = `
    <section class="hero">
      <button class="hero-orb" type="button" data-orb aria-label="Ваш тренер. Нажмите, чтобы он заговорил">
        <span class="orb-tag">Coach · <span data-core-state>готов</span></span>
      </button>
      <p class="kicker">${esc(greeting())}${name ? `, ${esc(name)}` : ""}!</p>
      <h1 class="display hero-title">Говорим по-английски <em>каждый день</em></h1>
      <p class="lead">Курс для тех, кто начинает с нуля. Слушайте британский голос, повторяйте и отвечайте вслух — по 10–15 минут в день.</p>
    </section>
    ${store.get("onboarded") ? "" : welcomeHtml()}
    <section class="card glass hud-corners today-card">
      <div class="chips">
        <span class="chip hot">${icon("calendar")}День ${idx + 1} из ${TOTAL_DAYS}</span>
        <span class="chip">${esc(DAY_NAMES[d])}</span>
        <span class="chip">${icon("clock")}10–15 мин</span>
      </div>
      <p class="kicker">Тема ${u + 1} · ${esc(unit.ru)}</p>
      <h2 class="card-title" lang="en">${esc(unit.title)}</h2>
      <p class="lesson-goal">${esc(unit.goal)}</p>
      <div class="bar" aria-hidden="true"><i style="--p:${Math.round(progress.unitProgress(u) * 100)}%"></i></div>
      <button class="btn btn-primary btn-lg wide" type="button" data-start>${icon("play")}<span>${startLabel}</span></button>
      ${today ? `<p class="done-note">${icon("check")}Сегодня вы уже занимались — отлично! Можно продолжить.</p>` : ""}
    </section>
    <div class="stat-strip">
      <div><b>${icon("flame", "flame")}${streak}</b><span>${plural(streak, "день", "дня", "дней")} подряд</span></div>
      <div><b>${esc(lvl.cefr)}</b><span>${esc(lvl.name)}</span></div>
      <div><b>${progress.load().spoken}</b><span>раз говорили</span></div>
    </div>
    <h2 class="section-title">Быстрая практика · 3 минуты</h2>
    <div class="tiles">
      <button class="tile glass" type="button" data-run="everyday">
        <span class="tile-icon">${icon("smile")}</span><b lang="en">Everyday Speaking</b><span>Простые вопросы о себе</span><span class="meta">6 вопросов</span>
      </button>
      <button class="tile glass" type="button" data-run="repeat-mix" style="--c: var(--ok)">
        <span class="tile-icon">${icon("repeat")}</span><b lang="en">Listen &amp; Repeat</b><span>Слушайте и повторяйте фразы</span><span class="meta">8 фраз</span>
      </button>
      <button class="tile glass wide-tile" type="button" data-run="sound" data-arg="${esc(sound.id)}" style="--c: var(--violet)">
        <span class="tile-icon">${icon("ear")}</span>
        <span class="grow"><b>Звук темы: ${esc(sound.title)}</b><span>${esc(sound.ipa)}</span></span>${icon("chevron-right")}
      </button>
    </div>
    ${
      story.length
        ? `<h2 class="section-title">Мой рассказ · My story</h2>
           <section class="story-card">
             <p lang="en">${esc(story.slice(-3).join(" "))}</p>
             <div class="listen-row"><button class="pill-btn" type="button" data-story>${icon("volume")}<span>Послушать</span></button><a class="link-btn" href="#/me">Весь рассказ ${icon("chevron-right")}</a></div>
           </section>`
        : ""
    }`;

  root.querySelector("[data-start]").addEventListener("click", () => (finished ? navigate("#/course") : startLesson(idx)));
  const orb = root.querySelector("[data-orb]");
  bindOrb(orb, name);
  return { anchor: orb, focus: 1 };
}

function welcomeHtml() {
  return `<section class="card glass welcome">
    <p class="kicker">Добро пожаловать</p>
    <h2 class="card-title">Как проходят занятия</h2>
    <ol class="steps">
      <li><span><b>Слушайте.</b> Британский диктор произносит фразы — можно медленно.</span></li>
      <li><span><b>Повторяйте вслух.</b> Телефон распознаёт речь и подсвечивает слова.</span></li>
      <li><span><b>Отвечайте о себе.</b> От коротких ответов — к целому рассказу.</span></li>
    </ol>
    <p class="muted small">Бесплатно и без регистрации. Нужны только микрофон и интернет.</p>
    <button class="btn wide" type="button" data-check>${icon("headphones")}<span>Проверить звук и микрофон</span></button>
  </section>`;
}

// The hero core: drag to spin it, tap to hear the coach.
function bindOrb(orb, name) {
  let last = null;
  let moved = 0;
  orb.addEventListener("pointerdown", (e) => {
    last = { x: e.clientX, y: e.clientY };
    moved = 0;
  });
  orb.addEventListener("pointermove", (e) => {
    if (!last) return;
    const dx = e.clientX - last.x;
    const dy = e.clientY - last.y;
    moved += Math.abs(dx) + Math.abs(dy);
    last = { x: e.clientX, y: e.clientY };
    core.drag(dx, dy);
  });
  const end = () => (last = null);
  orb.addEventListener("pointerup", end);
  orb.addEventListener("pointercancel", end);
  orb.addEventListener("pointerleave", end);
  orb.addEventListener("click", () => {
    if (moved > 14) return;
    speech.unlock();
    core.wave(0.9);
    speech.speak(name && Math.random() < 0.5 ? `Hello, ${name}! Let's speak English today.` : pick(COACH_LINES));
  });
}

// ── Course ───────────────────────────────────────────────────────────────
function viewCourse(root) {
  const next = progress.nextDayIndex();
  const done = progress.doneCount();
  root.innerHTML = `
    <header class="page-head">
      <p class="kicker">${TOTAL_DAYS} уроков · ${UNITS.length} тем</p>
      <h1 class="display page-title">Курс</h1>
      <p class="muted">От «Hello!» до рассказа о себе. Каждая тема — три дня: новое, практика и свободная речь.</p>
      <div class="bar" aria-hidden="true"><i style="--p:${Math.round((done / TOTAL_DAYS) * 100)}%"></i></div>
      <p class="muted small">Пройдено уроков: ${done} из ${TOTAL_DAYS}</p>
    </header>
    <ol class="units">${UNITS.map((unit, u) => unitHtml(unit, u, next)).join("")}</ol>`;
  root.querySelectorAll("[data-day]").forEach((b) => b.addEventListener("click", () => openDay(Number(b.dataset.day))));
  return {
    after() {
      const cur = root.querySelector(".unit.current");
      if (cur && next >= DAYS_PER_UNIT) cur.scrollIntoView({ block: "center" });
    },
  };
}

function unitHtml(unit, u, next) {
  const days = [0, 1, 2]
    .map((d) => {
      const i = u * DAYS_PER_UNIT + d;
      const isDone = progress.isDone(u, d);
      const current = i === next && !isDone;
      const locked = !isDone && i > next;
      const state = isDone ? "пройден" : locked ? "закрыт" : "доступен";
      return `<button class="day${isDone ? " done" : ""}${current ? " current" : ""}${locked ? " locked" : ""}" type="button" data-day="${i}" aria-label="День ${i + 1}, ${DAY_NAMES[d]}: ${state}">
        <span class="day-n">День ${i + 1}</span>
        <span class="day-name">${esc(DAY_NAMES[d])}</span>
        ${isDone ? starsHtml(progress.dayStars(u, d)) : locked ? icon("lock") : icon("play")}
      </button>`;
    })
    .join("");
  const unitDone = progress.unitProgress(u) === 1;
  const current = !unitDone && Math.floor(next / DAYS_PER_UNIT) === u;
  return `<li class="unit glass${unitDone ? " done" : ""}${current ? " current" : ""}">
    <div class="unit-head">
      <span class="unit-num">${unitDone ? icon("check") : u + 1}</span>
      <div><h2 lang="en">${esc(unit.title)}</h2><p>${esc(unit.ru)}</p></div>
    </div>
    <p class="unit-goal">${esc(unit.goal)}</p>
    <div class="days">${days}</div>
    <p class="unit-sound">${icon("ear")}Произношение: ${esc(SOUNDS[unit.sound].title)}</p>
  </li>`;
}

async function openDay(i) {
  speech.unlock();
  if (!progress.isUnlocked(i)) {
    const ok = await confirmSheet({
      title: "Этот урок ещё закрыт",
      text: "Лучше проходить уроки по порядку: каждый следующий опирается на предыдущий. Открыть всё равно?",
      ok: "Открыть",
      cancel: "Не сейчас",
    });
    if (!ok) return;
  }
  startLesson(i);
}

function startLesson(i) {
  const u = Math.floor(i / DAYS_PER_UNIT);
  const d = i % DAYS_PER_UNIT;
  const unit = UNITS[u];
  const before = progress.level().name;
  const last = i === TOTAL_DAYS - 1;
  runSession({
    steps: lessonSteps(u, d),
    label: `Тема ${u + 1} · День ${i + 1} · ${DAY_NAMES[d]}`,
    doneText: last
      ? "Вы прошли весь курс! Теперь вы можете рассказать о себе, своей семье и своём дне по-английски."
      : `Урок «${unit.title}» пройден. ${d === 2 ? "Тема закрыта — дальше новая!" : "Завтра — следующий урок."}`,
    bonus: 20,
    onComplete({ score, xp }) {
      progress.completeDay(u, d, starCount(score));
      progress.addXp(xp);
    },
  }).then(() => {
    const now = progress.level();
    if (now.name !== before) toast(`Новый уровень: ${now.name} · ${now.cefr}!`, 4200);
  });
}

// ── Practice ─────────────────────────────────────────────────────────────
const PRACTICE = [
  { run: "everyday", icon: "smile", c: "var(--cyan)", en: "Everyday Speaking", ru: "Простые вопросы: имя, страна, возраст, работа", meta: "6 вопросов · с шаблоном" },
  { href: "#/practice/dialogues", icon: "users", c: "var(--blue)", en: "Daily Conversations", ru: "Диалоги из жизни: знакомство, кафе, магазин, дорога", meta: "Диалоги" },
  { href: "#/practice/repeat", icon: "repeat", c: "var(--ok)", en: "Listen & Repeat", ru: "Британский диктор говорит — вы повторяете", meta: "По темам" },
  { run: "answer", icon: "question", c: "var(--gold)", en: "Answer the Question", ru: "Отвечайте голосом своими словами", meta: "6 вопросов" },
  { href: "#/practice/build", icon: "layers", c: "var(--violet)", en: "Build Your Speaking", ru: "От 2–3 слов к предложениям и рассказу", meta: "4 шага" },
  { href: "#/practice/sounds", icon: "ear", c: "#ff8fb1", en: "Pronunciation", ru: "Сравните своё произношение с образцом", meta: `${Object.keys(SOUNDS).length} звуков` },
];

function viewPractice(root) {
  root.innerHTML = `
    <header class="page-head">
      <p class="kicker">Practice · в любое время</p>
      <h1 class="display page-title">Практика</h1>
      <p class="muted">Короткие тренировки по 3–5 минут. Вопросы и фразы берутся из тем, которые вы уже прошли.</p>
    </header>
    <div class="tiles">
      ${PRACTICE.map((p) => {
        const inner = `<span class="tile-icon">${icon(p.icon)}</span><b lang="en">${esc(p.en)}</b><span>${esc(p.ru)}</span><span class="meta">${esc(p.meta)}</span>`;
        return p.run
          ? `<button class="tile glass" type="button" data-run="${p.run}" style="--c: ${p.c}">${inner}</button>`
          : `<a class="tile glass" href="${p.href}" style="--c: ${p.c}">${inner}</a>`;
      }).join("")}
    </div>
    <h2 class="section-title">Помощники</h2>
    <div class="list">
      <a class="row-link glass" href="#/practice/words"><span class="tile-icon">${icon("book")}</span><span class="grow"><b>Слова по темам</b><small>Слушайте слова каждого урока</small></span>${icon("chevron-right")}</a>
      <a class="row-link glass" href="words.html"><span class="tile-icon" style="--c: var(--gold)">${icon("keyboard")}</span><span class="grow"><b>Тест слов</b><small>75 слов: видите по-русски и по-узбекски — пишете по-английски</small></span>${icon("chevron-right")}</a>
    </div>`;
}

function unitRows(attr, sub) {
  return UNITS.map(
    (unit, u) => `<button class="row-link glass" type="button" ${attr}="${u}">
      <span class="unit-num">${u + 1}</span>
      <span class="grow"><b lang="en">${esc(unit.title)}</b><small>${esc(sub(unit, u))}</small></span>${icon("chevron-right")}
    </button>`,
  ).join("");
}

function viewRepeat(root) {
  root.innerHTML = `
    <header class="page-head">
      ${backLink("#/practice", "Практика")}
      <p class="kicker">Listen &amp; Repeat</p>
      <h1 class="display page-title">Слушайте и повторяйте</h1>
      <p class="muted">Диктор говорит фразу с британским акцентом, вы повторяете вслух. Слова подсветятся: <span class="w w-ok">зелёные</span> — отлично, <span class="w w-close">жёлтые</span> — почти, <span class="w w-miss">красные</span> — не расслышано.</p>
    </header>
    <div class="list">
      <button class="row-link glass" type="button" data-run="repeat-mix"><span class="tile-icon" style="--c: var(--ok)">${icon("refresh")}</span><span class="grow"><b>Микс из пройденных тем</b><small>8 случайных фраз</small></span>${icon("chevron-right")}</button>
      <p class="group-title">По темам</p>
      ${unitRows("data-repeat", (unit) => `${unit.ru} · ${unit.phrases.length} фраз`)}
    </div>`;
  root.querySelectorAll("[data-repeat]").forEach((b) => b.addEventListener("click", () => runPractice("repeat", b.dataset.repeat)));
}

function viewDialogues(root) {
  const groups = UNITS.map(
    (unit, u) => `<p class="group-title">Тема ${u + 1} · <span lang="en">${esc(unit.title)}</span></p>
      ${unit.dialogues
        .map(
          (dl, k) => `<button class="row-link glass" type="button" data-dialogue="${u}:${k}">
            <span class="tile-icon" style="--c: var(--blue)">${icon("message")}</span>
            <span class="grow"><b lang="en">${esc(dl.title)}</b><small>${esc(dl.ru)} · ${dl.lines.filter((l) => l.who === "you").length} ваших реплик</small></span>${icon("chevron-right")}
          </button>`,
        )
        .join("")}`,
  ).join("");
  root.innerHTML = `
    <header class="page-head">
      ${backLink("#/practice", "Практика")}
      <p class="kicker">Daily Conversations</p>
      <h1 class="display page-title">Диалоги из жизни</h1>
      <p class="muted">Собеседник говорит свою реплику, вы отвечаете голосом. Сначала — с текстом подсказки, потом попробуйте без него (кнопка «Текст реплик»).</p>
    </header>
    <div class="list">${groups}</div>`;
  root.querySelectorAll("[data-dialogue]").forEach((b) => b.addEventListener("click", () => runPractice("dialogue", b.dataset.dialogue)));
}

function viewBuild(root) {
  root.innerHTML = `
    <header class="page-head">
      ${backLink("#/practice", "Практика")}
      <p class="kicker">Build Your Speaking</p>
      <h1 class="display page-title">Строим речь</h1>
      <p class="muted">Четыре шага — от пары слов до небольшого рассказа. Выберите тему и пройдите шаги подряд.</p>
    </header>
    <ol class="stages card glass">
      ${BUILD_STAGES.map((s) => `<li><span class="num">${s.stage}</span><div><b>${esc(s.title)} · <span lang="en">${esc(s.en)}</span></b><p>${esc(s.ru)}</p></div></li>`).join("")}
    </ol>
    <h2 class="section-title">Выберите тему</h2>
    <div class="list">${unitRows("data-build", (unit) => (unit.talk ? `Шаги 1–${unit.talk.stage} · итог: «${unit.talk.title}»` : "Шаги 1–2: короткие ответы и предложения"))}</div>`;
  root.querySelectorAll("[data-build]").forEach((b) => b.addEventListener("click", () => runPractice("build", b.dataset.build)));
}

function viewSounds(root) {
  root.innerHTML = `
    <header class="page-head">
      ${backLink("#/practice", "Практика")}
      <p class="kicker">Pronunciation Practice</p>
      <h1 class="display page-title">Произношение</h1>
      <p class="muted">Звуки, которые труднее всего даются русскоязычным. Послушайте образец, скажите сами, запишите свой голос и сравните с диктором.</p>
    </header>
    <div class="sound-grid">
      ${Object.values(SOUNDS)
        .map(
          (s) => `<button class="sound-card glass" type="button" data-sound="${esc(s.id)}">
            <b>${esc(s.title)}</b><span class="ipa">${esc(s.ipa)}</span><small lang="en">${esc(s.words.slice(0, 3).join(", "))}</small>
          </button>`,
        )
        .join("")}
    </div>`;
  root.querySelectorAll("[data-sound]").forEach((b) => b.addEventListener("click", () => runPractice("sound", b.dataset.sound)));
}

let wordsUnit = null;
function viewWords(root) {
  if (wordsUnit === null) wordsUnit = progress.currentUnitIndex();
  root.innerHTML = `
    <header class="page-head">
      ${backLink("#/practice", "Практика")}
      <p class="kicker">Vocabulary · помощник</p>
      <h1 class="display page-title">Слова по темам</h1>
      <p class="muted">Словарь — только помощник. Главное — говорить: используйте эти слова в ответах на уроках.</p>
    </header>
    <div class="unit-chips" role="group" aria-label="Тема">
      ${UNITS.map((unit, u) => `<button class="unit-chip" type="button" data-u="${u}" aria-pressed="${u === wordsUnit}">${u + 1}. <span lang="en">${esc(unit.title)}</span></button>`).join("")}
    </div>
    <div class="vocab glass"></div>
    <div class="listen-row" style="margin-top:14px"><button class="pill-btn" type="button" data-all>${icon("volume")}<span>Слушать все слова</span></button></div>
    <h2 class="section-title">Проверить себя</h2>
    <a class="row-link glass" href="words.html"><span class="tile-icon" style="--c: var(--gold)">${icon("keyboard")}</span><span class="grow"><b>Тест слов</b><small>75 слов · напишите по-английски</small></span>${icon("chevron-right")}</a>`;
  const vocab = root.querySelector(".vocab");
  const fill = () => {
    const unit = UNITS[wordsUnit];
    vocab.innerHTML = unit.words
      .map(([en, ru], i) => `<button type="button" data-w="${i}">${icon("volume")}<b lang="en">${esc(en)}</b><span>${esc(ru)}</span></button>`)
      .join("");
    vocab.querySelectorAll("[data-w]").forEach((b) =>
      b.addEventListener("click", () => {
        speech.unlock();
        speech.speak(unit.words[Number(b.dataset.w)][0]);
      }),
    );
  };
  root.querySelectorAll("[data-u]").forEach((b) =>
    b.addEventListener("click", () => {
      wordsUnit = Number(b.dataset.u);
      root.querySelectorAll("[data-u]").forEach((x) => x.setAttribute("aria-pressed", String(x === b)));
      fill();
    }),
  );
  root.querySelector("[data-all]").addEventListener("click", () => {
    speech.unlock();
    speech.speakAll(UNITS[wordsUnit].words.map((w) => w[0]), 450);
  });
  fill();
  return {
    after: () => root.querySelector('.unit-chip[aria-pressed="true"]')?.scrollIntoView({ block: "nearest", inline: "center" }),
  };
}

// Questions for quick practice: mostly the current topic plus a few older ones.
function pickQuestions(n) {
  const cur = Math.max(1, progress.currentUnitIndex());
  const pool = questionsUpTo(cur);
  const recentIds = new Set([...UNITS[cur].questions, ...UNITS[cur - 1].questions].map((q) => q.id));
  const recent = shuffle(pool.filter((q) => recentIds.has(q.id)));
  const older = shuffle(pool.filter((q) => !recentIds.has(q.id)));
  const chosen = [...recent.slice(0, Math.ceil(n / 2)), ...older];
  for (const q of recent.slice(Math.ceil(n / 2))) chosen.push(q);
  return shuffle(chosen.slice(0, n));
}

function runPractice(kind, arg) {
  let steps = [];
  let label = "Практика";
  if (kind === "everyday") {
    label = "Everyday Speaking";
    steps = pickQuestions(6).map((item) => ({ kind: "qa", item, mode: "frames" }));
  } else if (kind === "answer") {
    label = "Answer the Question";
    steps = pickQuestions(6).map((item) => ({ kind: "qa", item, mode: "open" }));
  } else if (kind === "repeat") {
    const unit = UNITS[Number(arg)];
    label = `Listen & Repeat · ${unit.title}`;
    steps = unit.phrases.map((item) => ({ kind: "repeat", item }));
  } else if (kind === "repeat-mix") {
    label = "Listen & Repeat · микс";
    const upTo = Math.max(1, progress.currentUnitIndex());
    steps = shuffle(UNITS.slice(0, upTo + 1).flatMap((u) => u.phrases))
      .slice(0, 8)
      .map((item) => ({ kind: "repeat", item }));
  } else if (kind === "dialogue") {
    const [u, k] = String(arg).split(":").map(Number);
    const unit = UNITS[u];
    label = `Daily Conversation · ${unit.title}`;
    steps = [{ kind: "dialogue", item: unit.dialogues[k], mode: "text" }];
  } else if (kind === "build") {
    const unit = UNITS[Number(arg)];
    label = `Build Your Speaking · ${unit.title}`;
    const qs = unit.questions.filter((q) => !["greeting", "nicetomeet", "count", "expect"].includes(q.type)).slice(0, 3);
    steps = [
      ...qs.map((item) => ({ kind: "qa", item, mode: "short" })),
      ...qs.map((item) => ({ kind: "qa", item, mode: "full" })),
      ...(unit.talk ? [{ kind: "talk", task: unit.talk }] : []),
    ];
  } else if (kind === "sound") {
    const set = SOUNDS[arg];
    if (!set) return;
    label = `Pronunciation · ${set.title}`;
    steps = [
      { kind: "sound-intro", set },
      ...shuffle(set.words)
        .slice(0, 3)
        .map((word) => ({ kind: "sound-word", set, word })),
      ...shuffle(set.pairs)
        .slice(0, 2)
        .map((pair) => ({ kind: "sound-pair", set, pair })),
      { kind: "sound-sentence", set },
    ];
  }
  if (!steps.length) return;
  steps.push({ kind: "summary" });
  runSession({
    steps,
    label,
    doneText: "Тренировка завершена. Так держать!",
    onComplete({ xp }) {
      progress.addXp(xp);
      progress.practiceDone();
    },
  });
}

// ── Profile ──────────────────────────────────────────────────────────────
const WEEKDAYS = ["Вс", "Пн", "Вт", "Ср", "Чт", "Пт", "Сб"];

function lastWeek() {
  const p = progress.load();
  const active = new Set(Object.keys(p.history || {}).filter((k) => p.history[k] > 0));
  Object.values(p.done || {}).forEach((x) => x?.date && active.add(x.date));
  const days = [];
  for (let i = 6; i >= 0; i--) {
    const date = new Date();
    date.setDate(date.getDate() - i);
    const key = progress.today(date);
    days.push({ label: WEEKDAYS[date.getDay()], on: active.has(key), today: i === 0 });
  }
  return days;
}

function viewMe(root) {
  const p = progress.load();
  const lvl = progress.level();
  const name = progress.values().name;
  const story = progress.myStory();
  const streak = progress.streak();
  root.innerHTML = `
    <header class="page-head">
      <p class="kicker">Профиль</p>
      <h1 class="display page-title">${name ? esc(name) : "Мой прогресс"}</h1>
    </header>
    <section class="card glass hud-corners level-card">
      <p class="kicker">Уровень</p>
      <p class="level-name">${esc(lvl.name)} <span class="cefr">${esc(lvl.cefr)}</span></p>
      <div class="bar" aria-hidden="true"><i style="--p:${Math.round(lvl.progress * 100)}%"></i></div>
      <p class="muted small">${lvl.next ? `${lvl.xp} XP · до уровня ${esc(lvl.next.name)} осталось ${lvl.next.xp - lvl.xp} XP` : `${lvl.xp} XP · высший уровень курса!`}</p>
    </section>
    <div class="stat-grid">
      <div class="stat"><b>${icon("flame", "flame")}${streak}</b><span>${plural(streak, "день", "дня", "дней")} подряд</span></div>
      <div class="stat"><b>${progress.doneCount()}/${TOTAL_DAYS}</b><span>уроков пройдено</span></div>
      <div class="stat"><b>${p.spoken}</b><span>раз говорили вслух</span></div>
      <div class="stat"><b>${p.xp}</b><span>очков опыта (XP)</span></div>
    </div>
    <section class="card glass gap-top">
      <p class="kicker">Эта неделя</p>
      <div class="week">${lastWeek()
        .map((d) => `<div class="week-day${d.on ? " on" : ""}${d.today ? " today" : ""}"><span class="dot">${icon("check")}</span>${d.label}</div>`)
        .join("")}</div>
    </section>
    <section class="card glass gap-top">
      <p class="kicker">My story · Мой рассказ</p>
      ${
        story.length
          ? `<p class="muted small">Эти предложения вы сказали сами на уроках.</p>
             <ol class="story-list">${story.map((s) => `<li lang="en">${esc(s)}</li>`).join("")}</ol>
             <button class="pill-btn" type="button" data-story>${icon("volume")}<span>Послушать мой рассказ</span></button>`
          : `<p class="muted">Здесь появятся предложения о вас — те, что вы скажете на уроках. Шаг за шагом из них сложится ваш рассказ на английском.</p>`
      }
    </section>
    <div class="menu glass">
      <button class="menu-row" type="button" data-settings>${icon("sliders")}<span>Голос, скорость и перевод</span>${icon("chevron-right")}</button>
      <button class="menu-row" type="button" data-check>${icon("headphones")}<span>Проверить звук и микрофон</span>${icon("chevron-right")}</button>
      <a class="menu-row" href="#/help">${icon("help")}<span>Помощь и вопросы</span>${icon("chevron-right")}</a>
      <a class="menu-row" href="words.html">${icon("book")}<span>Тест слов</span>${icon("chevron-right")}</a>
      <button class="menu-row danger" type="button" data-reset>${icon("trash")}<span>Сбросить прогресс</span></button>
    </div>
    <p class="footnote">SpeakCore бесплатный: голос и распознавание речи — встроенные функции вашего телефона. Прогресс хранится только на этом устройстве.</p>`;
}

// ── Help ─────────────────────────────────────────────────────────────────
const FAQ = [
  {
    icon: "calendar",
    q: "Как заниматься, чтобы заговорить",
    a: `<ol>
      <li><span>Один урок в день, 10–15 минут. Лучше каждый день понемногу, чем раз в неделю много.</span></li>
      <li><span>Всегда говорите <b>вслух</b>, даже если не уверены. Ошибки — это нормально.</span></li>
      <li><span>Если фраза звучит быстро — нажмите «Медленно».</span></li>
      <li><span>Трудные фразы повторяйте 2–3 раза, пока не загорятся зелёным.</span></li>
      <li><span>В свободную минуту заходите в «Практику»: вопросы, диалоги, произношение.</span></li>
    </ol>`,
  },
  {
    icon: "mic",
    q: "Не работает микрофон",
    a: `<ol>
      <li><span>Откройте сайт в <b>Safari</b> на iPhone или в <b>Chrome</b> на Android.</span></li>
      <li><span>При первом нажатии на микрофон браузер спросит разрешение — нажмите «Разрешить».</span></li>
      <li><span>Если случайно запретили: в Safari нажмите «аА» в адресной строке → «Настройки веб-сайта» → «Микрофон» → «Разрешить».</span></li>
      <li><span>На iPhone включите диктовку: Настройки → Основные → Клавиатура → «Включение диктовки».</span></li>
      <li><span>Нужен интернет: речь распознаёт сервис Apple или Google.</span></li>
      <li><span>Если не получается — отвечайте текстом (кнопка «Ответить текстом»).</span></li>
    </ol>`,
  },
  {
    icon: "volume",
    q: "Как включить британский голос",
    a: `<p><b>iPhone:</b> Настройки → Универсальный доступ → Устное содержимое → Голоса → Английский. Выберите голос с пометкой «Великобритания» (например, Daniel или Serena) и загрузите его. Потом выберите этот голос в настройках SpeakCore.</p>
      <p><b>Android:</b> в настройках телефона найдите «Синтез речи» (Text-to-speech) → Google → установите English (United Kingdom).</p>`,
  },
  {
    icon: "plus-square",
    q: "Установить как приложение",
    a: `<p><b>iPhone (Safari):</b> кнопка «Поделиться» ${icon("share")} → «На экран „Домой“».</p>
      <p><b>Android (Chrome):</b> меню ⋮ → «Добавить на главный экран».</p>
      <p>Значок SpeakCore появится рядом с другими приложениями.</p>`,
  },
  {
    icon: "eye",
    q: "Что значат цвета слов",
    a: `<p><span class="w w-ok">Зелёное</span> слово — сказано отлично. <span class="w w-close">Жёлтое</span> — почти, повторите ещё раз. <span class="w w-miss">Красное</span> — телефон не расслышал это слово.</p>
      <p>Звёзды: ★★★ — отлично, ★★ — хорошо, ★ — есть над чем поработать.</p>`,
  },
  {
    icon: "info",
    q: "Это правда бесплатно?",
    a: `<p>Да. Сайт бесплатно размещён на GitHub Pages, а голос и распознавание речи — встроенные функции вашего телефона. Нет подписок, рекламы и регистрации.</p>`,
  },
  {
    icon: "lock",
    q: "Где хранится мой прогресс",
    a: `<p>Только на этом устройстве, в браузере. Если очистить данные Safari или открыть сайт в режиме «Частный доступ», прогресс пропадёт.</p>`,
  },
];

function viewHelp(root) {
  root.innerHTML = `
    <header class="page-head">
      ${backLink("#/me", "Профиль")}
      <p class="kicker">Помощь</p>
      <h1 class="display page-title">Вопросы и ответы</h1>
    </header>
    ${FAQ.map(
      (f, i) => `<details class="faq glass"${i === 0 ? " open" : ""}>
        <summary>${icon(f.icon)}<span>${esc(f.q)}</span>${icon("chevron-right", "chev")}</summary>
        <div class="faq-body">${f.a}</div>
      </details>`,
    ).join("")}
    <button class="btn wide gap-top" type="button" data-check>${icon("headphones")}<span>Проверить звук и микрофон</span></button>`;
}

// ── Sheets: settings, sound check, reset ─────────────────────────────────
function sheetHead(title) {
  return el(`<div class="sheet-head"><h2 class="sheet-title">${esc(title)}</h2><button class="icon-btn" type="button" data-x aria-label="Закрыть">${icon("x")}</button></div>`);
}

function segField(label, key, options, fallback, hint = "", onChange) {
  const value = store.get(key, fallback);
  const field = el(`<div class="field">
    <span class="field-label">${esc(label)}</span>
    <div class="seg wide" role="group" aria-label="${esc(label)}">
      ${options.map(([v, text]) => `<button type="button" data-v="${esc(v)}" aria-pressed="${v === value}">${esc(text)}</button>`).join("")}
    </div>
    ${hint ? `<p class="hint">${esc(hint)}</p>` : ""}
  </div>`);
  field.querySelectorAll("[data-v]").forEach((b) =>
    b.addEventListener("click", () => {
      store.set(key, b.dataset.v);
      field.querySelectorAll("[data-v]").forEach((x) => x.setAttribute("aria-pressed", String(x === b)));
      onChange?.(b.dataset.v);
    }),
  );
  return field;
}

function britishHint() {
  return `<div class="warn-box">${icon("info")}<p>Британского голоса на телефоне пока нет. <b>iPhone:</b> Настройки → Универсальный доступ → Устное содержимое → Голоса → Английский → голос «Великобритания» (Daniel, Serena…) → загрузить. <b>Android:</b> Синтез речи → Google → English (United Kingdom).</p></div>`;
}

function openSettings() {
  return openSheet((body, close) => {
    body.append(sheetHead("Настройки"));
    const voiceField = el(`<div class="field">
      <span class="field-label">Голос диктора</span>
      <div class="voice-list" role="radiogroup" aria-label="Голос диктора"><p class="muted small">Загружаю голоса…</p></div>
      <div class="voice-warn"></div>
      <button class="pill-btn" type="button" data-test>${icon("volume")}<span>Проверить голос</span></button>
    </div>`);
    body.append(voiceField);
    body.append(
      segField("Скорость речи", "speed", [["normal", "Обычная"], ["slow", "Медленнее"]], "normal", "", () => speech.speak("This is my speed.")),
      segField("Перевод на русский", "translations", [["show", "Показывать"], ["tap", "По нажатию"]], "show", "Когда освоитесь, выберите «По нажатию» — так вы учитесь понимать без перевода."),
      segField("Распознавание речи", "recLang", [["en-GB", "English UK"], ["en-US", "English US"]], "en-GB", "Если телефон плохо понимает вас, попробуйте English US."),
      segField("3D-ядро", "core", [["on", "Включено"], ["off", "Выключено"]], "on", "На старом телефоне выключите, чтобы экономить батарею.", () => setTimeout(() => location.reload(), 250)),
    );
    const reset = el(`<button class="btn btn-danger wide" type="button">${icon("trash")}<span>Сбросить прогресс</span></button>`);
    reset.addEventListener("click", () => {
      close();
      resetProgress();
    });
    body.append(reset);
    body.querySelector("[data-x]").addEventListener("click", () => close());
    voiceField.querySelector("[data-test]").addEventListener("click", () => {
      speech.unlock();
      speech.speak("Hello! Nice to meet you. Let's speak English together.");
    });

    const list = voiceField.querySelector(".voice-list");
    speech.voicesReady().then(() => {
      const voices = speech.englishVoices().slice(0, 16);
      const cur = speech.currentVoice();
      list.innerHTML = voices.length
        ? voices
            .map(
              (v) => `<label class="voice-opt"><input type="radio" name="voice" value="${esc(v.voiceURI)}"${cur && v.voiceURI === cur.voiceURI ? " checked" : ""}>
                <span class="voice-name">${esc(v.name)}</span><span class="badge${speech.isBritish(v) ? " uk" : ""}">${speech.isBritish(v) ? "UK" : esc(v.lang.replace("_", "-"))}</span></label>`,
            )
            .join("")
        : `<p class="muted small">На этом устройстве не найдено английских голосов. Попробуйте Safari (iPhone) или Chrome (Android).</p>`;
      if (!voices.some(speech.isBritish)) voiceField.querySelector(".voice-warn").innerHTML = britishHint();
      list.addEventListener("change", (e) => {
        if (e.target.name !== "voice") return;
        store.set("voiceURI", e.target.value);
        speech.speak("Hello! This is my voice.");
      });
    });
  });
}

function micCheck() {
  const ctx = { aborted: false };
  let meter = null;
  return openSheet((body, close) => {
    body.append(sheetHead("Проверка звука и микрофона"));
    const s1 = el(`<div class="check-step"><span class="num">1</span><div>
      <b>Звук</b>
      <p class="muted small">Сделайте громкость побольше. На iPhone выключите беззвучный режим (переключатель на боку телефона).</p>
      <button class="pill-btn" type="button" data-hear>${icon("volume")}<span>Послушать диктора</span></button>
      <div class="voice-info"></div>
    </div></div>`);
    const s2 = el(`<div class="check-step"><span class="num">2</span><div>
      <b>Микрофон</b>
      <p class="muted small">Нажмите кнопку и скажите что-нибудь вслух. Браузер спросит разрешение — нажмите «Разрешить». Полоска должна двигаться от вашего голоса.</p>
      <button class="pill-btn" type="button" data-mic-test>${icon("mic")}<span>Включить микрофон</span></button>
      <div class="bar level-meter" hidden aria-hidden="true"><i style="--p:0%"></i></div>
      <div class="mic-test-result" aria-live="polite"></div>
    </div></div>`);
    const s3 = el(`<div class="check-step"><span class="num">3</span><div>
      <b>Распознавание речи</b>
      <p class="muted small">Нажмите на большой микрофон и скажите: <b lang="en">Hello!</b> Можно нажать один раз или удерживать, пока говорите.</p>
      <div class="mic-slot"></div>
      <div class="fb-slot" aria-live="polite"></div>
    </div></div>`);
    const diag = el(`<p class="muted small diag"></p>`);
    const done = el(`<button class="btn btn-primary btn-lg wide" type="button">${icon("check")}<span>Готово</span></button>`);
    body.append(s1, s2, s3, done, diag);

    const info = s1.querySelector(".voice-info");
    s1.querySelector("[data-hear]").addEventListener("click", async () => {
      speech.unlock();
      await speech.voicesReady();
      const v = speech.currentVoice();
      info.innerHTML = !speech.TTS_OK
        ? `<p class="mic-error">Этот браузер не умеет озвучивать текст. Откройте сайт в Safari или Chrome.</p>`
        : v
          ? `<p class="muted small">Голос: ${esc(v.name)} · ${speech.isBritish(v) ? "британский" : esc(v.lang)}</p>${speech.isBritish(v) ? "" : britishHint()}`
          : britishHint();
      speech.speak("Hello! Welcome to SpeakCore. Let's learn to speak English.");
    });

    // Step 2: the microphone itself — permission and a live level meter.
    const testBtn = s2.querySelector("[data-mic-test]");
    const levelBar = s2.querySelector(".level-meter");
    const levelFill = levelBar.querySelector("i");
    const testResult = s2.querySelector(".mic-test-result");
    testBtn.addEventListener("click", async () => {
      if (meter) return;
      testBtn.disabled = true;
      testBtn.querySelector("span").textContent = "Говорите…";
      testResult.innerHTML = "";
      levelBar.hidden = false;
      meter = speech.testMicrophone({ ms: 5000, onLevel: (v) => levelFill.style.setProperty("--p", `${Math.round(v * 100)}%`) });
      const r = await meter.promise;
      meter = null;
      testBtn.disabled = false;
      testBtn.querySelector("span").textContent = "Проверить ещё раз";
      levelBar.hidden = true;
      if (!r.ok) {
        testResult.innerHTML = `<p class="mic-error">${esc(speech.listenError(r.error))}</p>`;
      } else if (r.peak >= 0 && r.peak < 0.02) {
        testResult.innerHTML = `<div class="fb fb-warn"><div class="fb-head">${icon("lightbulb")}<b>Микрофон включён, но звука почти нет</b></div><p>Говорите громче и ближе к телефону. Проверьте, не закрыт ли микрофон чехлом.</p></div>`;
      } else {
        testResult.innerHTML = `<div class="fb fb-ok"><div class="fb-head">${icon("check")}<b>Микрофон работает и слышит вас!</b></div></div>`;
        store.set("onboarded", true);
      }
      updateDiag();
    });

    // Step 3: speech recognition — the same microphone button as in lessons.
    const fb = s3.querySelector(".fb-slot");
    s3.querySelector(".mic-slot").append(
      micBlock(ctx, {
        prompt: "Нажмите и скажите «Hello!»",
        maxMs: 8000,
        onResult: async (text) => {
          const r = checkWord("hello", text);
          fb.innerHTML = `<div class="fb fb-ok"><div class="fb-head">${icon("check")}<b>Распознавание работает!</b></div>
            <p>Телефон услышал: «${esc(text)}».${r.status === "ok" ? " Отлично!" : " Если не совсем точно — не страшно, для этого и занимаемся."}</p></div>`;
          store.set("onboarded", true);
          speech.speak("Great! I can hear you.");
        },
      }),
    );

    // Short technical summary: handy if something still does not work.
    const updateDiag = async () => {
      const perm = await speech.micPermission();
      const permText = { granted: "разрешён", denied: "запрещён", prompt: "спросит при нажатии" }[perm] || "—";
      diag.textContent = `Распознавание речи: ${speech.STT_OK ? "есть" : "нет"} · Запись звука: ${speech.REC_OK ? "есть" : "нет"} · Микрофон: ${permText} · Язык: ${store.get("recLang", "en-GB")}`;
    };
    updateDiag();

    const finish = () => {
      ctx.aborted = true;
      meter?.stop();
      speech.abortListening();
      store.set("onboarded", true);
      close();
    };
    done.addEventListener("click", finish);
    body.querySelector("[data-x]").addEventListener("click", finish);
  }).then(() => {
    ctx.aborted = true;
    meter?.stop();
    speech.abortListening();
    if (!lesson.active && $(".welcome")) render();
  });
}

async function resetProgress() {
  const ok = await confirmSheet({
    title: "Сбросить весь прогресс?",
    text: "Пройденные уроки, звёзды, серия дней и ваш рассказ будут удалены с этого устройства. Отменить это нельзя.",
    ok: "Сбросить",
    cancel: "Отмена",
    danger: true,
  });
  if (!ok) return;
  progress.resetAll();
  store.remove("onboarded");
  toast("Прогресс сброшен");
  navigate("#/");
}

// ── Lesson runner ────────────────────────────────────────────────────────
// Steps run one after another inside the full-screen lesson layer.
// Browser "back" asks before leaving; progress is saved on the summary step.
const SCORED = new Set(["repeat", "qa", "dialogue", "sound-word", "sound-pair", "sound-sentence", "talk"]);
const lesson = { active: null };

function runSession({ steps, label, doneText, finishLabel = "Готово", bonus = 0, onComplete }) {
  if (lesson.active) return Promise.resolve();
  speech.unlock();
  const layer = $("#lesson");
  const body = $(".lesson-body", layer);
  const foot = $(".lesson-foot", layer);
  const nextBtn = $("[data-next]", layer);
  const bar = $(".lesson-progress", layer);
  const count = $(".lesson-count", layer);
  let abort;
  const aborted = new Promise((resolve) => (abort = resolve));
  let atSummary = false;
  let asking = false;

  const ctx = {
    steps,
    label,
    doneText,
    finishLabel,
    aborted: false,
    translations: store.get("translations", "show") === "show",
    core: { wave: (s) => core.wave(s), think: (ms) => core.think(ms) },
    totals: { score: 0, xp: 0 },
    next(text = "Далее") {
      return new Promise((resolve) => {
        nextBtn.querySelector("span").textContent = text;
        foot.hidden = false;
        nextBtn.onclick = () => {
          nextBtn.onclick = null;
          speech.unlock();
          foot.hidden = true;
          resolve();
        };
      });
    },
  };

  const state = {
    fromHistory: false,
    async requestClose(fromHistory = false) {
      if (asking) return;
      if (!atSummary) {
        asking = true;
        const ok = await confirmSheet({
          title: "Выйти из урока?",
          text: "Результат этого урока не сохранится.",
          ok: "Выйти",
          cancel: "Остаться",
          danger: true,
        });
        asking = false;
        if (!ok) {
          if (fromHistory) history.pushState({ lesson: true }, "", "#/lesson");
          return;
        }
      }
      state.fromHistory = fromHistory;
      ctx.aborted = true;
      abort();
    },
  };

  lesson.active = state;
  history.pushState({ lesson: true }, "", "#/lesson");
  html.dataset.mode = "lesson";
  layer.hidden = false;
  core.set($(".lesson-orb", layer), 0.92);
  $("[data-close]", layer).onclick = () => state.requestClose(false);

  const total = steps.filter((s) => s.kind !== "intro" && s.kind !== "summary").length;
  return (async () => {
    const scores = [];
    let xp = 0;
    let n = 0;
    for (const step of steps) {
      if (step.kind === "summary") {
        const score = scores.length ? scores.reduce((a, b) => a + b, 0) / scores.length : 0;
        ctx.totals = { score, xp: xp + bonus };
        try {
          onComplete?.(ctx.totals);
        } catch (err) {
          console.error(err);
        }
        atSummary = true;
        updateStreak();
      } else if (step.kind !== "intro") {
        n++;
      }
      const pct = atSummary ? 100 : Math.round((Math.max(0, n - 1) / Math.max(1, total)) * 100);
      bar.querySelector("i").style.width = `${pct}%`;
      bar.setAttribute("aria-valuenow", String(pct));
      count.textContent = atSummary || step.kind === "intro" ? "" : `${n}/${total}`;
      foot.hidden = true;
      body.replaceChildren();
      body.scrollTop = 0;
      const fn = EXERCISES[step.kind];
      if (!fn) continue;
      let res;
      try {
        res = await Promise.race([fn(step, body, ctx), aborted]);
      } catch (err) {
        console.error(err);
        res = { score: 0, xp: 0 };
      }
      speech.stopSpeaking();
      speech.abortListening();
      if (ctx.aborted) break;
      if (res && !res.skip) {
        xp += res.xp || 0;
        if (SCORED.has(step.kind)) scores.push(res.score || 0);
      }
    }
    ctx.aborted = true;
    speech.stopSpeaking();
    speech.abortListening();
    lesson.active = null;
    layer.hidden = true;
    delete html.dataset.mode;
    body.replaceChildren();
    if (!state.fromHistory && location.hash === "#/lesson") history.back();
    else render();
  })();
}

// ── Start ────────────────────────────────────────────────────────────────
window.addEventListener("hashchange", () => {
  if (lesson.active) {
    if (currentPath() !== "lesson") lesson.active.requestClose(true);
    return;
  }
  render();
});

document.addEventListener("click", (e) => {
  const t = e.target.closest("[data-settings], [data-check], [data-run], [data-reset], [data-story]");
  if (!t || t.closest("#lesson") || t.closest("dialog")) return;
  speech.unlock();
  if (t.hasAttribute("data-settings")) openSettings();
  else if (t.hasAttribute("data-check")) micCheck();
  else if (t.hasAttribute("data-run")) runPractice(t.dataset.run, t.dataset.arg);
  else if (t.hasAttribute("data-reset")) resetProgress();
  else if (t.hasAttribute("data-story")) speech.speakAll(progress.myStory(), 300);
});

// Closing the sheet by tapping the dimmed area around it.
const sheet = $("#sheet");
sheet.addEventListener("click", (e) => {
  if (e.target === sheet) sheet.close();
});

// iOS only lets a page speak after the first tap.
// (unlock() does nothing once done, or while the microphone is open.)
["touchend", "click"].forEach((type) => document.addEventListener(type, () => speech.unlock(), { capture: true, passive: true }));

// Leaving the app (another tab, locking the phone) closes the microphone.
document.addEventListener("visibilitychange", () => {
  if (document.hidden) speech.abortListening();
});

if (currentPath() === "lesson") history.replaceState(null, "", "#/");
render();
speech.voicesReady();
initCore();
