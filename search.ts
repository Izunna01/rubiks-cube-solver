// Two-phase IDA* solver: phase 1 (18 moves) fixes twist/flip/slice,
// phase 2 (10 moves: U,D quarters/halves + R2,L2,F2,B2) finishes.
// Coordinates are updated incrementally from the transition tables, moves
// apply with no allocation, and adjacent opposite-face pairs are kept in
// one canonical order (U/D, R/L, F/B commute, so U then D is skipped).
// Iterative deepening on total length: first solution, then shorter
// attempts while the node budget lasts. Deterministic: fixed budgets,
// fixed move order, no clock, no randomness.
import { applyMoveFrom, clone, isSolved, restoreState, saveState, solvesIt, type Cubie } from "./cube.ts";
import { cpIdx, flipIdx, h1, slIdx, sliceIdx, twistIdx, udIdx, type Tables } from "./tables.ts";

const P2 = [0, 1, 2, 9, 10, 11, 4, 13, 7, 16];
const FACE_OF = (m: number): number => (m / 3) | 0;
const OPP = [3, 4, 5, 0, 1, 2]; // opposite face of U,R,F,D,L,B

export interface SolveOpts {
  /** Per-attempt node cap for stage 1 (shift 5 gets the full cap, others 2/3). */
  nodeBudget: number;
  /** Per-attempt node cap for stage 2's shift 5 (default 4500000). */
  stage2Budget?: number;
  /** Per-cube node pool across all attempts (default: no pool). */
  totalBudget?: number;
  firstTotal: number; maxTotal: number;
  /** Run the improvement stage (default true). */
  stage2?: boolean;
}
export const stats = { nodes: 0, nodes1: 0, nodes2: 0, attempts: [] as number[] };
/** Merge/cancel adjacent same-face moves; returns a new, shorter-or-equal list. */
export function simplify(moves: number[]): number[] {
  const out: number[] = [];
  for (const m of moves) {
    const f = FACE_OF(m), p = (m % 3) + 1; // quarter-turns clockwise
    const n = out.length;
    if (n > 0 && FACE_OF(out[n - 1]) === f) {
      const prev = out[n - 1];
      const tot = ((prev % 3) + 1 + p) % 4;
      out.pop();
      if (tot === 1) out.push(f * 3);
      else if (tot === 2) out.push(f * 3 + 1);
      else if (tot === 3) out.push(f * 3 + 2);
    } else out.push(m);
  }
  return out;
}

export function solve(start: Cubie, T: Tables, opts: SolveOpts): number[] {
  const state = clone(start);
  const scratch: number[][] = [];
  for (let i = 0; i < 40; i++) scratch.push(new Array(40).fill(0));
  const path1: number[] = new Array(13).fill(0);
  const path2: number[] = new Array(20).fill(0);
  // Phase-1 coordinates held per depth (index 0 = start state).
  const twAt = new Int32Array(14), flAt = new Int32Array(14), slAt = new Int32Array(14);
  // Phase-2 coordinates held per depth.
  const cpAt = new Int32Array(21), udAt = new Int32Array(21), sl2At = new Int32Array(21);
  let nodes = 0;
  let nodes1 = 0, nodes2 = 0;
  let aborted = false;
  let found: number[] | null = null;
  let dfs2Len = 0;
  // Move-try order, rotated per attempt (deterministic lottery: different
  // orders find the first short solution after very different node counts).
  let shift = 0;
  let P2ORD: number[] = P2;
  const setShift = (s: number): void => {
    shift = ((s % 6) + 6) % 6;
    P2ORD = P2.map((_, i) => P2[(i + shift) % P2.length]);
  };
  // Node budget for the current attempt (pool-aware).
  let budget = opts.nodeBudget;

  const dfs2 = (d: number, limit: number, prevFace: number): boolean => {
    if (found || aborted) return false;
    nodes++; nodes2++;
    if (nodes > budget) { aborted = true; return false; }
    const a = T.cp[cpAt[d]], b = T.ud[udAt[d]], c = T.sl[sl2At[d]];
    const h = a > b ? (a > c ? a : c) : (b > c ? b : c);
    if (h === 0) { dfs2Len = d; return true; }
    if (d + h > limit || d === limit) return false;
    for (const m of P2ORD) {
      const f = FACE_OF(m);
      if (f === prevFace) continue;
      if (prevFace >= 0 && prevFace < 3 && f === OPP[prevFace]) continue;
      saveState(state, scratch[20 + d]);
      applyMoveFrom(state, m, scratch[20 + d]);
      cpAt[d + 1] = T.cpt[cpAt[d] * 18 + m];
      udAt[d + 1] = T.udt[udAt[d] * 18 + m];
      sl2At[d + 1] = T.slt[sl2At[d] * 18 + m];
      path2[d] = m;
      if (dfs2(d + 1, limit, f)) return true;
      restoreState(state, scratch[20 + d]);
      if (aborted) return false;
    }
    return false;
  };

  const dfs1 = (d: number, p1limit: number, total: number, prevFace: number): boolean => {
    if (found || aborted) return false;
    nodes++; nodes1++;
    if (nodes > budget) { aborted = true; return false; }
    const a = T.twistFlip[flAt[d] * 2187 + twAt[d]];
    const b = T.twistSlice[slAt[d] * 2187 + twAt[d]];
    const c = T.flipSlice[slAt[d] * 2048 + flAt[d]];
    const h = a > b ? (a > c ? a : c) : (b > c ? b : c);
    if (h === 0) {
      cpAt[0] = cpIdx(state.cp);
      udAt[0] = udIdx(state.ep);
      sl2At[0] = slIdx(state.ep);
      if (dfs2(0, total - d, -1)) {
        found = path1.slice(0, d).concat(path2.slice(0, dfs2Len));
        return true;
      }
      if (aborted) return false;
    }
    if (d + h > p1limit || d === p1limit) return false;
    for (let i = 0; i < 18; i++) {
      const m = (i + shift * 3) % 18;
      const f = FACE_OF(m);
      if (f === prevFace) continue;
      if (prevFace >= 0 && prevFace < 3 && f === OPP[prevFace]) continue;
      saveState(state, scratch[d]);
      applyMoveFrom(state, m, scratch[d]);
      twAt[d + 1] = T.tt[twAt[d] * 18 + m];
      flAt[d + 1] = T.ft[flAt[d] * 18 + m];
      slAt[d + 1] = T.st[slAt[d] * 18 + m];
      path1[d] = m;
      if (dfs1(d + 1, p1limit, total, f)) return true;
      restoreState(state, scratch[d]);
      if (aborted) return false;
    }
    return false;
  };

  if (isSolved(start)) return [];
  stats.attempts = [];
  const lb = h1(start, T);
  let best: number[] | null = null;
  let totalNodes = 0, totalNodes1 = 0, totalNodes2 = 0;
  let pool = opts.totalBudget ?? Infinity;
  // One bounded search at a given total length, move-order shift and cap.
  // Resets the working state first: a successful search unwinds without
  // restoring it. The cap is also limited by the remaining pool.
  const attempt = (total: number, sh: number, cap: number): number[] | null => {
    if (pool <= 0) return null;
    setShift(sh);
    budget = Math.min(cap, pool);
    const fresh = clone(start);
    state.cp = fresh.cp; state.co = fresh.co; state.ep = fresh.ep; state.eo = fresh.eo;
    twAt[0] = twistIdx(state.co);
    flAt[0] = flipIdx(state.eo);
    slAt[0] = sliceIdx(state.ep);
    nodes = 0; nodes1 = 0; nodes2 = 0; aborted = false; found = null;
    dfs1(0, Math.min(total, 12), total, -1);
    pool -= nodes;
    totalNodes += nodes; totalNodes1 += nodes1; totalNodes2 += nodes2;
    stats.attempts.push(nodes);
    return found ? simplify(found) : null;
  };
  // Stage 1: first solution, starting near the expected optimum.
  // Shift 5 first (it found every tested optimum fastest), then 4, 3.
  const cap1 = (sh: number): number => (sh === 5 ? opts.nodeBudget : (opts.nodeBudget * 2) / 3);
  for (let total = Math.max(opts.firstTotal, lb); total <= opts.maxTotal && !best; total++) {
    for (const sh of [5, 4, 3]) {
      best = attempt(total, sh, cap1(sh));
      if (best) break;
    }
  }
  stats.nodes = totalNodes; stats.nodes1 = totalNodes1; stats.nodes2 = totalNodes2;
  if (!best) return []; // unreachable in practice; main.ts still writes an answer
  // Stage 2: try shorter totals while the budget allows, shift 5 then 4.
  if (opts.stage2 === false) {
    if (!solvesIt(start, best)) return [];
    return best;
  }
  while (best.length > lb && pool > 0) {
    const target = best.length - 1;
    let improved = false;
    const cap2 = (sh: number): number => (sh === 5 ? (opts.stage2Budget ?? 4500000) : 2000000);
    for (const sh of [5, 4]) {
      const cand = attempt(target, sh, cap2(sh));
      if (cand && cand.length < best.length && solvesIt(start, cand)) { best = cand; improved = true; break; }
    }
    if (!improved) break;
  }
  stats.nodes = totalNodes; stats.nodes1 = totalNodes1; stats.nodes2 = totalNodes2;
  if (!solvesIt(start, best)) return [];
  return best;
}
