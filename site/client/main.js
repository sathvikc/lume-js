/**
 * The site's own behaviour, built with Lume.js.
 *
 * Every page is complete HTML before this runs. This module adds: the colour
 * scheme switch, search, the version switch, the menu, contents and "On this
 * page" panels on narrow screens, copy buttons on code blocks, and
 * highlighting the current heading in the "On this page" list. All of it is one store, bound with bindDom() to the
 * header, the footer and the docs layout; the markup it drives is in
 * site/templates/components.js and site/templates/pages.js.
 */

import { state, bindDom, effect } from 'lume-js';
import { persist, watch } from 'lume-js/addons';
import { show, classToggle, stringAttr, on } from 'lume-js/handlers';
import { createSearch } from './search.js';
import { trackHeadings } from './toc.js';

const root = document.documentElement;

const site = state({
  theme: 'system',
  status: '',
  menuOpen: false,
  navOpen: false,
  tocOpen: false,
  versionUrl: document.getElementById('version-select')?.value ?? '',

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

// Version switch: each option's value is this page in that version.
watch(site, 'versionUrl', url => {
  if (url && url !== location.pathname) location.assign(url);
}, { immediate: false });

createSearch(site, document.getElementById('search-input'), document.getElementById('search-results'));

// Bind the site's own regions, not document.body, so the running example on
// the home page keeps its own store and isn't bound twice.
const handlers = [
  show,
  classToggle('is-open'),
  stringAttr('aria-activedescendant'),
  on('click', 'keydown', 'focus'),
];
for (const region of document.querySelectorAll('.site-header, .site-footer, .docs')) {
  bindDom(region, site, { handlers });
}

// Copy buttons on code blocks. One listener for the page; the status line is
// cleared first so a second copy is announced again.
document.addEventListener('click', async event => {
  const button = event.target.closest('.copy-button');
  if (!button) return;
  const code = button.parentElement.querySelector('code');
  site.status = '';
  try {
    await navigator.clipboard.writeText(code.textContent);
    button.textContent = 'Copied';
    site.status = 'Code copied to the clipboard.';
  } catch {
    button.textContent = 'Copy failed';
    site.status = 'Your browser blocked access to the clipboard.';
  }
  setTimeout(() => { button.textContent = 'Copy'; }, 1500);
});

trackHeadings(document.querySelector('.toc'));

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
for (const [id, key] of [['docs-sidebar', 'navOpen'], ['docs-toc', 'tocOpen']]) {
  document.getElementById(id)?.addEventListener('click', event => {
    if (event.target.closest('a')) site[key] = false;
  });
}
// Focus moves into a panel when it opens and back to its button when it
// closes. The panels only cover the page below the narrow-screen breakpoint
// in site.css.
const narrow = matchMedia('(max-width: 800px)');
for (const [id, key, toggle] of [['docs-sidebar', 'navOpen', '.nav-toggle'], ['docs-toc', 'tocOpen', '.toc-toggle']]) {
  const panel = document.getElementById(id);
  if (!panel) continue;
  watch(site, key, open => {
    if (!narrow.matches) return;
    if (open) panel.querySelector('.drawer-close').focus();
    else document.querySelector(toggle)?.focus({ preventScroll: true });
  }, { immediate: false });
}
document.addEventListener('keydown', event => {
  if (event.key !== 'Escape' || !(site.navOpen || site.tocOpen || site.menuOpen)) return;
  site.navOpen = site.tocOpen = site.menuOpen = false;
});
