import assert from 'node:assert/strict';
import { chromium } from '@playwright/test';
import { bundle } from './assets.mjs';
import { compileIsland } from './compiler/compile.mjs';

const prefix=`import { state, bindDom } from 'lume-js';
import { computed } from 'lume-js/addons';
export function mount(root) {`;
function fixture({state,derive,actions,dispose}) {
  const html='<section id="island"><p id="out" data-bind="result"></p>'+
    actions.map((_,i)=>`<button id="b${i}" type="button">${i}</button>`).join('')+'</section>';
  const source=prefix+'\nconst ui=state('+state+');\n'+derive+
    '\nconst off=bindDom(root,ui,{immediate:true});\n'+
    actions.map((action,i)=>`const b${i}=root.querySelector('#b${i}'); const f${i}=()=>{ ${action} }; b${i}.addEventListener('click',f${i});`).join('\n')+
    '\nreturn ()=>{'+actions.map((_,i)=>`b${i}.removeEventListener('click',f${i});`).join('')+'off();'+dispose+'};\n}';
  return {html,source};
}
const cases=[
  {name:'conditional dependencies',state:'{ choose:true,left:2,right:10,result:0 }',
    derive:'const c=computed(()=>ui.choose?ui.left:ui.right); c.subscribe(v=>{ui.result=v;});',
    actions:['ui.right++;','ui.choose=false;','ui.left++;','ui.right++;'],dispose:'c.dispose();',
    expected:['2','2','11','11','12'],diagnostic:/Conditional/},
  {name:'untracked direct computed.value',state:'{ n:2,first:0,result:0 }',
    derive:'const first=computed(()=>ui.n*2); first.subscribe(v=>{ui.first=v;}); const second=computed(()=>first.value+1); second.subscribe(v=>{ui.result=v;});',
    actions:['ui.n++;','ui.n++;'],dispose:'second.dispose();first.dispose();',
    expected:['5','5','5'],diagnostic:/not a reactive store dependency/},
  {name:'throwing computation and recovery',state:'{ n:2,result:0 }',
    derive:'const c=computed(()=>{ if(ui.n===0) throw Error("unavailable"); return 10/ui.n; }); c.subscribe(v=>{ui.result=v;});',
    actions:['ui.n=0;','ui.n=5;'],dispose:'c.dispose();',
    expected:['5','','2'],diagnostic:/only return/,log:true}
];
const browser=await chromium.launch({executablePath:process.env.CHROMIUM,args:['--no-sandbox']});
try {
  const evidence=[];
  for(const item of cases){
    const {html,source}=fixture(item);
    let refusal;
    try { compileIsland(source,html); throw Error('Unexpected acceptance'); }
    catch(e){refusal=e.message; assert.match(refusal,item.diagnostic);}
    const code=await bundle('derived',source,'source-bundle',true);
    const page=await browser.newPage();
    const logs=[],errors=[];
    page.on('console',msg=>{if(msg.type()==='error') logs.push(msg.text());});
    page.on('pageerror',e=>errors.push(e.message));
    await page.setContent(html);
    const values=await page.evaluate(async ({url,count})=>{
      const module=await import(url);
      const output=document.querySelector('#out');
      const results=[output.textContent];
      for(let i=0;i<count;i++){document.querySelector('#b'+i).click();await Promise.resolve();results.push(output.textContent);}
      module.dispose();
      return results;
    },{url:'data:text/javascript;base64,'+Buffer.from(code).toString('base64'),count:item.actions.length});
    assert.deepEqual(values,item.expected);
    assert.deepEqual(errors,[]);
    if(item.log) assert.ok(logs.some(x=>x.includes('Error in computation')&&x.includes('unavailable')));
    else assert.deepEqual(logs,[]);
    evidence.push({name:item.name,values,logs:logs.map(x=>x.includes('Error in computation')&&x.includes('unavailable')?'computed computation error: unavailable':x),refusal});
    await page.close();
  }
  console.log(JSON.stringify({browser:browser.version(),evidence},null,2));
}finally{await browser.close();}
