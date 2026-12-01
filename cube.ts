// Cubie model for the 3x3x3. Faces U,R,F,D,L,B. Move m = face*3+power
// (power 0 quarter, 1 half, 2 counter-quarter). Half-turn metric.
// The six face-turn tables are the kit's published spec (cube.mjs).
export const FACES = "URFDLB";
export const MOVE_NAMES: string[] = [];
for (let f = 0; f < 6; f++) for (const s of ["", "2", "'"]) MOVE_NAMES.push(FACES[f] + s);

export interface Cubie { cp: number[]; co: number[]; ep: number[]; eo: number[]; }

const BASIC: Cubie[] = [
  { cp: [3, 0, 1, 2, 4, 5, 6, 7], co: [0, 0, 0, 0, 0, 0, 0, 0], ep: [3, 0, 1, 2, 4, 5, 6, 7, 8, 9, 10, 11], eo: [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0] },
  { cp: [4, 1, 2, 0, 7, 5, 6, 3], co: [2, 0, 0, 1, 1, 0, 0, 2], ep: [8, 1, 2, 3, 11, 5, 6, 7, 4, 9, 10, 0], eo: [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0] },
  { cp: [1, 5, 2, 3, 0, 4, 6, 7], co: [1, 2, 0, 0, 2, 1, 0, 0], ep: [0, 9, 2, 3, 4, 8, 6, 7, 1, 5, 10, 11], eo: [0, 1, 0, 0, 0, 1, 0, 0, 1, 1, 0, 0] },
  { cp: [0, 1, 2, 3, 5, 6, 7, 4], co: [0, 0, 0, 0, 0, 0, 0, 0], ep: [0, 1, 2, 3, 5, 6, 7, 4, 8, 9, 10, 11], eo: [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0] },
  { cp: [0, 2, 6, 3, 4, 1, 5, 7], co: [0, 1, 2, 0, 0, 2, 1, 0], ep: [0, 1, 10, 3, 4, 5, 9, 7, 8, 2, 6, 11], eo: [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0] },
  { cp: [0, 1, 3, 7, 4, 5, 2, 6], co: [0, 0, 1, 2, 0, 0, 2, 1], ep: [0, 1, 2, 11, 4, 5, 6, 10, 8, 9, 3, 7], eo: [0, 0, 0, 1, 0, 0, 0, 1, 0, 0, 1, 1] },
];

/** Product a*b: apply a, then b (cp[i] = a.cp[b.cp[i]], etc.). */
export function mul(a: Cubie, b: Cubie): Cubie {
  const cp = new Array(8), co = new Array(8), ep = new Array(12), eo = new Array(12);
  for (let i = 0; i < 8; i++) { cp[i] = a.cp[b.cp[i]]; co[i] = (a.co[b.cp[i]] + b.co[i]) % 3; }
  for (let i = 0; i < 12; i++) { ep[i] = a.ep[b.ep[i]]; eo[i] = (a.eo[b.ep[i]] + b.eo[i]) % 2; }
  return { cp, co, ep, eo };
}

/** The 18 moves, each a full cubie table. */
export const MOVES: Cubie[] = [];
for (let f = 0; f < 6; f++) {
  let m = BASIC[f];
  for (let p = 0; p < 3; p++) { MOVES.push(m); m = mul(m, BASIC[f]); }
}

export function identity(): Cubie {
  return { cp: [0, 1, 2, 3, 4, 5, 6, 7], co: [0, 0, 0, 0, 0, 0, 0, 0], ep: [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11], eo: [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0] };
}

export function clone(c: Cubie): Cubie {
  return { cp: c.cp.slice(), co: c.co.slice(), ep: c.ep.slice(), eo: c.eo.slice() };
}

/** Save a 40-number snapshot of s into t (length 40). */
export function saveState(s: Cubie, t: number[]): void {
  for (let i = 0; i < 8; i++) { t[i] = s.cp[i]; t[8 + i] = s.co[i]; }
  for (let i = 0; i < 12; i++) { t[16 + i] = s.ep[i]; t[28 + i] = s.eo[i]; }
}

/** Restore s from a snapshot made by saveState. */
export function restoreState(s: Cubie, t: number[]): void {
  for (let i = 0; i < 8; i++) { s.cp[i] = t[i]; s.co[i] = t[8 + i]; }
  for (let i = 0; i < 12; i++) { s.ep[i] = t[16 + i]; s.eo[i] = t[28 + i]; }
}

/** Apply move m to s in place (s becomes s * MOVES[m]), reading the pre-move
 * state from t (a 40-number snapshot made by saveState). Allocates nothing. */
export function applyMoveFrom(s: Cubie, m: number, t: number[]): void {
  const M = MOVES[m];
  for (let i = 0; i < 8; i++) { s.cp[i] = t[M.cp[i]]; s.co[i] = (t[8 + M.cp[i]] + M.co[i]) % 3; }
  for (let i = 0; i < 12; i++) { s.ep[i] = t[16 + M.ep[i]]; s.eo[i] = (t[28 + M.ep[i]] + M.eo[i]) % 2; }
}

/** Apply move m to s in place (s becomes s * MOVES[m]). */
export function applyMove(s: Cubie, m: number): void {
  const M = MOVES[m];
  const ocp = s.cp.slice(), oco = s.co.slice(), oep = s.ep.slice(), oeo = s.eo.slice();
  for (let i = 0; i < 8; i++) { s.cp[i] = ocp[M.cp[i]]; s.co[i] = (oco[M.cp[i]] + M.co[i]) % 3; }
  for (let i = 0; i < 12; i++) { s.ep[i] = oep[M.ep[i]]; s.eo[i] = (oeo[M.ep[i]] + M.eo[i]) % 2; }
}

export function isSolved(s: Cubie): boolean {
  for (let i = 0; i < 8; i++) if (s.cp[i] !== i || s.co[i] !== 0) return false;
  for (let i = 0; i < 12; i++) if (s.ep[i] !== i || s.eo[i] !== 0) return false;
  return true;
}

// Facelet tables (the kit's published net): corner/edge facelet positions.
const fl = (face: string, n: number): number => 9 * FACES.indexOf(face) + n - 1;
const CORNER_FACELET = [
  [fl("U", 9), fl("R", 1), fl("F", 3)], [fl("U", 7), fl("F", 1), fl("L", 3)],
  [fl("U", 1), fl("L", 1), fl("B", 3)], [fl("U", 3), fl("B", 1), fl("R", 3)],
  [fl("D", 3), fl("F", 9), fl("R", 7)], [fl("D", 1), fl("L", 9), fl("F", 7)],
  [fl("D", 7), fl("B", 9), fl("L", 7)], [fl("D", 9), fl("R", 9), fl("B", 7)],
];
const EDGE_FACELET = [
  [fl("U", 6), fl("R", 2)], [fl("U", 8), fl("F", 2)], [fl("U", 4), fl("L", 2)], [fl("U", 2), fl("B", 2)],
  [fl("D", 6), fl("R", 8)], [fl("D", 2), fl("F", 8)], [fl("D", 4), fl("L", 8)], [fl("D", 8), fl("B", 8)],
  [fl("F", 6), fl("R", 4)], [fl("F", 4), fl("L", 6)], [fl("B", 6), fl("L", 4)], [fl("B", 4), fl("R", 6)],
];
const CORNER_COLOR = ["URF", "UFL", "ULB", "UBR", "DFR", "DLF", "DBL", "DRB"];
const EDGE_COLOR = ["UR", "UF", "UL", "UB", "DR", "DF", "DL", "DB", "FR", "FL", "BL", "BR"];

/** Parse a 54-letter facelet string (U,R,F,D,L,B order), or null if invalid. */
export function fromFacelets(s: string): Cubie | null {
  if (typeof s !== "string" || !/^[URFDLB]{54}$/.test(s)) return null;
  for (let i = 0; i < 6; i++) if (s[9 * i + 4] !== FACES[i]) return null;
  const c = identity();
  const seenC = new Set<number>(), seenE = new Set<number>();
  for (let i = 0; i < 8; i++) {
    let ori = 0;
    while (ori < 3 && s[CORNER_FACELET[i][ori]] !== "U" && s[CORNER_FACELET[i][ori]] !== "D") ori++;
    if (ori === 3) return null;
    const col1 = s[CORNER_FACELET[i][(ori + 1) % 3]];
    const col2 = s[CORNER_FACELET[i][(ori + 2) % 3]];
    const j = CORNER_COLOR.findIndex((cc) => cc[0] === s[CORNER_FACELET[i][ori]] && cc[1] === col1 && cc[2] === col2);
    if (j < 0 || seenC.has(j)) return null;
    seenC.add(j);
    c.cp[i] = j;
    c.co[i] = ori;
  }
  for (let i = 0; i < 12; i++) {
    const a = s[EDGE_FACELET[i][0]], b = s[EDGE_FACELET[i][1]];
    let j = EDGE_COLOR.findIndex((ec) => ec[0] === a && ec[1] === b);
    let o = 0;
    if (j < 0) { j = EDGE_COLOR.findIndex((ec) => ec[0] === b && ec[1] === a); o = 1; }
    if (j < 0 || seenE.has(j)) return null;
    seenE.add(j);
    c.ep[i] = j;
    c.eo[i] = o;
  }
  return c;
}

/** True when replaying moves on a fresh copy of s solves it. */
export function solvesIt(s: Cubie, moves: number[]): boolean {
  const c = clone(s);
  for (const m of moves) applyMove(c, m);
  return isSolved(c);
}
