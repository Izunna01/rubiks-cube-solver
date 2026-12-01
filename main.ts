// Entry point: solve every cube in MAKEFUN_INPUT_DIR, write solutions to
// MAKEFUN_OUTPUT_DIR/<id>/solution.txt. Deterministic, no network, no clock.
// Per cube: first a solution near 20 moves (move-order shift 5 first), then
// shorter attempts while the 10M-node pool lasts. Every solution is
// self-verified by replay before it is written.
import { mkdirSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { MOVE_NAMES, fromFacelets } from "./cube.ts";
import { buildTables } from "./tables.ts";
import { solve } from "./search.ts";

const I = process.env.MAKEFUN_INPUT_DIR ?? "/input";
const O = process.env.MAKEFUN_OUTPUT_DIR ?? "/output";
const T = buildTables();
for (const id of readdirSync(I).sort()) {
  const text = readFileSync(join(I, id, "cube.txt"), "utf8").trim();
  const cube = fromFacelets(text);
  let moves: number[] = [];
  if (cube) moves = solve(cube, T, { nodeBudget: 3000000, stage2Budget: 4500000, totalBudget: 10000000, firstTotal: 20, maxTotal: 22 });
  mkdirSync(join(O, id), { recursive: true });
  writeFileSync(join(O, id, "solution.txt"), moves.map((m) => MOVE_NAMES[m]).join(" ") + "\n");
}
