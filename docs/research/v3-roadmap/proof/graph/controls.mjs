// Run from the same packed consumer as baseline.mjs. No DOM or timer benchmarks.
import assert from 'node:assert/strict';
import { state, batch, effect } from 'lume-js';
import { createGraph } from './graph-mock.mjs';

function cartTrial(runtime, cached) {
  const cart = runtime.state({ items: [{ quantity: 1, price: 20 }] });
  const settings = runtime.state({ coupon: 0, taxRate: 0.1 });
  let scans = 0;
  const derive = fn => {
    if (!cached) return fn;
    const c = runtime.computed(fn);
    return () => c.value;
  };
  const subtotal = derive(() => {
    scans++;
    return cart.items.reduce((sum, item) => sum + item.quantity * item.price, 0);
  });
  const total = derive(() => Math.max(0, subtotal() - settings.coupon) * (1 + settings.taxRate));
  const display = [];
  const stop = runtime.effect(() => { display.push(total()); });
  const inside = runtime.batch(() => {
    cart.items = [{ quantity: 2, price: 20 }];
    settings.coupon = 5;
    return [subtotal(), total()];
  });
  stop();
  assert.deepEqual(inside, [40, 38.5]);
  assert.deepEqual(display, [22, 38.5]);
  return { inside, display, scans };
}

const plainV2 = cartTrial({ state, batch, effect }, false);
const graph = createGraph();
const cachedMock = cartTrial(graph, true);
assert.equal(plainV2.scans, 4);
assert.equal(cachedMock.scans, 2);
// The returned stop() removed the effect. The raw edge count is not a heap measurement.
const afterStop = graph.stats();
assert.deepEqual(afterStop, { edges: 4, pending: 0 });

const g = createGraph();
const a = g.state({ x: 1 }), b = g.state({ x: 2 }), sums = [];
const stop = g.effect(() => { sums.push(a.x + b.x); });
a.x = 2;
b.x = 3;
await new Promise(resolve => setTimeout(resolve, 0));
stop();
assert.deepEqual(sums, [3, 5]);
assert.deepEqual(g.stats(), { edges: 0, pending: 0 });

const longLived = g.state({ x: 1 });
const direct = g.computed(() => longLived.x * 2);
assert.equal(direct.value, 2);
const directReadEdges = g.stats().edges;
assert.equal(directReadEdges, 1);
direct.dispose();
assert.equal(g.stats().edges, 0);
console.log(JSON.stringify({ node: process.version, plainV2, cachedMock, afterStop, sums, directReadEdges }, null, 2));
