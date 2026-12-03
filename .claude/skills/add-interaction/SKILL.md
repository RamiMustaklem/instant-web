---
name: add-interaction
description: Add interactive behaviour (toggles, menus, modals, copy buttons, client-side enhancements) to this static site. Use before writing any JavaScript.
---

# Add an interaction

## 1. Try zero JS first, in this order

| Need | Use |
|---|---|
| Show/hide content | `<details>` / `<summary>` |
| Menu, tooltip, small overlay | `popover` + `popovertarget` |
| Modal | `<dialog>` (opening it needs one action, see below) |
| Submit data | `<form method="post" action="/api/...">` to a serverless function |
| Page-to-page animation | Already on: `@view-transition` in base.css |
| Tabs / accordion | Exclusive `<details name="group">` |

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
- Do not add another `addEventListener('click', …)`. The single delegated listener dispatches every action.
- Change the DOM with `textContent`, `setAttribute`, `classList`, `hidden` or `createElement`. Never use HTML strings.
- Announce async results via `announce('…')` (an `aria-live` region).
- The page must still work, or fail gracefully, with JS disabled.
- Add a Playwright test in `tests/` for the behaviour.

Run `npm run verify`.
