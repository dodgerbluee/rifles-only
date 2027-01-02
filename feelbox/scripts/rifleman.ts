import assert from "node:assert/strict";
import * as THREE from "three";
import { applyLookChoice, DEFAULT_LOOK, LOOK_SLOTS } from "../src/look.ts";
import { buildPawn, meshStyle, poseStance, setPawnHeldVisible } from "../src/pawn.ts";
import { pawnHitMeshes } from "../src/combat.ts";
import { carriedKar } from "../src/rifleModel.ts";
import { sculptHead } from "../src/pawns/rifleman/head.ts";
import { PALETTES } from "../src/pawns/rifleman/palette.ts";
import { bodyGeometry } from "../src/pawns/rifleman/skin.ts";
import { bands, boot, coat, gear, trousers } from "../src/pawns/rifleman/kit.ts";

assert.equal(meshStyle.current, "rifleman");
const root = new THREE.Group();
const material = new THREE.MeshStandardMaterial({ vertexColors: true });
const c = PALETTES.ember;
let reference: number[][] | undefined;
let tested = 0;
for (const slot of LOOK_SLOTS) {
  if (slot.key === "melee") continue;
  for (const choice of slot.options) {
    const look = applyLookChoice(DEFAULT_LOOK, slot.key, choice.id);
    const parts = buildPawn(root, "ember", 4, look);
    root.updateMatrixWorld(true);
    const bounds = pawnHitMeshes(root).map(obj => {
      const box = new THREE.Box3().setFromObject(obj);
      return [...box.min.toArray(), ...box.max.toArray()];
    });
    reference ??= bounds;
    assert.deepEqual(bounds, reference, "cosmetic options must not change hit volumes");
    assert.equal(parts.head.parent, parts.body);
    const surfaces = slot.view === "portrait" ? [sculptHead(look, c, 9)] :
      slot.key === "shirt" ? [coat(look, c, 24), gear(look, c), bands(look, c)] :
      slot.key === "shoes" ? [boot(look, 1, c), boot(look, -1, c)] : [trousers(look, c, 24)];
    for (const surface of surfaces) {
      const g = surface.mesh(material).geometry;
      for (const attr of Object.values(g.attributes)) assert.ok(attr.array.every(Number.isFinite));
      assert.ok(g.index?.array.every(i => i < g.attributes.position.count));
      g.dispose();
    }
    tested++;
  }
}
// Every vertex of a dressed body hangs from bones, by shares that add up to one.
for (const cell of [13, 26]) {
  const g = bodyGeometry(DEFAULT_LOOK, c, cell);
  const { skinWeight: w, skinIndex: b, position } = g.attributes;
  assert.ok(w && b && position && w.count === position.count);
  for (let i = 0; i < w.count; i++) {
    assert.ok(Math.abs(w.getX(i) + w.getY(i) + w.getZ(i) + w.getW(i) - 1) < 0.01, `vertex ${i} is not fully bound`);
    assert.ok(Math.max(b.getX(i), b.getY(i), b.getZ(i), b.getW(i)) < 12);
  }
  // Soles on the ground, head room above the collar, nothing flung out of the figure.
  g.computeBoundingBox();
  const box = g.boundingBox!;
  assert.ok(Math.abs(box.min.y) < 0.02, `soles at ${box.min.y}`);
  assert.ok(box.max.y > 1.45 && box.max.y < 1.6, `collar at ${box.max.y}`);
  assert.ok(box.max.x < 0.4 && box.min.x > -0.4 && box.min.z > -0.35 && box.max.z < 0.4);
  g.dispose();
}
const weapon = carriedKar();
const bounds = new THREE.Box3().setFromObject(weapon);
assert.ok(bounds.min.z < -1 && Math.abs(bounds.max.z) < .01);
weapon.traverse(obj => { if (obj instanceof THREE.Mesh) obj.geometry.dispose(); });
material.dispose();
const head = root.userData.head as THREE.Mesh;
const height = () => head.getWorldPosition(new THREE.Vector3()).y;
const standing = height();
poseStance(root, "crouch");
assert.ok(height() < standing - .3);
poseStance(root, "prone");
assert.ok(height() < .55);
poseStance(root, "stand");
assert.equal(height(), standing);
setPawnHeldVisible(root, false);
assert.equal(root.userData.rifle.visible, false);
console.log(`Rifleman passed ${tested} appearance checks, stance transitions and rifle visibility.`);
