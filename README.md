# instant-web

A static-site starter for pages that load in one round trip. It ships plain HTML, inlined CSS and about 0.5 KB of JS. Agents write the code, and deterministic gates decide whether it ships.

```
src/ ──build──► dist/ ──gates──► Netlify / Vercel / Cloudflare Pages edge ──► browser
                  │                 ├─ static: budgets, lint, CSP, links, HTML structure
                  │                 └─ browser: axe (light+dark), CSP runtime, Trusted Types, keyboard
                  └─ also: .vercel/output/, sitemap.xml, robots.txt, llms.txt, JSON-LD
```

## Commands

| | |
|---|---|
| `npm run build` | Build `dist/` and `.vercel/output/` (zero dependencies) |
| `npm run check` | Static gates: budgets, unsafe-API lint, inline handlers and styles, token-only CSS, img alt/size, one h1, broken links, CSP strictness |
| `npm run gate` | build + check. **This is the deploy command on every host**, so a failure blocks the deploy. |
| `npm run serve` | Serve `dist/` locally with the production headers |
| `npm test` | Playwright browser gates. Run `npx playwright install chromium` once, or set `CHROME_PATH`. |
| `npm run verify` | Everything |

## What makes it fast

- **One request per page:** CSS and JS are inlined. Pages are about 2.5 KB gzipped against a 14 KB budget.
- **Prerendered navigation:** Speculation Rules prerender same-site links on hover (`moderate`), so clicks feel instant.
- **Cross-document View Transitions:** page changes animate with no JS.
- **Content-hashed assets** in `/assets/` are cached for a year (`immutable`). HTML revalidates on every request.
- `content-visibility: auto` on sections below the fold.

## What makes it safe

- A **hash-based CSP** is generated at build time. It allows only the build's own inline blocks, with no `unsafe-inline` and no nonces, so it works on purely static hosting.
- **Trusted Types** (`require-trusted-types-for 'script'; trusted-types 'none'`) makes every HTML-string DOM sink throw.
- Templates escape every `{{var}}`, and there is no raw-output syntax.
- `frame-ancestors 'none'`, `base-uri 'none'`, `nosniff`, COOP and a restrictive Permissions-Policy.

## Agent-readable

Every page carries JSON-LD (`WebPage`). The build emits `sitemap.xml` and `llms.txt` (a Markdown index of every page). The agent rules are in `AGENTS.md`, and task skills are in `.claude/skills/`.

## Deploy

| Host | Setup |
|---|---|
| **Netlify** | Connect the repo. `netlify.toml` sets `npm run gate` → `dist`. `_headers` applies the CSP. |
| **Vercel** | Connect the repo. `vercel.json` runs `npm run gate`, which writes `.vercel/output/` (Build Output API v3) with the headers in `config.json`. On the first deploy, check the response headers in DevTools to confirm the CSP is present. |
| **Cloudflare Pages** | Build command `npm run gate`, output `dist`. `_headers` applies, and 103 Early Hints are sent automatically from `Link` headers. |

The CI workflow in `.github/workflows/ci.yml` runs all gates, including the browser tests, on every PR. Make it a required check.

## Dynamic parts

Keep pages static. For forms and personalized bits, post to a serverless function (`netlify/functions/` or `api/` on Vercel) and keep `form-action 'self'`. If a page needs client-fetched data, `connect-src 'self'` already allows same-origin calls.

## Known limits

- The CSP is site-wide (the union of all page hashes). That's fine while every page shares the same inline blocks.
- Automated accessibility checks catch only part of the real problems. Do a manual keyboard and screen-reader pass on key flows.
- Speculation Rules and cross-document View Transitions are Chromium-first. Other browsers just load normally.
