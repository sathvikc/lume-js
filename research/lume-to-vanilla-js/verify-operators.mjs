import assert from 'node:assert/strict';
import { chromium } from '@playwright/test';
import { bundle } from './assets.mjs';
import { compileIsland } from './compiler/compile.mjs';

// Small independent language witnesses, not another size/performance slice.
const cases = [
  ['ui.value = ui.n + ui.str;', '34'],
  ['ui.value = ui.n - ui.str;', '-1'],
  ['ui.value = ui.n * ui.str;', '12'],
  ['ui.value = ui.n / 2;', '1.5'],
  ['ui.value = ui.n % 2;', '1'],
  ['ui.value = ui.n < 4;', 'true'],
  ['ui.value = ui.n <= 3;', 'true'],
  ['ui.value = ui.n > 4;', 'false'],
  ['ui.value = ui.n >= 3;', 'true'],
  ['ui.value = ui.n === ui.str;', 'false'],
  ['ui.value = ui.n !== ui.str;', 'true'],
  ['ui.value = ui.n && ui.str;', '4'],
  ['ui.value = 0 || ui.str;', '4'],
  ['ui.value = ui.empty ?? ui.n;', '3'],
  ['ui.value = ui.n ?? ui.str;', '3'],
  ['ui.value = !ui.empty;', 'true'],
  ['ui.value = +ui.str;', '4'],
  ['ui.value = -ui.n;', '-3'],
  ['ui.value = ui.n < 4 ? "yes" : "no";', 'yes'],
  ['if (ui.n < 4) { ui.value = "yes"; } else { ui.value = "no"; }', 'yes'],
  ['if (ui.n > 4) { ui.value = "yes"; } else { ui.value = "else"; }', 'else'],
  ['ui.value = "4"; ++ui.value;', '5'],
  ['ui.value = "4"; ui.value++;', '5'],
  ['ui.value = "4"; --ui.value;', '3'],
  ['ui.value = "4"; ui.value--;', '3'],
  ['ui.value = undefined;', ''],
  ['ui.value = null;', ''],
  ['ui.value = NaN;', 'NaN'],
  ['ui.value = Infinity;', 'Infinity'],
  ['ui.value = `<literal> & unicode 🥭`;', '<literal> & unicode 🥭'],
  ['ui.value = 0x10 + 1_000;', '1016'],
  ['ui.value = 1; batch(() => { ui.value = 2; ui.value = 3; });', '3'],
  ['ui.value = "queued"; batch(() => { ui.value = ui.value; });', 'queued']
];
const node = i => `const n${i} = root.querySelector('#case${i}');`;
const listener = (entry, i) => `const f${i} = () => { ${entry[0]} };`;
const register = (_, i) => `n${i}.addEventListener('click', f${i});`;
const unregister = (_, i) => `n${i}.removeEventListener('click', f${i});`;
const source = `import { state, bindDom, batch } from 'lume-js';
import { ariaAttr, stringAttr, classToggle, show } from 'lume-js/handlers';
export function mount(root) {
const ui = state({ n: 3, str: '4', empty: null, value: 'initial', flag: false, label: null });
const off = bindDom(root, ui, { immediate: true, handlers: [ariaAttr('busy'), ariaAttr('selected'), ariaAttr('current'), ariaAttr('label'), stringAttr('aria-controls'), stringAttr('aria-describedby'), classToggle('one', 'two'), show] });
${cases.map((_, i) => node(i)).join('\n')}
${cases.map(listener).join('\n')}
${cases.map(register).join('\n')}
const attr = root.querySelector('#attr');
const setAttr = () => { ui.flag = !ui.flag; ui.label = ui.flag ? 'literal & <x>' : null; };
attr.addEventListener('click', setAttr);
return () => { ${cases.map(unregister).join('\n')}
attr.removeEventListener('click', setAttr);
off();
};
}`;
const html = `<section id="island"><p id="value" data-bind="value">Initial</p>
<p id="attrs" data-aria-hidden="flag" data-aria-busy="flag" data-aria-selected="flag" data-aria-current="label" data-aria-label="label" data-aria-controls="label" data-aria-describedby="label" data-class-one="flag" data-class-two="flag" data-show="flag">Attributes</p>
<button id="attr" type="button">Set</button>
${cases.map((_, i) => `<button id="case${i}" type="button">${i}</button>`).join('')}
</section>`;
const generated = compileIsland(source, html);
const browser = await chromium.launch({ executablePath: process.env.CHROMIUM, args: ['--no-sandbox'] });
try {
  const results = [];
  for (const [variant, code] of [['source-bundle', source], ['compiled', generated]]) {
    const page = await browser.newPage();
    const errors = [];
    page.on('pageerror', error => errors.push(error.message));
    await page.setContent(html);
    await page.evaluate(() => {
      const initial = [];
      const observer = new MutationObserver(items => initial.push(...items));
      observer.observe(document.querySelector('#island'), { subtree: true, attributes: true, attributeOldValue: true,
        characterData: true, characterDataOldValue: true, childList: true });
      window.finishInitial = () => {
        initial.push(...observer.takeRecords());
        observer.disconnect();
        return initial.map(record => ({ type: record.type,
          target: record.target.nodeType === 3 ? record.target.parentElement?.id ?? null : record.target.id,
          attr: record.attributeName, old: record.oldValue, added: record.addedNodes.length, removed: record.removedNodes.length }));
      };
    });
    await page.addScriptTag({ type: 'module', content: await bundle('summary', code, variant, true) });
    await page.waitForFunction(() => document.querySelector('#value').textContent === 'initial');
    const initial = await page.evaluate(() => window.finishInitial());
    const trace = await page.evaluate(async count => {
      const value = document.querySelector('#value');
      const out = [];
      for (let i = 0; i < count; i++) {
        document.querySelector('#case' + i).click();
        const sync = value.textContent;
        await Promise.resolve();
        out.push({ sync, after: value.textContent, children: value.childElementCount });
      }
      const el = document.querySelector('#attrs');
      const attributes = () => [el.hidden, el.className, ...['aria-hidden','aria-busy','aria-selected','aria-current','aria-label','aria-controls','aria-describedby'].map(k => el.getAttribute(k))];
      const attrs = [attributes()];
      document.querySelector('#attr').click(); await Promise.resolve(); attrs.push(attributes());
      document.querySelector('#attr').click(); await Promise.resolve(); attrs.push(attributes());
      return { out, attrs };
    }, cases.length);
    assert.deepEqual(trace.out.map(t => t.after), cases.map(c => c[1]));
    assert.ok(trace.out.every(t => t.children === 0));
    assert.equal(trace.out.at(-2).sync, '3'); // changed batch flushes immediately
    assert.equal(trace.out.at(-1).sync, '3'); // unchanged batch leaves already queued work
    assert.deepEqual(trace.attrs, [
      [true, '', 'false', 'false', 'false', null, null, null, null],
      [false, 'one two', 'true', 'true', 'true', 'literal & <x>', 'literal & <x>', 'literal & <x>', 'literal & <x>'],
      [true, '', 'false', 'false', 'false', null, null, null, null]
    ]);
    assert.deepEqual(errors, []);
    results.push({ initial, ...trace });
    await page.close();
  }
  assert.deepEqual(results[0], results[1]);
  console.log(JSON.stringify({ browser: browser.version(), cases: cases.length, trace: results[0] }, null, 2));
} finally { await browser.close(); }
