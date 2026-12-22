import { importMap } from '../templates/layout.js';

const STYLE_LINK = '<link rel="stylesheet" href="../examples.css">';
const DEMO_SCRIPT = '<script type="module" src="./main.js"></script>';

/** Single-file HTML for readers to copy or download. */
export function standaloneExample({ html, script, css, version, siteUrl }) {
  if (!html.includes(STYLE_LINK) || !html.includes(DEMO_SCRIPT)) {
    throw new Error('An example needs the shared stylesheet link and ./main.js module script');
  }

  // Use direct module URLs so the file also runs in browsers without import maps.
  const cdn = `https://cdn.jsdelivr.net/npm/lume-js@${version}/dist/`;
  const { imports } = JSON.parse(importMap(cdn));
  const module = script.replace(/(\bfrom\s+)(['"])(lume-js(?:\/[\w-]+)?)\2/g, (_, from, quote, entry) => {
    if (!Object.hasOwn(imports, entry)) throw new Error(`Unknown example import: ${entry}`);
    return `${from}${quote}${imports[entry].replace('vendor/lume-js/', '').replace(/\.mjs$/, '.min.mjs')}${quote}`;
  });
  if (/<\/script[\s/>]/i.test(module)) throw new Error('An inline example module cannot contain a closing script tag');

  return html
    .replace(STYLE_LINK, () => `<link rel="icon" href="data:,">\n  <style>\n${css.trimEnd()}\n  </style>`)
    .replace(DEMO_SCRIPT, () => `<script type="module">\n${module.trimEnd()}\n  </script>`)
    .replace(/href="\.\.\/\.\.\/docs\//g, `href="${siteUrl}docs/`);
}
