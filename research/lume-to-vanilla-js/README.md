# Lume.js to vanilla JavaScript

**Future product direction:** [three compiler modes and framework freedom](THREE-MODES.md) separates optimized Lume, self-contained vanilla output and safe reactive specialization. This is a design note, not renewed implementation or a v3 commitment.

**Final go/no-go:** [actual Docs search ownership preflight](SEARCH-OWNERSHIP-STOP.md) records a negative decision after measuring stronger ordinary bundles and the real route budget. Compiler research is parked; no further grammar or compiler implementation.

**Adoption decision:** [the six-phase synthesis and bounded roadmap](ADOPTION-ROADMAP.md) rechecks the original app corpus and defines a real-source go/no-go gate before any production compiler or v3 commitment.

**Sixth phase:** [source-preserving static declarative clicks](DECLARATIVE-STUDY.md) convert the original Docs counter script and markup with no app edits, under a narrow isolated classic-script contract.

**Fifth phase:** [actual application adoption](APP-ADOPTION.md) audits unchanged After Bills and Docs modules and measures one minimally adapted, real generated Docs counter route against strong ordinary bundles.

**Fourth phase:** a separate [keyed template repeat study](REPEAT-STUDY.md) tests a deliberately narrower list grammar without changing the original compiler contract.

**Third phase:** [fixed computed state bridges](DERIVED-COMPILER.md) demonstrate a narrow derived-state family with native form bindings and a generated scheduler.

**Update:** a strict, working static-island compiler experiment now exists. See [the converter, full-slice comparisons and actual browser evidence](COMPILER.md). A subsequent [native form binding experiment](FORM-COMPILER.md) adds fixed text/search, number, checkbox, textarea and single-select controls with actual browser editing evidence and [named-property correction](FORM-NAMES.md). The earlier feasibility study below remains unchanged.

**Decision:** worthwhile as an optional research track, not a replacement for Lume or a commitment for v3. Start with bundling. Try a compiler only if measured full applications justify it.

This note tests the v2.8.0 source at `d1cb63c7f87ffd583a1b8b721a8ca17cc2271cfd`. It does not change the public API or runtime.

## Two different goals

1. **No external runtime dependency:** bundle local Lume and app modules into ordinary JavaScript. This works today; the browser need not fetch Lume separately. The implementation is still in the output.
2. **No Lume runtime machinery in the result:** generate explicit state variables, DOM writes, listeners and any required scheduling. This is possible for a restricted program, but arbitrary JavaScript cannot safely be converted in general. Generated helpers may still be needed.

The first target already serves dogfooding. The second is an interesting differentiator if the savings and debugging experience justify the added tool.

## Real applications to investigate

- [After Bills](https://github.com/sathvikc/after-bills/tree/b76ed50385873d13ee2db8442505588aeb616de9), v0.62.3, vendors Lume 2.7.0 through its import map. Its views, app view and toast use binding, handlers, watch/effect, cleanup groups and repeat. It is a strong real application for eventual tests of dynamic UI, disposal and offline packaging. Bundling must preserve its service-worker update/offline behavior.
- Lume Docs, development revision `ce24abcb747ec6f8d58ed8b1f56a0363e335d3a6`, is a second candidate. The generator itself did not show a Lume.js package dependency or source import in the inspected paths; its own counter example is plain JavaScript, while its migrated [Lume.js documentation examples](https://github.com/sathvikc/lume-docs/tree/evolution/lume-docs/examples/lume-js-docs) are a relevant integration target, not proof that the generator uses Lume runtime.
- Lume's own [batch example](https://github.com/sathvikc/lume-js/blob/d1cb63c7f87ffd583a1b8b721a8ca17cc2271cfd/examples/batch/main.js) has a flat UI readout store and DOM binding, followed by deliberately dynamic stores and cross-store effects. The first pattern lends itself to specialization; the second demonstrates the limits.

A further private consumer was checked read-only; its vendoring confirms another candidate. No private source appears here. Searches across the two owners were not exhaustive; no conclusion about adoption counts.

## Small measured probe

Run from checkout root after `npm ci`:

```sh
npx playwright install chromium
node research/lume-to-vanilla-js/probe.mjs
# Optional fallback, DOM simulation only:
DOM_SIMULATION=1 node research/lume-to-vanilla-js/probe.mjs
```

The fixture is synthetic and inspired by the flat readout pattern, not a copied application. A state store binds two text nodes, a native click handler increments twice and updates a string, and a burst of clicks coalesces DOM updates into a microtask. The competing direct implementation is deliberately hand-written. There is no automatic compiler.

The baseline uses the repository's existing esbuild, directly from the same revision's source, with tree shaking, ES2020 output and minification. All output artifacts have zero external imports; sizes are JavaScript only (shared HTML omitted; no maps); gzip level 9 and Brotli quality 11.

| Output | Raw | Gzip | Brotli |
| --- | ---: | ---: | ---: |
| Bundled, unminified | 11,971 | 3,629 | 3,216 |
| Bundled, minified | 5,657 | 2,534 | 2,272 |
| Direct, unminified | 457 | 257 | 188 |
| Direct, minified | 271 | 194 | 139 |

The direct result is 2,340 gzip bytes smaller for this tiny fixture. That is not a full application result, a performance measurement, or evidence that every binding or effect can be removed. Authored input alone is 253 bytes raw, but excludes the runtime and is not a fair deployable comparison.

The initial state, stale synchronous view during a two-click burst, and both subsequent microtask checkpoints matched in both jsdom and actual headless Chrome for Testing 156.0.8078.4. HTML-like text remained literal text in both. After the Playwright CDN failed, the same pinned headless shell was downloaded from the [official Google archive](https://storage.googleapis.com/chrome-for-testing-public/156.0.8078.4/linux64/chrome-headless-shell-linux64.zip). Set CHROMIUM to its executable if Playwright cannot install its browser. Direct code also updates both text nodes rather than preserving every Lume DOM mutation, scheduler, cleanup or identity behavior. Matching the four observed states is the only parity claim.

## Why conversion is not a string replacement

| Lume construct | Candidate approach / boundary |
| --- | --- |
| Flat fixed-key state; local writes | Emit variables or ordinary objects plus explicit scheduled updates; preserve initial render, equality and timing. |
| Static text/boolean DOM bindings | Resolve known HTML targets and emit safe textContent/property updates. Match root scope, initial readiness and text node identity; typed controls require separate rules. |
| Explicit event handlers | Emit native listeners with same arguments and handler disposal. No change to delegation semantics without proof. |
| Computed values, explicit watch dependencies | Possibly generate a fixed dependency graph. Verify dynamic ordering, batch dedupe, error and disposal semantics before enabling. |
| Automatic effect tracking | Conditional reads, aliases, cross-store observations and nested effects are runtime-dependent. Keep runtime unless proven static. |
| Repeat, live bindings, custom handlers | Keyed identity, reordering, focus, MutationObserver, attach/detach and cleanup require substantial parity work. Fallback by default. |
| Dynamic keys, escaped or aliased stores, nested state, async/unknown callers | Reject specialization unless a scope-aware analysis proves safety. Do not silently guess. |

Lume exposes ordinary object-shaped Proxy state to arbitrary callers. Nested plain objects are deliberately not automatically reactive. Change notifications use Object.is equality, initial subscriptions and microtask batching; batch can deduplicate cross-store effects. Dynamic paths can rebind when ancestors change. Preserving those semantics matters more than eliminating a few KB.

## Proposed architecture if research continues

Start a dev-only tool with a bundle mode and an explicit experimental compile mode, separate from the zero-build library. Use a real parser and lexical/module binding analysis (TypeScript/Babel/Acorn), never regular-expression rewriting. Discover imported identities, analyze trusted fixed HTML and build a read/write graph. Emit readable standard JS for a narrow documented grammar, generated source maps and precise diagnostics. Keep build output deterministic. An unsupported program must fail with a clear reason in strict mode, or produce a conventional safe bundle in permissive mode. Initially favor whole-program fallback; mixing compiled and proxied state risks crossing semantic boundaries.

A future parallel-free experiment should compare full app original modules, a strong minified inline/tree-shaken esbuild or Rollup baseline, and generated output. Measure JavaScript and HTML assets separately, cold/warm load, initialization and hot updates, and require identical browser tests: repeated click bursts, conditional effects, nested replacements, keyed reorder/focus, form input, cleanup, async interactions, offline behavior and explicit negative cases. Compare all outputs using locked versions and exact commits. Stop if real-world byte savings are small or maintainability suffers.

For v3, *if* this track shows value, explicit optional lifecycle boundaries, static binding descriptions and dependency declarations could make analysis easier without imposing new syntax or a build requirement. Do not change the proxy/signals roadmap merely to accommodate this idea. A compiler may become a separate package eventually; first establish real adoption use cases and correct fallbacks.

Prior art: [esbuild tree shaking](https://esbuild.github.io/api/#tree-shaking), [Svelte's state and compiler boundaries](https://svelte.dev/docs/svelte/$state), [Svelte effects and runtime tracking](https://svelte.dev/docs/svelte/$effect), [Babel AST traversal](https://babeljs.io/docs/babel-traverse). Svelte demonstrates that compiling source does not automatically eliminate all runtime machinery. The idea of compiling reactivity is not novel.

Repository checks: `npm run validate` passed (652 unit tests and all existing checks); `npm run test:e2e` passed (45 Chromium tests) with the exact pinned headless shell. The probe itself is separate from these suites.
