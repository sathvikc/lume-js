# Build tic-tac-toe

In this tutorial you'll build a game of tic-tac-toe with a list of past moves you can jump back to. It's one HTML file with no build step.

The game keeps every board position in a history array and works out everything else from it: the board on screen, whose turn it is, the winner and the list of moves. You'll use:

- `state()` for the history,
- `effect()` to work out the rest,
- `bindDom()` for the status line,
- `repeat()` with a `<template>` for the board and the move list.

## 1. The page

Create `index.html`:

```html
<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <title>Tic-tac-toe</title>
  <style>
    body { font-family: system-ui, sans-serif; margin: 2rem; }
    .game { display: flex; gap: 2rem; align-items: flex-start; }
    .board { display: grid; grid-template-columns: repeat(3, 4rem); }
    .square { height: 4rem; font-size: 2rem; font-weight: bold; border: 1px solid #999; background: #fff; }
    .square.win { background: #ffe58a; }
    .moves .current button { font-weight: bold; }
  </style>
  <script type="importmap">
    {
      "imports": {
        "lume-js": "https://cdn.jsdelivr.net/npm/lume-js@2/dist/index.mjs",
        "lume-js/addons": "https://cdn.jsdelivr.net/npm/lume-js@2/dist/addons.mjs"
      }
    }
  </script>
</head>
<body>
  <div class="game" id="game">
    <div>
      <p data-bind="status"></p>
      <div class="board" id="board">
        <template>
          <button class="square" data-bind="mark"></button>
        </template>
      </div>
    </div>
    <ol class="moves" id="moves">
      <template>
        <li><button data-bind="label"></button></li>
      </template>
    </ol>
  </div>

  <script type="module">
    import { state, bindDom, effect } from 'lume-js';
    import { repeat } from 'lume-js/addons';

    // The code from the next steps goes here.
  </script>
</body>
</html>
```

The `<template>` elements hold the markup for one square and one move. `repeat()` will copy them once for each item. Serve the file from a local web server (for example `npx serve`); browsers don't run module scripts from `file://`.

## 2. Finding a winner

This part is plain JavaScript. It returns the three winning squares, or `null`:

```js
const LINES = [
  [0, 1, 2], [3, 4, 5], [6, 7, 8], // rows
  [0, 3, 6], [1, 4, 7], [2, 5, 8], // columns
  [0, 4, 8], [2, 4, 6],            // diagonals
];

function winningLine(squares) {
  for (const line of LINES) {
    const [a, b, c] = line;
    if (squares[a] && squares[a] === squares[b] && squares[a] === squares[c]) {
      return line;
    }
  }
  return null;
}
```

## 3. The state

The game itself needs only two values: every board so far, and which one is on screen.

```js
const store = state({
  history: [Array(9).fill(null)], // one array of 9 squares per move
  step: 0,                         // the board on screen

  // Worked out from the two above in step 4
  status: '',
  cells: [],
  moves: [],
  over: false,
});
```

The other keys are there for the page to show. Keeping them in the store means `bindDom()` and `repeat()` can read them like any other key.

## 4. Working out the rest

An effect fills in the display keys from `history` and `step`. It reads both, so it runs again whenever either changes:

```js
effect(() => {
  const squares = store.history[store.step];
  const line = winningLine(squares);
  const player = store.step % 2 === 0 ? 'X' : 'O';
  const over = line !== null || squares.every(Boolean);

  store.over = over;

  if (line) store.status = `Winner: ${squares[line[0]]}`;
  else if (over) store.status = 'Draw';
  else store.status = `Next player: ${player}`;

  store.cells = squares.map((mark, index) => ({
    index,
    mark: mark || '',
    win: line !== null && line.includes(index),
  }));

  store.moves = store.history.map((board, step) => ({
    step,
    label: step === 0 ? 'Go to game start' : `Go to move ${step}`,
    current: step === store.step,
  }));
});
```

The effect writes keys it doesn't read, which is fine. It uses the local `over` rather than reading `store.over` back; reading a key it just wrote would make the effect depend on it and run a second time.

## 5. Showing it

Bind the status line, then render the board and the moves:

```js
bindDom(document.querySelector('#game'), store);

repeat('#board', store, 'cells', {
  key: cell => cell.index,
  template: true,

  create(cell, el) {
    el.addEventListener('click', () => play(cell.index));
  },

  update(cell, el) {
    el.classList.toggle('win', cell.win);
    el.disabled = store.over || cell.mark !== '';
    el.setAttribute('aria-label', `Square ${cell.index + 1}${cell.mark ? `, ${cell.mark}` : ''}`);
  },
});

repeat('#moves', store, 'moves', {
  key: move => move.step,
  template: true,

  create(move, el) {
    el.querySelector('button').addEventListener('click', () => {
      store.step = move.step;
    });
  },

  update(move, el) {
    el.classList.toggle('current', move.current);
  },
});
```

`template: true` tells `repeat()` to use the `<template>` inside the container. For each item it copies the template and fills each `data-bind` from the item, so the square shows `cell.mark` and the move button shows `move.label`. `update` adds what the template can't express: classes, `disabled` and a label for screen readers.

The listeners in `create` only use `cell.index` and `move.step`, which are also the keys and so never change for a row.

Call `bindDom()` before `repeat()`. `bindDom()` binds every `data-bind` it finds under its root when it runs; if the rows were already there, it would try to bind `mark` and `label` to the store.

## 6. Playing a move

A move adds a new board to the history. If you've jumped back, the moves after the one on screen are dropped first:

```js
function play(index) {
  const squares = store.history[store.step];
  if (store.over || squares[index]) return;

  const next = [...squares];
  next[index] = store.step % 2 === 0 ? 'X' : 'O';

  store.history = [...store.history.slice(0, store.step + 1), next];
  store.step += 1;
}
```

Put `play` above the `repeat()` calls, or anywhere in the script; function declarations are available throughout.

Both writes happen before the effect runs: a store collects the writes made in one go and runs effects once afterwards, so the effect never sees the new history with the old step.

Open the page and play. Clicking a move in the list jumps back to it, and playing from there replaces the later moves.

## The whole file

<details>
<summary>Show the finished code</summary>

```html
<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <title>Tic-tac-toe</title>
  <style>
    body { font-family: system-ui, sans-serif; margin: 2rem; }
    .game { display: flex; gap: 2rem; align-items: flex-start; }
    .board { display: grid; grid-template-columns: repeat(3, 4rem); }
    .square { height: 4rem; font-size: 2rem; font-weight: bold; border: 1px solid #999; background: #fff; }
    .square.win { background: #ffe58a; }
    .moves .current button { font-weight: bold; }
  </style>
  <script type="importmap">
    {
      "imports": {
        "lume-js": "https://cdn.jsdelivr.net/npm/lume-js@2/dist/index.mjs",
        "lume-js/addons": "https://cdn.jsdelivr.net/npm/lume-js@2/dist/addons.mjs"
      }
    }
  </script>
</head>
<body>
  <div class="game" id="game">
    <div>
      <p data-bind="status"></p>
      <div class="board" id="board">
        <template>
          <button class="square" data-bind="mark"></button>
        </template>
      </div>
    </div>
    <ol class="moves" id="moves">
      <template>
        <li><button data-bind="label"></button></li>
      </template>
    </ol>
  </div>

  <script type="module">
    import { state, bindDom, effect } from 'lume-js';
    import { repeat } from 'lume-js/addons';

    const LINES = [
      [0, 1, 2], [3, 4, 5], [6, 7, 8],
      [0, 3, 6], [1, 4, 7], [2, 5, 8],
      [0, 4, 8], [2, 4, 6],
    ];

    function winningLine(squares) {
      for (const line of LINES) {
        const [a, b, c] = line;
        if (squares[a] && squares[a] === squares[b] && squares[a] === squares[c]) {
          return line;
        }
      }
      return null;
    }

    const store = state({
      history: [Array(9).fill(null)],
      step: 0,
      status: '',
      cells: [],
      moves: [],
      over: false,
    });

    effect(() => {
      const squares = store.history[store.step];
      const line = winningLine(squares);
      const player = store.step % 2 === 0 ? 'X' : 'O';
      const over = line !== null || squares.every(Boolean);

      store.over = over;

      if (line) store.status = `Winner: ${squares[line[0]]}`;
      else if (over) store.status = 'Draw';
      else store.status = `Next player: ${player}`;

      store.cells = squares.map((mark, index) => ({
        index,
        mark: mark || '',
        win: line !== null && line.includes(index),
      }));

      store.moves = store.history.map((board, step) => ({
        step,
        label: step === 0 ? 'Go to game start' : `Go to move ${step}`,
        current: step === store.step,
      }));
    });

    function play(index) {
      const squares = store.history[store.step];
      if (store.over || squares[index]) return;

      const next = [...squares];
      next[index] = store.step % 2 === 0 ? 'X' : 'O';

      store.history = [...store.history.slice(0, store.step + 1), next];
      store.step += 1;
    }

    bindDom(document.querySelector('#game'), store);

    repeat('#board', store, 'cells', {
      key: cell => cell.index,
      template: true,
      create(cell, el) {
        el.addEventListener('click', () => play(cell.index));
      },
      update(cell, el) {
        el.classList.toggle('win', cell.win);
        el.disabled = store.over || cell.mark !== '';
        el.setAttribute('aria-label', `Square ${cell.index + 1}${cell.mark ? `, ${cell.mark}` : ''}`);
      },
    });

    repeat('#moves', store, 'moves', {
      key: move => move.step,
      template: true,
      create(move, el) {
        el.querySelector('button').addEventListener('click', () => {
          store.step = move.step;
        });
      },
      update(move, el) {
        el.classList.toggle('current', move.current);
      },
    });
  </script>
</body>
</html>
```

</details>

## Where to go next

- [Lists](../guides/lists.md) covers `repeat()` in more depth.
- [Handlers](../guides/handlers.md) shows how to bind classes and attributes from the HTML instead of in `update`.

---

<!-- lume:nav -->
**← Previous: [Build a todo app](build-todo-app.md)** | **Next: [Working with arrays](working-with-arrays.md) →**
<!-- /lume:nav -->
