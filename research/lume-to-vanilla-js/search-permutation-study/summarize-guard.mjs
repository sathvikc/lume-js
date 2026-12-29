import fs from 'node:fs';
import assert from 'node:assert/strict';
import {gunzipSync} from 'node:zlib';
import {createHash} from 'node:crypto';
const read=file=>JSON.parse(file.endsWith('.gz')?gunzipSync(fs.readFileSync(file)):fs.readFileSync(file));
const old=read('receipt.json.gz'),next=read(process.argv[2]??'guard-receipt.json.gz');
const byName=x=>x.file;
const sort=xs=>xs.slice().sort((a,b)=>byName(a).localeCompare(byName(b)));
const comparable=trace=>({...trace,observedPageShowPersisted:undefined});
assert.equal(old.revision,next.revision);assert.equal(old.browser,next.browser);
assert.deepEqual(old.permutationInvariant,next.permutationInvariant);
assert.deepEqual(old.negative,next.negative);assert.equal(old.observed.length,80);assert.equal(next.observed.length,80);
let ordinary=0,changed=0;const journeys=[];
for(const a of old.observed){
 const b=next.observed.find(r=>r.site===a.site&&r.role===a.role);
 assert(b);assert.deepEqual(comparable(a.trace),comparable(b.trace),a.site+' '+a.role);
 assert.equal(a.steps.length,b.steps.length);
 const optimized=a.role.includes('specialized');
 if(!optimized)assert.equal(a.gzip,b.gzip);
 for(let i=0;i<a.steps.length;i++){
  const x=a.steps[i],y=b.steps[i];assert.equal(x.route,y.route);
  assert.equal(x.semantic,y.semantic);const before=sort(x.assets),after=sort(y.assets);
  assert.deepEqual(before.map(byName),after.map(byName));
  if(!optimized)assert.deepEqual(before,after);
  else for(let j=0;j<before.length;j++){
   const r=before[j],s=after[j];if(JSON.stringify(r)!==JSON.stringify(s)){
    assert(/^_lume\/(?:lume\.global|search.*)\.js$/.test(r.file),'Unexpected changed asset '+r.file);
    changed++;
   }
  }
 }
 if(!optimized)ordinary++;
 journeys.push({site:a.site,role:a.role,before:a.gzip,after:b.gzip,delta:b.gzip-a.gzip});
}
assert(next.holdout.topology.length===3&&next.holdout.topology.every(x=>x.writes===0&&x.error.includes('DOM ownership')));
assert.deepEqual(next.holdout.recovered,[0,1,2]);assert.equal(next.holdout.remaining,0);assert(next.holdout.unsubscribed);
const receiptSha256=createHash('sha256').update(fs.readFileSync(process.argv[2]??'guard-receipt.json.gz')).digest('hex');
console.log(JSON.stringify({revision:next.revision,browser:next.browser,receiptSha256,ordinaryExactContexts:ordinary,matchedSemanticContexts:80,changedSpecializedAssetReceipts:changed,shared:next.shared,contracts:next.contracts.map(c=>({site:c.site,baseline:c.baseline,specialized:c.specialized,ordinarySha256:c.ordinarySha256,specializedSha256:c.specializedSha256})),holdout:next.holdout,mixedBudget:next.mixedBudget,budget:next.budget,journeys,timing:next.timing},null,2));
