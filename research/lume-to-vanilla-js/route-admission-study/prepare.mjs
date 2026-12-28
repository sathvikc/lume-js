import {execFileSync} from 'node:child_process';
import path from 'node:path';
import {pathToFileURL} from 'node:url';
import assert from 'node:assert/strict';
const root=path.resolve('../docs-exact');
assert.equal(execFileSync('git',['-C',root,'rev-parse','HEAD'],{encoding:'utf8'}).trim(),'b4a9a137cfdba61e438f6564d6fc5ebfe6cf3027');
execFileSync('git',['-C',root,'diff','--exit-code','HEAD']);
const {default:config}=await import(pathToFileURL(path.join(root,'lume.config.mjs')));
const {build}=await import(pathToFileURL(path.join(root,'src/index.js')));
export const matrix=[];
for(const [base,mount] of [['/','root'],['/lume-docs/','sub']]){
 for(const [search,mode] of [[false,'off'],[true,'title'],['body','body'],['body-words','words']])for(const copy of [false,true]){
  // Keep the exact docs content, navigation, authored demo and downloads.
  // Only documented configuration flags/base and scratch outDir vary.
  matrix.push({base,mount,search,mode,copy,legacy:false,outDir:'dist-plan-'+mount+'-'+mode+'-'+Number(copy)});
 }
 // A real supported legacy SPA recovery configuration, not a new fixture.
 matrix.push({base,mount,search:false,mode:'off',copy:true,legacy:true,outDir:'dist-plan-'+mount+'-legacy'});
}
for(const item of matrix){
 const cfg={...config,base:item.base,outDir:item.outDir,search:item.search,theme:{...config.theme,copyCode:item.copy},legacySpa:item.legacy};
 console.log(item.outDir,await build(cfg,root));
}
