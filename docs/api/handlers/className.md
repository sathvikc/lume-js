# className

Sets an element's whole `class` attribute from a value.

```js
import { className } from 'lume-js/handlers';
```

Attribute: `data-classname="path"`. Sets `el.className = value || ''`.

```js
import { state, bindDom } from 'lume-js';
import { className } from 'lume-js/handlers';

const store = state({ cardClass: 'card card-featured' });

bindDom(document.body, store, { handlers: [className] });
```

```html
<div data-classname="cardClass">Featured</div>
```

A falsy value removes every class. Each update replaces the whole class list, including classes written in the HTML or added by other code, so keep all of an element's classes in the value.

## className or classToggle

[`classToggle`](classToggle.md) adds and removes single classes and leaves the others alone. Use it to switch a class on and off; use `className` when the whole list comes from state.

## See also

- [classToggle](classToggle.md)
- [Handlers guide](../../guides/handlers.md)

---

<!-- lume:nav -->
**← Previous: [show](show.md)** | **Next: [boolAttr()](boolAttr.md) →**
<!-- /lume:nav -->
