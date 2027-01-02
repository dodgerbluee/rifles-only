import * as THREE from "three";
import { compileLayout, type LayoutSpec } from "./layout";
import type { World } from "../world";

/** Gun terrace, magazine roof and the gatehouse between them all stand this high. */
const TOP = 3;

/**
 * White sea fort. Ember lands at the west gate, Stone musters in the east yard.
 * A is up on the gun battery, B is down in the powder magazine. The gatehouse closes mid at
 * ground level, and its roof is the bridge from one site to the other.
 */
export const BASTION_SPEC: LayoutSpec = {
  id: "bastion",
  title: "Bastion",
  blurb: "Sea fort at noon. Plant the Wire at A or B.",
  theme: "dust",
  ground: "cobble",
  lintels: true,
  wallH: 4.6,
  bounds: { minX: -38, maxX: 38, minZ: -26, maxZ: 26 },
  buildings: [
    // Magazine. The hatch in its roof drops you on to the edge of B.
    { x: 8, z: -17, w: 16, d: 14, h: TOP, doors: [{ wall: "w" }, { wall: "n", at: -6 }, { wall: "n", at: 5 }, { wall: "e", at: 3 }], holes: [{ x: 3.2, z: -21.4, w: 2.6, d: 2.6 }] },
    // Gatehouse. Its doors are staggered, so nobody sees straight through mid.
    { x: 2, z: -2, w: 6, d: 16, h: TOP, doors: [{ wall: "w", at: -3 }, { wall: "e", at: 3 }, { wall: "s" }], windows: [{ wall: "w", at: 6 }] },
    // Guardhouse. Upstairs opens on to the battery.
    {
      x: -18.16, z: 9, w: 12, d: 8, floors: 2, interior: "empty",
      doors: [{ wall: "s", at: -3 }, { wall: "w" }, { wall: "e", at: 1.4, floor: 1, width: 2 }],
      windows: [{ wall: "s", at: 2.5, floor: 1 }, { wall: "w", floor: 1 }],
    },
    // Chart room, standing on the battery.
    { x: -3, z: 21.4, w: 8, d: 8, y: TOP, h: 3, doors: [{ wall: "w", at: -1.6 }, { wall: "e", at: -1.6 }], windows: [{ wall: "s" }] },
    { x: -16, z: -9.5, w: 12, d: 8, h: TOP, doors: [{ wall: "n", at: 3 }, { wall: "s", at: -3 }, { wall: "e" }], windows: [{ wall: "w" }] },
    // Sally port: the covered way to B.
    { x: -14, z: -21, w: 7, d: 9.6, h: TOP, doors: [{ wall: "w", at: 1.4, width: 3 }, { wall: "e", at: -1.4, width: 3 }] },
    { x: 24, z: -4.6, w: 8, d: 8.8, h: TOP, doors: [{ wall: "w", at: -2 }, { wall: "e", at: 2 }, { wall: "s" }], windows: [{ wall: "w", at: 2.4 }] },
  ],
  slabs: [
    { x: 5, z: 16, w: 34, d: 20, y: TOP, h: TOP, mat: "lime" },
    { x: -18.16, z: 9, w: 11.7, d: 7.7, y: 2.88, holes: [{ x: -21.9, z: 11.9, w: 2, d: 2 }] },
  ],
  ramps: [
    { x: -18, z: 17.4, w: 12, d: 6.4, rise: TOP, dir: "e" },
    { x: 27, z: 10.4, w: 10, d: 5.2, rise: TOP, dir: "w" },
  ],
  climbs: [
    { x: -22.9, z: 11.9, dir: "+x", height: 2.8, width: 1.7 },
    { x: -5.6, z: 4.3, dir: "+z", height: TOP, width: 2.4 },
    { x: 14, z: 4.3, dir: "+z", height: TOP, width: 2.4 },
  ],
  partitions: [
    // Parapets along the bridge and the battery's edge, broken where the stairs come up.
    { x: -0.9, z: -3.4, w: 0.4, d: 11.6, y: TOP, h: 1, mat: "lime" },
    { x: 4.9, z: -1, w: 0.4, d: 9.6, y: TOP, h: 1, mat: "lime" },
    { x: 9.4, z: 6.2, w: 5, d: 0.4, y: TOP, h: 1, mat: "lime" },
    { x: 19, z: 6.2, w: 5.4, d: 0.4, y: TOP, h: 1, mat: "lime" },
    { x: -9.6, z: 6.2, w: 4.4, d: 0.4, y: TOP, h: 1, mat: "lime" },
    { x: 21.8, z: 19.6, w: 0.4, d: 12.6, y: TOP, h: 1, mat: "lime" },
    // Powder store wall inside the magazine.
    { x: 8.6, z: -12.4, w: 0.4, d: 4.6, h: 2.84, mat: "lime" },
  ],
  cover: [
    { x: 4, z: 21.6, y: TOP, kind: "cannon", turn: true },
    { x: 9, z: 22.4, y: TOP, kind: "cannon", turn: true },
    { x: 14, z: 21.6, y: TOP, kind: "cannon", turn: true },
    { x: 13.6, z: 14, y: TOP, kind: "fullCrate" },
    { x: 15.3, z: 13.1, y: TOP, kind: "jumpCrate" },
    { x: 3, z: 12.4, y: TOP, kind: "low" },
    { x: -7.4, z: 12, y: TOP, kind: "jumpCrate" },

    { x: 12.6, z: -20.6, kind: "fullCrate" },
    { x: 4.4, z: -13.6, kind: "jumpCrate" },
    { x: 13.6, z: -14.6, kind: "crate" },

    { x: -9, z: 0.6, kind: "fullCrate" },
    { x: -10.8, z: 1, kind: "jumpCrate" },
    { x: -5, z: -6.6, kind: "low" },
    { x: -20.6, z: 0.4, kind: "cannon" },
    { x: -5.4, z: -18, kind: "fullCrate" },
    { x: -7, z: -15.6, kind: "jumpCrate" },
    { x: -23.6, z: -18, kind: "jumpCrate" },
    { x: -29.6, z: 12, kind: "fullCrate" },

    { x: 10.4, z: -3.4, kind: "fullCrate" },
    { x: 12.2, z: -3, kind: "jumpCrate" },
    { x: 17.6, z: 1.6, kind: "low" },
    { x: 20.6, z: -16.6, kind: "fullCrate" },
    { x: 24.4, z: -20, kind: "cannon" },
    { x: 33.2, z: 15, kind: "jumpCrate" },
  ],
  areas: [
    { x: 8, z: 16.6, w: 24, d: 18, name: "Battery" },
    { x: -3, z: 21.4, w: 8, d: 8, name: "Chart room" },
    { x: 8, z: -17, w: 16, d: 14, name: "Magazine" },
    { x: 2, z: -2, w: 6, d: 16, name: "Gatehouse" },
    { x: -18, z: 9, w: 12, d: 8, name: "Guardhouse" },
    { x: -18, z: 17.4, w: 12, d: 6.4, name: "Long ramp" },
    { x: 27, z: 10.4, w: 10, d: 5.2, name: "Yard ramp" },
    { x: -14, z: -21, w: 7, d: 9.6, name: "Sally port" },
    { x: -16, z: -9.5, w: 12, d: 8, name: "Stores" },
    { x: -13, z: -0.5, w: 24, d: 11, name: "Lower ward" },
    { x: 13, z: -2, w: 16, d: 16, name: "Upper ward" },
    { x: -33, z: 0, w: 10, d: 20, name: "Landing" },
    { x: 33, z: 0, w: 10, d: 18, name: "East yard" },
    { x: 24, z: -4.6, w: 8, d: 8.8, name: "Barracks" },
    { x: -5, z: -19, w: 11, d: 12, name: "Dry ditch" },
  ],
  sites: [
    { id: "loft", call: "A", name: "Battery", x: 8, z: 16.6, y: TOP, w: 6.4, d: 6 },
    { id: "well", call: "B", name: "Magazine", x: 8, z: -17.8, w: 6.4, d: 6 },
  ],
  plantSpawns: [[-35, 0], [-35, 2.4], [-35, -2.4], [-33.8, 1.2], [-33.8, -1.2]],
  watchSpawns: [[35, 0.8], [35, 3], [35, 5.2], [36.2, 1.9], [36.2, 4.1]],
  routes: [
    [[-34, 0], [-29, 8], [-27, 17.4], [-18, 17.4, 1.5], [-9, 16, 3], [0, 15, 3], [8, 16.6, 3]],
    [[-34, 0], [-26, 5], [-21, 2], [-9, 3], [-5.6, 4, 0], [-5.6, 8, 3], [2, 14, 3], [8, 16.6, 3]],
    [[-34, 0], [-28, -10], [-24, -20], [-14, -21], [-6, -21], [-2, -17], [8, -17.8]],
    [[-34, 0], [-26, -4], [-14, -3], [-3, -5], [2, -5], [2, -12], [8, -17.8]],
    [[35, 1.6], [34, 10], [27, 10.4, 1.5], [18, 11, 3], [8, 16.6, 3]],
    [[35, 1.6], [20, 2.6], [14, 3.6], [14, 8, 3], [8, 16.6, 3]],
    [[35, 1.6], [32, -12], [20, -13.6], [14, -16], [8, -17.8]],
    [[35, 1.6], [20, 2.6], [13, -6], [13, -12], [8, -17.8]],
    [[8, 16.6, 3], [2, 8, 3], [2, -4, 3], [2, -12, 3], [5, -18, 3]],
  ],
  lamps: [[-26, -12], [20, -8], [-24, 2.6], [31, 16]],
  lights: [[8, -17.6, 2.45], [2, -1, 2.45], [-14, -21, 2.45], [-16, -9.5, 2.45]],
};

export function buildBastion(scene: THREE.Scene): World {
  return compileLayout(scene, BASTION_SPEC);
}
