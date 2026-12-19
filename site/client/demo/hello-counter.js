import { state, bindDom, effect } from 'lume-js';

const store = state({ name: 'World', count: 0, parity: 'even' });

// parity is derived from count. computed() in lume-js/addons does this for you.
effect(() => {
  store.parity = store.count % 2 === 0 ? 'even' : 'odd';
});

const inc = document.querySelector('#inc');
const dec = document.querySelector('#dec');
inc.addEventListener('click', () => store.count++);
dec.addEventListener('click', () => store.count--);

bindDom(document.querySelector('.hello'), store);
