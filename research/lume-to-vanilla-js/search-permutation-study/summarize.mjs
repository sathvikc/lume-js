import fs from 'node:fs';
import assert from 'node:assert/strict';
import {gunzipSync} from 'node:zlib';
import {createHash} from 'node:crypto';
const read=f=>{const b=fs.readFileSync(f);return f.endsWith('.gz')?gunzipSync(b):b};
const [final='receipt.json',first='first-receipt.json',preliminary='pre-corrected-mixed-receipt.json']=process.argv.slice(2);
const finalBytes=read(final),firstBytes=read(first),preBytes=read(preliminary);
const x=JSON.parse(finalBytes),a=JSON.parse(firstBytes),b=JSON.parse(preBytes);
const sort=assets=>assets.slice().sort((a,b)=>a.file.localeCompare(b.file));
const compare=(older)=>{
 let unchanged=0,corrected=0,assetOrderDifferences=0;
 for(const r of older.observed){
  const latest=x.observed.find(t=>t.site===r.site&&t.role===r.role);assert(latest);
  assert.deepEqual(r.trace,latest.trace,r.site+' '+r.role+' semantics changed');
  const changedBaseline=r.site.endsWith('-1')&&r.role.startsWith('combined-');
  if(changedBaseline){corrected++;continue;}
  assert.equal(r.gzip,latest.gzip,r.site+' '+r.role+' bytes changed');
  assert.equal(r.steps.length,latest.steps.length);
  for(let i=0;i<r.steps.length;i++){
   const s=r.steps[i],t=latest.steps[i];assert.equal(s.route,t.route);assert.equal(s.gzip,t.gzip);assert.deepEqual(sort(s.assets),sort(t.assets));
   if(JSON.stringify(s.assets)!==JSON.stringify(t.assets))assetOrderDifferences++;
  }
  unchanged++;
 }
 return {contexts:older.observed.length,allSemanticTracesIdentical:true,unchangedBaselineAndAssetSets:unchanged,correctedCopyCombinedBaselines:corrected,parallelAssetOrderDifferences:assetOrderDifferences};
};
const sha=x=>createHash('sha256').update(x).digest('hex');
const out={revision:x.revision,browser:x.browser,receiptSha256:sha(finalBytes),firstReceiptSha256:sha(firstBytes),preliminaryReceiptSha256:sha(preBytes),replayFirst:compare(a),replayPreliminary:compare(b),actualContexts:x.observed.length,rankQueries:x.permutationInvariant.reduce((s,r)=>s+r.queries,0),shared:x.shared,ordinaryCopy:x.ordinaryCopy,
 contracts:x.contracts,permutationInvariant:x.permutationInvariant,negative:x.negative,holdout:x.holdout,nativeCopyGraphs:x.nativeCopyGraphs,budget:x.budget,mixedBudget:x.mixedBudget,
 actualJourneys:x.observed.map(r=>({site:r.site,role:r.role,copyStandalone:r.copyStandalone,retainsLume:r.retainsLume,gzip:r.gzip,steps:r.steps.map(s=>({route:s.route,gzip:s.gzip,assets:s.assets.length})),focusedReorder:r.trace.snapshots.find(s=>s.label==='focused reorder'),persisted:r.trace.observedPageShowPersisted})),timing:x.timing};
console.log(JSON.stringify(out,null,2));
