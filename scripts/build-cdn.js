/**
 * Builds the minified CDN files (dist/*.min.mjs).
 *
 * Split out of build.js so tests can build them into a temp directory and
 * load them together (tests/scripts/build-cdn.test.js).
 *
 * state.min.mjs, index.min.mjs and handlers.min.mjs are single
 * self-contained files. addons.min.mjs imports the core from
 * ./index.min.mjs instead of bundling its own copy, so a page that loads
 * both runs one reactive core.
 */

import { build } from 'vite';
import { resolve, dirname } from 'node:path';
import { readFile, writeFile } from 'node:fs/promises';
import { minify as terserMinify } from 'terser';

// Modules that hold module-level runtime state: the read-observer set, the
// batch depth and the running effect. Two copies of any of them on one page
// split reactivity (a computed() from one copy never sees reads of a store
// made by the other), so no two *.min.mjs files a page loads together may
// each bundle their own.
const STATEFUL_CORE = ['src/core/state.js', 'src/core/batch.js', 'src/core/effect.js'];

export const CDN_ENTRIES = [
  { name: 'state', entry: 'src/state.js' },
  { name: 'index', entry: 'src/index.js' },
  { name: 'handlers', entry: 'src/handlers/index.js' },
  { name: 'addons', entry: 'src/addons/index.js', coreFrom: 'index' },
];

/** Rewrites imports of stateful core modules to the min file that owns them. */
function coreFromPlugin(statefulCore, coreFile) {
  return {
    name: 'lume-core-from',
    enforce: 'pre',
    resolveId(source, importer) {
      if (!importer || !source.startsWith('.')) return null;
      if (!statefulCore.has(resolve(dirname(importer), source))) return null;
      return { id: coreFile, external: true };
    },
  };
}

/**
 * Fails the build when a min file shares the core but asks the owning file
 * for a name it doesn't export (that would only surface as a SyntaxError in
 * the browser), or still bundles a stateful module itself.
 */
function checkSharedCore(name, chunk, statefulCore, coreFile, coreExports) {
  const missing = (chunk.importedBindings[coreFile] || []).filter((n) => !coreExports.includes(n));
  if (missing.length) {
    throw new Error(`${name}.min.mjs imports ${missing.join(', ')} from ${coreFile}, which does not export it`);
  }
  const bundled = Object.keys(chunk.modules).filter((id) => statefulCore.has(id));
  if (bundled.length) {
    throw new Error(`${name}.min.mjs bundles its own copy of ${bundled.join(', ')}`);
  }
}

/**
 * @param {object} opts
 * @param {string} opts.root           repo root
 * @param {string} opts.outDir         where the *.min.mjs files go (not emptied)
 * @param {object} opts.terserOptions  shared terser settings (scripts/terser-options.js)
 * @param {string} [opts.logLevel]     vite log level
 */
export async function buildCdnBundles({ root, outDir, terserOptions, logLevel }) {
  const statefulCore = new Set(STATEFUL_CORE.map((p) => resolve(root, p)));
  const exportsByName = {};

  for (const { name, entry, coreFrom } of CDN_ENTRIES) {
    const coreFile = coreFrom && `./${coreFrom}.min.mjs`;
    const result = await build({
      root,
      configFile: false,
      logLevel,
      plugins: coreFile ? [coreFromPlugin(statefulCore, coreFile)] : [],
      build: {
        lib: {
          entry: resolve(root, entry),
          formats: ['es'],
          fileName: () => `${name}.min.mjs`,
        },
        outDir,
        emptyOutDir: false,
        minify: false,
        sourcemap: false,
        rollupOptions: {
          output: {
            inlineDynamicImports: true,
          },
        },
      },
    });

    const chunk = [result].flat()[0].output[0];
    exportsByName[name] = chunk.exports;
    if (coreFile) checkSharedCore(name, chunk, statefulCore, coreFile, exportsByName[coreFrom]);

    const outFile = resolve(outDir, `${name}.min.mjs`);
    const raw = await readFile(outFile, 'utf-8');
    const minified = await terserMinify(raw, {
      ...terserOptions,
      mangle: { toplevel: true },
      sourceMap: false,
    });
    await writeFile(outFile, minified.code, 'utf-8');
  }

  return exportsByName;
}
