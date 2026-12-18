import assert from "node:assert/strict";
import { mkdtemp, readFile, readdir, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import { findProblems } from "../src/checks.mjs";
import { build, parseAccounts } from "../src/cli.mjs";

const accounts = [{ login: "me", label: "Personal" }, { login: "me-work", label: "Work (DFW)" }];
const quiet = () => {};

// Fake GitHub: each login gets a fixed daily count over three days.
const fakeGitHub = (perDay) => async (_url, init) => {
  const { login } = JSON.parse(init.body).variables;
  const n = perDay[login];
  if (n === undefined) return { ok: false, status: 502, json: async () => ({}) };
  const days = ["2026-12-09", "2026-12-10", "2026-12-11"].map((date, i) => ({ date, weekday: (3 + i) % 7, contributionCount: n }));
  return {
    ok: true,
    status: 200,
    json: async () => ({ data: { user: { login, contributionsCollection: { restrictedContributionsCount: n, contributionCalendar: { totalContributions: n * 3, weeks: [{ contributionDays: days }] } } } } }),
  };
};
const run = (outDir, perDay, extra = {}) =>
  build({ accounts, outDir, token: "t", today: "2026-12-11", fetchImpl: fakeGitHub(perDay), log: quiet, ...extra });

test("parses account pairs", () => {
  assert.deepEqual(parseAccounts(" me=Personal , me-work=Work (DFW) "), accounts);
  assert.deepEqual(parseAccounts("solo"), [{ login: "solo", label: "solo" }]);
  assert.throws(() => parseAccounts(""), /No accounts/);
  assert.throws(() => parseAccounts("bad name=X"), /not a valid GitHub username/);
  assert.throws(() => parseAccounts("a=Same,b=Same"), /different label/);
  assert.throws(() => parseAccounts("a,b,c,d,e"), /At most 4/);
});

test("writes both cards and the data file", async () => {
  const dir = await mkdtemp(join(tmpdir(), "cm-"));
  await run(dir, { me: 2, "me-work": 5 });
  assert.deepEqual((await readdir(dir)).sort(), [".nojekyll", "contributions-dark.svg", "contributions-light.svg", "contributions.json", "index.html"]);
  const data = JSON.parse(await readFile(join(dir, "contributions.json"), "utf8"));
  assert.deepEqual(data.accounts, [{ label: "Personal", total: 6 }, { label: "Work (DFW)", total: 15 }]);
  assert.deepEqual(data.days[0], { date: "2026-12-09", counts: [2, 5] });
  assert.doesNotMatch(JSON.stringify(data), /me-work/); // usernames aren't published
});

test("a failed fetch leaves the previous card untouched", async () => {
  const dir = await mkdtemp(join(tmpdir(), "cm-"));
  await writeFile(join(dir, "contributions-light.svg"), "OLD");
  await assert.rejects(run(dir, { me: 2 }), /HTTP 502/);
  assert.equal(await readFile(join(dir, "contributions-light.svg"), "utf8"), "OLD");
});

test("refuses to publish an empty or collapsed account", async () => {
  const dir = await mkdtemp(join(tmpdir(), "cm-"));
  await assert.rejects(run(dir, { me: 2, "me-work": 0 }), /me-work.*private contributions/s);
  await run(dir, { me: 2, "me-work": 0 }, { allowEmpty: true }); // explicit override works

  await run(dir, { me: 10, "me-work": 10 });
  await assert.rejects(run(dir, { me: 10, "me-work": 3 }), /dropped from 30 to 9/);
  await run(dir, { me: 10, "me-work": 3 }, { allowDrop: true });
});

test("check rules", () => {
  const now = [{ login: "w", label: "Work", total: 40 }];
  assert.deepEqual(findProblems(now, { accounts: [{ label: "Work", total: 60 }] }), []);
  assert.equal(findProblems(now, { accounts: [{ label: "Work", total: 100 }] }).length, 1);
  assert.deepEqual(findProblems([{ login: "w", label: "Work", total: 5 }], { accounts: [{ label: "Work", total: 15 }] }), []); // tiny numbers are noise
  assert.deepEqual(findProblems(now, null), []);
});

test("sample mode needs no token and fetches nothing", async () => {
  const dir = await mkdtemp(join(tmpdir(), "cm-"));
  const { files } = await build({ accounts, outDir: dir, sample: true, today: "2026-12-11", historyYears: 1, log: quiet, fetchImpl: () => assert.fail("fetched") });
  assert.match(files["contributions-light.svg"], /SAMPLE DATA/);
  assert.match(files["contributions-light.svg"], />2025</);
});

test("the page has both themes, tooltips and a link back to the profile", async () => {
  const dir = await mkdtemp(join(tmpdir(), "cm-"));
  await run(dir, { me: 2, "me-work": 5 }, { profileUrl: "https://github.com/me" });
  const html = await readFile(join(dir, "index.html"), "utf8");
  assert.match(html, /^<!doctype html>/);
  assert.match(html, /class="card-light"><svg/);
  assert.match(html, /class="card-dark"><svg/);
  assert.match(html, /data-tip="7 contributions on December 9th" data-split="2,5"/);
  assert.match(html, /<script type="application\/json" id="cm-accounts">\[\{"label":"Personal","color":"#[0-9a-f]{6}"\},\{"label":"Work \(DFW\)"/);
  assert.match(html, /<a href="https:\/\/github.com\/me">/);
  const ids = [...html.matchAll(/ id="([^"]+)"/g)].map((m) => m[1]);
  assert.equal(new Set(ids).size, ids.length, "ids must be unique on the page");
  // The README images stay plain pictures.
  assert.doesNotMatch(await readFile(join(dir, "contributions-light.svg"), "utf8"), /data-tip/);
});
