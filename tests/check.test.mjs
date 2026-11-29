// Answer checking: normalization, fuzzy comparison, answer types, mistake hints.
import { test } from "node:test";
import assert from "node:assert/strict";
import { checkAnswer, checkStory, checkWord, compareSentence, findMistakes, normalize, stars } from "../js/check.js";

test("normalize: contractions, numbers, UK/US spelling, punctuation", () => {
  assert.equal(normalize("I'm 20!"), "i am twenty");
  assert.equal(normalize("What’s your name?"), "what is your name");
  assert.equal(normalize("It's 7:30"), "it is seven thirty");
  assert.equal(normalize("It's 9:00"), "it is nine oclock");
  assert.equal(normalize("It's £5."), "it is five pounds");
  assert.equal(normalize("My favorite color"), "my favourite colour");
  assert.equal(normalize("twenty-five"), "twenty five");
  assert.equal(normalize("I don't like it"), "i do not like it");
  assert.equal(normalize("I can't swim"), "i cannot swim");
});

test("compareSentence: exact, recognition slips and missing words", () => {
  const ok = compareSentence("I'm fine, thank you.", "i am fine thank you");
  assert.equal(ok.score, 1);
  assert.deepEqual(ok.words.map((w) => w.status), ["ok", "ok", "ok", "ok"]);
  const miss = compareSentence("My name is Anna.", "my name anna");
  assert.ok(miss.score < 1 && miss.score >= 0.7);
  assert.equal(miss.words[2].status, "miss");
  const slip = compareSentence("I live in London.", "I leave in London");
  assert.ok(slip.score >= 0.7, "close word still counts");
  const bad = compareSentence("Good morning!", "banana");
  assert.equal(bad.score, 0);
  assert.equal(stars(1), 3);
  assert.equal(stars(0.75), 2);
});

test("compareSentence: placeholders capture the student's own words", () => {
  const r = compareSentence("Hi, Tom! My name is {name}.", "hi tom my name is aziz");
  assert.equal(r.score, 1);
  assert.equal(r.captures.name, "aziz");
  assert.equal(r.words.at(-1).word, "Aziz.");
  const n = compareSentence("I get up at {number}.", "I get up at 7");
  assert.equal(n.score, 1);
  assert.equal(n.captures.number, "seven");
});

test("checkAnswer: full, short and missing answers", () => {
  const q = { type: "name", frames: ["My name is ___.", "I'm ___."], model: "My name is Anna." };
  assert.deepEqual(pick(checkAnswer(q, "My name is Aziz")), { level: "full", value: "Aziz" });
  const short = checkAnswer(q, "Aziz");
  assert.equal(short.level, "short");
  assert.equal(short.suggestion, "My name is Aziz.");
  assert.equal(checkAnswer(q, "hello").level, "none");
  assert.equal(checkAnswer(q, "").level, "none");

  const age = { type: "age", frames: ["I'm ___ years old."], model: "I'm twenty years old." };
  assert.equal(checkAnswer(age, "I'm 25 years old").value, "twenty five");
  assert.equal(checkAnswer(age, "25").suggestion, "I'm twenty five years old.");

  const yn = { type: "yesno", frames: ["Yes, I do.", "No, I don't."] };
  assert.equal(checkAnswer(yn, "yes I do").level, "full");
  assert.equal(checkAnswer(yn, "no").suggestion, "No, I don't.");

  const from = { type: "from", frames: ["I'm from ___."] };
  assert.deepEqual(pick(checkAnswer(from, "I'm from Uzbekistan")), { level: "full", value: "Uzbekistan" });

  const time = { type: "time", frames: ["I get up at ___."] };
  assert.equal(checkAnswer(time, "I get up at 7").level, "full");
  assert.equal(checkAnswer(time, "at seven").suggestion, "I get up at seven.");

  const exp = { type: "expect", model: "Excuse me, where is the bank?" };
  assert.equal(checkAnswer(exp, "excuse me where is the bank").level, "full");
});

test("typical mistakes of Russian speakers get a hint and a fix", () => {
  const cases = [
    ["I have 20 years", "have-years", "I'm twenty years old."],
    ["I am like pizza", "am-verb", "I like pizza."],
    ["She like music", "third-person", "She likes music."],
    ["My mother have a car", "third-person", "My mother has a car."],
    ["My name Aziz", "name-is", "My name is Aziz."],
    ["I from Tashkent", "i-from", "I am from Tashkent."],
    ["I am student", "job-article", "I am a student."],
    ["I have brother", "have-article", "I have a brother."],
    ["I have two sister", "plural", "I have two sisters."],
    ["I like play football", "like-ing", "I like playing football."],
    ["I go to home", "go-to-home", "I go home."],
    ["I want buy a shirt", "want-to", "I want to buy a shirt."],
    ["I get up in seven", "in-time", "I get up at seven."],
    ["I go by foot", "by-foot", "I go on foot."],
  ];
  for (const [said, id, fix] of cases) {
    const found = findMistakes(said);
    assert.ok(found.length, `no mistake found in "${said}"`);
    assert.equal(found[0].id, id, said);
    assert.equal(found[0].fix, fix, said);
  }
  for (const correct of ["My name is Aziz", "I am a student", "She likes music", "I like playing football", "I go home at five", "I have a brother", "I am from Tashkent"]) {
    assert.deepEqual(findMistakes(correct), [], correct);
  }
});

test("checkStory: checklist coverage", () => {
  const task = {
    minSentences: 3,
    checklist: [
      { label: "имя", re: "my name is|i am [a-z]+$|i am [a-z]+ i" },
      { label: "страна", re: "from [a-z]+" },
      { label: "город", re: "live in [a-z]+" },
    ],
  };
  const r = checkStory(task, "My name is Aziz. I am from Uzbekistan. I live in Tashkent.");
  assert.deepEqual(r.items.map((i) => i.done), [true, true, true]);
  assert.ok(r.score >= 0.9);
  const half = checkStory(task, "My name is Aziz");
  assert.ok(half.score < 0.5);
});

test("checkWord: minimal pairs report what was heard", () => {
  assert.equal(checkWord("think", "think").status, "ok");
  assert.equal(checkWord("think", "sink", "sink").status, "other");
  assert.equal(checkWord("ship", "sheep", "sheep").status, "other");
  assert.equal(checkWord("hello", "banana").status, "miss");
  assert.equal(checkWord("a cup of tea", "a cup of tea").status, "ok");
});

function pick(r) {
  return { level: r.level, value: r.value };
}
