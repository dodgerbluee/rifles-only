/** Whole battle royale games played out by bots, and moving between the two kinds of match. */
import assert from "node:assert/strict";
import type { PlayerInput, Snapshot } from "../src/net";
import { createWireBuf, packSnap, unpackSnap } from "../src/netWire";
import { emptyInput } from "../src/peers";
import { createRoom } from "../src/room";
import { COUNTDOWN } from "../src/royale";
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

// Nobody shoots a rifle they do not have.
{
  const sim = createRoyaleSim({ patience: 999 });
  sim.join(1, "Ada");
  step(sim, COUNTDOWN + 1);
  sim.setInput(1, { ...emptyInput(), weapon: "mosin" });
  sim.tick(DT);
  sim.event(1, { kind: "shot", ox: 0, oy: 50, oz: 0, dx: 0, dy: -1, dz: 0 });
  assert.equal(me(sim.snapshot()).weapon, "knife");
  assert.ok(!sim.snapshot().shots?.some((x) => x.id === me(sim.snapshot()).id), "no shot");
  // Coming in late means watching, not dropping on top of people.
  let left = 0;
  for (let t = 0; t < 60 && (left = sim.snapshot().royale!.left) > 18; t++) step(sim, 1);
  sim.join(2, "Late");
  sim.tick(DT);
  assert.ok(sim.snapshot().royale!.left >= left - 1, "a late arrival does not take a living bot's place");
  assert.equal(me(sim.snapshot(), 2).alive, false);
}

// One game to the end: a winner, everyone placed once, a career line, and then another game.
{
  const sim = createRoyaleSim({ patience: 999, botSkill: "normal" });
  sim.join(1, "Ada", undefined, undefined, undefined, "ada");
  let t = 0;
  let s = sim.snapshot();
  for (; t < 400 && s.phase !== "ending"; t += DT) {
    sim.setInput(1, jumpy(t));
    sim.tick(DT);
    if (Math.round(t * 60) % 15 === 0) s = sim.snapshot();
  }
  s = sim.snapshot();
  assert.equal(s.phase, "ending", "a game finishes");
  const r = s.royale!;
  const places = s.pawns.map((p) => r.kits[p.id]!.place).sort((a, b) => a - b);
  assert.equal(places[0], 1);
  assert.equal(places.filter((p) => p === 1).length, 1, "one winner");
  assert.deepEqual(places, places.map((_, i) => i + 1), "everyone placed once");
  assert.ok(r.opened.length > 20, `only ${r.opened.length} boxes opened`);
  assert.ok(s.pawns.reduce((a, p) => a + (p.kills ?? 0), 0) >= 8, "bots fight");
  const career = sim.drainCareer();
  assert.equal(career.round!.lines.length, 1);
  assert.equal(career.match!.lines[0]!.matchWon, r.winner === me(s).id);
  const was = s.round;
  step(sim, 15);
  s = sim.snapshot();
  assert.equal(s.round, was + 1, "and another");
  assert.equal(me(s).alive, true);
  assert.equal(s.royale!.items.length, 0);
}

// Changing map changes the game, and takes everybody along.
{
  const room = createRoom({ mapId: "wharf", rotation: ["wharf"], botSkill: "easy" });
  room.join(1, "Ada", "stone", undefined, undefined, "ada");
  room.tick(DT);
  assert.equal(room.snapshot().royale, undefined);
  room.event(1, { kind: "changeMap", mapId: "skerry" });
  room.tick(DT);
  let s = room.snapshot();
  assert.equal(s.mapId, "skerry");
  assert.ok(s.royale);
  assert.equal(me(s).name, "Ada");
  assert.equal(s.nextMap, "skerry", "picked by hand, so it stays");
  room.event(1, { kind: "changeMap", mapId: "parish" });
  room.tick(DT);
  s = room.snapshot();
  assert.equal(s.mapId, "parish");
  assert.equal(s.royale, undefined);
  assert.equal(me(s).team, "stone", "and keeps their side");
}

// A rotation with both in it goes from one to the other when a game ends, and the browser can follow.
{
  const room = createRoom({ mapId: "skerry", rotation: ["skerry", "parish"] });
  room.join(1, "Ada", "stone", undefined, undefined, "ada");
  step(room, COUNTDOWN + 0.5);
  assert.equal(room.snapshot().nextMap, "parish");
  const buf = createWireBuf();
  let seen = unpackSnap(packSnap(room.snapshot(), buf), null);
  assert.ok(seen.royale);
  for (const p of room.snapshot().pawns.slice(1)) room.slay(p.id);
  let t = 0;
  for (; t < 30 && room.mapState().mapId === "skerry"; t += DT) room.tick(DT);
  assert.equal(room.mapState().mapId, "parish", "moves on");
  assert.ok(t > 8 && t < 16, `podium first, ${t.toFixed(0)}s`);
  room.tick(DT);
  seen = unpackSnap(packSnap(room.snapshot(), buf), seen);
  assert.equal(seen.royale, undefined);
  assert.equal(seen.mapId, "parish");
  assert.equal(seen.pawns.find((p) => p.netId === 1)?.name, "Ada");
}
console.log("royale game ok");
