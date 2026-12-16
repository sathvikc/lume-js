# ariaAttr()

Makes a handler that sets an ARIA attribute to `"true"` or `"false"`.

```ts
function ariaAttr(name: string): Handler
```

```js
import { ariaAttr } from 'lume-js/handlers';
```

`name` can be given with or without `aria-`: `ariaAttr('pressed')` and `ariaAttr('aria-pressed')` are the same. Attribute: `data-aria-<name>="path"`. A truthy value sets `aria-<name>="true"`, a falsy one `"false"`. The attribute is never removed.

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

`ariaAttr()` is for ARIA states that are true or false. For ARIA attributes that take text or a token, such as `aria-label`, `aria-live` or `aria-sort`, use [`stringAttr()`](stringAttr.md):

```js
import { ariaAttr, stringAttr } from 'lume-js/handlers';

bindDom(root, store, {
  handlers: [ariaAttr('pressed'), stringAttr('aria-label'), stringAttr('aria-live')],
});
```

`a11yHandlers` is `[ariaAttr('pressed'), ariaAttr('selected'), ariaAttr('disabled')]`.

## See also

- [boolAttr](boolAttr.md)
- [htmlAttrs()](htmlAttrs.md)
- [Handlers guide](../../guides/handlers.md)

---

<!-- lume:nav -->
**← Previous: [boolAttr()](boolAttr.md)** | **Next: [classToggle()](classToggle.md) →**
<!-- /lume:nav -->
