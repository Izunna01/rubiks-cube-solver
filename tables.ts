// Pruning tables for two-phase search, built at runtime by BFS.
// Coordinates: corner twist (2187), edge flip (2048), slice positions (495),
// corner perm (40320), UD-edge perm (40320), slice-edge perm (24).
// Twist+flip are also combined into one 2048*2187 table for a tighter phase-1 bound.
import { MOVES, type Cubie } from "./cube.ts";

const C: number[][] = [];
for (let n = 0; n <= 12; n++) {
  C[n] = [];
  for (let k = 0; k <= 12; k++) C[n][k] = k === 0 ? 1 : k > n ? 0 : C[n - 1][k - 1] + C[n - 1][k];
}

// --- coordinate encoders (each a bijection on its coordinate space) ---
export function twistIdx(co: number[]): number {
  let v = 0;
  for (let i = 0; i < 7; i++) v = v * 3 + co[i];
  return v;
}
export function flipIdx(eo: number[]): number {
  let v = 0;
  for (let i = 0; i < 11; i++) v = v * 2 + eo[i];
  return v;
}
export function sliceIdx(ep: number[]): number {
  const p: number[] = [];
  for (let i = 0; i < 12; i++) if (ep[i] >= 8) p.push(i);
  return C[p[0]][1] + C[p[1]][2] + C[p[2]][3] + C[p[3]][4];
}
function permIdx(a: number[], n: number): number {
  let v = 0;
  for (let i = 0; i < n; i++) {
    let c = 0;
    for (let j = i + 1; j < n; j++) if (a[j] < a[i]) c++;
    v = v * (n - i) + c;
  }
  return v;
}
export function cpIdx(cp: number[]): number { return permIdx(cp, 8); }
export function epIdx(ep: number[]): number { return permIdx(ep, 12); }
export function udIdx(ep: number[]): number { return permIdx(ep.slice(0, 8), 8); }
export function slIdx(ep: number[]): number {
  const a = [ep[8] - 8, ep[9] - 8, ep[10] - 8, ep[11] - 8];
  return permIdx(a, 4);
}

// --- coordinate representatives (decode an index back to a cubie) ---
function twistRep(idx: number): number[] {
  const co = new Array(8).fill(0);
  let s = 0;
  for (let i = 6; i >= 0; i--) { co[i] = idx % 3; s += co[i]; idx = (idx / 3) | 0; }
  co[7] = (3 - (s % 3)) % 3;
  return co;
}
function flipRep(idx: number): number[] {
  const eo = new Array(12).fill(0);
  for (let i = 10; i >= 0; i--) { eo[i] = idx % 2; idx = (idx / 2) | 0; }
  let s = 0;
  for (let i = 0; i < 11; i++) s += eo[i];
  eo[11] = s % 2;
  return eo;
}
function sliceRep(idx: number): number[] {
  // Unrank the combination: positions p0<p1<p2<p3 with idx = sum C(pi, i+1).
  const p = [0, 0, 0, 0];
  let rem = idx;
  for (let k = 3; k >= 0; k--) {
    let v = k;
    while (C[v + 1][k + 1] <= rem) v++;
    p[k] = v;
    rem -= C[v][k + 1];
  }
  const ep = new Array(12).fill(-1);
  let n = 0;
  for (let i = 0; i < 12; i++) if (p.includes(i)) { ep[i] = 8 + p.indexOf(i); } else { ep[i] = n++; }
  return ep;
}
function permRep(idx: number, n: number, base: number): number[] {
  const vals: number[] = [];
  for (let i = 0; i < n; i++) vals.push(base + i);
  const a = new Array(n);
  for (let i = 0; i < n; i++) {
    const f = fact(n - 1 - i);
    const q = (idx / f) | 0;
    idx -= q * f;
    a[i] = vals.splice(q, 1)[0];
  }
  return a;
}
const FACT = [1, 1, 2, 6, 24, 120, 720, 5040, 40320];
function fact(n: number): number { return FACT[n]; }

// --- move transitions for one coordinate, as a flat [state*18+move] table ---
function transTwist(): Uint16Array {
  const t = new Uint16Array(2187 * 18);
  const nc = new Array(8);
  for (let s = 0; s < 2187; s++) {
    const co = twistRep(s);
    for (let m = 0; m < 18; m++) {
      const M = MOVES[m];
      for (let i = 0; i < 8; i++) nc[i] = (co[M.cp[i]] + M.co[i]) % 3;
      t[s * 18 + m] = twistIdx(nc);
    }
  }
  return t;
}
function transFlip(): Uint16Array {
  const t = new Uint16Array(2048 * 18);
  const ne = new Array(12);
  for (let s = 0; s < 2048; s++) {
    const eo = flipRep(s);
    for (let m = 0; m < 18; m++) {
      const M = MOVES[m];
      for (let i = 0; i < 12; i++) ne[i] = (eo[M.ep[i]] + M.eo[i]) % 2;
      t[s * 18 + m] = flipIdx(ne);
    }
  }
  return t;
}
function transSlice(): Uint16Array {
  const t = new Uint16Array(495 * 18);
  const ne = new Array(12);
  for (let s = 0; s < 495; s++) {
    const ep = sliceRep(s);
    for (let m = 0; m < 18; m++) {
      const M = MOVES[m];
      for (let i = 0; i < 12; i++) ne[i] = ep[M.ep[i]];
      t[s * 18 + m] = sliceIdx(ne);
    }
  }
  return t;
}
function transCp(): Uint16Array {
  const t = new Uint16Array(40320 * 18);
  const nc = new Array(8);
  for (let s = 0; s < 40320; s++) {
    const cp = permRep(s, 8, 0);
    for (let m = 0; m < 18; m++) {
      const M = MOVES[m];
      for (let i = 0; i < 8; i++) nc[i] = cp[M.cp[i]];
      t[s * 18 + m] = cpIdx(nc);
    }
  }
  return t;
}
function transUd(moves: number[]): Uint16Array {
  const t = new Uint16Array(40320 * 18);
  const ne = new Array(8);
  for (let s = 0; s < 40320; s++) {
    const ep = permRep(s, 8, 0);
    for (let m = 0; m < 18; m++) {
      const M = MOVES[m];
      for (let i = 0; i < 8; i++) ne[i] = ep[M.ep[i]];
      t[s * 18 + m] = permIdx(ne, 8);
    }
  }
  return t;
}
function transSl(moves: number[]): Uint16Array {
  const t = new Uint16Array(24 * 18);
  const ne = new Array(4);
  for (let s = 0; s < 24; s++) {
    const ep = permRep(s, 4, 8);
    for (let m = 0; m < 18; m++) {
      const M = MOVES[m];
      for (let i = 0; i < 4; i++) ne[i] = ep[M.ep[8 + i] - 8];
      t[s * 18 + m] = permIdx(ne, 4);
    }
  }
  return t;
}

function bfs(size: number, trans: Uint16Array, moves: number[], start = 0): Int8Array {
  const d = new Int8Array(size).fill(-1);
  d[start] = 0;
  const q = new Int32Array(size);
  let h = 0, tl = 1;
  q[0] = start;
  while (h < tl) {
    const s = q[h++];
    const nd = d[s] + 1;
    for (const m of moves) {
      const ns = trans[s * 18 + m];
      if (d[ns] < 0) { d[ns] = nd; q[tl++] = ns; }
    }
  }
  return d;
}

/** BFS for a pairwise combined table: index = coordB * sub + coordA.
 * The solved state is coordA = 0, coordB = 494 (slice edges home). */
function buildPair(size: number, sub: number, transA: Uint16Array, transB: Uint16Array): Int8Array {
  const d = new Int8Array(size).fill(-1);
  const start = 494 * sub;
  d[start] = 0;
  const q = new Int32Array(size);
  let h = 0, tl = 1;
  q[0] = start;
  while (h < tl) {
    const s = q[h++];
    const a = s % sub, b = (s / sub) | 0;
    const nd = d[s] + 1;
    for (let m = 0; m < 18; m++) {
      const ns = transB[b * 18 + m] * sub + transA[a * 18 + m];
      if (d[ns] < 0) { d[ns] = nd; q[tl++] = ns; }
    }
  }
  return d;
}

export interface Tables {
  twist: Int8Array; flip: Int8Array; slice: Int8Array;
  twistFlip: Int8Array; cp: Int8Array; ud: Int8Array; sl: Int8Array;
  /** Move transition tables, flat [state*18+move]: twist, flip, slice, corner perm, UD-edge perm, slice-edge perm. */
  tt: Uint16Array; ft: Uint16Array; st: Uint16Array; cpt: Uint16Array; udt: Uint16Array; slt: Uint16Array;
  /** Pairwise combined phase-1 tables: twist+slice (495*2187), flip+slice (495*2048). */
  twistSlice: Int8Array; flipSlice: Int8Array;
}

export function buildTables(): Tables {
  const ALL18 = [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15, 16, 17];
  const P2 = [0, 1, 2, 9, 10, 11, 4, 13, 7, 16]; // U,D quarter/half + R2,L2,F2,B2
  const tt = transTwist(), ft = transFlip(), st = transSlice();
  const cpt = transCp(), udt = transUd(P2), slt = transSl(P2);
  const twist = bfs(2187, tt, ALL18);
  const flip = bfs(2048, ft, ALL18);
  const slice = bfs(495, st, ALL18, 494); // solved slice edges sit at positions 8..11
  const cp = bfs(40320, cpt, P2);
  const ud = bfs(40320, udt, P2);
  const sl = bfs(24, slt, P2);
  // Combined twist+flip table: index flip*2187+twist, BFS with the two transition tables.
  const N = 2048 * 2187;
  const tf = new Int8Array(N).fill(-1);
  tf[0] = 0;
  const q = new Int32Array(N);
  let h = 0, tl = 1;
  q[0] = 0;
  while (h < tl) {
    const s = q[h++];
    const fl = (s / 2187) | 0, tw = s % 2187;
    const nd = tf[s] + 1;
    for (let m = 0; m < 18; m++) {
      const ns = ft[fl * 18 + m] * 2187 + tt[tw * 18 + m];
      if (tf[ns] < 0) { tf[ns] = nd; q[tl++] = ns; }
    }
  }
  // Pairwise combined tables with slice, for a tighter phase-1 bound.
  const ts = buildPair(495 * 2187, 2187, tt, st);
  const fs = buildPair(495 * 2048, 2048, ft, st);
  return { twist, flip, slice, twistFlip: tf, cp, ud, sl, tt, ft, st, cpt, udt, slt, twistSlice: ts, flipSlice: fs };
}

/** Phase-1 heuristic for a state: max of the three pairwise combined tables. */
export function h1(c: Cubie, T: Tables): number {
  const tw = twistIdx(c.co), fl = flipIdx(c.eo), sl = sliceIdx(c.ep);
  const a = T.twistFlip[fl * 2187 + tw];
  const b = T.twistSlice[sl * 2187 + tw];
  const d = T.flipSlice[sl * 2048 + fl];
  return a > b ? (a > d ? a : d) : (b > d ? b : d);
}

/** Phase-2 heuristic for a phase-1-solved state. */
export function h2(c: Cubie, T: Tables): number {
  const a = T.cp[cpIdx(c.cp)];
  const b = T.ud[udIdx(c.ep)];
  const d = T.sl[slIdx(c.ep)];
  return a > b ? (a > d ? a : d) : (b > d ? b : d);
}
