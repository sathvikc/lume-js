import fs from 'node:fs';
import path from 'node:path';
import assert from 'node:assert/strict';
import {execFileSync} from 'node:child_process';
import {createServer} from 'node:http';
import {gzipSync,brotliCompressSync,constants as z} from 'node:zlib';
import {JSDOM} from 'jsdom';
import {chromium} from '../docs-exact/node_modules/playwright/index.mjs';
import {provePermutation,generateOperator,repeatSource} from './operator.mjs';
import {root,hash,sizes,contract,operator,shared,sharedReceipt,min,combined,ordinaryCopy,ordinaryCopyReceipt} from './build.mjs';
import {searchEntries,rankSearch,rankArabicSearch,searchSegments} from '../docs-exact/src/search-client.js';
import {searchClient} from '../docs-exact/src/search.js';
import {compileClosedClone} from '../research-base/research/lume-to-vanilla-js/closed-clone-study/closed-clone-study.mjs';
const receipt={revision:'b4a9a137cfdba61e438f6564d6fc5ebfe6cf3027',node:process.version,shared:sharedReceipt,ordinaryCopy:ordinaryCopyReceipt,contracts:[],permutationInvariant:[],negative:[],holdout:null,observed:[],budget:[],browser:null};
assert.equal(execFileSync('git',['-C',root,'rev-parse','HEAD'],{encoding:'utf8'}).trim(),receipt.revision);
execFileSync('git',['-C',root,'diff','--exit-code','HEAD']);
const configs=[];
for(const [base,mount] of [['/','root'],['/lume-docs/','sub']])for(const mode of ['title','body','words','arabic'])for(const copy of [false,true])configs.push({base,mount,mode,copy,outDir:'dist-perm-'+mount+'-'+mode+'-'+Number(copy),asset:mode==='title'?'search.js':mode==='body'?'search-body.js':mode==='words'?'search-body-words.js':'search-body-words-ar-localized.js'});
let compiledCopy,copyTemplate;
const prepared=new Map(),collect=(dir,prefix='')=>{const result=new Map();for(const e of fs.readdirSync(dir,{withFileTypes:true})){const n=prefix+e.name,p=path.join(dir,e.name);if(e.isDirectory())for(const [k,v] of collect(p,n+'/'))result.set(k,v);else result.set(n,fs.readFileSync(p));}return result};
for(const item of configs){
 const original=collect(path.join(root,item.outDir)),asset='_lume/'+item.asset,src=original.get(asset).toString(),html=original.get('_search/index.html').toString();
 assert.equal(src,searchClient(item.asset.replace(/-localized\.js$|\.js$/,''),item.mode==='arabic'));
 const c=await combined(src,html,item.mode);
 receipt.contracts.push({site:item.outDir,...c.contract,baseline:c.baseline,direct:c.direct,package:c.package,specialized:c.candidate,ordinarySha256:hash(c.ordinary),specializedSha256:hash(c.specialized)});
 // The actual ranker is ordinary application code and stays unchanged.
 // Exercise the real entry data, not an invented list/ranking replacement.
 const d=new JSDOM(html).window.document,list=d.querySelector('#search-results');
 try{
  const rows=[...list.children],body=item.mode!=='title',words=item.mode==='words'||item.mode==='arabic',segment=words?searchSegments(list.getAttribute('data-locale')):undefined;
  const entries=searchEntries(rows.map(row=>{const heading=row.querySelector('span');return {text:row.textContent,label:heading?heading.textContent.replace(/^› /,''):row.textContent,blocks:body?JSON.parse(row.getAttribute('data-body')||'[]'):[]}}),body);
  const queries=[...new Set(['','state','STATE ','xyz-no-result-123','  ','\u200f','é','Ａ','أَلْف','مُحَمَّد','a'.repeat(180),'[',...rows.map(row=>row.textContent.trim().split(/\s+/).slice(0,3).join(' '))])];
  const trace=[];
  for(const q of queries){
   const result=item.mode==='arabic'?rankArabicSearch(rankSearch,entries,q,body,segment):rankSearch(entries,q,body,segment);
   assert.equal(result.ordered.length,entries.length);assert.equal(new Set(result.ordered.map(x=>x.id)).size,entries.length);
   for(const row of result.ordered){const e=entries[row.id];assert(row===e.visible||row===e.hidden);}
   assert.equal(result.count,result.ordered.filter(x=>!x.hidden).length);
   trace.push([q,result.count,hash(JSON.stringify(result.ordered))]);
  }
  receipt.permutationInvariant.push({site:item.outDir,rows:entries.length,queries:queries.length,traceSha256:hash(JSON.stringify(trace))});
 }finally{d.defaultView.close();}
 function roleMap(role){
   const out=new Map(original);
   out.set(asset,Buffer.from(role.startsWith('shared')?min(src):role==='combined-ordinary'?c.ordinary:c.specialized));
   if(out.has('_lume/copy-code.js'))out.set('_lume/copy-code.js',Buffer.from(min(out.get('_lume/copy-code.js').toString())));
   if(role==='shared-specialized')out.set('_lume/lume.global.js',Buffer.from(shared.specialized));
   if(role.startsWith('combined')){
    const tag='<script defer src="'+item.base+'_lume/lume.global.js"></script>';assert.equal(html.split(tag).length,2);
    out.set('_search/index.html',Buffer.from(html.replace(tag,'')));
   }
   return out;
 }
 const variants=Object.fromEntries(['shared-ordinary','shared-specialized','combined-ordinary','combined-specialized'].map(r=>[r,roleMap(r)]));
 if(item.copy){
  const copySource=original.get('_lume/copy-code.js').toString();
  assert.equal(hash(copySource),'ce543a7fcc28f75f5c6ddcb91fb25bef2c3f328f78ee7ec66523ce0cbf1fe49c');
  const tag='<script defer src="'+item.base+'_lume/lume.global.js"></script>',assetTag='<script defer src="'+item.base+'_lume/copy-code.js"';
  const copyRoutes=[];
  for(const [file,bytes] of original){
   if(!file.endsWith('.html')||!bytes.toString().includes(assetTag))continue;
   const raw=bytes.toString(),doc=new JSDOM(raw).window.document;
   try{
    const scripts=[...doc.querySelectorAll('script')],templates=[...doc.querySelectorAll('template[data-lume-copy-template]')];
    assert.equal(scripts.length,2);assert.equal(scripts[0].getAttribute('src'),item.base+'_lume/lume.global.js');assert.equal(scripts[1].getAttribute('src'),item.base+'_lume/copy-code.js');assert(!doc.querySelector('iframe,object,embed'));
    assert.equal(templates.length,1);const signature=templates[0].outerHTML;
    if(!compiledCopy){const emitted=compileClosedClone(copySource,raw);assert.equal(hash(emitted.code),'f8cd472081492267b1d2896d9128af7bc532dd099439f1ffdee6fabb0767f1f2');compiledCopy=min(emitted.code);copyTemplate=signature;}
    assert.equal(signature,copyTemplate);assert.equal(hash(compiledCopy),'6725c45beb4fe480ef08ab336ca1dd5a0b1e901d28cfab8c6445d89814936e71');
    const messages=JSON.parse(scripts[1].getAttribute('data-copy-messages'));assert.deepEqual(Object.keys(messages).sort(),['codeCopied','copyCode','copyFailed']);assert(Object.values(messages).every(m=>m&&Object.keys(m).sort().join(',')==='dir,lang,text'&&Object.values(m).every(v=>typeof v==='string')));
    copyRoutes.push(file);
   }finally{doc.defaultView.close();}
  }
  assert.equal(copyRoutes.length,12);
  for(const kind of ['ordinary','specialized']){
   // Strongest ordinary split bundles BOTH copy and search separately,
   // not search combined with a still-loaded shared vendor on reading.
   const split=variants['combined-'+kind];
   for(const file of copyRoutes){const raw=split.get(file).toString();assert.equal(raw.split(tag).length,2);split.set(file,Buffer.from(raw.replace(tag,'')));}
   split.set('_lume/copy-code.js',Buffer.from(ordinaryCopy));split.delete('_lume/lume.global.js');
   const v=new Map(split);v.set('_lume/copy-code.js',Buffer.from(compiledCopy));
   // Inline counter still explicitly embeds runtime.
   for(const [file,bytes] of v)if(file.endsWith('.html'))assert(!bytes.toString().includes(tag));
   variants['native-copy-combined-'+kind]=v;
  }
  (receipt.nativeCopyGraphs??=[]).push({site:item.outDir,copyRoutes,copyGeneratedSha:hash(compiledCopy),sharedVendorRemoved:true,searchRetainsRuntime:true,counterInlineRetainsRuntime:true});
 }
 prepared.set(item.outDir,variants);
}
assert.equal(receipt.contracts.length,16);
const sampleConfig=configs.find(x=>x.mount==='root'&&x.mode==='body'&&!x.copy),sample=fs.readFileSync(root+'/'+sampleConfig.outDir+'/_lume/'+sampleConfig.asset,'utf8'),sampleHtml=fs.readFileSync(root+'/'+sampleConfig.outDir+'/_search/index.html','utf8');
for(const [name,src,html] of [
 ['custom focus',sample.replace('preserveScroll:null','preserveFocus:null,preserveScroll:null'),sampleHtml],
 ['scroll active',sample.replace('preserveScroll:null','preserveScroll:true'),sampleHtml],
 ['template option',sample.replace('preserveScroll:null','template:true,preserveScroll:null'),sampleHtml],
 ['nonempty create',sample.replace('create:()=>{}','create:()=>{return ()=>{}}'),sampleHtml],
 ['computed key',sample.replace('key:item=>item.id','key:item=>item[window.key]'),sampleHtml],
 ['dynamic factory',sample.replace('element:()=>rows[next++]','element:()=>document.createElement("li")'),sampleHtml],
 ['cursor escaped',sample.replace('let next=0;','let next=0;window.use(next);'),sampleHtml],
 ['extra row update',sample.replace('row.hidden=item.hidden;','row.hidden=item.hidden;row.textContent="changed";'),sampleHtml],
 ['unknown child topology',sample,sampleHtml.replace('id="search-results"','id="search-results"').replace(/(<ul id="search-results"[^>]*>)/,'$1<!--unproved-->')],
 ['duplicate container',sample,sampleHtml.replace('</main>','<ul id="search-results"></ul></main>')],
]){
 assert(src!==sample||html!==sampleHtml,name);let reason;try{provePermutation(src,html)}catch(e){reason=e.message}assert(reason,name);receipt.negative.push({name,reason});
}
// Independent renamed fixed-row example. It tests only the operator
// contract and guarded lifecycle, not another production app.
const holdHtml='<ul id="board"><li><button>first</button></li><li><button>second</button></li><li><button>third</button></li></ul>';
const holdSrc=`(()=>{const board=document.getElementById('board');const nodes=Array.from(board.children);const owner=Lume.state({parts:[{code:'a',off:false},{code:'b',off:false},{code:'c',off:false}]});let cursor=0;Lume.repeat(board,owner,'parts',{key:p=>p.code,element:()=>nodes[cursor++],create:()=>{},update:(p,el)=>{el.hidden=p.off;},preserveScroll:null});})();`;
const hold=provePermutation(holdSrc,holdHtml,'holdout.js');assert.equal(hold.key,'code');assert.equal(hold.hidden,'off');
const holdOperator=generateOperator(repeatSource,hold);
fs.writeFileSync('permutation.generated.js',operator);
fs.writeFileSync('shared-specialized.js',shared.specialized);
console.log('static proof, invariant, negatives passed');

let item,role,files,traffic=[];
const server=createServer((req,res)=>{
 const pathname=new URL(req.url,'http://localhost').pathname;
 if(pathname==='/holdout.html'){res.writeHead(200,{'content-type':'text/html; charset=utf-8'});res.end('<!doctype html>'+holdHtml);return;}
 if(pathname==='/holdout-runtime.js'){res.writeHead(200,{'content-type':'text/javascript; charset=utf-8'});res.end(holdOperator+'\nexport {adoptPermutation};');return;}
 if(!pathname.startsWith(item.base)){res.writeHead(404).end();return;}
 let name=pathname.slice(item.base.length);if(!name||name.endsWith('/'))name+='index.html';
 const raw=files.get(name);if(!raw){if(name==='favicon.ico'){res.writeHead(204).end();return;}res.writeHead(404).end();return;}
 const mime=name.endsWith('.html')?'text/html; charset=utf-8':name.endsWith('.js')?'text/javascript; charset=utf-8':name.endsWith('.css')?'text/css; charset=utf-8':'text/plain; charset=utf-8';
 const compressed=gzipSync(raw,{level:6});traffic.push({file:name,gzip:compressed.length,raw:raw.length,br4:brotliCompressSync(raw,{params:{[z.BROTLI_PARAM_QUALITY]:4}}).length});
 res.writeHead(200,{'content-type':mime,'content-encoding':'gzip','content-length':compressed.length,'cache-control':'public,max-age=3600'});res.end(compressed);
});
await new Promise(r=>server.listen(0,'127.0.0.1',r));const origin='http://127.0.0.1:'+server.address().port;
const browser=await chromium.launch({executablePath:path.resolve('../browser-shell/chrome-headless-shell-linux64/chrome-headless-shell'),args:['--no-sandbox','--disable-dev-shm-usage']});receipt.browser=browser.version();
const url=r=>origin+item.base+r;
const expected=new Map();
async function context(){
 const ctx=await browser.newContext({viewport:{width:1024,height:800},locale:'en-US'});
 await ctx.addInitScript(()=>{window.__writes=[];Object.defineProperty(navigator,'clipboard',{value:{writeText:async t=>{window.__writes.push(t)}}});window.__persisted=[];addEventListener('pageshow',e=>window.__persisted.push(e.persisted));});
 const p=await ctx.newPage(),errors=[];p.on('pageerror',e=>errors.push(e.message));p.on('console',m=>{if(m.type()==='error'||m.type()==='warning')errors.push(m.text());});p.on('request',r=>{if(!r.url().startsWith(origin))errors.push('External '+r.url())});
 return {ctx,p,errors};
}
async function initializeTrace(p){
 await p.evaluate(()=>{
  const list=document.querySelector('#search-results'),rows=[...list.children];window.__originalRows=rows;
  const ids=new Map(rows.map((el,i)=>[el,i]));window.__traceRecords=[];
  const index=node=>ids.get(node)??null;
  const capture=records=>{for(const r of records)window.__traceRecords.push(r.type==='childList'?['move',[...r.removedNodes].map(index),[...r.addedNodes].map(index)]:['hidden',index(r.target),r.oldValue]);};
  const observer=new MutationObserver(capture);observer.observe(list,{childList:true,subtree:true,attributes:true,attributeFilter:['hidden'],attributeOldValue:true});window.__drainTrace=()=>{capture(observer.takeRecords());return window.__traceRecords.splice(0)};
 });
}
async function snapshot(p,label){
 const x=await p.evaluate(()=>{
  const rows=[...document.querySelector('#search-results').children],original=window.__originalRows;
  const ids=new Map(original.map((r,i)=>[r,i])),active=document.activeElement;
  return {rows:rows.map(row=>[ids.get(row),row.hidden,row.querySelector('a').getAttribute('href')]),identical:rows.length===original.length&&rows.every(r=>ids.has(r)),status:document.querySelector('#search-status').textContent,lang:document.querySelector('#search-status').lang,dir:document.querySelector('#search-status').dir,query:document.querySelector('#search-query').value,focus:active?.closest('li')?ids.get(active.closest('li')):active?.id??'',history:history.state,records:window.__drainTrace()};
 });
 assert(x.identical,label+' row identity lost');
 return {label,hash:hash(JSON.stringify(x)),visible:x.rows.filter(r=>!r[1]).length,focus:x.focus,mutations:x.records.length,moves:x.records.filter(r=>r[0]==='move'&&r[2].length).length,movedFocus:x.records.some(r=>r[0]==='move'&&r[2].includes(x.focus))};
}
async function settle(p){await p.evaluate(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r))));}
async function searchTest(p){
 const input=p.locator('#search-query');await input.waitFor({state:'visible'});
 await p.evaluate(()=>history.replaceState({outside:'retained'},''));await initializeTrace(p);const snapshots=[await snapshot(p,'initial')];
 await input.fill('Release notes');await settle(p);snapshots.push(await snapshot(p,'Release notes'));
 const match=await p.evaluate(()=>[...document.querySelectorAll('#search-results li:not([hidden])')][0]?.querySelector('a')?.getAttribute('href'));
 assert(match,'Real release-note title match required');
 await input.fill('');await settle(p);snapshots.push(await snapshot(p,'reset'));
 await p.evaluate(match=>[...document.querySelectorAll('#search-results a')].find(a=>a.getAttribute('href')===match).focus(),match);
 await p.evaluate(()=>{const e=document.querySelector('#search-query');e.value='Release notes';e.dispatchEvent(new Event('input',{bubbles:true}));});await settle(p);
 const focused=await snapshot(p,'focused reorder');assert.equal(typeof focused.focus,'number');assert(focused.moves>0);assert(focused.movedFocus);assert.equal(await p.evaluate(()=>document.activeElement.getAttribute('href')),match);snapshots.push(focused);
 for(const q of ['RELEASE NOTES ','search','runtime','no-match-134XYZ','é','أَلْف','Release notes']){await input.fill(q);await settle(p);snapshots.push(await snapshot(p,q));}
 // Actual history: typing keeps unrelated state, following from keyboard
 // records filtered query and link; back restores query and result identity/order.
 assert.deepEqual(await p.evaluate(()=>history.state),{outside:'retained'});
 const link=p.locator('#search-results li:not([hidden]) a').first(),href=await link.getAttribute('href');
 const targetSnapshot=await snapshot(p,'before follow');
 await link.focus();await p.keyboard.press('Enter');await p.waitForURL(u=>!u.pathname.endsWith('/_search/'));
 assert(await p.locator('main h1').count()>0);await p.goBack();await input.waitFor({state:'visible'});await settle(p);
 assert.equal(await input.inputValue(),'Release notes');
 assert.equal(await p.evaluate(()=>history.state.outside),'retained');
 assert.equal(await p.evaluate(()=>history.state.lumeDocsSearch.link),href);
 const persisted=await p.evaluate(()=>window.__persisted);
 // Returning may restore the previous document or recreate it. Test the
 // retained order/focus; do not require old JS refs across a fresh document.
 await initializeTrace(p);const back=await snapshot(p,'back restored');
 const backOrder=await p.evaluate(()=>[...document.querySelectorAll('#search-results li')].map(r=>[r.hidden,r.querySelector('a').getAttribute('href')]));
 const backFocus=await p.evaluate(()=>document.activeElement?.getAttribute('href'));
 assert.equal(backFocus,href);
 await p.locator('#search-clear').click();await settle(p);const clear=await snapshot(p,'native clear');
 assert.equal(await input.inputValue(),'');assert.equal(await p.evaluate(()=>document.activeElement.id),'search-query');assert.deepEqual(await p.evaluate(()=>history.state),{outside:'retained'});
 return {snapshots,targetSnapshot,backOrderSha:hash(JSON.stringify(backOrder)),backFocus,backVisible:back.visible,clear,observedPageShowPersisted:persisted};
}
try{
 item=configs[0];role='shared-ordinary';files=prepared.get(item.outDir)[role];
 const hu=await browser.newContext();try{
  const p=await hu.newPage();await p.goto(origin+'/holdout.html');
  const holdResult=await p.evaluate(async()=>{
   const {adoptPermutation}=await import('/holdout-runtime.js');
   const list=document.querySelector('#board'),nodes=[...list.children],a={code:'a',off:false},b={code:'b',off:false},c={code:'c',off:false};let cursor=0,listen,removed=false;
   // Fake immediate subscription isolates the list operator from scheduling;
   // the real application separately uses actual Lume state/watch/batch.
   const owner={parts:[a,b,c],$subscribe(k,fn){listen=fn;fn();return()=>{removed=true;}}};
   const stop=adoptPermutation(list,owner,'parts',{key:p=>p.code,element:()=>nodes[cursor++],create:()=>{},update:(p,el)=>{el.hidden=p.off;},preserveScroll:null});
   nodes[2].querySelector('button').focus();owner.parts=[c,a,{code:'b',off:true}];listen();
   const positive={order:[...list.children].map(x=>nodes.indexOf(x)),focus:document.activeElement.textContent,hidden:nodes[1].hidden,cursor};
   const invalid=[
    ['duplicate',[a,a,c]],['new key',[a,b,{code:'d',off:false}]],['missing',[a,b]],['flag type',[a,b,{code:'c',off:'wrong'}]],
    ['getter',[a,b,{get code(){throw Error('getter executed')},off:false}]]
   ],negatives=[];
   for(const [name,parts] of invalid){const before=list.outerHTML;owner.parts=parts;let error;try{listen()}catch(e){error=e.message}if(!error||list.outerHTML!==before)throw Error(name+' not refused before DOM writes');negatives.push({name,error});}
   const topology=[];
   // Preserve childNodes cardinality while replacing one owned element.
   // The old guard accepted text and comments, then mutated the remaining rows.
   for(const replacement of [document.createTextNode('foreign'),document.createComment('foreign'),document.createElement('div')]){
    const target=nodes[0];target.replaceWith(replacement);
    const before=list.outerHTML,children=[...list.childNodes],observer=new MutationObserver(()=>{});
    observer.observe(list,{attributes:true,childList:true,subtree:true});
    owner.parts=[{code:'b',off:false},{code:'a',off:true},c];
    let error;try{listen()}catch(e){error=e.message}
    const writes=observer.takeRecords().length;observer.disconnect();
    if(!error?.includes('DOM ownership')||list.outerHTML!==before||writes||children.some((n,i)=>list.childNodes[i]!==n))throw Error('replacement not refused before writes: '+replacement.nodeName);
    topology.push({kind:replacement.nodeName,error,writes,childNodes:list.childNodes.length,elements:list.children.length});
    replacement.replaceWith(target);
   }
   owner.parts=[a,b,c];listen();
   const recovered=[...list.children].map(x=>nodes.indexOf(x));
   if(recovered.join(',')!=='0,1,2'||[...list.children].some(el=>el.hidden))throw Error('Valid topology not recovered');
   stop();return {positive,negatives,topology,recovered,unsubscribed:removed,remaining:list.childNodes.length};
  });
  assert.deepEqual(holdResult.positive,{order:[2,0,1],focus:'third',hidden:true,cursor:3});assert.equal(holdResult.remaining,0);assert(holdResult.unsubscribed);assert(holdResult.negatives.every(x=>!x.error.includes('getter executed')));receipt.holdout={contract:hold,...holdResult};
 }finally{await hu.close()}
 for(item of configs){
  for(role of Object.keys(prepared.get(item.outDir))){
   files=prepared.get(item.outDir)[role];
   const {ctx,p,errors}=await context();
   try{
    // Two actual entry paths: copy-enabled starts on Quick start to test
    // whether the shared runtime was already cached; otherwise cold search.
    const steps=[];
    if(item.copy){
     traffic=[];assert.equal((await p.goto(url('guide/install/'))).status(),200);
     await p.locator('.lume-copy-controls button').first().click();await p.waitForFunction(()=>window.__writes.length===1);await p.waitForFunction(()=>document.querySelector('.lume-copy-controls [role=status]')?.textContent==='Copied');
     const copied=await p.evaluate(()=>({text:window.__writes[0],code:document.querySelector('article pre code')?.textContent,controls:document.querySelectorAll('.lume-copy-controls').length,status:document.querySelector('.lume-copy-controls [role=status]').textContent}));
     assert.equal(copied.text,copied.code);assert(copied.controls>0);
     const copyKey=item.outDir+':copy',copyTrace=hash(JSON.stringify(copied));if(expected.has(copyKey))assert.equal(copyTrace,expected.get(copyKey));else expected.set(copyKey,copyTrace);
     if(role.startsWith('native-copy')){assert.equal(await p.evaluate(()=>typeof Lume),'undefined');assert(!traffic.some(a=>a.file==='_lume/lume.global.js'));}
     steps.push({route:'guide/install/',semantic:copyTrace,assets:traffic.slice(),gzip:traffic.reduce((a,b)=>a+b.gzip,0)});
    }
    traffic=[];assert.equal((await p.goto(url('_search/'))).status(),200);await p.locator('#search-query').waitFor({state:'visible'});
    steps.push({route:'_search/',assets:traffic.slice(),gzip:traffic.reduce((a,b)=>a+b.gzip,0)});
    traffic=[];const trace=await searchTest(p);
    steps.push({route:'follow result / back',assets:traffic.slice(),gzip:traffic.reduce((a,b)=>a+b.gzip,0)});
    traffic=[];assert.equal((await p.goto(url('_search/'))).status(),200);await p.locator('#search-query').waitFor({state:'visible'});
    steps.push({route:'_search/ revisit',assets:traffic.slice(),gzip:traffic.reduce((a,b)=>a+b.gzip,0)});assert.equal(steps.at(-1).gzip,0);
    assert.equal(errors.length,0,JSON.stringify(errors));
    const semantic=JSON.stringify({...trace,observedPageShowPersisted:undefined});
    if(expected.has(item.outDir))assert.equal(semantic,expected.get(item.outDir),item.outDir+' '+role);else expected.set(item.outDir,semantic);
    receipt.observed.push({site:item.outDir,role,retainsLume:true,copyStandalone:role.startsWith('native-copy'),trace,steps,gzip:steps.reduce((a,b)=>a+b.gzip,0)});
   }finally{await ctx.close();}
  }
  console.log('actual browser',item.outDir);
 }
 for(const item of configs){
  const rows=receipt.observed.filter(x=>x.site===item.outDir),best=Math.min(...rows.filter(x=>['shared-ordinary','combined-ordinary'].includes(x.role)).map(x=>x.gzip)),specialized=Math.min(...rows.filter(x=>['shared-specialized','combined-specialized'].includes(x.role)).map(x=>x.gzip));
  const searchStep=role=>rows.find(x=>x.role===role).steps.find(x=>x.route==='_search/').gzip;
  const coldOrdinary= Math.min(searchStep('shared-ordinary'),searchStep('combined-ordinary')),coldSpecialized=Math.min(searchStep('shared-specialized'),searchStep('combined-specialized'));
  const gate=item.copy?null:coldOrdinary-coldSpecialized>=1024&&(coldOrdinary-coldSpecialized)/coldOrdinary>=0.05;
  receipt.budget.push({site:item.outDir,bestOrdinary:best,bestSpecialized:specialized,savedGzip:best-specialized,searchStepOrdinary:coldOrdinary,searchStepSpecialized:coldSpecialized,coldSearchGate:gate});
  if(item.copy){
   const noOp=rows.find(x=>x.role==='native-copy-combined-ordinary'),opt=rows.find(x=>x.role==='native-copy-combined-specialized');
   const coldOrdinaryCopy=Math.min(...rows.filter(x=>['shared-ordinary','combined-ordinary'].includes(x.role)).map(x=>x.steps[0].gzip));
   const saved=coldOrdinaryCopy-opt.steps[0].gzip,gate=saved>=1024&&saved/coldOrdinaryCopy>=0.05&&opt.gzip<=best;
   (receipt.mixedBudget??=[]).push({site:item.outDir,bestOrdinary:best,nativeCopyOrdinarySearch:noOp.gzip,nativeCopySpecializedSearch:opt.gzip,savedGzip:best-opt.gzip,coldCopyOrdinary:coldOrdinaryCopy,coldCopySpecialized:opt.steps[0].gzip,coldCopySaved:saved,measuredMixedJourneyGate:gate,searchRetainsRuntime:true});
  }
 }
 // A small actual body-search timing check, not a property-access benchmark.
 // The A/A arm is identical ordinary code, useful for noise calibration.
 item=sampleConfig;receipt.timing=[];
 for(let round=0;round<2;round++)for(role of (round?['aa','combined-specialized','combined-ordinary']:['combined-ordinary','combined-specialized','aa'])){
  files=prepared.get(item.outDir)[role==='aa'?'combined-ordinary':role];
  const {ctx,p,errors}=await context();try{
   await p.goto(url('_search/'));await p.locator('#search-query').waitFor({state:'visible'});
   const cd=await ctx.newCDPSession(p);await cd.send('HeapProfiler.collectGarbage');
   const initial={dom:await cd.send('Memory.getDOMCounters'),heap:await cd.send('Runtime.getHeapUsage')};
   const samples=await p.evaluate(async()=>{
    const input=document.querySelector('#search-query'),samples=[];
    for(let i=0;i<16;i++){
     const query=i%2?'search':'Release notes',want=i%2?43:55,start=performance.now();
     input.value=query;input.dispatchEvent(new Event('input',{bubbles:true}));await Promise.resolve();await Promise.resolve();
     const actual=document.querySelectorAll('#search-results li:not([hidden])').length;if(actual!==want)throw Error('Timing result '+actual);
     const mutate=performance.now()-start;
     await new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r)));
     samples.push({mutate,frameProxy:performance.now()-start});
    }return samples;
   });
   await cd.send('HeapProfiler.collectGarbage');const final={dom:await cd.send('Memory.getDOMCounters'),heap:await cd.send('Runtime.getHeapUsage')};
   assert.equal(errors.length,0,JSON.stringify(errors));receipt.timing.push({round,role,samples,initial,final});
  }finally{await ctx.close();}
 }
 fs.writeFileSync('receipt.json',JSON.stringify(receipt,null,2)+'\n');console.log('PASS',receipt.observed.length,'actual browser contexts');
}finally{await browser.close();await new Promise(r=>server.close(r));}
