// Fetches one account's daily contribution counts from GitHub's GraphQL API.
// Only counts come back: no repository names, commit messages or code.

const ENDPOINT = "https://api.github.com/graphql";

const QUERY = `
  query ($login: String!, $from: DateTime, $to: DateTime) {
    user(login: $login) {
      login
      contributionsCollection(from: $from, to: $to) {
        restrictedContributionsCount
        contributionCalendar {
          totalContributions
          weeks { contributionDays { date weekday contributionCount } }
        }
      }
    }
  }`;

/**
 * @param {string} login GitHub username
 * @param {object} opts
 * @param {string} opts.token any GitHub token; public data only needs no scopes
 * @param {string} [opts.from] ISO timestamp; omit both from/to for GitHub's rolling last year
 * @param {string} [opts.to] ISO timestamp (GitHub allows at most one year per request)
 * @param {typeof fetch} [opts.fetchImpl] injectable for tests
 */
export async function fetchCalendar(login, { token, from, to, fetchImpl = fetch } = {}) {
  if (!token) throw new Error("A GitHub token is required (set GITHUB_TOKEN).");
  const res = await fetchImpl(ENDPOINT, {
    method: "POST",
    headers: {
      Authorization: `bearer ${token}`,
      "Content-Type": "application/json",
      "User-Agent": "contribution-merge",
    },
    body: JSON.stringify({ query: QUERY, variables: { login, from, to } }),
  });
  if (!res.ok) throw new Error(`GitHub API returned HTTP ${res.status} for "${login}".`);
  const body = await res.json();
  if (body.errors?.length) {
    throw new Error(`GitHub API error for "${login}": ${body.errors.map((e) => e.message).join("; ")}`);
  }
  const user = body.data?.user;
  if (!user) throw new Error(`GitHub user "${login}" was not found.`);

  const { contributionCalendar: cal, restrictedContributionsCount } = user.contributionsCollection;
  return {
    login: user.login,
    total: cal.totalContributions,
    // Private contributions GitHub reports as anonymous counts (needs the profile setting on).
    restricted: restrictedContributionsCount,
    days: cal.weeks.flatMap((w) => w.contributionDays).map((d) => ({ date: d.date, count: d.contributionCount })),
  };
}
