/**
 * The previous site was a single-page app. Its links looked like
 * /lume-js/#/docs/api-state#heading, and its 404 page bounced unknown paths
 * to /lume-js/?_r=/docs/api-state. Both land on the home page or the 404
 * page, so send them on to the matching page here, keeping the heading.
 * Plain /docs/<old-slug>/ paths have static redirect pages.
 */

const base = new URL('../../', import.meta.url).pathname;

const legacyPath = (() => {
  if (location.hash.startsWith('#/')) return location.hash.slice(2);
  const fromFallback = new URLSearchParams(location.search).get('_r');
  if (fromFallback) return fromFallback.replace(/^\//, '') + location.hash;
  // An old /docs/<slug>/<something> path that reached the 404 page.
  if (location.pathname.startsWith(`${base}docs/`)) return location.pathname.slice(base.length) + location.hash;
  return null;
})();

if (legacyPath) {
  const hashAt = legacyPath.indexOf('#');
  const fragment = hashAt === -1 ? '' : legacyPath.slice(hashAt);
  const key = legacyPath.slice(0, hashAt === -1 ? undefined : hashAt).split('?')[0].replace(/\/$/, '');
  fetch(`${base}legacy-redirects.json`)
    .then(response => response.json())
    .then(map => {
      // Try the whole path, then its first two parts (docs/<slug>).
      const target = map[key] || map[key.split('/').slice(0, 2).join('/')];
      if (target) location.replace(target.includes('#') ? target : target + fragment);
      else if (key === 'docs') location.replace(`${base}docs/`);
      else if (key === 'examples') location.replace(`${base}examples/`);
    })
    .catch(() => {});
}
