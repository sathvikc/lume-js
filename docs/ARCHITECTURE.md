# Lume.js architecture

How the code works, for people changing the library. Process rules are in [`AGENTS.md`](../AGENTS.md), and the reasons behind each decision are in [`docs/design/design-decisions.md`](design/design-decisions.md).

## What it is for

Most reactive libraries ask for a build step, a template syntax of their own, and tens of kilobytes of runtime. Lume.js uses what the platform already has: a `Proxy` for reactive state, `data-*` attributes on valid HTML for binding, and `<template>` for list rows. The aim is reactive pages with nothing to compile and nothing to migrate away from later.

## Package entries

| Entry | Contents | Size (gz) | Budget |
|---|---|---|---|
| `lume-js/state` | `state`, `batch`, `untracked`, `withReadObserver`, no DOM code | <!-- lume:size-state -->1.44<!-- /lume:size-state --> KB | ≤ <!-- lume:budget-state -->1.75<!-- /lume:budget-state --> KB |
| `lume-js` | kernel + `bindDom`, `effect` | <!-- lume:size-index -->2.98<!-- /lume:size-index --> KB | ≤ <!-- lume:budget-index -->3.00<!-- /lume:budget-index --> KB |
| `lume-js/handlers` | optional attribute handlers | <!-- lume:size-handlers -->1.32<!-- /lume:size-handlers --> KB | ≤ <!-- lume:budget-handlers -->2.00<!-- /lume:budget-handlers --> KB |
| `lume-js/addons` | optional helpers | <!-- lume:size-addons -->5.86<!-- /lume:size-addons --> KB | ≤ <!-- lume:budget-addons -->6.00<!-- /lume:budget-addons --> KB |
| CDN `lume.global.js` | IIFE all-in-one | <!-- lume:size-global -->8.51<!-- /lume:size-global --> KB | ≤ <!-- lume:budget-global -->8.75<!-- /lume:budget-global --> KB |

## System diagram

```
                        ┌────────────────────────────────────────────┐
                        │                 user code                  │
                        └──────┬──────────────┬──────────────┬───────┘
                               │ writes       │ effect(fn)   │ bindDom(root, store)
                               ▼              ▼              ▼
┌───────────────────────────────────┐  ┌──────────────┐  ┌────────────────────────┐
│ core/state.js                     │  │ core/        │  │ core/bindDom.js        │
│  Proxy set trap                   │  │ effect.js    │  │  compiled selector     │
│   ├─ Object.is change check       │  │  auto-track  │  │  [data-bind]+handlers  │
│   ├─ pendingNotifications (Map)   │◄─┤  via         │  │  watchPath: follows    │
│   └─ scheduleFlush()              │  │  withRead-   │  │  each path, relinks    │
│  Proxy get trap                   │─►│  Observer    │  │  $subscribe per attr   │
│   └─ notify read observers        │  │  or explicit │  │  delegated 'input'     │
│  $subscribe / $beforeFlush        │  │  deps mode   │  │  listener (two-way)    │
└───────────────┬───────────────────┘  └──────────────┘  └───────────┬────────────┘
                │ enqueueIfBatching(flushStep)?                      │
                ▼                                                    ▼
┌───────────────────────────────────┐               ┌───────────────────────────────┐
│ core/batch.js                     │               │ handlers/* (opt-in)           │
│  batchDepth, batchedStates        │               │  { attr, apply(el, val) }     │
│  synchronous wave flush,          │               │  show, classToggle, boolAttr, │
│  cross-store effect dedupe        │               │  ariaAttr, stringAttr, on, …  │
└───────────────────────────────────┘               └───────────────────────────────┘
                       addons/* build ONLY on core primitives:
        computed · watch · repeat · persist · hydrateState · cleanupGroup · withPlugins · debug
```

**Dependency directions.** `core/state.js` imports only `core/batch.js`, `core/brand.js` and `utils/log.js`, and `batch.js` never imports `state.js`, so there is no cycle. Addons import core and never each other. Handlers import nothing except, at most, `utils/log.js`. Every module's top level is free of side effects, because the package declares `sideEffects: false`. Review enforces these rules; no tool does.

## Module walkthrough

### `core/state.js` (about 370 lines, the kernel)

- `state(obj)` accepts a plain, mutable object that isn't an array, and returns a `Proxy` over it.
- The set trap drops writes to `__proto__`, `constructor` and `prototype`, skips writes that don't change the value (compared with `Object.is`, so `NaN` and `-0` behave), records the key in the store's `pendingNotifications` map (the last write per key wins) and schedules a flush.
- The flush runs in a microtask, once per store. Each pass runs the `$beforeFlush` hooks, then `notifySubscribers`, then the queued effects (kept in a `Set`, so each runs once). `notifySubscribers` empties the map before it calls anyone, so a subscriber that writes back lands in the next pass instead of being lost or delivered twice. After 100 passes the flush stops and logs an error. A flush scheduled while another store's flush runs starts counting from that flush's pass (the module-level `chainIterations`), so a loop passed between stores through microtasks hits the same limit.
- The get trap ignores `$`-prefixed keys. For every other key it tells the module-level `readers` set, which holds the active read observers. That is the whole auto-tracking hook.
- `withReadObserver(onRead, fn)` runs `fn` with an observer registered. Several can be active at once, which nested effects and dev tools rely on.
- `untracked(fn)` runs `fn` with every observer paused, then restores them. `withPlugins()` uses it to read a key's old value during a write.
- `REACTIVE_BRAND = Symbol.for('lume.reactive')` (in `core/brand.js`, so addons can import it without the kernel) marks stores for `isReactive()`, including stores from another copy of the library. It is non-enumerable, so spreading a store doesn't copy it, and it is not a security boundary.
- Each key takes at most 1000 subscribers. Past that, `$subscribe` logs an error and returns a function that does nothing, which turns a subscription leak into a visible error.
- `$subscribe(key, fn)` calls `fn` straight away with the current value, then on each change.

### `core/batch.js` (about 140 lines)

While `batchDepth` is above zero, a store that is written skips its microtask and adds its flush step (one function that runs the `$beforeFlush` hooks and `notifySubscribers`, then returns the queued effects) to a module-level set. When the outermost `batch()` ends, it drains that set synchronously in rounds: every subscriber in the round first, then every effect queued by any store in it, from one shared set. An effect that reads several written stores therefore runs once. Writes made during a round go into the set again and run in the next round, up to 100 rounds. A nested `batch()` adds nothing. If `fn` throws, the writes made before the throw are still applied. An async `fn` gets a console warning, because only the writes before its first `await` are batched.

### `core/effect.js` (about 240 lines)

An effect runs in one of two modes.

- **Auto-tracking**, the default, runs `fn` under `withReadObserver`. Each `(store, key)` read subscribes the effect to that key, and a change queues the effect on that store's `pendingEffects`. Dependencies are kept in a `Map` from store to a `Map` of keys, so the same key name on two stores stays separate. After each run, keys that weren't read again are unsubscribed. A run that reads nothing or throws keeps the previous dependencies, so the effect doesn't go dead. A saved and restored `currentEffect` lets effects nest.
- **Explicit dependencies**, `effect(fn, [[store, 'a', 'b'], …])`, subscribes to exactly those keys and runs `fn` at most once per microtask however many of them change.

Both return a function that removes every subscription.

### `core/bindDom.js` (about 250 lines)

`bindDom()` builds one selector from `[data-bind]` and every handler's `attr`, queries the root once, and wires each match. `data-bind` is handled specially: a subscription writes the value to the element, and one delegated `input` listener on the root writes form values back. Every other attribute goes through the handler contract `{ attr, apply(el, value) }`, where a handler you pass replaces a built-in one with the same `attr`. The built-ins are `hidden`, `disabled`, `checked` and `required`, which set properties, and `aria-expanded` and `aria-hidden`.

Paths such as `user.address.city` are followed by a chain of subscriptions (`watchPath` and `follow`). A plain key is one `$subscribe`. For a longer path, every intermediate key is subscribed too, and when one changes, everything below it is unsubscribed and linked again to the new value, so replacing `user`, or assigning it after `null`, moves the binding. The `input` listener writes to the object the chain ends on at that moment. Plain objects and arrays along the path are stepped through once and not watched, so `list.0.name` works over an array of stores. A broken chain renders empty, and a missing key, a primitive in the middle, or a last key on a plain object logs a warning.

Elements are still matched once, when `bindDom()` runs; there is no `MutationObserver` and no rescan in the core (the `bindLive` addon adds one). `applyBindValue` sets `value` or `checked` on form controls and text on everything else: it updates the element's one text node in place when it has one, and otherwise sets `textContent`. Never `innerHTML`, which is the library's protection against injected markup. If the document is still loading, binding waits for `DOMContentLoaded`.

### `handlers/`

Each handler is a `{ attr, apply }` object, with an optional `detach` that `bindLive` calls when a binding ends, or a function that returns one: `show` (`hidden = !value`), `className`, `classToggle(...names)`, `boolAttr(name)`, `ariaAttr(name)`, `stringAttr(name)` (sets or removes an attribute, and filters dangerous URLs), `on(...types)` (adds the function stored at the key as an event listener), the `htmlAttrs()` preset, and the `formHandlers` and `a11yHandlers` arrays. A new handler needs no change to the core.

### `addons/`

- `computed(fn)` is a read-only derived value with `.value` and `.subscribe()`, for code outside the store. Inside a store, an effect that writes a key does the same job.
- `watch(store, key, fn, { immediate })` follows one key and passes the previous value.
- `repeat(container, store, key, options)` renders a keyed list and reuses elements, either from `create` and `update` functions or from a `<template>`. Template rows are bound with the same `applyBindValue` as `bindDom()`, so the two can't drift apart.
- `bindLive(root, store, options)` is `bindDom()` for HTML that changes: one `MutationObserver` on the root binds elements as they are added, cleans up removed ones and rebinds an element whose binding attribute changes. It binds through the same internal binder as `bindDom()` (`createBinder` in `core/bindDom.js`), one element at a time, so the two can't drift apart. Handlers that have `detach` are wrapped so that `apply` also gets an owner object for this call; the core knows nothing about it.
- `persist(store, storageKey, options)` restores keys from storage when called and saves them on change. It survives storage that throws `SecurityError`, as in some private modes and sandboxed frames.
- `hydrateState(selector, validate)` reads starting state from a `<script type="application/json">` element with `JSON.parse`, so no code runs.
- `createCleanupGroup()` collects cleanup functions and runs them together.
- `withPlugins()` adds plugin hooks to a store from the outside, and `createDebugPlugin()` and `debug` log and count what a store does.

### Build and site

`scripts/build.js` writes `dist/`: an `.mjs` and a minified `.min.mjs` per entry, plus the classic-script build, all with source maps. The `.mjs` files share chunks. Of the `.min.mjs` files (built by `build-cdn.js`), `state`, `index` and `handlers` are single files, and `addons.min.mjs` imports `effect` from `./index.min.mjs` so the two share one core; the build fails if an addon would bundle a stateful core module or needs a name `index.min.mjs` doesn't export. `check-size.js` enforces the gzip budget of each entry, `complexity.js` enforces cyclomatic complexity of at most 10 per function and a maintainability index of at least 50 per file, `bench-core.js` runs micro-benchmarks, and `bench-compare.js` times two builds against each other (the cases are in `bench-cases.js`): the Perf workflow runs it on every PR that touches the library and posts the result as a comment, without ever failing the PR. `build-metrics.js` and `sync-docs.js` write the version, sizes, budgets and test count into the docs (see `AGENTS.md`).

`site/build.js` generates the docs site into `site/dist/` from the markdown in `docs/`, and from each release tag's `docs/` for the version picker. The site's own client code in `site/client/` runs on Lume.js. `.github/workflows/gh-pages.yml` deploys it, `ci.yml` runs every gate, and `publish.yml` publishes to npm when a GitHub release is published (`prepublishOnly` runs `validate` first).

## A write, start to finish

1. `const store = state({ count: 0 })` returns a proxy over the object.
2. `bindDom(document.body, store)` runs the selector query, calls `$subscribe('count', …)` for each bound element, and paints the current value straight away.
3. `effect(() => { store.doubled = store.count * 2 })` runs its body under a read observer, and the read of `count` subscribes the effect to that key.
4. `store.count = 5` goes through the set trap, which records `count` in `pendingNotifications` and schedules a microtask.
5. The microtask flush calls the subscribers, which update `textContent` and `value`, then runs the queued effect once. The effect writes `doubled`, and the second pass of the same flush delivers it.
6. Typing in `<input type="number" data-bind="count">` reaches the delegated `input` listener, which sets `store.count` to the field's `valueAsNumber`, and the cycle repeats. When one action writes several stores, `batch()` applies them in one synchronous round, with effects deduplicated across the stores.

## Dependencies

There are no runtime dependencies. Everything in `package.json` is for development: Vitest and jsdom for unit tests, Playwright for the Chromium smoke tests over `examples/`, ESLint with sonarjs for lint and complexity, terser for minifying, TypeScript to check the handwritten `.d.ts` files, Vite for the examples dev server, and marked and highlight.js for the docs site.

## Extension points

1. **Handlers** add `data-*` attributes with no change to the core.
2. **`withPlugins()`** adds hooks to a store.
3. **`$beforeFlush`** runs before each update of a store; `withPlugins()` uses it for `onNotify`.
4. **`withReadObserver()`** lets you build your own tracking or dev tools. It is an internal API and may change before it is declared stable.
5. **Addons**: anything that can be built from `state`, `effect` and `$subscribe` belongs in an addon, not in the kernel.
