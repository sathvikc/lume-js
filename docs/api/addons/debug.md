# createDebugPlugin() and debug

A [plugin](withPlugins.md) that logs a store's reads, writes, subscriptions and change notifications to the console, and counts them.

```js
import { withPlugins, createDebugPlugin, debug } from 'lume-js/addons';
```

## createDebugPlugin()

```ts
function createDebugPlugin(options?: {
  label?: string;      // name shown in the log, default 'store'
  logGet?: boolean;    // log reads, default false
  logSet?: boolean;    // log writes, default true
  logNotify?: boolean; // log change notifications, default true
  trace?: boolean;     // print a stack trace with each logged write, default false
}): Plugin
```

```js
import { state } from 'lume-js';
import { withPlugins, createDebugPlugin } from 'lume-js/addons';

const store = withPlugins(state({ count: 0 }), [
  createDebugPlugin({ label: 'counter' }),
]);

store.count++;
```

The console shows:

```
[counter] initialized
[counter] SET count: 0 → 1
[counter] NOTIFY count = 1
```

A `SUBSCRIBE` line is also logged each time something subscribes to a key through the wrapper, such as `bindDom()`. Values are shown as JSON, cut to 100 characters. Keys starting with `$` are not logged.

The options are read each time something is logged, so an options object with getters can switch logging on and off while the page runs:

```js
const settings = { reads: false };

const store = withPlugins(state({ count: 0 }), [
  createDebugPlugin({
    label: 'counter',
    get logGet() { return settings.reads; },
  }),
]);

settings.reads = true; // reads are logged from now on
```

Leave the plugin out of production builds; `onGet` runs on every read of the store.

## debug

`debug` controls every debug plugin on the page at once.

| Method | What it does |
|--------|--------------|
| `debug.enable()` | Turns logging on. It's on to start with. |
| `debug.disable()` | Turns logging off. Counting carries on. |
| `debug.isEnabled()` | Returns whether logging is on. |
| `debug.filter(pattern)` | Logs only keys that contain a string or match a `RegExp`. `null` removes the filter. |
| `debug.getFilter()` | Returns the current filter. |
| `debug.stats()` | Returns the counts without logging them. |
| `debug.logStats()` | Prints the counts as a table for each store, and returns them. |
| `debug.resetStats()` | Clears the counts. |

```js
debug.filter('user');   // only keys containing "user"
debug.filter(/^cart/);  // only keys starting with "cart"
debug.filter(null);     // everything again
```

## Counts

Reads, writes and notifications are counted for each label and key, whether or not they are logged. A write is counted (and logged) even when it assigns the value the key already has. Subscriptions aren't counted.

```js
debug.stats();
// {
//   counter: {
//     gets: { count: 5 },
//     sets: { count: 3 },
//     notifies: { count: 3 }
//   }
// }
```

Counts are grouped by `label`, so two stores with the same label share one set of counts.

## See also

- [withPlugins()](withPlugins.md)

---

<!-- lume:nav -->
**← Previous: [hydrateState()](hydrateState.md)** | **Next: [withPlugins()](withPlugins.md) →**
<!-- /lume:nav -->
