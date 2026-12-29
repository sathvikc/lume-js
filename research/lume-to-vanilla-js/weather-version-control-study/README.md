# Weather benchmark: ordinary 2.2.1 → 2.8.0 control

**Decision: the tested non-geometry behavior carries over; natural scroll position does not fully match.** Keep version migration separate from compilation. This is an ordinary runtime replacement experiment on unchanged public benchmark code, not a compiler output, source change, production adopter or universal compatibility claim.

The [original baseline](https://github.com/sathvikc/lume-js/blob/f132db11a89eeacafa872d3c6eb1e8ce03b4e18e/research/lume-to-vanilla-js/compiler-exit-contract-study/README.md) is public [Weather Front](https://github.com/Lissy93/framework-benchmarks/tree/f43051c342b14f0d7e5af3989b338a1b1f2140a3/apps/lume-js) at exact revision f43051c342b14f0d7e5af3989b338a1b1f2140a3. Its HTML still declares CDN Lume 2.2.1 (the package manifest specifies ^2.2.1, the lockfile resolves 2.0.1). Both arms intercept that same declared request locally: the original CDN asset verified against npm 2.2.1, or the exact full published 2.8.0 global asset. The latter was retrieved from the cached npm archive offline and verified against the lockfile integrity.

- CDN 2.2.1 global SHA-256: e1d48ce280e2feaa3ac9f839a7075afd49fbf68244aff758fa5f9f579dccdac3.
- Published 2.8.0 global SHA-256: dcb7a24d397438b2361642ac64af7ba053f5d777b2cb567dd34530d7a87f5a85; archive SHA-256 b2b36dfae0f9d81d4550f99f267563a769c4125e6879503f3c3875e1feec8429.

## Behavior

Four isolated real Chromium runs, rotated in 2.2.1 / 2.8.0 / 2.8.0 / 2.2.1 order. Each passed all 13 original browser checkpoints; **all 52 enriched non-geometry observations matched**, including full current-weather values, forecast labels/content, original node identity, keyboard focus/expand/collapse, scheduled scroll call, stale-request suppression, 7→5 row removal and subscription cleanup, 5→7 fresh identities, injected HTTP error/recovery and persisted location reload. Every original baseline field still matches. The repository mock lacks pressure_msl, and both show the original `NaN hPa`; no unrelated fix was made.

Each run had 10 actual local mock fetches, two locally fulfilled CDN requests, zero live external requests, zero geolocation attempts and zero page errors. The one recorded console error per run is the intentionally injected HTTP 500. Source hashes and the repository's no-change diff were checked.

## Scroll and visual evidence

Natural scroll geometry is a separate compatibility requirement. These are observed scrollY values in CSS pixels, not a proven cause or a claim of a library bug:

| Checkpoint | 2.2.1 a | 2.8.0 a | 2.8.0 b | 2.2.1 b |
| --- | ---: | ---: | ---: | ---: |
| Five-day shrink | 0 | 153 | 153 | 0 |
| Seven-day regrow | 153 | 128 | 128 | 153 |
| Reload saved location | 153 | 128 | 153 | 153 |

Some natural geometry differs consistently in these two samples per version, and other checkpoints vary within a version. We did not normalize that away or infer the mechanism. Natural final screenshots: [2.2.1 a](natural-221-a.jpg), [2.2.1 b](natural-221-b.jpg), [2.8.0 a](natural-280-a.jpg), [2.8.0 b](natural-280-b.jpg). The 2.8 A/A natural screenshots differ.

For a separate controlled screenshot, the test explicitly scrolls to the top and waits for settled rendering. All four 390×844 PNGs are pixel-identical; the location heading top is 348 pixels in all four. [Representative controlled top view](controlled-top.jpg). These JPEGs are compressed captures at original viewport size; the receipt records raw screenshot and RGB pixel fingerprints, and all pairwise pixel comparisons. Controlled top equivalence does not establish natural-scroll equivalence or universal visual parity.

## Version bytes, not compiler savings

| Actual full ordinary global script | Raw | Gzip 6 | Brotli 4 |
| --- | ---: | ---: | ---: |
| 2.2.1 | 16,633 | 5,978 | 6,061 |
| 2.8.0 | 23,239 | 8,698 | 8,922 |
| Increase | 6,606 (39.7%) | 2,720 (45.5%) | 2,861 (47.2%) |

These are local compression measurements of the exact global build only, not package-wide, actual HTTP transfer or elapsed performance. Version growth must not be credited to or hidden within a future compiler comparison.

## Next compiler gate

A later meaningful native output trial must compare the same pinned ordinary runtime, separately keep migration findings, and handle dynamic keyed membership/removal/reuse, actual subscription cleanup, async stale ordering, native focus/timers/storage, complete executing host graph and natural-scroll behavior. A fixed closed permutation is not this dynamic list. Investigate the scroll difference separately with the owner's decision; this study does not approve any source fix, migration or compiler implementation. No more synthetic trials are needed now.

## Replay and evidence

[Actual browser harness](weather-migration.mjs), [comparison script](compare-weather-migration.py), [compact summary](weather-migration-summary.json), [raw compressed receipt](weather-migration-receipt.json.gz). The receipt preserves the earlier first pair plus the final four rotated runs. Prepare the exact original public benchmark and 2.2.1 archive/CDN asset as in the baseline study; retain its original weather-baseline.json for field-by-field comparison. In the same disposable compiler-public-weather directory, obtain the exact npm 2.8.0 archive (the following offline command requires it cached) and extract without running package scripts:

~~~sh
npm pack --offline --ignore-scripts lume-js@2.8.0
mkdir -p pinned-280
tar -xzf lume-js-2.8.0.tgz -C pinned-280
# Copy both study scripts here, then:
node weather-migration.mjs 2.2.1 a > migration-2.2.1-a.json
node weather-migration.mjs 2.8.0 a > migration-2.8.0-a.json
node weather-migration.mjs 2.8.0 b > migration-2.8.0-b.json
node weather-migration.mjs 2.2.1 b > migration-2.2.1-b.json
python compare-weather-migration.py
~~~

Node 24.24.0, Chrome 156.0.8078.4, the prior pinned Playwright, Pillow for screenshot comparison. Natural scroll positions may vary on replay; the comparison retains the raw observations rather than asserting exact geometry. No compiler transform, grammar expansion, source edit or deployment.
