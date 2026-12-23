# Lume.js v3 decision proposal

> [!IMPORTANT]
> **Historical proposal under the earlier brief.** Start with [v3 discovery](DISCOVERY.md) for the expanded review. The recommendation below, fixed budgets, acceptance gates, API assumptions and exclusions throughout the earlier reports are superseded as decision criteria. The experiments remain evidence under their stated conditions. No architecture, implementation, release or Fry Labs change has been approved.

**Recommend one more experiment. Hold the major release.** A developer should be able to define a filtered list or a price once in JavaScript, use it immediately in business logic, bind it to ordinary HTML in several places, and replace that HTML without leaving a listener behind. Keep `state({ … })` and shallow property access. Test a shared, lazy dependency graph under it and explicit ownership of each binding. The value of the change is how much synchronization code the developer can delete.

The strongest alternative is to stay on v2 with plain functions, `batch`, better recipes and narrow repairs. Take that route if it solves the same workflows as simply or the full candidate misses the gates below. An organization move, a different graph algorithm or an extra primitive alone gives no reason to upgrade.

Research against [d03d08b](https://github.com/sathvikc/lume-js/tree/d03d08b05336e83635b9eafefc8f39daddde182f) (2.7.0 package metadata, publication unverified). This is a proposal for review. The [ratified decisions](../../design/design-decisions.md), [vision](../../design/VISION.md) and [working rules](../../../AGENTS.md) still govern. No release, product rename, API or implementation change is approved here.

[Evidence](#what-changes-the-decision) · [Alternatives](#which-design-to-test) · [Proposed API](#what-using-it-would-look-like) · [Semantics](#runtime-contract-to-test) · [Migration](#migration-and-v2-work) · [Implementation order](#ordered-work-and-stop-conditions) · [Release gates](#acceptance-matrix) · [Fry Labs](#separate-fry-labs-checklist)

## What changes the decision

1. **An existing page already gets this wrong.** [Todo](../../../examples/todo/main.js) reads `filteredTodos.value` inside an effect. In a [packed Chromium reproduction](proof/README.md), the empty notice appears initially, disappears when an active task is added, and stays missing when Completed has no matches. The effect has no tracked store read. Independently, `repeat` owns the list children and prunes the notice. A v2 fix can move it to a sibling and subscribe to the filtered list. A v3 design should make the obvious composition work and keep the sibling boundary.
2. **The value can stay wrong after waiting.** In [packed Node ESM](proof/graph/baseline.json), `x = 5` eventually updates `twice` to 10 but `plusOne` still reports 3. An earlier observer saw `[3, 4]` for source and double. Two stores produced sums `[3, 5, 5]`. The [documented v2 getter](../../api/addons/computed.md) returns an eager cache without tracking. This is a contract limitation. The [mock](proof/graph/candidate.json) gets 11, `[3, 6]` and a single update. [Additional controls](proof/README.md) reproduce that last result with two stores, without a cell.
3. **The first workaround overstates the case for a rewrite.** The [original comparison](proof/graph/README.md) removes a mirrored subtotal and subscription. [Two v2 functions in one effect](proof/graph/controls.mjs) already remove both, give fresh in-batch reads of 40 and 38.5, and produce the same display trace of 22 → 38.5. The functions scan four times versus twice for the cached mock in this particular sequence. Only separate consumers sharing expensive work, plus simpler binding and teardown, make a strong case for change.
4. **The lifetime gap is observable.** On a retained button the [packed global build](proof/README.md) still called the handler after static unbind and live attribute removal. The mock retained four edges after stopping the cart display and one after just reading a computed. Neither count proves a heap leak. Neither engine has demonstrated the proposed ownership contract.
5. **Core has 22 gzip bytes left.** CDN core is 3,050 of 3,072 B. State alone is 1,473 B. CDN core plus addons is 8,923 B, plus handlers totals 10,249 B. The classic script is 8,537 B. [Measured groups and method](proof/README.md) include shared imports and Brotli. There is no integrated v3 payload, adoption study or speed result.

The [source audit](ARCHITECTURE-AUDIT.md) and [peer survey](REACTIVITY-LANDSCAPE.md) give the broader evidence. The [standalone mock](proof/graph/graph-mock.mjs) copies inputs, uses snapshots and recursively walks edges. Its [assertions](proof/graph/conformance.mjs) cover diamonds, a 100-node chain, equality, branch changes, some failures and a loop bound. They skip actual Lume subscribers, explicit dependencies, plugins, DOM, package boundaries and ownership. Treat the mock as test cases.

## Which design to test

Focus on developers enhancing existing server/static HTML and embedded widgets, especially a form or dashboard that outlives its fragments. Let the host choose transport, server, custom element or swap library. Preserve functional native controls, standard paths and trusted JavaScript logic outside markup. Lume-SSR remains optional.

[Alpine](https://alpinejs.dev/advanced/reactivity) already offers Vue-backed HTML enhancement ([3.17.6](https://github.com/alpinejs/alpine/releases/tag/v3.17.6)). [Datastar](https://data-star.dev/reference/attributes) already has read-only computed signals in attributes and [server patching](https://data-star.dev/guide/backend_requests) ([1.0.5](https://github.com/starfederation/datastar/releases/tag/v1.0.5)). Prefer them when markup expressions or integrated server updates are the product. Preact Signals Core plus DOM listeners is a strong control for teams comfortable wiring elements. Vue and Solid fit applications that need a renderer. Lume's hypothesis is that typed reusable logic, existing path-only HTML, explicit local lifetime and a small complete no-build download together reduce coordination. Neither CSP compatibility nor signals are exclusive advantages.

Rank by observable correctness and ownership first, then user effort and migration cost, then measured complete payload and latency. Standards-only HTML, no required build, zero runtime dependencies and the browser floor constrain every option.

| Rank | Alternative | Decision and what would change it |
|---|---|---|
| 1 | Shallow Proxy + shared graph + owned bindings | Test first. A Proxy intercepts property access. A graph decides which cached values are stale. Combining them keeps existing syntax while letting values compose across stores. Requires breaking timing and lifetime rules, plus a tight size test. |
| 2 | v2 functions, one batched render, direct subscriptions and DOM cleanup | Default shipping path today. Also test a **DOM-only** addon mapping output names to existing computed subscriptions with handler disposal. If this matches the workflow, prefer it. No new graph needed for one cheap selector. It leaves cached chains and mixed reads unresolved. |
| 3 | Existing graph behind the same facade | Strong maintenance alternative. Test [Alien’s low-level system](https://github.com/stackblitz/alien-signals/tree/8734d386d925025d0e99419bd9161c17b112c5ee) against a small local implementation. [Preact 1.14.2](https://unpkg.com/@preact/signals-core@1.14.2/src/index.ts) and Alien 3.2.1 full normalized ESM are 1,922 and 1,888 B gzip. Alien system alone is 886 B before policy. Both full engines use strict inequality in value paths and have their own flush rules. Test NaN, signed zero and timing. Neither includes Lume's DOM or plugin contracts. |
| 4 | Optional `cell(value)` with `.value` on this graph | Test only if passing references across functions beats `state({ value })`. A mandatory cell/accessor rewrite breaks property and plugin code. Fixed descriptors permit dot syntax but cannot intercept arbitrary new keys. No measured end-to-end reason to switch. |
| 5 | Immutable reducer, structural keys or deep stores | Immutable snapshots suit undo and transport, with explicit selectors. Measure row stores and replacement before adding iteration nodes. Deep wrapping entails raw identity, deletion, arrays, maps and proxies of host objects. Keep it out of the default. |

The two engine packages declare MIT and ship license texts. A direct dependency changes the zero-dependency commitment. Vendoring would still require preserving copyright and license notices, auditing source and build targets, tracking upstream fixes and funding maintenance. A private copy also loses the singleton interoperability benefit. Compare an isolated adapter first. Reconsider adoption only with an explicit dependency decision and equivalent behavior, size and upkeep evidence.

[Vue 3.5.48](https://github.com/vuejs/core/blob/v3.5.48/packages/reactivity/src/computed.ts) demonstrates tracking a derived getter and refreshing it on read alongside [shallow objects](https://vuejs.org/api/reactivity-advanced.html#shallowreactive). [MobX](https://mobx.js.org/computeds.html) motivates suspending unused computations. [Solid 2](https://docs.solidjs.com/migration/from-solid-1/) stages ordinary writes until flush. That would change what a Lume event handler sees immediately after `store.qty++`. Preserve immediate visibility. [TC39 Signals](https://github.com/tc39/proposals/blob/main/stage-1-proposals.md) was Stage 1 at review. The [proposal](https://github.com/tc39/proposal-signals) leaves scheduling to libraries. Revisit an adapter if the standard matures. Require no polyfill.

## What using it would look like

**Proposed syntax, unavailable today.** Keep familiar imports. An explicit `derived` map gives names to read-only outputs. Existing HTML uses only keys. This miniature checkout uses integer cents and a fixed illustrative tax rule. The form still submits without JavaScript.

```html
<form id="cart" method="post" action="/cart">
  <label>Quantity <input name="qty" type="number" min="1" required value="1" data-bind="qty"></label>
  <output data-bind="price">$22.00</output>
  <button>Update cart</button>
</form>
```

```js
import { state, batch, bindDom } from 'lume-js'
import { computed } from 'lume-js/addons'

const cart = state({ qty: 1, unit: 2000 })
const rules = state({ coupon: 0 })
const subtotal = computed(() => cart.qty * cart.unit)
const total = computed(() => Math.round(Math.max(0, subtotal.value - rules.coupon) * 1.1))
const price = computed(() => Number.isFinite(total.value)
  ? '$' + (total.value / 100).toFixed(2) : '—')

const stop = bindDom(document.querySelector('#cart'), cart, { derived: { price } })

batch(() => {
  cart.qty = 2
  rules.coupon = 500
  console.assert(total.value === 3850)
})
// At outer exit the output reads $38.50. Call stop() before replacing the form.
```

For a filtered dashboard, reuse one computed array for `repeat` and the badge. Keep the empty notice outside the list. Declare a stable `data-bind-scope` on the list container before live binding. Each row template stays a one-way snapshot. Use a stable ID for selection and updates.

```js
const visible = computed(() => catalog.items.filter(row => row.name.includes(ui.query)))
const count = computed(() => visible.value.length)
const nonempty = computed(() => count.value > 0)
const owner = createCleanupGroup()
try {
  owner.add(bindLive(panel, ui, { derived: { count, nonempty } }))
  owner.add(repeat(list, visible, 'value', { key: row => row.id, template: true }))
} catch (error) {
  owner.dispose()
  throw error
}
// <span data-bind="count"></span> and <p data-hidden="nonempty">No matches</p>
// Call owner.dispose() before replacing the panel itself.
```

Here `bindLive`, `repeat` and `createCleanupGroup` come from `lume-js/addons`. `panel` contains the existing filter, list and sibling outputs. The host owns the panel. A live observer owns only descendants inside its boundary. The store can survive the panel and serve another consumer.

For a fair v2 control, keep the same derivations as plain functions. The following replaces the cart calculations and output binding, using the same stores and inputs. Omit the output’s data-bind attribute in this variant so only one writer owns the text. A function call can be cheaper and simpler than managing a cache for one reader.

```js
const subtotal = () => cart.qty * cart.unit
const total = () => Math.round(Math.max(0, subtotal() - rules.coupon) * 1.1)
const output = form.querySelector('output')
const stopInputs = bindDom(form, cart)
const stopPrice = effect(() => {
  const cents = total()
  output.textContent = Number.isFinite(cents) ? '$' + (cents / 100).toFixed(2) : '—'
})
// Call stopPrice() and stopInputs() on teardown.
```

Here `form` is the cart form and `effect` comes from the root entry. With a host that swaps the output alone, the cached DOM reference needs rebinding. That is the case to compare against the live output map.

## Runtime contract to test

### Reads and writes

- One module instance owns tracking and the commit queue. No mutable global registry, import registration, user-set scheduler, priorities or cross-realm guarantee. One observed property is a source. Allocate records on demand. An unobserved write with no hooks stores the value and schedules nothing. Keep [subscription reuse](https://github.com/sathvikc/lume-js/commit/c633af0) and [the fast path](https://github.com/sathvikc/lume-js/commit/f2be7da) as controls.
- Preserve caller-backed shallow state. Cache raw → proxy and proxy → self in a module-local WeakMap so a second wrap cannot replace the first listeners. Keep the existing brand as identification only. Treat the raw object as handed over. Writes through raw references bypass notification and may invalidate caching assumptions. Use the proxy everywhere. Keep existing meta methods for compatibility, protect them against overwrite, and reject conflicting initial keys. Validate before mutating the input. Test null prototypes, symbols, non-extensible objects and reserved prototype keys. Support ordinary mutable data fields. Characterize class instances and accessors before tightening input checks, since the [state reference](../../api/core/state.md) mentions classes.
- Track direct per-key reads, including an absent key later assigned a value. Keep `$` keys outside tracking. No iteration, membership or descriptor dependencies. Reject deletion and property redefinition through the proxy to prevent stale caches. Replace arrays and objects or explicitly wrap nested stores. Plain intermediates in dotted paths remain traversable to a reactive leaf. In-place raw edits, `push`, `Map.set` and destructured primitives provide no reactive update.
- Successful changes use `Object.is`, advance a source revision immediately and invalidate reachable live dependents without running user code. Use an iterative worklist and deduplicate within a propagation. A node pulled clean inside a batch must be markable again on the next write. Do not treat the first mark as valid for the whole turn.
- `computed(fn)` is synchronous and lazy. Reading `.value` records an edge to the computed. Refresh dependencies under their own tracking frames and compare recorded revisions before executing the body. Advance the output revision only on value or error-state change. Reuse stable edges, sweep abandoned branches including successful zero-read runs, restore nested frames in `finally`. An effect that also reads a source remains sensitive to it even when the derived result is equal. Test both registration orders.
- Store last observed outcomes where reversion matters. Revision inequality alone cannot suppress `A → B → A` when someone read B mid-batch. Compare final values against each consumer's previous observation. A consumer installed at B must receive A. Measure retained old references. First try generation-stamped records, compare reusable links and an eager topological control under the same traces.
- A computed with no downstream observer keeps **no source-to-computed link**. Start with uncached direct evaluation when cold. Promote on first tracked demand, share the cache while live and disconnect recursively on last removal. Prohibit attaching observers and writing reactive state during derivation, even inside `untrack`. Detect a running-node cycle before linking it. Reject thenables. No tracking after `await`. `untrack(fn)` masks the enclosing collector for synchronous reads and restores it on throw. Nested derivations still collect their own inputs.

### Delivery and failures

1. Initial `effect`, `$subscribe` and computed subscription run synchronously. `watch` defaults to immediate, passing `undefined` as previous. With `immediate: false` remember the initial value silently. Subscription callbacks run outside automatic tracking. Explicit effect tuples track only listed store keys. Preserve `withReadObserver(onRead, fn)` as synchronous store-read instrumentation including nested observers and the registration callback. Cached derived reads are not synthetic store keys.
2. Queue one microtask per runtime until drained. Default writes across stores before the drain coalesce. A top-level `batch` drains **all** pending work in that instance at outer exit, including earlier writes, even for an empty batch. An old scheduled job must become harmless. Nested batches join the same drain. Return the callback result, flush partial writes on throw, preserve the original exception and end batching before any await. This can advance unrelated pending work. Test independent widgets in one document. If a batch is opened during an observer run, finish the current observer before draining further waves.
3. Each wave snapshots dirty stores in first-write order. Run their `$beforeFlush` hooks, then source subscribers by key and registration order, then demanded computed subscriptions and both effect modes in stable registration order. DOM sinks use the corresponding subscription phase. Validate lazily before each observer. Keep the [source notification rule](../../../tests/core/batch.test.js) of one final delivery even on write-back to the original value for existing `$subscribe` and `watch` listeners. New listeners never replay their immediate value for pending older writes. Effects and computed subscriptions instead suppress equal final outcomes. Keep a change log in application commands if every transition matters.
4. Reentrant writes are visible immediately. Schedule affected observers for the next wave, never recursively enter a running observer. Skip an obsolete pending source delivery when its revision changed before its turn and deliver the current one next wave. A later effect can already see the newer value, then skip an equal repeat. Earlier observers may run again. No rollback, isolated snapshot or single-paint promise. Bound the whole drain at 100 waves, report once if work remains, clear queues, leave values readable and permit a fresh drain on later input. Test [cross-store loops](https://github.com/sathvikc/lume-js/commit/5b6ca8b) and [stop during delivery](https://github.com/sathvikc/lume-js/commit/8dde92f).
5. Each registration owns its own idempotent stop, even for duplicate callback references. Cancel queued work and skip removed listeners before their turn. Retain the current per-key cap of 1,000 as a test boundary. Fail setup visibly and unwind if an essential tracking edge cannot be attached. A partial effect must never appear healthy. Deduplicate identical `$beforeFlush` hooks as today.
6. A failed initial effect or immediate subscriber detaches all acquired edges and rethrows. Later errors are reported independently and never block siblings. On later effect failure keep the most recent successful dependencies plus reads from the latest attempt for retry, dropping older failed attempts. A live computed caches a thrown error until a dependency read during that attempt changes. Rethrow on read, give downstream effects a chance to catch it, skip failed value deliveries and deliver recovery even if equal to the previous success. Use explicit result objects for expected validation errors. A failed computation with no reactive input needs recreation or a reactive retry key. Cold reads retry on demand.
7. Disposing a computed clears its own subscriptions and cache. Reject disposal while another live computed or effect still depends on it, before modifying anything. Stop consumers first. Normal unmount only stops the downstream owners, allowing reuse. Keep nested effects independent and explicitly registered with an owner. For per-run work trial `effect(onCleanup => { … })` with a synchronous disposer registrar, invoked in reverse order before rerun, on setup failure and on stop. Ignore callback return values as today. Register handles as acquired, isolate failing cleanup, and abort or generation-check asynchronous results. Measure this feature separately against the existing cleanup group. A subscription to a room illustrates the proposed registrar.

```js
const stop = effect(onCleanup => {
  const room = store.room
  const leave = join(room)
  onCleanup(leave)
})
```

Here the application’s `join` returns a disposer. Replacing the room calls the old disposer once before joining the next room. Stopping calls the final one once.

### Hooks and DOM

**Plugins.** Maintain the [wrapper contract](../../api/addons/withPlugins.md), including ordered transforms, freeze after initialization, `undefined` pass-through and original-store bypass. Only the intended property read tracks. Use untracked bookkeeping for old values, hook internals and notifications. Plugins computing values from other keys should use `computed` instead. Keep `onGet` for JavaScript reads only. Subscriptions, DOM and `watch` see stored values. `onSubscribe` observes public wrapper subscriptions. Preserve `$dispose` as cancellation of queued and future notification hooks, with no effect on other wrappers.

For `onNotify`, record successful changed writes with a per-key revision token after the set succeeds. Drain a swapped queue in the before-flush phase. Ignore blocked, failed, equal or superseded writes, including overwrites via the base proxy or another wrapper. A final changed wrapper write back to the start still counts. Test `wrapped.x=1` followed by `base.x=2` and then a later unrelated flush. No delayed report of 1. Isolate plugin exceptions. This needs a revision seam across the CDN boundary. If too expensive, retain and explicitly document v2's last-wrapper-write semantics pending a separate decision.

**Binding.** Resolve own, flat `derived` names before ordinary paths. Reject dotted names, reserved keys, store collisions and two-way `data-bind` on input, select or textarea for these outputs. Validate on each live mount and keep the original route for the binding lifetime. A colliding key added later is inaccessible through that name until remount, which must reject the conflict. Keep outputs outside serialization, persist and hydration. Consume the same `subscribe` contract as `repeat`. Restrict derived handler values to one-way sinks. On initial binding failure unwind the partial mount. For live insertion isolate a failed element and report it. On later derived failure report and clear the affected output using the handler's nullish policy, then restore on recovery. This needs an internal error channel separate from public value callbacks. Compare that cost with explicit result mapping before adoption.

**Ownership.** Each root binding owns its delegated input listener, readiness callback, optional observer, path links and element cleanups. Reject a second active binding on that root within the same runtime. Keep the root itself excluded and `data-bind-scope` a boundary for descendants. For changing boundaries require explicit stop and remount initially. On element moves within scope retain identity. When an attribute changes, a path relinks, a node leaves the scope or the root stops, release the affected resources once. Static binding requires explicit stop before external replacement. Live updates take effect after MutationObserver delivery. A host needing synchronous removal must stop first.

Trial `Handler.apply(el, value, onCleanup)`. Existing two-argument handlers keep working and incidental return values remain ignored. Register immediately after acquisition. Run cleanup before the next apply or on detach, including setup failure. `on('click')` registers removal of its exact listener and checks ownership before clearing bookkeeping. A late old disposer cannot detach a new owner. Preserve `repeat.create` row cleanup and run it before `remove`, once per discarded key. Keep selection, focus, caret and scroll policies. No ambient component lifecycle, global DOM observer, evaluator, transport, router or renderer.

## Migration and v2 work

| Today | Action |
|---|---|
| Todo's untracked empty state, manual count DOM writes, [live-swap](../../../examples/live-swap/main.js) mirrored flag | Fix Todo separately on v2 with an external sibling, explicit subscribe and cleanup. Document plain selectors, `batch` and the existing `repeat(list, computedList, 'value', …)`. In v3 replace forwarding keys with named outputs. Remove placeholder state keys before passing the map. |
| Duplicate computed callback handles can remove each other | Narrow v2 defect candidate. Register the same callback twice, stop the first twice, update once and expect three calls including initialization. Cover immediate subscription failure separately. Do not alter documented initial effect failure or scheduling in a patch. |
| An initial throw can leave resources active. `on` survives unbind. Wrapper writes can accidentally track the old value. | On v2 catch inside the initial callback, clear event keys and flush before unbinding, and use [the documented plugin workaround](../../api/addons/withPlugins.md) when bypassing hooks is acceptable. Consider an opt-in owned handler in a minor. Reserve default changes for the major. |
| Computed is eager, can write, fails to `undefined` and does not track as a dependency | Move side effects and clamps into actions. Catch read errors or model expected failures. Remove manual forwarding effects and duplicate subscriptions. Avoid reading a computed in an effect that also writes its inputs. Stop consumers before disposing. |
| Per-store automatic runs, extra microtask for explicit effects, previous dependencies kept on zero reads | Audit ordering, logging and code after `batch`. Schedule genuinely deferred work explicitly. Use a reactive enable flag instead of a plain flag for reactivation. Rely on commands for events. Test code that passes functions expecting an optional first argument to `effect` and wrap as `() => fn()`. |
| Raw aliases, rewrap, deletion, plugins relying on incidental tracking or notifications after overwrite | Reuse one proxy, replace records for shape changes, use explicit dependencies and test plugin ordering. Keep methods on existing import paths. Review any incompatible input restrictions under the [deprecation policy](../../design/VISION.md#versioning-strategy) before removing support. |

**Distribution plan.** Preserve root, `/state`, `/addons` and `/handlers`. Keep computed optional. Trial `lume-js/reactivity` for DOM-free `state`, `batch`, `effect`, `computed`, `watch`, `untrack` and `withReadObserver` with a 3,072 B gzip ceiling as a proposed experiment. Re-export the same definitions from their existing homes. No addon-to-addon imports. Use one shared module graph for npm. Put common tracking and scheduling below state and effect, with no upward dependency from state. Keep handler modules independent.

For CDN, retain self-contained state, index and handlers. Have addons import the exact same relative index URL. Trial a single version-matched internal bridge export on the CDN index for the shared runtime operations, subject to the full index budget. Avoid exposing raw graph state. Keep standalone reactivity as an alternative single file. Never mix standalone state or reactivity, different versions, query URLs, direct source, classic global or duplicate installed copies in one graph. Use one pinned URL family per page, or all-in-one `Lume`. No required import map. Check emitted imports as [the current build does](../../../scripts/build-cdn.js) and simulate duplicate copies. A shared brand cannot make an ambient read in another module trackable. Diagnose foreign handles at explicit boundaries where possible. Document unsupported ambient mixing and use explicit subscribe bridges between isolated applications.

Handwrite shared `Computed<T>` with `readonly value: T`, `subscribe(fn: (value: T) => void): Unsubscribe` and `dispose(): void`. Keep actual `undefined` in T where returned intentionally. Type the derived map as read-only sources, add the cleanup registrar to handler and effect overloads, and overload `repeat` for computed arrays with key `'value'`. Preserve tuple inference, normalize numeric property keys, test symbol keys and reflect actual plugin key types. Correct the empty-plugin return type. Type-check DOM-free entries without `lib.dom`. Negative tests cover array roots, invalid keys, writes to derived values and bad callbacks. HTML strings still need runtime checks.

## Ordered work and stop conditions

Proceed sequentially, one reviewable slice per decision. Start from a verified clean baseline and record both SHAs if main moves. Preserve the research fixtures. A subsequent implementation needs its own authorization. No release operations are implicit.

| Order | Files and work, after the preceding gate | Exit or rollback |
|---|---|---|
| 0. Freeze controls | Copy [proof instructions](proof/graph/README.md) to a scratch consumer. Run baseline, mock, controls and [review](proof/README.md). Add the Todo empty-filter case to the future `e2e/todo.spec.js` and characterize [batch](../../../tests/core/batch.test.js), [effects](../../../tests/core/effect.test.js), [plugins](../../../tests/addons/withPlugins.test.js) and [computed](../../../tests/addons/computed.test.js). | Record exact current and intended traces separately. Extract safe v2 fixes independently. |
| 1. Challenge the product | In scratch, implement the same [Todo](../../../examples/todo/main.js), [form](../../../examples/form-heavy/main.js) and [fragment](../../../examples/live-swap/main.js) tasks with v2 selectors, an output-only adapter and hand-written DOM. Count coordination and cleanup. | Stop with v2 if no meaningful code or lifetime gap remains. |
| 2. Highest-risk experiment | In an isolated copy, add an instrumented store/derived/effect adapter with subscriber, watch, explicit tuple, plugin and orphan semantics. Compare reusable records with the Alien system adapter using the same fixtures. Build real `state`, `index`, addons and global entries **with existing functionality** before optimizing. | Require exact traces, zero stranded edges and a credible size path. Reject any approach that needs a second store runtime. Cut the optional cell, extra entry and per-run helper first. If mandatory core cannot fit, stop for a budget decision or return to v2. |
| 3. Integrate kernel | After review, amend [decisions](../../design/design-decisions.md) on per-store batching, explicit timing, zero-read sweep, computed purity, setup errors and packaging. Work in `src/core/{state,batch,effect}.js` and a lower-level graph module, then `src/addons/{computed,watch,withPlugins}.js`, `src/state.js` and `src/index.js`. Extend matching tests and declarations together. | Differential tests must explain every behavioral difference. Revert the slice if any unexplained regression, hook mismatch or unbounded cascade remains. |
| 4. Prove the HTML workflow | Integrate `src/core/bindDom.js`, `src/handlers/on.js`, `src/addons/{bindLive,repeat,cleanupGroup}.js` and matching tests. Use the real candidate on the fixtures in step 1. | Require the DOM traces below. If the map is too costly trial an opt-in addon using the same runtime. Reject divergent semantics or a second binding engine. |
| 5. Prove delivery | Update `src/all.js`, handwritten declarations, `package.json` exports, `scripts/{build,build-cdn,check-size}.js`, `tests/scripts/build-cdn.test.js`, `tests/state-entry.test.js`, strict packed consumers and `e2e/`. Include migration examples, API docs, changelog, decision amendments, generated docs and the [artifact matrix](../../../AGENTS.md) with each relevant change. | Require all gates and a maintainer review of size, migration and evidence. If only correctness repairs survive, ship those separately under v2. |

## Acceptance matrix

These are proposed thresholds. No candidate has passed them.

| Case | Required observation |
|---|---|
| Source + derived | After `1 → 5` immediate double/plus are 10/11, then observer trace `[3,11]`. Inverse order gives `[3,6]`. Diamond `[4,10]`, 100-chain `[101,103]`. Test 1,000 depth on every target, stress 10,000 separately, report stack limits. A parity-preserving change skips the sink. Test NaN, ±0, branch switching, no reads and throwing getters. |
| Queue | Two stores `[3,5]`. Explicit and automatic sum 9 → 11 by outer return. No extra queued run. Test pending unrelated work, nested throw, after-await write, `0 → 1 → 0` yielding source `[0,0]` and effect `[0]`, a listener installed at 1, reentrant older key replacement, self-stop and the 101st wave. |
| Hooks and ownership | A wrapped draft edit stays edited. Test transforms, empty and stacked wrappers, dispose before flush, errors and reentry. Exercise 1,000 listeners and overflow, failed setup, duplicate stops, nested owner removal, computed error → equal success, indirect cycle and disposal during delivery. After 10,000 cold reads and mount/stop cycles with a long-lived source, active links, listeners and queue return to baseline without explicit computed disposal. |
| Cart and dashboard | Show subtotal, taxed total and validation in independent consumers. Inside the batch get 40 and 38.5. Verify one shared scan per demanded input version and one changed total delivery. Filter tea/coffee to tea/green tea. Keep count at 2 with no extra badge write. At 1k and 10k rows append, replace one item, change selection, sort, reverse, filter, clear. Check stable IDs, untouched DOM nodes, selection class writes, scroll and focus. Count actual scans and row updates. |
| Native HTML | Todo notices `[1,0,1]`. Click trace `[1,1,2,2]`. Repeat 100 swaps, retargets, nested scopes and unmounts. Test delayed response after stop, same-element move, double mount, ancestor replacement, bad handlers and cancellation before readiness. Verify number exponent/intermediate input, IME, caret, radio, checkbox, file controls untouched, keyboard submit, no-JS submission, strict CSP, no expressions, blocked keys and existing URL/attribute protections. |
| Delivery | Run `npm ci`, `npm run validate` and `npm run test:e2e`. Require full coverage and current lint, complexity, size and docs gates. Pack from each exact checkout. Smoke test ESM and classic script over HTTP, clean npm consumers, Node, worker, Deno and Bun. Check ES2020 and Chrome/Edge 80, Firefox 74, Safari 13.1 separately from modern Chromium/Firefox/WebKit. Mark any unavailable floor unverified. |

**Comparison protocol.** Extend [paired cases](../../../scripts/bench-compare.js) and [core cases](../../../scripts/bench-cases.js). Pin entry, package integrity, runtime, browser, OS, hardware, throttle, seeds and raw samples. Separate pure reads, observed/unobserved writes, 3,000-input stable and changing effects, fan-out, deep pulls, orphan churn and plugins from complete browser tasks. Compare graph behavior with standalone Preact, Alien and Vue. Record Solid 2's staged visibility separately. For HTML compare the same form, filters and swaps in vanilla, best v2, candidate, Alpine, Datastar and Preact plus native DOM. Include every adapter, template, listener and teardown. Provide identical local data and simulated responses, accessibility, stable keys and visible completion. Report unsupported semantics separately.

Measure cold load and warm updates separately. Start with five warmups and 30 interleaved paired samples per case across at least three fresh processes or contexts. Establish A/A noise, alternate order, wait through actual flush and next paint opportunity, record median, p95, spread, DOM writes, scans, listeners and post-GC retained heap trend. Investigate repeatable slowdowns above 5% outside noise. Block above 10% or sustained retention growth pending explicit review. Count unique requested files, raw/minified gzip and Brotli per response, cold requests and bundled consumer output. Keep [all budgets](../../../scripts/check-size.js) including addons and classic script. Never sum hypothetical deltas from detached engines.

**Major decision.** Require zero mirror keys or forwarding subscriptions for composed outputs, one host teardown per panel, fewer manually coordinated updates and less total authored HTML + JS than best v2 and vanilla in at least two complex fixtures, and no extra setup for a basic form. Count equally formatted, nonblank application lines and bytes including cleanup, plus independent synchronization points. Review a clean-room change such as adding a discount and a second badge. If the new contract cannot justify migrating timing, errors and ownership, publish no major on this basis.

**Open for sign-off.** Does draining unrelated pending work at batch exit fit embedded widgets? Is uncached cold evaluation acceptable? Can per-key revisions, error delivery and cleanup fit without a private CDN bridge? Does the optional DOM-free entry earn its maintenance cost? Record the answers and any budget exception with measurements before ratification.

## Separate Fry Labs checklist

Owner decision, independent of the technical gate. No new name or destination assumed.

- [ ] Confirm organization, repository, package scope, domains, maintainers, license attribution, access and recovery ownership. Inventory existing tags, public import URLs, docs links, consumers and support commitments.
- [ ] Choose whether package identity stays stable. Prepare old/new npm, native module, CDN, import-map and global examples. Verify one runtime per page and a pinned v2 fallback. Check storage keys and branding assumptions.
- [ ] Rehearse links and redirects, Pages base paths, examples, badges, issue links, generated agent docs and repository metadata in isolation. Verify branch protections, CI permissions, trusted publishing configuration and provenance with the intended owner.
- [ ] Assign rollback owners, preserve existing artifacts and verify old installs and links before any cutover. Distinguish migration notices from technical breaking changes. Obtain separate owner approval for transfers, renames, redirects, package actions, tags, deployment or announcements.
