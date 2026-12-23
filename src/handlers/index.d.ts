/**
 * Lume.js Handlers TypeScript Definitions
 *
 * Extend bindDom() with additional reactive data-* attribute capabilities.
 * Import from "lume-js/handlers" for tree-shaking.
 */

import type { Handler } from '../index.js';


/**
 * data-show="key" → Shows element when truthy (el.hidden = !val)
 * Inverse of built-in data-hidden.
 */
export const show: Handler;

/**
 * data-classname="key" → el.className = val (replaces full class string)
 * Use classToggle() for toggling individual classes.
 *
 * @example
 * ```typescript
 * bindDom(root, store, { handlers: [className] });
 * // <div data-classname="cardClass">...</div>
 * // store.cardClass = 'card card--error card--large';
 * ```
 */
export const className: Handler;

/**
 * Create a handler for any HTML boolean property.
 * Use for properties beyond the built-in hidden/disabled/checked/required.
 *
 * @param name - Property name (e.g., 'readonly', 'open')
 *
 * @example
 * ```typescript
 * bindDom(root, store, { handlers: [boolAttr('readonly')] });
 * // <input data-readonly="isReadonly" />
 * ```
 */
export function boolAttr(name: string): Handler;

/**
 * Create a handler for an ARIA attribute.
 * Use for ARIA attrs beyond the built-in aria-expanded/aria-hidden.
 * True/false states (aria-pressed, aria-selected…) get "true"/"false".
 * Attributes that hold text, an id or a number (aria-label, aria-valuenow,
 * aria-current…) get the value itself; null/undefined removes them.
 *
 * @param name - ARIA name, with or without "aria-" prefix
 *
 * @example
 * ```typescript
 * bindDom(root, store, { handlers: [ariaAttr('pressed')] });
 * // <button data-aria-pressed="isPressed">Toggle</button>
 * ```
 */
export function ariaAttr(name: string): Handler;

/**
 * Create handlers for CSS class toggling.
 * Each name creates a handler: data-class-{name}="key" → el.classList.toggle(name, Boolean(val))
 *
 * Returns an array — pass directly to handlers (auto-flattened by bindDom).
 *
 * @param names - CSS class names to create handlers for
 *
 * @example
 * ```typescript
 * bindDom(root, store, { handlers: [classToggle('active', 'loading')] });
 * // <div data-class-active="isActive" data-class-loading="isLoading">
 * ```
 */
export function classToggle(...names: string[]): Handler[];

/**
 * Create a handler for any string attribute (href, src, title, alt, etc.)
 * Sets the attribute value as a string. Removes attribute when null/undefined.
 *
 * @param name - HTML attribute name (e.g., 'href', 'src', 'title')
 * @throws {Error} If name is an event-handler attribute (`on*`, any case) or
 * `srcdoc`, because a store value there would run as code. Use `on()` for events.
 *
 * @example
 * ```typescript
 * bindDom(root, store, { handlers: [stringAttr('href')] });
 * // <a data-href="profileUrl">Profile</a>
 * ```
 */
export function stringAttr(name: string): Handler;

/**
 * Create handlers for declarative event wiring.
 * Each type creates a handler: data-on{type}="key" wires the function held
 * at that store key as a DOM event listener.
 *
 * Reactive like any binding: assigning a new function to the key re-wires
 * the listener; assigning null/undefined detaches it. Non-function truthy
 * values detach with a console warning.
 *
 * Returns an array — pass directly to handlers (auto-flattened by bindDom).
 *
 * @param types - DOM event types ('click', 'input', 'submit', ...)
 *
 * @example
 * ```typescript
 * const store = state({
 *   addTodo: (event: Event) => { ... }
 * });
 * bindDom(root, store, { handlers: [on('click')] });
 * // <button data-onclick="addTodo">Add</button>
 * ```
 */
export function on(...types: string[]): Handler[];

/** Form-related handlers preset (readonly) */
export const formHandlers: Handler[];

/** Additional ARIA handlers preset (pressed, selected, disabled) */
export const a11yHandlers: Handler[];

/**
 * One-import preset that enables all standard HTML attributes as reactive handlers.
 *
 * Includes:
 * - Boolean attributes: readonly, open, autofocus, controls, muted, inert, etc.
 * - String attributes: href, src, alt, title, placeholder, role, tabindex, etc.
 * - ARIA attributes: aria-pressed, aria-label, aria-describedby, aria-valuenow, etc.
 * - Show handler: data-show (inverse of data-hidden)
 *
 * @returns Flat array of handlers — pass directly to bindDom options.
 *
 * @example
 * ```typescript
 * import { htmlAttrs } from 'lume-js/handlers';
 *
 * bindDom(document.body, store, { handlers: [htmlAttrs()] });
 * // <a data-href="url">Link</a>
 * // <input data-readonly="isLocked" />
 * // <div data-aria-label="labelText">...</div>
 * ```
 */
export function htmlAttrs(): Handler[];
