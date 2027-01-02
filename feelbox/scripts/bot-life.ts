/**
 * Bots used to walk the same three routes at one speed, in single file, and saw 16 m in
 * every direction at once. Plays a few openings and checks they spread out, notice what a
 * person would, and miss what a person would.
 */
import * as THREE from "three";
import { createBots, hearShot, resetBots, updateBots, type Bot, type Fighter } from "../src/bots.ts";
import { createMatch } from "../src/match.ts";
import { buildMap } from "../src/maps/index.ts";
import { planFor } from "../src/tactics.ts";

let dice = Number(process.env.SEED ?? 1) * 7919;
Math.random = () => {
  dice = (dice + 0x6d2b79f5) | 0;
  let t = Math.imul(dice ^ (dice >>> 15), 1 | dice);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
};

let failed = 0;
function check(name: string, ok: boolean, extra = "") {
  if (!ok) failed += 1;
  console.log(`${ok ? "ok" : "FAIL"}  ${name}${extra ? `  (${extra})` : ""}`);
}

const DT = 1 / 30;
const clear = () => false;

for (const id of ["wharf", "parish", "dust2", "cut", "dday"] as const) {
  const world = buildMap(new THREE.Scene(), id);
  const bots = createBots(new THREE.Scene(), world, createMatch({ claimLocal: false, freezeTime: 0 }));
  let trailing = 0,
    moving = 0;
  const routes = new Set<string>();
  const ROUNDS = 8;
  for (let round = 1; round <= ROUNDS; round++) {
    const match = createMatch({ claimLocal: false, freezeTime: 0 });
    match.phase = "live";
    match.round = round;
    resetBots(bots, world, match);
    for (let t = 0; t < 25; t += DT) {
      const was = bots.map((b) => [b.x, b.z] as const);
      updateBots(bots, DT, round * 100 + t, world.colliders, world, match, [], false, () => {}, clear);
      const v = bots.map((b, i) => [(b.x - was[i]![0]) / DT, (b.z - was[i]![1]) / DT] as const);
      if (t < 4) continue;
      bots.forEach((b, i) => {
        const fast = Math.hypot(...v[i]!);
        if (fast < 0.5) return;
        moving++;
        // Right behind a teammate who is going the same way.
        if (bots.some((o, k) => {
          if (o === b || o.team !== b.team) return false;
          const dx = o.x - b.x, dz = o.z - b.z, d = Math.hypot(dx, dz), go = Math.hypot(...v[k]!);
          return d < 4 && go > 0.5 && (dx * v[i]![0] + dz * v[i]![1]) / (d * fast) > 0.7 && (v[i]![0] * v[k]![0] + v[i]![1] * v[k]![1]) / (fast * go) > 0.85;
        })) trailing++;
      });
      if (Math.abs(t - 10) < DT / 2) for (const b of bots) if (b.id === 1) routes.add(`${Math.round(b.x / 5)},${Math.round(b.z / 5)}`);
    }
  }
  const share = trailing / moving;
  check(`${id}: bots do not walk in single file`, share < 0.16, `${(share * 100).toFixed(0)}% of the time`);
  check(`${id}: the same bot plays rounds differently`, routes.size >= 3, `${routes.size} places after 10 s in ${ROUNDS} rounds`);
}

// Each round is a coin toss, so count enough of them to tell fair from lucky.
{
  const ROUNDS = 60;
  let loft = 0;
  for (let round = 1; round <= ROUNDS; round++) {
    const match = createMatch({ claimLocal: false, freezeTime: 0 });
    match.round = round;
    if (planFor(match).site === "loft") loft++;
  }
  check("both sites get attacked", loft > ROUNDS * 0.25 && loft < ROUNDS * 0.75, `A in ${loft} of ${ROUNDS} rounds`);
}

// --- Senses, on open ground.
const world = buildMap(new THREE.Scene(), "wharf");
const floor = [{ min: new THREE.Vector3(-90, -0.1, -90), max: new THREE.Vector3(90, 0, 90), walk: true }];
function alone() {
  const match = createMatch({ claimLocal: false, freezeTime: 0 });
  match.phase = "live";
  const bots = createBots(new THREE.Scene(), world, match);
  const b = bots.find((x) => x.team === "stone")!;
  Object.assign(b, { x: 0, y: 0, z: 0, yaw: 0 });
  b.pauseUntil = 1e9;
  b.mind.goAt = 0;
  return { match, b };
}
function shots(b: Bot, match: ReturnType<typeof createMatch>, foe: (t: number) => Fighter, secs: number, skill: "easy" | "normal" | "hard" = "normal") {
  const fired: { t: number; hit: boolean }[] = [];
  for (let t = 0; t < secs; t += 1 / 60) {
    const f = foe(t);
    updateBots([b], 1 / 60, 10 + t, floor, world, match, [f], false, (from, dir) => {
      // Where it passes the target, against a body half a metre wide.
      const to = new THREE.Vector3(f.x, f.y, f.z).sub(from);
      const far = Math.hypot(to.x, to.z) / Math.hypot(dir.x, dir.z);
      const off = dir.clone().multiplyScalar(far).sub(to);
      fired.push({ t, hit: Math.hypot(off.x, off.z) < 0.25 && off.y > -1.45 && off.y < 0.2 });
    }, clear, [], skill);
  }
  return fired;
}
const still = (x: number, z: number) => (): Fighter => ({ id: 99, team: "ember", x, y: 1.5, z, alive: true });

{
  const { match, b } = alone();
  check("sees a rifleman 30 m ahead", shots(b, match, still(0, -30), 6).length > 0);
}
{
  const { match, b } = alone();
  b.pauseUntil = 1e9;
  const back = shots(b, match, still(0, 14), 0.5);
  check("does not see out of the back of its head", back.length === 0 && b.mind.foe == null);
  hearShot([b], 99, 0, 14, 10.5);
  check("a shot behind it is heard", b.mind.heardUntil > 10.5);
}
{
  const { match, b } = alone();
  const first = shots(b, match, still(0, -12), 4)[0];
  check("takes a human moment to react", !!first && first.t > 0.35 && first.t < 1.6, `${first?.t.toFixed(2)} s`);
}
{
  const rate = (skill: "easy" | "normal" | "hard") => {
    let hit = 0, n = 0;
    for (let k = 0; k < 50; k++) {
      const { match, b } = alone();
      for (const s of shots(b, match, still(0, -18), 6, skill)) {
        n++;
        if (s.hit) hit++;
      }
    }
    return hit / n;
  };
  const [easy, normal, hard] = [rate("easy"), rate("normal"), rate("hard")];
  check("harder bots shoot straighter, and none are perfect or hopeless", easy < normal && normal < hard && easy > 0.1 && hard <= 1 && normal < 0.8, [easy, normal, hard].map((r) => `${(r * 100).toFixed(0)}%`).join(" / ") + " at 18 m");
}

if (failed) {
  console.error(`\n${failed} case(s) failed`);
  process.exit(1);
}
console.log("\nbots spread out and sense like people");
