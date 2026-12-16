# Questions

## Is it ready for production?

Version 2 is the stable line, and the core functions (`state`, `bindDom`, `effect`, `batch`) keep their signatures within it. The current release is <!-- lume:version -->2.5.0<!-- /lume:version -->, tested by <!-- lume:tests -->506<!-- /lume:tests --> tests with full coverage, and CI fails if a build goes over its size limit. 1.x is no longer maintained; see [Upgrading from 1.x](migration.md).

## Can I use it without a build step?

Yes. Import it from a CDN in a module script:

```html
<script type="module">
  import { state, bindDom, effect } from 'https://cdn.jsdelivr.net/npm/lume-js@2/dist/index.min.mjs';
</script>
```

If you also use `lume-js/addons` or `lume-js/handlers` from a CDN, read [Using more than one entry point](installation.md#using-more-than-one-entry-point) first.

## Does it have types?

Yes. Type declarations ship in the package; there is nothing extra to install.

## Can I add it to a page rendered on the server?

Yes, that's what it's built for. Bind one part of the page and leave the rest alone:

```js
const nav = state({ open: false });
bindDom(document.querySelector('#nav'), nav);
```

See [Server rendering and hydration](ssr-hydration.md).

## How is it different from Alpine.js?

Both add behaviour to HTML that is already on the page. Alpine puts JavaScript expressions in its own `x-` attributes and evaluates them. Lume.js attributes are standard `data-*` attributes that only name a value in a store; all logic stays in your JavaScript files. Lume.js is also smaller: <!-- lume:size-index -->2.90<!-- /lume:size-index --> KB gzipped with DOM binding, <!-- lume:size-state -->1.49<!-- /lume:size-state --> KB without.

## How is it different from Vue's reactivity?

`state`, `effect`, `watch` and `computed` work much like Vue's `reactive`, `watchEffect`, `watch` and `computed`. Lume.js has no components and no template compiler, and nested objects aren't made reactive for you.

## Can I keep a Map or Set in a store?

Not as a store: `state(new Map())` doesn't throw, but its methods do. As a value under a key, a `Map` or `Set` is stored, but changing it in place notifies nobody, the same as with arrays. Plain arrays and objects are easier: replace them to notify.

```js
const store = state({ tags: ['js', 'css'] });
store.tags = [...store.tags, 'html'];
```

## Why does my effect run more often than I expect?

An effect runs again when any key it read changes. If it reads `store.a` and `store.b`, it runs for both. To react to one key only, use `watch(store, 'a', fn)`, or give the effect an explicit list of keys: `effect(fn, [[store, 'a']])`.

An effect that reads two stores also runs once for each store written in the same tick. Wrap those writes in `batch()` to make it run once.

## How do I show and hide parts of the page?

Use `data-hidden`, which is built in, or `data-show` from the `show` handler:

```js
import { state, bindDom } from 'lume-js';
import { show } from 'lume-js/handlers';

const store = state({ loggedIn: false });
bindDom(document.body, store, { handlers: [show] });
```

```html
<div data-show="loggedIn">Welcome back.</div>
<div data-hidden="loggedIn">Please log in.</div>
```

To swap whole sections of markup you wrote yourself, set `innerHTML` in an effect. Never do that with data from users; Lume.js bindings use `textContent` to avoid exactly that.

```js
effect(() => {
  outlet.innerHTML = store.page === 'home' ? homeMarkup : aboutMarkup;
});
```

## Can an effect be async?

`effect()` tracks only the reads made before its function returns, so reads after an `await` aren't tracked. Start async work from `watch()` instead:

```js
watch(store, 'userId', async id => {
  const response = await fetch(`/api/users/${id}`);
  const user = await response.json();
  store.userName = user.name;
});
```

If requests can overlap, check that `store.userId` still equals `id` before writing the result.

## Can several parts of the page share a store?

Yes. Pass the same store to each `bindDom()`:

```js
const store = state({ count: 0, theme: 'light' });

bindDom(document.querySelector('header'), store);
bindDom(document.querySelector('main'), store);
```

A write updates every part that uses the key.

## Can I have several stores?

Yes, as many as you like:

```js
const user = state({ name: 'Ada', role: 'admin' });
const cart = state({ items: [], total: 0 });

bindDom(document.querySelector('#user'), user);
bindDom(document.querySelector('#cart'), cart);
```

To bind one region to a second store inside an area that's already bound, mark it with `data-bind-scope` (added after 2.4.0). See [nested roots](../api/core/bindDom.md#nested-roots-data-bind-scope).

## How do I clean up when I remove part of the page?

Call the functions that `bindDom()` and `effect()` returned:

```js
const unbind = bindDom(panel, store);
const stop = effect(() => { /* … */ });

unbind();
stop();
```

See [Cleanup](cleanup-and-dispose.md).

---

<!-- lume:nav -->
**← Previous: [Upgrading from 1.x](migration.md)**
<!-- /lume:nav -->
