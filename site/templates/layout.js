/**
 * The document shell every page shares.
 */

import { html, raw } from '../lib/html.js';
import { siteHeader, siteFooter } from './components.js';

const SITE_URL = 'https://sathvikc.github.io/lume-js/';

// Runs before first paint: marks the page as having JavaScript (the mobile
// contents panel is only collapsed when the script that opens it can run) and
// applies the saved colour scheme, read from the storage entry that persist()
// writes in client/main.js.
export const THEME_BOOT = `(function(){document.documentElement.classList.add('js');try{var s=JSON.parse(localStorage.getItem('lume-site')||'{}');if(s.theme==='light'||s.theme==='dark')document.documentElement.dataset.theme=s.theme}catch(e){}})();`;

// Google Analytics, loaded once the page is idle so it never delays reading.
const ANALYTICS = `(function(){function load(){var s=document.createElement('script');s.src='https://www.googletagmanager.com/gtag/js?id=G-JMQZGCQ6L9';s.async=true;document.head.appendChild(s);window.dataLayer=window.dataLayer||[];window.gtag=function(){dataLayer.push(arguments)};gtag('js',new Date());gtag('config','G-JMQZGCQ6L9')}if('requestIdleCallback'in window)requestIdleCallback(load,{timeout:4000});else addEventListener('load',load,{once:true})})();`;

const CSP = [
  "default-src 'self'",
  "script-src 'self' 'unsafe-inline' https://www.googletagmanager.com",
  "style-src 'self'",
  "img-src 'self' data: https://www.googletagmanager.com",
  "connect-src 'self' https://www.google-analytics.com https://*.google-analytics.com https://www.googletagmanager.com",
  "object-src 'none'",
  "base-uri 'self'",
  "form-action 'self'",
].join('; ');

export function importMap(base) {
  const vendor = `${base}vendor/lume-js/`;
  return JSON.stringify({
    imports: {
      'lume-js': `${vendor}index.mjs`,
      'lume-js/state': `${vendor}state.mjs`,
      'lume-js/addons': `${vendor}addons.mjs`,
      'lume-js/handlers': `${vendor}handlers.mjs`,
    },
  });
}

/**
 * @param {object} p
 * @param {string} p.base
 * @param {string} p.title - full <title>
 * @param {string} p.description
 * @param {string} p.path - page path under base, for the canonical URL ('' for home)
 * @param {string|null} p.section - current header section
 * @param {string} p.searchIndex
 * @param {object} p.latest - latest version record
 * @param {Array<{label: string, url: string, selected: boolean}>} p.versionOptions - for the header's version select
 * @param {object} p.buildInfo
 * @param {*} p.body - main content HTML
 * @param {string} [p.bodyClass]
 * @param {string[]} [p.modules] - extra page modules (URLs)
 * @param {string[]} [p.preload] - every module the page's scripts load, preloaded together
 * @param {boolean} [p.noindex]
 */
export function layout(p) {
  return html`<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta http-equiv="Content-Security-Policy" content="${CSP}">
<title>${p.title}</title>
<meta name="description" content="${p.description}">
${p.noindex ? raw('<meta name="robots" content="noindex">') : html`<link rel="canonical" href="${SITE_URL}${p.path}">`}
<meta name="color-scheme" content="light dark">
<meta property="og:type" content="website">
<meta property="og:title" content="${p.title}">
<meta property="og:description" content="${p.description}">
<meta property="og:url" content="${SITE_URL}${p.path}">
<link rel="icon" href="${p.base}favicon.svg" type="image/svg+xml">
<link rel="stylesheet" href="${p.base}assets/site.css">
<script>${raw(THEME_BOOT)}</script>
<script type="importmap">${raw(importMap(p.base))}</script>
${(p.preload || []).map(href => html`<link rel="modulepreload" href="${href}">`)}
<script type="module" src="${p.base}assets/client/main.js"></script>
${(p.modules || []).map(src => html`<script type="module" src="${src}"></script>`)}
<script>${raw(ANALYTICS)}</script>
</head>
<body class="${p.bodyClass || ''}">
<a class="skip-link" href="#main">Skip to content</a>
${siteHeader({ base: p.base, section: p.section, searchIndex: p.searchIndex, versionOptions: p.versionOptions })}
${p.body}
${siteFooter({ base: p.base, latest: p.latest, buildInfo: p.buildInfo })}
</body>
</html>
`;
}
