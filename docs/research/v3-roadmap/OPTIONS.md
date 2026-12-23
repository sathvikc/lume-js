# Architecture options by developer task

[Discovery](DISCOVERY.md) · [Version ledger and evidence](FIELD-NOTES.md#version-ledger) · [Trials](TRIALS.md)

Primary guides, source and release notes read 23 December 2026. The behavior columns summarize those sources. Costs, combinations and examples are design inferences. None of the hypothetical APIs below exist as a v3 contract. No competitor performance rankings are implied.

## When does a price change?

Suppose a user changes quantity from 1 to 2 at 10 per item and then applies a discount of 3. The final total is 17. A sum read between the edits could be 20 with immediate writes, 10 with a previous committed snapshot, or unavailable until a transaction closes. A subscriber might reasonably see only 17. An audit log might need both actions. Pick the histories users need before picking a data structure.

| Model and source | Developer behavior | Useful when | Cost to expose |
| --- | --- | --- | --- |
| [v2 store](../../../src/core/state.js), [effect](../../../src/core/effect.js), [batch](../../../src/core/batch.js) | Property mutation is immediate, automatic effects normally follow the store queue. Plain functions read current inputs. Explicit batching groups work. | Simple mutable models and imperative handlers | Shallow observation, alias bypass, separate effect modes and eager [computed](../../../src/addons/computed.js) cache. Rollback is a separate problem. |
| [Signals Core](https://github.com/preactjs/signals/blob/main/packages/core/README.md), [algorithm](https://preactjs.com/blog/signal-boosting/) | Pass a cell, read `.value`, derive on demand, group writes. Main documents experimental `asyncComputed` with pending and error state. | Independent consumers of expensive projections, explicit capabilities | Replacing a record in one cell can invalidate broad reads. Splitting cells adds modeling. Check experimental APIs against the actual installed artifact. |
| [Vue](https://vuejs.org/guide/extras/reactivity-in-depth.html), [advanced APIs](https://vuejs.org/api/reactivity-advanced) | Deep or shallow Proxy and refs coexist with computed values, watchers and effect scopes. | Nested records, collections and optional object convenience | Raw/proxy identity, destructuring primitives, ref unwrapping and collection behavior need teachable rules. Framework watcher scheduling differs from a standalone graph. |
| [Solid 2 migration](https://docs.solidjs.com/migration/from-solid-1/) | Accessor pairs and draft store setters stage ordinary writes until commit. An explicit flush can expose a change immediately. | Coordinated scheduling and UI with pending work | Code reading after setting may see an older value. Port tests and event handlers from synchronous assumptions, including Solid 1 examples. |
| [MobX actions](https://mobx.js.org/actions.html) | A named action can group observable mutations before reactions run. Post-await mutations require their own action context under enforcement. | Domain models with explicit mutation boundaries | Define which reads track, which mutations are legal and what happens on a throw. Batched reactions do not imply undo. |
| [Redux Toolkit and Immer](https://redux-toolkit.js.org/usage/immer-reducers), [listeners](https://redux-toolkit.js.org/api/createListenerMiddleware) | A reducer mutates a draft to produce a new immutable state. Middleware can respond to actions. | History, replay, shared snapshots, explicit causes | Normalize identity, preserve unchanged references, memoize costly selectors. Replaying pure updates does not safely repeat external writes. |
| [RxJS switchMap source](https://github.com/ReactiveX/rxjs/blob/7.8.2/src/internal/operators/switchMap.ts), [XState actors](https://stately.ai/docs/actors) and [invocation](https://stately.ai/docs/invoke) | Switch subscriptions as queries change, or model editing, saving and conflict as explicit states with invoked work. | Ordered events, streams and workflows where legal transitions matter | A stream need not have a current value. Define completion, error and cancellation. Unsubscribing only stops external work with appropriate teardown. Actors add a protocol and lifecycle. |

**Engine sourcing.** Try an existing core directly, adapt an engine such as [Alien Signals](https://github.com/stackblitz/alien-signals), use a host's own runtime, or own a purpose-built implementation. A dependency can reduce algorithm work and bring maintained tests, with upstream timing, licensing, duplicate-install and upgrade obligations. An adapter is only worth its extra surface if it preserves required behavior or reduces switching cost. Owning internals buys control and makes orphan handling, reentrancy, dynamic edges, equality and debugging permanent work. [Alien #115](https://github.com/stackblitz/alien-signals/issues/115) provides a historical nested-effects case to replay against a pinned version.

**Standards horizon.** [TC39's Stage 1 list](https://github.com/tc39/proposals/blob/main/stage-1-proposals.md) includes [Signals](https://github.com/tc39/proposal-signals) and [Observable](https://github.com/tc39/proposal-observable). A low-level watcher for changing values and a sequence of notifications solve different jobs. [Async Context](https://github.com/tc39/proposal-async-context) is [Stage 2](https://github.com/tc39/proposals#stage-2). Propagating context does not choose which async result is still relevant. [Lit warns about duplicated signal polyfills](https://lit.dev/docs/data/signals/). Compare a polyfill-based integration with explicit read/subscribe exchange. Similar method names do not make separate tracking stacks interoperable.

### Same calculation, different ergonomics

Illustrative alternatives. Helper names are local to each sketch. A value cell, object proxy over cells, immutable model and pure function can all back a form.

```js
// Existing v2 plus ordinary JS. Every caller chooses when to evaluate.
const total = order => order.qty * 10 - order.discount
batch(() => { order.qty = 2; order.discount = 3 })
submit(total(order))

// Cells. A consumer can receive just the read-only projection.
const due = computed(() => qty.value * 10 - discount.value)
commit(() => { qty.value = 2; discount.value = 3 })
submit(due.value)

// Object view of the same graph. Pass the handle to keep future reads live.
const quote = derive(() => draft.qty * 10 - draft.discount)
edit(draft, { qty: 2, discount: 3 })
submit(quote.read())

// Explicit transition. One action describes one business change.
const next = reduce(previous, { type: 'requote', qty: 2, discount: 3 })
submit(total(next))
```

These sketches assume a committed value at submit time. A staged version could submit the action payload or wait for a commit. The server would still price the order itself. Compare what changes when a second view needs the total, a validation rule fails mid-edit, or an export must reflect the exact reviewed revision. If the important feature is atomic rejection, validate a proposed next snapshot before exposing it or implement isolated drafts. Undoing already observed side effects needs an application policy.

## Who owns the view?

| Approach and evidence | What a developer writes | Where complexity moves |
| --- | --- | --- |
| Native HTML, [Stimulus lifecycle](https://stimulus.hotwired.dev/reference/lifecycle-callbacks), [Lume live binding](../../../src/addons/bindLive.js) | Real forms with names and actions, listeners or named controllers that connect and disconnect around server markup | Existing nodes survive if the host preserves them. Mutation observation is asynchronous. Define how moves, reattachment and work arriving before observer delivery behave. |
| [Alpine](https://alpinejs.dev/directives/on) with [Vue-based reactivity](https://alpinejs.dev/advanced/reactivity), [Petite Vue](https://github.com/vuejs/petite-vue), [Knockout](https://knockoutjs.com/documentation/computed-pure.html) | Inline event expressions or scoped bindings near the affected element. Knockout also demonstrates pure computations sleeping without consumers. | Easy local behavior. Shared domain rules, expression security, editor tooling, scopes and resource cleanup need conventions. Compare extracted JS actions with expressions. |
| [htmx 2](https://htmx.org/events/) and [request coordination](https://htmx.org/attributes/hx-sync/), [Datastar attributes](https://data-star.dev/reference/attributes) and [backend requests](https://data-star.dev/guide/backend_requests) | htmx connects triggers to server HTML swaps and supports request strategies. Datastar combines client signals with server element and signal patches, including SSE. | Backend owns more transitions. Define latency masking, preservation of local edits, reconnect and target selection. An adapter can coexist with local state if each region has a clear writer. |
| [VanJS](https://vanjs.org/tutorial), [Lit templates](https://lit.dev/docs/templates/overview/), [Lit lifecycle](https://lit.dev/docs/components/lifecycle/) | JS tag functions or tagged templates with dynamic parts. Custom elements can expose properties, slots and events to multiple frameworks. | Typed composition without requiring a new file grammar. Rich components still need keyed identity, connection and listener handling, styling and accessibility. A template literal alone requires no JSX build. |
| [React rendering](https://react.dev/learn/render-and-commit) and [identity](https://react.dev/learn/preserving-and-resetting-state), [Preact Signals](https://preactjs.com/guide/v11/signals/) | Render a component tree and reconcile output. Preact can also bind a signal directly into JSX for targeted updates. | Keys, position and type determine what survives. Rendering a component is distinct from changing actual DOM. Measure view work, diff work and DOM writes separately. |
| [Vue compiler and runtime](https://vuejs.org/guide/extras/rendering-mechanism), [Svelte 5](https://svelte.dev/docs/svelte/overview), [Solid 2](https://docs.solidjs.com/migration/from-solid-1/) | Vue can optimize a virtual tree with compiler hints. Svelte compiles components and supports [proxied state](https://svelte.dev/docs/svelte/$state). Solid combines JSX with fine-grained computations. | Build-time knowledge can reduce runtime discovery and enable diagnostic locations. Generated code, development reload, integration and source-level debugging become product work. |

JSX is a syntax choice. A [TypeScript JSX transform](https://www.typescriptlang.org/docs/handbook/jsx.html) can target a virtual tree, DOM factories or a server string renderer. [React Compiler](https://react.dev/learn/react-compiler/introduction) automates memoization within React's model. [Svelte's derived transform](https://svelte.dev/docs/svelte/$derived) tracks reads after certain direct awaits, with different behavior inside called functions. A checker of existing HTML, a compiler of binding plans and a language transform provide different benefits and impose different lock-in.

**One interaction in three possible authoring styles** (fragments only). Assume the same action result and accessible error display in all trials.

```html
<form method="post" action="/quote">
  <label>Quantity <input name="qty" type="number" min="1" required></label>
  <button>Update</button>
  <output aria-live="polite" data-bind="price"></output>
</form>
```

```js
// Enhance the server form. The host chooses replacement timing.
const stop = attach(form, { submit: reprice, fields: { qty: positiveInt } })

// Portable element. A host consumes events and supplies new data.
editor.order = order
editor.addEventListener('quote-request', handleQuote, { signal: scope.signal })

// Typed component with its own child tree.
const view = <QuoteForm order={order} onSubmit={reprice} pending={saving} />
```

The first can fall back to a full post with a suitable endpoint. The second needs a documented event payload, bubbling and shadow boundary policy, value/reset rules and a fallback before upgrade. The third needs implementation of the markup and behavior behind `QuoteForm`. Count that code in the comparison. A passive output with a text binding and a full render tree are unfair competitors unless both handle failed submission, stale replies, focus and navigation.


## Where does the first useful screen come from?

| Delivery model | Benefit to test | Failure that distinguishes it |
| --- | --- | --- |
| Client render, static shell or full document navigation | CSR can reuse one running application. Plain links and server forms can avoid coordination. | Slow or failed assets, reload losing a draft, deep links to a client route, back/forward restoration. |
| SSG or server request plus local enhancement | [Lume-SSR](FIELD-NOTES.md#a-real-handoff-between-the-two-projects) or any template system emits real HTML. SSG moves rendering to build time. Request rendering can use authorized, current data. | Stale generated data, user-specific data in shared caches, pre-edit overwritten, missing seed. No virtual tree mismatch still leaves semantic conflicts. |
| Server render plus client hydration | A shared component can render the first page and then own its updates. [React](https://react.dev/reference/react-dom/client/hydrateRoot) expects matching markup. [Vue SSR](https://vuejs.org/guide/scaling-up/ssr.html) documents cross-request state risk. | Different locale, time, IDs, invalid nesting, state or asset revision. Decide when to diagnose, patch, remount or leave static. Measure duplicate data and work. |
| [Astro islands](https://docs.astro.build/en/concepts/islands/) with [activation directives](https://docs.astro.build/en/reference/directives-reference/) or [server islands](https://docs.astro.build/en/guides/server-islands/) | Hydrate selected interactive components on load, idle or visibility. Separately, defer server-rendered regions. | Two islands reading the same cart, duplicate dependencies, slow first click, missed actions, late personalized output and placeholder movement. |
| [Lit SSR](https://lit.dev/docs/ssr/overview/) or a server-rendered light DOM host plus a custom element | Reusable components across server and browser environments. | Test pre-upgrade properties, styles, label association, form value and reset, repeated connection and shadow-root access. [Custom elements](https://html.spec.whatwg.org/multipage/custom-elements.html) and [form value](https://developer.mozilla.org/en-US/docs/Web/API/ElementInternals/setFormValue) have explicit contracts. Today's [bindDom](../../../src/core/bindDom.js#L75-L83) expects an HTMLElement root. A ShadowRoot requires a different boundary. |
| [Streamed boundaries](https://react.dev/reference/react-dom/server/renderToPipeableStream), streamed HTML replacement, live SSE | Show a shell early or keep long-lived results current. Separately decide whether the server sends view fragments or data. | Out-of-order completion, failed boundary after headers, buffered proxies, cancellation, duplicate patches and strict script policies. A one-request stream and a reconnecting subscription need different lifetimes. |
| [Qwik resumability](https://qwik.dev/docs/concepts/resumable/) | Serialize enough relationships to locate handlers and continue work on demand without replaying the whole component setup. | Serializability, optimizer boundaries, module mapping and late handler download. Compare total HTML, serialized state and first-interaction waterfall. Merely deferring a mount does not resume it. |

**Independent server integration options.** Keep two libraries and publish a tested example, define a versioned interchange format with fixtures for any backend, add an optional manifest generator, or build a paired server/client renderer. The last option requires matching code generation, versioned identifiers, asset lookup, error semantics and deployment skew handling. A shared package name does not provide these. For the first two, try plain HTML emitted from a non-JS server as a control. For every server option create fresh request state, project only public data, exercise concurrent users and verify a failed client can still leave useful content.

## Who owns time, failure and navigation?

- **Resources.** A search keyed by text, account and filters can keep a previous result visibly stale during a refresh. An availability check should associate status with the exact pending value. A save needs a durable outcome. Compare explicit [AbortController](https://developer.mozilla.org/en-US/docs/Web/API/AbortController/abort) plus a generation token, a stream switch, a state machine, a scoped resource and [TanStack Query's cancellation policy](https://tanstack.com/query/latest/docs/framework/react/guides/query-cancellation). A shared cache may intentionally keep work alive after one subscriber leaves. Define deduplication, invalidation, freshness, retry, pending/error presentation and eviction before promising a cache.
- **Mutations.** Compare native form submission, [React form actions](https://react.dev/reference/react-dom/components/form), [optimistic UI](https://react.dev/reference/react/useOptimistic) and a versioned command. Reconcile acknowledgments by operation and entity revision. Test an older failure after a newer success. [React Router notes](https://reactrouter.com/explanation/race-conditions) that a canceled browser request may still reach the server. Protect writes on the server and reconcile unknown outcomes before retrying.
- **Navigation.** Compare anchors and GET forms, URL search parameters with a host router, fragment navigation and a [route module](https://reactrouter.com/start/framework/route-module) with loader, action, revalidation and error UI. Track current URL separately from pending destination. Include title, deep links, back/forward, scroll, dirty form exit, focus, asset errors, expired sessions and cancellation of obsolete loads. A router is justified if it removes repeated coordination across screens.
- **Failure boundaries.** Compare result values for expected validation, a local retryable resource, a component fallback and a route fallback. [React component boundaries](https://react.dev/reference/react/Component#catching-rendering-errors-with-an-error-boundary) handle rendering failures with documented exceptions such as ordinary event handlers. Define separate handling for a failed setup, rejected command, listener exception, render throw and late stream failure. Capture enough context to retry, unwind partially acquired resources and avoid destroying unrelated edits.

## How do teams ship and maintain it?

| Concern | Choices worth comparing | Concrete cost or risk to investigate |
| --- | --- | --- |
| Forms and accessibility | Native labels, constraints, [FormData with submitter](https://developer.mozilla.org/en-US/docs/Web/API/FormData/FormData), [requestSubmit](https://developer.mozilla.org/en-US/docs/Web/API/HTMLFormElement/requestSubmit), form-associated elements, headless field bindings or a complete accessible component | Preserve repeated names, disabled controls, files, composition, number editing, caret, reset and keyboard submit. Link messages to fields, expose status and recover focus per [WAI forms](https://www.w3.org/WAI/tutorials/forms/notifications/) and [keyboard guidance](https://www.w3.org/WAI/ARIA/apg/practices/keyboard-interface/). Semantic tags alone cannot establish accessibility. |
| Security and trust | Paths, registered actions, runtime expression evaluator, restricted interpreter, compiled trusted templates | [Alpine CSP build](https://alpinejs.dev/advanced/csp) and [Datastar CSP mode](https://data-star.dev/reference/security) show different tradeoffs. A nonce or a [Trusted Types policy](https://developer.mozilla.org/en-US/docs/Web/API/Trusted_Types_API) does not validate arbitrary fragments. Under [CSP](https://developer.mozilla.org/en-US/docs/Web/HTTP/Guides/CSP), test actual delivered scripts, streams and HTML sinks. Keep untrusted data out of executable templates, scope accessible paths/actions, validate URLs and serialized input, redact secrets, and enforce authorization and CSRF defenses server-side. |
| TypeScript and templates | [Handwritten types](../../../src/index.d.ts), TS implementation with emitted declarations, schema-driven HTML check, typed JSX, compiler language service as in [Vue tooling](https://vuejs.org/guide/typescript/overview) | TS can check a command payload, but ordinary external HTML needs its own mapping. Test wrong key, read-only output in an input, unavailable handler, discriminated error, JSX event type, DOM-free build and [module resolution](https://www.typescriptlang.org/docs/handbook/modules/reference.html). Include dynamic templates and runtime error locations. |
| Devtools | Development warnings, inspectable region tree, read/write provenance as in [Vue debugging](https://vuejs.org/guide/extras/reactivity-in-depth.html#reactivity-debugging), [Redux DevTools](https://github.com/reduxjs/redux-devtools) style action history | Start with a reproducible stale output. Show last cause, owner, revision, consumer count and disposal, hiding field contents by default. Verify diagnostics do not subscribe, retain dead views, alter timing or transmit sensitive data. Reserve replay for deterministic transitions. |
| Extensions and interop | Typed read/subscribe adapter, commands and DOM events, lifecycle-aware bindings, model middleware, build transforms | [v2 plugins](../../../src/addons/withPlugins.js) have privileged access. Define registration scope, precedence, error propagation, cleanup, API versions and trust per hook. [React external stores](https://react.dev/reference/react/useSyncExternalStore) need cached immutable snapshots and consistent initial server data. A mutable Proxy returned unchanged misses that contract. Test a second copy and a worker using explicit exchange. |
| Packaging and support | Unified entry with tree shaking, [subpath exports](https://nodejs.org/api/packages.html#subpath-exports), peer adapters, bundled runtime, classic/CDN build, CLI and versioned compiler/runtime pair | Compare fresh installs, duplicated runtime identity, ESM and any requested CJS host, SSR import without browser globals, dependency updates, licenses, source maps, lockfile drift, cold downloads and upgrade skew. A modern-only target, transpilation, selective fallback or preserving old browsers are audience decisions. Syntax lowering alone cannot supply missing platform APIs. |

A deployment can combine several rows. For instance, a static checkout widget might use a compiler in its own build yet ship one browser module to a merchant who has no build step. A server-rendered application might use no client graph for its catalog and a reconciled editor for its cart. Count the work of the author, integrator and maintainer separately.
