import assert from "node:assert/strict";
import test from "node:test";
import { dayKey } from "../lib/reader/activity";
import { validTarget, weekStart } from "../lib/reader/challenges";

test("challenges roll over at Monday midnight in Lagos, including across a year boundary", () => {
  assert.equal(weekStart("2027-01-01"),"2026-12-28");
  assert.equal(weekStart(dayKey(Date.parse("2027-01-03T22:59:59Z"))),"2026-12-28");
  assert.equal(weekStart(dayKey(Date.parse("2027-01-03T23:00:00Z"))),"2027-01-04");
});

test("challenge targets only accept supported numeric minute values", () => {
  for (const value of [60,120,210]) assert.ok(validTarget(value));
  for (const value of [0,120.1,"60",null,undefined,{},-1,240]) assert.equal(validTarget(value),false);
});
