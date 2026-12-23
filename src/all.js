/**
 * Lume-JS — All-in-one entry point
 *
 * Re-exports core, addons, and handlers for IIFE / CDN builds.
 * Not intended for direct import in modular apps (use lume-js, lume-js/addons,
 * lume-js/handlers instead).
 *
 * Addons are listed by name rather than `export *` so a new addon joins the
 * global bundle only on purpose: lume.global.js has its own size budget.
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
  bindLive,
} from './addons/index.js';
export * from './handlers/index.js';
