/**
 * First-person gloves and winter sleeves.
 *
 * Every glove is a smooth union of tapered finger bones, posed joint by joint
 * around the part it holds and then polygonised, so knuckles, webbing and
 * cloth folds are one continuous surface.
 */
import * as THREE from "three";
import { Forge, KIND, cone, finish, forgeMaterial, mix, smin, smoothstep, type V3 } from "./forge";

/** The rifle hangs this far below the frame the poses were drawn in. */
const DROP = 3;

const leather = finish(0x261b15, 0.46, 0, KIND.leather, 0.16);
const palmHide = finish(0x35241a, 0.58, 0, KIND.leather, 0.3);
const stitch = finish(0xa08a62, 0.8, 0, KIND.canvas);
const knit = finish(0x6d6a60, 0.95, 0, KIND.knit);
const wool = finish(0x34382f, 0.93, 0, KIND.wool);
const lining = finish(0x8b8371, 0.96, 0, KIND.fur);
const horn = finish(0x1c1713, 0.3, 0, KIND.steel);
const strap = finish(0x24271f, 0.86, 0, KIND.canvas, 0.3);
const trim = finish(0xffffff, 0.86, 0, KIND.wool);

let shared: THREE.MeshStandardMaterial | undefined;
const armMaterial = () => (shared ??= forgeMaterial());
let trimMat: THREE.MeshStandardMaterial | undefined;
function trimMaterial() {
  if (!trimMat) {
    trimMat = forgeMaterial();
    trimMat.color.set(0x6a6250);
  }
  return trimMat;
}

/** Dye the cuff piping. Pass a team cloth colour, or nothing for neutral. */
export function tintArms(color = 0x6a6250) {
  trimMaterial().color.set(color);
}

type Hand = {
  wrist: V3;
  /** Metacarpal root to fingertip, index first. */
  fingers: V3[][];
  thumb: V3[];
  /** Direction from the wrist toward the elbow. */
  back: V3;
};

const FINGER = [8, 7.7, 6.9, 6];

const add = (a: V3, b: V3, k = 1): V3 => [a[0] + b[0] * k, a[1] + b[1] * k, a[2] + b[2] * k];
const len = (a: V3, b: V3) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
const unit = (a: V3): V3 => {
  const l = Math.hypot(...a) || 1;
  return [a[0] / l, a[1] / l, a[2] / l];
};
const lerp3 = (a: V3, b: V3, t: number): V3 => [mix(a[0], b[0], t), mix(a[1], b[1], t), mix(a[2], b[2], t)];

function glove(f: Forge, h: Hand, cell = 2.5, seams = true) {
  const { wrist, fingers, thumb } = h;
  const back = unit(h.back);
  const cuffEnd = add(wrist, back, 18);
  const mid = fingers.map((g) => lerp3(wrist, g[0]!, 0.56));
  const all = [wrist, cuffEnd, ...fingers.flat(), ...thumb];
  const pad = 20;
  const lo = [0, 1, 2].map((i) => Math.min(...all.map((p) => p[i]!)) - pad) as V3;
  const hi = [0, 1, 2].map((i) => Math.max(...all.map((p) => p[i]!)) + pad) as V3;
  const joints = [...fingers.flatMap((g) => g.slice(1, 3)), ...thumb.slice(1, 2)];
  const digit = (p: V3[], x: number, y: number, z: number, r: number[]) => {
    let d = 1e3;
    for (let i = 1; i < p.length; i++) d = smin(d, cone(x, y, z, p[i - 1]!, p[i]!, r[i - 1]!, r[i]!), 2.2);
    return d;
  };
  const dist = (x: number, y: number, z: number) => {
    let palm = cone(x, y, z, wrist, cuffEnd, 16.5, 18);
    for (let i = 0; i < 4; i++) palm = smin(palm, cone(x, y, z, wrist, fingers[i]![0]!, 14.5, i ? 9.4 : 9.8), 9);
    for (let i = 0; i < 3; i++) palm = smin(palm, cone(x, y, z, mid[i]!, mid[i + 1]!, 11.5, 11.5), 7);
    palm = smin(palm, cone(x, y, z, wrist, thumb[0]!, 13, 12), 10);
    let d = palm;
    for (let i = 0; i < 4; i++) {
      const k = i === 3 ? 0.86 : i === 1 ? 1.03 : 1;
      d = smin(d, digit(fingers[i]!, x, y, z, FINGER.map((r) => r * k)), 3.4);
    }
    d = smin(d, digit(thumb, x, y, z, [11.6, 9.4, 8.2, 7]), 5);
    // Leather bunches at the inside of each joint and over the wrist.
    for (const j of joints) {
      const q = Math.hypot(x - j[0], y - j[1], z - j[2]);
      if (q < 16) d += 0.75 * Math.exp(-((q - 7.5) ** 2) / 3) * Math.sin(q * 2.2);
    }
    const s = (x - wrist[0]) * back[0] + (y - wrist[1]) * back[1] + (z - wrist[2]) * back[2];
    d += 1.1 * Math.exp(-((s - 4) ** 2) / 90) * Math.sin(s * 1.05 + 0.7 * Math.sin(x * 0.22 + y * 0.17));
    d += 1.3 * Math.exp(-((s - 11) ** 2) / 5);
    return Math.max(d, s - 17);
  };
  // The palm faces whatever the fingers close around.
  const tips = fingers.map((g) => g[g.length - 1]!).reduce((a, b) => add(a, b, 0.25), [0, 0, 0] as V3);
  const roots = fingers.map((g) => g[0]!).reduce((a, b) => add(a, b, 0.25), [0, 0, 0] as V3);
  const inward = unit([tips[0] - roots[0], tips[1] - roots[1], tips[2] - roots[2]]);
  f.field(dist, lo, hi, cell, (x, y, z, n) => {
    const s = (x - wrist[0]) * back[0] + (y - wrist[1]) * back[1] + (z - wrist[2]) * back[2];
    const inside = n.x * inward[0] + n.y * inward[1] + n.z * inward[2];
    let shade = 1;
    // Seams between fingers and creases at the knuckles read darker.
    for (const j of joints) {
      const q = Math.hypot(x - j[0], y - j[1], z - j[2]);
      if (q < 13) shade *= 1 - 0.3 * Math.exp(-((q - 8) ** 2) / 5);
    }
    let near = 1e3,
      next = 1e3;
    for (const g of fingers) {
      const d = digit(g, x, y, z, FINGER);
      if (d < near) (next = near), (near = d);
      else if (d < next) next = d;
    }
    shade *= 1 - 0.55 * Math.exp(-(((next - near) / 2.6) ** 2)) * smoothstep(8 - near, 0, 6);
    if (Math.abs(s - 11) < 2) return [strap, 0.8];
    return [inside > 0.35 && s < 6 ? palmHide : leather, shade];
  });
  if (!seams) return;
  // Three stitched ribs down the back of the hand.
  for (let i = 0; i < 3; i++) {
    const a = lerp3(wrist, fingers[i]![0]!, 0.4),
      b = lerp3(wrist, fingers[i]![0]!, 0.94);
    const pts: V3[] = [];
    const out: V3 = [-inward[0], -inward[1], -inward[2]];
    for (let k = 0; k <= 6; k++) {
      const p = lerp3(lerp3(a, b, k / 6), lerp3(lerp3(wrist, fingers[i + 1]![0]!, 0.4), lerp3(wrist, fingers[i + 1]![0]!, 0.94), k / 6), 0.5);
      let t = 4;
      for (let n = 0; n < 14; n++) t += dist(...add(p, out, t)) * -0.8;
      pts.push(add(p, out, t - 0.1));
    }
    if (pts.every((p) => len(p, a) < 60)) f.sweep(leather, pts, 1.15, 8, 16);
    if (pts.every((p) => len(p, a) < 60))
      for (let k = 0; k < 9; k++) {
        const t = (k + 0.5) / 9;
        const q = Math.min(5, Math.floor(t * 6));
        const p = lerp3(pts[q]!, pts[q + 1]!, t * 6 - q);
        const e = add(p, unit([pts[6]![0] - pts[0]![0], pts[6]![1] - pts[0]![1], pts[6]![2] - pts[0]![2]]), 1.7);
        f.rod(stitch, add(p, out, 1), add(e, out, 1), 0.36, 6, 0.1);
      }
  }
}

/** Knit cuff, turned-back coat sleeve and heavy cloth from wrist to elbow. */
function sleeve(f: Forge, piping: Forge | null, from: V3, to: V3, r0: number, r1: number, cell = 4) {
  const L = len(from, to);
  const q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), new THREE.Vector3(...unit([to[0] - from[0], to[1] - from[1], to[2] - from[2]])));
  f.at(from, q, () => {
    // Ribbed cuff drawn over the glove's hem.
    f.turn(knit, [0, -19, 0], [0, 1, 0], [[0, r0 - 9.4], [0.5, r0 - 7.2], [3, r0 - 5.6], [9, r0 - 5.2], [20, r0 - 6], [34, r0 - 7]], 96, 0.3, {
      flute: (a, t) => 1 + 0.03 * Math.cos(a * 30) + 0.02 * Math.sin(a * 2 + t * 0.2),
    });
    const R = Math.max(r0, r1) + 14;
    const radius = (x: number, y: number, z: number) => {
      const t = y / L;
      const a = Math.atan2(x, z);
      let r = mix(r0, r1, smoothstep(t, -0.35, 0.9)) + 3 * Math.sin(Math.PI * Math.min(1, t * 1.1));
      // Broad cloth: rounded swells with pinched valleys, wrapping part way round.
      const amp = 2 + 4 * smoothstep(t, 0.34, 0.95) + 1.6 * Math.exp(-(((t - 0.27) / 0.09) ** 2));
      const wander = Math.sin(y * 0.043 + 1.3 * Math.sin(a * 2 + 0.6)) + 0.6 * Math.sin(y * 0.091 - a * 1.7);
      const w = y * 0.082 + 1.5 * Math.sin(a + 0.8) + 0.55 * wander;
      r += amp * (Math.abs(Math.sin(w)) ** 0.8 - 0.62) * (0.5 + 0.5 * Math.sin(a + y * 0.027 + 2 + wander * 0.5));
      const w2 = y * 0.057 - 2.1 * Math.sin(a - 1.2) + 0.4 * wander;
      r += amp * 0.8 * (Math.abs(Math.sin(w2)) - 0.6) * (0.5 + 0.5 * Math.cos(a - y * 0.019));
      r += 1.4 * Math.sin(y * 0.024 + a * 1.0) + 0.5 * wander;
      return r;
    };
    const turn = 34; // depth of the turned-back cuff
    f.field(
      (x, y, z) => {
        const rho = Math.hypot(x, z);
        let r = radius(x, y, z);
        r -= 5 * (1 - smoothstep(y, turn - 4, turn + 2));
        return Math.max(rho - r, turn - 8 - y, y - L);
      },
      [-R, turn - 12, -R],
      [R, L + 4, R],
      cell,
      (x, y, z, n) => {
        const rho = Math.hypot(x, z);
        const low = smoothstep(rho - mix(r0, r1, y / L), -3.4, 3.4);
        const seam = Math.exp(-(((y - turn - 0.5) / 1.4) ** 2)) * 0.5;
        return [wool, (0.42 + 0.72 * low) * (1 - seam) * (0.9 + 0.1 * n.y)];
      },
    );
    // Turned-back cuff: rolled lip, fleece showing inside.
    const wave = (a: number, y: number) => 0.8 * Math.sin(a * 3 + 1) + 0.6 * Math.sin(a * 2 - y * 0.09);
    const lap: [number, number][] = [
      [turn + 1.4, r0 + 1], [turn + 1.2, r0 + 4.6], [turn - 0.4, r0 + 5.6], [turn - 8, r0 + 5.5], [8, r0 + 5], [6.6, r0 + 4.1], [5, r0 + 4.7], [1.8, r0 + 4.9], [0.2, r0 + 3.8], [0, r0 + 2.2], [0.8, r0 + 0.6], [3, r0 - 0.6], [10, r0 - 1.4], [20, r0 - 4],
    ];
    const ringOf = ([y, r]: [number, number]) =>
      Array.from({ length: 56 }, (_, i) => {
        const a = (-Math.PI * 2 * i) / 56;
        const k = r + wave(a, y);
        return new THREE.Vector3(Math.sin(a) * k, y, Math.cos(a) * k);
      });
    f.grid((row) => (row > 9 ? lining : wool), lap.map(ringOf), { shade: (p) => (Math.abs(p.y - 6.6) < 0.7 ? 0.6 : p.y < 1 ? 0.85 : 1.06) });
    // Tab and horn button.
    f.at([0, 20, 0], [0, 0.9, 0], () => {
      f.box(wool, [0, 0, r0 + 5.2], [30, 13, 2.4], 1);
      f.turn(horn, [9, 0, r0 + 6.2], [0, 0, 1], [[0, 5], [1.2, 5], [1.7, 4], [1.2, 3], [1.2, 0]], 22, 0.4);
      for (const x of [-1, 1]) f.ball(stitch, [9 + x, 0, r0 + 7.5], 0.6, 8);
    });
    if (piping)
      piping.at(from, q, () =>
        piping.grid(trim, ([[turn - 3, r0 + 4.6], [turn - 3.4, r0 + 6.3], [turn - 4.8, r0 + 6.8], [turn - 6.2, r0 + 6.3], [turn - 6.6, r0 + 4.6]] as [number, number][]).map(ringOf)),
      );
  });
}

// --- Poses, in the rifle's own axes (mm) ----------------------------------

const SUPPORT: Hand = {
  wrist: [-37, -35, -156],
  back: [-0.62, -0.6, 0.5],
  fingers: [
    [[11, -11.5, -212], [23.4, -1, -215], [24, 15, -214], [18.6, 28, -212]],
    [[12, -12.5, -197], [24.6, -2, -199], [25, 15, -198], [19.6, 29.5, -197]],
    [[11, -12.5, -182], [24.6, -3, -183], [25.2, 13, -182.4], [20, 27, -182]],
    [[8, -12, -168], [22.6, -5, -168], [24.4, 9, -168], [20, 22, -168.6]],
  ],
  thumb: [[-27, -19, -178], [-27.4, -1, -198], [-24.6, 13, -213], [-21.4, 22, -227]],
};

const GRIP: Hand = {
  wrist: [27, -19, 129],
  back: [0.36, -0.62, 0.7],
  fingers: [
    [[23, -10, 76], [23.5, -13, 52], [15, -20, 36], [4, -25, 28]],
    [[23.5, -24, 80], [15.5, -44, 70], [-4, -48, 66], [-20, -36, 67]],
    [[21.5, -36, 87], [9, -52, 80], [-9, -52, 77], [-20.5, -40, 79]],
    [[17.5, -45, 95], [4, -57, 91], [-11, -54, 89], [-19.5, -44, 91]],
  ],
  thumb: [[18, 1, 112], [7, 11.5, 94], [-10, 11, 81], [-21, 1, 71]],
};

/** Around the bolt knob, knob at the origin. */
const BOLT: Hand = {
  wrist: [35, -33, 52],
  back: [0.14, -0.68, 0.72],
  fingers: [
    [[25, 2, 12], [17, 12, -9], [2, 12.5, -16.5], [-9, 6, -13]],
    [[27, -9, 7], [19, -2, -14], [3, -1, -18.5], [-9, -5, -14]],
    [[26.5, -20, 7], [20, -17, -12], [6, -16, -17], [-4.5, -16, -11]],
    [[23, -30, 11], [18, -31, -5], [8, -30, -11], [0, -27, -6]],
  ],
  thumb: [[22, -5, 36], [9, 6, 26], [-4, 7.5, 16.5], [-12, 3, 8]],
};

/** Closed around an upright handle through the origin. */
const FIST: Hand = {
  wrist: [22, -15, 51],
  back: [-0.1, -0.78, 0.6],
  fingers: [
    [[22, 21, 9], [17.5, 23, -14], [0, 23, -20.5], [-15.5, 20, -11]],
    [[23.5, 7, 9], [18.5, 8, -15], [0, 8, -21], [-16, 6, -11]],
    [[22.5, -7, 11], [18, -7, -13], [0, -7, -20.5], [-15.5, -8, -10]],
    [[19.5, -20, 15], [16, -21, -8], [1, -21, -18], [-13, -20.5, -9]],
  ],
  thumb: [[17, 17, 31], [3, 29, 21], [-12, 29, 9], [-19, 23, -3]],
};

/** Wrapped round a grenade the width of a soup can. */
const CAN: Hand = {
  wrist: [37, -20, 60],
  back: [-0.1, -0.78, 0.6],
  fingers: [
    [[36, 20, 15], [31, 22, -20], [7, 22, -37], [-15, 19, -33]],
    [[37.5, 6, 15], [32, 7, -21], [7, 7, -38], [-16, 5, -33]],
    [[36.5, -8, 17], [31, -8, -19], [7, -8, -37], [-15, -9, -32]],
    [[33, -21, 21], [29, -22, -13], [8, -22, -33], [-11, -21.5, -30]],
  ],
  thumb: [[28, 12, 41], [6, 24, 38], [-16, 26, 31], [-30, 21, 17]],
};

/** Let go: the fingers thrown open after the grenade. */
const OPEN: Hand = {
  wrist: CAN.wrist,
  back: CAN.back,
  fingers: [
    [[36, 20, 15], [36, 30, -18], [30, 36, -42], [22, 37, -60]],
    [[37.5, 6, 15], [39, 12, -22], [33, 15, -50], [23, 14, -70]],
    [[36.5, -8, 17], [39, -7, -19], [33, -7, -46], [24, -8, -64]],
    [[33, -21, 21], [35, -25, -8], [31, -28, -28], [24, -30, -43]],
  ],
  thumb: [[28, 12, 41], [12, 30, 36], [-2, 41, 24], [-12, 47, 10]],
};

/** One glove closed on a full-size rifle, coarse enough for a soldier at three metres. */
export function soldierHand(f: Forge, side: "left" | "right", cell = 5) {
  glove(f, side === "left" ? SUPPORT : GRIP, cell, false);
}
/** Glove wrists in the rifle's frame, for posing a soldier's sleeves. */
export const SOLDIER_WRIST = { left: SUPPORT.wrist, right: GRIP.wrist };

export type HandPose = "grip" | "bolt" | "fist" | "can" | "open";
export const WRIST: Record<HandPose, V3> = { grip: [GRIP.wrist[0], GRIP.wrist[1] - DROP, GRIP.wrist[2]], bolt: BOLT.wrist, fist: FIST.wrist, can: CAN.wrist, open: OPEN.wrist };

const bake = (m: THREE.Mesh) => {
  m.castShadow = m.receiveShadow = false;
  m.raycast = () => {};
  return m;
};

/** Left hand and forearm, fixed to the fore-end so it rides recoil and reloads. */
export function supportGlove() {
  const f = new Forge(),
    p = new Forge();
  const y = -DROP;
  f.at([0, y, 0], [0, 0, 0], () => glove(f, SUPPORT));
  const start = add(SUPPORT.wrist, unit(SUPPORT.back), 25);
  sleeve(f, p, [start[0], start[1] + y, start[2]], [-318, -268 + y, 74], 33, 66);
  const mesh = bake(f.mesh(armMaterial(), "support-arm"));
  mesh.add(bake(p.mesh(trimMaterial(), "support-trim")));
  mesh.visible = false;
  return mesh;
}

const gloves = new Map<HandPose, THREE.BufferGeometry>();
/** Right-hand glove for a pose, wrist joint at the origin. */
export function gloveGeometry(pose: HandPose) {
  let g = gloves.get(pose);
  if (!g) {
    const f = new Forge();
    const hand = pose === "grip" ? GRIP : pose === "bolt" ? BOLT : pose === "can" ? CAN : pose === "open" ? OPEN : FIST;
    f.at([-hand.wrist[0], -hand.wrist[1], -hand.wrist[2]], [0, 0, 0], () => glove(f, hand));
    gloves.set(pose, (g = f.geometry()));
  }
  return g;
}

/** Forearm centred on its midpoint, +Y toward the wrist, `L` mm long. */
export function forearmMesh(L: number) {
  const f = new Forge(),
    p = new Forge();
  sleeve(f, p, [0, L / 2 - 24, 0], [0, -L / 2 - 14, 0], 33, 60);
  const m = bake(f.mesh(armMaterial(), "forearm"));
  m.add(bake(p.mesh(trimMaterial(), "forearm-trim")));
  return m;
}

export function upperArmMesh(L: number) {
  const f = new Forge();
  const rows: THREE.Vector3[][] = [];
  for (let i = 0; i <= 26; i++) {
    const y = mix(-L / 2 - 30, L / 2 + 34, i / 26);
    rows.push(
      Array.from({ length: 28 }, (_, k) => {
        const a = (Math.PI * 2 * k) / 28;
        const end = Math.min(1, Math.min(i, 26 - i) / 4);
        const r = (64 + 3 * (Math.abs(Math.sin(y * 0.1 + 1.2 * Math.sin(a))) - 0.5)) * Math.sqrt(1 - (1 - end) ** 2 * 0.96);
        return new THREE.Vector3(Math.sin(a) * r, y, Math.cos(a) * r);
      }),
    );
  }
  f.grid(wool, rows, { capA: true, capB: true });
  return bake(f.mesh(armMaterial(), "upper-arm"));
}

export { armMaterial };
