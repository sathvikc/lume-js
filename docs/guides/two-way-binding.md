# Two-way binding

On a form control, `data-bind` works both ways: the control shows the store value, and typing writes back to the store. The element type decides which property is used. There is nothing to configure, and there's no separate `data-model` attribute ([why](../design/design-decisions.md#why-data-bind-only-not-data-model-or-data-text)).

| Element | Shows the value in | Writes back |
|---------|--------------------|-------------|
| `<input>` (text, email, search, date and other text-like types) | `value` | `value`, a string |
| `<input type="number">`, `<input type="range">` | `value` | `valueAsNumber`, a number |
| `<input type="checkbox">` | `checked` | `checked`, `true` or `false` |
| `<input type="radio">` | `checked`, when its `value` equals the store value | its `value`, a string |
| `<textarea>`, `<select>` | `value` | `value`, a string |
| Any other element | `textContent` | nothing (one way) |

Each of these binds a single value. `<select multiple>` and `<input type="file">` don't work with `data-bind`; [Forms](forms.md#multiple-selects) shows what to do instead.

Writes happen on the `input` event, which fires on every keystroke and on every change to a checkbox, radio button or select. `bindDom()` adds a single `input` listener to the root element rather than one per control.

## Text

```html
<input data-bind="username">
<input type="email" data-bind="email">
<textarea data-bind="bio"></textarea>
```

## Numbers

Number and range inputs write numbers, so `store.age` is `42`, not `'42'`. An empty number input writes `NaN`; check for it with `Number.isNaN()` if the field can be left blank.

```html
<input type="number" data-bind="age">
```

## Checkboxes

```html
<label><input type="checkbox" data-bind="agreed"> I agree</label>
```

`store.agreed` is `true` or `false`. For a group of checkboxes, give each one its own key in a nested store; the [design decisions](../design/design-decisions.md#why-nested-state-for-multiple-checkboxes-instead-of-arrays) explain why that is used instead of an array.

## Radio buttons

Bind every button in the group to the same key. The checked one is the one whose `value` matches:

```html
<label><input type="radio" name="size" value="sm" data-bind="size"> Small</label>
<label><input type="radio" name="size" value="md" data-bind="size"> Medium</label>
<label><input type="radio" name="size" value="lg" data-bind="size"> Large</label>
```

With `state({ size: 'md' })`, Medium starts checked. Values come back as strings, so with `value="2"` the store gets `'2'`.

## Selects

```html
<select data-bind="country">
  <option value="us">United States</option>
  <option value="gb">United Kingdom</option>
  <option value="jp">Japan</option>
</select>
```

## Paths

`<input data-bind="user.email">` writes to the store that `store.user` holds. Replace `store.user` with another store and, once that update has run, the field shows the new store's value and typing writes to it. While `store.user` is `null`, the field is empty and typing writes nowhere.

> Added in 2.5.0. In 2.4.0 and earlier the path is resolved once, when `bindDom()` runs, so the field keeps writing to the store that was there then.

Typing never writes to a key that starts with `$`, such as `$subscribe`: those keys are the store's own methods. A field bound to one shows its value but its input is ignored.

## One-way text

Any element that isn't a form control gets its `textContent` set from the store and never writes back:

```html
<h1 data-bind="title"></h1>
<p>Count: <span data-bind="count"></span></p>
```

To set an attribute such as `href` or `src`, use the [`stringAttr`](../api/handlers/stringAttr.md) handler. `contenteditable` elements are not bound both ways ([why](../design/design-decisions.md#why-no-two-way-binding-for-contenteditable)).

---

<!-- lume:nav -->
**← Previous: [Handlers](handlers.md)** | **Next: [Lists](lists.md) →**
<!-- /lume:nav -->
