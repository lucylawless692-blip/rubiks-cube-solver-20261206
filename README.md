# Rubik's Cube Solver — two-phase with length optimisation

An original solver for the make.fun bounty "Build the best Rubik's Cube
solver, 6 December 2026", written from scratch in TypeScript for Node 22
(no dependencies; all tables are generated at start-up, nothing is shipped
as data and nothing is read from outside the repository).

## How it works

- `cube.ts` — a cubie model of the 3x3x3 (corners/edges, permutations and
  orientations), facelet-string parsing in Kociemba's order, the two-phase
  coordinates (twist, flip, slice, permutation ranks) and the 18 half-turn
  metric moves as composed cubie transforms.
- `tables.ts` — move tables for every coordinate plus BFS pruning tables
  (slice×flip and slice×twist for phase 1; corner×slicePerm and
  edge×slicePerm for phase 2), all generated in about a second at start-up
  from raw array compositions.
- `solver.ts` — a Kociemba-style two-phase IDA* search with three twists:
  1. **Total-length optimisation.** After a first solution, the search is
     repeated with a shrinking total-length target. Phase 1 may run to 14
     moves when paired with a short phase 2 — the winning shape for this
     competition's shallow scrambles (16–18 moves), where a long phase 1
     that nearly undoes the scramble leaves a 3–5 move finish.
  2. **Three phase-1 axes.** The cube is also solved on the other two axes
     via whole-cube rotations (position permutations of the facelet string,
     derived from the net's 3D geometry), and as its own inverse; every
     candidate is verified on the original cube before it can win.
  3. **Deterministic budgets.** All search is bounded by fixed node counts,
     never by the clock, so two executions write byte-identical answers.
     Neighbouring same-face turns are merged before output.
- `main.ts` — reads every `<input>/<id>/cube.txt`, solves it, and writes
  `<output>/<id>/solution.txt` in the stated format.

## Practice results

On the kit's practice set, scored with the kit's own scorer
(`program/scorer/score.ts`) against the practice reference:

- This entry: **687,728 / 1,000,000** (all 10 instances answered; solutions
  of 16–20 moves)
- House baseline (make.fun's two-phase 1.0.0, same set, same scorer):
  **585,405 / 1,000,000**

Full-set runtime is about 13 s on one core, well inside the 60 s wall
(about 1.5 s of that is table generation).
