/** Battle royale rules: plates, boxes, the storm, the island, dropping in, and what the browser is told. */
import assert from "node:assert/strict";
import * as THREE from "three";
import { ALL_MAPS, buildMap, isRoyaleMap, MAPS, ROYALE_MAPS } from "../src/maps";
import { walkPath } from "../src/nav";
import type { PlayerInput, Snapshot } from "../src/net";
import { createWireBuf, packSnap, unpackSnap } from "../src/netWire";
import { emptyInput } from "../src/peers";
import { airStep, canPlate, COUNTDOWN, dropKit, inReach, isGun, outside, PLATE_HP, rollBox, SEATS, soak, STAGES, startZone, tickZone, type Faller } from "../src/royale";
import { createRoyaleSim } from "../src/royaleSim";

const DT = 1 / 60;
const me = (s: Snapshot, peer = 1) => s.pawns.find((p) => p.netId === peer)!;
const step = (sim: { tick(dt: number): void }, secs: number, each?: (t: number) => void) => {
  for (let t = 0; t < secs; t += DT) {
    each?.(t);
    sim.tick(DT);
  }
};
const jumpy = (t: number, extra: Partial<PlayerInput> = {}): PlayerInput => ({ ...emptyInput(), weapon: "knife", jump: Math.floor(t * 4) % 2 === 0, ...extra });

// Plates stop body shots, not headshots, and never more than they have left.
assert.deepEqual(soak(50, 50, false), { armour: 0, hurt: 0 });
assert.deepEqual(soak(100, 50, false), { armour: 50, hurt: 0 });
assert.deepEqual(soak(20, 50, false), { armour: 0, hurt: 30 });
assert.deepEqual(soak(100, 100, true), { armour: 100, hurt: 100 });
assert.equal(canPlate({ ...dropKit(), plates: 1, armour: PLATE_HP * 2 }), false, "no third plate");
assert.equal(canPlate({ ...dropKit(), plates: 1, armour: PLATE_HP }), true);
assert.equal(canPlate({ ...dropKit(), armour: 0 }), false, "none to fit");

// Boxes: rounds always, rifles mostly, plates often.
{
  const boxes = Array.from({ length: 2000 }, () => rollBox(Math.random));
  const share = (f: (k: string) => boolean) => boxes.filter((b) => b.some((i) => f(i.kind))).length / boxes.length;
  assert.equal(share((k) => k === "ammo"), 1);
  assert.ok(Math.abs(share(isGun) - 0.8) < 0.05, `rifles in ${share(isGun)}`);
  assert.ok(share((k) => k === "plate") > 0.6, "plates are common");
}

// The storm only ever closes, stays inside itself, and ends at nothing.
{
  const world = { minX: -86, maxX: 86, minZ: -74, maxZ: 74 };
  const z = startZone(world, Math.random);
  assert.ok(!outside(z, 86, 74), "starts past the corners");
  let r = z.r;
  const total = STAGES.reduce((a, s) => a + s.wait + s.close, 0);
  for (let t = 0; t < total + 1; t += DT) {
    tickZone(z, DT, Math.random);
    assert.ok(z.r <= r + 1e-6, "never opens");
    r = z.r;
  }
  assert.ok(z.r < 0.01, `closed to ${z.r}`);
  assert.ok(total < 300, "a game cannot outlast five minutes of storm");
}

// The map: kept out of the bomb rotation, and every box can be walked to.
assert.ok(ROYALE_MAPS.length && ROYALE_MAPS.every((m) => isRoyaleMap(m.id) && !MAPS.some((x) => x.id === m.id)));
assert.equal(ALL_MAPS.length, MAPS.length + ROYALE_MAPS.length);
{
  const world = buildMap(new THREE.Scene(), "skerry");
  assert.ok(world.loot!.length >= SEATS * 2, "two boxes each at least");
  const from = new THREE.Vector3(world.plantSpawns[0]!.x, world.plantSpawns[0]!.y, world.plantSpawns[0]!.z);
  for (const b of world.loot!) assert.ok(walkPath(world.colliders, world.bounds, from, new THREE.Vector3(b.x, b.y, b.z)), `no way to the box at ${b.x}, ${b.z}`);

  // Not through a wall: the barn box from outside the barn, and from beside it.
  const wall = [{ min: new THREE.Vector3(0.9, 0, -3), max: new THREE.Vector3(1.1, 3, 3) }] as typeof world.colliders;
  assert.equal(inReach({ x: 0, y: 0, z: 0 }, { x: 1.7, y: 0, z: 0 }, 2, wall), false);
  assert.equal(inReach({ x: 0, y: 0, z: 0 }, { x: 1.7, y: 0, z: 0 }, 2, []), true);

  // A fall ends on your feet, with the parachute open before the ground.
  const a: Faller = { x: 20, y: 118, z: 20, vy: 0, air: "fall" };
  let chute = 0;
  let t = 0;
  for (; a.air && t < 30; t += DT) {
    airStep(a, 0, ["KeyW"], DT, world.colliders, world.bounds);
    if (a.air === "chute") chute ||= a.y;
  }
  assert.equal(a.air, "", "lands");
  assert.ok(chute > a.y + 15, "parachute opens in time");
  assert.ok(t > 4 && t < 12, `down in ${t.toFixed(1)}s`);
}

// A person drops with a knife, opens a box, and what the browser is told matches the server.
{
  const sim = createRoyaleSim({ patience: 999, botSkill: "easy" });
  step(sim, 1);
  assert.equal(sim.snapshot().pawns.length, 0, "nobody in, nothing runs");
  sim.join(1, "Ada", undefined, undefined, undefined, "ada");
  sim.tick(DT);
  assert.equal(sim.snapshot().pawns.length, SEATS, "bots fill the seats");
  step(sim, COUNTDOWN + 0.5, () => sim.setInput(1, emptyInput()));
  let s = sim.snapshot();
  assert.equal(s.royale!.stage, "plane");
  assert.equal(s.royale!.kits[me(s).id]!.air, "plane");
  assert.deepEqual(s.royale!.kits[me(s).id]!.guns, [null, null]);

  const buf = createWireBuf();
  let seen: Snapshot | null = null;
  const boxes = buildMap(new THREE.Scene(), "skerry").loot!;
  let n = 0;
  step(sim, 40, (t) => {
    if (n++ % 3) return;
    s = sim.snapshot();
    {
      seen = unpackSnap(JSON.parse(JSON.stringify(packSnap(s, buf))), seen);
      const a = seen.royale!;
      const b = s.royale!;
      assert.deepEqual(a.items.map((i) => i.id).sort(), b.items.map((i) => i.id).sort(), "same things on the ground");
      assert.equal(a.opened.length, b.opened.length);
      for (const p of s.pawns) assert.deepEqual(a.kits[p.id]!.guns, b.kits[p.id]!.guns);
    }
    const p = me(s);
    if (!p.alive) return;
    const k = s.royale!.kits[p.id]!;
    // Nearest unopened box, in the air and on the ground.
    const q = boxes.map((b, i) => ({ ...b, i, d: Math.hypot(b.x - p.x, b.z - p.z) })).filter((b) => !s.royale!.opened.includes(b.i)).sort((x, y) => x.d - y.d)[0]!;
    sim.setInput(1, jumpy(t, { jump: k.air === "plane" && jumpy(t).jump, yaw: Math.atan2(-(q.x - p.x), -(q.z - p.z)), keys: q.d > 1.5 ? ["KeyW"] : [], use: q.d < 1.9 }));
  });
  assert.ok(sim.snapshot().royale!.opened.length > 5, "boxes get opened");
}

console.log("royale ok");
