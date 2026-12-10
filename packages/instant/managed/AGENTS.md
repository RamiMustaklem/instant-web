<!-- Managed by @ramimustaklem/instant (instant sync). Do not edit: project rules go in AGENTS.project.md. -->
# Agent rules (instant harness)

An agent-first static site. **Astro** compiles components to plain HTML at build time, so pages ship inlined CSS and JS only where a component needs it, with no framework runtime.
You build. **Deterministic gates and a separate reviewer agent decide what ships.**

Project-specific rules and context are in **`AGENTS.project.md`**. Read it too.
In Claude Code, start as the implementation agent: `claude --agent implementer`.

## How you are checked

| When | What runs |
|---|---|
| Every edit in `src/`, `public/`, `tests/` | `pnpm gate`: harness file check, build, budgets, lint, native-first advice, CSP |
| `git commit` | `pnpm gate`, then the **reviewer agent** on the staged diff. Commits only on `VERDICT: APPROVE`. |
| Any commit, any tool | `pnpm gate` (`.githooks/pre-commit`) |
| `git push` | Blocked unless every unpushed commit was approved by the reviewer |
| Before you can finish | `pnpm gate` plus all browser tests |
| Every PR | Everything above in CI |

The hooks live in the installed package (`node_modules/@ramimustaklem/instant/hooks/`) and are wired up by `.claude/settings.json`.
Not using Claude Code? Run `pnpm verify` before saying anything is done, and have the change reviewed against `.claude/agents/reviewer.md`.

## Where things go

| Path | What goes there |
|---|---|
| `src/pages/` | Routes. `pricing.astro` → `/pricing/`. Create with `pnpm new:page <slug> "Title" [--nav]`. |
| `src/components/` | Reusable `.astro` components with typed props, a scoped `<style>`, and a `<script>` only if needed. Create with `pnpm new:component Name`. |
| `src/pages/styleguide.astro` | Every component and variant, rendered once (`/styleguide/`, not indexed). Tests run against it. |
| `src/data/` | Data rendered at build time (`site.json`, lists as JSON, or content collections). |
| `src/styles/tokens.css` | The only place raw colors, fonts and sizes live. Restyle here. You may add tokens. |
| `src/styles/base.css` | Small global base. Prefer component styles. |
| `src/assets/` | Source images for `astro:assets` `<Image>`. |
| `public/` | Files copied as-is (favicon). |
| `tests/app/` | Your Playwright tests: one per component or behaviour. |

## Owner-controlled (write-blocked for agents)

- **Harness files, synced from the package** (`.instant/manifest.json` lists them): `AGENTS.md`, `CLAUDE.md`, `.claude/settings.json`, `.claude/agents/`, `.claude/skills/instant-*`, `.githooks/`, `tests/gates/`, `playwright.config.mjs`. The gate fails if any of these is edited.
- **Project config:** `AGENTS.project.md`, `instant.config.json` (budgets, LCP/CLS, CSP exceptions), `astro.config.mjs`, `tsconfig.json`, `package.json`, `pnpm-lock.yaml`, `src/layouts/`, `.github/`.
- Also `node_modules/`, `.git/` and `.instant/`. Adding, removing or updating dependencies is blocked as well.

If one of these is in your way, **stop and explain the problem to the user**. Never work around it.

## Hard rules (enforced)

1. **pnpm only.**
2. **Native HTML first.** `<details>`, `<dialog>` + `commandfor`, `popover`, `<form>`, CSS. See the `instant-native-first` skill. The gate prints advice and the reviewer blocks unjustified JS.
3. **Reuse.** Repeated markup becomes a component. Lists render from data. New components go in the styleguide.
4. **No frameworks or islands:** no `client:*`, no React/Vue/Svelte/Alpine/htmx, no `<ClientRouter>`.
5. **No raw HTML output:** no `set:html` or `is:inline` outside `src/layouts/`. `{expressions}` escape automatically.
6. **No HTML string sinks:** no `innerHTML`, `outerHTML`, `insertAdjacentHTML`, `document.write`, `eval` or `new Function`. Trusted Types makes them throw in production.
7. **No inline `style=`, `on*=` or `define:vars`.** The CSP is hash-based.
8. **Tokens only:** no raw hex, rgb() or hsl() outside `tokens.css`.
9. **Budgets:** each page ≤ 14 KB gzipped, ≤ 10 KB of JS, each asset ≤ 200 KB, LCP ≤ 1.5 s and CLS ≤ 0.01 on a throttled mobile profile.
10. **Images:** `astro:assets` `<Image>`, or `<img>` with `alt`, `width` and `height`.
11. **Accessibility:** zero axe WCAG 2.1 AA violations in light and dark mode. One `<h1>` per page, headings in order, real buttons, labelled controls.
12. **No third-party requests:** no CDNs, fonts, analytics or embeds unless the owner adds them to `instant.config.json`.
13. **No TODO placeholders,** including in `src/data/`.

## Workflow

1. Read the matching skill: `instant-add-page`, `instant-add-component` or `instant-native-first`.
2. Reuse components from `/styleguide/` before creating new ones.
3. Build. The hooks run the gate; fix anything red.
4. Add a test in `tests/app/` for any behaviour.
5. Before finishing, run `pnpm verify` and look at mobile and desktop screenshots of the pages you changed.
6. Commit or push only when the user asks: `git add …`, then `git commit -m "…"` as its own command so the review runs, then `git push`.
7. Report what changed, gzipped size and JS per page, LCP, any native-first advice you accepted or justified, and anything you couldn't do.

A human reviews anything that touches forms sending data, auth, payments or third parties.
