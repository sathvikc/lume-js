# From an admitted entry to an inspectable patch

**Decision: keep this as a small experimental workflow.** The previous studies proved individual outputs, but their scripts only generated benchmark variants. This experiment puts two proven modes behind the same explicit, no-overwrite command. It does not add compiler grammar or claim arbitrary JavaScript support.

A registered entry needs a reviewed source/host fingerprint, requested mode and exact output fingerprints. The tool reads its own checked-in [registry](entry-proof-registry.json), never a proof record supplied by the caller. The registry is trusted research source under review, not a cryptographic trust service or a security sandbox. Its provenance identifies the earlier proof and the actual scoped replay in this study.

## What the command can do

| Registered entry | Requested and emitted mode | Actual patch |
| --- | --- | --- |
| Docs copy on the install page | `standalone-entry` | Exact previously verified native copy script, new entry-only script URL and removal of the vendor tag on that page. |
| Docs isolated counter | `standalone-entry` | Exact previously verified native inline script and its updated hash-based CSP in the original sandboxed frame. |
| Docs body search | `selective-retained` | Exact corrected combined permutation bundle. Lume remains inside the bundle, despite no global Lume identifier. |
| Independent renamed reading meter | `standalone-entry` | Native generated JavaScript in a one-script page, with new scoped browser evidence. |

The three Docs entries use the identical original 33-file root/body/copy-enabled site. The complete file inventory must exactly match the trusted fingerprint. A patch changes only the named route and, where necessary, adds a new script under a unique URL. It does not replace shared scripts used by other routes. Other entry points and downloads remain untouched. `wholeHostRuntimeEliminated` is always false. No whole-site or public deployment claim.

Ordinary optimized output still uses conventional bundling. This proof-bound emitter deliberately does not add a separate ordinary bundle option, an automatic fallback or a mandatory build pipeline.

## Try the existing proven copy entry

In the disposable replay directory described below:

~~~sh
node entry-emitter.mjs docs-copy standalone-entry ../docs-exact/dist-perm-root-body-1 copy.patch.json
~~~

The command writes a single inspectable JSON patch, with actual HTML/JS strings, each output SHA-256, expected input-host SHA-256, provenance, requested and output mode, and whether runtime implementation remains. No application file is edited or deployed. [Renamed meter example patch](renamed-meter.patch.json) shows the generated native script and host changes directly.

For the actual search entry, a standalone request is refused:

~~~sh
node entry-emitter.mjs docs-search standalone-entry ../docs-exact/dist-perm-root-body-1 refused.patch.json
~~~

The result is `MODE_MISMATCH`, output mode is null, exit code 2, and no file is created. Use `selective-retained` only if that is desired. Omitting the output filename prints a decision without writing. Unsupported entries or modes are refused before reading the host. A valid patch is staged next to its destination and linked into a new filename without replacing an existing one (Linux tested). The tool writes only the requested patch manifest, not a package or a site.

## Proof

Four admitted entries were tested in eight actual Chrome 156 contexts, original vs emitted patch on the exact host. Scoped observations matched:

- Copy: actual copied code, visible controls and status. The emitted route requests only the native entry script, not the shared library; all other original page assets remain.
- Counter: pointer and keyboard increments, reset, focus and original sandbox/referrer settings. The existing frame/CSP generator is reused. The generated inline script matches the prior artifact exactly; it runs in the isolated frame.
- Search: all 164 original row identities, ranked order, hidden flags, status, no-hit, reset and focused result during reorder. This is the prior corrected specialized script, not standalone search.
- Renamed meter: independent two-field authored example using ordinary state/binding, not selected from a known app. Pointer and keyboard updates, two same-turn programmatic clicks (the synchronous DOM remains 5, then the microtask shows 9), label changes, focus, reset and reload agree. This is one more observed small fixture, not a new app-wide capability.

All eight contexts had no unexpected request or page error. The emitted copy, counter and renamed native entries have no executing Lume global; the search also has no global because it bundles runtime internally, which is why global absence alone is not a standalone proof.

Four successful manifests were checked for exact patch fingerprints and refusal to overwrite an existing file. Fourteen deliberate refusals emitted nothing: wrong mode or whole-host scope, unproved weather (also no host-read for unknown entry), weather presented under an existing entry profile, modified script/markup, added hidden inline or orphan script, missing runtime, extra route, forged caller proof, symlink and a deliberately fault-injected output fingerprint in an isolated registry copy. The original full Docs build was reproduced at the same 33-file digest, and its git-tracked source is unchanged. See the [compressed raw browser/command receipt](entry-emitter-receipt.json.gz) and [replay verifier](verify-entry-emitter.mjs).

This improves the handoff from a proof to a usable experimental artifact: one mode-specific command, exact graph and generated bytes, explicit scope and deterministic refusal. It is intentionally a registry of reviewed cases, **not** an arbitrary-site compiler. A developer cannot make a new entry trusted by supplying a hash; a newly generated proof record would still require independently reviewed behavior and host evidence. The actual weather benchmark remains a useful future holdout, not a supported input. No new size, performance, old-browser or production adoption claim.

## Replay

Use the exact [corrected search permutation study](../search-permutation-study/README.md) replay, including its original Docs checkout/builds, build.mjs, operator.mjs, pinned dependencies and Chrome binary. Also retain the public weather checkout from the [exit-contract study](https://github.com/sathvikc/lume-js/blob/f132db11a89eeacafa872d3c6eb1e8ce03b4e18e/research/lume-to-vanilla-js/compiler-exit-contract-study/README.md) in its disposable sibling location; only its local graph is needed for refusal. The renamed host is generated within the verifier. No live internet is used by the actual browser replay.

~~~sh
cp research-base/research/lume-to-vanilla-js/proof-bound-entry-study/{entry-emitter.mjs,entry-recipes.mjs,entry-proof-registry.json,verify-entry-emitter.mjs} permutation-study/
(cd permutation-study && node verify-entry-emitter.mjs > entry-emitter-receipt.json)
~~~

The verifier writes one local renamed patch example and prints the raw receipt. Node 24.24.0, Chromium 156.0.8078.4, esbuild 0.27.0 and the existing pinned research tools. This research does not introduce a runtime API, alter source, alter an adopter or publish a release.
