import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import assert from 'node:assert/strict';
import {createServer} from 'node:http';
import {pathToFileURL} from 'node:url';
import {chromium} from '../docs-exact/node_modules/playwright/index.mjs';
import {admitEntry,emitEntry,collectHost,hash,graphDigest} from './entry-emitter.mjs';
import {genericHost} from './entry-recipes.mjs';
const docsDir='../docs-exact/dist-perm-root-body-1',docs=collectHost(docsDir),generic=genericHost();
const temp=fs.mkdtempSync(path.join(os.tmpdir(),'lume-entry-proof-')),outcomes=[],proofs=[];
let current;
const media={'.html':'text/html; charset=utf-8','.js':'text/javascript; charset=utf-8','.css':'text/css; charset=utf-8','.json':'application/json','.txt':'text/plain'};
const server=createServer((req,res)=>{
 const p=new URL(req.url,'http://localhost').pathname;const f=p.endsWith('/')?p.slice(1)+'index.html':p.slice(1);
 if(!current.has(f)){res.writeHead(404).end();return;}
 res.writeHead(200,{'content-type':media[path.extname(f)]??'application/octet-stream'});res.end(current.get(f));
});
await new Promise(r=>server.listen(0,'127.0.0.1',r));const origin='http://127.0.0.1:'+server.address().port;
const browser=await chromium.launch({executablePath:'../browser-shell/chrome-headless-shell-linux64/chrome-headless-shell',args:['--no-sandbox','--disable-dev-shm-usage']});
const cases=[
 ['docs-copy','standalone-entry',docs,docsDir,'/guide/install/'],
 ['docs-counter','standalone-entry',docs,docsDir,'/examples/counter/'],
 ['docs-search','selective-retained',docs,docsDir,'/_search/'],
 ['renamed-meter','standalone-entry',generic,'renamed-host','/']
];
function fileMap(dir,files){fs.mkdirSync(dir);for(const [n,b] of files){const p=path.join(dir,n);fs.mkdirSync(path.dirname(p),{recursive:true});fs.writeFileSync(p,b)}}
async function refuse(name,args,code){
 const outputFile=path.join(temp,name+'.json'),r=await emitEntry({...args,outputFile});
 assert.equal(r.code,code,name);assert.equal(r.artifact,null);assert(!fs.existsSync(outputFile));outcomes.push({name,code:r.code,artifactWritten:false});
}
async function flow(id,page){
 if(id==='docs-copy'){
  const button=page.locator('.lume-copy-controls button').first();await button.click();await page.waitForFunction(()=>window.__copy.length===1);await page.waitForFunction(()=>document.querySelector('.lume-copy-controls [role=status]')?.textContent==='Copied');
  return page.evaluate(()=>({controls:document.querySelectorAll('.lume-copy-controls').length,copied:window.__copy[0],code:document.querySelector('article pre code').textContent,status:document.querySelector('.lume-copy-controls [role=status]').textContent}));
 }
 if(id==='docs-counter'){
  const fr=page.frameLocator('iframe'),value=fr.locator('#value'),up=fr.locator('#up'),reset=fr.locator('#reset'),rows=[];
  rows.push(await value.textContent());await up.click();await fr.locator('#value').filter({hasText:'1'}).waitFor();rows.push(await value.textContent());await up.focus();await up.press('Enter');await fr.locator('#value').filter({hasText:'2'}).waitFor();rows.push(await value.textContent());await reset.click();await fr.locator('#value').filter({hasText:'0'}).waitFor();rows.push(await value.textContent());
  assert.deepEqual(rows,['0','1','2','0']);return {rows,focus:await reset.evaluate(el=>document.activeElement===el),sandbox:await page.locator('iframe').getAttribute('sandbox'),referrerPolicy:await page.locator('iframe').getAttribute('referrerpolicy')};
 }
 if(id==='docs-search'){
  const q=page.locator('#search-query');await q.waitFor();await page.evaluate(()=>{window.__rows=[...document.querySelector('#search-results').children]});
  const snapshots=async()=>page.evaluate(()=>({rows:[...document.querySelector('#search-results').children].map(el=>[window.__rows.indexOf(el),el.hidden]),status:document.querySelector('#search-status')?.textContent??null,value:document.querySelector('#search-query').value}));
  const initial=await snapshots();await q.fill('Release notes');await page.waitForFunction(()=>[...document.querySelector('#search-results').children].some(el=>el.hidden));const ranked=await snapshots();
  assert(ranked.rows.every(x=>x[0]>=0));const target=await page.evaluate(()=>document.querySelector('#search-results li:not([hidden]) a').getAttribute('href'));
  await q.fill('');await page.waitForFunction(()=>[...document.querySelector('#search-results').children].every(el=>!el.hidden));
  await page.evaluate(href=>[...document.querySelectorAll('#search-results a')].find(a=>a.getAttribute('href')===href).focus(),target);
  await page.evaluate(()=>{const input=document.querySelector('#search-query');input.value='Release notes';input.dispatchEvent(new Event('input',{bubbles:true}));});
  await page.waitForFunction(()=>[...document.querySelector('#search-results').children].some(el=>el.hidden));
  const focused=await page.evaluate(()=>document.activeElement.getAttribute('href'));assert.equal(focused,target);
  await q.fill('xyz-no-results-123');await page.waitForFunction(()=>[...document.querySelector('#search-results').children].every(el=>el.hidden));const empty=await snapshots();
  await q.fill('');await page.waitForFunction(()=>[...document.querySelector('#search-results').children].every(el=>!el.hidden));return {initial,ranked,focused,empty,cleared:await snapshots()};
 }
 if(id==='renamed-meter'){
  const level=page.locator('#level'),label=page.locator('#label'),raise=page.locator('#raise'),clear=page.locator('#clear'),read=async()=>[await level.textContent(),await label.textContent()];
  const rows=[await read()];await raise.click();await level.filter({hasText:'3'}).waitFor();rows.push(await read());await raise.focus();await raise.press('Enter');await level.filter({hasText:'5'}).waitFor();rows.push(await read());
  const burst=await page.evaluate(async()=>{const b=document.querySelector('#raise'),v=()=>document.querySelector('#level').textContent;b.click();b.click();const sync=v();await Promise.resolve();return [sync,v()]});assert.deepEqual(burst,['5','9']);rows.push(await read());await clear.click();await level.filter({hasText:'1'}).waitFor();rows.push(await read());const focus=await clear.evaluate(el=>document.activeElement===el);
  await page.reload();await level.waitFor();rows.push(await read());assert.deepEqual(rows,[['1','Ready'],['3','Raised'],['5','Raised'],['9','Raised'],['1','Cleared'],['1','Ready']]);return {rows,burst,focus};
 }
}
try{
 fileMap(path.join(temp,'generic'),generic);
 for(let [id,mode,host,hostDir,url] of cases){
  if(id==='renamed-meter')hostDir=path.join(temp,'generic');
  const out=path.join(temp,id+'.json'),result=await emitEntry({entry:id,requestedMode:mode,hostDir,outputFile:out});
  assert.equal(result.code,'ENTRY_PATCH_READY');const artifact=JSON.parse(fs.readFileSync(out,'utf8'));assert.deepEqual(artifact,result.artifact);assert.equal(artifact.wholeHostRuntimeEliminated,false);assert.equal(artifact.retainsLumeImplementation,mode==='selective-retained');assert.equal(artifact.expectedHostSha256,graphDigest(host));
  const before=Buffer.from(fs.readFileSync(out));await assert.rejects(()=>emitEntry({entry:id,requestedMode:mode,hostDir,outputFile:out}),/EEXIST/);assert(before.equals(fs.readFileSync(out)));
  const over=new Map(host);for(const f of artifact.files){assert.equal(hash(f.text),f.sha256);over.set(f.path,Buffer.from(f.text))}
  const results=[];
  for(const [role,files] of [['original',host],['emitted',over]]){
   current=files;const ctx=await browser.newContext({viewport:{width:390,height:844},locale:'en-US'});const page=await ctx.newPage();
   const requests=[],errors=[];page.on('request',r=>requests.push(r.url()));page.on('pageerror',e=>errors.push(e.message));await ctx.route('**/*',r=>r.request().url().startsWith(origin+'/')?r.continue():r.abort());
   await page.addInitScript(()=>{window.__copy=[];Object.defineProperty(navigator,'clipboard',{value:{writeText:async text=>{window.__copy.push(text)}}});});
   try{await page.goto(origin+url);const semantic=await flow(id,page);const runtimeGlobal=id==='docs-counter'?await page.frames().find(f=>f!==page.mainFrame()).evaluate(()=>typeof Lume):await page.evaluate(()=>typeof Lume);
    const external=requests.filter(x=>!x.startsWith(origin+'/'));assert.equal(external.length,0);assert.equal(errors.length,0,JSON.stringify(errors));
    if(role==='emitted'&&mode==='standalone-entry')assert.equal(runtimeGlobal,'undefined');
    if(role==='emitted'&&id==='docs-copy')assert(!requests.some(x=>x.endsWith('/_lume/lume.global.js')));
    if(role==='emitted'&&id==='docs-search'){assert(requests.some(x=>x.endsWith('/_lume/entry-proof-search.js')));assert(!requests.some(x=>x.endsWith('/_lume/lume.global.js')));}
    results.push({role,semantic,runtimeGlobal,requests:requests.map(x=>x.slice(origin.length)),errors});
   }finally{await ctx.close();}
  }
  assert.deepEqual(results[0].semantic,results[1].semantic,id+' browser trace changed');
  proofs.push({id,mode,artifact:artifact.files.map(({path,sha256})=>({path,sha256})),manifestHash:hash(before),results,existingOutputUnchanged:true});
 }
 for(const [name,args,code] of [
  ['wrong-mode',{entry:'docs-search',requestedMode:'standalone-entry',hostDir:docsDir},'MODE_MISMATCH'],
  ['whole-site',{entry:'docs-copy',requestedMode:'standalone-entry',hostDir:docsDir,scope:'site'},'WHOLE_HOST_UNPROVEN'],
  ['unknown-weather',{entry:'public-weather',requestedMode:'standalone-entry',hostDir:'../../compiler-public-weather/repo/apps/lume-js'},'ENTRY_NOT_PROVED'],
  ['unproved-entry-no-host-read',{entry:'unknown',requestedMode:'standalone-entry',hostDir:path.join(temp,'missing-host')},'ENTRY_NOT_PROVED'],
  ['weather-host',{entry:'docs-search',requestedMode:'selective-retained',hostDir:'../../compiler-public-weather/repo/apps/lume-js'},'HOST_GRAPH_MISMATCH']
 ])await refuse(name,args,code);
 // Independent controls use a fresh snapshot; no editing the original Docs build.
 for(const [name,mutate] of [
  ['changed-script',m=>m.set('_lume/copy-code.js',Buffer.concat([m.get('_lume/copy-code.js'),Buffer.from('\n//change\n')]))],
  ['hidden-executable',m=>m.set('guide/install/index.html',Buffer.from(m.get('guide/install/index.html').toString()+'<script>window.extra=1</script>'))],
  ['orphan-script',m=>m.set('unreviewed.js',Buffer.from('window.other=1'))],
  ['missing-runtime',m=>m.delete('_lume/lume.global.js')],
  ['extra-route',m=>m.set('extra/index.html',Buffer.from('<p>not in the graph</p>'))]
 ]){const changed=new Map(docs);mutate(changed);const dir=path.join(temp,name);fileMap(dir,changed);await refuse(name,{entry:'docs-copy',requestedMode:'standalone-entry',hostDir:dir},'HOST_GRAPH_MISMATCH');}
 const changed=new Map(generic);changed.set('index.html',Buffer.from(generic.get('index.html').toString().replace('Reading meter','Other meter')));fileMap(path.join(temp,'generic-changed'),changed);await refuse('renamed-markup-change',{entry:'renamed-meter',requestedMode:'standalone-entry',hostDir:path.join(temp,'generic-changed')},'HOST_GRAPH_MISMATCH');
 const fake=await admitEntry({entry:'public-weather',requestedMode:'standalone-entry',host:docs,proof:{graphSha256:graphDigest(docs),mode:'standalone-entry'}});assert.equal(fake.code,'ENTRY_NOT_PROVED');assert.equal(fake.artifact,null);outcomes.push({name:'caller-forged-proof-ignored',code:fake.code,artifactWritten:false});
 fs.symlinkSync('/tmp',path.join(temp,'generic','symlink'));await refuse('unsafe-symlink',{entry:'renamed-meter',requestedMode:'standalone-entry',hostDir:path.join(temp,'generic')},'HOST_GRAPH_INVALID');
 // Fault-inject a bad expected artifact fingerprint into an isolated copy of
 // the research tool. The real checked-in registry is never changed.
 const fault=fs.mkdtempSync(path.resolve('../.entry-fingerprint-test-'));
 try{
  for(const f of ['entry-emitter.mjs','entry-recipes.mjs'])fs.copyFileSync(f,path.join(fault,f));
  fs.symlinkSync(path.resolve('node_modules'),path.join(fault,'node_modules'),'dir');
  const registry=JSON.parse(fs.readFileSync('entry-proof-registry.json','utf8'));registry['docs-copy'].output[0][1]='0'.repeat(64);
  fs.writeFileSync(path.join(fault,'entry-proof-registry.json'),JSON.stringify(registry));
  const other=await import(pathToFileURL(path.join(fault,'entry-emitter.mjs')).href);
  const target=path.join(temp,'fingerprint-mismatch.json');const mismatch=await other.emitEntry({entry:'docs-copy',requestedMode:'standalone-entry',hostDir:docsDir,outputFile:target});
  assert.equal(mismatch.code,'OUTPUT_PROOF_MISMATCH');assert.equal(mismatch.artifact,null);assert(!fs.existsSync(target));outcomes.push({name:'fault-injected-expected-output-fingerprint',code:mismatch.code,artifactWritten:false});
 }finally{fs.rmSync(fault,{recursive:true,force:true});}
 const genericExample=proofs.find(x=>x.id==='renamed-meter');assert(genericExample);
 fs.copyFileSync(path.join(temp,'renamed-meter.json'),'renamed-meter.patch.json');
 console.log(JSON.stringify({browser:browser.version(),proofs,refusals:outcomes},null,2));
}finally{await browser.close();await new Promise(r=>server.close(r));fs.rmSync(temp,{recursive:true,force:true});}
