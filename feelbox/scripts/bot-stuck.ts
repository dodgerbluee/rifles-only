/**
 * Bots should leave spawn and keep moving along their route, not pin on the
 * same wall, until they are where their job wants them. Since bots got jobs that
 * is not always the site itself: most hold an approach to it, so "arrived" means
 * at the goal they were given. Planting and cutting are done standing still.
 */
import * as THREE from "three";
import { createBots, updateBots, type Bot } from "../src/bots.ts";
import { createMatch } from "../src/match.ts";
import { buildMap, MAPS, type MapId } from "../src/maps/index.ts";
import { groundHeight, inSite, walkMove, type World } from "../src/world.ts";

// Plans differ every round, so pin the dice. SEED=n tries another set, MAP=cut one map.
const SEED = Number(process.env.SEED ?? 1) * 7919;
let dice = SEED;
Math.random = () => {
  dice = (dice + 0x6d2b79f5) | 0;
  let t = Math.imul(dice ^ (dice >>> 15), 1 | dice);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
};

let failed = 0;
function check(name: string, ok: boolean, extra = "") {
  if (!ok) failed += 1;
  console.log(`${ok ? "ok" : "FAIL"}  ${name}${extra ? `  ${extra}` : ""}`);
}

const R = 0.32;

/** Long enough to cross the largest map (dust2) and plant. */
const SECONDS = 75;

/** Walk straight from one route point to the next with the players' own movement. */
function walkTo(colliders: World["colliders"], from: THREE.Vector3, to: THREE.Vector3) {
  let { x, y, z } = from;
  for (let i = 0; i < 80; i++) {
    const dx = to.x - x;
    const dz = to.z - z;
    const len = Math.hypot(dx, dz);
    if (len < 0.02) break; // Any farther off and a heel can still be on the ledge.
    const step = Math.min(len, 0.1);
    const floor = groundHeight(colliders, x, z, R, y);
    const n = walkMove(colliders, { x, y, z }, (dx / len) * step, (dz / len) * step, R, 1.7, true);
    x = n.x;
    z = n.z;
    y = n.y > y ? n.y : floor;
  }
  y = groundHeight(colliders, x, z, R, y); // A route may end by stepping off a ledge.
  return Math.hypot(to.x - x, to.z - z) < 0.45 && Math.abs(to.y - y) < 0.6;
}

function onTheJob(b: Bot, world: World, wire: { x: number; y: number; z: number }) {
  if (b.role === "plant") return inSite(world, b.site, b.x, b.z, b.y);
  const goal = b.role === "cut" || b.role === "recover" ? wire : b.routeGoal;
  return Math.hypot(b.x - goal.x, b.z - goal.z) < 1.35 && Math.abs(b.y - goal.y) < 1.7;
}

/** Every map starts from its own dice, so redrawing one does not reshuffle the rest. */
function runMap(id: MapId, from = SEED) {
  dice = from;
  const scene = new THREE.Scene();
  const world = buildMap(scene, id);
  const match = createMatch({ claimLocal: false, freezeTime: 0 });
  match.phase = "live";
  const bots = createBots(scene, world, match);
  const pin = bots.map(() => 0);
  const arrived = bots.map(() => -1);

  const gap: string[] = [];
  for (const b of bots) {
    for (let i = 0; i < b.path.length - 1; i++) {
      const a = b.path[i]!;
      const c = b.path[i + 1]!;
      if (!walkTo(world.colliders, a, c)) {
        gap.push(`id=${b.id} ${i}->${i + 1} ${a.toArray().map((v) => v.toFixed(1))} > ${c.toArray().map((v) => v.toFixed(1))}`);
      }
    }
  }

  let t = 1;
  for (let i = 0; i < SECONDS * 30; i++) {
    t += 1 / 30;
    const before = bots.map((b) => ({ x: b.x, z: b.z }));
    updateBots(bots, 1 / 30, t, world.colliders, world, match, [], false, () => {}, () => false, []);
    for (const [j, b] of bots.entries()) {
      if (onTheJob(b, world, match.wire)) {
        if (arrived[j]! < 0) arrived[j] = t;
        continue;
      }
      const d = Math.hypot(b.x - before[j]!.x, b.z - before[j]!.z);
      // Waiting for a teammate to get clear is not being stuck.
      if (d < 0.02 && t >= b.pauseUntil) pin[j] += 1 / 30;
    }
  }

  const stuck: string[] = [];
  const far: string[] = [];
  for (const [i, b] of bots.entries()) {
    const next = b.path[b.wp] ?? b.routeGoal;
    const line = `id=${b.id} ${b.team} ${b.role} ${b.site} pin=${pin[i]!.toFixed(1)}s wp=${b.wp}/${b.path.length} pos=${b.x.toFixed(1)},${b.y.toFixed(1)},${b.z.toFixed(1)} next=${next.toArray().map((v) => v.toFixed(1))} goal=${b.routeGoal.toArray().map((v) => v.toFixed(1))}`;
    if (pin[i]! > 4) stuck.push(line);
    if (arrived[i]! < 0) far.push(line);
  }

  console.log(`\n${id}  bots=${bots.length} stuck=${stuck.length} far=${far.length} gaps=${gap.length}`);
  for (const line of stuck) console.log(`  PIN ${line}`);
  for (const line of far) console.log(`  FAR ${line}`);
  for (const line of gap.slice(0, 6)) console.log(`  GAP ${line}`);
  check(`${id}: bots do not pin on walls`, stuck.length === 0, `stuck=${stuck.length}/${bots.length}`);
  check(`${id}: bots get where they are sent`, far.length === 0, `far=${far.length}/${bots.length}`);
  check(`${id}: the Wire gets planted`, match.wire.mode === "planted", match.wire.mode);
  check(`${id}: bot routes are walkable`, gap.length === 0, `gaps=${gap.length}`);
}

for (const m of MAPS) if (!process.env.MAP || process.env.MAP === m.id) runMap(m.id);

// A round where a bot's way upstairs leads right under its own post. It used to turn back there for ever.
if (!process.env.MAP) runMap("dust2", -1567270421);

if (failed) {
  console.error(`\n${failed} case(s) failed`);
  process.exit(1);
}
console.log("\nbots do not pin on walls");
