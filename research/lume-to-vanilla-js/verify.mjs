import assert from 'node:assert/strict';
import { chromium } from '@playwright/test';
import { readFileSync } from 'node:fs';
import { createServer } from 'node:http';
import { once } from 'node:events';
import { resolve } from 'node:path';

import { buildAssets, here, fixtures, variants, hash } from './assets.mjs';

const { assets, evidence } = await buildAssets();
const server = createServer((req, res) => {
  const asset = assets.get(req.url);
  if (!asset) return res.writeHead(404).end();
  if (!['GET', 'HEAD'].includes(req.method)) return res.writeHead(405, { allow: 'GET, HEAD' }).end();
  res.writeHead(200, { 'content-type': asset.type, 'content-security-policy': "default-src 'none'; script-src 'self'; base-uri 'none'; object-src 'none'", 'cache-control': 'no-store' });
  res.end(req.method === 'HEAD' ? '' : asset.content);
});
server.listen(0, '127.0.0.1');
await once(server, 'listening');
const origin = 'http://127.0.0.1:' + server.address().port;
const browser = await chromium.launch({ executablePath: process.env.CHROMIUM, args: ['--no-sandbox'] });

/** Browser-side interaction, held in one task around explicit microtask checkpoints. */
async function exercise({ fixture, html }) {
  const module = await import(new URL('./app.js', location.href).href);
  let root = document.querySelector('#island');
  let dispose = module.dispose;
  let first = new Map();
  let tracked = [];
  let records = [];
  const trace = [];
  const observer = new MutationObserver(items => records.push(...items));
  const element = id => root.querySelector('#' + id);
  function watchRoot() {
    observer.disconnect();
    records = [];
    tracked = [...root.querySelectorAll('[id]')];
    first = new Map(tracked.map(el => [el, el.firstChild]));
    observer.observe(root, { attributes: true, attributeOldValue: true, childList: true,
      characterData: true, characterDataOldValue: true, subtree: true });
  }
  function mutations() {
    const all = records.concat(observer.takeRecords());
    records = [];
    return all.map(m => ({
      type: m.type, target: m.target.nodeType === 3 ? m.target.parentElement?.id ?? null : m.target.id,
      attr: m.attributeName, old: m.oldValue, added: m.addedNodes.length, removed: m.removedNodes.length
    }));
  }
  function snapshot(name) {
    const nodes = Object.fromEntries(tracked.map(el => [el.id, {
      text: el.textContent, children: el.childElementCount,
      sameText: first.get(el) instanceof Text ? el.firstChild === first.get(el) : null,
      attrs: Object.fromEntries(['hidden', 'disabled', 'class', 'title', 'aria-expanded', 'aria-pressed', 'aria-label'].map(key => [key, el.getAttribute(key)]))
    }]));
    trace.push({ name, nodes, mutations: mutations() });
  }
  const click = id => element(id).click();
  const turn = () => Promise.resolve();
  watchRoot();
  snapshot('initial');
  if (fixture === 'summary') {
    click('add'); click('add'); snapshot('two clicks before microtask');
    await turn(); snapshot('two clicks after microtask');
    click('add'); click('apply'); snapshot('batch flushes pending writes synchronously');
    click('add'); snapshot('new write before previous microtask');
    await turn(); snapshot('queued microtask after batch');
    click('toggle'); snapshot('toggle before microtask');
    await turn(); snapshot('toggle after microtask');
    click('clear'); snapshot('synchronous clear');
    click('clear'); await turn(); snapshot('disabled clear ignored');
  } else {
    click('same'); await turn(); snapshot('same value ignored');
    click('zero'); await turn(); snapshot('positive to negative zero');
    click('zero'); await turn(); snapshot('repeated negative zero');
    click('retry'); click('retry'); snapshot('two retries before microtask');
    await turn(); snapshot('two retries after microtask');
    click('retry'); await turn(); snapshot('third retry');
    click('dismiss'); snapshot('dismiss batch');
    click('dismiss'); snapshot('second dismiss batch');
    click('zero'); await turn(); snapshot('signed zero');
    click('zero'); await turn(); snapshot('same signed zero ignored');
    click('nan'); await turn(); snapshot('NaN');
    click('nan'); await turn(); snapshot('same NaN ignored');
  }
  const primary = fixture === 'summary' ? 'add' : 'retry';
  click(primary); dispose(); dispose();
  await turn(); snapshot('dispose with pending write');
  click(primary); await turn(); snapshot('old listener removed');
  dispose = module.mount(root);
  snapshot('same root remount');
  click(primary); await turn(); snapshot('same root click once');

  // An actual SPA-like removal and replacement, three times. The detached
  // node remains referenced to test that its former listeners are gone.
  for (let i = 0; i < 3; i++) {
    const old = root;
    dispose();
    const oldMarkup = old.outerHTML;
    const fresh = new DOMParser().parseFromString(html, 'text/html').body.firstElementChild;
    root = document.importNode(fresh, true);
    old.replaceWith(root);
    watchRoot();
    dispose = module.mount(root);
    snapshot('navigation ' + i + ' mount');
    for (const button of old.querySelectorAll('button')) button.click();
    await turn();
    if (old.outerHTML !== oldMarkup) throw Error('Detached listener mutated the old root');
    click(primary); await turn(); snapshot('navigation ' + i + ' click once');
  }
  observer.disconnect();
  // Keep the last mount for the Playwright keyboard/ARIA check.
  return trace;
}

function assertWitnesses(fixture, trace) {
  const step = name => trace.find(x => x.name === name);
  const val = (name, id) => step(name).nodes[id].text;
  if (fixture === 'summary') {
    assert.equal(val('two clicks before microtask', 'count'), '0');
    assert.equal(val('two clicks after microtask', 'count'), '4');
    assert.equal(val('two clicks after microtask', 'label'), '<b>4 & entries</b>');
    assert.equal(step('two clicks after microtask').nodes.label.children, 0);
    assert.equal(step('two clicks after microtask').nodes.label.sameText, true);
    assert.equal(val('batch flushes pending writes synchronously', 'count'), '6');
    assert.equal(val('batch flushes pending writes synchronously', 'label'), 'Applied 40');
    assert.equal(val('new write before previous microtask', 'count'), '6');
    assert.equal(val('queued microtask after batch', 'count'), '8');
    assert.equal(step('toggle after microtask').nodes.toggle.attrs['aria-expanded'], 'true');
    assert.equal(step('toggle after microtask').nodes.details.attrs.hidden, null);
    assert.equal(val('synchronous clear', 'label'), '');
    assert.equal(step('synchronous clear').nodes.clear.attrs.disabled, '');
    assert.equal(val('dispose with pending write', 'count'), '0');
    assert.equal(val('same root click once', 'count'), '2');
    for (let i = 0; i < 3; i++) assert.equal(val('navigation ' + i + ' click once', 'count'), '2');
  } else {
    assert.equal(step('same value ignored').mutations.length, 0);
    assert.equal(step('positive to negative zero').mutations.length, 1);
    assert.equal(step('repeated negative zero').mutations.length, 0);
    assert.equal(val('two retries before microtask', 'attempts'), '0');
    assert.equal(val('two retries after microtask', 'message'), '<pending> & retry 2');
    assert.equal(step('two retries after microtask').nodes.message.children, 0);
    assert.equal(val('third retry', 'message'), 'Connected');
    assert.equal(step('third retry').nodes.message.attrs.title, null);
    assert.equal(step('dismiss batch').nodes.dismiss.attrs['aria-pressed'], 'true');
    assert.equal(val('dismiss batch', 'message'), '');
    assert.equal(val('signed zero', 'attempts'), '0');
    assert.equal(step('same signed zero ignored').mutations.length, 0);
    assert.equal(val('NaN', 'attempts'), 'NaN');
    assert.equal(step('same NaN ignored').mutations.length, 0);
    assert.equal(val('same root click once', 'attempts'), '1');
    for (let i = 0; i < 3; i++) assert.equal(val('navigation ' + i + ' click once', 'attempts'), '1');
  }
}

async function keyboard(page, fixture) {
  if (fixture === 'summary') {
    const button = page.getByRole('button', { name: 'Show details' });
    await button.focus();
    await page.keyboard.press('Enter');
    const result = {
      expanded: await page.getByRole('button', { name: 'Hide details' }).getAttribute('aria-expanded'),
      visible: await page.locator('#details').isVisible(),
      active: await page.evaluate(() => document.activeElement.id)
    };
    assert.deepEqual(result, { expanded: 'true', visible: true, active: 'toggle' });
    return result;
  }
  const button = page.getByRole('button', { name: 'Dismiss' });
  await button.focus();
  await page.keyboard.press('Enter');
  const result = { pressed: await button.getAttribute('aria-pressed'),
    visible: await page.locator('#message').isVisible(), active: await page.evaluate(() => document.activeElement.id) };
  assert.deepEqual(result, { pressed: 'true', visible: false, active: 'dismiss' });
  return result;
}

async function malformed(page) {
  return page.evaluate(async () => {
    const module = await import(new URL('./app.js', location.href).href);
    const checks = [];
    for (const mutate of [
      root => root.querySelector('[data-bind]').setAttribute('data-bind', 'wrong'),
      root => root.querySelector('[data-bind]').append(document.createElement('i')),
      root => root.append(root.querySelector('[data-bind]').cloneNode(true)),
      root => root.querySelector('button').setAttribute('type', 'submit'),
      root => root.setAttribute('contenteditable', 'true'),
      root => root.querySelector('button').setAttribute('is', 'x-button')
    ]) {
      const clone = document.querySelector('#island').cloneNode(true);
      mutate(clone);
      const before = clone.outerHTML;
      try { module.mount(clone); throw Error('unexpected acceptance'); }
      catch (error) {
        if (!String(error.message).startsWith('Static island')) throw error;
        checks.push({ diagnostic: error.message, unchanged: before === clone.outerHTML });
      }
    }
    return checks;
  });
}

try {
  for (const fixture of fixtures) {
    const html = readFileSync(resolve(here, 'fixtures', fixture, 'island.html'), 'utf8');
    let expected;
    for (const variant of variants) {
      const page = await browser.newPage();
      const errors = [];
      page.on('pageerror', error => errors.push(error.message));
      page.on('console', msg => { if (msg.type() === 'error') errors.push(msg.text()); });
      const response = await page.goto(`${origin}/${fixture}/${variant}/index.html`);
      assert.equal(response.status(), 200);
      const trace = await page.evaluate(exercise, { fixture, html });
      assertWitnesses(fixture, trace);
      const a11y = await keyboard(page, fixture);
      const output = { trace, a11y };
      if (!expected) expected = output;
      else assert.deepEqual(output, expected, fixture + ' ' + variant);
      if (variant === 'compiled') {
        const checks = await malformed(page);
        assert.ok(checks.every(c => c.unchanged));
        evidence[fixture].guard = checks;
      }
      assert.deepEqual(errors, []);
      await page.close();
    }
    evidence[fixture].trace = expected.trace;
    evidence[fixture].keyboard = expected.a11y;
    evidence[fixture].traceSha256 = hash(JSON.stringify(expected));
  }
  console.log(JSON.stringify({ node: process.version, browser: browser.version(), fixtures: evidence }, null, 2));
} finally {
  await browser.close();
  await new Promise(resolve => { server.close(resolve); server.closeAllConnections(); });
}
