// Research-only proof gate: no caller-supplied proof authority, no automatic fallback.
import fs from 'node:fs';
import path from 'node:path';
import {createHash} from 'node:crypto';
import {pathToFileURL} from 'node:url';

export const hash=bytes=>createHash('sha256').update(bytes).digest('hex');
const nameOk=n=>typeof n==='string'&&/^[a-zA-Z0-9._/-]+$/.test(n)&&!n.startsWith('/')&&n.split('/').every(x=>x!==''&&x!=='.'&&x!=='..');
export function collectHost(dir){
 const root=path.resolve(dir);if(!fs.lstatSync(root).isDirectory()||fs.lstatSync(root).isSymbolicLink())throw Error('Host root must be a real directory');
 const out=new Map();
 function walk(folder,prefix=''){
  for(const e of fs.readdirSync(folder,{withFileTypes:true})){
   const n=prefix+e.name,p=path.join(folder,e.name);
   if(!nameOk(n)||e.isSymbolicLink())throw Error('Unsafe host path');
   if(e.isDirectory())walk(p,n+'/');else if(e.isFile())out.set(n,fs.readFileSync(p));else throw Error('Unsupported host file');
  }
 }
 walk(root);return out;
}
const inventory=files=>[...files].map(([name,bytes])=>{if(!nameOk(name))throw Error('Unsafe path');return [name,hash(bytes)]}).sort((a,b)=>a[0]<b[0]?-1:a[0]>b[0]?1:0);
export const graphDigest=files=>hash(JSON.stringify(inventory(files)));
const fixed=JSON.parse(fs.readFileSync(new URL('./entry-proof-registry.json',import.meta.url),'utf8'));
export async function admitEntry({entry,requestedMode,host,scope='entry'}){
 const reject=(code,message)=>({entry,requestedMode,outputMode:null,scope,code,message,artifact:null});
 if(scope!=='entry')return reject('WHOLE_HOST_UNPROVEN','This proof emits an entry patch only, not a whole-site output.');
 if(!Object.prototype.hasOwnProperty.call(fixed,entry))return reject('ENTRY_NOT_PROVED','No independently established entry recipe is registered.');
 const proof=fixed[entry];
 if(requestedMode!==proof.mode)return reject('MODE_MISMATCH','Requested mode does not match the exact proven output; no fallback.');
 let digest;try{host=new Map([...host].map(([n,b])=>[n,Buffer.from(b)]));digest=graphDigest(host)}catch{return reject('HOST_GRAPH_INVALID','Host must be a complete safe file inventory.');}
 if(digest!==proof.graphSha256||host.size!==proof.hostFiles)return reject('HOST_GRAPH_MISMATCH','Input file inventory changed; the exact prior host evidence no longer applies.');
 let patch;try{patch=await (await import('./entry-recipes.mjs')).reproduce(entry,host)}catch(e){return reject('REPRODUCTION_FAILED','The pinned generator did not reproduce a candidate: '+String(e?.message??e));}
 const out=inventory(patch);
 if(JSON.stringify(out)!==JSON.stringify(proof.output))return reject('OUTPUT_PROOF_MISMATCH','Generated patch fingerprints do not match the trusted record.');
 const artifact={format:'lume-research-entry-patch-v1',entry,requestedMode,outputMode:proof.mode,scope:'entry-route-only',expectedHostSha256:digest,hostFiles:host.size,retainsLumeImplementation:proof.retainsLumeImplementation,wholeHostRuntimeEliminated:false,provenance:proof.provenance,files:out.map(([name,sha256])=>({path:name,sha256,text:patch.get(name)}))};
 return {entry,requestedMode,outputMode:proof.mode,scope,code:'ENTRY_PATCH_READY',message:'Exact proof-bound entry patch; not an install or deployment.',artifact};
}
// One inspectable patch manifest. Never overwrite a destination, never write on refusal.
function writeArtifact(result,outputFile){
 if(!result?.artifact||result.code!=='ENTRY_PATCH_READY')return false;
 if(path.extname(outputFile)!=='.json')throw Error('Choose a new .json patch manifest path');
 const absolute=path.resolve(outputFile),parent=path.dirname(absolute);
 const staging=fs.mkdtempSync(path.join(parent,'.entry-proof-')),temp=path.join(staging,'patch.json');
 try{fs.writeFileSync(temp,JSON.stringify(result.artifact,null,2)+'\n',{flag:'wx'});fs.linkSync(temp,absolute);return true;}
 finally{if(fs.existsSync(temp))fs.unlinkSync(temp);fs.rmdirSync(staging)}
}
export async function emitEntry({entry,requestedMode,hostDir,outputFile,scope='entry'}){
 // Refuse an unproved entry or mode before reading any host files.
 if(scope!=='entry'||!Object.prototype.hasOwnProperty.call(fixed,entry)||requestedMode!==fixed[entry].mode)return admitEntry({entry,requestedMode,scope});
 let host;try{host=collectHost(hostDir)}catch{return {entry,requestedMode,scope,outputMode:null,code:'HOST_GRAPH_INVALID',message:'Host must be a complete safe file inventory.',artifact:null};}
 const result=await admitEntry({entry,requestedMode,host,scope});if(result.artifact&&outputFile)writeArtifact(result,outputFile);return result;
}
if(process.argv[1]&&pathToFileURL(path.resolve(process.argv[1])).href===import.meta.url){
 const [entry,requestedMode,hostDir,outputFile,scope='entry']=process.argv.slice(2);
 try{const result=await emitEntry({entry,requestedMode,hostDir,outputFile,scope});console.log(JSON.stringify({...result,artifact:result.artifact?{fileCount:result.artifact.files.length,retainsLumeImplementation:result.artifact.retainsLumeImplementation,wholeHostRuntimeEliminated:false}:null},null,2));if(!result.artifact)process.exitCode=2;}
 catch(e){console.error(String(e?.message??e));process.exitCode=1;}
}
