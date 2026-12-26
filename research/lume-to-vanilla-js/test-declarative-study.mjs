import assert from 'node:assert/strict';
import { test } from 'node:test';
import { readFileSync, writeFileSync, mkdtempSync, rmSync, existsSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { spawnSync } from 'node:child_process';
import { compileDeclarativeScript } from './compiler/declarative-study.mjs';
import { compileIsland } from './compiler/compile.mjs';
const src=readFileSync(new URL('./fixtures/declarative/app.js',import.meta.url),'utf8');
const html=readFileSync(new URL('./fixtures/declarative/island.html',import.meta.url),'utf8');
test('original classic source and original on attributes compile deterministically without import or Proxy',()=>{
  const code=compileDeclarativeScript(src,html);
  assert.equal(code,compileDeclarativeScript(src,html));
  assert.doesNotMatch(code,/\bimport\s|\bProxy\b|\$subscribe/);
  assert.match(code,/Declarative island event mapping mismatch/);
  assert.throws(()=>compileIsland(src,html),/Only imports/);
});
test('different root selector, method and primitive names',()=>{
  const code=compileDeclarativeScript(src.replaceAll('meterState','statusStore').replace("'#meter'","'section'").replaceAll('increase','raise'),
    html.replaceAll('increase','raise'));
  assert.match(code,/raise/);
});
for(const [name,source] of [
  ['this access',src.replace('meterState.count++;','this.count++;')],
  ['event parameter',src.replace('increase()','increase(event)')],
  ['event target read',src.replace('meterState.count++;','meterState.count = event.target.value;')],
  ['stop propagation',src.replace('meterState.count++;','event.stopPropagation();')],
  ['prevent default',src.replace('meterState.count++;','event.preventDefault();')],
  ['async method',src.replace('increase()','async increase()')],
  ['generator',src.replace('increase()','*increase()')],
  ['method calls other method',src.replace('meterState.count++;','meterState.reset();')],
  ['method reassign',src.replace('meterState.count++;','meterState.increase = meterState.reset;')],
  ['method function assignment',src.replace('meterState.count++;','meterState.increase = () => {};')],
  ['dynamic state write',src.replace('meterState.count++;','meterState["count"]++;')],
  ['escaped state',src.replace('meterState.count++;','other(meterState);')],
  ['nested state',src.replace('count: 2','count: {value:2}')],
  ['array state',src.replace('count: 2','count: [2]')],
  ['dynamic data',src.replace('count: 2','count: initial()')],
  ['getter',src.replace('increase()','get increase()')],
  ['property arrow',src.replace('increase() {','increase: () => {')],
  ['computed method name',src.replace('increase()','["increase"]()')],
  ['duplicate key',src.replace('count: 2','count: 2, count: 3')],
  ['reserved method',src.replace('increase()','constructor()')],
  ['unknown function',src.replace('meterState.count++;','fetch("/example");')],
  ['custom event',src.replace("Lume.on('click')","Lume.on('input')")],
  ['multiple events',src.replace("Lume.on('click')","Lume.on('click','input')")],
  ['dynamic event',src.replace("Lume.on('click')","Lume.on(eventName)")],
  ['extra handler',src.replace("Lume.on('click')","Lume.on('click'), plugin")],
  ['explicit immediate',src.replace('handlers:', 'immediate:true, handlers:')],
  ['dynamic root',src.replace("'#meter'",'selector')],
  ['nonliteral selector',src.replace("'#meter'","'.meter'")],
  ['disposer',src.replace('Lume.bindDom','const stop = Lume.bindDom')],
  ['trailing rebind',src+'\nLume.bindDom(document.body,meterState);'],
  ['global store shadow',src.replaceAll('meterState','document')],
  ['global builtin shadow',src.replaceAll('meterState','Object')],
  ['named DOM collision',src.replaceAll('meterState','meter')],
  ['extra import',"import x from 'other';\n"+src],
])test('refuses source: '+name,()=>assert.throws(()=>compileDeclarativeScript(source,html)));
for(const [name,markup] of [
  ['unknown method',html.replace('data-onclick="increase"','data-onclick="missing"')],
  ['primitive event key',html.replace('data-onclick="increase"','data-onclick="count"')],
  ['dynamic event attribute',html.replace('data-onclick="increase"','data-oninput="increase"')],
  ['inline event',html.replace('data-onclick="increase"','onclick="increase()"')],
  ['nested matched container',html.replace('<section id="meter">','<section id="meter"><div data-onclick="reset">').replace('</section>','</div></section>')],
  ['root match',html.replace('id="meter"','id="meter" data-onclick="reset"')],
  ['non-button match',html.replace('<button id="first"','<div id="first"').replace('</span></button>','</span></div>')],
  ['submit button',html.replace('type="button"','type="submit"')],
  ['missing ID',html.replace('id="first"','')],
  ['duplicate ID',html.replace('id="second"','id="first"')],
  ['method key text binding',html.replace('data-bind="count"','data-bind="increase"')],
  ['form integration',html.replace('<h1>','<form></form><h1>')],
  ['shadow scope',html.replace('<p id="message"','<p data-bind-scope id="message"')],
  ['extra script',html.replace('</section>','<script>bad()</script></section>')],
  ['extra root',html+'<section></section>'],
])test('refuses markup: '+name,()=>assert.throws(()=>compileDeclarativeScript(src,markup)));
test('CLI refuses unsupported source and does not overwrite',()=>{
  const dir=mkdtempSync(join(tmpdir(),'declarative-'));
  try{
    const s=join(dir,'app.js'),h=join(dir,'island.html'),out=join(dir,'output.js');
    const cli=fileURLToPath(new URL('./convert-declarative-study.mjs',import.meta.url));
    const run=()=>spawnSync(process.execPath,[cli,s,h,out],{encoding:'utf8'});
    writeFileSync(h,html);writeFileSync(s,src.replace("Lume.on('click')","Lume.on('input')"));
    assert.equal(run().status,1);assert.equal(existsSync(out),false);
    writeFileSync(s,src);assert.equal(run().status,0);assert.equal(readFileSync(out,'utf8'),compileDeclarativeScript(src,html));
    writeFileSync(out,'keep');assert.equal(run().status,1);assert.equal(readFileSync(out,'utf8'),'keep');
  } finally {rmSync(dir,{recursive:true,force:true});}
});

test('classic output preserves escaped script-looking text without raw HTML script delimiters',()=>{
  const escaped=src.replace("'<ready> & data'",String.raw`'\u003c/script>\u003c!--\u003cscript> & text'`);
  const code=compileDeclarativeScript(escaped,html);
  assert.doesNotMatch(code,/<\/script|<!--/i);
  assert.match(code,/\\x3c\/script/);
});
