/**
 * Lume-JS — All-in-one entry point
 *
 * Re-exports core, addons, and handlers for IIFE / CDN builds.
 * Not intended for direct import in modular apps (use lume-js, lume-js/addons,
 * lume-js/handlers instead).
 *
 * Addons are listed by name rather than `export *` so the global bundle can
 * leave one out: bindLive() is not included yet, because it would take
 * lume.global.js past its 8 KB budget. Load it from addons.min.mjs or the
 * npm package instead.
 */

export * from './index.js';
export {
  computed,
  watch,
  repeat,
  defaultFocusPreservation,
  defaultScrollPreservation,
  createDebugPlugin,
  debug,
  withPlugins,
  createCleanupGroup,
  hydrateState,
  persist,
  isReactive,
} from './addons/index.js';
export * from './handlers/index.js';
