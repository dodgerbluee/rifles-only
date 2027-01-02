/**
 * Soldiers used to slide over the ground with the rifle stuck at the eye. Feet on the
 * ground must stay put, joints must not jump, and the hands must stay on the rifle.
 */
import * as THREE from "three";
import { animatePawn, buildPawn, kickPawn, type Act } from "../src/pawn.ts";
import { GRIPS, ARM } from "../src/pawns/rifleman/bones.ts";

let failed = 0;
function check(name: string, ok: boolean, extra = "") {
  if (!ok) failed += 1;
  console.log(`${ok ? "ok" : "FAIL"}  ${name}${extra ? `  (${extra})` : ""}`);
}

const at = (o: THREE.Object3D) => o.getWorldPosition(new THREE.Vector3());
const DT = 1 / 60;

function soldier() {
  const root = new THREE.Group();
  const parts = buildPawn(root, "ember", 3);
  const [lKnee, rKnee] = [parts.walk!.lKnee, parts.walk!.rKnee];
  const ankle = (k: THREE.Object3D) => k.localToWorld(new THREE.Vector3(0, -0.36, 0));
  const step = (act: Act, vx = 0, vz = 0, spin = 0) => {
    root.position.x += vx * DT;
    root.position.z += vz * DT;
    root.rotation.y += spin * DT;
    animatePawn(root, DT, act);
    root.updateMatrixWorld(true);
  };
  return { root, parts, step, feet: () => [ankle(lKnee), ankle(rKnee)] };
}

for (const [name, speed, way] of [["walking", 1.6, 0], ["jogging", 3.2, 0], ["running", 5.85, 0], ["strafing", 3.2, Math.PI / 2], ["backing up", 2.6, Math.PI]] as const) {
  const s = soldier();
  const vx = -Math.sin(way) * speed,
    vz = -Math.cos(way) * speed;
  for (let i = 0; i < 90; i++) s.step({ stance: "stand" }, vx, vz);
  let last = s.feet();
  let slip = 0,
    planted = 0,
    low = Infinity;
  for (let i = 0; i < 240; i++) {
    s.step({ stance: "stand" }, vx, vz);
    const now = s.feet();
    now.forEach((f, k) => {
      low = Math.min(low, f.y);
      // Flat on the ground in both frames.
      if (f.y > 0.103 || last[k]!.y > 0.103) return;
      planted++;
      slip += Math.hypot(f.x - last[k]!.x, f.z - last[k]!.z) / DT;
    });
    last = now;
  }
  const rate = slip / Math.max(1, planted);
  check(`${name}: planted feet stay put`, planted > 20 && rate < speed * 0.16, `slides ${rate.toFixed(2)} m/s at ${speed} m/s, ${planted} samples`);
  check(`${name}: feet stay out of the ground`, low > 0.07, `lowest ankle ${low.toFixed(3)} m`);
}

{
  // Everything a fight throws at a body, at once.
  const s = soldier();
  const joints: THREE.Object3D[] = [s.parts.body, s.parts.head, s.parts.rifle, s.parts.walk!.lKnee, s.parts.walk!.rKnee];
  const script: [number, Act, number, number, number][] = [
    [40, { stance: "stand" }, 0, -5.8, 0],
    [25, { stance: "stand", aim: true }, 3, 0, 1],
    [25, { stance: "crouch", aim: true, pitch: 0.3 }, 0, 0, -3],
    [30, { stance: "prone", aim: true }, 0, 0, 0],
    [30, { stance: "stand" }, -3, 2, 4],
    [30, { stance: "stand", aim: true }, 0, 0, 0],
    [60, { stance: "down" }, 0, 0, 0],
  ];
  let worst = 0,
    bad = false,
    prev: THREE.Vector3[] | null = null,
    grip = 0;
  for (const [frames, act, vx, vz, spin] of script) {
    if (act.aim) kickPawn(s.root);
    for (let i = 0; i < frames; i++) {
      s.step(act, vx, vz, spin);
      const now = joints.map(at);
      bad ||= now.some((p) => !Number.isFinite(p.x + p.y + p.z));
      if (prev) now.forEach((p, k) => (worst = Math.max(worst, p.distanceTo(prev![k]!))));
      prev = now;
      if (act.stance === "down") continue;
      // Each arm is long enough for where the rifle is.
      for (const [k, d] of [1, -1].entries()) {
        const shoulder = s.parts.body.localToWorld(new THREE.Vector3(d * 0.192, 0.182, 0.004));
        const want = s.parts.rifle.localToWorld(GRIPS[k]!.clone());
        grip = Math.max(grip, shoulder.distanceTo(want) - ARM.upper - ARM.fore);
      }
    }
  }
  check("no joint ever goes missing", !bad);
  check("no joint jumps between frames", worst < 0.22, `largest step ${(worst * 100).toFixed(0)} cm`);
  check("both hands reach the rifle in every stance", grip < 0.03, `short by ${(Math.max(0, grip) * 100).toFixed(1)} cm`);
  check("the dead lie on the ground", at(s.parts.head).y < 0.5 && at(s.parts.body).y < 0.45, `head ${at(s.parts.head).y.toFixed(2)} m`);
}

{
  const muzzle = (act: Act, v: number) => {
    const s = soldier();
    for (let i = 0; i < 90; i++) s.step(act, 0, -v);
    return new THREE.Vector3(0, 0, -1).applyQuaternion(s.parts.rifle.getWorldQuaternion(new THREE.Quaternion()));
  };
  check("the rifle is lowered when nobody is about", muzzle({ stance: "stand" }, 0).y < -0.3);
  check("a runner carries it across the chest", muzzle({ stance: "stand" }, 5.8).y > 0.3);
  const aimed = muzzle({ stance: "stand", aim: true, pitch: 0.4 }, 0);
  check("aiming points it where they look", Math.abs(Math.asin(aimed.y) - 0.4) < 0.06, `pitch ${Math.asin(aimed.y).toFixed(2)}`);
}

if (failed) {
  console.error(`\n${failed} case(s) failed`);
  process.exit(1);
}
console.log("\nsoldiers plant their feet and keep hold of their rifles");
