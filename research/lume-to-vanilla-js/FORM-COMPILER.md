# Static native form bindings

**Correction:** [form named-property compatibility and corrected browser measurements](FORM-NAMES.md) supersede the initial compiled size/timing numbers below. The original form receipts and measurements in this guide remain historical.

The strict research converter now handles a restricted native form island. This is the second experiment after the [static text/attribute island](COMPILER.md). It still emits ordinary JavaScript with no Lume import, Proxy, subscriptions or runtime path lookup. The generated code needs one delegated input listener and the same dirty-key microtask/batch scheduler. No production Lume.js API or package changes.

Why this family? The actual [After Bills source at b76ed50385873d13ee2db8442505588aeb616de9](https://github.com/sathvikc/after-bills/tree/b76ed50385873d13ee2db8442505588aeb616de9/src/js/ui) uses data-bind on native search fields in transactions/filters, text fields in chart/settings editors, select controls for period/settings, and checkboxes. It also uses radio, dates, hidden fields, dynamic element construction and repeat/watch/effect; those remain outside this experiment. The prior authorized private-app pattern check likewise established dynamic effects/repeat and state bindings, not a compile-ready app. The new report-filter fixture is independently authored and synthetic, not a copied application or whole-app conversion.

## Use the converter

The source stays ordinary Lume.js and HTML:

```js
import { state, bindDom } from 'lume-js';

export function mount(root) {
  const ui = state({ query: '', includeArchived: false });
  const off = bindDom(root, ui, { immediate: true });
  return () => { off(); };
}
```

```html
<form id="island">
  <label>Search <input id="query" name="q" type="search" data-bind="query"></label>
  <label><input id="include" type="checkbox" data-bind="includeArchived"> Include archived</label>
  <output id="status" data-bind="query"></output>
</form>
```

The existing strict converter CLI accepts the pair. From the repository root:

```sh
npm ci
node research/lume-to-vanilla-js/convert.mjs \
  research/lume-to-vanilla-js/fixtures/form/app.js \
  research/lume-to-vanilla-js/fixtures/form/island.html \
  /tmp/form.generated.mjs
```

Mount the emitted module on the same trusted HTML and retain its disposer. No new syntax or fallback: an unsupported program or markup fails before the output file is written. No third-party runtime dependency is introduced. A conventional bundle remains the recommended production path for a full application.

## Exact contract

The [Lume 2.8.0 bindDom source](https://github.com/sathvikc/lume-js/blob/d1cb63c7f87ffd583a1b8b721a8ca17cc2271cfd/src/core/bindDom.js#L125-L139) delegates bubbling input events from its root, while its [native value handling](https://github.com/sathvikc/lume-js/blob/d1cb63c7f87ffd583a1b8b721a8ca17cc2271cfd/src/core/bindDom.js#L261-L300) distinguishes input types. The converter specializes that behavior:

| Native control | Input event reads | State update writes |
| --- | --- | --- |
| Input, text (default) or search | value | value, only when Object.is differs |
| Input, number | valueAsNumber (including NaN) | value, only when Object.is of valueAsNumber differs |
| Input, checkbox | checked | checked = Boolean(value) |
| Textarea | value | value, including repeated same-value writes |
| Single select | value | value, including repeated same-value writes |

Nullish state values set text/number/textarea/select value to the empty string, except when the equality check already skips assignment. This is native conversion, not schema validation. Only the identity of each fixed, bound control routes to the declared key. Programmatic value changes alone, change-only events, nonbubbling events and propagation stopped before the root do not change the state; the browser's own input events do. Neither Lume nor the converter adds IME-specific suppression. An input read updates the state immediately and leaves output to the existing microtask/batch timing, including a subsequent synchronous batch that reads the new value. Only registered controls receive input writes; data-checked alone is one-way.

The compiler supports data-disabled on native buttons and these supported controls, data-required on the supported controls, and data-checked on checkbox inputs. Native properties retain native validation, inclusion in FormData, and checked/value behavior. A fixed form may be the root or live inside it; containing forms for bound controls need a unique simple ID inside the island. A select contains only explicitly closed static options and optgroups, with plain option text (escape literal markup) and no reactive attributes on options. The compiler rejects parser-repaired markup that doesn't satisfy this boundary. Mount checks effective control type, form association and relevant static select shape before applying any binding. The subsequent correction uses prototype-safe form access and refuses field names that shadow DOM operations required by the original source; see the named-property guide. It does not sanitize HTML, validate arbitrary external DOM changes or change what native form actions do.

Still rejected: radio groups, multiple select, file/password/date/hidden/range/email/URL/tel/time/color and other input types, editable content, external form or datalist association, dynamic options, nested/dynamic stores or binding paths, custom/declarative events, unknown expressions, submit/event-parameter callbacks, async/effect/watch/computed/repeat/persist and multi-module graphs. The same strict mount/lifecycle grammar applies. Native form submission and validation work as the browser normally implements them; the converter does not implement a form library, event validation or transport. A native form reset does not emit input and therefore does not reset Lume state. Do not disguise this as an automatic state reset: a separate application batch should reset state when that is intended.

## Initial measured complete slice (historical)

The full [report-filter form](fixtures/form/) has search and read-only text mirror, number, checkbox and one-way checkbox mirror, select, textarea, native required/disabled behavior, readouts, explicit state-reset and conditional batch actions. All three compiled, normal package bundle and normal source bundle use the same HTML, bootstrap and exact Lume 2.8.0 source, esbuild 0.25.12 ES2020 ESM minification. Each page has one JavaScript asset, zero external imports and no omitted CSS/images/dependencies. The compiler includes its static shape checks, delegated listener, disposal and scheduling. HTML is unchanged (1,868 raw / 673 gzip / 474 Brotli bytes). Compression uses gzip level 9 and Brotli quality 11; numbers below are raw / gzip / Brotli bytes.

| Variant | JS unminified | JS minified | Total HTML + minified JS |
| --- | ---: | ---: | ---: |
| Package bundle | 14,600 / 4,205 / 3,718 | 7,086 / 2,960 / 2,661 | 8,954 / 3,633 / 3,135 |
| Source bundle | 14,624 / 4,194 / 3,697 | 7,090 / 2,962 / 2,674 | 8,958 / 3,635 / 3,148 |
| Compiled | 9,692 / 2,312 / 1,976 | 6,215 / 1,865 / 1,624 | 8,083 / 2,538 / 2,098 |

Compared with the slightly stronger minified package control, this slice saves 871 raw bytes (9.7%), 1,095 gzip bytes (30.1%) and 1,037 Brotli bytes (33.1%). These savings are smaller than the earlier tiny text/attribute islands; more native operations and shape assertions remain. They do not establish savings for a full application or a site sharing one cached bundle across many pages. Unsupported programs have no compiled result; an ordinary bundle is the explicit alternative, not an unmeasured hidden fallback.

### Browser observations

88 actual browser navigations in two fresh runs, Node 24.24.0 and Chrome for Testing 156.0.8078.4 with Playwright 1.64.1. Each trial creates a new no-store context in the same running browser, uses loopback, rotates variant order within each fixture/encoding round, and serves actual identity, gzip or Brotli bodies. Browser Resource Timing encoded/decoded body sizes, server payload byte count and one script import total exactly match the size table on every trial. Headers and connection overhead are not payload bytes. There are 16 identity and four gzip/four Brotli measurements per variant; eight same-source distinct-URL A/A identity pairs measure local variation. The compressed cases verify transfer bytes, not a compressed-load speed conclusion.

Identity medians below: navigation load, 250 separate delegated synthetic native input events each followed by a microtask, and one burst of 500 input events followed by a microtask. Each checks readout and mirrored control final values. This is JavaScript/DOM update work in the browser, not a human keystroke, visual presentation, forced layout or network latency measurement. Renderer used JS heap is sampled after explicit Chrome DevTools Protocol GC before/after interactions, in KiB; not per-island allocations.

| Variant | Load ms | 250 separate ms | 500 burst ms | Heap before / after KiB |
| --- | ---: | ---: | ---: | ---: |
| Package bundle | 66.10 | 7.50 | 5.60 | 744.1 / 843.2 |
| Source bundle | 64.15 | 8.70 | 5.90 | 744.1 / 843.2 |
| Compiled | 61.50 | 6.10 | 6.10 | 720.3 / 805.5 |

Paired compiled-minus-source differences (median / observed range, ms): load −0.05 / −35.7 to 26.5; separate −1.75 / −7.6 to 2.2; burst +0.05 / −7.5 to 5.4. A/A medians −4.30, +0.65 and +0.10 ms, respectively, with wide ranges (load −63.5 to 68.2 ms). Smaller separate-input samples are not a robust general speedup, and the burst/cold paired result is indistinguishable from noise. Median renderer DOM counts are unchanged before and after: one document, 128 nodes, four event listeners (all paths now need the delegated input listener). Modest sampled heap differences are not a leak or production memory guarantee.

### Exact correctness and rejection

- Three complete served implementations agree on 37 browser checkpoints, 71 normalized mutation records, and 56 native/synthetic input, change, composition, reset and invalid event records; repeated receipts byte-identical before lossless JSON formatting. Actual keyboard selection replacement retains caret, literal markup-like text is text, and actual CDP Japanese IME composition commands expose composing input and commit with matching intermediate values. This is a pinned browser IME protocol test, not a claim about physical operating-system IMEs.
- Actual native number editing enters incomplete `1e-` (value empty, badInput true, valueAsNumber NaN) and completes `1e-3` rather than losing the edit to a redundant setter. This Chrome normalizes typed/programmatically supplied negative zero to positive zero through valueAsNumber; do not invent a signed-zero state from that control. Mirrored fields, checkbox, select, textarea, conditional branch using pending input, batching, native disabled/required state, reset-with-stale-state and one-way checkbox behavior match. The invalid native submit dispatches invalid events for query, amount, period and notes and does not navigate; real valid GET submission serializes names, value, selected/checked entries and CRLF textarea unchanged. A pending input is discarded on disposal, same-root remount resets correctly and three actual replacements leave detached control events inert. Eight altered runtime form shapes are refused before mutation.
- Independent actual browser edge probe: 15 checkpoints/11 mutation records, exact null/NaN state, input number string versus number, checkbox data-bind/data-checked ordering and required unchecked validity, missing option (state remains value, selectedIndex −1), disabled selected option omitted from FormData, duplicate-value options retain native second selection when state is unchanged, and newline normalization. It preserves the browser/Lume behaviors rather than “fixing” them.
- 108 strict research unit tests (71 previous plus 37 new) including fail-closed unsupported types, malformed/implicit/repaired select structure, reactive options, dynamic association/paths, unsafe handlers and existing grammar. Previous two full generated asset/size/browser traces and 33 operator/initial mutation witnesses are exactly unchanged; previous handwritten probe reproduces exact sizes and trace.
- Existing npm run validate (652 tests plus build/size/complexity/lint/types/coverage/docs) and npm run test:e2e (45 actual Chromium tests) both pass. Independent exact main snapshot and final research pack are byte-identical Lume.js 2.8.0 SHA256 `b2b36dfae0f9d81d4550f99f267563a769c4125e6879503f3c3875e1feec8429`. No production source, declarations, package, version, site, or dependency change.

## Reproduce

```sh
npm ci
npm run build
node --test research/lume-to-vanilla-js/test.mjs research/lume-to-vanilla-js/test-form.mjs
# Use npx playwright install chromium or set CHROMIUM to the pinned executable
CHROMIUM=/path/to/chrome-headless-shell node research/lume-to-vanilla-js/verify-form.mjs
CHROMIUM=/path/to/chrome-headless-shell node research/lume-to-vanilla-js/verify-form-edges.mjs
CHROMIUM=/path/to/chrome-headless-shell node research/lume-to-vanilla-js/measure.mjs --form
node research/lume-to-vanilla-js/summarize.mjs --form-corrected # current correction
node research/lume-to-vanilla-js/summarize.mjs --form # historical original measurements
```

The [official pinned Chrome archive](https://storage.googleapis.com/chrome-for-testing-public/156.0.8078.4/linux64/chrome-headless-shell-linux64.zip) is the same one used for the first experiment. Exact recorded values (format compacted for readability): [complete form trace and size table](evidence/form-correctness.json), [edge trace](evidence/form-edges.json), [measurement run 1](evidence/form-measure-run1.json), [run 2](evidence/form-measure-run2.json), [derived metrics/ranges](evidence/form-summary.json). Earlier records remain untouched; run the original commands without --form to repeat them.

**Next decision:** this is a practical extension for fixed native filter/editor islands, not a full-app path. Dynamic form generation, radio groups, complex values, explicit dependencies versus runtime computed/watch/effect and keyed lists need separate soundness proofs. Keep standard optional build tooling and explicit lifecycle; do not expand Lume's v3 or production runtime merely to suit a research compiler.
