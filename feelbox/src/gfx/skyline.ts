import type { World } from "../world";
import { hash, type Build } from "./build";
import type { Mood } from "./moods";

/** Everything beyond the walls. Fog does most of the painting. */
export function skyline(b: Build, world: World, mood: Mood) {
  const { minX, maxX, minZ, maxZ } = world.bounds;
  const cx = (minX + maxX) / 2;
  const cz = (minZ + maxZ) / 2;
  const hx = (maxX - minX) / 2;
  const hz = (maxZ - minZ) / 2;
  const red: [number, number, number] = [7, 0.5, 0.2];
  const win = mood.window.map((c) => c * 0.8);
  const ring = (n: number, out: number, spread: number, fn: (x: number, z: number, r: number, a: number, i: number) => void) => {
    for (let i = 0; i < n; i++) {
      const a = ((i + 0.6 * hash(i, n)) / n) * Math.PI * 2;
      const r = hash(i, n, 3);
      const s = Math.sin(a);
      const c = Math.cos(a);
      const k = Math.min(hx / Math.max(Math.abs(s), 1e-3), hz / Math.max(Math.abs(c), 1e-3)) + out + r * spread;
      fn(cx + s * k, cz + c * k, r, a, i);
    }
  };
  // Land beyond the lot.
  const kind = mood.snow > 0 ? "snow" : mood.skyline === "desert" || mood.skyline === "quarry" ? "sand" : "asphalt";
  const y = -0.45;
  for (const s of [-1, 1]) {
    b.box(kind, cx, y, cz + s * (hz + 172), hx * 2 + 680, 0.2, 340);
    b.box(kind, cx + s * (hx + 172), y, cz, 340, 0.2, hz * 2 + 4);
  }

  const block = (x: number, z: number, w: number, h: number, d: number, col: number, lit: number) => {
    b.box("paint", x, h / 2, z, w, h, d, col);
    for (let fy = 2.6; fy < h - 1; fy += 2.7) {
      for (let k = -w / 2 + 1.2; k < w / 2 - 0.6; k += 1.9) {
        if (hash(x + k, z, fy) > lit) continue;
        const dim = 0.5 + hash(fy, x, k);
        for (const s of [-1, 1]) b.box("glow", x + k, fy, z + (s * d) / 2, 0.8, 1, 0.08, win.map((c) => c * dim));
      }
      for (let k = -d / 2 + 1.2; k < d / 2 - 0.6; k += 1.9) {
        if (hash(x, z + k, fy) > lit) continue;
        const dim = 0.5 + hash(fy, z, k);
        for (const s of [-1, 1]) b.box("glow", x + (s * w) / 2, fy, z + k, 0.08, 1, 0.8, win.map((c) => c * dim));
      }
    }
  };
  const chimney = (x: number, z: number, h: number, r: number) => {
    b.cyl("paint", [x, 0, z], [x, h, z], r, 0x4a2f28, r * 0.68, 16);
    b.cyl("paint", [x, h - 1.4, z], [x, h - 0.7, z], r * 0.82, 0x8b8a84, r * 0.78, 16);
    b.ball("glow", x, h + 0.2, z, 0.22, 0.22, 0.22, red);
  };
  const gantry = (x: number, z: number, h: number, turn: boolean, col: number) => {
    const P = (a: number, yy: number, s: number): [number, number, number] => (turn ? [x + s, yy, z + a] : [x + a, yy, z + s]);
    for (const a of [-5, 5]) {
      for (const s of [-4, 4]) b.cyl("paint", P(a, 0, s), P(a * 0.8, h, s * 0.8), 0.42, col, 0.34, 8);
      b.cyl("paint", P(a, h * 0.1, -4), P(a * 0.86, h * 0.75, 3.4), 0.16, col, 0.16, 6);
      b.cyl("paint", P(a, h * 0.1, 4), P(a * 0.86, h * 0.75, -3.4), 0.16, col, 0.16, 6);
    }
    for (const s of [-1.6, 1.6]) {
      b.cyl("paint", P(-17, h + 0.4, s), P(24, h + 0.4, s), 0.3, col, 0.3, 6);
      b.cyl("paint", P(0, h + 7.5, 0), P(23, h + 0.6, s), 0.09, col, 0.09, 5);
      b.cyl("paint", P(0, h + 7.5, 0), P(-15, h + 0.6, s), 0.09, col, 0.09, 5);
      b.cyl("paint", P(s * 1.6, h, s), P(0, h + 7.5, 0), 0.24, col, 0.2, 6);
    }
    for (let a = -16; a < 23; a += 2.6) b.cyl("paint", P(a, h + 0.4, -1.6), P(a + 2.6, h + 0.4, 1.6), 0.09, col, 0.09, 4);
    const c = P(6, h - 1.2, 0);
    b.box("paint", c[0], c[1], c[2], 2.6, 2.2, 2.6, 0x30383c);
    b.ball("glow", c[0], c[1] - 1.1, c[2], 0.5, 0.2, 0.5, mood.lamp.color.map((q) => q * 9));
    for (const q of [P(0, h + 7.8, 0), P(24, h + 1, 0), P(-17, h + 1, 0)]) b.ball("glow", q[0], q[1], q[2], 0.26, 0.26, 0.26, red);
  };
  const fir = (x: number, z: number, h: number) => {
    b.cyl("paint", [x, 0, z], [x, h * 0.3, z], h * 0.03, 0x1a1410, h * 0.02, 5);
    b.fir(x, h * 0.1, z, h * 0.23, h * 0.92);
  };
  const hill = (x: number, z: number, r: number, h: number, col: number) => b.ball("paint", x, -h * 0.25, z, r, h * 1.25, r, col);

  switch (mood.skyline) {
    case "docks":
    case "harbor": {
      const storm = mood.skyline === "harbor";
      gantry(cx - hx * 0.45, minZ - 17, 21, false, storm ? 0x7a5a1c : 0x5b2a1c);
      gantry(cx + hx * 0.55, minZ - 20, 25, false, storm ? 0x1f4a50 : 0x34464e);
      gantry(maxX + 21, cz - hz * 0.2, 23, true, 0x4d5550);
      // A freighter alongside.
      const sx = cx + 4;
      const sz = minZ - 34;
      b.box("paint", sx, 3.4, sz, 74, 7.8, 13, 0x1d2830);
      b.box("paint", sx, 0.7, sz, 74.2, 2, 13.2, 0x55190f);
      b.box("paint", sx + 27, 11, sz, 13, 9, 10.5, 0xa5a79e);
      b.cyl("paint", [sx + 29, 15, sz], [sx + 29.5, 21, sz], 1.8, 0x7a2415, 1.6, 18);
      for (let f = 0; f < 3; f++) for (let k = -5; k < 6; k += 1.7) b.box("glow", sx + 27 + k, 8.6 + f * 2.7, sz + 5.3, 0.8, 0.8, 0.08, win);
      for (let i = 0; i < 9; i++) {
        const c = [0x5b2a1c, 0x24424c, 0x6d5a24, 0x39433c][Math.floor(hash(i, 4) * 4)]!;
        const n = 1 + Math.floor(hash(i) * 3);
        for (let l = 0; l < n; l++) b.box("paint", sx - 31 + i * 5.9, 8.7 + l * 2.6, sz, 5.6, 2.5, 10, c);
      }
      for (const a of [-32, 8]) {
        b.cyl("paint", [sx + a, 7, sz], [sx + a, 20, sz], 0.3, 0x8f958f, 0.16, 8);
        b.ball("glow", sx + a, 20.3, sz, 0.26, 0.26, 0.26, red);
      }
      ring(15, 12, 24, (x, z, r, a, i) => {
        if (Math.cos(a) < -0.35) return;
        block(x, z, 9 + r * 12, 9 + hash(i, 9) * 13, 8 + hash(i, 2) * 8, storm ? 0x222b30 : 0x3a2b2a, mood.lit * 0.75);
        if (i % 4 === 0) chimney(x + 5, z + 4, 27 + r * 13, 1.6);
      });
      break;
    }
    case "depot":
      ring(15, 9, 26, (x, z, r, _a, i) => {
        if (i % 3 === 0) {
          b.cyl("paint", [x, 0, z], [x, 12, z], 5.4, 0x6e736c, 5.4, 24);
          b.cyl("paint", [x, 12, z], [x, 13.8, z], 5.5, 0x595e58, 0.6, 24);
        } else block(x, z, 10 + r * 13, 7 + hash(i, 9) * 7, 9 + hash(i, 2) * 8, 0x4a4640, mood.lit * 0.5);
        if (i === 4 || i === 11) chimney(x - 6, z, 30, 1.7);
      });
      ring(46, 34, 24, (x, z, r) => fir(x, z, 8 + r * 7));
      break;
    case "village": {
      ring(26, 5, 17, (x, z, r, a, i) => {
        const w = 6 + r * 4;
        const h = 7 + hash(i, 5) * 4;
        const wall = [0x9b8b70, 0x8a7a66, 0xa3967e, 0x7a5748][i % 4]!;
        block(x, z, w, h, 7, wall, mood.lit * 0.7);
        b.gable("paint", x, h, z, w + 0.7, 7.7, 3.7, Math.abs(Math.cos(a)) > 0.5, 0x3a2f33);
        b.box("brick", x + w * 0.3, h + 3, z + 1, 0.8, 3.4, 0.8);
      });
      const tx = cx + hx * 0.35;
      const tz = maxZ + 21;
      b.box("plaster", tx, 11, tz, 7.4, 22, 7.4);
      b.box("plaster", tx - 13, 6.5, tz, 20, 13, 10);
      b.gable("paint", tx - 13, 13, tz, 20.8, 11, 7, true, 0x33303a);
      b.box("paint", tx, 22.2, tz, 8, 0.6, 8, 0x6d6353);
      b.cyl("paint", [tx, 22.4, tz], [tx, 41, tz], 5, 0x353640, 0.05, 8);
      for (const s of [-1, 1]) b.box("glow", tx, 18, tz + s * 3.72, 1.5, 3, 0.08, win.map((c) => c * 0.7));
      ring(30, 36, 26, (x, z, r) => {
        const s = 3.4 + r * 2.4;
        b.cyl("paint", [x, 0, z], [x, s * 1.1, z], 0.5, 0x2a2018, 0.34, 8);
        b.ball("leaf", x, s * 1.75, z, s * 0.85, s * 0.8, s * 0.85);
        for (let k = 0; k < 7; k++) {
          const a = k * 0.9 + r * 6;
          const q = 0.42 + 0.2 * hash(k, x);
          b.ball("leaf", x + Math.cos(a) * s * 0.62, s * (1.3 + 0.8 * hash(z, k)), z + Math.sin(a) * s * 0.62, s * q, s * q * 0.85, s * q);
        }
      });
      break;
    }
    case "quarry":
      // Stepped benches: each ring of the cut is set further back and higher.
      ring(34, 2.5, 3, (x, z, r, _a, i) => b.box("rock", x, 5.5 + hash(i) * 1.5, z, 13, 13 + r * 3, 13, undefined, r * 2.6, (r - 0.5) * 0.16, (hash(i, 8) - 0.5) * 0.14));
      ring(34, 14, 6, (x, z, r, _a, i) => b.box("rock", x, 10 + hash(i, 2) * 3, z, 17, 22 + r * 7, 17, undefined, r * 3.1, (r - 0.5) * 0.2, (hash(i, 9) - 0.5) * 0.2));
      ring(26, 34, 12, (x, z, r) => hill(x, z, 24, 26 + r * 12, 0x7d5840));
      gantry(cx - hx * 0.3, maxZ + 19, 26, false, 0x6d4a22);
      break;
    case "rail":
      ring(76, 8, 32, (x, z, r) => fir(x, z, 9 + r * 11));
      ring(9, 7, 10, (x, z, r, _a, i) => block(x, z, 13 + r * 8, 8 + hash(i, 9) * 5, 9, 0x2c2e36, mood.lit * 0.8));
      ring(26, 96, 34, (x, z, r) => b.cyl("paint", [x, -4, z], [x + r * 6, 16 + r * 22, z], 46 + r * 22, 0x33414f, 1.5, 7));
      for (const s of [-1, 1]) {
        const x = cx + s * hx * 0.6;
        const z = maxZ + 11;
        for (const [dx, dz] of [[-1.4, -1.4], [1.4, -1.4], [-1.4, 1.4], [1.4, 1.4]] as const) b.cyl("paint", [x + dx, 0, z + dz], [x + dx * 0.5, 17, z + dz * 0.5], 0.12, 0x3b444a, 0.1, 6);
        b.box("paint", x, 17.4, z, 4.4, 1.2, 0.5, 0x23292e);
        for (let k = -1.6; k < 2; k += 1.06) b.ball("glow", x + k, 17.4, z - 0.3, 0.38, 0.38, 0.16, [13, 11, 8]);
      }
      break;
    case "desert":
      ring(30, 3.5, 15, (x, z, r, _a, i) => {
        const h = 7 + hash(i, 5) * 7;
        const w = 7 + r * 6;
        b.box("lime", x, h / 2, z, w, h, 8);
        b.box("lime", x, h + 0.3, z, w + 0.3, 0.6, 8.3);
        if (i % 3 === 0) b.box("lime", x + w * 0.2, h + 1.9, z, w * 0.42, 3.8, 4.4);
        for (let k = -w / 2 + 1.2; k < w / 2 - 0.8; k += 2.1) for (const s of [-1, 1]) b.box("paint", x + k, h * 0.68, z + s * 4, 0.8, 1.5, 0.1, 0x2a2018);
        if (i % 5 === 0) b.ball("lime", x, h + 0.4, z, w * 0.36, w * 0.34, w * 0.36);
      });
      for (const [x, z] of [[cx - hx * 0.5, maxZ + 19], [maxX + 20, cz + hz * 0.4]] as const) {
        b.cyl("lime", [x, 0, z], [x, 25, z], 1.7, undefined, 1.35, 16);
        b.cyl("lime", [x, 18.6, z], [x, 19.6, z], 1.7, undefined, 2.3, 16);
        b.cyl("lime", [x, 25, z], [x, 28.6, z], 1.5, undefined, 0.05, 16);
        b.ball("glow", x, 20.4, z, 0.3, 0.3, 0.3, [5, 3, 1.2]);
      }
      ring(20, 60, 22, (x, z, r) => hill(x, z, 34, 14 + r * 12, 0xa5835e));
      break;
  }
}
