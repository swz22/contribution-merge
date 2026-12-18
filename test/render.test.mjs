import assert from "node:assert/strict";
import { test } from "node:test";
import { mergeCalendars } from "../src/merge.mjs";
import { dayTip, fit, niceAxis, ordinal, renderCard, shortDate, textWidth, weekTip } from "../src/render.mjs";
import { rollingYearStart, sampleCalendars } from "../src/sample.mjs";

const today = "2026-12-11";
const accounts = [{ label: "Personal" }, { label: "Work (DFW)" }];
const days = mergeCalendars(sampleCalendars(rollingYearStart(today), today));
const model = { days, accounts, updated: today };

const count = (svg, re) => (svg.match(re) ?? []).length;

test("draws one cell per day plus the five-step key, in both themes", () => {
  for (const theme of ["light", "dark"]) {
    const svg = renderCard(model, theme);
    assert.match(svg, /^<svg [^>]*viewBox="0 0 [\d.]+ [\d.]+"/);
    assert.equal(count(svg, /<rect [^>]*rx="2" stroke=/g), days.length + 5);
    assert.doesNotMatch(svg, /NaN|undefined|Infinity/);
  }
});

test("headline and accessible summary carry the real totals", () => {
  const svg = renderCard(model, "light");
  const total = days.reduce((a, d) => a + d.total, 0).toLocaleString("en-US");
  assert.match(svg, new RegExp(`>${total} contributions in the last year<`));
  assert.match(svg, /<desc id="cm-desc-light">[^<]*Work \(DFW\)/);
  assert.match(svg, />Updated Dec 11, 2026</);
  assert.doesNotMatch(svg, /Busiest day|daily counts only/);
});

test("labels are escaped", () => {
  const svg = renderCard({ ...model, accounts: [{ label: "A & <B>" }, { label: "W" }] }, "light");
  assert.match(svg, /A &#38; &#60;B&#62;/);
  assert.doesNotMatch(svg, /A & <B>/);
});

test("sample stamp only appears for sample data", () => {
  assert.match(renderCard({ ...model, sample: true }, "light"), /SAMPLE DATA/);
  assert.doesNotMatch(renderCard(model, "light"), /SAMPLE DATA/);
});

test("animation can be turned off", () => {
  assert.match(renderCard(model, "light"), /@keyframes/);
  assert.doesNotMatch(renderCard(model, "light", { animate: false }), /@keyframes|class="f"/);
});

test("copes with a single account and with no activity at all", () => {
  const one = renderCard({ ...model, accounts: [{ label: "Me" }], days: days.map((d) => ({ ...d, counts: [d.total] })) }, "dark");
  assert.doesNotMatch(one, /NaN|undefined/);
  const empty = renderCard({ ...model, days: days.map((d) => ({ ...d, counts: [0, 0], total: 0 })) }, "light");
  assert.match(empty, />0 contributions in the last year</);
  assert.doesNotMatch(empty, /NaN|undefined|Infinity|Peak:/);
});

test("renders previous years as compact strips", () => {
  const history = [{ year: 2025, days: mergeCalendars(sampleCalendars("2025-01-01", "2025-12-31", 7)) }];
  const svg = renderCard({ ...model, history }, "light");
  assert.match(svg, />Previous years</);
  assert.match(svg, />2025</);
});

test("rejects unknown themes and too many accounts", () => {
  assert.throws(() => renderCard(model, "neon"), /Unknown theme/);
  const five = Array.from({ length: 5 }, (_, i) => ({ label: `A${i}` }));
  assert.throws(() => renderCard({ ...model, accounts: five }, "light"), /At most 4/);
});

test("helpers", () => {
  assert.equal(shortDate("2026-03-10"), "Mar 10");
  assert.equal(shortDate("2026-12-11", true), "Dec 11, 2026");
  assert.ok(textWidth("Work (DFW)", 12) > textWidth("Work", 12));
});

test("past years: singular wording and no 0% shares", () => {
  const one = mergeCalendars([
    { days: [{ date: "2024-03-01", count: 1 }, { date: "2024-12-31", count: 0 }] },
    { days: [] },
  ]);
  const svg = renderCard({ ...model, history: [{ year: 2024, days: one }] }, "light");
  assert.match(svg, />contribution</);
  assert.match(svg, />Personal 100%</);
  assert.doesNotMatch(svg, /All Personal|Work \(DFW\) 0%/);
});

test("long text is shortened to fit", () => {
  assert.equal(fit("short", 10, 200), "short");
  const cut = fit("a much longer sentence than the tile allows", 10, 80);
  assert.ok(cut.endsWith("…") && textWidth(cut, 10) <= 80);
});

test("a crowded leftover month label gives way to the real month", () => {
  // Grid starting Sun Dec 28: "Dec" (col 0) would crowd "Jan" (col 1), so only Jan shows.
  const d = mergeCalendars([{ days: [{ date: "2025-12-28", count: 1 }, { date: "2026-02-10", count: 1 }] }]);
  const svg = renderCard({ days: d, accounts: [{ label: "Me" }], updated: "2026-02-10" }, "light");
  assert.match(svg, />Jan</);
  assert.doesNotMatch(svg, />Dec</);
});

test("current streak tile shows the last active day when the streak is broken", () => {
  const d = mergeCalendars([{ days: [{ date: "2026-12-01", count: 3 }, { date: "2026-12-14", count: 0 }] }]);
  const svg = renderCard({ days: d, accounts: [{ label: "Me" }], updated: "2026-12-14" }, "light");
  assert.match(svg, />last active Dec 1</);
});

test("a long weekday name shrinks instead of being cut off", () => {
  // 2026-12-02 is a Wednesday.
  const d = mergeCalendars([
    { days: [{ date: "2026-12-02", count: 5 }, { date: "2026-12-03", count: 0 }] },
    { days: [{ date: "2026-12-02", count: 1 }] },
  ]);
  const svg = renderCard({ days: d, accounts, updated: "2026-12-03" }, "light");
  assert.match(svg, /class="value-sm">Wednesdays</);
});

test("hover text reads like GitHub's", () => {
  assert.deepEqual([1, 2, 3, 4, 11, 12, 13, 21, 22, 23, 28, 31].map(ordinal), ["1st", "2nd", "3rd", "4th", "11th", "12th", "13th", "21st", "22nd", "23rd", "28th", "31st"]);
  const day = (counts) => ({ date: "2026-08-28", counts, total: counts.reduce((a, b) => a + b, 0) });
  assert.equal(dayTip(day([0, 0])), "No contributions on August 28th");
  assert.equal(dayTip(day([1, 0])), "1 contribution on August 28th");
  assert.equal(dayTip(day([3, 9])), "12 contributions on August 28th");
  assert.equal(weekTip("2026-12-06", { counts: [13, 47], total: 60 }), "Week of Dec 6: 60 contributions");
  assert.equal(weekTip("2026-12-06", { counts: [0, 0], total: 0 }), "Week of Dec 6: no contributions");
});

test("interactive cards carry hover text on every day and week; images don't", () => {
  const svg = renderCard(model, "dark", { interactive: true });
  assert.equal(count(svg, /class="hc" data-tip="/g), days.length);
  assert.equal(count(svg, /class="hw" data-tip="/g), Math.ceil((days.length + days[0].weekday) / 7));
  assert.match(svg, /<g data-grid tabindex="0"/);
  assert.match(svg, /data-tip="No contributions on |data-tip="\d/);
  const plain = renderCard(model, "dark");
  assert.doesNotMatch(plain, /data-tip|data-grid|tabindex/);
});

test("hover text is escaped", () => {
  const svg = renderCard({ ...model, accounts: [{ label: "A&B" }, { label: "<W>" }] }, "light", { interactive: true });
  assert.doesNotMatch(svg, /data-tip="[^"]*[<&][^#]/);
});

test("each card's styles only apply inside that card", () => {
  const svg = renderCard(model, "dark", { interactive: true });
  const css = svg.slice(svg.indexOf("<style>") + 7, svg.indexOf("</style>"));
  assert.match(svg, /<svg [^>]*class="cm-dark"/);
  for (const line of css.trim().split("\n")) {
    if (line.startsWith("@")) continue;
    for (const sel of line.slice(0, line.indexOf("{")).split(",")) assert.match(sel.trim(), /^\.cm-dark /, line);
  }
  assert.match(css, /font-family: -apple-system, BlinkMacSystemFont/);
});

test("the weekly chart scale uses round numbers", () => {
  assert.deepEqual(niceAxis(60), { step: 30, top: 60 });
  assert.deepEqual(niceAxis(82), { step: 50, top: 100 });
  assert.deepEqual(niceAxis(7), { step: 4, top: 8 });
  assert.deepEqual(niceAxis(5), { step: 3, top: 6 });
  assert.deepEqual(niceAxis(1), { step: 1, top: 2 });
  assert.deepEqual(niceAxis(0), { step: 1, top: 2 });
  assert.deepEqual(niceAxis(1300), { step: 800, top: 1600 });
});

test("weekly chart: title, peak lines, scale and month labels", () => {
  const svg = renderCard(model, "light");
  assert.match(svg, />Weekly contributions by account</);
  assert.match(svg, />Peak: Week of [A-Z][a-z]{2} \d+ · [\d,]+ contributions</);
  assert.doesNotMatch(svg, />\d+ Personal</, "no split line under the peak");
  assert.equal(count(svg, />Jun</g), 2, "months appear above the grid and under the bars");
  assert.match(svg, /class="tiny" text-anchor="end">0</);
  // The account key appears once, beside the chart title, not in the card header.
  assert.equal(count(svg, />Work \(DFW\)<\/text>/g), 2, "chart key + split tile only");
});

test("weekly bars carry their numbers, without zeros or overlaps", () => {
  const start = "2026-01-04"; // a Sunday
  const daysFor = (weekly) => mergeCalendars([{ days: weekly.map((n, w) => ({ date: new Date(Date.parse(`${start}T00:00:00Z`) + w * 7 * 86_400_000).toISOString().slice(0, 10), count: n })) }]);
  const labels = (svg) => [...svg.matchAll(/class="(?:bar-num|value-tiny)" text-anchor="middle">([\d,]+)</g)].map((m) => m[1]);
  // Small numbers all fit, and the empty week gets no "0".
  assert.deepEqual(labels(renderCard({ days: daysFor([5, 0, 12, 60]), accounts: [{ label: "Me" }], updated: "2026-02-01" }, "light")).sort(), ["12", "5", "60"]);
  // Wide neighbors can't both fit: the bigger one keeps its label.
  const wide = labels(renderCard({ days: daysFor([1200, 1300, 1100]), accounts: [{ label: "Me" }], updated: "2026-02-01" }, "light"));
  assert.ok(wide.includes("1,300") && !wide.includes("1,200"));
  assert.match(renderCard({ days: daysFor([5, 60]), accounts: [{ label: "Me" }], updated: "2026-02-01" }, "light"), /class="value-tiny" text-anchor="middle">60</);
});

test("a tiny week still gets a visible bar", () => {
  const d = mergeCalendars([{ days: [{ date: "2026-01-04", count: 1 }, { date: "2026-01-11", count: 500 }] }]);
  const svg = renderCard({ days: d, accounts: [{ label: "Me" }], updated: "2026-01-17" }, "light");
  // Bar paths run from the baseline (M x,bottom) up to the rounded top (Q x,top …).
  const bars = [...svg.matchAll(/<path d="M[\d.]+,([\d.]+)V[\d.]+Q[\d.]+,([\d.]+)/g)].map((m) => Number(m[1]) - Number(m[2]));
  assert.equal(bars.length, 2);
  assert.ok(Math.min(...bars) >= 1.9, `smallest bar is ${Math.min(...bars)}px`);
});

test("hover details carry each account's count separately, never in parentheses", () => {
  const svg = renderCard(model, "dark", { interactive: true });
  assert.doesNotMatch(svg, /data-tip="[^"]*\(/, "no parentheses in hover headlines");
  assert.match(svg, /data-tip="\d[^"]*" data-split="\d+,\d+"/);
  assert.doesNotMatch(svg, /data-tip="No contributions[^"]*" data-split/, "empty days have no split");
  const one = renderCard({ ...model, accounts: [{ label: "Me" }], days: days.map((d) => ({ ...d, counts: [d.total] })) }, "dark", { interactive: true });
  assert.doesNotMatch(one, /data-split/, "single-account cards have no split line");
});
