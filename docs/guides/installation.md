# Installation

Lume.js is a set of ES modules with TypeScript declarations included. You can load it from a CDN with no tooling at all, or install it from npm for a bundler.

## From a CDN

Import it in a module script:

```html
<script type="module">
  import { state, bindDom, effect } from 'https://cdn.jsdelivr.net/npm/lume-js/dist/index.min.mjs';
</script>
```

A URL without a version gets the latest release. For anything you ship, pin the exact version so a new release can't change your page:

<!-- lume:pin-url -->
```js
import { state, bindDom } from 'https://cdn.jsdelivr.net/npm/lume-js@2.5.0/dist/index.min.mjs';
```
<!-- /lume:pin-url -->

jsDelivr also accepts a major version, as in `lume-js@2`, which follows new 2.x releases without crossing into 3.0. The examples below use that form; swap in an exact version when you ship.

### Using more than one entry point

Each `*.min.mjs` file is self-contained: it carries its own copy of the core. That is fine while you load only one of them. Once you import from two (say `lume-js` and `lume-js/addons`), the copies don't share state tracking, and `computed()` from the addons file won't see reads of a store created by the core file.

For more than one entry point, use the unminified `*.mjs` files instead. They import a shared core, so everything stays connected. An import map keeps the URLs out of your code:

```html
<script type="importmap">
{
  "imports": {
    "lume-js":          "https://cdn.jsdelivr.net/npm/lume-js@2/dist/index.mjs",
    "lume-js/addons":   "https://cdn.jsdelivr.net/npm/lume-js@2/dist/addons.mjs",
    "lume-js/handlers": "https://cdn.jsdelivr.net/npm/lume-js@2/dist/handlers.mjs"
  }
}
</script>
<script type="module">
  import { state, bindDom } from 'lume-js';
  import { computed } from 'lume-js/addons';
  import { show } from 'lume-js/handlers';
</script>
```

### One classic script

`dist/lume.global.js` contains everything in one minified file and puts it on `window.Lume`. Use it where module scripts aren't an option:

```html
<script src="https://cdn.jsdelivr.net/npm/lume-js@2/dist/lume.global.js"></script>
<script>
  const { state, bindDom } = Lume;
</script>
```

## From npm

```bash
npm install lume-js
```

Then import by entry point. Any bundler that understands package `exports` (Vite, Rollup, esbuild, webpack 5) resolves them:

```js
import { state, bindDom, effect } from 'lume-js';
import { watch, computed } from 'lume-js/addons';
import { show, classToggle } from 'lume-js/handlers';
```

The package is marked side-effect free, so a bundler drops whatever you don't import.

## Entry points

| Import | Exports |
|--------|---------|
| `lume-js` | `state`, `bindDom`, `effect`, `batch`, `withReadObserver` |
| `lume-js/state` | `state`, `batch`, `withReadObserver`. No DOM code; see [Using the core outside the browser](universal-core.md). |
| `lume-js/addons` | `watch`, `computed`, `repeat`, `persist`, `hydrateState`, `createCleanupGroup`, `withPlugins`, `createDebugPlugin`, `debug`, `isReactive`, `defaultFocusPreservation`, `defaultScrollPreservation` |
| `lume-js/handlers` | `show`, `className`, `classToggle`, `stringAttr`, `boolAttr`, `ariaAttr`, `on`, `htmlAttrs`, `formHandlers`, `a11yHandlers` |

## Browser support

Chrome <!-- lume:browser-chrome -->80+<!-- /lume:browser-chrome -->, Firefox <!-- lume:browser-firefox -->74+<!-- /lume:browser-firefox -->, Safari <!-- lume:browser-safari -->13.1+<!-- /lume:browser-safari --> and Edge <!-- lume:browser-edge -->80+<!-- /lume:browser-edge -->. The files use ES2020 syntax such as optional chaining and are not transpiled. Internet Explorer can't run Lume.js at all: it relies on `Proxy`, which can't be polyfilled.

## TypeScript

The declarations ship in the package. A store's type comes from the object you pass in:

```ts
import { state } from 'lume-js';

const store = state({ count: 0, name: 'Ada' });
store.count = 'two'; // error: Type 'string' is not assignable to type 'number'
store.unknown;       // error: Property 'unknown' does not exist
```

---

<!-- lume:nav -->
**← Previous: [Introduction](../README.md)** | **Next: [Quick start](quick-start.md) →**
<!-- /lume:nav -->
