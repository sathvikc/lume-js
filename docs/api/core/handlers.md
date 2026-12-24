# Handler objects

`bindDom()` takes a `handlers` option: objects that tell it what to do with more `data-*` attributes. This page describes those objects. The handlers that ship with Lume.js are on the following pages, starting with [show](../handlers/show.md), and the [Handlers guide](../../guides/handlers.md) shows them in use.

```ts
interface Handler {
  readonly attr: string;                   // e.g. 'data-tooltip'
  apply(el: HTMLElement, value: any, owner?: object): void;
  detach?(el: HTMLElement, owner: object): void; // optional, since 2.8.0
}
```

- `attr`: the full attribute name, `data-` included.
- `apply`: called with the element and the value at the path the attribute names, once when binding and again after each change.
- `detach`: undoes `apply`. Most handlers don't need it. See [Undoing a handler](#undoing-a-handler).

```js
const tooltip = {
  attr: 'data-tooltip',
  apply(el, value) { el.title = value ?? ''; },
};

bindDom(root, store, { handlers: [tooltip] });
```

```html
<span data-tooltip="helpText">Hover me</span>
```

There is no registration step. Any object of this shape works.

## Lists of handlers

`handlers` can contain arrays of handlers as well as handlers; `bindDom()` flattens them one level. That is how `classToggle('a', 'b')`, `on('click', 'keydown')`, `htmlAttrs()`, `formHandlers` and `a11yHandlers` can go straight in:

```js
import { show, classToggle, formHandlers } from 'lume-js/handlers';

bindDom(root, store, { handlers: [show, classToggle('active', 'error'), formHandlers] });
```

Different `bindDom()` calls can use different handlers.

## Replacing a built-in attribute

When two handlers have the same `attr`, the one passed last is used, and a handler you pass replaces a built-in one. The built-in attributes are `data-hidden`, `data-disabled`, `data-checked`, `data-required`, `data-aria-expanded` and `data-aria-hidden`.

```js
// data-hidden with display: none instead of the hidden property
const hiddenByStyle = {
  attr: 'data-hidden',
  apply(el, value) { el.style.display = value ? 'none' : ''; },
};

bindDom(root, store, { handlers: [hiddenByStyle] });
```

## Rules for handlers

- Set text with `textContent`, never `innerHTML`, so store values can't become markup.
- `apply` may run many times; make it set the state of the element rather than add to it.
- If yours adds a listener, remove the previous one on the next call, as [`on()`](../handlers/on.md) does, and give the handler a `detach`.

## Undoing a handler

> Added in 2.8.0. Earlier versions never call `detach`.

A handler that adds something to an element, such as an event listener, can have a `detach(el, owner)` method that removes it. [`bindLive()`](../addons/bindLive.md) calls it when a binding ends: the attribute is removed, the element leaves the root, or you stop `bindLive()`. When the attribute changes to another key, `apply` is called with the new value instead. `bindDom()` never calls `detach`.

`owner` is an object that stands for one `bindLive()` call. `apply` gets the same one as its third argument. When an element moves from one live root to another, the new root's `apply` can run before the old root's `detach`, so remove only what was added for that `owner`:

```js
const added = new WeakMap(); // element -> { listener, owner }

const press = {
  attr: 'data-press',
  apply(el, listener, owner) {
    const old = added.get(el)?.listener;
    if (listener !== old) {
      if (old) el.removeEventListener('pointerdown', old);
      if (listener) el.addEventListener('pointerdown', listener);
    }
    added.set(el, { listener, owner });
  },
  detach(el, owner) {
    if (added.get(el)?.owner === owner) this.apply(el, null);
  },
};
```

`apply` leaves a listener that hasn't changed in place. `bindLive()` can call it while an event is being handled, and a listener that is removed and added back at that moment misses the event.

If `detach` throws, the error is logged and the other bindings are still removed. Handlers without `detach` are called with the element and the value only, as before.

## See also

- [bindDom()](bindDom.md)
- [Handlers guide](../../guides/handlers.md)

---

<!-- lume:nav -->
**← Previous: [isReactive()](../addons/isReactive.md)** | **Next: [show](../handlers/show.md) →**
<!-- /lume:nav -->
