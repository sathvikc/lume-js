import { readFileSync, writeFileSync } from 'node:fs';
import { compileDeclarativeScript } from './compiler/declarative-study.mjs';
const [source,html,out,...extra]=process.argv.slice(2);
if(!source||!html||!out||extra.length||[source,html].includes(out)){
  console.error('Usage: node convert-declarative-study.mjs authored.js original-island.html output.js');
  process.exitCode=2;
}else{
  try{
    const code=compileDeclarativeScript(readFileSync(source,'utf8'),readFileSync(html,'utf8'),{sourceName:source,htmlName:html});
    writeFileSync(out,code,{flag:'wx'});
  }catch(e){console.error(e.message);process.exitCode=1;}
}
