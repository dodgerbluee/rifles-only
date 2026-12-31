import * as THREE from "three";
import { botTargets, createBots, despawnBot, hurtBot, popHead, resetBots, updateBots, updateGore, type Bot } from "./bots";
import { lens } from "./gfx/stage";
import { buildPawn, stepWalkFromPos } from "./pawn";
import { createMatch, type Match } from "./match";
import { smokeBlocksLos } from "./smoke";
import { rayShot, type World } from "./world";

/**
 * Offline theatre: bots fight a round nobody is playing while a camera films it.
 * It is the live backdrop behind the menus and, cut to a shot list, the reel.
 */
type V3 = [number, number, number];
type Shot = {
  map: string;
  secs: number;
  /** Camera dolly. Omit to follow a rifleman. */
  from?: V3;
  to?: V3;
  look?: V3;
  lookTo?: V3;
  fov?: number;
  title?: string;
  line?: string;
  /** Seconds into the shot when the Wire goes up, and where. */
  blast?: [number, V3];
  smoke?: [number, V3];
  /** Look down a rifleman's own sights: where they stand, and each foe's walk [x, z, x, z] until they are shot. */
  pov?: { at: [number, number]; foes: [number, number, number, number][] };
  /** Open on the squad leaving spawn. */
  muster?: boolean;
};

export type Theatre = {
  scene: THREE.Scene;
  camera: THREE.PerspectiveCamera;
  world(): World;
  mapId(): string;
  loadMap(id: string): void;
  shot(from: THREE.Vector3, to: THREE.Vector3, flesh: boolean, hush: boolean): void;
  blast(x: number, y: number, z: number): void;
  smoke(at: THREE.Vector3): void;
  onEnd(): void;
};

export const REEL: Shot[] = [
  { map: "wharf", secs: 5, muster: true, from: [-41.5, 1.5, 6.4], to: [-38.5, 1.8, 7], look: [-4, 3.4, 5], fov: 56, title: "Last Wire", line: "Ember carries the Wire. Stone holds the ground." },
  { map: "wharf", secs: 4.8, pov: { at: [-41.5, 1], foes: [[-33.7, 2.5, -35.6, 4.8], [-34.6, 10.1, -34, 8.1]] }, line: "Five rounds in the rifle." },
  { map: "siding", secs: 3.8, from: [-29, 1.5, -1], to: [-25, 1.8, -1], look: [4, 6, 8], fov: 64, title: "Siding" },
  { map: "siding", secs: 4.2, line: "One life in the round." },
  { map: "harbor", secs: 3.8, from: [-31, 1.6, -17], to: [-26, 1.8, -15], look: [4, 3, 0], fov: 62, title: "Harbor" },
  { map: "harbor", secs: 4.8, pov: { at: [15.5, -17.5], foes: [[16.1, -9.6, 13.4, -10.8], [8.5, -8.5, 10.6, -8.5]] }, line: "Work the bolt." },
  { map: "cut", secs: 3.8, from: [36, 2, -14], to: [30, 3, -11], look: [-8, 7, 12], fov: 62, title: "The Cut" },
  { map: "parish", secs: 4.4, title: "Parish" },
  { map: "wharf", secs: 5.6, from: [-14, 1.5, 2], to: [-12.4, 1.8, 0.9], look: [5, 2.6, -9], fov: 58, line: "Cut it, or run.", blast: [2.4, [1.5, 0.3, -4.5]] },
];

const TITLE: Shot = { map: "wharf", secs: 1e9, from: [-41, 1.7, 7.5], look: [-6, 4.6, 5], fov: 52 };

/** x, z, yaw, look id. */
const HEROES: [number, number, number, number][] = [
  [-37.7, 9.1, 0.35, 1],
  [-35.9, 7.7, -0.25, 3],
  [-34.6, 10.6, 0.7, 0],
];

export class Showreel {
  mode: "off" | "title" | "reel" = "off";
  /** Set while the camera is in a rifleman's head; `shot` counts up from their last round. */
  pov: { aim: boolean; since: number } | null = null;
  private bots: Bot[] = [];
  private match: Match = createMatch({ claimLocal: false });
  private i = 0;
  private t = 0;
  private clock = 0;
  private wipeAt = 0;
  private star: Bot | null = null;
  private eye = new THREE.Vector3();
  private aim = new THREE.Vector3();
  private fired = false;
  private warm = 0;
  /** Extra steps spent looking for a duel to film. */
  private hunt = 0;
  /** Whoever is in the sights holds their mark until the shot. */
  private mark: Bot | null = null;
  private heroes: THREE.Group[] = [];
  private ui: { root: HTMLElement; title: HTMLElement; line: HTMLElement } | null = null;

  constructor(private th: Theatre) {}

  /** Everyone on stage, for the camera to step around. */
  cast() {
    return this.bots.map((b) => b.root);
  }

  /** A rifleman with a foe in the open, at a distance that reads on screen, and no friend in the way. */
  private duel(): Bot | null {
    let best: Bot | null = null;
    let most = 0;
    for (const b of this.bots) {
      if (b.hp <= 0 || !b.aim) continue;
      const f = new THREE.Vector3(-Math.sin(b.yaw), 0, -Math.cos(b.yaw));
      let foe = 0;
      let who: Bot | null = null;
      let crowd = 0;
      for (const o of this.bots) {
        if (o === b || o.hp <= 0) continue;
        const dx = o.x - b.x;
        const dz = o.z - b.z;
        const d = Math.hypot(dx, dz);
        const ahead = (dx * f.x + dz * f.z) / (d || 1);
        if (o.team !== b.team && ahead > 0.985 && d > 8.6 && Math.abs(o.y - b.y) < 0.8) {
          // Knee and chest both clear: a whole figure, not a hat over a crate.
          const eye = new THREE.Vector3(b.x, b.y + 1.55, b.z);
          const seen = [0.5, 1.3].every((h) => {
            const to = new THREE.Vector3(o.x, o.y + h, o.z).sub(eye);
            const len = to.length();
            return !rayShot(eye, to.normalize(), len - 0.3, this.th.world().colliders);
          });
          if (seen && 20 - Math.abs(d - 10) > foe) {
            foe = 20 - Math.abs(d - 10);
            who = o;
          }
        }
        else if (o.team === b.team && d < 2.6) crowd += 6;
      }
      if (foe && foe - crowd > most) {
        most = foe - crowd;
        best = b;
        this.mark = who;
      }
    }
    return best;
  }

  title() {
    if (this.mode === "title") return;
    this.mode = "title";
    this.cut(TITLE);
    this.pose();
  }

  play() {
    this.dismiss();
    this.i = 0;
    this.mode = "reel";
    document.body.classList.add("reel");
    this.panel().root.hidden = false;
    this.cut(REEL[0]!);
  }

  stop() {
    if (this.mode === "off") return;
    const was = this.mode;
    this.mode = "off";
    this.pov = null;
    this.dismiss();
    this.strike();
    lens.fade = 0;
    lens.dim = 0;
    document.body.classList.remove("reel");
    if (this.ui) this.ui.root.hidden = true;
    if (was === "reel") this.th.onEnd();
  }

  /** Three rifles in the lamplight, right of the menu. */
  private pose() {
    this.dismiss();
    HEROES.forEach(([x, z, yaw, id]) => {
      const g = new THREE.Group();
      buildPawn(g, "ember", id);
      g.position.set(x, 0, z);
      g.rotation.y = yaw;
      this.th.scene.add(g);
      this.heroes.push(g);
    });
  }

  private dismiss() {
    for (const g of this.heroes.splice(0)) g.removeFromParent();
  }

  private panel() {
    if (this.ui) return this.ui;
    const root = document.createElement("div");
    root.id = "reel";
    root.innerHTML = `<i></i><div class="reel-card"><b></b><span></span></div><button type="button">Skip <kbd>Esc</kbd></button><i></i>`;
    document.body.append(root);
    root.querySelector("button")!.addEventListener("click", () => this.stop());
    addEventListener("keydown", (e) => {
      if (this.mode === "reel" && e.key === "Escape") this.stop();
    });
    return (this.ui = { root, title: root.querySelector("b")!, line: root.querySelector("span")! });
  }

  /** Take the cast off the stage. */
  private strike() {
    for (const b of [...this.bots]) despawnBot(this.th.scene, this.bots, b.id);
    this.star = null;
  }

  private cut(s: Shot) {
    if (this.th.mapId() !== s.map) {
      this.strike();
      this.th.loadMap(s.map);
    }
    if (s.muster || !this.bots.length || this.bots.some((b) => !b.root.parent)) {
      this.strike();
      this.match = createMatch({ claimLocal: false });
      this.match.phase = "live";
      this.bots = createBots(this.th.scene, this.th.world(), this.match);
      // Open mid-fight, not on ten people leaving spawn. Played out behind the fade.
      this.warm = s.muster ? 26 : 200;
      this.hunt = 0;
    }
    this.t = 0;
    this.mark = null;
    this.fired = false;
    this.star = s.from ? null : this.pick();
    if (!s.from && !s.pov && this.mode === "reel") {
      this.hunt = 900;
      this.warm = Math.max(this.warm, 1);
    }
    this.pov = s.pov ? { aim: false, since: 9 } : null;
    if (s.pov) this.block(s.pov);
    this.eye.set(0, -99, 0);
    if (this.ui) {
      this.ui.root.classList.remove("on");
      void this.ui.root.offsetWidth;
      this.ui.title.textContent = s.title ?? "";
      this.ui.line.textContent = s.line ?? "";
      this.ui.root.classList.add("on");
    }
  }

  /** Seconds into a sights shot when each round goes. */
  private static readonly SHOTS = [1.35, 3.25];
  private extras: Bot[] = [];
  private face = 0;
  private spent = 0;

  /** Walk-on parts for a sights shot: everyone else leaves the set. */
  private block(p: NonNullable<Shot["pov"]>) {
    this.warm = 0;
    this.hunt = 0;
    this.spent = 0;
    this.star = null;
    resetBots(this.bots, this.th.world(), this.match);
    this.extras = this.bots.filter((b) => b.team === "stone").slice(0, p.foes.length);
    for (const b of this.bots) b.root.visible = this.extras.includes(b);
    this.extras.forEach((b, i) => {
      const [x, z] = p.foes[i]!;
      b.x = x;
      b.z = z;
      b.y = 0;
    });
    this.face = Math.atan2(-(p.foes[0]![0] - p.at[0]), -(p.foes[0]![1] - p.at[1]));
  }

  private sights(p: NonNullable<Shot["pov"]>, dt: number) {
    const { th } = this;
    const [first, second] = Showreel.SHOTS as [number, number];
    const world = th.world();
    this.clock += dt;
    this.pov!.since += dt;
    this.extras.forEach((b, i) => {
      const [x0, z0, x1, z1] = p.foes[i]!;
      const due = Showreel.SHOTS[i]!;
      if (b.hp <= 0) return;
      const k = Math.min(1, this.t / (due - 0.15));
      b.x = x0 + (x1 - x0) * k;
      b.z = z0 + (z1 - z0) * k;
      b.yaw = k < 0.8 ? Math.atan2(-(x1 - x0), -(z1 - z0)) : Math.atan2(-(p.at[0] - b.x), -(p.at[1] - b.z));
    });
    updateBots(this.bots, dt, this.clock, world.colliders, world, this.match, [], false, () => {}, smokeBlocksLos, this.bots.map((b) => b.id), "normal");
    this.extras.forEach((b, i) => b.hp > 0 && stepWalkFromPos(b.root, b.x, b.z, this.t < Showreel.SHOTS[i]! - 0.15));
    const eye = new THREE.Vector3(p.at[0], 1.62, p.at[1]);
    const foe = this.extras[this.t < first + 0.5 ? 0 : 1]!;
    const want = Math.atan2(-(foe.x - eye.x), -(foe.z - eye.z));
    this.face += Math.atan2(Math.sin(want - this.face), Math.cos(want - this.face)) * (1 - Math.exp(-dt * 7));
    this.pov!.aim = (this.t > 0.45 && this.t < first + 0.3) || this.t > second - 0.85;
    const len = Math.hypot(foe.x - eye.x, foe.z - eye.z);
    const dir = new THREE.Vector3(-Math.sin(this.face), -0.28 / len, -Math.cos(this.face)).normalize();
    if (this.spent < 2 && this.t >= Showreel.SHOTS[this.spent]!) {
      const b = this.extras[this.spent]!;
      this.spent += 1;
      this.pov!.since = 0;
      th.shot(eye, new THREE.Vector3(b.x, b.y + 1.35, b.z), true, false);
      hurtBot(b, 100, this.clock);
    }
    this.eye.copy(eye);
    this.aim.copy(eye).addScaledVector(dir, 12);
  }

  private pick() {
    for (const b of this.bots) b.root.visible = true;
    const live = this.bots.filter((b) => b.hp > 0);
    const top = this.th.world().colliders;
    // Whoever is in a fight, under open sky, with the longest view.
    const score = (b: Bot) => {
      const eye = new THREE.Vector3(b.x, b.y + 1.6, b.z);
      const sky = rayShot(eye, new THREE.Vector3(0, 1, 0), 12, top) ? 0 : 10;
      const view = rayShot(eye, new THREE.Vector3(-Math.sin(b.yaw), 0, -Math.cos(b.yaw)), 24, top)?.dist ?? 24;
      return (b.aim ? 30 : 0) + sky + Math.min(view, 24);
    };
    return live.sort((a, b) => score(b) - score(a))[0] ?? null;
  }

  private act(dt: number, mute = false) {
    const star = mute ? null : this.star;
    // Whoever the camera is with has the drop on everyone.
    if (star && star.aim) for (const o of this.bots) if (o.team !== star.team) o.lastShot = Math.max(o.lastShot, this.clock - 0.6);
    this.clock += dt;
    const { th } = this;
    const world = th.world();
    this.match.phase = "live";
    this.match.timeLeft = 90;
    this.match.wire.plantHold = 0;
    updateBots(
      this.bots,
      dt,
      this.clock,
      world.colliders,
      world,
      this.match,
      this.bots.map((b) => ({ id: b.id, team: b.team, x: b.x, y: b.y + 1.3, z: b.z, alive: b.hp > 0 })),
      false,
      (from, dir, target, id) => {
        if (mute) return;
        const foe = this.bots.find((b) => b.id === target.id);
        // The camera's own rifleman shoots straight, and lives out the shot.
        const lead = this.mode === "reel" && this.star?.id === id && this.warm === 0;
        if (lead) dir = new THREE.Vector3(target.x, target.y, target.z).sub(from).normalize();
        const wall = rayShot(from, dir, 80, world.colliders);
        const ray = new THREE.Raycaster(from, dir, 0, wall?.dist ?? 80);
        const hit = foe && foe.hp > 0 ? ray.intersectObjects(botTargets([foe]), false)[0] : undefined;
        const end = hit?.point ?? wall?.point ?? from.clone().addScaledVector(dir, 60);
        th.shot(from, end, !!hit, this.mode === "title");
        if (hit && foe && foe !== this.star && hurtBot(foe, 100, this.clock) && (hit.object === foe.head || hit.object === foe.helm)) popHead(foe, th.scene);
      },
      smokeBlocksLos,
      this.mark && this.mark.hp > 0 && this.t < 2.6 ? [this.mark.id] : [],
      "normal",
    );
    const left = (team: string) => this.bots.some((b) => b.team === team && b.hp > 0);
    if (left("ember") && left("stone")) this.wipeAt = 0;
    else if (!this.wipeAt) this.wipeAt = this.clock + 4;
    else if (this.clock > this.wipeAt) {
      this.wipeAt = 0;
      this.match.round += 1;
      resetBots(this.bots, world, this.match);
    }
  }

  tick(dt: number) {
    if (this.mode === "off") return;
    const { camera } = this.th;
    const s = this.mode === "title" ? TITLE : REEL[this.i]!;
    if (this.warm > 0) {
      const until = performance.now() + 14;
      while (this.warm > 0 && performance.now() < until) {
        this.act(1 / 30, true);
        this.warm -= 1;
        if (this.warm === 0 && this.hunt > 0) {
          const star = this.duel();
          this.hunt = star ? 0 : this.hunt - 1;
          if (star) {
            this.star = star;
            star.lastShot = this.clock + 0.1; // a beat to see who is in the sights
            this.eye.y = -99;
            for (const b of this.bots) b.root.visible = true;
          } else if (this.hunt > 0) this.warm = 1;
          else this.star = this.pick();
        }
      }
      if (this.warm === 0 && !s.from && !this.star) this.star = this.pick();
      if (this.mode === "reel") dt = 0;
    }
    this.t += dt;
    if (s.pov) this.sights(s.pov, dt);
    else if (dt) this.act(dt);
    if (this.mode === "reel") updateGore(this.th.scene, dt);
    if (s.blast && !this.fired && this.t > s.blast[0]) {
      this.fired = true;
      this.th.blast(...s.blast[1]);
      for (const b of this.bots) if (Math.hypot(b.x - s.blast[1][0], b.z - s.blast[1][2]) < 9) hurtBot(b, 100, this.clock);
    }
    if (s.smoke && !this.fired && this.t > s.smoke[0]) {
      this.fired = true;
      this.th.smoke(new THREE.Vector3(...s.smoke[1]));
    }
    const k = Math.min(1, this.t / s.secs);
    if (s.from) {
      const to = s.to ?? s.from;
      this.eye.set(s.from[0] + (to[0] - s.from[0]) * k, s.from[1] + (to[1] - s.from[1]) * k, s.from[2] + (to[2] - s.from[2]) * k);
      const a = s.look!;
      const b = s.lookTo ?? a;
      this.aim.set(a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k, a[2] + (b[2] - a[2]) * k);
    } else if (!s.pov) this.follow(dt);
    // Hand-held breath.
    const w = this.clock;
    const sway = this.mode === "title" ? 0.05 : 0.025;
    camera.position.set(this.eye.x + Math.sin(w * 0.31) * sway * 3, this.eye.y + Math.sin(w * 0.47) * sway, this.eye.z + Math.cos(w * 0.23) * sway * 2);
    camera.lookAt(this.aim.x + Math.sin(w * 0.27) * sway * 2, this.aim.y + Math.sin(w * 0.39) * sway * 2, this.aim.z);
    camera.near = 0.05;
    camera.far = 420;
    camera.fov = (s.fov ?? 58) - (this.mode === "reel" ? k * 2.5 : 0);
    camera.updateProjectionMatrix();
    if (this.mode === "title") {
      this.heroes.forEach((g, i) => (g.scale.y = 1 + Math.sin(w * 1.3 + i * 2) * 0.004));
      lens.fade = Math.max(0, 1 - this.t / 1.6);
      lens.dim = 0.5;
      return;
    }
    const last = this.i === REEL.length - 1;
    lens.dim = 0.3;
    const sameNext = !last && REEL[this.i + 1]!.map === s.map;
    const outT = sameNext ? 0.12 : 0.45;
    const inT = this.i > 0 && REEL[this.i - 1]!.map === s.map ? 0.12 : 0.6;
    lens.fade = Math.max(0, 1 - this.t / inT, 1 - (s.secs - this.t) / outT);
    if (this.t < s.secs) return;
    if (last) {
      this.stop();
      return;
    }
    this.i += 1;
    this.cut(REEL[this.i]!);
  }

  /** Over-the-shoulder on whoever is in the fight, pulled in when a wall is behind them. */
  private follow(dt: number) {
    if (!this.star || (this.star.hp <= 0 && this.clock - this.star.deadAt > 1.4)) this.star = this.pick();
    const b = this.star;
    if (!b) return;
    for (const o of this.bots) o.root.visible = o === b || o.team !== b.team || Math.hypot(o.x - b.x, o.z - b.z) > 1.5;
    const f = new THREE.Vector3(-Math.sin(b.yaw), 0, -Math.cos(b.yaw));
    const r = new THREE.Vector3(-f.z, 0, f.x);
    const head = new THREE.Vector3(b.x, b.y + 1.55, b.z);
    const want = head.clone().addScaledVector(f, -1.75).addScaledVector(r, 0.72);
    want.y += 0.16;
    const back = want.clone().sub(head);
    const len = back.length();
    const wall = rayShot(head, back.normalize(), len + 0.25, this.th.world().colliders);
    const eye = head.clone().addScaledVector(back, Math.max(0.3, Math.min(len, (wall?.dist ?? 99) - 0.25)));
    const aim = head.clone().addScaledVector(f, 14);
    aim.y -= 0.4;
    if (this.eye.y < -50) {
      this.eye.copy(eye);
      this.aim.copy(aim);
      return;
    }
    this.eye.lerp(eye, 1 - Math.exp(-dt * 7));
    this.aim.lerp(aim, 1 - Math.exp(-dt * 5));
  }
}
