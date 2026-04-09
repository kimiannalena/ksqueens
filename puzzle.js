/**
 * puzzle.js — seeded puzzle generator with unique-solution guarantee
 *
 * Public API:
 *   generateDailyPuzzle(dateStr?)  → { grid, solution, seed, size }
 *   generateRandomPuzzle(size?)    → { grid, solution, seed, size }
 *   decodePuzzleFromURL()          → { grid, solution, seed, size } | null
 *   encodePuzzleToURL(puzzle)      → URL string
 */

// ── Seeded PRNG (mulberry32) ──────────────────────────────────────────────────
function mulberry32(seed) {
  return function () {
    seed |= 0; seed = seed + 0x6D2B79F5 | 0;
    let t = Math.imul(seed ^ seed >>> 15, 1 | seed);
    t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t;
    return ((t ^ t >>> 14) >>> 0) / 4294967296;
  };
}

function seededShuffle(arr, rng) {
  const a = [...arr];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

// ── Date → deterministic seed ─────────────────────────────────────────────────
function dateSeed(dateStr) {
  // dateStr: "YYYY-MM-DD"
  const d = dateStr || todayStr();
  let h = 2166136261;
  for (let i = 0; i < d.length; i++) {
    h ^= d.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

function todayStr() {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`;
}

// ── Puzzle number (days since epoch) ─────────────────────────────────────────
function puzzleNumber(dateStr) {
  const epoch = new Date('2025-01-01');
  const d = new Date(dateStr || todayStr());
  return Math.floor((d - epoch) / 86400000) + 1;
}

// ── Pick grid size based on puzzle number ─────────────────────────────────────
function sizeForPuzzleNum(n) {
  // cycle through sizes as puzzles progress; start easy
  const sizes = [6, 6, 7, 7, 8, 8, 8, 9, 9, 10];
  return sizes[(n - 1) % sizes.length];
}

// ── Core generator ────────────────────────────────────────────────────────────
function generatePuzzle(seed, size) {
  const rng = mulberry32(seed);
  const N = size;
  let attempts = 0;
  while (attempts < 1000) {
    attempts++;
    const sol = generateSolution(N, rng);
    if (!sol) continue;
    const grid = buildRegions(N, sol, rng);
    if (!grid) continue;
    const sc = countSolutions(grid, N);
    if (sc === 1) return { grid, solution: sol, seed, size: N };
  }
  return null;
}

function generateSolution(N, rng) {
  const queens = [];
  function place(row, cols, d1, d2) {
    if (row === N) return true;
    const order = seededShuffle([...Array(N).keys()], rng);
    for (const col of order) {
      if (cols.has(col) || d1.has(row - col) || d2.has(row + col)) continue;
      queens.push(col);
      cols.add(col); d1.add(row - col); d2.add(row + col);
      if (place(row + 1, cols, d1, d2)) return true;
      queens.pop(); cols.delete(col); d1.delete(row - col); d2.delete(row + col);
    }
    return false;
  }
  return place(0, new Set(), new Set(), new Set()) ? queens : null;
}

function buildRegions(N, sol, rng) {
  const g = Array.from({length: N}, (_, r) =>
    Array.from({length: N}, (_, c) => (sol[r] === c ? r : -1))
  );
  const unassigned = [];
  for (let r = 0; r < N; r++)
    for (let c = 0; c < N; c++)
      if (g[r][c] === -1) unassigned.push([r, c]);
  const shuffled = seededShuffle(unassigned, rng);
  for (const [r, c] of shuffled) {
    const nbrs = [];
    for (const [dr, dc] of [[-1,0],[1,0],[0,-1],[0,1]]) {
      const nr = r+dr, nc = c+dc;
      if (nr >= 0 && nr < N && nc >= 0 && nc < N && g[nr][nc] !== -1)
        nbrs.push(g[nr][nc]);
    }
    if (nbrs.length === 0) return null;
    g[r][c] = nbrs[Math.floor(rng() * nbrs.length)];
  }
  for (let i = 0; i < N; i++) {
    const cells = [];
    for (let r = 0; r < N; r++)
      for (let c = 0; c < N; c++)
        if (g[r][c] === i) cells.push([r, c]);
    if (!isConnected(cells)) return null;
  }
  return g;
}

function isConnected(cells) {
  if (cells.length <= 1) return true;
  const set = new Set(cells.map(([r,c]) => `${r},${c}`));
  const visited = new Set();
  const queue = [[...cells[0]]];
  visited.add(`${cells[0][0]},${cells[0][1]}`);
  while (queue.length) {
    const [r, c] = queue.shift();
    for (const [dr, dc] of [[-1,0],[1,0],[0,-1],[0,1]]) {
      const key = `${r+dr},${c+dc}`;
      if (set.has(key) && !visited.has(key)) {
        visited.add(key); queue.push([r+dr, c+dc]);
      }
    }
  }
  return visited.size === cells.length;
}

function countSolutions(g, N) {
  let count = 0;
  function solve(row, cols, regions, placed) {
    if (count > 1) return;
    if (row === N) { count++; return; }
    for (let c = 0; c < N; c++) {
      if (cols.has(c) || regions.has(g[row][c])) continue;
      let touch = false;
      for (const [pr, pc] of placed)
        if (Math.abs(pr - row) <= 1 && Math.abs(pc - c) <= 1) { touch = true; break; }
      if (touch) continue;
      placed.push([row, c]);
      cols.add(c); regions.add(g[row][c]);
      solve(row + 1, cols, regions, placed);
      placed.pop(); cols.delete(c); regions.delete(g[row][c]);
    }
  }
  solve(0, new Set(), new Set(), []);
  return count;
}

// ── Public API ────────────────────────────────────────────────────────────────
function generateDailyPuzzle(dateStr) {
  const ds = dateStr || todayStr();
  const seed = dateSeed(ds);
  const num = puzzleNumber(ds);
  const size = sizeForPuzzleNum(num);
  const puzzle = generatePuzzle(seed, size);
  if (puzzle) puzzle.puzzleNum = num;
  return puzzle;
}

function generateRandomPuzzle(size) {
  const seed = Math.floor(Math.random() * 0xFFFFFFFF);
  const N = size || 8;
  const puzzle = generatePuzzle(seed, N);
  if (puzzle) puzzle.puzzleNum = null;
  return puzzle;
}

// URL encoding: base64 the flat grid + seed + size
function encodePuzzleToURL(puzzle) {
  const flat = puzzle.grid.flat().join(',');
  const payload = `${puzzle.seed}|${puzzle.size}|${flat}`;
  const encoded = btoa(payload);
  const url = new URL(window.location.href.split('?')[0]);
  url.searchParams.set('p', encoded);
  return url.toString();
}

function decodePuzzleFromURL() {
  const params = new URLSearchParams(window.location.search);
  const p = params.get('p');
  if (!p) return null;
  try {
    const decoded = atob(p);
    const [seedStr, sizeStr, flatStr] = decoded.split('|');
    const seed = parseInt(seedStr);
    const size = parseInt(sizeStr);
    const flat = flatStr.split(',').map(Number);
    const grid = [];
    for (let r = 0; r < size; r++)
      grid.push(flat.slice(r * size, (r + 1) * size));
    // re-derive solution from seed
    const rng = mulberry32(seed);
    const sol = generateSolution(size, rng);
    return { grid, solution: sol, seed, size, puzzleNum: null };
  } catch {
    return null;
  }
}

window.PuzzleEngine = {
  generateDailyPuzzle,
  generateRandomPuzzle,
  encodePuzzleToURL,
  decodePuzzleFromURL,
  todayStr,
  puzzleNumber,
};
