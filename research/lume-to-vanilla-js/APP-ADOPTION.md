# Existing application adoption, not another synthetic island

**Verdict:** conventional bundling remains the starting point. None of the audited application modules converts unchanged with the current research tools. One real Lume Docs counter can be adapted with two event-attribute removals and explicit listeners, then compiled with the existing compiler. The resulting generated route is measurably smaller than even a good ordinary bundle, but it does not prove app-wide conversion or a timing win.

## What was audited

- [After Bills 0.62.3](https://github.com/sathvikc/after-bills/tree/b76ed50385873d13ee2db8442505588aeb616de9), the shipped buildless offline PWA with exact vendored Lume.js 2.7.0. Its original 29 authored JavaScript modules under `src/js` include ten with direct imports from Lume's root/addons/handlers. The source inventory is not dependency-graph or execution coverage; other modules consume the reactive application indirectly.
- [Lume Docs 0.39.1](https://github.com/sathvikc/lume-docs/tree/335ce4dffed6ae5f77e913afd5dbc119f276432b), the approved development revision vendoring Lume.js 2.8.0. Its actual [own counter](https://github.com/sathvikc/lume-docs/blob/335ce4dffed6ae5f77e913afd5dbc119f276432b/site/counter.mjs), [search](https://github.com/sathvikc/lume-docs/blob/335ce4dffed6ae5f77e913afd5dbc119f276432b/src/search-client.js) and [copy-code](https://github.com/sathvikc/lume-docs/blob/335ce4dffed6ae5f77e913afd5dbc119f276432b/src/copy-code.js) modules were inspected. A disposable copy of that exact revision builds 17 pages and five assets. This is its locally generated site, not a claim that this revision is currently deployed.

No application repositories were modified. The current round did not fetch or publish private Flip Mock/Foley source or data. After Bills was audited statically, not converted or run as a whole PWA; its buildless/offline import-map and service worker requirements still apply.

## Exact original-module coverage

Both the [ordinary static-island converter](COMPILER.md) and the separate [repeat probe](REPEAT-STUDY.md) were run against each original authored direct-import module and real entrypoint markup. For Docs, the actual authored browser script was extracted from the counter's exact vendored runtime. All 13 original modules refuse both converters (0/10 After Bills and 0/3 Docs). The first diagnostic is not an exhaustive explanation of unsupported semantics; the [AST inventory](evidence/adoption-inventory.json) also records actual call sites, repeat option shapes, state initializer shapes and source hashes.

| After Bills module | Ordinary converter first refusal | Further actual pressure |
| --- | --- | --- |
| state/screen.js | effect import | derived application reads/writes and batching |
| state/store.js | persist import | application-wide store, dynamic initial values, persistence |
| ui/app-view.js | effect import | cross-module state, watch, navigation |
| ui/charts.js | non-Lume import | effect/watch, array state, eight create/update lists |
| ui/editor.js | effect import | dynamic state, callbacks, three lists, forms |
| ui/filters.js | createCleanupGroup import | dynamic controls, two callback lists |
| ui/settings.js | effect import | stateful settings and cleanup |
| ui/toast.js | repeat import | per-row create/update actions, timers, focus/popover |
| ui/transactions.js | createCleanupGroup import | dynamic list options and view lifecycle |
| ui/views.js | createCleanupGroup import | shared binding wrappers and repeat options |

Actual After Bills AST call counts: 22 repeat (18 explicit create callbacks, four dynamic options; 16 explicit update callbacks, no explicit template option), 16 effect, 11 watch, eight batch, eight cleanup groups, six state, five bindDom and four on calls. There are also six each stringAttr/classToggle, four ariaAttr and one persist. These are syntactic call-site counts, not runtime call frequencies. This explains why the isolated template-only repeat experiment is a poor direct application match.

| Docs browser code | Ordinary converter first refusal | Further actual pressure |
| --- | --- | --- |
| Counter authored script | top-level code before exported mount | global runtime API, function-valued state, declarative event attributes |
| Search | other top-level exported functions | ranks real data, explicit query watch, batch, **adopts existing static nodes** with element/create/update, unlike the phase 4 cloning/pruning probe |
| Copy code | no exported mount | asynchronous trusted click, visibility/clipboard checks, dynamic cloned controls, localized string attributes and persistent per-block binding |

The Docs source inventory records three state, three bindDom, three on, four stringAttr, two batch, one watch and one repeat call. Lume Docs' earlier [dogfood receipt](https://github.com/sathvikc/lume-docs/blob/335ce4dffed6ae5f77e913afd5dbc119f276432b/benchmark/lume-js-dogfood/README.md) shows why changing auto-tracked effects into assumed static dependencies would be unsafe: a real query-effect/synchronous batch entered a loop guard before the application switched to an explicit watch.

## One actual counter route

The original counter lives in a sandboxed srcdoc frame, with real `Lume.state`, two method-valued state keys, `data-onclick` and `Lume.bindDom(...,{handlers:[Lume.on('click')]})`. The full published-style route at `/examples/counter/` contains the exact pinned inline global runtime and two CSS resources. We use the actual generated HTML, original markup and frame stylesheet, not a replacement page.

Four variants, replacing only the generated trusted demo and its parent/child CSP hash using Docs' own [frame renderer](https://github.com/sathvikc/lume-docs/blob/335ce4dffed6ae5f77e913afd5dbc119f276432b/src/trusted-demo.js):

1. **Shipped-style original:** byte-exact locally generated 0.39.1 HTML, including its actual inline full bundle.
2. **Original ordinary bundle:** same actual authored method bodies, markup, bindings, on handler and default DOM readiness. Replace only global qualification with ordinary named imports, then tree-shake/minify.
3. **Adapted ordinary bundle:** same displayed count, original markup except removing the two `data-onclick` attributes, same CSS/ARIA, explicit mount, fixed native button listeners and cleanup. The two state methods become two listener arrows. The existing compiler requires `immediate:true`; the auto-start wrapper preserves the original DOMContentLoaded start timing. This is a small explicit source adaptation, not an unchanged conversion.
4. **Compiled adaptation:** exactly the same adapted source and markup fed into the already-approved compiler. Standard IIFE bundle/minification only; no framework import, Proxy or general tracking runtime in the output. The generated direct writes, guard and scheduler are included.

The original author code fails unchanged. Simply wrapping the source/imports still fails on on; keeping the original markup with adapted source fails at the actual declarative event attribute. The adapted source is recorded in the correctness receipt, not copied back to Docs. Both package and direct-source conventional bundles were tested; the smaller gzip baseline is selected before timing (source for original, package for adapted). An independently installed package tarball creates **identical full rendered variants** and bundle sizes. The production tarball is unchanged.

A separate lifecycle control uses the adapted module's explicit disposer, not the original site's window lifetime. The actual Lume 2.8 [on handler contract](https://github.com/sathvikc/lume-js/blob/d1cb63c7f87ffd583a1b8b721a8ca17cc2271cfd/src/handlers/on.js) does not detach already-installed listeners on ordinary bindDom cleanup; original code has no disposer and discards the frame. We do not claim equivalence for externally reassigned method keys or other arbitrary programmatic modifications.

## Browser proof

Node 24.24.0 / Chromium 156.0.8078.4, two independent equivalent correctness runs. The four actual pages match nine checkpoints, five normalized text mutation records and eight ordered click records: pointer increment, keyboard increment/reset, two same-turn clicks with before/after microtask observations, reset-then-increment, same-value reset. Each retains its polite live output, native button labels/type, text-only count and observed focus. Both original and adapted frame lifetimes reset to 0 and increment once after navigation; JavaScript disabled retains the initial value and visible native buttons. Every route has the same sandbox allow-scripts only and no-referrer policy. Controlled frame fetch was denied before reaching the local server, and parent-document access was denied. No warnings/errors on the normal tested interactions. Adapted ordinary and compiled explicit cleanup traces both match 0/1/1/1/0/1/1, including disposal before queued work and remount. This is a small real demonstration, not a physical-device or general security audit.

The generated site still includes the Lume runtime for search and a source download. Neither the published site nor its other routes are dependency-free. On this counter route, all four cold variants request exactly the HTML and two CSS files; the inline script is counted in the HTML (no hidden separately loaded runtime). CSS bytes are included. Warm reloads are separately measured.

## Real route transfer, not isolated function size

Controlled local HTTP, gzip level 9 and Brotli quality 11; each resource independently compressed. Full cold body payloads confirmed against actual responses and Resource Timing.

| Actual route variant | Raw | Gzip | Brotli |
| --- | ---: | ---: | ---: |
| Shipped-style original | 46,935 | 15,610 | 13,571 |
| Original ordinary bundle | 25,855 | 9,304 | 7,898 |
| Adapted ordinary bundle | 25,712 | 9,178 | 7,769 |
| Compiled adaptation | 21,120 | 7,399 | 6,141 |

Ordinary bundling alone saves 6,306 gzip bytes (40.4% of original cold route). Source adaptation alone changes another 126 gzip bytes. The compiled adaptation saves an **additional 1,779 bytes (19.4%) gzip, 4,592 bytes (17.9%) raw and 1,628 bytes (21.0%) Brotli** relative to the equivalent adapted ordinary bundle. Shipped-to-compiled cold gzip saving is 52.6%, not all attributable to compilation. The generated script is 1,958 raw/864 gzip/760 Brotli versus the adapted package bundle 5,933/2,586/2,319; script-only savings are larger than the actual route savings. Both CSS resources together contribute a fixed 11,195 raw/3,788 gzip/3,207 Brotli bytes.

With our controlled `Cache-Control: public, max-age=3600` policy, **all 112 warm navigations fetched zero HTTP body bytes**, so there is no additional network transfer saving on those warm hits. This is not a measurement of GitHub Pages' cache headers or a real WAN. Inline scripts are part of the page cache, not separately reusable assets across pages.

## Local timing and memory

Two rotated runs, 112 cold and 112 same-context warm navigations, 16 identity, four gzip and four Brotli per variant plus eight identical-code A/A pairs. Actual final count is verified after 251 separate click+microtask updates then a burst of 501 clicks; workload uses script-dispatched clicks for deterministic timing, while the correctness pass uses real pointer and keyboard activation. All values below are identity medians, milliseconds or sampled post-GC renderer heap KiB. These are CDP samples of the parent page target (DOM counters report two documents), not total browser process memory.

| Variant | Cold load | Warm load | Separate clicks | Burst | Heap before | Heap after |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| Shipped-style | 98.95 | 38.50 | 3.65 | 3.15 | 1059.4 | 1149.2 |
| Original bundle | 88.30 | 45.15 | 6.65 | 4.50 | 1044.0 | 1135.1 |
| Adapted bundle | 86.20 | 41.60 | 4.05 | 3.00 | 1043.3 | 1133.7 |
| Compiled | 86.60 | 38.10 | 3.10 | 2.80 | 1031.3 | 1104.8 |

Paired compiled minus equivalent adapted bundle: cold load -5.35 ms (range -66.9/+69.3), warm load -3.65 (-44.2/+33.9), separate clicks -1.55 (-13.2/+6.0), burst +0.10 (-3.8/+7.3). The A/A medians were -27.80, -8.70, -0.45 and +1.35 ms respectively. The sample is too noisy for a load-speed claim or a general interaction-speed ranking. All variants retain 260 renderer DOM nodes and two documents; compiled has two listeners versus three for ordinary variants (the Lume binder's delegated input listener is unnecessary here). Memory differences are small local samples, not a leak or universal memory claim.

## Replay

Use exact approved public source revisions; for the Docs checkout copy or archive the revision into a disposable directory, then run npm ci && npm run build there. Keep After Bills read-only. In this Lume.js research checkout use npm ci && npm run build, with the browser executable from previous phases. Run from research/lume-to-vanilla-js:

```sh
node audit-app-adoption.mjs /path/to/after-bills /path/to/docs-copy
node verify-counter-adoption.mjs /path/to/docs-copy
node measure-counter-adoption.mjs /path/to/docs-copy
node summarize-counter-adoption.mjs
node verify-counter-packed.mjs /path/to/docs-copy /path/to/installed/node_modules/lume-js
```

Run measurements twice. Committed [inventory](evidence/adoption-inventory.json), [correctness](evidence/adoption-counter-correctness.json), [packed parity](evidence/adoption-counter-packed.json), [run 1](evidence/adoption-counter-measure-run1.json), [run 2](evidence/adoption-counter-measure-run2.json) and [summary](evidence/adoption-counter-summary.json) retain the results. The existing 221 research tests, 652 production tests and 45 production browser tests pass; all four prior browser receipts and deterministic summaries replay exactly. The 2.8.0 tarball SHA-256 remains b2b36dfae0f9d81d4550f99f267563a769c4125e6879503f3c3875e1feec8429. No runtime library, original converter grammar, production package, upstream app source, historical result or deployment was changed.

## Concrete next compiler design goal

Make the common static declarative on('click') function-key pattern source-preserving at an explicit, validated module boundary. This would remove the counter's manual event rewrite and retained-attribute problem. It has to preserve the actual listener replacement/cleanup contract or reject mutable handlers, distinguish static method keys from reactive data writes, and prove exact browser behavior against the real counter. Do not silently approximate dynamic event state. After Bills and Docs search need a more substantial, separate proof for watch/effect, dynamic state, existing-node adoption and create/update/cleanup, as well as app-owned caching and module integration. The current study gives a measured reason to pursue careful source-preserving compilation; it does not justify replacing bundling or adding a feature simply because a synthetic fixture could be made to pass.
