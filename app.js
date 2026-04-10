/**
 * app.js — Queens game UI controller
 */

const PALETTE = [
  '#e8a8a8','#a8c8e8','#a8e8b0','#e8dca8','#c8a8e8',
  '#a8e8e0','#e8bea8','#b4e8a8','#e8a8cc','#aab4e8',
];
const PALETTE_DARK = [
  '#7a3535','#2e5c7a','#2e6b35','#6b5c2e','#5c2e7a',
  '#2e6b66','#7a4d2e','#3d6b2e','#7a2e52','#2e3d7a',
];

// ── State ─────────────────────────────────────────────────────────────────────
let puzzle       = null;
let cellState    = [];
let startTime    = null;
let timerInterval = null;
let solveTime    = null;
let solvedMoves  = 0;
let totalMoves   = 0;
let submitted    = false;
let generating   = false;

const isDark = () => window.matchMedia('(prefers-color-scheme: dark)').matches;

// ── Init ──────────────────────────────────────────────────────────────────────
document.addEventListener('DOMContentLoaded', () => {
  document.getElementById('date-label').textContent = formatDate(PuzzleEngine.todayStr());
  bindEvents();
  loadPuzzle();
});

// ── Loading state helpers ─────────────────────────────────────────────────────
function setGenerating(on) {
  generating = on;
  document.getElementById('board').innerHTML = on
    ? '<div style="padding:2rem;color:var(--muted);font-size:14px;">Generating puzzle…</div>'
    : '';
  ['reset-btn','hint-btn','new-btn','share-btn'].forEach(id => {
    const el = document.getElementById(id);
    if (el) el.disabled = on;
  });
}

// ── Load puzzle (async-safe) ──────────────────────────────────────────────────
function loadPuzzle(overridePuzzle) {
  if (generating) return;
  submitted  = false;
  solveTime  = null;
  totalMoves = 0;
  document.getElementById('win-banner').classList.add('hidden');
  document.getElementById('submit-row').classList.add('hidden');
  document.getElementById('status-text').textContent = '';
  stopTimer();
  setGenerating(true);

  // Run in a timeout so the "Generating…" message renders before the heavy work
  setTimeout(() => {
    try {
      let p = overridePuzzle || PuzzleEngine.decodePuzzleFromURL() || PuzzleEngine.generateDailyPuzzle();

      if (!p) {
        // Fallback: try a smaller size
        p = PuzzleEngine.generateRandomPuzzle(6);
      }

      if (!p) {
        setGenerating(false);
        document.getElementById('status-text').textContent =
          '⚠ Could not generate puzzle — please refresh the page.';
        return;
      }

      puzzle     = p;
      cellState  = Array.from({ length: puzzle.size }, () => Array(puzzle.size).fill(0));
      startTime  = Date.now();
      timerInterval = setInterval(updateTimer, 500);

      document.getElementById('puzzle-num').textContent = puzzle.puzzleNum || '—';
      document.getElementById('size-pill').textContent  = puzzle.size + ' × ' + puzzle.size;

      setGenerating(false);
      renderBoard();
      renderLeaderboard();
    } catch (err) {
      setGenerating(false);
      document.getElementById('status-text').textContent =
        '⚠ Error: ' + err.message + ' — please refresh.';
      console.error(err);
    }
  }, 30);
}

// ── Board render ──────────────────────────────────────────────────────────────
function renderBoard() {
  if (!puzzle) return;
  const board = document.getElementById('board');
  const N = puzzle.size;
  board.style.gridTemplateColumns = 'repeat(' + N + ', var(--cell))';
  board.innerHTML = '';
  for (let r = 0; r < N; r++) {
    for (let c = 0; c < N; c++) {
      const cell = document.createElement('div');
      cell.className = 'cell';
      const idx = puzzle.grid[r][c];
      cell.style.background = isDark()
        ? PALETTE_DARK[idx % PALETTE_DARK.length]
        : PALETTE[idx % PALETTE.length];
      cell.dataset.r = r;
      cell.dataset.c = c;
      cell.addEventListener('click', onCellClick);
      board.appendChild(cell);
    }
  }
}

function updateCells() {
  if (!puzzle) return;
  const errors = findErrors();
  const errSet = new Set(errors.map(([r, c]) => r + ',' + c));
  document.querySelectorAll('.cell').forEach(cell => {
    const r = +cell.dataset.r, c = +cell.dataset.c;
    const s = cellState[r][c];
    cell.innerHTML = s === 1 ? '<span class="mark">✕</span>'
                   : s === 2 ? '<span class="crown">♛</span>'
                   : '';
    cell.classList.toggle('error', errSet.has(r + ',' + c));
  });
}

// ── Interaction ───────────────────────────────────────────────────────────────
function onCellClick(e) {
  if (!puzzle || solveTime || generating) return;
  const r = +e.currentTarget.dataset.r, c = +e.currentTarget.dataset.c;
  cellState[r][c] = (cellState[r][c] + 1) % 3;
  totalMoves++;
  updateCells();
  checkWin();
}

function findErrors() {
  if (!puzzle) return [];
  const crowns = [];
  for (let r = 0; r < puzzle.size; r++)
    for (let c = 0; c < puzzle.size; c++)
      if (cellState[r][c] === 2) crowns.push([r, c]);
  const bad = new Set();
  for (let i = 0; i < crowns.length; i++) {
    for (let j = i + 1; j < crowns.length; j++) {
      const [r1,c1] = crowns[i], [r2,c2] = crowns[j];
      if (r1 === r2 || c1 === c2 ||
          puzzle.grid[r1][c1] === puzzle.grid[r2][c2] ||
          (Math.abs(r1-r2) <= 1 && Math.abs(c1-c2) <= 1)) {
        bad.add(i); bad.add(j);
      }
    }
  }
  return [...bad].map(i => crowns[i]);
}

function checkWin() {
  if (!puzzle) return;
  const crowns = [];
  for (let r = 0; r < puzzle.size; r++)
    for (let c = 0; c < puzzle.size; c++)
      if (cellState[r][c] === 2) crowns.push([r, c]);
  if (crowns.length !== puzzle.size) return;
  if (findErrors().length > 0) return;
  onSolved();
}

function onSolved() {
  stopTimer();
  solveTime    = Math.floor((Date.now() - startTime) / 1000);
  solvedMoves  = totalMoves;

  document.getElementById('win-banner').classList.remove('hidden');
  document.getElementById('win-stats').textContent =
    formatTime(solveTime) + '  ·  ' + solvedMoves + ' moves';

  if (puzzle.puzzleNum && !submitted)
    document.getElementById('submit-row').classList.remove('hidden');

  renderLeaderboard();
}

// ── Controls ──────────────────────────────────────────────────────────────────
function bindEvents() {
  document.getElementById('reset-btn').addEventListener('click', resetBoard);
  document.getElementById('hint-btn').addEventListener('click', showHint);

  document.getElementById('new-btn').addEventListener('click', () => {
    if (generating) return;
    history.replaceState(null, '', window.location.pathname);
    const size = puzzle ? puzzle.size : 7;
    const p = PuzzleEngine.generateRandomPuzzle(size);
    loadPuzzle(p);
  });

  document.getElementById('rules-btn').addEventListener('click', () =>
    document.getElementById('modal-overlay').classList.remove('hidden'));
  document.getElementById('modal-close-btn').addEventListener('click', () =>
    document.getElementById('modal-overlay').classList.add('hidden'));
  document.getElementById('modal-overlay').addEventListener('click', e => {
    if (e.target === document.getElementById('modal-overlay'))
      document.getElementById('modal-overlay').classList.add('hidden');
  });

  document.getElementById('share-btn').addEventListener('click', sharePuzzle);
  document.getElementById('win-share-btn').addEventListener('click', shareResult);
  document.getElementById('submit-btn').addEventListener('click', submitScore);
}

function resetBoard() {
  if (!puzzle || generating) return;
  cellState  = Array.from({ length: puzzle.size }, () => Array(puzzle.size).fill(0));
  totalMoves = 0;
  solveTime  = null;
  startTime  = Date.now();
  stopTimer();
  timerInterval = setInterval(updateTimer, 500);
  document.getElementById('win-banner').classList.add('hidden');
  document.getElementById('submit-row').classList.add('hidden');
  document.getElementById('status-text').textContent = '';
  updateCells();
}

function showHint() {
  if (!puzzle || solveTime || generating) return;
  for (let r = 0; r < puzzle.size; r++) {
    const col = puzzle.solution[r];
    if (cellState[r][col] !== 2) {
      cellState[r][col] = 2;
      totalMoves++;
      updateCells();
      const cell = document.querySelector('.cell[data-r="' + r + '"][data-c="' + col + '"]');
      if (cell) {
        cell.classList.add('hint-flash');
        setTimeout(() => cell.classList.remove('hint-flash'), 600);
      }
      checkWin();
      return;
    }
  }
}

// ── Sharing ───────────────────────────────────────────────────────────────────
async function sharePuzzle() {
  if (!puzzle) { showToast('No puzzle loaded yet'); return; }
  const url = PuzzleEngine.encodePuzzleToURL(puzzle);
  await copyToClipboard(url);
  showToast('Puzzle link copied!');
}

async function shareResult() {
  if (!puzzle) return;
  const squares = puzzle.grid.map((row, r) =>
    row.map((_, c) => cellState[r][c] === 2 ? '♛' : '⬜').join('')
  ).join('\n');
  const text = '♛ Queens #' + (puzzle.puzzleNum || '?') +
    '\n' + formatTime(solveTime) + ' · ' + solvedMoves + ' moves\n\n' +
    squares + '\n\n' + window.location.href.split('?')[0];
  await copyToClipboard(text);
  showToast('Result copied!');
}

async function copyToClipboard(text) {
  try {
    await navigator.clipboard.writeText(text);
  } catch {
    const t = document.createElement('textarea');
    t.value = text; document.body.appendChild(t); t.select();
    document.execCommand('copy'); document.body.removeChild(t);
  }
}

// ── Leaderboard ───────────────────────────────────────────────────────────────
async function renderLeaderboard() {
  const list = document.getElementById('leaderboard-list');
  list.innerHTML = '<div class="lb-loading">Loading…</div>';
  const rows = await LB.fetch(PuzzleEngine.todayStr());
  if (!rows || rows.length === 0) {
    list.innerHTML = '<div class="lb-loading">No entries yet — be the first!</div>';
    return;
  }
  const medals = ['🥇','🥈','🥉'];
  const mClass = ['gold','silver','bronze'];
  list.innerHTML = rows.map((row, i) =>
    '<div class="lb-row">' +
    '<span class="lb-rank ' + (mClass[i] || '') + '">' + (medals[i] || i+1) + '</span>' +
    '<span class="lb-name">' + escapeHtml(row.name) + '</span>' +
    '<span class="lb-time">' + formatTime(row.time_seconds) + '</span>' +
    '<span class="lb-moves">' + row.moves + 'mv</span>' +
    '</div>'
  ).join('');
}

async function submitScore() {
  if (!puzzle) return;
  const name = document.getElementById('name-input').value.trim();
  if (!name) { showToast('Enter your name first'); return; }
  const btn = document.getElementById('submit-btn');
  btn.textContent = 'Submitting…'; btn.disabled = true;
  const ok = await LB.submit(PuzzleEngine.todayStr(), name, solveTime, solvedMoves);
  if (ok) {
    submitted = true;
    document.getElementById('submit-row').classList.add('hidden');
    showToast('Score submitted!');
    renderLeaderboard();
  } else {
    showToast('Could not submit — check your Supabase config');
    btn.textContent = 'Submit score'; btn.disabled = false;
  }
}

// ── Timer ─────────────────────────────────────────────────────────────────────
function updateTimer() {
  if (!startTime || solveTime) return;
  document.getElementById('status-text').textContent =
    formatTime(Math.floor((Date.now() - startTime) / 1000));
}
function stopTimer() { clearInterval(timerInterval); timerInterval = null; }

// ── Helpers ───────────────────────────────────────────────────────────────────
function formatTime(s) {
  if (s == null) return '0:00';
  const m = Math.floor(s / 60);
  return m + ':' + String(s % 60).padStart(2, '0');
}
function formatDate(str) {
  return new Date(str + 'T00:00:00').toLocaleDateString('en-GB', {
    day: 'numeric', month: 'short', year: 'numeric'
  });
}
function escapeHtml(s) {
  return String(s).replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;');
}

let toastTimer;
function showToast(msg) {
  const t = document.getElementById('toast');
  t.textContent = msg;
  t.classList.remove('hidden');
  t.classList.add('show');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => {
    t.classList.remove('show');
    setTimeout(() => t.classList.add('hidden'), 200);
  }, 2500);
}
