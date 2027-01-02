import * as THREE from "three";
import { compileLayout, type LayoutSpec } from "./layout";
import type { World } from "../world";

/** First floors, and the chapel's gallery. */
const UP = 2.88;

/**
 * A Norman village. Ember comes in by the south-east lane, Stone holds the north-west corner, so
 * each site is about as far from one as from the other. A is the chapel, B the walled gardens.
 * The square between them is small, and the town hall's upper windows look over all of it.
 */
export const PARISH_SPEC: LayoutSpec = {
  id: "parish",
  title: "Parish",
  blurb: "Norman streets. Plant the Wire at A or B.",
  theme: "stone",
  lintels: true,
  wallH: 6.4,
  bounds: { minX: -36, maxX: 36, minZ: -25, maxZ: 31 },
  buildings: [
    // Chapel. Nave, and a gallery over the west end.
    {
      x: 8, z: 21.4, w: 12, d: 10, floors: 2, interior: "empty", mat: "plaster",
      doors: [{ wall: "s", at: 1.2 }, { wall: "n", at: 2.6 }, { wall: "e", at: -2.4 }],
      windows: [{ wall: "s", at: 4.2, width: 1.8 }, { wall: "e", at: 2, width: 2 }, { wall: "w", at: 1, floor: 1, width: 2 }, { wall: "s", at: -4.2, floor: 1, width: 1.8 }, { wall: "n", at: -3.6, floor: 1, width: 1.8 }],
    },
    // West house, over the gardens.
    {
      x: -18, z: 5.2, w: 8.4, d: 9.6, floors: 2, interior: "empty", mat: "brick",
      doors: [{ wall: "e", at: -1 }, { wall: "n", at: 1.6 }, { wall: "s", at: 1.6 }],
      windows: [{ wall: "e", at: 2.6, width: 2 }, { wall: "s", at: 0.6, floor: 1, width: 2.6 }, { wall: "e", at: -1, floor: 1, width: 2.4 }, { wall: "w", at: -2, width: 1.8 }],
    },
    // East house.
    {
      x: 18, z: 4.7, w: 8.4, d: 10.2, floors: 2, interior: "empty", mat: "plaster",
      doors: [{ wall: "w", at: 1.6 }, { wall: "e", at: -3 }, { wall: "s", at: -1.4 }],
      windows: [{ wall: "w", at: -2.6, width: 2 }, { wall: "w", at: 0.6, floor: 1, width: 2.4 }, { wall: "n", at: -1.6, floor: 1, width: 2.4 }, { wall: "s", at: -1, floor: 1, width: 2 }],
    },
    // Town hall.
    {
      x: 3.4, z: -8.8, w: 11, d: 8, floors: 2, interior: "empty", mat: "brick",
      doors: [{ wall: "n", at: -1 }, { wall: "s", at: 2 }, { wall: "w", at: -1.6 }, { wall: "e", at: 2 }],
      windows: [{ wall: "n", at: 2.8, width: 2 }, { wall: "n", at: -2.6, floor: 1, width: 2.4 }, { wall: "n", at: 1.6, floor: 1, width: 2.4 }, { wall: "w", floor: 1, width: 2.4 }, { wall: "e", at: -1, floor: 1, width: 2 }],
    },
    // The gardens: walls and no roof.
    { x: -16.2, z: -8.2, w: 12.4, d: 12.4, h: 2.8, roof: false, mat: "brick", doors: [{ wall: "e", at: 1.6 }, { wall: "n", at: -1.6 }, { wall: "s", at: 2.4 }], windows: [{ wall: "e", at: -3.4, width: 2.2 }, { wall: "s", at: -2.6, width: 2.2 }, { wall: "w", at: 1, width: 2.4 }] },
    // Cafe, on the corner of the square.
    { x: -6.6, z: 13.2, w: 8, d: 7, h: 3.2, mat: "plaster", doors: [{ wall: "s", at: -1.6 }, { wall: "e", at: 1 }, { wall: "n", at: 1.6 }], windows: [{ wall: "s", at: 1.8, width: 2.2 }, { wall: "w", at: 0.6, width: 2 }, { wall: "e", at: -2, width: 1.6 }] },
    // School, on Ember's way to B.
    { x: -6.4, z: -20, w: 12, d: 6.6, h: 3.2, mat: "plaster", doors: [{ wall: "e", at: -0.6 }, { wall: "w", at: 0.8 }, { wall: "n", at: 2.4 }], windows: [{ wall: "n", at: -2.6, width: 2.6 }] },
    // Barn, on Ember's way to A.
    { x: 21, z: -8.4, w: 9.6, d: 7.6, h: 3.4, mat: "wood", doors: [{ wall: "e", at: -1, width: 2.8 }, { wall: "w", at: 1.4 }, { wall: "n", at: -2 }], windows: [{ wall: "n", at: 2.2, width: 2 }, { wall: "s", width: 2.2 }] },
    // Priest's house, on Stone's way to everything.
    { x: -21.4, z: 20, w: 9.6, d: 7.6, h: 3.2, mat: "plaster", doors: [{ wall: "w", at: 1 }, { wall: "e", at: -1.4 }, { wall: "s", at: 1.8 }], windows: [{ wall: "s", at: -2, width: 2 }, { wall: "e", at: 2, width: 1.8 }] },
  ],
  slabs: [
    { x: 3.9, z: 21.4, w: 3.5, d: 9.7, y: UP },
    { x: -18, z: 5.2, w: 8.1, d: 9.3, y: UP, holes: [{ x: -21, z: 6.8, w: 2, d: 2.5 }] },
    { x: 18, z: 4.7, w: 8.1, d: 9.9, y: UP, holes: [{ x: 21, z: 6.4, w: 2, d: 2.5 }] },
    { x: 3.4, z: -8.8, w: 10.7, d: 7.7, y: UP, holes: [{ x: 7.7, z: -9.6, w: 2, d: 2.5 }] },
    // Floors
    { x: 8, z: 21.4, w: 11.7, d: 9.7, y: 0.04, h: 0.04, mat: "asphalt" },
    { x: -18, z: 5.2, w: 8.1, d: 9.3, y: 0.04, h: 0.04, mat: "wood" },
    { x: 18, z: 4.7, w: 8.1, d: 9.9, y: 0.04, h: 0.04, mat: "wood" },
    { x: 3.4, z: -8.8, w: 10.7, d: 7.7, y: 0.04, h: 0.04, mat: "asphalt" },
    { x: -6.6, z: 13.2, w: 7.7, d: 6.7, y: 0.04, h: 0.04, mat: "wood" },
    { x: -6.4, z: -20, w: 11.7, d: 6.3, y: 0.04, h: 0.04, mat: "wood" },
    { x: 21, z: -8.4, w: 9.3, d: 7.3, y: 0.04, h: 0.04, mat: "dirt" },
    { x: -21.4, z: 20, w: 9.3, d: 7.3, y: 0.04, h: 0.04, mat: "wood" },
    { x: -16.2, z: -8.2, w: 12, d: 12, y: 0.04, h: 0.04, mat: "grass" },
    { x: 23, z: 21.6, w: 12.6, d: 11.4, y: 0.04, h: 0.04, mat: "grass" },
    // Houses nobody goes into. They turn the old open yard into streets.
    { x: 32, z: 3, w: 7.6, d: 13, y: 7.4, h: 7.4, mat: "plaster" },
    { x: 32.6, z: 24, w: 6.4, d: 13.6, y: 7, h: 7, mat: "brick" },
    { x: 11, z: -20.6, w: 8, d: 8.4, y: 7.6, h: 7.6, mat: "plaster" },
    { x: -20, z: -21, w: 8.6, d: 7.6, y: 7, h: 7, mat: "plaster" },
    { x: -32, z: -4.6, w: 7.6, d: 14, y: 7.4, h: 7.4, mat: "plaster" },
    { x: -31.6, z: -20.6, w: 8.4, d: 8.4, y: 6.8, h: 6.8, mat: "brick" },
    { x: -9, z: 27.4, w: 11, d: 6.8, y: 7.4, h: 7.4, mat: "plaster" },
  ],
  climbs: [
    { x: 7.2, z: 17.6, dir: "-x", height: 2.8, width: 1.7 },
    { x: -21, z: 6.3, dir: "+z", height: 2.8, width: 1.8 },
    { x: 21, z: 5.9, dir: "+z", height: 2.8, width: 1.8 },
    { x: 7.7, z: -10.1, dir: "+z", height: 2.8, width: 1.8 },
  ],
  partitions: [
    // Gallery rail, open where the stairs come up.
    { x: 5.6, z: 22.6, w: 0.14, d: 7.2, y: UP, h: 0.95, mat: "wood" },
    // Boarding under the indoor stairs: nobody fits there, and bots would try.
    { x: -20, z: 7.4, w: 0.1, d: 1.1, h: 1.9, mat: "wood" },
    { x: -21, z: 7.95, w: 2, d: 0.1, h: 2.7, mat: "wood" },
    { x: 20, z: 7, w: 0.1, d: 1.1, h: 1.9, mat: "wood" },
    { x: 21, z: 7.55, w: 2, d: 0.1, h: 2.7, mat: "wood" },
    { x: 6.7, z: -9, w: 0.1, d: 1.1, h: 1.9, mat: "wood" },
    { x: 7.7, z: -8.45, w: 2, d: 0.1, h: 2.7, mat: "wood" },
    { x: 5.8, z: 17.6, w: 0.6, d: 1.6, h: 1.6, mat: "wood" },

    // Fountain.
    { x: 2, z: 4, w: 3.4, d: 3.4, h: 0.7, mat: "lime" },
    { x: 2, z: 4, w: 0.9, d: 0.9, y: 0.7, h: 1.7, mat: "lime" },

    // Churchyard wall.
    { x: 19.6, z: 15.8, w: 5, d: 0.4, h: 1.15, mat: "lime" },
    { x: 26.9, z: 15.8, w: 5, d: 0.4, h: 1.15, mat: "lime" },
    { x: 16.7, z: 25.6, w: 0.4, d: 3.4, h: 1.15, mat: "lime" },
    // Headstones.
    { x: 20, z: 19, w: 0.9, d: 0.25, h: 1.1, mat: "lime" },
    { x: 22.4, z: 19, w: 0.9, d: 0.25, h: 1.2, mat: "lime" },
    { x: 26, z: 19, w: 0.9, d: 0.25, h: 1, mat: "lime" },
    { x: 20.6, z: 22.6, w: 0.9, d: 0.25, h: 1.2, mat: "lime" },
    { x: 24.4, z: 22.6, w: 0.9, d: 0.25, h: 1.1, mat: "lime" },
    { x: 27, z: 22.8, w: 0.9, d: 0.25, h: 1.2, mat: "lime" },

    // A wall across each long street, with a way past it.
    { x: 12.4, z: 12.9, w: 0.5, d: 3, h: 2.6, mat: "brick" },
    { x: -11.6, z: 5.6, w: 2.8, d: 0.5, h: 2.6, mat: "brick" },
    { x: 11.3, z: -3, w: 2.6, d: 0.5, h: 2.6, mat: "brick" },
    { x: -6.6, z: -14.4, w: 0.5, d: 3.2, h: 2.6, mat: "brick" },
  ],
  cover: [
    // A
    { x: 12.3, z: 17.1, kind: "low" },
    { x: 9.6, z: 24.6, kind: "low" },
    { x: 12.4, z: 22.6, kind: "jumpCrate" },
    { x: 6.8, z: 21, kind: "crate" },
    // B
    { x: -20.4, z: -11.6, kind: "jumpCrate" },
    { x: -12.4, z: -11.4, kind: "fullCrate" },
    { x: -19.6, z: -4.6, kind: "low" },
    { x: -12.6, z: -4.4, kind: "crate" },
    // Square: market day
    { x: -3, z: 6.8, kind: "jumpCrate" },
    { x: 6.8, z: 7.8, kind: "fullCrate" },
    { x: 8.4, z: 1.2, kind: "low", turn: true },
    { x: -3.6, z: 0.4, kind: "truck" },
    { x: 11.2, z: 6.6, kind: "jumpCrate" },
    { x: 1.4, z: 13.6, kind: "fullCrate" },
    { x: 3, z: 14.4, kind: "crate" },
    // West street
    { x: -11.8, z: 9.6, kind: "jumpCrate" },
    { x: -15, z: 14.6, kind: "fullCrate" },
    { x: -25.4, z: 4, kind: "fullCrate" },
    { x: -25.6, z: -5.4, kind: "low" },
    { x: -25, z: -16.6, kind: "jumpCrate" },
    { x: -28.6, z: 12, kind: "logs", turn: true },
    // East street
    { x: 25.4, z: 3, kind: "fullCrate" },
    { x: 25, z: 10.6, kind: "low" },
    { x: 14, z: -1.8, kind: "crate" },
    { x: 13.4, z: -10.6, kind: "jumpCrate" },
    { x: 28.6, z: -10.6, kind: "fullCrate" },
    { x: 20, z: -17, kind: "logs" },
    // South
    { x: 3.4, z: -15.6, kind: "jumpCrate" },
    { x: -12.8, z: -17.6, kind: "crate" },
    { x: 2.4, z: -22.2, kind: "fullCrate" },
    // North
    { x: 0, z: 22.4, kind: "low", turn: true },
    { x: 14.8, z: 28.6, kind: "fullCrate" },
    { x: -14.4, z: 24, kind: "crate" },
  ],
  areas: [
    { x: 8, z: 21.4, w: 12, d: 10, name: "Chapel" },
    { x: 23, z: 21.6, w: 13, d: 12, name: "Churchyard" },
    { x: -16.2, z: -8.2, w: 12.4, d: 12.4, name: "Gardens" },
    { x: -18, z: 5.2, w: 8.4, d: 9.6, name: "West house" },
    { x: 18, z: 4.7, w: 8.4, d: 10.2, name: "East house" },
    { x: 3.4, z: -8.8, w: 11, d: 8, name: "Town hall" },
    { x: -6.6, z: 13.2, w: 8, d: 7, name: "Cafe" },
    { x: -6.4, z: -20, w: 12, d: 6.6, name: "School" },
    { x: 21, z: -8.4, w: 9.6, d: 7.6, name: "Barn" },
    { x: -21.4, z: 20, w: 9.6, d: 7.6, name: "Priest's house" },
    { x: 2, z: 4, w: 23, d: 11, name: "Square" },
    { x: -25.4, z: 2, w: 6, d: 34, name: "West street" },
    { x: 25.4, z: 2, w: 6, d: 30, name: "East street" },
    { x: 0, z: -15, w: 40, d: 4.4, name: "School lane" },
    { x: 30, z: -19, w: 13, d: 13, name: "South-east lane" },
    { x: -31, z: 24, w: 11, d: 14, name: "North-west corner" },
  ],
  sites: [
    { id: "loft", call: "A", name: "Chapel", x: 9, z: 21.5, w: 6, d: 6 },
    { id: "well", call: "B", name: "Gardens", x: -16, z: -8, w: 6.4, d: 6.4 },
  ],
  plantSpawns: [[26, -20], [26, -22], [28, -21], [28, -19], [24.4, -22]],
  watchSpawns: [[-32, 26], [-32, 28], [-34, 27], [-34, 25], [-30.4, 28]],
  routes: [
    [[26, -20], [26.4, -14], [25.4, -2], [25, 7], [24, 14], [17, 18.6], [12, 19], [9, 21.5]],
    [[26, -20], [22, -8.4], [14.6, -7], [12.6, -1], [9, 4], [8, 11], [9.2, 15], [9.2, 18.6], [9, 21.5]],
    [[26, -20], [22, -14.6], [8, -14.4], [5.4, -11], [2.4, -6], [-4, -3], [-8, -6], [-12, -6.6], [-16, -8]],
    [[26, -20], [22, -20], [16, -14.4], [4, -18], [-1, -20.6], [-9, -19.4], [-13.8, -19.2], [-13.8, -13.6], [-16, -8]],
    [[26, -20], [25, -4], [21, 1.7], [18, 3], [15, 6.3], [8, 10], [9.2, 14], [9.2, 18], [9, 21.5]],
    [[-32, 26], [-26.6, 21], [-20, 19], [-15, 18.6], [-5, 21], [0, 25], [5, 28.4], [10.6, 28], [10.6, 25], [9, 21.5]],
    [[-32, 26], [-27, 14], [-16, 12.6], [-9, 9], [-1, 9.6], [9.2, 14], [9.2, 18], [9, 21.5]],
    [[-32, 26], [-27, 12], [-25.4, 0], [-17.8, -0.8], [-17.8, -3], [-16, -8]],
    [[-32, 26], [-26, 15], [-16.4, 11], [-16.4, 8], [-16.4, 2], [-16.4, 0], [-17.8, -3], [-16, -8]],
    [[-32, 26], [-20, 14.6], [-12, 12], [-8, 6], [-8, -5], [-12, -6.6], [-16, -8]],
  ],
  lamps: [[-1.4, -2.6], [7.4, 11.6], [-12.4, 2], [13, 8.6], [26.4, 13.6], [25.6, -3.6], [-26.6, 9], [-26, -11.6], [1, 18], [14, -14.6], [-3, -15.6], [34.6, -15.4], [-27.6, 24]],
  lights: [[9, 21.5, 4.6], [-18, 5, 5.1], [18, 5, 5.1], [3, -8, 5.1], [-17, 5, 2.4], [17, 5, 2.4], [2, -8, 2.4], [-6.6, 13, 2.6], [-6.4, -20, 2.6], [21, -8.4, 2.8], [-21.4, 20, 2.6]],
  trees: [[18.4, 24], [25.4, 25.6], [28, 17.6]],
};

export function buildParish(scene: THREE.Scene): World {
  return compileLayout(scene, PARISH_SPEC);
}
