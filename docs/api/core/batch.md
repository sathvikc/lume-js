# batch()

Runs a function that writes state, then applies all of its writes at once, before `batch()` returns.

```ts
function batch<T>(fn: () => T): T
```

Exported by `lume-js` and `lume-js/state`.

## Parameters

`fn`: a synchronous function that writes to one or more stores.

## Returns

Whatever `fn` returns.

## Why

Each store applies its writes in its own microtask. An effect that reads three stores therefore runs three times when all three are written in the same tick:

```js
import { state, effect, batch } from 'lume-js';

const a = state({ value: 1 });
const b = state({ value: 2 });
const c = state({ value: 3 });

effect(() => {
  render(a.value + b.value + c.value);
});

a.value = 10;
b.value = 20;
c.value = 30;
// render() runs three more times, once per store
```

With `batch()`, it runs once, with all three new values, and it has already run when `batch()` returns:

```js
batch(() => {
  a.value = 10;
  b.value = 20;
  c.value = 30;
});
// render() has run once, with 60
```

## What it guarantees

- Subscribers get the last value of each key written in the batch, once.
- An auto-tracked effect that depends on several of the written stores runs once.
- Subscribers and auto-tracked effects have run when `batch()` returns, so no `await` is needed afterwards.
- Effects with an explicit dependency list (`effect(fn, deps)`) are the exception: they still run in a microtask after `batch()` returns.
- A `batch()` inside another one does nothing extra; the outermost one applies everything.
- If `fn` throws, the writes it made before throwing are still applied, then the error is thrown on.
- Writes that subscribers and effects make while the batch is being applied are applied in the same call, in further rounds. After 100 rounds it stops and logs an error.
- A store written in the batch also applies any of its changes that were already waiting for their microtask.

In each round, every store written in that round runs its `$beforeFlush` hooks and calls its subscribers, in the order the stores were first written. Then each effect queued by any of them runs once.

## Async functions

Only writes made before the first `await` are batched. Later writes happen after `batch()` has returned and are applied in the usual microtask. Passing an async function logs a warning:

```js
batch(async () => {
  store.a = 1;          // batched
  await fetch('/save');
  store.b = 2;          // not batched
});
```

## When you don't need it

Several writes to one store in the same tick already cause a single update. Use `batch()` when one action writes several stores that some effect reads together, or when you need the page or a test to see the result on the next line.

## See also

- [state()](state.md)
- [effect()](effect.md)
- [Using the core outside the browser](../../guides/universal-core.md#batch-in-tests-and-server-code)

---

<!-- lume:nav -->
**← Previous: [effect()](effect.md)** | **Next: [watch()](../addons/watch.md) →**
<!-- /lume:nav -->
