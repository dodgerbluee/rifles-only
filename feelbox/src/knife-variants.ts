import * as THREE from "three";
import { Forge, KIND, finish, forgeMaterial, rounded, type Finish } from "./forge";
import { MELEES, type MeleeId } from "./look";

export type KnifeKind = {
  id: MeleeId;
  name: string;
  blurb: string;
  build: () => THREE.Group;
};

const ground = finish(0xb0b3b7, 0.24, 1, KIND.steel, 1);
const honed = finish(0xb9bbbd, 0.22, 1, KIND.steel, 1);
const blued = finish(0x4b5057, 0.32, 1, KIND.steel, 0.15);
const park = finish(0x3c3f3d, 0.55, 1, KIND.parkerised, 0.5);
const brass = finish(0xcf9c4c, 0.3, 1, KIND.steel, 0.4);
const walnut = finish(0x6b4022, 0.36, 0, KIND.wood);
const ebony = finish(0x2c1a12, 0.34, 0, KIND.wood);
const ash = finish(0xa87a46, 0.4, 0, KIND.wood);
const hide = finish(0x3c2417, 0.52, 0, KIND.leather, 0.3);
const cord = finish(0x8b7a58, 0.9, 0, KIND.canvas, 0.2);
const black = finish(0x151516, 0.6, 0, KIND.leather);

/** One finish across every blade; created on first use so the server never needs it. */
let shared: THREE.Material | undefined;
function forged(build: (f: Forge) => void) {
  const f = new Forge(1);
  build(f);
  const root = new THREE.Group();
  root.add(f.mesh((shared ??= forgeMaterial())));
  return root;
}

/** Height, cutting edge x, spine x, thickness. */
type Station = [y: number, edge: number, spine: number, thick: number];

/**
 * A ground blade: honed bevel, flat and spine are separate facets, so each
 * catches the light on its own. `double` puts an edge on both sides.
 */
function blade(f: Forge, stations: Station[], flat: Finish = ground, bevel = 0.42, double = false) {
  const n = stations.length - 1,
    steps = n * 7;
  const at = (k: number, u: number) => {
    const i = Math.min(n - 1, Math.floor(u)),
      t = u - i;
    const v = (j: number) => stations[Math.max(0, Math.min(n, j))]![k]!;
    const a = v(i),
      b = v(i + 1);
    const lim = 2.5 * Math.abs(b - a);
    const c = (x: number) => THREE.MathUtils.clamp(x, -lim, lim);
    const m = c((b - v(i - 1)) / 2),
      o = c((v(i + 2) - a) / 2);
    const s = t * t,
      q = s * t;
    return (2 * q - 3 * s + 1) * a + (q - 2 * s + t) * m + (3 * s - 2 * q) * b + (q - s) * o;
  };
  const ring = (u: number) => {
    const y = at(0, u),
      a = at(1, u),
      b = at(2, u),
      t = at(3, u) / 2;
    const p = (x: number, z: number) => new THREE.Vector3(x, y, z);
    const g = a + (b - a) * bevel;
    const pts = double ? [p(a, 0), p((a + b) / 2, t), p(b, 0), p((a + b) / 2, -t)] : [p(a, 0), p(g, t), p(b, t * 0.82), p(b, -t * 0.82), p(g, -t)];
    return a > b ? pts.reverse() : pts;
  };
  const rings = Array.from({ length: steps + 1 }, (_, i) => ring((i / steps) * n));
  const sides = rings[0]!.length;
  const flip = stations[0]![1] > stations[0]![2];
  for (let s = 0; s < sides; s++) {
    const e = (s + 1) % sides;
    const edge = flip ? sides - 1 : 0;
    const cut = double || s === edge || e === edge;
    f.grid(cut ? honed : flat, rings.map((r) => [r[s]!.clone(), r[s]!.clone().lerp(r[e]!, 0.5), r[e]!.clone()]), { loop: false });
  }
}

/** Oval grip from the guard down. Rings are [y, half width, half depth]. */
const grip = (f: Forge, m: Finish, rings: [number, number, number][]) => f.tubeY(m, rings, 22, 24);

function wound(f: Forge, m: Finish, y0: number, y1: number, turns: number, rx: number, rz: number, r = 1.5) {
  const path: [number, number, number][] = [];
  const N = turns * 8;
  for (let i = 0; i <= N; i++) {
    const a = (i / 8) * Math.PI * 2;
    path.push([Math.cos(a) * rx, y0 + ((y1 - y0) * i) / N, Math.sin(a) * rz]);
  }
  f.sweep(m, path, r, 6, N * 2);
}

const pins = (f: Forge, ys: number[], x: number, half: number, m = brass, r = 2.8) => {
  for (const y of ys) f.rod(m, [x, y, -half], [x, y, half], r, 14, 0.5);
};

const clipUtility = () =>
  forged((f) => {
    blade(f, [[2, -11, 12, 5], [34, -12, 13, 5], [84, -14, 13, 4.8], [118, -13, 11, 4.4], [146, -6, 5, 3.4], [172, 0, 0.4, 0.8]]);
    f.box(blued, [6, 72, 0], [3.4, 70, 5.3], 0.5);
    f.box(brass, [0, -1, 0], [46, 8, 17], 2.6);
    grip(f, hide, [[-4, 11, 9], [-24, 13.4, 11], [-52, 12, 10.4], [-80, 13.6, 11], [-92, 12, 10]]);
    for (let i = 0; i < 12; i++) f.torus(black, [0, -12 - i * 6.4, 0], [0, 1, 0], 12.1, 0.8, 22, 6);
    f.turn(blued, [0, -92, 0], [0, -1, 0], [[0, 12], [3, 14], [12, 13], [16, 7], [17, 0]], 24, 1);
  });

const karBayonet = () =>
  forged((f) => {
    blade(f, [[4, -12, 12, 6], [60, -12, 12, 6], [170, -11.6, 11.6, 5.4], [220, -10, 10.4, 4.6], [252, 0, 0.8, 0.8]], ground, 0.36);
    // Fullers down both flats.
    f.both(() => f.at([0, 0, 0], [0, Math.PI / 2, 0], () => f.rod(blued, [-2.9, 18, 4], [-2.6, 176, 4], 2.1, 12, 1)));
    f.box(blued, [2, 1, 0], [46, 9, 15], 1.6);
    f.torus(blued, [26, 1, 0], [0, 1, 0], 11, 3, 30, 10);
    f.both(() => f.at([0, -58, 8], [Math.PI / 2, 0, 0], () => {
      f.box(walnut, [0, 0, 0], [23, 9, 100], 3.4);
    }));
    f.box(blued, [0, -58, 0], [22, 106, 8], 0.8);
    f.box(blued, [0, -118, 0], [27, 22, 21], 3.4);
    f.box(black, [0, -126, 0], [9, 12, 22], 0.6);
    f.rod(ground, [-16, -112, 0], [16, -112, 0], 4, 16, 1);
    pins(f, [-32, -86], 0, 13.4, blued, 4);
  });

const kukri = () =>
  forged((f) => {
    blade(f, [[2, -8, 9, 7], [26, -10, 11, 7], [62, -13, 17, 7], [98, -6, 34, 6.6], [134, 8, 54, 6], [168, 26, 64, 5], [194, 48, 65, 3.4], [212, 67, 67.6, 0.8]], ground, 0.46);
    f.turn(brass, [0, 0, 0], [0, -1, 0], [[-3, 12], [0, 15], [8, 15], [11, 12]], 28, 1);
    grip(f, ebony, [[-8, 12, 10], [-30, 14, 12], [-54, 12.4, 11], [-84, 15.6, 12.4], [-104, 20, 14]]);
    for (const y of [-44, -48, -52]) f.torus(brass, [0, y, 0], [0, 1, 0], 12.3, 0.9, 24, 6);
    f.turn(brass, [0, -103, 0], [0, -1, 0], [[0, 17], [2, 18.4], [6, 16], [8, 0]], 28, 1);
  });

const fairbairn = () =>
  forged((f) => {
    blade(f, [[4, -9, 9, 6.4], [40, -10, 10, 6.2], [110, -8.6, 8.6, 5.2], [152, -5, 5, 3.6], [184, -0.3, 0.3, 0.8]], ground, 0.5, true);
    f.sweep(blued, [[-34, 8, 0], [-20, 1, 0], [0, 0, 0], [20, 0, 0], [34, -6, 0]], () => [3.2, 7], 14, 28, { up: [0, 1, 0], square: 3 });
    f.turn(blued, [0, -4, 0], [0, -1, 0], [[0, 8], [4, 9.4], [24, 12.6], [44, 13.4], [70, 11], [92, 8], [94, 0]], 28, 0.6, {
      flute: (a: number, t: number) => (t > 4 && t < 90 ? 1 + 0.045 * Math.sign(Math.sin(a * 13)) : 1),
    });
    for (let i = 0; i < 9; i++) f.torus(blued, [0, -18 - i * 8, 0], [0, 1, 0], 11.4 - Math.abs(i - 3) * 0.34, 1.7, 26, 7);
    f.ball(blued, [0, -100, 0], [9, 9, 9], 20);
    f.turn(brass, [0, -106, 0], [0, -1, 0], [[0, 6], [4, 5], [5, 0]], 16, 0.6);
  });

const cleaver = () =>
  forged((f) => {
    blade(f, [[6, -20, 40, 5], [16, -21, 52, 5], [90, -22, 56, 4.8], [158, -21, 56, 4.4], [170, -18, 54, 4], [173, -14, 50, 3]].map(([y, a, b, t]) => [y!, b!, a!, t!] as Station), ground, 0.2);
    f.rod(black, [-4, 152, -2.8], [-4, 152, 2.8], 7, 24, 0.3);
    f.torus(honed, [-4, 152, 2.6], [0, 0, 1], 7.4, 0.8, 24, 6);
    f.torus(honed, [-4, 152, -2.6], [0, 0, 1], 7.4, 0.8, 24, 6);
    f.box(blued, [0, 2, 0], [24, 16, 15], 3);
    grip(f, walnut, [[-4, 11, 9], [-26, 14, 11.6], [-60, 13, 11], [-92, 16, 12.4], [-104, 13, 10]]);
    pins(f, [-24, -50, -78], 0, 12.8);
  });

const tanto = () =>
  forged((f) => {
    blade(f, [[4, -13, 13, 6.4], [70, -13, 13, 6.2], [134, -12.6, 13, 5.8], [142, -11, 13, 5.4], [178, 11, 12.6, 1.4]], ground, 0.44);
    f.turn(blued, [0, 4, 0], [0, -1, 0], [[0, 20], [1.4, 23], [4.4, 23], [6, 20]], 34, 0.8);
    f.turn(brass, [0, 8, 0], [0, -1, 0], [[0, 13], [3, 14], [4, 14]], 26, 0.4);
    grip(f, black, [[-2, 12, 9], [-50, 11, 8.4], [-104, 12.4, 9]]);
    wound(f, cord, -4, -100, 8, 12.4, 9.4, 2);
    f.at([0, 0, 0], [0, Math.PI, 0], () => wound(f, cord, -4, -100, 8, 12.4, 9.4, 2));
    f.turn(blued, [0, -102, 0], [0, -1, 0], [[0, 12.6], [2, 13.6], [9, 12.6], [12, 0]], 26, 1);
  });

const karambit = () =>
  forged((f) => {
    // The arc runs out past the knuckles and curls back to the point.
    blade(f, [[0, 12, -11, 5.4], [26, 14, -13, 5.4], [54, 24, -5, 5], [80, 40, 12, 4.6], [100, 60, 37, 3.6], [112, 82, 79, 0.8]].map(([y, e, s, t]) => [y!, e!, s!, t!] as Station), blued, 0.4);
    f.box(park, [0, -2, 0], [30, 8, 14], 2.4);
    f.sweep(black, [[0, -4, 0], [5, -30, 0], [4, -56, 0], [-4, -84, 0]], () => [9, 12.6], 20, 26, { up: [0, 0, 1], square: 2.6 });
    for (const y of [-20, -38, -56]) pins(f, [y], y > -50 ? 4 : 3, 10.6, ground, 2.6);
    f.torus(blued, [-8, -101, 0], [0, 0, 1], 15, 4, 34, 12);
  });

const machete = () =>
  forged((f) => {
    blade(f, [[2, -13, 13, 4], [60, -17, 14, 3.8], [160, -25, 14, 3.4], [240, -31, 12, 3], [276, -25, 4, 2.6], [298, -8, -7, 0.8]], blued, 0.2);
    f.box(blued, [0, -2, 0], [30, 9, 12], 1.4);
    f.both(() => f.at([0, -58, 7.4], [Math.PI / 2, 0, 0], () => f.box(ash, [0, 0, 0], [27, 9, 112], 3.8)));
    f.box(blued, [0, -58, 0], [26, 112, 4], 0.6);
    pins(f, [-20, -56, -96], 0, 12.8, brass, 3.6);
    f.torus(hide, [0, -120, 0], [1, 0, 0.2], 13, 1.8, 24, 7);
  });

const trenchSpike = () =>
  forged((f) => {
    // Three-sided spike on a knuckle-duster hilt.
    const rows = Array.from({ length: 12 }, (_, i) => {
      const t = i / 11,
        r = 10 * (1 - t) ** 0.8 + 0.4;
      return [0, 1, 2].map((k) => new THREE.Vector3(Math.sin((k * Math.PI * 2) / 3) * r, 6 + 204 * t, Math.cos((k * Math.PI * 2) / 3) * r));
    });
    for (let k = 0; k < 3; k++) f.grid(blued, rows.map((r) => [r[k]!.clone(), r[(k + 1) % 3]!.clone()]), { loop: false });
    f.turn(blued, [0, 10, 0], [0, -1, 0], [[0, 10], [4, 15], [9, 15], [12, 12]], 24, 1);
    grip(f, walnut, [[0, 11, 10], [-26, 13, 11.4], [-56, 12, 11], [-92, 13, 11]]);
    f.sweep(blued, [[8, 3, 0], [30, 0, 0], [37, -14, 0], [37, -48, 0], [37, -80, 0], [30, -94, 0], [6, -97, 0]], () => [4, 8], 12, 44, { up: [0, 0, 1], square: 3 });
    for (let i = 0; i < 4; i++) f.turn(blued, [40, -16 - i * 21, 0], [1, 0, 0], [[0, 7], [3, 6], [10, 0]], 8, 0.4);
    f.turn(blued, [0, -92, 0], [0, -1, 0], [[0, 13], [6, 13], [9, 8], [20, 3], [22, 0]], 22, 0.8);
  });

const pocketFolder = () =>
  forged((f) => {
    blade(f, [[4, -9, 8, 3.8], [40, -11, 9, 3.8], [84, -11, 7, 3.4], [112, -6, 3, 2.6], [130, 0, 0.6, 0.7]]);
    f.box(blued, [5, 44, 0], [6, 1.6, 4.2], 0.3);
    f.both(() => f.at([0, 0, 5.6], [0, 0, 0], () => f.prism(walnut, rounded([[-10, -92], [9, -92], [11, -50], [10, 8], [-10, 8], [-12.6, -40]], [8, 8, 20, 7, 7, 20], 6), 5, 1.6)));
    f.box(ground, [0, -42, 0], [19, 92, 5], 0.6);
    f.both(() => {
      f.box(brass, [0, 4, 6], [19, 14, 7], 2);
      f.box(brass, [0, -90, 6], [18, 12, 7], 2);
    });
    pins(f, [2], 0, 10.4, ground, 3.6);
    pins(f, [-34, -66], 0, 9, brass, 2);
    f.torus(brass, [0, -102, 0], [1, 0, 0], 7, 1.6, 22, 7);
  });

const baseballBat = () =>
  forged((f) => {
    f.turn(ash, [0, -84, 0], [0, 1, 0], [[0, 0], [0, 12], [3, 17], [8, 17], [13, 12], [26, 10], [110, 11], [190, 16], [270, 24], [340, 28.6], [384, 29], [397, 25], [403, 14], [404, 0]], 40, 2);
    wound(f, hide, -66, 28, 11, 10.8, 10.8, 2.6);
    f.torus(brass, [0, 32, 0], [0, 1, 0], 11.4, 1.6, 28, 8);
    // Trench work: steel bands and hobnails.
    for (const y of [214, 288]) f.turn(park, [0, y, 0], [0, 1, 0], [[0, 27], [0.6, 30.6], [11, 31], [11.6, 27]], 36, 0.4);
    for (let r = 0; r < 3; r++)
      for (let i = 0; i < 8; i++) {
        const a = ((i + r * 0.5) / 8) * Math.PI * 2;
        f.turn(ground, [Math.sin(a) * 27.4, 240 + r * 17, Math.cos(a) * 27.4], [Math.sin(a), 0, Math.cos(a)], [[0, 4.4], [2, 3.8], [4.4, 1.6], [5, 0]], 10, 0.3);
      }
  });

const BUILDS: Record<MeleeId, () => THREE.Group> = {
  clip: clipUtility,
  bayonet: karBayonet,
  kukri,
  fairbairn,
  cleaver,
  tanto,
  karambit,
  machete,
  spike: trenchSpike,
  folder: pocketFolder,
  bat: baseballBat,
};

const MELEE_NAMES: Record<MeleeId, string> = {
  clip: "Clip Utility",
  bayonet: "Kar Bayonet",
  kukri: "Kukri",
  fairbairn: "Fairbairn",
  cleaver: "Cleaver",
  tanto: "Tanto",
  karambit: "Karambit",
  machete: "Machete",
  spike: "Trench Spike",
  folder: "Pocket Folder",
  bat: "Baseball Bat",
};

export const KNIFE_KINDS: KnifeKind[] = MELEES.map((m) => ({
  id: m.id,
  name: MELEE_NAMES[m.id],
  blurb: m.blurb,
  build: BUILDS[m.id],
}));

export function makeMelee(id: MeleeId | number = "clip"): THREE.Group {
  const kind =
    typeof id === "number"
      ? MELEES[((id % MELEES.length) + MELEES.length) % MELEES.length]!.id
      : MELEES.some((o) => o.id === id)
        ? id
        : "clip";
  const root = BUILDS[kind]();
  root.name = kind;
  root.userData.melee = kind;
  return root;
}

export function makeKnifeVariant(index: number): THREE.Group {
  return makeMelee(index);
}
