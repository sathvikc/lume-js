import assert from 'node:assert/strict';
import { build } from 'esbuild';
import { readFileSync } from 'node:fs';
import { gzipSync, brotliCompressSync, constants } from 'node:zlib';
import { createHash } from 'node:crypto';
import { resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { compileIsland } from './compiler/compile.mjs';
import { compileRepeatStudy } from './compiler/repeat-study.mjs';

export const here = dirname(fileURLToPath(import.meta.url));
const repo = resolve(here, '../..');
export const fixtures = ['summary', 'notice'];
export const variants = ['package-bundle', 'source-bundle', 'compiled', 'handwritten'];

export function size(text) {
  return { raw: Buffer.byteLength(text), gzip: gzipSync(text, { level: 9 }).length,
    brotli: brotliCompressSync(text, { params: { [constants.BROTLI_PARAM_QUALITY]: 11 } }).length };
}
function totals(a, b) {
  return Object.fromEntries(Object.keys(a).map(key => [key, a[key] + b[key]]));
}
export function hash(text) { return createHash('sha256').update(text).digest('hex'); }
export async function bundle(fixture, code, variant, minify, packageRoot) {
  const dir = resolve(here, 'fixtures', fixture);
  const result = await build({
    stdin: { contents: `import { mount } from 'virtual:mount';\nexport { mount };\nexport const dispose = mount(document.querySelector('#island'));`, resolveDir: dir },
    plugins: [{
      name: 'research-entry',
      setup(builder) {
        builder.onResolve({ filter: /^virtual:mount$/ }, () => ({ path: 'mount', namespace: 'research' }));
        builder.onLoad({ filter: /.*/, namespace: 'research' }, () => ({ contents: code, resolveDir: dir, loader: 'js' }));
      }
    }],
    alias: variant === 'source-bundle' ? {
      'lume-js': resolve(repo, 'src/index.js'),
      'lume-js/handlers': resolve(repo, 'src/handlers/index.js'),
      'lume-js/addons': resolve(repo, 'src/addons/index.js')
    } : packageRoot ? {
      'lume-js': resolve(packageRoot, 'dist/index.mjs'),
      'lume-js/handlers': resolve(packageRoot, 'dist/handlers.mjs'),
      'lume-js/addons': resolve(packageRoot, 'dist/addons.mjs')
    } : {},
    bundle: true, minify, format: 'esm', target: 'es2020', write: false, metafile: true
  });
  assert.deepEqual(Object.values(result.metafile.outputs)[0].imports, []);
  if (variant === 'compiled' || variant === 'handwritten') {
    assert.ok(!Object.keys(result.metafile.inputs).some(p => p.includes('src/core/') || p.includes('dist/shared-')));
  }
  return result.outputFiles[0].text;
}

export async function buildAssets(selectedFixtures = fixtures, selectedVariants = variants) {
  const assets = new Map(), evidence = {};
  for (const fixture of selectedFixtures) {
    const dir = resolve(here, 'fixtures', fixture);
    const html = readFileSync(resolve(dir, 'island.html'), 'utf8');
    const authored = readFileSync(resolve(dir, 'app.js'), 'utf8');
    const compiler = fixture === "repeat" ? compileRepeatStudy : compileIsland;
    const compiled = compiler(authored, html);
    assert.equal(compiled, compiler(authored, html));
    assert.doesNotMatch(compiled, /\bProxy\b|\$subscribe|\bimport\s/);
    const handwritten = selectedVariants.includes('handwritten') ? readFileSync(resolve(dir, 'manual.js'), 'utf8') : null;
    const page = '<!doctype html><html lang="en"><head><meta charset="utf-8"><title>Static island</title></head><body>' +
      html + '<script type="module" src="./app.js"></script></body></html>';
    const htmlSize = size(page);
    const result = { html: htmlSize, generatedModule: { ...size(compiled), sha256: hash(compiled) }, variants: {} };
    for (const variant of selectedVariants) {
      const code = variant === 'compiled' ? compiled : variant === 'handwritten' ? handwritten : authored;
      const unmin = await bundle(fixture, code, variant, false);
      const min = await bundle(fixture, code, variant, true);
      const sizes = { unminified: size(unmin), minified: size(min) };
      result.variants[variant] = { js: sizes,
        total: { unminified: totals(htmlSize, sizes.unminified), minified: totals(htmlSize, sizes.minified) },
        minifiedSha256: hash(min) };
      assets.set(`/${fixture}/${variant}/index.html`, { content: page, type: 'text/html; charset=utf-8' });
      assets.set(`/${fixture}/${variant}/app.js`, { content: min, type: 'text/javascript; charset=utf-8' });
    }
    evidence[fixture] = result;
  }
  return { assets, evidence };
}
