import { readFileSync, writeFileSync } from 'node:fs';
import { compileRepeatStudy } from './compiler/repeat-study.mjs';

const [source, html, output, ...extra] = process.argv.slice(2);
if (!source || !html || !output || extra.length || [source,html].includes(output)) {
  console.error('Usage: node convert-repeat-study.mjs app.js island.html generated.mjs');
  process.exitCode = 2;
} else {
  try {
    const code = compileRepeatStudy(readFileSync(source,'utf8'),readFileSync(html,'utf8'));
    writeFileSync(output, code, { flag:'wx' });
  } catch (error) {
    console.error(error.message);
    process.exitCode = 1;
  }
}
