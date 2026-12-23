# Choosing effect, computed or watch

`effect()`, `computed()` and `watch()` all run code when state changes. They overlap, but each suits a different job.

| You want to | Use |
|-------------|-----|
| Derive a store key that the page binds to | `effect()` |
| React to several keys at once | `effect()` |
| Hand a derived value to code outside the store | `computed()` |
| Run a side effect when one key changes | `watch()` |
| Compare the new value with the previous one | `watch()` |
| Skip the first call | `watch(…, { immediate: false })` |

| Primitive | Where the result goes | What it tracks | Runs straight away |
|-|----------------------|----------------|-------------------|
| `effect(fn)` | Wherever `fn` writes it, often back into the store | Every store key read in `fn` | Yes |
| `computed(fn)` | `.value`, and `.subscribe()` callbacks | Every store key read in `fn` | Yes, so `.value` is set at once |
| `watch(store, key, fn)` | Wherever `fn` writes it | One key | Yes, unless `{ immediate: false }` |

## effect(): derived keys and side effects

Use `effect()` when the result should live in the store, so the page can bind to it, or when a side effect depends on several keys.

```js
import { state, effect } from 'lume-js';

const store = state({
  firstName: 'Ada',
  lastName: 'Lovelace',
  fullName: '',
  loading: false,
  error: false,
  ready: false,
});

effect(() => {
  store.fullName = `${store.firstName} ${store.lastName}`;
});

effect(() => {
  store.ready = !store.loading && !store.error;
});
```

The page can then use `fullName` and `ready` like any other key. `data-show` comes from the [`show`](../api/handlers/show.md) handler, so pass that to `bindDom()`:

```html
<p>Hello, <span data-bind="fullName"></span></p>
<p data-show="ready">Everything is loaded.</p>
```

```js
import { bindDom } from 'lume-js';
import { show } from 'lume-js/handlers';

bindDom(document.body, store, { handlers: [show] });
```

Don't write a key that the same effect reads, as in `store.count = store.count + 1`. Each write runs the effect again, and it stops only when Lume.js gives up after 100 passes and logs an error.

## computed(): a derived value outside the store

Use `computed()` when the derived value is used by JavaScript rather than bound in the page: another rendering library, a log, a canvas.

```js
import { state } from 'lume-js';
import { computed } from 'lume-js/addons';

const store = state({ price: 100, taxRate: 0.2 });

const total = computed(() => store.price * (1 + store.taxRate));
total.value; // 120

total.subscribe(value => {
  chart.setTotal(value);
});

total.dispose(); // when you no longer need it
```

Two things to know:

- `.value` updates in the same microtask as other subscribers, not at the moment of the write. Read straight after `store.price = 200`, it is still 120. After an `await`, or after a `batch()` that contains the write, it is 240.
- `effect()` doesn't track `.value`. To react to a computed, use its `subscribe()`.

If all you do with a computed is write its value back into the store, an effect does the same job more simply:

```js
// Roundabout
computed(() => store.a + store.b).subscribe(sum => { store.sum = sum; });

// Simpler
effect(() => { store.sum = store.a + store.b; });
```

## watch(): one key

Use `watch()` for a side effect tied to one key, such as saving it, sending it to analytics or syncing it to something outside the page. It can't pick up other keys by accident, because it doesn't track reads.

```js
import { state } from 'lume-js';
import { watch } from 'lume-js/addons';

const store = state({ theme: 'light', userId: null });

watch(store, 'theme', theme => {
  localStorage.setItem('theme', theme);
});

// Only later changes, not the starting null
watch(store, 'userId', id => {
  if (id) analytics.identify(id);
}, { immediate: false });
```

`watch()` returns a function that stops it.

By default the callback runs straight away with the current value, as `$subscribe` does. `{ immediate: false }` skips that first call.

The second argument, added in 2.5.0, is the value this watcher received last time, which helps with transitions:

```js
watch(store, 'status', (status, previous) => {
  if (previous === 'loading' && status === 'done') toast('Saved');
});
```

`previous` is `undefined` on the first call. With `{ immediate: false }`, the value at the time you called `watch()` counts as the first previous value. Several writes in one tick reach the watcher as one change, so `previous` is the last value it was given, not every value in between.

## $subscribe

`store.$subscribe(key, fn)` is what `watch()` uses underneath. `watch()` also checks that it was given a store and supplies the previous value, so use it in application code and keep `$subscribe` for addons and library code.

---

<!-- lume:nav -->
**← Previous: [Using the core outside the browser](universal-core.md)** | **Next: [Handlers](handlers.md) →**
<!-- /lume:nav -->
