// Generated isolated classic island — no Lume runtime.
(()=>{
// Generated static island — ordinary JavaScript, no Lume runtime import.
function mount(root) {
  if (!(root instanceof HTMLElement) || root.tagName !== "MAIN" || root.hasAttribute('contenteditable') || root.hasAttribute('is') || root.querySelector('[data-bind-scope],[contenteditable],[is]')) throw Error('Static island root mismatch');
  const matched = Array.from(root.querySelectorAll("[data-bind],[data-hidden],[data-disabled],[data-checked],[data-required],[data-aria-expanded],[data-aria-hidden]"));
  const signature = matched.map(el => [el.id, el.tagName, ...["data-bind","data-hidden","data-disabled","data-checked","data-required","data-aria-expanded","data-aria-hidden"].filter(attr => el.hasAttribute(attr)).map(attr => [attr, el.getAttribute(attr)])]);
  if (JSON.stringify(signature) !== "[[\"value\",\"OUTPUT\",[\"data-bind\",\"count\"]]]") throw Error('Static island binding mismatch');
  function target(id) {
    const nodes = root.querySelectorAll('#' + id);
    if (nodes.length !== 1 || !(nodes[0] instanceof HTMLElement)) throw Error('Static island target mismatch: #' + id);
    return nodes[0];
  }
  const el0 = target("value");
  if (el0.children.length || el0.hasAttribute('contenteditable')) throw Error('Static island text target mismatch');
  const el1 = target("up");
  if (el1.tagName !== 'BUTTON' || el1.getAttribute('type') !== 'button') throw Error('Static island event target mismatch');
  const el2 = target("reset");
  if (el2.tagName !== 'BUTTON' || el2.getAttribute('type') !== 'button') throw Error('Static island event target mismatch');
  
  const values = { "count": 0 };
  
  function writeText(el, value) {
    const text = value == null ? '' : value;
    const child = el.firstChild;
    if (text !== '' && child instanceof Text && !child.nextSibling) child.data = text;
    else el.textContent = text;
  }
  let active = true, queued = false;
  const pending = new Set();
  function flush() {
    if (!active) return;
    for (const key of pending) {
      switch (key) {
        case "count":
          writeText(el0, values["count"]);
          break;
      }
    }
    pending.clear();
  }
  function set(key, value) {
    if (!active || Object.is(values[key], value)) return;
    values[key] = value;
    pending.add(key);
    if (!queued) {
      queued = true;
      queueMicrotask(() => {
        try { flush(); }
        finally { queued = false; }
      });
    }
  }
  
  writeText(el0, values["count"]);
  
  const listener0 = () => {
    set("count", Number(values["count"]) + 1);
  };
  
  const listener1 = () => {
    set("count", 0);
  };
  
  el1.addEventListener('click', listener0);
  
  el2.addEventListener('click', listener1);
  
  return () => {
    if (!active) return;
    active = false;
    pending.clear();
    el1.removeEventListener('click', listener0);
    el2.removeEventListener('click', listener1);
  };
}

function start(){
  if(document.scripts.length!==1)throw Error('Declarative island requires one isolated classic script');
  const roots=document.querySelectorAll("main");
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
  if(JSON.stringify(actual)!=="[[\"up\",\"increment\"],[\"reset\",\"reset\"]]")
    throw Error('Declarative island event mapping mismatch');
  mount(root);
}
if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',start,{once:true});else start();
})();
