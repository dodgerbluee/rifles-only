import * as THREE from "three";
import { compileLayout, type LayoutSpec } from "./layout";
import type { World } from "../world";

/** Ice loft, winch house and boat shed upstairs, and the bridge between them. */
const LOFT = 2.88;
/** Underside of the ship on the slip. */
const KEEL = 2.85;

/**
 * Winter dockyard. Ember lands at the west dock, Stone holds the east.
 * A is the ice house loft: stairs inside, steps from mid, or the bridge from the boat shed.
 * B is under the ship on the slip, open on every side. The winch house stands in mid and its
 * upper windows look at both.
 */
export const WHARF_SPEC: LayoutSpec = {
  id: "wharf",
  title: "Wharf",
  blurb: "Winter dockyard. Plant the Wire at A or B.",
  theme: "winter",
  lintels: true,
  wallH: 6.4,
  // Low toward the water, so the cranes and the far quay show.
  wallHs: { s: 3.2 },
  bounds: { minX: -44.5, maxX: 44.5, minZ: -24.5, maxZ: 32.5 },
  buildings: [
    // Ice house.
    {
      x: -5, z: 18.5, w: 18, d: 13, floors: 2, interior: "empty", mat: "brick",
      doors: [{ wall: "w", at: -0.5 }, { wall: "s", at: 1 }, { wall: "e", at: 1.5 }, { wall: "s", at: -5, floor: 1 }, { wall: "e", at: -3.5, floor: 1, width: 2 }],
      windows: [{ wall: "s", at: 5.6, width: 2 }, { wall: "s", at: -0.6, floor: 1, width: 2.6 }, { wall: "s", at: 5.2, floor: 1, width: 2.6 }, { wall: "w", at: -2.6, floor: 1, width: 2 }, { wall: "e", at: 2.6, floor: 1, width: 2 }],
    },
    // Winch house.
    {
      x: 1, z: -1.5, w: 10, d: 9, floors: 2, interior: "empty", mat: "brick",
      doors: [{ wall: "w", at: -2 }, { wall: "e", at: 1.6 }, { wall: "s", at: 2.4 }, { wall: "w", at: 3, floor: 1, width: 1.5 }],
      windows: [{ wall: "n", at: 1, width: 2 }, { wall: "n", at: 1.4, floor: 1, width: 2.6 }, { wall: "s", at: 1.4, floor: 1, width: 2.6 }, { wall: "e", floor: 1, width: 2.2 }, { wall: "w", at: -1.4, floor: 1, width: 2 }],
    },
    // Boat shed.
    {
      x: 21.7, z: 12.25, w: 11.4, d: 11.5, floors: 2, interior: "empty", mat: "brick",
      doors: [{ wall: "s", at: -0.6 }, { wall: "w", at: -1 }, { wall: "e", at: -1.15 }, { wall: "w", at: 2.75, floor: 1, width: 2 }],
      windows: [{ wall: "s", at: 3.6 }, { wall: "s", at: -1, floor: 1, width: 2.6 }, { wall: "w", at: -3, floor: 1, width: 2 }, { wall: "e", floor: 1 }],
    },
    // Net shed.
    { x: -21, z: -4, w: 10, d: 10, h: 3.2, mat: "wood", doors: [{ wall: "e", at: -1 }, { wall: "s", at: 1 }, { wall: "w", at: 1 }], windows: [{ wall: "n", at: 1, width: 2 }, { wall: "e", at: 3, width: 1.8 }, { wall: "s", at: -3 }] },
    // Rope store, on Ember's way to B.
    { x: -12, z: -18, w: 10, d: 7, h: 3, mat: "brick", doors: [{ wall: "w", at: 1 }, { wall: "e", at: -1 }, { wall: "n", at: 2.4 }], windows: [{ wall: "e", at: 1.9, width: 1.6 }, { wall: "n", at: -2 }, { wall: "s", width: 2 }] },
    // Coal shed, on Stone's.
    { x: 28, z: -16.6, w: 9, d: 7, h: 3, mat: "wood", doors: [{ wall: "e", at: 1 }, { wall: "w", at: -1 }, { wall: "n", at: -2 }], windows: [{ wall: "w", at: 1.9, width: 1.6 }, { wall: "n", at: 2 }] },
  ],
  slabs: [
    // Ice loft. The hatch by the west wall takes the stairs, the one over the ice store is for the hoist.
    { x: -5, z: 18.5, w: 17.7, d: 12.7, y: LOFT, holes: [{ x: -12.88, z: 21, w: 2, d: 2.5 }, { x: -8.6, z: 15.4, w: 2.4, d: 2.4 }] },
    { x: 1, z: -1.5, w: 9.7, d: 8.7, y: LOFT, holes: [{ x: -2.9, z: -3.4, w: 1.9, d: 2.5 }] },
    { x: 21.7, z: 12.25, w: 11.1, d: 11.2, y: LOFT, holes: [{ x: 26.28, z: 13.1, w: 2, d: 2.5 }] },
    { x: 10, z: 15, w: 12.3, d: 2.2, y: LOFT },
    // Floors, so the snow stays outside.
    { x: 10, z: -16, w: 15.3, d: 8.7, y: 0.05, h: 0.05, mat: "wood" },
    { x: -5, z: 18.5, w: 17.7, d: 12.7, y: 0.04, h: 0.04, mat: "asphalt" },
    { x: 1, z: -1.5, w: 9.7, d: 8.7, y: 0.04, h: 0.04, mat: "asphalt" },
    { x: 21.7, z: 12.25, w: 11.1, d: 11.2, y: 0.04, h: 0.04, mat: "asphalt" },
    { x: -21, z: -4, w: 9.7, d: 9.7, y: 0.04, h: 0.04, mat: "wood" },
    { x: -12, z: -18, w: 9.7, d: 6.7, y: 0.04, h: 0.04, mat: "asphalt" },
    { x: 28, z: -16.6, w: 8.7, d: 6.7, y: 0.04, h: 0.04, mat: "asphalt" },
    // The ship.
    { x: 10, z: -16, w: 16.4, d: 9.2, y: KEEL + 2.6, h: 2.6, mat: "metal" },
    // Warehouses nobody goes into.
    { x: -36, z: 27.2, w: 15.5, d: 9.2, y: 7.4, h: 7.4, mat: "brick" },
    { x: 36, z: 27.2, w: 15.5, d: 9.2, y: 7.4, h: 7.4, mat: "brick" },
    { x: 12, z: 29.6, w: 18, d: 5.2, y: 7.8, h: 7.8, mat: "brick" },
    { x: -12, z: 29.8, w: 10, d: 4.6, y: 6.8, h: 6.8, mat: "brick" },
    { x: -30, z: 16.65, w: 4.4, d: 4.3, y: 6.4, h: 6.4, mat: "brick" },
    { x: -30.6, z: -4.2, w: 4.4, d: 8.5, y: 6.4, h: 6.4, mat: "brick" },
    { x: 32, z: 16.65, w: 4.4, d: 4.3, y: 6.4, h: 6.4, mat: "brick" },
    { x: 30, z: -4.2, w: 4.4, d: 8.5, y: 6.4, h: 6.4, mat: "brick" },
    { x: -22, z: 9, w: 4.2, d: 3.6, y: 3.4, h: 3.4, mat: "brick" },
  ],
  climbs: [
    { x: -12.88, z: 20.5, dir: "+z", height: 2.8, width: 1.9 },
    { x: -10, z: 10.3, dir: "+z", height: 2.8, width: 2 },
    { x: -2.9, z: -3.9, dir: "+z", height: 2.8, width: 1.8 },
    { x: -5.7, z: 1.5, dir: "+x", height: 2.8, width: 1.5 },
    { x: 26.28, z: 12.6, dir: "+z", height: 2.8, width: 1.9 },
  ],
  partitions: [
    // Bridge rails.
    { x: 10, z: 13.96, w: 12, d: 0.12, y: LOFT, h: 0.95, mat: "metal" },
    { x: 10, z: 16.04, w: 12, d: 0.12, y: LOFT, h: 0.95, mat: "metal" },
    // Ice loft: a timber screen with a gap each side of it.
    { x: -6.2, z: 19.6, w: 0.5, d: 4.4, y: LOFT, h: 1.1, mat: "wood" },

    // Boarding under the indoor stairs: nobody fits there, and bots would try.
    { x: 25.27, z: 13.75, w: 0.1, d: 1.1, h: 1.9, mat: "wood" },
    { x: 26.28, z: 14.25, w: 2.1, d: 0.1, h: 2.7, mat: "wood" },
    { x: -11.87, z: 21.65, w: 0.1, d: 1.1, h: 1.9, mat: "wood" },
    { x: -12.88, z: 22.15, w: 2.1, d: 0.1, h: 2.7, mat: "wood" },
    { x: -1.94, z: -2.75, w: 0.1, d: 1.1, h: 1.9, mat: "wood" },
    { x: -2.9, z: -2.25, w: 2, d: 0.1, h: 2.7, mat: "wood" },

    // Slip, west side: one way in.
    { x: 2.2, z: -19, w: 0.3, d: 3.2, h: KEEL, mat: "wood" },
    { x: 2.2, z: -13, w: 0.3, d: 2.8, h: KEEL, mat: "wood" },
    // East side: the way in is further back, so nobody sees through both.
    { x: 17.8, z: -20.2, w: 0.3, d: 0.8, h: KEEL, mat: "wood" },
    { x: 17.8, z: -14.4, w: 0.3, d: 5.6, h: KEEL, mat: "wood" },
    // Water side: a door, and a firing slot each side of it.
    { x: 3.2, z: -20.5, w: 2.3, d: 0.3, h: KEEL, mat: "wood" },
    { x: 5.7, z: -20.5, w: 2.7, d: 0.3, h: 1.05, mat: "wood" },
    { x: 5.7, z: -20.5, w: 2.7, d: 0.3, y: 2.1, h: KEEL - 2.1, mat: "wood" },
    { x: 7.6, z: -20.5, w: 1.1, d: 0.3, h: KEEL, mat: "wood" },
    { x: 11.3, z: -20.5, w: 2, d: 0.3, h: KEEL, mat: "wood" },
    { x: 13.9, z: -20.5, w: 3.2, d: 0.3, h: 1.05, mat: "wood" },
    { x: 13.9, z: -20.5, w: 3.2, d: 0.3, y: 2.1, h: KEEL - 2.1, mat: "wood" },
    { x: 16.7, z: -20.5, w: 2.4, d: 0.3, h: KEEL, mat: "wood" },
    // Yard side: shoring to shoot over.
    { x: 4.2, z: -11.6, w: 4, d: 0.35, h: 1.05, mat: "wood" },

    // Broken yard wall, and the dock gates.
    { x: 11.6, z: 7, w: 0.5, d: 4.6, h: 3, mat: "brick" },
    { x: 13.2, z: 9.5, w: 3.7, d: 0.5, h: 3, mat: "brick" },
    { x: -30.6, z: -8.4, w: 4.4, d: 0.5, h: 3.2, mat: "brick" },
  ],
  cover: [
    // A
    { x: 2.6, z: 24, y: LOFT, kind: "jumpCrate" },
    { x: -3.4, z: 15.9, y: LOFT, kind: "jumpCrate" },
    { x: -3.6, z: 23.6, y: LOFT, kind: "fullCrate" },
    { x: -1, z: 20, kind: "fullCrate" },
    { x: -8, z: 22.8, kind: "jumpCrate" },
    // B
    { x: 4.4, z: -18.2, kind: "fullCrate" },
    { x: 15.6, z: -14, kind: "fullCrate" },
    { x: 15.8, z: -16, kind: "crate" },
    { x: 9.4, z: -12.6, kind: "low" },
    // Mid, north lane
    { x: -15, z: 5.4, kind: "logs", turn: true },
    { x: 5.6, z: 9.2, kind: "fullCrate" },
    { x: 7.3, z: 8.6, kind: "jumpCrate" },
    { x: -3.4, z: 7.4, kind: "low" },
    // Mid, south lane
    { x: -8.8, z: -7.6, kind: "logs", turn: true },
    { x: 11.6, z: -5.4, kind: "fullCrate" },
    { x: 9.9, z: -4.9, kind: "jumpCrate" },
    { x: 0.4, z: -9.2, kind: "jumpCrate" },
    // East street
    { x: 15.6, z: 0.4, kind: "truck" },
    { x: 22.4, z: -4.4, kind: "fullCrate" },
    { x: 23.6, z: 2.2, kind: "low" },
    { x: 21, z: -10.6, kind: "jumpCrate" },
    { x: 20.4, z: -21, kind: "fullCrate" },
    { x: 38, z: -12, kind: "fullCrate" },
    { x: 37, z: 15, kind: "jumpCrate" },
    // West docks
    { x: -32.6, z: 13.2, kind: "jumpCrate" },
    { x: -24.6, z: 21, kind: "fullCrate" },
    { x: -18.6, z: 15, kind: "jumpCrate" },
    { x: -23.4, z: -13.6, kind: "fullCrate" },
    { x: -33, z: -14, kind: "logs", turn: true },
    { x: -21.4, z: -21, kind: "jumpCrate" },
    { x: -4.2, z: -22.4, kind: "fullCrate" },
  ],
  areas: [
    { x: -5, z: 18.5, w: 18, d: 13, name: "Ice" },
    { x: 10, z: 15, w: 12, d: 3, name: "Bridge" },
    { x: 1, z: -1.5, w: 10, d: 9, name: "Winch house" },
    { x: 10, z: -16, w: 16.4, d: 9.2, name: "Slip" },
    { x: 21.7, z: 12.25, w: 11.4, d: 11.5, name: "Boat shed" },
    { x: -21, z: -4, w: 10, d: 10, name: "Net shed" },
    { x: -12, z: -18, w: 10, d: 7, name: "Rope store" },
    { x: 28, z: -16.6, w: 9, d: 7, name: "Coal shed" },
    { x: 0, z: -22.6, w: 48, d: 3.6, name: "Quay" },
    { x: 0, z: 7.5, w: 32, d: 9, name: "Ice yard" },
    { x: 0, z: -8.7, w: 32, d: 5.4, name: "Keel yard" },
    { x: 22, z: 0, w: 12, d: 13, name: "East street" },
    { x: -38.5, z: 4, w: 12, d: 57, name: "Ember dock" },
    { x: 38.5, z: 4, w: 12, d: 57, name: "Stone dock" },
  ],
  sites: [
    { id: "loft", call: "A", name: "Ice", x: -0.6, z: 20, y: LOFT, w: 6.4, d: 5.6 },
    { id: "well", call: "B", name: "Slip", x: 10, z: -16.6, w: 6.4, d: 6 },
  ],
  plantSpawns: [[-41.5, 6], [-41.5, 8], [-41.5, 10], [-39.6, 7], [-39.6, 9]],
  watchSpawns: [[33, 1.8], [33, 3.8], [33, 5.8], [34.8, 2.8], [34.8, 4.8]],
  routes: [
    [[-38, 8], [-27, 12.4], [-20, 18], [-13, 18], [-12.9, 20], [-12.9, 22.8, LOFT], [-8, 23.6, LOFT], [-0.6, 20, LOFT]],
    [[-38, 8], [-26, 5], [-15, 7.8], [-10, 9.6], [-10, 13, LOFT], [-5, 17, LOFT], [-0.6, 20, LOFT]],
    [[-38, 8], [-34, -1], [-33.8, -10], [-26, -12], [-18.6, -17], [-12, -18], [-5, -18.8], [0, -16], [10, -16.6]],
    [[-38, 8], [-27, 4], [-15, -4.6], [-5.6, -3.6], [1, -3], [3.4, -7.4], [8.6, -10.8], [10, -16.6]],
    [[33, 5.4], [28.6, 11], [26.3, 12.2], [26.3, 14.8, LOFT], [18, 15, LOFT], [10, 15, LOFT], [3, 15, LOFT], [-0.6, 20, LOFT]],
    [[33, 5.4], [25, 0], [18, 4.6], [9.2, 4], [3, 7], [2, 10.6], [-4, 11], [-4, 15], [-10.8, 19], [-12.9, 20], [-12.9, 22.8, LOFT], [-0.6, 20, LOFT]],
    [[33, 5.4], [26, 1], [21.6, -8], [20, -18.4], [14, -18.2], [10, -16.6]],
    [[33, 5.4], [24, 0], [14, -3], [13.4, -9], [12.6, -12.6], [10, -16.6]],
    [[33, 5.4], [35, -11], [32, -15.6], [28, -17], [22, -18], [10, -16.6]],
    [[-7, 1.5], [-3, 1.5, LOFT], [2, 0, LOFT], [2, -4, LOFT]],
  ],
  lamps: [[-28, 12.4], [-16, 10.4], [-7, 3.8], [8, 11], [18, -1], [29.4, 7.6], [7, -8.4], [-15, -11], [22.6, -7.4], [-36, 13], [-6.4, -22.6]],
  lights: [[-0.6, 20, 5.1], [-9.6, 19, 5.1], [1, -1, 5.1], [21, 11, 5.1], [-9.6, 17, 2.4], [10, -16, 2.3], [1, -2, 2.4], [22, 12, 2.4], [-21, -4, 2.6], [-12, -18, 2.4], [28, -16.6, 2.4]],
};

export function buildWharf(scene: THREE.Scene): World {
  return compileLayout(scene, WHARF_SPEC);
}
