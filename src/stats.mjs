// Summary numbers for the card. All functions take merged days from merge.mjs.

/**
 * GitHub-style shading: the cut-offs come from your own busy days (quartiles of the
 * non-zero totals), so a normal day shows as a normal shade, not the faintest one.
 * @returns {(total: number) => 0|1|2|3|4}
 */
export function levelScale(totals) {
  const nz = totals.filter((n) => n > 0).sort((a, b) => a - b);
  if (nz.length === 0) return () => 0;
  const q = (p) => nz[Math.min(nz.length - 1, Math.floor(p * nz.length))];
  const [a, b, c] = [q(0.25), q(0.5), q(0.75)];
  return (n) => (n <= 0 ? 0 : n <= a ? 1 : n <= b ? 2 : n <= c ? 3 : 4);
}

/** Longest run of active days, and the current run (today may still be empty). */
export function streaks(days) {
  let longest = { length: 0, start: null, end: null };
  let run = 0;
  let start = null;
  for (const d of days) {
    if (d.total > 0) {
      if (run === 0) start = d.date;
      run += 1;
      if (run > longest.length) longest = { length: run, start, end: d.date };
    } else run = 0;
  }
  let i = days.length - 1;
  if (i >= 0 && days[i].total === 0) i -= 1; // the day isn't over yet
  let current = 0;
  while (i >= 0 && days[i].total > 0) {
    current += 1;
    i -= 1;
  }
  return { longest, current: { length: current, start: current ? days[i + 1].date : null } };
}

export function summarize(days) {
  const perAccount = Array(days[0]?.counts.length ?? 0).fill(0);
  const byWeekday = Array(7).fill(0);
  let busiest = null;
  for (const d of days) {
    d.counts.forEach((n, i) => (perAccount[i] += n));
    byWeekday[d.weekday] += d.total;
    if (d.total > 0 && (!busiest || d.total > busiest.total)) busiest = d;
  }
  const total = perAccount.reduce((a, b) => a + b, 0);
  const topWeekday = total ? byWeekday.indexOf(Math.max(...byWeekday)) : null;
  const active = days.filter((d) => d.total > 0);
  return { total, perAccount, byWeekday, topWeekday, busiest, activeDays: active.length, lastActive: active.at(-1)?.date ?? null, ...streaks(days) };
}

/** Per-account totals for each week column. */
export function weekTotals(weeks) {
  const accounts = weeks[0]?.[0]?.counts.length ?? 0;
  return weeks.map((wk) => {
    const counts = Array(accounts).fill(0);
    for (const d of wk) d.counts.forEach((n, i) => (counts[i] += n));
    return { counts, total: counts.reduce((a, b) => a + b, 0) };
  });
}
