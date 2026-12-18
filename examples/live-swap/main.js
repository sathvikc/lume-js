import { state, effect } from 'lume-js';
import { bindLive } from 'lume-js/addons';

const store = state({ user: 'Ada', cart: 0, hasItems: false, swaps: 0 });

// Derived key for data-hidden: hide "empty" text once something is in the cart.
effect(() => { store.hasItems = store.cart > 0; });

// The one line this example is about. Everything under <body> is bound now,
// and whatever is swapped in later is bound when it arrives.
bindLive(document.body, store);

// A stand-in for the server and for htmx: fetch a fragment and put it in
// the target. Here the "response" is a <template> already in the page,
// returned after a short delay, as a network request would be.
function fakeFetch(name) {
  return new Promise(resolve => {
    setTimeout(() => resolve(document.getElementById(`fragment-${name}`).innerHTML), 120);
  });
}

async function swap(name, targetSelector) {
  const target = document.querySelector(targetSelector);
  target.setAttribute('aria-busy', 'true');
  const html = await fakeFetch(name);
  target.innerHTML = html; // trusted HTML from our own "server"
  target.removeAttribute('aria-busy');
  store.swaps++;
}

// Plain event delegation, so buttons inside swapped HTML work too.
document.addEventListener('click', e => {
  const swapButton = e.target.closest('[data-swap]');
  if (swapButton) swap(swapButton.dataset.swap, swapButton.dataset.target);
  if (e.target.closest('[data-add]')) store.cart++;
  if (e.target.closest('[data-clear]')) store.cart = 0;
});
