import fs from 'node:fs';
import path from 'node:path';
import assert from 'node:assert/strict';
import {execFileSync} from 'node:child_process';
import {createHash} from 'node:crypto';
import {createServer} from 'node:http';
import {chromium} from '../compiler-guard-replay/docs-exact/node_modules/playwright/index.mjs';
const repo=path.resolve('repo'),app=path.join(repo,'apps/lume-js'),assets=path.join(repo,'assets'),cdn=fs.readFileSync('cdn-lume.global.js'),fixture=fs.readFileSync(path.join(assets,'mocks/weather-data.json'));
const sha=x=>createHash('sha256').update(x).digest('hex');
assert.equal(execFileSync('git',['-C',repo,'rev-parse','HEAD'],{encoding:'utf8'}).trim(),'f43051c342b14f0d7e5af3989b338a1b1f2140a3');
execFileSync('git',['-C',repo,'diff','--exit-code','HEAD']);
assert.equal(sha(cdn),'e1d48ce280e2feaa3ac9f839a7075afd49fbf68244aff758fa5f9f579dccdac3');
assert.deepEqual(cdn,fs.readFileSync('pinned/package/dist/lume.global.js'));
const mime={'.html':'text/html','.js':'text/javascript','.css':'text/css','.json':'application/json','.ico':'image/x-icon'};
const server=createServer((q,r)=>{try{
 const url=new URL(q.url,'http://127.0.0.1');const rel=url.pathname==='/'?'index.html':url.pathname.slice(1);
 const base=rel.startsWith('public/')?assets:app,file=path.resolve(base,rel.startsWith('public/')?rel.slice(7):rel);
 if(!file.startsWith(base+'/'))throw Error('path outside fixture');
 const bytes=fs.readFileSync(file);r.writeHead(200,{'content-type':mime[path.extname(file)]??'application/octet-stream'});r.end(bytes);
}catch{r.writeHead(404).end()}});
await new Promise(r=>server.listen(0,'127.0.0.1',r));const origin='http://127.0.0.1:'+server.address().port;
const browser=await chromium.launch({executablePath:'../compiler-guard-replay/browser-shell/chrome-headless-shell-linux64/chrome-headless-shell',args:['--no-sandbox','--disable-dev-shm-usage']});
const context=await browser.newContext({viewport:{width:390,height:844},locale:'en-US',timezoneId:'UTC'});
const external=[],errors=[],checks=[];let hold=null,shorten=false,blockedMock=false,requests=0;
try{
 const page=await context.newPage();page.on('pageerror',e=>errors.push(e.message));
 await context.route('**/*',async route=>{
  const url=route.request().url();
  if(url==='https://cdn.jsdelivr.net/npm/lume-js@2.2.1/dist/lume.global.js'){external.push('pinned-CDN-fulfilled-locally');return route.fulfill({contentType:'text/javascript',body:cdn});}
  if(!url.startsWith(origin+'/')){external.push('blocked:'+new URL(url).origin);return route.abort();}
  if(url.endsWith('/public/mocks/weather-data.json')){
   requests++;
   if(hold&&!hold.route){hold.route=route;return;}
   if(blockedMock){blockedMock=false;return route.fulfill({status:500,body:'fixture failure'});}
   if(shorten){shorten=false;const data=JSON.parse(fixture);for(const k of Object.keys(data.daily))if(Array.isArray(data.daily[k]))data.daily[k]=data.daily[k].slice(0,5);return route.fulfill({contentType:'application/json',body:JSON.stringify(data)});}
  }
  return route.continue();
 });
 await page.addInitScript(()=>{
  window.__scrolls=[];const native=Element.prototype.scrollIntoView;Element.prototype.scrollIntoView=function(...args){if(this.matches('[data-testid=forecast-item]'))window.__scrolls.push({label:this.getAttribute('aria-label'),connected:this.isConnected});return native.apply(this,args)};
  window.__geoAttempts=0;if(navigator.geolocation)Object.defineProperty(navigator.geolocation,'getCurrentPosition',{value(){window.__geoAttempts++;throw Error('unexpected geolocation')}});
 });
 await page.goto(origin+'/?mock=true');const row=page.getByTestId('forecast-item'),loc=page.getByTestId('current-location'),input=page.getByTestId('search-input'),button=page.getByTestId('search-button');
 const waitCity=async city=>{await loc.filter({hasText:city}).waitFor({state:'visible'});await page.getByTestId('loading').waitFor({state:'hidden'});};
 const snap=async label=>({label,...await page.evaluate(()=>{const q=x=>document.querySelector('[data-testid="'+x+'"]'),rows=[...document.querySelectorAll('[data-testid=forecast-item]')];return {location:q('current-location').textContent.trim(),visible:q('weather-content').checkVisibility(),loading:q('loading').checkVisibility(),error:q('error').checkVisibility(),errorText:q('error').textContent.trim(),count:rows.length,active:rows.map(r=>r.classList.contains('active')),focus:document.activeElement?.getAttribute('aria-label'),input:q('search-input').value,button:q('search-button').textContent.trim(),saved:localStorage.getItem('weather-app-location'),scrolls:window.__scrolls.slice(),geoAttempts:window.__geoAttempts}})});
 const search=async city=>{await input.fill(city);await button.click();};
 await waitCity('London');assert.equal(await row.count(),7);checks.push(await snap('initial repository mock'));
 await page.evaluate(()=>{window.__originalRows=[...document.querySelectorAll('[data-testid=forecast-item]')]});
 await row.nth(1).focus();await row.nth(1).press('Enter');await page.waitForFunction(()=>document.querySelectorAll('.forecast-item.active').length===1);await page.waitForFunction(()=>window.__scrolls.length===1);
 const expanded=await snap('keyboard expand');assert.equal(expanded.active[1],true);assert.match(expanded.focus,/View detailed forecast/);assert.equal(expanded.scrolls[0].connected,true);checks.push(expanded);
 await row.nth(1).press('Space');await page.waitForFunction(()=>!document.querySelector('.forecast-item.active'));checks.push(await snap('keyboard collapse'));
 await search('Tokyo');await page.getByTestId('loading').waitFor({state:'visible'});checks.push(await snap('ordinary search loading'));await waitCity('Tokyo');
 const same=await page.evaluate(()=>[...document.querySelectorAll('[data-testid=forecast-item]')].every((n,i)=>n===window.__originalRows[i]));assert(same);checks.push({...await snap('Tokyo key reuse'),allOriginalRows:same});
 await search('Invalid123');await page.getByTestId('error').waitFor({state:'visible'});checks.push(await snap('invalid city error'));
 await search('Paris');await waitCity('Paris');checks.push(await snap('recover valid search'));
 // Drive the exact app entry function directly to force overlapping calls.
 // The user button is disabled during loading; this is an explicit race control.
 hold={route:null};await page.evaluate(()=>{window.__older=loadWeather('Tokyo')});for(let i=0;!hold.route&&i<500;i++)await new Promise(r=>setTimeout(r,10));assert(hold.route,'old mocked response did not arrive');
 await page.evaluate(()=>{window.__newer=loadWeather('New York')});await waitCity('New York');await hold.route.fulfill({contentType:'application/json',body:fixture});hold=null;await page.evaluate(()=>Promise.all([window.__older,window.__newer]));assert.match(await loc.textContent(),/New York/);checks.push(await snap('late stale response ignored'));
 shorten=true;await search('London');await waitCity('London');assert.equal(await row.count(),5);const retained=await page.evaluate(()=>({same:[...document.querySelectorAll('[data-testid=forecast-item]')].every((n,i)=>n===window.__originalRows[i]),removed:window.__originalRows.slice(5).every(n=>!n.isConnected)}));assert(retained.same&&retained.removed);checks.push({...await snap('five-day response removes only two original nodes'),...retained});
 const retired=await page.evaluate(async()=>{const removed=window.__originalRows[6],before=removed.className;store.activeForecastIndex=6;await Promise.resolve();const unchanged=before===removed.className&&!removed.classList.contains('active');store.activeForecastIndex=null;await Promise.resolve();return unchanged});assert(retired);checks.push({...await snap('removed row no longer reacts to index subscription'),retiredSubscriptionUnchanged:retired});
 await search('Tokyo');await waitCity('Tokyo');assert.equal(await row.count(),7);const grown=await page.evaluate(()=>({retained:[...document.querySelectorAll('[data-testid=forecast-item]')].slice(0,5).every((n,i)=>n===window.__originalRows[i]),fresh:[...document.querySelectorAll('[data-testid=forecast-item]')].slice(5).every(n=>!window.__originalRows.includes(n))}));assert(grown.retained&&grown.fresh);checks.push({...await snap('seven-day response restores fresh keys'),...grown});
 blockedMock=true;await search('London');await page.getByTestId('error').waitFor({state:'visible'});checks.push(await snap('mock HTTP error'));await search('Tokyo');await waitCity('Tokyo');
 await page.reload();await waitCity('Tokyo');checks.push(await snap('reload saved location'));assert.equal(external.filter(x=>x.startsWith('blocked:')).length,0);assert.equal(errors.length,0,JSON.stringify(errors));assert(checks.every(x=>x.geoAttempts===0));
 await page.screenshot({path:'weather-baseline.png',fullPage:true});
 execFileSync('git',['-C',repo,'diff','--exit-code','HEAD']);const sourceSha256=Object.fromEntries(['index.html','js/app.js','js/weather-utils.js','js/weather-service.js'].map(f=>[f,sha(fs.readFileSync(path.join(app,f)))]));
 console.log(JSON.stringify({sourceSha256,revision:'f43051c342b14f0d7e5af3989b338a1b1f2140a3',cdnSha256:sha(cdn),fixtureSha256:sha(fixture),browser:browser.version(),requests,external,errors,checks},null,2));
}finally{await context.close();await browser.close();await new Promise(r=>server.close(r))}
