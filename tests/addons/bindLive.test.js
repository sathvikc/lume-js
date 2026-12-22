import { describe, it, expect, vi } from 'vitest';
import { state } from 'src/core/state.js';
import { bindLive } from 'src/addons/bindLive.js';
import { show } from 'src/handlers/index.js';
import { repeat } from 'src/addons/repeat.js';

// MutationObserver callbacks and state flushes both run as microtasks;
// a macrotask boundary lets both settle.
const tick = () => new Promise(r => setTimeout(r, 0));

function setupDOM(html) {
  document.body.innerHTML = `<div id="root">${html}</div>`;
  return document.getElementById('root');
}

/** Count live $subscribe callbacks on store.key by spying on $subscribe. */
function trackSubscriptions(store) {
  const live = new Map();
  const original = store.$subscribe;
  vi.spyOn(store, '$subscribe').mockImplementation((key, fn) => {
    live.set(key, (live.get(key) || 0) + 1);
    const unsub = original(key, fn);
    return () => { live.set(key, live.get(key) - 1); unsub(); };
  });
  return key => live.get(key) || 0;
}

describe('bindLive', () => {
  it('validates root and store', () => {
    expect(() => bindLive(null, state({}))).toThrow('bindLive() requires a valid HTMLElement as root');
    expect(() => bindLive(document.body, null)).toThrow('bindLive() requires a reactive state object');
  });

  it('binds elements already present, like bindDom', async () => {
    const root = setupDOM(`<span data-bind="count"></span><input data-bind="name">`);
    const store = state({ count: 1, name: 'Ann' });
    const stop = bindLive(root, store);

    expect(root.querySelector('span').textContent).toBe('1');
    const input = root.querySelector('input');
    expect(input.value).toBe('Ann');
    input.value = 'Bo';
    input.dispatchEvent(new Event('input', { bubbles: true }));
    expect(store.name).toBe('Bo');
    stop();
  });

  it('never binds the root element itself', () => {
    document.body.innerHTML = `<div id="root" data-bind="count"><span data-bind="count"></span></div>`;
    const root = document.getElementById('root');
    const stop = bindLive(root, state({ count: 7 }));
    expect(root.querySelector('span').textContent).toBe('7');
    expect(root.firstChild.nodeName).toBe('SPAN');
    stop();
  });

  it('binds swapped-in HTML to the current values', async () => {
    const root = setupDOM(`<div id="slot"></div>`);
    const store = state({ count: 3 });
    const stop = bindLive(root, store);

    store.count = 4;
    root.querySelector('#slot').innerHTML = `<p><b data-bind="count"></b></p>`;
    await tick();
    const b = root.querySelector('b');
    expect(b.textContent).toBe('4');

    store.count = 5;
    await tick();
    expect(b.textContent).toBe('5');
    stop();
  });

  it('binds the inserted element itself, not only its children', async () => {
    const root = setupDOM('');
    const store = state({ hidden: true, name: 'x' });
    const stop = bindLive(root, store);

    const input = document.createElement('input');
    input.setAttribute('data-bind', 'name');
    input.setAttribute('data-hidden', 'hidden');
    root.appendChild(input);
    await tick();

    expect(input.value).toBe('x');
    expect(input.hidden).toBe(true);
    input.value = 'typed';
    input.dispatchEvent(new Event('input', { bubbles: true }));
    expect(store.name).toBe('typed');
    stop();
  });

  it('cleans up the bindings of removed elements', async () => {
    const root = setupDOM(`<header><span data-bind="count"></span><i data-hidden="count"></i></header>`);
    const store = state({ count: 1 });
    const live = trackSubscriptions(store);
    const stop = bindLive(root, store);
    expect(live('count')).toBe(2);

    const header = root.querySelector('header');
    const span = header.querySelector('span');
    header.remove();
    await tick();
    expect(live('count')).toBe(0);

    store.count = 2;
    await tick();
    expect(span.textContent).toBe('1');
    stop();
  });

  it('removed inputs no longer write to the store', async () => {
    const root = setupDOM(`<input data-bind="name">`);
    const store = state({ name: 'a' });
    const stop = bindLive(root, store);
    const input = root.querySelector('input');
    input.remove();
    await tick();
    expect(store.name).toBe('a');
    input.value = 'b';
    input.dispatchEvent(new Event('input', { bubbles: true }));
    expect(store.name).toBe('a');
    stop();
  });

  it('handles repeated swaps of the same region without leaking', async () => {
    const root = setupDOM(`<div id="cart"></div>`);
    const store = state({ count: 0 });
    const live = trackSubscriptions(store);
    const stop = bindLive(root, store);
    const cart = root.querySelector('#cart');

    for (let i = 1; i <= 5; i++) {
      store.count = i;
      cart.innerHTML = `<span data-bind="count"></span>`;
      await tick();
      expect(cart.querySelector('span').textContent).toBe(String(i));
      expect(live('count')).toBe(1);
    }
    stop();
    expect(live('count')).toBe(0);
  });

  it('binds nested swaps: content swapped into swapped-in content', async () => {
    const root = setupDOM('');
    const store = state({ a: 'A', b: 'B' });
    const live = trackSubscriptions(store);
    const stop = bindLive(root, store);

    root.innerHTML = `<section><span data-bind="a"></span><div class="inner"></div></section>`;
    await tick();
    root.querySelector('.inner').innerHTML = `<em data-bind="b"></em>`;
    await tick();
    expect(root.querySelector('span').textContent).toBe('A');
    expect(root.querySelector('em').textContent).toBe('B');

    root.querySelector('section').remove();
    await tick();
    expect(live('a')).toBe(0);
    expect(live('b')).toBe(0);
    stop();
  });

  it('binds an element and its later children exactly once in the same tick', async () => {
    const root = setupDOM('');
    const store = state({ n: 1 });
    const live = trackSubscriptions(store);
    const stop = bindLive(root, store);

    const box = document.createElement('div');
    root.appendChild(box);
    box.innerHTML = `<span data-bind="n"></span>`; // child added after the parent, same tick
    await tick();
    expect(live('n')).toBe(1);
    stop();
  });

  it('rebinds a node that is removed and added back', async () => {
    const root = setupDOM(`<span data-bind="n"></span>`);
    const store = state({ n: 1 });
    const live = trackSubscriptions(store);
    const stop = bindLive(root, store);
    const span = root.querySelector('span');

    span.remove();
    await tick();
    expect(live('n')).toBe(0);

    store.n = 2;
    root.appendChild(span);
    await tick();
    expect(span.textContent).toBe('2');
    expect(live('n')).toBe(1);
    stop();
  });

  it('keeps bindings of a node moved within the root (no churn)', async () => {
    const root = setupDOM(`<ul><li data-bind="a"></li><li data-bind="b"></li></ul>`);
    const store = state({ a: 'A', b: 'B' });
    const stop = bindLive(root, store);
    const spy = vi.spyOn(store, '$subscribe');
    const ul = root.querySelector('ul');

    ul.insertBefore(ul.lastElementChild, ul.firstElementChild); // move b before a
    await tick();
    expect(spy).not.toHaveBeenCalled();
    store.b = 'B2';
    await tick();
    expect(ul.firstElementChild.textContent).toBe('B2');
    stop();
  });

  it('ignores a node added and removed before the observer runs', async () => {
    const root = setupDOM('');
    const store = state({ n: 1 });
    const live = trackSubscriptions(store);
    const stop = bindLive(root, store);
    const span = document.createElement('span');
    span.setAttribute('data-bind', 'n');
    root.appendChild(span);
    span.remove();
    await tick();
    expect(live('n')).toBe(0);
    expect(span.textContent).toBe('');
    stop();
  });

  it('cleans up an element moved out of the root', async () => {
    const root = setupDOM(`<span data-bind="n"></span>`);
    const outside = document.createElement('div');
    document.body.appendChild(outside);
    const store = state({ n: 1 });
    const live = trackSubscriptions(store);
    const stop = bindLive(root, store);

    outside.appendChild(root.querySelector('span'));
    await tick();
    expect(live('n')).toBe(0);
    stop();
  });

  it('rebinds when a binding attribute changes (morph swaps)', async () => {
    const root = setupDOM(`<span data-bind="a"></span>`);
    const store = state({ a: 'A', b: 'B' });
    const live = trackSubscriptions(store);
    const stop = bindLive(root, store);
    const span = root.querySelector('span');

    span.setAttribute('data-bind', 'b');
    await tick();
    expect(span.textContent).toBe('B');
    expect(live('a')).toBe(0);
    expect(live('b')).toBe(1);

    span.removeAttribute('data-bind');
    await tick();
    expect(live('b')).toBe(0);

    const plain = document.createElement('i');
    root.appendChild(plain);
    await tick();
    plain.setAttribute('data-hidden', 'b');
    await tick();
    expect(plain.hidden).toBe(true);
    stop();
  });

  it('ignores attribute changes on the root and unrelated attributes', async () => {
    const root = setupDOM(`<span data-bind="a" class="x"></span>`);
    const store = state({ a: 'A' });
    const stop = bindLive(root, store);
    const spy = vi.spyOn(store, '$subscribe');

    root.setAttribute('data-bind', 'a');
    root.querySelector('span').className = 'y';
    await tick();
    expect(spy).not.toHaveBeenCalled();
    expect(root.firstChild.nodeName).toBe('SPAN');
    stop();
  });

  it('respects data-bind-scope for swapped-in regions', async () => {
    const root = setupDOM('');
    const store = state({ open: false, query: 'outer' });
    const stop = bindLive(root, store);

    root.innerHTML = `<div data-bind-scope data-hidden="open"><input data-bind="query"></div>`;
    await tick();
    const widget = root.firstElementChild;
    expect(widget.hidden).toBe(false); // the scope element's own attribute binds
    expect(widget.querySelector('input').value).toBe(''); // inside belongs to another store

    widget.insertAdjacentHTML('beforeend', '<span data-bind="query"></span>');
    await tick();
    expect(widget.querySelector('span').textContent).toBe('');
    stop();
  });

  it('applies custom handlers to swapped-in elements', async () => {
    const root = setupDOM('');
    const store = state({ visible: false });
    const stop = bindLive(root, store, { handlers: [show] });
    root.innerHTML = `<p data-show="visible">hi</p>`;
    await tick();
    expect(root.firstElementChild.hidden).toBe(true);
    stop();
  });

  it('ignores text nodes', async () => {
    const root = setupDOM('');
    const stop = bindLive(root, state({ n: 1 }));
    root.appendChild(document.createTextNode('hello'));
    await tick();
    root.firstChild.remove();
    await tick();
    expect(root.textContent).toBe('');
    stop();
  });

  it('stop() disconnects and removes every binding', async () => {
    const root = setupDOM(`<span data-bind="n"></span><input data-bind="n">`);
    const store = state({ n: 1 });
    const live = trackSubscriptions(store);
    const stop = bindLive(root, store);
    expect(live('n')).toBe(2);
    stop();
    expect(live('n')).toBe(0);

    root.insertAdjacentHTML('beforeend', '<b data-bind="n"></b>');
    await tick();
    expect(root.querySelector('b').textContent).toBe('');
    const input = root.querySelector('input');
    input.value = '9';
    input.dispatchEvent(new Event('input', { bubbles: true }));
    expect(store.n).toBe(1);
  });

  it('waits for DOMContentLoaded while the document is loading', async () => {
    const root = setupDOM(`<span data-bind="n"></span>`);
    const readyState = vi.spyOn(document, 'readyState', 'get').mockReturnValue('loading');
    const store = state({ n: 1 });
    const stop = bindLive(root, store);
    expect(root.firstChild.textContent).toBe('');

    readyState.mockReturnValue('interactive');
    document.dispatchEvent(new Event('DOMContentLoaded'));
    expect(root.firstChild.textContent).toBe('1');
    stop();
  });

  it('stop() before DOMContentLoaded cancels the start; immediate binds now', () => {
    const root = setupDOM(`<span data-bind="n"></span>`);
    vi.spyOn(document, 'readyState', 'get').mockReturnValue('loading');
    const store = state({ n: 1 });

    bindLive(root, store)();
    document.dispatchEvent(new Event('DOMContentLoaded'));
    expect(root.firstChild.textContent).toBe('');

    const stop = bindLive(root, store, { immediate: true });
    expect(root.firstChild.textContent).toBe('1');
    stop();
  });

  it('leaves repeat() template rows bound to their items', async () => {
    const root = setupDOM('<ul id="list"><template><li><b data-bind="name"></b></li></template></ul>');
    const store = state({ name: 'store', people: [{ id: 1, name: 'Ada' }] });
    const stop = bindLive(root, store, { immediate: true });
    const stopList = repeat('#list', store, 'people', { key: p => p.id, template: true });
    store.people = [{ id: 1, name: 'Ada' }, { id: 2, name: 'Grace' }];
    await tick();
    expect([...root.querySelectorAll('b')].map(b => b.textContent)).toEqual(['Ada', 'Grace']);
    store.name = 'changed';
    await tick();
    expect([...root.querySelectorAll('b')].map(b => b.textContent)).toEqual(['Ada', 'Grace']);
    stopList();
    stop();
  });

  it('keeps the text node when it updates a bound value', async () => {
    const root = setupDOM('<b data-bind="count"></b>');
    const store = state({ count: 1 });
    const stop = bindLive(root, store, { immediate: true });
    const node = root.querySelector('b').firstChild;
    store.count = 2;
    await tick();
    expect(root.querySelector('b').firstChild).toBe(node);
    expect(root.querySelector('b').textContent).toBe('2');
    stop();
  });
  describe('the input a binding writes to follows the current attribute', () => {
    const type = (el, v) => {
      el.value = v;
      el.dispatchEvent(new Event('input', { bubbles: true }));
    };

    it('writes the new key after data-bind changes on the same store', async () => {
      const root = setupDOM(`<input data-bind="billing">`);
      const store = state({ billing: 'A', shipping: 'B' });
      const stop = bindLive(root, store);
      const input = root.querySelector('input');

      input.setAttribute('data-bind', 'shipping');
      await tick();
      expect(input.value).toBe('B');
      type(input, 'edit');
      expect(store.billing).toBe('A');
      expect(store.shipping).toBe('edit');
      stop();
    });

    it('stops writing once data-bind is removed or emptied', async () => {
      const root = setupDOM(`<input data-bind="a">`);
      const store = state({ a: 'A' });
      const stop = bindLive(root, store);
      const input = root.querySelector('input');

      input.setAttribute('data-bind', '');
      await tick();
      type(input, 'x');
      expect(store.a).toBe('A');

      input.setAttribute('data-bind', 'a');
      await tick();
      input.removeAttribute('data-bind');
      await tick();
      type(input, 'y');
      expect(store.a).toBe('A');
      stop();
    });

    it('follows sibling keys of one nested store and repeated swaps', async () => {
      const root = setupDOM(`<input data-bind="user.first">`);
      const user = state({ first: 'Ann', last: 'Lee' });
      const store = state({ user });
      const stop = bindLive(root, store);
      const input = root.querySelector('input');

      for (const [path, key] of [['user.last', 'last'], ['user.first', 'first'], ['user.last', 'last']]) {
        input.setAttribute('data-bind', path);
        await tick();
        type(input, `to-${key}`);
        expect(user[key]).toBe(`to-${key}`);
      }
      expect(user.first).toBe('to-first');
      stop();
    });

    it('keeps following a replaced intermediate after a rename', async () => {
      const root = setupDOM(`<input data-bind="user.first">`);
      const store = state({ user: state({ first: 'Ann', last: 'Lee' }) });
      const stop = bindLive(root, store);
      const input = root.querySelector('input');

      input.setAttribute('data-bind', 'user.last');
      await tick();
      const next = state({ first: 'Bo', last: 'Ng' });
      store.user = next;
      await tick();
      expect(input.value).toBe('Ng');
      type(input, 'Ma');
      expect(next.last).toBe('Ma');
      expect(next.first).toBe('Bo');

      store.user = null;
      await tick();
      type(input, 'gone');
      expect(next.last).toBe('Ma');
      stop();
    });

    it('a node removed and added back writes to its current key', async () => {
      const root = setupDOM(`<input data-bind="a">`);
      const store = state({ a: 'A', b: 'B' });
      const stop = bindLive(root, store);
      const input = root.querySelector('input');

      input.remove();
      await tick();
      type(input, 'detached');
      expect(store.a).toBe('A');
      input.setAttribute('data-bind', 'b');
      root.appendChild(input);
      await tick();
      type(input, 'new');
      expect(store).toMatchObject({ a: 'A', b: 'new' });
      stop();
    });
  });

  describe('moves across a data-bind-scope boundary', () => {
    const type = (el, v) => {
      el.value = v;
      el.dispatchEvent(new Event('input', { bubbles: true }));
    };
    const setup = () => {
      const root = setupDOM(`<label><input data-bind="q"></label><section data-bind-scope><b data-bind="q"></b></section>`);
      const outer = state({ q: 'outer' });
      const inner = state({ q: 'inner' });
      const scope = root.querySelector('section');
      const stops = [bindLive(root, outer), bindLive(scope, inner)];
      return { root, outer, inner, scope, stop: () => stops.forEach(s => s()) };
    };

    it('an input moved into a nested scope writes only to the inner store', async () => {
      const { root, outer, inner, scope, stop } = setup();
      const input = root.querySelector('input');
      scope.appendChild(input);
      await tick();

      expect(input.value).toBe('inner');
      type(input, 'typed');
      expect(inner.q).toBe('typed');
      expect(outer.q).toBe('outer');
      outer.q = 'outer2';
      await tick();
      expect(input.value).toBe('typed');
      stop();
    });

    it('the same holds for a wrapper moved in with the input inside it', async () => {
      const { root, outer, inner, scope, stop } = setup();
      const label = root.querySelector('label');
      scope.appendChild(label);
      await tick();

      type(label.querySelector('input'), 'typed');
      expect(inner.q).toBe('typed');
      expect(outer.q).toBe('outer');
      stop();
    });

    it('an element moved out of a nested scope binds to the outer store only', async () => {
      const { root, outer, inner, stop } = setup();
      const b = root.querySelector('b');
      root.appendChild(b);
      await tick();

      expect(b.textContent).toBe('outer');
      inner.q = 'inner2';
      await tick();
      expect(b.textContent).toBe('outer');
      stop();
    });
  });
});
