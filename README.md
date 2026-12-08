# instant-web

[![CI](https://github.com/RamiMustaklem/instant-web/actions/workflows/ci.yml/badge.svg)](https://github.com/RamiMustaklem/instant-web/actions/workflows/ci.yml)
[![License: MIT](https://img.shields.io/badge/license-MIT-blue.svg)](LICENSE)

An **agent-first** static site starter. Agents write the code. Gates, hooks and a separate reviewer agent decide what ships.
**Astro** compiles reusable components to plain HTML at build time. Each page inlines its CSS and ships JS only where a component needs it. There is no framework runtime.

```
implementer agent ──edit──► hooks: pnpm gate ──git commit──► gate + reviewer agent ──► commit ──git push──► CI ──► edge
                                  │                                   │
                       build · budgets · lint ·            intent · native-first · reuse ·
                       native-first advice · CSP           a11y · security · tests
```

## Start a project

```bash
gh repo create my-site --template RamiMustaklem/instant-web --private --clone
cd my-site
pnpm install                       # also points git at .githooks/
pnpm exec playwright install chromium
pnpm verify
claude --agent implementer         # then describe what to build
```

## What ships with it

| | |
|---|---|
| `AGENTS.md` | The rulebook, for any agent tool |
| `.claude/agents/implementer.md` | Implementation agent: reuse first, native first, test everything, commit through review |
| `.claude/agents/reviewer.md` | Read-only reviewer agent: intent, native-first, reuse, accessibility, security, tests. Ends with `VERDICT: APPROVE` or `CHANGES_REQUESTED`. |
| `.claude/skills/` | `add-page`, `add-component`, `native-first` |
| `.claude/hooks/guard.mjs` | Blocks edits to owner-controlled files and dependency changes, and routes `git commit` / `git push` through review |
| `.claude/hooks/review.mjs` | `git commit` runs `pnpm gate`, then `claude -p --agent reviewer` on the staged diff. Approval is stored per staged tree, and `git push` needs every commit approved. |
| `.claude/hooks/gate.mjs` | Runs `pnpm gate` after each edit, and the full suite before the agent can finish |
| `.githooks/pre-commit` | Runs `pnpm gate` on every commit from any tool |
| `src/components/` | `Section`, `Card`, `Disclosure` (details), `Popover`, `Modal` (dialog + Invoker Commands), `CopyButton` (the JS pattern) |
| `/styleguide/` | Every component rendered once. Not indexed; app tests run against it. |

Reviews are saved in `.git/instant-review/`. To read the latest: `node .claude/hooks/review.mjs last`.
To use a different reviewer (another agent CLI), set `INSTANT_REVIEW_CMD` to a command that reads the prompt on stdin and prints a review ending in a verdict line.

## Commands

| | |
|---|---|
| `pnpm dev` | Astro dev server with live reload |
| `pnpm gate` | Build, postbuild (CSP headers, `llms.txt`, sitemap) and static checks. **This is the deploy command on every host.** |
| `pnpm test` | Browser gates (axe light and dark, CSP runtime, Trusted Types, keyboard, LCP/CLS) plus `tests/app/` |
| `pnpm verify` | Everything |
| `pnpm serve` | Serve `dist/` with the production headers |
| `pnpm new:page <slug> ["Title"] [--nav]` | Create a page with the right structure |
| `pnpm new:component <Name>` | Create a component and add it to the styleguide |

## Gates

- **Budgets:** 14 KB gzipped HTML and 10 KB of JS per page, 200 KB per asset, LCP ≤ 1.5 s and CLS ≤ 0.01 on a throttled mobile profile
- **Astro rules:** no `client:*` islands or UI frameworks, no `set:html` or `is:inline` outside layouts, no `define:vars`, no `<ClientRouter>`, no inline `style=` or `on*=`
- **Security:** no HTML string sinks or `eval`; a hash-based CSP with Trusted Types, checked for strictness and at runtime
- **Native-first advisor:** flags JS that has a native equivalent (visibility toggles, scroll listeners, JS validation, manual positioning, scripted dialogs and popovers…). The reviewer blocks any that aren't justified.
- **Structure:** one `h1`, title and description, image size and `alt`, explicit button types, no broken internal links, token-only colors, no TODOs

## Owner controls

- `instant.config.json`: budgets, performance thresholds, prerender eagerness, CSP exceptions
- `.github/CODEOWNERS` covers gates, layouts, config, CI, the agent harness and dependencies. Turn on *Require review from Code Owners* and make CI a required check on `main`.
- Set `INSTANT_UNLOCK=1` in your own shell to let an agent edit protected files on purpose. It doesn't skip the review.

## Why it's fast

- CSS is inlined (`build.inlineStylesheets: 'always'`), so there are no render-blocking requests
- JS is bundled per component and shipped only on pages that use it. The starter home page ships 0 bytes.
- Speculation Rules prerender same-site links; cross-document View Transitions animate page changes with no JS
- `astro:assets` produces responsive WebP/AVIF with width and height; `/assets/` is cached for a year

## Deploy

| Host | Setup |
|---|---|
| **Netlify** | Import the repo. `netlify.toml` runs `pnpm gate` → `dist`. `_headers` applies the CSP. |
| **Vercel** | Import the repo. `vercel.json` runs `pnpm gate`, which writes `.vercel/output/` (Build Output API v3) with the headers. On the first deploy, check the response headers to confirm the CSP. |
| **Cloudflare Pages** | Build command `pnpm gate`, output `dist`. `_headers` applies, and 103 Early Hints are automatic. |

## Known limits

- The reviewer runs on your Claude Code login and adds roughly a minute per commit. Each commit is one review.
- The guard hook is a strong guardrail, not a sandbox. CODEOWNERS plus branch protection is the real enforcement.
- The CSP is site-wide (the union of all page hashes).
- Automated accessibility checks catch only part of the real problems, so the reviewer and a manual pass still matter.

## License

MIT
