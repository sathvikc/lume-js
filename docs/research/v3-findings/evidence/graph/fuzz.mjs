// usage: node fuzz.mjs <dist dir> <seeds> ; runs against the shipped min bundles
import { pathToFileURL } from 'node:url'; import { resolve } from 'node:path';
const root = pathToFileURL(resolve(process.argv[2]) + '/');
const { state, effect, batch } = await import(new URL('index.min.mjs', root)); const { computed } = await import(new URL('addons.min.mjs', root));
let stale = 0, dup = 0, readBad = 0, subStale = 0, leaked = 0, glitch = 0; const N = +process.argv[3];
for (let seed = 1; seed <= N; seed++) {
  let r = seed * 2654435761 >>> 0; const rnd = n => { r = (r * 1664525 + 1013904223) >>> 0; return Math.floor(r / 4294967296 * n); };
  const raw = [0, 1, 2].map(() => ({ a: rnd(4), b: rnd(4) })); const st = raw.map(o => state({ ...o })); const get = [];
  for (let s = 0; s < 3; s++) for (const k of ['a', 'b']) get.push({ live: () => st[s][k], pure: () => st[s][k] });
  const nodes = [];
  for (let i = 0; i < 12; i++) {
    const p = [rnd(get.length), rnd(get.length), rnd(get.length)].map(j => get[j]); const m = rnd(4), kind = rnd(3);
    const f = w => kind === 0 ? (p[0][w]() % 2 ? p[1][w]() : p[2][w]()) : kind === 1 ? (p[0][w]() + p[1][w]()) % (m + 2) : p[0][w]() * 2 + p[2][w]();
    const c = computed(() => f('live')); const n = { live: () => c.value, pure: () => f('pure'), c }; nodes.push(n); get.push(n);
  }
  const effs = [];
  const mk = () => { const x = nodes[rnd(12)], y = get[rnd(get.length)], e = { log: [], pure: () => x.pure() + '|' + y.pure() }; e.stop = effect(() => { const v = x.live() + '|' + y.live(); e.log.push(v); e.ok = v; }); effs.push(e); };
  const subs = []; for (let i = 0; i < 4; i++) mk(); for (let i = 0; i < 3; i++) { const n = nodes[rnd(12)], q = { n, log: [] }; q.off = n.c.subscribe(v => q.log.push(v)); subs.push(q); }
  for (let step = 0; step < 25; step++) {
    const w = () => { const s = st[rnd(3)]; s[rnd(2) ? 'a' : 'b'] = rnd(4); if (rnd(3) === 0) { const n = nodes[rnd(12)]; if (!Object.is(n.live(), n.pure())) readBad++; } };
    const many = () => { for (let k = 1 + rnd(4); k--;) w(); };
    if (rnd(2)) { many(); if (rnd(3) === 0) batch(many); if (rnd(4) === 0) mk(); if (rnd(4) === 0 && effs.length > 1) effs.splice(rnd(effs.length), 1)[0].stop(); await null; await null; await null; } else batch(many);
    await null; await null; await null;
    for (const e of effs) if (e.log.at(-1) !== e.pure()) stale++;
    for (const q of subs) if (!Object.is(q.log.at(-1), q.n.pure())) subStale++;
  }
  for (const e of effs) for (let i = 1; i < e.log.length; i++) if (e.log[i] === e.log[i - 1]) dup++;
  effs.forEach(e => e.stop()); subs.forEach(q => q.off());
}
console.log(process.argv[2], { seeds: N, readBad, stale, subStale, equalRepeatRuns: dup });
