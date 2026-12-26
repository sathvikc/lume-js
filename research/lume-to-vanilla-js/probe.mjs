// Feasibility experiment only. Not a compiler or a supported API.
import assert from 'node:assert/strict';
import { build } from 'esbuild';
import { chromium } from '@playwright/test';
import { JSDOM } from 'jsdom';
import { gzipSync, brotliCompressSync, constants } from 'node:zlib';
import { resolve } from 'node:path';

const html = '<main><p id="count" data-bind="count"></p><output id="label" data-bind="label"></output><button id="go">Go</button></main>';
const authored = `import { state, bindDom } from 'lume-js';
const ui = state({ count: 0, label: 'ready' });
bindDom(document.body, ui);
document.querySelector('#go').addEventListener('click', () => {
  ui.count++;
  ui.count++;
  ui.label = '<b>' + ui.count + '</b>';
});`;
// Hand-written achievable output, NOT an automated transform. The fixed
// DOM and synchronous writes let us specialize the microtask scheduler.
const direct = `let count = 0, label = 'ready', queued = false;
const countNode = document.querySelector('#count');
const labelNode = document.querySelector('#label');
function render() {
  queued = false;
  countNode.textContent = String(count);
  labelNode.textContent = label;
}
render();
document.querySelector('#go').addEventListener('click', () => {
  count++;
  count++;
  label = '<b>' + count + '</b>';
  if (!queued) { queued = true; queueMicrotask(render); }
});`;
async function bundle(contents, minify, useLume) {
  const result = await build({
    stdin: {contents, resolveDir: process.cwd()},
    alias: useLume ? {'lume-js': resolve('src/index.js')} : {},
    bundle: true, minify, format: 'esm', target: 'es2020',
    write: false, metafile: true,
  });
  assert.equal(Object.values(result.metafile.outputs)[0].imports.length, 0);
  return result.outputFiles[0].text;
}
function bytes(source) {
  return {raw: Buffer.byteLength(source),
    gzip: gzipSync(source, {level:9}).length,
    brotli: brotliCompressSync(source, {params:{[constants.BROTLI_PARAM_QUALITY]:11}}).length};
}
const a = await bundle(authored, true, true);
const b = await bundle(direct, true, false);
const simulation = process.env.DOM_SIMULATION === '1';
const browser = simulation ? null : await chromium.launch({executablePath: process.env.CHROMIUM, args:['--no-sandbox']});
try {
  async function probe(code) {
    if (simulation) {
      const dom = new JSDOM(html, {runScripts:'outside-only'});
      try {
        await new Promise(resolve => dom.window.addEventListener('load',resolve,{once:true}));
        dom.window.eval(code);
        return JSON.parse(JSON.stringify(await dom.window.eval('(' + exercise.toString() + ')()')));
      } finally { dom.window.close(); }
    }
    const page = await browser.newPage();
    const errors = [];
    page.on('pageerror', e => errors.push(e.message));
    await page.setContent(html);
    await page.addScriptTag({type:'module',content:code});
    await page.waitForFunction(() => document.querySelector('#label').textContent === 'ready');
    const trace = await page.evaluate(exercise);
    assert.deepEqual(errors, []);
    await page.close();
    return trace;
  }
  async function exercise() {
      const count = document.querySelector('#count');
      const label = document.querySelector('#label');
      const click = () => document.querySelector('#go').click();
      const read = () => [count.textContent,label.textContent,label.childElementCount];
      const result = [read()];
      click(); click(); result.push(read());
      await Promise.resolve(); result.push(read());
      click(); await Promise.resolve(); result.push(read());
      return result;
  }
  const expected = [['0','ready',0], ['0','ready',0], ['4','<b>4</b>',0], ['6','<b>6</b>',0]];
  const baseline = await probe(a);
  assert.deepEqual(baseline,expected);
  assert.deepEqual(await probe(b), baseline);
  console.log(JSON.stringify({authored:bytes(authored),
    bundled:{unminified:bytes(await bundle(authored,false,true)),minified:bytes(a)},
    handwritten:{unminified:bytes(direct),minified:bytes(b)},
    engine:simulation ? 'jsdom (simulation)' : browser.version(), trace:baseline}, null, 2));
} finally { await browser?.close(); }
