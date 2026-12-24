# Using the core outside the browser

`state()`, `batch()`, `untracked()` and `withReadObserver()` don't touch the DOM. The `lume-js/state` entry contains only those four, <!-- lume:size-state -->1.44<!-- /lume:size-state --> KB gzipped, and runs in Node, workers and command-line tools as well as browsers. It uses only standard JavaScript, so other runtimes such as Deno and Bun should work too, but the test suite runs on Node only.

```js
import { state, batch } from 'lume-js/state';
```

In the browser, the main entry adds `bindDom()` and `effect()` to the same functions:

<!-- lume:comment-size-index -->
```js
import { state, bindDom, effect, batch } from 'lume-js';   // 2.98 KB
```
<!-- /lume:comment-size-index -->

Both entries are built from the same modules, so with npm, or with the unminified `.mjs` files from a CDN, a store made with one works with the other. From a CDN, `state.min.mjs` and `index.min.mjs` are each a single file with its own copy of the core, so load one of them, not both: `index.min.mjs` already exports everything `state.min.mjs` does. See [Installation](installation.md).

## A Node example

Save this as `build-status.mjs` and run `node build-status.mjs`:

```js
import { state, batch } from 'lume-js/state';

const build = state({ step: 'idle', filesDone: 0, filesTotal: 0 });

build.$subscribe('step', step => console.log(`step: ${step}`));

build.step = 'compiling';
batch(() => {
  build.filesTotal = 120;
  build.filesDone = 0;
});

for (let i = 1; i <= 120; i++) {
  build.filesDone = i; // no subscriber logs each one; the last value wins
}
build.step = 'done';

queueMicrotask(() => {
  console.log(`finished ${build.filesDone}/${build.filesTotal}`);
});
```

It prints:

```
step: idle
step: compiling
step: done
finished 120/120
```

`$subscribe` calls its function straight away with the current value, which is where `idle` comes from. `compiling` is printed by the end of `batch()`, which flushes every change to the store made so far, not only the ones inside the batch.

## Batch in tests and server code

Without `batch()`, subscribers run in a microtask, so a test has to `await` before checking. Inside `batch()`, they have run by the time the next line starts:

```js
import { state, batch } from 'lume-js/state';
import assert from 'node:assert';

const order = state({ items: 0, total: 0 });
const seen = [];
order.$subscribe('total', total => seen.push(total));

batch(() => {
  order.items = 3;
  order.total = 42;
});

assert.deepStrictEqual(seen, [0, 42]); // no await needed
```

## What isn't in `lume-js/state`

| Missing | Where it is |
|---------|-------------|
| `bindDom()` | `lume-js` |
| `effect()` | `lume-js` |
| `computed()`, `watch()`, `persist()` and the other addons | `lume-js/addons` |

`effect()`, `watch()` and `computed()` don't need a DOM either, so you can use them in Node by importing from `lume-js` and `lume-js/addons`. They are left out of `lume-js/state` to keep it small. On a server, `$subscribe` or `watch()` is often clearer than an effect anyway.

## Building your own primitive

`effect()` is built on `withReadObserver(onRead, fn)`, which calls `onRead(store, key)` for every store read while `fn` runs, and returns what `fn` returns. You can use it the same way:

```js
import { state, withReadObserver } from 'lume-js/state';

const store = state({ a: 1, b: 2 });

const keys = [];
const sum = withReadObserver(
  (store, key) => keys.push(key),
  () => store.a + store.b
);

console.log(sum, keys); // 3 [ 'a', 'b' ]
```

Only reads made during the synchronous run of `fn` are reported.

## From a CDN

```html
<script type="module">
  import { state, batch } from 'https://cdn.jsdelivr.net/npm/lume-js@2/dist/state.min.mjs';
</script>
```

## Sizes

| Entry | Gzipped | Limit checked in CI |
|-------|---------|---------------------|
| `lume-js/state` (`dist/state.min.mjs`) | <!-- lume:size-state -->1.44<!-- /lume:size-state --> KB | <!-- lume:budget-state -->1.75<!-- /lume:budget-state --> KB |
| `lume-js` (`dist/index.min.mjs`) | <!-- lume:size-index -->2.98<!-- /lume:size-index --> KB | <!-- lume:budget-index -->3.00<!-- /lume:budget-index --> KB |

`scripts/check-size.js` fails the build when an entry goes over its limit.

## See also

- [state()](../api/core/state.md) and [batch()](../api/core/batch.md)
- [Server rendering and hydration](ssr-hydration.md)
- [Why there is a `lume-js/state` entry](../design/design-decisions.md#why-a-lume-jsstate-entry-instead-of-demoting-binddomeffect-v23)

---

<!-- lume:nav -->
**← Previous: [How reactivity works](reactivity.md)** | **Next: [Choosing effect, computed or watch](choosing-reactive-primitives.md) →**
<!-- /lume:nav -->
