import assert from "node:assert/strict";
import { test } from "node:test";
import { mergeCalendars, toWeeks } from "../src/merge.mjs";
import { levelScale, streaks, summarize, weekTotals } from "../src/stats.mjs";

const series = (start, a, b = []) =>
  mergeCalendars([
    { days: a.map((count, i) => ({ date: addDays(start, i), count })) },
    { days: b.map((count, i) => ({ date: addDays(start, i), count })) },
  ]);
const addDays = (date, n) => new Date(Date.parse(`${date}T00:00:00Z`) + n * 86_400_000).toISOString().slice(0, 10);

test("levels follow your own quartiles, not fixed numbers", () => {
  const level = levelScale([0, 1, 2, 3, 4, 5, 6, 7, 8]);
  assert.deepEqual([0, 1, 2, 3, 4, 5, 6, 7, 8].map(level), [0, 1, 1, 1, 2, 2, 3, 3, 4]);
  // A light-activity user still gets the full range of shades.
  const light = levelScale([1, 1, 2, 2, 3, 4]);
  assert.equal(light(4), 4);
  assert.equal(levelScale([0, 0])(5), 0);
});

test("longest and current streaks", () => {
  const days = series("2026-01-01", [1, 1, 0, 1, 1, 1, 0, 2, 2]);
  const s = streaks(days);
  assert.deepEqual(s.longest, { length: 3, start: "2026-01-04", end: "2026-01-06" });
  assert.deepEqual(s.current, { length: 2, start: "2026-01-08" });
});

test("current streak ignores today when today is still empty", () => {
  const s = streaks(series("2026-01-01", [1, 1, 1, 0]));
  assert.equal(s.current.length, 3);
  assert.equal(streaks(series("2026-01-01", [1, 0, 0])).current.length, 0);
});

test("summary splits totals by account", () => {
  // 2026-01-04 is a Sunday.
  const s = summarize(series("2026-01-04", [1, 0, 4], [2, 3, 0]));
  assert.equal(s.total, 10);
  assert.deepEqual(s.perAccount, [5, 5]);
  assert.equal(s.busiest.date, "2026-01-06"); // daily totals 3, 3, 4
  assert.equal(s.activeDays, 3);
  assert.equal(s.lastActive, "2026-01-06");
});

test("busiest day is the highest total, earliest on ties", () => {
  const s = summarize(series("2026-01-04", [1, 5, 5]));
  assert.equal(s.busiest.date, "2026-01-05");
  assert.equal(s.topWeekday, 1);
  assert.equal(summarize(series("2026-01-04", [0, 0])).busiest, null);
});

test("week totals line up with week columns", () => {
  const weeks = toWeeks(series("2026-01-01", [1, 1, 1, 2, 0, 0, 0, 0, 0, 3], [0, 0, 1]));
  assert.deepEqual(weekTotals(weeks), [
    { counts: [3, 1], total: 4 },
    { counts: [5, 0], total: 5 },
  ]);
});
