import { state, bindDom, effect } from 'lume-js';
import { show } from 'lume-js/handlers';

const bill = state({
  bill: 84, people: 3, tip: true, share: '', error: false,
});

effect(() => {
  const total = bill.bill * (bill.tip ? 1.15 : 1);
  const error = !(total >= 0) || !(bill.people >= 1);
  bill.error = error;
  bill.share = error ? '' : (total / bill.people).toFixed(2);
});

bindDom(document.querySelector('.bill'), bill, { handlers: [show] });
