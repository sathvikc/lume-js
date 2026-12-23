# withPlugins()

Wraps a store so that plugins can see and change its reads and writes. The core `state()` has no plugin support; this addon adds it from the outside.

```ts
function withPlugins<T extends object>(
  store: ReactiveState<T>,
  plugins: Plugin[]
): ReactiveState<T> & { $dispose(): void }

interface Plugin {
  name?: string;
  onInit?(): void;
  onGet?(key: string, value: any): any;
  onSet?(key: string, newValue: any, oldValue: any): any;
  onNotify?(key: string, value: any): void;
  onSubscribe?(key: string): void;
}
```

```js
import { withPlugins } from 'lume-js/addons';
```

## Returns

A new proxy around `store`. Use it in place of the store: reads, writes and `$subscribe` calls made through it go through the plugins. Reads and writes made on the original store don't. With an empty `plugins` array, `store` itself is returned, and it has no `$dispose()`: when the list can be empty, call `wrapped.$dispose?.()`.

The wrapper also has a `$dispose()` method, which stops `onNotify` from being called.

## Example

```js
import { state } from 'lume-js';
import { withPlugins } from 'lume-js/addons';

const trim = {
  name: 'trim',
  onSet(key, value) {
    return typeof value === 'string' ? value.trim() : value;
  },
};

const store = withPlugins(state({ name: '' }), [trim]);

store.name = '  Ada  ';
store.name; // 'Ada'
```

## Hooks

All hooks are optional. When several plugins have the same hook, they run in the order of the array, and each `onGet` or `onSet` gets the value returned by the one before it.

| Hook | Runs | Return value |
|------|------|--------------|
| `onInit()` | Once, when `withPlugins()` is called | Ignored |
| `onGet(key, value)` | On every read through the wrapper, except `$` keys | Replaces the value read, unless `undefined` |
| `onSet(key, newValue, oldValue)` | On every write through the wrapper | Replaces the value written, unless `undefined` |
| `onNotify(key, value)` | When the store sends out changes, before its subscribers run, once for each key written through the wrapper | Ignored |
| `onSubscribe(key)` | When `$subscribe` is called on the wrapper, including by `bindDom()` | Ignored |

`onNotify` runs on the store's own schedule: after the current microtask, or at the end of a [`batch()`](../core/batch.md). It gets the last value written to the key. It runs if any write in that update changed the value, even if a later write put the old value back.

If a hook throws, the error is logged with the plugin's `name` and the next plugin runs. A failing `onGet` or `onSet` leaves the value unchanged.

After `onInit`, each plugin object is frozen with `Object.freeze()`. Keep anything a plugin needs to change, such as a history list, in a variable outside the object.

## Things to know

**`undefined` means "no change".** A hook can't turn a value into `undefined`. This also matters when rejecting a write: returning `oldValue` keeps the old value, except when the old value is `undefined` (for example, a key the store doesn't have yet), in which case the new value is written anyway.

```js
const noNegativeAge = {
  onSet(key, value, oldValue) {
    if (key === 'age' && value < 0) return oldValue; // works while age has a value
    return value;
  },
};
```

**`onGet` doesn't reach the page.** `bindDom()` and `$subscribe` callbacks get values from the store, not through `onGet`, so a value changed in `onGet` shows in your code and in effects, but the page shows the stored value. To change what the page shows, change the value in `onSet`.

```js
const upper = withPlugins(state({ name: 'ada' }), [
  { onGet: (key, value) => (key === 'name' ? value.toUpperCase() : value) },
]);

upper.name;                   // 'ADA'
// <span data-bind="name"> shows 'ada'
```

**`onGet` runs on every read.** Effects, `computed()` and your own code read often, so keep `onGet` cheap and free of side effects. Put side effects in `onNotify`.

**Inside an effect, write through the original store.** A write through the wrapper reads the key's old value first, so an `effect()` that only writes a key also starts depending on it. When anything else changes that key later, the effect runs again and writes its own value back over the change. This is a known bug, to be fixed in 3.0.

```js
const store = state({ query: '', draft: '' });
const log = { name: 'log', onSet: (key, value) => console.log(key, value) };
const wrapped = withPlugins(store, [log]);

// Overwrites edits: this effect re-runs whenever draft changes
effect(() => { wrapped.draft = store.query.toUpperCase(); });

// Keeps edits: the effect depends on query only
effect(() => { store.draft = store.query.toUpperCase(); });

wrapped.draft = 'my edit'; // stays 'my edit' with the second effect
```

A write through the original store skips the plugins: `onSet` and `onNotify` don't run for it. `$subscribe` callbacks on the wrapper still get the new value, and later reads through the wrapper still go through `onGet`.

## Examples of plugins

Clean up input before it's stored:

```js
const normalize = {
  name: 'normalize',
  onSet(key, value) {
    if (key === 'email' && typeof value === 'string') return value.trim().toLowerCase();
    if (key === 'phone' && typeof value === 'string') return value.replace(/\D/g, '');
    return value;
  },
};
```

Keep an undo list:

```js
const history = [];

const recordHistory = {
  name: 'history',
  onSet(key, value, oldValue) {
    history.push({ key, value: oldValue });
    return value;
  },
};

function undo(store) {
  const last = history.pop();
  if (last) store[last.key] = last.value; // this write is recorded too
}
```

Send changes somewhere else:

```js
const report = {
  name: 'report',
  onNotify(key, value) {
    navigator.sendBeacon('/state-log', JSON.stringify({ key, value }));
  },
};
```

To save state to `localStorage`, use [`persist()`](persist.md) rather than a plugin; it handles batching, errors and keys that shouldn't be saved.

## TypeScript

`lume-js` and `lume-js/addons` export the same `Plugin` type, shown above (before 2.7.0 they were two different types). `name` is optional, but set it: error messages use it to say which plugin failed. `TypedPlugin<T>` types each hook's `key` and values from your state:

```ts
import type { TypedPlugin } from 'lume-js/addons';

type Form = { email: string; age: number };

const trim: TypedPlugin<Form> = {
  name: 'trim',
  onSet(key, value) {
    return typeof value === 'string' ? (value.trim() as typeof value) : value;
  },
};
```

## See also

- [createDebugPlugin() and debug](debug.md), a plugin that logs a store's activity
- [state()](../core/state.md)

---

<!-- lume:nav -->
**← Previous: [createDebugPlugin() and debug](debug.md)** | **Next: [isReactive()](isReactive.md) →**
<!-- /lume:nav -->
