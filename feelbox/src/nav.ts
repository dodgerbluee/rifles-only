import * as THREE from "three";
import { collideXZ, groundHeight, type Aabb } from "./world";

const R = 0.32;
const CELL = 0.6;
const DIRS: [number, number, number][] = [
  [1, 0, 10],
  [-1, 0, 10],
  [0, 1, 10],
  [0, -1, 10],
  [1, 1, 14],
  [1, -1, 14],
  [-1, 1, 14],
  [-1, -1, 14],
];
/** Longest drop a bot will step off, and what it costs against walking round. */
const DROP = 3.6;
const DROP_COST = 90;

export type Bounds = { minX: number; maxX: number; minZ: number; maxZ: number };

/** A place to stand. One map cell can hold several, one per floor. */
type Spot = {
  id: number;
  ix: number;
  iz: number;
  x: number;
  y: number;
  z: number;
  /** Brushing a wall costs a little, so routes keep to the open. */
  tight: number;
  links: { to: Spot; w: number }[] | null;
  /** One search's working: which search, best cost so far, where from, settled, and taste. */
  seen: number;
  cost: number;
  came: Spot | null;
  done: boolean;
  liking: number;
};

type Grid = {
  colliders: Aabb[];
  bounds: Bounds;
  cells: Map<number, Spot[]>;
  near: Map<number, Aabb[]>;
  /** The same, reaching as far as one smoothed leg of a path. */
  leg: Map<number, Aabb[]>;
  search: number;
  count: number;
};

const grids = new WeakMap<Aabb[], Grid>();

export function clearWalk(colliders: Aabb[], ax: number, az: number, ay: number, bx: number, bz: number) {
  const dist = Math.hypot(bx - ax, bz - az);
  if (dist < 0.5) return true;
  const steps = Math.max(1, Math.ceil(dist / 0.32));
  let x = ax;
  let z = az;
  let y = ay;
  for (let i = 1; i <= steps; i++) {
    const tx = ax + (bx - ax) * (i / steps);
    const tz = az + (bz - az) * (i / steps);
    const n = collideXZ(colliders, tx, tz, R, y + 0.08, y + 1.7);
    if (Math.hypot(n.x - x, n.z - z) < 0.02 && Math.hypot(tx - x, tz - z) > 0.12) return false;
    if (Math.hypot(n.x - tx, n.z - tz) > 0.16) return false;
    x = n.x;
    z = n.z;
    y = groundHeight(colliders, x, z, R, y);
  }
  return Math.hypot(bx - x, bz - z) < 0.7;
}

const key = (ix: number, iz: number) => (ix + 512) * 4096 + iz + 512;
const BIN = 4;

function gridOf(colliders: Aabb[], bounds: Bounds): Grid {
  let g = grids.get(colliders);
  if (!g) grids.set(colliders, (g = { colliders, bounds, cells: new Map(), near: new Map(), leg: new Map(), search: 0, count: 0 }));
  return g;
}

/** Colliders that can matter within a couple of metres of here. */
function around(g: Grid, x: number, z: number, bins = g.near, pad = 1.6) {
  const bx = Math.floor(x / BIN);
  const bz = Math.floor(z / BIN);
  const k = key(bx, bz);
  let list = bins.get(k);
  if (!list) {
    list = g.colliders.filter(
      (b) => b.max.x > bx * BIN - pad && b.min.x < (bx + 1) * BIN + pad && b.max.z > bz * BIN - pad && b.min.z < (bz + 1) * BIN + pad,
    );
    bins.set(k, list);
  }
  return list;
}

const LEG = 2.6;
const aroundLeg = (g: Grid, p: THREE.Vector3) => around(g, p.x, p.z, g.leg, LEG + 1);

/** Where your feet end up once you stop: standing in a flight of stairs lifts you onto it. */
export function settle(colliders: Aabb[], x: number, z: number, fromY: number) {
  let y = groundHeight(colliders, x, z, R, fromY);
  for (let i = 0; i < 24; i++) {
    const up = groundHeight(colliders, x, z, R, y);
    if (up <= y + 0.01) break;
    y = up;
  }
  return y;
}

/** Stair treads are too thin to block you, so the hollow under a flight looks open. It is not a place to stand. */
export function underStairs(colliders: Aabb[], x: number, z: number, y: number) {
  return colliders.some(
    (b) => b.walk && !b.ramp && b.max.y > y + 0.53 && b.min.y < y + 1.7 && b.max.y - b.min.y <= 0.4 &&
      Math.min(b.max.x - b.min.x, b.max.z - b.min.z) < 0.4 &&
      x + R > b.min.x && x - R < b.max.x && z + R > b.min.z && z - R < b.max.z,
  );
}

function spotAt(g: Grid, ix: number, iz: number, fromY: number): Spot | null {
  const { bounds: b } = g;
  const x = b.minX + ix * CELL;
  const z = b.minZ + iz * CELL;
  if (x < b.minX + 0.55 || x > b.maxX - 0.55 || z < b.minZ + 0.55 || z > b.maxZ - 0.55) return null;
  const boxes = around(g, x, z);
  const y = settle(boxes, x, z, fromY);
  const k = key(ix, iz);
  let floors = g.cells.get(k);
  if (!floors) g.cells.set(k, (floors = []));
  const hit = floors.find((s) => Math.abs(s.y - y) < 0.2);
  if (hit) return hit;
  const free = collideXZ(boxes, x, z, R, y + 0.08, y + 1.7);
  if (Math.hypot(free.x - x, free.z - z) > 0.04 || underStairs(boxes, x, z, y)) return null;
  const wide = collideXZ(boxes, x, z, R + 0.2, y + 0.08, y + 1.7);
  // An open edge beside you: fine to use, better to keep off.
  const edge = [[0.5, 0], [-0.5, 0], [0, 0.5], [0, -0.5]].some(([dx, dz]) => groundHeight(boxes, x + dx!, z + dz!, 0.05, y) < y - 0.9);
  // Only a shoulder is on it: the side of a flight, where you slip off. Keep to the treads.
  if (groundHeight(boxes, x, z, 0.05, y) < y - 1) return null;
  const spot: Spot = { id: g.count++, ix, iz, x, y, z, tight: (Math.hypot(wide.x - x, wide.z - z) > 0.02 ? 6 : 0) + (edge ? 14 : 0), links: null, seen: 0, cost: 0, came: null, done: false, liking: 1 };
  floors.push(spot);
  return spot;
}

/** Walk the hop with the game's own collision. Returns the height you arrive at. */
function hop(g: Grid, a: Spot, bx: number, bz: number) {
  const boxes = around(g, a.x, a.z);
  const steps = Math.ceil(Math.hypot(bx - a.x, bz - a.z) / 0.15);
  let y = a.y;
  for (let i = 1; i <= steps; i++) {
    const x = a.x + ((bx - a.x) * i) / steps;
    const z = a.z + ((bz - a.z) * i) / steps;
    let c = collideXZ(boxes, x, z, R, y + 0.08, y + 1.7);
    if (Math.hypot(c.x - x, c.z - z) > 0.04) {
      // Feet against a tread: touching it is what lifts you.
      const up = groundHeight(boxes, c.x, c.z, R + 0.01, y);
      if (up <= y + 0.02) return null;
      y = up;
      c = collideXZ(boxes, x, z, R, y + 0.08, y + 1.7);
      if (Math.hypot(c.x - x, c.z - z) > 0.04) return null;
    }
    const next = groundHeight(boxes, x, z, R, y);
    if (y - next > DROP) return null;
    y = next;
  }
  return settle(boxes, bx, bz, y);
}

function linksOf(g: Grid, s: Spot) {
  if (s.links) return s.links;
  s.links = [];
  for (const [dx, dz, w] of DIRS) {
    const y = hop(g, s, s.x + dx * CELL, s.z + dz * CELL);
    if (y === null) continue;
    const to = spotAt(g, s.ix + dx, s.iz + dz, y);
    if (!to || to === s || Math.abs(to.y - y) > 0.3) continue;
    // Step off a ledge square on, never round its corner.
    if (w > 10 && Math.abs(to.y - s.y) > 1) continue;
    if (Math.abs(to.y - s.y) < 0.05 && !clearWalk(around(g, s.x, s.z), s.x, s.z, s.y, to.x, to.z)) continue;
    s.links.push({ to, w: w + to.tight + (s.y - to.y > 0.9 ? DROP_COST : 0) });
  }
  return s.links;
}

function snapSpot(g: Grid, p: THREE.Vector3) {
  const cx = Math.round((p.x - g.bounds.minX) / CELL);
  const cz = Math.round((p.z - g.bounds.minZ) / CELL);
  let best: Spot | null = null;
  let bestD = 1e9;
  for (let dz = -5; dz <= 5; dz++) {
    for (let dx = -5; dx <= 5; dx++) {
      const s = spotAt(g, cx + dx, cz + dz, p.y + 0.15);
      if (!s) continue;
      const d = Math.hypot(s.x - p.x, s.z - p.z) + Math.abs(s.y - p.y) * 2;
      if (d < bestD) {
        bestD = d;
        best = s;
      }
    }
  }
  return best;
}

export function pathLength(path: THREE.Vector3[]) {
  let d = 0;
  for (let i = 1; i < path.length; i++) d += path[i]!.distanceTo(path[i - 1]!);
  return d;
}

export function snapWalk(colliders: Aabb[], p: THREE.Vector3, bounds: Bounds) {
  const s = snapSpot(gridOf(colliders, bounds), p);
  return s ? new THREE.Vector3(s.x, s.y, s.z) : null;
}

/** How much longer than its length a walker finds a patch of ground, from 0. */
export type Taste = (x: number, z: number) => number;

/** Likes some streets and dislikes others, the same way every time for one seed. */
export function tasteFor(seed: number, strength = 0.9): Taste {
  const at = (i: number, k: number) => {
    const s = Math.sin(i * 127.1 + k * 311.7 + seed * 74.7) * 43758.5453;
    return s - Math.floor(s);
  };
  return (x, z) => {
    const u = x / 7,
      v = z / 7;
    const i = Math.floor(u),
      k = Math.floor(v);
    const a = u - i,
      b = v - k;
    const n = (at(i, k) * (1 - a) + at(i + 1, k) * a) * (1 - b) + (at(i, k + 1) * (1 - a) + at(i + 1, k + 1) * a) * b;
    return Math.max(0, n - 0.3) * 2 * strength;
  };
}

/** Shortest walk between two points, stairs and upper floors included. `taste` bends it. */
export function walkPath(
  colliders: Aabb[],
  bounds: Bounds,
  from: THREE.Vector3,
  to: THREE.Vector3,
  taste?: Taste,
): THREE.Vector3[] | null {
  const g = gridOf(colliders, bounds);
  const start = snapSpot(g, from);
  const goal = snapSpot(g, to);
  if (!start || !goal) return null;
  const at = (s: Spot) => new THREE.Vector3(s.x, s.y, s.z);
  if (start === goal) return [at(start), at(goal)];

  // Scratch for this search lives on the spots, stamped so the last one's is ignored.
  const run = ++g.search;
  const open = (s: Spot, cost: number, came: Spot | null) => {
    if (s.seen !== run) {
      s.seen = run;
      s.done = false;
      s.liking = taste ? 1 + taste(s.x, s.z) : 1;
    }
    s.cost = cost;
    s.came = came;
  };
  open(start, 0, null);
  const heur = (s: Spot) => {
    const dx = Math.abs(s.ix - goal.ix);
    const dz = Math.abs(s.iz - goal.iz);
    return (dx + dz) * 10 - Math.min(dx, dz) * 6;
  };
  // Binary heap of [score, spot].
  const heap: [number, Spot][] = [[heur(start), start]];
  const push = (n: [number, Spot]) => {
    let i = heap.push(n) - 1;
    while (i > 0) {
      const up = (i - 1) >> 1;
      if (heap[up]![0] <= n[0]) break;
      heap[i] = heap[up]!;
      i = up;
    }
    heap[i] = n;
  };
  const pop = () => {
    const top = heap[0]!;
    const n = heap.pop()!;
    if (!heap.length) return top[1];
    let i = 0;
    for (;;) {
      let k = i * 2 + 1;
      if (k >= heap.length) break;
      if (k + 1 < heap.length && heap[k + 1]![0] < heap[k]![0]) k += 1;
      if (heap[k]![0] >= n[0]) break;
      heap[i] = heap[k]!;
      i = k;
    }
    heap[i] = n;
    return top[1];
  };

  let found = false;
  while (heap.length) {
    const cur = pop();
    if (cur.done) continue;
    cur.done = true;
    if (cur === goal) {
      found = true;
      break;
    }
    for (const { to: next, w } of linksOf(g, cur)) {
      const known = next.seen === run;
      if (known && next.done) continue;
      if (!known) open(next, Infinity, null);
      const c = cur.cost + w * next.liking;
      if (c >= next.cost) continue;
      next.cost = c;
      next.came = cur;
      push([c + heur(next), next]);
    }
  }
  if (!found) return null;
  const raw: THREE.Vector3[] = [];
  for (let s: Spot | null = goal; s; s = s.came) raw.push(at(s));
  return simplify(g, raw.reverse());
}

function simplify(g: Grid, pts: THREE.Vector3[]) {
  if (pts.length <= 2) return pts;
  const out = [pts[0]!];
  let i = 0;
  while (i < pts.length - 1) {
    let best = i + 1;
    // Cells are far enough apart that no leg spans more than a handful.
    for (let j = Math.min(pts.length - 1, i + 8); j > i + 1; j--) {
      const a = pts[i]!;
      const b = pts[j]!;
      if (Math.hypot(b.x - a.x, b.z - a.z) > LEG) continue;
      if (Math.abs(a.y - b.y) < 0.35 && clearWalk(aroundLeg(g, a), a.x, a.z, a.y, b.x, b.z)) {
        best = j;
        break;
      }
    }
    out.push(pts[best]!);
    i = best;
  }
  return out;
}

export function stitchPath(colliders: Aabb[], bounds: Bounds, pts: THREE.Vector3[], taste?: Taste) {
  if (!pts.length) return [];
  const out: THREE.Vector3[] = [pts[0]!.clone()];
  for (let i = 1; i < pts.length; i++) {
    const a = out[out.length - 1]!;
    const b = pts[i]!;
    const hop = Math.hypot(b.x - a.x, b.z - a.z);
    if (hop <= LEG && Math.abs(a.y - b.y) < 0.9 && clearWalk(aroundLeg(gridOf(colliders, bounds), a), a.x, a.z, a.y, b.x, b.z)) {
      if (hop > 0.7) out.push(b.clone());
      continue;
    }
    const via = walkPath(colliders, bounds, a, b, taste);
    if (via && via.length >= 2) {
      for (const p of via.slice(1)) {
        const last = out[out.length - 1]!;
        if (Math.hypot(p.x - last.x, p.z - last.z) > 0.45 || Math.abs(p.y - last.y) > 0.3) out.push(p);
      }
      continue;
    }
    if (i === pts.length - 1) out.push(b.clone());
  }
  return out;
}
