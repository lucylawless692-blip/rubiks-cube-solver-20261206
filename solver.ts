// Two-phase solver (Kociemba-style) with total-length optimisation.
// Phase 1 brings twist/flip/slice to their goal values; phase 2 then solves
// the cube using only U, D and half turns of the side faces. On top of the
// plain algorithm, an outer loop re-searches with a shrinking total-length
// target, allowing long phase-1 prefixes (up to 14 moves) paired with short
// phase-2 finishes, and the cube is also tried on the other two phase-1 axes
// (whole-cube rotations) and as its own inverse. All search is bounded by
// deterministic node budgets, never by the clock, so two runs of the program
// always write byte-identical answers.
import {
  Cube, MOVE_CUBES, FLIP_N, TWIST_N,
  twistCoord, flipCoord, sliceCoord, permRank, invertMove,
} from './cube.ts';
import { getTables, PHASE2_MOVES, type Tables } from './tables.ts';

const ABORT = Symbol('abort');

export class Budget {
  nodes = 0;
  exhausted = false;
  limit: number;
  constructor(limit: number) { this.limit = limit; }
  /** Count one expanded node; throws ABORT when the budget is spent. */
  tick(): void {
    if (++this.nodes > this.limit) { this.exhausted = true; throw ABORT; }
  }
}

const axisOf = (face: number): number => face % 3;

/** True when turning `face` after `prevFace` breaks the canonical order
 *  (same face twice, or an opposite-face turn that commutes with the last). */
function skipMove(face: number, prevFace: number): boolean {
  if (prevFace < 0) return false;
  if (face === prevFace) return true;
  return axisOf(face) === axisOf(prevFace) && face < prevFace;
}

const MAX_DEPTH = 16;

class Search {
  private T: Tables;
  private budget: Budget;
  private path1: number[] = [];
  private path2: number[] = [];
  // Corner/edge permutation state per phase-1 depth level, so a phase-1
  // goal path's phase-2 coordinates are read off directly (no re-simulation).
  private cpStack: number[][] = [];
  private epStack: number[][] = [];
  /** Soft cap for one enumeration: when set, enumPhase1 unwinds early. */
  enumCap = Infinity;
  enumCut = false;

  constructor(budget: Budget) {
    this.budget = budget;
    this.T = getTables();
    for (let i = 0; i <= MAX_DEPTH; i++) {
      this.cpStack.push(new Array<number>(8));
      this.epStack.push(new Array<number>(12));
    }
  }

  private h1(twist: number, flip: number, slice: number): number {
    const T = this.T;
    const a = T.pruneSliceFlip[slice * FLIP_N + flip];
    const b = T.pruneSliceTwist[slice * TWIST_N + twist];
    return a > b ? a : b;
  }
  private h2(cp: number, ep: number, sp: number): number {
    const T = this.T;
    const a = T.pruneCornerSlice[cp * 24 + sp];
    const b = T.pruneEdgeSlice[ep * 24 + sp];
    return a > b ? a : b;
  }

  /** Seed the permutation stacks from a cube and return its phase-1 coords. */
  private seed(cube: Cube): { twist: number; flip: number; slice: number } {
    for (let i = 0; i < 8; i++) this.cpStack[0][i] = cube.cp[i];
    for (let i = 0; i < 12; i++) this.epStack[0][i] = cube.ep[i];
    return { twist: twistCoord(cube), flip: flipCoord(cube), slice: sliceCoord(cube) };
  }

  /** Enumerate phase-1 paths of exactly `depth` moves ending on goal
   *  coordinates; `visit(cp, ep)` returns true to stop the enumeration. */
  private enumPhase1(
    twist: number, flip: number, slice: number, depth: number, prevFace: number, level: number,
    visit: (cp: number[], ep: number[]) => boolean,
  ): boolean {
    this.budget.tick();
    if (this.budget.nodes > this.enumCap) { this.enumCut = true; return true; }
    if (this.h1(twist, flip, slice) > depth) return false;
    if (depth === 0) return visit(this.cpStack[level], this.epStack[level]);
    const T = this.T;
    const cpFrom = this.cpStack[level]; const epFrom = this.epStack[level];
    const cpTo = this.cpStack[level + 1]; const epTo = this.epStack[level + 1];
    for (let m = 0; m < 18; m++) {
      const face = (m / 3) | 0;
      if (skipMove(face, prevFace)) continue;
      const nt = T.twistMove[twist * 18 + m];
      const nf = T.flipMove[flip * 18 + m];
      const ns = T.sliceMove[slice * 18 + m];
      if (this.h1(nt, nf, ns) > depth - 1) continue; // prune before paying for the stack composition
      const mc = MOVE_CUBES[m];
      for (let i = 0; i < 8; i++) cpTo[i] = cpFrom[mc.cp[i]];
      for (let i = 0; i < 12; i++) epTo[i] = epFrom[mc.ep[i]];
      this.path1.push(m);
      const stop = this.enumPhase1(nt, nf, ns, depth - 1, face, level + 1, visit);
      this.path1.pop();
      if (stop) return true;
    }
    return false;
  }

  /** Phase-2 IDA*: a solution of at most `limit` moves, or null. */
  private solvePhase2(cp: number, ep: number, sp: number, limit: number): number[] | null {
    this.path2 = [];
    return this.dfs2(cp, ep, sp, limit, -1) ? this.path2.slice() : null;
  }
  private dfs2(cp: number, ep: number, sp: number, depth: number, prevFace: number): boolean {
    this.budget.tick();
    if (this.h2(cp, ep, sp) > depth) return false;
    if (cp === 0 && ep === 0 && sp === 0) return true;
    if (depth === 0) return false;
    const T = this.T;
    for (const m of PHASE2_MOVES) {
      const face = (m / 3) | 0;
      if (skipMove(face, prevFace)) continue;
      this.path2.push(m);
      if (this.dfs2(
        T.cornerMove[cp * 18 + m], T.edgeMove[ep * 18 + m], T.slicePermMove[sp * 18 + m],
        depth - 1, face,
      )) return true;
      this.path2.pop();
    }
    return false;
  }

  /** Phase-2 coordinates (and heuristic) of a phase-1 goal state. */
  private phase2Coords(cpA: number[], epA: number[]): { cp: number; ep: number; sp: number; h: number } {
    const cp = permRank(cpA);
    const ep = permRank(epA.slice(0, 8));
    const sp = permRank([epA[8] - 8, epA[9] - 8, epA[10] - 8, epA[11] - 8]);
    return { cp, ep, sp, h: this.h2(cp, ep, sp) };
  }

  /** A first complete solution: shortest phase 1, then shortest phase 2. */
  greedy(cube: Cube): number[] | null {
    const { twist, flip, slice } = this.seed(cube);
    const h = this.h1(twist, flip, slice);
    for (let d1 = h; d1 <= 13; d1++) {
      let found: number[] | null = null;
      let visits = 0;
      this.enumCap = Infinity; this.enumCut = false;
      this.enumPhase1(twist, flip, slice, d1, -1, 0, (cpA, epA) => {
        if (++visits > 256) return true; // enough tries at this depth
        const p2 = this.phase2Coords(cpA, epA);
        for (let lim = p2.h; lim <= 18 && found === null; lim++) {
          const s2 = this.solvePhase2(p2.cp, p2.ep, p2.sp, lim);
          if (s2 !== null) found = [...this.path1, ...s2];
        }
        return found !== null;
      });
      if (found !== null) return found;
    }
    return null;
  }

  /** A solution of total length at most `total`, or null. Phase 1 may run to
   *  14 moves when paired with a short phase 2 (the winning shape for these
   *  shallow scrambles). The call has a soft node budget, shared across the
   *  phase-1 depths in proportion to what is left, so the expensive deep
   *  enumerations cannot starve the cheap ones outright. */
  findTotal(cube: Cube, total: number, softBudget: number): number[] | null {
    const { twist, flip, slice } = this.seed(cube);
    const h = this.h1(twist, flip, slice);
    const lo = Math.max(h, total - 12);
    const hi = Math.min(14, total);
    let remaining = softBudget;
    for (let d1 = lo; d1 <= hi; d1++) {
      if (remaining <= 0) return null;
      const share = Math.max(150_000, (remaining / (hi - d1 + 1)) | 0);
      const before = this.budget.nodes;
      let found: number[] | null = null;
      this.enumCut = false;
      this.enumCap = this.budget.nodes + share;
      this.enumPhase1(twist, flip, slice, d1, -1, 0, (cpA, epA) => {
        const p2 = this.phase2Coords(cpA, epA);
        if (d1 + p2.h > total) return false;
        const s2 = this.solvePhase2(p2.cp, p2.ep, p2.sp, total - d1);
        if (s2 !== null) { found = [...this.path1, ...s2]; return true; }
        return false;
      });
      remaining -= this.budget.nodes - before;
      if (found !== null) return found;
    }
    return null;
  }
}

/** Merge neighbouring turns of one face (U U' cancels, U U becomes U2, ...). */
export function mergeMoves(moves: number[]): number[] {
  const out: number[] = [];
  for (const m of moves) {
    const face = (m / 3) | 0;
    if (out.length > 0 && ((out[out.length - 1] / 3) | 0) === face) {
      const prev = out[out.length - 1] % 3;
      const sum = (prev + 1 + (m % 3) + 1) % 4; // quarter-turn units
      out.pop();
      if (sum !== 0) out.push(face * 3 + (sum - 1));
    } else out.push(m);
  }
  return out;
}

function solveOnce(cube: Cube, budget: Budget): number[] | null {
  const search = new Search(budget);
  let best: number[] | null = null;
  try {
    best = search.greedy(cube);
    if (best === null) return null;
    best = mergeMoves(best);
    for (let t = best.length - 1; t >= 14; t--) {
      const r = search.findTotal(cube, t, 700_000);
      if (r === null) break; // nothing shorter in the searched space (or budget spent)
      best = mergeMoves(r);
    }
  } catch (e) {
    if (e !== ABORT) throw e;
  }
  return best;
}

// Whole-cube rotations, derived from the facelet net's 3D geometry: each is a
// permutation of the 54 facelet positions plus the face relabelling that
// restores the canonical centres. `back` maps a move's face in the rotated
// frame back to the original frame (face indices in U R F D L B order).
interface Rotation { perm: number[]; relabel: Record<string, string>; back: number[] }
const ROTATIONS: Rotation[] = [
  { // pitch: U -> F -> D -> B -> U (the phase-1 axis becomes F/B)
    perm: [18, 19, 20, 21, 22, 23, 24, 25, 26, 15, 12, 9, 16, 13, 10, 17, 14, 11, 27, 28, 29, 30, 31, 32, 33, 34, 35, 53, 52, 51, 50, 49, 48, 47, 46, 45, 38, 41, 44, 37, 40, 43, 36, 39, 42, 8, 7, 6, 5, 4, 3, 2, 1, 0],
    relabel: { U: 'F', R: 'R', F: 'D', D: 'B', L: 'L', B: 'U' },
    back: [5, 1, 0, 2, 4, 3],
  },
  { // roll: U -> L -> D -> R -> U (the phase-1 axis becomes L/R)
    perm: [42, 39, 36, 43, 40, 37, 44, 41, 38, 6, 3, 0, 7, 4, 1, 8, 5, 2, 24, 21, 18, 25, 22, 19, 26, 23, 20, 15, 12, 9, 16, 13, 10, 17, 14, 11, 33, 30, 27, 34, 31, 28, 35, 32, 29, 47, 50, 53, 46, 49, 52, 45, 48, 51],
    relabel: { U: 'L', R: 'U', F: 'F', D: 'R', L: 'D', B: 'B' },
    back: [1, 3, 2, 4, 0, 5],
  },
];

function rotatedCube(cube: Cube, rot: Rotation): Cube | null {
  const s = cube.toFacelets();
  const out = new Array<string>(54);
  for (let i = 0; i < 54; i++) out[rot.perm[i]] = rot.relabel[s[i]];
  return Cube.fromFacelets(out.join(''));
}

/**
 * Solve one cube. Attempts, each with its own node budget: the cube itself,
 * its inverse, and the cube on the other two phase-1 axes (whole-cube
 * rotations); an inverse solution maps back by reversing and inverting its
 * moves, a rotated one by renaming its faces. Every candidate is verified
 * on the original cube before it can win. Returns the shortest verified
 * move list, or null if every attempt failed.
 */
export function solveCube(cube: Cube, nodeBudget: number): number[] | null {
  if (cube.isSolved()) return [];
  let best: number[] | null = null;
  const consider = (moves: number[] | null): void => {
    if (moves === null) return;
    const merged = mergeMoves(moves);
    if (!cube.clone().apply(merged).isSolved()) return;
    if (best === null || merged.length < best.length) best = merged;
  };

  consider(solveOnce(cube, new Budget(nodeBudget)));
  if (best !== null && best.length <= 14) return best;

  if (best !== null && best.length <= 15) return best;
  const invSol = solveOnce(cube.inverse(), new Budget((nodeBudget / 5) | 0));
  if (invSol !== null) consider(invSol.slice().reverse().map(invertMove));
  if (best !== null && best.length <= 16) return best;

  for (const rot of ROTATIONS) {
    const rc = rotatedCube(cube, rot);
    if (rc === null) continue;
    const sol = solveOnce(rc, new Budget((nodeBudget / 5) | 0));
    if (sol !== null) {
      consider(sol.map((m) => rot.back[(m / 3) | 0] * 3 + (m % 3)));
    }
    if (best !== null && best.length <= 14) return best;
  }
  return best;
}
