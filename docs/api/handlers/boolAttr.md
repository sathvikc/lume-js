# boolAttr()

Makes a handler that adds or removes a boolean attribute.

```ts
function boolAttr(name: string): Handler
```

```js
import { boolAttr } from 'lume-js/handlers';
```

Attribute: `data-<name>="path"`. Calls `el.toggleAttribute(name, Boolean(value))`: a truthy value adds the attribute, a falsy one removes it.

```js
import { state, bindDom } from 'lume-js';
import { boolAttr } from 'lume-js/handlers';

const store = state({ locked: true, detailsOpen: false, busy: false });

bindDom(document.body, store, {
  handlers: [boolAttr('readonly'), boolAttr('open'), boolAttr('inert')],
});
```

```html
<input data-bind="name" data-readonly="locked">
<details data-open="detailsOpen">
  <summary>More</summary>
  <p>…</p>
</details>
<main data-inert="busy">…</main>
```

## Built-in attributes

`data-hidden`, `data-disabled`, `data-checked` and `data-required` are built into `bindDom()` and need no handler. They set the element property (`el.disabled`) rather than the attribute. Use `boolAttr()` for every other boolean attribute.

`formHandlers` is `[boolAttr('readonly')]`.

## See also

- [ariaAttr](ariaAttr.md) for ARIA states
- [htmlAttrs()](htmlAttrs.md)
- [Handlers guide](../../guides/handlers.md)

---

<!-- lume:nav -->
**← Previous: [className](className.md)** | **Next: [ariaAttr()](ariaAttr.md) →**
<!-- /lume:nav -->
