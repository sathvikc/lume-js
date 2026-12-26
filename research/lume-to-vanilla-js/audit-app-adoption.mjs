import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { join, relative, resolve } from 'node:path';
import { execFileSync } from 'node:child_process';
import { pathToFileURL } from 'node:url';
import ts from 'typescript';
import { compileIsland } from './compiler/compile.mjs';
import { compileRepeatStudy } from './compiler/repeat-study.mjs';
import { hash } from './assets.mjs';

const [afterArg,docsArg]=process.argv.slice(2);
if(!afterArg||!docsArg)throw Error('Usage: node audit-app-adoption.mjs /path/to/after-bills /path/to/docs-copy');
const after=resolve(afterArg),docs=resolve(docsArg);
const afterRef=execFileSync('git',['-C',after,'rev-parse','HEAD'],{encoding:'utf8'}).trim();
assert.equal(afterRef,'b76ed50385873d13ee2db8442505588aeb616de9');
assert.equal(JSON.parse(readFileSync(join(docs,'package.json'),'utf8')).version,'0.39.1');
const files=(dir)=>readdirSync(dir,{withFileTypes:true}).flatMap(d=>d.isDirectory()?files(join(dir,d.name)):d.name.endsWith('.js')?[join(dir,d.name)]:[]).sort();
function refusal(compile,code,html){
  try{compile(code,html);return {accepted:true};}
  catch(e){return {accepted:false,diagnostic:e.message};}
}
function inventory(code,path,html){
  const file=ts.createSourceFile(path,code,ts.ScriptTarget.ESNext,true,ts.ScriptKind.JS);
  assert.equal(file.parseDiagnostics.length,0,path);
  const names=new Map();
  for(const node of file.statements){
    if(ts.isImportDeclaration(node)&&ts.isStringLiteral(node.moduleSpecifier)&&/^lume-js(?:\/|$)/.test(node.moduleSpecifier.text)){
      assert.ok(node.importClause?.namedBindings&&ts.isNamedImports(node.importClause.namedBindings));
      for(const n of node.importClause.namedBindings.elements)names.set(n.name.text,n.propertyName?.text??n.name.text);
    }
  }
  const calls={},repeats=[],stateShape=[];
  function visit(node){
    if(ts.isCallExpression(node)){
      let api;
      if(ts.isIdentifier(node.expression))api=names.get(node.expression.text);
      if(ts.isPropertyAccessExpression(node.expression)&&node.expression.expression.getText(file)==='Lume')api=node.expression.name.text;
      if(api){
        calls[api]=(calls[api]??0)+1;
        const pos=file.getLineAndCharacterOfPosition(node.getStart(file));
        if(api==='repeat'){
          const opts=node.arguments[3];
          repeats.push({line:pos.line+1,options:opts&&ts.isObjectLiteralExpression(opts)?opts.properties.map(p=>p.name?.getText(file)??'spread'):[opts?'dynamic':'missing']});
        }
        if(api==='state'){
          const init=node.arguments[0];
          const props=init&&ts.isObjectLiteralExpression(init)?init.properties.map(p=>{
            if(!ts.isPropertyAssignment(p))return ts.SyntaxKind[p.kind];
            const v=p.initializer;
            return ts.isStringLiteral(v)||ts.isNumericLiteral(v)||[ts.SyntaxKind.TrueKeyword,ts.SyntaxKind.FalseKeyword,ts.SyntaxKind.NullKeyword].includes(v.kind)?'primitive literal':ts.SyntaxKind[v.kind];
          }):[init?'dynamic initializer':'missing'];
          stateShape.push({line:pos.line+1,kinds:[...new Set(props)]});
        }
      }
    }
    ts.forEachChild(node,visit);
  }
  visit(file);
  return {path,sha256:hash(code),imports:[...names.values()].sort(),calls,repeats,stateShape,
    ordinary:refusal(compileIsland,code,html),repeatStudy:refusal(compileRepeatStudy,code,html)};
}
const afterHtml=readFileSync(join(after,'index.html'),'utf8');
const modules=files(join(after,'src/js'));
const direct=modules.map(p=>inventory(readFileSync(p,'utf8'),relative(after,p),afterHtml)).filter(r=>r.imports.length);
const counter=(await import(pathToFileURL(join(docs,'site/counter.mjs')).href)).default;
const runtime=readFileSync(join(docs,'vendor/lume-js/lume.global.js'),'utf8');
assert.ok(counter.script.startsWith(runtime+'\n'));
const authored=counter.script.slice(runtime.length+1);
const generatedSearch=readFileSync(join(docs,'dist-docs/_search/index.html'),'utf8');
const docsRows=[
  inventory(authored,'site/counter.mjs (authored browser script, excluding exact vendored runtime)',counter.markup),
  inventory(readFileSync(join(docs,'src/search-client.js'),'utf8'),'src/search-client.js',generatedSearch),
  inventory(readFileSync(join(docs,'src/copy-code.js'),'utf8'),'src/copy-code.js',readFileSync(join(docs,'dist-docs/examples/counter/index.html'),'utf8'))
];
assert.ok([...direct,...docsRows].every(r=>!r.ordinary.accepted&&!r.repeatStudy.accepted));
const totals=rows=>rows.reduce((a,r)=>{for(const [k,n] of Object.entries(r.calls))a[k]=(a[k]??0)+n;return a;},{});
console.log(JSON.stringify({afterBills:{ref:afterRef,version:'0.62.3',vendoredLume:'2.7.0',authoredJsModules:modules.length,directLumeModules:direct.length,calls:totals(direct),modules:direct},
  docs:{ref:'335ce4dffed6ae5f77e913afd5dbc119f276432b',version:'0.39.1',vendoredLume:'2.8.0',calls:totals(docsRows),modules:docsRows}},null,2));
