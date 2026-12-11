// Draws the contribution card as a self-contained SVG (no scripts, no external fonts),
// so it renders the same inside GitHub's image proxy as it does in a browser.

import { toWeeks } from "./merge.mjs";
import { levelScale, summarize, weekTotals } from "./stats.mjs";
import { MAX_ACCOUNTS, THEMES } from "./themes.mjs";

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const WEEKDAYS = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];
const FONT = `-apple-system, BlinkMacSystemFont, 'Segoe UI', 'Noto Sans', Helvetica, Arial, sans-serif`;

// Layout (px)
const PAD = 24;
const LABEL_W = 30; // weekday labels left of the grid
const CELL = 11;
const STEP = 14; // cell + 3px gap
const MINI_CELL = 8;
const MINI_STEP = 10;
const BAR_H = 48;

export const fmt = (n) => n.toLocaleString("en-US");
const esc = (s) => String(s).replace(/[<>&"']/g, (c) => `&#${c.charCodeAt(0)};`);
const plural = (n, word) => `${fmt(n)} ${word}${n === 1 ? "" : "s"}`;
const pct = (part, whole) => (whole ? Math.round((part / whole) * 100) : 0);

export function shortDate(iso, withYear = false) {
  const d = new Date(`${iso}T00:00:00Z`);
  return `${MONTHS[d.getUTCMonth()]} ${d.getUTCDate()}${withYear ? `, ${d.getUTCFullYear()}` : ""}`;
}

/** Rough text width for system sans; good enough to lay out legends without overlap. */
export function textWidth(s, size) {
  let w = 0;
  for (const ch of String(s)) {
    if ("il.,:;'|!() ".includes(ch)) w += 0.3;
    else if ("mwMW@".includes(ch)) w += 0.85;
    else if (/[A-Z]/.test(ch)) w += 0.68;
    else if (/[0-9]/.test(ch)) w += 0.6;
    else w += 0.54;
  }
  return w * size;
}

/**
 * @param {object} model
 * @param {{date,weekday,counts,total}[]} model.days     last 12 months, merged
 * @param {{label: string}[]} model.accounts             display order = color order
 * @param {string} model.updated                         YYYY-MM-DD
 * @param {{year: number, days: object[]}[]} [model.history] optional past calendar years
 * @param {boolean} [model.sample]                       stamps "Sample data" on the card
 * @param {"light"|"dark"} themeName
 * @param {{animate?: boolean}} [opts]
 */
export function renderCard(model, themeName, { animate = true } = {}) {
  const T = THEMES[themeName];
  if (!T) throw new Error(`Unknown theme "${themeName}". Use one of: ${Object.keys(THEMES).join(", ")}.`);
  const { days, accounts, updated, history = [], sample = false } = model;
  if (accounts.length > MAX_ACCOUNTS) throw new Error(`At most ${MAX_ACCOUNTS} accounts are supported.`);
  const color = (i) => T.accounts[i];

  const S = summarize(days);
  const weeks = toWeeks(days);
  // One shading scale across everything shown, so past years compare fairly.
  const level = levelScale([...days, ...history.flatMap((h) => h.days)].map((d) => d.total));

  const gridX = PAD + LABEL_W;
  const W = gridX + weeks.length * STEP - 3 + PAD;
  const out = [];
  const text = (x, y, s, cls, anchor = "start") =>
    out.push(`<text x="${r(x)}" y="${r(y)}" class="${cls}"${anchor === "start" ? "" : ` text-anchor="${anchor}"`}>${esc(s)}</text>`);
  const rect = (x, y, w, h, fill, extra = "") =>
    out.push(`<rect x="${r(x)}" y="${r(y)}" width="${r(w)}" height="${r(h)}" fill="${fill}"${extra}/>`);
  const fade = (i) => (animate ? ` class="f" style="animation-delay:${i * 14}ms"` : "");

  let y = PAD;

  // ---- Header: total, subtitle, account legend ----
  text(PAD, y + 16, `${plural(S.total, "contribution")} in the last year`, "title");
  const across = accounts.length > 1 ? ` across ${accounts.length} accounts` : "";
  text(PAD, y + 34, `${plural(S.activeDays, "active day")}${across}`, "muted");
  // Legend: swatch then label, left to right. Widths are estimated generously (x1.12) so a
  // short estimate only adds spacing; it can never make a label overlap the next swatch.
  const legendW = accounts.map((a) => 14 + textWidth(a.label, 12) * 1.12);
  let lx = W - PAD - legendW.reduce((a, b) => a + b, 0) - 16 * (accounts.length - 1);
  accounts.forEach((a, i) => {
    rect(lx, y + 7, 10, 10, color(i), ` rx="2"`);
    text(lx + 14, y + 16, a.label, "muted");
    lx += legendW[i] + 16;
  });
  y += 58;

  // ---- Month labels ----
  let lastLabelX = -Infinity;
  weeks.forEach((wk, i) => {
    const first = wk.find((d) => d.date.endsWith("-01")) ?? (i === 0 && wk[0].weekday === 0 ? wk[0] : null);
    if (!first) return;
    const x = gridX + i * STEP;
    if (x - lastLabelX < 30) return;
    text(x, y, MONTHS[Number(first.date.slice(5, 7)) - 1], "small");
    lastLabelX = x;
  });
  y += 8;

  // ---- Day grid (row = real weekday, so a partial first week lines up) ----
  [1, 3, 5].forEach((wd) => text(PAD, y + wd * STEP + 9, WEEKDAYS[wd].slice(0, 3), "small"));
  const cellAt = (d, weekIdx) => [gridX + weekIdx * STEP, y + d.weekday * STEP];
  weeks.forEach((wk, i) => {
    out.push(`<g${fade(i)}>`);
    for (const d of wk) {
      const [x, cy] = cellAt(d, i);
      rect(x, cy, CELL, CELL, T.levels[level(d.total)], ` rx="2" stroke="${T.cellStroke}"`);
    }
    out.push("</g>");
  });
  if (S.busiest) {
    const wi = weeks.findIndex((wk) => wk.includes(S.busiest));
    const [x, cy] = cellAt(S.busiest, wi);
    rect(x - 2.5, cy - 2.5, CELL + 5, CELL + 5, "none", ` rx="3.5" stroke="${T.ink}" stroke-width="1.5"`);
  }
  y += 7 * STEP + 12;

  // ---- Caption row: busiest day + Less/More key ----
  if (S.busiest) {
    const split = accounts.length > 1 ? ` (${S.busiest.counts.map((n, i) => `${n} ${accounts[i].label}`).join(", ")})` : "";
    text(PAD, y + 9, `Busiest day (ringed): ${shortDate(S.busiest.date)} · ${plural(S.busiest.total, "contribution")}${split}`, "small");
  }
  let kx = W - PAD - textWidth("More", 11);
  text(kx, y + 9, "More", "small");
  for (let l = 4; l >= 0; l--) {
    kx -= STEP;
    rect(kx, y, CELL, CELL, T.levels[l], ` rx="2" stroke="${T.cellStroke}"`);
  }
  text(kx - 5, y + 9, "Less", "small", "end");
  y += 30;

  // ---- Weekly bars by account, sharing the grid's columns ----
  out.push(`<line x1="${PAD}" x2="${W - PAD}" y1="${y}" y2="${y}" stroke="${T.hairline}"/>`);
  y += 26;
  text(PAD, y, "Each week, by account", "label");
  y += 12;
  const wt = weekTotals(weeks);
  const maxWeek = Math.max(1, ...wt.map((w) => w.total));
  const peakIdx = wt.findIndex((w) => w.total === maxWeek);
  const labelBand = 18;
  const base = y + labelBand + BAR_H;
  wt.forEach((w, i) => {
    const x = gridX + i * STEP;
    let top = base;
    out.push(`<g${fade(i)}>`);
    const segs = w.counts.map((n, a) => ({ a, h: (n / maxWeek) * BAR_H })).filter((s) => s.h >= 1);
    segs.forEach((s, k) => {
      const last = k === segs.length - 1;
      const h = Math.max(1, s.h - (k > 0 ? 2 : 0)); // 2px surface gap between stacked segments
      top -= s.h;
      // The gap sits at the bottom of each upper segment, between it and the one below.
      out.push(`<path d="${barPath(x, top, CELL, h, last ? 2 : 0)}" fill="${color(s.a)}"/>`);
    });
    out.push("</g>");
  });
  out.push(`<line x1="${gridX}" x2="${W - PAD}" y1="${base + 0.5}" y2="${base + 0.5}" stroke="${T.hairline}"/>`);
  if (wt[peakIdx]?.total > 0) {
    const peak = wt[peakIdx];
    const parts = accounts.length > 1 ? ` (${peak.counts.map((n, i) => `${n} ${accounts[i].label}`).join(", ")})` : "";
    const label = `Peak week of ${shortDate(weeks[peakIdx][0].date)}: ${fmt(peak.total)}${parts}`;
    const cx = gridX + peakIdx * STEP + CELL / 2;
    const half = textWidth(label, 11) / 2;
    const lxClamped = Math.min(Math.max(cx, gridX + half), W - PAD - half);
    text(lxClamped, y + 11, label, "small", "middle");
  }
  y = base + 26;

  // ---- Stat tiles ----
  const tiles = [
    { units: 1, label: "Total", value: fmt(S.total), sub: "last 12 months" },
    { units: 2, split: true },
    { units: 1, label: "Longest streak", value: plural(S.longest.length, "day"), sub: S.longest.length ? `${shortDate(S.longest.start)} – ${shortDate(S.longest.end)}` : "no activity yet" },
    { units: 1, label: "Current streak", value: plural(S.current.length, "day"), sub: S.current.length ? `since ${shortDate(S.current.start)}` : "starts with your next commit" },
    { units: 1, label: "Most active", value: S.topWeekday === null ? "—" : `${WEEKDAYS[S.topWeekday]}s`, sub: "by total contributions" },
  ];
  if (accounts.length < 2) tiles.splice(1, 1);
  const GAP = 8;
  const unitCount = tiles.reduce((a, t) => a + t.units, 0);
  const unit = (W - 2 * PAD - GAP * (unitCount - 1)) / unitCount;
  const TILE_H = 70;
  let tx = PAD;
  for (const tile of tiles) {
    const tw = unit * tile.units + GAP * (tile.units - 1);
    rect(tx, y, tw, TILE_H, T.tile, ` rx="6" stroke="${T.hairline}"`);
    if (tile.split) splitTile(tx, y, tw);
    else {
      text(tx + 12, y + 21, tile.label, "small");
      text(tx + 12, y + 44, tile.value, "value");
      text(tx + 12, y + 59, tile.sub, "tiny");
    }
    tx += tw + GAP;
  }
  y += TILE_H;

  function splitTile(x0, y0, tw) {
    const col = (tw - 24) / accounts.length;
    accounts.forEach((a, i) => {
      const x = x0 + 12 + i * col;
      rect(x, y0 + 13, 9, 9, color(i), ` rx="2"`);
      text(x + 14, y0 + 21, a.label, "small");
      text(x, y0 + 44, fmt(S.perAccount[i]), "value");
      text(x + textWidth(fmt(S.perAccount[i]), 18) + 6, y0 + 44, `${pct(S.perAccount[i], S.total)}%`, "small");
    });
    // Share bar: one segment per account, 2px surface gaps between them.
    const barW = tw - 24;
    const live = S.perAccount.map((n, i) => ({ i, n })).filter((s) => s.n > 0);
    const usable = barW - 2 * Math.max(0, live.length - 1);
    let bx = x0 + 12;
    if (live.length === 0) rect(bx, y0 + 54, barW, 6, T.hairline, ` rx="3"`);
    live.forEach((s) => {
      const w = Math.max(2, (s.n / S.total) * usable);
      rect(bx, y0 + 54, w, 6, color(s.i), ` rx="3"`);
      bx += w + 2;
    });
  }

  // ---- Optional past years: compact strips ----
  if (history.length) {
    y += 26;
    text(PAD, y, "Previous years", "label");
    y += 14;
    for (const h of history) {
      const hs = summarize(h.days);
      const hw = toWeeks(h.days);
      text(PAD, y + 4 * MINI_STEP, String(h.year), "small");
      hw.forEach((wk, i) => {
        for (const d of wk) rect(gridX + i * MINI_STEP, y + d.weekday * MINI_STEP, MINI_CELL, MINI_CELL, T.levels[level(d.total)], ` rx="1.5"`);
      });
      const sx = gridX + 53 * MINI_STEP + 18;
      const sw = W - PAD - sx;
      text(sx, y + 22, fmt(hs.total), "value");
      text(sx + textWidth(fmt(hs.total), 18) + 6, y + 22, "contributions", "small");
      let bx = sx;
      const live = hs.perAccount.map((n, i) => ({ i, n })).filter((s) => s.n > 0);
      const usable = sw - 2 * Math.max(0, live.length - 1);
      live.forEach((s) => {
        const w = Math.max(2, (s.n / hs.total) * usable);
        rect(bx, y + 34, w, 6, color(s.i), ` rx="3"`);
        bx += w + 2;
      });
      text(sx, y + 56, hs.perAccount.map((n, i) => `${accounts[i].label} ${pct(n, hs.total)}%`).join(" · "), "tiny");
      y += 7 * MINI_STEP + 14;
    }
    y -= 14;
  }

  // ---- Footer ----
  y += 28;
  text(PAD, y, `Updated ${shortDate(updated, true)} · private contributions appear as daily counts only`, "tiny");
  if (sample) text(W - PAD, y, "SAMPLE DATA", "tiny", "end");
  const H = y + PAD - 4;

  const summary =
    `${plural(S.total, "contribution")} in the last year` +
    (accounts.length > 1 ? `: ${accounts.map((a, i) => `${fmt(S.perAccount[i])} ${a.label}`).join(", ")}` : "") +
    `. Longest streak ${plural(S.longest.length, "day")}.`;

  return `<svg xmlns="http://www.w3.org/2000/svg" width="${r(W)}" height="${r(H)}" viewBox="0 0 ${r(W)} ${r(H)}" role="img" aria-labelledby="cm-title cm-desc">
<title id="cm-title">Merged GitHub contributions</title>
<desc id="cm-desc">${esc(summary)}</desc>
<style>
text { font-family: ${FONT}; }
.title { font-size: 17px; font-weight: 600; fill: ${T.ink}; }
.label { font-size: 12px; font-weight: 600; fill: ${T.ink}; }
.value { font-size: 18px; font-weight: 600; fill: ${T.ink}; }
.muted { font-size: 12px; fill: ${T.muted}; }
.small { font-size: 11px; fill: ${T.muted}; }
.tiny { font-size: 10px; fill: ${T.muted}; }${animate ? `
.f { animation: cm-in 600ms ease-out both; }
@keyframes cm-in { from { opacity: 0.3; } to { opacity: 1; } }
@media (prefers-reduced-motion: reduce) { .f { animation: none; } }` : ""}
</style>
<rect x="0.5" y="0.5" width="${r(W - 1)}" height="${r(H - 1)}" rx="10" fill="${T.surface}" stroke="${T.hairline}"/>
${out.join("\n")}
</svg>
`;
}

// Rounded data end (top), square baseline.
function barPath(x, y, w, h, radius) {
  const rr = Math.min(radius, h, w / 2);
  return `M${r(x)},${r(y + h)}V${r(y + rr)}Q${r(x)},${r(y)} ${r(x + rr)},${r(y)}H${r(x + w - rr)}Q${r(x + w)},${r(y)} ${r(x + w)},${r(y + rr)}V${r(y + h)}Z`;
}

function r(n) {
  return Math.round(n * 100) / 100;
}
