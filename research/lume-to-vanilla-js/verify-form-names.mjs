import assert from 'node:assert/strict';
import { chromium } from '@playwright/test';
import { bundle } from './assets.mjs';
import { compileIsland } from './compiler/compile.mjs';

const source = `import { state, bindDom } from 'lume-js';
import { classToggle, stringAttr } from 'lume-js/handlers';
export function mount(root) {
  const ui=state({ n:'ready' });
  const off=bindDom(root,ui,{immediate:true,handlers:[classToggle('active'),stringAttr('title')]});
  return ()=>{ off(); };
}`;
const field = (id,name) => `<input id="${id}"${name ? ` name="${name}"` : ''} data-bind="n">`;
const out = '<p id="out" data-bind="n"></p>';
const rootForm = inner => `<form id="island">${inner}${out}</form>`;
const nestedForm = (inner,attrs = '') => `<section id="island"><form id="filters"${attrs}>${inner}</form>${out}</section>`;
const cases = [
  ...['id','contains','tagName','hasAttribute','getAttribute','attributes','namespaceURI','localName','constructor','elements'].map(name =>
    ['root name=' + name, rootForm(field('v',name)), name]),
  ['root id=contains', rootForm(field('contains')), 'contains'],
  ['root id=id', rootForm(field('id')), 'id'],
  ['root duplicate name=id', rootForm(field('a','id') + field('b','id')), 'id'],
  ['root duplicate name=contains', rootForm(field('a','contains') + field('b','contains')), 'contains'],
  ['root several different names', rootForm(field('a','id') + field('b','contains') + field('c','hasAttribute')), 'id'],
  ...['id','contains','attributes','querySelector','addEventListener','getAttribute'].map(name =>
    ['nested unbound form name=' + name,nestedForm(field('v',name)),name]),
  ['nested bound form name=id',nestedForm(field('v','id'),' data-hidden="n"'),'id'],
  ['nested bound form name=tagName',nestedForm(field('v','tagName'),' data-class-active="n"'),'tagName'],
  ['nested bound form name=hidden',nestedForm(field('v','hidden'),' data-hidden="n"'),'hidden'],
  ...['querySelector','querySelectorAll','addEventListener','removeEventListener'].map(name =>
    ['root required operation name=' + name,rootForm(field('v',name)),name,true]),
  ['root control id=querySelector',rootForm(field('querySelector')),'querySelector',true],
  ['root fieldset name=querySelectorAll',rootForm('<fieldset name="querySelectorAll">'+field('v')+'</fieldset>'),'querySelectorAll',true],
  ['root output name=addEventListener',rootForm('<output name="addEventListener"></output>'+field('v')),'addEventListener',true],
  ['root image id=removeEventListener',rootForm('<img id="removeEventListener" alt="">'+field('v')),'removeEventListener',true],
  ['nested bound form name=hasAttribute',nestedForm(field('v','hasAttribute'),' data-hidden="n"'),'hasAttribute',true],
  ['nested bound form name=getAttribute',nestedForm(field('v','getAttribute'),' data-hidden="n"'),'getAttribute',true],
  ['nested bound form name=setAttribute',nestedForm(field('v','setAttribute'),' data-aria-hidden="n"'),'setAttribute',true],
  ['nested bound form name=classList',nestedForm(field('v','classList'),' data-class-active="n"'),'classList',true]
];

async function browserTrace(page, code, html, name) {
  await page.setContent(html);
  const url = 'data:text/javascript;base64,' + Buffer.from(code).toString('base64');
  const logs = [];
  page.on('console', msg => { if (msg.type() === 'error') logs.push(msg.text()); });
  const result = await page.evaluate(async ({url,name}) => {
    const form = document.querySelector('form');
    const attr = (el,key) => Element.prototype.getAttribute.call(el,key);
    const value = form[name];
    const named = { type:typeof value, typeName:Object.prototype.toString.call(value),
      own:Object.prototype.hasOwnProperty.call(form,name), formId:attr(form,'id') };
    const snapshot = () => ({
      readout: document.getElementById('out').textContent,
      values: [...document.querySelectorAll('input')].map(el=>el.value),
      fields: [...new FormData(form).entries()], hidden: attr(form,'hidden'), activeClass: attr(form,'class'), aria:attr(form,'aria-hidden'), title:attr(form,'title')
    });
    const edit = text => {
      const input = document.querySelector('input');
      input.value = text;
      input.dispatchEvent(new InputEvent('input',{bubbles:true}));
    };
    let module;
    try { module = await import(url); }
    catch(error) { return { named, mountError:error.message, before:snapshot() }; }
    const initial = snapshot();
    edit('next'); await Promise.resolve(); const after = snapshot();
    try { module.dispose(); }
    catch(error) { return { named, initial, after, disposeError:error.message }; }
    edit('retired'); await Promise.resolve(); const disposed = snapshot();
    return { named, initial, after, disposed };
  },{url,name});
  return { ...result, logs };
}

async function runtimeDrift(page, mode) {
  const nested = mode === 'nested';
  const html = nested ? nestedForm(field('v'),' data-hidden="n"') : rootForm(field('v'));
  const code = await bundle('form',compileIsland(source,html),'compiled',true);
  await page.setContent(html);
  return page.evaluate(async ({url,nested,mode}) => {
    const module = await import(url);
    module.dispose();
    const root = document.getElementById('island');
    const clone = root.cloneNode(true);
    const input = Element.prototype.querySelector.call(clone,'input');
    if (mode === 'external') {
      root.replaceWith(clone);
      const extra = document.createElement('input');
      extra.name = 'querySelector';
      extra.setAttribute('form','island');
      document.body.append(extra);
    } else {
      input.name = nested ? 'hasAttribute' : 'querySelector';
      if (mode === 'past') {
        // The standard form named getter can retain an observed old name.
        if (!(clone.querySelector instanceof HTMLInputElement)) throw Error('Expected named property');
        input.name = 'ordinary';
        if (!Object.prototype.hasOwnProperty.call(clone,'querySelector')) throw Error('Expected past name in this Chrome');
      }
    }
    const readout = Element.prototype.querySelector.call(clone,'#out');
    const before = [input.value,readout.textContent,Element.prototype.getAttribute.call(clone,'id')];
    let message;
    try { module.mount(clone); } catch(error) { message = error.message; }
    const after = [input.value,readout.textContent,Element.prototype.getAttribute.call(clone,'id')];
    return { message, unchanged:JSON.stringify(before) === JSON.stringify(after) };
  },{url:'data:text/javascript;base64,'+Buffer.from(code).toString('base64'),nested,mode});
}

const browser = await chromium.launch({ executablePath: process.env.CHROMIUM, args: ['--no-sandbox'] });
try {
  const results = [];
  for (const [label,html,property,reject] of cases) {
    const sourcePage = await browser.newPage();
    const original = await browserTrace(sourcePage, await bundle('form',source,'source-bundle',true),html,property);
    await sourcePage.close();
    assert.equal(original.named.own,true,label);
    if (reject) {
      assert.throws(() => compileIsland(source,html),/shadows a DOM operation required by Lume/,label);
      assert.ok(original.mountError || original.disposeError || original.logs.length, 'Source must actually encounter the incompatible operation: '+label);
      results.push({ label, accepted:false, original });
    } else {
      const compiledPage = await browser.newPage();
      const compiled = await browserTrace(compiledPage, await bundle('form',compileIsland(source,html),'compiled',true),html,property);
      await compiledPage.close();
      assert.deepEqual(compiled,original,label);
      assert.equal(compiled.initial.readout,'ready');
      assert.equal(compiled.after.readout,'next');
      assert.ok(compiled.after.values.every(value=>value==='next'));
      if (label === 'root duplicate name=id') assert.deepEqual(compiled.after.fields,[['id','next'],['id','next']]);
      assert.equal(compiled.disposed.readout,'next');
      assert.deepEqual(compiled.logs,[]);
      results.push({ label, accepted:true, trace:compiled });
    }
  }
  const drift = [];
  for (const mode of ['root','nested','external','past']) {
    const page=await browser.newPage();
    const result=await runtimeDrift(page,mode);
    assert.match(result.message,/Static island form operation shadowed/);
    assert.equal(result.unchanged,true);
    drift.push({mode,...result});
    await page.close();
  }
  console.log(JSON.stringify({browser:browser.version(),results,drift},null,2));
} finally { await browser.close(); }
