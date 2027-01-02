import * as THREE from "three";
import { Forge, KIND, cone, finish, mix, rounded, smin, smoothstep, type Finish, type V3 } from "../../forge";
import { soldierHand } from "../../hands";
import { ARM, BUTT, HIP_X, RIFLE_SCALE, shoulderAt } from "./bones";
import type { Appearance } from "../../look";
import { PALETTES, black, brass, felt, fleece, iron, leather, leatherDark, rubber, type Palette } from "./palette";

/**
 * A soldier's clothes. Each garment is one sculpted surface: the coat runs unbroken from
 * shoulder to cuff, the trousers from waist to boot, and the creases are part of the shape.
 * Straps, belts and pockets are then laid onto that surface, so they always fit it.
 * Millimetres. The coat's origin is the chest joint, the trousers' is the hips.
 */

type Dist = (x: number, y: number, z: number) => number;

const ell = (x: number, y: number, z: number, cx: number, cy: number, cz: number, rx: number, ry: number, rz: number) => {
  const a = (x - cx) / rx, b = (y - cy) / ry, c = (z - cz) / rz;
  const k0 = Math.sqrt(a * a + b * b + c * c);
  const a1 = a / rx, b1 = b / ry, c1 = c / rz;
  const k1 = Math.sqrt(a1 * a1 + b1 * b1 + c1 * c1);
  return k1 < 1e-9 ? -Math.min(rx, ry, rz) : (k0 * (k0 - 1)) / k1;
};

/** A smooth curve through rows of [y, ...values], sampled once every 4 mm. */
function profile(rows: readonly (readonly number[])[]) {
  const lo = rows[0]![0]!, hi = rows[rows.length - 1]![0]!;
  const n = Math.ceil((hi - lo) / 4) + 1;
  const wide = rows[0]!.length - 1;
  const out = new Float32Array(n * wide);
  for (let i = 0; i < n; i++) {
    const y = Math.min(hi, lo + i * 4);
    let k = 0;
    while (k < rows.length - 2 && rows[k + 1]![0]! < y) k++;
    const at = (j: number) => rows[Math.max(0, Math.min(rows.length - 1, j))]!;
    const [p, a, b, q] = [at(k - 1), at(k), at(k + 1), at(k + 2)];
    const h = b[0]! - a[0]!, t = (y - a[0]!) / h;
    for (let c = 1; c <= wide; c++) {
      const ma = ((b[c]! - p[c]!) / (b[0]! - p[0]! || 1)) * h, mb = ((q[c]! - a[c]!) / (q[0]! - a[0]! || 1)) * h;
      const t2 = t * t, t3 = t2 * t;
      out[i * wide + c - 1] = (2 * t3 - 3 * t2 + 1) * a[c]! + (t3 - 2 * t2 + t) * ma + (3 * t2 - 2 * t3) * b[c]! + (t3 - t2) * mb;
    }
  }
  return (y: number, c: number) => {
    const u = Math.max(0, Math.min(n - 1.001, (y - lo) / 4)), i = Math.floor(u), f = u - i;
    return out[i * wide + c]! * (1 - f) + out[(i + 1) * wide + c]! * f;
  };
}

/** Where a line from `from` along `dir` meets the surface, then `lift` back out. */
function hug(d: Dist, from: V3, dir: V3, lift: number): V3 {
  let t = 0;
  for (let i = 0; i < 40; i++) {
    const s = d(from[0] + dir[0] * t, from[1] + dir[1] * t, from[2] + dir[2] * t);
    if (s < 0.4) break;
    t += s * 0.8;
    if (t > 400) break;
  }
  t -= lift;
  return [from[0] + dir[0] * t, from[1] + dir[1] * t, from[2] + dir[2] * t];
}

/** A flat piece of cloth or leather pressed onto the surface. `at` is out in front of it. */
function patch(f: Forge, m: Finish, d: Dist, at: V3, out: V3, [w, h]: [number, number], thick: number, o: { point?: number; taper?: number } = {}) {
  const n = new THREE.Vector3(...out).normalize();
  const down = new THREE.Vector3(0, -1, 0).addScaledVector(n, n.y).normalize();
  const right = new THREE.Vector3().crossVectors(down, n);
  const into: V3 = [-n.x, -n.y, -n.z];
  const steps = (size: number, soft: number) => {
    const inner = Math.max(2, Math.round(size / 16));
    const mid = Array.from({ length: inner + 1 }, (_, i) => [(-0.5 + i / inner) * (size - 2 * soft), 1] as const);
    return [[-size / 2 - 0.6, -0.5], [-size / 2, 0.6], ...mid, [size / 2, 0.6], [size / 2 + 0.6, -0.5]] as const;
  };
  const rows = steps(h, 2.5).map(([v, lv]) =>
    steps(w, 2.5).map(([u, lu]) => {
      const t = v / h + 0.5;
      const x = u * (1 - (o.taper ?? 0) * t);
      const y = v + (o.point ?? 0) * t * (1 - Math.abs(u / w) * 2);
      const p = new THREE.Vector3(...at).addScaledVector(right, x).addScaledVector(down, y);
      return new THREE.Vector3(...hug(d, [p.x, p.y, p.z], into, thick * Math.min(lv, lu)));
    }),
  );
  f.grid(m, rows, { loop: false });
}

/** A band round the body: rows of [height, lift]. */
function band(f: Forge, m: Finish, d: Dist, rows: [number, number][], shade?: (a: number, y: number) => number) {
  f.tubeY(m, rows.map(([y, l]) => [y, 100 + l, 100 + l]), 48, rows.length - 1, (p, a) => {
    const r = Math.hypot(p.x, p.z), ux = p.x / r, uz = p.z / r;
    const q = hug(d, [ux * 330, p.y, uz * 330], [-ux, 0, -uz], r - 100);
    p.set(q[0], q[1], q[2]);
    return shade ? shade(a, p.y) : 1;
  }, [false, false]);
}

// ---- Coat ------------------------------------------------------------------

type Cut = { kind: Appearance["shirt"]; cloth: Finish; sleeve: Finish; trim: Finish; hem: number; loose: number; fold: number };

function cut(look: Appearance, c: Palette): Cut {
  switch (look.shirt) {
    case "henley": return { kind: "henley", cloth: c.knit, sleeve: c.knit, trim: c.knit, hem: -286, loose: 3, fold: 0.8 };
    case "vest": return { kind: "vest", cloth: finish(0x5c4128, 0.62, 0, KIND.leather, 0.35), sleeve: c.knit, trim: fleece, hem: -322, loose: 9, fold: 0.55 };
    case "parka": return { kind: "parka", cloth: c.coat, sleeve: c.coat, trim: fleece, hem: -622, loose: 9, fold: 1 };
    default: return { kind: look.shirt, cloth: c.coat, sleeve: c.coat, trim: c.coatDark, hem: -366, loose: 4, fold: 1 };
  }
}

const mm = (v: THREE.Vector3): V3 => [v.x * 1000, v.y * 1000, v.z * 1000];
const SHOULDER = mm(shoulderAt(1)), ELBOW = mm(ARM.elbow(1)), WRIST = mm(ARM.wrist(1));

/** Half width, half depth and centre of the trunk, clothed. */
const TRUNK = profile([
  [-430, 212, 172, 4],
  [-370, 208, 166, 4],
  [-300, 198, 152, 5],
  [-240, 176, 130, 4],
  [-196, 160, 117, 2],
  [-150, 160, 118, 0],
  [-70, 166, 124, -2],
  [20, 175, 130, -4],
  [100, 180, 130, -3],
  [160, 172, 120, 2],
  [205, 140, 100, 6],
  [240, 92, 82, 4],
  [270, 72, 72, 0],
  [290, 66, 68, -4],
]);

const crease = (w: number) => 1 - Math.abs(Math.sin(w)) ** 0.7;

/** How deep a crease runs over the trunk, mm, at angle `a` from the front. */
function drape(a: number, x: number, y: number, k: Cut) {
  let v = 0;
  const waist = Math.exp(-(((y + 190) / 62) ** 2));
  v += 7 * waist * crease(a * 8.5 + 0.8 * Math.sin(y * 0.02 + a * 2));
  // Pulls from under the arm toward the buttons, and across the back.
  const side = smoothstep(Math.abs(x), 30, 120) * smoothstep(y, -110, -10) * (1 - smoothstep(y, 110, 170));
  v += 5.5 * side * crease(y * 0.036 - Math.abs(x) * 0.022 + 1.2 * Math.sin(a * 1.5 + (x > 0 ? 0.7 : 2.1)));
  if (y < -205) v += 13 * smoothstep(-y, 205, 360) * crease(a * 4.5 + 0.55 + 0.25 * Math.sin(y * 0.012 + a));
  return v * k.fold;
}

function trunk(k: Cut, folds = true): Dist {
  return (x, y, z) => {
    const W = TRUNK(y, 0) + k.loose, D = TRUNK(y, 1) + k.loose, cz = z - TRUNK(y, 2);
    const r = Math.sqrt(x * x + cz * cz);
    const q = (Math.abs(x / W) ** 2.25 + Math.abs(cz / D) ** 2.25) ** (1 / 2.25);
    let d = q < 0.05 ? -60 : r * (1 - 1 / q);
    d *= 0.94;
    const X = Math.abs(x);
    d = smin(d, cone(X, y, z, [46, 236, 12], [160, 184, 8], 40, 58 + k.loose), 30);
    // Shoulder blades and chest under the cloth.
    d = smin(d, ell(X, y, z, 74, 92, 74, 70, 84, 58), 30);
    if (k.hem < -500 && y < -240) {
      // Greatcoat: below the seat the skirt falls round each leg and meets between.
      const t = smoothstep(-y, 240, 620);
      const leg = Math.hypot((X - 84) / 1.02, z - 4) - mix(112, 152, t);
      d = mix(d, smin(leg, d + 46 * t, 60), smoothstep(-y, 250, 330));
    }
    if (folds && d < 30 && d > -40) d += drape(Math.atan2(x, -cz), x, y, k);
    if (k.kind === "henley" && folds) d += 1.5 * crease(Math.atan2(x, -cz) * 24) * (1 - smoothstep(y, -232, -222));
    return Math.max(d, k.hem - y, y - 284);
  };
}

/** One sleeve, for the +X side; mirror x for the other. */
function sleeve(k: Cut, seed: number, folds = true): Dist {
  const loose = k.kind === "vest" ? 2 : k.loose;
  const U: V3 = [ELBOW[0] - SHOULDER[0], ELBOW[1] - SHOULDER[1], ELBOW[2] - SHOULDER[2]];
  const F: V3 = [WRIST[0] - ELBOW[0], WRIST[1] - ELBOW[1], WRIST[2] - ELBOW[2]];
  const LU = Math.hypot(...U), LF = Math.hypot(...F);
  return (x, y, z) => {
    let d = smin(
      cone(x, y, z, SHOULDER, ELBOW, 62 + loose, 52 + loose),
      cone(x, y, z, ELBOW, WRIST, 52 + loose, 41 + loose * 0.7),
      12,
    );
    if (!folds || d > 24 || d < -30) return d;
    const tu = ((x - SHOULDER[0]) * U[0] + (y - SHOULDER[1]) * U[1] + (z - SHOULDER[2]) * U[2]) / LU;
    const tf = ((x - ELBOW[0]) * F[0] + (y - ELBOW[1]) * F[1] + (z - ELBOW[2]) * F[2]) / LF;
    const low = tf > 0;
    const s = low ? LU + tf : tu;
    const t = low ? Math.min(1, tf / LF) : Math.max(0, tu / LU);
    const ax = low ? mix(ELBOW[0], WRIST[0], t) : mix(SHOULDER[0], ELBOW[0], t);
    const az = low ? mix(ELBOW[2], WRIST[2], t) : mix(SHOULDER[2], ELBOW[2], t);
    const phi = Math.atan2(x - ax, -(z - az));
    const elbow = Math.exp(-(((s - LU) / 78) ** 2)), wrist = Math.exp(-(((s - LU - LF + 62) / 44) ** 2));
    const amp = 1.6 + 6 * elbow * (0.45 + 0.55 * Math.cos(phi)) + 4 * wrist;
    d += amp * k.fold * crease(s * 0.056 + 1.25 * Math.sin(phi + seed) + 0.5 * Math.sin(phi * 2 + seed * 3)) * smoothstep(s, 10, 90);
    // Turned cuff.
    if (k.kind !== "henley" && k.kind !== "vest") d -= 4.5 * smoothstep(tf, LF - 50, LF - 46);
    else d += 1.4 * crease(phi * 11) * smoothstep(tf, LF - 60, LF - 54);
    return d;
  };
}

/** How much a point (mm, chest frame) belongs to the arm on its side, 0..1. */
export function onArm(x: number, y: number, z: number) {
  const X = Math.abs(x);
  const arm = Math.min(cone(X, y, z, SHOULDER, ELBOW, 62, 52), cone(X, y, z, ELBOW, WRIST, 52, 41));
  const W = TRUNK(y, 0), D = TRUNK(y, 1), cz = z - TRUNK(y, 2);
  const q = Math.sqrt((X / W) ** 2 + (cz / D) ** 2);
  const body = q < 0.05 ? -60 : Math.hypot(X, cz) * (1 - 1 / q);
  return smoothstep(body - arm, -14, 14);
}

/** The coat, without what is worn over it. */
export function coat(look: Appearance, c: Palette = PALETTES.ember, cell = 10) {
  const f = new Forge(1);
  const k = cut(look, c);
  const body = trunk(k), right = sleeve(k, 1.3), left = sleeve(k, 4.1);
  const d: Dist = (x, y, z) => {
    const b = body(x, y, z);
    if (Math.abs(x) < 90 || y < -330) return b;
    const a = x > 0 ? right(x, y, z) : left(-x, y, z);
    return smin(b, a, mix(5, 34, smoothstep(y, 40, 170)));
  };
  const WF = (x: number, y: number, z: number) => {
    const X = Math.abs(x);
    return ((X - ELBOW[0]) * (WRIST[0] - ELBOW[0]) + (y - ELBOW[1]) * (WRIST[1] - ELBOW[1]) + (z - ELBOW[2]) * (WRIST[2] - ELBOW[2])) / (ARM.fore * 1000);
  };
  f.field(d, [-345, k.hem - cell * 1.5, -270], [345, 296, 200], cell, (x, y, z) => {
    const arm = onArm(x, y, z);
    const a = Math.atan2(x, -z);
    if (arm > 0.5) {
      if (k.kind === "vest") return y > 132 && Math.abs(x) < 196 ? [k.cloth, 0.9] : [k.sleeve, 1];
      const cuff = WF(x, y, z) > ARM.fore * 1000 - 50;
      const deep = smoothstep(body(x, y, z), 0, 26);
      return [cuff && k.kind !== "henley" ? c.coatDark : k.sleeve, mix(0.72, 1, deep)];
    }
    let shade = 1 - 0.045 * drape(a, x, y, k);
    // Under the belt's edge and inside the front vent it is dark.
    shade *= 1 - 0.25 * Math.exp(-(((y + 194) / 30) ** 2));
    if (k.kind === "parka" && y < -300 && Math.abs(x) < 7 && z < 0) shade *= 0.4;
    if (y < k.hem + 12) return [k.kind === "vest" ? fleece : c.coatDark, 0.9];
    return [k.cloth, Math.max(0.5, shade)];
  });
  return f;
}

/** Everything worn over the trunk: closures, collar, straps, belt and pack. */
export function gear(look: Appearance, c: Palette = PALETTES.ember) {
  const f = new Forge(0.5);
  const k = cut(look, c);
  const on = trunk(k, false);
  const front = (x: number, y: number, lift: number) => hug(on, [x, y, -330], [0, 0, 1], lift);
  const back = (x: number, y: number, lift: number) => hug(on, [x, y, 330], [0, 0, -1], lift);
  const over = (x: number, z: number, lift: number) => hug(on, [x, 420, z], [0, -1, 0], lift);
  const button = (x: number, y: number, m = brass, r = 8) => {
    const p = front(x, y, 3);
    f.turn(m, p, [0, 0.05, -1], [[0, r], [2.4, r], [4, r * 0.7], [4.4, 0]], 12, 0.6);
  };
  const flap: Finish = { ...k.cloth, wear: 0.3 };

  if (k.kind === "tee" || k.kind === "plate") {
    f.sweep(flap, [226, 180, 110, 40, -40, -120, -190, -250, -310, -358].map((y) => front(9, y, 1)), () => [4, 21], 6, 30, { up: [0, 0, 1], square: 3.4 });
    if (k.kind === "tee") for (const y of [196, 128, 60, -8, -76, -144]) button(9, y);
    for (const d of [-1, 1]) {
      if (k.kind === "tee") {
        patch(f, k.cloth, on, [d * 88, 66, -330], [0, 0, -1], [94, 104], 6);
        patch(f, flap, on, [d * 88, 114, -330], [0, 0, -1], [100, 34], 10, { point: 16 });
        button(d * 88, 98, brass, 6.5);
      }
      patch(f, k.cloth, on, [d * 110, -296, -330], [0, 0, -1], [112, 96], 7);
      patch(f, flap, on, [d * 110, -258, -330], [0, 0, -1], [118, 36], 11, { point: 10 });
      button(d * 110, -268, brass, 6.5);
    }
  }
  if (k.kind === "parka") {
    f.sweep(flap, [214, 170, 100, 20, -60, -130, -190, -260, -340, -430, -520, -606].map((y) => front(-52 + 20 * smoothstep(-y, 200, 560), y, 1)), () => [5, 9], 6, 34, { up: [0, 0, 1], square: 3 });
    for (const y of [150, 74, -2, -78, -150, -250, -326]) for (const x of [-34, 58]) button(x, y, brass, 9.5);
    for (const d of [-1, 1]) patch(f, flap, on, [d * 128, -290, -330], [0, 0, -1], [96, 44], 9, { point: 6 });
  }
  if (k.kind === "vest") {
    f.sweep(fleece, [222, 170, 90, 0, -90, -186, -250, -312].map((y) => front(0, y, 1)), (t) => 9 + 2 * Math.sin(t * 70), 8, 34);
    for (const y of [150, 70, -10, -90]) {
      const p = front(0, y, 8);
      f.rod({ ...leatherDark }, [-34, y, p[2] + 1], [34, y, p[2] + 1], 3, 6);
      f.ball(finish(0xa08a62, 0.6, 0, KIND.wood), [24, y, p[2] - 3], [7, 14, 7], 10);
    }
  }
  if (k.kind === "plate") plate(f, c, on);

  collar(f, k, c, on);
  // Shirt at the throat, so the neck goes into cloth.
  if (k.kind !== "henley") f.ball({ ...c.knit }, [0, 226, -8], [84, 44, 84], 24);
  scarf(f, c, look.accessory === "scarf");

  // Braces from the belt, over the shoulder, crossed at the back.
  const out = k.kind === "plate" ? 24 : 2.5;
  for (const d of [-1, 1]) {
    const x = (t: number) => d * mix(92, 104, t);
    f.sweep(leather, [
      front(x(0), -186, 4), front(x(0.2), -110, out), front(x(0.4), -20, out), front(x(0.7), 80, out), front(x(1), 160, out * 0.8 + 1),
      over(d * 104, -50, 4), over(d * 102, 10, 4), over(d * 96, 60, 4),
      back(d * 84, 130, 3), back(d * 56, 40, 3), back(d * 30, -60, 3), back(d * 20, -180, 4),
    ], () => [2.8, 15], 6, 54, { up: [0, 0, -1], square: 4 });
    const p = front(x(0.6), 46, out + 3);
    f.box(brass, p, [37, 24, 3.4], 1.4, [0, d * 0.2, 0]);
    f.box(leatherDark, [p[0], p[1], p[2] - 1.4], [25, 13, 3], 1, [0, d * 0.2, 0]);
  }

  // Belt, sunk a little into the cloth it gathers.
  band(f, { ...leather, wear: 0.4 }, on, [[-215, -3], [-214, 4], [-212, 6], [-170, 6], [-168, 4], [-167, -3]]);
  const b = front(0, -191, 8);
  f.box(brass, b, [58, 48, 5], 3);
  f.box({ ...brass, wear: 0.9 }, [b[0], b[1], b[2] - 3], [47, 37, 3], 1.6);
  f.turn({ ...brass, wear: 0.9 }, [b[0], b[1], b[2] - 4], [0, 0, -1], [[0, 12], [2.4, 10], [3, 0]], 16, 0.6);
  for (const d of [-1, 1])
    for (let i = 0; i < 3; i++) {
      const x = d * (62 + i * 30);
      const p = front(x, -190, 16), q = front(x + 4, -190, 16);
      const yaw = -Math.atan2(q[2] - p[2], 4);
      f.at(p, [0, yaw, 0], () => {
        f.box(leather, [0, -8, 0], [28, 66, 32], 4);
        f.box({ ...leather, wear: 0.5 }, [0, 12, -2], [30, 32, 34], 5);
        f.box(leatherDark, [0, -10, -17], [8, 38, 2.4], 0.8);
        f.ball(brass, [0, -20, -18.4], 3, 8);
      });
    }

  // On the back of the belt: bottle, bread bag and a short spade.
  f.at(back(116, -262, 34), [0, 0.5, 0], () => {
    f.turn({ ...felt, color: 0x4f4a3e }, [0, -54, 0], [0, 1, 0], [[0, 0], [0, 30], [8, 44], [76, 46], [92, 32], [98, 14]], 20, 5);
    f.turn(leatherDark, [0, 42, 0], [0, 1, 0], [[0, 13], [18, 12], [19, 0]], 12, 1.4);
    f.torus(leather, [0, -4, 0], [0, 1, 0], 45, 4, 26, 6);
  });
  f.at(back(-92, -264, 20), [0, -0.38, 0], () => {
    f.box(c.canvas, [0, 0, 0], [128, 116, 42], 12);
    f.box({ ...c.canvas, wear: 0.4 }, [0, 20, 5], [132, 78, 44], 10);
    for (const x of [-36, 36]) f.box(leather, [x, -4, 28], [11, 62, 3], 1);
  });
  pack(f, c, back);
  return f;
}

/** A folded collar with points, or what the coat has in its place. */
function collar(f: Forge, k: Cut, c: Palette, on: Dist) {
  if (k.kind === "henley") {
    // Roll neck.
    f.tubeY(k.cloth, [[232, 92, 90, 2], [262, 88, 93, -8], [300, 84, 90, -14], [316, 78, 85, -15], [312, 69, 76, -15], [280, 65, 72, -14]], 40, 16, (p, a) => {
      const v = crease(a * 20);
      p.x *= 1 - 0.018 * v;
      p.z *= 1 - 0.018 * v;
      return 1 - 0.3 * v;
    }, [false, false]);
    return;
  }
  const fur = k.trim === fleece;
  const rise = fur ? 12 : 0;
  // Stand, fold, and the fall lying on the shoulders; the front edges drop into points.
  f.tubeY(
    fur ? fleece : k.kind === "plate" ? c.coatDark : k.trim,
    [[244, 74, 73, 0], [282, 75, 76, -6], [304 + rise, 79, 80, -9], [308 + rise, 86, 87, -9], [300 + rise, 93 + rise, 93 + rise, -8], [274, 110 + rise, 103 + rise, -2], [256 - rise, 120 + rise, 109 + rise, 2], [254 - rise, 117 + rise, 106 + rise, 2], [262, 104, 98, 0]],
    48,
    22,
    (p, a0) => {
      const a = Math.atan2(Math.sin(a0), Math.cos(a0));
      const gap = Math.exp(-((a / 0.2) ** 2)), point = Math.exp(-(((Math.abs(a) - 0.42) / 0.22) ** 2));
      const r = Math.hypot(p.x, p.z);
      const fall = smoothstep(r, 84, 112);
      p.y -= 52 * gap * smoothstep(p.y, 250, 300) + point * fall * 34;
      p.z -= point * fall * 12 + gap * 5;
      const v = fur ? 0.14 * Math.sin(a * 23 + p.y * 0.3) + 0.08 * Math.sin(a * 41) : 0;
      p.x *= 1 + v * 0.12;
      p.z *= 1 + v * 0.12;
      // The fall rests on the coat, never under it.
      if (r > 84) p.y += Math.max(0, 6 - on(p.x, p.y, p.z)) * 1.1;
      return (0.72 + 0.28 * smoothstep(r, 74, 92)) * (1 + v);
    },
    [false, false],
  );
}

/** A wool scarf in the side's colour, tucked in. The accessory is a bigger wrap with loose tails. */
function scarf(f: Forge, c: Palette, big: boolean) {
  const grow = big ? 24 : 0;
  const ring = (y: number, r: number, tube: number, seed: number) => {
    const path: V3[] = [];
    for (let i = 0; i < 14; i++) {
      const a = (i / 14) * Math.PI * 2;
      path.push([Math.sin(a) * r, y + 5 * Math.sin(a * 2 + seed) - 18 * Math.max(0, Math.cos(a)), -6 - Math.cos(a) * (r + 3)]);
    }
    f.sweep(c.dye, path, (t) => [tube + 1.6 * Math.sin(t * 44 + seed), tube * 1.35 + 2 * Math.sin(t * 31)], 12, 56, { loop: true, up: [0, 1, 0], shade: (p) => 0.74 + 0.26 * Math.abs(Math.sin(p.x * 0.07 + p.y * 0.16 + seed)) });
  };
  ring(big ? 306 : 296, 63 + grow, big ? 19 : 12, 0);
  if (!big) return;
  ring(284, 84, 20, 1.9);
  f.ball(c.dye, [-36, 250, -122], [25, 21, 18], 14);
  const shade = (p: THREE.Vector3) => 0.78 + 0.22 * Math.abs(Math.sin(p.x * 0.11 + p.y * 0.02));
  f.sweep(c.dye, [[-36, 252, -128], [-50, 200, -146], [-54, 110, -150], [-58, 10, -149]], (t) => [5 + 1.4 * Math.sin(t * 12), mix(18, 33, t)], 10, 22, { up: [0, 0, 1], shade });
  f.sweep(c.dye, [[-30, 250, -130], [-14, 190, -150], [-6, 130, -154], [-4, 66, -152]], (t) => [5 + 1.4 * Math.sin(t * 9), mix(18, 30, t)], 10, 20, { up: [0, 0, 1], shade });
}

/** Trench armour: a breastplate over hanging lames, strapped through the shoulders. */
function plate(f: Forge, c: Palette, on: Dist) {
  const steel = finish(0x5d6166, 0.42, 0.9, KIND.parkerised, 0.45);
  const edge = { ...steel, wear: 1 };
  const shell = (y0: number, y1: number, w0: number, w1: number, lift: number, crown: number) => {
    const rows: THREE.Vector3[][] = [];
    for (let r = 0; r <= 10; r++) {
      const t = r / 10, y = mix(y1, y0, t), w = mix(w1, w0, smoothstep(t, 0, 0.5));
      rows.push(Array.from({ length: 19 }, (_, i) => {
        const u = i / 9 - 1;
        const neck = y1 > 100 ? 26 * Math.exp(-((u / 0.42) ** 2)) * (1 - t) ** 3 : 0;
        const p = hug(on, [u * w, y - neck, -330], [0, 0, 1], lift + crown * (1 - u * u) * Math.sin(Math.PI * Math.min(1, t + 0.18)));
        return new THREE.Vector3(...p);
      }));
    }
    f.grid(steel, rows, { loop: false });
    const line = (a: THREE.Vector3[]) => f.sweep(edge, a.map((p) => [p.x, p.y, p.z] as V3), 3.2, 8, 30);
    line(rows[0]!);
    line(rows[10]!);
    line(rows.map((a) => a[0]!));
    line(rows.map((a) => a[18]!));
  };
  for (let i = 2; i >= 0; i--) shell(-148 - i * 52 - (i ? 22 : 0), -62 - i * 52, 128 + i * 3, 128 + i * 3, 13 + i * 2, 6);
  shell(-76, 186, 136, 96, 17, 16);
  for (const d of [-1, 1]) for (const [x, y] of [[84, 160], [118, 20], [116, -56]] as const) f.turn(brass, hug(on, [d * x, y, -330], [0, 0, 1], 22), [0, 0, -1], [[0, 7], [3, 6], [5, 0]], 12, 0.6);
  const p = hug(on, [0, 96, -330], [0, 0, 1], 35);
  f.box(c.dye, p, [84, 26, 3], 1);
  f.box(c.glow, [p[0], p[1], p[2] - 2], [76, 5, 2], 0.6);
}

function pack(f: Forge, c: Palette, back: (x: number, y: number, lift: number) => V3) {
  const worn = { ...c.canvas, wear: 0.4 };
  const z0 = Math.max(back(0, 60, 0)[2], back(60, 60, 0)[2]);
  f.at([0, 30, z0 + 42], [-0.03, 0, 0], () => {
    // The sack: square, soft-cornered, sagging a little at the bottom.
    f.tubeY(c.canvas, [[-132, 84, 24], [-128, 112, 42], [-90, 124, 52], [0, 122, 50], [96, 116, 46], [118, 104, 40], [122, 84, 30]], 44, 22, (p, a) => {
      const s = Math.sin(a), k = Math.cos(a);
      const e = (Math.abs(s) ** 5 + Math.abs(k) ** 5) ** (-1 / 5);
      const v = crease(p.y * 0.045 + 1.3 * Math.sin(a * 2)) * 2.4;
      p.x *= e;
      p.z *= e;
      p.x -= s * v;
      p.z += k * v;
      return 1 - 0.06 * v;
    });
    f.box(worn, [0, 62, 9], [240, 118, 96], 14);
    for (const x of [-66, 66]) {
      f.box(leather, [x, 4, 58.5], [15, 150, 4], 1.4);
      f.box(brass, [x, -12, 61], [23, 18, 4], 1.4);
    }
    f.box(worn, [0, -72, 52], [104, 76, 30], 9);
    for (const d of [-1, 1]) f.box(worn, [d * 128, -34, 0], [28, 130, 66], 10);
    // The side's colour, and the strip that answers a light.
    f.box(c.dye, [0, 62, 58], [104, 44, 3], 1);
    f.box(c.glow, [0, 62, 60], [92, 8, 2], 0.6);
    const roll = finish(c === PALETTES.stone ? 0x7d8894 : 0x77654c, 0.97, 0, KIND.wool);
    f.sweep(roll, [[-128, 20, 4], [-136, 96, 4], [-112, 142, 6], [0, 152, 8], [112, 142, 6], [136, 96, 4], [128, 20, 4]], (t) => 29 + 1.2 * Math.sin(t * 90), 14, 60, {
      shade: (p) => 0.84 + 0.16 * Math.abs(Math.sin(p.x * 0.09 + p.y * 0.05)),
    });
    for (const x of [-64, 64]) f.torus(leather, [x, 150, 7], [1, x * 0.0012, 0], 30.5, 3.4, 22, 6);
  });
}

/** Armbands: a hand's breadth of the side's colour with one bright line. Worn on both arms. */
export function bands(look: Appearance, c: Palette = PALETTES.ember) {
  const f = new Forge(0.5);
  const k = cut(look, c);
  const R = 62 + (k.kind === "vest" ? 2 : k.loose);
  for (const d of [-1, 1]) {
    const at = (t: number): V3 => [d * mix(SHOULDER[0], ELBOW[0], t), mix(SHOULDER[1], ELBOW[1], t), mix(SHOULDER[2], ELBOW[2], t)];
    const dir: V3 = [d * (ELBOW[0] - SHOULDER[0]), ELBOW[1] - SHOULDER[1], ELBOW[2] - SHOULDER[2]];
    const r = (t: number) => R - 10 * t;
    f.turn(c.dye, at(0.36), dir, [[-2, r(0.36) - 6], [0, r(0.36) + 3], [30, r(0.47) + 3.4], [60, r(0.58) + 3], [62, r(0.58) - 6]], 30, 1.4);
    f.turn(c.glow, at(0.36), dir, [[25, r(0.45)], [25.3, r(0.45) + 5], [34, r(0.48) + 5], [34.3, r(0.48)]], 30, 0.4);
  }
  return f;
}

/** A glove in the carried rifle's frame, moved back to where a soldier holds it. */
export function glove(d: number) {
  const f = new Forge(0.45);
  const s: V3 = [RIFLE_SCALE, RIFLE_SCALE, RIFLE_SCALE];
  const back = (d > 0 ? 0 : ARM.supportBack) - BUTT;
  f.at([0, 0, back * RIFLE_SCALE], [0, 0, 0], () => soldierHand(f, d > 0 ? "right" : "left", 7), s);
  return f;
}

// ---- Trousers --------------------------------------------------------------

const HX = HIP_X * 1000;
const KNEE = -435, ANKLE = -795;

/** Seat and both legs to the ankle, origin between the hip joints. */
export function trousers(look: Appearance, c: Palette = PALETTES.ember, cell = 10) {
  const f = new Forge(1);
  const p = look.pants;
  const cloth: Finish = p === "slim" ? { ...c.trouser, color: c.coatDark.color } : p === "armor" ? { ...c.trouser, kind: KIND.canvas } : c.trouser;
  const ease = p === "slim" ? 3 : p === "wrap" ? 7 : 10;
  const tucked = p === "cargo" || p === "armor";
  const leg = (X: number, y: number, z: number, seed: number) => {
    let d = cone(X, y, z, [HX - 4, 0, 6], [HX, KNEE, -4], 86 + ease * 0.6, 58 + ease);
    d = smin(d, ell(X, y, z, HX + 2, -190, -14, 72 + ease, 170, 74 + ease), 30);
    d = smin(d, cone(X, y, z, [HX, KNEE, -4], [HX, ANKLE, 8], 58 + (y < KNEE ? ease * 0.4 : ease), 41), 20);
    d = smin(d, ell(X, y, z, HX + 2, -560, 24, 50, 120, 50), 24);
    // Kneecap, and the hollow behind it.
    d = smin(d, ell(X, y, z, HX, KNEE + 4, -38, 44, 52, 36 + ease * 0.5), 20);
    if (p === "slim") d = smin(d, ell(X, y, z, HX + 34, -205, 4, 70, 150, 86), 40);
    if (tucked) d = smin(d, ell(X, y, z, HX, -606, 8, 74, 62, 76), 46);
    if (p === "shorts") {
      d = smin(d, ell(X, y, z, HX, -452, 2, 84, 74, 84), 40);
      const sock = cone(X, y, z, [HX, -470, 4], [HX, ANKLE, 8], 54, 43);
      d = y > -520 ? d : Math.min(Math.max(d, -532 - y), smin(sock, ell(X, y, z, HX + 2, -575, 22, 52, 110, 52), 20));
    }
    const phi = Math.atan2(X - HX, -z);
    if (d < 24 && d > -30) {
      const knee = Math.exp(-(((y - KNEE) / 84) ** 2)), groin = Math.exp(-(((y + 20) / 90) ** 2)), low = tucked ? Math.exp(-(((y + 640) / 70) ** 2)) : 0;
      const loose = p === "slim" ? 0.5 : 1;
      const amp = y < -535 && !tucked ? 0 : 1.8 + 6.5 * knee * (0.45 - 0.55 * Math.cos(phi)) + 4 * groin + 6 * low;
      d += loose * amp * crease(y * 0.045 + 1.3 * Math.sin(phi + seed) + 0.45 * Math.sin(phi * 2 + seed * 2.3));
      if (p === "shorts") d += y < -532 ? 1.5 * crease(phi * 11) : 5 * Math.exp(-(((y + 510) / 26) ** 2)) * crease(phi * 9);
    }
    return d;
  };
  const d: Dist = (x, y, z) => {
    const X = Math.abs(x);
    const l = leg(X, y, z, x > 0 ? 1.9 : 4.6);
    if (y < -190) return Math.max(l, -712 - y);
    let s = ell(X, y, z, 0, 46, 6, 148, 112, 112);
    s = smin(s, ell(X, y, z, 62, -22, 50, 76, 84, 70), 36);
    // The legs part below the fork.
    return smin(s, l, 30);
  };
  f.field(d, [-215, -712 - cell, -150], [215, 150, 160], cell, (x, y, z) => {
    const X = Math.abs(x);
    const inner = X < 40 ? 0.62 + 0.38 * smoothstep(X, 4, 40) : 1;
    if (p === "shorts" && y < -531) return [c.knit, y > -548 ? 0.7 : 1];
    if (p === "slim" && X < HX - 6 && y < -250 && y > -520) return [{ ...leather, color: 0x4d3a2a }, inner];
    return [cloth, inner * (1 - 0.16 * Math.exp(-(((y - KNEE) / 50) ** 2)) * (z > 20 ? 1 : 0))];
  });

  for (const e of [1, -1]) {
    const near: Dist = (x, y, z) => leg(x * e, y, z, e > 0 ? 1.9 : 4.6);
    if (tucked) {
      const at: V3 = [e * 330, -206, 8];
      patch(f, cloth, near, at, [e, 0, 0], [112, 128], 15);
      patch(f, { ...cloth, wear: 0.4 }, near, [at[0], -152, 8], [e, 0, 0], [118, 42], 20, { point: 10 });
      f.turn(black, hug(near, [e * 330, -166, 8], [-e, 0, 0], 21), [e, 0, 0], [[0, 8], [2.4, 7], [3, 0]], 12, 0.6);
    }
    if (p === "cargo") patch(f, { ...cloth, wear: 0.5, kind: KIND.canvas }, near, [e * HX, KNEE + 6, -330], [0, 0, -1], [86, 124], 5);
    if (p === "wrap") {
      // Puttees, wound from the boot to just under the knee and tied off.
      const m = finish(c === PALETTES.stone ? 0x5f676a : 0x6f6550, 0.96, 0, KIND.wool);
      f.at([e * HX, 0, 0], [0, 0, 0], () => {
        f.tubeY(m, [[-740, 46, 50, 8], [-690, 49, 53, 11], [-600, 57, 60, 17], [-540, 59, 62, 14], [-490, 58, 62, 2], [-478, 60, 64, 0], [-474, 54, 58, 0]], 28, 70, (q, a) => {
          const t = (((q.y + e * a * 5.2521) / 33) % 1 + 1) % 1;
          q.x *= 1 + 0.07 * t;
          q.z *= 1 + 0.07 * t;
          return 0.56 + 0.48 * smoothstep(t, 0, 0.35);
        });
        f.torus({ ...m, color: 0x4a4336 }, [0, -486, 1], [0, 1, 0], 63, 4, 26, 6);
      });
    }
    if (p === "armor") greave(f, near, e);
  }
  return f;
}

/** Knee cop and shin plate, strapped over the trousers. */
function greave(f: Forge, on: Dist, e: number) {
  const steel = finish(0x5d6166, 0.42, 0.9, KIND.parkerised, 0.45);
  for (const [y0, y1, lift, crown] of [[-728, -498, 8, 6], [-500, -378, 10, 14]] as const) {
    const rows: THREE.Vector3[][] = [];
    for (let r = 0; r <= 10; r++) {
      const t = r / 10;
      const taper = y0 < -600 ? mix(1, 0.8, t) : 1 - 0.2 * Math.abs(t * 2 - 1) ** 2.4;
      rows.push(Array.from({ length: 15 }, (_, i) => {
        const a = (i / 7 - 1) * 1.15 * taper;
        const s = Math.sin(a), k = Math.cos(a);
        const q = hug(on, [e * HX + s * 200, mix(y1, y0, t), -k * 200], [-s, 0, k], lift + crown * Math.max(0, k) * Math.sin(Math.PI * t));
        return new THREE.Vector3(...q);
      }));
    }
    f.grid(steel, rows, { loop: false });
    for (const a of [rows[0]!, rows[10]!]) f.sweep({ ...steel, wear: 1 }, a.map((q) => [q.x, q.y, q.z] as V3), 3, 8, 24);
  }
  for (const y of [-556, -664]) f.torus(leather, [e * HX, y, 8], [0, 1, 0], y < -600 ? 60 : 70, 4.5, 26, 6);
}

// ---- Boots -----------------------------------------------------------------

const bootLeather = (look: Appearance): Finish =>
  look.shoes === "bare" ? felt : look.shoes === "wrap" ? finish(0x7a6f58, 0.96, 0, KIND.wool) : look.shoes === "steel" ? leatherDark : look.shoes === "sneaker" ? { ...leather, color: 0x35231a } : { ...leather, color: 0x4a2e1c };

/** One boot and its leg, hung from the knee. The sole sits flat with the ankle at -360. */
export function boot(look: Appearance, d: number, c: Palette = PALETTES.ember, cell = 8) {
  const f = new Forge(0.8);
  const m = bootLeather(look);
  const s = look.shoes;
  const soft = s === "bare", thick = soft ? 6 : s === "wrap" ? 3 : 0;
  const top = s === "boot" ? -172 : s === "steel" ? -206 : soft ? -160 : s === "sneaker" ? -226 : -214;
  const lean = (z: number) => -d * 9 * smoothstep(-z, 30, 170);
  const foot: Dist = (x0, y, z) => {
    const x = x0 - lean(z);
    let q = ell(x, y, z, 0, -438, 40, 37 + thick, 56, 40 + thick);
    q = smin(q, cone(x, y, z, [0, -378, 8], [0, -424, -92], 42 + thick, 33 + thick), 18);
    q = smin(q, ell(x, y, z, 0, -441, -112, 45 + thick, 47 + thick, 62), 22);
    const calf = cone(x0, y, z, [0, -376, 9], [0, -230, 16], 45 + thick, 60 + thick);
    q = smin(q, calf, 20);
    const a = Math.atan2(x0, -(z - 10));
    if (q < 20 && q > -20) {
      const ankle = Math.exp(-(((y + 352) / 42) ** 2));
      q += (1 + 4.5 * ankle) * (soft ? 0.7 : 1) * crease(y * 0.06 + 1.1 * Math.sin(a + d) + 0.4) * smoothstep(y, -410, -380);
      q += 2.2 * crease(z * 0.085 + 0.4 * Math.sin(x * 0.06)) * bell(z, -78, 26) * smoothstep(y, -420, -400);
      // Toe cap and heel counter stitched over the upper.
      if (!soft) q -= 2.4 * Math.max(smoothstep(-z, 120, 124), smoothstep(z, 44, 48) * (1 - smoothstep(y, -392, -386)));
      if (s === "wrap") {
        const t = (((y + (z + x) * 0.16) / 30) % 1 + 1) % 1;
        q -= 4 * t;
      }
      q -= 3.4 * smoothstep(y, top - 15, top - 12);
    }
    return Math.max(q, -449 - y, y - top);
  };
  const steel = { ...iron, color: 0x6e7276, wear: 0.5 };
  f.field(foot, [-82, -452 - cell, -190], [82, top + cell, 96], cell, (_x, y, z) => {
    if (s === "steel" && z < -121) return [steel, 1];
    if (s === "sneaker" && y > -398 && z > -72) return [c.canvas, 0.94];
    return [m, 0.74 + 0.26 * smoothstep(y, -446, -404)];
  });
  const sole = rounded(
    [[-36, 79], [36, 79], [41, 24], [35, -40], [48, -110], [38, -176], [-38, -176], [-48, -110], [-35, -40], [-41, 24]],
    [26, 26, 30, 30, 40, 44, 44, 40, 30, 30],
    4,
  ).map(([x, z]) => [x * (soft ? 1.12 : 1) + lean(z), z] as [number, number]);
  f.prismY(rubber, sole, -449, soft ? 12 : 13, 2.4);
  if (!soft) f.prismY(rubber, rounded([[-36, 79], [36, 79], [40, 26], [-40, 26]], [26, 26, 4, 4], 4), -456, 16, 2);

  const near = (x: number, y: number, z: number, lift: number) => {
    const n = new THREE.Vector3(0, 0.62, -0.78);
    return hug(foot, [x + n.x * 120, y + n.y * 120, z + n.z * 120], [-n.x, -n.y, -n.z], lift);
  };
  if (s === "boot" || s === "steel" || s === "sneaker")
    for (let i = 0; i < 6; i++) {
      const y = -350 - i * 9, z = -30 - i * 13;
      const a = near(lean(z) - 15, y, z, 1), b = near(lean(z), y + 2, z, 3), e = near(lean(z) + 15, y, z, 1);
      f.sweep(leatherDark, [a, b, e], 2.3, 6, 8);
      for (const q of [a, e]) f.ball(brass, q, 3, 6);
    }
  if (s === "boot" || s === "steel")
    for (const y of [top - 34, top - 96]) {
      f.tubeY(leatherDark, [[y - 8, 70, 70], [y - 7, 74, 74], [y + 7, 74, 74], [y + 8, 70, 70]], 30, 3, (q) => {
        const r = Math.hypot(q.x, q.z), u = q.x / r, w = q.z / r;
        const h = hug(foot, [u * 140, q.y, 10 + w * 140], [-u, 0, -w], r - 71);
        q.set(h[0], h[1], h[2]);
      }, [false, false]);
      f.box(brass, hug(foot, [d * 120, y, -6], [-d, 0, 0], 5), [4, 22, 20], 1.6);
    }
  if (s === "sneaker") for (let i = 0; i < 6; i++) f.ball(brass, hug(foot, [d * 130, -250 - i * 23, 4], [-d, 0, 0], 2), 4.4, 8);
  if (soft) f.sweep(leather, [[-60, top - 20, 10], [0, top - 20, -58], [60, top - 20, 10], [0, top - 20, 80]].map(([x, y, z]) => hug(foot, [x! * 2, y!, 10 + (z! - 10) * 2], [-Math.sign(x!), 0, x ? 0 : -Math.sign(z! - 10)], 2)), 4, 8, 30, { loop: true });
  return f;
}

const bell = (v: number, c: number, w: number) => Math.exp(-(((v - c) / w) ** 2));
