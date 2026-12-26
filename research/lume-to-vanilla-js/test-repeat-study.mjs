import assert from 'node:assert/strict';
import { test } from 'node:test';
import { readFileSync, writeFileSync, mkdtempSync, rmSync, existsSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { spawnSync } from 'node:child_process';
import { compileRepeatStudy } from './compiler/repeat-study.mjs';
import { compileIsland } from './compiler/compile.mjs';
const app=readFileSync(new URL('./fixtures/repeat/app.js',import.meta.url),'utf8');
const html=readFileSync(new URL('./fixtures/repeat/island.html',import.meta.url),'utf8');
test('separate repeat study compiles deterministic no-import output',()=>{
  const code=compileRepeatStudy(app,html);
  assert.equal(code,compileRepeatStudy(app,html));
  assert.doesNotMatch(code,/\bimport\s|\bProxy\b|\$subscribe/);
  assert.throws(()=>compileIsland(app,html),/Unsupported|addons/);
});
for(const [name,source] of [
  ['default focus preservation',app.replace('preserveFocus: null, ','')],
  ['default scroll preservation',app.replace(', preserveScroll: null','')],
  ['selection',app.replace('template: true,','template: true, select: {key:"selected"},')],
  ['create callback',app.replace('template: true,','template: true, create: (row, el) => {},')],
  ['update callback',app.replace('template: true,','template: true, update: () => {},')],
  ['render callback',app.replace('template: true,','render: p => p.name,')],
  ['remove callback',app.replace('template: true,','template: true, remove: () => {},')],
  ['computed key',app.replace('row => row.id','row => row.name')],
  ['key alias',app.replace('row => row.id','r => r.id')],
  ['dynamic record',app.replace("name: 'Alpha'","name: getName()")],
  ['nested record',app.replace("name: 'Alpha'","name: { first: 'Alpha' }")],
  ['nested array',app.replace("name: 'Alpha'","name: ['Alpha']")],
  ['cycle / escaping store',app.replace("name: 'Alpha'","name: ui")],
  ['duplicate property',app.replace("name: 'Alpha'","name: 'Alpha', name:'X'")],
  ['accessor',app.replace("name: 'Alpha'","get name() { return 'Alpha'; }")],
  ['in-place mutation',app.replace('ui.rows = [...ui.rows].reverse();','ui.rows.reverse();')],
  ['arbitrary comparator',app.replace('ui.rows = [...ui.rows].reverse();','ui.rows = [...ui.rows].sort((a,b)=>a.name.localeCompare(b.name));')],
  ['arbitrary filter',app.replace("row.id !== 'b'","row.name !== 'b'")],
  ['arbitrary map',app.replace("row.id === 'a'","row.name === 'a'")],
  ['key update',app.replace("...row, name: 'Alpha updated'","...row, id: 'x'")],
  ['arbitrary expression',app.replace("name: 'Alpha updated'","name: row.name")],
  ['arbitrary function',app.replace('ui.rows = [...ui.rows].reverse();','alert(1);')],
  ['async',app.replace('const onReverse = ()','const onReverse = async ()')],
  ['nested batch',app.replace('batch(() => { ui.rows =','batch(() => { batch(() => {}); ui.rows =')],
  ['non-click event',app.replace("reverse.addEventListener('click'","reverse.addEventListener('change'")],
  ['unremoved listener',app.replace("reverse.removeEventListener('click', onReverse);","")],
  ['missing disposer',app.replace('stop();','')],
  ['return ASI',app.replace('return () =>','return\n  () =>')],
  ['return ASI comment',app.replace('return () =>','return /*\n*/ () =>')],
  ['shadowed global',app.replaceAll(/\bonReverse\b/g,'state')],
  ['strict reserved name',app.replaceAll(/\bonReverse\b/g,'eval')],
  ['trailing side effect',app+'\nalert(1);'],
])test('refuses source: '+name,()=>assert.throws(()=>compileRepeatStudy(source,html),/app.js|Invalid JavaScript/));
for(const [name,markup] of [
  ['nested path',html.replace('data-bind="name"','data-bind="person.name"')],
  ['unsupported row item',html.replace('data-bind="name"','data-bind="$item"')],
  ['foreign tag',html.replace('<strong class="name"','<svg class="name"').replace('</strong>','</svg>')],
  ['row-local id',html.replace('class="name"','id="name"')],
  ['duplicate control id',html.replace('id="empty"','id="swap"')],
  ['unchecked form type',html.replace('type="text"','type="number"')],
  ['row-level handler',html.replace('type="text"','type="text" data-disabled="name"')],
  ['inline event',html.replace('type="text"','type="text" oninput="alert(1)"')],
  ['multiple root template',html.replace('</template>','<li>extra</li></template>')],
  ['nested template',html.replace('</label>','</label><template><span>other</span></template>')],
  ['external template',html.replace('<template>','<li><template>').replace('</template>','</template></li>')],
  ['bound nonleaf',html.replace('</strong>','<span></span></strong>')],
  ['root binding',html.replace('id="island"','id="island" data-bind="name"')],
])test('refuses markup: '+name,()=>assert.throws(()=>compileRepeatStudy(app,markup),/island.html/));

test('study CLI refuses unsupported or existing output without changing files',()=>{
  const dir=mkdtempSync(join(tmpdir(),'repeat-study-'));
  try {
    const src=join(dir,'app.js'), markup=join(dir,'island.html'), out=join(dir,'output.mjs');
    const cli=fileURLToPath(new URL('./convert-repeat-study.mjs',import.meta.url));
    const run=()=>spawnSync(process.execPath,[cli,src,markup,out],{encoding:'utf8'});
    writeFileSync(markup,html);writeFileSync(src,app.replace('preserveFocus: null, ',''));
    assert.equal(run().status,1);assert.equal(existsSync(out),false);
    writeFileSync(src,app);assert.equal(run().status,0);
    assert.equal(readFileSync(out,'utf8'),compileRepeatStudy(app,html));
    writeFileSync(out,'keep this');assert.equal(run().status,1);
    assert.equal(readFileSync(out,'utf8'),'keep this');
  } finally { rmSync(dir,{recursive:true,force:true}); }
});
