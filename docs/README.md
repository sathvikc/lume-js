# Lume.js documentation

Lume.js connects a JavaScript object to your HTML. You wrap an object with `state()`, mark elements with `data-*` attributes that name its keys, and call `bindDom()`. When a key changes, the elements that use it update. The HTML stays valid, there is no template language, and nothing needs compiling.

> Version <!-- lume:version -->2.8.0<!-- /lume:version -->. The DOM-free core (`lume-js/state`) is <!-- lume:size-state -->1.44<!-- /lume:size-state --> KB gzipped; with DOM binding (`lume-js`) it is <!-- lume:size-index -->2.98<!-- /lume:size-index --> KB. <!-- lume:tests -->659<!-- /lume:tests --> tests, no runtime dependencies.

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
| `lume-js` | `state`, `bindDom`, `effect`, `batch`, `untracked`, `withReadObserver` |
| `lume-js/state` | `state`, `batch`, `untracked`, `withReadObserver`. No DOM code, so it also runs outside the browser, in Node or a worker for example. |
| `lume-js/addons` | `watch`, `computed`, `repeat`, `bindLive`, `persist`, `hydrateState`, `createCleanupGroup`, `withPlugins`, `createDebugPlugin`, `debug`, `isReactive`, `defaultFocusPreservation`, `defaultScrollPreservation` |
| `lume-js/handlers` | `show`, `className`, `classToggle`, `stringAttr`, `boolAttr`, `ariaAttr`, `on`, `htmlAttrs`, `formHandlers`, `a11yHandlers` |

## Contents

<!-- lume:doc-index -->
### Getting started
- [Installation](guides/installation.md)
- [Quick start](guides/quick-start.md)
- [Core concepts](guides/core-concepts.md)

### Guides
- [How reactivity works](guides/reactivity.md)
- [Using the core outside the browser](guides/universal-core.md)
- [Choosing effect, computed or watch](guides/choosing-reactive-primitives.md)
- [Handlers](guides/handlers.md)
- [Two-way binding](guides/two-way-binding.md)
- [Lists](guides/lists.md)
- [Security](guides/security.md)
- [Forms](guides/forms.md)
- [Routing](guides/routing.md)
- [Animations](guides/animations.md)
- [Testing](guides/testing.md)
- [Performance](guides/performance.md)
- [Cleanup](guides/cleanup-and-dispose.md)
- [Server rendering and hydration](guides/ssr-hydration.md)

### Core API
- [state()](api/core/state.md)
- [bindDom()](api/core/bindDom.md)
- [effect()](api/core/effect.md)
- [batch()](api/core/batch.md)
- [untracked()](api/core/untracked.md)

### Addons API
- [watch()](api/addons/watch.md)
- [computed()](api/addons/computed.md)
- [repeat()](api/addons/repeat.md)
- [bindLive()](api/addons/bindLive.md)
- [persist()](api/addons/persist.md)
- [createCleanupGroup()](api/addons/createCleanupGroup.md)
- [hydrateState()](api/addons/hydrateState.md)
- [createDebugPlugin() and debug](api/addons/debug.md)
- [withPlugins()](api/addons/withPlugins.md)
- [isReactive()](api/addons/isReactive.md)

### Handlers API
- [Handler objects](api/core/handlers.md)
- [show](api/handlers/show.md)
- [className](api/handlers/className.md)
- [boolAttr()](api/handlers/boolAttr.md)
- [ariaAttr()](api/handlers/ariaAttr.md)
- [classToggle()](api/handlers/classToggle.md)
- [stringAttr()](api/handlers/stringAttr.md)
- [on()](api/handlers/on.md)
- [htmlAttrs()](api/handlers/htmlAttrs.md)

### Tutorials
- [Build a todo app](tutorials/build-todo-app.md)
- [Build tic-tac-toe](tutorials/build-tic-tac-toe.md)
- [Working with arrays](tutorials/working-with-arrays.md)

### Design
- [Design decisions](design/design-decisions.md)

### Reference
- [Upgrading from 1.x](guides/migration.md)
- [FAQ](guides/faq.md)
<!-- /lume:doc-index -->
- [Changelog](../CHANGELOG.md)

For coding agents: the [agent guide](../AGENT_GUIDE.md) lists the rules and mistakes to avoid, and [llms.txt](../llms.txt) and [llms-full.txt](../llms-full.txt) bundle these docs as plain text.

---

<!-- lume:nav -->
**Next: [Installation](guides/installation.md) →**
<!-- /lume:nav -->
