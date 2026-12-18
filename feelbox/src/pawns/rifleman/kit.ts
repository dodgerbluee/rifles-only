import type { Appearance } from "../../look";
import { Surface, type Point } from "./geometry";
import { flesh } from "./head";

const hide = 0x583823,
  edge = 0x916343,
  iron = 0x303235,
  brass = 0xc8a46a,
  rubber = 0x262320;
const web = 0x807252,
  seam = 0xa99b72,
  drab = 0x52533f;

function pouch(s: Surface, x: number, y: number, z: number, w: number, h: number, front = true) {
  const d = front ? -1 : 1;
  s.box(drab, [x, y, z], [w, h, 54]);
  s.box(web, [x, y + 3, z + 8 * d], [w - 5, h - 7, 53]);
  s.box(0x928360, [x, y + h * 0.27, z + 32 * d], [w - 2, h * 0.42, 15]);
  s.box(hide, [x, y + 4, z + 41 * d], [15, h * 0.62, 6]);
  s.oval(brass, [x, y - 8, z + 45 * d], [4, 4, 2]);
  s.box(seam, [x, y - h * 0.39, z + 35 * d], [w - 12, 2, 2]);
}

function cut(look: Appearance) {
  const coat = look.shirt === "parka",
    plate = look.shirt === "plate",
    vest = look.shirt === "vest";
  const fabric = coat ? 0x5b6353 : vest ? 0x6c6a50 : plate ? 0x454c48 : 0x81785c;
  const wide = coat ? 16 : 0;
  return { coat, plate, vest, fabric, wide };
}

export function uniform(look: Appearance, dye: number, accent: number) {
  const s = new Surface(),
    skin = flesh(look);
  const { coat, plate, vest, fabric, wide } = cut(look);
  s.loft(
    skin,
    [
      [209, 101, 94, 20],
      [261, 81, 83, 6],
      [302, 63, 67, -10],
      [370, 58, 64, -33],
    ],
    [0, 0, -8],
  );
  s.loft(
    fabric,
    [
      [-343, 209, 162, 0, 0.57],
      [-331, 211, 163, 0, 0.87],
      [-320, 205, 157, 0, 0.75],
      [-284, 203, 156],
      [-251, 176, 134],
      [-207, 161, 119, 0, 0.51],
      [-175, 166, 122],
      [-161, 175, 130],
      [-151, 168, 121, 0, 0.62],
      [-112, 170, 123],
      [-93, 166, 125],
      [-48, 176, 130],
      [31, 183, 138],
      [98, 196, 144, -6],
      [165, 206, 139, -4],
      [207, 218, 122],
      [228, 200, 108],
      [251, 144, 89],
      [270, 82, 76],
    ],
    [0, 0, 0],
    32,
    (p, a, tint) => {
      const fold = Math.sin(a * 9 + p.y * 0.021) + 0.6 * Math.cos(a * 14 - p.y * 0.038);
      p.x += Math.sin(a) * (wide + fold * 4);
      p.z -= Math.cos(a) * (wide * 0.35 + fold * 4);
      tint.multiplyScalar(0.93 + fold * 0.09);
    },
  );
  s.loft(
    look.shirt === "tee" ? dye : fabric,
    [
      [238, 105, 100],
      [254, 101, 96],
      [coat ? 310 : 272, 88, 82],
    ],
    [0, 0, -8],
  );
  // Turned field collar with an inner knit gaiter.
  s.loft(
    drab,
    [
      [251, 103, 97],
      [272, 95, 89],
      [290, 98, 91],
      [296, 91, 86],
      [310, 93, 89],
      [316, 88, 82],
    ],
    [0, 0, -14],
    30,
    (p, a, tint) => {
      p.y += 6 * Math.cos(a * 2 - 1) - Math.cos(a) * 12;
      tint.multiplyScalar(0.86 + 0.1 * Math.cos(p.y * 0.18));
    },
  );
  for (const d of [-1, 1]) {
    s.box(hide, [d * 122, 196, -115], [49, 56, 25], d * 0.09, -0.66);
    s.box(brass, [d * 123, 187, -137], [46, 9, 5]);
    s.box(web, [d * 70, 5, -148], [82, 91, 31]);
    s.box(fabric, [d * 70, 38, -166], [86, 35, 14]);
    s.oval(brass, [d * 70, 31, -174], [5, 5, 2]);
  }
  if (coat) s.oval(fabric, [0, 227, 101], [156, 75, 74]);
  for (const d of [-1, 1]) {
    s.box(fabric, [d * 70, 223, -101], [55, 99, 21], -d * 0.66, 0.4);
    s.box(dye, [d * 149, 233, -6], [91, 15, 61], -d * 0.18);
    s.oval(brass, [d * 119, 245, -6], [6, 4, 6]);
  }
  s.box(hide, [0, 37, -147], [13, 287, 10]);
  for (let i = 0; i < 5; i++) s.oval(brass, [0, 150 - 50 * i, -154], [5, 5, 3]);
  if (plate || vest) {
    s.box(plate ? iron : drab, [0, 37, -139], [292, 271, 49]);
    for (let i = 0; i < 5; i++) {
      s.box(plate ? 0x525c59 : web, [0, 121 - i * 39, -167], [263, 22, 12]);
      for (let j = -2; j <= 2; j++) s.box(iron, [j * 51, 121 - i * 39, -174], [4, 22, 3]);
    }
    s.box(dye, [0, 132, -182], [102, 38, 9]);
    s.box(accent, [0, 132, -188], [72, 8, 3]);
  }
  // Y suspenders pass over the shoulders into a leather waist belt.
  const z = plate || vest ? -186 : -153;
  for (const d of [-1, 1]) {
    const x = d * 115;
    s.bar(web, [x, -176, z + 24], [x, 151, z], 15, 48);
    s.bar(web, [x, 144, z], [d * 136, 249, -57], 16, 48);
    s.bar(web, [d * 136, 249, -57], [d * 136, 241, 66], 16, 48);
    s.bar(web, [d * 136, 241, 66], [d * 52, 53, 152], 16, 47);
    s.line(seam, 1.8, [x + 16, -165, z + 16], [x + 16, 144, z - 9], [d * 152, 253, -55]);
    s.box(brass, [x, 102, z - 10], [51, 35, 10]);
    s.box(hide, [x, 102, z - 16], [36, 23, 5]);
    s.box(web, [x, 82, z - 20], [29, 42, 5]);
    for (let i = 0; i < 3; i++) s.oval(iron, [x, 45 - i * 22, z - 12], [3, 3, 2]);
    for (let i = 0; i < 2; i++) pouch(s, d * (72 + 64 * i), -120, z - 12 + i * 16, 60, 125);
  }
  s.loft(hide, [
    [-225, 184, 145],
    [-215, 186, 146],
    [-165, 185, 146],
    [-161, 180, 144],
  ]);
  s.box(brass, [0, -191, -150], [74, 50, 10]);
  s.box(0x73644a, [0, -191, -157], [60, 35, 6]);
  s.oval(brass, [0, -191, -161], [12, 12, 3]);
  // Rear field pack, rolled blanket and retaining straps.
  s.box(drab, [0, 23, 152], [274, 300, 101]);
  s.box(web, [0, 96, 207], [272, 112, 30]);
  s.box(dye, [0, 99, 225], [109, 52, 8]);
  for (const d of [-1, 1]) {
    s.box(accent, [d * 17, 100, 231], [40, 9, 4], -d * 0.5);
    s.box(hide, [d * 96, 20, 220], [23, 276, 15]);
    s.box(brass, [d * 96, 20, 231], [28, 25, 6]);
    pouch(s, d * 43, -54, 214, 76, 99, false);
  }
  s.bar(0x6d735c, [-168, 194, 158], [168, 194, 158], 55);
  for (const d of [-1, 1]) {
    s.bar(hide, [d * 98, 194, 158], [d * 124, 194, 158], 59);
    s.bar(drab, [d * 168, 194, 158], [d * 170, 194, 158], 42);
    s.bar(web, [d * 170, 194, 158], [d * 172, 194, 158], 32);
  }
  return s;
}

export function sleeves(look: Appearance, dye: number, accent: number) {
  const s = new Surface(),
    skin = flesh(look);
  const { coat, plate, vest, fabric, wide } = cut(look);
  for (const d of [-1, 1]) {
    const right = d < 0;
    const shoulder: Point = [d * 207, 173, -7];
    const elbow: Point = right ? [-252, -52, -140] : [269, -51, -176];
    const hand: Point = right ? [-64, 132, -232] : [192, 53, -485];
    const bare = look.shirt === "tee" || vest;
    s.oval(fabric, shoulder, [86 + wide * 0.4, 79, 87]);
    s.sleeve(fabric, shoulder, elbow, 78 + wide * 0.4, 56);
    s.sleeve(fabric, [d * 237, 27, -98], [d * 250, -17, -125], 70, 67, 0);
    s.oval(bare ? skin : fabric, elbow, [62, 62, 63]);
    s.sleeve(bare ? skin : fabric, elbow, hand, 54, 36, bare ? 0 : 1);
    const band: Point = [d * 228, 90, -67];
    s.sleeve(dye, [d * 217, 135, -33], band, 87, 80, 0);
    s.sleeve(accent, [d * 225, 103, -57], band, 83, 82, 0);
    s.box(dye, [d * 306, 118, -52], [7, 57, 56], d * 0.2, 0.55);
    s.box(accent, [d * 311, 120, -52], [4, 8, 37], d * 0.2, 0.55);
    const wrist: Point = [
      hand[0] + (elbow[0] - hand[0]) * 0.17,
      hand[1] + (elbow[1] - hand[1]) * 0.17,
      hand[2] + (elbow[2] - hand[2]) * 0.17,
    ];
    s.sleeve(hide, wrist, hand, 44, 40, 0);
    const [x, y, hz] = hand;
    s.oval(0x493426, hand, [43, 46, 50], 0.4);
    for (let i = 0; i < 4; i++) {
      s.oval(edge, [x + 13 * i - 45, y + 17, hz - 12 * i - 4], [11, 31, 13], -0.24);
      s.oval(hide, [x + 13 * i - 42, y + 39, hz - 12 * i - 1], [12, 14, 14]);
    }
    s.oval(hide, [x + 22, y + 35, hz + 24], [16, 31, 15], 0.58);
  }
  return s;
}

export function leg(look: Appearance, d: number, lower: boolean) {
  const s = new Surface();
  const slim = look.pants === "slim",
    shorts = look.pants === "shorts",
    armor = look.pants === "armor";
  const cloth = armor ? 0x424947 : slim ? 0x4d5347 : 0x636249;
  if (!lower) {
    s.oval(cloth, [0, -54, 0], [slim ? 87 : 99, 94, slim ? 84 : 96]);
    s.sleeve(cloth, [0, -54, 0], [0, -392, 0], slim ? 86 : 95, slim ? 65 : 77);
    if (look.pants === "cargo" || armor) {
      s.box(drab, [d * 87, -206, 3], [46, 141, 138]);
      s.box(web, [d * 106, -168, 2], [25, 48, 148]);
      s.box(hide, [d * 121, -186, 0], [6, 40, 18]);
    }
    s.sleeve(shorts ? flesh(look) : cloth, [0, -385, 0], [0, -435, 0], 72, 69, 0);
    return s;
  }
  const calf = shorts ? flesh(look) : cloth;
  s.oval(calf, [0, 0, 0], [71, 74, 76]);
  s.sleeve(calf, [0, -30, 0], [0, -372, 0], slim ? 63 : 72, 50, shorts ? 0 : 1);
  if (!shorts)
    s.loft(
      cloth,
      [
        [-240, 65, 63],
        [-223, 72, 73],
        [-214, 68, 70, 0, 0.7],
        [-196, 75, 75],
        [-169, 69, 74],
      ],
      [0, 0, 0],
      16,
      (p, a) => {
        p.y += 8 * Math.cos(a * 2 + p.y * 0.08);
      },
    );
  if (!shorts && !slim) {
    for (const h of [-61, -138])
      s.loft(hide, [
        [h - 12, 79, 80],
        [h + 10, 79, 80],
      ]);
    s.box(armor ? iron : drab, [0, -46, -66], [113, 170, 41], 0, -0.06);
    s.box(armor ? 0x71746c : 0x796f56, [0, -41, -88], [93, 112, 25]);
    for (let i = 0; i < 3; i++) s.box(drab, [0, -10 - i * 23, -102], [61, 6, 4]);
  }
  if (look.pants === "wrap")
    for (let i = 0; i < 7; i++)
      s.loft(web, [
        [-278 + i * 19, 69, 69],
        [-254 + i * 19, 66, 67],
      ]);
  const shoe = look.shoes,
    bare = shoe === "bare",
    low = shoe === "sneaker" || bare;
  const leather = bare ? flesh(look) : shoe === "wrap" ? web : shoe === "steel" ? iron : 0x493326;
  if (!low) {
    s.loft(leather, [
      [-377, 60, 73],
      [-325, 59, 67],
      [-283, 66, 70],
      [-237, 72, 78],
      [-226, 71, 77],
    ]);
    for (let i = 0; i < 5; i++)
      for (const side of [-1, 1]) {
        s.bar(edge, [side * 30, -342 + 19 * i, -68], [-side * 30, -324 + 19 * i, -73], 3);
      }
  }
  return s;
}

export function boot(look: Appearance, d: number) {
  const s = new Surface();
  const shoe = look.shoes, bare = shoe === "bare";
  const leather = bare ? flesh(look) : shoe === "wrap" ? web : shoe === "steel" ? iron : 0x493326;
  s.oval(leather, [0, -360, 0], [55, 58, 56]);
  const foot: Point = [0, 0, -47];
  if (!bare)
    s.loft(
      rubber,
      [
        [-465, 63, 131],
        [-438, 70, 140],
        [-429, 68, 137],
      ],
      foot,
    );
  s.loft(
    leather,
    [
      [bare ? -465 : -433, 65, 135],
      [-409, 66, 135],
      [-387, 61, 117, 14],
      [-356, 56, 77, 41],
      [-338, 52, 60, 47],
    ],
    foot,
  );
  if (shoe === "steel") s.oval(0x626568, [0, -411, -130], [60, 31, 57]);
  if (shoe === "sneaker") s.box(0xd2c7a6, [d * 61, -407, -48], [7, 16, 94], 0, 0.26);
  return s;
}

export function rifle() {
  const s = new Surface(),
    walnut = 0x794324;
  // Origin at the butt, local -Z down the bore.
  s.box(rubber, [0, -16, -9], [49, 132, 18]);
  s.bar(0x101417, [0, 44, -1079], [0, 44, -1081], 9);
  s.box(walnut, [0, -9, -93], [47, 104, 166], 0, 0.1);
  s.box(walnut, [0, 4, -174], [45, 67, 101], 0, 0.31);
  for (const d of [-1, 1]) {
    for (let i = 0; i < 6; i++) {
      const y = -41 + 12 * i;
      s.line(i % 2 ? 0x64341f : 0x8d4b29, 1, [d * 24, y, -34], [d * 24, y + 4, -72], [d * 24, y + 6 + i, -118]);
    }
    s.oval(brass, [d * 24, -15, -55], [2, 7, 7]);
  }
  s.box(walnut, [0, 13, -449], [52, 53, 506]);
  s.box(iron, [0, 41, -295], [47, 40, 215]);
  s.box(iron, [0, -19, -288], [37, 38, 84]);
  s.bar(iron, [0, 44, -355], [0, 44, -1060], 12);
  s.bar(iron, [0, 44, -1040], [0, 44, -1078], 15);
  s.line(iron, 5, [0, -10, -179], [0, -48, -197], [0, -48, -241], [0, -10, -251]);
  s.bar(iron, [0, -12, -211], [0, -34, -216], 4);
  s.box(walnut, [0, 50, -537], [38, 23, 199]);
  s.bar(0x6b7271, [0, 59, -209], [0, 59, -335], 11);
  s.bar(iron, [0, 54, -219], [-60, 23, -214], 7);
  s.oval(iron, [-62, 20, -214], [14, 14, 14]);
  s.box(iron, [0, 67, -420], [29, 16, 74]);
  s.box(iron, [0, 64, -1017], [9, 23, 14]);
  for (const z of [-477, -675]) s.box(iron, [0, 15, z], [58, 78, 22]);
  for (const d of [-1, 1]) {
    s.line(edge, 2, [d * 24, 6, -23], [d * 24, 19, -111], [d * 24, 26, -157]);
    s.bar(hide, [d * 26, 15, -362], [d * 26, 15, -662], 3);
  }
  s.line(hide, 8, [0, -61, -71], [0, -118, -275], [0, -113, -461], [0, -25, -675]);
  s.box(brass, [0, -110, -261], [24, 18, 27]);
  return s;
}
