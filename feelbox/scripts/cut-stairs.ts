/**
 * Cut (and Cove/Parish) climbs used to act as XZ walls. Walking onto a tread
 * should lift you, and on a slow computer you should not fall through the flight.
 */
import * as THREE from "three";
import { buildMap } from "../src/maps/index.ts";
import { groundHeight, walkMove } from "../src/world.ts";

let failed = 0;
function check(name: string, ok: boolean, extra = "") {
  if (!ok) failed += 1;
  console.log(`${ok ? "ok" : "FAIL"}  ${name}${extra ? `  ${extra}` : ""}`);
}

const R = 0.32;

/** One step is one frame: 0.28 m is a running player at about 20 frames a second. */
const STEP = 0.28;

/** Walks with the game's own movement, covering the same distance whatever the step. */
function walk3(
  colliders: Parameters<typeof walkMove>[0],
  x: number,
  z: number,
  y: number,
  dx: number,
  dz: number,
  steps: number,
  step = STEP,
) {
  const len = Math.hypot(dx, dz) || 1;
  let peak = y;
  for (let i = 0; i < (steps * STEP) / step; i++) {
    const floor = groundHeight(colliders, x, z, R, y);
    const n = walkMove(colliders, { x, y, z }, (dx / len) * step, (dz / len) * step, R, 1.78, true);
    const went = Math.hypot(n.x - x, n.z - z);
    x = n.x;
    z = n.z;
    y = n.y > y ? n.y : floor;
    peak = Math.max(peak, y);
    if (went < step * 0.07) break;
  }
  return { x, z, y, peak };
}

const cut = buildMap(new THREE.Scene(), "cut");

const pit = walk3(cut.colliders, -14.2, 4, 0, -1, 0, 48);
check("Cut pit ramp climbs to the terrace", pit.peak >= 3, `y=${pit.peak.toFixed(2)} x=${pit.x.toFixed(1)}`);

const rim = walk3(cut.colliders, -24.2, 8, 3.2, -1, 0, 48);
check("Cut terrace ramp climbs to the rim", rim.peak >= 6, `y=${rim.peak.toFixed(2)} x=${rim.x.toFixed(1)}`);

// 60 and 30 frames a second, and the slowest frame with a knife out.
for (const step of [0.0975, 0.195, 0.366]) {
  const at = walk3(cut.colliders, -14.2, 4, 0, -1, 0, 24, step);
  check(`Cut pit ramp holds you at ${step} m a frame`, at.y >= 3, `y=${at.y.toFixed(2)} x=${at.x.toFixed(1)}`);
}

const north = walk3(cut.colliders, 0, 26, 0, 0, 1, 40);
check("Cut north wall still blocks", north.z < 32, `z=${north.z.toFixed(2)}`);

const cove = buildMap(new THREE.Scene(), "cove");
const dock = walk3(cove.colliders, -15.6, -16.2, 0, 0, 1, 30);
check("Depot dock climb is walkable", dock.peak >= 2.4, `y=${dock.peak.toFixed(2)}`);
const westLand = groundHeight(cove.colliders, -15.6, -12.2, R, 2.6);
check("Depot west stair landing is floored", westLand >= 2.7, `y=${westLand.toFixed(2)}`);
const eastLand = groundHeight(cove.colliders, -0.4, -12.2, R, 2.6);
check("Depot east stair landing is floored", eastLand >= 2.7, `y=${eastLand.toFixed(2)}`);
const garageLand = groundHeight(cove.colliders, 5.8, -13.2, R, 2.6);
check("Depot garage stair landing is floored", garageLand >= 2.7, `y=${garageLand.toFixed(2)}`);

const parish = buildMap(new THREE.Scene(), "parish");
const chapel = walk3(parish.colliders, -22.4, -1.5, 0, 1, 0, 30);
check("Parish climb is walkable", chapel.peak >= 2.4, `y=${chapel.peak.toFixed(2)}`);

if (failed) {
  console.error(`\n${failed} case(s) failed`);
  process.exit(1);
}
console.log("\nstairs are walkable");
