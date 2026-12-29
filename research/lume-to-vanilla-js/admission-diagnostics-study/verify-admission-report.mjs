import fs from 'node:fs';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {gunzipSync} from 'node:zlib';
import {execFileSync} from 'node:child_process';
import demo from '../docs-exact/site/counter.mjs';
import {reportEntry} from './admission-report.mjs';
const sha=s=>createHash('sha256').update(s).digest('hex'),read=p=>fs.readFileSync(p,'utf8');
const research='../research-base/research/lume-to-vanilla-js',site='../docs-exact/dist-perm-root-body-1';
assert.equal(execFileSync('git',['-C','../docs-exact','rev-parse','HEAD'],{encoding:'utf8'}).trim(),'b4a9a137cfdba61e438f6564d6fc5ebfe6cf3027');
const vendor=read('../docs-exact/vendor/lume-js/lume.global.js');
assert.equal(sha(vendor),'cef1dc51cdd3d734a318fe86385d5a9f251f0edfd226006c1d211fb551ca2cef');assert(demo.script.startsWith(vendor+'\n'));
const old=JSON.parse(read(research+'/closed-clone-study/manifest.json')),route=JSON.parse(read(research+'/route-admission-study/summary.json')),guard=JSON.parse(gunzipSync(fs.readFileSync('guard-receipt.json.gz')));
const c=guard.contracts.find(x=>x.site==='dist-perm-root-body-1');
const assumptions={privateOwner:true,verifiedExecutableGraph:true};
const examples=[
 {name:'actual copy',profile:'native-clone',source:read(site+'/_lume/copy-code.js'),html:read(site+'/guide/install/index.html'),sourceName:'copy-code.js',assertions:assumptions,
 proof:{profile:'native-clone',sourceSha256:old.hashes['docs-exact/src/copy-code.js'],htmlSha256:old.hashes['docs-exact/dist-copy-root/guide/install/index.html'],generatedSha256:old.hashes['tools/generated-copy.js'],reference:'closed-clone-study/manifest.json'}},
 {name:'actual isolated counter',profile:'native-declarative',source:demo.script.slice(vendor.length+1),html:demo.markup,sourceName:'counter.js',assertions:assumptions,
 proof:{profile:'native-declarative',sourceSha256:route.artifacts.counter.sourceSha256,htmlSha256:'fe361f02a078520b2ecf0eefd693c350d94a07bf2fca1284ecee0ae12e6f5c89',generatedSha256:sha(read(research+'/route-admission-study/counter.generated.js')),reference:'route-admission-study/counter.generated.js; exact pinned Docs author markup'}},
 {name:'actual search permutation',profile:'retained-permutation',source:read(site+'/_lume/search-body.js'),html:read(site+'/_search/index.html'),sourceName:'search-body.js',assertions:{closedKeys:true,ownedRows:true,documentLifetime:true,verifiedExecutableGraph:true},
 proof:{profile:'retained-permutation',sourceSha256:c.sourceSha256,htmlSha256:c.htmlSha256,generatedSha256:sha(read('permutation.generated.js')),reference:'search-permutation-study/guard-receipt.json.gz'}}
];
const outcomes=[];
function check(name,input,expected){
 const out=reportEntry(input);assert.equal(out.code,expected,name+': '+JSON.stringify(out));assert.equal(out.artifactWritten,false);assert.equal(out.siteRuntimeEliminated,false);outcomes.push({name,...out});return out;
}
for(const e of examples){
 check(e.name,e,'PROOF_IDENTITY_MATCHED');
 check(e.name+' no proof',{...e,proof:undefined},'STATIC_CANDIDATE_UNVERIFIED');
 check(e.name+' missing graph assertion',{...e,assertions:{...e.assertions,verifiedExecutableGraph:false}},'CALLER_CONTRACT_MISSING');
 check(e.name+' same grammar modified source',{...e,source:e.source+'\n// authored change\n'},'PROOF_MISMATCH');
 check(e.name+' wrong output proof',{...e,proof:{...e.proof,generatedSha256:'0'.repeat(64)}},'PROOF_MISMATCH');
}
const [copy,counter,search]=examples;
check('unsupported profile',{...copy,profile:'unknown'},'PROFILE_REQUIRED');
check('malformed source',{...counter,source:'const = 7'},'SYNTAX_INVALID');
check('connected counter',{...counter,source:counter.source+'\nwindow.other=counter;'},'VALIDATION_NOT_ESTABLISHED');
check('reflective copy',{...copy,source:copy.source+'\nwindow["Lume"];'},'VALIDATION_NOT_ESTABLISHED');
check('computed permutation key',{...search,source:search.source.replace('key:item=>item.id','key:item=>item[window.key]')},'VALIDATION_NOT_ESTABLISHED');
check('search lacks closed key assurance',{...search,assertions:{...search.assertions,closedKeys:false}},'CALLER_CONTRACT_MISSING');
const renamed={...counter,sourceName:'independent-meter.js',proof:undefined,source:counter.source.replaceAll('counter','meter').replaceAll('count','ticks'),html:counter.html.replaceAll('count','ticks')};
const renamedResult=check('renamed valid grammar, still no evidence',renamed,'STATIC_CANDIDATE_UNVERIFIED');
const fabricated=check('supplied fingerprints not provenance verification',{...renamed,proof:{profile:renamed.profile,...renamedResult.identity,reference:'unverified caller record'}},'PROOF_IDENTITY_MATCHED');
assert.equal(fabricated.proofTrust,'caller supplied; provenance not verified');
check('inherited assertion is not explicit',{...copy,assertions:Object.create({privateOwner:true,verifiedExecutableGraph:true})},'CALLER_CONTRACT_MISSING');
check('null assertion information',{...copy,assertions:null},'CALLER_CONTRACT_MISSING');
console.log(JSON.stringify(outcomes,null,2));
