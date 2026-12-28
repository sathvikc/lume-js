import fs from 'node:fs';
import assert from 'node:assert/strict';
import {gunzipSync} from 'node:zlib';
import {createHash} from 'node:crypto';
const read=f=>{const b=fs.readFileSync(f);return f.endsWith('.gz')?gunzipSync(b):b};
const [finalFile='receipt.json',firstFile='first-receipt.json']=process.argv.slice(2);
const finalBytes=read(finalFile),firstBytes=read(firstFile),a=JSON.parse(firstBytes),b=JSON.parse(finalBytes);
assert.equal(a.observed.length,b.observed.length);assert.deepEqual(a.artifacts,b.artifacts);
const sort=x=>x.slice().sort((x,y)=>x.file.localeCompare(y.file));
let orderDifferences=0;
for(let i=0;i<a.observed.length;i++){
 const x=a.observed[i],y=b.observed[i];
 for(const k of ['item','role','journey','gzip','raw','br4'])assert.equal(x[k],y[k],k);
 assert.equal(x.steps.length,y.steps.length);
 for(let j=0;j<x.steps.length;j++){
  const s=x.steps[j],t=y.steps[j];
  for(const k of ['route','semantic','gzip','raw','br4'])assert.equal(s[k],t[k],k);
  assert.deepEqual(sort(s.assets),sort(t.assets));if(JSON.stringify(s.assets)!==JSON.stringify(t.assets))orderDifferences++;
 }
}
const sha=x=>createHash('sha256').update(x).digest('hex');
const out={revision:b.revision,browser:b.browser,receiptSha256:sha(finalBytes),firstReceiptSha256:sha(firstBytes),replay:{observedJourneys:b.observed.length,identicalTotals:true,identicalSemanticHashes:true,identicalAssetSets:true,parallelRequestOrderDifferences:orderDifferences},
 graphs:b.graphs.map(x=>({site:x.item.outDir,readingPages:17,htmlRoutes:x.graph.htmlFiles,copyRoutes:x.graph.copyRoutes.length,searchRoutes:x.graph.searchRoutes.length,counterFrames:x.graph.counterRoutes.length,unknownAmbientScripts:x.graph.unknown.length,strictEligible:x.graph.strictEligible,strictReason:x.graph.strictReason,decision:x.decision,variants:x.outputs,downloadedSource:x.graph.downloadedSource})),
 strictMeasuredGate:b.strictMeasuredGate,negative:b.negative,legacy:b.legacy,noJs:b.noJs,artifacts:b.artifacts,
 journeys:b.observed.map(x=>({site:x.item,role:x.role,journey:x.journey,coldGzip:x.steps[0].gzip,totalGzip:x.gzip,totalRaw:x.raw,totalBr4:x.br4,finalRevisitGzip:x.steps.at(-1).gzip}))};
console.log(JSON.stringify(out,null,2));
