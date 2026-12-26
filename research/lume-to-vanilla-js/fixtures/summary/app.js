import { state, bindDom, batch } from 'lume-js';
import { show, classToggle, stringAttr } from 'lume-js/handlers';

export function mount(root) {
  const ui = state({ count: 0, amount: 0, label: 'Ready', open: false, buttonLabel: 'Show details', empty: true });
  const unbind = bindDom(root, ui, { immediate: true, handlers: [show, classToggle('active'), stringAttr('aria-label')] });
  const add = root.querySelector('#add');
  const apply = root.querySelector('#apply');
  const toggle = root.querySelector('#toggle');
  const clear = root.querySelector('#clear');
  const addRows = () => {
    ui.count++;
    ui.count++;
    ui.amount = ui.amount + 12.5;
    ui.empty = false;
  };
  const addLabel = () => {
    ui.label = '<b>' + ui.count + ' & entries</b>';
  };
  const applyBatch = () => {
    batch(() => {
      ui.amount = ui.amount + 2.5;
      ui.label = 'Applied ' + ui.amount;
      ui.empty = false;
    });
  };
  const toggleDetails = () => {
    ui.open = !ui.open;
    ui.buttonLabel = ui.open ? 'Hide details' : 'Show details';
  };
  const clearRows = () => {
    batch(() => {
      ui.count = 0;
      ui.amount = 0;
      ui.empty = true;
      ui.label = '';
    });
  };
  add.addEventListener('click', addRows);
  add.addEventListener('click', addLabel);
  apply.addEventListener('click', applyBatch);
  toggle.addEventListener('click', toggleDetails);
  clear.addEventListener('click', clearRows);
  return () => {
    add.removeEventListener('click', addRows);
    add.removeEventListener('click', addLabel);
    apply.removeEventListener('click', applyBatch);
    toggle.removeEventListener('click', toggleDetails);
    clear.removeEventListener('click', clearRows);
    unbind();
  };
}
