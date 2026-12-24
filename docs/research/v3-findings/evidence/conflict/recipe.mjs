// Can ~10 lines on top of Turbo 8 or htmx 4 report an edit conflict?
// Usage: node recipe.mjs <turbo umd> <htmx 4 js>
import { createRequire } from 'node:module'; import { execSync } from 'node:child_process';
const { chromium } = createRequire('/x.js')(execSync('npm root -g').toString().trim() + '/playwright');
const core = `window.seen=[];window.check=(o,n)=>{if(!o.matches?.('input,textarea'))return true;const base=o.defaultValue,mine=o.value,theirs=n.defaultValue;
 if(mine===base||theirs===mine)return true; if(theirs!==base)seen.push([o.name,base,mine,theirs]);return false};`;
const turbo = `addEventListener('turbo:before-morph-element',e=>{const{currentElement:o,newElement:n}=e.detail;if(n&&!check(o,n))e.preventDefault()})`;
const htmx = `htmx.registerExtension('conflict',{htmx_before_morph_node:(o,d)=>check(d.oldNode,d.newNode)})`;
const form = (q, n) => `<form id="f"><input id="q" name="qty" value="${q}"><input id="n" name="note" value="${n}"><input id="p" name="price" value="${q}0"></form>`;
const b = await chromium.launch(); console.log('chromium', b.version());
const cases = [
  ['turbo 8', process.argv[2], turbo, h => { document.body.insertAdjacentHTML('beforeend', `<turbo-stream action="replace" method="morph" target="f"><template>${h}</template></turbo-stream>`); }],
  ['htmx 4', process.argv[3], htmx, h => htmx.swap({ target: document.querySelector('#f'), text: h, swap: 'outerMorph' })],
];
for (const [name, lib, listen, swap] of cases) for (const focus of [true, false]) for (const on of [false, true]) {
  const p = await b.newPage(); const errs = []; p.on('pageerror', e => errs.push(e.message.slice(0, 90)));
  await p.setContent(`<main>${form('1', 'old')}<button id="x">x</button></main>`); await p.addScriptTag({ content: core }); await p.addScriptTag({ path: lib }); if (on) await p.addScriptTag({ content: listen });
  await p.fill('#q', '3'); if (!focus) await p.focus('#x');
  await p.evaluate(swap, form('5', 'new')); await p.waitForTimeout(150);
  console.log(JSON.stringify({ name, focused: focus, listener: on, values: await p.$$eval('input', i => i.map(e => e.value)), conflicts: await p.evaluate(() => seen), err: errs[0] })); await p.close();
}
// htmx #4184 / Turbo form echo: 3 was submitted, 34 typed while waiting, the answer echoes 3.
for (const [name, lib, listen, swap] of cases) for (const on of [false, true]) {
  const p = await b.newPage(); await p.setContent(`<main>${form('1', 'old')}<button id="x">x</button></main>`); await p.addScriptTag({ content: core }); await p.addScriptTag({ path: lib }); if (on) await p.addScriptTag({ content: listen });
  await p.fill('#q', '34'); await p.focus('#x'); await p.evaluate(swap, form('3', 'new')); await p.waitForTimeout(150);
  console.log(JSON.stringify({ name, case: 'typed during request', listener: on, values: await p.$$eval('input', i => i.map(e => e.value)), conflicts: await p.evaluate(() => seen) })); await p.close();
}
await b.close();
