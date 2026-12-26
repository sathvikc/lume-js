import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { compileIsland } from './compiler/compile.mjs';

const html = '<section id="island"><p id="out" data-bind="total"></p><button id="go" type="button">Go</button></section>';
const source = `import { state, bindDom, batch } from 'lume-js';
import { computed } from 'lume-js/addons';
export function mount(root) {
  const ui = state({ n: 2, total: 0, other: 0 });
  const total = computed(() => ui.n * 2);
  total.subscribe(value => { ui.total = value; });
  const off = bindDom(root, ui, { immediate: true });
  const go = root.querySelector('#go');
  const click = () => { ui.n++; ui.other = total.value; };
  go.addEventListener('click', click);
  return () => { go.removeEventListener('click', click); off(); total.dispose(); };
}`;
const replace=(a,b)=>{assert.ok(source.includes(a),a);return source.replace(a,b);};
const cases = [
  ['conditional reads',replace('ui.n * 2','ui.n ? ui.n : ui.other'),/Conditional computed dependencies/],
  ['short circuit and',replace('ui.n * 2','ui.n && ui.other'),/Short-circuit/],
  ['short circuit or',replace('ui.n * 2','ui.n || ui.other'),/Short-circuit/],
  ['nullish',replace('ui.n * 2','ui.n ?? ui.other'),/Short-circuit/],
  ['constant',replace('ui.n * 2','12'),/fixed store dependency/],
  ['call expression',replace('ui.n * 2','Math.round(ui.n)'),/Unsupported expression/],
  ['unknown key',replace('ui.n * 2','ui.absent'),/declared flat/],
  ['dynamic key',replace('ui.n * 2',"ui['n']"),/Unsupported expression/],
  ['nested read',replace('ui.n * 2','ui.n.value'),/declared flat/],
  ['write in computed',replace('ui.n * 2','ui.n++'),/Unsupported expression/],
  ['throwing block',replace('() => ui.n * 2','() => { throw Error("bad"); }'),/only return/],
  ['async',replace('computed(()','computed(async ()'),/without async/],
  ['parameter',replace('computed(()','computed((x)'),/without async or parameters|without async/],
  ['object result',replace('ui.n * 2','({ n: ui.n })'),/Unsupported expression/],
  ['array result',replace('ui.n * 2','[ui.n]'),/Unsupported expression/],
  ['bigint',replace('ui.n * 2','ui.n + 1n'),/Unsupported expression/],
  ['missing bridge',replace('  total.subscribe(value => { ui.total = value; });\n',''),/Immediately subscribe/],
  ['arbitrary callback',replace('ui.total = value','ui.total = value * 2'),/only forward/],
  ['callback call',replace('ui.total = value','console.log(value)'),/only forward/],
  ['multiple writes',replace('ui.total = value;','ui.total = value; ui.other = value;'),/only forward/],
  ['shadow store',replace('value => { ui.total = value; }','ui => { ui.total = ui; }'),/distinct plain/],
  ['async subscriber',replace('total.subscribe(value','total.subscribe(async value'),/synchronous computed subscriber/],
  ['self dependency',replace('ui.n * 2','ui.total * 2'),/cycles and forward/],
  ['same bridge target',replace('  const off =','  const extra = computed(() => ui.n); extra.subscribe(v => { ui.total = v; });\n  const off ='),/one owner/],
  ['forward dependency',replace('ui.n * 2','ui.other * 2').replace('  const off =','  const extra = computed(() => ui.n); extra.subscribe(v => { ui.other = v; });\n  const off ='),/cycles and forward/],
  ['mutual dependency',replace('ui.n * 2','ui.other * 2').replace('  const off =','  const extra = computed(() => ui.total); extra.subscribe(v => { ui.other = v; });\n  const off ='),/cycles and forward/],
  ['nontracked computed.value dependency',replace('  const off =','  const extra = computed(() => total.value + 1); extra.subscribe(v => { ui.other = v; });\n  const off ='),/not a reactive store dependency/],
  ['write derived',replace('ui.n++;','ui.total = 1;'),/read-only/],
  ['increment derived',replace('ui.n++;','ui.total++;'),/read-only/],
  ['batch write derived',replace('ui.n++;','batch(() => { ui.total = 1; });'),/read-only/],
  ['missing dispose',replace(' total.dispose();',''),/dispose every computed/],
  ['dispose early',replace('off(); total.dispose();','total.dispose(); off();'),/dispose every computed/],
  ['wrong order disposal',replace('  const off =','  const extra = computed(() => ui.n); extra.subscribe(v => { ui.other = v; });\n  const off =').replace('ui.other = total.value;','').replace('off(); total.dispose();','off(); total.dispose(); extra.dispose();'),/reverse declaration order/],
  ['computed escape',replace('ui.other = total.value;','ui.other = total;'),/Unsupported expression/],
  ['untracked disposal inside click',replace('ui.n++;','total.dispose();'),/fixed-key assignments/],
  ['effect addon',replace('import { computed }','import { computed, watch }'),/Unsupported/]
];
for(const [label,input,diagnostic] of cases) test('reject derived source: '+label,()=>assert.throws(()=>compileIsland(input,html),diagnostic));

test('reject two-way binding to read-only bridge key',()=>assert.throws(()=>compileIsland(source,html.replace('<p id="out" data-bind="total"></p>','<input id="out" data-bind="total">')),/computed bridge key cannot have a two-way/));
test('reject combined subscriber cap',()=>{
  const more=Array.from({length:1000},(_,i)=>`<span id="n${i}" data-bind="n"></span>`).join('');
  assert.throws(()=>compileIsland(source,html.replace('</section>',more+'</section>')),/subscriber limit/);
});
test('reject more than sixteen derivations',()=>{
  const keys=Array.from({length:17},(_,i)=>`d${i}:0`).join(',');
  const defs=Array.from({length:17},(_,i)=>`const c${i}=computed(()=>ui.n+${i}); c${i}.subscribe(v=>{ui.d${i}=v;});`).join('\n');
  const src=source.replace('other: 0','other: 0,'+keys).replace('  const off =',defs+'\n const off =');
  assert.throws(()=>compileIsland(src,html),/sixteen/);
});
test('emit pure fixed computed DAG, cache and native scheduler without imports',()=>{
  const code=compileIsland(source,html);
  assert.equal(code,compileIsland(source,html));
  assert.match(code,/const derivedValues = \[\]/);
  assert.match(code,/effects.add\(derive0\)/);
  assert.match(code,/initialSeen/);
  assert.doesNotMatch(code,/\bProxy\b|\$subscribe|\bimport\s/);
  const app=readFileSync(new URL('./fixtures/derived/app.js', import.meta.url),'utf8');
  const markup=readFileSync(new URL('./fixtures/derived/island.html', import.meta.url),'utf8');
  assert.doesNotThrow(()=>compileIsland(app,markup));
});
