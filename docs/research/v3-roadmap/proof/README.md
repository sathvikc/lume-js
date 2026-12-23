# Additional controls for the [v3 decision](../README.md)

These are focused reproductions against the [packed baseline and mock](graph/README.md). They test two objections to the original comparison and establish real payloads. All observations below use Node 24.24.0 and the same local tarball SHA-256 as that proof. The package metadata says 2.7.0.

## A stronger v2 control

Run `node controls.mjs` alongside `baseline.mjs` in the [prepared packed consumer](graph/README.md). [Source](graph/controls.mjs). Run in a scratch copy so the local tarball stays out of Git.

| Observation | Packed v2, two plain selector functions inside one effect | Mock, two computed nodes inside one effect |
|---|---|---|
| Inside batch, subtotal and total | 40, 38.5 | 40, 38.5 |
| Display trace | 22 → 38.5 | 22 → 38.5 |
| Calls to the reducing function | 4 | 2 |
| Forwarding subscriptions or mirrored state | 0 | 0 |

Each trial renders once, changes items and coupon, reads both totals inside the batch, renders on exit, then stops. Nested calls scan twice inside the batch on v2. Hoisting a local subtotal can save a scan. A single v2 effect can also compute and render several outputs together. These counts demonstrate reuse in this specific call pattern. They give no latency, memory or general advantage. Neither trial binds HTML. The [original mirror recipe](graph/baseline.mjs) remains useful when the value must itself be a reactive key.

The mock reports four edges and no scheduled effects after stopping the cart display without disposing either computed. A direct read alone leaves one edge from a long-lived source until explicit disposal. The counts are instrumentation, not a heap census. Repeating the cross-store case with **two Proxies** produced sums `[3, 5]`, removing the cell used for the second input in [conformance.mjs](graph/conformance.mjs).

## Browser behavior and complete entry sizes

From the research checkout with root lockfile dependencies installed, use a fresh scratch directory for the two independent peer packages. `DIST` points to the packed consumer's `node_modules/lume-js/dist`. `PEERS` is an empty scratch directory outside the checkout. The optional final argument is a local Chromium executable. Without it use Playwright's installed Chromium.

```sh
npm install --prefix "$PEERS" --ignore-scripts --no-audit --no-fund --save-exact @preact/signals-core@1.14.2 alien-signals@3.2.1
node docs/research/v3-roadmap/proof/review.mjs "$DIST" "$PEERS/node_modules"
```

[Review script](review.mjs) uses esbuild's module list to count **actual shipped files**, deduplicated by path per group. It compresses each separately with Node zlib defaults, excluding maps, headers, HTML and app code. No tree shaking or re-minification for this table. CDN addons import the core. npm ESM before consumer bundling has shared chunks.

| Packed path group | Files | Raw B | Gzip B | Brotli B |
|---|---:|---:|---:|---:|
| state.min.mjs | 1 | 3421 | 1473 | 1342 |
| index.min.mjs | 1 | 7633 | 3050 | 2774 |
| handlers.min.mjs | 1 | 2802 | 1326 | 1166 |
| index + addons, CDN min | 2 | 22973 | 8923 | 8052 |
| index + addons + handlers, CDN min | 3 | 25775 | 10249 | 9218 |
| lume.global.js | 1 | 22867 | 8537 | 7672 |
| state.mjs with chunks | 3 | 7998 | 2626 | 2282 |
| index.mjs with chunks | 4 | 17313 | 5600 | 4894 |
| index.mjs + addons.mjs with chunks | 5 | 45339 | 13210 | 11586 |

**Separate sizing experiment.** Bundle each whole browser ESM entry with all exports and transitive imports via the pinned root esbuild, ES2020 target, then [repository Terser settings](../../../../scripts/terser-options.js). All peer code is inspected and bundled only. Preserve required license notices separately in any actual redistribution. These are different capabilities and omit any Lume adapter or app. They cannot predict the net cost of replacing code or of a tree-shaken subset.

| Standalone input | Raw min B | Gzip B | Brotli B |
|---|---:|---:|---:|
| [Preact Signals Core 1.14.2](https://registry.npmjs.org/@preact/signals-core/1.14.2) browser module | 5384 | 1922 | 1749 |
| [Alien Signals 3.2.1](https://registry.npmjs.org/alien-signals/3.2.1) ESM index | 5298 | 1888 | 1743 |
| Alien system only, requires implementing node operations and policy | 1942 | 886 | 828 |
| Baseline src/state.js | 3405 | 1470 | 1338 |
| Baseline src/index.js | 7607 | 3047 | 2766 |

Verify the peer lock entries against the linked registry records. Tarball integrity values observed, in table order for the two packages, were

```text
sha512-RZHdBj9ZF4n40Rp4jS052EHHjBWf96P9oNdXPfhQTovCuWY9iQn3Gq+gOTJSgBO9A/JBuPfMOWsSX/lIU9Pc/A==
sha512-I8FjmltrfnDFoZedi5CG8DghVYNhzb/Ijluz7tCSJH0xpd0484Kowhbb1XDYOxfJpU1p5wnM2X54dA+IfGyD1g==
```

**Browser observation.** The script loaded the packed global file in headless Chromium 158.0.8127.0 (alternate local executable, Playwright's pinned shell download was unavailable). A button with `data-onclick="save"` was clicked while bound, after static stop, after live rebinding and after removing the attribute and waiting a turn. Cumulative counts were **1, 2, 3, 4**. The desired owned behavior is **1, 1, 2, 2**. This is the [documented v2 lifetime](../../../api/handlers/on.md) on an existing button. It establishes observable behavior, without making a garbage collection claim. Other browsers and candidate integration remain untested.

**Repository example.** The same script serves the original [Todo HTML](../../../../examples/todo/index.html) and [module](../../../../examples/todo/main.js) through local Playwright routes using an import map to the packed CDN index and addons. Styling and unrelated requests are omitted. In a fresh page, the count of `#todo-list .empty` was **1 → 0 → 0** at start, after adding an active task and after choosing Completed. There were zero task rows at the end and no page errors. Expected **1 → 0 → 1** for an empty notice. The [existing smoke test](../../../../e2e/todo.spec.js) checks persistence and counts but never selects a filter with no matches. The example's empty-state effect tracks only `filteredTodos.value`, which v2 does not observe. Also, `repeat` prunes children it does not own. Keep a notice outside the list even with tracked computed reads.
