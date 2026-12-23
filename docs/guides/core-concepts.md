# Core concepts

Lume.js has three parts: stores hold data, bindings connect stores to the DOM, and effects run code when data changes.

## Stores

A store is a plain object passed through `state()`:

```js
import { state } from 'lume-js';

const store = state({ count: 0, name: 'Ada' });

store.count;      // read
store.count = 5;  // write: everything that uses count is notified
```

A store tracks its own keys only. An object stored under a key is not reactive unless it is a store too, so wrap nested objects yourself:

```js
const store = state({
  user: state({ name: 'Ada' }),
});

store.user.name = 'Grace'; // notifies: user is a store of its own
```

The same goes for arrays: changing an array in place (`push`, `splice`, `items[0] = x`) doesn't notify, because the key still holds the same array. Assign a new array instead: `store.items = [...store.items, item]`. [Working with arrays](../tutorials/working-with-arrays.md) has the common cases. The reasons for explicit wrapping are in the [design decisions](../design/design-decisions.md#why-nested-state-must-be-explicitly-wrapped).

## Bindings

`bindDom(root, store)` connects a store to the elements under `root`. `data-bind` names a key, or a dotted path through nested stores:

```html
<span data-bind="count"></span>             <!-- text: store.count -->
<input data-bind="name">                    <!-- value, both ways -->
<input type="checkbox" data-bind="agreed">  <!-- checked, both ways -->
<span data-bind="user.name"></span>         <!-- path through a nested store -->
```

Other attributes come from handlers. Six are built in: `data-hidden`, `data-disabled`, `data-checked`, `data-required`, `data-aria-expanded` and `data-aria-hidden`. `lume-js/handlers` has more (`data-show`, `data-class-*`, `data-href` and others), and a handler of your own is a small object with an attribute name and a function. See [Handlers](handlers.md).

`bindDom()` reads the page once, when you call it. Elements added later aren't bound; for lists that change, use [`repeat()`](../api/addons/repeat.md). To give part of the page its own store, mark that element with `data-bind-scope` (added in 2.5.0), and an outer `bindDom()` will skip it. See [nested roots](../api/core/bindDom.md#nested-roots-data-bind-scope).

## Effects

`effect(fn)` runs `fn` straight away and notes every store key it reads. When one of those keys changes, `fn` runs again.

```js
import { effect } from 'lume-js';

effect(() => {
  document.title = `${store.count} unread`;
});
```

Only reads made while `fn` is running are tracked. A read inside a `setTimeout` or after an `await` isn't.

`lume-js/addons` has two more ways to react to changes.

`watch(store, key, fn)` calls `fn` with the new value of one key and, since 2.5.0, the previous one:

```js
import { state } from 'lume-js';
import { watch } from 'lume-js/addons';

const app = state({
  theme: 'light',
  todos: [{ text: 'Write the docs', done: false }],
});

watch(app, 'theme', theme => {
  document.documentElement.dataset.theme = theme;
});
```

`computed(fn)` keeps a derived value and recalculates it when the keys it read change:

```js
import { computed } from 'lume-js/addons';

const remaining = computed(() => app.todos.filter(t => !t.done).length);
remaining.value; // 1: read it with .value
```

A computed updates in the same microtask as other subscribers, so right after a write its `.value` still holds the old result. `effect()` doesn't track `.value` either; use `remaining.subscribe(fn)` to react to it. [Choosing effect, computed or watch](choosing-reactive-primitives.md) compares the three.

## How it fits together

```
        store.count = 5
              │
     (next microtask)
              │
     ┌────────┴────────┐
     │                 │
 bindings          effects, watch,
 (text, inputs,    computed
  attributes)
```

A write records the change and schedules one update for that store. When it runs, every binding and effect that uses the changed key is updated, and nothing else is touched. There is no virtual DOM: bindings write to the elements directly.

---

<!-- lume:nav -->
**← Previous: [Quick start](quick-start.md)** | **Next: [How reactivity works](reactivity.md) →**
<!-- /lume:nav -->
