// The only JS shipped to the browser. Rules (enforced by check.mjs):
// - one delegated listener; behaviour is registered by name in `actions`
// - write to the DOM with textContent / setAttribute only (Trusted Types blocks HTML sinks)
// - no frameworks, no imports from the network

const actions = {
  copy(el) {
    const source = document.getElementById(el.dataset.target);
    if (!source) return;
    navigator.clipboard.writeText(source.textContent.trim()).then(
      () => announce('Copied to clipboard'),
      () => announce('Copy failed')
    );
  },
};

function announce(message) {
  const status = document.getElementById('status');
  if (status) status.textContent = message;
}

document.addEventListener('click', (event) => {
  const el = event.target.closest('[data-action]');
  if (!el) return;
  const action = actions[el.dataset.action];
  if (action) action(el, event);
});
