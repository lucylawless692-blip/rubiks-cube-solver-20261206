// Move tables and pruning tables for the two-phase search, generated at
// start-up from the cubie model in cube.ts (nothing is shipped as data).
// Tables are built with raw array compositions against the 18 composed move
// transforms, which keeps start-up near a second.
import {
  Cube, MOVE_CUBES, TWIST_N, FLIP_N, SLICE_N, PERM_N, SLICE_GOAL,
  twistCoord, flipCoord, sliceCoord, cornerPermCoord, edgePermCoord, slicePermCoord,
  cubeFromTwist, cubeFromFlip, cubeFromSlice, permUnrank,
} from './cube.ts';

export const MOVES = 18;
/** Phase 2 turns: U, U2, U', D, D2, D', R2, F2, L2, B2 as move numbers. */
export const PHASE2_MOVES = [0, 1, 2, 9, 10, 11, 4, 7, 13, 16];

interface State { cp: number[]; co: number[]; ep: number[]; eo: number[] }

function compose(s: State, m: number, out: State): void {
  const M = MOVE_CUBES[m];
  for (let i = 0; i < 8; i++) { out.cp[i] = s.cp[M.cp[i]]; out.co[i] = (s.co[M.cp[i]] + M.co[i]) % 3; }
  for (let i = 0; i < 12; i++) { out.ep[i] = s.ep[M.ep[i]]; out.eo[i] = (s.eo[M.ep[i]] + M.eo[i]) % 2; }
}

function buildCoordMove(n: number, make: (coord: number) => Cube, read: (c: Cube) => number): Uint16Array {
  const table = new Uint16Array(n * MOVES);
  const probe = new Cube();
  const s: State = { cp: new Array(8), co: new Array(8), ep: new Array(12), eo: new Array(12) };
  const o: State = { cp: new Array(8), co: new Array(8), ep: new Array(12), eo: new Array(12) };
  for (let coord = 0; coord < n; coord++) {
    const c = make(coord);
    s.cp = c.cp; s.co = c.co; s.ep = c.ep; s.eo = c.eo;
    for (let m = 0; m < MOVES; m++) {
      compose(s, m, o);
      probe.cp = o.cp; probe.co = o.co; probe.ep = o.ep; probe.eo = o.eo;
      table[coord * MOVES + m] = read(probe);
    }
  }
  return table;
}

/** BFS distances over a pair of coordinates driven by two move tables. */
function buildPrune(
  na: number, nb: number,
  moveA: Uint16Array, moveB: Uint16Array,
  moves: number[], goalA: number, goalB: number,
): Uint8Array {
  const dist = new Uint8Array(na * nb).fill(255);
  const start = goalA * nb + goalB;
  dist[start] = 0;
  let frontier = [start];
  let depth = 0;
  while (frontier.length > 0) {
    const next: number[] = [];
    depth++;
    for (const s of frontier) {
      const a = (s / nb) | 0; const b = s % nb;
      for (const m of moves) {
        const ns = moveA[a * MOVES + m] * nb + moveB[b * MOVES + m];
        if (dist[ns] === 255) { dist[ns] = depth; next.push(ns); }
      }
    }
    frontier = next;
  }
  return dist;
}

export interface Tables {
  twistMove: Uint16Array; flipMove: Uint16Array; sliceMove: Uint16Array;
  cornerMove: Uint16Array; edgeMove: Uint16Array; slicePermMove: Uint16Array;
  pruneSliceFlip: Uint8Array; pruneSliceTwist: Uint8Array;
  pruneCornerSlice: Uint8Array; pruneEdgeSlice: Uint8Array;
}

let cached: Tables | null = null;

export function getTables(): Tables {
  if (cached) return cached;
  const twistMove = buildCoordMove(TWIST_N, cubeFromTwist, twistCoord);
  const flipMove = buildCoordMove(FLIP_N, cubeFromFlip, flipCoord);
  const sliceMove = buildCoordMove(SLICE_N, cubeFromSlice, sliceCoord);
  const cornerMove = buildCoordMove(PERM_N, (r) => {
    const c = new Cube(); c.cp = permUnrank(r, 8); return c;
  }, cornerPermCoord);
  const edgeMove = buildCoordMove(PERM_N, (r) => {
    const c = new Cube(); c.ep = [...permUnrank(r, 8), 8, 9, 10, 11]; return c;
  }, edgePermCoord);
  const slicePermMove = buildCoordMove(24, (r) => {
    const c = new Cube(); c.ep = [0, 1, 2, 3, 4, 5, 6, 7, ...permUnrank(r, 4).map((x) => x + 8)]; return c;
  }, slicePermCoord);

  const allMoves = Array.from({ length: MOVES }, (_, i) => i);
  const pruneSliceFlip = buildPrune(SLICE_N, FLIP_N, sliceMove, flipMove, allMoves, SLICE_GOAL, 0);
  const pruneSliceTwist = buildPrune(SLICE_N, TWIST_N, sliceMove, twistMove, allMoves, SLICE_GOAL, 0);
  const pruneCornerSlice = buildPrune(PERM_N, 24, cornerMove, slicePermMove, PHASE2_MOVES, 0, 0);
  const pruneEdgeSlice = buildPrune(PERM_N, 24, edgeMove, slicePermMove, PHASE2_MOVES, 0, 0);

  cached = {
    twistMove, flipMove, sliceMove, cornerMove, edgeMove, slicePermMove,
    pruneSliceFlip, pruneSliceTwist, pruneCornerSlice, pruneEdgeSlice,
  };
  return cached;
}
