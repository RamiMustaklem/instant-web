---
name: add-page
description: Add a new page/route to this static site. Use when asked to create a page, route, or section of the site.
---

# Add a page

1. Generate it: `npm run new:page -- <slug> "Page title"`, with `--nav` to add it to the main nav.
   This creates `src/pages/<slug>.html` → `/<slug>/` with the right structure.
2. Replace both TODOs. The gate fails while any remain.
   - `description`: one sentence, under 160 characters. It shows in search results, `llms.txt` and JSON-LD.
3. Write body content only. The layout adds `<html>`, `<head>`, header, footer and `<main>`.
   - Exactly one `<h1>`, then `<h2>`/`<h3>` in order with no skipped levels.
   - Wrap themed blocks in `<section aria-labelledby="…">`.
   - Images go in `src/public/assets/`, referenced as `/assets/name.ext`, always with `alt`, `width` and `height`.
     Keep images below the fold lazy: `loading="lazy" decoding="async"`. Give the hero image `fetchpriority="high"`.
4. Use existing classes and tokens. New styles go in `src/styles/base.css` and use `var(--…)` only.
5. Links between pages use trailing slashes: `/pricing/`. The check fails on broken internal links.
6. The page appears automatically in `sitemap.xml` and `llms.txt` and is prerendered on hover.
