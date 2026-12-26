import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { resolve, dirname } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { createServer } from 'node:http';
import { once } from 'node:events';
import { build } from 'esbuild';
import { JSDOM } from 'jsdom';
import { gzipSync, brotliCompressSync, constants } from 'node:zlib';
import { compileIsland } from './compiler/compile.mjs';
import { compileRepeatStudy } from './compiler/repeat-study.mjs';
import { hash, size } from './assets.mjs';

const repo=resolve(dirname(fileURLToPath(import.meta.url)),'../..');
export const names=['shipped','original-bundle','adapted-bundle','compiled'];
// Only the two shipped counter actions are recast as explicit listeners.
// Original text, classes, IDs, CSS, aria-live, order and initial value stay.
const adaptedSource=`import { state, bindDom } from 'lume-js';

export function mount(root) {
  const counter=state({count:0});
  const unbind=bindDom(root,counter,{immediate:true});
  const up=root.querySelector('#up');
  const resetButton=root.querySelector('#reset');
  const increment=()=>{counter.count++;};
  const reset=()=>{counter.count=0;};
  up.addEventListener('click',increment);
  resetButton.addEventListener('click',reset);
  return ()=>{
    up.removeEventListener('click',increment);
    resetButton.removeEventListener('click',reset);
    unbind();
  };
}`;
// The original classic script calls bindDom with its default deferred
// readiness; explicit immediate mount is scheduled at that same event.
const boot=`
function start(){mount(document.querySelector('main'));}
if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',start,{once:true});else start();`;
const lifecycleBoot=`
globalThis.studyMount=mount;
globalThis.studyDispose=mount(document.querySelector('main'));`;
async function bundle(source, kind, minify=true, packageRoot=repo) {
  const alias=kind==='source'?{
    'lume-js':resolve(repo,'src/index.js'),'lume-js/handlers':resolve(repo,'src/handlers/index.js')
  }:kind==='package'?{
    'lume-js':resolve(packageRoot,'dist/index.mjs'),'lume-js/handlers':resolve(packageRoot,'dist/handlers.mjs')
  }:{};
  const result=await build({stdin:{contents:source,resolveDir:repo},alias,bundle:true,minify,format:'iife',target:'es2020',metafile:true,write:false});
  const output=Object.values(result.metafile.outputs)[0];
  assert.deepEqual(output.imports,[]);
  if(kind==='compiled')assert.ok(!Object.keys(result.metafile.inputs).some(p=>/src\/core|dist\/shared/.test(p)));
  return result.outputFiles[0].text;
}
function refusal(compile,source,markup){
  try{compile(source,markup);return 'ACCEPTED';}
  catch(e){return e.message;}
}
const totals=rows=>Object.fromEntries(['raw','gzip','brotli'].map(k=>[k,rows.reduce((n,row)=>n+row[k],0)]));
export async function prepare(docsRoot,packageRoot=repo){
  const docs=resolve(docsRoot);
  assert.equal(JSON.parse(readFileSync(resolve(docs,'package.json'),'utf8')).version,'0.39.1');
  const {default:counter}=await import(pathToFileURL(resolve(docs,'site/counter.mjs')).href);
  const {demoFrame,demoPolicy,normalizeTrustedDemo}=await import(pathToFileURL(resolve(docs,'src/trusted-demo.js')).href);
  const demo=normalizeTrustedDemo(counter);
  const runtime=readFileSync(resolve(docs,'vendor/lume-js/lume.global.js'),'utf8');
  assert.ok(demo.script.startsWith(runtime+'\n'));
  assert.equal(runtime,readFileSync(resolve(repo,'dist/lume.global.js'),'utf8'));
  const authored=demo.script.slice(runtime.length+1);
  // Reuse actual authored method bodies verbatim; remove only namespace
  // qualification and use conventional tree-shaken named imports.
  const originalSource="import {state,bindDom} from 'lume-js';\nimport {on} from 'lume-js/handlers';\n"+authored.replaceAll('Lume.','');
  const adaptedMarkup=demo.markup.replace(' data-onclick="increment"','').replace(' data-onclick="reset"','');
  assert.notEqual(adaptedMarkup,demo.markup);
  const wrappedOriginal="import {state,bindDom} from 'lume-js';\nimport {on} from 'lume-js/handlers';\nexport function mount(root){"+authored.replaceAll('Lume.','').replace("document.querySelector('main')","root")+"}";
  const refusals={
    original:refusal(compileIsland,authored,demo.markup),
    originalRepeat:refusal(compileRepeatStudy,authored,demo.markup),
    importAndMountOnly:refusal(compileIsland,wrappedOriginal,demo.markup),
    actualMarkupWithAdaptedSource:refusal(compileIsland,adaptedSource,demo.markup)
  };
  assert.ok(Object.values(refusals).every(x=>x!=='ACCEPTED'));
  const compiledSource=compileIsland(adaptedSource,adaptedMarkup);
  const alternatives={};
  for(const [key,code] of [['original',originalSource],['adapted',adaptedSource+boot]]){
    alternatives[key]={};
    for(const kind of ['source','package']){
      const min=await bundle(code,kind,true,packageRoot);
      alternatives[key][kind]={...size(min),sha256:hash(min),code:min};
    }
  }
  // Select the strongest gzip baseline before any timing run.
  const pick=key=>Object.entries(alternatives[key]).sort((a,b)=>a[1].gzip-b[1].gzip||a[1].raw-b[1].raw)[0];
  const selected={original:pick('original')[0],adapted:pick('adapted')[0]};
  const variants={
    shipped:demo,
    'original-bundle':{...demo,script:pick('original')[1].code},
    'adapted-bundle':{...demo,markup:adaptedMarkup,script:pick('adapted')[1].code},
    compiled:{...demo,markup:adaptedMarkup,script:await bundle(compiledSource+boot,'compiled')}
  };
  const route=readFileSync(resolve(docs,'dist-docs/examples/counter/index.html'),'utf8');
  const replace=variant=>{
    const frame=demoFrame(demo),policy=demoPolicy(demo);
    assert.equal(route.split(frame).length,2);assert.equal(route.split(policy).length,2);
    return route.replace(frame,()=>demoFrame(normalizeTrustedDemo(variant))).replace(policy,()=>demoPolicy(normalizeTrustedDemo(variant)));
  };
  assert.equal(replace(demo),route);
  const doc=new JSDOM(route);
  const cssPaths=[...doc.window.document.querySelectorAll('link[rel="stylesheet"]')].map(n=>n.getAttribute('href'));
  assert.equal(doc.window.document.querySelectorAll('script').length,0);
  doc.window.close();
  const css=Object.fromEntries(cssPaths.map(p=>[p,readFileSync(resolve(docs,'dist-docs',p.slice(1)),'utf8')]));
  const assets={},sizes={};
  for(const [name,v] of Object.entries(variants)){
    assets[name]=replace(v);
    sizes[name]={script:size(v.script),scriptSha256:hash(v.script),page:size(assets[name]),pageSha256:hash(assets[name]),
      coldTotal:totals([size(assets[name]),...Object.values(css).map(size)])};
  }
  for(const [name,kind,code] of [['lifecycle-source',selected.adapted,adaptedSource],['lifecycle-compiled','compiled',compiledSource]]){
    assets[name]=replace({...demo,markup:adaptedMarkup,script:await bundle(code+lifecycleBoot,kind,true,packageRoot)});
  }
  assets['aa-control']=assets['adapted-bundle'];
  const alternativeSizes=Object.fromEntries(Object.entries(alternatives).map(([key,kinds])=>[key,Object.fromEntries(Object.entries(kinds).map(([kind,{code,...rest}])=>[kind,rest]))]));
  return {assets,css,sizes,receipt:{docs:'335ce4dffed6ae5f77e913afd5dbc119f276432b',lume:'2.8.0',
    sourceHashes:{counter:hash(readFileSync(resolve(docs,'site/counter.mjs'),'utf8')),runtime:hash(runtime),authored:hash(authored),markup:hash(demo.markup),stylesheet:hash(demo.stylesheet)},
    originalRefusals:refusals,selected,alternativeSizes,compiledModule:{...size(compiledSource),sha256:hash(compiledSource)},
    adaptedSource,adaptedMarkup,css:Object.fromEntries(Object.entries(css).map(([p,value])=>[p,{...size(value),sha256:hash(value)}])),variants:sizes}};
}
const compressed=(s)=>({identity:Buffer.from(s),gzip:gzipSync(s,{level:9}),br:brotliCompressSync(s,{params:{[constants.BROTLI_PARAM_QUALITY]:11}})});
export async function serve(prepared,encoding='identity'){
  const pages=new Map(Object.entries(prepared.assets).map(([k,v])=>[k,compressed(v)]));
  const css=new Map(Object.entries(prepared.css).map(([k,v])=>[k,compressed(v)]));
  const requests=[];
  const server=createServer((req,res)=>{
    const url=new URL(req.url,'http://127.0.0.1');
    const isPage=url.pathname==='/examples/counter/';
    // A separate loopback origin per encoding keeps actual CSS URLs,
    // static cache keys and page content unchanged.
    const variant=url.searchParams.get('variant'),asset=isPage?pages.get(variant):css.get(url.pathname);
    if(!asset||!asset[encoding]){requests.push({path:req.url,status:404});return res.writeHead(404).end();}
    if(encoding!=='identity'&&!String(req.headers['accept-encoding']).includes(encoding))return res.writeHead(406).end();
    const body=asset[encoding];
    requests.push({path:url.pathname,variant:variant??null,encoding,bytes:body.length,status:200});
    res.writeHead(200,{'content-type':isPage?'text/html; charset=utf-8':'text/css; charset=utf-8',
      'content-length':body.length,'cache-control':'public, max-age=3600',
      ...(encoding==='identity'?{}:{'content-encoding':encoding}),vary:'Accept-Encoding'});
    res.end(req.method==='HEAD'?'':body);
  });
  server.listen(0,'127.0.0.1');await once(server,'listening');
  const origin='http://127.0.0.1:'+server.address().port;
  return {origin,requests,url:variant=>origin+'/examples/counter/?variant='+variant,
    close:()=>new Promise(resolve=>{server.close(resolve);server.closeAllConnections();})};
}
