import assert from 'node:assert/strict';
import { chromium } from '@playwright/test';
import { prepare, serve, names } from './declarative-docs-assets.mjs';

const prepared=await prepare(process.argv[2]);
const servers=Object.fromEntries(await Promise.all(['identity','gzip','br'].map(async e=>[e,await serve(prepared,e)])));
const browser=await chromium.launch({executablePath:process.env.CHROMIUM,args:['--no-sandbox']});
const trials=[];
async function navigation(page,server,variant,encoding,cold){
  const start=server.requests.length;
  const response=await page.goto(server.url(variant),{waitUntil:'load'});
  assert.equal(response.status(),200);
  const timing=await page.evaluate(()=>{
    const n=performance.getEntriesByType('navigation')[0],resources=performance.getEntriesByType('resource');
    return {loadMs:n.loadEventEnd,dclMs:n.domContentLoadedEventEnd,responseMs:n.responseEnd,
      html:{encoded:n.encodedBodySize,decoded:n.decodedBodySize,transfer:n.transferSize},
      resources:resources.filter(r=>r.initiatorType==='link'||r.name.includes('/_lume/')).map(r=>({path:new URL(r.name).pathname,encoded:r.encodedBodySize,decoded:r.decodedBodySize,transfer:r.transferSize})),
      scripts:resources.filter(r=>r.initiatorType==='script'||r.name.endsWith('.js')).map(r=>r.name)};
  });
  const rows=server.requests.slice(start);
  const key=encoding==='identity'?'raw':encoding==='br'?'brotli':'gzip';
  const expected=prepared.sizes[variant==='aa-control'?'original-bundle':variant];
  assert.equal(timing.html.decoded,expected.page.raw);
  assert.equal(timing.html.encoded,expected.page[key]);
  assert.deepEqual(timing.scripts,[]);
  assert.equal(timing.resources.length,Object.keys(prepared.css).length);
  assert.ok(rows.every(r=>r.status===200&&r.encoding===encoding));
  assert.ok(rows.every(r=>r.path==='/examples/counter/'||Object.hasOwn(prepared.css,r.path)));
  const actualPayloadBytes=rows.reduce((n,r)=>n+r.bytes,0);
  if(cold){
    assert.equal(rows.length,3);
    assert.equal(actualPayloadBytes,expected.coldTotal[key]);
  }
  return {timing,actualPayloadBytes,httpRequests:rows.length,paths:rows.map(r=>r.path)};
}
async function sample(variant,encoding,round,stage='main'){
  const server=servers[encoding],context=await browser.newContext({viewport:{width:375,height:812}}),page=await context.newPage();
  const errors=[];page.on('pageerror',e=>errors.push(e.message));page.on('console',m=>{if(['warning','error'].includes(m.type()))errors.push(m.text());});
  try{
    const cold=await navigation(page,server,variant,encoding,true);
    const cdp=await context.newCDPSession(page);
    const heap=async()=>{
      await cdp.send('HeapProfiler.collectGarbage');
      const usage=await cdp.send('Runtime.getHeapUsage'),dom=await cdp.send('Memory.getDOMCounters');
      return {usedBytes:usage.usedSize,totalBytes:usage.totalSize,nodes:dom.nodes,documents:dom.documents,listeners:dom.jsEventListeners};
    };
    const before=await heap();
    const frame=page.frames().find(f=>f.url()==='about:srcdoc');
    assert.ok(frame);
    const interaction=await frame.evaluate(async()=>{
      const button=document.getElementById('up'),value=document.getElementById('value');
      const start=performance.now();
      for(let i=0;i<251;i++){button.click();await Promise.resolve();}
      const separateMs=performance.now()-start,separate=value.textContent;
      const burstStart=performance.now();
      for(let i=0;i<501;i++)button.click();
      await Promise.resolve();
      return {separateMs,burstMs:performance.now()-burstStart,separate,final:value.textContent,childElements:value.childElementCount};
    });
    assert.equal(interaction.separate,'251');assert.equal(interaction.final,'752');assert.equal(interaction.childElements,0);
    const after=await heap();
    await page.goto('about:blank');
    const warm=await navigation(page,server,variant,encoding,false);
    assert.equal(await page.frames().find(f=>f.url()==='about:srcdoc').locator('#value').textContent(),'0');
    assert.deepEqual(errors,[]);
    return {variant,encoding,round,stage,cold,warm,interaction,before,after};
  }finally{await context.close();}
}
try{
  for(const [encoding,count] of [['identity',8],['gzip',2],['br',2]]){
    for(let round=0;round<count;round++){
      const order=names.slice(round%names.length).concat(names.slice(0,round%names.length));
      for(const variant of order)trials.push(await sample(variant,encoding,round));
    }
  }
  for(let round=0;round<4;round++){
    for(const variant of round%2?['aa-control','original-bundle']:['original-bundle','aa-control'])trials.push(await sample(variant,'identity',round,'aa'));
  }
  console.log(JSON.stringify({node:process.version,browser:browser.version(),method:'rotated three-way cold context then same-context warm navigation; actual generated counter route with original authored script and original markup; 251 separate counter clicks with microtask then 501 in one burst; parent-target renderer counters; no artificial network throttle; local static cache max-age=3600; same-code A/A control',trials},null,2));
}finally{
  await browser.close();await Promise.all(Object.values(servers).map(s=>s.close()));
}
