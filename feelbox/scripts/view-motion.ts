/** The sway rig: still when asked, honest down the sights, bounded, and the same at any frame rate. */
import assert from "node:assert/strict";
import { createViewMotion, type MotionIn } from "../src/viewmotion";

const base: MotionIn = { yaw: 0, pitch: 0, right: 0, ahead: 0, grounded: true, vy: 0, ads: false, eye: 1.64, feet: 0, amount: 1 };
function run(fps: number, secs: number, f: (t: number, dt: number) => Partial<MotionIn>, amount = 1) {
  const m = createViewMotion();
  const peak = { pos: 0, rot: 0 };
  let last = m.out;
  for (let i = 0; i < fps * secs; i++) {
    const dt = 1 / fps;
    last = { ...m.tick(dt, { ...base, amount, ...f(i * dt, dt) }) };
    peak.pos = Math.max(peak.pos, Math.hypot(last.x, last.y, last.z));
    peak.rot = Math.max(peak.rot, Math.abs(last.pitch), Math.abs(last.yaw), Math.abs(last.roll));
  }
  return { last, peak };
}
const sprint = (t: number, dt: number) => ({ ahead: 5.85 * dt, right: Math.sin(t * 5) * 3 * dt, yaw: Math.sin(t * 9) * 1.5 });

const hip = run(120, 3, sprint);
assert.ok(hip.peak.pos > 0.008 && hip.peak.pos < 0.07, `hip sway ${hip.peak.pos}`);
const ads = run(120, 3, (t, dt) => ({ ...sprint(t, dt), ads: true }));
assert.ok(ads.peak.rot < 0.02 && ads.peak.pos < 0.006, `sights wander ${ads.peak.rot} ${ads.peak.pos}`);
const off = run(120, 3, sprint, 0);
assert.ok(off.peak.pos < 1e-9 && off.peak.rot < 1e-9, "motion 0 holds the rifle still");

const slow = run(30, 2, (_t, dt) => ({ ahead: 4 * dt }));
const fast = run(240, 2, (_t, dt) => ({ ahead: 4 * dt }));
assert.ok(Math.abs(slow.last.x - fast.last.x) < 0.004 && Math.abs(slow.last.eye - fast.last.eye) < 0.01, "same at 30 and 240 fps");

// Crouching eases, arrives, and a stalled frame does not blow it up.
const m = createViewMotion();
m.tick(1 / 60, base);
const first = m.tick(1 / 60, { ...base, eye: 1.1 }).eye;
assert.ok(first > 1.4, "no snap");
for (let i = 0; i < 40; i++) m.tick(1 / 60, { ...base, eye: 1.1 });
assert.ok(Math.abs(m.out.eye - 1.1) < 0.01, "arrives");
m.kick(1, 1);
for (let i = 0; i < 5; i++) m.tick(0.25, { ...base, yaw: i });
assert.ok(Object.values(m.out).every((n) => Number.isFinite(n) && Math.abs(n) < 3), "stable through a stall");

// A 0.3 m stair is taken as a slope.
const s = createViewMotion();
s.tick(1 / 60, base);
const up = s.tick(1 / 60, { ...base, feet: 0.3 }).eye;
assert.ok(up + 0.3 < 1.64 + 0.12, `stair snaps ${up}`);
console.log("view motion ok");
