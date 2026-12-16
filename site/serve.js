#!/usr/bin/env node
/**
 * Serves site/dist/ locally for a preview, the way GitHub Pages would:
 * directories serve their index.html and unknown paths get 404.html.
 *
 *   node site/build.js --base / && node site/serve.js [port]
 */

import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const DIST = path.join(path.dirname(fileURLToPath(import.meta.url)), 'dist');
const PORT = Number(process.argv[2]) || 4173;
const TYPES = {
  '.html': 'text/html; charset=utf-8', '.css': 'text/css', '.js': 'text/javascript', '.mjs': 'text/javascript',
  '.json': 'application/json', '.svg': 'image/svg+xml', '.txt': 'text/plain; charset=utf-8', '.xml': 'application/xml',
};

function resolve(urlPath) {
  const file = path.join(DIST, decodeURIComponent(urlPath));
  if (!file.startsWith(DIST)) return null;
  if (fs.existsSync(file) && fs.statSync(file).isDirectory()) {
    return urlPath.endsWith('/') ? path.join(file, 'index.html') : { redirect: `${urlPath}/` };
  }
  return file;
}

http.createServer((req, res) => {
  const { pathname } = new URL(req.url, 'http://localhost');
  const target = resolve(pathname);
  if (target && target.redirect) {
    res.writeHead(301, { Location: target.redirect });
    res.end();
    return;
  }
  const found = target && fs.existsSync(target);
  const file = found ? target : path.join(DIST, '404.html');
  res.writeHead(found ? 200 : 404, { 'Content-Type': TYPES[path.extname(file)] || 'application/octet-stream' });
  fs.createReadStream(file).pipe(res);
}).listen(PORT, () => console.log(`Previewing site/dist at http://localhost:${PORT}/`));
