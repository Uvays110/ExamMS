// Course content integrity: every model answer must pass its own check,
// every dialogue line must be sayable, every day must build a lesson.
import { test } from "node:test";
import assert from "node:assert/strict";
import { SOUNDS, UNITS, TOTAL_DAYS, lessonSteps, questionsUpTo, allTalkTasks } from "../js/content.js";
import { TYPES, checkAnswer, checkStory, compareSentence, normalize } from "../js/check.js";

test("10 units × 3 days = 30 lessons, each with steps", () => {
  assert.equal(UNITS.length, 10);
  assert.equal(TOTAL_DAYS, 30);
  for (let u = 0; u < UNITS.length; u++) {
    for (let d = 0; d < 3; d++) {
      const steps = lessonSteps(u, d);
      assert.ok(steps.length >= 6, `unit ${u + 1} day ${d + 1} has ${steps.length} steps`);
      assert.equal(steps.at(-1).kind, "summary");
      for (const s of steps) assert.ok(s.kind, "step kind");
    }
  }
});

test("units have enough material and valid references", () => {
  const ids = new Set();
  for (const u of UNITS) {
    assert.ok(!ids.has(u.id), `duplicate unit ${u.id}`);
    ids.add(u.id);
    assert.ok(u.phrases.length >= 10, `${u.id} phrases`);
    assert.ok(u.questions.length >= 4, `${u.id} questions`);
    assert.ok(u.words.length >= 10, `${u.id} words`);
    assert.ok(u.dialogues.length >= 1, `${u.id} dialogues`);
    assert.ok(SOUNDS[u.sound], `${u.id} sound ${u.sound}`);
    for (const p of u.phrases) assert.ok(p.en && p.ru, `${u.id} phrase`);
  }
});

test("every model answer passes its own check", () => {
  for (const u of UNITS) {
    for (const q of u.questions) {
      if (q.type !== "expect") assert.ok(TYPES[q.type], `${q.id}: unknown type ${q.type}`);
      const r = checkAnswer(q, q.model);
      assert.equal(r.level, "full", `${q.id} model "${q.model}" → ${r.level}`);
      assert.deepEqual(r.mistakes, [], `${q.id} model flagged as mistake: ${JSON.stringify(r.mistakes)}`);
      for (const f of q.frames) assert.ok(f.length > 0);
    }
  }
});

test("phrases and dialogue lines are never flagged as mistakes and match themselves", () => {
  const fill = (s) =>
    s
      .replace("{name}", "Aziz")
      .replace("{country}", "Uzbekistan")
      .replace("{city}", "Tashkent")
      .replace("{number}", "seven")
      .replace("{month}", "May")
      .replace("{any}", "music");
  for (const u of UNITS) {
    for (const p of u.phrases) {
      assert.equal(compareSentence(p.en, p.en).score, 1, `${u.id}: ${p.en}`);
    }
    for (const d of u.dialogues) {
      assert.ok(d.lines.some((l) => l.who === "you"), `${u.id} ${d.id} has student lines`);
      for (const l of d.lines.filter((x) => x.who === "you")) {
        for (const variant of [l.en, ...l.alts]) {
          const said = fill(variant);
          const best = Math.max(...[l.en, ...l.alts].map((t) => compareSentence(t, said).score));
          assert.equal(best, 1, `${u.id} "${variant}" → ${best}`);
          assert.ok(normalize(said).length > 0);
        }
      }
    }
  }
});

test("talk tasks: a good sample story covers the checklist", () => {
  const samples = {
    u2: "My name is Aziz. I'm from Uzbekistan. I live in Tashkent.",
    u3: "I'm twenty years old. My birthday is in May. My favourite number is seven.",
    u4: "My name is Aziz. I live in Tashkent. I'm twenty years old. I'm a student. I study English because I want to travel.",
    u5: "There are five people in my family. I have a brother and a sister. My mother is a teacher. My father is a driver. I love my family.",
    u6: "I get up at seven. I have eggs for breakfast. I go to work at eight. In the evening I watch TV. I go to bed at eleven.",
    u7: "I like pizza. I don't like fish. My favourite drink is tea.",
    u8: "I want to buy new shoes. My favourite colour is blue. I pay by card.",
    u9: "I live in Tashkent. It's a big city. There is a park near my home. My favourite place is the park. I go to work by bus.",
    u10: "In my free time I like reading. I can swim. At the weekend I play football with my friends.",
  };
  const tasks = allTalkTasks();
  assert.ok(tasks.length >= 8);
  for (const { unit, task } of tasks) {
    const r = checkStory(task, samples[unit.id]);
    const missing = r.items.filter((i) => !i.done).map((i) => i.label);
    assert.deepEqual(missing, [], `${unit.id} sample misses ${missing.join(", ")}`);
    assert.ok(r.score >= 0.85, `${unit.id} score ${r.score}`);
  }
});

test("pronunciation sets are complete", () => {
  for (const s of Object.values(SOUNDS)) {
    assert.ok(s.words.length >= 6, s.id);
    assert.ok(s.tip && s.sentence && s.title, s.id);
    for (const [a, b] of s.pairs) assert.notEqual(normalize(a), normalize(b), `${s.id} pair`);
  }
  assert.ok(questionsUpTo(9).length >= 30);
});
