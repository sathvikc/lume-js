# Closed cloned-template compiler experiment

**Verdict: keep this as optional research.** A second real Lume Docs program can run as generated native JavaScript without a Lume runtime on that page. The code-copy region saves 2,305 gzip bytes (22.4%) on the primary cold route versus the strongest tested ordinary source bundle. However, a reader who also visits search transfers 558 additional gzip bytes versus the cached shared Lume runtime. That misses our existing no-journey-growth gate. Do not switch the default, ship a compiler, or change the Lume.js/Docs runtime based on this result.

## What actually converted

The input is the unchanged [Lume Docs 0.44.9 copy-code browser program](https://github.com/sathvikc/lume-docs/blob/b4a9a137cfdba61e438f6564d6fc5ebfe6cf3027/src/copy-code.js), generated from the actual public documentation with the existing `theme.copyCode: true` opt-in. The own-site default is still copy-disabled. Both original script and rendered template are accepted; the tool changes only served asset wiring (omit the Lume script for copy pages and replace the copy script body with generated output). Search and non-copy pages are untouched. The three existing research compiler entrypoints refused this input. This is another observed original-program acceptance, not an update to the frozen 1/13 adoption score from a different Docs revision.

Each snippet owns its own local store and cloned template. The parser locates the state/bind sites and private lexical owner with TypeScript symbols. The emitted layout plan uses the actual parsed template, fixed descendant indexes, native text operations and inert attributes, and a native click listener. The authored clipboard capability, visibility, trusted event, async race and detach checks remain in the output. It does not call a general DOM binder, use a Proxy, import Lume, or load a hidden fallback. The small generated helper preserves equality, microtask coalescing, ordered writes and synchronous explicit batches for this owner. It guards the original template and primitive fields.

The improvement is not just replacing an import: the three mutable fields (`status`, `statusLang`, `statusDir`) get an update plan. Four immutable fields (`buttonText`, `buttonLang`, `buttonDir`, `copy`) are initialized once and have no update machinery. The [generated readable script](generated-copy.js) contains the original application logic with these explicit owner operations, rather than an app-specific handwritten clipboard replacement.

The independent reviewer found two real counterexamples in the [first checkpoint](https://github.com/sathvikc/lume-js/commit/d47ea95aa56cbd70efe6a1649909e21e0f68b44b). Both are now refused before emission. The original Lume runtime defers a nested owner's DOM update when an object-key coercion re-enters a different owner during a global batch; the old private batch helper updated it too early. A hidden `window['Lume'].batch(...)` call also survived the first identifier scan, making the output depend on a runtime it no longer loaded. The browser verifier now replays both original-runtime witnesses and confirms early refusal of the unsafe programs.

The corrected proof accepts dynamic property keys only when it resolves non-reserved primitive literals, literal-only local assignments, or all invocations of a closed const-arrow parameter. It refuses unknown values, compound/destructuring/update/loop writes and escapes. Alternate global bracket spellings, direct ambient-object aliases and known reflective paths are refused. The original public Docs program still produces the identical readable generated script. The generated real artifact is checked for explicit Lume, Proxy or import identifiers. This is not a proof that arbitrary JavaScript can never access an ambient global.

The original ten negative source mutations are refused: ordinary/shorthand store escape, dynamic key, method reassignment, unknown effect, ordinary/shorthand JSON alias escape, direct store read, async batch, unknown handler. Sixteen additional reviewed key/ambient-access variations are also refused (26 total); the receipt records each diagnostic. A separately authored synthetic clone with different names, two independent instances, text and title bindings also passes actual browser parity. This synthetic holdout checks that the emitter is not hard-wired to copy-code names; it is not another production adopter.

## Actual bytes and behavior

The ordinary comparator bundles the **same authored app** from the exact Lume.js 2.8.0 registry source using esbuild 0.27.0, ES2020, minified IIFE. Both package ESM and direct registry-source entries were measured, and the smaller source bundle was used for the full browser trial. Separate copy-only source runtime plus minified original app costs 3,886 gzip bytes, also larger than the combined direct-source bundle. The shared comparator uses Docs' exact seven-export runtime and minifies the original copy application with the same tool; search stays on that shared runtime.

| Script body, bytes | Raw | Gzip 6 | Brotli 4 |
|---|---:|---:|---:|
| Existing copy application | 2,637 | 1,093 | 1,101 |
| Minified copy application (shared runtime separate) | 1,561 | 790 | 787 |
| Docs shared runtime | 12,820 | 5,289 | 5,408 |
| Package ESM ordinary app bundle | 9,370 | 4,002 | 4,076 |
| Direct registry-source ordinary app bundle | 8,652 | 3,703 | 3,767 |
| Generated standalone copy application | 3,280 | 1,398 | 1,391 |

Actual Chromium loopback HTTP bodies include HTML, CSS and requested assets, not merely JS. Each journey starts in a fresh context. The server sends explicit encoding and max-age caching; all roles use the same document content. The last revisited page transfers zero body bytes in every tested encoding and role.

| Actual root-route journey, gzip bytes | Shared ordinary | Direct ordinary bundle | Generated |
|---|---:|---:|---:|
| Cold Quick start | 12,667 | 10,274 | 7,969 |
| Quick start → Writing → CLI → Quick start | 23,070 | 20,644 | 18,339 |
| Quick start → Writing → Search → CLI → Quick start | **55,090** | 57,953 | 55,648 |

Subpath `/lume-docs/` cold is 12,672 / 10,280 / 7,975; its reading-only journey is 23,104 / 20,672 / 18,367; reading plus search is 55,181 / 58,038 / 55,733. Identity, Brotli and asset-by-asset receipts are recorded in [receipt.json](receipt.json). Transfer only, not real CDN bandwidth.

- 48 actual behavior/fallback contexts across both mounts, 320/1280px and three roles. Eight same-route snapshots per normal context match exactly (control DOM/labels, copied code bytes, focus and pending attempt counts). Trusted keyboard/pointer, untrusted clicks, two independent snippet controls, failure, delayed completion ordering, hidden code, detached control and duplicate script execution agree. Missing clipboard, missing native visibility and JS off remain selectable content without controls.
- Six additional localized contexts with public content, existing RTL configuration and escaped Arabic label. English fallback success is `en/ltr`, local rejection `ar/rtl`; no interpreted label markup. Localized content here is an explicit presentation fixture, not a translated source corpus.
- Three native Chromium ephemeral-context clipboard tests, one per role. The fixture's exact 43-byte known code is written and read back correctly. No personal or remote clipboard was used.
- Two rotated 16-click rounds per role including an identical-shared A/A (128 observations total): generated click-to-status mutation median 0.40 and 0.40 ms versus direct ordinary 0.55 and 0.40 ms. Double frame proxy median/p95 generated 28.4/35.8 and 29.25/38.5 ms versus direct ordinary 29.3/34.4 and 29.4/30.5. The identical-shared A/A mutation p95 varied from 1.0 to 2.6 ms across the four same-code arms; sampled frame tails also varied. The second generated frame p95 was 8.0 ms higher than direct ordinary and within the proposed absolute 10 ms tolerance, but this is not a speed improvement. No speed claim and not INP.
- After four repeated navigation pairs and forced GC, both rounds report 2 documents, 323 nodes and 5 event listeners for generated; ordinary direct 2/323/10; shared 2/324/10. JS used heap is 752,772 / 820,076 / 827,028 bytes (generated / direct / shared). These finite CDP snapshots are not proof of leak freedom or general memory reduction.

Production Lume source was unchanged: existing validate passed all 652 unit tests, 100% statement/branch/function/line coverage, size, lint, type and docs checks. All 45 existing Chromium tests passed. All 274 existing compiler research tests passed, including earlier counter controls. The new research code and artifacts are separate from shipped source and package contents.

## Limits and next investment

This is a narrow source-preserving experiment, not a general-purpose compiler or equivalence proof. It assumes trusted frozen HTML and a private clone/store lifetime. The template contract guard checks the actual clone before binding; initial primitive fields are validated, and later writes reject nonprimitives. The emitter does not support arbitrary dynamic data, other host scripts or unproved ambient aliases mutating the connected ownership graph, monkeypatched platform methods, live bindings, form controls, rebind/dispose APIs, custom elements, observable reflection on the store, effects, dynamic keys, or custom handlers. The syntactic checks do not establish arbitrary JavaScript equivalence; invalid runtime data can still fail at a later write, after earlier legitimate writes. A production compiler would need a validated complete data/ownership contract before any writes, strong diagnostics, a single shared semantic pipeline, source-map/debugging, and independent real alternate-app acceptance. It cannot silently call an unsupported projection standalone. No Firefox/WebKit, old browser floor, physical iPhone, real CDN or external private corpus claim.

For v3, the strongest ownership idea is an optional explicit private-region contract (fixed templates, known primitive slots, local writes and lifecycle), not new proxy-free defaults or custom syntax. The existing buildless library remains sound. Continue using ordinary bundling for mixed search/read journeys, and consider the optional independent artifact only when its deployment benefit and compatibility are actually established.

## Replay

In a disposable directory, use exact public source and pinned development tools. The browser version used is Chrome for Testing headless shell 156.0.8078.4, archive SHA-256 `c3e50596aef52c58f8fda3c6b3411c33d34c88b177b3ed1c2243359fd3b8ba20`; browser capability may vary elsewhere. No tool is a new runtime dependency.

```sh
git clone https://github.com/sathvikc/lume-docs.git docs-exact
git -C docs-exact checkout b4a9a137cfdba61e438f6564d6fc5ebfe6cf3027
(cd docs-exact && npm ci --ignore-scripts)
mkdir tools
# Copy the three .mjs study scripts from this directory into tools/.
(cd tools && npm init -y && npm install --ignore-scripts --save-exact esbuild@0.27.0 lume-js@2.8.0 typescript@5.9.3 jsdom@25.0.1)
curl -fL https://storage.googleapis.com/chrome-for-testing-public/156.0.8078.4/linux64/chrome-headless-shell-linux64.zip -o chrome.zip
echo 'c3e50596aef52c58f8fda3c6b3411c33d34c88b177b3ed1c2243359fd3b8ba20  chrome.zip' | sha256sum -c -
unzip -q chrome.zip -d browser-shell
node tools/prepare-closed-clone.mjs
node tools/verify-closed-clone.mjs
```

The verifier produces `tools/generated-copy.js` and `tools/receipt.json`. Timing observations are expected to vary; output and trace/transfer assertions are the proof. [manifest.json](manifest.json) pins actual source and generated artifact hashes.
