import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { createServer } from 'node:http';
import { once } from 'node:events';
import { chromium } from '@playwright/test';
import { buildAssets, here, hash } from './assets.mjs';

const variants = ['package-bundle', 'source-bundle', 'compiled'];
const { assets, evidence } = await buildAssets(['derived'], variants);
const html = readFileSync(resolve(here, 'fixtures/derived/island.html'), 'utf8');
const server = createServer((req, res) => {
  const asset = assets.get(req.url);
  if (!asset) return res.writeHead(404).end();
  res.writeHead(200, { 'content-type': asset.type, 'cache-control': 'no-store',
    'content-security-policy': "default-src 'none'; script-src 'self'; base-uri 'none'; object-src 'none'" });
  res.end(asset.content);
});
server.listen(0, '127.0.0.1');
await once(server, 'listening');
const origin = 'http://127.0.0.1:' + server.address().port;
const browser = await chromium.launch({ executablePath: process.env.CHROMIUM, args: ['--no-sandbox'] });

/** Browser witness: readouts and normalized actual mutation records. */
async function exercise({ html, moduleUrl, initializeOnly }) {
  const module = await import(moduleUrl || new URL('./app.js', location.href).href);
  let root = document.getElementById('island');
  let dispose = module.dispose;
  let records = [], events = [];
  const observer = new MutationObserver(items => records.push(...items));
  const textIds = ['qtyText','subtotal','fee','payable','hasQty','ratio','mirror','last','after','inverse'];
  const inputIds = ['qty','unit','discount','divisor'];
  const trace = [];
  const element = id => root.querySelector('#' + id);
  const observeEvent = event => events.push({ type:event.type, id:event.target.id,
    payable:element('payable').textContent, qty:element('qtyText').textContent });
  function attach() {
    observer.disconnect();
    records = []; events = [];
    observer.observe(root,{subtree:true,attributes:true,attributeOldValue:true,characterData:true,characterDataOldValue:true,childList:true});
    root.addEventListener('input',observeEvent);
    root.addEventListener('click',observeEvent);
  }
  function snapshot(name) {
    const text = Object.fromEntries(textIds.map(id=>[id,{value:element(id).textContent,children:element(id).childElementCount}]));
    const inputs = Object.fromEntries(inputIds.map(id=>[id,{value:element(id).value,number:String(element(id).valueAsNumber),badInput:element(id).validity.badInput}]));
    const all = records.concat(observer.takeRecords());
    records = [];
    const mutations = all.map(m=>({type:m.type,id:m.target.nodeType===3?m.target.parentElement?.id??null:m.target.id,
      attr:m.attributeName,old:m.oldValue,added:m.addedNodes.length,removed:m.removedNodes.length}));
    trace.push({name,text,inputs,hidden:element('positive').hidden,active:document.activeElement.id,fields:[...new FormData(root).entries()],mutations,events});
    events=[];
  }
  function click(id) { element(id).click(); }
  function input(id,value) {
    const el=element(id);
    el.value=value;
    el.dispatchEvent(new InputEvent('input',{bubbles:true,inputType:'insertText',data:value}));
  }
  function freshRoot() {
    const old=root;
    const fresh=new DOMParser().parseFromString(html,'text/html').body.firstElementChild;
    root=document.importNode(fresh,true);
    old.replaceWith(root);
    attach();
    dispose=module.mount(root);
    return old;
  }

  if (initializeOnly) {
    // Importing the module waits for its initial microtasks. Mount a fresh
    // root synchronously with an observer already attached to expose the
    // immediate subscriber values and the first queued notification wave.
    dispose();
    freshRoot();
    snapshot('mount before first microtask');
    await Promise.resolve(); snapshot('initial computed wave');
    dispose();
    freshRoot();
    snapshot('second mount before batch');
    click('batch');
    snapshot('batch before initial microtask');
    await Promise.resolve(); snapshot('turn after initial batch');
    dispose();
    freshRoot();
    click('step');
    snapshot('click before initial microtask');
    await Promise.resolve(); snapshot('turn after initial click');
    dispose(); observer.disconnect();
    return trace;
  }

  attach(); snapshot('initial');
  click('step'); snapshot('step synchronous old cache');
  await Promise.resolve(); snapshot('step updated');
  click('reverse'); snapshot('reverse order synchronous');
  await Promise.resolve(); snapshot('reverse order effect waves');

  input('qty','5'); snapshot('native input before flush');
  click('capture'); snapshot('capture stale cached value');
  click('batch'); snapshot('batch sees pending input and flushes derived waves');
  click('step'); snapshot('write before old microtask');
  await Promise.resolve(); snapshot('old queued microtask drains new state');

  click('restore'); await Promise.resolve(); snapshot('back to same key before flush');
  click('same'); await Promise.resolve(); snapshot('Object.is same key');
  // Next native user interaction is run via Playwright after this sequence.
  click('zero'); snapshot('zero batch and NaN');
  click('zero'); await Promise.resolve(); snapshot('same NaN cache');
  click('negative'); await Promise.resolve(); snapshot('negative zero cache');
  click('captureRatio'); await Promise.resolve(); snapshot('inverse negative zero');
  click('positiveZero'); await Promise.resolve(); snapshot('positive zero cache');
  click('captureRatio'); await Promise.resolve(); snapshot('inverse positive zero');
  click('memo'); await Promise.resolve(); snapshot('literal memo');
  click('clearMemo'); await Promise.resolve(); snapshot('undefined memo');

  click('step'); dispose(); dispose();
  await Promise.resolve(); snapshot('dispose pending derived work');
  click('step'); input('qty','99'); await Promise.resolve(); snapshot('disposed listeners inert');
  dispose=module.mount(root);
  snapshot('same root mount synchronous');
  await Promise.resolve(); snapshot('same root initial wave');

  for(let i=0;i<3;i++) {
    const old=root;
    const oldText=textIds.map(id=>old.querySelector('#'+id).textContent);
    dispose();
    freshRoot();
    snapshot('navigation '+i+' mount');
    old.querySelector('#qty').value='99';
    old.querySelector('#qty').dispatchEvent(new InputEvent('input',{bubbles:true}));
    for(const button of old.querySelectorAll('button')) button.click();
    await Promise.resolve();
    if(!oldText.every((text,j)=>old.querySelector('#'+textIds[j]).textContent===text)) throw Error('Detached derived island changed');
    click('step'); await Promise.resolve(); snapshot('navigation '+i+' step');
  }

  // Keep the final root active for an actual native keyboard/fill witness;
  // expose only the test observer/snapshot, never internal generated state.
  window.derivedProbe={ snapshot, trace, stop:dispose, disconnect:()=>observer.disconnect() };
  return trace;
}

function assertTrace(trace) {
  const row=name=>trace.find(t=>t.name===name);
  const value=(name,id)=>row(name).text[id].value;
  assert.equal(value('initial','subtotal'),'6');
  assert.equal(value('initial','fee'),'2');
  assert.equal(value('initial','payable'),'7');
  assert.equal(value('initial','ratio'),'Infinity');
  assert.equal(value('initial','mirror'),'');
  assert.equal(value('step synchronous old cache','qtyText'),'2');
  assert.equal(value('step updated','subtotal'),'9');
  assert.equal(value('step updated','payable'),'8');
  assert.equal(value('step updated','last'),'7');
  assert.equal(value('reverse order effect waves','subtotal'),'12');
  assert.equal(value('reverse order effect waves','payable'),'8');
  // A stale intermediate derived result can be observable via DOM mutation
  // records even if the final value is unchanged. Preserve that order.
  assert.ok(row('reverse order effect waves').mutations.filter(m=>m.id==='payable').length>=2);
  assert.equal(value('native input before flush','qtyText'),'4');
  assert.equal(value('capture stale cached value','last'),'8');
  assert.equal(value('batch sees pending input and flushes derived waves','qtyText'),'7');
  assert.equal(value('batch sees pending input and flushes derived waves','payable'),'24');
  assert.equal(value('batch sees pending input and flushes derived waves','last'),'8');
  assert.equal(value('batch sees pending input and flushes derived waves','after'),'');
  assert.equal(value('write before old microtask','qtyText'),'7');
  assert.equal(value('old queued microtask drains new state','qtyText'),'8');
  assert.equal(value('old queued microtask drains new state','payable'),'27');
  assert.equal(value('old queued microtask drains new state','last'),'24');
  assert.equal(value('old queued microtask drains new state','after'),'24');
  assert.ok(!row('back to same key before flush').mutations.some(m=>['subtotal','fee','payable','ratio','hasQty'].includes(m.id)));
  assert.equal(row('Object.is same key').mutations.length,0);
  assert.equal(value('zero batch and NaN','ratio'),'NaN');
  assert.equal(value('zero batch and NaN','payable'),'-5');
  assert.equal(row('zero batch and NaN').hidden,true);
  assert.equal(row('same NaN cache').mutations.length,0);
  assert.equal(value('negative zero cache','ratio'),'0');
  assert.equal(value('inverse negative zero','inverse'),'-Infinity');
  assert.equal(value('positive zero cache','ratio'),'0');
  assert.ok(row('positive zero cache').mutations.some(m=>m.id==='ratio'));
  assert.equal(value('inverse positive zero','inverse'),'Infinity');
  assert.equal(value('literal memo','mirror'),'<memo> & data');
  assert.equal(row('literal memo').text.mirror.children,0);
  assert.equal(value('undefined memo','mirror'),'');
  assert.equal(value('dispose pending derived work','payable'),'-5');
  assert.equal(value('disposed listeners inert','payable'),'-5');
  assert.equal(value('same root mount synchronous','payable'),'7');
  for(let i=0;i<3;i++) assert.equal(value('navigation '+i+' step','payable'),'8');
}

try {
  let expected, initialExpected;
  for(const variant of variants) {
    const page=await browser.newPage();
    const errors=[];
    page.on('pageerror',error=>errors.push(error.message));
    page.on('console',msg=>{if(msg.type()==='error') errors.push(msg.text());});
    const response=await page.goto(`${origin}/derived/${variant}/index.html`);
    assert.equal(response.status(),200);
    const trace=await page.evaluate(exercise,{html});
    assertTrace(trace);
    await page.getByRole('spinbutton',{name:'Quantity'}).fill('4');
    await page.getByRole('button',{name:'Capture cache'}).focus();
    await page.keyboard.press('Enter');
    const native = await page.evaluate(()=>{
      const probe=window.derivedProbe;
      probe.snapshot('native number edit and keyboard cache capture');
      const result=probe.trace.at(-1);
      probe.stop(); probe.disconnect();
      return result;
    });
    assert.equal(native.text.qtyText.value,'4');
    assert.equal(native.text.payable.value,'10');
    assert.equal(native.text.last.value,'10');
    assert.equal(native.active,'capture');
    trace.push(native);
    assert.deepEqual(errors,[]);
    if(!expected) expected=trace; else assert.deepEqual(trace,expected,variant);
    await page.close();

    const initialPage=await browser.newPage();
    const initialErrors=[];
    initialPage.on('pageerror',error=>initialErrors.push(error.message));
    await initialPage.setContent(html);
    const code=assets.get(`/derived/${variant}/app.js`).content;
    const initial=await initialPage.evaluate(exercise,{html,initializeOnly:true,moduleUrl:'data:text/javascript;base64,'+Buffer.from(code).toString('base64')});
    assert.equal(initial[0].text.payable.value,'7');
    assert.equal(initial[1].text.payable.value,'7');
    assert.ok(initial[0].mutations.length > 0);
    assert.equal(initial[1].mutations.length,0);
    assert.equal(initial[3].text.payable.value,'15');
    assert.equal(initial[4].text.after.value,'15');
    assert.equal(initial[5].text.payable.value,'7');
    assert.equal(initial[6].text.payable.value,'8');
    assert.deepEqual(initialErrors,[]);
    if(!initialExpected) initialExpected=initial; else assert.deepEqual(initial,initialExpected,variant+' initialization');
    await initialPage.close();
  }
  evidence.derived.trace=expected;
  evidence.derived.initial=initialExpected;
  evidence.derived.traceSha256=hash(JSON.stringify({trace:expected,initial:initialExpected}));
  console.log(JSON.stringify({node:process.version,browser:browser.version(),fixtures:evidence},null,2));
} finally {
  await browser.close();
  await new Promise(resolve=>{server.close(resolve);server.closeAllConnections();});
}
