// Native <template for>: one held-open HTTP response, no client transport JS.
import http from 'node:http'; import fs from 'node:fs'; import path from 'node:path'; import { createRequire } from 'node:module';
const here = import.meta.dirname; const { chromium } = createRequire(path.join(here, '../h/x.js'))('playwright');
const F = (q, a) => `<form id="order"><input id="qty" name="qty" data-bind="qty" value="${q}"><input id="address" name="address" data-bind="address" value="${a}"></form>`;
let flush, mode;
const srv = http.createServer((q, r) => { const p = q.url;
  if (p === '/merge.js' || p.startsWith('/lume/')) { r.setHeader('content-type', 'text/javascript'); return r.end(fs.readFileSync(p === '/merge.js' ? here + p : path.join(here, 'lume-src', p.slice(6)))); }
  if (p !== '/') return r.end();
  r.setHeader('content-type', 'text/html');
  const boot = mode === 'none' ? '' : `<script async type="module">import {state} from 'lume-js';import {bindLive} from 'lume-js/addons';import {mergeLive} from '/merge.js';window.store=state({qty:'1000',address:'Old St'});${mode}(document.querySelector('#root'),store,{immediate:true});window.ready=1</script>`;
  r.write(`<!doctype html><script>conf=[];addEventListener('lume:conflict',e=>conf.push(e.detail))</script><script type="importmap">{"imports":{"lume-js":"/lume/index.js","lume-js/addons":"/lume/addons/index.js"}}</script><div id="root"><?start name="f">${F('1000', 'Old St')}<?end></div>${boot}` + ' '.repeat(2000));
  flush = (q, a) => r.end(`<template for="f">${F(q, a)}</template>`); });
await new Promise(s => srv.listen(0, s)); const br = await chromium.launch();
for (mode of ['none', 'bindLive', 'mergeLive']) for (const q of ['1000', '7']) {
  const p = await br.newPage(); p.on('pageerror', e => console.log('ERR', e.message));
  await p.goto(`http://localhost:${srv.address().port}/`, { waitUntil: 'commit' }); await p.waitForSelector('#address');
  if (mode !== 'none') await p.waitForFunction('window.ready', null, { timeout: 5000 });
  await p.focus('#qty'); await p.evaluate(() => qty.setSelectionRange(2, 2)); await p.waitForTimeout(30); await p.keyboard.type('5'); await p.waitForTimeout(30);
  flush(q, 'New St'); await p.waitForTimeout(250); await p.keyboard.type('9'); // keep typing after the patch
  console.log(mode, 'serverQty=' + q, JSON.stringify(await p.evaluate(() => ({ qty: qty.value, address: address.value, focus: document.activeElement.id, caret: document.activeElement.selectionStart, store: window.store && { ...store }, conf }))));
  await p.close(); }
await br.close(); srv.close();
