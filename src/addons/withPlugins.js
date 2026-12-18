/**
 * Lume-JS withPlugins Addon
 *
 * Wraps a reactive state proxy with a plugin layer that intercepts
 * get/set/notify/subscribe operations via plugin hooks.
 *
 * Only stores that opt into debugging or custom behaviors need this.
 * Core state() is not aware of plugins.
 *
 * Usage:
 *   import { state } from "lume-js";
 *   import { withPlugins, createDebugPlugin } from "lume-js/addons";
 *
 *   const store = withPlugins(state({ count: 0 }), [createDebugPlugin({ label: 'counter' })]);
 */

/**
 * Wrap a reactive state proxy with plugin hooks.
 *
 * Plugin hooks (all optional):
 *   onInit()                         — called once at wrap time
 *   onGet(key, value) → value|void   — intercept/transform reads
 *   onSet(key, newVal, oldVal) → val|void — intercept/transform writes
 *   onNotify(key, value)             — called before subscribers are notified
 *   onSubscribe(key)                 — called when $subscribe is invoked
 *
 * @security Plugins run with full application privilege. A plugin can read
 * all state, alter any write, or suppress mutations. Only pass trusted objects.
 * Plugin objects are frozen after registration to prevent post-init mutation.
 *
 * @param {object} store - A reactive proxy from state()
 * @param {Array<object>} plugins - Array of plugin objects
 * @returns {Proxy} A new proxy wrapping the store with plugin behavior
 */
import { logError } from '../utils/log.js';

/**
 * Call one plugin hook, if the plugin has it. An error is logged with the
 * plugin's name and swallowed (the call then returns undefined), so one
 * faulty plugin never breaks the store or the plugins after it.
 */
function callHook(p, hook, ...args) {
  try {
    return p[hook]?.(...args);
  } catch (e) {
    logError(`[Lume.js] Plugin "${p.name}" error in ${hook}:`, e);
  }
}

export function withPlugins(store, plugins = []) {
  if (!plugins.length) return store;

  // Call onInit hooks once at wrap time, then freeze each plugin to prevent
  // post-registration mutation of its hooks (defense-in-depth).
  for (const p of plugins) {
    callHook(p, 'onInit');
    Object.freeze(p);
  }

  // Track pending notifications for onNotify hooks.
  // Instead of a separate microtask, we hook into the underlying state's
  // flush via $beforeFlush so onNotify and subscribers share one microtask.
  const pendingNotifications = new Map();

  function runNotifyHooks() {
    for (const [key, value] of pendingNotifications) {
      for (const p of plugins) callHook(p, 'onNotify', key, value);
    }
    pendingNotifications.clear();
  }

  // Register once on the underlying state; capture unsubscribe for cleanup.
  let flushUnsub;
  if (typeof store.$beforeFlush === 'function') {
    flushUnsub = store.$beforeFlush(runNotifyHooks);
  }

  return new Proxy(store, {
    get(target, key) {
      // $dispose — remove the beforeFlush hook and clear pending state
      if (key === '$dispose') {
        return () => {
          if (flushUnsub) flushUnsub();
          pendingNotifications.clear();
        };
      }

      // Pass $-prefixed meta methods through without interception
      // (key[0] is undefined for a symbol key, so no type check is needed)
      if (key[0] === '$') {
        const method = target[key];
        if (key === '$subscribe' && typeof method === 'function') {
          // Wrap $subscribe to call onSubscribe hooks
          return (subKey, fn) => {
            for (const p of plugins) callHook(p, 'onSubscribe', subKey);
            return method(subKey, fn);
          };
        }
        return method;
      }

      let value = target[key];

      // onGet chain
      for (const p of plugins) {
        const r = callHook(p, 'onGet', key, value);
        if (r !== undefined) value = r;
      }

      return value;
    },

    set(target, key, value) {
      const oldValue = target[key];
      let newValue = value;

      // onSet chain
      for (const p of plugins) {
        const r = callHook(p, 'onSet', key, newValue, oldValue);
        if (r !== undefined) newValue = r;
      }

      // Only queue onNotify if the value actually changed after plugin chain
      if (!Object.is(newValue, oldValue)) {
        pendingNotifications.set(key, newValue);
      }

      target[key] = newValue;
      return true;
    }
  });
}
