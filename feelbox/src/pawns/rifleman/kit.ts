import * as THREE from "three";
import { Forge, KIND, finish, mix, rounded, smoothstep, type Finish, type V3 } from "../../forge";
import { SOLDIER_WRIST, soldierHands } from "../../hands";
import type { Appearance } from "../../look";
import { PALETTES, black, brass, felt, fleece, iron, leather, leatherDark, rubber, type Palette } from "./palette";

/**
 * The rifle is modelled at 0.72 scale. `CARRY` puts a full-size one in the
 * right shoulder pocket with the muzzle converging on the line of sight.
 */
export const RIFLE_SCALE = 1 / 0.72;
export const CARRY = { x: 0.128, y: 0.314, z: -0.092, yaw: 0.115, pitch: 0.012 };
const BUTT = 251;

/** Rifle frame (mm at 0.72) to the torso frame (mm). */
export function carried(p: V3): V3 {
  const v = new THREE.Vector3(p[0], p[1], p[2] - BUTT).multiplyScalar(RIFLE_SCALE);
  v.applyEuler(new THREE.Euler(CARRY.pitch, CARRY.yaw, 0, "YXZ"));
  return [v.x + CARRY.x * 1000, v.y + CARRY.y * 1000, v.z + CARRY.z * 1000];
}

type Cut = { long: boolean; plate: boolean; vest: boolean; quilt: boolean; cloth: Finish; sleeve: Finish; wide: number };

function cut(look: Appearance, c: Palette): Cut {
  const long = look.shirt === "parka",
    plate = look.shirt === "plate",
    vest = look.shirt === "vest",
    quilt = look.shirt === "tee";
  return {
    long,
    plate,
    vest,
    quilt,
    cloth: vest ? finish(0x5a4632, 0.7, 0, KIND.leather, 0.4) : quilt ? { ...c.coat, kind: KIND.canvas } : c.coat,
    sleeve: vest ? c.knit : quilt ? { ...c.coat, kind: KIND.canvas } : c.coat,
    wide: long ? 9 : quilt ? 5 : 0,
  };
}

const hash = (n: number) => {
  const s = Math.sin(n * 127.1) * 43758.5453;
  return s - Math.floor(s);
};

/** Three-cell leather ammunition pouch, front face toward -Z. */
function ammoPouch(f: Forge, x: number, y: number, z: number, yaw: number) {
  f.at([x, y, z], [0, yaw, 0], () => {
    for (let i = -1; i <= 1; i++) {
      f.box(leather, [i * 29, 0, 0], [27, 66, 32], 4);
      f.box(leather, [i * 29, 19, -3], [28.5, 34, 33], 5);
      f.box(leatherDark, [i * 29, -4, -20], [8, 40, 2.4], 0.8);
      f.turn(brass, [i * 29, -12, -20.5], [0, 0, -1], [[0, 3.4], [1.6, 3], [2, 0]], 8, 0.3);
    }
  });
}

export function uniform(look: Appearance, dye: number, accent: number, c: Palette = PALETTES.ember) {
  void dye;
  void accent;
  const f = new Forge(0.45);
  const k = cut(look, c);
  const { cloth, wide, quilt, long } = k;

  // Torso. The waist is drawn in by the belt; cloth breaks above and below it.
  const folds = (p: THREE.Vector3, a: number) => {
    const y = p.y,
      s = Math.sin(a),
      co = Math.cos(a);
    let push = wide,
      shade = 1;
    if (quilt) {
      const q = Math.abs(Math.cos(a * 6));
      push += 7 * Math.pow(q, 0.55) - 4;
      shade *= 0.62 + 0.42 * Math.min(1, q * 2.2);
    } else {
      const near = Math.exp(-(((y + 150) / 62) ** 2));
      const w1 = a * 7 + 0.9 * Math.sin(y * 0.016 + a * 2) + y * 0.004;
      const v = Math.abs(Math.sin(w1));
      push += (v - 0.6) * (4 + 11 * near);
      shade *= 1 - 0.32 * near * (1 - smoothstep(v, 0, 0.5));
      const w2 = y * 0.052 + 2.4 * Math.sin(a * 1.0 + 0.6) + 0.7 * Math.sin(a * 3);
      const h = Math.abs(Math.sin(w2));
      const amp = 5.5 * smoothstep(y, -120, 40) * (1 - smoothstep(y, 150, 215));
      push += (h - 0.6) * amp;
      shade *= 1 - 0.26 * (1 - smoothstep(h, 0, 0.45)) * Math.min(1, amp / 5);
    }
    if (y < -200) {
      // Skirt drapes in soft pleats and opens at the front.
      const v = Math.abs(Math.sin(a * 6 + 0.5));
      push += (v - 0.5) * 16 * smoothstep(-y, 200, 330);
      shade *= 1 - 0.34 * (1 - smoothstep(v, 0, 0.45)) * smoothstep(-y, 200, 300);
      const gap = Math.exp(-((a / 0.16) ** 2)) + Math.exp(-(((Math.abs(a) - Math.PI * 2) / 0.16) ** 2));
      shade *= 1 - 0.6 * gap;
    }
    p.x += s * push;
    p.z -= co * push * 0.86;
    return shade;
  };
  f.tubeY(
    cloth,
    [
      [-352, 214, 176],
      [-344, 222, 182],
      [-300, 214, 172],
      [-250, 194, 150],
      [-208, 166, 121],
      [-186, 164, 118],
      [-160, 168, 121],
      [-90, 172, 126],
      [-20, 178, 131],
      [60, 188, 137, -2],
      [130, 199, 138, -4],
      [185, 206, 130, -2],
      [222, 192, 112, 2],
      [248, 150, 94, 4],
      [272, 92, 78, 0],
      [282, 78, 70, -4],
    ],
    46,
    54,
    folds,
  );
  // Placket and horn buttons.
  if (!k.plate) {
    f.sweep({ ...cloth, wear: 0.3 }, [[16, 236, -98], [14, 190, -136], [12, 90, -147 - wide], [11, -20, -141 - wide], [11, -150, -128 - wide], [14, -250, -162 - wide], [16, -340, -192 - wide]], () => [5, 24], 6, 16, {
      up: [0, 0, 1],
      square: 3,
    });
    for (let i = 0; i < 5; i++) f.turn(black, [16, 150 - i * 62, -146 - wide - (i > 3 ? 0 : 3)], [0, 0, -1], [[0, 7], [3, 7], [4, 4.6], [3, 3], [3, 0]], 10, 0.6);
  }
  if (k.vest) {
    // Sheepskin turned in: fleece shows at every edge.
    f.sweep(fleece, [[22, 240, -100], [20, 160, -146], [16, 20, -150], [18, -150, -136], [24, -340, -194]], 13, 8, 16);
    f.tubeY(fleece, [[-366, 212, 172], [-354, 232, 192], [-334, 224, 184]], 26, 4, folds, [false, false]);
    for (const d of [-1, 1]) f.torus(fleece, [d * 197, 158, -4], [1, d * 0.42, 0], 74, 15, 20, 7);
  }

  // Shoulder pads under the straps, epaulettes in team cloth with a glow bar.
  for (const d of [-1, 1]) {
    f.at([d * 150, 238, 0], [0, 0, -d * 0.33], () => {
      f.box(c.dye, [0, 2, 0], [104, 10, 52], 3);
      f.box(c.glow, [d * 16, 7.6, 0], [12, 2.4, 47], 0.6);
      f.turn(brass, [-d * 38, 7, 0], [0, 1, 0], [[0, 6], [3, 5], [3.6, 0]], 10, 0.6);
    });
  }

  // Collar turned up around a wool scarf in the side's colour.
  f.tubeY(
    k.vest ? fleece : { ...c.coatDark },
    [
      [238, 122, 104, -2],
      [262, 112, 98, -6],
      [300, 104, 96, -10],
      [324, 108, 101, -12],
      [328, 102, 95, -12],
      [318, 94, 88, -12],
      [280, 88, 82, -12],
    ],
    28,
    14,
    (p, a) => {
      const open = Math.exp(-((Math.min(Math.abs(a), Math.abs(a + 2 * Math.PI)) / 0.42) ** 2));
      p.y -= open * 66 * smoothstep(p.y, 250, 320);
      p.z -= open * 14;
      return 0.86 + 0.14 * Math.cos(a * 3);
    },
    [false, false],
  );
  scarf(f, c, look.accessory === "scarf");
  if (long) {
    // Deep fur-lined hood thrown back over the pack straps.
    f.tubeY(c.coat, [[150, 60, 30, 128], [190, 128, 66, 112], [238, 150, 78, 92], [282, 128, 66, 74], [306, 96, 48, 62]], 24, 14, (p, a) => 0.8 + 0.2 * Math.cos(a * 4 + p.y * 0.03));
    f.sweep(fleece, [[-112, 268, 18], [-134, 292, 64], [-92, 312, 112], [0, 318, 132], [92, 312, 112], [134, 292, 64], [112, 268, 18]], (t) => 17 + 4 * Math.sin(t * 40), 9, 30);
  }

  if (k.plate) {
    // Trench armour: a breastplate and three hanging lames on canvas straps.
    const steel = finish(0x5d6166, 0.44, 0.9, KIND.parkerised, 0.4);
    const shell = (y0: number, y1: number, w: number, z: number, bow: number) => {
      const rows: THREE.Vector3[][] = [];
      for (let r = 0; r <= 7; r++) {
        const t = r / 7,
          y = mix(y0, y1, t);
        const edge = Math.sin(Math.PI * Math.min(1, Math.max(0, t)));
        rows.push(
          Array.from({ length: 13 }, (_, i) => {
            const u = i / 6 - 1;
            const x = u * w * (1 - 0.14 * smoothstep(t, 0.7, 1) * (y1 > 100 ? 1.6 : 0));
            return new THREE.Vector3(x, y, z - bow * (1 - u * u) - 5 * edge * (1 - u ** 8));
          }),
        );
      }
      f.grid(steel, rows.reverse(), { loop: false });
      f.sweep({ ...steel, wear: 0.9 }, [rows[0]![0]!, ...rows[0]!.slice(3, 10), rows[0]![12]!].map((p) => [p.x, p.y, p.z] as V3), 3, 6, 14);
      f.sweep({ ...steel, wear: 0.9 }, [rows[7]![0]!, ...rows[7]!.slice(3, 10), rows[7]![12]!].map((p) => [p.x, p.y, p.z] as V3), 3, 6, 14);
    };
    shell(-12, 200, 142, -124, 46);
    for (let i = 0; i < 3; i++) shell(-76 - i * 50, -14 - i * 50, 136 - i * 5, -128 + i * 2, 38 - i * 2);
    for (const d of [-1, 1]) {
      f.sweep(c.canvas, [[d * 96, 186, -146], [d * 112, 250, -78], [d * 112, 258, 10], [d * 100, 212, 100]], () => [4, 20], 6, 14, { up: [0, 1, 0.2], square: 4 });
      for (const y of [168, 18]) f.turn(brass, [d * 104, y, -148], [0, 0, -1], [[0, 7], [3, 6], [5, 0]], 10, 0.6);
    }
    f.box(c.dye, [0, 128, -177], [92, 34, 5], 1);
    f.box(c.glow, [0, 128, -180.6], [84, 9, 3], 0.6);
  }

  // Leather Y-straps, belt and pouches.
  const front = k.plate ? -178 : -150 - wide;
  for (const d of [-1, 1]) {
    f.sweep(leather, [[d * 88, -188, front + 26], [d * 92, -90, front + 8], [d * 104, 60, front + 2], [d * 116, 170, front + 20], [d * 122, 244, -58], [d * 116, 254, 20], [d * 90, 196, 112], [d * 46, 60, 138]], () => [3.6, 15], 6, 34, {
      up: [0, 0, -1],
      square: 4,
    });
    f.box(brass, [d * 99, 18, front - 3], [36, 27, 5], 1.4);
    f.box(leatherDark, [d * 99, 18, front - 5.6], [23, 15, 4], 1);
  }
  f.tubeY(
    { ...leather, wear: 0.4 },
    [[-214, 178, 133], [-212, 184, 139], [-170, 184, 139], [-168, 178, 133]],
    32,
    3,
    (p, a) => {
      p.x += Math.sin(a) * wide * 0.8;
      p.z -= Math.cos(a) * wide * 0.8;
    },
    [false, false],
  );
  const by = -140 - wide * 0.8;
  f.box(brass, [0, -191, by - 5], [54, 45, 7], 3);
  f.box({ ...brass, wear: 0.9 }, [0, -191, by - 8.6], [44, 35, 3], 1.4);
  f.turn({ ...brass, wear: 0.9 }, [0, -191, by - 10], [0, 0, -1], [[0, 11], [2.4, 9], [3, 0]], 14, 0.6);
  for (const d of [-1, 1]) ammoPouch(f, d * 93, -178, -136 - wide * 0.7, -d * 0.42);
  // Water bottle, bread bag and spade on the back of the belt.
  f.turn({ ...felt, color: 0x4f4a3e }, [128, -286, 92], [0, 1, 0], [[0, 0], [0, 30], [8, 46], [74, 48], [88, 34], [92, 14]], 16, 4);
  f.turn(leatherDark, [128, -194, 92], [0, 1, 0], [[0, 13], [18, 12], [19, 0]], 12, 1.4);
  f.box(leather, [128, -240, 92], [100, 9, 100], 2);
  f.box(c.canvas, [-104, -258, 118], [138, 124, 50], 9);
  f.box({ ...c.canvas, wear: 0.4 }, [-104, -232, 124], [142, 78, 54], 8);
  for (const x of [-142, -66]) f.box(leather, [x, -250, 153], [12, 56, 3], 1);

  pack(f, c);
  return f;
}

/** Heavy wool scarf. The accessory is a bigger wrap with loose tails. */
function scarf(f: Forge, c: Palette, big: boolean) {
  const grow = big ? 13 : 3;
  for (let i = 0; i < 2; i++) {
    const y = 298 + i * 26;
    const path: V3[] = [];
    for (let k = 0; k < 12; k++) {
      const a = (k / 12) * Math.PI * 2 + i;
      path.push([Math.sin(a) * (80 + grow), y + 9 * Math.cos(a + i) - 16 * Math.max(0, Math.cos(a)), -20 - Math.cos(a) * (78 + grow)]);
    }
    f.sweep(c.dye, path, (t) => [15 + 3 * Math.sin(t * 38 + i), 21 + 3 * Math.sin(t * 27)], 10, 40, {
      loop: true,
      up: [0, 1, 0],
      shade: (p) => 0.72 + 0.28 * Math.abs(Math.sin(p.x * 0.08 + p.y * 0.12)),
    });
  }
  // Knot and one short tail tucked over the coat front.
  f.ball(c.dye, [-34, 262, -122], [25, 21, 17], 12);
  f.sweep(c.dye, [[-34, 262, -128], [-52, 210, -158], [-56, big ? 130 : 160, -164], [-60, big ? 40 : 128, -160]], (t) => [6 + 2 * Math.sin(t * 9), mix(19, 30, t)], 8, 14, { up: [0, 0, 1] });
  if (big) f.sweep(c.dye, [[30, 280, 92], [60, 220, 150], [74, 120, 172], [80, 30, 178]], (t) => [7, mix(20, 32, t)], 8, 14, { up: [0, 0, 1] });
}

function pack(f: Forge, c: Palette) {
  const top = { ...c.canvas, wear: 0.4 };
  // Rucksack with a flap, side pocket, straps and a rolled blanket.
  f.tubeY(c.canvas, [[-138, 90, 34, 174], [-132, 122, 50, 176], [-60, 132, 58, 180], [60, 126, 54, 178], [128, 116, 48, 172], [150, 100, 38, 168]], 26, 14, (p, a) => {
    const s = Math.sin(a),
      k = Math.cos(a);
    // Square the oval off into a sack.
    p.x = 178 * Math.sign(s) * Math.min(0.72, Math.abs(s) ** 0.6 * 0.76) * (1 - 0.1 * smoothstep(p.y, 40, 150));
    p.z += -k * 4 + 3 * Math.sin(p.y * 0.09 + a * 4);
    return 0.84 + 0.16 * Math.sin(p.y * 0.09 + a * 4);
  });
  f.at([0, 88, 186], [-0.1, 0, 0], () => f.box(top, [0, 0, 4], [246, 128, 98], 13));
  // The team panel: the largest splash of colour, seen from behind.
  f.box(c.dye, [0, 84, 239], [168, 62, 6], 2);
  f.box(c.glow, [0, 84, 243.4], [150, 15, 3.4], 1);
  for (const x of [-76, 76]) {
    f.box(leather, [x, 12, 239], [17, 158, 5], 1.4);
    f.box(brass, [x, 0, 243], [25, 20, 5], 1.4);
  }
  f.box(top, [0, -74, 236], [150, 76, 34], 8);
  f.box(leather, [0, -76, 255], [14, 50, 3], 1);
  // Blanket roll.
  const roll = finish(c === PALETTES.stone ? 0x8a94a0 : 0x77654c, 0.97, 0, KIND.wool);
  f.sweep(roll, [[-150, 118, 150], [-152, 178, 162], [-96, 204, 166], [0, 208, 168], [96, 204, 166], [152, 178, 162], [150, 118, 150]], (t) => 37 + 2.4 * Math.sin(t * 60), 12, 44, {
    shade: (p) => 0.86 + 0.14 * Math.sin(p.x * 0.2),
  });
  for (const x of [-84, 84]) f.torus(leather, [x, 203, 167], [1, 0, 0], 39, 4, 18, 6);
}

type Limb = { a: V3; b: V3; r0: number; r1: number; m: Finish; fold: number; seed: number; quilt?: boolean; end?: number };

/** Sleeve or trouser section with compression folds that never repeat exactly. */
function limb(f: Forge, { a, b, r0, r1, m, fold, seed, quilt, end = 1 }: Limb, segs = 20, rows = 24) {
  const dir = new THREE.Vector3(b[0] - a[0], b[1] - a[1], b[2] - a[2]);
  const L = dir.length();
  const q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir.normalize());
  f.at(a, q, () => {
    f.tubeY(
      m,
      [[-r0 * 0.5, r0 * 0.56, r0 * 0.56], [-r0 * 0.2, r0 * 0.84, r0 * 0.84], [L * 0.14, r0, r0], [L * 0.5, mix(r0, r1, 0.45), mix(r0, r1, 0.45)], [L * 0.86, r1 * 1.04, r1 * 1.04], [L, r1 * end, r1 * end]],
      segs,
      rows,
      (p, an) => {
        const t = p.y / L;
        let push: number, shade: number;
        if (quilt) {
          const v = Math.abs(Math.cos(p.y * 0.062));
          push = 5 * Math.pow(v, 0.55) - 3;
          shade = 0.62 + 0.42 * Math.min(1, v * 2.2);
        } else {
          const crush = 0.35 + 0.65 * smoothstep(Math.abs(t - 0.42), 0.12, 0.5);
          const w = p.y * 0.05 + 1.7 * Math.sin(an + seed) + 0.8 * Math.sin(an * 2 + seed * 3 + p.y * 0.012);
          const v = Math.abs(Math.sin(w));
          const part = 0.45 + 0.55 * Math.sin(an * 1 + p.y * 0.017 + seed * 5);
          push = (v - 0.6) * fold * crush * (0.4 + part);
          shade = 1 - 0.42 * (1 - smoothstep(v, 0, 0.42)) * crush * smoothstep(part, -0.1, 0.5);
        }
        const l = Math.hypot(p.x, p.z) || 1;
        p.x += (p.x / l) * push;
        p.z += (p.z / l) * push;
        return shade;
      },
    );
  });
  return { L, q };
}

/** Elbow for a two-bone arm, bent toward `pole`. */
function bend(s: V3, w: V3, la: number, lb: number, pole: V3): V3 {
  const S = new THREE.Vector3(...s),
    W = new THREE.Vector3(...w);
  const d = W.clone().sub(S);
  const D = Math.min(d.length(), la + lb - 1);
  d.normalize();
  const k = (la * la - lb * lb + D * D) / (2 * D);
  const h = Math.sqrt(Math.max(0, la * la - k * k));
  const p = new THREE.Vector3(...pole);
  p.addScaledVector(d, -p.dot(d)).normalize();
  const e = S.addScaledVector(d, k).addScaledVector(p, h);
  return [e.x, e.y, e.z];
}

export function sleeves(look: Appearance, dye: number, accent: number, c: Palette = PALETTES.ember) {
  void dye;
  void accent;
  const f = new Forge(0.45);
  const { sleeve, wide, quilt, vest } = cut(look, c);
  const cuff = vest ? c.knit : c.coatDark;
  for (const d of [1, -1]) {
    // Soldiers face -Z, so the firing hand is on +X.
    const right = d > 0;
    const shoulder: V3 = [d * 196, 184, 2];
    const wrist = carried(right ? SOLDIER_WRIST.right : [SOLDIER_WRIST.left[0], SOLDIER_WRIST.left[1], SOLDIER_WRIST.left[2] + 62]);
    const elbow = bend(shoulder, wrist, right ? 262 : 312, right ? 238 : 296, right ? [0.8, -0.62, 0.1] : [-0.66, -0.75, 0]);
    const w = wide * 0.5;
    limb(f, { a: shoulder, b: elbow, r0: 74 + w, r1: 58 + w, m: sleeve, fold: vest ? 4 : 9, seed: right ? 1.3 : 4.1, quilt });
    f.ball(sleeve, elbow, 57 + w, 10);
    // Round the coat's shoulder into the sleeve head.
    f.ball(sleeve, [d * 160, 192, 6], [88, 62 + w, 88 + w], 14, [0, 0, -d * 0.2]);
    limb(f, { a: elbow, b: wrist, r0: 57 + w, r1: 42 + w * 0.6, m: sleeve, fold: vest ? 3 : 8, seed: right ? 2.7 : 0.4, quilt });
    const along = new THREE.Vector3(wrist[0] - elbow[0], wrist[1] - elbow[1], wrist[2] - elbow[2]).normalize();
    // Turned-back cuff.
    f.turn(cuff, [wrist[0] - along.x * 58, wrist[1] - along.y * 58, wrist[2] - along.z * 58], [along.x, along.y, along.z], [[0, 40], [1, 52 + w * 0.6], [40, 51 + w * 0.6], [44, 46], [44, 26]], 20, 3);
    // Armband: a hand's breadth of team cloth with a bright line through it.
    const at = (t: number): V3 => [mix(shoulder[0], elbow[0], t), mix(shoulder[1], elbow[1], t), mix(shoulder[2], elbow[2], t)];
    const dir: V3 = [elbow[0] - shoulder[0], elbow[1] - shoulder[1], elbow[2] - shoulder[2]];
    const R = 77 + w + (quilt ? 2 : 0);
    f.turn(c.dye, at(0.3), dir, [[-2, R - 8], [0, R], [74, R - 4.4], [76, R - 13]], 24, 1.6);
    f.turn(c.glow, at(0.3), dir, [[28, R - 4], [28.4, R + 2.2], [44, R + 1.2], [44.4, R - 6]], 24, 0.4);
  }
  // Gloves, closed around the rifle. The support hand rides back by the sight.
  const q = new THREE.Quaternion().setFromEuler(new THREE.Euler(CARRY.pitch, CARRY.yaw, 0, "YXZ"));
  const s: V3 = [RIFLE_SCALE, RIFLE_SCALE, RIFLE_SCALE];
  f.at([CARRY.x * 1000, CARRY.y * 1000, CARRY.z * 1000], q, () => f.at([0, 0, -BUTT], [0, 0, 0], () => soldierHands(f, 62, 7)), s);
  return f;
}

export function leg(look: Appearance, d: number, lower: boolean, c: Palette = PALETTES.ember) {
  const f = new Forge(0.45);
  const slim = look.pants === "slim",
    armor = look.pants === "armor",
    socks = look.pants === "shorts",
    wrap = look.pants === "wrap";
  const cloth = armor ? { ...c.trouser, kind: KIND.canvas } : slim ? c.coatDark : c.trouser;
  const { long, cloth: coat } = cut(look, c);
  if (!lower) {
    limb(f, { a: [0, 24, 0], b: [0, -438, 0], r0: slim ? 90 : 99, r1: slim ? 67 : 79, m: cloth, fold: slim ? 5 : 11, seed: d * 1.9 + 3 }, 22, 26);
    if (look.pants === "cargo" || armor) {
      f.at([d * 88, -214, 4], [0, 0, d * 0.05], () => {
        f.box(cloth, [0, 0, 0], [34, 128, 118], 9);
        f.box({ ...cloth, wear: 0.4 }, [d * 4, 44, 0], [36, 46, 124], 7);
        f.turn(black, [d * 23, 32, 0], [d, 0, 0], [[0, 7], [2.4, 6], [2.6, 0]], 10, 0.6);
      });
    }
    if (long) {
      // Coat skirt rides with the thigh, so it opens over a raised knee.
      f.tubeY(
        coat,
        [[-268, 130, 140, 2], [-258, 137, 146, 2], [-160, 128, 136, 2], [-60, 116, 124, 2], [0, 90, 98, 2]],
        24,
        14,
        (p, a) => {
          const v = Math.abs(Math.sin(a * 4 + d));
          const fall = smoothstep(-p.y, 40, 260);
          p.x += Math.sin(a) * (v - 0.5) * 15 * fall + d * 8 * fall;
          p.z -= Math.cos(a) * (v - 0.5) * 15 * fall;
          // Pull in on the inner thigh.
          if (p.x * d < 0) p.x *= 0.9;
          return 0.66 + 0.4 * smoothstep(v, 0, 0.55);
        },
      );
    }
    return f;
  }
  f.ball(cloth, [0, 0, 0], [74, 76, 78], 12);
  if (socks) {
    f.tubeY(cloth, [[-92, 60, 62], [-86, 74, 76], [-40, 77, 80], [0, 72, 74]], 20, 8, (p, a) => {
      p.x *= 1 + 0.03 * Math.sin(a * 7);
      return 0.9;
    });
    f.tubeY(c.knit, [[-380, 50, 54], [-250, 58, 62, 6], [-150, 63, 68, 8], [-86, 60, 62], [-76, 66, 68], [-64, 66, 68], [-60, 58, 60]], 20, 16);
  } else if (wrap) {
    // Puttees wound from the boot to the knee.
    const m = finish(0x6f6550, 0.96, 0, KIND.wool);
    f.tubeY(m, [[-390, 52, 58], [-280, 60, 66, 5], [-180, 66, 72, 8], [-70, 65, 68], [-52, 60, 62]], 24, 60, (p, a) => {
      const t = ((p.y + a * 5.2521) / 33) % 1;
      const u = t < 0 ? t + 1 : t;
      const l = 1 + 0.075 * u;
      p.x *= l;
      p.z *= l;
      return 0.52 + 0.52 * smoothstep(u, 0, 0.35);
    });
    limb(f, { a: [0, 6, 0], b: [0, -76, 0], r0: 76, r1: 70, m: cloth, fold: 8, seed: d }, 20, 10);
  } else {
    limb(f, { a: [0, 0, 0], b: [0, -300, 4], r0: slim ? 69 : 81, r1: slim ? 58 : 72, m: cloth, fold: slim ? 5 : 12, seed: d * 2.3, end: 0.84 }, 22, 24);
  }
  if (armor) {
    const steel = finish(0x5d6166, 0.44, 0.9, KIND.parkerised, 0.4);
    // Greave and knee cop.
    for (const [y0, y1, w, bow] of [[-290, -74, 66, 30], [-68, 44, 62, 34]] as const) {
      const rows: THREE.Vector3[][] = [];
      for (let r = 0; r <= 8; r++) {
        const t = r / 8;
        rows.push(
          Array.from({ length: 13 }, (_, i) => {
            const a = ((i / 12) * 2 - 1) * 1.25;
            const k = w * (1 - 0.16 * (y0 < -200 ? 1 - t : Math.abs(t * 2 - 1) ** 3)) + 16;
            return new THREE.Vector3(Math.sin(a) * k, mix(y0, y1, t), -Math.cos(a) * (k + bow * 0.2 * Math.sin(Math.PI * t)) + 4);
          }),
        );
      }
      f.grid(steel, rows.reverse(), { loop: false });
      f.sweep({ ...steel, wear: 0.9 }, rows[0]!.map((p) => [p.x, p.y, p.z] as V3), 3, 6, 14);
      f.sweep({ ...steel, wear: 0.9 }, rows[8]!.map((p) => [p.x, p.y, p.z] as V3), 3, 6, 14);
    }
    for (const y of [-120, -240]) f.torus(leather, [0, y, 2], [0, 1, 0], 72, 5, 18, 6);
  }
  if (!socks && !wrap && !armor && !slim) {
    // Quilted knee patch.
    f.at([0, -6, -70], [0.06, 0, 0], () => {
      f.box({ ...cloth, wear: 0.5, kind: KIND.canvas }, [0, 0, 0], [92, 112, 24], 10);
    });
  }
  shaft(f, look, c);
  return f;
}

const bootLeather = (look: Appearance) =>
  look.shoes === "bare" ? felt : look.shoes === "wrap" ? finish(0x7a6f58, 0.96, 0, KIND.wool) : look.shoes === "steel" ? leatherDark : leather;

/** Boot leg, on the shin so the ankle can flex under it. */
function shaft(f: Forge, look: Appearance, c: Palette) {
  const m = bootLeather(look);
  if (look.shoes === "sneaker") {
    // Short boot under a buttoned canvas gaiter.
    f.tubeY(c.canvas, [[-404, 62, 74, -6], [-398, 66, 80, -8], [-330, 62, 68], [-250, 66, 71], [-216, 74, 79], [-212, 70, 75]], 22, 12, (p, a) => 0.88 + 0.12 * Math.sin(a * 5 + p.y * 0.04));
    for (let i = 0; i < 5; i++) f.ball(brass, [68, -240 - i * 32, -2], 4.6, 8);
    return;
  }
  const top = look.shoes === "bare" ? -150 : look.shoes === "boot" ? -186 : -216;
  f.tubeY(m, [[-398, 58, 68, 2], [-360, 60, 68, 3], [-300, 64, 70, 5], [top - 22, 74, 79, 5], [top - 4, 78, 82, 5], [top, 74, 78, 5], [top - 12, 66, 70, 5]], 22, 20, (p, a) => {
    const v = Math.abs(Math.sin(p.y * 0.075 + 1.4 * Math.sin(a)));
    const ankle = Math.exp(-(((p.y + 372) / 34) ** 2));
    const l = 1 + (v - 0.6) * 0.1 * ankle;
    p.x *= l;
    p.z *= l;
    return 1 - 0.3 * ankle * (1 - v);
  });
  if (look.shoes === "bare") f.torus(leather, [0, top - 6, 5], [0, 1, 0], 78, 5, 20, 6);
  if (look.shoes === "boot" || look.shoes === "steel")
    for (const y of [top - 34, top - 118]) {
      f.torus(leatherDark, [0, y, 5], [0, 1, 0], y > top - 60 ? 78 : 69, 5, 20, 6);
      f.box(brass, [64, y, -34], [8, 17, 22], 2, [0, 0.8, 0]);
    }
}

export function boot(look: Appearance, d: number, c: Palette = PALETTES.ember) {
  void c;
  const f = new Forge(0.45);
  const m = bootLeather(look);
  const soft = look.shoes === "bare";
  // Upper: heel, instep and a rounded toe, on a welted sole.
  const rows: THREE.Vector3[][] = [];
  for (let i = 0; i <= 14; i++) {
    const t = i / 14;
    const z = mix(74, -186, t);
    const w = (soft ? 58 : 53) * (0.86 + 0.24 * Math.sin(Math.PI * Math.min(1, t * 1.15)) + 0.1 * smoothstep(t, 0.5, 0.8)) * Math.sqrt(Math.max(0.02, 1 - (t > 0.86 ? ((t - 0.86) / 0.14) ** 2 : t < 0.1 ? ((0.1 - t) / 0.1) ** 2 : 0)));
    const h = mix(126, 58, smoothstep(t, 0.26, 0.74)) * (1 - 0.86 * (t > 0.84 ? ((t - 0.84) / 0.16) ** 2 : 0)) * (t < 0.06 ? 0.74 + t * 4.3 : 1);
    const crease = t > 0.5 && t < 0.68 ? 3.4 * Math.sin((t - 0.5) * 105) : 0;
    rows.push(
      Array.from({ length: 14 }, (_, k) => {
        const a = (Math.PI * 2 * k) / 14;
        const s = Math.sin(a),
          co = Math.cos(a);
        const e = Math.pow(Math.abs(s) ** 2.5 + Math.abs(co) ** 2.5, -1 / 2.5);
        const lean = (t > 0.6 ? -d * 5 * (t - 0.6) : 0) * 2;
        return new THREE.Vector3(s * e * w + lean, co > 0 ? -436 + co * e * (h + crease * Math.max(0, co)) : -436 + co * e * 10, z);
      }),
    );
  }
  f.grid(m, rows, { capA: true, capB: true, shade: (p) => 0.7 + 0.3 * smoothstep(p.y, -440, -400) });
  const sole = rounded(
    [[-50, 78], [50, 78], [58, 20], [54, -40], [66, -110], [54, -182], [-54, -182], [-66, -110], [-54, -40], [-58, 20]],
    [26, 26, 30, 30, 40, 46, 46, 40, 30, 30],
    4,
  );
  f.prismY(rubber, sole.map(([x, z]) => [x * (soft ? 1.02 : 0.94), z]), -447, soft ? 16 : 14, 2.4);
  if (!soft) f.box(rubber, [0, -456, 46], [96, 20, 62], 3);
  if (look.shoes === "steel") {
    const cap: THREE.Vector3[][] = [];
    for (let i = 0; i <= 4; i++) {
      const src = rows[10 + i]!;
      cap.push(src.map((p) => new THREE.Vector3(p.x * 1.07, p.y > -436 ? p.y + 3.4 : p.y, p.z - 3)));
    }
    f.grid({ ...iron, color: 0x6e7276, wear: 0.5 }, cap, { capB: true });
  }
  if (!soft && look.shoes !== "wrap")
    for (let i = 0; i < 5; i++)
      for (const s of [-1, 1]) f.rod(leatherDark, [s * 19, -352 - i * 11, -48 - i * 15], [-s * 19, -360 - i * 11, -59 - i * 15], 2.6, 6);
  return f;
}

export { hash };
