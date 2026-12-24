/**
 * Create handlers for declarative event wiring.
 * Each type creates a handler: data-on{type}="key" wires the function held
 * at that store key as a DOM event listener.
 *
 *   <button data-onclick="addTodo">Add</button>
 *
 *   const store = state({
 *     addTodo: (event) => { ... }   // a plain function in state
 *   });
 *   bindDom(root, store, { handlers: [on('click')] });
 *
 * Reactive like any binding: assigning a new function to the key re-wires
 * the listener; assigning null/undefined detaches it.
 *
 * Returns an array — pass directly to handlers (auto-flattened by bindDom).
 *
 * @security Same trust model as data-bind: an injected data-on* attribute
 * can only reference functions that already exist in reachable state — no
 * expressions, no eval. Ensure your HTML is trusted or sanitized.
 *
 * Note: bindDom's cleanup stops future re-wiring but does not detach
 * listeners already attached to elements that remain in the DOM. Discard
 * the bound subtree (the normal SPA teardown) to drop them. bindLive()
 * detaches them itself, through detach().
 *
 * @param {...string} types - DOM event types ('click', 'input', 'submit', ...)
 * @returns {Array<{ attr: string, apply: function }>}
 */

import { logWarn } from '../utils/log.js';

// element → Map<eventType, [listener, owner]> — tracks what we attached so a
// re-assigned store key swaps the listener instead of stacking a second one.
// listener is null when there is none; owner is the bindLive() call that
// attached it (undefined for bindDom()).
const attached = new WeakMap();

export function on(...types) {
  return types.map(type => ({
    attr: `data-on${type}`,
    apply(el, val, owner) {
      const byType = attached.get(el) || new Map();
      const prev = byType.get(type)?.[0];
      let next = null;

      if (typeof val === 'function') next = val;
      else if (val != null) logWarn(`[Lume.js] on('${type}'): bound value is not a function — listener detached`);

      // The same listener stays in place and only changes owner: removed and
      // added back during a click, it would miss that click.
      if (next !== prev) {
        if (prev) el.removeEventListener(type, prev);
        if (next) el.addEventListener(type, next);
      }
      attached.set(el, byType.set(type, [next, owner]));
    },
    // An element that moved to another live root may already carry that
    // root's listener, so only the owner that attached one can detach it.
    detach(el, owner) {
      if (attached.get(el)?.get(type)?.[1] === owner) this.apply(el);
    }
  }));
}
