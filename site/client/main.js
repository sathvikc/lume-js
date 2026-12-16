/**
 * The site's own behaviour, built with Lume.js.
 *
 * Every page is complete HTML before this runs. This module adds: the colour
 * scheme switch, search, the version switch, the mobile contents toggle,
 * copy buttons on code blocks, and highlighting the current heading in the
 * "On this page" list. All of it is one store bound to the page with
 * bindDom(); the markup it drives is in site/templates/components.js.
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
  navOpen: false,
  versionUrl: document.getElementById('version-select')?.value ?? '',

  query: '',
  searchOpen: false,
  noResults: false,
  activeResult: null,
  activeResultId: null,

  toggleNav() {
    site.navOpen = !site.navOpen;
  },

  async copyCode(event) {
    const button = event.currentTarget;
    const code = button.parentElement.querySelector('code');
    try {
      await navigator.clipboard.writeText(code.textContent);
      button.textContent = 'Copied';
      site.status = 'Code copied to the clipboard.';
    } catch {
      button.textContent = 'Copy failed';
      site.status = 'Your browser blocked access to the clipboard.';
    }
    setTimeout(() => { button.textContent = 'Copy'; }, 1500);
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

bindDom(document.body, site, {
  handlers: [
    show,
    classToggle('is-open'),
    stringAttr('aria-activedescendant'),
    on('click', 'keydown', 'focus'),
  ],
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

// Close the mobile contents panel after following a link inside it.
document.getElementById('docs-sidebar')?.addEventListener('click', event => {
  if (event.target.closest('a')) site.navOpen = false;
});
