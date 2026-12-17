/**
 * Moves between the site's own pages without reloading them.
 *
 * Every page is still a complete HTML file, so links, the back button and
 * opening a page in a new tab all work without this. When a click goes to
 * another page of the site, the router fetches that page's HTML, hands the
 * parsed document to render() and updates the address bar, so the header,
 * the styles and the scripts stay loaded. Pages are fetched as soon as the
 * pointer rests on a link or a link gets focus, so most clicks find the page
 * already downloaded.
 *
 * A page that runs scripts of its own (the home page's example) is opened
 * with a normal page load, as is anything the fetch can't get: a missing
 * page, a network error or a response that isn't HTML.
 */

const CACHE_SIZE = 30;
const HOVER_DELAY = 65;

/**
 * Whether a click should be left to the browser: a modified click, a link
 * that opens elsewhere or downloads, or anything already handled.
 */
function leaveToBrowser(event, link) {
  return event.defaultPrevented
    || event.button !== 0
    || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey
    || (link.target && link.target !== '_self')
    || link.hasAttribute('download');
}

/**
 * @param {object} options
 * @param {string} options.base - the site's base path, ending with '/'
 * @param {(doc: Document, url: URL) => void} options.render - puts the new page in place
 * @param {(url: URL) => boolean} [options.isPage] - which same-site URLs are pages the router may open
 * @param {(loading: boolean) => void} [options.onLoading]
 * @param {Window} [options.win]
 */
export function createRouter({ base, render, isPage = () => true, onLoading = () => {}, win = window }) {
  const { document: doc, history } = win;
  const cache = new Map();
  let current = win.location.pathname;
  let token = 0;

  const isRoutable = url => url.origin === win.location.origin
    && url.pathname.startsWith(base)
    && url.pathname.endsWith('/')
    && isPage(url);

  /** Fetches a page once; the promise resolves to its HTML, or null. */
  function get(url) {
    const key = url.pathname + url.search;
    if (!cache.has(key)) {
      if (cache.size >= CACHE_SIZE) cache.delete(cache.keys().next().value);
      const request = win.fetch(key, { credentials: 'same-origin' })
        .then(response => {
          const type = response.headers.get('content-type') || '';
          return response.ok && type.includes('text/html') ? response.text() : null;
        })
        .catch(() => null)
        .then(text => {
          if (text === null) cache.delete(key);
          return text;
        });
      cache.set(key, request);
    }
    return cache.get(key);
  }

  /** A page that loads scripts other than the site's own needs a real page load. */
  function needsFullLoad(next) {
    const scripts = [...next.querySelectorAll('script[type="module"][src]')];
    return scripts.some(s => !/\/assets\/client\/main\.js$/.test(s.getAttribute('src')));
  }

  function scrollAfter(url, restoreY) {
    if (typeof restoreY === 'number') {
      win.scrollTo(0, restoreY);
      return;
    }
    const target = url.hash && doc.getElementById(decodeURIComponent(url.hash.slice(1)));
    if (target) target.scrollIntoView();
    else win.scrollTo(0, 0);
  }

  async function go(href, { push = true, restoreY } = {}) {
    const url = new URL(href, win.location.href);
    if (!isRoutable(url)) {
      win.location.assign(url.href);
      return;
    }
    const mine = ++token;
    onLoading(true);
    const text = await get(url);
    if (mine !== token) return;
    const next = text && new win.DOMParser().parseFromString(text, 'text/html');
    if (!next || needsFullLoad(next)) {
      onLoading(false);
      if (push) win.location.assign(url.href);
      else win.location.reload();
      return;
    }
    if (push) {
      history.replaceState({ ...history.state, scrollY: win.scrollY }, '');
      history.pushState({ scrollY: 0 }, '', url.href);
    }
    current = url.pathname;
    render(next, url);
    scrollAfter(url, restoreY);
    onLoading(false);
  }

  function onClick(event) {
    const link = event.target.closest && event.target.closest('a[href]');
    if (!link || leaveToBrowser(event, link)) return;
    const url = new URL(link.href, win.location.href);
    if (!isRoutable(url)) return;
    // A link to a heading on this page is the browser's to scroll to.
    if (url.pathname === win.location.pathname && url.search === win.location.search) {
      if (url.hash) return;
      event.preventDefault();
      win.scrollTo(0, 0);
      return;
    }
    event.preventDefault();
    go(url.href);
  }

  function prefetch(event) {
    const link = event.target.closest && event.target.closest('a[href]');
    if (!link) return;
    const url = new URL(link.href, win.location.href);
    if (isRoutable(url) && url.pathname !== win.location.pathname) get(url);
  }

  // Hovering starts the fetch after a short pause, so sweeping the pointer
  // across the sidebar doesn't download every page on the way.
  let hoverTimer = null;
  function onPointerOver(event) {
    clearTimeout(hoverTimer);
    hoverTimer = setTimeout(() => prefetch(event), HOVER_DELAY);
  }

  function onPopState() {
    // Moving between headings of one page changes only the hash.
    if (win.location.pathname === current) return;
    const restoreY = history.state && typeof history.state.scrollY === 'number' ? history.state.scrollY : 0;
    go(win.location.href, { push: false, restoreY });
  }

  // The router puts the scroll position back itself on Back and Forward. A
  // reload or a Back to a fully loaded page restores the saved position too.
  history.scrollRestoration = 'manual';
  const saved = history.state && history.state.scrollY;
  const entry = win.performance && win.performance.getEntriesByType
    ? win.performance.getEntriesByType('navigation')[0] : null;
  if (typeof saved === 'number' && entry && entry.type !== 'navigate') win.scrollTo(0, saved);
  else history.replaceState({ ...history.state, scrollY: win.scrollY }, '');
  doc.addEventListener('click', onClick);
  doc.addEventListener('focusin', prefetch);
  doc.addEventListener('touchstart', prefetch, { passive: true });
  if (!(win.navigator.connection && win.navigator.connection.saveData)) {
    doc.addEventListener('pointerover', onPointerOver);
  }
  win.addEventListener('popstate', onPopState);
  // Leaving the page normally (closing it, or a full load) should come back
  // to the same place.
  const onPageHide = () => history.replaceState({ ...history.state, scrollY: win.scrollY }, '');
  win.addEventListener('pagehide', onPageHide);

  return {
    go,
    prefetch: href => get(new URL(href, win.location.href)),
    stop() {
      doc.removeEventListener('click', onClick);
      doc.removeEventListener('focusin', prefetch);
      doc.removeEventListener('touchstart', prefetch);
      doc.removeEventListener('pointerover', onPointerOver);
      win.removeEventListener('popstate', onPopState);
      win.removeEventListener('pagehide', onPageHide);
    },
  };
}
