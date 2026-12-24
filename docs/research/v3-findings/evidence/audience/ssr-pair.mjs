// lume-ssr (evolution/standalone-ssr) rendering for lume-js in a real browser.
// Usage: node ssr-pair.mjs <lume-ssr checkout> <lume.global.js>
import { createRequire } from 'node:module'; import { execSync } from 'node:child_process'; import { resolve } from 'node:path';
const { chromium } = createRequire('/x.js')(execSync('npm root -g').toString().trim() + '/playwright');
const { h, renderToString, serializeState } = await import(resolve(process.argv[2], 'src/index.js'));
const field = (qty, note) => h('form', null, h('input', { name: 'qty', 'data-bind': 'qty', value: qty }), h('input', { name: 'note', 'data-bind': 'note', value: note }));
const first = await renderToString(field('1', 'old')), next = await renderToString(field('5', 'new'));
const seed = serializeState({ qty: '1', note: 'old' });
const b = await chromium.launch(); console.log('chromium', b.version());
const open = async () => { const p = await b.newPage(); await p.setContent(`<main>${first}</main>${seed}`); return p; };
const js = p => p.addScriptTag({ path: process.argv[3] });
const vals = p => p.$$eval('input', i => i.map(x => x.value));
let p = await open(); await js(p);
console.log('default ids match:', await p.evaluate(() => 'qty' in Lume.hydrateState()));
p = await open(); await p.fill('[name=qty]', '3'); await js(p);
const bind = pg => pg.evaluate(() => { window.s = Lume.state(Lume.hydrateState('#__lume_state__')); Lume.bindLive(document.querySelector('main'), s, { immediate: true }); });
await bind(p); console.log('typed 3 before startup, then bound:', await vals(p));
p = await open(); await js(p); await bind(p);
await p.evaluate(html => { document.querySelector('main').innerHTML = html; }, next); await p.waitForTimeout(50);
console.log('server sends qty 5, note new; nobody edited; page shows:', await vals(p));
p = await open(); await js(p); await bind(p); await p.fill('[name=qty]', '3');
await p.evaluate(html => { document.querySelector('main').innerHTML = html; }, next); await p.waitForTimeout(50);
console.log('user typed 3, server sends 5 and new; page shows:', await vals(p), 'store:', await p.evaluate(() => ({ ...s, $subscribe: undefined, $beforeFlush: undefined })));
await b.close();
