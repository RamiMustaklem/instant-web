# Site

Built with the [instant harness](https://github.com/RamiMustaklem/instant-web): Astro components compiled to plain HTML, a hash-based CSP, native-first rules, and an implementer + reviewer agent pair.

```bash
pnpm install
pnpm exec playwright install chromium
pnpm dev                    # local dev server
pnpm verify                 # every gate + browser test
claude --agent implementer  # build with the agent
```

- Project rules for agents: `AGENTS.project.md`
- Budgets, performance thresholds, CSP exceptions: `instant.config.json`
- Update the harness: bump `@ramimustaklem/instant`, run `pnpm install && pnpm instant sync`, and commit.
