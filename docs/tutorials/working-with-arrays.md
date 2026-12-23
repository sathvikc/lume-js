# Working with arrays

A store notices when one of its keys is assigned. It doesn't notice changes made inside an array that a key holds. So to update a list, build a new array and assign it:

```js
store.items.push(item);               // the page doesn't update
store.items = [...store.items, item]; // it does
```

This page explains why, and shows the usual operations written this way.

## Why

`state()` wraps the object you give it in a `Proxy`. Writing `store.items = ...` goes through the proxy, which compares the new value with the old one using `Object.is` and, if they differ, tells subscribers, bindings and effects.

The array itself isn't wrapped. `store.items.push(item)` reads `store.items` through the proxy, then changes the array directly, so the proxy sees a read and no write. Assigning the same array afterwards doesn't help either, because `Object.is(array, array)` is `true`:

```js
store.items.push(item);
store.items = store.items; // same array, no change seen
```

Lume doesn't track changes inside arrays on purpose: it keeps the core small, and an assignment is an explicit, visible signal that something changed. See [Reactivity](../guides/reactivity.md) for how tracking works.

## Common operations

### Adding

```js
store.items = [...store.items, item];   // at the end
store.items = [item, ...store.items];   // at the start

// at a position
store.items = [...store.items.slice(0, i), item, ...store.items.slice(i)];
```

### Removing

```js
store.items = store.items.filter(it => it.id !== id); // by id
store.items = store.items.filter((_, index) => index !== i); // by position
store.items = store.items.slice(0, -1); // the last one
store.items = []; // all
```

### Changing one item

Replace the item with a new object, and keep the others as they are:

```js
store.items = store.items.map(it => (it.id === id ? { ...it, done: true } : it));
```

### Sorting and reversing

`sort()` and `reverse()` change the array they're called on, so copy it first:

```js
store.items = [...store.items].sort((a, b) => a.name.localeCompare(b.name));
store.items = [...store.items].reverse();
```

## Arrays and repeat()

[`repeat()`](../api/addons/repeat.md) subscribes to the key, so it redraws when a new array is assigned. It then decides row by row what to do, by key: rows for new keys are created, rows for missing keys are removed, and a row is updated only if its item is a different object from last time, or has moved.

That's why changing one item means creating a new object for it. If you change the object in place, the new array still holds the same object at the same position, and `repeat()` skips that row:

```js
// The row for item 1 isn't updated: same object, same position
store.items = store.items.map(it => {
  if (it.id === 1) it.done = true;
  return it;
});

// It is: a new object
store.items = store.items.map(it => (it.id === 1 ? { ...it, done: true } : it));
```

Items you don't change keep their object, so their rows are left alone. Only the changed row's `update` runs.

This skipping applies to rows filled by a `<template>` or by `update`. A `render` function runs for every row each time a new array is assigned.

## Arrays in bindings and effects

The same rule holds everywhere:

- An effect or `computed()` that reads `store.items` runs again when `items` is assigned, not when the array is changed in place.
- `data-bind="items.0.name"` works only when the items are stores (`state()` objects); with plain objects the last key isn't reactive, and `bindDom()` logs a warning and binds nothing. Use `repeat()` for lists of plain objects.
- `watch(store, 'items', ...)` and `persist()` only see assignments.

## Writing changes the mutating way

If you prefer to write `push()` and `x.done = true`, a library such as [Immer](https://immerjs.github.io/immer/) can turn that into new arrays and objects for you:

```js
import { produce } from 'immer';

store.items = produce(store.items, draft => {
  draft.push(item);
  draft[0].done = true;
});
```

`produce` returns a new array, with new objects for the items you changed and the old objects for the rest, which is what the store and `repeat()` need.

## Summary

- Read arrays however you like.
- To change one, assign a new array to the key.
- To change an item, replace it with a new object.

---

<!-- lume:nav -->
**← Previous: [Build tic-tac-toe](build-tic-tac-toe.md)** | **Next: [Upgrading from 1.x](../guides/migration.md) →**
<!-- /lume:nav -->
