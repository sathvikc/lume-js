import fs from 'node:fs';
import {createServer} from 'node:http';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {chromium} from '../docs-exact/node_modules/playwright/index.mjs';
const bundle=fs.readFileSync('node_modules/lume-js/dist/index.min.mjs');
const bundleSha256=createHash('sha256').update(bundle).digest('hex');
assert.equal(bundleSha256,'28478b667417353293a9f3a9feb96775899e8be3550abe85ebc6dc7291823f0d');
assert.equal(JSON.parse(fs.readFileSync('node_modules/lume-js/package.json','utf8')).version,'2.8.0');
const ordinaryOwner=`import {state,bindDom} from '/lume.mjs';
const own=state({value:0});
export function mount(root){return bindDom(root,own,{immediate:true})}
export function change(n){own.value=n}`;
const plainOwner=`let meter,value=0,scheduled=false;
export function mount(root){meter=root.querySelector('#meter')}
export function change(n){if(Object.is(value,n))return;value=n;if(!scheduled){scheduled=true;queueMicrotask(()=>{scheduled=false;if(meter.textContent!==String(value))meter.textContent=String(value)})}}`;
const server=createServer((q,r)=>{
 const module=q.url==='/lume.mjs'?bundle:q.url==='/ordinary.mjs'?ordinaryOwner:q.url==='/plain-microtask.mjs'?plainOwner:null;
 if(module!==null){r.writeHead(200,{'content-type':'text/javascript'});r.end(module);return;}
 r.writeHead(200,{'content-type':'text/html'});r.end('<!doctype html><main><section id="host-area"><output id="host" data-bind="n">0</output></section><section id="owned" data-bind-scope><span id="meter" data-bind="value">0</span></section></main>');
});
await new Promise(r=>server.listen(0,'127.0.0.1',r));
const browser=await chromium.launch({executablePath:'../browser-shell/chrome-headless-shell-linux64/chrome-headless-shell',args:['--no-sandbox','--disable-dev-shm-usage']});
try{
 const out=[];
 for(const mode of ['ordinary','plain-microtask']){
  const page=await browser.newPage();await page.goto('http://127.0.0.1:'+server.address().port+'/');
  const receipt=await page.evaluate(async mode=>{
   const {state,bindDom,batch}=await import('/lume.mjs');
   const host=state({n:0}),hostNode=document.querySelector('#host'),owned=document.querySelector('#owned'),meter=document.querySelector('#meter');bindDom(document.querySelector('#host-area'),host,{immediate:true});
   // Actual separate ESM owner. The host sees only the mount and command exports.
   const {mount,change}=await import('/'+mode+'.mjs');mount(owned);
   const rows=[],sample=label=>rows.push({label,host:hostNode.textContent,owner:meter.textContent});
   change(1);change(2);sample('plain before microtask');await Promise.resolve();sample('plain after microtask');
   batch(()=>{host.n=3;change(3);batch(()=>change(4));sample('inside batch')});sample('after outer batch');await Promise.resolve();sample('after batch microtask');
   try{batch(()=>{host.n=5;change(5);throw Error('stop')})}catch{}sample('after throwing batch');await Promise.resolve();sample('after throw microtask');
   return rows;
  },mode);
  out.push({mode,receipt});await page.close();
 }
 assert.deepEqual(out[0].receipt.slice(0,3),out[1].receipt.slice(0,3));
 assert.equal(out[0].receipt[3].host,'3');assert.equal(out[1].receipt[3].host,'3');
 assert.equal(out[0].receipt[3].owner,'4');assert.equal(out[1].receipt[3].owner,'2');
 assert.equal(out[0].receipt[5].owner,'5');assert.equal(out[1].receipt[5].owner,'4');
 assert.deepEqual(out[0].receipt[6],out[1].receipt[6]);
 console.log(JSON.stringify({node:process.version,browser:browser.version(),lume:'2.8.0',bundleSha256,out},null,2));
}finally{await browser.close();await new Promise(r=>server.close(r))}
