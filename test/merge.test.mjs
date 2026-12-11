import assert from "node:assert/strict";
import { test } from "node:test";
import { mergeCalendars, toWeeks } from "../src/merge.mjs";

test("adds accounts together per date and fills gaps with zero", () => {
  const days = mergeCalendars([
    { days: [{ date: "2026-01-01", count: 2 }, { date: "2026-01-03", count: 1 }] },
    { days: [{ date: "2026-01-01", count: 5 }, { date: "2026-01-02", count: 4 }] },
  ]);
  assert.deepEqual(days, [
    { date: "2026-01-01", weekday: 4, counts: [2, 5], total: 7 },
    { date: "2026-01-02", weekday: 5, counts: [0, 4], total: 4 },
    { date: "2026-01-03", weekday: 6, counts: [1, 0], total: 1 },
  ]);
});

test("handles accounts whose ranges differ by a day", () => {
  const days = mergeCalendars([
    { days: [{ date: "2026-03-01", count: 1 }] },
    { days: [{ date: "2026-03-02", count: 1 }] },
  ]);
  assert.equal(days.length, 2);
  assert.deepEqual(days.map((d) => d.counts), [[1, 0], [0, 1]]);
});

test("returns nothing for no data", () => {
  assert.deepEqual(mergeCalendars([{ days: [] }]), []);
  assert.deepEqual(toWeeks([]), []);
});

test("a partial first week keeps each day on its real weekday", () => {
  // 2026-01-01 is a Thursday: the first column holds only Thu, Fri, Sat.
  const days = mergeCalendars([{ days: [{ date: "2026-01-01", count: 0 }, { date: "2026-01-10", count: 0 }] }]);
  const weeks = toWeeks(days);
  assert.deepEqual(weeks[0].map((d) => d.weekday), [4, 5, 6]);
  assert.equal(weeks[1][0].date, "2026-01-04"); // Sunday starts the second column
  assert.equal(weeks.length, 2);
});
