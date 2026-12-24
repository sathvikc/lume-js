import { describe, it, expect, vi } from 'vitest';
import { state } from 'src/core/state.js';
import { effect } from 'src/core/effect.js';
import { batch } from 'src/core/batch.js';
import { computed } from 'src/addons/computed.js';

describe('computed', () => {
  it('computes a derived value automatically', async () => {
    const store = state({ count: 2 });
    const double = computed(() => store.count * 2);
    expect(double.value).toBe(4);

    store.count = 3;
    // Wait for automatic recomputation via effect batching
    await new Promise(resolve => setTimeout(resolve, 0));
    expect(double.value).toBe(6);
  });

  it('notifies subscribers when value changes automatically', async () => {
    const store = state({ n: 5 });
    const squared = computed(() => store.n * store.n);
    const spy = vi.fn();
    const unsub = squared.subscribe(spy);

    // Initial subscription call
    expect(spy).toHaveBeenCalledWith(25);

    spy.mockClear();
    store.n = 6;
    
    // Wait for automatic recomputation
    await new Promise(resolve => setTimeout(resolve, 0));
    expect(spy).toHaveBeenCalledWith(36);

    unsub();
    spy.mockClear();
    store.n = 7;
    
    // Wait and verify unsubscribed callback wasn't called
    await new Promise(resolve => setTimeout(resolve, 0));
    expect(spy).not.toHaveBeenCalled();
  });

  it('subscribes without recomputing when already computed', () => {
    const store = state({ x: 2 });
    const calc = vi.fn(() => store.x + 1);
    const c = computed(calc);

    // First access computes value
    expect(c.value).toBe(3);
    expect(calc).toHaveBeenCalledTimes(1);

    // Subscribe after value is computed should not recompute
    const spy = vi.fn();
    c.subscribe(spy);
    expect(spy).toHaveBeenCalledWith(3);
    expect(calc).toHaveBeenCalledTimes(1);
  });

  it('tracks only accessed dependencies dynamically', async () => {
    const store = state({ a: 1, b: 2, flag: false });
    const calc = vi.fn(() => {
      if (store.flag) {
        return store.a + store.b;
      }
      return store.a;
    });
    const c = computed(calc);
    
    expect(c.value).toBe(1); // Only uses store.a
    expect(calc).toHaveBeenCalledTimes(1);
    
    // Change b - should not trigger recompute since flag is false
    calc.mockClear();
    store.b = 10;
    await new Promise(resolve => setTimeout(resolve, 0));
    expect(calc).not.toHaveBeenCalled();
    expect(c.value).toBe(1);
    
    // Set flag to true - should trigger recompute and now track both a and b
    store.flag = true;
    await new Promise(resolve => setTimeout(resolve, 0));
    expect(calc).toHaveBeenCalledTimes(1);
    expect(c.value).toBe(11); // 1 + 10
    
    // Now changing b should trigger recompute
    calc.mockClear();
    store.b = 20;
    await new Promise(resolve => setTimeout(resolve, 0));
    expect(calc).toHaveBeenCalledTimes(1);
    expect(c.value).toBe(21); // 1 + 20
  });

  it('handles errors inside compute function', () => {
    const errSpy = vi.spyOn(console, 'error').mockImplementation(() => {});
    
    const bad = computed(() => {
      throw new Error('boom');
    });
    
    // Should not throw, returns undefined on error
    expect(bad.value).toBeUndefined();
    expect(errSpy).toHaveBeenCalledWith('[Lume.js computed] Error in computation:', expect.any(Error));
    
    errSpy.mockRestore();
  });
  
  it('handles error state changes and notifies subscribers', async () => {
    const errSpy = vi.spyOn(console, 'error').mockImplementation(() => {});
    const store = state({ shouldError: false, value: 5 });
    
    const c = computed(() => {
      if (store.shouldError) {
        throw new Error('computation error');
      }
      return store.value * 2;
    });
    
    const spy = vi.fn();
    c.subscribe(spy);
    
    expect(c.value).toBe(10);
    expect(spy).toHaveBeenCalledWith(10);
    
    // Trigger error state
    spy.mockClear();
    store.shouldError = true;
    await new Promise(resolve => setTimeout(resolve, 0));
    
    expect(c.value).toBeUndefined();
    expect(spy).toHaveBeenCalledWith(undefined);
    expect(errSpy).toHaveBeenCalled();
    
    errSpy.mockRestore();
  });
  
  it('validates subscribe callback parameter', () => {
    const store = state({ count: 1 });
    const c = computed(() => store.count);
    
    expect(() => c.subscribe(null)).toThrow('subscribe() requires a function');
    expect(() => c.subscribe(123)).toThrow('subscribe() requires a function');
    expect(() => c.subscribe('string')).toThrow('subscribe() requires a function');
  });
  
  it('properly cleans up when disposed', async () => {
    const store = state({ count: 1 });
    const calc = vi.fn(() => store.count * 2);
    const c = computed(calc);

    expect(c.value).toBe(2);
    expect(calc).toHaveBeenCalledTimes(1);

    // Dispose the computed
    c.dispose();

    // Changes should not trigger recomputation after disposal
    calc.mockClear();
    store.count = 5;
    await new Promise(resolve => setTimeout(resolve, 0));
    expect(calc).not.toHaveBeenCalled();
  });

  it('does not recompute when disposed by an effect earlier in the same flush', async () => {
    const store = state({ count: 1 });
    let c;
    // Subscribed before the computed, so it runs first in the flush that
    // has already collected the computed's effect
    effect(() => { if (store.count > 1) c.dispose(); });
    const calc = vi.fn(() => store.count * 2);
    c = computed(calc);
    calc.mockClear();

    store.count = 2;
    await new Promise(resolve => setTimeout(resolve, 0));

    expect(calc).not.toHaveBeenCalled();
  });

  it('handles transition from successful computation to error state with subscribers', async () => {
    const errSpy = vi.spyOn(console, 'error').mockImplementation(() => {});
    const store = state({ shouldError: false });
    const spy = vi.fn();
    
    const c = computed(() => {
      if (store.shouldError) {
        throw new Error('computation failed');
      }
      return 'success';
    });
    
    // Subscribe to a successfully computed value
    c.subscribe(spy);
    expect(c.value).toBe('success');
    expect(spy).toHaveBeenCalledWith('success');
    
    // Clear spy and trigger error state
    spy.mockClear();
    store.shouldError = true;
    await new Promise(resolve => setTimeout(resolve, 0));
    
    // Should notify subscribers of error state (undefined)
    expect(spy).toHaveBeenCalledWith(undefined);
    expect(c.value).toBeUndefined();
    
    errSpy.mockRestore();
  });

  it('handles invalid function parameter', () => {
    expect(() => computed(null)).toThrow('computed() requires a function');
    expect(() => computed(123)).toThrow('computed() requires a function');
    expect(() => computed('string')).toThrow('computed() requires a function');
  });

  it('ensures value is always accessible after creation', () => {
    // Test that the effect runs synchronously during creation
    const store = state({ count: 1 });
    const c = computed(() => store.count * 2);
    
    // Value should be immediately available after creation
    expect(c.value).toBe(2);
    
    // This test ensures our initialization logic is sound
    // If effect becomes async in the future, this test will catch it
  });

  it('stays correct when another effect rewrites a dependency in the same flush', async () => {
    const store = state({ a: 1 });
    const dbl = computed(() => store.a * 2);
    effect(() => { if (store.a > 10) store.a = 10; }); // clamp

    store.a = 50;
    await new Promise(resolve => setTimeout(resolve, 0));

    expect(store.a).toBe(10);
    expect(dbl.value).toBe(20);
  });

  it('settles when it writes a converging value to its own dependency', async () => {
    const store = state({ a: 1 });
    const c = computed(() => {
      if (store.a > 10) store.a = 10;
      return store.a * 2;
    });

    store.a = 50;
    await new Promise(resolve => setTimeout(resolve, 0));

    expect(store.a).toBe(10);
    expect(c.value).toBe(20);
  });

  it('stops a never-converging self-mutation at the flush cap with an error', async () => {
    const errSpy = vi.spyOn(console, 'error').mockImplementation(() => {});
    const store = state({ count: 0 });
    const c = computed(() => {
      const val = store.count;
      store.count = val + 1; // Mutates what it depends on, never converges
      return val;
    });

    await new Promise(resolve => setTimeout(resolve, 20));
    const settled = store.count;
    await new Promise(resolve => setTimeout(resolve, 20));

    expect(store.count).toBe(settled); // terminated, not still looping
    expect(c.value).toBe(settled - 1);
    expect(errSpy).toHaveBeenCalledWith(expect.stringContaining('Maximum flush iterations'));
  });

  it('throws error when accessing value before initialization completes', () => {
    // Create computed for testing initialization
    const store = state({ count: 5 });
    const c = computed(() => store.count * 2);
    
    // Verify it works normally first
    expect(c.value).toBe(10);
    
    // Now simulate uninitialized state by calling dispose and accessing internal state
    // This is a bit of a hack but allows us to test the edge case
    c.dispose();
    
    // After dispose, isInitialized is set to false
    // So accessing value should throw the initialization error
    expect(() => c.value).toThrow('Computed value accessed before initialization');
  });

  it('recomputes when its own subscriber batches a dependency write', async () => {
    const s = state({ x: 0 });
    const c = computed(() => s.x * 2);
    const seen = [];
    c.subscribe(v => {
      seen.push(v);
      if (v > 2) batch(() => { s.x = 1; });
    });

    s.x = 2;
    await new Promise(resolve => setTimeout(resolve, 0));
    expect(s.x).toBe(1);
    expect(c.value).toBe(2);
    expect(seen).toEqual([0, 4, 2]);
  });

  it('recomputes the same way when the first write is batched', () => {
    const s = state({ x: 0 });
    const c = computed(() => s.x * 2);
    const seen = [];
    c.subscribe(v => {
      seen.push(v);
      if (v > 2) batch(() => { s.x = 1; });
    });

    batch(() => { s.x = 2; });
    expect(c.value).toBe(2);
    expect(seen).toEqual([0, 4, 2]);
  });

  describe('subscriber failures and removals', () => {
    it('a throwing subscriber is logged and does not clear the value or starve the others', () => {
      const errSpy = vi.spyOn(console, 'error').mockImplementation(() => {});
      const s = state({ n: 0 });
      const total = computed(() => 2 * s.n);
      const seen = [];
      total.subscribe(v => { if (v === 2) throw new Error('display failed'); });
      total.subscribe(v => seen.push(v));

      batch(() => { s.n = 1; });
      expect(total.value).toBe(2);
      expect(seen).toEqual([0, 2]);
      expect(errSpy).toHaveBeenCalledWith(expect.stringContaining('subscriber'), expect.any(Error));
      expect(errSpy).not.toHaveBeenCalledWith(expect.stringContaining('Error in computation'), expect.anything());
      errSpy.mockRestore();
    });

    it('order does not matter: a throwing subscriber after a healthy one', () => {
      const errSpy = vi.spyOn(console, 'error').mockImplementation(() => {});
      const s = state({ n: 0 });
      const total = computed(() => 2 * s.n);
      const seen = [];
      total.subscribe(v => seen.push(v));
      total.subscribe(v => { if (v === 2) throw new Error('x'); });

      batch(() => { s.n = 1; });
      expect(total.value).toBe(2);
      expect(seen).toEqual([0, 2]);
      errSpy.mockRestore();
    });

    it('a subscriber that unsubscribes itself does not make the next one miss the update', () => {
      const s = state({ n: 0 });
      const total = computed(() => 2 * s.n);
      const seen = [];
      let off = null;
      off = total.subscribe(v => { if (v === 2) off(); });
      total.subscribe(v => seen.push(v));

      batch(() => { s.n = 1; });
      expect(seen).toEqual([0, 2]);

      batch(() => { s.n = 2; });
      expect(seen).toEqual([0, 2, 4]);
    });

    it('a subscriber removed by an earlier one during delivery is not called', () => {
      const s = state({ n: 0 });
      const total = computed(() => 2 * s.n);
      const removedCalls = [];
      let offB = null;
      total.subscribe(v => { if (v === 2) offB(); });
      offB = total.subscribe(v => removedCalls.push(v));

      batch(() => { s.n = 1; });
      expect(removedCalls).toEqual([0]);
    });

    it('still reports a real computation error as undefined and recovers', () => {
      const errSpy = vi.spyOn(console, 'error').mockImplementation(() => {});
      const s = state({ n: 1 });
      const c = computed(() => {
        if (s.n === 2) throw new Error('bad');
        return s.n;
      });
      const seen = [];
      c.subscribe(v => seen.push(v));

      batch(() => { s.n = 2; });
      expect(c.value).toBeUndefined();
      batch(() => { s.n = 3; });
      expect(c.value).toBe(3);
      expect(seen).toEqual([1, undefined, 3]);
      errSpy.mockRestore();
    });

    it('each unsubscribe handle removes only its own registration, however often it is called', () => {
      const s = state({ n: 0 });
      const total = computed(() => 2 * s.n);
      const spy = vi.fn();
      const first = total.subscribe(spy);
      const second = total.subscribe(spy);
      spy.mockClear();

      first();
      first(); // must not remove the second registration
      batch(() => { s.n = 1; });
      expect(spy.mock.calls).toEqual([[2]]);

      second();
      batch(() => { s.n = 2; });
      expect(spy).toHaveBeenCalledTimes(1);
    });

    it('a subscriber that throws on its immediate call is not kept', () => {
      const s = state({ n: 0 });
      const total = computed(() => 2 * s.n);
      const added = vi.fn();
      const failing = vi.fn(() => {
        total.subscribe(added); // must survive: only the failing one goes
        throw new Error('setup failed');
      });

      expect(() => total.subscribe(failing)).toThrow('setup failed');
      batch(() => { s.n = 1; });
      expect(failing).toHaveBeenCalledTimes(1);
      expect(added.mock.calls).toEqual([[0], [2]]);
    });
  });
});
