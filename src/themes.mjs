// Color themes. Grid greens and surfaces match GitHub's own light and dark themes so the
// card sits naturally on a profile page. Account colors are categorical slots checked for
// colorblind separation against both surfaces; they are assigned in this fixed order and
// never cycled.

export const THEMES = {
  light: {
    surface: "#ffffff",
    tile: "#f6f8fa",
    ink: "#1f2328",
    muted: "#59636e",
    hairline: "#d1d9e0",
    cellStroke: "rgba(31,35,40,0.06)",
    levels: ["#eff2f5", "#aceebb", "#4ac26b", "#2da44e", "#116329"],
    accounts: ["#257de0", "#f47230", "#00b894", "#f2a600"],
  },
  dark: {
    surface: "#0d1117",
    tile: "#151b23",
    ink: "#f0f6fc",
    muted: "#9198a1",
    hairline: "#3d444d",
    cellStroke: "rgba(255,255,255,0.05)",
    levels: ["#151b23", "#033a16", "#196c2e", "#2ea043", "#56d364"],
    accounts: ["#338ced", "#e76624", "#00a888", "#d28e05"],
  },
};

export const MAX_ACCOUNTS = THEMES.light.accounts.length;
