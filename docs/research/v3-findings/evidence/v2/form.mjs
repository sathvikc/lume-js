import { chromium } from '../repo/node_modules/playwright/index.mjs';
import { readFileSync } from 'node:fs';
// usage: node form.mjs <repo checkout>/ <built dist>/ (Playwright import above is relative to the checkout)
const R=process.argv[2], D=process.argv[3];
const b=await chromium.launch();
for(const [label,third] of [['same valid','alice1'],['different valid','bobby2']]){
 const p=await b.newPage();p.on('pageerror',e=>console.log('ERR',e.message));
 await p.addInitScript(()=>{Math.random=()=>0.6;});
 const imports={'lume-js':'/index.min.mjs','lume-js/addons':'/addons.min.mjs','lume-js/handlers':'/handlers.min.mjs'};
 const html=readFileSync(R+'examples/form-heavy/index.html','utf8').replace(/<head>/,'<head><script type="importmap">'+JSON.stringify({imports})+'</script>');
 await p.route('**/*',r=>{const u=new URL(r.request().url()).pathname;
  if(u==='/')return r.fulfill({contentType:'text/html',body:html});
  if(u.endsWith('main.js'))return r.fulfill({contentType:'text/javascript',body:readFileSync(R+'examples/form-heavy/main.js','utf8')+'\nwindow.__s=store;'});
  if(Object.values(imports).includes(u))return r.fulfill({contentType:'text/javascript',path:D+u.slice(1)});
  return r.fulfill({status:204});});
 await p.goto('http://localhost/');
 const snap=t=>p.evaluate(t=>{const c=__s.ui.usernameCheck;return[t,__s.account.username,{isChecking:c.isChecking,isAvailable:c.isAvailable,checkedValue:c.checkedValue},'status='+document.querySelector('#usernameStatus').textContent,'success='+document.querySelector('#username').classList.contains('input-success'),'next.disabled='+document.querySelector('#nextBtn').disabled]},t).then(x=>console.log(label,JSON.stringify(x)));
 await p.evaluate(()=>{__s.ui.currentStep=2;__s.account.password=__s.account.confirm='Passw0rd!';});
 const set=v=>p.evaluate(async v=>{const i=document.querySelector('#username');i.value=v;i.dispatchEvent(new Event('input',{bubbles:true}));await new Promise(r=>setTimeout(r,10));},v);
 await set('alice1');await snap('valid pending');await set('ali');await snap('short, old pending');await p.waitForTimeout(900);await snap('short, old settled (STALE?)');
 await set(third);await snap('third immediately');await p.waitForTimeout(900);await snap('third settled');
}
await b.close();
