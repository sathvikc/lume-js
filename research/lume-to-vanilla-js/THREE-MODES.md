# Build with Lume. Ship JavaScript.

**Future product direction, not a release or implementation plan.** Keep the buildless library; investigate an optional compiler for developers who want more control over what they deploy. Standalone output and elimination of unnecessary reactive machinery are the main goals. The [actual Docs search no-go](SEARCH-OWNERSHIP-STOP.md) still stands; compiler implementation remains parked.

## Three different modes

These are product concepts, not proposed CLI flags or a final v3 API.

| Mode | What developers write | What ships |
| --- | --- | --- |
| 1. Optimized Lume | Existing JavaScript and HTML | Compiled or bundled JavaScript, retaining the compatible Lume runtime or a subset when necessary |
| 2. Standalone JavaScript | Supported Lume source or explicit compile-friendly patterns | Native DOM operations, ordinary state, and only necessary generated helpers; no Lume runtime imports or embedded general Lume runtime in the declared standalone output |
| 3. Unnecessary-reactivity elimination | Ordinary JavaScript, with locally explicit reactive regions | Plain JS for nonreactive work, specialized state or explicit signals/writes where proved, runtime for remaining dynamic behavior |

Ordinary bundling already achieves part of mode 1. No external import is not the same as no runtime code. Mode 3 is not equivalent to mode 2: proxy-free signals can still depend on a library, and standalone code can legitimately contain a small scheduler. Modes 2 and 3 may combine. None means zero JavaScript, zero dependencies elsewhere in the application, or that all reactivity disappears. If no behavior is required, ship no client script.

A private counter might become a local variable, native listener and scheduled textContent update. An exported Proxy store passed to an unknown consumer cannot be treated the same way. Ordinary calculations that neither read nor write reactive state are already plain JS. Leave them alone. This is Lume-aware specialization plus ordinary JS optimization, not automatic optimal JavaScript.

## Why developers might choose it

- **Freedom to deploy and exit:** supported standalone assets use the platform, not a Lume runtime ABI. Serve them from any ordinary static or backend host, retain an artifact while changing authoring tools, and keep control of source and build provenance. This does not guarantee easy reverse engineering, round-trip source recovery, freedom from other app dependencies or maintenance without the tool.
- **Pay for actual behavior:** a small interactive region may not need general dynamic path tracking, discovery, dependency graphs or reactive lifecycle machinery. A cached shared runtime may instead be cheaper on multi-page journeys. Let measured results decide.
- **Understand the browser:** native nodes, events and state are familiar. Deterministic readable output, source maps, useful original-source diagnostics and explicit mount/disposal should aid debugging and migration. Minified output and generated helpers are still code to debug; test the real workflow.
- **Developer choice:** use buildless Lume for small HTML-first apps, ordinary bundles for dynamic apps, and strict standalone compilation for proved closed regions. Avoid a required new toolchain, mandatory syntax migration or silent change to existing reactive behavior.

The cost is another compiler, more security and compatibility work, build time and potentially more complicated diagnostics. The current tiny runtime will often be better. Compilation is not a guarantee of faster startup, lower memory, improved accessibility or security.

## Prior art and lessons

| Existing approach | What official documentation establishes | Lesson |
| --- | --- | --- |
| [Svelte compiler](https://svelte.dev/docs/svelte/svelte-compiler), [state](https://svelte.dev/docs/svelte/$state), [derived](https://svelte.dev/docs/svelte/$derived) | Client/server compilation with explicit state semantics; deep arrays/plain objects can use proxies, exported reassigned state has restrictions, and client output can import Svelte internals ([playground](https://svelte.dev/playground/hello-world)). | Explicit authoring boundaries make compilation tractable. Compiled does not mean runtime-free. |
| [Solid JSX](https://docs.solidjs.com/concepts/components-and-jsx/), [setup](https://docs.solidjs.com/getting-started/manual-setup/) | JSX becomes DOM operations with reactive expressions/getters; separately documented reactive core and web renderer. | Fine-grained native DOM updates are established; independence is a different goal. |
| [Angular AOT](https://angular.dev/tools/cli/aot-compiler) | Ahead-of-time template/TS compilation removes the need for downloading the browser compiler; generated code uses a runtime ABI. | Strong input constraints and avoiding a client compiler are different from avoiding a framework runtime. |
| [Closure Compiler](https://developers.google.com/closure/compiler/docs/compilation_levels), [restrictions](https://developers.google.com/closure/compiler/docs/limitations), [externs](https://developers.google.com/closure/compiler/docs/externs-and-exports) | Advanced JS-to-JS optimization removes dead code and can rename/flatten properties under constraints on dynamic/external references. | Reuse JS optimization and define explicit external boundaries, rather than guessing. |
| [esbuild tree shaking](https://esbuild.github.io/api/#tree-shaking) | Ordinary bundling/minification eliminates unused exports. | Compare against this strong baseline, not a deliberately bloated library bundle. |

These are design comparisons, not equivalent APIs or benchmarks. The potential distinction is the combination of familiar HTML/JS, optional no-build development and a verified standalone deployment option. Do not claim first, unique, universally smaller or faster.

## One possible architecture

One optional, independently versioned dev-only tool, not three separate compilers. Parse JS/TS and actual HTML, resolve Lume import identities, establish lexical/module/root ownership, track state reads/writes/aliases/callbacks and escapes. Use one intermediate representation for state, ordered dependencies/flush boundaries, events, DOM adoption/creation and lifetime; keep unknowns and source locations explicit. Validate before lowering; deterministic emission, source maps and conventional minification/bundling last. Never evaluate arbitrary application code at build time.

- **Mode 1:** specialize known binding plans and erase unused work; retain the compatible runtime for dynamic behavior. Default or explicitly selected fallback is an ordinary bundle. Require original observable behavior and improvement over the strongest equivalent ordinary bundle.
- **Mode 2:** validate the complete owned region, lower to native code, emit only required helpers (including scheduling, guards, safe writes and cleanup). Audit every served asset for runtime provenance. Unknown paths refuse with a source-located reason; never quietly label bundled fallback as standalone. Require actual runtime independence, readable/debuggable deployable output, source preservation and full-route/cache benefit.
- **Mode 3:** specialize only proven closed values, local primitive writes, fixed pure dependencies and unobserved state. Preserve ordinary JS; keep dynamic tracking where needed. Require equal ordering, identity, exceptions and visible behavior, escape negatives, a meaningful preregistered real-workload benefit and a report of which machinery remains. A Proxy cannot disappear just because a TS type is simple.

A general JS program may observe a store through reflection, accessors, dynamic keys, identity, nested writes, aliasing, external calls, asynchronous callbacks or subscriptions. Replacing state() with a plain object does not preserve immediate subscription, Object.is equality, microtask or batch semantics. Conditional effects can change dependencies. Native forms, event receiver/propagation, named properties, keyed identity, focus and lifetime add obligations. Prove the connected behavior or preserve runtime/refuse. No general oracle for arbitrary JS equivalence. Don't treat the compiler as a sanitizer, authorization boundary or license to introduce eval. Preserve textContent, native control semantics, CSP, escaping and trust boundaries.

Initially prefer whole-owned-region refusal or explicitly selected conventional fallback. Mixed outputs may be useful only with documented proved boundaries; do not allow a store to silently cross incompatible representations. A manifest should identify compiled/bundled/refused regions, reasons, exact inputs and helpers/runtime/assets. Shared helpers are allowed if counted, not an embedded general framework in disguise.

For possible v3, investigate optional local ownership, explicit writes/dependencies, mount/dispose, static binding descriptions and cross-module contracts. Preserve standard JS/HTML and the buildless workflow. Existing v2 source must preserve its contract or refuse; adapted sources are measured separately. Any intentional v3 behavior change needs a migration contract. Do not choose signals over proxies only for compiler convenience. Separate packaging first protects the library's size, compatibility and cadence.

## Investment gates: evidence, not new work

The [frozen adoption audit](ADOPTION-ROADMAP.md) accepted **1 of 13** inspected original browser programs (the extracted authored Docs counter tail; 12 refusals), not 1/13 of app behavior. Phase 6's actual full Docs 0.39.1 counter route was 9,304 gzip bytes in the strong ordinary bundle and 7,623 generated: 1,681 bytes saved (18.1%), with no credible speed gain established. The [Docs 0.39.2 search no-go](SEARCH-OWNERSHIP-STOP.md) found the strong ordinary own-root route 36,361 gzip bytes, requiring 1,819 bytes of saving; the larger Python body-search projection could save at most 2.27% by eliminating all JS bodies while keeping HTML/assets fixed. Search ownership, watch/batch, node adoption and actual native lifetime were unproved. Do not reopen that work by adding isolated grammar features or claiming a source rewrite as an unchanged conversion.

If the owner later funds a bounded compiler project, choose another real owned region of current public Docs/After Bills rather than a contrived fixture; use the prior counter as a regression. Authorized private Flip Mock can be examined privately with aggregate-only results, not private source/data. Aim for a second unchanged real-app acceptance. Freeze original source/markup, exact versions, workloads, strong same-source bundle/shared-cache comparators and negative cases before implementing. Measure whole route raw/gzip/Brotli including HTML/CSS/JS/helpers/guards/fallback, actual cold/warm route journeys, startup and p50/p95 input-to-visible latency, repeated-navigation heap/DOM/lifetime and build elapsed/RSS. Rotate runs and include A/A. Require at least 1 KiB and 5% primary-route full cold gzip savings, no aggregate journey growth and no material reproducible interaction regression using the [prior gates](ADOPTION-ROADMAP.md). If mode 3's primary goal is CPU instead, preregister a material real-workload gain and no size, correctness or lifetime regressions. A tiny loop benchmark cannot establish a product benefit.

Require differential browser behavior including batching/equal writes, conditional effects, native form/keyboard/focus, escaping, event order, keyed node identity, disposal/remount and real history/BFCache where applicable; refuse unsupported escape paths explicitly. Test installed output, actual Chromium/Firefox/WebKit, existing ES2020/browser floor or an explicitly documented opt-in narrower floor, physical iPhone/offline/service-worker journeys for PWA when relevant. Verify actual loaded/imported code and independent review before any claim. Stop on correctness or ownership failure.

**Conditional positioning:** “Build with Lume. Ship JavaScript.” Today ordinary bundling already outputs JS; the stronger promise would be supported regions shipping maintainable platform code without Lume runtime machinery. That is developer choice, not a claim of universal speed, freedom from all dependencies, or a promise to compile arbitrary programs. Keep the compiler research parked.
