import { mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
// Nonogram solver — my own implementation.
// Grid cells: 0 unknown, 1 filled, 2 empty. Row-major, width*height.
// Deterministic: all budgets are counted in work units, never wall clock.

export const U = 0, F = 1, E = 2;

// ---- one line, solved exactly -------------------------------------------
// line: array-like of U/F/E, length n. clue: array of block lengths.
// out: written with the cells every consistent placement agrees on.
// Returns false when no placement fits (contradiction).
export function solveLine(line, clue, out, sc) {
  const n = line.length, k = clue.length;
  // filledBefore[i] = filled cells in [0,i); emptyBefore likewise.
  const fb = sc.fb, eb = sc.eb;
  for (let i = 0; i < n; i++) {
    fb[i + 1] = fb[i] + (line[i] === F ? 1 : 0);
    eb[i + 1] = eb[i] + (line[i] === E ? 1 : 0);
  }
  const noF = (a, b) => fb[b] - fb[a] === 0;
  const noE = (a, b) => eb[b] - eb[a] === 0;
  // fwd[j*(n+1)+i]: blocks 0..j-1 fit inside cells [0,i).
  const W = n + 1, fwd = sc.fwd;
  fwd.fill(0, 0, (k + 1) * W); // scratch is reused: clear the slice this line uses
  for (let i = 0; i <= n; i++) fwd[i] = noF(0, i) ? 1 : 0;
  for (let j = 1; j <= k; j++) {
    const len = clue[j - 1], row = j * W;
    for (let i = 1; i <= n; i++) {
      let ok = fwd[row + i - 1] === 1 && line[i - 1] !== F;
      const s = i - len;
      if (!ok && s >= 0 && noE(s, i)) {
        if (j === 1) ok = fwd[s] === 1;
        else ok = s >= 1 && line[s - 1] !== F && fwd[(j - 1) * W + s - 1] === 1;
      }
      fwd[row + i] = ok ? 1 : 0;
    }
  }
  if (fwd[k * W + n] !== 1) return false;
  // bwd[j*(n+2)+i]: blocks j..k-1 fit inside cells [i,n).
  const W2 = n + 2, bwd = sc.bwd;
  bwd.fill(0, 0, (k + 1) * W2); // scratch is reused: clear the slice this line uses
  for (let i = 0; i <= n; i++) bwd[k * W2 + i] = noF(i, n) ? 1 : 0;
  for (let j = k - 1; j >= 0; j--) {
    const len = clue[j], row = j * W2;
    for (let i = n - 1; i >= 0; i--) {
      let ok = line[i] !== F && bwd[row + i + 1] === 1;
      const e = i + len;
      if (!ok && e <= n && noE(i, e)) {
        if (j === k - 1) ok = bwd[k * W2 + e] === 1;
        else ok = e < n && line[e] !== F && bwd[(j + 1) * W2 + e + 1] === 1;
      }
      bwd[row + i] = ok ? 1 : 0;
    }
  }
  // A cell may be empty when some split of the blocks leaves it out.
  const canE = sc.canE;
  for (let c = 0; c < n; c++) {
    canE[c] = 0;
    if (line[c] === F) continue;
    for (let j = 0; j <= k; j++) {
      if (fwd[j * W + c] === 1 && bwd[j * W2 + c + 1] === 1) { canE[c] = 1; break; }
    }
  }
  // Mark every cell some block placement covers.
  const mark = sc.mark;
  for (let c = 0; c <= n; c++) mark[c] = 0;
  for (let j = 0; j < k; j++) {
    const len = clue[j];
    for (let s = 0; s + len <= n; s++) {
      if (!noE(s, s + len)) continue;
      const left = j === 0 ? fwd[s] === 1
        : s >= 1 && line[s - 1] !== F && fwd[j * W + s - 1] === 1;
      if (!left) continue;
      const e = s + len;
      const right = j === k - 1 ? bwd[k * W2 + e] === 1
        : e < n && line[e] !== F && bwd[(j + 1) * W2 + e + 1] === 1;
      if (!right) continue;
      mark[s]++; mark[e]--;
    }
  }
  let run = 0;
  for (let c = 0; c < n; c++) {
    run += mark[c];
    const canF = run > 0, canEmpty = canE[c] === 1;
    if (!canF && !canEmpty) return false;
    out[c] = canF && canEmpty ? U : canF ? F : E;
  }
  return true;
}

// Count consistent placements of a line, capped at cap+1 (cap+1 means "more than cap").
export function countPlacements(line, clue, cap) {
  const n = line.length, k = clue.length;
  const fb = new Int32Array(n + 1), eb = new Int32Array(n + 1);
  for (let i = 0; i < n; i++) {
    fb[i + 1] = fb[i] + (line[i] === F ? 1 : 0);
    eb[i + 1] = eb[i] + (line[i] === E ? 1 : 0);
  }
  const noF = (a, b) => fb[b] - fb[a] === 0;
  const noE = (a, b) => eb[b] - eb[a] === 0;
  // ways[j][i]: placements of first j blocks inside [0,i), capped.
  const W = n + 1, ways = new Float64Array((k + 1) * W);
  for (let i = 0; i <= n; i++) ways[i] = noF(0, i) ? 1 : 0;
  for (let j = 1; j <= k; j++) {
    const len = clue[j - 1], row = j * W, prev = (j - 1) * W;
    for (let i = 1; i <= n; i++) {
      let v = 0;
      if (line[i - 1] !== F) v += ways[row + i - 1];
      const s = i - len;
      if (s >= 0 && noE(s, i)) {
        if (j === 1) v += ways[s];
        else if (s >= 1 && line[s - 1] !== F) v += ways[prev + s - 1];
      }
      ways[row + i] = v > cap ? cap + 1 : v;
    }
  }
  return ways[k * W + n];
}

// Enumerate every placement of a line as an array of cell values (length n).
// Caller must have checked countPlacements is small.
export function enumPlacements(line, clue, out) {
  const n = line.length, k = clue.length;
  const cur = new Array(n).fill(E);
  const rec = (j, pos) => {
    if (j === k) {
      // cells from the gap cell after the last block on must hold no FILLED
      const from = k > 0 ? pos - 1 : 0;
      for (let i = from; i < n; i++) if (line[i] === F) return;
      out.push(cur.slice());
      return;
    }
    const len = clue[j];
    // earliest start: after pos, first cell not EMPTY, and block cells not EMPTY
    for (let s = pos; s + len <= n; s++) {
      // the gap cell right before this block must not be FILLED (j>0);
      // a FILLED gap cell can be covered by no later start either
      if (j > 0 && line[s - 1] === F) break;
      let ok = true;
      for (let i = s; i < s + len; i++) if (line[i] === E) { ok = false; break; }
      if (!ok) continue;
      // cells [pos, s) must contain no FILLED (they stay empty)
      let bad = false;
      for (let i = pos; i < s; i++) if (line[i] === F) { bad = true; break; }
      if (bad) break;
      for (let i = s; i < s + len; i++) cur[i] = F;
      for (let i = pos; i < s; i++) cur[i] = E;
      rec(j + 1, s + len + 1);
      for (let i = s; i < s + len; i++) cur[i] = E;
      if (out.length > 100000) return;
    }
  };
  rec(0, 0);
  return out;
}

// Scratch buffers reused across line solves (no per-line allocation).
export function makeScratch(maxLen, maxBlocks) {
  return {
    fb: new Int32Array(maxLen + 1),
    eb: new Int32Array(maxLen + 1),
    fwd: new Uint8Array((maxBlocks + 1) * (maxLen + 1)),
    bwd: new Uint8Array((maxBlocks + 1) * (maxLen + 2)),
    canE: new Uint8Array(maxLen),
    mark: new Int32Array(maxLen + 1),
  };
}

// ---- whole puzzle --------------------------------------------------------
export function parsePuzzle(text) {
  const lines = text.trim().split('\n');
  const [w, h] = lines[0].trim().split(/\s+/).map(Number);
  const rows = [], cols = [];
  for (let y = 0; y < h; y++) {
    const t = lines[1 + y].trim();
    rows.push(t === '0' ? [] : t.split(/\s+/).map(Number));
  }
  for (let x = 0; x < w; x++) {
    const t = lines[1 + h + x].trim();
    cols.push(t === '0' ? [] : t.split(/\s+/).map(Number));
  }
  return { width: w, height: h, rows, cols };
}

export function gridToText(grid, w, h) {
  const out = [];
  for (let y = 0; y < h; y++) {
    let s = '';
    for (let x = 0; x < w; x++) s += grid[y * w + x] === F ? '#' : '.';
    out.push(s);
  }
  return out.join('\n') + '\n';
}

export function verifyPuzzle(puz, grid) {
  const { width: w, height: h, rows, cols } = puz;
  const clueOf = (cells) => {
    const r = []; let run = 0;
    for (const c of cells) {
      if (c === F) run++;
      else if (run > 0) { r.push(run); run = 0; }
    }
    if (run > 0) r.push(run);
    return r;
  };
  const same = (a, b) => a.length === b.length && a.every((v, i) => v === b[i]);
  for (let y = 0; y < h; y++)
    if (!same(clueOf(grid.subarray(y * w, (y + 1) * w)), rows[y])) return false;
  for (let x = 0; x < w; x++) {
    const col = [];
    for (let y = 0; y < h; y++) col.push(grid[y * w + x]);
    if (!same(clueOf(col), cols[x])) return false;
  }
  return true;
}

// Line solving to a fixed point. state: {grid, work} mutated in place.
// Returns 'solved' | 'stuck' | 'contradiction'. Budget in line-solve calls.
// dirtyRows/dirtyCols optionally limit the first pass to those lines.
export function propagate(puz, grid, budget, dirtyRows = null, dirtyCols = null) {
  const { width: W, height: H, rows, cols } = puz;
  const rowDirty = dirtyRows ?? new Uint8Array(H).fill(1);
  const colDirty = dirtyCols ?? new Uint8Array(W).fill(1);
  const rb = new Int8Array(W), ro = new Int8Array(W);
  const cb = new Int8Array(H), co = new Int8Array(H);
  const maxK = Math.max(...rows.map((r) => r.length), ...cols.map((c) => c.length));
  const sc = makeScratch(Math.max(W, H), maxK);
  let work = 0;
  for (let more = true; more;) {
    more = false;
    for (let y = 0; y < H; y++) {
      if (!rowDirty[y]) continue;
      rowDirty[y] = 0;
      let unk = 0;
      for (let x = 0; x < W; x++) { rb[x] = grid[y * W + x]; if (rb[x] === U) unk++; }
      if (unk === 0) continue;
      if (++work > budget) return { status: 'stuck', work };
      if (!solveLine(rb, rows[y], ro, sc)) return { status: 'contradiction', work };
      for (let x = 0; x < W; x++) if (ro[x] !== rb[x]) {
        grid[y * W + x] = ro[x]; colDirty[x] = 1; more = true;
      }
    }
    for (let x = 0; x < W; x++) {
      if (!colDirty[x]) continue;
      colDirty[x] = 0;
      let unk = 0;
      for (let y = 0; y < H; y++) { cb[y] = grid[y * W + x]; if (cb[y] === U) unk++; }
      if (unk === 0) continue;
      if (++work > budget) return { status: 'stuck', work };
      if (!solveLine(cb, cols[x], co, sc)) return { status: 'contradiction', work };
      for (let y = 0; y < H; y++) if (co[y] !== cb[y]) {
        grid[y * W + x] = co[y]; rowDirty[y] = 1; more = true;
      }
    }
  }
  for (let i = 0; i < grid.length; i++) if (grid[i] === U) return { status: 'stuck', work };
  return { status: verifyPuzzle(puz, grid) ? 'solved' : 'contradiction', work };
}

// Probing: line solve, then try every unknown cell both ways. A value that
// contradicts is ruled out; cells both trials agree on are set. Repeats until
// a full pass moves nothing. Mutates grid. Returns {status, work}.
export function probe(puz, grid, budget) {
  const { width: W, height: H } = puz;
  let work = 0;
  let r = propagate(puz, grid, budget);
  work += r.work;
  if (r.status !== 'stuck' || work > budget) return { status: r.status, work };
  const trial = (cell, value) => {
    const g = grid.slice();
    g[cell] = value;
    const dr = new Uint8Array(H), dc = new Uint8Array(W);
    dr[(cell / W) | 0] = 1; dc[cell % W] = 1;
    const t = propagate(puz, g, budget - work, dr, dc);
    return { grid: g, status: t.status, work: t.work };
  };
  for (let moved = true; moved;) {
    moved = false;
    for (let cell = 0; cell < grid.length; cell++) {
      if (grid[cell] !== U) continue;
      const a = trial(cell, F); work += a.work;
      if (a.status === 'solved') { grid.set(a.grid); return { status: 'solved', work }; }
      if (work > budget) return { status: 'stuck', work };
      const b = trial(cell, E); work += b.work;
      if (work > budget) return { status: 'stuck', work };
      if (b.status === 'solved' && a.status === 'contradiction') {
        grid.set(b.grid); return { status: 'solved', work };
      }
      if (a.status === 'contradiction' && b.status === 'contradiction')
        return { status: 'contradiction', work };
      let changed = false;
      if (a.status === 'contradiction') { grid.set(b.grid); changed = true; }
      else if (b.status === 'contradiction') { grid.set(a.grid); changed = true; }
      else {
        for (let i = 0; i < grid.length; i++) {
          if (grid[i] === U && a.grid[i] !== U && a.grid[i] === b.grid[i]) {
            grid[i] = a.grid[i]; changed = true;
          }
        }
        if (changed) {
          r = propagate(puz, grid, budget - work);
          work += r.work;
          if (r.status !== 'stuck') return { status: r.status, work };
        }
      }
      if (changed) moved = true;
    }
  }
  return { status: 'stuck', work };
}

// Depth-first search: branch on the line with the fewest placements (>1).
// budget: {lines} counters shared across the whole set; deterministic.
// A root probe first: when it leaves more than 1000 cells unknown, the
// puzzle is in the hard regime (single-cell probing finds nothing and the
// tree would burn the whole budget), so return the partial grid as-is.
export function search(puz, budget) {
  const { width: W, height: H, rows, cols } = puz;
  const grid = new Int8Array(W * H);
  const first = probe(puz, grid, budget.lines);
  budget.lines -= first.work;
  if (first.status === 'solved') return { grid, solved: true };
  if (first.status === 'contradiction' || budget.lines <= 0) return { grid, solved: false };
  let unk = 0;
  for (let i = 0; i < grid.length; i++) if (grid[i] === U) unk++;
  if (unk > 1000) return { grid, solved: false };
  const lineBuf = new Int8Array(Math.max(W, H));
  const lineOut = new Int8Array(Math.max(W, H));

  const visit = (g) => {
    if (budget.lines <= 0) return null;
    const r = probe(puz, g, budget.lines);
    budget.lines -= r.work;
    if (r.status === 'solved') return g;
    if (r.status === 'contradiction' || budget.lines <= 0) return null;
    // pick the line with the fewest placements (>1), capped search
    let best = null; // {isRow, idx, count, placements}
    const consider = (isRow, idx, cells, clue) => {
      const c = countPlacements(cells, clue, 64);
      if (c > 1 && c <= 64 && (best === null || c < best.count)) {
        best = { isRow, idx, count: c };
      }
    };
    for (let y = 0; y < H; y++) {
      let unk = 0;
      for (let x = 0; x < W; x++) { lineBuf[x] = g[y * W + x]; if (lineBuf[x] === U) unk++; }
      if (unk > 0) consider(true, y, lineBuf.subarray(0, W), rows[y]);
    }
    for (let x = 0; x < W; x++) {
      let unk = 0;
      for (let y = 0; y < H; y++) { lineBuf[y] = g[y * W + x]; if (lineBuf[y] === U) unk++; }
      if (unk > 0) consider(false, x, lineBuf.subarray(0, H), cols[x]);
    }
    if (best === null) {
      // No line has <=64 placements: branch on a single cell of the
      // shortest-unknown line (first unknown cell, filled first).
      let bi = -1, bn = Infinity;
      for (let y = 0; y < H; y++) {
        let n = 0, first = -1;
        for (let x = 0; x < W; x++) if (g[y * W + x] === U) { n++; if (first < 0) first = y * W + x; }
        if (n > 0 && n < bn) { bn = n; bi = first; }
      }
      for (const v of [F, E]) {
        const g2 = g.slice(); g2[bi] = v;
        const s = visit(g2);
        if (s) return s;
        if (budget.lines <= 0) return null;
      }
      return null;
    }
    // enumerate placements of the chosen line
    const cells = new Int8Array(best.isRow ? W : H);
    if (best.isRow) for (let x = 0; x < W; x++) cells[x] = g[best.idx * W + x];
    else for (let y = 0; y < H; y++) cells[y] = g[y * W + best.idx];
    const clue = best.isRow ? rows[best.idx] : cols[best.idx];
    const pls = enumPlacements(cells, clue, []);
    for (const p of pls) {
      const g2 = g.slice();
      if (best.isRow) for (let x = 0; x < W; x++) g2[best.idx * W + x] = p[x];
      else for (let y = 0; y < H; y++) g2[y * W + best.idx] = p[y];
      const s = visit(g2);
      if (s) return s;
      if (budget.lines <= 0) return null;
    }
    return null;
  };

  const solved = visit(grid);
  return { grid: solved ?? grid, solved: solved !== null };
}

// ---- driver: answer every instance of the set in one run ------------------
const I = process.env.MAKEFUN_INPUT_DIR ?? '/input';
const O = process.env.MAKEFUN_OUTPUT_DIR ?? '/output';
// Work budgets are counted in line solves, never wall clock, so two runs
// of the program write the same bytes.
const PER_PUZZLE_LINES = 150000;
const GLOBAL_LINES = 500000;
let left = GLOBAL_LINES;
for (const id of readdirSync(I).sort()) {
  const puz = parsePuzzle(readFileSync(join(I, id, 'puzzle.txt'), 'utf8'));
  const cap = Math.min(PER_PUZZLE_LINES, left);
  const budget = { lines: cap };
  const r = search(puz, budget);
  left -= cap - Math.max(0, budget.lines);
  if (left < 0) left = 0;
  mkdirSync(join(O, id), { recursive: true });
  writeFileSync(join(O, id, 'solution.txt'), gridToText(r.grid, puz.width, puz.height));
}
