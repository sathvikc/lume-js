# Lume.js documentation

Lume.js connects a JavaScript object to your HTML. You wrap an object with `state()`, mark elements with `data-*` attributes that name its keys, and call `bindDom()`. When a key changes, the elements that use it update. The HTML stays valid, there is no template language, and nothing needs compiling.

> Version <!-- lume:version -->2.4.0<!-- /lume:version -->. The DOM-free core (`lume-js/state`) is <!-- lume:size-state -->1.49<!-- /lume:size-state --> KB gzipped; with DOM binding (`lume-js`) it is <!-- lume:size-index -->2.90<!-- /lume:size-index --> KB. <!-- lume:tests -->506<!-- /lume:tests --> tests, no runtime dependencies.

## When it fits

Lume.js suits pages that are mostly HTML and need some live state: a form that recalculates, a filterable list, a settings panel, a dashboard, a server-rendered page with a few interactive parts. It runs from a `<script type="module">` tag, so it also works where you can't add a build step.

It is a poor fit when you want components with their own templates, routing and a large ecosystem built in. Lume.js has none of those; it binds state to markup you already have.

## A first page

Save this as an HTML file and open it in a browser:

```html
<!DOCTYPE html>
<html lang="en">
<body>
  <h1>Hello, <span data-bind="name"></span></h1>
  <input data-bind="name" placeholder="Your name">

  <script type="module">
    import { state, bindDom } from 'https://cdn.jsdelivr.net/npm/lume-js/dist/index.min.mjs';

    const store = state({ name: 'Ada' });
    bindDom(document.body, store);
  </script>
</body>
</html>
```

Typing in the input changes `store.name`, and the heading follows. [Installation](guides/installation.md) covers npm, version pinning and import maps.

## Three functions

Most pages use three functions from `lume-js`.

`state(object)` makes a plain object reactive. It returns a proxy over the same object, not a copy. Reading and writing its keys works as usual; writes notify whatever depends on the key.

```js
const store = state({ count: 0 });
store.count = 1;
```

`bindDom(root, store)` finds elements under `root` that carry `data-bind` (and the other attributes covered in [Handlers](guides/handlers.md)) and keeps them in step with the store. On `input`, `textarea` and `select` the binding works both ways; on other elements it sets `textContent`.

```html
<span data-bind="count"></span>
<input data-bind="name">
<input type="checkbox" data-bind="subscribed">
<select data-bind="theme">…</select>
```

`effect(fn)` runs `fn` now, records which store keys it read, and runs it again when any of them changes.

```js
import { effect } from 'lume-js';

effect(() => {
  document.title = `${store.count} items`;
});
```

Optional extras live in two more entry points. `lume-js/addons` has `watch()` for one key, `computed()` for a cached derived value, `repeat()` for lists, `persist()` for localStorage, and a few more. `lume-js/handlers` adds attributes such as `data-show` and `data-class-*`.

## Entry points

| Import | Exports |
|--------|---------|
| `lume-js` | `state`, `bindDom`, `effect`, `batch`, `withReadObserver` |
| `lume-js/state` | `state`, `batch`, `withReadObserver`. No DOM code, so it runs in Node, Deno, Bun and workers. |
| `lume-js/addons` | `watch`, `computed`, `repeat`, `persist`, `hydrateState`, `createCleanupGroup`, `withPlugins`, `createDebugPlugin`, `debug`, `isReactive`, `defaultFocusPreservation`, `defaultScrollPreservation` |
| `lume-js/handlers` | `show`, `className`, `classToggle`, `stringAttr`, `boolAttr`, `ariaAttr`, `on`, `htmlAttrs`, `formHandlers`, `a11yHandlers` |

## Contents

<!-- lume:doc-index -->
<!-- /lume:doc-index -->
- [Changelog](../CHANGELOG.md)

For coding agents: the [agent guide](../AGENT_GUIDE.md) lists the rules and mistakes to avoid, and [llms.txt](../llms.txt) and [llms-full.txt](../llms-full.txt) bundle these docs as plain text.

---

<!-- lume:nav -->
<!-- /lume:nav -->
