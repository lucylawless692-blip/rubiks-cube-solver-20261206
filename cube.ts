// Cubie model of the 3x3x3 cube, written for this entry.
// Corners: URF UFL ULB UBR DFR DLF DBL DRB (0..7).
// Edges:   UR UF UL UB DR DF DL DB FR FL BL BR (0..11).
// A move number is face * 3 + power, faces in the order U R F D L B,
// power 0 = clockwise quarter, 1 = half, 2 = counter-clockwise quarter.

export const FACES = 'URFDLB';

interface CubieMove { cp: number[]; co: number[]; ep: number[]; eo: number[] }

// The six clockwise face turns as cubie permutations / orientation deltas.
export const BASIC: CubieMove[] = [
  { cp: [3, 0, 1, 2, 4, 5, 6, 7], co: [0, 0, 0, 0, 0, 0, 0, 0], ep: [3, 0, 1, 2, 4, 5, 6, 7, 8, 9, 10, 11], eo: [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0] }, // U
  { cp: [4, 1, 2, 0, 7, 5, 6, 3], co: [2, 0, 0, 1, 1, 0, 0, 2], ep: [8, 1, 2, 3, 11, 5, 6, 7, 4, 9, 10, 0], eo: [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0] }, // R
  { cp: [1, 5, 2, 3, 0, 4, 6, 7], co: [1, 2, 0, 0, 2, 1, 0, 0], ep: [0, 9, 2, 3, 4, 8, 6, 7, 1, 5, 10, 11], eo: [0, 1, 0, 0, 0, 1, 0, 0, 1, 1, 0, 0] }, // F
  { cp: [0, 1, 2, 3, 5, 6, 7, 4], co: [0, 0, 0, 0, 0, 0, 0, 0], ep: [0, 1, 2, 3, 5, 6, 7, 4, 8, 9, 10, 11], eo: [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0] }, // D
  { cp: [0, 2, 6, 3, 4, 1, 5, 7], co: [0, 1, 2, 0, 0, 2, 1, 0], ep: [0, 1, 10, 3, 4, 5, 9, 7, 8, 2, 6, 11], eo: [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0] }, // L
  { cp: [0, 1, 3, 7, 4, 5, 2, 6], co: [0, 0, 1, 2, 0, 0, 2, 1], ep: [0, 1, 2, 11, 4, 5, 6, 10, 8, 9, 3, 7], eo: [0, 0, 0, 1, 0, 0, 0, 1, 0, 0, 1, 1] }, // B
];

// Facelet indices of each cubie's stickers, in the net order of the task's
// facelet string: face U starts at 0, R at 9, F at 18, D at 27, L at 36, B at 45.
const f = (face: string, n: number): number => 9 * FACES.indexOf(face) + n - 1;
const CORNER_FACELET: number[][] = [
  [f('U', 9), f('R', 1), f('F', 3)], [f('U', 7), f('F', 1), f('L', 3)],
  [f('U', 1), f('L', 1), f('B', 3)], [f('U', 3), f('B', 1), f('R', 3)],
  [f('D', 3), f('F', 9), f('R', 7)], [f('D', 1), f('L', 9), f('F', 7)],
  [f('D', 7), f('B', 9), f('L', 7)], [f('D', 9), f('R', 9), f('B', 7)],
];
const EDGE_FACELET: number[][] = [
  [f('U', 6), f('R', 2)], [f('U', 8), f('F', 2)], [f('U', 4), f('L', 2)], [f('U', 2), f('B', 2)],
  [f('D', 6), f('R', 8)], [f('D', 2), f('F', 8)], [f('D', 4), f('L', 8)], [f('D', 8), f('B', 8)],
  [f('F', 6), f('R', 4)], [f('F', 4), f('L', 6)], [f('B', 6), f('L', 4)], [f('B', 4), f('R', 6)],
];
const CORNER_COLOR = ['URF', 'UFL', 'ULB', 'UBR', 'DFR', 'DLF', 'DBL', 'DRB'];
const EDGE_COLOR = ['UR', 'UF', 'UL', 'UB', 'DR', 'DF', 'DL', 'DB', 'FR', 'FL', 'BL', 'BR'];

export class Cube {
  cp: number[]; co: number[]; ep: number[]; eo: number[];
  constructor(o?: { cp: number[]; co: number[]; ep: number[]; eo: number[] }) {
    this.cp = o ? o.cp.slice() : [0, 1, 2, 3, 4, 5, 6, 7];
    this.co = o ? o.co.slice() : [0, 0, 0, 0, 0, 0, 0, 0];
    this.ep = o ? o.ep.slice() : [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11];
    this.eo = o ? o.eo.slice() : [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0];
  }
  clone(): Cube { return new Cube(this); }

  /** this = this * m (m a basic turn or any cube), corners only. */
  cornerMultiply(m: CubieMove): this {
    const cp = new Array<number>(8); const co = new Array<number>(8);
    for (let to = 0; to < 8; to++) {
      const from = m.cp[to];
      cp[to] = this.cp[from];
      co[to] = (this.co[from] + m.co[to]) % 3;
    }
    this.cp = cp; this.co = co; return this;
  }
  /** this = this * m, edges only. */
  edgeMultiply(m: CubieMove): this {
    const ep = new Array<number>(12); const eo = new Array<number>(12);
    for (let to = 0; to < 12; to++) {
      const from = m.ep[to];
      ep[to] = this.ep[from];
      eo[to] = (this.eo[from] + m.eo[to]) % 2;
    }
    this.ep = ep; this.eo = eo; return this;
  }
  multiply(m: CubieMove): this { return this.cornerMultiply(m).edgeMultiply(m); }

  /** Apply move number m (face * 3 + power). */
  turn(m: number): this {
    const face = BASIC[(m / 3) | 0];
    for (let k = 0; k <= m % 3; k++) this.multiply(face);
    return this;
  }
  apply(moves: number[]): this { for (const m of moves) this.turn(m); return this; }

  isSolved(): boolean {
    for (let i = 0; i < 8; i++) if (this.cp[i] !== i || this.co[i] !== 0) return false;
    for (let i = 0; i < 12; i++) if (this.ep[i] !== i || this.eo[i] !== 0) return false;
    return true;
  }

  /** The 54-letter facelet string of this cube (faces U R F D L B, nine each). */
  toFacelets(): string {
    const out = new Array<string>(54);
    for (let i = 0; i < 6; i++) out[9 * i + 4] = FACES[i];
    for (let i = 0; i < 8; i++) for (let n = 0; n < 3; n++) out[CORNER_FACELET[i][(n + this.co[i]) % 3]] = CORNER_COLOR[this.cp[i]][n];
    for (let i = 0; i < 12; i++) for (let n = 0; n < 2; n++) out[EDGE_FACELET[i][(n + this.eo[i]) % 2]] = EDGE_COLOR[this.ep[i]][n];
    return out.join('');
  }

  /** The cube a facelet string names, or null when it names no reachable cube state. */
  static fromFacelets(s: string): Cube | null {
    if (typeof s !== 'string' || !/^[URFDLB]{54}$/.test(s)) return null;
    for (let i = 0; i < 6; i++) if (s[9 * i + 4] !== FACES[i]) return null;
    const c = new Cube();
    const seenC = new Set<number>();
    for (let i = 0; i < 8; i++) {
      let ori = 0;
      while (ori < 3 && s[CORNER_FACELET[i][ori]] !== 'U' && s[CORNER_FACELET[i][ori]] !== 'D') ori++;
      if (ori === 3) return null;
      const col1 = s[CORNER_FACELET[i][(ori + 1) % 3]];
      const col2 = s[CORNER_FACELET[i][(ori + 2) % 3]];
      const j = CORNER_COLOR.findIndex((cc) => cc[0] === s[CORNER_FACELET[i][ori]] && cc[1] === col1 && cc[2] === col2);
      if (j < 0 || seenC.has(j)) return null;
      seenC.add(j);
      c.cp[i] = j; c.co[i] = ori;
    }
    const seenE = new Set<number>();
    for (let i = 0; i < 12; i++) {
      const a = s[EDGE_FACELET[i][0]]; const b = s[EDGE_FACELET[i][1]];
      let j = EDGE_COLOR.findIndex((ec) => ec[0] === a && ec[1] === b);
      let o = 0;
      if (j < 0) { j = EDGE_COLOR.findIndex((ec) => ec[0] === b && ec[1] === a); o = 1; }
      if (j < 0 || seenE.has(j)) return null;
      seenE.add(j);
      c.ep[i] = j; c.eo[i] = o;
    }
    if (c.toFacelets() !== s) return null;
    return c;
  }

  /** The inverse cube: applying it after this cube solves this cube. */
  inverse(): Cube {
    const inv = new Cube();
    for (let i = 0; i < 8; i++) { inv.cp[this.cp[i]] = i; inv.co[this.cp[i]] = (3 - this.co[i]) % 3; }
    for (let i = 0; i < 12; i++) { inv.ep[this.ep[i]] = i; inv.eo[this.ep[i]] = this.eo[i]; }
    return inv;
  }
}

// ---- Two-phase coordinates -------------------------------------------------

export const TWIST_N = 2187;   // 3^7 corner orientations
export const FLIP_N = 2048;    // 2^11 edge orientations
export const SLICE_N = 495;    // C(12,4) positions of the four slice edges
export const PERM_N = 40320;   // 8! permutations
export const SLICE_GOAL = 494; // slice edges on positions 8..11

export function twistCoord(c: Cube): number {
  let t = 0;
  for (let i = 0; i < 7; i++) t = t * 3 + c.co[i];
  return t;
}
export function flipCoord(c: Cube): number {
  let t = 0;
  for (let i = 0; i < 11; i++) t = t * 2 + c.eo[i];
  return t;
}

const BINOM: number[][] = [];
for (let n = 0; n <= 12; n++) {
  BINOM.push([]);
  for (let k = 0; k <= 12; k++) BINOM[n].push(k === 0 ? 1 : n === 0 ? 0 : BINOM[n - 1][k - 1] + BINOM[n - 1][k]);
}
export const binom = (n: number, k: number): number => (k < 0 || k > n || n < 0 ? 0 : BINOM[n][k]);

/** Rank of the set of positions holding the slice edges (ep >= 8). */
export function sliceCoord(c: Cube): number {
  let rank = 0; let seen = 0;
  for (let i = 0; i < 12; i++) if (c.ep[i] >= 8) { seen++; rank += binom(i, seen); }
  return rank;
}

/** A cube whose slice edges sit exactly on the positions of combination `rank`. */
export function cubeFromSlice(rank: number): Cube {
  const pos: number[] = [];
  let r = rank;
  for (let k = 4; k >= 1; k--) {
    let p = k - 1;
    while (binom(p + 1, k) <= r) p++;
    pos.push(p); r -= binom(p, k);
  }
  pos.reverse();
  const c = new Cube();
  const inSlice = new Array<boolean>(12).fill(false);
  for (const p of pos) inSlice[p] = true;
  let s = 8; let u = 0;
  for (let i = 0; i < 12; i++) c.ep[i] = inSlice[i] ? s++ : u++;
  return c;
}

export function cubeFromTwist(t: number): Cube {
  const c = new Cube();
  let sum = 0;
  for (let i = 6; i >= 0; i--) { c.co[i] = t % 3; sum += c.co[i]; t = (t / 3) | 0; }
  c.co[7] = (3 - (sum % 3)) % 3;
  return c;
}
export function cubeFromFlip(t: number): Cube {
  const c = new Cube();
  let sum = 0;
  for (let i = 10; i >= 0; i--) { c.eo[i] = t % 2; sum += c.eo[i]; t = (t / 2) | 0; }
  c.eo[11] = (2 - (sum % 2)) % 2;
  return c;
}

const FACT = [1, 1, 2, 6, 24, 120, 720, 5040, 40320];
/** Factorial rank of a permutation of 0..n-1. */
export function permRank(p: number[]): number {
  const n = p.length;
  let rank = 0;
  for (let i = 0; i < n; i++) {
    let smaller = 0;
    for (let j = i + 1; j < n; j++) if (p[j] < p[i]) smaller++;
    rank += smaller * FACT[n - 1 - i];
  }
  return rank;
}
/** The permutation of 0..n-1 with the given factorial rank. */
export function permUnrank(rank: number, n: number): number[] {
  const avail = Array.from({ length: n }, (_, i) => i);
  const out: number[] = [];
  let r = rank;
  for (let i = n - 1; i >= 0; i--) {
    const idx = (r / FACT[i]) | 0;
    r -= idx * FACT[i];
    out.push(avail.splice(idx, 1)[0]);
  }
  return out;
}

export function cornerPermCoord(c: Cube): number { return permRank(c.cp); }
export function edgePermCoord(c: Cube): number { return permRank(c.ep.slice(0, 8)); }
export function slicePermCoord(c: Cube): number {
  return permRank([c.ep[8] - 8, c.ep[9] - 8, c.ep[10] - 8, c.ep[11] - 8]);
}

export const moveName = (m: number): string => FACES[(m / 3) | 0] + ['', '2', "'"][m % 3];
export const invertMove = (m: number): number => ((m / 3) | 0) * 3 + [2, 1, 0][m % 3];

/** The 18 moves as fully composed cubie transforms: MOVE_CUBES[m] is the
 *  state of a solved cube after move m, so applying move m to a state is
 *  one composition: ncp[i] = cp[M.cp[i]], nco[i] = (co[M.cp[i]] + M.co[i]) % 3,
 *  and likewise for edges. */
export const MOVE_CUBES: Cube[] = (() => {
  const out: Cube[] = [];
  for (let m = 0; m < 18; m++) out.push(new Cube().turn(m));
  return out;
})();
