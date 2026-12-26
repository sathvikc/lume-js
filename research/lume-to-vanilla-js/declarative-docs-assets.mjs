import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { build } from 'esbuild';
import { prepare as priorPrepare, serve } from './adoption-counter-assets.mjs';
import { compileDeclarativeScript } from './compiler/declarative-study.mjs';
import { size, hash } from './assets.mjs';

export { serve };
export const names=['shipped','original-bundle','compiled-original'];
export async function prepare(docsRoot,packageRoot){
  const docs=resolve(docsRoot),prior=await priorPrepare(docs,packageRoot);
  const {default:counter}=await import(pathToFileURL(resolve(docs,'site/counter.mjs')).href);
  const {demoFrame,demoPolicy,normalizeTrustedDemo}=await import(pathToFileURL(resolve(docs,'src/trusted-demo.js')).href);
  const demo=normalizeTrustedDemo(counter);
  const runtime=readFileSync(resolve(docs,'vendor/lume-js/lume.global.js'),'utf8');
  assert.ok(demo.script.startsWith(runtime+'\n'));
  const authored=demo.script.slice(runtime.length+1);
  assert.equal(hash(authored),prior.receipt.sourceHashes.authored);assert.equal(hash(demo.markup),prior.receipt.sourceHashes.markup);
  const generated=compileDeclarativeScript(authored,demo.markup);
  const built=await build({stdin:{contents:generated},bundle:true,minify:true,format:'iife',target:'es2020',metafile:true,write:false});
  assert.deepEqual(Object.keys(built.metafile.inputs),['<stdin>']);
  assert.deepEqual(Object.values(built.metafile.outputs)[0].imports,[]);
  const script=built.outputFiles[0].text;
  const compiled={...demo,script};
  assert.equal(compiled.markup,demo.markup);
  assert.equal(compiled.stylesheet,demo.stylesheet);
  const route=prior.assets.shipped,frame=demoFrame(demo),policy=demoPolicy(demo);
  assert.equal(route.split(frame).length,2);assert.equal(route.split(policy).length,2);
  const page=route.replace(frame,()=>demoFrame(normalizeTrustedDemo(compiled))).replace(policy,()=>demoPolicy(normalizeTrustedDemo(compiled)));
  const pageSize=size(page),cssSizes=Object.values(prior.css).map(size);
  const totals=Object.fromEntries(['raw','gzip','brotli'].map(k=>[k,pageSize[k]+cssSizes.reduce((n,row)=>n+row[k],0)]));
  const sizes={shipped:prior.sizes.shipped,'original-bundle':prior.sizes['original-bundle'],
    'compiled-original':{script:size(script),scriptSha256:hash(script),page:pageSize,pageSha256:hash(page),coldTotal:totals}};
  const assets={shipped:route,'original-bundle':prior.assets['original-bundle'],'compiled-original':page,'aa-control':prior.assets['original-bundle']};
  return {assets,css:prior.css,sizes,receipt:{docs:prior.receipt.docs,lume:prior.receipt.lume,sourceHashes:prior.receipt.sourceHashes,
    originalMarkupUnchanged:compiled.markup===demo.markup,originalAuthoredSourceUnchanged:true,
    extraction:'Exact authored tail following the independently verified vendored global runtime; no source or served markup edits.',
    selectedOriginal:prior.receipt.selected.original,originalAlternatives:prior.receipt.alternativeSizes.original,
    compiledModule:{...size(generated),sha256:hash(generated)},css:prior.receipt.css,variants:sizes}};
}
