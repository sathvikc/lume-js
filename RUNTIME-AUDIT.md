# Lume.js runtime audit and release recommendation

**Ship a 2.6.1 fix for live inputs first.** A field can show the shipping address while typing changes the billing address. Release the wrong-key fix as soon as it passes. Follow with the two independent reactivity fixes below. For **2.7.0**, let live bindings release event listeners when a page reuses a control. This helps pages with server-rendered forms without adding markup or a build step. Nothing here requires a major release.

I checked upstream [main at 1a48632](https://github.com/sathvikc/lume-js/commit/1a48632ee4a9b6989d59e7fe8c09c86e3b5771d8). The latest GitHub and npm release was [v2.6.0](https://github.com/sathvikc/lume-js/releases/tag/v2.6.0) at `f6508a225c7cdcaf78dfb4d53d36d995d1d132e7`. The three commits since then change only the Pages workflow.

## Release candidates in priority order

### 1. Make the current input binding the only writer · patch

[Live binding](src/addons/bindLive.js#L55-L107) already handles new fragments and updates displayed values after attribute changes. With `<input data-bind="billing">` under an otherwise empty root, run this in a module after page load.

```js
import { state } from 'lume-js'
import { bindLive } from 'lume-js/addons'

const s = state({ billing: 'A', shipping: 'B' })
const input = document.querySelector('input')
const stop = bindLive(document.body, s)
input.dataset.bind = 'shipping'
await Promise.resolve()
console.log(input.value) // B
input.value = 'edit'
input.dispatchEvent(new Event('input', { bubbles: true }))
console.log(s.billing, s.shipping) // edit B, expected A edit
stop()
```

Removing `data-bind` and waiting also left writes active. [The delegated listener](src/core/bindDom.js#L126-L140) reads a WeakMap. [The setter](src/core/bindDom.js#L184-L190) refreshes it only when the target object changes. Unsubscribing stops display updates but leaves that map entry intact.

**Done when** releasing a binding clears its input target, including on removal or an empty path. Test same-store renames, nested paths, null and replacement states, removal and reinsertion, and repeated swaps. Assert both keys after browser input. Keep the one root listener and the guard on `$` keys. Avoid allocating a new entry on every keystroke.

**Scope follow-up.** Moving an input into an existing `data-bind-scope` and binding the inner root made one edit reach both stores. The [move and island rules](docs/api/addons/bindLive.md) overlap here. Specify that a move retains bindings only within the same scope. Check the moved subtree in both directions, including a wrapper around the input, without rescanning the page. Watching changes to the scope attribute itself would be a separate feature.

### 2. Keep computed results intact when listeners fail · patch

```js
import { state, batch } from 'lume-js'
import { computed } from 'lume-js/addons'

const s = state({ n: 0 })
const total = computed(() => 2 * s.n)
total.subscribe(v => { if (v === 2) throw Error('display failed') })
total.subscribe(v => console.log(v))
batch(() => { s.n = 1 })
console.log(total.value)
```

The second subscriber saw `0`, then `undefined`. The cache also held `undefined`, even though the computation returned 2. [One catch covers calculation and delivery](src/addons/computed.js#L70-L97). A subscriber that removes itself also skips its next neighbor because delivery iterates a mutable array.

**Done when** a throwing listener is logged separately, the cache remains 2, and healthy listeners see 2 once regardless of registration order or self-removal. Preserve immediate delivery, `Object.is`, disposal, and recovery after an actual calculation error. Choose and test what happens if one listener removes another during delivery. A snapshot costs an allocation and can call removed listeners.

Separately, a subscriber reading `s.extra` during delivery made a subsequent change to `extra` rerun a calculation that only reads `n`. Measure this before changing tracking boundaries. Deferring callbacks to another microtask would change observable timing.

### 3. Keep stopped effects stopped · patch

```js
import { state, effect } from 'lume-js'
import { watch } from 'lume-js/addons'

const s = state({ n: 0 })
const stop = effect(() => console.log(s.n))
watch(s, 'n', n => { if (n === 1) stop() })
s.n = 1
await Promise.resolve()
s.n = 2
await Promise.resolve()
```

Observed `0, 1, 2`. Only `0` should run. [State queues the effect](src/core/state.js#L261-L266) before the watcher stops it. [Cleanup](src/core/effect.js#L104-L139) drops subscriptions, but the queued run reads the key and subscribes again.

**Done when** disposal blocks queued runs and any further dependency registration, including reads after a running effect stops itself. Test both orders of registration, ordinary writes, synchronous batches, nested effects and repeated disposal. Keep the guard local to automatic effects. Explicit dependencies already guard scheduled work.

### 4. Give live handlers a way to detach · recommended 2.7.0 feature

With `<button data-onclick="save">Save</button>`, removing the attribute still ran the old action on the next click, even after the observer ran.

```js
import { state } from 'lume-js'
import { bindLive } from 'lume-js/addons'
import { on } from 'lume-js/handlers'

const store = state({ save() { console.log('saved') } })
const button = document.querySelector('button')
const stop = bindLive(document.body, store, { handlers: [on('click')] })
button.removeAttribute('data-onclick')
await Promise.resolve()
button.click() // proposed behavior: no save
```

The current [handler contract](docs/api/core/handlers.md#rules-for-handlers) has no cleanup step. Add an optional live-only handler method such as `detach(el, bindingId)`. Give an opted-in handler the same identity when applying a binding so delayed cleanup cannot remove a newer listener. Use it in [on()](src/handlers/on.js) with the [native listener removal rules](https://dom.spec.whatwg.org/#dom-eventtarget-removeeventlistener). Keep existing two-argument handlers working, ignore their return values, and preserve [static bindDom cleanup](docs/api/handlers/on.md#cleanup). This adds bookkeeping for live handlers and requires a decision on ownership.

**Done when** removing, retargeting or stopping a binding releases only its own listener, including moves between two live roots in either observer order. Test unrelated attribute edits, repeated teardown, one failing cleanup, native button activation with Enter and Space, retained focus and updated `aria-expanded`. Keep generic component lifecycle machinery out of core.

### 5. Consider explicit computed composition only if a shared function falls short · defer

With `n` changing from 1 to 2, `double = computed(() => s.n * 2)` updated to 4. A second `computed(() => double.value + 1)` stayed at 3 and an effect reading only `double.value` ran once. [Only store reads are tracked](docs/api/addons/computed.md#using-the-value). This is a limitation independent of CDN packaging. Today use a shared function such as `const twice = () => s.n * 2` and `computed(() => twice() + 1)`.

A future minor could offer `double.map(n => n === undefined ? undefined : n + 1)` for expensive shared results. Require evidence that avoiding repeated work justifies another subscription and API. Specify error values, immediate delivery, equality, batch timing, and disposal of either end before shipping. Making every `.value` read reactive would change existing effects and needs major-version review.

## Checks that constrain the release

- **Scheduling.** Proxy writes coalesce per store. A cross-store batch produced one automatic rerun. Explicit dependencies ran later in a microtask. With `immediate: false`, a watch on writes 1 → 4 → 2 received just `(2, 1)`. The earlier clamp fix still produced 20 after writing 50 and clamping to 10.
- **Lists.** Keyed template reorder preserved focus, selection range, item text and the selected class under an outer live binding. Teardown kept the template. A two-item computed list called `render` four times on mount but created only two rows. [Immediate subscription plus unconditional initial render](src/addons/repeat.js#L593-L605) duplicates work. Skip the fallback only if subscription already emitted synchronously. Keep it for lazy sources. The complexity gate exempts `updateList` (22) and the file's maintainability index (44.9). Keep new logic outside that loop.
- **Distribution.** Tested source entries, a locally packed npm consumer and downloaded [pinned CDN files](https://cdn.jsdelivr.net/npm/lume-js@2.6.0/dist/). All four minified modules and the global file matched the build byte for byte. npm shares state across entries. The minified index and addons tracked correctly together. Mixing the separate minified state kernel with addons still splits tracking [by design](docs/guides/installation.md#using-more-than-one-entry-point). The global build omits `bindLive`, as [its own API page](docs/api/addons/bindLive.md#notes) explains. The installation guide still calls the global build complete and omits `bindLive` from the addons table. Strict NodeNext consumers compiled across all four entries and the state entry alone without DOM types.
- **Release gates.** On Node 24.22.3, 570 Vitest tests passed with 100% on all four coverage measures. Lint, complexity, size, types, docs checks and 28 Playwright tests passed. Browser checks used system Chromium 156 and locally served files. Older engines, screen readers and production CDN delivery in a browser remain unverified. Remaining gzip bytes were 111 for index, 106 global, 347 addons, 353 state and 742 handlers. Measure each fix separately and together. Keep ES2020, no consumer build step and the existing budgets. Require regression cases, changelog, and the [repository's API, declaration and decision updates](AGENTS.md) for new semantics.
