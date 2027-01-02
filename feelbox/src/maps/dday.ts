import * as THREE from "three";
import { compileLayout, type LayoutSpec } from "./layout";
import type { World } from "../world";

/** Floor of the casemate and of the gun pit, a step below the grass. */
const A = 6.5;
const B = 6.3;

/**
 * The landing. Ember comes off the boat at the water's edge, Stone holds the farm behind the
 * bluff. A is the casemate that looks down the beach, B is the gun pit across the draw.
 * Three ways up: the road through the draw in the middle, and a gully at each end.
 */
export const DDAY_SPEC: LayoutSpec = {
  id: "dday",
  title: "D-Day",
  blurb: "Off the boats and up the bluff. Plant the Wire at A or B.",
  theme: "stone",
  lintels: true,
  bounds: { minX: -44, maxX: 44, minZ: -42, maxZ: 34 },
  land: {
    base: { axis: "z", at: [[-46, -0.5], [-30, 0.5], [-15, 1.5], [-11.5, 2.5], [-7, 2.5], [4, 7.3], [34, 7.7]] },
    mat: "sand",
    over: { y: 3.3, mat: "grass" },
    margin: 34,
    rough: 0.4,
    rise: { n: 5, e: 9, w: 9 },
    hills: [
      // Shell holes.
      { x: -20, z: -21, rx: 4, rz: 3.6, h: -0.95, top: 0.2 },
      { x: -6, z: -18, rx: 3.6, rz: 3.6, h: -1, top: 0.2 },
      { x: 9, z: -23, rx: 3.8, rz: 3.4, h: -0.9, top: 0.2 },
      { x: 22, z: -18, rx: 4, rz: 4, h: -1.1, top: 0.2 },
      { x: 35, z: -22, rx: 3.8, rz: 3.6, h: -0.95, top: 0.2 },
      { x: -34, z: -18, rx: 4, rz: 3.8, h: -1.1, top: 0.2 },
      { x: -4, z: 2, rx: 3.6, rz: 3.2, h: -1.1, top: 0.2 },
      { x: 20, z: 0, rx: 3.8, rz: 3.2, h: -1.1, top: 0.2 },
      { x: -20, z: 0, rx: 3.6, rz: 3, h: -1, top: 0.2 },
      { x: 32, z: 20, rx: 3.8, rz: 3.8, h: -1.2, top: 0.2 },
      { x: -30, z: 20, rx: 3.8, rz: 3.8, h: -1.2, top: 0.2 },
      // Hedge banks behind the line.
      { x: -28, z: 25.6, rx: 9, rz: 4, h: 1.5, top: 0.2 },
      { x: 33, z: 26.6, rx: 9, rz: 4, h: 1.5, top: 0.2 },
    ],
    lanes: [
      // The draw.
      { path: [[7, -17, 1.5], [6, -8, 2.3], [4, 2, 4.2], [2, 12, 6.3], [1, 20, 7.4], [0, 32, 7.6]], w: 5, side: 4.5, mat: "dirt" },
      // Gullies.
      { path: [[-29, -12, 2.4], [-33, -3, 4.2], [-34, 6, 6.6], [-31, 9.4, 6.9]], w: 3, side: 3.2, mat: "dirt" },
      { path: [[28, -12, 2.4], [33, -4, 4], [34.5, 6, 6.6], [32, 12.4, 6.9]], w: 3, side: 3.2, mat: "dirt" },
      // Trenches: down to the chest, and the sides can be climbed.
      { path: [[-31, 9.4, 6.9], [-27, 9.4, 6], [-23, 9.4, A]], w: 1.9, side: 1.7, mat: "dirt" },
      { path: [[-10, 12.4, A], [-7, 12.6, 6], [-3, 11, 6], [1.6, 12.6, 6.4]], w: 1.9, side: 1.7, mat: "dirt" },
      { path: [[2.6, 12.6, 6.4], [7, 13.6, 5.9], [11.6, 13, B]], w: 1.9, side: 1.7, mat: "dirt" },
      { path: [[28, 15, B], [30, 14.4, 6.2], [32, 12.4, 6.9]], w: 1.9, side: 1.7, mat: "dirt" },
    ],
    pads: [
      { x: -16, z: 10, w: 14, d: 10.6, y: A, side: 3.4 },
      { x: 20, z: 13, w: 16, d: 12, y: B, side: 3.4 },
      { x: 20, z: 21.6, w: 10, d: 6, y: B, side: 2.6 },
      { x: 11, z: 2.6, w: 5.4, d: 5, y: 5.6, side: 3 },
      { x: -11, z: 26, w: 11, d: 8, y: 7.6, side: 3 },
      { x: 11.6, z: 27.6, w: 10.4, d: 7.4, y: 7.6, side: 3 },
      { x: 0, z: 30.6, w: 7, d: 4, y: 7.6, side: 3 },
    ],
  },
  buildings: [
    // Casemate.
    { x: -16, z: 10, w: 13, d: 10, h: 3, mat: "plaster", doors: [{ wall: "w", at: -0.6 }, { wall: "e", at: 2.4 }, { wall: "n", at: 2.6 }], windows: [{ wall: "s", at: -3.4, width: 3.6 }, { wall: "s", at: 3, width: 3.6 }, { wall: "e", at: -2, width: 2 }, { wall: "n", at: -3, width: 2 }] },
    // Ammunition store behind the gun pit.
    { x: 20, z: 21.6, w: 9, d: 5.4, h: 2.7, mat: "plaster", doors: [{ wall: "s", at: 2 }, { wall: "w", at: 0.2 }, { wall: "n", at: -2 }], windows: [{ wall: "s", at: -2, width: 1.8 }] },
    // Pillbox over the road.
    { x: 11, z: 2.6, w: 4.8, d: 4.4, h: 2.5, mat: "plaster", doors: [{ wall: "n", at: 0.6, width: 1.8 }], windows: [{ wall: "s", width: 2.6 }, { wall: "w", width: 2.2 }] },
    // Farm.
    { x: -11, z: 26, w: 10, d: 7, floors: 2, interior: "empty", mat: "brick", doors: [{ wall: "e", at: 1 }, { wall: "s", at: -2.6 }, { wall: "w", at: -1 }], windows: [{ wall: "s", at: 1.6, width: 2 }, { wall: "s", at: 1.6, floor: 1, width: 2.4 }, { wall: "s", at: -2.4, floor: 1, width: 2 }, { wall: "e", at: -0.6, floor: 1, width: 2 }] },
    { x: 11.6, z: 27.6, w: 9.6, d: 6.6, h: 3.4, mat: "wood", doors: [{ wall: "w", at: 0.6, width: 2.8 }, { wall: "e", at: -1 }, { wall: "s", at: 2.4 }], windows: [{ wall: "s", at: -2.2, width: 2 }] },
  ],
  slabs: [
    // Concrete lid on the casemate and the pillbox.
    { x: -16, z: 10, w: 14, d: 11, y: A + 3.5, h: 0.5, mat: "plaster" },
    { x: 11, z: 2.6, w: 5.6, d: 5.2, y: 5.6 + 2.95, h: 0.45, mat: "plaster" },
    { x: -11, z: 26, w: 9.7, d: 6.7, y: 7.6 + 2.88, holes: [{ x: -14.9, z: 26, w: 1.8, d: 2.5 }] },
    { x: -11, z: 26, w: 9.7, d: 6.7, y: 7.64, h: 0.04, mat: "wood" },
    { x: 11.6, z: 27.6, w: 9.3, d: 6.3, y: 7.64, h: 0.04, mat: "dirt" },
    { x: -16, z: 10, w: 12.7, d: 9.7, y: A + 0.04, h: 0.04, mat: "asphalt" },
    { x: 20, z: 21.6, w: 8.7, d: 5.1, y: B + 0.04, h: 0.04, mat: "asphalt" },
    // Deck and ramp of the boat.
    { x: 0, z: -37.2, w: 3.6, d: 8.4, y: 0.5, h: 0.45, mat: "metal" },
    { x: 0, z: -31.9, w: 3.3, d: 2.4, y: 0.6, h: 0.1, mat: "metal" },
  ],
  climbs: [{ x: -14.9, z: 25.5, dir: "+z", height: 2.8, width: 1.6, startY: 7.6 }],
  partitions: [
    // Ember's boat, and two that came in beside it.
    { x: -1.9, z: -37.2, w: 0.2, d: 8.4, y: 0, h: 2.3, mat: "metal" },
    { x: 1.9, z: -37.2, w: 0.2, d: 8.4, y: 0, h: 2.3, mat: "metal" },
    { x: 0, z: -41.3, w: 4, d: 0.2, y: 0, h: 2.5, mat: "metal" },
    { x: -22, z: -33.6, w: 3.8, d: 7.6, y: 0, h: 2, mat: "metal" },
    { x: 23, z: -34, w: 3.8, d: 7.6, y: 0, h: 2, mat: "metal" },

    // Sea wall, broken where the ways up begin.
    { x: -38.4, z: -11.6, w: 11, d: 0.6, h: 1.5, mat: "plaster" },
    { x: -19.5, z: -11.6, w: 11, d: 0.6, h: 1.5, mat: "plaster" },
    { x: -4.8, z: -11.6, w: 11.4, d: 0.6, h: 1.5, mat: "plaster" },
    { x: 17, z: -11.6, w: 13, d: 0.6, h: 1.5, mat: "plaster" },
    { x: 38, z: -11.6, w: 11, d: 0.6, h: 1.5, mat: "plaster" },

    // Inside the casemate.
    { x: -12.6, z: 7.4, w: 0.4, d: 3.6, y: A, h: 2.9, mat: "plaster" },

    // Gun pit.
    { x: 15.6, z: 7.2, w: 6.4, d: 0.5, y: B, h: 1.1, mat: "plaster" },
    { x: 24.6, z: 7.2, w: 6.4, d: 0.5, y: B, h: 1.1, mat: "plaster" },
    { x: 12.5, z: 9.4, w: 0.5, d: 4.4, y: B, h: 2.3, mat: "plaster" },
    { x: 12.5, z: 16.8, w: 0.5, d: 4.4, y: B, h: 2.3, mat: "plaster" },
    { x: 27.7, z: 10.1, w: 0.5, d: 5.8, y: B, h: 2.3, mat: "plaster" },
    { x: 27.7, z: 17.6, w: 0.5, d: 2.8, y: B, h: 2.3, mat: "plaster" },

    // Farm walls. The one across the road stops the boat being seen from the yard.
    { x: 0, z: 22.6, w: 6, d: 0.5, h: 2.5, mat: "brick" },
    { x: -4, z: 19.8, w: 5.4, d: 0.5, h: 1.2, mat: "brick" },
    { x: 6.4, z: 20.6, w: 5, d: 0.5, h: 1.2, mat: "brick" },
    { x: -19.4, z: 20, w: 9, d: 0.5, h: 1.2, mat: "brick" },
  ],
  cover: [
    // At the water
    { x: -12, z: -30.6, kind: "hedgehog" },
    { x: -6, z: -28.6, kind: "hedgehog" },
    { x: 6, z: -29.4, kind: "hedgehog" },
    { x: 13, z: -30.4, kind: "hedgehog" },
    { x: -30, z: -29.6, kind: "hedgehog" },
    { x: 32, z: -29.8, kind: "hedgehog" },
    { x: -37, z: -27, kind: "tooth" },
    { x: 38, z: -26.6, kind: "tooth" },
    { x: 1.4, z: -26, kind: "tooth" },
    { x: -15.6, z: -26.4, kind: "tooth" },
    { x: 18, z: -26.6, kind: "tooth" },
    // Halfway
    { x: -12, z: -22, kind: "truck" },
    { x: 15, z: -21.4, kind: "logs" },
    { x: -26.6, z: -24, kind: "hedgehog" },
    { x: -1, z: -22, kind: "hedgehog" },
    { x: 4.6, z: -19.4, kind: "tooth" },
    { x: 27.6, z: -24, kind: "hedgehog" },
    { x: -38.6, z: -20.4, kind: "hedgehog" },
    { x: 40, z: -19, kind: "hedgehog" },
    { x: 30, z: -18.8, kind: "logs", turn: true },
    { x: -28, z: -18.6, kind: "tooth" },
    { x: -14, z: -16.6, kind: "hedgehog" },
    { x: 13, z: -16.4, kind: "hedgehog" },
    { x: -23.6, z: -15.4, kind: "tooth" },
    { x: 6.4, z: -25.4, kind: "boulder" },
    { x: -7.4, z: -24.4, kind: "boulder", turn: true },
    { x: 19.6, z: -22.6, kind: "truck", turn: true },
    { x: -20.4, z: -19.6, kind: "logs" },
    { x: 9.6, z: -14.4, kind: "logs" },
    { x: 34.6, z: -15.4, kind: "boulder" },
    { x: -33.4, z: -14.6, kind: "boulder", turn: true },
    // Foot of the bluff
    { x: 5.6, z: -1.6, kind: "rock" },
    { x: 1.8, z: 5.4, kind: "sandbags" },
    { x: -35.6, z: 2.4, kind: "rock", turn: true },
    { x: 36, z: 2, kind: "rock" },
    { x: 2.6, z: -7.4, kind: "sandbags" },
    { x: 9.4, z: -5.6, kind: "sandbags" },
    { x: -12, z: -6.4, kind: "rock" },
    { x: 19, z: -6, kind: "rock", turn: true },
    { x: -24, z: -4.4, kind: "boulder" },
    { x: 26, z: -3.4, kind: "boulder", turn: true },
    { x: -8.6, z: -2, kind: "boulder", turn: true },
    { x: -37.6, z: -4, kind: "rock" },
    { x: 38.4, z: -3, kind: "rock", turn: true },
    // Along the top
    { x: -28.6, z: 5, kind: "sandbags" },
    { x: -5.4, z: 7.6, kind: "sandbags" },
    { x: 29.6, z: 6.4, kind: "sandbags" },
    { x: -37.4, z: 8.6, kind: "fullCrate" },
    { x: 38, z: 9, kind: "fullCrate" },
    // A
    { x: -19.6, z: 13.4, y: A, kind: "jumpCrate" },
    { x: -20.8, z: 6.4, y: A, kind: "crate" },
    { x: -13.6, z: 18, kind: "sandbags" },
    { x: -22, z: 17, kind: "logs" },
    // B
    { x: 20, z: 9.2, y: B, kind: "cannon", turn: true },
    { x: 15.2, z: 11, y: B, kind: "jumpCrate" },
    { x: 25, z: 15.4, y: B, kind: "fullCrate" },
    { x: 15.4, z: 17.4, y: B, kind: "sandbags" },
    // Road and farm
    { x: 3, z: 16.6, kind: "truck" },
    { x: -2.2, z: 20.9, kind: "crate" },
    { x: 6.4, z: 25.6, kind: "fullCrate" },
    { x: -7, z: 16, kind: "rock" },
    { x: 9.4, z: 17.4, kind: "rock" },
    { x: -36, z: 16, kind: "boulder", turn: true },
    { x: 36.6, z: 16.4, kind: "boulder" },
    { x: 30, z: 30.6, kind: "logs" },
    { x: -30, z: 30, kind: "fullCrate" },
  ],
  areas: [
    { x: 0, z: -37, w: 5, d: 10, name: "Boat" },
    { x: 0, z: -27, w: 88, d: 30, name: "Beach" },
    { x: 0, z: -11.6, w: 88, d: 5, name: "Sea wall" },
    { x: 4, z: 0, w: 9, d: 22, name: "Draw" },
    { x: 11, z: 2.6, w: 6, d: 5.4, name: "Pillbox" },
    { x: -33, z: -1, w: 8, d: 18, name: "West gully" },
    { x: 33, z: -1, w: 8, d: 18, name: "East gully" },
    { x: -16, z: 10, w: 13, d: 10, name: "Casemate" },
    { x: 20, z: 13, w: 16, d: 12, name: "Gun pit" },
    { x: 20, z: 21.6, w: 9, d: 5.4, name: "Ammo store" },
    { x: -11, z: 26, w: 10, d: 7, name: "Farmhouse" },
    { x: 11.6, z: 27.6, w: 10, d: 7, name: "Barn" },
    { x: 0, z: 27, w: 12, d: 14, name: "Farmyard" },
    { x: 0, z: 0, w: 88, d: 14, name: "Bluff" },
    { x: 0, z: 20, w: 88, d: 28, name: "Fields" },
  ],
  sites: [
    { id: "loft", call: "A", name: "Casemate", x: -16.5, z: 10.5, y: A + 0.04, w: 6.4, d: 6 },
    { id: "well", call: "B", name: "Gun pit", x: 20, z: 13.5, y: B, w: 6.4, d: 6 },
  ],
  plantSpawns: [[-0.9, -39.6, 0.5], [0.9, -39.6, 0.5], [-0.9, -37.6, 0.5], [0.9, -37.6, 0.5], [0, -35.6, 0.5]],
  watchSpawns: [[-2, 32], [0, 32.4], [2, 32], [-1, 30.4], [1.4, 30.4]],
  routes: [
    [[0, -36, 0.5], [-10, -27], [-27, -21], [-29, -12], [-33, -3], [-34, 6], [-27, 9.4], [-21, 9.4, A], [-16.5, 10.5, A]],
    [[0, -36, 0.5], [-3, -25], [2, -16], [6, -10], [4, 2], [2, 12], [-4, 11.4], [-9, 12.4], [-13, 12, A], [-16.5, 10.5, A]],
    [[0, -36, 0.5], [3, -24], [8, -17], [6, -8], [4, 2], [3, 12.6], [7, 13.6], [14, 13.4, B], [20, 13.5, B]],
    [[0, -36, 0.5], [11, -27], [24, -22], [28, -12], [33, -4], [34.5, 6], [32, 12.4], [28, 15], [20, 13.5, B]],
    [[0, 30], [-3.6, 24.8], [-8, 20.4], [-9, 18], [-13.4, 15.6], [-13.4, 12, A], [-16.5, 10.5, A]],
    [[0, 30], [-18, 22.6], [-28, 18], [-30, 10], [-21, 9.4, A], [-16.5, 10.5, A]],
    [[0, 30], [4.4, 23.2], [12, 21.6], [18, 21.6, B], [21, 18.4, B], [20, 13.5, B]],
    [[0, 30], [-3.7, 23], [-0.4, 20], [0, 13], [7, 13.6], [14, 13.4, B], [20, 13.5, B]],
    [[0, 30], [20, 27.6], [30, 22.6], [33, 15], [28, 15], [20, 13.5, B]],
    [[-16.5, 10.5, A], [-16.5, 7, A], [-19, 6.6, A]],
  ],
  lamps: [[-5.2, 22], [8.6, 22.6]],
  lights: [[-16, 11, A + 2.5], [20, 21.6, B + 2.2], [-11, 26, 9.9], [11.6, 27.6, 10.2]],
};

export function buildDday(scene: THREE.Scene): World {
  return compileLayout(scene, DDAY_SPEC);
}
