import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { compileIsland } from './compiler/compile.mjs';

const html = '<form id="island"><input id="value" data-bind="n"><button id="go" type="button">Go</button></form>';
const source = `import { state, bindDom } from 'lume-js';
export function mount(root) {
  const ui = state({ n: 0 });
  const off = bindDom(root, ui, { immediate: true });
  const go = root.querySelector('#go');
  const click = () => { ui.n++; };
  go.addEventListener('click', click);
  return () => { go.removeEventListener('click', click); off(); };
}`;
const field = '<input id="value" data-bind="n">';
function markup(control) { return html.replace(field, control); }
for (const type of ['radio', 'file', 'password', 'date', 'hidden', 'range', 'email', 'url', 'tel', 'time', 'color', 'unknown']) {
  test('reject unsupported input type ' + type, () => {
    assert.throws(() => compileIsland(source, markup(`<input id="value" type="${type}" data-bind="n">`)), /Only text\/search/);
  });
}
const cases = [
  ['empty type', markup('<input id="value" type="" data-bind="n">'), /omit type/],
  ['external form ID', markup('<input id="value" form="other" data-bind="n">'), /External form/],
  ['external datalist ID', markup('<input id="value" list="suggestions" data-bind="n">'), /datalist/],
  ['form without id', html.replace(' id="island"', ''), /containing native form/],
  ['form invalid id', html.replace('id="island"', 'id="bad id"'), /containing native form/],
  ['multiple select', markup('<select id="value" multiple data-bind="n"><option value="1">One</option></select>'), /Multiple select/],
  ['implicit option close', markup('<select id="value" data-bind="n"><option value="1">One<option value="2">Two</select>'), /explicit closing tags/],
  ['implicit optgroup close', markup('<select id="value" data-bind="n"><optgroup label="Group"><option>One</option></select>'), /explicit closing tags/],
  ['parser-dropped select markup', markup('<select id="value" data-bind="n"><div></div><option>One</option></select>'), /static options/],
  ['parser-repaired option markup', markup('<select id="value" data-bind="n"><option><b>One</b></option></select>'), /static text|static options/],
  ['nonoption text', markup('<select id="value" data-bind="n">extra<option>One</option></select>'), /static text/],
  ['reactive option', markup('<select id="value" data-bind="n"><option data-bind="n">One</option></select>'), /cannot have reactive/],
  ['reactive optgroup', markup('<select id="value" data-bind="n"><optgroup data-disabled="n" label="Group"><option>One</option></optgroup></select>'), /cannot have reactive/],
  ['wrong checked control', markup('<input id="value" type="text" data-bind="n" data-checked="n">'), /checkbox inputs/],
  ['wrong required target', markup('<p id="value" data-bind="n" data-required="n">One</p>'), /native controls/],
  ['nested control path', markup('<input id="value" data-bind="n.child">'), /declared flat/],
  ['meta control path', markup('<input id="value" data-bind="$subscribe">'), /declared flat/],
  ['inline input handler', markup('<input id="value" data-bind="n" oninput="alert(1)">'), /inline or declarative/],
  ['declarative input handler', markup('<input id="value" data-bind="n" data-oninput="n">'), /inline or declarative/],
  ['nested scope', markup('<input id="value" data-bind="n" data-bind-scope>'), /Nested binding scopes/],
  ['editable', markup('<input id="value" data-bind="n" contenteditable>'), /editable elements/]
];
for (const [name, input, diagnostic] of cases) test('reject markup: ' + name, () => assert.throws(() => compileIsland(source, input), diagnostic));

test('supported native inputs and delegated disposal', () => {
  for (const type of ['text', 'search', 'number', 'checkbox']) {
    const code = compileIsland(source, markup(`<input id="value" type="${type}" data-bind="n" data-required="n" data-disabled="n">`));
    assert.match(code, /root.addEventListener\('input', onInput\)/);
    assert.match(code, /root.removeEventListener\('input', onInput\)/);
    assert.doesNotMatch(code, /\bProxy\b|\$subscribe|\bimport\s/);
    if (type === 'number') assert.match(code, /Object.is\(el0.valueAsNumber, values/);
    if (type === 'text' || type === 'search') assert.match(code, /Object.is\(el0.value, values/);
    if (type === 'checkbox') assert.match(code, /el0.checked = Boolean/);
  }
  const checkbox = compileIsland(source, markup('<input id="value" type="checkbox" data-checked="n">'));
  assert.doesNotMatch(checkbox, /root.addEventListener\('input'/);
  assert.match(checkbox, /el0\["checked"\] = Boolean/);
});

test('text-area and single select assign native value directly', () => {
  const textarea = compileIsland(source, markup('<textarea id="value" data-bind="n"></textarea>'));
  assert.match(textarea, /set\("n", el0.value\)/);
  assert.match(textarea, /el0.value = values\["n"\] \?\? ''/);
  assert.doesNotMatch(textarea, /Object.is\(el0.value/);
  const select = compileIsland(source, markup('<select id="value" data-bind="n"><option value="1">&lt;One&gt;</option><optgroup label="More"><option value="2">Two</option></optgroup></select>'));
  assert.match(select, /select-one/);
  assert.match(select, /Static island options mismatch/);
  assert.match(select, /el0.value = values\["n"\] \?\? ''/);
});

test('form source and html generate deterministic module', () => {
  const app = readFileSync(new URL('./fixtures/form/app.js', import.meta.url), 'utf8');
  const markup = readFileSync(new URL('./fixtures/form/island.html', import.meta.url), 'utf8');
  assert.equal(compileIsland(app, markup), compileIsland(app, markup));
});

test('same grammar rejects arbitrary event-aware handlers', () => {
  assert.throws(() => compileIsland(source.replace("const click = ()", "const click = (event)"), html), /zero-parameter/);
  assert.throws(() => compileIsland(source.replace("go.addEventListener('click'", "go.addEventListener('input'"), html), /addEventListener/);
});
