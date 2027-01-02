import { CHAIN, chainWord } from "./awareness";
import type { World } from "./world";
import { aabbRampY, siteCentroid, siteOutlineEdges, sitePads } from "./world";
import { actorTag, displayName, formatTime, plantingTeam, podiumSide, podiumWho, waitingForPlayers, type Match, type Team } from "./match";
import { radarHeading, radarSize, worldToRadar } from "./radar";
import { tuning } from "./tuning";
import { holdScoreboard, kd, line, podiumStat, topThree } from "./stats";
import { currentCrosshair, paintCrosshair } from "./crosshair";
import { prefs } from "./prefs";

export { holdScoreboard };
import { killWayIcons, type KillFeedItem } from "./net";

const need = <T extends HTMLElement = HTMLElement>(sel: string) => document.querySelector<T>(sel)!;

const deathEl = need("#death");
const deathBy = need("#death-by");
const deathAt = need("#death-at");
const deathCount = need("#death-count");
const deathWhere = need("#death-where");
const deathKicker = need("#death .kicker");
const spawnBanner = need("#spawn-banner");
const hpFill = need("#hp-fill");
const hpNum = need("#hp-num");
const hpStatus = need("#hp-status");
const hpMaxEl = need("#hp-max");
const stanceEl = need("#stance");
const locEl = need("#loc");
const lastDmgEl = need("#last-dmg");
const ammoBox = need("#ammo");
const ammoEl = need("#ammo-count");
const ammoRounds = need("#ammo-rounds");
const nadeEl = need("#nades");
const scoreEl = need("#score");
const mapTitleEl = need(".map-head span");
const mapCanvas = need<HTMLCanvasElement>("#minimap");
const mapCtx = mapCanvas.getContext("2d")!;
const emberScoreEl = need("#ember-score");
const stoneScoreEl = need("#stone-score");
const clockEl = need("#clock");
const roundTag = need("#round-tag");
const roundResult = need("#round-result");
const promptEl = need("#prompt");
const useBar = need("#use-bar");
const useFill = need("#use-fill");
const cookBar = need("#cook-bar");
const cookFill = need("#cook-fill");
const specEl = need("#spec");
const rosterEl = need("#roster");
const joinNote = need("#join-note");
const killFeedEl = need("#killfeed");
const killNote = need("#kill-note");
const crosshairEl = need("#crosshair");

export const RESPAWN_DELAY = 4.2;

export function healthStatus(hp: number, alive: boolean) {
  if (!alive || hp <= 0) return "Down";
  if (hp <= 34) return "Critical";
  if (hp <= 66) return "Wounded";
  if (hp < 100) return "Hurt";
  return "Stable";
}


/* The HUD ticks every frame, so every write goes through these and only lands on a change. */
const seen = new WeakMap<Element, Record<string, unknown>>();

function changed(el: Element, key: string, value: unknown) {
  let row = seen.get(el);
  if (!row) seen.set(el, (row = {}));
  if (row[key] === value) return false;
  row[key] = value;
  return true;
}

export function text(el: Element, value: string) {
  if (changed(el, "text", value)) el.textContent = value;
}

export function html(el: Element, value: string) {
  if (changed(el, "text", value)) el.innerHTML = value;
}

export function flag(el: Element, cls: string, on: boolean) {
  if (changed(el, `.${cls}`, on)) el.classList.toggle(cls, on);
}

function fill(el: HTMLElement, k: number) {
  const v = Math.max(0, Math.min(1, k)).toFixed(3);
  if (changed(el, "fill", v)) el.style.transform = `scaleX(${v})`;
}

/** Restart a one-shot CSS animation. Only call this on an event, never per frame. */
function replay(el: HTMLElement, cls = "on") {
  el.classList.remove(cls);
  void el.offsetWidth;
  el.classList.add(cls);
}

const ESC: Record<string, string> = { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" };
export const esc = (s: string) => s.replace(/[&<>"']/g, (c) => ESC[c]!);

/** The sim still says Bomb in a few strings. Players read the Wire. */
const wire = (s: string) => s.replace(/^Time died.*sat$/, "Time ran out before the plant").replace(/\bBomb\b/g, "Wire").replace(/\bbomb\b/g, "Wire").replace(/\bBOMB\b/g, "WIRE");

const KEY_NAMES = /^(LMB|RMB|WASD|Space|Esc|Tab|[EF])(?=\s|$)/;

/** "E take over · LMB next" becomes key caps with labels. */
function keyLine(s: string) {
  return s
    .split(" · ")
    .map((part) => {
      const key = KEY_NAMES.exec(part)?.[1];
      if (!key) return `<span>${esc(part)}</span>`;
      const label = part.slice(key.length).trim();
      return `<span class="key-hint"><kbd>${key}</kbd>${esc(label.charAt(0).toUpperCase() + label.slice(1))}</span>`;
    })
    .join("");
}

let lastMatch: Match | null = null;
let lastSites: World["sites"] = [];

let spawnBannerUntil = 0;

export function showSpawn(place: string, time: number) {
  const [dock, ...rest] = wire(place).split(" · ");
  const order = rest.join(" · ");
  html(
    spawnBanner,
    `<b>${esc(dock ?? "")}</b>${order ? `<span>${esc(order.charAt(0).toUpperCase() + order.slice(1))}</span>` : ""}`,
  );
  replay(spawnBanner);
  spawnBannerUntil = time + 3.6;
}

export function tickBanners(time: number) {
  if (spawnBannerUntil && time > spawnBannerUntil) {
    spawnBannerUntil = 0;
    spawnBanner.classList.remove("on");
  }
}

export function showDeath(opts: {
  /** Nobody to take over. */
  solo?: boolean;
  killer: string;
  place: string;
  spawnName: string;
  remain: number;
  killcam?: boolean;
}) {
  deathEl.classList.add("on");
  deathEl.classList.remove("dim");
  document.body.classList.add("dead");
  text(deathKicker, "Killed by");
  text(deathBy, wire(opts.killer.replace(/^by /, "")));
  text(deathAt, `You went down at ${opts.place}`);
  if (opts.killcam) {
    text(deathCount, "Killcam");
    html(deathWhere, keyLine(opts.solo ? "E skip" : "E skip · E again to take over a bot"));
    return;
  }
  const secs = Math.max(0, Math.ceil(opts.remain));
  text(deathCount, opts.remain < 0 ? "Out this round" : secs <= 0 ? "Deploying now" : `Deploying in ${secs}`);
  html(
    deathWhere,
    opts.remain < 0
      ? keyLine("LMB spectate · RMB free look · E take over a bot")
      : `<span>${esc(opts.spawnName)}</span>`,
  );
}

export function hideDeath() {
  deathEl.classList.remove("on", "dim");
  document.body.classList.remove("dead");
  setSpec(null);
}

export function hideDeathOverlay() {
  deathEl.classList.remove("on", "dim");
}

function siteName(id: string | null | undefined) {
  const site = lastSites.find((s) => s.id === id);
  return site ? site.name || site.call : "";
}

export function setRoundResult(msg: string | null, win = false, feat = "") {
  if (!msg) {
    roundResult.classList.remove("on");
    return;
  }
  const m = lastMatch;
  const planted = /planted/i.test(msg);
  const site = siteName(m?.wire.site);
  const kick = planted ? (site ? `Planted at ${site}` : "Planted") : feat || `Round ${m?.round ?? ""}`;
  const head = planted ? "The Wire is live" : /victory/i.test(msg) ? "Round won" : /loss/i.test(msg) ? "Round lost" : wire(msg);
  const sub = planted ? (win ? "Keep them off it" : "Get there and cut it") : wire(m?.endText ?? "");
  const score =
    m && !planted
      ? `<span class="rr-score"><em class="ember">${m.emberScore}</em><i></i><em class="stone">${m.stoneScore}</em></span>`
      : "";
  roundResult.innerHTML = `<span class="rr-kick">${esc(kick)}</span><b>${esc(head)}</b><span class="rr-rule"></span><span class="rr-sub">${esc(sub)}</span>${score}`;
  roundResult.classList.toggle("win", win && !planted);
  roundResult.classList.toggle("loss", !win && !planted);
  roundResult.classList.toggle("plant", planted);
  replay(roundResult);
}

/** A big line across the middle that is not about a round. */
export function setBigNote(kick: string, head: string, sub: string, win: boolean) {
  roundResult.innerHTML = `<span class="rr-kick">${esc(kick)}</span><b>${esc(head)}</b><span class="rr-rule"></span><span class="rr-sub">${esc(sub)}</span>`;
  roundResult.classList.toggle("win", win);
  roundResult.classList.toggle("loss", !win);
  roundResult.classList.remove("plant");
  replay(roundResult);
}

export function setCook(on: boolean, k = 0) {
  flag(cookBar, "on", on && k > 0.02);
  if (on) fill(cookFill, k);
}

export function setSpec(msg: string | null) {
  flag(specEl, "on", !!msg);
  if (msg) html(specEl, keyLine(msg));
}

const NADES = [
  ["smoke", "Smoke"],
  ["frag", "Frag"],
  ["stun", "Stun"],
  ["flash", "Flash"],
] as const;
nadeEl.innerHTML = NADES.map(
  ([k, name]) => `<span class="nd" title="${name}"><svg aria-hidden="true"><use href="#i-${k}"/></svg><b>0</b></span>`,
).join("");
const nadeCells = NADES.map(([k], i) => {
  const root = nadeEl.children[i] as HTMLElement;
  return { k, root, n: root.querySelector("b")! };
});

const ROUND_HTML =
  '<svg class="rd-ghost" aria-hidden="true"><use href="#i-round"/></svg><svg class="rd-live" aria-hidden="true"><use href="#i-round"/></svg>';

const LOW_HP = 34;
let shownDamage = "";

export function updateHud(opts: {
  hp: number;
  hpMax: number;
  alive: boolean;
  stance: string;
  x: number;
  z: number;
  y?: number;
  lastDamage: string;
  mag: number;
  magMax: number;
  reloading: number;
  kills: number;
  deaths: number;
  yaw: number;
  bots: { x: number; z: number; team: string; hp: number }[];
  youTeam?: string;
  minimapEnemies?: boolean;
  bomb?: { x: number; z: number; mode: "carried" | "ground" | "planted" };
  storm?: StormMap;
  world: World;
  smokes: number;
  smokeMax: number;
  nades?: { smoke: number; frag: number; stun: number; flash: number };
  nadeKind?: "smoke" | "frag" | "stun" | "flash";
  clouds: { x: number; z: number; radius: number; opacity: number }[];
  air?: { x: number; z: number }[];
  weapon?: "rifle" | "kar" | "karscope" | "mosin" | "knife" | "smoke" | "frag" | "stun" | "flash";
  rifleName?: string;
  loadoutKeys?: string;
  spread?: number;
}) {
  const { hp, hpMax, alive } = opts;
  lastSites = opts.world.sites;
  const low = alive && hp <= LOW_HP;
  fill(hpFill, hp / hpMax);
  flag(hpFill, "low", low);
  flag(hpFill, "mid", hp > LOW_HP && hp <= 66 && alive);
  flag(hpNum, "low", low);
  text(hpNum, String(Math.max(0, Math.round(hp))));
  text(hpMaxEl, `/ ${hpMax}`);
  const status = healthStatus(hp, alive);
  text(hpStatus, status);
  if (changed(hpStatus, "state", status)) hpStatus.dataset.state = status;
  flag(document.body, "crit", low);
  text(stanceEl, opts.stance);
  flag(stanceEl, "idle", opts.stance === "Stand" || !alive);
  text(locEl, opts.world.placeName?.(opts.x, opts.z, opts.y) ?? opts.world.title ?? "");
  if (opts.lastDamage !== shownDamage) {
    shownDamage = opts.lastDamage;
    if (shownDamage.startsWith("−")) {
      text(lastDmgEl, shownDamage);
      replay(lastDmgEl);
    } else lastDmgEl.classList.remove("on");
  }

  const nade = opts.nadeKind ?? "smoke";
  const bag = opts.nades ?? { smoke: opts.smokes, frag: 0, stun: 0, flash: 0 };
  const held = NADES.find(([k]) => k === opts.weapon);
  const stowed = opts.weapon === "knife" || !!held;
  text(
    ammoEl,
    held ? held[1] : opts.weapon === "knife" ? "Knife" : opts.reloading > 0 ? "Reloading" : opts.mag <= 0 ? "Empty" : opts.rifleName ?? "Rifle",
  );
  flag(ammoBox, "stowed", stowed);
  flag(ammoBox, "dry", !stowed && opts.mag <= 0);
  const filled = opts.reloading > 0 && !stowed ? Math.round((1 - Math.min(1, opts.reloading / 1.45)) * opts.magMax) : 0;
  const loaded = Math.max(opts.mag, filled);
  if (changed(ammoRounds, "slots", opts.magMax)) {
    ammoRounds.replaceChildren(
      ...Array.from({ length: opts.magMax }, () => {
        const el = document.createElement("span");
        el.className = "rd";
        el.innerHTML = ROUND_HTML;
        return el;
      }),
    );
  }
  if (changed(ammoRounds, "loaded", loaded)) {
    ammoRounds.setAttribute("aria-label", `${loaded} of ${opts.magMax} rounds`);
    for (let i = 0; i < ammoRounds.children.length; i++) {
      const el = ammoRounds.children[i]!;
      el.classList.toggle("on", i < loaded);
      el.classList.toggle("next", i === loaded - 1);
    }
  }
  for (const c of nadeCells) {
    text(c.n, String(bag[c.k]));
    flag(c.root, "empty", bag[c.k] <= 0);
    flag(c.root, "on", !!held && c.k === nade);
  }
  text(scoreEl, `${opts.kills} / ${opts.deaths}`);
  noteKillCount(opts.kills);

  const ch = currentCrosshair(prefs);
  const spread = opts.spread ?? 0;
  const look = `${ch.style}${ch.length},${ch.thickness},${ch.gap},${ch.outline}${ch.outlineThickness},${ch.dot}${ch.t}${ch.r},${ch.g},${ch.b},${ch.a}|${spread.toFixed(1)}|${innerHeight}`;
  if (changed(crosshairEl, "look", look)) paintCrosshair(crosshairEl, ch, spread);
  if (opts.world.title) text(mapTitleEl, opts.world.title);
  flag(mapTitleEl.parentElement!, "same", mapTitleEl.textContent === locEl.textContent);
  drawMinimap(opts.world, opts.x, opts.z, opts.yaw, opts.bots, alive, opts.clouds, opts.air, {
    youTeam: opts.youTeam,
    enemies: opts.minimapEnemies !== false,
    bomb: opts.bomb,
    storm: opts.storm,
  });
}

const INK = "9, 13, 20";
const BONE = "236, 231, 219";
const AMBER = "#f2a33c";
const TEAM_INK: Record<string, string> = { ember: "#ff6a3d", stone: "#8fd0f7" };

type Ring = { x: number; z: number; r: number };
export type StormMap = { zone: Ring; next: Ring; boxes: { x: number; z: number }[]; plane: { x: number; z: number; dx: number; dz: number } | null; lost: boolean };

/** Walls and sites never move in a round, so they are drawn once and stamped each frame. */
const plate = document.createElement("canvas");
let plateFor: World["colliders"] | null = null;
let plateKey = "";
let mapW = 0;
let mapH = 0;
let mapFitH = 0;

function fitMinimap(world: World) {
  const key = `${innerHeight}|${devicePixelRatio}|${world.colliders.length}|${world.bounds.minX},${world.bounds.maxX},${world.bounds.minZ},${world.bounds.maxZ}`;
  if (plateFor === world.colliders && plateKey === key) return;
  plateFor = world.colliders;
  plateKey = key;
  const size = radarSize(world.bounds, 250, 236);
  mapW = size.w;
  mapH = size.h;
  const dpr = Math.min(2.5, (devicePixelRatio || 1) * Math.max(1, innerHeight / 900));
  if (mapFitH !== mapW * 1000 + mapH + dpr / 10) {
    mapFitH = mapW * 1000 + mapH + dpr / 10;
    for (const c of [mapCanvas, plate]) {
      c.width = Math.round(mapW * dpr);
      c.height = Math.round(mapH * dpr);
    }
    mapCanvas.style.width = `${mapW / 16}rem`;
    mapCanvas.style.height = `${mapH / 16}rem`;
  }
  const g = plate.getContext("2d")!;
  g.setTransform(plate.width / mapW, 0, 0, plate.height / mapH, 0, 0);
  g.clearRect(0, 0, mapW, mapH);
  g.fillStyle = `rgba(${INK}, 0.62)`;
  g.fillRect(0, 0, mapW, mapH);
  const to = (x: number, z: number) => worldToRadar(x, z, world.bounds, mapW, mapH);
  const block = (x0: number, x1: number, z0: number, z1: number) => {
    const a = to(x0, z1);
    const c = to(x1, z0);
    g.fillRect(Math.min(a.x, c.x), Math.min(a.y, c.y), Math.max(1, Math.abs(c.x - a.x)), Math.max(1, Math.abs(c.y - a.y)));
  };
  for (const b of world.colliders) {
    const h = b.max.y - b.min.y;
    if (b.land) {
      // High ground reads lighter, with a line every two metres.
      const q = 1.5;
      const at = (x: number, z: number) => aabbRampY(b, x, z);
      const { minX, maxX, minZ, maxZ } = world.bounds;
      for (let x = minX; x < maxX; x += q) {
        for (let z = minZ; z < maxZ; z += q) {
          const y = at(x + q / 2, z + q / 2);
          const line = Math.floor(y / 2) !== Math.floor(at(x + q * 1.5, z + q / 2) / 2) || Math.floor(y / 2) !== Math.floor(at(x + q / 2, z + q * 1.5) / 2);
          g.fillStyle = `rgba(${BONE}, ${Math.min(0.3, 0.015 + y * 0.022) + (line ? 0.1 : 0)})`;
          block(x, Math.min(maxX, x + q), z, Math.min(maxZ, z + q));
        }
      }
      continue;
    }
    if (h <= 0.35 && b.walk && !b.ramp) continue;
    g.fillStyle = `rgba(${BONE}, ${b.ramp ? 0.16 : h > 1.4 ? 0.34 : 0.2})`;
    block(b.min.x, b.max.x, b.min.z, b.max.z);
  }
  g.font = '700 15px "Archivo Variable", sans-serif';
  g.textAlign = "center";
  g.textBaseline = "middle";
  for (const site of world.sites) {
    const pads = sitePads(site);
    g.fillStyle = AMBER;
    for (const e of siteOutlineEdges(pads)) block(e.x - e.sx / 2, e.x + e.sx / 2, e.z - e.sz / 2, e.z + e.sz / 2);
    const mid = siteCentroid(pads);
    const p = to(mid.x, mid.z);
    g.lineWidth = 3;
    g.strokeStyle = `rgba(${INK}, 0.9)`;
    g.strokeText(site.call, p.x, p.y + 1);
    g.fillText(site.call, p.x, p.y + 1);
  }
}

function drawMinimap(
  world: World,
  px: number,
  pz: number,
  yaw: number,
  bots: { x: number; z: number; team: string; hp: number }[],
  alive: boolean,
  clouds: { x: number; z: number; radius: number; opacity: number }[],
  air: { x: number; z: number }[] = [],
  radar?: { youTeam?: string; enemies?: boolean; bomb?: { x: number; z: number; mode: "carried" | "ground" | "planted" }; storm?: StormMap },
) {
  fitMinimap(world);
  const g = mapCtx;
  const to = (x: number, z: number) => worldToRadar(x, z, world.bounds, mapW, mapH);
  g.setTransform(1, 0, 0, 1, 0, 0);
  g.clearRect(0, 0, mapCanvas.width, mapCanvas.height);
  g.drawImage(plate, 0, 0);
  g.setTransform(mapCanvas.width / mapW, 0, 0, mapCanvas.height / mapH, 0, 0);

  for (const cloud of clouds) {
    const p = to(cloud.x, cloud.z);
    g.beginPath();
    g.arc(p.x, p.y, Math.max(4, cloud.radius * p.scale), 0, Math.PI * 2);
    g.fillStyle = `rgba(${BONE}, ${0.14 + cloud.opacity * 0.3})`;
    g.fill();
  }

  const me = to(px, pz);
  const storm = radar?.storm;
  if (storm) {
    g.fillStyle = AMBER;
    for (const b of storm.boxes) {
      const p = to(b.x, b.z);
      g.fillRect(p.x - 1.3, p.y - 1.3, 2.6, 2.6);
    }
    const a = to(storm.zone.x, storm.zone.z);
    const b = to(storm.next.x, storm.next.z);
    // Everything outside the circle is weather.
    g.beginPath();
    g.rect(0, 0, mapW, mapH);
    g.arc(a.x, a.y, Math.max(0, storm.zone.r * a.scale), 0, Math.PI * 2, true);
    g.fillStyle = "rgba(122, 104, 214, 0.42)";
    g.fill();
    g.lineWidth = 1.6;
    g.strokeStyle = `rgba(${BONE}, 0.95)`;
    g.beginPath();
    g.arc(b.x, b.y, Math.max(1.5, storm.next.r * b.scale), 0, Math.PI * 2);
    g.stroke();
    if (storm.lost && alive) {
      g.setLineDash([4, 3]);
      g.beginPath();
      g.moveTo(me.x, me.y);
      g.lineTo(b.x, b.y);
      g.stroke();
      g.setLineDash([]);
    }
    if (storm.plane) {
      const p = to(storm.plane.x, storm.plane.z);
      const q = to(storm.plane.x + storm.plane.dx, storm.plane.z + storm.plane.dz);
      g.save();
      g.translate(p.x, p.y);
      g.rotate(Math.atan2(q.y - p.y, q.x - p.x));
      g.fillStyle = `rgba(${BONE}, 1)`;
      g.fillRect(-6, -1.3, 13, 2.6);
      g.fillRect(-0.5, -8, 3, 16);
      g.fillRect(-6, -3.5, 2, 7);
      g.restore();
    }
  }
  if (alive) {
    g.save();
    g.translate(me.x, me.y);
    g.rotate(radarHeading(yaw));
    const view = g.createRadialGradient(0, 0, 0, 0, 0, 46);
    view.addColorStop(0, `rgba(${BONE}, 0.34)`);
    view.addColorStop(1, `rgba(${BONE}, 0)`);
    g.fillStyle = view;
    g.beginPath();
    g.moveTo(0, 0);
    g.arc(0, 0, 46, -Math.PI / 2 - 0.62, -Math.PI / 2 + 0.62);
    g.closePath();
    g.fill();
    g.restore();
  }

  for (const nade of air) {
    const p = to(nade.x, nade.z);
    g.beginPath();
    g.arc(p.x, p.y, 2, 0, Math.PI * 2);
    g.fillStyle = `rgb(${BONE})`;
    g.fill();
  }

  for (const bot of bots) {
    const foe = !!radar?.youTeam && bot.team !== radar.youTeam;
    if (foe && radar?.enemies === false) continue;
    const p = to(bot.x, bot.z);
    const ink = TEAM_INK[bot.team] ?? `rgb(${BONE})`;
    if (bot.hp <= 0) {
      g.strokeStyle = ink;
      g.globalAlpha = 0.45;
      g.lineWidth = 1.2;
      g.beginPath();
      g.moveTo(p.x - 2.4, p.y - 2.4);
      g.lineTo(p.x + 2.4, p.y + 2.4);
      g.moveTo(p.x + 2.4, p.y - 2.4);
      g.lineTo(p.x - 2.4, p.y + 2.4);
      g.stroke();
      g.globalAlpha = 1;
      continue;
    }
    g.beginPath();
    if (foe) {
      g.moveTo(p.x, p.y - 4);
      g.lineTo(p.x + 4, p.y);
      g.lineTo(p.x, p.y + 4);
      g.lineTo(p.x - 4, p.y);
      g.closePath();
    } else g.arc(p.x, p.y, 2.9, 0, Math.PI * 2);
    g.fillStyle = ink;
    g.fill();
    g.strokeStyle = `rgba(${INK}, 0.85)`;
    g.lineWidth = 1;
    g.stroke();
  }

  const bomb = radar?.bomb;
  if (bomb && bomb.mode !== "carried") drawWireMarker(to(bomb.x, bomb.z), bomb.mode);

  g.save();
  g.translate(me.x, me.y);
  g.rotate(radarHeading(yaw));
  g.beginPath();
  g.moveTo(0, -6.5);
  g.lineTo(4.6, 5);
  g.lineTo(0, 2.6);
  g.lineTo(-4.6, 5);
  g.closePath();
  g.fillStyle = `rgba(${BONE}, ${alive ? 1 : 0.4})`;
  g.fill();
  g.strokeStyle = `rgba(${INK}, 0.9)`;
  g.lineWidth = 1;
  g.stroke();
  g.restore();
}

function drawWireMarker(p: { x: number; y: number }, mode: "ground" | "planted") {
  const g = mapCtx;
  const hz = mode === "planted" ? 1.6 : 0.7;
  const wave = (performance.now() / 1000 * hz) % 1;
  g.strokeStyle = AMBER;
  g.globalAlpha = 1 - wave;
  g.lineWidth = 1.4;
  g.beginPath();
  g.arc(p.x, p.y, 4 + wave * (mode === "planted" ? 14 : 8), 0, Math.PI * 2);
  g.stroke();
  g.globalAlpha = 1;
  g.fillStyle = AMBER;
  g.fillRect(p.x - 3.6, p.y - 2.6, 7.2, 5.2);
  g.strokeStyle = `rgba(${INK}, 0.9)`;
  g.lineWidth = 1;
  g.strokeRect(p.x - 3.6, p.y - 2.6, 7.2, 5.2);
}

/** Main hands over one prompt string. Actions get a key cap low on the screen; orders sit under the clock. */
function paintPrompt(prompt: string, m: Match, plantHold: number, cutHold: number) {
  let act = false;
  let out = "";
  const cutting = cutHold > 0.02;
  const planting = !cutting && plantHold > 0.02;
  const hold = /^HOLD F · (\w+)/.exec(prompt);
  if (cutting || planting) {
    act = true;
    const left = cutting ? tuning.cut - cutHold : tuning.plant - plantHold;
    out = `<span>${cutting ? "Cutting the Wire" : "Planting the Wire"}</span><b>${Math.max(0, left).toFixed(1)}</b>`;
  } else if (hold) {
    act = true;
    out = `<kbd>F</kbd><span>Hold to ${hold[1] === "CUT" ? "cut" : "plant"} the Wire</span>`;
  } else if (m.phase === "live" && /has the Bomb/.test(prompt)) {
    const [a, b] = lastSites;
    const names = a && b ? `<b>${esc(a.call)}</b> ${esc(a.name)} or <b>${esc(b.call)}</b> ${esc(b.name)}` : "<b>A</b> or <b>B</b>";
    out = `<span>You carry the Wire. Plant it at ${names}</span>`;
  } else if (m.phase === "ending") {
    out = `<span>${esc(wire(prompt))}</span>`;
  }
  flag(promptEl, "act", act);
  html(promptEl, out);
}

let joinShown = "";
let joinUntil = 0;
const QUIET_JOIN = /^(Joined · dedicated match|Lobby · pick a server)$/;

/** Battle royale puts its own words in the same places. */
export type RoyaleHud = { tag: string; clock: string; line: string; key?: string; use: number; closing: boolean };

export function updateMatchHud(m: Match, prompt: string, extra?: { nextMap?: string; royale?: RoyaleHud }) {
  lastMatch = m;
  text(emberScoreEl, String(m.emberScore));
  text(stoneScoreEl, String(m.stoneScore));
  const br = extra?.royale;
  if (br) {
    text(clockEl, br.clock);
    flag(clockEl, "bomb", false);
    flag(clockEl, "idle", !br.closing);
    flag(clockEl, "last", br.closing);
    html(roundTag, m.phase === "matchover" ? `Next game in ${Math.max(0, Math.ceil(m.endT))}` : br.tag);
    flag(promptEl, "act", !!br.key || br.use > 0.02);
    html(promptEl, br.key ? `<kbd>${br.key}</kbd>${br.line}` : br.line);
    flag(useBar, "on", br.use > 0.02);
    fill(useFill, Math.min(1, br.use));
    html(rosterEl, "");
    flag(joinNote, "on", false);
    return;
  }
  const waiting = waitingForPlayers(m);
  const over = m.phase === "ending" || m.phase === "matchover" || m.phase === "settle";
  text(clockEl, waiting ? "–:––" : formatTime(m.phase === "planted" ? m.bombTime : over ? m.endT : m.timeLeft));
  flag(clockEl, "bomb", m.phase === "planted");
  flag(clockEl, "idle", waiting || m.phase === "freeze" || over);
  flag(clockEl, "last", m.phase === "live" && m.timeLeft <= 10);
  const plant = plantingTeam(m);
  const roundName = `<b>Round ${m.round}</b>`;
  html(
    roundTag,
    waiting
      ? "Waiting for players"
      : m.phase === "planted"
        ? `<span class="live">The Wire is live</span>`
        : m.phase === "matchover"
          ? esc(extra?.nextMap ? `${m.endText}. ${extra.nextMap} in ${Math.max(0, Math.ceil(m.endT))}` : m.endText)
          : m.phase === "settle"
            ? ""
          : over || m.phase === "bestplay"
            ? roundName
            : `${roundName}<span class="${plant}">${plant === "ember" ? "Ember" : "Stone"} plants</span>`,
  );
  const { plantHold, cutHold } = m.wire;
  paintPrompt(prompt, m, plantHold, cutHold);
  const useFrac = cutHold > 0 ? cutHold / tuning.cut : plantHold / tuning.plant;
  flag(useBar, "on", useFrac > 0.02);
  fill(useFill, useFrac);

  const pips = (team: Team) =>
    `<span class="side ${team}">${m.slots
      .filter((s) => s.team === team)
      .sort((a, b) => Number(b.alive) - Number(a.alive))
      .map((s) => `<i class="${s.kind === "human" && isYou(s.name) ? "you " : ""}${s.alive ? "" : "down"}"></i>`)
      .join("")}</span>`;
  html(rosterEl, pips("ember") + pips("stone"));

  const note = m.phase === "bestplay" ? "" : m.lastJoin;
  const now = performance.now();
  if (note !== joinShown) {
    joinShown = note;
    const loud = !!note && !QUIET_JOIN.test(note);
    joinUntil = loud ? now + 4500 : 0;
    if (loud) text(joinNote, note);
  }
  flag(joinNote, "on", now < joinUntil);
}

export function renderScoreboard(
  m: Match,
  youId: number,
  pingOf: (id: number) => number | null,
  extra: {
    board?: Map<string, { kd: number }>;
    youKey?: string;
    vs?: (key: string) => { wins: number; losses: number } | null;
    /** Where each player finished, 0 while they are still in. */
    places?: (id: number) => number;
  } = {},
) {
  const put = (sel: string, value: string) => {
    const el = document.querySelector(sel);
    if (el) text(el, value);
  };
  put("#board-map", m.mapTitle || "Wharf");
  put("#board-round", m.phase === "matchover" ? "Final score" : `Round ${m.round}, first to ${m.firstTo}`);
  put("#board-ember-score", String(m.emberScore));
  put("#board-stone-score", String(m.stoneScore));
  for (const [team, won] of [["ember", m.emberScore], ["stone", m.stoneScore]] as const) {
    const el = document.querySelector(`#board-${team}-ticks`);
    if (el) html(el, Array.from({ length: m.firstTo }, (_, i) => `<i${i < won ? ' class="on"' : ""}></i>`).join(""));
  }
  const rank = (a: Match["slots"][number], b: Match["slots"][number]) => {
    const la = line(a.id);
    const lb = line(b.id);
    return lb.kills - la.kills || lb.assists - la.assists || la.deaths - lb.deaths;
  };
  const row = (s: Match["slots"][number]): string => {
    const l = line(s.id);
    const you = s.id === youId;
    const ping = pingOf(s.id);
    const tags = `${you ? '<em class="board-you">You</em>' : ""}${s.alive ? "" : '<em class="board-dead">Down</em>'}`;
    const pingCls = ping == null ? "" : ping > 110 ? " ping-bad" : ping > 70 ? " ping-ok" : " ping-good";
    const career = s.playerKey ? extra.board?.get(s.playerKey) : null;
    const careerBit = career ? `<em class="board-career" title="Career K/D">${career.kd.toFixed(2)}</em>` : "";
    const h2h =
      extra.youKey && s.playerKey && s.playerKey !== extra.youKey ? extra.vs?.(s.playerKey) : null;
    const h2hBit = h2h ? `<em class="board-h2h" title="You against them">${h2h.wins}–${h2h.losses}</em>` : "";
    return `<div class="board-row${you ? " you" : ""}${s.alive ? "" : " down"}"><span class="board-name"><i class="board-pip"></i><span class="board-who">${esc(actorTag(s.name, s.occupant))}</span>${careerBit}${h2hBit}${tags}</span><span>${l.kills}</span><span>${l.assists}</span><span>${l.deaths}</span><span>${kd(l)}</span><span class="board-ping${pingCls}">${ping == null ? "—" : Math.round(ping)}</span></div>`;
  };
  const { places } = extra;
  if (places) {
    // No sides: who is still in, then who is out, best finish first.
    const still = m.slots.filter((s) => s.alive).sort(rank);
    const out = m.slots.filter((s) => !s.alive).sort((a, b) => places(a.id) - places(b.id));
    if (m.phase === "matchover") {
      // The podium needs the room: ten best finishes, and yours if it was not one of them.
      const order = [...m.slots].sort((a, b) => places(a.id) - places(b.id));
      const mine = order.findIndex((s) => s.id === youId);
      const top = order.slice(0, 10);
      if (mine > 9) top[9] = order[mine]!;
      put("#board-round", "Final standings");
      put("#board-ember-label", "Places 1 to 5");
      put("#board-stone-label", mine > 9 ? "Places 6 to 9, and you" : "Places 6 to 10");
      const ranked = (s: Match["slots"][number]) => row(s).replace('<i class="board-pip"></i>', `<b class="board-place">${places(s.id)}</b>`);
      for (const [team, list] of [["ember", top.slice(0, 5)], ["stone", top.slice(5)]] as const) {
        const body = document.querySelector(`#board-${team}`);
        if (body) html(body, list.map(ranked).join(""));
      }
      return;
    }
    put("#board-round", `Battle royale, ${still.length} left`);
    put("#board-ember-label", "Still in");
    put("#board-stone-label", "Out");
    for (const [team, list] of [["ember", still], ["stone", out]] as const) {
      const body = document.querySelector(`#board-${team}`);
      if (body) html(body, list.map(row).join(""));
    }
    return;
  }
  for (const team of ["ember", "stone"] as const) {
    const slots = m.slots.filter((s) => s.team === team).sort(rank);
    const name = team === "ember" ? "Ember" : "Stone";
    const live = slots.filter((s) => s.alive).length;
    put(`#board-${team}-label`, m.phase === "matchover" ? name : `${name}, ${live} alive`);
    const body = document.querySelector(`#board-${team}`);
    if (body) html(body, slots.map(row).join(""));
  }
}

export type PodiumEntry = {
  id: number;
  name: string;
  kills: number;
  assists: number;
  deaths: number;
  team?: Team;
  occupant?: string | null;
};

export function showPodium(m: Match, ranked?: PodiumEntry[], youId?: number, solo?: string) {
  const root = need("#podium");
  document.body.classList.add("podium");
  const winner: Team | null = m.emberScore === m.stoneScore ? m.lastWinner : m.emberScore > m.stoneScore ? "ember" : "stone";
  const title = document.querySelector<HTMLElement>("#podium-title");
  if (title) {
    title.textContent = winner ? `${podiumSide(winner)} takes ${m.mapTitle || "Wharf"}` : `${m.mapTitle || "Wharf"} is decided`;
    title.className = winner ?? "";
  }
  if (title && solo && ranked?.[0]) {
    title.textContent = ranked[0].id === youId ? "You win" : `${podiumWho(ranked[0].name, ranked[0].occupant)} wins`;
    title.className = "";
  }
  const kicker = document.querySelector("#podium-kicker");
  if (kicker) kicker.textContent = solo ?? "Most kills in the match";
  const list =
    ranked && ranked.length
      ? ranked
      : topThree(m.slots.map((s) => ({ id: s.id, name: s.name, team: s.team, occupant: s.occupant })));
  const fillStand = (el: HTMLElement | null, p?: (typeof list)[0], place = "") => {
    if (!el) return;
    const you = p != null && youId != null && p.id === youId;
    el.classList.toggle("you", you);
    el.classList.toggle("ember", p?.team === "ember");
    el.classList.toggle("stone", p?.team === "stone");
    el.classList.toggle("empty", !p);
    el.querySelector(".who")!.textContent = podiumWho(p?.name, p?.occupant);
    const side = el.querySelector(".side");
    if (side) side.textContent = solo ? "" : podiumSide(p?.team);
    el.querySelector(".stat")!.textContent = podiumStat(p);
    const tag = el.querySelector(".place");
    if (tag && place) tag.textContent = place;
  };
  fillStand(document.querySelector("#pod-1"), list[0], "1");
  fillStand(document.querySelector("#pod-2"), list[1], "2");
  fillStand(document.querySelector("#pod-3"), list[2], "3");
  return root;
}

export function hidePodium() {
  document.body.classList.remove("podium");
}

export function paintNetMeter(opts: { ping: number; hz: number; kbps: number } | null) {
  const el = document.querySelector<HTMLElement>("#net-meter");
  if (!el) return;
  if (changed(el, "hidden", !opts)) el.hidden = !opts;
  if (!opts) return;
  const ping = Math.max(0, Math.round(opts.ping));
  const hz = Math.max(0, Math.round(opts.hz));
  const kbps = Math.max(0, Math.round(opts.kbps));
  const tone = ping > 110 || (hz > 0 && hz < 18) ? "bad" : ping > 70 || kbps > 900 ? "ok" : "good";
  if (changed(el, "tone", tone)) el.dataset.tone = tone;
  text(el, `${ping} ms`);
}

const feedKey = (k: KillFeedItem) => `${k.t ?? 0}|${k.killerId}|${k.victimId}`;
const feedRows = new Map<string, HTMLElement>();
let feedItems: KillFeedItem[] = [];

function feedRow(k: KillFeedItem, mine: boolean) {
  const row = document.createElement("div");
  row.className = `kill-row${mine ? " mine" : ""}`;
  const who = (name: string, team?: Team) => {
    const el = document.createElement("span");
    el.className = `who${team ? ` ${team}` : ""}`;
    el.textContent = displayName(name);
    return el;
  };
  const way = document.createElement("span");
  const mark = killWayIcons(k.way, k.head, k.rifle);
  way.className = `sep way${k.way ? ` ${k.way}` : ""}${k.head ? " head" : ""}`;
  way.setAttribute("aria-label", mark.label);
  way.title = mark.label;
  way.innerHTML = mark.html;
  row.append(who(k.killerName, k.killerTeam), way, who(k.victimName, k.victimTeam));
  return row;
}

/** Pass `youId` when it is known; without it a rise in your kill count picks the row. */
export function syncKillFeed(items: KillFeedItem[] | undefined, now: number, youId?: number) {
  feedItems = items ?? [];
  const recent = feedItems.filter((k) => now - (k.t ?? now) < 6.5).slice(-6);
  const live = new Set(recent.map(feedKey));
  for (const [key, el] of feedRows) {
    if (live.has(key)) continue;
    el.remove();
    feedRows.delete(key);
  }
  for (const k of recent) {
    const key = feedKey(k);
    if (feedRows.has(key)) continue;
    const mine = youId != null ? k.killerId === youId || k.victimId === youId : isYou(k.killerName) || isYou(k.victimName);
    const row = feedRow(k, mine);
    feedRows.set(key, row);
    killFeedEl.append(row);
    if (youId != null && k.killerId === youId && k.victimId !== youId) showKill(k);
  }
  if (killsOwed > 0 && youId == null) settleKills();
}

const isYou = (name: string) => !!prefs.name && displayName(name) === displayName(prefs.name);

let shownKills = -1;
let killsOwed = 0;
let owedUntil = 0;
let roundKills = 0;
let roundKillsFor = -1;
const notedKills = new Set<string>();

function noteKillCount(kills: number) {
  if (kills > shownKills && shownKills >= 0) {
    killsOwed = Math.min(5, killsOwed + kills - shownKills);
    owedUntil = performance.now() + 600;
    settleKills();
  }
  shownKills = kills;
  if (killsOwed && performance.now() > owedUntil) killsOwed = 0;
}

function settleKills() {
  for (let i = feedItems.length - 1; i >= 0 && killsOwed > 0; i--) {
    const k = feedItems[i]!;
    if (!isYou(k.killerName) || k.killerId === k.victimId || notedKills.has(feedKey(k))) continue;
    killsOwed -= 1;
    showKill(k);
  }
}

function killWord(k: KillFeedItem) {
  if (k.head) return "Headshot";
  if (k.way === "knife") return "Knife kill";
  if (k.way === "nade") return "Grenade kill";
  if (k.way === "noscope") return "From the hip";
  return "Kill";
}

/** Told once for each kill of yours the server confirms. */
let onKill: (k: KillFeedItem, chain: number) => void = () => {};
export function setKillHandler(fn: typeof onKill) {
  onKill = fn;
}

const calloutEl = document.querySelector<HTMLElement>("#callout")!;
export function setCallout(head: string, sub: string) {
  calloutEl.innerHTML = `<b>${esc(head)}</b><span>${esc(sub)}</span>`;
  replay(calloutEl);
}

let chain = 0;
let chainAt = -1e9;

function showKill(k: KillFeedItem) {
  const key = feedKey(k);
  if (notedKills.has(key)) return;
  if (notedKills.size > 60) notedKills.clear();
  notedKills.add(key);
  const round = lastMatch?.round ?? 0;
  if (round !== roundKillsFor) {
    roundKillsFor = round;
    roundKills = 0;
    chain = 0;
  }
  roundKills += 1;
  const nowS = performance.now() / 1000;
  chain = nowS - chainAt < CHAIN ? chain + 1 : 1;
  chainAt = nowS;
  const foes = lastMatch?.slots.filter((s) => s.team === k.victimTeam).length ?? 0;
  const word = chainWord(chain, roundKills, foes);
  killNote.innerHTML = `${word ? `<span class="chain">${word}</span>` : ""}<b>${killWord(k)}</b><span class="${k.victimTeam ?? ""}">${esc(displayName(k.victimName))}</span><i class="tally">${"<u></u>".repeat(Math.min(5, roundKills))}</i>`;
  killNote.classList.toggle("head", !!k.head);
  replay(killNote);
  onKill(k, chain);
}
