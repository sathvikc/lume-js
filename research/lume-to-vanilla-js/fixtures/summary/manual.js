import { text, attribute, writes } from '../manual-tools.js';

export function mount(root) {
  const node = id => root.querySelector('#' + id);
  const count = node('count'), amount = node('amount'), label = node('label'), mirror = node('mirror');
  const details = node('details'), toggle = node('toggle'), clear = node('clear');
  const v = { count: 0, amount: 0, label: 'Ready', open: false, buttonLabel: 'Show details', empty: true };
  const effects = {
    count: () => text(count, v.count),
    amount: () => text(amount, v.amount),
    label: () => { text(label, v.label); text(mirror, v.label); },
    open: () => {
      details.hidden = !v.open;
      toggle.setAttribute('aria-expanded', String(v.open));
      toggle.classList.toggle('active', v.open);
    },
    buttonLabel: () => attribute(toggle, 'aria-label', v.buttonLabel),
    empty: () => { clear.disabled = v.empty; }
  };
  for (const render of Object.values(effects)) render();
  const writer = writes(v, effects);
  const set = writer.change;
  const addRows = () => {
    set('count', v.count + 1); set('count', v.count + 1);
    set('amount', v.amount + 12.5); set('empty', false);
  };
  const addLabel = () => set('label', '<b>' + v.count + ' & entries</b>');
  const apply = () => writer.together(() => {
    set('amount', v.amount + 2.5); set('label', 'Applied ' + v.amount); set('empty', false);
  });
  const toggleDetails = () => {
    set('open', !v.open); set('buttonLabel', v.open ? 'Hide details' : 'Show details');
  };
  const clearRows = () => writer.together(() => {
    set('count', 0); set('amount', 0); set('empty', true); set('label', '');
  });
  const listeners = [[node('add'), addRows], [node('add'), addLabel], [node('apply'), apply],
    [toggle, toggleDetails], [clear, clearRows]];
  for (const [el, fn] of listeners) el.addEventListener('click', fn);
  return () => {
    for (const [el, fn] of listeners) el.removeEventListener('click', fn);
    writer.stop();
  };
}
