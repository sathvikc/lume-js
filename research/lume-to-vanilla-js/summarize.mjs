import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const read = name => JSON.parse(readFileSync(fileURLToPath(new URL('./evidence/' + name, import.meta.url)), 'utf8'));
const prefix = process.argv.includes('--repeat-study') ? 'repeat-study-' : process.argv.includes('--derived') ? 'derived-' : process.argv.includes('--form-corrected') ? 'form-corrected-' : process.argv.includes('--form') ? 'form-' : '';
const correctness = read(prefix + 'correctness.json');
const trials = [prefix + 'measure-run1.json', prefix + 'measure-run2.json'].flatMap((name, run) => read(name).trials.map(t => ({ ...t, run })));
const median = values => {
  const a = [...values].sort((x, y) => x - y);
  const i = Math.floor(a.length / 2);
  return a.length % 2 ? a[i] : (a[i - 1] + a[i]) / 2;
};
const round = n => Math.round(n * 100) / 100;
function metric(values) {
  return { median: round(median(values)), min: round(Math.min(...values)), max: round(Math.max(...values)) };
}
const metrics = {
  loadMs: t => t.navigation.loadMs,
  dclMs: t => t.navigation.dclMs,
  responseMs: t => t.navigation.responseMs,
  separateMs: t => t.interaction.separateMs,
  burstMs: t => t.interaction.burstMs,
  heapBeforeKiB: t => t.before.usedBytes / 1024,
  heapAfterKiB: t => t.after.usedBytes / 1024,
  heapCapacityBeforeKiB: t => t.before.totalBytes / 1024,
  heapCapacityAfterKiB: t => t.after.totalBytes / 1024,
  documentsBefore: t => t.before.documents,
  documentsAfter: t => t.after.documents,
  nodesBefore: t => t.before.nodes,
  nodesAfter: t => t.after.nodes,
  listenersBefore: t => t.before.jsEventListeners,
  listenersAfter: t => t.after.jsEventListeners,
  islandElements: t => t.interaction.elements
};
const timingNames = ['loadMs', 'separateMs', 'burstMs'];
const result = { trials: trials.length, fixtures: {} };
for (const [fixture, proof] of Object.entries(correctness.fixtures)) {
  const f = { html: proof.html, variants: {}, paired: {}, traceSteps: proof.trace.length,
    mutationRecords: proof.trace.reduce((n, s) => n + s.mutations.length, 0), traceSha256: proof.traceSha256 };
  for (const [variant, sizes] of Object.entries(proof.variants)) {
    f.variants[variant] = { sizes, measurements: {} };
    for (const [encoding, key, count] of [['identity', 'raw', 16], ['gzip', 'gzip', 4], ['br', 'brotli', 4]]) {
      const rows = trials.filter(t => t.fixture === fixture && t.variant === variant && t.encoding === encoding && t.stage === 'main');
      assert.equal(rows.length, count);
      for (const t of rows) assert.equal(t.actualPayloadBytes, sizes.total.minified[key]);
      f.variants[variant].measurements[encoding] = { n: count, actualPayloadBytes: sizes.total.minified[key],
        ...Object.fromEntries(Object.entries(metrics).map(([name, get]) => [name, metric(rows.map(get))])) };
    }
  }
  for (const [stage, candidate, n] of [['main', 'compiled', 16], ['aa', 'source-control', 8]]) {
    const baselines = trials.filter(t => t.fixture === fixture && t.variant === 'source-bundle' && t.encoding === 'identity' && t.stage === stage);
    assert.equal(baselines.length, n);
    f.paired[stage] = {};
    for (const name of timingNames) {
      const values = baselines.map(base => {
        const other = trials.find(t => t.fixture === fixture && t.variant === candidate && t.encoding === 'identity' && t.stage === stage && t.run === base.run && t.round === base.round);
        assert.ok(other);
        return metrics[name](other) - metrics[name](base);
      });
      f.paired[stage][name] = { ...metric(values), belowZero: values.filter(x => x < 0).length, n };
    }
  }
  result.fixtures[fixture] = f;
}
console.log(JSON.stringify(result, null, 2));
