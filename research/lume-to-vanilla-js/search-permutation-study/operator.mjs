import fs from 'node:fs';
import path from 'node:path';
import ts from 'typescript';
import {JSDOM} from 'jsdom';
import {createHash} from 'node:crypto';
import assert from 'node:assert/strict';
const sha=s=>createHash('sha256').update(s).digest('hex');
const id=(n,name)=>!!n&&ts.isIdentifier(n)&&(name===undefined||n.text===name);
const prop=(n,name)=>!!n&&ts.isPropertyAccessExpression(n)&&!n.questionDotToken&&n.name.text===name;
const call=(n,name)=>!!n&&ts.isCallExpression(n)&&!n.questionDotToken&&prop(n.expression,name);
const literal=(n,name)=>!!n&&ts.isStringLiteral(n)&&(name===undefined||n.text===name);
const arrow=n=>ts.isArrowFunction(n)&&!n.modifiers?.length&&!n.typeParameters&&!n.parameters.some(p=>!id(p.name)||p.initializer||p.dotDotDotToken);
const reserved=new Set(['__proto__','constructor','prototype',...Object.getOwnPropertyNames(Object.prototype)]);
// Only the option/factory/DOM subset is proved. The caller's permutation
// invariant and closed page lifetime are an explicit research contract,
// not inferred for arbitrary JS/ranking functions.
export function provePermutation(source,html,name='search.js'){
 const f=ts.createSourceFile(name,source,ts.ScriptTarget.ES2020,true,ts.ScriptKind.JS);
 const fail=(n,m)=>{const x=f.getLineAndCharacterOfPosition((n??f).getStart(f));throw Error(name+':'+(x.line+1)+': '+m)};
 if(f.parseDiagnostics.length)fail(f,'Invalid source');
 const opts={allowJs:true,noLib:true,noResolve:true},host=ts.createCompilerHost(opts);host.getSourceFile=n=>n===name?f:undefined;
 const checker=ts.createProgram([name],opts,host).getTypeChecker(),symbol=n=>checker.getSymbolAtLocation(n);
 const nodes=[];const walk=n=>{nodes.push(n);ts.forEachChild(n,walk)};walk(f);
 const repeats=nodes.filter(n=>call(n,'repeat')&&id(n.expression.expression,'Lume'));
 if(repeats.length!==1)fail(f,'Require exactly one direct repeat site');
 const r=repeats[0];
 if(symbol(r.expression.expression))fail(r,'Runtime receiver shadowed');
 if(r.arguments.length!==4||!id(r.arguments[0])||!id(r.arguments[1])||!literal(r.arguments[2])||!ts.isObjectLiteralExpression(r.arguments[3]))fail(r,'Use local container, store, literal field and options');
 const [list,store,field,object]=r.arguments,fields=new Map();
 for(const p of object.properties){if(!ts.isPropertyAssignment(p)||!id(p.name)||fields.has(p.name.text))fail(p,'Unknown/duplicate option');fields.set(p.name.text,p.initializer);}
 if(fields.size!==5||!['key','element','create','update','preserveScroll'].every(k=>fields.has(k))||fields.get('preserveScroll').kind!==ts.SyntaxKind.NullKeyword)fail(object,'Require closed adoption options and scroll preservation disabled');
 const key=fields.get('key'),factory=fields.get('element'),create=fields.get('create'),update=fields.get('update');
 if(!arrow(key)||key.parameters.length!==1||!ts.isPropertyAccessExpression(key.body)||key.body.questionDotToken||symbol(key.body.expression)!==symbol(key.parameters[0].name)||reserved.has(key.body.name.text))fail(key,'Only direct own item key');
 if(!arrow(factory)||factory.parameters.length||!ts.isElementAccessExpression(factory.body)||factory.body.questionDotToken||!id(factory.body.expression)||!ts.isPostfixUnaryExpression(factory.body.argumentExpression)||factory.body.argumentExpression.operator!==ts.SyntaxKind.PlusPlusToken||!id(factory.body.argumentExpression.operand))fail(factory,'Require existing row cursor factory');
 const rowRef=factory.body.expression,cursorRef=factory.body.argumentExpression.operand,rows=symbol(rowRef)?.valueDeclaration,cursor=symbol(cursorRef)?.valueDeclaration;
 if(!rows||!ts.isVariableDeclaration(rows)||!(rows.parent.flags&ts.NodeFlags.Const)||!call(rows.initializer,'from')||!id(rows.initializer.expression.expression,'Array')||rows.initializer.arguments.length!==1||!prop(rows.initializer.arguments[0],'children')||symbol(rows.initializer.arguments[0].expression)!==symbol(list))fail(factory,'Factory must adopt Array.from(container.children)');
 if(!cursor||!ts.isVariableDeclaration(cursor)||!(cursor.parent.flags&ts.NodeFlags.Let)||!ts.isNumericLiteral(cursor.initializer)||cursor.initializer.text!=='0')fail(factory,'Initial cursor must be zero');
 if(nodes.filter(n=>id(n)&&symbol(n)===symbol(cursorRef)).some(n=>n!==cursor.name&&n!==cursorRef))fail(cursor,'Adoption cursor escapes');
 const listDecl=symbol(list)?.valueDeclaration;
 if(!listDecl||!ts.isVariableDeclaration(listDecl)||!(listDecl.parent.flags&ts.NodeFlags.Const)||!call(listDecl.initializer,'getElementById')||!id(listDecl.initializer.expression.expression,'document')||listDecl.initializer.arguments.length!==1||!literal(listDecl.initializer.arguments[0]))fail(list,'Bind existing container by fixed ID');
 const storeDecl=symbol(store)?.valueDeclaration;
 if(!storeDecl||!ts.isVariableDeclaration(storeDecl)||!(storeDecl.parent.flags&ts.NodeFlags.Const)||!call(storeDecl.initializer,'state')||!id(storeDecl.initializer.expression.expression,'Lume')||storeDecl.initializer.arguments.length!==1||!ts.isObjectLiteralExpression(storeDecl.initializer.arguments[0])||!storeDecl.initializer.arguments[0].properties.some(p=>ts.isPropertyAssignment(p)&&p.name.getText(f)===field.text))fail(store,'Require local Lume state with initial list key');
 if(!arrow(create)||create.parameters.length||!ts.isBlock(create.body)||create.body.statements.length)fail(create,'Require empty create callback (no create/cleanup effects)');
 if(!arrow(update)||update.parameters.length!==2||!ts.isBlock(update.body)||update.body.statements.length!==1||!ts.isExpressionStatement(update.body.statements[0]))fail(update,'Require one update assignment');
 const a=update.body.statements[0].expression;
 if(!ts.isBinaryExpression(a)||a.operatorToken.kind!==ts.SyntaxKind.EqualsToken||!prop(a.left,'hidden')||symbol(a.left.expression)!==symbol(update.parameters[1].name)||!ts.isPropertyAccessExpression(a.right)||a.right.questionDotToken||symbol(a.right.expression)!==symbol(update.parameters[0].name)||reserved.has(a.right.name.text))fail(update,'Require row.hidden = item.ownBooleanField');
 const dom=new JSDOM(html);let count;
 try{
  const container=dom.window.document.getElementById(listDecl.initializer.arguments[0].text);
  if(!container||dom.window.document.querySelectorAll('[id]').length!==new Set([...dom.window.document.querySelectorAll('[id]')].map(x=>x.id)).size)fail(list,'Missing or duplicate container IDs');
  if(container.childNodes.length!==container.children.length)fail(list,'Unproved child-node topology');
  count=container.children.length;
  for(const el of container.querySelectorAll('*'))if(el.namespaceURI!=='http://www.w3.org/1999/xhtml'||el.localName.includes('-')||el.hasAttribute('is')||el.matches('iframe,object,embed,script,template'))fail(list,'Unsupported row/descendant topology');
 }finally{dom.window.close();}
 return {kind:'closed adopted-key permutation; caller invariant and page lifetime explicit',key:key.body.name.text,hidden:a.right.name.text,container:listDecl.initializer.arguments[0].text,arrayKey:field.text,initialRows:count,sourceSha256:sha(source),htmlSha256:sha(html)};
}

const pin='c28ddc0a2b8c17f82075746daba4bf088254ae9995c0ee211b3a44640dc7d948';
// Extract only the exact pinned LIS and focus preservation helpers. Reuse
// the existing native behavior rather than invent alternate reconciliation.
export function generateOperator(repeatSource,contract){
 assert.equal(sha(repeatSource),pin,'Unexpected upstream repeat implementation');
 const source=ts.createSourceFile('repeat.js',repeatSource,ts.ScriptTarget.ES2020,true,ts.ScriptKind.JS);
 const helper=n=>{const list=source.statements.filter(x=>ts.isFunctionDeclaration(x)&&x.name?.text===n);assert.equal(list.length,1);return list[0].getText(source).replace(/^export /,'')};
 return `${helper('stableChainMarkers')}
${helper('defaultFocusPreservation')}
function adoptPermutation(container,store,arrayKey,options){
 const {key,element,create,update}=options;
 const keyField=${JSON.stringify(contract.key)},flagField=${JSON.stringify(contract.hidden)};
 const expectedOptions=['key','element','create','update','preserveScroll'];
 if(Object.keys(options).length!==expectedOptions.length||expectedOptions.some(k=>!Object.prototype.hasOwnProperty.call(options,k))||
    options.preserveScroll!==null||[key,element,create,update].some(fn=>typeof fn!=='function')||
    typeof store.$subscribe!=='function'||container.childNodes.length!==container.children.length)
    throw Error('Closed permutation contract mismatch');
 const existing=Array.from(container.children),known=new Set(existing),rows=new Map();
 let initialized=false;
 function validate(items){
   if(!Array.isArray(items)||items.length!==existing.length||
      container.childNodes.length!==known.size||container.children.length!==known.size||
      Array.from(container.children).some(el=>!known.has(el)))
     throw Error('Closed permutation changed cardinality or DOM ownership');
   const keys=[],seen=new Set();
   for(const item of items){
     if(!item||Object.getPrototypeOf(item)!==Object.prototype)throw Error('Closed permutation wants plain row data');
     const id=Object.getOwnPropertyDescriptor(item,keyField),flag=Object.getOwnPropertyDescriptor(item,flagField);
     if(!id||!flag||!Object.prototype.hasOwnProperty.call(id,'value')||!Object.prototype.hasOwnProperty.call(flag,'value')||
        !(typeof id.value==='string'||typeof id.value==='number'&&Number.isFinite(id.value))||typeof flag.value!=='boolean')
       throw Error('Closed permutation wants own primitive key and boolean flag');
     const k=key(item);
     if(k!==id.value||seen.has(k)||initialized&&!rows.has(k))throw Error('Closed permutation unknown or duplicate key');
     seen.add(k);keys.push(k);
   }
   return keys;
 }
 function render(){
   const items=store[arrayKey],keys=validate(items);
   const first=!initialized;
   if(first){
     for(let i=0;i<items.length;i++){
       const el=element();
       if(el!==existing[i])throw Error('Closed permutation unexpected row factory identity');
       rows.set(keys[i],{el});
     }
   }
   const next=[];
   for(let i=0;i<items.length;i++){
     const item=items[i],r=rows.get(keys[i]),el=r.el;
     if(first&&create(item,el,i)!==undefined)throw Error('Closed permutation unexpected create cleanup');
     if(r.item!==item||r.index!==i)update(item,el,i,{isFirstRender:first});
     r.item=item;r.index=i;next.push(el);
   }
   const restore=document.body.contains(container)?defaultFocusPreservation(container):null;
   const old=new Map(Array.from(container.children,(el,i)=>[el,i]));
   const settled=stableChainMarkers(next.map(el=>old.get(el)));
   let anchor=null;
   for(let i=next.length-1;i>=0;i--){
     const el=next[i];
     if(!settled[i])container.insertBefore(el,anchor);
     anchor=el;
   }
   if(restore)restore();
   initialized=true;
 }
 const unsub=store.$subscribe(arrayKey,render);
 return ()=>{
   unsub();
   // This exact no-op-create contract has no row callbacks or extra nodes.
   while(container.firstChild)container.removeChild(container.firstChild);
   rows.clear();
   known.clear();
 };
}
`;
}
export const repeatSource=fs.readFileSync(path.resolve('node_modules/lume-js/src/addons/repeat.js'),'utf8');
