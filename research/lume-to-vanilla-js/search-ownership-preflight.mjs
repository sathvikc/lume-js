// Evidence only: ordinary bundled search and a no-execution upper bound.
// This does not compile or emulate the application's reactive region.
import assert from 'node:assert/strict';
import { readFileSync, existsSync } from 'node:fs';
import { resolve, dirname, basename } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { createHash } from 'node:crypto';
import { createServer } from 'node:http';
import { once } from 'node:events';
import { gzipSync, brotliCompressSync, constants } from 'node:zlib';
import { execFileSync } from 'node:child_process';
import { chromium } from '@playwright/test';
import ts from 'typescript';
import { compileIsland } from './compiler/compile.mjs';
import { compileRepeatStudy } from './compiler/repeat-study.mjs';
import { compileDeclarativeScript } from './compiler/declarative-study.mjs';
const [docsArg,rootArg,subArg,bundlerArg]=process.argv.slice(2);
const docs=resolve(docsArg),repo=resolve(dirname(fileURLToPath(import.meta.url)),'../..');
const read=p=>readFileSync(p,'utf8'),hash=s=>createHash('sha256').update(s).digest('hex');
const ref=execFileSync('git',['-C',docs,'rev-parse','HEAD'],{encoding:'utf8'}).trim();
assert.equal(ref,'adaae20331551069faf343f3fd0d32eb71b5ea49');
const {build,transform,version}=await import(pathToFileURL(resolve(bundlerArg)).href);
assert.equal(version,'0.27.0');
const {searchClient}=await import(pathToFileURL(resolve(docs,'src/search.js')).href);
const runtime=read(resolve(docs,'vendor/lume-js/lume.global.js'));
const provenance=JSON.parse(read(resolve(docs,'vendor/lume-js/provenance.json')));
assert.equal(hash(runtime),provenance.sha256['lume.global.js']);
const compressed=s=>({identity:Buffer.from(s),gzip:gzipSync(s,{level:6}),br:brotliCompressSync(s,{params:{[constants.BROTLI_PARAM_QUALITY]:4}})});
const sizes=s=>Object.fromEntries(Object.entries(compressed(s)).map(([k,v])=>[k,v.length]));
const historicDir=resolve(docs,'benchmark/lume-js-optimization');
const historicalFiles=[...JSON.parse(read(resolve(historicDir,'final-sizes.json'))),...JSON.parse(read(resolve(historicDir,'final-scale-sizes.json')))];
const scripts={};
for(const mode of ['search','search-body','search-body-words'])for(const localized of [false,true]){
  const name=mode+(localized?'-localized':'')+'.js',original=searchClient(mode,localized);
  const expected=historicalFiles.flatMap(r=>Object.entries(r.candidate.js??{})).filter(([path])=>basename(path)===name).map(([,v])=>v.sha);
  for(const sha of expected)assert.equal(hash(original),sha,name);
  const min=(await transform(original,{loader:'js',format:'iife',target:'es2020',minify:true,legalComments:'none'})).code;
  const entry=`import {state,batch,bindDom} from './src/index.js';
import {repeat,watch} from './src/addons/index.js';
import {on,stringAttr} from './src/handlers/index.js';
const Lume={state,batch,bindDom,repeat,watch,on,stringAttr};
${original}`;
  const combined=await build({stdin:{contents:entry,resolveDir:repo},bundle:true,minify:true,format:'iife',target:'es2020',
    legalComments:'none',banner:{js:'/*! Lume.js 2.8.0 (MIT), Lume Docs subset; see accompanying license. */'},write:false,metafile:true});
  assert.deepEqual(Object.values(combined.metafile.outputs)[0].imports,[]);
  scripts[name]={original,min,combined:combined.outputFiles[0].text,matchingHistoricHashes:expected.length};
}
const scriptReceipt=Object.fromEntries(Object.entries(scripts).map(([name,v])=>[name,{matchingHistoricHashes:v.matchingHistoricHashes,
  ...Object.fromEntries(['original','min','combined'].map(k=>[k,{...sizes(v[k]),sha256:hash(v[k])}]))}]));
const routeVariants=['shared-current','shared-minified','combined-ordinary'];
function pageFor(html,base,variant){
  if(variant!=='combined-ordinary')return html;
  const a='<script defer src="'+base+'_lume/lume.global.js"></script>',b='<script defer src="'+base+'_lume/search-body.js"></script>';
  assert.equal(html.split(a).length,2);assert.equal(html.split(b).length,2);
  return html.replace(a,'').replace(b,'<script defer src="'+base+'_lume/search-body-combined.js"></script>');
}
const roots=[{name:'root',path:resolve(rootArg),base:'/'},{name:'subpath',path:resolve(subArg),base:'/lume-docs/'}];
const own=[];
for(const root of roots){
  const html=read(resolve(root.path,'_search/index.html'));
  assert.equal(read(resolve(root.path,'_lume/search-body.js')),scripts['search-body.js'].original);
  assert.equal(read(resolve(root.path,'_lume/lume.global.js')),runtime);
  const cssPaths=[...html.matchAll(/<link rel="stylesheet" href="([^"]+)"/g)].map(m=>m[1]);
  const css=cssPaths.map(p=>read(resolve(root.path,p.slice(root.base.length))));
  const totals=parts=>Object.fromEntries(['identity','gzip','br'].map(k=>[k,parts.reduce((n,s)=>n+sizes(s)[k],0)]));
  const variants=Object.fromEntries(routeVariants.map(v=>[v,{
    htmlSha256:hash(pageFor(html,root.base,v)),
    total:totals([pageFor(html,root.base,v),...css,...(v==='combined-ordinary'?[scripts['search-body.js'].combined]:[runtime,scripts['search-body.js'][v==='shared-current'?'original':'min']])])
  }]));
  const noScripts=html.replaceAll(/<script defer src="[^"]+"><\/script>/g,'');
  const physicallyNoScripts=totals([noScripts,...css]);
  const strongest=routeVariants.slice().sort((a,b)=>variants[a].total.gzip-variants[b].total.gzip)[0];
  const total=variants[strongest].total.gzip,ceiling=total-physicallyNoScripts.gzip;
  own.push({name:root.name,base:root.base,cssPaths,variants,strongest,
    zeroScriptCounterfactual:physicallyNoScripts,optimisticGzipCeiling:ceiling,ceilingPercent:100*ceiling/total});
}
// The committed latest Docs browser receipts are actual measurements, not
// newly replayed large corpora. Derived split projections change app bytes
// only (same known hash, HTML and CSS); combined is script-body-only.
const projected=[];
function project(file,mode,route,warm,payload,encoding){
  const resources=payload.resources,nav=payload.nav;
  const script=resources.find(x=>/\/search(?:-body(?:-words)?)?(?:-localized)?\.js$/.test(x.path));
  const vendor=resources.find(x=>x.path.endsWith('/lume.global.js'));
  assert.ok(script&&vendor);
  const scriptName=basename(script.path), app=scriptReceipt[scriptName];
  assert.equal(script.encodedBodySize,app.original[encoding]);assert.equal(vendor.encodedBodySize,sizes(runtime)[encoding]);
  const served=x=>x.transferSize===0?0:x.encodedBodySize;
  const body=served(nav)+resources.reduce((n,r)=>n+served(r),0);
  const currentScript=served(script)+served(vendor);
  const minScript=(script.transferSize===0?0:app.min[encoding])+served(vendor);
  const split=body-currentScript+minScript;
  const combinedScript=script.transferSize===0&&vendor.transferSize===0?0:app.combined[encoding];
  return {file,mode,route,warm,encoding,actualCurrentBody:body,actualCurrentScriptBody:currentScript,
    projectedMinifiedSplitBody:split,projectedMinifiedSplitScriptBody:minScript,
    combinedOrdinaryScriptBodyProjection:combinedScript,
    fixedMarkupZeroScriptBodyCeiling:minScript,ceilingPercent:split?100*minScript/split:0,
    fullColdGateBytes:Math.max(1024,Math.ceil(split*0.05))};
}
for(const n of ['root-search','sub-search','root-localized','sub-localized']){
  const file='final-transfer-'+n+'.json',data=JSON.parse(read(resolve(historicDir,file)));
  for(const r of data.rows.filter(r=>r.version==='candidate'&&r.encoding==='gzip')){
    projected.push(project(file,n,r.route,false,r.cold,r.encoding));
    projected.push(project(file,n,r.warmRoute,true,r.warm,r.encoding));
  }
}
const scaleFile='final-scale-transfer.json',scale=JSON.parse(read(resolve(historicDir,scaleFile)));
for(const r of scale.rows.filter(r=>r.version==='candidate'&&r.encoding==='gzip')){
  projected.push(project(scaleFile,r.mode,r.entry,r.warm,r.payload,r.encoding));
}
const refusal=(fn,source,markup)=>{try{return {accepted:true,output:hash(fn(source,markup))}}catch(e){return {accepted:false,diagnostic:e.message}}};
const originalMarkup=read(resolve(roots[0].path,'_search/index.html'));
const codeRefs=['src/search-client.js','src/search-navigation.js','src/search.js'];
function audit(fileName){
  const source=read(resolve(docs,fileName)),file=ts.createSourceFile(fileName,source,ts.ScriptTarget.ESNext,true,ts.ScriptKind.JS);
  assert.equal(file.parseDiagnostics.length,0);
  const events=[],line=n=>file.getLineAndCharacterOfPosition(n.getStart(file)).line+1;
  const text=n=>n.getText(file);
  function visit(n){
    if(ts.isCallExpression(n)){
      const callee=text(n.expression);
      if(/^Lume\./.test(callee)||['searchNavigation','rankSearch','addEventListener','input.addEventListener','list.addEventListener','history.replaceState','input.focus','navigation.clear'].includes(callee)){
        const options=callee==='Lume.repeat'||callee==='Lume.bindDom'?n.arguments.at(-1):null;
        events.push({line:line(n),kind:'call',callee,arguments:n.arguments.map(a=>ts.isObjectLiteralExpression(a)?'object literal':ts.isArrowFunction(a)?'arrow callback':text(a).length>100?'expression':text(a)),
          ...(options&&ts.isObjectLiteralExpression(options)?{optionNames:options.properties.map(p=>p.name?.getText(file)??'spread')}: {})});
      }
      if(callee==='Lume.state'&&ts.isObjectLiteralExpression(n.arguments[0]))events.push({line:line(n),kind:'store-initializer',
        fields:n.arguments[0].properties.map(p=>({key:p.name?.getText(file),type:ts.isPropertyAssignment(p)?ts.SyntaxKind[p.initializer.kind]:ts.SyntaxKind[p.kind]}))});
    }
    if(ts.isPropertyAccessExpression(n)&&text(n.expression)==='store'){
      const parent=n.parent,write=ts.isBinaryExpression(parent)&&parent.left===n&&parent.operatorToken.kind===ts.SyntaxKind.EqualsToken;
      events.push({line:line(n),kind:write?'store-write':'store-read',path:n.name.text});
    }
    ts.forEachChild(n,visit);
  }
  visit(file);return {sha256:hash(source),events};
}
const sourceAudit=Object.fromEntries(codeRefs.map(p=>[p,audit(p)]));
const refused=Object.fromEntries([['module',read(resolve(docs,'src/search-client.js'))],['navigation',read(resolve(docs,'src/search-navigation.js'))],['generated',scripts['search-body.js'].original]].map(([name,s])=>[name,{
  ordinary:refusal(compileIsland,s,originalMarkup),repeat:refusal(compileRepeatStudy,s,originalMarkup),declarative:refusal(compileDeclarativeScript,s,originalMarkup)
}]));
assert.ok(Object.values(refused).every(x=>Object.values(x).every(r=>!r.accepted)));

async function serve(root,variant,encoding){
  const requests=[];
  const server=createServer((req,res)=>{
    const pathname=new URL(req.url,'http://127.0.0.1').pathname;
    if(!pathname.startsWith(root.base))return res.writeHead(404).end();
    const local=pathname.slice(root.base.length),page=local.endsWith('/')||local==='',file=resolve(root.path,local+(page?'index.html':''));
    if(!file.startsWith(root.path+'/'))return res.writeHead(404).end();
    let text;
    if(local==='_lume/search-body-combined.js'&&variant==='combined-ordinary')text=scripts['search-body.js'].combined;
    else if(local==='_lume/search-body.js'&&variant==='shared-minified')text=scripts['search-body.js'].min;
    else if(existsSync(file))text=read(file);
    else {requests.push({pathname,status:404});return res.writeHead(404).end();}
    if(local==='_search/')text=pageFor(text,root.base,variant);
    const body=compressed(text)[encoding];
    requests.push({pathname,encoded:body.length,decoded:Buffer.byteLength(text),status:200});
    res.writeHead(200,{'content-type':page?'text/html; charset=utf-8':local.endsWith('.css')?'text/css; charset=utf-8':'text/javascript; charset=utf-8',
      'cache-control':'public, max-age=3600','content-length':body.length,...(encoding==='identity'?{}:{'content-encoding':encoding}),vary:'Accept-Encoding'});
    res.end(body);
  });server.listen(0,'127.0.0.1');await once(server,'listening');
  return {origin:'http://127.0.0.1:'+server.address().port,requests,close:()=>new Promise(resolve=>{server.close(resolve);server.closeAllConnections();})};
}
const browser=await chromium.launch({executablePath:process.env.CHROMIUM,args:['--no-sandbox']});
const actual=[];
try{
 for(const root of roots){
  let baseline;
  for(const variant of routeVariants)for(const encoding of ['identity','gzip','br']){
    const server=await serve(root,variant,encoding);
    const context=await browser.newContext({viewport:{width:375,height:812}}),page=await context.newPage();
    await page.addInitScript(()=>{window.preflightPageshow=[];addEventListener('pageshow',event=>window.preflightPageshow.push({persisted:event.persisted}));});
    const errors=[],outside=[];page.on('pageerror',e=>errors.push(e.message));page.on('console',m=>{if(['warning','error'].includes(m.type()))errors.push(m.text());});
    page.on('request',r=>{if(/^https?:/.test(r.url())&&!r.url().startsWith(server.origin+'/'))outside.push(r.url());});
    try{
      const url=server.origin+root.base+'_search/';
      await page.goto(url,{waitUntil:'load'});
      await page.waitForFunction(()=>!document.querySelector('#search-controls').hidden);
      const cold=server.requests.splice(0);
      const timing=await page.evaluate(()=>{
        const n=performance.getEntriesByType('navigation')[0];
        return {html:{encoded:n.encodedBodySize,decoded:n.decodedBodySize,transfer:n.transferSize},resources:performance.getEntriesByType('resource').map(r=>({path:new URL(r.name).pathname,encoded:r.encodedBodySize,decoded:r.decodedBodySize,transfer:r.transferSize}))};
      });
      const coldBytes=cold.reduce((n,r)=>n+r.encoded,0);
      const expected=own.find(x=>x.name===root.name).variants[variant].total[encoding];
      assert.equal(coldBytes,expected);
      assert.equal(timing.html.encoded,cold.find(r=>r.pathname===root.base+'_search/').encoded);
      for(const r of timing.resources)assert.equal(r.encoded,cold.find(x=>x.pathname===r.path).encoded);
      const trace=[];
      if(encoding==='gzip'){
        await page.evaluate(()=>{window.originalRows=[...document.querySelector('#search-results').children];});
        const snap=async name=>trace.push({name,...await page.evaluate(()=>{
          const rows=[...document.querySelector('#search-results').children],status=document.querySelector('#search-status');
          return {query:document.querySelector('#search-query').value,status:status.textContent,lang:status.lang,dir:status.dir,focus:document.activeElement.id,
            sameNodes:rows.length===window.originalRows.length&&rows.every(r=>window.originalRows.includes(r)),
            results:rows.map(r=>[r.querySelector('a').getAttribute('href'),r.hidden])};
        })});
        await snap('initial');
        for(const query of ['state','STATE ','zzzz-no-result']){await page.locator('#search-query').fill(query);await page.evaluate(()=>Promise.resolve());await snap(query);}
        await page.locator('#search-clear').click();await snap('clear');
        await page.locator('#search-query').fill('search');
        await page.waitForFunction(()=>[...document.querySelector('#search-results').children].some(r=>!r.hidden));
        await snap('search');
        const link=page.locator('#search-results li:not([hidden]) a').first();
        await link.press('Enter');await page.waitForLoadState('load');
        assert.notEqual(page.url(),url);
        await page.goBack();await page.waitForFunction(()=>document.querySelector('#search-query')?.value==='search');
        const restored=await page.evaluate(()=>({query:document.querySelector('#search-query').value,
          status:document.querySelector('#search-status').textContent,active:document.activeElement.tagName,
          results:[...document.querySelector('#search-results').children].map(r=>[r.querySelector('a').getAttribute('href'),r.hidden])}));
        trace.push({name:'back',...restored});
        if(!baseline)baseline=trace;else assert.deepEqual(trace,baseline,root.name+' '+variant);
        assert.ok(trace.filter(x=>Object.hasOwn(x,'sameNodes')).every(x=>x.sameNodes));
      }
      const journey=server.requests.splice(0),pageshow=await page.evaluate(()=>window.preflightPageshow);
      await page.goto('about:blank');await page.goto(url,{waitUntil:'load'});
      await page.waitForFunction(()=>!document.querySelector('#search-controls').hidden);
      const warm=server.requests.splice(0);
      assert.deepEqual(errors,[]);assert.deepEqual(outside,[]);
      actual.push({root:root.name,variant,encoding,cold,resourceTiming:timing,coldBytes,journey,journeyBytes:journey.reduce((n,r)=>n+r.encoded,0),pageshow,warm,warmBytes:warm.reduce((n,r)=>n+r.encoded,0),
        trace:trace.length?{steps:trace.map(t=>{const {results,...rest}=t;return {...rest,resultSha256:hash(JSON.stringify(results)),visible:results.filter(r=>!r[1]).length};})}:null});
    }finally{await context.close();await server.close();}
  }
 }
  const jsOff=[];
  for(const root of roots)for(const variant of routeVariants){
    const server=await serve(root,variant,'gzip');
    const context=await browser.newContext({javaScriptEnabled:false}),page=await context.newPage();
    try{
      await page.goto(server.origin+root.base+'_search/');
      const rows=await page.locator('#search-results li').count(),visible=await page.locator('#search-results li:not([hidden])').count();
      assert.equal(rows,visible);assert.equal(await page.locator('#search-controls').isVisible(),false);
      jsOff.push({root:root.name,variant,rows,visible,controlsHidden:true});
    }finally{await context.close();await server.close();}
  }
  console.log(JSON.stringify({docsRef:ref,version:'0.39.2',browser:browser.version(),node:process.version,bundler:version,sourceAudit,
    runtime:{...sizes(runtime),sha256:hash(runtime)},scriptReceipt,refused,own,actual,jsOff,projected},null,2));
}finally{await browser.close();}
