import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { createServer } from 'node:http';
import { once } from 'node:events';
import { chromium } from '@playwright/test';
import { buildAssets, here, hash } from './assets.mjs';

const variants = ['package-bundle', 'source-bundle', 'compiled'];
const { assets, evidence } = await buildAssets(['form'], variants);
const html = readFileSync(resolve(here, 'fixtures/form/island.html'), 'utf8');
const server = createServer((req, res) => {
  const url = new URL(req.url, 'http://127.0.0.1');
  if (url.pathname === '/submit') {
    res.writeHead(200, { 'content-type': 'application/json; charset=utf-8' });
    return res.end(JSON.stringify([...url.searchParams.entries()]));
  }
  const asset = assets.get(url.pathname);
  if (!asset) return res.writeHead(404).end();
  res.writeHead(200, { 'content-type': asset.type, 'cache-control': 'no-store',
    'content-security-policy': "default-src 'none'; script-src 'self'; base-uri 'none'; object-src 'none'; form-action 'self'" });
  res.end(asset.content);
});
server.listen(0, '127.0.0.1');
await once(server, 'listening');
const origin = 'http://127.0.0.1:' + server.address().port;
const browser = await chromium.launch({ executablePath: process.env.CHROMIUM, args: ['--no-sandbox'] });

async function setup(page) {
  await page.evaluate(async () => {
    const module = await import(new URL('./app.js', location.href).href);
    let root = document.querySelector('#island');
    let dispose = module.dispose;
    let records = [], events = [];
    const observer = new MutationObserver(items => records.push(...items));
    const capture = event => {
      const target = event.target;
      events.push({ type: event.type, id: target.id, trusted: event.isTrusted,
        value: target.value ?? null, composing: event.isComposing ?? null,
        inputType: event.inputType ?? null, data: event.data ?? null,
        readout: root.querySelector('#queryReadout').textContent });
    };
    function attach() {
      observer.disconnect();
      records = []; events = [];
      observer.observe(root, { subtree: true, attributes: true, attributeOldValue: true,
        characterData: true, characterDataOldValue: true, childList: true });
      for (const type of ['input', 'change', 'compositionstart', 'compositionupdate', 'compositionend', 'reset', 'submit']) root.addEventListener(type, capture);
      root.addEventListener('invalid', capture, true);
    }
    const controlIds = ['query', 'mirror', 'amount', 'archived', 'archivedMirror', 'period', 'notes'];
    const outIds = ['queryReadout', 'amountReadout', 'archiveReadout', 'periodReadout', 'notesReadout'];
    function element(id) { return root.querySelector('#' + id); }
    function number(value) { return Object.is(value, -0) ? '-0' : String(value); }
    function state(name) {
      const controls = Object.fromEntries(controlIds.map(id => {
        const el = element(id);
        return [id, { value: el.value, type: el.type, checked: el.type === 'checkbox' ? el.checked : null,
          number: el.type === 'number' ? number(el.valueAsNumber) : null,
          selection: [el.selectionStart ?? null, el.selectionEnd ?? null],
          selected: el.tagName === 'SELECT' ? el.selectedIndex : null,
          disabled: el.disabled, required: el.required, valid: el.validity.valid,
          badInput: el.validity.badInput, missing: el.validity.valueMissing }];
      }));
      const readouts = Object.fromEntries(outIds.map(id => [id, { text: element(id).textContent, children: element(id).childElementCount }]));
      const all = records.concat(observer.takeRecords());
      records = [];
      const mutations = all.map(m => ({ type: m.type, id: m.target.nodeType === 3 ? m.target.parentElement?.id ?? null : m.target.id,
        attr: m.attributeName, old: m.oldValue, added: m.addedNodes.length, removed: m.removedNodes.length }));
      const eventTrace = events; events = [];
      return { name, controls, readouts, active: document.activeElement.id, fields: [...new FormData(root).entries()],
        mutations, events: eventTrace };
    }
    function emit(id, value, bubbles = true, type = 'input') {
      const el = element(id);
      el.value = value;
      el.dispatchEvent(type === 'input' ? new InputEvent('input', { bubbles, inputType: 'insertText', data: value }) : new Event(type, { bubbles }));
    }
    function click(id) { element(id).click(); }
    function resetNative() { root.reset(); }
    function stop() { dispose(); }
    function remount() { dispose = module.mount(root); }
    function replace(html) {
      const old = root;
      const oldReadouts = outIds.map(id => old.querySelector('#' + id).textContent);
      dispose();
      const fresh = new DOMParser().parseFromString(html, 'text/html').body.firstElementChild;
      root = document.importNode(fresh, true);
      old.replaceWith(root);
      attach();
      dispose = module.mount(root);
      old.querySelector('#query').value = 'detached';
      old.querySelector('#query').dispatchEvent(new InputEvent('input', { bubbles: true, data: 'detached' }));
      for (const button of old.querySelectorAll('button[type=button]')) button.click();
      return () => oldReadouts.every((text, i) => old.querySelector('#' + outIds[i]).textContent === text);
    }
    attach();
    window.formProbe = { state, emit, click, resetNative, stop, remount, replace, element, mount: module.mount };
  });
}

async function exercise(page) {
  await setup(page);
  const trace = [];
  const snap = async name => {
    const row = await page.evaluate(name => window.formProbe.state(name), name);
    trace.push(row);
    return row;
  };
  const value = (row, key) => row.readouts[key].text;
  const initial = await snap('initial');
  assert.equal(initial.controls.query.value, 'Ready');
  assert.equal(initial.controls.amount.value, '0');
  assert.equal(initial.controls.period.value, 'week');
  assert.equal(initial.controls.archived.checked, false);

  // Real native text editing and caret preservation.
  await page.getByRole('searchbox', { name: 'Search' }).fill('abc');
  await page.locator('#query').evaluate(el => el.setSelectionRange(1, 2));
  await page.keyboard.type('Z');
  const caret = await snap('replace selection with native key');
  assert.equal(caret.controls.query.value, 'aZc');
  assert.equal(caret.controls.mirror.value, 'aZc');
  assert.deepEqual(caret.controls.query.selection, [2, 2]);
  await page.keyboard.insertText('<&>');
  const literal = await snap('literal markup text');
  assert.equal(value(literal, 'queryReadout'), 'aZ<&>c');
  assert.equal(literal.readouts.queryReadout.children, 0);

  // Actual Chrome DevTools IME composition commands; not an OS keyboard IME.
  await page.locator('#query').fill('');
  await snap('clear before composition');
  const cdp = await page.context().newCDPSession(page);
  await cdp.send('Input.imeSetComposition', { text: 'に', selectionStart: 1, selectionEnd: 1 });
  const compose1 = await snap('composition first');
  await cdp.send('Input.imeSetComposition', { text: '日本', selectionStart: 2, selectionEnd: 2 });
  const compose2 = await snap('composition update');
  await cdp.send('Input.insertText', { text: '日本' });
  const committed = await snap('composition commit');
  assert.equal(value(compose1, 'queryReadout'), 'に');
  assert.equal(value(compose2, 'queryReadout'), '日本');
  assert.equal(value(committed, 'queryReadout'), '日本');
  assert.ok([...compose1.events, ...compose2.events].some(e => e.type === 'input' && e.composing === true));
  assert.ok(committed.events.some(e => e.type === 'compositionend'));

  // Native number editing: an incomplete exponent exposes NaN while the
  // browser retains its editable internal text. A redundant assignment would
  // wipe the intermediate input and prevent the final 1e-3.
  await page.locator('#amount').focus();
  await page.keyboard.press('Control+A');
  await page.keyboard.type('1e-');
  const partial = await snap('partial exponent');
  assert.equal(partial.controls.amount.value, '');
  assert.equal(partial.controls.amount.number, 'NaN');
  assert.equal(partial.controls.amount.badInput, true);
  assert.equal(value(partial, 'amountReadout'), 'NaN');
  await page.keyboard.type('3');
  const exponent = await snap('completed exponent');
  assert.equal(exponent.controls.amount.value, '1e-3');
  assert.equal(exponent.controls.amount.number, '0.001');
  assert.equal(value(exponent, 'amountReadout'), '0.001');
  await page.evaluate(() => window.formProbe.emit('amount', '-0'));
  const negZero = await snap('negative zero');
  assert.equal(negZero.controls.amount.number, '0'); // This Chrome normalizes input -0 to +0.
  assert.equal(value(negZero, 'amountReadout'), '0');

  await page.getByRole('checkbox', { name: 'Include archived' }).check();
  const checked = await snap('native checkbox');
  assert.equal(value(checked, 'archiveReadout'), 'true');
  assert.equal(checked.controls.archivedMirror.checked, true);
  await page.getByRole('combobox', { name: 'Period' }).selectOption('month');
  const selected = await snap('native single select');
  assert.equal(value(selected, 'periodReadout'), 'month');
  await page.getByRole('textbox', { name: 'Notes' }).fill('Line A\nLine B');
  const notes = await snap('native textarea');
  assert.equal(value(notes, 'notesReadout'), 'Line A\nLine B');

  // Root delegation, not direct per-control listeners. Programmatic value
  // changes, change-only, nonbubbling input and stopped input do not notify.
  const delegation = await page.evaluate(async () => {
    const p = window.formProbe;
    const out = [];
    p.element('query').value = 'programmatic';
    await Promise.resolve(); out.push(p.state('programmatic only'));
    p.emit('query', 'change-only', true, 'change');
    await Promise.resolve(); out.push(p.state('change only'));
    p.emit('query', 'nonbubbling', false);
    await Promise.resolve(); out.push(p.state('nonbubbling input'));
    p.element('query').addEventListener('input', e => e.stopPropagation(), { once: true });
    p.emit('query', 'stopped');
    await Promise.resolve(); out.push(p.state('stopped input'));
    p.emit('query', 'pending');
    out.push(p.state('delegated input before microtask'));
    p.click('branch');
    out.push(p.state('batch reads pending input and branch'));
    await Promise.resolve(); out.push(p.state('scheduled turn after batch'));
    return out;
  });
  trace.push(...delegation);
  for (const row of delegation.slice(0, 5)) assert.equal(value(row, 'queryReadout'), '日本');
  assert.equal(value(delegation[5], 'queryReadout'), 'pending');
  assert.equal(value(delegation[5], 'notesReadout'), 'Archive included: pending');
  assert.equal(delegation[5].controls.amount.required, false);
  assert.equal(delegation[5].controls.period.disabled, true);
  assert.equal(delegation[5].controls.notes.disabled, true);
  assert.equal(delegation[5].controls.notes.required, false);
  assert.ok(!delegation[5].fields.some(([name]) => name === 'period' || name === 'notes'));

  await page.getByRole('button', { name: 'Apply preset' }).focus();
  await page.keyboard.press('Enter');
  const preset = await snap('keyboard preset');
  assert.equal(value(preset, 'queryReadout'), '<report> & ready');
  assert.equal(preset.readouts.queryReadout.children, 0);
  assert.equal(preset.controls.notes.value, 'Line one\nLine two');
  assert.equal(preset.active, 'preset');

  await page.evaluate(() => window.formProbe.resetNative());
  const nativeReset = await snap('native reset without state reset');
  assert.equal(nativeReset.controls.query.value, '');
  assert.equal(nativeReset.controls.archived.checked, false);
  await page.evaluate(() => window.formProbe.click('branch'));
  const afterReset = await snap('state still used after native reset');
  assert.equal(value(afterReset, 'notesReadout'), 'Archive included: <report> & ready');

  await page.getByRole('button', { name: 'Clear filters' }).click();
  const cleared = await snap('application clear');
  assert.equal(cleared.controls.query.value, '');
  assert.equal(cleared.controls.period.value, '');
  assert.equal(cleared.controls.amount.value, '');
  assert.equal(cleared.controls.amount.required, true);
  const invalidUrl = page.url();
  await page.getByRole('button', { name: 'Run report' }).click();
  const invalid = await snap('native invalid submission');
  assert.equal(page.url(), invalidUrl);
  assert.deepEqual(invalid.events.filter(e => e.type === 'invalid').map(e => e.id), ['query', 'amount', 'period', 'notes']);
  await page.getByRole('checkbox', { name: 'Archive mirror' }).check();
  const oneWay = await snap('one-way checkbox does not write state');
  assert.equal(oneWay.controls.archivedMirror.checked, true);
  assert.equal(value(oneWay, 'archiveReadout'), 'false');

  const cleanup = await page.evaluate(async html => {
    const p = window.formProbe;
    const rows = [];
    p.emit('query', 'retired'); p.stop(); p.stop();
    await Promise.resolve(); rows.push(p.state('dispose pending input'));
    p.emit('query', 'after-dispose'); p.click('preset');
    await Promise.resolve(); rows.push(p.state('disposed controls inert'));
    p.remount(); rows.push(p.state('same root remount'));
    p.emit('query', 'new'); await Promise.resolve(); rows.push(p.state('same root input'));
    for (let i = 0; i < 3; i++) {
      const unchanged = p.replace(html);
      await Promise.resolve();
      if (!unchanged()) throw Error('Detached root still receives reactive updates');
      rows.push(p.state('navigation ' + i + ' remount'));
      p.emit('query', 'nav ' + i); await Promise.resolve(); rows.push(p.state('navigation ' + i + ' input'));
    }
    return rows;
  }, html);
  trace.push(...cleanup);
  assert.equal(value(cleanup[0], 'queryReadout'), '');
  assert.equal(value(cleanup[1], 'queryReadout'), '');
  assert.equal(value(cleanup[2], 'queryReadout'), 'Ready');
  assert.equal(value(cleanup[3], 'queryReadout'), 'new');
  for (let i = 0; i < 3; i++) assert.equal(value(cleanup[5 + 2 * i], 'queryReadout'), 'nav ' + i);

  await page.locator('#query').fill('Report & <safe>');
  await page.locator('#amount').fill('2.5');
  await page.locator('#archived').check();
  await page.locator('#period').selectOption('month');
  await page.locator('#notes').fill('Line A\nLine B');
  const beforeSubmit = await snap('valid form data');
  assert.deepEqual(beforeSubmit.fields, [['q', 'Report & <safe>'], ['amount', '2.5'], ['archived', 'yes'], ['period', 'month'], ['notes', 'Line A\nLine B']]);
  // Submit after recording any generated-only drift controls, via caller.
  return trace;
}

async function guardCheck(page) {
  return page.evaluate(() => {
    const p = window.formProbe;
    const checks = [];
    for (const mutate of [
      root => { root.querySelector('#query').type = 'file'; },
      root => { root.querySelector('#period').multiple = true; },
      root => { root.querySelector('#period option[value=month]').value = 'changed'; },
      root => { root.querySelector('#period').append(new Option('Extra','extra')); },
      root => { root.querySelector('#query').setAttribute('form','elsewhere'); },
      root => { root.querySelector('#query').setAttribute('data-bind','nested.path'); },
      root => { root.append(root.querySelector('#query').cloneNode(true)); },
      root => { root.querySelector('#notes').setAttribute('contenteditable','true'); },
      root => { root.querySelector('#query').setAttribute('name','querySelector'); },
      root => { root.querySelector('#notes').setAttribute('name','removeEventListener'); }
    ]) {
      const clone = document.querySelector('#island').cloneNode(true);
      mutate(clone);
      const shape = root => [root.outerHTML, [...root.elements].map(el => [el.value, el.checked ?? null])];
      const before = JSON.stringify(shape(clone));
      try { p.mount(clone); throw Error('Unexpected mount'); }
      catch (error) {
        if (!String(error.message).startsWith('Static island')) throw error;
        checks.push({ diagnostic: error.message, unchanged: before === JSON.stringify(shape(clone)) });
      }
    }
    return checks;
  });
}

try {
  let baseline;
  for (const variant of variants) {
    const page = await browser.newPage();
    const errors = [];
    page.on('pageerror', error => errors.push(error.message));
    page.on('console', msg => { if (msg.type() === 'error') errors.push(msg.text()); });
    const response = await page.goto(`${origin}/form/${variant}/index.html`);
    assert.equal(response.status(), 200);
    const trace = await exercise(page);
    if (variant === 'compiled') {
      const guard = await guardCheck(page);
      assert.equal(guard.length, 10);
      assert.ok(guard.every(c => c.unchanged));
      evidence.form.guard = guard;
    }
    const navigation = page.waitForURL(url => url.pathname === '/submit');
    await page.getByRole('button', { name: 'Run report' }).click();
    await navigation;
    const submitted = JSON.parse(await page.locator('body').textContent());
    assert.deepEqual(submitted, [['q', 'Report & <safe>'], ['amount', '2.5'], ['archived', 'yes'], ['period', 'month'], ['notes', 'Line A\r\nLine B']]);
    const result = { trace, submitted };
    if (!baseline) baseline = result;
    else assert.deepEqual(result, baseline, variant);
    assert.deepEqual(errors, []);
    await page.close();
  }
  evidence.form.trace = baseline.trace;
  evidence.form.submitted = baseline.submitted;
  evidence.form.traceSha256 = hash(JSON.stringify(baseline));
  console.log(JSON.stringify({ node: process.version, browser: browser.version(), fixtures: evidence }, null, 2));
} finally {
  await browser.close();
  await new Promise(resolve => { server.close(resolve); server.closeAllConnections(); });
}
