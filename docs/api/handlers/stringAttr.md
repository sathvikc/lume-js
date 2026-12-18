# stringAttr()

Makes a handler that sets an attribute to a value, such as `href`, `src`, `alt` or `aria-label`.

```ts
function stringAttr(name: string): Handler
```

```js
import { stringAttr } from 'lume-js/handlers';
```

Attribute: `data-<name>="path"`. Sets `el.setAttribute(name, String(value))`. `null` and `undefined` remove the attribute.

```js
import { state, bindDom } from 'lume-js';
import { stringAttr } from 'lume-js/handlers';

const store = state({
  profileUrl: '/users/ada',
  avatar: '/avatars/ada.png',
  avatarAlt: 'Ada Lovelace',
});

bindDom(document.body, store, {
  handlers: [stringAttr('href'), stringAttr('src'), stringAttr('alt')],
});
```

```html
<a data-href="profileUrl">Profile</a>
<img data-src="avatar" data-alt="avatarAlt">
```

```js
store.profileUrl = null; // the link loses its href
```

## URL filtering

For attributes that hold a URL (`href`, `src`, `action`, `srcset`, `poster` and `formaction`, plus `data` since 2.5.0), a value starting with `javascript:`, `vbscript:` or `data:text/html` removes the attribute instead of setting it. Before checking, it drops the spaces and control characters a browser ignores in a URL and ignores case, so `"\tjavascript:…"` and `" JaVaScRiPt:…"` are caught, while a relative URL such as `javascript-tutorial.html` is not. Other attributes are set as they are; they're never parsed as URLs or HTML. See [Security](../../guides/security.md#url-attributes-are-filtered).

```js
store.profileUrl = 'javascript:alert(1)'; // the link loses its href
```

## Names that run code are refused

`stringAttr()` throws when `name` is an event-handler attribute such as `onclick` or `onerror` (any name starting with `on`, in any case) or `srcdoc`, because the browser would run the store value as code. This happens when you create the handler, before anything is bound. To wire events, put a function in the store and use [on()](on.md).

```js
stringAttr('onclick'); // throws: use on('click') instead
```

## stringAttr or data-bind

`data-bind` sets an element's text, or the value of a form control. It never sets attributes such as `href` or `src`; use `stringAttr()` for those.

## See also

- [htmlAttrs()](htmlAttrs.md), which includes `stringAttr()` for many attributes
- [ariaAttr](ariaAttr.md) for true/false ARIA states
- [Handlers guide](../../guides/handlers.md)

---

<!-- lume:nav -->
**← Previous: [classToggle()](classToggle.md)** | **Next: [on()](on.md) →**
<!-- /lume:nav -->
