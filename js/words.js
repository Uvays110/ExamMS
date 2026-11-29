// Word trainer: see the word in Russian and Uzbek, type it in English.
// Word list: [English, Russian, Uzbek, hint, picture]
// Interface strings (Russian).
const STR = {
  "words.next": "Далее",
  "words.finish": "Завершить",
  "words.praise": "Отлично!|Супер!|Да!|Верно!|Так держать!|Правильно!",
  "words.notQuite": "Не совсем",
  "words.skipped": "Пропущено",
  "words.modal.left": "Слов впереди: {n}. Они будут засчитаны как пустые.",
  "words.modal.none": "Все слова пройдены.",
  "words.resultFor": "Результат: ",
  "words.result": "Твой результат",
  "words.timeLabel": "время",
  "words.timeUp": "время вышло",
  "words.bestStreak": "лучшая серия",
  "words.noAnswer": "нет ответа",
  "words.noMistakes": "Ошибок нет, отличный результат!",
};
const t = (key, vars = {}) => (STR[key] || key).replace(/\{(\w+)\}/g, (_, k) => String(vars[k] ?? ""));

const DATA = [
 ["a bottle of","бутылка ...","(bir) shisha","","🍾"],
 ["ability","способность","qobiliyat","","💪"],
 ["advert","объявление","e’lon","","📣"],
 ["Algeria","Алжир","Jazoyir","","🇩🇿"],
 ["animal","животное","hayvon","","🐾"],
 ["badly","плохо","yomon","наречие","👎"],
 ["behaviour","поведение","hulq - atvor","","😇"],
 ["bird","птица","qush","","🐦"],
 ["bored","скучно","zerikkan","мне скучно","🥱"],
 ["boring","скучный","zerikarli","","😑"],
 ["box","ящик, коробка","quti, korobka","","📦"],
 ["computer skills","компьютерные навыки","kompyuter ko’nikmalari","","💻"],
 ["contact","связаться","aloqa qilmoq, bog ’lanmoq","глагол","📞"],
 ["cook","готовить","pishirmoq","","🍳"],
 ["cost","стоить","narxlanmoq, ... narx turmoq","","🏷️"],
 ["dance","танцевать","raqsga tushmoq","","💃"],
 ["dolphin","дельфин","delfin","","🐬"],
 ["each other","друг друга","bir-birini/-ga/-dan","","🫂"],
 ["electric piano","электрическое пианино","elektrik pianino","","🎹"],
 ["enthusiastic","восторженный; полный энтузиазма","shijoatli","","🤩"],
 ["fast","быстрый","tez","прилагательное","🏎️"],
 ["fast","быстро","tezda","наречие","⚡"],
 ["fly","летать","uchmoq","","✈️"],
 ["foreign language","иностранный язык","xorijiy til","","🌍"],
 ["go on Facebook","заходить в фейсбук","feysbukga kirmoq","","📱"],
 ["go out with friends","ходить на прогулку с друзьями","do’stlari bilan sayrga chiqmoq","","👯"],
 ["go to the cinema","ходить в кино","kinoga bormoq","","🍿"],
 ["go to the theatre","ходить в театр","teatrga bormoq","","🎭"],
 ["goldfish","золотая рыбка","oltin baliq","","🐠"],
 ["gorilla","горилла","gorilla","","🦍"],
 ["guide","путеводитель, гид","yo’lboshlovchi, gid","","🗺️"],
 ["hate","ненавидеть","yomon ko’rmoq","","😡"],
 ["hobby","увлечение","qiziqqan mashg’uloti","","🎸"],
 ["interest","интерес","qiziqish","существительное","🧐"],
 ["interested in","интересоваться в","qiziqqan","два слова","🤔"],
 ["know","знать","bilmoq","","🧠"],
 ["Lebanon","Ливан","Livan","","🇱🇧"],
 ["listen to music","слушать музыку","musiqa tinglamoq","","🎧"],
 ["lost","заблудился, потерянный","adashgan, yo’qolib qolgan","","😵‍💫"],
 ["make things","делать вещи","narsalar tayyorlamoq","","🛠️"],
 ["nobody","никто","hech kim","","🫥"],
 ["paintbrush","кисть","mo’yqalam","для рисования","🖌️"],
 ["parrot","попугай","to’ti","","🦜"],
 ["picture","картина","surat","","🖼️"],
 ["play sport","играть спортивные игры","sport o’yinlarini o’ynamoq","","⚽"],
 ["play video games","играть видео игры","video o’yinlari o’ynamoq","","🎮"],
 ["post","пост","post, xabar, e’lon","в блоге","📝"],
 ["record","записывать","yozib olmoq","глагол","🎙️"],
 ["remember","запоминать","eslamoq","","💭"],
 ["research","исследование","tadqiqod","","🔬"],
 ["ride","ездить верхом","minmoq","","🏇"],
 ["run","бегать","yugurmoq","","🏃"],
 ["seat","место, сиденье","o’rindiq, joy","","💺"],
 ["shop online","покупать что-нибудь онлайн","onlayn xarid qilmoq","","🛒"],
 ["sign","знак, символ","belgi","","🪧"],
 ["sing","петь","kuylamoq","","🎤"],
 ["skill","навыки","ko’nikma, mahorat","","🎯"],
 ["slowly","медленно","sekin-asta","","🐢"],
 ["social media","социальная медиа","ijtimoiy tarmoq","","🤳"],
 ["Spanish","испанский","ispancha","","🇪🇸"],
 ["swim","плавать","suzmoq","","🌊"],
 ["swimmer","пловец","suzuvchi","","🏊"],
 ["take photos","фотографировать","suratga olmoq","","📸"],
 ["thirsty","жаждующий","chanqagan","","🥤"],
 ["tourist","турист","sayyoh","","🧳"],
 ["translator","переводчик","tarjimon","","🗣️"],
 ["type","печатать","harf termoq","глагол","⌨️"],
 ["typist","машинист","mashinist","","👩‍💻"],
 ["Uruguay","Уругвай","Urugvay","","🇺🇾"],
 ["video","видео","video","","📹"],
 ["volunteer","волонтёр","ko’ngilli","","🤝"],
 ["watch sport","смотреть спортивные передачи","sport o’yinlari tomosha qilmoq","","📺"],
 ["well","хорошо","yaxshi","наречие","👍"],
 ["work in the garden","работать в саду","bog’da ishlamoq","","🌱"],
 ["write","писать","yozmoq","","✍️"]
];


const W = DATA.map((p) => ({ en: p[0], ru: p[1], uz: p[2], h: p[3], e: p[4], a: "", st: "" }));
const T = 22 * 60; // 22 minutes
const $ = (id) => document.getElementById(id);
let S = {};

function fmt(s) {
  s = Math.max(0, s);
  return `${Math.floor(s / 60)}:${`0${s % 60}`.slice(-2)}`;
}

/* ---------- pictures: animated Noto emoji, otherwise the plain emoji ---------- */
function isFlag(e) {
  const c = e.codePointAt(0);
  return c >= 0x1f1e6 && c <= 0x1f1ff;
}
function animUrl(e) {
  const cps = [];
  for (const ch of e) {
    const c = ch.codePointAt(0);
    if (c !== 0xfe0f) cps.push(c.toString(16));
  }
  return `https://fonts.gstatic.com/s/e/notoemoji/latest/${cps.join("_")}/512.webp`;
}
const imgCache = {}; // url -> true (loaded) / false (failed)
function preload(e) {
  if (!e || isFlag(e)) return;
  const u = animUrl(e);
  if (u in imgCache) return;
  imgCache[u] = null;
  const im = new Image();
  im.onload = () => (imgCache[u] = true);
  im.onerror = () => (imgCache[u] = false);
  im.src = u;
}
function renderPic(el, e, alt) {
  el.className = `pic${isFlag(e) ? " flag" : ""}`;
  el.innerHTML = "";
  const s = document.createElement("span");
  s.className = "emo";
  s.textContent = e;
  s.setAttribute("role", "img");
  s.setAttribute("aria-label", alt);
  el.appendChild(s);
  if (isFlag(e)) return;
  const u = animUrl(e);
  if (imgCache[u] === false) return;
  const im = new Image();
  im.alt = alt;
  im.decoding = "async";
  im.onload = () => {
    imgCache[u] = true;
    if (el.contains(s)) el.replaceChild(im, s);
  };
  im.onerror = () => (imgCache[u] = false);
  im.src = u;
}

/* ---------- helpers ---------- */
function show(id) {
  ["start", "quiz", "res"].forEach((x) => $(x).classList.toggle("hidden", x !== id));
  window.scrollTo(0, 0);
}
function esc(s) {
  return String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);
}
/* Haptic feedback on a wrong answer.
   Android: Vibration API. iPhone (Safari iOS 18+) has no vibrate(), so we toggle
   a hidden native switch — iOS answers with a light haptic tick. */
const canVibrate = typeof navigator.vibrate === "function";
function tapIOS() {
  try {
    const l = document.createElement("label");
    const i = document.createElement("input");
    i.type = "checkbox";
    i.setAttribute("switch", "");
    l.appendChild(i);
    l.style.display = "none";
    l.setAttribute("aria-hidden", "true");
    document.body.appendChild(l);
    l.click();
    document.body.removeChild(l);
  } catch {
    /* ignore */
  }
}
function buzz() {
  try {
    if (canVibrate && navigator.vibrate([220, 90, 220])) return;
  } catch {
    /* ignore */
  }
  tapIOS();
  setTimeout(tapIOS, 120);
  setTimeout(tapIOS, 240);
}
function shuffle(a) {
  a = a.slice();
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}
function norm(s) {
  return s.trim().replace(/\s+/g, " ").replace(/[’‘`´]/g, "'").toLowerCase();
}

/* ---------- test ---------- */
function begin() {
  clearInterval(S.id);
  W.forEach((w) => {
    w.a = "";
    w.st = "";
  });
  S = { i: 0, left: T, done: false, busy: false, streak: 0, best: 0, name: ($("nm").value || "").trim(), ws: shuffle(W) };
  show("quiz");
  draw();
  tick();
  S.id = setInterval(() => {
    S.left--;
    tick();
    if (S.left <= 0) finish(true);
  }, 1000);
}
function tick() {
  $("tmv").textContent = fmt(S.left);
  $("tm").classList.toggle("low", S.left <= 120);
}
function setStreak() {
  $("stkN").textContent = S.streak;
  const el = $("stk");
  el.classList.toggle("on", S.streak >= 2);
  if (S.streak >= 2) {
    el.classList.remove("pop");
    void el.offsetWidth;
    el.classList.add("pop");
  }
}
function draw() {
  const w = S.ws[S.i];
  const n = S.ws.length;
  const qc = $("qc");
  $("cnt").textContent = `${S.i + 1} / ${n}`;
  renderPic($("pic"), w.e, w.ru);
  $("ru").textContent = w.ru;
  $("uz").textContent = w.uz;
  $("hn").textContent = w.h;
  $("ans").value = "";
  $("ans").className = "";
  $("fb").textContent = "";
  $("fb").className = "fb";
  qc.classList.remove("in", "fx-good", "fx-bad");
  void qc.offsetWidth;
  qc.classList.add("in");
  $("pb").style.width = `${(S.i / n) * 100}%`;
  $("nextLabel").textContent = S.i === n - 1 ? t("words.finish") : t("words.next");
  preload((S.ws[S.i + 1] || {}).e);
  preload((S.ws[S.i + 2] || {}).e);
  $("ans").focus();
}
function submit() {
  if (S.busy || S.done) return;
  const w = S.ws[S.i];
  const a = $("ans").value.trim().replace(/\s+/g, " ");
  w.a = a;
  const ok = !!a && norm(a) === norm(w.en);
  w.st = !a ? "un" : ok ? "ok" : "no";
  S.busy = true;
  const qc = $("qc");
  const fb = $("fb");
  if (ok) {
    S.streak++;
    S.best = Math.max(S.best, S.streak);
    setStreak();
    $("ans").className = "good";
    qc.classList.add("fx-good");
    const praise = t("words.praise").split("|");
    fb.className = "fb good";
    fb.textContent = praise[Math.floor(Math.random() * praise.length)] + (S.streak >= 3 ? ` ×${S.streak}` : "");
    burst(true);
  } else {
    S.streak = 0;
    setStreak();
    $("ans").className = "";
    void $("ans").offsetWidth;
    $("ans").className = "bad";
    qc.classList.add("fx-bad");
    fb.className = "fb bad";
    fb.textContent = a ? t("words.notQuite") : t("words.skipped");
    buzz();
    burst(false);
  }
  setTimeout(
    () => {
      if (S.done) return;
      S.busy = false;
      if (S.i >= S.ws.length - 1) finish(false);
      else {
        S.i++;
        draw();
      }
    },
    ok ? 450 : 800,
  );
}
function ask() {
  const u = S.ws.filter((w) => !w.st).length;
  $("mt").textContent = u ? t("words.modal.left", { n: u }) : t("words.modal.none");
  $("md").classList.remove("hidden");
  $("mc").focus();
}
function finish(auto) {
  if (S.done) return;
  S.done = true;
  clearInterval(S.id);
  $("md").classList.add("hidden");
  let c = 0;
  let w = 0;
  let u = 0;
  const n = S.ws.length;
  S.ws.forEach((x) => {
    if (!x.st) x.st = "un";
    if (x.st === "ok") c++;
    else if (x.st === "no") w++;
    else u++;
  });
  const pct = Math.round((c / n) * 100);
  S.result = { c, w, u, n, pct, auto };
  renderResultText();
  $("sc").textContent = `${c}/${n}`;
  $("rEmo").textContent = pct >= 90 ? "🏆" : pct >= 75 ? "🤩" : pct >= 50 ? "🙂" : pct >= 25 ? "😅" : "💪";
  $("kc").textContent = c;
  $("kw").textContent = w;
  $("ku").textContent = u;
  setF(w + u ? "no" : "all");
  show("res");
  const ring = $("ring");
  ring.style.setProperty("--p", 0);
  let t0 = null;
  (function anim(tm) {
    if (!t0) t0 = tm;
    const k = Math.min(1, (tm - t0) / 900);
    ring.style.setProperty("--p", pct * (1 - Math.pow(1 - k, 3)));
    if (k < 1) requestAnimationFrame(anim);
  })(performance.now());
  if (pct >= 50) setTimeout(() => {
    for (let i = 0; i < 3; i++) setTimeout(() => confetti(innerWidth * (0.2 + Math.random() * 0.6), innerHeight * 0.3, 90), i * 250);
  }, 300);
}
function renderResultText() {
  if (!S.result) return;
  const { pct, auto } = S.result;
  $("rt").textContent = S.name ? t("words.resultFor") + S.name : t("words.result");
  $("rl").textContent = `${pct}% · ${t("words.timeLabel")}: ${fmt(T - Math.max(0, S.left))}${auto ? ` · ${t("words.timeUp")}` : ""}${S.best >= 3 ? ` · ${t("words.bestStreak")}: ${S.best}` : ""}`;
}
function setF(f) {
  [...$("fl").children].forEach((b) => b.setAttribute("aria-pressed", String(b.dataset.f === f)));
  S.filter = f;
  let h = "";
  S.ws.forEach((x, i) => {
    if (f === "no" && x.st === "ok") return;
    h +=
      `<div class="rv ${x.st === "ok" ? "ok" : "no"}"><span class="emo" aria-hidden="true">${esc(x.e)}</span><div class="w1"><b>${i + 1}. ${esc(x.ru)}</b><small>${esc(x.uz)}${x.h ? ` · ${esc(x.h)}` : ""}</small></div><div class="w2">` +
      (x.st === "ok"
        ? `<span class="g">${esc(x.en)}</span>`
        : `${x.a ? `<span class="r">${esc(x.a)}</span><br>` : `<span class="mu">${esc(t("words.noAnswer"))}</span><br>`}<span class="g">${esc(x.en)}</span>`) +
      `</div></div>`;
  });
  $("rv").innerHTML = h || `<p class="mu empty-review">${esc(t("words.noMistakes"))}</p>`;
}

/* ---------- confetti ---------- */
const cv = $("fx");
const cx = cv.getContext("2d");
const parts = [];
let running = false;
const reduce = matchMedia("(prefers-reduced-motion: reduce)").matches;
function fit() {
  const d = Math.min(devicePixelRatio || 1, 2);
  cv.width = innerWidth * d;
  cv.height = innerHeight * d;
  cx.setTransform(d, 0, 0, d, 0, 0);
}
addEventListener("resize", fit);
fit();
function confetti(x, y, n, cols) {
  if (reduce) return;
  cols = cols || ["#00D9FF", "#6EE9FF", "#2F7BFF", "#3DF5B0", "#EAF6FF", "#8A7DFF"];
  for (let i = 0; i < n; i++) {
    const a = Math.random() * Math.PI * 2;
    const s = 3 + Math.random() * 7;
    parts.push({ x, y, vx: Math.cos(a) * s, vy: Math.sin(a) * s - 5, r: Math.random() * 6.28, vr: (Math.random() - 0.5) * 0.4, w: 5 + Math.random() * 6, h: 3 + Math.random() * 5, c: cols[i % cols.length], life: 70 + Math.random() * 30 });
  }
  if (!running) {
    running = true;
    requestAnimationFrame(loop);
  }
}
function loop() {
  cx.clearRect(0, 0, innerWidth, innerHeight);
  for (let i = parts.length - 1; i >= 0; i--) {
    const p = parts[i];
    p.vy += 0.25;
    p.vx *= 0.98;
    p.x += p.vx;
    p.y += p.vy;
    p.r += p.vr;
    p.life--;
    if (p.life <= 0 || p.y > innerHeight + 20) {
      parts.splice(i, 1);
      continue;
    }
    cx.save();
    cx.globalAlpha = Math.min(1, p.life / 30);
    cx.translate(p.x, p.y);
    cx.rotate(p.r);
    cx.fillStyle = p.c;
    cx.fillRect(-p.w / 2, -p.h / 2, p.w, p.h);
    cx.restore();
  }
  if (parts.length) requestAnimationFrame(loop);
  else {
    running = false;
    cx.clearRect(0, 0, innerWidth, innerHeight);
  }
}
function burst(ok) {
  const r = $("pic").getBoundingClientRect();
  const x = r.left + r.width / 2;
  const y = r.top + r.height / 2;
  if (ok) confetti(x, y, S.streak >= 5 ? 70 : 40);
  else confetti(x, y, 14, ["#FF5C7A"]);
}

/* ---------- events ---------- */
$("cWords").textContent = W.length;
$("cTime").textContent = fmt(T);
$("go").onclick = begin;
$("nm").addEventListener("keydown", (e) => {
  if (e.key === "Enter") begin();
});
$("again").onclick = () => show("start");
$("next").onclick = submit;
$("next").addEventListener("mousedown", (e) => e.preventDefault());
$("ans").addEventListener("keydown", (e) => {
  if (e.key === "Enter") {
    e.preventDefault();
    submit();
  }
});
$("fin").onclick = ask;
$("mc").onclick = () => {
  $("md").classList.add("hidden");
  $("ans").focus();
};
$("mo").onclick = () => finish(false);
$("fl").onclick = (e) => {
  const b = e.target.closest("[data-f]");
  if (b) setF(b.dataset.f);
};
document.addEventListener("keydown", (e) => {
  if (e.key === "Escape" && !$("md").classList.contains("hidden")) $("mc").onclick();
});
