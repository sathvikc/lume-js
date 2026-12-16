# show

Shows an element when a value is truthy and hides it otherwise. It's the opposite of the built-in `data-hidden`.

```js
import { show } from 'lume-js/handlers';
```

Attribute: `data-show="path"`. Sets `el.hidden = !value`.

```js
import { state, bindDom } from 'lume-js';
import { show } from 'lume-js/handlers';

const store = state({ loggedIn: false, loading: true });

bindDom(document.body, store, { handlers: [show] });
```

```html
<nav data-show="loggedIn">
  <a href="/settings">Settings</a>
</nav>
<p data-show="loading">Loading…</p>
```

| Value | Result |
|-------|--------|
| Truthy | `hidden` removed, element shown |
| Falsy (`false`, `null`, `undefined`, `0`, `''`) | `hidden` set, element hidden |

It uses the `hidden` attribute, not inline styles, so a CSS rule that sets `display` on the element overrides it. Add `[hidden] { display: none !important; }` to your stylesheet if that happens.

## show or data-hidden

Both set `hidden`; they read the value the opposite way round. Use `data-show` when the key says when to show (`loggedIn`, `hasResults`) and `data-hidden`, which needs no import, when it says when to hide (`loading`, `empty`).

## See also

- [classToggle](classToggle.md), to show and hide with your own CSS
- [Handlers guide](../../guides/handlers.md)

---

<!-- lume:nav -->
**← Previous: [Handler objects](../core/handlers.md)** | **Next: [className](className.md) →**
<!-- /lume:nav -->
