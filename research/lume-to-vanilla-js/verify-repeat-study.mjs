import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { once } from 'node:events';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { chromium } from '@playwright/test';
import { buildAssets, bundle, here, hash } from './assets.mjs';
import { compileRepeatStudy } from './compiler/repeat-study.mjs';

const variants = ['package-bundle', 'source-bundle', 'compiled'];
const {assets,evidence} = await buildAssets(['repeat'],variants);
const html = readFileSync(resolve(here,'fixtures/repeat/island.html'),'utf8');
const source = readFileSync(resolve(here,'fixtures/repeat/app.js'),'utf8');
const defaultFocus = source.replace('preserveFocus: null, ', '');
assert.notEqual(defaultFocus,source);
assert.throws(()=>compileRepeatStudy(defaultFocus,html),/app.js:/);
assets.set('/repeat/default-focus/index.html',assets.get('/repeat/source-bundle/index.html'));
assets.set('/repeat/default-focus/app.js',{content:await bundle('repeat',defaultFocus,'source-bundle',true),type:'text/javascript; charset=utf-8'});
const server = createServer((req,res)=>{
  const asset=assets.get(req.url);
  if(!asset)return res.writeHead(404).end();
  res.writeHead(200,{'content-type':asset.type,'cache-control':'no-store','content-security-policy':"default-src 'none'; script-src 'self'; base-uri 'none'; object-src 'none'"});
  res.end(asset.content);
});
server.listen(0,'127.0.0.1');
await once(server,'listening');
const origin='http://127.0.0.1:'+server.address().port;
const browser = await chromium.launch({executablePath:process.env.CHROMIUM,args:['--no-sandbox']});
async function exercise(html) {
  const app=await import('./app.js');
  let root=document.getElementById('island'), dispose=app.dispose, trace=[];
  const ids=new Map(); let next=0;
  const identity=n=>{
    if(!ids.has(n))ids.set(n,++next);
    return ids.get(n);
  };
  let records=[], events=[];
  const observer=new MutationObserver(x=>records.push(...x));
  const el=id=>root.querySelector('#'+id);
  const rows=()=>[...el('people').querySelectorAll(':scope > li')];
  const watch=()=>{
    observer.disconnect();records=[];events=[];
    observer.observe(root,{subtree:true,attributes:true,attributeOldValue:true,characterData:true,characterDataOldValue:true,childList:true});
    root.addEventListener('click',event=>events.push(['click',event.target.id,rows().map(r=>r.querySelector('.name')?.textContent??'placeholder')]));
    root.addEventListener('input',event=>events.push(['input',event.target.value]));
  };
  // Identify row nodes by first observed encounter, not by their text.
  function nodeInfo(n) {
    if(n.nodeType===3)return ['text',n.data];
    if(n.nodeType!==1)return [n.nodeType];
    if(n.tagName==='LI')return ['row',identity(n),n.querySelector('.name')?.textContent??'placeholder'];
    return [n.tagName,n.id||n.className||''];
  }
  function snapshot(name) {
    const all=records.concat(observer.takeRecords());records=[];
    const nodes=rows().map(r=>({id:identity(r),name:r.querySelector('.name')?.textContent??null,
      index:r.querySelector('.index')?.textContent??null, text:r.querySelector('input')?.value??null,
      selection:r.querySelector('input')?[r.querySelector('input').selectionStart,r.querySelector('input').selectionEnd,r.querySelector('input').selectionDirection]:null,
      elements:r.querySelector('.name')?.childElementCount??null, textIdentity:r.querySelector('.name')?.firstChild?identity(r.querySelector('.name').firstChild):null}));
    const mutations=all.map(m=>({type:m.type,target:m.target.nodeType===3?nodeInfo(m.target.parentElement):nodeInfo(m.target),
      old:m.oldValue,attr:m.attributeName,added:[...m.addedNodes].map(nodeInfo),removed:[...m.removedNodes].map(nodeInfo)}));
    trace.push({name,nodes,scope:el('people').hasAttribute('data-bind-scope'),template:el('people').querySelectorAll('template').length,
      active:document.activeElement.closest('li')?identity(document.activeElement.closest('li')):document.activeElement.id,
      mutations,events});events=[];
  }
  function click(id){el(id).click();}
  const tick=()=>Promise.resolve();
  // Existing static template and placeholder, with all mount mutations visible.
  dispose();
  const fresh=new DOMParser().parseFromString(html,'text/html').body.firstElementChild;
  root.replaceWith(fresh);root=fresh;watch();
  dispose=app.mount(root);snapshot('fresh synchronous mount');
  await tick();snapshot('initial turn');
  let input=rows()[1].querySelector('input');
  input.focus();input.value='Local Beta edit';input.setSelectionRange(2,5);
  input.dispatchEvent(new InputEvent('input',{bubbles:true,data:'Local Beta edit'}));
  snapshot('one-way native edit');
  click('append');snapshot('append before flush');await tick();snapshot('append keeps unchanged row and edit');
  click('duplicate');await tick();snapshot('duplicate key first wins');
  click('reverse');await tick();snapshot('reverse with duplicate and moved input');
  click('remove');await tick();snapshot('remove Beta');
  click('update');await tick();snapshot('replace same key updates its row');
  click('reset');await tick();snapshot('reset inserts new Beta, reuses Alpha and Gamma');
  input=rows()[0].querySelector('input');
  input.value='Another local edit';input.dispatchEvent(new InputEvent('input',{bubbles:true}));
  click('swap');snapshot('same-turn double reverse batch');
  await tick();snapshot('no second batch delivery');
  click('reverse');click('reverse');snapshot('coalesced double reverse before microtask');
  await tick();snapshot('coalesced same order preserves note');
  click('reverse');click('swap');snapshot('pending reverse joins batch');
  await tick();snapshot('queued microtask after batch');
  const oldButton=el('reverse'),oldInput=rows()[0].querySelector('input');
  click('empty');dispose();snapshot('dispose before queued removal');await tick();snapshot('disposed queued turn');
  oldButton.click();oldInput.dispatchEvent(new InputEvent('input',{bubbles:true}));await tick();snapshot('disposed listeners inert');
  // Do not replace source template; mounted clean root is a supported second state.
  dispose=app.mount(root);snapshot('remount same root');
  click('empty');await tick();snapshot('empty keeps template and scope');
  click('reset');await tick();snapshot('reinsert after empty');
  dispose();snapshot('teardown again');
  return trace;
}
try {
  let baseline, baselineLogs;
  for(const variant of variants) {
    const page=await browser.newPage(), logs=[],errors=[];
    page.on('console',m=>{if(m.type()==='warning')logs.push(m.text());});
    page.on('pageerror',e=>errors.push(e.message));
    await page.goto(origin+'/repeat/'+variant+'/index.html');
    const trace=await page.evaluate(exercise,html);
    assert.deepEqual(errors,[]);
    if(!baseline){baseline=trace;baselineLogs=logs;}else{
      // On a mismatch print only that checkpoint for a reproducible diagnosis.
      for(let i=0;i<trace.length;i++)assert.deepEqual(trace[i],baseline[i],variant+' '+trace[i].name);
      assert.deepEqual(logs,baselineLogs,variant+' warning order');
    }
    await page.close();
  }
  assert.equal(baseline.find(s=>s.name==='append keeps unchanged row and edit').nodes[1].text,'Local Beta edit');
  assert.deepEqual(baseline.find(s=>s.name==='append keeps unchanged row and edit').nodes[1].selection.slice(0,2),[2,5]);
  assert.equal(baseline.find(s=>s.name==='duplicate key first wins').nodes.length,5);
  assert.equal(baseline.find(s=>s.name==='duplicate key first wins').nodes[4].name,'Epsilon');
  assert.equal(baseline.find(s=>s.name==='reverse with duplicate and moved input').nodes[0].name,'Other Epsilon');
  assert.equal(baseline.find(s=>s.name==='duplicate key first wins').nodes[4].id,baseline.find(s=>s.name==='reverse with duplicate and moved input').nodes[0].id);
  assert.equal(baseline.find(s=>s.name==='reset inserts new Beta, reuses Alpha and Gamma').nodes[1].name,'Alpha');
  assert.equal(baseline.find(s=>s.name==='coalesced same order preserves note').nodes[0].text,'Another local edit');
  assert.deepEqual(baseline.find(s=>s.name==='teardown again').nodes,[]);
  assert.ok(baselineLogs.some(s=>s.includes('duplicate key "e"')));
  const page=await browser.newPage();
  await page.goto(origin+'/repeat/compiled/index.html');
  const drift=await page.evaluate(async html=>{
    const {mount,dispose}=await import('./app.js');dispose();
    const controls=[
      ['template path', r=>r.querySelector('template').content.querySelector('.name').setAttribute('data-bind','unknown')],
      ['target type', r=>r.querySelector('#reverse').setAttribute('type','submit')],
      ['unexpected scope', r=>r.querySelector('#people').setAttribute('data-bind-scope','other')],
      ['duplicate target', r=>r.append(r.querySelector('#append').cloneNode(true))]
    ];
    return controls.map(([name,change])=>{
      const root=new DOMParser().parseFromString(html,'text/html').body.firstElementChild;
      change(root);const before=root.outerHTML;
      let error=null;try{mount(root);}catch(e){error=e.message;}
      return {name,error,unchanged:root.outerHTML===before};
    });
  },html);
  await page.close();
  assert.ok(drift.every(r=>r.error==='Repeat study static markup mismatch'&&r.unchanged));
  const focus=[];
  for(const variant of ['source-bundle','default-focus']) {
    const page=await browser.newPage();
    await page.goto(origin+'/repeat/'+variant+'/index.html');
    focus.push({variant,...await page.evaluate(async()=>{
      const input=document.querySelectorAll('#people li input')[1];
      input.focus();input.setSelectionRange(1,3);
      document.querySelector('#reverse').click();
      await Promise.resolve();
      return {focused:document.activeElement===input,connected:input.isConnected,selection:[input.selectionStart,input.selectionEnd]};
    })});
    await page.close();
  }
  assert.deepEqual(focus.map(x=>x.focused),[false,true]);
  assert.ok(focus.every(x=>x.connected));
  evidence.repeat.trace=baseline;evidence.repeat.logs=baselineLogs;evidence.repeat.drift=drift;evidence.repeat.focusRefusal=focus;
  evidence.repeat.traceSha256=hash(JSON.stringify({baseline,baselineLogs}));
  console.log(JSON.stringify({node:process.version,browser:browser.version(),fixtures:evidence},null,2));
} finally {
  await browser.close();
  await new Promise(resolve=>{server.close(resolve);server.closeAllConnections();});
}
