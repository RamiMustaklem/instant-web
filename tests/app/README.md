# App tests

Put Playwright tests for this site's own behaviour here: one `*.spec.mjs` per interaction or flow.

`tests/gates/` holds the owner-controlled checks that run on every page (axe, CSP, Trusted Types, keyboard, performance). Agents cannot edit those.

Example: `examples/demo/demo.spec.mjs`.
