# Testing

Stores are plain objects and bindings use the real DOM, so tests need no special setup. Logic can be tested in Node; DOM tests need an environment with a DOM, such as jsdom, which Vitest can provide.

## State

```js
import { state } from 'lume-js/state';
import { test, expect } from 'vitest';

test('counts up', () => {
  const store = state({ count: 0 });
  store.count++;
  expect(store.count).toBe(1);
});
```

## Updates

Subscribers, effects and bindings run in a microtask after a write, so wait for it before you check the result:

```js
import { state, bindDom } from 'lume-js';
import { test, expect } from 'vitest';

test('updates the text', async () => {
  document.body.innerHTML = '<span data-bind="text"></span>';
  const store = state({ text: 'Hello' });
  bindDom(document.body, store);

  expect(document.querySelector('span').textContent).toBe('Hello');

  store.text = 'World';
  await Promise.resolve();

  expect(document.querySelector('span').textContent).toBe('World');
});
```

When an update sets off further updates (an effect that writes a key another effect reads), wait for a macrotask instead, with `await new Promise(resolve => setTimeout(resolve))`.

Or skip the waiting: subscribers, bindings and auto-tracked effects have run by the time `batch()` returns. Effects with an explicit dependency list still need the `await`.

```js
import { batch } from 'lume-js';

batch(() => { store.text = 'World'; });
expect(document.querySelector('span').textContent).toBe('World');
```

---

<!-- lume:nav -->
**← Previous: [Animations](animations.md)** | **Next: [Performance](performance.md) →**
<!-- /lume:nav -->
