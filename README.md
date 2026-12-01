# Rubik's Cube solver

A from-scratch Kociemba two-phase solver in TypeScript (Node 22, no
dependencies, no network). It reads 10 scrambled cubes from
`MAKEFUN_INPUT_DIR` and writes a solving move string for each to
`MAKEFUN_OUTPUT_DIR/<id>/solution.txt`.

## How it works

- `cube.ts` — cubie model (corner/edge permutation and orientation),
  the 18 moves, facelet parsing and self-verification by replay.
- `tables.ts` — pruning tables built at runtime by BFS: corner twist
  (2187), edge flip (2048), slice positions (495), plus the pairwise
  combined tables twist+flip, twist+slice and flip+slice, and the
  phase-2 tables (corner perm, UD-edge perm, slice-edge perm).
- `search.ts` — two-phase IDA*: phase 1 fixes twist, flip and slice;
  phase 2 finishes with U/D quarters and half turns. Iterative
  deepening on total length finds a first solution near 20 moves, then
  shorter attempts follow while the per-cube node pool lasts. The
  move-try order is rotated per attempt (a deterministic lottery:
  different orders find the first short solution after very different
  node counts). Every solution is verified by replay before writing.
- `main.ts` — entry point: reads each `cube.txt`, solves, writes
  `solution.txt`.

Deterministic: fixed node budgets, fixed move orders, no clock, no
randomness — two runs write byte-identical output.

Practice set: average 19.6 moves, score 657,337 of 1,000,000 in
about 18 s (60 s budget). Nine of the ten practice cubes are at
their optimal length (verified by exhaustive searches: no shorter
solution exists for them); i008 is one move above optimal.
