# Strict static-island converter

**Sixth phase:** [source-preserving static declarative clicks](DECLARATIVE-STUDY.md) convert the original Docs counter script and markup with no app edits, under a narrow isolated classic-script contract.

**Fifth phase:** [actual application adoption](APP-ADOPTION.md) audits unchanged After Bills and Docs modules and measures one minimally adapted, real generated Docs counter route against strong ordinary bundles.

**Fourth phase:** a separate [keyed template repeat study](REPEAT-STUDY.md) tests a deliberately narrower list grammar without changing the original compiler contract.

**Third phase:** [fixed computed state bridges](DERIVED-COMPILER.md) demonstrate a narrow derived-state family with native form bindings and a generated scheduler.

**Second phase:** [fixed native form bindings](FORM-COMPILER.md) are now supported under a separate strict contract. The initial text-island boundary and measurements below remain the historical first-phase proof.

This is a working research converter, not a released compiler. It generates a plain JavaScript module from a small Lume.js module and its fixed HTML. It removes the Lume runtime, not all runtime work: each generated island still needs direct DOM operations, listeners and a small dirty-key scheduler.

**Recommendation:** use a conventional bundle for a production app today. It has no separate browser dependency, supports the whole library and is independently useful for dogfooding. This converter shows a second option for a restricted island, but it does not compile After Bills, the other private app, or arbitrary Lume modules. Do not change Lume's runtime or v3 roadmap on the strength of two small slices.

## Run it

From the repository root after `npm ci`:

```sh
node research/lume-to-vanilla-js/convert.mjs \
  research/lume-to-vanilla-js/fixtures/summary/app.js \
  research/lume-to-vanilla-js/fixtures/summary/island.html \
  /tmp/summary.generated.mjs
```

The output exports `mount(root)` and has no imports. Retain the same static HTML; load a normal module that calls mount and keeps its returned disposer. The CLI writes a **new** output file only, after validating the entire input. An unsupported input fails with its source file/line or markup diagnostic and cannot overwrite an existing file. There is no automatic fallback or partially compiled output.

The authored module uses ordinary library calls and HTML, not a new DSL. For example:

```js
import { state, bindDom, batch } from 'lume-js';

export function mount(root) {
  const ui = state({ count: 0 });
  const unbind = bindDom(root, ui, { immediate: true });
  const button = root.querySelector('#add');
  const add = () => {
    batch(() => {
      ui.count++;
      ui.count++;
    });
  };
  button.addEventListener('click', add);
  return () => {
    button.removeEventListener('click', add);
    unbind();
  };
}
```

```html
<section id="island">
  <p id="count" data-bind="count">0</p>
  <button id="add" type="button">Add two</button>
</section>
```

## Exact supported boundary (first phase)

- A single exported `mount(root)` in a plain JS module, one local const state with distinct, nonreserved primitive literal keys, one immediate bindDom, named click listeners attached to fixed native buttons, and an explicit symmetric disposer. Canonical named imports only. The root and its descendants are the application's trusted static HTML, exclusively owned during a mount. Call the disposer before reusing or discarding the root.
- Flat literal state reads and fixed-key assignments, statement-position ++/--, simple primitive arithmetic/strict comparison/logical/unary expressions, ternaries, block if/else and one non-nested synchronous batch block at a time. The build rejects arbitrary calls, aliases, object/array/function values, dynamic or nested paths, mutation outside the grammar, async work and store escape. There is no proxy emulation.
- Fixed unique simple IDs for bound elements and click targets. Leaf text uses textContent or the existing sole Text node; no HTML-string sink. Supported bindings: text on the designated leaf HTML tags, data-hidden, data-disabled on native buttons, built-in aria-expanded/hidden, show, classToggle with lowercase literal tokens, approved ariaAttr boolean names (expanded, hidden, pressed, selected, busy), and stringAttr/ariaAttr for title (stringAttr only), aria-label/current/describedby/controls. Null removes a string attribute; boolean ARIA states emit explicit true/false. URL, style, executable and other attribute handlers are intentionally unsupported.
- Initial DOM operations follow document and registered-handler order. Writes use Object.is; pending keys keep first-change order and final values. Unbatched writes flush in one microtask, a changed synchronous batch also flushes previously pending writes immediately, and an unchanged batch leaves them scheduled. Cleanup retires pending output and removes the exact native listeners. Runtime mount checks the relevant binding shape and unique target identity before changing the DOM. This is a drift diagnostic, **not** a sanitizer, general DOM validator or promise about arbitrary external DOM mutations/reentrant scripts.

The first phase's broader semantics remained unsupported: two-way inputs (the fixed native subset is now covered in the second phase), declarative on(), dynamic bindings, bindLive, nested scopes, custom handlers, computed/watch/effect, cross-store batching, repeat/keyed focus, persistence, dynamic proxy access, asynchronous callbacks, and arbitrary module or function graphs. Some of these are difficult even with a real parser because their dependencies and identities depend on execution. The compiler rejects them instead of converting incorrectly. Native buttons in this proof keep keyboard behavior; this is not an accessibility certification or browser compatibility across Lume's entire floor.

### What this is based on

The independent synthetic [summary](fixtures/summary/) and [notice](fixtures/notice/) slices follow ordinary flat text/visibility/ARIA/class and explicit native event patterns, not copied application source. Public [After Bills at b76ed50385873d13ee2db8442505588aeb616de9](https://github.com/sathvikc/after-bills/tree/b76ed50385873d13ee2db8442505588aeb616de9) uses these patterns alongside effect, watch, repeat, nested/dynamic stores and cleanup groups. Five unmodified modules (views, editor, screen, charts, app-view) were tried and all correctly refused at their unsupported imports. The restricted island is not a measurement of that whole application. A read-only inspection of eight selected UI modules in another authorized private consumer also found state, bindDom, string/ARIA and native UI patterns, along with effect, repeat and persistence; no private code, paths or derived private fixtures are in this branch. Lume Docs' migrated examples remain candidates; the inspected generator source does not establish Lume runtime adoption.

## Results: complete deployable slices

All variants use the same static page and browser bootstrap, one minified JavaScript module (zero external imports) including mount/dispose. No source maps, extra CSS, images or external libraries are omitted from these two tiny slices; there are none. The regular **package bundle** uses built 2.8.0 entry points, the **source bundle** aliases the exact source and tree-shakes it (the stronger, smaller baseline here), the compiler includes its runtime shape guard and scheduler, and the independent **handwritten** implementation assumes its static DOM without that guard. All four use the same esbuild 0.25.12 settings (ES2020 ESM, default tree shaking); compare compressed output at gzip level 9 and Brotli quality 11. Numbers are bytes, shown as raw / gzip / Brotli. HTML is unchanged (summary 871 / 406 / 279; notice 737 / 363 / 236).

| Slice | Variant | JS unminified | JS minified | Total page + minified JS |
| --- | --- | ---: | ---: | ---: |
| Summary | Package bundle | 16,943 / 4,978 / 4,377 | 8,514 / 3,548 / 3,186 | 9,385 / 3,954 / 3,465 |
| Summary | Source bundle | 15,904 / 4,616 / 4,061 | 7,796 / 3,265 / 2,924 | 8,667 / 3,671 / 3,203 |
| Summary | Compiled | 6,656 / 1,758 / 1,488 | 4,258 / 1,393 / 1,211 | 5,129 / 1,799 / 1,490 |
| Summary | Handwritten | 3,358 / 1,224 / 1,052 | 1,731 / 892 / 782 | 2,602 / 1,298 / 1,061 |
| Notice | Package bundle | 16,957 / 4,987 / 4,389 | 8,481 / 3,539 / 3,154 | 9,218 / 3,902 / 3,390 |
| Notice | Source bundle | 16,797 / 4,939 / 4,329 | 8,338 / 3,501 / 3,112 | 9,075 / 3,864 / 3,348 |
| Notice | Compiled | 5,986 / 1,654 / 1,409 | 3,831 / 1,309 / 1,131 | 4,568 / 1,672 / 1,367 |
| Notice | Handwritten | 3,199 / 1,153 / 989 | 1,716 / 843 / 736 | 2,453 / 1,206 / 972 |

Relative to the stronger source bundle, the complete compiled page is 1,872 gzip bytes smaller (51%) for Summary and 2,192 bytes (57%) for Notice. Both are larger than handwritten, in part because of the compiled guard. This is a **slice** comparison; a site may share one cached bundle across many islands, whereas duplicated generated schedulers/guards can cost more. No whole-application savings or separate asset-cache benefit is proved.

### Cold page, interaction and memory observations

Two fresh runs, 224 real Chrome for Testing 156.0.8078.4 navigations via Playwright 1.64.1 and Node 24.24.0. Each trial creates a fresh browser context (same running browser process), serves no-store HTML and one script over loopback, and rotates variant order within a paired fixture/encoding/round. The server actually sends identity, gzip or Brotli response bodies; script count, browser Resource Timing encoded/decoded body sizes and server payload byte totals agree exactly with the table for every trial. Headers/connection overhead are not included in the payload comparison. There are 16 identity and four gzip/four Brotli observations per variant per fixture; the latter are transfer checks, not enough for a compressed-load speed conclusion. Eight distinct-URL same-source A/A pairs per fixture measure local timing variation.

The identity medians below are milliseconds for navigation load, 250 programmatic native clicks each followed by a microtask, and 500 clicks in one burst followed by a microtask. Every measured trace verifies final state (Summary 500/1500, Notice 250/750). Click timings include dispatch, state writes and DOM operations, not human input latency, network I/O, forced layout or visual frame presentation. Each fresh context is measured after page load and again after the clicks using Chrome DevTools Protocol's explicit GC and heap/DOM counters. Values are sampled renderer used JS heap in KiB, not per-island allocations.

| Slice | Variant | Load ms | 250 separate ms | 500 burst ms | Heap before / after KiB |
| --- | --- | ---: | ---: | ---: | ---: |
| Summary | Package bundle | 43.30 | 6.75 | 3.90 | 720.1 / 883.7 |
| Summary | Source bundle | 36.15 | 6.35 | 3.70 | 718.1 / 881.7 |
| Summary | Compiled | 29.05 | 3.90 | 2.80 | 690.5 / 841.0 |
| Summary | Handwritten | 31.75 | 4.70 | 2.45 | 686.6 / 826.3 |
| Notice | Package bundle | 40.75 | 5.00 | 2.50 | 711.8 / 746.2 |
| Notice | Source bundle | 35.55 | 6.95 | 4.35 | 711.2 / 745.5 |
| Notice | Compiled | 37.00 | 3.60 | 2.40 | 687.2 / 712.7 |
| Notice | Handwritten | 33.90 | 3.30 | 3.90 | 685.3 / 709.2 |

The paired compiled-minus-source medians for load / separate / burst are −8.90 / −1.35 / −0.30 ms (Summary) and −1.75 / −2.85 / −1.45 ms (Notice). Every range spans zero. A/A medians are 1.30 / 0.55 / −0.05 and 3.85 / 0.20 / 0.00 ms, with wider excursions (one 89.6 ms same-code separate-click outlier on Notice). The compiled interaction samples are generally lower, but the cold-load effect is noisy and the differences are small. Do not claim a production speedup from these shared-host local runs. DOM-node counts before and after are identical per slice (44 Summary, 36 Notice); median listeners are six bundled vs five compiled/handwritten, because the original bindDom attaches a delegated input listener even in these input-free islands. The heap observations are modest differences, not a leak, GC or browser-memory guarantee.

### Correctness gates

Actual Chrome compares package bundle, source bundle, generated module and independent handwritten control on each full served slice. Both repeated traces are byte-identical: 20 Summary checkpoints/75 normalized DOM mutation records and 23 Notice checkpoints/44 records. Source and generated output agree on literal HTML-like text, preserved sole Text identity, two native listeners on one button in registration order, synchronous batch after queued writes, new writes before an old microtask drains, null attribute removal, signed zero and NaN equality, ARIA/state updates, disabled control behavior, and cleanup with a pending write. Three actual DOM replacement/remount cycles per slice leave every tested detached button inert; real keyboard Enter, focus, visible/hidden state and accessible button names match. Six runtime shape alterations per slice fail prior to mutation. Separate actual Chromium language probe covers 33 expression/operator and handler cases, including changed versus unchanged batches; all five initial mutation records also match. 71 research unit/rejection/CLI tests pass (69 negative controls and two positive/CLI tests). These traces do not establish correctness beyond the declared grammar and interaction model.

## Reproduce and inspect

```sh
npm ci
npm run build
node --test research/lume-to-vanilla-js/test.mjs
# npx playwright install chromium, or set CHROMIUM to the pinned executable
CHROMIUM=/path/to/chrome-headless-shell node research/lume-to-vanilla-js/verify.mjs
CHROMIUM=/path/to/chrome-headless-shell node research/lume-to-vanilla-js/verify-operators.mjs
CHROMIUM=/path/to/chrome-headless-shell node research/lume-to-vanilla-js/measure.mjs
node research/lume-to-vanilla-js/summarize.mjs
```

The pinned [official Chrome headless shell archive](https://storage.googleapis.com/chrome-for-testing-public/156.0.8078.4/linux64/chrome-headless-shell-linux64.zip) can substitute for the Playwright browser installer. The compiler and comparator use existing locked TypeScript 5.9.3, jsdom 25.0.1, esbuild 0.25.12 and @playwright/test 1.64.1. No new package dependency. Raw evidence (JSON formatting condensed to one observation per line; all values retained): [correctness and full size table](evidence/correctness.json), [operator trace](evidence/operators.json), [measure run 1](evidence/measure-run1.json), [measure run 2](evidence/measure-run2.json), [derived medians/ranges and all encodings](evidence/summary.json). The earlier handwritten feasibility probe reproduces its original four states and byte counts.

All existing Lume.js repository checks pass: npm run validate (652 tests, size/complexity/lint/types/coverage/docs) and npm run test:e2e (45 Chromium tests). A fresh independent main snapshot build and research checkout build pack to the exact same 2.8.0 tarball SHA256 `b2b36dfae0f9d81d4550f99f267563a769c4125e6879503f3c3875e1feec8429`. Only the research directory changes. No runtime, types, release, documentation site or package metadata changes.

## Architecture choices and what to prove next

1. **Normal bundle (recommended for current full apps):** one code file, no separate Lume fetch. Handles dynamic state, effects, repeat, forms, persistence and third-party code today. Preserve module boundaries and the actual service-worker/offline asset graph in dogfooding.
2. **Strict build-time specialization (this prototype):** real TypeScript AST, no executed input or textual replacement, trusted HTML parsed using jsdom, whitelisted statements/expressions, static target and update plan, direct ESM emission and fail-closed diagnostics. No Proxy, subscription graph, runtime path walking or imported framework. The remaining dirty-key timing and disposal logic is application-specific generated code. The mount-time validation adds bytes and work deliberately. Source maps, multi-module lexical analysis, build integration, scalable code generation and comprehensive compatibility tests are still missing.
3. **Hybrid specialization plus runtime fallback:** tempting for larger apps, but a compiled local store escaping to runtime effect/watch/repeat changes identity and notification behavior. A future permissive mode should first use whole-island or whole-module conventional bundling rather than mixing a compiled and reactive instance. It must make fallback explicit and include it in total bytes. This prototype does not implement automatic fallback.

The possible v3 design constraint is to keep standard JS/HTML and direct explicit mount/dispose boundaries, document stable binding descriptions and dependency relationships, and make statically analyzable operations optional rather than introducing mandatory syntax or build tooling. This is not a signal-vs-proxy decision or an API proposal. The next worthwhile experiment is an actual isolated application view with known lifecycle and typed inputs, using the normal bundle as a control. Require equal focus/keyboard/form semantics, keyed identity, cleanup, async cancellation and offline behavior where applicable, measured full-app asset/cache costs, and clear unsupported diagnostics. Stop or stay with bundling if practical coverage or maintenance cost does not justify compiler complexity.
