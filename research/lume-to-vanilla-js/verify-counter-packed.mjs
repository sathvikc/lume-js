import assert from 'node:assert/strict';
import { resolve } from 'node:path';
import { readFileSync } from 'node:fs';
import { prepare } from './adoption-counter-assets.mjs';
const docs=process.argv[2],installed=resolve(process.argv[3]||'missing');
const pkg=JSON.parse(readFileSync(resolve(installed,'package.json'),'utf8'));
assert.equal(pkg.name,'lume-js');assert.equal(pkg.version,'2.8.0');
const local=await prepare(docs),packed=await prepare(docs,installed);
assert.deepEqual(local.receipt,packed.receipt);
assert.deepEqual(local.assets,packed.assets);
console.log(JSON.stringify({version:pkg.version,exactRenderedVariants:true,selected:packed.receipt.selected,
  alternatives:packed.receipt.alternativeSizes},null,2));
