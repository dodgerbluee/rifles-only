import * as THREE from "three";
import { Forge, KIND, cone, finish, mix, smin, smoothstep, type Finish, type Steps, type V3 } from "../../forge";
import { SKINTONES, EYES, TINTS, type Appearance, type FaceId } from "../../look";
import { PALETTES, black, brass, fleece, iron, leather, leatherDark, type Palette } from "./palette";

/**
 * A head is one sculpted volume: skull, brow, sockets, nose, lips, jaw and ears blended
 * together, with hair and beard grown out of the same surface. Millimetres, eyes at
 * y = 0, face toward -Z.
 */

const chip = (list: { id: string; chip?: number }[], id: string) => list.find((o) => o.id === id)!.chip!;

/** What makes one face unlike another. All in mm off the even face, except where said. */
type Shape = {
  /** Jaw corner out, chin width, chin down, chin forward. */
  jaw: number; chinW: number; chinY: number; chinZ: number;
  cheek: number; cheekY: number;
  /** Hollow under the cheekbone; negative is full. */
  hollow: number;
  brow: number;
  noseL: number; noseW: number; noseZ: number; hump: number; bend: number;
  lips: number; mouthW: number;
  /** Eye opening, 1 is even. */
  eye: number; tilt: number; browY: number;
  /** Lines: 0 none, 1 deep. */
  age: number;
};
const EVEN: Shape = { jaw: 0, chinW: 0, chinY: 0, chinZ: 0, cheek: 0, cheekY: 0, hollow: 0, brow: 0, noseL: 0, noseW: 0, noseZ: 0, hump: 0, bend: 0, lips: 0, mouthW: 0, eye: 1, tilt: 0, browY: 0, age: 0.15 };
const SHAPES: Record<FaceId, Shape> = {
  even: EVEN,
  lean: { ...EVEN, jaw: -5, chinW: -1, chinY: -6, cheek: 1, hollow: 6, brow: 1, noseL: 4, noseW: -1, noseZ: 3, hump: 2.5, lips: -0.6, eye: 0.94, age: 0.45 },
  broad: { ...EVEN, jaw: 4, chinW: 3, cheek: 3, hollow: -1, noseL: -1, noseW: 5, noseZ: -2, lips: 2.4, mouthW: 3, brow: 1, age: 0.1 },
  soft: { ...EVEN, jaw: -8, chinW: -5, chinY: 5, chinZ: 2, cheek: 1, cheekY: 2, hollow: -1.5, brow: -4.5, noseL: -3, noseW: -2, noseZ: -2.5, lips: 1.8, mouthW: -1, eye: 1.17, tilt: 1, browY: 2.5, age: 0 },
  square: { ...EVEN, jaw: 8, chinW: 8, chinY: -3, chinZ: -3, cheek: 1, hollow: 1.5, brow: 3, noseW: 1.5, noseZ: 1, lips: -0.8, mouthW: 2, eye: 0.9, browY: -1.5, age: 0.3 },
  sharp: { ...EVEN, jaw: -5, chinW: -6, chinY: -1, chinZ: -2, cheek: 5, cheekY: 3, hollow: 4.5, brow: -1, noseL: 1, noseW: -2, noseZ: 1, lips: 0.8, eye: 1.02, tilt: 2, browY: 1, age: 0.05 },
  weathered: { ...EVEN, jaw: 1, chinW: 2, chinY: -2, cheek: 2, hollow: 4, brow: 4, noseL: 3, noseW: 2.5, noseZ: 2, hump: 3.5, bend: 3.4, lips: -1.6, eye: 0.82, tilt: -1.6, browY: -2, age: 1 },
  round: { ...EVEN, jaw: 5, chinW: 1, chinY: 4, cheek: 3, cheekY: -3, hollow: -5, brow: -2, noseL: -4, noseW: 2, noseZ: -2, lips: 1, eye: 1.05, age: 0 },
};

const ell = (x: number, y: number, z: number, cx: number, cy: number, cz: number, rx: number, ry: number, rz: number) => {
  const a = (x - cx) / rx, b = (y - cy) / ry, c = (z - cz) / rz;
  const k0 = Math.sqrt(a * a + b * b + c * c);
  const k1 = Math.sqrt((a / rx) ** 2 + (b / ry) ** 2 + (c / rz) ** 2);
  return k1 < 1e-9 ? -Math.min(rx, ry, rz) : (k0 * (k0 - 1)) / k1;
};
const carve = (a: number, b: number, k: number) => -smin(-a, b, k);
const bell = (x: number, y: number, cx: number, cy: number, w: number, h: number) => Math.exp(-(((x - cx) / w) ** 2 + ((y - cy) / h) ** 2));
const curve = (pts: readonly (readonly [number, number])[], x: number) => {
  for (let i = 1; i < pts.length; i++) if (x <= pts[i]![0]) return mix(pts[i - 1]![1], pts[i]![1], smoothstep(x, pts[i - 1]![0], pts[i]![0]));
  return pts[pts.length - 1]![1];
};

const EYE: V3 = [31.5, 0, -76];
const BALL = 12.4;

/** Upper and lower lid at `u`, -1 at the nose to 1 at the temple. */
const lids = (s: Shape, u: number) => {
  const open = Math.max(0, 1 - u * u);
  return [(4.5 * open ** 0.62) * s.eye + s.tilt * u, -4.3 * open ** 0.8 * s.eye + s.tilt * u] as const;
};

/** Bare skin, ears and neck. */
function bare(s: Shape, cell: number, ears = true) {
  const chin = -103 + s.chinY;
  const tip = -33 - s.noseL;
  return (x0: number, y: number, z: number) => {
    const x = Math.abs(x0);
    let d = ell(x, y, z, 0, 38, 12, 76, 82, 97);
    d = smin(d, ell(x, y, z, 0, 40, -36, 61, 46, 52), 26);
    d = smin(d, ell(x, y, z, 0, -32, -28, 60 + s.jaw * 0.3, 68, 58), 24);
    // Jaw: down from the ear, forward to the chin.
    d = smin(d, cone(x, y, z, [49 + s.jaw * 0.6, -34, 0], [41 + s.jaw, -72, -20], 14, 13), 24);
    d = smin(d, cone(x, y, z, [41 + s.jaw, -72, -20], [14 + s.chinW * 0.6, chin + 1, -66 + s.chinZ], 14, 14), 22);
    d = smin(d, ell(x, y, z, 0, chin + 5, -74 + s.chinZ, 19 + s.chinW, 15, 15), 20);
    // Cheekbones and what hangs under them.
    d = smin(d, ell(x, y, z, 37 + s.cheek * 0.7, -22 + s.cheekY, -55 - s.cheek * 0.5, 24, 17, 20), 24);
    if (s.hollow) d += s.hollow * bell(x, y, 45, -54, 17, 18) * (z < -10 ? 1 : 0.3);
    if (z < -36) {
    // Brow over sunken sockets.
    d = smin(d, cone(x, y, z, [9, 15, -87 - s.brow * 0.6], [45, 17 + s.browY * 0.5, -69 - s.brow * 0.4], 8.5, 8), 12);
    d = carve(d, ell(x, y, z, 30, -2, -103, 20, 13, 21), 9);
    // Lids close round the eyeball.
    const ball = Math.hypot(x - EYE[0], y - EYE[1], z - EYE[2]);
    d = smin(d, ball - BALL - 2.3, 5);
    // Nose.
    const nx = x0 - s.bend * smoothstep(-y, 4, 22) * (1 - 0.5 * smoothstep(-y, 22, 40));
    const X = Math.abs(nx);
    d = smin(d, cone(nx, y, z, [0, 12, -86], [0, -10, -98 - s.noseZ * 0.5 - s.hump], 6.5, 6.4), 9);
    d = smin(d, cone(nx, y, z, [0, -10, -98 - s.noseZ * 0.5 - s.hump], [0, tip + 3, -110 - s.noseZ], 6.4, 8.4 + s.noseW * 0.3), 7);
    d = smin(d, ell(nx, y, z, 0, tip, -109 - s.noseZ, 9.4 + s.noseW * 0.6, 8.2, 9.5), 5);
    d = smin(d, ell(X, y, z, 12 + s.noseW, tip - 3, -98 - s.noseZ * 0.6, 7.4, 6.8, 10), 5);
    d = carve(d, ell(X, y, z, 6.2 + s.noseW * 0.6, tip - 9.5, -104 - s.noseZ * 0.7, 3.6, 4.2, 5), 2);
    // Mouth: the mound of the teeth, two lips and the line between.
    const w = 24 + s.mouthW;
    d = smin(d, ell(x, y, z, 0, -64, -72, 31, 24, 27), 14);
    const seam = -62.5 + 0.9 * Math.cos((x / w) * 5.4) + 0.5 * (x / w) ** 2;
    const back = 9.5 * Math.min(1.2, x / w) ** 2;
    const full = Math.max(1.8, 4.2 + s.lips);
    const end = 2.4 * Math.max(0, x - w + 3);
    d = smin(d, end + ell(x, y, z, x * 0.999, seam + full * 0.62, -97.6 + back, 99, full * (1 - 0.72 * Math.min(1, x / w) ** 2) + 0.4, 5.6), 3.4);
    d = smin(d, end + ell(x, y, z, x * 0.999, seam - full * 0.9, -96.8 + back, 99, full * 1.22 * (1 - 0.8 * Math.min(1, x / (w - 2)) ** 2) + 0.4, 6.2), 3.4);
    const side = 1 - smoothstep(x, w - 4, w + 3);
    d += 2.2 * Math.exp(-(((y - seam) / 1.5) ** 2)) * side * (z < -70 ? 1 : 0);
    d += 1.3 * bell(x, y, 0, -50, 3.4, 6) + 2 * bell(x, y, 0, -79, 17, 5) + 1.4 * bell(x, y, w + 3, -63, 4, 6);
    // Folds from nose to mouth, under the eyes, across the brow.
    const nl = 18 + (-y - 38) * 0.42;
    d += (0.7 + 2.2 * s.age) * Math.exp(-(((x - nl) / 3.2) ** 2)) * smoothstep(-y, 36, 46) * (1 - smoothstep(-y, 64, 76));
    d += s.age * 1.6 * bell(x, y + (x - 31) * 0.12, 31, -14, 17, 2.4);
    if (s.age > 0.3) d += s.age * 0.9 * (1 - smoothstep(x, 30, 52)) * smoothstep(y, 30, 38) * (1 - smoothstep(y, 62, 74)) * (0.5 - 0.5 * Math.cos(y * 0.55 + Math.sin(x * 0.05)));
    }
    // Temples fall in.
    d += 2.2 * bell(y, z, 24, -40, 22, 20) * smoothstep(x, 50, 66);
    // The opening, and the crease the lid folds into.
    if (z < -60 && x < 60) {
      const u = (x - EYE[0]) / 15;
      const [hi, lo] = lids(s, Math.max(-1, Math.min(1, u)));
      const gap = Math.max(y - hi, lo - y, (Math.abs(u) - 1) * 15);
      d = carve(d, Math.max(gap, z + 72), 0.8);
      d += 1.5 * Math.exp(-(((y - hi - 4.6) / 1.5) ** 2)) * (1 - smoothstep(Math.abs(u), 0.8, 1.15));
    }
    // Ear: a shell stood off the skull with a bowl in it.
    if (ears && x > 58 && y < 40 && y > -52) {
      const ez = z - 12, ey = y + 7;
      const lean = ez + ey * 0.2;
      const out = x - 79 - lean * 0.42;
      let e = ell(out, ey, lean, 0, 0, 0, Math.max(5, cell * 1.7), 30 - Math.max(0, -ey) * 0.1, 17);
      e = carve(e, ell(out, ey, lean, 5, -1, -2, 5.4, 19, 9.5), 2);
      e = smin(e, ell(out, ey, lean, 0.5, 2, -3, 3, 11, 3), 2);
      d = smin(d, e, 4);
    }
    // Neck, with the cords that run down from behind the ears.
    d = smin(d, cone(x, y, z, [0, -50, 22], [0, -200, 22], 50, 56), 18);
    d = smin(d, cone(x, y, z, [50, -44, 24], [14, -190, -32], 9, 11), 14);
    return smin(d, ell(x, y, z, 0, -128, -32, 9, 13, 12), 12);
  };
}

/** Where the hair starts, by angle round the head: 0 is the forehead, pi the nape. */
const HAIRLINE = [[0, 72], [0.4, 77], [0.68, 70], [0.92, 40], [1.06, 8], [1.2, -16], [1.3, -12], [1.4, 12], [1.52, 28], [1.84, 26], [2.02, 2], [2.24, -40], [2.7, -56], [3.15, -60]] as const;

type Growth = { thick: (x: number, y: number, z: number, a: number) => number; drop?: number; extra?: (x: number, y: number, z: number, d: number) => number };
const crown = (y: number) => smoothstep(y, 46, 92);
const rough = (x: number, y: number, z: number, f: number) => Math.sin(x * f + 1.7 * Math.sin(y * f * 0.7)) * Math.sin(y * f * 1.1 + 2) * Math.sin(z * f * 0.9 + 1.3 * Math.sin(x * f * 0.6));

function growth(look: Appearance): Growth {
  switch (look.hair) {
    case "buzz":
      return { thick: () => 2.2 };
    case "crew":
      return { thick: (x, y, z) => mix(4, 13, crown(y)) + (z < -30 ? 4 * crown(y) : 0) + 1.1 * crown(y) * Math.sin(x * 0.42 + 1.9 * Math.sin(z * 0.045 + 1) + 1.3 * Math.sin(x * 0.11)) + 1.2 * rough(x, y, z, 0.16) };
    case "fade":
      return { thick: (x, y, z) => mix(1, 17, smoothstep(y, 50, 90)) * (y > 96 ? 1 - 0.3 * smoothstep(y, 104, 126) : 1) + 0.8 * crown(y) * rough(x, y, z, 0.35) };
    case "mop":
      return { drop: 20, thick: (x, y, z, a) => mix(13, 23, crown(y)) + 4 * Math.sin(a * 9 + y * 0.03) + 2.4 * Math.sin(a * 17 - y * 0.05) };
    case "part": {
      const at = 27;
      return { thick: (x, y, z) => {
        const over = smoothstep(at - x, 0, 30);
        const line = Math.exp(-(((x - at) / 3.4) ** 2)) * (z < 50 ? 1 : 0.3);
        return mix(5.5, 10 + 10 * over * (z < -10 ? 1.15 : 0.85), crown(y)) * (1 - 0.75 * line * crown(y)) + 1.3 * crown(y) * Math.sin(z * 0.34 + x * 0.16);
      } };
    }
    case "slick":
      return { thick: (x, y) => mix(6.5, 11, crown(y)) + 1.6 * Math.sin(x * 0.44) * crown(y) + 1.2 * Math.sin(y * 0.4) * (1 - crown(y)) };
    case "curls":
      return { drop: 4, thick: (x, y, z) => mix(15, 30, smoothstep(y, -10, 92)) + 5.5 * rough(x, y, z, 0.15) + 1.6 * rough(x + 9, y, z, 0.29) };
    case "bun":
      return { thick: (x, y) => 5.5 + 1.1 * Math.sin(x * 0.45) * crown(y) + 1.1 * Math.sin(y * 0.42) * (1 - crown(y)), extra: (x, y, z, d) => smin(d, ell(x, y, z, 0, 66, 124, 29, 27, 24) + 1.4 * Math.sin(Math.atan2(x, y - 66) * 7 + z * 0.16), 6) };
    case "braids":
      // Rows from brow to nape, then tails on the neck.
      return { thick: (x, _y, z) => 3 + 7 * Math.abs(Math.cos(x * 0.19)) ** 0.7 * (0.8 + 0.2 * Math.abs(Math.sin(z * 0.28 + Math.floor(x / 16.5) * 1.3))), extra: (x, y, z, d) => {
        for (const c of [10, 29, 47]) d = smin(d, cone(Math.abs(x), y, z, [c, -38, 88 - c * 0.6], [c * 1.1, -128, 74 - c * 0.5], 8.5, 6) - 1.6 * Math.sin(y * 0.36 + c), 3);
        return d;
      } };
    case "long":
      return { drop: 6, thick: (x, y, z, a) => mix(13, 15, crown(y)) + 2 * Math.sin(a * 15) * (1 - crown(y)) + 1.5 * Math.sin(x * 0.36) * crown(y), extra: (x, y, z, d) => {
        // A curtain from the crown to the collar, open at the face.
        const a = Math.atan2(Math.abs(x), -(z - 10));
        const r = Math.hypot(x / 0.9, z - 14);
        const wall = Math.abs(r - 90 + 9 * smoothstep(-y, 60, 140)) - 9 - 2.2 * Math.sin(a * 15 + y * 0.02);
        return smin(d, Math.max(wall, y - 62, -132 + 7 * Math.sin(a * 6) - y, (1.28 + 0.12 * smoothstep(-y, 20, 90) - a) * 80), 8);
      } };
  }
}

/** How thick the beard stands at a point on the face, mm. Under 0.5 is only a shadow. */
function whiskers(look: Appearance, s: Shape) {
  const b = look.beard;
  const w = 24 + s.mouthW;
  const lash = (y: number, x: number) => 0.8 * Math.sin(x * 0.7 + 0.4 * Math.sin(y * 0.3));
  return (x0: number, y: number, z: number) => {
    if (b === "none" || look.accessory === "mask" || z > 26 || y > 4) return 0;
    const x = Math.abs(x0);
    const mouth = (x / (w + 1)) ** 2 + ((y + 63) / 9.5) ** 2;
    const lips = smoothstep(mouth, 0.8, 1.5);
    const arch = -49 - 9 * (x / w) ** 2;
    const tache = Math.exp(-(((y - arch) / 7) ** 2)) * (1 - smoothstep(x, w, w + 7)) * (z < -62 ? 1 : 0);
    // Cheek line: from the sideburn to the corner of the mouth.
    const line = Math.max(curve([[0, -72], [20, -66], [34, -53], [60, -46]], x), curve([[-70, -72], [-46, -52], [-22, -26], [-8, 2], [30, 4]], z));
    const cheek = smoothstep(line - y, -2, 12) * mix(0.3, 1, smoothstep(-y, 8, 62)) * (1 - smoothstep(-y, 104, 130)) * (1 - smoothstep(z, -14, 14));
    const chin = (1 - smoothstep(x, 15, 25)) * smoothstep(-y, 72, 80) * (1 - smoothstep(-y, 116, 128)) * (z < -40 ? 1 : 0);
    const patch = (1 - smoothstep(x, 5, 9)) * smoothstep(-y, 71, 75) * (1 - smoothstep(-y, 84, 90)) * (z < -60 ? 1 : 0);
    const sides = cheek * smoothstep(x, 22, 34);
    switch (b) {
      case "stubble": return 0.45 * Math.max(tache, cheek) * lips;
      case "soul": return 4.5 * patch;
      case "goatee": return (5 * Math.max(tache * lips, chin) + lash(y, x0) * chin) * lips;
      case "stache": return 7 * tache * smoothstep(mouth, 0.55, 1.1);
      case "walrus": return (13 * Math.exp(-(((y - arch + 5) / 11) ** 2)) * (1 - smoothstep(x, w + 3, w + 12)) + lash(y, x0) * tache) * (z < -58 ? 1 : 0);
      case "mutton": return 10 * sides + 6 * tache * lips + lash(y, x0) * sides;
      case "full": return (mix(7, 15, smoothstep(-y, 60, 104)) * cheek + 7.5 * tache + lash(y, x0) * 1.5 * cheek) * lips;
      default: return (mix(6, 12, smoothstep(-y, 60, 104)) * cheek + 7.5 * tache + lash(y, x0) * cheek) * lips;
    }
  };
}

/** Fine over the face, and much coarser round the back. */
const steps = (cell: number): Steps => {
  const wide = cell * (cell < 2.6 ? 1.9 : 1.6);
  const grade = (out: number) => mix(cell, wide, smoothstep(out, 0, 26));
  return [(x) => grade(Math.abs(x) - 48), (y) => grade(Math.max(y - 22, -84 - y)), (z) => grade(z + 74)];
};

/** Everything above the collar. `cell` is the sculpting grid in mm: 4 across a street, 2 in a portrait. */
export function sculptHead(look: Appearance, c: Palette = PALETTES.ember, cell = 4) {
  const f = new Forge(cell < 2.6 ? 1 : 0.6);
  const s = SHAPES[look.face];
  const tone = new THREE.Color(chip(SKINTONES, look.skin));
  const dark = tone.r + tone.g + tone.b < 0.45;
  const of = (k: THREE.Color, rough = 0.52) => finish(k.getHex(), rough, 0, KIND.skin);
  const blood = (k: number) => tone.clone().lerp(new THREE.Color(dark ? 0x4a1712 : 0xa83c30), k);
  const skin = of(tone), flush = of(blood(dark ? 0.12 : 0.17)), lip = of(blood(dark ? 0.3 : 0.38), 0.4), deep = of(tone.clone().multiplyScalar(0.62));
  const tint = new THREE.Color(chip(TINTS, look.tint));
  const hair = finish(tint.getHex(), 0.66, 0, KIND.fur);
  const root = of(tone.clone().lerp(tint, 0.72), 0.7), shadow = of(tone.clone().lerp(tint, 0.42), 0.62);
  const knit: Finish = { ...c.knit, color: 0x2c2d30 };
  const masked = look.accessory === "mask";
  const hatted = look.hat !== "none";

  const face = bare(s, cell, hatted || look.hair !== "long");
  const g = growth(look);
  const beard = whiskers(look, s);
  const lift = g.drop ?? 0;
  const scalp = (x: number, y: number, a: number) => smoothstep(y - (look.hair === "long" && a > 1.28 ? -60 : curve(HAIRLINE, a)) + lift * (1 - smoothstep(a, 0.7, 1.2)) + 1.1 * Math.sin(x * 0.37 + 2 * Math.sin(x * 0.13)), -1, look.hair === "fade" || look.hair === "buzz" ? 10 : 20);
  const turn = (x: number, z: number) => Math.atan2(Math.abs(x), -(z - 10));
  const ear = (x: number, y: number, z: number) => Math.abs(x) > 72 && y < 27 && y > -42 && z > -8 && z < 36;
  const browAt = (x: number, y: number) => {
    const u = (x - 11) / 40;
    if (u < -0.06 || u > 1.05) return 0;
    const at = 15.5 + s.browY + 5.5 * Math.sin(Math.min(1, Math.max(0, u)) * 2.3) - 3 * u * u;
    return Math.exp(-(((y - at) / mix(3.6, 1.9, Math.max(0, u))) ** 2)) * smoothstep(u, -0.06, 0.08) * (1 - smoothstep(u, 0.85, 1.05));
  };
  const cloth = (y: number, a: number) => (!masked ? 0 : y < -17 || y > 24 || a > 0.86 ? 1 : 0);

  const grown = (x: number, y: number, z: number) => {
    const a = turn(x, z);
    if (masked) {
      const slot = Math.max(smoothstep(-y, 15, 19), smoothstep(y, 22, 26), smoothstep(a, 0.8, 0.9));
      return [4 * slot, 0] as const;
    }
    let t = 0;
    if (y > -66 && (look.hair === "long" || !ear(x, y, z))) {
      t = g.thick(x, y, z, a) * scalp(x, y, a);
      // Nothing stands up inside a hat.
      if (hatted) t = Math.min(t, mix(5, 0.5, smoothstep(y, 6, 34)));
    }
    return [t, beard(x, y, z)] as const;
  };
  const dist = (x: number, y: number, z: number) => {
    const [h, b] = grown(x, y, z);
    const X = Math.abs(x);
    let d = face(x, y, z) - Math.max(h, b) - (z < -60 && !masked ? 1.3 * browAt(X, y) : 0);
    if (masked) d = Math.min(d, Math.hypot(x / 1.02, z - 18) - 61 + (y < -190 || y > -90 ? 99 : 0));
    if (g.extra && !hatted && !masked) d = g.extra(x, y, z, d);
    else if (hatted && !masked && (look.hair === "long" || look.hair === "braids")) d = g.extra!(x, y, z, d);
    if (!masked && look.beard !== "none") d = hang(look, x, y, z, d, s);
    return Math.max(d, -196 - y);
  };
  const big = look.hair === "curls" || look.hair === "mop" ? 24 : 6;
  f.field(dist, [-96 - big, -202, -134], [96 + big, 128 + big + 12, 124 + (look.hair === "bun" ? 30 : big)], steps(cell), (x, y, z) => {
    const a = turn(x, z), X = Math.abs(x);
    if (masked) return cloth(y, a) ? [knit, 0.86 + 0.14 * Math.sin(y * 0.5)] : paintSkin(x, y, z);
    const [h, b] = grown(x, y, z);
    const skinD = face(x, y, z);
    if (skinD > 3.2 && h < 1 && b < 1) return [hair, 0.9];
    if (h > 3 || b > 2.6) {
      // Darker at the roots and between locks.
      const edge = Math.max(h, b);
      return [hair, 0.84 + 0.2 * smoothstep(edge, 3, 12) + 0.12 * Math.sin(x * 0.6 + y * 0.13)];
    }
    if (h > 1.1) return [root, 1];
    if (h > 0.45) return [shadow, 1];
    if (b > 1) return [root, 1];
    if (b > 0.14) return [shadow, 1.02];
    if (z < -55 && browAt(X, y) > 0.34) return [finish(tint.clone().multiplyScalar(look.tint === "blond" || look.tint === "white" ? 0.7 : 0.85).getHex(), 0.8, 0, KIND.fur), 1.05];
    return paintSkin(x, y, z);
  });

  function paintSkin(x: number, y: number, z: number): [Finish, number] {
    const X = Math.abs(x);
    if (z > -40) return [X > 70 && y < 24 && y > -40 ? flush : skin, 1 - 0.24 * smoothstep(-y, 96, 124)];
    let k = 1;
    // Sockets, under the nose and lip, and under the jaw sit in their own shade.
    k *= 1 - 0.2 * bell(X, y, 27, 5, 20, 9) - 0.2 * bell(X, y, 0, -45, 12, 4) - 0.2 * bell(X, y, 0, -78, 17, 4) - 0.3 * smoothstep(-y, 106, 124);
    k *= 1 - (0.1 + 0.16 * s.age) * bell(X, y, 28, -13, 15, 4);
    const u = (X - EYE[0]) / 15;
    if (Math.abs(u) < 1.12 && Math.abs(y) < 12) {
      const [hi, lo] = lids(s, Math.max(-1, Math.min(1, u)));
      if (y > hi - 1 && y < hi + 2.3) return [deep, 0.34];
      if (y < lo + 0.6 && y > lo - 1.8) return [flush, 0.72];
    }
    const w = 24 + s.mouthW;
    if (X < w && y < -50 && y > -78) {
      const seam = -62.5 + 0.9 * Math.cos((X / w) * 5.4) + 0.5 * (X / w) ** 2;
      const full = Math.max(1.8, 4.2 + s.lips), side = 1 - (X / w) ** 2;
      if (Math.abs(y - seam) < 1) return [lip, 0.42];
      if (y > seam && y < seam + full * 1.5 * side) return [lip, 0.86];
      if (y < seam && y > seam - full * 2.1 * side) return [lip, 1.04];
    }
    if (look.mark === "soot" && bell(X, y, 36, -17, 19, 6.5) > 0.42) return [finish(0x1a1715, 0.9, 0, KIND.leather), 1];
    if (look.mark === "stripes" && X > 30 && X < 62 && (Math.abs(y + 18 + (X - 46) * 0.16) < 3.4 || Math.abs(y + 29 + (X - 46) * 0.16) < 3.4)) return [{ ...c.dye, kind: KIND.skin }, 1];
    if (look.mark === "scar" && x > 20 && x < 60) {
      const line = 33 + 0.16 * (20 - y) + 1.4 * Math.sin(y * 0.3);
      if (Math.abs(x - line) < 2 && y < 30 && y > -46 && Math.abs(y) > 8) return [flush, dark ? 1.55 : 1.24];
    }
    const warm = Math.max(bell(X, y, 0, -33 - s.noseL, 13, 11), 0.9 * bell(X, y, 45, -30, 17, 13));
    if (look.mark === "freckles") {
      const n = Math.sin(x * 1.9 + 2 * Math.sin(y * 0.9)) * Math.sin(y * 2.1 + 1.6 * Math.sin(x * 0.8));
      if (n > 0.5 && bell(X, y, 26, -24, 32, 15) > 0.3) return [deep, dark ? 0.95 : 1.12];
    }
    return [warm > 0.5 ? flush : skin, k];
  }

  eyes(f, look, s);
  if (!hatted && look.hair === "bun") f.torus(leatherDark, [0, 62, 103], [0, 0.1, 1], 21, 4, 22, 8);
  tails(f, look, hair);
  if (look.mark === "plaster" && !masked) {
    const cloth = finish(0xcdb79a, 0.9, 0, KIND.canvas);
    f.box(cloth, [s.bend * 0.6, -12, -106 - s.noseZ * 0.5 - s.hump], [12, 12, 2.2], 0.8, [0.42, 0, 0]);
    f.both(() => f.sweep(cloth, [[4, -12, -106.5 - s.noseZ * 0.5 - s.hump], [11, -13, -101], [21, -15, -92]], () => [1.3, 6], 8, 12, { up: [0.3, 0, -1], square: 4 }));
  }
  hat(f, look, c);
  accessory(f, look, c, s);
  return f;
}

/** Beard that leaves the face: length under the chin, forks and braids. */
function hang(look: Appearance, x: number, y: number, z: number, d: number, s: Shape) {
  const X = Math.abs(x), top = -100 + s.chinY;
  const comb = 1.3 * Math.sin(x * 0.55 + 0.5 * Math.sin(y * 0.15));
  if (y > -70) return d;
  switch (look.beard) {
    case "full": return smin(d, ell(x, y, z, 0, top - 14, -72, 36, 26, 21) - comb, 12);
    case "goatee": return smin(d, ell(x, y, z, 0, top - 8, -84, 15, 15, 11) - comb * 0.6, 6);
    case "forked": return smin(d, cone(X, y, z, [12, top, -76], [17, top - 54, -80], 17, 4) - comb, 10);
    case "braid": return smin(d, ell(x, y, z, 0, top - 8, -76, 27, 18, 17) - comb, 10);
    default: return d;
  }
}

/** Plaited ends and their ties. */
function tails(f: Forge, look: Appearance, m: Finish) {
  if (look.accessory === "mask") return;
  if (look.beard === "braid") {
    for (let i = 0; i < 5; i++) f.ball(m, [i % 2 ? 3.6 : -3.6, -130 - i * 11, -84], [11 - i, 9, 10 - i * 0.6], 12, [0, 0, i % 2 ? 0.6 : -0.6]);
    f.turn(brass, [0, -186, -84], [0, 1, 0], [[0, 6], [8, 6]], 14, 1);
  }
  if (look.beard === "stache") f.both(() => f.sweep(m, [[20, -57, -92], [30, -62, -84], [39, -58, -77], [43, -50, -75]], (t) => mix(4.2, 1, t), 8, 14));
}

/** Wet, rounded eyes: white, a dark ring, the iris and its pupil, looking straight ahead. */
function eyes(f: Forge, look: Appearance, s: Shape) {
  const white = finish(0xcfc6bc, 0.16, 0, KIND.skin);
  const iris = new THREE.Color(chip(EYES, look.eyes));
  const ring = finish(iris.clone().multiplyScalar(0.3).getHex(), 0.12, 0, KIND.skin);
  const wet = (c: number, rough = 0.07) => finish(c, rough, 0, KIND.skin);
  // Discs of a slightly larger sphere, so they lie in the eye and do not stick out of it.
  const disc = (m: Finish, r: number, up: number) => {
    const R = BALL + up;
    const n = 5;
    f.turn(m, [EYE[0] - 0.6, EYE[1] + 0.3, EYE[2]], [0, 0, -1], Array.from({ length: n + 1 }, (_, i) => {
      const q = r * (1 - i / n);
      return [Math.sqrt(R * R - q * q), q] as [number, number];
    }), 24, 0);
  };
  void s;
  f.both(() => {
    f.ball(white, EYE, BALL, 24);
    disc(ring, 6.3, 0.12);
    disc(wet(iris.clone().multiplyScalar(1.25).getHex()), 5.2, 0.24);
    disc(wet(0x040404, 0.05), 2.5, 0.36);
  });
  // The window in each eye, on the same side in both.
  for (const d of [-1, 1]) f.ball(finish(0xffffff, 0.3, 0, KIND.glow, 0.05), [d * EYE[0] - 2, 2.6, EYE[2] - BALL - 0.1], [1, 1, 0.5], 8);
}

function hat(f: Forge, look: Appearance, c: Palette) {
  // The sides fit close over the ears; only a knit cap follows the skull.
  const band = (y: number, h: number, w: number, d: number, z: number, m: Finish, tilt = 0) =>
    f.tubeY(m, [[y, w - 4, d - 4, z], [y + 1, w, d, z], [y + h - 1, w - h * 0.06, d - h * 0.06, z], [y + h, w - 5, d - 5, z]], 44, 4, (p) => void (p.y += p.z * tilt), [false, false]);
  switch (look.hat) {
    case "helmet": {
      // A deep round pot: short peak in front, a low rim swept down over the nape.
      const rim = (a: number) => {
        const k = Math.cos(a);
        return 8 * smoothstep(k, 0.3, 1) - 15 * smoothstep(-k, -0.3, 0.9);
      };
      f.tubeY(
        c.helmet,
        [[28, 97, 116, 10], [24, 105, 127, 10], [27, 107, 129, 10], [34, 103, 124, 10], [52, 101, 121, 10], [84, 97, 116, 10], [112, 84, 101, 10], [133, 61, 75, 10], [145, 32, 40, 10], [149, 2, 3, 10]],
        64,
        40,
        (p, a) => {
          const low = 1 - smoothstep(p.y, 30, 74);
          p.y += rim(a) * low;
          p.z -= Math.max(0, Math.cos(a)) ** 3 * 11 * (1 - smoothstep(p.y, 34, 62));
          return p.y < 27 ? 0.55 : 1;
        },
        [false, true],
      );
      // Cloth band in the side's colour, with a bright tab front and back.
      band(64, 20, 103.5, 124, 10, c.dye, 0.03);
      for (const z of [-115.5, 135.5]) f.box(c.glow, [0, 75 + z * 0.03, z], [26, 9, 2], 0.6);
      f.both(() => {
        f.turn(iron, [99, 46, 24], [1, 0, 0], [[0, 5], [2.6, 4.4], [4, 0]], 14, 0.6);
        f.sweep(leather, [[92, 26, 2], [84, -20, -8], [70, -74, -24], [34, -116, -56], [0, -122, -66]], () => [1.8, 6], 8, 26, { up: [0.3, 0, 1], square: 4 });
      });
      f.box(brass, [66, -82, -29], [5, 12, 11], 1.2, [0, 0, -0.5]);
      break;
    }
    case "watch": {
      f.tubeY(c.knit, [[22, 85, 105, 10], [40, 90, 111, 10], [84, 86, 105, 11], [116, 64, 81, 13], [138, 30, 40, 15], [143, 2, 3, 15]], 56, 24, (p, a) => {
        const v = Math.sin(a * 20);
        p.x *= 1 + v * 0.01;
        p.z += Math.cos(a) * v * -1;
        return 0.84 + 0.16 * v;
      });
      f.tubeY({ ...c.dye, kind: KIND.knit }, [[14, 87, 106, 10], [18, 94, 115, 10], [46, 95, 115, 10], [52, 89, 109, 10]], 56, 10, (p, a) => {
        const v = Math.sin(a * 26);
        p.x *= 1 + v * 0.01;
        p.z *= 1 + v * 0.01;
        return 0.8 + 0.2 * v;
      });
      f.box(c.glow, [0, 32, -107], [24, 11, 2.4], 0.8);
      break;
    }
    case "ushanka": {
      const pile = { ...fleece, color: c === PALETTES.stone ? 0x8b8d90 : 0x5b4836 };
      f.tubeY(c.coat, [[40, 92, 110, 11], [92, 91, 109, 12], [126, 76, 93, 13], [140, 44, 58, 13], [144, 2, 3, 13]], 40, 18, (_p, a) => 0.9 + 0.1 * Math.cos(a * 4));
      const shag = (p: THREE.Vector3, a: number) => {
        const v = Math.sin(a * 19 + p.y * 0.22) + Math.sin(a * 11 - p.y * 0.33) + 0.6 * Math.sin(a * 31 + p.y * 0.5);
        p.x *= 1 + v * 0.011;
        p.z *= 1 + v * 0.011;
        return 0.9 + v * 0.06;
      };
      f.tubeY(pile, [[22, 88, 106, 9], [28, 104, 124, 9], [60, 108, 128, 10], [84, 102, 121, 11], [89, 90, 109, 11]], 54, 16, shag);
      f.both(() => f.sweep(pile, [[93, 56, 20], [97, 12, 17], [92, -40, 8], [78, -80, -6]], (t) => [mix(15, 11, t) + Math.sin(t * 40), mix(44, 30, t)], 16, 26, { up: [1, 0, 0] }));
      f.box(c.dye, [0, 58, -119], [34, 30, 7], 3, [0.1, 0, 0]);
      f.box(c.glow, [0, 58, -123.5], [22, 8, 2.4], 0.8, [0.1, 0, 0]);
      break;
    }
    case "boonie": {
      const felt = { ...c.coat, wear: 0.3 };
      f.tubeY(felt, [[26, 90, 109, 10], [70, 89, 108, 10], [106, 84, 101, 11], [126, 66, 82, 11], [118, 34, 48, 11], [115, 2, 3, 11]], 44, 26, (p, a) => {
        p.y -= 8 * Math.exp(-((Math.sin(a) / 0.3) ** 2)) * smoothstep(p.y, 90, 120);
        return 0.94 + 0.06 * Math.cos(a * 5);
      });
      f.tubeY(felt, [[32, 88, 107, 10], [38, 116, 135, 10], [33, 138, 156, 10], [29.5, 139, 157, 10], [32, 114, 133, 10], [26, 88, 107, 10]], 56, 20, (p, a) => {
        const r = Math.hypot(p.x, p.z);
        p.y -= smoothstep(r, 100, 160) * (11 + 8 * Math.cos(a * 2 + 0.5) + 4 * Math.sin(a * 3));
        return p.y < 28 ? 0.62 : 1;
      }, [false, false]);
      band(36, 18, 93, 112.5, 10, c.dye);
      f.box(c.glow, [0, 45, 124], [26, 8, 2.4], 0.8);
      break;
    }
  }
}

function accessory(f: Forge, look: Appearance, c: Palette, s: Shape) {
  const item = look.accessory;
  if (item === "glasses") {
    const wire = { ...brass, color: 0x8d7646 };
    f.both(() => {
      f.torus(wire, [32, -2, -104], [0.16, 0.06, -1], 18, 1.3, 32, 8);
      f.turn(finish(0x93a4ab, 0.04, 0, KIND.glow, 0.01), [32, -2, -104], [0.16, 0.06, -1], [[0, 17.4], [0.4, 17.4]], 28, 0);
      f.sweep(wire, [[50, 0, -101], [70, 3, -74], [82, 4, -20], [85, 2, 10], [82, -14, 24]], 1.3, 6, 20);
    });
    f.sweep(wire, [[-14, 1, -106], [0, 6, -109 - s.noseZ * 0.3], [14, 1, -106]], 1.4, 6, 12);
  }
  if (item === "mask") {
    f.box(c.dye, [0, -66, -106.5], [46, 26, 4], 2, [-0.06, 0, 0]);
    f.box(c.glow, [0, -66, -109.4], [30, 6, 2], 0.6, [-0.06, 0, 0]);
  }
  if (item === "earpro" || item === "comms") {
    const over = look.hat === "none" ? (look.hair === "curls" || look.hair === "mop" ? 150 : 140) : 158;
    const wide = look.hat === "none" ? 96 : 108;
    f.both(() => {
      if (item === "earpro") f.ball(fleece, [90, -8, 12], [20, 34, 32], 20);
      else {
        f.turn(black, [84, -8, 12], [1, 0, 0], [[0, 28], [12, 30], [19, 23], [21, 0]], 26, 3);
        f.torus(leather, [85, -8, 12], [1, 0, 0], 25, 6, 24, 9);
      }
      f.box(c.dye, [item === "earpro" ? 109 : 105, -8, 12], [3.4, 20, 20], 1.4);
      f.sweep(iron, [[wide, 12, 12], [wide + 3, 62, 12], [76, over - 26, 12], [0, over, 12]], () => [1.6, 6], 8, 28, { up: [0, 0, 1], square: 4 });
    });
    if (item === "comms") {
      f.sweep(iron, [[95, -26, 0], [88, -60, -52], [58, -72, -100], [30, -70, -116]], 2, 8, 24);
      f.turn(black, [34, -70, -115], [-1, 0.05, -0.1], [[0, 5], [4, 8.5], [14, 8.5], [16, 0]], 16, 1.4);
    }
  }
}
