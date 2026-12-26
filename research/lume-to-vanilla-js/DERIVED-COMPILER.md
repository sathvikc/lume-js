# Fixed computed state bridges

This third research phase specializes one derived-state pattern. It is not general computed/effect compilation. The ordinary tree-shaken bundle is still the production recommendation for full applications.

The source of truth is [Lume 2.8.0 computed](https://github.com/sathvikc/lume-js/blob/d1cb63c7f87ffd583a1b8b721a8ca17cc2271cfd/src/addons/computed.js), [effect](https://github.com/sathvikc/lume-js/blob/d1cb63c7f87ffd583a1b8b721a8ca17cc2271cfd/src/core/effect.js), [state](https://github.com/sathvikc/lume-js/blob/d1cb63c7f87ffd583a1b8b721a8ca17cc2271cfd/src/core/state.js) and the [computed documentation](https://github.com/sathvikc/lume-js/blob/d1cb63c7f87ffd583a1b8b721a8ca17cc2271cfd/docs/api/addons/computed.md). Actual computed examples use subscriptions; After Bills also makes substantial use of dynamic watch/effect and repeat. This synthetic form is representative of a useful small calculation, not a port of that app or an adoption-count study.

## Supported contract

Use the existing static-island and [native form](FORM-COMPILER.md) contract, plus an exact computed import and paired declaration/subscription before binding:

```js
import { state, bindDom } from 'lume-js';
import { computed } from 'lume-js/addons';

export function mount(root) {
  const ui = state({ qty: 2, unit: 3, subtotal: 0, fee: 0 });
  const subtotal = computed(() => ui.qty * ui.unit);
  subtotal.subscribe(value => { ui.subtotal = value; });
  const fee = computed(() => ui.subtotal % 4);
  fee.subscribe(value => { ui.fee = value; });
  const off = bindDom(root, ui, { immediate: true });
  return () => {
    off();
    fee.dispose();
    subtotal.dispose();
  };
}
```

Each bridge has one already declared primitive target, one fixed expression with at least one store dependency, and one immediate forwarding subscription. Up to 16 bridges form a declaration-order acyclic graph. Targets cannot also be written by events or two-way form bindings. The source computed cache can be read with `computedName.value` in a supported event expression. It is not a reactive store property: chain through the preceding bridge's state key instead. The exact reverse disposal sequence is mandatory.

The compiler refuses conditional/short-circuit dependencies, arbitrary calls, exceptions, forward dependencies and cycles, direct computed-to-computed reads, asynchronous callbacks, arbitrary subscriber bodies, dynamic paths, effects, watches and repeats. This is deliberately much narrower than the library's actual semantics.

The generated module uses ordinary slot values and caches, a dirty-key set, known dependency edges and a microtask scheduler. It preserves the observed source ordering: each changed key's DOM subscriptions run first, then deduplicated computed effects; downstream bridge writes schedule another wave. Equality follows Object.is. Initial bridge writes can already be pending when the DOM subscribes: the first identical pending value must not redundantly write the DOM, but it can still invalidate a computed. A batch flushes synchronously; a cached read inside a handler before flushing can still return the previous value. No runtime import, Proxy, dependency discovery or client fallback is emitted. There is still generated scheduler and topology guard code, not zero runtime work.

## Reproduce

After `npm ci` and building the v2.8.0 package:

```sh
cd research/lume-to-vanilla-js
node --test test*.mjs
node verify-derived.mjs
node verify-derived-refusals.mjs
node measure.mjs --derived
node summarize.mjs --derived
```

Set the browser executable as described in [the first phase](COMPILER.md). The full authored form is [app.js](fixtures/derived/app.js) and [island.html](fixtures/derived/island.html); the compiler uses the same public CLI. Record two rotated measurements. Committed JSON receipts retain actual trace events, payload verification and every measured trial.

## Correctness proof

Node 24.24.0 and Chromium 156.0.8078.4; two independent exact browser runs matched installed package, ordinary source bundle and generated program. All three agreed at 31 interaction checkpoints (90 DOM mutation records and 63 normalized event records), plus seven initialization/pending-work checkpoints (30 mutations and two events). This includes form editing and keyboard, chained derived values, reverse dirty-key order, equal/reverted values, NaN, signed zero, cached reads, batch timing, immediate mount and same-turn batch/click, text containing HTML-like data, disposal and remount, detached controls, and the original named-form-property guard. It is a bounded observable trace, not equivalence over arbitrary inputs or browser engines.

Three actual Lume-only refusal controls show why the boundary matters: switching conditional dependencies produces 2/2/11/11/12, a direct nonreactive computed.value chain stays at 5/5/5, and a throwing computation produces 5/empty/2 with an error and recovery. Each corresponding conversion fails with a specific source diagnostic rather than inventing semantics.

All 174 research unit tests passed, including 40 new tests; previous generated bytes, full traces, browser form named-property and edge evidence replay byte-for-byte. The existing 652 production tests and 45 browser tests passed. The independently packed production tarball is unchanged (SHA-256 b2b36dfae0f9d81d4550f99f267563a769c4125e6879503f3c3875e1feec8429).

## Full served size, not just generated expression bytes

Same HTML, same form and interactions; actual minified script plus HTML, byte totals from HTTP with identity, gzip and Brotli. No other runtime asset or import in these three modes. Source baseline is stronger than the published package bundle in this fixture.

| Variant | Raw | Gzip | Brotli |
| --- | ---: | ---: | ---: |
| Package bundle | 14,002 | 5,236 | 4,633 |
| Source tree-shaken bundle | 12,792 | 4,703 | 4,152 |
| Compiled native module | 11,690 | 3,235 | 2,741 |

Against the stronger source baseline: 1,102 bytes (8.6%) raw, 1,468 bytes (31.2%) gzip and 1,411 bytes (34.0%) Brotli saved. The unminified generated JS asset is 16,845 bytes (3,226 gzip; 2,708 Brotli), including all guards and boot code. The standalone generated module is 17,232 bytes before bundling/minification. Neither figure is a whole application.

## Measured local behavior

88 cold navigations in two rotated runs: 16 identity, four gzip and four Brotli per variant plus eight same-code A/A pairs. Every measured HTTP payload matched the specified compressed bytes. The interaction workload dispatches 250 individual input events separated by microtasks and a burst of 500 inputs, validating final values. Timings below are identity medians in milliseconds; memory is post-GC renderer used heap in KiB, not total process RSS.

| Variant | Load | Separate inputs | Burst | Before | After |
| --- | ---: | ---: | ---: | ---: | ---: |
| Package | 62.85 | 25.50 | 7.45 | 771.3 | 894.7 |
| Source | 64.00 | 27.35 | 9.90 | 768.1 | 894.5 |
| Compiled | 56.80 | 10.50 | 5.90 | 719.3 | 826.4 |

Paired compiled minus source: load median 0.0 (range -30.9 to +29.0; 8/16 lower), separate inputs -14.1 (-29.9 to -4.3; 16/16 lower), burst -0.9 (-7.9 to +7.5; 12/16 lower). A/A medians were +9.45, +0.45 and +0.75 respectively. All variants retained the same 140 DOM nodes, 13 event listeners and one document. Local derived/form updates were consistently faster in the separate-input workload; load and burst evidence is noisy. These are not universal speed, memory or real-app claims, and no physical iPhone/Safari/Firefox was tested. See the [summary](evidence/derived-summary.json), [correctness](evidence/derived-correctness.json), [refusal evidence](evidence/derived-refusals.json), and [run 1](evidence/derived-measure-run1.json)/[run 2](evidence/derived-measure-run2.json).

## Design takeaway

Static, pure, explicit derived bridges can be specialized without a general tracking runtime if the source contract stays narrow. Mount-time pending subscriptions and cached-read timing are real complications even here. A compiler-friendly future API could make dependencies and cleanup explicit, but this experiment does not choose a v3 API or justify changing Lume. Dynamic application state and effect cleanup remain unproved.
