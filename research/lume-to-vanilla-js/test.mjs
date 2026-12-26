import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, writeFileSync, mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { spawnSync } from 'node:child_process';
import { compileIsland } from './compiler/compile.mjs';

const here = dirname(fileURLToPath(import.meta.url));
const html = '<section><p id="value" data-bind="n">0</p><button id="go" type="button">Go</button></section>';
const source = `import { state, bindDom, batch } from 'lume-js';
export function mount(root) {
  const ui = state({ n: 0, label: null });
  const unbind = bindDom(root, ui, { immediate: true });
  const go = root.querySelector('#go');
  const action = () => { ui.n++; };
  go.addEventListener('click', action);
  return () => { go.removeEventListener('click', action); unbind(); };
}`;
const replace = (a, b) => {
  assert.ok(source.includes(a), a);
  return source.replace(a, b);
};
const cases = [
  ['unused computed import', replace("import { state", "import { computed } from 'lume-js/addons';\nimport { state"), /requires a supported static computed bridge/],
  ['addon watch', replace("import { state", "import { watch } from 'lume-js/addons';\nimport { state"), /Unsupported|named imports/],
  ['effect', replace('bindDom, batch', 'bindDom, batch, effect'), /Unsupported/],
  ['repeat', replace("import { state", "import { repeat } from 'lume-js/addons';\nimport { state"), /Unsupported|named imports/],
  ['persist', replace("import { state", "import { persist } from 'lume-js/addons';\nimport { state"), /Unsupported|named imports/],
  ['bindLive', replace("import { state", "import { bindLive } from 'lume-js/addons';\nimport { state"), /Unsupported|named imports/],
  ['aliased import', replace('state, bindDom', 'state as create, bindDom'), /canonical names/],
  ['side-effect import', "import 'lume-js';\n" + source, /named imports/],
  ['external module', "import { api } from './api.js';\n" + source, /named imports/],
  ['top-level code', "console.log('no');\n" + source, /Only imports/],
  ['top-level store', replace('export function mount(root) {\n  const ui = state({ n: 0, label: null });', 'const ui = state({ n: 0, label: null });\nexport function mount(root) {'), /Only imports/],
  ['nested state', replace('label: null', 'label: { text: "ready" }'), /primitive literals/],
  ['function state', replace('label: null', 'label: () => 1'), /primitive literals/],
  ['getter state', replace('label: null', 'get label() { return 1; }'), /methods and accessors/],
  ['spread state', replace('label: null', '...other'), /Object spread/],
  ['reserved key', replace('label: null', '__proto__: null'), /Reserved/],
  ['meta key', replace('label: null', '$subscribe: null'), /Reserved/],
  ['duplicate key', replace('label: null', 'n: 3'), /Duplicate/],
  ['dynamic key write', replace('ui.n++;', "ui['n']++;"), /declared flat/],
  ['dynamic key read', replace('ui.n++;', "ui.n = ui['n'];"), /Unsupported expression/],
  ['undeclared key', replace('ui.n++;', 'ui.unknown++;'), /declared flat/],
  ['nested read', replace('ui.n++;', 'ui.n = ui.label.length;'), /declared flat/],
  ['escaped state', replace('ui.n++;', 'other(ui);'), /fixed-key assignments/],
  ['alias', replace('ui.n++;', 'const copy = ui; copy.n++;'), /Listener bodies/],
  ['unknown call', replace('ui.n++;', 'ui.n = Math.random();'), /Unsupported expression/],
  ['compound write', replace('ui.n++;', 'ui.n += 2;'), /fixed-key assignments/],
  ['async listener', replace('const action = ()', 'const action = async ()'), /synchronous listener/],
  ['event parameter', replace('const action = ()', 'const action = (event)'), /zero-parameter/],
  ['awaited load', replace('ui.n++;', 'ui.n = Promise.resolve(2);'), /Unsupported expression/],
  ['dynamic selector', replace("querySelector('#go')", "querySelector(selector)"), /root.querySelector/],
  ['non-click event', replace("addEventListener('click'", "addEventListener('input'"), /addEventListener/],
  ['listener options', replace("addEventListener('click', action)", "addEventListener('click', action, { once: true })"), /no options/],
  ['missing cleanup', replace("go.removeEventListener('click', action); ", ''), /remove each/],
  ['no unbind', replace(' unbind();', ''), /disposer/],
  ['deferred binding', replace('immediate: true', 'immediate: false'), /immediate: true/],
  ['custom handler', replace('immediate: true', 'immediate: true, handlers: [{ attr: "data-x", apply() {} }]'), /Unsupported handler/],
  ['nested batch', replace('ui.n++;', 'batch(() => { batch(() => { ui.n++; }); });'), /non-nested/],
  ['async batch', replace('ui.n++;', 'batch(async () => { ui.n++; });'), /synchronous batch/],
  ['untrusted URL attr', replace('import { state', "import { stringAttr } from 'lume-js/handlers';\nimport { state").replace('immediate: true', 'immediate: true, handlers: [stringAttr("href")]'), /outside the approved/],
  ['code attr', replace('import { state', "import { stringAttr } from 'lume-js/handlers';\nimport { state").replace('immediate: true', 'immediate: true, handlers: [stringAttr("onclick")]'), /outside the approved/],
  ['srcdoc attr', replace('import { state', "import { stringAttr } from 'lume-js/handlers';\nimport { state").replace('immediate: true', 'immediate: true, handlers: [stringAttr("srcdoc")]'), /outside the approved/],
  ['CSS attr', replace('import { state', "import { stringAttr } from 'lume-js/handlers';\nimport { state").replace('immediate: true', 'immediate: true, handlers: [stringAttr("style")]'), /outside the approved/],
  ['unknown ARIA', replace('import { state', "import { ariaAttr } from 'lume-js/handlers';\nimport { state").replace('immediate: true', 'immediate: true, handlers: [ariaAttr("checked")]'), /outside the approved/],
  ['declarative on', replace('import { state', "import { on } from 'lume-js/handlers';\nimport { state"), /Unsupported/],
  ['JS syntax error', source + '}', /app.js:/],
  ['TypeScript annotation', replace('mount(root)', 'mount(root: HTMLElement)'), /mount\(root\)/]
];
for (const [name, input, diagnostic] of cases) {
  test('reject source: ' + name, () => assert.throws(() => compileIsland(input, html), diagnostic));
}

const htmlCases = [
  ['nested binding', html.replace('data-bind="n"', 'data-bind="n.label"'), /declared flat/],
  ['missing key', html.replace('data-bind="n"', 'data-bind="absent"'), /declared flat/],
  ['file input', html.replace('<p id="value" data-bind="n">0</p>', '<input type="file" id="value" data-bind="n">'), /Only text\/search/],
  ['nested subtree', html.replace('>0</p>', '><b>0</b></p>'), /leaf text element/],
  ['nested scope', html.replace('<p id', '<p data-bind-scope id'), /Nested binding scopes/],
  ['contenteditable', html.replace('<p id', '<p contenteditable id'), /editable elements/],
  ['inline event', html.replace('id="go"', 'id="go" onclick="doSomething()"'), /inline or declarative/],
  ['declarative event', html.replace('id="go"', 'id="go" data-onclick="n"'), /inline or declarative/],
  ['unregistered class', html.replace('id="go"', 'id="go" data-class-active="n"'), /Unregistered binding/],
  ['script', html.replace('</section>', '<script>bad()</script></section>'), /executable/],
  ['custom element', html.replace('</section>', '<x-widget></x-widget></section>'), /Dynamic/],
  ['foreign element', html.replace('</section>', '<svg><text>x</text></svg></section>'), /foreign/],
  ['template', html.replace('</section>', '<template><p>Hi</p></template></section>'), /Dynamic/],
  ['missing ID', html.replace('id="value" ', ''), /unique simple ID/],
  ['duplicate ID', html.replace('</section>', '<span id="value"></span></section>'), /Duplicate ID/],
  ['missing event target', html.replace('id="go"', 'id="gone"'), /Event target/],
  ['submit button', html.replace('type="button"', 'type="submit"'), /Event target/],
  ['disabled div', html.replace('data-bind="n"', 'data-bind="n" data-disabled="n"'), /only on native buttons/],
  ['checked state', html.replace('data-bind="n"', 'data-bind="n" data-checked="n"'), /checkbox inputs/],
  ['root binding', html.replace('<section>', '<section id="root" data-bind="n">'), /below the root/],
  ['multiple roots', html + '<div></div>', /exactly one/],
  ['full document', '<!doctype html><html><body>' + html + '</body></html>', /exactly one/],
  ['subscriber cap', html.replace('</section>', Array.from({length: 1000}, (_, i) => `<span id="target${i}" data-bind="n"></span>`).join('') + '</section>'), /subscriber limit/]
];
for (const [name, input, diagnostic] of htmlCases) {
  test('reject markup: ' + name, () => assert.throws(() => compileIsland(source, input), diagnostic));
}

test('deterministic plain ESM output with no unused batch machinery', () => {
  const out = compileIsland(source, html);
  assert.equal(out, compileIsland(source, html));
  assert.match(out, /export function mount/);
  assert.doesNotMatch(out, /\bProxy\b|\$subscribe|\bimport\s|function runBatch/);
});

test('CLI accepts separate new output, rejects unsupported input and will not overwrite', () => {
  const dir = mkdtempSync(join(tmpdir(), 'lume-compile-test-'));
  const src = join(dir, 'app.js'), markup = join(dir, 'island.html'), out = join(dir, 'generated.mjs');
  const run = () => spawnSync(process.execPath, [join(here, 'convert.mjs'), src, markup, out], { encoding: 'utf8' });
  try {
    writeFileSync(src, source); writeFileSync(markup, html);
    assert.equal(run().status, 0);
    const before = readFileSync(out, 'utf8');
    assert.equal(before, compileIsland(source, html));
    assert.notEqual(run().status, 0);
    writeFileSync(src, replace('ui.n++;', 'window.alert(ui);'));
    const unsupported = run();
    assert.notEqual(unsupported.status, 0);
    assert.match(unsupported.stderr, /app.js:\d+:\d+:/);
    assert.equal(readFileSync(out, 'utf8'), before);
  } finally { rmSync(dir, { recursive: true, force: true }); }
});
