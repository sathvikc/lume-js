/**
 * Reusable page parts. Each is a pure function from data to HTML.
 *
 * Interactive parts carry data-* attributes only; site/client/ binds them
 * with bindDom(). Every page is complete HTML before any script runs, so
 * reading, links and navigation work without JavaScript.
 */

import { html, raw } from '../lib/html.js';

export const REPO = 'https://github.com/sathvikc/lume-js';

/** The flame mark from favicon.svg, inlined so it inherits nothing and needs no request. */
const MARK = raw(`<svg class="mark" width="20" height="20" viewBox="0 0 64 64" aria-hidden="true" focusable="false">
  <path d="M32 4C32 4 18 22 18 36C18 46 24 54 32 58C40 54 46 46 46 36C46 22 32 4 32 4Z" fill="var(--mark-outer)"/>
  <path d="M32 18C32 18 24 30 24 40C24 48 28 52 32 54C36 52 40 48 40 40C40 30 32 18 32 18Z" fill="var(--mark-inner)"/>
</svg>`);

export function searchBox({ indexUrl }) {
  return html`
<div class="search" role="search">
  <label class="visually-hidden" for="search-input">Search the docs</label>
  <input id="search-input" class="search-input" type="search" placeholder="Search docs" autocomplete="off" spellcheck="false"
    role="combobox" aria-autocomplete="list" aria-controls="search-results" aria-expanded="false"
    data-search-index="${indexUrl}" data-bind="query" data-aria-expanded="searchOpen"
    data-aria-activedescendant="activeResultId" data-onkeydown="onSearchKey" data-onfocus="openSearch">
  <kbd class="search-key" aria-hidden="true">/</kbd>
  <div class="search-panel" data-show="searchOpen" hidden>
    <ul id="search-results" class="search-results" role="listbox" aria-label="Search results" data-bind-scope>
      <template><li class="search-result" role="option"><a><span class="search-result-title" data-bind="title"></span><span class="search-result-where" data-bind="where"></span></a></li></template>
    </ul>
    <p class="search-empty" data-show="noResults" hidden>No page or heading matches that.</p>
  </div>
</div>`;
}

export function themeSelect() {
  return html`
<label class="theme-select">
  <span class="visually-hidden">Colour scheme</span>
  <select data-bind="theme" aria-label="Colour scheme">
    <option value="system">System theme</option>
    <option value="light">Light</option>
    <option value="dark">Dark</option>
  </select>
</label>`;
}

/**
 * @param {object} p
 * @param {string} p.base - site base path, ends with '/'
 * @param {'home'|'docs'|'examples'|'changelog'|null} p.section - current top-level section
 * @param {string} p.searchIndex - URL of the search index for this page's docs version
 */
export function siteHeader({ base, section, searchIndex }) {
  const item = (key, href, label) => html`<li><a href="${href}"${section === key ? raw(' aria-current="page"') : ''}>${label}</a></li>`;
  return html`
<header class="site-header">
  <div class="site-header-inner">
    <a class="wordmark" href="${base}">${MARK}<span>Lume.js</span></a>
    <nav class="site-nav" aria-label="Site">
      <ul>
        ${item('docs', `${base}docs/`, 'Docs')}
        ${item('examples', `${base}examples/`, 'Examples')}
        ${item('changelog', `${base}changelog/`, 'Changelog')}
        <li><a href="${REPO}">GitHub</a></li>
      </ul>
    </nav>
    <div class="site-tools">
      ${searchBox({ indexUrl: searchIndex })}
      ${themeSelect()}
    </div>
  </div>
</header>`;
}

export function siteFooter({ base, latest, buildInfo }) {
  return html`
<footer class="site-footer">
  <div class="site-footer-inner">
    <p>Lume.js is released under the <a href="${REPO}/blob/main/LICENSE">MIT License</a>. Latest release: <a href="${base}docs/">${latest.version}</a>.</p>
    <ul class="footer-links">
      <li><a href="https://www.npmjs.com/package/lume-js">npm</a></li>
      <li><a href="${REPO}">Source</a></li>
      <li><a href="${REPO}/issues">Issues</a></li>
      <li><a href="${base}versions/">All versions</a></li>
    </ul>
    <p class="build-info">Built from <a href="${REPO}/commit/${buildInfo.commit}">${buildInfo.commit.slice(0, 7)}</a> on ${buildInfo.date}. This site runs on Lume.js.</p>
  </div>
  <p class="visually-hidden" role="status" aria-live="polite" data-bind="status"></p>
</footer>`;
}

/**
 * Version switcher. Each option's value is this page's URL in that version
 * (or that version's first page when the page didn't exist yet), worked out
 * at build time, so the client only has to follow the chosen URL.
 */
export function versionSelect({ base, options }) {
  return html`
<div class="version-switch">
  <label for="version-select">Version</label>
  <select id="version-select" autocomplete="off" data-bind="versionUrl">
    ${options.map(o => html`<option value="${o.url}"${o.selected ? raw(' selected') : ''}>${o.label}</option>`)}
  </select>
  <a class="version-all" href="${base}versions/">All versions</a>
</div>`;
}

export function sidebar({ sections, currentFile, pageUrl, versionOptions, base }) {
  return html`
<nav id="docs-sidebar" class="sidebar" aria-label="Documentation" data-class-is-open="navOpen">
  ${versionSelect({ base, options: versionOptions })}
  ${sections.map(section => html`
  <p class="sidebar-heading">${section.title}</p>
  <ul class="sidebar-list">
    ${section.entries.map(entry => html`<li><a href="${pageUrl(entry)}"${entry.file === currentFile ? raw(' aria-current="page"') : ''}>${entry.title}</a></li>`)}
  </ul>`)}
</nav>`;
}

export function tableOfContents(headings) {
  if (headings.length < 2) return '';
  return html`
<aside class="toc" aria-labelledby="toc-heading">
  <h2 id="toc-heading" class="toc-heading">On this page</h2>
  <ul class="toc-list">
    ${headings.map(h => html`<li class="toc-depth-${h.depth}"><a href="#${h.id}" data-toc-link="${h.id}">${h.text}</a></li>`)}
  </ul>
</aside>`;
}

export function pager({ prev, next }) {
  if (!prev && !next) return '';
  return html`
<nav class="pager" aria-label="Previous and next page">
  ${prev ? html`<a class="pager-prev" rel="prev" href="${prev.url}"><span class="pager-label">Previous</span>${prev.title}</a>` : raw('<span></span>')}
  ${next ? html`<a class="pager-next" rel="next" href="${next.url}"><span class="pager-label">Next</span>${next.title}</a>` : ''}
</nav>`;
}

export function versionBanner({ version, latest, latestUrl }) {
  if (version.kind === 'latest') return '';
  const message = version.kind === 'next'
    ? html`You're reading the docs for <strong>main</strong>, which may describe changes that aren't released yet.`
    : html`You're reading the docs for Lume.js <strong>${version.label}</strong>.`;
  return html`<p class="version-banner" role="note">${message} <a href="${latestUrl}">See this page for ${latest.version}, the latest release</a>.</p>`;
}

