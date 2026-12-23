// Runnable candidate contract examples; not upstream library tests.
import assert from 'node:assert/strict';
import { createGraph } from './graph-mock.mjs';
const settle=()=>new Promise(resolve=>setTimeout(resolve,0));
const errors=[],results={};
const use=()=>createGraph({onError:e=>errors.push(e.message)});
function noEdges(g){assert.deepEqual(g.stats(),{edges:0,pending:0});}
{
 const g=use(),s=g.state({x:1});let evaluations=0;
 const twice=g.computed(()=>{evaluations++;return s.x*2;}),plus=g.computed(()=>twice.value+1),seen=[];
 assert.equal(evaluations,0);
 const stop=g.effect(()=>seen.push(plus.value));const twiceSeen=[];const stopTwice=g.effect(()=>twiceSeen.push(twice.value));
 assert.equal(evaluations,1);s.x=5;
 const immediate=[twice.value,plus.value,[...seen]];await settle();
 assert.deepEqual(immediate,[10,11,[3]]);
 assert.deepEqual(seen,[3,11]);
 assert.deepEqual(twiceSeen,[2,10]);
 results.chain={immediate,after:[twice.value,plus.value,[...seen]],twiceSeen,evaluations};
 stopTwice();stop();plus.dispose();twice.dispose();noEdges(g);
}
{
 const g=use(),s=g.state({x:2});let twice;const seen=[];
 const stop=g.effect(()=>{const x=s.x;if(twice)seen.push([x,twice.value]);});
 twice=g.computed(()=>s.x*2);s.x=3;await settle();
 assert.deepEqual(seen,[[3,6]]);
 results.inverseRegistrationMixed=seen;
 stop();twice.dispose();noEdges(g);
}
{
 const g=use(),a=g.state({x:1}),b=g.cell(2),seen=[];
 const stop=g.effect(()=>seen.push(a.x+b.value));
 a.x=2;b.value=3;const immediate=[...seen];await settle();
 assert.deepEqual(seen,[3,5]);
 g.batch(()=>{a.x=4;g.batch(()=>{b.value=5;assert.equal(a.x+b.value,9);});assert.deepEqual(seen,[3,5]);});
 assert.deepEqual(seen,[3,5,9]);
 a.x=999;a.x=4;await settle();assert.deepEqual(seen,[3,5,9]);
 const returned=g.batch(()=>17);assert.equal(returned,17);
 assert.throws(()=>g.batch(()=>{a.x=5;throw Error('batch callback failed');}),/batch callback failed/);
 assert.deepEqual(seen,[3,5,9,10]); // partial commit, no rollback
 a.x=8;stop();await settle();assert.deepEqual(seen,[3,5,9,10]);
 results.transactions={immediate,after:[...seen],nestedReadWasFresh:true,returned,stoppedBeforeFlush:true};
 noEdges(g);
}
{
 const g=use(),s=g.state({x:1}),left=g.computed(()=>s.x*2),right=g.computed(()=>s.x+1),diamond=g.computed(()=>left.value+right.value),seen=[];
 const stop=g.effect(()=>seen.push(diamond.value));
 s.x=3;assert.equal(diamond.value,10);await settle();
 assert.deepEqual(seen,[4,10]);
 results.diamond=seen;
 stop();diamond.dispose();right.dispose();left.dispose();noEdges(g);
}
{
 const g=use(),s=g.cell(1),nodes=[];let prev=s;
 for(let i=0;i<100;i++){const dependency=prev;prev=g.computed(()=>dependency.value+1);nodes.push(prev);}
 const seen=[],stop=g.effect(()=>seen.push(prev.value));s.value=3;
 assert.equal(prev.value,103);await settle();
 assert.deepEqual(seen,[101,103]);results.chain100=seen;
 stop();for(const c of nodes.reverse())c.dispose();noEdges(g);
}
{
 const g=use(),s=g.state({x:1,other:9,pick:true}),seen=[];
 let enabled=true;
 const stop=g.effect(()=>{if(enabled)seen.push(s.pick?s.x:s.other);});
 s.pick=false;await settle();s.x=2;await settle();assert.deepEqual(seen,[1,9]);
 s.other=10;await settle();assert.deepEqual(seen,[1,9,10]);
 enabled=false;s.other=11;await settle();assert.equal(g.stats().edges,0);
 s.other=12;s.pick=true;await settle();assert.deepEqual(seen,[1,9,10]);
 results.dynamicAndZeroRead={seen,afterSweep:g.stats()};
 stop();noEdges(g);
}
{
 const g=use(),s=g.cell(1),parity=g.computed(()=>s.value%2),seen=[];
 const stop=g.effect(()=>seen.push(parity.value));s.value=3;await settle();
 assert.deepEqual(seen,[1]);s.value=4;await settle();assert.deepEqual(seen,[1,0]);
 stop();parity.dispose();noEdges(g);
 const numeric=g.cell(NaN),nums=[];
 const off=g.effect(()=>nums.push(Object.is(numeric.value,-0)?'-0':String(numeric.value)));
 numeric.value=NaN;await settle();numeric.value=0;await settle();numeric.value=-0;await settle();
 assert.deepEqual(nums,['NaN','0','-0']);off();noEdges(g);
 results.equality={parity:seen,numeric:nums};
}
{
 const g=use(),s=g.state({x:1}),seen=[];let initial=0;
 assert.throws(()=>g.effect(()=>{initial++;void s.x;throw Error('setup');}),/setup/);
 assert.equal(g.stats().edges,0);
 const stopA=g.effect(()=>{const x=s.x;if(x===2)throw Error('later');});
 const stopB=g.effect(()=>seen.push(s.x));
 s.x=2;await settle();s.x=3;await settle();
 assert.equal(initial,1);assert.deepEqual(seen,[1,2,3]);
 assert(errors.includes('later'));
 stopB();stopA();noEdges(g);
 results.errorIsolation={initialRuns:initial,unrelatedSeen:seen,reported:[...errors]};
}
{
 const g=use(),s=g.cell(1),dependent=g.computed(()=>{if(s.value===2)throw Error('derived failure');return s.value*2;});
 const seen=[],stop=g.effect(()=>{try{seen.push(dependent.value);}catch{seen.push('error');}});
 s.value=2;assert.throws(()=>dependent.value,/derived failure/);await settle();
 s.value=3;await settle();
 assert.deepEqual(seen,[2,'error',6]);stop();dependent.dispose();noEdges(g);
 let self;self=g.computed(()=>self.value);
 assert.throws(()=>self.value,/cycle/);self.dispose();noEdges(g);
 const bad=g.computed(()=>{s.value++;return s.value;});
 assert.throws(()=>bad.value,/pure/);bad.dispose();noEdges(g);
 results.computedError={seen,cycleRejected:true,writeRejected:true};
}
{
 const g=use(),a=g.cell(1),b=g.cell(1),seen=[];
 const stopA=g.effect(()=>{const x=a.value;if(x===2)b.value=2;});
 const stopB=g.effect(()=>seen.push(a.value+b.value));
 a.value=2;await settle();
 assert.deepEqual(seen,[2,4]);
 stopB();stopA();noEdges(g);
 results.reentrant=seen;
}
{
 const g=use(),cart=g.state({items:[{quantity:1,price:20}]}),settings=g.state({coupon:0,taxRate:0.1});
 const subtotal=g.computed(()=>cart.items.reduce((sum,i)=>sum+i.quantity*i.price,0));
 const total=g.computed(()=>Math.max(0,subtotal.value-settings.coupon)*(1+settings.taxRate));
 const trace=[];const stop=g.effect(()=>trace.push(total.value));
 let inside;g.batch(()=>{cart.items=[{quantity:2,price:20}];settings.coupon=5;inside=[subtotal.value,total.value];});
 const after=[subtotal.value,total.value];await settle();
 assert.deepEqual(inside,[40,38.5]);assert.deepEqual(after,[40,38.5]);assert.deepEqual(trace,[22,38.5]);
 stop();total.dispose();subtotal.dispose();noEdges(g);
 results.cartCandidate={inside,after,trace};
}
{
 const g=use(),rows=g.state({items:[{name:'tea',stock:1},{name:'coffee',stock:0}]}),filter=g.state({query:'',inStock:false});
 const visible=g.computed(()=>rows.items.filter(x=>x.name.includes(filter.query)&&(!filter.inStock||x.stock>0)));
 const count=g.computed(()=>visible.value.length),seen=[],visibleSeen=[];
 const offCount=g.effect(()=>seen.push(count.value)),offVisible=g.effect(()=>visibleSeen.push(visible.value.map(x=>x.name)));
 let inside;g.batch(()=>{rows.items=[...rows.items,{name:'green tea',stock:2}];filter.query='tea';filter.inStock=true;inside=visible.value.map(x=>x.name);});
 await settle();assert.deepEqual(seen,[2]);assert.deepEqual(inside,['tea','green tea']);assert.deepEqual(visibleSeen,[['tea','coffee'],['tea','green tea']]);
 offVisible();offCount();count.dispose();visible.dispose();noEdges(g);
 results.filterCandidate={inside,seen,visibleSeen};
}
{
 const g=use(),s=g.cell(0);let runs=0;
 const stop=g.effect(()=>{runs++;s.value=s.value+1;});
 await settle();
 assert.equal(runs,101);assert(errors.includes('observer cycle limit'));
 stop();noEdges(g);
 results.observerCycle={runs,report:'observer cycle limit'};
}
{
 const g=use(),s=g.cell(1),unused=g.cell(2),seen=[];
 const stop=g.effect(()=>{seen.push([s.value,g.untrack(()=>unused.value)]);});
 unused.value=3;await settle();assert.deepEqual(seen,[[1,2]]);
 s.value=2;await settle();assert.deepEqual(seen,[[1,2],[2,3]]);
 stop();noEdges(g);
 results.untrackedRead=seen;
}
console.log(JSON.stringify({node:process.version,prototype:'research-only value-snapshot graph',results},null,2));
