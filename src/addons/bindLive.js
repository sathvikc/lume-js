/**
 * Lume.js bindLive addon
 *
 * bindDom() for HTML that changes after load. bindDom() matches elements
 * once; bindLive() also binds elements that arrive later (htmx, Turbo,
 * fetch + innerHTML, a server island) and cleans up the bindings of
 * elements that leave, so swapped-out markup keeps no subscriptions.
 *
 * Usage:
 *   import { state } from 'lume-js';
 *   import { bindLive } from 'lume-js/addons';
 *
 *   const store = state({ cartCount: 0 });
 *   const stop = bindLive(document.body, store);
 *   // any <span data-bind="cartCount"> swapped in later shows the
 *   // current count; removed ones are unsubscribed
 *   stop(); // disconnect and clean up every binding
 *
 * Same signature, options and attribute semantics as bindDom(): data-bind,
 * the default handlers, options.handlers, data-bind-scope, and the root
 * element itself is never bound. Use it instead of bindDom() on a root,
 * not as well.
 *
 * Watches with one MutationObserver on the root (child list and the bound
 * attributes). Bindings are added and removed in a microtask after the DOM
 * change, before the browser paints. An element moved within the root
 * keeps its bindings; an element whose binding attribute changes (as in a
 * morph swap) is rebound. A handler's optional detach() runs whenever a
 * binding ends, so on() listeners don't outlive it.
 *
 * @security Same as bindDom(): binding attribute values are trusted as
 * state paths, and every element that later lands under the root is bound.
 * Only swap in trusted HTML.
 */

import { createBinder, inNestedScope, whenReady } from '../core/bindDom.js';
import { logError } from '../utils/log.js';

/**
 * Bind root's subtree to store now and as it changes.
 *
 * @param {HTMLElement} root
 * @param {object} store - reactive state from state()
 * @param {{ immediate?: boolean, handlers?: Array }} [options]
 * @returns {() => void} stops observing and removes every binding
 */
export function bindLive(root, store, options = {}) {
  if (!(root instanceof HTMLElement)) {
    throw new Error('bindLive() requires a valid HTMLElement as root');
  }
  if (!store || typeof store !== 'object') {
    throw new Error('bindLive() requires a reactive state object');
  }
  return whenReady(options.immediate, () => observe(root, store, options.handlers || []));
}

function observe(root, store, userHandlers) {
  // element -> its cleanups: unsubscribe functions, plus each applied handler
  // that has detach(). The map is also this call's owner token.
  const bound = new Map();
  let cleanups; // of the element being bound
  // A handler with detach() gets the owner token on every apply(). Others
  // pass untouched.
  const handlers = userHandlers.flat().map(h => h.detach ? {
    attr: h.attr,
    apply(el, val) {
      if (!bound.has(el)) cleanups.push(h);
      h.apply(el, val, bound);
    }
  } : h);
  const [selector, bind, stop] = createBinder(root, store, handlers);

  const bindOne = el => {
    if (!bound.has(el) && !inNestedScope(el, root)) {
      cleanups = [];
      bind(el, cleanups);
      bound.set(el, cleanups);
    }
  };
  // Detach last, and only what a rebind didn't apply again. This can run in
  // the middle of a click (between two listeners of one element), where a
  // listener that is removed and added back misses that click.
  const unbind = (el, rebind) => {
    const old = bound.get(el) || [];
    bound.delete(el);
    old.forEach(c => c.detach || c());
    if (rebind) bindOne(el);
    const now = bound.get(el) || [];
    old.forEach(c => c.detach && !now.includes(c) && detach(c, el, bound));
  };

  const added = node => {
    if (node.nodeType === 1 && root.contains(node)) {
      if (node.matches(selector)) bindOne(node);
      node.querySelectorAll(selector).forEach(bindOne);
    }
  };
  // Removed or moved out of root. A node moved within root shows up as a
  // removal too, but is still inside when the records are read: keep it,
  // unless it moved into a nested data-bind-scope, which another binder owns.
  const removed = node => {
    if (node.nodeType === 1 && (!root.contains(node) || inNestedScope(node, root))) {
      unbind(node);
      for (const el of node.getElementsByTagName('*')) unbind(el);
    }
  };
  const changed = el => {
    if (el !== root && root.contains(el)) unbind(el, el.matches(selector));
  };

  const observer = new MutationObserver(records => {
    for (const r of records) {
      if (r.type === 'attributes') changed(r.target);
      r.removedNodes.forEach(removed);
      r.addedNodes.forEach(added);
    }
  });
  observer.observe(root, {
    childList: true,
    subtree: true,
    // "[data-bind],[data-hidden],…" → ["data-bind", "data-hidden", …]
    attributeFilter: selector.slice(1, -1).split('],['),
  });

  root.querySelectorAll(selector).forEach(bindOne);

  return () => {
    observer.disconnect();
    bound.forEach((_, el) => unbind(el));
    stop();
  };
}

function detach(handler, el, owner) {
  try {
    handler.detach(el, owner);
  } catch (err) {
    logError(`[Lume.js] ${handler.attr}: detach error:`, err);
  }
}
