import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { prepare } from './declarative-docs-assets.mjs';
const docs=process.argv[2],installed=resolve(process.argv[3]||'missing');
const pkg=JSON.parse(readFileSync(resolve(installed,'package.json'),'utf8'));
assert.equal(pkg.name,'lume-js');assert.equal(pkg.version,'2.8.0');
const local=await prepare(docs),packed=await prepare(docs,installed);
assert.deepEqual(local.receipt,packed.receipt);assert.deepEqual(local.assets,packed.assets);
console.log(JSON.stringify({version:pkg.version,exactRenderedVariants:true,selectedOriginal:packed.receipt.selectedOriginal,
  originalAlternatives:packed.receipt.originalAlternatives},null,2));
