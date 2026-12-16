# Performance

A write runs only the bindings, effects and subscribers that use the changed key; nothing else is checked or compared. There is no virtual DOM ([why](../design/design-decisions.md#why-no-virtual-dom)). These habits keep updates cheap as a page grows.

## Render lists with repeat()

Rebuilding a list with `innerHTML` replaces every element on every change, which also throws away listeners, focus and scroll position. `repeat()` keeps an element per key and only changes the rows that changed:

```js
import { repeat } from 'lume-js/addons';

// Keeps unchanged rows
repeat(list, store, 'todos', {
  key: todo => todo.id,
  template: true,
});

// Replaces every row on every change (and is unsafe with user text)
effect(() => {
  list.innerHTML = store.todos.map(t => `<li>${t.text}</li>`).join('');
});
```

## Derive expensive values once

If several parts of the page need the same derived value, work it out once and store it, instead of repeating the work in each effect:

```js
effect(() => {
  store.remaining = store.todos.filter(t => !t.done).length;
});

// Elsewhere: data-bind="remaining", or read store.remaining in other effects
```

A [`computed()`](../api/addons/computed.md) also caches its result, but effects don't track its `.value`, so share it through `subscribe()` or write it into a store as above.

## Batch related writes

An effect that reads two stores runs once for each store written in the same tick. When you update several stores together, wrap the writes in [`batch()`](../api/core/batch.md) so that each effect runs once:

```js
batch(() => {
  cart.items = items;
  user.points = points;
});
```

Several writes to one store in a tick already cause a single update.

## Keep stores shallow

Only a store's own keys notify. Nested data needs its own `state()` at each level that changes, which is more to set up and more to keep track of. For values that change often, flat keys are simpler:

```js
const store = state({
  userName: 'Ada',
  userEmail: 'ada@example.com',
});
```

## Bind the smallest root that works

`bindDom()` finds its elements with one `querySelectorAll()` over the root. Binding a component's own element scans less of the page than binding `document.body`. Form controls under the root share one `input` listener, however many there are.

```js
bindDom(document.querySelector('#checkout'), cart);
```

## Clean up

`effect()`, `bindDom()`, `repeat()` and `$subscribe` each return a function that removes what they set up. Call it when that part of the page goes away, or subscriptions pile up. See [Cleanup](cleanup-and-dispose.md).

---

<!-- lume:nav -->
**← Previous: [Testing](testing.md)** | **Next: [Cleanup](cleanup-and-dispose.md) →**
<!-- /lume:nav -->
