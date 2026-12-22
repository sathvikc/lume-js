# lume-js API design and readability review

Reviewed 2026-12-22 against `main` at 2.6.0 (commit 1a48632). Scope: every export of `lume-js/state`, `lume-js`, `lume-js/addons`, `lume-js/handlers` and the `Lume` script-tag global. lume-ssr is out of scope. Nothing in this review changes code; each finding is a proposal for you to accept or reject.

## How it was judged

Four questions for each export: can you find it (is the name guessable, is it where you'd look), can you understand it (does the name and signature say what it does, are defaults obvious), is it easy to use (short common case, consistent naming and argument order, consistent cleanup, good errors), and do the docs and types match the behavior. Every proposal carries its cost to perf, security and bundle size, per the standing rule that size cuts never stand alone.

Comparisons were looked up, not recalled: Preact Signals, Vue's reactivity API, Solid, Svelte's store contract, Alpine's `$watch`, petite-vue, nanostores, the TC39 Signals proposal, and Joshua Bloch's API design maxims. Sources are at the end.

Measurements are from a scratch copy, never committed: gzip -9 bytes of the CDN builds, and `scripts/bench-compare.js` (12 interleaved rounds) for timing.

## What lume-js already does better

- **Standards-only HTML that is CSP-safe.** Bindings are plain `data-*` attributes that name a state key, never an expression. petite-vue lists a CSP-compatible build among the things it doesn't have; Alpine needs a separate CSP build. lume-js needs nothing.
- **Every subscription returns a plain function.** `bindDom`, `effect`, `watch`, `repeat`, `persist`, `bindLive` and `$subscribe` all return a disposer you call. That is the same shape as Preact's `effect()` and the Svelte store contract, and simpler than Vue's handle object.
- **Store subscriptions follow the Svelte store contract.** `$subscribe` and `computed().subscribe` call the callback immediately and synchronously with the current value and return an unsubscribe function, which is exactly the contract Svelte documents. A `computed()` can be handed to anything that speaks that contract.
- **`batch()` returns its function's value**, as Preact's does, so it composes in expressions.
- **Keys are type-checked.** `$subscribe` and `watch` take `keyof T`, so a typo in a key is a compile error in TypeScript.
- **Fail-fast argument checks.** Most entry points throw immediately on a wrong argument type (Bloch's "fail fast"), and `persist()` never throws on storage errors, only warns. That split (programmer error throws, environment error warns) is the right one.
- **Option objects where options grow.** `repeat`, `persist`, `bindDom` and `watch` take an options object with documented defaults, so adding an option never breaks callers.

## Ranked findings

Ranked by how much each one costs users today against what fixing it costs. "Breaking" means existing documented code would behave differently.

### 1. `computed()` can't be read by `effect()`, another `computed()`, or `bindDom`

**What's wrong.** `computed().value` is a getter on a plain object, so reading it inside `effect()` or another `computed()` is not tracked, and `data-bind` can't follow it. The docs have to warn about this in three places (computed.md, effect.md, choosing-reactive-primitives) and steer people away from `computed()` for anything bound to the page. Every library compared treats a derived value as readable like any source: Preact tracks `computed.value` inside effects, Solid's memo "triggers dependents to rerun", and the TC39 proposal says computeds track "which other Signals are read during their evaluation". A user who knows any of them will write `effect(() => render(total.value))` and get a page that never updates.

**Proposal.** Back `computed()` with a one-key `state({ value })` store, so `.value` reads go through the store's tracked get. `.value`, `.subscribe()` and `.dispose()` keep their names. A scratch prototype passed 15 of the 16 existing computed tests (the one failure is the wording of the error after `dispose()`), and both an effect reading a computed and a computed of a computed updated correctly.

**Breaking?** Mostly no. Two visible changes: an effect that reads `.value` now re-runs (the point of the fix), and `.subscribe()` callbacks fire in the store's microtask flush instead of synchronously inside the recompute.

**Cost.** Size: smaller. addons.min.mjs 5852 → 5797 B (−55 B), lume.global.js 8106 → 8045 B (−61 B), because the hand-rolled subscriber list goes away. Perf: recomputes unchanged (+2.8%, within noise), but a cached `.value` read goes through the Proxy trap: the "100k cached reads" case went from 1.10 ms to 4.04 ms (about 11 ns → 40 ns per read). That only matters in a hot loop reading the same computed thousands of times per frame. If that is a concern, a small internal kernel hook that marks a read as tracked without the Proxy would get the read cost back for about 20–30 B in the kernel. Security: none.

### 2. `effect()` ignores a returned cleanup function

**What's wrong.** An effect that starts a timer, a listener or a fetch has no place to stop it before the next run. The return value is ignored, so users keep the handle in an outer variable and clear it by hand. Preact runs a returned function "when the effect callback is next called" or on dispose; Vue passes `onCleanup` to `watch` and `watchEffect`; Solid has `onCleanup`. It's the most-used lifecycle hook in every comparison, and lume-js already chose "return a function" for `repeat()`'s `create`, so this matches the library's own idiom.

**Proposal.** If `fn` returns a function, call it before the next run and on dispose, in both auto-tracked and explicit-deps modes. Prototyped and checked: the run order was run1, clean1, run2, clean2 on dispose.

**Breaking?** No for documented code. Edge case: an effect that happens to return a function today, such as `effect(() => store.onSave)`, would start calling it. Worth one line in the changelog.

**Cost.** Size: index.min.mjs +38 B (2961 → 2999 B gzip -9; the build's own counter showed 2.89 → 2.93 KB of the 3 KB budget), lume.global.js +41 B. Together with finding 1 the global build gets 34 B smaller overall. Perf: all three effect benchmarks within noise. Security: none.

### 3. `ariaAttr('label')` silently writes `aria-label="true"`

**What's wrong.** The name promises any ARIA attribute, but the handler maps every value to `"true"` or `"false"`. `ariaAttr('label')`, `ariaAttr('current')` or `ariaAttr('valuenow')` produce wrong, inaccessible output with no warning, and `aria-pressed="mixed"` can't be expressed. `htmlAttrs()` already knows this: it routes string ARIA attributes through `stringAttr` internally. So the library has the right behavior and hides it behind a misleading name.

**Proposal.** Make `ariaAttr` pass strings and numbers through, map `true`/`false` to `"true"`/`"false"`, and remove the attribute on `null`/`undefined`. Boolean use stays exactly the same.

**Breaking?** Only for code that passes a string and relies on it becoming `"true"`, which is a bug today.

**Cost.** Size: estimated +10–15 B in handlers.min.mjs (1.28 of 2 KB used). Perf: one `typeof` per apply. Security: ARIA values are inert text set with `setAttribute`; no new risk.

### 4. `immediate` means two different things

**What's wrong.** `bindDom(root, store, { immediate: true })` means "don't wait for the DOM to be ready". `watch(store, key, cb, { immediate: true })` means "call the callback right now". Same word, two meanings in one library, which breaks Bloch's "strive for consistency": a reader who learns one guesses the other wrong.

**Proposal.** Rename the bindDom option to something that says what it does, such as `{ waitForDom: false }`, and keep `immediate` as an undocumented alias for a major version. Same for `bindLive`.

**Breaking?** No, with the alias.

**Cost.** Size: about 10 B in index for the alias. Perf and security: none.

### 5. `watch()` is `$subscribe` with a previous value, and its default is the opposite of everyone else's

**What's wrong.** `watch()` fires immediately by default, exactly like `$subscribe`, so the only thing it adds is the previous value. In every comparison the "watch" or "listen" API fires on change only: Vue's `watch` "is lazy by default", Alpine's `$watch` fires when the property changes, and nanostores splits the two cleanly (`subscribe` calls immediately, `listen` "calls only on next store change"). Someone coming from any of them reads `watch(store, 'count', save)` as "save when count changes" and gets a save on load. Also, `watch(null, …)` throws a raw `TypeError: Cannot read properties of null` instead of the library's own message.

**Proposal.** Give the two APIs distinct jobs: `$subscribe` stays immediate (Svelte contract), and `watch` becomes change-only by default, with `{ immediate: true }` to opt in, as in Vue. Fix the null check now, separately.

**Breaking?** Yes, the default flip is breaking, so it belongs in the next major. The null-check fix is not breaking.

**Cost.** Size and perf: none for the default flip; a few bytes for the null check. Security: none.

### 6. Two different types are both called `Plugin`

**What's wrong.** `lume-js` exports a `Plugin` type (name required, values `any`) and `lume-js/addons` exports a different `Plugin` (name optional, values `unknown`). `withPlugins()` uses the addons one, and `createDebugPlugin()` returns a third copy called `DebugPlugin`. Which one you get depends on which entry you import from, and they don't agree on whether `name` is required.

**Proposal.** One `Plugin` type, defined next to `withPlugins` in addons and re-exported from `lume-js` as an alias. `createDebugPlugin()` returns `Plugin`.

**Breaking?** Types only. TypeScript users who wrote a plugin without `name` against the core type would stop getting an error, which is fine.

**Cost.** Zero runtime bytes, zero perf, no security effect.

### 7. Error messages use four formats and rarely say what went wrong

**What's wrong.** Thrown errors use `[Lume.js] …`, `[Lume.js state] …`, `[Lume.js effect] …`, or no prefix at all (`effect() requires a function`, `bindDom() requires a valid HTMLElement as root`, and `watch()`'s `store must be created with state()`, which doesn't even name the function). None say what was received.

**Proposal.** One format in addons and handlers: `[Lume.js] fn(): what was expected (got <type>)`. In the kernel, only add the missing prefixes; skip the "(got …)" detail there, because the kernel budget is guarded.

**Breaking?** Only for code that matches error text.

**Cost.** Size: estimated +20–40 B in addons for the detail, a few bytes in the kernel for prefixes. Perf: none (error paths only). Security: avoid echoing values into messages, only their type, so no store data lands in logs.

### 8. `repeat()`: `key` means two things, and there are three ways to render

**What's wrong.** At the top level, `key` is a function that returns an item's key. Inside `select`, `key` is the name of a state key. Same word, different kinds of value, one options object. Separately, `render`, `create`+`update`, and `template` overlap, and the choice between `render` and `update` (one is skipped when the item and index are unchanged, the other isn't) is easy to get wrong. The four positional arguments are fine: they follow `bindDom(root, store)` order.

**Proposal.** Rename `select.key` to `select.from` (or `select.stateKey`) with the old name as an alias. Document a one-line rule: `template` for markup, `create` + `update` for code, and treat `render` as legacy, to deprecate in the next major.

**Breaking?** No with the alias; deprecating `render` is a major-version change.

**Cost.** Size: a few bytes for the alias. Perf and security: none.

### 9. Cleanup has three names

**What's wrong.** Most APIs return a function. `computed()` and `createCleanupGroup()` have `.dispose()`, and `withPlugins()` adds `$dispose()`. The type for every returned function is called `Unsubscribe`, even when it stops a `bindDom` or a `persist`. Small, but it means a reader has to check each API to know how to tear it down.

**Proposal.** Keep "returns a function" as the rule. Add a `Cleanup` type and make `Unsubscribe` an alias of it. Let `createCleanupGroup().add()` also accept anything with a `dispose()` method, so a computed or a plugin layer can go straight into a group.

**Breaking?** No.

**Cost.** Types are free; the `add()` change is about 10 B in addons. Perf and security: none.

### 10. Some exports are in the wrong place or shouldn't be public

**What's wrong.** `isReactive()` lives in addons, but "is this a store?" is a kernel question, and Node users of `lume-js/state` can't reach it without pulling in addons. `withReadObserver` is marked `@internal` in the types yet listed in the README's first table row. `$beforeFlush` is on every store's type with no docs page. `RequiredState` and `DeepReadonly` are generic TypeScript helpers with nothing to do with lume-js. Bloch: "when in doubt, leave it out… you can always add things later, but you can't take them away."

**Proposal.** Export `isReactive` from `lume-js/state` too (keep the addons export). Drop `withReadObserver` from the README headline and document it under an "advanced" heading alongside `$beforeFlush`. Deprecate `RequiredState` and `DeepReadonly`.

**Breaking?** No now; removing the two type helpers would be a major-version change.

**Cost.** Size: zero unless imported (the package is `sideEffects: false`, and `isReactive` is a few bytes on top of the existing brand module). Perf and security: none.

### 11. `hydrateState()` returns an untyped `object`

**What's wrong.** `state(hydrateState())` loses every key's type, so the rest of the app is untyped. The two optional positional arguments (`selector`, `validate`) also differ from `persist()`'s options object.

**Proposal.** Make it generic: `hydrateState<T extends object = Record<string, unknown>>(…): Partial<T>`. Leave the arguments as they are; two optional arguments are within reason.

**Breaking?** Types only.

**Cost.** Zero runtime, zero perf, no security effect (the `validate` hook stays the place to check untrusted server data).

### 12. Smaller things I'd leave alone

- **Handlers have no teardown.** The `{ attr, apply(el, val) }` contract can't clean up per element, so `on()` keeps its own state. petite-vue lets a directive return a cleanup. Adding it would touch the bindDom hot path; not worth it until a second handler needs it.
- **`create*` prefix.** `createCleanupGroup` and `createDebugPlugin` use a prefix nothing else does (`computed`, `watch`, `persist`). It's mildly inconsistent, but renaming costs more than it gives.
- **`debug` as an export name** shares its name with the popular `debug` npm package. Only matters in files that use both.
- **Arrays don't notify on `push()`.** This is a ratified decision (explicit wrapping), clearly documented, and the comparison libraries that do track mutation pay for it in size. Keep it.

## Suggested order

1. **Next minor, non-breaking:** findings 1 and 2 together (net −34 B in the global build, so the 8 KB promise holds), 3, 6, 11, the `watch(null)` check from 5, the error prefixes from 7, and the aliases from 4 and 8.
2. **Next major:** `watch()` change-only by default (5), deprecate `repeat`'s `render` (8), drop `RequiredState`/`DeepReadonly` (10), and remove the aliases from step 1.

Each item would land as its own commit with tests, docs, types and a changelog line, after you pick.

## Sources

- Preact Signals core README: https://unpkg.com/@preact/signals-core@1.14.4/README.md
- Vue reactivity API (watch, watchEffect, computed): https://vuejs.org/api/reactivity-core
- Solid onCleanup: https://docs.solidjs.com/reference/lifecycle/on-cleanup
- Solid createMemo: https://docs.solidjs.com/reference/basic-reactivity/create-memo
- Svelte stores and the store contract: https://svelte.dev/docs/svelte/stores
- Alpine `$watch`: https://alpinejs.dev/magics/watch
- petite-vue README: https://github.com/vuejs/petite-vue
- nanostores README (subscribe vs listen): https://github.com/nanostores/nanostores
- TC39 Signals proposal: https://www.github.com/tc39/proposal-signals
- Joshua Bloch, API design interview: https://www.infoq.com/articles/API-Design-Joshua-Bloch
