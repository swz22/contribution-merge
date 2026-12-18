#!/usr/bin/env node
// Builds the merged card: fetch every account, merge, check, then write
// contributions-light.svg, contributions-dark.svg and contributions.json.
// Nothing is written unless every step succeeds, so a failed run leaves the last card in place.

import { realpathSync } from "node:fs";
import { mkdir, readFile, rename, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { pathToFileURL } from "node:url";
import { parseArgs } from "node:util";
import { findProblems } from "./checks.mjs";
import { fetchCalendar } from "./github.mjs";
import { mergeCalendars } from "./merge.mjs";
import { renderPage } from "./page.mjs";
import { renderCard } from "./render.mjs";
import { rollingYearStart, sampleCalendars } from "./sample.mjs";
import { MAX_ACCOUNTS } from "./themes.mjs";

const USAGE = `Usage: contribution-merge --accounts "login=Label,login2=Label 2" [options]

  --accounts     Comma-separated login=Label pairs, in display order (env: ACCOUNTS)
  --out          Output folder (default: dist; env: OUT_DIR)
  --history      Also show this many previous calendar years (default: 0; env: HISTORY_YEARS)
  --no-animate   Draw without the fade-in animation
  --profile-url  Link back to this from the interactive page (env: PROFILE_URL)
  --sample       Use built-in sample data instead of calling GitHub (no token needed)
  --allow-empty  Don't fail when an account has no contributions
  --allow-drop   Don't fail when an account's total drops by more than half
Token: GITHUB_TOKEN (any token; no scopes needed for public data)`;

export function parseAccounts(spec) {
  const accounts = String(spec ?? "")
    .split(",")
    .map((s) => s.trim())
    .filter(Boolean)
    .map((pair) => {
      const eq = pair.indexOf("=");
      const login = (eq === -1 ? pair : pair.slice(0, eq)).trim();
      const label = (eq === -1 ? login : pair.slice(eq + 1)).trim() || login;
      if (!/^[A-Za-z0-9](?:[A-Za-z0-9-]{0,38})$/.test(login)) throw new Error(`"${login}" is not a valid GitHub username.`);
      return { login, label };
    });
  if (accounts.length === 0) throw new Error("No accounts given. Use --accounts \"login=Label,...\".");
  if (accounts.length > MAX_ACCOUNTS) throw new Error(`At most ${MAX_ACCOUNTS} accounts are supported.`);
  if (new Set(accounts.map((a) => a.label)).size !== accounts.length) throw new Error("Each account needs a different label.");
  return accounts;
}

/** Everything except argument parsing and the process exit, so tests can drive it. */
export async function build({ accounts, outDir, historyYears = 0, animate = true, profileUrl, sample = false, allowEmpty = false, allowDrop = false, token, today, fetchImpl, log = console.log }) {
  today ??= new Date().toISOString().slice(0, 10);
  const year = Number(today.slice(0, 4));
  const pastYears = Array.from({ length: historyYears }, (_, i) => year - 1 - i).filter((y) => y >= 2008);

  const load = async (from, to, seed) => {
    if (sample) {
      const cals = sampleCalendars(from ?? rollingYearStart(today), to ?? today, seed);
      return accounts.map((_, i) => ({ ...cals[i % cals.length], restricted: 0, total: cals[i % cals.length].days.reduce((a, d) => a + d.count, 0) }));
    }
    const range = from ? { from: `${from}T00:00:00Z`, to: `${to}T23:59:59Z` } : {};
    return Promise.all(accounts.map((a) => fetchCalendar(a.login, { token, fetchImpl, ...range })));
  };

  const [main, ...past] = await Promise.all([
    load(undefined, undefined, 42),
    ...pastYears.map((y, i) => load(`${y}-01-01`, `${y}-12-31`, 7 + i)),
  ]);

  const totals = accounts.map((a, i) => ({ ...a, total: main[i].total, restricted: main[i].restricted }));
  const previous = await readJson(join(outDir, "contributions.json"));
  const problems = sample ? [] : findProblems(totals, previous, { allowEmpty, allowDrop });
  if (problems.length) throw new Error(problems.join("\n"));

  const days = mergeCalendars(main);
  const history = pastYears.map((y, i) => ({ year: y, days: mergeCalendars(past[i]) }));
  const model = { days, accounts, updated: today, history, sample };

  const files = {
    "contributions-light.svg": renderCard(model, "light", { animate }),
    "contributions-dark.svg": renderCard(model, "dark", { animate }),
    // Interactive version with hover tooltips, for GitHub Pages (README images can't do this).
    "index.html": renderPage({
      title: `Contributions · ${accounts.map((a) => a.label).join(" + ")}`,
      profileUrl,
      accounts,
      light: renderCard(model, "light", { animate, interactive: true }),
      dark: renderCard(model, "dark", { animate, interactive: true }),
    }),
    ".nojekyll": "", // tells GitHub Pages to serve the files as-is
    // Keyed by label, not login, so the published data doesn't repeat usernames you chose to hide.
    "contributions.json": `${JSON.stringify(
      {
        generatedAt: today,
        accounts: totals.map(({ label, total }) => ({ label, total })),
        days: days.map((d) => ({ date: d.date, counts: d.counts })),
      },
      null,
      1,
    )}\n`,
  };

  // Write everything to temp names first, then rename, so a crash never leaves half a card.
  await mkdir(outDir, { recursive: true });
  await Promise.all(Object.entries(files).map(([name, body]) => writeFile(join(outDir, `.${name}.tmp`), body)));
  await Promise.all(Object.keys(files).map((name) => rename(join(outDir, `.${name}.tmp`), join(outDir, name))));

  for (const t of totals) {
    log(`${t.label}: ${t.total} contributions${t.restricted ? ` (${t.restricted} private)` : ""}`);
  }
  log(`Wrote ${Object.keys(files).join(", ")} to ${outDir}`);
  return { totals, files };
}

async function readJson(path) {
  try {
    return JSON.parse(await readFile(path, "utf8"));
  } catch {
    return null;
  }
}

async function main() {
  const { values } = parseArgs({
    options: {
      accounts: { type: "string" },
      out: { type: "string" },
      history: { type: "string" },
      "no-animate": { type: "boolean", default: false },
      "profile-url": { type: "string" },
      sample: { type: "boolean", default: false },
      "allow-empty": { type: "boolean", default: false },
      "allow-drop": { type: "boolean", default: false },
      help: { type: "boolean", short: "h", default: false },
    },
  });
  if (values.help) return console.log(USAGE);

  const historyYears = Number(values.history ?? process.env.HISTORY_YEARS ?? 0);
  if (!Number.isInteger(historyYears) || historyYears < 0 || historyYears > 10) throw new Error("--history must be a whole number from 0 to 10.");
  const sample = values.sample;
  await build({
    accounts: parseAccounts(values.accounts ?? process.env.ACCOUNTS ?? (sample ? "personal=Personal,work=Work" : "")),
    outDir: values.out ?? process.env.OUT_DIR ?? "dist",
    historyYears,
    animate: !values["no-animate"],
    profileUrl: values["profile-url"] ?? process.env.PROFILE_URL,
    sample,
    allowEmpty: values["allow-empty"],
    allowDrop: values["allow-drop"],
    token: process.env.GITHUB_TOKEN,
  });
}

if (process.argv[1] && import.meta.url === pathToFileURL(realpathSync(process.argv[1])).href) {
  main().catch((err) => {
    console.error(`contribution-merge: ${err.message}`);
    process.exit(1);
  });
}
