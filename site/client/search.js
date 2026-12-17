/**
 * Docs search. The index (page titles and their headings for one docs
 * version) is a small JSON file written by the build and fetched the first
 * time the search box gets focus.
 *
 * Results are a computed() over the query and the index, rendered with
 * repeat() from the <template> in the results list. repeat()'s select option
 * marks the row the arrow keys are on.
 */

import { state, effect } from 'lume-js';
import { computed, repeat } from 'lume-js/addons';

const MAX_RESULTS = 8;

function normalise(text) {
  return text.toLowerCase().replace(/[`'"]/g, '');
}

/**
 * Score one candidate: every word of the query must appear; matches at the
 * start of the text and in page titles rank higher.
 */
function score(text, words, weight) {
  const hay = normalise(text);
  let total = 0;
  for (const word of words) {
    const at = hay.indexOf(word);
    if (at === -1) return 0;
    total += at === 0 ? 3 : (hay[at - 1] === ' ' ? 2 : 1);
  }
  return total * weight;
}

export function find(index, query) {
  const words = normalise(query).split(/\s+/).filter(Boolean);
  if (!words.length) return [];
  const hits = [];
  for (const page of index) {
    const pageScore = score(page.title, words, 3);
    if (pageScore) hits.push({ key: page.url, url: page.url, title: page.title, where: page.section, rank: pageScore });
    for (const [text, id] of page.headings) {
      const headingScore = score(text, words, 2);
      if (headingScore) hits.push({ key: `${page.url}#${id}`, url: `${page.url}#${id}`, title: text, where: page.title, rank: headingScore });
    }
  }
  return hits
    .sort((a, b) => b.rank - a.rank)
    .slice(0, MAX_RESULTS)
    .map((hit, i) => Object.assign(hit, { id: `search-result-${i}` }));
}

export function createSearch(site, input, list, navigate = url => location.assign(url)) {
  if (!input || !list) return;

  // The index lives in its own store so results recompute when it arrives.
  const data = state({ pages: [], items: [], activeIndex: 0 });
  // Each docs version has its own index. Moving to another version's page
  // changes data-search-index, and the next search loads that one.
  let loadedUrl = null;
  let loading = null;

  function loadIndex() {
    const url = input.dataset.searchIndex;
    if (url !== loadedUrl) {
      loadedUrl = url;
      loading = fetch(url)
        .then(response => response.json())
        .then(pages => { if (loadedUrl === url) data.pages = pages; })
        .catch(() => { site.status = 'Search is unavailable right now.'; });
    }
    return loading;
  }

  const results = computed(() => find(data.pages, site.query));

  // A computed's .value isn't tracked by effect(), so copy each new result
  // list into the store; effects below read it from there.
  results.subscribe(items => {
    data.items = items;
    data.activeIndex = 0;
  });

  effect(() => {
    const items = data.items;
    const active = items[data.activeIndex];
    site.activeResult = active ? active.key : null;
    site.activeResultId = active ? active.id : null;
    site.noResults = site.query.trim() !== '' && data.pages.length > 0 && items.length === 0;
  });

  effect(() => {
    site.searchOpen = site.query.trim() !== '' && document.activeElement === input;
  }, [[site, 'query']]);

  repeat(list, results, 'value', {
    template: true,
    key: item => item.key,
    select: { key: 'activeResult', store: site, className: 'is-active' },
    update(item, el) {
      el.id = item.id;
      el.querySelector('a').href = item.url;
    },
    preserveScroll: null,
  });

  // aria-selected follows the active row for screen readers. Reading
  // data.items re-runs this when the rows are replaced, even if the active id
  // ("search-result-0") stays the same.
  effect(() => {
    const activeId = site.activeResultId;
    void data.items;
    for (const row of list.querySelectorAll('[role="option"]')) {
      row.setAttribute('aria-selected', String(row.id === activeId));
    }
  });

  site.openSearch = () => {
    loadIndex();
    if (site.query.trim()) site.searchOpen = true;
  };

  site.onSearchKey = event => {
    const count = data.items.length;
    switch (event.key) {
      case 'ArrowDown':
      case 'ArrowUp':
        if (!count) return;
        event.preventDefault();
        site.searchOpen = true;
        data.activeIndex = (data.activeIndex + (event.key === 'ArrowDown' ? 1 : count - 1)) % count;
        break;
      case 'Enter': {
        const active = data.items.find(item => item.key === site.activeResult);
        if (active) {
          event.preventDefault();
          site.query = '';
          input.blur();
          navigate(active.url);
        }
        break;
      }
      case 'Escape':
        if (site.searchOpen) site.searchOpen = false;
        else site.query = '';
        break;
      default:
    }
  };

  document.addEventListener('click', event => {
    if (!event.target.closest('.search')) site.searchOpen = false;
  });

  // Close the results when keyboard focus moves out of the search box.
  input.closest('.search')?.addEventListener('focusout', event => {
    if (!event.currentTarget.contains(event.relatedTarget)) site.searchOpen = false;
  });
}
