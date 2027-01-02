import * as THREE from "three";
import { compileLayout, type LayoutSpec } from "./layout";
import type { World } from "../world";

/** Saw hall gallery, catwalk and upstairs office. */
const LOFT = 2.88;

/**
 * Timber mill in the pines. Ember comes up the log road from the east, Stone from the west camp.
 * A is the floor of the tall saw hall, under a gallery. B is a drying shed open on every side.
 * The log yard runs between them, crossed by a catwalk from the office to the gallery.
 */
export const SAWMILL_SPEC: LayoutSpec = {
  id: "sawmill",
  title: "Sawmill",
  blurb: "Forest mill in morning mist. Plant the Wire at A or B.",
  theme: "stone",
  ground: "dirt",
  rim: "wood",
  lintels: true,
  wallH: 4,
  bounds: { minX: -38, maxX: 38, minZ: -27, maxZ: 27 },
  buildings: [
    // Saw hall.
    {
      x: -12, z: 15, w: 20, d: 16, floors: 2, interior: "empty", mat: "brick",
      doors: [{ wall: "e", at: 1, width: 3 }, { wall: "s", at: 5, width: 3 }, { wall: "w", at: 1.6, width: 2.6 }, { wall: "e", at: -5, floor: 1, width: 2 }],
      windows: [{ wall: "s", at: -4.5, width: 2.4 }, { wall: "s", at: -2, floor: 1, width: 3 }, { wall: "s", at: 6, floor: 1, width: 3 }, { wall: "w", at: -4, floor: 1 }, { wall: "n", at: 0, floor: 1, width: 3 }],
    },
    // Office over the yard.
    {
      x: 9, z: 13, w: 8, d: 8, floors: 2, interior: "empty", mat: "brick",
      doors: [{ wall: "e", at: 1.6, width: 2 }, { wall: "s", at: -1.6, width: 2 }, { wall: "w", at: -3, floor: 1, width: 1.6 }],
      windows: [{ wall: "s", floor: 1, width: 2.4 }, { wall: "e", at: -1, floor: 1 }],
    },
    // Boiler house, in the middle of everything.
    { x: 2, z: -4.5, w: 10, d: 9, h: 3.8, mat: "plaster", doors: [{ wall: "e", at: 2.4 }, { wall: "w", at: -2 }, { wall: "s", at: 2.6 }], windows: [{ wall: "n", at: -1 }] },
    // Drying shed: mostly doorway.
    {
      x: -12, z: -16.5, w: 19, d: 12, h: 3.4, mat: "wood",
      doors: [
        { wall: "n", at: -6.2, width: 4 }, { wall: "n", at: 0, width: 4 }, { wall: "n", at: 6.2, width: 4 },
        { wall: "e", width: 5 }, { wall: "w", width: 5 }, { wall: "s", at: 4, width: 3 },
      ],
    },
    { x: 19, z: -13, w: 12, d: 8, h: 3, mat: "brick", doors: [{ wall: "e" }, { wall: "w", at: -1.4 }, { wall: "n", at: -3 }], windows: [{ wall: "n", at: 3 }] },
    { x: 22, z: 14.5, w: 10, d: 8, h: 3, mat: "brick", doors: [{ wall: "e", at: -1 }, { wall: "w", at: 1.4 }, { wall: "s", at: -2 }] },
    { x: -25, z: -3, w: 6, d: 7, h: 3, mat: "brick", doors: [{ wall: "w" }, { wall: "e", at: 1 }] },
  ],
  slabs: [
    { x: -12, z: 20.9, w: 19.7, d: 4.1, y: LOFT },
    { x: -3.9, z: 12.99, w: 3.5, d: 11.7, y: LOFT },
    { x: 1.5, z: 10, w: 6.7, d: 1.8, y: LOFT },
    { x: 9, z: 13, w: 7.7, d: 7.7, y: LOFT, holes: [{ x: 11.9, z: 15.4, w: 1.8, d: 2 }] },
  ],
  climbs: [
    { x: -19.6, z: 17.25, dir: "+z", height: 2.8, width: 1.9 },
    { x: 11.9, z: 14.2, dir: "+z", height: 2.8, width: 1.5 },
  ],
  partitions: [
    // Gallery rail.
    { x: -12, z: 18.95, w: 12.4, d: 0.12, y: LOFT, h: 0.95, mat: "wood" },
    { x: -5.6, z: 14.4, w: 0.12, d: 9, y: LOFT, h: 0.95, mat: "wood" },
  ],
  cover: [
    { x: -14.4, z: 9.4, kind: "low" },
    { x: -8, z: 16.6, kind: "fullCrate" },
    { x: -18.6, z: 12, kind: "jumpCrate" },
    { x: -12, z: 20.6, kind: "logs" },

    { x: -17.4, z: -20.2, kind: "fullCrate" },
    { x: -7, z: -13.6, kind: "jumpCrate" },
    { x: -17.6, z: -13, kind: "crate" },
    { x: -5.2, z: -20.4, kind: "fullCrate" },

    { x: 14.6, z: 2.5, kind: "logs", turn: true },
    { x: 3, z: 4.6, kind: "logs" },
    { x: -9, z: 1.6, kind: "logs", turn: true },
    { x: 1, z: -13.8, kind: "jumpCrate" },
    { x: -18, z: 3.4, kind: "low" },
    { x: 10.6, z: -3.6, kind: "fullCrate" },
    { x: 24, z: 3, kind: "truck" },
    { x: 9, z: -17.4, kind: "fullCrate" },
    { x: 3.4, z: -24, kind: "logs", turn: true },
    { x: 18, z: -22, kind: "logs" },
    { x: 29.4, z: -6, kind: "fullCrate" },
    { x: 15, z: 22, kind: "logs" },
    { x: 1.4, z: 20, kind: "fullCrate" },
    { x: -27, z: 16, kind: "logs", turn: true },
    { x: -27, z: -17, kind: "logs", turn: true },
    { x: -26.4, z: 5, kind: "fullCrate" },
  ],
  areas: [
    { x: -12, z: 15, w: 20, d: 16, name: "Saw hall" },
    { x: 9, z: 13, w: 8, d: 8, name: "Office" },
    { x: 1.5, z: 14, w: 7, d: 24, name: "Catwalk" },
    { x: 2, z: -4.5, w: 10, d: 9, name: "Boiler house" },
    { x: -12, z: -16.5, w: 19, d: 12, name: "Drying shed" },
    { x: 19, z: -13, w: 12, d: 8, name: "Bunkhouse" },
    { x: 22, z: 14.5, w: 10, d: 8, name: "Tool store" },
    { x: 0, z: 3, w: 40, d: 8, name: "Log yard" },
    { x: 33, z: 0, w: 10, d: 20, name: "Log road" },
    { x: -34, z: 0, w: 8, d: 24, name: "West camp" },
    { x: 8, z: -21.5, w: 24, d: 10, name: "Tree line" },
  ],
  sites: [
    { id: "loft", call: "A", name: "Saw hall", x: -12.6, z: 14, w: 6.4, d: 6 },
    { id: "well", call: "B", name: "Drying shed", x: -12, z: -17, w: 6.4, d: 6 },
  ],
  plantSpawns: [[34, 0], [34, 2.4], [34, -2.4], [32, 1.2], [32, -1.2]],
  watchSpawns: [[-35, 0], [-35, 2.4], [-35, -2.4], [-35, 4.8], [-36.2, 1.2]],
  routes: [
    [[34, 0], [28, 6.6], [18, 6.6], [7, 7], [0, 14], [-4, 16], [-12.6, 14]],
    [[34, 0], [22, 0], [10, 1.6], [-4, 2.6], [-7, 5], [-7, 10], [-12.6, 14]],
    [[34, 0], [30, 20], [20, 21], [8, 20], [0, 16], [-12.6, 14]],
    [[34, 0], [30, -18], [14, -19], [0, -16.5], [-12, -17]],
    [[34, 0], [22, -6], [12, -7], [6, -11], [0, -12], [-5.8, -10], [-12, -17]],
    [[-34, 0], [-30, 10], [-25, 16.6], [-18, 16], [-12.6, 14]],
    [[-34, 0], [-22, 3], [-8, 5.4], [-7, 10], [-12.6, 14]],
    [[-34, 0], [-32, -10], [-24, -16], [-12, -17]],
    [[-34, 0], [-22, 1], [-18, -8], [-12, -12], [-12, -17]],
    [[11, 12, 2.88], [6, 10, 2.88], [-3, 10, 2.88], [-4, 20, 2.88], [-16, 21, 2.88]],
  ],
  lamps: [[-22, 4.4], [9, 8], [26.5, 8.6], [-24, -9], [27, 20]],
  lights: [[-12.6, 13, 4.6], [-12, -16.5, 2.7], [2, -4.5, 2.85]],
  trees: [[35, 12], [34, -14], [26, -23], [11, -24], [-1, -24.6], [-32, 20], [-35, -12], [-31, -22], [-24, 24.4], [34, 23], [24, 23.6], [-22, -24.6]],
};

export function buildSawmill(scene: THREE.Scene): World {
  return compileLayout(scene, SAWMILL_SPEC);
}
