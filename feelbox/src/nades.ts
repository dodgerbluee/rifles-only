/**
 * The four grenades: smoke can, segmented frag, vented stun and polished flash.
 * One set of models serves the hand, the air and the ground.
 */
import * as THREE from "three";
import { Forge, KIND, finish, forgeMaterial, type Finish, type V3 } from "./forge";
import type { NadeKind } from "./smoke";

const steel = finish(0x8d9094, 0.36, 1, KIND.steel, 0.6);
const dark = finish(0x24262a, 0.5, 0.8, KIND.parkerised, 0.5);
const olive = finish(0x3f4a2c, 0.6, 0.2, KIND.parkerised, 0.6);
const iron = finish(0x343a2a, 0.66, 0.4, KIND.parkerised, 0.75);
const grey = finish(0x5b6660, 0.56, 0.3, KIND.parkerised, 0.6);
const alloy = finish(0xb9bdc0, 0.3, 1, KIND.steel, 0.4);
const hole = finish(0x07080a, 0.95, 0, KIND.parkerised);
const paint = (c: number) => finish(c, 0.62, 0, KIND.canvas, 0.3);

/** Fuze, spring lever and pull ring, seated on a body whose top is at `y`. */
function fuze(f: Forge, y: number, r: number, foot: number) {
  f.turn(steel, [0, y, 0], [0, 1, 0], [[-2, 11], [3, 11], [4, 9], [13, 9], [14.5, 7.5], [19, 7.5], [20, 0]], 24, 0.4);
  // Lever hugs the body, bent over the fuze.
  const path: V3[] = [[2, y + 21, 0], [-9, y + 21, 0], [-r * 0.75, y + 12, 0], [-r - 2.6, y - 4, 0], [-r - 3, foot, 0]];
  for (let i = 1; i < path.length; i++) {
    const a = path[i - 1]!;
    const b = path[i]!;
    const L = Math.hypot(b[0] - a[0], b[1] - a[1]);
    f.box(steel, [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2, 0], [L + 1.4, 1.6, 10.5 - i * 0.7], 0.5, [0, 0, Math.atan2(b[1] - a[1], b[0] - a[0])]);
  }
  f.rod(dark, [0, y + 16, -11], [0, y + 16, 11], 1.3, 10, 0.2);
  f.torus(steel, [3, y + 7, 16], [0.25, 0.1, 1], 10, 1.1, 30, 8);
}

function can(f: Forge, body: Finish, r: number, h: number, bands: [number, number, number][]) {
  const y = -h / 2;
  f.turn(body, [0, y, 0], [0, 1, 0], [[0, 0], [0, r - 3], [1.5, r - 0.6], [4, r + 0.5], [6, r], [h - 6, r], [h - 4, r + 0.5], [h - 1.5, r - 0.6], [h, r - 4], [h + 1.5, 12], [h + 1.5, 0]], 44, 0.4);
  for (const [at, tall, c] of bands) f.turn(paint(c), [0, y + at, 0], [0, 1, 0], [[0, r], [0.2, r + 0.35], [tall - 0.2, r + 0.35], [tall, r]], 44, 0.1);
}

const build: Record<NadeKind, (f: Forge) => void> = {
  smoke(f) {
    can(f, grey, 28, 112, [[70, 9, 0xd8b23a], [84, 3, 0xe6e0cf]]);
    for (let i = 0; i < 4; i++) {
      const a = (i / 4) * Math.PI * 2 + 0.6;
      f.rod(hole, [Math.cos(a) * 18, 56, Math.sin(a) * 18], [Math.cos(a) * 18, 58, Math.sin(a) * 18], 3, 12, 0.2);
    }
    fuze(f, 57, 28, -22);
  },
  frag(f) {
    // Cast segments over a darker core.
    f.ball(dark, [0, -4, 0], [26, 40, 26], 36);
    for (let row = 0; row < 5; row++) {
      const t = (row - 2) / 2.6;
      const y = -4 + t * 36;
      const r = 27.5 * Math.sqrt(1 - t * t * 0.62);
      for (let i = 0; i < 8; i++) {
        const a = (i / 8) * Math.PI * 2;
        f.box(iron, [Math.cos(a) * (r - 2.5), y, Math.sin(a) * (r - 2.5)], [8, 11.6, r * 0.66], 2.4, [0, -a, -t * 0.55]);
      }
    }
    f.turn(iron, [0, 30, 0], [0, 1, 0], [[-4, 17], [2, 15], [5, 12], [6, 0]], 28, 0.5);
    fuze(f, 35, 24, -14);
  },
  stun(f) {
    can(f, dark, 25, 104, [[10, 5, 0x6f97c4]]);
    for (const y of [-14, 6, 26])
      for (let i = 0; i < 6; i++) {
        const a = (i / 6) * Math.PI * 2 + (y === 6 ? Math.PI / 6 : 0);
        const p = (r: number): V3 => [Math.cos(a) * r, y, Math.sin(a) * r];
        f.torus(steel, p(25), [Math.cos(a), 0, Math.sin(a)], 6.4, 0.9, 20, 6);
        f.rod(hole, p(22), p(25.4), 5.8, 18, 0.1);
      }
    for (const y of [-50, 50]) f.turn(olive, [0, y - 4, 0], [0, 1, 0], [[0, 25], [0, 28], [8, 28], [8, 25]], 6, 0.5);
    fuze(f, 53, 26, -20);
  },
  flash(f) {
    can(f, alloy, 24, 100, [[12, 14, 0xe9e6dc], [28, 3, 0x2f6fb4]]);
    for (const y of [4, 14, 24, 34]) f.torus(alloy, [0, y, 0], [0, 1, 0], 24, 1.5, 40, 8);
    fuze(f, 51, 24, -18);
  },
};

const shapes = new Map<NadeKind, THREE.BufferGeometry>();
let mat: THREE.MeshStandardMaterial | undefined;

export function nadeGeometry(kind: NadeKind) {
  let g = shapes.get(kind);
  if (!g) {
    const f = new Forge();
    build[kind](f);
    g = f.geometry();
    shapes.set(kind, g);
  }
  return g;
}

/** Shared geometry and material: take it off the scene, never dispose it. */
export function nadeMesh(kind: NadeKind) {
  const m = new THREE.Mesh(nadeGeometry(kind), (mat ??= forgeMaterial()));
  m.castShadow = true;
  return m;
}
