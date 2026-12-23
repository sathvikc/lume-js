# Handlers

`bindDom()` understands `data-bind` and six other attributes without any setup: `data-hidden`, `data-disabled`, `data-checked`, `data-required`, `data-aria-expanded` and `data-aria-hidden`. Everything else (showing an element, toggling a class, setting `href`, attaching an event listener) is done by a handler.

A handler is a plain object with an attribute name and a function:

```js
const tooltip = {
  attr: 'data-tooltip',
  apply(el, value) {
    el.title = value ?? '';
  },
};

bindDom(root, store, { handlers: [tooltip] });
```

For each element with `data-tooltip="hint"`, `bindDom()` subscribes to `store.hint` and calls `apply(el, store.hint)` straight away and again whenever `hint` changes. The attribute's value is a path, like `data-bind`, so `data-tooltip="user.hint"` works too.

The [design decisions](../design/design-decisions.md#why-data-attr-for-reactive-html-attributes) explain why attributes are written as `data-*`.

## Handlers in `lume-js/handlers`

Import only the ones you use.

| Handler | Attribute | What it does |
|---------|-----------|--------------|
| `show` | `data-show` | Hides the element when the value is falsy (`el.hidden = !value`) |
| `classToggle('active', …)` | `data-class-active` | Adds the class when the value is truthy, removes it otherwise |
| `className` | `data-classname` | Sets the whole `class` attribute to the value |
| `stringAttr('href')` | `data-href` | Sets the attribute to the value; removes it for `null` or `undefined` |
| `boolAttr('readonly')` | `data-readonly` | Adds or removes a boolean attribute |
| `ariaAttr('pressed')` | `data-aria-pressed` | Sets the ARIA attribute to `"true"` or `"false"`; for names that take text, an id or a number, such as `label`, sets the value itself |
| `on('click', …)` | `data-onclick` | Attaches the function stored at the key as an event listener |
| `htmlAttrs()` | many | `show`, plus boolean, string and ARIA handlers for a long list of standard attributes (not `classToggle`, `className` or `on`) |
| `formHandlers`, `a11yHandlers` | a few | Small ready-made arrays |

```js
import { show, classToggle, stringAttr, on } from 'lume-js/handlers';

bindDom(root, store, {
  handlers: [show, classToggle('active', 'error'), stringAttr('href'), on('click')],
});
```

```html
<p data-show="loggedIn">Welcome back.</p>
<li data-class-active="selected">Inbox</li>
<a data-href="profileUrl">Profile</a>
<button data-onclick="save">Save</button>
```

`classToggle()` and `on()` take several names and return an array. `bindDom()` flattens one level of nesting, so you can put them straight into `handlers`.

### stringAttr and URLs

For attributes that hold a URL (`href`, `src`, `action`, `srcset`, `poster` and `formaction`, plus `data` since 2.5.0), `stringAttr()` refuses `javascript:`, `vbscript:` and `data:text/html` values and removes the attribute instead. Use `stringAttr('aria-label')` and the like for ARIA attributes that take text; `ariaAttr()` is for the true/false ones.

### boolAttr and the built-in attributes

The built-in `data-hidden`, `data-disabled`, `data-checked` and `data-required` set the element property (`el.disabled = true`). `boolAttr()` adds or removes the attribute with `toggleAttribute()`, which works for any boolean attribute, including ones whose property has a different name, such as `readonly` (`readOnly`).

### on

`on('click')` reads a function from the store and adds it as the listener. Assign a different function and the old listener is removed and the new one added. Assign `null` to remove it.

```js
const store = state({
  count: 0,
  save: () => { store.count++; },
});
```

### htmlAttrs

`htmlAttrs()` returns one array with `show`, a boolean handler for attributes such as `readonly`, `open` and `inert`, a string handler for attributes such as `href`, `src`, `placeholder` and `title`, and ARIA handlers for both kinds. It suits prototypes and pages that use many different attributes. For a small bundle, import the handlers you need instead.

Because it reads `data-id`, `data-name`, `data-type`, `data-title` and many more as state paths, it also binds those attributes when your page uses them for its own data, and it removes the real attribute when the value isn't a key in the store. See [htmlAttrs()](../api/handlers/htmlAttrs.md#attributes-your-page-already-uses).

```js
import { htmlAttrs } from 'lume-js/handlers';

bindDom(document.body, store, { handlers: [htmlAttrs()] });
```

```html
<input data-readonly="locked" data-placeholder="hint">
<a data-href="url" data-title="tooltip">Link</a>
<button data-aria-pressed="active" data-aria-label="buttonLabel">Mute</button>
```

## Writing your own

Anything of the form "this attribute sets this part of the element from a value" can be a handler.

A CSS property:

```js
function styleProp(prop) {
  return {
    attr: `data-style-${prop}`,
    apply(el, value) {
      el.style.setProperty(prop, value ?? '');
    },
  };
}

bindDom(root, store, {
  handlers: [styleProp('color'), styleProp('background-color')],
});
```

Formatted text:

```js
const money = new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD' });

const currency = {
  attr: 'data-currency',
  apply(el, value) {
    el.textContent = money.format(value ?? 0);
  },
};
```

```html
<span data-currency="price"></span>
```

Use `textContent`, not `innerHTML`, when a handler writes text. See [Security](security.md).

## When two handlers use the same attribute

The one passed last wins. That includes the built-in ones, so passing a handler with `attr: 'data-hidden'` replaces the built-in `data-hidden`.

---

<!-- lume:nav -->
**← Previous: [Choosing effect, computed or watch](choosing-reactive-primitives.md)** | **Next: [Two-way binding](two-way-binding.md) →**
<!-- /lume:nav -->
