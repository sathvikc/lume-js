import { state, effect, batch } from 'lume-js';
import { computed, withPlugins } from 'lume-js/addons';
const settle=()=>new Promise(r=>setTimeout(r,0));
{const raw=state({query:'abc',draft:''});const w=withPlugins(raw,[{name:'noop'}]);let runs=0;effect(()=>{runs++;w.draft=raw.query.toUpperCase()});await settle();const r0=runs;w.draft='my edit';await settle();console.log('c) withPlugins 1 plugin: draft',raw.draft,'extra runs',runs-r0);
 raw.draft='via raw';await settle();console.log('c) edit via raw store:',raw.draft);}
{const s=state({x:1});const seen=[];effect(()=>seen.push(s.x));s.x=2;s.x=1;await settle();console.log('v2 ABA microtask',seen);batch(()=>{s.x=2;s.x=1});console.log('v2 ABA batch',seen);}
{let n=0;const c=state({items:[{quantity:1,price:20}]}),t=state({coupon:0,taxRate:.1});const sub=()=>(n++,c.items.reduce((a,i)=>a+i.quantity*i.price,0));const tot=(s=sub())=>Math.max(0,s-t.coupon)*(1+t.taxRate);const off=effect(()=>void tot());batch(()=>{c.items=[{quantity:2,price:20}];t.coupon=5;const s=sub();return[s,tot(s)]});off();console.log('v2 hoisted-local scans',n);}
