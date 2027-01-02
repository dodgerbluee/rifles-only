/** Who hit you, where it points, and where markers land on the screen. */
import assert from "node:assert/strict";
import * as THREE from "three";
import { bearing, chainWord, place, whoHit, type SeenShot } from "../src/awareness";
import { SurfaceMap } from "../src/surface";
import { wayFrom } from "../src/pawns/rifleman/motion";
import { createPawnSteps, stepGain } from "../src/steps";

const me = { x: 0, z: 0 };
const near = (a: number, b: number) => assert.ok(Math.abs(a - b) < 0.01, `${a} is not ${b}`);
near(bearing(me, 0, { x: 0, z: -5 }), 0);
near(bearing(me, 0, { x: 5, z: 0 }), 90);
near(bearing(me, 0, { x: -5, z: 0 }), -90);
near(Math.abs(bearing(me, 0, { x: 0, z: 5 })), 180);
// Turned left, what was ahead is now on the right.
near(bearing(me, Math.PI / 2, { x: 0, z: -5 }), 90);

const shot = (o: Partial<SeenShot>): SeenShot => ({ id: 2, x: 20, y: 1.6, z: 0, tx: 0.2, ty: 1.2, tz: 0, flesh: true, at: 1, ...o });
const body = { x: 0, y: 0, z: 0 };
assert.equal(whoHit([shot({})], body, 1.1, 1)?.id, 2);
assert.equal(whoHit([shot({ id: 1 })], body, 1.1, 1), null, "never your own shot");
assert.equal(whoHit([shot({})], body, 3, 1), null, "not an old one");
assert.equal(whoHit([shot({ tx: 6 })], body, 1.1, 1), null, "not one that went elsewhere");
assert.equal(whoHit([shot({ id: 3, tx: 1, flesh: false }), shot({})], body, 1.1, 1)?.id, 2);

const cam = new THREE.PerspectiveCamera(90, 16 / 9, 0.05, 400);
cam.updateMatrixWorld(true);
const mid = place(cam, { x: 0, y: 0, z: -10 }, 1600, 900, 60);
near(mid.x, 800); near(mid.y, 450); assert.equal(mid.off, false);
for (const at of [{ x: 3, y: 0, z: 10 }, { x: -50, y: 0, z: -1 }, { x: 0, y: 0, z: 9 }, { x: 0, y: 40, z: -2 }]) {
  const q = place(cam, at, 1600, 900, 60);
  assert.equal(q.off, true);
  assert.ok(q.x >= 59.9 && q.x <= 1540.1 && q.y >= 59.9 && q.y <= 840.1, JSON.stringify(q));
}
assert.ok(place(cam, { x: 3, y: 0, z: 10 }, 1600, 900, 60).x > 800, "behind and right stays right");

assert.equal(chainWord(1, 1, 5), "");
assert.equal(chainWord(2, 2, 5), "Double kill");
assert.equal(chainWord(1, 5, 5), "Ace");
assert.equal(chainWord(2, 2, 2), "Double kill", "two against two is no ace");

// A wooden floor with a brick wall standing on it.
const map = new SurfaceMap();
map.add("wood", new THREE.PlaneGeometry(6, 6).rotateX(-Math.PI / 2));
map.add("brick", new THREE.PlaneGeometry(6, 3).translate(0, 1.5, 0));
const up = new THREE.Vector3(0, 1, 0), out = new THREE.Vector3(0, 0, 1);
assert.equal(map.at(new THREE.Vector3(1, 0.05, 1), up), "wood");
assert.equal(map.at(new THREE.Vector3(1, 1, 0.04), out), "brick");
assert.equal(map.at(new THREE.Vector3(1, 1, 1), out), null);
assert.equal(map.at(new THREE.Vector3(90, 0, 0), up), null);

assert.equal(wayFrom(0.1), 0);
assert.equal(wayFrom(Math.PI - 0.1), 1);

const steps = createPawnSteps();
assert.equal(steps.tick(1, 0), null);
let n = 0;
for (let g = 0; g <= Math.PI * 4; g += 0.1) if (steps.tick(1, g)) n++;
assert.ok(n >= 3 && n <= 5, `two strides a cycle, got ${n}`);
assert.equal(steps.tick(1, 99), null, "a teleport is silent");
assert.ok(stepGain({ prone: true }) < stepGain({ crouch: true }) && stepGain({ crouch: true }) < stepGain({}));
console.log("awareness ok");
