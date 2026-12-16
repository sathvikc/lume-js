# Animations

State changes are ordinary property writes, so you start an animation the same way you would without Lume.js: toggle a class, or call an animation library from an effect or watcher.

## CSS transitions

Toggle a class and let CSS animate it. `classToggle()` from `lume-js/handlers` does this without any code of your own:

```html
<nav id="menu" data-class-open="menuOpen">…</nav>
```

```js
import { classToggle } from 'lume-js/handlers';

bindDom(document.body, app, { handlers: [classToggle('open')] });
```

```css
#menu {
  transform: translateX(-100%);
  transition: transform 0.3s;
}
#menu.open {
  transform: none;
}

@media (prefers-reduced-motion: reduce) {
  #menu { transition: none; }
}
```

Set `app.menuOpen = true` and the menu slides in.

## Animation libraries

Call the library from `watch()` when one key drives the animation. Here with the Web Animations API, built into browsers:

```js
import { watch } from 'lume-js/addons';

const box = document.querySelector('.box');

let from = app.x;

watch(app, 'x', x => {
  box.animate(
    [{ transform: `translateX(${from}px)` }, { transform: `translateX(${x}px)` }],
    { duration: 300, easing: 'ease-out', fill: 'forwards' },
  );
  from = x;
});
```

Libraries such as GSAP work the same way: call them inside the callback.

---

<!-- lume:nav -->
**← Previous: [Routing](routing.md)** | **Next: [Testing](testing.md) →**
<!-- /lume:nav -->
