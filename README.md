# instant

[![CI](https://github.com/RamiMustaklem/instant-web/actions/workflows/ci.yml/badge.svg)](https://github.com/RamiMustaklem/instant-web/actions/workflows/ci.yml)
[![License: MIT](https://img.shields.io/badge/license-MIT-blue.svg)](LICENSE)

A versioned **agent harness** for static Astro sites. Agents write the code; gates, hooks and a separate reviewer agent decide what ships.
Components compile to plain HTML. Each page inlines its CSS and ships JS only where a component needs it, with no framework runtime.

```
implementer agent ──edit──► gate ──git commit──► gate + reviewer agent ──► commit ──git push──► CI ──► edge
```

The harness is one package, **`@ramimustaklem/instant`**. Projects pin a version, and updating means bumping it.

## Start a project

```bash
pnpm dlx "github:RamiMustaklem/instant-web#instant-v0.3.0&path:/packages/instant" create my-site \
  --spec "github:RamiMustaklem/instant-web#instant-v0.3.0&path:/packages/instant"
cd my-site
pnpm install && pnpm exec playwright install chromium
# fill in src/data/site.json and AGENTS.project.md, then:
pnpm verify
claude --agent implementer
```

Once the package is on npm, this becomes `pnpm dlx @ramimustaklem/instant create my-site`.

## What a project gets

| | Owned by | |
|---|---|---|
| `AGENTS.md`, `CLAUDE.md` | harness | The rulebook for any agent |
| `.claude/agents/implementer.md`, `reviewer.md` | harness | Builder and read-only reviewer |
| `.claude/skills/instant-*` | harness | `instant-add-page`, `instant-add-component`, `instant-native-first` |
| `.claude/settings.json` | harness | Wires the hooks from `node_modules/@ramimustaklem/instant/hooks/` |
| `tests/gates/`, `playwright.config.mjs` | harness | axe (light and dark), CSP runtime, Trusted Types, keyboard, LCP/CLS |
| `.githooks/pre-commit` | harness | Runs `pnpm gate` for any tool |
| `AGENTS.project.md` | you | Project rules and context, read by both agents |
| `instant.config.json` | you | Budgets, performance thresholds, CSP exceptions |
| `astro.config.mjs` | you | Must include `instant()` |
| `src/`, `public/`, `tests/app/` | agents | The site and its tests |

**Harness files** are copied in by `instant sync` and listed in `.instant/manifest.json`. `pnpm gate` fails if any was edited locally. In CI it also fails if they're older than the installed package version. To customize, add your own skills and agents under other names, write rules in `AGENTS.project.md`, and use `instant.config.json`.

## Commands (inside a project)

| | |
|---|---|
| `pnpm dev` | Astro dev server |
| `pnpm gate` | Harness check, build (with CSP headers, sitemap and `llms.txt`), and static checks |
| `pnpm test` | Gate tests plus your `tests/app/` |
| `pnpm verify` | Everything |
| `pnpm new:page <slug> ["Title"] [--nav]` / `pnpm new:component <Name>` | Generators |
| `pnpm instant sync` | Bring the harness files up to the installed version |
| `pnpm instant review last` | Show the reviewer's review of `HEAD` |

## Updating a project

```bash
pnpm add -D "github:RamiMustaklem/instant-web#instant-v0.3.1&path:/packages/instant"   # or a version once on npm
pnpm instant sync        # updates agents, skills, gate tests…
pnpm verify && git commit -am "Update instant harness to 0.3.1"
```

Hooks, checks and the build integration update with the package itself. `sync` updates the copied files. Dependabot opens the version-bump PRs, and that PR's CI fails until you run `sync`, which is deliberate.

## How the review works

`git commit` (from Claude Code) runs `pnpm gate`, then `claude -p --agent reviewer` on the staged diff. Only `VERDICT: APPROVE` lets the commit through. The approval is stored per staged tree in `.git/instant-review/`, and `git push` requires every unpushed commit to be approved. Set `INSTANT_REVIEW_CMD` to use a different reviewer CLI (it reads the prompt on stdin).

## Recommended repo settings (per project)

- **Ruleset on `main`:** require a pull request; require status check `verify`; block force pushes and deletion.
- If you have a second reviewer: require review from Code Owners (`.github/CODEOWNERS`, after replacing `@OWNER`).

## Developing the harness

```
packages/instant/
  bin/instant.mjs     CLI
  lib/                integration, postbuild (CSP/llms.txt), check, sync, create, new, serve
  hooks/              guard, gate, review (run from node_modules in projects)
  managed/            files synced into projects
  starter/            files copied once by `create`
scripts/e2e.mjs       pack → create → install → verify → tamper check
```

- `pnpm e2e` runs the whole flow against the packed tarball (`CHROME_PATH=…` to use an installed Chrome).
- **Release:** bump `packages/instant/package.json`, add a `CHANGELOG.md` entry, then push the tag `instant-v<version>`. The release workflow runs e2e, creates a GitHub release, and publishes to npm if the `NPM_TOKEN` secret is set.

## License

MIT
