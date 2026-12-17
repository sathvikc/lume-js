# Changelog

## [Unreleased]

### Documentation

- **Docs site moves between pages without reloading:** links inside the site now fetch only the next page's HTML and swap it in place, with Back/Forward and scroll position kept; pages are fetched ahead when a link is hovered or focused, and the first visit preloads every script module at once instead of discovering them five levels deep. The home page is as wide as the header on desktop. The changelog has a release index (current release highlighted while you scroll) and is split in two: 2.x releases on `changelog/`, the 2.0 pre-releases and 1.x on `changelog/older/`.

## [2.5.0] - 2026-12-17

### Added

- **Security model guide** (`docs/guides/security.md`): what Lume guarantees (attributes are state paths, never expressions; text set as text; URL scheme filtering; prototype-key guard; subscriber and flush caps), what it does not, and how to keep user data out of markup in your own `render`/`update` code. The `repeat()` JSDoc example in `index.d.ts`, which interpolated item text into `innerHTML`, now sets it as text.
- **`repeat()` `select` option, O(1) row selection:** `select: { key: 'selected', className: 'active' }` marks the row whose key equals `store.selected` and, when it changes, moves the class with two `classList` writes (old row off, new row on) through the existing key-to-element map, however long the list is. Previously this took an O(n) pass over every row. Rows created later with the selected key get the class, and a `render` that rewrites `className` does not drop it. For lists that come from `computed()`, pass `select.store`.
- **`data-bind-scope` boundary for nested `bindDom()` roots:** an outer `bindDom()` now skips everything inside an element marked `data-bind-scope`, so a widget bound to its own store no longer gets bound to the page store too. Previously typing into such a widget's input wrote the key into both stores. The scope element's own attributes still bind to the outer store; it works in either call order and at any nesting depth.
- **`watch()` callbacks receive the previous value:** the callback is now called as `(newValue, previousValue)`, so transition logic (`idle → loading`) needs no hand-kept copy. `previousValue` is the last value delivered to that watcher: `undefined` on the immediate call, and with `{ immediate: false }` the subscribe-time value is the baseline for the first change. One-argument callbacks are unaffected, but a callback that already declares an optional second parameter (for example a function reference like `watch(store, 'n', format)` where `format(value, options)`) now receives the previous value there.

### Changed

- **Nested path bindings follow object replacement:** `data-bind="user.name"` (and every handler attribute with a dotted path) now subscribes along the whole path. Replacing `store.user = state({...})`, or assigning it after it started as `null`, re-links the binding: the element shows the new object's value, typing writes into the new object, and the old object no longer drives the element. Previously the path was resolved once at bind time, so all of these silently kept using the original object, and a path that started at `null` never activated. A `null` intermediate now renders empty and waits without a console warning. Plain objects and arrays in the middle of a path are still stepped through as before (`list.0.name` over an array of states keeps working); missing keys and a last key on a plain object still warn. Server-rendered placeholder text under such a binding (`<span data-bind="user.name">Loading…</span>` with `user: null`) is therefore cleared at bind time, matching how a flat `undefined` value already behaved; previously the dead binding left it in place.

### Documentation

- **`repeat()` `create` stale-item pitfall:** a listener added in `create` sees the row's first item, not later replacements for the same key. The `repeat` API page, lists guide and agent guide now say so and show the safe pattern (look up the current item by key when the event fires).
- **Documentation rewritten and checked against the code:** every guide, API page and tutorial, and the README, were rewritten in plain language and checked against `src/` and the tests. Corrections include: `computed()` values update a microtask after a write; `bindDom()` doesn't bind the root element; the 1.x migration guide no longer lists `watch`/`computed`/`effect` as new in 2.x; and the tutorials no longer mix `*.min.mjs` bundles, each of which carries its own copy of the core (use the `*.mjs` files with an import map when importing from more than one entry point).
- **New docs site** at https://sathvikc.github.io/lume-js/: static pages built from `docs/`, with docs for every release in a version picker, search, and redirects from the old site's addresses.

### Fixed

- **`computed()` no longer goes stale when another effect rewrites a dependency in the same flush:** with `computed(() => s.a * 2)` and a clamp effect (`if (s.a > 10) s.a = 10`), writing `s.a = 50` left the computed at 100 instead of 20 until an unrelated later change. The re-entry guard that caused it is gone, so a computed now behaves like `effect()` when it writes its own dependencies: a converging write settles after one extra run, and a never-converging one is stopped by the flush cap with a logged error instead of being silently cut off after one run.

### Security

- **`stringAttr('data')` now filters dangerous URL schemes:** `data` (the `<object data>` URL) joins `href`, `src`, `action`, `srcset`, `poster`, and `formaction` in the scheme guard, so `javascript:`, `vbscript:`, and `data:text/html` values remove the attribute instead of setting it. Defense in depth; `data` is not in the `htmlAttrs()` preset.

### Tests

- **510 tests passing** (from 475 in v2.4.0) | 35 new tests | 100% coverage maintained
- **Browser smoke tests in CI:** a Playwright suite runs the example pages in headless Chromium on every push: template rendering, two-way inputs, `repeat()` row moves and `select`, `stringAttr` scheme filtering, a persisted todo list across reload, and no console errors on any example page.

## [2.4.0] - 2026-07-20

### Changed

- **Writes to an unobserved store now skip the flush pipeline entirely:** when a store has no subscribers on any key and no `$beforeFlush` hooks, the `set` trap stores the value and returns — no pending-notification bookkeeping, no batch enqueue, no microtask flush. High-churn stores read back by polling (e.g. a render loop) get reactive writes within ~1–2x of plain-object writes: in a 3,000-cell stress grid under a 20x CPU throttle, the worst write-pass frame dropped from 156ms to 16ms (~10x) and the kernel's share of active CPU fell from ~9% to ~1.5%. Observed stores are unchanged, and a later `$subscribe` still sees the current value immediately. One subtle sharpening: a subscriber registered between a write and its microtask no longer receives a duplicate delivery of that write on the flush — the immediate `$subscribe` call already handed it the current value. Kernel cost: +0.03 KB gz (1.46 → 1.49, budget 1.75).

- **`effect()` re-runs no longer rebuild their subscriptions:** auto-tracked dependencies now persist across runs in a per-effect registry; a re-run whose reads match the previous run makes zero subscribe/unsubscribe calls and zero allocations (each dependency is stamped with the run generation), and dependencies the effect stopped reading are swept afterwards. An effect reading 3,000 stores re-ran 7.5x faster in the browser (23.8ms → 3.2ms per run under a matched CPU throttle); `computed()` inherits the gain since it is built on `effect()`. Tracking semantics are unchanged (conditional dependencies still attach and drop exactly as before), and a run that throws now keeps its subscriptions cleanly instead of leaking listeners the old restore path could never unsubscribe.
- **`repeat()` reorders now move only the nodes that are out of place:** reconciliation removes departed rows first, then keeps the longest stable chain of survivors (longest increasing subsequence over previous positions) and re-inserts only the rest, so a k-item change costs O(k) DOM moves instead of cascading into every node after the first mismatch. A far 2-item swap in 100 rows is 2 `insertBefore` calls (previously ~90), removals move zero surviving rows, and the animated-grid example's storm (167 swaps across 2,000 tiles) dropped from ~2,000 to ~310 moves per tick: measured under a 20x CPU throttle, worst frame gap 674ms → 465ms and main-thread blocking over a 12s storm 9.0s → 3.5s. Full permutations are unchanged (nearly everything must move regardless; the O(n log n) pass added no measurable cost). Same final order, same lifecycle callbacks, same focus/scroll preservation; rows hosting iframes, videos, or running transitions no longer reset when other rows move past them.

## [2.3.1] - 2026-07-09

### Added

- **Agent-ready documentation shipped in the package:** `AGENT_GUIDE.md` (distilled rules, pitfalls, and patterns for AI coding agents using Lume), plus generated `llms.txt` / `llms-full.txt` ([llmstxt.org](https://llmstxt.org)) bundling every guide, tutorial, and API page. Regenerated via `npm run llms` from the docs tree; a CI job (`agent-docs`) fails when they drift, so the bundled docs always match the installed version. Consumers point their agent config at `node_modules/lume-js/AGENT_GUIDE.md`.

### Security

- **`stringAttr()` — scheme guard now matches how browsers parse URLs:** the v2.2.1 dangerous-scheme check tested the raw string, so values the URL parser still executes slipped through (`"\tjavascript:alert(1)"`, `"java\nscript:alert(1)"` — parsers strip C0 controls, space, and tab/newline before reading the scheme). It also matched the bare word `javascript` without a colon, blocking legitimate relative URLs like `javascript-tutorial.html`. The value is now normalized the way the URL parser does before matching, and the colon is required. Applies to the URI attributes only (`href`, `src`, `action`, `srcset`, `poster`, `formaction`).

### Fixed

- **Type declarations caught up with shipped APIs** (audit findings): `RepeatOptions` was missing `remove` and the documented cleanup-function return of `create` (TS users got excess-property errors for valid options); `hydrateState` was missing its optional `validate` parameter (shipped in 2.2.1); `withPlugins` now declares the `$dispose()` method its returned proxy actually exposes.

- **`lume-js/state` types are now genuinely DOM-free:** the universal entry's `.d.ts` re-exported from `index.d.ts`, whose `bindDom`/`Handler` declarations reference `HTMLElement` — Node/worker consumers with `lib: ["ES2020"]` and `skipLibCheck: false` got type errors from the very entry built for them (review finding). The dependency is now inverted: `state.d.ts` is the self-contained kernel source of truth (verified to type-check with no DOM lib) and `index.d.ts` re-exports it, adding the DOM-flavored API on top — mirroring the runtime module graph.

- **`persist()` — default storage survives blocked environments:** the default storage resolved via `globalThis.localStorage`, which (a) made `globalThis` the newest API the source requires and (b) crashed at `persist()` setup in cookie-blocked iframes and privacy modes, where merely touching `localStorage` throws a `SecurityError`. The default now resolves through a typeof-checked, try/catch-guarded helper and degrades to the documented "no storage available" warning path instead of throwing.

- **`persist()` — explicit `keys: []` respected; duplicate-entry warning:** an explicit empty allowlist fell back to persisting the entire store (review finding) — an explicit array is now honored as-is, including empty. And because two `persist()` instances on one storage entry silently overwrite each other's data, the second registration now logs a warning (per storage object; ownership released on dispose).

- **`repeat({ template })` — the source `<template>` is preserved:** the first reconciliation treated an in-container `<template>` as a stale row and removed it — silently deleting the user's markup and making any later re-bind with `template: true` throw "template not found". Reconciliation and cleanup now skip the container child that is (or contains) the source template, covering both direct children and templates nested in wrapper elements.

- **`repeat()` — cleanup no longer uses `replaceChildren`:** the call is Chrome 86+/Safari 14+, above the documented Chrome 80/Safari 13.1 floor — cleanup would throw a TypeError on claimed-supported browsers (pre-existing on main; surfaced by review against the corrected support table). Manual child removal also stops cleanup from re-parenting a source `<template>` the user moved elsewhere (or resurrecting a deleted one).

- **`state()` — subscriber write-backs to already-notified keys were lost:** the flush iterated the live pending-notification Map and cleared it after delivery, so a subscriber writing back to a key delivered earlier in the same pass updated an in-flight entry that was then destroyed — the new value was never delivered (e.g. self-clamping subscribers diverged from their store). The same mechanism let a `batch()` opened inside a subscriber re-deliver in-flight notifications. Notifications are now drained before delivery on both flush paths; write-backs queue for the next iteration/wave. Found by adversarial review with executable probes.

### Documentation

- **Installation paths no longer point at the 2.0 alpha:** the installation guide's CDN examples, import map, and npm commands — and the docs-site homepage's copy-to-clipboard button — all used `lume-js@next`, an npm dist-tag that still resolves to `2.0.0-alpha.2`. Everyone following the install docs got a year-old pre-release. All now install the latest stable (with `@2.3.0` shown for version pinning).
- **`withPlugins` docs describe the freeze:** plugin objects are frozen at registration (a 2.2.1 hardening) — now documented on the API page, and the History/Undo example no longer stores its stack on the (frozen) plugin object, which silently broke it.
- **`AGENT_GUIDE.md` debug example used a nonexistent API** (`debug(store, opts)`) — corrected to `withPlugins(store, [createDebugPlugin(opts)])` + `debug.enable()`.
- **Navigation and reference repairs:** duplicate/contradictory nav footer in the arrays tutorial removed; dead `docs/prompts/` link removed; `llms.txt` generator manifest fixed (pointed at two nonexistent API-page paths, omitted all eight handler pages and the installation guide — `npm run validate` failed on it); stale `installation.md` package-exports table completed (`lume-js/state`, `persist`, `on`, …); VISION.md's "Current State"/"Current Versions" sections brought to v2.3 reality.
- **Browser support table corrected:** the README and installation guide claimed Chrome 49+/Firefox 18+/Safari 10+, but the source has shipped un-transpiled ES2020 (`?.`, `??`) since before v2.2.1 — the real floor is **Chrome 80+, Firefox 74+, Safari 13.1+, Edge 80+**. Found in review; the enforced floor is now written into AGENTS.md so it can't drift again.
- **`examples/batch/` is now a live, measured benchmark:** 500 stores, per-run operation counters (writes, effect reads, effect executions), main-thread work time reported separately from wall clock, and a computed improvement factor — instead of the previous 3-store teaching demo.

### Tests

- **439 tests passing** (from 425 in v2.3.0) | 14 new tests | 100% coverage maintained
  - Notification drain — 4 regression tests from the review's reproduction sketches, covering write-backs to already-delivered keys and `batch()` re-entrancy on both flush paths (`core/state.test.js`, `core/batch.test.js`)
  - `repeat()` — source-template preservation ×3 and template-relocation cleanup ×1 (`addons/repeat.test.js`)
  - `persist()` — absent/blocked storage ×2, `keys: []` + duplicate-entry ownership ×2 (`addons/persist.test.js`)
  - `stringAttr()` — scheme guard bypass attempts (tab/newline/leading-space obfuscation) ×1 and legitimate `javascript-*.html` URLs allowed ×1 (`handlers/index.test.js`)

---

## [2.3.0] - 2026-07-08

### Added

- **`lume-js/state` entry — the universal, DOM-free kernel (1.45 KB gz):** `state` + `batch` + `withReadObserver` for Node, Deno, Bun, workers, and CLI tools, published as `dist/state.mjs` (npm) and `dist/state.min.mjs` (self-contained CDN build) with its own CI size budget (≤ 1.75 KB). The full `lume-js` entry is unchanged — this is purely additive.
- **`persist(store, key, opts)` (addons):** localStorage/sessionStorage sync from the VISION roadmap — hydrates watched keys through the proxy on call, then saves on change with one coalesced write per microtask, skipping unchanged snapshots. Allowlist hydration (stale storage can't inject keys), contained failures (quota/corrupt JSON/circular state warn, never throw), SSR-safe no-op without storage. ~0.5 KB, opt-in. See [docs/api/addons/persist.md](docs/api/addons/persist.md).
- **`on(...types)` (handlers):** declarative event wiring — `data-onclick="addTodo"` attaches the function held at that store key as a DOM listener, with reactive re-wiring on key reassignment and detach on `null`. Same trust model as `data-bind` (references existing state functions only; no expressions, no eval). ~0.2 KB, opt-in import. See [docs/api/handlers/on.md](docs/api/handlers/on.md).
- **`repeat({ template })` (addons):** declarative list rendering from a standard `<template>` element — `template: true | selector | element`. The template is cloned per item and its `data-bind` paths bind against each item (`"name"`, `"user.city"`, `"$item"`, `"$index"`) with the exact value semantics of core `data-bind`. Composes with `create`/`update`; `render` and `element` are ignored in template mode. Kills the imperative-DOM boilerplate that VISION.md calls the library's hardest problem. See `examples/template-list/`.
- **`batch(fn)` (core):** group state writes across stores and flush them together, synchronously, when the outermost batch returns. Effects that depend on several mutated stores run exactly once per batch (per-store microtask batching runs them once per store). Nested batches are absorbed; errors flush prior writes then propagate; async callbacks warn. No global scheduler, no import side effects. `import { batch } from 'lume-js'`. See [docs/api/core/batch.md](docs/api/core/batch.md), `examples/batch/`.

### Fixed

- **`state()` / `isReactive()` — reactive brand was dead code:** every store was stamped with a freshly created `Symbol('lume.reactive')` that nothing could ever look up. The brand is now a shared registry symbol (`Symbol.for('lume.reactive')`), stamped non-enumerably (spread copies are not branded), and `isReactive()` checks it first — via the `in` operator, so the check never registers an effect dependency. Duck-typing remains as a fallback for stores from older versions.
- **`state()` — subscriber cap consistency:** the per-key 1000-listener cap (added in 2.2.1) only applied to `$subscribe`; effect subscriptions bypassed it entirely. Both paths now share one capped registration helper, and hitting the cap logs a `console.error` (was a silent-ish warn) stating that the listener will not receive updates.
- **`effect()` — explicit-deps runs coalesced:** with `effect(fn, [[store, 'a', 'b']])`, changing N tracked keys in one tick re-ran the effect N times (auto-tracking mode already deduplicated). Explicit-deps notifications now coalesce into a single run per microtask, across keys and across stores, with a disposal guard for runs pending at cleanup time.
- **`effect()` — cross-store dependency tracking:** an effect reading the same property name on two different stores (e.g. `storeA.value` and `storeB.value`) only subscribed to the first store; mutations to the second store silently never re-ran the effect. Tracking is now keyed per store proxy (`WeakMap<proxy, Set<key>>`).

### Tests

- **425 tests passing** (from 355 in v2.2.1) | 70 new tests | 100% coverage maintained
  - Cross-store tracking, explicit-deps coalescing, subscriber-cap parity, brand/`isReactive` (`effect.test.js`, `state.test.js`, `addons/index.test.js`)
  - `batch()` suite — 16 tests (`core/batch.test.js`)
  - `lume-js/state` universal entry, run in plain Node — 5 tests (`state-entry.test.js`)
  - Template mode — 14 tests (`addons/repeat.test.js`)
  - `on()` handler — 6 tests (`handlers/index.test.js`)
  - `persist()` suite — 15 tests (`addons/persist.test.js`)

---

## [2.2.1] - 2026-05-12

### Security

- **`state()` — prototype pollution hardening:** Proxy `set` trap now blocks writes to `__proto__`, `constructor`, and `prototype` keys, with a console warning. This prevents attackers from modifying object prototypes through reactive state mutations.
- **`state()` — subscriber DoS protection:** Per-key subscriber lists are now capped at 1000 entries. Additional subscribers are silently dropped with a warning, preventing memory exhaustion from unbounded subscription accumulation.
- **`stringAttr()` — dangerous URI scheme sanitization:** URI-bearing attributes (`href`, `src`, `action`, `srcset`, `poster`, `formaction`) now strip values containing `javascript:`, `vbscript:`, or `data:text/html` schemes. This prevents `javascript:` URI injection via reactive attribute bindings.
- **`hydrateState()` — DOM clobbering mitigation:** Now validates that the selected element is a `<script type="application/json">` before parsing. Non-script elements or scripts with wrong types are rejected. Also accepts an optional `validate` callback for schema enforcement.
- **`withPlugins()` — plugin freeze defense-in-depth:** Plugin objects are `Object.freeze()`'d after `onInit` runs, preventing post-registration hook mutation.

### Documentation

- **Security notes added to all affected APIs:** `@security` JSDoc tags added to `withReadObserver`, `computed`, `bindDom`, and `hydrateState` documenting trust models and known limitations.

### Tests

- **355 tests passing** (from 348 in v2.2.0) | 7 new tests
  - Prototype-polluting key blocking (`state.test.js`)
  - Subscriber limit enforcement (`state.test.js`)
  - Dangerous URI scheme stripping (`handlers/index.test.js`)
  - DOM clobbering rejection + schema validation (`hydrateState.test.js`)

---

## [2.2.0] - 2026-05-09

### Added

- **`className` handler** (`lume-js/handlers`) — `data-classname="key"` sets `el.className = val`. Use when reactive state holds a computed class string. Import: `import { className } from 'lume-js/handlers'`.
- **`watch({ immediate: false })`** — pass `{ immediate: false }` as the fourth argument to skip the initial callback and only fire on future changes.
- **`choosing-reactive-primitives` guide** (`docs/guides/choosing-reactive-primitives.md`) — when to use `effect` vs `computed` vs `watch`.
- **Core benchmark suite** (`scripts/bench-core.js`) — microbenchmarks for state, effect, bindDom, and repeat.

### Fixed

- **`preview:site` styles** — added `--base /` to the `vite preview` command so asset paths match the build step's `--base /` override. Previously styles and scripts 404'd in local preview.
- **CI coverage reporter** — removed invalid `--reporter` CLI flags that crashed vitest at startup; reporters are now configured exclusively in `vitest.config.js`.
- **CI size-check JSON parse** — base-branch size comparison now handles the old check-size.js output format gracefully.

### Refactor

- **Handler source split** — `src/handlers/index.js` monolith split into one file per handler. Bundle output is unchanged.

### CI

- **Coverage gate** — `vitest --coverage` enforces 100% statements, branches, functions, and lines on every PR.
- **Bundle size gate** — budgets now enforced on self-contained CDN builds (`index.min.mjs` ≤ 3 KB, `addons.min.mjs` ≤ 6 KB, `handlers.min.mjs` ≤ 2 KB, `lume.global.js` ≤ 8 KB). Size diff posted as PR comment.
- **Cyclomatic complexity gate** — max CC ≤ 10 per function, MI ≥ 50 per file (acorn AST walk).
- **Cognitive complexity gate** — `sonarjs/cognitive-complexity` ≤ 15 per function via ESLint.
- **npm publish workflow** — publishing to npm now automated on GitHub Release creation (requires `NPM_TOKEN` secret).

### Documentation

- `README.md` — added `htmlAttrs()` to handler table, updated version to v2.2.0, corrected core size badge to 2.09 KB (now measured from `dist/index.min.mjs`).
- `docs/guides/handlers.md` — documented `boolAttr`, `ariaAttr`, `className`, and `htmlAttrs()`.
- `CONTRIBUTING.md` — updated project structure, corrected size budget, added CI gates table.
- **Dev process templates** — `.github/pull_request_template.md`, `COMMIT_CHECKLIST.md`, `RELEASE_CHECKLIST.md`, `RELEASE_TEMPLATE.md`.

### Tests

348 tests passing (from 339 in v2.1.0) | 9 new tests for `className` and `watch({ immediate: false })`

100% coverage: statements, branches, functions, lines across all 29 source files.

---

## [2.1.0] - 2026-05-09

### Added

- **`repeat()` — create-returned cleanup functions:** `create()` can now return a cleanup function that `repeat()` calls automatically when the element is removed (list update or full cleanup). Replaces the fragile `el._lumeCleanup` DOM-property pattern with an internal `Map<key, fn>` — no DOM pollution.

  ```js
  repeat('#list', store, 'items', {
    create(item, el) {
      const handler = () => doSomething(item);
      el.addEventListener('click', handler);
      return () => el.removeEventListener('click', handler); // auto-called on removal
    },
    update(item, el) { /* sync content */ },
  });
  ```

  The optional `remove` callback remains for secondary teardown, called after the create-returned cleanup.

- **`repeat()` — cleanup error isolation:** All cleanup function calls are wrapped in `try/catch` with `logError`, so a single buggy cleanup no longer aborts the remaining cleanup loop or leaves the internal `cleanupByKey` Map in an inconsistent state. Covers element-removal, reactive-store full cleanup, and non-reactive-store full cleanup paths.

### Tests

- **339 tests passing** (from 321) | 10 new tests added across `repeat.test.js`
  - Auto-cleanup on element removal
  - Full cleanup for reactive and non-reactive stores
  - `remove` callback ordering (fires after create-returned cleanup)
  - Error isolation: a throwing cleanup does not prevent subsequent cleanups
  - `hydrateState` — document-undefined branch coverage

### Documentation

- **`bindDom` cleanup guidance expanded:** API reference now documents retention semantics, when to call the returned cleanup, and how to pair `bindDom` with `repeat()` for component-style teardown.

### Site / gh-pages

- **CI fix:** `lumeGlobalShimPlugin` moved to `enforce: pre` to fix gh-pages build failure in Vite plugin pipeline.
- **Performance:** `highlight.js` bundled from npm instead of CDN; `lume.global.js` loaded as parallel global script to reduce render-blocking.
- **Accessibility:** Contrast and static asset fixes on the documentation site.

---

## [2.0.1] - 2026-05-06

### Fixed
- **`a11y` — TOC heading order:** Replaced `<h6>` in the "On this page" sidebar label with a `<div>`, eliminating a WCAG heading-order violation (h6 with no preceding h2–h5 in the docs page).
- **`a11y` — Footer label contrast:** Changed three footer section labels from `text-fg-subtle` to `text-fg-muted` on the gh-pages site. `--fg-subtle` (#6a685f on dark background) measured 3.86:1 — below the WCAG AA threshold of 4.5:1 for small text. `--fg-muted` (#a3a098) measures ~7.9:1.

### Performance
- **`state` — `registerEffect` closure hoisting:** The `registerEffect` function is now defined once per `state()` call (before the `Proxy` constructor) instead of once per property read inside the `get` trap. Eliminates one closure allocation per reactive property access when effects are active, reducing GC pressure in effect-heavy scenarios.
- **`repeat` — eliminated per-update `Set` allocations:** `updateList()` previously allocated two `Set` objects plus a spread on every render when scroll preservation was enabled (to detect reorder). Replaced with a direct `elementsByKey.has()` loop using the pre-existing `elementsByKey` Map. Also merged the now-redundant `nextKeys` Set into the already-present `seenKeys` Set, removing a second allocation per update.

### Tests
- **321 tests passing** (from 319) | `state.js` now at 100% statement and branch coverage
- Added two targeted tests covering previously uncovered paths in `state.js`: effect error isolation (lines 151–152) and the MAX_ITERATIONS flush guard (lines 160–164)

---

## [2.0.0] - 2026-05-05

### Overview

**Stable release of Lume.js v2.** The reactive core API is now frozen forever.

This release incorporates all beta hardening work: scope-based read tracking via `withReadObserver`, the extracted plugin system via `withPlugins()`, comprehensive TypeScript declarations, minified CDN bundles, and 319 tests at 100% coverage. No breaking changes from v2.0.0-beta.3.

### Highlights
- **Core API frozen:** `state()`, `effect()`, `bindDom()` — signatures are permanent
- **319 tests** | 100% stmts/branches/funcs/lines across all 16 source files
- **Core bundle:** 2.45KB gzipped / 3KB budget (81.5%)
- **Zero breaking changes** from v2.0.0-beta.3

---

## [2.0.0-beta.3] - 2026-05-05

### Added
- **`createCleanupGroup()` addon** — collects cleanup/unsubscribe functions and disposes them all at once. Useful for teardown on route changes or component unmount.
- **`hydrateState()` addon** — reads initial state from a `<script type="application/json">` element in server-rendered HTML. Zero-config SSR hydration helper.
- **Minified CDN bundles** — `dist/index.min.mjs`, `dist/addons.min.mjs`, `dist/handlers.min.mjs` generated via Terser for direct CDN usage.
- **New guides:** `docs/guides/cleanup-and-dispose.md` and `docs/guides/ssr-hydration.md`

### Fixed
- **`repeat()` @experimental marker removed** — API is now considered stable
- **Docs sync:** README badges, size claims, and test counts updated to actual measured values

### Tests
- **319 tests passing** (from 303) | 100% stmts/branches/funcs/lines across all 16 source files

---

## [2.0.0-beta.2] - 2026-05-03

### Architecture
- **Replaced `registerEffectSystem` with `withReadObserver` scope-based read tracking:** `state.js` no longer holds a permanent reference to `effect.js`. Read tracking is only active during the synchronous execution of an effect's body via `withReadObserver(onRead, fn)`. Multiple simultaneous observers (nested effects, devtools) are supported via a `Set` of active readers. `state.js` is pure when no reader is active.
- **Replaced `globalThis.__LUME_CURRENT_EFFECT__`** with module-scoped `currentEffect` + `getCurrentEffect()` export — eliminates third-party spoofing of dependency tracking

### Fixed
- **`withPlugins` onNotify flush blocked writes:** `onNotify` no longer fires when `onSet` returns `oldValue` to block an update
- **`repeat` duplicate keys DOM corruption:** Duplicate keys are now skipped instead of overwriting element references in the keyed Map
- **`state()` phantom options parameter:** Removed non-existent `options` from TypeScript declaration and JSDoc examples
- **Runtime reactive brand symbol:** `Symbol.for('lume.reactive')` is now actually stamped by `state.js` (was fictional in beta.1)
- **Frozen/sealed object rejection:** `state()` now throws early instead of silently crashing when stamping the reactive brand on frozen or sealed objects
- **Flush loop error isolation:** Individual subscriber calls, effect executions, and `beforeFlush` hooks are each wrapped in `try/catch`. Entire `queueMicrotask` body wrapped in `try/finally` to guarantee `flushScheduled` is always reset. Scheduler recovers after catastrophic errors instead of stalling permanently.
- **`bindDom` path resolution no longer swallows all errors:** `resolvePath()` returns `null` for expected failures (null intermediates, missing properties). Removed blanket `try/catch` from `resolveProp` so unexpected errors propagate with full stack traces.
- **`repeat()` normalize `subscribe()` return values:** Handles RxJS-style Subscription objects (with `.unsubscribe()` method) in addition to callable unsubscribe functions, preventing `TypeError` during cleanup
- **`computed.dispose()` cancels stale microtasks:** Added `disposed` flag to guard effect body and microtask callback, preventing `isInComputation` from being reset after disposal
- **`$beforeFlush` hook deduplication:** Registering the same function reference multiple times no longer causes duplicate execution per flush

### Performance
- **Eliminated double microtask flush in `withPlugins`:** Collapsed `onNotify` + subscriber flushes into single microtask via `$beforeFlush` hook
- **Eliminated per-flush array allocations in `state.flush`:** Replaced `[...listeners[key]]` spread and `[...pendingEffects]` with stable-index `while` loops and pre-sized arrays
- **Replaced `filter`-based unsubscribe with `indexOf+splice`:** O(n) without allocation, correctly removes only first matching instance

### Environment Hardening
- **Console-less environment safety:** Added `src/utils/log.js` with `logWarn()` and `logError()` helpers that check `typeof console` before emitting. All core and addon files now import these instead of raw `console.*` calls, preventing `ReferenceError` in service workers and embedded engines.

### Changed
- **Plugin system stripped from core:** `state(obj, { plugins })` → `withPlugins(state(obj), [plugins])` from `lume-js/addons`
- **`isReactive()` moved to `lume-js/addons`:** Duck-typing via `$subscribe` check; no longer in core export
- **`resolvePath()` inlined into `bindDom.js`:** Deleted `src/core/utils.js` and `tests/core/utils.test.js`

### Improved
- **Developer Experience:** Named constants `MAX_LOG_LEN` / `TRUNCATED_LEN` in debug addon; removed dead `json &&` guard
- **TypeScript:** `TypedPlugin` re-exported from `lume-js/addons`
- **Documentation:** Added JSDoc warnings for circular computed dependencies and `bindDom` path-healing limitations. Added architectural comment explaining module-level readers Set behavior. Replaced innerHTML example with safe DOM API (`document.createElement()` + `textContent`).
- **TypeScript:** `$subscribe` method added to `ReactiveState<T>` declaration
- **Tests:** 303 tests | 100% stmts/branches/funcs/lines across all 15 source files

---

## [2.0.0-beta.1] - 2026-02-28

### Added
- **Extensible Handler System for `bindDom`**
  - Handler contract: `{ attr: string, apply(el, val): void }` — plain objects, no framework API
  - Pass handlers to `bindDom()` via `options.handlers`
  - Built-in handlers (always active, backward compatible):
    - `data-hidden`, `data-disabled`, `data-checked`, `data-required` (boolean props)
    - `data-aria-expanded`, `data-aria-hidden` (ARIA attributes)
  - User handlers override built-ins with same `attr` (Map deduplication)
  - Arrays auto-flattened (supports `classToggle()` returning multiple handlers)
  - Compiled selectors built from handler list for O(n) DOM performance

- **New `lume-js/handlers` module** (0.33KB gzipped, tree-shakeable)
  - `show` — `data-show="key"` shows element when truthy (inverse of `data-hidden`)
  - `boolAttr(name)` — toggle any boolean attribute via `toggleAttribute()`
  - `ariaAttr(name)` — any ARIA attribute with auto `aria-` prefix handling
  - `classToggle(...names)` — CSS class toggling (`data-class-{name}="key"`)
  - `stringAttr(name)` — string attributes with null removal (href, src, title, etc.)
  - `formHandlers` preset — `[boolAttr('readonly')]`
  - `a11yHandlers` preset — `[ariaAttr('pressed'), ariaAttr('selected'), ariaAttr('disabled')]`
  - Full TypeScript definitions (`src/handlers/index.d.ts`)

- **Handler API documentation** at `docs/api/core/handlers.md`
- **`./handlers` export path** in package.json
- **Handler interface** added to core TypeScript definitions (`Handler`, `BindDomOptions.handlers`)

### Changed
- **`bindDom` internal architecture**: Refactored from hardcoded `BOOLEAN_ATTRS`/`ARIA_ATTRS` arrays to composable handler pattern. No API breaking changes — existing code works without modification.

### Improved
- Test coverage: 231 tests across 11 test files (from 201)
- 30 new handler tests covering show, classToggle, boolAttr, ariaAttr, stringAttr, custom handlers, composition, overrides, presets, and edge cases
- Core size: 2.39KB gzipped (+60 bytes from handler interface)
- Updated README with handler system documentation
- Updated bindDom API docs with full handler reference
- Updated design-decisions.md with handler architecture rationale

---

## [2.0.0-alpha.2] - 2026-01-14

### Added
- **Event Delegation in `bindDom`**
  - Single delegated `input` listener on root element instead of per-element listeners
  - Uses `Map` for element → binding lookup (O(1) performance)
  - Reduces memory usage for forms with many inputs (N listeners → 1 listener)
  - 5 new event delegation tests covering deep nesting, cleanup, and edge cases
  - Internal optimization with no API changes — fully backward compatible

- **Create/Update API for `repeat` addon**
  - New `create` option: called once when element is created (for DOM structure)
  - New `update` option: called on every render (for data binding), receives `{ isFirstRender }` context
  - Reference + index optimization: `update` skipped if item reference AND index unchanged
  - Clean internal storage via Map (no DOM element pollution)
  - Backward compatible: `render` alone still works as before

- **Debug Addon (`createDebugPlugin`, `debug`)**
  - Per-store debug plugin with colored console output (GET/SET/NOTIFY/SUBSCRIBE)
  - Global controls: `debug.enable()`, `debug.disable()`, `debug.filter(pattern)`
  - Statistics tracking: `debug.stats()` (silent), `debug.logStats()` (console table)
  - Stack traces for SET operations (`trace: true`)
  - Dynamic options via getters for runtime UI toggling
  - TypeScript definitions and comprehensive documentation

- **Explicit Effect Dependencies**
  - New `deps` argument in `effect(fn, deps)` for manual dependency control
  - Dual-mode support: Auto-tracking (default) vs Explicit tuples `[store, key]`
  - Prevents accidental infinite loops and enables safe side-effects (logging, analytics)
  - Full TypeScript support with `EffectDependency` type
  - "Explicit over Magic" philosophy alignment

### Improved
- Test coverage increased to 15 for effect tests (from 9) with explicit dependency mode checks
- Test coverage increased to 29 for bindDom tests (from 24)
- Test coverage increased to 56 for repeat tests (from 46)
- 24 tests added for debug addon (new)
- Better memory cleanup via `bindingMap.clear()` on cleanup

---

## [2.0.0-alpha.1] - 2025-12-19

### Added
- **Plugin System (v2.0 Phase 1)**
  - 5 lifecycle hooks: `onInit`, `onGet`, `onSet`, `onSubscribe`, `onNotify`
  - Opt-in plugin support via `withPlugins(state(obj), [plugins])` wrapper (addon)
  - Chain pattern for `onGet` and `onSet` hooks (each plugin receives output of previous)
  - Full TypeScript definitions for plugin interface
  - Comprehensive plugin documentation at `docs/api/core/plugins.md`
  - 4 working plugin examples: debug, validation, history, transform

### Improved
- Test coverage increased to 148 tests (from 114 in v1.0.0)
- 34 new tests for plugin system covering all hooks and edge cases
- 100% code coverage maintained
- Documentation updated with v2.0+ markers
- Bundle size budget temporarily increased to 2KB (will optimize in Phase 2)

### Technical Details
- Bundle size: 1.98 KB / 2.00 KB gzipped (99.0% of budget)
- Backward compatible: All v1.0 code works unchanged
- Plugin system adds ~200 bytes to core
- Effects track key access (plugin `onGet` transforms don't affect tracking)

### Notes
- This is an **alpha release** for early adopters and community feedback
- Not recommended for production use
- Plugin system is stable, but bundle size will be optimized in Phase 2
- Phase 2 will move `effect` and `bindDom` to addons, reducing core size to ~1.8KB

---

## [1.0.0] - 2025-11-29

### Major Release
- **Stable API:** All core and most addon APIs are now stable and production-ready.
- **Website Launch:** Official documentation and interactive examples now live at [https://sathvikc.github.io/lume-js/](https://sathvikc.github.io/lume-js/).
- **Comprehensive Docs:** Full API, guides, and tutorials included in the repo and website.
- **Test Coverage:** 114 passing tests, 100% coverage for all features and edge cases.
- **Performance:** <2KB gzipped, no virtual DOM, zero dependencies, standards-only reactivity.
- **Features:**
  - Core: `state`, `bindDom`, `effect`, two-way binding, nested state, subscriptions
  - Addons: `computed`, `watch`, `isReactive`
  - **`repeat` Addon:** *Experimental* — efficient keyed list rendering, but API may evolve in future versions (see notes below)
  - TypeScript definitions for all APIs
  - Tree-shaking and bundler optimization
- **Examples:** Todo app, Tic-Tac-Toe, repeat-test, and more

#### Note on `repeat` Addon
`repeat` remains experimental in v1.0.0. Its API may evolve in future releases as it is refined to best fit Lume.js philosophy.

----

All notable changes to Lume.js will be documented in this file.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.0.0/), and this project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

---

## [0.5.0] - 2025-11-28

### Added
- **`repeat` Addon (@experimental)**
  - Efficient list rendering with element reuse by key
  - Automatic subscription to array changes
  - Focus preservation strategy (customizable)
  - Scroll preservation strategy (customizable)
  - *Note: Requires immutable array updates (e.g. `store.items = [...items, new]`) instead of `push()`*

### Improved
- Documentation:
  - Added "Design Decisions" document explaining architectural choices
  - Clarified "Standards-Only" philosophy
  - Added explicit warnings about immutable array requirements
  - Updated test count to 114 tests (from 67)
- Examples:
  - Updated Todo app to use `repeat` for list rendering
  - Added Tic-Tac-Toe example demonstrating time travel and computed state
  - Added comprehensive `repeat-test` example with automated test suite for preservation features
- Testing:
  - Added test coverage for `repeat` with `computed` values
  - Added test coverage for non-reactive store error handling
  - 47 tests for `repeat` addon covering all features and edge cases

### Fixed
- Support for generic `.subscribe()` method in `repeat` (for `computed` integration)
- Regression tests added for array mutation behavior

---

## [0.4.1] - 2025-11-20

### Added
- `isReactive(obj)` function to check if an object is a Lume reactive proxy
- Auto-ready `bindDom()` with automatic DOMContentLoaded waiting
- `{ immediate: true }` option for `bindDom()` to skip auto-wait
- `exports` field in package.json for better tree-shaking
- `sideEffects: false` declaration for aggressive bundler optimization
- `src/addons/index.d.ts` for separate addon TypeScript definitions
- Complete TypeScript definitions for all v0.4.0+ features
- CHANGELOG.md (this file)

### Fixed
- Effect tracking now properly skips `$`-prefixed meta methods like `$subscribe`
- Cleanup function works correctly in both auto-ready and immediate modes
- TypeScript addon import resolution via proper exports mapping

### Improved
- Documentation for new features (`isReactive`, auto-ready bindDom)
- Type safety for computed and watch addon functions
- Tree-shaking optimization through package exports
- Developer experience for script placement (works anywhere)

---

## [0.4.0] - 2025-11-18

### Added
- **`effect()` - Automatic Dependency Tracking** (Core Feature)
  - Automatically tracks which state properties are accessed
  - Re-runs when dependencies change
  - Dynamic dependency collection
  - Returns cleanup function
  - Prevents infinite recursion
- **Per-State Microtask Batching**
  - Automatic batching of state updates
  - Reduces unnecessary DOM updates
  - Per-state flush cycles (no global scheduler)
  - Effect deduplication per flush
- **Enhanced `computed()` with Auto-Tracking**
  - Now uses `effect()` internally
  - Automatic dependency tracking (no manual recompute)
  - `.value` getter for cached value
  - `.subscribe()` for change notifications
  - `.dispose()` for cleanup
  - Removed `.recompute()` method (automatic now)
- **Comprehensive Test Suite**
  - 67 tests with 100% coverage
  - Tests for core, addons, and all input types
  - Edge case and error handling coverage
  - Vitest with jsdom environment
- **Bundle Size Monitoring**
  - `npm run size` script to check bundle size
  - Ensures core stays under 2KB budget
- **New Examples**
  - Todo app with CRUD, filters, persistence
  - Tic-tac-toe with game logic and time travel
  - Multi-step form with validation and async checks
- **TypeScript Definitions**
  - Complete type definitions in `index.d.ts`
  - Generic type safety for all APIs
  - JSDoc examples for IntelliSense

### Changed
- **BREAKING:** `computed()` no longer has `.recompute()` method
  - Automatically recomputes when dependencies change
  - Migration: Remove all `.recompute()` calls
- State updates now batched in microtasks (slight timing change)
- `$subscribe()` still calls immediately (not batched)

### Fixed
- Import paths in tests now use alias instead of relative paths
- Better error handling with `[Lume.js]` prefixed messages
- Errors in effects and computed values logged properly

### Performance
- Reduced DOM updates via batching (80%+ reduction in multi-update scenarios)
- Effect overhead < 0.001ms per property access
- No memory leaks from subscription accumulation

---

## [0.3.0] - 2025-11-10

### Added
- `computed()` addon for derived values (manual recompute)
- `watch()` addon as convenience wrapper for `$subscribe`
- Basic form examples
- Initial test coverage

### Changed
- Improved error messages
- Better nested state handling

---

## [0.2.0] - 2025-11-05

### Added
- Core `state()` function with Proxy-based reactivity
- `bindDom()` for DOM binding via `data-bind` attribute
- `$subscribe()` for manual subscriptions
- Two-way binding for form inputs
- Nested state support (explicit wrapping)
- TypeScript definitions
- Basic documentation

### Features
- Standard-only approach (data-* attributes)
- No build step required
- < 2KB gzipped
- Works with any library

---

## [0.1.0] - 2025-11-01

### Added
- Initial proof of concept
- Basic reactivity with Proxy
- Simple DOM binding

---

## Links

- **Repository:** https://github.com/sathvikc/lume-js
- **npm Package:** https://www.npmjs.com/package/lume-js
- **Bug Reports:** https://github.com/sathvikc/lume-js/issues

---

## Version Format

- **Major.Minor.Patch** (e.g., 1.0.0)
- **Major:** Breaking changes
- **Minor:** New features (backward compatible)
- **Patch:** Bug fixes and improvements
