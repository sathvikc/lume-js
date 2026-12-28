import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {createHash} from 'node:crypto';
import {execFileSync} from 'node:child_process';
import {gzipSync,brotliCompressSync,constants as z} from 'node:zlib';
import ts from 'typescript';
import esbuild from 'esbuild';
import {compileIsland} from '../compiler/compile.mjs';
import {compileRepeatStudy} from '../compiler/repeat-study.mjs';
import {compileDeclarativeScript} from '../compiler/declarative-study.mjs';
import {compileClosedClone} from '../closed-clone-study/closed-clone-study.mjs';

const [consumers,archives]=process.argv.slice(2);
assert(consumers&&archives,'Usage: node survey.mjs <public clone parent> <npm archives>');
const sha=(x,algorithm='sha256')=>createHash(algorithm).update(x).digest('hex');
const git=(repo,...args)=>execFileSync('git',['-C',repo,...args],{encoding:'utf8'}).trim();
const read=(repo,file)=>fs.readFileSync(path.join(repo,file));
const json=(repo,file)=>JSON.parse(read(repo,file));
const sizes=b=>({raw:b.length,gzip6:gzipSync(b,{level:6}).length,brotli4:brotliCompressSync(b,{params:{[z.BROTLI_PARAM_QUALITY]:4}}).length});
const versions=[
 {repo:'linkedin-zip-puzzle',rev:'0cdb07eec1824edf27e5dd1edcd28e9fd49918fd',lume:'1.0.0',sub:'js',ownerFile:'js/game.js',owners:['gameState'],entry:['js/game.js'],html:'index.html'},
 {repo:'copilot-cost-analyzer',rev:'1a5ca8d024fe32b2098083c2f29260f34a2a287f',lume:'2.2.1',sub:'src/ui',ownerFile:'src/ui/store.js',owners:['store'],entry:['src/ui/app.js','src/ui/store.js'],html:'src/ui/index.html'},
 {repo:'after-bills',rev:'71d40b3905171883a3af650b4831da0323bcc937',lume:'2.7.0',sub:'src/js',ownerFile:'src/js/state/store.js',owners:['data','ui'],entry:['src/js/ui/toast.js'],html:'index.html'},
];
const apis=new Set(['state','stateFn','bindDom','effect','computed','repeat','watch','persist','createCleanupGroup','batch']);
const compilers=[compileIsland,compileRepeatStudy,compileDeclarativeScript,compileClosedClone];
const results={node:process.version,typescript:ts.version,esbuild:esbuild.version,scope:'Static lexical-owner references and direct call sites; source-only refusals, not runtime or full-app measurements.',apps:[]};

for(const app of versions){
 const repo=path.resolve(consumers,app.repo);
 assert.equal(git(repo,'rev-parse','HEAD'),app.rev);
 assert.equal(git(repo,'status','--porcelain'),'','Consumer checkout must be clean');
 const files=git(repo,'ls-files',app.sub).split('\n').filter(f=>/\.m?js$/.test(f));
 const info={repo:app.repo,revision:app.rev,version:json(repo,'package.json').version,lume:app.lume,authoredFiles:files.length,
   ownerPropertyRefsByFile:{},ownerKeys:{},apiCallSites:{},directLumeImportModules:[],bindings:[],refusals:[],assets:null};
 const html=read(repo,app.html).toString();
 info.htmlSha256=sha(html);
 info.bindings=[...html.matchAll(/\bdata-bind="([^"]+)"/g)].map(x=>x[1]);
 for(const file of files){
  const name=path.join(repo,file),source=read(repo,file).toString();
  const opts={allowJs:true,noLib:true,noResolve:true};
  const host=ts.createCompilerHost(opts),ast=ts.createSourceFile(name,source,ts.ScriptTarget.Latest,true,ts.ScriptKind.JS);
  host.getSourceFile=f=>f===name?ast:undefined;
  const checker=ts.createProgram([name],opts,host).getTypeChecker();
  const ownerSymbols=new Map(),nodes=[];
  const walk=n=>{nodes.push(n);ts.forEachChild(n,walk)};walk(ast);
  for(const n of nodes){
   if(ts.isImportDeclaration(n)&&ts.isStringLiteral(n.moduleSpecifier)){
    if(/^lume-js(?:\/|$)/.test(n.moduleSpecifier.text))info.directLumeImportModules.push(file);
    if(/(?:^|\/)store\.js$/.test(n.moduleSpecifier.text)&&ts.isNamedImports(n.importClause?.namedBindings)){
     for(const spec of n.importClause.namedBindings.elements){
      const orig=(spec.propertyName??spec.name).text;
      if(app.owners.includes(orig))ownerSymbols.set(checker.getSymbolAtLocation(spec.name),orig);
     }
    }
   }
   if(file===app.ownerFile&&ts.isVariableDeclaration(n)&&ts.isIdentifier(n.name)&&app.owners.includes(n.name.text))
    ownerSymbols.set(checker.getSymbolAtLocation(n.name),n.name.text);
  }
  ownerSymbols.delete(undefined);
  const local={};
  for(const n of nodes){
   if(ts.isCallExpression(n)&&ts.isIdentifier(n.expression)&&apis.has(n.expression.text)){
    const key=n.expression.text;info.apiCallSites[key]=(info.apiCallSites[key]??0)+1;
   }
   if(ts.isPropertyAccessExpression(n)&&ts.isIdentifier(n.expression)){
    const owner=ownerSymbols.get(checker.getSymbolAtLocation(n.expression));
    if(!owner)continue;
    local[owner]=(local[owner]??0)+1;
    const keys=info.ownerKeys[owner]??={};keys[n.name.text]=(keys[n.name.text]??0)+1;
   }
  }
  if(Object.keys(local).length)info.ownerPropertyRefsByFile[file]=local;
 }
 info.directLumeImportModules=[...new Set(info.directLumeImportModules)];
 info.ownerKeys=Object.fromEntries(Object.entries(info.ownerKeys).map(([owner,keys])=>[owner,{
   distinct:Object.keys(keys).length,references:Object.values(keys).reduce((a,b)=>a+b,0),
   top:Object.entries(keys).sort((a,b)=>b[1]-a[1]).slice(0,8)}]));
 for(const file of app.entry){
  const source=read(repo,file).toString(),attempt={file,sourceSha256:sha(source),results:{}};
  for(const compile of compilers){
   try{compile(source,html);attempt.results[compile.name]='accepted'}catch(e){attempt.results[compile.name]=e.message;}
  }
  info.refusals.push(attempt);
 }
 if(app.repo==='after-bills'){
  const assetNames=[...html.matchAll(/<link rel="modulepreload" href="\.\/(vendor\/lume-js\/2\.7\.0\/[^"]+)"/g)].map(x=>x[1]);
  assert.equal(assetNames.length,6);
  info.assets={kind:'Six exact vendored modulepreload bodies, not measured network',files:assetNames.map(file=>({file,...sizes(read(repo,file)),sha256:sha(read(repo,file))}))};
  info.assets.total=Object.fromEntries(['raw','gzip6','brotli4'].map(k=>[k,info.assets.files.reduce((a,b)=>a+b[k],0)]));
 }else{
  const locked=json(repo,'package-lock.json').packages['node_modules/lume-js'];
  assert.equal(locked.version,app.lume);
  const filename=path.resolve(archives,'lume-js-'+app.lume+'.tgz'),archive=fs.readFileSync(filename);
  assert.equal('sha512-'+createHash('sha512').update(archive).digest('base64'),locked.integrity);
  info.assets={kind:'Exact npm archive identity only; archive size is not browser payload',integrity:locked.integrity,archiveSha256:sha(archive),archiveBytes:archive.length};
  if(app.repo==='copilot-cost-analyzer'){
   const file='package/dist/index.min.mjs',body=execFileSync('tar',['-xOf',filename,file]);
   assert(!ts.preProcessFile(body.toString(),true,true).importedFiles.length,'Expected standalone imported webview runtime file');
   info.assets.webviewRuntime={file,sha256:sha(body),...sizes(body),note:'Exact local webview module body, not measured HTTP or VS Code startup cost'};
  }
 }
 results.apps.push(info);
}
console.log(JSON.stringify(results,null,2));
