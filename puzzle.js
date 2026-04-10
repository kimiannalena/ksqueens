/**
 * puzzle.js — seeded puzzle generator with unique-solution guarantee
 */

// ── Seeded PRNG (mulberry32) ──────────────────────────────────────────────────
function mulberry32(seed) {
  let s = seed >>> 0;
  return function () {
    s = (s + 0x6D2B79F5) >>> 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function seededShuffle(arr, rng) {
  const a = arr.slice();
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    const tmp = a[i]; a[i] = a[j]; a[j] = tmp;
  }
  return a;
}

// ── Helpers ───────────────────────────────────────────────────────────────────
function todayStr() {
  const d = new Date();
  return d.getFullYear() + '-' +
    String(d.getMonth() + 1).padStart(2, '0') + '-' +
    String(d.getDate()).padStart(2, '0');
}

function puzzleNumber(dateStr) {
  const epoch = new Date('2025-01-01T00:00:00Z');
  const d     = new Date((dateStr || todayStr()) + 'T00:00:00Z');
  return Math.floor((d - epoch) / 86400000) + 1;
}

function dateSeed(dateStr) {
  const s = dateStr || todayStr();
  let h = 2166136261 >>> 0;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 16777619) >>> 0;
  }
  return h;
}

function sizeForPuzzleNum(n) {
  const sizes = [6, 6, 7, 7, 8, 8, 8, 9, 9, 10];
  return sizes[(n - 1) % sizes.length];
}

// ── N-Queens solution (iterative backtracker, no rng during backtrack) ─────────
function solveNQueens(N, rng) {
  const orders = Array.from({ length: N }, () =>
    seededShuffle(Array.from({ length: N }, (_, i) => i), rng)
  );
  const col   = new Array(N).fill(-1);
  const usedC = new Array(N).fill(false);
  const usedD = new Array(2 * N).fill(false);
  const usedA = new Array(2 * N).fill(false);
  const ptr   = new Array(N).fill(0);

  let row = 0;
  while (row >= 0 && row <= N) {
    if (row === N) return col.slice();
    let placed = false;
    while (ptr[row] < N) {
      const c = orders[row][ptr[row]++];
      const d = row - c + N, a = row + c;
      if (!usedC[c] && !usedD[d] && !usedA[a]) {
        col[row] = c;
        usedC[c] = usedD[d] = usedA[a] = true;
        placed = true;
        break;
      }
    }
    if (placed) {
      row++;
    } else {
      ptr[row] = 0;
      row--;
      if (row >= 0) {
        const pc = col[row];
        usedC[pc] = usedD[row - pc + N] = usedA[row + pc] = false;
        col[row] = -1;
      }
    }
  }
  return null;
}

// ── Region builder (BFS flood-fill from queen cells) ─────────────────────────
function buildRegions(N, sol, rng) {
  const g = Array.from({ length: N }, (_, r) =>
    Array.from({ length: N }, (_, c) => (sol[r] === c ? r : -1))
  );

  const DIRS = [[-1,0],[1,0],[0,-1],[0,1]];

  // Repeatedly assign unassigned cells that neighbour an assigned one
  // Multiple passes ensure everything fills even in awkward layouts
  for (let pass = 0; pass < N * N * 2; pass++) {
    let changed = false;
    // Build list of unassigned cells with at least one assigned neighbour
    const candidates = [];
    for (let r = 0; r < N; r++) {
      for (let c = 0; c < N; c++) {
        if (g[r][c] !== -1) continue;
        const nbrs = [];
        for (const [dr, dc] of DIRS) {
          const nr = r + dr, nc = c + dc;
          if (nr >= 0 && nr < N && nc >= 0 && nc < N && g[nr][nc] !== -1)
            nbrs.push(g[nr][nc]);
        }
        if (nbrs.length > 0) candidates.push([r, c, nbrs]);
      }
    }
    if (candidates.length === 0) break;
    // Shuffle and assign
    const shuffled = seededShuffle(candidates, rng);
    for (const [r, c, nbrs] of shuffled) {
      if (g[r][c] !== -1) continue; // already assigned this pass
      g[r][c] = nbrs[Math.floor(rng() * nbrs.length)];
      changed = true;
    }
    if (!changed) break;
  }

  // Sanity: every cell assigned?
  for (let r = 0; r < N; r++)
    for (let c = 0; c < N; c++)
      if (g[r][c] === -1) return null;

  // Every region connected?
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
  const set = new Set(cells.map(([r, c]) => r * 1000 + c));
  const visited = new Set();
  const queue = [cells[0]];
  visited.add(cells[0][0] * 1000 + cells[0][1]);
  while (queue.length) {
    const [r, c] = queue.shift();
    for (const [dr, dc] of [[-1,0],[1,0],[0,-1],[0,1]]) {
      const key = (r + dr) * 1000 + (c + dc);
      if (set.has(key) && !visited.has(key)) {
        visited.add(key);
        queue.push([r + dr, c + dc]);
      }
    }
  }
  return visited.size === cells.length;
}

// ── Unique-solution checker ───────────────────────────────────────────────────
function countSolutions(g, N) {
  let count = 0;
  const usedC   = new Array(N).fill(false);
  const usedReg = new Array(N).fill(false);
  const placed  = [];

  function solve(row) {
    if (count > 1) return;
    if (row === N) { count++; return; }
    for (let c = 0; c < N; c++) {
      if (usedC[c] || usedReg[g[row][c]]) continue;
      let touch = false;
      for (let k = 0; k < placed.length; k++) {
        if (Math.abs(placed[k][0] - row) <= 1 && Math.abs(placed[k][1] - c) <= 1) {
          touch = true; break;
        }
      }
      if (touch) continue;
      const reg = g[row][c];
      usedC[c] = usedReg[reg] = true;
      placed.push([row, c]);
      solve(row + 1);
      placed.pop();
      usedC[c] = usedReg[reg] = false;
    }
  }
  solve(0);
  return count;
}

// ── Core generator ────────────────────────────────────────────────────────────
function generatePuzzle(baseSeed, size) {
  const N = size;
  for (let attempt = 0; attempt < 800; attempt++) {
    const s1 = ((baseSeed >>> 0) ^ (attempt * 2654435761 >>> 0)) >>> 0;
    const s2 = (s1 ^ 0xDEADBEEF) >>> 0;

    const sol = solveNQueens(N, mulberry32(s1));
    if (!sol) continue;

    const grid = buildRegions(N, sol, mulberry32(s2));
    if (!grid) continue;

    if (countSolutions(grid, N) === 1) {
      return { grid, solution: sol, seed: baseSeed, size: N };
    }
  }
  return null;
}

// ── Public API ────────────────────────────────────────────────────────────────
function generateDailyPuzzle(dateStr) {
  const ds   = dateStr || todayStr();
  const seed = dateSeed(ds);
  const num  = puzzleNumber(ds);
  const size = sizeForPuzzleNum(num);
  const p    = generatePuzzle(seed, size);
  if (p) p.puzzleNum = num;
  return p;
}

function generateRandomPuzzle(size) {
  const seed = (Math.random() * 0xFFFFFFFF) >>> 0;
  const N    = (size >= 5 && size <= 10) ? size : 7;
  const p    = generatePuzzle(seed, N);
  if (p) p.puzzleNum = null;
  return p;
}

function encodePuzzleToURL(puzzle) {
  const solStr  = puzzle.solution.join(',');
  const flatStr = puzzle.grid.flat().join(',');
  const payload = puzzle.size + '|' + solStr + '|' + flatStr;
  const encoded = btoa(payload);
  const url = new URL(window.location.href.split('?')[0]);
  url.searchParams.set('p', encoded);
  return url.toString();
}

function decodePuzzleFromURL() {
  try {
    const p = new URLSearchParams(window.location.search).get('p');
    if (!p) return null;
    const parts = atob(p).split('|');
    if (parts.length !== 3) return null;
    const size = parseInt(parts[0]);
    const sol  = parts[1].split(',').map(Number);
    const flat = parts[2].split(',').map(Number);
    if (isNaN(size) || sol.length !== size || flat.length !== size * size) return null;
    const grid = [];
    for (let r = 0; r < size; r++)
      grid.push(flat.slice(r * size, (r + 1) * size));
    return { grid, solution: sol, seed: null, size, puzzleNum: null };
  } catch (e) {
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
