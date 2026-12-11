// Merges several accounts' calendars into one list of days, one entry per date.

const DAY_MS = 86_400_000;
const toMs = (date) => Date.parse(`${date}T00:00:00Z`);

/**
 * @param {{days: {date: string, count: number}[]}[]} calendars one per account, in display order
 * @returns {{date: string, weekday: number, counts: number[], total: number}[]}
 *   Every date from the earliest to the latest seen, with no gaps. `counts[i]` belongs to
 *   calendars[i]; a date one account lacks counts as 0 for that account.
 */
export function mergeCalendars(calendars) {
  const byDate = calendars.map((c) => {
    const m = new Map();
    for (const d of c.days) m.set(d.date, (m.get(d.date) ?? 0) + d.count);
    return m;
  });
  const dates = calendars.flatMap((c) => c.days.map((d) => d.date)).sort();
  if (dates.length === 0) return [];

  const out = [];
  for (let t = toMs(dates[0]); t <= toMs(dates.at(-1)); t += DAY_MS) {
    const date = new Date(t).toISOString().slice(0, 10);
    const counts = byDate.map((m) => m.get(date) ?? 0);
    out.push({ date, weekday: new Date(t).getUTCDay(), counts, total: counts.reduce((a, b) => a + b, 0) });
  }
  return out;
}

/**
 * Groups days into Sunday-to-Saturday columns, GitHub style. The first column can be
 * partial (e.g. a year starting on Thursday), so each day keeps its real weekday row.
 */
export function toWeeks(days) {
  const weeks = [];
  if (days.length === 0) return weeks;
  const offset = days[0].weekday;
  days.forEach((d, i) => {
    (weeks[Math.floor((i + offset) / 7)] ??= []).push(d);
  });
  return weeks;
}
