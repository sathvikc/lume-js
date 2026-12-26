import assert from 'node:assert/strict';
import { chromium } from '@playwright/test';
import { prepare, serve, names } from './adoption-counter-assets.mjs';
import { hash } from './assets.mjs';

const prepared=await prepare(process.argv[2]),server=await serve(prepared);
const browser=await chromium.launch({executablePath:process.env.CHROMIUM,args:['--no-sandbox']});
const receipt={node:process.version,browser:browser.version(),...prepared.receipt};
const awaitFrame=async page=>{
  await page.goto(page.studyUrl,{waitUntil:'load'});
  const iframe=page.locator('iframe');
  assert.equal(await iframe.getAttribute('sandbox'),'allow-scripts');
  assert.equal(await iframe.getAttribute('referrerpolicy'),'no-referrer');
  return page.frames().find(f=>f.url()==='about:srcdoc');
};
async function exercise(page,frame){
  await frame.evaluate(()=>{
    const records=[],events=[];
    const observer=new MutationObserver(items=>records.push(...items));
    const value=document.getElementById('value');
    observer.observe(value,{subtree:true,childList:true,characterData:true,characterDataOldValue:true});
    document.querySelector('main').addEventListener('click',event=>events.push({target:event.target.id,trusted:event.isTrusted,seen:value.textContent}));
    window.studyTrace=()=>{
      const all=records.splice(0).concat(observer.takeRecords());
      return {
        value:value.textContent,initialLabel:value.getAttribute('aria-live'),elementCount:value.childElementCount,
        focus:document.activeElement.id,events:events.splice(0),
        mutations:all.map(m=>({type:m.type,old:m.oldValue,added:m.addedNodes.length,removed:m.removedNodes.length})),
        buttons:[...document.querySelectorAll('button')].map(n=>[n.id,n.type,n.textContent])
      };
    };
  });
  const out=[];
  const step=async name=>out.push({name,...await frame.evaluate(()=>window.studyTrace())});
  await step('loaded');
  await frame.locator('#up').click();await step('pointer increment');
  await frame.locator('#up').press('Enter');await step('keyboard increment');
  out.push(...await frame.evaluate(async()=>{
    const rows=[];
    const take=name=>rows.push({name,...window.studyTrace()});
    document.querySelector('#up').click();document.querySelector('#up').click();take('same-turn before flush');
    await Promise.resolve();take('same-turn after flush');
    document.querySelector('#reset').click();document.querySelector('#up').click();take('reset then increment before flush');
    await Promise.resolve();take('reset then increment after flush');
    return rows;
  }));
  await frame.locator('#reset').press('Space');await step('keyboard reset');
  await frame.locator('#reset').click();await step('same reset');
  assert.deepEqual(out.map(x=>x.value),['0','1','2','2','4','4','1','0','0']);
  return out;
}
try{
  let baseline;
  const noJS=[],policies=[],navigation=[];
  for(const variant of names){
    const context=await browser.newContext({viewport:{width:375,height:812}});
    const page=await context.newPage();page.studyUrl=server.url(variant);
    const logs=[],errors=[];page.on('console',m=>{if(['warning','error'].includes(m.type()))logs.push(m.text());});page.on('pageerror',e=>errors.push(e.message));
    const start=server.requests.length,frame=await awaitFrame(page);
    assert.ok(frame);
    const initialRequests=server.requests.slice(start);
    assert.deepEqual(new Set(initialRequests.map(x=>x.path)),new Set(['/examples/counter/',...Object.keys(prepared.css)]));
    assert.equal(initialRequests.length,3);
    const trace=await exercise(page,frame);
    if(!baseline)baseline=trace;else assert.deepEqual(trace,baseline,variant);
    assert.deepEqual(errors,[]);assert.deepEqual(logs,[]);
    const policy=await frame.evaluate(async origin=>{
      let parentBlocked=false,fetchBlocked=false;
      try{void parent.document.body;}catch{parentBlocked=true;}
      try{await fetch(origin+'/blocked-by-frame-policy');}catch{fetchBlocked=true;}
      return {parentBlocked,fetchBlocked,framePolicy:document.querySelector('meta[http-equiv="Content-Security-Policy"]').content};
    },server.origin);
    assert.equal(policy.parentBlocked,true);assert.equal(policy.fetchBlocked,true);
    assert.doesNotMatch(policy.framePolicy,/unsafe-eval/);
    assert.ok(!server.requests.some(x=>x.path.includes('blocked-by-frame-policy')));
    policies.push({variant,...policy});
    // The actual published demo lifetime is the sandboxed frame, not a
    // caller-owned disposer. Replacing/navigating it creates fresh state.
    await page.goto('about:blank');const fresh=await awaitFrame(page);
    const before=await fresh.locator('#value').textContent();
    await fresh.locator('#up').click();const after=await fresh.locator('#value').textContent();
    assert.deepEqual([before,after],['0','1']);navigation.push({variant,before,after});
    await context.close();
    const disabled=await browser.newContext({javaScriptEnabled:false});
    const no=await disabled.newPage();no.studyUrl=server.url(variant);
    const f=await awaitFrame(no);
    assert.equal(await f.locator('#value').textContent(),'0');
    await f.locator('#up').click();assert.equal(await f.locator('#value').textContent(),'0');
    noJS.push({variant,value:'0',buttonVisible:await f.locator('#up').isVisible()});
    await disabled.close();
  }
  const lifecycle=[];
  for(const variant of ['lifecycle-source','lifecycle-compiled']){
    const context=await browser.newContext(),page=await context.newPage();page.studyUrl=server.url(variant);
    const f=await awaitFrame(page);
    const trace=await f.evaluate(async()=>{
      const value=()=>document.querySelector('#value').textContent;
      const up=document.querySelector('#up'),out=[value()];
      up.click();await Promise.resolve();out.push(value());
      up.click();window.studyDispose();await Promise.resolve();out.push(value());
      up.click();await Promise.resolve();out.push(value());
      const dispose=window.studyMount(document.querySelector('main'));out.push(value());
      up.click();await Promise.resolve();out.push(value());
      dispose();up.click();await Promise.resolve();out.push(value());
      return out;
    });
    assert.deepEqual(trace,['0','1','1','1','0','1','1']);lifecycle.push({variant,trace});await context.close();
  }
  receipt.trace=baseline;receipt.traceSha256=hash(JSON.stringify(baseline));receipt.policies=policies;
  receipt.noJS=noJS;receipt.navigation=navigation;receipt.adaptationLifecycle=lifecycle;
  console.log(JSON.stringify(receipt,null,2));
}finally{await browser.close();await server.close();}
