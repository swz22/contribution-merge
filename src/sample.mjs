// Realistic, seeded sample data so the card can be previewed and tested without a token.

const DAY_MS = 86_400_000;

function seeded(seed) {
  return () => {
    seed = (seed * 1664525 + 1013904223) >>> 0;
    return seed / 2 ** 32;
  };
}

/** One personal-style and one work-style calendar covering [from, to] (YYYY-MM-DD). */
export function sampleCalendars(from, to, seed = 42) {
  const rand = seeded(seed);
  const personal = [];
  const work = [];
  for (let t = Date.parse(`${from}T00:00:00Z`); t <= Date.parse(`${to}T00:00:00Z`); t += DAY_MS) {
    const d = new Date(t);
    const date = d.toISOString().slice(0, 10);
    const [wd, m, day] = [d.getUTCDay(), d.getUTCMonth(), d.getUTCDate()];
    const weekend = wd === 0 || wd === 6;
    const vacation = (m === 6 && day >= 6 && day <= 19) || (m === 11 && day >= 24) || (m === 0 && day <= 2);
    const crunch = m === 2 || m === 9;
    const sideProject = m === 4 || m === 5 || m === 10;

    let w = 0;
    if (!weekend && !vacation && rand() > 0.08) w = Math.round(rand() * (crunch ? 16 : 9) + (crunch ? 3 : 1));
    let p = 0;
    if (rand() < (weekend ? 0.55 : 0.18) + (sideProject ? 0.3 : 0)) p = Math.round(rand() * (sideProject ? 10 : 5) + 1);

    personal.push({ date, count: p });
    work.push({ date, count: w });
  }
  return [{ login: "personal", days: personal }, { login: "work", days: work }];
}

/** The Sunday 52 weeks before `today`'s week, matching GitHub's rolling-year grid. */
export function rollingYearStart(today) {
  const t = Date.parse(`${today}T00:00:00Z`);
  const wd = new Date(t).getUTCDay();
  return new Date(t - (wd + 52 * 7) * DAY_MS).toISOString().slice(0, 10);
}
