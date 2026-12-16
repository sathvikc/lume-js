# Server rendering and hydration

Lume.js doesn't render on the server. It works well with HTML that something else rendered, though: send the finished page from your server, then call `bindDom()` on it in the browser.

## Binding server HTML

`bindDom()` sets every bound element from the store as soon as it binds. If the store holds the same values the server rendered, nothing visibly changes.

```html
<div id="app">
  <h1 data-bind="title">Welcome</h1>
  <span data-bind="count">42</span>
  <button data-disabled="loading">Submit</button>
</div>

<script type="module">
  import { state, bindDom } from 'lume-js';

  const store = state({ title: 'Welcome', count: 42, loading: false });
  bindDom(document.querySelector('#app'), store);
</script>
```

The store wins. If it holds something else, the server's text is replaced, and an `undefined` value (including, since 2.5.0, a path under a `null` object, such as `user.name` while `user` is `null`) empties the element. To keep "Loading…" text, put it in the store, or show it with a separate element bound to a loading flag.

## Sending the starting state

Write the state into the page as JSON and read it back with `hydrateState()`:

```html
<script id="__LUME_DATA__" type="application/json">
  {"title": "Welcome", "count": 42, "loading": false}
</script>

<script type="module">
  import { state, bindDom } from 'lume-js';
  import { hydrateState } from 'lume-js/addons';

  const store = state(hydrateState());
  bindDom(document.querySelector('#app'), store);
</script>
```

`hydrateState(selector = '#__LUME_DATA__', validate)` finds the element, parses it and returns the object. It returns `{}` when the element is missing, isn't a `<script type="application/json">`, holds invalid JSON, or fails your `validate(data)` check.

When you write the JSON on the server, escape `<` as `\u003c` so that a value containing `</script>` can't end the script element early. Most server JSON helpers for HTML do this.

## Without the addon

```js
const json = document.querySelector('#__LUME_DATA__')?.textContent;
const store = state(json ? JSON.parse(json) : {});
```

## What you get

The page is readable before any JavaScript runs, and stays readable if it fails. Search engines see the server's HTML. Lume.js does no mismatch detection or reconciliation between the server HTML and the store.

---

<!-- lume:nav -->
**← Previous: [Cleanup](cleanup-and-dispose.md)** | **Next: [state()](../api/core/state.md) →**
<!-- /lume:nav -->
