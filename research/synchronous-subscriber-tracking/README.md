# Auto-tracked effect and synchronous subscribers

## Reproduction

On Lume.js 2.8.0 (release commit `d1cb63c7f87ffd583a1b8b721a8ca17cc2271cfd`), writing a new array from an auto-tracked effect within `batch()` can re-trigger that effect if a synchronous subscriber reads the array. The effect itself reads only `query` directly; its nested subscriber reads `items`. The developer's intended dependency is only `query`.

The observed initial and changed-query runs each hit the 100-pass guard, even though the final items value is correct. An explicit watched source key produces the intended result with only two deliveries. See [repro.mjs](repro.mjs) and [observed.json](observed.json).

Replay with Node 24.24.0:

```sh
npm pack lume-js@2.8.0 --ignore-scripts
sha256sum lume-js-2.8.0.tgz
# b2b36dfae0f9d81d4550f99f267563a769c4125e6879503f3c3875e1feec8429
tar -xzf lume-js-2.8.0.tgz
node repro.mjs package/dist/lume.global.js
```

The script checks the exact official bundle SHA256 and asserts both cases. No DOM, dependency installation or runtime patch is necessary.

## Expected versus observed

| Case | Intended runs | Observed runs | Subscriber reads | Guard errors |
| --- | ---: | ---: | ---: | ---: |
| Auto-tracked effect | 2 | 200 | 201 | 2 |
| Explicit query watch | 2 | 2 | 3 | 0 |

The intended count describes application intent, not a promise of the current auto-tracking contract. [effect()](../../docs/api/core/effect.md#tracking-reads) tracks every store key read while its function runs; [batch()](../../docs/api/core/batch.md#what-it-guarantees) delivers subscribers synchronously before returning. Therefore a nested synchronous subscriber read can fall inside the active read-observer scope. That is consistent with a broad reading of the documented behavior. This is a composition hazard, not a demonstrated violation of a specified guarantee.

## Recommended handling

For an explicitly known source key, use [watch()](../../docs/api/addons/watch.md) as in the reproduction. For multiple explicit keys, consider the documented dependencies form of effect instead (its scheduling differs; not measured here).

For a future library decision, document the nested-subscriber tracking boundary explicitly. If subscribers are intended to be isolation boundaries, evaluate suppressing inherited tracking during subscriber dispatch while still allowing nested effects to track their own reads; test direct synchronous reads, nested effects, computed, batch cascades and subscriber composition before any change. That would change behavior for callers relying on those reads and is not proposed as an unreviewed patch. No source, version or release changes are included here.
