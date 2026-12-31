/**
 * Bolt-action rifles, built as real parts rather than a silhouette.
 *
 * Local space matches the viewmodel: +X right, +Y up, -Z toward the muzzle,
 * authored in millimetres at 0.72 scale. Comments use `d`, the distance
 * forward of the receiver origin (z = -d).
 */
import * as THREE from "three";
import { Forge, KIND, finish, forgeMaterial, mix, rounded, smoothstep, type Finish, type V3 } from "./forge";

export type RifleBuild = "kar" | "kar2" | "karscope" | "mosin";

/** Bore height, line of sight and the bolt's closed position, in millimetres. */
export const BORE = 25;
export const SIGHT = 52;
export const SCOPE_AXIS = 58;
/** Parts are authored on a bore at y = 28 and hung this far lower. */
export const DROP = 3;
const A = BORE + DROP;
const TOP = SIGHT + DROP;
export const BOLT_HOME = 27;
export const KNOB = { kar: [43, -28, 5.5] as V3, mosin: [58, 1.5, 1] as V3 };
export const MUZZLE = { kar: 516, mosin: 580 };
/** Where the notch sits. The front post carries the point of impact. */
export const REAR_D = 100;
export const FRONT_D = 500;

const blued = finish(0x51565e, 0.3, 1, KIND.steel);
const bluedDark = finish(0x3a3e45, 0.36, 1, KIND.steel);
const bright = finish(0xaeaba4, 0.24, 1, KIND.steel);
const park = finish(0x5a5e59, 0.56, 1, KIND.parkerised);
const parkDark = finish(0x3e423c, 0.6, 1, KIND.parkerised);
const brass = finish(0xcf9c4c, 0.3, 1, KIND.steel);
const dark = finish(0x070808, 0.92, 0, KIND.steel);
const hide = finish(0x4a2a17, 0.56, 0, KIND.leather, 0.35);
const web = finish(0x5d5a45, 0.92, 0, KIND.canvas, 0.2);
const glass = finish(0x3a4f86, 0.05, 1, KIND.glow, 0);
const radium = finish(0xb6f59a, 0.5, 0, KIND.glow, 0.34);

type Kit = {
  wood: Finish;
  guard: Finish;
  /** Barrel and receiver. */
  steel: Finish;
  /** Bands, guard and small furniture. */
  small: Finish;
  strap: Finish;
};

const KITS: Record<RifleBuild, Kit> = {
  // Oiled walnut, deep blue.
  kar: { wood: finish(0x6b4022, 0.36, 0, KIND.wood), guard: finish(0x613a20, 0.38, 0, KIND.wood), steel: blued, small: bluedDark, strap: hide },
  // Late-war laminate under grey phosphate.
  kar2: { wood: finish(0x7d6148, 0.5, 0, KIND.laminate), guard: finish(0x745a43, 0.52, 0, KIND.laminate), steel: park, small: parkDark, strap: web },
  // A sniper's rifle: near-black walnut.
  karscope: { wood: finish(0x452a1b, 0.32, 0, KIND.wood), guard: finish(0x3e2618, 0.34, 0, KIND.wood), steel: bluedDark, small: bluedDark, strap: hide },
  // Red shellac over birch.
  mosin: { wood: finish(0x8c4119, 0.25, 0, KIND.wood), guard: finish(0x803915, 0.27, 0, KIND.wood), steel: blued, small: bluedDark, strap: web },
};

type Row = [d: number, w: number, top: number, bottom: number, square: number];

const KAR_STOCK: Row[] = [
  [-244, 15, -6, -84, 2.3],
  [-236, 16.6, -4, -86, 2.35],
  [-190, 17, -1, -73, 2.3],
  [-150, 16.6, 1.5, -59, 2.25],
  [-126, 16, 2, -50, 2.2],
  [-113, 15.2, -1, -45, 2.15],
  [-101, 14.6, -2.5, -41, 2.1],
  [-88, 14.4, 1, -37, 2.1],
  [-72, 14.6, 7, -28, 2.15],
  [-52, 15.8, 13, -20, 2.4],
  [-32, 17.6, 19, -15, 2.8],
  [-10, 18.8, 24, -14, 3.2],
  [48, 18.8, 25, -13, 3.2],
  [76, 17.8, 26, -9.5, 2.8],
  [120, 16.8, 27.4, -5.5, 2.5],
  [200, 15.4, 28, 0.5, 2.4],
  [300, 13.4, 28, 6.5, 2.35],
  [344, 12.2, 28, 10, 2.3],
];
const MOSIN_STOCK: Row[] = [
  [-258, 15.6, -10, -84, 2.4],
  [-250, 17, -8, -86, 2.4],
  [-200, 17, -4, -72, 2.3],
  [-150, 16.4, 0, -55, 2.2],
  [-112, 15.4, 3, -40, 2.15],
  [-88, 14.8, 7, -31, 2.1],
  [-62, 15, 12, -23, 2.2],
  [-36, 17, 18, -17, 2.7],
  [-10, 18.4, 24, -15, 3.1],
  [48, 18.4, 25, -13, 3.1],
  [80, 17.2, 26, -8, 2.7],
  [130, 16, 27.4, -4, 2.45],
  [230, 14.4, 28, 2, 2.4],
  [360, 12.6, 28, 8.5, 2.35],
  [424, 11.4, 28, 12, 2.3],
];

/** Catmull-Rom through the profile table. */
function section(rows: Row[], d: number): Row {
  let i = 0;
  while (i < rows.length - 2 && rows[i + 1]![0] < d) i++;
  const b = rows[i]!,
    c = rows[i + 1]!,
    a = rows[Math.max(0, i - 1)]!,
    e = rows[Math.min(rows.length - 1, i + 2)]!;
  const t = THREE.MathUtils.clamp((d - b[0]) / (c[0] - b[0]), 0, 1);
  const h = c[0] - b[0];
  return b.map((v, k) => {
    if (!k) return d;
    const m0 = ((c[k]! - a[k]!) / (c[0] - a[0] || 1)) * h,
      m1 = ((e[k]! - b[k]!) / (e[0] - b[0] || 1)) * h;
    const t2 = t * t,
      t3 = t2 * t;
    return (2 * t3 - 3 * t2 + 1) * v + (t3 - 2 * t2 + t) * m0 + (3 * t2 - 2 * t3) * c[k]! + (t3 - t2) * m1;
  }) as Row;
}

function ring(row: Row, n: number, grow = 0, flat = 0): THREE.Vector3[] {
  const [d, w0, top0, bot0, sq] = row;
  const w = w0 + grow,
    top = top0 + grow,
    bot = bot0 - grow;
  const mid = bot + (top - bot) * 0.58;
  return Array.from({ length: n }, (_, i) => {
    // Clockwise seen from behind the butt so faces point outward.
    const a = (Math.PI * 2 * i) / n;
    const s = Math.sin(a),
      c = Math.cos(a);
    const e = Math.pow(Math.abs(s) ** sq + Math.abs(c) ** sq, -1 / sq);
    let x = s * e * w,
      y = mid + c * e * (c > 0 ? top - mid : mid - bot);
    if (flat && c > 0) y = Math.min(y, top - flat);
    if (!grow) {
      // Finger groove down both sides of the fore-end.
      const run = smoothstep(d, 84, 104) * (1 - smoothstep(d, 188, 212));
      const g = Math.exp(-(((y - 13) / 5.2) ** 2)) * run;
      x -= Math.sign(x) * g * 1.9;
      // Relief around the bolt handle and the comb flutes.
      const cut = Math.exp(-(((d + 31) / 9) ** 2)) * smoothstep(x, 8, 16) * smoothstep(y, -2, 12);
      x -= cut * 2.4;
      const flute = Math.exp(-(((d + 112) / 15) ** 2) - ((y + 6) / 9) ** 2);
      x -= Math.sign(x) * flute * 2.2;
    }
    return new THREE.Vector3(x, y, -d);
  });
}

function stock(f: Forge, id: RifleBuild, kit: Kit, segs: number, step: number) {
  const mosin = id === "mosin";
  const rows = mosin ? MOSIN_STOCK : KAR_STOCK;
  const from = rows[0]![0],
    to = rows[rows.length - 1]![0];
  const ds: number[] = [];
  for (let d = from; d < to - 1; d += d < -40 || (d > 60 && d < 220) ? step : step * 1.3) ds.push(d);
  // Round the fore-end tip over.
  const out = ds.map((d) => ring(section(rows, d), segs));
  for (const [k, g] of [
    [0, 0],
    [3.5, -0.7],
    [5.6, -2],
    [6.6, -4.2],
  ] as const) {
    const r = section(rows, to);
    r[0] = to + k;
    out.push(ring(r, segs, g || 1e-6));
  }
  f.grid(kit.wood, out, {
    capA: true,
    capB: true,
    shade: (p) => {
      // Hands darken the wrist and fore-end; metal shades its inletting.
      const wrist = Math.exp(-(((p.z - 86) / 36) ** 2));
      const hold = Math.exp(-(((p.z + 170) / 56) ** 2)) * 0.6;
      const inlet = smoothstep(p.y, 20, 27) * 0.42;
      const edge = 0.35 * Math.exp(-(((p.z + from) / 6) ** 2));
      return (1 - 0.26 * Math.max(wrist, hold)) * (1 - inlet) * (1 - edge);
    },
  });

  // Handguard over the barrel.
  const g0 = 156,
    g1 = mosin ? 398 : 326;
  const guard: THREE.Vector3[][] = [];
  const n = Math.max(10, Math.round(segs * 0.55));
  const rowsG: [number, number][] = [
    [g0, 0.6],
    [g0 + 0.8, 0],
    [g0 + 40, 0],
    [g0 + 90, 0],
    [g1 - 40, 0],
    [g1 - 0.8, 0],
    [g1, 0.6],
  ];
  for (const [d, inset] of rowsG) {
    const w = section(rows, d)[1] - 0.6 - inset;
    const h = mix(12.6, 10.4, (d - g0) / (g1 - g0)) - inset;
    const row: THREE.Vector3[] = [];
    for (let i = 0; i <= n; i++) {
      const a = -Math.PI / 2 + (Math.PI * i) / n;
      const e = Math.pow(Math.abs(Math.sin(a)) ** 2.3 + Math.abs(Math.cos(a)) ** 2.3, -1 / 2.3);
      row.push(new THREE.Vector3(Math.sin(a) * e * w, A - 0.2 + Math.cos(a) * e * h, -d));
    }
    for (let i = n; i >= 0; i--) {
      const a = -Math.PI / 2 + (Math.PI * i) / n;
      row.push(new THREE.Vector3(Math.sin(a) * (w - 4), A - 0.2 + Math.cos(a) * (h - 3), -d));
    }
    guard.push(row);
  }
  f.grid(kit.guard, guard, { capA: false, capB: false });
  for (const [d, inset] of [rowsG[0]!, rowsG[rowsG.length - 1]!]) {
    // End grain.
    f.turn(kit.guard, [0, A - 0.2, -d + (d === g0 ? 0.2 : -0.2)], [0, 0, d === g0 ? 1 : -1], [[0, section(rows, d)[1] - 1 - inset], [0.1, 9]], 24, 0, {
      arc: d === g0 ? [Math.PI / 2, Math.PI * 1.5] : [-Math.PI / 2, Math.PI / 2],
    });
  }
}

/** Barrel band wrapped around wood and handguard. */
function band(f: Forge, m: Finish, rows: Row[], d: number, len: number, segs: number, rise: number, grow = 1.1) {
  const [, w, , bot, sq] = section(rows, d);
  const row = (at: number, g: number) => ring([at, w, A + rise, bot, sq], segs, g);
  const c = 0.5;
  f.grid(
    { ...m, wear: 0.18 },
    [row(d, 0.1), row(d, grow - c), row(d + c * 0.4, grow - c * 0.2), row(d + c, grow), row(d + len - c, grow), row(d + len - c * 0.4, grow - c * 0.2), row(d + len, grow - c), row(d + len, 0.1)],
    {},
  );
}

function barrelled(f: Forge, id: RifleBuild, kit: Kit, fine: boolean) {
  const mosin = id === "mosin";
  const muzzle = mosin ? MUZZLE.mosin : MUZZLE.kar;
  const S = kit.steel,
    s = kit.small;
  const zdir: V3 = [0, 0, -1];

  // Barrel: chamber swell, steps, taper and a recessed crown.
  f.turn(
    S,
    [0, A, -70],
    zdir,
    mosin
      ? [[0, 10.6], [44, 10.4], [54, 8.8], [200, 7.6], [muzzle - 71.6, 6.7], [muzzle - 70, 6.1], [muzzle - 70, 3.3], [muzzle - 72.2, 2.8], [muzzle - 90, 2.7]]
      : [[0, 10.8], [30, 10.6], [31, 9.4], [92, 8.4], [93.4, 7.8], [230, 7.2], [muzzle - 71.4, 6.5], [muzzle - 70, 5.9], [muzzle - 70, 3.4], [muzzle - 72, 2.9], [muzzle - 90, 2.8]],
    32,
    0.35,
  );
  f.turn(dark, [0, A, -muzzle + 9], [0, 0, 1], [[0, 3.1], [0.1, 0]], 16, 0);

  // Receiver ring.
  const R = mosin ? 12.8 : 13.2;
  f.turn(S, [0, A, -40], zdir, [[0, 9.2], [0, R], [31, R], [33.5, R - 1.6], [33.5, 9]], 36, 0.6);
  if (fine && !mosin) {
    // Proof stamp and gas ports on the ring.
    f.turn({ ...S, wear: 0.9 }, [-R * 0.42, A + R * 0.905, -58], [-0.42, 0.9, 0], [[-0.4, 1.6], [0.12, 1.5], [0.12, 1], [-0.1, 0.8], [-0.1, 0]], 14, 0.1);
    for (const d of [48, 53]) f.turn(dark, [-R - 0.02, A + 0.6, -d], [-1, 0, 0], [[0, 1.25], [0.08, 0]], 12, 0);
  }
  // Open port: a trough with the right wall cut low for loading.
  const trough = (left: number, right: number): [number, number][] => {
    const out: [number, number][] = [];
    const N = 22;
    for (let i = 0; i <= N; i++) {
      const a = mix(Math.PI - left, 2 * Math.PI + right, i / N);
      out.push([Math.cos(a) * R, Math.sin(a) * R]);
    }
    for (let i = N; i >= 0; i--) {
      const a = mix(Math.PI - left, 2 * Math.PI + right, i / N);
      out.push([Math.cos(a) * 9.3, Math.sin(a) * 9.3]);
    }
    return out;
  };
  f.at([0, A, -17], [0, 0, 0], () => f.prism(S, trough(0.42, -0.12), 48, 0.5));
  // Rear bridge with the stripper-clip guide standing over it.
  f.turn(S, [0, A, 22], zdir, [[0, 9.2], [0, 11.4], [2.5, R - 0.2], [28, R - 0.2], [28, 9.2]], 36, 0.6);
  for (const x of [-1, 1]) {
    f.box(S, [x * 7.3, A + 12.4, 1.5], [3.4, 4.4, 8], 0.7);
    f.box(S, [x * 5.2, A + 11.6, 1.5], [2.4, 2.4, 8], 0.4);
  }
  f.box(S, [0, A + 11.2, 9.5], [15.5, 3.2, 9], 1);
  // Bolt stop on the left, with its leaf spring and pivot screw.
  f.box(s, [-R - 0.6, A - 1.5, 8], [4.2, 8.4, 24], 1.1);
  f.box(bright, [-R - 2.6, A - 1.5, 4], [1.2, 5.6, 13], 0.4);
  if (fine) f.screw(bright, dark, [-R - 2.7, A - 1.5, 17], [-1, 0, 0], 1.9, 0.9);
  // Tang runs back into the wrist.
  f.at([0, 20.4, 37], [0.21, 0, 0], () => {
    f.box(S, [0, 0, 0], [13, 3.4, 34], 0.9);
    if (fine) f.screw(bright, dark, [0, 1.7, 9], [0, 1, 0], 3, 0.35);
  });

  // Magazine floorplate, guard bow and trigger.
  const bottom = -14;
  f.prismY(s, rounded([[-9.6, -50], [9.6, -50], [9.6, 8], [-9.6, 8]], 3), bottom - 0.6, 3, 0.6);
  if (mosin) {
    // The proud single-stack box is the Mosin's signature underneath.
    f.at([0, 0, -20], [0, Math.PI / 2, 0], () =>
      f.prism(s, rounded([[-25, bottom + 3], [-22, bottom - 21], [2, bottom - 25], [15, bottom - 20], [17, bottom + 3]].reverse() as [number, number][], 3), 15, 1.1),
    );
    if (fine) for (const x of [-1, 1]) f.screw(bright, dark, [x * 7.6, bottom - 6, -34], [x, 0, 0], 2);
  }
  f.sweep(
    s,
    [[0, bottom - 1, 4], [0, bottom - 5, 9], [0, bottom - 17, 15], [0, bottom - 22, 27], [0, bottom - 20, 40], [0, bottom - 13, 49], [0, bottom - 8.5, 57], [0, bottom - 6.5, 66]],
    () => [4.2, 1.35],
    10,
    34,
    { square: 4, up: [1, 0, 0] },
  );
  f.box(s, [0, bottom + 0.4, 28], [11, 4.4, 50], 1);
  f.sweep(bright, [[0, bottom, 25], [0, bottom - 7, 27], [0, bottom - 13, 26], [0, bottom - 17.5, 21.5]], (t) => [2.2, mix(2.3, 1.2, t)], 10, 14);
  if (fine) for (const z of [-46, 58]) f.screw(bright, dark, [0, bottom - (z > 0 ? 7.8 : 2.1), z], [0, -1, 0], 3);

  const rows = mosin ? MOSIN_STOCK : KAR_STOCK;
  const seg = fine ? 44 : 20;
  // Bands, springs, sling loops.
  if (mosin) {
    for (const d of [222, 378]) {
      band(f, s, rows, d, 9, seg, 11.4);
      f.box(s, [section(rows, d - 18)[1] + 0.3, 15, -d + 17], [1.6, 4, 34], 0.5, [0, 0.024, 0]);
      f.rod(bright, [-section(rows, d)[1] - 2.6, 14, -d - 4.5], [section(rows, d)[1] + 2.6, 14, -d - 4.5], 1.5, 12);
    }
    f.turn(s, [0, 0, 0], [0, 0, 1], [[0, 0.01], [0.01, 0.01]], 6, 0);
    // Brass-lined sling slots with leather keepers.
    f.both(() => {
      for (const z of [-165, 176]) {
        const w = section(rows, -z)[1];
        f.at([w - 1.2, z > 0 ? -34 : 11, z], [0, Math.PI / 2, 0], () => {
          f.prism(brass, rounded([[-11, -4.6], [11, -4.6], [11, 4.6], [-11, 4.6]], 4.4), 3.4, 0.5, [rounded([[-8, -2.4], [8, -2.4], [8, 2.4], [-8, 2.4]], 2.3)]);
          f.prism(dark, rounded([[-8, -2.4], [8, -2.4], [8, 2.4], [-8, 2.4]], 2.3), 2.2, 0.1);
        });
      }
    });
  } else {
    band(f, s, rows, 186, 11, seg, 12.4);
    band(f, s, rows, 316, 17, seg, 11);
    if (fine) band(f, { ...s, wear: 0.6 }, rows, 322, 5, seg, 11, 1.8);
    f.box(s, [section(rows, 211)[1] + 0.2, 16, -211], [1.6, 4, 28], 0.5, [0, 0.02, 0]);
    for (const d of [191.5, 324.5]) f.screw(bright, dark, [section(rows, d)[1] + 1, 16, -d], [1, 0, 0], 2.4, 0.7);
    // Bayonet lug under the muzzle.
    f.box(s, [0, 15.4, -361], [8.6, 9.4, 32], 1);
    f.box(s, [0, 9.8, -366], [11.6, 3.4, 40], 0.8);
    // Recessed sling slot and firing-pin disc through the butt.
    f.both(() => {
      f.at([15.9, -36, 184], [0, Math.PI / 2, 0], () => {
        f.prism(s, rounded([[-6, -17], [6, -17], [6, 17], [-6, 17]], 5.6), 3, 0.7, [rounded([[-3, -13], [3, -13], [3, 13], [-3, 13]], 2.9)]);
        f.prism(dark, rounded([[-3, -13], [3, -13], [3, 13], [-3, 13]], 2.9), 1.6, 0.1);
      });
      f.turn(s, [15.6, -26, 146], [1, 0, 0], [[-1, 6.4], [1.3, 6.4], [1.3, 3], [-0.6, 2.6], [-0.6, 0]], 24, 0.4);
    });
  }
  // Cleaning rod, slotted at the tip.
  const rodEnd = mosin ? muzzle - 46 : 404;
  f.turn(bright, [0, mosin ? 15.5 : 13.2, -(mosin ? 424 : 340)], zdir, [[0, 1.9], [rodEnd - (mosin ? 424 : 340) - 9, 1.9], [rodEnd - (mosin ? 424 : 340) - 8, 2.7], [rodEnd - (mosin ? 424 : 340), 2.5], [rodEnd - (mosin ? 424 : 340), 0]], 14, 0.4);
  // Steel butt cup.
  {
    const from = rows[0]![0];
    const r = rows[1]!;
    const cup = (d: number, g: number) => ring([d, r[1], r[2], r[3], r[4]], seg, g);
    f.grid({ ...s, wear: 0.3 }, [cup(from - 6, -6), cup(from - 5.4, -1.6), cup(from - 4, 0.1), cup(from - 2, 0.5), cup(from + (mosin ? 1 : 5), 0.5), cup(from + (mosin ? 1 : 5), -1)], { capA: true });
    if (fine) for (const y of [-22, -68]) f.screw(bright, dark, [0, y, -from + 6.2], [0, 0, 1], 3.4, y);
  }
  // Tangent sight: base sleeve, ramp, graduated leaf and slider.
  f.turn(S, [0, A, -98], zdir, [[0, 9], [0, 11.4], [56, 11.4], [56, 8]], 32, 0.6);
  f.at([0, 0, -127], [0, Math.PI / 2, 0], () =>
    f.prism(S, rounded([[-28, A + 9], [28, A + 9], [28, A + 13.4], [4, A + 14.6], [-20, A + 11.6], [-28, A + 11.4]], 1.4), 12.4, 0.6),
  );
  const leafTop = mosin ? A + 13 : A + 15;
  f.at([0, leafTop, -127], [mosin ? 0 : 0.024, 0, 0], () => {
    f.box(s, [0, 0, 1], [9.4, 2, 52], 0.4);
    f.box(S, [0, 0.4, -4], [13.6, 4.2, 7.4], 0.9);
    for (const x of [-1, 1]) f.rod(bright, [x * 6.4, 0.2, -4], [x * 9.4, 0.2, -4], 2, 14, 0.4);
    if (fine) for (let i = 0; i < 11; i++) f.box({ ...bright, color: 0xe8e2d2 }, [i % 2 ? 3.2 : 2.7, 1.02, 21 - i * 2.4], [i % 2 ? 1.8 : 2.8, 0.12, 0.34], 0.02);
    f.rod(bright, [-6.8, -0.6, -25], [6.8, -0.6, -25], 1.5, 12);
  });

  // Front sight: collar and dovetail. The blade itself is a separate mesh.
  const fd = mosin ? muzzle - 18 : FRONT_D;
  f.turn(s, [0, A, -fd + 13], zdir, [[0, 6], [0.6, 8.6], [25, 8.6], [26, 6]], 28, 0.5);
  f.at([0, 0, -fd], [0, Math.PI / 2, 0], () =>
    f.prism(s, rounded([[-13, A + 6], [13, A + 6], [11, A + 11], [5, A + 14.4], [-7, A + 14.4]], 1), 8.4, 0.6),
  );
  if (id !== "karscope") {
    // Barleycorn shoulders under the post.
    f.at([0, 0, -fd], [0, 0, 0], () =>
      f.prism(dark, [[-3.6, A + 14], [3.6, A + 14], [1.25, TOP - 3.4], [-1.25, TOP - 3.4]], 3.2, 0.2),
    );
  }
  if (id === "karscope") {
    f.turn(s, [0, A + 15, -fd + 9], zdir, [[0, 7.4], [0, 8], [18, 8], [18, 7.4]], 24, 0.3, { arc: [-2.3, 2.3] });
    f.box(dark, [0, A + 17, -fd], [1.8, 7, 3.4], 0.2);
  }
  if (id === "mosin")
    // Low guard wings keep the post recognisable without hooding it.
    for (const x of [-1, 1]) f.at([x * 6, A + 17, -fd], [0, 0, -x * 0.24], () => f.box(s, [0, 0, 0], [1.3, 11, 11], 0.4));

  // Carrying sling, slack along the left side.
  sling(f, id, kit.strap, rows);
}

function sling(f: Forge, id: RifleBuild, m: Finish, rows: Row[]) {
  const w = (d: number) => -section(rows, d)[1] - 1.6;
  const path: V3[] =
    id === "mosin"
      ? [[w(165), 9, -168], [w(140) - 2, -12, -146], [-21, -44, -96], [-21, -60, -20], [-20, -63, 60], [-19, -54, 120], [w(-170) - 1, -40, 164], [w(-176) + 2, -34, 175], [-6, -33, 180]]
      : [[w(191), 14, -193], [w(170) - 2.4, -4, -178], [-21, -34, -120], [-22, -54, -40], [-21, -60, 40], [-20, -54, 110], [w(-170) - 1.6, -43, 160], [w(-184) + 2, -37, 180], [-6, -36, 186]];
  f.sweep(m, path, () => [1.25, 8.4], 10, 60, { up: [1, 0, 0], square: 4, shade: (p) => 0.86 + 0.14 * Math.sin(p.z * 0.05) });
  if (id !== "mosin") {
    f.torus(brass, [w(191) - 1, 12, -190], [1, 0, 0], 6.4, 1.1, 20, 8);
    f.at([-22.6, -52.5, -48], [0.21, 0, 0], () => {
      f.box(brass, [0, 0, 0], [2.2, 20, 14], 0.7);
      f.box(m, [-0.7, 0, 0], [2, 16.4, 9], 0.5);
      f.box(brass, [-1.5, 0, 0], [1.2, 17, 1.6], 0.4);
    });
  }
}

/** Cocking piece, safety and shroud. These do not turn with the handle. */
function shroud(f: Forge, id: RifleBuild, kit: Kit, fine: boolean) {
  if (id === "mosin") {
    f.turn(kit.small, [0, 0, 5], [0, 0, 1], [[0, 0], [0, 10.4], [5, 10], [6, 8.4], [10, 8.2]], 32, 0.5);
    f.box(kit.small, [0, 8.6, 3], [5.6, 4.4, 17], 0.8);
    f.turn({ ...bright, wear: 0.4 }, [0, 0, 14], [0, 0, 1], [[0, 0], [0, 6.4], [1.4, 9.4], [6, 9.6], [8, 8.6], [8.6, 5], [8, 3.4], [8, 0]], 36, 0.5, {
      flute: fine ? (a, t) => (t > 1.6 && t < 6.2 ? 1 + 0.022 * Math.sign(Math.sin(a * 22)) : 1) : undefined,
    });
    return;
  }
  const S = { ...kit.small, rough: kit.small.rough + 0.12 };
  f.turn(S, [0, 0, 5], [0, 0, 1], [[0, 0], [0, 10.2], [2.6, 10.2], [8, 9], [12, 7.2], [13.4, 5.8], [13.4, 4.2], [12.4, 4], [12.4, 0]], 40, 0.35);
  f.box(S, [0, -7.6, 8.4], [7.6, 5.4, 11], 1.4);
  // Firing-pin nut.
  f.turn({ ...bright, rough: 0.36, color: 0x8b8880 }, [0, 0, 16], [0, 0, 1], [[0, 3.4], [4.6, 3.3], [5.4, 2.5], [5.4, 0]], 20, 0.3);
  if (fine) f.box(dark, [0, 0, 21.4], [0.8, 4.4, 0.5], 0.05, [0, 0, 0.5]);
  // Flag safety, laid left in the fire position.
  f.rod(S, [-1.5, 7.4, 3], [-1.5, 7.4, 13], 2.4, 18);
  f.at([-7.6, 7.6, 11.6], [0, 0, 0.3], () => {
    f.prism(S, rounded([[-5.2, -2.7], [5, -1.6], [5, 1.6], [-5.2, 2.7]], [2.6, 0.8, 0.8, 2.6]), 2, 0.35);
    if (fine) for (let i = 0; i < 4; i++) f.box({ ...S, wear: 0.4 }, [-1.6 - i, 0, 1.05], [0.35, 3.4, 0.3], 0.1);
  });
}

function boltBody(f: Forge, id: RifleBuild, kit: Kit, fine: boolean) {
  const mosin = id === "mosin";
  // Polished body, twin lugs, long claw extractor.
  f.turn(bright, [0, 0, 1], [0, 0, -1], [[0, 0], [0, 8.6], [62, 8.6], [66, 8], [66, 4], [64, 3.4], [64, 0]], 32, 0.4);
  for (const y of [-1, 1]) f.box(bright, [0, y * 7.6, -58], [6, 4, 8], 0.8);
  if (!mosin) {
    f.box({ ...bright, rough: 0.34 }, [7.4, 2, -34], [3.2, 5, 50], 1.1, [0, 0, 0.25]);
    f.turn(bright, [0, 0, -26], [0, 0, -1], [[0, 8.7], [0.2, 9.5], [4.4, 9.5], [4.6, 8.7]], 32, 0.2);
  } else f.box(kit.steel, [0, 8, -26], [5.4, 4, 50], 0.8);
  f.turn(kit.steel, [0, 0, 5], [0, 0, -1], [[0, 9], [0.5, 10.6], [8, 10.6], [9, 8.8]], 36, 0.4);
  // Root and turned-down handle, blued and rubbed bright where the palm lands.
  const hand = mosin ? { ...bright, rough: 0.26 } : { ...kit.steel, wear: 0.42 };
  const k = mosin ? KNOB.mosin : KNOB.kar;
  if (mosin) {
    f.box(kit.steel, [9.6, 0.6, 0.6], [9, 8.4, 9.4], 1.4);
    f.sweep(hand, [[8, 0.8, 0.6], [22, 1, 0.8], [38, 1.2, 1], [52, 1.5, 1]], (t) => mix(3.9, 3.1, t), 18, 20);
  } else {
    f.sweep(hand, [[4, 3.4, 0.4], [12, 3, 0.7], [20, 0.4, 1.2], [28, -6.4, 2.4], [35, -15.4, 3.8], [40.6, -24, 5]], (t) => mix(4.7, 2.7, smoothstep(t, 0, 0.75)), 22, 36);
  }
  const axis = mosin ? ([1, 0, 0] as V3) : ([0.4, -0.9, 0.1] as V3);
  const q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), new THREE.Vector3(...axis).normalize());
  f.at(k, q, () => {
    const R = mosin ? 8 : 7.3;
    const prof: [number, number][] = [];
    for (let i = 0; i <= 16; i++) {
      const a = -Math.PI / 2 + (Math.PI * i) / 16;
      prof.push([Math.sin(a) * R * 0.94, Math.cos(a) * R]);
    }
    f.turn(hand, [0, 0, 0], [0, 1, 0], prof, 30, 0);
  });
}

/** ZF-pattern glass on claw mounts. The ocular ring is added by weapons.ts. */
function scope(f: Forge, kit: Kit) {
  const Y = SCOPE_AXIS + DROP;
  const body = finish(0x23272c, 0.42, 1, KIND.parkerised);
  const zdir: V3 = [0, 0, -1];
  f.turn(
    body,
    [0, Y, 46],
    zdir,
    [[0, 8.4], [0, 13], [3, 13.6], [22, 13.6], [30, 10.4], [34, 9.4], [150, 9.4], [156, 10.6], [168, 14.4], [196, 14.8], [198, 14.2], [198, 12.4], [190, 12]],
    44,
    0.6,
  );
  // Diopter knurl at the eyepiece.
  f.turn(body, [0, Y, 40], zdir, [[0, 13.5], [0.6, 14.4], [9, 14.4], [9.6, 13.5]], 60, 0.2, { flute: (a) => 1 + 0.012 * Math.sign(Math.sin(a * 30)) });
  // Coated lenses, gently domed.
  f.turn(glass, [0, Y, -147], zdir, [[-1.6, 12.3], [0.4, 9], [1.4, 5], [1.8, 0]], 40, 0);
  f.turn({ ...glass, color: 0x6a4a78 }, [0, Y, 44.5], [0, 0, 1], [[-1.2, 8.6], [0, 6], [0.8, 3], [1, 0]], 32, 0);
  // Turret block and drums.
  f.turn(body, [0, Y, -34], zdir, [[0, 9.2], [1, 11.4], [23, 11.4], [24, 9.2]], 36, 0.5);
  for (const dir of [
    [0, 1, 0],
    [1, 0, 0],
  ] as V3[]) {
    const at: V3 = [dir[0] * 10, Y + dir[1] * 10, -46];
    f.turn(body, at, dir, [[0, 7.4], [3.4, 7.4], [4, 6.6], [5, 6.6]], 28, 0.4);
    f.turn({ ...body, rough: 0.34 }, [at[0] + dir[0] * 5, at[1] + dir[1] * 5, at[2]], dir, [[0, 7.6], [5.4, 7.6], [6.2, 6.8], [6.2, 0]], 48, 0.4, {
      flute: (a, t) => (t < 5.5 ? 1 + 0.03 * Math.sign(Math.sin(a * 20)) : 1),
    });
    f.screw(bright, dark, [at[0] + dir[0] * 11.2, at[1] + dir[1] * 11.2, at[2]], dir, 2.4, 0.3);
    for (let i = 0; i < 12; i++) {
      const a = (i / 12) * Math.PI * 2;
      const c = Math.cos(a) * 7.2,
        s = Math.sin(a) * 7.2;
      f.box({ ...bright, color: 0xe6e0d0 }, dir[1] ? [at[0] + c, at[1] + 3, at[2] + s] : [at[0] + 3, at[1] + c, at[2] + s], dir[1] ? [0.5, 1.6, 0.5] : [1.6, 0.5, 0.5], 0.02);
    }
  }
  // Split rings on claw mounts, front on the receiver ring, rear on the bridge.
  for (const [z, base] of [
    [-62, A + 12],
    [10, A + 12],
  ] as const) {
    f.turn(kit.steel, [0, Y, z + 6], zdir, [[0, 9.3], [0, 11.6], [12, 11.6], [12, 9.3]], 40, 0.5);
    for (const x of [-1, 1]) {
      f.box(kit.steel, [x * 12.6, Y, z], [5, 5.4, 11], 0.8);
      f.screw(bright, dark, [x * 12.6, Y + 2.7, z], [0, 1, 0], 1.7, x);
    }
    f.at([0, 0, z], [0, 0, 0], () =>
      f.prism(kit.steel, rounded([[-8.5, base - 4], [8.5, base - 4], [5.4, base + 3], [6.4, Y - 9], [-6.4, Y - 9], [-5.4, base + 3]], 1.6), 9.6, 0.7),
    );
    f.box(kit.steel, [0, base - 1.4, z], [20, 4.6, 14], 1);
    f.at([-11.5, base - 1, z], [0, 0, 0], () => f.sweep(bright, [[0, 0, 0], [-4, 0, 1], [-6, -1, 7], [-6, -2, 14]], (t) => mix(2, 1.5, t), 10, 12));
  }
}

/** Laced leather cheek pad: the scoped rifle's comb sits higher. */
function cheekPad(f: Forge) {
  const rows: THREE.Vector3[][] = [];
  const N = 30;
  for (let i = 0; i <= 12; i++) {
    const t = i / 12;
    const d = mix(-164, -116, t);
    const s = section(KAR_STOCK, d);
    const bulge = Math.min(1, Math.min(t, 1 - t) * 9);
    s[2] += 8 * bulge;
    rows.push(ring(s, N, 0.4 + 1.8 * bulge).map((p) => p));
  }
  const pad = finish(0x3b2114, 0.5, 0, KIND.leather, 0.5);
  f.grid(pad, rows, { shade: (p) => 0.9 + 0.1 * Math.cos(p.z * 0.5) });
  for (let i = 0; i < 6; i++) {
    const z = 120 + i * 7.4;
    const s = section(KAR_STOCK, -z);
    f.sweep(finish(0x8a6a44, 0.8, 0, KIND.leather, 0.3), [[-5, s[3] - 1.4, z], [0, s[3] - 3, z + 3], [5, s[3] - 1.4, z + 7]], 1, 8, 8);
  }
}

let shared: THREE.MeshStandardMaterial | undefined;
/** Material shared by every rifle, first and third person. */
export function rifleMaterial() {
  return (shared ??= forgeMaterial());
}

function still(m: THREE.Mesh) {
  // First-person parts never reach the world shadow map.
  m.castShadow = m.receiveShadow = false;
  return m;
}

export function dressRifle(root: THREE.Group, bolt: THREE.Group, id: RifleBuild) {
  const kit = KITS[id];
  const down: V3 = [0, -DROP, 0];
  const wood = new Forge();
  wood.at(down, [0, 0, 0], () => {
    stock(wood, id, kit, 48, 5);
    if (id === "karscope") cheekPad(wood);
  });
  const action = new Forge();
  action.at(down, [0, 0, 0], () => {
    barrelled(action, id, kit, true);
    if (id === "karscope") scope(action, kit);
  });
  const lever = new Forge();
  boltBody(lever, id, kit, true);
  const rear = new Forge();
  shroud(rear, id, kit, true);
  root.add(still(wood.mesh(rifleMaterial(), "rifle-stock")), still(action.mesh(rifleMaterial(), "rifle-fittings")));
  bolt.add(still(lever.mesh(rifleMaterial(), "rifle-bolt")));
  const cocking = still(rear.mesh(rifleMaterial(), "rifle-cocking-piece"));
  bolt.add(cocking);
  bolt.userData.shroud = cocking;
}

/** Self-luminous dabs: three points to line up when the light goes. */
export function radiumDot(f: Forge, x: number, y: number, z: number, r: number, strength = 0.34) {
  f.turn({ ...radium, wear: strength }, [x, y, z], [0, 0, 1], [[-0.1, r], [0.12, r * 0.8], [0.18, 0]], 14, 0);
}

let carried: THREE.BufferGeometry | undefined;

/** Full-length rifle for soldiers: butt at the origin, muzzle down -Z. */
export function carriedKar() {
  if (!carried) {
    const f = new Forge(0.3);
    const kit = KITS.kar;
    const k = 1 / 0.72;
    f.at([0, 0, -251 * k], [0, 0, 0], () => {
      stock(f, "kar", kit, 14, 10);
      barrelled(f, "kar", kit, false);
      f.box(kit.small, [0, TOP - 7, -REAR_D], [20, 9, 7], 1);
      f.box(dark, [0, TOP - 4, -FRONT_D], [2.4, 9, 3], 0.2);
      f.at([0, A, BOLT_HOME], [0, 0, 0], () => {
        boltBody(f, "kar", kit, false);
        shroud(f, "kar", kit, false);
      });
    }, [k, k, k]);
    carried = f.geometry();
  }
  const gun = new THREE.Group();
  const m = new THREE.Mesh(carried, rifleMaterial());
  m.castShadow = m.receiveShadow = true;
  m.raycast = () => {};
  gun.add(m);
  return gun;
}

/** Stripper clip and loose rounds share the brass and steel finishes. */
export function cartridge(f: Forge, at: V3, scale = 1) {
  f.turn(brass, at, [0, 0, -1], [[0, 0], [0, 3.6 * scale], [1, 3.6 * scale], [1.6, 3 * scale], [2.2, 3.6 * scale], [22, 3.3 * scale], [25.6, 2.4 * scale], [29, 2.35 * scale]], 16, 0.2);
  f.turn(finish(0xb06a44, 0.3, 1, KIND.steel), [at[0], at[1], at[2] - 29], [0, 0, -1], [[0, 2.2 * scale], [4, 2 * scale], [8, 1.1 * scale], [10, 0]], 14, 0.1);
}

export function stripper(f: Forge) {
  f.box(bright, [0, -4.4, 0], [9, 1, 42], 0.3);
  for (const x of [-1, 1]) f.box(bright, [x * 4.6, -3, 0], [0.8, 3, 42], 0.2);
}

export { supportGlove } from "./hands";
