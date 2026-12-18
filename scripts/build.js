#!/usr/bin/env node

/**
 * Lume.js Build Script
 *
 * Produces production-ready minified bundles:
 *
 *   dist/
 *     index.mjs          — ESM core  (state, batch, bindDom, effect)
 *     state.mjs          — ESM universal kernel (state, batch — DOM-free)
 *     addons.mjs         — ESM addons (computed, watch, repeat, persist, …)
 *     handlers.mjs       — ESM handlers (show, classToggle, on, boolAttr, …)
 *     shared-*.mjs       — shared code extracted by Rollup (automatic)
 *     lume.global.js     — IIFE all-in-one for <script> / CDN
 *     *.min.mjs          — minified CDN builds per entry; addons.min.mjs
 *                          loads the core from index.min.mjs, the rest
 *                          are self-contained
 *     *.map              — sourcemaps
 *
 * Usage:
 *   node scripts/build.js
 *   npm run build
 */

import { build } from 'vite';
import { resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { readdir, stat } from 'node:fs/promises';
import { gzip } from 'node:zlib';
import { promisify } from 'node:util';
import { readFile } from 'node:fs/promises';
import { buildCdnBundles } from './build-cdn.js';

const gzipAsync = promisify(gzip);
const __dirname = dirname(fileURLToPath(import.meta.url));
const root = resolve(__dirname, '..');

// ecma 2020 matches the browser floor (Chrome 80 / Firefox 74 / Safari 13.1),
// so terser may emit ES2020 syntax such as shorthand properties.
const terserOptions = {
  ecma: 2020,
  compress: {
    passes: 2,
    hoist_funs: true,
    unsafe: true,
    unsafe_comps: true,
    unsafe_methods: true,
  },
  mangle: {
    toplevel: true,
  },
  format: {
    comments: false,
  },
};

// The ESM bundles are modules: strict mode and a private top-level scope,
// which lets terser inline and drop more. Not for the IIFE, whose top-level
// `var Lume` is the global it exists to create.
const esmTerserOptions = { ...terserOptions, module: true };

// ── Step 1: ESM library bundles ─────────────────────────────────────────────
console.log('\n📦 Building ESM bundles…\n');

await build({
  root,
  configFile: false,
  build: {
    lib: {
      entry: {
        index: resolve(root, 'src/index.js'),
        state: resolve(root, 'src/state.js'),
        addons: resolve(root, 'src/addons/index.js'),
        handlers: resolve(root, 'src/handlers/index.js'),
      },
      formats: ['es'],
      fileName: (_format, entryName) => `${entryName}.mjs`,
    },
    outDir: 'dist',
    emptyOutDir: true,
    minify: 'terser',
    terserOptions: esmTerserOptions,
    sourcemap: true,
    rollupOptions: {
      output: {
        chunkFileNames: 'shared-[hash].mjs',
      },
    },
  },
});

// ── Step 2: IIFE all-in-one bundle ──────────────────────────────────────────
console.log('\n📦 Building IIFE (global) bundle…\n');

await build({
  root,
  configFile: false,
  build: {
    lib: {
      entry: resolve(root, 'src/all.js'),
      name: 'Lume',
      formats: ['iife'],
      fileName: () => 'lume.global.js',
    },
    rollupOptions: {
      // no Symbol.toStringTag stamp on the global object
      output: { generatedCode: { symbols: false } },
    },
    outDir: 'dist',
    emptyOutDir: false,
    minify: 'terser',
    terserOptions: {
      ...terserOptions,
      mangle: {
        toplevel: false,   // preserve the global `Lume` variable name
      },
    },
    sourcemap: true,
  },
});

// ── Step 3: Minified ESM bundles for CDN ────────────────────────────────────
console.log('\n📦 Building minified ESM bundles for CDN…\n');

await buildCdnBundles({ root, outDir: resolve(root, 'dist'), terserOptions: esmTerserOptions });

// ── Step 4: Report sizes ────────────────────────────────────────────────────
console.log('\n📊 Bundle sizes:\n');

const distDir = resolve(root, 'dist');
const files = (await readdir(distDir)).filter(
  (f) => f.endsWith('.mjs') || (f.endsWith('.js') && !f.endsWith('.map'))
);

let totalRaw = 0;
let totalGz = 0;

for (const file of files.sort()) {
  const content = await readFile(resolve(distDir, file));
  const gzipped = await gzipAsync(content);
  const rawKB = (content.length / 1024).toFixed(2);
  const gzKB = (gzipped.length / 1024).toFixed(2);
  totalRaw += content.length;
  totalGz += gzipped.length;
  console.log(`  ${file.padEnd(24)} ${rawKB.padStart(7)} KB  →  ${gzKB.padStart(7)} KB gz`);
}

console.log('  ─'.padEnd(52, '─'));
console.log(
  `  ${'Total'.padEnd(24)} ${(totalRaw / 1024).toFixed(2).padStart(7)} KB  →  ${(totalGz / 1024).toFixed(2).padStart(7)} KB gz`
);
console.log('\n✅ Build complete.\n');
