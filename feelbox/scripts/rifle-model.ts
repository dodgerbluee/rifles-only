import assert from "node:assert/strict";
import * as THREE from "three";
import { makeKar98, makeKar98Scoped, makeKar98Two, makeMosin, poseAmmo, poseBolt } from "../src/weapons.ts";

for (const make of [makeKar98, makeKar98Two, makeKar98Scoped, makeMosin]) {
  const view = make();
  const stock = view.root.getObjectByName("rifle-stock");
  const fittings = view.root.getObjectByName("rifle-fittings");
  assert.ok(stock instanceof THREE.Mesh && fittings instanceof THREE.Mesh);
  for (const mesh of [stock, fittings]) {
    const geometry = mesh.geometry as THREE.BufferGeometry;
    assert.ok(geometry.attributes.position.array.every(Number.isFinite));
    assert.ok(geometry.index?.array.every(i => i < geometry.attributes.position.count));
  }
  view.root.updateMatrixWorld(true);
  const home = view.bolt.position.clone();
  const knob = view.bolt.userData.knob as THREE.Object3D;
  const lever = view.bolt.children.find(child => child instanceof THREE.Mesh);
  assert.ok(lever && new THREE.Box3().setFromObject(lever).containsPoint(knob.getWorldPosition(new THREE.Vector3())));
  poseBolt(view, .52);
  assert.ok(view.bolt.position.z > home.z);
  poseBolt(view, 1);
  assert.ok(view.bolt.position.equals(home));
  poseAmmo(view, 0, 5, .5);
  assert.ok(view.clip.visible);
  poseAmmo(view, 5, 5, 1);
  assert.ok(!view.clip.visible && view.rounds.every(round => round.visible));
  console.log(view.id, "geometry, bolt and reload passed");
}
