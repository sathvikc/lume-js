// @vitest-environment node
import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { buildCdnBundles } from '../../scripts/build-cdn.js';
import { terserOptions } from '../../scripts/terser-options.js';

// Builds the real *.min.mjs files into a temp dir and loads them the way a
// no-build page does: separate files, relative imports between them. Before
// addons.min.mjs shared the core, it carried its own copy, so a computed()
// from it never saw reads of a store made with index.min.mjs.

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');

let dir;
const load = (file) => import(pathToFileURL(path.join(dir, file)).href);
const tick = () => new Promise((r) => setTimeout(r, 0));

beforeAll(async () => {
  dir = fs.mkdtempSync(path.join(os.tmpdir(), 'lume-build-cdn-'));
  await buildCdnBundles({ root, outDir: dir, terserOptions, logLevel: 'silent' });
}, 60_000);

afterAll(() => {
  fs.rmSync(dir, { recursive: true, force: true });
});

describe('minified CDN builds', () => {
  it('addons.min.mjs loads the core from index.min.mjs instead of bundling it', () => {
    const addons = fs.readFileSync(path.join(dir, 'addons.min.mjs'), 'utf8');
    expect(addons).toMatch(/from\s*"\.\/index\.min\.mjs"/);
  });

  it('computed() from addons.min.mjs tracks a store made with index.min.mjs', async () => {
    const { state } = await load('index.min.mjs');
    const { computed, watch, isReactive } = await load('addons.min.mjs');

    const store = state({ n: 1 });
    const doubled = computed(() => store.n * 2);
    const seen = [];
    watch(store, 'n', (v) => seen.push(v));

    store.n = 5;
    await tick();

    expect(doubled.value).toBe(10);
    expect(seen).toContain(5);
    expect(isReactive(store)).toBe(true);
  });

  it('state, index and handlers stay single self-contained files', () => {
    for (const file of ['state.min.mjs', 'index.min.mjs', 'handlers.min.mjs']) {
      const code = fs.readFileSync(path.join(dir, file), 'utf8');
      expect(code, file).not.toMatch(/\bfrom\s*"/);
    }
  });

  it('logging stays safe where console is not defined', async () => {
    const { state, batch } = await load('index.min.mjs');
    const store = state({ n: 0 });
    const saved = globalThis.console;
    delete globalThis.console;
    try {
      // batch() warns about an async function; with no console the warning
      // must be skipped, not turned into a ReferenceError.
      expect(() => batch(async () => { store.n = 1; })).not.toThrow();
    } finally {
      globalThis.console = saved;
    }
  });
});
