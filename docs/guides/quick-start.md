# Quick start

This page builds a small page with a name field and a click counter, one step at a time.

The steps import from `'lume-js'`, the npm name, which needs a bundler. To follow along in a plain HTML file, start from [the whole file](#the-whole-file) at the end: it's the same code with a CDN URL.

## 1. Write the HTML

Mark each element that shows or edits a value with `data-bind` and the name of a key. It is an ordinary `data-*` attribute, so the HTML stays valid.

```html
<div id="app">
  <h1>Hello, <span data-bind="name"></span></h1>
  <input data-bind="name">
  <p>You clicked <span data-bind="count"></span> times.</p>
  <button type="button" id="add">Click</button>
</div>
```

## 2. Create a store

```js
import { state } from 'lume-js';

const store = state({ name: 'Ada', count: 0 });
```

`state()` returns a proxy of the object. You read and write it like the object itself; the difference is that writes notify anything that depends on the key.

## 3. Bind it to the page

```js
import { bindDom } from 'lume-js';

bindDom(document.getElementById('app'), store);
```

`bindDom()` looks for `data-bind` under the element you pass and connects each one to its key. Inputs, textareas and selects are bound both ways: typing updates the store, and writing the store updates the field. Other elements get the value as their text.

## 4. Change state from an event

```js
document.getElementById('add').addEventListener('click', () => {
  store.count++;
});
```

There is no special event syntax. Write to the store from any ordinary listener and the page follows. (If you prefer declaring listeners in HTML, the [`on` handler](../api/handlers/on.md) does that with `data-onclick`.)

## 5. Open it

Put the script in a `<script type="module">` tag, with the CDN URL in place of `'lume-js'` if you have no bundler, and open the page. ([Installation](installation.md) covers both.) Typing in the field changes the heading; clicking the button counts up.

Updates are applied in a microtask after you write, so several writes in a row turn into one update. [How reactivity works](reactivity.md) explains the timing.

## The whole file

```html
<!DOCTYPE html>
<html lang="en">
<body>
  <div id="app">
    <h1>Hello, <span data-bind="name"></span></h1>
    <input data-bind="name">
    <p>You clicked <span data-bind="count"></span> times.</p>
    <button type="button" id="add">Click</button>
  </div>

  <script type="module">
    import { state, bindDom } from 'https://cdn.jsdelivr.net/npm/lume-js@2/dist/index.min.mjs';

    const store = state({ name: 'Ada', count: 0 });

    bindDom(document.getElementById('app'), store);

    document.getElementById('add').addEventListener('click', () => {
      store.count++;
    });
  </script>
</body>
</html>
```

## Where to go next

- [Core concepts](core-concepts.md): state, bindings and effects in more detail.
- [Handlers](handlers.md): showing and hiding elements, toggling classes, setting attributes.
- [Build a todo app](../tutorials/build-todo-app.md): a complete small app.

---

<!-- lume:nav -->
**← Previous: [Installation](installation.md)** | **Next: [Core concepts](core-concepts.md) →**
<!-- /lume:nav -->
