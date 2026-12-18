/**
 * Brand symbol stamped on every object passed to state().
 *
 * Uses the global symbol registry (Symbol.for) so independent copies of
 * lume-js on the same page (e.g. a CDN build next to a bundled chunk)
 * agree on the same brand. This is a type tag for reliable detection
 * (see isReactive in addons), not a security boundary — any code can
 * stamp it.
 *
 * Kept in its own stateless module so addons can import it without pulling
 * in the state kernel: the minified addons build loads the core from
 * index.min.mjs and must not bundle a second copy of it (see scripts/build.js).
 *
 * Internal API — not re-exported from the package root.
 */
export const REACTIVE_BRAND = Symbol.for('lume.reactive');
