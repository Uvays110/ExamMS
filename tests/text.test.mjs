// Streaming text pipeline: tag extraction and sentence chunking must give the
// same result however the network splits Claude's reply.
import { test } from "node:test";
import assert from "node:assert/strict";
import { SentenceChunker, TagStreamParser, cleanForSpeech, isLikelyNoise, parseAttrs } from "../public/js/text.js";

const REPLY =
  'That\'s great! Just a small correction. You should say: "I went to school." Now, tell me, what did you do after school? ' +
  '<fix wrong="I go to school" right="I went to school">Прошедшее время: go → went</fix>' +
  '<word en="after school" ru="после школы">I play football after school.</word><level>A2</level>';

function run(text, pieces) {
  const spoken = [];
  const tags = [];
  const chunks = [];
  const chunker = new SentenceChunker((c) => chunks.push(c));
  const parser = new TagStreamParser({
    onText: (t) => {
      spoken.push(t);
      chunker.push(t);
    },
    onTag: (t) => tags.push(t),
  });
  for (const p of pieces(text)) parser.feed(p);
  parser.end();
  chunker.end();
  return { spoken: spoken.join(""), tags, chunks };
}

const whole = (s) => [s];
const chars = (s) => [...s];
function seededPieces(seed) {
  let x = seed;
  const rnd = () => ((x = (x * 1103515245 + 12345) % 2147483648) / 2147483648);
  return (s) => {
    const out = [];
    for (let i = 0; i < s.length; ) {
      const n = 1 + Math.floor(rnd() * 12);
      out.push(s.slice(i, i + n));
      i += n;
    }
    return out;
  };
}

test("separates spoken text from metadata tags", () => {
  const r = run(REPLY, whole);
  assert.equal(r.spoken.trim(), 'That\'s great! Just a small correction. You should say: "I went to school." Now, tell me, what did you do after school?');
  assert.deepEqual(r.tags[0], { name: "fix", attrs: { wrong: "I go to school", right: "I went to school" }, body: "Прошедшее время: go → went" });
  assert.equal(r.tags[1].attrs.ru, "после школы");
  assert.equal(r.tags[2].body, "A2");
  assert.deepEqual(r.chunks, ["That's great!", 'Just a small correction. You should say: "I went to school."', "Now, tell me, what did you do after school?"]);
});

test("is independent of how the stream is split", () => {
  const ref = run(REPLY, whole);
  for (let seed = 1; seed <= 200; seed++) {
    const r = run(REPLY, seed % 4 === 0 ? chars : seededPieces(seed));
    assert.equal(r.spoken, ref.spoken);
    assert.deepEqual(r.tags, ref.tags);
    assert.deepEqual(r.chunks, ref.chunks);
  }
});

test("never speaks unknown markup or unterminated tags", () => {
  const a = run("Use <b>bold</b> carefully. 3 < 5 is true! <mode>questions</mode>", seededPieces(7));
  assert.equal(a.spoken.replace(/\s+/g, " ").trim(), "Use bold carefully. 3 < 5 is true!");
  assert.equal(a.tags[0].body, "questions");
  const b = run('Okay. <fix wrong="a" right="b">reason', chars);
  assert.equal(b.spoken.trim(), "Okay.");
  const c = run('Fine. <word en="tired" ru="уставший"/>', seededPieces(3));
  assert.equal(c.tags[0].attrs.en, "tired");
});

test("does not split on abbreviations or decimals", () => {
  const out = [];
  const ch = new SentenceChunker((c) => out.push(c));
  ch.push("Hello there, Mr. Smith. It costs 3.5 dollars, e.g. a coffee. Great! ");
  ch.end();
  assert.deepEqual(out, ["Hello there, Mr. Smith.", "It costs 3.5 dollars, e.g. a coffee. Great!"]);
});

test("cleans text for speech and filters recognition noise", () => {
  assert.equal(cleanForSpeech("**Great** job — _really_!\nNext"), "Great job — really! Next");
  assert.equal(isLikelyNoise("Thank you for watching!"), true);
  assert.equal(isLikelyNoise("Субтитры сделал DimaTorzok"), true);
  assert.equal(isLikelyNoise("Thank you.", 1200), false);
  assert.equal(isLikelyNoise("you", 400), true);
  assert.equal(isLikelyNoise("I go to school"), false);
  assert.deepEqual(parseAttrs(` wrong="I has" right='I have'`), { wrong: "I has", right: "I have" });
});
