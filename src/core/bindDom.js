// src/core/bindDom.js
/**
 * Lume-JS DOM Binding
 *
 * Binds reactive state to DOM elements using data-* attributes.
 *
 * Built-in attributes (always available):
 *   data-bind="key"           → Two-way binding for inputs, textContent for others
 *   data-hidden="key"         → Toggles hidden (truthy = hidden)
 *   data-disabled="key"       → Toggles disabled (truthy = disabled)
 *   data-checked="key"        → Toggles checked (for checkboxes/radios)
 *   data-required="key"       → Toggles required (truthy = required)
 *   data-aria-expanded="key"  → Sets aria-expanded to "true"/"false"
 *   data-aria-hidden="key"    → Sets aria-hidden to "true"/"false"
 *   data-bind-scope           → Boundary: an outer bindDom() skips everything
 *                               inside it (the element's own attributes still bind)
 *
 * Extensible via handlers option:
 *   import { show, classToggle } from 'lume-js/handlers';
 *   bindDom(root, store, { handlers: [show, classToggle('active')] });
 *
 * Custom handlers:
 *   const tooltip = { attr: 'data-tooltip', apply(el, val) { el.title = val ?? ''; } };
 *   bindDom(root, store, { handlers: [tooltip] });
 *
 * Usage:
 *   import { bindDom } from "lume-js";
 *   const cleanup = bindDom(document.body, store);
 *
 * @security `data-bind` attribute values are trusted as state paths (never
 * evaluated as expressions). If an attacker can inject `data-bind`
 * attributes into the DOM, they can subscribe to any reachable reactive state.
 * Ensure your HTML is trusted or sanitize it before calling bindDom().
 */

import { logWarn } from '../utils/log.js';

// --- Default Handlers (always active, backwards compatible) ---

const boolHandler = (name) => ({
  attr: `data-${name}`,
  apply(el, val) { el[name] = Boolean(val); }
});

const ariaHandler = (name) => ({
  attr: `data-${name}`,
  apply(el, val) { el.setAttribute(name, val ? 'true' : 'false'); }
});

const DEFAULT_HANDLERS = [
  boolHandler('hidden'),
  boolHandler('disabled'),
  boolHandler('checked'),
  boolHandler('required'),
  ariaHandler('aria-expanded'),
  ariaHandler('aria-hidden'),
];

/**
 * Merge default and user handlers.
 * User handlers override defaults with same attr (Map deduplicates).
 * User handler arrays are flattened one level (supports classToggle()).
 */
function mergeHandlers(defaults, userHandlers) {
  if (!userHandlers.length) return defaults;
  const merged = new Map();
  for (const h of defaults) merged.set(h.attr, h);
  for (const h of userHandlers.flat()) merged.set(h.attr, h);
  return [...merged.values()];
}

/**
 * DOM binding for reactive state
 */
export function bindDom(root, store, options = {}) {
  if (!(root instanceof HTMLElement)) {
    throw new Error('bindDom() requires a valid HTMLElement as root');
  }
  if (!store || typeof store !== 'object') {
    throw new Error('bindDom() requires a reactive state object');
  }

  const { immediate = false, handlers = [] } = options;

  const performBinding = () => {
    const [selector, bind, stop] = createBinder(root, store, handlers);
    const cleanups = [stop];
    // A nested scope is always a descendant of root, so with none on the
    // page skip the per-element closest() walk (the common case).
    const scoped = root.querySelector('[data-bind-scope]');
    for (const el of root.querySelectorAll(selector)) {
      if (!scoped || !inNestedScope(el, root)) bind(el, cleanups);
    }
    return () => cleanups.forEach(c => c());
  };

  return whenReady(immediate, performBinding);
}

/**
 * Run start() now, or on DOMContentLoaded while the document is still
 * loading (unless immediate). Returns a cleanup that also cancels a start
 * that hasn't happened yet.
 *
 * Exported for internal reuse by the bindLive addon. Not part of the public
 * package API.
 */
export function whenReady(immediate, start) {
  if (immediate || document.readyState !== 'loading') return start();
  let cleanup = null;
  const onReady = () => { cleanup = start(); };
  document.addEventListener('DOMContentLoaded', onReady, { once: true });
  return () => cleanup ? cleanup() : document.removeEventListener('DOMContentLoaded', onReady);
}

/**
 * Set up binding for one root: merges handlers, compiles the selector and
 * adds the delegated input listener for two-way bindings. Returns
 * [selector, bind, stop]: bind(el, cleanups) binds one element's own
 * attributes and pushes their cleanups; stop() removes the listener.
 * (An array, not an object: property names survive minification.)
 *
 * Exported for internal reuse (the bindLive addon binds elements one at a
 * time as they enter the DOM). Not part of the public package API.
 */
export function createBinder(root, store, userHandlers) {
  const handlers = mergeHandlers(DEFAULT_HANDLERS, userHandlers);
  const bindingMap = new WeakMap();
  const inputHandler = e => {
    const binding = bindingMap.get(e.target);
    // $-keys are the store's meta API ($subscribe, ...): typing must never
    // overwrite them, or a stray data-bind="$subscribe" breaks the store.
    if (binding?.target && binding.key[0] !== '$') binding.target[binding.key] = getInputValue(e.target);
  };
  root.addEventListener("input", inputHandler);
  return [
    ['[data-bind]', ...handlers.map(h => `[${h.attr}]`)].join(','),
    (el, cleanups) => bindElement(el, store, handlers, bindingMap, cleanups),
    () => root.removeEventListener("input", inputHandler),
  ];
}

/**
 * Bind one element's data-bind and handler attributes, collecting cleanups.
 */
function bindElement(el, store, handlers, bindingMap, cleanups) {
  // data-bind (two-way) — always in core, special handling
  if (el.hasAttribute('data-bind')) {
    const c = handleDataBind(el, store, el.getAttribute('data-bind'), bindingMap);
    if (c) cleanups.push(c);
  }

  // All registered handlers (default + user)
  for (const handler of handlers) {
    if (el.hasAttribute(handler.attr)) {
      const c = applyHandler(el, store, el.getAttribute(handler.attr), handler);
      if (c) cleanups.push(c);
    }
  }
}

/**
 * True when el sits inside a data-bind-scope below root: that region
 * belongs to another bindDom(). The scope element itself is not inside.
 * Exported for internal reuse by the bindLive addon.
 */
export function inNestedScope(el, root) {
  const scope = el.parentElement.closest('[data-bind-scope]');
  return scope !== null && scope !== root && root.contains(scope);
}

/**
 * Apply a handler to an element via subscription.
 */
function applyHandler(el, store, path, handler) {
  return watchPath(store, path, val => handler.apply(el, val));
}

/**
 * Handle data-bind (two-way for inputs, textContent for others).
 * For inputs, the delegated input listener writes to whichever object the
 * path currently ends on, so typing follows a replaced intermediate state.
 */
function handleDataBind(el, store, path, bindingMap) {
  if (!isFormInput(el)) return watchPath(store, path, val => applyBindValue(el, val));
  // One slot per binding, updated in place: the input listener writes to
  // whatever this binding currently ends on, and to nothing once it stops.
  // (bindLive always runs an element's old cleanup before rebinding it.)
  const slot = {};
  bindingMap.set(el, slot);
  const stop = watchPath(store, path, (val, target, key) => {
    slot.target = target;
    slot.key = key;
    applyBindValue(el, val);
  });
  return () => {
    if (stop) stop();
    bindingMap.delete(el);
  };
}

/**
 * Subscribe to a state path, calling onValue(val, target, key) with the leaf
 * value and the object that currently holds it. Returns an unsubscribe, or
 * null when there is nothing to bind.
 */
function watchPath(store, path, onValue) {
  return path ? link(store, path.split('.'), 0, path, onValue) : null;
}

/**
 * Bind keys[i..] starting from obj. Plain objects and arrays are stepped
 * through once, without subscribing (they cannot notify), so list.0.name
 * works with an array of states. The first reactive object takes over in
 * follow(). The leaf key must sit on a reactive object, else it warns.
 * Returns null when nothing was bound (follow() then renders undefined;
 * a null/undefined step is quiet, since that is how async data starts).
 */
function link(obj, keys, i, path, onValue) {
  while (obj != null && !obj.$subscribe) {
    if (typeof obj !== 'object' || i === keys.length - 1 || !(keys[i] in obj)) {
      logWarn(`[Lume.js] Path "${path}" is not reactive at "${keys[i]}"`);
      return null;
    }
    obj = obj[keys[i++]];
  }
  return obj == null ? null : follow(obj, keys, i, path, onValue);
}

/**
 * Subscribe to keys[i] on reactive obj. The leaf key calls onValue directly
 * (a flat path is exactly one $subscribe). An intermediate key re-links
 * everything below it whenever it changes, so replacing user (or assigning
 * it after null) moves the binding to the new object.
 */
function follow(obj, keys, i, path, onValue) {
  const key = keys[i];
  if (i === keys.length - 1) return obj.$subscribe(key, val => onValue(val, obj, key));
  let unlinkInner = null;
  const unsub = obj.$subscribe(key, next => {
    if (unlinkInner) unlinkInner();
    unlinkInner = !(key in obj)
      ? logWarn(`[Lume.js] Path "${path}" is not reactive at "${key}"`)
      : link(next, keys, i + 1, path, onValue);
    if (!unlinkInner) onValue(undefined, null, keys[keys.length - 1]);
  });
  return () => {
    unsub();
    if (unlinkInner) unlinkInner();
    unlinkInner = null;
  };
}

/**
 * Update element with value (for data-bind).
 *
 * Exported for internal reuse (e.g. the repeat addon's template bindings)
 * so addon and core data-bind semantics never drift. Not part of the
 * public package API.
 */
export function applyBindValue(el, val) {
  if (el.tagName === "INPUT") {
    if (el.type === "checkbox") el.checked = Boolean(val);
    else if (el.type === "radio") el.checked = el.value === String(val);
    // Skip when the field already reads as val: assigning would wipe a
    // half-typed number ("1e-" reads as NaN) and move the caret.
    else if (!Object.is(getInputValue(el), val)) el.value = val ?? '';
  } else if (el.tagName === "TEXTAREA" || el.tagName === "SELECT") {
    el.value = val ?? '';
  } else {
    setText(el, val ?? '');
  }
}

/**
 * Write text into an element. Its one text node is updated in place
 * instead of replaced: half the work, the node (and anything holding it)
 * survives, and MutationObservers on the page see no child-list change.
 * An empty value still goes through textContent so the element is :empty.
 */
function setText(el, s) {
  const text = el.firstChild;
  if (s !== '' && text instanceof Text && !text.nextSibling) text.data = s;
  else el.textContent = s;
}

/**
 * Get value from input
 */
function getInputValue(el) {
  if (el.type === "checkbox") return el.checked;
  if (el.type === "number" || el.type === "range") return el.valueAsNumber;
  return el.value;
}

/**
 * Check if element is form input
 */
function isFormInput(el) {
  return el.tagName === "INPUT" || el.tagName === "TEXTAREA" || el.tagName === "SELECT";
}