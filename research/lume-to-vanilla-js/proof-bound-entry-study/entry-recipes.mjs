// Fixture-specific proof reproduction. Not a generic host graph analyzer.
import fs from 'node:fs';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import esbuild from 'esbuild';
import {compileClosedClone} from '../research-base/research/lume-to-vanilla-js/closed-clone-study/closed-clone-study.mjs';
import {compileDeclarativeScript} from '../research-base/research/lume-to-vanilla-js/compiler/declarative-study.mjs';
import demo from '../docs-exact/site/counter.mjs';
import {demoFrame,demoPolicy,normalizeTrustedDemo} from '../docs-exact/src/trusted-demo.js';
export const sha=bytes=>createHash('sha256').update(bytes).digest('hex');
const pinnedVendor='cef1dc51cdd3d734a318fe86385d5a9f251f0edfd226006c1d211fb551ca2cef';
const vendor=fs.readFileSync('../docs-exact/vendor/lume-js/lume.global.js','utf8');assert.equal(sha(vendor),pinnedVendor);
const exact=(source,old,next)=>{assert.equal(source.split(old).length,2);return source.replace(old,()=>next)};
const bundle=async source=>(await esbuild.build({stdin:{contents:source,resolveDir:process.cwd()},bundle:true,write:false,minify:true,format:'iife',target:'es2020',legalComments:'none'})).outputFiles[0].text;
const docFile='guide/install/index.html',searchFile='_search/index.html',counterFile='examples/counter/index.html';
const vendorTag='<script defer src="/_lume/lume.global.js"></script>';
export const generic={
 markup:'<section id="workshop"><h1>Reading meter</h1><output id="level" data-bind="level">1</output><p id="label" data-bind="label">Ready</p><button id="raise" type="button" data-onclick="raise">Raise two</button><button id="clear" type="button" data-onclick="clear">Clear</button></section>',
 source:`const meter=Lume.state({level:1,label:'Ready',raise(){meter.level=meter.level+2;meter.label='Raised';},clear(){meter.level=1;meter.label='Cleared';}});Lume.bindDom(document.querySelector('#workshop'),meter,{handlers:[Lume.on('click')]});`
};
export function genericHost(){return new Map([['index.html',Buffer.from('<!doctype html><html lang="en"><meta charset="utf-8"><title>Reading meter</title>'+generic.markup+'<script>'+vendor+'\n'+generic.source+'</script></html>')]])}
export async function reproduce(id,files){
 const get=p=>{assert(files.has(p),'Missing '+p);return files.get(p).toString('utf8')};
 const patch=new Map();
 if(id==='docs-copy'){
  const raw=get(docFile),source=get('_lume/copy-code.js');assert.equal(sha(get('_lume/lume.global.js')),pinnedVendor);
  const result=compileClosedClone(source,raw).code;assert.equal(sha(result),'f8cd472081492267b1d2896d9128af7bc532dd099439f1ffdee6fabb0767f1f2');
  const emitted=esbuild.transformSync(result,{minify:true,target:'es2020',legalComments:'none'}).code;assert.equal(sha(emitted),'6725c45beb4fe480ef08ab336ca1dd5a0b1e901d28cfab8c6445d89814936e71');
  patch.set(docFile,exact(exact(raw,vendorTag,''),'src="/_lume/copy-code.js"','src="/_lume/entry-proof-copy.js"'));
  patch.set('_lume/entry-proof-copy.js',emitted);
 }else if(id==='docs-counter'){
  const raw=get(counterFile);assert(demo.script.startsWith(vendor+'\n'));
  const tail=demo.script.slice(vendor.length+1);assert.equal(sha(tail),'61f35320f180fd396b20daac6c642bb2c43f2cdedf9ddf8d56fed9cc3fc22cd9');
  const emitted=await bundle(compileDeclarativeScript(tail,demo.markup));assert.equal(sha(emitted),'840325d3209afd240f578ee8422524705526466751fe563711437d9d0d5108e0');
  const old=normalizeTrustedDemo(demo),next=normalizeTrustedDemo({...demo,script:emitted});
  patch.set(counterFile,exact(exact(raw,demoFrame(old),demoFrame(next)),demoPolicy(old),demoPolicy(next)));
 }else if(id==='docs-search'){
  const raw=get(searchFile),source=get('_lume/search-body.js');assert.equal(sha(get('_lume/lume.global.js')),pinnedVendor);
  const {combined}=await import('./build.mjs');
  const emitted=(await combined(source,raw,'body')).specialized;assert.equal(sha(emitted),'d00c0461a97217e2dc1eeca9162e606476368239d6ba764974b4c844e5a0ae98');
  patch.set(searchFile,exact(exact(raw,vendorTag,''),'src="/_lume/search-body.js"','src="/_lume/entry-proof-search.js"'));
  patch.set('_lume/entry-proof-search.js',emitted);
 }else if(id==='renamed-meter'){
  const host=get('index.html');assert.equal(host,genericHost().get('index.html').toString());
  const emitted=compileDeclarativeScript(generic.source,generic.markup);
  patch.set('index.html',exact(host,'<script>'+vendor+'\n'+generic.source+'</script>','<script>'+emitted+'</script>'));
 }else throw Error('No proof recipe');
 return patch;
}
