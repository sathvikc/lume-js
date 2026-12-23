# How reactivity works

This page describes what happens on a read, on a write and inside an effect. You don't need it to use Lume.js, but it helps when an update doesn't happen the way you expected.

## The proxy

`state(obj)` returns a `Proxy` around `obj` with two traps. In outline:

```js
// Simplified: the real code is in src/core/state.js
function state(target) {
  return new Proxy(target, {
    get(obj, key) {
      notifyReadObservers(proxy, key); // how effect() learns what you read
      return obj[key];                 // the raw value, never a new proxy
    },
    set(obj, key, value) {
      if (Object.is(obj[key], value)) return true; // same value: nothing to do
      obj[key] = value;
      scheduleFlush(key);              // notify in a microtask
      return true;
    },
  });
}
```

`state()` takes objects only, not primitives, arrays or frozen objects. The [design decisions](../design/design-decisions.md#why-only-objects-in-state-not-primitives) explain why.

## Tracking

`effect(fn)` runs `fn` with a read observer switched on. Every store key read during that call is reported to the effect, which subscribes to it:

```js
effect(() => {
  console.log(store.a + store.b); // subscribes to a and b
});
```

When `fn` returns, the observer is switched off. Writes inside an effect don't subscribe to anything; only reads do. Each time the effect runs again it reads afresh, so a key it stops reading (for example, in the branch of an `if` that is no longer taken) is unsubscribed.

## Updates

A write doesn't notify anyone straight away. The store records which keys changed and schedules one flush with `queueMicrotask`. When the flush runs, after the current synchronous code has finished, every subscriber of a changed key is called once, with the latest value.

So three writes in a row cause one update:

```js
store.a = 1;
store.a = 2;
store.a = 3; // subscribers of a see 3, once
```

Each store flushes on its own. An effect that reads two stores, both written in the same tick, runs once for each store. Wrap the writes in [`batch()`](../api/core/batch.md) to run it once. See the design decisions on [microtask batching](../design/design-decisions.md#why-microtask-batching-instead-of-synchronous-updates) and [per-state batching](../design/design-decisions.md#why-per-state-batching-instead-of-global-scheduler).

A store that nothing subscribes to skips all of this: the write only stores the value.

## Nested objects

The `get` trap returns `obj[key]` as it is. A plain object under a key is not reactive, so writes inside it notify nobody:

```js
const bad = state({ user: { name: 'Ada' } });
bad.user.name = 'Grace'; // no notification

const good = state({ user: state({ name: 'Ada' }) });
good.user.name = 'Grace'; // notifies subscribers of name
```

A binding such as `data-bind="user.name"` subscribes to every store along its path. Replacing `user` with another store, or assigning it later when it started as `null`, moves the binding to the new object. A path can also pass through a plain object or array, but the binding isn't told when something inside that one is replaced. The last key always has to be on a store. The [`bindDom()` reference](../api/core/bindDom.md#paths) has the details.

Arrays work the same way. Assigning a new array to the key notifies; changing the array in place doesn't, because the key still holds the same array:

```js
const store = state({ todos: [] });

store.todos = [...store.todos, { text: 'Buy milk' }]; // notifies
store.todos.push({ text: 'Buy milk' });                // doesn't notify
```

The reasons are in [why nested state must be explicitly wrapped](../design/design-decisions.md#why-nested-state-must-be-explicitly-wrapped).

## What doesn't work

- `Map` and `Set`: `state(new Map())` doesn't throw, but calling `.get()` or `.set()` on the result does, because the methods run against the proxy instead of the real map. Use plain objects and arrays.
- Class instances with private fields: a method that reads `this.#field` throws when called through the proxy. Classes without private fields work, and writes made by their methods notify as usual.
- Functions stored in a store are returned as they are, not wrapped. Reading the key is tracked like any other read, so assigning a new function updates whatever used it (the `on()` handler relies on this).

## A mistake to avoid

Don't call `$subscribe` inside an effect. The effect subscribes every time it runs, so each run adds another subscriber, and the code runs once for the effect and again for each of them:

```js
// Don't
effect(() => {
  store.$subscribe('count', render);
});
```

Use either `effect()` or `$subscribe` (or `watch()`) for a given key, not both.

## Cleanup

`effect()` and `bindDom()` each return a function that undoes them. Call it when the part of the page they serve is removed:

```js
const stop = effect(() => { /* … */ });
stop(); // unsubscribes; the effect won't run again

const unbind = bindDom(root, store);
unbind(); // removes every binding under root
```

See [Cleanup](cleanup-and-dispose.md).

---

<!-- lume:nav -->
**← Previous: [Core concepts](core-concepts.md)** | **Next: [Using the core outside the browser](universal-core.md) →**
<!-- /lume:nav -->
