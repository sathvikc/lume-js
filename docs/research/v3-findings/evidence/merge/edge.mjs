import http from 'node:http';import fs from 'node:fs';import path from 'node:path';import{createRequire}from'node:module';
const here=import.meta.dirname;const{chromium}=createRequire(path.join(here,'../h/x.js'))('playwright');
const srv=http.createServer((q,r)=>{const p=q.url;if(p==='/merge.js'||p.startsWith('/lume/')){r.setHeader('content-type','text/javascript');return r.end(fs.readFileSync(p==='/merge.js'?here+p:path.join(here,'lume-src',p.slice(6))))}r.setHeader('content-type','text/html');r.end('<!doctype html><script type=importmap>{"imports":{"lume-js":"/lume/index.js","lume-js/addons":"/lume/addons/index.js"}}</script><div id=root></div>')});
await new Promise(s=>srv.listen(0,s));const b=await chromium.launch();const p=await b.newPage();await p.goto('http://localhost:'+srv.address().port+'/');
console.log(await p.evaluate(async()=>{const{mergeLive}=await import('/merge.js');const conf=[];addEventListener('lume:conflict',e=>conf.push(e.target.name));
const H=(c,n)=>`<form id=f><input type=color name=c value="${c}"><input type=number name=n value="${n}"></form>`;
root.innerHTML=H('RED','01');mergeLive(root);root.innerHTML=H('#0000ff','2');await new Promise(r=>setTimeout(r,30));
return JSON.stringify({untouchedColor:f.c.value,expected:'#0000ff',number:f.n.value,falseConflicts:conf})}));
await b.close();srv.close();
