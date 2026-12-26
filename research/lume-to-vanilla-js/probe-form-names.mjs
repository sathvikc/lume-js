import { chromium } from '@playwright/test';
import { bundle } from './assets.mjs';
import { compileIsland } from './compiler/compile.mjs';

const source = `import { state, bindDom } from 'lume-js';
export function mount(root) {
  const ui=state({ n:'ready' });
  const off=bindDom(root,ui,{immediate:true});
  return ()=>{ off(); };
}`;
const fields = names => names.map((name,i) => `<input id="v${i}" name="${name}" data-bind="n">`).join('');
const cases = [
  ['root name=id', `<form id="island">${fields(['id'])}<p id="out" data-bind="n"></p></form>`, 'id'],
  ['root name=contains', `<form id="island">${fields(['contains'])}<p id="out" data-bind="n"></p></form>`, 'contains'],
  ['root name=tagName', `<form id="island">${fields(['tagName'])}<p id="out" data-bind="n"></p></form>`, 'tagName'],
  ['root name=hasAttribute', `<form id="island">${fields(['hasAttribute'])}<p id="out" data-bind="n"></p></form>`, 'hasAttribute'],
  ['root name=getAttribute', `<form id="island">${fields(['getAttribute'])}<p id="out" data-bind="n"></p></form>`, 'getAttribute'],
  ['root duplicate name=id', `<form id="island">${fields(['id','id'])}<p id="out" data-bind="n"></p></form>`, 'id'],
  ['root control id=contains', '<form id="island"><input id="contains" data-bind="n"><p id="out" data-bind="n"></p></form>', 'contains'],
  ['nested form name=id', `<section id="island"><form id="filters">${fields(['id'])}</form><p id="out" data-bind="n"></p></section>`, 'id'],
  ['nested form name=attributes', `<section id="island"><form id="filters">${fields(['attributes'])}</form><p id="out" data-bind="n"></p></section>`, 'attributes'],
  ['root name=querySelector', `<form id="island">${fields(['querySelector'])}<p id="out" data-bind="n"></p></form>`, 'querySelector'],
  ['root name=addEventListener', `<form id="island">${fields(['addEventListener'])}<p id="out" data-bind="n"></p></form>`, 'addEventListener'],
  ['nested bound form name=hidden', `<section id="island"><form id="filters" data-hidden="n">${fields(['hidden'])}</form><p id="out" data-bind="n"></p></section>`, 'hidden']
];

const browser = await chromium.launch({ executablePath: process.env.CHROMIUM, args: ['--no-sandbox'] });
try {
  const results = [];
  for (const [name,html,property] of cases) {
    const row = { name };
    for (const variant of ['source-bundle','compiled']) {
      let code;
      try { code = variant === 'compiled' ? compileIsland(source,html) : source; }
      catch(error) { row[variant] = { compileError:error.message }; continue; }
      code = await bundle('form', code, variant, true);
      const page = await browser.newPage();
      const errors=[];
      let observedError;
      const failed = new Promise(resolve=>{ observedError = resolve; });
      page.on('pageerror',e=>{ errors.push(e.message); observedError(); });
      page.on('console',m=>{if(m.type()==='error') { errors.push(m.text()); observedError(); }});
      await page.setContent(html);
      const named = await page.evaluate(prop => {
        const form = document.querySelector('form');
        const value = form[prop];
        return { type:typeof value, class: Object.prototype.toString.call(value), own: Object.prototype.hasOwnProperty.call(form,prop),
          actualId:Element.prototype.getAttribute.call(form,'id') };
      },property);
      await page.addScriptTag({type:'module',content:code});
      await Promise.race([failed, page.waitForFunction(()=>document.getElementById('out').textContent==='ready')]);
      const outcome = await page.evaluate(() => {
        const input = document.querySelector('input');
        const before = document.getElementById('out').textContent;
        input.value = 'next';
        input.dispatchEvent(new InputEvent('input',{bubbles:true}));
        return Promise.resolve().then(()=>({ before, after:document.getElementById('out').textContent }));
      });
      row[variant]={named,...outcome,errors};
      await page.close();
    }
    results.push(row);
  }
  console.log(JSON.stringify({browser:browser.version(),results},null,2));
} finally { await browser.close(); }
