/**
 * One server, either game. The map decides which: a map with boxes to open is a battle royale, one
 * with sites is the bomb game. Changing between them swaps the match and sits everyone down again.
 */
import { ALL_MAPS, isRoyaleMap, MAPS, type MapId } from "./maps";
import type { ClientEvent } from "./net";
import { createRoyaleSim } from "./royaleSim";
import { createSim, type Sim } from "./sim";

type Seat = { name: string; team?: "ember" | "stone"; skin?: string; look?: string; playerKey?: string };
type Opts = NonNullable<Parameters<typeof createSim>[0]>;

export function createRoom(opts: Opts = {}): Sim {
  const plan = opts.rotation?.length ? opts.rotation : MAPS.map((m) => m.id);
  const seats = new Map<number, Seat>();
  const rules: Partial<Extract<ClientEvent, { kind: "rules" }>> = {};
  let moved: string | null = null;

  const after = (id: string) => {
    const at = plan.indexOf(id as MapId);
    // Somebody picked it by hand: stay there until they pick something else.
    return at < 0 ? id : plan[(at + 1) % plan.length]!;
  };
  const open = (id: string): Sim => {
    if (isRoyaleMap(id)) {
      return createRoyaleSim({ mapId: id as MapId, id: opts.id, name: opts.name, botSkill: rules.botSkill ?? opts.botSkill, oneShot: rules.oneShot ?? opts.oneShot, next: () => after(id), onRotate: (next) => (moved = next) });
    }
    const made = createSim({ ...opts, mapId: id as MapId, onLeaveMode: (next) => (moved = next), isOurs: (m) => !isRoyaleMap(m) });
    if (Object.keys(rules).length) made.event(0, { kind: "rules", ...rules });
    return made;
  };
  let sim = open(opts.mapId && ALL_MAPS.some((m) => m.id === opts.mapId) ? opts.mapId : (plan[0] ?? "wharf"));

  function swap(id: string) {
    sim = open(id);
    for (const [peer, s] of seats) sim.join(peer, s.name, s.team, s.skin as never, s.look, s.playerKey);
  }

  return {
    tick(dt) {
      sim.tick(dt);
      if (!moved) return;
      const to = moved;
      moved = null;
      swap(to);
    },
    join(peer, name, team, skin, look, playerKey) {
      seats.set(peer, { name, team, skin, look, playerKey });
      sim.join(peer, name, team, skin, look, playerKey);
    },
    leave(peer) {
      seats.delete(peer);
      sim.leave(peer);
    },
    setInput: (peer, input) => sim.setInput(peer, input),
    event(peer, e) {
      if (e.kind === "joinTeam") seats.set(peer, { name: e.name, team: e.team, skin: e.skin, look: e.look, playerKey: e.playerKey });
      if (e.kind === "spectate") seats.delete(peer);
      if (e.kind === "rules") Object.assign(rules, e);
      const here = isRoyaleMap(sim.mapState().mapId);
      if (e.kind === "changeMap" && !e.spec && ALL_MAPS.some((m) => m.id === e.mapId)) {
        if (here || isRoyaleMap(e.mapId)) return swap(e.mapId);
      }
      if (e.kind === "changeMap" && here) {
        // A studio map has sites, so the bomb game has to be running before it can load one.
        swap(MAPS[0]!.id);
      }
      sim.event(peer, e);
    },
    snapshot: () => sim.snapshot(),
    status: () => sim.status(),
    mapState: () => sim.mapState(),
    drainCareer: () => sim.drainCareer(),
    matchId: () => sim.matchId(),
    armWire: (site) => sim.armWire(site),
    slay: (id) => sim.slay(id),
  };
}
