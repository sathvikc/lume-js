# Lume.js documentation and developer experience audit

Audited a fresh checkout of upstream `main` at [`1a48632ee4a9b6989d59e7fe8c09c86e3b5771d8`](https://github.com/sathvikc/lume-js/commit/1a48632ee4a9b6989d59e7fe8c09c86e3b5771d8). The public npm release was [2.6.0](https://www.npmjs.com/package/lume-js/v/2.6.0). The complete quick start and both complete tutorials worked in current Chromium. The highest-impact changes are to clarify CDN module identity and to keep the plain-HTML learning path within the advertised runtime browser floor.

## Prioritized findings

### 1. High · Mixing CDN builds silently breaks computed values

[Installation, lines 25–51](docs/guides/installation.md?plain=1#L25) explains consistent version URLs and separately mentions readable files, but does not say that mixing readable and minified entries at the **same** version splits the core. [README, line 55](README.md?plain=1#L55) also stops at the version rule. In Chromium, a store from `index.mjs` and a computed from `addons.min.mjs` gave `1` before and after changing the dependency. The equivalent pair using `index.min.mjs` advanced to `2`. This follows the import introduced in [75a7cf6](https://github.com/sathvikc/lume-js/commit/75a7cf67855dcbda32833ecee89925630921a9a3).

**Suggested wording.** “Use either the minified files or the readable files together, with every URL from the same CDN directory and version. `addons.min.mjs` imports the `index.min.mjs` beside it. On a page that uses the minified DOM entry, import `state` from `index.min.mjs` too.”

### 2. High · Both copyable tutorials require newer browsers than the runtime

[Installation, lines 31–49 and 89–91](docs/guides/installation.md?plain=1#L31) gives an import map without a separate compatibility note. Both single-file tutorials depend on it in their scaffold and complete file. The advertised runtime floor is Chrome and Edge 80, Firefox 74 and Safari 13.1. Native import maps start at Chrome and Edge 89, Firefox 108 and Safari 16.4. The generated site and hosted examples also use import maps. This is a browser compatibility gap supported by the platform tables. [Import map browser support](https://caniuse.com/mdn-html_elements_script_type_importmap)

Use direct version-pinned CDN imports in the [todo tutorial, lines 30–63 and 250–257](docs/tutorials/build-todo-app.md?plain=1#L30) and [tic-tac-toe tutorial, lines 30–66 and 228–235](docs/tutorials/build-tic-tac-toe.md?plain=1#L30). Keep the import map as an optional convenience and label its browser requirements. Replace the blanket `file://` warning with “Serve the tutorial over HTTP for a predictable origin. A local server also lets the browser load relative module files and gives the todo app a stable origin for saved data.” A local HTTP server serves files as written and requires no compilation.

### 3. Medium · Give the first state and handler examples all their keys

The core-concepts walkthrough reuses a store that defines neither `theme` nor `todos`. With the published files, the immediate watcher set `data-theme` to the string `"undefined"`, and the computed logged a `TypeError` when it called `filter`. Introduce a fresh `state({ theme: 'light', todos: [{ done: false }] })` before those examples. In the primitives guide, show how to register `show` before using `data-show="ready"`. Give the README handler example its own small store with the keys the markup names. [Core concepts, lines 61–77](docs/guides/core-concepts.md?plain=1#L61), [Primitives, lines 36–45](docs/guides/choosing-reactive-primitives.md?plain=1#L36), [README, lines 80–107](README.md?plain=1#L80)

The quick start's step 5 and complete CDN file already explain setup. Put that file first or label the earlier bare imports “For npm ESM or a page with an import map.” Copying those imports alone into plain HTML produced a module-resolution error in Chromium. In Installation, add “Node resolves these npm entries in an ES module. In a browser, use direct CDN URLs, an import map, or a bundler to resolve these names.” [Quick start, lines 18–79](docs/guides/quick-start.md?plain=1#L18), [Installation, lines 64–78](docs/guides/installation.md?plain=1#L64)

### 4. Medium · Correct cleanup instructions for `on()`

The [Cleanup guide, lines 3–13](docs/guides/cleanup-and-dispose.md?plain=1#L3) implies `bindDom()` undoes every binding and listener. In Chromium an existing button still ran its callback after unbinding. The [`on()` reference, lines 24–37 and 59–66](docs/api/handlers/on.md?plain=1#L59) explains the exception, but its detach block clears `store.save`, while its example uses `add` and `submitOnEnter` and never saves `unbind`.

**Suggested wording.** “Unbinding stops store updates and removes the delegated input listener. If you keep elements with `on()` listeners, set their listener keys to `null` and let that update run before unbinding.” Capture `const unbind = bindDom(...)` in the example and clear both actual keys in `batch()`.

### 5. Medium · Give dotted paths and form controls precise rules

[Agent Guide, lines 59 and 90–98](AGENT_GUIDE.md?plain=1#L90) both teaches and rejects `data-bind="user.name"`. [How reactivity works, line 69](docs/guides/reactivity.md?plain=1#L69) says every step is subscribed, although plain objects and arrays can be traversed without being observed. The [`bindDom()` reference, lines 73–77](docs/api/core/bindDom.md?plain=1#L73) says any missing key warns. Chromium rendered a missing leaf on a store as empty and updated when it was assigned, with no warning. In the [two-way guide, line 64](docs/guides/two-way-binding.md?plain=1#L64), “at the moment you type” is too strong for synthetic input in the same synchronous turn as a parent replacement. That input still wrote into the old nested store.

**Suggested wording.** “A binding takes a store key or dotted path. It watches reactive steps and can pass through plain objects or arrays. The final key belongs to a store and may start unset. After a parent replacement flushes, later input writes to the new store.” Describe the supported controls in the [two-way table](docs/guides/two-way-binding.md?plain=1#L3) as single-value bindings. A file input bound to a nonempty store value threw `InvalidStateError`. Read `files` from its native change event instead.

### 6. Medium · Align the TypeScript reference with the npm package

The [`computed()` signature, lines 5–10](docs/api/addons/computed.md?plain=1#L5) promises `T` where the installed declarations give `T | undefined`. Its own error section explains the undefined value. Update the return and callback types, and show the display callback guarding an undefined result. The [`bindDom()` signature, lines 5–19](docs/api/core/bindDom.md?plain=1#L5) should use `BindDomOptions` or show `(Handler | Handler[])[]`, matching both the declarations and the text below the signature.

The filtered-list example is valid JavaScript. In strict TypeScript 5.9.3, the same `repeat(..., computedRows, 'value', { key: row => row.id, … })` pattern produced TS18046 for `row` in both NodeNext and Bundler resolution. A short TypeScript note beside the [filtered-list example](docs/guides/lists.md?plain=1#L129) can show `repeat<Todo>(…)`, which compiled with the published package. Also correct the deep import in the [published computed source header](src/addons/computed.js?plain=1#L7). Node rejected `lume-js/addons/computed` with `ERR_PACKAGE_PATH_NOT_EXPORTED`.

### 7. Medium · Describe what a reused list row actually does

[Lists, lines 3 and 37–45](docs/guides/lists.md?plain=1#L3) promises retained input state and points to `update` for listeners. In the browser, a templated input accepted typing without changing its item, then showed the replacement item's value in the same reused node. [Working with arrays, lines 63–80](docs/tutorials/working-with-arrays.md?plain=1#L63) describes the skip rule as general, while `render` runs for every item when the source delivers. [Tic-tac-toe, line 184](docs/tutorials/build-tic-tac-toe.md?plain=1#L184) still requires `bindDom()` first. Since 2.6.0, `repeat()` in template mode marks the container as its own scope, as the [API reference](docs/api/addons/repeat.md?plain=1#L107) already says. [Scope fix](https://github.com/sathvikc/lume-js/commit/e13129ab24a2144ceedb3853f8649da424f399e7)

**Suggested wording.** “The template fills fields from the item. To save edits, attach a listener once in `create` and replace the item in the array. Use `update` for classes and attributes. Template bindings and `update` run on creation and when the item reference or position changes. `render` runs for every item each time the array is delivered.” Qualify the order guidance for pre-2.6 examples.

### 8. Low · Make the install inventory match the exports

[Installation, lines 53–62 and 80–87](docs/guides/installation.md?plain=1#L53) says the classic script contains everything. Both the Installation and Introduction export tables leave out `bindLive`. The classic script exposed `Lume` with 27 exports and no `bindLive`. The npm and CDN addon entries both expose it. Add it to the table and say “The classic script exposes `window.Lume`. For `bindLive()`, use the addons module or npm.” The reference already documents the exception. [Introduction, lines 68–75](docs/README.md?plain=1#L68), [`bindLive()` reference](docs/api/addons/bindLive.md?plain=1#L76)

## Verification and boundaries

- Read the project instructions, architecture, vision and ratified decisions. Checked the history for docs cleanup, shared CDN core, nested paths, live binding and template scopes. The proposals use plain HTML, native events and the existing zero-runtime-dependency package.
- Built the site and library from the audited SHA and checked internal doc links and fragments in the built site. Ran the documented entry points in Chromium 156, including the full quick start, todo add/complete/filter/reload and tic-tac-toe win/rewind. Checked the built Todo, Lists from a template, Swapped-in HTML and Handlers example routes.
- Installed `lume-js@2.6.0` in a separate consumer. Verified all four public npm entries, state identity, computed timing, watch's previous value and its delivery when batched writes finish at the original value. Chromium loaded the direct CDN, import-map and classic examples using the exact jsDelivr URLs with responses fetched over HTTPS and replayed, because Chromium rejected the CDN certificate in this environment. File navigation was blocked by browser policy. Older browsers were checked against compatibility data.
- `npm run validate` passed with 570 tests, 100% coverage, lint, complexity, size, type checking and documentation checks. All 28 Playwright checks passed with system Chromium via a temporary config outside the checkout.

## Independent review

One independent Astra High reviewer tested the installed 2.6.0 files in Node and Chromium and compiled the TypeScript snippets under NodeNext and Bundler. The reviewer reproduced the mixed-CDN failure, event cleanup and one-way row behavior, found the missing core-concepts keys and missing-leaf warning error, and separated TypeScript friction from working JavaScript. The report incorporates those results and ranks the quick-start setup below the broken core-concepts example. The reviewer used local HTTP interception and did not independently verify live CDN delivery, file URLs or older browsers.
