# Contribution Merge

One contribution card for several GitHub accounts, e.g. a personal account and a work account,
updated daily and ready to embed in your profile README.

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/preview-dark.svg">
  <img alt="Example card showing a merged contribution grid, weekly bars by account and summary stats" src="docs/preview-light.svg">
</picture>

<sub>Example made from sample data.</sub>

## What you get

- **The familiar grid**, last 12 months, with shading scaled to *your* activity (like GitHub's own),
  so a normal day doesn't look like a quiet one.
- **Weekly contributions by account:** stacked bars under the grid show the personal/work split at a
  glance, with a value scale, month labels, each week's total and a summary of the peak week.
- **Stat tiles:** total, split by account, longest and current streak, most active weekday.
- **Light and dark versions** that follow each visitor's GitHub theme.
- **Optional previous years** as compact strips under the card.
- **An interactive version** with GitHub-style hover tooltips ("29 contributions on August 28th
  (all Personal).") and arrow-key navigation, published as a web page your card can link to.

## How it works

A GitHub Action in your profile repo runs once a day:

1. Reads each account's daily contribution **counts** from GitHub's API. No repository names,
   commit messages or code are involved.
2. Merges them by date and draws the card as two SVG files, plus an interactive `index.html`.
3. Pushes them to an `output` branch, which your README points at.

There is no server to run and no work credentials to store. If anything goes wrong, the job fails and
the previous card stays up, so your README never shows a broken image.

## Setup

**1. On each extra account** (e.g. your work account), open
[Settings → Public profile](https://github.com/settings/profile) and tick
**"Include private contributions on my profile"**. This shows private work as anonymous counts only.
This won't work for Enterprise Managed User accounts or self-hosted GitHub Enterprise Server.

**2. In your profile repo** (`<username>/<username>`), add
[`examples/profile-workflow.yml`](examples/profile-workflow.yml) as
`.github/workflows/contribution-card.yml` and set your accounts:

```yaml
- uses: swz22/contribution-merge@v1
  with:
    accounts: "my-login=Personal,my-work-login=Work"
```

**3. Run it once:** Actions tab → *Contribution card* → *Run workflow*.

**4. Embed it** in your profile `README.md`:

```html
<picture>
  <source media="(prefers-color-scheme: dark)" srcset="https://raw.githubusercontent.com/<username>/<username>/output/contributions-dark.svg">
  <img alt="My GitHub contributions across personal and work accounts" src="https://raw.githubusercontent.com/<username>/<username>/output/contributions-light.svg">
</picture>
```

**5. Optional: link the card to the interactive page.** GitHub shows README images as plain
pictures, so hover tooltips can't work on the card itself. Instead, publish the interactive page
with GitHub Pages and make the card a link to it:

1. In your profile repo: **Settings → Pages → Build and deployment**, set **Source** to
   "Deploy from a branch", choose the `output` branch and `/ (root)`, and save.
2. Wrap the `<picture>` from step 4 in a link to the page:

```html
<a href="https://<username>.github.io/<username>/">
  <picture>…</picture>
</a>
```

The page updates with every run, has a link back to your profile, and follows the visitor's theme.

## Options

| Input | Default | What it does |
|---|---|---|
| `accounts` | (required) | `login=Label` pairs, in display order. Up to 4. Labels are what the card shows. |
| `history-years` | `0` | Previous calendar years to add under the card (0–10). |
| `animate` | `true` | Gentle fade-in of the grid; switched off for visitors who prefer reduced motion. |
| `output-branch` | `output` | Branch that receives the generated files. |
| `allow-drop` | `false` | Publish even if an account's total fell by more than half since the last run. |
| `token` | job token | Token for reading contributions and pushing the output branch. |

## Safety checks

The job refuses to publish, and keeps the previous card, when:

- an account shows **zero** contributions for the year (usually the private-contributions setting is off), or
- an account's total **drops by more than half** since the last run (a rolling 12-month total
  can't honestly do that overnight; usually the setting was switched off).

GitHub emails you when a scheduled job fails. Fix the cause, or set `allow-drop: true` for one run if the drop is real.

## Privacy

- Only daily counts are read and published. The published `contributions.json` is keyed by your
  labels, not usernames.
- No token from the extra accounts is needed. The job only reads what GitHub already shows publicly
  on those profiles.

## Run it locally

Needs Node 20 or newer and no packages.

```bash
npm test                                   # unit tests
npm run sample                             # sample card in ./preview, no token needed
GITHUB_TOKEN=<token> node src/cli.mjs --accounts "me=Personal,me-work=Work" --out preview
```

Any token works for the real run; it needs no scopes because it only reads public data.

## Good to know

- **Scheduled jobs pause after 60 days without repo activity** (a GitHub rule for public repos).
  GitHub emails a warning first; re-enable it from the Actions tab with one click.
- **Counts can differ slightly from a profile page.** GitHub's API and profile page occasionally disagree
  by a few contributions, and dates follow GitHub's calendar.
- **Images refresh within a few minutes** of each run, because GitHub caches README images briefly.

## Credits

Inspired by [bshore/github-contribution-merge](https://github.com/bshore/github-contribution-merge),
which pioneered merging accounts with a Cloudflare Worker.

MIT licensed.
