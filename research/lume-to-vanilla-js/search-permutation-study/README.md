# Search: an existing-node permutation can be specialized

**Decision: keep the general runtime and no standalone search claim.** One genuine blocker in the real Docs search controller is now addressed in a bounded experiment: reordering an existing, closed set of keyed result nodes. It preserves the tested browser behavior and reduces the shared runtime by 888 gzip bytes. By itself that is not a meaningful full search-route saving (906 gzip bytes in the actual combined body-search bundle). There is a useful **optional mixed output plan**: native generated copy controls on reading pages, an explicit bundled search runtime using the specialized permutation operator. It can deliver reading pages without executing Lume while preserving search. This is not whole-site vanilla.

The exact input is public [Lume Docs 0.44.9](https://github.com/sathvikc/lume-docs/tree/b4a9a137cfdba61e438f6564d6fc5ebfe6cf3027), with its original counter, ranking, navigation, copy source and docs content. Tested title/body/word/Arabic-word search, copy on/off and root/subpath mounts. The Arabic configuration localizes the actual site's presentation; the original docs content is not a new translated corpus. No library runtime, upstream app, compiler default, release or deployment was edited.

## Guard correction and replay

An independent reviewer found a hole in the experimental operator: replacing an owned element with a text or comment node preserved the overall child-node count, but the remaining elements still belonged to the known set. The old implementation could silently reconcile an invalid list. The original real Docs fixture does not mutate the list externally; its recorded positive results remain valid.

The corrected implementation checks both counts and the identity of every element before reading item keys or writing the DOM. A renamed three-row jsdom fixture reproduced three mutation records and three update calls for **each** old text/comment replacement; the new operator rejects both before any update or mutation. Foreign-element replacement was already rejected. Actual Chromium also rejects all three replacements with zero operator writes, recovers the valid ordering after restoring the element, and unsubscribes and empties the list on the tested cleanup. This is rejection, not support for arbitrary external DOM mutation.

All 80 actual Chromium contexts were replayed on the same pinned Docs and browser versions. All tested semantic traces matched the original (excluding the separately observed page cache flag); 40 ordinary contexts had identical asset receipts and totals. Only the specialized script receipts changed:

| Actual root body mixed journey | Original | Corrected |
| --- | ---: | ---: |
| Best ordinary shared | 50,155 | 50,155 |
| Specialized shared | 49,267 | 49,272 |
| Native copy + specialized bundled search | 49,357 | 49,360 |

Cold copy still saves 2,303 gzip bytes (22.4% vs the best ordinary root copy response); the mixed journey saves 795 bytes against ordinary, and across all eight tested copy-enabled configurations the saving is 791–797 bytes. Shared specialized script 4,401 → 4,406 gzip bytes; body combined specialized 6,018 → 6,021 gzip bytes. The same optional mixed-plan decision holds. No new speed, memory, default or whole-site vanilla claim.

The [original checkpoint](https://github.com/sathvikc/lume-js/tree/8fb76ace4263d71af1a1a64238e71c0dce29d6c2/research/lume-to-vanilla-js/search-permutation-study) and its three receipts are preserved below. Current generated sources contain the correction; the earlier numerical tables describe the original checkpoint. [Corrected raw receipt](guard-receipt.json.gz), [comparison summary](guard-summary.json), [comparison script](summarize-guard.mjs), [independent red/green script](guard-regression.mjs) and [result](guard-regression.json). Replaying now needs only the current study's prepared output directories, not a prior study's build.

## One genuine blocker, not another synthetic compiler

The original [search controller](https://github.com/sathvikc/lume-docs/blob/b4a9a137cfdba61e438f6564d6fc5ebfe6cf3027/src/search-client.js#L74-L119) already owns the list with public Lume APIs:

~~~js
Lume.repeat(list,store,'items',{
    key:item=>item.id,
    element:()=>rows[next++],
    create:()=>{},
    update:(item,row)=>{row.hidden=item.hidden;},
    preserveScroll:null
});
~~~

Every result key stays in the list, even when hidden. Native anchors are already present in static HTML. General repeat also supports adding/removing keys, new elements, templates, cleanup callbacks, custom preservation and incremental updates, which are unnecessary here. Earlier template-clone lowering could not preserve these adopted nodes or their focus.

The [research operator](operator.mjs) verifies the original call shape: direct static own key, fresh closed adoption cursor over Array.from(container.children), empty create, boolean hidden write, default focus and explicitly disabled scroll preservation. It takes the existing exact 2.8.0 LIS and focus helpers from pinned repeat source; it keeps item-reference/index update skipping and the same mutation order. No source rewrite to the ranking, controller or navigation. Ordinary Lume state, subscriptions, batch, watch, binder and on handlers remain. The [readable generated operator](permutation.generated.js) and [actual shared specialized runtime](shared-specialized.js) are inspectable. The latter narrows repeat **only for the proved graph**; it is not a public drop-in Lume runtime.

The operator requires a closed key-set invariant, not arbitrary repeated lists. The ranker itself explains that invariant: each entry goes to exactly one exact/title/prose/rest bucket, carrying its existing visible/hidden object; concatenation is a permutation, segmentation retries the same ranker, and Arabic retry keeps those same visible/hidden references. We still validate every update before DOM writes: cardinality, unique known finite primitive keys, own data property boolean flag and actual existing DOM topology. Unknown/new/duplicate/missing keys, accessor data and unknown callbacks/ownership are not admitted. This is a narrow pinned-source/caller contract, not an automatic proof of arbitrary JS, arbitrary custom elements, prototype patching, side effects or externally mutated lists. No silent fallback. Actual search uses document lifetime; the independent empty-create holdout checks teardown only for that limited contract, not general row cleanup.

## Actual browser and source evidence

- All 16 real search configurations built from the exact source; each has 164 static result rows. 688 actual ranking query/config cases (not 688 unique queries) checked closed keys, same visible/hidden object identity and count.
- Ten deliberate source/markup mutations refuse: custom preservation, template, create cleanup, computed key, unknown factory/cursor, extra update and invalid DOM topology. An independent renamed-key fixture uses three existing button nodes, moved focused row, empty-create teardown and five invalid item permutations; invalid input refused before further DOM writes.
- 80 actual Chromium contexts: 32 no-copy (four output roles across eight configs), 48 copy-enabled (six roles across eight configs). Each actual flow includes native query input, focused reordering, equivalent query, no-hit, keyboard result follow/back, native clear and same-context revisit. Copy-enabled contexts also verify actual copied code bytes and status. All applicable semantic/mutation trace hashes agree across roles. Twelve actual copy routes in each mixed variant have the known template, labels and script pair verified before removing the shared runtime.
- The actual Release notes exact-title query is a deliberate identity/focus witness across all search modes. In body search it moves 55 existing nodes, reset moves 55, case/space-equivalent query moves zero. The focused visible moved anchor stays focused. Exact row identity, ordered hidden flags, MutationObserver move/hidden records, status/lang/dir, no-hit and native clear, keyboard result navigation/back and unrelated history state all agree. No unexpected external request/error. This is an actual browser graph, not a replacement search app.
- The actual original search-navigation contract is unchanged, including native input before delegated binding, history.query capture on result click, initial and pageshow restore. Back/forward was exercised; observed pageshow.persisted was false in every tested context (no BFCache guarantee). No physical iPhone/VS Code, old browser floor, other engines or deployment claim.

## Size and cache results

Reconstructed ordinary shared vendor is byte-identical to the released Docs vendor subset. Package and direct-source ordinary combined app bundles were compared with identical esbuild 0.27.0 minification; direct wins. All results retain the runtime unless explicitly labeled native copy.

| Actual script bodies | Raw | Gzip 6 | Brotli 4 |
| --- | ---: | ---: | ---: |
| Ordinary shared vendor | 12,820 | 5,289 | 5,408 |
| Specialized shared vendor | 10,496 | 4,401 | 4,479 |
| Ordinary combined body search | 16,622 | 6,924 | 7,089 |
| Specialized combined body search | 14,298 | 6,018 | 6,140 |
| Ordinary strongest combined copy | 8,651 | 3,701 | 3,770 |
| Previously proven native copy | 3,280 | 1,398 | 1,391 |

The actual browser served gzip-6 loopback responses with controlled cache, counting all requested HTML/CSS/scripts. No-copy title and body routes use the strongest ordinary combined bundle:

| Root, no copy | Ordinary cold search | Specialized cold search | Full search → result → back/revisit (ordinary → specialized) |
| --- | ---: | ---: | ---: |
| Title | 14,658 | 13,752 | 21,185 → 20,279 |
| Body | 39,601 | 38,695 | 46,128 → 45,222 |

All copy-disabled configurations fail the 1 KiB cold gate. No hidden standalone claim: the shared and combined specialized outputs both retain Lume implementation.

The closed permutation operator alone saves 906 gzip bytes of a real body-search cold response 39,601→38,695 (2.3%); below the earlier 1 KiB **and** 5% full-route study gate. Do not adopt the narrow operator as a default optimizer. The 1 KiB/5% gate is a benchmark decision threshold, not a general v3 size requirement.

### A useful mixed output option, not a vanilla site

The earlier [route admission](../route-admission-study/README.md) found that compiling copy while leaving shared search can increase mixed-cache transfers. This experiment also measures the alternative: standalone copy on the 12 actual copy reading pages, ordinary or specialized combined search on its own page, no separate external shared vendor asset. The inline counter is deliberately unchanged and still executes its own library source; search still contains Lume. The explicit plan labels both retained runtimes. Reading code, template/message data and actual source are unchanged; compiled copy was independently reproduced and every copy-page template/known script pair rechecked.

Actual root body copy → search → result → back/revisit (corrected strongest split baseline bundles **both** copy and search):

| Role | Cold copy | Search after copy | Complete observed journey |
| --- | ---: | ---: | ---: |
| Ordinary shared | 12,667 | 30,961 | **50,155** |
| Ordinary split | 10,272 | 35,767 | 52,566 |
| Specialized shared (still runtime on copy) | 11,779 | 30,961 | 49,267 |
| Specialized split (ordinary copy) | 10,272 | 34,861 | 51,660 |
| Native copy + ordinary bundled search | 7,969 | 35,767 | 50,263 |
| Native copy + specialized bundled search | **7,969** | 34,861 | **49,357** |

The native-copy/ordinary-search option grows the complete journey by 108 bytes; the specialized search option reverses that. Against the best ordinary cold copy response (10,272), native copy saves 2,303 bytes (22.4%); against best ordinary complete journey (50,155), it saves 798 bytes. The specialized shared research variant is 90 bytes smaller on the complete mixed journey, but its cold reading page executes Lume and costs 3,810 additional gzip bytes. Pick route-level freedom/cold reading only when it is worth that tradeoff.

All eight actual mode/mount combinations pass this particular mixed budget: cold native copy saves 2,303 bytes vs strongest ordinary split, complete journey saves 795–802 bytes against best ordinary, final revisit transfers zero. For example subpath body is 50,221→49,425; root localized Arabic-word is 50,745→49,945. This covers the tested copy→search→result→back/revisit journey, not all browsing patterns or arbitrary configurations.

This is the actual cache/reading/runtime-freedom tradeoff. No changes to settings, no search disabled, no silently labeled fallback. A small total advantage vs ordinary does not mean it wins on every route or device, and the specialized shared strategy remains a useful comparator. Treat as experimental per-entry plan, not as a default build behavior.

### Timing and memory check

Two rotated rounds, 16 actual body-search inputs per arm (96 observations), median / p95 ms:

| Role | Mutation run 1 / run 2 | Two-frame proxy run 1 / run 2 |
| --- | --- | --- |
| Combined ordinary | 0.90 / 1.70 ; 1.10 / 1.40 | 33.35 / 37.5 ; 33.40 / 39.3 |
| Combined specialized | 1.05 / 2.00 ; 1.05 / 1.50 | 33.15 / 36.2 ; 33.30 / 35.9 |
| Identical ordinary A/A | 0.90 / 1.80 ; 1.15 / 10.9 | 33.30 / 36.9 ; 33.25 / 58.3 |

No repeatable speed gain; one ordinary A/A tail is much noisier than either candidate. After forced GC, all arms show 1 document, 879 DOM nodes and 19 JS listeners. Final JS used heap ordinary 1,738,544–1,740,588 B, specialized 1,745,512–1,745,516 B, ordinary A/A 1,738,620–1,740,512 B. Specialized final samples are about 5–7 KB higher (initial samples slightly lower); nothing supports a memory advantage or a general regression claim.

Browser measurement is from actual local search output, 164 result rows. Not a synthetic property-access loop, not INP or WAN/physical device speed. Identical-code A/A calibrates variability; finite CDP heaps and DOM counters do not establish leak freedom. No generalized speed advantage claimed.

## What remains for whole-runtime elimination

The search owner is still a connected state graph. Do not split the store or force app-specific syntax to aid compilation. The minimal next **explicit optional admission contract** should describe the document-owned region with verifiable module/closure edges, using actual existing Lume patterns:

| Real operation | Remaining proof |
| --- | --- |
| Native search input, history helper and immutable clear method | Resolve borrowed store alias through searchNavigation; preserve target listener before delegated binder, query/value restoration, ordinary result navigation and focus. Unknown escape/reflection must refuse. |
| Immediate query watch | Preserve initial delivery, same-value/coalesced write behavior and exact notification order. |
| Synchronous batch of ordered items/status/lang/dir | Preserve query callback scheduling and all state/DOM writes as a connected region; no guessed auto-effect DAG or second runtime. |
| Existing adopted result rows | This narrow operator proof covers fixed-key permutation, native hidden flags and reference/index change skipping. Arbitrary add/remove/template/custom handlers remain outside proof. |
| Text/status and native input binding | Preserve exact text-only/attribute semantics, native delegated input and lifecycle; immutable click method and one document lifetime are part of the proof. |

For the actual small body-search route the previous cold gate requires about 1,981 gzip bytes saving from the best ordinary 39,601-byte response. This operator gets 906 of them; another 1,075 bytes must be eliminated or recovered for that threshold. At unchanged ordinary combined asset wiring, a fully standalone search script would need to fit about 4,943 gzip bytes (current specialized 6,018). That is a **budget target**, not a claimed generated output. Large actual corpus search pages have tighter transfer ceilings as the [prior ownership no-go](../SEARCH-OWNERSHIP-STOP.md) records. Dependency freedom could still be an explicitly chosen goal, but do not claim default speed/size benefits without actual measurements.

Do not broaden the grammar simply to make a fixture pass. The previous standalone counter and copy remain actual accepted proofs. This work resolves one concrete blocker and demonstrates optional mixed output where warranted, but **whole search and whole search-enabled site still retain Lume**. A production compiler needs true closed owner/ambient graph, complete native output and full adopter behavior proof (plus realistic browser and cache tests). No public API/runtime/v3 implementation changes here.

## Replay

From a disposable workspace, use exact public Docs clone and copy this folder's prepare.mjs, operator.mjs, build.mjs and verify.mjs into a sibling permutation-study directory. The reference closed-clone compiler comes from the research checkout; leave actual app code untouched.

~~~sh
git clone https://github.com/sathvikc/lume-docs.git docs-exact
git -C docs-exact checkout b4a9a137cfdba61e438f6564d6fc5ebfe6cf3027
(cd docs-exact && npm ci --ignore-scripts)
git clone https://github.com/sathvikc/lume-js.git research-base
# Checkout this exact research revision in research-base, then:
(cd research-base && npm ci --ignore-scripts)
mkdir -p permutation-study
# copy files here first
(cd permutation-study && npm init -y && npm install --ignore-scripts --save-exact esbuild@0.27.0 typescript@5.9.3 jsdom@25.0.1 lume-js@2.8.0)
curl -fL https://storage.googleapis.com/chrome-for-testing-public/156.0.8078.4/linux64/chrome-headless-shell-linux64.zip -o chrome.zip
echo 'c3e50596aef52c58f8fda3c6b3411c33d34c88b177b3ed1c2243359fd3b8ba20  chrome.zip' | sha256sum -c -
unzip -q chrome.zip -d browser-shell
(cd permutation-study && node prepare.mjs && node verify.mjs)
# Preserve the original receipt.json.gz, then compare the new one:
(cd permutation-study && gzip -n -9 -c receipt.json > guard-receipt.json.gz && node summarize-guard.mjs && node guard-regression.mjs)
~~~

The verifier writes receipt.json and actual generated operator/runtime sources. [Summary](summary.json) and [raw final receipt](receipt.json.gz) retain exact source identities, caller proof, observed route requests, mutation traces and measured timing. The [first 64-context receipt](first-receipt.json.gz) and [preliminary mixed receipt](preliminary-mixed-receipt.json.gz) are preserved; the final 80-context receipt corrects the split comparator to bundle both copy and search. All 64 first-run and 80 preliminary semantic traces match the final. Asset sets/totals are identical for 48 and 64 unchanged-baseline contexts respectively (one parallel request order difference); the 16 copy-enabled combined roles intentionally changed to the stronger true-split baseline. [Summary generator](summarize.mjs) makes the comparison explicit. Tested Node 24.24.0, Chromium 156.0.8078.4, esbuild 0.27.0, TypeScript 5.9.3, jsdom 25.0.1, Docs Playwright 1.64.1. The original Lume MIT [license](LUME-2.8.0-LICENSE) is included.
