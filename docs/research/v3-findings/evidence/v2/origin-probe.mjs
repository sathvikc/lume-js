import { pathToFileURL } from 'node:url'
const d=process.argv[2]; const imp=async f=>{try{return await import(pathToFileURL(d+'/'+f))}catch(e){return {err:e.message.slice(0,60)}}}
const tick=()=>new Promise(r=>setTimeout(r,5)); console.error=console.warn=()=>{}
const S=(await imp('src/core/state.js')).state, E=(await imp('src/core/effect.js')).effect
const C=(await imp('src/addons/computed.js')).computed, P=(await imp('src/addons/withPlugins.js')).withPlugins
const t=async(n,f)=>{try{console.log(n.padEnd(34),await f())}catch(e){console.log(n.padEnd(34),'n/a: '+e.message.slice(0,60))}}
await t('1 computed double-unsub (want 1)',async()=>{const s=S({x:1});let n=0;const c=C(()=>s.x),cb=()=>n++;const a=c.subscribe(cb);c.subscribe(cb);a();a();n=0;s.x=2;await tick();return n})
await t('1b $subscribe double-unsub (want 1)',async()=>{const s=S({x:1});let n=0;const cb=()=>n++;const a=s.$subscribe('x',cb);s.$subscribe('x',cb);a();a();n=0;s.x=2;await tick();return n})
await t('2a $subscribe throw stays (want 1)',async()=>{const s=S({x:1});let n=0;try{s.$subscribe('x',()=>{n++;if(n==1)throw Error()})}catch{};s.x=2;await tick();return n})
await t('2b computed.sub throw stays (want 1)',async()=>{const s=S({x:1});const c=C(()=>s.x);let n=0;try{c.subscribe(()=>{n++;if(n==1)throw Error()})}catch{};s.x=2;await tick();return n})
await t('2c effect first throw (want 1)',async()=>{const s=S({x:1});let n=0;try{E(()=>{n++;s.x;if(n==1)throw Error()})}catch{};s.x=2;await tick();return n})
await t('3 plugin draft (want my edit)',async()=>{const p=[{name:'p',onSet:(k,v)=>v}];let raw,w;if(P){raw=S({q:'abc',d:''});w=P(raw,p)}else raw=w=S({q:'abc',d:''},{plugins:p});E(()=>{w.d=raw.q.toUpperCase()});w.d='my edit';await tick();return raw.d})
await t('4 rewrap: A sub sees A write(want 1)',async()=>{const o={x:1};const A=S(o);S(o);let n=0;A.$subscribe('x',()=>n++);n=0;A.x=2;await tick();return n})
