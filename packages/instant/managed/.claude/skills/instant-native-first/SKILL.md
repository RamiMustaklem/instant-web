---
name: instant-native-first
description: Choose the built-in HTML/CSS feature instead of JavaScript for interactive UI (toggles, menus, modals, tabs, tooltips, carousels, form validation, sticky/scroll effects, theming). Use before writing any <script>, and when the gate prints native-first advice.
---

# Native first

The gate prints **native-first advice** when JS looks replaceable, and the reviewer treats unjustified cases as blocking. Go through this table before you write any JS.

| Need | Native solution | Component |
|---|---|---|
| Show/hide a block | `<details><summary>` | `Disclosure` |
| Accordion, one open at a time | `<details name="group">` | `Disclosure group="…"` |
| Tabs | Exclusive `<details name>` styled as tabs, or separate pages | |
| Menu, dropdown, tooltip, picker | `<button popovertarget="id">` + `<div popover>` | `Popover` |
| Modal / confirm | `<dialog>` + `<button commandfor="id" command="show-modal">`; close with `command="close"` or `<form method="dialog">` | `Modal` |
| Close on outside click | `<dialog closedby="any">`, popover light dismiss | |
| Positioning next to a trigger | CSS anchor positioning (`anchor-name`, `position-anchor`) | |
| Form validation | `required`, `type`, `pattern`, `min`/`max`, `:user-invalid` styling | |
| Submitting data | `<form method="post" action="…">` (needs owner approval for the endpoint) | |
| Sticky header or sidebar | `position: sticky` | |
| Carousel / slider | `scroll-snap-type` + `overflow-x: auto` | |
| Reveal on scroll, progress bars | CSS scroll-driven animations (`animation-timeline: view()`) | |
| Page transitions | Already on: `@view-transition { navigation: auto; }` | |
| Prefetch / instant navigation | Already on: Speculation Rules in the layout | |
| Dark mode | `light-dark()` tokens + `color-scheme` (already on) | |
| Responsive layout changes | Container queries `@container`, `:has()` | |
| Lazy images | `loading="lazy"` (default for `astro:assets`) | |
| Lists or data on the page | Render at build time from `src/data/` | |

## When JS is justified
Clipboard, reading live data that can't be built ahead of time, client-side search over a prebuilt index, or a browser API with no declarative form. Then:
- Put the `<script>` in the one component that needs it (see `instant-add-component`).
- Keep it small: a page's JS budget is 10 KB.
- Write one line in the commit message saying why native wasn't enough. The reviewer looks for it.

## Browser support
Most of these work in every current major browser. The newest ones (Invoker Commands, `closedby`, anchor positioning, scroll-driven animations) can lag in some browsers or older versions. Check support for your audience (caniuse.com), and make sure content stays reachable without them: degrade to visible content or a plain link, never to a dead button.
