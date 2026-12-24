# Cleanup

Everything in Lume.js that subscribes to a store or adds a listener gives you a way to undo it. Call it when that part of the page is removed or replaced; otherwise the subscriptions stay, along with everything they reference.

| Call | Undo with | What it removes |
|------|-----------|-----------------|
| `bindDom(root, store)` | the returned function | Every binding under `root` and its `input` listener, but [not `on()` listeners](#listeners-from-on) |
| `bindLive(root, store)` | the returned function | Every binding under `root`, its `input` listener and its `on()` listeners. It also stops watching for new elements |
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

## Listeners from on()

Undoing a `bindLive()` call also detaches the listeners that the [`on()`](../api/handlers/on.md) handler attached (since 2.8.0). Undoing a `bindDom()` call doesn't: they stay on their elements. If you remove those elements, the listeners go with them and there's nothing to do. If the elements stay on the page, set the listener keys to `null` first, inside `batch()` so the change is applied before you unbind:

```js
const unbind = bindDom(root, store, { handlers: [on('click')] });

// Later, with <button data-onclick="save"> still on the page
batch(() => { store.save = null; });
unbind();
```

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
