/**
 * Pawns face -Z (rifle and hands). Toes and the leading stride must also go -Z.
 */
import * as THREE from "three";
import { DEFAULT_LOOK } from "../src/look.ts";
import { buildPawn, stepWalk } from "../src/pawn.ts";
import { boot as bootShape } from "../src/pawns/rifleman/kit.ts";

let failed = 0;
function check(name: string, ok: boolean, detail = "") {
  if (!ok) failed += 1;
  console.log(`${ok ? "ok" : "FAIL"}  ${name}${detail ? `  (${detail})` : ""}`);
}

/** Without a browser the pawn has no clothes, so hang the real boot where the game hangs it: off the knee. */
function boot(knee: THREE.Object3D, d: number) {
  const mesh = bootShape(DEFAULT_LOOK, d).mesh(new THREE.MeshBasicMaterial());
  knee.add(mesh);
  return mesh;
}

function wz(obj: THREE.Object3D) {
  if (obj === lBoot || obj === rBoot) return new THREE.Box3().setFromObject(obj, true).getCenter(new THREE.Vector3()).z;
  return obj.getWorldPosition(new THREE.Vector3()).z;
}

/** Soldiers stand with one foot back, so measure each boot from its own ankle. */
const ankle = (knee: THREE.Object3D) => knee.localToWorld(new THREE.Vector3(0, -0.36, 0)).z;

const root = new THREE.Group();
const parts = buildPawn(root, "ember", 1);
const walk = parts.walk;
if (!walk) {
  console.error("no walk rig");
  process.exit(1);
}
root.updateMatrixWorld(true);

const lBoot = boot(walk.lKnee, 1);
const rBoot = boot(walk.rKnee, -1);
root.updateMatrixWorld(true);

check("toes sit in front of the left ankle (-Z)", wz(lBoot) < ankle(walk.lKnee), `boot=${wz(lBoot).toFixed(3)} ankle=${ankle(walk.lKnee).toFixed(3)}`);
check("toes sit in front of the right ankle (-Z)", wz(rBoot) < ankle(walk.rKnee), `boot=${wz(rBoot).toFixed(3)} ankle=${ankle(walk.rKnee).toFixed(3)}`);

root.userData.gait = Math.PI / 2;
stepWalk(root, 0, true);
root.updateMatrixWorld(true);
check(
  "at peak stride, left foot is ahead of right (toward -Z)",
  wz(lBoot) < wz(rBoot),
  `L=${wz(lBoot).toFixed(3)} R=${wz(rBoot).toFixed(3)}`,
);

if (failed) {
  console.error(`\n${failed} case(s) failed`);
  process.exit(1);
}
console.log("\ntoes and stride both face -Z");
