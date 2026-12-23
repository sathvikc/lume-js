# Forms

Forms use the same `data-bind` attribute as everything else; on form controls it works both ways. There is no separate form API.

## Fields

```html
<form id="signup">
  <input data-bind="name">
  <input type="email" data-bind="email">
  <select data-bind="role">
    <option value="user">User</option>
    <option value="admin">Admin</option>
  </select>
  <label><input type="checkbox" data-bind="terms"> I accept the terms</label>
  <p data-bind="error"></p>
  <button data-disabled="sending">Sign up</button>
</form>
```

```js
import { state, bindDom } from 'lume-js';

const form = state({
  name: '',
  email: '',
  role: 'user',
  terms: false,
  error: '',
  sending: false,
});

bindDom(document.querySelector('#signup'), form);
```

[Two-way binding](two-way-binding.md) lists what each kind of control reads and writes, including radio buttons and number fields.

## Validation

Use `watch()` to check a field when it changes and write the message to another key. `{ immediate: false }` keeps an empty form from showing an error before anyone has typed:

```js
import { watch } from 'lume-js/addons';

watch(form, 'email', email => {
  form.error = email.includes('@') ? '' : 'Enter an email address.';
}, { immediate: false });
```

To check several fields together, use an `effect()` that reads them all.

## Submitting

Listen for `submit` as usual. The store already holds the current values:

```js
document.querySelector('#signup').addEventListener('submit', async event => {
  event.preventDefault();
  if (!form.terms) {
    form.error = 'Please accept the terms.';
    return;
  }
  form.sending = true;
  try {
    await fetch('/signup', {
      method: 'POST',
      body: JSON.stringify({ name: form.name, email: form.email, role: form.role }),
    });
  } finally {
    form.sending = false;
  }
});
```

## Disabled, read-only and required

`data-disabled` and `data-required` are built in. For `readonly`, add `formHandlers` (or `boolAttr('readonly')`) from `lume-js/handlers`:

```js
import { formHandlers } from 'lume-js/handlers';

bindDom(root, form, { handlers: formHandlers });
```

```html
<input data-bind="name" data-readonly="locked">
```

## Multiple selects

`data-bind` doesn't support `<select multiple>`, because it binds one value and a multiple select has several. Read `selectedOptions` in a `change` listener and write an array to the store yourself:

```js
select.addEventListener('change', () => {
  form.tags = [...select.selectedOptions].map(option => option.value);
});
```

## File inputs

Don't put `data-bind` on `<input type="file">`. A page isn't allowed to set a file input's value, so if the key already holds text, `bindDom()` throws an `InvalidStateError`. What it could read back is only a made-up path such as `C:\fakepath\photo.png`, not the file. Read `files` in a `change` listener instead:

```js
fileInput.addEventListener('change', () => {
  form.photo = fileInput.files[0] ?? null;
});
```

---

<!-- lume:nav -->
**← Previous: [Security](security.md)** | **Next: [Routing](routing.md) →**
<!-- /lume:nav -->
