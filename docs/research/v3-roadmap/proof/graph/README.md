# Research-only reactive graph feasibility proof

See the [decision proposal](../../README.md) and [additional controls](../../proof/README.md) for the stronger v2 comparison, browser results and release gates.

**This is a candidate semantics experiment, not the v3 engine, a release, or a compatibility result.** The graph mock is deliberately tiny and not shipped, built into any package, or imported from application code. All files run explicitly, outside normal unit-test discovery.

## Reproduce the actual observations

Build the exact [v2.7.0-metadata baseline](https://github.com/sathvikc/lume-js/tree/d03d08b05336e83635b9eafefc8f39daddde182f). Tested Node 24.24.0/npm 11.21.3. Use the checked-in baseline lockfile, not a registry version which may represent a different commit. From that checkout:

```sh
npm ci --ignore-scripts --no-audit --no-fund
npm run build
npm pack --ignore-scripts --pack-destination /absolute/path/to/proof/graph
```

The resulting local file is `lume-js-2.7.0.tgz`; observed SHA-256 `767846094316917b7b9d31325758992142a25e4e99b7d9a571d0d360e854065c`. The tarball itself is intentionally omitted from version control. In this proof directory:

```sh
npm ci --ignore-scripts --no-audit --no-fund
node baseline.mjs
node conformance.mjs
```

The actual observed stdout is [baseline.json](baseline.json) and [candidate.json](candidate.json). Assertions pass before stdout is saved; real Node queueMicrotask and one event-loop turn (setTimeout 0) to allow microtasks to settle. No simulated queue. Baseline imports from the packed public ESM exports, including confirming root and state subpath share the same state implementation. Candidate imports only the standalone research mock. No framework benchmarks, browser test, latency, heap-retention or runtime-size comparison was attempted; the two engines implement deliberately different semantics, so raw throughput ranking would be misleading.

## What the tests actually demonstrate

| Workload | Packed 2.7.0 baseline | Research mock |
| --- | --- | --- |
| Source x=1, twice=x*2, plus=twice+1, set x=5 | Immediate twice/plus 2/3; after microtask 10/3; effect of twice stayed [2] | Immediate 10/11; observer of plus still [3] until commit then [3,11]; observer of twice [2,10]; lazy creation performs zero derivations |
| Effect first, then computed; set x=3 | Mixed read [3,4], no rerun after computed refresh | Coherent mixed read [3,6] |
| Two stores, initial sum 3, same-task writes to sum 5 | [3,5,5] | [3,5] (state + optional primitive cell on one graph) |
| Nested sync batch to sum 9 | one extra auto-effect run; explicit-deps effect asynchronous | one extra auto-effect run; fresh inner derived/source reads, no callback until outer batch completes |
| Same-key write then return to old value before flush | Not tested here | no observer rerun; this is state semantics, not event logging |
| Throw in batch callback | Not tested here | commitments made before throw remain, flush on exit; no rollback |
| A diamond plus 100-level computed chain | Chaining limitation above | diamond emits [4,10]; chain emits [101,103] |
| Dynamic deps, then zero-read run | Not compared here | previous inactive branches do not rerun effect; zero-read clears all tracked edges |
| Equality-stable parity / NaN and signed zero | Not compared here | unchanged parity and NaN suppress observer work; 0→-0 observed |
| Stop once queued | already works | works; numeric edge count returns to zero in explicit dispose fixtures |
| Same callback subscribed twice, dispose first twice | both registrations removed (only two initial calls) | Subscribe API deliberately not implemented; this particular migration/patch remains open |
| Initial and later effect throws | Not reproduced here | initial setup unwinds; unrelated effects continue after queued throw |
| Derived failure, later recovery, computed cycle, computation writes | Not compared here | throws instead of presenting a stale successful value; test recovery, cycle and write rejection |
| Reentrant effect write | Not compared here | subsequent observer sees live coherent values; bounded observer ping-pong test stopped at 101 total runs (initial + 100 waves) and reported limit |
| Manual untracked read | Not compared here | reads excluded from dependency collection; not evidence of plugin integration |

## Concrete developer-workflow comparison

Both cart fixtures start with 20 in items and 10% tax, then set 40 in items and 5 coupon. Correct final total is 38.5.

The v2 workaround deliberately uses a separate mutable mirror and subscription to make subtotal available to tracked dependent computations:

```js
const mirror = state({ subtotal: 0 })
const subtotal = computed(() => cart.items.reduce((n, i) => n + i.quantity * i.price, 0))
const offSubtotal = subtotal.subscribe(value => { mirror.subtotal = value })
const total = computed(() => Math.max(0, mirror.subtotal - settings.coupon) * (1 + settings.taxRate))
const offTotal = total.subscribe(value => show(value))
```

Candidate (only works with the graph mock, not existing Lume):

```js
const subtotal = computed(() => cart.items.reduce((n, i) => n + i.quantity * i.price, 0))
const total = computed(() => Math.max(0, subtotal.value - settings.coupon) * (1 + settings.taxRate))
const stop = effect(() => show(total.value))
```

Actual baseline cart inside batch was subtotal=20, total=22, and settled subtotal=40,total=38.5. Candidate inside batch and settled reads were both subtotal=40,total=38.5. Both emitted the same observed total sequence [22,38.5]. Source declarations, quantity calculation, array replacement and final observer semantics remain equivalent. The candidate removes one mirrored derived mutable key, one forwarding subscription, and one teardown handle (v2 two unsubscribes + two computed disposers; candidate one effect disposer + two computed disposers). It does not demonstrate fewer DOM mutations or lower total payload. Filter fixture similarly removes one mirrored array and forwarding subscription; visible list is fresh inside transaction; unchanged count does not rerun its observer, and changed row content triggers the visible observer once. Baseline filter's final count and visible names matched the candidate. User-facing HTML can remain structurally the same, but a read-only derived binding adapter, write rejection and binding-owner cleanup are unproven and must be designed/tested with actual DOM. Do not count the mock's graph factory or handwave an equivalent binding API as free.

## Proposed contract and tradeoffs

- One explicit graph context: shallow Proxy property façade and optional cell feed common source nodes. Reads are immediate, lazy computed refresh occurs on read, no extra eager recomputation merely because it was created. The mock tracks via per-node Map of delivered values and Set of observers; invalidation walks reachable downstream nodes; observers deduped in a microtask queue. At drain, compare dependency values via Object.is to avoid redundant equal-output renders. This is a clarity-first experiment: an edge object/list per relation, traversal cost, caching/throw semantics, and snapshot checks may be too costly. Measure equivalent alternatives (version stamps, incremental dependency lists, eager topological wave) rather than copying this representation.
- Explicit batch is nested and sync, drains pending work at outer exit even on callback error. No cross-await transaction promised. Reentrant observer writes are processed as further waves with live coherent reads, not isolation of a start-of-transaction snapshot; ordered global effects/events and cross-graph mixing require additional design.
- Pure synchronous computed, no mutations while computing. Failed read throws and retries rather than pretending prior value is current; caching/error identity policy not finalized. Initial effect setup throws and disconnects, subsequent observer errors isolated. Dynamic stale dependencies swept after each run, including zero-read.
- Explicit disposal required. The mock does **not** automatically detach upstream edges when the last listener leaves a computed, nor fully define disposing a computed while active consumers exist. This is a known retention/public-contract gap. A direct-read computed may retain subscriptions until explicit dispose. Numeric edge count after fixture teardown is only a local invariant, not GC or browser-memory proof.
- Mock state shallow-copies enumerable own properties, unlike the v2 caller-owned raw object. No validated behavior for source alias/repeated wrapping, shape tracking, deletion, membership, descriptors, prototypes, symbols, frozen/nonextensible objects or arrays/maps as state. No subscriber callbacks, explicit-deps compatibility, old-value/event streams, watcher API, plugin interception, handler teardown, DOM bindings, scopes/nested effect ownership, types/TS or multi-copy behavior. No module build, native-signal adapter, actual framework integration, SSR, browser or cross-runtime target tests. Public API names are only fixtures.

## Decision gate, not an implementation plan by fiat

The actual packed traces support a change to unified composable derivations, current-on-read computed, coalesced commit and explicit ownership contracts. They do not prove the mock representation is suitable. The current complete built gzip figures were independently reproduced (state-only 1.44 KiB, core+DOM 2.98 KiB, addons 5.74 KiB, handlers 1.29 KiB, global 8.34 KiB); existing core limit 3.00 KiB is nearly full. No mock size estimate should be added to those numbers because it lacks significant functionality. Next choose the graph kernel after algorithm comparison and conformance, including automatic release/observer ownership, duplicate subscriptions, plugin and explicit-deps semantics, reentrant edge cases, shared runtime entry, mixed-copy and browser floor. Implement DOM proof only after contract, then measure complete payload/reachable graph, memory stabilization and actual browser workflow against exact pinned baseline and equivalent peers. If compact coherent design cannot meet measured no-build payload and regression gates, prefer narrow v2 fixes or optional entry rather than mandate new primitives or rewrite DOM.

This proof was executed entirely in a scratch consumer; neither the package source/version nor root build/test discovery has been modified.
