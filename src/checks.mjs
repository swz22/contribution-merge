// Sanity checks that stop a bad run from replacing a good card.

/**
 * @param {{label: string, login: string, total: number}[]} current this run's per-account totals
 * @param {{accounts?: {label: string, total: number}[]} | null} previous last run's contributions.json
 * @returns {string[]} problems; empty means safe to publish
 */
export function findProblems(current, previous, { allowEmpty = false, allowDrop = false } = {}) {
  const problems = [];
  if (!allowEmpty) {
    for (const a of current) {
      if (a.total === 0) {
        problems.push(
          `"${a.login}" shows no contributions in the last 12 months. If its work is private, ` +
            `turn on "Include private contributions on my profile" for that account (or pass --allow-empty).`,
        );
      }
    }
  }
  if (!allowDrop && previous?.accounts) {
    for (const a of current) {
      const before = previous.accounts.find((p) => p.label === a.label)?.total;
      // A rolling 12-month total can't honestly halve overnight; this usually means the
      // private-contributions setting was switched off or GitHub returned partial data.
      if (before >= 20 && a.total < before / 2) {
        problems.push(
          `"${a.login}" dropped from ${before} to ${a.total} contributions since the last run. ` +
            `Check its private-contributions setting (or pass --allow-drop if this is expected).`,
        );
      }
    }
  }
  return problems;
}
