/**
 * Page bodies. Each returns the content that goes inside the layout.
 */

import { html, raw } from '../lib/html.js';
import { sidebar, tableOfContents, pager, versionBanner, tabs, releaseIndex, REPO } from './components.js';
import { codeBlock } from '../lib/markdown.js';

export function docsPage({ article, headings, nav, page, pageUrl, version, latest, latestUrl, prev, next, sourceLink }) {
  const toc = tableOfContents(headings);
  return html`
<div class="docs">
  <div class="docs-bar">
    <button type="button" class="nav-toggle" aria-controls="docs-sidebar" aria-expanded="false" data-aria-expanded="navOpen" data-onclick="toggleNav">Contents</button>
    ${toc ? html`<button type="button" class="toc-toggle" aria-controls="docs-toc" aria-expanded="false" data-aria-expanded="tocOpen" data-onclick="toggleToc">On this page</button>` : ''}
  </div>
  ${sidebar({ sections: nav.sections, currentFile: page.file, pageUrl })}
  <main id="main" class="docs-main">
    ${versionBanner({ version, latest, latestUrl })}
    <p class="breadcrumb">${page.section}</p>
    <article class="prose">
      ${raw(article)}
    </article>
    <p class="source-link"><a href="${sourceLink.href}">${sourceLink.label}</a></p>
    ${pager({ prev, next })}
  </main>
  ${toc}
</div>`;
}

/**
 * Home page. The demo markup and script are read from site/client/demo/ and
 * shown verbatim beside the running result, so the code on the page is the
 * code that runs.
 */
export function homePage({ latest, metrics, demo, nodeDemo, outsideGuide, primary, secondary }) {
  const sizes = metrics.sizes;
  const sizeRows = [
    ['lume-js/state', 'state(), batch(). No DOM code, so it also runs outside the browser.', sizes.state],
    ['lume-js', 'Everything in lume-js/state, plus bindDom() and effect().', sizes.index],
    ['lume-js/handlers', 'Extra data-* attributes: show, classToggle, stringAttr, boolAttr, ariaAttr, className, on, htmlAttrs.', sizes.handlers],
    ['lume-js/addons', 'computed, watch, repeat, persist, hydrateState, createCleanupGroup, withPlugins, createDebugPlugin, isReactive.', sizes.addons],
    ['dist/lume.global.js', 'All of the above in one classic script that sets window.Lume.', sizes.global],
  ];
  const features = [
    ['Plain HTML', html`Bindings are <code>data-*</code> attributes, so the page stays valid HTML that any server, CMS or template can produce.`],
    ['No build step', html`Import it from a CDN as an ES module or load one classic script. Install it from npm when you use a bundler.`],
    ['A small core', html`<code>lume-js/state</code> is ${sizes.state} KB gzipped. With DOM binding, <code>lume-js</code> is ${sizes.index} KB.`],
    ['Runs outside the browser', html`<code>lume-js/state</code> has no DOM code, so the same store works in Node and in workers.`],
    ['Extras when you need them', html`<code>computed</code>, <code>watch</code>, <code>repeat</code> and <code>persist</code> are in <code>lume-js/addons</code>. More attributes are in <code>lume-js/handlers</code>.`],
    ['Text, not markup', html`<code>data-bind</code> writes values with <code>textContent</code>, so a string a user typed is shown as text, never parsed as HTML.`],
  ];
  const floor = metrics.browserFloor;
  const cdn = `import { state, bindDom } from 'https://cdn.jsdelivr.net/npm/lume-js@${latest.version}/dist/index.min.mjs';`;
  return html`
<main id="main" class="home">
  <section class="hero">
    <h1 class="hero-title">Reactive state for plain HTML</h1>
    <p class="hero-lede">Lume.js keeps a JavaScript object and your HTML in sync. Point elements at the object's keys with <code>data-*</code> attributes, and when a key changes, the elements that use it update. No template language, no compile step.</p>
    <p class="hero-actions"><a class="button" href="${primary.url}">${primary.title}</a><a class="button button-quiet" href="${secondary.url}">${secondary.title}</a></p>
    ${tabs({
      id: 'install',
      label: 'How to install',
      className: 'install',
      tabs: [
        { name: 'npm', label: 'npm', content: raw(codeBlock('npm install lume-js', 'bash')) },
        { name: 'cdn', label: 'CDN', content: raw(codeBlock(cdn, 'js')) },
      ],
    })}
  </section>

  <section class="home-section" aria-labelledby="demo-heading">
    <div class="section-head">
      <h2 id="demo-heading">A small example</h2>
      <p>This example is running Lume.js. Type a name or press the buttons and the page follows. The JavaScript and HTML tabs hold all of the code it runs.</p>
    </div>
    <div class="demo">
      ${tabs({
        id: 'demo',
        label: 'Example source',
        className: 'demo-code',
        tabs: [
          { name: 'js', label: 'JavaScript', content: raw(codeBlock(demo.script.trim(), 'js')) },
          { name: 'html', label: 'HTML', content: raw(codeBlock(demo.markup.trim(), 'html')) },
        ],
      })}
      <div class="demo-live">
        <p class="demo-label">Result</p>
        ${raw(demo.markup)}
      </div>
    </div>
    <p class="demo-notes">Everything here comes from <code>lume-js</code> itself. <code>bindDom()</code> ties the input to <code>name</code> in both directions and fills each <code>data-bind</code>. <code>effect()</code> runs again whenever <code>count</code> changes. The buttons use plain <code>addEventListener</code>; if you prefer attributes, the optional <code>lume-js/handlers</code> adds <code>data-onclick</code>.</p>
  </section>

  <section class="home-section" aria-labelledby="node-heading">
    <div class="section-head">
      <h2 id="node-heading">Beyond the browser</h2>
      <p>The state and effects don't need a page. The same code runs in Node, so a script or a command-line tool can keep its progress in a store and react when it changes.</p>
    </div>
    <div class="node-demo">
      ${raw(codeBlock(nodeDemo.trim(), 'js'))}
      <div class="node-output">
        <p class="demo-label">Output</p>
        <pre><samp>Copied 0 of 3 files
Copied 1 of 3 files
Copied 2 of 3 files
Copied 3 of 3 files</samp></pre>
      </div>
    </div>
    ${outsideGuide ? html`<p class="demo-notes">For the store alone, import <code>lume-js/state</code>: it has no DOM code. <a href="${outsideGuide}">Using the core outside the browser</a> covers Node, workers and command-line tools.</p>` : ''}
  </section>

  <section class="home-section" aria-labelledby="features-heading">
    <div class="section-head">
      <h2 id="features-heading">What you get</h2>
    </div>
    <ul class="features">
      ${features.map(([title, text]) => html`<li class="feature"><h3>${title}</h3><p>${text}</p></li>`)}
    </ul>
  </section>

  <section class="home-section" aria-labelledby="sizes-heading">
    <div class="section-head">
      <h2 id="sizes-heading">Import only what you use</h2>
      <p>Sizes are for Lume.js ${metrics.version}, minified and gzipped. Each figure is that file on its own, including the core it needs, so the figures don't add up: with a bundler the core is included once.</p>
    </div>
    <div class="table-scroll">
      <table class="sizes">
        <thead><tr><th scope="col">Import</th><th scope="col">Contains</th><th scope="col" class="num">Size</th></tr></thead>
        <tbody>
          ${sizeRows.map(([name, what, kb]) => html`<tr><td><code>${name}</code></td><td>${what}</td><td class="num">${kb} KB</td></tr>`)}
        </tbody>
      </table>
    </div>
    <p class="sizes-note">No runtime dependencies. The code is written for Chrome ${floor.chrome}, Firefox ${floor.firefox}, Safari ${floor.safari} and Edge ${floor.edge}. Type declarations ship with the package.</p>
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

/**
 * A changelog page: the index of every release on the left (a panel on
 * phones, like the docs contents) and this page's releases beside it.
 */
export function changelogPage({ intro, title, groups, sections, prev, next, firstUrl }) {
  return html`
<div class="docs changelog">
  <div class="docs-bar">
    <button type="button" class="nav-toggle" aria-controls="docs-sidebar" aria-expanded="false" data-aria-expanded="navOpen" data-onclick="toggleNav">Releases</button>
  </div>
  ${releaseIndex({ groups })}
  <main id="main" class="docs-main">
    <article class="prose">
      ${intro ? raw(intro) : html`<h1>${title}</h1>
      <p>The 2.0 pre-releases, 1.x and 0.x. Releases from 2.0.0 on are in the <a href="${firstUrl}">changelog</a>.</p>`}
      ${sections.map(section => raw(section))}
    </article>
    ${pager({ prev, next })}
  </main>
</div>`;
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
