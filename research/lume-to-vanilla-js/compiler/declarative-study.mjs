// Isolated classic-script study. Reuse the existing AST expression/statement
// compiler, but recognize the authored public state-method/on pattern first.
// Neither original source nor its served event attributes are modified.
import ts from 'typescript';
import { JSDOM } from 'jsdom';
import { transformSync } from 'esbuild';
import { compileIsland } from './compile.mjs';

const q=JSON.stringify;
const reserved=new Set([...Object.getOwnPropertyNames(Object.prototype),'prototype']);
const id=(n,v)=>n&&ts.isIdentifier(n)&&n.text===v;
const plainMember=(node,object,name)=>ts.isPropertyAccessExpression(node)&&!node.questionDotToken&&id(node.expression,object)&&id(node.name,name);
const call=(node,object,name)=>node&&ts.isCallExpression(node)&&!node.questionDotToken&&!node.typeArguments&&plainMember(node.expression,object,name);

function parse(source,name){
  const file=ts.createSourceFile(name,source,ts.ScriptTarget.ES2020,true,ts.ScriptKind.JS);
  const fail=(node,message)=>{
    const p=file.getLineAndCharacterOfPosition(node?.getStart(file)??0);
    throw Error(`${name}:${p.line+1}:${p.character+1}: ${message}`);
  };
  if(file.parseDiagnostics.length)fail(file,'Invalid JavaScript source.');
  transformSync(source,{loader:'js',format:'iife',target:'es2020',sourcefile:name});
  const [declaration,binding,...rest]=file.statements;
  if(rest.length||!declaration||!ts.isVariableStatement(declaration)||declaration.modifiers?.length||
    !(declaration.declarationList.flags&ts.NodeFlags.Const)||declaration.declarationList.declarations.length!==1)
    fail(declaration,'Use exactly one private const store = Lume.state({...}), then Lume.bindDom(...).');
  const d=declaration.declarationList.declarations[0];
  if(!ts.isIdentifier(d.name)||d.type||d.exclamationToken||!call(d.initializer,'Lume','state')||d.initializer.arguments.length!==1||
    !ts.isObjectLiteralExpression(d.initializer.arguments[0]))
    fail(d,'Use a direct Lume.state object literal with primitive data and static methods.');
  const store=d.name.text;
  if(!/^[a-z][A-Za-z0-9_]*$/.test(store)||['document','window','globalThis','console','undefined','eval','arguments','queueMicrotask','setTimeout','clearTimeout','requestAnimationFrame','cancelAnimationFrame'].includes(store))
    fail(d,'Use a private lower-case app store identifier, not a browser/global binding.');
  const primitive=[],methods=[],keys=new Set();
  for(const p of d.initializer.arguments[0].properties){
    if(!ts.isPropertyAssignment(p)&&!ts.isMethodDeclaration(p))fail(p,'Use primitive property assignments and ordinary zero-parameter methods only.');
    if(!ts.isIdentifier(p.name)&&!ts.isStringLiteral(p.name))fail(p,'Use literal state keys.');
    const key=p.name.text;
    if(!/^[A-Za-z_][A-Za-z0-9_]*$/.test(key)||reserved.has(key)||keys.has(key))fail(p,'Invalid, reserved or duplicate state key.');
    keys.add(key);
    if(ts.isMethodDeclaration(p)){
      if(!ts.isIdentifier(p.name)||p.modifiers?.length||p.asteriskToken||p.questionToken||p.typeParameters||p.type||p.parameters.length||!p.body)
        fail(p,'Only ordinary synchronous zero-parameter methods; this, event introspection and async are not compiled.');
      methods.push({key,body:p.body.getText(file)});
    }else primitive.push(p.getText(file));
  }
  if(!primitive.length||!methods.length)fail(d,'Declare primitive state and at least one static click method.');
  if(!binding||!ts.isExpressionStatement(binding)||!call(binding.expression,'Lume','bindDom')||binding.expression.arguments.length!==3)
    fail(binding,'Use one direct Lume.bindDom call with default readiness; a disposable/rebindable mount is unsupported.');
  const [root,sourceStore,option]=binding.expression.arguments;
  if(!call(root,'document','querySelector')||root.arguments.length!==1||!ts.isStringLiteral(root.arguments[0])||
    !/^(?:[a-z][a-z0-9-]*|#[A-Za-z][A-Za-z0-9_-]*)$/.test(root.arguments[0].text)||!id(sourceStore,store))
    fail(binding,'Use document.querySelector with a fixed root tag or simple ID and the declared store.');
  const selector=root.arguments[0].text;
  if(!ts.isObjectLiteralExpression(option)||option.properties.length!==1)fail(option,'Use exactly {handlers:[Lume.on("click")]} with default readiness.');
  const p=option.properties[0];
  if(!ts.isPropertyAssignment(p)||!id(p.name,'handlers')||!ts.isArrayLiteralExpression(p.initializer)||p.initializer.elements.length!==1)
    fail(option,'Only the literal Lume.on("click") handler is supported.');
  const on=p.initializer.elements[0];
  if(!call(on,'Lume','on')||on.arguments.length!==1||!ts.isStringLiteral(on.arguments[0])||on.arguments[0].text!=='click')
    fail(on,'Only the literal click event is supported; no custom or dynamic handlers.');
  return {store,primitive,methods,selector};
}

function markupPlan(html,parsed,name){
  const dom=new JSDOM(html);
  try{
    const document=dom.window.document,root=document.body.firstElementChild;
    const fail=message=>{throw Error(name+': '+message);};
    if(parsed.store in dom.window)fail('The private store name collides with a browser/global/named DOM property.');
    if(document.doctype||document.head.children.length||document.body.children.length!==1||!root||
      [...document.body.childNodes].some(n=>n.nodeType===3&&n.textContent.trim())||
      !root.matches(parsed.selector)||document.querySelectorAll(parsed.selector).length!==1)
      fail('Provide exactly the fixed root fragment selected by the original script.');
    if(root.matches('form,input,select,textarea,fieldset')||root.querySelector('form,input,select,textarea,fieldset'))
      fail('Only text bindings and native click buttons; form integration is outside this classic-script study.');
    const events=[],ids=new Set(),methods=new Set(parsed.methods.map(m=>m.key));
    for(const el of [root,...root.querySelectorAll('*')]){
      for(const attr of [...el.attributes]){
        if(/^on/i.test(attr.name))fail('Inline executable event attributes are unsupported.');
        if(!/^data-on/i.test(attr.name))continue;
        if(attr.name!=='data-onclick'||el===root||el.tagName!=='BUTTON'||el.getAttribute('type')!=='button'||
          !/^[A-Za-z][A-Za-z0-9_-]*$/.test(el.id)||ids.has(el.id)||!methods.has(attr.value))
          fail('Each data-onclick must be a unique fixed <button type="button"> below root, naming a declared static method.');
        ids.add(el.id);events.push({id:el.id,key:attr.value});
        // This is only an internal planning copy for the original compiler,
        // never a served HTML edit. The generated outer guard retains the
        // original event mapping as part of the runtime contract.
        el.removeAttribute(attr.name);
      }
    }
    if(events.length===0||parsed.methods.some(m=>!events.some(e=>e.key===m.key)))fail('Every static method must have an explicit click target.');
    return {events,loweredMarkup:root.outerHTML};
  }finally{dom.window.close();}
}

/** Accept the complete authored tail of one isolated classic script.
 *  The caller must verify/extract any known vendored runtime; no other
 *  document script may consume the private top-level store. No dispose API.
 */
export function compileDeclarativeScript(source,html,{sourceName='app.js',htmlName='island.html'}={}){
  const parsed=parse(source,sourceName),plan=markupPlan(html,parsed,htmlName);
  // Let the proven AST parser validate all primitive literals and method
  // bodies. Fresh symbols are internal lowering, not required source edits.
  const reservedNames=new Set([parsed.store,'state','bindDom','root','mount']);
  let serial=0;
  const fresh=()=>{let n;do{n='__lumeStatic'+serial++;}while(reservedNames.has(n));reservedNames.add(n);return n;};
  const unbind=fresh(),listeners=new Map(parsed.methods.map(m=>[m.key,fresh()]));
  const targets=plan.events.map(e=>({...e,local:fresh()}));
  const lowered=`import {state,bindDom} from 'lume-js';
export function mount(root){
  const ${parsed.store}=state({${parsed.primitive.join(',')}});
  const ${unbind}=bindDom(root,${parsed.store},{immediate:true});
  ${parsed.methods.map(m=>`const ${listeners.get(m.key)}=()=>${m.body};`).join('\n')}
  ${targets.map(e=>`const ${e.local}=root.querySelector(${q('#'+e.id)});\n${e.local}.addEventListener('click',${listeners.get(e.key)});`).join('\n')}
  return ()=>{
    ${targets.map(e=>`${e.local}.removeEventListener('click',${listeners.get(e.key)});`).join('\n')}
    ${unbind}();
  };
}`;
  let generated;
  try{generated=compileIsland(lowered,plan.loweredMarkup,{sourceName:sourceName+' (internal declarative lowering)',htmlName});}
  catch(e){throw Error('Unsupported declarative primitive/method body: '+e.message);}
  // The existing mount disposer is intentionally not exposed or called:
  // ordinary bindDom on() cleanup does NOT detach a retained element's
  // listener. A classic document/frame lifetime is the proven contract.
  const output=`// Generated isolated classic island — no Lume runtime.
(()=>{
${generated.replace('export function mount(root)','function mount(root)')}
function start(){
  if(document.scripts.length!==1)throw Error('Declarative island requires one isolated classic script');
  const roots=document.querySelectorAll(${q(parsed.selector)});
  if(roots.length!==1)throw Error('Declarative island root mismatch');
  const root=roots[0],actual=[];
  for(const el of [root,...root.querySelectorAll('*')]){
    for(const attr of el.attributes){
      if(/^on/i.test(attr.name)||(/^data-on/i.test(attr.name)&&attr.name!=='data-onclick'))
        throw Error('Declarative island event attribute mismatch');
      if(attr.name==='data-onclick'){
        if(el===root||el.tagName!=='BUTTON'||el.getAttribute('type')!=='button')
          throw Error('Declarative island event target mismatch');
        actual.push([el.id,attr.value]);
      }
    }
  }
  if(JSON.stringify(actual)!==${q(JSON.stringify(plan.events.map(e=>[e.id,e.key])))})
    throw Error('Declarative island event mapping mismatch');
  mount(root);
}
if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',start,{once:true});else start();
})();\n`;
  // These sequences can only occur inside emitted quoted data. Avoid
  // terminating/escaping an inline HTML script when the authored source
  // used JS escapes for the same text. The decoded JS value is unchanged.
  return output.replace(/<(?=\/script|!--)/gi,'\\x3c');
}
