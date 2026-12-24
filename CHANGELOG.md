# Changelog

All notable changes to Lume.js are documented in this file. Each entry links to the pull request with the full detail; releases up to 1.0.0 predate pull requests.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.0.0/), and this project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [Unreleased]

### Added

- **`untracked(fn)` reads a store without depending on it:** use it in an `effect()` or `computed()` that needs a value but shouldn't run again when that value changes.

### Fixed

- **Writing through `withPlugins()` inside an effect no longer loses later edits:** the effect doesn't depend on the key it writes, so it won't run again and overwrite what the user typed.
  - Migration: if an effect relied on running again when a key it only writes changed, read that key in the effect.

## [2.8.0] - 2026-12-23

### Added

- **Custom handlers can clean up after themselves:** `bindLive()` calls a handler's optional `detach(el, owner)` when a binding ends. Existing handlers work unchanged. ([#103](https://github.com/sathvikc/lume-js/pull/103))

### Changed

- **Stopping `bindLive()` removes `on()` listeners:** elements that stay on the page no longer run them. `bindDom()` still leaves its listeners in place. ([#103](https://github.com/sathvikc/lume-js/pull/103))
  - Migration: if a button should keep working after you stop `bindLive()`, add its listener with `addEventListener()` instead of `data-onclick`.

### Fixed

- **`bindLive()` detaches `on()` listeners with their attribute or element:** removing `data-onclick`, or moving the button out of the root, no longer leaves the old action running. ([#103](https://github.com/sathvikc/lume-js/pull/103))
- **A click no longer goes missing under `bindLive()`** when another listener on the same element changes one of its binding attributes, such as `data-aria-expanded`, during that click. ([#103](https://github.com/sathvikc/lume-js/pull/103))
- **Calling a `computed()` unsubscribe function twice is harmless:** it no longer removes another subscription that uses the same callback. ([#104](https://github.com/sathvikc/lume-js/pull/104))
- **A subscriber that throws on its first, immediate call is no longer kept:** `$subscribe()` and `computed().subscribe()` still throw the error, but the callback doesn't run again on later changes. ([#104](https://github.com/sathvikc/lume-js/pull/104))

### Documentation

- **Installation guide says which CDN files work together:** mixing readable files such as `index.mjs` with `addons.min.mjs` makes `computed()` and `effect()` silently miss changes. ([#102](https://github.com/sathvikc/lume-js/pull/102))
- **Both tutorials run in every supported browser:** they import from full CDN URLs, because import maps need a newer browser than Lume.js does. ([#102](https://github.com/sathvikc/lume-js/pull/102))
- **Corrected guides:** detaching `on()` listeners, file inputs, dotted paths, what `repeat()` rows keep, and the `computed()` and `bindDom()` types now match how the library behaves. ([#102](https://github.com/sathvikc/lume-js/pull/102))

## [2.7.0] - 2026-12-22

### Added

- **`bindLive()` in the script-tag build:** pages that load `lume.global.js` with a classic script tag, such as htmx or Turbo pages, can now use `Lume.bindLive()` for HTML swapped in after load. ([#100](https://github.com/sathvikc/lume-js/pull/100))
- **`hydrateState<T>()` keeps your state's keys in TypeScript:** it returns `Partial<T>`; the call without a type still returns `object`. ([#100](https://github.com/sathvikc/lume-js/pull/100))

### Fixed

- **`ariaAttr()` writes the value for attributes that take text, an id or a number:** `ariaAttr('label')` now sets `aria-label="Close"` instead of `"true"`. True/false states such as `aria-pressed` are unchanged. ([#100](https://github.com/sathvikc/lume-js/pull/100))
  - Migration: if you bound one of these to a value only for being truthy, such as `ariaAttr('current')` on a selected id, store `true`, `false` or the exact token instead. `null` now removes the attribute.
- **One `Plugin` type from both `lume-js` and `lume-js/addons`:** `name` is optional in both and hook values are `any`, so a plugin that compiled against either still compiles. ([#100](https://github.com/sathvikc/lume-js/pull/100))

### Documentation

- **`withPlugins()` page explains a known bug:** inside an effect, a write through the wrapper can overwrite later changes to that key; write through the original store there until 3.0 fixes it. ([#100](https://github.com/sathvikc/lume-js/pull/100))

## [2.6.2] - 2026-12-22

### Fixed

- **Effects in two stores that keep writing each other no longer freeze the page:** the loop now stops after 100 passes and logs the usual error. ([#98](https://github.com/sathvikc/lume-js/pull/98))

## [2.6.1] - 2026-12-22

### Changed

- **Shorter, clearer core warnings:** the infinite-loop, subscriber-limit and async `batch()` messages now say what went wrong and what to check, in fewer words. ([#96](https://github.com/sathvikc/lume-js/pull/96))

### Fixed

- **Subscribers no longer get an older value after a newer one** when a subscriber's `batch()` changes a key that was still waiting in the same update, or a key is unsubscribed and subscribed again before it flushes. ([#96](https://github.com/sathvikc/lume-js/pull/96))
- **A subscriber added after a write, before it flushes, gets that value once:** `$subscribe()` and `watch()` no longer deliver it a second time when the flush runs. ([#96](https://github.com/sathvikc/lume-js/pull/96))
- **Unsubscribe functions remove only their own subscription,** even when called twice, and a `$beforeFlush` hook that removes itself no longer makes the next hook miss the update. ([#96](https://github.com/sathvikc/lume-js/pull/96))
- **`withReadObserver()` keeps observing** after a nested call with the same observer returns. ([#96](https://github.com/sathvikc/lume-js/pull/96))
- **A stopped `effect()` stays stopped:** a run its stores had already queued no longer happens and subscribes it again. ([#96](https://github.com/sathvikc/lume-js/pull/96))
- **An `effect()` or `computed()` re-runs when a `batch()` inside its own run changes something it read,** instead of keeping the stale result. ([#96](https://github.com/sathvikc/lume-js/pull/96))
- **A `bindLive()` input writes only to its current binding:** not to its old key after `data-bind` changes or goes away, and not to both stores after moving into a nested `data-bind-scope`. ([#96](https://github.com/sathvikc/lume-js/pull/96))
- **Typing into a bound number field keeps what you type:** values such as `1e-3`, `1e2` and `-2.5` are no longer cut short while you type them, and a field already showing the stored value is left alone. ([#96](https://github.com/sathvikc/lume-js/pull/96))
- **A `computed()` subscriber that throws or unsubscribes no longer affects the others:** the value stays correct, the other subscribers still get it, and the error is logged as a subscriber error. ([#96](https://github.com/sathvikc/lume-js/pull/96))
- **A `repeat()` `remove` callback that throws no longer stops the other rows from being removed:** the error is logged and teardown finishes. ([#96](https://github.com/sathvikc/lume-js/pull/96))
- **`repeat()` over a `computed()` renders each row once when it starts,** instead of running `render` or `update` twice for every row. ([#96](https://github.com/sathvikc/lume-js/pull/96))
- **`repeat()` keeps the selection direction of a focused input when rows move,** so a selection made with Shift and the arrow keys extends the right way afterwards. ([#96](https://github.com/sathvikc/lume-js/pull/96))
- **`watch(null, …)` throws its own error** saying the store must come from `state()`, instead of a TypeError. ([#96](https://github.com/sathvikc/lume-js/pull/96))
- **Minified and script-tag builds log safely where `console` is missing:** a warning is skipped there instead of throwing a ReferenceError. ([#96](https://github.com/sathvikc/lume-js/pull/96))

### Documentation

- **Redesigned examples you can download:** every demo matches the docs site, works better from the keyboard, and comes as a single HTML file that runs in your browser. ([#95](https://github.com/sathvikc/lume-js/pull/95))
- **Installation guide lists `bindLive()`** among the addons and says the script-tag build leaves it out. ([#96](https://github.com/sathvikc/lume-js/pull/96))
- **`withPlugins()` page notes that an empty plugin list returns the store itself,** which has no `$dispose()`. ([#96](https://github.com/sathvikc/lume-js/pull/96))

## [2.6.0] - 2026-12-18

### Added

- **`bindLive()` addon binds HTML swapped in later** by htmx, Turbo or `innerHTML`, and removes the bindings of elements that leave the page. ([#79](https://github.com/sathvikc/lume-js/pull/79))

### Changed

- **Smaller core:** `lume-js/state` is about 85 bytes smaller gzipped and `lume.global.js` about 60, with no API change; the addons file grows with the new `bindLive()`. ([#81](https://github.com/sathvikc/lume-js/pull/81))
- **First `bindDom()` pass is faster when nothing on the page uses `data-bind-scope`:** it skips an ancestor lookup per element, about 15% faster in tests. ([#82](https://github.com/sathvikc/lume-js/pull/82))
- **`data-bind` text updates are about twice as fast:** the element's text node is updated in place instead of replaced, so other `MutationObserver`s on the page no longer see every update. ([#79](https://github.com/sathvikc/lume-js/pull/79))

### Fixed

- **`repeat()` template rows show item values even when a `bindDom()` on an outer root runs after `repeat()`:** the list container now gets `data-bind-scope`. ([#79](https://github.com/sathvikc/lume-js/pull/79))
- **`computed()` and `watch()` from `addons.min.mjs` now track stores made with `index.min.mjs`:** the CDN addons file loads its core from the core file instead of carrying a copy. ([#78](https://github.com/sathvikc/lume-js/pull/78))

### Security

- **`stringAttr()` refuses event-handler and `srcdoc` names:** `stringAttr('onclick')` now throws, because a store value there would run as code. Use `on()` for events. ([#82](https://github.com/sathvikc/lume-js/pull/82))
  - Migration: replace `stringAttr('onclick')` with `on('click')` and keep a function in the store instead of a code string.
- **Typing can't overwrite a store's `$` methods:** an input bound to `$subscribe` or another `$` key no longer replaces it and breaks the store. ([#82](https://github.com/sathvikc/lume-js/pull/82))

### Documentation

- **Docs site pages open without a full reload,** and Back, Forward and scroll position still work. ([#76](https://github.com/sathvikc/lume-js/pull/76))
- **Changelog has a release index** and is split in two: 2.x releases on `changelog/`, older ones on `changelog/older/`. ([#76](https://github.com/sathvikc/lume-js/pull/76))
- **Wider home page and icon copy buttons:** the home page matches the header width on desktop, and code blocks show their copy button on hover or keyboard focus. ([#76](https://github.com/sathvikc/lume-js/pull/76))
- **Docs site loads a minified copy of the library:** the copy in `vendor/` goes through the same minify step as the site's own scripts, without source maps. ([#80](https://github.com/sathvikc/lume-js/pull/80))
- **Example pages pass Lighthouse's accessibility checks:** stronger colour contrast, labelled fields, a main landmark and ordered headings on every demo. ([#80](https://github.com/sathvikc/lume-js/pull/80))

## [2.5.0] - 2026-12-17

### Added

- **`repeat()` `select` option:** `select: { key: 'selected', className: 'active' }` moves a class to the row whose key matches, in constant time however long the list is. ([#70](https://github.com/sathvikc/lume-js/pull/70))
- **`data-bind-scope`:** an outer `bindDom()` skips everything inside an element with this attribute, so a widget bound to its own store no longer writes into the page store too. ([#70](https://github.com/sathvikc/lume-js/pull/70))

### Changed

- **`watch()` callbacks receive the previous value** as a second argument: `undefined` on the immediate call, then the last value delivered. ([#70](https://github.com/sathvikc/lume-js/pull/70))
  - Migration: if you pass a function that already takes an optional second parameter, wrap it: `watch(store, 'n', (v) => format(v))`.
- **Nested path bindings follow object replacement:** replacing `store.user`, or setting it after it started as `null`, re-links `data-bind="user.name"` and every dotted handler path. A `null` parent renders empty and waits. ([#70](https://github.com/sathvikc/lume-js/pull/70))
  - Migration: placeholder text under a binding whose parent starts as `null` is now cleared when `bindDom()` runs; render the placeholder from state if you need it.

### Fixed

- **`computed()` no longer goes stale** when another effect rewrites one of its dependencies in the same tick. ([#70](https://github.com/sathvikc/lume-js/pull/70))

### Security

- **`stringAttr('data')` filters dangerous URL schemes,** like `href` and `src` already did: `javascript:`, `vbscript:` and `data:text/html` values remove the attribute. ([#70](https://github.com/sathvikc/lume-js/pull/70))

### Documentation

- **Security model guide:** what Lume guarantees, what it doesn't, and how to keep user data out of markup in your own `render` and `update` code. ([#70](https://github.com/sathvikc/lume-js/pull/70))
- **`repeat()` `create` pitfall documented:** a listener added in `create` sees the row's first item, not later replacements for the same key; the docs show the safe pattern. ([#70](https://github.com/sathvikc/lume-js/pull/70))
- **Documentation rewritten and checked against the code,** fixing several wrong claims; the tutorials no longer mix `*.min.mjs` bundles, which each carry their own copy of the core. ([#74](https://github.com/sathvikc/lume-js/pull/74))
- **New [docs site](https://sathvikc.github.io/lume-js/)** with docs for every release, search, and redirects from the old site's addresses. ([#74](https://github.com/sathvikc/lume-js/pull/74))

## [2.4.0] - 2026-07-20

### Changed

- **Writes to a store nothing observes are much cheaper,** close to plain-object writes; observed stores behave as before. ([#68](https://github.com/sathvikc/lume-js/pull/68))
- **A subscriber added between a write and its flush gets that write once,** from its immediate call, instead of twice. ([#68](https://github.com/sathvikc/lume-js/pull/68))
- **`effect()` re-runs reuse their subscriptions** when they read the same keys, about 7.5x faster for effects with many dependencies; `computed()` gains the same. ([#65](https://github.com/sathvikc/lume-js/pull/65))
- **`repeat()` reorders move only the rows that are out of place,** so iframes, videos and running transitions in other rows no longer reset. ([#66](https://github.com/sathvikc/lume-js/pull/66))

### Fixed

- **An `effect()` run that throws no longer leaks listeners.** ([#65](https://github.com/sathvikc/lume-js/pull/65))

## [2.3.1] - 2026-07-09

### Added

- **Docs for AI coding agents ship in the package:** `AGENT_GUIDE.md` plus generated `llms.txt` and `llms-full.txt`; point your agent at `node_modules/lume-js/AGENT_GUIDE.md`. ([#61](https://github.com/sathvikc/lume-js/pull/61))

### Fixed

- **Type declarations match the shipped APIs:** `RepeatOptions.remove`, the cleanup returned by `create`, `hydrateState`'s `validate` and `withPlugins`' `$dispose()`. ([#61](https://github.com/sathvikc/lume-js/pull/61))
- **`lume-js/state` types no longer need the DOM lib,** so Node and worker projects type-check against it. ([#61](https://github.com/sathvikc/lume-js/pull/61))
- **`persist()` no longer crashes where touching `localStorage` throws,** like cookie-blocked iframes; it warns that no storage is available. ([#60](https://github.com/sathvikc/lume-js/pull/60))
- **`persist()` honours `keys: []`** instead of saving the whole store, and warns when two instances share one storage entry. ([#61](https://github.com/sathvikc/lume-js/pull/61))
- **`repeat({ template })` keeps the source `<template>`** instead of removing it as a stale row. ([#61](https://github.com/sathvikc/lume-js/pull/61))
- **`repeat()` cleanup works on Chrome 80 and Safari 13.1;** it called `replaceChildren`, which those browsers lack. ([#61](https://github.com/sathvikc/lume-js/pull/61))
- **A subscriber's write-back to a key already notified in the same flush is delivered** instead of lost. ([#61](https://github.com/sathvikc/lume-js/pull/61))

### Security

- **`stringAttr()` scheme guard reads URLs the way browsers do,** so obfuscated values like `"java\nscript:"` are blocked and relative URLs like `javascript-tutorial.html` are allowed. ([#61](https://github.com/sathvikc/lume-js/pull/61))

### Documentation

- **Install docs no longer install the 2.0 alpha:** they used the `next` tag, which still pointed at `2.0.0-alpha.2`. ([#61](https://github.com/sathvikc/lume-js/pull/61))
- **Browser support corrected** to Chrome 80+, Firefox 74+, Safari 13.1+ and Edge 80+; the old table claimed much older browsers. ([#61](https://github.com/sathvikc/lume-js/pull/61))
- **`withPlugins()` docs say plugins are frozen,** and the History/Undo example no longer breaks on it. ([#61](https://github.com/sathvikc/lume-js/pull/61))
- **`AGENT_GUIDE.md` debug example uses the real API:** `withPlugins(store, [createDebugPlugin(opts)])` and `debug.enable()`. ([#61](https://github.com/sathvikc/lume-js/pull/61))

## [2.3.0] - 2026-07-08

### Added

- **`lume-js/state`:** the DOM-free kernel (`state`, `batch`, `withReadObserver`) for Node, Deno, Bun and workers, at 1.45 KB gzipped. ([#54](https://github.com/sathvikc/lume-js/pull/54))
- **`persist(store, key, opts)`:** keeps chosen keys in `localStorage` or `sessionStorage`, and does nothing where storage isn't available. ([#52](https://github.com/sathvikc/lume-js/pull/52))
- **`on(...types)` handler:** `data-onclick="addTodo"` attaches the function at that store key as a listener. ([#51](https://github.com/sathvikc/lume-js/pull/51))
- **`repeat({ template })`:** render list rows from a `<template>` whose `data-bind` paths bind to each item. ([#50](https://github.com/sathvikc/lume-js/pull/50))
- **`batch(fn)`:** group writes across stores so effects that read several of them run once. ([#49](https://github.com/sathvikc/lume-js/pull/49))

### Fixed

- **`isReactive()` recognises stores by a shared brand symbol** instead of only by their shape. ([#48](https://github.com/sathvikc/lume-js/pull/48))
- **The 1000-listener cap applies to effects too,** and hitting it logs an error. ([#47](https://github.com/sathvikc/lume-js/pull/47))
- **An `effect()` with explicit deps runs once per tick,** not once per changed key. ([#46](https://github.com/sathvikc/lume-js/pull/46))
- **`effect()` tracks the same key name on two stores;** changes to the second store used to be missed. ([#45](https://github.com/sathvikc/lume-js/pull/45))

## [2.2.1] - 2026-05-12

### Security

- **`state()` blocks writes to `__proto__`, `constructor` and `prototype`** with a warning. ([#44](https://github.com/sathvikc/lume-js/pull/44))
- **`state()` caps each key at 1000 subscribers** with a warning past the cap. ([#44](https://github.com/sathvikc/lume-js/pull/44))
- **`stringAttr()` removes `javascript:`, `vbscript:` and `data:text/html` values** from URL attributes like `href` and `src`. ([#44](https://github.com/sathvikc/lume-js/pull/44))
- **`hydrateState()` only reads a `<script type="application/json">` element** and takes an optional `validate` callback. ([#44](https://github.com/sathvikc/lume-js/pull/44))
- **`withPlugins()` freezes plugin objects** after `onInit` runs. ([#44](https://github.com/sathvikc/lume-js/pull/44))

### Documentation

- **Security notes** on `withReadObserver`, `computed`, `bindDom` and `hydrateState` describe what each trusts. ([#44](https://github.com/sathvikc/lume-js/pull/44))

## [2.2.0] - 2026-05-09

### Added

- **`className` handler:** `data-classname="key"` sets the element's whole class string. ([#38](https://github.com/sathvikc/lume-js/pull/38))
- **`watch(store, key, fn, { immediate: false })`** skips the first call and fires only on changes. ([#38](https://github.com/sathvikc/lume-js/pull/38))

### Documentation

- **Guide to choosing `effect`, `computed` or `watch`,** and the handlers guide now covers `boolAttr`, `ariaAttr`, `className` and `htmlAttrs()`. ([#38](https://github.com/sathvikc/lume-js/pull/38))

## [2.1.0] - 2026-05-09

### Added

- **`repeat()` `create` can return a cleanup function,** called when the row is removed; `remove` still runs after it. ([#32](https://github.com/sathvikc/lume-js/pull/32))

### Fixed

- **A throwing `repeat()` cleanup no longer stops the other cleanups;** the error is logged. ([#32](https://github.com/sathvikc/lume-js/pull/32))

### Documentation

- **`bindDom()` docs explain when to call its cleanup** and how to pair it with `repeat()`. ([#33](https://github.com/sathvikc/lume-js/pull/33))
- **Docs site loads faster** and has better contrast. ([#33](https://github.com/sathvikc/lume-js/pull/33)) ([#34](https://github.com/sathvikc/lume-js/pull/34))

## [2.0.1] - 2026-05-06

### Changed

- **Fewer allocations** on property reads inside effects and on `repeat()` updates. ([#31](https://github.com/sathvikc/lume-js/pull/31))

### Fixed

- **Docs site accessibility:** heading order in the page outline and footer label contrast. ([#31](https://github.com/sathvikc/lume-js/pull/31))

## [2.0.0] - 2026-05-05

### Changed

- **Stable 2.0:** the signatures of `state()`, `effect()` and `bindDom()` are frozen. No changes from 2.0.0-beta.3. ([#30](https://github.com/sathvikc/lume-js/pull/30))

## [2.0.0-beta.3] - 2026-05-05

### Added

- **`createCleanupGroup()`** collects cleanup functions and runs them all at once. ([#28](https://github.com/sathvikc/lume-js/pull/28))
- **`hydrateState()`** reads initial state from a `<script type="application/json">` in server-rendered HTML. ([#28](https://github.com/sathvikc/lume-js/pull/28))
- **Minified CDN bundles:** `dist/index.min.mjs`, `dist/addons.min.mjs` and `dist/handlers.min.mjs`. ([#24](https://github.com/sathvikc/lume-js/pull/24))

### Changed

- **`repeat()` is no longer experimental.** ([#29](https://github.com/sathvikc/lume-js/pull/29))

### Documentation

- **New guides** on cleanup and disposal, and on server-side rendering with hydration. ([#28](https://github.com/sathvikc/lume-js/pull/28))

## [2.0.0-beta.2] - 2026-05-03

### Changed

- **Plugins moved out of core** into `withPlugins()` from `lume-js/addons`. ([#21](https://github.com/sathvikc/lume-js/pull/21))
  - Migration: replace `state(obj, { plugins: [p] })` with `withPlugins(state(obj), [p])`.
- **`isReactive()` moved to `lume-js/addons`.** ([#21](https://github.com/sathvikc/lume-js/pull/21))
  - Migration: import it from `lume-js/addons`.
- **Effect tracking can no longer be spoofed** through a global; it is only active while an effect runs. ([#21](https://github.com/sathvikc/lume-js/pull/21)) ([#22](https://github.com/sathvikc/lume-js/pull/22))
- **Fewer microtasks and allocations per flush,** including one flush instead of two with `withPlugins()`. ([#21](https://github.com/sathvikc/lume-js/pull/21))

### Fixed

- **An error in one subscriber, effect or hook no longer stops the flush** or stalls later updates. ([#23](https://github.com/sathvikc/lume-js/pull/23))
- **No `ReferenceError` where `console` is missing,** like some service workers and embedded engines. ([#23](https://github.com/sathvikc/lume-js/pull/23))
- **`state()` throws early on frozen or sealed objects** instead of failing later. ([#23](https://github.com/sathvikc/lume-js/pull/23))
- **`bindDom()` no longer hides unexpected errors** while resolving a path. ([#23](https://github.com/sathvikc/lume-js/pull/23))
- **`repeat()` skips duplicate keys** instead of corrupting the list, and accepts RxJS-style subscriptions. ([#21](https://github.com/sathvikc/lume-js/pull/21))
- **`computed.dispose()` cancels pending recomputes.** ([#23](https://github.com/sathvikc/lume-js/pull/23))
- **A `$beforeFlush` hook registered twice runs once per flush.** ([#23](https://github.com/sathvikc/lume-js/pull/23))
- **`withPlugins()` doesn't notify when `onSet` blocks a write.** ([#21](https://github.com/sathvikc/lume-js/pull/21))
- **Type declarations:** `state()` no longer lists a nonexistent `options` parameter, `ReactiveState` has `$subscribe`, and `TypedPlugin` is exported from `lume-js/addons`. ([#21](https://github.com/sathvikc/lume-js/pull/21))

## [2.0.0-beta.1] - 2026-02-28

### Added

- **Handlers for `bindDom()`:** pass `{ attr, apply(el, val) }` objects in `options.handlers` to bind any `data-*` attribute; a handler with a built-in's `attr` replaces it. ([#11](https://github.com/sathvikc/lume-js/pull/11))
- **`lume-js/handlers`:** `show`, `boolAttr`, `ariaAttr`, `classToggle` and `stringAttr`, plus the `formHandlers` and `a11yHandlers` presets, at 0.33 KB gzipped. ([#11](https://github.com/sathvikc/lume-js/pull/11))

### Documentation

- **Handler API reference** and README section. ([#11](https://github.com/sathvikc/lume-js/pull/11))

## [2.0.0-alpha.2] - 2026-01-14

### Added

- **`effect(fn, deps)`:** pass `[store, key]` tuples to choose dependencies yourself instead of auto-tracking. ([#6](https://github.com/sathvikc/lume-js/pull/6))
- **`repeat()` `create` and `update` options:** `create` builds a row once, `update` runs on each render with `{ isFirstRender }`; `render` alone still works. ([#4](https://github.com/sathvikc/lume-js/pull/4))
- **Debug addon:** `createDebugPlugin()` logs reads, writes and notifications per store; `debug.enable()`, `debug.filter()` and `debug.stats()` control it globally. ([#5](https://github.com/sathvikc/lume-js/pull/5))

### Changed

- **`bindDom()` uses one delegated `input` listener** per root instead of one per input. ([#3](https://github.com/sathvikc/lume-js/pull/3))

## [2.0.0-alpha.1] - 2025-12-19

### Added

- **Plugin system:** `state(obj, { plugins })` with `onInit`, `onGet`, `onSet`, `onSubscribe` and `onNotify` hooks. Alpha, not for production; 1.x code works unchanged. ([#2](https://github.com/sathvikc/lume-js/pull/2))

## [1.0.0] - 2025-11-29

### Changed

- **First stable release:** core (`state`, `bindDom`, `effect`) and the `computed`, `watch` and `isReactive` addons are stable; `repeat` stays experimental.

### Documentation

- **[Docs site](https://sathvikc.github.io/lume-js/) and interactive examples.**

## [0.5.0] - 2025-11-28

### Added

- **`repeat()` addon (experimental):** keyed list rendering that reuses elements and keeps focus and scroll position. Update arrays immutably (`store.items = [...items, item]`), not with `push()`.

### Fixed

- **`repeat()` accepts any store with a `.subscribe()` method,** so it works with `computed()` values.

### Documentation

- **Design decisions document** and warnings about immutable array updates.

## [0.4.1] - 2025-11-20

### Added

- **`isReactive(obj)`** checks whether an object is a Lume store.
- **`bindDom()` waits for `DOMContentLoaded`** by itself; pass `{ immediate: true }` to bind at once.
- **`exports` map and `sideEffects: false`** in `package.json` for better tree-shaking, plus separate addon type definitions.

### Fixed

- **Effects no longer track `$`-prefixed methods** like `$subscribe`.

## [0.4.0] - 2025-11-18

### Added

- **`effect()`** re-runs automatically when the state it reads changes, and returns a cleanup function.
- **TypeScript definitions** for every API.

### Changed

- **`computed()` tracks its dependencies automatically** and exposes `.value`, `.subscribe()` and `.dispose()`.
  - Migration: remove all `.recompute()` calls; the method is gone.
- **State updates are batched per store in a microtask,** so several writes cause one DOM update. `$subscribe()` still calls immediately with the current value.

### Fixed

- **Errors in effects and computed values are logged** with a `[Lume.js]` prefix.

### Documentation

- **Examples:** a todo app, tic-tac-toe with time travel, and a multi-step form with validation.

## [0.3.0] - 2025-11-10

### Added

- **`computed()` addon** for derived values, recomputed manually.
- **`watch()` addon,** a shortcut for `$subscribe`.

### Changed

- **Clearer error messages** and better handling of nested state.

## [0.2.0] - 2025-11-05

### Added

- **`state()`** makes a Proxy-based reactive store, with `$subscribe()` for manual subscriptions.
- **`bindDom()`** binds elements by `data-bind`, two-way for form inputs.
- **Nested state** by wrapping inner objects in `state()`, and TypeScript definitions.

## [0.1.0] - 2025-11-01

### Added

- **Proof of concept:** Proxy reactivity and simple DOM binding.

## Links

- **Repository:** [github.com/sathvikc/lume-js](https://github.com/sathvikc/lume-js)
- **npm package:** [lume-js on npm](https://www.npmjs.com/package/lume-js)
- **Bug reports:** [GitHub issues](https://github.com/sathvikc/lume-js/issues)
