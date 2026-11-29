// Answer checking without AI. Pure functions (no DOM) — unit-tested in Node.
//
//   normalize(text)            → comparable lowercase text ("I'm 20!" → "i am twenty")
//   compareSentence(target, s) → word-by-word match for Listen & Repeat / dialogues
//   checkAnswer(question, s)   → full / short / none + friendly fixes for typical mistakes
//   checkStory(task, s)        → checklist for "Build Your Speaking"
//   checkWord(target, s)       → single-word pronunciation check

// ── Numbers ──────────────────────────────────────────────────────────────
const UNITS = ["zero", "one", "two", "three", "four", "five", "six", "seven", "eight", "nine", "ten", "eleven", "twelve", "thirteen", "fourteen", "fifteen", "sixteen", "seventeen", "eighteen", "nineteen"];
const TENS = ["", "", "twenty", "thirty", "forty", "fifty", "sixty", "seventy", "eighty", "ninety"];

export function numberToWords(n) {
  if (!Number.isFinite(n) || n < 0) return String(n);
  if (n < 20) return UNITS[n];
  if (n < 100) return TENS[Math.floor(n / 10)] + (n % 10 ? ` ${UNITS[n % 10]}` : "");
  if (n < 1000) return `${UNITS[Math.floor(n / 100)]} hundred${n % 100 ? ` ${numberToWords(n % 100)}` : ""}`;
  return String(n);
}

const TEENS_FIRST = [...UNITS.slice(10).reverse(), ...UNITS.slice(0, 10)];
export const NUM = `(?:(?:twenty|thirty|forty|fifty|sixty|seventy|eighty|ninety)(?: (?:one|two|three|four|five|six|seven|eight|nine))?|(?:a |one )?hundred|${TEENS_FIRST.join("|")})`;
const MONTH = "(?:january|february|march|april|may|june|july|august|september|october|november|december)";

// ── Normalization ────────────────────────────────────────────────────────
const CONTRACTIONS = [
  [/\bi'm\b/g, "i am"],
  [/\byou're\b/g, "you are"],
  [/\bwe're\b/g, "we are"],
  [/\bthey're\b/g, "they are"],
  [/\bhe's\b/g, "he is"],
  [/\bshe's\b/g, "she is"],
  [/\bit's\b/g, "it is"],
  [/\bthat's\b/g, "that is"],
  [/\bwhat's\b/g, "what is"],
  [/\bwhere's\b/g, "where is"],
  [/\bthere's\b/g, "there is"],
  [/\bhere's\b/g, "here is"],
  [/\bhow's\b/g, "how is"],
  [/\bwho's\b/g, "who is"],
  [/\blet's\b/g, "let us"],
  [/\bcan't\b/g, "cannot"],
  [/\bcan not\b/g, "cannot"],
  [/\bwon't\b/g, "will not"],
  [/\bdon't\b/g, "do not"],
  [/\bdoesn't\b/g, "does not"],
  [/\bdidn't\b/g, "did not"],
  [/\bisn't\b/g, "is not"],
  [/\baren't\b/g, "are not"],
  [/\bwasn't\b/g, "was not"],
  [/\bhaven't\b/g, "have not"],
  [/\bi've\b/g, "i have"],
  [/\bwe've\b/g, "we have"],
  [/\byou've\b/g, "you have"],
  [/\bi'll\b/g, "i will"],
  [/\byou'll\b/g, "you will"],
  [/\bi'd\b/g, "i would"],
];
// One spelling for UK/US variants, so en-GB and en-US recognition both work.
const SPELLING = [
  [/\bcolor\b/g, "colour"],
  [/\bfavorite\b/g, "favourite"],
  [/\bcenter\b/g, "centre"],
  [/\btheater\b/g, "theatre"],
  [/\bgray\b/g, "grey"],
  [/\bmom\b/g, "mum"],
  [/\bokay\b/g, "ok"],
  [/\bcannot\b/g, "cannot"],
];
const ORDINALS = { "1st": "first", "2nd": "second", "3rd": "third", "4th": "fourth", "5th": "fifth" };

export function normalize(text) {
  let s = String(text || "").toLowerCase();
  s = s.replace(/[’‘`´]/g, "'");
  s = s.replace(/£\s?(\d+)/g, "$1 pounds").replace(/\$\s?(\d+)/g, "$1 dollars").replace(/€\s?(\d+)/g, "$1 euros");
  s = s.replace(/\b(\d{1,2}):(\d{2})\b/g, (_, h, m) => (m === "00" ? `${h} o'clock` : `${h} ${Number(m)}`));
  s = s.replace(/\b(\d+)(st|nd|rd|th)\b/g, (m) => ORDINALS[m] || m.replace(/\D/g, ""));
  for (const [re, rep] of CONTRACTIONS) s = s.replace(re, rep);
  s = s.replace(/\d+/g, (d) => numberToWords(Number(d)));
  s = s.replace(/o'clock/g, "oclock").replace(/o clock/g, "oclock");
  s = s.replace(/'s\b/g, "s");
  s = s.replace(/[-–—]/g, " ");
  s = s.replace(/[^a-z\s]/g, " ");
  for (const [re, rep] of SPELLING) s = s.replace(re, rep);
  return s.replace(/\s+/g, " ").trim();
}

// ── Fuzzy word comparison ────────────────────────────────────────────────
const HOMOPHONES = {
  too: "to",
  two: "to",
  four: "for",
  their: "there",
  write: "right",
  high: "hi",
  hey: "hi",
  know: "no",
  sea: "see",
  sun: "son",
  ate: "eight",
  eye: "i",
  buy: "by",
  bye: "by",
  meat: "meet",
  hear: "here",
  won: "one",
  wear: "where",
  knew: "new",
  hour: "our",
  weak: "week",
  wood: "would",
  flour: "flower",
  pear: "pair",
  tee: "tea",
  mister: "mr",
};
const canon = (w) => HOMOPHONES[w] || w;

export function levenshtein(a, b) {
  if (a === b) return 0;
  const m = a.length;
  const n = b.length;
  if (!m) return n;
  if (!n) return m;
  let prev = Array.from({ length: n + 1 }, (_, j) => j);
  for (let i = 1; i <= m; i++) {
    const cur = [i];
    for (let j = 1; j <= n; j++) {
      cur[j] = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
    }
    prev = cur;
  }
  return prev[n];
}

// 1 = same word, 0.75 = close enough (accent / recognition slip), 0 = different
export function wordScore(target, said) {
  if (target === said || canon(target) === canon(said)) return 1;
  if (target + "s" === said || said + "s" === target) return 0.75;
  const len = Math.max(target.length, said.length);
  const d = levenshtein(target, said);
  if ((len >= 4 && d <= 1) || (len >= 7 && d <= 2)) return 0.75;
  return 0;
}

// ── Sentence comparison (Listen & Repeat, dialogues) ─────────────────────
// Placeholders such as {name} or {number} in the target match 1–3 spoken words.
const PLACEHOLDER = /^\{(\w+)\}([.,!?]*)$/;

function tokenizeTarget(target) {
  const display = String(target).split(/\s+/).filter(Boolean);
  const flat = [];
  display.forEach((word, di) => {
    const ph = PLACEHOLDER.exec(word);
    if (ph) {
      flat.push({ wild: ph[1], di });
      return;
    }
    for (const t of normalize(word).split(" ").filter(Boolean)) flat.push({ t, di });
  });
  return { display, flat };
}

export function compareSentence(target, said) {
  const { display, flat } = tokenizeTarget(target);
  const S = normalize(said).split(" ").filter(Boolean);
  const T = flat;
  const n = T.length;
  const m = S.length;
  // dp[i][j]: best score aligning T[0..i) with S[0..j)
  const dp = Array.from({ length: n + 1 }, () => new Array(m + 1).fill(-1));
  const back = Array.from({ length: n + 1 }, () => new Array(m + 1).fill(null));
  dp[0][0] = 0;
  for (let i = 0; i <= n; i++) {
    for (let j = 0; j <= m; j++) {
      const cur = dp[i][j];
      if (cur < 0) continue;
      const relax = (ii, jj, val, step) => {
        if (ii <= n && jj <= m && val > dp[ii][jj]) {
          dp[ii][jj] = val;
          back[ii][jj] = step;
        }
      };
      if (i < n) relax(i + 1, j, cur, { type: "miss", i, j });
      if (j < m) relax(i, j + 1, cur - 0.01, { type: "extra", i, j });
      if (i < n && j < m) {
        if (T[i].wild) {
          for (let k = 1; k <= 3 && j + k <= m; k++) relax(i + 1, j + k, cur + 1 - (k - 1) * 0.001, { type: "wild", i, j, k });
        } else {
          const w = wordScore(T[i].t, S[j]);
          if (w > 0) relax(i + 1, j + 1, cur + w, { type: w === 1 ? "ok" : "close", i, j });
        }
      }
    }
  }
  const status = new Array(n).fill("miss");
  const captures = {};
  let i = n;
  let j = m;
  while (i > 0 || j > 0) {
    const step = back[i][j];
    if (!step) break;
    if (step.type === "ok" || step.type === "close") status[step.i] = step.type;
    if (step.type === "wild") {
      status[step.i] = "ok";
      captures[T[step.i].wild] = S.slice(step.j, step.j + step.k).join(" ");
    }
    i = step.i;
    j = step.j;
  }
  const words = display.map((w, di) => {
    const parts = T.map((t, k) => (t.di === di ? status[k] : null)).filter(Boolean);
    let st = "ok";
    if (parts.every((p) => p === "miss")) st = "miss";
    else if (parts.some((p) => p !== "ok")) st = "close";
    const ph = PLACEHOLDER.exec(w);
    const shown = ph ? (captures[ph[1]] ? titleCase(captures[ph[1]]) + ph[2] : "___" + ph[2]) : w;
    return { word: shown, status: st };
  });
  const got = status.reduce((sum, st) => sum + (st === "ok" ? 1 : st === "close" ? 0.75 : 0), 0);
  const score = n ? Math.max(0, Math.min(1, got / n)) : 0;
  return { score, words, captures, heard: S.join(" ") };
}

export function stars(score) {
  if (score >= 0.9) return 3;
  if (score >= 0.7) return 2;
  if (score >= 0.45) return 1;
  return 0;
}

export function titleCase(s) {
  return String(s || "")
    .split(" ")
    .filter(Boolean)
    .map((w) => w[0].toUpperCase() + w.slice(1))
    .join(" ");
}

// ── Typical mistakes of Russian/Uzbek speakers (rule-based hints) ────────
const THIRD = { have: "has", go: "goes", do: "does", study: "studies", watch: "watches", fly: "flies", wash: "washes" };
const third = (v) => THIRD[v] || `${v}s`;
const ING = { play: "playing", read: "reading", swim: "swimming", cook: "cooking", dance: "dancing", draw: "drawing", watch: "watching", listen: "listening", go: "going", walk: "walking", run: "running", sing: "singing", travel: "travelling", ride: "riding", write: "writing", shop: "shopping" };
const VERB = "(?:like|love|live|work|study|go|play|want|have|get|watch|read|eat|drink|speak|know|think|need|cook|come|do|sleep|walk|swim|dance|listen)";
const JOBS = "(?:student|teacher|doctor|engineer|driver|nurse|programmer|manager|cook|worker|pupil|designer|lawyer|builder|dentist|farmer|policeman|seller|accountant|artist|singer|waiter|pilot|businessman|housewife|secretary|vet|chef|cashier|tailor|journalist|scientist|economist|developer)";
const article = (w) => (/^[aeiou]/.test(w) ? "an" : "a");

export const MISTAKES = [
  {
    id: "have-years",
    re: new RegExp(`\\bi have (${NUM}) years?(?: old)?\\b`),
    hint: "Возраст говорят через am, а не have.",
    fix: (m) => `I'm ${m[1]} years old.`,
  },
  {
    id: "am-verb",
    re: new RegExp(`\\bi am (${VERB})\\b`),
    hint: "Здесь не нужно am: «I like», а не «I am like».",
    fix: (m, s) => sentenceCase(s.replace(/\bi am (\w+)/, "i $1")),
  },
  {
    id: "third-person",
    re: new RegExp(`\\b(he|she|it|my (?:mother|mum|father|dad|brother|sister|friend|wife|husband|son|daughter)) (${VERB})\\b`),
    hint: "После he / she / it к глаголу добавляем -s: she likes, he works, she has.",
    fix: (m, s) => sentenceCase(s.replace(m[0], `${m[1]} ${third(m[2])}`)),
  },
  {
    id: "name-is",
    re: /\bmy name (?!is\b|s\b)([a-z]+)/,
    hint: "Не забудьте is: «My name is …».",
    fix: (m) => `My name is ${titleCase(m[1])}.`,
  },
  {
    id: "i-from",
    re: /\bi from\b/,
    hint: "Нужен глагол am: «I am from …».",
    fix: (m, s) => sentenceCase(s.replace(/\bi from\b/, "i am from")),
  },
  {
    id: "job-article",
    re: new RegExp(`\\b(i am|he is|she is|my (?:mother|mum|father|dad|brother|sister) is) (${JOBS})\\b`),
    hint: "Перед профессией нужен a / an: «I am a student».",
    fix: (m, s) => sentenceCase(s.replace(m[0], `${m[1]} ${article(m[2])} ${m[2]}`)),
  },
  {
    id: "have-article",
    re: /\bi have (brother|sister|dog|cat|car|son|daughter|friend|bike)\b/,
    hint: "Перед одним предметом или человеком нужен a: «I have a brother».",
    fix: (m, s) => sentenceCase(s.replace(m[0], `i have a ${m[1]}`)),
  },
  {
    id: "plural",
    re: /\b(two|three|four|five|six|seven|eight|nine|ten) (brother|sister|book|friend|child|cat|dog|bag|apple)\b/,
    hint: "Если больше одного — добавляем -s: two brothers, three books.",
    fix: (m, s) => sentenceCase(s.replace(m[0], `${m[1]} ${m[2] === "child" ? "children" : `${m[2]}s`}`)),
  },
  {
    id: "very-like",
    re: /\bi very (like|love|want)\b/,
    hint: "Говорят «I really like» или «I like it very much».",
    fix: (m, s) => sentenceCase(s.replace(m[0], `i really ${m[1]}`)),
  },
  {
    id: "like-very-much-order",
    re: /\bi (like|love) very much ([a-z]+(?: [a-z]+)?)$/,
    hint: "Very much ставим в конец: «I like pizza very much».",
    fix: (m) => `I ${m[1]} ${m[2]} very much.`,
  },
  {
    id: "like-ing",
    re: /\bi (?:like|love) (play|read|swim|cook|dance|draw|watch|listen|walk|run|sing|travel|ride|write)\b/,
    hint: "После like — глагол с -ing: «I like playing», «I like reading».",
    fix: (m, s) => sentenceCase(s.replace(m[0], m[0].replace(m[1], ING[m[1]] || `${m[1]}ing`))),
  },
  {
    id: "hobby-ing",
    re: /\bmy hobby is (play|read|swim|cook|dance|draw|watch|listen|walk|run|sing|travel|ride|write)\b/,
    hint: "Хобби называют словом с -ing: «My hobby is reading».",
    fix: (m, s) => sentenceCase(s.replace(m[0], `my hobby is ${ING[m[1]] || `${m[1]}ing`}`)),
  },
  {
    id: "go-to-home",
    re: /\b(go|come|get) to home\b/,
    hint: "С home не нужен to: «I go home».",
    fix: (m, s) => sentenceCase(s.replace(m[0], `${m[1]} home`)),
  },
  {
    id: "want-to",
    re: /\bi want (buy|go|eat|drink|play|see|learn|travel|speak|visit|watch|have|be)\b/,
    hint: "После want нужен to: «I want to buy …».",
    fix: (m, s) => sentenceCase(s.replace(m[0], `i want to ${m[1]}`)),
  },
  {
    id: "can-to",
    re: /\bi can to\b/,
    hint: "После can глагол без to: «I can swim».",
    fix: (m, s) => sentenceCase(s.replace(/\bcan to\b/, "can")),
  },
  {
    id: "in-time",
    re: new RegExp(`\\b(?:get up|wake up|go to bed|go to work|go to school|have breakfast|have lunch|have dinner|come home|start work|finish work) in (${NUM})(?: oclock)?\\b`),
    hint: "Время говорим с at: «at seven».",
    fix: (m, s) => sentenceCase(s.replace(m[0], m[0].replace(/ in /, " at "))),
  },
  {
    id: "there-is-plural",
    re: /\bthere is (two|three|four|five|many|a lot of)\b/,
    hint: "Если предметов много — there are.",
    fix: (m, s) => sentenceCase(s.replace(/\bthere is\b/, "there are")),
  },
  {
    id: "have-not",
    re: /\bi have not (?:any |a )?(brothers?|sisters?|children|car|dog|cat)\b/,
    hint: "Отрицание с have: «I don't have …».",
    fix: (m, s) => sentenceCase(s.replace(/\bi have not\b/, "i do not have")),
  },
  {
    id: "i-has",
    re: /\b(i|we|they|you) has\b/,
    hint: "С I / we / they / you — have, а не has.",
    fix: (m, s) => sentenceCase(s.replace(m[0], `${m[1]} have`)),
  },
  {
    id: "by-foot",
    re: /\bby foot\b/,
    hint: "Пешком — «on foot».",
    fix: (m, s) => sentenceCase(s.replace("by foot", "on foot")),
  },
  {
    id: "go-on-transport",
    re: /\b(go|come|travel) on (bus|car|taxi|metro|train)\b/,
    hint: "С транспортом говорят by: «by bus».",
    fix: (m, s) => sentenceCase(s.replace(m[0], `${m[1]} by ${m[2]}`)),
  },
];

export function sentenceCase(s) {
  let t = String(s || "").trim();
  if (!t) return t;
  t = t.replace(/\bi\b/g, "I");
  t = t[0].toUpperCase() + t.slice(1);
  if (!/[.!?]$/.test(t)) t += ".";
  return t;
}

// Re-capitalise names and places the recogniser wrote with a capital letter.
function restoreCase(fix, original) {
  const proper = new Set(
    String(original || "")
      .split(/[^A-Za-z']+/)
      .filter((w, i) => i > 0 && /^[A-Z][a-z]/.test(w) && w !== "I")
      .map((w) => w.toLowerCase()),
  );
  if (!proper.size) return fix;
  return fix.replace(/\b[a-z]+\b/g, (w) => (proper.has(w) ? w[0].toUpperCase() + w.slice(1) : w));
}

export function findMistakes(text) {
  const s = normalize(text);
  const found = [];
  for (const rule of MISTAKES) {
    const m = rule.re.exec(s);
    if (m) found.push({ id: rule.id, hint: rule.hint, fix: restoreCase(rule.fix(m, s), text) });
  }
  return found;
}

// ── Answer types for questions ───────────────────────────────────────────
const W = "[a-z]+";
const W2 = "[a-z]+(?: [a-z]+)?";
const re = (s) => new RegExp(s);
const COLOURS = "(?:red|blue|green|yellow|black|white|pink|purple|orange|brown|grey|gold|silver)";
const DRINKS = "(?:tea|coffee|water|juice|milk|cola|lemonade)";
const TRANSPORT = "(?:bus|car|metro|taxi|bike|bicycle|train|underground|tram)";

// Each type: full sentence patterns, acceptable short answers, and how to
// turn a short answer into the full one (via the question's first frame).
export const TYPES = {
  name: {
    full: [re(`\\b(?:my name is|i am|call me|my names)\\s+(${W2})$`), re(`\\bmy name is (${W2})`)],
    short: [re(`^(?:it is )?(${W2})$`)],
  },
  greeting: {
    full: [/\b(hello|hi|good morning|good afternoon|good evening)\b/],
    short: [],
  },
  howareyou: {
    full: [/\bi am (?:very |really |so )?(fine|good|ok|great|well|not bad|happy|tired|excellent)\b/],
    short: [/\b(fine|good|ok|great|well|not bad|happy|tired|excellent)\b/],
  },
  nicetomeet: {
    full: [/\bnice to meet you too\b/, /\bnice to meet you as well\b/],
    short: [/\bnice to meet you\b/, /\byou too\b/],
  },
  from: {
    full: [re(`\\bi am from (${W2})`), re(`\\bi come from (${W2})`)],
    short: [re(`^(?:from )?(${W2})$`)],
  },
  live: {
    full: [re(`\\bi live in (${W2})`)],
    short: [re(`^(?:in )?(${W2})$`)],
  },
  age: {
    full: [re(`\\bi am (${NUM})(?: years old| years| year old)?$`), re(`\\bi am (${NUM}) years old\\b`), re(`\\bmy age is (${NUM})`)],
    short: [re(`^(${NUM})(?: years old| years)?$`)],
  },
  month: {
    full: [re(`\\bmy birthday is (?:in|on) (?:the )?(?:${W} of )?(${MONTH})\\b`), re(`\\bit is in (${MONTH})\\b`)],
    short: [re(`\\b(?:in )?(${MONTH})\\b`)],
  },
  number: {
    full: [re(`\\bmy favourite number is (${NUM})\\b`)],
    short: [re(`^(?:it is )?(${NUM})$`)],
  },
  count: {
    full: [/\bone two three four five\b/],
    short: [/\bone two three\b/],
  },
  job: {
    full: [re(`\\bi am an? (${W2})$`), re(`\\bi work (?:as an? |in an? |in the |at an? |at the |in |at )(${W2})`), re(`\\bi study (?:at |in )?(?:an? |the )?(${W2})`), re(`\\bi am an? (${W})\\b`)],
    short: [re(`^(?:an? )?(${W2})$`)],
  },
  study: {
    full: [re(`\\bi (?:study|learn) (${W2})`)],
    short: [re(`^(${W2})$`)],
  },
  workplace: {
    full: [re(`\\bi (?:work|study) (?:in|at) (?:an? |the )?(${W2})`)],
    short: [re(`^(?:at |in )?(?:an? |the )?(${W2})$`)],
  },
  yesno: {
    full: [/^(?:yes|yeah|no)\b.*\bi (?:do|do not|am|am not|can|cannot|have|like|love)\b/, /^(?:yes|no) (?:it is|it is not|i do|i do not)\b/, /\bi (?:love|like|really like|do not like) /],
    short: [/^(yes|yeah|yep|sure|of course|no|nope)\b/],
  },
  familysize: {
    full: [re(`\\bthere are (${NUM}) (?:people |of us )?in my family\\b`), re(`\\bwe are (${NUM})\\b`), re(`\\bmy family has (${NUM})`), re(`\\bthere are (${NUM}) of us\\b`)],
    short: [re(`^(${NUM})(?: people)?$`)],
  },
  siblings: {
    full: [/\bi have (?:a|an|one|two|three|four|five|six) (?:brothers?|sisters?)\b/, /\bi do not have (?:any )?(?:brothers?|sisters?)\b/, /\bi have no (?:brothers?|sisters?)\b/],
    short: [/\b(?:yes|no|one|two|three|a) (?:brothers?|sisters?)\b/, /^(yes|no)\b/, /\b(brothers?|sisters?)\b/],
  },
  parentjob: {
    full: [re(`\\b(?:she|he|my (?:mother|mum|father|dad)) is an? (${W2})`), re(`\\b(?:she|he|my (?:mother|mum|father|dad)) works? (?:in|at|as) (?:an? |the )?(${W2})`), /\b(?:she|he) is a housewife\b/],
    short: [re(`^(?:an? )?(${W2})$`)],
  },
  bigsmall: {
    full: [/\b(?:it is|my (?:city|town|family|house|flat|room) is|it is a|i live in a) (?:very |quite )?(big|small|large|little|beautiful|nice|old|new|quiet|busy)\b/],
    short: [/\b(big|small|large|little|beautiful|nice|old|new|quiet|busy)\b/],
  },
  time: {
    full: [re(`\\bi (?:get up|wake up|go to bed|go to work|go to school|go to university|have (?:breakfast|lunch|dinner)|come home|start work|finish work) at (${NUM}(?: ${NUM})?(?: oclock| thirty)?)`)],
    short: [re(`^(?:at |about |around )?(${NUM}(?: ${NUM})?(?: oclock| thirty)?)$`)],
  },
  meal: {
    full: [re(`\\bi (?:have|eat|drink) (${W}(?: (?:and|with) ${W})*)(?: for (?:breakfast|lunch|dinner))?`)],
    short: [re(`^(${W}(?: and ${W})?)$`)],
  },
  like: {
    full: [re(`\\bi (?:really )?(?:like|love|enjoy) (${W}(?: ${W})*)`)],
    short: [re(`^(${W}(?: and ${W})?)$`)],
  },
  dislike: {
    full: [re(`\\bi do not (?:really )?like (${W}(?: ${W})*)`), re(`\\bi hate (${W}(?: ${W})*)`)],
    short: [re(`^(${W}(?: and ${W})?)$`)],
  },
  choice: {
    full: [re(`\\b(${DRINKS}) please\\b`), re(`\\b(?:i would like|can i have|i will have) (?:an? |some )?(${DRINKS})`), re(`\\bi (?:like|prefer|want) (${DRINKS})`)],
    short: [re(`\\b(${DRINKS})\\b`)],
  },
  order: {
    full: [re(`\\bcan i have (?:an? |some |the )?(${W}(?: ${W})?)`), re(`\\bi would like (?:an? |some )?(${W}(?: ${W})?)`), re(`^(?:an? |some )?(${W}(?: ${W})?) please$`)],
    short: [re(`^(?:an? |some )?(${W}(?: ${W})?)$`)],
  },
  colour: {
    full: [re(`\\bmy favourite colour is (${COLOURS})`), re(`\\bi (?:like|love) (${COLOURS})\\b`)],
    short: [re(`\\b(${COLOURS})\\b`)],
  },
  want: {
    full: [re(`\\bi (?:want|would like) to buy (?:an? |some |new )?(${W}(?: ${W})?)`), re(`\\bi need (?:an? |some |new )?(${W}(?: ${W})?)`)],
    short: [re(`^(?:an? |some )?(${W}(?: ${W})?)$`)],
  },
  pay: {
    full: [/\b(?:by|with) (?:card|credit card|bank card)\b/, /\b(?:in )?cash please\b/, /\bi (?:will )?pay (?:by card|in cash|cash)\b/],
    short: [/\b(card|cash)\b/],
  },
  nearhome: {
    full: [re(`\\bthere (?:is|are) (?:an? |the |two |three |many |some )?(${W}(?: ${W})?)`), re(`\\bnear my (?:home|house) (?:is|there is) (?:an? )?(${W2})`)],
    short: [re(`^(?:an? |the )?(${W2})$`)],
  },
  place: {
    full: [re(`\\bmy favourite place is (?:the |an? )?(${W}(?: ${W})?)`), re(`\\bi (?:like|love) (?:the |going to the )?(${W2})`)],
    short: [re(`^(?:the |an? )?(${W2})$`)],
  },
  transport: {
    full: [re(`\\bi (?:go|get|travel|come)(?: to (?:work|school|university))? (?:there )?by (${TRANSPORT})\\b`), /\bi walk\b/, /\bi go on foot\b/],
    short: [re(`^(?:by )?(${TRANSPORT})$`), /^(?:on foot|walk|walking)$/],
  },
  hobby: {
    full: [re(`\\bi (?:like|love|enjoy) (${W}(?: ${W})?)`), re(`\\bi (?:play|listen to|watch|read|go|cook|draw|dance|swim|sing) (${W}(?: ${W})?)?`), re(`\\bmy hobby is (${W2})`)],
    short: [re(`^(${W}(?: ${W})?)$`)],
  },
  can: {
    full: [re(`\\bi can (?:not )?(${W}(?: ${W})?)`), re(`\\bi cannot (${W}(?: ${W})?)`)],
    short: [re(`^(${W}(?:ing)?)$`)],
  },
  open: {
    full: [/\b(i|my|we|it|there|he|she|they|this|at|in)\b.*\b(am|is|are|have|has|like|love|go|goes|play|watch|read|live|work|study|want|can|get|do|eat|drink|listen|cook|walk|sleep|see|meet|visit|help|make|take|buy|rest|relax|clean|travel|run|swim|dance|sing|draw|write|speak|learn|use|call|chat|stay|spend|need|was|went)\b/],
    short: [/^\w+(?: \w+)?$/],
  },
};

// Picks which of the question's frames fits the student's short answer.
function frameFor(question, short) {
  const frames = question.frames || [];
  if (question.type === "yesno") return /^(no|nope)\b/.test(short) ? frames[1] || frames[0] : frames[0];
  return frames.find((f) => f.includes("___")) || frames[0] || question.model || "";
}

export function fillFrame(frame, value) {
  if (!frame) return "";
  if (!frame.includes("___")) return frame;
  return frame.replace("___", value);
}

const CAPITALISED = new Set(["name", "from", "live", "month", "place"]);
// Words that are never a real short answer to "What's your name / Where are you from".
const STOP = new Set(["hello", "hi", "yes", "no", "ok", "fine", "thank you", "thanks", "sorry", "what", "i", "am", "i am", "my name", "please", "good", "hello hello"]);

// question: { type, frames[], model, expect? }
export function checkAnswer(question, said) {
  const text = normalize(said);
  const result = { level: "none", value: "", suggestion: "", mistakes: [], heard: text };
  if (!text) return result;
  result.mistakes = findMistakes(said);

  if (question.type === "expect") {
    const targets = [question.model, ...(question.frames || [])].filter(Boolean);
    let best = null;
    for (const tgt of targets) {
      const c = compareSentence(tgt, said);
      if (!best || c.score > best.score) best = { ...c, target: tgt };
    }
    result.level = best.score >= 0.7 ? "full" : best.score >= 0.4 ? "short" : "none";
    result.suggestion = best.target;
    result.score = best.score;
    return result;
  }

  const type = TYPES[question.type] || TYPES.open;
  for (const r of type.full) {
    const m = r.exec(text);
    if (m) {
      result.level = "full";
      result.value = (m[1] || "").trim();
      break;
    }
  }
  if (result.level === "none") {
    for (const r of type.short) {
      const m = r.exec(text);
      if (m) {
        result.level = "short";
        result.value = (m[1] || m[0] || "").trim();
        break;
      }
    }
  }
  if (result.level === "short" && STOP.has(result.value) && ["name", "from", "live", "job", "study"].includes(question.type)) {
    result.level = "none";
    result.value = "";
  }
  if (result.value && CAPITALISED.has(question.type)) result.value = titleCase(result.value);
  if (result.level === "short") {
    const frame = frameFor(question, text);
    const value = question.type === "yesno" ? "" : result.value;
    result.suggestion = fillFrame(frame, value || "___");
  }
  if (result.level === "none") result.suggestion = question.model || question.frames?.[0] || "";
  return result;
}

// ── "Build Your Speaking": several sentences with a checklist ────────────
// task: { checklist: [{ label, re }], minSentences }
export function checkStory(task, said) {
  const text = normalize(said);
  const words = text ? text.split(" ").length : 0;
  const sentences = String(said || "")
    .split(/[.!?]+|\n/)
    .map((s) => s.trim())
    .filter((s) => s.split(/\s+/).length >= 2).length;
  const items = (task.checklist || []).map((item) => ({ label: item.label, done: new RegExp(item.re).test(text) }));
  const done = items.filter((i) => i.done).length;
  const coverage = items.length ? done / items.length : 1;
  const lengthScore = Math.min(1, words / Math.max(6, (task.minSentences || 3) * 4));
  const score = Math.round((coverage * 0.75 + lengthScore * 0.25) * 100) / 100;
  return { score, items, words, sentences, mistakes: findMistakes(said) };
}

// ── Single word (pronunciation practice) ─────────────────────────────────
export function checkWord(target, said, other = "") {
  const t = normalize(target);
  const heardTokens = normalize(said).split(" ").filter(Boolean);
  const multi = t.includes(" ");
  if (multi) {
    const c = compareSentence(target, said);
    return { status: c.score >= 0.85 ? "ok" : c.score >= 0.6 ? "close" : "miss", heard: c.heard, score: c.score };
  }
  const o = normalize(other);
  let best = { status: "miss", heard: heardTokens.join(" ") };
  for (const h of heardTokens) {
    if (o && h === o) return { status: "other", heard: h };
    const w = wordScore(t, h);
    if (w === 1) return { status: "ok", heard: h };
    if (w > 0) best = { status: "close", heard: h };
  }
  return best;
}
