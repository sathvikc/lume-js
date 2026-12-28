import fs from 'node:fs';
import path from 'node:path';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {pathToFileURL} from 'node:url';
import {JSDOM} from 'jsdom';
import ts from 'typescript';
import esbuild from 'esbuild';
import {gzipSync,brotliCompressSync,constants as z} from 'node:zlib';
import {compileClosedClone} from '../research-base/research/lume-to-vanilla-js/closed-clone-study/closed-clone-study.mjs';
import {compileDeclarativeScript} from '../research-base/research/lume-to-vanilla-js/compiler/declarative-study.mjs';
export const hash=x=>createHash('sha256').update(x).digest('hex');
export const sizes=x=>({raw:Buffer.byteLength(x),gzip6:gzipSync(x,{level:6}).length,brotli4:brotliCompressSync(x,{params:{[z.BROTLI_PARAM_QUALITY]:4}}).length});
export const root=path.resolve('../docs-exact');
const {default:demo}=await import(pathToFileURL(path.join(root,'site/counter.mjs')));
const {demoFrame,demoPolicy,normalizeTrustedDemo}=await import(pathToFileURL(path.join(root,'src/trusted-demo.js')));
const {searchClient}=await import(pathToFileURL(path.join(root,'src/search.js')));
const runtime=fs.readFileSync(path.join(root,'vendor/lume-js/lume.global.js'),'utf8'),copy=fs.readFileSync(path.join(root,'src/copy-code.js'),'utf8');
assert.equal(hash(runtime),'cef1dc51cdd3d734a318fe86385d5a9f251f0edfd226006c1d211fb551ca2cef');
assert.equal(hash(copy),'ce543a7fcc28f75f5c6ddcb91fb25bef2c3f328f78ee7ec66523ce0cbf1fe49c');
assert(demo.script.startsWith(runtime+'\n'));
const counterTail=demo.script.slice(runtime.length+1),originalDemo=normalizeTrustedDemo(demo);
assert.equal(hash(counterTail),'61f35320f180fd396b20daac6c642bb2c43f2cdedf9ddf8d56fed9cc3fc22cd9');
assert.equal(originalDemo.script,demo.script);
const banner='/*! Lume.js 2.8.0 | MIT License */\n';
const bundle=async(contents,license=false)=>{const result=await esbuild.build({stdin:{contents,resolveDir:process.cwd()},bundle:true,write:false,minify:true,format:'iife',target:'es2020',legalComments:'none',...(license?{banner:{js:banner}}:{}),metafile:true});assert(!Object.values(result.metafile.outputs).some(x=>x.imports.length));return result.outputFiles[0].text;};
const min=x=>esbuild.transformSync(x,{minify:true,target:'es2020',legalComments:'none'}).code;
function noRuntime(x){
 const ast=ts.createSourceFile('generated.js',x,ts.ScriptTarget.ES2020,true,ts.ScriptKind.JS);let forbidden=false;
 const walk=n=>{if(ts.isIdentifier(n)&&['Lume','Proxy','eval','Function'].includes(n.text)||ts.isImportDeclaration(n)||ts.isCallExpression(n)&&n.expression.kind===ts.SyntaxKind.ImportKeyword)forbidden=true;ts.forEachChild(n,walk)};walk(ast);
 if(forbidden||ast.parseDiagnostics.length)throw Error('Explicit residual runtime/import/dynamic code');
}
const knownSources=new Map([['copy-code.js',copy]]);
for(const name of ['search','search-body','search-body-words'])knownSources.set(name+'.js',searchClient(name,false));
const stockPrefix=(names,direct)=>{
 const entries=direct?['lume-js/src/index.js','lume-js/src/addons/index.js','lume-js/src/handlers/index.js']:['lume-js','lume-js/addons','lume-js/handlers'];
 return ['state,batch,bindDom','repeat,watch','on,stringAttr'].map((g,i)=>{const selected=g.split(',').filter(x=>names.includes(x));return selected.length?'import {'+selected.join(',')+'} from '+JSON.stringify(entries[i])+';':''}).join('')+'const Lume={'+names.join(',')+'};\n';
};
const strongest={};
for(const [name,src] of [...knownSources,['counter',counterTail]]){
 const names=name==='counter'?['state','bindDom','on']:name==='copy-code.js'?['state','bindDom','batch','on','stringAttr']:['state','bindDom','batch','repeat','watch','on','stringAttr'];
 const direct=await bundle(stockPrefix(names,true)+src,true),packaged=await bundle(stockPrefix(names,false)+src,true);
 const selected=sizes(direct).gzip6<=sizes(packaged).gzip6?'direct':'package';strongest[name]={code:selected==='direct'?direct:packaged,selected,direct:sizes(direct),package:sizes(packaged)};
}
const counterReadable=compileDeclarativeScript(counterTail,demo.markup);
const counterCode=await bundle(counterReadable);
noRuntime(counterCode);
function withCounter(html,code){
 const replacement=normalizeTrustedDemo({...demo,script:code});
 const oldFrame=demoFrame(originalDemo),oldPolicy=demoPolicy(originalDemo);
 assert.equal(html.split(oldFrame).length,2);assert.equal(html.split(oldPolicy).length,2);
 return html.replace(oldFrame,()=>demoFrame(replacement)).replace(oldPolicy,()=>demoPolicy(replacement));
}
export const matrix=[];
for(const [base,mount] of [['/','root'],['/lume-docs/','sub']]){
 for(const mode of ['off','title','body','words'])for(const copy of [false,true])matrix.push({base,mount,entry:'/',mode,copy,legacy:false,outDir:'dist-plan-'+mount+'-'+mode+'-'+Number(copy)});
 matrix.push({base,mount,entry:'/',mode:'off',copy:true,legacy:true,outDir:'dist-plan-'+mount+'-legacy'});
}
function collect(dir,prefix=''){
 const result=new Map();
 for(const entry of fs.readdirSync(dir,{withFileTypes:true})){
  const name=prefix+entry.name,full=path.join(dir,entry.name);
  if(entry.isSymbolicLink())throw Error('Unknown symlink '+name);
  if(entry.isDirectory())for(const [k,v] of collect(full,name+'/'))result.set(k,v);
  else if(entry.isFile())result.set(name,fs.readFileSync(full));
  else throw Error('Unknown file type '+name);
 }return result;
}
const routeFile=route=>route.replace(/^\//,'')+'index.html';
const fileRoute=file=>file==='404.html'?'/404.html':'/'+file.replace(/index\.html$/,'');
let copyProof;
function href(item,file){return item.base+file;}
function assetPath(item,src){
 if(!src.startsWith(item.base)||src.includes('?')||src.includes('#'))throw Error('External or unknown executable URL '+src);
 const relative=src.slice(item.base.length);
 if(!/^_lume\/[a-z0-9.-]+\.js$/.test(relative))throw Error('Unexpected executable asset '+relative);
 return relative;
}
function runtimeTag(item){return '<script defer src="'+href(item,'_lume/lume.global.js')+'"></script>';}
export function inspect(item,files){
 const manifest=JSON.parse(files.get('manifest.json'));
 if(!Array.isArray(manifest)||manifest.some(x=>typeof x.route!=='string'||!/^\/(?:[A-Za-z0-9_.-]+\/)*$/.test(x.route)||x.route.split('/').some(k=>k==='.'||k==='..'))||new Set(manifest.map(x=>x.route)).size!==manifest.length)throw Error('Unexpected reading manifest graph');
 const expected=new Set([...manifest.map(x=>routeFile(x.route)),'404.html']);
 const searchFile=routeFile(item.entry+'_search/');
 if(item.mode!=='off')expected.add(searchFile);
 const htmlFiles=[...files.keys()].filter(x=>x.endsWith('.html'));
 if(htmlFiles.length!==expected.size||htmlFiles.some(x=>!expected.has(x)))throw Error('Unexpected served HTML route');
 const result={routes:[],runtimeRoutes:[],copyRoutes:[],searchRoutes:[],counterRoutes:[],unknown:[],downloadedSource:[],manifestSha256:hash(files.get('manifest.json')),htmlFiles:htmlFiles.length};
 for(const name of htmlFiles.sort()){
  const raw=files.get(name).toString(),doc=new JSDOM(raw).window.document;
  try{
   const sources=[],route=fileRoute(name),scripts=[...doc.querySelectorAll('script')],frames=[...doc.querySelectorAll('iframe')];
   for(const el of doc.querySelectorAll('*'))for(const a of el.attributes){
    if(/^on/i.test(a.name)||/^(?:href|src|action|formaction|xlink:href)$/.test(a.name)&&/^\s*javascript:/i.test(a.value))throw Error('Unproved executable attribute in '+route);
   }
   if(doc.querySelector('object,embed,link[rel="modulepreload"],link[as="script"],meta[http-equiv="refresh"]'))throw Error('Unproved ambient/navigation edge in '+route);
   for(const s of scripts){
    if(!s.src){
     result.unknown.push({route,kind:'unproved inline script',sha256:hash(s.textContent)});continue;
    }
    const file=assetPath(item,s.getAttribute('src'));if(!files.has(file))throw Error('Missing executable asset '+file);
    if(!s.hasAttribute('defer')||s.hasAttribute('type')||s.hasAttribute('async'))throw Error('Unknown script execution mode');
    const bytes=files.get(file).toString();
    if(file==='_lume/lume.global.js'){if(bytes!==runtime)throw Error('Unknown vendor source');}
    else if(!knownSources.has(path.basename(file))||bytes!==knownSources.get(path.basename(file)))throw Error('Unknown executable source '+file);
    sources.push(file);
   }
   const expectedSearch=item.mode==='title'?'search.js':item.mode==='body'?'search-body.js':'search-body-words.js';
   if([...doc.querySelectorAll('template')].some(t=>!t.hasAttribute('data-lume-copy-template')))throw Error('Unproved inert template in '+route);
   const hasRuntime=sources.includes('_lume/lume.global.js'),hasCopy=sources.includes('_lume/copy-code.js'),hasSearch=sources.some(x=>x.startsWith('_lume/search'));
   if(hasRuntime!==(hasCopy||hasSearch)||hasCopy&&hasSearch||sources.length!==(hasRuntime?2:0)||hasRuntime&&sources[0]!=='_lume/lume.global.js')throw Error('Unproved connected script order '+route);
   if(doc.querySelector('template[data-lume-copy-template]')&&!hasCopy)throw Error('Unknown unbound copy template');
   if(hasCopy){
    if(!item.copy||frames.length||name===searchFile)throw Error('Copy graph mismatch');
    const templates=[...doc.querySelectorAll('template[data-lume-copy-template]')];
    if(templates.length!==1)throw Error('Unknown copy template');
    const signature=templates[0].outerHTML;
    if(!copyProof){const emitted=compileClosedClone(copy,raw);const code=min(emitted.code);noRuntime(code);copyProof={signature,code,readableSha:hash(emitted.code),plan:emitted.plan};}
    if(signature!==copyProof.signature)throw Error('Unproved copy template signature');
    const actual=scripts.find(s=>s.getAttribute('src')===href(item,'_lume/copy-code.js'));
    if(!actual?.hasAttribute('data-copy-messages'))throw Error('Missing copy message data');
    let messages;try{messages=JSON.parse(actual.getAttribute('data-copy-messages'));}catch{throw Error('Invalid copy message data');}
    if(!messages||typeof messages!=='object')throw Error('Invalid copy message data');
    // Compiler's accepted real copy source uses only these primitive strings.
    if(JSON.stringify(Object.keys(messages).sort())!==JSON.stringify(['codeCopied','copyCode','copyFailed'])||
       Object.values(messages).some(m=>!m||JSON.stringify(Object.keys(m).sort())!==JSON.stringify(['dir','lang','text'])||Object.values(m).some(v=>typeof v!=='string')))throw Error('Unproved copy message data');
    result.copyRoutes.push(route);
   }
   if(hasSearch){if(item.mode==='off'||name!==searchFile||sources[1]!=='_lume/'+expectedSearch)throw Error('Search route mismatch');result.searchRoutes.push(route);}
   if(hasRuntime)result.runtimeRoutes.push(route);
   if(frames.length){
    if(frames.length!==1||raw.split(demoFrame(originalDemo)).length!==2||raw.split(demoPolicy(originalDemo)).length!==2)throw Error('Unknown frame or CSP contract');
    const frame=frames[0];if(frame.getAttribute('sandbox')!=='allow-scripts'||frame.hasAttribute('src')||frame.getAttribute('referrerpolicy')!=='no-referrer')throw Error('Unproved frame boundary');
    const child=new JSDOM(frame.getAttribute('srcdoc')).window.document;
    try{const childScripts=[...child.querySelectorAll('script')];if(childScripts.length!==1||childScripts[0].hasAttribute('src')||childScripts[0].textContent!==demo.script)throw Error('Unknown child script graph');}
    finally{child.defaultView.close();}
    result.counterRoutes.push(route);
   }
   result.routes.push({route,sources,frame:frames.length?'pinned-counter':null,htmlSha256:hash(raw)});
  }finally{doc.defaultView.close();}
 }
 if(result.searchRoutes.length!==(item.mode==='off'?0:1)||!item.copy&&result.copyRoutes.length)throw Error('Feature inventory mismatch');
 const referenced=new Set(result.routes.flatMap(r=>r.sources));
 for(const name of files.keys()){
  if(/\.(?:m?js|cjs|wasm)$/i.test(name)&&!referenced.has(name))throw Error('Unknown/orphan executable file '+name);
  if(name.startsWith('_downloads/')&&name.endsWith('/source.txt'))result.downloadedSource.push({path:name,sha256:hash(files.get(name)),bytes:files.get(name).length});
 }
 result.strictEligible=result.unknown.length===0&&result.searchRoutes.length===0;
 result.strictReason=result.unknown.length?'Unproved inline/ambient script':result.searchRoutes.length?'Actual search owner is uncompiled; its shared runtime is required':'Every executable region accepted by pinned compiler rules';
 return result;
}
export function plan(item,original=collect(path.join(root,item.outDir))){
 const graph=inspect(item,original);
 if(graph.unknown.length)return {graph,variants:{original},decision:'strict-refused; no candidate output'};
 function make(role){
  const out=new Map(original);
  const split=role==='ordinary-split'||role==='mixed-copy-study'||role==='strict-generated';
  const counterCompiled=role==='partial-counter'||role==='mixed-copy-study'||role==='strict-generated';
  const copyCompiled=role==='mixed-copy-study'||role==='strict-generated';
  if(role==='strict-generated'&&!graph.strictEligible)throw Error('Strict plan refused before emission');
  for(const route of graph.routes){
   const file=route.route==='/404.html'?'404.html':routeFile(route.route);let text=out.get(file).toString();
   if(route.frame)text=withCounter(text,counterCompiled?counterCode:strongest.counter.code);
   if(route.sources.length&&split){
    // In mixed-copy vs partial counter retain shared runtime for search.
    const copyRoute=route.sources.includes('_lume/copy-code.js');
    if(role==='ordinary-split'||copyRoute&&copyCompiled){
     assert.equal(text.split(runtimeTag(item)).length,2);
     text=text.replace(runtimeTag(item),'');
    }
   }
   out.set(file,Buffer.from(text));
  }
  for(const name of new Set(graph.routes.flatMap(r=>r.sources))){
   if(name.endsWith('lume.global.js'))continue;
   const base=path.basename(name);
   if(base==='copy-code.js'&&copyCompiled)out.set(name,Buffer.from(copyProof.code));
   else if(role==='ordinary-split')out.set(name,Buffer.from(strongest[base].code));
   else out.set(name,Buffer.from(min(knownSources.get(base))));
  }
  if(role==='strict-generated'||role==='ordinary-split')out.delete('_lume/lume.global.js');
  // Authored source downloads and public content are preserved.
  for(const d of graph.downloadedSource)assert.equal(hash(out.get(d.path)),d.sha256);
  if(role==='strict-generated'){
   assert(!out.has('_lume/lume.global.js'));
   // Prove every emitted in-scope executable again: only known generated
   // counter and copy scripts, no unknown external/inline runtime edge.
   for(const name of graph.routes.map(r=>r.route==='/404.html'?'404.html':routeFile(r.route))){
    const d=new JSDOM(out.get(name).toString()).window.document;
    try{
     for(const s of d.querySelectorAll('script')){
      const asset=assetPath(item,s.getAttribute('src')??'');assert.equal(asset,'_lume/copy-code.js');assert.equal(out.get(asset).toString(),copyProof.code);noRuntime(copyProof.code);
     }
     for(const f of d.querySelectorAll('iframe')){
      const child=new JSDOM(f.getAttribute('srcdoc')).window.document;
      try{const s=child.querySelectorAll('script');assert.equal(s.length,1);assert.equal(s[0].textContent,counterCode);noRuntime(counterCode);}finally{child.defaultView.close();}
     }
    }finally{d.defaultView.close();}
   }
  }
  return out;
 }
 const variants={original,'ordinary-shared':make('ordinary-shared'),'ordinary-split':make('ordinary-split')};
 if(graph.strictEligible)variants['strict-generated']=make('strict-generated');
 else{
  variants['partial-counter']=make('partial-counter');
  if(graph.copyRoutes.length)variants['mixed-copy-study']=make('mixed-copy-study');
 }
 return {graph,variants,decision:graph.strictEligible?'strict executable graph admitted; no Lume runtime loads or implementation':'strict-refused; partial outputs visibly retained runtime'};
}
export const artifacts=()=>({counter:{original:sizes(demo.script),sourceSha256:hash(counterTail),generated:sizes(counterCode),generatedSha256:hash(counterCode),ordinary:(({code,...r})=>r)(strongest.counter)},copy:copyProof?{generated:sizes(copyProof.code),generatedSha256:hash(copyProof.code),readableSha256:copyProof.readableSha,ordinary:(({code,...r})=>r)(strongest['copy-code.js'])}:null,search:Object.fromEntries([...knownSources.keys()].filter(k=>k.startsWith('search')).map(k=>[k,(({code,...r})=>r)(strongest[k])]))});

export const exampleOutputs=()=>({counterReadable,counterCode,copyCode:copyProof.code});
