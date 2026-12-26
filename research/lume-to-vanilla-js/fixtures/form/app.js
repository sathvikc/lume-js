import { state, bindDom, batch } from 'lume-js';

export function mount(root) {
  const ui = state({ query: 'Ready', amount: 0, archived: false, period: 'week', notes: '', requiredAmount: true, locked: false });
  const unbind = bindDom(root, ui, { immediate: true });
  const preset = root.querySelector('#preset');
  const branch = root.querySelector('#branch');
  const clear = root.querySelector('#clear');
  const apply = () => {
    batch(() => {
      ui.query = '<report> & ready';
      ui.amount = 7.5;
      ui.archived = true;
      ui.period = 'month';
      ui.notes = 'Line one\nLine two';
      ui.requiredAmount = true;
      ui.locked = true;
    });
  };
  const choose = () => {
    batch(() => {
      if (ui.archived) {
        ui.notes = 'Archive included: ' + ui.query;
        ui.requiredAmount = false;
        ui.locked = true;
      } else {
        ui.notes = 'Current: ' + ui.query;
        ui.requiredAmount = true;
        ui.locked = false;
      }
    });
  };
  const reset = () => {
    batch(() => {
      ui.query = '';
      ui.amount = null;
      ui.archived = false;
      ui.period = '';
      ui.notes = null;
      ui.requiredAmount = true;
      ui.locked = false;
    });
  };
  preset.addEventListener('click', apply);
  branch.addEventListener('click', choose);
  clear.addEventListener('click', reset);
  return () => {
    preset.removeEventListener('click', apply);
    branch.removeEventListener('click', choose);
    clear.removeEventListener('click', reset);
    unbind();
  };
}
