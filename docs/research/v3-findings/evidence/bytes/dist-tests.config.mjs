// Runs the unit tests against dist/lume.global.js instead of src/. Internals that the global doesn't export fail in both builds; compare the two lists.
import { readFileSync } from 'node:fs'; import { resolve } from 'node:path';
const root = process.cwd();
const names = s => [...s.matchAll(/^export (?:async )?(?:const|function|let) (\w+)/gm)].map(m => m[1]).concat([...s.matchAll(/^export \{([^}]*)\}/gm)].flatMap(m => m[1].split(',').map(x => x.trim().split(/ as /).pop()).filter(Boolean)));
export default { root, resolve: { alias: { src: resolve(root, 'src') } }, plugins: [{ name: 'use-dist', enforce: 'pre',
  resolveId(id) { if (id === 'virtual:lume') return '\0lume'; },
  load(id) {
    if (id === '\0lume') return readFileSync(resolve(root, 'dist/lume.global.js'), 'utf8') + '\nexport default Lume;';
    if (!id.startsWith(resolve(root, 'src')) || !id.endsWith('.js')) return;
    const code = readFileSync(id, 'utf8'); const star = [...code.matchAll(/^export \* from '([^']+)'/gm)].map(m => names(readFileSync(resolve(id, '..', m[1]), 'utf8'))).flat();
    const all = [...new Set([...names(code), ...star])];
    return `import L from 'virtual:lume';\n` + all.map(n => `export const ${n} = L.${n};`).join('\n');
  } }], test: { environment: 'jsdom', globals: true, restoreMocks: true, exclude: ['tests/scripts/**', 'tests/site/**', 'node_modules/**', 'e2e/**'] } };
