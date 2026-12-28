// Research-only specialization of one repeated, private cloned-template region.
// Deliberately strict: no exported/shared state, dynamic paths, forms, custom
// elements, observer/effect/repeat, unknown handlers or rebind.
import ts from 'typescript';
import {JSDOM} from 'jsdom';
import {transformSync} from 'esbuild';

const q=JSON.stringify;
const id=(n,v)=>ts.isIdentifier(n)&&n.text===v;
const prop=(n,k)=>ts.isPropertyAccessExpression(n)&&!n.questionDotToken&&n.name.text===k;
const str=(n,v)=>ts.isStringLiteral(n)&&(v===undefined||n.text===v);
const methodCall=(n,name)=>ts.isCallExpression(n)&&!n.questionDotToken&&prop(n.expression,name);
const lumeCall=(n,name)=>methodCall(n,name)&&id(n.expression.expression,'Lume');
const reserved=new Set(['__proto__','prototype','constructor',...Object.getOwnPropertyNames(Object.prototype)]);
const safeString=new Set(['lang','dir','title','aria-label','aria-describedby']);
const walk=(n,fn)=>{fn(n);ts.forEachChild(n,c=>walk(c,fn));};
const ancestor=(n,match)=>{for(let p=n.parent;p;p=p.parent)if(match(p))return p;};
const between=(n,outer)=>n.getStart()>=outer.getStart()&&n.end<=outer.end;
const constDecl=n=>ts.isVariableDeclaration(n)&&ts.isIdentifier(n.name)&&n.initializer&&
  ts.isVariableDeclarationList(n.parent)&&!!(n.parent.flags&ts.NodeFlags.Const)&&
  n.parent.declarations.length===1&&ts.isVariableStatement(n.parent.parent);

function parse(source,name){
  const f=ts.createSourceFile(name,source,ts.ScriptTarget.ES2020,true,ts.ScriptKind.JS);
  const fail=(n,m)=>{const p=f.getLineAndCharacterOfPosition(n?.getStart(f)??0);throw Error(name+':'+(p.line+1)+':'+(p.character+1)+': '+m);};
  if(f.parseDiagnostics.length)fail(f,'Invalid source');
  transformSync(source,{loader:'js',target:'es2020'});
  const opts={allowJs:true,noLib:true,noResolve:true};
  const host=ts.createCompilerHost(opts);
  host.getSourceFile=filename=>filename===name?f:undefined;
  const checker=ts.createProgram([name],opts,host).getTypeChecker();
  const symbol=n=>ts.isShorthandPropertyAssignment(n.parent)&&n.parent.name===n ? checker.getShorthandAssignmentValueSymbol(n.parent) : checker.getSymbolAtLocation(n);
  const nodes=[];walk(f,n=>nodes.push(n));
  for(const n of nodes){
    // The identifier pass below detects Lume and globalThis.Lume, but
    // bracket notation must also refuse alternate access to that global.
    // Dynamic indexing of a directly named global object is unproved.
    if(ts.isElementAccessExpression(n)&&(
      (str(n.argumentExpression,'Lume')||ts.isNoSubstitutionTemplateLiteral(n.argumentExpression)&&n.argumentExpression.text==='Lume')||
      ts.isIdentifier(n.expression)&&['window','globalThis','self'].includes(n.expression.text)))
      fail(n,'Unproved alternate global runtime access');
    if(ts.isIdentifier(n)&&['window','globalThis','self'].includes(n.text)&&!symbol(n)&&
      !(ts.isPropertyAccessExpression(n.parent)&&n.parent.expression===n))
      fail(n,'Global object escape is outside the proof');
    if(ts.isPropertyAccessExpression(n)&&['defaultView','globalThis','__proto__','constructor','prototype'].includes(n.name.text))
      fail(n,'Reflective or ambient access is outside the proof');
    if(ts.isPropertyAccessExpression(n)&&ts.isIdentifier(n.expression)&&['window','globalThis','self'].includes(n.expression.text)&&
      ['window','self','top','parent','opener','frames'].includes(n.name.text))
      fail(n,'Global object alias is outside the proof');
    if(ts.isWithStatement(n)||ts.isImportDeclaration(n)||ts.isExportDeclaration(n)||
      (ts.isIdentifier(n)&&['eval','Function','__lumeClosedOwner','__lumeClosedBind'].includes(n.text)))
      fail(n,'Unsupported dynamic code/import/generated identifier');
  }
  const states=nodes.filter(n=>lumeCall(n,'state'));
  const binds=nodes.filter(n=>lumeCall(n,'bindDom'));
  if(states.length!==1||binds.length!==1)fail(f,'Require one owned state and one bind site');
  const s=states[0],b=binds[0],d=s.parent;
  if(!constDecl(d)||s.arguments.length!==1||!ts.isObjectLiteralExpression(s.arguments[0]))fail(s,'Use const owner = Lume.state(object literal)');
  const scope=d.parent.parent.parent;
  if(!ts.isBlock(scope)||!ts.isForOfStatement(scope.parent)||scope.parent.statement!==scope||
    !ts.isExpressionStatement(b.parent)||b.parent.parent!==scope||b.getStart()<s.end)
    fail(b,'State and immediate binding must belong to one for-of block');
  if(b.arguments.length!==3)fail(b,'Use root, owner and literal options');
  const [root,store,options]=b.arguments;
  const keySymbol=symbol(d.name);
  if(!ts.isIdentifier(root)||!ts.isIdentifier(store)||symbol(store)!==keySymbol||
    !ts.isObjectLiteralExpression(options))fail(b,'Require direct owner binding');
  const props=new Map();
  for(const p of options.properties){
    if(!ts.isPropertyAssignment(p)||!ts.isIdentifier(p.name)||props.has(p.name.text))fail(p,'Unknown binding option');
    props.set(p.name.text,p.initializer);
  }
  const handlers=props.get('handlers');
  if(props.size!==2||props.get('immediate')?.kind!==ts.SyntaxKind.TrueKeyword||!handlers||!ts.isArrayLiteralExpression(handlers))
    fail(options,'Require immediate true and static handlers');
  const allowedHandlers=new Map([['data-bind',{kind:'text'}]]);
  const recognizedCalls=new Set([s,b]);
  for(const h of handlers.elements){
    if(lumeCall(h,'on')&&h.arguments.length===1&&str(h.arguments[0],'click'))allowedHandlers.set('data-onclick',{kind:'event',name:'click'});
    else if(lumeCall(h,'stringAttr')&&h.arguments.length===1&&str(h.arguments[0])&&safeString.has(h.arguments[0].text))
      allowedHandlers.set('data-'+h.arguments[0].text,{kind:'attr',name:h.arguments[0].text});
    else fail(h,'Only immutable click and inert string attributes');
    recognizedCalls.add(h);
  }
  const rootDecl=symbol(root)?.valueDeclaration;
  if(!rootDecl||!constDecl(rootDecl)||rootDecl.parent.parent.parent!==scope||
    rootDecl.getStart()>s.getStart())fail(root,'Expected a local immutable template clone');
  const clone=rootDecl.initializer;
  if(!methodCall(clone,'cloneNode')||clone.arguments.length!==1||clone.arguments[0].kind!==ts.SyntaxKind.TrueKeyword)
    fail(clone,'Expected cloneNode(true)');
  const first=clone.expression.expression,content=prop(first,'firstElementChild')&&first.expression;
  if(!content||!prop(content,'content')||!ts.isIdentifier(content.expression))fail(clone,'Expected template.content.firstElementChild clone');
  const td=symbol(content.expression)?.valueDeclaration;
  if(!td||!constDecl(td)||!methodCall(td.initializer,'querySelector')||
    td.initializer.arguments.length!==1||!str(td.initializer.arguments[0])||
    !((id(td.initializer.expression.expression,'document')&&!symbol(td.initializer.expression.expression))||
      (prop(td.initializer.expression.expression,'document')&&id(td.initializer.expression.expression.expression,'window')&&!symbol(td.initializer.expression.expression.expression))))
      fail(clone,'Require a static document template selector');
  const templateSelector=td.initializer.arguments[0].text;
  // The constant is only used in this clone site; no programmatic mutation
  // of the template through this reference before materialization.
  for(const n of nodes.filter(n=>ts.isIdentifier(n)&&symbol(n)===symbol(td.name))){
    if(n!==td.name&&n!==content.expression)fail(n,'Template reference escaped');
  }
  // Properties retain the authored object and method source. Only static
  // local field assignments are redirected to the generated owner notifier.
  const keys=new Map();
  for(const p of s.arguments[0].properties){
    if(!ts.isPropertyAssignment(p)&&!ts.isMethodDeclaration(p))fail(p,'Require static fields and own methods');
    if(!ts.isIdentifier(p.name)||reserved.has(p.name.text)||p.name.text.startsWith('$')||keys.has(p.name.text))fail(p,'Invalid/duplicate key');
    if(ts.isMethodDeclaration(p)&&(!p.body||p.asteriskToken))fail(p,'Unsupported method');
    keys.set(p.name.text,{method:ts.isMethodDeclaration(p),node:p});
  }
  const edits=[];
  // Store symbol can only occur as this declaration, the bind argument, or
  // a flat property in a closed callback, never as value/alias/reflection.
  const writes=[];
  for(const n of nodes.filter(n=>ts.isIdentifier(n)&&symbol(n)===keySymbol)){
    if(n===d.name||n===store)continue;
    const p=n.parent;
    if(!ts.isPropertyAccessExpression(p)||p.expression!==n||p.questionDotToken||!keys.has(p.name.text)||keys.get(p.name.text).method)
      fail(n,'Owner escaped or dynamic/method access');
    const assignment=p.parent;
    if(!ts.isBinaryExpression(assignment)||assignment.left!==p||
      assignment.operatorToken.kind!==ts.SyntaxKind.EqualsToken||!ts.isExpressionStatement(assignment.parent))
      fail(p,'Only explicit simple field writes in this study');
    // No store writes before binding/owner initialization. An assigned
    // method or a closed local callback called only from the method is
    // permitted; do not guess arbitrary function escape/lifetime.
    const enclosing=ancestor(p,x=>ts.isMethodDeclaration(x)&&keys.get(x.name?.text)?.node===x);
    if(!enclosing){
      const ownerCallback=ancestor(p,x=>ts.isArrowFunction(x)&&constDecl(x.parent)&&x.parent.parent.parent.parent===scope);
      if(!ownerCallback)fail(p,'Write outside the owned method or local callback');
      const callback=ownerCallback.parent,cbSymbol=symbol(callback.name);
      for(const ref of nodes.filter(x=>ts.isIdentifier(x)&&symbol(x)===cbSymbol)){
        if(ref===callback.name)continue;
        if(!ts.isCallExpression(ref.parent)||ref.parent.expression!==ref||
          !ancestor(ref,x=>ts.isMethodDeclaration(x)&&keys.get(x.name?.text)?.node===x))
          fail(ref,'Local write callback escaped');
      }
    }
    writes.push({assignment,key:p.name.text});
  }
  // Element keys must provably be primitive before use; an object key
  // can run arbitrary user code during ToPropertyKey (including another
  // owner's event/batch). Merely checking the identifier syntax is unsafe.
  // Follow only literals, local let/const literal assignments, or every
  // direct invocation of a private const-arrow parameter. Any other use
  // or write of the key binding refuses this narrow experiment.
  const literalKey=n=>(ts.isStringLiteral(n)||ts.isNumericLiteral(n))&&!reserved.has(n.text);
  function verifyKey(value,visiting=new Set()){
    if(literalKey(value))return true;
    if(!ts.isIdentifier(value))return false;
    const sym=symbol(value),decl=sym?.valueDeclaration;
    if(!decl||visiting.has(decl))return false;
    const seen=new Set(visiting).add(decl);
    const refs=nodes.filter(n=>ts.isIdentifier(n)&&symbol(n)===sym);
    const legalRead=ref=>{
      const parent=ref.parent;
      if(ts.isElementAccessExpression(parent)&&parent.argumentExpression===ref&&!parent.questionDotToken)return true;
      if(!ts.isCallExpression(parent)||!parent.arguments.includes(ref)||!ts.isIdentifier(parent.expression))return false;
      const fn=symbol(parent.expression)?.valueDeclaration;
      return !!fn&&constDecl(fn)&&ts.isArrowFunction(fn.initializer)&&
        fn.initializer.parameters.length===parent.arguments.length;
    };
    if(ts.isVariableDeclaration(decl)&&ts.isIdentifier(decl.name)&&decl.initializer&&
      ts.isVariableDeclarationList(decl.parent)&&!!(decl.parent.flags&(ts.NodeFlags.Let|ts.NodeFlags.Const))&&
      ts.isVariableStatement(decl.parent.parent)&&decl.parent.declarations.length===1&&literalKey(decl.initializer)){
      return refs.every(ref=>{
        if(ref===decl.name||legalRead(ref))return true;
        const a=ref.parent;
        return ts.isBinaryExpression(a)&&a.left===ref&&a.operatorToken.kind===ts.SyntaxKind.EqualsToken&&
          ts.isExpressionStatement(a.parent)&&literalKey(a.right);
      });
    }
    if(ts.isParameter(decl)&&ts.isIdentifier(decl.name)&&!decl.initializer&&!decl.dotDotDotToken&&
      ts.isArrowFunction(decl.parent)&&constDecl(decl.parent.parent)&&refs.every(ref=>ref===decl.name||legalRead(ref))){
      const fn=decl.parent.parent,idx=decl.parent.parameters.indexOf(decl);
      const callers=nodes.filter(n=>ts.isIdentifier(n)&&symbol(n)===symbol(fn.name)&&n!==fn.name);
      return callers.length>0&&callers.every(ref=>{
        const c=ref.parent;
        return ts.isCallExpression(c)&&c.expression===ref&&!c.questionDotToken&&
          c.arguments.length===decl.parent.parameters.length&&
          verifyKey(c.arguments[idx],seen);
      });
    }
    return false;
  }
  const batches=nodes.filter(n=>lumeCall(n,'batch'));
  for(const c of batches){
    const fn=c.arguments[0];
    if(c.arguments.length!==1||!ts.isArrowFunction(fn)||fn.modifiers?.length||fn.parameters.length||
      !ts.isBlock(fn.body)||!fn.body.statements.length||
      fn.body.statements.some(st=>!ts.isExpressionStatement(st)||!writes.some(w=>w.assignment===st.expression)))
      fail(c,'Only synchronous batches of owned writes');
    // Allow literals or ordinary static property reads. Calls/getters
    // outside trusted data could visit other owners: reject calls here.
    for(const st of fn.body.statements){
      const checked=new Set();
      const verifyData=(value)=>{
        if(ts.isStringLiteral(value)||ts.isNumericLiteral(value)||[ts.SyntaxKind.NullKeyword,ts.SyntaxKind.TrueKeyword,ts.SyntaxKind.FalseKeyword].includes(value.kind))return true;
        if(ts.isPropertyAccessExpression(value)&&!value.questionDotToken&&!reserved.has(value.name.text))return verifyData(value.expression);
        if(ts.isElementAccessExpression(value)&&!value.questionDotToken)return verifyKey(value.argumentExpression)&&verifyData(value.expression);
        if(!ts.isIdentifier(value))return false;
        const declaration=symbol(value)?.valueDeclaration;
        if(!declaration||!constDecl(declaration)||checked.has(declaration))return false;
        checked.add(declaration);
        // Follow every const alias of this data, even aliases that do not
        // supply a reactive write; accepting an unknown consumer could let
        // it mutate a nested JSON object. Only owned field initializers and
        // direct owned assignments may consume the property values.
        const visited=new Set();
        const checkRefs=(decl)=>{
          if(visited.has(decl))return true;
          visited.add(decl);
          for(const ref of nodes.filter(x=>ts.isIdentifier(x)&&symbol(x)===symbol(decl.name))){
            if(ref===decl.name)continue;
            let access=ref;
            while((ts.isPropertyAccessExpression(access.parent)||ts.isElementAccessExpression(access.parent))&&access.parent.expression===access)access=access.parent;
            const outer=access.parent;
            if(constDecl(outer)&&outer.initializer===access){if(!checkRefs(outer))return false;continue;}
            if(access===ref)return false;
            if(ts.isPropertyAssignment(outer)&&outer.initializer===access&&keys.get(outer.name?.text)?.node===outer)continue;
            if(writes.some(w=>w.assignment.right===access))continue;
            return false;
          }
          return true;
        };
        if(!checkRefs(declaration))return false;
        const init=declaration.initializer;
        if(methodCall(init,'parse')&&id(init.expression.expression,'JSON')&&!symbol(init.expression.expression)&&init.arguments.length===1)return true;
        return verifyData(init);
      };
      if(!verifyData(st.expression.right))fail(st,'Batch RHS must derive from private JSON data or literals');
    }
    recognizedCalls.add(c);
    edits.push([c.expression.getStart(f),c.expression.end,'__lumeClosedOwner.batch']);
  }
  // Standalone output necessarily removes the classic global existence
  // test. Keep all browser capability/visibility checks unchanged.
  let guardCount=0;
  for(const n of nodes.filter(x=>id(x,'Lume'))){
    if(symbol(n))fail(n,'Lume must be the verified external global');
    if(prop(n.parent,n.parent.name?.text)&&recognizedCalls.has(n.parent.parent))continue;
    const t=n.parent,e=t.parent,or=e.parent;
    if(ts.isTypeOfExpression(t)&&ts.isBinaryExpression(e)&&e.left===t&&
      e.operatorToken.kind===ts.SyntaxKind.EqualsEqualsEqualsToken&&str(e.right,'undefined')&&
      ts.isBinaryExpression(or)&&or.left===e&&or.operatorToken.kind===ts.SyntaxKind.BarBarToken){
      guardCount++;edits.push([e.getStart(f),or.right.getStart(f),'']);continue;
    }
    fail(n,'Unrecognized Lume reference');
  }
  if(guardCount!==1)fail(f,'Expected a single external runtime existence guard');
  for(const {assignment,key} of writes){
    edits.push([assignment.getStart(f),assignment.right.getStart(f),'__lumeClosedOwner.write('+q(key)+', ']);
    edits.push([assignment.end,assignment.end,')']);
  }
  edits.push([s.getStart(f),s.arguments[0].getStart(f),'']);
  edits.push([s.arguments[0].end,s.end,'']);
  edits.push([b.getStart(f),b.end,'const __lumeClosedOwner=__lumeClosedBind('+root.text+','+store.text+')']);
  return {keys,mutated:new Set(writes.map(w=>w.key)),allowedHandlers,templateSelector,edits,fail};
}
function markupPlan(html,p){
  const dom=new JSDOM(html);
  try{
    const document=dom.window.document,templates=document.querySelectorAll(p.templateSelector);
    if(templates.length!==1||templates[0].tagName!=='TEMPLATE'||templates[0].content.children.length!==1)throw Error('Require precisely one fixed template root');
    const root=templates[0].content.firstElementChild,ops=[],elements=[...root.querySelectorAll('*')];
    for(const el of [root,...elements]){
      if(!['DIV','SPAN','BUTTON','P','STRONG','EM','SMALL','B','I','OUTPUT'].includes(el.tagName)||
        el.namespaceURI!=='http://www.w3.org/1999/xhtml'||el.hasAttribute('is')||
        el.hasAttribute('data-bind-scope')||el.tagName==='BUTTON'&&el.getAttribute('type')!=='button')
        throw Error('Unsupported template topology');
      for(const a of el.attributes){
        if(/^on/i.test(a.name))throw Error('Executable attribute');
        if(a.name.startsWith('data-')&&!p.allowedHandlers.has(a.name))throw Error('Unsupported data attribute '+a.name);
      }
      for(const [attr,h] of p.allowedHandlers){
        if(!el.hasAttribute(attr))continue;
        const key=el.getAttribute(attr),field=p.keys.get(key);
        if(el===root||!field||field.method!==(h.kind==='event')||h.kind==='event'&&el.tagName!=='BUTTON')
          throw Error('Unsupported binding target/key '+key);
        if(h.kind==='text'&&el.children.length)throw Error('Text writes must not remove element children');
        ops.push({element:elements.indexOf(el),key,...h});
      }
    }
    if([...p.keys].some(([key])=>!ops.some(x=>x.key===key)))throw Error('Unbound owner key outside supported proof');
    if(ops.length>1000)throw Error('Too many bindings');
    return {signature:root.outerHTML,ops};
  }finally{dom.window.close();}
}
function emit(plan,p){
  const line=(op,v)=>{const e='els['+op.element+']';
    if(op.kind==='text')return '__text('+e+','+v+');';
    if(op.kind==='event')return e+'.addEventListener('+q(op.name)+','+v+');';
    return 'if('+v+'==null)'+e+'.removeAttribute('+q(op.name)+');else '+e+'.setAttribute('+q(op.name)+',String('+v+'));';
  };
  const cases=[...p.keys].filter(([k,v])=>!v.method&&p.mutated.has(k)).map(([key])=>'case '+q(key)+':'+plan.ops.filter(x=>x.key===key).map(x=>line(x,'value')).join('')+'break;').join('\n');
  const init=plan.ops.map(x=>line(x,'store['+q(x.key)+']')).join('\n');
  const guard=[...p.keys].filter(([,v])=>!v.method).map(([key])=>'store['+q(key)+']').join(',');
  return `// Generated static owner: fixed descendant operations; no Proxy/runtime import.
function __lumeClosedBind(root,store){
  if(root.outerHTML!==${q(plan.signature)})throw Error('Closed clone template mismatch');
  function isPrimitive(v){return v==null||typeof v==='string'||typeof v==='number'||typeof v==='boolean';}
  if(![${guard}].every(isPrimitive))throw Error('Closed clone requires primitive fields');
  const els=root.querySelectorAll('*');
  function __text(el,v){v=v??'';const t=el.firstChild;if(v!==''&&t instanceof Text&&!t.nextSibling)t.data=v;else el.textContent=v;}
  function apply(key,value){switch(key){${cases}}}
  ${init}
  const pending=new Map();let scheduled=false,depth=0,touched=false;
  function flush(){const entries=[...pending];pending.clear();for(const [key,value] of entries)if(Object.is(store[key],value))apply(key,value);}
  function write(key,value){
    if(!isPrimitive(value))throw Error('Closed clone requires primitive write');
    if(Object.is(store[key],value))return value;
    store[key]=value;pending.set(key,value);
    if(depth)touched=true;
    else if(!scheduled){scheduled=true;queueMicrotask(()=>{scheduled=false;flush();});}
    return value;
  }
  function batch(fn){if(depth)return fn();depth=1;touched=false;try{return fn();}finally{depth=0;if(touched)flush();}}
  return {write,batch};
}
`;
}
export function compileClosedClone(source,html,{sourceName='browser.js'}={}){
  const p=parse(source,sourceName),plan=markupPlan(html,p);
  let out=source;
  for(const [start,end,replacement] of p.edits.sort((a,b)=>b[0]-a[0]||b[1]-a[1]))out=out.slice(0,start)+replacement+out.slice(end);
  // Keep every original application operation outside explicitly lowered
  // sites. Outer IIFE prevents generated helpers leaking globally.
  out='(()=>{\n'+emit(plan,p)+out+'\n})();\n';
  transformSync(out,{loader:'js',target:'es2020'});
  return {code:out,plan:{...plan,mutable:[...p.mutated],immutable:[...p.keys.keys()].filter(k=>!p.mutated.has(k))}};
}
