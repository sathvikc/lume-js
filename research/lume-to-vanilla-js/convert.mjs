import { readFileSync, writeFileSync } from 'node:fs';
import { compileIsland } from './compiler/compile.mjs';

const [source, html, output, ...extra] = process.argv.slice(2);
if (!source || !html || !output || extra.length || [source, html].includes(output)) {
  console.error('Usage: node convert.mjs app.js island.html generated.mjs (separate output file)');
  process.exitCode = 2;
} else {
  try {
    // Complete validation before writing. Unsupported input leaves output alone.
    const code = compileIsland(readFileSync(source, 'utf8'), readFileSync(html, 'utf8'), { sourceName: source, htmlName: html });
    writeFileSync(output, code, { flag: 'wx' });
  } catch (error) {
    console.error(error.message);
    process.exitCode = 1;
  }
}
