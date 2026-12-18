// The interactive web page: both cards inline (the visitor's theme picks one), plus a tiny
// script that shows each square's or week's hover text as a GitHub-style tooltip.

import { THEMES } from "./themes.mjs";

const esc = (s) => String(s).replace(/[<>&"']/g, (c) => `&#${c.charCodeAt(0)};`);

// Runs in the browser. Kept small and dependency-free.
const SCRIPT = `(() => {
  const tip = document.getElementById("tip");
  const accounts = JSON.parse(document.getElementById("cm-accounts").textContent);
  // Line 1: the headline. Line 2 (when there's a split): a colored dot, count and label per
  // account with contributions, matching the card's legend. Built with textContent, never HTML.
  const fill = (el) => {
    const head = document.createElement("div");
    head.textContent = el.getAttribute("data-tip");
    const lines = [head];
    const split = el.getAttribute("data-split");
    if (split) {
      const row = document.createElement("div");
      row.className = "split";
      split.split(",").map(Number).forEach((n, i) => {
        if (!n || !accounts[i]) return;
        const item = document.createElement("span");
        const dot = document.createElement("i");
        dot.style.background = accounts[i].color;
        const count = document.createElement("b");
        count.textContent = n.toLocaleString("en-US");
        item.append(dot, count, " " + accounts[i].label);
        row.append(item);
      });
      lines.push(row);
    }
    tip.replaceChildren(...lines);
  };
  const clear = () => document.querySelectorAll(".on").forEach((n) => n.classList.remove("on"));
  const hide = () => { tip.hidden = true; clear(); };
  const show = (el) => {
    clear();
    el.classList.add("on");
    fill(el);
    tip.hidden = false;
    const r = el.getBoundingClientRect();
    const t = tip.getBoundingClientRect();
    const x = Math.max(8, Math.min(r.left + r.width / 2 - t.width / 2, innerWidth - t.width - 8));
    let y = r.top - t.height - 8;
    if (y < 8) y = r.bottom + 8;
    tip.style.transform = "translate(" + Math.round(x) + "px," + Math.round(y) + "px)";
  };
  document.addEventListener("pointerover", (e) => {
    const el = e.target.closest && e.target.closest("[data-tip]");
    el ? show(el) : hide();
  });
  addEventListener("scroll", hide, { passive: true });
  addEventListener("resize", hide);
  // Keyboard: the grid is one tab stop; arrows move a day (up/down) or a week (left/right).
  for (const grid of document.querySelectorAll("[data-grid]")) {
    const cells = Array.from(grid.querySelectorAll("[data-tip]"));
    let i = cells.length - 1;
    grid.addEventListener("focus", () => show(cells[i]));
    grid.addEventListener("blur", hide);
    grid.addEventListener("keydown", (e) => {
      const move = { ArrowUp: -1, ArrowDown: 1, ArrowLeft: -7, ArrowRight: 7, Home: -1e9, End: 1e9 }[e.key];
      if (e.key === "Escape") return hide();
      if (move === undefined) return;
      e.preventDefault();
      i = Math.max(0, Math.min(cells.length - 1, i + move));
      show(cells[i]);
    });
  }
})();`;

/**
 * @param {{light: string, dark: string, title: string, profileUrl?: string}} opts
 *   light/dark are interactive SVGs from renderCard(..., {interactive: true}).
 */
export function renderPage({ light, dark, title, profileUrl, accounts = [] }) {
  // The tooltip is dark in both themes, so the dots use the dark theme's account colors.
  const accountJson = JSON.stringify(accounts.map((a, i) => ({ label: a.label, color: THEMES.dark.accounts[i] }))).replace(/</g, "\\u003c");
  const back = profileUrl ? `<a href="${esc(profileUrl)}">← Back to GitHub profile</a>` : "";
  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="color-scheme" content="light dark">
<title>${esc(title)}</title>
<style>
  :root { color-scheme: light dark; }
  body { margin: 0; min-height: 100vh; display: grid; place-items: center; background: #f6f8fa; font: 14px -apple-system, BlinkMacSystemFont, "Segoe UI", "Noto Sans", Helvetica, Arial, sans-serif; }
  main { width: min(100% - 32px, 880px); padding: 32px 0; }
  main svg { display: block; width: 100%; height: auto; }
  .card-dark { display: none; }
  nav { margin-top: 14px; text-align: center; }
  a { color: #0969da; text-decoration: none; }
  a:hover { text-decoration: underline; }
  #tip .split { display: flex; flex-wrap: wrap; gap: 2px 12px; margin-top: 3px; color: #d1d9e0; }
  #tip .split span { display: inline-flex; align-items: center; gap: 5px; }
  #tip .split i { width: 8px; height: 8px; border-radius: 2px; display: inline-block; }
  #tip .split b { color: #fff; font-weight: 600; }
  #tip { position: fixed; top: 0; left: 0; z-index: 1; width: max-content; max-width: calc(100vw - 16px); box-sizing: border-box; padding: 6px 9px; border-radius: 6px; background: #25292e; color: #fff; font-size: 12px; line-height: 1.4; pointer-events: none; }
  @media (prefers-color-scheme: dark) {
    body { background: #010409; }
    .card-light { display: none; }
    .card-dark { display: block; }
    a { color: #4493f8; }
    #tip { background: #3d444d; }
  }
</style>
</head>
<body>
<main>
<div class="card-light">${light}</div>
<div class="card-dark">${dark}</div>
<nav>${back}</nav>
</main>
<div id="tip" role="tooltip" aria-live="polite" hidden></div>
<script type="application/json" id="cm-accounts">${accountJson}</script>
<script>${SCRIPT}</script>
</body>
</html>
`;
}
