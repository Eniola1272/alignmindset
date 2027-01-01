import assert from "node:assert/strict";
import test from "node:test";
import { validAlias } from "../lib/reader/leaderboard";
import { blankDay, shiftDay } from "../lib/reader/activity";
import { dashboard, defaults, monthGrid, monthStart, validSettings } from "../lib/reader/dashboard";

test("leaderboard aliases are distinct from private display names and reject contact details", () => {
  for (const alias of ["Ada", "Book_club1", "A".repeat(24)]) assert.ok(validAlias(alias));
  for (const alias of ["", "ab", "A".repeat(25), "1reader", "a@b.com", "A B", "_reader", null, 42]) {
    assert.equal(validAlias(alias),false);
  }
});

test("profile settings allow an optional name and a bounded whole-minute goal", () => {
  assert.ok(validSettings(defaults));
  assert.ok(validSettings({display_name:"A".repeat(40), daily_minutes:240}));
  assert.ok(validSettings({...defaults,daily_minutes:1}));
  for (const daily_minutes of [0, 1.2, "20", 241, Infinity, NaN]) {
    assert.equal(validSettings({...defaults,daily_minutes}), false);
  }
  for (const display_name of [null, 42, "A".repeat(41)]) {
    assert.equal(validSettings({...defaults,display_name}), false);
  }
  assert.equal(validSettings(null), false);
});

test("today combines reading and listening without changing streaks or previous credit", () => {
  const today = "2027-01-01";
  const days = [
    {...blankDay("2026-12-31"), reading:240},
    {...blankDay(today), reading:30, listening:35}
  ];
  assert.equal(dashboard([], today, 15).remaining, 900);
  const stats = dashboard(days, today, 2);
  assert.equal(stats.seconds, 65);
  assert.equal(stats.remaining, 55);
  assert.equal(stats.streak, 2);
  assert.deepEqual(dashboard(days, today, 1), {...stats, remaining:0});
});

test("milestones use all time and the longest streak even after a missed day", () => {
  const today = "2027-01-10";
  const days = Array.from({length:7}, (_, i) => ({
    day:shiftDay(today, i-8), reading:60, listening:0, pages:1
  }));
  const earned = () => dashboard(days, today, 10).milestones.filter(m => m.value >= m.target).map(m => m.name);
  assert.deepEqual(earned(), ["First minute","Weekly rhythm"]);
  days.push({day:today, reading:300*60 - 7*60 - 1800, listening:1800, pages:3});
  assert.equal(earned().length, 5);
});

test("calendar is Monday-first and respects leap days and year boundaries", () => {
  assert.equal(monthStart("2026-12-31",1), "2027-01-01");
  assert.equal(monthStart("2027-01-31",-1), "2026-12-01");
  assert.equal(monthGrid("2027-02-15")[0], "2027-02-01");
  assert.equal(monthGrid("2027-02-15").length, 28);
  const leap = monthGrid("2028-02-28");
  assert.equal(leap[0], null);
  assert.equal(leap.at(-1), "2028-02-29");
});
