# persist()

Saves some of a store's keys to `localStorage`, or another storage object, and restores them when the page loads again.

```ts
function persist(
  store: ReactiveState<any>,
  storageKey: string,
  options?: {
    keys?: string[];
    storage?: Pick<Storage, 'getItem' | 'setItem'> | null;
  }
): () => void
```

```js
import { persist } from 'lume-js/addons';
```

## Parameters

- `store`: a store created with `state()`.
- `storageKey`: the name of the storage entry. Each `persist()` call writes its keys into one JSON value under this name. Throws if it's empty or not a string.
- `options.keys`: the keys to save. By default, every key of the store that doesn't start with `$`, as the store is when `persist()` is called. An empty array saves nothing.
- `options.storage`: where to save. Defaults to `localStorage`; `sessionStorage` or any object with `getItem` and `setItem` works too.

## Returns

A function that stops saving.

## Example

```js
import { state, bindDom } from 'lume-js';
import { persist } from 'lume-js/addons';

const store = state({
  todos: [],
  filter: 'all',
  draft: '', // not saved
});

persist(store, 'todo-app', { keys: ['todos', 'filter'] });

bindDom(document.body, store);
```

When `persist()` runs, it reads `todo-app` from storage and assigns the saved `todos` and `filter` to the store. From then on, whenever either key changes, it writes both back.

## Details

- **Restoring.** Saved values are assigned through the store, so bindings and subscribers see them like any other write. Only the keys in `keys` are assigned; anything else in the saved value is ignored.
- **When it saves.** Changes within one microtask are written once. Nothing is written if the JSON is the same as what was last saved.
- **What counts as a change.** `persist()` subscribes to each key, so it saves when a key is assigned. Changing an array or object in place (`store.todos.push(...)`) isn't seen until the key is assigned again.
- **What can be saved.** Values go through `JSON.stringify`, so functions, `Map`, `Set` and `undefined` are lost, and `Date` comes back as a string.
- **Errors.** Unreadable saved data, values that can't be turned into JSON (circular references) and failed writes (storage full) each log a warning; the app keeps running.
- **No storage.** Where `localStorage` isn't available, such as on a server, `persist()` logs a warning and returns a function that does nothing.
- **One entry, one call.** Two live `persist()` calls on the same `storageKey` would overwrite each other, so the second logs a warning. Give each store its own name:

```js
persist(settings, 'app:settings');
persist(cart, 'app:cart', { keys: ['items'] });
```

`persist()` doesn't follow changes made in other tabs (it doesn't listen for the `storage` event) and doesn't migrate saved data when your state's shape changes. If the shape changes, read and check the old value yourself before calling `persist()`, or use a new `storageKey`.

## See also

- [hydrateState()](hydrateState.md), for initial state from the server
- [watch()](watch.md)

---

<!-- lume:nav -->
**← Previous: [bindLive()](bindLive.md)** | **Next: [createCleanupGroup()](createCleanupGroup.md) →**
<!-- /lume:nav -->
