import test from 'node:test';
import assert from 'node:assert/strict';
import { compileIsland } from './compiler/compile.mjs';

const source = `import { state, bindDom } from 'lume-js';
import { classToggle, stringAttr } from 'lume-js/handlers';
export function mount(root) {
  const ui=state({ n: null });
  const off=bindDom(root,ui,{immediate:true,handlers:[classToggle('active'),stringAttr('title')]});
  return ()=>{ off(); };
}`;
const field = (id,name) => `<input id="${id}"${name ? ` name="${name}"` : ''} data-bind="n">`;
const form = inner => `<form id="island">${inner}<p id="out" data-bind="n"></p></form>`;
const nested = (inner,attrs='') => `<section id="island"><form id="filters"${attrs}>${inner}</form><p id="out" data-bind="n"></p></section>`;
for (const name of ['id','contains','tagName','attributes','namespaceURI','localName','hasAttribute','getAttribute','constructor','elements']) {
  test('allow harmless root form field name: '+name, () => {
    const code=compileIsland(source,form(field('v',name)));
    assert.match(code,/Element.prototype.getAttribute.call\(form, 'id'\)/);
    assert.match(code,/Node.prototype.contains.call\(root, form\)/);
    assert.doesNotMatch(code,/\bform\.id\b|\broot\.contains\(/);
  });
}
test('allow duplicate innocent form names and control id based alias', () => {
  assert.doesNotThrow(()=>compileIsland(source,form(field('a','id')+field('b','id')+field('contains'))));
});
test('allow unbound nested form with names not used on that form', () => {
  assert.doesNotThrow(()=>compileIsland(source,nested(field('v','querySelector')+field('b','getAttribute'))));
});
test('allow bound nested form with an innocent id alias', () => {
  assert.doesNotThrow(()=>compileIsland(source,nested(field('v','id'),' data-hidden="n"')));
});
for (const name of ['querySelector','querySelectorAll','addEventListener','removeEventListener']) {
  test('reject root operation alias: '+name,()=> {
    assert.throws(()=>compileIsland(source,form(field('v',name))),/shadows a DOM operation required by Lume/);
    assert.throws(()=>compileIsland(source,form(field(name))),/shadows a DOM operation required by Lume/);
  });
}
for (const [name,markup] of [
  ['fieldset',form('<fieldset name="querySelector">'+field('v')+'</fieldset>')],
  ['output',form('<output name="addEventListener"></output>'+field('v'))],
  ['image',form('<img id="removeEventListener" alt="">'+field('v'))],
  ['unbound control',form('<input id="unbound" name="querySelectorAll">'+field('v'))],
  ['bound nested getAttribute',nested(field('v','getAttribute'),' data-hidden="n"')],
  ['bound nested hasAttribute',nested(field('v','hasAttribute'),' data-hidden="n"')],
  ['aria setAttribute',nested(field('v','setAttribute'),' data-aria-hidden="n"')],
  ['string removeAttribute',nested(field('v','removeAttribute'),' data-title="n"')],
  ['classList',nested(field('v','classList'),' data-class-active="n"')]
]) test('reject named operation collision: '+name,()=>assert.throws(()=>compileIsland(source,markup),/shadows a DOM operation required by Lume/));
