import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
const read=name=>JSON.parse(readFileSync(new URL('./evidence/'+name+'.json',import.meta.url),'utf8'));
const proof=read('adoption-counter-correctness');
const runs=[read('adoption-counter-measure-run1'),read('adoption-counter-measure-run2')];
const trials=runs.flatMap((r,run)=>r.trials.map(t=>({...t,run})));
const round=n=>Math.round(n*100)/100;
function metric(values){
  const sorted=[...values].sort((a,b)=>a-b),i=Math.floor(sorted.length/2);
  return {median:round(sorted.length%2?sorted[i]:(sorted[i-1]+sorted[i])/2),min:round(sorted[0]),max:round(sorted.at(-1))};
}
const fields={
  coldLoadMs:t=>t.cold.timing.loadMs,warmLoadMs:t=>t.warm.timing.loadMs,
  coldDclMs:t=>t.cold.timing.dclMs,coldResponseMs:t=>t.cold.timing.responseMs,
  separateMs:t=>t.interaction.separateMs,burstMs:t=>t.interaction.burstMs,
  heapBeforeKiB:t=>t.before.usedBytes/1024,heapAfterKiB:t=>t.after.usedBytes/1024,
  nodesBefore:t=>t.before.nodes,nodesAfter:t=>t.after.nodes,listenersBefore:t=>t.before.listeners,listenersAfter:t=>t.after.listeners,
  documentsBefore:t=>t.before.documents,documentsAfter:t=>t.after.documents
};
const result={trials:trials.length,coldNavigations:trials.length,warmNavigations:trials.length,variants:{},paired:{}};
for(const t of trials){
  const variant=t.variant==='aa-control'?'adapted-bundle':t.variant,key={identity:'raw',gzip:'gzip',br:'brotli'}[t.encoding],expected=proof.variants[variant];
  assert.equal(t.cold.actualPayloadBytes,expected.coldTotal[key]);assert.equal(t.cold.httpRequests,3);
  assert.equal(t.warm.actualPayloadBytes,0);assert.equal(t.warm.httpRequests,0);
  for(const nav of [t.cold,t.warm]){
    assert.equal(nav.timing.html.encoded,expected.page[key]);assert.equal(nav.timing.html.decoded,expected.page.raw);
    assert.deepEqual(nav.timing.scripts,[]);
    assert.equal(nav.timing.resources.length,Object.keys(proof.css).length);
    for(const r of nav.timing.resources){
      const css=proof.css[r.path];assert.ok(css);assert.equal(r.encoded,css[key]);assert.equal(r.decoded,css.raw);
    }
  }
}
for(const [variant,sizes] of Object.entries(proof.variants)){
  result.variants[variant]={sizes,measurements:{}};
  for(const [encoding,key,n] of [['identity','raw',16],['gzip','gzip',4],['br','brotli',4]]){
    const rows=trials.filter(t=>t.variant===variant&&t.encoding===encoding&&t.stage==='main');
    assert.equal(rows.length,n);
    result.variants[variant].measurements[encoding]={n,coldActualPayloadBytes:sizes.coldTotal[key],warmActualPayloadBytes:0,
      ...Object.fromEntries(Object.entries(fields).map(([name,get])=>[name,metric(rows.map(get))]))};
  }
}
for(const [stage,base,other] of [['main','shipped','compiled'],['main','original-bundle','compiled'],['main','adapted-bundle','compiled'],['aa','adapted-bundle','aa-control']]){
  const baselines=trials.filter(t=>t.stage===stage&&t.variant===base&&t.encoding==='identity');
  assert.equal(baselines.length,stage==='main'?16:8);
  const output={};
  for(const m of ['coldLoadMs','warmLoadMs','separateMs','burstMs']){
    const get=fields[m],values=baselines.map(t=>{
      const match=trials.find(u=>u.run===t.run&&u.round===t.round&&u.stage===stage&&u.variant===other&&u.encoding==='identity');
      assert.ok(match);return get(match)-get(t);
    });
    output[m]={...metric(values),belowZero:values.filter(x=>x<0).length,n:values.length};
  }
  result.paired[base+' -> '+other]=output;
}
console.log(JSON.stringify(result,null,2));
