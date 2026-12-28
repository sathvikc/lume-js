# Fixed-schema accessors vs Proxy: real webview experiment

**Decision: no adoption.** The actual public Copilot Cost Analyzer webview runs with a fixed-schema, shallow accessor representation instead of its original Proxy. Its observed behavior matches the original under the synthetic host tests. The guarded candidate is larger, and actual browser interactions do not demonstrate a repeatable speed benefit. Keep this as research; do not change Lume's default runtime or make authors split shared stores.

This is **mode 3**, not standalone conversion. The generated variant retains the pinned Lume.js scheduler, subscriptions, dependency tracking, bindDom and effect implementations. It is not runtime-free JavaScript.

## What actually changed

The exact public [Copilot Cost Analyzer 0.9.0 source](https://github.com/sathvikc/copilot-cost-analyzer/tree/1a5ca8d024fe32b2098083c2f29260f34a2a287f) uses Lume 2.2.1, confirmed from its lockfile and exact npm archive SHA-512. No app source, markup, CSS, data or public branch was changed. The extension normally injects the Lume module URI; our disposable local host supplies that same URI slot, with a synthetic RPC implementation (no actual VS Code session, Copilot logs, credentials or filesystem access).

The explicit [graph resolver](graph.mjs) sees the 14 reachable local modules, 29 own data fields in a fresh literal, 112 direct lexical owner references (36 root writes, 68 reads, eight nested method calls), one initializer call, one body binder, six effects and 13 static native binding targets. The exact source graph, resolved edges, source hashes, field names and refusal diagnostics are in [receipt.json](receipt.json). It includes the intentionally exported single store, but all known local aliases resolve to it; the initializer's returned owner is unused. No direct observed nested write or store escape outside the declared initializer/binder is admitted. This is a bounded closed-module and trusted host contract, not a proof of arbitrary JavaScript or external observer behavior.

The [generator](runtime.mjs) retains the actual pinned state construction, scheduling, brand, subscriber registration, before-flush and effect observation logic. It replaces only Proxy get/set interception with one property accessor per fixed own field. A shallow array or object retains the same original reference instead of inventing nested reactivity. Guarded unknown keys, property descriptor shapes, initial object prototype and schema mutation are refused. App code keeps writing normal properties:

~~~js
// Existing app code stays as authored.
store.filterSearch = 'billing';
store.timeOffset--;
~~~

The generated [readable state source](fixed-state.generated.js) and [minified runtime](generated.mjs) show the actual substitution. This generator intentionally targets the known 2.2.1 source SHA and does not claim compatibility with modern 2.8.0 or future v3. The package's original [MIT license](LUME-2.2.1-LICENSE) is included.

## Results

Three roles: exact released minified module, ordinary minified source from the exact same package, and that same ordinary-source build with the accessor substitution. The two source builds use identical esbuild 0.27.0 options and MIT banner.

| Runtime module bytes | Raw | Gzip 6 | Brotli 4 |
| --- | ---: | ---: | ---: |
| Released registry module | 5,574 | 2,279 | 2,259 |
| Same-tool ordinary Proxy | 5,575 | 2,387 | 2,378 |
| Guarded accessor | 5,995 | 2,539 | 2,557 |

The guarded accessor costs **420 raw bytes, 152 gzip bytes (+6.4%), 179 Brotli bytes** more than the same-tool ordinary alternative. It is also larger than the exact released module. Across all 18 actual cold local page responses, ordinary raw bodies are 188,449 bytes and accessor bodies are 188,869 (+420); independent per-file gzip/Brotli sums are 60,104/61,233 versus 60,256/61,412. The registry comparison is 188,448 raw, 59,996 gzip, 61,114 Brotli. The loopback browser fetched uncompressed responses; compression figures are local calculations, not CDN or VS Code transport measurements. No package or webview deployment size claim.

### Browser correctness

Exact original HTML/JS/CSS served under the same-origin local webview mock. Six actual contexts (three runtime roles across full and estimated data), 20 same-flow full-data DOM/input/focus/RPC snapshots and three estimated opt-in snapshots per role. The full route covers search, workspace filter, date-preset and previous-day navigation, keyboard session selection, expanding timeline and conversation, all six additional tabs, back navigation, delayed asynchronous responses, sync notification, expected detail RPC failure and recovery. Ordered DOM and exact RPC history match. No unexpected browser error or external network request. The application has no separate paging or user-driven sort control here; time navigation and existing ordered lists/tables are retained, not fabricated new UI coverage.

An additional independent generic browser binding lifecycle runs for each role: typed input updates the fixed native field through the real bindDom delegated dynamic lookup; bound text and disabled state update; unbind stops both directions; remount resumes updates; a second owner with different keys and dynamic effect dependencies behaves identically. Unit state tests cover conditional effect tracking, coalesced writes, equality including NaN/-0, shallow array alias identity, before-flush and disposer behavior. Twenty-one negative source/markup mutations refuse before emission and nine runtime schema misuse cases throw; descriptor reflection visibly differs and is deliberately refused at the source boundary, not claimed equivalent.

[Actual synthetic webview screenshot](webview-example.jpg). The ordinary and accessor JPEGs captured after semantic checks were byte-identical in the test environment; one copy is retained. Only authored synthetic session labels/data are shown. A first added failure/recovery trial revealed a baseline-only screenshot side effect (Playwright left empty style attributes on input elements after hiding the text caret). The corrected harness takes screenshots **after** all semantic snapshots; no application DOM normalization is used.

### Speed and memory

Two rotated rounds, 16 actual input/filter interactions per arm (96 observations total). Values are milliseconds, median / p95.

| Role | Filter mutation, run 1 / run 2 | Two-frame proxy, run 1 / run 2 |
| --- | --- | --- |
| Ordinary Proxy | 16.15 / 28.4 ; 18.3 / 203.7 | 34.6 / 67.7 ; 48.8 / 375.7 |
| Accessor | 17.95 / 26.6 ; 21.55 / 86.9 | 48.25 / 54.2 ; 49.65 / 247.5 |
| Identical ordinary A/A | 23.1 / 63.8 ; 22.75 / 57.5 | 50.4 / 116.8 ; 50.15 / 264.2 |

The candidate mutation medians are actually slower in both rounds; tails are noisy even on identical ordinary inputs. Startup-to-settled (includes local host mock and two frames) is 235.2/228.5 ms ordinary, 280.2/255.6 accessor and 571.7/210.0 ordinary A/A. This is not evidence of speed improvement, and the noisy measurements do not establish a general regression either.

After three real reload/remounts and forced GC, every arm reports 1 document, 9,071 DOM nodes and 862 JS event listeners. JS used heap ranges 3,034,280–3,042,080 bytes ordinary, 3,040,708–3,041,564 accessor, 3,022,668–3,048,120 ordinary A/A. These ranges do not demonstrate a memory advantage.

This is CPU-to-visible-list update plus frame-proxy timing from the actual browser on a local 160-session synthetic dataset. It is not INP or real VS Code extension startup. A/A uses identical ordinary code. No isolated artificial property-read loop was used to manufacture a speed win. Memory values are finite forced-GC renderer snapshots, not process RSS or leak proof.

## What the evidence means

- This supports a narrow optional fixed-schema proof for a real shared store, without rewriting it into many islands. It **does not** establish a better default representation or a standalone compiler.
- A Proxy intercepts dynamic addition, descriptors and unknown accesses. Accessors cannot match arbitrary reflection, identity of aliased initializer objects, new properties or unknown dynamic keys. The accepted source subset is a fresh private static-schema literal, known local owner references, explicit trusted binder/dynamic runtime entry, stable original markup and ordinary browser/host behavior. Arbitrary ambient access, prototype patching, hidden outer scripts, unknown callbacks/owner aliases and reflection are not proved. Unknown reads could silently differ; refuse them statically, not by relying on a runtime guard.
- Independent review reproduced the exact graph, output hashes and positive shallow-state test. It also found the generic scanner still accepts some nested destructuring assignments, optional direct owner method calls and dynamic nested calls. None occur in the pinned webview graph. Those accepted spellings are unproved: the scanner is not a production safety gate, and the negative adoption result does not justify chasing them in this experiment. Any production compiler needs a full graph/dependency and ambient allowlist, actionable refusal with source locations, source maps, exact API and version compatibility, and independent real-browser proof. Do not infer equivalence merely because 112 lexical references are accounted for. The shallow nested references in *this pinned* 2.2.1 runtime are ordinary data, not reactive nested proxies.
- App-wide byte, interaction and lifecycle benefit remain the adoption gate. This candidate retains the runtime, costs more and offers no proven user-facing benefit. Do not pursue more guard removal or benchmarking until a specific adopter problem justifies it. Prefer genuine route-level runtime elimination (as in the earlier Docs counter/copy results) only where the whole connected route and mixed-cache proof passes. Buildless Lume remains useful as-is.

## Replay

Use a disposable directory with these three research scripts and exact public clone. The verifier uses a local Chrome for Testing headless shell 156.0.8078.4 (the same archive as the preceding closed-clone study), Node 24.24.0, esbuild 0.27.0, TypeScript 5.9.3, jsdom 25.0.1 and Playwright 1.64.1. The current relative directory layout is:

~~~text
workspace/
  accessor-study/       # graph.mjs, runtime.mjs, verify.mjs, pinned dev tools
    package/            # extracted exact registry source
  consumer-study/       # lume-js-2.2.1.tgz
  consumers/copilot-cost-analyzer/
  docs-exact/node_modules/playwright/
  browser-shell/chrome-headless-shell-linux64/chrome-headless-shell
~~~

In a disposable environment:

~~~sh
mkdir -p consumers consumer-study accessor-study docs-exact
git clone https://github.com/sathvikc/copilot-cost-analyzer.git consumers/copilot-cost-analyzer
git -C consumers/copilot-cost-analyzer checkout 1a5ca8d024fe32b2098083c2f29260f34a2a287f
npm pack --ignore-scripts --pack-destination consumer-study lume-js@2.2.1
mkdir -p accessor-study/package
tar -xzf consumer-study/lume-js-2.2.1.tgz -C accessor-study/package --strip-components=1
(cd accessor-study && npm init -y && npm install --ignore-scripts --save-exact esbuild@0.27.0 typescript@5.9.3 jsdom@25.0.1)
(cd docs-exact && npm init -y && npm install --ignore-scripts --save-exact playwright@1.64.1)
curl -fL https://storage.googleapis.com/chrome-for-testing-public/156.0.8078.4/linux64/chrome-headless-shell-linux64.zip -o chrome.zip
echo 'c3e50596aef52c58f8fda3c6b3411c33d34c88b177b3ed1c2243359fd3b8ba20  chrome.zip' | sha256sum -c -
unzip -q chrome.zip -d browser-shell
# Copy graph.mjs, runtime.mjs and verify.mjs here before running.
(cd accessor-study && node verify.mjs)
~~~

Generated modules, screenshots and a receipt are local results. Source identities, graph, output bytes, observed behavior and refusal tests are reproducible; timings, heap and screenshots can vary across systems. No physical VS Code extension host or other browser/old-browser-floor is verified. No production compiler or runtime, adopter, main branch, publication or release was changed.
