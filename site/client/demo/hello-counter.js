import { state, bindDom } from 'lume-js';
import { computed } from 'lume-js/addons';
import { on } from 'lume-js/handlers';

const store = state({
  name: 'World',
  count: 0,
  inc: () => store.count++,
  dec: () => store.count--,
});

const parity = computed(() => store.count % 2 === 0 ? 'even' : 'odd');
parity.subscribe(value => { store.parity = value; });

bindDom(document.querySelector('.hello'), store, {
  handlers: [on('click')],
});
