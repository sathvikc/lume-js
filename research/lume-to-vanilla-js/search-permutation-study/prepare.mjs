import {execFileSync} from 'node:child_process';
import path from 'node:path';
import {pathToFileURL} from 'node:url';
import assert from 'node:assert/strict';
const root=path.resolve('../docs-exact');
assert.equal(execFileSync('git',['-C',root,'rev-parse','HEAD'],{encoding:'utf8'}).trim(),'b4a9a137cfdba61e438f6564d6fc5ebfe6cf3027');
execFileSync('git',['-C',root,'diff','--exit-code','HEAD']);
const {default:config}=await import(pathToFileURL(path.join(root,'lume.config.mjs')));
const {build}=await import(pathToFileURL(path.join(root,'src/index.js')));
for(const [base,mount] of [['/','root'],['/lume-docs/','sub']]){
 for(const [search,mode] of [[true,'title'],['body','body'],['body-words','words'],['body-words','arabic']]){
  const locale=mode==='arabic'?{lang:'ar',dir:'rtl',messages:{searchCount:'{count} نتائج',searchBodyEmpty:'لا نتائج'}}:{};
  for(const copy of [false,true]){
   const outDir='dist-perm-'+mount+'-'+mode+'-'+Number(copy);
   await build({...config,...locale,base,outDir,search,theme:{...config.theme,copyCode:copy}},root);
  }
 }
}
