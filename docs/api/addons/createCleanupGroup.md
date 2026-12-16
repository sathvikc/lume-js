# createCleanupGroup()

Collects cleanup functions so you can run them all with one call.

```ts
function createCleanupGroup(): {
  add(fn: () => void): void;
  dispose(): void;
}
```

```js
import { createCleanupGroup } from 'lume-js/addons';
```

## Returns

An object with two methods:

- `add(fn)`: keeps `fn` for later. Anything that isn't a function is ignored, so you can pass the result of a call that may return nothing.
- `dispose()`: runs the functions in reverse order of adding, then empties the group. If one throws, the error is ignored and the rest still run. The group can be used again afterwards.

## Example

`bindDom()`, `effect()`, `watch()`, `persist()`, `repeat()`, `$subscribe` and `computed().subscribe` each return a function that undoes them. A group keeps them in one place:

```js
import { state, bindDom, effect } from 'lume-js';
import { createCleanupGroup, watch } from 'lume-js/addons';

function mountCounter(root) {
  const store = state({ count: 0 });
  const group = createCleanupGroup();

  group.add(bindDom(root, store));
  group.add(effect(() => { document.title = `Count: ${store.count}`; }));
  group.add(watch(store, 'count', count => console.log('count is', count)));

  return () => group.dispose();
}

const unmount = mountCounter(document.querySelector('#counter'));
// later
unmount();
```

`computed()` returns an object rather than a function, so add its `dispose` method: `group.add(() => total.dispose())`.

Because errors are ignored, a cleanup that fails does so silently. If you need to know, catch and log inside the function you add.

## See also

- [Cleanup](../../guides/cleanup-and-dispose.md)
- [effect()](../core/effect.md)
- [bindDom()](../core/bindDom.md)

---

<!-- lume:nav -->
**← Previous: [persist()](persist.md)** | **Next: [hydrateState()](hydrateState.md) →**
<!-- /lume:nav -->
