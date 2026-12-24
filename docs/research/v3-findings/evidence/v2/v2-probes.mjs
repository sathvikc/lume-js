import { state, effect, batch } from 'lume-js';
import { computed, withPlugins } from 'lume-js/addons';
const settle=()=>new Promise(r=>setTimeout(r,0));
console.error=()=>{};console.warn=()=>{};
{const s=state({x:1}),d=computed(()=>s.x);let n=0;const cb=()=>n++;const o1=d.subscribe(cb);d.subscribe(cb);o1();o1();n=0;s.x=2;await settle();console.log('a) computed: remaining sub fired',n,'(want 1)');
 const o=d.subscribe(cb);n=0;}
{const s=state({x:1});let n=0;const cb=()=>n++;const o1=s.$subscribe('x',cb);s.$subscribe('x',cb);o1();o1();n=0;s.x=2;await settle();console.log('a-control) $subscribe: fired',n,'(want 1)');}
{const s=state({x:1});let runs=0,h;try{h=effect(()=>{runs++;if(s.x===1)throw Error('init');});}catch(e){}s.x=2;await settle();console.log('b1) auto effect: handle',h,'runs after failed init + write',runs);}
{const s=state({x:1});let runs=0,h;try{h=effect(()=>{runs++;if(runs===1)throw Error('init');},[[s,'x']]);}catch(e){}s.x=2;await settle();await settle();console.log('b2) explicit effect: handle',h,'runs',runs);}
{const s=state({x:1});let n=0,h;try{h=s.$subscribe('x',()=>{n++;if(n===1)throw Error('i')});}catch(e){}s.x=2;await settle();console.log('b3) $subscribe: handle',h,'calls',n);}
{const s=state({x:1}),d=computed(()=>s.x);let n=0,h;try{h=d.subscribe(()=>{n++;if(n===1)throw Error('i')});}catch(e){}s.x=2;await settle();console.log('b4) computed.subscribe: handle',h,'calls',n);}
for(const wrap of [true,false]){const raw=state({query:'a',draft:''});const w=wrap?withPlugins(raw,[]):raw;let runs=0;effect(()=>{runs++;w.draft=raw.query.toUpperCase()});await settle();const r0=runs;w.draft='user edit';await settle();console.log('c)',wrap?'withPlugins':'plain state',"draft after user edit:",JSON.stringify(raw.draft),'extra runs',runs-r0);}
{const o={x:1};const A=state(o);let a=0,b=0;A.$subscribe('x',()=>a++);const B=state(o);B.$subscribe('x',()=>b++);a=b=0;
 let r=0;effect(()=>{r++;void A.x});r=0;
 A.x=2;await settle();console.log('d) write via A: A subs',a,'B subs',b,'A effect',r);a=b=r=0;B.x=3;await settle();console.log('d) write via B: A subs',a,'B subs',b,'A effect',r,'A.x reads',A.x);
 a=b=0;A.$subscribe('x',()=>{});let late=0;A.$subscribe('x',()=>late++);late=0;A.x=4;await settle();console.log('d) A.$subscribe AFTER rewrap, write via A: late sub',late,'| write via B:',(late=0,B.x=5,await settle(),late));}
{const A=state({x:1});let a=0;A.$subscribe('x',()=>a++);const B=state(A);a=0;B.x=2;await settle();const viaB=a;a=0;let l=0;A.$subscribe('x',()=>l++);l=0;A.x=3;await settle();console.log('d2) state(proxy): same proxy?',A===B,'A sub on B write',viaB,'on A write',a,'late A sub on A write',l);}
