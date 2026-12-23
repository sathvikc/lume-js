// Exact installed v2 package through consumer-visible ESM entries; explicit runner.
import assert from 'node:assert/strict';
import { state, effect, batch } from 'lume-js';
import { state as stateOnly } from 'lume-js/state';
import { computed } from 'lume-js/addons';
const settle = () => new Promise(resolve => setTimeout(resolve, 0));
const results = {};
assert.equal(state,stateOnly,'root and state entry share implementation');
{
 const s=state({x:1}), twice=computed(()=>s.x*2), plus=computed(()=>twice.value+1), seen=[];
 const stop=effect(()=>seen.push(twice.value));
 s.x=5;
 const immediate=[twice.value,plus.value,[...seen]];
 await settle();
 const after=[twice.value,plus.value,[...seen]];
 assert.deepEqual(immediate,[2,3,[2]]);
 assert.deepEqual(after,[10,3,[2]]);
 results.computedChain={immediate,after};
 stop();plus.dispose();twice.dispose();
}
{
 const s=state({x:2}); let twice; const seen=[];
 const stop=effect(()=>{const x=s.x;if(twice)seen.push([x,twice.value]);});
 twice=computed(()=>s.x*2); s.x=3; await settle();
 assert.deepEqual(seen,[[3,4]]);
 results.mixedSourceDerived=seen;
 stop();twice.dispose();
}
{
 const a=state({x:1}),b=state({x:2}),seen=[];
 const stop=effect(()=>seen.push(a.x+b.x));
 a.x=2;b.x=3;
 const immediate=[...seen];await settle();
 assert.deepEqual(seen,[3,5,5]);
 results.defaultAcrossStores={immediate,after:[...seen]};
 batch(()=>{a.x=4;batch(()=>{b.x=5;});});
 assert.deepEqual(seen,[3,5,5,9]);
 results.nestedExplicitBatch=[...seen];
 let explicit=[]; const stopExplicit=effect(()=>explicit.push(a.x+b.x), [[a,'x'],[b,'x']]);
 batch(()=>{a.x=5;b.x=6;});
 const explicitImmediate=[...explicit];await settle();
 assert.deepEqual(explicitImmediate,[9]);assert.deepEqual(explicit,[9,11]);
 results.explicitDependencyEffect={immediate:explicitImmediate,after:explicit};
 stopExplicit();stop();a.x=9;b.x=9;await settle();
 assert.deepEqual(seen,[3,5,5,9,11]);assert.deepEqual(explicit,[9,11]);
 results.stoppedEffects={auto:[...seen],explicit:[...explicit]};
}
{
 const s=state({x:1}),seen=[];
 const stop=effect(()=>seen.push(s.x)), double=computed(()=>s.x*2); 
 let calls=0;const callback=()=>calls++;
 const off1=double.subscribe(callback),off2=double.subscribe(callback);
 off1();off1();s.x=2;stop();await settle();
 assert.deepEqual(seen,[1]);
 assert.equal(calls,2);
 results.teardown={queuedStop:seen,duplicateCallbackCalls:calls};
 off2();double.dispose();
}
{
 // v2 recipe: mirror a derived value in mutable state to make it trackable.
 const cart=state({items:[{quantity:1,price:20}]}),settings=state({coupon:0,taxRate:0.1});
 const mirror=state({subtotal:0});
 const subtotal=computed(()=>cart.items.reduce((sum,i)=>sum+i.quantity*i.price,0));
 const unsubSubtotal=subtotal.subscribe(value=>{mirror.subtotal=value;});
 const total=computed(()=>Math.max(0,mirror.subtotal-settings.coupon)*(1+settings.taxRate));
 const trace=[];const unsubTotal=total.subscribe(value=>trace.push(value));
 let inside;
 batch(()=>{cart.items=[{quantity:2,price:20}];settings.coupon=5;inside=[subtotal.value,total.value];});
 const postBatch=[subtotal.value,total.value];
 await settle();
 const after=[subtotal.value,total.value];
 assert.equal(after[0],40);assert.equal(after[1],35*1.1);
 results.cartManual={inside,postBatch,after,trace:[...trace]};
 unsubTotal();unsubSubtotal();total.dispose();subtotal.dispose();
}
{
 // Same bridge for a derived filter and dependent visible count across stores.
 const rows=state({items:[{name:'tea',stock:1},{name:'coffee',stock:0}]}),filter=state({query:'',inStock:false});
 const mirror=state({visible:[]});
 const visible=computed(()=>rows.items.filter(x=>x.name.includes(filter.query)&&(!filter.inStock||x.stock>0)));
 const offVisible=visible.subscribe(value=>{mirror.visible=value;});
 const count=computed(()=>mirror.visible.length),seen=[];
 const offCount=count.subscribe(n=>seen.push(n));
 batch(()=>{rows.items=[...rows.items,{name:'green tea',stock:2}];filter.query='tea';filter.inStock=true;});
 await settle();assert.equal(count.value,2);results.filterManual={count:count.value,seen,visible:visible.value.map(x=>x.name)};
 offCount();offVisible();count.dispose();visible.dispose();
}
console.log(JSON.stringify({node:process.version,version:"2.7.0",entry:"lume-js + lume-js/state + lume-js/addons",nativeMicrotask:true,results},null,2));
