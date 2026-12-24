# watch()

Calls a function when one key of a store changes, with the new and the previous value.

```ts
function watch(
  store: ReactiveState<any>,
  key: string,
  fn: (value: any, previous: any) => void,
  options?: { immediate?: boolean }
): () => void
```

```js
import { watch } from 'lume-js/addons';
```

## Parameters

- `store`: a store made with `state()`. Throws for anything else.
- `key`: the key to watch.
- `fn`: called as `fn(value, previous)`.
- `options.immediate`: call `fn` straight away with the current value. Default `true`.

`previous` is the value this watcher received last time. It's `undefined` on the immediate call. With `immediate: false`, the value at the time you called `watch()` is the first `previous`. Several writes in one update, or in one `batch()`, reach the watcher as one change, so `previous` is the last value it was given, not every value in between. Writes that end where they started (`a = 3; a = 2` while `a` is 2) still call `fn`, with `value === previous`.

> Added in 2.5.0. In 2.4.0 and earlier, `fn` gets only the new value.

## Returns

A function that stops watching.

## Examples

```js
import { state } from 'lume-js';
import { watch } from 'lume-js/addons';

const store = state({ theme: 'light', status: 'idle', count: 0 });

watch(store, 'theme', theme => {
  document.documentElement.dataset.theme = theme;
});
// runs now with 'light', then on each change

watch(store, 'status', (status, previous) => {
  if (previous === 'loading' && status === 'error') showRetry();
});

watch(store, 'count', count => {
  sendAnalytics('count_changed', count);
}, { immediate: false }); // only later changes
```

Stopping from inside the callback:

```js
const stop = watch(store, 'count', count => {
  if (count >= 10) {
    celebrate();
    stop();
  }
}, { immediate: false });
```

With the default `immediate: true`, the first call happens before `watch()` returns, when `stop` isn't assigned yet. Use `immediate: false`, as here, if the callback may stop itself on that first call.

## Nested stores

`watch()` reacts to assignments to the key itself. If `store.user` holds another store, `store.user.name = 'Grace'` doesn't call a watcher on `'user'`; `store.user = state({ … })` does, with the old store as `previous`. Watch `store.user` and its keys separately if you need both.

## watch or effect

| | `effect(fn)` | `watch(store, key, fn)` |
|-|--------------|-------------------------|
| Runs when | Any key it read changes | This key changes |
| Arguments | None | New and previous value |
| First run | Always, straight away | Straight away unless `immediate: false` |
| Good for | Derived keys, effects that read several keys | Saving, analytics, transitions |

## See also

- [effect()](../core/effect.md) and [computed()](computed.md)
- [Choosing effect, computed or watch](../../guides/choosing-reactive-primitives.md)

---

<!-- lume:nav -->
**← Previous: [untracked()](../core/untracked.md)** | **Next: [computed()](computed.md) →**
<!-- /lume:nav -->
