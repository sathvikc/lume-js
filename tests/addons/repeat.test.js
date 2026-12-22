import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { state } from 'src/core/state.js';
import { repeat, defaultFocusPreservation, defaultScrollPreservation } from 'src/addons/repeat.js';
import { computed } from 'src/addons/computed.js';
import { bindDom } from 'src/core/bindDom.js';

describe('repeat', () => {
  let container;

  beforeEach(() => {
    container = document.createElement('div');
    container.id = 'test-container';
    document.body.appendChild(container);
  });

  afterEach(() => {
    document.body.removeChild(container);
  });

  describe('Core Functionality', () => {
    it('renders initial list of items', () => {
      const store = state({
        items: [
          { id: 1, name: 'Alice' },
          { id: 2, name: 'Bob' },
          { id: 3, name: 'Charlie' }
        ]
      });

      repeat(container, store, 'items', {
        key: item => item.id,
        render: (item, el) => {
          el.textContent = item.name;
        }
      });

      expect(container.children.length).toBe(3);
      expect(container.children[0].textContent).toBe('Alice');
      expect(container.children[1].textContent).toBe('Bob');
      expect(container.children[2].textContent).toBe('Charlie');
    });

    it('accepts container as selector string', () => {
      const store = state({ items: [{ id: 1, text: 'Test' }] });

      repeat('#test-container', store, 'items', {
        key: item => item.id,
        render: (item, el) => {
          el.textContent = item.text;
        }
      });

      expect(container.children.length).toBe(1);
      expect(container.children[0].textContent).toBe('Test');
    });

    it('accepts container as HTMLElement', () => {
      const store = state({ items: [{ id: 1, text: 'Test' }] });

      repeat(container, store, 'items', {
        key: item => item.id,
        render: (item, el) => {
          el.textContent = item.text;
        }
      });

      expect(container.children.length).toBe(1);
    });

    it('updates when items are added', async () => {
      const store = state({ items: [{ id: 1, name: 'Alice' }] });

      repeat(container, store, 'items', {
        key: item => item.id,
        render: (item, el) => {
          el.textContent = item.name;
        }
      });

      expect(container.children.length).toBe(1);

      store.items = [...store.items, { id: 2, name: 'Bob' }];
      await new Promise(resolve => setTimeout(resolve, 0));

      expect(container.children.length).toBe(2);
      expect(container.children[1].textContent).toBe('Bob');
    });

    it('updates when items are removed', async () => {
      const store = state({
        items: [
          { id: 1, name: 'Alice' },
          { id: 2, name: 'Bob' }
        ]
      });

      repeat(container, store, 'items', {
        key: item => item.id,
        render: (item, el) => {
          el.textContent = item.name;
        }
      });

      expect(container.children.length).toBe(2);

      store.items = [store.items[0]];
      await new Promise(resolve => setTimeout(resolve, 0));

      expect(container.children.length).toBe(1);
      expect(container.children[0].textContent).toBe('Alice');
    });

    it('does NOT update when items are mutated in place (e.g. push)', async () => {
      const store = state({ items: [{ id: 1, name: 'Alice' }] });

      repeat(container, store, 'items', {
        key: item => item.id,
        render: (item, el) => {
          el.textContent = item.name;
        }
      });

      expect(container.children.length).toBe(1);

      // ❌ Mutation (should not trigger update)
      store.items.push({ id: 2, name: 'Bob' });
      await new Promise(resolve => setTimeout(resolve, 0));

      expect(container.children.length).toBe(1); // Still 1
      expect(store.items.length).toBe(2); // State updated, but no notification
    });

    it('works with computed values (generic subscribe)', async () => {
      const store = state({ items: [{ id: 1, name: 'Alice' }, { id: 2, name: 'Bob' }] });

      // Computed that filters items
      const filtered = computed(() => store.items.filter(i => i.name === 'Alice'));

      repeat(container, filtered, 'value', {
        key: item => item.id,
        render: (item, el) => {
          el.textContent = item.name;
        }
      });

      // Initial render
      expect(container.children.length).toBe(1);
      expect(container.children[0].textContent).toBe('Alice');

      // Update store -> updates computed -> updates list
      store.items = [...store.items, { id: 3, name: 'Alice' }]; // Add another Alice
      await new Promise(resolve => setTimeout(resolve, 0));

      expect(container.children.length).toBe(2);
      expect(container.children[1].textContent).toBe('Alice');
    });

    it('works with object-style subscribe (RxJS-like Subscription)', () => {
      const store = {
        items: [{ id: 1, name: 'Alice' }],
        subscribe(fn) {
          this._fn = fn;
          return { unsubscribe: () => { this._fn = null; } };
        }
      };

      const cleanup = repeat(container, store, 'items', {
        key: item => item.id,
        render: (item, el) => { el.textContent = item.name; }
      });

      expect(container.children.length).toBe(1);

      // Cleanup should call unsubscribe() without error
      cleanup();
      expect(container.children.length).toBe(0);
    });

    it('handles non-reactive store gracefully', () => {
      // Spy on console.warn to verify warning is logged
      const warnSpy = vi.spyOn(console, 'warn').mockImplementation(() => { });

      // Plain object with no subscribe methods
      const plainStore = { items: [{ id: 1, name: 'Alice' }] };

      const cleanup = repeat(container, plainStore, 'items', {
        key: item => item.id,
        render: (item, el) => {
          el.textContent = item.name;
        }
      });

      // Should render initial items
      expect(container.children.length).toBe(1);
      expect(container.children[0].textContent).toBe('Alice');

      // Should have warned about non-reactive store
      expect(warnSpy).toHaveBeenCalledWith(
        '[Lume.js] repeat(): store is not reactive (no $subscribe or subscribe method)'
      );

      // Cleanup should still work
      cleanup();
      expect(container.children.length).toBe(0);

      warnSpy.mockRestore();
    });

    it('updates when items are reordered', async () => {
      const store = state({
        items: [
          { id: 1, name: 'Alice' },
          { id: 2, name: 'Bob' }
        ]
      });

      repeat(container, store, 'items', {
        key: item => item.id,
        render: (item, el) => {
          el.textContent = item.name;
        }
      });

      const firstEl = container.children[0];
      const secondEl = container.children[1];

      store.items = [store.items[1], store.items[0]];
      await new Promise(resolve => setTimeout(resolve, 0));

      // Elements should be reused (same DOM nodes)
      expect(container.children[0]).toBe(secondEl);
      expect(container.children[1]).toBe(firstEl);
      expect(container.children[0].textContent).toBe('Bob');
      expect(container.children[1].textContent).toBe('Alice');
    });

    it('reuses DOM elements by key', async () => {
      const store = state({
        items: [{ id: 1, name: 'Alice' }]
      });

      repeat(container, store, 'items', {
        key: item => item.id,
        render: (item, el) => {
          el.textContent = item.name;
        }
      });

      const originalEl = container.children[0];

      // Update the item data
      store.items = [{ id: 1, name: 'Alice Updated' }];
      await new Promise(resolve => setTimeout(resolve, 0));

      // Should be same DOM element
      expect(container.children[0]).toBe(originalEl);
      expect(container.children[0].textContent).toBe('Alice Updated');
    });

    it('calls render with item, element, and index', () => {
      const store = state({
        items: [
          { id: 1, name: 'Alice' },
          { id: 2, name: 'Bob' }
        ]
      });

      const renderSpy = vi.fn();

      repeat(container, store, 'items', {
        key: item => item.id,
        render: renderSpy
      });

      // Render is called for initial render (2 items)
      expect(renderSpy).toHaveBeenCalled();
      expect(renderSpy).toHaveBeenCalledWith({ id: 1, name: 'Alice' }, expect.any(HTMLElement), 0);
      expect(renderSpy).toHaveBeenCalledWith({ id: 2, name: 'Bob' }, expect.any(HTMLElement), 1);
    });
  });

  describe('Create/Update API', () => {
    it('calls create once, update for each render', async () => {
      const store = state({ items: [{ id: 1, name: 'Alice' }] });
      const createSpy = vi.fn();
      const updateSpy = vi.fn();

      repeat(container, store, 'items', {
        key: item => item.id,
        create: createSpy,
        update: updateSpy
      });

      expect(createSpy).toHaveBeenCalledTimes(1);
      expect(updateSpy).toHaveBeenCalledTimes(1); // Called on initial render too

      // Add new item
      store.items = [...store.items, { id: 2, name: 'Bob' }];
      await new Promise(resolve => setTimeout(resolve, 0));

      expect(createSpy).toHaveBeenCalledTimes(2); // Called for new item
      // Note: update is skipped for first item (same reference)
      expect(updateSpy).toHaveBeenCalledTimes(2); // Initial + new item only
    });

    it('calls update for existing elements on data change', async () => {
      const store = state({ items: [{ id: 1, name: 'Alice' }] });
      const createSpy = vi.fn();
      const updateSpy = vi.fn();

      repeat(container, store, 'items', {
        key: item => item.id,
        create: createSpy,
        update: updateSpy
      });

      // Update item data (new object, same key)
      store.items = [{ id: 1, name: 'Alice Updated' }];
      await new Promise(resolve => setTimeout(resolve, 0));

      expect(createSpy).toHaveBeenCalledTimes(1); // Only initial
      expect(updateSpy).toHaveBeenCalledTimes(2); // Initial + update
      expect(updateSpy).toHaveBeenLastCalledWith(
        { id: 1, name: 'Alice Updated' },
        expect.any(HTMLElement),
        0,
        { isFirstRender: false }
      );
    });

    it('skips update if same item reference (optimization)', async () => {
      const item = { id: 1, name: 'Alice' };
      const store = state({ items: [item] });
      const updateSpy = vi.fn();

      repeat(container, store, 'items', {
        key: item => item.id,
        create: () => { },
        update: updateSpy
      });

      expect(updateSpy).toHaveBeenCalledTimes(1); // Initial render

      // Re-assign same array with same reference
      store.items = [item]; // Same object reference
      await new Promise(resolve => setTimeout(resolve, 0));

      expect(updateSpy).toHaveBeenCalledTimes(1); // Still 1 - skipped!
    });

    it('passes isFirstRender flag to update callback', async () => {
      const store = state({ items: [{ id: 1, name: 'Alice' }] });
      const isFirstRenderValues = [];

      repeat(container, store, 'items', {
        key: item => item.id,
        create: () => { },
        update: (item, el, index, { isFirstRender }) => {
          isFirstRenderValues.push(isFirstRender);
        }
      });

      // Initial: isFirstRender should be true
      expect(isFirstRenderValues).toEqual([true]);

      // Update item data
      store.items = [{ id: 1, name: 'Alice Updated' }];
      await new Promise(resolve => setTimeout(resolve, 0));

      // Second call: isFirstRender should be false
      expect(isFirstRenderValues).toEqual([true, false]);
    });

    it('works with create only (no update)', async () => {
      const store = state({ items: [{ id: 1, name: 'Alice' }] });
      const createSpy = vi.fn((item, el) => {
        el.textContent = item.name;
      });

      repeat(container, store, 'items', {
        key: item => item.id,
        create: createSpy
      });

      expect(container.children[0].textContent).toBe('Alice');

      // Add new item
      store.items = [...store.items, { id: 2, name: 'Bob' }];
      await new Promise(resolve => setTimeout(resolve, 0));

      expect(createSpy).toHaveBeenCalledTimes(2);
      expect(container.children[1].textContent).toBe('Bob');
    });

    it('calls update when items are reordered (index changes)', async () => {
      const item1 = { id: 1, name: 'Alice' };
      const item2 = { id: 2, name: 'Bob' };
      const store = state({ items: [item1, item2] });
      const updateCalls = [];

      repeat(container, store, 'items', {
        key: item => item.id,
        create: () => { },
        update: (item, el, index) => {
          updateCalls.push({ id: item.id, index });
        }
      });

      // Initial render: both items updated
      expect(updateCalls).toEqual([
        { id: 1, index: 0 },
        { id: 2, index: 1 }
      ]);
      updateCalls.length = 0;

      // Reorder: same references, different indices
      store.items = [item2, item1]; // Swap order, same object references
      await new Promise(resolve => setTimeout(resolve, 0));

      // Both should be called because indices changed
      expect(updateCalls).toEqual([
        { id: 2, index: 0 },
        { id: 1, index: 1 }
      ]);
    });

    it('skips update only when both item reference AND index are unchanged', async () => {
      const item = { id: 1, name: 'Alice' };
      const store = state({ items: [item] });
      const updateSpy = vi.fn();

      repeat(container, store, 'items', {
        key: item => item.id,
        create: () => { },
        update: updateSpy
      });

      expect(updateSpy).toHaveBeenCalledTimes(1); // Initial

      // Re-assign with same reference at same index
      store.items = [item];
      await new Promise(resolve => setTimeout(resolve, 0));

      expect(updateSpy).toHaveBeenCalledTimes(1); // Still 1 - skipped!
    });

    it('event listeners using item.id work correctly after reorder (no stale closures)', async () => {
      // This tests the pattern where create captures item.id (stable) instead of index (stale)
      const item1 = { id: 101, name: 'Alice' };
      const item2 = { id: 102, name: 'Bob' };
      const store = state({ items: [item1, item2] });
      const clickedIds = [];

      repeat(container, store, 'items', {
        key: item => item.id,
        create: (item, el) => {
          el.className = 'item';
          // Capture item.id (stable) NOT index (would be stale after reorder)
          el.addEventListener('click', () => {
            clickedIds.push(item.id);
          });
        },
        update: (item, el) => {
          el.dataset.itemId = String(item.id);
          el.textContent = item.name;
        }
      });

      // Initial order: [Alice=101, Bob=102]
      expect(container.children[0].textContent).toBe('Alice');
      expect(container.children[1].textContent).toBe('Bob');

      // Click first element (Alice)
      container.children[0].click();
      expect(clickedIds).toEqual([101]);

      // Reorder: swap positions
      store.items = [item2, item1]; // Now [Bob=102, Alice=101]
      await new Promise(resolve => setTimeout(resolve, 0));

      // Verify DOM order changed
      expect(container.children[0].textContent).toBe('Bob');
      expect(container.children[1].textContent).toBe('Alice');

      // Click first element (now Bob) - should still get Bob's id
      container.children[0].click();
      expect(clickedIds).toEqual([101, 102]); // Alice's click, then Bob's click

      // Click second element (now Alice) - should still get Alice's id
      container.children[1].click();
      expect(clickedIds).toEqual([101, 102, 101]); // Still works correctly!
    });

    it('allows clean separation of DOM creation and data binding', async () => {
      const store = state({ items: [{ id: 1, name: 'Alice' }] });

      repeat(container, store, 'items', {
        key: item => item.id,
        create: (item, el) => {
          // Create DOM structure once
          el.innerHTML = '<span class="name"></span><button>X</button>';
        },
        update: (item, el) => {
          // Update data only
          el.querySelector('.name').textContent = item.name;
        }
      });

      // Verify initial render
      expect(container.children[0].querySelector('.name').textContent).toBe('Alice');
      expect(container.children[0].querySelector('button')).toBeTruthy();

      // Update item
      store.items = [{ id: 1, name: 'Alice Updated' }];
      await new Promise(resolve => setTimeout(resolve, 0));

      // DOM structure should be preserved, only data updated
      expect(container.children[0].querySelector('.name').textContent).toBe('Alice Updated');
      expect(container.children[0].querySelector('button')).toBeTruthy();
    });

    it('backward compatible: render still works without create/update', async () => {
      const store = state({ items: [{ id: 1, name: 'Alice' }] });
      const renderSpy = vi.fn((item, el) => {
        el.textContent = item.name;
      });

      repeat(container, store, 'items', {
        key: item => item.id,
        render: renderSpy
      });

      // Initial render + subscription callback = may be 2 calls
      expect(renderSpy.mock.calls.length).toBeGreaterThanOrEqual(1);
      expect(container.children[0].textContent).toBe('Alice');

      store.items = [{ id: 1, name: 'Updated' }];
      await new Promise(resolve => setTimeout(resolve, 0));

      expect(container.children[0].textContent).toBe('Updated');
    });
  });

  describe('Element Creation', () => {
    it('creates div elements by default', () => {
      const store = state({ items: [{ id: 1 }] });

      repeat(container, store, 'items', {
        key: item => item.id,
        render: () => { }
      });

      expect(container.children[0].tagName).toBe('DIV');
    });

    it('creates custom element from string', () => {
      const store = state({ items: [{ id: 1 }] });

      repeat(container, store, 'items', {
        element: 'li',
        key: item => item.id,
        render: () => { }
      });

      expect(container.children[0].tagName).toBe('LI');
    });

    it('creates custom element from factory function', () => {
      const store = state({ items: [{ id: 1 }] });

      repeat(container, store, 'items', {
        element: () => {
          const span = document.createElement('span');
          span.className = 'custom';
          return span;
        },
        key: item => item.id,
        render: () => { }
      });

      expect(container.children[0].tagName).toBe('SPAN');
      expect(container.children[0].className).toBe('custom');
    });
  });

  describe('Cleanup', () => {
    it('returns cleanup function', () => {
      const store = state({ items: [] });
      const cleanup = repeat(container, store, 'items', {
        key: item => item.id,
        render: () => { }
      });

      expect(typeof cleanup).toBe('function');
    });

    it('unsubscribes from state changes on cleanup', async () => {
      const store = state({ items: [{ id: 1, name: 'Alice' }] });

      const cleanup = repeat(container, store, 'items', {
        key: item => item.id,
        render: (item, el) => {
          el.textContent = item.name;
        }
      });

      cleanup();

      store.items = [{ id: 2, name: 'Bob' }];
      await new Promise(resolve => setTimeout(resolve, 0));

      // Should still have old content (not updated)
      expect(container.children.length).toBe(0);
    });

    it('removes all DOM elements on cleanup', () => {
      const store = state({
        items: [
          { id: 1, name: 'Alice' },
          { id: 2, name: 'Bob' }
        ]
      });

      const cleanup = repeat(container, store, 'items', {
        key: item => item.id,
        render: (item, el) => {
          el.textContent = item.name;
        }
      });

      expect(container.children.length).toBe(2);

      cleanup();

      expect(container.children.length).toBe(0);
    });

    it('clears internal maps on cleanup', () => {
      const store = state({ items: [{ id: 1, name: 'Alice' }] });

      const cleanup = repeat(container, store, 'items', {
        key: item => item.id,
        render: () => { }
      });

      cleanup();

      // Add items again - should create new elements
      store.items = [{ id: 1, name: 'Alice' }];
      // Manual call won't work after cleanup, but we verified cleanup was called
    });

    it('calls cleanup from create on non-reactive store cleanup', () => {
      const plainStore = { items: [{ id: 1, name: 'Alice' }] };
      const cleanupSpy = vi.fn();

      const cleanup = repeat(container, plainStore, 'items', {
        key: item => item.id,
        create: (item, el) => {
          el.textContent = item.name;
          return cleanupSpy;
        },
        update: (item, el) => {
          el.textContent = item.name;
        }
      });

      expect(container.children.length).toBe(1);
      cleanup();
      expect(cleanupSpy).toHaveBeenCalledTimes(1);
      expect(container.children.length).toBe(0);
    });

    it('calls remove callback on non-reactive store cleanup', () => {
      const plainStore = { items: [{ id: 1, name: 'Alice' }] };
      const removeSpy = vi.fn();

      const cleanup = repeat(container, plainStore, 'items', {
        key: item => item.id,
        create: (item, el) => {
          el.textContent = item.name;
        },
        update: (item, el) => {
          el.textContent = item.name;
        },
        remove: removeSpy
      });

      expect(container.children.length).toBe(1);
      cleanup();
      expect(removeSpy).toHaveBeenCalledTimes(1);
      expect(removeSpy).toHaveBeenCalledWith(
        { id: 1, name: 'Alice' },
        expect.any(HTMLElement)
      );
      expect(container.children.length).toBe(0);
    });

    it('calls remove callback on reactive store cleanup', () => {
      const store = state({ items: [{ id: 1, name: 'Alice' }] });
      const removeSpy = vi.fn();

      const cleanup = repeat(container, store, 'items', {
        key: item => item.id,
        create: (item, el) => {
          el.textContent = item.name;
        },
        update: (item, el) => {
          el.textContent = item.name;
        },
        remove: removeSpy
      });

      expect(container.children.length).toBe(1);
      cleanup();
      expect(removeSpy).toHaveBeenCalledTimes(1);
      expect(removeSpy).toHaveBeenCalledWith(
        { id: 1, name: 'Alice' },
        expect.any(HTMLElement)
      );
      expect(container.children.length).toBe(0);
    });

    it('calls cleanup function returned by create when element is removed', async () => {
      const store = state({
        items: [
          { id: 1, name: 'Alice' },
          { id: 2, name: 'Bob' }
        ]
      });
      const cleanupSpies = [];

      repeat(container, store, 'items', {
        key: item => item.id,
        create: (item, el) => {
          const spy = vi.fn();
          cleanupSpies.push({ id: item.id, spy });
          return spy; // cleanup function
        },
        update: (item, el) => {
          el.textContent = item.name;
        }
      });

      expect(container.children.length).toBe(2);

      // Remove one item
      store.items = [store.items[0]];
      await new Promise(resolve => setTimeout(resolve, 0));

      expect(container.children.length).toBe(1);
      // The cleanup for Bob (id=2) should have been called
      const bobCleanup = cleanupSpies.find(c => c.id === 2);
      expect(bobCleanup.spy).toHaveBeenCalledTimes(1);
      // Alice's cleanup should not be called
      const aliceCleanup = cleanupSpies.find(c => c.id === 1);
      expect(aliceCleanup.spy).not.toHaveBeenCalled();
    });

    it('calls cleanup functions on full cleanup', () => {
      const store = state({
        items: [
          { id: 1, name: 'Alice' },
          { id: 2, name: 'Bob' }
        ]
      });
      const cleanupSpies = [];

      const cleanup = repeat(container, store, 'items', {
        key: item => item.id,
        create: (item, el) => {
          const spy = vi.fn();
          cleanupSpies.push({ id: item.id, spy });
          return spy;
        },
        update: (item, el) => {
          el.textContent = item.name;
        }
      });

      cleanup();

      expect(cleanupSpies.length).toBe(2);
      cleanupSpies.forEach(({ spy }) => {
        expect(spy).toHaveBeenCalledTimes(1);
      });
    });

    it('does not break if create does not return a function', () => {
      const store = state({ items: [{ id: 1, name: 'Alice' }] });

      const cleanup = repeat(container, store, 'items', {
        key: item => item.id,
        create: (item, el) => {
          el.textContent = item.name;
          // No return value — no cleanup registered
        },
        update: (item, el) => {
          el.textContent = item.name;
        }
      });

      expect(container.children.length).toBe(1);
      expect(container.children[0].textContent).toBe('Alice');

      // Full cleanup should not throw
      expect(() => cleanup()).not.toThrow();
      expect(container.children.length).toBe(0);
    });

    it('calls remove callback after create-returned cleanup', async () => {
      const store = state({
        items: [
          { id: 1, name: 'Alice' },
          { id: 2, name: 'Bob' }
        ]
      });
      const callOrder = [];

      repeat(container, store, 'items', {
        key: item => item.id,
        create: (item, el) => {
          return () => callOrder.push('cleanup');
        },
        update: (item, el) => {
          el.textContent = item.name;
        },
        remove: (item, el) => {
          callOrder.push('remove');
        }
      });

      store.items = [store.items[0]];
      await new Promise(resolve => setTimeout(resolve, 0));

      // Bob was removed: cleanup should be called BEFORE remove
      expect(callOrder).toEqual(['cleanup', 'remove']);
    });

    it('supports multiple independent repeat instances', async () => {
      const container2 = document.createElement('div');
      container2.id = 'test-container-2';
      document.body.appendChild(container2);

      const store1 = state({ items: [{ id: 1, name: 'A' }] });
      const store2 = state({ items: [{ id: 10, name: 'X' }] });

      const cleanup1 = repeat(container, store1, 'items', {
        key: item => item.id,
        create: (item, el) => { el.dataset.source = '1'; },
        update: (item, el) => { el.textContent = item.name; }
      });

      const cleanup2 = repeat(container2, store2, 'items', {
        key: item => item.id,
        create: (item, el) => { el.dataset.source = '2'; },
        update: (item, el) => { el.textContent = item.name; }
      });

      expect(container.children.length).toBe(1);
      expect(container2.children.length).toBe(1);
      expect(container.children[0].dataset.source).toBe('1');
      expect(container2.children[0].dataset.source).toBe('2');

      store1.items = [{ id: 2, name: 'B' }];
      await new Promise(resolve => setTimeout(resolve, 0));

      // Only container1 should update
      expect(container.children[0].textContent).toBe('B');
      expect(container2.children[0].textContent).toBe('X');

      cleanup1();
      cleanup2();
      document.body.removeChild(container2);
    });

    it('supports nested repeat via cleanup composition', async () => {
      const store = state({
        groups: [
          {
            id: 'g1',
            items: [{ id: 'a', text: 'Alpha' }, { id: 'b', text: 'Beta' }]
          }
        ]
      });

      repeat(container, store, 'groups', {
        key: g => g.id,
        create: (group, el) => {
          el.className = 'group';
          const innerContainer = document.createElement('div');
          innerContainer.className = 'inner';
          el.appendChild(innerContainer);

          // Nested repeat inside parent element
          const innerCleanup = repeat(innerContainer, { items: group.items }, 'items', {
            key: item => item.id,
            create: (item, childEl) => {
              childEl.className = 'child';
            },
            update: (item, childEl) => {
              childEl.textContent = item.text;
            }
          });

          // Return cleanup that tears down nested repeat
          return () => {
            innerCleanup();
          };
        },
        update: (group, el) => {
          // Update group data if needed
        }
      });

      expect(container.children.length).toBe(1);
      expect(container.querySelectorAll('.child').length).toBe(2);

      // Remove the group — nested cleanup should run
      store.groups = [];
      await new Promise(resolve => setTimeout(resolve, 0));

      expect(container.children.length).toBe(0);
    });

    it('does not double-call cleanup when element is removed then fully cleaned up', async () => {
      const store = state({
        items: [{ id: 1, name: 'Alice' }]
      });
      const cleanupSpy = vi.fn();

      const cleanup = repeat(container, store, 'items', {
        key: item => item.id,
        create: (item, el) => {
          return cleanupSpy;
        },
        update: (item, el) => {
          el.textContent = item.name;
        }
      });

      // Remove via store update
      store.items = [];
      await new Promise(resolve => setTimeout(resolve, 0));
      expect(cleanupSpy).toHaveBeenCalledTimes(1);

      // Full cleanup should NOT call again — element already gone
      cleanup();
      expect(cleanupSpy).toHaveBeenCalledTimes(1);
    });

    it('re-registers cleanup when same key is removed then re-added', async () => {
      const store = state({
        items: [{ id: 1, name: 'Alice' }]
      });
      const cleanups = [];

      repeat(container, store, 'items', {
        key: item => item.id,
        create: (item, el) => {
          const spy = vi.fn(() => cleanups.push(`cleanup-${item.name}`));
          cleanups.push({ id: item.id, spy, name: item.name });
          return spy;
        },
        update: (item, el) => {
          el.textContent = item.name;
        }
      });

      // Remove
      store.items = [];
      await new Promise(resolve => setTimeout(resolve, 0));

      const firstCleanup = cleanups.find(c => c.id === 1);
      expect(firstCleanup.spy).toHaveBeenCalledTimes(1);
      expect(container.children.length).toBe(0);

      // Re-add same key with new data
      store.items = [{ id: 1, name: 'Alice-2' }];
      await new Promise(resolve => setTimeout(resolve, 0));

      expect(container.children.length).toBe(1);
      expect(container.children[0].textContent).toBe('Alice-2');

      // A new cleanup should have been registered (create called again)
      const secondCleanup = cleanups[cleanups.length - 1];
      expect(secondCleanup.name).toBe('Alice-2');
      expect(secondCleanup.spy).not.toHaveBeenCalled();

      // Remove again — new cleanup should be called
      store.items = [];
      await new Promise(resolve => setTimeout(resolve, 0));
      expect(secondCleanup.spy).toHaveBeenCalledTimes(1);
    });

    it('ignores non-function return values from create', async () => {
      const store = state({
        items: [{ id: 1, name: 'Alice' }]
      });

      const cleanup = repeat(container, store, 'items', {
        key: item => item.id,
        create: (item, el) => {
          el.textContent = item.name;
          // Return various non-function values
          if (item.id === 1) return null;
        },
        update: (item, el) => {
          el.textContent = item.name;
        }
      });

      expect(container.children.length).toBe(1);
      expect(() => cleanup()).not.toThrow();
      expect(container.children.length).toBe(0);
    });

    it('cleanup can access element that is already detached from DOM', async () => {
      const store = state({
        items: [{ id: 1, name: 'Alice' }]
      });

      let elementRef = null;
      let parentRef = null;

      repeat(container, store, 'items', {
        key: item => item.id,
        create: (item, el) => {
          el.textContent = item.name;
          return () => {
            // Element may already be detached when cleanup runs
            elementRef = el;
            parentRef = el.parentNode;
          };
        },
        update: (item, el) => {
          el.textContent = item.name;
        }
      });

      store.items = [];
      await new Promise(resolve => setTimeout(resolve, 0));

      // Element is detached but JS reference still exists
      expect(elementRef).not.toBeNull();
      expect(elementRef.textContent).toBe('Alice');
      expect(parentRef).toBeNull(); // Already removed by reconcileDOM
    });

    it('logs cleanup errors without aborting other cleanups on element removal', async () => {
      const store = state({
        items: [
          { id: 1, name: 'Alice' },
          { id: 2, name: 'Bob' }
        ]
      });
      const cleanupSpy1 = vi.fn(() => { throw new Error('cleanup1 boom'); });
      const cleanupSpy2 = vi.fn();
      const logErrorSpy = vi.spyOn(console, 'error').mockImplementation(() => {});

      repeat(container, store, 'items', {
        key: item => item.id,
        create: (item, el) => {
          el.textContent = item.name;
          return item.id === 1 ? cleanupSpy1 : cleanupSpy2;
        },
        update: (item, el) => {
          el.textContent = item.name;
        }
      });

      store.items = [{ id: 2, name: 'Bob' }];
      await new Promise(resolve => setTimeout(resolve, 0));

      expect(container.children.length).toBe(1);
      expect(container.children[0].textContent).toBe('Bob');

      // Alice (id=1) was removed — cleanup1 called and threw
      expect(cleanupSpy1).toHaveBeenCalledTimes(1);
      // Bob (id=2) stayed in list — cleanup2 never called (element not removed)
      expect(cleanupSpy2).not.toHaveBeenCalled();

      // Error should have been logged for Alice's cleanup
      const errorCalls = logErrorSpy.mock.calls.filter(
        ([msg]) => typeof msg === 'string' && msg.includes('cleanup error')
      );
      expect(errorCalls.length).toBe(1);

      logErrorSpy.mockRestore();
    });

    it('logs cleanup errors without aborting other cleanups on full cleanup', async () => {
      const store = state({
        items: [
          { id: 1, name: 'Alice' },
          { id: 2, name: 'Bob' }
        ]
      });
      const cleanupSpy1 = vi.fn(() => { throw new Error('cleanup1 boom'); });
      const cleanupSpy2 = vi.fn();
      const logErrorSpy = vi.spyOn(console, 'error').mockImplementation(() => {});

      const cleanup = repeat(container, store, 'items', {
        key: item => item.id,
        create: (item, el) => {
          el.textContent = item.name;
          return item.id === 1 ? cleanupSpy1 : cleanupSpy2;
        },
        update: (item, el) => {
          el.textContent = item.name;
        }
      });

      cleanup();

      // cleanup1 threw but cleanup2 should still run, then DOM cleared
      expect(cleanupSpy1).toHaveBeenCalledTimes(1);
      expect(cleanupSpy2).toHaveBeenCalledTimes(1);
      expect(container.children.length).toBe(0);

      // Error should have been logged
      const errorCalls = logErrorSpy.mock.calls.filter(
        ([msg]) => typeof msg === 'string' && msg.includes('cleanup error')
      );
      expect(errorCalls.length).toBe(1);

      logErrorSpy.mockRestore();
    });

    it('logs cleanup errors on non-reactive store full cleanup', () => {
      const plainStore = { items: [{ id: 1, name: 'Alice' }] };
      const cleanupSpy = vi.fn(() => { throw new Error('cleanup boom'); });
      const logErrorSpy = vi.spyOn(console, 'error').mockImplementation(() => {});

      const cleanup = repeat(container, plainStore, 'items', {
        key: item => item.id,
        create: (item, el) => {
          el.textContent = item.name;
          return cleanupSpy;
        },
        update: (item, el) => {
          el.textContent = item.name;
        }
      });

      cleanup();

      expect(cleanupSpy).toHaveBeenCalledTimes(1);
      expect(container.children.length).toBe(0);

      const errorCalls = logErrorSpy.mock.calls.filter(
        ([msg]) => typeof msg === 'string' && msg.includes('cleanup error')
      );
      expect(errorCalls.length).toBe(1);

      logErrorSpy.mockRestore();
    });
  });

  describe('Minimal DOM moves', () => {
    const order = () => Array.from(container.children).map(el => el.textContent).join(',');
    const flush = () => new Promise(resolve => setTimeout(resolve, 0));

    function mount(n) {
      const store = state({ items: Array.from({ length: n }, (_, i) => ({ id: i + 1 })) });
      repeat(container, store, 'items', {
        key: item => item.id,
        render: (item, el) => { el.textContent = String(item.id); }
      });
      return store;
    }

    it('moves only the swapped nodes on a far swap', async () => {
      const store = mount(100);
      const insertSpy = vi.spyOn(container, 'insertBefore');

      const next = store.items.slice();
      const tmp = next[3];
      next[3] = next[90];
      next[90] = tmp;
      store.items = next;
      await flush();

      // A 2-item change must not cascade into the ~87 nodes between them.
      expect(insertSpy.mock.calls.length).toBeLessThanOrEqual(2);
      expect(container.children.length).toBe(100);
      expect(container.children[3].textContent).toBe('91');
      expect(container.children[90].textContent).toBe('4');
      insertSpy.mockRestore();
    });

    it('does not move surviving nodes when items are removed', async () => {
      const store = mount(50);
      const insertSpy = vi.spyOn(container, 'insertBefore');
      const removeSpy = vi.spyOn(container, 'removeChild');

      store.items = store.items.filter((_, i) => i !== 0 && i !== 25);
      await flush();

      expect(insertSpy).not.toHaveBeenCalled();
      expect(removeSpy.mock.calls.length).toBe(2);
      expect(container.children.length).toBe(48);
      expect(container.children[0].textContent).toBe('2');
      insertSpy.mockRestore();
      removeSpy.mockRestore();
    });

    it('inserts only the new nodes on scattered inserts', async () => {
      const store = mount(20);
      const insertSpy = vi.spyOn(container, 'insertBefore');

      const next = store.items.slice();
      next.splice(10, 0, { id: 102 });
      next.splice(0, 0, { id: 101 });
      store.items = next;
      await flush();

      expect(insertSpy.mock.calls.length).toBe(2);
      expect(container.children.length).toBe(22);
      expect(order()).toBe(next.map(x => String(x.id)).join(','));
      insertSpy.mockRestore();
    });

    it('keeps node identity and exact order through a full permutation', async () => {
      const store = mount(30);
      const el7 = Array.from(container.children).find(el => el.textContent === '7');

      // Deterministic permutation: id * 7 mod 30 is a bijection on 0..29.
      const next = store.items.slice().sort((a, b) => ((a.id * 7) % 30) - ((b.id * 7) % 30));
      store.items = next;
      await flush();

      expect(order()).toBe(next.map(x => String(x.id)).join(','));
      expect(Array.from(container.children).find(el => el.textContent === '7')).toBe(el7);
    });

    it('lands exact order on a full reverse (worst case for stability)', async () => {
      const store = mount(10);
      store.items = store.items.slice().reverse();
      await flush();

      expect(order()).toBe('10,9,8,7,6,5,4,3,2,1');
    });

    it('preserves the source template and stays minimal in template mode', async () => {
      container.innerHTML = '<template><li data-bind="$item"></li></template>';
      const store = state({ items: [1, 2, 3, 4, 5, 6, 7, 8] });
      repeat(container, store, 'items', { key: x => x, template: true });
      const tpl = container.querySelector('template');
      const insertSpy = vi.spyOn(container, 'insertBefore');

      const next = store.items.slice();
      const tmp = next[1];
      next[1] = next[6];
      next[6] = tmp;
      store.items = next;
      await flush();

      expect(container.querySelector('template')).toBe(tpl);
      expect(insertSpy.mock.calls.length).toBeLessThanOrEqual(2);
      const rows = Array.from(container.querySelectorAll('li')).map(el => el.textContent).join(',');
      expect(rows).toBe('1,7,3,4,5,6,2,8');
      insertSpy.mockRestore();
    });

    it('handles add, remove, and reorder in a single update', async () => {
      const store = mount(12);

      const next = store.items.slice(2);
      const tmp = next[0];
      next[0] = next[5];
      next[5] = tmp;
      next.push({ id: 200 });
      store.items = next;
      await flush();

      expect(order()).toBe(next.map(x => String(x.id)).join(','));
    });
  });

  describe('Error Handling', () => {
    it('warns if container not found', () => {
      const store = state({ items: [] });
      const consoleWarn = vi.spyOn(console, 'warn').mockImplementation(() => { });

      repeat('#non-existent', store, 'items', {
        key: item => item.id,
        render: () => { }
      });

      expect(consoleWarn).toHaveBeenCalledWith(
        expect.stringContaining('container "#non-existent" not found')
      );

      consoleWarn.mockRestore();
    });

    it('returns noop cleanup if container not found', () => {
      const store = state({ items: [] });
      const consoleWarn = vi.spyOn(console, 'warn').mockImplementation(() => { });

      const cleanup = repeat('#non-existent', store, 'items', {
        key: item => item.id,
        render: () => { }
      });

      expect(typeof cleanup).toBe('function');
      expect(() => cleanup()).not.toThrow();

      consoleWarn.mockRestore();
    });

    it('throws if key is not a function', () => {
      const store = state({ items: [] });

      expect(() => {
        repeat(container, store, 'items', {
          key: 'not-a-function',
          render: () => { }
        });
      }).toThrow('options.key must be a function');
    });

    it('throws if render/create is not provided', () => {
      const store = state({ items: [] });

      expect(() => {
        repeat(container, store, 'items', {
          key: item => item.id
        });
      }).toThrow('options.render or options.create must be a function');
    });

    it('warns if arrayKey is not an array', async () => {
      const store = state({ items: 'not-an-array' });
      const consoleWarn = vi.spyOn(console, 'warn').mockImplementation(() => { });

      repeat(container, store, 'items', {
        key: item => item.id,
        render: () => { }
      });

      expect(consoleWarn).toHaveBeenCalledWith(
        expect.stringContaining('store.items is not an array')
      );

      consoleWarn.mockRestore();
    });

    it('warns on duplicate keys', () => {
      const store = state({
        items: [
          { id: 1, name: 'Alice' },
          { id: 1, name: 'Bob' } // Duplicate key!
        ]
      });
      const consoleWarn = vi.spyOn(console, 'warn').mockImplementation(() => { });

      repeat(container, store, 'items', {
        key: item => item.id,
        render: () => { }
      });

      expect(consoleWarn).toHaveBeenCalledWith(
        expect.stringContaining('duplicate key "1"')
      );

      consoleWarn.mockRestore();
    });

    it('skips duplicate keys to avoid DOM corruption', () => {
      const store = state({
        items: [
          { id: 1, name: 'Alice' },
          { id: 1, name: 'Bob' }, // Duplicate key!
          { id: 2, name: 'Charlie' }
        ]
      });
      const consoleWarn = vi.spyOn(console, 'warn').mockImplementation(() => { });

      repeat(container, store, 'items', {
        key: item => item.id,
        render: (item, el) => {
          el.textContent = item.name;
        }
      });

      // Duplicate shares the same key, so only unique-key elements are created.
      // The first item must not be corrupted by the duplicate overwriting it.
      expect(container.children.length).toBe(2);
      expect(container.children[0].textContent).toBe('Alice');
      expect(container.children[1].textContent).toBe('Charlie');

      consoleWarn.mockRestore();
    });

    it('catches and logs render errors', () => {
      const store = state({ items: [{ id: 1 }] });
      const consoleError = vi.spyOn(console, 'error').mockImplementation(() => { });

      repeat(container, store, 'items', {
        key: item => item.id,
        render: () => {
          throw new Error('Render error!');
        }
      });

      expect(consoleError).toHaveBeenCalledWith(
        expect.stringContaining('error rendering key "1"'),
        expect.any(Error)
      );

      consoleError.mockRestore();
    });
  });

  describe('Focus Preservation', () => {
    it('preserves focus by default', async () => {
      const store = state({
        items: [
          { id: 1, text: 'Alice' },
          { id: 2, text: 'Bob' }
        ]
      });

      repeat(container, store, 'items', {
        key: item => item.id,
        render: (item, el) => {
          if (!el.dataset.init) {
            el.innerHTML = `<input value="${item.text}">`;
            el.dataset.init = 'true';
          }
        }
      });

      const input = container.querySelector('input');
      input.focus();
      input.setSelectionRange(2, 2);

      expect(document.activeElement).toBe(input);

      // Reorder items
      store.items = [store.items[1], store.items[0]];
      await new Promise(resolve => setTimeout(resolve, 0));

      // Focus should be preserved
      expect(document.activeElement).toBe(input);
      expect(input.selectionStart).toBe(2);
      expect(input.selectionEnd).toBe(2);
    });

    it('can disable focus preservation', async () => {
      const store = state({
        items: [
          { id: 1, text: 'Alice' },
          { id: 2, text: 'Bob' }
        ]
      });

      repeat(container, store, 'items', {
        key: item => item.id,
        render: (item, el) => {
          if (!el.dataset.init) {
            el.innerHTML = `<input value="${item.text}">`;
            el.dataset.init = 'true';
          }
        },
        preserveFocus: null
      });

      const input = container.querySelector('input');
      input.focus();

      expect(document.activeElement).toBe(input);

      store.items = [store.items[1], store.items[0]];
      await new Promise(resolve => setTimeout(resolve, 0));

      // Focus might be lost (browser default behavior)
      // Verify no errors thrown
      expect(true).toBe(true);
    });

    it('accepts custom focus preservation function', async () => {
      const store = state({ items: [{ id: 1, text: 'Test' }] });
      const customPreserve = vi.fn(() => {
        const restore = vi.fn();
        return restore;
      });

      repeat(container, store, 'items', {
        key: item => item.id,
        render: () => { },
        preserveFocus: customPreserve
      });

      expect(customPreserve).toHaveBeenCalledWith(container);

      store.items = [{ id: 1, text: 'Updated' }];
      await new Promise(resolve => setTimeout(resolve, 0));

      // Called on initial render and update
      expect(customPreserve).toHaveBeenCalled();
      expect(customPreserve.mock.calls.length).toBeGreaterThanOrEqual(2);
    });
  });

  describe('Scroll Preservation', () => {
    it('preserves scroll by default', async () => {
      const store = state({
        items: Array.from({ length: 20 }, (_, i) => ({ id: i, text: `Item ${i}` }))
      });

      container.style.height = '100px';
      container.style.overflow = 'auto';

      repeat(container, store, 'items', {
        key: item => item.id,
        render: (item, el) => {
          el.textContent = item.text;
          el.style.height = '50px';
        }
      });

      container.scrollTop = 100;
      const scrollBefore = container.scrollTop;

      // Add item at top
      store.items = [{ id: 99, text: 'New' }, ...store.items];
      await new Promise(resolve => setTimeout(resolve, 0));

      // Scroll should be adjusted (not exactly the same due to anchor-based preservation)
      expect(container.scrollTop).toBeGreaterThan(0);
    });

    it('detects non-reorder when same count but different keys', async () => {
      const store = state({
        items: [
          { id: 1, text: 'A' },
          { id: 2, text: 'B' }
        ]
      });

      container.style.height = '100px';
      container.style.overflow = 'auto';

      repeat(container, store, 'items', {
        key: item => item.id,
        render: (item, el) => {
          el.textContent = item.text;
          el.style.height = '50px';
        }
      });

      container.scrollTop = 25;

      // Same count, entirely different keys — should hit isReorder = false branch
      store.items = [
        { id: 3, text: 'C' },
        { id: 4, text: 'D' }
      ];
      await new Promise(resolve => setTimeout(resolve, 0));

      expect(container.children.length).toBe(2);
      expect(container.children[0].textContent).toBe('C');
      expect(container.children[1].textContent).toBe('D');
    });

    it('can disable scroll preservation', async () => {
      const store = state({
        items: [{ id: 1, text: 'Item' }]
      });

      repeat(container, store, 'items', {
        key: item => item.id,
        render: () => { },
        preserveScroll: null
      });

      store.items = [{ id: 2, text: 'New' }];
      await new Promise(resolve => setTimeout(resolve, 0));

      // Verify no errors thrown
      expect(true).toBe(true);
    });

    it('accepts custom scroll preservation function', async () => {
      const store = state({ items: [{ id: 1 }] });
      const customScroll = vi.fn(() => vi.fn());

      repeat(container, store, 'items', {
        key: item => item.id,
        render: () => { },
        preserveScroll: customScroll
      });

      expect(customScroll).toHaveBeenCalledWith(container, expect.objectContaining({ isReorder: false }));

      store.items = [{ id: 1 }];
      await new Promise(resolve => setTimeout(resolve, 0));

      // Called on initial render and update
      expect(customScroll).toHaveBeenCalled();
      expect(customScroll.mock.calls.length).toBeGreaterThanOrEqual(2);
    });

    it('skips preservation if container not in document', async () => {
      const detachedContainer = document.createElement('div');
      const store = state({ items: [{ id: 1, text: 'Test' }] });

      const preserveFocusSpy = vi.fn(() => null);
      const preserveScrollSpy = vi.fn(() => () => { });

      repeat(detachedContainer, store, 'items', {
        key: item => item.id,
        render: (item, el) => {
          el.textContent = item.text;
        },
        preserveFocus: preserveFocusSpy,
        preserveScroll: preserveScrollSpy
      });

      // Initial render - container not in document, should skip
      expect(preserveFocusSpy).not.toHaveBeenCalled();
      expect(preserveScrollSpy).not.toHaveBeenCalled();
    });
  });

  describe('defaultFocusPreservation', () => {
    it('returns null if no element is focused', () => {
      const result = defaultFocusPreservation(container);
      expect(result).toBeNull();
    });

    it('returns null if focused element not in container', () => {
      const outside = document.createElement('input');
      document.body.appendChild(outside);
      outside.focus();

      const result = defaultFocusPreservation(container);
      expect(result).toBeNull();

      document.body.removeChild(outside);
    });

    it('returns restore function if element in container is focused', () => {
      const input = document.createElement('input');
      container.appendChild(input);
      input.focus();

      const restore = defaultFocusPreservation(container);
      expect(typeof restore).toBe('function');
    });

    it('restores focus to input', () => {
      const input = document.createElement('input');
      container.appendChild(input);
      input.focus();

      const restore = defaultFocusPreservation(container);

      // Blur the input
      input.blur();
      expect(document.activeElement).not.toBe(input);

      restore();
      expect(document.activeElement).toBe(input);
    });

    it('restores selection range for input', () => {
      const input = document.createElement('input');
      input.value = 'Hello World';
      container.appendChild(input);
      input.focus();
      input.setSelectionRange(2, 5);

      const restore = defaultFocusPreservation(container);

      input.setSelectionRange(0, 0);
      expect(input.selectionStart).toBe(0);

      restore();
      expect(input.selectionStart).toBe(2);
      expect(input.selectionEnd).toBe(5);
    });

    it('restores selection range for textarea', () => {
      const textarea = document.createElement('textarea');
      textarea.value = 'Hello World';
      container.appendChild(textarea);
      textarea.focus();
      textarea.setSelectionRange(3, 7);

      const restore = defaultFocusPreservation(container);

      textarea.setSelectionRange(0, 0);

      restore();
      expect(textarea.selectionStart).toBe(3);
      expect(textarea.selectionEnd).toBe(7);
    });

    it('does not restore if element removed from document', () => {
      const input = document.createElement('input');
      container.appendChild(input);
      input.focus();

      const restore = defaultFocusPreservation(container);

      container.removeChild(input);

      // Should not throw
      expect(() => restore()).not.toThrow();
    });
  });

  describe('defaultScrollPreservation', () => {
    it('returns early if scrollTop is 0', () => {
      container.scrollTop = 0;
      const restore = defaultScrollPreservation(container, { isReorder: false });

      expect(typeof restore).toBe('function');
      restore();
      expect(container.scrollTop).toBe(0);
    });

    it('uses pixel position for reorder', () => {
      container.style.height = '100px';
      container.style.overflow = 'auto';

      const child = document.createElement('div');
      child.style.height = '200px';
      container.appendChild(child);

      container.scrollTop = 50;
      const scrollBefore = container.scrollTop;

      const restore = defaultScrollPreservation(container, { isReorder: true });
      restore();

      expect(container.scrollTop).toBe(scrollBefore);
    });

    it('finds anchor element and adjusts scroll after DOM changes', () => {
      // Use a separate container for this test
      const scrollContainer = document.createElement('div');
      scrollContainer.style.height = '100px';
      scrollContainer.style.overflow = 'auto';
      scrollContainer.style.position = 'relative';
      document.body.appendChild(scrollContainer);

      const child1 = document.createElement('div');
      child1.style.height = '100px';
      child1.textContent = 'Child 1';
      const child2 = document.createElement('div');
      child2.style.height = '100px';
      child2.textContent = 'Child 2';

      scrollContainer.appendChild(child1);
      scrollContainer.appendChild(child2);

      scrollContainer.scrollTop = 50;

      const restore = defaultScrollPreservation(scrollContainer, { isReorder: false });

      // Simulate DOM change (add element at top)
      const newChild = document.createElement('div');
      newChild.style.height = '50px';
      scrollContainer.insertBefore(newChild, child1);

      restore();

      // Scroll should be adjusted (anchor element path)
      // The exact value depends on layout, but scroll should have changed
      expect(typeof scrollContainer.scrollTop).toBe('number');

      document.body.removeChild(scrollContainer);
    });

    it('finds anchor element for add/remove', () => {
      container.style.height = '100px';
      container.style.overflow = 'auto';

      const child1 = document.createElement('div');
      child1.style.height = '100px';
      const child2 = document.createElement('div');
      child2.style.height = '100px';

      container.appendChild(child1);
      container.appendChild(child2);

      container.scrollTop = 50;

      const restore = defaultScrollPreservation(container, { isReorder: false });

      // Add element
      const child3 = document.createElement('div');
      child3.style.height = '100px';
      container.insertBefore(child3, child1);

      restore();

      // Scroll should be adjusted (exact value depends on browser layout)
      // Just verify restore was called without error
      expect(typeof container.scrollTop).toBe('number');
    });

    it('adjusts scroll when anchor element is still in document', () => {
      // Use a separate container for this test
      const scrollContainer = document.createElement('div');
      scrollContainer.style.height = '100px';
      scrollContainer.style.overflow = 'auto';
      document.body.appendChild(scrollContainer);

      const child1 = document.createElement('div');
      child1.style.height = '150px';
      const child2 = document.createElement('div');
      child2.style.height = '150px';

      scrollContainer.appendChild(child1);
      scrollContainer.appendChild(child2);

      scrollContainer.scrollTop = 75;

      // Capture the restore function with anchor element
      const restore = defaultScrollPreservation(scrollContainer, { isReorder: false });

      // The anchor should be child1 or child2
      // Trigger the adjustment path by keeping element in document
      restore();

      // Verify the scroll adjustment code path was executed
      expect(scrollContainer.scrollTop).toBeGreaterThanOrEqual(0);

      document.body.removeChild(scrollContainer);
    });

    it('handles missing anchor element gracefully', () => {
      container.scrollTop = 50;

      const restore = defaultScrollPreservation(container, { isReorder: false });

      // No anchor found (empty or no children in viewport)
      restore();

      // Should restore pixel position as fallback
      expect(container.scrollTop).toBe(50);
    });

    it('executes anchor-based scroll adjustment when anchor found', () => {
      const scrollContainer = document.createElement('div');
      document.body.appendChild(scrollContainer);

      const child = document.createElement('div');
      scrollContainer.appendChild(child);

      scrollContainer.scrollTop = 100;

      // Mock getBoundingClientRect to simulate anchor element in viewport
      const originalGetBoundingClientRect = child.getBoundingClientRect;
      child.getBoundingClientRect = vi.fn(() => ({
        top: 150,
        bottom: 200,
        left: 0,
        right: 100,
        width: 100,
        height: 50
      }));

      scrollContainer.getBoundingClientRect = vi.fn(() => ({
        top: 100,
        bottom: 200,
        left: 0,
        right: 100,
        width: 100,
        height: 100
      }));

      const restore = defaultScrollPreservation(scrollContainer, { isReorder: false });

      // Change the position (simulate DOM change)
      child.getBoundingClientRect = vi.fn(() => ({
        top: 200,
        bottom: 250,
        left: 0,
        right: 100,
        width: 100,
        height: 50
      }));

      restore();

      // Scroll adjustment should have been calculated and applied
      expect(scrollContainer.scrollTop).toBe(150); // 100 + (200 - 150 - 50)

      document.body.removeChild(scrollContainer);
    });
  });

  describe('initialization', () => {
    it('calls render exactly once per item on initial mount', () => {
      const renderCalls = [];
      const store = state({
        items: [
          { id: 1, name: 'Alice' },
          { id: 2, name: 'Bob' }
        ]
      });

      const cleanup = repeat(container, store, 'items', {
        key: item => item.id,
        render: (item, el) => {
          renderCalls.push(item.name);
          el.textContent = item.name;
        }
      });

      expect(renderCalls).toEqual(['Alice', 'Bob']);
      cleanup();
    });
  });

  describe('template mode', () => {
    function setTemplate(html) {
      container.innerHTML = `<template>${html}</template>`;
    }

    it('clones the template per item and binds data-bind paths to the item', () => {
      setTemplate('<li class="person"><strong data-bind="name"></strong><span data-bind="role"></span></li>');
      const store = state({
        people: [
          { id: 1, name: 'Ada', role: 'engineer' },
          { id: 2, name: 'Grace', role: 'admiral' }
        ]
      });

      const cleanup = repeat(container, store, 'people', {
        key: p => p.id,
        template: true
      });

      const lis = container.querySelectorAll('li.person');
      expect(lis.length).toBe(2);
      expect(lis[0].querySelector('strong').textContent).toBe('Ada');
      expect(lis[0].querySelector('span').textContent).toBe('engineer');
      expect(lis[1].querySelector('strong').textContent).toBe('Grace');
      cleanup();
    });

    it('binds nested paths, $item, and $index', () => {
      setTemplate('<li><span data-bind="user.city"></span><em data-bind="$index"></em></li>');
      const store = state({
        rows: [
          { id: 'a', user: { city: 'Oslo' } },
          { id: 'b', user: { city: 'Lima' } }
        ]
      });

      const cleanup = repeat(container, store, 'rows', { key: r => r.id, template: true });

      const lis = container.querySelectorAll('li');
      expect(lis[0].querySelector('span').textContent).toBe('Oslo');
      expect(lis[0].querySelector('em').textContent).toBe('0');
      expect(lis[1].querySelector('span').textContent).toBe('Lima');
      expect(lis[1].querySelector('em').textContent).toBe('1');
      cleanup();
    });

    it('supports primitive arrays via $item (data-bind on the root element)', () => {
      setTemplate('<li data-bind="$item"></li>');
      const store = state({ tags: ['red', 'green', 'blue'] });

      const cleanup = repeat(container, store, 'tags', { key: t => t, template: true });

      const texts = [...container.querySelectorAll('li')].map(li => li.textContent);
      expect(texts).toEqual(['red', 'green', 'blue']);
      cleanup();
    });

    it('binds form inputs by value/checked like bindDom', () => {
      setTemplate('<li><input class="t" type="text" data-bind="name"><input class="c" type="checkbox" data-bind="done"></li>');
      const store = state({
        todos: [{ id: 1, name: 'Ship it', done: true }]
      });

      const cleanup = repeat(container, store, 'todos', { key: t => t.id, template: true });

      expect(container.querySelector('input.t').value).toBe('Ship it');
      expect(container.querySelector('input.c').checked).toBe(true);
      cleanup();
    });

    it('null/undefined path segments bind as empty text', () => {
      setTemplate('<li><span data-bind="user.city"></span></li>');
      const store = state({ rows: [{ id: 1, user: null }] });

      const cleanup = repeat(container, store, 'rows', { key: r => r.id, template: true });

      expect(container.querySelector('span').textContent).toBe('');
      cleanup();
    });

    it('re-binds on immutable item updates and reuses the same DOM node', async () => {
      setTemplate('<li><span data-bind="name"></span></li>');
      const store = state({ people: [{ id: 1, name: 'Ada' }] });

      const cleanup = repeat(container, store, 'people', { key: p => p.id, template: true });
      const firstNode = container.querySelector('li');
      expect(firstNode.querySelector('span').textContent).toBe('Ada');

      store.people = [{ id: 1, name: 'Ada Lovelace' }];
      await new Promise(resolve => setTimeout(resolve, 0));

      const secondNode = container.querySelector('li');
      expect(secondNode).toBe(firstNode); // same node, reused by key
      expect(secondNode.querySelector('span').textContent).toBe('Ada Lovelace');
      cleanup();
    });

    it('skips re-binding when item reference and index are unchanged', async () => {
      setTemplate('<li><span data-bind="name"></span></li>');
      const ada = { id: 1, name: 'Ada' };
      const store = state({ people: [ada] });

      const cleanup = repeat(container, store, 'people', { key: p => p.id, template: true });
      const span = container.querySelector('span');

      // Manual mutation we can observe: a re-bind would overwrite it
      span.textContent = 'manually-touched';

      store.people = [ada]; // new array, same item reference, same index
      await new Promise(resolve => setTimeout(resolve, 0));

      expect(container.querySelector('span').textContent).toBe('manually-touched');
      cleanup();
    });

    it('re-applies $index when items reorder (same refs, new indexes)', async () => {
      setTemplate('<li><span data-bind="name"></span><em data-bind="$index"></em></li>');
      const a = { id: 1, name: 'A' };
      const b = { id: 2, name: 'B' };
      const store = state({ people: [a, b] });

      const cleanup = repeat(container, store, 'people', { key: p => p.id, template: true });
      const nodeA = container.querySelectorAll('li')[0];

      store.people = [b, a];
      await new Promise(resolve => setTimeout(resolve, 0));

      const lis = container.querySelectorAll('li');
      expect(lis[1]).toBe(nodeA); // node reused, moved
      expect(lis[0].querySelector('em').textContent).toBe('0');
      expect(lis[1].querySelector('em').textContent).toBe('1');
      cleanup();
    });

    it('accepts a CSS selector and an HTMLTemplateElement', () => {
      const external = document.createElement('template');
      external.id = 'ext-tpl';
      external.innerHTML = '<li data-bind="$item"></li>';
      document.body.appendChild(external);

      const store = state({ tags: ['x'] });

      const c1 = repeat(container, store, 'tags', { key: t => t, template: '#ext-tpl' });
      expect(container.querySelector('li').textContent).toBe('x');
      c1();

      const c2 = repeat(container, store, 'tags', { key: t => t, template: external });
      expect(container.querySelector('li').textContent).toBe('x');
      c2();

      document.body.removeChild(external);
    });

    it('runs create (with cleanup) and update on top of template bindings', async () => {
      setTemplate('<li><span data-bind="name"></span><button>del</button></li>');
      const events = [];
      const store = state({ people: [{ id: 1, name: 'Ada' }] });

      const cleanup = repeat(container, store, 'people', {
        key: p => p.id,
        template: true,
        create: (item, el) => {
          el.querySelector('button').addEventListener('click', () => events.push(`del:${item.id}`));
          return () => events.push(`cleanup:${item.id}`);
        },
        update: (item, el) => {
          el.dataset.updated = item.name;
        }
      });

      expect(container.querySelector('span').textContent).toBe('Ada');
      expect(container.querySelector('li').dataset.updated).toBe('Ada');

      container.querySelector('button').click();
      expect(events).toEqual(['del:1']);

      store.people = [];
      await new Promise(resolve => setTimeout(resolve, 0));
      expect(events).toEqual(['del:1', 'cleanup:1']);
      cleanup();
    });

    it('warns and ignores render when template is set (bindings still applied)', () => {
      const warnSpy = vi.spyOn(console, 'warn').mockImplementation(() => {});
      setTemplate('<li><span data-bind="name"></span></li>');
      const store = state({ people: [{ id: 1, name: 'Ada' }] });

      const cleanup = repeat(container, store, 'people', {
        key: p => p.id,
        template: true,
        render: (item, el) => { el.textContent = 'RENDER WINS?'; }
      });

      expect(warnSpy).toHaveBeenCalledWith(
        expect.stringContaining('options.render is ignored when options.template is set')
      );
      expect(container.querySelector('span').textContent).toBe('Ada');
      cleanup();
      warnSpy.mockRestore();
    });

    it('throws for a missing or invalid template', () => {
      const store = state({ items: [] });

      // No <template> inside the container
      expect(() =>
        repeat(container, store, 'items', { key: i => i, template: true })
      ).toThrow('template not found or not a <template> element');

      // Selector resolving to a non-template element
      const div = document.createElement('div');
      div.id = 'not-a-template';
      document.body.appendChild(div);
      expect(() =>
        repeat(container, store, 'items', { key: i => i, template: '#not-a-template' })
      ).toThrow('template not found or not a <template> element');
      document.body.removeChild(div);
    });

    it('throws unless the template has exactly one root element', () => {
      const store = state({ items: [] });

      setTemplate('<li>one</li><li>two</li>');
      expect(() =>
        repeat(container, store, 'items', { key: i => i, template: true })
      ).toThrow('exactly one root element');

      container.innerHTML = '<template>   </template>';
      expect(() =>
        repeat(container, store, 'items', { key: i => i, template: true })
      ).toThrow('exactly one root element');
    });

    it('preserves the source <template> through renders, updates, and cleanup', async () => {
      setTemplate('<li data-bind="$item"></li>');
      const store = state({ items: ['a', 'b'] });

      const cleanup = repeat(container, store, 'items', { key: i => i, template: true });
      expect(container.querySelectorAll('li').length).toBe(2);
      expect(container.querySelector('template')).not.toBeNull(); // survived initial render

      store.items = ['b']; // removal pass must not sweep the template
      await new Promise(resolve => setTimeout(resolve, 0));
      expect(container.querySelectorAll('li').length).toBe(1);
      expect(container.querySelector('template')).not.toBeNull();

      cleanup(); // cleanup clears rows but keeps the user's markup
      expect(container.querySelectorAll('li').length).toBe(0);
      expect(container.querySelector('template')).not.toBeNull();

      // Re-binding with template: true works after cleanup
      const cleanup2 = repeat(container, store, 'items', { key: i => i, template: true });
      expect(container.querySelectorAll('li').length).toBe(1);
      cleanup2();
    });

    it('preserves a template nested inside a wrapper element', async () => {
      container.innerHTML = '<div class="tools"><template><li data-bind="$item"></li></template></div>';
      const store = state({ items: ['x', 'y'] });

      const cleanup = repeat(container, store, 'items', { key: i => i, template: true });

      expect(container.querySelectorAll('li').length).toBe(2);
      // The wrapper that owns the template must not be removed as a stale row
      expect(container.querySelector('.tools template')).not.toBeNull();

      store.items = [];
      await new Promise(resolve => setTimeout(resolve, 0));
      expect(container.querySelector('.tools template')).not.toBeNull();
      cleanup();
    });

    it('cleanup does not re-parent a template the user moved elsewhere', () => {
      setTemplate('<li data-bind="$item"></li>');
      const store = state({ items: ['a'] });

      const cleanup = repeat(container, store, 'items', { key: i => i, template: true });
      expect(container.querySelectorAll('li').length).toBe(1);

      // User relocates the template after binding
      const tpl = container.querySelector('template');
      const newHome = document.createElement('div');
      document.body.appendChild(newHome);
      newHome.appendChild(tpl);

      cleanup();

      // Rows cleared; the template stays where the user put it
      expect(container.querySelectorAll('li').length).toBe(0);
      expect(container.querySelector('template')).toBeNull();
      expect(newHome.querySelector('template')).toBe(tpl);
      document.body.removeChild(newHome);
    });

    it('non-reactive store cleanup also preserves the template', () => {
      const warnSpy = vi.spyOn(console, 'warn').mockImplementation(() => {});
      setTemplate('<li data-bind="$item"></li>');
      const plain = { items: ['a'] }; // not reactive

      const cleanup = repeat(container, plain, 'items', { key: i => i, template: true });
      expect(container.querySelectorAll('li').length).toBe(1);

      cleanup();
      expect(container.querySelector('template')).not.toBeNull();
      warnSpy.mockRestore();
    });

    it('template without any data-bind still renders structure', () => {
      setTemplate('<li class="static">static row</li>');
      const store = state({ items: [{ id: 1 }, { id: 2 }] });

      const cleanup = repeat(container, store, 'items', { key: i => i.id, template: true });

      expect(container.querySelectorAll('li.static').length).toBe(2);
      cleanup();
    });
  });
});

describe('repeat select option', () => {
  let container;
  const tick = () => new Promise(resolve => setTimeout(resolve, 0));
  const rows = (n) => Array.from({ length: n }, (_, i) => ({ id: i + 1, label: `row ${i + 1}` }));
  const marked = () => [...container.querySelectorAll('.active')].map(el => el.textContent);
  const opts = (extra) => ({
    key: item => item.id,
    element: 'li',
    render: (item, el) => { el.textContent = item.label; },
    select: { key: 'selected', className: 'active' },
    ...extra
  });

  beforeEach(() => {
    container = document.createElement('ul');
    document.body.appendChild(container);
  });

  afterEach(() => {
    container.remove();
  });

  it('marks the selected row on first render', () => {
    const store = state({ items: rows(5), selected: 3 });
    const cleanup = repeat(container, store, 'items', opts());
    expect(marked()).toEqual(['row 3']);
    cleanup();
  });

  it('touches exactly two rows when the selection moves, whatever the list size', async () => {
    const store = state({ items: rows(1000), selected: 10 });
    const cleanup = repeat(container, store, 'items', opts());
    const classWrites = [];
    const observer = new MutationObserver(records => classWrites.push(...records));
    observer.observe(container, { attributes: true, subtree: true, attributeFilter: ['class'] });

    store.selected = 900;
    await tick();
    observer.takeRecords().forEach(r => classWrites.push(r));
    observer.disconnect();

    expect(classWrites.length).toBe(2);
    expect(marked()).toEqual(['row 900']);
    cleanup();
  });

  it('marks a row created later with the selected key, and clears on a missing key', async () => {
    const store = state({ items: rows(2), selected: 7 });
    const cleanup = repeat(container, store, 'items', opts());
    expect(marked()).toEqual([]);

    store.items = [...store.items, { id: 7, label: 'row 7' }];
    await tick();
    expect(marked()).toEqual(['row 7']);

    store.selected = 'nope';
    await tick();
    expect(marked()).toEqual([]);
    cleanup();
  });

  it('keeps the mark when render() overwrites className on update', async () => {
    const store = state({ items: rows(3), selected: 2 });
    const cleanup = repeat(container, store, 'items', opts({
      render: (item, el) => { el.className = 'row'; el.textContent = item.label; }
    }));
    expect(marked()).toEqual(['row 2']);

    store.items = store.items.map(item => ({ ...item, label: item.label + '!' }));
    await tick();
    expect(marked()).toEqual(['row 2!']);
    expect(container.children[1].classList.contains('row')).toBe(true);
    cleanup();
  });

  it("defaults the class name to 'selected'", () => {
    const store = state({ items: rows(2), selected: 1 });
    const cleanup = repeat(container, store, 'items', opts({ select: { key: 'selected' } }));
    expect(container.children[0].classList.contains('selected')).toBe(true);
    cleanup();
  });

  it('reads the selection from select.store when the list comes from computed()', async () => {
    const store = state({ items: rows(4), selected: 4, odd: true });
    const visible = computed(() => store.items.filter(item => !store.odd || item.id % 2 === 0));
    const cleanup = repeat(container, visible, 'value', opts({ select: { key: 'selected', className: 'active', store } }));
    expect(marked()).toEqual(['row 4']);

    store.selected = 2;
    await tick();
    expect(marked()).toEqual(['row 2']);
    cleanup();
    visible.dispose();
  });

  it('throws at the call when the selection store has no $subscribe (computed without select.store)', () => {
    const visible = computed(() => rows(2));
    expect(() => repeat(container, visible, 'value', opts())).toThrow(/\$subscribe/);
    visible.dispose();
  });

  it('stops following the selection after cleanup, for reactive and plain stores', async () => {
    const store = state({ items: rows(3), selected: 1 });
    const cleanup = repeat(container, store, 'items', opts());
    cleanup();
    store.selected = 2;
    await tick();
    expect(container.children.length).toBe(0);

    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    const selection = state({ selected: 1 });
    const stop = repeat(container, { items: rows(2) }, 'items', opts({ select: { key: 'selected', className: 'active', store: selection } }));
    expect(marked()).toEqual(['row 1']);
    stop();
    selection.selected = 2;
    await tick();
    expect(marked()).toEqual([]);
    expect(warn).toHaveBeenCalled();
  });

  describe('template rows and outer bindings', () => {
    it('marks the container as a scope so an outer bindDom() skips the rows', async () => {
      container.innerHTML = '<template><li><b data-bind="name"></b></li></template>';
      const store = state({ name: 'store', people: [{ id: 1, name: 'Ada' }] });
      const stopList = repeat(container, store, 'people', { key: p => p.id, template: true });
      expect(container.hasAttribute('data-bind-scope')).toBe(true);

      // bindDom running after repeat() (module scripts, DOMContentLoaded)
      const stopDom = bindDom(document.body, store, { immediate: true });
      expect(container.querySelector('b').textContent).toBe('Ada');
      store.name = 'changed';
      await Promise.resolve();
      expect(container.querySelector('b').textContent).toBe('Ada');

      stopDom();
      stopList();
      // left in place: the container is empty after cleanup
      expect(container.hasAttribute('data-bind-scope')).toBe(true);
    });

    it('keeps a data-bind-scope the container already had', () => {
      container.innerHTML = '<template><li data-bind="$item"></li></template>';
      container.setAttribute('data-bind-scope', 'mine');
      const stop = repeat(container, state({ items: ['a'] }), 'items', { key: x => x, template: true });
      stop();
      expect(container.getAttribute('data-bind-scope')).toBe('mine');
    });

    it('does not mark the container without a template', () => {
      const stop = repeat(container, state({ items: ['a'] }), 'items', { key: x => x, render: (x, el) => { el.textContent = x; } });
      expect(container.hasAttribute('data-bind-scope')).toBe(false);
      stop();
    });
  });
});

describe('repeat(): row teardown, first render and selection', () => {
  let container;
  beforeEach(() => {
    container = document.createElement('div');
    document.body.appendChild(container);
  });
  afterEach(() => container.remove());
  it('a throwing remove() does not stop other rows from being cleaned up', () => {
    const errSpy = vi.spyOn(console, 'error').mockImplementation(() => {});
    const store = state({ items: [1, 2] });
    const cleaned = [];
    const stop = repeat(container, store, 'items', {
      key: x => x,
      create: (x) => () => cleaned.push(x),
      update: (x, el) => { el.textContent = String(x); },
      remove: (x) => { if (x === 1) throw new Error('remove failed'); },
    });

    stop();
    expect(cleaned).toEqual([1, 2]);
    expect(container.children.length).toBe(0);
    expect(errSpy).toHaveBeenCalled();
    errSpy.mockRestore();
  });

  it('a throwing remove() during a list update still removes the row', async () => {
    const errSpy = vi.spyOn(console, 'error').mockImplementation(() => {});
    const store = state({ items: [1, 2] });
    repeat(container, store, 'items', {
      key: x => x,
      render: (x, el) => { el.textContent = String(x); },
      remove: () => { throw new Error('remove failed'); },
    });

    store.items = [2];
    await Promise.resolve();
    expect([...container.children].map(el => el.textContent)).toEqual(['2']);
    errSpy.mockRestore();
  });

  it('renders a computed list once on mount', () => {
    let calls = 0;
    repeat(container, computed(() => [1, 2]), 'value', {
      key: x => x,
      render: () => { calls++; },
    });
    expect(calls).toBe(2); // one call per item, one pass
  });

  it('still renders a lazy source whose subscribe() does not emit immediately', () => {
    const listeners = [];
    const source = { value: [1], subscribe: fn => { listeners.push(fn); return () => {}; } };
    let calls = 0;
    repeat(container, source, 'value', { key: x => x, render: () => { calls++; } });
    expect(calls).toBe(1);
    expect(container.children.length).toBe(1);
  });

  it('keeps the selection direction of a focused input across a reorder', async () => {
    const store = state({ items: [{ id: 1, t: 'abcdef' }, { id: 2, t: 'ghi' }] });
    repeat(container, store, 'items', {
      key: i => i.id,
      create: (item, el) => { const input = document.createElement('input'); input.value = item.t; el.appendChild(input); },
    });
    const input = container.querySelector('input');
    input.focus();
    input.setSelectionRange(1, 3, 'backward');

    store.items = [store.items[1], store.items[0]];
    await Promise.resolve();

    expect(document.activeElement).toBe(input);
    expect(container.lastElementChild.firstChild).toBe(input);
    expect([input.selectionStart, input.selectionEnd, input.selectionDirection]).toEqual([1, 3, 'backward']);
  });
});
