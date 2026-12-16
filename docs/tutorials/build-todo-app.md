# Build a todo app

In this tutorial you'll build a todo list in one HTML file: add items, tick them off, delete them, filter them and keep them after a reload. There's no build step; the library comes from a CDN.

You'll use:

- `state()` and `bindDom()` for the input and the counter,
- `repeat()` for the list,
- `computed()` for the filter,
- `persist()` to save to `localStorage`.

## 1. The page

Create `index.html`:

```html
<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <title>Todos</title>
  <style>
    body { font-family: system-ui, sans-serif; max-width: 32rem; margin: 2rem auto; padding: 0 1rem; }
    ul { list-style: none; padding: 0; }
    li { display: flex; gap: 0.5rem; align-items: center; padding: 0.4rem 0; border-bottom: 1px solid #ddd; }
    li .text { flex: 1; }
    li.done .text { text-decoration: line-through; color: #777; }
    [aria-pressed="true"] { font-weight: bold; }
  </style>
  <script type="importmap">
    {
      "imports": {
        "lume-js": "https://cdn.jsdelivr.net/npm/lume-js@2/dist/index.mjs",
        "lume-js/addons": "https://cdn.jsdelivr.net/npm/lume-js@2/dist/addons.mjs"
      }
    }
  </script>
</head>
<body>
  <h1>Todos</h1>

  <form id="new-todo">
    <input data-bind="draft" placeholder="What needs doing?" autocomplete="off">
    <button>Add</button>
  </form>

  <ul id="todo-list"></ul>

  <p><span data-bind="remaining"></span> left</p>

  <script type="module">
    import { state, bindDom, effect } from 'lume-js';
    import { repeat, computed, persist } from 'lume-js/addons';

    // The code from the next steps goes here.
  </script>
</body>
</html>
```

The import map lets the code say `'lume-js'` and `'lume-js/addons'`, the same names you'd use with npm. It points at the unminified `.mjs` files because those share one copy of the core. Don't mix the `*.min.mjs` files here: each one has its own copy, and `computed()` from one won't notice changes to a store made by the other. The [installation guide](../guides/installation.md) explains the options.

Open the file through a local web server (for example `npx serve`), not as a `file://` URL. Browsers don't run module scripts from `file://`.

## 2. The state

Everything the page shows comes from one store. Put this in the script:

```js
const store = state({
  todos: [
    { id: 1, text: 'Read the docs', done: true },
    { id: 2, text: 'Build something', done: false },
  ],
  draft: '',
  remaining: 0,
});

bindDom(document.body, store);
```

`bindDom()` connects the elements with `data-bind` to the store. The input and `store.draft` now follow each other: typing changes `draft`, and setting `draft` changes the input.

## 3. The list

`repeat()` turns the `todos` array into `<li>` elements and updates them when the array changes:

```js
repeat('#todo-list', store, 'todos', {
  key: todo => todo.id,
  element: 'li',

  create(todo, el) {
    el.innerHTML = `
      <input type="checkbox" class="toggle">
      <span class="text"></span>
      <button class="delete" aria-label="Delete">×</button>
    `;
  },

  update(todo, el) {
    el.classList.toggle('done', todo.done);
    el.querySelector('.toggle').checked = todo.done;
    el.querySelector('.text').textContent = todo.text;
  },
});
```

`key` tells `repeat()` which element belongs to which todo, so it can keep elements when the array changes. `create` runs once for each new row and builds its markup. `update` puts the todo's data in the row; it runs when the row is created and whenever its todo changes. The markup in `create` is fixed, and the todo's text goes in with `textContent`, so text a user types can't add HTML to the page.

Reload the page. You should see the two todos, the first one crossed out.

## 4. Adding todos

When the form is sent, add a todo built from `draft`, then clear it:

```js
document.querySelector('#new-todo').addEventListener('submit', event => {
  event.preventDefault();
  const text = store.draft.trim();
  if (!text) return;

  store.todos = [...store.todos, { id: Date.now(), text, done: false }];
  store.draft = '';
});
```

Notice that the code builds a new array instead of calling `store.todos.push()`. A store notices when one of its keys is assigned, not when an array inside it is changed. Assigning a new array is what tells `repeat()` to update. The [arrays tutorial](working-with-arrays.md) covers this in detail.

Clearing `store.draft` also clears the input, because of the binding from step 2.

## 5. Ticking and deleting

Each row's checkbox and button need a listener. Add them in `create`, so each row gets them once. Replace `create` with:

```js
create(todo, el) {
  el.innerHTML = `
    <input type="checkbox" class="toggle">
    <span class="text"></span>
    <button class="delete" aria-label="Delete">×</button>
  `;

  const id = todo.id;

  el.querySelector('.toggle').addEventListener('change', () => {
    store.todos = store.todos.map(t => (t.id === id ? { ...t, done: !t.done } : t));
  });

  el.querySelector('.delete').addEventListener('click', () => {
    store.todos = store.todos.filter(t => t.id !== id);
  });
},
```

The listeners keep only the todo's `id`. That matters: when you tick a todo, `map()` replaces it with a new object, and `update` gets that new object, but `create` doesn't run again. A listener that read `todo.done` would keep seeing the old value. Looking the todo up by `id` when the event fires always uses the current one.

## 6. The counter

The page shows how many todos aren't done. `remaining` is in the store and bound with `data-bind`, so an effect only has to keep it up to date:

```js
effect(() => {
  store.remaining = store.todos.filter(t => !t.done).length;
});
```

The effect reads `store.todos`, so it runs again whenever `todos` is assigned.

## 7. Filtering

Add three buttons under the list:

```html
<div id="filters">
  <button data-filter="all">All</button>
  <button data-filter="active">Active</button>
  <button data-filter="done">Done</button>
</div>
```

Add `filter: 'all'` to the store, then make a computed value for the todos to show:

```js
const visible = computed(() => {
  if (store.filter === 'active') return store.todos.filter(t => !t.done);
  if (store.filter === 'done') return store.todos.filter(t => t.done);
  return store.todos;
});
```

`computed()` runs the function, remembers which keys it read (`filter` and `todos`), and runs it again when one of them changes.

Give `repeat()` the computed value in place of the store. A computed value keeps its result under `value`, so that's the key:

```js
repeat('#todo-list', visible, 'value', {
  // key, element, create and update as before
});
```

Then make the buttons set the filter, and mark the current one:

```js
const buttons = document.querySelectorAll('#filters button');

document.querySelector('#filters').addEventListener('click', event => {
  const button = event.target.closest('button');
  if (button) store.filter = button.dataset.filter;
});

effect(() => {
  for (const button of buttons) {
    button.setAttribute('aria-pressed', String(button.dataset.filter === store.filter));
  }
});
```

`aria-pressed` tells screen readers which button is on, and the CSS from step 1 makes it bold.

## 8. Saving

Last, keep the todos after a reload. `persist()` loads saved keys from `localStorage` when it's called and saves them when they change:

```js
persist(store, 'lume-todos', { keys: ['todos'] });
```

Call it right after creating the store. Only `todos` is saved; the draft, the counter and the filter start fresh each time. Add a todo, reload, and it's still there.

## The whole file

<details>
<summary>Show the finished code</summary>

```html
<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <title>Todos</title>
  <style>
    body { font-family: system-ui, sans-serif; max-width: 32rem; margin: 2rem auto; padding: 0 1rem; }
    ul { list-style: none; padding: 0; }
    li { display: flex; gap: 0.5rem; align-items: center; padding: 0.4rem 0; border-bottom: 1px solid #ddd; }
    li .text { flex: 1; }
    li.done .text { text-decoration: line-through; color: #777; }
    [aria-pressed="true"] { font-weight: bold; }
  </style>
  <script type="importmap">
    {
      "imports": {
        "lume-js": "https://cdn.jsdelivr.net/npm/lume-js@2/dist/index.mjs",
        "lume-js/addons": "https://cdn.jsdelivr.net/npm/lume-js@2/dist/addons.mjs"
      }
    }
  </script>
</head>
<body>
  <h1>Todos</h1>

  <form id="new-todo">
    <input data-bind="draft" placeholder="What needs doing?" autocomplete="off">
    <button>Add</button>
  </form>

  <ul id="todo-list"></ul>

  <p><span data-bind="remaining"></span> left</p>

  <div id="filters">
    <button data-filter="all">All</button>
    <button data-filter="active">Active</button>
    <button data-filter="done">Done</button>
  </div>

  <script type="module">
    import { state, bindDom, effect } from 'lume-js';
    import { repeat, computed, persist } from 'lume-js/addons';

    const store = state({
      todos: [],
      draft: '',
      remaining: 0,
      filter: 'all',
    });

    persist(store, 'lume-todos', { keys: ['todos'] });
    bindDom(document.body, store);

    // Adding
    document.querySelector('#new-todo').addEventListener('submit', event => {
      event.preventDefault();
      const text = store.draft.trim();
      if (!text) return;
      store.todos = [...store.todos, { id: Date.now(), text, done: false }];
      store.draft = '';
    });

    // Counter
    effect(() => {
      store.remaining = store.todos.filter(t => !t.done).length;
    });

    // Filter
    const visible = computed(() => {
      if (store.filter === 'active') return store.todos.filter(t => !t.done);
      if (store.filter === 'done') return store.todos.filter(t => t.done);
      return store.todos;
    });

    const buttons = document.querySelectorAll('#filters button');

    document.querySelector('#filters').addEventListener('click', event => {
      const button = event.target.closest('button');
      if (button) store.filter = button.dataset.filter;
    });

    effect(() => {
      for (const button of buttons) {
        button.setAttribute('aria-pressed', String(button.dataset.filter === store.filter));
      }
    });

    // List
    repeat('#todo-list', visible, 'value', {
      key: todo => todo.id,
      element: 'li',

      create(todo, el) {
        el.innerHTML = `
          <input type="checkbox" class="toggle">
          <span class="text"></span>
          <button class="delete" aria-label="Delete">×</button>
        `;

        const id = todo.id;

        el.querySelector('.toggle').addEventListener('change', () => {
          store.todos = store.todos.map(t => (t.id === id ? { ...t, done: !t.done } : t));
        });

        el.querySelector('.delete').addEventListener('click', () => {
          store.todos = store.todos.filter(t => t.id !== id);
        });
      },

      update(todo, el) {
        el.classList.toggle('done', todo.done);
        el.querySelector('.toggle').checked = todo.done;
        el.querySelector('.text').textContent = todo.text;
      },
    });
  </script>
</body>
</html>
```

</details>

## Where to go next

- [Lists](../guides/lists.md) shows a shorter way to write rows, with a `<template>` in the page.
- [Build tic-tac-toe](build-tic-tac-toe.md) uses `bindDom()` handlers for classes and attributes.

---

<!-- lume:nav -->
**← Previous: [htmlAttrs()](../api/handlers/htmlAttrs.md)** | **Next: [Build tic-tac-toe](build-tic-tac-toe.md) →**
<!-- /lume:nav -->
