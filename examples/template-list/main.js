import { state, bindDom } from 'lume-js';
import { repeat } from 'lume-js/addons';

let nextId = 4;

const store = state({
  people: [
    { id: 1, name: 'Ada',   address: { city: 'London' } },
    { id: 2, name: 'Grace', address: { city: 'New York' } },
    { id: 3, name: 'Edsger', address: { city: 'Rotterdam' } },
  ],
  newName: '',
  newCity: '',
  selected: null,
});

bindDom(document.body, store);

// Mirror repeat()'s selected row on its button for assistive technology.
const peopleButtons = new Map();
let selectedButton;
store.$subscribe('selected', id => {
  selectedButton?.setAttribute('aria-pressed', 'false');
  selectedButton = peopleButtons.get(id);
  selectedButton?.setAttribute('aria-pressed', 'true');
});

// The entire list: structure comes from the <template>, data from each item.
repeat('#people', store, 'people', {
  key: p => p.id,
  template: true,
  // Moves the 'selected' class between two rows when store.selected changes
  select: { key: 'selected' },
  // create is only needed for behavior (select, remove) — not structure
  create: (p, el) => {
    el.addEventListener('click', () => { store.selected = p.id; });
    const person = el.querySelector('.person');
    const remove = el.querySelector('.remove');
    remove.addEventListener('click', (e) => {
      e.stopPropagation();
      const next = (el.nextElementSibling || el.previousElementSibling)?.querySelector('.person');
      store.people = store.people.filter(x => x.id !== p.id);
      (next || document.getElementById('add')).focus();
    });
    remove.setAttribute('aria-label', `Remove ${p.name}`);
    peopleButtons.set(p.id, person);
    return () => peopleButtons.delete(p.id);
  },
});

document.getElementById('add').addEventListener('click', () => {
  if (!store.newName.trim()) return;
  store.people = [
    ...store.people,
    { id: nextId++, name: store.newName.trim(), address: { city: store.newCity.trim() || '—' } },
  ];
  store.newName = '';
  store.newCity = '';
});

document.getElementById('shuffle').addEventListener('click', () => {
  store.people = [...store.people].sort(() => Math.random() - 0.5);
});
