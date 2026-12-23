/**
 * Research-only graph mock. Not a Lume.js implementation or public API.
 * Explicit graph context, shallow source façade, lazy pull + microtask push.
 * Uses Set/Map edges and value snapshots for clarity, not performance.
 */
export function createGraph({onError=error=>console.error(error)}={}) {
 let active=null, computing=0, depth=0, scheduled=false, flushing=false, edges=0;
 const pending=new Set();
 const own=(obj,key)=>Object.prototype.hasOwnProperty.call(obj,key);
 const make=(kind,fn,value)=>({kind,fn,value,initialized:kind==='source',dirty:kind==='computed',failed:false,running:false,disposed:false,deps:new Map(),observers:new Set(),next:null});
 const failIfWriting=()=>{if(computing)throw Error('computed must be pure');};
 const remove=(dep,node)=>{if(dep.observers.delete(node))edges--;};
 function track(dep) {
  if(!active || active.disposed || dep===active || !active.next)return;
  if(!dep.observers.has(active)){dep.observers.add(active);edges++;}
  active.next.set(dep,{value:dep.value,failed:dep.failed});
 }
 function evaluate(node) {
  const previous=active,old=node.deps,next=new Map();
  node.next=next;active=node;
  try {return node.fn();}
  finally {
   active=previous;node.next=null;
   for(const dep of old.keys())if(!next.has(dep)||node.disposed)remove(dep,node);
   if(node.disposed){for(const dep of next.keys())remove(dep,node);node.deps=new Map();}
   else node.deps=next;
  }
 }
 function source(value) {return make('source',null,value);}
 function dirty(node,visited) {
  if(node.disposed || visited.has(node))return;visited.add(node);
  if(node.kind==='effect'){pending.add(node);return;}
  node.dirty=true;for(const observer of [...node.observers])dirty(observer,visited);
 }
 function schedule() {
  if(!pending.size || scheduled || depth || flushing)return;
  scheduled=true;queueMicrotask(flush);
 }
 function write(node,value) {
  failIfWriting();
  if(Object.is(node.value,value))return;
  node.value=value;
  const visited=new Set();for(const observer of [...node.observers])dirty(observer,visited);
  schedule();
 }
 function changed(node) {
  for(const [dep,old] of node.deps){
   try {if(dep.kind==='computed')refresh(dep);}
   catch {return true;}
   if(dep.failed!==old.failed || !Object.is(dep.value,old.value))return true;
  }
  return false;
 }
 function refresh(node) {
  if(node.disposed)throw Error('computed disposed');
  if(node.running)throw Error('computed cycle');
  if(!node.dirty && !node.failed)return;
  node.running=true;
  try {
   if(node.initialized&&!node.failed&&!changed(node)){node.dirty=false;return;}
   computing++;
   try {
    node.value=evaluate(node);node.initialized=true;node.failed=false;node.dirty=false;
   }catch(err){node.failed=true;node.dirty=true;throw err;}
   finally {computing--;}
  }finally{node.running=false;}
 }
 function read(node) {
  try{if(node.kind==='computed')refresh(node);return node.value;}
  finally{track(node);}
 }
 function detach(node) {
  if(node.disposed)return;node.disposed=true;pending.delete(node);
  for(const dep of node.deps.keys())remove(dep,node);
  if(node.next)for(const dep of node.next.keys())remove(dep,node);
  node.deps.clear();
 }
 function state(initial) {
  // Shallow copy; only plain data-property reads/writes are in scope.
  const raw={...initial},nodes=new Map();
  return new Proxy(raw,{
   get(obj,key){
    if(!own(obj,key)&&!active&&!nodes.has(key))return Reflect.get(obj,key);
    let n=nodes.get(key);
    if(!n&&!active)return Reflect.get(obj,key);
    if(!n){n=source(Reflect.get(obj,key));nodes.set(key,n);}
    return read(n);
   },
   set(obj,key,value){
    failIfWriting();const ok=Reflect.set(obj,key,value);
    if(ok && nodes.has(key))write(nodes.get(key),value);
    return ok;
   }
  });
 }
 function cell(value) {
  const n=source(value);
  return {get value(){return read(n);},set value(v){write(n,v);}};
 }
 function computed(fn) {
  const n=make('computed',fn);
  return {get value(){return read(n);},dispose(){detach(n);}};
 }
 function report(error){try{onError(error);}catch{/* proof does not let reporter break unrelated observers */}}
 function flush(){
  scheduled=false;
  if(flushing||depth)return;
  flushing=true;
  try{
   let waves=0;
   while(pending.size){
    if(++waves>100){pending.clear();report(Error('observer cycle limit'));break;}
    const wave=[...pending];pending.clear();
    for(const node of wave){
     if(node.disposed||!changed(node))continue;
     try{evaluate(node);}catch(err){report(err);}
    }
   }
  }finally{flushing=false;}
 }
 function effect(fn){
  const n=make('effect',fn);
  try{evaluate(n);}catch(err){detach(n);throw err;}
  return ()=>detach(n);
 }
 function batch(fn){
  depth++;try{return fn();}finally{depth--;if(!depth)flush();}
 }
 function untrack(fn){const previous=active;active=null;try{return fn();}finally{active=previous;}}
 return {state,cell,computed,effect,batch,untrack,stats:()=>({edges,pending:pending.size})};
}

