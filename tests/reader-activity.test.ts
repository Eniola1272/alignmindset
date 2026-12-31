import assert from "node:assert/strict";
import test from "node:test";
import {
  activeMode, addLocal, blankDay, dayKey, historyKey, summary, validBatch,
  type LocalHistory, type Sample
} from "../lib/reader/activity";

test("only active, visible reading or started speech counts, never both", () => {
  const input = { visible: true, blocked: false, playing: false, speaking: false, idleMs: 0 };
  assert.equal(activeMode(input), "reading");
  assert.equal(activeMode({...input, idleMs: 60000}), null);
  assert.equal(activeMode({...input, playing: true}), null);
  const speech = {...input, playing: true, speaking: true, idleMs: Infinity};
  assert.equal(activeMode(speech), "listening");
  assert.equal(activeMode({...speech, visible: false}), null);
  assert.equal(activeMode({...speech, blocked: true}), null);
});

test("one page award across reading, narration, rereading and replayed activity", () => {
  const history: LocalHistory = { days:{}, dwell:{}, last:0 };
  const start = Date.parse("2026-12-31T22:59:55Z") / 1000;
  const samples: Sample[] = Array.from({length:16}, (_, i) => ({
    second:start+i, page:0, mode:i<5 ? "reading":"listening"
  }));
  addLocal(history, "a", samples.slice(0,9));
  assert.equal(history.days["2027-01-01"].pages, 0);
  addLocal(history, "a", samples);
  addLocal(history, "b", samples);
  assert.deepEqual(history.days["2026-12-31"], {...blankDay("2026-12-31"), reading:5});
  assert.deepEqual(history.days["2027-01-01"], {...blankDay("2027-01-01"), listening:11, pages:1});
  assert.notEqual(historyKey(), historyKey("account"));
});

test("streaks use Lagos midnight, allow today to be unfinished, and break on a missed day", () => {
  assert.equal(dayKey(Date.parse("2026-12-31T23:00:00Z")), "2027-01-01");
  const rows = ["2026-12-31","2027-01-01","2027-01-03"].map(day => ({
    ...blankDay(day), reading:30, listening:30, pages:1
  }));
  assert.deepEqual(summary(rows, "2027-01-04"), {streak:1,longest:2,pages:3,points:18});
  assert.equal(summary(rows, "2027-01-05").streak, 0);
  assert.equal(summary([{...rows[0],reading:29}], "2026-12-31").points, 1);
});

test("a log batch must be ordered, bounded and match the server's edition", () => {
  const sample = {second:100, page:0, mode:"reading"};
  assert.ok(validBatch([sample], 1));
  for (const batch of [[], [sample,sample], [{...sample, page:1}], [{...sample, page:-1}],
    [{...sample, second:1.1}], [{...sample, mode:"idle"}], Array(91).fill(sample)]) {
    assert.equal(validBatch(batch,1), false);
  }
});
