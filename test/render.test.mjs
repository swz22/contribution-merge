import assert from "node:assert/strict";
import { test } from "node:test";
import { mergeCalendars } from "../src/merge.mjs";
import { renderCard, shortDate, textWidth } from "../src/render.mjs";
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
  assert.match(svg, /<desc id="cm-desc">[^<]*Work \(DFW\)/);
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
  assert.doesNotMatch(empty, /NaN|undefined|Infinity|Busiest day|Peak week/);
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
