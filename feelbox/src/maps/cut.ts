import * as THREE from "three";
import { compileLayout, type LayoutSpec } from "./layout";
import type { World } from "../world";

/** Open desert stands this high; the wash that gives the map its name is cut below it. */
const FLAT = 2.6;
/** Upper floor of the watchtower. */
const UP = 2.2 + 2.88;

/**
 * Desert hills, made for long shots. Ember comes from the east, Stone holds the west.
 * A is a roofless fort on the north ridge. B is a well between two knolls, looked down on by both.
 * The cut runs the width of the map below everyone's feet: the safe way across, until somebody
 * stands on its bank.
 */
export const CUT_SPEC: LayoutSpec = {
  id: "cut",
  title: "The Cut",
  blurb: "Dunes and long sightlines. Plant the Wire at A or B.",
  theme: "dust",
  lintels: true,
  bounds: { minX: -52, maxX: 52, minZ: -34, maxZ: 34 },
  land: {
    base: FLAT,
    mat: "sand",
    margin: 36,
    rough: 0.5,
    rise: { n: 9, s: 8, e: 8, w: 8 },
    hills: [
      // North ridge, with A on it, and a knoll at each end.
      { x: -6, z: 20, rx: 24, rz: 15, h: 5, top: 0.4 },
      { x: 28, z: 15, rx: 15, rz: 13, h: 6.6, top: 0.2 },
      { x: -35, z: 14, rx: 13, rz: 13, h: 5.6, top: 0.2 },
      // The two over B.
      { x: -21, z: -24, rx: 14, rz: 12, h: 5.2, top: 0.15 },
      { x: 22, z: -23, rx: 15, rz: 12, h: 5.6, top: 0.15 },
      // Keeps mid from being one long corridor.
      { x: 2, z: 4, rx: 12, rz: 7.5, h: 3, top: 0.1, turn: 0.35 },
      // Each side's own dune, so nobody is shot where they start.
      { x: 35, z: 0, rx: 9, rz: 12, h: 4.4, top: 0.15, turn: -0.2 },
      { x: -35, z: -2, rx: 9, rz: 12, h: 4.4, top: 0.15, turn: -0.2 },
    ],
    lanes: [
      { path: [[45, -15, 2.4], [38, -14, 1.2], [29, -10.5, 0.6], [20, -5.5, 0.3], [12, -5.5, 0.3], [4, -9, 0.3], [-8, -7, 0.3], [-20, -8, 0.3], [-30, -12, 1], [-42, -19, 2.4]], w: 5, side: 6, mat: "dirt" },
    ],
    pads: [
      { x: -6, z: 21, w: 15, d: 11, y: 7.4, side: 4 },
      { x: -1, z: -22, w: 19, d: 12, y: 2.2, side: 4 },
      { x: 46, z: 3, w: 5, d: 9, y: FLAT, side: 3 },
      { x: -46, z: 2, w: 5, d: 9, y: FLAT, side: 3 },
    ],
  },
  buildings: [
    // The fort. No roof, so the knolls can look in.
    { x: -6, z: 21, w: 14, d: 10, h: 2.7, roof: false, mat: "lime", doors: [{ wall: "s", at: -4 }, { wall: "e", at: 2 }, { wall: "w", at: -1.5 }], windows: [{ wall: "s", at: 2.6, width: 3 }, { wall: "e", at: -2.6, width: 2 }, { wall: "w", at: 2.4, width: 2 }, { wall: "n", at: 2, width: 2.6 }] },
    // Watchtower by the well.
    { x: 8, z: -26, w: 5.4, d: 5.4, floors: 2, interior: "empty", mat: "lime", doors: [{ wall: "w", at: -1 }], windows: [{ wall: "n", floor: 1, width: 2.4 }, { wall: "e", floor: 1, width: 2.4 }, { wall: "w", floor: 1, width: 2.4 }, { wall: "n", at: -1, width: 1.4 }] },
    { x: -8.4, z: -26, w: 6.6, d: 5.6, h: 2.8, mat: "lime", doors: [{ wall: "e", at: 0.6 }, { wall: "n", at: -1.4 }], windows: [{ wall: "w", width: 2 }] },
  ],
  slabs: [
    { x: 8, z: -26, w: 5.1, d: 5.1, y: UP, holes: [{ x: 9.7, z: -26.5, w: 1.7, d: 2.5 }] },
    { x: 8, z: -26, w: 5.1, d: 5.1, y: 2.24, h: 0.04, mat: "dirt" },
  ],
  climbs: [{ x: 9.7, z: -27, dir: "+z", height: 2.8, width: 1.5, startY: 2.2 }],
  partitions: [
    // Inside the fort: a broken cross wall.
    { x: -3.4, z: 24, w: 0.4, d: 3.4, h: 1.9, mat: "lime" },
    // The well.
    { x: -1, z: -21.4, w: 1.9, d: 1.9, h: 0.9, mat: "lime" },
    // Yard walls round B, low enough to shoot over.
    { x: -5.4, z: -16.8, w: 4.6, d: 0.45, h: 1.15, mat: "lime" },
    { x: 4.4, z: -16.8, w: 3.6, d: 0.45, h: 1.15, mat: "lime" },
  ],
  cover: [
    // A
    { x: -9.6, z: 23.6, kind: "jumpCrate" },
    { x: -1, z: 18.4, kind: "crate" },
    { x: -16.4, z: 17.6, kind: "boulder", turn: true },
    { x: 5.4, z: 15, kind: "rock" },
    { x: -4, z: 12.6, kind: "sandbags" },
    { x: 9, z: 24, kind: "boulder" },
    // B
    { x: 3.6, z: -20.6, kind: "fullCrate" },
    { x: -5.6, z: -21, kind: "jumpCrate" },
    { x: 11.4, z: -19, kind: "rock", turn: true },
    { x: -12, z: -18.4, kind: "rock" },
    // Sniper's nests
    { x: 24.6, z: 14, kind: "sandbags", turn: true },
    { x: 30, z: 11.6, kind: "rock" },
    { x: 28.4, z: 18.6, kind: "boulder" },
    { x: -31.6, z: 13, kind: "sandbags", turn: true },
    { x: -36, z: 10.4, kind: "rock" },
    { x: -36, z: 18, kind: "boulder", turn: true },
    { x: -18, z: -21, kind: "sandbags", turn: true },
    { x: -22.4, z: -18.6, kind: "rock" },
    { x: 18.6, z: -21.6, kind: "sandbags", turn: true },
    { x: 23.6, z: -18.4, kind: "rock" },
    { x: 25.4, z: -25.6, kind: "boulder" },
    // Mid
    { x: 2, z: 3.4, kind: "boulder", turn: true },
    { x: -2.6, z: 1, kind: "rock" },
    { x: 12.4, z: 5.4, kind: "boulder" },
    { x: 17.6, z: 1, kind: "rock", turn: true },
    { x: -12.4, z: 4.8, kind: "boulder" },
    { x: -18.6, z: 1.2, kind: "rock" },
    { x: -24.6, z: 4.6, kind: "boulder", turn: true },
    { x: 24.6, z: 1.6, kind: "boulder" },
    { x: -27.6, z: -3.4, kind: "rock", turn: true },
    { x: 31, z: -1.6, kind: "rock" },
    // Down in the cut
    { x: 10.6, z: -6.6, kind: "truck" },
    { x: 0.4, z: -9.4, kind: "rock" },
    { x: 22.6, z: -5.4, kind: "boulder" },
    { x: -13.6, z: -6.6, kind: "boulder", turn: true },
    { x: -22.6, z: -9.6, kind: "rock" },
    { x: 31.4, z: -11.4, kind: "fullCrate" },
    { x: -30.4, z: -11, kind: "fullCrate" },
    // Ways out of each camp
    { x: 42, z: 11, kind: "boulder" },
    { x: 38, z: 24, kind: "rock" },
    { x: 17, z: 24.6, kind: "rock", turn: true },
    { x: 44, z: -21, kind: "boulder", turn: true },
    { x: 35, z: -26, kind: "rock" },
    { x: -43, z: 11.4, kind: "boulder", turn: true },
    { x: -24.6, z: 25, kind: "rock" },
    { x: -44, z: -22, kind: "boulder" },
    { x: -34, z: -27, kind: "rock", turn: true },
    { x: 48.4, z: 9, kind: "jumpCrate" },
    { x: -48.4, z: 8.4, kind: "jumpCrate" },
    // Palms: round the well, and a few that lost their way.
    { x: -3.6, z: -18.6, kind: "palm" },
    { x: 2, z: -25, kind: "palm" },
    { x: -3, z: -26.6, kind: "palm" },
    { x: 13.6, z: -23.4, kind: "palm" },
    { x: -13.4, z: -23.6, kind: "palm" },
    { x: 41.6, z: 6.6, kind: "palm" },
    { x: -42, z: 6, kind: "palm" },
    { x: 19.6, z: 7.4, kind: "palm" },
    { x: -16.8, z: -12.6, kind: "palm" },
  ],
  areas: [
    { x: -6, z: 21, w: 14, d: 10, name: "Fort" },
    { x: -6, z: 19, w: 34, d: 20, name: "North ridge" },
    { x: 28, z: 15, w: 20, d: 18, name: "East knoll" },
    { x: -35, z: 14, w: 18, d: 18, name: "West knoll" },
    { x: -1, z: -22, w: 20, d: 13, name: "Well" },
    { x: 8, z: -26, w: 5.4, d: 5.4, name: "Tower" },
    { x: -21, z: -23, w: 17, d: 15, name: "South-west knoll" },
    { x: 22, z: -21, w: 18, d: 16, name: "South-east knoll" },
    { x: 0, z: -7, w: 66, d: 7.6, name: "The Cut" },
    { x: 2, z: 3, w: 22, d: 11, name: "Hump" },
    { x: 46, z: 3, w: 12, d: 20, name: "East camp" },
    { x: -46, z: 2, w: 12, d: 20, name: "West camp" },
  ],
  sites: [
    { id: "loft", call: "A", name: "Fort", x: -6.5, z: 20, w: 6.4, d: 6 },
    { id: "well", call: "B", name: "Well", x: -1, z: -21.4, w: 6.5, d: 6 },
  ],
  plantSpawns: [[46, 0], [46, 2], [46, 4], [47.6, 1], [47.6, 5]],
  watchSpawns: [[-46, -1], [-46, 1], [-46, 3], [-47.6, 0], [-47.6, 4]],
  routes: [
    [[46, 2], [40, 10], [28, 14], [16, 17], [6, 20], [-4, 20]],
    [[46, 2], [38, 8], [22, 5], [8, 9], [-4, 14], [-10, 17], [-7, 20]],
    [[46, 2], [42, -12], [33, -11.4], [20, -6], [6, -8], [1, -14], [0, -19]],
    [[46, 2], [43, -14], [33, -21], [22, -21], [12, -20], [3, -22]],
    [[46, 2], [38, 22], [22, 24], [10, 22], [0, 22], [-5, 21]],
    [[-46, 1], [-41, 9], [-34, 13], [-24, 17], [-14, 19.5], [-7, 20]],
    [[-46, 1], [-38, 8], [-22, 6], [-12, 11], [-10, 15], [-7, 20]],
    [[-46, 1], [-43, -13], [-32, -13], [-18, -8], [-6, -8], [-1, -14], [-2, -19]],
    [[-46, 1], [-43, -16], [-32, -22], [-21, -22], [-12, -20], [-4, -23]],
  ],
  lamps: [[-10.6, 14], [-10.6, -19.4], [43.4, 7.6], [-43.4, 6.4]],
};

export function buildCut(scene: THREE.Scene): World {
  return compileLayout(scene, CUT_SPEC);
}
