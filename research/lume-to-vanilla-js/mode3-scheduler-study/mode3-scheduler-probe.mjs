import fs from 'node:fs';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {createServer} from 'node:http';
import {gzipSync} from 'node:zlib';
import {transformSync} from 'esbuild';
import {chromium} from '../docs-exact/node_modules/playwright/index.mjs';
const sha=x=>createHash('sha256').update(x).digest('hex');
const bundle=fs.readFileSync('node_modules/lume-js/dist/index.min.mjs');
assert.equal(sha(bundle),'28478b667417353293a9f3a9feb96775899e8be3550abe85ebc6dc7291823f0d');
assert.equal(JSON.parse(fs.readFileSync('node_modules/lume-js/package.json','utf8')).version,'2.8.0');
// Independent, generic private owner, not derived from an application.
const ordinary=`import {state,bindDom,batch} from '/lume.mjs';
const values=state({amount:0,label:'ready',blocked:false});
let stopBinding,stops=[],button,listener,timer,alive=false;
export const getAmount=()=>values.amount;
export function set(key,value){values[key]=value}
export function mount(root,log){
 alive=true;stopBinding=bindDom(root,values,{immediate:true});button=root.querySelector('button');
 listener=()=>set('amount',values.amount+1);button.addEventListener('click',listener);
 for(const k of ['amount','label','blocked'])stops.push(values.$subscribe(k,v=>{
  log([k,v]);
  if(k==='amount'&&v===7)set('label','cascade');
  if(k==='amount'&&v===11)batch(()=>{set('label','nested-callback');set('blocked',true)});
 }));
}
export function later(n){clearTimeout(timer);timer=setTimeout(()=>{if(alive)set('amount',n)},0)}
export function stop(){alive=false;clearTimeout(timer);button.removeEventListener('click',listener);stops.forEach(f=>f());stopBinding()}
`;
function plainOwner(kind){
 return `import {state,batch} from '/lume.mjs';
const values={amount:0,label:'ready',blocked:false};
${kind==='plain'?'':"const pulse=state({epoch:0});let ticket=0,unsub;"}
let scheduled=false,alive=false,button,timer,listener,root,log,pending=new Map();
export function getAmount(){${kind==='coarse'?'void pulse.epoch;':''}return values.amount}
function deliver(key,value){
 const el=root.querySelector(key==='amount'?'#amount':key==='label'?'#label':'button');
 if(key==='blocked')el.disabled=value;else if(el.textContent!==String(value))el.textContent=String(value);
 log([key,value]);
 if(key==='amount'&&value===7)set('label','cascade');
 if(key==='amount'&&value===11)batch(()=>{set('label','nested-callback');set('blocked',true)});
}
function flush(){
 const entries=[...pending];pending.clear();
 for(const [key,value] of entries)if(alive&&Object.is(values[key],value))deliver(key,value);
}
export function set(key,value){
 if(Object.is(values[key],value))return;values[key]=value;if(!alive)return;
 pending.set(key,value);
 ${kind==='plain'?"if(!scheduled){scheduled=true;queueMicrotask(()=>{scheduled=false;flush()})}":"pulse.epoch=++ticket"}
}
export function mount(node,report){
 alive=true;root=node;log=report;button=root.querySelector('button');listener=()=>set('amount',values.amount+1);button.addEventListener('click',listener);
 for(const k of ['amount','label','blocked'])deliver(k,values[k]);
 ${kind==='plain'?'':"unsub=pulse.$subscribe('epoch',flush)"}
}
export function later(n){clearTimeout(timer);timer=setTimeout(()=>{if(alive)set('amount',n)},0)}
export function stop(){alive=false;clearTimeout(timer);button.removeEventListener('click',listener);pending.clear();${kind==='plain'?'':'unsub()'}}
`;
}
const html='<!doctype html><html><meta charset=utf-8><main><section id="host"><output id="host-value" data-bind="n">0</output></section><section id="owned" data-bind-scope><output id="amount" data-bind="amount">0</output><p id="label" data-bind="label">ready</p><button id="action" type="button" data-disabled="blocked">Advance</button></section></main></html>';
const modules={'/lume.mjs':bundle,'/ordinary.mjs':ordinary,'/bridge.mjs':plainOwner('bridge'),'/plain.mjs':plainOwner('plain'),'/coarse.mjs':plainOwner('coarse')};
const server=createServer((q,r)=>{
 if(Object.prototype.hasOwnProperty.call(modules,q.url)){r.writeHead(200,{'content-type':'text/javascript'});r.end(modules[q.url]);return;}
 if(q.url==='/'){r.writeHead(200,{'content-type':'text/html'});r.end(html);return;}
 r.writeHead(404).end();
});
await new Promise(r=>server.listen(0,'127.0.0.1',r));const origin='http://127.0.0.1:'+server.address().port;
const browser=await chromium.launch({executablePath:'../browser-shell/chrome-headless-shell-linux64/chrome-headless-shell',args:['--no-sandbox','--disable-dev-shm-usage']});
const out=[],effects=[],hooks=[],proxyCounts=[],callbackErrors=[],explicitDeps=[];
try{
 for(const [run,variant] of ['ordinary','bridge','plain','bridge','ordinary','plain','ordinary','bridge'].entries()){
  const page=await browser.newPage();const errors=[];page.on('pageerror',e=>errors.push(e.message));await page.goto(origin);
  const receipt=await page.evaluate(async variant=>{
   const {state,bindDom,batch}=await import('/lume.mjs'),owner=await import('/'+variant+'.mjs');
   const host=state({n:0}),hostRoot=document.querySelector('#host'),root=document.querySelector('#owned'),button=root.querySelector('button'),trace=[],log=[];
   bindDom(hostRoot,host,{immediate:true});owner.mount(root,x=>log.push(x));
   const unhost=host.$subscribe('n',n=>{log.push(['host',n]);if(n===9)owner.set('label','host-wave')});
   const snap=(label)=>trace.push({label,host:hostRoot.textContent,amount:root.querySelector('#amount').textContent,labelText:root.querySelector('#label').textContent,blocked:button.disabled,focused:document.activeElement===button,privateRead:owner.getAmount(),events:log.splice(0)});
   const settle=()=>new Promise(r=>setTimeout(r,0));
   snap('mount');
   owner.set('amount',1);owner.set('amount',2);owner.set('label','normal');snap('normal synchronous');await settle();snap('normal settled');
   button.focus();owner.set('label','focus');await settle();snap('focused after text update');
   owner.set('amount',3);batch(()=>{host.n=4;owner.set('label','batched');batch(()=>owner.set('amount',5));snap('inside nested batch')});snap('outer batch returned');await settle();snap('outer settled');
   try{batch(()=>{host.n=6;owner.set('amount',7);throw Error('stop')})}catch(e){assertMessage(e)}snap('throwing batch returned');await settle();snap('throw settled');
   owner.set('amount',8);batch(()=>owner.set('amount',8));snap('unchanged nested write');await settle();snap('unchanged settled');
   batch(()=>{host.n=9;owner.set('label','before-host-wave')});snap('host subscriber batch wave');await settle();snap('host wave settled');
   owner.set('amount',11);await settle();snap('callback opens nested batch');await new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r)));snap('disabled focus after frames');
   owner.set('blocked',false);await settle();button.focus();button.click();await settle();snap('native click after reenable');
   owner.later(13);await settle();snap('timer delivered');
   owner.later(99);owner.set('amount',14);owner.stop();snap('stopped with queued write and timer');button.click();await settle();snap('after canceled timer and retained button click');
   unhost();return trace;
   function assertMessage(e){if(e.message!=='stop')throw e}
  },variant);
  assert.deepEqual(errors,[]);out.push({run,variant,receipt,errors});await page.close();
 }
 for(const variant of ['ordinary','bridge','coarse']){
  const page=await browser.newPage();await page.goto(origin);
  const receipt=await page.evaluate(async variant=>{
   const {state,effect,batch}=await import('/lume.mjs'),owner=await import('/'+variant+'.mjs'),host=state({n:0}),seen=[],trace=[];
   owner.mount(document.querySelector('#owned'),()=>{});
   const stop=effect(()=>seen.push([host.n,owner.getAmount()]));
   const snap=label=>trace.push({label,seen:seen.splice(0)});
   snap('initial');owner.set('amount',1);await new Promise(r=>setTimeout(r,0));snap('owner write');
   batch(()=>{host.n=2;owner.set('amount',3)});snap('joint batch');await new Promise(r=>setTimeout(r,0));snap('joint settled');
   owner.set('label','unrelated');await new Promise(r=>setTimeout(r,0));snap('unrelated key');stop();owner.stop();
   return trace;
  },variant);effects.push({variant,receipt});await page.close();
 }
 // A direct raw-object mutation and a hook still do not schedule. The
 // real proxy write demonstrates the hook runs on an actual store flush.
 const pg=await browser.newPage();await pg.goto(origin);
 hooks.push(await pg.evaluate(async()=>{
  const {state,batch,withReadObserver}=await import('/lume.mjs'),raw={n:0},proxy=state(raw),seen=[],records=[];
  const unhook=proxy.$beforeFlush(()=>seen.push('hook')),unsub=proxy.$subscribe('n',v=>seen.push(v));
  records.push({label:'initial',seen:seen.splice(0)});batch(()=>{raw.n=1});records.push({label:'raw in batch',seen:seen.splice(0),read:proxy.n});
  await Promise.resolve();records.push({label:'raw settled',seen:seen.splice(0)});
  let reads=0;withReadObserver(()=>reads++,()=>raw.n);records.push({label:'raw read observer',reads});
  batch(()=>{proxy.n=2});records.push({label:'proxy in batch',seen:seen.splice(0)});unhook();unsub();return records;
 }));await pg.close();
 const ep=await browser.newPage();await ep.goto(origin);
 explicitDeps.push(await ep.evaluate(async()=>{
  const {state,batch,effect}=await import('/lume.mjs'),s=state({n:0}),auto=[],explicit=[];
  const a=effect(()=>auto.push(s.n)),b=effect(()=>explicit.push(s.n),[[s,'n']]);
  auto.length=0;explicit.length=0;
  batch(()=>{s.n=1});const synchronous={auto:auto.slice(),explicit:explicit.slice()};await Promise.resolve();const afterMicrotask={auto:auto.slice(),explicit:explicit.slice()};
  a();b();return {synchronous,afterMicrotask};
 }));await ep.close();assert.deepEqual(explicitDeps[0],{synchronous:{auto:[1],explicit:[]},afterMicrotask:{auto:[1],explicit:[1]}});
 // A deliberately throwing callback: public pulse sees one callback for
 // the whole flush; the ordinary store contains each subscriber separately.
 for(const variant of ['ordinary','bridge']){
  const page=await browser.newPage(),consoleErrors=[],uncaught=[];
  page.on('console',m=>{if(m.type()==='error')consoleErrors.push(m.text().split('\n')[0])});page.on('pageerror',e=>uncaught.push(e.message));await page.goto(origin);
  const receipt=await page.evaluate(async variant=>{
   const {batch}=await import('/lume.mjs'),owner=await import('/'+variant+'.mjs'),seen=[];
   owner.mount(document.querySelector('#owned'),x=>{seen.push(x);if(x[0]==='amount'&&x[1]===21)throw Error('intentional subscriber failure')});
   seen.length=0;batch(()=>{owner.set('amount',21);owner.set('label','survives')});
   const immediate={amount:document.querySelector('#amount').textContent,label:document.querySelector('#label').textContent,seen:seen.slice()};
   await new Promise(r=>setTimeout(r,0));const settled={amount:document.querySelector('#amount').textContent,label:document.querySelector('#label').textContent,seen:seen.slice()};
   owner.stop();return {immediate,settled};
  },variant);assert.equal(uncaught.length,0);assert.equal(consoleErrors.length,1);callbackErrors.push({variant,receipt,consoleErrors,uncaught});await page.close();
 }
 assert.equal(callbackErrors[0].receipt.immediate.label,'survives');assert.equal(callbackErrors[1].receipt.immediate.label,'ready');
 // Separate count-only contexts. Do not use this instrumentation for semantics.
 for(const variant of ['ordinary','bridge','plain']){
  const page=await browser.newPage();await page.addInitScript(()=>{
   const Native=Proxy;window.__proxyCalls=0;window.__trapCounts={get:0,set:0};window.Proxy=new Native(Native,{construct(target,args){
    window.__proxyCalls++;const handler=args[1],wrapped={...handler};
    for(const kind of ['get','set'])if(typeof handler[kind]==='function')wrapped[kind]=function(...values){window.__trapCounts[kind]++;return handler[kind].apply(this,values)};
    return Reflect.construct(target,[args[0],wrapped]);
   }});
  });await page.goto(origin);
  const counts=await page.evaluate(async variant=>{
   const {batch}=await import('/lume.mjs'),afterLibrary=window.__proxyCalls;const owner=await import('/'+variant+'.mjs');owner.mount(document.querySelector('#owned'),()=>{});const afterOwner=window.__proxyCalls;
   const stages=[],reset=()=>{window.__trapCounts.get=0;window.__trapCounts.set=0},save=label=>stages.push({label,...window.__trapCounts});
   reset();for(let i=1;i<=10;i++)owner.set('amount',i===7?70:i);await new Promise(r=>setTimeout(r,0));save('10 changed writes and delivery');
   reset();for(let i=0;i<10;i++)owner.set('amount',10);await new Promise(r=>setTimeout(r,0));save('10 same-value writes');
   reset();for(let i=0;i<10;i++)owner.getAmount();save('10 private reads');
   reset();batch(()=>{for(let i=31;i<=40;i++)owner.set('amount',i)});await new Promise(r=>setTimeout(r,0));save('10 changed writes in batch and delivery');
   owner.stop();return {afterLibrary,afterOwner,ownerAllocations:afterOwner-afterLibrary,stages};
  },variant);proxyCounts.push({variant,...counts});await page.close();
 }
 const ownerScriptSizes=Object.entries(modules).filter(([n])=>n.endsWith('.mjs')&&n!=='/lume.mjs').map(([name,code])=>{const min=transformSync(code,{minify:true,target:'es2020',legalComments:'none',format:'esm'}).code;return {name,raw:Buffer.byteLength(min),gzip6:gzipSync(min,{level:6}).length}});
 const withoutTransientFocus=rows=>rows.map(row=>row.label==='callback opens nested batch'?{...row,focused:undefined}:row);
 for(const r of out.filter(x=>x.variant!=='plain'))assert.deepEqual(withoutTransientFocus(r.receipt),withoutTransientFocus(out[0].receipt),'bounded witness other than transient disable focus');
 assert.notDeepEqual(withoutTransientFocus(out[0].receipt),withoutTransientFocus(out[2].receipt));
 const focusAtDisable=out.map(x=>({run:x.run,variant:x.variant,transient:x.receipt.find(r=>r.label==='callback opens nested batch').focused,settled:x.receipt.find(r=>r.label==='disabled focus after frames').focused}));
 assert.notDeepEqual(effects[0].receipt,effects[1].receipt);assert.notDeepEqual(effects[0].receipt,effects[2].receipt);
 assert.deepEqual(proxyCounts.map(x=>x.ownerAllocations),[1,1,0]);
 console.log(JSON.stringify({browser:browser.version(),node:process.version,lume:'2.8.0',bundleSha256:sha(bundle),out,focusAtDisable,effects,hooks,explicitDeps,callbackErrors,proxyCounts,ownerScriptSizes},null,2));
}finally{await browser.close();await new Promise(r=>server.close(r))}
