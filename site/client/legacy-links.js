/**
 * The previous site was a single-page app. Its links looked like
 * /lume-js/#/docs/api-state, and its 404 page bounced unknown paths to
 * /lume-js/?_r=/docs/api-state. Both land on the home page, so send them on
 * to the matching page here. Plain /docs/<old-slug>/ paths have static
 * redirect pages and don't need this.
 */

const base = new URL('../../', import.meta.url).pathname;

const legacyPath = (() => {
  if (location.hash.startsWith('#/')) return location.hash.slice(2);
  const fromFallback = new URLSearchParams(location.search).get('_r');
  return fromFallback ? fromFallback.replace(/^\//, '') : null;
})();

if (legacyPath) {
  const key = legacyPath.split(/[?#]/)[0].replace(/\/$/, '');
  fetch(`${base}legacy-redirects.json`)
    .then(response => response.json())
    .then(map => {
      if (map[key]) location.replace(map[key]);
      else if (key === 'docs') location.replace(`${base}docs/`);
      else if (key === 'examples') location.replace(`${base}examples/`);
    })
    .catch(() => {});
}
