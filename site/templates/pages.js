/**
 * Page bodies. Each returns the content that goes inside the layout.
 */

import { html, raw } from '../lib/html.js';
import { sidebar, tableOfContents, pager, versionBanner, REPO } from './components.js';
import { codeBlock } from '../lib/markdown.js';

export function docsPage({ article, headings, nav, page, pageUrl, version, latest, latestUrl, versionOptions, prev, next, sourceLink, base }) {
  return html`
<div class="docs">
  <button type="button" class="nav-toggle" aria-controls="docs-sidebar" aria-expanded="false" data-aria-expanded="navOpen" data-onclick="toggleNav">Contents</button>
  ${sidebar({ sections: nav.sections, currentFile: page.file, pageUrl, versionOptions, base })}
  <main id="main" class="docs-main">
    ${versionBanner({ version, latest, latestUrl })}
    <p class="breadcrumb">${page.section}</p>
    <article class="prose">
      ${raw(article)}
    </article>
    <p class="source-link"><a href="${sourceLink.href}">${sourceLink.label}</a></p>
    ${pager({ prev, next })}
  </main>
  ${tableOfContents(headings)}
</div>`;
}

/**
 * Home page. The demo markup and script are read from site/client/demo/ and
 * shown verbatim next to the running result, so the code on the page is the
 * code that runs.
 */
export function homePage({ base, latest, metrics, demo, gettingStarted }) {
  const sizeRows = [
    ['lume-js/state', 'state(), batch(). No DOM code, so it also runs outside the browser, in Node for example.', metrics.sizes.state],
    ['lume-js', 'Everything in lume-js/state, plus bindDom() and effect().', metrics.sizes.index],
    ['lume-js/handlers', 'Extra data-* attributes: show, classToggle, stringAttr, boolAttr, ariaAttr, className, on, htmlAttrs.', metrics.sizes.handlers],
    ['lume-js/addons', 'computed, watch, repeat, persist, hydrateState, createCleanupGroup, withPlugins, createDebugPlugin, isReactive.', metrics.sizes.addons],
    ['dist/lume.global.js', 'All of the above in one classic script that sets window.Lume.', metrics.sizes.global],
  ];
  const floor = metrics.browserFloor;
  return html`
<main id="main" class="home">
  <section class="intro">
    <h1>Lume.js</h1>
    <p class="lede">Lume.js keeps a JavaScript object and your HTML in sync. You point elements at the object's keys with <code>data-*</code> attributes; when a key changes, the elements that use it update. There is no template language and no compile step, and the HTML stays valid.</p>
    <div class="install">
      <div>
        <h2 class="install-heading">Install from npm</h2>
        ${raw(codeBlock('npm install lume-js', 'bash'))}
      </div>
      <div>
        <h2 class="install-heading">Or load it from a CDN</h2>
        ${raw(codeBlock(`import { state, bindDom } from 'https://cdn.jsdelivr.net/npm/lume-js@${latest.version}/dist/index.min.mjs';`, 'js'))}
      </div>
    </div>
    <p class="intro-links"><a class="button" href="${gettingStarted.url}">${gettingStarted.title}</a> <a href="${base}docs/">Read the documentation</a></p>
  </section>

  <section class="demo" aria-labelledby="demo-heading">
    <h2 id="demo-heading">A small example</h2>
    <p>The form below is running Lume.js. Change a field and each person's share updates. The code next to it is the markup and script that run it.</p>
    <div class="demo-grid">
      <div class="demo-live">
        ${raw(demo.markup)}
      </div>
      <div class="demo-code">
        ${raw(codeBlock(demo.markup.trim(), 'html'))}
        ${raw(codeBlock(demo.script.trim(), 'js'))}
      </div>
    </div>
    <p class="demo-notes"><code>bindDom()</code> keeps the inputs and the store in step in both directions. <code>effect()</code> recalculates <code>share</code> whenever a value it read changes. <code>show</code> is an optional handler from <code>lume-js/handlers</code>.</p>
  </section>

  <section aria-labelledby="sizes-heading">
    <h2 id="sizes-heading">Import only what you use</h2>
    <p>Sizes are for Lume.js ${metrics.version}, minified and gzipped. Each figure is that file on its own, including the core it needs, so the figures don't add up: with a bundler the core is included once.</p>
    <div class="table-scroll">
      <table class="sizes">
        <thead><tr><th scope="col">Import</th><th scope="col">Contains</th><th scope="col" class="num">Size</th></tr></thead>
        <tbody>
          ${sizeRows.map(([name, what, kb]) => html`<tr><td><code>${name}</code></td><td>${what}</td><td class="num">${kb} KB</td></tr>`)}
        </tbody>
      </table>
    </div>
    <p>No runtime dependencies. The code is written for Chrome ${floor.chrome}, Firefox ${floor.firefox}, Safari ${floor.safari} and Edge ${floor.edge}. Type declarations ship with the package.</p>
  </section>
</main>`;
}

export function examplesPage({ base, examples }) {
  return html`
<main id="main" class="page">
  <h1>Examples</h1>
  <p class="lede">Each example is a standalone page. They load Lume.js from this site, built from the main branch at the commit shown in the footer. The source of each is in the <a href="${REPO}/tree/main/examples">examples folder</a> on GitHub.</p>
  <dl class="example-list">
    ${examples.map(ex => html`
    <dt><a href="${base}examples/${ex.slug}/">${ex.title}</a></dt>
    <dd>${ex.description} <span class="uses">Uses ${ex.uses.map((u, i) => html`${i ? ', ' : ''}<code>${u}</code>`)}.</span> <a class="source" href="${REPO}/tree/main/examples/${ex.slug}">Source</a></dd>`)}
  </dl>
</main>`;
}

export function changelogPage({ article }) {
  return html`
<main id="main" class="page">
  <article class="prose">${raw(article)}</article>
</main>`;
}

export function versionsPage({ versions, pageUrlFor }) {
  return html`
<main id="main" class="page">
  <h1>Documentation versions</h1>
  <p class="lede">The docs for each minor release are kept as they shipped. Patch releases share their minor version's docs.</p>
  <div class="table-scroll">
    <table>
      <thead><tr><th scope="col">Version</th><th scope="col">Released</th><th scope="col">Docs</th><th scope="col">Release notes</th></tr></thead>
      <tbody>
        ${versions.map(v => html`<tr>
          <td>${v.kind === 'next' ? 'main' : v.version}${v.kind === 'latest' ? ' (latest)' : ''}</td>
          <td>${v.date || 'Unreleased'}</td>
          <td><a href="${pageUrlFor(v)}">${v.kind === 'next' ? 'Unreleased docs' : `${v.label} docs`}</a></td>
          <td>${v.kind === 'next' ? '' : html`<a href="${REPO}/releases/tag/${v.ref}">${v.ref}</a>`}</td>
        </tr>`)}
      </tbody>
    </table>
  </div>
</main>`;
}

export function notFoundPage({ base }) {
  return html`
<main id="main" class="page">
  <h1>Page not found</h1>
  <p class="lede">There's nothing at this address. Docs pages moved to new addresses in December 2026; the search box above finds pages by title and heading.</p>
  <p><a href="${base}">Home</a> · <a href="${base}docs/">Documentation</a> · <a href="${base}examples/">Examples</a></p>
</main>`;
}

/**
 * A static redirect for addresses the previous site used. The script keeps
 * any #fragment (old links to a heading); the meta refresh is the fallback
 * without JavaScript.
 */
export function redirectPage(target) {
  const [path, fragment] = target.split('#');
  return html`<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8">
<title>Moved</title>
<meta name="robots" content="noindex">
<link rel="canonical" href="${path}">
<script>location.replace(${raw(JSON.stringify(path).replace(/</g, '\\u003c'))} + (location.hash || ${raw(JSON.stringify(fragment ? '#' + fragment : ''))}));</script>
<meta http-equiv="refresh" content="0; url=${target}">
</head>
<body><p>This page moved to <a href="${target}">${target}</a>.</p></body>
</html>
`;
}
