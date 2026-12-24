import path from 'node:path'; import { createRequire } from 'node:module'; import { gzipSync } from 'node:zlib';
const here = import.meta.dirname; const es = createRequire(path.join(here, '../h/x.js'))('esbuild');
const alias = { 'lume-js': here + '/lume-src/index.js', 'lume-js/addons': here + '/lume-src/addons/index.js' };
const b = async (code, external) => { const r = await es.build({ stdin: { contents: code, resolveDir: here }, bundle: true, minify: true, format: 'esm', target: 'es2020', write: false, treeShaking: true, ...(external ? { external: ['lume-js', 'lume-js/addons'] } : { alias }) }); return [r.outputFiles[0].contents.length, gzipSync(r.outputFiles[0].contents, { level: 9 }).length]; };
console.log('merge.js alone', await b(`export * from './merge.js'`, true));
console.log('state+bindLive', await b(`export {state} from 'lume-js';export {bindLive} from 'lume-js/addons'`));
console.log('state+mergeLive', await b(`export {state} from 'lume-js';export {mergeLive} from './merge.js'`));
