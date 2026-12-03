# instant-web

[![CI](https://github.com/RamiMustaklem/instant-web/actions/workflows/ci.yml/badge.svg)](https://github.com/RamiMustaklem/instant-web/actions/workflows/ci.yml)
[![License: MIT](https://img.shields.io/badge/license-MIT-blue.svg)](LICENSE)

A static-site starter for pages that load in one round trip. It ships plain HTML, inlined CSS and under 1 KB of JS, with no framework runtime.
It's built for **AI agents writing the code**: deterministic gates and Claude Code hooks decide what ships, and the agent can't loosen them.

```
src/ ──build──► dist/ ──gates──► Netlify / Vercel / Cloudflare Pages edge ──► browser
                  │                 ├─ static: budgets, unsafe-API lint, CSP, links, HTML structure
                  │                 └─ browser: axe (light+dark), CSP runtime, Trusted Types, keyboard, LCP/CLS
                  └─ also: .vercel/output/, sitemap.xml, robots.txt, llms.txt, JSON-LD
```

## Start a project

```bash
gh repo create my-site --template RamiMustaklem/instant-web --private --clone
cd my-site
npm install && npx playwright install chromium
npm run verify
```

Then set `name` and `url` in `src/data/site.json`, restyle in `src/styles/tokens.css`, and add pages with `npm run new:page -- pricing "Pricing" --nav`.

To hand the project to an agent, point it at `AGENTS.md`. In Claude Code, the hooks in `.claude/settings.json` apply automatically.

## Commands

| | |
|---|---|
| `npm run gate` | Build plus static checks. **This is the deploy command on every host**, so a failure blocks the deploy. |
| `npm test` | Browser gates (axe, CSP, Trusted Types, keyboard, LCP/CLS) plus your tests in `tests/app/`. Uses Playwright's Chromium, or set `CHROME_PATH`. |
| `npm run verify` | Everything |
| `npm run serve` | Build and serve locally with the production headers (http://localhost:4173) |
| `npm run new:page -- <slug> ["Title"] [--nav]` | Create a page with the right structure |

## The harness

**Gates** (`scripts/check.mjs`, `tests/gates/`)
- 14 KB gzipped per page, 10 KB inline JS, 200 KB per asset, LCP ≤ 1.5 s and CLS ≤ 0.01 on a throttled mobile profile
- Lint: no `innerHTML`, `eval` or similar; no inline handlers or styles; token-only CSS; one delegated listener; no leftover TODOs
- HTML: `lang`, title, description, exactly one `h1`, img `alt` + size, explicit button types, no broken internal links
- CSP strictness, plus runtime checks for no violations, Trusted Types blocking HTML injection, and a working skip link
- Zero third-party requests and zero external CSS/JS files

**Claude Code hooks** (`.claude/`)
- `guard.mjs` (PreToolUse) blocks agent writes to owner-controlled files and blocks dependency changes
- `gate.mjs` runs `npm run gate` after every source edit and the full suite before the agent can finish

**Owner controls**
- `instant.config.json` holds budgets, performance thresholds, prerender eagerness and CSP exceptions (e.g. allowing an analytics domain)
- `.github/CODEOWNERS` requires your review on gates, config, CI, hooks and dependencies
- Set `INSTANT_UNLOCK=1` to let an agent edit protected files when you deliberately want it to

## Why it's fast

- One request per page: CSS and JS are inlined, and a blank page is about 2 KB gzipped
- Speculation Rules prerender same-site links on hover, so navigation feels instant
- Cross-document View Transitions animate page changes with no JS
- Content-hashed `/assets/` files are cached for a year; HTML revalidates every time
- `content-visibility: auto` on sections below the fold

## Why it's safe

- **Hash-based CSP** generated at build time, so it works on static hosting without a server
- **Trusted Types** (`require-trusted-types-for 'script'; trusted-types 'none'`): HTML-string DOM sinks throw
- Every template `{{var}}` is escaped, and there is no raw-output syntax
- `frame-ancestors 'none'`, `base-uri 'none'`, `nosniff`, COOP and a restrictive Permissions-Policy

## Agent-readable

Every page carries JSON-LD (`WebPage`). The build emits `sitemap.xml`, `robots.txt` and `llms.txt` (a Markdown index of the site).

## Deploy

| Host | Setup |
|---|---|
| **Netlify** | Import the repo. `netlify.toml` runs `npm run gate` → `dist`. `_headers` applies the CSP. |
| **Vercel** | Import the repo. `vercel.json` runs `npm run gate`, which writes `.vercel/output/` (Build Output API v3) with the headers. On the first deploy, check the response headers to confirm the CSP. |
| **Cloudflare Pages** | Build command `npm run gate`, output `dist`. `_headers` applies, and 103 Early Hints are automatic. |

Make the CI workflow a required check, and turn on "Require review from Code Owners" for `main`.

## Dynamic parts

Keep pages static. Forms and personalized bits post to one serverless function (`netlify/functions/` or `api/` on Vercel). `form-action 'self'` and `connect-src 'self'` already allow same-origin calls. Anything else goes in `instant.config.json` → `csp`.

## Known limits

- The CSP is site-wide (the union of all page hashes). That's fine while every page shares the same inline blocks.
- Automated accessibility checks catch only part of the real problems. Do a manual keyboard and screen-reader pass on key flows.
- The guard hook is a strong guardrail, not a sandbox. CODEOWNERS plus branch protection is the real enforcement.
- Speculation Rules and cross-document View Transitions are Chromium-first. Other browsers just load normally.

## License

MIT
