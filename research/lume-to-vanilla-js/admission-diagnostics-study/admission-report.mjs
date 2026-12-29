// Research-only report. No writes, execution, deployment or automatic fallback.
import {createHash} from 'node:crypto';
import ts from 'typescript';
import {compileClosedClone} from '../research-base/research/lume-to-vanilla-js/closed-clone-study/closed-clone-study.mjs';
import {compileDeclarativeScript} from '../research-base/research/lume-to-vanilla-js/compiler/declarative-study.mjs';
import {provePermutation,generateOperator,repeatSource} from './operator.mjs';
const sha=s=>createHash('sha256').update(s).digest('hex');
const profiles={
 'native-clone':{assumptions:['privateOwner','verifiedExecutableGraph'],mode:'native-script-candidate',check:(source,html,name)=>compileClosedClone(source,html,{sourceName:name}).code},
 'native-declarative':{assumptions:['privateOwner','verifiedExecutableGraph'],mode:'native-script-candidate',check:(source,html,name)=>compileDeclarativeScript(source,html,{sourceName:name})},
 'retained-permutation':{assumptions:['closedKeys','ownedRows','documentLifetime','verifiedExecutableGraph'],mode:'retained-runtime-specialization',check:(source,html,name)=>generateOperator(repeatSource,provePermutation(source,html,name))}
};
export function reportEntry({profile,source,html,sourceName='entry.js',assertions={},proof}){
 const base={profile,sourceName,scope:'one entry; not a site-wide decision',contractEvidence:'caller assertions, not automatically verified',artifactWritten:false,siteRuntimeEliminated:false};
 const result=(code,message,extra={})=>({...base,code,message,...extra});
 if(!Object.prototype.hasOwnProperty.call(profiles,profile))return result('PROFILE_REQUIRED','Choose an explicit supported research profile. Normal Lume remains available.');
 if(typeof source!=='string'||typeof html!=='string')return result('INPUT_REQUIRED','Supply both the entry script and its actual markup.');
 const p=profiles[profile],missing=p.assumptions.filter(k=>!assertions||typeof assertions!=='object'||!Object.prototype.hasOwnProperty.call(assertions,k)||assertions[k]!==true);
 if(missing.length)return result('CALLER_CONTRACT_MISSING','Cannot establish external ownership or executable dependencies from this entry alone.',{missing});
 const f=ts.createSourceFile(sourceName,source,ts.ScriptTarget.ES2020,true,ts.ScriptKind.JS);
 if(f.parseDiagnostics.length){
  const e=f.parseDiagnostics[0],pos=f.getLineAndCharacterOfPosition(e.start??0);
  return result('SYNTAX_INVALID',ts.flattenDiagnosticMessageText(e.messageText,' '),{location:{file:sourceName,line:pos.line+1,column:pos.character+1}});
 }
 let code;
 try{code=p.check(source,html,sourceName)}catch(e){
  // Existing validators do not reliably distinguish intentional refusal and tool faults.
  // Keep the original detail; do not say the pattern is unsupported or silently fall back.
  return result('VALIDATION_NOT_ESTABLISHED','The research check did not succeed. No candidate can be selected.',{detail:String(e?.message??e)});
 }
 const identity={sourceSha256:sha(source),htmlSha256:sha(html),generatedSha256:sha(code)};
 const mode=p.mode;
 if(!proof)return result('STATIC_CANDIDATE_UNVERIFIED','The narrow check generated a candidate. Independent behavior and host graph evidence are still required.',{mode,identity});
 const mismatch=['sourceSha256','htmlSha256','generatedSha256'].filter(k=>proof[k]!==identity[k]);
 if(proof.profile!==profile)mismatch.unshift('profile');
 if(mismatch.length||typeof proof.reference!=='string'||!proof.reference.trim())return result('PROOF_MISMATCH','Existing evidence does not cover the exact input or candidate. Revalidate before using generated output.',{mode,identity,mismatch});
 return result('PROOF_IDENTITY_MATCHED',mode==='retained-runtime-specialization'?'The supplied fingerprints match; this entry still requires Lume.':'The supplied fingerprints match. Verify evidence provenance and host dependencies separately.',{mode,identity,evidenceReference:proof.reference,proofTrust:'caller supplied; provenance not verified'});
}
