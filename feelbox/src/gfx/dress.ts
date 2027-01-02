import * as THREE from "three";
import type { World } from "../world";
import { Build, hash } from "./build";
import { Signs, type Sign } from "./signs";
import { KINDS, type Kind } from "./surfaces";
import { COVER_SIZE } from "../maps/layout";
import type { Mood } from "./moods";
import { skyline } from "./skyline";

type Box = { x: number; y: number; z: number; w: number; h: number; d: number; kind: Kind; offset: boolean };

const LOGS = COVER_SIZE.logs;
const CANNON = COVER_SIZE.cannon;
const STEEL = 0x23292e;
const DARK = 0x0e1114;

/** Each place builds with what it has: timber at the railhead, stone in the village, sheet iron at the harbor. */
function cladding(kind: Kind, q: { y: number; h: number }, mood: Mood): Kind {
  const tall = q.y + q.h / 2 > 5;
  if (mood.skyline === "coast" && kind === "brick") return "lime";
  if (mood.skyline === "forest" && kind === "brick") return "wood";
  // The one thing at a mill that must not burn is the boiler house.
  if (mood.skyline === "forest" && kind === "plaster") return "brick";
  if (mood.skyline === "village" && kind === "brick") return "lime";
  if (mood.skyline === "harbor" && (kind === "lime" || kind === "brick") && tall) return "metal";
  return kind;
}
const SNOW = 0xc9d6e6;

/**
 * Turns the collision boxes a map was built from into the world you see. Every
 * addition sits flush with, or outside, the box it decorates: nothing here may
 * look like cover that isn't, or open space that is.
 */
export function dressMap(scene: THREE.Scene, world: World, mood: Mood) {
  const b = new Build();
  const signs = new Signs();
  const root = world.root ?? scene;
  const boxes: Box[] = [];
  const drop: THREE.Object3D[] = [];
  const lights: THREE.PointLight[] = [];
  const loose: THREE.Mesh[] = [];

  for (const o of [...root.children]) {
    if (o instanceof THREE.PointLight) lights.push(o);
    if (!(o instanceof THREE.Mesh)) continue;
    const mat = o.material as THREE.MeshStandardMaterial;
    const name = (mat.map?.name ?? "") as Kind;
    if (!KINDS.includes(name)) {
      if (o.geometry instanceof THREE.CylinderGeometry || (mat instanceof THREE.MeshStandardMaterial && !mat.map)) loose.push(o);
      continue;
    }
    if (o.geometry instanceof THREE.BoxGeometry && !o.rotation.x && !o.rotation.y && !o.rotation.z) {
      const { width, height, depth } = o.geometry.parameters;
      boxes.push({ x: o.position.x, y: o.position.y, z: o.position.z, w: width, h: height, d: depth, kind: name, offset: mat.polygonOffset });
    } else if (o.geometry instanceof THREE.CylinderGeometry) {
      drum(b, o.position.x, o.position.z, o.position.y - 0.46);
    } else {
      // Ramps and stair rails keep their own shape, joined to the shared surface.
      o.updateMatrix();
      const g = o.geometry.index ? o.geometry : o.geometry.clone();
      b.put(name, g, o.matrix);
    }
    drop.push(o);
  }

  const solid = (x: number, y: number, z: number, skip?: Box) =>
    boxes.some((q) => q !== skip && Math.abs(x - q.x) < q.w / 2 && Math.abs(y - q.y) < q.h / 2 && Math.abs(z - q.z) < q.d / 2);
  const roofed = (x: number, y: number, z: number) =>
    boxes.some((q) => q.y - q.h / 2 > y && Math.abs(x - q.x) < q.w / 2 && Math.abs(z - q.z) < q.d / 2);
  const walkable = (q: Box) =>
    world.colliders.some((c) => Math.abs((c.min.x + c.max.x) / 2 - q.x) < 0.02 && Math.abs((c.min.z + c.max.z) / 2 - q.z) < 0.02 && Math.abs((c.min.y + c.max.y) / 2 - q.y) < 0.02);

  const is = (q: Box, k: keyof typeof COVER_SIZE) => {
    const [w, h, d] = COVER_SIZE[k];
    return Math.abs(q.h - h) < 1e-3 && ((Math.abs(q.w - w) < 1e-3 && Math.abs(q.d - d) < 1e-3) || (Math.abs(q.w - d) < 1e-3 && Math.abs(q.d - w) < 1e-3));
  };
  const trucks = boxes.filter((q) => q.kind === "metal" && (Math.abs(q.h - 1.8) < 0.12 || is(q, "truck")) && Math.max(q.w, q.d) > 4.5 && Math.max(q.w, q.d) < 6.5 && Math.min(q.w, q.d) < 2.6);
  const cabs = new Set<Box>();
  for (const t of trucks) {
    const cab = boxes.find((q) => q.kind === "metal" && q !== t && q.y > t.y && Math.abs(q.x - t.x) < 2.4 && Math.abs(q.z - t.z) < 2.4 && q.h < 1.3 && q.w < 2.6 && q.d < 2.6);
    if (cab) cabs.add(cab);
    halftrack(b, t, cab);
  }

  const { minX, maxX, minZ, maxZ } = world.bounds;
  for (const q of boxes) {
    if (trucks.includes(q) || cabs.has(q)) continue;
    // The blocks that stand for a low truck's axles are inside it.
    if (q.kind === "metal" && q.w === 0.7 && q.d === 0.7 && trucks.some((o) => Math.abs(o.x - q.x) < 2 && Math.abs(o.z - q.z) < 1)) continue;
    const prop = (["rock", "boulder", "sandbags", "hedgehog", "tooth", "palm"] as const).find((k) => is(q, k));
    if (prop) {
      props[prop](b, q);
      continue;
    }
    const top = q.y + q.h / 2;
    const foot = q.y - q.h / 2;
    const small = Math.max(q.w, q.d) <= 3 && Math.min(q.w, q.d) >= 0.45 && q.h >= 0.6 && q.h <= 2.6;
    if (q.kind === "wood" && mood.skyline === "harbor" && q.h > 1.6 && Math.max(q.w, q.d) > 1.9 && Math.min(q.w, q.d) > 1.1) {
      container(b, signs, q);
      continue;
    }
    if (q.kind === "wood" && q.w === q.d && q.w < 0.7 && boxes.some((o) => o.kind === "leaf" && Math.abs(o.x - q.x) < 0.1 && Math.abs(o.z - q.z) < 0.1)) {
      b.cyl("paint", [q.x, foot, q.z], [q.x, top + 0.2, q.z], q.w * 0.56, 0x2b2119, q.w * 0.42, 14);
      continue;
    }
    if (q.kind === "wood" && small) {
      crate(b, signs, q, mood);
      continue;
    }
    if (q.kind === "wood" && Math.abs(q.h - LOGS[1]) < 0.01 && Math.abs(Math.max(q.w, q.d) - LOGS[0]) < 0.01) {
      logs(b, q);
      continue;
    }
    if (q.kind === "metal" && Math.abs(q.h - CANNON[1]) < 0.01 && Math.abs(Math.max(q.w, q.d) - CANNON[0]) < 0.01) {
      if (mood.skyline === "beach") fieldGun(b, q);
      else cannon(b, q, (maxZ + minZ) / 2, (maxX + minX) / 2);
      continue;
    }
    if (q.kind === "leaf") {
      pine(b, q);
      continue;
    }
    // Out in the woods every building wears a tin roof. Nobody can get up there to miss the flat one.
    // On the island they can, and land on this same pitch: see maps/skerry.ts.
    const lodge = mood.skyline === "forest" && top > 2.95 && Math.min(q.w, q.d) > 5;
    if ((lodge || (mood.skyline === "island" && q.h > 0.1 && Math.min(q.w, q.d) > 5.15)) && q.kind === "wood" && q.h < 0.2) {
      const alongX = q.w >= q.d;
      b.box("wood", q.x, q.y, q.z, q.w, q.h, q.d);
      b.gable("metal", q.x, top - 0.08, q.z, q.w + 1.3, q.d + 1.3, Math.min(q.w, q.d) * 0.27, alongX);
      eaves(b, q.x, top - 0.1, q.z, q.w + 1.3, q.d + 1.3, alongX, mood);
      continue;
    }
    // Sheet roofs nobody can stand on become pitched ones.
    const lid = mood.skyline === "docks" && q.kind === "wood" && top > 5.5;
    if ((q.kind === "metal" || lid) && q.h < 0.2 && Math.min(q.w, q.d) > 6 && (lid || !walkable(q))) {
      const alongX = q.w >= q.d;
      b.gable("metal", q.x, top - 0.1, q.z, q.w + 0.9, q.d + 0.9, Math.min(q.w, q.d) * 0.24, alongX);
      b.box("wood", q.x, q.y, q.z, q.w, q.h, q.d);
      eaves(b, q.x, top - 0.12, q.z, q.w + 0.9, q.d + 0.9, alongX, mood);
      continue;
    }
    const floor = q.offset || (top < 0.06 && Math.min(q.w, q.d) > 30);
    b.box(floor ? "ground" : cladding(q.kind, q, mood), q.x, q.y, q.z, q.w, q.h, q.d);
    if (q.kind === "metal" && q.h > 2 && q.w > 10) hull(b, q);

    const edge = Math.max(q.w, q.d) > 50 && q.h > 2;
    if (edge && mood.skyline === "coast") {
      battlement(b, q, top);
      continue;
    }
    if (edge && mood.skyline === "forest") {
      palisade(b, q, top);
      continue;
    }

    const masonry = q.kind === "brick" || q.kind === "plaster" || q.kind === "lime";
    if (!masonry || q.h < 1.9) continue;
    const bulk = Math.min(q.w, q.d) > 3 && top > 5.5 && !roofed(q.x, top + 0.02, q.z);
    // The fort's gun terrace is floor, not a wall to be capped.
    const terrace = mood.skyline === "coast" && Math.min(q.w, q.d) > 3;
    const open = !terrace && !solid(q.x, top + 0.12, q.z, q) && !roofed(q.x, top + 0.1, q.z);
    if (open) {
      const stone = q.kind === "brick" ? 0x59595a : 0x8d8069;
      b.box("paint", q.x, top - 0.05, q.z, q.w + 0.12, 0.1, q.d + 0.12, stone);
      b.box("paint", q.x, top - 0.13, q.z, q.w + 0.05, 0.06, q.d + 0.05, stone);
      if (mood.snow > 0) {
        b.box("snow", q.x, top + 0.035, q.z, q.w + 0.1, 0.09, q.d + 0.1);
      }
    }
    if (bulk && !terrace) roof(b, q, top, mood);

    for (const [nx, nz] of [[1, 0], [-1, 0], [0, 1], [0, -1]] as const) {
      const span = nx ? q.d : q.w;
      if (span < 1.1) continue;
      const fx = q.x + (nx * q.w) / 2;
      const fz = q.z + (nz * q.d) / 2;
      // Only faces a player can see.
      if (Math.abs(fx + nx) > Math.max(-minX, maxX) + 2 && (fx < minX || fx > maxX)) continue;
      if (fz + nz < minZ - 1.5 || fz + nz > maxZ + 1.5) continue;
      const at = (a: number, out: number): [number, number] => [fx + nx * out + (nx ? 0 : a), fz + nz * out + (nz ? 0 : a)];
      const free = (a: number, y: number) => {
        const [px, pz] = at(a, 0.3);
        return !solid(px, y, pz, q);
      };
      const plate = (bucket: "paint" | "glow" | "metal" | "snow", a: number, y: number, len: number, h: number, thick: number, color: number | readonly number[], out = 0) => {
        const [px, pz] = at(a, out + thick / 2);
        b.box(bucket, px, y, pz, nx ? thick : len, h, nx ? len : thick, color);
      };
      if (foot < 0.3 && q.h > 2.2) plate("paint", 0, foot + 0.17, span, 0.34, 0.035, q.kind === "brick" ? 0x3b3b3c : 0x6d6250);
      const H = hash(q.x, q.z, nx, nz);

      if (q.h >= 3.6) {
        const count = Math.max(0, Math.floor((span - 0.6) / 2.9));
        const wy = top - 1.42;
        for (let i = 0; i < count; i++) {
          const a = ((i + 0.5) / count - 0.5) * (span - 0.4);
          if (!free(a - 0.75, wy) || !free(a + 0.75, wy)) continue;
          window_(b, plate, a, wy, hash(q.x, q.z, i, nx * 2 + nz) < mood.lit, hash(q.z, i, q.x), mood, q.kind);
        }
        // Downpipe near one end.
        const e = (H > 0.5 ? 1 : -1) * (span / 2 - 0.22);
        if (span > 3.4 && free(e, 1) && free(e, top - 1)) {
          const [px, pz] = at(e, 0.065);
          b.cyl("paint", [px, foot, pz], [px, top - 0.12, pz], 0.048, STEEL);
          for (let y = foot + 0.6; y < top; y += 1.5) plate("paint", e, y, 0.15, 0.05, 0.12, DARK);
        }
        // Conduit run with a junction box.
        if (span > 4.5 && H > 0.3 && H < 0.8) {
          const y = 2.5 + H * 0.4;
          if (free(-span * 0.3, y) && free(span * 0.3, y)) {
            const [ax, az] = at(-span * 0.36, 0.03);
            const [ex, ez] = at(span * 0.36, 0.03);
            b.cyl("paint", [ax, y, az], [ex, y, ez], 0.018, DARK, 0.018, 6);
            plate("paint", span * 0.1, y, 0.24, 0.32, 0.09, 0x39434a);
          }
        }
      }
      if (open && mood.snow > 0 && span > 1) {
        for (let a = -span / 2 + 0.2; a < span / 2; a += 0.17) {
          const r = hash(fx + a, fz, nx);
          if (r < 0.5 || !free(a, top - 0.3)) continue;
          const [px, pz] = at(a, 0.045);
          b.cyl("wire", [px, top - 0.1, pz], [px, top - 0.1 - (r - 0.42) * 0.75, pz], 0.016, 0x9fc0d8, 0.001, 5);
        }
      }
      // Paper and paint at eye level.
      if (span > 2.3 && q.h > 2.3 && foot < 0.6) {
        const picks: Sign[] = mood.skyline === "docks" || mood.skyline === "harbor" ? ["ember", "stone", "wire", "torn", "smoke", "hours", "num1", "num2"] : ["ember", "stone", "wire", "torn", "ember", "stone", "torn", mood.skyline === "depot" ? "num1" : "torn"];
        const n = Math.floor(span / 7) + (H > 0.55 ? 1 : 0);
        for (let i = 0; i < n; i++) {
          const r = hash(fx, fz, i, 7);
          if (r < 0.3) continue;
          const a = ((i + 0.5) / n - 0.5) * (span - 1.6) + (r - 0.5) * 0.8;
          if (!free(a - 0.5, 1.7) || !free(a + 0.5, 1.7) || !free(a, 1)) continue;
          const s = picks[Math.floor(hash(fz, fx, i) * picks.length)]!;
          const [px, pz] = at(a, 0.012);
          signs.put(s, px, 1.72 + (r - 0.5) * 0.2, pz, nx, nz, s === "num1" || s === "num2" ? 1.3 : 1.05, (r - 0.6) * 0.07);
        }
      }
    }
  }

  siteStencils(signs, world, boxes, solid);
  wallLamps(b, root, lights, boxes, world, solid, mood);
  const halos = lamps(b, lights, loose, mood, solid, roofed);
  for (const o of loose) drop.push(o);
  skyline(b, world, mood);
  for (const o of drop) o.parent?.remove(o);
  return { build: b, signs, halos };
}

/** Trunks laid in courses, filling the box that stops the bullet. */
function logs(b: Build, q: Box) {
  const alongX = q.w > q.d;
  const L = Math.max(q.w, q.d);
  const W = Math.min(q.w, q.d);
  const foot = q.y - q.h / 2;
  const r = 0.37;
  // A dark core, so there is no seeing daylight through a stack that stops a round.
  b.box("paint", q.x, q.y, q.z, alongX ? L - 0.5 : W - 0.6, q.h - 0.4, alongX ? W - 0.6 : L - 0.5, 0x17110c);
  for (let row = 0; row < 3; row++) {
    for (let i = 0; i < 3; i++) {
      const R = r * (0.92 + 0.14 * hash(q.x, q.z, row, i));
      const s = (i - 1) * (W / 2 - r);
      const y = foot + r + row * ((q.h - r * 2) / 2);
      const e = L / 2 - 0.16 * hash(q.z, row, i);
      const P = (a: number): [number, number, number] => (alongX ? [q.x + a, y, q.z + s] : [q.x + s, y, q.z + a]);
      const bark = [0x4a3626, 0x3d2c20, 0x574030][Math.floor(hash(row, i, q.x) * 3)]!;
      b.cyl("paint", P(-e), P(e), R, bark, R * 0.94, 14);
      // Sawn ends: pale wood and a darker heart.
      for (const t of [-1, 1]) {
        b.cyl("paint", P(t * e), P(t * (e + 0.012)), R * 0.88, 0xb98f5c, R * 0.88, 14);
        b.cyl("paint", P(t * e), P(t * (e + 0.018)), R * 0.5, 0xa67a48, R * 0.5, 12);
        b.cyl("paint", P(t * e), P(t * (e + 0.024)), R * 0.14, 0x7c5630, R * 0.14, 8);
      }
    }
  }
  // Stakes hold the stack.
  for (const a of [-L * 0.3, L * 0.3]) {
    for (const s of [-1, 1]) {
      const x = q.x + (alongX ? a : s * (W / 2 - 0.02));
      const z = q.z + (alongX ? s * (W / 2 - 0.02) : a);
      b.box("wood", x, foot + 1.05, z, 0.1, 2.1, 0.1);
    }
  }
}

/** Garrison gun on a truck carriage, muzzle to the nearest wall. */
function cannon(b: Build, q: Box, cz: number, cx: number) {
  const alongX = q.w > q.d;
  const f = alongX ? (q.x < cx ? -1 : 1) : q.z < cz ? -1 : 1;
  const foot = q.y - q.h / 2;
  const P = (a: number, y: number, s: number): [number, number, number] => (alongX ? [q.x + a * f, foot + y, q.z + s] : [q.x + s, foot + y, q.z + a * f]);
  const box = (k: "wood" | "paint", a: number, y: number, s: number, l: number, h: number, w: number, c?: number) => {
    const p = P(a, y, s);
    b.box(k, p[0], p[1], p[2], alongX ? l : w, h, alongX ? w : l, c);
  };
  const iron = 0x1a1d20;
  const red = 0x6b2418;
  box("paint", -0.35, 0.34, 0, 1.9, 0.16, 0.86, red);
  for (const s of [-1, 1]) {
    // Stepped cheeks.
    for (const [a, l, h] of [[0.2, 0.8, 0.62], [-0.45, 0.6, 0.46], [-0.98, 0.56, 0.3]] as const) box("paint", a, 0.3 + h / 2, s * 0.42, l, h, 0.13, red);
    for (const a of [0.3, -1.02]) {
      b.cyl("paint", P(a, 0.24, s * 0.46), P(a, 0.24, s * 0.64), 0.24, 0x3a2a1c, 0.24, 18);
      b.cyl("paint", P(a, 0.24, s * 0.46), P(a, 0.24, s * 0.65), 0.07, iron, 0.07, 10);
    }
    b.cyl("paint", P(0.22, 0.83, s * 0.2), P(0.22, 0.83, s * 0.5), 0.07, iron, 0.07, 10);
  }
  // Barrel: breech, tube, muzzle swell.
  b.cyl("paint", P(-1.2, 0.8, 0), P(-0.3, 0.84, 0), 0.27, iron, 0.25, 20);
  b.cyl("paint", P(-0.3, 0.84, 0), P(1.3, 0.92, 0), 0.24, iron, 0.165, 20);
  b.cyl("paint", P(1.26, 0.918, 0), P(1.48, 0.93, 0), 0.19, iron, 0.215, 20);
  b.cyl("paint", P(1.478, 0.93, 0), P(1.486, 0.93, 0), 0.1, 0x050505, 0.1, 14);
  for (const a of [-1.16, -0.3, 0.35]) b.cyl("paint", P(a - 0.04, 0.82 + (a + 1.2) * 0.045, 0), P(a + 0.04, 0.82 + (a + 1.2) * 0.045, 0), 0.285 - (a + 1.2) * 0.02, iron, 0.285 - (a + 1.2) * 0.02, 20);
  const k = P(-1.36, 0.79, 0);
  b.ball("paint", k[0], k[1], k[2], 0.1, 0.1, 0.1, iron);
}

/** Sea wall: a string course, merlons and deep footings. They stand on top of the wall, out of anyone's reach. */
function battlement(b: Build, q: Box, top: number) {
  const alongX = q.w > q.d;
  const L = Math.max(q.w, q.d);
  const at = (a: number, y: number, l: number, h: number, t: number, kind: "lime" | "rock" = "lime") => b.box(kind, q.x + (alongX ? a : 0), y, q.z + (alongX ? 0 : a), alongX ? l : t, h, alongX ? t : l);
  at(0, top - 0.1, L + 0.5, 0.2, 0.7);
  at(0, top - 0.75, L + 0.1, 0.12, 0.44);
  at(0, 0.22, L, 0.44, 0.5);
  const n = Math.round(L / 2.6);
  for (let i = 0; i < n; i++) {
    const a = ((i + 0.5) / n - 0.5) * L;
    at(a, top + 0.36, 1.35, 0.72, 0.5);
    at(a, top + 0.76, 1.5, 0.1, 0.64);
  }
  // Buttresses between the merlons, shallow enough to brush past.
  for (let a = -L / 2 + 4; a < L / 2 - 2; a += 7.8) at(a, top / 2, 0.9, top, 0.46);
}

/** Split-log fence with posts and rails. */
function palisade(b: Build, q: Box, top: number) {
  const alongX = q.w > q.d;
  const L = Math.max(q.w, q.d);
  const n = Math.round(L / 0.46);
  for (let i = 0; i <= n; i++) {
    const a = (i / n - 0.5) * L;
    const r = hash(q.x + a, q.z);
    const x = q.x + (alongX ? a : 0);
    const z = q.z + (alongX ? 0 : a);
    const h = top + 0.1 + r * 0.4;
    const c = [0x54402d, 0x463425, 0x604a35][Math.floor(r * 3)]!;
    b.cyl("paint", [x, 0, z], [x, h, z], 0.235, c, 0.22, 9);
    b.cyl("paint", [x, h, z], [x, h + 0.34, z], 0.22, 0x8a6a44, 0.02, 9);
  }
  for (const y of [0.9, 2.9]) b.box("wood", q.x, y, q.z, alongX ? L : 0.52, 0.2, alongX ? 0.52 : L);
}

type Plate = (bucket: "paint" | "glow" | "metal" | "snow", a: number, y: number, len: number, h: number, thick: number, color: number | readonly number[], out?: number) => void;

function window_(b: Build, plate: Plate, a: number, y: number, lit: boolean, r: number, mood: Mood, kind: Kind) {
  if (mood.skyline === "village" || mood.skyline === "desert" || mood.skyline === "dunes" || mood.skyline === "coast" || mood.skyline === "forest") {
    cottage(plate, a, y, lit, r, mood);
    return;
  }
  const w = 1.42;
  const h = 1.3;
  const lintel = kind === "brick" ? 0x55524f : 0x84775f;
  plate("paint", a, y, w + 0.14, h + 0.14, 0.03, DARK);
  if (lit) {
    for (let i = 0; i < 3; i++) {
      const k = 0.55 + 0.6 * hash(r * 91, i) + (i === 1 ? 0.15 : 0);
      plate("glow", a + (i - 1) * 0.46, y - 0.31, 0.44, 0.6, 0.036, mood.window.map((c) => c * k * 0.75));
      plate("glow", a + (i - 1) * 0.46, y + 0.33, 0.44, 0.58, 0.036, mood.window.map((c) => c * k));
    }
  } else plate("paint", a, y, w, h, 0.036, 0x141c24);
  for (const x of [-0.71, -0.235, 0.235, 0.71]) plate("paint", a + x, y, 0.045, h, 0.062, 0x1b2024);
  for (const v of [-0.64, 0, 0.64]) plate("paint", a, y + v, w + 0.05, 0.05, 0.062, 0x1b2024);
  plate("paint", a, y + h / 2 + 0.16, w + 0.36, 0.17, 0.075, lintel);
  plate("paint", a, y - h / 2 - 0.1, w + 0.3, 0.08, 0.15, lintel);
  if (mood.snow > 0) plate("snow", a, y - h / 2 - 0.035, w + 0.26, 0.055, 0.14, SNOW);
}

/** Narrow casement. Painted shutters in the village, barred in the desert. */
function cottage(plate: Plate, a: number, y: number, lit: boolean, r: number, mood: Mood) {
  const w = 0.78;
  const h = 1.36;
  const place = mood.skyline;
  const trim = place === "village" ? 0xb9ab8e : place === "forest" ? 0x5b4a38 : 0x7a5f42;
  plate("paint", a, y, w + 0.22, h + 0.22, 0.03, trim);
  if (lit) for (const v of [-0.34, 0.34]) plate("glow", a, y + v, w, h / 2 - 0.03, 0.036, mood.window.map((c) => c * (0.5 + 0.5 * hash(r * 77, v))));
  else plate("paint", a, y, w, h, 0.036, 0x121a22);
  plate("paint", a, y, 0.05, h, 0.06, trim);
  plate("paint", a, y + 0.02, w, 0.05, 0.06, trim);
  if (place === "village") {
    const c = [0x2f4a3e, 0x5a2f2a, 0x35495c][Math.floor(r * 3)]!;
    for (const s of [-1, 1]) {
      plate("paint", a + s * (w / 2 + 0.33), y, 0.44, h + 0.1, 0.05, c);
      for (let k = -0.55; k < 0.6; k += 0.14) plate("paint", a + s * (w / 2 + 0.33), y + k, 0.34, 0.05, 0.068, c);
    }
    plate("paint", a, y - h / 2 - 0.16, w + 0.3, 0.1, 0.14, 0x8f8268);
  } else if (place === "forest") {
    plate("paint", a, y + h / 2 + 0.17, w + 0.44, 0.1, 0.18, trim);
    plate("paint", a, y - h / 2 - 0.15, w + 0.34, 0.08, 0.14, trim);
  } else {
    for (const v of [-0.24, 0, 0.24]) plate("paint", a + v, y, 0.025, h, 0.08, DARK);
    plate("paint", a, y + h / 2 + 0.17, w + 0.44, 0.12, 0.2, trim);
  }
}

function eaves(b: Build, x: number, y: number, z: number, w: number, d: number, alongX: boolean, mood: Mood) {
  for (const s of [-1, 1]) {
    if (alongX) b.cyl("paint", [x - w / 2, y, z + (s * d) / 2], [x + w / 2, y, z + (s * d) / 2], 0.07, STEEL);
    else b.cyl("paint", [x + (s * w) / 2, y, z - d / 2], [x + (s * w) / 2, y, z + d / 2], 0.07, STEEL);
    if (mood.snow <= 0) continue;
    const L = alongX ? w : d;
    for (let a = -L / 2; a < L / 2; a += 0.13) {
      const r = hash(x + a, z, s);
      if (r < 0.35) continue;
      const px = alongX ? x + a : x + (s * w) / 2;
      const pz = alongX ? z + (s * d) / 2 : z + a;
      b.cyl("wire", [px, y - 0.04, pz], [px, y - 0.04 - (r - 0.3) * 1.05, pz], 0.02, 0x9fc0d8, 0.001, 5);
    }
  }
}

/** Solid blocks along the edge of the map: roofs, stacks and vents above play. */
function roof(b: Build, q: Box, top: number, mood: Mood) {
  const alongX = q.w >= q.d;
  const r = hash(q.x, q.z);
  const s = Math.min(q.w, q.d);
  if (r < 0.75) {
    b.gable(mood.skyline === "desert" ? "lime" : "metal", q.x, top + 0.02, q.z, q.w + 0.7, q.d + 0.7, s * 0.34, alongX);
    eaves(b, q.x, top, q.z, q.w + 0.7, q.d + 0.7, alongX, mood);
  }
  const cx = q.x + (alongX ? q.w * 0.28 : q.w * 0.18);
  const cz = q.z + (alongX ? q.d * 0.18 : q.d * 0.28);
  b.box("brick", cx, top + s * 0.3, cz, 0.75, s * 0.6 + 1, 0.75);
  b.box("paint", cx, top + s * 0.6 + 0.55, cz, 0.92, 0.12, 0.92, 0x4a4846);
}

function drum(b: Build, x: number, z: number, y: number) {
  const r = hash(x, z);
  const c = r < 0.4 ? 0x5a2316 : r < 0.75 ? 0x24404a : 0x4d4a35;
  b.cyl("paint", [x, y, z], [x, y + 0.9, z], 0.285, c, 0.285, 24);
  for (const h of [0.02, 0.31, 0.61, 0.89]) b.cyl("paint", [x, y + h - 0.014, z], [x, y + h + 0.014, z], 0.3, c, 0.3, 24);
  b.cyl("paint", [x + 0.13, y + 0.9, z + 0.06], [x + 0.13, y + 0.925, z + 0.06], 0.035, STEEL);
}

function crate(b: Build, signs: Signs, q: Box, mood: Mood) {
  const { x, y, z, w, h, d } = q;
  const r = hash(x, z, y);
  b.box("wood", x, y, z, w - 0.05, h - 0.02, d - 0.05);
  const t = 0.075;
  // Corner posts and rails, dressed proud of the boards but inside the hitbox.
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) b.box("wood", x + sx * (w / 2 - t / 2), y, z + sz * (d / 2 - t / 2), t, h, t);
  for (const sy of [-1, 1]) {
    for (const s of [-1, 1]) {
      b.box("wood", x, y + sy * (h / 2 - t / 2), z + s * (d / 2 - 0.02), w, t, 0.04);
      b.box("wood", x + s * (w / 2 - 0.02), y + sy * (h / 2 - t / 2), z, 0.04, t, d);
    }
  }
  if (Math.min(w, d) > 0.7) {
    const L = Math.hypot(w, h) - 0.16;
    const M = Math.hypot(d, h) - 0.16;
    if (r < 0.55) {
      for (const s of [-1, 1]) {
        b.box("wood", x, y, z + s * (d / 2 - 0.018), L, 0.07, 0.03, undefined, 0, 0, Math.atan2(h, w) * s);
        b.box("wood", x + s * (w / 2 - 0.018), y, z, 0.03, 0.07, M, undefined, 0, Math.atan2(h, d) * s, 0);
      }
    } else {
      for (const f of [-0.22, 0.22]) b.box("paint", x, y + h * f, z, w - 0.02, 0.045, d - 0.02, STEEL);
      const s: Sign = r < 0.7 ? "crate1" : r < 0.85 ? "crate2" : "crate3";
      const k = Math.min(w, d, h) * 0.62;
      signs.put(s, x, y, z + d / 2 - 0.02, 0, 1, k);
      signs.put(s, x, y, z - d / 2 + 0.02, 0, -1, k);
      signs.put(s, x + w / 2 - 0.02, y, z, 1, 0, k);
      signs.put(s, x - w / 2 + 0.02, y, z, -1, 0, k);
    }
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) for (const sy of [-1, 1]) b.box("paint", x + sx * (w / 2 - 0.055), y + sy * (h / 2 - 0.055), z + sz * (d / 2 - 0.055), 0.115, 0.115, 0.115, 0x2d2f31);
  }
  void mood;
}

/** Shipping container: ribbed sides, corner castings, locking bars on the short end. */
function container(b: Build, signs: Signs, q: Box) {
  const { x, y, z, w, h, d } = q;
  const c = [0x7a3320, 0x23505c, 0x8a6a24, 0x3f5244, 0x5d6468][Math.floor(hash(x, z) * 5)]!;
  const n = Math.max(1, Math.round(h / 2.6));
  for (let l = 0; l < n; l++) {
    const H = h / n;
    const cy = y - h / 2 + H * (l + 0.5);
    b.box("paint", x, cy, z, w - 0.09, H - 0.02, d - 0.09, c);
    for (const s of [-1, 1]) {
      for (let a = -w / 2 + 0.2; a < w / 2 - 0.12; a += 0.24) b.box("paint", x + a, cy, z + s * (d / 2 - 0.035), 0.12, H - 0.24, 0.05, c);
      for (let a = -d / 2 + 0.2; a < d / 2 - 0.12; a += 0.24) b.box("paint", x + s * (w / 2 - 0.035), cy, z + a, 0.05, H - 0.24, 0.12, c);
      for (const t of [-1, 1]) {
        b.box("paint", x + s * (w / 2 - 0.05), cy, z + t * (d / 2 - 0.05), 0.1, H, 0.1, c);
        for (const v of [-1, 1]) b.box("paint", x + s * (w / 2 - 0.08), cy + v * (H / 2 - 0.07), z + t * (d / 2 - 0.08), 0.17, 0.14, 0.17, STEEL);
      }
      for (const v of [-1, 1]) {
        b.box("paint", x, cy + v * (H / 2 - 0.06), z + s * (d / 2 - 0.04), w, 0.11, 0.08, c);
        b.box("paint", x + s * (w / 2 - 0.04), cy + v * (H / 2 - 0.06), z, 0.08, 0.11, d, c);
      }
      const k = Math.min(1.5, H * 0.62);
      if (hash(x, z, s) > 0.38) continue;
      const mark: Sign = hash(z, x) < 0.5 ? "num1" : "num2";
      if (w > d) signs.put(mark, x + s * w * 0.28, cy + 0.12, z + s * (d / 2 + 0.004), 0, s, k);
      else signs.put(mark, x + s * (w / 2 + 0.004), cy + 0.12, z - s * d * 0.28, s, 0, k);
    }
  }
}

/** Armoured half-track filling exactly the boxes that stop bullets. */
function halftrack(b: Build, t: Box, cab?: Box) {
  const alongX = t.w > t.d;
  const L = Math.max(t.w, t.d);
  const W = Math.min(t.w, t.d);
  const y0 = t.y - t.h / 2;
  // Drawn 1.8 m high, and squat where the box is lower.
  const k = t.h / 1.8;
  const f = cab ? Math.sign(alongX ? cab.x - t.x : cab.z - t.z) || 1 : 1;
  const P = (a: number, y: number, s: number): [number, number, number] => (alongX ? [t.x + a * f, y0 + y * k, t.z + s] : [t.x + s, y0 + y * k, t.z + a * f]);
  const box = (a: number, y: number, s: number, l: number, h: number, w: number, c: number, pitch = 0) => {
    const p = P(a, y, s);
    b.box("paint", p[0], p[1], p[2], alongX ? l : w, h * k, alongX ? w : l, c, 0, alongX ? 0 : -pitch * f, alongX ? pitch * f : 0);
  };
  const olive = hash(t.x, t.z) < 0.5 ? 0x3b4238 : 0x46504f;
  const lo = 0x2b302a;
  box(0, 0.62, 0, L - 0.2, 0.95, W - 0.42, DARK);
  box(-0.35, 1.36, 0, L - 0.75, 0.86, W - 0.06, olive);
  box(-0.35, 1.76, 0, L - 0.7, 0.07, W, lo);
  // Bonnet, grille and bumper.
  box(L / 2 - 0.62, 1.2, 0, 1.2, 0.84, W - 0.5, olive);
  box(L / 2 - 0.62, 1.66, 0, 1.24, 0.1, W - 0.44, lo, -0.05);
  for (let i = 0; i < 6; i++) box(L / 2 - 0.02, 0.98 + i * 0.115, 0, 0.05, 0.05, W - 0.8, DARK);
  box(L / 2 - 0.05, 0.62, 0, 0.12, 0.24, W - 0.04, STEEL);
  for (const s of [-1, 1]) {
    const e = s * (W / 2 - 0.2);
    // Front wheel and mudguard.
    const wx = L / 2 - 0.78;
    b.cyl("paint", P(wx, 0.5, e - 0.17), P(wx, 0.5, e + 0.17), 0.5 * k, 0x121315, 0.5 * k, 24);
    b.cyl("paint", P(wx, 0.5, e - 0.185), P(wx, 0.5, e + 0.185), 0.27, olive, 0.27, 16);
    b.cyl("paint", P(wx, 0.5, e - 0.2), P(wx, 0.5, e + 0.2), 0.09, STEEL, 0.09, 10);
    box(wx, 1.06, e, 1.25, 0.08, 0.38, lo);
    // Track run: road wheels inside a belt with links.
    const a0 = -L / 2 + 0.52;
    const a1 = 0.55;
    for (let i = 0; i < 6; i++) {
      const a = a0 + ((a1 - a0) * i) / 5;
      const big = i === 0 || i === 5;
      const R = (big ? 0.4 : 0.3) * k;
      b.cyl("paint", P(a, big ? 0.5 : 0.36, e - 0.15), P(a, big ? 0.5 : 0.36, e + 0.18), R, 0x1b1d1e, R, 20);
      b.cyl("paint", P(a, big ? 0.5 : 0.36, e - 0.16), P(a, big ? 0.5 : 0.36, e + 0.195), R * 0.5, olive, R * 0.5, 12);
    }
    const n = 24;
    for (let i = 0; i < n; i++) {
      const a = a0 - 0.3 + ((a1 - a0 + 0.6) * i) / (n - 1);
      box(a, 0.045, e, 0.1, 0.09, 0.4, 0x24221f);
      box(a, 0.93, e, 0.1, 0.07, 0.4, 0x24221f);
    }
    box((a0 + a1) / 2, 1.02, e, a1 - a0 + 1, 0.05, 0.4, lo);
    // Stowage, rivets and lamps.
    for (let i = 0; i < 9; i++) for (const y of [1.02, 1.68]) box(-L / 2 + 0.35 + i * 0.4, y, s * (W / 2 - 0.02), 0.04, 0.04, 0.05, lo);
    box(-1.4, 1.4, s * (W / 2 - 0.02), 0.72, 0.4, 0.05, 0x514a33);
    b.cyl("paint", P(L / 2 - 0.28, 1.2, s * (W / 2 - 0.2)), P(L / 2 - 0.05, 1.2, s * (W / 2 - 0.2)), 0.11, DARK, 0.13, 14);
    const lens = P(L / 2 - 0.04, 1.2, s * (W / 2 - 0.2));
    b.ball("glow", lens[0], lens[1], lens[2], 0.09, 0.09, 0.09, [0.9, 0.62, 0.3]);
  }
  if (cab) {
    const l = alongX ? cab.w : cab.d;
    const w = alongX ? cab.d : cab.w;
    const a = (alongX ? cab.x - t.x : cab.z - t.z) * f;
    const y = cab.y - y0;
    box(a, y, 0, l, cab.h, w, olive);
    box(a, y + cab.h / 2 - 0.03, 0, l + 0.02, 0.06, w + 0.02, lo);
    for (const s of [-0.24, 0.24]) {
      box(a + l / 2, y + 0.16, s * w, 0.03, 0.3, w * 0.36, 0x10171d);
      box(a + l / 2 + 0.015, y + 0.35, s * w, 0.05, 0.06, w * 0.4, lo);
    }
    for (const s of [-1, 1]) {
      box(a + 0.1, y + 0.14, (s * w) / 2, 0.62, 0.32, 0.03, 0x10171d);
      box(a + 0.1, y - 0.24, (s * w) / 2, 0.9, 0.03, 0.04, lo);
      box(a - 0.25, y - 0.12, (s * w) / 2, 0.16, 0.04, 0.05, STEEL);
    }
  }
}

function hull(b: Build, q: Box) {
  const y0 = q.y - q.h / 2;
  // Slip sits under the keel: timber shoring and beams, so its ceiling catches the lamp.
  b.box("wood", q.x, y0 - 0.02, q.z, q.w, 0.05, q.d);
  for (let a = -q.w / 2 + 0.8; a < q.w / 2; a += 1.9) b.box("wood", q.x + a, y0 - 0.1, q.z, 0.2, 0.16, q.d);
  // Boot-topping: anti-fouling red below, a pale waterline, then rust-streaked grey.
  b.box("paint", q.x, y0 + 0.47, q.z, q.w + 0.03, 0.9, q.d + 0.03, 0x4c1710);
  b.box("paint", q.x, y0 + 0.95, q.z, q.w + 0.035, 0.09, q.d + 0.035, 0xb7b3a6);
  for (const s of [-1, 1]) {
    for (let a = -q.w / 2 + 0.5; a < q.w / 2; a += 0.5) for (const y of [1.25, 2.4]) b.ball("paint", q.x + a, y0 + y, q.z + (s * q.d) / 2, 0.025, 0.025, 0.02, 0x2b3942);
    for (let a = -q.w / 2 + 1.6; a < q.w / 2 - 1; a += 2.2) {
      const z = q.z + (s * q.d) / 2;
      b.cyl("paint", [q.x + a, y0 + 1.8, z - 0.03], [q.x + a, y0 + 1.8, z + 0.03], 0.24, STEEL, 0.24, 20);
      b.cyl("glow", [q.x + a, y0 + 1.8, z - 0.036], [q.x + a, y0 + 1.8, z + 0.036], 0.17, [1.3, 0.7, 0.28], 0.17, 20);
    }
  }
  b.box("paint", q.x, y0 + q.h + 0.06, q.z, q.w + 0.2, 0.12, q.d + 0.2, 0x2a3238);
  for (let a = -q.w / 2; a <= q.w / 2 + 0.01; a += q.w / 10) {
    for (const s of [-1, 1]) b.cyl("paint", [q.x + a, y0 + q.h, q.z + (s * q.d) / 2], [q.x + a, y0 + q.h + 1, q.z + (s * q.d) / 2], 0.022, 0x9ba3a2);
  }
  for (const h of [0.55, 1]) for (const s of [-1, 1]) b.cyl("paint", [q.x - q.w / 2, y0 + q.h + h, q.z + (s * q.d) / 2], [q.x + q.w / 2, y0 + q.h + h, q.z + (s * q.d) / 2], 0.016, 0x9ba3a2);
  // Superstructure above the reach of any shot.
  b.box("paint", q.x + 2.6, y0 + q.h + 1.5, q.z, 5.6, 2.9, 5.4, 0x9a9c94);
  b.box("paint", q.x + 2.6, y0 + q.h + 3.6, q.z, 4.2, 1.5, 4.4, 0xa9aaa1);
  b.box("glow", q.x + 0.49, y0 + q.h + 3.8, q.z, 0.04, 0.55, 3.8, [1.5, 0.86, 0.38]);
  b.cyl("paint", [q.x + 3.4, y0 + q.h + 4.2, q.z], [q.x + 3.6, y0 + q.h + 7.6, q.z], 0.85, 0x7a2415, 0.78, 20);
  b.cyl("paint", [q.x - 4.5, y0 + q.h, q.z], [q.x - 4.5, y0 + q.h + 8, q.z], 0.13, 0x9ba3a2, 0.07);
  b.ball("glow", q.x - 4.5, y0 + q.h + 8.1, q.z, 0.12, 0.12, 0.12, [6, 0.5, 0.2]);
}

/** A faceted stone that fills its box, so what stops a bullet is what you see. */
function stone(b: Build, q: Box) {
  const g = new THREE.IcosahedronGeometry(1, 2);
  const p = g.attributes.position as THREE.BufferAttribute;
  for (let i = 0; i < p.count; i++) {
    const [x, y, z] = [p.getX(i), p.getY(i), p.getZ(i)];
    // Halfway from a ball to a brick.
    const m = Math.max(Math.abs(x), Math.abs(y), Math.abs(z));
    const k = (0.42 + 0.58 / m) * (0.93 + 0.13 * hash(x * 3 + q.x, y * 3, z * 3 + q.z));
    p.setXYZ(i, x * k, y * k, z * k);
  }
  g.computeVertexNormals();
  const m = new THREE.Matrix4().makeRotationY((hash(q.x, q.z) - 0.5) * 0.3);
  m.scale(new THREE.Vector3(q.w / 1.94, q.h / 1.86, q.d / 1.94)).setPosition(q.x, q.y - 0.05, q.z);
  b.put("rock", g, m);
  g.dispose();
}

function sandbags(b: Build, q: Box) {
  const along = q.w > q.d;
  const len = Math.max(q.w, q.d),
    deep = Math.min(q.w, q.d);
  const rows = 5,
    h = q.h / rows;
  for (let r = 0; r < rows; r++) {
    const n = 5;
    for (let i = 0; i < n + (r % 2 ? 1 : 0); i++) {
      for (const s of [-1, 1]) {
        const a = Math.max(-len / 2 + 0.22, Math.min(len / 2 - 0.22, ((i + (r % 2 ? 0 : 0.5)) / n - 0.5) * len));
        const o = (s * deep) / 4;
        const c = 0.86 + 0.24 * hash(i, r, s + q.x);
        b.ball("paint", q.x + (along ? a : o), q.y - q.h / 2 + h * (r + 0.5), q.z + (along ? o : a), along ? 0.31 : 0.22, h * 0.6, along ? 0.22 : 0.31, [0.36 * c, 0.265 * c, 0.15 * c]);
      }
    }
  }
}

/** Three steel beams bolted through one another. */
function hedgehog(b: Build, q: Box) {
  const r = q.w / 2 + 0.16;
  const spin = hash(q.x, q.z) * 6;
  const foot = q.y - q.h / 2;
  for (let i = 0; i < 3; i++) {
    const a = spin + (i * Math.PI * 2) / 3;
    const dir = new THREE.Vector3(Math.cos(a) * r, q.h / 2, Math.sin(a) * r);
    const m = new THREE.Matrix4().compose(
      new THREE.Vector3(q.x, foot + q.h / 2, q.z),
      new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir.clone().normalize()),
      new THREE.Vector3(1, 1, 1),
    );
    const L = dir.length() * 2;
    for (const [x, z, w, d] of [[0, 0, 0.05, 0.24], [0, 0.13, 0.26, 0.04], [0, -0.13, 0.26, 0.04]] as const) {
      const g = new THREE.BoxGeometry(w, L, d).translate(x, 0, z);
      b.put("metal", g, m);
      g.dispose();
    }
  }
  b.box("metal", q.x, foot + q.h / 2, q.z, 0.5, 0.42, 0.5, undefined, spin);
}

/** Concrete pyramid on a footing. */
function tooth(b: Build, q: Box) {
  const foot = q.y - q.h / 2;
  b.box("plaster", q.x, foot + 0.15, q.z, q.w, 0.3, q.d);
  const g = new THREE.CylinderGeometry(0.42, 0.98, q.h - 0.3, 4, 1).rotateY(Math.PI / 4).toNonIndexed();
  g.computeVertexNormals();
  b.put("plaster", g, new THREE.Matrix4().setPosition(q.x, foot + 0.3 + (q.h - 0.3) / 2, q.z));
  g.dispose();
}

function palm(b: Build, q: Box) {
  const foot = q.y - q.h / 2;
  const H = hash(q.x, q.z);
  const n = 9;
  // The trunk leans, but never out of the box that stops a shot until it is overhead.
  const at = (k: number): [number, number, number] => [q.x + Math.cos(H * 6) * 0.9 * k ** 3, foot + q.h * 1.12 * k, q.z + Math.sin(H * 6) * 0.9 * k ** 3];
  for (let i = 0; i < n; i++) b.cyl("paint", at(i / n), at((i + 1) / n), 0.21 - i * 0.008, i % 2 ? 0x5a4630 : 0x4c3a28, 0.175 - i * 0.008, 10);
  const [x, y, z] = at(1);
  for (let f = 0; f < 13; f++) {
    const a = (f / 13) * Math.PI * 2 + H * 3;
    const droop = 0.5 + 0.7 * hash(f, q.x);
    const pos: number[] = [];
    const rib = (t: number, s: number): [number, number, number] => {
      const out = t * 2.7;
      const w = s * 0.34 * Math.sin(Math.PI * Math.min(1, t * 0.86 + 0.1));
      return [Math.cos(a) * out - Math.sin(a) * w, 0.7 * Math.sin(t * 2) - droop * 1.9 * t * t - Math.abs(s) * 0.12, Math.sin(a) * out + Math.cos(a) * w];
    };
    for (let i = 0; i < 6; i++)
      for (const s of [-1, 1]) {
        const [p0, p1, p2, p3] = [rib(i / 6, 0), rib((i + 1) / 6, 0), rib(i / 6, s), rib((i + 1) / 6, s)];
        for (const t of [[p0, p2, p1], [p1, p2, p3], [p0, p1, p2], [p1, p3, p2]]) for (const v of t) pos.push(...v!);
      }
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
    g.computeVertexNormals();
    b.put("leaf", g, new THREE.Matrix4().setPosition(x, y, z));
  }
}

const props = { rock: stone, boulder: stone, sandbags, hedgehog, tooth, palm };

/** Anti-tank gun pointed out to sea. */
function fieldGun(b: Build, q: Box) {
  const foot = q.y - q.h / 2;
  const along = q.w > q.d;
  const P = (a: number, y: number, s: number): [number, number, number] => (along ? [q.x + a, foot + y, q.z + s] : [q.x + s, foot + y, q.z - a]);
  const grey = 0x4b5046;
  const bx = (a: number, y: number, s: number, l: number, h: number, w: number, c = grey) => {
    const p = P(a, y, s);
    b.box("paint", p[0], p[1], p[2], along ? l : w, h, along ? w : l, c);
  };
  bx(0.25, 0.72, -0.4, 0.07, 0.86, 0.5);
  bx(0.25, 0.72, 0.4, 0.07, 0.86, 0.5);
  bx(0.25, 0.42, 0, 0.07, 0.3, 0.34);
  for (const s of [-0.54, 0.54]) {
    b.cyl("paint", P(0.1, 0.38, s - 0.07), P(0.1, 0.38, s + 0.07), 0.38, 0x1c1e1f, 0.38, 20);
    b.cyl("paint", P(0.1, 0.38, s - 0.08), P(0.1, 0.38, s + 0.08), 0.22, grey, 0.22, 14);
    b.cyl("paint", P(-0.1, 0.4, s * 0.3), P(-1.46, 0.1, s * 0.85), 0.06, grey, 0.05, 8);
  }
  b.cyl("paint", P(-0.5, 0.82, 0), P(0.3, 0.84, 0), 0.12, 0x33372f, 0.11, 14);
  b.cyl("paint", P(0.3, 0.84, 0), P(1.95, 0.9, 0), 0.065, 0x33372f, 0.05, 14);
  b.cyl("paint", P(1.9, 0.898, 0), P(2.15, 0.906, 0), 0.085, 0x2a2d28, 0.085, 14);
}

function pine(b: Build, q: Box) {
  const base = q.y - q.h / 2;
  const r = Math.min(q.w, q.d) / 2;
  b.fir(q.x, base, q.z, r * 1.12, q.h * 1.35);
}

function siteStencils(signs: Signs, world: World, boxes: Box[], solid: (x: number, y: number, z: number, s?: Box) => boolean) {
  for (const s of world.sites) {
    const call = s.call === "B" ? "B" : "A";
    let near = 0;
    let far = 0;
    const walls = boxes
      .filter((q) => ["brick", "plaster", "lime", "wood", "metal"].includes(q.kind) && q.h > 2.2)
      .map((q) => ({ q, d: Math.hypot(q.x - s.x, q.z - s.z) }))
      .sort((a, b) => a.d - b.d);
    for (const { q, d } of walls) {
      for (const [nx, nz] of [[1, 0], [-1, 0], [0, 1], [0, -1]] as const) {
        const span = nx ? q.d : q.w;
        if (span < 2.6) continue;
        const x = q.x + nx * (q.w / 2 + 0.014);
        const z = q.z + nz * (q.d / 2 + 0.014);
        const toSite = (s.x - x) * nx + (s.z - z) * nz > 0;
        const y = d < 9 ? s.y + 1.9 : 2.5;
        if (Math.abs(y - q.y) > q.h / 2 - 0.6) continue;
        if (solid(x + nx * 0.3, y, z + nz * 0.3) || solid(x + nx * 0.9, 1.2, z + nz * 0.9)) continue;
        if (d < 11 && toSite && near < 3) {
          signs.put(call, x, y, z, nx, nz, 1.9);
          near += 1;
        } else if (d >= 11 && d < 34 && far < 7) {
          // Arrow art points to the reader's right; only hang it where that is true.
          const right = (s.x - x) * nz + (s.z - z) * -nx;
          if (right < 4) continue;
          signs.put(call === "A" ? "arrowA" : "arrowB", x, 2.55, z, nx, nz, 1.25);
          far += 1;
        }
      }
    }
  }
}

/** Maps drawn without fixtures get bracket lamps, high on the walls that face open ground. */
function wallLamps(b: Build, root: THREE.Object3D, lights: THREE.PointLight[], boxes: Box[], world: World, solid: (x: number, y: number, z: number) => boolean, mood: Mood) {
  if (lights.length >= 6) return;
  const { minX, maxX, minZ, maxZ } = world.bounds;
  const spots: { x: number; z: number; nx: number; nz: number; y: number; r: number }[] = [];
  for (const q of boxes) {
    if (!["brick", "plaster", "lime", "metal"].includes(q.kind) || q.y + q.h / 2 < 3.5 || q.y - q.h / 2 > 1) continue;
    for (const [nx, nz] of [[1, 0], [-1, 0], [0, 1], [0, -1]] as const) {
      const span = nx ? q.d : q.w;
      if (span < 2) continue;
      for (let a = -span / 2 + 1; a <= span / 2 - 1 + 1e-6; a += 2.5) {
        const x = q.x + nx * (q.w / 2) + (nx ? 0 : a);
        const z = q.z + nz * (q.d / 2) + (nz ? 0 : a);
        if (x + nx < minX || x + nx > maxX || z + nz < minZ || z + nz > maxZ) continue;
        if ([0.4, 1.5, 3].some((o) => solid(x + nx * o, 3.05, z + nz * o))) continue;
        spots.push({ x, z, nx, nz, y: 3.05, r: hash(x, z, nx) });
      }
    }
  }
  spots.sort((p, q) => p.r - q.r);
  const taken = lights.map((l) => l.position.clone());
  for (const s of spots) {
    if (taken.length >= 10) break;
    if (taken.some((t) => Math.hypot(t.x - s.x, t.z - s.z) < 10.5)) continue;
    const l = new THREE.PointLight();
    l.position.set(s.x + s.nx * 0.5, s.y, s.z + s.nz * 0.5);
    l.userData.wall = true;
    root.add(l);
    lights.push(l);
    taken.push(l.position);
    b.box("paint", s.x + s.nx * 0.03, s.y + 0.35, s.z + s.nz * 0.03, s.nx ? 0.06 : 0.2, 0.3, s.nx ? 0.2 : 0.06, STEEL);
    b.cyl("paint", [s.x, s.y + 0.38, s.z], [s.x + s.nx * 0.5, s.y + 0.24, s.z + s.nz * 0.5], 0.022, STEEL);
  }
  void mood;
}

function lamps(b: Build, lights: THREE.PointLight[], loose: THREE.Mesh[], mood: Mood, solid: (x: number, y: number, z: number) => boolean, roofed: (x: number, y: number, z: number) => boolean) {
  const out: { pos: THREE.Vector3; color: THREE.Vector3 }[] = [];
  const tint = new THREE.Color(...mood.lamp.color);
  const poles: THREE.Vector3[] = [];
  void loose;
  // The cord stops at the ceiling.
  const drop = (p: THREE.Vector3) => {
    let d = 0;
    while (d < 1 && !solid(p.x, p.y + 0.1 + d, p.z)) d += 0.05;
    return d;
  };
  for (const l of lights) {
    const p = l.position;
    const post = !l.userData.wall && p.y > 2.9 && p.y < 3.5 && !solid(p.x, p.y, p.z);
    l.color.copy(tint);
    l.intensity = mood.lamp.power * (roofed(p.x, p.y, p.z) ? 0.38 : 1);
    l.distance = 17;
    l.decay = 1.9;
    if (post) {
      const top = 4.15;
      b.cyl("paint", [p.x, 0, p.z], [p.x, 0.5, p.z], 0.095, STEEL, 0.075);
      b.cyl("paint", [p.x, 0.5, p.z], [p.x, top, p.z], 0.05, STEEL, 0.04);
      const a = hash(p.x, p.z) * Math.PI * 2;
      const dx = Math.cos(a) * 0.55;
      const dz = Math.sin(a) * 0.55;
      b.cyl("paint", [p.x, top - 0.02, p.z], [p.x + dx, top + 0.12, p.z + dz], 0.03, STEEL);
      b.cyl("paint", [p.x + dx, top - 0.02, p.z + dz], [p.x + dx, top + 0.16, p.z + dz], 0.24, 0x2a3135, 0.05, 18);
      b.ball("glow", p.x + dx, top - 0.05, p.z + dz, 0.085, 0.1, 0.085, mood.lamp.color.map((c) => c * 16));
      if (mood.snow > 0) b.ball("snow", p.x + dx, top + 0.12, p.z + dz, 0.17, 0.07, 0.17);
      p.set(p.x + dx, top - 0.22, p.z + dz);
      poles.push(new THREE.Vector3(p.x - dx, top, p.z - dz));
    } else {
      if (!l.userData.wall) b.cyl("paint", [p.x, p.y + 0.1, p.z], [p.x, p.y + 0.1 + drop(p), p.z], 0.012, DARK, 0.012, 5);
      b.cyl("paint", [p.x, p.y + 0.02, p.z], [p.x, p.y + 0.2, p.z], 0.26, 0x2f3a36, 0.05, 18);
      b.ball("glow", p.x, p.y, p.z, 0.08, 0.09, 0.08, mood.lamp.color.map((c) => c * 14));
      p.y -= 0.15;
    }
    const k = mood.lamp.halo * mood.lamp.power * 0.055;
    out.push({ pos: p.clone(), color: new THREE.Vector3(...mood.lamp.color).multiplyScalar(k) });
  }
  // Wires strung between neighbouring poles: overhead, so they never cross a sightline.
  poles.forEach((p, i) => {
    const q = poles
      .slice(i + 1)
      .filter((o) => o.distanceTo(p) < 20)
      .sort((a, c) => a.distanceTo(p) - c.distanceTo(p))[0];
    if (!q) return;
    for (let k = 0.1; k < 1; k += 0.1) {
      const m = p.clone().lerp(q, k);
      if (solid(m.x, m.y - 0.4, m.z)) return;
    }
    b.cable(p, q, 0.45);
  });
  return out;
}
