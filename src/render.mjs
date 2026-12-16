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
const BAR_H = 56;

export const fmt = (n) => n.toLocaleString("en-US");
const esc = (s) => String(s).replace(/[<>&"']/g, (c) => `&#${c.charCodeAt(0)};`);
const plural = (n, word) => `${fmt(n)} ${word}${n === 1 ? "" : "s"}`;
const pct = (part, whole) => (whole ? Math.round((part / whole) * 100) : 0);

/** "(9 Personal, 73 Work)", "(all Personal)" or "" — accounts with zero are left out. */
export function splitNote(counts, accounts) {
  if (accounts.length < 2) return "";
  const live = counts.map((n, i) => ({ n, label: accounts[i].label })).filter((p) => p.n > 0);
  if (live.length === 0) return "";
  if (live.length === 1) return ` (all ${live[0].label})`;
  return ` (${live.map((p) => `${fmt(p.n)} ${p.label}`).join(", ")})`;
}

const MONTHS_LONG = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];

/** 1st, 2nd, 3rd, 4th … 11th, 12th, 13th … 21st, 22nd. */
export function ordinal(n) {
  const tens = n % 100;
  if (tens >= 11 && tens <= 13) return `${n}th`;
  return `${n}${{ 1: "st", 2: "nd", 3: "rd" }[n % 10] ?? "th"}`;
}

/** GitHub-style hover text: "29 contributions on August 28th (all Personal)." */
export function dayTip(day, accounts) {
  const d = new Date(`${day.date}T00:00:00Z`);
  const when = `${MONTHS_LONG[d.getUTCMonth()]} ${ordinal(d.getUTCDate())}`;
  if (day.total === 0) return `No contributions on ${when}.`;
  return `${plural(day.total, "contribution")} on ${when}${splitNote(day.counts, accounts)}.`;
}

/** Hover text for a weekly bar: "Week of Dec 6: 60 contributions (13 Personal, 47 Work)." */
export function weekTip(firstDate, week, accounts) {
  if (week.total === 0) return `Week of ${shortDate(firstDate)}: no contributions.`;
  return `Week of ${shortDate(firstDate)}: ${plural(week.total, "contribution")}${splitNote(week.counts, accounts)}.`;
}

export function shortDate(iso, withYear = false) {
  const d = new Date(`${iso}T00:00:00Z`);
  return `${MONTHS[d.getUTCMonth()]} ${d.getUTCDate()}${withYear ? `, ${d.getUTCFullYear()}` : ""}`;
}

/** Shortens text with an ellipsis so it fits `room` px at `size`. */
export function fit(s, size, room) {
  s = String(s);
  if (textWidth(s, size) <= room) return s;
  while (s.length > 1 && textWidth(`${s}…`, size) > room) s = s.slice(0, -1);
  return `${s.trimEnd()}…`;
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
 * @param {{animate?: boolean, interactive?: boolean}} [opts] `interactive` adds hover text
 *   (data-tip) to squares and weekly bars, for the web page; images on GitHub can't use it.
 */
export function renderCard(model, themeName, { animate = true, interactive = false } = {}) {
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
  // Never narrower than a full year (53 columns), so tiles keep their room on short ranges.
  const W = gridX + Math.max(53, weeks.length) * STEP - 3 + PAD;
  const out = [];
  const text = (x, y, s, cls, anchor = "start") =>
    out.push(`<text x="${r(x)}" y="${r(y)}" class="${cls}"${anchor === "start" ? "" : ` text-anchor="${anchor}"`}>${esc(s)}</text>`);
  const rect = (x, y, w, h, fill, extra = "") =>
    out.push(`<rect x="${r(x)}" y="${r(y)}" width="${r(w)}" height="${r(h)}" fill="${fill}"${extra}/>`);
  const fade = (i) => (animate ? ` class="f" style="animation-delay:${i * 14}ms"` : "");

  let y = PAD;

  // Account key: swatch then label, right-aligned. Widths are estimated generously (x1.12) so a
  // short estimate only adds spacing; it can never make a label overlap the next swatch.
  function legend(swatchY, textY, cls, size) {
    const widths = accounts.map((a) => 14 + textWidth(a.label, size) * 1.12);
    let lx = W - PAD - widths.reduce((a, b) => a + b, 0) - 16 * (accounts.length - 1);
    accounts.forEach((a, i) => {
      rect(lx, swatchY, size - 2, size - 2, color(i), ` rx="2"`);
      text(lx + size + 2, textY, a.label, cls);
      lx += widths[i] + 16;
    });
  }

  // ---- Header: total, subtitle, account legend ----
  text(PAD, y + 16, `${plural(S.total, "contribution")} in the last year`, "title");
  const across = accounts.length > 1 ? ` across ${accounts.length} accounts` : "";
  text(PAD, y + 34, `${plural(S.activeDays, "active day")}${across}`, "muted");
  legend(y + 7, y + 16, "muted", 12);
  y += 58;

  // ---- Month labels ----
  const months = [];
  weeks.forEach((wk, i) => {
    const first = wk.find((d) => d.date.endsWith("-01")) ?? (i === 0 && wk[0].weekday === 0 ? wk[0] : null);
    if (!first) return;
    const label = { x: gridX + i * STEP, name: MONTHS[Number(first.date.slice(5, 7)) - 1] };
    // Too close to the previous label: the earlier one is a leftover partial month, so drop it.
    if (months.length && label.x - months.at(-1).x < 30) months.pop();
    months.push(label);
  });
  for (const m of months) text(m.x, y, m.name, "small");
  y += 8;

  // ---- Day grid (row = real weekday, so a partial first week lines up) ----
  [1, 3, 5].forEach((wd) => text(PAD, y + wd * STEP + 9, WEEKDAYS[wd].slice(0, 3), "small"));
  const cellAt = (d, weekIdx) => [gridX + weekIdx * STEP, y + d.weekday * STEP];
  // On the page, the grid takes keyboard focus as one stop; arrow keys move between days.
  if (interactive) out.push(`<g data-grid tabindex="0" aria-label="Daily contributions. Use the arrow keys to move between days.">`);
  weeks.forEach((wk, i) => {
    out.push(`<g${fade(i)}>`);
    for (const d of wk) {
      const [x, cy] = cellAt(d, i);
      const tip = interactive ? ` class="hc" data-tip="${esc(dayTip(d, accounts))}"` : "";
      rect(x, cy, CELL, CELL, T.levels[level(d.total)], ` rx="2" stroke="${T.cellStroke}"${tip}`);
    }
    out.push("</g>");
  });
  if (interactive) out.push("</g>");
  y += 7 * STEP + 12;

  // ---- Less/More key ----
  let kx = W - PAD - textWidth("More", 11);
  text(kx, y + 9, "More", "small");
  for (let l = 4; l >= 0; l--) {
    kx -= STEP;
    rect(kx, y, CELL, CELL, T.levels[l], ` rx="2" stroke="${T.cellStroke}"`);
  }
  text(kx - 5, y + 9, "Less", "small", "end");
  y += 30;

  // ---- Weekly contributions by account, sharing the grid's columns ----
  out.push(`<line x1="${PAD}" x2="${W - PAD}" y1="${y}" y2="${y}" stroke="${T.hairline}"/>`);
  y += 26;
  text(PAD, y, "Weekly contributions by account", "label");
  if (accounts.length > 1) legend(y - 9, y, "small", 11);
  const wt = weekTotals(weeks);
  const maxWeek = Math.max(0, ...wt.map((w) => w.total));
  const peakIdx = wt.findIndex((w) => w.total === maxWeek);
  // Summary lines, left-aligned under the title: the peak week, then its split by account.
  if (maxWeek > 0) {
    const peak = wt[peakIdx];
    y += 18;
    text(PAD, y, `Peak: Week of ${shortDate(weeks[peakIdx][0].date)} · ${plural(peak.total, "contribution")}`, "small");
    const parts = peak.counts.map((n, i) => ({ n, i })).filter((p) => p.n > 0);
    if (accounts.length > 1) {
      y += 17;
      let px = PAD;
      for (const p of parts) {
        const label = `${fmt(p.n)} ${accounts[p.i].label}`;
        rect(px, y - 8, 9, 9, color(p.i), ` rx="2"`);
        text(px + 13, y, label, "small");
        px += 13 + textWidth(label, 11) * 1.12 + 14;
      }
    }
  } else {
    y += 18;
    text(PAD, y, "No contributions in the last year yet", "small");
  }
  y += 24;

  // Value scale: two evenly spaced guide lines with their numbers in the left gutter.
  const axis = niceAxis(maxWeek);
  const chartTop = y;
  const base = chartTop + BAR_H;
  const yAt = (v) => base - (v / axis.top) * BAR_H;
  text(gridX - 8, base + 3.5, "0", "tiny", "end");
  for (const v of [axis.step, axis.top]) {
    out.push(`<line x1="${gridX}" x2="${W - PAD}" y1="${r(yAt(v)) + 0.5}" y2="${r(yAt(v)) + 0.5}" stroke="${T.hairline}" stroke-opacity="0.55"/>`);
    text(gridX - 8, yAt(v) + 3.5, fmt(v), "tiny", "end");
  }
  wt.forEach((w, i) => {
    const x = gridX + i * STEP;
    let top = base;
    out.push(`<g${fade(i)}>`);
    // Any account with contributions gets at least a 2px sliver, so a small week never looks empty.
    const segs = w.counts.map((n, a) => ({ a, n, h: Math.max(2, (n / axis.top) * BAR_H) })).filter((s) => s.n > 0);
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
  // A number above every week with contributions (zeros are left off as noise). Bigger weeks
  // claim space first, so if neighbors' numbers would overlap, the smaller one is dropped.
  const placed = [];
  const w = (i) => wt[i].counts.filter((n) => n > 0).length; // stacked slivers per week
  wt.map((w, i) => ({ total: w.total, i }))
    .filter((w) => w.total > 0)
    .sort((a, b) => b.total - a.total || a.i - b.i)
    .forEach(({ total, i }) => {
      const cx = gridX + i * STEP + CELL / 2;
      const size = i === peakIdx ? 10 : 9;
      const half = textWidth(fmt(total), size) / 2 + 1;
      if (placed.some((p) => cx - half < p.right && cx + half > p.left)) return;
      placed.push({ left: cx - half, right: cx + half });
      const top = Math.min(yAt(total), base - 2 * w(i)); // sit above the bar even when it's a sliver
      text(cx, top - 4, fmt(total), i === peakIdx ? "value-tiny" : "bar-num", "middle");
    });
  if (interactive) {
    // A full-height, invisible hit area per week, so thin or empty bars are still easy to hover.
    wt.forEach((w, i) => {
      rect(gridX + i * STEP - 1.5, chartTop, STEP, BAR_H, "transparent", ` class="hw" data-tip="${esc(weekTip(weeks[i][0].date, w, accounts))}"`);
    });
  }
  // Month labels under the bars, at the same columns as the grid's.
  for (const m of months) text(m.x, base + 17, m.name, "small");
  y = base + 17 + 26;

  // ---- Stat tiles ----
  const tiles = [
    { units: 1, label: "Total", value: fmt(S.total), sub: "last 12 months" },
    { units: 2, split: true },
    { units: 1, label: "Longest streak", value: plural(S.longest.length, "day"), sub: S.longest.length ? `${shortDate(S.longest.start)} – ${shortDate(S.longest.end)}` : "no activity yet" },
    { units: 1, label: "Current streak", value: plural(S.current.length, "day"), sub: S.current.length ? `since ${shortDate(S.current.start)}` : S.lastActive ? `last active ${shortDate(S.lastActive)}` : "no activity yet" },
    { units: 1, label: "Most active", value: S.topWeekday === null ? "—" : `${WEEKDAYS[S.topWeekday]}s`, sub: "busiest weekday" },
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
      const room = tw - 24;
      text(tx + 12, y + 21, fit(tile.label, 11, room), "small");
      // Long values (e.g. "Wednesdays") step down a size before resorting to an ellipsis.
      const big = textWidth(tile.value, 18) <= room;
      text(tx + 12, y + 44, big ? tile.value : fit(tile.value, 15, room), big ? "value" : "value-sm");
      text(tx + 12, y + 59, fit(tile.sub, 10, room), "tiny");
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
      text(sx + textWidth(fmt(hs.total), 18) + 6, y + 22, hs.total === 1 ? "contribution" : "contributions", "small");
      let bx = sx;
      const live = hs.perAccount.map((n, i) => ({ i, n })).filter((s) => s.n > 0);
      const usable = sw - 2 * Math.max(0, live.length - 1);
      live.forEach((s) => {
        const w = Math.max(2, (s.n / hs.total) * usable);
        rect(bx, y + 34, w, 6, color(s.i), ` rx="3"`);
        bx += w + 2;
      });
      const shares = hs.perAccount.map((n, i) => ({ n, label: accounts[i].label })).filter((p) => p.n > 0);
      if (accounts.length > 1 && shares.length) {
        text(sx, y + 56, shares.length === 1 ? `All ${shares[0].label}` : shares.map((p) => `${p.label} ${pct(p.n, hs.total)}%`).join(" · "), "tiny");
      }
      y += 7 * MINI_STEP + 14;
    }
    y -= 14;
  }

  // ---- Footer ----
  y += 28;
  text(PAD, y, `Updated ${shortDate(updated, true)}`, "tiny");
  if (sample) text(W - PAD, y, "SAMPLE DATA", "tiny", "end");
  const H = y + PAD - 4;

  const summary =
    `${plural(S.total, "contribution")} in the last year` +
    (accounts.length > 1 ? `: ${accounts.map((a, i) => `${fmt(S.perAccount[i])} ${a.label}`).join(", ")}` : "") +
    `. Longest streak ${plural(S.longest.length, "day")}.`;

  return `<svg xmlns="http://www.w3.org/2000/svg" class="cm-${themeName}" width="${r(W)}" height="${r(H)}" viewBox="0 0 ${r(W)} ${r(H)}" role="img" aria-labelledby="cm-title-${themeName} cm-desc-${themeName}">
<title id="cm-title-${themeName}">Merged GitHub contributions</title>
<desc id="cm-desc-${themeName}">${esc(summary)}</desc>
<style>
${scoped(themeName, `
text { font-family: ${FONT}; }
.title { font-size: 17px; font-weight: 600; fill: ${T.ink}; }
.label { font-size: 12px; font-weight: 600; fill: ${T.ink}; }
.value { font-size: 18px; font-weight: 600; fill: ${T.ink}; }
.value-sm { font-size: 15px; font-weight: 600; fill: ${T.ink}; }
.muted { font-size: 12px; fill: ${T.muted}; }
.small { font-size: 11px; fill: ${T.muted}; }
.tiny { font-size: 10px; fill: ${T.muted}; }
.bar-num { font-size: 9px; fill: ${T.muted}; }
.value-tiny { font-size: 10px; font-weight: 600; fill: ${T.ink}; }${animate ? `
.f { animation: cm-in 600ms ease-out both; }` : ""}${interactive ? `
.hc:hover, .hc.on { stroke: ${T.ink}; stroke-width: 1.5; }
.hw:hover, .hw.on { fill: ${T.ink}; fill-opacity: 0.07; }
[data-grid]:focus { outline: none; }
[data-grid]:focus-visible .hc.on { stroke-width: 2; }` : ""}`)}${animate ? `
@keyframes cm-in { from { opacity: 0.3; } to { opacity: 1; } }
@media (prefers-reduced-motion: reduce) { .cm-${themeName} .f { animation: none; } }` : ""}
</style>
<rect x="0.5" y="0.5" width="${r(W - 1)}" height="${r(H - 1)}" rx="10" fill="${T.surface}" stroke="${T.hairline}"/>
${out.join("\n")}
</svg>
`;
}

/**
 * Prefixes every rule with the card's theme class. On the web page both cards share one
 * document, and unscoped rules from one card would restyle the other.
 */
function scoped(themeName, css) {
  return css
    .trim()
    .split("\n")
    .map((rule) => {
      const brace = rule.indexOf("{"); // only the selector part gets the prefix, not the body
      const selectors = rule.slice(0, brace).split(",").map((sel) => `.cm-${themeName} ${sel.trim()}`);
      return `${selectors.join(", ")} ${rule.slice(brace)}`;
    })
    .join("\n");
}

/**
 * Scale for a 0-to-max axis with two equal steps and round numbers:
 * 60 → 30/60, 82 → 50/100, 7 → 4/8, 0 or 1 → 1/2.
 */
export function niceAxis(max) {
  const raw = max / 2;
  if (raw <= 1) return { step: 1, top: 2 };
  const mag = 10 ** Math.floor(Math.log10(raw));
  const step = [1, 2, 2.5, 3, 4, 5, 6, 8, 10].map((m) => m * mag).find((v) => v >= raw && Number.isInteger(v));
  return { step, top: step * 2 };
}

// Rounded data end (top), square baseline.
function barPath(x, y, w, h, radius) {
  const rr = Math.min(radius, h, w / 2);
  return `M${r(x)},${r(y + h)}V${r(y + rr)}Q${r(x)},${r(y)} ${r(x + rr)},${r(y)}H${r(x + w - rr)}Q${r(x + w)},${r(y)} ${r(x + w)},${r(y + rr)}V${r(y + h)}Z`;
}

function r(n) {
  return Math.round(n * 100) / 100;
}
