/**
 * Rolling ground. A map describes hills, sunken lanes and flat pads; this turns them into one
 * grid of heights that feet, bullets, bots and the picture all read the same way.
 */
import type { RampCol } from "./trace";

/** A mound: oval, smooth, flat on top out to `top` (0..1) of its radius. Negative `h` digs a hollow. */
export type Hill = { x: number; z: number; rx: number; rz: number; h: number; top?: number; turn?: number };
/** A lane pressed into the ground: flat for `w` across, then sloping out over `side`. Points are x, z, height. */
export type Lane = { path: [number, number, number][]; w: number; side: number; mat?: "dirt" | "cobble" };
/** Level ground for a building or a site. */
export type Pad = { x: number; z: number; w: number; d: number; y: number; side?: number };

export type LandSpec = {
  /** Height of open ground, as x or z and height pairs along one axis, or one number. */
  base: number | { axis: "x" | "z"; at: [number, number][] };
  hills?: Hill[];
  lanes?: Lane[];
  pads?: Pad[];
  /** Ground past the bounds, in metres, and how far it climbs there. */
  margin: number;
  rise?: Partial<Record<"n" | "s" | "e" | "w", number>>;
  /** Small unevenness, metres. */
  rough?: number;
  cell?: number;
  mat: "sand" | "dirt" | "grass" | "snow";
  /** Another surface from this height up. */
  over?: { y: number; mat: "sand" | "dirt" | "grass" | "snow" };
};

export type Field = { x0: number; z0: number; cell: number; nx: number; nz: number; h: Float32Array };
export type Sloped = { ramp?: RampCol; land?: Field };

const clamp01 = (v: number) => Math.max(0, Math.min(1, v));
const ease = (v: number) => {
  const t = clamp01(v);
  return t * t * (3 - 2 * t);
};
const hash = (x: number, z: number) => {
  const s = Math.sin(x * 127.1 + z * 311.7) * 43758.5453;
  return s - Math.floor(s);
};
function noise(x: number, z: number) {
  const i = Math.floor(x),
    k = Math.floor(z);
  const u = ease(x - i),
    v = ease(z - k);
  return (hash(i, k) * (1 - u) + hash(i + 1, k) * u) * (1 - v) + (hash(i, k + 1) * (1 - u) + hash(i + 1, k + 1) * u) * v - 0.5;
}

/** Nearest point on a lane: how far off it is, and how high the lane is there. */
function toLane(l: Lane, x: number, z: number) {
  let best = Infinity,
    y = 0;
  for (let i = 1; i < l.path.length; i++) {
    const [ax, az, ay] = l.path[i - 1]!;
    const [bx, bz, by] = l.path[i]!;
    const dx = bx - ax,
      dz = bz - az;
    const t = clamp01(((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz || 1));
    const d = Math.hypot(x - ax - dx * t, z - az - dz * t);
    if (d < best) {
      best = d;
      y = ay + (by - ay) * t;
    }
  }
  return { d: best, y };
}

type Bounds = { minX: number; maxX: number; minZ: number; maxZ: number };

export function landAt(s: LandSpec, b: Bounds, x: number, z: number) {
  let y: number;
  if (typeof s.base === "number") y = s.base;
  else {
    const at = s.base.at;
    const v = s.base.axis === "x" ? x : z;
    y = v <= at[0]![0] ? at[0]![1] : at[at.length - 1]![1];
    for (let i = 1; i < at.length; i++) {
      const [a, ya] = at[i - 1]!;
      const [e, ye] = at[i]!;
      if (v >= a && v <= e) y = ya + (ye - ya) * ease((v - a) / (e - a));
    }
  }
  // The highest mound wins, so two that overlap make a saddle and not a tower.
  let up = 0,
    down = 0;
  for (const h of s.hills ?? []) {
    const c = Math.cos(h.turn ?? 0),
      n = Math.sin(h.turn ?? 0);
    const dx = x - h.x,
      dz = z - h.z;
    const r = Math.hypot((dx * c + dz * n) / h.rx, (dz * c - dx * n) / h.rz);
    if (r >= 1) continue;
    const v = h.h * ease((1 - r) / (1 - (h.top ?? 0)));
    if (v < 0) down = Math.min(down, v);
    else {
      const k = 1.2;
      const m = Math.max(k - Math.abs(up - v), 0) / k;
      up = Math.max(up, v) + (up > 0 ? m * m * k * 0.25 * Math.min(1, Math.min(up, v)) : 0);
    }
  }
  y += up + down;
  let rough = s.rough ?? 0;
  const out = { n: z - b.maxZ, s: b.minZ - z, e: x - b.maxX, w: b.minX - x };
  // Starts a little inside the bounds, so the edge of the map is a slope and not a thin air wall.
  for (const side of ["n", "s", "e", "w"] as const) y += (s.rise?.[side] ?? 0) * ease((out[side] + 3) / (s.margin * 0.55 + 3));
  y += noise(x / 7, z / 7) * rough * 1.4 + noise(x / 2.6 + 9, z / 2.6) * rough * 0.5;
  for (const l of s.lanes ?? []) {
    const n = toLane(l, x, z);
    y += (n.y - y) * ease(1 - (n.d - l.w / 2) / l.side);
  }
  for (const p of s.pads ?? []) {
    const d = Math.hypot(Math.max(0, Math.abs(x - p.x) - p.w / 2), Math.max(0, Math.abs(z - p.z) - p.d / 2));
    y += (p.y - y) * ease(1 - d / (p.side ?? 4));
  }
  return Math.max(0, y);
}

export function makeField(s: LandSpec, b: Bounds): Field {
  const cell = s.cell ?? 1;
  const x0 = b.minX - s.margin,
    z0 = b.minZ - s.margin;
  const nx = Math.ceil((b.maxX + s.margin - x0) / cell),
    nz = Math.ceil((b.maxZ + s.margin - z0) / cell);
  const h = new Float32Array((nx + 1) * (nz + 1));
  for (let k = 0; k <= nz; k++) for (let i = 0; i <= nx; i++) h[k * (nx + 1) + i] = landAt(s, b, x0 + i * cell, z0 + k * cell);
  return { x0, z0, cell, nx, nz, h };
}

/** Each square is two flat triangles, split where the corner fractions add to one. */
export function fieldY(f: Field, x: number, z: number) {
  const u = Math.max(0, Math.min(f.nx - 1e-6, (x - f.x0) / f.cell)),
    v = Math.max(0, Math.min(f.nz - 1e-6, (z - f.z0) / f.cell));
  const i = Math.floor(u),
    k = Math.floor(v);
  const a = u - i,
    b = v - k;
  const row = f.nx + 1,
    o = k * row + i;
  const h10 = f.h[o + 1]!,
    h01 = f.h[o + row]!;
  if (a + b <= 1) return f.h[o]! + (h10 - f.h[o]!) * a + (h01 - f.h[o]!) * b;
  const h11 = f.h[o + row + 1]!;
  return h11 + (h01 - h11) * (1 - a) + (h10 - h11) * (1 - b);
}

/** Where a ray first goes under the ground. Exact: the ground is straight between grid lines. */
export function fieldRay(f: Field, ox: number, oy: number, oz: number, dx: number, dy: number, dz: number, from: number, to: number) {
  const over = (t: number) => oy + dy * t - fieldY(f, ox + dx * t, oz + dz * t);
  // Lines of constant x, of constant z, and the diagonals.
  const p = [(ox - f.x0) / f.cell, (oz - f.z0) / f.cell, (ox - f.x0 + oz - f.z0) / f.cell];
  const g = [dx / f.cell, dz / f.cell, (dx + dz) / f.cell];
  const next = [Infinity, Infinity, Infinity];
  for (let i = 0; i < 3; i++) {
    if (Math.abs(g[i]!) < 1e-9) continue;
    const at = p[i]! + g[i]! * from;
    next[i] = from + ((g[i]! > 0 ? Math.floor(at) + 1 : Math.ceil(at) - 1) - at) / g[i]!;
  }
  let t = from,
    d = over(from);
  while (t < to) {
    const k = next[0]! <= next[1]! ? (next[0]! <= next[2]! ? 0 : 2) : next[1]! <= next[2]! ? 1 : 2;
    const t2 = Math.min(to, next[k]!);
    const d2 = over(t2);
    if (d >= 0 && d2 < 0) return t + ((t2 - t) * d) / (d - d2);
    if (next[k]! < Infinity) next[k] = next[k]! + 1 / Math.abs(g[k]!);
    t = t2;
    d = d2;
  }
  return null;
}

export function fieldNormal(f: Field, x: number, z: number): [number, number, number] {
  const e = 0.05;
  const nx = (fieldY(f, x - e, z) - fieldY(f, x + e, z)) / (2 * e),
    nz = (fieldY(f, x, z - e) - fieldY(f, x, z + e)) / (2 * e);
  const l = Math.hypot(nx, 1, nz);
  return [nx / l, 1 / l, nz / l];
}

/** Lowest ground under a footprint, so what stands there never floats. */
export function footing(f: Field, x: number, z: number, w: number, d: number) {
  let y = Infinity;
  for (const a of [-0.5, 0, 0.5]) for (const b of [-0.5, 0, 0.5]) y = Math.min(y, fieldY(f, x + a * w, z + b * d));
  return y;
}

type Pt = [number, number, number];

/**
 * The ground as loose triangles, sorted by what lies on them. Where two surfaces meet the
 * triangle is cut along the line between them, so a track has an edge and not a row of teeth.
 */
export function landFaces(s: LandSpec, f: Field) {
  const row = f.nx + 1;
  const out = new Map<string, number[]>();
  // Above zero means the surface shows. Later ones lie over earlier ones.
  const layers: { mat: string; on: (p: Pt) => number }[] = [];
  const over = s.over;
  if (over) layers.push({ mat: over.mat, on: ([x, y, z]) => y - over.y - noise(x / 3, z / 3) * 1.6 });
  for (const l of s.lanes ?? []) if (l.mat) layers.push({ mat: l.mat, on: ([x, , z]) => l.w / 2 + 0.3 + noise(x / 2, z / 2) * 0.9 - toLane(l, x, z).d });
  const put = (mat: string, p: Pt[]) => {
    let list = out.get(mat);
    if (!list) out.set(mat, (list = []));
    for (let i = 2; i < p.length; i++) list.push(...p[0]!, ...p[i - 1]!, ...p[i]!);
  };
  const face = (p: Pt[], n: number) => {
    if (n < 0) return put(s.mat, p);
    const { mat, on } = layers[n]!;
    const v = p.map(on);
    if (v.every((k) => k >= 0)) return put(mat, p);
    if (v.every((k) => k < 0)) return face(p, n - 1);
    const inside: Pt[] = [],
      outside: Pt[] = [];
    p.forEach((a, i) => {
      const k = (i + 1) % p.length;
      const b = p[k]!;
      (v[i]! >= 0 ? inside : outside).push(a);
      if (v[i]! >= 0 === v[k]! >= 0) return;
      const t = v[i]! / (v[i]! - v[k]!);
      const m: Pt = [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
      inside.push(m);
      outside.push(m);
    });
    put(mat, inside);
    face(outside, n - 1);
  };
  const at = (i: number, k: number): Pt => [f.x0 + i * f.cell, f.h[k * row + i]!, f.z0 + k * f.cell];
  for (let k = 0; k < f.nz; k++)
    for (let i = 0; i < f.nx; i++) {
      face([at(i, k), at(i, k + 1), at(i + 1, k)], layers.length - 1);
      face([at(i + 1, k), at(i, k + 1), at(i + 1, k + 1)], layers.length - 1);
    }
  return out;
}

/** Shading slope at a point: blended between grid corners, so the ground looks round. */
export function fieldShade(f: Field, x: number, z: number): [number, number, number] {
  const c = f.cell;
  const nx = (fieldY(f, x - c, z) - fieldY(f, x + c, z)) / (2 * c),
    nz = (fieldY(f, x, z - c) - fieldY(f, x, z + c)) / (2 * c);
  const l = Math.hypot(nx, 1, nz);
  return [nx / l, 1 / l, nz / l];
}
