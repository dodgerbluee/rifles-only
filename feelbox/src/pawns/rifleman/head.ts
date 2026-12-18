import * as T from "three";
import type { Appearance } from "../../look";
import { Surface, type Ring } from "./geometry";

const skinTones = { pale: 0xf2c5a7, tan: 0xcf9470, olive: 0xad7352, umber: 0x82513a, square: 0xc88c68 };
const hairTones = { buzz: 0x302723, crew: 0x493324, fade: 0x241e1d, mop: 0x976538, bun: 0x693c28 };
export const flesh = (look: Appearance) => skinTones[look.face];
const dark = 0x241d1a,
  steel = 0x373c3a,
  leather = 0x503525;

export function sculptHead(look: Appearance, dye: number, accent: number) {
  const s = new Surface();
  const skin = flesh(look),
    hair = hairTones[look.hair];
  const square = look.face === "square";
  const jaw = square ? 9 : 0;
  const shape: Ring[] = [
    [-117, 15, 18, -62],
    [-111, 34, 39, -45],
    [-98, 52 + jaw, 61, -25],
    [-82, 65 + jaw, 76, -11],
    [-63, 72 + jaw, 87, -3],
    [-39, 78, 96, 3],
    [-20, 84, 101, 6],
    [0, 83, 103, 9],
    [15, 82, 105, 9],
    [34, 83, 107, 8],
    [62, 80, 100, 9],
    [87, 69, 87, 11],
    [108, 49, 63, 10],
    [119, 24, 35, 9],
    [122, 4, 6, 8],
  ];
  const rows: Ring[] = [];
  for (let i = 1; i < shape.length; i++) {
    const a = shape[i - 1],
      b = shape[i];
    for (let j = 0; j < 6; j++) rows.push(a.map((v, k) => T.MathUtils.lerp(v!, b[k]!, j / 6)) as Ring);
  }
  rows.push(shape[shape.length - 1]);
  s.loft(skin, rows, [0, 0, 0], 88, (p, a, tint) => {
    if (Math.cos(a) < 0) return;
    const x = Math.abs(p.x),
      y = p.y;
    const bell = (cx: number, cy: number, w: number, h: number) =>
      Math.exp(-(((x - cx) / w) ** 2 + ((y - cy) / h) ** 2));
    const socket = bell(33, 1, 22, 13),
      cheek = bell(49, -24, 24, 20),
      brow = bell(32, 20, 28, 10);
    const nose = bell(0, -12, 10, 32) * 14 + bell(0, -29, 11, 10) * 15 + bell(12, -33, 7, 6) * 9;
    const lips = bell(0, -61, 25, 13);
    p.z += socket * 5 - brow * 6 - cheek * 9 - nose - lips * 7 - bell(0, -95, 24, 13) * 6;
    tint.multiplyScalar(
      1 - 0.62 * socket - 0.16 * bell(46, -48, 19, 21) - 0.29 * bell(0, -40, 18, 6) - 0.2 * bell(0, -77, 20, 7),
    );
    tint.g *= 1 - 0.12 * cheek;
    tint.b *= 1 - 0.1 * cheek;
    if (look.beard === "stubble") {
      // Fade a cool five-o'clock shadow into the skin, following the jaw and
      // leaving the lip contours clear. Only the face surface gets this tint.
      const side = T.MathUtils.smoothstep(x, 22, 72);
      const jawline = T.MathUtils.smoothstep(-y + 41 * side, 53, 91);
      const upperLip = 0.6 * bell(12, -50, 17, 7);
      const coverage = Math.max(jawline, upperLip) * (1 - bell(0, -63, 27, 10))
        * T.MathUtils.smoothstep(Math.cos(a), 0.02, 0.42);
      tint.r *= 1 - 0.34 * coverage;
      tint.g *= 1 - 0.23 * coverage;
      tint.b *= 1 - 0.13 * coverage;
    }
  });
  for (const side of [-1, 1]) {
    const x = side * 32;
    s.oval(skin, [side * 82, -12, 4], [13, 30, 15], -0.12 * side);
    s.oval(0x904d38, [side * 87, -10, -6], [6, 19, 5]);
    s.oval(0x5b3023, [side * 9, -36, -110], [4, 1.7, 3]);
    // Tapered lids over a recessed eye. The outer corner follows the temple.
    s.oval(0xa69a88, [x, 1, -84], [15, 4.7, 4.1], 0.08 * side);
    s.oval(0x2a2921, [x, 1, -89], [5.7, 5.8, 1.6]);
    s.oval(look.face === "pale" ? 0x677984 : 0x785334, [x, 1, -90], [4.6, 4.8, 1.2]);
    s.oval(0x171818, [x, 1, -91], [2.9, 3.5, 1]);
    s.oval(0xfff3d8, [x - 1.7, 3, -92], [1.25, 1.1, 0.6]);
    s.line(0x754733, 1, [side * 21, 10, -92], [side * 35, 12, -89], [side * 48, 11, -80]);
    s.line(dark, 1.25, [side * 16, 0, -91], [side * 27, 6, -90], [side * 37, 7, -87], [side * 49, 4, -80]);
    s.line(skin, 2, [side * 17, -2, -91], [x, -5, -88], [side * 48, 1, -81]);
    s.line(hair, 2.8, [side * 12, 15, -102], [side * 28, 19, -100], [side * 43, 22, -92], [side * 56, 17, -79]);
    s.bar(hair, [side * 54, 18, -80], [side * 63, 12, -67], 2);
  }
  s.oval(0x8a4d3c, [0, -60, -96], [23, 3.4, 3]);
  s.oval(0x9e5d49, [0, -66, -95], [19, 4, 3]);
  s.line(0x563128, 0.85, [-24, -64, -92], [0, -62, -99], [24, -64, -92]);
  // Hairline varies continuously from temples to nape.
  const cut = look.hair,
    tall = cut === "mop" ? 29 : cut === "crew" ? 15 : 5;
  const crown: Ring[] = [];
  for (let i = 0; i <= 12; i++) {
    const t = i / 12;
    crown.push([t, 1, 1]);
  }
  s.loft(hair, crown, [0, 0, 0], 56, (p, a, tint) => {
    const t = p.y,
      front = Math.cos(a);
    const edge = 2.03 - 0.4 * front - (0.68 + 0.04 * Math.cos(6 * a)) * T.MathUtils.smoothstep(front, 0.46, 0.74);
    const angle = (1 - t) * edge;
    const ridge = Math.sin(a * 23 + t * 4) * 1.4;
    p.set(
      (91 + ridge) * Math.sin(angle) * Math.sin(a) + t * t * (cut === "mop" ? -16 : 0),
      6 + (122 + tall) * Math.cos(angle),
      8 - (115 + ridge) * Math.sin(angle) * front,
    );
    tint.multiplyScalar(0.83 + 0.07 * ridge + 0.08 * t);
  });
  if (cut === "mop") {
    for (let i = -5; i <= 5; i++) {
      const x = i * 12;
      s.oval(hair, [x, 86 + 5 * Math.sin(i), -69 + x * x * 0.008], [14, 48, 22], -0.46, 0.46);
    }
  }
  if (cut === "crew") {
    s.loft(
      hair,
      [
        [66, 74, 84, -8],
        [87, 71, 90, -10],
        [111, 62, 72, -12],
        [126, 40, 49, -11],
        [133, 19, 29, -8],
      ],
      [0, 0, 0],
      44,
      (p, a, tint) => {
        p.y += 3 * Math.sin(13 * a);
        tint.multiplyScalar(0.85 + 0.12 * Math.sin(19 * a));
      },
    );
  }
  if (cut === "bun") s.oval(hair, [0, 72, 113], [43, 43, 40]);
  if (cut === "fade") for (const d of [-1, 1]) s.oval(0x594237, [80 * d, 28, 3], [7, 31, 46]);

  const beard = look.beard;
  if (["stache", "walrus", "full", "goatee", "braid", "forked"].includes(beard)) {
    for (const d of [-1, 1]) s.oval(hair, [d * 15, -53, -98], [18, beard === "walrus" ? 10 : 6, 6], -0.29 * d);
  }
  if (["full", "mutton", "forked", "braid"].includes(beard)) {
    for (const d of [-1, 1]) {
      s.oval(hair, [d * 64, -66, -41], [16, 46, 26], -0.31 * d);
      s.oval(hair, [d * 45, -91, -65], [21, 30, 17], -0.8 * d);
    }
  }
  if (["full", "goatee", "forked", "braid", "soul"].includes(beard)) {
    if (beard === "soul") s.oval(hair, [0, -79, -96], [10, 8, 5]);
    else
      s.loft(
        hair,
        [
          [-128, 15, 13, -82],
          [-115, 39, 23, -74],
          [-102, 55, 27, -70],
          [-84, 57, 24, -74],
          [-75, 46, 17, -81],
        ],
        [0, 0, 0],
        28,
        (p, a, tint) => {
          if (beard === "goatee") p.x *= 0.45;
          p.y += 3 * Math.cos(a * 9);
          tint.multiplyScalar(0.84 + 0.16 * Math.sin(11 * a));
        },
      );
    if (beard === "braid")
      for (let i = 0; i < 6; i++)
        s.oval(i === 4 ? 0xc49c57 : hair, [0, -125 - i * 8, -84], [13 - i, 9, 11], i % 2 ? 0.5 : -0.5);
    if (beard === "forked") for (const d of [-1, 1]) s.oval(hair, [d * 20, -124, -80], [16, 23, 14], 0.26 * d);
  }

  const hat = look.hat;
  if (hat === "helmet") {
    s.loft(
      0x68705c,
      [
        [28, 119, 145],
        [33, 120, 145],
        [44, 110, 131],
        [83, 104, 121],
        [116, 89, 107],
        [139, 62, 75],
        [150, 28, 35],
        [152, 4, 6],
      ],
      [0, 0, 6],
      36,
      (p, a) => {
        p.y -= (1 - Math.max(0, Math.cos(a))) * Math.max(0, 68 - p.y) * 0.56;
      },
    );
    s.loft(
      dye,
      [
        [49, 111, 132],
        [67, 109, 129],
      ],
      [0, 0, 6],
      36,
    );
    for (const d of [-1, 1]) {
      s.line(leather, 5, [d * 101, 33, -29], [d * 79, -39, -34], [d * 60, -97, -42], [0, -123, -53]);
      s.box(0x998363, [d * 76, -54, -35], [12, 15, 12], -0.31 * d);
      s.oval(steel, [d * 108, 74, 0], [4, 7, 7]);
    }
    s.box(accent, [0, 58, -126], [33, 6, 3]);
    for (const d of [-1, 1]) {
      s.box(0x464939, [d * 59, 59, -108], [10, 27, 7], 0, 0, -d * 0.56);
      s.oval(0x918b70, [d * 63, 81, -90], [5, 5, 4]);
    }
  } else if (hat !== "none") {
    const wool = hat === "watch",
      fur = hat === "ushanka";
    s.loft(
      wool ? 0x424743 : fur ? 0x74634a : dye,
      [
        [29, 99, 121],
        [57, 102, 122],
        [98, 93, 111],
        [126, 68, 89],
        [144, 18, 30],
      ],
      [0, 0, 0],
      68,
      (p, a, tint) => {
        if (wool) tint.multiplyScalar(0.91 + 0.15 * Math.sin(31 * a));
      },
    );
    s.loft(fur ? 0x594635 : steel, [
      [27, 103, 125],
      [wool ? 66 : 51, 104, 125],
    ]);
    if (wool)
      s.loft(dye, [
        [33, 104, 126],
        [42, 105, 126],
      ]);
    if (fur) for (const d of [-1, 1]) s.box(0x5b4939, [d * 95, 0, 6], [29, 118, 105]);
    if (hat === "boonie")
      s.loft(
        dye,
        [
          [27, 155, 178],
          [34, 154, 177],
          [45, 105, 124],
        ],
        [0, 0, 0],
        32,
        (p, a) => {
          p.y += 7 * Math.sin(3 * a);
        },
      );
    s.box(accent, [0, 43, -126], [25, 8, 4]);
  }
  const item = look.accessory;
  if (item === "glasses") {
    for (const d of [-1, 1]) {
      s.box(steel, [d * 36, 1, -104], [58, 35, 10], 0.06 * d, 0, -0.22 * d);
      s.box(0x344d54, [d * 36, 1, -109], [51, 29, 7], 0.06 * d, 0, -0.22 * d);
      s.bar(steel, [d * 62, 9, -99], [d * 88, 7, 6], 3);
    }
    s.bar(steel, [-10, 8, -110], [10, 8, -110], 3);
  }
  if (item === "mask" || item === "scarf") {
    const mask = item === "mask";
    s.loft(
      mask ? steel : dye,
      [
        [-142, 68, 86, -14],
        [-116, 82, 105, -14],
        [-94, 89, 114, -12],
        [-83, 88, 117, -9],
        [mask ? -29 : -77, 88, 124, -5],
      ],
      [0, 0, 0],
      28,
      (p, a) => {
        p.y += Math.cos(a * 2) * 4;
        if (mask) p.y -= Math.sin(a) ** 2 * 12;
      },
    );
    if (mask) for (let i = 0; i < 4; i++) s.box(dark, [0, -57 - i * 9, -130], [39 - i * 3, 3, 4]);
  }
  if (item === "earpro" || item === "comms") {
    for (const d of [-1, 1]) {
      s.oval(dark, [d * 93, -7, 1], [24, 49, 40]);
      s.oval(steel, [d * 108, -5, 1], [18, 42, 33]);
      s.line(dark, 5, [d * 111, 0, 0], [d * 106, 74, 0], [d * 63, 129, 0], [0, 139, 0]);
    }
    if (item === "comms") {
      s.line(steel, 3, [107, -25, 0], [85, -67, -92], [35, -67, -118]);
      s.oval(dark, [29, -67, -118], [16, 8, 9]);
    }
  }
  return s;
}
