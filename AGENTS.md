# Agent rules for this repo

This site ships plain HTML, inlined CSS and a tiny amount of JS. There is no framework runtime.
Your job is to keep it that way. **Deterministic gates decide what ships, not your judgement.**
Before you say a task is done, run `npm run verify` and make sure it passes.

## Layout

| Path | What goes there |
|---|---|
| `src/pages/*.html` | One file per route. `about.html` → `/about/`. Must start with `<!--page {"title": "...", "description": "..."}-->` and contain exactly one `<h1>`. |
| `src/partials/*.html` | Shared fragments, included with `{{> name}}`. |
| `src/layout.html` | The single document shell. Change rarely. |
| `src/styles/tokens.css` | The only place raw colors, fonts and sizes are defined. |
| `src/styles/base.css` | Everything else. Uses `var(--token)` only. |
| `src/js/app.js` | The only JS. One delegated click listener plus an `actions` map. |
| `src/public/` | Copied as-is. Files in `src/public/assets/` get content-hashed and cached forever. |
| `src/data/site.json` | Site-wide variables (`{{site.name}}` etc.). |

## Hard rules (enforced by `scripts/check.mjs` and `tests/`)

1. **Native HTML first.** Use `<details>`, `<dialog>`, `popover`, `<form>` and plain links before writing JS.
2. **No HTML string sinks.** No `innerHTML`, `outerHTML`, `insertAdjacentHTML`, `document.write`, `eval` or `new Function`. Trusted Types is enforced, so these throw in production anyway.
3. **No inline `style=` or `on*=` attributes, and no `<script>`/`<style>` in pages.** The CSP is hash-based and only allows the build's own inline blocks.
4. **Templates escape everything.** `{{var}}` is always escaped. There is no raw-output syntax; do not add one.
5. **Budgets:** each page ≤ 14 KB gzipped, inline JS ≤ 10 KB, each asset ≤ 200 KB. If you hit one, remove something. Do not raise the budget.
6. **Images:** always `alt`, `width` and `height`. Prefer SVG or AVIF.
7. **Accessibility:** real `<button type="...">` for actions, a visible focus style, and labels for every control. axe must report zero WCAG 2.1 AA violations in both light and dark mode.
8. **No third-party requests.** No CDNs, fonts, analytics or embeds unless a human explicitly approves it and updates the CSP.

## Workflow

1. Make the change.
2. Run `npm run gate`, which builds and runs the static checks. Fix every failure.
3. Run `npm test`, which runs the browser checks (axe, CSP, Trusted Types, keyboard).
4. A human reviews anything touching forms that send data, auth, payments or third parties.

Never weaken a gate, budget, lint rule or CSP directive to make a check pass. If a rule seems wrong, stop and explain why.

Skills for common tasks are in `.claude/skills/`.
