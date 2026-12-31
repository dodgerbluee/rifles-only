import * as THREE from "three";
import { Forge, KIND, finish, mix, smoothstep, type Finish, type V3 } from "../../forge";
import type { Appearance } from "../../look";
import { PALETTES, black, brass, fleece, iron, leather, leatherDark, type Palette } from "./palette";

const skinTones = { pale: 0xe2ab8c, tan: 0xb97f5e, olive: 0x966444, umber: 0x5b3825, square: 0xb57a59 };
const hairTones = { buzz: 0x2a211c, crew: 0x3c2a1e, fade: 0x1c1715, mop: 0x7c5530, bun: 0x5a3220 };
export const flesh = (look: Appearance) => skinTones[look.face];

const hair = (color: number): Finish => finish(color, 0.72, 0, KIND.fur);

/** Everything above the collar, in the head's frame: face toward -Z, millimetres. */
export function sculptHead(look: Appearance, dye: number, accent: number, c: Palette = PALETTES.ember) {
  void dye;
  void accent;
  const f = new Forge(0.45);
  const skin = finish(flesh(look), 0.56, 0, KIND.skin);
  const tone = hair(hairTones[look.hair]);
  const jaw = look.face === "square" ? 9 : 0;
  const masked = look.accessory === "mask";

  // Neck, then skull with brow, sockets, cheekbones, nose, lips and chin.
  f.tubeY(skin, [[-190, 60, 62, 18], [-120, 57, 60, 14], [-70, 60, 64, 12]], 18, 6);
  f.tubeY(
    skin,
    [
      [-118, 12, 16, -60],
      [-112, 32, 37, -45],
      [-99, 50 + jaw, 60, -26],
      [-82, 62 + jaw, 75, -12],
      [-62, 69 + jaw, 86, -4],
      [-38, 74, 94, 2],
      [-18, 77, 99, 6],
      [4, 78, 102, 8],
      [34, 78, 105, 8],
      [62, 76, 99, 9],
      [87, 66, 86, 11],
      [108, 47, 62, 10],
      [120, 22, 32, 9],
      [123, 3, 4, 8],
    ],
    masked ? 30 : 58,
    masked ? 30 : 58,
    (p, a) => {
      if (Math.cos(a) < 0) return 1;
      const x = Math.abs(p.x),
        y = p.y;
      const bell = (cx: number, cy: number, w: number, h: number) => Math.exp(-(((x - cx) / w) ** 2 + ((y - cy) / h) ** 2));
      const socket = bell(31, 0, 19, 11),
        cheek = bell(47, -26, 22, 17),
        brow = bell(30, 17, 27, 7);
      const ridge = bell(0, -8, 7.5, 24) * 11 + bell(0, -29, 9, 9) * 17 + bell(11, -33, 6, 6) * 8;
      const lips = bell(0, -58, 20, 4) * 5 + bell(0, -66, 17, 4.5) * 5.5 - bell(0, -62, 23, 1.6) * 4;
      const fold = bell(30 + (-y - 40) * 0.22, -48, 4, 18);
      p.z += socket * 9 - brow * 6.5 - cheek * 8 - ridge - lips - bell(0, -94, 19, 12) * 8 + fold * 2.4 + bell(0, -78, 20, 6) * 3;
      let shade = 1 - 0.5 * socket - 0.2 * fold - 0.34 * bell(0, -40, 13, 4) - 0.24 * bell(0, -78, 20, 5) - 0.3 * bell(0, -62, 22, 1.8);
      // Wind-burned nose and cheeks come from the brighter relief.
      shade *= 1 + 0.12 * bell(0, -29, 12, 11) + 0.08 * cheek;
      if (look.beard === "stubble") {
        const side = smoothstep(x, 22, 72);
        const jawline = smoothstep(-y + 41 * side, 53, 91);
        const cover = Math.max(jawline, 0.6 * bell(12, -50, 17, 7)) * (1 - bell(0, -63, 24, 8)) * smoothstep(Math.cos(a), 0.02, 0.42);
        shade *= 1 - 0.42 * cover;
      }
      return shade;
    },
  );
  const lid = { ...skin, color: new THREE.Color(skin.color).multiplyScalar(0.72).getHex() };
  const eyeWhite = finish(0xb9ada0, 0.18, 0, KIND.skin);
  f.both(() => {
    // Eyes sit under a heavy lid. Ears are simple cupped shells.
    f.ball(eyeWhite, [31, 0, -80], [13, 8, 11], 16);
    f.ball(finish(look.face === "pale" || look.face === "square" ? 0x4c6a7c : 0x4a2c18, 0.12, 0, KIND.skin), [30, 0, -89.4], [4.9, 4.9, 2.2], 12);
    f.ball(finish(0x050505, 0.06, 0, KIND.skin), [30, 0, -91.2], [2.3, 2.3, 0.8], 10);
    f.sweep(lid, [[16, -1, -86], [22, 5.6, -90.6], [31, 7.6, -92.4], [40, 5.6, -89], [48, 0, -80]], () => [2.6, 3.4], 7, 14);
    f.sweep(lid, [[17, -2, -87], [24, -6, -90], [32, -7, -90.6], [41, -5, -87], [47, -1, -80]], 2, 7, 14);
    f.sweep(tone, [[11, 13, -101], [26, 19, -101], [42, 20, -93], [57, 13, -78]], (t) => [2.2, mix(4.4, 2.2, t)], 7, 14, { up: [0, 0, 1] });
    f.ball(skin, [80, -10, 6], [9, 27, 16], 14, [0, 0.35, -0.12]);
    f.ball(lid, [86, -9, 1], [4, 17, 8], 10, [0, 0.35, -0.12]);
    f.ball(finish(0x2c140d, 0.8, 0, KIND.skin), [8, -37, -114], [3.6, 1.8, 3.4], 8);
  });

  crown(f, look, tone);
  beard(f, look, tone);
  hat(f, look, c);
  accessory(f, look, c);
  return f;
}

/** A thin cap over the scalp whose lower edge follows the hairline. */
function crown(f: Forge, look: Appearance, m: Finish) {
  const cut = look.hair;
  if (look.hat !== "none" && look.hat !== "watch") {
    // Under a brim only the cropped sides show.
    f.tubeY(m, [[-34, 74, 80, 22], [-10, 80, 88, 20], [30, 81, 92, 18]], 26, 6, (p, a) => {
      if (Math.cos(a) > 0.1) p.multiplyScalar(0.9);
      return 0.8;
    });
    return;
  }
  const tall = cut === "mop" ? 24 : cut === "crew" ? 13 : cut === "bun" ? 7 : 3;
  const loose = cut === "mop" ? 1 : 0;
  const rows: THREE.Vector3[][] = [];
  const shades: number[] = [];
  const N = 40,
    M = 12;
  for (let r = 0; r <= M; r++) {
    const row: THREE.Vector3[] = [];
    for (let i = 0; i < N; i++) {
      const a = (-Math.PI * 2 * i) / N;
      const front = Math.cos(a);
      const edge = 2.02 - 0.42 * front - 0.66 * smoothstep(front, 0.42, 0.76) + loose * 0.16 * Math.abs(Math.sin(a * 7));
      const t = 1 - r / M;
      const th = t * edge;
      const round = Math.sin(th) ** 0.6;
      const lock = Math.sin(a * 19 + t * 5) * (0.8 + loose * 2.4) + Math.sin(a * 11 - t * 9) * loose * 3;
      const lift = tall * smoothstep(Math.cos(th), -0.1, 0.7) * (0.8 + 0.2 * Math.sin(a * 5));
      const side = cut === "fade" ? 0.955 : 1;
      row.push(
        new THREE.Vector3(
          (83 + lock + lift * 0.3) * side * round * Math.sin(a) + loose * 7 * Math.sin(th * 2 + 1),
          9 + (116 + lift + lock * 0.5) * Math.cos(th),
          9 - (110 + lock + lift * 0.6) * round * front,
        ),
      );
      shades.push(cut === "fade" && t > 0.55 ? 0.7 : 0.82 + 0.12 * Math.sin(a * 19 + t * 5) + 0.12 * (1 - t));
    }
    rows.push(row);
  }
  let k = 0;
  f.grid(m, rows, { shade: () => shades[k++] ?? 1 });
  if (cut === "bun") {
    f.ball(m, [0, 84, 104], [36, 34, 32], 16);
    f.torus(leatherDark, [0, 76, 86], [0, 0.35, 1], 24, 4, 14, 6);
  }
  if (cut === "mop")
    for (let i = -4; i <= 4; i++) f.sweep(m, [[i * 13, 104, -58], [i * 15 + 4, 78, -96], [i * 16 + 9, 44 + 6 * Math.sin(i * 2), -97 + i * i * 1.3]], (t) => [mix(9, 2, t), mix(13, 4, t)], 7, 9, { up: [1, 0, 0] });
}

function beard(f: Forge, look: Appearance, m: Finish) {
  const b = look.beard;
  if (b === "none" || b === "stubble" || look.accessory === "mask") return;
  if (["stache", "walrus", "full", "goatee", "braid", "forked"].includes(b))
    f.both(() => f.sweep(m, [[1, -47, -112], [14, -50, -110], [27, b === "walrus" ? -66 : -58, -99], [33, b === "walrus" ? -80 : -62, -90]], (t) => [mix(5, 2.4, t), mix(b === "walrus" ? 11 : 7, 3, t)], 8, 12, { up: [0, 0, 1] }));
  if (["full", "mutton", "forked", "braid"].includes(b))
    f.both(() => f.sweep(m, [[77, -4, -16], [78, -44, -24], [70, -78, -42], [48, -102, -66]], (t) => [mix(5, 13, t), mix(13, 20, t)], 8, 14, { up: [0, 0, 1] }));
  if (b === "soul") f.ball(m, [0, -80, -104], [8, 8, 5], 10);
  if (["full", "goatee", "forked", "braid"].includes(b)) {
    const w = b === "goatee" ? 0.55 : 1;
    f.tubeY(m, [[-146, 12 * w, 14, -84], [-132, 34 * w, 24, -78], [-108, 52 * w, 30, -74], [-86, 50 * w, 27, -78], [-73, 30 * w, 16, -86]], 24, 14, (p, a) => {
      p.y += 4 * Math.sin(a * 9);
      p.x += 2.4 * Math.sin(p.y * 0.3 + a * 5);
      return 0.8 + 0.2 * Math.sin(a * 13);
    });
    if (b === "braid") {
      for (let i = 0; i < 5; i++) f.ball(m, [i % 2 ? 4 : -4, -146 - i * 11, -90], [12 - i, 9, 10 - i * 0.6], 10, [0, 0, i % 2 ? 0.6 : -0.6]);
      f.turn(brass, [0, -196, -90], [0, 1, 0], [[0, 6], [8, 6]], 10, 1);
    }
    if (b === "forked") f.both(() => f.sweep(m, [[12, -132, -84], [20, -158, -88], [24, -184, -86]], (t) => mix(15, 3, t), 9, 10));
  }
}

function hat(f: Forge, look: Appearance, c: Palette) {
  const band = (y: number, h: number, w: number, d: number, z: number, m: Finish, tilt = 0) =>
    f.tubeY(m, [[y, w - 4, d - 4, z], [y + 1, w, d, z], [y + h - 1, w - h * 0.06, d - h * 0.06, z], [y + h, w - 5, d - 5, z]], 32, 3, (p) => void (p.y += p.z * tilt), [false, false]);
  switch (look.hat) {
    case "helmet": {
      // Deep steel shell: short visor, flared skirt over the ears and nape.
      const drop = (a: number) => {
        const k = Math.cos(a);
        return k > 0.55 ? -4 * smoothstep(k, 0.55, 1) : -34 * smoothstep(-k, -0.55, 0.35);
      };
      f.tubeY(
        c.helmet,
        [
          [20, 98, 116, 8],
          [23, 112, 134, 7],
          [29, 113, 135, 7],
          [44, 103, 124, 8],
          [70, 101, 121, 8],
          [98, 94, 113, 8],
          [122, 76, 94, 8],
          [138, 50, 64, 8],
          [145, 22, 28, 8],
          [147, 2, 3, 8],
        ],
        40,
        30,
        (p, a) => {
          const low = 1 - smoothstep(p.y, 22, 66);
          p.y += drop(a) * low;
          const flare = low * (Math.cos(a) > 0.5 ? 8 : 5);
          p.x += Math.sin(a) * flare;
          p.z -= Math.cos(a) * flare;
          return p.y < 22 ? 0.6 : 1;
        },
        [false, true],
      );
      band(56, 24, 108, 129, 8, c.dye, 0.05);
      band(63, 8, 110.5, 131.5, 8, c.glow, 0.05);
      f.both(() => {
        f.turn(iron, [104, 72, 14], [1, 0, 0], [[0, 6], [3, 5.4], [5, 0]], 12, 0.6);
        f.sweep(leather, [[94, 14, -14], [80, -40, -22], [62, -92, -36], [26, -120, -56], [0, -125, -62]], () => [2.4, 7], 6, 18, { up: [0.3, 0, 1], square: 4 });
      });
      f.box(brass, [66, -84, -32], [6, 14, 13], 1.4, [0, 0, -0.5]);
      // Goggles pushed up over the visor.
      f.both(() => {
        f.torus(leatherDark, [33, 88, -108], [0.42, 0.42, -1], 23, 7, 18, 7);
        f.at([33, 88, -108], new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), new THREE.Vector3(0.42, 0.42, -1).normalize()), () =>
          f.turn(finish(0x7a5a2c, 0.06, 1, KIND.glow, 0), [0, 1, 0], [0, 1, 0], [[0, 21], [3, 14], [4, 0]], 18, 0.4),
        );
        f.sweep(leatherDark, [[52, 88, -92], [84, 86, -52], [101, 80, 10], [82, 78, 90], [0, 80, 128]], () => [2.4, 9], 6, 18, { up: [0, 0, 1], square: 4 });
      });
      break;
    }
    case "watch": {
      f.tubeY(c.knit, [[24, 86, 108, 8], [40, 91, 113, 8], [84, 86, 106, 10], [116, 62, 80, 12], [138, 26, 36, 13], [142, 2, 3, 13]], 32, 18, (p, a) => {
        const v = Math.sin(a * 16);
        p.x *= 1 + v * 0.008;
        return 0.86 + 0.14 * v;
      });
      // Deep turned cuff in the side's colour.
      f.tubeY({ ...c.dye, kind: KIND.knit }, [[14, 88, 109, 8], [18, 96, 118, 8], [50, 96, 117, 8], [56, 89, 110, 8]], 32, 8, (p, a) => {
        const v = Math.sin(a * 22);
        p.x *= 1 + v * 0.008;
        p.z *= 1 + v * 0.008;
        return 0.82 + 0.18 * v;
      });
      band(29, 8, 98.4, 120.4, 8, c.glow);
      break;
    }
    case "ushanka": {
      const pile = { ...fleece, color: c === PALETTES.stone ? 0x8b8d90 : 0x5b4836 };
      f.tubeY(c.coat, [[40, 92, 112, 10], [92, 92, 111, 12], [126, 76, 94, 13], [140, 44, 58, 13], [143, 2, 3, 13]], 28, 14, (p, a) => 0.9 + 0.1 * Math.cos(a * 4));
      f.tubeY(pile, [[24, 88, 108, 8], [30, 106, 127, 8], [62, 109, 130, 9], [86, 102, 122, 10], [90, 90, 110, 10]], 30, 10, (p, a) => {
        const v = Math.sin(a * 17 + p.y * 0.2) + Math.sin(a * 9 - p.y * 0.3);
        p.x *= 1 + v * 0.012;
        p.z *= 1 + v * 0.012;
        return 0.92 + v * 0.05;
      });
      f.both(() => f.sweep(pile, [[96, 52, 18], [100, 10, 14], [93, -42, 6], [78, -78, -6]], (t) => [mix(17, 12, t), mix(47, 32, t)], 12, 14, { up: [1, 0, 0] }));
      f.box(c.dye, [0, 60, -121], [58, 40, 9], 3, [0.12, 0, 0]);
      f.box(c.glow, [0, 60, -127], [46, 9, 3], 0.8, [0.12, 0, 0]);
      band(92, 11, 94, 114, 12, c.dye);
      band(95, 5, 95.6, 115.6, 12, c.glow);
      break;
    }
    case "boonie": {
      // Felt field hat, brim pulled down against the wind.
      const cloth = { ...c.coat, wear: 0.3 };
      f.tubeY(cloth, [[26, 90, 110, 8], [70, 90, 109, 8], [106, 84, 101, 9], [124, 66, 82, 9], [116, 34, 48, 9], [113, 2, 3, 9]], 30, 18, (p, a) => {
        p.y -= 7 * Math.exp(-((Math.sin(a) / 0.3) ** 2)) * smoothstep(p.y, 90, 120);
        return 0.94 + 0.06 * Math.cos(a * 5);
      });
      f.tubeY(cloth, [[30, 88, 108, 8], [37, 118, 138, 8], [31, 142, 162, 8], [27, 143, 163, 8], [30, 116, 136, 8], [24, 88, 108, 8]], 36, 14, (p, a) => {
        const r = Math.hypot(p.x, p.z);
        p.y -= smoothstep(r, 100, 165) * (15 + 9 * Math.cos(a * 2 + 0.5) + 5 * Math.sin(a * 3));
        return p.y < 26 ? 0.62 : 1;
      }, [false, false]);
      band(34, 21, 93.5, 113.5, 8, c.dye);
      band(41, 7, 95, 115, 8, c.glow);
      break;
    }
  }
}

function accessory(f: Forge, look: Appearance, c: Palette) {
  const item = look.accessory;
  if (item === "glasses") {
    f.both(() => {
      f.torus(iron, [31, 0, -104], [0.16, 0, -1], 19, 2, 20, 6);
      f.turn(finish(0x31404a, 0.05, 1, KIND.glow, 0), [31, 0, -103], [0.16, 0, -1], [[0, 18.4], [1, 10], [1.4, 0]], 18, 0);
      f.sweep(iron, [[50, 4, -100], [74, 5, -70], [84, 4, 0], [84, -8, 18]], 1.6, 6, 12);
    });
    f.sweep(iron, [[-12, 3, -107], [0, 7, -110], [12, 3, -107]], 1.8, 6, 8);
  }
  if (item === "mask") {
    // Knit balaclava with a team-coloured mouth panel.
    f.tubeY({ ...c.knit, color: 0x2b2b2d }, [[-150, 74, 76, -4], [-112, 70, 82, -20], [-84, 74, 92, -12], [-54, 78, 102, -5], [-28, 82, 110, 0], [-20, 82, 108, 4], [-16, 78, 103, 4]], 30, 18, (p, a) => {
      const n = Math.exp(-((p.x / 16) ** 2)) * Math.exp(-(((p.y + 30) / 16) ** 2)) * Math.max(0, Math.cos(a));
      p.z -= n * 17;
      return 0.86 + 0.14 * Math.sin(p.y * 0.4);
    }, [false, false]);
    f.tubeY({ ...c.knit, color: 0x2b2b2d }, [[14, 82, 107, 8], [30, 84, 110, 8], [80, 78, 100, 10], [116, 48, 62, 11], [127, 3, 4, 10]], 26, 10, () => 0.9, [false, true]);
    for (const d of [-1, 1]) f.tubeY({ ...c.knit, color: 0x2b2b2d }, [[-22, 20, 40, 34], [0, 22, 42, 34], [20, 20, 40, 34]], 12, 4, (p) => void (p.x += d * 66));
    f.box(c.dye, [0, -66, -116], [54, 34, 10], 4, [-0.1, 0, 0]);
    f.box(c.glow, [0, -66, -122], [42, 7, 3], 0.8, [-0.1, 0, 0]);
  }
  if (item === "earpro" || item === "comms") {
    // Field telephone headset, or plain fleece muffs on a steel band.
    f.both((d) => {
      if (item === "earpro") f.ball(fleece, [94, -8, 6], [22, 38, 36], 16);
      else {
        f.turn(black, [84, -8, 6], [1, 0, 0], [[0, 30], [14, 32], [22, 24], [24, 0]], 20, 3);
        f.torus(leather, [86, -8, 6], [1, 0, 0], 27, 7, 18, 7);
      }
      f.box(c.dye, [item === "earpro" ? 115 : 109, -8, 6], [4, 24, 24], 1.4);
      f.box(c.glow, [item === "earpro" ? 117 : 111, -8, 6], [3, 6, 20], 0.6);
      f.sweep(iron, [[104, 14, 6], [104, 70, 6], [78, 128, 6], [0, 156, 6]], () => [2, 7], 6, 18, { up: [0, 0, 1], square: 4 });
      void d;
    });
    if (item === "comms") {
      f.sweep(iron, [[98, -28, -6], [92, -62, -60], [58, -76, -108], [30, -74, -122]], 2.4, 7, 18);
      f.turn(black, [36, -74, -120], [-1, 0.05, -0.1], [[0, 6], [4, 10], [16, 10], [18, 0]], 12, 1.4);
    }
  }
}

export type { V3 };
