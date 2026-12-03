# Demo pages

The original demo: native `<details>` and `popover` with zero JS, a `data-action` copy button, and an image asset. It isn't built; it's a reference for agents and people.

To try it in the site:

```bash
cp examples/demo/pages/*.html src/pages/
mkdir -p src/public/assets && cp examples/demo/assets/diagram.svg src/public/assets/
cp examples/demo/demo.spec.mjs tests/app/
npm run verify
```

Add `<li><a href="/about/" data-nav>About</a></li>` to `src/partials/header.html` if you want it in the nav.
