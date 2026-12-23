# ariaAttr()

Makes a handler that sets an ARIA attribute: `"true"` or `"false"` for true/false states, or the value itself for attributes that take text, an id or a number.

```ts
function ariaAttr(name: string): Handler
```

```js
import { ariaAttr } from 'lume-js/handlers';
```

`name` can be given with or without `aria-`: `ariaAttr('pressed')` and `ariaAttr('aria-pressed')` are the same. Attribute: `data-aria-<name>="path"`. For a true/false state such as `aria-pressed`, a truthy value sets `aria-<name>="true"` and a falsy one `"false"`; that attribute is never removed.

```js
import { state, bindDom } from 'lume-js';
import { ariaAttr } from 'lume-js/handlers';

const store = state({ muted: false, current: true });

bindDom(document.body, store, {
  handlers: [ariaAttr('pressed'), ariaAttr('selected')],
});
```

```html
<button data-aria-pressed="muted">Mute</button>
<li role="option" data-aria-selected="current">Option A</li>
```

`data-aria-expanded` and `data-aria-hidden` are built into `bindDom()` and need no handler.

## True/false or text

Attributes that take text, a token, an id or a number, such as `aria-label`, `aria-current`, `aria-valuenow` or `aria-describedby`, get the value itself, as with [`stringAttr()`](stringAttr.md): `null` and `undefined` remove the attribute. Before 2.7.0 they got `"true"` too, which screen readers would read out.

```js
const store = state({ muted: false, label: 'Mute sound', volume: 40 });

bindDom(root, store, {
  handlers: [ariaAttr('pressed'), ariaAttr('label'), ariaAttr('valuenow')],
});
```

```html
<button data-aria-pressed="muted" data-aria-label="label">Mute</button>
<div role="slider" data-aria-valuenow="volume"></div>
```

The list of these attributes is the same one [`htmlAttrs()`](htmlAttrs.md) uses. Any name not on it is treated as a true/false state.

`a11yHandlers` is `[ariaAttr('pressed'), ariaAttr('selected'), ariaAttr('disabled')]`.

## See also

- [boolAttr](boolAttr.md)
- [htmlAttrs()](htmlAttrs.md)
- [Handlers guide](../../guides/handlers.md)

---

<!-- lume:nav -->
**← Previous: [boolAttr()](boolAttr.md)** | **Next: [classToggle()](classToggle.md) →**
<!-- /lume:nav -->
