import assert from 'node:assert/strict';
import { chromium } from '@playwright/test';
import { bundle } from './assets.mjs';
import { compileIsland } from './compiler/compile.mjs';

// Independent native controls: conflicting authored bindings, missing or
// duplicate options, disabled options, and string/number/null distinctions.
const html = `<form id="island">
<input id="number" name="number" type="number" step="any" data-bind="number">
<p id="numberText" data-bind="number"></p>
<input id="check" name="check" type="checkbox" data-bind="checked" data-checked="override" data-required="required">
<p id="checkedText" data-bind="checked"></p>
<select id="choice" name="choice" data-bind="choice" required><option value="same">First</option><option value="same">Second</option><option value="disabled" disabled>Disabled</option></select>
<p id="choiceText" data-bind="choice"></p>
<textarea id="memo" name="memo" data-bind="memo"></textarea><p id="memoText" data-bind="memo"></p>
<button id="asString" type="button">Number as string</button>
<button id="require" type="button">Require unchecked</button>
<button id="missing" type="button">Missing option</button>
<button id="disabledOption" type="button">Disabled option</button>
<button id="duplicate" type="button">Duplicate option</button>
</form>`;
const source = `import { state, bindDom, batch } from 'lume-js';
export function mount(root) {
  const ui = state({ number: null, checked: false, override: true, required: false, choice: 'same', memo: null });
  const off = bindDom(root, ui, { immediate: true });
  const a = root.querySelector('#asString');
  const b = root.querySelector('#require');
  const c = root.querySelector('#missing');
  const d = root.querySelector('#disabledOption');
  const e = root.querySelector('#duplicate');
  const asString = () => { ui.number = '7.5'; };
  const requireIt = () => { batch(() => { ui.checked = false; ui.override = false; ui.required = true; }); };
  const missing = () => { ui.choice = 'absent'; };
  const disabledOption = () => { ui.choice = 'disabled'; };
  const duplicate = () => { ui.choice = 'same'; };
  a.addEventListener('click', asString);
  b.addEventListener('click', requireIt);
  c.addEventListener('click', missing);
  d.addEventListener('click', disabledOption);
  e.addEventListener('click', duplicate);
  return () => {
    a.removeEventListener('click', asString);
    b.removeEventListener('click', requireIt);
    c.removeEventListener('click', missing);
    d.removeEventListener('click', disabledOption);
    e.removeEventListener('click', duplicate);
    off();
  };
}`;
const browser = await chromium.launch({ executablePath: process.env.CHROMIUM, args: ['--no-sandbox'] });
try {
  const traces = [];
  for (const [variant, code] of [['source-bundle', source], ['compiled', compileIsland(source, html)]]) {
    const page = await browser.newPage();
    const errors = [];
    page.on('pageerror', error => errors.push(error.message));
    await page.setContent(html);
    await page.addScriptTag({ type: 'module', content: await bundle('form', code, variant, true) });
    await page.waitForFunction(() => document.querySelector('#choiceText').textContent === 'same');
    const trace = await page.evaluate(async () => {
      const $ = id => document.getElementById(id);
      const root = $('island'), number = $('number'), check = $('check'), choice = $('choice'), memo = $('memo');
      const records = [];
      const observer = new MutationObserver(items => records.push(...items));
      observer.observe(root, { subtree: true, attributes: true, attributeOldValue: true,
        characterData: true, characterDataOldValue: true, childList: true });
      function snapshot(name) {
        records.push(...observer.takeRecords());
        return { name, number: number.value, numeric: String(number.valueAsNumber), numberText: $('numberText').textContent,
          checked: check.checked, checkedText: $('checkedText').textContent, required: check.required, checkValid: check.validity.valid,
          choice: choice.value, selected: choice.selectedIndex, choiceText: $('choiceText').textContent,
          choiceValid: choice.validity.valid, memo: memo.value, memoText: $('memoText').textContent,
          fields: [...new FormData(root).entries()], mutations: records.splice(0).map(m => ({
            type: m.type, id: m.target.nodeType === 3 ? m.target.parentElement?.id ?? null : m.target.id, attr: m.attributeName, old: m.oldValue
          })) };
      }
      function input(el) { el.dispatchEvent(new InputEvent('input', { bubbles: true })); }
      const out = [snapshot('initial')];
      input(number); await Promise.resolve(); out.push(snapshot('empty number becomes NaN'));
      input(number); await Promise.resolve(); out.push(snapshot('same NaN'));
      $('asString').click(); await Promise.resolve(); out.push(snapshot('numeric state string'));
      input(number); await Promise.resolve(); out.push(snapshot('numeric input changes state type'));
      check.click(); await Promise.resolve(); out.push(snapshot('authored checked override then native uncheck'));
      check.click(); await Promise.resolve(); out.push(snapshot('native check'));
      $('require').click(); out.push(snapshot('required unchecked batch'));
      check.click(); await Promise.resolve(); out.push(snapshot('required checked'));
      $('missing').click(); await Promise.resolve(); out.push(snapshot('missing option'));
      $('disabledOption').click(); await Promise.resolve(); out.push(snapshot('disabled selected option'));
      $('duplicate').click(); await Promise.resolve(); out.push(snapshot('duplicate first'));
      choice.selectedIndex = 1; input(choice); await Promise.resolve(); out.push(snapshot('duplicate same state retains second'));
      memo.value = 'a\r\nb'; input(memo); await Promise.resolve(); out.push(snapshot('textarea newline normalization'));
      input(memo); await Promise.resolve(); out.push(snapshot('unchanged textarea input'));
      observer.disconnect();
      return out;
    });
    assert.equal(trace[0].checked, true);
    assert.equal(trace[0].checkedText, 'false');
    assert.equal(trace[0].numberText, '');
    assert.equal(trace[1].numberText, 'NaN');
    assert.equal(trace[2].mutations.length, 0);
    assert.equal(trace[3].number, '7.5');
    assert.equal(trace[4].numberText, '7.5');
    assert.equal(trace[5].checked, false);
    assert.equal(trace[5].checkedText, 'false');
    assert.equal(trace[7].checkValid, false);
    assert.equal(trace[8].checkValid, true);
    assert.equal(trace[9].selected, -1);
    assert.equal(trace[9].choiceText, 'absent');
    assert.equal(trace[9].choiceValid, false);
    assert.equal(trace[10].selected, 2);
    assert.ok(!trace[10].fields.some(([key]) => key === 'choice'));
    assert.equal(trace[11].selected, 0);
    assert.equal(trace[12].selected, 1);
    assert.equal(trace[12].choiceText, 'same');
    assert.equal(trace[13].memoText, 'a\nb');
    assert.equal(trace[14].mutations.length, 0);
    assert.deepEqual(errors, []);
    traces.push(trace);
    await page.close();
  }
  assert.deepEqual(traces[0], traces[1]);
  console.log(JSON.stringify({ browser: browser.version(), trace: traces[0] }, null, 2));
} finally { await browser.close(); }
