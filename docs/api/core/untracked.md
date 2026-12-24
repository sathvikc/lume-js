# untracked()

Runs a function without tracking what it reads, so the effect or computed that calls it doesn't run again when those keys change.

```ts
function untracked<T>(fn: () => T): T
```

Exported by `lume-js` and `lume-js/state`.

## Parameters

`fn`: a synchronous function that reads one or more stores.

## Returns

Whatever `fn` returns. If `fn` throws, the error is thrown on and tracking resumes.

## Example

An effect depends on every key it reads. Wrap a read in `untracked()` when you need the value but don't want the effect to run again for it:

```js
import { state, effect, untracked } from 'lume-js';

const store = state({ message: 'Hi', user: 'Ada' });

effect(() => {
  const user = untracked(() => store.user);
  console.log(`${user}: ${store.message}`);
});
// logs "Ada: Hi"

store.user = 'Bob';      // nothing: user isn't tracked
await Promise.resolve();
store.message = 'Hello'; // logs "Bob: Hello"
```

## Things to know

- It covers the reads made before `fn` returns. Reads after an `await` are never tracked anyway.
- It only changes what reads do. Writes inside `fn` still update subscribers, bindings and other effects.
- An `effect()` created inside `fn` tracks its own reads as usual.
- If the effect should only follow a few fixed keys, an [explicit dependency list](effect.md#explicit-dependencies) is clearer.

## See also

- [effect()](effect.md)
- [computed()](../addons/computed.md)

---

<!-- lume:nav -->
**← Previous: [batch()](batch.md)** | **Next: [watch()](../addons/watch.md) →**
<!-- /lume:nav -->
