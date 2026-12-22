/**
 * @vitest-environment jsdom
 */
import { describe, it, expect, vi } from 'vitest';
import { state, effect, batch } from '../../src/index.js';
import { computed } from '../../src/addons/computed.js';
import { watch } from '../../src/addons/watch.js';

describe('effect', () => {
  it('should throw error if not given a function', () => {
    expect(() => effect(null)).toThrow('effect() requires a function');
    expect(() => effect(123)).toThrow('effect() requires a function');
    expect(() => effect('string')).toThrow('effect() requires a function');
  });

  it('should run immediately on creation', () => {
    const store = state({ count: 0 });
    const fn = vi.fn();

    effect(() => {
      fn();
      store.count; // Access to trigger tracking
    });

    expect(fn).toHaveBeenCalledTimes(1);
  });

  it('should track dependencies and re-run when they change', async () => {
    const store = state({ count: 0, name: 'Alice' });
    const fn = vi.fn();

    effect(() => {
      fn();
      const _ = store.count; // Only access count
    });

    expect(fn).toHaveBeenCalledTimes(1);

    // Change tracked property
    store.count = 1;

    // Wait for microtask batching
    await new Promise(resolve => setTimeout(resolve, 0));

    expect(fn).toHaveBeenCalledTimes(2);

    // Change untracked property
    store.name = 'Bob';

    // Wait for microtask batching
    await new Promise(resolve => setTimeout(resolve, 0));

    // Should still be 2 calls
    expect(fn).toHaveBeenCalledTimes(2);
  });

  it('should re-collect dependencies on each run', async () => {
    const store = state({ count: 0, flag: false, name: 'Alice' });
    const fn = vi.fn();

    effect(() => {
      fn();
      const _ = store.count; // Always accessed
      if (store.flag) {
        const _ = store.name; // Only accessed when flag is true
      }
    });

    expect(fn).toHaveBeenCalledTimes(1);

    // Change name - should not trigger since flag is false
    store.name = 'Bob';
    await new Promise(resolve => setTimeout(resolve, 0));
    expect(fn).toHaveBeenCalledTimes(1);

    // Set flag to true - should trigger
    store.flag = true;
    await new Promise(resolve => setTimeout(resolve, 0));
    expect(fn).toHaveBeenCalledTimes(2);

    // Now name changes should trigger since flag is true
    store.name = 'Charlie';
    await new Promise(resolve => setTimeout(resolve, 0));
    expect(fn).toHaveBeenCalledTimes(3);
  });

  it('should return cleanup function that stops the effect', async () => {
    const store = state({ count: 0 });
    const fn = vi.fn();

    const cleanup = effect(() => {
      fn();
      store.count; // Access to trigger tracking
    });

    expect(fn).toHaveBeenCalledTimes(1);

    store.count = 1;
    await new Promise(resolve => setTimeout(resolve, 0));
    expect(fn).toHaveBeenCalledTimes(2);

    // Cleanup
    cleanup();

    // Should not trigger after cleanup
    store.count = 2;
    await new Promise(resolve => setTimeout(resolve, 0));
    expect(fn).toHaveBeenCalledTimes(2);
  });

  it('should handle errors gracefully', () => {
    const store = state({ count: 0 });
    const errorSpy = vi.spyOn(console, 'error').mockImplementation(() => { });

    expect(() => {
      effect(() => {
        store.count; // Access property
        throw new Error('Test error');
      });
    }).toThrow('Test error');

    expect(errorSpy).toHaveBeenCalledWith('[Lume.js effect] Error in effect:', expect.any(Error));
    errorSpy.mockRestore();
  });

  it('sweeps a dropped key while keeping other keys of the same store', async () => {
    const store = state({ a: 1, b: 2, mode: 'both' });
    const runs = [];

    effect(() => {
      runs.push(store.mode === 'both' ? store.a + store.b : store.a);
    });
    expect(runs).toEqual([3]);

    // Stop reading b (a and mode stay tracked on the same store)
    store.mode = 'only-a';
    await Promise.resolve();
    expect(runs).toEqual([3, 1]);

    // b was swept: writing it must not re-run the effect
    store.b = 99;
    await Promise.resolve();
    expect(runs).toEqual([3, 1]);

    // a is still live
    store.a = 5;
    await Promise.resolve();
    expect(runs).toEqual([3, 1, 5]);
  });

  it('sweeps a store entirely when the effect stops reading it', async () => {
    const settings = state({ useExternal: true });
    const external = state({ value: 10 });
    const runs = [];

    effect(() => {
      runs.push(settings.useExternal ? external.value : -1);
    });
    expect(runs).toEqual([10]);

    // Stop reading the external store altogether
    settings.useExternal = false;
    await Promise.resolve();
    expect(runs).toEqual([10, -1]);

    // external was fully dropped: writes there must not re-run the effect
    external.value = 20;
    await Promise.resolve();
    expect(runs).toEqual([10, -1]);

    // Reading it again re-subscribes
    settings.useExternal = true;
    await Promise.resolve();
    expect(runs).toEqual([10, -1, 20]);

    external.value = 30;
    await Promise.resolve();
    expect(runs).toEqual([10, -1, 20, 30]);
  });

  it('should prevent infinite recursion', async () => {
    const store = state({ count: 0 });
    const fn = vi.fn();

    effect(() => {
      fn();
      if (store.count < 5) {
        store.count++; // This would cause infinite loop without protection
      }
    });

    // Wait for all async effects
    await new Promise(resolve => setTimeout(resolve, 50));

    // Should have run multiple times but not infinitely
    expect(fn.mock.calls.length).toBeGreaterThan(1);
    expect(fn.mock.calls.length).toBeLessThan(100); // Reasonable upper bound
    expect(store.count).toBe(5);
  });

  it('should not re-enter synchronously when state is mutated during execution', async () => {
    const store = state({ count: 0 });
    let runs = 0;

    effect(() => {
      runs++;
      store.count; // Track count

      if (runs === 1) {
        // Mutate during execution — flush is async, so effect does not re-enter now
        store.count = 1;
      }
    });

    // Should only have run once (initial synchronous run)
    expect(runs).toBe(1);

    // After microtask flush, effect runs again — not synchronously
    await Promise.resolve();
    expect(runs).toBe(2);
  });

  describe('a stopped effect stays stopped', () => {
    const settle = () => new Promise(resolve => setTimeout(resolve, 0));

    it('a run already queued when stop() is called never happens', async () => {
      const s = state({ x: 0 });
      const log = [];
      const stop = effect(() => log.push(s.x));
      watch(s, 'x', v => { if (v === 1) stop(); });

      s.x = 1;
      await settle();
      s.x = 2;
      await settle();
      expect(log).toEqual([0]);
    });

    it('holds when the stopping subscriber is registered first', async () => {
      const s = state({ x: 0 });
      const log = [];
      let stop = null;
      watch(s, 'x', v => { if (v === 1) stop(); });
      stop = effect(() => log.push(s.x));

      s.x = 1;
      await settle();
      s.x = 2;
      await settle();
      expect(log).toEqual([0]);
    });

    it('holds under batch() delivery', async () => {
      const s = state({ x: 0 });
      const log = [];
      const stop = effect(() => log.push(s.x));
      watch(s, 'x', v => { if (v === 1) stop(); });

      batch(() => { s.x = 1; });
      batch(() => { s.x = 2; });
      await settle();
      expect(log).toEqual([0]);
    });

    it('an effect that stops itself mid-run makes no subscriptions after the stop', async () => {
      const s = state({ a: 0, b: 0 });
      let stop = null;
      let runs = 0;
      stop = effect(() => {
        runs++;
        s.a;
        if (stop) {
          stop();
          s.b; // read after stopping: must not subscribe
        }
      });
      s.a = 1;
      await settle();
      expect(runs).toBe(2);

      // Nothing observes the store now, so a write schedules no flush at all
      const schedule = vi.spyOn(globalThis, 'queueMicrotask');
      s.a = 2;
      s.b = 2;
      expect(schedule).not.toHaveBeenCalled();
      schedule.mockRestore();
      await settle();
      expect(runs).toBe(2);
    });

    it('a nested effect stopped by its parent stays stopped', async () => {
      const s = state({ x: 0, show: true });
      const inner = [];
      let stopInner = null;
      effect(() => {
        if (s.show) {
          if (!stopInner) stopInner = effect(() => inner.push(s.x));
        } else if (stopInner) {
          stopInner();
        }
      });
      batch(() => {
        s.x = 1;
        s.show = false;
      });
      await settle();
      s.x = 2;
      await settle();
      expect(inner[inner.length - 1]).not.toBe(2);
      expect(inner).not.toContain(2);
    });

    it('calling stop() twice is harmless', async () => {
      const s = state({ x: 0 });
      const log = [];
      const stop = effect(() => log.push(s.x));
      stop();
      stop();
      s.x = 1;
      await settle();
      expect(log).toEqual([0]);
    });
  });

  describe('a run requested while the effect is running', () => {
    it('re-runs once the current run finishes when a nested batch() wrote a dependency', async () => {
      const s = state({ x: 0 });
      const log = [];
      effect(() => {
        log.push(s.x);
        if (s.x === 2) batch(() => { s.x = 1; });
      });
      s.x = 2; // microtask flush: the batch inside the run flushes on its own
      await Promise.resolve();
      expect(log).toEqual([0, 2, 1]);
      expect(s.x).toBe(1);
    });

    it('the same holds when the triggering write is itself batched', () => {
      const s = state({ x: 0 });
      const log = [];
      effect(() => {
        log.push(s.x);
        if (s.x === 2) batch(() => { s.x = 1; });
      });
      batch(() => { s.x = 2; });
      expect(log).toEqual([0, 2, 1]);
    });

    it('stops a run that keeps re-requesting itself and logs an error', () => {
      const s = state({ x: 0 });
      const errors = vi.spyOn(console, 'error').mockImplementation(() => {});
      let runs = 0;
      effect(() => {
        runs++;
        const v = s.x;
        batch(() => { s.x = v + 1; });
      });
      expect(runs).toBeLessThan(200);
      expect(errors).toHaveBeenCalled();
      errors.mockRestore();
    });
  });

  // ========================================
  // EXPLICIT DEPS MODE TESTS
  // ========================================

  describe('explicit deps mode', () => {
    it('should run immediately with explicit deps', () => {
      const store = state({ count: 0 });
      const fn = vi.fn();

      effect(() => {
        fn();
      }, [[store, 'count']]);

      expect(fn).toHaveBeenCalledTimes(1);
    });

    it('should re-run when explicit dep changes', async () => {
      const store = state({ count: 0 });
      const fn = vi.fn();

      effect(() => {
        fn(store.count);
      }, [[store, 'count']]);

      expect(fn).toHaveBeenCalledTimes(1);

      store.count = 5;
      await new Promise(resolve => setTimeout(resolve, 0));

      expect(fn).toHaveBeenCalledTimes(2);
      expect(fn).toHaveBeenLastCalledWith(5);
    });

    it('should NOT auto-track dependencies in explicit mode', async () => {
      const store = state({ count: 0, name: 'Alice' });
      const fn = vi.fn();

      // Explicitly track only 'count', but access 'name' in the function
      effect(() => {
        fn();
        void store.name; // Access name but don't track it
      }, [[store, 'count']]);

      expect(fn).toHaveBeenCalledTimes(1);

      // Change name - should NOT trigger (not in explicit deps)
      store.name = 'Bob';
      await new Promise(resolve => setTimeout(resolve, 0));
      expect(fn).toHaveBeenCalledTimes(1);

      // Change count - SHOULD trigger (in explicit deps)
      store.count = 1;
      await new Promise(resolve => setTimeout(resolve, 0));
      expect(fn).toHaveBeenCalledTimes(2);
    });

    it('should handle multiple explicit deps', async () => {
      const store = state({ a: 0, b: 0, c: 0 });
      const fn = vi.fn();

      effect(() => {
        fn(store.a, store.b);
      }, [[store, 'a'], [store, 'b']]);

      expect(fn).toHaveBeenCalledTimes(1);

      store.a = 1;
      await new Promise(resolve => setTimeout(resolve, 0));
      expect(fn).toHaveBeenCalledTimes(2);

      store.b = 2;
      await new Promise(resolve => setTimeout(resolve, 0));
      expect(fn).toHaveBeenCalledTimes(3);

      // c is not tracked
      store.c = 3;
      await new Promise(resolve => setTimeout(resolve, 0));
      expect(fn).toHaveBeenCalledTimes(3);
    });

    it('should cleanup explicit deps subscriptions', async () => {
      const store = state({ count: 0 });
      const fn = vi.fn();

      const cleanup = effect(() => {
        fn(store.count);
      }, [[store, 'count']]);

      expect(fn).toHaveBeenCalledTimes(1);

      store.count = 1;
      await new Promise(resolve => setTimeout(resolve, 0));
      expect(fn).toHaveBeenCalledTimes(2);

      cleanup();

      store.count = 2;
      await new Promise(resolve => setTimeout(resolve, 0));
      // Should not run after cleanup
      expect(fn).toHaveBeenCalledTimes(2);
    });

    it('should not set globalThis.__LUME_CURRENT_EFFECT__ in explicit mode', () => {
      const store = state({ count: 0 });
      let capturedEffect = null;

      effect(() => {
        capturedEffect = globalThis.__LUME_CURRENT_EFFECT__;
      }, [[store, 'count']]);

      // In explicit mode, no global effect context should be set
      expect(capturedEffect).toBeUndefined();
    });

    it('should support multi-key tuple syntax [store, key1, key2]', async () => {
      const store = state({ a: 0, b: 0, c: 0 });
      const fn = vi.fn();

      // Track 'a' and 'b' in single tuple
      effect(() => {
        fn(store.a, store.b);
      }, [[store, 'a', 'b']]);

      expect(fn).toHaveBeenCalledTimes(1);

      store.a = 1;
      await new Promise(resolve => setTimeout(resolve, 0));
      expect(fn).toHaveBeenCalledTimes(2);

      store.b = 2;
      await new Promise(resolve => setTimeout(resolve, 0));
      expect(fn).toHaveBeenCalledTimes(3);

      // c is not tracked
      store.c = 3;
      await new Promise(resolve => setTimeout(resolve, 0));
      expect(fn).toHaveBeenCalledTimes(3);
    });

    it('coalesces multiple key changes into a single run', async () => {
      const store = state({ a: 0, b: 0, c: 0 });
      const fn = vi.fn();

      effect(() => {
        fn(store.a, store.b, store.c);
      }, [[store, 'a', 'b', 'c']]);

      expect(fn).toHaveBeenCalledTimes(1);

      // Three tracked keys change in the same tick → exactly ONE re-run
      store.a = 1;
      store.b = 2;
      store.c = 3;
      await new Promise(resolve => setTimeout(resolve, 0));

      expect(fn).toHaveBeenCalledTimes(2);
      expect(fn).toHaveBeenLastCalledWith(1, 2, 3);
    });

    it('coalesces changes across multiple stores into a single run', async () => {
      const storeA = state({ x: 0 });
      const storeB = state({ y: 0 });
      const fn = vi.fn();

      effect(() => {
        fn(storeA.x, storeB.y);
      }, [[storeA, 'x'], [storeB, 'y']]);

      expect(fn).toHaveBeenCalledTimes(1);

      storeA.x = 1;
      storeB.y = 2;
      await new Promise(resolve => setTimeout(resolve, 0));

      expect(fn).toHaveBeenCalledTimes(2);
      expect(fn).toHaveBeenLastCalledWith(1, 2);
    });

    it('does not run a pending coalesced execution after cleanup', async () => {
      const store = state({ count: 0 });
      const fn = vi.fn();

      const cleanup = effect(() => {
        fn(store.count);
      }, [[store, 'count']]);

      expect(fn).toHaveBeenCalledTimes(1);

      // Mutate, let the store flush notify the subscriber (queuing the
      // coalesced run), THEN dispose before that microtask executes.
      store.count = 1;
      await Promise.resolve(); // store's flush microtask runs, schedules execute
      cleanup();
      await new Promise(resolve => setTimeout(resolve, 0));

      // The pending run must have been cancelled by disposal
      expect(fn).toHaveBeenCalledTimes(1);
    });

    it('logs and contains errors thrown on coalesced re-runs', async () => {
      const store = state({ count: 0 });
      const errorSpy = vi.spyOn(console, 'error').mockImplementation(() => { });
      let runs = 0;

      effect(() => {
        void store.count;
        runs++;
        if (runs > 1) throw new Error('Re-run error');
      }, [[store, 'count']]);

      store.count = 1;
      await new Promise(resolve => setTimeout(resolve, 0));

      expect(runs).toBe(2);
      expect(errorSpy).toHaveBeenCalledWith(
        '[Lume.js effect] Error in effect:',
        expect.any(Error)
      );

      // Effect must stay alive after a throwing run
      store.count = 2;
      await new Promise(resolve => setTimeout(resolve, 0));
      expect(runs).toBe(3);
      errorSpy.mockRestore();
    });

    it('should handle errors in explicit deps mode', () => {
      const store = state({ count: 0 });
      const errorSpy = vi.spyOn(console, 'error').mockImplementation(() => { });

      // Throw during initial execution in explicit deps mode
      expect(() => {
        effect(() => {
          throw new Error('Explicit deps error');
        }, [[store, 'count']]);
      }).toThrow('Explicit deps error');

      expect(errorSpy).toHaveBeenCalledWith(
        '[Lume.js effect] Error in effect:',
        expect.any(Error)
      );
      errorSpy.mockRestore();
    });
  });

  describe('cross-store tracking', () => {
    it('tracks the same key name on different stores independently', async () => {
      const storeA = state({ value: 0 });
      const storeB = state({ value: 0 });
      const fn = vi.fn();

      effect(() => {
        fn(storeA.value, storeB.value);
      });

      expect(fn).toHaveBeenCalledTimes(1);

      // Mutating the SECOND store must re-run the effect. Before the fix,
      // tracking was keyed by property name only, so storeB.value was
      // considered "already tracked" after storeA.value and never subscribed.
      storeB.value = 1;
      await new Promise(resolve => setTimeout(resolve, 0));
      expect(fn).toHaveBeenCalledTimes(2);
      expect(fn).toHaveBeenLastCalledWith(0, 1);

      storeA.value = 1;
      await new Promise(resolve => setTimeout(resolve, 0));
      expect(fn).toHaveBeenCalledTimes(3);
      expect(fn).toHaveBeenLastCalledWith(1, 1);
    });

    it('tracks same-named keys across many stores', async () => {
      const stores = Array.from({ length: 5 }, () => state({ value: 0 }));
      const fn = vi.fn();

      effect(() => {
        fn(stores.reduce((sum, s) => sum + s.value, 0));
      });

      expect(fn).toHaveBeenLastCalledWith(0);

      // Every store must be individually reactive
      for (let i = 0; i < stores.length; i++) {
        stores[i].value = 10;
        await new Promise(resolve => setTimeout(resolve, 0));
      }
      expect(fn).toHaveBeenLastCalledWith(50);
    });

    it('still deduplicates repeated reads of the same store key', async () => {
      const store = state({ count: 0 });
      const fn = vi.fn();

      effect(() => {
        fn();
        void store.count;
        void store.count; // second read must not create a second subscription
      });

      store.count = 1;
      await new Promise(resolve => setTimeout(resolve, 0));
      // One re-run, not two (a duplicate subscription would queue it twice;
      // pendingEffects dedupes, but cleanup count would differ — assert runs)
      expect(fn).toHaveBeenCalledTimes(2);
    });
  });

  describe('nested effect tracking', () => {
    it('tracks properties accessed after a nested effect', async () => {
      const store = state({ a: 0, b: 0 });
      const fn = vi.fn();

      effect(() => {
        fn();
        void store.a;
        const innerCleanup = effect(() => {
          void store.b;
        });
        void store.a;
      });

      expect(fn).toHaveBeenCalledTimes(1);

      store.a = 1;
      await new Promise(resolve => setTimeout(resolve, 10));
      expect(fn.mock.calls.length).toBeGreaterThanOrEqual(2);
    });

    it('tracks properties accessed after a nested computed', async () => {
      const store = state({ count: 0, name: 'Alice' });
      const fn = vi.fn();

      effect(() => {
        fn();
        void store.count;
        const c = computed(() => store.name.toUpperCase());
        void store.count;
      });

      expect(fn).toHaveBeenCalledTimes(1);

      store.count = 1;
      await new Promise(resolve => setTimeout(resolve, 10));
      expect(fn.mock.calls.length).toBeGreaterThanOrEqual(2);
    });

    it('$subscribe inside auto-tracking effect causes double tracking', async () => {
      const store = state({ count: 0 });
      let effectRuns = 0;
      let subCalls = 0;

      const cleanup = effect(() => {
        effectRuns++;
        void store.count;
        store.$subscribe('count', () => {
          subCalls++;
        });
      });

      expect(effectRuns).toBe(1);

      store.count = 1;
      await new Promise(resolve => setTimeout(resolve, 10));

      // Documents behavior: both auto-tracking and manual subscribe fire
      expect(effectRuns).toBeGreaterThanOrEqual(2);
      expect(subCalls).toBeGreaterThanOrEqual(2);

      cleanup();
    });

    it('effect tracking context is not spoofable via globalThis', async () => {
      const store = state({ count: 0 });
      const spoofedExecute = vi.fn();

      // Spoof the global effect context before any real effect is created
      globalThis.__LUME_CURRENT_EFFECT__ = {
        tracking: {},
        cleanups: [],
        execute: spoofedExecute
      };

      // Read store.count while spoofed — the spoofed execute gets subscribed
      store.count;

      // Trigger a flush — the spoofed execute should NOT be called
      store.count = 1;
      await Promise.resolve();

      // If globalThis is used, spoofedExecute would be queued and called
      expect(spoofedExecute).not.toHaveBeenCalled();

      // Restore to avoid leaking the spoofed context
      delete globalThis.__LUME_CURRENT_EFFECT__;
    });
  });

  describe('subscription reuse (registry) under batch and nesting', () => {
    it('coalesces many batched writes across stores into one re-run and stays reactive', async () => {
      const a = state({ v: 0 });
      const b = state({ v: 0 });
      const c = state({ v: 0 });
      const fn = vi.fn();

      effect(() => {
        fn(a.v + b.v + c.v);
      });
      expect(fn).toHaveBeenCalledTimes(1);

      // Three writes across three stores in one batch: the effect's read set is
      // unchanged, so the persistent registry reuses every subscription and the
      // effect coalesces to exactly ONE re-run (not one per store).
      batch(() => {
        a.v = 1;
        b.v = 2;
        c.v = 3;
      });
      await new Promise(resolve => setTimeout(resolve, 0));
      expect(fn).toHaveBeenCalledTimes(2);
      expect(fn).toHaveBeenLastCalledWith(6);

      // The registry survived the reuse path intact: a later single write still
      // triggers exactly one more run, with all three deps still live.
      a.v = 10;
      await new Promise(resolve => setTimeout(resolve, 0));
      expect(fn).toHaveBeenCalledTimes(3);
      expect(fn).toHaveBeenLastCalledWith(15);
    });

    it('inner effect reads do not leak into the outer effect dependency set', async () => {
      const store = state({ outer: 0, inner: 0 });
      const outerFn = vi.fn();
      const innerFn = vi.fn();
      let innerCleanup;

      effect(() => {
        outerFn();
        void store.outer; // outer depends on `outer` only
        innerCleanup = effect(() => {
          innerFn();
          void store.inner; // inner depends on `inner` only
        });
      });

      expect(outerFn).toHaveBeenCalledTimes(1);
      expect(innerFn).toHaveBeenCalledTimes(1);

      // Changing the inner-only dep must re-run the inner but NOT the outer:
      // the inner's reads are attributed to the inner's context, so `inner`
      // never enters the outer effect's registry.
      store.inner = 1;
      await new Promise(resolve => setTimeout(resolve, 0));
      expect(innerFn.mock.calls.length).toBeGreaterThanOrEqual(2);
      expect(outerFn).toHaveBeenCalledTimes(1);

      // The outer's own dep is still live and re-runs the outer.
      store.outer = 1;
      await new Promise(resolve => setTimeout(resolve, 0));
      expect(outerFn).toHaveBeenCalledTimes(2);

      if (innerCleanup) innerCleanup();
    });
  });
});
