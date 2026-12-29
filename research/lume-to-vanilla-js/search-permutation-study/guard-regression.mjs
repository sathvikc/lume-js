import fs from 'node:fs';
import assert from 'node:assert/strict';
import {execFileSync} from 'node:child_process';
import {JSDOM} from 'jsdom';
const baseline=execFileSync('git',['-C','../research-base','show','8fb76ace4263d71af1a1a64238e71c0dce29d6c2:research/lume-to-vanilla-js/search-permutation-study/permutation.generated.js'],{encoding:'utf8'});
const candidate=fs.readFileSync('permutation.generated.js','utf8');
const receipts=[];
for(const [role,source] of [['old',baseline],['fixed',candidate]])for(const type of ['text','comment','element']){
 const d=new JSDOM('<div id="rows"><div>A</div><div>B</div><div>C</div></div>',{runScripts:'outside-only'});
 try{
  const result=d.window.eval(source+'\n'+`(()=>{
   const list=document.querySelector('#rows'),nodes=[...list.children],a={id:'a',hidden:false},b={id:'b',hidden:false},c={id:'c',hidden:false};
   let cursor=0,notify,unsubscribed=false,updates=0;
   const store={items:[a,b,c],$subscribe(k,fn){notify=fn;fn();return()=>{unsubscribed=true}}};
   const stop=adoptPermutation(list,store,'items',{key:p=>p.id,element:()=>nodes[cursor++],create:()=>{},update:(p,n)=>{updates++;n.hidden=p.hidden},preserveScroll:null});
   const replacement=${JSON.stringify(type)}==='text'?document.createTextNode('foreign'):${JSON.stringify(type)}==='comment'?document.createComment('foreign'):document.createElement('div');
   nodes[1].replaceWith(replacement);
   const before=list.outerHTML,children=[...list.childNodes],beforeUpdates=updates;
   const observer=new MutationObserver(()=>{});observer.observe(list,{attributes:true,childList:true,subtree:true});
   store.items=[{id:'b',hidden:true},c,a];let error=null;try{notify()}catch(e){error=e.message}
   const receipt={error,writes:observer.takeRecords().length,updates:updates-beforeUpdates,unchanged:before===list.outerHTML&&children.every((n,i)=>list.childNodes[i]===n)&&list.childNodes.length===children.length};
   observer.disconnect();
   if(receipt.unchanged){replacement.replaceWith(nodes[1]);store.items=[c,b,a];notify();receipt.recovered=[...list.children].map(n=>nodes.indexOf(n)).join(',')==='2,1,0';stop();receipt.cleaned=unsubscribed&&list.childNodes.length===0;}
   return receipt;
  })()`);
  const rejected=!!result.error&&result.writes===0&&result.updates===0&&result.unchanged;
  if(role==='fixed'||type==='element'){assert(rejected);assert(result.recovered);assert(result.cleaned);}
  else assert(!rejected);
  receipts.push({role,type,...result});
 }finally{d.window.close()}
}
console.log(JSON.stringify(receipts,null,2));
