# hydrateState()

Reads a page's initial state from JSON that the server put in the HTML.

```ts
function hydrateState(
  selector?: string,
  validate?: (data: unknown) => boolean
): object

// TypeScript: name your state's type to keep its keys (since 2.7.0)
function hydrateState<T extends object>(
  selector?: string,
  validate?: (data: unknown) => boolean
): Partial<T>
```

```js
import { hydrateState } from 'lume-js/addons';
```

## Parameters

- `selector`: a CSS selector for the element that holds the JSON. Default `'#__LUME_DATA__'`.
- `validate`: optional. Receives the parsed data; return `false` to reject it.

## Returns

The parsed JSON, or `{}` when:

- `document` doesn't exist (Node, workers) or nothing matches the selector,
- the element isn't a `<script type="application/json">`,
- the JSON doesn't parse,
- `validate` returns `false`.

The element check means that another element with the same `id`, for example one added by user content, isn't read as data. `querySelector()` returns the first match, though, so if such an element comes before your script, `hydrateState()` returns `{}`. Put the data script before any user content.

## Example

The server writes the data into the page:

```html
<script id="__LUME_DATA__" type="application/json">
  {"title": "Welcome", "user": "Ada", "count": 42}
</script>
```

The page's script starts from it:

```js
import { state, bindDom } from 'lume-js';
import { hydrateState } from 'lume-js/addons';

const store = state({
  title: '',
  user: null,
  count: 0,
  ...hydrateState(),
});

bindDom(document.body, store);
```

Spreading the result over defaults keeps every key in the store even if the data is missing, since `hydrateState()` returns `{}` rather than throwing.

`hydrateState()` returns whatever JSON the element holds, including an array or a number. `state()` only takes plain objects, so check the shape with `validate` if the data could be anything else:

```js
const data = hydrateState('#__LUME_DATA__', d =>
  d !== null && typeof d === 'object' && !Array.isArray(d)
);
```

Use different selectors for more than one block on a page:

```js
const sidebar = state(hydrateState('#sidebar-data'));
const cart = state(hydrateState('#cart-data'));
```

On the server, escape `<` in the JSON (as `\u003c`) so that a value containing `</script>` can't end the element early. Most server JSON helpers for HTML have an option for this.

## TypeScript

Called without a type, `hydrateState()` returns `object`. Name your state's type to keep its keys; the result is `Partial`, because any key can be missing from the page:

```ts
interface Page { title: string; count: number }

const store = state({ title: '', count: 0, ...hydrateState<Page>() });
store.count.toFixed(); // number
```

The type is a promise about the data, not a check. Use `validate` when the JSON could have another shape.

## See also

- [Server rendering and hydration](../../guides/ssr-hydration.md)
- [persist()](persist.md)
- [state()](../core/state.md)

---

<!-- lume:nav -->
**← Previous: [createCleanupGroup()](createCleanupGroup.md)** | **Next: [createDebugPlugin() and debug](debug.md) →**
<!-- /lume:nav -->
