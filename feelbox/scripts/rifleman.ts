import assert from "node:assert/strict";
import * as THREE from "three";
import { applyLookChoice, DEFAULT_LOOK, LOOK_SLOTS } from "../src/look.ts";
import { buildPawn, meshStyle, poseStance, setPawnHeldVisible } from "../src/pawn.ts";
import { pawnHitMeshes } from "../src/combat.ts";
import { carriedKar } from "../src/rifleModel.ts";
import { sculptHead } from "../src/pawns/rifleman/head.ts";
import { boot, leg, sleeves, uniform } from "../src/pawns/rifleman/kit.ts";

assert.equal(meshStyle.current, "rifleman");
const root = new THREE.Group();
const material = new THREE.MeshStandardMaterial({ vertexColors: true });
const dye = 0xbd4227, trim = 0xffbb58;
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
    const surfaces = slot.view === "portrait" ? [sculptHead(look, dye, trim)] :
      slot.key === "shirt" ? [uniform(look, dye, trim), sleeves(look, dye, trim)] :
      slot.key === "shoes" ? [boot(look, 1)] : [leg(look, 1, false), leg(look, 1, true)];
    for (const surface of surfaces) {
      const g = surface.mesh(material).geometry;
      for (const attr of Object.values(g.attributes)) assert.ok(attr.array.every(Number.isFinite));
      assert.ok(g.index?.array.every(i => i < g.attributes.position.count));
      g.dispose();
    }
    tested++;
  }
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
