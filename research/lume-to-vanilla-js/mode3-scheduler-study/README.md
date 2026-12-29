# Mode 3: a private plain record still needs the same scheduler

**Decision: do not ship a Proxy-backed pulse bridge as a proxy-free optimization.** It can preserve a narrow write-only owner's observable batching using documented APIs, but it still creates a Proxy, adds code, and fails important reactive semantics. The fully plain microtask alternative does not join public Lume batches at all.

This study uses an independent generic owner with three primitive values, a separate host store, native DOM binding and an ordinary module lifecycle. The host calls owner functions; it never receives the owner's state object. Published Lume 2.8.0 core is pinned by SHA-256 `28478b667417353293a9f3a9feb96775899e8be3550abe85ebc6dc7291823f0d`.

## The public API boundary

- `state()` allocates a Proxy. Its write trap schedules work. The [state contract](../../../docs/api/core/state.md) explicitly says raw input-object writes do not notify. A real batch containing a raw write changes the read value, but invokes neither subscribers nor a registered before-flush hook. A raw read invokes no read observer.
- `$beforeFlush(fn)` registers a hook for a scheduled flush, not a way to schedule a new owner.
- `withReadObserver()` observes reactive reads; it exposes no public write/scheduler registration. The auto-effect needs the correct per-key subscription, not just a callback to run eventually.
- `effect(fn, deps)` with explicit deps uses a separate microtask. Actual control: after public batch returns, auto-effect has run for the changed state, while explicit-deps effect has not; after the next microtask both have run.
- `batch(fn)` is publicly synchronous for state writes. There is no documented public scheduler-owner registration. The source seam `enqueueIfBatching(flushStep)` is internal. A source export wildcard does not make it a supported public scheduler contract. We did not call or expose it.

These facts agree with the library's [ratified scheduling decision](../../../docs/design/design-decisions.md): scheduling belongs to the write engine, not a plugin or global configurable scheduler. We do not assert every conceivable approach using arbitrary JS is impossible; we found no documented way to register a completely non-Proxy owner with that same scheduler.

## Actual browser comparison

Three independent ordinary runs, three pulse-bridge runs, two fully plain runs in Chromium 156, 19 checkpoints each. The pulse bridge stores data in ordinary private primitives and uses a tiny separate `state({epoch:0})` as a scheduled wake-up via its public subscriber. The plain version uses its own microtask instead; its module still calls the public batch function for the intentional reentrant case, so this does not establish standalone output. Both are handwritten comparison fixtures, not compiler output.

| Observed behavior | Ordinary state | Public pulse bridge | Plain microtask owner |
| --- | --- | --- | --- |
| After outer batch | host 4, owner amount 5, new label | same | host 4, stale owner amount 2/old label |
| After throwing batch | host 6, owner amount 7, cascading label delivered | same | host 6, stale amount and label |
| Host-subscriber batch wave | final host label visible synchronously | same | label delivered later |
| Normal changes, reads inside batch, pending unchanged write, cascading callback/batch, programmatic native click(), timer, stop with pending update | recorded | same bounded traces | eventual values often agree, but exit observations and callback timing differ |

All ordinary/bridge values and callback deliveries matched across the controlled write-only checkpoints. Focus on the enabled button survives a text update. **Transient focus on the disabled button is not a parity claim:** during the reentrant callback disabling it, ordinary retained focus in 1/3 samples and bridge in 2/3; the two plain runs split too. Even ordinary A/A varied. After two animation frames all eight runs had lost focus. Initial single-run checks also varied on rerun. The raw receipt preserves this field; only that explicitly noted transient sample is removed from the write-only trace assertion. No generalized timing or focus guarantee.

## Why the public bridge is still a no-go

Additional actual controls deliberately challenge the bounded happy path:

| Control | Ordinary | Bridge |
| --- | --- | --- |
| Auto-effect reads amount through owner function, then owner changes | Re-runs with new amount | Misses update: plain read does not register dependency |
| Coarse pulse-read workaround, unrelated label changes | No extra amount effect | Re-runs unnecessarily |
| Amount subscriber throws in a batch before a label change | Error contained; label still becomes “survives” | Error contained but drained label update is lost; remains “ready” |

The coarse variant reads the pulse to establish an effect dependency, but every field shares that dependency. A per-key reactive mirror could restore more precise tracking while recreating the original store's Proxy path. Adding per-key delivery and error containment to the pulse version likewise duplicates state-engine semantics rather than eliminating them. We intentionally did not keep tuning this comparison into another reactive runtime.

Separate count-only browser instrumentations intercept actual Proxy construction/traps; these are not performance runs:

| Fixed owner workload | Ordinary | Bridge | Plain |
| --- | ---: | ---: | ---: |
| Allocated owner Proxies | 1 | 1 | 0 |
| 10 changed writes, set traps | 10 | 10 | 0 |
| 10 same-value writes, set traps | 10 | 0 | 0 |
| 10 private reads, get traps | 10 | 0 | 0 |
| 10 changed writes in batch, set traps | 10 | 10 | 0 |
| Owner minified raw / gzip-6 bytes | 725 / 441 | 1042 / 576 | 1009 / 551 |

The bridge avoids some read and same-value-write traps, but not changed-write traps or the owner Proxy. Its specific handwritten owner adds 317 raw / 135 gzip bytes (the same core runtime is retained) and duplicates scheduling/delivery code. Counts are not elapsed time, memory, total work or a general bundle result. The plain owner has no Proxy but fails observable behavior.

## Smallest design direction to investigate for v3

Keep public author-written state() and ordinary JS/HTML as they are. No new mandatory syntax, compulsory signals, global scheduler setter, or implicit import-order-dependent hook.

For optional compiled fixed-key ownership, consider reusing the **same core record/scheduler engine**, with the existing Proxy wrapper for ordinary state and a narrow direct read/write boundary for compiler-owned records. The minimum useful boundary would let a proven owner schedule its stable notification step in the same runtime-instance batching/microtask engine, preserve per-key subscriptions and read tracking (if exposed), error containment, reentrant wave ordering, cross-store effect dedupe and disposal. For a write-only DOM region it may be smaller, but if callers can read it in a reactive effect, the actual per-key read contract matters too. Exposing only an internal enqueue function or batch-depth query is not sufficient to preserve all of these semantics.

This is a **design constraint**, not a shipping signature, implementation or v3 approval. The same instance matters: independently bundling a second scheduler would repeat the ambient-batch problem. The optional compiler should emit direct accesses only for a proved closed region; otherwise it retains the normal state engine or refuses standalone output. Ordinary no-build workflows remain unchanged. A whole-runtime-free host could separately prove its complete scheduling graph before emitting native code.

Next meaningful design gate: establish the smallest shared-engine extraction and test its semantics on a real previously characterized adopter in a separate experiment before deciding whether the public/compiler boundary is worthwhile. This negative evidence does not justify building another small scheduler or changing the library now.

## Replay

[Generic probe](mode3-scheduler-probe.mjs), [raw JSON receipt](mode3-scheduler-result.json.gz). Use the existing pinned disposable [search permutation replay](../search-permutation-study/README.md) with the exact published Lume2.8 package, Playwright and Chrome156. No user source, real external network, private data or app deployment is involved.

~~~sh
cp research-base/research/lume-to-vanilla-js/mode3-scheduler-study/mode3-scheduler-probe.mjs permutation-study/
(cd permutation-study && node mode3-scheduler-probe.mjs > mode3-scheduler-result.json)
~~~

Node 24.24.0; Chromium 156.0.8078.4; identical esbuild 0.27.0 minification for the owner-byte control. Expected console errors in the deliberate throwing-callback test are recorded, with no uncaught errors. Browser blur timing can vary; the replay asserts the other bounded state/callback traces and records the transient focus field separately.
