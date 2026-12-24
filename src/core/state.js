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
 * - batch() for grouping writes across states with cross-store effect dedupe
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
import { enqueueIfBatching, MAX_FLUSH_ITERATIONS } from './batch.js';
import { REACTIVE_BRAND } from './brand.js';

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
let readers = new Set();

// Writes to these keys are dropped (prototype-pollution guard). One Set for
// every store; Set.has() is false for symbol keys, so no type check needed.
const BLOCKED_KEYS = new Set(['__proto__', 'constructor', 'prototype']);

// Shared by every store without $beforeFlush hooks, so creating a store
// allocates no Set. Never added to.
const NO_HOOKS = new Set();

// batch() lives in ./batch.js (which never imports this module — no cycle).
// state.js participates through enqueueIfBatching in scheduleFlush below.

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
  // Nested inside a scope with the same observer: leave removal to that
  // outer scope, or its later reads would go unobserved.
  const nested = readers.has(onRead);
  readers.add(onRead);
  try {
    return fn();
  } finally {
    if (!nested) readers.delete(onRead);
  }
}

/**
 * Run a function with every read observer paused, so an effect or computed
 * that calls it doesn't depend on what it reads.
 *
 * @param {function} fn - Synchronous function to run
 * @returns {*} What fn returns
 */
export function untracked(fn) {
  if (readers.size === 0) return fn(); // nothing to pause
  // Swapped, not cleared: an observer may call this while the get trap is
  // looping over the Set, and re-adding to it there would never end.
  const paused = readers;
  readers = new Set();
  try {
    return fn();
  } finally {
    readers = paused;
  }
}

/**
 * Call every subscriber in subs with value. A subscriber that throws is
 * logged and skipped; one that unsubscribes mid-delivery shifts the array,
 * so the index only advances when the slot still holds the one just called.
 * Module-level so creating a store allocates no extra closure.
 */
function deliver(subs, key, value) {
  let i = 0;
  while (i < subs.length) {
    const fn = subs[i];
    try {
      fn(value);
    } catch (err) {
      logError(`[Lume.js state] Error notifying subscriber for key "${String(key)}":`, err);
    }
    if (subs[i] === fn) i++;
  }
}

// Iteration count of the store flush running right now, carried into any
// flush it schedules (0 outside a flush).
let chainIterations = 0;

export function state(obj) {
  // Validate input
  if (!obj || typeof obj !== 'object' || Array.isArray(obj)) {
    throw new Error('state() requires a plain object');
  }
  // A frozen object is always sealed too, so this one check rejects both.
  if (Object.isSealed(obj)) {
    throw new Error('state() requires a mutable plain object');
  }

  // Object.create(null) - no prototype chain lookups
  const listeners = Object.create(null);
  const pendingNotifications = new Map(); // Per-state pending changes
  const pendingEffects = new Set(); // Dedupe effects per state
  let beforeFlushHooks = NO_HOOKS;
  let flushScheduled = false;
  let flushStart = 0; // pass count this store's next flush starts from
  // Live count of listeners across all keys ($subscribe callbacks and effect
  // subscriptions both register through addListener, which keeps this in
  // sync). Lets the set trap skip the whole notify/flush pipeline for a
  // store nothing observes — see the no-subscriber fast path in the trap.
  let listenerCount = 0;

  // ── Flush steps ──────────────────────────────────────────────────────
  // Named pieces shared by the per-state microtask flush and batch().

  function runBeforeFlushHooks() {
    // A Set keeps its place when a hook removes itself mid-loop
    for (const hook of beforeFlushHooks) {
      try {
        hook();
      } catch (err) {
        logError('[Lume.js state] Error in beforeFlush hook:', err);
      }
    }
  }

  function notifySubscribers() {
    // Drain BEFORE delivering. Iterating the live Map is wrong twice over:
    // a subscriber writing back to an already-delivered key would update
    // the in-flight entry (never revisited) and the trailing clear() would
    // destroy it — a silently lost update; and a subscriber opening a
    // batch() would re-deliver every in-flight entry through the wave's
    // re-entrant call. Draining first means write-backs land in the now-
    // empty live Map and are delivered by the next flush iteration/wave.
    // No listeners on any key: drop the coalesced pending writes without the
    // Array.from allocation or the delivery loop. Only reachable when a flush
    // was scheduled by something other than a plain observed write (e.g. a
    // store with beforeFlush hooks but no subscribers) — the set trap
    // short-circuits the common no-observer write before scheduling at all.
    if (listenerCount === 0) {
      pendingNotifications.clear();
      return;
    }
    const entries = Array.from(pendingNotifications);
    pendingNotifications.clear();
    for (const [key, value] of entries) {
      // A batch() opened by an earlier subscriber in this pass may have
      // rewritten key and delivered it already: the snapshot is stale.
      if (listeners[key] && Object.is(obj[key], value)) deliver(listeners[key], key, value);
    }
  }

  /**
   * One flush pass: run the beforeFlush hooks, notify subscribers, then
   * drain the queued effects (Set deduplicates) into an array for the
   * caller to run. Also the handle this state gives batch(): one function,
   * not an object, because property names survive minification.
   */
  function flushStep() {
    runBeforeFlushHooks();
    notifySubscribers();
    const effects = Array.from(pendingEffects);
    pendingEffects.clear();
    return effects;
  }

  /**
   * Schedule a single microtask flush for this state object.
   *
   * Flush order per state:
   * 1) Notify subscribers for changed keys (key → subscribers)
   * 2) Run each queued effect exactly once (Set-based dedupe)
   * 3) Repeat up to 100 iterations to handle cascading updates,
   *    then log an error to prevent infinite loops. A flush that another
   *    store's flush scheduled starts from that flush's count, so a loop
   *    passed between stores hits the same cap.
   *
   * Notes:
   * - Batching is per state; effects that depend on multiple states
   *   may run once per state that changed (by design). Use batch() to
   *   group writes across states and run such effects once.
   * - Inside batch(), the microtask is skipped: the state enqueues
   *   itself for the synchronous flush at the end of the batch.
   */
  function scheduleFlush() {
    // Inside batch(): the batch captures this state's flush step and
    // flushes synchronously at the end — skip the microtask.
    if (enqueueIfBatching(flushStep) || flushScheduled) return;

    flushScheduled = true;
    // A flush scheduled while another store's flush runs continues its
    // count: two stores whose effects keep writing each other would
    // otherwise pass the loop back and forth through microtasks forever,
    // each flush staying under the cap on its own. (A plain assignment, not
    // a const plus a new function: either one makes this a function created
    // on every write or on every store.)
    flushStart = chainIterations;
    queueMicrotask(() => {
      let iterations = flushStart;

      try {
        while ((pendingNotifications.size > 0 || pendingEffects.size > 0) && iterations < MAX_FLUSH_ITERATIONS) {
          chainIterations = ++iterations;
          const effects = flushStep();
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
        // Microtask flushes never nest, so the next one starts from zero
        // unless this flush scheduled it.
        chainIterations = 0;
      }

      if (iterations >= MAX_FLUSH_ITERATIONS) {
        logError('[Lume.js state] Maximum flush iterations reached (100). Likely an infinite loop: an effect or computed is mutating state it depends on.');
      }
    });
  }

  // Stamp the shared brand (non-enumerable: spreads/Object.assign copies
  // of a store do not inherit the brand and won't masquerade as reactive).
  Object.defineProperty(obj, REACTIVE_BRAND, { value: true });

  const MAX_SUBSCRIBERS = 1000;
  const noopUnsubscribe = () => {};

  /**
   * Shared listener registration with a per-key cap (subscriber DoS
   * protection). Applied identically to $subscribe callbacks and effect
   * subscriptions so both paths degrade the same way: a loud console
   * error and a no-op unsubscribe.
   */
  function addListener(key, fn, kind) {
    const subs = listeners[key] || (listeners[key] = []);
    if (subs.length >= MAX_SUBSCRIBERS) {
      logError(
        `[Lume.js state] Subscriber limit (${MAX_SUBSCRIBERS}) reached for key "${String(key)}". ` +
        `${kind} ignored, so it won't update. Are subscriptions created in a loop without cleanup?`
      );
      return noopUnsubscribe;
    }
    subs.push(fn);
    listenerCount++;
    // Single use: calling a handle again must not remove a second
    // registration of the same fn. While this handle is live, at least one
    // copy of fn is still in the list (each handle removes exactly one),
    // so the list isn't empty and subs is still the one in listeners.
    let live = true;
    return () => {
      if (live) {
        live = false;
        subs.splice(subs.indexOf(fn), 1);
        listenerCount--;
        if (subs.length === 0) delete listeners[key];
      }
    };
  }

  // Defined once per state instance — not per property read — to avoid per-read closure allocation.
  const registerEffect = (key, executeFn) => {
    const callback = () => {
      pendingEffects.add(executeFn);
    };
    return addListener(key, callback, 'Effect subscription');
  };

  const proxy = new Proxy(obj, {
    get(target, key) {
      const value = target[key];

      // Notify active read observers (effects, devtools, etc.), except for
      // internal meta methods (e.g. $subscribe). key[0] is undefined for a
      // symbol key, so no type check is needed.
      if (readers.size > 0 && key[0] !== '$') {
        for (const reader of readers) {
          reader(proxy, key, registerEffect);
        }
      }

      return value;
    },

    set(target, key, value) {
      if (BLOCKED_KEYS.has(key)) {
        logWarn(`[Lume.js state] Blocked write to reserved key "${key}"`);
        return true;
      }

      const oldValue = target[key];

      // Skip update if value unchanged - Object.is() handles NaN and -0 correctly
      if (Object.is(oldValue, value)) return true;

      target[key] = value;

      // No-subscriber fast path: with zero listeners and no beforeFlush
      // hooks, nothing observes this write — populating the pending map,
      // enqueuing into a batch, and flushing would notify nobody. Storing
      // the value is the whole job, so skip the scheduling cost (it is O(N)
      // per frame for a store written N times a frame, e.g. a high-churn
      // data layer read back by a rAF poll instead of subscribers). A later
      // $subscribe still delivers the current value immediately, and effects
      // subscribe before they can depend on a key, so no update is missed.
      if (listenerCount === 0 && beforeFlushHooks.size === 0) return true;

      // Batch notifications at the state level (per-state, not global)
      pendingNotifications.set(key, value);
      scheduleFlush();

      return true;
    }
  });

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
    if (beforeFlushHooks === NO_HOOKS) beforeFlushHooks = new Set();
    beforeFlushHooks.add(fn);
    return () => { beforeFlushHooks.delete(fn); };
  };

  obj.$subscribe = (key, fn) => {
    if (typeof fn !== 'function') {
      throw new Error('Subscriber must be a function');
    }

    // A write to key is waiting for its flush: the immediate call below
    // already shows that value, so let this listener skip its delivery.
    let listener = fn;
    if (pendingNotifications.has(key)) {
      const seen = obj[key];
      let first = true;
      listener = v => {
        if (!first || !Object.is(v, seen)) fn(v);
        first = false;
      };
    }

    const unsubscribe = addListener(key, listener, 'New subscriber');

    // Over the cap: listener was not added, skip the immediate call too
    if (unsubscribe === noopUnsubscribe) return unsubscribe;

    // Call immediately with current value (NOT batched). If that throws, the
    // caller gets no unsubscribe function, so don't keep the subscriber.
    try { fn(proxy[key]); } catch (err) { unsubscribe(); throw err; }

    return unsubscribe;
  };

  return proxy;
}
