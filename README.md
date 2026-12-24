<div align="center">
  <img src="lume-logo.png" alt="Lume.js" width="128"><br><br>
  <h3>Lume.js</h3>
  <p>Reactive state for plain HTML. A JavaScript object, <code>data-*</code> attributes, and nothing to compile.</p>
  <p>
    <a href="LICENSE"><img src="https://img.shields.io/badge/License-MIT-blue.svg" alt="License: MIT"></a>
    &nbsp;
<!-- lume:badge-version -->
    <a href="package.json"><img src="https://img.shields.io/badge/version-2.8.0-orange.svg" alt="v2.8.0"></a>
<!-- /lume:badge-version -->
    &nbsp;
<!-- lume:badge-tests -->
    <a href="tests/"><img src="https://img.shields.io/badge/tests-659%20passing-brightgreen.svg" alt="659 tests"></a>
<!-- /lume:badge-tests -->
    &nbsp;
<!-- lume:badge-size-state -->
    <a href="scripts/check-size.js"><img src="https://img.shields.io/badge/universal%20core-1.44KB-blue.svg" alt="universal core 1.44KB"></a>
<!-- /lume:badge-size-state -->
    &nbsp;
<!-- lume:badge-size-index -->
    <a href="scripts/check-size.js"><img src="https://img.shields.io/badge/core%20%2B%20DOM-2.98KB-blue.svg" alt="core + DOM 2.98KB"></a>
<!-- /lume:badge-size-index -->
  </p>
  <p><a href="https://sathvikc.github.io/lume-js/">Documentation and examples</a></p>
</div>

---

Lume.js keeps a JavaScript object and your HTML in sync. You wrap an object with `state()`, point elements at its keys with `data-*` attributes, and call `bindDom()`. When a key changes, the elements that use it update. The HTML stays valid, there is no template language, and the library has no runtime dependencies.

The DOM-free core, `lume-js/state`, is <!-- lume:size-state -->1.44<!-- /lume:size-state --> KB gzipped. With DOM binding, `lume-js` is <!-- lume:size-index -->2.98<!-- /lume:size-index --> KB. Everything else is opt-in.

## Example

```html
<h1>Hello, <span data-bind="name"></span></h1>
<input data-bind="name" placeholder="Your name">

<script type="module">
  import { state, bindDom } from 'https://cdn.jsdelivr.net/npm/lume-js/dist/index.min.mjs';

  const store = state({ name: 'Ada' });
  bindDom(document.body, store);
</script>
```

Typing in the input changes `store.name`, and the heading follows. On inputs, textareas and selects the binding works both ways; on other elements it sets `textContent`, never `innerHTML`.

## Install

```bash
npm install lume-js
```

Or load it from a CDN as above. For anything you ship, pin the version. `addons.min.mjs` and `handlers.min.mjs` work next to `index.min.mjs` and share its core, as long as every URL uses the same version. Don't mix them with the readable files (`index.mjs`, `addons.mjs`), which have their own copy of the core. [Installation](docs/guides/installation.md) has the details.

| Import | Contains |
|--------|----------|
| `lume-js/state` | `state`, `batch`, `untracked`, `withReadObserver`. No DOM code. |
| `lume-js` | Everything in `lume-js/state`, plus `bindDom` and `effect`. |
| `lume-js/addons` | `watch`, `computed`, `repeat`, `bindLive`, `persist`, `hydrateState`, `createCleanupGroup`, `withPlugins`, `createDebugPlugin`, `isReactive` and a few helpers. |
| `lume-js/handlers` | Extra attributes: `show`, `classToggle`, `className`, `stringAttr`, `boolAttr`, `ariaAttr`, `on`, and the `htmlAttrs` preset. |

The code is written for Chrome <!-- lume:browser-chrome -->80+<!-- /lume:browser-chrome -->, Firefox <!-- lume:browser-firefox -->74+<!-- /lume:browser-firefox -->, Safari <!-- lume:browser-safari -->13.1+<!-- /lume:browser-safari --> and Edge <!-- lume:browser-edge -->80+<!-- /lume:browser-edge -->. It ships untranspiled ES2020 and relies on `Proxy`, so Internet Explorer can't run it.

## A little more

These snippets use the npm import names. Without a bundler, import from the [CDN URLs](docs/guides/installation.md#from-a-cdn) instead.

An effect reruns when a key it read changes:

```js
import { state, effect } from 'lume-js';

const cart = state({ price: 12, quantity: 2, total: 0 });

effect(() => {
  cart.total = cart.price * cart.quantity;
});
```

A list renders from a `<template>`, keyed so rows are reused:

```html
<ul id="todos">
  <template><li data-bind="title"></li></template>
</ul>
```

```js
import { repeat } from 'lume-js/addons';

const app = state({ todos: [{ id: 1, title: 'Write the docs' }] });
repeat('#todos', app, 'todos', { key: todo => todo.id, template: true });
```

Handlers add attributes beyond the built-in `data-bind`, `data-hidden`, `data-disabled`, `data-checked`, `data-required`, `data-aria-expanded` and `data-aria-hidden`:

```js
import { show, classToggle, on } from 'lume-js/handlers';

const page = state({
  loggedIn: true,
  selected: true,
  save() { console.log('Saved'); },
});

bindDom(document.body, page, { handlers: [show, classToggle('active'), on('click')] });
```

```html
<p data-show="loggedIn">Welcome back.</p>
<li data-class-active="selected">Inbox</li>
<button data-onclick="save">Save</button>
```

## Documentation

The [documentation site](https://sathvikc.github.io/lume-js/) is built from the markdown in [docs/](docs/README.md), so you can read the same pages here on GitHub. Good places to start:

- [Introduction](docs/README.md)
- [Quick start](docs/guides/quick-start.md)
- [Core concepts](docs/guides/core-concepts.md)
- [Build a todo app](docs/tutorials/build-todo-app.md)
- [API: state()](docs/api/core/state.md), [bindDom()](docs/api/core/bindDom.md), [effect()](docs/api/core/effect.md), [batch()](docs/api/core/batch.md), [untracked()](docs/api/core/untracked.md)
- [Design decisions](docs/design/design-decisions.md)

## Using Lume.js with coding agents

The npm package includes [`AGENT_GUIDE.md`](AGENT_GUIDE.md), a short set of rules and patterns for writing Lume.js code, plus [`llms.txt`](llms.txt) and [`llms-full.txt`](llms-full.txt), which index and bundle these docs. They are regenerated from the docs and checked in CI, so they match the installed version. To use them, add a line like this to your agent's instructions:

```markdown
Before writing code that uses lume-js, read node_modules/lume-js/AGENT_GUIDE.md.
```

## Contributing

See [CONTRIBUTING.md](CONTRIBUTING.md).

## License

MIT © [Sathvik C](https://github.com/sathvikc)
