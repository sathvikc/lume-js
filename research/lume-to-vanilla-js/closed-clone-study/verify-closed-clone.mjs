import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {createHash} from 'node:crypto';
import {createServer} from 'node:http';
import {gzipSync,brotliCompressSync,constants as z} from 'node:zlib';
import {performance} from 'node:perf_hooks';
import {execFileSync} from 'node:child_process';
import esbuild from 'esbuild';
import {compileClosedClone} from './closed-clone-study.mjs';
import {chromium} from '../docs-exact/node_modules/playwright/index.mjs';
const root=path.resolve('docs-exact');
const read=f=>fs.readFileSync(f);
const hash=x=>createHash('sha256').update(x).digest('hex');
const pinned=execFileSync('git',['-C',root,'rev-parse','HEAD'],{encoding:'utf8'}).trim();
assert.equal(pinned,'b4a9a137cfdba61e438f6564d6fc5ebfe6cf3027');
const source=read(root+'/src/copy-code.js').toString();
assert.equal(source,read(root+'/dist-copy-root/_lume/copy-code.js').toString());
const assets={};
const banner='/*! Lume.js 2.8.0 | MIT License */\n';
const min=x=>esbuild.transformSync(x,{minify:true,target:'es2020',legalComments:'none'}).code;
const orig=source;
const scope=compileClosedClone(orig,read(root+'/dist-copy-root/guide/install/index.html').toString());
assert(!/\b(?:Lume|Proxy|import)\b/.test(min(scope.code)),'Explicit runtime/import/Proxy in emitted real source');
const hold=compileClosedClone(orig,read(root+'/dist-copy-sub/reference/cli/index.html').toString());
assert.equal(scope.code,hold.code);
const shared=read(root+'/dist-copy-root/_lume/lume.global.js');
const prefix=(entry,handler)=>"import {state,batch,bindDom} from '"+entry+"';import {on,stringAttr} from '"+handler+"';const Lume={state,batch,bindDom,on,stringAttr};\n";
const bundleFor=async contents=>(await esbuild.build({stdin:{contents,resolveDir:path.resolve('tools')},bundle:true,write:false,minify:true,format:'iife',target:'es2020',legalComments:'none',banner:{js:banner}})).outputFiles[0].text;
const packageBundle=await bundleFor(prefix('lume-js','lume-js/handlers')+orig);
const ordinary=await bundleFor(prefix('lume-js/src/index.js','lume-js/src/handlers/index.js')+orig);
assert(gzipSync(ordinary).length<gzipSync(packageBundle).length);
const separateSource=await bundleFor("import {state,batch,bindDom} from 'lume-js/src/index.js';import {on,stringAttr} from 'lume-js/src/handlers/index.js';window.Lume={state,batch,bindDom,on,stringAttr};");
assets.original=Buffer.from(orig);assets.shared=Buffer.from(min(orig));assets.bundle=Buffer.from(ordinary);assets.generated=Buffer.from(min(scope.code));
fs.writeFileSync('tools/generated-copy.js',scope.code);
const r={revision:pinned,sourceSha:hash(source),browser:null,plan:scope.plan,sizes:{},negative:[],parity:[],transfer:[],timing:[],native:[]};
const encoded=(data,encoding)=>encoding==='gzip'?gzipSync(data,{level:6}):encoding==='br'?brotliCompressSync(data,{params:{[z.BROTLI_PARAM_QUALITY]:4}}):Buffer.from(data);
for(const [name,x] of Object.entries({...assets,packageBundle,separateSource,sharedRuntime:shared}))r.sizes[name]=Object.fromEntries(['identity','gzip','br'].map(k=>[k,encoded(x,k).length]));
// Negative controls mutate source deliberately; original input unchanged.
const controls=[
 ['shorthand escape',orig.replace('pre.dataset.lumeCopyReady=', 'window.escaped={store};pre.dataset.lumeCopyReady=')],
 ['alias escape',orig.replace('pre.dataset.lumeCopyReady=', 'window.escaped=store;pre.dataset.lumeCopyReady=')],
 ['dynamic key',orig.replace("store.status='';","store['status']='';")],
 ['method reassigned',orig.replace("store.status='';","store.copy=()=>{};")],
 ['unknown effect',orig.replace('pre.before(controls);','Lume.effect(()=>{});pre.before(controls);')],
 ['shorthand JSON alias',orig.replace('const setStatus=','const data=labels.copyCode;window.test({data});const setStatus=')],
 ['external JSON alias',orig.replace('const setStatus=','const leaked=labels.copyCode;window.test(leaked);const setStatus=')],
 ['direct store read',orig.replace("store.status='';","console.log(store.status);store.status='';")],
 ['async batch',orig.replace('Lume.batch(()=>','Lume.batch(async()=>')],
 ['external handler',orig.replace("Lume.stringAttr('dir')","Lume.stringAttr('href')")],
 ['review: static global bracket batch',orig.replace('Lume.batch(()=>',"window['Lume'].batch(()=>")],
 ['review: computed global bracket batch',orig.replace('Lume.batch(()=>',"window['Lu'+'me'].batch(()=>")],
 ['review: global object alias',orig.replace('const labels=','const ambient=window;const labels=').replace('Lume.batch(()=>',"ambient['Lu'+'me'].batch(()=>")],
 ['review: document ambient alias',orig.replace('Lume.batch(()=>',"document.defaultView['Lu'+'me'].batch(()=>")],

];
for(const [name,input] of controls){assert.notEqual(input,orig);let message;try{compileClosedClone(input,read(root+'/dist-copy-root/guide/install/index.html').toString())}catch(e){message=e.message}assert(message,name);r.negative.push({name,message});}
// Independent authored mini pattern: renamed owner/template/selector + text
// and title, no clipboard or Docs-specific keys.
const holdSrc=`(()=>{if(typeof Lume==='undefined'||!document.body)return;
const template=document.querySelector('template.stamp');
for(const slot of document.querySelectorAll('.slot')){
const clone=template.content.firstElementChild.cloneNode(true);
const record=Lume.state({caption:'ready',tip:'start',act(){Lume.batch(()=>{record.caption='done';record.tip='finish';});}});
Lume.bindDom(clone,record,{immediate:true,handlers:[Lume.on('click'),Lume.stringAttr('title')]});
slot.append(clone);
}})();`;
const holdHtml='<template class="stamp"><div><button type="button" data-onclick="act" data-bind="caption" data-title="tip"></button></div></template><div class="slot"></div><div class="slot"></div>';
// Independent review counterexample: ToPropertyKey in a batch can
// synchronously enter a second owner. Lume's global batch defers that
// owner's DOM write; the previous per-owner helper flushed it too soon.
const nestedKeySrc=`(()=>{if(typeof Lume==='undefined'||!document.body)return;
const labels=JSON.parse('{"value":"done"}');let inNested=false;
const template=document.querySelector('template.stamp');
for(const slot of document.querySelectorAll('.slot')){
const clone=template.content.firstElementChild.cloneNode(true);
const record=Lume.state({caption:'ready',tip:'start',act(){
 const key={toString(){if(!inNested){inNested=true;document.querySelectorAll('.slot button')[1].click();window.seen=document.querySelectorAll('.slot button')[1].textContent;inNested=false;}return 'value';}};
 Lume.batch(()=>{record.caption=labels[key];record.tip='finish';});
}});
Lume.bindDom(clone,record,{immediate:true,handlers:[Lume.on('click'),Lume.stringAttr('title')]});slot.append(clone);
}})();`;
for(const [name,input] of [
  ['review: object key synchronous reentry',nestedKeySrc],
  ['review: private key with unknown reassignment',nestedKeySrc.replace("const key={toString(){if(!inNested){inNested=true;document.querySelectorAll('.slot button')[1].click();window.seen=document.querySelectorAll('.slot button')[1].textContent;inNested=false;}return 'value';}};","let key='value';key=window.dynamicKey;")],
  ['review: key with reserved literal',nestedKeySrc.replace("const key={toString(){if(!inNested){inNested=true;document.querySelectorAll('.slot button')[1].click();window.seen=document.querySelectorAll('.slot button')[1].textContent;inNested=false;}return 'value';}};","const key='constructor';")],
  ...[
    "let key='value';key+='x';",
    "let key='value';[key]=[window.dynamicKey];",
    "let key=1;key++;",
    "let key='value';for(key of ['value']){}",
    "let key='value';const leak=()=>{key=window.dynamicKey};",
    "const key=window.dynamicKey;",
  ].map((key,i)=>['review: key binding mutation/unknown '+i,(()=>{const input=nestedKeySrc.replace(/const key=\{toString.*?return 'value';\}\};/,key);assert.notEqual(input,nestedKeySrc);return input})()]),
]){assert.notEqual(input,holdSrc);let message;try{compileClosedClone(input,holdHtml)}catch(e){message=e.message}assert(message,name);r.negative.push({name,message});}
const hiddenRuntimeSrc=holdSrc.replace('Lume.batch(()=>',"window['Lume'].batch(()=>");
for(const [name,input] of [
 ['review: exact bracket runtime clone',hiddenRuntimeSrc],
 ['review: template literal bracket',holdSrc.replace('Lume.batch(()=>','window[`Lume`].batch(()=>')],
 ['review: arbitrary receiver bracket',holdSrc.replace('Lume.batch(()=>',"window.someAlias['Lume'].batch(()=>")],
]){assert.notEqual(input,holdSrc);let message;try{compileClosedClone(input,holdHtml)}catch(e){message=e.message}assert(message,name);r.negative.push({name,message});}
const synthetic=compileClosedClone(holdSrc,holdHtml);
r.holdout={sourceSha:hash(holdSrc),plan:synthetic.plan};
let role='original',mount='root',locale='',encoding='identity',traffic=[];
const server=createServer((req,res)=>{
  const pathname=new URL(req.url,'http://localhost').pathname;
  const base=mount==='sub'?'/lume-docs/':'/';
  if(!pathname.startsWith(base)){res.writeHead(404).end();return;}
  let rel=pathname.slice(base.length);
  if(!rel||rel.endsWith('/'))rel+='index.html';
  if(!rel||rel.includes('..')){res.writeHead(404).end();return;}
  let buffer;
  if(rel==='hidden-runtime.html'){buffer=Buffer.from('<!doctype html><meta charset="utf-8">'+holdHtml+'<script defer src="hidden-runtime.js"></script>');}
  else if(rel==='hidden-runtime.js'){buffer=Buffer.from(shared.toString()+';\n'+hiddenRuntimeSrc);}
  else if(rel==='nested-key.html'){buffer=Buffer.from('<!doctype html><meta charset="utf-8">'+holdHtml+'<script defer src="nested-key.js"></script>');}
  else if(rel==='nested-key.js'){buffer=Buffer.from(shared.toString()+';\n'+nestedKeySrc);}
  else if(rel==='holdout.html'){buffer=Buffer.from('<!doctype html><meta charset="utf-8">'+holdHtml+'<script defer src="holdout.js"></script>');}
  else if(rel==='holdout.js'){
    buffer=role==='generated'?Buffer.from(synthetic.code):Buffer.from(shared.toString()+';\n'+holdSrc);
  }else{
    try{buffer=read(root+'/dist-copy-'+mount+locale+'/'+rel)}catch{res.writeHead(404).end();return;}
    if(rel==='_lume/copy-code.js')buffer=assets[role];
    if(rel.endsWith('.html')&&role!=='original'&&role!=='shared'&&buffer.includes('/_lume/copy-code.js')){
      const before=buffer.toString();
      const after=before.replace(/<script defer src="[^"]*\/_lume\/lume\.global\.js"><\/script>/,'');
      assert.notEqual(after,before,'expected known runtime wiring');
      buffer=Buffer.from(after);
    }
  }
  const mime=rel.endsWith('.html')?'text/html; charset=utf-8':rel.endsWith('.js')?'text/javascript; charset=utf-8':rel.endsWith('.css')?'text/css; charset=utf-8':'application/octet-stream';
  const data=encoded(buffer,encoding);
  const headers={'content-type':mime,'content-length':data.length,'cache-control':'public, max-age=86400'};
  if(encoding!=='identity')headers['content-encoding']=encoding;
  res.writeHead(200,headers);res.end(data);
  traffic.push({path:rel,bytes:data.length});
});
await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
const origin='http://127.0.0.1:'+server.address().port;
const url=rel=>origin+(mount==='root'?'/':'/lume-docs/')+rel;
const executablePath=path.resolve('browser-shell/chrome-headless-shell-linux64/chrome-headless-shell');
const browser=await chromium.launch({executablePath,args:['--no-sandbox','--disable-dev-shm-usage']});
r.browser=browser.version();
const roles=['shared','bundle','generated'];
function attachErrors(page,errors){page.on('pageerror',e=>errors.push(e.message));page.on('console',m=>{if(m.type()==='error'||m.type()==='warning')errors.push(m.text())});}
async function contextMock(width=320,mode='success'){
  const ctx=await browser.newContext({viewport:{width,height:800}});
  await ctx.addInitScript(mode=>{
    window.__writes=[];window.__pending=[];window.__mode=mode;
    Object.defineProperty(navigator,'clipboard',{configurable:true,value:{writeText:text=>{
      window.__writes.push(text);
      if(window.__mode==='deny')return Promise.reject(new Error('denied'));
      if(window.__mode==='pending')return new Promise((resolve,reject)=>window.__pending.push({resolve,reject}));
      return Promise.resolve();
    }}});
  },mode);
  return ctx;
}
async function observe(p){
  return p.evaluate(()=>({
    controls:[...document.querySelectorAll('.lume-copy-controls')].map(el=>({html:el.outerHTML,focus:el.contains(document.activeElement)})),
    code:[...document.querySelectorAll('article pre>code')].map(el=>el.textContent),
    writes:window.__writes.slice(),pending:window.__pending.length
  }));
}
async function scenarios(){
  for(mount of ['root','sub'])for(const width of [320,1280]){
    let expected;console.log('parity',mount,width);
    for(role of ['shared','bundle','generated']){
      encoding='identity';const ctx=await contextMock(width);const p=await ctx.newPage();const errors=[];attachErrors(p,errors);
      const route=width===320?'guide/install/':'reference/cli/';
      try{
        assert.equal((await p.goto(url(route))).status(),200);
        const buttons=p.locator('.lume-copy-controls button'),first=buttons.first(),status=p.locator('.lume-copy-controls [role=status]').first();
        assert(await buttons.count()>1);
        const snapshots=[];
        snapshots.push(await observe(p));
        assert.equal(await p.evaluate(()=>typeof Lume),role==='shared'?'object':'undefined'); // bundle's lexical global, omitted at page scope
        await first.evaluate(el=>el.click());assert.equal(await p.evaluate(()=>window.__writes.length),0);
        await first.focus();await p.keyboard.press('Enter');await p.waitForFunction(()=>window.__writes.length===1);await status.waitFor({state:'attached'});
        await p.waitForFunction(()=>document.querySelector('.lume-copy-controls [role=status]').textContent.length>0);
        snapshots.push(await observe(p));
        await buttons.nth(1).click();await p.waitForFunction(()=>window.__writes.length===2);snapshots.push(await observe(p));
        await p.evaluate(()=>window.__mode='deny');await first.click();await p.waitForFunction(()=>document.querySelector('.lume-copy-controls [role=status]').textContent.startsWith('Could not copy'));snapshots.push(await observe(p));
        await p.evaluate(()=>window.__mode='pending');await first.click();await first.click();await p.waitForFunction(()=>window.__pending.length===2);
        await p.evaluate(()=>window.__pending[1].resolve());await p.waitForFunction(()=>document.querySelector('.lume-copy-controls [role=status]').textContent==='Copied');
        await p.evaluate(()=>window.__pending[0].reject(Error('older attempt')));snapshots.push(await observe(p));
        // A hidden code block must be refused even when the button is visible.
        await p.evaluate(()=>{document.querySelector('article pre').style.visibility='hidden';window.__mode='success'});
        const before=await p.evaluate(()=>window.__writes.length);
        await first.click();await p.waitForFunction(()=>document.querySelector('.lume-copy-controls [role=status]').textContent.startsWith('Could not copy'));assert.equal(await p.evaluate(()=>window.__writes.length),before);snapshots.push(await observe(p));
        await p.evaluate(()=>{document.querySelector('article pre').style.visibility='';window.__mode='pending'});
        await first.click();await p.waitForFunction(()=>window.__pending.length===3);
        const detached=await p.evaluate(async()=>{const el=document.querySelector('.lume-copy-controls'),status=el.querySelector('[role=status]');el.remove();window.__pending[2].resolve();await Promise.resolve();await Promise.resolve();return status.textContent});
        assert.equal(detached,'');
        snapshots.push(await observe(p));
        await p.evaluate(async()=>{const old=document.querySelector('script[src*="copy-code"]');const duplicate=document.createElement('script');for(const a of old.attributes)duplicate.setAttribute(a.name,a.value);await new Promise((res,rej)=>{duplicate.onload=res;duplicate.onerror=rej;document.body.append(duplicate)});});
        snapshots.push(await observe(p));
        assert.equal(errors.length,0,JSON.stringify(errors));
        if(!expected)expected=snapshots;else assert.deepEqual(snapshots,expected);
        r.parity.push({mount,width,role,route,snapshots:snapshots.length,controlCount:snapshots[0].controls.length,writeCount:snapshots.at(-1).writes.length,hash:hash(JSON.stringify(snapshots))});
      }finally{await ctx.close()}
      // Missing clipboard/native visibility remains content-only.
      for(const why of ['clipboard','visibility','off']){
        const fallback=await browser.newContext({javaScriptEnabled:why!=='off',viewport:{width,height:800}});
        if(why==='clipboard')await fallback.addInitScript(()=>Object.defineProperty(navigator,'clipboard',{value:undefined}));
        if(why==='visibility')await fallback.addInitScript(()=>Object.defineProperty(Element.prototype,'checkVisibility',{value:undefined}));
        try{const p=await fallback.newPage();await p.goto(url(route));assert.equal(await p.locator('.lume-copy-controls').count(),0);assert(await p.locator('article pre>code').count()>0);r.parity.push({mount,width,role,fallback:why,controls:0})}finally{await fallback.close()}
      }
    }
  }
}
try{
  await scenarios();
  // Independent authored holdout tests both clones and handler identity,
  // no use of the copy-code source or selectors.
  mount='root';encoding='identity';
  for(role of ['shared','generated']){
    const ctx=await browser.newContext();try{
      const p=await ctx.newPage();await p.goto(url('holdout.html'));const btn=p.locator('.slot button');assert.deepEqual(await btn.allTextContents(),['ready','ready']);await btn.first().click();assert.deepEqual(await btn.allTextContents(),['done','ready']);assert.equal(await btn.first().getAttribute('title'),'finish');assert.equal(await btn.last().getAttribute('title'),'start');r.holdout[role]='pass';
    }finally{await ctx.close()}
  }
  // Reproduce the independent witness on original pinned real browser
  // runtime. Refusal above is intentional; no corrected code is emitted.
  {const ctx=await browser.newContext();try{
    const p=await ctx.newPage();await p.goto(url('nested-key.html'));
    const btn=p.locator('.slot button');await btn.first().click();
    assert.equal(await p.evaluate(()=>window.seen),'ready');
    assert.deepEqual(await btn.allTextContents(),['done','done']);
    r.peerWitness={originalObserved:'ready',previousGeneratedObserved:'done',final:['done','done'],corrected:'refused before emission'};
    await p.goto(url('hidden-runtime.html'));await p.locator('.slot button').first().click();
    assert.deepEqual(await p.locator('.slot button').allTextContents(),['done','ready']);
    r.peerRuntimeWitness={original:['done','ready'],previousGenerated:'TypeError and left initial text',corrected:'refused before emission'};

  }finally{await ctx.close()}}
  for(mount of ['root','sub'])for(encoding of ['identity','gzip','br'])for(role of ['shared','bundle','generated']){
    const ctx=await contextMock();const p=await ctx.newPage();const steps=[];
    try{
      for(const route of ['guide/install/','guide/writing/','_search/','reference/cli/','guide/install/']){
        traffic=[];assert.equal((await p.goto(url(route))).status(),200);
        await p.waitForLoadState('load');
        if(route!=='_search/')assert(await p.locator('.lume-copy-controls').count()>0);
        steps.push({route,bytes:traffic.reduce((a,x)=>a+x.bytes,0),assets:traffic.slice()});
      }
      r.transfer.push({mount,encoding,role,steps,total:steps.reduce((a,x)=>a+x.bytes,0)});
    }finally{await ctx.close()}
  }
  // Copy-only journey in the same actual site (the search route is not visited).
  for(mount of ['root','sub'])for(encoding of ['identity','gzip','br'])for(role of ['shared','bundle','generated']){
    const ctx=await contextMock();const p=await ctx.newPage(),steps=[];
    try{
      for(const route of ['guide/install/','guide/writing/','reference/cli/','guide/install/']){
        traffic=[];assert.equal((await p.goto(url(route))).status(),200);await p.waitForLoadState('load');assert(await p.locator('.lume-copy-controls').count()>0);
        steps.push({route,bytes:traffic.reduce((a,x)=>a+x.bytes,0),assets:traffic.slice()});
      }
      (r.copyOnly??=[]).push({mount,encoding,role,steps,total:steps.reduce((a,x)=>a+x.bytes,0)});
    }finally{await ctx.close()}
  }
  // Same actual Docs page with documented RTL locale/messages opt-in;
  // source, config navigation and content remain the same.
  locale='-ar';encoding='identity';
  for(mount of ['root','sub'])for(role of roles){
    const ctx=await contextMock();const p=await ctx.newPage();const errors=[];attachErrors(p,errors);
    try{
      await p.goto(url('guide/install/'));
      const button=p.locator('.lume-copy-controls button').first(),status=p.locator('.lume-copy-controls [role=status]').first();
      assert.equal(await button.textContent(),'نسخ <script>');
      assert.equal(await button.getAttribute('lang'),'ar');assert.equal(await button.getAttribute('dir'),'rtl');
      await button.click();await p.waitForFunction(()=>document.querySelector('.lume-copy-controls [role=status]').textContent==='Copied');
      assert.equal(await status.getAttribute('lang'),'en');assert.equal(await status.getAttribute('dir'),'ltr');
      await p.evaluate(()=>window.__mode='deny');await button.click();await p.waitForFunction(()=>document.querySelector('.lume-copy-controls [role=status]').textContent==='تعذّر النسخ');
      assert.equal(await status.getAttribute('lang'),'ar');assert.equal(await status.getAttribute('dir'),'rtl');
      assert.equal(errors.length,0);
      (r.localized??=[]).push({mount,role,rtlLabel:'نسخ <script>',copied:'en/ltr',failed:'ar/rtl',textEscaped:await button.locator('script').count()===0});
    }finally{await ctx.close()}
  }
  locale='';mount='root';encoding='identity';
  // Two rotated rounds, 16 native clicks per role, A/A shared control.
  // Measure click-to-status mutation and double animation frame; these
  // are browser-side proxies, not INP or wall-clock app performance.
  for(const [round,order] of [[0,['shared','bundle','generated','shared-aa']],[1,['shared-aa','generated','bundle','shared']]]){
    for(const variant of order){
      role=variant==='shared-aa'?'shared':variant;
      const ctx=await contextMock(390);const p=await ctx.newPage();
      try{
        await p.goto(url('guide/install/'));
        await p.evaluate(()=>{
          window.__observations=[];
          const b=document.querySelector('.lume-copy-controls button'),status=b.parentElement.querySelector('[role=status]');
          b.addEventListener('click',()=>{
            const start=performance.now();
            const obs=new MutationObserver(()=>{
              if(status.textContent!=='Copied')return;
              obs.disconnect();const mutation=performance.now()-start;
              requestAnimationFrame(()=>requestAnimationFrame(()=>window.__observations.push({mutation,paintProxy:performance.now()-start})));
            });obs.observe(status,{childList:true,subtree:true,characterData:true});
          },true);
        });
        const button=p.locator('.lume-copy-controls button').first();
        for(let i=0;i<16;i++){await button.click();await p.waitForFunction(n=>window.__observations.length===n,i+1);}
        const samples=await p.evaluate(()=>window.__observations);
        const cdp=await ctx.newCDPSession(p);await cdp.send('HeapProfiler.collectGarbage');const before=await cdp.send('Memory.getDOMCounters');
        for(let i=0;i<4;i++){await p.goto(url('guide/writing/'));await p.goto(url('guide/install/'));}
        await cdp.send('HeapProfiler.collectGarbage');const after=await cdp.send('Memory.getDOMCounters');
        const heap=await cdp.send('Runtime.getHeapUsage');
        r.timing.push({round,variant,samples,before,after,heap});
      }finally{await ctx.close()}
    }
  }
  // Actual local Chromium clipboard path, only fixture code written then
  // read back from this isolated context. No external site/system data.
  mount='root';encoding='identity';
  for(role of ['shared','bundle','generated']){
    const ctx=await browser.newContext({permissions:['clipboard-read','clipboard-write']});
    try{const p=await ctx.newPage();await p.goto(url('guide/install/'));const first=p.locator('.lume-copy-controls button').first();await first.click();const status=p.locator('.lume-copy-controls [role=status]').first();await p.waitForFunction(()=>document.querySelector('.lume-copy-controls [role=status]').textContent.length>0);const actual=await p.evaluate(()=>navigator.clipboard.readText());const expected=await p.locator('article pre>code').first().textContent();assert.equal(await status.textContent(),'Copied');assert.equal(actual,expected);r.native.push({role,match:true,bytes:Buffer.byteLength(actual)});}
    catch(e){r.native.push({role,match:false,error:e.message.slice(0,200)});}
    finally{await ctx.close()}
  }
  fs.writeFileSync('tools/receipt.json',JSON.stringify(r,null,2)+'\n');
  console.log(JSON.stringify({browser:r.browser,sizes:r.sizes,negative:r.negative.length,parity:r.parity.length,holdout:r.holdout,native:r.native,localized:r.localized,timingSamples:r.timing.length*16,copyOnly:r.copyOnly.filter(x=>x.encoding==='gzip').map(x=>({mount:x.mount,role:x.role,total:x.total})),journeys:r.transfer.filter(x=>x.encoding==='gzip').map(x=>({mount:x.mount,role:x.role,cold:x.steps[0].bytes,total:x.total}))},null,2));
}finally{await browser.close();server.close();}
