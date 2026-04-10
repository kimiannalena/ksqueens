/**
 * app.js — Queens game UI controller
 */

// ── Colour palette ────────────────────────────────────────────────────────────
const PALETTE = [
  '#e8a8a8','#a8c8e8','#a8e8b0','#e8dca8','#c8a8e8',
  '#a8e8e0','#e8bea8','#b4e8a8','#e8a8cc','#aab4e8',
];
const PALETTE_DARK = [
  '#7a3535','#2e5c7a','#2e6b35','#6b5c2e','#5c2e7a',
  '#2e6b66','#7a4d2e','#3d6b2e','#7a2e52','#2e3d7a',
];

// ── State ─────────────────────────────────────────────────────────────────────
let puzzle      = null;
let cellState   = [];
let startTime   = null;
let timerInterval = null;
let solveTime   = null;
let solvedMoves = 0;
let totalMoves  = 0;
let submitted   = false;
let generating  = false;

const isDark = () => window.matchMedia('(prefers-color-scheme: dark)').matches;

// ── Init ──────────────────────────────────────────────────────────────────────
document.addEventListener('DOMContentLoaded', () => {
  document.getElementById('date-label').textContent =
    formatDate(PuzzleEngine.todayStr());
  bindEvents();
  loadPuzzle();
});

// ── Puzzle loading ────────────────────────────────────────────────────────────
function setGenerating(on) {
  generating = on;
  ['reset-btn','hint-btn','new-btn','share-btn'].forEach(id => {
    const el = document.getElementById(id);
    if (el) el.disabled = on;
  });
  const board = document.getElementById('board');
  if (on) {
    document.getElementById('status-text').textContent = 'Generating…';
    board.style.gridTemplateColumns = '';
    board.innerHTML = '<div style="padding:40px 60px;color:var(--muted);font-size:14px;">Building puzzle…</div>';
  }
}

function loadPuzzle() {
  submitted  = false;
  solveTime  = null;
  totalMoves = 0;
  document.getElementById('win-banner').classList.add('hidden');
  document.getElementById('submit-row').classList.add('hidden');
  stopTimer();

  const fromURL = PuzzleEngine.decodePuzzleFromURL();
  if (fromURL) { applyPuzzle(fromURL); return; }

  setGenerating(true);
  // rAF + setTimeout lets the browser paint the "Building puzzle…" message
  // before the synchronous generation work begins
  requestAnimationFrame(() => setTimeout(() => {
    let p = null;
    try { p = PuzzleEngine.generateDailyPuzzle(); } catch(e) { console.error(e); }
    setGenerating(false);
    if (!p) {
      document.getElementById('status-text').textContent =
        'Error generating puzzle — please refresh.';
      document.getElementById('board').innerHTML =
        '<div style="padding:40px 60px;color:#c00;font-size:14px;">Generation failed. Try refreshing.</div>';
      return;
    }
    applyPuzzle(p);
  }, 30));
}

function loadNewRandom(size) {
  setGenerating(true);
  history.replaceState(null, '', window.location.pathname);
  requestAnimationFrame(() => setTimeout(() => {
    let p = null;
    try { p = PuzzleEngine.generateRandomPuzzle(size); } catch(e) { console.error(e); }
    setGenerating(false);
    if (!p) { showToast('Generation failed — try again'); return; }
    p.puzzleNum = null;
    applyPuzzle(p);
  }, 30));
}

function applyPuzzle(p) {
  puzzle     = p;
  cellState  = Array.from({length: p.size}, () => Array(p.size).fill(0));
  solveTime  = null;
  totalMoves = 0;
  startTime  = Date.now();
  stopTimer();
  timerInterval = setInterval(updateTimer, 500);

  document.getElementById('puzzle-num').textContent = p.puzzleNum || '—';
  document.getElementById('size-pill').textContent  = `${p.size} × ${p.size}`;
  document.getElementById('status-text').textContent = '0:00';

  renderBoard();
  renderLeaderboard();
}

// ── Board ─────────────────────────────────────────────────────────────────────
function renderBoard() {
  const board = document.getElementById('board');
  const N = puzzle.size;
  board.style.gridTemplateColumns = `repeat(${N}, var(--cell))`;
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
  const errSet = new Set(findErrors().map(([r,c]) => `${r},${c}`));
  document.querySelectorAll('.cell').forEach(cell => {
    const r = +cell.dataset.r, c = +cell.dataset.c;
    const s = cellState[r][c];
    cell.innerHTML = s === 1 ? '<span class="mark">✕</span>'
                   : s === 2 ? '<span class="crown">♛</span>'
                   : '';
    cell.classList.toggle('error', errSet.has(`${r},${c}`));
  });
}

// ── Game logic ────────────────────────────────────────────────────────────────
function onCellClick(e) {
  if (!puzzle || solveTime || generating) return;
  const r = +e.currentTarget.dataset.r, c = +e.currentTarget.dataset.c;
  cellState[r][c] = (cellState[r][c] + 1) % 3;
  totalMoves++;
  updateCells();
  checkWin();
}

function findErrors() {
  const crowns = [];
  for (let r = 0; r < puzzle.size; r++)
    for (let c = 0; c < puzzle.size; c++)
      if (cellState[r][c] === 2) crowns.push([r, c]);
  const bad = new Set();
  for (let i = 0; i < crowns.length; i++) {
    for (let j = i + 1; j < crowns.length; j++) {
      const [r1,c1] = crowns[i], [r2,c2] = crowns[j];
      if (r1===r2 || c1===c2 ||
          puzzle.grid[r1][c1] === puzzle.grid[r2][c2] ||
          (Math.abs(r1-r2)<=1 && Math.abs(c1-c2)<=1)) {
        bad.add(i); bad.add(j);
      }
    }
  }
  return [...bad].map(i => crowns[i]);
}

function checkWin() {
  const crowns = [];
  for (let r = 0; r < puzzle.size; r++)
    for (let c = 0; c < puzzle.size; c++)
      if (cellState[r][c] === 2) crowns.push([r, c]);
  if (crowns.length !== puzzle.size || findErrors().length > 0) return;
  onSolved();
}

function onSolved() {
  stopTimer();
  solveTime   = Math.floor((Date.now() - startTime) / 1000);
  solvedMoves = totalMoves;
  document.getElementById('win-banner').classList.remove('hidden');
  document.getElementById('win-stats').textContent =
    `${formatTime(solveTime)}  ·  ${solvedMoves} moves`;
  if (puzzle.puzzleNum && !submitted)
    document.getElementById('submit-row').classList.remove('hidden');
  renderLeaderboard();
}

// ── Controls ──────────────────────────────────────────────────────────────────
function bindEvents() {
  document.getElementById('reset-btn').addEventListener('click', () => {
    if (!puzzle || generating) return;
    cellState  = Array.from({length: puzzle.size}, () => Array(puzzle.size).fill(0));
    totalMoves = 0; solveTime = null;
    startTime  = Date.now();
    stopTimer(); timerInterval = setInterval(updateTimer, 500);
    document.getElementById('win-banner').classList.add('hidden');
    document.getElementById('submit-row').classList.add('hidden');
    document.getElementById('status-text').textContent = '0:00';
    updateCells();
  });

  document.getElementById('hint-btn').addEventListener('click', () => {
    if (!puzzle || generating || solveTime) return;
    for (let r = 0; r < puzzle.size; r++) {
      const col = puzzle.solution[r];
      if (cellState[r][col] !== 2) {
        cellState[r][col] = 2; totalMoves++;
        updateCells();
        const cell = document.querySelector(`.cell[data-r="${r}"][data-c="${col}"]`);
        if (cell) { cell.classList.add('hint-flash'); setTimeout(() => cell.classList.remove('hint-flash'), 600); }
        checkWin(); return;
      }
    }
  });

  document.getElementById('new-btn').addEventListener('click', () => {
    if (generating) return;
    // loadNewRandom(puzzle ? puzzle.size : 8);
    loadNewRandom(5);
  });

  // SHARE FUNCTION 
  // document.getElementById('share-btn').addEventListener('click', async () => {
  //   if (!puzzle || generating) return;
  //   await copyToClipboard(PuzzleEngine.encodePuzzleToURL(puzzle));
  //   showToast('Puzzle link copied!');
  // });

  // document.getElementById('win-share-btn').addEventListener('click', async () => {
  //   if (!puzzle) return;
  //   const grid = puzzle.grid.map((row, r) =>
  //     row.map((_, c) => cellState[r][c] === 2 ? '♛' : '⬜').join('')
  //   ).join('\n');
  //   const text = `♛ Queens #${puzzle.puzzleNum || '?'}\n${formatTime(solveTime)} · ${solvedMoves} moves\n\n${grid}\n\n${location.href.split('?')[0]}`;
  //   await copyToClipboard(text);
  //   showToast('Result copied!');
  // });

  document.getElementById('rules-btn').addEventListener('click', () =>
    document.getElementById('modal-overlay').classList.remove('hidden'));
  document.getElementById('modal-close-btn').addEventListener('click', () =>
    document.getElementById('modal-overlay').classList.add('hidden'));
  document.getElementById('modal-overlay').addEventListener('click', e => {
    if (e.target.id === 'modal-overlay')
      document.getElementById('modal-overlay').classList.add('hidden');
  });

  document.getElementById('submit-btn').addEventListener('click', submitScore);
}

// ── Leaderboard ───────────────────────────────────────────────────────────────
async function renderLeaderboard() {
  const list = document.getElementById('leaderboard-list');

  if (!LB.isConfigured()) {
    list.innerHTML = '<div class="lb-loading">Leaderboard not configured yet — see README to set up Supabase.</div>';
    return;
  }

  list.innerHTML = '<div class="lb-loading">Loading…</div>';
  const rows = await LB.fetch(PuzzleEngine.todayStr());
  if (!rows || rows.length === 0) {
    list.innerHTML = '<div class="lb-loading">No entries yet — be the first!</div>';
    return;
  }
  const medals = ['🥇','🥈','🥉'], mc = ['gold','silver','bronze'];
  list.innerHTML = rows.map((row, i) => `
    <div class="lb-row">
      <span class="lb-rank ${mc[i]||''}">${medals[i]||i+1}</span>
      <span class="lb-name">${escapeHtml(row.name)}</span>
      <span class="lb-time">${formatTime(row.time_seconds)}</span>
      <span class="lb-moves">${row.moves}mv</span>
    </div>`).join('');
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
    showToast('Score submitted!'); renderLeaderboard();
  } else {
    showToast('Submit failed — check Supabase config');
    btn.textContent = 'Submit score'; btn.disabled = false;
  }
}

async function copyToClipboard(text) {
  try { await navigator.clipboard.writeText(text); }
  catch {
    const t = document.createElement('textarea');
    t.value = text; document.body.appendChild(t); t.select();
    document.execCommand('copy'); document.body.removeChild(t);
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
  return `${Math.floor(s/60)}:${String(s%60).padStart(2,'0')}`;
}
function formatDate(str) {
  return new Date(str+'T00:00:00').toLocaleDateString('en-GB',
    {day:'numeric',month:'short',year:'numeric'});
}
function escapeHtml(s) {
  return s.replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;');
}
let toastTimer;
function showToast(msg) {
  const t = document.getElementById('toast');
  t.textContent = msg; t.classList.remove('hidden'); t.classList.add('show');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => {
    t.classList.remove('show'); setTimeout(()=>t.classList.add('hidden'),200);
  }, 2200);
}
