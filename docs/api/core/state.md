# state()

Makes a reactive store from a plain object.

```ts
function state<T extends object>(initial: T): ReactiveState<T>
```

Exported by `lume-js` and `lume-js/state`.

## Parameters

`initial`: a plain object. `state()` throws if it gets a primitive, `null`, an array, or a frozen or sealed object.

## Returns

A `Proxy` with the same keys as `initial`. Reads inside an `effect()` are tracked, and writes notify subscribers. The store also has two methods:

- `$subscribe(key, fn)` calls `fn` straight away with the current value of `key`, then again after each change. It returns a function that unsubscribes. If that first call throws, so does `$subscribe`, and `fn` isn't kept.
- `$beforeFlush(fn)` calls `fn` at the start of every update of this store, before any subscriber. Registering the same function twice has no effect. It returns a function that removes it. Addons such as `withPlugins()` use it.

```js
import { state } from 'lume-js';

const store = state({ count: 0 });

store.count;      // read
store.count = 5;  // write: subscribers are told in a microtask

const stop = store.$subscribe('count', count => {
  console.log(count); // 5 now, then each new value
});
stop();
```

## Behaviour

- A write that doesn't change the value (compared with `Object.is`) does nothing.
- Subscribers run in a microtask after the write, once per key with the latest value, however many times the key was written. [`batch()`](batch.md) applies writes straight away instead.
- A store with no subscribers and no `$beforeFlush` hooks skips all of that: a write only stores the value. That makes stores cheap for data that is read back by polling, such as in an animation loop. A later `$subscribe` still gets the current value.
- Keys starting with `$` are not tracked.
- Writes to `__proto__`, `constructor` and `prototype` are ignored, with a warning in the console.
- At most 1000 subscribers per key. Past that, `$subscribe` logs an error and returns a function that does nothing.
- If updates keep causing more updates (for example an effect that writes a key it reads), the store stops after 100 passes and logs an error. This also holds when the updates pass between stores, such as two effects in different stores that keep writing each other.

`state()` changes the object you pass it: `$subscribe`, `$beforeFlush` and a hidden marker are added to it, and the store reads and writes its keys. Writing to the original object directly changes the value without notifying anyone, so use the store.

## Nested objects

Only a store's own keys are reactive. An object stored under a key is returned as it is, so changes inside it notify nobody unless it is a store too:

```js
const settings = state({ theme: 'dark' });
const store = state({ settings });

store.settings.theme = 'light'; // notifies, because settings is a store
```

An array under a key notifies when you assign a new array, not when you change it with `push()` or `splice()`. See [why nested state is wrapped explicitly](../../design/design-decisions.md#why-nested-state-must-be-explicitly-wrapped).

| Value | Works |
|-------|-------|
| Plain object | Yes |
| Object under a key | Only if it is a store too |
| Array under a key | When the array is replaced |
| `Map`, `Set` as the store | No: their methods throw through the proxy |
| Class instance as the store | Yes, unless its methods use private (`#`) fields |
| Function under a key | Stored and returned as it is |

## See also

- [How reactivity works](../../guides/reactivity.md)
- [effect()](effect.md) and [watch()](../addons/watch.md)
- [isReactive()](../addons/isReactive.md)

---

<!-- lume:nav -->
**← Previous: [Server rendering and hydration](../../guides/ssr-hydration.md)** | **Next: [bindDom()](bindDom.md) →**
<!-- /lume:nav -->
