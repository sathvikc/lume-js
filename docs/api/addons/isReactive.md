# isReactive()

Tells you whether a value is a store created by `state()`.

```ts
function isReactive(value: unknown): value is ReactiveState<object>
```

```js
import { isReactive } from 'lume-js/addons';
```

In 1.x, `isReactive` was exported from `lume-js`. Since 2.0 it's in `lume-js/addons`.

## Example

```js
import { state } from 'lume-js';
import { isReactive } from 'lume-js/addons';

const store = state({ count: 0 });

isReactive(store);  // true
isReactive({});     // false
isReactive(null);   // false
```

Use it in helpers that accept either a plain object or a store:

```js
function asStore(value) {
  return isReactive(value) ? value : state(value);
}
```

## How it decides

It returns `true` for an object that has the `Symbol.for('lume.reactive')` key, which `state()` adds, or that has a `$subscribe` method, which covers stores made by older versions. The check uses `in`, so calling `isReactive()` inside an effect doesn't make the effect depend on anything.

Because `state()` adds that key to the original object as well, `isReactive()` also returns `true` for the object you passed to `state()`, not only the store. And any object can add the key or a `$subscribe` method, so treat the result as a hint about type, not a security check.

## See also

- [state()](../core/state.md)

---

<!-- lume:nav -->
**← Previous: [withPlugins()](withPlugins.md)** | **Next: [Handler objects](../core/handlers.md) →**
<!-- /lume:nav -->
