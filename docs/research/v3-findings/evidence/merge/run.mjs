import http from 'node:http'; import fs from 'node:fs'; import path from 'node:path'; import { createRequire } from 'node:module';
const here = import.meta.dirname, top = path.join(here, '..');
const pw = createRequire(path.join(top, 'h/x.js'))('playwright');
const nm = path.join(top, 'h/node_modules');
const files = {
  '/htmx2.js': nm + '/htmx.org/dist/htmx.js', '/htmx4.js': top + '/h4/node_modules/htmx.org/dist/htmx.js',
  '/idio-ext.js': nm + '/idiomorph/dist/idiomorph-ext.js', '/idio.js': nm + '/idiomorph/dist/idiomorph.js',
  '/alpine.js': nm + '/alpinejs/dist/cdn.js', '/alpine-morph.js': nm + '/@alpinejs/morph/dist/cdn.js',
  '/turbo.js': nm + '/@hotwired/turbo/dist/turbo.es2017-umd.js', '/datastar.js': top + '/h/vendor/datastar.js',
  '/morphlex.js': nm + '/morphlex/dist/morphlex.min.js', '/merge.js': here + '/merge.js' };
const V0 = { qty: '1000', address: 'Old St', discount: '0', note: 'n0', gift: false, ship: 'std', country: 'US' };
const esc = s => String(s).replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;');
// f(name) -> extra attributes per field ; fa -> form attributes
const form = (t, v) => { const a = n => t.f ? t.f(n) : ''; return `<form id="order" ${t.fa || ''}>
<input id="qty" name="qty" value="${esc(v.qty)}" ${a('qty')}><input id="address" name="address" value="${esc(v.address)}" ${a('address')}>
<input id="discount" name="discount" value="${esc(v.discount)}" ${a('discount')}><textarea id="note" name="note" ${a('note')}>${esc(v.note)}</textarea>
<input type="checkbox" id="gift" name="gift" ${v.gift ? 'checked' : ''} ${a('gift')}>
<input type="radio" id="std" name="ship" value="std" ${v.ship === 'std' ? 'checked' : ''} ${a('ship')}><input type="radio" id="exp" name="ship" value="exp" ${v.ship === 'exp' ? 'checked' : ''} ${a('ship')}>
<select id="country" name="country" ${a('country')}>${['US', 'CA', 'MX'].map(c => `<option value="${c}" ${v.country === c ? 'selected' : ''}>${c}</option>`).join('')}</select>
<button id="b" type="button">b</button></form>`; };
const S = u => `<script src="${u}"></script>`;
const lumeMap = `<script type="importmap">{"imports":{"lume-js":"/lume/index.js","lume-js/addons":"/lume/addons/index.js"}}</script>`;
const lumeBoot = (fn, extra = '') => lumeMap + extra + `<script type="module">import {state} from 'lume-js';import * as A from 'lume-js/addons';import {mergeLive} from '/merge.js';
 window.store=state(${JSON.stringify(V0)});${fn};window.ready=1</script>`;
const bindF = n => `data-bind="${n}"`;
const inner = html => { document.querySelector('#root').innerHTML = html; };
const idio = html => { Idiomorph.morph(document.querySelector('#order'), html, { morphStyle: 'outerHTML' }); };
const ds = ({ f, fa = '' } = {}) => ({ head: `<script type="module" src="/datastar.js"></script>`, f, fa, wrap: `data-on:patch__window="@get('/next')"`, send: () => dispatchEvent(new Event('patch')), boot: `<script>ready=1</script>` });
const htmx = (scripts, attrs, f) => ({ head: scripts + '<script>addEventListener("DOMContentLoaded",()=>ready=1)</script>', fa: `hx-get="/next" hx-trigger="patch" ${attrs}`, f, send: () => document.querySelector('#order').dispatchEvent(new Event('patch', { bubbles: true })) });
const turbo = f => ({ head: S('/turbo.js') + '<script>ready=1</script>', f, send: html => Turbo.renderStreamMessage(`<turbo-stream action="replace" method="morph" target="order"><template>${html}</template></turbo-stream>`) });
const only = (n, s) => x => x === n ? s : '';
const T = {
  'lume bindLive + innerHTML': { head: lumeBoot(`A.bindLive(root,store)`), f: bindF, send: inner },
  'lume bindLive + idiomorph': { head: lumeBoot(`A.bindLive(root,store)`, S('/idio.js')), f: bindF, send: idio },
  'htmx2+idiomorph default': htmx(S('/htmx2.js') + S('/idio-ext.js'), 'hx-ext="morph" hx-swap="morph:outerHTML"'),
  'htmx2+idiomorph ignoreActiveValue': htmx(S('/htmx2.js') + S('/idio-ext.js'), `hx-ext="morph" hx-swap="morph:{morphStyle:'outerHTML',ignoreActiveValue:true}"`),
  'htmx2 hx-preserve on qty': htmx(S('/htmx2.js') + S('/idio-ext.js'), 'hx-ext="morph" hx-swap="morph:outerHTML"', only('qty', 'hx-preserve="true"')),
  'htmx4 outerMorph': htmx(S('/htmx4.js'), 'hx-swap="outerMorph"'),
  'alpine morph (plain form)': { head: '<script defer src="/alpine-morph.js"></script><script defer src="/alpine.js"></script><script>document.addEventListener("alpine:initialized",()=>ready=1)</script>', fa: 'x-data', send: html => Alpine.morph(document.querySelector('#order'), html) },
  'alpine morph + x-model': { head: '<script defer src="/alpine-morph.js"></script><script defer src="/alpine.js"></script><script>document.addEventListener("alpine:initialized",()=>ready=1)</script>', fa: `x-data='${JSON.stringify(V0)}'`, f: n => `x-model="${n}"`, send: html => Alpine.morph(document.querySelector('#order'), html) },
  'datastar default': ds(),
  'datastar data-bind': ds({ f: n => `data-bind:${n}` }),
  'datastar ignore-morph on qty': ds({ f: only('qty', 'data-ignore-morph') }),
  'datastar preserve-attr value on qty': ds({ f: only('qty', 'data-preserve-attr="value"') }),
  'turbo8 stream morph': turbo(),
  'turbo8 permanent on qty': turbo(only('qty', 'data-turbo-permanent')),
  'morphlex preserveChanges': { head: `<script type="module">import {morph} from '/morphlex.js';window.mx=morph;window.ready=1</script>`, send: html => mx(document.querySelector('#order'), html, { preserveChanges: true }) },
  'PROTO mergeLive + innerHTML': { head: lumeBoot(`mergeLive(root,store)`), f: bindF, send: inner },
  'PROTO mergeLive + idiomorph': { head: lumeBoot(`mergeLive(root,store)`, S('/idio.js')), f: bindF, send: idio },
  'PROTO mergeLive + htmx4': { ...htmx(S('/htmx4.js') + lumeBoot(`mergeLive(root,store)`), 'hx-swap="outerMorph"', bindF) },
  'PROTO no store + innerHTML': { head: lumeBoot(`mergeLive(root)`), send: inner },
  'PROTO no store + turbo8': { ...turbo(), head: S('/turbo.js') + lumeBoot(`mergeLive(root)`) },
};
let last, cur, next, hold = null;
const srv = http.createServer((q, r) => {
  const p = q.url.split('?')[0];
  const js = files[p] || (p.startsWith('/lume/') && path.join(here, 'lume-src', p.slice(6)));
  if (js) { const go = () => { r.setHeader('content-type', 'text/javascript'); r.end(fs.readFileSync(js)); }; return hold ? hold.push(go) : go(); }
  r.setHeader('content-type', 'text/html');
  if (p === '/next') return r.end(form(cur, next));
  if (p === '/favicon.ico') return r.end();
  r.end(`<!doctype html><body><script>conf=[];addEventListener('lume:conflict',e=>conf.push(e.target.name+':'+JSON.stringify(e.detail)))</script><div id="root" ${cur.wrap || ''}>${form(cur, V0)}</div>${cur.head}${cur.boot || ''}</body>`);
});
await new Promise(s => srv.listen(0, s)); const url = `http://localhost:${srv.address().port}/`;
const br = await pw[process.env.B || 'chromium'].launch(); console.log(process.env.B || 'chromium', br.version());
const read = p => p.evaluate(() => { const g = i => document.getElementById(i); return { qty: g('qty').value, address: g('address').value, discount: g('discount').value, note: g('note').value, gift: g('gift').checked, ship: g('exp').checked ? 'exp' : g('std').checked ? 'std' : null, country: g('country').value, focus: document.activeElement.id || document.activeElement.tagName, caret: document.activeElement.selectionStart ?? null, conf: conf.slice(), store: window.store ? { ...store } : undefined }; });
const upd = async (page, t, patch) => { next = { ...next, ...patch }; await page.evaluate(`(${t.send})(${JSON.stringify(form(t, next))})`); await page.waitForTimeout(120); };
const open = async (t, late) => { cur = t; next = { ...V0 }; const page = await br.newPage(); page.errs = []; last = page; page.setDefaultTimeout(4000); page.on('pageerror', e => page.errs.push(e.message)); page.on('console', m => m.type() === 'error' && page.errs.push(m.text()));
  if (late) hold = []; await page.goto(url, { waitUntil: late ? 'commit' : 'load' }); if (!late) { await page.waitForFunction('window.ready'); await page.waitForTimeout(60); } return page; };
const typeQty = async p => { await p.focus('#qty'); await p.evaluate(() => qty.setSelectionRange(2, 2)); await p.waitForTimeout(20); await p.keyboard.type('5'); await p.waitForTimeout(30); }; // 1000 -> 10500, caret 3
const only1 = process.argv[2]; const out = {};
for (const [name, t] of Object.entries(T)) {
  if (only1 && !name.includes(only1)) continue;
  const R = out[name] = {}; let p, s;
  const errs = new Set();
  const run = async (k, late, fn) => { p = null; try { p = await open(t, late); R[k] = await fn(p); } catch (e) { R[k] = 'ERR ' + e.message.slice(0, 90); hold = null; p ||= last; } p.errs.forEach(e => errs.add(e)); await p.close(); };
  await run('focused', false, async p => { await typeQty(p); await upd(p, t, { address: 'New St', discount: '10' }); s = await read(p); return { draft: s.qty === '10500', focus: s.focus === 'qty', caret: s.caret === 3, others: s.address === 'New St' && s.discount === '10', store: s.store && s.store.address === 'New St' && s.store.qty === '10500' }; });
  await run('focusedConflict', false, async p => { await typeQty(p); await upd(p, t, { qty: '7', address: 'New St', discount: '10' }); s = await read(p); return { qty: s.qty, caret: s.focus + '@' + s.caret, others: s.address === 'New St' && s.discount === '10', signalled: s.conf.length }; });
  await run('blurredDraft', false, async p => { await typeQty(p); await p.focus('#b'); await upd(p, t, { address: 'New St' }); s = await read(p); return { draft: s.qty === '10500', others: s.address === 'New St' }; });
  await run('blurredConflict', false, async p => { await typeQty(p); await p.focus('#b'); await upd(p, t, { qty: '7' }); s = await read(p); return { qty: s.qty, signalled: s.conf.length }; });
  await run('controlsDraft', false, async p => { await p.fill('#note', 'mine'); await p.check('#gift'); await p.check('#exp'); await p.selectOption('#country', 'CA'); await p.focus('#b'); await upd(p, t, { address: 'New St' }); s = await read(p); return { note: s.note === 'mine', gift: s.gift, ship: s.ship === 'exp', country: s.country === 'CA', store: s.store && [s.store.gift, s.store.ship, s.store.country].join() }; });
  await run('controlsUntouchedUpdate', false, async p => { await upd(p, t, { note: 'n1', gift: true, ship: 'exp', country: 'MX' }); s = await read(p); return { note: s.note === 'n1', gift: s.gift, ship: s.ship === 'exp', country: s.country === 'MX', store: s.store && [s.store.gift, s.store.ship, s.store.country].join() }; });
  await run('saveThenServerChange', false, async p => { await typeQty(p); await p.focus('#b'); await upd(p, t, { qty: '10500' }); await upd(p, t, { qty: '42' }); s = await read(p); return { applied: s.qty === '42', conf: s.conf.length }; });
  await run('lateStartup', true, async p => { await p.waitForSelector('#qty'); await typeQty(p); const h = hold; hold = null; h.forEach(g => g()); await p.waitForFunction('window.ready'); await p.waitForTimeout(150); s = await read(p); return { draft: s.qty === '10500', caret: s.focus + '@' + s.caret, store: s.store?.qty }; });
  if (errs.size) R.errors = [...errs].map(e => e.slice(0, 160));
}
if (0) for (const [n, r] of Object.entries(out)) { console.log('\n## ' + n); for (const [k, v] of Object.entries(r)) console.log('  ' + k.padEnd(24), JSON.stringify(v)); }
fs.writeFileSync(path.join(here, `results-${process.env.B || 'chromium'}${only1 || ''}.json`), JSON.stringify(out, null, 1));
await br.close(); srv.close();
