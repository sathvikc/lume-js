import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { state } from 'src/core/state.js';
import { effect } from 'src/core/effect.js';
import { batch } from 'src/core/batch.js';
import { computed } from 'src/addons/computed.js';
import { bindDom } from 'src/core/bindDom.js';
const tick = () => new Promise(r => setTimeout(r, 0));
// Counts live registrations on a store through the read observer's own register callback.
const REAL = {};
let err;
beforeEach(() => { err = vi.spyOn(console, 'error').mockImplementation(() => {}); });
afterEach(() => err.mockRestore());
const val = c => { try { return c.value; } catch { return 'ERR'; } };
describe('trace', () => {
  it('01 fresh immediately: 10/11', () => {
    const s = state({ x: 1 }); const t = computed(() => s.x * 2); const p = computed(() => t.value + 1);
    expect([t.value, p.value]).toEqual([2, 3]); s.x = 5; expect([t.value, p.value]).toEqual([10, 11]);
  });
  it('02a computed then effect [3,11]', async () => {
    const s = state({ x: 1 }), log = []; const t = computed(() => s.x * 2); const p = computed(() => t.value + 1);
    effect(() => { log.push(p.value); }); s.x = 5; await tick(); expect(log).toEqual([3, 11]);
  });
  it('02b effect before computed [3,6]', async () => {
    const s = state({ x: 1 }), log = []; let t;
    effect(() => { log.push(s.x + (t ||= computed(() => s.x * 2)).value); }); s.x = 2; await tick(); expect(log).toEqual([3, 6]);
  });
  it('02c computed subscribed first, then effect reading both [3,6]', async () => {
    const s = state({ x: 1 }), log = []; const t = computed(() => s.x * 2); const off = t.subscribe(() => {});
    effect(() => { log.push(s.x + t.value); }); s.x = 2; await tick(); expect(log).toEqual([3, 6]); off();
  });
  it('02d effect reads computed first then x [3,6]', async () => {
    const s = state({ x: 1 }), log = []; const t = computed(() => s.x * 2);
    effect(() => { log.push(t.value + s.x); }); s.x = 2; await tick(); expect(log).toEqual([3, 6]);
  });
  it('03 diamond [4,10]', async () => {
    const s = state({ x: 1 }), log = []; const a = computed(() => s.x + 1), b = computed(() => s.x * 2);
    const c = computed(() => a.value + b.value); effect(() => { log.push(c.value); });
    s.x = 3; await tick(); expect(log).toEqual([4, 10]);
  });
  it('04a two stores default [3,5]', async () => {
    const a = state({ v: 1 }), b = state({ v: 2 }), log = []; const c = computed(() => a.v + b.v);
    effect(() => { log.push(c.value); }); a.v = 2; b.v = 3; await tick(); expect(log).toEqual([3, 5]);
  });
  it('04b two stores in batch [3,5]', () => {
    const a = state({ v: 1 }), b = state({ v: 2 }), log = []; const c = computed(() => a.v + b.v);
    effect(() => { log.push(c.value); }); batch(() => { a.v = 2; b.v = 3; }); expect(log).toEqual([3, 5]);
  });
  it('05a parity suppresses downstream effect', async () => {
    const s = state({ x: 1 }), log = []; const c = computed(() => s.x % 2); effect(() => { log.push(c.value); });
    s.x = 3; await tick(); expect(log).toEqual([1]); s.x = 4; await tick(); expect(log).toEqual([1, 0]);
  });
  it('05b parity suppresses subscribe()', async () => {
    const s = state({ x: 1 }), log = []; const c = computed(() => s.x % 2); c.subscribe(v => log.push(v));
    s.x = 3; await tick(); s.x = 4; await tick(); expect(log).toEqual([1, 0]);
  });
  it('05c parity suppresses downstream computed', async () => {
    const s = state({ x: 1 }); let n = 0; const p = computed(() => s.x % 2); const d = computed(() => { n++; return p.value * 10; });
    d.value; s.x = 3; d.value; expect(n).toBe(1);
  });
  it('06 dynamic branches', async () => {
    const s = state({ on: true, a: 1, b: 2 }), log = []; let n = 0;
    const c = computed(() => { n++; return s.on ? s.a : s.b; }); effect(() => { log.push(c.value); });
    s.b = 9; await tick(); expect([n, ...log]).toEqual([1, 1]);
    s.on = false; await tick(); s.a = 7; await tick(); expect([n, ...log]).toEqual([2, 1, 9]);
    s.b = 4; await tick(); expect(log).toEqual([1, 9, 4]);
  });
  it('07a A->B->A effect not rerun', async () => {
    const s = state({ x: 0 }), log = []; const c = computed(() => s.x); effect(() => { log.push(c.value); });
    s.x = 1; c.value; s.x = 0; await tick(); expect(log).toEqual([0]); expect(c.value).toBe(0);
  });
  it('07b consumer installed at B receives A', async () => {
    const s = state({ x: 0 }), log = []; const c = computed(() => s.x); let stop = effect(() => { c.value; });
    s.x = 1; effect(() => { log.push(c.value); }); s.x = 0; await tick(); expect(log).toEqual([1, 0]); stop();
  });
  for (const N of [100, 1000]) it(`08 ${N}-deep chain`, async () => {
    const s = state({ x: 1 }), log = []; let c = computed(() => s.x + 1);
    for (let i = 1; i < N; i++) { const p = c; c = computed(() => p.value + 1); }
    effect(() => { log.push(c.value); }); s.x = 3; await tick(); expect(log).toEqual([N + 1, N + 3]);
  });
  it('09 ladder of 40 diamonds is not exponential', async () => {
    const s = state({ x: 1 }), log = []; let runs = 0; let a = computed(() => s.x), b = computed(() => s.x);
    for (let i = 0; i < 40; i++) { const p = a, q = b; a = computed(() => { runs++; return p.value + q.value; }); b = computed(() => { runs++; return p.value - q.value; }); }
    effect(() => { log.push(a.value); }); runs = 0; s.x = 2; await tick(); expect(log.length).toBe(2); expect(runs).toBeLessThanOrEqual(80);
  }, 5000);
  it('10a throw then recovery (effect)', async () => {
    const s = state({ x: 1 }), log = []; const c = computed(() => { if (s.x === 2) throw Error('boom'); return s.x; });
    effect(() => { log.push(val(c)); }); s.x = 2; await tick(); s.x = 3; await tick();
    expect(log[0]).toBe(1); expect(log[2]).toBe(3); expect(log.length).toBe(3);
  });
  it('10b throw then recovery to equal value (subscribe)', async () => {
    const s = state({ x: 1 }), log = []; const c = computed(() => { if (s.x === 2) throw Error('boom'); return 1; });
    c.subscribe(v => log.push(v)); s.x = 2; await tick(); s.x = 3; await tick(); expect(log.filter(v => v !== undefined)).toEqual([1, 1]);
  });
  it('11 zero stranded subscriptions, long-lived store', async () => {
    const raw = { x: 0 }; const s = state(raw); let runs = 0;
    for (let i = 0; i < 3000; i++) { // over the 1000 per-key cap: a leak trips it
      const c = computed(() => { runs++; return s.x + i; }); const d = computed(() => c.value + 1);
      const stop = effect(() => { d.value; }); const off = d.subscribe(() => {}); d.value; stop(); off();
    }
    expect(err).not.toHaveBeenCalled(); runs = 0; s.x = 1; await tick(); expect(runs).toBe(0);
  });
  it('12 reading inside batch()', () => {
    const s = state({ x: 1 }), log = [], mid = []; const c = computed(() => s.x * 2); effect(() => { log.push(c.value); });
    batch(() => { s.x = 2; mid.push(c.value); s.x = 3; mid.push(c.value); }); expect(mid).toEqual([4, 6]); expect(log).toEqual([2, 6]);
  });
  it('13 pulled clean mid-batch then written again still delivers', () => {
    const s = state({ x: 1 }), log = []; const c = computed(() => s.x); c.subscribe(v => log.push(v));
    batch(() => { s.x = 2; c.value; s.x = 3; }); expect(log).toEqual([1, 3]);
  });
  it('14 cycle is reported, not a hang/crash', () => {
    let b; const a = computed(() => b.value + 1); b = computed(() => a.value + 1);
    let r; try { r = a.value; } catch (e) { r = e; }
    const named = r instanceof Error ? /cycle/i.test(r.message) : err.mock.calls.some(c => /cycle/i.test(String(c[1]?.message)));
    expect(named).toBe(true);
  });
  it('15 data-bind path through a computed held in a store', async () => {
    const s = state({ x: 1 }); const ui = state({ total: computed(() => s.x * 2) });
    document.body.innerHTML = '<div id="r"><b data-bind="total.value"></b></div>';
    const off = bindDom(document.getElementById('r'), ui, { immediate: true });
    const b = document.querySelector('b'); expect(b.textContent).toBe('2'); s.x = 4; await tick(); expect(b.textContent).toBe('8'); off();
  });
  it('16 new array computed does not churn on unrelated write', async () => {
    const s = state({ rows: [1, 2, 3], other: 0 }), log = []; const c = computed(() => s.rows.filter(n => n > 1));
    effect(() => { log.push(c.value); }); const before = c.value; s.other = 1; await tick(); expect(c.value).toBe(before); expect(log.length).toBe(1);
  });
  it('17 1500 effects on one computed all update', async () => {
    const s = state({ x: 1 }); let n = 0; const c = computed(() => s.x * 2); const stops = [];
    for (let i = 0; i < 1500; i++) stops.push(effect(() => { c.value; n++; })); n = 0; s.x = 2; await tick(); expect(n).toBe(1500); stops.forEach(f => f());
  });
  it('18 other observer writing in same flush: consumers exact', async () => {
    const s = state({ x: 1 }), l = state({ n: 0 }), log = []; const c = computed(() => s.x * 2); const off = c.subscribe(() => { l.n++; });
    effect(() => { l.n = s.x; }); effect(() => { log.push(s.x + c.value); }); s.x = 2; await tick(); expect(log).toEqual([3, 6]); off();
  });
  it('19 guarded branch: abandoned computed that would throw is silent', async () => {
    const s = state({ user: { name: 'a' } }), log = []; const c = computed(() => s.user.name);
    effect(() => { log.push(s.user ? c.value : ''); }); s.user = null; await tick(); expect(log).toEqual(['a', '']); expect(err).not.toHaveBeenCalled();
  });
  it('20 subscriber callback reads are not dependencies', async () => {
    const s = state({ x: 1, y: 1 }); let n = 0; const c = computed(() => s.x); c.subscribe(() => { s.y; n++; }); s.y = 2; await tick(); expect(n).toBe(1);
  });
  it('21 5000-deep chain', async () => {
    const s = state({ x: 1 }), log = []; let c = computed(() => s.x + 1);
    for (let i = 1; i < 5000; i++) { const p = c; c = computed(() => p.value + 1); }
    effect(() => { log.push(c.value); }); s.x = 3; await tick(); expect(log).toEqual([5001, 5003]);
  });
});
