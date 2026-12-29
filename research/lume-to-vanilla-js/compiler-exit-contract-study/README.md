# Compiler direction: prove the exit path, not just the store

**Decision: keep Lume's no-build runtime as the default, and develop an optional, independently verifiable exit path.** A useful compiler should be able to decline a transformation without forcing developers to redesign simple applications.

## A second public application-shaped test

The [Lume.js weather benchmark](https://framework-benchmarks.as93.net/lume-js/) is an independently hosted benchmark app, not a demonstrated production deployment. Its complete original [source](https://github.com/Lissy93/framework-benchmarks/tree/f43051c342b14f0d7e5af3989b338a1b1f2140a3/apps/lume-js) uses one body-bound state (20 initial fields), a derived effect, native form events, asynchronous weather requests, key-based forecast rendering, row subscriptions and keyboard/timer behavior. It is a useful independent application-shaped holdout, not a second success for the compiler.

The actual HTML declares the CDN global version **2.2.1**. The application's package manifest range is 2.2.1, while its lockfile still resolves 2.0.1; we followed the browser's declared artifact. The exact CDN asset and published 2.2.1 npm archive file match byte-for-byte (SHA-256 `e1d48ce280e2feaa3ac9f839a7075afd49fbf68244aff758fa5f9f579dccdac3`). Do not silently upgrade it to 2.8 or call the difference compiler optimization.

The original source was served without edits. Its own repository mock weather data and styles were mapped to the intended public paths. CDN fulfilled locally; no live network weather, actual geolocation, private data or public deployment. The [13 actual Chromium checkpoints](weather-baseline.json), [test](weather-baseline.mjs) and [mobile-sized baseline screenshot](weather-baseline.jpg) document the behavior:

| Existing behavior | Actual evidence |
| --- | --- |
| Native input, derived loading/visibility, error and recovery | Loading hides prior weather; valid result shows it; invalid city and controlled HTTP error show errors without losing last saved location. |
| Async ownership/order | A late old Tokyo result cannot replace the newer New York result. The race invokes the existing load function directly because the normal button is disabled while loading. |
| Keyed DOM identity and lifecycle | Same-key city change reuses all 7 nodes. A controlled shorter copy of the real mock removes 2 and preserves 5; a retired row no longer reacts to the index subscription. Returning to 7 creates 2 fresh nodes. |
| Native focus and timer | Enter expands the focused forecast row, Space collapses it, focus remains on that row, and the scheduled scroll is observed on the connected row. |
| Host state | Saved mock city restored on reload. Ten mock weather fetches, two local CDN fulfillments; zero outside requests, geolocation attempts or page errors. |

The app has dynamic membership and cleanup, not the fixed-key closed permutation proved by the earlier Docs search study. It also has code that interacts with a classic global, storage and timers. Treat these as actual requirements for a later implementation; no candidate was emitted, no coverage or speed claim.

The bounded public-source survey did not establish another production adopter beyond the existing known repo trials. GitHub file search returned no results even for known usage, so it is not exhaustive. Public metadata for a now-unpublished npm example is not an installable application. The benchmark provides an additional concrete holdout without inventing a production adoption claim.

## What the three modes must actually promise

| Mode | Deliverable and honest boundary |
| --- | --- |
| Optimized ordinary | Build/bundle the code developers already write. It may contain Lume; benchmark against normal tree shaking and compare the actual shipped graph. |
| Standalone JavaScript | Emit maintainable native JS for a verified complete executing entry/route graph. No residual Lume import or implementation. Refuse if unsupported; do not emit partial output labeled standalone. Preserve standard HTML and native event behavior. |
| Selective proxy-free | Replace only proven state/behavior regions; explicitly retain the one compatible Lume runtime wherever needed. If the shared runtime is loaded anyway, deleting a local import is not a transfer saving. |

## Compiler-friendly design contract (not a new required API)

Start with explicit entry selection in optional build/config tooling, ordinary ES modules, and the existing `mount(root)`/cleanup pattern when the host recreates a region. An author should not need a new syntax, language extension, compulsory signals, or compulsory store splitting.

1. **Ownership is a graph, not a store variable.** Resolve named imports/exports, aliases, functions called by the host, callbacks, dynamic/reflective paths, DOM scope and shared state. Preserve ordinary object identity and observable semantics. If an owner is externally callable, a private local store alone is not sufficient.
2. **Batching is part of the public semantics.** The [ambient-batch proof](https://github.com/sathvikc/lume-js/blob/7ed12724dc4faa0d43aea92547ae400a2211c114/research/lume-to-vanilla-js/ambient-batch-study/README.md) shows a plain private scheduler diverging immediately after a public nested or throwing batch, even across separate ES modules. Whole-graph exclusion of ambient batch is necessary for that lowering; otherwise retain compatible batching. Do not expose an internal scheduler API just to get a prototype passing.
3. **DOM lifetime is explicit and standards-based.** Identify static tree vs clone vs existing keyed nodes vs dynamic list. Preserve creation/removal, keys, focus, effect/subscription cleanup, handler references, async timing and actual native event ordering. Return a real disposer when the host remounts. Do not invent cleanup that existing APIs don't promise. The [corrected permutation study](../search-permutation-study/README.md) is deliberately fixed-key only and rejects unexpected topology.
4. **Host admission is separate from script syntax.** Record exact package version and emitted source, script load order, module/import maps, iframe/srcdoc and CSP boundaries, workers, native browser events, other executing scripts, remote/inline code and unknown host consumers. A known markup fingerprint is not a security sandbox. Preserve sandbox and CSP, don't widen privileges, and refuse unknown executable edges. A prior [Docs route proof](../route-admission-study/README.md) covers only the pinned actual graph, not arbitrary HTML.
5. **Report scope before emission.** The [admission diagnostic study](https://github.com/sathvikc/lume-js/blob/e7381d397750f0a13fcb2b9373b6969d07404885/research/lume-to-vanilla-js/admission-diagnostics-study/README.md) separates static candidates, supplied exact fingerprint matches and retained-runtime output. In a production tool, verification must own the evidence provenance and complete actual graph. Changed input/output invalidates proof; do not parse arbitrary English exceptions or present unknown internal failures as supported fallback.

## Implications for v3

Switching from proxies to signals is not itself a solution: both still need ownership, lifecycle, batch/order and host proof. Retain the existing direct JavaScript ergonomics while researching optional explicit boundaries. Smaller private APIs or signals may help some proven cases, but should be justified by observable app behavior and measured real results, not by compiler convenience. Do not change the runtime for this study.

Suggested next gates, in order:

- Reproduce this benchmark's current 2.2.1 baseline and separately test a pinned 2.8 ordinary compatibility trial, including repeat and handler semantics. No mixing version upgrades into optimization metrics.
- Attempt a meaningful complete application-shaped output only with a preflight graph, exact native/async/storage/timer/repeat/cleanup behavior and negative controls. Do not replace its dynamic data or prevent actual stale races to fit the grammar.
- Compare with strongest ordinary direct/package bundles using the same source, version and build settings. For a website use actual cold/warm response bodies and cache journeys; for an extension/webview use actual local payload/startup separately. Keep A/A timing, uncertain results, and rejected cases. A byte reduction is not a speed guarantee.
- Only describe “Build with Lume. Ship JavaScript.” as a capability for proven entries. General JavaScript, arbitrary DOM mutation, unknown runtime code and reflection cannot honestly be promised as safely compilable by a bounded static tool. Refusal preserves the normal runtime workflow; no mandatory build step.

## Replay the baseline

Clone the exact public benchmark, use the original assets, download the pinned public npm and CDN artifact, verify their equality, and use the pinned browser/Playwright from the existing search permutation research. In a disposable sibling directory named `compiler-public-weather`, with the prior replay at `../compiler-guard-replay`:

~~~sh
git clone --depth=1 --filter=blob:none --sparse https://github.com/Lissy93/framework-benchmarks.git repo
git -C repo fetch --depth=1 origin f43051c342b14f0d7e5af3989b338a1b1f2140a3
git -C repo checkout f43051c342b14f0d7e5af3989b338a1b1f2140a3
git -C repo sparse-checkout set apps/lume-js assets
npm pack --ignore-scripts lume-js@2.2.1
mkdir -p pinned
tar -xzf lume-js-2.2.1.tgz -C pinned
curl -fL https://cdn.jsdelivr.net/npm/lume-js@2.2.1/dist/lume.global.js -o cdn-lume.global.js
cmp cdn-lume.global.js pinned/package/dist/lume.global.js
node weather-baseline.mjs
~~~

Use exact pinned Node 24.24.0 / Chromium 156.0.8078.4, Playwright from the existing Docs replay. The test checks the commit and CDN hash, blocks all real external requests, and writes only a local full-page screenshot plus its JSON observations. The checked-in JPEG is the first viewport of that screenshot at its original 390-pixel width. Source and upstream history remain unchanged.
