# bindLive()

Binds a part of the page to a store and keeps it bound while its HTML changes. Use it when another tool swaps HTML in and out: htmx, Turbo, `fetch()` plus `innerHTML`, or an Astro server island.

> Added in 2.6.0. Earlier versions only have `bindDom()`, which binds elements once.

```ts
function bindLive(
  root: HTMLElement,
  store: ReactiveState<any>,
  options?: BindDomOptions
): () => void
```

```js
import { bindLive } from 'lume-js/addons';
```

## Parameters

The same as [`bindDom()`](../core/bindDom.md):

- `root`: the element whose contents are bound and watched. `root` itself is not bound.
- `store`: a store from `state()`.
- `options.handlers`: extra handlers, as in `bindDom()`.
- `options.immediate`: bind now even if the page is still loading. By default `bindLive()` waits for `DOMContentLoaded`, like `bindDom()`.

## Returns

A function that stops watching and removes every binding. Since 2.8.0 it also detaches the listeners that the [`on()`](../handlers/on.md) handler attached, which `bindDom()` leaves in place.

## What it does

`bindLive()` binds what is under `root` now, the way `bindDom()` does, then keeps watching:

- **An element added later** is bound to the store's current values: a `<span data-bind="cartCount">` that arrives in new HTML shows the count straight away, and updates from then on. Two-way inputs work too.
- **A removed element** has its bindings removed, so swapped-out HTML keeps no subscriptions and can be garbage collected.
- **A moved element** stays bound. Moving a node inside `root` doesn't rebind it.
- **A changed binding attribute** rebinds that element. Morph swaps (Idiomorph, htmx 4 morphing, Turbo morphing) keep elements and change their attributes, so `data-bind="a"` becoming `data-bind="b"` follows the new key. Since 2.8.0 this includes [`on()`](../handlers/on.md) listeners: when `data-onclick` is removed or changed, the old listener is detached.

Bindings are added and removed in a microtask after the DOM changes, before the browser paints. Code that runs synchronously right after an insertion, such as an `htmx:afterSwap` listener, sees the new elements before they are bound.

## Example

```html
<header>
  Cart: <span data-bind="cartCount"></span>
</header>
<main id="content"></main>
```

```js
import { state } from 'lume-js';
import { bindLive } from 'lume-js/addons';

const store = state({ cartCount: 0 });
bindLive(document.body, store);

// Later, any code replaces part of the page:
document.querySelector('#content').innerHTML = `
  <p>You have <b data-bind="cartCount"></b> items.</p>
`;
// The new <b> shows the current count and updates with it.
```

With htmx nothing else is needed: call `bindLive()` once on the element that htmx swaps into (or on `document.body`), and every swap is bound and cleaned up.

The store lives outside the DOM, so it survives swaps. If htmx replaces the whole header, the new header's `<span data-bind="cartCount">` shows the same count the old one did.

## Islands and lists

`data-bind-scope` works the same as with `bindDom()`: an element added inside a scope below `root` is left for that scope's own binding, and the scope element's own attributes still bind.

Lists rendered by [`repeat()`](repeat.md) with `template` contain `data-bind` attributes that refer to item fields, not store keys. `repeat()` marks such a list's container with `data-bind-scope`, so `bindLive()` leaves the rows to it.

## Notes

- Use `bindLive()` instead of `bindDom()` on a root, not as well. Binding the same elements with both binds them twice.
- `bindLive()` watches the inside of `root`. If `root` itself is removed from the page, call the returned function.
- Only the attributes `bindDom()` would bind are watched for changes (`data-bind`, the default handler attributes and your handlers' attributes). Changing other attributes costs nothing.
- With a classic script tag, `bindLive()` is on `window.Lume` in `lume.global.js` (since 2.7.0), next to everything else.

## Security

Every element that lands under `root` is bound, and its attribute values are read as state paths, as with `bindDom()`: HTML that carries `data-bind="secret"` can display any key it can name. Values are written as text, never as HTML. Swap in trusted HTML only, or sanitize it first. See [Security](../../guides/security.md).

## See also

- [bindDom()](../core/bindDom.md)
- [repeat()](repeat.md) for lists rendered from an array
- [Cleanup](../../guides/cleanup-and-dispose.md)

---

<!-- lume:nav -->
**← Previous: [repeat()](repeat.md)** | **Next: [persist()](persist.md) →**
<!-- /lume:nav -->
