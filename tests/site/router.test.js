import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { createRouter } from '../../site/client/router.js';

const BASE = '/lume-js/';

function pageHtml(title, { main = `<main><h1>${title}</h1></main>`, modules = [] } = {}) {
  return `<!DOCTYPE html><html><head><title>${title}</title>
<script type="module" src="${BASE}assets/client/main.js"></script>
${modules.map(src => `<script type="module" src="${src}"></script>`).join('')}
</head><body>${main}</body></html>`;
}

function response(body, { status = 200, type = 'text/html; charset=utf-8' } = {}) {
  return Promise.resolve({
    ok: status >= 200 && status < 300,
    headers: { get: () => type },
    text: () => Promise.resolve(body),
  });
}

// A window whose network, scrolling and full page loads are recorded instead
// of happening; everything else is jsdom's.
function fakeWindow(pages) {
  const assign = vi.fn();
  const reload = vi.fn();
  const location = {
    get href() { return window.location.href; },
    get origin() { return window.location.origin; },
    get pathname() { return window.location.pathname; },
    get search() { return window.location.search; },
    get hash() { return window.location.hash; },
    assign,
    reload,
  };
  const fetch = vi.fn(url => (url in pages ? response(pages[url]) : response('missing', { status: 404 })));
  const listeners = [];
  const win = {
    document,
    history: window.history,
    location,
    fetch,
    DOMParser: window.DOMParser,
    scrollY: 0,
    scrollTo: vi.fn(),
    performance: { getEntriesByType: () => [{ type: 'navigate' }] },
    navigator: {},
    addEventListener: (type, fn) => { listeners.push([type, fn]); window.addEventListener(type, fn); },
    removeEventListener: (type, fn) => window.removeEventListener(type, fn),
  };
  return { win, assign, reload, fetch };
}

function link(href, attrs = '') {
  document.body.insertAdjacentHTML('beforeend', `<a href="${href}" ${attrs}>link</a>`);
  return document.body.lastElementChild;
}

const flush = () => new Promise(resolve => setTimeout(resolve, 0));

describe('site router', () => {
  let router;
  let rendered;
  let fake;
  // Runs after the router's own listener: it stops jsdom from following
  // the links the router leaves to the browser.
  const stopNavigation = event => event.preventDefault();

  beforeEach(() => {
    window.addEventListener('click', stopNavigation);
    window.history.replaceState(null, '', `${BASE}docs/`);
    document.body.innerHTML = '';
    rendered = [];
    fake = fakeWindow({
      [`${BASE}docs/api/state/`]: pageHtml('state()'),
      [`${BASE}changelog/`]: pageHtml('Changelog'),
      [`${BASE}`]: pageHtml('Home', { modules: [`${BASE}assets/client/tabs.js`] }),
    });
    router = createRouter({
      base: BASE,
      win: fake.win,
      render: (doc, url) => rendered.push([doc.title, url.pathname]),
      isPage: url => !url.pathname.startsWith(`${BASE}examples/`) || url.pathname === `${BASE}examples/`,
    });
  });

  afterEach(() => {
    router.stop();
    window.removeEventListener('click', stopNavigation);
  });

  it('opens a site page in place and updates the address', async () => {
    link(`${BASE}docs/api/state/`).click();
    await flush();
    expect(rendered).toEqual([['state()', `${BASE}docs/api/state/`]]);
    expect(window.location.pathname).toBe(`${BASE}docs/api/state/`);
    expect(fake.assign).not.toHaveBeenCalled();
    expect(fake.win.scrollTo).toHaveBeenCalledWith(0, 0);
  });

  it('leaves modified clicks, new-tab links and downloads to the browser', async () => {
    const plain = link(`${BASE}changelog/`);
    plain.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true, ctrlKey: true }));
    link(`${BASE}changelog/`, 'target="_blank"').click();
    link(`${BASE}changelog/`, 'download').click();
    await flush();
    expect(rendered).toEqual([]);
  });

  it('leaves other sites, files and standalone example pages to the browser', async () => {
    link('https://github.com/sathvikc/lume-js').click();
    link(`${BASE}llms.txt`).click();
    link(`${BASE}examples/todo/`).click();
    await flush();
    expect(rendered).toEqual([]);
    expect(fake.fetch).not.toHaveBeenCalled();
  });

  it('does a full load for a page with scripts of its own', async () => {
    link(BASE).click();
    await flush();
    expect(rendered).toEqual([]);
    expect(fake.assign).toHaveBeenCalledWith(`${window.location.origin}${BASE}`);
  });

  it('does a full load when the page cannot be fetched', async () => {
    link(`${BASE}docs/gone/`).click();
    await flush();
    expect(rendered).toEqual([]);
    expect(fake.assign).toHaveBeenCalledWith(`${window.location.origin}${BASE}docs/gone/`);
  });

  it('fetches a page once: on focus, then reuses it on click', async () => {
    const target = link(`${BASE}changelog/`);
    target.dispatchEvent(new FocusEvent('focusin', { bubbles: true }));
    target.click();
    await flush();
    expect(fake.fetch).toHaveBeenCalledTimes(1);
    expect(rendered).toEqual([['Changelog', `${BASE}changelog/`]]);
  });

  it('only the last of two quick clicks is shown', async () => {
    link(`${BASE}docs/api/state/`).click();
    link(`${BASE}changelog/`).click();
    await flush();
    expect(rendered).toEqual([['Changelog', `${BASE}changelog/`]]);
  });

  it('Back shows the previous page again at its scroll position', async () => {
    fake.win.scrollY = 420;
    link(`${BASE}changelog/`).click();
    await flush();
    expect(window.history.state).toEqual({ scrollY: 0 });

    window.history.replaceState({ scrollY: 420 }, '', `${BASE}docs/api/state/`);
    window.dispatchEvent(new PopStateEvent('popstate', { state: { scrollY: 420 } }));
    await flush();
    expect(rendered.at(-1)).toEqual(['state()', `${BASE}docs/api/state/`]);
    expect(fake.win.scrollTo).toHaveBeenLastCalledWith(0, 420);
  });

  it('a link to a heading on the same page is left to the browser', async () => {
    const heading = link('#usage');
    heading.click();
    await flush();
    expect(rendered).toEqual([]);
    expect(fake.fetch).not.toHaveBeenCalled();
  });
});
