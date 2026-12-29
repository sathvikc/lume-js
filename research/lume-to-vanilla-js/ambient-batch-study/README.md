# A private reactive owner can still share a scheduler

**Decision: do not replace the owner with a private microtask scheduler just because its state never escapes.** The public `batch()` operation can surround calls into another module and changes when that module's DOM becomes observable.

This is a generic independent fixture. Two actual ES modules export only `mount(root)` and `change(value)`; the host calls these functions but never accesses their private state. One owner uses the published Lume 2.8.0 state and binder. The other is a handwritten plain-value alternative, with no Proxy and a coalesced microtask update. Both have the same normal observable changes. The ordinary host keeps its own Lume store and invokes the owner within the shared public batch.

## Observed in actual Chromium 156

The values below are read synchronously from the real host/owner DOM at each checkpoint.

| Checkpoint | Ordinary Lume: host / owner | Private plain scheduler: host / owner |
| --- | --- | --- |
| Before ordinary microtask | 0 / 0 | 0 / 0 |
| After ordinary microtask | 0 / 2 | 0 / 2 |
| Inside nested batch | 0 / 2 | 0 / 2 |
| Immediately after outer batch | 3 / **4** | 3 / **2** |
| After batch microtask | 3 / 4 | 3 / 4 |
| Immediately after throwing batch | 5 / **5** | 5 / **4** |
| After throw microtask | 5 / 5 | 5 / 5 |

The plain alternative eventually reaches the same value, but synchronous observation disagrees at both batch exits. The thrown exception is caught in the same way in both arms. That is not equivalent behavior.

This follows the public [batch contract](../../../docs/api/core/batch.md) (the precise implementation tested is [Lume 2.8.0](https://www.npmjs.com/package/lume-js/v/2.8.0)). The scheduler is shared within an imported runtime instance, so separate state objects and separate modules do not prove scheduler independence.

## Compiler implication

For a mixed output that retains the ordinary library, an entry must either participate in the same supported batch behavior or have a complete caller/host graph proof that rules out ambient batching for its exposed commands. Checking only whether the owner's state identifier escapes is insufficient. A caller declaration is not a proof that later host changes will respect it. Prefer ordinary runtime when the boundary cannot be established.

This is a negative result about one handwritten candidate, not a universal impossibility result. It does not measure throughput, package size or memory; it does not assert lifecycle/disposal equivalence or prove another compiler strategy. No runtime, library API, application or release changes.

## Replay

[Probe source](ambient-batch-probe.mjs), [raw receipt](ambient-batch-result.json). Use the same pinned Node/npm/Chromium and disposable `permutation-study` directory from the [search permutation study](../search-permutation-study/README.md). The probe asserts the exact installed published bundle SHA-256 and package version. Copy this self-contained probe into that directory and run:

~~~sh
cp research-base/research/lume-to-vanilla-js/ambient-batch-study/ambient-batch-probe.mjs permutation-study/
(cd permutation-study && node ambient-batch-probe.mjs)
~~~
