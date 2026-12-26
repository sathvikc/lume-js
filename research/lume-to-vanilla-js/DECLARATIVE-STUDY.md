# Source-preserving static declarative clicks

**Result:** the actual Lume Docs 0.39.1 counter's authored browser script and its served HTML now convert unchanged in a separate, deliberately restricted classic-script mode. The full real generated route is 18.1% smaller over gzip than a strong ordinary bundle of the original source. No credible timing advantage is established. This is not arbitrary event-handler compilation or a production recommendation.

The prior [application adoption audit](APP-ADOPTION.md) found zero unchanged accepted modules out of 13 inspected originals. For its actual counter it had to remove two event attributes and rewrite the two state methods as explicit listeners. This phase removes those app changes, not by broadening general reactivity, but by proving one common public declarative pattern.

## Source contract

The source of truth is Lume.js 2.8.0 [on handler](https://github.com/sathvikc/lume-js/blob/d1cb63c7f87ffd583a1b8b721a8ca17cc2271cfd/src/handlers/on.js), [bindDom](https://github.com/sathvikc/lume-js/blob/d1cb63c7f87ffd583a1b8b721a8ca17cc2271cfd/src/core/bindDom.js), [state](https://github.com/sathvikc/lume-js/blob/d1cb63c7f87ffd583a1b8b721a8ca17cc2271cfd/src/core/state.js) and the [actual Docs counter source](https://github.com/sathvikc/lume-docs/blob/335ce4dffed6ae5f77e913afd5dbc119f276432b/site/counter.mjs). The public on implementation registers a native element listener (not a delegated click handler), subscribes to the function-valued key and replaces the earlier function when that key changes. Its ordinary bindDom cleanup stops subscription updates but intentionally does not remove click listeners from retained elements. A new binding replaces the listener; discarding the document is the normal lifetime for this actual demo.

The new separate CLI recognizes one isolated authored classic script, with a private const store, literal primitive data, ordinary synchronous zero-parameter state methods and one direct default-readiness bind call. For example:

```js
const meterState = Lume.state({
  count: 2,
  increase() { meterState.count++; },
  reset() { meterState.count = 2; }
});
Lume.bindDom(document.querySelector('#meter'), meterState, {
  handlers: [Lume.on('click')]
});
```

The single root fragment may contain ordinary text bindings and native `<button type="button" data-onclick="increase">` elements with unique fixed IDs. Several buttons may reference the same method. Children inside a button receive normal native bubbling. All method keys must have at least one declared target. The root selector is one static tag or simple ID. The actual original counter uses a main tag; the independent meter fixture uses an ID, multiple data keys, multiple targets per method, nested button children, conditional primitive updates and a disabled button.

This mode deliberately refuses function or method reassignment, dynamically selected handlers, arbitrary event types/parameters, this/arguments/event introspection, async/generators, arbitrary calls, nonliteral/nested/mutable state, custom handlers, form integration, non-button event targets (including nested matched containers), custom readiness, external store consumption and explicit disposers/rebinding. It is for one classic script after a static root in an isolated document/frame, not a reusable module or a multi-script document. The private top-level store is not exposed by generated JavaScript; a consuming script would invalidate the contract. Global/named-DOM collisions are conservatively rejected.

## What the compiler does

The [separate compiler](compiler/declarative-study.mjs) uses TypeScript's AST and JavaScript syntax checking. It recognizes the complete authored tail, validates the original markup, maps each event attribute to its static method and lowers that plan into the existing primitive expression/statement compiler internally. It can therefore reuse the proven dirty-key scheduler, static DOM bindings and native listener registration. It never evaluates source. Only an internal planning copy removes declarative attributes; the actual served markup stays byte-identical. A mount guard checks the original event mapping, target types, isolated-script count, root and existing binding plan before writing.

The source uses the library's default DOMContentLoaded readiness; the generated classic script registers at the same readiness, rather than switching to an earlier mount. The generated internal disposer is not exposed or used: calling an explicit native-listener remover would otherwise change the original on cleanup semantics. Document/frame replacement is the supported lifetime. Dynamic reassignment and actual reusable bindDom disposal are deliberately refused, not silently approximated. Output contains a direct write/scheduler/guard with native click listeners, not the general Lume runtime or Proxy. No Lume production source, prior compiler grammar, application source, package, dependency or previous evidence changes.

## Real browser event proof

Two independent exact Chromium 156.0.8078.4 / Node 24.24.0 runs of the [different meter source](fixtures/declarative/app.js) and [original markup](fixtures/declarative/island.html) agreed at 15 observations, 31 native event records and 13 DOM mutation records. Native observer listeners were registered before and after the app to witness ordering, currentTarget, target, receiver, trust, canceled defaults and the displayed pre-flush value.

- Trusted pointer on a button's nested span and trusted keyboard activation, same-turn programmatic clicks, multiple buttons selecting the same method, conditional updates and escaped text.
- Disabled button .click() does not call the native listener; explicit dispatchEvent does. Earlier capture stopPropagation and stopImmediatePropagation block it exactly. PreventDefault cancels dispatch but does not block the native listener.
- An attribute edit after binding does not rewire the original static listener; a cloned/replaced element is not automatically bound, and an original detached element retains its listener. Those are witnessed static bindDom semantics, not a claim of general dynamic DOM support.
- Source strings authored with JavaScript escapes for closing script/comment-looking text render the exact literal text in both variants, with one script and no added markup. Generated classic script delimiters are escaped without changing the decoded value.
- Four pre-mount guard drift controls (changed method key, unexpected event attribute, duplicate target, additional script) fail before changing the placeholder.

Actual **source-only** refusal controls show why widening this mode would be unsafe:

1. Nested matched non-button container and button run inner then outer. Original native method this equals its currentTarget; event.target is the nested span. Trusted result is `inner:inner:child:inner:true|outer:outer:child:outer:true`. An untrusted Shift click can cancel its default and propagation, yielding just the inner observation. This mode refuses nested matched non-buttons and event/this introspection; it does not replace them with delegation.
2. Actual Lume method replacement changes the next click to the new function. After bindDom cleanup the old handler still mutates the old store (21) while its display remains 11. Remounting a new store replaces it; the next click displays 101 and leaves the old value 21. The explicit lifecycle source is refused. Whole-frame remount in the real supported app is verified separately.

All 53 new research tests passed, including source/markup refusal and CLI file safety; all 274 research tests and 652 production tests plus 45 production browser tests pass. The ordinary compiler and repeat probe continue to refuse these original classic declarative inputs. Previous phase 1–5 browser receipts, generated hashes and deterministic summaries replay unchanged. The package SHA-256 remains b2b36dfae0f9d81d4550f99f267563a769c4125e6879503f3c3875e1feec8429.

## Actual unchanged Docs route

Use the exact approved [Lume Docs revision 335ce4d](https://github.com/sathvikc/lume-docs/tree/335ce4dffed6ae5f77e913afd5dbc119f276432b). This is its real locally generated 0.39.1 counter route, not a claim that this version is deployed. The [previous adoption proof](APP-ADOPTION.md) built this same site from a disposable archive. The demo source embeds the official pinned Lume 2.8.0 global runtime; verify that prefix against the actual built artifact, extract the exact authored tail and give that tail plus the exact original markup to the compiler. No method rewrite, no event-attribute removal, no user-source adaptation. The source and markup hashes match phase 5.

Compare three variants of the actual generated `/examples/counter/` route, including its two CSS assets:

- The original byte-exact full-runtime route.
- The strongest original ordinary tree-shaken bundle (actual original state-method and on logic, with global qualification replaced by canonical imports only; source is smaller than package for this original input). Both baseline alternatives measured in advance.
- The generated original-source classic script. Recompute only the actual original frame and parent/child CSP script hash with Docs' own trusted-demo renderer. Original markup, CSS, text, button semantics, aria-live and frame policy are retained. No separate runtime request or hidden framework copy in the frame. Independent installation of the 2.8.0 package reproduces the exact baseline and rendered variants.

Two exact Chrome runs: nine checkpoints, five normalized DOM mutations, eight click observations; pointer and keyboard increment/reset, same-turn pre/post microtasks and equal-value reset all match. The mounted main HTML matches byte-for-byte across all variants, including both original data-onclick attributes. The actual attached tree counts match (204 parent, 24 frame). JS-off preserves the visible starting 0. The sandbox allows scripts only; parent-document access and a controlled network fetch are denied, and no denied URL reached the host. A fresh navigation restores 0, then increments exactly once. No warnings/errors in the normal tested flows. This is bounded actual browser proof, not a general security or physical-device claim.

## Real full-route size and caching

Same local controlled HTTP setup as phase 5: gzip level 9, Brotli quality 11, actual HTML (including inline script) and both CSS resources, verified encoded and decoded sizes at server and Resource Timing. No separate script requests. The full site's search and source-download assets still include Lume, so this is **not a dependency-free whole Docs site**.

| Actual route variant | Raw | Gzip | Brotli |
| --- | ---: | ---: | ---: |
| Original full-runtime | 46,935 | 15,610 | 13,571 |
| Original ordinary bundle | 25,855 | 9,304 | 7,898 |
| Compiled unchanged source | 22,058 | 7,623 | 6,343 |

Against the strongest original ordinary baseline, save 3,797 raw bytes (14.7%), 1,681 gzip bytes (18.1%) and 1,555 Brotli bytes (19.7%). Script-only gzip goes 2,691 to 1,071, including the generated guards and scheduler. The earlier manually adapted compiled route was 7,399 gzip bytes; retaining the actual original source/markup costs 224 additional gzip bytes in this narrow experiment. Ordinary bundling already saves 6,306 gzip bytes from the full-runtime route; do not attribute that to the compiler.

88 cold and 88 same-context warm navigations, two rotated runs, 16 identity, four gzip and four Brotli per variant plus eight identical-code A/A pairs. The controlled local max-age=3600 policy yields zero HTTP body bytes on every warm navigation (not GitHub Pages cache measurements). No network saving on those warm hits.

| Identity median | Cold load ms | Warm load ms | 251 separate clicks ms | 501 burst ms | Heap before KiB | Heap after KiB |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| Original full-runtime | 66.20 | 34.85 | 2.75 | 2.30 | 1059.4 | 1149.2 |
| Original ordinary bundle | 64.70 | 27.55 | 2.65 | 2.70 | 1044.0 | 1135.1 |
| Compiled unchanged source | 54.45 | 28.20 | 2.35 | 2.70 | 1037.3 | 1110.8 |

Paired compiled minus original bundle: cold load -5.15 ms (range -42.2/+93.4), warm -1.35 (-15.5/+33.4), separate -0.25 (-6.1/+3.2), burst +0.05 (-3.3/+6.5). A/A medians -12.3, -6.8, -2.15 and -1.55 ms. The small/noisy differences do not demonstrate a speed improvement. The post-GC parent-CDP target heap is not total process memory. Renderer counters report two documents, 269 nodes for compiled versus 260 for ordinary variants, and two versus three listeners; actual attached tree counts and mounted markup are identical. The renderer counter includes more than the observed attached tree, so do not infer DOM content growth or a leak from that sample. No physical iPhone/Safari/Firefox or large-app timing claim.

## Replay

From the research directory after npm ci and npm run build from the repository root, use the prior browser executable setup. Prepare the exact Docs copy as in phase 5, then:

```sh
node convert-declarative-study.mjs fixtures/declarative/app.js fixtures/declarative/island.html /tmp/declarative.js
node --test test*.mjs
node verify-declarative-controls.mjs
node verify-declarative-docs.mjs /path/to/docs-copy
node measure-declarative-docs.mjs /path/to/docs-copy
node summarize-declarative-docs.mjs
node verify-declarative-packed.mjs /path/to/docs-copy /path/to/installed/node_modules/lume-js
```

Run measurement twice. Receipts: [independent events and refusal controls](evidence/declarative-controls.json), [actual route correctness](evidence/declarative-docs-correctness.json), [packed baseline](evidence/declarative-docs-packed.json), [run 1](evidence/declarative-docs-measure-run1.json), [run 2](evidence/declarative-docs-measure-run2.json), [summary](evidence/declarative-docs-summary.json).

## Decision

Source-preserving specialization has a real, if small, application proof now. Keep ordinary bundling as the recommendation for complete apps, and the declarative converter as a separate experiment for one explicit isolated script shape. Do not claim full Docs search/copy or After Bills coverage, dynamic handler parity or support for arbitrary modules. The next meaningful constraint to investigate would be real module-owned lifetime and explicit handler cleanup/replacement, not additional synthetic grammar without actual consumer value.
