import { state, bindDom, effect } from 'lume-js';
import { repeat } from 'lume-js/addons';
import { show } from 'lume-js/handlers';

const people = [
  { id: 1, name: 'Ada', role: 'Engineer' },
  { id: 2, name: 'Grace', role: 'Engineer' },
  { id: 3, name: 'Linus', role: 'Designer' },
  { id: 4, name: 'Margaret', role: 'Product' },
  { id: 5, name: 'Alan', role: 'Research' },
  { id: 6, name: 'Katherine', role: 'Research' },
];
const team = state({ query: '', shown: people, count: 6, none: false });

// Runs again whenever query changes.
effect(() => {
  const q = team.query.trim().toLowerCase();
  const shown = people.filter(p =>
    `${p.name} ${p.role}`.toLowerCase().includes(q));
  team.shown = shown;
  team.count = shown.length;
  team.none = shown.length === 0;
});

bindDom(document.querySelector('.team'), team, { handlers: [show] });
repeat('.team-list', team, 'shown', { key: p => p.id, template: true });
