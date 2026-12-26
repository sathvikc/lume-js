import { text, attribute, writes } from '../manual-tools.js';

export function mount(root) {
  const node = id => root.querySelector('#' + id);
  const message = node('message'), attempts = node('attempts'), dismiss = node('dismiss');
  const v = { message: 'Waiting', closed: false, warning: false, tip: null, attempts: 0 };
  text(message, v.message);
  message.hidden = v.closed;
  message.classList.toggle('warning', v.warning);
  attribute(message, 'title', v.tip);
  text(attempts, v.attempts);
  dismiss.setAttribute('aria-pressed', String(v.closed));
  const writer = writes(v, {
    message: () => text(message, v.message),
    closed: () => { message.hidden = v.closed; dismiss.setAttribute('aria-pressed', String(v.closed)); },
    warning: () => message.classList.toggle('warning', v.warning),
    tip: () => attribute(message, 'title', v.tip),
    attempts: () => text(attempts, v.attempts)
  });
  const set = writer.change;
  const retry = () => {
    set('attempts', Number(v.attempts) + 1);
    if (v.attempts < 3) {
      set('message', '<pending> & retry ' + v.attempts);
      set('warning', true); set('tip', 'Retry available');
    } else {
      set('message', 'Connected'); set('warning', false); set('tip', null);
    }
    set('closed', false);
  };
  const close = () => writer.together(() => { set('closed', !v.closed); set('message', null); });
  const same = () => { set('message', v.message); set('attempts', v.attempts); };
  const listeners = [[node('retry'), retry], [dismiss, close], [node('same'), same],
    [node('zero'), () => set('attempts', -0)], [node('nan'), () => set('attempts', NaN)]];
  for (const [el, fn] of listeners) el.addEventListener('click', fn);
  return () => {
    for (const [el, fn] of listeners) el.removeEventListener('click', fn);
    writer.stop();
  };
}
