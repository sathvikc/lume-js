# htmlAttrs()

Returns one array of handlers that covers most standard HTML and ARIA attributes.

```ts
function htmlAttrs(): Handler[]
```

```js
import { htmlAttrs } from 'lume-js/handlers';
```

```js
import { state, bindDom } from 'lume-js';
import { htmlAttrs } from 'lume-js/handlers';

const store = state({
  profileUrl: '/users/ada',
  avatar: '/avatars/ada.png',
  name: 'Ada',
  detailsOpen: false,
  muted: false,
  politeness: 'polite',
});

bindDom(document.body, store, { handlers: htmlAttrs() });
```

```html
<a data-href="profileUrl">Profile</a>
<img data-src="avatar" data-alt="name">
<details data-open="detailsOpen"><summary>More</summary></details>
<button data-aria-pressed="muted">Mute</button>
<div role="status" data-aria-live="politeness"></div>
```

## What it includes

- `show` (`data-show`).
- [`boolAttr()`](boolAttr.md) for `readonly`, `open`, `novalidate`, `formnovalidate`, `multiple`, `autofocus`, `autoplay`, `controls`, `loop`, `muted`, `defer`, `async`, `reversed`, `selected`, `inert` and `allowfullscreen`.
- [`stringAttr()`](stringAttr.md) for `href`, `src`, `alt`, `title`, `placeholder`, `action`, `method`, `target`, `rel`, `type`, `name`, `role`, `lang`, `tabindex`, `pattern`, `min`, `max`, `step`, `minlength`, `maxlength`, `width`, `height`, `for`, `form`, `accept`, `autocomplete`, `loading`, `decoding`, `inputmode`, `enterkeyhint`, `draggable`, `contenteditable`, `spellcheck`, `translate`, `dir`, `id`, `poster`, `preload`, `download`, `media`, `sizes`, `srcset`, `colspan`, `rowspan`, `scope`, `headers`, `wrap` and `sandbox`. URL filtering applies as usual.
- [`ariaAttr()`](ariaAttr.md) for `aria-pressed`, `aria-selected`, `aria-disabled`, `aria-checked`, `aria-invalid`, `aria-required`, `aria-busy`, `aria-modal`, `aria-multiselectable`, `aria-multiline`, `aria-readonly` and `aria-atomic`.
- `stringAttr()` for the ARIA attributes that take text or tokens, such as `aria-label`, `aria-live`, `aria-current`, `aria-describedby`, `aria-controls` and `aria-valuenow`.

It doesn't include `classToggle()`, `className` or `on()`; add those yourself if you need them. The built-in `data-hidden`, `data-disabled`, `data-checked`, `data-required`, `data-aria-expanded` and `data-aria-hidden` keep working as well.

## Attributes your page already uses

With `htmlAttrs()`, every `data-*` name in the lists above is read as a state path. Pages often already use some of them for their own data, such as `data-id`, `data-name`, `data-type`, `data-target`, `data-title`, `data-role` or `data-for`. Those are bound too. When the value isn't a key in the store, the real attribute is removed without a warning:

```html
<!-- store has no key "42" -->
<button id="save" data-id="42">Save</button>
<!-- after bindDom(): <button data-id="42">Save</button>, the id is gone -->
```

If your markup uses any of these names for something else, import only the handlers you need instead.

## When to use it

It suits prototypes and pages that use many different attributes. Each handler adds an attribute to the selector `bindDom()` runs, and the whole list is in your bundle, so for a small, fast page import only the handlers you use:

```js
import { boolAttr, stringAttr, ariaAttr } from 'lume-js/handlers';

bindDom(root, store, {
  handlers: [boolAttr('open'), stringAttr('href'), ariaAttr('pressed')],
});
```

## See also

- [Handlers guide](../../guides/handlers.md)

---

<!-- lume:nav -->
**← Previous: [on()](on.md)** | **Next: [Build a todo app](../../tutorials/build-todo-app.md) →**
<!-- /lume:nav -->
