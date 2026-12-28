(()=>{
// Generated static owner: fixed descendant operations; no Proxy/runtime import.
function __lumeClosedBind(root,store){
  if(root.outerHTML!=="<div class=\"lume-copy-controls\"><button type=\"button\" data-bind=\"buttonText\" data-lang=\"buttonLang\" data-dir=\"buttonDir\" data-onclick=\"copy\"></button><span role=\"status\" aria-atomic=\"true\" data-bind=\"status\" data-lang=\"statusLang\" data-dir=\"statusDir\"></span></div>")throw Error('Closed clone template mismatch');
  function isPrimitive(v){return v==null||typeof v==='string'||typeof v==='number'||typeof v==='boolean';}
  if(![store["status"],store["statusLang"],store["statusDir"],store["buttonText"],store["buttonLang"],store["buttonDir"]].every(isPrimitive))throw Error('Closed clone requires primitive fields');
  const els=root.querySelectorAll('*');
  function __text(el,v){v=v??'';const t=el.firstChild;if(v!==''&&t instanceof Text&&!t.nextSibling)t.data=v;else el.textContent=v;}
  function apply(key,value){switch(key){case "status":__text(els[1],value);break;
case "statusLang":if(value==null)els[1].removeAttribute("lang");else els[1].setAttribute("lang",String(value));break;
case "statusDir":if(value==null)els[1].removeAttribute("dir");else els[1].setAttribute("dir",String(value));break;}}
  __text(els[0],store["buttonText"]);
els[0].addEventListener("click",store["copy"]);
if(store["buttonLang"]==null)els[0].removeAttribute("lang");else els[0].setAttribute("lang",String(store["buttonLang"]));
if(store["buttonDir"]==null)els[0].removeAttribute("dir");else els[0].setAttribute("dir",String(store["buttonDir"]));
__text(els[1],store["status"]);
if(store["statusLang"]==null)els[1].removeAttribute("lang");else els[1].setAttribute("lang",String(store["statusLang"]));
if(store["statusDir"]==null)els[1].removeAttribute("dir");else els[1].setAttribute("dir",String(store["statusDir"]));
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
// Optional local enhancement. Clipboard permission/visibility are browser
// capabilities; Lume.js owns labels, status and event binding.
(()=>{
    if(!window.isSecureContext||typeof window.navigator.clipboard?.writeText!=='function')return;
    const labels=JSON.parse(window.document.currentScript.dataset.copyMessages);
    // Without the native check, ancestor opacity and skipped content aren't
    // reliably detected by geometry alone. Leave the original selectable code.
    const visible=node=>{
        try{
            return node.isConnected&&node.getClientRects().length>0&&
                !node.closest('[hidden],details:not([open])')&&window.getComputedStyle(node).visibility==='visible'&&
                typeof node.checkVisibility==='function'&&node.checkVisibility({opacityProperty:true,visibilityProperty:true,contentVisibilityAuto:true,checkOpacity:true,checkVisibilityCSS:true});
        }catch{return false;}
    };
    if(!visible(window.document.documentElement))return;
    const template=window.document.querySelector('template[data-lume-copy-template]');
    for(const code of window.document.querySelectorAll('article pre > code')){
        const pre=code.parentElement;
        if(pre.dataset.lumeCopyReady)continue;
        const controls=template.content.firstElementChild.cloneNode(true);
        const button=controls.querySelector('button'),status=controls.querySelector('[role="status"]');
        let serial=0;
        const setStatus=key=>{
            const label=labels[key];
            __lumeClosedOwner.batch(()=>{__lumeClosedOwner.write("status", label.text);__lumeClosedOwner.write("statusLang", label.lang);__lumeClosedOwner.write("statusDir", label.dir);});
        };
        const store={status:'',statusLang:labels.copyCode.lang,statusDir:labels.copyCode.dir,
            buttonText:labels.copyCode.text,buttonLang:labels.copyCode.lang,buttonDir:labels.copyCode.dir,
            async copy(event){
                if(!event.isTrusted)return;
                const attempt=++serial;
                if(!visible(button))return;
                __lumeClosedOwner.write("status", '');
                if(!visible(code)){setStatus('copyFailed');return;}
                let key='codeCopied';
                try{await window.navigator.clipboard.writeText(code.textContent);}
                catch{key='copyFailed';}
                if(attempt===serial&&status.isConnected&&visible(button)&&visible(code))setStatus(key);
            }
        };
        const __lumeClosedOwner=__lumeClosedBind(controls,store);
        pre.dataset.lumeCopyReady='true';pre.before(controls);
    }
})();

})();
