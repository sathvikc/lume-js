/**
 * Lume-JS Reactive State Core
 *
 * Provides minimal reactive state with standard JavaScript.
 * Features automatic microtask batching for performance.
 * Read tracking is opt-in via withReadObserver — state.js has zero permanent
 * dependency on effect.js or any other module.
 *
 * Features:
 * - Lightweight and Go-style
 * - Explicit nested states
 * - $subscribe for listening to key changes
 * - Cleanup with unsubscribe
 * - Per-state microtask batching for writes
 * - Scope-based read tracking via withReadObserver (multi-observer safe)
 *
 * Usage:
 *   import { state } from "lume-js";
 *
 *   const store = state({ count: 0 });
 *   const unsub = store.$subscribe("count", val => console.log(val));
 *   unsub(); // cleanup
 */

import { logError, logWarn } from '../utils/log.js';

// Per-state batching – each state object maintains its own microtask flush.
// This keeps effects simple and aligned with Lume's minimal philosophy.

/**
 * Creates a reactive state object.
 *
 * @param {Object} obj - Initial state object (must be plain object)
 * @returns {Proxy} Reactive proxy with $subscribe method
 *
 * @example
 * const store = state({ count: 0 });
 */

// Active read observers — only populated during withReadObserver scopes.
// This keeps state.js pure: tracking only happens when someone explicitly
// asks to observe reads within a synchronous function call.
//
// Note: This Set is module-level, so all reactive state instances and effects
// within the SAME module instance share it. This is standard behavior for
// auto-tracking reactive libraries (Vue, MobX, Solid, etc.). Multiple copies
// of the lume-js module (e.g. from different bundled chunks) each get their
// own independent Set via ES module / CommonJS isolation.
const readers = new Set();

/**
 * Run a function with a read observer active.
 * The observer receives (proxy, key, registerEffect) for every property read.
 * Multiple observers can be active simultaneously (nested effects, devtools, etc.)
 *
 * Internal API — used by effect.js for auto-tracking. May be stabilized
 * for third-party addons in a future release.
 *
 * @security The observer sees reads from ALL state instances within the same
 * module instance, including nested scopes. Only pass trusted observer functions.
 * A future scoped variant (e.g., scopedReadObserver(store, fn)) may limit
 * observation to a single state instance.
 *
 * @param {function} onRead - Called on each property access inside fn
 * @param {function} fn - The function to run under observation
 */
export function withReadObserver(onRead, fn) {
  readers.add(onRead);
  try {
    return fn();
  } finally {
    readers.delete(onRead);
  }
}

export function state(obj) {
  // Validate input
  if (!obj || typeof obj !== 'object' || Array.isArray(obj)) {
    throw new Error('state() requires a plain object');
  }
  if (Object.isFrozen(obj) || Object.isSealed(obj)) {
    throw new Error('state() requires a mutable plain object');
  }

  // Guard the exact fixed-key representation before any object mutation.
  if (Object.getPrototypeOf(obj) !== Object.prototype || !Object.isExtensible(obj)) {
    throw new Error('Fixed schema requires a fresh extensible plain object');
  }
  const fixedKeys = Reflect.ownKeys(obj);
  for (const key of fixedKeys) {
    const descriptor = Object.getOwnPropertyDescriptor(obj, key);
    if (typeof key !== 'string' || key.startsWith('$') || key in Object.prototype ||
        key === 'prototype' || !descriptor.enumerable || !descriptor.writable ||
        !descriptor.configurable || !Object.prototype.hasOwnProperty.call(descriptor, 'value')) {
      throw new Error('Fixed schema requires ordinary non-reserved own data properties');
    }
  }

  // Object.create(null) - no prototype chain lookups
  const listeners = Object.create(null);
  const pendingNotifications = new Map(); // Per-state pending changes
  const pendingEffects = new Set(); // Dedupe effects per state
  const beforeFlushHooks = [];
  let flushScheduled = false;

  /**
   * Schedule a single microtask flush for this state object.
   *
   * Flush order per state:
   * 1) Notify subscribers for changed keys (key → subscribers)
   * 2) Run each queued effect exactly once (Set-based dedupe)
   * 3) Repeat up to 100 iterations to handle cascading updates,
   *    then log an error to prevent infinite loops.
   *
   * Notes:
   * - Batching is per state; effects that depend on multiple states
   *   may run once per state that changed (by design).
   */
  function scheduleFlush() {
    if (flushScheduled) return;

    flushScheduled = true;
    // eslint-disable-next-line sonarjs/cognitive-complexity -- single-pass flush loop: hooks → subscribers → effects → cycle detection; must stay atomic
    queueMicrotask(() => {
      let iterations = 0;
      const MAX_ITERATIONS = 100;

      try {
        while ((pendingNotifications.size > 0 || pendingEffects.size > 0) && iterations < MAX_ITERATIONS) {
          iterations++;

          // Run registered before-flush hooks (e.g. plugin onNotify)
          for (let i = 0; i < beforeFlushHooks.length; i++) {
            try {
              beforeFlushHooks[i]();
            } catch (err) {
              logError('[Lume.js state] Error in beforeFlush hook:', err);
            }
          }

          // Notify all subscribers of changed keys
          for (const [key, value] of pendingNotifications) {
            if (listeners[key]) {
              const subs = listeners[key];
              let i = 0;
              while (i < subs.length) {
                const fn = subs[i];
                try {
                  fn(value);
                } catch (err) {
                  logError(`[Lume.js state] Error notifying subscriber for key "${String(key)}":`, err);
                }
                // Only advance if fn wasn't removed (something shifted into its place)
                if (subs[i] === fn) i++;
              }
            }
          }

          pendingNotifications.clear();

          // Run each effect exactly once (Set deduplicates)
          const effects = new Array(pendingEffects.size);
          let idx = 0;
          for (const effect of pendingEffects) {
            effects[idx++] = effect;
          }
          pendingEffects.clear();
          for (let i = 0; i < effects.length; i++) {
            try {
              effects[i]();
            } catch (err) {
              logError('[Lume.js state] Error in effect:', err);
            }
          }
        }
      } finally {
        flushScheduled = false;
      }

      if (iterations >= MAX_ITERATIONS) {
        logError(
          '[Lume.js state] Maximum flush iterations reached (100). ' +
          'This usually indicates an infinite loop caused by an effect or computed mutating state it depends on.'
        );
      }
    });
  }

  // Brand symbol for type-level reactive identification
  const REACTIVE_BRAND = Symbol('lume.reactive');
  obj[REACTIVE_BRAND] = true;

  // Defined once per state instance — not per property read — to avoid per-read closure allocation.
  const registerEffect = (key, executeFn) => {
    if (!listeners[key]) listeners[key] = [];

    const callback = () => {
      pendingEffects.add(executeFn);
    };

    listeners[key].push(callback);

    return () => {
      if (listeners[key]) {
        const idx = listeners[key].indexOf(callback);
        if (idx !== -1) {
          listeners[key].splice(idx, 1);
          if (listeners[key].length === 0) delete listeners[key];
        }
      }
    };
  };

  // Research-only fixed-schema representation; no Proxy. The original
  // object is a fresh private literal. Descriptors/reflection, unknown keys,
  // mutable schema, reserved names and external owner aliases are outside
  // this contract. A shallow value keeps its original reference identity.
  const proxy = obj;
  for (const key of Object.keys(obj)) {
    let value = obj[key];
    Object.defineProperty(obj, key, {
      enumerable: true,
      configurable: false,
      get() {
        if (readers.size > 0) {
          for (const reader of readers) reader(proxy, key, registerEffect);
        }
        return value;
      },
      set(next) {
        if (Object.is(value, next)) return;
        value = next;
        pendingNotifications.set(key, next);
        scheduleFlush();
      }
    });
  }

  /**
   * Subscribe to changes for a specific key.
   * Calls the callback immediately with the current value.
   * Returns an unsubscribe function for cleanup.
   *
   * @param {string} key - Property key to watch
   * @param {function} fn - Callback function
   * @returns {function} Unsubscribe function
   */
  // Set on obj (not proxy) to avoid triggering the set trap.
  // The get trap already returns target[key] directly for $-prefixed keys.
  /**
   * Register a callback to run before each flush.
   * Returns an unsubscribe function.
   */
  obj.$beforeFlush = (fn) => {
    if (typeof fn !== 'function') {
      throw new Error('$beforeFlush requires a function');
    }
    if (beforeFlushHooks.indexOf(fn) === -1) {
      beforeFlushHooks.push(fn);
    }
    return () => {
      const idx = beforeFlushHooks.indexOf(fn);
      if (idx !== -1) {
        beforeFlushHooks.splice(idx, 1);
      }
    };
  };

  const MAX_SUBSCRIBERS = 1000;

  obj.$subscribe = (key, fn) => {
    if (!fixedKeys.includes(key)) throw new Error('Unknown fixed reactive key');
    if (typeof fn !== 'function') {
      throw new Error('Subscriber must be a function');
    }

    if (!listeners[key]) listeners[key] = [];
    if (listeners[key].length >= MAX_SUBSCRIBERS) {
      logWarn(`[Lume.js state] Subscriber limit (${MAX_SUBSCRIBERS}) reached for key "${key}". New subscriber ignored.`);
      return () => {};
    }
    listeners[key].push(fn);

    // Call immediately with current value (NOT batched)
    fn(proxy[key]);

    // Return unsubscribe function
    return () => {
      if (listeners[key]) {
        const idx = listeners[key].indexOf(fn);
        if (idx !== -1) {
          listeners[key].splice(idx, 1);
          if (listeners[key].length === 0) delete listeners[key];
        }
      }
    };
  };

  Object.preventExtensions(obj);
  return proxy;
}
