# Lume.js v3 — architecture audit and decision candidates

See the [decision proposal](README.md) and [additional controls](proof/README.md) for the stronger v2 comparison, browser results and release gates.

**Research checkpoint; not yet a chosen implementation or release.** Base [d03d08b](https://github.com/sathvikc/lume-js/commit/d03d08b05336e83635b9eafefc8f39daddde182f), inspected December 23, 2026. Base package metadata is 2.7.0; this audit does not attest to publication. No code, package, version or deployment changes.

## Executive conclusion

Use a major release only if it introduces a coherent semantic upgrade: **a composable, DOM-free reactive graph with reliable derived values, deterministic transaction scheduling and explicitly owned effects/bindings, while preserving ordinary JavaScript object access and standards-based HTML.** The opportunity is not replacing Proxy because signals are fashionable. Proxy is the interface for reading/writing an object; a dependency graph governs what mutations invalidate. They can coexist.

The observed fundamental gap is that computed values are currently a separate eager subscriber mechanism, cannot participate in tracked effects or other computed values, and require copying derived values back into state or hand-wiring subscriptions. A unified graph can solve derived composition, ordering, predictable transactions, optional primitive cells and ownership. These warrant reevaluating observable contracts; a cosmetic namespace change and individual patch fixes do not.

Keep source-first HTML, state({count:0}), native data-* and <template>, direct CDN/ESM/script loading, no runtime dependencies or VDOM/compiler/router, and measured size budgets. Do not make deep observation or signals mandatory.

## Verified source baseline

| Entry | Documented gzip / enforced budget |
|---|---:|
| DOM-free state | 1.44 / 1.75 KiB |
| Core + DOM | 2.98 / 3.00 KiB |
| Addons | 5.74 / 6.00 KiB |
| Handlers | 1.29 / 2.00 KiB |
| Classic script all-in | 8.34 / 8.50 KiB |

These are committed [metrics](../../metrics.json), not fresh build output. They report 624 tests. Full suite was not rerun here. Runtime ES2020 / documented Chrome/Edge 80, Firefox 74, Safari 13.1; package dev engine >=20.19. Preserve tested runtime floor independently from build tools; measure complete reachable module graph, not isolated chunks. [Size check](../../../scripts/check-size.js).

- [state](../../../src/core/state.js): shallow Proxy over caller-owned mutable object; Object.is gate; per-key listeners; per-store microtask pending notifications/effects; shared brand; 1000 subscribers per key cap and 100-pass loop ceiling. No-observer fast path skips pending map/scheduling. Only get/set traps: enumeration, membership, delete/descriptor tracking absent. Nested stores explicitly wrapped; arrays replaced. $ methods written onto raw object, not hidden registry. Read-observer scopes sync only and one module instance, multi-observer safe.
- [effect](../../../src/core/effect.js): generation-stamped per-effect dependency records, persistent subscriptions avoid allocation on stable reads. Explicit dependencies use $subscribe and separate microtask queue. Initial run synchronous, zero-read or thrown-error runs deliberately keep earlier subscriptions. Stopped effects cannot resurrect.
- [batch](../../../src/core/batch.js): synchronous explicit cross-store transaction, drains state flush steps and dedupes auto effects per wave. Explicit-deps effects are asynchronous even after batch by design. Nested batch, partial commit on throw, async writes outside transaction.
- [computed](../../../src/addons/computed.js): eager auto effect caches derived value, updates after source flush, getter does not track, independent subscribe/dispose. [watch](../../../src/addons/watch.js) wraps key subscription with previous delivered value and configurable initial call.
- [bindDom](../../../src/core/bindDom.js): delegated root input listener; per-leaf subscriptions; reactive ancestor replacement relinks nested paths, plain arrays/objects step through to reactive leaf owner. Native text/property writes; number uses valueAsNumber. data-bind-scope boundaries; root itself never matched. [bindLive](../../../src/addons/bindLive.js) has one MutationObserver and per-element cleanup map for swaps/morphs.
- [repeat](../../../src/addons/repeat.js): keyed DOM ownership, row reuse/create/update/remove lifecycle, focus/scroll preservation; immutable arrays, one-way template snapshots and generic subscription sources. Same-reference-and-index rows skip update. Not a DOM reconciler/deep reactive item store.
- [withPlugins](../../../src/addons/withPlugins.js): wrapper Proxy intercepts get/set and beforeFlush bridge with separate pending Map. [on](../../../src/handlers/on.js) replaces listener on value change but no handler teardown contract.
- [Types](../../../src/state.d.ts): generic key-typed subscriptions but state<T extends object> admits arrays/nonplain types that runtime rejects or handles differently. withReadObserver keys typed string though runtime supports symbols. [DOM types](../../../src/index.d.ts): generic HTMLElement/ReactiveState<any>, explicit dependency tuple string keys, optional typed alias; Handler.apply returns void. [Computed types](../../../src/addons/index.d.ts) T|undefined on error. Plain HTML paths cannot be statically checked by TypeScript alone; optional editor/checker, not mandatory compiler.
- [Vision](../../design/VISION.md) and [design decisions](../../design/design-decisions.md) consciously reject magic deep tracking, mandatory getter/setter signals, global pluggable scheduler and components/router. A shared reactive graph need not be a last-writer-wins user-configurable global scheduler or framework.

### Prior audits already addressed

[Changelog](../../../CHANGELOG.md) and exact source/tests show 2.6.1 fixed live-input retarget/removal, numeric intermediate/exponent inputs, computed subscriber error isolation, stopped-effect resurrection, repeat computed double initial updates, state unsubscribe handle idempotence, stale subscriber snapshots, nested observer reentry. 2.6.2 capped cross-store ping-pong, 2.7.0 improves ARIA, declarations and global bindLive. Do not market these as missing. Mixed-CDN caveat now documented. Inspected test suites: [state](../../../tests/core/state.test.js), [effect](../../../tests/core/effect.test.js), [batch](../../../tests/core/batch.test.js), [computed](../../../tests/addons/computed.test.js), [repeat](../../../tests/addons/repeat.test.js), [bindLive](../../../tests/addons/bindLive.test.js), [withPlugins](../../../tests/addons/withPlugins.test.js). Tests intentionally assert immutable list updates, dependency sweeps, explicit timing, stop/error semantics. Treat intentional change separately from defect.

## Baseline observations

**Follow-up evidence:** [packed baseline and research-only graph proof](proof/graph/README.md) now reproduces A/B and the teardown cases through real public ESM entries and Node's native microtask queue. The mock demonstrates coherent chained/combined reads, lazy derivation, once-per-commit observer effects and the synthetic cart/filter workflows, with known production gaps. [Actual baseline traces](proof/graph/baseline.json) and [candidate traces](proof/graph/candidate.json) are retained. This is not a runtime or package change and does not select the mock algorithm for production.

Executed exact source in isolated V8 JavaScript evaluation, stripping only ESM import/export statements, assembling original functions and using Promise.resolve().then(fn) as queueMicrotask substitute because evaluator lacks queueMicrotask. No actual Node/browser package, timings or allocation claims. Replicate in packed consumer with native queueMicrotask. Source/docs corroborate central semantics.

### A. Derived composition and freshness — major opportunity

    const s = state({ x: 1 });
    const twice = computed(() => s.x * 2);
    const plus = computed(() => twice.value + 1);
    const seen = [];
    effect(() => seen.push(twice.value));
    s.x = 5;
    // Before source flush: twice=2, plus=3, seen=[2]
    await Promise.resolve();
    // Observed: twice=10, plus=3, seen=[2]

Documented in [computed API](../../api/addons/computed.md) and [choosing primitives](../../guides/choosing-reactive-primitives.md), not a surprise regression. In a second probe, effect registered before computed read both source and computed and saw [3,4] after writing 3 although twice should be 6; never reran for computed update. Current recipe writes derived into store or subscribes manually. Real use cases: cart subtotal/tax/total, filters and sorted lists, validating prices, reusable application utilities/DOM-free code. Tracked computed nodes, fresh derived reads and equality-aware propagation could remove duplicate derived state and stale snapshots.

### B. Transaction timing differs — major candidate

    const a = state({ x: 1 }), b = state({ x: 2 });
    const seen = [];
    effect(() => seen.push(a.x + b.x));
    a.x=2; b.x=3;
    await Promise.resolve();
    // Observed [3,5,5], not [3,5]

Intentional per-state default. Sync batch groups both into one auto effect, but explicit-deps effects run later (documented [batch API](../../api/core/batch.md); source probe confirmed). Default cross-store transaction could yield efficient predictable propagation; behavior-changing, not inherently bug. Define pending writes, nested batches, writes in observers/errors, independent contexts; event logs needing every transition require distinct policy.

### C. Ownership/lifecycle — major contract opportunity; patch candidates

- Initial throwing effect retains dependencies and throws before providing disposer (source counter reached 2 after second write; [effect API](../../api/core/effect.md) explicitly documents). Immediate throwing $subscribe also stays installed (two calls in probe). Setup should unwind or return a handle; unify transactional setup and idempotent disposal. Independently fixable.
- Computed duplicate same callback registration: disposing first twice removed both (counter stayed at two immediate invocations after source write). State already correct; patch candidate.
- on() listeners stay attached on existing nodes after unbind/removing live handler attribute, as documented [on API](../../api/handlers/on.md) / [bindLive API](../../api/addons/bindLive.md). Handler.apply cannot express teardown. Need binding-owned lifecycle; old void handlers compatible; attach/update/remove and cleanup ownership explicit. Source evidence, no browser reproduction.
- withPlugins false dependency explicitly planned for 3.0 [API](../../api/addons/withPlugins.md): effect(()=>wrapped.draft=raw.query.toUpperCase()) observes draft through setter's old-value read. Probe setting draft to 'my edit' then flushing restored 'ABC'. Use untracked write seam or explicit untrack. Define onGet/read semantics, onNotify actual committed writes, disposal/error containment.
- Rewrapping same raw object overwrites meta methods used by first proxy; first proxy subscriber missed its own later write in probe. Define repeated wrapping identity/error/documented separate copies; test ownership, raw alias, reserved keys, symbols, frozen/sealed/nonextensible, classes and arrays. Do not claim broad invariant proof.

### D. Nested collection/shape friction — optional research

Object.keys effect did not rerun on added key; deleting key did not rerun. Raw meta methods enumerable. Root arrays rejected; nested mutable arrays not observed (intentional docs/test). Deep wrapping could reduce copies but complicates identity, aliases, equality, Maps/Sets, DOM objects, serialization and costs. No unconditional deep tracking. Explore explicit optional list/record primitive only if real filter/dashboard/form/ledger workload demonstrates benefit; precise iteration and key semantics, stable item identity, path and DOM update proof.

## Ranked options (pending independent evaluation)

1. **Retain shallow Proxy facade, use fine-grained coherent internal graph.** Lazily create nodes for observed values; immediate source reads/writes; invalidate and lazily evaluate derived values when needed/watched; tracked computed.value coherent on access; schedule observers once per transaction/wave; native DOM subscriptions consume same graph. Compatibility seam for withReadObserver; no global user-set scheduler. Expose DOM-free computed/effect/watch/untrack via a separately measured reactivity entry if useful. Define pure derived contract, cycles, writes in derived, lazy vs eager, cached failure policy, immediate subscribe and disposal. Preserve stable generation tracking/fast path if useful; don't blindly adopt intrusive edges without benchmarks. Maintain named imports and HTML bindings. Migration explicitly covers fresh reads/default cross-store coalescing, explicit-deps sync batch, zero-read sweep, rewrap and error policy.
2. **Optional primitive cell/signal on same graph.** One mutable value can be passed around without object solely for one field; use .value or get/set after measured prototype, interoperable with state/effect/computed/subscribe, not separate engine. Preserve normal object UX. No mandatory new API or claims of Proxy overhead savings without like-for-like proof. TC39 [Signals proposal](https://github.com/tc39/proposal-signals) models lazy computed and tracked cells and intentionally leaves scheduling/ownership to libraries; currently [Stage 1 list](https://github.com/tc39/proposals/blob/main/stage-1-proposals.md) as checked Dec23. No mandatory native Signal/polyfill or assumption of final spec; consider future adapter.
3. **Owned DOM/extension lifetimes atop graph.** Explicit mount/bind scope or cleanup-capable Handler contract covers stop, rebinding/morph, nested scopes, repeat rows, custom event/timer disposal, setup exceptions and AbortSignal where supported. Existing cleanupGroup may suffice for simple cases; avoid whole-app observer or UI framework. Valuable for repeated htmx/Turbo fragments, embedded widgets and server HTML. Static bindDom simple path should not pay optional scope complexity. Alone may be minor/patch; combined with deliberate new semantics warrants major evaluation.

Reject/defer default deep proxy/magic nested mutation; mandatory signal getter/setters (breaks dot/HTML/plugin ergonomics, no measured end-to-end improvement); pure EventTarget bus (cannot model dependency/lazy derived graph without rebuilding it); static descriptors/lenses (cannot track arbitrary direct assignment/shape; potentially optional hot path); compiler/VDOM/CTA components/router, worker magic/global hidden cross-realm registry, global plugin scheduler injection.

## Experiments and decision gates

**G0 baseline:** Build and pack exact baseline. Existing unit/browser/typing/size/complexity checks and original release vs current main; execute repros with real Node/browser. Define compatibility matrix for documented behavior vs defects. Fresh no-build consumer and split npm/CDN/global paths.

**G1 correctness:** 100-level linear/diamond graph, mixed source/derived reads with inverse registration order, equality-stable derived suppresses unnecessary downstream, dynamic dependencies, zero-read/error/setup cleanup, cycles bounded, same-key multiple writes/reversion, cross-store default dedupe, both effect modes under batch, nested transactions/reentrant writes/errors and unsubscribe while delivering, cancel before queued run, repeated store identities, plugin write no hidden read, handler cleanup and reattach. Trace expected events first. Test auto/explicit two-way subscriptions with no DOM; real packed ESM/CDN/global/browser, Node/Deno/Bun/worker if supported. No unresolved correctness regressions except documented intentional changes.

**G2 measurable real benefit:** Extend [paired A/B benchmark](../../../scripts/bench-compare.js) and [core benchmark](../../../scripts/bench-core.js) for identical output/work and run counts. Warmups, interleaved repeated median/p95/variance, A/A noise, actual Chromium/Firefox/WebKit vs jsdom (not absolute browser throughput). No timing claims from source evaluation. Hot observed/unobserved reads/writes; wide dependencies, 1000 effects, 1k/10k graph chain/diamond, cross-store transactions/plugin overhead. 1k/10k rows append/single update/reorder/clear and stable identity; input caret/IME/number/file/radio, repeated swaps/unmount/abort; memory retained after warmup/GC, edge/listener counts in instrumented builds, no promise of GC determinism. Target materially fewer redundant runs in composable workflows, no repeatable >5–10% regression beyond current A/A noise in baseline operations without explicit tradeoff, listener counts return to baseline, retention plateau. Compare equivalent semantics, not arbitrary ops/s ranks.

**G3 size/DX:** 3KiB core budget effectively full. Optional reactivity entry or replace existing costs, report exact full reachable gz/Brotli payload for state-only, browser core, graph, addons, handlers, all-in and no-build consumer. Keep zero dependencies, standard script/ESM HTML and existing browser floor; deliberate budget increase only for demonstrated value. Current lume-js/state excludes effect/computed; new DOM-free entry strict TS without lib.dom, no accidental DOM imports. Test generic inference, symbols, optional path checking outside runtime, no mandatory JSX. Document migration for derived freshness, effect timing/errors, plugin hooks/undefined sentinel, ownership teardown, cross-copy module warnings (brand alone is not interoperability), keep old simple examples working.

**G4 adoption proof:** Three synthetic fixtures: minimal no-build form/counter, complex derived cart/filter/list, server HTML replacement with live binding and cleanup. Include Lume.js docs widgets and standalone consumer with no employer/customer data. Compare LOC, ergonomics, correctness, bytes, latency and teardown. Independently reviewed design + evidence + migration required before source changes and versioning.

## Open next questions

- Compare coherent graph/cells and lifecycle against actual modern peers (Alpine, Preact Signals, Vue reactivity, Solid, MobX, Lit, native DOM/Web Components/htmx) and user needs. Avoid unnecessary feature parity.
- Choose lazy freshness + microtask commit vs eager topological waves. Preserve precise semantics for transaction/error/cycle/equality/dynamic tracking. Decide public optional signal shape after proof.
- Quantify ownership scope vs current cleanup group + cleanup-capable Handler. Clarify onGet/notify/no-value sentinel and plugin disposal.
- Measure explicit collection path benefits without mandatory deep proxies.
- Choose compatibility/migration only after prototype and independent review. Research-only branch, no implementation/version bump, no rename/transfer/publish.
