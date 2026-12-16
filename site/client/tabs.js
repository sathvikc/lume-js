/**
 * Tab groups marked up by tabs() in site/templates/components.js. Each group
 * gets its own small store: one boolean per tab, which drives the panel's
 * data-show and the tab's aria-selected, and a tabindex so only the selected
 * tab is in the Tab order. Arrow keys, Home and End move between tabs.
 */

import { state, bindDom, effect } from 'lume-js';
import { show, ariaAttr, stringAttr, on } from 'lume-js/handlers';

const handlers = [show, ariaAttr('selected'), stringAttr('tabindex'), on('click', 'keydown')];

for (const group of document.querySelectorAll('[data-tabs]')) {
  const buttons = [...group.querySelectorAll('[role="tab"]')];
  const names = buttons.map(b => b.dataset.tab);
  // Every key the markup binds exists before bindDom() runs.
  const initial = { current: names[0] };
  for (const name of names) {
    initial[name] = name === names[0];
    initial[`${name}Tabindex`] = name === names[0] ? '0' : '-1';
  }
  const store = state({
    ...initial,
    pick(event) {
      store.current = event.currentTarget.dataset.tab;
    },
    move(event) {
      const i = names.indexOf(store.current);
      const next = {
        ArrowRight: (i + 1) % names.length,
        ArrowLeft: (i - 1 + names.length) % names.length,
        Home: 0,
        End: names.length - 1,
      }[event.key];
      if (next === undefined) return;
      event.preventDefault();
      store.current = names[next];
      buttons[next].focus();
    },
  });
  effect(() => {
    for (const name of names) {
      store[name] = store.current === name;
      store[`${name}Tabindex`] = store.current === name ? '0' : '-1';
    }
  });
  bindDom(group, store, { handlers });
}
