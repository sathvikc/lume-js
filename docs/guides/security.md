# Security

Lume.js binds markup to state without running any code from the markup. This page lists what that guarantees, what it doesn't, and where you still need care.

## Attributes hold paths, not expressions

`data-bind="user.name"`, `data-hidden="loading"` and every handler attribute hold a path: dot-separated keys looked up on the store. Lume.js never passes attribute text to `eval`, `new Function` or an expression parser, and its source contains none of them.

That matters when markup comes from somewhere you don't fully control, such as a CMS, user content rendered on the server or a third-party widget. In libraries that evaluate expressions in attributes (`{{ }}`, `:attr="a + b"`, `x-on:click="…"`), injected markup can become injected code. Here, an injected `data-*` attribute can only point at state that already exists:

- it can read any key reachable from the store given to `bindDom()`, and show it in the element it sits on;
- a `data-bind` on an injected form control can write a string, number or boolean to such a key;
- `data-onclick` (from the optional `on()` handler) can attach a function that is already in the store as a listener. It can't create one.

So treat the HTML you pass to `bindDom()` as trusted, or keep sensitive values and functions out of the store that untrusted markup is bound to. `data-bind-scope` (added in 2.5.0) lets you give an embedded region its own, smaller store.

## Text is set as text

`data-bind` writes `textContent` (or `value` and `checked` on form controls), and so do `repeat()` template bindings. No binding writes `innerHTML`, so a store value such as `<img src=x onerror=…>` is shown as literal text.

HTML can only get in through code you write yourself: `render`, `create`, `update`, effects and handlers. If you build markup there, don't put data into it:

```js
// Unsafe: item.text becomes markup
el.innerHTML = `<span>${item.text}</span>`;

// Safe: fixed markup, data as text
el.innerHTML = '<span></span>';
el.querySelector('span').textContent = item.text;
```

## URL attributes are filtered

`stringAttr()`, including the string handlers in `htmlAttrs()`, removes the attribute instead of setting it when a URL attribute (`href`, `src`, `action`, `srcset`, `poster`, `formaction`, and since 2.5.0 also `data`) would get a `javascript:`, `vbscript:` or `data:text/html` value. It first strips the characters a browser ignores when it parses a URL, so `"\tjava\nscript:…"` and `" JaVaScRiPt:…"` are caught, while a relative URL such as `javascript-tutorial.html` is not.

Other `data:` URLs, including images and `data:image/svg+xml`, are allowed. Browsers load them in a separate origin, cut off from your page, so treat a user-supplied `data:` URL in `<object data>` like any other untrusted embed rather than relying on this filter.

`stringAttr()` also refuses names whose values the browser runs as code: event-handler attributes (`onclick`, `onerror`, any `on…` name in any case) and `srcdoc`. Calling `stringAttr('onclick')` throws, so a store value can never become an inline handler. Use `on()` for events.

`data-bind` sets properties and text, never URL attributes, so it can't produce a link. Other attributes set with `stringAttr()`, such as `title` and `alt`, are plain strings and are never parsed as URLs or HTML.

## Prototype pollution

Writes to `__proto__`, `constructor` and `prototype` on a store are dropped with a console warning, so `Object.assign(store, JSON.parse(untrusted))` can't change a store's prototype or reach `Object.prototype`. A store made from parsed JSON is safe as well: `JSON.parse` turns a `"__proto__"` key into an ordinary property, and `state()` leaves it that way.

A two-way field never writes to a `$` key, so `<input data-bind="$subscribe">`, for example from injected markup, can't replace a store's methods.

## Limits on runaway code

- At most 1000 subscribers per key. After that, `$subscribe` logs an error and returns a function that does nothing, so a subscription leak (subscribing in a loop without cleaning up) shows up as an error instead of growing memory.
- An effect or computed that keeps writing state it reads is stopped after 100 passes with a logged error, instead of freezing the page, including when the writes pass back and forth between stores.

## What Lume.js doesn't do

- It doesn't sanitize HTML. To show HTML from users, clean it with a sanitizing library before you write it yourself.
- It doesn't hide store values from other code on the page. Any script that can reach a store can read it.
- `persist()` saves state to `localStorage`, `sessionStorage` or the storage you give it, as plain JSON. Don't persist secrets or tokens. When it loads, it only assigns the keys it watches, never other keys found in storage.

## See also

- [stringAttr()](../api/handlers/stringAttr.md)
- [bindDom()](../api/core/bindDom.md) for paths and `data-bind-scope`
- [Why standards only](../design/design-decisions.md#why-standards-only)

---

<!-- lume:nav -->
**← Previous: [Lists](lists.md)** | **Next: [Forms](forms.md) →**
<!-- /lume:nav -->
