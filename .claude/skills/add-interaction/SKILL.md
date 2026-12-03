---
name: add-interaction
description: Add interactive behaviour (toggles, menus, modals, tabs, copy buttons, forms, client-side enhancements) to this static site. Use before writing any JavaScript.
---

# Add an interaction

## 1. Try zero JS first, in this order

| Need | Use |
|---|---|
| Show/hide content | `<details>` / `<summary>` |
| Accordion (one open at a time) | `<details name="group">` (exclusive accordion) |
| Menu, tooltip, small overlay | `popover` + `<button popovertarget="id">` |
| Modal | `<dialog>`. Opening it needs one action (below); closing works with `<form method="dialog">`. |
| Submit data | `<form method="post" action="/api/…">` to a serverless function (needs owner approval) |
| Page-to-page animation | Already on: cross-document view transitions in base.css |

The demo in `examples/demo/` shows `details`, `popover` and a copy action working.

## 2. If JS is truly needed

Add a named action to the `actions` map in `src/js/app.js`:

```js
const actions = {
  'open-dialog'(el) {
    document.getElementById(el.dataset.target)?.showModal();
  },
};
```

Then in HTML: `<button type="button" data-action="open-dialog" data-target="my-dialog">Open</button>`

Rules:
- Don't add another `addEventListener('click', …)`. The single delegated listener dispatches every action. The check fails on a second one.
- Change the DOM with `textContent`, `setAttribute`, `classList`, `hidden`, `createElement` or `<template>.content.cloneNode()`. Never use HTML strings.
- Announce async results with `announce('…')` (an `aria-live` region).
- The page must still work, or degrade gracefully, with JS disabled.
- Stay inside the 10 KB JS budget. If you're near it, the design is too JS-heavy.

## 3. Test it

Add `tests/app/<feature>.spec.mjs`. See `examples/demo/demo.spec.mjs` for the pattern, including a no-JS check.
