# Cleanup

Everything in Lume.js that subscribes to a store or adds a listener gives you a way to undo it. Call it when that part of the page is removed or replaced; otherwise the subscriptions stay, along with everything they reference.

| Call | Undo with | What it removes |
|------|-----------|-----------------|
| `bindDom(root, store)` | the returned function | Every binding under `root` and its `input` listener |
| `effect(fn)` | the returned function | The effect's subscriptions; it won't run again |
| `store.$subscribe(key, fn)` | the returned function | That subscription |
| `watch(store, key, fn)` | the returned function | That subscription |
| `repeat(…)` | the returned function | Its subscription, its rows and their cleanups |
| `persist(store, key)` | the returned function | Its subscriptions (stored data is kept) |
| `computed(fn)` | `.dispose()` | Its internal effect |

## An array

For a handful of cleanups, an array is enough:

```js
const cleanups = [];

cleanups.push(bindDom(root, store));
cleanups.push(effect(() => { /* … */ }));
cleanups.push(store.$subscribe('count', render));

while (cleanups.length) cleanups.pop()();
```

`pop()` undoes them in the reverse order to how they were set up.

## createCleanupGroup()

`createCleanupGroup()` from `lume-js/addons` does the same with a name:

```js
import { createCleanupGroup } from 'lume-js/addons';

const group = createCleanupGroup();

group.add(bindDom(root, store));
group.add(effect(() => { /* … */ }));

group.dispose();
```

`add()` ignores anything that isn't a function, so you can add the result of anything that might return nothing. `dispose()` runs the cleanups in reverse order, keeps going if one throws (without logging it), and leaves the group empty and ready to use again.

## Swapping views

To replace one view with another, undo the old bindings before binding the new markup:

```js
let view = createCleanupGroup();

function show(root, store) {
  view.dispose();
  view.add(bindDom(root, store));
  view.add(effect(() => { document.title = store.title; }));
}
```

---

<!-- lume:nav -->
**← Previous: [Performance](performance.md)** | **Next: [Server rendering and hydration](ssr-hydration.md) →**
<!-- /lume:nav -->
