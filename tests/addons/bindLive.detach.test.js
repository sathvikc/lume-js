import { afterEach, describe, expect, it, vi } from 'vitest';
import { state, bindDom } from 'src/index.js';
import { bindLive } from 'src/addons/bindLive.js';
import { on } from 'src/handlers/index.js';

// Handlers' optional detach(): bindLive() calls it when a binding ends.

const tick = () => new Promise(r => setTimeout(r, 0));
const stops = [];

function live(root, store, handlers = [on('click')]) {
  const stop = bindLive(root, store, { handlers });
  stops.push(stop);
  return stop;
}

/** Fill the page and return its first button. */
function page(html) {
  document.body.innerHTML = html;
  return document.querySelector('button');
}

const calls = (...fns) => fns.map(f => f.mock.calls.length);

afterEach(() => {
  stops.splice(0).forEach(stop => stop());
  document.body.innerHTML = '';
  vi.restoreAllMocks();
});

describe('bindLive() and on() listeners', () => {
  it('detaches when the attribute is removed, and attaches again when it returns', async () => {
    const save = vi.fn();
    const button = page('<button data-onclick="save"></button>');
    live(document.body, state({ save }));

    button.removeAttribute('data-onclick');
    await tick();
    button.click();
    expect(save).not.toHaveBeenCalled();

    button.dataset.onclick = 'save';
    await tick();
    button.click();
    expect(save).toHaveBeenCalledTimes(1);
  });

  it('runs only the new action when the attribute names another key', async () => {
    const [a, b, c, unused] = [vi.fn(), vi.fn(), vi.fn(), vi.fn()];
    const button = page('<button data-onclick="a"></button>');
    const store = state({ a, b });
    live(document.body, store);

    button.dataset.onclick = 'b';
    await tick();
    button.click();
    expect(calls(a, b)).toEqual([0, 1]);

    store.b = c;      // the current key: swaps the listener
    store.a = unused; // the old key: no longer bound
    await tick();
    button.click();
    expect(calls(a, b, c, unused)).toEqual([0, 1, 1, 0]);
  });

  it.each(['missing', ''])('detaches when the attribute changes to "%s"', async key => {
    const save = vi.fn();
    const button = page('<button data-onclick="save"></button>');
    live(document.body, state({ save }));
    button.dataset.onclick = key;
    await tick();
    button.click();
    expect(save).not.toHaveBeenCalled();
  });

  it('detaches when bindLive() is stopped', () => {
    const save = vi.fn();
    const button = page('<button data-onclick="save"></button>');
    const stop = live(document.body, state({ save }));
    stop();
    stop(); // harmless
    button.click();
    expect(save).not.toHaveBeenCalled();
  });

  it('detaches when the element leaves the page', async () => {
    const save = vi.fn();
    const button = page('<div><button data-onclick="save"></button></div>');
    live(document.body, state({ save }));
    button.parentNode.remove();
    await tick();
    button.click();
    expect(save).not.toHaveBeenCalled();
  });

  it('keeps one listener when another attribute changes', async () => {
    const save = vi.fn();
    const button = page('<button data-onclick="save" data-hidden="x"></button>');
    live(document.body, state({ save, x: false, y: false }));
    button.dataset.hidden = 'y';
    await tick();
    button.title = 'unrelated';
    await tick();
    button.click();
    expect(save).toHaveBeenCalledTimes(1);
  });

  // A real click runs microtasks between listeners, jsdom's click() doesn't,
  // so the missed click itself is tested in e2e/live-handlers.spec.js.
  it('does not remove and add back a listener that still applies', async () => {
    const button = page('<button data-onclick="save" data-hidden="x"></button>');
    const save = vi.fn();
    live(document.body, state({ save, same: save, x: false, y: false }));
    const added = vi.spyOn(button, 'addEventListener');
    const removed = vi.spyOn(button, 'removeEventListener');
    button.dataset.hidden = 'y';
    await tick();
    button.dataset.onclick = 'same';
    await tick();
    expect(added).not.toHaveBeenCalled();
    expect(removed).not.toHaveBeenCalled();
    button.removeAttribute('data-hidden');
    button.removeAttribute('data-onclick');
    await tick();
    button.click();
    expect(save).not.toHaveBeenCalled();
  });

  it('leaves listeners the page added itself', async () => {
    const mine = vi.fn();
    const button = page('<button data-onclick="save"></button>');
    button.addEventListener('click', mine);
    live(document.body, state({ save() {} }));
    button.removeAttribute('data-onclick');
    await tick();
    button.click();
    expect(mine).toHaveBeenCalledTimes(1);
  });

  it('leaves bindDom() listeners, during and after its cleanup', () => {
    const save = vi.fn();
    const button = page('<button data-onclick="save"></button>');
    const unbind = bindDom(document.body, state({ save }), { handlers: [on('click')] });
    unbind();
    live(document.body, state({}), [])();
    button.click();
    expect(save).toHaveBeenCalledTimes(1);
  });
});

// Observers run in the order they were created, so the old root can let go
// of a moved element before or after the new root binds it.
describe.each([
  ['the old root first', false],
  ['the new root first', true],
])('moving between live roots, %s', (_, newFirst) => {
  function twoRoots(oldArgs, newArgs) {
    const button = page('<main><button data-onclick="go"></button></main><aside></aside>');
    const main = document.querySelector('main');
    const aside = document.querySelector('aside');
    const start = [() => live(main, ...oldArgs), () => live(aside, ...newArgs)];
    if (newFirst) start.reverse();
    start.forEach(run => run());
    return { button, main, aside };
  }

  it('each root runs its own action', async () => {
    const [a, b] = [vi.fn(), vi.fn()];
    const { button, main, aside } = twoRoots([state({ go: a })], [state({ go: b })]);
    aside.append(button);
    await tick();
    button.click();
    expect(calls(a, b)).toEqual([0, 1]);

    main.append(button);
    await tick();
    button.click();
    expect(calls(a, b)).toEqual([1, 1]);
  });

  it('works when both roots hold the same function', async () => {
    const go = vi.fn();
    const { button, aside } = twoRoots([state({ go })], [state({ go })]);
    aside.append(button);
    await tick();
    button.click();
    expect(go).toHaveBeenCalledTimes(1);
  });

  it('detaches when the new root has no on() handler', async () => {
    const go = vi.fn();
    const { button, aside } = twoRoots([state({ go })], [state({}), []]);
    aside.append(button);
    await tick();
    button.click();
    expect(go).not.toHaveBeenCalled();
  });
});

describe('bindLive() and handler.detach()', () => {
  it('hands an element over to a nested scope', async () => {
    const [outer, inner] = [vi.fn(), vi.fn()];
    const button = page('<button data-onclick="go"></button><div data-bind-scope></div>');
    const scope = document.querySelector('div');
    live(document.body, state({ go: outer }));
    live(scope, state({ go: inner }));
    scope.append(button);
    await tick();
    button.click();
    expect(calls(outer, inner)).toEqual([0, 1]);
  });

  it('detaches when the attribute changes and the element moves into a nested scope at once', async () => {
    const save = vi.fn();
    const button = page('<button data-onclick="save"></button><div data-bind-scope></div>');
    live(document.body, state({ save, other: save }));
    button.dataset.onclick = 'other';
    document.querySelector('div').append(button);
    await tick();
    button.click();
    expect(save).not.toHaveBeenCalled();
  });

  it('keeps the new listener when a root is bound again before the old call is stopped', () => {
    const [before, after] = [vi.fn(), vi.fn()];
    const button = page('<button data-onclick="go"></button>');
    const stopOld = live(document.body, state({ go: before }));
    live(document.body, state({ go: after }));
    stopOld();
    button.click();
    expect(calls(before, after)).toEqual([0, 1]);
  });

  it('logs a detach() that throws and still removes the other bindings', async () => {
    const error = vi.spyOn(console, 'error').mockImplementation(() => {});
    const save = vi.fn();
    const button = page('<button data-x="k" data-onclick="save"></button><i data-bind="text"></i>');
    const old = document.querySelector('i');
    const store = state({ save, k: 1, text: 'a' });
    const bad = { attr: 'data-x', apply() {}, detach() { throw new Error('no'); } };
    live(document.body, store, [bad, on('click')]);

    document.body.innerHTML = '<b data-bind="text"></b>';
    await tick();
    button.click();
    store.text = 'b';
    await tick();
    expect(save).not.toHaveBeenCalled();
    expect(old.textContent).toBe('a');
    expect(document.querySelector('b').textContent).toBe('b');
    expect(error).toHaveBeenCalledTimes(1);
  });

  it('calls a handler without detach() as before: two arguments, return value ignored', async () => {
    const seen = [];
    const returned = vi.fn();
    const tip = { attr: 'data-tip', apply(...args) { seen.push([this === tip, args.length]); return returned; } };
    const button = page('<button data-tip="k"></button>');
    live(document.body, state({ k: 1 }), [tip]);
    button.removeAttribute('data-tip');
    await tick();
    expect(seen).toEqual([[true, 2]]);
    expect(returned).not.toHaveBeenCalled();
  });

  it('gives detach() the owner that apply() got, and never calls an overridden handler', async () => {
    const seen = [];
    const handler = name => ({
      attr: 'data-x',
      apply(el, value, owner) { seen.push([name, 'apply', owner]); },
      detach(el, owner) { seen.push([name, 'detach', owner]); },
    });
    const button = page('<button data-x="k"></button><button></button>');
    live(document.body, state({ k: 1 }), [handler('first'), [handler('last')]]);
    button.removeAttribute('data-x');
    await tick();
    const owner = seen[0][2];
    expect(owner).toBeTypeOf('object');
    expect(seen).toEqual([['last', 'apply', owner], ['last', 'detach', owner]]);
    expect(seen[1][2]).toBe(owner);
  });
});
