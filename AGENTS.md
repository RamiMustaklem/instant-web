# Agent rules for this repo

This site ships plain HTML, inlined CSS and a tiny amount of JS. There is no framework runtime, and it must stay that way.
**Deterministic gates decide what ships, not your judgement.**

## How you are checked

In Claude Code, `.claude/settings.json` runs hooks automatically:

- **After every edit** in `src/` or `tests/`: `npm run gate` (build plus static checks). Failures come back to you. Fix them before moving on.
- **Before you can finish**: the full gate plus the browser tests. You can't end the session while they fail.
- **Owner-controlled files are write-blocked** (listed below). The guard also blocks adding or removing npm packages.

Other agents and humans: run `npm run verify` and make sure it's green before saying anything is done.

## Where things go

| Path | What goes there |
|---|---|
| `src/pages/*.html` | One file per route. `pricing.html` → `/pricing/`. Create pages with `npm run new:page -- <slug> "Title" [--nav]`. |
| `src/partials/*.html` | Shared fragments, included with `{{> name}}`. The nav is in `header.html`; links need `data-nav`. |
| `src/layout.html` | The single document shell. Change rarely. |
| `src/styles/tokens.css` | The only place raw colors, fonts and sizes are defined. Restyle the site here. |
| `src/styles/base.css` | Everything else. Uses `var(--token)` only. |
| `src/js/app.js` | The only JS: one delegated click listener plus the `actions` map. |
| `src/public/` | Copied as-is. Files in `src/public/assets/` get content-hashed and cached forever. |
| `src/data/site.json` | Site-wide variables (`{{site.name}}`, `{{site.url}}`). Set `url` to the real domain. |
| `tests/app/` | Your Playwright tests for this site's behaviour. |
| `examples/demo/` | A reference demo (details, popover, copy button, image). Not built. |

## Owner-controlled (read-only for agents)

`scripts/`, `tests/gates/`, `instant.config.json` (budgets, performance thresholds, CSP exceptions), `playwright.config.mjs`, `package.json`, `package-lock.json`, `.github/`, `.claude/` (settings, hooks, skills), `AGENTS.md`, `CLAUDE.md`.

If one of these blocks you, **stop and explain the problem to the user**. Don't work around it: no renaming files, no generating code at runtime, no moving logic somewhere the checks don't look.

## Hard rules (enforced)

1. **Native HTML first.** Use `<details>`, `<dialog>`, `popover`, `<form>` and plain links before writing JS.
2. **No HTML string sinks.** No `innerHTML`, `outerHTML`, `insertAdjacentHTML`, `document.write`, `eval` or `new Function`. Trusted Types makes them throw in production.
3. **No inline `style=`, no `on*=` handlers, and no `<script>`/`<style>` in pages.** The CSP only allows the build's own hashed inline blocks.
4. **Templates escape everything.** `{{var}}` is always escaped. There is no raw-output syntax.
5. **Budgets:** each page ≤ 14 KB gzipped, inline JS ≤ 10 KB, each asset ≤ 200 KB, LCP ≤ 1.5 s and CLS ≤ 0.01 on a throttled mobile profile. Over budget means remove something.
6. **Images:** always `alt`, `width` and `height`. Prefer SVG or AVIF.
7. **Accessibility:** zero axe WCAG 2.1 AA violations in light and dark mode. Use real `<button type="…">` elements and a label for every control. Keep headings in order.
8. **No third-party requests:** no CDNs, fonts, analytics or embeds. External CSS and JS files are rejected too; everything is inlined.
9. **No TODO placeholders** left in pages or partials.

## Workflow

1. Read the relevant skill in `.claude/skills/`.
2. Make the change. The hooks run the gate. Fix anything red.
3. Add or update a test in `tests/app/` for any behaviour you add.
4. Before finishing, run `npm run verify`, and look at mobile and desktop screenshots of the pages you changed.
5. Report what you changed, the gzipped size per page (from the check output), and anything you couldn't do within the rules.

A human reviews anything that touches forms sending data, auth, payments or third parties.
