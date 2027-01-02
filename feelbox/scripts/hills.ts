/**
 * Rolling ground is one grid of heights. Feet, bullets and the picture must all agree on it:
 * if they part, people float, sink, or get shot through a dune.
 */
import * as THREE from "three";
import { fieldRay, fieldY } from "../src/land.ts";
import { buildMap } from "../src/maps/index.ts";
import { snapWalk, walkPath } from "../src/nav.ts";
import { groundHeight, hasLos, rayShot, walkMove } from "../src/world.ts";

let failed = 0;
function check(name: string, ok: boolean, extra = "") {
  if (!ok) failed += 1;
  console.log(`${ok ? "ok" : "FAIL"}  ${name}${extra ? `  (${extra})` : ""}`);
}
let dice = 7;
const rnd = (a: number, b: number) => {
  dice = (dice * 16807) % 2147483647;
  return a + ((b - a) * dice) / 2147483647;
};

for (const id of ["cut", "dday"] as const) {
  const scene = new THREE.Scene();
  const w = buildMap(scene, id);
  const box = w.colliders.find((c) => c.land)!;
  const f = box.land!;
  const { minX, maxX, minZ, maxZ } = w.bounds;
  const only = [box];

  // Against a slow, careful march.
  let worst = 0;
  for (let i = 0; i < 400; i++) {
    const o = new THREE.Vector3(rnd(minX, maxX), 0, rnd(minZ, maxZ));
    o.y = fieldY(f, o.x, o.z) + rnd(0.3, 4);
    const d = new THREE.Vector3(rnd(-1, 1), rnd(-0.25, 0.1), rnd(-1, 1)).normalize();
    let slow = 90;
    for (let t = 0.04; t < 90; t += 0.02) {
      const x = o.x + d.x * t,
        z = o.z + d.z * t;
      if (x < box.min.x || x > box.max.x || z < box.min.z || z > box.max.z) break;
      if (o.y + d.y * t < fieldY(f, x, z)) {
        slow = t;
        break;
      }
    }
    const fast = fieldRay(f, o.x, o.y, o.z, d.x, d.y, d.z, 0.04, 90) ?? 90;
    const shot = rayShot(o, d, 90, only)?.dist ?? 90;
    // The march can step over a crest it only grazes, never the other way about.
    if (slow < 90) worst = Math.max(worst, fast - slow, slow - fast > 0.5 && slow - fast < 80 ? 0 : slow - fast, Math.abs(shot - fast));
  }
  check(`${id}: bullets stop where the ground is`, worst < 0.05, `off by ${worst.toFixed(3)} m`);

  scene.updateMatrixWorld(true);
  const ground = w.shootables.filter((o) => o instanceof THREE.Mesh && !(o.geometry instanceof THREE.BoxGeometry));
  let apart = 0;
  for (let i = 0; i < 60; i++) {
    const x = rnd(minX, maxX),
      z = rnd(minZ, maxZ);
    const hit = new THREE.Raycaster(new THREE.Vector3(x, 60, z), new THREE.Vector3(0, -1, 0)).intersectObjects(ground)[0];
    apart = Math.max(apart, Math.abs((hit?.point.y ?? 99) - fieldY(f, x, z)));
  }
  check(`${id}: the ground you see is the ground you stand on`, apart < 0.01, `apart by ${apart.toFixed(3)} m`);

  // Run across the whole map at good and bad frame rates.
  for (const fps of [144, 60, 20]) {
    let sunk = 0,
      flew = 0;
    for (const z of [minZ + 6, -8, 4, maxZ - 8]) {
      let p = { x: minX + 1, y: fieldY(f, minX + 1, z), z };
      for (let i = 0; p.x < maxX - 1 && i < 20 * fps; i++) {
        const floor = groundHeight(only, p.x, p.z, 0.32, p.y);
        const n = walkMove(only, p, 5.85 / fps, 0, 0.32, 1.78, true);
        p = { ...n, y: n.y > p.y ? n.y : floor };
        const gap = p.y - fieldY(f, p.x, p.z);
        sunk = Math.min(sunk, gap);
        flew = Math.max(flew, gap);
      }
    }
    // Feet trail the slope by one frame's step.
    check(`${id}: feet stay on the hills at ${fps} fps`, sunk > -0.5 && flew < 0.5, `${sunk.toFixed(2)} to ${flew.toFixed(2)} m`);
  }
  check(`${id}: nobody falls through from underneath`, groundHeight(only, 0, 0, 0.32, -5) === fieldY(f, 0, 0));

  let steep = 0;
  for (let x = minX; x < maxX; x++) for (let z = minZ; z < maxZ; z++) steep = Math.max(steep, Math.hypot(fieldY(f, x + 1, z) - fieldY(f, x, z), fieldY(f, x, z + 1) - fieldY(f, x, z)));
  check(`${id}: every slope can be walked up`, steep < 1.75, `steepest ${((Math.atan(steep) * 180) / Math.PI).toFixed(0)} degrees`);

  for (const s of w.sites)
    for (const [who, from] of [["planters", w.plantSpawns[0]!], ["watchers", w.watchSpawns[0]!]] as const) {
      const path = walkPath(w.colliders, w.bounds, from, new THREE.Vector3(s.x, s.y, s.z));
      check(`${id}: ${who} can walk to ${s.call}`, !!path && Math.abs(path.at(-1)!.y - s.y) < 0.3);
    }
  let off = "";
  for (const r of w.waypoints) for (const p of r) {
    const q = snapWalk(w.colliders, p, w.bounds);
    if (!q || q.distanceTo(p) > 0.95) off += ` ${p.x},${p.z}`;
  }
  check(`${id}: bot routes keep to open ground`, !off, off);
}

{
  const w = buildMap(new THREE.Scene(), "cut");
  const eye = (x: number, z: number): [number, number, number] => [x, groundHeight(w.colliders, x, z, 0.3, 3) + 1.6, z];
  check("a dune hides what is behind it", !hasLos(...eye(46, 2), ...eye(24, 2), w.colliders));
  const a = eye(24, 14), b = eye(-31, 13);
  check("the two knolls can shoot at each other", hasLos(...a, ...b, w.colliders), `${Math.hypot(a[0] - b[0], a[2] - b[2]).toFixed(0)} m`);
}

if (failed) {
  console.error(`\n${failed} case(s) failed`);
  process.exit(1);
}
console.log("\nfeet, bullets and the picture agree on the hills");
