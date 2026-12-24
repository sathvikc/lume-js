# Upgrading from 1.x to 2.x

Most code written for 1.x keeps working in 2.x. One import moved: `isReactive()` is now in `lume-js/addons`.

```diff
- import { state, isReactive } from 'lume-js';
+ import { state } from 'lume-js';
+ import { isReactive } from 'lume-js/addons';
```

Then update the dependency:

```bash
npm install lume-js@2
```

`state()`, `bindDom()`, `effect(fn)`, `$subscribe`, `data-bind` and the 1.x addons (`computed()`, `watch()`, `repeat()` with `render`) work as before, with these differences to check:

- **Attributes `bindDom()` now reads.** 1.x only looked at `data-bind`. 2.x also binds `data-hidden`, `data-disabled`, `data-checked`, `data-required`, `data-aria-expanded` and `data-aria-hidden` as store paths. If your markup uses any of these for something else, rename them or the store will drive them.
- **Blocked keys.** Writes to `__proto__`, `constructor` and `prototype` are ignored with a warning.
- **Subscriber limit.** A key takes at most 1,000 subscribers; past that, `$subscribe` logs an error and does nothing.
- **`watch()` callbacks** get a second argument, the previous value, since 2.5.0. A callback that is a function with an optional second parameter of its own, such as `watch(store, 'n', format)` where `format(value, options)`, will receive the previous value there.

The [changelog](../../CHANGELOG.md) lists every release.

## What 2.x adds

Core:

- `batch(fn)` applies several writes, across stores, in one update.
- `effect(fn, deps)` takes an optional list of `[store, …keys]` to track instead of tracking reads.
- `bindDom()` accepts handlers, and has six built-in attributes: `data-hidden`, `data-disabled`, `data-checked`, `data-required`, `data-aria-expanded` and `data-aria-hidden`.
- 2.5: `data-bind` paths follow a nested store when it's replaced, and `data-bind-scope` keeps an outer `bindDom()` out of a region.
- `lume-js/state` is a DOM-free entry point with only the core.
- `untracked(fn)` reads a store inside an effect without depending on it.
- `withReadObserver()` lets you build your own tracking primitives.

`lume-js/handlers`: `show`, `classToggle()`, `className`, `stringAttr()`, `boolAttr()`, `ariaAttr()`, `on()`, `htmlAttrs()`, `formHandlers` and `a11yHandlers`.

`lume-js/addons`:

- `repeat()` gained `create`, `update` and `remove`, a `<template>` mode (2.3) and row selection (2.5).
- `persist()` saves keys to `localStorage`.
- `hydrateState()` reads starting state that a server wrote into the page.
- `createCleanupGroup()` collects cleanup functions.
- `withPlugins()` adds plugin hooks to a store, and `createDebugPlugin()` and `debug` log what a store does.

## Packaging

2.x also ships built files in `dist/`, including minified ones for CDNs and a classic-script build that sets `window.Lume`. See [Installation](installation.md).

---

<!-- lume:nav -->
**← Previous: [Working with arrays](../tutorials/working-with-arrays.md)** | **Next: [FAQ](faq.md) →**
<!-- /lume:nav -->
