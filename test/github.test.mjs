import assert from "node:assert/strict";
import { test } from "node:test";
import { fetchCalendar } from "../src/github.mjs";

const reply = (status, body) => async () => ({ ok: status === 200, status, json: async () => body });

test("flattens weeks into days and keeps totals", async () => {
  const body = {
    data: {
      user: {
        login: "octo",
        contributionsCollection: {
          restrictedContributionsCount: 7,
          contributionCalendar: {
            totalContributions: 5,
            weeks: [
              { contributionDays: [{ date: "2026-01-01", weekday: 4, contributionCount: 2 }] },
              { contributionDays: [{ date: "2026-01-04", weekday: 0, contributionCount: 3 }] },
            ],
          },
        },
      },
    },
  };
  const cal = await fetchCalendar("octo", { token: "t", fetchImpl: reply(200, body) });
  assert.deepEqual(cal, {
    login: "octo",
    total: 5,
    restricted: 7,
    days: [
      { date: "2026-01-01", count: 2 },
      { date: "2026-01-04", count: 3 },
    ],
  });
});

test("sends the token and the date range", async () => {
  let sent;
  const fetchImpl = async (url, init) => {
    sent = init;
    return reply(200, { data: { user: { login: "a", contributionsCollection: { restrictedContributionsCount: 0, contributionCalendar: { totalContributions: 0, weeks: [] } } } } })();
  };
  await fetchCalendar("a", { token: "secret", from: "2025-01-01T00:00:00Z", fetchImpl });
  assert.equal(sent.headers.Authorization, "bearer secret");
  assert.equal(JSON.parse(sent.body).variables.from, "2025-01-01T00:00:00Z");
});

test("explains failures clearly", async () => {
  await assert.rejects(fetchCalendar("a", {}), /token is required/);
  await assert.rejects(fetchCalendar("a", { token: "t", fetchImpl: reply(502, {}) }), /HTTP 502/);
  await assert.rejects(
    fetchCalendar("a", { token: "t", fetchImpl: reply(200, { errors: [{ message: "rate limited" }] }) }),
    /rate limited/,
  );
  await assert.rejects(fetchCalendar("ghost", { token: "t", fetchImpl: reply(200, { data: { user: null } }) }), /not found/);
});
