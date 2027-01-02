import * as THREE from "three";
import { landAt, type LandSpec, type Lane, type Pad } from "../land";
import type { World } from "../world";
import { compileLayout, type BuildingSpec, type CoverKind, type CoverSpec, type LayoutSpec } from "./layout";

/**
 * The battle royale island. Eight places to drop, each worth a fight, with woods, walls and dunes
 * to cross between them. Nothing here belongs to a side: no sites, no spawns, just boxes.
 */
const BOUNDS = { minX: -86, maxX: 86, minZ: -74, maxZ: 74 };
/** Beach height. The sea lies a little under it. */
const SHORE = 1.5;
/** Upper floor of a tower. */
const UP = 2.88;

const HILLS: LandSpec["hills"] = [
  // The island itself: high and flat in the middle, down to sand all round.
  { x: 0, z: 0, rx: 92, rz: 80, h: 2.8, top: 0.7 },
  // Fort hill.
  { x: -52, z: 42, rx: 32, rz: 27, h: 10.5, top: 0.42 },
  // The light stands on the other one.
  { x: 60, z: 48, rx: 25, rz: 23, h: 8.4, top: 0.36 },
  // Long ridge between the village and the south shore.
  { x: 16, z: -25, rx: 30, rz: 10, h: 6.8, top: 0.2, turn: 0.16 },
  { x: -26, z: -21, rx: 15, rz: 11, h: 6.4, top: 0.2, turn: -0.4 },
  // Knolls: somewhere to shoot from, and to be shot at on.
  { x: 30, z: 31, rx: 14, rz: 12, h: 6.6, top: 0.2 },
  { x: -14, z: 50, rx: 17, rz: 12, h: 6, top: 0.25 },
  { x: 73, z: -32, rx: 12, rz: 12, h: 5.6, top: 0.2 },
  { x: -75, z: -14, rx: 12, rz: 14, h: 5.8, top: 0.2 },
  { x: 24, z: 62, rx: 13, rz: 9, h: 4.6, top: 0.2 },
  { x: -28, z: -60, rx: 14, rz: 9, h: 4.6, top: 0.2 },
  // The quarry is dug out of the west side.
  { x: -52, z: 2, rx: 19, rz: 16, h: -3.2, top: 0.5 },
];

const BARE: LandSpec = { base: SHORE, hills: HILLS, margin: 44, rise: { n: -SHORE, s: -SHORE, e: -SHORE, w: -SHORE }, mat: "sand" };
const ground = (x: number, z: number) => landAt(BARE, BOUNDS, x, z);
const level = (x: number, z: number, w: number, d: number, side = 5, y = ground(x, z)): Pad => ({ x, z, w, d, side, y });
/** A track laid on the ground as it is, so it climbs and falls with it. */
const track = (path: [number, number][], w = 3.4): Lane => ({
  path: path.flatMap(([x, z], i): [number, number, number][] => {
    const next = path[i + 1];
    if (!next) return [[x, z, ground(x, z)]];
    const n = Math.max(1, Math.round(Math.hypot(next[0] - x, next[1] - z) / 6));
    return Array.from({ length: n }, (_, k) => {
      const px = x + ((next[0] - x) * k) / n;
      const pz = z + ((next[1] - z) * k) / n;
      return [px, pz, ground(px, pz)];
    });
  }),
  w,
  side: 3,
  mat: "dirt",
});

const PADS: Pad[] = [
  level(0, 4, 44, 34, 7),
  level(-52, 42, 21, 18, 6),
  level(60, 48, 17, 16, 5),
  level(64, 0, 26, 32, 6, 2.5),
  level(46, -46, 34, 26, 6),
  level(2, -56, 34, 13, 5),
  level(-54, -44, 32, 24, 6),
  level(-52, 2, 19, 15, 4),
  level(-8, 64, 10, 8, 4),
];

const LAND: LandSpec = {
  ...BARE,
  rough: 0.35,
  over: { y: 2.5, mat: "grass" },
  pads: PADS,
  lanes: [
    track([[-22, 4], [-34, 3], [-43, 2]]),
    track([[-18, 20], [-28, 30], [-41, 38]]),
    track([[22, 6], [38, 3], [52, 1]]),
    track([[18, 20], [28, 42], [44, 48], [52, 48]]),
    track([[20, -12], [41, -16], [46, -33]]),
    track([[-4, -13], [-6, -30], [-4, -49]]),
    track([[-20, -12], [-40, -24], [-50, -32]]),
    track([[60, -16], [58, -28], [56, -35]]),
    track([[-52, -7], [-60, -20], [-56, -32]]),
  ],
};

type Side = "n" | "s" | "e" | "w";
const door = (wall: Side, at = 0, width = 2) => ({ wall, at, width });
const win = (wall: Side, at = 0, width = 1.7) => ({ wall, at, width });
/** One storey, two ways in, pitched roof. */
const house = (x: number, z: number, w: number, d: number, mat: BuildingSpec["mat"], doors: BuildingSpec["doors"], windows: BuildingSpec["windows"], h = 3): BuildingSpec => ({ x, z, w, d, h, mat, doors, windows });
/** Two storeys with the stair inside and a window on every side upstairs. */
const tower = (x: number, z: number, mat: BuildingSpec["mat"], way: Side): BuildingSpec => ({
  x, z, w: 5.4, d: 5.4, floors: 2, interior: "empty", mat, doors: [door(way, -1.1)],
  windows: (["n", "s", "e", "w"] as const).map((wall) => ({ wall, floor: 1, width: 2.4 })),
});

const TOWERS = [
  { ...tower(-45, 48, "lime", "s"), y: ground(-52, 42) },
  { ...tower(65, 53, "plaster", "s"), y: ground(60, 48) },
  { ...tower(-63, -36, "wood", "s"), y: ground(-54, -44) },
];

const VILLAGE = ground(0, 4);

const BUILDINGS: BuildingSpec[] = [
  // Kirk, the village in the middle.
  house(0, 14.5, 9, 13, "lime", [door("s", 0, 2.6), door("e", 3.6)], [win("e", -2.6), win("w", 3), win("w", -3)], 4.6),
  house(-14, 15, 9, 8, "plaster", [door("s", 1.6), door("e", -1.6)], [win("w", 0), win("n", -1.6), win("s", -2)]),
  house(14.6, 14, 9, 8.4, "brick", [door("w", -1.6), door("s", 2)], [win("e", 0), win("n", 1.6), win("s", -1.8)]),
  house(-15.4, 0, 8, 9, "brick", [door("e", 2), door("s", -1)], [win("w", 1.6), win("n", 0), win("e", -2)]),
  house(15.6, -1, 8, 10, "plaster", [door("w", -2), door("n", 1)], [win("e", 2), win("s", 0), win("w", 2)]),
  house(-5.6, -8.6, 10, 7, "plaster", [door("n", 2), door("w", 0)], [win("s", -2.4), win("s", 2), win("n", -2.4)]),
  house(7, -8.2, 8, 7.4, "lime", [door("n", -1.6), door("e", 1)], [win("s", 0), win("n", 1.9)]),
  // The fort, open to the sky.
  { x: -54, z: 40.6, w: 15, d: 12, h: 2.9, roof: false, mat: "lime", doors: [door("s", 3, 2.4), door("e", 2.4, 2.4), door("w", -3, 2.4)], windows: [win("s", -3.4, 3), win("n", -3.6, 2.6), win("n", 3, 2.6), win("w", 2.6, 2.4)] },
  // Keepers' cottages.
  house(56, 43.6, 8, 6.4, "plaster", [door("n", 1.6), door("w", 0)], [win("s", -1.6), win("s", 1.8), win("e", 0)]),
  house(54.6, 53.4, 7, 6, "plaster", [door("s", 1), door("e", 0)], [win("n", 0), win("w", 0)]),
  // Two sheds on the quay.
  house(60, 9, 13, 9.6, "metal", [door("w", 1, 3), door("s", 3.4, 3)], [win("n", -3), win("n", 3), win("e", 0)], 4.2),
  house(62, -9, 11, 9, "metal", [door("n", -2.6, 3), door("w", -1.4, 2.6)], [win("e", 1), win("s", 2), win("s", -2.6)], 4.2),
  // Farm.
  house(38, -44, 9, 12, "wood", [door("e", 2.6, 3), door("s", 0, 2.6)], [win("w", 3), win("w", -3), win("n", 0)], 4.4),
  house(54, -51, 10, 7.6, "plaster", [door("n", -2), door("w", 1.4)], [win("s", -2.4), win("s", 2.4), win("e", 0), win("n", 2.4)]),
  // Gun battery on the south shore.
  { x: -9, z: -57, w: 8, d: 6, h: 2.7, mat: "lime", doors: [door("n", 1.6)], windows: [win("s", 0, 4.4), win("e", 0, 1.6)] },
  { x: 13, z: -57, w: 8, d: 6, h: 2.7, mat: "lime", doors: [door("n", -1.6)], windows: [win("s", 0, 4.4), win("w", 0, 1.6)] },
  // Loggers' camp.
  house(-48, -38, 9, 6.6, "wood", [door("s", 2), door("e", 0)], [win("n", -2), win("n", 2), win("w", 0)]),
  house(-59, -50, 8, 7, "wood", [door("e", -1), door("n", 1)], [win("s", 0), win("w", 1)]),
  // Quarry office, and a hut on the north shore.
  house(-58, 5, 6.4, 6, "brick", [door("e", 0), door("s", 1)], [win("n", 0), win("w", 0)]),
  house(-8, 64, 7, 6, "wood", [door("s", 1), door("e", 0)], [win("n", 0), win("w", 0)]),
  ...TOWERS,
];

const WALLS: NonNullable<LayoutSpec["partitions"]> = [
  // Village walls, low enough to shoot over.
  { x: -7, z: 2.4, w: 5, d: 0.45, h: 1.15, mat: "lime" },
  { x: 7.4, z: 3, w: 4.4, d: 0.45, h: 1.15, mat: "lime" },
  { x: -21.4, z: 9.4, w: 0.45, d: 5, h: 1.15, mat: "lime" },
  { x: 21.6, z: 7, w: 0.45, d: 5, h: 1.15, mat: "lime" },
  { x: 0, z: 3, w: 1.9, d: 1.9, h: 0.9, mat: "lime" },
  // A broken wall across the fort.
  { x: -51.6, z: 43.6, w: 0.45, d: 4.4, h: 2, mat: "lime" },
  { x: -57.6, z: 38, w: 4, d: 0.45, h: 1.2, mat: "lime" },
  // Field walls.
  { x: 45, z: -37.4, w: 9, d: 0.5, h: 1.15, mat: "lime" },
  { x: 60.6, z: -41, w: 0.5, d: 8, h: 1.15, mat: "lime" },
  { x: 47, z: -56.6, w: 8, d: 0.5, h: 1.15, mat: "lime" },
  { x: 30, z: -50, w: 0.5, d: 8, h: 1.15, mat: "lime" },
  { x: 30, z: 12, w: 8, d: 0.5, h: 1.15, mat: "lime" },
  { x: -30, z: 14, w: 0.5, d: 8, h: 1.15, mat: "lime" },
  { x: 8, z: 32, w: 9, d: 0.5, h: 1.15, mat: "lime" },
  { x: 36, z: -12, w: 0.5, d: 7, h: 1.15, mat: "lime" },
];

const c = (x: number, z: number, kind: CoverKind, turn = false): CoverSpec => ({ x, z, kind, turn });
const COVER: CoverSpec[] = [
  // Village
  c(-4.6, -1.6, "truck"), c(8.6, -2.4, "jumpCrate"), c(-9.4, 7.6, "fullCrate"), c(8, 8, "crate"), c(20.4, 20, "logs", true), c(-20.6, -6.6, "jumpCrate"), c(1.4, -14.4, "sandbags"),
  // Fort
  c(-49, 37.4, "jumpCrate"), c(-57.6, 43.4, "crate"), c(-43, 40, "sandbags", true), c(-54, 31.6, "sandbags"), c(-65, 41, "boulder", true), c(-46.6, 54, "rock"),
  // Light
  c(61.4, 47.8, "fullCrate"), c(51, 46.6, "rock", true), c(66.6, 45, "sandbags"), c(59.6, 57.4, "boulder"),
  // Quay
  c(70, 4, "truck", true), c(71, -5, "fullCrate"), c(73.4, -3.4, "jumpCrate"), c(53.6, 0, "fullCrate"), c(51.4, 1.4, "crate"), c(66, 0.4, "logs"), c(75, 11, "fullCrate"), c(71.6, 13.6, "jumpCrate"), c(62, 9.4, "fullCrate"), c(64.6, -11, "jumpCrate"),
  // Farm
  c(46, -47, "truck"), c(38.6, -47.6, "jumpCrate"), c(49.4, -42, "logs"), c(58.6, -45.4, "crate"), c(35.4, -35, "boulder"), c(61, -55, "logs", true),
  // Battery
  c(2, -58.4, "cannon", true), c(-16, -59.6, "cannon", true), c(20.4, -59.6, "cannon", true), c(2, -53, "sandbags"), c(-3, -60.6, "sandbags"), c(7, -60.6, "sandbags"),
  c(-20, -68, "hedgehog"), c(-8, -69, "hedgehog"), c(4, -68, "tooth"), c(15, -69, "hedgehog"), c(28, -67, "tooth"), c(38, -68, "hedgehog"),
  // Camp
  c(-53, -44, "logs"), c(-47, -48, "logs", true), c(-62, -43.4, "logs", true), c(-54, -33, "jumpCrate"), c(-43.4, -43, "fullCrate"), c(-51, -52.6, "logs"),
  // Quarry
  c(-47, -1, "boulder"), c(-50, 6.4, "boulder", true), c(-55, -2.6, "rock"), c(-44.6, 5, "rock", true), c(-52, 1.6, "truck"), c(-60, -3.4, "fullCrate"),
  // North shore
  c(-2, 60.6, "jumpCrate"), c(-14, 60, "rock"), c(10, 67, "hedgehog"), c(-26, 67, "tooth"), c(34, 67, "boulder"),
];

const noise = (i: number, k: number) => {
  const s = Math.sin(i * 127.1 + k * 311.7) * 43758.5453;
  return s - Math.floor(s);
};
const inRect = (x: number, z: number, r: { x: number; z: number; w: number; d: number }, pad: number) => Math.abs(x - r.x) < r.w / 2 + pad && Math.abs(z - r.z) < r.d / 2 + pad;
function offRoad(x: number, z: number, gap: number) {
  for (const l of LAND.lanes ?? []) {
    for (let i = 1; i < l.path.length; i++) {
      const [ax, az] = l.path[i - 1]!;
      const [bx, bz] = l.path[i]!;
      const t = Math.max(0, Math.min(1, ((x - ax) * (bx - ax) + (z - az) * (bz - az)) / ((bx - ax) ** 2 + (bz - az) ** 2)));
      if (Math.hypot(x - ax - (bx - ax) * t, z - az - (bz - az) * t) < gap) return false;
    }
  }
  return true;
}

/** Boulders across the open ground: no more than a short run from one to the next. */
function scatterRocks() {
  const out: CoverSpec[] = [];
  const solid = [...BUILDINGS, ...WALLS];
  let i = 0;
  for (let gx = BOUNDS.minX + 8; gx < BOUNDS.maxX - 5; gx += 13) {
    for (let gz = BOUNDS.minZ + 8; gz < BOUNDS.maxZ - 5; gz += 13) {
      i++;
      const x = Math.round((gx + (noise(i, 1) - 0.5) * 8) * 10) / 10;
      const z = Math.round((gz + (noise(i, 2) - 0.5) * 8) * 10) / 10;
      if (PADS.some((p) => inRect(x, z, p, 1)) || !offRoad(x, z, 4.4)) continue;
      if (solid.some((r) => inRect(x, z, r, 3.4)) || COVER.some((o) => Math.hypot(o.x - x, o.z - z) < 6)) continue;
      const r = noise(i, 3);
      out.push(c(x, z, r < 0.42 ? "boulder" : r < 0.86 ? "rock" : "logs", noise(i, 4) > 0.5));
    }
  }
  return out;
}
const ROCKS = scatterRocks();

/** Thick woods in the south-west and behind the light, a few trees everywhere else. */
function plantTrees() {
  const out: [number, number][] = [];
  const solid = [...BUILDINGS, ...WALLS];
  let i = 0;
  for (let gx = BOUNDS.minX + 7; gx < BOUNDS.maxX - 6; gx += 4.3) {
    for (let gz = BOUNDS.minZ + 7; gz < BOUNDS.maxZ - 6; gz += 4.3) {
      i++;
      const x = Math.round((gx + (noise(i, 5) - 0.5) * 3.4) * 10) / 10;
      const z = Math.round((gz + (noise(i, 6) - 0.5) * 3.4) * 10) / 10;
      const wood = Math.max(0, 1 - Math.hypot(x + 42, z + 42) / 36) * 3 + Math.max(0, 1 - Math.hypot(x - 34, z - 50) / 21) * 2.6 + Math.max(0, 1 - Math.hypot(x + 26, z - 54) / 20) * 2 + 0.05;
      if (noise(i, 7) > Math.min(0.8, wood) || ground(x, z) < 2.9) continue;
      if (PADS.some((p) => inRect(x, z, p, -3)) || !offRoad(x, z, 3.2)) continue;
      if (solid.some((r) => inRect(x, z, r, 2.2)) || [...COVER, ...ROCKS].some((o) => Math.hypot(o.x - x, o.z - z) < 3)) continue;
      out.push([x, z]);
    }
  }
  return out;
}

const LOOT: [number, number, number?][] = [
  // Kirk
  [0, 19], [2.6, 10.6], [-16, 17], [-11.6, 12.6], [16.4, 16], [12, 12], [-17, 2.4], [-13.4, -2.8], [17.4, -4], [13.6, 2.4], [-8.6, -10.4], [8.6, -10],
  // Fort
  [-59.4, 44.8], [-48.8, 44.8], [-55, 36.4], [-46.6, 49.8, UP], [-43.4, 46],
  // Light
  [58, 42.4], [53, 55], [66.6, 54.6, UP], [63.4, 51],
  // Quay
  [56, 11.6], [64, 6.2], [58.6, -11.6], [66, -7.2], [76, 1],
  // Farm
  [36, -40.4], [40, -48.4], [57, -52.6], [51, -49.6], [46, -41],
  // Battery
  [-11.4, -58.4], [-6.6, -55.6], [15.4, -58.4], [10.4, -55.6],
  // Camp
  [-50.6, -39.4], [-45.6, -36.6], [-61, -48.4], [-57, -52], [-64.4, -34.2, UP],
  // Quarry
  [-59.4, 6.4], [-46, 2], [-54.4, -4.8],
  // North shore, and off the beaten track
  [-10, 65.4], [-6, 62.4], [30, 31], [73, -32], [-75, -14], [16, -25], [-26, -21],
];

export const SKERRY_SPEC: LayoutSpec = {
  id: "skerry",
  title: "Skerry",
  blurb: "Battle royale. Drop with a knife, open boxes, be the last one standing.",
  theme: "stone",
  lintels: true,
  bounds: BOUNDS,
  land: LAND,
  buildings: BUILDINGS,
  slabs: TOWERS.flatMap((t) => [
    { x: t.x, z: t.z, w: 5.1, d: 5.1, y: t.y + UP, holes: [{ x: t.x + 1.7, z: t.z - 0.5, w: 1.7, d: 2.5 }], mat: "wood" as const },
    { x: t.x, z: t.z, w: 5.1, d: 5.1, y: t.y + 0.04, h: 0.04, mat: "dirt" as const },
  ]),
  climbs: TOWERS.map((t) => ({ x: t.x + 1.7, z: t.z - 1, dir: "+z" as const, height: 2.8, width: 1.5, startY: t.y })),
  partitions: WALLS,
  cover: [...COVER, ...ROCKS],
  loot: LOOT,
  trees: plantTrees(),
  areas: [
    { x: 0, z: 14.5, w: 10, d: 14, name: "Kirk church" },
    { x: 0, z: 4, w: 46, d: 38, name: "Kirk" },
    { x: -52, z: 42, w: 32, d: 28, name: "The Fort" },
    { x: 60, z: 48, w: 28, d: 26, name: "The Light" },
    { x: 66, z: 0, w: 34, d: 36, name: "The Quay" },
    { x: 46, z: -46, w: 38, d: 30, name: "The Farm" },
    { x: 2, z: -58, w: 50, d: 22, name: "The Battery" },
    { x: -54, z: -44, w: 38, d: 30, name: "Loggers' camp" },
    { x: -52, z: 2, w: 28, d: 24, name: "The Quarry" },
    { x: -6, z: 62, w: 34, d: 18, name: "North shore" },
    { x: 0, z: -24, w: 76, d: 20, name: "The Ridge" },
    { x: 0, z: 0, w: 172, d: 148, name: "Skerry" },
  ],
  sites: [],
  // Nobody starts on the ground; these are only where a body waits before the plane leaves.
  plantSpawns: [[0, -1, VILLAGE], [2, -1, VILLAGE], [-2, 1, VILLAGE], [2, 1, VILLAGE], [0, 6, VILLAGE]],
  watchSpawns: [[0, -1, VILLAGE], [2, -1, VILLAGE], [-2, 1, VILLAGE], [2, 1, VILLAGE], [0, 6, VILLAGE]],
  routes: [],
  lamps: [[-9.6, 4.4], [10.4, 4.6], [52.6, 4.4], [-46, 36]],
};

/** What the sea stands at. Nobody can reach it; it is there to be looked at. */
export const SEA_Y = 0.6;

export function buildSkerry(scene: THREE.Scene): World {
  const world = compileLayout(scene, SKERRY_SPEC);
  // People fall out of the sky onto these roofs, so the pitch has to be there to land on.
  for (const b of BUILDINGS) {
    if (b.roof === false || b.floors) continue;
    const top = lidOf(world, b);
    if (top === null) continue;
    const { w, d, rise, alongX } = pitch(b);
    for (const s of [-1, 1]) {
      const [x0, x1] = alongX ? [b.x - w / 2, b.x + w / 2] : s < 0 ? [b.x - w / 2, b.x] : [b.x, b.x + w / 2];
      const [z0, z1] = !alongX ? [b.z - d / 2, b.z + d / 2] : s < 0 ? [b.z - d / 2, b.z] : [b.z, b.z + d / 2];
      world.colliders.push({
        min: new THREE.Vector3(x0, top, z0),
        max: new THREE.Vector3(x1, top + rise, z1),
        walk: true,
        shot: true,
        ramp: { axis: alongX ? "z" : "x", y0: s < 0 ? top : top + rise, y1: s < 0 ? top + rise : top },
      });
    }
  }
  return world;
}

/** Same pitch the picture uses, in gfx/dress.ts. */
export function pitch(b: { w: number; d: number }) {
  return { w: b.w + 0.9, d: b.d + 0.9, rise: Math.min(b.w, b.d) * 0.27, alongX: b.w >= b.d };
}

/** Where the flat lid of a house ended up, once it was stood on the ground. */
function lidOf(world: World, b: BuildingSpec) {
  let best: number | null = null;
  for (const k of world.colliders) {
    if (k.land || !k.walk || k.max.y - k.min.y > 0.2 || k.max.x - k.min.x < b.w - 1 || k.max.z - k.min.z < b.d - 1) continue;
    if (Math.abs((k.min.x + k.max.x) / 2 - b.x) > 0.1 || Math.abs((k.min.z + k.max.z) / 2 - b.z) > 0.1) continue;
    if (best === null || k.max.y > best) best = k.max.y;
  }
  return best;
}
