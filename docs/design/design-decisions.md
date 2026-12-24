# Design Decisions

This document explains **why** Lume.js is designed the way it is. If you have suggestions for improvements, please open an issue with your reasoning!

---

## Core Philosophy

### Why "Standards-Only"?

**Decision:** Use only `data-*` attributes and standard JavaScript APIs.

**Reasoning:**
- HTML validators accept `data-*` attributes (HTML5 standard)
- Screen readers and accessibility tools work without special configuration
- No learning curve for HTML structure
- Works in environments where custom directives would break (WordPress, Shopify, email templates)
- Future-proof - won't break when framework trends change

**Alternatives considered:**
- ❌ Custom directives like `x-bind`, `v-model` → Breaks validation, harder accessibility
- ❌ JSX/Template literals → Requires build step, breaks progressive enhancement

---

## API Design

### Why Only Objects in State (Not Primitives)?

**Decision:** `state()` only accepts objects, not primitives.

```javascript
// ✅ Correct
const store = state({ count: 0 });

// ❌ Won't work
const count = state(0);  // Error: Must pass an object
```

**Reasoning:**
1. **Proxy limitation:** JavaScript Proxies can only wrap objects, not primitives
2. **Consistency:** All state uses the same API (dot notation)
3. **Namespace benefits:** `store.count` is clearer than generic `value`
4. **Multiple properties:** Objects naturally group related state
5. **Extensibility:** Easy to add more properties later

**Why this doesn't limit applications:**

```javascript
// ✅ Single value? Just use one property
const timer = state({ seconds: 0 });

// ✅ Boolean flag? Same pattern
const ui = state({ isOpen: false });

// ✅ Multiple related values? Natural grouping
const auth = state({ 
  user: null, 
  token: '', 
  isLoggedIn: false 
});

// ✅ Need multiple stores? Create multiple objects
const counter = state({ count: 0 });
const todos = state({ items: [], filter: 'all' });
```

**Alternatives considered:**
- ❌ Support both primitives and objects → Inconsistent API, confusing edge cases
- ❌ Use getter/setter functions → Verbose, doesn't match natural property access

**Tradeoff:** Slight verbosity (wrapping in object) for consistency and clarity.

---

### Why Nested State Must Be Explicitly Wrapped?

**Decision:** Require explicit `state()` wrapping for nested objects.

```javascript
// ✅ Required
const store = state({
  user: state({ name: 'Alice' })  // Must wrap
});

// ❌ Won't work reactively
const store = state({
  user: { name: 'Alice' }  // Plain object, not reactive
});
```

**Reasoning:**
- **Explicit opt-in:** Clear which objects are reactive vs plain data
- **Performance:** Don't auto-wrap everything (could be expensive for large objects)
- **Predictability:** No magic - you control what's reactive
- **Clear ownership:** Each `state()` manages its own listeners and batching
- **Easier debugging:** Stack traces show exactly where reactivity was added

**Alternatives considered:**
- ❌ Auto-wrap nested objects → Hidden performance cost, unclear ownership
- ❌ Deep reactivity by default → Vue 3 moved away from this for performance reasons

**Tradeoff:** Slight verbosity for better explicitness and performance.

---

### Why Microtask Batching Instead of Synchronous Updates?

**Decision:** Batch updates in microtasks (per-state).

```javascript
store.count = 1;
store.count = 2;
store.count = 3;
// DOM updates ONCE with value 3 (after microtask)
```

**Reasoning:**
- **Performance:** Prevents excessive DOM updates (3 writes → 1 render)
- **Consistency:** All effects see the final state, not intermediate values
- **Standard behavior:** Matches Promise timing, feels natural to JS developers
- **Deduplication:** Multiple property changes trigger effects once

**Alternatives considered:**
- ❌ Synchronous updates → Too many DOM writes, poor performance
- ❌ RequestAnimationFrame → Delays updates unnecessarily, feels sluggish
- ❌ Global scheduler → Complex, harder to reason about cross-state timing

**Tradeoff:** Slight delay (1 microtask) for much better performance.

---

### Why Per-State Batching Instead of Global Scheduler?

**Decision:** Each `state()` object maintains its own microtask flush.

**Reasoning:**
- **Simplicity:** No global state to manage or debug
- **Isolation:** One state's batching doesn't affect another
- **Easier testing:** Can test each state independently
- **Predictable:** Clear execution order within each state
- **Minimal:** Aligns with "no framework tax" philosophy

**Alternatives considered:**
- ❌ Global scheduler (like Vue/React) → More complex, harder to test, tighter coupling

**Tradeoff:** Effects depending on multiple states may run multiple times (acceptable as the *default*; see `batch()` below for the explicit, opt-in way to group writes across stores).

**Amended (2026-12-23):** Isolation let a loop escape the flush cap. When two stores' effects keep writing each other, each store's microtask flush runs one pass and schedules the other's, so neither count ever passes 100 and the microtask chain never ends: no error, timers never run, the page freezes. A flush scheduled while another store's flush is running now starts its count at that flush's pass (one module-level number, reset to zero when each flush ends; microtask flushes never nest), so a cross-store loop meets the same cap and message. Stores still flush on their own; only the loop count is shared along a chain. Alternatives considered: a time or depth limit across all microtasks (cannot tell a loop from unrelated work queued in the same tick), and a per-effect re-run count (misses loops made of subscribers). Tradeoff: one module-level variable and one per-store variable in the kernel, 16 gz bytes in core; a chain of more than 100 distinct stores each scheduling the next would now be stopped, which ordinary code does not do.

---

### Why `batch()` Is Part of the Kernel (v2.3)

**Decision:** Ship a synchronous, opt-in `batch(fn)` in core (`lume-js` and `lume-js/state`), implemented in `core/batch.js` behind a single seam in `state.js`.

```javascript
import { state, effect, batch } from 'lume-js';

batch(() => {
  cart.items = [...cart.items, item];
  totals.sum += item.price;
});
// effects reading both stores ran exactly ONCE, synchronously
```

**Reasoning:**
- **The per-state tradeoff stayed, but gained an escape hatch.** Per-state microtask batching remains the default and is unchanged. `batch()` is lexical and opt-in — nothing changes unless you call it.
- **Scheduling is core semantics, not an extension.** Plugins extend what happens *around* reads/writes; handlers extend what attributes *mean*; `withReadObserver` extends how reads are *observed*. Batching changes *when the engine runs* — it lives inside the write path, which is why it cannot be a plugin (a plugin cannot un-queue a scheduled microtask, flush synchronously, or dedupe private effect queues). Every peer library (Solid, Svelte, Vue, MobX, Preact Signals) reached the same conclusion: `batch` is core, never a plugin.
- **The universal audience wants it most.** Tests, servers, and CLI code benefit from the synchronous flush (`batch(() => {...}); assert(...)`) even more than browsers do.
- **Measured cost:** +0.37 KB gz on the kernel (1.08 → 1.45 KB).

**Alternatives considered:**
- ❌ Global pluggable scheduler (`setScheduler`) → last-writer-wins global, import-order coupling, conflicts with `sideEffects: false`; explored and rejected on `feature/pluggable-scheduler`
- ❌ Batch as a `withPlugins` plugin → plugins sit outside the write scheduler; cannot deliver synchronous flush or cross-store dedupe
- ❌ Per-store opt-in (`state(obj, { scheduler })`) → viral: every `state()` call site must participate or batching silently has holes
- ❌ `globalThis` symbol channel → implicit global coupling; violates "explicit over magic"

**Keeping batch optional later (decided, not built):** `state.js` touches batching through exactly one seam — `enqueueIfBatching(handle)` — and `batch.js` never imports `state.js`. If a batch-free kernel is ever wanted, either a `state-lite` artifact (hook compiled out at build time) or a per-store scheduler option can be added **without breaking changes**. We deliberately did not build this now.

**Tradeoff:** Every `lume-js/state` consumer carries ~0.37 KB of batch even if unused, in exchange for zero configuration and one consistent mental model.

---

---

### Why `$subscribe()` Calls Immediately?

**Decision:** `$subscribe(key, fn)` calls `fn` with the current value immediately.

```javascript
store.count = 5;
store.$subscribe('count', val => {
  console.log(val); // Logs 5 immediately (synchronous)
});
```

**Reasoning:**
- **Consistency:** Ensures subscriber always has the current value
- **Initialization:** Sets up DOM/UI state on first call
- **Standard pattern:** Matches RxJS `.subscribe()`, Svelte stores
- **Prevents bugs:** No "forgot to initialize" issues

**Alternatives considered:**
- ❌ Only notify on changes → Forces manual initialization, easy to forget
- ❌ Batched initial call → Delay feels broken for setup code

**Tradeoff:** Subscribers must handle being called immediately (usually what you want anyway).

---

### Why Auto-Ready `bindDom()` by Default?

**Decision:** `bindDom()` automatically waits for DOMContentLoaded if needed.

```javascript
// Works anywhere - no timing issues!
bindDom(document.body, store);
```

**Reasoning:**
- **Zero friction:** "Just works" without thinking about timing
- **Fewer bugs:** Eliminates entire class of "DOM not ready" errors
- **Better DX:** New users don't hit timing issues immediately
- **Standards-based:** Uses native `DOMContentLoaded` event
- **Opt-out available:** `{ immediate: true }` for edge cases

**Alternatives considered:**
- ❌ Require manual `DOMContentLoaded` → Worse DX, common pitfall
- ❌ Add `onMount()` helper → Extra API surface, feels like framework lifecycle hooks

**Tradeoff:** Tiny overhead checking `document.readyState` (negligible).

---

### Why No Built-in Event Handling (`@click` style)?

**Decision:** Use standard `addEventListener()`, not custom event attributes.

```javascript
// ✅ Lume.js approach
document.getElementById('btn').addEventListener('click', () => {
  store.count++;
});
```

```html
<!-- ❌ NOT supported (Alpine/Vue style) -->
<button @click="count++">Increment</button>
```

**Reasoning:**
- **Standards-only:** `addEventListener()` is the standard way
- **No custom syntax:** Keeps HTML validator-friendly
- **Flexibility:** Use event delegation, capture phase, passive listeners, etc.
- **Familiarity:** Everyone knows `addEventListener()`
- **Separation of concerns:** HTML stays declarative, JS handles logic

**Alternatives considered:**
- ❌ Custom `@click` or `on:click` → Breaks standards-only philosophy
- ❌ Inline handlers `onclick="..."` → Poor separation, XSS risks

**Tradeoff:** Slightly more verbose, but keeps everything standards-compliant.

#### Amendment (v2.3): the opt-in `on()` handler

**Decision:** The rejection above targets *custom syntax* (`@click`, `on:click`) and *inline code* (`onclick="count++"`). The opt-in `on()` handler is neither, and is now allowed:

```html
<button data-onclick="addTodo">Add</button>
```

```javascript
import { on } from 'lume-js/handlers';
const store = state({ addTodo() { ... } });
bindDom(root, store, { handlers: [on('click')] });
```

**Why this passes the original reasoning:**
- **Standards-only:** `data-on*` is a valid `data-*` attribute — no custom syntax.
- **No code in HTML:** the attribute references a *state key holding a function*, exactly as `data-bind` references a state key holding data. No expressions, no eval — an injected attribute can only point at functions already in reachable state (same trust model as `data-bind`).
- **Separation of concerns preserved:** logic lives in JS (the function in state); HTML only declares the wiring — the same relationship `data-bind` established for data.
- **Opt-in handler:** zero bytes and zero behavior unless imported and passed to `bindDom` — consistent with the handler-system decision.

`addEventListener()` remains the documented default; `on()` is the declarative option for state-driven apps (and makes handlers runtime-swappable by assignment).

---

### Why No Conditional Rendering (`v-if`, `x-if`)?

**Decision:** Use standard JavaScript for conditionals, not template directives.

```javascript
// ✅ Lume.js approach
store.$subscribe('isLoggedIn', (value) => {
  document.querySelector('.user-menu').style.display = 
    value ? 'block' : 'none';
});
```

```html
<!-- ❌ NOT supported (Vue/Alpine style) -->
<div v-if="isLoggedIn">Welcome back!</div>
```

**Reasoning:**
- **Standards-only:** No custom template syntax needed
- **Full control:** Use any DOM manipulation method you prefer
- **Simple mental model:** "Just JavaScript" - no special rules
- **Integration:** Works with any DOM library (jQuery, GSAP, etc.)

**Alternatives (user can choose):**
```javascript
// Option 1: Display toggle
el.style.display = condition ? 'block' : 'none';

// Option 2: Add/remove from DOM
if (condition) {
  parent.appendChild(el);
} else {
  el.remove();
}

// Option 3: Use classes
el.classList.toggle('hidden', !condition);
```

**Tradeoff:** More manual, but gives complete flexibility and stays standards-compliant.

---

### Why No Loop Rendering in Core (`v-for`, `x-for`)?

**Decision:** Core uses standard JavaScript for loops; `repeat()` helper planned as optional addon.

```javascript
// ✅ Core approach - pure JavaScript
store.$subscribe('items', (items) => {
  const container = document.querySelector('.list');
  container.innerHTML = items.map(item => `
    <li>${item.name}</li>
  `).join('');
});
```

```javascript
// ✅ Future addon approach
import { repeat } from 'lume-js/addons';

repeat(container, store, 'items', {
  key: item => item.id,
  create: (item, el) => { el.textContent = item.name; },
  update: (item, el) => { el.textContent = item.name; }
});
```

```html
<!-- ❌ NOT supported - custom template syntax -->
<li v-for="item in items">{{ item.name }}</li>
```

**Reasoning:**
- **Core minimalism:** Most users can write their own loops easily
- **Standards-only in core:** No custom syntax required
- **Flexibility:** Users choose their strategy (innerHTML vs createElement)
- **Addon for convenience:** `repeat()` helper for common use case
- **No lock-in:** If repeat() doesn't fit, just use JavaScript

**Alternatives (user can choose):**
```javascript
// Option 1: Template literals (simple)
container.innerHTML = items.map(i => `<li>${i.name}</li>`).join('');

// Option 2: createElement (more control)
items.forEach(item => {
  const li = document.createElement('li');
  li.textContent = item.name;
  container.appendChild(li);
});

// Option 3: Template element (reusable)
const template = document.querySelector('#item-template');
items.forEach(item => {
  const clone = template.content.cloneNode(true);
  clone.querySelector('.name').textContent = item.name;
  container.appendChild(clone);
});
```

**Current Status (v2.3):** The `repeat` addon is stable, with keyed reconciliation, `create`/`update` separation, focus/scroll preservation — and a declarative **template mode** (below).

```javascript
import { repeat } from 'lume-js/addons';

// ⚠️ IMPORTANT: Arrays must be updated immutably!
// store.items.push(newItem);       // ❌ Won't trigger update
// store.items = [...store.items, newItem]; // ✅ Triggers update

repeat(container, store, 'items', {
  key: item => item.id,
  create: (item, el) => {
    el.innerHTML = '<span class="name"></span>';
  },
  update: (item, el) => {
    el.querySelector('.name').textContent = item.name;
  }
});
```

**Why Immutable Updates?**
- **Performance:** Checking reference equality (`oldArray === newArray`) is instant.
- **Simplicity:** No need to monkey-patch `Array.prototype.push` or use expensive Proxies on arrays.
- **Predictability:** Explicit updates mean explicit renders.

**Tradeoff:** Users must learn to use spread syntax (`[...items, new]`) instead of `push()`.

### Why `repeat()` Gained a Template Mode (v2.3)

**Decision:** `repeat()` accepts `template: true | selector | HTMLTemplateElement`; the template's single root is cloned per item and its `data-bind` paths bind against **each item** (`"name"`, `"user.city"`, `"$item"`, `"$index"`).

```html
<ul id="list">
  <template>
    <li><strong data-bind="name"></strong></li>
  </template>
</ul>
```

```javascript
repeat('#list', store, 'people', { key: p => p.id, template: true });
```

**Reasoning:**
- **It automates this document's own recommendation.** "Option 3: Template element" above was already the documented user-land pattern — template mode is that exact pattern with the cloning, caching, and re-binding handled.
- **Standards-only:** `<template>` is the platform's templating primitive; `data-bind` is the attribute users already know. No expressions, no custom syntax — paths only.
- **Attacks the verbosity problem** (VISION.md's hardest open problem): list rows no longer require imperative `createElement`/`innerHTML` code.
- **Value semantics shared with core:** template bindings call `bindDom`'s own `applyBindValue`, so item bindings and store bindings can never drift.

**Boundaries (deliberate):**
- One-way snapshot bindings — items are plain objects, not stores. Two-way per-row binding would require per-item stores, conflicting with "explicit nested states".
- `render` is ignored (with a warning) in template mode; `create`/`update` compose on top.
- Exactly one root element per template, enforced with a clear error.

**Tradeoff:** `data-bind` inside a repeat template resolves against the item rather than the store — context-dependent meaning for one attribute, consistent with `data-bind`'s existing context-awareness (input vs span).

**Amended (2026-12):** Because those attributes look like ordinary bindings, a `bindDom()` on an outer root that ran after `repeat()` (a module script, or `DOMContentLoaded`) bound the rows to the store and showed store values instead of item values; `bindLive()` hit the same thing on every update. Template mode now marks the container with `data-bind-scope`; it stays after cleanup, since removing only a mark `repeat()` added would put `lume.global.js` past its 8 KB budget and the emptied container has nothing left to bind. `repeat()` empties its container on every render except the source template, so nothing else in it was relying on the outer binding.


### Why Selection Is a `repeat()` Option (2026-10)

**Decision:** `repeat(..., { select: { key, className?, store? } })` subscribes once to a state key holding the selected item's key, and on change removes the class from the previously selected row and adds it to the new one, looked up through `repeat()`'s key-to-element map.

**Reasoning:**
- "Highlight the selected row" is the canonical single-row update, and VISION.md lists "List update (1 in 1000)" as Lume's largest performance gap. Without help it is O(n): every row re-checks `selected === item.id` in `update`, or the user writes the bookkeeping by hand. With the option it is two `classList` calls regardless of list size (asserted in tests with a MutationObserver over 1,000 rows).
- The key-to-element map lives inside `repeat()`, and addons cannot import addons, so a separate `selection()` addon would have to rebuild that map from the DOM.
- It is a class toggle, which is how lists already express state in CSS, not a new rendering concept.

**Alternatives considered:**
- ❌ A standalone `selection()` addon → cannot reach the map without an addon-to-addon import or a DOM scan per change.
- ❌ Synchronous "direct observers" bypassing batching (Gea's approach) → special-cases the benchmark and breaks the flush guarantees.
- ❌ A generic `relational: [{ key, className }]` list → more API for a pattern that appears once per list in practice.

**Tradeoff:** One option on an already large function, and one `===` per rendered row so the selected row survives a `render` that rewrites `className`. +0.09 KB gz on the global bundle, which leaves it ~0.07 KB under its 8 KB budget.

---

### Why `create` + `update` Instead of Just `render`?

**Problem:** A single `render` function forces users to guard one-time setup:

```javascript
render: (item, el) => {
  if (!el.dataset.bound) {
    el.innerHTML = '...';  // DOM setup
    el.addEventListener('click', ...);  // Event listeners
    el.dataset.bound = 'true';
  }
  el.textContent = item.name;  // Data binding
}
```

**Decision:** Explicit separation with `create` and `update` callbacks.

```javascript
create: (item, el) => {
  el.innerHTML = '...';  // Once
  el.addEventListener('click', ...);  // Once
},
update: (item, el) => {
  el.textContent = item.name;  // Every render
}
```

**Benefits:**
- Cleaner code without guards
- Event listeners attached exactly once
- Clear intent: structure vs data

### Why Check Both Reference AND Index for Update Skip?

**Problem:** If only checking item reference, reordered items don't update:

```javascript
// Items: [Alice, Bob] → [Bob, Alice]
// Same references, different indices
// Index-dependent rendering (e.g., "Item #1") would be wrong
```

**Decision:** Skip `update` only when both reference AND index unchanged.

```javascript
if (prevItem !== item || prevIndex !== i) {
  update(item, el, i, { isFirstRender });
}
```

**Tradeoff:** Slightly more overhead, but correct behavior for index-dependent renders.

## Binding Patterns

### Why Nested State for Multiple Checkboxes Instead of Arrays?

**Decision:** Recommend nested state objects over array bindings for multiple checkboxes.

```javascript
// ✅ Recommended
const store = state({
  tags: state({
    javascript: true,
    python: false
  })
});
```

```html
<input type="checkbox" data-bind="tags.javascript">
<input type="checkbox" data-bind="tags.python">
```

**Why not array bindings?**

Array bindings like `store.tags = ['javascript', 'python']` would require:

1. **DOM scanning complexity:**
   - Scan all checkboxes to find which share the same binding path
   - Group them by `data-bind` attribute
   - Track which are checked/unchecked

2. **Ambiguous two-way sync:**
   - When unchecked: remove from array or set to empty?
   - When checked: append to array or set index?
   - What if user reorders checkboxes?

3. **Dynamic checkbox problems:**
   - Adding/removing checkboxes requires re-scanning DOM
   - Which checkbox "owns" which array index?
   - How to handle cleanup when checkbox is removed?

4. **Performance:**
   - Every checkbox update would trigger array mutation
   - Array mutations are harder to optimize than object property sets

**Nested state benefits:**
- ✅ Each checkbox has a clear, independent state path
- ✅ Easy to validate individual checkboxes
- ✅ Works naturally with Lume's property-based reactivity
- ✅ Simpler cleanup (each binding is independent)
- ✅ Better TypeScript support

**Alternatives considered:**
- ❌ Array bindings → Too complex for minimal library, edge cases proliferate
- ❌ Custom `data-array` attribute → Custom syntax breaks standards-only philosophy

**Tradeoff:** Slightly more verbose state structure for much simpler implementation and better explicitness.

**Future consideration:** Could add array binding support in v2.0+ if there's strong demand and a clean solution emerges.

---

### Why No Two-Way Binding for `contenteditable`?

**Decision:** Only support `data-bind` on standard form inputs, not `contenteditable`.

**Reasoning:**
- **Complexity:** `contenteditable` has inconsistent browser behavior
- **Cursor position:** Updating innerHTML loses cursor position
- **Security:** XSS risks if binding user input directly to innerHTML
- **Standards focus:** `contenteditable` isn't a standard form input
- **Workaround exists:** Use manual subscriptions for control

**Alternatives considered:**
- ❌ Add `contenteditable` support → Security risks, cursor issues, scope creep

**Workaround:**
```javascript
store.$subscribe('text', (value) => {
  const el = document.querySelector('[contenteditable]');
  if (el.textContent !== value) {
    el.textContent = value; // Note: Loses cursor position
  }
});
```

**Future consideration:** Could add with proper cursor position handling if there's demand.

---

### Why `data-bind` Only (Not `data-model` or `data-text`)?

**Decision:** Single attribute `data-bind` for both one-way and two-way binding.

```html
<!-- One attribute for everything -->
<span data-bind="count"></span>
<input data-bind="name">
```

**Reasoning:**
- **Simplicity:** One concept to learn
- **Context-aware:** Behavior changes based on element type (span vs input)
- **Less typing:** Shorter HTML
- **Consistent:** Same pattern everywhere

**Alternatives considered:**
- ❌ Separate `data-model`, `data-text`, `data-value` → More API surface
- ❌ Directionality flags `data-bind.one-way` → Custom syntax

**Tradeoff:** Slightly less explicit, but much simpler API.

---

### Why Path Bindings Follow Object Replacement (2026-10)

**Decision:** A binding with a dotted path (`data-bind="user.name"`, and every handler attribute) subscribes along the whole path. Each intermediate key gets its own `$subscribe`; when it changes, everything below it is unsubscribed and re-linked to the new value. Plain objects and arrays in the middle of a path are stepped through once without subscribing (they cannot notify), exactly as before; only the object holding the last key must be a `state()`. A null/undefined intermediate renders `undefined` and waits without a warning; a missing key, a primitive, or a last key on a plain object warns. Single-key paths stay one `$subscribe`. Elements are still matched once when `bindDom()` runs.

**Reasoning:**
- Async data is the normal case: `user: null` at bind time, then `store.user = state({...})` after a fetch. Resolving the path once at bind time attached the binding to whatever object existed then. Reproduced four failures: a replaced user kept showing the old name, typing wrote into the old object, mutating the old object still updated the DOM, and a path that started at `null` never activated.
- `$subscribe` already fires immediately with the current value, so a chain of them builds itself at bind time and rebuilds on change with no new kernel API, and cleanup is just the unsubscribes.
- One path semantics for `data-bind` and all handlers: they share the same resolver, and two behaviors would be a trap.

**Alternatives considered:**
- ❌ Keep bind-time resolution and document it → the failures above are silent and hit the most common async pattern.
- ❌ Re-scan or MutationObserver on change → global machinery for a problem that is local to one path, and still blind to which object a write should go to.
- ❌ Auto-wrap nested objects so paths always resolve → contradicts "Why Nested State Must Be Explicitly Wrapped?".

**Tradeoff:** Nested paths hold one extra subscription per reactive intermediate key per element. A plain object in the middle of a path is still a static step, so replacing *its* contents in place is not seen (unchanged from bind-time resolution). Flat paths gain one closure call per update, and two-way inputs a WeakMap lookup. A `null` intermediate no longer warns at bind time; a missing key still does, so typos stay visible. +0.04 KB gz on the `index` entry.

---

### Why `data-bind-scope` Marks Nested Roots (2026-10)

**Decision:** An element carrying `data-bind-scope` is a boundary: `bindDom()` skips every element whose nearest scope ancestor sits inside its root (and is not the root). The scope element's own attributes are not affected, so the outer store can still bind them.

**Reasoning:**
- `bindDom(root)` uses `root.querySelectorAll()`, which reaches into regions bound to other stores. Reproduced with a page store `A` and an inner widget store `B`: typing into the widget's `<input data-bind="query">` wrote `query` into both stores, and `A` gained a stray key. Islands inside a page-level binding are a core Lume use case (WordPress/Shopify widgets).
- Skipping at bind time means the outer root never registers those elements, so its delegated `input` listener cannot write to them either. No new runtime machinery.
- Covering descendants but not the scope element itself lets a page show or hide a widget with ordinary attributes on the widget's container, and nothing binds twice: `bindDom()` never binds its own root element.

**Alternatives considered:**
- ❌ Automatic: `bindDom()` marks its root so others skip it → depends on call order. If the outer root is bound first, it has already claimed the inner elements, and the result changes with script load order.
- ❌ A `bindDom()` option listing excluded selectors → puts layout knowledge in JavaScript far from the markup it describes; the attribute is visible where the boundary is.
- ❌ Reusing an existing attribute (`data-bind` on the container) → overloads a binding attribute with a structural meaning.

**Tradeoff:** One `closest()` lookup per matched element at bind time (bindings resolve once, so there is no per-update cost). Authors must remember the attribute; the API page and AGENT_GUIDE call out the double-write symptom it prevents.

---

### Why Late Binding Is a `bindLive()` Addon (2026-12)

**Decision:** `bindLive(root, store, options)` in `lume-js/addons` is `bindDom()` for HTML that changes after load. It binds what is under `root`, then one `MutationObserver` on `root` (child list, subtree, and only the binding attributes) binds added elements against the store's current values, removes the bindings of elements that leave `root`, and rebinds an element whose binding attribute changes. An element moved within `root` keeps its bindings. It takes `bindDom()`'s signature and options and follows its rules: `root` is never bound, and `data-bind-scope` regions are skipped. It is opt-in by calling it instead of `bindDom()`; `bindDom()` itself is unchanged. Both bind through one internal binder (`createBinder` in `core/bindDom.js`). `bindLive()` is left out of `lume.global.js` for now (see Tradeoff).

**Reasoning:**
- htmx, Turbo, `fetch()` plus `innerHTML` and Astro server islands all swap HTML after load. With `bindDom()` the new elements stay unbound, and the swapped-out ones stay subscribed until someone calls the cleanup (the documented gotcha in the `bindDom` API page). Stimulus, Alpine and htmx itself pick up new DOM; this was lume's largest gap for server-driven pages.
- The store lives outside the DOM, so a swapped-in fragment can be bound to current values at any time. Late binding needs no new kernel API, only a way to bind one element at a time and undo it.
- An addon keeps the core budget: the `lume-js` entry had 0.10 KB left, and pages that never swap HTML pay nothing.
- Per-element bookkeeping (a `Map` from element to its cleanups) gives the three behaviours that matter for swaps: no double binding when a parent and its children arrive in the same tick, cleanup for every removed element including ones bound at start, and no churn when a node is only moved (`repeat()` reorders, morphing). Removal is decided by `root.contains()` when the records are read, which is why a move is not a removal.
- Watching the binding attributes is cheap with `attributeFilter`, and without it a morph swap (Idiomorph, htmx 4 morph swaps, Turbo morphing), which keeps elements and patches their attributes, would silently keep showing the old key.
- Records are handled in the observer's microtask, so bindings land before the browser paints, with no polling and no rescans.
- `data-bind` text updates write the element's existing text node (`node.data`) instead of setting `textContent`, which replaced the node on every update. Replacing it made each render a child-list change, so the observer saw every update lume made itself: 100 writes to 900 bound elements took 133 ms under `bindLive()` against 24 ms in place. The change helps plain `bindDom()` pages too: the same writes take 13 ms instead of 25 ms with no observer, and 14 ms instead of 90 ms when any other `MutationObserver` (htmx, an extension) watches the page. An empty value still goes through `textContent`, so the element ends up `:empty`.

**Alternatives considered:**
- ❌ A `bindDom()` option (`spaMode`, `live: true`), as VISION planned → every `bindDom()` user downloads the observer code; the `lume-js` entry has no room for it.
- ❌ Automatic: `bindDom()` always observes → a global behaviour change, an observer on every root, and "explicit over magic".
- ❌ Rebind the whole root on any change → loses focus and input state, re-subscribes everything, and is O(page) per swap.
- ❌ Listening to htmx or Turbo events → ties lume to one library; a `MutationObserver` covers every way HTML can arrive.
- ❌ Bind only when visible (Astro-style `client:visible`) → useful later as an option, but it adds an `IntersectionObserver` and states where an element is in the DOM but not bound. Left for a later version.
- ❌ The 2026-10 rejection of `MutationObserver` ("Why Path Bindings Follow Object Replacement") still stands: it was about re-linking paths after object replacement, which is a state problem. This is a DOM problem, which is what an observer is for.

**Tradeoff:** Bindings are applied a microtask after the insertion, so code that reads a bound element synchronously right after inserting it sees it unbound. Attribute changes other than the binding attributes are not watched. `repeat()` marks its container with `data-bind-scope` in template mode, so its rows are never bound to the outer store (see the template-mode amendment). The internal binder costs the `lume-js` entry +0.01 KB gz; the addon adds about 0.3 KB to `addons.min.mjs`, plus about 0.8 KB of binding code that file carries itself (`bindDom.js` holds no module state, so it is bundled rather than imported from `index.min.mjs`). Including it in `lume.global.js` would take that file to about 8.27 KB, past its 8 KB budget, so `all.js` lists addons by name and leaves `bindLive` out until the budget question is settled; a test checks that every other export is still in the global file.

**Amended (2026-12-23):** `bindLive()` is now in `lume.global.js`. It is for pages that swap HTML in (htmx, Turbo, plain `fetch`), and many of those load lume-js with one classic script tag, so leaving it out of that file left out the people it was built for. The budget question was settled by raising the `lume.global.js` budget to 8.5 KB once, in 2.6.2, for this and the cross-store loop fix. It adds about 0.31 KB gz (8.21 → 8.52 KB). `all.js` still lists addons by name, so the next addon joins the global file only on purpose.

---

### Why Handlers Can Have a `detach()` That Only `bindLive()` Calls (2026-12)

**Decision:** A handler may have `detach(el, owner)`. `bindLive()` calls it whenever a binding ends: the attribute is removed, the element leaves the root, or `bindLive()` is stopped. `owner` is one opaque object per `bindLive()` call, and such a handler also gets it as the third argument of `apply()`. `on()` uses it to remove its listener. Handlers without `detach` are passed through untouched and still get two arguments. `bindDom()` never calls `detach`.

**Reasoning:**
- `bindLive()` promises that a binding ends with its attribute or element. For text and attributes, unsubscribing is enough. A listener is something left on the element, so removing `data-onclick` left the old action running.
- When an element moves between two live roots, either root's observer can run first. Without an owner, the old root's late cleanup would remove the listener the new root had just attached. Comparing functions isn't enough, because both roots can hold the same one.
- The wrapping lives in the addon, so the core is unchanged and `bindDom()` pages pay nothing.
- `detach()` runs after the element is bound again, and only for handlers that no longer apply. `bindLive()` rebinds the whole element when any of its binding attributes changes, and the browser runs microtasks between two listeners of one element. So a page listener that changed, say, `data-aria-expanded` made `bindLive()` remove `on()`'s listener and add it back before its turn, and the browser skips listeners added during a dispatch: the click was lost. `on()` now keeps a listener that hasn't changed in place.
- When `data-onclick` itself is removed or renamed during a click, that click runs neither function. This matches `removeEventListener()` and `addEventListener()` during a dispatch. Running the new function would be worse: one click on "Delete" could also confirm it.

**Alternatives considered:**
- ❌ `bindLive()` calls `apply(el, null)` when a binding ends → clears text, classes and attributes that should stay, and removes the new root's listener after a move.
- ❌ Treat the return value of `apply()` as a cleanup → handlers written as arrow functions already return things by accident, sometimes a user's own function.
- ❌ `on()` checks the attribute when the event fires → doesn't cover stopping `bindLive()` or leaving the root, and changes `bindDom()`.
- ❌ `bindLive()` tracks which root owns an element → leaks when the new root doesn't have the handler.
- ❌ `bindDom()` calls `detach()` too → changes documented behavior that pages may rely on, in a core entry with almost no room left under its limit.

**Tradeoff:** Stopping `bindLive()` now removes `on()` listeners while undoing `bindDom()` doesn't, so the two differ and the docs have to say so. A handler that attaches things and can be used in several live roots has to compare `owner`. Costs about 0.09 KB gz in `addons.min.mjs`, 0.03 KB in `handlers.min.mjs` and 0.14 KB in `lume.global.js`.

---

## Performance Decisions

### Why No Virtual DOM?

**Decision:** Direct DOM updates using `element.value = x` and `element.textContent = x`.

**Reasoning:**
- **Simplicity:** No diff algorithm, no extra abstraction
- **Performance:** Direct updates are faster for small-to-medium UIs
- **Minimal:** Keeps library tiny (~2KB)
- **Predictable:** You see exactly what updates when
- **Standards:** Uses native DOM APIs

**Alternatives considered:**
- ❌ Virtual DOM → Adds complexity, size, and abstractions
- ❌ Template compilation → Requires build step

**Tradeoff:** Reorder-heavy updates on very large lists (1000+ rows) may move more DOM nodes than minimal-move virtual DOM diffing — `repeat()` reconciles in a single forward pass, not with an LIS-style algorithm. For ordinary updates this is not a penalty: keyed element reuse plus the same-reference/same-index skip make the work proportional to what actually changed, with no vnode allocation at all. For very large lists, prefer pagination or virtualization — as you would with any framework.

#### Amendment (v2.3, 2026-07): minimal-move reordering, still no virtual DOM

**Decision:** The tradeoff above no longer holds — `repeat()` now reorders with a minimal-move plan: departed rows are removed first, then the longest increasing subsequence over the surviving rows' previous positions marks the nodes already in the right relative order, and only the nodes off that chain are re-inserted (end to start, before the nearest settled node). A k-item change costs O(k) DOM moves instead of cascading into every node after the first mismatch. This is not a virtual DOM: the diff runs on real elements and their previous indices, with no vnode allocation, no render functions, and no change to the addon's API or observable order/lifecycle semantics.

**Reasoning:**
- Moving a DOM node is the expensive part of a list update: it invalidates layout, and reinserted `iframe`/`video` elements reset. The old forward pass turned one far move into O(distance) moves — a 167-swap storm across 2,000 rows cost ~2,000 `insertBefore` calls per tick, indistinguishable from a full shuffle.
- Measured in the animated-grid example (2,000 tiles, DevTools 20x CPU throttle): storm DOM moves per tick ~2,000 → ~310, worst frame gap 674ms → 465ms, main-thread blocking over a 12s storm 9.0s → 3.5s, sampled fps 4.7 → 9.1. jsdom-verified bounds: a far 2-item swap in 100 rows is ≤2 moves (was ~90), removals move zero survivors, k scattered inserts are exactly k moves.
- Full permutations are unchanged by design (nearly every node must move regardless); the O(n log n) bookkeeping added no measurable cost there (shuffle critical path within noise).

**Alternatives considered:**
- ❌ Keep the forward pass → simplest, but sparse reorders (the common real case: swaps, drag-drop, sort-by-column) pay O(n) moves for O(k) changes.
- ❌ Key-index map without LIS (Vue 2 style patching) → fewer moves than the forward pass but still moves nodes that were already in relative order.
- ❌ Full virtual DOM diff → rejected above; nothing about minimal moves requires vnodes.

**Tradeoff:** +0.21 KB gz on the addons bundle (4.68 → 4.89, budget 6) and O(n log n) index bookkeeping per update (Set + Map + one binary-search pass), paid on every list update to make sparse reorders O(k) — negligible against the DOM operations it removes, and shuffle-scale updates showed no measurable regression.

---

### Why Effects Reuse Their Subscriptions Across Runs (v2.3, 2026-07)

**Decision:** Auto-tracked effects keep their dependencies in a persistent per-effect registry (store → key → subscription record). A re-run stamps each dependency it reads with the run's generation; a dependency that already has a record makes no new subscription, and records not stamped by a completed run are swept (unsubscribed) afterwards. Runs that read nothing and runs that throw keep every subscription, so the effect stays reactive. Tracking semantics are unchanged: conditional dependencies attach on first read and drop when a completed run stops reading them.

**Reasoning:**
- The previous implementation tore down and rebuilt every subscription on every run: N unsubscribes (indexOf + splice on listener arrays), N re-subscribes, and ~2N closure allocations per run, even when the read set was identical — and the read set is identical for almost every re-run in practice.
- The cost scales with dependency width, exactly where effects are most useful: an aggregate effect reading 3,000 stores re-ran 7.5x faster after the change (23.8ms → 3.2ms per run in Chrome under a matched CPU throttle; both measurements on the same rig, verified with a busy-loop probe).
- `computed()` is built on `effect()`, so derived values inherit the gain with no changes.
- The old error path also leaked: it discarded the unsubscribe functions of subscriptions made before the throw, leaving listeners that could never be removed. Keeping the records makes the throwing path leak-free with less code, not more.

**Alternatives considered:**
- ❌ Keep teardown/rebuild → simplest, but pays O(deps) churn for the common no-change case and O(1) savings only in the rare shrink case.
- ❌ Version-tagged global epochs (Vue/Preact-signals style doubly-linked dependency lists) → the churn win without the sweep walk, but substantially more code and pointer bookkeeping than this library's size budget justifies.
- ❌ Never drop stale dependencies → cheapest, but a conditional dependency would keep re-running the effect forever (correctness regression, and a memory leak for dynamic reads).

**Tradeoff:** The sweep is O(total dependencies) when a run drops something (unchanged from before, minus the rebuild), and each effect holds strong references to the store proxies it reads via the registry Map — the same lifetime the old unsubscribe closures already implied. Dependency records cost one small object each, allocated once instead of once per run.

---

### Why Writes to an Unobserved Store Skip the Flush Pipeline (v2.3, 2026-07)

**Decision:** The `set` trap short-circuits after storing the value when the store has zero listeners (across all keys — one live integer maintained by `addListener`/unsubscribe) and no `$beforeFlush` hooks: no pending-notification entry, no batch enqueue, no microtask flush. The flush's notify step also drops pending notifications outright when nothing listens (reachable when only hooks scheduled the flush).

**Reasoning:**
- A store nothing observes still paid the full write pipeline per changed key — Map insert, batch enqueue or microtask schedule, then a flush that notified nobody. That cost is O(writes) exactly where writes are heaviest: high-churn data layers that are *polled* (a rAF render loop reading `store.value`) rather than subscribed.
- Measured in a 3,000-cell stress grid under a 20x CPU throttle: worst write-pass frame 156ms → 16ms (~10x), kernel share of active CPU ~9% → ~1.5%, landing reactive writes within ~1–2x of raw plain-array writes — so churny layers keep `state()` instead of abandoning reactivity for plain data.
- No update can be missed: `$subscribe` delivers the current value immediately on registration, and effects subscribe to a key before they can depend on it, so anything that starts observing sees exactly the state it would have seen.

**Alternatives considered:**
- ❌ Per-key listener counts → finer-grained skipping, but more bookkeeping per subscribe/unsubscribe for a store-level question one integer answers; per-key wins only for stores that are partially observed *and* write-heavy on the unobserved keys — not the measured hot case.
- ❌ An explicit opt-in ("silent store" API) → new API surface for something that is safe to do automatically; explicit-over-magic applies to *behavior*, and no observable behavior is removed.
- ❌ Telling users to use plain objects for churny layers → loses reactivity at the edge where it may later be wanted; measurement showed the fast path captures ~85% of what plain data buys.
- ❌ A kernel change-signal (dirty-list) primitive so pollers get O(changed) scans → measured: no responsiveness gain (rendering is paint-bound, not scan-bound) and the signal itself taxes the write path this decision is removing cost from.

**Tradeoff:** One integer of listener accounting on the subscribe/unsubscribe paths (the double-unsubscribe no-op is guarded by the existing index check). One semantic sharpening: a subscriber registered between a write and its microtask no longer receives a duplicate flush delivery of that write — the immediate `$subscribe` call already delivered the current value (previously it got both). +0.03 KB gz on the kernel (1.46 → 1.49, budget 1.75).

---

### Why No Computed Properties in Core?

**Decision:** Move `computed()` to addons, not core.

**Reasoning:**
- **Core minimalism:** Most apps don't need computed values
- **Easy to add:** Users who need it import from `/addons`
- **Smaller core:** Keeps main bundle tiny
- **Separation of concerns:** Core = state + DOM, Addons = advanced patterns

**Alternatives considered:**
- ❌ Include in core → Increases bundle size for everyone

**Tradeoff:** Extra import line for users who need computed values (acceptable).

---

### Why `computed()` Has No Self-Mutation Guard (2026-10)

**Decision:** `computed()` re-runs on every dependency change, exactly like `effect()`. It has no guard against its own writes. A computed that writes a converging value to a key it reads settles after one extra run; one that never converges is stopped by the shared flush iteration cap (100) with a logged error.

**Reasoning:**
- The old guard set a flag around `fn()` and cleared it on the next microtask, to drop the flush triggered by the computed's own writes. A time window cannot tell whose write it is dropping: when another effect in the same flush rewrote a dependency (any clamp or normalize effect), the computed's re-run landed inside the window and was skipped. The computed then held a wrong value until some unrelated later change. Reproduced: `s.a = 50` with a clamp to 10 left `computed(() => s.a * 2)` at 100 instead of 20.
- Silent wrong values are worse than a loud loop. The flush cap already stops runaway effects with an error naming "an effect or computed mutating state it depends on", so a self-mutating computed gets the same treatment as a self-mutating effect.
- Removing the guard removes code; there is nothing to tune.

**Alternatives considered:**
- ❌ Record skipped re-runs and retry when the guard clears → cannot tell a self-triggered run from an external one, so a never-converging computed becomes an endless microtask loop that the flush cap never sees.
- ❌ Run `fn()` inside `batch()` so its own writes flush while the guard is still set → only works at top level. Inside an outer batch flush, `batch()` nests, the writes land in the next wave after the guard is cleared, and writes to unrelated stores start flushing synchronously mid-computation.

**Tradeoff:** A computed that writes a dependency without converging used to be silently stopped after one run; it now runs to the cap (101 runs) and logs an error. That code was already broken (a computed should be pure), and now it is visible.

---

## TypeScript Decisions

### Why Include Type Definitions But No TypeScript Source?

**Decision:** Ship `index.d.ts` but write source in plain JavaScript.

**Reasoning:**
- **No build step:** Keep source code directly runnable
- **Simpler debugging:** Stack traces point to actual source
- **Easier contribution:** Lower barrier to entry
- **Smaller package:** No need for TypeScript tooling in dependencies
- **Type safety preserved:** `.d.ts` provides full IntelliSense

**Alternatives considered:**
- ❌ TypeScript source → Requires build step, complicates debugging
- ❌ No types → Poor DX for TypeScript users

**Tradeoff:** Type definitions must be manually kept in sync (acceptable with tests).

---

## Testing Decisions

### Why Vitest Instead of Jest?

**Decision:** Use Vitest for testing.

**Reasoning:**
- **Faster:** Native ESM support, no transform overhead
- **Better DX:** Hot module reload for tests
- **Modern:** Built for Vite ecosystem
- **Compatible:** Jest-like API, easy migration

**Alternatives considered:**
- ❌ Jest → Slower, requires babel/transform setup

---

## Extension Patterns

### Why Plugin System (v2.0+)?

**Decision:** Add optional plugin system with hook-based architecture.

```javascript
const debugPlugin = {
  name: 'debug',
  onGet: (key, value) => {
    console.log(`GET ${key}:`, value);
    return value;
  }
};

import { withPlugins } from 'lume-js/addons';
const store = withPlugins(
  state({ count: 0 }),
  [debugPlugin]
);
```

**Reasoning:**
- **Zero-cost abstraction:** Unused plugins add 0 bytes to bundle
- **Universal compatibility:** Core state.js works in Node.js, Deno, browsers
- **Extensibility:** Third-party plugins possible without core changes
- **Separation of concerns:** Advanced features in addons, not core
- **Backward compatible:** Optional, doesn't break existing code

**Why not built-in features:**
- ❌ Adding validation/logging/history to core bloats everyone's bundle
- ❌ Different apps need different features
- ❌ Can't predict all use cases

**Plugin architecture benefits:**
- ✅ Debug tools only in development builds
- ✅ Validation only where needed
- ✅ Tree-shakeable by design
- ✅ Community can create plugins

**Tradeoff:** Slight API verbosity (pass plugins array) for much better modularity.

**Performance:** Typical overhead 10-30% with 1-3 plugins. Acceptable for most use cases.

---

### Why Debug Addon in Addons (Not Core)?

**Decision:** The debug addon (`createDebugPlugin`, `debug.stats()`, `debug.filter()`) lives in `/addons`, not core.

**Reasoning:**
- **Zero production cost:** Debug tools are development-only; bundling them in core wastes bytes in production.
- **Tree-shakeable:** Users who don't need debugging pay nothing.
- **Plugin architecture showcase:** Demonstrates how plugins extend Lume.js without core changes.
- **Critical for adoption:** Hard to debug = hard to adopt. But it's still opt-in.

**Why include stats tracking?**
- **Visibility:** Developers need to see what's reactive (GETs, SETs, NOTIFYs).
- **Performance debugging:** Identify over-reactive properties causing unnecessary re-renders.
- **Educational:** Helps users understand fine-grained reactivity.

**Alternatives considered:**
- ❌ Built into core → Bloats production bundles
- ❌ External-only tools (devtools extension) → Higher barrier, less portable

**Tradeoff:** Requires explicit import for dev tooling, but keeps production lean.

---

### Why Support Explicit Dependencies in `effect()`?

**Decision:** Support two modes for `effect()`:
1. **Auto-tracking (Default):** Dependencies collected by property access
2. **Explicit Deps:** Dependencies passed as `[[store, 'key']]` array

```javascript
// Mode 1: Auto-tracking (Magic) - Good for Views
effect(() => {
  el.textContent = store.count; 
});

// Mode 2: Explicit (No Magic) - Good for Logic/Side-Effects
effect(() => {
  analytics.log(store.count);
}, [[store, 'count']]);
```

**Reasoning:**
- **Honest Admission:** Auto-tracking uses `withReadObserver` — a scope-based read observer that is only active during the synchronous execution of an effect's body. This is less magical than a `globalThis` property or a permanently-installed hook, but still implicit within the scope.
- **Why Keep Auto-tracking?**
  1. **Backward Compatibility:** Converting existing code would be painful.
  2. **Simplicity:** It's still the easiest way to write simple View logic (`el.textContent = store.count`).
- **Why Explicit Deps?**
  - **Philosophy Alignment:** Fits "explicit over magic". You know exactly what triggers the effect.
  - **Safety:** Prevents infinite loops and accidental tracking (e.g., reading a value for logging shouldn't trigger a re-run).
- **Architecture Note:** `state.js` does not permanently know about `effect.js`. Read tracking is only active when a function is executed inside `withReadObserver(onRead, fn)`. Multiple observers (nested effects, devtools, computed) are supported simultaneously via a `Set` of active readers.

**Why `[store, key]` tuple syntax?**
- Lume.js uses proxies, not "refs" or "signals" as values.
- `store.count` is just a number/string value, not a reference.
- To subscribe explicitly, we need both the *object* (`store`) and the *property key* (`'count'`).
- Tuples are concise and typed: `Array<[ReactiveState, ...keys]>`.

**Alternatives considered:**
- ❌ React-style `[store.count]` → Passes value (5), not ref. Can't track changes.
- ❌ Strings `'store.count'` → Requires parsing, no type safety.
- ❌ Object `{ store, key: 'count' }` → Too verbose.

**Tradeoff:** Two ways to do one thing, but serves two distinct mental models (View vs Logic).

### Why `untracked()` Is a Core Export (2026-12)

**Decision:** Export `untracked(fn)` from `lume-js` and `lume-js/state`. It pauses every active read observer while `fn` runs. `withPlugins()` uses it to read a key's old value during a write.

**Reasoning:**
- A write through `withPlugins()` read the old value through the store, so an effect that only wrote a key came to depend on it. A later edit by the user re-ran the effect, which wrote over the edit. When plugins lived inside `state()`, that read was on the plain object and never tracked, so this was a regression.
- Losing user edits is worth fixing in 2.x rather than waiting for 3.0. Code that relied on the extra run relied on a bug the docs told people to avoid.
- An addon can't do this alone. The observers are private to `state.js`, and `addons.min.mjs` takes the core from `index.min.mjs`, so whatever it needs has to be exported there.
- It is explicit and useful in application code, where the only other choice was to list every dependency by hand.

**Alternatives considered:**
- ❌ Clear the observers inside `withPlugins()` through an internal export → still a public name in the CDN files, but an undocumented one
- ❌ A `$peek(key)` method on every store → one more method on each object, and it can't cover a function that reads several keys
- ❌ Wait for 3.0 → known data loss until then

**Tradeoff:** One more core export. The core stays inside its 3 KB budget because `state()` was simplified first. The `lume.global.js` budget goes from 8.5 to 8.75 KB; it had 6 bytes left, too few for almost any fix. Reads made by an `onSet` hook itself are still tracked, because the hook is the user's code.

### Why Explicit-Deps Effects Coalesce to One Run per Tick (v2.3)

**Decision:** In explicit-deps mode, any number of tracked keys changing in the same tick — across any number of stores — produces exactly one re-run, scheduled on the next microtask.

**Reasoning:**
- **Bug half:** within one store, running once per changed key contradicted the documented batching promise ("multiple property changes trigger effects once"). Auto-tracking already behaved correctly via the per-state effect queue.
- **Semantics half:** explicit mode's contract is "run when any listed dependency changed", which naturally coalesces across stores too. This makes explicit mode *stricter* than auto mode (which runs once per store, per the per-state decision) — acceptable because explicit deps are the "Logic" mode where redundant runs are pure waste, and the dependency list is spelled out by the developer.
- A `disposed` guard ensures a run pending at cleanup time never fires.

**Tradeoff:** Re-runs happen one microtask later than before (after the store's flush rather than during subscriber notification). No observable difference for code awaiting a tick.


---

### Why `data-{attr}` for Reactive HTML Attributes?

**Decision:** Make HTML attributes reactive by prefixing with `data-`. Use explicit selector list (not dynamic scanning) for performance. Extend via composable handler objects passed to `bindDom()`.

```html
<!-- Built-in: always available, no imports needed -->
<div data-hidden="isLoading">Content</div>
<button data-disabled="isSubmitting">Submit</button>
<input data-checked="isAgreed" type="checkbox">
<input data-required="fieldRequired">
<button data-aria-expanded="menuOpen">Menu</button>
<div data-aria-hidden="isCollapsed">Panel</div>
```

```html
<!-- Extended: import handlers, pass to bindDom -->
<span data-show="isVisible">Shown when truthy</span>
<div data-class-active="isActive">CSS class toggle</div>
<a data-href="profileUrl">Profile</a>
<input data-readonly="isReadonly">
```

```js
// Implementation: Handler objects with compiled selectors
import { show, classToggle, stringAttr } from 'lume-js/handlers';

bindDom(root, store, {
  handlers: [show, classToggle('active'), stringAttr('href')]
});

// Handler contract: { attr: string, apply(el, val): void }
// Built-in defaults use same pattern internally:
//   boolHandler('hidden')  → { attr: 'data-hidden', apply(el, val) { el.hidden = Boolean(val); } }
//   ariaHandler('aria-expanded') → { attr: 'data-aria-expanded', apply(el, val) { el.setAttribute(...); } }
```

**Reasoning:**
1. **Extends `data-bind` naturally:** Same pattern users already know (`data-{thing}="stateKey"`)
2. **Standards-based:** `data-*` is valid HTML5, works with validators
3. **Explicit mapping:** `data-hidden` → `hidden`, no interpretation needed
4. **Performance:** Compiled selectors built from handler list, `O(n)` DOM pass
5. **Composable:** Handlers are plain objects — combine, override, create custom ones
6. **Tree-shakeable:** Only import the handlers you use (`lume-js/handlers`)
7. **No core modification:** New attributes never require changing `bindDom` source

**Handler system design (v2.0.0-beta.2):**
- Built-in handlers (always active): `hidden`, `disabled`, `checked`, `required`, `aria-expanded`, `aria-hidden`
- User handlers override built-ins with same `attr` (Map deduplication)
- Arrays auto-flattened (supports `classToggle()` returning multiple handlers)
- Custom handler = any object with `{ attr, apply }` — no framework API needed

**Alternatives considered:**
- ❌ Custom directives (`x-hidden`, `v-if`, `x-bind:hidden`) → Breaks standards-only philosophy
- ❌ Generic syntax `data-attr="hidden:isLoading"` → More complex, harder to scan
- ❌ Dynamic scanning (scan all `data-*` attrs) → Ambiguity with non-Lume attrs (`data-testid`), O(n × m)
- ❌ Side-effect imports (auto-register on import) → Violates "explicit over magic" philosophy
- ❌ Marker attribute hybrid (`data-lm` + store-key matching) → Still has collision risks

**What we deferred:**
- `data-style` — Security implications need careful design
- Expressions (`data-hidden="count > 5"`) — Violates explicit philosophy

**What we resolved (previously deferred):**
- ✅ `data-show` — Implemented as `show` handler (inverse of `data-hidden`)
- ✅ `data-class-{name}` toggle — Implemented as `classToggle()` factory
- ✅ `data-href`, `data-src` — Implemented as `stringAttr()` factory
- ✅ Negation pattern — `data-show` is the positive counterpart to `data-hidden`

**Tradeoff:** Explicit handler registration means users opt in to each attr. But this gives performance (compiled selectors), safety (no ambiguity), and composability (mix and match handlers).

---

### Why `ariaAttr()` Writes Some Attributes as Their Value (2026-12)

**Decision:** `ariaAttr(name)` writes the value itself for ARIA attributes that hold text, a token, an id or a number (`aria-label`, `aria-current`, `aria-valuenow`, `aria-describedby` and the rest of the list in `handlers/ariaNames.js`), and `null` or `undefined` removes them, as with `stringAttr()`. Every other name keeps writing `"true"` or `"false"` from the value's truthiness.

**Reasoning:**
- `ariaAttr('label')` wrote `aria-label="true"`, which a screen reader reads out as the element's name. The page looks right, so the mistake is easy to miss.
- `htmlAttrs()` already wrote these attributes as values. The same attribute now behaves the same through both, from one shared list.

**Alternatives considered:**
- **Keep true/false only and point to `stringAttr('aria-label')`:** that was the documented rule, but nothing warned when it was broken.
- **Choose by the value's type (a string is written as is):** changes true/false states bound to a string for its truthiness, such as `aria-pressed` on an open panel's id.

**Tradeoff:** Code that bound a listed name to any truthy value, such as `ariaAttr('current')` on a selected id, now gets that value instead of `"true"`. A name missing from the list falls back to true/false. Costs 16 bytes gz in `handlers.min.mjs`.

---

### Why a `persist()` Addon (v2.3)

**Decision:** Ship localStorage/sessionStorage sync as an addon: hydrate watched keys on call, save on change.

**Reasoning:**
- On the VISION roadmap (~500B estimate; measured 0.75 KB standalone), and every example app was hand-rolling the same `JSON.parse(localStorage.getItem(...))` + scattered `setItem` pattern.
- **Allowlist hydration:** only watched keys are ever assigned from storage — stale or tampered storage cannot inject state (the core `set` trap independently blocks prototype-polluting keys).
- **Contained failures:** corrupted JSON starts fresh, circular state skips the save, quota errors warn, missing storage (SSR) disables itself. Persistence is a convenience; it must never take the app down.
- Saves coalesce to one write per microtask and skip unchanged snapshots.

**Alternatives considered:**
- ❌ In core → bloats everyone; storage is not a reactivity concern
- ❌ Cross-tab sync via the `storage` event → deferred; clean additive option later

**Tradeoff:** One JSON blob per `persist()` call; plain-data values only (functions/symbols are skipped by JSON).

---

## Packaging Decisions

### Why a `lume-js/state` Entry Instead of Demoting bindDom/effect (v2.3)

**Decision:** Publish the DOM-free kernel (`state`, `batch`, `withReadObserver`) as an additional entry — `lume-js/state` (1.45 KB gz, own CI budget) — while `lume-js` keeps exporting the full core.

**Reasoning:**
- The original goal (state-only core for Node/CLI) is a *packaging* question, not a source question: the source was already layered (state imports nothing upward; effect/bindDom sit on its public seams).
- **No-build users can't tree-shake** — for the library's primary audience the universal core must exist as a downloadable file (`dist/state.min.mjs`), not a theoretical import subset.
- Demoting `bindDom`/`effect` out of `lume-js` would break every existing user for zero byte savings (bundlers already drop them for state-only importers via `sideEffects: false`).
- Per-entry CI budgets keep both numbers honest: kernel ≤ 1.75 KB, full core ≤ 3 KB.

**Tradeoff:** Two documented entry points instead of one. Worth it: "1.45 KB universal / 2.66 KB with DOM" is the honest size story.

### Why `addons.min.mjs` Loads the Core From `index.min.mjs` (2026-12)

**Decision:** `state.min.mjs`, `index.min.mjs` and `handlers.min.mjs` stay single self-contained files. `addons.min.mjs` imports `effect` from `./index.min.mjs` instead of bundling its own copy of the core. The build (`scripts/build-cdn.js`) fails if an addon would bundle a stateful core module (`state.js`, `batch.js`, `effect.js`) or needs a name `index.min.mjs` doesn't export.

**Reasoning:**
- Each stateful module keeps module-level runtime state (the read-observer set, batch depth, the running effect). Two copies on one page split reactivity: a `computed()` from the old self-contained `addons.min.mjs` never saw reads of a store made with `index.min.mjs`.
- Addons are never used without the core, so a page that loads `addons.min.mjs` loads `index.min.mjs` anyway. Importing it costs nothing extra and makes `addons.min.mjs` smaller.
- `index.min.mjs` is the file most no-build users load alone, and `state.min.mjs` is the universal kernel. Splitting either into shared chunks would add a request and about 0.3 KB gz to both headline numbers.
- Handlers hold no state, so a self-contained `handlers.min.mjs` is safe next to either core file.

**Alternatives considered:**
- ❌ Rollup shared chunks for all four files → `index.min.mjs` becomes a facade over two or three files, the core grows past its 3 KB budget once measured as what a page downloads, and internal bindings leak into public exports
- ❌ `index.min.mjs` importing from `state.min.mjs` → same size and request cost for the most common page
- ❌ Sharing runtime state through `globalThis` → global mutation; contradicts module-scoped effect context and `sideEffects: false`

**Tradeoff:** `state.min.mjs` still can't be mixed with `index.min.mjs` or `addons.min.mjs`. The docs say to load one core file, and an import map can point `lume-js/state` at `index.min.mjs`, which exports everything `state.min.mjs` does.

---

## Tooling Decisions

### Why Docs Facts and Navigation Are Generated (docs:sync)

**Decision:** Facts that change with every build (version, gzipped sizes, test count, browser floor) live in exactly one generated file, `docs/metrics.json` (`scripts/build-metrics.js`, never hand-edited). Structure that changes when pages are added or reordered (nav order, the `docs/README.md` index, the `llms.txt`/`llms-full.txt` bundle order) lives in exactly one authored file, `docs/manifest.json`. `scripts/sync-docs.js` rewrites `<!-- lume:* -->` marker regions embedded directly in the real files — README badges, guide prose, nav footers — from those two sources; `npm run docs:check` fails CI when running the sync would produce a diff.

**Reasoning:**
- Every one of these had shipped as a real bug at some point: the FAQ claiming "2.x is in beta" a year after stable, README and the installation guide quoting three different sizes for the same bundle, `build-llms.js`'s hardcoded section list pointing at two API pages that didn't exist while omitting all eight handler pages, a tutorial with two contradictory prev/next footers, and a version bump in `package.json` that left `llms.txt`'s `Version:` line stale. All of these are the same failure mode — a fact or a link typed as a literal in more than one place — and a CI gate that only checks *some* of the copies will always miss the others.
- Markers live inside the real files rather than a separate template tree so there is no second copy to keep in sync with the first: each file is simultaneously the template and the rendered output.
- An unrecognized `lume:` marker key is a hard build error, not a silently-ignored no-op — a typo in a marker name is exactly the kind of drift this exists to catch.
- `docs/design/design-decisions.md` (this file), `CHANGELOG.md`, and `CLAUDE.md`/`AGENTS.md` are deliberately excluded from marker management — they are historical or hand-authored-by-contract documents (see the "amend, never rewrite" convention already in force here), not facts that should be silently overwritten by a build script.

**Alternatives considered:**
- *A single hand-maintained checklist* ("update these N places when X changes") — this is what existed before, and it is exactly what kept failing; checklists rely on someone remembering to run them.
- *A separate template directory rendered into the docs tree* — rejected because it doubles the files a contributor has to look at to understand what a page says, and markdown-in-markdown templating adds a build step of its own for very little benefit over inline markers.

**Tradeoff:** Every fact-bearing sentence in a managed file now carries a pair of HTML comments, which is visible noise in the raw markdown (and, in a few code-fence examples, in the rendered output too — see `docs/guides/installation.md`'s version-pin example). Traded for: it is no longer possible for these specific facts to silently disagree with each other across the repo.

---

## Security Hardening

Short notes on defensive changes. Each records what is covered and why; none changes documented behavior for safe values.

### `stringAttr()` URL filtering covers `<object data>` (2026-10)

**Decision:** `data` joins the URL attributes whose values pass the scheme filter (`javascript:`, `vbscript:`, `data:text/html` remove the attribute).

**Reasoning:** `<object data>` loads a URL into a nested context, the same class as `src` and `href`. It is not in the `htmlAttrs()` preset, so it only matters for code calling `stringAttr('data')` explicitly. This is defense in depth: whether a given browser still executes a `javascript:` URL in `<object data>` was not re-verified, and the filter does not depend on the answer.

**Tradeoff:** None for real content; `<object data>` URLs pointing at media or documents are unaffected. `xlink:href` was considered and left out because `data-xlink:href` is not usable as a CSS attribute selector, so bindDom could never match it.

### `stringAttr()` refuses event-handler and `srcdoc` names (2026-12)

**Decision:** `stringAttr(name)` throws when `name` matches `/^on|^srcdoc$/i`.

**Reasoning:** An `on*` attribute or `srcdoc` turns its value into running code, so `stringAttr('onclick')` let any store value (often user input) execute. The URL filter only covers URL attributes and never looked at these. Throwing at handler creation is loud and happens before any binding, matching how `bindLive()` and `persist()` reject bad setup.

**Tradeoff:** Code that called `stringAttr('onclick')` on purpose now throws; `on()` is the supported way to wire events. Names that merely contain `on` (`aria-controls`, `title`) are unaffected. Costs 61 bytes gz in `handlers.min.mjs`.

---

## Future Considerations

**Features We Might Add Later:**

- Array-based checkbox bindings (if clean solution found)
- `contenteditable` support with cursor position handling
- Debounced input binding option
- Form validation addon
- Router addon (standards-based, using History API)

**Will NOT add:**
- Custom directive syntax (breaks standards-only principle)
- Build step requirement (breaks no-build-step principle)
- Virtual DOM (too complex for minimal philosophy)
- Lifecycle hooks (too framework-y)
- Custom event syntax (`@click`, `on:click`) or inline handlers — the opt-in `data-on*` handler (state-key references only) is the allowed form; see the v2.3 amendment above
- Template directives (`v-if`, `v-for`, `x-if`)

---

## How to Suggest Changes

If you think a decision should be reconsidered:

1. **Open an issue** with:
   - Why the current approach is problematic
   - Your proposed alternative
   - How it aligns with Lume's philosophy
   - Performance/complexity tradeoffs

2. **Show a use case** where current design fails

3. **Propose implementation** (code or pseudocode)

We're open to change, but will prioritize **simplicity and standards** over features!

---

**← Previous: [Working with Arrays](../tutorials/working-with-arrays.md)**
