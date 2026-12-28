import fs from 'node:fs';
import path from 'node:path';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import esbuild from 'esbuild';
const sha=s=>createHash('sha256').update(s).digest('hex');
const pin='7a62aca4d4a939e3cece0f5e6aa5252400ec34a82e950de10c95ee5a89afcf02';
export function generateFixedState(source){
 assert.equal(sha(source),pin,'Only reviewed exact Lume 2.2.1 source supported');
 const start=source.indexOf("  const BLOCKED_KEYS = new Set(");
 const end=source.indexOf('\n  /**\n   * Subscribe to changes',start);
 assert(start>0&&end>start);
 // Replace only state representation. Keep original scheduling, registerEffect,
 // state branding, subscriptions, before-flush, return and binder/effect source.
 const lowered=`  // Research-only fixed-schema representation; no Proxy. The original
  // object is a fresh private literal. Descriptors/reflection, unknown keys,
  // mutable schema, reserved names and external owner aliases are outside
  // this contract. A shallow value keeps its original reference identity.
  const proxy = obj;
  for (const key of Object.keys(obj)) {
    let value = obj[key];
    Object.defineProperty(obj, key, {
      enumerable: true,
      configurable: false,
      get() {
        if (readers.size > 0) {
          for (const reader of readers) reader(proxy, key, registerEffect);
        }
        return value;
      },
      set(next) {
        if (Object.is(value, next)) return;
        value = next;
        pendingNotifications.set(key, next);
        scheduleFlush();
      }
    });
  }
`;
 let out=source.slice(0,start)+lowered+source.slice(end);
 const initial='  // Object.create(null) - no prototype chain lookups';
 assert.equal(out.split(initial).length,2);
 out=out.replace(initial,()=>`  // Guard the exact fixed-key representation before any object mutation.
  if (Object.getPrototypeOf(obj) !== Object.prototype || !Object.isExtensible(obj)) {
    throw new Error('Fixed schema requires a fresh extensible plain object');
  }
  const fixedKeys = Reflect.ownKeys(obj);
  for (const key of fixedKeys) {
    const descriptor = Object.getOwnPropertyDescriptor(obj, key);
    if (typeof key !== 'string' || key.startsWith('$') || key in Object.prototype ||
        key === 'prototype' || !descriptor.enumerable || !descriptor.writable ||
        !descriptor.configurable || !Object.prototype.hasOwnProperty.call(descriptor, 'value')) {
      throw new Error('Fixed schema requires ordinary non-reserved own data properties');
    }
  }

`+initial);
 const subscribe="  obj.$subscribe = (key, fn) => {";
 assert.equal(out.split(subscribe).length,2);
 out=out.replace(subscribe,()=>subscribe+`\n    if (!fixedKeys.includes(key)) throw new Error('Unknown fixed reactive key');`);
 const ret='  return proxy;';assert.equal(out.split(ret).length,2);
 out=out.replace(ret,'  Object.preventExtensions(obj);\n'+ret);
 assert(!/\bnew Proxy\b/.test(out));
 return out;
}
export async function buildRuntime(pkg){
 const file=path.resolve(pkg,'src/core/state.js'),source=fs.readFileSync(file,'utf8');
 const fixed=generateFixedState(source);
 const options={entryPoints:[path.resolve(pkg,'src/index.js')],bundle:true,minify:true,write:false,format:'esm',target:'es2020',legalComments:'none',banner:{js:'/*! Lume.js 2.2.1 | MIT */'}};
 const direct=(await esbuild.build(options)).outputFiles[0].text;
 const generated=(await esbuild.build({...options,plugins:[{name:'research-fixed-schema',setup(b){b.onLoad({filter:/state\.js$/},a=>path.resolve(a.path)===file?{contents:fixed,resolveDir:path.dirname(file),loader:'js'}:undefined)}}]})).outputFiles[0].text;
 const registry=fs.readFileSync(path.resolve(pkg,'dist/index.min.mjs'),'utf8');
 assert(!/\bnew Proxy\b/.test(generated));
 assert(/\bnew Proxy\b/.test(direct));
 return {direct,registry,generated,fixed,sha:{direct:sha(direct),registry:sha(registry),generated:sha(generated),fixed:sha(fixed)}};
}
