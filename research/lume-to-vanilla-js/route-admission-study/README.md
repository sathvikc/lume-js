# When a Docs site can actually ship without Lume.js

**Decision: an opt-in executable-graph gate is useful.** The original Lume Docs source, with its supported search setting disabled, has four measured root/subpath configurations whose executing pages no longer need Lume.js after the two already-proved conversions. With search enabled, the site still needs the shared runtime. Do not switch off search to manufacture a compiler win. Do not offer a blanket “vanilla” switch.

This is an admission and output-plan experiment, not a new runtime, compiler grammar or build feature. It uses the exact public [Docs 0.44.9 source](https://github.com/sathvikc/lume-docs/tree/b4a9a137cfdba61e438f6564d6fc5ebfe6cf3027), unchanged docs content, author-written counter, copy script, downloads and theme. Only supported search/copy/legacy configuration switches, root/subpath mounts and disposable output directories vary.

## The actual graph

All 18 builds contain the 17 actual reading pages and 404; search-enabled builds add an actual search route. The copy-code opt-in enhances 12 reading pages. One actual counter frame is isolated by its source document, sandbox and separate CSP hash. Other ordinary content remains native/static.

| Source configuration | Root and subpath | Strict whole executable output |
| --- | ---: | --- |
| Search off, copy off | 2 | Admitted: compile isolated counter |
| Search off, copy on | 2 | Admitted: compile counter and 12 copy pages |
| Title/body/body-words search on, copy off/on | 12 | Refused: search needs its shared Lume runtime |
| Search off, copy on, legacy SPA recovery on | 2 | Refused: original inline recovery scripts are outside the current proof |

There is a crucial distinction between a site's **executing dependency graph** and all bytes it publishes. The actual config intentionally provides four downloadable sources, including the vendored Lume runtime as a plain source.txt file and its license. The plan preserves every authored download byte. Admitted output has no executing Lume implementation/asset dependency, not “there are no Lume source bytes anywhere in the directory.” Ordinary bundles may also remove the separate global script file while still embedding its implementation; they are not standalone compiler output.

## Admission contract

The [plan](plan.mjs) resolves declared mount/entry, validated route manifest, served HTML, executable script pairs and known source identities. All expected executable assets must exist and no orphan executable file, unexpected HTML, external script, inline handler, executable template, unknown embedded frame or unproved ambient script is silently accepted. The compiled copy template/data are checked; the counter's exact source and sandboxed original frame/CSP must match. Unknown input throws or returns an original-only refusal before creating a strict output.

The two existing source-preserving compilers are reused: [closed copy clones](../closed-clone-study/README.md) and [classic counter](../DECLARATIVE-STUDY.md). There is no new grammar. The generated [counter source](counter.generated.js) and [copy script](copy.generated.min.js) are actual outputs. The copy-readable source remains in the earlier proof. The known generated artifacts have no explicit Lume, Proxy or import in their output; the emitted strict HTML and child script graph are inspected again. Strict output deletes the separate shared runtime asset only when no search/other executable edge requires it. Counter replacement reuses the actual Docs frame/policy renderer so both CSP hashes follow the new script; markup, styles and sandbox remain.

For example, the real copy-enabled Quick start page originally loads:

~~~html
<script defer src="/_lume/lume.global.js"></script>
<script defer src="/_lume/copy-code.js" data-copy-messages="…"></script>
~~~

When the entire site's runtime dependency is proved unnecessary, only the latter script remains, with the same message data and generated native code. No application-source changes, silent fallback, or later-loaded Lume script. With search enabled, the study reports refusal for strict output and retains the ordinary connected search/copy runtime; isolated counter-only and deliberately mixed probes are clearly labeled as partial, not vanilla.

This adapter deliberately uses the pinned actual Docs build, two known compiler rules and trusted frozen static source/HTML. Independent review reproduced the frozen evidence and found synthetic false admissions outside this inventory: active SVG, .htm documents and obfuscated JavaScript URLs containing control whitespace. None occur in the inspected frozen graph. The orphan-executable and ambient-edge claim is therefore only about the known exact artifact. A production gate must use a closed MIME, URL normalization and active-content/file inventory policy, not just extension checks and literal URL matching. These gaps are not repaired or admitted here. The source/asset allowlist and unknown-edge refusal are evidence for that scope, not a general JavaScript dependency verifier, arbitrary plugin support, dynamic app compiler or security sandbox.

## Results: compare the best ordinary path

The ordinary alternatives minify the same actual authored copy/search source, either keeping the shared vendor or bundling each script with the exact 2.8.0 release's direct/package entries. Direct source won these byte comparisons. Counter ordinary bundles have identical authored logic and markup, using only the imports they need. Everything uses the same outer esbuild 0.27.0 minification and compressor. These ordinary artifacts still contain runtime code.

| Actual script body, gzip-6 bytes | Strongest ordinary standalone bundle | Generated |
| --- | ---: | ---: |
| Counter | 2,746 | 1,071 |
| Copy | 3,703 | 1,398 |
| Search title/body/words | 6,923 / 6,925 / 6,925 | Refused |

Observed Chromium loopback body totals include actual HTML, CSS and executable assets, at gzip level 6 with controlled max-age caching. Both original-content mount variants were tested. The earlier web-route adoption threshold is at least 1 KiB **and** 5% full cold-route gzip savings against the best tested ordinary comparator, with no growth on the observed warm/cold journeys. All four admitted configurations pass this bounded threshold:

| Search off configuration | Best ordinary cold | Strict generated cold | Savings |
| --- | ---: | ---: | ---: |
| Root, counter only | 9,385 | 7,659 | 1,726 (18.4%) |
| Subpath, counter only | 9,390 | 7,667 | 1,723 (18.3%) |
| Root, copy enabled (Quick start) | 10,262 | 7,957 | 2,305 (22.5%) |
| Subpath, copy enabled (Quick start) | 10,268 | 7,963 | 2,305 (22.4%) |

| Actual root journey | Best ordinary | Strict generated |
| --- | ---: | ---: |
| Counter-only: reading pages | 15,797 | 15,797 |
| Counter-only: counter → reading → counter | 11,499 | 9,773 |
| Copy enabled: Quick start → Writing → CLI → Quick start | 20,610 | 18,305 |
| Copy enabled: counter → Quick start → counter | 15,813 | 11,782 |

The subpath counterparts are 15,818 unchanged; 11,507→9,784; 20,635→18,330; 15,824→11,796. These count actual requests; every measured final same-context revisit transferred zero HTTP body bytes. This is not real CDN or mobile-network timing.

### Why search stays ordinary

For the actual search-enabled copy configuration, compiling copy alone saves on the reading-only journey but adds bytes to a reader who also searches, because the ordinary shared runtime was already cached. The counter's own isolated inline frame does not remove this cost on paths that never visit it.

| Actual root mix | Ordinary shared | Mixed copy-compiled, search ordinary | Difference |
| --- | ---: | ---: | ---: |
| Title: reading → search → CLI → reading | 21,915 | 22,489 | +574 |
| Body: reading → search → CLI → reading | 46,859 | 47,433 | +574 |
| Words: reading → search → CLI → reading | 46,868 | 47,442 | +574 |
| Body: search → reading → search | 43,628 | 44,219 | +591 |

The reading-only body route still saves 2,305 bytes against the strongest split ordinary bundle, but that does not qualify the whole site or outweigh a different user's navigation. The search-only case (copy off) has a smaller ordinary split search bundle than the shared path; neither is vanilla. Counter-only partial output can save its isolated frame independently, but is not a universal better site strategy against all ordinary alternatives. The default actual config has body search on and copy off; it is not one of the four strict admissions.

## Verification and caveats

108 observed Chromium cache journeys across the 16 search/copy/mount configurations, using the full actual off/body journeys and the mixed journey for title/words at both mounts. Actual copied code/status, counter pointer and keyboard increment/reset, search result/status hashes and native clear behavior are compared across all applicable outputs. Each tested journey's last revisit transfers zero bodies. Strict contexts check no shared runtime request or available Lume global in the executing reading page or sandboxed counter frame. A JavaScript-disabled strict control keeps selectable code and initial counter text. The two legacy configurations retain the original output, with actual legacy hash/query recovery tested separately. No unknown output forced through compilation.

Twelve deliberate graph mutations refuse, including hidden inline script, unknown external URL, unknown template/preload/event attribute, altered copy data/source/template, missing runtime file, orphan JS, extra route HTML and changed iframe sandbox/CSP. Graph-only replay is deterministic. The [first full run](first-receipt.json.gz) and [final full run](receipt.json.gz) have identical 108 journey totals, semantic hashes and request asset sets, with three parallel HTTP request order differences. The compressed final receipt preserves named routes, original source hashes, plan decisions, actual per-request raw/gzip counts, corresponding independently compressed Brotli-4 figures and semantic trace hashes. [Summary](summary.json) is a smaller reviewable view; its [replay comparison script](summarize.mjs) checks both raw receipts. These are loopback transfer and correctness checks, not startup/interaction/memory speed claims or old-browser, physical-device, CDN or public-deployment evidence.

## Where to go next

Make an optional **admission report** the first user-facing tool, not a mandatory new build system. A developer should be able to ask “can this entry/site run without Lume?” and get exact accepted/refused regions, native output only for closed accepted graphs, retained runtime implementation for the rest, and ordinary comparison bytes. Start with real proven route patterns and expose precise reasons, preserve ordinary behavior otherwise. No forced store splits, syntax changes, or blanket fallback labeled vanilla.

The first genuine site-wide positive case is now the existing Docs content in a legitimate no-search configuration. It is not a second unrelated application's proof, and search remains a meaningful feature. Keep this optional research until another actual adopter and full runtime-independent output passed the same gates. The existing [search ownership no-go](../SEARCH-OWNERSHIP-STOP.md) and [mixed journey study](../closed-clone-study/README.md) still apply.

## Replay

Use a disposable directory, exact public Docs clone and this exact research checkout; no application repo files or production deployment change. The actual tested versions were Node 24.24.0, Chromium 156.0.8078.4, Docs' Playwright 1.64.1, outer esbuild 0.27.0, TypeScript 5.9.3 and jsdom 25.0.1; the existing declarative compiler uses the research repo's pinned dependencies.

~~~sh
mkdir route-study
git clone https://github.com/sathvikc/lume-docs.git docs-exact
git -C docs-exact checkout b4a9a137cfdba61e438f6564d6fc5ebfe6cf3027
(cd docs-exact && npm ci --ignore-scripts)
git clone https://github.com/sathvikc/lume-js.git research-base
# Checkout this research revision in research-base, then:
(cd research-base && npm ci --ignore-scripts)
# Copy prepare.mjs, plan.mjs and verify.mjs from this folder to route-study.
(cd route-study && npm init -y && npm install --ignore-scripts --save-exact esbuild@0.27.0 typescript@5.9.3 jsdom@25.0.1 lume-js@2.8.0)
curl -fL https://storage.googleapis.com/chrome-for-testing-public/156.0.8078.4/linux64/chrome-headless-shell-linux64.zip -o chrome.zip
echo 'c3e50596aef52c58f8fda3c6b3411c33d34c88b177b3ed1c2243359fd3b8ba20  chrome.zip' | sha256sum -c -
unzip -q chrome.zip -d browser-shell
(cd route-study && node prepare.mjs && node verify.mjs)
~~~

The verifier writes receipt.json and the actual generated example scripts. Compare a repeated receipt with node summarize.mjs receipt.json first-receipt.json (or the compressed committed receipts). Run with --graph-only for the static plan/refusal check without Chromium. No new runtime API, upstream app change, v3 implementation, merge, tag or publish.
