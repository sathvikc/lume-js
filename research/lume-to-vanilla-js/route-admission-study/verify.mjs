import fs from 'node:fs';
import path from 'node:path';
import assert from 'node:assert/strict';
import {createServer} from 'node:http';
import {gzipSync,brotliCompressSync,constants as z} from 'node:zlib';
import {chromium} from '../docs-exact/node_modules/playwright/index.mjs';
import {matrix,plan,inspect,hash,sizes,artifacts,exampleOutputs} from './plan.mjs';
const receipt={revision:'b4a9a137cfdba61e438f6564d6fc5ebfe6cf3027',node:process.version,browser:null,graphs:[],negative:[],observed:[],artifacts:null};
const results=new Map();
for(const item of matrix){
 const p=plan(item);assert.equal(p.graph.counterRoutes.length,1);assert.equal(p.graph.copyRoutes.length,item.copy?12:0);assert.equal(p.graph.htmlFiles,item.mode==='off'?18:19);results.set(item.outDir,p);
 receipt.graphs.push({item,graph:p.graph,decision:p.decision,outputs:Object.fromEntries(Object.entries(p.variants).map(([role,files])=>[role,{files:files.size,activeSharedRuntimeAsset:files.has('_lume/lume.global.js'),retainsLumeImplementation:role!=='strict-generated',raw:[...files.values()].reduce((a,b)=>a+b.length,0)}]))});
}
assert.equal(receipt.graphs.filter(x=>x.graph.strictEligible).length,4);
assert.equal(receipt.graphs.filter(x=>x.graph.searchRoutes.length).length,12);
assert.equal(receipt.graphs.filter(x=>x.graph.unknown.length).length,2);
const cleanItem=matrix.find(x=>x.mount==='root'&&x.mode==='off'&&x.copy&&!x.legacy),original=results.get(cleanItem.outDir).variants.original;
function mutation(name,fn){const files=new Map(original);fn(files);let diagnostic,checked;
 try{checked=plan(cleanItem,files);}catch(e){diagnostic=e.message;}
 if(checked){assert(!checked.graph.strictEligible,name+' accepted');assert.deepEqual(Object.keys(checked.variants),['original']);diagnostic=checked.graph.strictReason;}
 assert(diagnostic,name);receipt.negative.push({name,diagnostic});}
const htmlFile='guide/install/index.html',edit=(f,change)=>f.set(htmlFile,Buffer.from(change(f.get(htmlFile).toString())));
mutation('unknown inline runtime',f=>edit(f,s=>s.replace('</body>','<script>window["Lu"+"me"].batch(()=>{})</script></body>')));
mutation('unknown external script',f=>edit(f,s=>s.replace('</body>','<script defer src="https://example.invalid/runtime.js"></script></body>')));
mutation('unknown inline event',f=>edit(f,s=>s.replace('<article','<article onclick="alert(1)"')));
mutation('unknown modulepreload',f=>edit(f,s=>s.replace('</head>','<link rel="modulepreload" href="/bad.js"></head>')));
mutation('unknown template',f=>edit(f,s=>s.replace('</body>','<template><script>console.log(1)</script></template></body>')));
mutation('changed copy source',f=>f.set('_lume/copy-code.js',Buffer.from(f.get('_lume/copy-code.js').toString()+'\nwindow.extra=1;')));
mutation('missing vendor source',f=>f.delete('_lume/lume.global.js'));
mutation('unknown orphan executable',f=>f.set('hidden.mjs',Buffer.from('export default 1')));
mutation('extra route HTML',f=>f.set('extra/index.html',Buffer.from('<!doctype html><html></html>')));
mutation('changed copy data',f=>edit(f,s=>s.replace('data-copy-messages=','data-unproved-messages=')));
mutation('changed copy template',f=>edit(f,s=>s.replace('data-lume-copy-template','data-lume-copy-template hidden')));
mutation('changed frame CSP/markup',f=>{const name='examples/counter/index.html';f.set(name,Buffer.from(f.get(name).toString().replace('sandbox="allow-scripts"','sandbox="allow-scripts allow-same-origin"')));});
receipt.artifacts=artifacts();const generated=exampleOutputs();fs.writeFileSync('counter.generated.js',generated.counterReadable);fs.writeFileSync('copy.generated.min.js',generated.copyCode);
console.log('graph +',receipt.negative.length,'negative controls pass');
if(process.argv.includes('--graph-only')){fs.writeFileSync('graph-only.json',JSON.stringify({graphs:receipt.graphs,negative:receipt.negative,artifacts:receipt.artifacts},null,2)+'\n');process.exit(0);}
let item,role,files,traffic=[];
const server=createServer((req,res)=>{
 const pathname=new URL(req.url,'http://localhost').pathname;
 if(!pathname.startsWith(item.base)){res.writeHead(404).end();return;}
 let relative=pathname.slice(item.base.length);if(!relative||relative.endsWith('/'))relative+='index.html';
 const raw=files.get(relative);
 if(!raw){if(relative==='favicon.ico'){res.writeHead(204).end();return;}res.writeHead(404).end();return;}
 const mime=relative.endsWith('.html')?'text/html; charset=utf-8':relative.endsWith('.js')?'text/javascript; charset=utf-8':relative.endsWith('.css')?'text/css; charset=utf-8':relative.endsWith('.svg')?'image/svg+xml':relative.endsWith('.png')?'image/png':'text/plain; charset=utf-8';
 const compressed=gzipSync(raw,{level:6});
 res.writeHead(200,{'content-type':mime,'content-encoding':'gzip','content-length':compressed.length,'cache-control':'public, max-age=3600'});res.end(compressed);
 traffic.push({file:relative,bodyGzip:compressed.length,bodyRaw:raw.length,brotli4:brotliCompressSync(raw,{params:{[z.BROTLI_PARAM_QUALITY]:4}}).length});
});
await new Promise(r=>server.listen(0,'127.0.0.1',r));const origin='http://127.0.0.1:'+server.address().port;
const browser=await chromium.launch({executablePath:path.resolve('../browser-shell/chrome-headless-shell-linux64/chrome-headless-shell'),args:['--no-sandbox','--disable-dev-shm-usage']});receipt.browser=browser.version();
const url=route=>origin+item.base+route;
const journeys={
 reading:['guide/install/','guide/writing/','reference/cli/','guide/install/'],
 mixed:['guide/install/','_search/','reference/cli/','guide/install/'],
 searchFirst:['_search/','guide/install/','_search/'],
 counter:['examples/counter/','guide/install/','examples/counter/'],
};
const expected=new Map();
async function scenario(which){
 const ctx=await browser.newContext({viewport:{width:1024,height:800},locale:'en-US'});
 await ctx.addInitScript(()=>{window.__writes=[];Object.defineProperty(navigator,'clipboard',{value:{writeText:async t=>{window.__writes.push(t)}}});});
 const p=await ctx.newPage(),errors=[],steps=[];
 p.on('pageerror',e=>errors.push(e.message));p.on('console',m=>{if(m.type()==='error'||m.type()==='warning')errors.push(m.text())});
 try{
  for(const route of journeys[which]){
   traffic=[];assert.equal((await p.goto(url(route))).status(),200);await p.waitForLoadState('load');
   const semantic={heading:await p.locator('main h1').first().textContent()};
   if(route==='examples/counter/'){
    const frame=p.frameLocator('iframe');const display=frame.locator('#value');assert.equal(await display.textContent(),'0');
    await frame.locator('#up').click();await p.waitForFunction(()=>true);assert.equal(await display.textContent(),'1');
    await frame.locator('#up').focus();await p.keyboard.press('Enter');assert.equal(await display.textContent(),'2');
    await frame.locator('#reset').click();assert.equal(await display.textContent(),'0');
    semantic.counter=[0,1,2,0];
    if(role==='strict-generated'){
     const child=p.frames().find(f=>f!==p.mainFrame());
     assert(child);assert.equal(await child.evaluate(()=>typeof Lume),'undefined');
     assert.equal(await child.evaluate(()=>document.scripts.length),1);
    }
   }else if(route==='_search/'){
    const input=p.locator('#search-query'),status=p.locator('#search-status');await input.waitFor({state:'visible'});
    const initial=await p.locator('#search-results li').count();assert(initial>50);
    await input.fill('state');await p.waitForFunction(()=>document.querySelector('#search-status')?.textContent!==null);
    await p.evaluate(()=>new Promise(r=>queueMicrotask(r)));
    const matches=await p.locator('#search-results li:not([hidden]) a').evaluateAll(a=>a.map(x=>[x.getAttribute('href'),x.textContent]));
    semantic.search={initial,status:await status.textContent(),matches:hash(JSON.stringify(matches)),visible:matches.length};
    await p.locator('#search-clear').click();await p.evaluate(()=>new Promise(r=>queueMicrotask(r)));assert.equal(await p.locator('#search-results li:not([hidden])').count(),initial);
   }else if(item.copy){
    const buttons=p.locator('.lume-copy-controls button');assert(await buttons.count()>0);
    await buttons.first().click();await p.waitForFunction(()=>window.__writes.length===1);await p.waitForFunction(()=>document.querySelector('.lume-copy-controls [role=status]').textContent==='Copied');
    semantic.copy=await p.evaluate(()=>({controlCount:document.querySelectorAll('.lume-copy-controls').length,copyBytes:window.__writes[0],status:document.querySelector('.lume-copy-controls [role=status]').textContent}));
   }else assert.equal(await p.locator('.lume-copy-controls').count(),0);
   if(role==='strict-generated'){
    assert.equal(await p.evaluate(()=>typeof Lume),'undefined');
    assert(!traffic.some(x=>x.file==='_lume/lume.global.js'));
   }
   const step={route,semantic:hash(JSON.stringify(semantic)),assets:traffic.slice(),gzip:traffic.reduce((a,b)=>a+b.bodyGzip,0),raw:traffic.reduce((a,b)=>a+b.bodyRaw,0),br4:traffic.reduce((a,b)=>a+b.brotli4,0)};
   steps.push(step);
  }
  assert.equal(errors.length,0,JSON.stringify(errors));
  const key=item.outDir+':'+which,trace=steps.map(x=>[x.route,x.semantic]);if(expected.has(key))assert.deepEqual(trace,expected.get(key));else expected.set(key,trace);
  assert.equal(steps.at(-1).gzip,0,key+' cache revisit');
  return {item:item.outDir,role,journey:which,steps,gzip:steps.reduce((a,b)=>a+b.gzip,0),raw:steps.reduce((a,b)=>a+b.raw,0),br4:steps.reduce((a,b)=>a+b.br4,0)};
 }finally{await ctx.close()}
}
try{
 // Full observed journey matrix for the primary actual body/off configurations.
 // Other modes have the exact same graph classification and are separately
 // exercised with an observed mixed journey at both mounts.
 for(item of matrix){
  if(item.legacy)continue;
  const p=results.get(item.outDir);
  const cases=item.mode==='off'?['reading','counter']:item.mode==='body'?['reading','mixed','searchFirst','counter']:['mixed'];
  for(role of Object.keys(p.variants).filter(x=>x!=='original')){
   files=p.variants[role];
   for(const which of cases)receipt.observed.push(await scenario(which));
  }
  console.log('browser',item.outDir,receipt.observed.length);
 }
 // Legacy recovery output is explicitly refused (unproved inline script)
 // and left original. Verify the native behavior on both actual mounts.
 receipt.legacy=[];
 for(item of matrix.filter(x=>x.legacy)){
  role='original';files=results.get(item.outDir).variants.original;
  const c=await browser.newContext();try{
   const p=await c.newPage();await p.goto(url('')+'#/guide/install/');
   await p.waitForURL(u=>u.pathname===item.base+'guide/install/');
   assert.equal(await p.locator('main h1').textContent(),'Quick start');
   await p.goto(url('404.html')+'?_r='+encodeURIComponent('/guide/writing/'));
   await p.waitForURL(u=>u.pathname===item.base+'guide/writing/');
   assert.equal(await p.locator('main h1').textContent(),'Writing pages');
   receipt.legacy.push({mount:item.mount,hashRecovery:true,queryRecovery:true,originalOnly:true});
  }finally{await c.close()}
 }
 // Strict admitted actual Docs site still has native no-JS fallback.
 item=cleanItem;role='strict-generated';files=results.get(item.outDir).variants[role];
 const no=await browser.newContext({javaScriptEnabled:false});
 try{const p=await no.newPage();await p.goto(url('guide/install/'));assert.equal(await p.locator('.lume-copy-controls').count(),0);assert(await p.locator('article pre code').count()>0);
 await p.goto(url('examples/counter/'));assert.equal(await p.frameLocator('iframe').locator('#value').textContent(),'0');receipt.noJs={readingSelectable:true,counterInitial:true};}finally{await no.close();}
 receipt.strictMeasuredGate=[];
 for(const g of receipt.graphs.filter(x=>x.graph.strictEligible)){
  const observed=receipt.observed.filter(x=>x.item===g.item.outDir),primary=g.item.copy?'reading':'counter';
  const selected=observed.find(x=>x.journey===primary&&x.role==='strict-generated');
  const bestCold=Math.min(...observed.filter(x=>x.journey===primary&&x.role.startsWith('ordinary-')).map(x=>x.steps[0].gzip));
  const cold=selected.steps[0].gzip,journeys=[];
  for(const row of observed.filter(x=>x.role==='strict-generated')){
   const best=Math.min(...observed.filter(x=>x.journey===row.journey&&x.role.startsWith('ordinary-')).map(x=>x.gzip));
   journeys.push({journey:row.journey,bestOrdinary:best,generated:row.gzip,noGrowth:row.gzip<=best});
  }
  const pass=bestCold-cold>=1024&&(bestCold-cold)/bestCold>=0.05&&journeys.every(x=>x.noGrowth);
  assert(pass,g.item.outDir);receipt.strictMeasuredGate.push({item:g.item.outDir,primary,bestCold,generatedCold:cold,savedGzip:bestCold-cold,pass,journeys});
 }
 fs.writeFileSync('receipt.json',JSON.stringify(receipt,null,2)+'\n');console.log('PASS',receipt.observed.length,'journeys',receipt.graphs.length,'graphs');
}finally{await browser.close();await new Promise(r=>server.close(r));}
