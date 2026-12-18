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

/** Three bars, which turn into a cross while the menu is open (see site.css). */
/** Arrow out of a box: marks a link that opens in a new tab. */
const EXTERNAL_ICON = raw(`<svg class="external-icon" width="12" height="12" viewBox="0 0 24 24" aria-hidden="true" focusable="false" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><path d="M14 4h6v6M20 4l-9 9M18 14v5a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V7a1 1 0 0 1 1-1h5"/></svg>`);

const MENU_ICON = raw(`<svg class="menu-icon" width="22" height="22" viewBox="0 0 24 24" aria-hidden="true" focusable="false" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round">
  <path class="menu-icon-bars" d="M4 7h16M4 12h16M4 17h16"/>
  <path class="menu-icon-close" d="M6 6l12 12M18 6L6 18"/>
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
 * @param {Array<{label: string, url: string, selected: boolean}>} p.versionOptions
 */
export function siteHeader({ base, section, searchIndex, versionOptions }) {
  const item = (key, href, label) => html`<li><a href="${href}"${section === key ? raw(' aria-current="page"') : ''}>${label}</a></li>`;
  return html`
<header class="site-header">
  <div class="site-header-inner">
    <div class="brand">
      <a class="wordmark" href="${base}">${MARK}<span>Lume.js</span></a>
      ${versionSelect({ options: versionOptions })}
    </div>
    <button type="button" class="menu-toggle" aria-controls="site-menu" aria-expanded="false" data-aria-expanded="menuOpen" data-onclick="toggleMenu"><span class="visually-hidden">Menu</span>${MENU_ICON}</button>
    <div id="site-menu" class="site-menu" data-class-is-open="menuOpen">
      <nav class="site-nav" aria-label="Site">
        <ul>
          ${item('docs', `${base}docs/`, 'Docs')}
          ${item('examples', `${base}examples/`, 'Examples')}
          ${item('changelog', `${base}changelog/`, 'Changelog')}
          <li><a href="${REPO}" target="_blank" rel="noopener">GitHub${EXTERNAL_ICON}<span class="visually-hidden"> (opens in a new tab)</span></a></li>
        </ul>
      </nav>
      ${themeSelect()}
    </div>
    ${searchBox({ indexUrl: searchIndex })}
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
 * Version switcher, in the header. Each option's value is this page's URL in
 * that version (or that version's first page when the page didn't exist
 * yet), worked out at build time, so the client only has to follow the
 * chosen URL. Outside the docs each option leads to that version's docs.
 */
export function versionSelect({ options }) {
  return html`
<label class="version-switch">
  <span class="visually-hidden">Documentation version</span>
  <select id="version-select" autocomplete="off" data-bind="versionUrl">
    ${options.map(o => html`<option value="${o.url}"${o.selected ? raw(' selected') : ''}>${o.label}</option>`)}
  </select>
</label>`;
}

export function sidebar({ sections, currentFile, pageUrl }) {
  return html`
<nav id="docs-sidebar" class="sidebar" aria-label="Documentation" data-class-is-open="navOpen">
  <div class="drawer-head"><p class="drawer-title">Contents</p><button type="button" class="drawer-close" data-onclick="toggleNav">Close</button></div>
  ${sections.map(section => html`
  <p class="sidebar-heading">${section.title}</p>
  <ul class="sidebar-list">
    ${section.entries.map(entry => html`<li><a href="${pageUrl(entry)}"${entry.file === currentFile ? raw(' aria-current="page"') : ''}>${entry.title}</a></li>`)}
  </ul>`)}
</nav>`;
}

/**
 * The changelog's index: every release, grouped, newest first. Each link goes
 * to the release's heading on whichever changelog page holds it, and the
 * release being read is marked as you scroll (client/toc.js).
 */
export function releaseIndex({ groups }) {
  return html`
<nav id="docs-sidebar" class="sidebar release-index" aria-label="Releases" data-class-is-open="navOpen">
  <div class="drawer-head"><p class="drawer-title">Releases</p><button type="button" class="drawer-close" data-onclick="toggleNav">Close</button></div>
  ${groups.map(group => html`
  <p class="sidebar-heading">${group.title}</p>
  <ul class="sidebar-list">
    ${group.releases.map(r => html`<li><a href="${r.url}" data-toc-link="${r.id}"><span class="release-version">${r.version}</span>${r.date ? html` <span class="release-date">${r.date}</span>` : ''}</a></li>`)}
  </ul>`)}
</nav>`;
}

export function tableOfContents(headings) {
  if (headings.length < 2) return '';
  return html`
<aside id="docs-toc" class="toc" aria-labelledby="toc-heading" data-class-is-open="tocOpen">
  <div class="drawer-head"><h2 id="toc-heading" class="toc-heading">On this page</h2><button type="button" class="drawer-close" data-onclick="toggleToc">Close</button></div>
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


/**
 * Tabs. Without JavaScript every panel shows, one under the other, and the
 * tab row is hidden; site/client/tabs.js binds each group to its own store.
 *
 * @param {object} p
 * @param {string} p.id - unique prefix for element ids
 * @param {string} p.label - accessible name of the tab list
 * @param {Array<{name: string, label: string, content: *}>} p.tabs - first one is selected
 * @param {string} [p.className]
 */
export function tabs({ id, label, tabs: items, className = '' }) {
  return html`
<div class="tabs ${className}" data-tabs>
  <div class="tab-list" role="tablist" aria-label="${label}">
    ${items.map((t, i) => html`<button type="button" role="tab" class="tab" id="${id}-tab-${t.name}" aria-controls="${id}-${t.name}" aria-selected="${i === 0 ? 'true' : 'false'}" tabindex="${i === 0 ? '0' : '-1'}" data-tab="${t.name}" data-aria-selected="${t.name}" data-tabindex="${t.name}Tabindex" data-onclick="pick" data-onkeydown="move">${t.label}</button>`)}
  </div>
  ${items.map((t, i) => html`<div class="tab-panel" role="tabpanel" id="${id}-${t.name}" aria-labelledby="${id}-tab-${t.name}" data-show="${t.name}"${i ? raw(' hidden') : ''}>${t.content}</div>`)}
</div>`;
}
