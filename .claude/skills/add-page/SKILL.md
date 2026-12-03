---
name: add-page
description: Add a new page/route to this static site. Use when asked to create a page, route, or section of the site.
---

# Add a page

1. Create `src/pages/<slug>.html`. The route will be `/<slug>/`.
2. The first line must be the page header:
   `<!--page {"title": "Short title", "description": "One sentence, under 160 characters."}-->`
3. Write body content only. The layout adds `<html>`, `<head>`, header, footer and `<main>`.
   - Exactly one `<h1>`, then `<h2>`/`<h3>` in order with no skipped levels.
   - Wrap themed blocks in `<section aria-labelledby="...">`.
   - Images: put them in `src/public/assets/`, reference them as `/assets/name.ext`, and always add `alt`, `width` and `height`.
4. If the page belongs in the main nav, add a link in `src/partials/header.html` with the `data-nav` attribute. The build marks the current page with `aria-current`.
5. Use existing classes and tokens. A new style goes in `src/styles/base.css` and uses `var(--…)` only.
6. Run `npm run verify`. The page also appears automatically in `sitemap.xml` and `llms.txt`.
