# effect()

Runs a function straight away, and again whenever the store keys it uses change.

```ts
function effect(fn: () => void, deps?: Array<[store, ...keys: string[]]>): () => void
```

Exported by `lume-js`.

## Parameters

- `fn`: the function to run. It should be synchronous; its return value is ignored.
- `deps` (optional): a list of `[store, key, key, …]` entries. When given, the effect runs again when those keys change and doesn't track what `fn` reads.

## Returns

A function that stops the effect and removes its subscriptions.

## Tracking reads

Without `deps`, every store key that `fn` reads while it runs becomes a dependency:

```js
import { state, effect } from 'lume-js';

const store = state({ count: 0, name: 'Ada' });

const stop = effect(() => {
  console.log(`Count: ${store.count}`); // reads count, not name
});
// logs "Count: 0"

store.count++;      // logs "Count: 1" after the current code finishes
store.name = 'Bob'; // nothing: name wasn't read
await Promise.resolve();

stop();
store.count++;      // nothing: stopped
```

Dependencies are worked out on every run, so a read inside an `if` only counts while that branch runs:

```js
effect(() => {
  if (store.showTotal) {
    console.log(store.total); // a dependency only while showTotal is true
  }
});
```

When a run reads the same keys as the run before, nothing is unsubscribed or resubscribed. Keys it stopped reading are dropped after the run. A run that reads nothing at all, or throws, keeps the previous dependencies, so the effect doesn't go dead.

Reads made after an `await`, in a timer or in a callback that runs later aren't tracked, because they happen after `fn` has returned. Neither is `computed().value`; use `.subscribe()` for that.

Each run is queued in the update of the store that changed. If two stores the effect reads are both written in the same tick, it runs once for each. Write them inside [`batch()`](batch.md) to make it run once.

## Explicit dependencies

Pass `deps` when the keys that should trigger the effect aren't the ones it reads, for example when it logs everything but should only run when one key changes. To leave out just one or two reads, wrap them in [`untracked()`](untracked.md) instead.

```js
effect(() => {
  analytics.track('cart', { items: cart.items, user: user.id });
}, [[cart, 'items']]); // runs when cart.items changes, not when user changes
```

With `deps`, the effect runs once straight away, then at most once per microtask however many of the listed keys, in however many stores, change in the same tick. The [design decisions](../../design/design-decisions.md#why-support-explicit-dependencies-in-effect) explain when this is useful.

## Writing state in an effect

Writing a key that the effect doesn't read is fine, and is how you derive one key from others:

```js
effect(() => {
  store.double = store.count * 2;
});
```

Writing a key that the same effect reads makes it run again. If the value keeps changing, as in `store.count = store.count + 1`, it runs until the store gives up after 100 passes and logs an error.

## Errors

If `fn` throws on its first run, `effect()` logs the error and throws it, so you get no stop function. The keys read before the throw stay subscribed, and the effect runs again when they change, with no way to stop it. Make sure the first run can't throw, or catch inside `fn`.

If it throws on a later run, the error is logged and the effect keeps its dependencies and runs again on the next change.

## See also

- [untracked()](untracked.md) to read a key without depending on it
- [watch()](../addons/watch.md) for one key, with the previous value
- [computed()](../addons/computed.md) for a derived value outside the store
- [Choosing effect, computed or watch](../../guides/choosing-reactive-primitives.md)

---

<!-- lume:nav -->
**← Previous: [bindDom()](bindDom.md)** | **Next: [batch()](batch.md) →**
<!-- /lume:nav -->
