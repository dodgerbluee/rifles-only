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
  const kind = mood.snow > 0 ? "snow" : mood.skyline === "desert" || mood.skyline === "dunes" || mood.skyline === "beach" ? "sand" : mood.skyline === "forest" ? "grass" : "asphalt";
  const y = -0.45;
  const sea = mood.skyline === "coast";
  if (sea) b.box("paint", cx, -7, cz, 900, 0.2, 900, 0x0d4a63);
  else if (mood.skyline === "island") b.box("paint", cx, 0.5, cz, 4000, 0.2, 4000, 0x23505a);
  else for (const s of [-1, 1]) {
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
    case "dunes":
      // Dunes to the edge of sight, and a few mesas standing in the haze.
      ring(22, 52, 26, (x, z, r) => b.ball("sand", x, -4, z, 34 + r * 16, 11 + r * 8, 26 + r * 14));
      ring(18, 110, 40, (x, z, r) => b.ball("sand", x, -6, z, 50 + r * 20, 20 + r * 12, 44));
      ring(9, 150, 70, (x, z, r, a, i) => {
        const h = 34 + r * 26;
        const w = 20 + hash(i, 5) * 20;
        b.cyl("paint", [x, h * 0.5, z], [x, h, z], w * 1.06, 0xa8704a, w, 11);
        b.cyl("paint", [x, h * 0.46, z], [x, h * 0.5, z], w * 1.12, 0x8a5638, w * 1.12, 11);
        b.cyl("paint", [x, 0, z], [x, h * 0.46, z], w * 1.9, 0xb98459, w * 1.12, 11);
        if (i % 2) b.cyl("paint", [x + w * 1.7, 0, z + a], [x + w * 1.7, h * 0.7, z + a], w * 0.4, 0xa8704a, w * 0.24, 8);
      });
      break;
    case "beach": {
      // The sea comes a little way up the sand.
      const shore = minZ + 8;
      b.box("paint", cx, 0.2, shore - 300, 900, 0.2, 600, 0x2f4348);
      for (let i = 0; i < 90; i++) {
        const row = i % 3;
        b.box("paint", cx - 90 + hash(i, 1) * 180, 0.31 + row * 0.004, shore - 0.5 - row * 3.2 - hash(i, 2) * 1.2, 3 + hash(i, 3) * 6, 0.02, 0.22 + hash(i, 4) * 0.4, 0xa9b8ba, (hash(i, 5) - 0.5) * 0.16);
      }
      for (let i = 0; i < 240; i++) b.box("paint", cx + (hash(i, 6) - 0.5) * 420, 0.31, shore - 16 - hash(i, 7) * 260, 2 + hash(i, 8) * 7, 0.03, 0.35, 0x7f9296, (hash(i, 9) - 0.5) * 0.3);
      // More boats on their way in.
      const boat = (x: number, z: number, k: number) => {
        b.box("paint", x, 1, z, 3.6 * k, 1.9 * k, 10 * k, 0x454f4c);
        b.box("paint", x, 1.5, z + 5.1 * k, 3.3 * k, 2.3 * k, 0.2, 0x525d59, 0, -0.2);
        b.box("paint", x, 2.2 * k, z - 3.6 * k, 2 * k, 1.4 * k, 1.8 * k, 0x3a4441);
        b.box("paint", x, 0.33, z - 8 * k, 2.6, 0.04, 7 * k, 0xa3b2b4);
      };
      for (let i = 0; i < 13; i++) boat(cx - 100 + i * 16 + hash(i, 1) * 9, minZ - 12 - hash(i, 2) * 62, 1);
      // Warships standing off, balloons over them.
      for (const [x, z, k] of [[-120, -190, 1.25], [-38, -230, 1.5], [52, -205, 1.2], [132, -240, 1.6], [0, -330, 1.9], [-190, -300, 1.7]] as const) {
        const hull_ = (dx: number, y: number, l: number, h: number, d: number, c: number) => b.box("paint", cx + x + dx * k, y * k, cz + z, l * k, h * k, d * k, c);
        hull_(0, 2.4, 62, 5.6, 8, 0x3d484c);
        hull_(-3, 7.4, 20, 4.6, 6, 0x4b575b);
        hull_(-6, 11.6, 8, 4, 5, 0x4b575b);
        hull_(8, 9.6, 3.4, 7, 3.4, 0x364044);
        for (const t_ of [-21, 20]) {
          hull_(t_, 6.6, 6, 2.2, 5, 0x465257);
          hull_(t_ + Math.sign(t_) * 6, 7.2, 8, 0.5, 0.6, 0x2c3538);
        }
        b.cyl("paint", [cx + x - 6 * k, 12 * k, cz + z], [cx + x - 6 * k, 25 * k, cz + z], 0.4, 0x364044, 0.16, 6);
        const [ux, uy, uz] = [cx + x + 20 * k, 62 + k * 14, cz + z - 8];
        b.ball("paint", ux, uy, uz, 7, 3.3, 3.3, 0x6d777a);
        for (const [fy, fz] of [[2.6, 0], [-1.6, 2.4], [-1.6, -2.4]] as const) b.ball("paint", ux - 6, uy + fy, uz + fz, 2.4, fy > 0 ? 1.9 : 0.9, fy > 0 ? 0.7 : 1.5, 0x656f72);
        b.cyl("wire", [cx + x + 10 * k, 6, cz + z], [cx + x + 20 * k, 60 + k * 14, cz + z - 8], 0.05, 0x22282a, 0.05, 4);
      }
      // Inland: hedges, a village and its church.
      ring(40, 40, 34, (x, z, r, a) => {
        if (Math.cos(a) < 0.2) return;
        const s = 3 + r * 2.4;
        b.cyl("paint", [x, 5, z], [x, 7 + s * 1.1, z], 0.5, 0x2a2018, 0.34, 8);
        for (let q = 0; q < 6; q++) b.ball("leaf", x + Math.cos(q * 1.1 + r * 6) * s * 0.6, 7 + s * (1.2 + 0.7 * hash(z, q)), z + Math.sin(q * 1.1 + r * 6) * s * 0.6, s * 0.6, s * 0.5, s * 0.6);
      });
      for (const s of [-1, 1]) for (let i = 0; i < 4; i++) b.ball("grass", cx + s * (hx + 62 + i * 42), -5, maxZ + 4 - i * 9, 44, 19 + i * 3, 46);
      b.box("plaster", cx - 24, 16, maxZ + 62, 7, 26, 7);
      b.cyl("paint", [cx - 24, 29, maxZ + 62], [cx - 24, 46, maxZ + 62], 4.8, 0x353640, 0.05, 8);
      for (let i = 0; i < 7; i++) {
        const x = cx - 52 + i * 15;
        const z = maxZ + 52 + hash(i, 3) * 14;
        b.box("plaster", x, 10, z, 9, 12, 7);
        b.gable("paint", x, 16, z, 9.8, 7.8, 3.8, true, 0x3a2f33);
      }
      break;
    }
    case "island": {
      // Surf where the sand goes under, whitecaps further out.
      for (let i = 0; i < 420; i++) {
        const a = hash(i, 1) * Math.PI * 2;
        const near = i < 190;
        const [s, c] = [Math.sin(a), Math.cos(a)];
        const k = near ? Math.min(hx / Math.max(Math.abs(s), 1e-3), hz / Math.max(Math.abs(c), 1e-3)) + 13 + hash(i, 2) * 9 : 150 + hash(i, 2) * 300;
        b.box("paint", cx + s * k, 0.61 + (i % 3) * 0.004, cz + c * k, 3 + hash(i, 3) * 7, 0.02, near ? 0.3 : 0.45, 0x9fb9bb, near ? a : 0.4 + hash(i, 4) * 0.3);
      }
      // Smaller rocks standing off it, and other islands in the haze.
      ring(20, 56, 50, (x, z, r, a, i) => b.box("rock", x, r - 0.4, z, 4 + r * 7, 3 + r * 5, 4 + hash(i, 6) * 6, undefined, a * 3, r * 0.3, 0.2));
      for (const [x, z, r, h] of [[-300, 170, 90, 34], [-210, 300, 120, 44], [90, 360, 110, 30], [340, 80, 100, 40], [260, -260, 130, 36], [-120, -350, 120, 28]] as const) {
        b.ball("paint", cx + x, -8, cz + z, r, h, r * 0.7, 0x4f6a5e);
        b.ball("paint", cx + x + r * 0.5, -8, cz + z + 12, r * 0.7, h * 0.7, r * 0.6, 0x5d7766);
      }
      // The light itself, out on the point where nobody can walk.
      const lx = maxX - 8;
      const lz = maxZ + 15;
      b.box("rock", lx, 1, lz, 15, 5, 13, undefined, 0.5, 0.06, 0.05);
      for (let k = 0; k < 6; k++) b.cyl("paint", [lx, 3 + k * 3.6, lz], [lx, 6.6 + k * 3.6, lz], 2.9 - k * 0.2, k % 2 ? 0xa83a28 : 0xe9e4d6, 2.7 - k * 0.2, 24);
      b.cyl("paint", [lx, 24.6, lz], [lx, 25, lz], 2.5, 0x2a2f33, 2.5, 24);
      b.cyl("glow", [lx, 25, lz], [lx, 27, lz], 1.1, [2.6, 2.1, 1.2], 1.1, 16);
      b.cyl("paint", [lx, 27, lz], [lx, 29, lz], 1.7, 0xa83a28, 0.1, 20);
      break;
    }
    case "coast": {
      // The rock the fort stands on, surf round its foot.
      ring(64, 8.5, 3, (x, z, r, a, i) => {
        b.box("rock", x, -5.6 + r * 1.8, z, 8 + r * 4, 7, 8 + r * 4, undefined, a + r, (r - 0.5) * 0.3, (hash(i, 8) - 0.5) * 0.3);
        for (let k = 0; k < 7; k++) {
          const t = a + (hash(i, k, 3) - 0.5) * 0.16;
          const out = 5 + hash(i, k, 4) * 7;
          b.box("paint", x + Math.sin(a) * out + Math.cos(a) * (k - 3) * 1.6, -6.88, z + Math.cos(a) * out - Math.sin(a) * (k - 3) * 1.6, 2.4 + hash(i, k, 5) * 3, 0.06, 0.5 + hash(i, k, 6) * 0.7, 0x9fc3cd, t);
        }
      });
      ring(26, 12, 26, (x, z, r, a, i) => {
        if (i % 3) return;
        b.box("rock", x, -6.4 + r, z, 5 + r * 5, 4 + r * 4, 5 + r * 4, undefined, a * 3, r * 0.3, 0.2);
      });
      // Whitecaps.
      for (let i = 0; i < 260; i++) {
        const a = hash(i, 1) * Math.PI * 2;
        const d = 60 + hash(i, 2) * 260;
        b.box("paint", cx + Math.sin(a) * d, -6.87, cz + Math.cos(a) * d, 2 + hash(i, 3) * 6, 0.05, 0.35, 0x8fb7c4, 0.5 + hash(i, 4) * 0.3);
      }
      // Headlands across the bay.
      for (const [x, z, r, h] of [[cx - 210, cz + 190, 90, 34], [cx - 120, cz + 245, 110, 48], [cx + 20, cz + 275, 90, 30], [cx + 230, cz - 170, 100, 40], [cx + 150, cz - 250, 120, 30]] as const) {
        b.ball("paint", x, -12, z, r, h, r * 0.7, 0x5d7466);
        b.ball("paint", x + r * 0.5, -12, z + 12, r * 0.7, h * 0.7, r * 0.6, 0x6a7f6c);
      }
      // Lighthouse on its own rock.
      const lx = minX - 46;
      const lz = maxZ + 52;
      b.box("rock", lx, -4, lz, 17, 9, 15, undefined, 0.5, 0.1, 0.08);
      b.box("rock", lx + 7, -6, lz - 5, 14, 6, 12, undefined, 1.2, -0.1, 0.1);
      const tower = [0xe9e4d6, 0xa83a28];
      for (let k = 0; k < 6; k++) b.cyl("paint", [lx, k * 4, lz], [lx, k * 4 + 4, lz], 3.4 - k * 0.24, tower[k % 2]!, 3.4 - (k + 1) * 0.24, 24);
      b.cyl("paint", [lx, 24, lz], [lx, 24.5, lz], 2.9, 0x2a2f33, 2.9, 24);
      b.cyl("glow", [lx, 24.5, lz], [lx, 26.8, lz], 1.3, [2.2, 1.9, 1.2], 1.3, 16);
      b.cyl("paint", [lx, 26.8, lz], [lx, 29, lz], 2, 0xa83a28, 0.1, 20);
      // Ships of the line at anchor.
      const ship = (x: number, z: number, k: number, turn: boolean) => {
        const P = (a: number, y: number, s = 0): [number, number, number] => (turn ? [x + s * k, -7 + y * k, z + a * k] : [x + a * k, -7 + y * k, z + s * k]);
        const bx = (a: number, y: number, l: number, h: number, w: number, c: number) => {
          const p = P(a, y);
          b.box("paint", p[0], p[1], p[2], (turn ? w : l) * k, h * k, (turn ? l : w) * k, c);
        };
        bx(0, 1.6, 34, 4, 8, 0x2a1e16);
        bx(0, 3, 34.2, 1, 8.2, 0xb78f45);
        bx(-14, 5, 8, 3.4, 7.4, 0x38291d);
        bx(14.5, 4.4, 6, 2.2, 6.4, 0x38291d);
        b.cyl("paint", P(17, 4.6), P(27, 8.6), 0.34 * k, 0x3a2a1c, 0.16 * k, 8);
        for (const [a, h] of [[-10, 22], [1, 27], [11, 23]] as const) {
          b.cyl("paint", P(a, 3), P(a, h), 0.4 * k, 0x3a2a1c, 0.18 * k, 8);
          for (const [y, w, t] of [[8.5, 14, 5.6], [15, 11, 4.6], [20, 7.6, 2.8]] as const) {
            if (y + t / 2 > h) continue;
            b.cyl("paint", P(a, y + t / 2, -w / 2), P(a, y + t / 2, w / 2), 0.15 * k, 0x3a2a1c, 0.15 * k, 6);
            // Canvas in three cloths, the middle one bellied out.
            for (const s of [-1, 0, 1]) {
              const c = P(a + (s ? 0.35 : 0.75), y, (s * w) / 3);
              b.box("paint", c[0], c[1], c[2], (turn ? w / 2.9 : 0.16) * k, t * (s ? 0.94 : 1) * k, (turn ? 0.16 : w / 2.9) * k, 0xe6dfcc, s * (turn ? -0.22 : 0.22) * (turn ? -1 : 1));
            }
          }
        }
      };
      ship(cx + 34, maxZ + 74, 1, false);
      ship(cx - 30, maxZ + 128, 0.9, false);
      ship(maxX + 96, cz + 22, 0.95, true);
      ship(cx - 20, minZ - 100, 1, false);
      break;
    }
    case "forest": {
      ring(70, 3, 9, (x, z, r) => fir(x, z, 12 + r * 9));
      ring(96, 13, 24, (x, z, r) => fir(x, z, 15 + r * 12));
      ring(110, 40, 34, (x, z, r) => fir(x, z, 17 + r * 14));
      ring(18, 110, 30, (x, z, r) => hill(x, z, 52 + r * 20, 34 + r * 26, 0x2f463c));
      ring(14, 170, 20, (x, z, r) => b.cyl("paint", [x, -4, z], [x + r * 8, 54 + r * 34, z], 62 + r * 20, 0x5b6f72, 2, 7));
      // Sawdust burner: an iron cone with a fire in it.
      const ux = cx - hx * 0.25;
      const uz = maxZ + 13;
      b.cyl("paint", [ux, 0, uz], [ux, 15, uz], 6.2, 0x5c3a28, 2.5, 22);
      b.ball("paint", ux, 15, uz, 2.55, 2, 2.55, 0x3b3f42);
      for (let k = 0; k < 4; k++) b.cyl("paint", [ux, 2.5 + k * 3.4, uz], [ux, 2.7 + k * 3.4, uz], 5.7 - k * 0.84, 0x2b2320, 5.65 - k * 0.84, 22);
      b.ball("glow", ux, 16.6, uz, 1.3, 0.5, 1.3, [4, 1.5, 0.4]);
      // Water tower over the boiler house side.
      const wx = cx + hx * 0.3;
      const wz = minZ - 9;
      for (const sx of [-1, 1]) for (const sz of [-1, 1]) b.cyl("paint", [wx + sx * 2.6, 0, wz + sz * 2.6], [wx + sx * 2, 10, wz + sz * 2], 0.2, 0x3b2c1f, 0.18, 7);
      b.cyl("paint", [wx, 10, wz], [wx, 15, wz], 3.3, 0x6a5138, 3.1, 22);
      for (const y of [10.5, 12.4, 14.3]) b.cyl("paint", [wx, y, wz], [wx, y + 0.14, wz], 3.34, 0x23282b, 3.34, 22);
      b.cyl("paint", [wx, 15, wz], [wx, 17.4, wz], 3.7, 0x39403f, 0.1, 22);
      chimney(cx + hx * 0.62, maxZ + 12, 24, 1.1);
      // Spar pole and boom for loading.
      gantry(maxX + 20, cz + 4, 17, true, 0x57452f);
      break;
    }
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
