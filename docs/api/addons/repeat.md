# repeat()

Renders an array as a list of elements and keeps it in step with the array. Elements are matched to items by key, so adding, removing or reordering items moves as few elements as possible.

```ts
function repeat<T>(
  container: HTMLElement | string,
  store: ReactiveState<any> | { subscribe(fn): unsubscribe },
  arrayKey: string,
  options: {
    key: (item: T) => string | number;
    template?: true | string | HTMLTemplateElement;
    render?: (item: T, el: HTMLElement, index: number) => void;
    create?: (item: T, el: HTMLElement, index: number) => void | (() => void);
    update?: (item: T, el: HTMLElement, index: number, context: { isFirstRender: boolean }) => void;
    remove?: (item: T, el: HTMLElement) => void;
    element?: string | (() => HTMLElement);
    select?: { key: string; className?: string; store?: ReactiveState<any> };
    preserveFocus?: ((container: HTMLElement) => (() => void) | null) | null;
    preserveScroll?: ((container: HTMLElement, context: { isReorder: boolean }) => (() => void) | null) | null;
  }
): () => void
```

```js
import { repeat } from 'lume-js/addons';
```

In TypeScript, pass the item type yourself, as in `repeat<Todo>(…)`. Without it, `item` is `unknown` in your callbacks.

## Parameters

- `container`: the element to render into, or a CSS selector for it. If nothing matches, `repeat()` logs a warning and returns a function that does nothing.
- `store`: the store that holds the array, or a [`computed()`](computed.md) (use `'value'` as `arrayKey`).
- `arrayKey`: the key that holds the array.

Options:

- `key` (required): returns a unique, stable ID for an item. Throws if missing.
- `template`: the `<template>` that each row is cloned from. `true` uses the first `<template>` inside the container; a string is a CSS selector; or pass the element itself.
- `render(item, el, index)`: fills in a row. Runs for every item on every change. Ignored, with a warning, when `template` is set.
- `create(item, el, index)`: runs once when a row is created. It may return a cleanup function, which runs when the row is removed.
- `update(item, el, index, { isFirstRender })`: runs when a row is created and whenever its item object or its position changes. Skipped when both are the same as last time ([why both](../../design/design-decisions.md#why-check-both-reference-and-index-for-update-skip)).
- `remove(item, el)`: runs when a row is removed, after the cleanup returned by `create`.
- `element`: the tag name for each row, or a function that returns an element. Default `'div'`. Ignored when `template` is set.
- `select`: marks one row as selected. See [Selection](#selection).
- `preserveFocus`, `preserveScroll`: how focus and scroll position are kept while rows move. The defaults, `defaultFocusPreservation` and `defaultScrollPreservation`, are exported too. Pass `null` to switch one off, or your own function, which gets the container (and `{ isReorder }` for scroll) before the change and returns a function to run after it.

You need one of `template`, `render` or `create`; otherwise `repeat()` throws.

## Returns

A function that unsubscribes, runs every row's cleanup and `remove`, and empties the container. A `<template>` inside the container is kept.

## With a template

The row's markup lives in the page as a `<template>`. Its `data-bind` paths are read from each item:

```html
<ul id="people">
  <template>
    <li>
      <strong data-bind="name"></strong>
      <span data-bind="address.city"></span>
      <small data-bind="$index"></small>
    </li>
  </template>
</ul>
```

```js
import { state } from 'lume-js';
import { repeat } from 'lume-js/addons';

const store = state({
  people: [
    { id: 1, name: 'Ada', address: { city: 'London' } },
    { id: 2, name: 'Grace', address: { city: 'New York' } },
  ],
});

repeat('#people', store, 'people', {
  key: person => person.id,
  template: true,
});
```

| Path | Value |
|------|-------|
| `name` | `item.name` |
| `address.city` | `item.address.city` |
| `$item` | the item itself, for arrays of strings or numbers |
| `$index` | the item's position |

Values are applied the same way as `data-bind` in `bindDom()`: form controls get `value` or `checked`, other elements get text. They're applied whenever the row's `update` would run, so they work one way only and items are plain objects, not stores. The template must have exactly one root element. The `<template>` itself stays in place, so you can stop and start `repeat()` on the same list.

Other attributes inside a template, such as `data-show`, aren't bound. For classes, attributes and listeners, add `create` and `update`; `update` runs after the template values are applied:

```js
repeat('#people', store, 'people', {
  key: person => person.id,
  template: true,
  update(person, el) {
    el.classList.toggle('away', person.away);
  },
});
```

In template mode `repeat()` adds `data-bind-scope` to the container (an existing value is kept, and the attribute stays after cleanup), so a [`bindDom()`](../core/bindDom.md) or [`bindLive()`](bindLive.md) on an outer root never binds the rows to the store, whichever runs first.

## With render

For lists that only show data, `render` is enough. It runs for every item on every change:

```js
repeat('#todos', store, 'todos', {
  key: todo => todo.id,
  element: 'li',
  render(todo, el) {
    el.className = todo.done ? 'done' : '';
    el.textContent = todo.text;
  },
});
```

## With create and update

For rows with controls, build the row and add listeners once in `create`, and fill in data in `update`:

```js
repeat('#todos', store, 'todos', {
  key: todo => todo.id,
  element: 'li',

  create(todo, el) {
    el.innerHTML = `
      <input type="checkbox" class="toggle">
      <span class="text"></span>
      <button class="delete">Delete</button>
    `;
    el.querySelector('.toggle').addEventListener('change', () => {
      store.todos = store.todos.map(t => (t.id === todo.id ? { ...t, done: !t.done } : t));
    });
    el.querySelector('.delete').addEventListener('click', () => {
      store.todos = store.todos.filter(t => t.id !== todo.id);
    });
  },

  update(todo, el, index, { isFirstRender }) {
    el.querySelector('.toggle').checked = todo.done;
    el.querySelector('.text').textContent = todo.text;
    if (!isFirstRender) el.classList.add('changed');
  },
});
```

`create` only ever sees the row's first item. If the array later holds a new object with the same key, `update` gets the new object, but a listener from `create` still holds the old one. In `create`, use only the key, which doesn't change, and look the current item up when the event fires, as above:

```js
// Stale: todo is the object from when the row was created
create(todo, el) { el.onclick = () => open(todo.text); }

// Current: look it up by key
create(todo, el) {
  el.onclick = () => open(store.todos.find(t => t.id === todo.id).text);
}
```

The [design decisions](../../design/design-decisions.md#why-create--update-instead-of-just-render) explain why `create` and `update` are separate.

## How changes are applied

`repeat()` subscribes to `arrayKey`, so it reacts when a new array is assigned, not when an array is changed in place.

| Change | What happens |
|--------|--------------|
| A new key | A row is created and inserted |
| A key is gone | Its row is removed; the others stay in place |
| Same keys in a new order | The fewest rows needed are moved |
| Same key, new item object | That row gets `update` |
| Same item, new position | That row gets `update` |

To reorder, `repeat()` keeps in place the longest run of rows that are already in the right order and moves only the others, so swapping two far-apart rows moves two elements. `update` runs for every row whose position in the array changed, moved in the page or not: removing the first item gives every later row a new index, so they all get `update`. Rows that don't move in the page keep what's happening inside them: a playing `<video>`, an `<iframe>`, a running CSS transition.

If the key holds something other than an array, a warning is logged and the list is left as it is. If two items have the same key, a warning is logged and only the first is rendered. If `render`, `create` or `update` throws for a row, the error is logged and the other rows are still rendered. If a cleanup or `remove` throws, the error is logged and the other rows are still removed.

## Selection

> Added in 2.5.0. Earlier versions ignore `select`.

`select` puts a class on the row whose key equals a store value, and moves it when the value changes:

```js
const store = state({ items: [], selected: null });

repeat('#items', store, 'items', {
  key: item => item.id,
  template: true,
  select: { key: 'selected', className: 'active' }, // className defaults to 'selected'
  create(item, el) {
    el.addEventListener('click', () => { store.selected = item.id; });
  },
});
```

- Changing the selection touches two rows, the old and the new one, however long the list is. Doing the same in `update` or an effect checks every row.
- The match is strict (`===`), so `store.selected` must have the same type as the key: `5`, not `'5'`. Values read from the page (`el.dataset.id`, input values) are strings; convert them with `Number()` when your keys are numbers. A value that matches no row just clears the mark.
- Rows created later with the selected key get the class, and the selected row keeps it even if `render` sets `el.className`.
- When the list comes from a `computed()`, pass the store that holds the selected key: `select: { key: 'selected', store }`. Without it `repeat()` throws a `TypeError`, because a computed has no `$subscribe`.

## See also

- [Lists](../../guides/lists.md)
- [Working with arrays](../../tutorials/working-with-arrays.md)
- [computed()](computed.md)

---

<!-- lume:nav -->
**← Previous: [computed()](computed.md)** | **Next: [bindLive()](bindLive.md) →**
<!-- /lume:nav -->
