/**
 * Lume-JS Computed Addon
 * 
 * Creates computed values that automatically update when dependencies change.
 * Uses core effect() for automatic dependency tracking.
 * 
 * Usage:
 *   import { computed } from "lume-js/addons";
 *   
 *   const doubled = computed(() => store.count * 2);
 *   console.log(doubled.value); // Auto-updates when store.count changes
 * 
 * Features:
 * - Automatic dependency tracking (no manual recompute)
 * - Cached values (only recomputes when dependencies change)
 * - Subscribe to changes
 * - Cleanup with dispose()
 * 
 * @module addons/computed
 */

import { effect } from '../core/effect.js';
import { logError } from '../utils/log.js';

/**
 * Creates a computed value with automatic dependency tracking
 * 
 * The computation function runs immediately and tracks which state
 * properties are accessed. When any dependency changes, the value
 * is automatically recomputed.
 *
 * A computed should be pure. If it writes to a state key it depends on, it
 * re-runs like any effect: a write that converges (clamping, normalizing)
 * settles after one extra run, and one that never converges is stopped by
 * the flush iteration cap with a logged error.
 *
 * @param {function} fn - Function that computes the value
 * @returns {object} Object with .value property and methods
 * 
 * @example
 * const store = state({ count: 5 });
 * 
 * const doubled = computed(() => store.count * 2);
 * console.log(doubled.value); // 10
 * 
 * store.count = 10;
 * // After microtask:
 * console.log(doubled.value); // 20 (auto-updated)
 * 
 * @example
 * // Subscribe to changes
 * const unsub = doubled.subscribe(value => {
 *   console.log('Doubled changed to:', value);
 * });
 * 
 * @example
 * // Cleanup
 * doubled.dispose();
 */
export function computed(fn) {
  if (typeof fn !== 'function') {
    throw new Error('computed() requires a function');
  }

  let cachedValue;
  let isInitialized = false;
  const subscribers = [];

  // Deliver to each subscriber on its own: one that throws is logged and
  // skipped, and one that unsubscribes (itself or a later one) mid-delivery
  // shifts the array without making its neighbour miss the value.
  const notify = () => {
    let i = 0;
    while (i < subscribers.length) {
      const callback = subscribers[i];
      try {
        callback(cachedValue);
      } catch (error) {
        logError('[Lume.js computed] Error in subscriber:', error);
      }
      if (subscribers[i] === callback) i++;
    }
  };

  // Use effect to automatically track dependencies
  // (A run already queued when dispose() stops the effect never happens:
  // effect() itself drops it.)
  const cleanupEffect = effect(() => {
    let newValue;
    try {
      newValue = fn();
    } catch (error) {
      // The value becomes undefined while the computation throws
      logError('[Lume.js computed] Error in computation:', error);
    }

    // Object.is() handles NaN and -0; the first run always sets the value
    if (!isInitialized || !Object.is(newValue, cachedValue)) {
      cachedValue = newValue;
      isInitialized = true;
      notify();
    }
  });

  return {
    /**
     * Get the current computed value
     */
    get value() {
      if (!isInitialized) {
        throw new Error('Computed value accessed before initialization');
      }
      return cachedValue;
    },

    /**
     * Subscribe to changes in computed value
     * 
     * @param {function} callback - Called when value changes
     * @returns {function} Unsubscribe function
     */
    subscribe(callback) {
      if (typeof callback !== 'function') {
        throw new Error('subscribe() requires a function');
      }

      // Single use: calling it again must not remove a second registration of
      // the same callback.
      let live = true;
      const unsubscribe = () => {
        if (live) {
          live = false;
          subscribers.splice(subscribers.indexOf(callback), 1);
        }
      };
      subscribers.push(callback);

      // Call immediately with current value. If that throws, the caller gets
      // no unsubscribe function, so don't keep the subscriber.
      try {
        if (isInitialized) callback(cachedValue);
      } catch (error) {
        unsubscribe();
        throw error;
      }

      return unsubscribe;
    },

    /**
     * Clean up computed value and stop tracking
     */
    dispose() {
      cleanupEffect();
      subscribers.length = 0;
      isInitialized = false;
    }
  };
}