# computed()

Keeps a value derived from stores, and recalculates it when the store keys it reads change.

```ts
function computed<T>(fn: () => T): {
  readonly value: T | undefined;
  subscribe(callback: (value: T | undefined) => void): () => void;
  dispose(): void;
}
```

```js
import { computed } from 'lume-js/addons';
```

## Parameters

`fn`: a synchronous function that reads stores and returns a value. It should have no side effects. If it writes a key it reads, it runs again like any effect: a write that settles (clamping a number, say) costs one extra run, and one that never settles is stopped after 100 passes with a logged error. (In 2.4.0 and earlier, a computed whose dependency was rewritten during the same update could keep a stale value; that was fixed in 2.5.0.)

## Returns

- `value`: the last result, or `undefined` if `fn` threw.
- `subscribe(callback)`: calls `callback` straight away with the current value, then each time the value changes. Returns a function that unsubscribes. If that first call throws, so does `subscribe`, and `callback` isn't kept.
- `dispose()`: stops tracking and removes all subscribers. Reading `value` after that throws.

## How it updates

`computed()` runs `fn` straight away and tracks what it reads, like [`effect()`](../core/effect.md). When one of those keys changes, `fn` runs again in that store's update, and if the result differs (compared with `Object.is`), subscribers are called. Reading `value` never runs `fn`; it returns the stored result.

```js
import { state, batch } from 'lume-js';
import { computed } from 'lume-js/addons';

const store = state({ price: 1.5, qty: 2 });
const total = computed(() => store.price * store.qty);

total.value; // 3

store.qty = 4;
total.value; // still 3: the update hasn't run yet
await Promise.resolve();
total.value; // 6

batch(() => { store.qty = 10; });
total.value; // 15: batch() applied the update before returning
```

If `fn` throws, the error is logged and `value` becomes `undefined` until a later run succeeds.

## Using the value

`effect()` doesn't track `value`, because `value` isn't a store key. An effect that reads only `total.value` runs once and never again. To react to a computed, subscribe:

```js
total.subscribe(value => {
  totalElement.textContent = value === undefined ? '' : value.toFixed(2);
});
```

Pass a computed to [`repeat()`](repeat.md) as the store, with `'value'` as the key, to render a filtered or sorted list:

```js
const store = state({ todos: [], filter: 'all' });

const visible = computed(() => {
  if (store.filter === 'active') return store.todos.filter(t => !t.done);
  if (store.filter === 'done') return store.todos.filter(t => t.done);
  return store.todos;
});

repeat('#todos', visible, 'value', { key: todo => todo.id, template: true });
```

When the result should drive a `data-bind`, an effect that writes it to a store key is simpler than a computed. See [Choosing effect, computed or watch](../../guides/choosing-reactive-primitives.md).

## Cleanup

Call `dispose()` when you no longer need the computed. Otherwise it keeps its subscriptions to the stores it read.

The [design decisions](../../design/design-decisions.md#why-no-computed-properties-in-core) explain why `computed()` is an addon rather than part of the core.

## See also

- [effect()](../core/effect.md) and [watch()](watch.md)
- [Lists](../../guides/lists.md)

---

<!-- lume:nav -->
**← Previous: [watch()](watch.md)** | **Next: [repeat()](repeat.md) →**
<!-- /lume:nav -->
