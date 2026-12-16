# Routing

Lume.js has no router. The current route is one more value in a store, and the page reacts to it like any other value.

## Hash routes

Hash routes (`#/about`) need no server setup:

```js
import { state, bindDom, effect } from 'lume-js';
import { show } from 'lume-js/handlers';

const app = state({ route: 'home', isHome: true, isAbout: false });

function readHash() {
  app.route = location.hash.replace(/^#\/?/, '') || 'home'; // '#/about' → 'about'
}

window.addEventListener('hashchange', readHash);
readHash();

effect(() => {
  app.isHome = app.route === 'home';
  app.isAbout = app.route === 'about';
});

bindDom(document.body, app, { handlers: [show] });
```

```html
<nav><a href="#/">Home</a> <a href="#/about">About</a></nav>
<section data-show="isHome">…</section>
<section data-show="isAbout">…</section>
```

## Paths with the History API

For addresses without a `#`, read the route from `location.pathname` instead, catch clicks on your own links, call `history.pushState()`, and listen for `popstate` so the back button works. The effect and the markup stay the same, with links such as `<a href="/about">`:

```js
function readPath() {
  app.route = location.pathname.slice(1) || 'home'; // '/about' → 'about'
}

document.addEventListener('click', event => {
  const link = event.target.closest('a[href^="/"]');
  if (!link || event.metaKey || event.ctrlKey || event.shiftKey) return;
  event.preventDefault();
  history.pushState(null, '', link.href);
  readPath();
});

window.addEventListener('popstate', readPath);
readPath();
```

The modifier-key check leaves Ctrl-click and Cmd-click opening a new tab, as users expect.

The server has to answer every route with the same HTML file, so that reloading `/about` or opening it directly still works.

---

<!-- lume:nav -->
**← Previous: [Forms](forms.md)** | **Next: [Animations](animations.md) →**
<!-- /lume:nav -->
