# Compiler: where real apps put their state

**Decision: ordinary bundling stays the default.** Three additional or updated public consumers show why recognizing a small component grammar is not enough. None has a proven independently convertible full app or route today. The useful next design step is optional ownership analysis across actual modules and lifetimes, not another syntax shortcut or mandatory store split.

This follows the independently corrected [closed-clone proof](../closed-clone-study/README.md): an actual Docs copy page is smaller without Lume, but a reading-plus-search journey transfers more than the cached shared runtime. No compiler, library, app, version or release changed here.

## What we inspected

These are public, untouched source revisions. The scan resolves lexical declarations and imports for the named shared owners and counts static property references, not runtime frequencies. Native callbacks, computed keys, indirect aliases and nested mutation can add dependencies that the count does not show. API counts are direct call sites by identifier spelling; the owners were also inspected manually.

| Actual consumer | Pinned Lume | Shared owner in source | Result |
| --- | --- | --- | --- |
| [Zip Puzzle 0.1.0](https://github.com/sathvikc/linkedin-zip-puzzle/tree/0cdb07eec1824edf27e5dd1edcd28e9fd49918fd) | 1.0.0 | 5 directly referenced fields in one module, 35 references | Game entry refuses |
| [Copilot Cost Analyzer 0.9.0](https://github.com/sathvikc/copilot-cost-analyzer/tree/1a5ca8d024fe32b2098083c2f29260f34a2a287f) | 2.2.1 | 29 fields in 8 of 14 UI modules, 112 references | Webview entry/store refuse |
| [After Bills 0.64.0](https://github.com/sathvikc/after-bills/tree/71d40b3905171883a3af650b4831da0323bcc937) | 2.7.0 | 178 UI fields plus book in 11 of 30 authored modules, 402 references | Toast entry refuses; shared lifetime remains |

The four original source inputs (Zip game, Cost Analyzer app and store, After Bills toast) refuse all four research converters: 16 source refusals in [receipt.json](receipt.json). The first diagnostic is not an exhaustive semantic explanation. For example, the webview uses top-level await, which two classic-script probes reject at their ES2020 target before analysis of its reactive graph. We did not force an upgrade, run user data, or claim same semantics across library versions. Both npm archives match the relevant exact lockfile SHA-512. Cost Analyzer's package declares 0.9.0 while the lockfile root says 0.8.0; its Lume entry is 2.2.1, not a freshly resolved range.

### Zip Puzzle: a small app, not yet a standalone region

[game.js](https://github.com/sathvikc/linkedin-zip-puzzle/blob/0cdb07eec1824edf27e5dd1edcd28e9fd49918fd/js/game.js#L74-L158) binds the page to one store. The timer writes elapsed seconds; an effect formats the text. This is a promising property-level candidate, but the same binder also owns visited-cell count. Path and cells are nested arrays; a computed next number, per-cell effects, old repeat render callback and dynamic DOM construction share this store. Native drag handlers, interval, puzzle queue and asynchronous Worker/Comlink messages are one user flow. The 1.0.0 repeat API differs from 2.8.0.

Compiling only the timer cannot remove the game runtime: the grid still needs it. A future whole-game trial must preserve the unchanged puzzle algorithm, worker and transport, test generated puzzles, fast drag/backtrack/reset/win, timer start/stop, lifecycle and worker failures. Comlink remains a dependency even if Lume is eliminated.

### Cost Analyzer: one store by design

The [store's rationale](https://github.com/sathvikc/copilot-cost-analyzer/blob/1a5ca8d024fe32b2098083c2f29260f34a2a287f/src/ui/store.js) explains why it uses one property-tracked store instead of multiple bindings and cross-store imports. The [entrypoint](https://github.com/sathvikc/copilot-cost-analyzer/blob/1a5ca8d024fe32b2098083c2f29260f34a2a287f/src/ui/app.js) loads Lume via a URI from [the extension host](https://github.com/sathvikc/copilot-cost-analyzer/blob/1a5ca8d024fe32b2098083c2f29260f34a2a287f/src/extension.js#L420-L444), then binds the body. Six effects include conditional tabs and cross-module rendering. Native RPC and asynchronous data update selection, arrays, summaries and filters. There are 13 literal data-bind attributes (session count appears twice).

The exact registry module it loads, dist/index.min.mjs, has no syntactic imported-file dependency and is already 5,574 raw / 2,279 gzip-6 / 2,259 Brotli-4 bytes. These are local file compressions, not actual HTTP transfer or webview startup (VS Code reads local webview assets; packaging is separate). Removing that file alone recovers at most its bytes before replacement helpers. A real study must preserve webview URI/CSP/resources, mock RPC with disposable public test data, validate session/filter/tab behavior and separately measure startup and packaged size. Do not make authors split stores just to help a compiler.

### After Bills: a toast looks independent until you follow the store

[Toast](https://github.com/sathvikc/after-bills/blob/71d40b3905171883a3af650b4831da0323bcc937/src/js/ui/toast.js) uses the same exported UI store as charts, settings and transactions. It adds a dismiss method, keeps action callbacks in a repeat list, and manages focus/popover/timers. [Shared state](https://github.com/sathvikc/after-bills/blob/71d40b3905171883a3af650b4831da0323bcc937/src/js/state/store.js) includes persistence, the lock and interactive view state. Ten modules directly import Lume; the scan sees 22 repeat, 16 effect, 11 watch, eight batch and eight cleanup-group calls.

The HTML preloads six exact vendored Lume module bodies: 49,929 raw / 14,909 gzip-6 / 15,417 Brotli-4 bytes independently compressed. The service worker and cache policy determine actual transfer, not tested here. A rewritten toast cannot recover these shared bytes and may add a scheduler. Whole-PWA conversion also needs offline/reload/update, lock, IndexedDB, backup and monetary-result parity using the official demo book, never personal finances.

## Which ownership contract is worth trying?

Keep ordinary JavaScript and the current runtime by default. Do not mandate signals, new syntax, or smaller stores.

| Approach | Decision |
| --- | --- |
| Infer connected regions from ordinary JS/HTML entry graph | Prefer first: no source/workflow changes. Strict refusal for unknown behavior. |
| Optional entry/ownership declaration in build config, ordinary mount/cleanup functions for reusable regions | Preferred minimal explicit contract if inference is insufficient. Does not make unsupported operations safe. Measure source adaptation separately. |
| New public signals/region API or compulsory split state | Not justified. Shared stores are deliberate in these apps. Consider only after a real side-by-side success. |

The minimum useful optional contract, **not a new runtime API**, is:

1. **Explicit entry graph and Lume version.** Resolve every reachable module and store alias. Keep shared stores in one region; a property partition is allowed only if identity, enumeration, reflection, cross-slot effects and global batch are preserved.
2. **Actual DOM ownership and lifetime.** Clone versus existing-node adoption are different operations. A page may own its lifetime; a reusable region needs a disposer. Start with existing [cleanup groups](../../../docs/api/addons/createCleanupGroup.md), [cleanup rules](../../../docs/guides/cleanup-and-dispose.md), watch, batch and native callbacks. Do not silently remove retained on() listeners or invent cleanup guarantees. Preserve version-specific behavior.
3. **Known external behavior.** Preserve ordinary functions. For strict standalone, prove or allowlist imports, globals and native operations. Unknown aliases, dynamic/reflective callers, coercion and runtime references refuse. A denylist chasing new spellings cannot prove complete runtime independence. Independent review caught exactly these classes of failure in the closed-clone study.
4. **Three honest outputs.** Ordinary optimized bundle (may include runtime); fully standalone native JS for proved graphs; or proxy-free slots where the remainder explicitly retains its runtime. The last mode is not runtime elimination. Strict mode emits nothing for a refused graph; mixed mode retains the entire connected ordinary region with one compatible runtime. No fallback after partial writes.

## The next gate

Keep the [Docs search no-go](../SEARCH-OWNERSHIP-STOP.md) and mixed-cache result visible. Do not widen the compiler to fit the whole game or webview in one attempt. Zip's timer chain is a useful property-graph experiment, not a whole-route win. Find a complete connected region whose lifetime and behavior can be proved; use the strongest ordinary pinned bundle as baseline.

Before calling output standalone, require no residual Lume loads or implementation, verified across the full output/import graph and browser/host requests. Count generated helpers, whole cold/warm route journeys and cached ordinary paths, not a deleted import. Keep the prior web-route gate of at least 1 KiB and 5% full cold gzip saving with no navigation growth; for local webviews measure packaging and actual startup separately. Require behavior, negative controls, DOM identity, ordering, errors, focus, cleanup, worker/RPC messages and repeated observations; measure interaction/memory against ordinary and A/A baselines.

No qualifying new full route was established. Real Docs counter and copy remain research evidence. There is no new generated app, coverage percentage, speed claim or v3 runtime proposal.

## Replay

Run from a disposable research checkout at this revision, with pinned development dependencies (npm ci --ignore-scripts). Clone the three public repos into a separate directory at the exact revisions above. Do not start applications or access user data.

~~~sh
mkdir -p consumers archives
git clone https://github.com/sathvikc/linkedin-zip-puzzle.git consumers/linkedin-zip-puzzle
git -C consumers/linkedin-zip-puzzle checkout 0cdb07eec1824edf27e5dd1edcd28e9fd49918fd
git clone https://github.com/sathvikc/copilot-cost-analyzer.git consumers/copilot-cost-analyzer
git -C consumers/copilot-cost-analyzer checkout 1a5ca8d024fe32b2098083c2f29260f34a2a287f
git clone https://github.com/sathvikc/after-bills.git consumers/after-bills
git -C consumers/after-bills checkout 71d40b3905171883a3af650b4831da0323bcc937
npm pack --ignore-scripts --pack-destination archives lume-js@1.0.0 lume-js@2.2.1
node research/lume-to-vanilla-js/consumer-ownership-study/survey.mjs consumers archives
~~~

Compare [receipt.json](receipt.json). Static scan ran with Node 24.24.0, TypeScript 5.9.3 and the research checkout's esbuild 0.25.12. It uses no app build, browser, source rewrite or private repo content.
