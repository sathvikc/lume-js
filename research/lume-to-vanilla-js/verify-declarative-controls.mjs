import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { createHash } from 'node:crypto';
import { createServer } from 'node:http';
import { once } from 'node:events';
import { chromium } from '@playwright/test';
import { compileDeclarativeScript } from './compiler/declarative-study.mjs';
import { hash } from './assets.mjs';
const runtime=readFileSync(new URL('../../dist/lume.global.js',import.meta.url),'utf8');
const src=readFileSync(new URL('./fixtures/declarative/app.js',import.meta.url),'utf8');
const markup=readFileSync(new URL('./fixtures/declarative/island.html',import.meta.url),'utf8');
const generated=compileDeclarativeScript(src,markup);
const pages=new Map();
function add(name,html,script){
  const policy="default-src 'none'; script-src 'sha256-"+createHash('sha256').update(script).digest('base64')+"'; base-uri 'none'; object-src 'none'";
  pages.set('/'+name,{body:'<!doctype html><html lang="en"><head><meta charset="utf-8"></head><body>'+html+'<script>'+script+'</script></body></html>',policy});
}
add('source',markup,runtime+'\n'+src);add('compiled',markup,generated);
const escapedSource=src.replace("'<ready> & data'",String.raw`'\u003c/script>\u003c!--\u003cscript> & text'`);
const escapedOutput=compileDeclarativeScript(escapedSource,markup);
assert.doesNotMatch(escapedOutput,/<\/script|<!--/i);
add('escaped-source',markup,runtime+'\n'+escapedSource);
add('escaped-compiled',markup,escapedOutput);
// Actual source behavior outside the accepted grammar: nested on bindings,
// native this/currentTarget/target, event parameters, trusted checks and
// stopPropagation/preventDefault. No synthetic approximation.
const nestedMarkup='<main><output id="trace" data-bind="trace"></output><div id="outer" data-onclick="outer"><button id="inner" type="button" data-onclick="inner"><span id="child">Click</span></button></div></main>';
const nestedSource=`const witness=Lume.state({trace:'',
  outer(event){witness.trace=witness.trace+'|outer:'+this.id+':'+event.target.id+':'+event.currentTarget.id+':'+event.isTrusted;},
  inner(event){witness.trace='inner:'+this.id+':'+event.target.id+':'+event.currentTarget.id+':'+event.isTrusted;
    if(event.shiftKey){event.preventDefault();event.stopPropagation();}}
});
Lume.bindDom(document.querySelector('main'),witness,{handlers:[Lume.on('click')]});`;
const lifecycleMarkup='<main><output id="value" data-bind="n"></output><button id="action" type="button" data-onclick="action">Action</button></main>';
const lifecycleSource=`const oldStore=Lume.state({n:0,action(){oldStore.n++;}});
const off=Lume.bindDom(document.querySelector('main'),oldStore,{handlers:[Lume.on('click')]});
let replacement;
window.study={
  old:()=>oldStore.n,
  swap:()=>{oldStore.action=()=>{oldStore.n+=10;};},
  stop:()=>off(),
  remount:()=>{
    replacement=Lume.state({n:100,action(){replacement.n++;}});
    Lume.bindDom(document.querySelector('main'),replacement,{immediate:true,handlers:[Lume.on('click')]});
  },
  next:()=>replacement?.n
};`;
const reject=(s,h)=>{try{compileDeclarativeScript(s,h);throw Error('Unexpected acceptance');}catch(e){assert.doesNotMatch(e.message,/Unexpected acceptance/);return e.message;}};
const refusals={nestedIntrospection:reject(nestedSource,nestedMarkup),explicitLifecycle:reject(lifecycleSource,lifecycleMarkup),
  nestedMatches:reject(src,markup.replace('<section id="meter">','<section id="meter"><div id="wrap" data-onclick="reset">').replace('</section>','</div></section>'))};
add('nested',nestedMarkup,runtime+'\n'+nestedSource);add('lifecycle',lifecycleMarkup,runtime+'\n'+lifecycleSource);
const server=createServer((req,res)=>{
  const asset=pages.get(req.url);
  if(!asset)return res.writeHead(404).end();
  res.writeHead(200,{'content-type':'text/html; charset=utf-8','content-security-policy':asset.policy,'cache-control':'no-store'});
  res.end(asset.body);
});
server.listen(0,'127.0.0.1');await once(server,'listening');
const origin='http://127.0.0.1:'+server.address().port;
const browser=await chromium.launch({executablePath:process.env.CHROMIUM,args:['--no-sandbox']});

async function exercise(variant){
  const page=await browser.newPage();
  const errors=[];page.on('pageerror',e=>errors.push(e.message));page.on('console',m=>{if(['warning','error'].includes(m.type()))errors.push(m.text());});
  // Registered before application's own readiness callback. These are
  // ordinary native observer listeners, independent of the program.
  await page.addInitScript(()=>{
    document.addEventListener('DOMContentLoaded',()=>{
      const root=document.querySelector('#meter'),first=document.querySelector('#first'),events=[],mutations=[];
      const reading=document.querySelector('#reading'),message=document.querySelector('#message');
      const record=(label)=>function(event){
        events.push({label,target:event.target.id,current:event.currentTarget.id,receiver:this.id,
          trusted:event.isTrusted,prevented:event.defaultPrevented,value:reading.textContent});
      };
      root.addEventListener('click',function(event){
        record('capture').call(this,event);
        if(window.blockCapture){event.stopPropagation();event.preventDefault();}
      },true);
      first.addEventListener('click',function(event){
        record('early').call(this,event);
        if(window.blockImmediate)event.stopImmediatePropagation();
        if(window.cancelDefault)event.preventDefault();
      });
      root.addEventListener('click',record('bubble'));
      const observer=new MutationObserver(rows=>mutations.push(...rows));
      observer.observe(reading,{childList:true,characterData:true,characterDataOldValue:true,subtree:true});
      observer.observe(message,{childList:true,characterData:true,characterDataOldValue:true,subtree:true});
      window.finishSetup=()=>first.addEventListener('click',record('late'));
      window.studySnapshot=(name)=>({
        name,value:reading.textContent,message:message.textContent,childElements:reading.childElementCount+message.childElementCount,
        focus:document.activeElement.id,events:events.splice(0),
        mutations:mutations.splice(0).concat(observer.takeRecords()).map(m=>({type:m.type,old:m.oldValue,added:m.addedNodes.length,removed:m.removedNodes.length}))
      });
    },{once:true});
  });
  await page.goto(origin+'/'+variant);
  await page.evaluate(()=>window.finishSetup());
  const trace=[],step=async name=>trace.push(await page.evaluate(name=>window.studySnapshot(name),name));
  await step('ready');
  await page.locator('#nested').click();await step('trusted nested span');
  await page.locator('#second').press('Enter');await step('trusted keyboard');
  trace.push(...await page.evaluate(async()=>{
    const out=[],take=name=>out.push(window.studySnapshot(name)),first=document.querySelector('#first'),disabled=document.querySelector('#disabled');
    first.click();first.click();take('same-turn before');await Promise.resolve();take('same-turn after');
    disabled.click();await Promise.resolve();take('disabled click suppressed');
    const dispatched=disabled.dispatchEvent(new MouseEvent('click',{bubbles:true,cancelable:true}));
    await Promise.resolve();take('disabled dispatchEvent still native');
    window.blockCapture=true;
    const blocked=first.dispatchEvent(new MouseEvent('click',{bubbles:true,cancelable:true}));
    window.blockCapture=false;await Promise.resolve();take('capture blocks target');
    window.blockImmediate=true;first.click();window.blockImmediate=false;await Promise.resolve();take('earlier listener blocks later');
    window.cancelDefault=true;const canceled=first.dispatchEvent(new MouseEvent('click',{bubbles:true,cancelable:true}));
    window.cancelDefault=false;await Promise.resolve();take('preventDefault does not block listener');
    const second=document.querySelector('#second');second.setAttribute('data-onclick','reset');second.click();
    await Promise.resolve();take('static binding not rewired by attribute edit');
    const clone=first.cloneNode(true);first.remove();document.querySelector('#meter').append(clone);
    clone.click();await Promise.resolve();take('new clone not automatically bound');
    first.click();await Promise.resolve();take('detached original keeps listener');
    out.push({name:'dispatch results',dispatched,blocked,canceled});
    return out;
  }));
  await page.locator('#reset').press('Space');await step('keyboard reset');
  assert.deepEqual(errors,[]);
  await page.close();return trace;
}
try{
  const source=await exercise('source'),compiled=await exercise('compiled');
  assert.deepEqual(compiled,source);
  const read=name=>source.find(s=>s.name===name);
  assert.deepEqual(source.filter(s=>Object.hasOwn(s,'value')).map(s=>s.value),
    ['2','3','4','4','6','6','7','7','7','8','9','9','10','2']);
  assert.equal(read('trusted nested span').events.find(e=>e.label==='early').target,'nested');
  assert.equal(read('trusted nested span').events.find(e=>e.label==='early').current,'first');
  assert.deepEqual(read('dispatch results'),{name:'dispatch results',dispatched:true,blocked:false,canceled:false});
  const nested=await browser.newPage();await nested.goto(origin+'/nested');
  await nested.locator('#child').click();
  const trusted=await nested.locator('#trace').textContent();
  const canceled=await nested.evaluate(async()=>{
    const result=document.querySelector('#child').dispatchEvent(new MouseEvent('click',{bubbles:true,cancelable:true,shiftKey:true}));
    await Promise.resolve();return {result,text:document.querySelector('#trace').textContent};
  });
  assert.equal(trusted,'inner:inner:child:inner:true|outer:outer:child:outer:true');
  assert.deepEqual(canceled,{result:false,text:'inner:inner:child:inner:false'});
  await nested.close();
  const lifecycle=await browser.newPage();await lifecycle.goto(origin+'/lifecycle');
  const life=await lifecycle.evaluate(async()=>{
    const button=document.querySelector('#action'),value=()=>document.querySelector('#value').textContent;
    const out=[],take=name=>out.push({name,value:value(),old:window.study.old(),next:window.study.next()??null});
    button.click();await Promise.resolve();take('initial');
    window.study.swap();await Promise.resolve();button.click();await Promise.resolve();take('method replacement');
    window.study.stop();button.click();await Promise.resolve();take('bindDom cleanup keeps listener');
    window.study.remount();button.click();await Promise.resolve();take('new bind replaces listener');
    return out;
  });
  assert.deepEqual(life.map(x=>[x.value,x.old,x.next]),[['1',1,null],['11',11,null],['11',21,null],['101',21,101]]);
  await lifecycle.close();
  const drift=[];
  for(const kind of ['changed key','unexpected event','duplicate target','extra script']){
    const page=await browser.newPage(),errors=[];page.on('pageerror',e=>errors.push(e.message));
    await page.addInitScript(kind=>document.addEventListener('DOMContentLoaded',()=>{
      if(kind==='changed key')document.querySelector('#first').setAttribute('data-onclick','reset');
      if(kind==='unexpected event')document.querySelector('#first').setAttribute('data-oninput','increase');
      if(kind==='duplicate target')document.querySelector('#meter').append(document.querySelector('#first').cloneNode(true));
      if(kind==='extra script'){const script=document.createElement('script');script.type='application/json';document.body.append(script);}
    },{once:true}),kind);
    await page.goto(origin+'/compiled');const value=await page.locator('#reading').textContent();
    assert.equal(value,'pending');assert.equal(errors.length,1);assert.match(errors[0],/Declarative island/);
    drift.push({kind,value,error:errors[0]});await page.close();
  }
  const escapedText=[];
  for(const variant of ['escaped-source','escaped-compiled']){
    const page=await browser.newPage(),errors=[];page.on('pageerror',e=>errors.push(e.message));
    await page.goto(origin+'/'+variant);
    const result=await page.locator('#message').evaluate(el=>({text:el.textContent,childElements:el.childElementCount,scripts:document.scripts.length}));
    assert.deepEqual(result,{text:'</script><!--<script> & text',childElements:0,scripts:1});
    assert.deepEqual(errors,[]);escapedText.push({variant,...result});await page.close();
  }
  console.log(JSON.stringify({node:process.version,browser:browser.version(),sourceSha256:hash(src),markupSha256:hash(markup),
    generatedSha256:hash(generated),trace:source,traceSha256:hash(JSON.stringify(source)),
    sourceOnly:{trusted,canceled,lifecycle:life,refusals},drift,escapedText},null,2));
}finally{await browser.close();await new Promise(resolve=>{server.close(resolve);server.closeAllConnections();});}
