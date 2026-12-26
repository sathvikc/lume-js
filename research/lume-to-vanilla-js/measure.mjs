// Local cold-page and interaction comparison, not a production speed benchmark.
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { once } from 'node:events';
import { gzipSync, brotliCompressSync, constants } from 'node:zlib';
import { chromium } from '@playwright/test';
import { buildAssets, fixtures as priorFixtures, variants as priorVariants } from './assets.mjs';

const formMode = process.argv.includes('--form');
const derivedMode = process.argv.includes('--derived');
const repeatMode = process.argv.includes('--repeat-study');
const fixtures = repeatMode ? ['repeat'] : derivedMode ? ['derived'] : formMode ? ['form'] : priorFixtures;
const variants = repeatMode || derivedMode || formMode ? ['package-bundle', 'source-bundle', 'compiled'] : priorVariants;

const { assets, evidence: sizes } = await buildAssets(fixtures, variants);
const responses = new Map();
for (const [path, asset] of assets) {
  const raw = Buffer.from(asset.content);
  responses.set(path, {
    type: asset.type, identity: raw,
    gzip: gzipSync(raw, { level: 9 }),
    br: brotliCompressSync(raw, { params: { [constants.BROTLI_PARAM_QUALITY]: 11 } })
  });
}
// Same-code control: a distinct URL with identical source-bundle bytes.
for (const [path, asset] of [...responses]) {
  if (path.includes('/source-bundle/')) responses.set(path.replace('/source-bundle/', '/source-control/'), asset);
}
for (const fixture of fixtures) sizes[fixture].variants['source-control'] = sizes[fixture].variants['source-bundle'];
const requests = [];
const server = createServer((req, res) => {
  const match = /^\/(summary|notice|form|derived|repeat)\/([^/]+)\/(identity|gzip|br)\/(index\.html|app\.js)$/.exec(req.url);
  const asset = match && responses.get(`/${match[1]}/${match[2]}/${match[4]}`);
  if (!asset) return res.writeHead(404).end();
  const encoding = match[3];
  if (encoding !== 'identity' && !String(req.headers['accept-encoding']).includes(encoding)) return res.writeHead(406).end();
  const buffer = asset[encoding];
  requests.push({ path: req.url, bytes: buffer.length, encoding });
  res.writeHead(200, { 'content-type': asset.type, 'content-length': buffer.length,
    'cache-control': 'no-store', vary: 'Accept-Encoding',
    'content-security-policy': "default-src 'none'; script-src 'self'; base-uri 'none'; object-src 'none'",
    ...(encoding === 'identity' ? {} : { 'content-encoding': encoding }) });
  res.end(req.method === 'HEAD' ? '' : buffer);
});
server.listen(0, '127.0.0.1');
await once(server, 'listening');
const origin = 'http://127.0.0.1:' + server.address().port;
const browser = await chromium.launch({ executablePath: process.env.CHROMIUM, args: ['--no-sandbox'] });

async function sample(fixture, variant, encoding, round, stage = 'main') {
  // New browser context, no navigation cache, same browser process. Local
  // loopback and no added network throttling; context startup is not timed.
  const context = await browser.newContext();
  const page = await context.newPage();
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  const path = `/${fixture}/${variant}/${encoding}/`;
  const start = requests.length;
  try {
    const response = await page.goto(origin + path + 'index.html', { waitUntil: 'load' });
    assert.equal(response.status(), 200);
    const navigation = await page.evaluate(() => {
      const n = performance.getEntriesByType('navigation')[0];
      const scripts = performance.getEntriesByType('resource').filter(e => e.initiatorType === 'script' || e.name.endsWith('/app.js'));
      return { loadMs: n.loadEventEnd, dclMs: n.domContentLoadedEventEnd, responseMs: n.responseEnd,
        html: { encoded: n.encodedBodySize, decoded: n.decodedBodySize, transfer: n.transferSize },
        scripts: scripts.map(s => ({ name: new URL(s.name).pathname.split('/').at(-1), encoded: s.encodedBodySize, decoded: s.decodedBodySize, transfer: s.transferSize, durationMs: s.duration })) };
    });
    const loaded = requests.slice(start);
    assert.deepEqual(loaded.map(r => r.path), [path + 'index.html', path + 'app.js']);
    assert.equal(navigation.scripts.length, 1);
    assert.equal(navigation.scripts[0].name, 'app.js');
    const key = encoding === 'identity' ? 'raw' : encoding === 'br' ? 'brotli' : encoding;
    const expected = sizes[fixture];
    assert.equal(navigation.html.decoded, expected.html.raw);
    assert.equal(navigation.html.encoded, expected.html[key]);
    assert.equal(navigation.scripts[0].decoded, expected.variants[variant].js.minified.raw);
    assert.equal(navigation.scripts[0].encoded, expected.variants[variant].js.minified[key]);
    assert.equal(loaded[0].bytes + loaded[1].bytes, expected.variants[variant].total.minified[key]);
    const cdp = await context.newCDPSession(page);
    async function heap() {
      await cdp.send('HeapProfiler.collectGarbage');
      const h = await cdp.send('Runtime.getHeapUsage');
      const dom = await cdp.send('Memory.getDOMCounters');
      return { usedBytes: h.usedSize, totalBytes: h.totalSize, ...dom };
    }
    const before = await heap();
    const interaction = await page.evaluate(async name => {
      if (name === 'repeat') {
        const button = document.querySelector('#reverse');
        const values = () => [...document.querySelectorAll('#people > li .name')].map(n=>n.textContent).join('|');
        const start = performance.now();
        for (let i = 0; i < 251; i++) { button.click(); await Promise.resolve(); }
        const separateMs = performance.now() - start, separate = values();
        const burstStart = performance.now();
        for (let i = 0; i < 501; i++) button.click();
        await Promise.resolve();
        return { separateMs, burstMs: performance.now() - burstStart, separate, final: values(),
          elements: document.querySelectorAll('#island *').length, textOnly: !document.querySelector('#people strong *') };
      }
      if (name === 'derived') {
        const input = document.querySelector('#qty');
        const subtotal = document.querySelector('#subtotal');
        const readout = document.querySelector('#payable');
        function edit(value) {
          input.value = String(value);
          input.dispatchEvent(new InputEvent('input', { bubbles: true, inputType: 'insertText', data: String(value) }));
        }
        const start = performance.now();
        for (let i = 1; i <= 250; i++) { edit(i); await Promise.resolve(); }
        const separateMs = performance.now() - start;
        const separate = readout.textContent;
        const burstStart = performance.now();
        for (let i = 251; i <= 750; i++) edit(i);
        await Promise.resolve();
        return { separateMs, burstMs: performance.now() - burstStart, separate, final: readout.textContent,
          subtotal: subtotal.textContent, elements: document.querySelectorAll('#island *').length,
          textOnly: readout.childElementCount === 0 };
      }
      if (name === 'form') {
        const input = document.querySelector('#query');
        const mirror = document.querySelector('#mirror');
        const readout = document.querySelector('#queryReadout');
        function edit(value) {
          input.value = value;
          input.dispatchEvent(new InputEvent('input', { bubbles: true, inputType: 'insertText', data: value }));
        }
        const start = performance.now();
        for (let i = 0; i < 250; i++) { edit('Edit ' + i); await Promise.resolve(); }
        const separateMs = performance.now() - start;
        const separate = readout.textContent;
        const burstStart = performance.now();
        for (let i = 0; i < 500; i++) edit('<Burst> & ' + i);
        await Promise.resolve();
        return { separateMs, burstMs: performance.now() - burstStart, separate, final: readout.textContent,
          mirror: mirror.value, elements: document.querySelectorAll('#island *').length,
          textOnly: readout.childElementCount === 0 };
      }
      const primary = document.querySelector(name === 'summary' ? '#add' : '#retry');
      const count = document.querySelector(name === 'summary' ? '#count' : '#attempts');
      const start = performance.now();
      for (let i = 0; i < 250; i++) { primary.click(); await Promise.resolve(); }
      const separateMs = performance.now() - start;
      const separate = count.textContent;
      const burstStart = performance.now();
      for (let i = 0; i < 500; i++) primary.click();
      await Promise.resolve();
      const burstMs = performance.now() - burstStart;
      return { separateMs, burstMs, separate, final: count.textContent,
        elements: document.querySelectorAll('#island *').length,
        textOnly: !document.querySelector('#island p b, #island pending') };
    }, fixture);
    assert.equal(interaction.separate, fixture === 'repeat' ? '<Delta> & data|Gamma|Beta|Alpha' : fixture === 'derived' ? '751' : fixture === 'form' ? 'Edit 249' : fixture === 'summary' ? '500' : '250');
    assert.equal(interaction.final, fixture === 'repeat' ? 'Alpha|Beta|Gamma|<Delta> & data' : fixture === 'derived' ? '2251' : fixture === 'form' ? '<Burst> & 499' : fixture === 'summary' ? '1500' : '750');
    if (fixture === 'form') assert.equal(interaction.mirror, interaction.final);
    if (fixture === 'derived') assert.equal(interaction.subtotal, '2250');
    assert.equal(interaction.textOnly, true);
    const after = await heap();
    assert.deepEqual(errors, []);
    return { fixture, variant, encoding, round, stage, navigation, actualPayloadBytes: loaded[0].bytes + loaded[1].bytes,
      interaction, before, after };
  } finally {
    await context.close();
  }
}

const trials = [];
try {
  // Rotate paired blocks; eight identity blocks and two each compressed
  // encoding per fixture. Every block contains all four implementations.
  for (const [encoding, rounds] of [['identity', 8], ['gzip', 2], ['br', 2]]) {
    for (let round = 0; round < rounds; round++) {
      for (const fixture of (round % 2 ? [...fixtures].reverse() : fixtures)) {
        const order = variants.slice(round % variants.length).concat(variants.slice(0, round % variants.length));
        for (const variant of order) trials.push(await sample(fixture, variant, encoding, round));
      }
    }
  }
  // Distinct URLs, same minified source bytes, four paired blocks per fixture.
  for (let round = 0; round < 4; round++) {
    for (const fixture of (round % 2 ? [...fixtures].reverse() : fixtures)) {
      const order = round % 2 ? ['source-control', 'source-bundle'] : ['source-bundle', 'source-control'];
      for (const variant of order) trials.push(await sample(fixture, variant, 'identity', round, 'aa'));
    }
  }
  console.log(JSON.stringify({ node: process.version, browser: browser.version(),
    method: 'fresh no-store contexts, rotated within encoding/fixture/round, loopback; minified full HTML + one JS asset; ' + (repeatMode ? '251 separate reverse clicks+microtask then 501 reverse clicks in a burst' : derivedMode ? '250 separate quantity input+microtask operations then 500 quantity inputs in one burst, derived DAG' : formMode ? '250 separate delegated synthetic input+microtask operations then 500 input events in one burst' : '250 separate click+microtask operations then 500 clicks in one burst') + '; post-GC sampled renderer heap/DOM counters',
    trials }, null, 2));
} finally {
  await browser.close();
  await new Promise(resolve => { server.close(resolve); server.closeAllConnections(); });
}
