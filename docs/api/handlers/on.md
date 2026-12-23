# on()

Makes handlers that attach event listeners taken from the store.

```ts
function on(...types: string[]): Handler[]
```

```js
import { on } from 'lume-js/handlers';
```

Attribute: `data-on<type>="path"`, for example `data-onclick="save"`. The value at the path must be a function; it is added with `addEventListener(type, fn)` and gets the event as usual. `on()` returns an array, which `bindDom()` flattens.

```html
<input data-bind="title" data-onkeydown="submitOnEnter">
<button data-onclick="add">Add</button>
```

```js
import { state, bindDom } from 'lume-js';
import { on } from 'lume-js/handlers';

const store = state({
  title: '',
  todos: [],
  add() {
    if (!store.title.trim()) return;
    store.todos = [...store.todos, { id: Date.now(), title: store.title }];
    store.title = '';
  },
  submitOnEnter(event) {
    if (event.key === 'Enter') store.add();
  },
});

const unbind = bindDom(document.body, store, { handlers: [on('click', 'keydown')] });
```

| The key holds | Result |
|---------------|--------|
| A function | It's attached as the listener |
| A different function, later | The old listener is removed and the new one attached |
| `null` or `undefined` | The listener is removed |
| Anything else | The listener is removed and a warning is logged |

Paths work as with any binding, so the last key must be on a store: for `data-onclick="actions.save"`, `actions` has to be its own `state()`. If it's a plain object, a warning is logged and nothing is attached.

```js
const store = state({
  actions: state({ save: () => saveForm() }),
});
```

## Security

An injected `data-on*` attribute can only point at a function that is already in the store. There's no expression language and nothing is evaluated. See [Security](../../guides/security.md).

## Cleanup

The function `bindDom()` returns stops `on()` from reacting to new values, but listeners already attached stay on their elements. They go away with the elements when you remove them from the page. To detach them while the elements stay, set every listener key to `null` and let that change be applied before unbinding, either with `batch()` or by waiting a microtask. For the example above:

```js
import { batch } from 'lume-js';

batch(() => {
  store.add = null;
  store.submitOnEnter = null;
});
unbind();
```

With [`bindLive()`](../addons/bindLive.md), removing a `data-on…` attribute from an element doesn't detach its listener either. Set the key to `null`, or remove the element.

## See also

- [Handler objects](../core/handlers.md)
- [bindDom()](../core/bindDom.md)

---

<!-- lume:nav -->
**← Previous: [stringAttr()](stringAttr.md)** | **Next: [htmlAttrs()](htmlAttrs.md) →**
<!-- /lume:nav -->
