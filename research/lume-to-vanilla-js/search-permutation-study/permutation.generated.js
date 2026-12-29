function stableChainMarkers(positions) {
  const n = positions.length;
  const prev = new Array(n);
  const tails = []; // indices of chain tails, one per chain length
  for (let i = 0; i < n; i++) {
    const v = positions[i];
    if (v < 0) continue;
    let lo = 0;
    let hi = tails.length;
    while (lo < hi) {
      const mid = (lo + hi) >> 1;
      if (positions[tails[mid]] < v) lo = mid + 1;
      else hi = mid;
    }
    prev[i] = lo > 0 ? tails[lo - 1] : -1;
    tails[lo] = i;
  }
  const settled = new Array(n).fill(false);
  let k = tails.length ? tails[tails.length - 1] : -1;
  while (k !== -1) {
    settled[k] = true;
    k = prev[k];
  }
  return settled;
}
function defaultFocusPreservation(container) {
  const activeEl = document.activeElement;
  const shouldRestore = container.contains(activeEl);

  if (!shouldRestore) return null;

  let selectionStart = null;
  let selectionEnd = null;
  let selectionDirection;

  if (activeEl.tagName === 'INPUT' || activeEl.tagName === 'TEXTAREA') {
    selectionStart = activeEl.selectionStart;
    selectionEnd = activeEl.selectionEnd;
    selectionDirection = activeEl.selectionDirection;
  }

  return () => {
    if (document.body.contains(activeEl)) {
      activeEl.focus();
      if (selectionStart !== null && selectionEnd !== null) {
        activeEl.setSelectionRange(selectionStart, selectionEnd, selectionDirection);
      }
    }
  };
}
function adoptPermutation(container,store,arrayKey,options){
 const {key,element,create,update}=options;
 const keyField="id",flagField="hidden";
 const expectedOptions=['key','element','create','update','preserveScroll'];
 if(Object.keys(options).length!==expectedOptions.length||expectedOptions.some(k=>!Object.prototype.hasOwnProperty.call(options,k))||
    options.preserveScroll!==null||[key,element,create,update].some(fn=>typeof fn!=='function')||
    typeof store.$subscribe!=='function'||container.childNodes.length!==container.children.length)
    throw Error('Closed permutation contract mismatch');
 const existing=Array.from(container.children),known=new Set(existing),rows=new Map();
 let initialized=false;
 function validate(items){
   if(!Array.isArray(items)||items.length!==existing.length||
      container.childNodes.length!==known.size||container.children.length!==known.size||
      Array.from(container.children).some(el=>!known.has(el)))
     throw Error('Closed permutation changed cardinality or DOM ownership');
   const keys=[],seen=new Set();
   for(const item of items){
     if(!item||Object.getPrototypeOf(item)!==Object.prototype)throw Error('Closed permutation wants plain row data');
     const id=Object.getOwnPropertyDescriptor(item,keyField),flag=Object.getOwnPropertyDescriptor(item,flagField);
     if(!id||!flag||!Object.prototype.hasOwnProperty.call(id,'value')||!Object.prototype.hasOwnProperty.call(flag,'value')||
        !(typeof id.value==='string'||typeof id.value==='number'&&Number.isFinite(id.value))||typeof flag.value!=='boolean')
       throw Error('Closed permutation wants own primitive key and boolean flag');
     const k=key(item);
     if(k!==id.value||seen.has(k)||initialized&&!rows.has(k))throw Error('Closed permutation unknown or duplicate key');
     seen.add(k);keys.push(k);
   }
   return keys;
 }
 function render(){
   const items=store[arrayKey],keys=validate(items);
   const first=!initialized;
   if(first){
     for(let i=0;i<items.length;i++){
       const el=element();
       if(el!==existing[i])throw Error('Closed permutation unexpected row factory identity');
       rows.set(keys[i],{el});
     }
   }
   const next=[];
   for(let i=0;i<items.length;i++){
     const item=items[i],r=rows.get(keys[i]),el=r.el;
     if(first&&create(item,el,i)!==undefined)throw Error('Closed permutation unexpected create cleanup');
     if(r.item!==item||r.index!==i)update(item,el,i,{isFirstRender:first});
     r.item=item;r.index=i;next.push(el);
   }
   const restore=document.body.contains(container)?defaultFocusPreservation(container):null;
   const old=new Map(Array.from(container.children,(el,i)=>[el,i]));
   const settled=stableChainMarkers(next.map(el=>old.get(el)));
   let anchor=null;
   for(let i=next.length-1;i>=0;i--){
     const el=next[i];
     if(!settled[i])container.insertBefore(el,anchor);
     anchor=el;
   }
   if(restore)restore();
   initialized=true;
 }
 const unsub=store.$subscribe(arrayKey,render);
 return ()=>{
   unsub();
   // This exact no-op-create contract has no row callbacks or extra nodes.
   while(container.firstChild)container.removeChild(container.firstChild);
   rows.clear();
   known.clear();
 };
}
