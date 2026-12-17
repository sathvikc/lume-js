/**
 * The site's own behaviour, built with Lume.js.
 *
 * Every page is complete HTML before this runs. This module adds: moving
 * between pages without a reload (router.js), the colour scheme switch,
 * search, the version switch, the menu, contents and "On this page" panels on
 * narrow screens, copy buttons on code blocks, and highlighting the current
 * heading in the "On this page" list. All of it is one store, bound with
 * bindDom() to the header, the footer and the docs layout; the markup it
 * drives is in site/templates/components.js and site/templates/pages.js.
 */

import { state, bindDom, effect } from 'lume-js';
import { persist, watch } from 'lume-js/addons';
import { show, classToggle, stringAttr, on } from 'lume-js/handlers';
import { createSearch } from './search.js';
import { trackHeadings } from './toc.js';
import { createRouter } from './router.js';

const root = document.documentElement;
// The site's base path: this file is served from <base>assets/client/.
const base = new URL('../../', import.meta.url).pathname;

const site = state({
  theme: 'system',
  status: '',
  menuOpen: false,
  navOpen: false,
  tocOpen: false,
  versionUrl: document.getElementById('version-select')?.value ?? '',
  loading: false,

  query: '',
  searchOpen: false,
  noResults: false,
  activeResult: null,
  activeResultId: null,

  toggleMenu() {
    site.menuOpen = !site.menuOpen;
  },
  toggleNav() {
    site.navOpen = !site.navOpen;
  },
  toggleToc() {
    site.tocOpen = !site.tocOpen;
  },

  // Filled in by createSearch() below.
  openSearch: null,
  onSearchKey: null,
});

// Colour scheme: saved across visits; the inline script in <head> applies the
// saved value before first paint, this keeps it in sync afterwards.
persist(site, 'lume-site', { keys: ['theme'] });
effect(() => {
  if (site.theme === 'light' || site.theme === 'dark') root.dataset.theme = site.theme;
  else delete root.dataset.theme;
});

// Bind the site's own regions, not document.body, so the running example on
// the home page keeps its own store and isn't bound twice. The header and
// footer stay for the whole visit; the docs layout is bound again each time
// the router puts a new page in.
const handlers = [
  show,
  classToggle('is-open'),
  stringAttr('aria-activedescendant'),
  on('click', 'keydown', 'focus'),
];
for (const region of document.querySelectorAll('.site-header, .site-footer')) {
  bindDom(region, site, { handlers });
}

const header = document.querySelector('.site-header');
// The version option this page selects; render() updates it.
let pageVersionUrl = site.versionUrl;
const footer = document.querySelector('.site-footer');
let pageCleanups = [];

// What belongs to one page: the docs layout's bindings and the heading
// tracker of its "On this page" list (or the changelog's release index).
function startPage() {
  const docs = document.querySelector('.docs');
  pageCleanups = [
    docs ? bindDom(docs, site, { handlers }) : () => {},
    trackHeadings(document.querySelector('.toc, .release-index')),
  ];
}

/** Copies an element from the new page's <head> over this page's one. */
function syncHead(next, selector) {
  const old = document.head.querySelector(selector);
  const fresh = next.head.querySelector(selector);
  if (fresh && old) old.replaceWith(document.importNode(fresh, true));
  else if (fresh) document.head.appendChild(document.importNode(fresh, true));
  else if (old) old.remove();
}

/**
 * Puts the router's new page in place: the title and meta tags, the parts of
 * the header that differ between pages, and everything between the header
 * and the footer.
 */
function render(next) {
  pageCleanups.forEach(stop => stop());
  site.navOpen = site.tocOpen = site.menuOpen = false;
  site.query = '';

  document.title = next.title;
  for (const selector of ['meta[name="description"]', 'link[rel="canonical"]', 'meta[name="robots"]', 'meta[property="og:title"]', 'meta[property="og:description"]', 'meta[property="og:url"]']) {
    syncHead(next, selector);
  }
  document.body.className = next.body.className;

  const select = document.getElementById('version-select');
  select.replaceChildren(...[...next.getElementById('version-select').children].map(o => document.importNode(o, true)));
  pageVersionUrl = select.value;
  site.versionUrl = select.value;
  const nextLinks = next.querySelectorAll('.site-nav a');
  header.querySelectorAll('.site-nav a').forEach((link, i) => {
    const current = nextLinks[i] && nextLinks[i].getAttribute('aria-current');
    if (current) link.setAttribute('aria-current', current);
    else link.removeAttribute('aria-current');
  });
  const searchInput = document.getElementById('search-input');
  searchInput.dataset.searchIndex = next.getElementById('search-input').dataset.searchIndex;

  while (header.nextSibling && header.nextSibling !== footer) header.nextSibling.remove();
  const nextHeader = next.querySelector('.site-header');
  const nextFooter = next.querySelector('.site-footer');
  const parts = [];
  for (let node = nextHeader.nextSibling; node && node !== nextFooter; node = node.nextSibling) parts.push(node);
  footer.before(...parts.map(node => document.importNode(node, true)));

  startPage();

  // Screen readers hear the new page's title; keyboard focus starts at its
  // heading, as it would after a page load.
  const heading = document.querySelector('main h1');
  if (heading) {
    heading.setAttribute('tabindex', '-1');
    heading.focus({ preventScroll: true });
  }
  site.status = '';
  site.status = next.title;
}

// Pages under examples/<name>/ are standalone demos with their own scripts.
const router = createRouter({
  base,
  render,
  isPage: url => !/^examples\/[^/]+\//.test(url.pathname.slice(base.length)),
  onLoading: loading => { site.loading = loading; },
});

// A thin bar at the top shows that a page is on its way, if it takes long
// enough to notice.
effect(() => {
  root.classList.toggle('is-loading', site.loading);
});

// Version switch: each option's value is this page in that version. Picking
// a different option than the page's own opens it.
watch(site, 'versionUrl', url => {
  if (url && url !== pageVersionUrl) router.go(url);
}, { immediate: false });

createSearch(site, document.getElementById('search-input'), document.getElementById('search-results'), url => router.go(url));

// Copy buttons on code blocks. One listener for the page; the status line is
// cleared first so a second copy is announced again.
document.addEventListener('click', async event => {
  const button = event.target.closest('.copy-button');
  if (!button) return;
  const code = button.parentElement.querySelector('code');
  site.status = '';
  try {
    await navigator.clipboard.writeText(code.textContent);
    button.dataset.state = 'done';
    button.setAttribute('aria-label', 'Copied');
    site.status = 'Code copied to the clipboard.';
  } catch {
    button.dataset.state = 'failed';
    button.setAttribute('aria-label', 'Copy failed');
    site.status = 'Your browser blocked access to the clipboard.';
  }
  setTimeout(() => {
    delete button.dataset.state;
    button.setAttribute('aria-label', 'Copy code');
  }, 1500);
});

startPage();

// "/" jumps to search from anywhere that isn't already a text field.
document.addEventListener('keydown', event => {
  if (event.key !== '/' || event.defaultPrevented) return;
  const target = event.target;
  if (target.closest('input, textarea, select, [contenteditable]')) return;
  event.preventDefault();
  document.getElementById('search-input')?.focus();
});

// On narrow screens the contents and "On this page" lists open as full-screen
// panels. The page behind them doesn't scroll while one is open; following a
// link or pressing Escape closes it.
effect(() => {
  root.classList.toggle('has-panel', site.navOpen || site.tocOpen);
});
document.addEventListener('click', event => {
  if (!event.target.closest('a')) return;
  if (event.target.closest('#docs-sidebar')) site.navOpen = false;
  if (event.target.closest('#docs-toc')) site.tocOpen = false;
});
// Focus moves into a panel when it opens and back to its button when it
// closes. The panels only cover the page below the narrow-screen breakpoint
// in site.css. The panels are looked up each time, since the router replaces
// them with each page.
const narrow = matchMedia('(max-width: 800px)');
for (const [id, key, toggle] of [['docs-sidebar', 'navOpen', '.nav-toggle'], ['docs-toc', 'tocOpen', '.toc-toggle']]) {
  watch(site, key, open => {
    const panel = document.getElementById(id);
    if (!panel || !narrow.matches) return;
    if (open) panel.querySelector('.drawer-close').focus();
    else if (document.activeElement && panel.contains(document.activeElement)) {
      document.querySelector(toggle)?.focus({ preventScroll: true });
    }
  }, { immediate: false });
}
document.addEventListener('keydown', event => {
  if (event.key !== 'Escape' || !(site.navOpen || site.tocOpen || site.menuOpen)) return;
  site.navOpen = site.tocOpen = site.menuOpen = false;
});
