# bindDom()

Connects the `data-*` attributes under an element to a store.

```ts
function bindDom(
  root: HTMLElement,
  store: ReactiveState<any>,
  options?: { immediate?: boolean; handlers?: (Handler | Handler[])[] }
): () => void
```

Exported by `lume-js`.

## Parameters

- `root`: the element to bind. Its descendants are bound; the root element's own attributes are not. Throws if it isn't an `HTMLElement`.
- `store`: a store made with `state()`.
- `options.handlers`: extra handlers, for attributes beyond the built-in ones. Arrays inside the list are flattened one level, so `classToggle('a', 'b')` and `htmlAttrs()` can go straight in. See [Handlers](../../guides/handlers.md).
- `options.immediate`: when the page is still loading, `bindDom()` waits for `DOMContentLoaded` before it looks for elements, unless this is `true`. Once the page has loaded it binds straight away either way. Default `false` ([why](../../design/design-decisions.md#why-auto-ready-binddom-by-default)).

## Returns

A function that removes the store subscriptions and the `input` listener this call added. It doesn't change the elements or the store. Event listeners that the [`on()`](../handlers/on.md) handler attached stay on their elements. If the page was still loading and binding hasn't happened yet, it cancels it.

## Attributes

### data-bind

Sets the element from a store value. On form controls it also writes typed values back ([why one attribute](../../design/design-decisions.md#why-data-bind-only-not-data-model-or-data-text)).

| Element | Shows the value in | Writes back on `input` |
|---------|--------------------|------------------------|
| `<input>` with a text-like type | `value` | `value` |
| `<input type="number">`, `<input type="range">` | `value` | `valueAsNumber` |
| `<input type="checkbox">` | `checked` | `checked` |
| `<input type="radio">` | `checked`, when its `value` equals the store value | `value` |
| `<textarea>`, `<select>` | `value` | `value` |
| Anything else | `textContent` | nothing |

`null` and `undefined` show as empty. Each control binds one value, so [`<select multiple>`](../../guides/forms.md#multiple-selects) and [`<input type="file">`](../../guides/forms.md#file-inputs) aren't supported. All form controls under `root` share one `input` listener on `root`. The [two-way binding guide](../../guides/two-way-binding.md) has examples.

### Built-in attributes

| Attribute | Sets |
|-----------|------|
| `data-hidden` | `el.hidden` |
| `data-disabled` | `el.disabled` |
| `data-checked` | `el.checked` |
| `data-required` | `el.required` |
| `data-aria-expanded` | `aria-expanded` to `"true"` or `"false"` |
| `data-aria-hidden` | `aria-hidden` to `"true"` or `"false"` |

The four boolean ones convert the value with `Boolean()`. A handler you pass with the same attribute name replaces the built-in one.

## Paths

Every binding attribute takes a key or a dotted path:

```js
const store = state({ user: null });
bindDom(root, store);

store.user = state({ name: 'Ada', email: 'ada@example.com' });
```

```html
<span data-bind="user.name"></span>
<input data-bind="user.email">
```

> Added in 2.5.0. In 2.4.0 and earlier the path is resolved once, when `bindDom()` runs: replacing `store.user` later isn't noticed, and a path that starts at `null` never binds.

- The binding follows the path, not the objects that were there when it was made. Assigning a new store to `store.user`, after `null` or in place of another, moves the binding to it, and typing then writes to the new one.
- While a step of the path is `null` or `undefined`, the element shows nothing and waits, without a warning. That's the usual state of data that's still loading.
- A plain object or array along the path is stepped through once and not watched, so `list.0.name` works over an array of stores and `config.user.name` works through a plain `config`. Replacing such a plain step isn't noticed; replacing the reactive key above it is.
- The last key has to be on a store. The store doesn't need to have that key yet: the element stays empty until you assign it. There's no warning for this, so if an element stays empty, check the spelling.
- A `[Lume.js]` warning is logged when an earlier step doesn't exist, when a step before the last key holds a primitive, or when the last key is on a plain object.

## Nested roots: data-bind-scope

`bindDom()` binds every matching element under its root, including ones inside a region you bind to a different store. Mark that region with `data-bind-scope` and every `bindDom()` whose root is outside it will skip what's inside:

```html
<div id="page">
  <h1 data-bind="title"></h1>
  <div id="search" data-bind-scope data-hidden="searchOff">
    <input data-bind="query">  <!-- bound to searchStore only -->
  </div>
</div>
```

```js
bindDom(document.querySelector('#page'), pageStore);
bindDom(document.querySelector('#search'), searchStore);
```

- The marked element's own attributes still belong to the outer store, so here `pageStore.searchOff` hides the search box.
- It works in either order and at any depth, and the outer root's `input` listener doesn't write into the inner store.
- Without it, both calls bind the `<input>`, and typing writes `query` into both stores.

> Added in 2.5.0. In 2.4.0 and earlier the attribute does nothing, so the region is bound by both calls.

## Examples

```html
<div id="app">
  <h1 data-bind="title"></h1>
  <input data-bind="title">
  <button data-disabled="saving">Save</button>
</div>
```

```js
import { state, bindDom } from 'lume-js';

const store = state({ title: 'Hello', saving: false });
const unbind = bindDom(document.querySelector('#app'), store);
```

With handlers:

```js
import { show, classToggle, stringAttr } from 'lume-js/handlers';

bindDom(document.querySelector('#app'), store, {
  handlers: [show, classToggle('active'), stringAttr('href')],
});
```

```html
<div data-show="visible">Content</div>
<li data-class-active="active">Item</li>
<a data-href="url">Profile</a>
```

## Elements added later

Elements are found once, when `bindDom()` runs. Elements added to the page afterwards aren't bound. When other code swaps HTML in and out (htmx, Turbo, `innerHTML`), use [`bindLive()`](../addons/bindLive.md) instead: it binds added elements and cleans up removed ones. Use [`repeat()`](../addons/repeat.md) for lists, or undo and repeat the binding after replacing a section:

```js
let unbind = bindDom(app, store);

function replaceContent(html) {
  unbind();
  app.innerHTML = html; // markup you wrote, not user data
  unbind = bindDom(app, store);
}
```

Binding the same root twice without undoing the first binding binds every element twice.

## Cleanup

Subscriptions are held by the store, not by the elements. Removing elements from the page doesn't remove their subscriptions: as long as the store is in use, the removed elements stay in memory and keep being updated. Call the returned function when you remove a bound section, or use [`bindLive()`](../addons/bindLive.md), which does this for you.

## See also

- [Handlers](../../guides/handlers.md) and [Two-way binding](../../guides/two-way-binding.md)
- [show](../handlers/show.md), [classToggle](../handlers/classToggle.md), [stringAttr](../handlers/stringAttr.md)

---

<!-- lume:nav -->
**← Previous: [state()](state.md)** | **Next: [effect()](effect.md) →**
<!-- /lume:nav -->
