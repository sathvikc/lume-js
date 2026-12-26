# Keyed template repeat: a separate conversion study

**Result:** a bounded list-only compiler emits a module with no Lume imports, and its four-to-five-row fixture is about 55% smaller over gzip than the stronger ordinary bundle. It does not show an interaction-speed win. Keep the production recommendation as bundling. Do not add this grammar to the earlier converter as a general repeat implementation.

## Why this pattern

The pinned Lume 2.8.0 [repeat guide](https://github.com/sathvikc/lume-js/blob/d1cb63c7f87ffd583a1b8b721a8ca17cc2271cfd/docs/api/addons/repeat.md), [actual template-list example](https://github.com/sathvikc/lume-js/tree/d1cb63c7f87ffd583a1b8b721a8ca17cc2271cfd/examples/template-list) and [implementation](https://github.com/sathvikc/lume-js/blob/d1cb63c7f87ffd583a1b8b721a8ca17cc2271cfd/src/addons/repeat.js) establish the useful pattern: fixed native template, stable item key, immutable array assignments, existing node reuse, and data-bind for row text and one-way form values. The full example also uses nested paths, random shuffle, selection and per-row listeners with cleanup. Our synthetic people list deliberately does not compile that whole example or After Bills. It tests one portion of the public pattern, without publishing any private app source.

Lume preserves row identity by key but skips an update only when both the previous item reference and original array index match. A duplicate keeps the first occurrence, warns and can leave an index gap. Its minimal DOM moves use a longest increasing subsequence (LIS), not a naïve append-all loop. Static initial children are pruned rather than adopted. The in-container source template and scope attribute survive cleanup. These semantics are observable, including native input editing.

## Scope and use

After `npm ci` and `npm run build`, from the repository's research/lume-to-vanilla-js directory:

```sh
node convert-repeat-study.mjs fixtures/repeat/app.js fixtures/repeat/island.html /tmp/list.generated.mjs
node --test test*.mjs
node verify-repeat-study.mjs
node measure.mjs --repeat-study
node summarize.mjs --repeat-study
```

Use the same Chromium executable instructions as [the first phase](COMPILER.md). Run measurement twice. The actual fixture is [app.js](fixtures/repeat/app.js) and [island.html](fixtures/repeat/island.html). It uses real Lume calls and standard HTML. The converter accepts this deliberately small, canonical source grammar; it is not a new source language or a compiler for arbitrary JavaScript.

- One mount function, one state with a `rows` array of plain string `id` and `name` fields. Fixed local names for the store, repeat call and item parameter. A single direct `ul#people` containing one `template` with an `li` root. A plain static loading row can be present.
- `repeat(root.querySelector('#people'), ui, 'rows', { key: row => row.id, template: true, preserveFocus: null, preserveScroll: null })`. Both null options are mandatory here.
- Fixed text, index, id and one-way native text-input bindings in leaf elements. Fixed external button listeners with exact removal and list disposer.
- Immutable literal replacement, append one literal, copy-and-reverse, fixed-ID filter and fixed-ID name replacement via map. Optional synchronous nonempty batch of at most 20 assignments. Maximum 100 literal rows in one expression and 20 declared controls are parser bounds, not claims about max safe list size. No dynamic state or runtime array limit; repeated append can still grow the app's array.
- Unknown syntax, arbitrary callbacks, selection, default or custom focus/scroll preservation, dynamic/nested values, arbitrary sorting, row event handlers/cleanup, computed sources, other controls, row IDs and mutation-in-place are rejected. The original island CLI continues to reject repeat. This separate tool writes only a new output file after checking the whole source and HTML.

The generated program uses a plain items variable, one-key microtask/batch scheduler, Map of row elements with references and indices, native template cloning and a specialized binding loop. It retains LIS reconciliation with the same tie-breaking and operation order, and uses a mount guard for exact normalized static markup (pristine or after cleanup). The guard is intentionally strict, not a sanitizer. Exact source/template structure must be retained; external mutation of managed DOM during a mount, multiple overlapping mounts and monkey-patched browser built-ins are outside this experiment. This is **not zero runtime work**: the reconciliation and scheduler remain in the delivered script. It avoids importing or shipping the general tracking and repeat machinery for the accepted pattern.

## Actual behavior

Two independent Chromium 156.0.8078.4 runs, Node 24.24.0, three versions of the same app: package entrypoint bundle, stronger tree-shaken source bundle and generated module. All matched at 23 checkpoints, 67 normalized DOM mutation records and 17 input/click event records. The trace includes synchronous mount and placeholder removal, input focus and caret, preserved edits on unchanged row, duplicate IDs with **different names**, reversal changing which duplicate wins without replacing the row, remove/reinsert, same-key replacement, reference/index skip, exact node and text-node identity, escaped text, batching with a pending microtask, disposal before pending delivery, detached input and listener cleanup, template retention, same-root remount and empty/repopulate. Four runtime markup drift cases reject before writing. Eight external buttons; no row-level callbacks are compiled.

A separate actual source control demonstrates why default focus preservation is excluded: after reversing the four rows, the original Beta input was connected in both cases; with explicit null focus was lost, while with Lume's default it stayed focused (selection 1–3 in both). The converter refuses omission of preserveFocus. It does not claim to reproduce default scroll, focus or callback policies.

All 221 research tests passed (47 added, including 32 source refusals, 13 markup refusals, deterministic output and CLI non-overwrite; the ordinary converter still rejects repeat). Production validation passed 652 tests and all 45 existing real-browser tests. Previous compiler output, minified bytes and event/mutation traces were unchanged; archived measurements remain untouched. The independently packed and installed 2.8.0 package entrypoints yielded the measured package JS bytes exactly. Production archive SHA-256 remains b2b36dfae0f9d81d4550f99f267563a769c4125e6879503f3c3875e1feec8429.

## Full payload

Identical HTML and actual served minified script, including the scheduler, reconciliation and strict guard. No additional script/runtime requests. The two ordinary bundles are both strong baselines; the source bundle is slightly smaller in all encodings.

| Variant | Raw bytes | Gzip | Brotli |
| --- | ---: | ---: | ---: |
| Package bundle | 11,457 | 4,665 | 4,093 |
| Source bundle | 11,443 | 4,653 | 4,080 |
| Generated module | 5,645 | 2,086 | 1,713 |

Source to generated: 5,798 bytes (50.7%) raw, 2,567 bytes (55.2%) gzip and 2,367 bytes (58.0%) Brotli saved. Generated standalone source 6,742 bytes; unminified served JS 7,274 bytes. HTML is 1,000 raw bytes, 424 gzip, 290 Brotli; minified generated JS alone 4,645/1,662/1,423. These are full **list slice** figures, not a whole application.

## Local timings and heap

Two rotated runs, 88 cold local HTTP navigations: 16 identity, four gzip, four Brotli per variant, plus eight same-code A/A pairs. Server and Resource Timing verified every expected payload. Each browser runs 251 separate reverse clicks with a microtask between them, then 501 reverse clicks in one burst; the final row order is checked. Identity medians below, milliseconds and post-GC renderer used heap KiB, not total process RSS.

| Variant | Load | Separate reverses | Burst | Heap before | Heap after |
| --- | ---: | ---: | ---: | ---: | ---: |
| Package | 49.50 | 18.00 | 4.70 | 731.3 | 809.2 |
| Source | 47.35 | 14.80 | 4.45 | 731.1 | 809.0 |
| Generated | 47.05 | 15.00 | 5.05 | 718.6 | 773.9 |

Paired generated minus source: load -2.95 ms (range -19.4/+35.8; 12/16 lower), separate +1.55 (-24.1/+15.7; 6/16 lower), burst +0.50 (-9.6/+10.0; 7/16 lower). A/A medians -3.25, -4.55 and -1.05 ms. Same 120 DOM nodes and eight listeners before/after. No credible timing gain here; modest heap difference is only this small local workload. Native default focus/layout preservation was expressly disabled in both measured source and generated variants. No physical iPhone, Safari or Firefox evidence, no large-list performance or real-app claim.

Receipts: [correctness](evidence/repeat-study-correctness.json), [installed package](evidence/repeat-study-packed.json), [measure run 1](evidence/repeat-study-measure-run1.json), [run 2](evidence/repeat-study-measure-run2.json) and [summary](evidence/repeat-study-summary.json). To replay the packed baseline, run `node verify-repeat-packed.mjs /path/to/node_modules/lume-js` using an installed 2.8.0 tarball.

## Decision

Specializing a template-only keyed list can save meaningful transfer bytes without removing its actual keyed reconciliation behavior. It is not enough to justify promising a general compiler: the original public example needs row events, selection, nested bindings and preservation; accepting these safely would widen the grammar and generated runtime considerably. Keep this as a separate research prototype, with the measured limits visible, rather than weakening the existing strict converter or editing production Lume.
