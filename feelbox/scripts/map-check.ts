/**
 * Layout compiler + walk-out checks. New maps must pass before they ship.
 *   npx tsx scripts/map-check.ts
 */
import * as THREE from "three";
import { hasLos } from "../src/world.ts";
import { checkWorld } from "../src/maps/check.ts";
import { compileLayout, YARD_SPEC } from "../src/maps/layout.ts";
import { buildMap, MAPS, type MapId } from "../src/maps/index.ts";

let failed = 0;
function report(title: string, issues: { ok: boolean; name: string; detail?: string }[]) {
  console.log(`\n${title}`);
  for (const i of issues) {
    if (!i.ok) failed += 1;
    console.log(`${i.ok ? "ok" : "FAIL"}  ${i.name}${i.detail ? `  ${i.detail}` : ""}`);
  }
}

const scene = new THREE.Scene();
const yard = compileLayout(scene, YARD_SPEC);
report("compiled Yard", checkWorld(yard));

const only = process.argv[2];
if (only && only !== "yard") {
  const id = only as MapId;
  if (!MAPS.some((m) => m.id === id)) {
    console.error(`unknown map ${only}`);
    process.exit(1);
  }
  report(id, checkWorld(buildMap(new THREE.Scene(), id)));
}

// A ramp whose faces point inward can be walked on but not seen.
{
  const spec = { ...YARD_SPEC, ramps: [{ x: 0, z: 0, w: 4, d: 6, rise: 2, dir: "e" as const }] };
  const sheet = new THREE.Scene();
  compileLayout(sheet, spec);
  sheet.updateMatrixWorld(true);
  const hits = new THREE.Raycaster(new THREE.Vector3(0.5, 9, 0.3), new THREE.Vector3(0, -1, 0)).intersectObject(sheet, true);
  const y = hits[0]?.point.y ?? NaN;
  report("ramp", [{ ok: Math.abs(y - 1.25) < 0.05, name: "slope shows from above", detail: `y=${y.toFixed(2)}` }]);
}

// Nobody should be in the other side's sights before taking a step.
for (const id of ["wharf", "parish", "cut", "dday", "bastion", "sawmill"] as const) {
  const w = buildMap(new THREE.Scene(), id);
  let seen = 0;
  for (const a of w.plantSpawns) for (const b of w.watchSpawns) if (hasLos(a.x, a.y + 1.6, a.z, b.x, b.y + 1.6, b.z, w.colliders)) seen += 1;
  report(id, [...checkWorld(w), { ok: seen === 0, name: "spawns are out of each other's sight", detail: `pairs=${seen}` }]);
}

if (failed) {
  console.error(`\n${failed} check(s) failed`);
  process.exit(1);
}
console.log("\nmap layout checks out");
