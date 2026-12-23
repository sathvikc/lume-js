# What would change the v3 decision?

[Product options A–G](DISCOVERY.md#product-options) · [Mechanisms](OPTIONS.md) · [Evidence and package versions](FIELD-NOTES.md)

These are proposed studies for a later, separately authorized effort. The browser reproduction in [field notes](FIELD-NOTES.md#browser-check) and the [prior proofs](proof/README.md) are existing evidence. The comparisons below have no results yet.

## A shared scenario

Use synthetic data for a merchant who edits an order from a list. The server has order 42 at revision 7, quantity 1, unit price 10. The operator changes the quantity to 2 and applies a discount of 3. A second operator may change the order meanwhile. Native forms, API calls, server patches and client renders should all represent these same facts. Keep a smaller variant without remote writes for teams that only need a display widget.

Build an independent fixture for each trial so the choice of router never predetermines the state engine. First demonstrate each competitor's normal way of solving the job. Then add a shared test harness around user intent, server replies and visible results. Preserve differences in interaction policy in the report. A full navigation, a staged commit and an optimistic edit can each be correct for different promises.

## Editor

**Question.** Is responsibility for a draft across startup, async validation and fragment replacement valuable enough for B or E? Could A or an existing library provide it?

**Controls.** A native POST form with server validation, v2 with explicit adoption and cleanup, Stimulus plus htmx request coordination, Alpine local state and Datastar patches. Compare a local form session over plain fields with a server-authoritative revision protocol. Use each transport's own response shape and count the server work. Reuse [form-heavy](../../../examples/form-heavy/main.js), [live-swap](../../../examples/live-swap/main.js) and the [new browser case](FIELD-NOTES.md#repeat-independently) for failure shapes. The existing examples simulate responses.

| Scripted event | Record for the product decision |
| --- | --- |
| Serve HTML with real named controls. Hold client startup. Type 2, then start the client. | Value, selection, input identity, draft and price before and after startup. Document when the server may override a local value. Repeat without JS and with missing, invalid or old seed data. |
| Request quote A, then B after the discount. Deliver B before A, then repeat with the same field value but another order or account. | Does 17 stay associated with the correct revision? Can an old reply clear a newer busy indicator? Log transport abort separately from suppression of a stale result. |
| Return a field error, then replace the panel while validation is pending. Retain a reference to the old button and activate it. | Which fields, messages and focus survive? Can the old callback still save? Test replacement before observer delivery, after delivery and after explicit stop. |
| Submit while another editor commits revision 8. Lose the first acknowledgment and retry. | Does the UI distinguish invalid input, conflict and uncertain outcome? Can the authoritative backend identify a duplicate operation and preserve both the draft and server version for comparison? |
| Repeat with composition, incomplete number input, radio group, checkboxes with repeated names, files, reset and Enter on multiple submit buttons. | Compare actual submitted form data, keyboard behavior and announcements. Avoid logging real user data. Include real assistive technology and autofill in a separate human evaluation. |

This hypothetical message makes the concurrency assumptions visible. The wire format remains open.

```json
{
  "region": "order-editor",
  "order": 42,
  "baseRevision": 7,
  "operation": "edit-a",
  "changes": { "quantity": 2, "discountCode": "DEMO" }
}
```

Compare a plain form with hidden version and operation fields. Treat every client field as untrusted. The server authenticates, authorizes, calculates the discount and returns fresh public data or a conflict. A local session could track the last accepted fields, dirty fields and pending request identity. Compare server-wins, local-dirty-wins and explicit conflict resolution when a dirty field also changed upstream. For a read-only output, use the server value. A file selection cannot be restored by serializing a path. Test preserving its node or clearly requesting reselection.

**Interpretation.** If matching IDs plus a short adoption rule removes startup pain, that supports A. Repeated bookkeeping across several transports favors B. If the remaining failures depend on ordering server revisions across endpoints, compare E to a documented backend convention before introducing a protocol. A browser-only demo cannot establish write integrity.

## Model

**Question.** Is the pain about calculation, transaction semantics or reuse across hosts?

- Reuse [v2 controls](proof/graph/controls.mjs), [packed observations](proof/graph/baseline.json) and [candidate limitations](proof/graph/README.md). Compare a pure function, a memoized immutable selector, standalone Signals Core, Vue reactivity, a staged model and a domain adapter. Add an actor only for a workflow that has meaningful transitions. A model with no live consumers is an important control.
- Start with one summary view. Then add a separate submit command, a second badge, a background export and a React host. Change the tax rule once. Compare how each consumer acquires a consistent revision. Record routing and synchronization code as well as recomputation. Run the non-UI cases without DOM globals.
- Log reads immediately after each edit, before commit, at commit, after deferred delivery and at paint. Try a dynamic dependency that becomes unused, a failed computation followed by equal-value recovery, nested edits, rejected updates, reentrant writes and an orphaned consumer with a long-lived source. Separate stale reads after settlement from intentional staging.
- Bridge through an immutable snapshot with stable identity until a change, plus an unsubscribe handle. Verify late subscribers, distinct installed runtime copies, server/client initial values, and a worker receiving cloned messages. A worker message arrives asynchronously. Do not claim synchronous shared memory or automatic dependency tracking across processes.

**Interpretation.** If a local selector wins until a second consumer appears, focus on the cost of sharing. If every host replaces the adapter with native primitives, C has weak differentiation. If most complexity lies in pending writes and conflicts, the useful abstraction may be a command model, independent of observation technology. Only isolate graph implementations after seeing graph work matter.

## Shell

**Question.** Does the team need a renderer, an embeddable component or just predictable ownership?

Take the [Todo list](../../../examples/todo/main.js) and its empty-filter case, then add an editable row and a collapsible details drawer. Compare v2 with the notice outside the list, native controller, Lit custom element, Preact reconciliation with and without direct signal bindings, and a compiled Svelte or Solid view. Include the implementation behind every tag. Use stable order IDs across a server response that returns all-new object references.

1. Sort while editing, filter to empty and restore. Record identity, focus, caret, scroll, selected ID, announcement and handling of a discarded draft. [Solid's list guide](https://docs.solidjs.com/guides/lists/) illustrates the cost of rebuilding scopes for visually identical rows.
2. Collapse the drawer across frames while focus is inside. Repeat while the user moves focus elsewhere mid-transition. Compare semantic focus recovery and whether a later user action wins.
3. Move the editor between containers, remove it, then reconnect. Mount two independent instances in a plain page and a framework host. Exercise host theme changes, event propagation, slots, property assignment before upgrade and reset. Compare light DOM, shadow DOM and an explicitly reserved host subtree.
4. Inject a setup failure after acquiring a listener, then a render failure in one row. Count live listeners, observers, resource handles and failed cleanups per owner. Verify unrelated edits survive. Repeated growth after stop warrants heap investigation. An edge count alone cannot establish a leak.

**Interpretation.** If component boundaries remove transition and lifetime code within one host, consider a renderer or an adapter. If the main savings appear only in the second host, D may be the actual product. If semantics depend on a single writer and one disconnect callback, an independent lifetime helper may suffice.


## Routes

**Question.** Would an integrated platform remove work that survives a well-configured starter?

Build list → editor → confirmation with direct URLs and back navigation. Compare ordinary server routes, htmx or Datastar, an Astro page with an interactive island, a React Router application with loaders and actions, and a greenfield route convention with a renderer chosen for the trial. Add a Qwik variant if the hypothesis is that replaying initialization dominates. Treat a tested starter built from existing packages as a serious product alternative to G.

The integrated trial could let the developer express a route in one module.

```js
export const load = ({ params, signal }) => readOrder(params.id, { signal })
export const save = ({ request }) => submitOrder(request)
export const pending = OrderSummary
export const view = OrderEditor
export const failure = RetryPanel
```

That short file hides significant work. Include request validation, code splitting, loader cancellation, stale data, error propagation, route types, asset mapping, browser history, deployment configuration and the maintenance of the helpers. Try implementing the same convention as a wrapper around an existing router. Compare one route with multiple routes sharing data.

- **Cold entry.** Separate static public listing from personalized editor. Compare fresh client rendering, server HTML plus enhancement, hydration and delayed activation. Disable scripts, delay scripts, interact before startup, use mismatched asset revisions and alternate requests from two synthetic accounts. For SSG record rebuild/invalidation work. For SSR record per-request work. For resumability include serialized payload and the first action's module fetch.
- **Warm navigation.** Open one order from many plausible destinations. Compare waiting for the component, loading data in parallel, prefetch on intent and rendering known fields while refreshing. Measure useful visible data, time until an edit succeeds, wasted requests, server CPU, authorization changes and misleading stale content. Distinguish server time from network and main-thread work.
- **Degraded execution.** Back out during loading, fail a streamed child, receive a late patch after navigation and submit under a stale revision. Test retry scope, title, history, scroll and focus. Run strict CSP against deployed-equivalent output. Repeat a server template in both a non-JS backend and the pinned [Lume-SSR combination](FIELD-NOTES.md#a-real-handoff-between-the-two-projects) to expose coupling.

**Interpretation.** If parallel loaders account for most of the observed benefit, an integration or starter could deliver it. Repeated coordination across asset loading, data, error recovery and navigation is a stronger case for G. If most routes stay static and interactivity is sparse, test a focused islands integration. Server ownership may win on editing simplicity and lose on disconnected work. Keep both outcomes visible.

## Onboarding

**Question.** Can a developer understand a failure and change a working example without learning the whole stack?

Compare current guides, verified copyable examples, one integrated import, a template checker, typed components and a full CLI starter. Start from a blank directory and from an existing server app. Ask a backend developer, a framework developer and an embed maintainer to use their normal tools. Seek consent before collecting observations. No participants have been recruited.

- Add a handler, then a second calculated output. Cause a typo in a template, an invalid write to a read-only projection, an absent export and a duplicate runtime. Ask the participant to locate the cause without hints. Record time to first visible change, wrong turns, messages, workarounds, successful independent modification and explanation in their own words.
- Compare plain JS autocomplete, strict TS, handwritten and generated declarations and runtime diagnostics. For a checker include dynamic keys, translated templates and server partials. For a compiler verify a source-mapped error after reload and a stale generated file. Count false positives, missed errors and additional configuration.
- Ask the developer to explain why an old reply was ignored. Try a trace with region, operation, revision and disposal cause alongside ordinary breakpoints. Inspect output for secret disclosure. Keep debug behavior off in a comparison run to detect changed ordering.
- Install from packed artifacts outside the monorepo. Resolve package exports with the claimed toolchains, try direct browser loading where offered, deliberately duplicate an adapter dependency and upgrade only the server. Record unsupported setups explicitly. Compare install and upgrade work across both package identity continuity and a hypothetical new scope without publishing anything.

**Interpretation.** If a starter fixes first use and ordinary diagnostics handle later edits, F may be unnecessary. If repeat defects come from crossed template boundaries, compare a checker to full compilation. If the chief pain is debugging asynchronous ownership, improve observability before inferring a syntax problem.

## Sequence and evidence to leave behind

1. **Choose the audience to learn from.** Obtain a redacted example and describe the next change, current alternative and who can change the server, build and deployment. Ask what would make the team decline a migration. If access is unavailable, mark synthetic conclusions accordingly.
2. **Define comparable work.** Establish a reference fixture and expected user-visible consequences with the target team. Reuse the prior proofs as controls, including their limitations. Pin source SHAs, exact registry versions, tarball integrity, browser, OS, hardware, network, cache and data seed. Document supported differences in policy before timing.
3. **Separate product scope from mechanism.** Try the narrowest existing solution and a credible broad alternative for that audience. Hold markup constant for a data comparison, hold data policy constant for a renderer comparison, then evaluate each integrated stack idiomatically. Editor, model and shell can be explored independently. Routes needs a backend fixture and asset plan. Onboarding needs enough real documentation to avoid favoring the familiar stack.
4. **Collect evidence by task.** Save a lockfile, reproduction, event trace, screenshots or accessibility observations where relevant, paired raw runs and failed cases. Alternate order, characterize noise with repeated identical runs, split cold from warm and show distributions and outliers. Count requests, complete transfer including HTML, CSS, JS and data, execution and interaction timing, server work, retained memory trends, diagnostics, authored code and places a change must be coordinated. Report variability and unsupported browsers. No amount of compressed bytes or single benchmark result establishes product fit.
5. **Challenge the preferred result.** Have another implementer improve the strongest alternative and introduce an unannounced requirement such as a second currency or second host. Include maintenance of documentation, peer upgrades, compatibility shims, all adapters and the release matrix. Record where a competing product is better. Remove a proposed feature and observe whether the result changes.
6. **Return a decision record.** For each candidate include audience, job, demonstrated gain, costs transferred elsewhere, contrary observations, unresolved risks, next reversible step and conditions that would change the choice. Compare a v2 improvement, opt-in package, migration path and fresh project explicitly. Leave product selection, any decision-log amendments, implementation and release authorization to the owner.

### Where to look if a direction is selected later

| Investigation | Existing starting points | Decision needed before coupling production modules |
| --- | --- | --- |
| State and adapter semantics | [state](../../../src/core/state.js), [effect](../../../src/core/effect.js), [computed](../../../src/addons/computed.js), [plugins](../../../src/addons/withPlugins.js), [types](../../../src/state.d.ts) | Visible revision, failure model, lifecycle, compatible behaviors and whether an upstream engine owns tracking |
| Form, view or fragment ownership | [binder](../../../src/core/bindDom.js), [live binding](../../../src/addons/bindLive.js), [events](../../../src/handlers/on.js), [rows](../../../src/addons/repeat.js), [Todo test](../../../e2e/todo.spec.js) | Host versus library ownership, scope boundaries, user edits, focus, async results and release of resources |
| Server, tooling or new platform | [seed reader](../../../src/addons/hydrateState.js), [package](../../../package.json), [CDN build](../../../scripts/build-cdn.js), [browser configuration](../../../playwright.config.js) | Interchange versus shared compiler, deployment responsibilities, trust boundary, dependency policy and who supports each integration |

Keep future exploratory implementations isolated from shipped code and compare against pinned baselines. Preserving the research branch gives a later agent a way to audit what was known when the choice was made.
