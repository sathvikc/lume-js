import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {readFile} from 'node:fs/promises';
import vm from 'node:vm';

// Pass dist/lume.global.js extracted from the official lume-js@2.8.0 tarball.
const runtime=await readFile(process.argv[2]);
assert.equal(createHash('sha256').update(runtime).digest('hex'),'dcb7a24d397438b2361642ac64af7ba053f5d777b2cb567dd34530d7a87f5a85');
async function run(mode){
 const logs=[],ctx=vm.createContext({console:{error:(...args)=>logs.push(args.join(' ')),warn:(...args)=>logs.push(args.join(' '))},queueMicrotask,setTimeout});
 vm.runInContext(runtime.toString(),ctx);
 vm.runInContext(`const store=Lume.state({query:'',items:[]});let calls=0,reads=0;
 store.$subscribe('items',()=>{void store.items;reads++});
 const write=query=>{calls++;Lume.batch(()=>{store.items=[query]})};
 const stop=${mode==='auto'?"Lume.effect(()=>write(store.query))":"Lume.watch(store,'query',write)"};
 store.query='value';
 queueMicrotask(()=>{globalThis.observed=JSON.stringify({calls,reads,items:store.items});stop()});`,ctx);
 await new Promise(resolve=>setTimeout(resolve,20));
 return {observed:JSON.parse(ctx.observed),logs};
}
const result={auto:await run('auto'),watch:await run('watch')};
assert.deepEqual(result.auto.observed,{calls:200,reads:201,items:['value']});
assert.equal(result.auto.logs.length,2);
assert.ok(result.auto.logs.every(log=>log.includes('Maximum re-runs reached (100)')));
assert.deepEqual(result.watch,{observed:{calls:2,reads:3,items:['value']},logs:[]});
console.log(JSON.stringify(result,null,2));
