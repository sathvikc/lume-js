# What can we verify about adoption and delivery?

[Back to v3 discovery](DISCOVERY.md) · 23 December 2026 UTC

## A real handoff between the two projects

**New observation.** A developer who follows the two package names has three independent problems to solve. They need to identify which server API actually ships, agree on how the client finds the payload, and decide who owns a field edited before startup. A different reactive graph solves none of these.

| Evidence inspected | Consequence |
| --- | --- |
| [lume-ssr@1.0.0 metadata](https://registry.npmjs.org/lume-ssr/1.0.0) and [published tarball](https://registry.npmjs.org/lume-ssr/-/lume-ssr-1.0.0.tgz) | The package root exposes `h`, `Fragment`, string/array/document rendering and utilities. No `serializeState`, `renderToStream` or automatic JSX runtime file in this archive. A static string render is still useful. |
| [Lume-SSR main manifest](https://github.com/sathvikc/lume-ssr/blob/f21c1e9c78f56a40b7be3fa3aba61c9f83633a10/package.json), [exports](https://github.com/sathvikc/lume-ssr/blob/f21c1e9c78f56a40b7be3fa3aba61c9f83633a10/src/index.js) and [guide](https://github.com/sathvikc/lume-ssr/blob/f21c1e9c78f56a40b7be3fa3aba61c9f83633a10/docs/client-hydration.md) | The same manifest version on main includes these capabilities. The guide reads the matching ID explicitly. Main's [serializer](https://github.com/sathvikc/lume-ssr/blob/f21c1e9c78f56a40b7be3fa3aba61c9f83633a10/src/core/render.js#L66-L82) defaults to `__lume_state__` and escapes less-than signs in JSON. |
| [lume-js@2.7.0 metadata](https://registry.npmjs.org/lume-js/2.7.0), [archive](https://registry.npmjs.org/lume-js/-/lume-js-2.7.0.tgz), [client reader](../../../src/addons/hydrateState.js), [initial DOM write](../../../src/core/bindDom.js#L261-L271) | The client defaults to `#__LUME_DATA__`. Missing or rejected data can look like a legitimate empty object. Parsing initializes data. Binding applies it to existing controls. Neither operation reconstructs a component tree. |

### Browser check

Node 24.22.3, locked Lume.js Playwright install, Chromium Headless Shell 156.0.8078.4, fresh page content per case, no network on the page. Server code from **main f21c1e9**, client from **npm 2.7.0 global build**. This deliberately tests a prospective combination. It does not demonstrate a published package pair with these APIs.

| Serializer options | Reader selector | Before binding | Observed after binding |
| --- | --- | --- | --- |
| Default | Default | Filled `draft` | Reader returned `{}`. Probe stopped before mounting. |
| Default | `#__lume_state__` | Filled `draft` | Parsed `server`. Same input node, value became `server`. |
| `{ id: '__LUME_DATA__' }` | Default | Filled `draft` | Same result. Changing either end fixes lookup alone. |
| Default | `#__lume_state__` | Copied current input into the seed after parsing | Same node, `draft` survived. A later input event updated state. |

All three matched cases round-tripped a literal closing script tag as data and propagated the later edit. One ordinary text input, a Playwright fill and an explicit event do not cover real autofill, composition, streaming, strict CSP, hostile markup or the user's desired merge policy.

### Repeat independently

Use an isolated scratch directory. Obtain the two registry tarballs with `npm pack --ignore-scripts lume-js@2.7.0 lume-ssr@1.0.0`. Inspect `tar -tzf` and `tar -xOf lume-ssr-1.0.0.tgz package/src/index.js`. The following SHA-256 values identify the downloaded archives independently of the earlier local builds.

```text
1579d3d020981f1eb95ec554a901fbbc4e13be3a172a102caa7eac6218e9236f  lume-js-2.7.0.tgz
7f1b5d3a75f70116f65030d7369069f83c11e9edee5ce6c00657ff9dd0059488  lume-ssr-1.0.0.tgz
```

With `lume-ssr` checked out at the full SHA linked above, the client archive in the working directory, `tar -xOf lume-js-2.7.0.tgz package/dist/lume.global.js > global.js`, and Playwright from the client lockfile available to Node, this condensed ESM reproduction prints the observations. Use an isolated checkout, never an application page.

```js
import { chromium } from 'playwright'
import { h, renderToString, serializeState } from './lume-ssr/src/index.js'

const browser = await chromium.launch()
try {
  const page = await browser.newPage()
  const field = await renderToString(h('input', {
    name: 'q', 'data-bind': 'q', value: 'server'
  }))
  const id = '#__lume_state__'
  for (const [options, selector, adopt] of [
    [{}, undefined, false], [{}, id, false],
    [{ id: '__LUME_DATA__' }, undefined, false], [{}, id, true]
  ]) {
    const json = serializeState({ q: 'server', label: '</script>' }, options)
    await page.setContent('<main>' + field + '</main>' + json)
    await page.locator('input').fill('draft')
    await page.addScriptTag({ path: './global.js' })
    console.log(await page.evaluate(({ selector, adopt }) => {
      const input = document.querySelector('input')
      const data = Lume.hydrateState(selector, d => typeof d?.q === 'string')
      const parsed = { ...data }
      if (!data.q) return { parsed }
      if (adopt) data.q = input.value
      const store = Lume.state(data)
      const stop = Lume.bindDom(document.querySelector('main'), store)
      const after = input.value
      const sameNode = input === document.querySelector('input')
      input.value = 'later'
      input.dispatchEvent(new Event('input', { bubbles: true }))
      stop()
      return { parsed, after, sameNode, final: store.q }
    }, { selector, adopt }))
  }
} finally {
  await browser.close()
}
```

### What this changes

- **Low-cost control.** A versioned recipe can explicitly match the ID, validate a narrow set of public fields and read an allowed draft field before startup. Compare with no JSON at all using named form controls and a normal submit. Preserve server authority over identity, price, permissions and validation. Copying every DOM value is unsafe and can erase fresher state.
- **Possible product.** Explore a checked handoff that describes public fields, server revision, region identity and editable draft rules. Report missing, duplicate, invalid and unsupported payloads separately. Give another server the same test vectors. This could live in docs, a checker, an adapter or a full renderer. Cross-repo releases need independent ownership.
- **Stream complication.** The [source for Suspense swaps](https://github.com/sathvikc/lume-ssr/blob/f21c1e9c78f56a40b7be3fa3aba61c9f83633a10/src/core/stream.js#L58-L65) emits inline script and replaces a placeholder. The [chunk writer](https://github.com/sathvikc/lume-ssr/blob/f21c1e9c78f56a40b7be3fa3aba61c9f83633a10/src/core/stream.js#L119-L146) emits another inline call. Test a policy that disallows inline execution, failed boundaries and an already edited fallback. An element plugin for ordinary script tags does not establish coverage of literal strings. No streamed integration was run.


### Independent cross-project corroboration

A second source review checked the current **unpublished** Lume-SSR development line and its separately recorded experiments. This is different evidence from the historical npm/main comparison above. The prior browser check remains valid for exactly the pair it used; it was not rerun against another server version.

| Artifact | Verified distinction |
| --- | --- |
| npm `lume-ssr@1.0.0` | Historical published archive inspected in this pass; no serializer, streaming or automatic JSX runtime in that archive. |
| [main f21c1e9](https://github.com/sathvikc/lume-ssr/tree/f21c1e9c78f56a40b7be3fa3aba61c9f83633a10) | Source used for the browser check above; its manifest says 1.0.0 but contains additional APIs. |
| [evolution/standalone-ssr, ada362b](https://github.com/sathvikc/lume-ssr/tree/ada362bd1fa54a833d03319b54811627f8b2d1e7) | Verified branch head and [manifest](https://github.com/sathvikc/lume-ssr/blob/ada362bd1fa54a833d03319b54811627f8b2d1e7/package.json): 0.1.0-alpha.9, six typed exports, no runtime or peer dependencies. Its [changelog](https://github.com/sathvikc/lume-ssr/blob/ada362bd1fa54a833d03319b54811627f8b2d1e7/CHANGELOG.md) marks it unpublished. This is locally packable work, not a registry install promise. |
| [research/competitive-roadmap, 6e369fd](https://github.com/sathvikc/lume-ssr/tree/6e369fd78bba81849b907679eaf488cce59cb7ad/docs/research/competitive-roadmap) | Verified branch head; four commits ahead of alpha.9 with only research files added. The [cart proof](https://github.com/sathvikc/lume-ssr/blob/6e369fd78bba81849b907679eaf488cce59cb7ad/docs/research/competitive-roadmap/proof/cart/README.md) uses that exact locally packed alpha.9, not published npm 1.0.0, and does **not** import Lume.js. |

**The seed mismatch hypothesis survives source inspection.** Alpha.9's [serializer](https://github.com/sathvikc/lume-ssr/blob/ada362bd1fa54a833d03319b54811627f8b2d1e7/src/core/render.js) defaults to `__lume_state__` and encodes less-than signs, U+2028/U+2029 and the id attribute; [the alpha guide](https://github.com/sathvikc/lume-ssr/blob/ada362bd1fa54a833d03319b54811627f8b2d1e7/docs/client-hydration.md) reads the exact ID explicitly. Lume.js's [reader](../../../src/addons/hydrateState.js) defaults to `#__LUME_DATA__`, accepts one matching JSON script, optionally validates and returns `{}` on missing/invalid/rejected data. Its validator does not itself establish field authority or preserve edits. There is no shared hydration contract between the projects. Matching explicit IDs (or using named native controls without a seed) remains a cheap control worth trying first; no new alpha/client browser integration is claimed.

**Streaming options changed after the source used above.** Alpha.9 [source](https://github.com/sathvikc/lume-ssr/blob/ada362bd1fa54a833d03319b54811627f8b2d1e7/src/core/stream.js) and [stream policy](https://github.com/sathvikc/lume-ssr/blob/ada362bd1fa54a833d03319b54811627f8b2d1e7/docs/api-reference.md#stream-policy) support `progressive:false` (one resolved chunk, no generated swap scripts/markers), an escaped caller-provided CSP nonce, demand-driven output and reader/AbortSignal cancellation. Progressive swaps still use script and temporary div markers; buffering is recommended for script-disabled or restricted table/select/SVG/template contexts. Caller-authored async work must manage its own cancellation; nonce support does not preserve a user's edited fallback. Test both policy choices if investigating E/G or renderer integration.

**Already available selective enhancement control.** The separate alpha.9 cart research includes actual machine-generated [result.json](https://github.com/sathvikc/lume-ssr/blob/6e369fd78bba81849b907679eaf488cce59cb7ad/docs/research/competitive-roadmap/proof/cart/result.json) and [recovery provenance](https://github.com/sathvikc/lume-ssr/blob/6e369fd78bba81849b907679eaf488cce59cb7ad/docs/research/competitive-roadmap/proof/cart/RECOVERY.md). Independently counted 16/16 passes, eight each in Chromium 158.0.8127.0 and Firefox 162.0.1; Node 24.24.0. One compiled typed JSX cart component was imported by both server and browser. Actual case coverage: script-free static page; JS-disabled disclosure/full cart; delayed JSON and matching parsed HTML, same served module hash, escaped test text/attribute and strict CSP; failed/malformed data with retry; abort on overlap; intentionally uncancelled earlier response suppression; optional bundle. Encoded Brotli JS only was 8,009 B in nine requests (native ESM) or 2,447 B in one request (optional bundle) in both engines. These are fixture responses, not library size, total page size or general speed. Existing recorded runs and source were inspected; no redundant fresh test run here.

Its [client](https://github.com/sathvikc/lume-ssr/blob/6e369fd78bba81849b907679eaf488cce59cb7ad/docs/research/competitive-roadmap/proof/cart/client.js) uses narrow input validation, a request sequence, AbortController, normal DOM and an app-owned HTML sink. It eagerly fetches, replaces descendants in the display region and preserves focus on stable controls outside that region. It does not prove arbitrary descendant focus/selection or draft retention, automatic teardown, server-side cancellation, real authenticated mutations, hydration, lazy activation or Trusted Types compatibility. The initial empty state is synthetic. The [inventory example](https://github.com/sathvikc/lume-ssr/tree/ada362bd1fa54a833d03319b54811627f8b2d1e7/examples/inventory) also provides a no-client-JS form/redirect control.

**Effect on discovery:** add these existing controls when exploring [editor](TRIALS.md#editor), [shell](TRIALS.md#shell) and [routes](TRIALS.md#routes). A broad shared framework is still an option; so is plain native enhancement or an optional adapter. Do not count generic shared JSX, basic selective enhancement or stale-result suppression as unbuilt opportunities without comparing the existing fixture. Conversely neither fixture settles editable local/server merge, retained descendant lifetime, routing, or the buyer's preferred architecture. The other project's independent release boundaries and work remain intact.

## Is the pain real?

These are independent observations of different jobs. Confidence in the individual observation differs from confidence that a developer will switch to Lume. No customer research, adoption estimates or independent reproduction of company outcomes is implied.

| Source | What happened | What to try, and what it cannot tell us |
| --- | --- | --- |
| [Lume.js #12, March–April 2026](https://github.com/sathvikc/lume-js/issues/12), [maintainer explanation](https://github.com/sathvikc/lume-js/issues/12#issuecomment-4189295219) | The report blamed multiple properties. A handler import from the wrong entry prevented startup. Closed after the import correction. | Test the experience of adding the first handler after a working counter, including module scope and event wiring. One report does not show incidence, or establish that every inline event in the example worked. |
| [Installation guide](../../guides/installation.md), [CDN build](../../../scripts/build-cdn.js), [changelog](../../../CHANGELOG.md) | Readable and minified module families can load separate copies of tracking state. A working import can still miss updates. | Contrast an integrated entry, split exports with one shared dependency, and explicit data exchange across runtimes. Missing exports and split identity are different faults. |
| [Wizard](../../../examples/form-heavy/main.js#L101-L143) and [submit checks](../../../examples/form-heavy/main.js#L350-L359) | The example coordinates values, checking, availability and last checked input. It returns early for short names before incrementing the request counter. Consumers also compare the checked value. | Source inference only. A pending older call can still write status after shortening the name. Do not infer that it authorizes submission. Test valid → short → valid, reset during work and returning to the same value. |
| [Altinity SQL Browser #577](https://github.com/Altinity/altinity-sql-browser/issues/577), July 2026 | A request to evaluate Preact for a folding shell calls out preserving focus as a view disappears, avoiding competing writers and comparing complete slices. Closed as not planned. | Model a drawer whose trigger disappears while another control receives focus. This is a detailed problem statement, no evidence of a successful migration. |
| [GitHub engineering on Web Components](https://github.blog/engineering/architecture-optimization/how-we-use-web-components-at-github/) | Describes evolving internal Catalyst behaviors into reusable elements, with TypeScript conventions and actions to reduce boilerplate. | Compare an internal controller with extraction to a portable custom element. One organization's infrastructure can outweigh the cost of hand-written elements. |
| [Contexte migration as reported by htmx](https://htmx.org/essays/a-real-world-react-to-htmx-port/), 2022 | A Django team's port moved UI responsibilities into server templates. The account emphasizes working across the stack. | Project advocate's summary of a conference report. Measure both server and client changes for a new validation rule. Avoid projecting its line counts onto other teams. |
| [Shopify engineering on Admin](https://shopify.engineering/remixing-admin), 2025 | Route loaders let data fetching overlap with component loading and support prefetch into an existing cache in a SPA. | Test opening a product editor before its view module loads. Framework migration, caching and organizational standardization are confounded. No speed multiplier transfers. |
| [GitHub engineering on Issues navigation](https://github.blog/engineering/architecture-optimization/from-latency-to-instant-modernizing-github-issues-navigation-performance/), 2026 | Eager prefetch across lists would increase server work for unopened issues. The team describes value in local partial data. | Compare cold fetch, intent prefetch and showing known fields with freshness labels. Count wasted queries, stale displays, unauthorized carryover and useful first interaction. |
| [Datastar #1205](https://github.com/starfederation/datastar/issues/1205), [1.0.4 notes](https://github.com/starfederation/datastar/releases/tag/v1.0.4), [1.0.5 notes](https://github.com/starfederation/datastar/releases/tag/v1.0.5) | Maintainers record fixes for cleanup races, then separate issues involving incomplete number edits, form controls named `id` and morphing. | Reuse the failure shapes, including delivery between removal and observer notification. The release notes describe past defects and are not a test of current builds. |

## Version ledger

Registry `dist-tags.latest` and matching `time[version]` read on 2026-12-23 UTC from `https://registry.npmjs.org/<package>` with scoped slashes encoded. The dates record publication. Links target exact metadata. Documentation in [the comparison](OPTIONS.md) reflects living guides. Patch-by-patch conformance remains untested. Only the two Lume archives above were inspected for their contents in this pass.

| Package and version | Published UTC |
| --- | --- |
| [lume-js 2.7.0](https://registry.npmjs.org/lume-js/2.7.0) | 2026-12-23 |
| [lume-ssr 1.0.0](https://registry.npmjs.org/lume-ssr/1.0.0) | 2025-12-21 |
| [react 19.3.1](https://registry.npmjs.org/react/19.3.1) | 2026-10-14 |
| [react-dom 19.3.1](https://registry.npmjs.org/react-dom/19.3.1) | 2026-10-14 |
| [preact 11.3.0](https://registry.npmjs.org/preact/11.3.0) | 2026-12-05 |
| [@preact/signals-core 1.15.0](https://registry.npmjs.org/@preact%2Fsignals-core/1.15.0) | 2026-12-10 |
| [@preact/signals 2.12.0](https://registry.npmjs.org/@preact%2Fsignals/2.12.0) | 2026-12-10 |
| [solid-js 2.0.6](https://registry.npmjs.org/solid-js/2.0.6) | 2026-12-20 |
| [vue 3.5.48](https://registry.npmjs.org/vue/3.5.48) | 2026-12-18 |
| [@vue/reactivity 3.5.48](https://registry.npmjs.org/@vue%2Freactivity/3.5.48) | 2026-12-18 |
| [svelte 5.63.0](https://registry.npmjs.org/svelte/5.63.0) | 2026-12-20 |
| [alpinejs 3.17.6](https://registry.npmjs.org/alpinejs/3.17.6) | 2026-12-01 |
| [htmx.org 2.0.11](https://registry.npmjs.org/htmx.org/2.0.11) | 2026-09-22 |
| [lit 3.3.3](https://registry.npmjs.org/lit/3.3.3) | 2026-05-14 |
| [@builder.io/qwik 1.20.5](https://registry.npmjs.org/@builder.io%2Fqwik/1.20.5) | 2026-12-06 |
| [astro 7.5.3](https://registry.npmjs.org/astro/7.5.3) | 2026-12-21 |
| [@hotwired/stimulus 3.2.2](https://registry.npmjs.org/@hotwired%2Fstimulus/3.2.2) | 2023-08-07 |
| [rxjs 7.8.2](https://registry.npmjs.org/rxjs/7.8.2) | 2025-02-22 |
| [@reduxjs/toolkit 2.17.0](https://registry.npmjs.org/@reduxjs%2Ftoolkit/2.17.0) | 2026-12-22 |
| [mobx 7.1.8](https://registry.npmjs.org/mobx/7.1.8) | 2026-11-26 |
| [alien-signals 3.2.1](https://registry.npmjs.org/alien-signals/3.2.1) | 2026-05-14 |
| [vanjs-core 1.6.2](https://registry.npmjs.org/vanjs-core/1.6.2) | 2026-11-01 |
| [knockout 3.5.3](https://registry.npmjs.org/knockout/3.5.3) | 2026-03-25 |
| [petite-vue 0.4.1](https://registry.npmjs.org/petite-vue/0.4.1) | 2022-01-18 |
| [react-router 8.5.5](https://registry.npmjs.org/react-router/8.5.5) | 2026-12-16 |
| [@tanstack/query-core 5.108.9](https://registry.npmjs.org/@tanstack%2Fquery-core/5.108.9) | 2026-12-18 |
| [xstate 5.33.5](https://registry.npmjs.org/xstate/5.33.5) | 2026-12-06 |
| [@lit-labs/ssr 4.1.0](https://registry.npmjs.org/@lit-labs%2Fssr/4.1.0) | 2026-05-14 |

**Distribution traps.** The [Datastar installation guide](https://data-star.dev/guide/getting_started) points to GitHub bundles. This review references [v1.0.5](https://github.com/starfederation/datastar/releases/tag/v1.0.5), since the similarly named [npm package](https://registry.npmjs.org/@starfederation%2Fdatastar/1.0.0-beta.11) returned 1.0.0-beta.11 as latest. The earlier [size comparison](proof/README.md) still measures Signals Core 1.14.2. The registry now points to 1.15.0. Do not apply future implementation details from [Vue's engine PR](https://github.com/vuejs/core/pull/12349) to stable 3.5 by inference. The [npm gitHead for the client](https://github.com/sathvikc/lume-js/compare/7c25ae37a895cc199c3c706bbf8f6b71e7eb627e...d03d08b05336e83635b9eafefc8f39daddde182f) predates main. Equal version strings alone are weak evidence of equal artifacts.
