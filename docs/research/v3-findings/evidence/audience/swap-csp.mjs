import { createRequire } from 'module'; const require = createRequire('/opt/x.js');
import http from 'http'; import fs from 'fs'; import { execSync } from 'child_process';
let pw; try { pw = require('playwright'); } catch { pw = require(execSync('npm root -g').toString().trim() + '/playwright'); }
// Usage: node swap-csp.mjs <dir of unpacked npm tarballs, named as below> <htmx.org 4 dist dir>
const S=process.argv[2]+'/', H=process.argv[3]+'/';
const files={ '/hx-csp.js':H+'ext/hx-csp.min.js', '/lume.js':S+'lume-js-2.8.0/package/dist/lume.global.js','/alpine.js':S+'alpinejs-3.17.6/package/dist/cdn.min.js','/alpine-csp.js':S+'alpinejs-csp-3.17.6/package/dist/cdn.min.js','/petite.js':S+'petite-vue-0.4.1/package/dist/petite-vue.iife.js','/htmx4.js':H+'htmx.min.js','/hx-live.js':H+'ext/hx-live.min.js','/htmx2.js':S+'htmx.org-2.0.11/package/dist/htmx.min.js' };
const N='nonce="n1"';
// page: +1 button outside the swapped region; region shows count; swap through htmx; then +1 again
const swap='<button id="swap" hx-get="/frag" hx-target="#r" hx-swap="innerHTML">swap</button>';
const cases={
 'lume bindLive + htmx2':{ page:`<main id="m"><button id="inc" data-onclick="inc">+</button>${swap}<div id="r"><b class="c" data-bind="count"></b></div></main><script ${N} src="/htmx2.js"></script><script ${N} src="/lume.js"></script><script ${N}>const s=Lume.state({count:0,inc(){s.count++}});Lume.bindLive(document.body,s,{handlers:[Lume.on('click')]})</script>`, frag:'<b class="c" data-bind="count"></b>' },
 'alpine, x-data outside region + htmx2':{ page:`<main x-data="{count:0}"><button id="inc" @click="count++">+</button>${swap}<div id="r"><b class="c" x-text="count"></b></div></main><script ${N} src="/htmx2.js"></script><script ${N} defer src="/alpine.js"></script>`, frag:'<b class="c" x-text="count"></b>' },
 'alpine, x-data inside region + htmx2':{ page:`<main>${swap}<div id="r"><div x-data="{count:0}"><button id="inc" @click="count++">+</button><b class="c" x-text="count"></b></div></div></main><script ${N} src="/htmx2.js"></script><script ${N} defer src="/alpine.js"></script>`, frag:'<div x-data="{count:0}"><button id="inc" @click="count++">+</button><b class="c" x-text="count"></b></div>' },
 'alpine CSP build, outside region + htmx2':{ page:`<main x-data="{count:0}"><button id="inc" @click="count++">+</button>${swap}<div id="r"><b class="c" x-text="count"></b></div></main><script ${N} src="/htmx2.js"></script><script ${N} defer src="/alpine-csp.js"></script>`, frag:'<b class="c" x-text="count"></b>' },
 'petite-vue + htmx2':{ page:`<main v-scope="{count:0}"><button id="inc" @click="count++">+</button>${swap}<div id="r"><b class="c" v-text="count"></b></div></main><script ${N} src="/htmx2.js"></script><script ${N} src="/petite.js"></script><script ${N}>PetiteVue.createApp().mount()</script>`, frag:'<b class="c" v-text="count"></b>' },
 'htmx4 + hx-live, data-count outside region':{ page:`<main data-count="0"><button id="inc" hx-on:click="data.count++">+</button>${swap}<div id="r"><b class="c" :text-content="data.count" hx-live="this.textContent = data.count"></b></div></main><script ${N} src="/htmx4.js"></script><script ${N} src="/hx-live.js"></script>`, frag:'<b class="c" hx-live="this.textContent = data.count"></b>' },
 'htmx4 + hx-live + hx-csp safeEval':{ page:`<meta name="htmx-config" content='extensions:"hx-csp,hx-live",safeEval:true'><main data-count="0"><button id="inc" hx-nonce="n1" hx-on:click="data.count++">+</button><button id="swap" hx-nonce="n1" hx-get="/frag" hx-target="#r" hx-swap="innerHTML">swap</button><div id="r"><b class="c" hx-nonce="n1" hx-live="this.textContent = data.count"></b></div></main><script ${N} src="/htmx4.js"></script><script ${N} src="/hx-csp.js"></script><script ${N} src="/hx-live.js"></script>`, frag:'<b class="c" hx-nonce="n2" hx-live="this.textContent = data.count"></b>' },
};
let cur, csp; const srv=http.createServer((q,r)=>{ const f=files[q.url]; if(f){r.setHeader('content-type','text/javascript');return r.end(fs.readFileSync(f))}
 r.setHeader('content-type','text/html'); if(q.url=='/frag')return (r.setHeader('content-security-policy',"script-src 'nonce-n2'"),r.end(cur.frag)); if(q.url=='/favicon.ico')return r.end();
 if(csp)r.setHeader('content-security-policy',"script-src 'nonce-n1'"); r.end('<!doctype html><title>t</title><body>'+cur.page)}).listen(0);
const port=srv.address().port; const b=await pw.chromium.launch(); console.log('chromium',b.version());
for(const strict of [false,true]) for(const [n,c] of Object.entries(cases)){ cur=c; csp=strict; const p=await b.newPage(); const errs=[]; p.on('pageerror',e=>errs.push(e.message.slice(0,80))); p.on('console',m=>m.type()=='error'&&errs.push(m.text().slice(0,80)));
 const read=()=>p.locator('.c').first().textContent({timeout:800}).catch(()=>'?'); const click=s=>p.click(s,{timeout:800}).catch(()=>{}); const w=()=>p.waitForTimeout(250);
 await p.goto(`http://localhost:${port}/`); await w(); await click('#inc'); await click('#inc'); await w(); const a=await read(); await click('#swap'); await w(); const s=await read(); await click('#inc'); await w(); const z=await read();
 console.log(JSON.stringify({csp:strict?'nonce, no unsafe-eval':'none',case:n,after2clicks:a,afterSwap:s,afterThirdClick:z,err:errs[0]||''})); await p.close(); }
await b.close(); srv.close();
