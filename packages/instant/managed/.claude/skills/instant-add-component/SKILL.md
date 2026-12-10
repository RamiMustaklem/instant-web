---
name: instant-add-component
description: Create or change a reusable Astro component (card, section, nav, form field, list item, banner…). Use whenever markup repeats or a page needs a new UI building block.
---

# Add a component

## 1. Check what exists
Open `/styleguide/` and `src/components/`. Extend an existing component with a prop before creating a near-duplicate.

## 2. Generate it
`pnpm new:component PricingTable` creates `src/components/PricingTable.astro` and adds an example to the styleguide. Replace every TODO.

## 3. Shape
```astro
---
// One line: what it's for.
interface Props {
  title: string;
  href?: string;
  variant?: 'default' | 'highlight';
}
const { title, href, variant = 'default' } = Astro.props;
---

<article class:list={['card', variant]}>
  <h3>{href ? <a href={href}>{title}</a> : title}</h3>
  <slot />            <!-- children; use <slot name="footer" /> for extra areas -->
</article>

<style>
  .card { padding: var(--space-3); border: 1px solid var(--border); }
  .highlight { border-color: var(--accent); }
</style>
```

Rules:
- **Typed props** with an `interface Props`. Defaults go in the destructuring.
- **Escaping is automatic** in `{expressions}`. Never use `set:html` (blocked outside layouts).
- **Styles are scoped** `<style>` and use tokens only. Use `class:list` for variants. Never `style=` or `define:vars`.
- **Semantic root element:** `article`, `section`, `nav`, `figure`, `li`… Use `div` only when nothing fits.
- **Accessible by default:** a real `<button type="button">` for actions, and labelled controls. Pass `aria-*` through when the parent needs it.
- **No frameworks or `client:*`.** Components render to HTML at build time.

## 4. If it needs JS
First, check the `instant-native-first` skill. If JS is still needed, add a `<script>` to the component:
- It's bundled and deduplicated, and ships **only on pages that use the component**.
- Use one delegated listener on `document` keyed by a `data-*` attribute, so it works for every instance.
- Write to the DOM with `textContent`, `setAttribute`, `classList` or `hidden`. Never use HTML strings (Trusted Types blocks them).
- Announce results through `#status` (`aria-live`).
- The markup should still make sense without JS.
See `src/components/CopyButton.astro`.

## 5. Show and test it
- Put every variant in `src/pages/styleguide.astro`.
- Add `tests/app/<component>.spec.mjs` for behaviour, including a `javaScriptEnabled: false` case for zero-JS components. See `tests/app/components.spec.mjs`.
