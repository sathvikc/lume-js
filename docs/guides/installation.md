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
import { state, bindDom } from 'https://cdn.jsdelivr.net/npm/lume-js@2.8.0/dist/index.min.mjs';
```
<!-- /lume:pin-url -->

jsDelivr also accepts a major version, as in `lume-js@2`, which follows new 2.x releases without crossing into 3.0. The examples below use that form; swap in an exact version when you ship.

### Using more than one entry point

`addons.min.mjs` loads the core from the `index.min.mjs` next to it, so the two share one copy: `computed()` from the addons file sees every store you make with `state()` from the core file. `handlers.min.mjs` holds no state, so it works next to either.

If the page ends up with two copies of the core, nothing throws or warns. `computed()` and `effect()` from one copy just don't see changes to a store from the other, and stay at their first value. Two rules prevent that:

- **Use the same version in every URL.** `lume-js@2` and `lume-js@2.6.0` are different addresses to the browser, so it loads both.
- **Use only minified files or only readable ones.** The readable files (`index.mjs`, `addons.mjs`, `state.mjs`) share their own copy of the core, separate from the one in `index.min.mjs`. With `state` from `index.mjs` and `computed` from `addons.min.mjs`, the computed never updates.

`state.min.mjs` is the DOM-free core on its own. Don't load it next to the other files: `index.min.mjs` already exports everything it does, and a store made with one copy isn't tracked by the other.

An import map keeps the URLs out of your code. It needs a newer browser than Lume.js itself does: Chrome or Edge 89, Firefox 108 or Safari 16.4. To support older ones, write the full URLs in your imports instead. Point `lume-js/state` at `index.min.mjs` too, so every import gets the same core:

```html
<script type="importmap">
{
  "imports": {
    "lume-js":          "https://cdn.jsdelivr.net/npm/lume-js@2/dist/index.min.mjs",
    "lume-js/state":    "https://cdn.jsdelivr.net/npm/lume-js@2/dist/index.min.mjs",
    "lume-js/addons":   "https://cdn.jsdelivr.net/npm/lume-js@2/dist/addons.min.mjs",
    "lume-js/handlers": "https://cdn.jsdelivr.net/npm/lume-js@2/dist/handlers.min.mjs"
  }
}
</script>
<script type="module">
  import { state, bindDom } from 'lume-js';
  import { computed } from 'lume-js/addons';
  import { show } from 'lume-js/handlers';
</script>
```

To debug readable code, change every URL to the file without `.min`: `index.mjs`, `addons.mjs`, `handlers.mjs`. These share one core too, `state.mjs` included.

### One classic script

`dist/lume.global.js` puts the core, the handlers and every addon, `bindLive()` included since 2.7.0, on `window.Lume`, in one minified file. Use it where module scripts aren't an option:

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

Then import by entry point. Node resolves these names, and so does any bundler that understands package `exports` (Vite, Rollup, esbuild, webpack 5). A browser on its own doesn't: without a bundler, use the [CDN URLs](#from-a-cdn) or an import map.

```js
import { state, bindDom, effect } from 'lume-js';
import { watch, computed } from 'lume-js/addons';
import { show, classToggle } from 'lume-js/handlers';
```

The package is marked side-effect free, so a bundler drops whatever you don't import.

## Entry points

| Import | Exports |
|--------|---------|
| `lume-js` | `state`, `bindDom`, `effect`, `batch`, `untracked`, `withReadObserver` |
| `lume-js/state` | `state`, `batch`, `untracked`, `withReadObserver`. No DOM code; see [Using the core outside the browser](universal-core.md). |
| `lume-js/addons` | `watch`, `computed`, `repeat`, `bindLive`, `persist`, `hydrateState`, `createCleanupGroup`, `withPlugins`, `createDebugPlugin`, `debug`, `isReactive`, `defaultFocusPreservation`, `defaultScrollPreservation` |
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
