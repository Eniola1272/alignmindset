import test from "node:test";
import assert from "node:assert/strict";
import { progress, readingVoice, samePlace, sentences } from "../lib/reader/model";

test("Google US English is preferred unless the reader chose another available voice", () => {
  const local = { voiceURI: "local", name: "Local voice", lang: "en-US" };
  const google = { voiceURI: "google-us", name: "Google US English", lang: "en-US" };
  assert.equal(readingVoice([], ""), null);
  assert.equal(readingVoice([local], ""), null);
  assert.equal(readingVoice([local, google], ""), google);
  assert.equal(readingVoice([local, google], "missing"), google);
  assert.equal(readingVoice([local, google], "local"), local);
  assert.equal(readingVoice([local, google], "system"), null);
});

test("position follows the source page and sentence, never claims completion", () => {
  assert.equal(progress({ page: 0, sentence: 0 }, 2, 10), 0);
  assert.equal(progress({ page: 1, sentence: 3 }, 2, 6), 75);
  assert.equal(progress({ page: 1, sentence: 0 }, 2, 0), 50);
  assert.equal(progress({ page: 0, sentence: 500 }, 1, 501), 99);
});

test("bookmarks distinguish the same sentence on different pages", () => {
  const place = { page: 3, sentence: 5 };
  assert.ok(samePlace(place, { ...place }));
  assert.ok(!samePlace(place, { ...place, page: 2 }));
});

test("speech segments preserve words and split long paragraphs", () => {
  assert.deepEqual(sentences("First thought. Second thought!"), ["First thought.", "Second thought!"]);
  const text = "one two three ".repeat(100).trim();
  const parts = sentences(text);
  assert.ok(parts.every(part => part.length <= 200));
  assert.equal(parts.join(" "), text);
  assert.deepEqual(sentences("   "), []);
});
