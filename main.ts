// Entry point: solve every cube of the set and write its solution.txt.
// Input:  <input>/<id>/cube.txt    (54-letter facelet string)
// Output: <output>/<id>/solution.txt (space-separated moves, half-turn metric)
// The search budgets are fixed node counts, never clock readings, so two
// executions of this program write byte-identical output.
import { mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { Cube, moveName } from './cube.ts';
import { solveCube } from './solver.ts';
import { getTables } from './tables.ts';

const INPUT_DIR = process.env.MAKEFUN_INPUT_DIR ?? '/input';
const OUTPUT_DIR = process.env.MAKEFUN_OUTPUT_DIR ?? '/output';

/** Node budget per cube for the main attempt (the other attempts get a quarter). */
const NODE_BUDGET = 5_000_000;

function solveInstance(facelets: string): string {
  const cube = Cube.fromFacelets(facelets.trim());
  if (cube === null) return '';
  let moves = solveCube(cube, NODE_BUDGET);
  if (moves === null) moves = solveCube(cube, NODE_BUDGET * 4); // one bigger retry
  if (moves === null) return '';
  return moves.map(moveName).join(' ');
}

function main(): void {
  getTables(); // build the search tables once, before any instance is timed by work
  const ids = readdirSync(INPUT_DIR).sort();
  for (const id of ids) {
    const facelets = readFileSync(join(INPUT_DIR, id, 'cube.txt'), 'utf8');
    const answer = solveInstance(facelets);
    mkdirSync(join(OUTPUT_DIR, id), { recursive: true });
    writeFileSync(join(OUTPUT_DIR, id, 'solution.txt'), answer === '' ? '\n' : answer + '\n');
  }
}

main();
