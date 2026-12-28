import fs from 'node:fs';
import path from 'node:path';
import {createHash} from 'node:crypto';
import {gzipSync,brotliCompressSync,constants as z} from 'node:zlib';
import esbuild from 'esbuild';
import assert from 'node:assert/strict';
import {provePermutation,generateOperator,repeatSource} from './operator.mjs';
export const hash=x=>createHash('sha256').update(x).digest('hex');
export const sizes=x=>({raw:Buffer.byteLength(x),gzip6:gzipSync(x,{level:6}).length,brotli4:brotliCompressSync(x,{params:{[z.BROTLI_PARAM_QUALITY]:4}}).length});
export const root=path.resolve('../docs-exact'),pkg=path.resolve('node_modules/lume-js');
const vendor=fs.readFileSync(root+'/vendor/lume-js/lume.global.js','utf8');
assert.equal(hash(vendor),'cef1dc51cdd3d734a318fe86385d5a9f251f0edfd226006c1d211fb551ca2cef');
const sample=fs.readFileSync(root+'/dist-plan-root-body-0/_lume/search-body.js','utf8'),sampleHtml=fs.readFileSync(root+'/dist-plan-root-body-0/_search/index.html','utf8');
export const contract=provePermutation(sample,sampleHtml),operator=generateOperator(repeatSource,contract);
const globals=[
    "export {state,batch,bindDom} from './src/index.js';",
    "export {repeat,watch} from './src/addons/index.js';",
    "export {on,stringAttr} from './src/handlers/index.js';"
].join('\n');
const opts={bundle:true,format:'iife',globalName:'Lume',target:'es2020',minify:true,legalComments:'none',banner:{js:'/*! Lume.js 2.8.0 (MIT), Lume Docs subset; see accompanying license. */'},write:false,metafile:true};
const compile=async contents=>(await esbuild.build({...opts,stdin:{contents,resolveDir:pkg}}));
const plain=await compile(globals);
assert.equal(plain.outputFiles[0].text,vendor,'Ordinary vendor reproducibility');
const generated=await compile(globals.replace("export {repeat,watch} from './src/addons/index.js';","export {watch} from './src/addons/watch.js';")+'\n'+operator+'\nexport {adoptPermutation as repeat};');
export const shared={ordinary:vendor,specialized:generated.outputFiles[0].text};
assert(!Object.keys(generated.metafile.inputs).some(k=>k.endsWith('/repeat.js')),'Unexpected original repeat input');
export const min=x=>esbuild.transformSync(x,{minify:true,target:'es2020',legalComments:'none'}).code;
export async function combined(src,html,mode){
 const p=provePermutation(src,html);assert.equal(p.key,contract.key);assert.equal(p.hidden,contract.hidden);
 const entry=(direct,optimized)=>{
   const paths=direct?['lume-js/src/index.js','lume-js/src/addons/index.js','lume-js/src/handlers/index.js']:['lume-js','lume-js/addons','lume-js/handlers'];
   return 'import {state,batch,bindDom} from '+JSON.stringify(paths[0])+';import {'+(optimized?'watch':'watch,repeat')+'} from '+JSON.stringify(optimized?'lume-js/src/addons/watch.js':paths[1])+';import {on,stringAttr} from '+JSON.stringify(paths[2])+';'+(optimized?operator:'')+'\nconst Lume={state,batch,bindDom,watch,on,stringAttr,repeat:'+(optimized?'adoptPermutation':'repeat')+'};\n'+src;
 };
 const opt={bundle:true,write:false,minify:true,format:'iife',target:'es2020',legalComments:'none',banner:{js:'/*! Lume.js 2.8.0 | MIT License */'},metafile:true};
 const build=async(d,o)=>await esbuild.build({...opt,stdin:{contents:entry(d,o),resolveDir:process.cwd()}});
 const direct=await build(true,false),packaged=await build(false,false),specialized=await build(true,true);
 assert(!Object.keys(specialized.metafile.inputs).some(k=>k.endsWith('/repeat.js')));
 const directCode=direct.outputFiles[0].text,packageCode=packaged.outputFiles[0].text,specializedCode=specialized.outputFiles[0].text;
 const selected=sizes(directCode).gzip6<=sizes(packageCode).gzip6?'direct':'package';
 return {contract:p,ordinary:selected==='direct'?directCode:packageCode,specialized:specializedCode,baseline:selected,direct:sizes(directCode),package:sizes(packageCode),candidate:sizes(specializedCode)};
}
export const sharedReceipt={ordinary:{...sizes(vendor),sha256:hash(vendor)},specialized:{...sizes(shared.specialized),sha256:hash(shared.specialized)},excludedRepeatSource:hash(repeatSource)};

const copySource=fs.readFileSync(root+'/src/copy-code.js','utf8');
assert.equal(hash(copySource),'ce543a7fcc28f75f5c6ddcb91fb25bef2c3f328f78ee7ec66523ce0cbf1fe49c');
const copyOptions={bundle:true,write:false,minify:true,format:'iife',target:'es2020',legalComments:'none',banner:{js:'/*! Lume.js 2.8.0 | MIT License */'},metafile:true};
const copyBuild=async direct=>(await esbuild.build({...copyOptions,stdin:{resolveDir:process.cwd(),contents:"import {state,batch,bindDom} from "+JSON.stringify(direct?'lume-js/src/index.js':'lume-js')+";import {on,stringAttr} from "+JSON.stringify(direct?'lume-js/src/handlers/index.js':'lume-js/handlers')+";const Lume={state,batch,bindDom,on,stringAttr};\n"+copySource}})).outputFiles[0].text;
const directCopy=await copyBuild(true),packageCopy=await copyBuild(false);
export const ordinaryCopy=sizes(directCopy).gzip6<=sizes(packageCopy).gzip6?directCopy:packageCopy;
export const ordinaryCopyReceipt={selected:ordinaryCopy===directCopy?'direct':'package',direct:sizes(directCopy),package:sizes(packageCopy),sha256:hash(ordinaryCopy)};
