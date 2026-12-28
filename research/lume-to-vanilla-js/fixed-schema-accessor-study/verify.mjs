import fs from 'node:fs';
import path from 'node:path';
import assert from 'node:assert/strict';
import {execFileSync} from 'node:child_process';
import {createHash} from 'node:crypto';
import {createServer} from 'node:http';
import {gzipSync,brotliCompressSync,constants as z} from 'node:zlib';
import {pathToFileURL} from 'node:url';
import {analyze,config} from './graph.mjs';
import {buildRuntime} from './runtime.mjs';
import {chromium} from '../docs-exact/node_modules/playwright/index.mjs';
const sha=x=>createHash('sha256').update(x).digest('hex');
const repo=path.resolve('../consumers/copilot-cost-analyzer'),ui=path.join(repo,'src/ui'),pkg=path.resolve('package');
assert.equal(execFileSync('git',['-C',repo,'rev-parse','HEAD'],{encoding:'utf8'}).trim(),'1a5ca8d024fe32b2098083c2f29260f34a2a287f');
assert.equal(execFileSync('git',['-C',repo,'status','--porcelain'],{encoding:'utf8'}),'');
const archive=fs.readFileSync('../consumer-study/lume-js-2.2.1.tgz');
assert.equal('sha512-'+createHash('sha512').update(archive).digest('base64'),JSON.parse(fs.readFileSync(repo+'/package-lock.json')).packages['node_modules/lume-js'].integrity);
const graph=analyze(ui);assert.equal(graph.files.length,14);assert.equal(graph.fields.length,29);assert.equal(graph.refs.length,112);assert.equal(graph.bindings.length,13);assert.equal(graph.effects,6);assert.deepEqual(graph.counts,{'root write':36,read:68,'nested method':8});
const runtime=await buildRuntime(pkg);
const receipt={revision:'1a5ca8d024fe32b2098083c2f29260f34a2a287f',node:process.version,graph,runtimeSha:runtime.sha,sizes:{},negative:[],unit:{},browser:null,parity:[],timing:[],traffic:[]};
for(const role of ['registry','direct','generated']){const x=Buffer.from(runtime[role]);receipt.sizes[role]={raw:x.length,gzip6:gzipSync(x,{level:6}).length,brotli4:brotliCompressSync(x,{params:{[z.BROTLI_PARAM_QUALITY]:4}}).length};fs.writeFileSync(role+'.mjs',runtime[role]);}
fs.writeFileSync('fixed-state.generated.js',runtime.fixed);
const app=fs.readFileSync(ui+'/app.js','utf8'),owner=fs.readFileSync(ui+'/store.js','utf8'),html=fs.readFileSync(ui+'/index.html','utf8');
for(const [name,file,source] of [
 ['unknown key','app.js',app+'\nstore.future=1;'],
 ['unknown read','app.js',app+'\nconsole.log(store.future);'],
 ['dynamic key','app.js',app+"\nstore['filterSearch']='x';"],
 ['descriptor','app.js',app+"\nObject.getOwnPropertyDescriptor(store,'filterSearch');"],
 ['prototype','app.js',app+"\nObject.setPrototypeOf(store,null);"],
 ['enumeration','app.js',app+"\nObject.keys(store);"],
 ['owner alias','app.js',app+"\nconst escaped=store;"],
 ['shorthand escape','app.js',app+"\nwindow.leak={store};"],
 ['unknown consumer','app.js',app+"\nwindow.take(store);"],
 ['delete field','app.js',app+"\ndelete store.filterSearch;"],
 ['direct method receiver','app.js',app+"\nstore.filterSearch();"],
 ['nested write','app.js',app+"\nstore.sessions[0]=1;"],
 ['initializer return','app.js',app.replace('initStore(state);','const escaped=initStore(state);')],
 ['multiple initializations','app.js',app.replace('initStore(state);','initStore(state);initStore(state);')],
 ['dynamic module','app.js',app+"\nimport('./store.js');"],
 ['nonliteral initializer','store.js',owner.replace('sessions: [],','sessions: window.data,')],
 ['accessor initializer','store.js',owner.replace('sessions: [],','get sessions(){return []},')],
 ['reserved initializer','store.js',owner.replace('sessions: [],','constructor: [],')],
 ['unknown markup','index.html',html.replace('data-bind="filterSearch"','data-bind="missing"')],
 ['nested markup','index.html',html.replace('data-bind="filterSearch"','data-bind="sessions.0"')],
 ['extra script','index.html',html.replace('</body>','<script src="./other.js"></script></body>')],
]){
 let error;try{analyze(ui,config,{[file]:source})}catch(e){error=e.message}
 assert(error,name);receipt.negative.push({name,error});
}
// Same exact released functions, including dynamic effects, shallow reference,
// native subscription and cancellation semantics; no dependency tracking rewrite.
for(const role of ['registry','direct','generated']){
 const {state,effect}=await import(pathToFileURL(path.resolve(role+'.mjs')));
 const array=[{count:0}],s=state({a:1,b:2,choose:true,list:array,zero:0});
 const calls=[],effects=[],hooks=[];
 const unsub=s.$subscribe('a',v=>calls.push(v));const stop=s.$beforeFlush(()=>hooks.push('flush'));
 const dispose=effect(()=>effects.push(s.choose?s.a:s.b));
 s.a=3;s.a=4;await Promise.resolve();s.choose=false;await Promise.resolve();s.a=8;await Promise.resolve();s.b=9;await Promise.resolve();
 const alias=s.list;alias[0].count++;await Promise.resolve();assert.equal(s.list,array);assert.equal(s.list[0].count,1);
 let zeros=[];const unzero=s.$subscribe('zero',v=>zeros.push(Object.is(v,-0)?'-0':String(v)));
 s.zero=-0;await Promise.resolve();s.zero=NaN;await Promise.resolve();s.zero=NaN;await Promise.resolve();
 dispose();unsub();stop();unzero();s.a=42;s.b=99;await Promise.resolve();
 assert.deepEqual(calls,[1,4,8]);assert.deepEqual(effects,[1,4,2,9]);assert.deepEqual(zeros,['0','-0','NaN']);
 assert.equal(Object.getOwnPropertyDescriptor(s,'a').get===undefined,role!=='generated');
 receipt.unit[role]={calls,effects,hooks,zeros,shallowIdentity:true};
 if(role==='generated'){
   const tests=[['unknown write',()=>{s.newKey=1}],['unknown subscribe',()=>s.$subscribe('missing',()=>{})],['delete',()=>{delete s.a}],['define descriptor',()=>Object.defineProperty(s,'a',{value:99})],['new prototype',()=>Object.setPrototypeOf(s,null)],['reserved initial',()=>state({constructor:1})],['symbol',()=>state({[Symbol()]:1})],['nonordinary descriptor',()=>state(Object.defineProperty({},'a',{value:1}))],['getter',()=>state({get a(){return 1}})]];
   receipt.guard=[];for(const [name,fn] of tests){assert.throws(fn);receipt.guard.push(name);}
   // Descriptor inspection is observably different, hence not admitted.
   receipt.descriptorDifference={baseline:'data',candidate:typeof Object.getOwnPropertyDescriptor(s,'a').get,lackOfReadTrap:'unknown property reads must be refused statically'};
 }
}
assert.deepEqual(receipt.unit.registry,receipt.unit.direct);assert.deepEqual(receipt.unit.direct,receipt.unit.generated);
console.log('graph, refusals, unit parity passed');

const now=Date.UTC(2026,11,28,12,0,0),base=Math.floor(now/1000);
function fixtures(count=12,estimated=false){
 const sessions=Array.from({length:count},(_,i)=>({session_id:'demo-session-'+String(i).padStart(3,'0'),title:(i%2?'Billing':'Search')+' synthetic '+i,workspace_hash:'fixture-hash-'+i,workspace_path:'/fixture/'+(i%3?'app':'docs'),start_time:base-i*86400,end_time:base-i*86400+200,source_type:estimated?'chatSessions':'debugLogs',data_quality:estimated?'limited':'full',first_prompt:'Synthetic question '+i,total_llm_calls:i+3,total_input_tokens:2000+i*200,total_output_tokens:300+i,total_cached_tokens:100+i,computed_aic:1e9+i*10000,computed_cost:0.01+i/100,cache_hit_pct:50+i%30,retry_count:i%3,has_model_switch:i%2,has_subagent:i%4===0}));
 const dashboard={modelsBySession:sessions.map((s,i)=>({session_id:s.session_id,model:i%2?'mock-beta':'mock-alpha',calls:i+1,cost:s.computed_cost,aic:s.computed_aic,input_tokens:s.total_input_tokens,output_tokens:s.total_output_tokens,cached_tokens:s.total_cached_tokens})),toolsBySession:sessions.map((s,i)=>({session_id:s.session_id,tool_name:i%2?'read':'search',calls:i+1,total_size:200+i}))};
 const detail={};
 for(const s of sessions){
   const calls=[{call_number:1,turn_number:1,model:'mock-alpha',input_tokens:1000,output_tokens:100,cached_tokens:0,cost:0.01,aic:5e8,timestamp:s.start_time+1,debug_name:'initial',ttft:100},{call_number:2,turn_number:1,model:'mock-beta',input_tokens:1200,output_tokens:200,cached_tokens:500,cost:0.02,aic:5e8,timestamp:s.start_time+4,debug_name:'retry',ttft:200}];
   const tools=[{tool_name:'read',result_size:400,status:'ok',timestamp:s.start_time+2,turn_number:1,linked_llm_call_id:2,args_preview:'synthetic'}];const messages=[{content:'Synthetic prompt '+s.session_id,ts:s.start_time,turn_number:1}];
   detail[s.session_id]={session:s,turns:[{turnNumber:1,llmCalls:calls,toolCalls:tools,userMessages:messages,toolNames:'read',aicBadge:'1.0'}],llmCalls:calls,toolCalls:tools,userMessages:messages,modelSwitches:[{from_model:'mock-alpha',to_model:'mock-beta',at_call_number:2,cache_before:100,cache_after:50}],toolLeaderboard:[{tool_name:'read',calls:1,total_result_size:400,avg_result_size:400,max_result_size:400}]};
 }
 return {sessions,dashboard,detail,estimated,now};
}
function setupHost({sessions,dashboard,detail,estimated,now}){
 const NativeDate=Date;
 class FrozenDate extends NativeDate{constructor(...args){super(...(args.length?args:[now]))}static now(){return now}}
 window.Date=FrozenDate;
 window.__hostCalls=[];window.__pending=0;window.__opted=false;window.__holdDetails=false;window.__held=[];window.__failNextDetail=false;
 window.__emit=(event,data)=>window.dispatchEvent(new MessageEvent('message',{data:{type:'rpc:notification',event,data}}));
 window.acquireVsCodeApi=()=>({postMessage(msg){
   window.__hostCalls.push({method:msg.method,params:msg.params??null});
   const respond=()=>{let result;
     switch(msg.method){
       case 'getSessions': result=sessions;break;
       case 'getDashboard':result=dashboard;break;
       case 'getSetupStatus':result={debugLoggingEnabled:!estimated,estimatedOptIn:window.__opted,settingId:'fixture-only'};break;
       case 'setEstimatedOptIn':window.__opted=msg.params.value;result={ok:true};break;
       case 'getSessionDetail':
         if(window.__failNextDetail){window.__failNextDetail=false;window.__pending--;window.dispatchEvent(new MessageEvent('message',{data:{type:'rpc:response',id:msg.id,error:{message:'Synthetic detail failure'}}}));return;}
         result=detail[msg.params.sessionId];break;
       case 'getAgentResponses':result=[{turn_number:1,response_text:'Synthetic response '+msg.params.sessionId}];break;
       case 'getConversation':result=[{role:'user',content:'Synthetic transcript '+msg.params.sessionId},{role:'assistant',content:'Synthetic answer '.repeat(48)}];break;
       case 'triggerSync':result={ok:true};break;
       case 'openCopilotDebugSetting':case 'showNotification':case 'revealChatSession':case 'openDebugLog':result={ok:true};break;
       default:window.__pending--;window.dispatchEvent(new MessageEvent('message',{data:{type:'rpc:response',id:msg.id,error:{message:'Unexpected mock method '+msg.method}}}));return;
     }
     window.__pending--;window.dispatchEvent(new MessageEvent('message',{data:{type:'rpc:response',id:msg.id,result:structuredClone(result)}}));
   };
   window.__pending++;
   if(window.__holdDetails&&['getSessionDetail','getAgentResponses','getConversation'].includes(msg.method)){window.__held.push(respond);return;}
   setTimeout(respond,msg.method==='getConversation'?30:msg.method==='getAgentResponses'?20:4);
 }});
 window.__release=()=>{window.__holdDetails=false;window.__held.splice(0).forEach(fn=>fn());};
}
let role='registry',traffic=[];
const server=createServer((req,res)=>{
 const route=new URL(req.url,'http://localhost').pathname;
 let body,mime='text/javascript; charset=utf-8';
 if(route==='/'){body=html.replaceAll('{{cspSource}}',"'self'").replaceAll('{{iconUri}}','/icon.png').replace('<script type="module"','<script>window.__DEBUG__=true;window.__LUME_URI__="/runtime.mjs";</script>\n  <script type="module"');mime='text/html; charset=utf-8';}
 else if(route==='/binder.html'){body='<!doctype html><meta charset="utf-8"><title>Binding lifecycle fixture</title>';mime='text/html; charset=utf-8';}
 else if(route==='/runtime.mjs')body=runtime[role==='aa'?'direct':role];
 else if(route==='/icon.png'){body=fs.readFileSync(repo+'/assets/icons/icon.png');mime='image/png';}
 else{const rel=route.slice(1),file=path.resolve(ui,rel);if(!file.startsWith(ui+path.sep)||!fs.existsSync(file)||!['.js','.css'].includes(path.extname(file))){res.writeHead(404).end();return;}body=fs.readFileSync(file);if(rel.endsWith('.css'))mime='text/css; charset=utf-8';}
 body=Buffer.from(body);traffic.push({route,bytes:body.length,gzip6:gzipSync(body,{level:6}).length,brotli4:brotliCompressSync(body,{params:{[z.BROTLI_PARAM_QUALITY]:4}}).length});
 res.writeHead(200,{'content-type':mime,'content-length':body.length,'cache-control':'public, max-age=3600'});res.end(body);
});
await new Promise(r=>server.listen(0,'127.0.0.1',r));const origin='http://127.0.0.1:'+server.address().port;
const browser=await chromium.launch({executablePath:path.resolve('../browser-shell/chrome-headless-shell-linux64/chrome-headless-shell'),args:['--no-sandbox','--disable-dev-shm-usage']});receipt.browser=browser.version();
async function open(data){
 const ctx=await browser.newContext({viewport:{width:1280,height:900},timezoneId:'UTC',locale:'en-US'});await ctx.addInitScript(setupHost,data);
 const page=await ctx.newPage(),errors=[];page.on('pageerror',e=>errors.push(e.message));page.on('console',m=>{if(m.type()==='error'||m.type()==='warning')errors.push(m.text())});
 page.on('request',r=>{if(!r.url().startsWith(origin+'/'))errors.push('External request '+r.url())});
 traffic=[];await page.goto(origin);await settle(page);const startup=await page.evaluate(()=>({afterSettled:performance.now(),load:performance.getEntriesByType('navigation')[0]?.loadEventEnd,domContentLoaded:performance.getEntriesByType('navigation')[0]?.domContentLoadedEventEnd}));return {ctx,page,errors,startTraffic:traffic.slice(),startup};
}
async function settle(p){await p.waitForFunction(()=>window.__hostCalls?.some(x=>x.method==='getSessions')&&window.__pending===0);await p.evaluate(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r))));}
async function snapshot(p,label){const x=await p.evaluate(()=>({
 body:document.body.innerHTML,focus:document.activeElement?.id||document.activeElement?.getAttribute('aria-label')||document.activeElement?.className,
 entries:[...document.querySelectorAll('.session-title')].map(e=>e.textContent),
 detail:document.querySelector('#detail-title')?.textContent,active:[...document.querySelectorAll('.tab-btn.active')].map(e=>e.dataset.tab),calls:window.__hostCalls.slice(),
 inputs:[...document.querySelectorAll('input,select')].map(e=>[e.id,e.value,e.checked,e.selectedIndex??null])
}));return {label,hash:sha(JSON.stringify(x)),entries:x.entries.length,detail:x.detail,active:x.active,calls:x.calls.length,focus:x.focus};}
try{
 let expect;
 for(role of ['registry','direct','generated']){
  console.log('browser',role);
  const {ctx,page:p,errors,startTraffic,startup}=await open(fixtures());
  try{
   const rows=p.locator('.session-item'),search=p.locator('#filter-search'),steps=[];
   assert.equal(await rows.count(),12);
   steps.push(await snapshot(p,'initial'));
   await search.fill('billing');await settle(p);assert.equal(await rows.count(),6);steps.push(await snapshot(p,'search'));
   await p.locator('#filter-workspace').selectOption('/fixture/docs');await settle(p);assert.equal(await rows.count(),2);steps.push(await snapshot(p,'workspace'));
   await search.fill('');await p.locator('#filter-workspace').selectOption('');await settle(p);assert.equal(await rows.count(),12);
   await p.locator('.preset-btn[data-preset="today"]').click();await settle(p);assert.equal(await rows.count(),1);steps.push(await snapshot(p,'today'));
   await p.locator('#nav-prev').click();await settle(p);assert.equal(await rows.count(),1);steps.push(await snapshot(p,'previous day'));
   await p.locator('.preset-btn[data-preset="all"]').click();await settle(p);assert.equal(await rows.count(),12);
   await rows.first().focus();await p.keyboard.press('Enter');await settle(p);assert.match(await p.locator('#detail-title').textContent(),/Search synthetic 0/);assert.equal(await p.locator('.timeline-turn').count(),1);steps.push(await snapshot(p,'select keyboard'));
   await p.locator('#expand-all').click();await settle(p);steps.push(await snapshot(p,'expand timeline'));
   for(const tab of ['tools','models','switches','cache','retries','conversation']){
    await p.locator('.tab-btn[data-tab="'+tab+'"]').click();await settle(p);assert.equal(await p.locator('.tab-btn.active').getAttribute('data-tab'),tab);steps.push(await snapshot(p,'tab '+tab));
   }
   assert.equal(await p.locator('.convo-msg').count(),2);
   await p.locator('.convo-expand').click();steps.push(await snapshot(p,'expand conversation'));
   await p.locator('#bc-dashboard').click();await settle(p);steps.push(await snapshot(p,'back dashboard'));
   await p.evaluate(()=>{window.__holdDetails=true});await rows.nth(2).click();await p.waitForFunction(()=>window.__held.length===1);steps.push(await snapshot(p,'async pending'));
   await p.evaluate(()=>window.__release());await settle(p);assert.match(await p.locator('#detail-title').textContent(),/Search synthetic 2/);steps.push(await snapshot(p,'async completed'));
   await p.evaluate(()=>window.__emit('syncComplete',{synced:12}));await settle(p);steps.push(await snapshot(p,'sync notification'));
   // Retain no personal data: screenshots show synthetic session labels only.
   assert.equal(errors.length,0,JSON.stringify(errors));
   await p.evaluate(()=>{window.__failNextDetail=true});await rows.nth(4).click();await settle(p);
   assert.equal(errors.length,1,JSON.stringify(errors));assert.match(errors[0],/Synthetic detail failure/);
   steps.push(await snapshot(p,'failed async detail'));
   await rows.nth(3).click();await settle(p);assert.match(await p.locator('#detail-title').textContent(),/Billing synthetic 3/);steps.push(await snapshot(p,'recover detail'));
   assert.equal(errors.length,1,JSON.stringify(errors));
   if(!expect)expect=steps;else assert.deepEqual(steps,expect);
   receipt.parity.push({role,case:'full',steps,errors:errors.map(e=>e.includes('Synthetic detail failure')?'expected synthetic RPC error':e),startTraffic,startup});
   // Screenshot only AFTER snapshots: Playwright's caret-hiding restoration
   // can leave empty style attributes on inputs, unrelated to reactivity.
   if(role==='generated'||role==='direct')await p.screenshot({path:'webview-'+role+'.jpg',type:'jpeg',quality:65});
  }finally{await ctx.close();}
  const {ctx:ectx,page:ep,errors:ee}=await open(fixtures(4,true));
  try{
   assert.equal(await ep.locator('#setup-notice').isVisible(),true);
   const steps=[await snapshot(ep,'estimated notice')];await ep.locator('#btn-view-estimated').click();await settle(ep);assert.equal(await ep.locator('#setup-notice').isVisible(),false);steps.push(await snapshot(ep,'opt in'));
   await ep.locator('#btn-setup-show').click();await settle(ep);assert.equal(await ep.locator('#setup-notice').isVisible(),true);steps.push(await snapshot(ep,'return setup'));assert.equal(ee.length,0,JSON.stringify(ee));
   const prior=receipt.parity.find(x=>x.case==='estimated');if(prior)assert.deepEqual(steps,prior.steps);receipt.parity.push({role,case:'estimated',steps,errors:ee});
  }finally{await ectx.close()}
  // Generic independent actual native binding/cleanup test, not app-specific.
  const bctx=await browser.newContext();try{
   const bp=await bctx.newPage();await bp.goto(origin+'/binder.html');
   const observed=await bp.evaluate(async()=>{
    const {state,bindDom,effect}=await import('/runtime.mjs');
    const owner=state({caption:'one',active:false});
    const root=document.createElement('section');root.innerHTML='<input data-bind="caption"><span data-bind="caption"></span><button type="button" data-disabled="active">Go</button>';
    document.body.append(root);const input=root.querySelector('input'),text=root.querySelector('span'),button=root.querySelector('button');
    const snapshots=[],record=()=>snapshots.push([input.value,text.textContent,button.disabled,owner.caption]);
    const stop=bindDom(root,owner,{immediate:true});record();
    input.value='two';input.dispatchEvent(new Event('input',{bubbles:true}));await Promise.resolve();record();
    owner.active=true;await Promise.resolve();record();
    stop();owner.caption='three';await Promise.resolve();record();
    input.value='unbound';input.dispatchEvent(new Event('input',{bubbles:true}));await Promise.resolve();record();
    const remount=bindDom(root,owner,{immediate:true});record();
    input.value='four';input.dispatchEvent(new Event('input',{bubbles:true}));await Promise.resolve();record();
    remount();root.remove();
    const second=state({sum:2,flag:true});let values=[];const clean=effect(()=>values.push(second.flag?second.sum:0));second.sum=5;await Promise.resolve();second.flag=false;await Promise.resolve();clean();second.sum=7;await Promise.resolve();
    return {snapshots,values,removed:!root.isConnected};
   });
   assert.deepEqual(observed.snapshots,[['one','one',false,'one'],['two','two',false,'two'],['two','two',true,'two'],['two','two',true,'three'],['unbound','two',true,'three'],['three','three',true,'three'],['four','four',true,'four']]);assert.deepEqual(observed.values,[2,5,0]);assert(observed.removed);
   (receipt.bindLifecycle??=[]).push({role,observed});
  }finally{await bctx.close()}
 }
 // Timing uses same authored actual filter/binding output; separate rotated
 // contexts and identical ordinary A/A; no synthetic inner-loop benchmark.
 for(let round=0;round<2;round++)for(role of (round?['aa','generated','direct']:['direct','generated','aa'])){
  const {ctx,page:p,errors,startTraffic,startup}=await open(fixtures(160));
  try{
   const cd=await ctx.newCDPSession(p);await cd.send('HeapProfiler.collectGarbage');
   const initial={dom:await cd.send('Memory.getDOMCounters'),heap:await cd.send('Runtime.getHeapUsage')};
   const samples=await p.evaluate(async()=>{
    const input=document.querySelector('#filter-search'),samples=[];
    for(let i=0;i<16;i++){
     const target=i%2?'':'billing',want=i%2?160:80,start=performance.now();
     input.value=target;input.dispatchEvent(new Event('input',{bubbles:true}));
     // Drain microtask notifications, then inspect real DOM.
     await Promise.resolve();await Promise.resolve();
     const visible=document.querySelectorAll('.session-item').length;if(visible!==want)throw Error('Wrong rows '+visible);
     const mutate=performance.now()-start;
     await new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r)));
     samples.push({mutate,frameProxy:performance.now()-start});
    }return samples;
   });
   // Real full-page reload/remount; no disposer exposed by original entrypoint.
   for(let i=0;i<3;i++){await p.reload();await settle(p);assert.equal(await p.locator('.session-item').count(),160);}
   await cd.send('HeapProfiler.collectGarbage');const final={dom:await cd.send('Memory.getDOMCounters'),heap:await cd.send('Runtime.getHeapUsage')};
   assert.equal(errors.length,0,JSON.stringify(errors));
   receipt.timing.push({round,role,samples,initial,final,startTraffic,startup});
  }finally{await ctx.close();}
 }
 const directScreenshot=sha(fs.readFileSync('webview-direct.jpg')),generatedScreenshot=sha(fs.readFileSync('webview-generated.jpg'));
 receipt.screenshots={directSha256:directScreenshot,generatedSha256:generatedScreenshot,identical:directScreenshot===generatedScreenshot,note:'After all semantic checks; synthetic data only'};
 fs.writeFileSync('receipt.json',JSON.stringify(receipt,null,2)+'\n');console.log('PASS',receipt.parity.length,'contexts',receipt.timing.length,'timing arms',receipt.negative.length,'refusals');
}finally{await browser.close();await new Promise(r=>server.close(r));}
