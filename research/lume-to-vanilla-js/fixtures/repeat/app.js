import { state, batch } from 'lume-js';
import { repeat } from 'lume-js/addons';

export function mount(root) {
  const ui = state({ rows: [
    { id: 'a', name: 'Alpha' }, { id: 'b', name: 'Beta' },
    { id: 'c', name: 'Gamma' }, { id: 'd', name: '<Delta> & data' },
  ] });
  const stop = repeat(root.querySelector('#people'), ui, 'rows', {
    key: row => row.id, template: true, preserveFocus: null, preserveScroll: null
  });
  const reverse = root.querySelector('#reverse');
  const onReverse = () => { ui.rows = [...ui.rows].reverse(); };
  reverse.addEventListener('click', onReverse);
  const remove = root.querySelector('#remove');
  const onRemove = () => { ui.rows = ui.rows.filter(row => row.id !== 'b'); };
  remove.addEventListener('click', onRemove);
  const append = root.querySelector('#append');
  const onAppend = () => { ui.rows = [...ui.rows, { id: 'e', name: 'Epsilon' }]; };
  append.addEventListener('click', onAppend);
  const duplicate = root.querySelector('#duplicate');
  const onDuplicate = () => { ui.rows = [...ui.rows, { id: 'e', name: 'Other Epsilon' }]; };
  duplicate.addEventListener('click', onDuplicate);
  const update = root.querySelector('#update');
  const onUpdate = () => { ui.rows = ui.rows.map(row => row.id === 'a' ? { ...row, name: 'Alpha updated' } : row); };
  update.addEventListener('click', onUpdate);
  const reset = root.querySelector('#reset');
  const onReset = () => { ui.rows = [{ id: 'b', name: 'Beta' }, { id: 'a', name: 'Alpha' }, { id: 'c', name: 'Gamma' }]; };
  reset.addEventListener('click', onReset);
  const swap = root.querySelector('#swap');
  const onSwap = () => { batch(() => { ui.rows = [...ui.rows].reverse(); ui.rows = [...ui.rows].reverse(); }); };
  swap.addEventListener('click', onSwap);
  const empty = root.querySelector('#empty');
  const onEmpty = () => { ui.rows = []; };
  empty.addEventListener('click', onEmpty);
  return () => {
    reverse.removeEventListener('click', onReverse);
    remove.removeEventListener('click', onRemove);
    append.removeEventListener('click', onAppend);
    duplicate.removeEventListener('click', onDuplicate);
    update.removeEventListener('click', onUpdate);
    reset.removeEventListener('click', onReset);
    swap.removeEventListener('click', onSwap);
    empty.removeEventListener('click', onEmpty);
    stop();
  };
}
