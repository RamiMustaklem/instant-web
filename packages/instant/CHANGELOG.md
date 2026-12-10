# Changelog

## 0.3.0

First packaged release.

- `instant` CLI: `create`, `sync [--check|--force]`, `gate`, `check`, `verify`, `serve`, `new page|component`, `review last`.
- Astro integration (`@ramimustaklem/instant/astro`): enforces the static, inlined-CSS build; refuses UI-framework integrations; writes hash-based CSP headers (Netlify/Cloudflare `_headers`, Vercel Build Output API), sitemap, robots and `llms.txt` after each build.
- Managed harness files synced into projects and tracked in `.instant/manifest.json`: `AGENTS.md`, `CLAUDE.md`, implementer and reviewer agents, `instant-*` skills, hook settings, gate tests, Playwright config, git pre-commit hook. The gate fails on local edits and, in CI, on out-of-date files.
- Hooks run from the installed package: file and dependency guard, gate after edits and on stop, review-on-commit with the reviewer agent, and a push check that requires approved commits.
- Starter: native-first components (Section, Card, Disclosure, Popover, Modal, CopyButton), styleguide, `AGENTS.project.md`, CI, Netlify/Vercel config.
