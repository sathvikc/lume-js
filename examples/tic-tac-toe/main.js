import { bindDom, effect, state } from 'lume-js';
import { computed, repeat } from 'lume-js/addons';

// Game logic
function calculateWinner(squares) {
  const lines = [
    [0, 1, 2], [3, 4, 5], [6, 7, 8], // rows
    [0, 3, 6], [1, 4, 7], [2, 5, 8], // cols
    [0, 4, 8], [2, 4, 6]             // diagonals
  ];

  for (const [a, b, c] of lines) {
    if (squares[a] && squares[a] === squares[b] && squares[a] === squares[c]) {
      return squares[a];
    }
  }
  return null;
}

function isBoardFull(squares) {
  return squares.every(sq => sq !== null);
}

// Initial state
const initialSquares = Array(9).fill(null);

let historyId = 0;

const store = state({
  history: [{ id: historyId++, squares: initialSquares, move: 'Game start' }],
  currentMove: 0,
});

// Bind static fields
const cleanup = bindDom(document.body, store);

// Computed current game state with automatic dependency tracking
const currentSquares = computed(() => store.history[store.currentMove].squares);
const xIsNext = computed(() => store.currentMove % 2 === 0);
const winner = computed(() => {
  const squares = store.history[store.currentMove].squares;
  return calculateWinner(squares);
});
const gameStatus = computed(() => {
  const squares = store.history[store.currentMove].squares;
  const w = calculateWinner(squares);

  if (w) return `Winner: ${w}`;
  if (isBoardFull(squares)) return 'Draw!';

  const isX = store.currentMove % 2 === 0;

  return `Next player: ${isX ? 'X' : 'O'}`;
});

// Get DOM elements first (before effect)
const boardEl = document.getElementById('board');
const historyListEl = document.getElementById('history-list');
const resetButton = document.getElementById('reset');

// Use repeat for history list with element reuse
const repeatCleanup = repeat(historyListEl, store, 'history', {
  element: 'button',
  key: item => item.id,
  create: (item, btn) => {
    btn.className = 'history-item';
    btn.type = 'button';
    btn.textContent = item.move;
    btn.addEventListener('click', () => {
      const index = store.history.findIndex(entry => entry.id === item.id);
      if (index !== -1) store.currentMove = index;
    });
  },
});

// repeat() updates the history buttons before this effect marks the current move.
const effectCleanup = effect(() => {
  const index = store.currentMove;
  const currentMove = store.history[index];
  const status = gameStatus.value;
  document.title = `Tic-Tac-Toe - ${status}`;
  document.getElementById('status').textContent = status;

  Array.from(historyListEl.children).forEach((button, moveIndex) => {
    const current = moveIndex === index;
    button.classList.toggle('current', current);
    if (current) button.setAttribute('aria-current', 'step');
    else button.removeAttribute('aria-current');
  });

  renderBoard(currentMove.squares);
});

// Render board
function renderBoard(squares) {
  const currentWinner = winner.value;
  const gameOver = currentWinner || isBoardFull(squares);
  boardEl.innerHTML = '';

  for (let i = 0; i < 9; i++) {
    const value = squares[i];
    const playable = !value && !gameOver;
    const cell = document.createElement(playable ? 'button' : 'div');
    cell.className = 'cell';

    if (value) {
      cell.textContent = value;
      cell.classList.add('filled', value.toLowerCase());
    } else if (playable) {
      cell.type = 'button';
      cell.setAttribute('aria-label', `Cell ${i + 1}`);
      cell.dataset.index = i;
      cell.addEventListener('click', () => handleClick(i));
    }

    boardEl.appendChild(cell);
  }

  // Add winner overlay if game is over
  const overlayWinner = winner.value;
  const isDraw = !overlayWinner && isBoardFull(squares);

  if (overlayWinner || isDraw) {
    const overlay = document.createElement('div');
    overlay.className = 'winner-overlay';
    overlay.setAttribute('aria-hidden', 'true');

    if (overlayWinner) {
      overlay.classList.add(`winner-${overlayWinner.toLowerCase()}`);
      const text = document.createElement('div');
      text.className = `winner-text ${overlayWinner.toLowerCase()}`;
      text.textContent = `${overlayWinner} Wins!`;
      overlay.appendChild(text);

      const sub = document.createElement('div');
      sub.className = 'winner-subtext';
      sub.textContent = 'Click "New Game" to play again';
      overlay.appendChild(sub);
    } else {
      overlay.classList.add('draw');
      const text = document.createElement('div');
      text.className = 'winner-text';
      text.textContent = "It's a Draw!";
      overlay.appendChild(text);

      const sub = document.createElement('div');
      sub.className = 'winner-subtext';
      sub.textContent = 'Click "New Game" to play again';
      overlay.appendChild(sub);
    }

    boardEl.appendChild(overlay);
  }
}

// Handle cell click
function handleClick(index) {
  const squares = currentSquares.value;
  const currentWinner = winner.value;
  if (currentWinner || squares[index]) return;

  const hadBoardFocus = boardEl.contains(document.activeElement);

  // Create new board state (Immutable update)
  // See: docs/tutorials/working-with-arrays.md
  const newSquares = [...squares];
  newSquares[index] = xIsNext.value ? 'X' : 'O';

  // Truncate history if we're not at the end (time travel then make new move)
  const newHistory = store.history.slice(0, store.currentMove + 1);
  const moveNum = newHistory.length;
  const player = xIsNext.value ? 'X' : 'O';
  const row = Math.floor(index / 3) + 1;
  const col = (index % 3) + 1;

  newHistory.push({
    id: historyId++,
    squares: newSquares,
    move: `Move #${moveNum}: ${player} → (${row}, ${col})`
  });

  // Update both properties to trigger re-renders
  store.history = newHistory;
  store.currentMove = newHistory.length - 1;

  // Keep keyboard focus in the game after replacing the board.
  if (hadBoardFocus) {
    requestAnimationFrame(() => {
      if (document.activeElement !== document.body) return;
      const nextCell = Array.from(boardEl.querySelectorAll('button'))
        .find(cell => Number(cell.dataset.index) > index) || boardEl.querySelector('button');
      (nextCell || resetButton).focus();
    });
  }
}

// Reset game
function resetGame() {
  // Create fresh history with new array reference
  const newHistory = [{ id: historyId++, squares: Array(9).fill(null), move: 'Game start' }];

  // Update both properties to trigger re-renders
  store.currentMove = 0;
  store.history = newHistory;
}

resetButton.addEventListener('click', resetGame);

// Cleanup
window.addEventListener('pagehide', event => {
  if (event.persisted) return;
  cleanup();
  effectCleanup();
  repeatCleanup();
});
