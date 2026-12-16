# classToggle()

Makes handlers that add or remove CSS classes.

```ts
function classToggle(...names: string[]): Handler[]
```

```js
import { classToggle } from 'lume-js/handlers';
```

Attribute: `data-class-<name>="path"`. A truthy value adds the class `<name>`, a falsy one removes it (`el.classList.toggle(name, Boolean(value))`). Other classes on the element are left alone.

Pass every class you need in one call. It returns an array, which `bindDom()` flattens:

```js
import { state, bindDom } from 'lume-js';
import { classToggle } from 'lume-js/handlers';

const store = state({ active: false, invalid: false, menuOpen: false });

bindDom(document.body, store, {
  handlers: [classToggle('active', 'error', 'is-open')],
});
```

```html
<li data-class-active="active">Inbox</li>
<input data-bind="email" data-class-error="invalid">
<nav data-class-is-open="menuOpen">…</nav>
```

The class name is whatever follows `data-class-`, so `data-class-is-open` toggles `is-open`.

## Showing and hiding with CSS

Where `data-show` and `data-hidden` can only switch an element on and off, a class lets CSS decide how, transitions included:

```css
.sidebar { width: 0; overflow: hidden; transition: width 0.2s; }
.sidebar.open { width: 16rem; }
```

```html
<aside class="sidebar" data-class-open="sidebarOpen">…</aside>
```

## See also

- [className](className.md), to set the whole class list
- [show](show.md)
- [Handlers guide](../../guides/handlers.md)

---

<!-- lume:nav -->
**← Previous: [ariaAttr()](ariaAttr.md)** | **Next: [stringAttr()](stringAttr.md) →**
<!-- /lume:nav -->
