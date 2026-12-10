---
name: instant-add-page
description: Add a new page or route to this Astro static site, including images and lists rendered from data. Use when asked to create a page, route, or section of the site.
---

# Add a page

1. Generate it: `pnpm new:page <slug> "Title"`, with `--nav` to add it to the header.
   Nested routes work: `pnpm new:page blog/first-post "First post"`.
2. Replace both TODOs. The gate fails while any remain.
   - `description`: one sentence, under 160 characters. It's used for search results, `llms.txt` and JSON-LD.
3. Build the body from components in `src/components/`, all shown on `/styleguide/`. Need something new? Use the `instant-add-component` skill. Don't paste repeated markup.
4. Structure:
   - Exactly one `<h1>`. Then use `<Section title="…">`, which gives an `<h2>` and a labelled landmark. Never skip heading levels.
   - Internal links end with a slash: `/pricing/`. The check fails on broken internal links.
5. **Lists come from data.** Put items in `src/data/<name>.json` (or a content collection for Markdown) and render them with `{items.map((item) => <Card …/>)}`. Never hand-copy list items.
6. **Images:** use `astro:assets`:
   ```astro
   ---
   import { Image } from 'astro:assets';
   import hero from '../assets/hero.jpg';
   ---
   <Image src={hero} alt="What the image shows" widths={[400, 800]} sizes="(min-width: 42rem) 42rem, 100vw" fetchpriority="high" loading="eager" />
   ```
   It generates sized, modern-format files with `width`/`height`. Images below the fold keep the default lazy loading. Put source images in `src/assets/`.
7. Page-only styles go in a `<style>` at the bottom of the page (scoped). Shared styles belong in a component, not in `base.css`.
8. Pages are prerendered on hover and listed in `sitemap.xml` and `llms.txt` automatically. Pass `noindex` to `<Base>` for pages that shouldn't be listed.
