# Lists

`bindDom()` binds the elements that exist when you call it, so a list that grows and shrinks needs [`repeat()`](../api/addons/repeat.md) from `lume-js/addons`. It renders one element per array item, matches items to elements by a key you supply, and on each change adds, removes, moves or updates only the elements that need it. Elements that stay keep their focus and text selection.

## With a template

The simplest way is a `<template>` inside the list. Its `data-bind` paths are read from each item instead of the store:

```html
<ul id="todos">
  <template>
    <li>
      <span data-bind="text"></span>
      (<span data-bind="owner.name"></span>)
    </li>
  </template>
</ul>
```

```js
import { state } from 'lume-js';
import { repeat } from 'lume-js/addons';

const store = state({
  todos: [
    { id: 1, text: 'Buy milk', owner: { name: 'Ada' } },
    { id: 2, text: 'Walk the dog', owner: { name: 'Grace' } },
  ],
});

repeat('#todos', store, 'todos', {
  key: todo => todo.id,
  template: true, // use the <template> inside the container
});
```

Two special paths are available inside a template: `$item` is the item itself (handy for an array of strings) and `$index` is its position. The template must have exactly one root element. `template` can also be a CSS selector or a `<template>` element kept elsewhere in the page.

Template bindings go one way, from the item to the row, and set text and form values only. For classes or attributes, add an `update` function, described below; it runs after the template bindings.

Typing in a row's field doesn't change the item, and the typed text is overwritten the next time the row is filled in, which happens when its item or its position changes. To save what's typed, add a listener in `create` and replace the item:

```html
<ul id="names">
  <template><li><input data-bind="text"></li></template>
</ul>
```

```js
repeat('#names', store, 'todos', {
  key: todo => todo.id,
  template: true,
  create(todo, el) {
    el.querySelector('input').addEventListener('input', event => {
      const text = event.target.value;
      store.todos = store.todos.map(t => (t.id === todo.id ? { ...t, text } : t));
    });
  },
});
```

## With code

Without a template, `repeat()` creates an element for each item (a `<div>` unless you set `element`) and you fill it in. Two styles are available.

`render(item, el, index)` runs for every item on every change. It suits short, display-only lists:

```js
repeat('#todos', store, 'todos', {
  key: todo => todo.id,
  element: 'li',
  render(todo, el) {
    el.textContent = todo.text;
    el.classList.toggle('done', todo.done);
  },
});
```

`create` and `update` split the work. `create(item, el, index)` runs once per new element, so it's the place to build structure and add listeners. `update(item, el, index, { isFirstRender })` runs when the item object or its position has changed, and is skipped otherwise:

```js
repeat('#todos', store, 'todos', {
  key: todo => todo.id,
  element: 'li',
  create(todo, el) {
    el.innerHTML = '<input type="checkbox"> <span></span>'; // fixed markup, no data
    el.querySelector('input').addEventListener('change', () => toggle(todo.id));
  },
  update(todo, el) {
    el.querySelector('input').checked = todo.done;
    el.querySelector('span').textContent = todo.text;
  },
});
```

A listener added in `create` keeps the item it was created with, even after that item is replaced by a new object with the same key. Use the key, as above, and look the current item up in the store when the event fires.

`create` may return a cleanup function, which runs when the element is removed. A `remove(item, el)` option runs after it.

## Changing the list

`repeat()` subscribes to the array key, so assign a new array. Changing the array in place doesn't notify anything:

```js
// These don't update the page
store.todos.push(todo);
store.todos.splice(0, 1);

// These do
store.todos = [...store.todos, todo];                                         // add
store.todos = store.todos.filter(t => t.id !== id);                           // remove
store.todos = store.todos.map(t => (t.id === id ? { ...t, done: true } : t)); // change one
```

The same rule applies to the items: replace an item with a new object to have its row updated. [Working with arrays](../tutorials/working-with-arrays.md) covers sorting, moving and other cases.

What `repeat()` does with a new array:

| Change | What happens to the elements |
|--------|------------------------------|
| A new key | A new element is created and inserted |
| A key is gone | Its element is removed (cleanup, then `remove`) |
| Same keys, new order | The fewest elements needed are moved |
| Same key, new item object | That item gets `update` |
| Same object, new position in the array | That item gets `update` (inserting or removing near the start shifts every later item) |
| Same key, same object, same place | Nothing |

The last three rows are about templates and `update`. If you use `render`, it runs for every item each time, changed or not.

## Keys

The key must be unique and stable for an item: an ID from your data, not the array index. If two items have the same key, `repeat()` logs a warning and renders only the first.

## Selection

To highlight one row, such as the selected item in a list, pass `select`. `repeat()` puts a class (`selected` by default) on the row whose key equals a store value, and changing the selection touches two rows however long the list is:

```js
repeat('#todos', store, 'todos', {
  key: todo => todo.id,
  template: true,
  select: { key: 'selectedId', className: 'is-selected' },
});

store.selectedId = 2;
```

See [Selection](../api/addons/repeat.md#selection) for keeping the selected key in another store.

> Added in 2.5.0. Earlier versions ignore `select`.

## Filtered lists

`repeat()` also accepts a [`computed()`](../api/addons/computed.md) in place of a store. Use `'value'` as the key, and `select.store` if you need selection:

```js
const open = computed(() => store.todos.filter(t => !t.done));
repeat('#open', open, 'value', { key: t => t.id, template: true });
```

In TypeScript, name the item type, as in `repeat<Todo>('#open', open, 'value', { … })`. It can't be worked out from the key, so without it `t` is `unknown`.

## Stopping

`repeat()` returns a function that unsubscribes, runs every row's cleanup and empties the list (keeping the `<template>`).

## See also

- [repeat() reference](../api/addons/repeat.md)
- The [todo app](../tutorials/build-todo-app.md) and [tic-tac-toe](../tutorials/build-tic-tac-toe.md) tutorials both use `repeat()`
- [Performance](performance.md)

---

<!-- lume:nav -->
**← Previous: [Two-way binding](two-way-binding.md)** | **Next: [Security](security.md) →**
<!-- /lume:nav -->
