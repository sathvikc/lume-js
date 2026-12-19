/**
 * Benchmark cases for scripts/bench-compare.js: one or more per public
 * export of lume-js (core), lume-js/addons and lume-js/handlers.
 *
 * Each case: setup(lib) returns { run, check?, work?, teardown? }, where lib
 * is one build's exports. A sample times several run() calls (bench-compare.js
 * sizes them); the reported time is per run().
 *
 * - check() is a sanity check that the build really did the work, so a broken
 *   build errors instead of looking fast.
 * - work() returns a running count of something the library did (effect runs,
 *   subscriber calls, renders, storage writes). bench-compare.js reports it per
 *   run() and flags any case where main and the PR do different amounts of
 *   work: a deterministic signal (an extra re-render, a lost dedupe) that
 *   timing noise cannot hide. `unit` names what is counted.
 * - `needs` lists the exports the case uses; a build missing one skips it.
 *
 * Not timed on their own, because a case already runs them on every call:
 * defaultFocusPreservation and defaultScrollPreservation (repeat's defaults),
 * formHandlers and a11yHandlers (boolAttr / ariaAttr instances).
 *
 * bench-compare.js imports this file once per build (with a query string),
 * so each build runs its own copy of this code. Shared case code would let
 * V8's inline caches favour whichever build ran it first.
 *
 * The DOM cases expect jsdom globals (document, ...) set up by the runner.
 */

// ── Helpers ──────────────────────────────────────────────────────────────────

const tick = () => Promise.resolve();

function expect(cond, message) {
  if (!cond) throw new Error(`sanity check failed: ${message}`);
}

function quiet(fn) {
  const log = console.log;
  console.log = () => {};
  try { fn(); } finally { console.log = log; }
}

function mount(el) {
  document.body.appendChild(el);
  return el;
}

function container(n, attr, prefix = 'k') {
  const el = document.createElement('div');
  for (let i = 0; i < n; i++) {
    const span = document.createElement('span');
    span.setAttribute(attr, `${prefix}${i}`);
    el.appendChild(span);
  }
  return mount(el);
}

function keyed(n, value) {
  const obj = {};
  for (let i = 0; i < n; i++) obj[`k${i}`] = value(i);
  return obj;
}

function items(n, offset = 0) {
  return Array.from({ length: n }, (_, i) => ({ id: i + offset, label: `Item ${i + offset}` }));
}

function listOf(lib, initial) {
  const el = mount(document.createElement('ul'));
  const store = lib.state({ items: initial });
  let renders = 0;
  const stop = lib.repeat(el, store, 'items', {
    key: item => item.id,
    render: (item, row) => { renders++; row.textContent = item.label; },
  });
  return { el, store, stop, renders: () => renders };
}

function memoryStorage() {
  const data = new Map();
  let writes = 0;
  return {
    getItem: k => (data.has(k) ? data.get(k) : null),
    setItem: (k, v) => { writes++; data.set(k, String(v)); },
    removeItem: k => { data.delete(k); },
    writes: () => writes,
  };
}

// A handler case: bind N elements carrying one handler attribute, then each
// run() flips every bound value, so the handler's apply() runs N times.
const HANDLER_N = 500;
function handlerCase({ id, name, needs, attr, handlers, values, check }) {
  return {
    id,
    name,
    group: 'Handlers',
    needs: ['state', 'bindDom', ...needs],
    setup(lib) {
      const el = container(HANDLER_N, attr);
      const store = lib.state(keyed(HANDLER_N, () => values(0)));
      const stop = lib.bindDom(el, store, { immediate: true, handlers: handlers(lib) });
      let gen = 0;
      return {
        async run() {
          gen++;
          for (let i = 0; i < HANDLER_N; i++) store[`k${i}`] = values(gen);
          await tick();
        },
        check() { check(el.lastChild, gen, values(gen)); },
        teardown() { stop(); el.remove(); },
      };
    },
  };
}

// ── Cases ────────────────────────────────────────────────────────────────────

export const CASES = [
  // ── Core ───────────────────────────────────────────────────────────────────
  {
    id: 'state-create',
    name: 'state: create 1k stores',
    group: 'Core',
    needs: ['state'],
    setup(lib) {
      let last = null;
      return {
        run() { for (let i = 0; i < 1000; i++) last = lib.state({ a: i, b: 'x', c: null }); },
        check() { expect(last.a === 999, 'store holds its value'); },
      };
    },
  },
  {
    id: 'state-write',
    name: 'state: 1k writes + flush',
    group: 'Core',
    needs: ['state'],
    unit: 'subscriber calls',
    setup(lib) {
      const s = lib.state({ x: 0 });
      let seen = 0;
      let calls = 0;
      const unsub = s.$subscribe('x', v => { seen = v; calls++; });
      let n = 0;
      return {
        async run() { for (let i = 0; i < 1000; i++) s.x = ++n; await tick(); },
        check() { expect(seen === n, 'subscriber saw the last write'); },
        work: () => calls,
        teardown: unsub,
      };
    },
  },
  {
    id: 'state-read',
    name: 'state: 100k reads',
    group: 'Core',
    needs: ['state'],
    setup(lib) {
      const s = lib.state({ x: 1 });
      let acc = 0;
      return {
        run() { for (let i = 0; i < 100000; i++) acc += s.x; },
        check() { expect(acc > 0, 'reads returned the value'); },
      };
    },
  },
  {
    id: 'subscribe',
    name: '$subscribe: 500 notifies',
    group: 'Core',
    needs: ['state'],
    unit: 'subscriber calls',
    setup(lib) {
      const s = lib.state({ n: 0 });
      let calls = 0;
      const unsub = s.$subscribe('n', () => { calls++; });
      return {
        async run() { for (let i = 0; i < 500; i++) { s.n++; await tick(); } },
        check() { expect(calls > 500, 'subscriber called'); },
        work: () => calls,
        teardown: unsub,
      };
    },
  },
  {
    id: 'read-observer',
    name: 'withReadObserver: 10k observed reads',
    group: 'Core',
    needs: ['state', 'withReadObserver'],
    setup(lib) {
      const s = lib.state({ a: 1, b: 2 });
      let seen = 0;
      const onRead = () => { seen++; };
      return {
        run() { lib.withReadObserver(onRead, () => { for (let i = 0; i < 5000; i++) { void s.a; void s.b; } }); },
        check() { expect(seen > 0, 'observer saw reads'); },
      };
    },
  },
  {
    id: 'effect-rerun',
    name: 'effect: 500 re-runs',
    group: 'Core',
    needs: ['state', 'effect'],
    unit: 'effect runs',
    setup(lib) {
      const s = lib.state({ t: 0 });
      let runs = 0;
      const stop = lib.effect(() => { void s.t; runs++; });
      return {
        async run() { for (let i = 0; i < 500; i++) { s.t++; await tick(); } },
        check() { expect(runs > 1, 'effect re-ran'); },
        work: () => runs,
        teardown: stop,
      };
    },
  },
  {
    id: 'effect-deps',
    name: 'effect: 500 re-runs, explicit deps',
    group: 'Core',
    needs: ['state', 'effect'],
    unit: 'effect runs',
    setup(lib) {
      const s = lib.state({ t: 0, other: 0 });
      let runs = 0;
      const stop = lib.effect(() => { void s.other; runs++; }, [[s, 't']]);
      return {
        async run() { for (let i = 0; i < 500; i++) { s.t++; await tick(); } },
        check() { expect(runs > 1, 'effect re-ran on its dep'); },
        work: () => runs,
        teardown: stop,
      };
    },
  },
  {
    id: 'effect-wide',
    name: 'effect: re-run with 1k deps',
    group: 'Core',
    needs: ['state', 'effect'],
    unit: 'effect runs',
    setup(lib) {
      const stores = Array.from({ length: 1000 }, () => lib.state({ v: 1 }));
      let sum = 0;
      let runs = 0;
      const stop = lib.effect(() => { let a = 0; for (const st of stores) a += st.v; sum = a; runs++; });
      let n = 1;
      return {
        async run() { stores[n % 1000].v = ++n; await tick(); },
        check() { expect(sum > 1000, 'effect saw the writes'); },
        work: () => runs,
        teardown: stop,
      };
    },
  },
  {
    id: 'batch',
    name: 'batch: 100 stores, one effect',
    group: 'Core',
    needs: ['state', 'effect', 'batch'],
    unit: 'effect runs',
    setup(lib) {
      const stores = Array.from({ length: 100 }, () => lib.state({ v: 0 }));
      let runs = 0;
      const stop = lib.effect(() => { for (const st of stores) void st.v; runs++; });
      let n = 0;
      return {
        run() { n++; lib.batch(() => { for (const st of stores) st.v = n; }); },
        check() { expect(runs > 1, 'effect re-ran after batch'); },
        work: () => runs,
        teardown: stop,
      };
    },
  },
  {
    id: 'bind-1k',
    name: 'bindDom: first bind, 1k elements',
    group: 'Core',
    needs: ['state', 'bindDom'],
    setup(lib) {
      const els = [];
      const stops = [];
      return {
        run() {
          const el = container(1000, 'data-bind');
          els.push(el);
          stops.push(lib.bindDom(el, lib.state(keyed(1000, i => `v${i}`)), { immediate: true }));
        },
        check() { expect(els[0].lastChild.textContent === 'v999', 'bound text rendered'); },
        teardown() { stops.forEach(s => s()); els.forEach(e => e.remove()); },
      };
    },
  },
  {
    id: 'update-1k',
    name: 'bindDom: update 1k bound values',
    group: 'Core',
    needs: ['state', 'bindDom'],
    setup(lib) {
      const el = container(1000, 'data-bind');
      const store = lib.state(keyed(1000, i => `v${i}`));
      const stop = lib.bindDom(el, store, { immediate: true });
      let gen = 0;
      return {
        async run() { gen++; for (let i = 0; i < 1000; i++) store[`k${i}`] = `g${gen}-${i}`; await tick(); },
        check() { expect(el.lastChild.textContent === `g${gen}-999`, 'DOM shows the last write'); },
        teardown() { stop(); el.remove(); },
      };
    },
  },
  {
    id: 'input-1k',
    name: 'bindDom: 1k two-way input events',
    group: 'Core',
    needs: ['state', 'bindDom'],
    setup(lib) {
      const el = mount(document.createElement('form'));
      const input = document.createElement('input');
      input.setAttribute('data-bind', 'text');
      el.appendChild(input);
      const store = lib.state({ text: '' });
      const stop = lib.bindDom(el, store, { immediate: true });
      const ev = new window.Event('input', { bubbles: true });
      let n = 0;
      return {
        async run() {
          for (let i = 0; i < 1000; i++) { input.value = `t${++n}`; input.dispatchEvent(ev); }
          await tick();
        },
        check() { expect(store.text === `t${n}`, 'input wrote to the store'); },
        teardown() { stop(); el.remove(); },
      };
    },
  },

  // ── Addons ─────────────────────────────────────────────────────────────────
  {
    id: 'computed-read',
    name: 'computed: 100k cached reads',
    group: 'Addons',
    needs: ['state', 'computed'],
    setup(lib) {
      const s = lib.state({ a: 1, b: 2 });
      const c = lib.computed(() => s.a + s.b);
      let acc = 0;
      return {
        run() { for (let i = 0; i < 100000; i++) acc += c.value; },
        check() { expect(acc > 0, 'computed returned a value'); },
        teardown: () => c.dispose(),
      };
    },
  },
  {
    id: 'computed-update',
    name: 'computed: 500 recomputes',
    group: 'Addons',
    needs: ['state', 'computed'],
    unit: 'recomputes',
    setup(lib) {
      const s = lib.state({ a: 1 });
      let computes = 0;
      const c = lib.computed(() => { computes++; return s.a * 2; });
      return {
        async run() { for (let i = 0; i < 500; i++) { s.a++; await tick(); void c.value; } },
        check() { expect(c.value === s.a * 2, 'computed is current'); },
        work: () => computes,
        teardown: () => c.dispose(),
      };
    },
  },
  {
    id: 'watch',
    name: 'watch: 500 changes',
    group: 'Addons',
    needs: ['state', 'watch'],
    unit: 'callbacks',
    setup(lib) {
      const s = lib.state({ n: 0 });
      let calls = 0;
      const stop = lib.watch(s, 'n', () => { calls++; });
      return {
        async run() { for (let i = 0; i < 500; i++) { s.n++; await tick(); } },
        check() { expect(calls > 500, 'watcher called'); },
        work: () => calls,
        teardown: stop,
      };
    },
  },
  {
    id: 'plugins',
    name: 'withPlugins: 10k get + set',
    group: 'Addons',
    needs: ['state', 'withPlugins'],
    setup(lib) {
      const s = lib.withPlugins(lib.state({ x: 0 }), [{ onGet: () => undefined, onSet: () => undefined }]);
      let acc = 0;
      return {
        async run() { for (let i = 0; i < 10000; i++) { s.x = i; acc += s.x; } await tick(); },
        check() { expect(acc > 0, 'reads went through'); },
      };
    },
  },
  {
    id: 'debug',
    name: 'debug plugin (logging off): 10k get + set',
    group: 'Addons',
    needs: ['state', 'withPlugins', 'createDebugPlugin'],
    setup(lib) {
      // The debug addon's own cost with console output switched off (its
      // switch is global to that build, and the switch itself logs).
      quiet(() => lib.debug.disable());
      const s = lib.withPlugins(lib.state({ x: 0 }), [lib.createDebugPlugin({ label: 'bench' })]);
      let acc = 0;
      return {
        async run() { for (let i = 0; i < 10000; i++) { s.x = i; acc += s.x; } await tick(); },
        check() { expect(acc > 0, 'reads went through'); },
        teardown() { quiet(() => lib.debug.resetStats()); },
      };
    },
  },
  {
    id: 'persist',
    name: 'persist: 500 saved changes',
    group: 'Addons',
    needs: ['state', 'persist'],
    unit: 'storage writes',
    setup(lib) {
      const storage = memoryStorage();
      const s = lib.state({ todos: ['a', 'b', 'c'], filter: 'all', n: 0 });
      const stop = lib.persist(s, 'bench', { storage });
      return {
        async run() { for (let i = 0; i < 500; i++) { s.n++; await tick(); await tick(); } },
        check() { expect(JSON.parse(storage.getItem('bench')).n === s.n, 'last change saved'); },
        work: storage.writes,
        teardown: stop,
      };
    },
  },
  {
    id: 'hydrate',
    name: 'hydrateState: read 1k-key payload',
    group: 'Addons',
    needs: ['hydrateState'],
    setup(lib) {
      const script = document.createElement('script');
      script.type = 'application/json';
      script.id = 'bench-data';
      script.textContent = JSON.stringify(keyed(1000, i => ({ id: i, label: `row ${i}` })));
      mount(script);
      let data = null;
      return {
        run() { data = lib.hydrateState('#bench-data', d => typeof d === 'object'); },
        check() { expect(data && data.k999 && data.k999.id === 999, 'payload read'); },
        teardown() { script.remove(); },
      };
    },
  },
  {
    id: 'cleanup-group',
    name: 'createCleanupGroup: add + dispose 1k',
    group: 'Addons',
    needs: ['state', 'createCleanupGroup'],
    unit: 'cleanups run',
    setup(lib) {
      const s = lib.state({ x: 0 });
      let ran = 0;
      return {
        run() {
          const group = lib.createCleanupGroup();
          for (let i = 0; i < 500; i++) group.add(s.$subscribe('x', () => {}));
          for (let i = 0; i < 500; i++) group.add(() => { ran++; });
          group.dispose();
        },
        check() { expect(ran > 0, 'cleanups ran'); },
        work: () => ran,
      };
    },
  },
  {
    id: 'is-reactive',
    name: 'isReactive: 100k checks',
    group: 'Addons',
    needs: ['state', 'isReactive'],
    setup(lib) {
      const values = [lib.state({ a: 1 }), { a: 1 }, null, 'x'];
      let hits = 0;
      return {
        run() { for (let i = 0; i < 100000; i++) if (lib.isReactive(values[i & 3])) hits++; },
        check() { expect(hits > 0, 'store recognised'); },
      };
    },
  },
  {
    id: 'bindlive-add',
    name: 'bindLive: 100 elements swapped in',
    group: 'Addons',
    needs: ['state', 'bindLive'],
    setup(lib) {
      const root = mount(document.createElement('div'));
      const store = lib.state(keyed(100, i => `live${i}`));
      const stop = lib.bindLive(root, store, { immediate: true });
      return {
        async run() {
          root.textContent = '';
          const frag = document.createDocumentFragment();
          for (let i = 0; i < 100; i++) {
            const span = document.createElement('span');
            span.setAttribute('data-bind', `k${i}`);
            frag.appendChild(span);
          }
          root.appendChild(frag);
          await tick(); await tick();
        },
        check() { expect(root.lastChild.textContent === 'live99', 'swapped-in element bound'); },
        teardown() { stop(); root.remove(); },
      };
    },
  },
  {
    id: 'repeat-create',
    name: 'repeat: create 1k rows',
    group: 'Addons',
    needs: ['state', 'repeat'],
    unit: 'renders',
    setup(lib) {
      const lists = [];
      return {
        async run() {
          const l = listOf(lib, []);
          lists.push(l);
          l.store.items = items(1000);
          await tick();
        },
        check() { expect(lists[0].el.children.length === 1000, '1k rows rendered'); },
        work: () => lists.reduce((n, l) => n + l.renders(), 0),
        teardown() { lists.forEach(l => { l.stop(); l.el.remove(); }); },
      };
    },
  },
  {
    id: 'repeat-replace',
    name: 'repeat: replace all 1k rows',
    group: 'Addons',
    needs: ['state', 'repeat'],
    unit: 'renders',
    async setup(lib) {
      const l = listOf(lib, items(1000));
      await tick();
      let gen = 0;
      return {
        async run() { l.store.items = items(1000, ++gen * 1000); await tick(); },
        check() { expect(l.el.firstChild.textContent === `Item ${gen * 1000}`, 'rows replaced'); },
        work: l.renders,
        teardown() { l.stop(); l.el.remove(); },
      };
    },
  },
  {
    id: 'repeat-partial',
    name: 'repeat: update every 10th of 1k',
    group: 'Addons',
    needs: ['state', 'repeat'],
    unit: 'renders',
    async setup(lib) {
      const l = listOf(lib, items(1000));
      await tick();
      let gen = 0;
      return {
        async run() {
          gen++;
          const next = l.store.items.slice();
          for (let i = 0; i < next.length; i += 10) next[i] = { id: next[i].id, label: `u${gen}` };
          l.store.items = next;
          await tick();
        },
        check() { expect(l.el.firstChild.textContent === `u${gen}`, 'row updated'); },
        work: l.renders,
        teardown() { l.stop(); l.el.remove(); },
      };
    },
  },
  {
    id: 'repeat-swap',
    name: 'repeat: swap first and last row',
    group: 'Addons',
    needs: ['state', 'repeat'],
    unit: 'renders',
    async setup(lib) {
      const l = listOf(lib, items(1000));
      await tick();
      return {
        async run() {
          const next = l.store.items.slice();
          const first = next[0];
          next[0] = next[999];
          next[999] = first;
          l.store.items = next;
          await tick();
        },
        check() { expect(l.el.firstChild.textContent === l.store.items[0].label, 'rows swapped'); },
        work: l.renders,
        teardown() { l.stop(); l.el.remove(); },
      };
    },
  },

  // ── Handlers ───────────────────────────────────────────────────────────────
  handlerCase({
    id: 'h-show', name: 'show: 500 toggles', needs: ['show'], attr: 'data-show',
    handlers: lib => [lib.show], values: gen => gen % 2 === 0,
    check: (el, gen, v) => expect(el.hidden === !v, 'hidden follows value'),
  }),
  handlerCase({
    id: 'h-classname', name: 'className: 500 changes', needs: ['className'], attr: 'data-classname',
    handlers: lib => [lib.className], values: gen => `c${gen % 3}`,
    check: (el, gen, v) => expect(el.className === v, 'class set'),
  }),
  handlerCase({
    id: 'h-classtoggle', name: 'classToggle: 500 toggles', needs: ['classToggle'], attr: 'data-class-on',
    handlers: lib => lib.classToggle('on'), values: gen => gen % 2 === 1,
    check: (el, gen, v) => expect(el.classList.contains('on') === v, 'class toggled'),
  }),
  handlerCase({
    id: 'h-boolattr', name: 'boolAttr: 500 toggles', needs: ['boolAttr'], attr: 'data-readonly',
    handlers: lib => [lib.boolAttr('readonly')], values: gen => gen % 2 === 1,
    check: (el, gen, v) => expect(el.hasAttribute('readonly') === v, 'attribute toggled'),
  }),
  handlerCase({
    id: 'h-ariaattr', name: 'ariaAttr: 500 toggles', needs: ['ariaAttr'], attr: 'data-aria-pressed',
    handlers: lib => [lib.ariaAttr('pressed')], values: gen => gen % 2 === 1,
    check: (el, gen, v) => expect(el.getAttribute('aria-pressed') === String(v), 'aria value set'),
  }),
  handlerCase({
    id: 'h-stringattr', name: 'stringAttr (href): 500 changes', needs: ['stringAttr'], attr: 'data-href',
    handlers: lib => [lib.stringAttr('href')], values: gen => `/page/${gen}`,
    check: (el, gen, v) => expect(el.getAttribute('href') === v, 'href set'),
  }),
  handlerCase({
    id: 'h-on', name: 'on: 500 listener swaps', needs: ['on'], attr: 'data-onclick',
    handlers: lib => lib.on('click'),
    values: gen => { const fn = () => gen; fn.gen = gen; return fn; },
    check: (el, gen) => expect(el.getAttribute('data-onclick') === `k${HANDLER_N - 1}`, `listener for ${gen} bound`),
  }),
  {
    id: 'h-htmlattrs',
    name: 'htmlAttrs: first bind, 500 elements',
    group: 'Handlers',
    needs: ['state', 'bindDom', 'htmlAttrs'],
    setup(lib) {
      // The preset registers dozens of handlers; its cost is in bindDom's
      // scan (one selector over every attribute), so time the first bind.
      const handlers = lib.htmlAttrs();
      const els = [];
      const stops = [];
      return {
        run() {
          const el = container(HANDLER_N, 'data-title');
          els.push(el);
          stops.push(lib.bindDom(el, lib.state(keyed(HANDLER_N, i => `t${i}`)), { immediate: true, handlers }));
        },
        check() { expect(els[0].lastChild.getAttribute('title') === `t${HANDLER_N - 1}`, 'title set'); },
        teardown() { stops.forEach(s => s()); els.forEach(e => e.remove()); },
      };
    },
  },
];

// ── Measurement ──────────────────────────────────────────────────────────────

// One sample: `iters` timed calls of run() on a fresh setup, after two
// warm-up calls. Returns ms per call and work done per call. Lives here, not
// in the runner, so each build's copy has its own call sites.
export async function measure(c, lib, iters, gc) {
  const inst = await c.setup(lib);
  try {
    const call = () => inst.run();
    for (let i = 0; i < 2; i++) await call();
    gc();
    const w0 = inst.work ? inst.work() : 0;
    const t0 = performance.now();
    for (let i = 0; i < iters; i++) await call();
    const ms = (performance.now() - t0) / iters;
    const work = inst.work ? (inst.work() - w0) / iters : null;
    if (inst.check) inst.check();
    return { ms, work };
  } finally {
    if (inst.teardown) await inst.teardown();
  }
}
