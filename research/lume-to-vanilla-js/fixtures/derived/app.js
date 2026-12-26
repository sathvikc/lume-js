import { state, bindDom, batch } from 'lume-js';
import { computed } from 'lume-js/addons';
import { show } from 'lume-js/handlers';

export function mount(root) {
  const ui = state({ qty: 2, unit: 3, discount: 1, divisor: 0,
    subtotal: -100, fee: -100, payable: -100, positive: false,
    hasQty: false, ratio: null, memo: undefined, mirror: 'placeholder',
    last: '', after: '', inverse: '' });
  const subtotal = computed(() => ui.qty * ui.unit);
  subtotal.subscribe(value => { ui.subtotal = value; });
  const fee = computed(() => ui.subtotal % 4);
  fee.subscribe(value => { ui.fee = value; });
  const payable = computed(() => ui.subtotal + ui.fee - ui.discount);
  payable.subscribe(value => { ui.payable = value; });
  const positive = computed(() => ui.payable > 0);
  positive.subscribe(value => { ui.positive = value; });
  const hasQty = computed(() => ui.qty > 0);
  hasQty.subscribe(value => { ui.hasQty = value; });
  const ratio = computed(() => ui.qty / ui.divisor);
  ratio.subscribe(value => { ui.ratio = value; });
  const memo = computed(() => { return ui.memo; });
  memo.subscribe(value => { ui.mirror = value; });
  const unbind = bindDom(root, ui, { immediate: true, handlers: [show] });

  const step = root.querySelector('#step');
  const reverse = root.querySelector('#reverse');
  const apply = root.querySelector('#batch');
  const capture = root.querySelector('#capture');
  const restore = root.querySelector('#restore');
  const same = root.querySelector('#same');
  const zero = root.querySelector('#zero');
  const negative = root.querySelector('#negative');
  const positiveZero = root.querySelector('#positiveZero');
  const captureRatio = root.querySelector('#captureRatio');
  const setMemo = root.querySelector('#memo');
  const clearMemo = root.querySelector('#clearMemo');

  const stepQty = () => { ui.qty++; ui.discount = ui.discount + 1; ui.last = payable.value; };
  const reverseQty = () => { ui.discount = ui.discount + 2; ui.qty++; ui.last = payable.value; };
  const applyBatch = () => {
    batch(() => { ui.qty = ui.qty + 2; ui.unit = ui.unit + 1; ui.last = payable.value; });
    ui.after = payable.value;
  };
  const captureCache = () => { ui.last = payable.value; };
  const restoreQty = () => { ui.qty++; ui.qty--; };
  const sameQty = () => { ui.qty = ui.qty; };
  const zeroQty = () => { batch(() => { ui.qty = 0; ui.divisor = 0; }); };
  const negativeQty = () => { ui.qty = -0; ui.divisor = 1; };
  const positiveQty = () => { ui.qty = 0; };
  const readInverse = () => { ui.inverse = 1 / ratio.value; };
  const memoText = () => { ui.memo = '<memo> & data'; };
  const memoClear = () => { ui.memo = undefined; };

  step.addEventListener('click', stepQty);
  reverse.addEventListener('click', reverseQty);
  apply.addEventListener('click', applyBatch);
  capture.addEventListener('click', captureCache);
  restore.addEventListener('click', restoreQty);
  same.addEventListener('click', sameQty);
  zero.addEventListener('click', zeroQty);
  negative.addEventListener('click', negativeQty);
  positiveZero.addEventListener('click', positiveQty);
  captureRatio.addEventListener('click', readInverse);
  setMemo.addEventListener('click', memoText);
  clearMemo.addEventListener('click', memoClear);
  return () => {
    step.removeEventListener('click', stepQty);
    reverse.removeEventListener('click', reverseQty);
    apply.removeEventListener('click', applyBatch);
    capture.removeEventListener('click', captureCache);
    restore.removeEventListener('click', restoreQty);
    same.removeEventListener('click', sameQty);
    zero.removeEventListener('click', zeroQty);
    negative.removeEventListener('click', negativeQty);
    positiveZero.removeEventListener('click', positiveQty);
    captureRatio.removeEventListener('click', readInverse);
    setMemo.removeEventListener('click', memoText);
    clearMemo.removeEventListener('click', memoClear);
    unbind();
    memo.dispose();
    ratio.dispose();
    hasQty.dispose();
    positive.dispose();
    payable.dispose();
    fee.dispose();
    subtotal.dispose();
  };
}
