import * as THREE from "three";
import { Forge, KIND, finish, forgeMaterial, type V3 } from "./forge";

export type BombMode = "carried" | "ground" | "planted";

export type BombView = {
  root: THREE.Group;
  pulse: (t: number, mode: BombMode) => void;
};

const canvas = finish(0x5b5236, 0.92, 0, KIND.canvas, 0.35);
const canvasDark = finish(0x39331f, 0.94, 0, KIND.canvas, 0.3);
const leather = finish(0x4a2c19, 0.5, 0, KIND.leather, 0.4);
const waxed = finish(0xb29a62, 0.7, 0, KIND.leather, 0.3);
const brass = finish(0xcf9c4c, 0.28, 1, KIND.steel, 0.5);
const copper = finish(0xc0683c, 0.3, 1, KIND.steel, 0.4);
const steel = finish(0x4b5057, 0.34, 1, KIND.steel, 0.5);
const park = finish(0x353937, 0.56, 1, KIND.parkerised, 0.5);
const bakelite = finish(0x1b100c, 0.22, 0, KIND.leather);
const redWire = finish(0x8c1a12, 0.42, 0, KIND.leather);
const ivory = finish(0xd8cfae, 0.5, 0, KIND.leather);

/**
 * The Wire: a demolition satchel with a field-built detonator. A caged valve
 * on top carries the filament you can see from across the map.
 */
export function makeBomb(): BombView {
  const root = new THREE.Group();
  root.name = "bomb";
  const shared = forgeMaterial();
  const part = (build: (f: Forge) => void, material: THREE.Material = shared) => {
    const f = new Forge(0.8);
    build(f);
    const m = f.mesh(material);
    m.castShadow = m.receiveShadow = true;
    root.add(m);
    return m;
  };
  const lamp = (color: number) => new THREE.MeshStandardMaterial({ color: 0x140402, emissive: color, emissiveIntensity: 0, roughness: 0.2 });

  // The pack itself warms with the lamp, so it owns its material.
  const cloth = forgeMaterial();
  cloth.emissive.set(0x3a0a03);
  cloth.emissiveIntensity = 0;
  part((f) => {
    f.box(canvas, [0, -4, 0], [252, 66, 184], 15);
    f.box(canvasDark, [0, 27, 0], [236, 12, 170], 5);
    f.box(canvas, [-131, -8, 0], [26, 48, 116], 9);
    f.box(canvas, [131, -8, -28], [26, 48, 80], 9);
  }, cloth);
  // Waxed charges, stacked and bound.
  part((f) => {
    for (let i = 0; i < 4; i++)
      for (let r = 0; r < 2; r++) f.rod(waxed, [-112 + r * 6, 30 + r * 23, -66 + i * 25 + r * 12], [6 - r * 6, 30 + r * 23, -66 + i * 25 + r * 12], 12.4, 22, 2);
  });
  part((f) => {
    for (const x of [-88, -20]) f.sweep(redWire, [[x, 30, -82], [x, 58, -74], [x, 69, -30], [x, 62, 24], [x, 32, 30]], 2.6, 8, 40);
  });
  // Straps with brass buckles.
  part((f) => {
    for (const x of [-72, 72]) {
      f.box(leather, [x, -4, 0], [22, 73, 191], 5);
      f.box(leather, [x, -4, 96], [18, 50, 6], 1.4);
    }
    f.sweep(leather, [[-140, 4, 40], [-168, 6, 76], [-120, -28, 128], [0, -34, 138], [120, -28, 126], [166, 2, 66], [140, 4, 8]], () => [3, 10], 8, 60, { up: [0, 1, 0], square: 3 });
  });
  part((f) => {
    for (const x of [-72, 72]) f.box(brass, [x, 4, 100], [30, 24, 5], 1.6);
    for (const x of [-140, 140]) f.torus(brass, [x, 6, x < 0 ? 34 : 10], [0, 0, 1], 11, 2.4, 22, 8);
  });
  // Clock timer on the front face.
  part((f) => {
    f.turn(brass, [0, 2, 84], [0, 0, 1], [[0, 40], [16, 40], [20, 37], [20, 32], [15, 31]], 44, 1.2);
    f.turn(ivory, [0, 2, 98], [0, 0, 1], [[0, 32], [1, 31], [1.2, 0]], 36, 0.2);
    for (let i = 0; i < 12; i++) {
      const a = (i / 12) * Math.PI * 2;
      f.box(bakelite, [Math.sin(a) * 26, 2 + Math.cos(a) * 26, 99.6], [i % 3 ? 1.6 : 3, i % 3 ? 5 : 8, 1], 0.2, [0, 0, -a]);
    }
    f.turn(brass, [0, 2, 99], [0, 0, 1], [[0, 3.6], [4, 3], [5, 0]], 14, 0.4);
    f.both(() => f.turn(brass, [27, 38, 90], [0.6, 0.8, 0], [[0, 3], [5, 3], [6, 12], [12, 10], [16, 0]], 20, 0.8));
  });
  const hand = part((f) => f.box(redWire, [0, 11, 0], [2.4, 28, 1.4], 0.3));
  hand.position.set(0, 0.002, 0.1018);
  // Detonator head: bakelite base, terminals, resistors, a drum of bare copper.
  part((f) => {
    f.box(bakelite, [62, 40, -6], [92, 20, 118], 4);
    f.box(park, [62, 51, -6], [80, 4, 106], 1);
    for (const [x, z] of [[30, 38], [48, 38], [94, 38], [94, -52]] as const) f.turn(brass, [x, 52, z], [0, 1, 0], [[0, 5.4], [5, 5.4], [6, 3], [12, 3], [13, 0]], 14, 0.5);
    f.box(steel, [98, 60, -10], [12, 16, 40], 2);
  });
  part((f) => {
    f.rod(steel, [34, 67, -54], [86, 67, -54], 5, 18, 0.6);
    for (const x of [36, 82]) f.turn(bakelite, [x, 67, -54], [1, 0, 0], [[-2, 0], [-2, 17], [2, 17], [2, 0]], 28, 0.8);
    for (let i = 0; i < 14; i++) f.torus(copper, [41 + i * 2.7, 67, -54], [1, 0, 0], 12, 1.4, 26, 6);
  });
  part((f) => {
    const run = (m: typeof redWire, ...p: V3[]) => f.sweep(m, p, 1.9, 7, 44);
    run(redWire, [30, 64, 38], [16, 82, 40], [-10, 76, 20], [-16, 44, 0]);
    run(copper, [48, 64, 38], [40, 86, 58], [10, 64, 86], [10, 40, 92]);
    run(redWire, [94, 64, 38], [112, 78, 60], [84, 50, 96], [36, 26, 94]);
    run(copper, [84, 78, -54], [108, 98, -30], [104, 80, 10], [94, 64, 36]);
  });
  // Valve cage.
  part((f) => {
    f.turn(brass, [62, 53, 0], [0, 1, 0], [[0, 25], [6, 25], [9, 21], [18, 20], [20, 17]], 34, 1);
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2,
        s = Math.sin(a),
        c = Math.cos(a);
      f.sweep(steel, [[62 + s * 23, 60, c * 23], [62 + s * 28, 96, c * 28], [62 + s * 24, 130, c * 24], [62 + s * 5, 148, c * 5]], 1.5, 7, 28);
    }
    f.torus(steel, [62, 100, 0], [0, 1, 0], 27.6, 1.5, 34, 7);
    f.turn(brass, [62, 145, 0], [0, 1, 0], [[0, 7], [5, 7], [8, 3], [12, 0]], 16, 0.6);
  });
  // Whip aerial with a lamp at the tip.
  part((f) => {
    f.turn(brass, [104, 50, -70], [0, 1, 0], [[0, 8], [8, 7], [14, 3.4], [16, 0]], 16, 0.6);
    f.sweep(steel, [[104, 60, -70], [106, 140, -72], [113, 220, -76]], (t) => 2.2 - t, 8, 24);
  });
  const filament = lamp(0xff5a14);
  part((f) => {
    const p: V3[] = [];
    for (let i = 0; i <= 60; i++) p.push([62 + Math.sin(i * 0.9) * 6.5, 74 + i * 0.82, Math.cos(i * 0.9) * 6.5]);
    f.sweep(brass, p, 1.7, 6, 130);
  }, filament).castShadow = false;
  const beacon = lamp(0xff2408);
  part((f) => {
    f.ball(brass, [113, 224, -76], 6.4, 16);
    f.box(brass, [98, 70, -10], [7, 6, 30], 1.6);
  }, beacon).castShadow = false;
  const glass = new THREE.MeshStandardMaterial({
    color: 0xffc9a0,
    emissive: 0xff4a10,
    emissiveIntensity: 0,
    roughness: 0.04,
    metalness: 0.1,
    transparent: true,
    opacity: 0.2,
    depthWrite: false,
  });
  part((f) => f.turn(ivory, [62, 70, 0], [0, 1, 0], [[0, 14], [10, 18], [26, 21], [42, 19], [56, 11], [62, 4], [64, 0]], 34, 0.4), glass).castShadow = false;

  function pulse(t: number, mode: BombMode) {
    const down = mode !== "carried",
      live = mode === "planted";
    // Live: a hard double beat over a steady filament. Dropped: slow breathing.
    const phase = (t * (live ? 1.4 : 0.7)) % 1;
    const beat = live ? Math.max(Math.exp(-phase * 9), Math.exp(-Math.max(0, phase - 0.2) * 9) * (phase > 0.2 ? 0.8 : 0)) : 0.5 + 0.5 * Math.sin(phase * Math.PI * 2);
    const hum = 0.94 + 0.06 * Math.sin(t * 71);
    cloth.emissiveIntensity = down ? 0.12 + beat * 0.5 : 0;
    filament.emissiveIntensity = (live ? 13 + beat * 12 : down ? 6 + beat * 5 : 0.9) * hum;
    glass.emissiveIntensity = live ? 0.7 + beat * 1.8 : down ? 0.35 + beat * 0.5 : 0.04;
    beacon.emissiveIntensity = live ? 0.5 + beat * 22 : down ? 0.8 + beat * 7 : 0.15;
    hand.rotation.z = live ? -t * Math.PI * 0.2 : 0;
  }

  return { root, pulse };
}
