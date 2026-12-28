import fs from 'node:fs';
import path from 'node:path';
import ts from 'typescript';
import {JSDOM} from 'jsdom';
import {createHash} from 'node:crypto';
const hash=s=>createHash('sha256').update(s).digest('hex');
const ident=(n,x)=>ts.isIdentifier(n)&&n.text===x;
const prop=(n,x)=>ts.isPropertyAccessExpression(n)&&!n.questionDotToken&&n.name.text===x;
const call=n=>ts.isCallExpression(n)&&!n.questionDotToken;
const exportFlag=n=>!!n.modifiers?.some(m=>m.kind===ts.SyntaxKind.ExportKeyword);
const reserved=new Set(['__proto__','constructor','prototype',...Object.getOwnPropertyNames(Object.prototype)]);
// Explicit external entry/ownership mapping; not a universal JS analyzer.
export const config={entry:'app.js',ownerFile:'store.js',owner:'store',initialize:'initStore',html:'index.html',externalSlot:'__LUME_URI__'};
export function analyze(root,c=config,mutations={}){
 const files=new Map(),visiting=new Set(),edges=[];
 const fail=(f,n,m)=>{const p=f.getLineAndCharacterOfPosition(n.getStart(f));throw Error(path.relative(root,f.fileName)+':'+(p.line+1)+': '+m)};
 const resolve=(from,s)=>{
   if(!/^\.\.?\//.test(s)||!s.endsWith('.js'))throw Error('Unknown import '+s);
   const next=path.resolve(path.dirname(from),s);
   if(!next.startsWith(root+path.sep))throw Error('Import leaves owner graph');
   return next;
 };
 function visit(file){
  if(visiting.has(file))return;
  visiting.add(file);
  const rel=path.relative(root,file),src=mutations[rel]??fs.readFileSync(file,'utf8');
  const f=ts.createSourceFile(file,src,ts.ScriptTarget.ESNext,true,ts.ScriptKind.JS);
  if(f.parseDiagnostics.length)fail(f,f,'Invalid source');
  files.set(file,f);
  for(const n of f.statements){
   if(ts.isImportDeclaration(n)&&ts.isStringLiteral(n.moduleSpecifier)){
    if(!n.importClause||n.importClause.isTypeOnly||!ts.isNamedImports(n.importClause.namedBindings))fail(f,n,'Require explicit named local imports');
    const target=resolve(file,n.moduleSpecifier.text);edges.push([rel,path.relative(root,target)]);visit(target);
   }
   if(ts.isExportDeclaration(n)&&n.moduleSpecifier)fail(f,n,'Re-export outside proof');
  }
 }
 root=path.resolve(root);
 const entry=path.join(root,c.entry),ownerFile=path.join(root,c.ownerFile);visit(entry);
 const host=ts.createCompilerHost({allowJs:true,noLib:true});
 host.getSourceFile=n=>files.get(n);
 host.fileExists=n=>files.has(n);
 host.readFile=n=>files.get(n)?.text;
 host.resolveModuleNames=(specs,containing)=>specs.map(s=>{try{return {resolvedFileName:resolve(containing,s),extension:ts.Extension.Js}}catch{return undefined}});
 const checker=ts.createProgram([...files.keys()],{allowJs:true,noLib:true},host).getTypeChecker();
 const sym=n=>ts.isShorthandPropertyAssignment(n.parent)&&n.parent.name===n?checker.getShorthandAssignmentValueSymbol(n.parent):checker.getSymbolAtLocation(n);
 const canonical=n=>{const s=sym(n);return s?.flags&ts.SymbolFlags.Alias?checker.getAliasedSymbol(s):s;};
 const all=[];for(const f of files.values()){const walk=n=>{all.push([f,n]);ts.forEachChild(n,walk)};walk(f);}
 const f=files.get(ownerFile);
 if(!f)throw Error('Owner module not reachable');
 const defs=all.filter(([file,n])=>file===f&&ts.isVariableDeclaration(n)&&ident(n.name,c.owner)&&n.initializer?.kind===ts.SyntaxKind.NullKeyword&&exportFlag(n.parent.parent));
 if(defs.length!==1)fail(f,f,'Require one exported initialized owner');
 const ownerSym=canonical(defs[0][1].name);
 const inits=all.filter(([file,n])=>file===f&&ts.isFunctionDeclaration(n)&&n.name&&ident(n.name,c.initialize)&&exportFlag(n));
 if(inits.length!==1)fail(f,f,'Require one exported owner initializer');
 const init=inits[0][1],initSym=canonical(init.name);
 if(init.parameters.length!==1||!ts.isIdentifier(init.parameters[0].name)||init.parameters[0].initializer||init.parameters[0].dotDotDotToken||init.body?.statements.length!==2)fail(f,init,'Unknown initializer contract');
 const param=init.parameters[0].name,paramSym=sym(param);
 const [assign,ret]=init.body.statements;
 const a=assign.expression;
 if(!ts.isExpressionStatement(assign)||!ts.isBinaryExpression(a)||a.operatorToken.kind!==ts.SyntaxKind.EqualsToken||canonical(a.left)!==ownerSym||!call(a.right)||sym(a.right.expression)!==paramSym||a.right.arguments.length!==1||!ts.isObjectLiteralExpression(a.right.arguments[0])||!ts.isReturnStatement(ret)||canonical(ret.expression)!==ownerSym)fail(f,init,'Use fresh fixed data object and return owner');
 const fields=new Set();
 for(const p of a.right.arguments[0].properties){
   if(!ts.isPropertyAssignment(p)||!ts.isIdentifier(p.name)||p.name.text.startsWith('$')||reserved.has(p.name.text)||fields.has(p.name.text))fail(f,p,'Require unique static own data fields');
   // No code evaluation to discover schema: initial values are pure literal
   // primitives/empty array; no initial object alias to the store itself.
   if(!(ts.isStringLiteral(p.initializer)||ts.isNumericLiteral(p.initializer)||[ts.SyntaxKind.NullKeyword,ts.SyntaxKind.TrueKeyword,ts.SyntaxKind.FalseKeyword].includes(p.initializer.kind)||ts.isArrayLiteralExpression(p.initializer)&&!p.initializer.elements.length))fail(f,p,'Unknown initial value/alias');
   fields.add(p.name.text);
 }
 const imports=all.filter(([,n])=>call(n)&&n.expression.kind===ts.SyntaxKind.ImportKeyword);
 if(imports.length!==1)throw Error('Require single declared external runtime import');
 const [ef,di]=imports[0],arg=di.arguments[0],awaited=di.parent,dm=awaited.parent;
 if(ef.fileName!==entry||di.arguments.length!==1||!prop(arg,c.externalSlot)||!ident(arg.expression,'window')||!ts.isAwaitExpression(awaited)||!ts.isVariableDeclaration(dm)||dm.initializer!==awaited||!ts.isObjectBindingPattern(dm.name))fail(ef,di,'Unproved dynamic runtime source');
 const api=new Map();
 for(const e of dm.name.elements){if(!ts.isIdentifier(e.name)||e.initializer||e.dotDotDotToken)fail(ef,e,'Unknown runtime binding');api.set((e.propertyName??e.name).text,sym(e.name));}
 if(api.size!==3||!['state','bindDom','effect'].every(k=>api.has(k)))fail(ef,dm,'Unknown runtime exports');
 let initCalls=0,bindCalls=0,effects=0;
 const refs=[],listed=new Set();
 for(const [file,n] of all){
   if(ts.isIdentifier(n)&&['eval','Function','Proxy','Reflect'].includes(n.text)&&!sym(n))fail(file,n,'Unproved ambient metaprogramming');
   if(ts.isWithStatement(n)||ts.isExportAssignment(n)||ts.isExportDeclaration(n))fail(file,n,'Unproved dynamic scope or export');
   if(!ts.isIdentifier(n))continue;
   const p=n.parent,s=canonical(n);
   if(s===ownerSym){
    if(n===defs[0][1].name||n===a.left||n===ret.expression||ts.isImportSpecifier(p))continue;
    if(ts.isPropertyAccessExpression(p)&&p.expression===n&&!p.questionDotToken&&fields.has(p.name.text)){
     if(ts.isDeleteExpression(p.parent)||call(p.parent)&&p.parent.expression===p||ts.isTaggedTemplateExpression(p.parent)&&p.parent.tag===p)fail(file,p,'Delete or direct owner method receiver outside proof');
     let t=p;
     while((ts.isPropertyAccessExpression(t.parent)||ts.isElementAccessExpression(t.parent))&&t.parent.expression===t)t=t.parent;
     const q=t.parent;
     const mutation=ts.isBinaryExpression(q)&&q.left===t&&q.operatorToken.kind>=ts.SyntaxKind.FirstAssignment&&q.operatorToken.kind<=ts.SyntaxKind.LastAssignment||
          (ts.isPrefixUnaryExpression(q)||ts.isPostfixUnaryExpression(q))&&q.operand===t&&[ts.SyntaxKind.PlusPlusToken,ts.SyntaxKind.MinusMinusToken].includes(q.operator);
     const kind=mutation?(t===p?'root write':'nested write'):call(q)&&q.expression===t?'nested method':'read';
     if(mutation&&t!==p)fail(file,t,'Nested write outside fixed-schema proof');
     refs.push({file:path.relative(root,file.fileName),line:file.getLineAndCharacterOfPosition(n.getStart()).line+1,key:p.name.text,kind});continue;
    }
    if(call(p)&&sym(p.expression)===api.get('bindDom')&&p.arguments.length===2&&p.arguments[1]===n&&prop(p.arguments[0],'body')&&ident(p.arguments[0].expression,'document')){bindCalls++;continue;}
    fail(file,n,'Owner escape, unknown/dynamic field or reflection');
   }
   if(s===initSym){
    if(n===init.name||ts.isImportSpecifier(p))continue;
    if(file===ef&&call(p)&&p.expression===n&&p.arguments.length===1&&sym(p.arguments[0])===api.get('state')&&ts.isExpressionStatement(p.parent)&&p.parent.parent===file){initCalls++;continue;}
    fail(file,n,'Initializer must be called once at entry; returned owner not consumed');
   }
   if(sym(n)===paramSym&&n!==param&&n!==a.right.expression)fail(file,n,'State factory escaped initializer');
   for(const [key,id] of api){
    if(sym(n)!==id||ts.isBindingElement(p))continue;
    if(key==='state'&&call(p)&&canonical(p.expression)===initSym&&p.arguments[0]===n)continue;
    if(key==='bindDom'&&call(p)&&p.expression===n&&p.arguments.length===2&&canonical(p.arguments[1])===ownerSym)continue;
    if(key==='effect'&&call(p)&&p.expression===n&&p.arguments.length===1&&ts.isArrowFunction(p.arguments[0])){effects++;continue;}
    fail(file,n,'Unproved runtime function escape/use: '+key);
   }
 }
 if(initCalls!==1||bindCalls!==1||effects===0)throw Error('Unexpected owner lifecycle');
 const html=mutations[c.html]??fs.readFileSync(path.join(root,c.html),'utf8');
 const dom=new JSDOM(html);let bindings;
 try{
  const doc=dom.window.document,scripts=[...doc.querySelectorAll('script')];
  if(scripts.length!==1||scripts[0].getAttribute('type')!=='module'||scripts[0].getAttribute('src')!=='./'+c.entry)throw Error('Unknown script/entry graph');
  if(doc.querySelector('iframe,object,embed'))throw Error('Unknown embedded graph');
  bindings=[];
  for(const el of doc.querySelectorAll('*'))for(const attr of el.attributes){
   if(/^on/i.test(attr.name))throw Error('Unknown inline handler');
   if(['data-bind','data-hidden','data-disabled','data-checked','data-required','data-aria-expanded','data-aria-hidden'].includes(attr.name)){
    if(!fields.has(attr.value))throw Error('Unknown/dynamic markup key '+attr.value);bindings.push({tag:el.tagName,key:attr.value,kind:attr.name});
   }
  }
 }finally{dom.window.close();}
 return {scope:'Closed local module graph, declared trusted runtime slot and static original binding markup. No arbitrary JS/host escape or reflection proof.',entry:c.entry,owner:c.ownerFile,files:[...files.entries()].map(([name,file])=>({file:path.relative(root,name),sha256:hash(file.text)})),edges,fields:[...fields],refs,bindings,initCalls,bindCalls,effects,htmlSha256:hash(html),counts:Object.fromEntries([...new Set(refs.map(r=>r.kind))].map(k=>[k,refs.filter(r=>r.kind===k).length]))};
}
