/**
 * @vitest-environment node
 *
 * The universal entry must work without any DOM — this suite runs in plain
 * Node to prove it.
 */
import { describe, it, expect } from 'vitest';
import { state, batch, untracked, withReadObserver } from 'src/state.js';

describe('lume-js/state universal entry', () => {
  it('exposes exactly the DOM-free kernel API', () => {
    expect(typeof state).toBe('function');
    expect(typeof batch).toBe('function');
    expect(typeof untracked).toBe('function');
    expect(typeof withReadObserver).toBe('function');
  });

  it('state + subscribe work without a DOM', async () => {
    const store = state({ count: 0 });
    const seen = [];
    const unsub = store.$subscribe('count', v => seen.push(v));

    store.count = 1;
    await new Promise(resolve => setTimeout(resolve, 0));

    expect(seen).toEqual([0, 1]);
    unsub();
  });

  it('batch works without a DOM (synchronous flush)', () => {
    const a = state({ v: 1 });
    const b = state({ v: 2 });
    const seen = [];

    a.$subscribe('v', v => seen.push(`a:${v}`));
    b.$subscribe('v', v => seen.push(`b:${v}`));
    seen.length = 0;

    batch(() => {
      a.v = 10;
      b.v = 20;
    });

    // Flushed synchronously — no microtask wait needed
    expect(seen).toEqual(['a:10', 'b:20']);
  });

  it('withReadObserver observes reads without a DOM', () => {
    const store = state({ x: 5 });
    const reads = [];

    withReadObserver((_proxy, key) => reads.push(key), () => {
      void store.x;
    });

    expect(reads).toEqual(['x']);
  });

  it('nesting the same observer keeps it active for the outer scope', () => {
    const store = state({ a: 1, b: 2, c: 3 });
    const reads = [];
    const observer = (_proxy, key) => reads.push(key);

    withReadObserver(observer, () => {
      void store.a;
      withReadObserver(observer, () => { void store.b; });
      void store.c;
    });
    void store.a; // outside every scope: not observed

    expect(reads).toEqual(['a', 'b', 'c']);
  });

  it('a nested observer that throws still restores the outer one', () => {
    const store = state({ a: 1, b: 2 });
    const reads = [];
    const observer = (_proxy, key) => reads.push(key);

    withReadObserver(observer, () => {
      try {
        withReadObserver(observer, () => { throw new Error('x'); });
      } catch { /* expected */ }
      void store.b;
    });
    expect(reads).toEqual(['b']);
  });

  it('there is no document in this environment (proves DOM-free)', () => {
    expect(typeof document).toBe('undefined');
  });

  it('untracked hides reads from every observer and returns the result', () => {
    const store = state({ a: 1, b: 2, c: 3 });
    const outer = [];
    const inner = [];

    withReadObserver((_proxy, key) => outer.push(key), () => {
      void store.a;
      withReadObserver((_proxy, key) => inner.push(key), () => {
        expect(untracked(() => store.b)).toBe(2);
        void store.c;
      });
    });

    expect(outer).toEqual(['a', 'c']);
    expect(inner).toEqual(['c']);
  });

  it('untracked resumes tracking when its function throws', () => {
    const store = state({ a: 1 });
    const reads = [];
    withReadObserver((_proxy, key) => reads.push(key), () => {
      expect(() => untracked(() => { throw new Error('x'); })).toThrow('x');
      void store.a;
    });
    expect(reads).toEqual(['a']);
  });

  it('an observer started inside untracked still sees its own reads', () => {
    const store = state({ a: 1 });
    const outer = [];
    const inner = [];
    withReadObserver((_proxy, key) => outer.push(key), () => {
      untracked(() => withReadObserver((_proxy, key) => inner.push(key), () => store.a));
    });
    expect(outer).toEqual([]);
    expect(inner).toEqual(['a']);
  });

  it('an observer can read the store it observes through untracked', () => {
    const store = state({ a: 1 });
    const seen = [];
    const total = withReadObserver(
      (proxy, key) => {
        if (seen.length > 5) throw new Error('observer loop');
        seen.push(untracked(() => proxy[key]));
      },
      () => store.a
    );
    expect(total).toBe(1);
    expect(seen).toEqual([1]);
  });
});
