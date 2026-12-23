// From the repository root, see ../README.md. Does not import or run peer code.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { brotliCompressSync, gzipSync } from 'node:zlib';
import { build } from 'esbuild';
import { minify } from 'terser';
import { chromium } from 'playwright';
import { terserOptions } from '../../../../scripts/terser-options.js';

const [dist, peers, executablePath] = process.argv.slice(2);
assert(dist && peers, 'Pass the packed dist directory and scratch peer node_modules directory');
const sizes = data => [data.length, gzipSync(data).length, brotliCompressSync(data).length];
const bundle = entryPoints => build({
  entryPoints, bundle: true, platform: 'browser', format: 'esm',
  target: 'es2020', write: false, metafile: true,
});
console.log(process.version, 'packed entry groups, files, raw / gzip / Brotli bytes');
for (const names of [
  ['state.min.mjs'], ['index.min.mjs'], ['handlers.min.mjs'],
  ['index.min.mjs', 'addons.min.mjs'], ['index.min.mjs', 'addons.min.mjs', 'handlers.min.mjs'],
  ['lume.global.js'], ['state.mjs'], ['index.mjs'], ['index.mjs', 'addons.mjs'],
]) {
  const files = new Set();
  for (const name of names) {
    const result = await bundle([resolve(dist, name)]);
    for (const path of Object.keys(result.metafile.inputs)) files.add(path);
  }
  const total = [0, 0, 0];
  for (const path of files) {
    sizes(readFileSync(path)).forEach((n, i) => { total[i] += n; });
  }
  console.log(names.join(' + '), files.size, total);
}
console.log('Normalized standalone browser ESM bundles, raw / gzip / Brotli bytes');
for (const entry of [
  resolve(peers, '@preact/signals-core/dist/signals-core.module.js'),
  resolve(peers, 'alien-signals/esm/index.mjs'),
  resolve(peers, 'alien-signals/esm/system.mjs'),
  'src/state.js', 'src/index.js',
]) {
  const result = await bundle([entry]);
  const { code } = await minify(result.outputFiles[0].text, terserOptions);
  console.log(entry.split('node_modules/').pop(), sizes(Buffer.from(code)));
}

const browser = await chromium.launch({ executablePath });
try {
  const page = await browser.newPage();
  await page.setContent('<main><button data-onclick="save">Save</button></main>');
  await page.addScriptTag({ path: resolve(dist, 'lume.global.js') });
  const results = await page.evaluate(async () => {
    const root = document.querySelector('main');
    const button = root.firstElementChild;
    let clicks = 0;
    const store = Lume.state({ save: () => { clicks++; } });
    const options = { handlers: [Lume.on('click')], immediate: true };
    const stop = Lume.bindDom(root, store, options);
    const click = () => { button.click(); return clicks; };
    const bound = click();
    stop();
    const afterStop = click();
    const stopLive = Lume.bindLive(root, store, options);
    const rebound = click();
    button.removeAttribute('data-onclick');
    await new Promise(resolve => setTimeout(resolve, 0));
    const afterRemoval = click();
    stopLive();
    return { bound, afterStop, rebound, afterRemoval };
  });
  assert.deepEqual(results, { bound: 1, afterStop: 2, rebound: 3, afterRemoval: 4 });
  console.log('Chromium', browser.version(), results);

  // Serve the repository example against the packed CDN modules, without a dev server.
  const todo = await browser.newPage();
  const errors = [];
  todo.on('pageerror', err => errors.push(err.message));
  const imports = { 'lume-js': '/index.min.mjs', 'lume-js/addons': '/addons.min.mjs' };
  const map = '<script type="importmap">' + JSON.stringify({ imports }) + '</script>';
  const html = readFileSync('examples/todo/index.html', 'utf8').replace('</head>', map + '</head>');
  await todo.route('**/*', route => {
    const path = new URL(route.request().url()).pathname;
    if (path === '/') return route.fulfill({ contentType: 'text/html', body: html });
    if (path === '/main.js') return route.fulfill({ path: 'examples/todo/main.js' });
    if (Object.values(imports).includes(path)) {
      return route.fulfill({ contentType: 'text/javascript', path: resolve(dist, path.slice(1)) });
    }
    return route.fulfill({ status: 204 });
  });
  await todo.goto('http://localhost/');
  const count = () => todo.locator('#todo-list .empty').count();
  const initial = await count();
  await todo.locator('#new-todo').fill('Tea');
  await todo.locator('#new-todo').press('Enter');
  const added = await count();
  assert.equal(await todo.locator('#todo-list .title').textContent(), 'Tea');
  await todo.locator('[data-filter="completed"]').click();
  const filtered = await count();
  assert.equal(await todo.locator('#todo-list .title').count(), 0);
  assert.deepEqual(errors, []);
  assert.deepEqual([initial, added, filtered], [1, 0, 0]);
  console.log('Todo empty notices', [initial, added, filtered]);
} finally {
  await browser.close();
}
