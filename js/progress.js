// Learner progress, saved on this device (localStorage). No account, no server.
import { store } from "./store.js?v=2.1.0";
import { TOTAL_DAYS, UNITS, DAYS_PER_UNIT, dayId } from "./content.js?v=2.1.0";

const KEY = "progress";
const DEFAULT = { done: {}, xp: 0, streak: 0, lastDay: null, spoken: 0, profile: {}, values: {}, best: {}, history: {} };

let cache = null;

export function load() {
  if (!cache) cache = { ...DEFAULT, ...(store.get(KEY) || {}) };
  return cache;
}

function save() {
  store.set(KEY, cache);
}

export function today(date = new Date()) {
  const d = date;
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

function dayDiff(a, b) {
  return Math.round((Date.parse(`${b}T12:00:00`) - Date.parse(`${a}T12:00:00`)) / 86_400_000);
}

// Streak counts consecutive days with at least one finished lesson.
export function streak() {
  const p = load();
  if (!p.lastDay) return 0;
  const gap = dayDiff(p.lastDay, today());
  return gap <= 1 ? p.streak : 0;
}

export function practicedToday() {
  return load().lastDay === today();
}

function touchDay() {
  const p = load();
  const t = today();
  if (p.lastDay === t) return;
  p.streak = p.lastDay && dayDiff(p.lastDay, t) === 1 ? p.streak + 1 : 1;
  p.lastDay = t;
}

export function addXp(n) {
  const p = load();
  p.xp += Math.max(0, Math.round(n));
  p.history[today()] = (p.history[today()] || 0) + Math.round(n);
  save();
}

export function countSpoken() {
  load().spoken += 1;
  save();
}

export function recordBest(id, value) {
  const p = load();
  p.best[id] = Math.max(p.best[id] || 0, value);
  save();
}

export function completeDay(unitIndex, day, stars) {
  const p = load();
  const id = dayId(unitIndex, day);
  const prev = p.done[id];
  p.done[id] = { stars: Math.max(stars, prev?.stars || 0), date: prev?.date || today() };
  touchDay();
  save();
}

export function practiceDone() {
  touchDay();
  save();
}

export function isDone(unitIndex, day) {
  return Boolean(load().done[dayId(unitIndex, day)]);
}

export function dayStars(unitIndex, day) {
  return load().done[dayId(unitIndex, day)]?.stars || 0;
}

// Index 0..29 of the next lesson to take.
export function nextDayIndex() {
  for (let i = 0; i < TOTAL_DAYS; i++) {
    if (!isDone(Math.floor(i / DAYS_PER_UNIT), i % DAYS_PER_UNIT)) return i;
  }
  return TOTAL_DAYS - 1;
}

export function isUnlocked(index) {
  return index <= nextDayIndex();
}

export function doneCount() {
  return Object.keys(load().done).length;
}

// ── Levels ───────────────────────────────────────────────────────────────
export const LEVELS = [
  { xp: 0, name: "Starter", cefr: "A0" },
  { xp: 400, name: "Beginner", cefr: "A0+" },
  { xp: 1200, name: "Elementary", cefr: "A1" },
  { xp: 2600, name: "Confident", cefr: "A1+" },
  { xp: 4500, name: "Speaker", cefr: "A2" },
];

export function level() {
  const xp = load().xp;
  let i = 0;
  while (i + 1 < LEVELS.length && xp >= LEVELS[i + 1].xp) i++;
  const cur = LEVELS[i];
  const next = LEVELS[i + 1];
  return { ...cur, xp, next, progress: next ? (xp - cur.xp) / (next.xp - cur.xp) : 1 };
}

// ── "About me": the student's own sentences grow into a story ────────────
const STORY_ORDER = ["name", "country", "city", "age", "birthday", "job", "family", "siblings", "getup", "food", "colour", "hobby"];

export function setProfile(key, sentence, value = "") {
  if (!key || !sentence) return;
  const p = load();
  p.profile[key] = sentence;
  if (value) {
    p.values = p.values || {};
    p.values[key] = value;
  }
  save();
}

export function values() {
  return load().values || {};
}

export function profile() {
  return load().profile;
}

export function myStory() {
  const p = load().profile;
  return STORY_ORDER.filter((k) => p[k]).map((k) => p[k]);
}

export function resetAll() {
  cache = { ...DEFAULT, done: {}, profile: {}, values: {}, best: {}, history: {} };
  save();
}

export function unitProgress(unitIndex) {
  let n = 0;
  for (let d = 0; d < DAYS_PER_UNIT; d++) if (isDone(unitIndex, d)) n++;
  return n / DAYS_PER_UNIT;
}

export function currentUnitIndex() {
  return Math.min(UNITS.length - 1, Math.floor(nextDayIndex() / DAYS_PER_UNIT));
}
