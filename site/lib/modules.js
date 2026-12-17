/**
 * Lists every module a page's scripts import, so the layout can preload them
 * all at once.
 *
 * Without preloading, the browser finds each import only after the module
 * that imports it has arrived: main.js, then lume-js, then the shared chunks
 * lume-js imports, one round trip after another. A <link rel="modulepreload">
 * for each file in the graph starts every download together.
 */

import fs from 'node:fs';
import path from 'node:path';

const IMPORT_RE = /(?:^|[;\s])(?:import|export)\s*(?:[\w*{}\s,$]+\s*from\s*)?['"]([^'"]+)['"]/g;

/**
 * @param {string[]} entries - module URLs under base, e.g. '/lume-js/assets/client/main.js'
 * @param {object} p
 * @param {string} p.base - the site's base path, ending with '/'
 * @param {string} p.outDir - the built site's folder; URLs under base map to files here
 * @param {Record<string, string>} p.imports - the page's import map
 * @returns {string[]} every module URL the entries load, entries first
 */
export function moduleGraph(entries, { base, outDir, imports }) {
  const seen = new Set();
  const queue = [...entries];
  while (queue.length) {
    const url = queue.shift();
    const file = path.join(outDir, url.slice(base.length));
    // An import written in a comment can name a file that isn't there.
    if (seen.has(url) || !url.startsWith(base) || !fs.existsSync(file)) continue;
    seen.add(url);
    const source = fs.readFileSync(file, 'utf8');
    for (const [, specifier] of source.matchAll(IMPORT_RE)) {
      const target = imports[specifier] || (/^\.{1,2}\//.test(specifier) ? new URL(specifier, `http://x${url}`).pathname : null);
      if (target && !seen.has(target)) queue.push(target);
    }
  }
  return [...seen];
}
