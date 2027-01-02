/**
 * Rifles Only — Last Wire on Wharf. 5v5, bots fill seats, a join takes a bot's slot.
 */
import "./style.css";
import { createAimLock } from "./aim-lock";
import { supportGlove } from "./rifleModel";
import * as THREE from "three";
import { drawStage, frontSlice, fx, initStage, lens, setPlumes, setQuality, tickStage, currentMood, isCold, siteSigns, touch } from "./gfx/stage";
import { finishMap } from "./maps/finish";
import { Showreel } from "./showreel";
import "./reel.css";
import { deafen, drawUp, dryFire, farStep, heartbeat, hitTick, killThud, land, lastUp, ownStep, reloadWork, roundLive, takeHit, uiTick, chuteOpen, crateOpen, pickUp, plateHit, plateIn, setAloft, stopBed, boltWork, explosion, farShot, ownShot, roundOver, setListener, setMix, snapPast, strike, weatherBed, wireArmed, wireDead, wireOpen, wireSetDown, wireSnip, wireTick, wireWind } from "./sound";
import { tintArms } from "./hands";
import { nadeGeometry, nadeMesh } from "./nades";
import { collideXZ, groundHeight, hasLos, inSite, siteCentroid, sitePads, rayShot, rayWorld, spawnYaw, walkMove } from "./world";
import { createRoyaleView } from "./royaleView";
import { lootNote, paintKit, placeText, royaleClock, royaleTag, stormLine } from "./royaleHud";
import { ACT_SECS, airStep, canHeal, canPlate, dropKit, gunSlot, inReach, isGun, ITEM_NAME, OPEN_REACH, outside, overIsland, PLANE_Y, TAKE_REACH, type Air, type ItemKind, type Kit, type RoyaleSnap } from "./royale";
import { ALL_MAPS, buildMap, isRoyaleMap, MAPS, ROYALE_MAPS, LAYOUT_SPECS, compileLayout, specForMap, type MapId } from "./maps";
import { asLayoutSpec, buildingFloors, buildingHasRoof, buildingInterior, partitionFloors, RAMP_RISE, rampLow, rampRise, type LayoutSpec } from "./maps/layout";
import { botEye, botTargets, createBots, hearShot, despawnBot, HEAD_POP_RATE, hurtBot, popHead, popPawnHead, refillBotPawn, resetBots, restoreHead, restorePawnHead, spawnBot, updateBots, updateGore, type Bot } from "./bots";
import {
  hideDeath,
  hideDeathOverlay,
  hidePodium,
  holdScoreboard,
  paintNetMeter,
  renderScoreboard,
  esc,
  setBigNote,
  setCook,
  setRoundResult,
  setSpec,
  showDeath,
  showPodium,
  showSpawn,
  syncKillFeed,
  tickBanners,
  updateHud,
  updateMatchHud,
  type StormMap,
  setCallout,
  setKillHandler,
} from "./hud";
import {
  activeClouds,
  activeNades,
  applyCloudSnap,
  applyNadeSnap,
  billowClouds,
  dropSmoke,
  fullNades,
  NADE_MAX,
  NADE_ORDER,
  nextHeldNade,
  throwProgress,
  smokeBlocksLos,
  smokeCoverage,
  stunDuration,
  STUN_R,
  throwSmoke,
  updateSmoke,
  type NadeKind,
  type NadePop,
} from "./smoke";
import {
  claimSlot,
  concludeBestPlay,
  combatBodies,
  countLiving,
  createMatch,
  displayName,
  interruptPlant,
  isWireRooted,
  filterDeathSpec,
  livingSeatIds,
  markSeatsFromBodies,
  dropWire,
  restartMatch,
  humanCount,
  humanSlot,
  markDead,
  plantingTeam,
  roundCombatOpen,
  roundFrozen,
  slotById,
  tickMatch,
  recapHoldFromReel,
  trySkipBestPlay,
  vacateSlot,
  waitingForPlayers,
  watchingTeam,
  type Slot,
  type Team,
} from "./match";
import { bindAdmin, rules } from "./admin";
import {
  BUILD_IDS,
  KIT_IDS,
  addOpening,
  applyOrbit,
  blankSpec,
  bumpBuildingStoreys,
  bumpPartitionStoreys,
  bumpRampLow,
  bumpRampRise,
  cameraRay,
  canvasNdc,
  cellKey,
  callName,
  defaultOrbit,
  cloneSpec,
  deleteItems,
  downloadSpec,
  eraseNear,
  ghostSize,
  inSelection,
  isAccessoryTool,
  isOpeningTool,
  isRectTool,
  GRID,
  STAMP,
  snap,
  snapCell,
  itemsInRect,
  allItems,
  ladderPose,
  makePegMesh,
  makeStudioGizmos,
  makeStudioGrid,
  moveItems,
  nearestBuildingWall,
  openingPose,
  orbitDrag,
  panDrag,
  paletteOf,
  pickAtY,
  pickBuildingWall,
  pickResizeHandle,
  pickStudioHit,
  pickWorld,
  place,
  placeBuildingRect,
  playableSpec,
  postDraft,
  rectSurfaceY,
  resizeItem,
  itemBox,
  sameItem,
  saveStored,
  setLotHandle,
  SLAB_Y,
  resizePickY,
  rotateBuilding,
  rotateRamp,
  setAreaName,
  setBuildingInterior,
  setBuildingRoof,
  setRampDir,
  dirFromYaw,
  wallFromClimb,
  snapFloor,
  studioAreaIndex,
  studioBuildingIndex,
  studioPartitionIndex,
  studioRampIndex,
  surfaceAt,
  interiorYAt,
  wallHeightAt,
  wallFootprint,
  toolFromCode,
  toolsFor,
  turnYaw,
  walkKeepsTool,
  zoomOrbit,
  type Handle,
  type PaletteId,
  type StudioItem,
  type ToolId,
} from "./maps/studio";
import {
  activeDoc,
  addDoc,
  addVersion,
  newDocId,
  readBrowserLibrary,
  revertVersion,
  selectDoc,
  seedCatalog,
  writeActive,
  writeBrowserLibrary,
  type StudioLibrary,
} from "./maps/studio-lib";
import { animatePawn, buildPawn, kickPawn, pawnStyle, meshStyle, poseStance, setPawnCloth, setPawnHeldVisible, teamCloth, packLook, MESH_STYLES, parseMeshId } from "./pawn";
import { clearPodium, framePodiumView, mountPodium, podiumCam, podiumLookAt, unframePodiumView } from "./podium";
import { pickBodyVictim, pawnHitMeshes, remoteTargets, meleeTarget, type LiveBody } from "./combat";
import {
  advancePlayT,
  clearTape,
  createTape,
  inSlowWindow,
  killcamWindow,
  killsReached,
  pickMvp,
  playBounds,
  pushFrame,
  pushKill,
  recapWindow,
  reelDrivesBotMeshes,
  reelWallTime,
  reelWorldPawnVisible,
  sampleTape,
  PLAY_RATE,
  watchLabel,
  type KillClip,
  type Pose,
  type TapeFx,
} from "./replay";
import {
  makeKar98,
  makeKar98Scoped,
  makeMosin,
  makeRightArm,
  makeLeftArm,
  poseKnifeRest,
  poseKnifeSlash,
  applyReloadPose,
  poseAmmo,
  poseBolt,
  poseThrow,
  poseArm,
  reloadBoltK,
  rifleWrist,
  poseAdsMask,
  knifeWrist,
  nadeWrist,
  RIFLES,
  isRifleId,
  rifleFromWeapon,
  type RifleId,
  type RifleView,
} from "./weapons";
import {
  GUN_BLURB,
  LOADOUT_IDS,
  PRIMARY_IDS,
  bindKeys,
  botRifle,
  gunName,
  hudWeaponLine,
  loadoutFromPicks,
  parseLoadout,
  type SecondaryId,
} from "./loadout";
import { makeBomb } from "./bomb";
import {
  clearFire,
  consumeFire,
  emptyQueue,
  fireWantsShot,
  pressFire,
  releaseFire,
} from "./fireQueue";
import { accountKey, accountLook, closeLogin, closeRegister, endSession, isAdmin, isRegistered, openLogin, paintIdentity } from "./account";
import { careerBoard, closeStatsPage, loadBoard, loadCareer, openStatsPage, paintStatsChrome, paintStatsPage, statsPageOpen, vsRecord } from "./career";
import { createGameRenderer } from "./gl";
import { refreshLobby, setIdentityHandlers, setJoinHandler, startLobby } from "./lobby";
import { COW_SECS, connectNet, playWsUrl, serverGone, setNetName, setNetSkin, setNetLook, type NetHandle, type Pawn, type Snapshot } from "./net";
import {
  applyMatchSnap,
  buildSnapshot,
  collectInput,
  dropPeer,
  lookbackMs,
  pushPred,
  reconcilePredicted,
  restoreHomeSeats,
  seatPeer,
  statusLine,
  syncClientPawns,
  tickRemote,
  type PredSample,
  type Remote,
} from "./peers";
import { prefs, savePrefs } from "./prefs";
import { bindCrosshairSettings } from "./crosshair";
import { LOOK_GROUPS, LOOK_SLOTS, applyLookChoice, lookBodyCam, lookDetailCam, lookView, randomLook, type LookSlot } from "./look";
import { studioEnvironment } from "./studioLight";
import { clearLookThumbs, lookOptionThumb } from "./look-thumbs";
import { createPawnSteps, stepGain, tickSteps } from "./steps";
import { createViewMotion } from "./viewmotion";
import { createHurtDir, createMarks, whoHit, type Mark, type SeenShot } from "./awareness";
import { shovePawn } from "./pawns/rifleman/motion";
import { createHoldSound, isActivelyCutting, tickHoldSound } from "./holdSound";
import { applyLine, noteHit, noteKill, line, resetStats, swapLines } from "./stats";
import { jumpSpeed, meleeReach, tuning } from "./tuning";
import { makeMelee } from "./knife-variants";
import {
  bindGunPreview,
  renderGunPreview,
  setGunPreviewVisible,
  syncGunPreviews,
  tickGunPreview,
} from "./gunPreview";

const RADIUS = 0.32;
const RELOAD = 1.45;
const MOUSE = 0.0036;
const HP_MAX = 100;
const FRAG_R = 6.5;
meshStyle.current = prefs.meshStyle;

let canvas = document.querySelector<HTMLCanvasElement>("#view")!;
const startEl = document.querySelector<HTMLElement>("#start")!;
const hitmark = document.querySelector<HTMLElement>("#hitmark")!;
const hurtEl = document.querySelector<HTMLElement>("#hurt")!;
const blastEl = document.querySelector<HTMLElement>("#blast")!;
const veilEl = document.querySelector<HTMLElement>("#smoke-veil")!;
const flashVeil = document.querySelector<HTMLElement>("#flash-veil");
const stunVeil = document.querySelector<HTMLElement>("#stun-veil");

startLobby();
const gl = createGameRenderer(canvas);
canvas = gl.canvas;
const renderer = gl.renderer;
renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
renderer.setSize(innerWidth, innerHeight);
renderer.setClearColor(0x0c0e0a, 1);
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 0.98;
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.debug.checkShaderErrors = import.meta.env.DEV; // reading compile logs stalls a map change
initStage(renderer);
setQuality(prefs.quality);

const scene = new THREE.Scene();
let mapId: string = "wharf";
let customSpec: LayoutSpec | null = null;
let lobbyStudioMaps: { id: string; title: string }[] = [];
let world = buildMap(scene, mapId as MapId);

let joinReturn: "lobby" | "play" | "spec" = "lobby";
let joinStep: "team" | "guns" = "team";
let pickedGuns: SecondaryId[] = [];
let pauseOpenedAt = 0;

function calloutAt(x: number, z: number, y = 0) {
  return world.placeName?.(x, z, y) ?? world.title ?? "";
}
const studioGhost = new THREE.Mesh(
  new THREE.BoxGeometry(1, 1, 1),
  new THREE.MeshBasicMaterial({ color: 0xc8c4bc, transparent: true, opacity: 0.38, depthWrite: false }),
);
studioGhost.visible = false;
studioGhost.frustumCulled = false;
scene.add(studioGhost);
const studioPeg = makePegMesh();
scene.add(studioPeg);
const studioSel = new THREE.Mesh(
  new THREE.BoxGeometry(1, 1, 1),
  new THREE.MeshBasicMaterial({ color: 0xe8d9a8, transparent: true, opacity: 0.22, depthWrite: false }),
);
studioSel.visible = false;
studioSel.frustumCulled = false;
scene.add(studioSel);
const studioAim = new THREE.Vector3();
const studio = {
  on: false,
  playing: false,
  spec: blankSpec(),
  tool: "select" as ToolId,
  palette: "hand" as PaletteId,
  lastKit: "crate" as ToolId,
  sels: [] as StudioItem[],
  lib: seedCatalog(readBrowserLibrary(blankSpec()), LAYOUT_SPECS) as StudioLibrary,
  undo: [] as LayoutSpec[],
  redo: [] as LayoutSpec[],
  base: null as LayoutSpec | null,
  bw: STAMP,
  bd: STAMP,
  cam: defaultOrbit(blankSpec().bounds),
  faceYaw: 0,
  mx: innerWidth / 2,
  my: innerHeight / 2,
  painting: false,
  orbiting: false,
  panning: false,
  walk: false,
  drag: null as null | {
    mode: "rect" | "move" | "lot" | "resize" | "marquee" | "peg";
    x0: number;
    z0: number;
    x1: number;
    z1: number;
    y: number;
    handle?: Handle;
    item?: StudioItem;
    ox?: number;
    oz?: number;
  },
  lastCell: "",
};
const lockerPawn = new THREE.Group();
/** The editor has a room of its own, so opening it never touches the map you are playing on. */
const lockerRoom = new THREE.Scene();
lockerRoom.add(lockerPawn);
const locker = {
  on: false,
  onboarding: false,
  dragging: false,
  team: (prefs.team ?? "ember") as "ember" | "stone",
  zoom: 1,
  dist: 0,
  theta: 1.47,
  phi: Math.PI,
  aimY: 1.585,
  fov: 28,
  group: 0,
  slot: "face" as LookSlot,
};
const lockerCam = new THREE.PerspectiveCamera(28, 1, 0.12, 80);
const lockerBodyCam = new THREE.PerspectiveCamera(42, 1, 0.12, 80);
const match = createMatch();
{
  const you = humanSlot(match);
  if (you) you.name = displayName(prefs.name);
  setNetName(prefs.name);
  setNetSkin(prefs.skin);
  setNetLook(accountLook() || packLook(prefs.look));
}
const bots = createBots(scene, world, match);
let playerId = humanSlot(match)?.id ?? 0;
let possessId: number | null = null;
let specId: number | null = null;

function actorId() {
  return possessId ?? playerId;
}
const tape = createTape();
const ghost = makeStandIn();
scene.add(ghost);

function idleNet(): NetHandle {
  return {
    role: "offline",
    status: "offline",
    attempt: 0,
    peerId: null,
    pingMs: 0,
    inKbps: 0,
    snapHz: 0,
    sendInput() {},
    sendSnapshot() {},
    sendEvent() {},
    rejectReason: "",
    onRole() {},
    onStatus() {},
    onInput() {},
    onSnapshot() {},
    onEvent() {},
    onPeerJoin() {},
    onPeerLeave() {},
    onMap() {},
    destroy() {},
  };
}

let net: NetHandle = idleNet();

// ——— Battle royale ———
const royale = createRoyaleView();
scene.add(royale.root);
const onRoyaleMap = () => isRoyaleMap(mapId) && !customSpec;
/** How you are getting down, as far as this browser knows. */
let air: Air = "";
let landedAt = -9;
/** Your kit as of the last snapshot, and which hand is on it. */
let kit: Kit | null = null;
let wasRoyale = false;
let gunHand = 0;
let actFrom = 0;
let actWas: Kit["act"] = "";
let boxesOpen = 0;
let noteUntil = 0;
let storming = false;

/** There are no sides in a battle royale: you are one, and everybody else is the other. */
function takeSides(snap: Snapshot): Snapshot {
  if (!snap.royale) return snap;
  const me = snap.pawns.find((p) => (p.netId ?? 0) === net.peerId)?.id ?? -1;
  const side = (id: number): Team => (id === me ? "ember" : "stone");
  return {
    ...snap,
    pawns: snap.pawns.map((p) => ({ ...p, team: side(p.id) })),
    feed: snap.feed.map((k) => ({ ...k, killerTeam: side(k.killerId), victimTeam: side(k.victimId) })),
  };
}
const handsTied = () => isCow(playerId) || air !== "" || (!!kit && kit.air !== "");
const myKit = () => (kit && lastSnap?.royale ? kit : null);
const near = (q: { x: number; y: number; z: number }, r: number) => inReach({ x: px, y: py, z: pz }, q, r, world.colliders);
function boxInReach() {
  const r = lastSnap?.royale;
  if (!r || !world.loot) return -1;
  const open = new Set(r.opened);
  return world.loot.findIndex((q, i) => !open.has(i) && near(q, OPEN_REACH));
}
function gunInReach(k: Kit) {
  if (!k.guns[0] || !k.guns[1]) return undefined;
  const list = lastSnap?.royale?.items.filter((i) => isGun(i.kind) && gunSlot(k, i.kind) < 0 && near(i, TAKE_REACH)) ?? [];
  return list.sort((a, b) => Math.hypot(a.x - px, a.z - pz) - Math.hypot(b.x - px, b.z - pz))[0];
}

/** Once per snapshot: take the server's word for what you are carrying, and say what changed. */
function readKit(r: RoyaleSnap, me: Pawn) {
  const now = r.kits[me.id];
  if (!now) return;
  const was = kit;
  kit = now;
  if (now.air === "plane") {
    if (air !== "plane" && r.plane) {
      // Board facing the way you are going, looking down at it.
      yaw = Math.atan2(-r.plane.dx, -r.plane.dz);
      pitch = -0.62;
      setRoundResult(null);
    }
    air = "plane";
  } else if (air === "plane") {
    air = now.air;
    [px, py, pz] = [me.x, me.y, me.z];
    vy = -4;
    predHist.length = 0;
  } else if (now.air === "") {
    if (air) landedAt = time;
    air = "";
  } else if (air === "" && time - landedAt > 1) air = now.air;
  else if (now.air === "chute" && air === "fall") air = "chute";

  if (r.opened.length > boxesOpen && boxesOpen >= 0) {
    for (const i of r.opened.slice(boxesOpen)) {
      const b = world.loot?.[i];
      if (b && Math.hypot(b.x - px, b.z - pz) < 40) crateOpen(sound(), b.x, b.z);
    }
  }
  boxesOpen = r.opened.length;
  if (was && me.alive && was.air === now.air && inMatch()) {
    let got = false;
    const more = (kind: ItemKind, n: number) => {
      if (n <= 0) return;
      lootNote(kind, n);
      got = true;
    };
    for (const g of now.guns) if (g && gunSlot(was, g) < 0) more(g, 1);
    if (now.act !== "plate" && was.act !== "plate") more("plate", now.plates - was.plates);
    more("med", now.meds - was.meds);
    more("ammo", now.ammo - was.ammo);
    if (got) pickUp(sound(), now.guns.some((g) => g && gunSlot(was, g) < 0));
    if (now.armour > was.armour) plateIn(sound());
    else if (now.armour < was.armour) {
      plateHit(sound(), now.armour === 0);
      lens.kick = Math.max(lens.kick, 0.4);
    }
  }
  if (now.act !== actWas) {
    actWas = now.act;
    actFrom = time - now.actT;
  }
  // First rifle in an empty hand goes straight up.
  const fresh = now.guns.findIndex((g) => g && (!was || gunSlot(was, g) < 0));
  if (fresh >= 0 && (weapon === "knife" || (weapon === "rifle" && !now.guns.includes(rifleKind)))) holdGun(fresh, now);
  else if (weapon === "rifle" && !now.guns.includes(rifleKind)) {
    const any = now.guns.findIndex((g) => g);
    if (any >= 0) holdGun(any, now);
    else weapon = "knife";
  }
  const slot = gunSlot(now, rifleKind);
  if (slot >= 0) {
    gunHand = slot;
    // Your own shots are counted here first; the server's number lands a moment later.
    if (time - lastFire > 0.4 + net.pingMs / 1000 && reloading <= 0) mag = now.mags[slot]!;
  } else mag = 0;
  if (time - lastThrow > 0.4 + net.pingMs / 1000 && me.nades) nadeBag = { ...me.nades };
  if (nadeBag[nadeKind] <= 0) {
    const any = (["frag", "smoke", "stun", "flash"] as const).find((n) => nadeBag[n] > 0);
    if (any && !throwHeld) {
      nadeKind = any;
      if (isNade(weapon)) weapon = any;
      paintNadeView();
    } else if (isNade(weapon) && throwT <= 0) weapon = now.guns[0] || now.guns[1] ? "rifle" : "knife";
  }
}

function holdGun(slot: number, k: Kit) {
  const g = k.guns[slot];
  if (!g) return;
  if (g !== rifleKind || weapon !== "rifle") reloading = 0;
  weapon = "rifle";
  rifleKind = g;
  gunHand = slot;
  mag = k.mags[slot]!;
}

/** Everything about the mode that is drawn or heard, once a frame. */
function royaleFrame(dt: number) {
  const r = lastSnap?.royale;
  if (!r || !inMatchOrWatching()) {
    if (!wasRoyale) return;
    wasRoyale = false;
    royale.hide();
    paintKit(null, 0, false);
    setAloft(sound(), 0, 0);
    kit = null;
    air = "";
    boxesOpen = -1;
    storming = false;
    weapon = "rifle";
    rifleKind = prefs.loadout.primary;
    mag = magCap();
    nadeBag = { ...NADE_MAX };
    nadeKind = "smoke";
    faceMap = true;
    camera.near = 0.05;
    camera.far = 420;
    camera.updateProjectionMatrix();
    return;
  }
  wasRoyale = true;
  // From up there you can see the horizon, and there is nothing near your nose to clip.
  const high = alive && air !== "";
  if (high !== camera.far > 800 && !onJoinScreen()) {
    camera.near = high ? 0.3 : 0.05;
    camera.far = high ? 950 : 420;
    camera.updateProjectionMatrix();
  }
  const chutes: { id: number; x: number; y: number; z: number; yaw: number }[] = [];
  for (const p of lastSnap!.pawns) {
    if (p.id === playerId && (p.netId ?? 0) === net.peerId) {
      if (alive && air === "chute") chutes.push({ id: p.id, x: px, y: py, z: pz, yaw });
      continue;
    }
    const g = clientPawns.get(p.id);
    const a = r.kits[p.id]?.air ?? "";
    if (!g) continue;
    if (a === "plane") g.visible = false;
    if (a === "chute" && p.alive) chutes.push({ id: p.id, x: g.position.x, y: g.position.y, z: g.position.z, yaw: g.rotation.y });
    if (a === "fall") {
      g.rotation.order = "YXZ";
      g.rotation.x = -1.2;
      g.userData.falling = true;
    } else if (g.userData.falling) {
      g.rotation.x = 0;
      g.userData.falling = false;
    }
  }
  royale.update({ snap: r, seq: snapSeq, world, dt, time, eye: camera.position, chutes });
  storming = alive && !air && r.stage === "live" && outside(r.zone, px, pz);
  paintKit(alive ? kit : (kit ?? dropKit()), weapon === "rifle" ? gunHand : -1, storming);
  const far = r.plane ? Math.hypot(r.plane.x - camera.position.x, PLANE_Y - camera.position.y, r.plane.z - camera.position.z) : 999;
  const wind = !alive ? 0 : air === "fall" ? 1 : air === "chute" ? 0.4 : storming ? 0.55 : 0;
  const quiet = viewingTape() || match.phase === "matchover";
  setAloft(sound(), quiet ? 0 : wind, quiet ? 0 : air === "plane" ? 1 : Math.max(0, 1 - far / 190) * 0.8);
}
const inMatchOrWatching = () => inMatch() || document.body.classList.contains("spectating");

function royaleHud(r: RoyaleSnap) {
  const k = kit;
  let line = "";
  let key: string | undefined;
  let use = 0;
  if (r.stage === "over") line = match.phase === "ending" ? `<span>${esc(match.endText)}</span>` : "";
  else if (alive && k && !viewingTape()) {
    if (air === "plane") {
      if (r.plane && overIsland(r.plane, world.bounds, 12)) [key, line] = ["Space", "<span>Jump</span>"];
      else line = "<span>Look down and pick a place to land</span>";
    } else if (air) line = "<span>Steer with W A S D</span>";
    else if (k.act) {
      use = Math.max(0.03, (time - actFrom) / ACT_SECS[k.act]);
      line = `<span>${k.act === "open" ? "Opening the box" : k.act === "plate" ? "Fitting a plate" : "Bandaging"}</span>`;
    } else if (r.stage !== "wait") {
      const gun = gunInReach(k);
      if (boxInReach() >= 0) [key, line] = ["F", "<span>Hold to open the box</span>"];
      else if (gun) [key, line] = ["F", `<span>Take the ${ITEM_NAME[gun.kind]}</span>`];
      else if (storming) line = stormLine(r);
      else if (canPlate(k) && k.armour === 0) [key, line] = ["X", "<span>Fit a plate</span>"];
      else if (canHeal(k, hp) && hp <= 50) [key, line] = ["Z", "<span>Use a bandage</span>"];
    }
  } else if (!alive && !viewingTape() && k && k.place > r.seats) line = "<span>A game is under way. You are in the next one</span>";
  return { tag: royaleTag(r), clock: royaleClock(r, match.timeLeft), line, key, use, closing: r.stage === "live" && r.zone.closing };
}

function stormMap(r: RoyaleSnap): StormMap {
  const open = new Set(r.opened);
  return {
    zone: r.zone, next: r.zone.next, plane: r.plane, lost: alive && !air && Math.hypot(px - r.zone.next.x, pz - r.zone.next.z) > r.zone.next.r,
    boxes: (world.loot ?? []).filter((b, i) => !open.has(i) && (air !== "" || r.stage === "wait" || Math.hypot(b.x - px, b.z - pz) < 32)),
  };
}
const remotes = new Map<number, Remote>();
const clientPawns = new Map<number, THREE.Group>();
let lastSnap: Snapshot | null = null;
let snapSeq = 0;
let appliedSeq = -1;
const predHist: PredSample[] = [];

let lastBeat = 0;
let refreshServers: () => Promise<void> = refreshLobby;

function bindNet(handle: NetHandle) {
  handle.onSnapshot((snap) => {
    lastSnap = takeSides(snap);
    snapSeq += 1;
    lastBeat = performance.now();
  });
  handle.onMap((info) => {
    if (studio.on || locker.on) return;
    applyServerMap(info.mapId, info.spec);
  });
  handle.onRole((role) => {
    if (role === "client") lastBeat = performance.now();
    if (role === "client" && prefs.team && document.body.classList.contains("started")) {
      handle.sendEvent({ kind: "joinTeam", team: prefs.team, name: prefs.name, skin: prefs.skin, look: accountLook() || packLook(prefs.look) });
    }
    paintJoin();
  });
  handle.onStatus(() => {
    if (handle.status === "rejected" && handle.rejectReason === "register") endSession();
    paintJoin();
  });
}

let joiningName = "";

const REJECTED: Record<string, string> = {
  banned: "You are banned from this server.",
  setup: "This server is not set up right. Its owner can see why in the log.",
};

function joinPanel() {
  return document.querySelector<HTMLElement>("#join-team");
}

function inServerSession() {
  return document.body.classList.contains("joined") || net.status !== "offline";
}

/** Nobody has picked a server, a side or an editor: the menus are up. */
function atHome() {
  const c = document.body.classList;
  return !c.contains("started") && !c.contains("joined") && !c.contains("choosing") && !c.contains("spectating") && !studio.on && !locker.on && !c.contains("settings");
}

function openShowreel() {
  if (!atHome()) return;
  sound();
  showreel.play();
  startWeather();
}

function hearing() {
  return inMatch() || showreel.mode === "reel";
}

function onJoinScreen() {
  return (
    document.body.classList.contains("choosing") ||
    (document.body.classList.contains("joined") &&
      !document.body.classList.contains("started") &&
      !document.body.classList.contains("spectating"))
  );
}

function hideJoinTeam() {
  const panel = joinPanel();
  if (panel) {
    panel.hidden = true;
    panel.classList.remove("pick", "loadout");
  }
  const pick = document.querySelector<HTMLElement>("#join-team-pick");
  if (pick) pick.hidden = true;
  const guns = document.querySelector<HTMLElement>("#join-loadout");
  if (guns) guns.hidden = true;
  const specBtn = document.querySelector<HTMLButtonElement>("#join-spec");
  if (specBtn) specBtn.hidden = true;
  document.body.classList.remove("choosing");
  setGunPreviewVisible(false);
  const list = document.querySelector<HTMLElement>("#server-list");
  const showList = !document.body.classList.contains("joined");
  if (list && showList) list.hidden = false;
  const table = document.querySelector<HTMLElement>(".server-table");
  if (table && showList) table.hidden = false;
}

function awaitingTeamPick() {
  return (
    net.role === "client" &&
    !document.body.classList.contains("started") &&
    !document.body.classList.contains("spectating")
  );
}

function joinLook() {
  return accountLook() || packLook(prefs.look);
}

function sendJoinTeam(team: Team) {
  prefs.team = team;
  savePrefs();
  if (net.role === "client") {
    net.sendEvent({
      kind: "joinTeam",
      team,
      name: prefs.name,
      skin: prefs.skin,
      look: joinLook(),
    });
  }
  paintTeamPick();
}

function joinGame(name?: string) {
  if (!isRegistered()) {
    openLogin();
    return;
  }
  if (net.status === "connecting") {
    paintJoin();
    return;
  }
  if (net.role === "client") {
    if (document.body.classList.contains("started")) enterPlay();
    else openChooseTeam("lobby");
    return;
  }
  if (name) joiningName = name;
  lastBeat = performance.now();
  joinReturn = "lobby";
  joinStep = "team";
  net.destroy();
  net = connectNet(playWsUrl());
  bindNet(net);
  document.body.classList.add("joined", "choosing");
  paintLoadout();
  paintJoin();
}

/** The next living snapshot should turn you toward the map, not the wall behind the dock. */
let faceMap = false;

function startWeather() {
  const m = currentMood();
  weatherBed(sound(), m?.weather === "rain" ? "rain" : m?.weather === "blizzard" ? "night" : m && m.snow > 0 ? "open" : "stone");
}

function enterPlay() {
  lastBeat = lastBeat || performance.now();
  rifleKind = prefs.loadout.primary;
  weapon = "rifle";
  joinReturn = "play";
  joinStep = "team";
  pickedGuns = [];
  if (!document.body.classList.contains("started")) faceMap = true;
  document.body.classList.add("started", "joined");
  document.body.classList.remove("choosing", "spectating", "paused");
  hideJoinTeam();
  closePause();
  startWeather();
  camera.near = 0.05;
  camera.far = 420;
  camera.fov = 90;
  camera.updateProjectionMatrix();
  requestAnimationFrame(() => lock());
}

function enterSpectate() {
  lastBeat = lastBeat || performance.now();
  joinReturn = "spec";
  if (net.role === "client") net.sendEvent({ kind: "spectate" });
  document.body.classList.add("joined", "spectating");
  document.body.classList.remove("choosing", "started", "paused", "playing");
  hideJoinTeam();
  closePause();
  // Start on a rooftop corner looking in, not over the edge of the set.
  const { minX, maxX, minZ, maxZ } = world.bounds;
  specFly.x = minX + (maxX - minX) * 0.14;
  specFly.y = 8.5;
  specFly.z = minZ + (maxZ - minZ) * 0.16;
  yaw = Math.atan2(-((minX + maxX) / 2 - specFly.x), -((minZ + maxZ) / 2 - specFly.z));
  pitch = -0.17;
  camera.near = 0.05;
  camera.far = 400;
  lock();
}

function closePause() {
  document.body.classList.remove("paused");
  const el = document.querySelector<HTMLElement>("#pause");
  if (el) el.hidden = true;
}

function openPause() {
  if (studio.on || locker.on || studio.playing) return;
  if (!document.body.classList.contains("joined") && net.status === "offline") return;
  document.body.classList.add("paused", "joined");
  document.body.classList.remove("choosing", "playing");
  hideJoinTeam();
  const el = document.querySelector<HTMLElement>("#pause");
  if (el) el.hidden = false;
  const gunsBtn = document.querySelector<HTMLButtonElement>("#pause-guns");
  if (gunsBtn) {
    gunsBtn.hidden =
      document.body.classList.contains("spectating") || !document.body.classList.contains("started");
  }
  pauseOpenedAt = performance.now();
  aim.drop();
  document.exitPointerLock();
}

function beginGunStep() {
  joinStep = "guns";
  pickedGuns = [];
  paintLoadout();
  paintJoin();
}

function openChooseTeam(from: "lobby" | "play" | "spec" = "lobby") {
  joinReturn = from;
  joinStep = "team";
  pickedGuns = [];
  document.body.classList.add("joined", "choosing");
  document.body.classList.remove("paused", "started", "spectating", "playing");
  closePause();
  paintLoadout();
  paintJoin();
  document.exitPointerLock();
}

function openChooseGuns(from: "lobby" | "play" | "spec" = "play") {
  joinReturn = from;
  document.body.classList.add("joined", "choosing");
  document.body.classList.remove("paused", "started", "spectating", "playing");
  closePause();
  beginGunStep();
  document.exitPointerLock();
}

function leavePauseToGame() {
  closePause();
  if (joinReturn === "spec" || document.body.classList.contains("spectating")) enterSpectate();
  else if (joinReturn === "play" || document.body.classList.contains("started")) enterPlay();
  else openChooseTeam(joinReturn);
}

function leaveToLobby() {
  if (studio.on) {
    studio.on = false;
    studio.walk = false;
    studio.drag = null;
    studio.painting = false;
    studio.orbiting = false;
    studio.panning = false;
    studioGhost.visible = false;
    document.body.classList.remove("studio", "studio-nav", "studio-walk", "studio-hand", "studio-grab", "locker", "locker-drag", "onboarding");
    locker.on = false;
    locker.onboarding = false;
  }
  net.destroy();
  net = idleNet();
  bindNet(net);
  lastSnap = null;
  lastBeat = 0;
  predHist.length = 0;
  joiningName = "";
  hideJoinTeam();
  studio.playing = false;
  stopReel();
  if (killCam) stopKillCam();
  freeLook = false;
  joinReturn = "lobby";
  joinStep = "team";
  pickedGuns = [];
  closePause();
  aim.drop();
  setGunPreviewVisible(false);
  document.body.classList.remove(
    "started",
    "playing",
    "admin",
    "settings",
    "dead",
    "ads",
    "bestplay",
    "podium",
    "studio-play",
    "killcam",
    "joined",
    "choosing",
    "spectating",
    "paused",
    "orbiting",
  );
  document.exitPointerLock();
  paintJoin();
  void refreshServers();
}

function paintJoin() {
  const el = document.querySelector<HTMLElement>("#join-status");
  const list = document.querySelector<HTMLElement>("#server-list");
  const pick = document.querySelector<HTMLElement>("#join-team-pick");
  const panel = joinPanel();
  const specBtn = document.querySelector<HTMLButtonElement>("#join-spec");
  const who = joiningName || "the game";
  const whoEl = document.querySelector("#join-who");
  if (whoEl) whoEl.textContent = who;
  if (el) {
    el.classList.remove("busy", "ok");
    if (net.status === "connecting") {
      const tryN = net.attempt > 1 ? ` · try ${net.attempt}` : "";
      el.textContent = `Connecting to ${who}${tryN}`;
      el.classList.add("busy");
      el.hidden = false;
    } else if (net.status === "rejected") {
      el.textContent = REJECTED[net.rejectReason] ?? "You are signed out. Log in to join.";
      el.hidden = false;
    } else {
      el.textContent = "";
      el.hidden = true;
    }
  }
  const connecting = net.status === "connecting";
  const rejected = net.status === "rejected";
  const menuUp =
    document.body.classList.contains("paused") || document.body.classList.contains("settings");
  const picking =
    !menuUp && (document.body.classList.contains("choosing") || awaitingTeamPick());
  if (picking) document.body.classList.add("choosing", "joined");
  const ready = net.role === "client" && !connecting;
  const royal = onRoyaleMap() && ready;
  const gunStep = picking && joinStep === "guns" && !royal;
  const teamStep = picking && !gunStep;
  const drop = document.querySelector<HTMLElement>("#join-royale");
  if (drop) drop.hidden = !(teamStep && royal);
  const hideList = connecting || picking || rejected || document.body.classList.contains("joined");
  if (list) list.hidden = hideList;
  const table = document.querySelector<HTMLElement>(".server-table");
  if (table) table.hidden = hideList;
  if (pick) pick.hidden = !teamStep || royal;
  const guns = document.querySelector<HTMLElement>("#join-loadout");
  if (guns) guns.hidden = !gunStep;
  if (specBtn) {
    specBtn.hidden = !teamStep;
    specBtn.disabled = !ready;
  }
  if (pick) {
    pick.querySelectorAll("button").forEach((b) => {
      (b as HTMLButtonElement).disabled = !ready;
    });
  }
  if (panel) {
    panel.hidden = menuUp || (!picking && !connecting && !rejected);
    panel.classList.toggle("pick", !royal && (teamStep || (picking && connecting)));
    panel.classList.toggle("royale", royal && teamStep);
    panel.classList.toggle("loadout", gunStep);
  }
  setGunPreviewVisible(!!gunStep);
  const ask = document.querySelector<HTMLElement>("#join-team .join-ask");
  if (ask) {
    ask.textContent = net.status === "rejected" ? "Could not join" : !ready ? "Connecting" : gunStep ? "Select two weapons" : "Pick a side";
  }
  if (!list) return;
  for (const row of list.querySelectorAll<HTMLButtonElement>(".server-row")) {
    row.classList.toggle("busy", connecting);
    row.disabled = connecting || row.dataset.offline === "1";
  }
}

addEventListener("pagehide", () => net.destroy());

const bestplayKicker = document.querySelector("#bestplay-kicker")!;
const bestplayName = document.querySelector("#bestplay-name")!;
const bestplayStat = document.querySelector("#bestplay-stat")!;
const bestplayKill = document.querySelector("#bestplay-kill")!;
const bestplayPace = document.querySelector("#bestplay-pace")!;

type Reel = {
  mvpId: number;
  clips: KillClip[];
  playT: number;
  endT: number;
  shown: number;
  recap: boolean;
  skipAt: number;
};
let reel: Reel | null = null;
let reelPlayed = false;
let lastRecord = -1;
let killCam: { killerId: number; playT: number; endT: number } | null = null;
let freeLook = false;
const specFly = { x: 0, y: 8, z: 0 };
let viewFx: TapeFx = { nades: [], clouds: [] };

function viewingTape() {
  return reel !== null || killCam !== null;
}
let seenPhase = match.phase;
let cowUntil = 0;
let cowId: number | null = null;
const cowMeshes = new Map<number, THREE.Group>();
const cowed = new Set<number>();
let podiumOn = false;

function isCow(id: number) {
  return cowed.has(id) || (cowId === id && time < cowUntil);
}

function hideCowPawn(id: number, hide: boolean) {
  if (net.role !== "client") {
    const b = bots.find((x) => x.id === id);
    if (b && b.hp > 0) b.root.visible = !hide;
    const r = [...remotes.values()].find((x) => x.slotId === id || x.homeId === id);
    if (r) r.root.visible = !hide;
  }
  const g = clientPawns.get(id);
  if (g) g.visible = !hide;
}

function ensureCowMesh(id: number) {
  if (cowMeshes.has(id)) return;
  const mesh = makeCowMesh();
  scene.add(mesh);
  cowMeshes.set(id, mesh);
  hideCowPawn(id, true);
}

function dropCowMesh(id: number, blast: boolean) {
  const mesh = cowMeshes.get(id);
  if (!mesh) return;
  if (blast) playBlast(mesh.position.x, mesh.position.y, mesh.position.z);
  scene.remove(mesh);
  cowMeshes.delete(id);
  hideCowPawn(id, false);
}

function clearCow() {
  cowUntil = 0;
  cowId = null;
  cowed.clear();
  for (const id of [...cowMeshes.keys()]) dropCowMesh(id, false);
  if (net.role !== "client") {
    for (const b of bots) if (b.hp > 0) b.root.visible = true;
    for (const r of remotes.values()) r.root.visible = true;
  }
}

function refreshCows() {
  const want = new Set<number>();
  if (cowId != null && time < cowUntil) want.add(cowId);
  if (lastSnap) {
    for (const p of lastSnap.pawns) {
      if (p.cow && p.alive) want.add(p.id);
    }
  }
  cowed.clear();
  for (const id of want) cowed.add(id);
  for (const id of [...cowMeshes.keys()]) {
    if (!want.has(id)) dropCowMesh(id, true);
  }
  for (const id of want) ensureCowMesh(id);
}

function makeCowMesh() {
  const g = new THREE.Group();
  const hide = new THREE.MeshStandardMaterial({ color: 0x3a2210, roughness: 0.9 });
  const fire = new THREE.MeshStandardMaterial({ color: 0xff6a18, emissive: 0xff5010, emissiveIntensity: 1.4, roughness: 0.5 });
  const box = (x: number, y: number, z: number, sx: number, sy: number, sz: number, mat: THREE.Material) => {
    const m = new THREE.Mesh(new THREE.BoxGeometry(sx, sy, sz), mat);
    m.position.set(x, y, z);
    g.add(m);
  };
  box(0, 0.55, 0, 0.55, 0.42, 0.9, hide);
  box(0, 0.72, 0.52, 0.28, 0.28, 0.28, hide);
  box(0.18, 0.88, 0.55, 0.06, 0.16, 0.06, hide);
  box(-0.18, 0.88, 0.55, 0.06, 0.16, 0.06, hide);
  box(0.18, 0.18, 0.28, 0.1, 0.36, 0.1, hide);
  box(-0.18, 0.18, 0.28, 0.1, 0.36, 0.1, hide);
  box(0.18, 0.18, -0.28, 0.1, 0.36, 0.1, hide);
  box(-0.18, 0.18, -0.28, 0.1, 0.36, 0.1, hide);
  box(0, 0.62, -0.52, 0.08, 0.08, 0.22, hide);
  const flame = new THREE.Mesh(new THREE.SphereGeometry(0.22, 8, 8), fire);
  flame.position.set(0, 0.7, 0);
  g.add(flame);
  const light = new THREE.PointLight(0xff6a18, 8, 8);
  light.position.set(0, 1.1, 0);
  g.add(light);
  return g;
}

function applyCow(slot: Slot) {
  cowId = slot.id;
  cowUntil = time + COW_SECS;
  ensureCowMesh(slot.id);
  cowed.add(slot.id);
}

function explodeCow() {
  const id = cowId;
  let x = px;
  let y = py;
  let z = pz;
  const b = bots.find((t) => t.id === id);
  const r = [...remotes.values()].find((t) => t.slotId === id);
  const p = lastSnap?.pawns.find((t) => t.id === id);
  if (b) {
    x = b.x;
    y = b.y;
    z = b.z;
  } else if (r) {
    x = r.x;
    y = r.y;
    z = r.z;
  } else if (p) {
    x = p.x;
    y = p.y;
    z = p.z;
  }
  playBlast(x, y, z);
  if (net.role !== "client") {
    if (id === playerId || id === possessId) hurtPlayer(400, "a flaming cow", undefined, true);
    else if (b && hurtBot(b, 400, time)) markDead(match, b.id, b.x, b.y, b.z);
    else if (r) {
      r.hp = 0;
      r.alive = false;
      markDead(match, r.slotId, r.x, r.y, r.z);
    }
  }
  cowUntil = 0;
  cowId = null;
  if (id != null) dropCowMesh(id, false);
}

function restartRoom() {
  hidePodium();
  clearPodium(scene);
  podiumOn = false;
  clearCow();
  resetStats();
  kills = 0;
  deaths = 0;
  restartMatch(match, world.plantSpawns[2]!);
  roundSpawn();
}

function paintMapPick() {
  const key = document.querySelector(".map-key");
  if (key && world.sites[0] && world.sites[1]) {
    key.textContent = `you · ember · stone · A / B`;
  }
  const mapTitle = document.querySelector(".map-head span");
  if (mapTitle && world.title) mapTitle.textContent = world.title;
  document.querySelectorAll("#map-pick button").forEach((b) => {
    b.classList.toggle("on", (b as HTMLButtonElement).dataset.id === mapId);
  });
  fillAdminMaps();
  paintTeamPick();
}

function fillAdminMaps() {
  const sel = document.querySelector<HTMLSelectElement>("#admin-map");
  if (!sel || sel === document.activeElement) return;
  const cur = sel.value;
  sel.replaceChildren();
  const stock = document.createElement("optgroup");
  stock.label = "Rotation";
  for (const m of MAPS) {
    const o = document.createElement("option");
    o.value = m.id;
    o.textContent = m.title;
    stock.append(o);
  }
  sel.append(stock);
  const last = document.createElement("optgroup");
  last.label = "Battle royale";
  for (const m of ROYALE_MAPS) {
    const o = document.createElement("option");
    o.value = m.id;
    o.textContent = m.title;
    last.append(o);
  }
  sel.append(last);
  const mine = document.createElement("optgroup");
  mine.label = "Studio";
  const seen = new Set<string>();
  for (const d of studio.lib.docs) {
    const o = document.createElement("option");
    o.value = `studio:${d.id}`;
    o.textContent = MAPS.some((m) => m.id === d.id) ? `${d.title} · studio` : d.title || "Untitled";
    mine.append(o);
    seen.add(d.id);
  }
  for (const d of lobbyStudioMaps) {
    if (seen.has(d.id)) continue;
    const o = document.createElement("option");
    o.value = `studio:${d.id}`;
    o.textContent = d.title || d.id;
    mine.append(o);
  }
  if (mine.childElementCount) sel.append(mine);
  const want = customSpec ? `studio:${customSpec.id}` : mapId;
  if ([...sel.options].some((o) => o.value === want)) sel.value = want;
  else if ([...sel.options].some((o) => o.value === cur)) sel.value = cur;
}

function paintTeamPick() {
  queueMicrotask(() => tintArms(teamCloth(slotById(match, playerId)?.team ?? prefs.team ?? "ember")));
  let team: Team = prefs.team ?? "ember";
  if (net.role === "client") {
    const me =
      lastSnap && net.peerId != null
        ? lastSnap.pawns.find((p) => (p.netId ?? 0) === net.peerId)
        : undefined;
    team = prefs.team ?? me?.team ?? "ember";
  } else {
    team = slotById(match, playerId)?.team ?? prefs.team ?? "ember";
  }
  document.querySelectorAll("#join-team-pick button, #set-team button").forEach((b) => {
    b.classList.toggle("on", (b as HTMLButtonElement).dataset.team === team);
  });
}

function pickTeam(team: Team) {
  sendJoinTeam(team);
  if (onJoinScreen() || (document.body.classList.contains("joined") && !document.body.classList.contains("started") && !document.body.classList.contains("spectating"))) {
    beginGunStep();
  }
}

function gunPane(kind: "sight" | "inspect", id: SecondaryId) {
  const pane = document.createElement("span");
  pane.className = "gun-pane";
  const label = document.createElement("span");
  label.className = "gun-pane-label";
  label.textContent = kind === "inspect" ? "Gun" : id !== "knife" && isRifleId(id) && RIFLES[id].glass ? "Scope" : "Sights";
  const stage = document.createElement("span");
  stage.className = "gun-pane-stage";
  const canvas = document.createElement("canvas");
  canvas.dataset.preview = kind;
  stage.append(canvas);
  if (kind === "sight" && id !== "knife" && isRifleId(id) && RIFLES[id].glass) {
    const glass = document.createElement("div");
    glass.className = "gp-glass";
    glass.setAttribute("aria-hidden", "true");
    glass.innerHTML =
      '<div class="gp-shade"></div><div class="gp-ring"></div><div class="gp-reticle"><span class="gp-bar gp-bar-s"></span><span class="gp-bar gp-bar-l"></span><span class="gp-bar gp-bar-r"></span></div>';
    stage.append(glass);
  }
  pane.append(label, stage);
  return pane;
}

function fillGunRow(sel: string, ids: SecondaryId[], selected: readonly SecondaryId[], pick: (id: SecondaryId) => void) {
  const root = document.querySelector(sel);
  if (!root) return;
  root.replaceChildren();
  for (const id of ids) {
    const b = document.createElement("button");
    b.type = "button";
    b.className = "gun-card";
    b.dataset.gun = id;
    const on = selected.includes(id);
    b.classList.toggle("on", on);
    b.setAttribute("aria-pressed", on ? "true" : "false");
    const head = document.createElement("span");
    head.className = "gun-card-head";
    const name = document.createElement("span");
    name.className = "gun-name";
    name.textContent = gunName(id);
    head.append(name);
    if (on) {
      const tag = document.createElement("span");
      tag.className = "gun-selected";
      tag.textContent = "Selected";
      head.append(tag);
    }
    const blurb = document.createElement("span");
    blurb.className = "gun-blurb";
    blurb.textContent = GUN_BLURB[id];
    const views = document.createElement("span");
    views.className = id === "knife" ? "gun-views solo" : "gun-views";
    if (id !== "knife") views.append(gunPane("sight", id));
    views.append(gunPane("inspect", id));
    b.append(head, blurb, views);
    b.addEventListener("click", (e) => {
      e.stopPropagation();
      pick(id);
    });
    root.append(b);
  }
}

function toggleGunPick(id: SecondaryId) {
  if (pickedGuns.includes(id)) pickedGuns = pickedGuns.filter((g) => g !== id);
  else if (pickedGuns.length < 2) pickedGuns = [...pickedGuns, id];
  else return;
  paintLoadout();
  tryEnterFromLoadout();
}

function tryEnterFromLoadout() {
  const packed = loadoutFromPicks(pickedGuns);
  if (!packed) return;
  prefs.loadout = packed;
  savePrefs();
  enterPlay();
}

function paintLoadout() {
  const hint = document.querySelector("#loadout-hint");
  if (hint) {
    hint.textContent =
      pickedGuns.length >= 2
        ? "Deploying"
        : pickedGuns.length === 1
          ? "Select one more"
          : "Select two weapons";
  }
  fillGunRow("#loadout-picks", LOADOUT_IDS, pickedGuns, toggleGunPick);
  syncGunPreviews(document.querySelector("#join-loadout"));
}

function switchLocalTeam(team: Team) {
  const you = slotById(match, playerId);
  if (!you || you.team === team) {
    paintTeamPick();
    return;
  }
  const oldId = you.id;
  const oldName = you.name;
  vacateSlot(match, you);
  bots.push(spawnBot(scene, world, match, you));
  const seat = claimSlot(match, team, displayName(prefs.name));
  if (!seat) {
    despawnBot(scene, bots, oldId);
    you.kind = "human";
    you.name = oldName;
    you.occupant = undefined;
    paintTeamPick();
    return;
  }
  swapLines(oldId, seat.id);
  despawnBot(scene, bots, seat.id);
  playerId = seat.id;
  const gfig = buildPawn(ghost, team, playerId, prefs.look);
  ghost.userData.body = gfig.body;
  ghost.userData.cloth = gfig.cloth;
  roundSpawn();
  paintTeamPick();
}

function loadMap(id: string, force = false, spec?: LayoutSpec | null) {
  const parsed = spec ? asLayoutSpec(spec) : null;
  if (!force && id === mapId && !parsed && !customSpec && net.role !== "client") {
    paintMapPick();
    return;
  }
  if (parsed) {
    const play = playableSpec(parsed);
    mapId = play.id || id;
    customSpec = play;
    clearCow();
    if (net.role !== "client") {
      for (const b of [...bots]) despawnBot(scene, bots, b.id);
    }
    wipeMapMeshes();
    world = compileLayout(scene, play);
    finishMap(scene, world, play.theme);
    afterMapLoad();
    if (net.role === "client") {
      for (const b of bots) b.root.visible = false;
      paintMapPick();
      return;
    }
    bots.push(...createBots(scene, world, match));
    restartRoom();
    paintMapPick();
    return;
  }
  if (!ALL_MAPS.some((m) => m.id === id)) {
    paintMapPick();
    return;
  }
  customSpec = null;
  mapId = id;
  clearCow();
  if (net.role !== "client") {
    for (const b of [...bots]) despawnBot(scene, bots, b.id);
  }
  wipeMapMeshes();
  world = buildMap(scene, id as MapId);
  afterMapLoad();
  if (net.role === "client") {
    for (const b of bots) b.root.visible = false;
    paintMapPick();
    return;
  }
  bots.push(...createBots(scene, world, match));
  restartRoom();
  paintMapPick();
}

function applyServerMap(id: string, spec?: LayoutSpec) {
  const parsed = spec ? asLayoutSpec(spec) : null;
  if (parsed) loadMap(id, true, parsed);
  else if (id !== mapId || customSpec) loadMap(id, true);
  const at = document.querySelector("#royale-map");
  if (at && onRoyaleMap()) at.textContent = world.title ?? "";
  paintJoin();
}

function wipeMapMeshes() {
  const keep = new Set<THREE.Object3D>([
    camera,
    royale.root,
    ghost,
    wirePack,
    studioGhost,
    studioSel,
    studioPeg,
    ...[...remotes.values()].map((r) => r.root),
    ...clientPawns.values(),
  ]);
  for (const c of [...scene.children]) {
    if (!keep.has(c)) scene.remove(c);
  }
  fx.clear();
}

function afterMapLoad() {
  if (!studioGhost.parent) scene.add(studioGhost);
  if (!studioSel.parent) scene.add(studioSel);
  if (!studioPeg.parent) scene.add(studioPeg);
  for (const r of remotes.values()) {
    if (!r.root.parent) scene.add(r.root);
    r.root.visible = true;
  }
  for (const g of clientPawns.values()) {
    if (!g.parent) scene.add(g);
    g.visible = true;
  }
  lightViewmodels();
}

function specForStudioId(id: string): LayoutSpec | null {
  const doc = studio.lib.docs.find((d) => d.id === id);
  return doc ? cloneSpec(doc.spec) : specForMap(id) ?? null;
}

async function fetchStudioSpec(id: string): Promise<LayoutSpec | null> {
  const local = specForStudioId(id);
  if (local) return local;
  try {
    const res = await fetch(`/api/studio-maps/${encodeURIComponent(id)}`);
    if (!res.ok) return null;
    return asLayoutSpec(await res.json());
  } catch {
    return null;
  }
}

async function refreshLobbyStudioMaps() {
  try {
    const res = await fetch("/api/studio-maps");
    if (!res.ok) return;
    const list = (await res.json()) as { id: string; title: string }[];
    if (Array.isArray(list)) {
      lobbyStudioMaps = list.filter((d) => d?.id);
      fillAdminMaps();
    }
  } catch {
    /* lobby optional */
  }
}

async function postStudioMap(spec: LayoutSpec) {
  try {
    const res = await fetch("/api/studio-maps", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(spec),
    });
    if (!res.ok) return;
    if (!lobbyStudioMaps.some((d) => d.id === spec.id)) {
      lobbyStudioMaps = [...lobbyStudioMaps, { id: spec.id, title: spec.title || spec.id }];
      fillAdminMaps();
    }
  } catch {
    /* lobby optional */
  }
}

async function sendAdminMap(value: string) {
  if (value.startsWith("studio:")) {
    const id = value.slice("studio:".length);
    const spec = await fetchStudioSpec(id);
    if (!spec) return;
    const play = playableSpec(spec);
    await postStudioMap(play);
    net.sendEvent({ kind: "changeMap", mapId: play.id, spec: play });
    return;
  }
  net.sendEvent({ kind: "changeMap", mapId: value });
}

async function sendStudioToServer() {
  persistSpec(studio.spec, true);
  const play = playableSpec(studio.spec);
  const status = document.querySelector("#studio-status");
  if (net.role !== "client") {
    if (status) status.textContent = "join a server, then Server";
    return;
  }
  if (!isAdmin()) {
    if (status) status.textContent = "only an admin can change the server's map";
    return;
  }
  await postStudioMap(play);
  net.sendEvent({ kind: "changeMap", mapId: play.id, spec: play });
  if (status) status.textContent = `sent ${play.title} to server`;
}

function persistSpec(spec: LayoutSpec, checkpoint = false) {
  studio.spec = spec;
  studio.lib = checkpoint ? addVersion(studio.lib, spec) : writeActive(studio.lib, spec);
  writeBrowserLibrary(studio.lib);
  saveStored(spec);
}

function studioCallName() {
  const el = document.querySelector<HTMLInputElement>("#studio-area-name");
  return callName(el?.value ?? "");
}

function studioRecord() {
  studio.undo.push(cloneSpec(studio.spec));
  if (studio.undo.length > 80) studio.undo.shift();
  studio.redo = [];
}

function studioApply(next: LayoutSpec, opts?: { record?: boolean; checkpoint?: boolean; sels?: StudioItem[] }) {
  if (next === studio.spec) return false;
  if (opts?.record !== false) studioRecord();
  persistSpec(next, opts?.checkpoint);
  if (opts?.sels) studio.sels = opts.sels;
  rebuildStudio();
  paintStudio();
  return true;
}

function studioUndo() {
  const prev = studio.undo.pop();
  if (!prev) return;
  studio.redo.push(cloneSpec(studio.spec));
  persistSpec(prev);
  studio.sels = [];
  rebuildStudio();
  paintStudio();
}

function studioRedo() {
  const next = studio.redo.pop();
  if (!next) return;
  studio.undo.push(cloneSpec(studio.spec));
  persistSpec(next);
  studio.sels = [];
  rebuildStudio();
  paintStudio();
}

function studioSave() {
  persistSpec(studio.spec, true);
  paintStudio();
  const status = document.querySelector("#studio-status");
  if (status) status.textContent = `saved ${studio.spec.title}`;
}

function studioNewMap() {
  persistSpec(studio.spec, true);
  const spec = blankSpec();
  spec.title = "Untitled";
  spec.id = newDocId(spec.title);
  studio.lib = addDoc(studio.lib, spec);
  studio.spec = spec;
  studio.sels = [];
  studio.undo = [];
  studio.redo = [];
  studio.cam = defaultOrbit(spec.bounds);
  writeBrowserLibrary(studio.lib);
  saveStored(spec);
  rebuildStudio();
  paintStudio();
}

function studioSwitchMap(id: string) {
  persistSpec(studio.spec, true);
  const nextLib = selectDoc(studio.lib, id);
  const doc = nextLib ? activeDoc(nextLib) : null;
  if (!nextLib || !doc) return;
  studio.lib = nextLib;
  studio.spec = cloneSpec(doc.spec);
  studio.sels = [];
  studio.undo = [];
  studio.redo = [];
  studio.cam = defaultOrbit(studio.spec.bounds);
  writeBrowserLibrary(studio.lib);
  saveStored(studio.spec);
  rebuildStudio();
  paintStudio();
}

function studioRevert(index: number) {
  const hit = revertVersion(studio.lib, index);
  if (!hit) return;
  studioRecord();
  studio.lib = hit.lib;
  studio.spec = hit.spec;
  studio.sels = [];
  writeBrowserLibrary(studio.lib);
  saveStored(studio.spec);
  rebuildStudio();
  paintStudio();
}

function fillStudioLists() {
  const maps = document.querySelector<HTMLSelectElement>("#studio-map");
  const vers = document.querySelector<HTMLSelectElement>("#studio-versions");
  if (maps && maps !== document.activeElement) {
    maps.replaceChildren();
    for (const d of studio.lib.docs) {
      const o = document.createElement("option");
      o.value = d.id;
      o.textContent = d.title || "Untitled";
      if (d.id === studio.lib.activeId) o.selected = true;
      maps.append(o);
    }
  }
  if (vers && vers !== document.activeElement) {
    vers.replaceChildren();
    const doc = activeDoc(studio.lib);
    const ph = document.createElement("option");
    ph.value = "";
    ph.textContent = doc?.versions.length ? "Versions" : "No versions";
    vers.append(ph);
    (doc?.versions ?? []).forEach((v, i) => {
      const o = document.createElement("option");
      o.value = String(i);
      o.textContent = `v${(doc?.versions.length ?? 0) - i} · ${new Date(v.at).toLocaleTimeString()}`;
      vers.append(o);
    });
  }
  fillAdminMaps();
}

function setStudioTool(id: ToolId) {
  studio.tool = id;
  studio.palette = paletteOf(id);
  if (isAccessoryTool(id)) studio.lastKit = id;
  if (studio.walk && !walkKeepsTool(id)) leaveWalk();
  paintStudio();
}

function paintStudio() {
  document.body.classList.toggle("studio", studio.on);
  document.body.classList.toggle("studio-walk", studio.on && studio.walk);
  document.body.classList.toggle("studio-hand", studio.on && studio.tool === "select" && !studio.walk);
  document.body.classList.toggle("studio-grab", studio.on && studio.tool === "select" && (studio.drag?.mode === "move" || studio.drag?.mode === "resize"));
  document.body.classList.toggle("studio-peg", studio.on && studio.drag?.mode === "peg");
  document.body.classList.toggle("studio-pan", studio.on && studio.panning);
  document.querySelector("#studio-pal-hand")?.classList.toggle("on", studio.palette === "hand");
  document.querySelector("#studio-pal-build")?.classList.toggle("on", studio.palette === "build");
  document.querySelector("#studio-pal-kit")?.classList.toggle("on", studio.palette === "kit");
  const tools = document.querySelector("#studio-tools")!;
  tools.replaceChildren();
  for (const t of toolsFor(studio.palette)) {
    const b = document.createElement("button");
    b.type = "button";
    b.dataset.tool = t.id;
    b.textContent = `${t.key} ${t.label}`;
    b.classList.toggle("on", t.id === studio.tool);
    b.addEventListener("click", (e) => {
      e.stopPropagation();
      setStudioTool(t.id);
    });
    tools.append(b);
  }
  const walkBtn = document.querySelector("#studio-walk");
  if (walkBtn) {
    walkBtn.classList.toggle("on", studio.walk);
    walkBtn.textContent = studio.walk ? "Orbit" : "Walk";
  }
  const del = document.querySelector<HTMLButtonElement>("#studio-delete");
  if (del) del.disabled = studio.sels.length === 0;
  const undoBtn = document.querySelector<HTMLButtonElement>("#studio-undo");
  const redoBtn = document.querySelector<HTMLButtonElement>("#studio-redo");
  if (undoBtn) undoBtn.disabled = studio.undo.length === 0;
  if (redoBtn) redoBtn.disabled = studio.redo.length === 0;
  const titleEl = document.querySelector<HTMLInputElement>("#studio-title");
  if (titleEl && titleEl !== document.activeElement) titleEl.value = studio.spec.title;
  const themeEl = document.querySelector<HTMLSelectElement>("#studio-theme");
  if (themeEl && themeEl !== document.activeElement) themeEl.value = studio.spec.theme;
  fillStudioLists();
  const build = document.querySelector<HTMLElement>("#studio-building");
  const bi = studioBuildingIndex(studio.sels);
  const pi = studioPartitionIndex(studio.sels);
  const b = bi >= 0 ? studio.spec.buildings?.[bi] : undefined;
  const part = pi >= 0 ? studio.spec.partitions?.[pi] : undefined;
  if (build) build.hidden = (!b && !part) || studio.tool === "ramp";
  const kicker = document.querySelector("#studio-building-kicker");
  if (kicker) kicker.textContent = part && !b ? "Wall" : "Building";
  const buildingOnly = document.querySelector<HTMLElement>("#studio-building-only");
  if (buildingOnly) buildingOnly.hidden = !b;
  if (b) {
    const floors = buildingFloors(b);
    const n = document.querySelector("#studio-storeys");
    if (n) n.textContent = String(floors);
    const sub = document.querySelector<HTMLButtonElement>("#studio-storeys-sub");
    const add = document.querySelector<HTMLButtonElement>("#studio-storeys-add");
    if (sub) sub.disabled = floors <= 1;
    if (add) add.disabled = floors >= 10;
    const interior = buildingInterior(b);
    document.querySelector("#studio-interior-floors")?.classList.toggle("on", interior === "floors");
    document.querySelector("#studio-interior-empty")?.classList.toggle("on", interior === "empty");
    const roof = buildingHasRoof(b);
    document.querySelector("#studio-roof")?.classList.toggle("on", roof);
    document.querySelector("#studio-open")?.classList.toggle("on", !roof);
  } else if (part) {
    const floors = partitionFloors(part);
    const n = document.querySelector("#studio-storeys");
    if (n) n.textContent = String(floors);
    const sub = document.querySelector<HTMLButtonElement>("#studio-storeys-sub");
    const add = document.querySelector<HTMLButtonElement>("#studio-storeys-add");
    if (sub) sub.disabled = floors <= 1;
    if (add) add.disabled = floors >= 10;
  }
  const rampPanel = document.querySelector<HTMLElement>("#studio-ramp");
  const ri = studioRampIndex(studio.sels, studio.spec, studio.tool);
  const ramp = ri >= 0 ? studio.spec.ramps?.[ri] : undefined;
  if (rampPanel) rampPanel.hidden = studio.tool !== "ramp" && !ramp;
  if (ramp) {
    const riseEl = document.querySelector("#studio-rise");
    if (riseEl) riseEl.textContent = rampRise(ramp).toFixed(1);
    const lowEl = document.querySelector("#studio-low");
    if (lowEl) lowEl.textContent = String(rampLow(ramp));
    for (const dir of ["n", "s", "e", "w"] as const) {
      document.querySelector(`#studio-ramp-${dir}`)?.classList.toggle("on", ramp.dir === dir);
    }
  }
  const areaPanel = document.querySelector<HTMLElement>("#studio-area");
  const ai = studioAreaIndex(studio.sels);
  const area = ai >= 0 ? studio.spec.areas?.[ai] : undefined;
  if (areaPanel) areaPanel.hidden = studio.tool !== "area" && !area;
  const areaName = document.querySelector<HTMLInputElement>("#studio-area-name");
  if (areaName && areaName !== document.activeElement && area) areaName.value = area.name;
  const hint = document.querySelector("#studio-hint");
  if (hint) {
    hint.textContent = studio.walk
      ? "WASD move · click to place any tool except Building · U cuts one square · Esc orbit"
      : studio.tool === "siteA" || studio.tool === "siteB"
        ? "Paint any shape · click adds a cell · drag adds a rect · erase punches · gold outline in play"
        : studio.tool === "ramp"
          ? "Drag a slope · last corner is the high end · Rise/Low slants the ground · N S E W or Rotate after you grab it"
        : "Drag the amber peg to walk there · Middle-drag pans · Shift-click or drag-box to multi-select · Knobs resize · Ctrl+Z undo";
  }
  const status = document.querySelector("#studio-status");
  const lot = studio.spec.bounds;
  if (status) {
    const sel = studio.sels.length ? ` · ${studio.sels.length} selected` : "";
    status.textContent = `${studio.spec.title} · lot ${lot.maxX - lot.minX}×${lot.maxZ - lot.minZ}${sel}`;
  }
}

function rebuildStudio() {
  wipeMapMeshes();
  world = compileLayout(scene, studio.spec, { clay: !studio.walk });
  if (studio.walk) finishMap(scene, world, studio.spec.theme);
  afterMapLoad();
  if (!studio.walk) {
    scene.add(makeStudioGrid(studio.spec.bounds));
    scene.add(makeStudioGizmos(studio.spec, studio.sels));
  }
  studioGhost.visible = true;
  const mapTitle = document.querySelector(".map-head span");
  if (mapTitle) mapTitle.textContent = studio.spec.title || "Studio";
  if (studio.walk) {
    const { minX, maxX, minZ, maxZ } = studio.spec.bounds;
    camera.near = 0.05;
    camera.far = 420;
    camera.fov = 90;
    camera.updateProjectionMatrix();
  }
}

function refreshStudioGizmos(grid = false) {
  const gizmo = scene.getObjectByName("studio-gizmos");
  if (gizmo) scene.remove(gizmo);
  if (grid) {
    const old = scene.getObjectByName("studio-grid");
    if (old) scene.remove(old);
    if (!studio.walk) scene.add(makeStudioGrid(studio.spec.bounds));
  }
  if (!studio.walk) scene.add(makeStudioGizmos(studio.spec, studio.sels));
}

function enterStudio() {
  if (locker.on) leaveLocker();
  stopReel();
  document.body.classList.remove("bestplay", "studio-play");
  studio.playing = false;
  studio.on = true;
  studio.walk = false;
  studio.drag = null;
  studio.sels = [];
  studio.undo = [];
  studio.redo = [];
  studio.tool = "select";
  studio.palette = "hand";
  studio.lib = seedCatalog(readBrowserLibrary(blankSpec()), LAYOUT_SPECS);
  writeBrowserLibrary(studio.lib);
  void refreshLobbyStudioMaps();
  const doc = activeDoc(studio.lib);
  studio.spec = cloneSpec(doc?.spec ?? blankSpec());
  studio.cam = defaultOrbit(studio.spec.bounds);
  studio.faceYaw = 0;
  studio.painting = false;
  studio.orbiting = false;
  studio.panning = false;
  studio.lastCell = "";
  rebuildStudio();
  paintStudio();
  hideJoinTeam();
  document.body.classList.add("studio");
  document.body.classList.remove("studio-walk");
  applyOrbit(camera, studio.cam);
  document.exitPointerLock();
}

function leaveStudio() {
  persistSpec(studio.spec, true);
  studio.playing = false;
  studio.on = false;
  studio.walk = false;
  studio.drag = null;
  studio.sels = [];
  studio.painting = false;
  studio.orbiting = false;
  studio.panning = false;
  studio.lastCell = "";
  studioGhost.visible = false;
  studioSel.visible = false;
  studioPeg.visible = false;
  document.body.classList.remove("studio", "studio-nav", "studio-walk", "studio-hand", "studio-grab", "studio-pan", "studio-play");
  camera.near = 0.05;
  camera.far = 420;
  camera.fov = 90;
  camera.updateProjectionMatrix();
  loadMap(mapId, true);
}

function commitLook() {
  savePrefs();
  setNetSkin(prefs.skin);
  setNetLook(packLook(prefs.look));
  refreshMeleeView();
}

function fillMeshSelect(sel: HTMLSelectElement) {
  sel.replaceChildren();
  for (const s of MESH_STYLES) {
    const o = document.createElement("option");
    o.value = s.id;
    o.textContent = s.label;
    sel.append(o);
  }
  sel.value = meshStyle.current;
}

function applyMeshChoice(id: string) {
  const next = parseMeshId(id);
  if (!next) return;
  meshStyle.current = next;
  prefs.meshStyle = next;
  savePrefs();
  clearLookThumbs();
  dressLockerPawn();
  paintLocker();
  rebuildPawns();
  const adminSel = document.querySelector<HTMLSelectElement>("#admin-mesh");
  if (adminSel) adminSel.value = next;
}

function paintLocker() {
  const pip = document.querySelector<HTMLElement>("#locker-pip");
  if (pip) {
    const show = locker.on && settingsSection === "model";
    pip.hidden = !show;
    pip.setAttribute("aria-hidden", show ? "false" : "true");
  }
  document.body.classList.toggle("onboarding", false);
  const nameEl = document.querySelector<HTMLInputElement>("#locker-name");
  if (nameEl && nameEl !== document.activeElement) nameEl.value = prefs.name;
  const secs = document.querySelector("#locker-secs");
  if (secs && !secs.childElementCount) {
    LOOK_GROUPS.forEach((group, i) => {
      const b = document.createElement("button");
      b.type = "button";
      b.textContent = group.title;
      b.addEventListener("click", (e) => {
        e.stopPropagation();
        locker.group = i;
        locker.slot = group.keys[0]!;
        locker.zoom = 1;
        paintLocker();
      });
      secs.append(b);
    });
  }
  secs?.querySelectorAll<HTMLButtonElement>("button").forEach((b, i) => {
    b.classList.toggle("on", i === locker.group);
    b.setAttribute("aria-pressed", String(i === locker.group));
  });
  const meshSel = document.querySelector<HTMLSelectElement>("#locker-mesh");
  if (meshSel) {
    if (!meshSel.childElementCount) fillMeshSelect(meshSel);
    meshSel.value = meshStyle.current;
  }
  const meshBlurb = document.querySelector("#locker-mesh-blurb");
  if (meshBlurb) {
    const row = MESH_STYLES.find((s) => s.id === meshStyle.current);
    meshBlurb.textContent = row?.blurb ?? "";
  }
  const opts = document.querySelector<HTMLElement>("#locker-opts");
  if (opts && locker.on) paintLockerOptions(opts);
  document.querySelectorAll<HTMLButtonElement>("#locker-sides button").forEach((b) => {
    b.classList.toggle("on", b.dataset.side === locker.team);
  });
  paintIdentity();
  const title = document.querySelector("#start-title");
  const blurb = document.querySelector("#start-blurb");
  const saveBtn = document.querySelector<HTMLButtonElement>("#locker-save-look");
  if (saveBtn) saveBtn.textContent = "Save character";
  if (title) title.textContent = locker.on ? "Preferences" : "Home";
  if (blurb) {
    blurb.textContent = locker.on
      ? "Detail view of the part you edit · full body on the right."
      : "Pick a match. Ember plants the Wire. First to six.";
  }
}

/** Every choice on the open page: pictures for shapes, swatches for colours. */
function paintLockerOptions(opts: HTMLElement) {
  const at = opts.contains(document.activeElement) ? (document.activeElement as HTMLElement).dataset : null;
  const focus = at ? [at.slot, at.id] : null;
  opts.replaceChildren();
  for (const key of LOOK_GROUPS[locker.group]!.keys) {
    const slot = LOOK_SLOTS.find((s) => s.key === key)!;
    const now = slot.options.find((o) => o.id === prefs.look[key]);
    const head = document.createElement("h3");
    head.className = "locker-slot";
    head.append(slot.label, Object.assign(document.createElement("span"), { textContent: now?.label ?? "" }));
    const list = document.createElement("div");
    const chips = slot.options[0]!.chip !== undefined;
    list.className = chips ? "locker-chips" : "locker-tiles";
    for (const opt of slot.options) {
      const b = document.createElement("button");
      b.type = "button";
      b.dataset.slot = key;
      b.dataset.id = opt.id;
      b.title = opt.blurb;
      b.setAttribute("aria-label", `${slot.label}: ${opt.label}`);
      const on = opt.id === prefs.look[key];
      b.setAttribute("aria-pressed", String(on));
      b.classList.toggle("on", on);
      if (chips) b.style.setProperty("--chip", `#${opt.chip!.toString(16).padStart(6, "0")}`);
      else {
        b.className = on ? "locker-opt-tile on" : "locker-opt-tile";
        const img = document.createElement("img");
        img.alt = "";
        img.draggable = false;
        lookOptionThumb(locker.team, prefs.look, key, opt.id, (url) => (img.src = url));
        b.append(img, Object.assign(document.createElement("span"), { textContent: opt.label }));
      }
      b.addEventListener("click", (e) => {
        e.stopPropagation();
        locker.slot = key;
        prefs.look = applyLookChoice(prefs.look, key, opt.id);
        commitLook();
        dressLockerPawn();
        paintLocker();
      });
      list.append(b);
      if (focus && focus[0] === key && focus[1] === opt.id) queueMicrotask(() => b.focus());
    }
    opts.append(head, list);
  }
}

function dressLockerPawn() {
  pawnStyle.current = "limbs";
  meshStyle.current = prefs.meshStyle;
  lockerPawn.userData.fine = true;
  buildPawn(lockerPawn, locker.team, 0, prefs.look);
  lockerRoom.getObjectByName("locker-melee")?.removeFromParent();
  // On its own stand, sized to fill the view.
  const held = new THREE.Group();
  held.name = "locker-melee";
  const item = makeMelee(prefs.look.melee);
  const box = new THREE.Box3().setFromObject(item);
  item.position.sub(box.getCenter(new THREE.Vector3()));
  held.add(item);
  held.scale.setScalar(0.85 / box.getSize(new THREE.Vector3()).length());
  held.position.set(0, 1.08, 0);
  held.rotation.set(-0.9, -0.5, 0.7);
  held.visible = false;
  lockerRoom.add(held);
  lockerPawn.visible = true;
}

let lastDt = 1 / 60;
function applyLockerCam() {
  const want = lookDetailCam(locker.slot);
  // Glide between parts rather than cut.
  const k = locker.dist ? 1 - Math.exp(-lastDt * 9) : 1;
  locker.dist += (want.dist * locker.zoom - locker.dist) * k;
  locker.aimY += (want.aimY - locker.aimY) * k;
  locker.fov += (want.fov - locker.fov) * k;
  const { dist, theta, phi, aimY, fov } = locker;
  lockerCam.position.set(
    dist * Math.sin(phi) * Math.sin(theta),
    aimY + dist * Math.cos(theta),
    dist * Math.cos(phi) * Math.sin(theta),
  );
  lockerCam.lookAt(0, aimY, 0);
  lockerCam.fov = fov;
  lockerCam.updateProjectionMatrix();
}

function applyLockerBodyCam() {
  const body = lookBodyCam();
  const dist = body.dist * Math.min(1.15, Math.max(0.85, locker.zoom));
  const { theta, phi } = locker;
  lockerBodyCam.position.set(
    dist * Math.sin(theta) * Math.sin(phi),
    body.aimY + dist * Math.cos(theta),
    dist * Math.sin(theta) * Math.cos(phi),
  );
  lockerBodyCam.lookAt(0, body.aimY, 0);
  lockerBodyCam.fov = body.fov;
  lockerBodyCam.near = 0.12;
  lockerBodyCam.far = 80;
}

function lockerStageRect(el: HTMLElement | null) {
  if (!el || el.hidden) return null;
  const rect = el.getBoundingClientRect();
  if (rect.width < 8 || rect.height < 8) return null;
  // WebGLRenderer applies pixel ratio to viewport and scissor coordinates.
  return { x: rect.left, y: innerHeight - rect.bottom, w: rect.width, h: rect.height };
}

function renderLockerStage(
  el: HTMLElement | null,
  cam: THREE.PerspectiveCamera,
  place: () => void,
) {
  const stage = lockerStageRect(el);
  if (!stage) return;
  place();
  const priorAspect = cam.aspect;
  cam.aspect = stage.w / stage.h;
  cam.updateProjectionMatrix();
  const full = new THREE.Vector2();
  renderer.getSize(full);
  renderer.clearDepth();
  renderer.setScissorTest(true);
  renderer.setScissor(stage.x, stage.y, stage.w, stage.h);
  renderer.setViewport(stage.x, stage.y, stage.w, stage.h);
  renderer.render(lockerRoom, cam);
  renderer.setScissorTest(false);
  renderer.setViewport(0, 0, full.x, full.y);
  cam.aspect = priorAspect;
  cam.updateProjectionMatrix();
}

function renderLockerDetail() {
  const held = lockerRoom.getObjectByName("locker-melee");
  const melee = !!held && locker.slot === "melee";
  if (melee) (held.visible = true), (lockerPawn.visible = false);
  renderLockerStage(document.querySelector("#locker-detail-stage"), lockerCam, applyLockerCam);
  if (melee) (held.visible = false), (lockerPawn.visible = true);
}

function renderLockerPip() {
  renderLockerStage(document.querySelector("#locker-pip"), lockerBodyCam, applyLockerBodyCam);
}

function rebuildLocker() {
  if (!lockerRoom.environment) {
    lockerRoom.background = new THREE.Color(0x1b2330);
    lockerRoom.environment = studioEnvironment(renderer, "studio");
    lockerRoom.environmentIntensity = 0.9;
    lockerRoom.add(new THREE.HemisphereLight(0xdfe8f5, 0x4a4038, 0.9));
    // A portrait set: warm key high on one side, a broad cool fill, and a rim from behind.
    for (const [color, power, x, y, z] of [[0xfff0e0, 2.5, 2.2, 3, -3.4], [0xa9c4e6, 0.9, -3.4, 1.8, -2.6], [0xcfe0ff, 2.2, -1.6, 3.2, 3.2]] as const) {
      const l = new THREE.DirectionalLight(color, power);
      l.position.set(x, y, z);
      l.target.position.set(0, 1.2, 0);
      lockerRoom.add(l, l.target);
    }
    const floor = new THREE.Mesh(new THREE.CircleGeometry(7, 48), new THREE.MeshStandardMaterial({ color: 0x2b3546, roughness: 0.95 }));
    floor.rotation.x = -Math.PI / 2;
    lockerRoom.add(floor);
  }
  dressLockerPawn();
}

let settingsSection: "player" | "model" | "crosshair" | "controls" = "player";

function showSettingsSection(section: typeof settingsSection) {
  settingsSection = section;
  document.querySelectorAll<HTMLButtonElement>(".settings-nav-btn").forEach((b) => {
    b.classList.toggle("on", b.dataset.settingsSection === section);
  });
  document.querySelectorAll<HTMLElement>(".settings-pane").forEach((pane) => {
    const on = pane.dataset.settingsPane === section;
    pane.classList.toggle("on", on);
    pane.hidden = !on;
  });
  const wantModel = section === "model";
  document.body.classList.toggle("settings-model", wantModel);
  document.body.classList.toggle("locker", wantModel);
  if (wantModel) {
    if (!locker.on) {
      locker.on = true;
      locker.dragging = false;
      locker.team = prefs.team ?? "ember";
      // 3/4 view, locked until drag — no auto-spin haze.
      locker.phi = Math.PI * 0.92;
      locker.theta = 1.47;
      locker.zoom = 1;
      rebuildLocker();
    }
    paintLocker();
  } else if (locker.on) {
    locker.dragging = false;
    document.body.classList.remove("locker-drag", "locker");
    const pip = document.querySelector<HTMLElement>("#locker-pip");
    if (pip) pip.hidden = true;
    // Keep settings open; drop the character stage until Model is selected again.
    locker.on = false;
  }
}

function enterSettings() {
  if (studio.on) leaveStudio();
  stopReel();
  document.body.classList.remove("bestplay");
  if (!document.body.classList.contains("joined")) hideJoinTeam();
  locker.onboarding = false;
  locker.dragging = false;
  document.body.classList.add("settings");
  document.body.classList.remove("onboarding", "locker", "locker-drag", "settings-model");
  const settings = document.querySelector<HTMLElement>("#settings");
  if (settings) settings.hidden = false;
  showSettingsSection("player");
  document.exitPointerLock();
}

function enterLocker(_opts?: { onboarding?: boolean }) {
  enterSettings();
}

function leaveLocker() {
  closeStatsPage();
  locker.on = false;
  locker.onboarding = false;
  locker.dragging = false;
  document.body.classList.remove("locker", "locker-drag", "onboarding", "settings", "settings-model");
  const settings = document.querySelector<HTMLElement>("#settings");
  if (settings) settings.hidden = true;
  const pip = document.querySelector<HTMLElement>("#locker-pip");
  if (pip) pip.hidden = true;
  paintLocker();
}

function walkSpawn() {
  const spec = studio.spec;
  const { minX, maxX, minZ, maxZ } = spec.bounds;
  const cx = (minX + maxX) / 2;
  const cz = (minZ + maxZ) / 2;
  const boxed = (spec.buildings ?? []).some(
    (b) => Math.abs(cx - b.x) < b.w / 2 - 0.6 && Math.abs(cz - b.z) < b.d / 2 - 0.6,
  );
  if (!boxed) return { x: cx, z: cz };
  const p = spec.plantSpawns[2] ?? spec.plantSpawns[0];
  if (p) return { x: p[0], z: p[1] };
  return { x: minX + 4, z: cz };
}

function enterWalkAt(x: number, z: number, y?: number) {
  studio.walk = true;
  studio.painting = false;
  studio.orbiting = false;
  studio.panning = false;
  studio.drag = null;
  studio.sels = [];
  studioPeg.visible = false;
  if (!walkKeepsTool(studio.tool)) setStudioTool(studio.lastKit);
  px = x;
  pz = z;
  py = studioStandY(x, z, y ?? 0) + 0.08;
  vy = 0;
  yaw = 0;
  pitch = 0;
  rebuildStudio();
  paintStudio();
  canvas.requestPointerLock();
}

function enterWalk() {
  const spawn = walkSpawn();
  enterWalkAt(spawn.x, spawn.z);
}

function leaveWalk() {
  studio.walk = false;
  studio.drag = null;
  document.exitPointerLock();
  rebuildStudio();
  paintStudio();
  applyOrbit(camera, studio.cam);
}

function deleteStudioSel() {
  if (!studio.sels.length) return;
  studioApply(deleteItems(studio.spec, studio.sels));
  studio.sels = [];
  paintStudio();
}

function stampOpeningAt(x: number, z: number, y?: number) {
  if (!isOpeningTool(studio.tool)) return;
  const hit = nearestBuildingWall(studio.spec, x, z, y ?? surfaceAt(studio.spec, x, z));
  const status = document.querySelector("#studio-status");
  if (!hit) {
    if (status) status.textContent = "aim a building wall";
    return;
  }
  studioApply(addOpening(studio.spec, studio.tool, hit));
  if (status) status.textContent = `placed ${studio.tool}`;
}

function stampOpening() {
  const ground = studioHit();
  if (ground) stampOpeningAt(ground.x, ground.z, ground.y);
}

function placedStudioSel(prev: LayoutSpec, next: LayoutSpec, tool: ToolId): StudioItem[] | undefined {
  if (tool === "ramp" && (next.ramps?.length ?? 0) > (prev.ramps?.length ?? 0)) {
    return [{ kind: "ramp", i: next.ramps!.length - 1 }];
  }
  if (tool === "building" && (next.buildings?.length ?? 0) > (prev.buildings?.length ?? 0)) {
    return [{ kind: "building", i: next.buildings!.length - 1 }];
  }
  if (tool === "wall" && (next.partitions?.length ?? 0) > (prev.partitions?.length ?? 0)) {
    return [{ kind: "partition", i: next.partitions!.length - 1 }];
  }
  return [];
}

function finishStudioDrag() {
  const drag = studio.drag;
  const base = studio.base;
  studio.drag = null;
  studio.painting = false;
  studio.lastCell = "";
  if (drag?.mode === "peg") {
    studioPeg.visible = false;
    const hit = studioHit();
    if (hit) enterWalkAt(hit.x, hit.z, hit.y);
    else paintStudio();
    return;
  }
  if (drag?.mode === "marquee") {
    const picked = itemsInRect(studio.spec, drag.x0, drag.z0, drag.x1, drag.z1);
    const add = keys.has("ShiftLeft") || keys.has("ShiftRight");
    studio.sels = add ? [...studio.sels, ...picked.filter((p) => !inSelection(studio.sels, p))] : picked;
    studio.base = null;
    rebuildStudio();
    paintStudio();
    return;
  }
  if (drag?.mode === "rect") {
    const w = Math.abs(drag.x1 - drag.x0);
    const d = Math.abs(drag.z1 - drag.z0);
    let next = studio.spec;
    const dragged = w >= GRID || d >= GRID;
    if (isRectTool(studio.tool)) {
      if (dragged) next = placeBuildingRect(studio.spec, drag.x0, drag.z0, drag.x1, drag.z1, studio.tool, studio.faceYaw, drag.y, studioCallName());
      else next = place(studio.spec, studio.tool, drag.x0, drag.z0, { yaw: studio.faceYaw, y: drag.y, name: studioCallName() });
    } else {
      next = place(studio.spec, studio.tool, drag.x0, drag.z0, {
        yaw: studio.faceYaw,
        y: rectSurfaceY(studio.spec, drag.x0, drag.z0, drag.x1, drag.z1),
      });
    }
    if (base) {
      studio.spec = base;
      studio.base = null;
    }
    const prev = studio.spec;
    studioApply(next, { sels: placedStudioSel(prev, next, studio.tool) });
    const status = document.querySelector("#studio-status");
    if (status) status.textContent = `placed ${studio.tool}`;
    return;
  }
  if (drag && base && JSON.stringify(base) !== JSON.stringify(studio.spec)) {
    const next = studio.spec;
    studio.spec = base;
    studioApply(next);
  } else persistSpec(studio.spec);
  studio.base = null;
  rebuildStudio();
  paintStudio();
}

function studioStandY(x: number, z: number, hintY = 0) {
  const top = surfaceAt(studio.spec, x, z);
  if (hintY >= top - 0.35) return top;
  return interiorYAt(studio.spec, x, z, hintY);
}

function studioStampY(x: number, z: number) {
  return studio.walk ? studioStandY(x, z, py) : surfaceAt(studio.spec, x, z);
}

function studioLookDir() {
  return new THREE.Vector3(0, 0, -1).applyQuaternion(camera.quaternion);
}

function studioWalkHit() {
  return pickWorld(camera.position, studioLookDir(), world.colliders);
}

function studioHit() {
  const ndc = canvasNdc(canvas, studio.mx, studio.my);
  const wantKnobs = studio.drag?.mode === "resize" || studio.tool === "select" || studio.tool === "building";
  if (wantKnobs && studio.drag?.mode === "resize" && studio.drag.item) {
    const p = pickAtY(camera, ndc.x, ndc.y, resizePickY(studio.spec, studio.drag.item));
    if (p) return p;
  }
  if (wantKnobs) {
    for (const sel of studio.sels) {
      const p = pickAtY(camera, ndc.x, ndc.y, resizePickY(studio.spec, sel));
      if (p && pickResizeHandle(studio.spec, sel, p.x, p.z)) return p;
    }
  }
  if (studio.drag?.mode === "move") {
    const p = pickAtY(camera, ndc.x, ndc.y, studio.drag.y);
    if (p) return p;
  }
  const ray = cameraRay(camera, ndc.x, ndc.y);
  return pickWorld(ray.origin, ray.dir, world.colliders);
}

function stampEraseAt(x: number, z: number) {
  const gx = snap(x);
  const gz = snap(z);
  const key = cellKey("erase", gx, gz);
  if (key === studio.lastCell) return;
  const next = eraseNear(studio.spec, gx, gz);
  if (next === studio.spec) return;
  studio.lastCell = key;
  studio.sels = [];
  studioApply(next);
  const status = document.querySelector("#studio-status");
  if (status) status.textContent = "erased";
}

function stampStudio() {
  if (studio.tool === "select" || isRectTool(studio.tool) || isOpeningTool(studio.tool)) return;
  const hit = studioHit();
  if (!hit) return;
  if (studio.tool === "erase") {
    stampEraseAt(hit.x, hit.z);
    return;
  }
  const gx = snap(hit.x);
  const gz = snap(hit.z);
  const key = cellKey(studio.tool, gx, gz);
  if (key === studio.lastCell) return;
  studio.lastCell = key;
  studioApply(
    place(studio.spec, studio.tool, gx, gz, {
      yaw: studio.faceYaw,
      y: studioStampY(gx, gz),
    }),
  );
  const status = document.querySelector("#studio-status");
  if (status) status.textContent = `placed ${studio.tool}`;
}

function stampWalkAccessory() {
  const dir = studioLookDir();
  if (isOpeningTool(studio.tool)) {
    const wall = pickBuildingWall(studio.spec, camera.position, dir);
    const status = document.querySelector("#studio-status");
    if (!wall) {
      if (status) status.textContent = "aim a building wall";
      return;
    }
    studioApply(addOpening(studio.spec, studio.tool, wall));
    if (status) status.textContent = `placed ${studio.tool}`;
    return;
  }
  const hit = studioWalkHit();
  if (studio.tool === "erase") {
    if (!hit) return;
    stampEraseAt(hit.x, hit.z);
    return;
  }
  if (studio.tool === "select" || studio.tool === "building") return;
  const wall = studio.tool === "cut" ? pickBuildingWall(studio.spec, camera.position, dir) : null;
  if (!hit && !wall) return;
  const gx = snap(wall ? wall.x : hit!.x);
  const gz = snap(wall ? wall.z : hit!.z);
  const y = studioStampY(gx, gz);
  const status = document.querySelector("#studio-status");
  if (studio.tool === "cut") {
    studioApply(place(studio.spec, "cut", gx, gz));
    if (status) status.textContent = "placed cut";
    return;
  }
  if (!hit) return;
  if (studio.tool === "floor") {
    const fit = snapFloor(studio.spec, gx, gz, gx, gz, y);
    studioApply(place(studio.spec, "floor", fit.x, fit.z, { bw: fit.w, bd: fit.d, y: fit.y }));
    if (status) status.textContent = "placed floor";
    return;
  }
  if (studio.tool === "wall") {
    studioApply(
      place(studio.spec, "wall", gx, gz, {
        yaw,
        y: interiorYAt(studio.spec, gx, gz, py),
      }),
    );
    if (status) status.textContent = "placed wall";
    return;
  }
  if (!isAccessoryTool(studio.tool)) return;
  studioApply(
    place(studio.spec, studio.tool, gx, gz, {
      yaw: studio.faceYaw,
      y,
      name: studioCallName(),
    }),
  );
  if (status) status.textContent = `placed ${studio.tool}`;
}

async function saveStudio() {
  saveStored(studio.spec);
  downloadSpec(studio.spec);
  const status = document.querySelector("#studio-status")!;
  try {
    await postDraft(studio.spec);
    status.textContent = "Saved studio-draft.json — ask the agent to finalize";
  } catch {
    status.textContent = isAdmin()
      ? "Downloaded spec · lobby save failed, paste the JSON if needed"
      : "Downloaded spec · only an admin can save it on the server";
  }
}

function playStudio() {
  persistSpec(studio.spec, true);
  const spec = playableSpec(studio.spec);
  if (net.role === "client") {
    net.destroy();
    net = idleNet();
    bindNet(net);
    lastSnap = null;
    predHist.length = 0;
  }
  studio.playing = true;
  studio.on = false;
  studio.walk = false;
  studio.drag = null;
  studio.sels = [];
  studio.painting = false;
  studio.orbiting = false;
  studio.panning = false;
  studioGhost.visible = false;
  studioSel.visible = false;
  studioPeg.visible = false;
  document.body.classList.remove("studio", "studio-nav", "studio-walk", "studio-hand", "studio-grab", "studio-pan", "studio-peg");
  document.body.classList.add("studio-play");
  const { minX, maxX, minZ, maxZ } = spec.bounds;
  camera.far = 420;
  camera.fov = 90;
  camera.updateProjectionMatrix();
  for (const b of [...bots]) despawnBot(scene, bots, b.id);
  wipeMapMeshes();
  world = compileLayout(scene, spec);
  finishMap(scene, world, spec.theme);
  afterMapLoad();
  match.mapTitle = spec.title;
  bots.push(...createBots(scene, world, match));
  restartRoom();
  hideJoinTeam();
  document.body.classList.add("started");
  paintMapPick();
  lock();
}

function returnToStudio() {
  if (!studio.playing && !studio.on) return;
  studio.playing = false;
  stopReel();
  hideDeath();
  hidePodium();
  clearPodium(scene);
  document.body.classList.remove("studio-play", "started", "playing", "dead", "ads", "bestplay", "podium", "settings");
  document.exitPointerLock();
  for (const b of [...bots]) despawnBot(scene, bots, b.id);
  studio.on = true;
  studio.walk = false;
  studio.drag = null;
  studio.sels = [];
  studio.painting = false;
  studio.orbiting = false;
  studio.panning = false;
  studio.lastCell = "";
  studio.tool = "select";
  studio.palette = "hand";
  hideJoinTeam();
  rebuildStudio();
  paintStudio();
  document.body.classList.add("studio");
  document.body.classList.remove("studio-walk");
  applyOrbit(camera, studio.cam);
}

async function showVersion() {
  const link = document.querySelector<HTMLElement>("#app-version");
  const text = document.querySelector<HTMLElement>("#app-version-n");
  if (!link || !text) return;
  try {
    const { version } = (await (await fetch("/api/version")).json()) as { version?: string };
    if (!version) return;
    text.textContent = version;
    link.setAttribute("aria-label", `Version ${version}, release notes`);
    link.hidden = false;
  } catch {
    /* no lobby, no number */
  }
}

function rebuildPawns() {
  pawnStyle.current = rules.classicPawn ? "classic" : "limbs";
  meshStyle.current = prefs.meshStyle;
  for (const b of bots) refillBotPawn(b);
  const youTeam = slotById(match, playerId)?.team ?? "ember";
  const gfig = buildPawn(ghost, youTeam, playerId, prefs.look);
  ghost.userData.body = gfig.body;
  ghost.userData.cloth = gfig.cloth;
  for (const r of remotes.values()) {
    const fig = buildPawn(r.root, r.team, r.slotId, r.look);
    r.root.userData.body = fig.body;
    r.root.userData.cloth = fig.cloth;
  }
  for (const g of clientPawns.values()) {
    const team = (g.userData.team as "ember" | "stone") ?? "ember";
    const id = typeof g.userData.id === "number" ? g.userData.id : undefined;
    const fig = buildPawn(g, team, id, g.userData.look ?? g.userData.lookId ?? g.userData.skin);
    g.userData.body = fig.body;
    g.userData.cloth = fig.cloth;
  }
}

bindAdmin({
  match,
  onAdd: (team) => {
    net.sendEvent({ kind: "addBot", team });
  },
  onRemove: (team) => {
    net.sendEvent({ kind: "removeBot", team });
  },
  onRestart: () => net.sendEvent({ kind: "restart" }),
  onKick: (slot) => {
    if (slot.id === playerId) return;
    net.sendEvent({ kind: "kick", slotId: slot.id, playerKey: slot.playerKey });
  },
  onBan: (slot) => {
    if (slot.id === playerId) return;
    net.sendEvent({ kind: "ban", slotId: slot.id, playerKey: slot.playerKey });
  },
  onCow: (slot) => {
    if (net.role !== "client") applyCow(slot);
    net.sendEvent({ kind: "cow", slotId: slot.id });
  },
  onPawnStyle: (classic) => {
    rules.classicPawn = classic;
    pawnStyle.current = classic ? "classic" : "limbs";
    rebuildPawns();
  },
  onMeshStyle: (id) => {
    applyMeshChoice(id);
  },
  onRules: () => {
    net.sendEvent({
      kind: "rules",
      highlights: rules.highlights,
      friendlyFire: rules.friendlyFire,
      oneShot: rules.oneShot,
      botSkill: rules.botSkill,
    });
  },
});

setIdentityHandlers({
  onChange() {
    setNetName(prefs.name);
    setNetSkin(prefs.skin);
    setNetLook(accountLook() || packLook(prefs.look));
    paintLocker();
    paintStatsChrome();
    if (!accountKey() && statsPageOpen()) closeStatsPage();
    else if (statsPageOpen()) void paintStatsPage();
  },
  onRegistered() {
    enterSettings();
    showSettingsSection("model");
  },
});
paintStatsChrome();

{
  const titleEl = document.querySelector<HTMLInputElement>("#studio-title")!;
  const themeEl = document.querySelector<HTMLSelectElement>("#studio-theme")!;
  titleEl.addEventListener("input", () => {
    studio.spec.title = titleEl.value.slice(0, 24) || "Draft";
    persistSpec(studio.spec);
    fillStudioLists();
  });
  themeEl.addEventListener("change", () => {
    studio.spec.theme = themeEl.value as typeof studio.spec.theme;
    persistSpec(studio.spec);
    if (studio.on) rebuildStudio();
  });
  document.querySelector("#studio-map")?.addEventListener("change", (e) => {
    const id = (e.currentTarget as HTMLSelectElement).value;
    if (id) studioSwitchMap(id);
  });
  document.querySelector("#studio-versions")?.addEventListener("change", (e) => {
    const v = (e.currentTarget as HTMLSelectElement).value;
    if (v === "") return;
    studioRevert(Number(v));
  });
  document.querySelector("#studio-new")?.addEventListener("click", (e) => {
    e.stopPropagation();
    studioNewMap();
  });
  document.querySelector("#studio-undo")?.addEventListener("click", (e) => {
    e.stopPropagation();
    studioUndo();
  });
  document.querySelector("#studio-redo")?.addEventListener("click", (e) => {
    e.stopPropagation();
    studioRedo();
  });
  document.querySelector("#home-studio")?.addEventListener("click", (e) => {
    e.stopPropagation();
    enterStudio();
  });
  document.querySelector("#home-stats")?.addEventListener("click", (e) => {
    e.stopPropagation();
    if (!accountKey()) {
      openLogin();
      return;
    }
    closeLogin();
    closeRegister();
    if (document.body.classList.contains("settings")) leaveLocker();
    openStatsPage();
  });
  document.querySelector("#stats-back")?.addEventListener("click", (e) => {
    e.stopPropagation();
    closeStatsPage();
  });
  document.querySelector("#settings-back")?.addEventListener("click", (e) => {
    e.stopPropagation();
    leaveLocker();
  });
  void showVersion();
  document.querySelector(".settings-nav")?.addEventListener("click", (e) => {
    const btn = (e.target as HTMLElement | null)?.closest<HTMLButtonElement>(".settings-nav-btn");
    const section = btn?.dataset.settingsSection;
    if (!btn || !section) return;
    e.stopPropagation();
    if (section === "player" || section === "model" || section === "crosshair" || section === "controls") {
      showSettingsSection(section);
    }
  });
  document.querySelector("#locker-save-look")?.addEventListener("click", (e) => {
    e.stopPropagation();
  });
  document.querySelector("#locker-random")?.addEventListener("click", (e) => {
    e.stopPropagation();
    prefs.look = randomLook(prefs.look.melee);
    commitLook();
    dressLockerPawn();
    paintLocker();
  });
  document.querySelector("#locker-name")?.addEventListener("input", (e) => {
    const el = e.currentTarget as HTMLInputElement;
    prefs.name = el.value.slice(0, 18);
    const you = humanSlot(match);
    if (you) you.name = displayName(prefs.name);
    setNetName(prefs.name);
    savePrefs();
  });
  document.querySelector("#locker-sides")?.addEventListener("click", (e) => {
    const b = (e.target as HTMLElement | null)?.closest("button");
    const side = b?.dataset.side;
    if (side !== "ember" && side !== "stone") return;
    e.stopPropagation();
    locker.team = side;
    clearLookThumbs();
    dressLockerPawn();
    paintLocker();
  });
  document.querySelector("#locker-mesh")?.addEventListener("change", (e) => {
    e.stopPropagation();
    applyMeshChoice((e.currentTarget as HTMLSelectElement).value);
  });
  document.querySelector("#settings")?.addEventListener("mousedown", (e) => e.stopPropagation());
  document.querySelector("#studio-turn")?.addEventListener("click", (e) => {
    e.stopPropagation();
    studio.faceYaw = turnYaw(studio.faceYaw);
    const status = document.querySelector("#studio-status");
    if (status) status.textContent = "turned";
  });
  document.querySelector("#studio-save")?.addEventListener("click", (e) => {
    e.stopPropagation();
    studioSave();
  });
  document.querySelector("#studio-export")?.addEventListener("click", (e) => {
    e.stopPropagation();
    void saveStudio();
  });
  document.querySelector("#studio-play")?.addEventListener("click", (e) => {
    e.stopPropagation();
    playStudio();
  });
  document.querySelector("#studio-return")?.addEventListener("click", (e) => {
    e.stopPropagation();
    returnToStudio();
  });
  document.querySelector("#studio-storeys-sub")?.addEventListener("click", (e) => {
    e.stopPropagation();
    const i = studioBuildingIndex(studio.sels);
    if (i >= 0) {
      studioApply(bumpBuildingStoreys(studio.spec, i, -1));
      return;
    }
    const p = studioPartitionIndex(studio.sels);
    if (p >= 0) studioApply(bumpPartitionStoreys(studio.spec, p, -1));
  });
  document.querySelector("#studio-storeys-add")?.addEventListener("click", (e) => {
    e.stopPropagation();
    const i = studioBuildingIndex(studio.sels);
    if (i >= 0) {
      studioApply(bumpBuildingStoreys(studio.spec, i, 1));
      return;
    }
    const p = studioPartitionIndex(studio.sels);
    if (p >= 0) studioApply(bumpPartitionStoreys(studio.spec, p, 1));
  });
  document.querySelector("#studio-interior-floors")?.addEventListener("click", (e) => {
    e.stopPropagation();
    const i = studioBuildingIndex(studio.sels);
    if (i >= 0) studioApply(setBuildingInterior(studio.spec, i, "floors"));
  });
  document.querySelector("#studio-rotate")?.addEventListener("click", (e) => {
    e.stopPropagation();
    const i = studioBuildingIndex(studio.sels);
    if (i >= 0) studioApply(rotateBuilding(studio.spec, i, 1));
  });
  document.querySelector("#studio-interior-empty")?.addEventListener("click", (e) => {
    e.stopPropagation();
    const i = studioBuildingIndex(studio.sels);
    if (i >= 0) studioApply(setBuildingInterior(studio.spec, i, "empty"));
  });
  document.querySelector("#studio-roof")?.addEventListener("click", (e) => {
    e.stopPropagation();
    const i = studioBuildingIndex(studio.sels);
    if (i >= 0) studioApply(setBuildingRoof(studio.spec, i, true));
  });
  document.querySelector("#studio-open")?.addEventListener("click", (e) => {
    e.stopPropagation();
    const i = studioBuildingIndex(studio.sels);
    if (i >= 0) studioApply(setBuildingRoof(studio.spec, i, false));
  });
  document.querySelector("#studio-rise-sub")?.addEventListener("click", (e) => {
    e.stopPropagation();
    const i = studioRampIndex(studio.sels, studio.spec, studio.tool);
    if (i >= 0) studioApply(bumpRampRise(studio.spec, i, -0.5));
  });
  document.querySelector("#studio-rise-add")?.addEventListener("click", (e) => {
    e.stopPropagation();
    const i = studioRampIndex(studio.sels, studio.spec, studio.tool);
    if (i >= 0) studioApply(bumpRampRise(studio.spec, i, 0.5));
  });
  document.querySelector("#studio-low-sub")?.addEventListener("click", (e) => {
    e.stopPropagation();
    const i = studioRampIndex(studio.sels, studio.spec, studio.tool);
    if (i >= 0) studioApply(bumpRampLow(studio.spec, i, -0.5));
  });
  document.querySelector("#studio-low-add")?.addEventListener("click", (e) => {
    e.stopPropagation();
    const i = studioRampIndex(studio.sels, studio.spec, studio.tool);
    if (i >= 0) studioApply(bumpRampLow(studio.spec, i, 0.5));
  });
  document.querySelector("#studio-ramp")?.addEventListener("click", (e) => {
    const btn = (e.target as HTMLElement | null)?.closest("button[data-dir]");
    const dir = btn?.getAttribute("data-dir");
    if (dir !== "n" && dir !== "s" && dir !== "e" && dir !== "w") return;
    e.stopPropagation();
    const i = studioRampIndex(studio.sels, studio.spec, studio.tool);
    if (i >= 0) studioApply(setRampDir(studio.spec, i, dir));
  });
  document.querySelector("#studio-ramp-rotate")?.addEventListener("click", (e) => {
    e.stopPropagation();
    const i = studioRampIndex(studio.sels, studio.spec, studio.tool);
    if (i >= 0) studioApply(rotateRamp(studio.spec, i, 1));
  });
  document.querySelector("#studio-area-name")?.addEventListener("input", (e) => {
    const el = e.currentTarget as HTMLInputElement;
    const i = studioAreaIndex(studio.sels);
    if (i < 0) return;
    persistSpec(setAreaName(studio.spec, i, el.value));
    refreshStudioGizmos();
  });
  document.querySelector("#studio-leave")?.addEventListener("click", (e) => {
    e.stopPropagation();
    leaveStudio();
  });
  document.querySelector("#studio-walk")?.addEventListener("click", (e) => {
    e.stopPropagation();
    if (studio.walk) leaveWalk();
    else enterWalk();
  });
  document.querySelector<HTMLButtonElement>("#studio-peg")?.addEventListener("mousedown", (e) => {
    e.stopPropagation();
    e.preventDefault();
    if (studio.walk) return;
    studio.mx = e.clientX;
    studio.my = e.clientY;
    studio.drag = { mode: "peg", x0: 0, z0: 0, x1: 0, z1: 0, y: 0 };
    studio.painting = true;
    document.body.classList.add("studio-peg");
    const hit = studioHit();
    if (hit) {
      studioPeg.visible = true;
      studioPeg.position.set(hit.x, studioStandY(hit.x, hit.z, hit.y) + 0.02, hit.z);
    }
  });
  document.querySelector("#studio-server")?.addEventListener("click", (e) => {
    e.stopPropagation();
    void sendStudioToServer();
  });
  document.querySelector("#studio-delete")?.addEventListener("click", (e) => {
    e.stopPropagation();
    deleteStudioSel();
  });
  document.querySelector("#studio-pal-hand")?.addEventListener("click", (e) => {
    e.stopPropagation();
    setStudioTool("select");
  });
  document.querySelector("#studio-pal-build")?.addEventListener("click", (e) => {
    e.stopPropagation();
    setStudioTool(BUILD_IDS.includes(studio.tool) ? studio.tool : studio.walk ? "floor" : "building");
  });
  document.querySelector("#studio-pal-kit")?.addEventListener("click", (e) => {
    e.stopPropagation();
    setStudioTool(KIT_IDS.includes(studio.tool) ? studio.tool : studio.lastKit);
  });
  document.querySelector("#studio")?.addEventListener("mousedown", (e) => {
    if ((e.target as HTMLElement | null)?.closest("#studio-peg")) return;
    e.stopPropagation();
  });
}

const camera = new THREE.PerspectiveCamera(90, innerWidth / innerHeight, 0.05, 420);
camera.rotation.order = "YXZ";
scene.add(camera);

const VM_LAYER = 1;
const VM_FOV = 80;
const VM_NEAR = 0.02;
camera.layers.enable(VM_LAYER);

function markViewmodel(obj: THREE.Object3D) {
  obj.traverse((o) => o.layers.set(VM_LAYER));
  frontSlice(obj);
}

function lightViewmodels() {
  scene.traverse((o) => {
    if ((o as THREE.Light).isLight) o.layers.enable(VM_LAYER);
  });
}

lightViewmodels();

/** Everything in your hands hangs from this, so it can sway as one. */
const holdRig = new THREE.Group();
camera.add(holdRig);
const motion = createViewMotion();

const rifles = {
  kar: makeKar98(),
  karscope: makeKar98Scoped(),
  mosin: makeMosin(),
} as const;
for (const id of PRIMARY_IDS) {
  holdRig.add(rifles[id].root);
  rifles[id].root.visible = false;
  markViewmodel(rifles[id].root);
}
rifles.kar.root.visible = true;

function liveRifle() {
  return rifles[rifleKind];
}

function showRifle(kind: RifleId, on: boolean) {
  for (const id of PRIMARY_IDS) rifles[id].root.visible = on && kind === id;
}

const karGlassEl = document.querySelector<HTMLElement>("#kar-glass");

function adsZoomK(kind: RifleId, currentFov: number) {
  const z = RIFLES[kind].adsFov;
  return THREE.MathUtils.clamp((prefs.fov - currentFov) / Math.max(1, prefs.fov - z), 0, 1);
}

function setKarGlass(kind: RifleId, aiming: boolean, zoom: number) {
  if (!karGlassEl) return;
  const on = aiming && RIFLES[kind].glass && zoom > 0.04;
  karGlassEl.style.opacity = on ? String(Math.min(1, (zoom - 0.04) / 0.7)) : "0";
}

function glassHidesRifle(kind: RifleId, aiming: boolean, zoom: number) {
  return aiming && RIFLES[kind].glass && zoom > 0.7;
}

function selectLoadoutSlot(slot: 1 | 2 | 3) {
  const k = myKit();
  if (k) {
    if (slot === 3) weapon = "knife";
    else holdGun(slot - 1, k);
    return;
  }
  const keys = bindKeys(prefs.loadout);
  const id = slot === 1 ? keys.digit1 : slot === 2 ? keys.digit2 : keys.digit3;
  if (id === "knife") weapon = "knife";
  else {
    weapon = "rifle";
    rifleKind = id;
  }
}

function poseIdleRifles() {
  for (const id of PRIMARY_IDS) {
    if (id !== rifleKind) {
      poseAmmo(rifles[id], mag, magCap(), 0);
      poseAdsMask(rifles[id], false);
    }
  }
}

function hideRifleFlash() {
  for (const id of PRIMARY_IDS) rifles[id].flash.visible = false;
}

let knife = makeMelee(prefs.look.melee);
knife.visible = false;
poseKnifeRest(knife);
holdRig.add(knife);
markViewmodel(knife);

function refreshMeleeView() {
  const on = knife.visible;
  const parent = knife.parent;
  parent?.remove(knife);
  knife.traverse((obj) => {
    if (!(obj instanceof THREE.Mesh)) return;
    obj.geometry.dispose();
    const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
    for (const m of mats) m.dispose();
  });
  knife = makeMelee(prefs.look.melee);
  knife.visible = on;
  (parent ?? holdRig).add(knife);
  markViewmodel(knife);
  if (knife.visible) poseKnifeRest(knife);
}

const NADE_REST = new THREE.Vector3(0.155, -0.12, -0.3);
const nadeView = new THREE.Group();
const nadeBody = nadeMesh("smoke");
nadeView.add(nadeBody);
nadeView.position.copy(NADE_REST);
nadeView.visible = false;
holdRig.add(nadeView);
markViewmodel(nadeView);

const arm = makeRightArm();
camera.add(arm.root);
markViewmodel(arm.root);
const support = supportGlove();
markViewmodel(support);
const leftArm = makeLeftArm();
camera.add(leftArm.root);
markViewmodel(leftArm.root);

const vmKey = new THREE.PointLight(0xf2e8d4, 0.7, 1.35);
vmKey.position.set(-0.14, 0.09, 0.02);
vmKey.layers.set(VM_LAYER);
// Both passes must count the same lights, or scoping in recompiles every world material.
vmKey.layers.enable(0);
camera.add(vmKey);

function hideArms() {
  support.visible = false;
  arm.root.visible = false;
  leftArm.root.visible = false;
  arm.root.scale.setScalar(1);
  leftArm.root.scale.setScalar(1);
  arm.hand.scale.setScalar(1);
  leftArm.hand.scale.setScalar(1);
  arm.sleeve.visible = true;
  arm.forearm.visible = true;
  leftArm.sleeve.visible = true;
  leftArm.forearm.visible = true;
}

function poseHeldHands(
  hold: RifleView,
  opts: {
    aiming: boolean;
    rifleOn: boolean;
    boltK: number;
    knifeOn: boolean;
    nadeOn: boolean;
    bash: number;
  },
) {
  const wrap = opts.aiming && opts.rifleOn && !!hold.adsGrip;
  support.visible = opts.rifleOn && !(opts.aiming && RIFLES[rifleKind].glass) && !opts.knifeOn && !opts.nadeOn;
  if (support.visible && support.parent !== hold.root) hold.root.add(support);
  // Aimed, the right hand is under your chin and only comes into view to work the bolt.
  const bolting = opts.aiming && opts.rifleOn && opts.boltK > 0.06 && opts.boltK < 0.96;
  const handsOn = (opts.rifleOn || opts.knifeOn || opts.nadeOn) && (!opts.aiming || wrap || bolting);
  arm.root.visible = handsOn;
  leftArm.root.visible = wrap;
  arm.root.scale.setScalar(1);
  leftArm.root.scale.setScalar(1);
  arm.sleeve.visible = !wrap;
  arm.forearm.visible = !wrap;
  leftArm.sleeve.visible = !wrap;
  leftArm.forearm.visible = !wrap;
  arm.hand.scale.setScalar(wrap ? 0.62 : 1);
  leftArm.hand.scale.setScalar(wrap ? 0.62 : 1);
  if (wrap) for (const r of hold.rounds) r.visible = false;
  if (!handsOn) return;
  if (opts.knifeOn) {
    poseArm(arm, knifeWrist(knife), opts.bash * 0.8);
    leftArm.root.visible = false;
  } else if (opts.nadeOn) {
    poseArm(arm, nadeWrist(nadeView));
    leftArm.root.visible = false;
  } else if (wrap) {
    leftArm.root.visible = false;
    arm.root.visible = bolting;
    if (bolting) {
      arm.hand.scale.setScalar(1);
      arm.sleeve.visible = arm.forearm.visible = true;
      poseArm(arm, rifleWrist(hold, opts.boltK));
    }
  } else poseArm(arm, rifleWrist(hold, opts.boltK));
}

const bomb = makeBomb();
const wirePack = bomb.root;
scene.add(wirePack);

let seenRound = 1;


const keys = new Set<string>();
let locked = false;
let yaw = -Math.PI / 2;
let pitch = 0;
let px = world.playerSpawn.x;
let py = 0;
let pz = world.playerSpawn.z;
let vy = 0;
let grounded = true;
let crouch = false;
let prone = false;
let diveT = 0;
let diveVx = 0;
let diveVz = 0;
let ads = false;
let adsMouse = false;
let leanInput = 0;
let lean = 0;
let mag = 5;
let reloading = 0;
let lastFire = -10;
let hp = HP_MAX;
let alive = true;
let deadAt = 0;
let kills = 0;
let deaths = 0;
let lastDamage = "No damage taken";
let killedBy = "";
let spawnProtectUntil = 0;
let fov = 90;
let punchP = 0;
let punchY = 0;
let punchR = 0;
let gunKickZ = 0;
const gunRest = new THREE.Vector3(0.2, -0.2, -0.4);
let flashUntil = 0;
let lastHit = "—";
let time = 0;

function applyMatchOverviewCam(dt: number) {
  unframePodiumView(camera);
  const { minX, maxX, minZ, maxZ } = world.bounds;
  const cx = (minX + maxX) * 0.5;
  const cz = (minZ + maxZ) * 0.5;
  const span = Math.max(maxX - minX, maxZ - minZ);
  const radius = span * 0.3;
  const ang = time * 0.12;
  camera.position.set(cx + Math.sin(ang) * radius, 40, cz + Math.cos(ang) * radius);
  const look = podiumLookAt(world);
  camera.lookAt(look.x, look.y, look.z);
  camera.near = 0.2;
  camera.far = 400;
  fov += (62 - fov) * Math.min(1, dt * 4);
  camera.fov = fov;
  camera.updateProjectionMatrix();
}

function applyPodiumCam(dt: number) {
  const cam = podiumCam(world, time);
  camera.position.set(cam.x, cam.y, cam.z);
  camera.lookAt(cam.lookX, cam.lookY, cam.lookZ);
  camera.near = 0.2;
  camera.far = 400;
  fov += (46 - fov) * Math.min(1, dt * 4);
  camera.fov = fov;
  framePodiumView(camera, innerWidth, innerHeight);
  camera.updateProjectionMatrix();
}

let mouseDown = false;
const fireQ = emptyQueue();
let jumpHeld = false;
let plantBroke = false;
let nadeBag: Record<NadeKind, number> = { ...NADE_MAX };
let nadeKind: NadeKind = "smoke";
let lastThrow = -10;
type Weapon = "rifle" | "knife" | NadeKind;
let weapon: Weapon = "rifle";
let rifleKind: RifleId = prefs.loadout.primary;
let bashT = 0;
let boltT = 0;
let boltDur = RIFLES.kar.cycle;
let throwT = 0;
let throwDur = 0.4;
let throwDrop = false;
let throwHeld: NadeKind | null = null;
let flashT = 0;
let stunT = 0;
let lastMelee = -10;
let walking = false;
let hipSpread = 0;
let lastLeanM = 0;
let lastReelAds = false;
let blastFlash = 0;
let smokeHeld = false;
let smokeCharge = 0;
let botCutting = false;

const raycaster = new THREE.Raycaster();
let audio: AudioContext | null = null;

addEventListener("resize", () => {
  camera.aspect = innerWidth / innerHeight;
  if (document.body.classList.contains("podium")) framePodiumView(camera, innerWidth, innerHeight);
  camera.updateProjectionMatrix();
  renderer.setSize(innerWidth, innerHeight);
});

function overlayOpen() {
  return (
    document.body.classList.contains("admin") ||
    document.body.classList.contains("settings") ||
    document.body.classList.contains("podium") ||
    document.body.classList.contains("studio") ||
    document.body.classList.contains("locker") ||
    document.body.classList.contains("paused") ||
    document.body.classList.contains("choosing")
  );
}

function inMatch() {
  return document.body.classList.contains("started") && !studio.on && !locker.on;
}

const aim = createAimLock({
  request: () => canvas.requestPointerLock() as Promise<void> | undefined,
  blocked: overlayOpen,
  needClick: (on) => void document.body.classList.toggle("needs-click", on),
});

function lock() {
  aim.take();
}
addEventListener("keydown", (e) => e.code === "Escape" && aim.escapeDown(), true);
addEventListener("keyup", (e) => e.code === "Escape" && aim.escapeUp(), true);
// A key let go in another window never comes up here.
addEventListener("blur", () => aim.escapeUp());
document.querySelector("#join-status")?.addEventListener("click", (e) => {
  if (net.status === "connecting") e.stopPropagation();
});
{
  setJoinHandler(joinGame);

  const fillTeams = (root: Element, onPick?: (team: Team) => void) => {
    root.addEventListener("click", (e) => e.stopPropagation());
    const sides = root.id === "join-team-pick";
    for (const [id, label] of [
      ["ember", "Ember"],
      ["stone", "Stone"],
    ] as const) {
      const b = document.createElement("button");
      b.type = "button";
      b.dataset.team = id;
      if (sides) {
        b.className = "team-side";
        const fig = document.createElement("span");
        fig.className = "team-fig";
        fig.setAttribute("aria-hidden", "true");
        const name = document.createElement("span");
        name.className = "team-name";
        name.textContent = label;
        b.append(fig, name);
      } else {
        b.textContent = label;
      }
      b.addEventListener("click", () => (onPick ? onPick(id) : pickTeam(id)));
      root.append(b);
    }
  };
  fillTeams(document.querySelector("#join-team-pick")!, (team) => {
    prefs.loadout = parseLoadout(prefs.loadout);
    savePrefs();
    sendJoinTeam(team);
    beginGunStep();
  });
  const setTeam = document.querySelector("#set-team");
  if (setTeam) fillTeams(setTeam);
  document.querySelector("#join-loadout")?.addEventListener("click", (e) => e.stopPropagation());
  document.querySelector("#royale-go")?.addEventListener("click", (e) => {
    (e.currentTarget as HTMLElement).blur();
    sendJoinTeam(prefs.team ?? "ember");
    enterPlay();
  });
  document.querySelector("#join-spec")?.addEventListener("click", (e) => {
    e.stopPropagation();
    if (net.role !== "client") return;
    enterSpectate();
  });
  document.querySelector("#join-cancel")?.addEventListener("click", (e) => {
    e.stopPropagation();
    if (joinStep === "guns") {
      if (joinReturn === "play" || joinReturn === "spec") {
        leavePauseToGame();
        return;
      }
      joinStep = "team";
      paintJoin();
      return;
    }
    if (joinReturn === "play" || joinReturn === "spec") {
      leavePauseToGame();
      return;
    }
    leaveToLobby();
  });
  document.querySelector("#pause")?.addEventListener("mousedown", (e) => e.stopPropagation());
  document.querySelector("#pause-back")?.addEventListener("click", (e) => {
    e.stopPropagation();
    leavePauseToGame();
  });
  document.querySelector("#pause-disconnect")?.addEventListener("click", (e) => {
    e.stopPropagation();
    leaveToLobby();
  });
  document.querySelector("#pause-team")?.addEventListener("click", (e) => {
    e.stopPropagation();
    openChooseTeam(joinReturn);
  });
  document.querySelector("#pause-guns")?.addEventListener("click", (e) => {
    e.stopPropagation();
    openChooseGuns(joinReturn === "spec" ? "play" : joinReturn);
  });
  document.querySelector("#pause-settings")?.addEventListener("click", (e) => {
    e.stopPropagation();
    enterSettings();
  });
  bindGunPreview();
  const adminMap = document.querySelector<HTMLSelectElement>("#admin-map")!;
  adminMap.addEventListener("change", () => {
    void sendAdminMap(adminMap.value);
  });
  fillAdminMaps();
  paintMapPick();
}
canvas.addEventListener("click", () => {
  if (match.phase === "bestplay") return;
  if (overlayOpen()) return;
  if (!locked) lock();
});
document.querySelector("#open-settings")!.addEventListener("click", (e) => {
  e.stopPropagation();
  if (document.body.classList.contains("settings")) leaveLocker();
  else enterSettings();
});
{
  const panel = document.querySelector<HTMLElement>("#settings")!;
  const sensEl = document.querySelector<HTMLInputElement>("#set-sens")!;
  const sensV = document.querySelector("#set-sens-v")!;
  const volEl = document.querySelector<HTMLInputElement>("#set-vol")!;
  const volV = document.querySelector("#set-vol-v")!;
  const paint = () => {
    sensEl.value = String(prefs.sens);
    sensV.textContent = prefs.sens.toFixed(2);
    volEl.value = String(prefs.volume);
    volV.textContent = `${Math.round(prefs.volume * 100)}%`;
  };
  const slide = (id: string, key: "aimSens" | "fov" | "motion", show: (n: number) => string) => {
    const el = document.querySelector<HTMLInputElement>(`#${id}`)!;
    const out = document.querySelector(`#${id}-v`)!;
    el.value = String(prefs[key]);
    out.textContent = show(prefs[key]);
    el.addEventListener("input", () => {
      prefs[key] = Number(el.value);
      out.textContent = show(prefs[key]);
      savePrefs();
    });
  };
  slide("set-aim", "aimSens", (n) => n.toFixed(2));
  slide("set-fov", "fov", (n) => String(n));
  slide("set-motion", "motion", (n) => `${Math.round(n * 100)}%`);
  const marksEl = document.querySelector<HTMLInputElement>("#set-markers")!;
  marksEl.checked = prefs.markers;
  marksEl.addEventListener("change", () => {
    prefs.markers = marksEl.checked;
    savePrefs();
  });
  paint();
  sensEl.addEventListener("input", () => {
    prefs.sens = Number(sensEl.value);
    savePrefs();
    paint();
  });
  volEl.addEventListener("input", () => {
    prefs.volume = Number(volEl.value);
  setMix(prefs.volume);
    savePrefs();
    paint();
  });
  setMix(prefs.volume);
  bindCrosshairSettings(prefs, savePrefs);
  panel.addEventListener("mousedown", (e) => e.stopPropagation());
}
addEventListener("contextmenu", (e) => {
  if (studio.on || locker.on || document.body.classList.contains("started")) e.preventDefault();
});
document.addEventListener("pointerlockchange", () => {
  locked = document.pointerLockElement === canvas;
  const letGo = aim.changed(locked);
  document.body.classList.toggle("playing", locked);
  if (locked && !document.body.classList.contains("spectating") && !document.body.classList.contains("choosing")) {
    document.body.classList.add("started");
  }
  if (!locked) {
    ads = false;
    adsMouse = false;
    leanInput = 0;
    mouseDown = false;
    clearFire(fireQ);
    smokeHeld = false;
    smokeCharge = 0;
    keys.clear();
  }
  if (
    letGo &&
    !overlayOpen() &&
    (document.body.classList.contains("started") || document.body.classList.contains("spectating"))
  ) {
    openPause();
  }
});

addEventListener("keydown", (e) => {
  if ((e.target as HTMLElement | null)?.closest("input, textarea, select")) {
    if (e.code === "Escape") {
      document.body.classList.remove("settings");
      (e.target as HTMLElement).blur();
    }
    return;
  }
  if (["Space", "KeyW", "KeyA", "KeyS", "KeyD"].includes(e.code)) e.preventDefault();
  if (e.code === "Tab" || e.key === "Tab") {
    const inMatch =
      document.body.classList.contains("started") &&
      !locker.on &&
      !studio.on &&
      !document.body.classList.contains("settings");
    if (inMatch) e.preventDefault();
  }
  if (e.code === "Space" && match.phase === "bestplay") {
    trySkipReel();
    return;
  }
  keys.add(e.code);
  if (e.code === "Escape") {
    if (document.body.classList.contains("login-open")) {
      closeLogin();
      return;
    }
    if (document.body.classList.contains("register-page")) {
      closeRegister();
      return;
    }
    if (document.body.classList.contains("stats-page")) {
      closeStatsPage();
      return;
    }
  }
  if (locker.on) {
    if (e.code === "Escape") leaveLocker();
    const slot = LOOK_SLOTS.find((s) => s.key === locker.slot) ?? LOOK_SLOTS[0]!;
    const n = e.code === "Digit0" || e.code === "Numpad0" ? 9
      : e.code === "Digit1" || e.code === "Numpad1" ? 0
      : e.code === "Digit2" || e.code === "Numpad2" ? 1
      : e.code === "Digit3" || e.code === "Numpad3" ? 2
      : e.code === "Digit4" || e.code === "Numpad4" ? 3
      : e.code === "Digit5" || e.code === "Numpad5" ? 4
      : e.code === "Digit6" || e.code === "Numpad6" ? 5
      : e.code === "Digit7" || e.code === "Numpad7" ? 6
      : e.code === "Digit8" || e.code === "Numpad8" ? 7
      : e.code === "Digit9" || e.code === "Numpad9" ? 8
      : locker.slot === "melee" && e.code === "KeyB" ? 10
      : -1;
    const pick = n >= 0 ? slot.options[n] : undefined;
    if (pick) {
      prefs.look = applyLookChoice(prefs.look, slot.key, pick.id);
      commitLook();
      dressLockerPawn();
      paintLocker();
    }
    return;
  }
  if (studio.on) {
    if ((e.metaKey || e.ctrlKey) && e.code === "KeyZ") {
      e.preventDefault();
      if (e.shiftKey) studioRedo();
      else studioUndo();
      return;
    }
    if ((e.metaKey || e.ctrlKey) && e.code === "KeyY") {
      e.preventDefault();
      studioRedo();
      return;
    }
    if ((e.metaKey || e.ctrlKey) && e.code === "KeyS") {
      e.preventDefault();
      studioSave();
      return;
    }
    if ((e.metaKey || e.ctrlKey) && e.code === "KeyA") {
      e.preventDefault();
      studio.sels = allItems(studio.spec);
      rebuildStudio();
      paintStudio();
      return;
    }
    const moveKeys = studio.walk && ["KeyW", "KeyA", "KeyS", "KeyD", "KeyC", "Space", "KeyF"].includes(e.code);
    const tool = moveKeys || e.metaKey || e.ctrlKey ? null : toolFromCode(e.code, studio.palette);
    if (tool) setStudioTool(tool);
    if (e.code === "KeyR" && !e.repeat) {
      const bi = studioBuildingIndex(studio.sels);
      const ri = studioRampIndex(studio.sels, studio.spec, studio.tool);
      if (bi >= 0) studioApply(rotateBuilding(studio.spec, bi, 1));
      else if (ri >= 0) studioApply(rotateRamp(studio.spec, ri, 1));
      else {
        studio.faceYaw = turnYaw(studio.faceYaw);
        const status = document.querySelector("#studio-status");
        if (status) status.textContent = "turned";
      }
    }
    if (e.code === "KeyP" && !e.repeat) {
      if (studio.walk) leaveWalk();
      else enterWalk();
    }
    if (e.code === "Delete" || e.code === "Backspace") {
      deleteStudioSel();
    }
    if (e.code === "Escape") {
      if (studio.sels.length) {
        studio.sels = [];
        rebuildStudio();
        paintStudio();
      } else if (studio.walk) leaveWalk();
      else leaveStudio();
    }
    return;
  }
  if (e.code === "KeyR" && locked) startReload();
  if (e.code === "KeyG" && locked && !e.repeat) tryThrowSmoke();
  if (myKit() && alive && locked && !e.repeat && !handsTied()) {
    if (e.code === "KeyX") net.sendEvent({ kind: "plate" });
    if (e.code === "KeyZ") net.sendEvent({ kind: "heal" });
  }
  if (e.code === "KeyJ" && locked && !e.repeat) tryJoin();
  if (e.code === "Digit1" || e.code === "Numpad1") selectLoadoutSlot(1);
  if (e.code === "Digit2" || e.code === "Numpad2") selectLoadoutSlot(2);
  if (e.code === "Digit3" || e.code === "Numpad3") selectLoadoutSlot(3);
  if (e.code === "Digit4" || e.code === "Numpad4") selectNade();
  if (e.code === "KeyV" && locked && !e.repeat) tryBash();
  if ((e.code === "ControlLeft" || e.code === "ControlRight") && locked && !e.repeat) tryProne();
  if (e.code === "KeyE" && locked && !e.repeat && !alive) {
    if (killCam) {
      stopKillCam();
      return;
    }
    tryTakeover();
    return;
  }
  if (e.code === "Escape") {
    if (studio.playing) {
      returnToStudio();
      return;
    }
    if (document.body.classList.contains("settings")) {
      leaveLocker();
      return;
    }
    if (document.body.classList.contains("paused")) {
      if (e.repeat || performance.now() - pauseOpenedAt < 280) return;
      leavePauseToGame();
      return;
    }
    if (document.body.classList.contains("joined") && !studio.on && !locker.on) {
      if (e.repeat) return;
      openPause();
      return;
    }
    if (locked) document.exitPointerLock();
    else if (!document.body.classList.contains("admin")) enterSettings();
  }
});
addEventListener("keyup", (e) => keys.delete(e.code));
addEventListener("auxclick", (e) => {
  if (studio.on && e.button === 1) e.preventDefault();
});
addEventListener("mousedown", (e) => {
  if ((e.target as HTMLElement | null)?.closest("#studio-return")) return;
  if (locker.on) {
    if ((e.target as HTMLElement | null)?.closest("#start, #settings, #open-settings")) return;
    e.preventDefault();
    locker.dragging = true;
    document.body.classList.add("locker-drag");
    return;
  }
  if (studio.on) {
    if ((e.target as HTMLElement | null)?.closest("#studio")) return;
    e.preventDefault();
    studio.mx = e.clientX;
    studio.my = e.clientY;
    if (studio.walk) {
      if (!locked) {
        canvas.requestPointerLock();
        return;
      }
      if (e.button === 0 && walkKeepsTool(studio.tool)) stampWalkAccessory();
      return;
    }
    if (e.button === 0) {
      studio.lastCell = "";
      const hit = studioHit();
      if (!hit) return;
      const gx = snap(hit.x);
      const gz = snap(hit.z);
      const shift = e.shiftKey;
      const ptr = pickStudioHit(studio.spec, hit.x, hit.z, studio.sels);
      const grabHandles =
        (ptr.type === "resize" && (studio.tool === "select" || studio.tool === "building")) ||
        (studio.tool === "select" && ptr.type === "lot");
      if (grabHandles) {
        studio.base = cloneSpec(studio.spec);
        studio.drag = {
          mode: ptr.type === "lot" ? "lot" : "resize",
          x0: hit.x,
          z0: hit.z,
          x1: hit.x,
          z1: hit.z,
          y: 0,
          handle: ptr.type === "lot" ? ptr.handle : ptr.handle,
          item: ptr.type === "resize" ? ptr.item : undefined,
        };
        studio.painting = true;
        document.body.classList.add("studio-grab");
        return;
      }
      if (studio.tool === "select") {
        if (ptr.type === "item") {
          if (shift) {
            studio.sels = inSelection(studio.sels, ptr.item)
              ? studio.sels.filter((s) => !sameItem(s, ptr.item))
              : [...studio.sels, ptr.item];
          } else if (!inSelection(studio.sels, ptr.item)) {
            studio.sels = [ptr.item];
          }
          const pos = itemBox(studio.spec, ptr.item);
          studio.base = cloneSpec(studio.spec);
          studio.drag = {
            mode: "move",
            x0: hit.x,
            z0: hit.z,
            x1: hit.x,
            z1: hit.z,
            y: hit.y,
            item: ptr.item,
            ox: pos?.x ?? hit.x,
            oz: pos?.z ?? hit.z,
          };
          studio.painting = true;
        } else {
          if (!shift) studio.sels = [];
          studio.drag = { mode: "marquee", x0: gx, z0: gz, x1: gx, z1: gz, y: 0 };
          studio.painting = true;
        }
        rebuildStudio();
        paintStudio();
        document.body.classList.toggle("studio-grab", ptr.type === "item");
        return;
      }
      if (isOpeningTool(studio.tool)) {
        stampOpening();
        return;
      }
      if (isRectTool(studio.tool)) {
        studio.base = cloneSpec(studio.spec);
        const y0 = studio.tool === "wall" ? interiorYAt(studio.spec, hit.x, hit.z, hit.y) : surfaceAt(studio.spec, gx, gz);
        studio.drag = { mode: "rect", x0: hit.x, z0: hit.z, x1: hit.x, z1: hit.z, y: y0 };
        studio.painting = true;
        return;
      }
      studio.painting = true;
      stampStudio();
    }
    if (e.button === 2) studio.orbiting = true;
    if (e.button === 1) studio.panning = true;
    document.body.classList.toggle("studio-nav", studio.orbiting || studio.panning);
    return;
  }
  if (!locked) return;
  if (!alive) {
    if (killCam || match.phase === "bestplay") return;
    if (e.button === 2) {
      toggleFreeLook();
      return;
    }
    if (e.button === 0) {
      if (freeLook) freeLook = false;
      cycleSpec(1);
    }
    return;
  }
  if (e.button === 0) {
    if (weapon === "rifle") {
      mouseDown = true;
      pressFire(fireQ);
      tryFire();
    } else if (weapon === "knife") tryMelee(false);
    else if (isNade(weapon)) {
      smokeHeld = true;
      smokeCharge = 0;
    }
  }
  if (e.button === 2) {
    if (isNade(weapon)) tryDropSmoke();
    else adsMouse = true;
  }
});
addEventListener("mouseup", (e) => {
  if (locker.on && e.button === 0) {
    locker.dragging = false;
    document.body.classList.remove("locker-drag");
  }
  if (studio.on) {
    if (e.button === 0) finishStudioDrag();
    if (e.button === 2) studio.orbiting = false;
    if (e.button === 1) studio.panning = false;
    document.body.classList.toggle("studio-nav", studio.orbiting || studio.panning);
    document.body.classList.toggle("studio-pan", studio.panning);
    document.body.classList.toggle("studio-grab", studio.tool === "select" && (studio.drag?.mode === "move" || studio.drag?.mode === "resize"));
  }
  if (e.button === 0) {
    mouseDown = false;
    releaseFire(fireQ);
    if (reloading > 0) fireQ.queued = false;
    if (isNade(weapon) && smokeHeld) releaseSmoke();
    smokeHeld = false;
  }
  if (e.button === 2) adsMouse = false;
});
addEventListener("wheel", (e) => {
  if (locker.on) {
    if ((e.target as HTMLElement | null)?.closest("#start, #settings")) return;
    e.preventDefault();
    const k = e.deltaY > 0 ? 1.08 : 1 / 1.08;
    const portrait = lookView(locker.slot) === "portrait";
    locker.zoom = Math.max(portrait ? 0.72 : 0.75, Math.min(portrait ? 1.55 : 1.85, locker.zoom * k));
    return;
  }
  if (studio.on) {
    if ((e.target as HTMLElement | null)?.closest("#studio")) return;
    if (studio.walk) return;
    e.preventDefault();
    const { minX, maxX, minZ, maxZ } = studio.spec.bounds;
    zoomOrbit(studio.cam, e.deltaY, Math.max(180, Math.hypot(maxX - minX, maxZ - minZ) * 1.6));
    return;
  }
  if (!locked || alive) return;
  if (killCam || match.phase === "bestplay") return;
  if (freeLook) freeLook = false;
  cycleSpec(e.deltaY > 0 ? 1 : -1);
}, { passive: false });
addEventListener("mousemove", (e) => {
  if (locker.on) {
    if (locker.dragging) {
      locker.phi -= e.movementX * 0.008;
      locker.theta = Math.max(0.48, Math.min(2.12, locker.theta - e.movementY * 0.008));
    }
    return;
  }
  if (studio.on) {
    studio.mx = e.clientX;
    studio.my = e.clientY;
    if (studio.walk && locked) {
      yaw -= e.movementX * MOUSE * prefs.sens;
      pitch -= e.movementY * MOUSE * prefs.sens;
      pitch = Math.max(-1.4, Math.min(1.4, pitch));
      return;
    }
    if (studio.orbiting) orbitDrag(studio.cam, e.movementX, e.movementY);
    else if (studio.panning) panDrag(studio.cam, e.movementX, e.movementY);
    else if (studio.drag && studio.painting) {
      const hit = studioHit();
      if (hit) {
        const gx = snap(hit.x);
        const gz = snap(hit.z);
        studio.drag.x1 = gx;
        studio.drag.z1 = gz;
        if (studio.drag.mode === "lot" && studio.drag.handle && studio.base) {
          const next = setLotHandle(studio.base, studio.drag.handle, hit.x, hit.z);
          if (next !== studio.spec) {
            studio.spec = next;
            refreshStudioGizmos(true);
          }
        } else if (studio.drag.mode === "resize" && studio.drag.item && studio.drag.handle && studio.base) {
          const next = resizeItem(studio.base, studio.drag.item, studio.drag.handle, hit.x, hit.z);
          if (next !== studio.spec) {
            studio.spec = next;
            refreshStudioGizmos();
          }
        } else if (studio.drag.mode === "move" && studio.base) {
          const dx = hit.x - studio.drag.x0;
          const dz = hit.z - studio.drag.z0;
          const next = moveItems(studio.base, studio.sels.length ? studio.sels : studio.drag.item ? [studio.drag.item] : [], dx, dz);
          if (next !== studio.spec) {
            studio.spec = next;
            refreshStudioGizmos();
          }
        } else if (studio.drag.mode === "peg") {
          studio.drag.x1 = hit.x;
          studio.drag.z1 = hit.z;
          studioPeg.visible = true;
          studioPeg.position.set(hit.x, studioStandY(hit.x, hit.z, hit.y) + 0.02, hit.z);
        }
      }
    } else if (studio.painting) stampStudio();
    return;
  }
  if (!locked) return;
  if (document.body.classList.contains("spectating") || (!alive && freeLook)) {
    yaw -= e.movementX * MOUSE * prefs.sens;
    pitch -= e.movementY * MOUSE * prefs.sens;
    pitch = Math.max(-1.4, Math.min(1.4, pitch));
    return;
  }
  if (!alive) {
    return;
  }
  const adsScale = ads ? RIFLES[rifleKind].adsSens * prefs.aimSens : 1;
  const scale = adsScale * MOUSE * prefs.sens * (stunT > 0 ? 0.28 : 1);
  yaw -= e.movementX * scale;
  pitch -= e.movementY * scale;
  pitch = Math.max(-1.4, Math.min(1.4, pitch));
});

function part(
  parent: THREE.Group,
  x: number,
  y: number,
  z: number,
  sx: number,
  sy: number,
  sz: number,
  mat: THREE.Material,
) {
  const m = new THREE.Mesh(new THREE.BoxGeometry(sx, sy, sz), mat);
  m.position.set(x, y, z);
  parent.add(m);
}

function makeStandIn() {
  const root = new THREE.Group();
  root.visible = false;
  const fig = buildPawn(root, "ember", playerId, prefs.look);
  root.userData.body = fig.body;
  root.userData.cloth = fig.cloth;
  return root;
}

function tryJoin() {
  const you = slotById(match, playerId);
  if (!you) return;
  const other = you.team === "ember" ? "stone" : "ember";
  const seat = claimSlot(match, other, "Guest");
  if (seat) match.lastJoin = `Guest joined ${other === "ember" ? "Ember" : "Stone"} and took a bot’s seat`;
}

function startReload() {
  if (!alive || reloading > 0 || mag === magCap()) return;
  const k = myKit();
  if (k) {
    if (weapon !== "rifle" || k.ammo <= 0 || handsTied()) return;
    net.sendEvent({ kind: "reload" });
  }
  reloading = RELOAD;
  hushReload();
  if (inMatch()) hushReload = reloadWork(sound(), RELOAD, magCap() - mag);
}
let hushReload = () => {};

function magCap() {
  return RIFLES[rifleKind].mag;
}

function isNade(w: string): w is NadeKind {
  return w === "smoke" || w === "frag" || w === "stun" || w === "flash";
}

function paintNadeView(kind: NadeKind = throwHeld ?? nadeKind) {
  nadeBody.geometry = nadeGeometry(kind);
}

function liveThrowK() {
  return throwProgress(throwT, throwDur);
}

function livePoseWeapon(): Pose["weapon"] {
  if (throwT > 0 && throwHeld) return throwHeld;
  if (weapon === "rifle") return rifleKind;
  if (weapon === "knife" || isNade(weapon)) return weapon;
  return rifleKind;
}

function armThrow(kind: NadeKind, dur: number, drop: boolean) {
  throwHeld = kind;
  throwDrop = drop;
  throwDur = dur;
  throwT = dur;
  paintNadeView(kind);
  recordSnap();
}

function finishThrow() {
  const kind = throwHeld;
  throwHeld = null;
  if (!kind || !isNade(weapon) || nadeKind !== kind) return;
  // The empty hand went down out of sight; whatever is next comes up from there.
  motion.raise();
  const next = nextHeldNade(nadeBag, kind);
  if (next === "rifle") {
    weapon = "rifle";
    return;
  }
  nadeKind = next;
  weapon = next;
  paintNadeView(next);
}

function selectNade() {
  if (!isNade(weapon)) {
    const have = nadeBag[nadeKind] > 0 ? nadeKind : NADE_ORDER.find((k) => nadeBag[k] > 0);
    if (!have) return;
    nadeKind = have;
    weapon = have;
    paintNadeView();
    return;
  }
  cycleNade();
}

function cycleNade() {
  if (!isNade(weapon) && nadeBag[nadeKind] > 0) {
    weapon = nadeKind;
    paintNadeView();
    return;
  }
  const start = NADE_ORDER.indexOf(nadeKind);
  for (let i = 1; i <= NADE_ORDER.length; i++) {
    const next = NADE_ORDER[(start + i) % NADE_ORDER.length]!;
    if (nadeBag[next] > 0) {
      nadeKind = next;
      weapon = next;
      paintNadeView();
      return;
    }
  }
}

function smokeOrigin() {
  camera.updateMatrixWorld();
  const origin = new THREE.Vector3();
  const dir = new THREE.Vector3();
  camera.getWorldPosition(origin);
  camera.getWorldDirection(dir);
  origin.addScaledVector(dir, 0.45);
  origin.y -= 0.12;
  return { origin, dir };
}

function tryThrowSmoke(power = 0.55) {
  if (!alive || !locked || handsTied()) return;
  if (!roundCombatOpen(match.phase)) return;
  if (nadeBag[nadeKind] <= 0 || time - lastThrow < 0.45) return;
  lastThrow = time;
  nadeBag[nadeKind] -= 1;
  const kind = nadeKind;
  const { origin, dir } = smokeOrigin();
  if (net.role === "client") {
    net.sendEvent({
      kind: "throwSmoke",
      ox: origin.x,
      oy: origin.y,
      oz: origin.z,
      dx: dir.x,
      dy: dir.y,
      dz: dir.z,
      power,
      nade: kind,
    });
  } else {
    throwSmoke(scene, origin, dir, power, kind);
  }
  liveRifle().root.position.z += 0.02;
  bang(90, 0.07, 0.04);
  armThrow(kind, 0.4, false);
}

function tryDropSmoke() {
  smokeHeld = false;
  smokeCharge = 0;
  if (!alive || !locked || handsTied()) return;
  if (!roundCombatOpen(match.phase)) return;
  if (nadeBag[nadeKind] <= 0 || time - lastThrow < 0.45) return;
  lastThrow = time;
  nadeBag[nadeKind] -= 1;
  const kind = nadeKind;
  const { origin } = smokeOrigin();
  origin.y -= 0.35;
  if (net.role === "client") {
    net.sendEvent({
      kind: "throwSmoke",
      ox: origin.x,
      oy: origin.y,
      oz: origin.z,
      dx: 0,
      dy: -1,
      dz: 0,
      power: 0,
      nade: kind,
    });
  } else {
    dropSmoke(scene, origin, kind);
  }
  bang(70, 0.05, 0.03);
  armThrow(kind, 0.24, true);
}

function releaseSmoke() {
  const power = Math.max(0.12, Math.min(1, smokeCharge));
  smokeCharge = 0;
  smokeHeld = false;
  tryThrowSmoke(power);
}

function hipCone() {
  if (weapon === "rifle" && (ads || !grounded)) return 0;
  let s = tuning.hipStand;
  if (prone) s *= 0.45;
  else if (crouch) s *= 0.72;
  if (walking) s += tuning.hipMove;
  return s;
}

function spreadPx(s: number) {
  const fovRad = THREE.MathUtils.degToRad(camera.fov);
  return s * (innerHeight / (2 * Math.tan(fovRad / 2))) * 2;
}

function spreadDir(dir: THREE.Vector3) {
  const s = hipCone();
  hipSpread = s;
  const right = new THREE.Vector3().setFromMatrixColumn(camera.matrixWorld, 0).normalize();
  const up = new THREE.Vector3().setFromMatrixColumn(camera.matrixWorld, 1).normalize();
  const a = Math.random() * Math.PI * 2;
  const r = s * Math.sqrt(Math.random());
  dir.addScaledVector(right, Math.cos(a) * r);
  dir.addScaledVector(up, Math.sin(a) * r);
  return dir.normalize();
}

function tryBash() {
  if (isNade(weapon)) return;
  tryMelee(weapon === "rifle");
}

function eyeOff() {
  if (!alive) return 0.42;
  if (prone) return 0.28;
  if (crouch) return 1.1;
  return 1.64;
}

function bodyH() {
  if (prone) return 0.5;
  if (crouch) return 1.2;
  return 1.78;
}

function chestOff() {
  if (prone) return 0.2;
  if (crouch) return 0.7;
  return 1.05;
}

function skipAi() {
  const ids: number[] = [];
  if (possessId != null) ids.push(possessId);
  return ids;
}

function liveRemotes(): LiveBody[] {
  return [...remotes.values()].map((r) => ({
    id: r.slotId,
    team: r.team,
    x: r.x,
    y: r.y,
    z: r.z,
    alive: r.alive,
  }));
}

function crouchIds() {
  const ids: number[] = [];
  for (const r of remotes.values()) if (r.crouch) ids.push(r.slotId);
  for (const b of bots) if (b.crouch) ids.push(b.id);
  if (crouch) ids.push(actorId());
  return ids;
}

function hurtRemote(r: Remote, dmg: number, killerId: number) {
  if (!r.alive) return false;
  const amount = rules.oneShot ? Math.max(dmg, 200) : dmg;
  noteHit(killerId, r.slotId, time);
  r.hp = Math.max(0, r.hp - amount);
  if (r.hp <= 0) {
    r.alive = false;
    r.root.rotation.x = 1.25;
    markDead(match, r.slotId, r.x, r.y, r.z);
    frag(killerId, r.slotId, r.name, r.x, r.y, r.z);
    return true;
  }
  return false;
}

function gunDmg(head: boolean) {
  return rules.oneShot ? 200 : head ? 100 : 50;
}

function shotPeople(
  origin: THREE.Vector3,
  dir: THREE.Vector3,
  worldHit: { dist: number; point: THREE.Vector3; normal: THREE.Vector3 } | null,
  shooterId: number,
  muzzle: THREE.Vector3,
  opts: { hitmark?: boolean; extra?: LiveBody[]; shooterName?: string } = {},
): boolean {
  const youTeam = slotById(match, shooterId)?.team;
  const skip = rules.friendlyFire ? undefined : youTeam;
  const skipIds = [...skipAi(), shooterId];
  for (const b of bots) b.root.updateMatrixWorld(true);
  for (const r of remotes.values()) r.root.updateMatrixWorld(true);
  raycaster.set(origin, dir);
  const meshHit = raycaster.intersectObjects(
    [...botTargets(bots, skip, skipIds), ...remoteTargets(remotes.values(), skip, skipIds)],
    false,
  )[0];
  let meshDist = meshHit ? meshHit.distance : Infinity;
  if (worldHit && worldHit.dist < meshDist - 0.02) meshDist = Infinity;

  if (meshHit && meshDist < Infinity) {
    const id = meshHit.object.userData.botId as number;
    const head = meshHit.object.userData.part === "head";
    const dmg = gunDmg(head);
    const bot = bots.find((b) => b.id === id);
    if (bot && bot.hp > 0 && (rules.friendlyFire || bot.team !== youTeam)) {
      noteHit(shooterId, bot.id, time);
      const killed = hurtBot(bot, dmg, time);
      if (opts.hitmark) {
        lastHit = head ? "HEADSHOT" : "hit";
        flashHit(head || killed);
        bang(head ? 520 : 280, 0.06, 0.05);
      }
      if (head && killed && Math.random() < HEAD_POP_RATE) {
        popHead(bot, scene);
        bang(70, 0.12, 0.16);
        bang(140, 0.06, 0.1);
      }
      if (killed) frag(shooterId, bot.id, slotById(match, bot.id)?.name ?? "Rifle", bot.x, bot.y, bot.z);
      impact(meshHit.point, meshHit.face?.normal ?? new THREE.Vector3(0, 1, 0), true, head);
      tracer(muzzle, meshHit.point);
      return true;
    }
    const remote = [...remotes.values()].find((x) => x.slotId === id);
    if (remote && remote.alive && (rules.friendlyFire || remote.team !== youTeam)) {
      const killed = hurtRemote(remote, dmg, shooterId);
      if (opts.hitmark) {
        lastHit = head ? "HEADSHOT" : "hit";
        flashHit(head || killed);
        bang(head ? 520 : 280, 0.06, 0.05);
      }
      if (head && killed && Math.random() < HEAD_POP_RATE) {
        popPawnHead(remote.root, scene);
        bang(70, 0.12, 0.16);
        bang(140, 0.06, 0.1);
      }
      impact(meshHit.point, meshHit.face?.normal ?? new THREE.Vector3(0, 1, 0), true, head);
      tracer(muzzle, meshHit.point);
      return true;
    }
  }

  const worldDist = worldHit?.dist ?? Infinity;
  const bodyHit = pickBodyVictim(
    origin,
    dir,
    [...liveRemotes(), ...(opts.extra ?? [])],
    worldDist,
    youTeam,
    rules.friendlyFire,
    skipIds,
    crouchIds(),
  );
  if (!bodyHit) return false;
  if (bodyHit.body.id === actorId()) {
    hurtPlayer(gunDmg(false), opts.shooterName ?? "Rifle", shooterId);
    tracer(muzzle, bodyHit.point);
    return true;
  }
  const remote = [...remotes.values()].find((x) => x.slotId === bodyHit.body.id);
  if (!remote || !remote.alive) return false;
  const killed = hurtRemote(remote, gunDmg(false), shooterId);
  if (opts.hitmark) {
    lastHit = "hit";
    flashHit(killed);
    bang(280, 0.06, 0.05);
  }
  impact(bodyHit.point, new THREE.Vector3(0, 1, 0), true, false);
  tracer(muzzle, bodyHit.point);
  return true;
}

type SpecT = { id: number; name: string; bot: boolean; team: Team; x: number; y: number; z: number; yaw: number; pitch: number };

function specRoster(): SpecT[] {
  if (net.role === "client" && lastSnap) {
    const me = lastSnap.pawns.find((p) => (p.netId ?? 0) === net.peerId);
    if (!me) return [];
    const out: SpecT[] = [];
    for (const p of lastSnap.pawns) {
      if (!p.alive || (p.netId ?? 0) === net.peerId || p.id === me.id) continue;
      out.push({
        id: p.id,
        name: p.name,
        bot: (p.netId ?? 0) === 0,
        team: p.team,
        x: p.x,
        y: p.y + 1.52,
        z: p.z,
        yaw: p.yaw,
        pitch: p.pitch,
      });
    }
    // Nobody is on your side here, so once you are out you may watch anyone.
    return (lastSnap.royale ? out : filterDeathSpec(out, { id: me.id, team: me.team })).sort(
      (a, b) => Number(b.bot) - Number(a.bot) || a.id - b.id,
    );
  }
  const self = slotById(match, playerId);
  if (!self) return [];
  const out: SpecT[] = [];
  for (const b of bots) {
    if (b.hp <= 0 || b.id === possessId) continue;
    out.push({
      id: b.id,
      name: slotById(match, b.id)?.name ?? "Rifle",
      bot: true,
      team: b.team,
      x: b.x,
      y: b.y + 1.52,
      z: b.z,
      yaw: b.yaw,
      pitch: b.lookPitch,
    });
  }
  for (const r of remotes.values()) {
    if (!r.alive) continue;
    out.push({
      id: r.slotId,
      name: r.name,
      bot: false,
      team: r.team,
      x: r.x,
      y: r.y + (r.crouch ? 1.1 : 1.64),
      z: r.z,
      yaw: r.yaw,
      pitch: r.pitch,
    });
  }
  return filterDeathSpec(out, { id: self.id, team: self.team }).sort(
    (a, b) => Number(b.bot) - Number(a.bot) || a.id - b.id,
  );
}

function specTarget(): SpecT | undefined {
  const list = specRoster();
  if (list.length === 0) return undefined;
  const hit = list.find((s) => s.id === specId);
  if (hit) return hit;
  specId = list[0]!.id;
  return list[0];
}

function cycleSpec(dir: number) {
  const list = specRoster();
  if (list.length === 0) {
    specId = null;
    return;
  }
  const i = Math.max(0, list.findIndex((s) => s.id === specId));
  specId = list[(i + dir + list.length) % list.length]!.id;
}

function specMateTeam() {
  if (net.role === "client" && lastSnap) {
    return lastSnap.pawns.find((p) => (p.netId ?? 0) === net.peerId)?.team;
  }
  return slotById(match, playerId)?.team;
}

const shoulder = { at: new THREE.Vector3(), id: -1, yaw: 0, pitch: 0, still: 0, x: 0, z: 0 };

/** Watch a teammate from behind the shoulder; move on if they are only holding a corner. */
function poseShoulderCam(s: SpecT, dt: number) {
  if (shoulder.id !== s.id) Object.assign(shoulder, { id: s.id, yaw: s.yaw, pitch: s.pitch, still: 0, x: s.x, z: s.z }).at.set(s.x, s.y, s.z);
  const k = 1 - Math.exp(-dt * 9);
  shoulder.yaw += Math.atan2(Math.sin(s.yaw - shoulder.yaw), Math.cos(s.yaw - shoulder.yaw)) * k;
  shoulder.pitch += (s.pitch - shoulder.pitch) * k;
  if (Math.hypot(s.x - shoulder.x, s.z - shoulder.z) > 0.6) Object.assign(shoulder, { still: 0, x: s.x, z: s.z });
  else shoulder.still += dt;
  if (shoulder.still > 6 && s.bot) cycleSpec(1);
  camera.rotation.order = "YXZ";
  camera.rotation.set(shoulder.pitch, shoulder.yaw, 0);
  const head = shoulder.at.lerp(new THREE.Vector3(s.x, s.y, s.z), 1 - Math.exp(-dt * 14)).clone();
  const off = new THREE.Vector3(0.62, 0.14, 1.7).applyEuler(camera.rotation);
  const len = off.length();
  const wall = rayShot(head, off.normalize(), len + 0.25, world.colliders);
  camera.position.copy(head).addScaledVector(off, Math.max(0.2, Math.min(len, (wall?.dist ?? 99) - 0.25)));
}

function toggleFreeLook() {
  freeLook = !freeLook;
  if (!freeLook) return;
  specFly.x = camera.position.x;
  specFly.y = camera.position.y;
  specFly.z = camera.position.z;
  yaw = camera.rotation.y;
  pitch = camera.rotation.x;
}

function tickSpecFly(dt: number) {
  const speed = keys.has("ShiftLeft") || keys.has("ShiftRight") ? 28 : 14;
  const fx = -Math.sin(yaw);
  const fz = -Math.cos(yaw);
  const rx = Math.cos(yaw);
  const rz = -Math.sin(yaw);
  if (keys.has("KeyW")) {
    specFly.x += fx * speed * dt;
    specFly.z += fz * speed * dt;
  }
  if (keys.has("KeyS")) {
    specFly.x -= fx * speed * dt;
    specFly.z -= fz * speed * dt;
  }
  if (keys.has("KeyD")) {
    specFly.x += rx * speed * dt;
    specFly.z += rz * speed * dt;
  }
  if (keys.has("KeyA")) {
    specFly.x -= rx * speed * dt;
    specFly.z -= rz * speed * dt;
  }
  if (keys.has("Space")) specFly.y += speed * dt;
  if (keys.has("ControlLeft") || keys.has("ControlRight") || keys.has("KeyC")) specFly.y -= speed * dt;
  const { minX, maxX, minZ, maxZ } = world.bounds;
  specFly.x = Math.max(minX - 8, Math.min(maxX + 8, specFly.x));
  specFly.z = Math.max(minZ - 8, Math.min(maxZ + 8, specFly.z));
  specFly.y = Math.max(0.4, Math.min(48, specFly.y));
}

function hideLiveSpecSubject(id: number | null) {
  if (net.role === "client") {
    for (const [pid, g] of clientPawns) {
      if (pid === id) {
        g.visible = false;
        setPawnHeldVisible(g, false);
      }
    }
    return;
  }
  for (const b of bots) {
    if (b.id === possessId) {
      b.root.visible = false;
      continue;
    }
    const hide = id != null && b.id === id;
    b.root.visible = b.hp > 0 && !hide;
    setPawnHeldVisible(b.root, !hide);
  }
  for (const r of remotes.values()) {
    const hide = id != null && r.slotId === id;
    r.root.visible = r.alive && !hide;
    setPawnHeldVisible(r.root, !hide);
  }
}

/**
 * A soldier standing in the camera fills it with the inside of a coat. Leave them out of
 * this one frame. In live play that only covers your own side: an enemy is always drawn.
 */
function clearLens() {
  const out: THREE.Object3D[] = [];
  if (showreel.mode === "title" || !inMatch() && showreel.mode === "off") return out;
  const film = viewingTape() || showreel.mode === "reel" || !alive;
  const mine = slotById(match, playerId)?.team;
  const eye = camera.position;
  for (const g of [...clientPawns.values(), ...bots.map((b) => b.root), ...[...remotes.values()].map((r) => r.root), ghost, ...showreel.cast()]) {
    if (!g.visible || g.userData.stance === "down" || g.userData.stance === "prone") continue;
    if (!film && g.userData.team !== mine) continue;
    if (eye.y < g.position.y || eye.y > g.position.y + 2.4) continue;
    if (Math.hypot(g.position.x - eye.x, g.position.z - eye.z) > (film ? 0.8 : 1)) continue;
    g.visible = false;
    out.push(g);
  }
  return out;
}

function hideMatchPawns() {
  for (const g of clientPawns.values()) g.visible = false;
  for (const b of bots) b.root.visible = false;
  for (const r of remotes.values()) r.root.visible = false;
  ghost.visible = false;
}

function tryTakeover() {
  if (killCam) return;
  const spec = specTarget();
  if (!spec?.bot) return;
  if (spec.team !== specMateTeam()) return;
  if (net.role === "client") {
    net.sendEvent({ kind: "takeover", slotId: spec.id });
    return;
  }
  const bot = bots.find((b) => b.id === spec.id);
  const team = slotById(match, playerId)?.team;
  if (!bot || bot.hp <= 0 || bot.team !== team) return;
  possessId = bot.id;
  px = bot.x;
  py = bot.y;
  pz = bot.z;
  yaw = bot.yaw;
  pitch = bot.lookPitch;
  hp = bot.hp;
  mag = magCap();
  alive = true;
  prone = false;
  crouch = false;
  bot.root.visible = false;
  killCam = null;
  freeLook = false;
  document.body.classList.remove("killcam");
  hideDeath();
  setSpec(`On ${spec.name} · their rifle, their score`);
}

function tryProne() {
  if (!alive || !locked || handsTied()) return;
  if (roundFrozen(match.phase)) return;
  if (!grounded) {
    prone = true;
    crouch = false;
    diveT = 0.72;
    const fx = -Math.sin(yaw);
    const fz = -Math.cos(yaw);
    diveVx = fx * 8.2;
    diveVz = fz * 8.2;
    if (vy < 0.6) vy += 0.55;
    return;
  }
  prone = !prone;
  if (prone) crouch = false;
}

function tryMelee(bash: boolean) {
  if (!alive || !locked || handsTied()) return;
  if (!roundCombatOpen(match.phase)) return;
  if (time - lastMelee < 0.48) return;
  lastMelee = time;
  bashT = 0.42;
  if (bash) bang(90, 0.08, 0.05);
  else slashSound();

  camera.updateMatrixWorld();
  const origin = new THREE.Vector3();
  const dir = new THREE.Vector3();
  camera.getWorldPosition(origin);
  camera.getWorldDirection(dir);
  const youTeam = slotById(match, actorId())?.team;
  if (net.role === "client") {
    net.sendEvent({
      kind: "melee",
      ox: origin.x,
      oy: origin.y,
      oz: origin.z,
      dx: dir.x,
      dy: dir.y,
      dz: dir.z,
      bash,
    });
    const you = slotById(match, actorId())?.team;
    const bodies: LiveBody[] =
      lastSnap?.pawns
        .filter((p) => (p.netId ?? 0) !== (net.peerId ?? -1))
        .map((p) => ({
          id: p.id,
          team: p.team,
          x: p.x,
          y: p.y,
          z: p.z,
          alive: p.alive,
        })) ?? [];
    const hit = meleeTarget(origin, dir, bodies, meleeReach(), you, rules.friendlyFire, [actorId()]);
    if (hit) {
      lastHit = bash ? "bash" : "knife";
      flashHit(false);
      impact(new THREE.Vector3(hit.x, hit.y + 1.05, hit.z), new THREE.Vector3(0, 1, 0), true, false);
    }
    return;
  }
  raycaster.set(origin, dir);
  const skip = rules.friendlyFire ? undefined : youTeam;
  for (const b of bots) b.root.updateMatrixWorld(true);
  for (const r of remotes.values()) r.root.updateMatrixWorld(true);
  const hit = raycaster.intersectObjects(
    [...botTargets(bots, skip, skipAi()), ...remoteTargets(remotes.values(), skip, skipAi())],
    false,
  )[0];
  const worldHit = rayWorld(origin, dir, meleeReach(), world.colliders);
  if (!hit || hit.distance > meleeReach()) return;
  if (worldHit && worldHit.dist < hit.distance - 0.04) return;
  const id = hit.object.userData.botId as number;
  const bot = bots.find((b) => b.id === id);
  if (bot && bot.hp > 0) {
    if (!rules.friendlyFire && bot.team === youTeam) return;
    noteHit(actorId(), bot.id, time);
    const killed = hurtBot(bot, rules.oneShot ? 200 : 100, time);
    lastHit = bash ? "bash" : "knife";
    flashHit(killed);
    impact(hit.point, hit.face?.normal ?? new THREE.Vector3(0, 1, 0), true, false);
    if (killed) frag(actorId(), bot.id, slotById(match, bot.id)?.name ?? "Rifle", bot.x, bot.y, bot.z);
    return;
  }
  const remote = [...remotes.values()].find((x) => x.slotId === id);
  if (!remote || !remote.alive) return;
  if (!rules.friendlyFire && remote.team === youTeam) return;
  const killed = hurtRemote(remote, rules.oneShot ? 200 : 100, actorId());
  lastHit = bash ? "bash" : "knife";
  flashHit(killed);
  impact(hit.point, hit.face?.normal ?? new THREE.Vector3(0, 1, 0), true, false);
}

function slashSound() {
  if (!inMatch()) return;
  audio ??= new AudioContext();
  const ctx = audio;
  const n = ctx.createBufferSource();
  const buf = ctx.createBuffer(1, ctx.sampleRate * 0.2, ctx.sampleRate);
  const data = buf.getChannelData(0);
  for (let i = 0; i < data.length; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / data.length);
  n.buffer = buf;
  const f = ctx.createBiquadFilter();
  f.type = "bandpass";
  f.frequency.value = 1600;
  f.Q.value = 0.55;
  const g = ctx.createGain();
  g.gain.value = 0.22 * prefs.volume;
  n.connect(f);
  f.connect(g);
  g.connect(ctx.destination);
  f.frequency.exponentialRampToValueAtTime(380, ctx.currentTime + 0.16);
  g.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + 0.2);
  n.start();
  n.stop(ctx.currentTime + 0.2);
}

function bang(freq: number, dur: number, gain = 0.07) {
  if (!inMatch()) return;
  audio ??= new AudioContext();
  if (audio.state === "suspended") void audio.resume();
  const ctx = audio;
  const o = ctx.createOscillator();
  const g = ctx.createGain();
  const n = ctx.createBufferSource();
  const buf = ctx.createBuffer(1, ctx.sampleRate * dur, ctx.sampleRate);
  const data = buf.getChannelData(0);
  for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
  n.buffer = buf;
  o.type = "triangle";
  o.frequency.value = freq;
  g.gain.value = gain * prefs.volume;
  o.connect(g);
  n.connect(g);
  g.connect(ctx.destination);
  o.start();
  n.start();
  g.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + dur);
  o.stop(ctx.currentTime + dur);
  n.stop(ctx.currentTime + dur);
}

const holdSound = createHoldSound();
let plantBannerUntil = 0;
let lastBombSec = -1;

function tryFire() {
  if (!alive || reloading > 0 || weapon !== "rifle" || bashT > 0 || handsTied()) return;
  if (!roundCombatOpen(match.phase)) return;
  if (time - lastFire < RIFLES[rifleKind].cycle) return;
  if (mag <= 0) {
    if (inMatch()) dryFire(sound());
    startReload();
    return;
  }
  consumeFire(fireQ);
  lastFire = time;
  mag -= 1;
  plantBroke = true;
  interruptPlant(match, actorId());
  hearShot(bots, actorId(), px, pz, time);
  const rec = tuning.recoil;
  if (RIFLES[rifleKind].glass) {
    const adsMul = ads ? 0.9 : 1;
    pitch -= 0.032 * adsMul * rec;
    yaw += (Math.random() - 0.5) * 0.007 * adsMul * rec;
    punchP += 2.05 * adsMul * rec;
    punchY += (Math.random() - 0.5) * 0.22 * rec;
    punchR += (Math.random() - 0.5) * 0.32 * rec;
    gunKickZ = 0.055 * rec;
    fov += ads ? 0.2 : 2.4;
  } else {
    const adsMul = ads ? 0.55 : 1;
    pitch -= 0.016 * adsMul * rec;
    yaw += (Math.random() - 0.45) * 0.012 * adsMul * rec;
    punchP += 1.25 * adsMul * rec;
    punchY += (Math.random() - 0.5) * 0.55 * rec;
    punchR += (Math.random() - 0.5) * 0.8 * rec;
    gunKickZ = 0.08 * rec;
    fov += ads ? 1.2 : 2.4;
  }
  motion.kick(rec * (RIFLES[rifleKind].glass ? 0.8 : 1), Math.random() - 0.35);
  boltDur = RIFLES[rifleKind].cycle;
  boltT = boltDur;
  const flash = liveRifle().flash;
  flash.visible = true;
  flashUntil = time + 0.045;

  camera.updateMatrixWorld();
  const origin = new THREE.Vector3();
  const dir = new THREE.Vector3();
  camera.getWorldPosition(origin);
  camera.getWorldDirection(dir);
  spreadDir(dir);
  const muzzle = new THREE.Vector3();
  flash.getWorldPosition(muzzle);
  lens.kick = Math.max(lens.kick, 0.55);
  fx.muzzle(muzzle, dir, true);
  if (inMatch()) {
    ownShot(sound(), rifleKind === "mosin" || rifleKind === "karscope");
    if (mag > 0) boltWork(sound(), boltDur);
  }
  const shotRight = new THREE.Vector3(1, 0, 0).applyQuaternion(camera.quaternion);
  const port = origin.clone().addScaledVector(dir, 0.36).addScaledVector(shotRight, ads ? 0.06 : 0.17);
  port.y -= 0.12;
  if (mag > 0) window.setTimeout(() => fx.casing(port, shotRight, py), boltDur * 400);

  const worldHit = rayShot(origin, dir, 120, world.colliders);
  const floorHit = rayWorld(origin, dir, 120, world.colliders);
  if (net.role === "client") {
    net.sendEvent({
      kind: "shot",
      ox: origin.x,
      oy: origin.y,
      oz: origin.z,
      dx: dir.x,
      dy: dir.y,
      dz: dir.z,
    });
    // The server lets rounds through your own side and through the dead, so neither may mark as a hit.
    const mySide = slotById(match, actorId())?.team;
    const foes = (lastSnap?.pawns ?? [])
      .filter((p) => p.alive && !p.absent && (rules.friendlyFire || p.team !== mySide))
      .flatMap((p) => clientPawns.get(p.id) ?? []);
    for (const g of foes) g.updateMatrixWorld(true);
    raycaster.set(origin, dir);
    const meshHit = raycaster.intersectObjects(
      foes.flatMap((g) => pawnHitMeshes(g)),
      false,
    )[0];
    if (meshHit && (!worldHit || meshHit.distance < worldHit.dist - 0.02)) {
      const head = meshHit.object.userData.part === "head";
      lastHit = head ? "HEADSHOT" : "hit";
      flashHit(false);
      if (inMatch()) hitTick(sound(), head);
      impact(meshHit.point, dir.clone().negate(), true, head);
      tracer(muzzle, meshHit.point);
    } else if (worldHit) {
      lastHit = "world";
      impact(worldHit.point, worldHit.normal, false, false);
      tracer(muzzle, worldHit.point);
    } else if (floorHit) {
      lastHit = "world";
      impact(floorHit.point, floorHit.normal, false, false);
      tracer(muzzle, floorHit.point);
    } else {
      lastHit = "miss";
      tracer(muzzle, origin.clone().addScaledVector(dir, 80));
    }
    if (mag === 0) startReload();
    return;
  }
  if (shotPeople(origin, dir, worldHit, actorId(), muzzle, { hitmark: true })) {
    if (mag === 0) startReload();
    return;
  }
  if (worldHit) {
    lastHit = "world";
    impact(worldHit.point, worldHit.normal, false, false);
    tracer(muzzle, worldHit.point);
  } else if (floorHit) {
    lastHit = "world";
    impact(floorHit.point, floorHit.normal, false, false);
    tracer(muzzle, floorHit.point);
  } else {
    lastHit = "miss";
    tracer(muzzle, origin.clone().addScaledVector(dir, 80));
  }
  if (mag === 0) startReload();
}

function flashHit(kill: boolean) {
  hitmark.classList.toggle("kill", kill);
  hitmark.style.opacity = "1";
  hitmark.classList.remove("hit");
  void hitmark.offsetWidth;
  hitmark.classList.add("hit");
}

function pawnPoseWeapon(w: string): Pose["weapon"] {
  if (isRifleId(w)) return w;
  if (w === "knife" || w === "smoke" || w === "frag" || w === "stun" || w === "flash") return w;
  return "kar";
}

function collectPoses(): Pose[] {
  if (net.role !== "host" && lastSnap) {
    return lastSnap.pawns.map((p) => {
      const self = (p.netId ?? 0) === (net.peerId ?? -1);
      return {
        id: p.id,
        x: self ? px + Math.cos(yaw) * lastLeanM : p.x,
        y: self ? py : p.y,
        z: self ? pz - Math.sin(yaw) * lastLeanM : p.z,
        yaw: self ? yaw : p.yaw,
        pitch: self ? pitch : p.pitch,
        eye: self ? eyeOff() : 1.52,
        alive: self ? alive : p.alive,
        weapon: pawnPoseWeapon(self ? livePoseWeapon() : p.netId === 0 ? botRifle(p.id) : p.weapon),
        ads: self ? ads && weapon === "rifle" : p.ads,
        bash: self && bashT > 0 ? 1 - bashT / 0.42 : 0,
        throw: self ? liveThrowK() : p.throw ?? 0,
        throwDrop: self ? throwDrop : !!p.throwDrop,
        fov:
          self && ads && weapon === "rifle"
            ? RIFLES[rifleKind].adsFov
            : p.netId === 0
              ? p.ads
                ? RIFLES.kar.adsFov
                : 90
              : p.ads
                ? 68
                : 90,
        kick: self ? gunKickZ : 0,
        punchP: self ? punchP : 0,
        punchY: self ? punchY : 0,
        flash: self ? time < flashUntil : false,
      };
    });
  }
  const poses: Pose[] = [
    {
      id: playerId,
      x: px + Math.cos(yaw) * lastLeanM,
      y: py,
      z: pz - Math.sin(yaw) * lastLeanM,
      yaw,
      pitch,
      eye: eyeOff(),
      alive,
      weapon: livePoseWeapon(),
      ads: ads && weapon === "rifle",
      bash: bashT > 0 ? 1 - bashT / 0.42 : 0,
      throw: liveThrowK(),
      throwDrop,
      fov,
      kick: gunKickZ,
      punchP,
      punchY,
      flash: time < flashUntil,
    },
  ];
  for (const b of bots) {
    poses.push({
      id: b.id,
      x: b.x,
      y: b.y,
      z: b.z,
      yaw: b.yaw,
      pitch: b.lookPitch,
      eye: 1.52,
      alive: b.hp > 0,
      weapon: botRifle(b.id),
      ads: b.aim,
      bash: 0,
      throw: 0,
      throwDrop: false,
      fov: b.aim ? RIFLES.kar.adsFov : 90,
      kick: b.flash > 0.4 ? 0.06 : 0,
      punchP: b.flash > 0.4 ? 0.8 : 0,
      punchY: 0,
      flash: b.flash > 0.35,
    });
  }
  for (const r of remotes.values()) {
    poses.push({
      id: r.slotId,
      x: r.x,
      y: r.y,
      z: r.z,
      yaw: r.yaw,
      pitch: r.pitch,
      eye: r.crouch ? 1.1 : 1.64,
      alive: r.alive,
      weapon: isNade(r.weapon) ? r.weapon : r.weapon === "knife" ? r.weapon : rifleFromWeapon(r.weapon),
      ads: r.ads,
      bash: 0,
      throw: r.throw,
      throwDrop: r.throwDrop,
      fov: r.ads ? 64 : 90,
      kick: 0,
      punchP: 0,
      punchY: 0,
      flash: false,
    });
  }
  return poses;
}

function ingestFeed(items: Snapshot["feed"]) {
  for (const k of items) {
    const t = k.t ?? time;
    if (tape.kills.some((x) => x.killerId === k.killerId && x.victimId === k.victimId && Math.abs(x.t - t) < 0.08)) {
      continue;
    }
    pushKill(tape, { t, killerId: k.killerId, victimId: k.victimId, victimName: k.victimName });
  }
}

function tapeTime() {
  return lastSnap?.time ?? time;
}

function collectFx(): TapeFx {
  if (net.role !== "host" && lastSnap) {
    return { nades: lastSnap.nades ?? [], clouds: lastSnap.clouds ?? [] };
  }
  return { nades: activeNades(), clouds: activeClouds() };
}

function recordSnap() {
  pushFrame(tape, tapeTime(), collectPoses(), collectFx());
  lastRecord = time;
}

function worldPawnRoots(id: number) {
  const out: THREE.Group[] = [];
  for (const b of bots) if (b.id === id) out.push(b.root);
  for (const r of remotes.values()) if (r.slotId === id) out.push(r.root);
  const g = clientPawns.get(id);
  if (g) out.push(g);
  if (id === playerId) out.push(ghost);
  return out;
}

function hideViewSubject(viewId: number) {
  for (const root of worldPawnRoots(viewId)) {
    root.visible = false;
    setPawnHeldVisible(root, false);
  }
}

function startKillCam(victimId: number) {
  if (killCam || match.phase === "bestplay" || match.phase === "matchover" || studio.on || locker.on) return;
  recordSnap();
  const win = killcamWindow(tape, victimId, tapeTime());
  killCam = { killerId: win.killerId, playT: win.start, endT: win.end };
  freeLook = false;
  document.body.classList.add("dead", "killcam");
  showDeath({
    killer: killedBy || "a rifleman",
    place: alive ? calloutAt(px, pz, py) : calloutAt(camera.position.x, camera.position.z, Math.max(0, camera.position.y - 1.6)),
    spawnName: "next round",
    remain: -1,
    killcam: true,
    solo: !!lastSnap?.royale,
  });
  cycleSpec(1);
}

function stopKillCam() {
  if (!killCam) return;
  killCam = null;
  document.body.classList.remove("killcam");
  hideDeathOverlay();
  document.body.classList.add("dead");
  lastReelAds = false;
}

function tickKillCam(dt: number) {
  if (!killCam) return;
  killCam.playT += dt;
  const sampled = sampleTape(tape, killCam.playT);
  viewFx = { nades: sampled.nades, clouds: sampled.clouds };
  stepTape(killCam.playT);
  applyReel(sampled.poses, killCam.killerId, false);
  if (killCam.playT >= killCam.endT) stopKillCam();
}

function frag(killerId: number, victimId: number, victimName: string, x: number, y: number, z: number) {
  recordSnap();
  noteKill(killerId, victimId, time);
  kills = line(playerId).kills;
  deaths = line(playerId).deaths;
  pushKill(tape, { t: time, killerId, victimId, victimName });
  markDead(match, victimId, x, y, z);
}

function reelViewName(id: number) {
  const slot = slotById(match, id);
  const snapName = lastSnap?.pawns.find((p) => p.id === id)?.name;
  return watchLabel(id, playerId, slot?.name ?? snapName);
}

function startReel() {
  if (!inMatch()) return;
  if (studio.on || locker.on) return;
  stopKillCam();
  recordSnap();
  mouseDown = false;
  clearFire(fireQ);
  freeLook = false;
  for (const b of bots) restoreHead(b);
  for (const g of clientPawns.values()) restorePawnHead(g);
  const mvp = pickMvp(tape, match, playerId);
  const t0 = tape.frames[0]?.t ?? 0;
  const t1 = tape.frames[tape.frames.length - 1]?.t ?? 0;
  const clips =
    mvp?.clips.filter((c) => c.t >= t0 - 1.2 && c.t <= t1 + 1.2) ?? [];
  const recap = clips.length === 0 ? recapWindow(tape) : null;
  if (!mvp || clips.length === 0) {
    if (!recap) {
    if (!studio.on && !locker.on) document.body.classList.add("bestplay");
    hideDeath();
    document.body.classList.remove("killcam");
    bestplayKicker.textContent = "Best play";
    bestplayName.textContent = "No clip";
    bestplayStat.textContent = "Nothing to replay this round";
    bestplayKill.textContent = "";
    bestplayPace.textContent = "";
    reel = {
      mvpId: playerId,
      clips: [],
      playT: time,
      endT: time + 2.4,
      shown: 0,
      recap: true,
      skipAt: time + 1.1,
    };
    holdBestPlay(2.4);
    return;
    }
    const you = slotById(match, playerId);
    reel = {
      mvpId: playerId,
      clips: [],
      playT: recap.start,
      endT: recap.end,
      shown: 0,
      recap: true,
      skipAt: time + 1.2,
    };
    bestplayKicker.textContent = "Watching";
    bestplayName.textContent = reelViewName(playerId);
    bestplayStat.textContent = you?.team === "stone" ? "Stone · round recap" : "Ember · round recap";
    bestplayKill.textContent = "";
    bestplayPace.textContent = "Live";
  } else {
    const bounds = playBounds(clips, tape);
    reel = {
      mvpId: mvp.id,
      clips,
      playT: bounds.start,
      endT: bounds.end,
      shown: 0,
      recap: false,
      skipAt: time + 1.2,
    };
    const slot = slotById(match, mvp.id);
    const team = slot?.team === "stone" ? "Stone" : "Ember";
    bestplayKicker.textContent = "Watching";
    bestplayName.textContent = reelViewName(mvp.id);
    bestplayStat.textContent = `${team} · ${mvp.kills} kill${mvp.kills === 1 ? "" : "s"} this round`;
    bestplayKill.textContent = `Kill 0 / ${mvp.kills}`;
    bestplayPace.textContent = "Live";
  }
  if (!studio.on && !locker.on) document.body.classList.add("bestplay");
  hideDeath();
  document.body.classList.remove("killcam");
  holdBestPlay(reelWallTime(reel.clips, tape));
  const sampled = sampleTape(tape, reel.playT);
  viewFx = { nades: sampled.nades, clouds: sampled.clouds };
  applyReel(sampled.poses, reel.mvpId, true);
}

function holdBestPlay(wall: number) {
  if (net.role === "client" || match.phase !== "bestplay") return;
  match.endT = recapHoldFromReel(wall, match.endT);
}

function trySkipReel() {
  const solo = humanCount(match) <= 1;
  if (reel && time < reel.skipAt && !solo) return;
  if (!reel && !solo) return;
  if (reel) stopReel();
  else if (net.role !== "client") trySkipBestPlay(match);
  else net.sendEvent({ kind: "skipRecap" });
}

function stopReel() {
  document.body.classList.remove("bestplay");
  lastReelAds = false;
  ghost.visible = false;
  for (const b of bots) {
    b.root.rotation.order = "YXZ";
    poseStance(b.root, b.hp > 0 ? "stand" : "down");
    setPawnHeldVisible(b.root, true);
    b.root.visible = b.id !== possessId;
    restoreHead(b);
  }
  for (const r of remotes.values()) {
    poseStance(r.root, r.alive ? "stand" : "down");
    setPawnHeldVisible(r.root, true);
    r.root.visible = true;
  }
  for (const g of clientPawns.values()) setPawnHeldVisible(g, true);
  const recapOpen = match.phase === "bestplay";
  reel = null;
  reelPlayed = true;
  if (!recapOpen) return;
  if (net.role !== "client") concludeBestPlay(match);
  else net.sendEvent({ kind: "skipRecap" });
}

function applyViewSample(t: number, viewId: number, snap: boolean) {
  const sampled = sampleTape(tape, t);
  viewFx = { nades: sampled.nades, clouds: sampled.clouds };
  stepTape(t);
  applyReel(sampled.poses, viewId, snap);
}

function tickReel(dt: number) {
  if (!reel) {
    startReel();
    return;
  }
  if (reel.recap) {
    reel.playT += dt * (tape.frames.length < 2 ? 1 : PLAY_RATE);
    bestplayPace.textContent = time >= reel.skipAt || humanCount(match) <= 1 ? "Space to skip" : "Live";
    applyViewSample(reel.playT, reel.mvpId, false);
    if (reel.playT >= reel.endT) stopReel();
    return;
  }
  const live = inSlowWindow(reel.playT, reel.clips);
  reel.playT = advancePlayT(reel.playT, dt, reel.clips);
  bestplayPace.textContent =
    time >= reel.skipAt || humanCount(match) <= 1
      ? live
        ? "Live · Space to skip"
        : "10× · Space"
      : live
        ? "Live"
        : "10×";
  const n = killsReached(reel.playT, reel.clips);
  if (n > reel.shown) {
    const clip = reel.clips[n - 1]!;
    reel.shown = n;
    bestplayKill.textContent = `Kill ${n} / ${reel.clips.length}`;
    flashHit(true);
    bang(260, 0.08, 0.06);
    const poses = sampleTape(tape, clip.t).poses;
    const killer = poses.get(clip.killerId);
    const victim = poses.get(clip.victimId);
    if (killer && victim) {
      tracer(
        new THREE.Vector3(killer.x, killer.y + killer.eye, killer.z),
        new THREE.Vector3(victim.x, victim.y + victim.eye * 0.7, victim.z),
      );
    }
  }
  applyViewSample(reel.playT, reel.mvpId, false);
  if (reel.playT >= reel.endT) stopReel();
}

/** Playback runs at its own pace, so a pawn moves by the tape's clock rather than the frame's. */
let tapeStep = 0;
let tapeAt = 0;
function stepTape(t: number) {
  tapeStep = Math.max(0, t - tapeAt);
  tapeAt = t;
}
function animateTape(root: THREE.Group, p: Pose) {
  const stance = !p.alive ? "down" : p.eye < 0.9 ? "prone" : p.eye < 1.35 ? "crouch" : "stand";
  if (p.flash) kickPawn(root);
  animatePawn(root, tapeStep, { stance, aim: p.ads, pitch: p.pitch });
}

function poseTapePawn(root: THREE.Group, p: Pose, viewId: number) {
  const show = reelWorldPawnVisible(p.id, viewId);
  root.visible = show;
  root.position.set(p.x, p.y, p.z);
  root.rotation.order = "YXZ";
  root.rotation.y = p.yaw;
  animateTape(root, p);
  setPawnHeldVisible(root, show && isRifleId(p.weapon));
}

function applyReel(poses: Map<number, Pose>, mvpId: number, _snap: boolean) {
  const youTeam = slotById(match, playerId)?.team ?? "ember";
  setPawnCloth((ghost.userData.cloth as THREE.Mesh[]) ?? [ghost.userData.body], teamCloth(youTeam));
  if (!reelDrivesBotMeshes(net.role)) {
    for (const [id, g] of clientPawns) {
      const p = poses.get(id);
      if (!p) {
        g.visible = false;
        continue;
      }
      poseTapePawn(g, p, mvpId);
    }
    for (const b of bots) b.root.visible = false;
  } else {
    for (const b of bots) {
      const p = poses.get(b.id);
      if (!p) {
        b.root.visible = false;
        continue;
      }
      b.x = p.x;
      b.y = p.y;
      b.z = p.z;
      b.yaw = p.yaw;
      b.hp = p.alive ? 100 : 0;
      poseTapePawn(b.root, p, mvpId);
      restoreHead(b);
      setPawnCloth(b.cloth, p.alive ? teamCloth(b.team) : 0x2a3224);
    }
    for (const r of remotes.values()) {
      const p = poses.get(r.slotId);
      if (!p) {
        r.root.visible = r.slotId !== mvpId;
        if (r.slotId === mvpId) r.root.visible = false;
        continue;
      }
      poseTapePawn(r.root, p, mvpId);
    }
  }
  const you = poses.get(playerId);
  if (you && mvpId !== playerId) {
    ghost.visible = true;
    ghost.position.set(you.x, you.y, you.z);
    ghost.rotation.order = "YXZ";
    ghost.rotation.y = you.yaw;
    animateTape(ghost, you);
    setPawnHeldVisible(ghost, isRifleId(you.weapon));
  } else ghost.visible = false;
  hideViewSubject(mvpId);
  const cam = poses.get(mvpId);
  if (cam) {
    camera.position.set(cam.x, cam.y + cam.eye, cam.z);
    camera.rotation.order = "YXZ";
    camera.rotation.x = cam.pitch - cam.punchP * 0.018;
    camera.rotation.y = cam.yaw;
    camera.rotation.z = -cam.punchY * 0.02;
    applyReelHands(cam);
  }
}

function applyReelHands(cam: Pose) {
  const bashing = cam.bash > 0.02;
  const throwing = (cam.throw ?? 0) > 0.02;
  const nadeOn = isNade(cam.weapon as Weapon);
  const rifleOn = isRifleId(cam.weapon) && !bashing && !throwing;
  const kind: RifleId = rifleFromWeapon(cam.weapon);
  const camFov = cam.fov || (cam.ads ? RIFLES[kind].adsFov : 90);
  const zoom = adsZoomK(kind, camFov);
  const aiming = cam.ads && rifleOn;
  showRifle(kind, rifleOn && !glassHidesRifle(kind, aiming, zoom));
  setKarGlass(kind, aiming, zoom);
  knife.visible = (cam.weapon === "knife" || bashing) && !throwing;
  nadeView.visible = (nadeOn || throwing) && !bashing;
  if (nadeOn) paintNadeView(cam.weapon as NadeKind);
  if (bashing) poseKnifeSlash(knife, cam.bash);
  else poseKnifeRest(knife);
  const hold = rifles[kind];
  const rest = (cam.ads ? hold.adsPos : hold.hipPos).clone();
  const g = hold.root;
  const wrap = aiming && !!hold.adsGrip;
  g.position.copy(rest);
  g.position.z += cam.kick;
  g.rotation.x = wrap && hold.adsPitch != null ? hold.adsPitch : (cam.ads ? 0 : 0.1) - cam.punchP * (wrap ? 0 : 0.04);
  g.rotation.y = cam.ads ? 0 : 0.22;
  g.rotation.z = (cam.ads ? 0 : 0.06) + cam.punchY * (wrap ? 0 : 0.05);
  poseBolt(hold, 0);
  // Our own reload may have been cut off half way, with the clip still in the guide.
  poseAmmo(hold, RIFLES[kind].mag, RIFLES[kind].mag, 0);
  poseAdsMask(hold, wrap);
  hold.root.updateMatrixWorld(true);
  if (throwing) poseThrow(nadeView, cam.throw ?? 0, !!cam.throwDrop);
  else if (nadeOn && !bashing) {
    nadeView.rotation.set(0.1, 0.35, -0.12);
    nadeView.position.copy(NADE_REST);
    nadeView.visible = true;
  }
  hideRifleFlash();
  if (rifleOn) hold.flash.visible = cam.flash;
  poseHeldHands(hold, {
    aiming,
    rifleOn,
    boltK: 0,
    knifeOn: knife.visible,
    nadeOn: nadeView.visible,
    bash: cam.bash,
  });
  camera.fov = camFov;
  camera.updateProjectionMatrix();
  lastReelAds = cam.ads;
}

function tracer(from: THREE.Vector3, to: THREE.Vector3) {
  fx.tracer(from, to);
}

/** Nothing overhead, so weather lands here. */
function openSky(x: number, y: number, z: number) {
  return !rayShot(new THREE.Vector3(x, y + 0.2, z), UP, 40, world.colliders);
}
const UP = new THREE.Vector3(0, 1, 0);

function impact(point: THREE.Vector3, normal: THREE.Vector3, flesh: boolean, head: boolean) {
  const what = flesh ? "stone" : touch(point, normal, normal.y > 0.7 && openSky(point.x, point.y, point.z));
  fx.impact(point, normal, flesh, head, what);
  if (audio && hearing() && !flesh) strike(audio, point.x, point.z, what);
}

function sound() {
  audio ??= new AudioContext();
  if (audio.state === "suspended") void audio.resume();
  return audio;
}

/** Someone else's rifle: flash, tracer, wall strike, report, and the snap if it was close. */
function seeShot(from: THREE.Vector3, to: THREE.Vector3, flesh: boolean, hush = false) {
  const dir = to.clone().sub(from);
  const len = dir.length();
  if (len < 0.1) return;
  dir.multiplyScalar(1 / len);
  const muzzle = from.clone().addScaledVector(dir, 0.75);
  muzzle.y -= 0.1;
  fx.muzzle(muzzle, dir, false);
  fx.tracer(muzzle, to);
  if (!flesh) {
    const hit = rayShot(from, dir, len + 0.5, world.colliders);
    if (hit) impact(hit.point, hit.normal, false, false);
  } else fx.impact(to, dir.clone().negate(), true);
  if (hush || !hearing()) return;
  const ctx = sound();
  farShot(ctx, from.x, from.z);
  const eye = camera.getWorldPosition(new THREE.Vector3());
  const along = eye.clone().sub(from).dot(dir);
  if (along < 4 || along > len + 2) return;
  const gap = from.clone().addScaledVector(dir, along).sub(eye);
  const miss = gap.length();
  if (miss < 2.6) snapPast(ctx, THREE.MathUtils.clamp((gap.x * Math.cos(yaw) - gap.z * Math.sin(yaw)) / 2, -1, 1), 1 - miss / 3);
}

function hurtPlayer(amount: number, source: string, killerId?: number, force = false) {
  if (!alive || time < spawnProtectUntil) return;
  if (!force && rules.godmode) return;
  if (rules.oneShot) amount = Math.max(amount, 200);
  const victim = actorId();
  if (killerId != null) noteHit(killerId, victim, time);
  hp = Math.max(0, hp - amount);
  lastDamage = `−${amount} · ${source}`;
  hurtEl.style.opacity = "0.55";
  bang(70, 0.08, 0.05);
  if (hp <= 0) {
    alive = false;
    deadAt = time;
    killedBy = source;
    lastHit = "down";
    lastDamage = `Killed · ${source}`;
    if (possessId != null) {
      const b = bots.find((x) => x.id === possessId);
      if (b) {
        b.hp = 0;
        b.root.visible = true;
        b.root.rotation.x = 1.25;
      }
      possessId = null;
    }
    const vName = displayName(slotById(match, victim)?.name);
    if (killerId != null) frag(killerId, victim, vName, px, py, pz);
    else {
      if (victim === playerId) {
        line(playerId).deaths += 1;
        deaths = line(playerId).deaths;
      }
      markDead(match, victim, px, py, pz);
    }
    startKillCam(victim);
  }
}

/* ---------- Feel: what you carry, what you hear, what you are told ---------- */

const hurtDir = createHurtDir(document.querySelector<HTMLElement>("#hurt-dir")!);
const marks = createMarks(document.querySelector<HTMLElement>("#marks")!);
const pawnSteps = createPawnSteps();
const seenShots: SeenShot[] = [];
let lastBlast = { x: 0, y: 0, z: 0, at: -10 };
/** How many you faced when you became the last one up. 0 while you have company. */
let clutch = 0;
let carried = "";
let moved = { x: 0, z: 0 };
let wasGrounded = true;
let fellAt = 0;
let nextBeat = 0;
let nextWisp = 0;
const breaths = new Map<number, number>();
const clearTo = new Map<number, { at: number; ok: boolean }>();

/** Sway, bob, landings and the draw. Returns where the eyes are. */
function moveRig(dt: number) {
  const held = weapon === "rifle" ? rifleKind : weapon;
  if (held !== carried) {
    if (carried) {
      motion.raise();
      if (inMatch()) drawUp(sound(), weapon === "rifle" ? "rifle" : weapon === "knife" ? "knife" : "nade");
    }
    carried = held;
  }
  const dx = px - moved.x;
  const dz = pz - moved.z;
  moved = { x: px, z: pz };
  const jump = Math.hypot(dx, dz) > 1.2;
  const m = motion.tick(dt, {
    yaw,
    pitch,
    right: jump ? 0 : dx * Math.cos(yaw) - dz * Math.sin(yaw),
    ahead: jump ? 0 : -dx * Math.sin(yaw) - dz * Math.cos(yaw),
    grounded: grounded || air !== "",
    vy,
    ads,
    eye: eyeOff(),
    feet: py,
    amount: prefs.motion,
  });
  holdRig.position.set(m.x, m.y, m.z);
  holdRig.rotation.set(m.pitch, m.yaw, m.roll);
  return m;
}

/** Keep the last few shots, and push whoever they went into before anyone is posed. */
function noteShots(snap: Snapshot) {
  for (const s of snap.shots ?? []) {
    seenShots.push({ ...s, at: time });
    if (!s.flesh) continue;
    for (const g of clientPawns.values()) {
      if (Math.hypot(g.position.x - s.tx, g.position.z - s.tz) < 0.9 && Math.abs(g.position.y + 1 - s.ty) < 1.3) shovePawn(g, s.tx - s.x, s.tz - s.z);
    }
  }
  while (seenShots.length > 32) seenShots.shift();
}

/** You lost health. Say so, and point at whoever did it. */
function struck(amount: number) {
  if (inMatch()) takeHit(sound(), Math.min(1, 0.45 + amount / 110));
  const shot = whoHit(seenShots, { x: px, y: py, z: pz }, time, playerId);
  if (shot) return hurtDir.hit(shot, amount);
  if (time - lastBlast.at < 0.4 && Math.hypot(lastBlast.x - px, lastBlast.z - pz) < FRAG_R) return hurtDir.hit(lastBlast, amount);
  const side = slotById(match, actorId())?.team;
  const knifer = lastSnap?.pawns.find((p) => p.alive && p.team !== side && p.weapon === "knife" && Math.hypot(p.x - px, p.z - pz) < 3);
  if (knifer) hurtDir.hit(knifer, amount);
}

setKillHandler((k, chain) => {
  if (!inMatch()) return;
  flashHit(true);
  killThud(sound(), !!k.head, chain);
});

/** Once a frame, when the camera is settled. */
function senses(dt: number) {
  const live = inMatch() && !viewingTape() && !studio.on && !locker.on && showreel.mode === "off";
  hurtDir.tick(dt, { x: px, z: pz }, yaw, live && alive);
  const eye = camera.position;
  if (!live || !lastSnap) {
    marks.tick(camera, [], false);
    pawnSteps.clear();
    showSiteSigns(true);
    return;
  }
  const side = slotById(match, actorId())?.team;
  const cold = isCold();

  // A fall is only a landing if it lasted.
  if (!grounded) fellAt ||= time;
  else {
    if (!wasGrounded && alive && air === "" && time - fellAt > 0.28) {
      const feet = new THREE.Vector3(px, py, pz);
      const what = touch(feet, UP, openSky(px, py, pz));
      land(sound(), what, Math.min(1, 0.5 + (time - fellAt) * 0.5));
      fx.scuff(feet, what, 2);
    }
    fellAt = 0;
  }
  wasGrounded = grounded;

  for (const p of lastSnap.pawns) {
    const g = clientPawns.get(p.id);
    if (!g || !p.alive || p.absent || (p.netId ?? 0) === net.peerId || !g.visible) continue;
    const at = g.position;
    const d = Math.hypot(at.x - eye.x, at.y - eye.y, at.z - eye.z);
    const stride = pawnSteps.tick(p.id, Number(g.userData.gait) || 0);
    if (stride && d < 30 && !p.prone && !lastSnap.royale?.kits[p.id]?.air) {
      const what = touch(at, UP, openSky(at.x, at.y, at.z));
      const wall = !hasLos(eye.x, eye.y, eye.z, at.x, at.y + 1.3, at.z, world.colliders);
      farStep(sound(), at.x, at.z, what, stepGain(p) * (p.team === side ? 0.45 : 1), wall);
      fx.scuff(at, what, 1);
    }
    if (cold && d < 26) {
      const n = Math.floor((time + p.id * 1.37) / 2.9);
      if (breaths.get(p.id) !== n) {
        breaths.set(p.id, n);
        const ahead = new THREE.Vector3(-Math.sin(g.rotation.y), 0, -Math.cos(g.rotation.y));
        fx.breath(new THREE.Vector3(at.x, at.y + (p.prone ? 0.35 : p.crouch ? 1.12 : 1.6), at.z).addScaledVector(ahead, 0.2), ahead);
      }
    }
  }

  if (alive && weapon === "rifle" && time - lastFire < 1.5 && time > nextWisp && liveRifle().root.visible) {
    nextWisp = time + 0.045;
    fx.wisp(liveRifle().flash.getWorldPosition(new THREE.Vector3()), (1 - (time - lastFire) / 1.5) * (ads ? 0.45 : 1));
  }

  if (alive && hp <= 34 && time > nextBeat) {
    nextBeat = time + 0.72 + (hp / 34) * 0.4;
    heartbeat(sound(), 1 - hp / 60);
  }
  if (!alive) hushReload();

  const fighting = match.phase === "live" || match.phase === "planted";
  const br = !!lastSnap.royale;
  if (fighting && alive && !br && !clutch) {
    const mine = match.slots.filter((s) => s.team === side);
    const foes = match.slots.filter((s) => s.team !== side && s.alive).length;
    if (mine.length > 1 && foes > 0 && mine.filter((s) => s.alive).length === 1) {
      clutch = foes;
      setCallout("Last one standing", foes === 1 ? "One of them left" : `${foes} of them left`);
      lastUp(sound());
    }
  }

  const list: Mark[] = [];
  const away = (q: { x: number; z: number }) => `${Math.round(Math.hypot(q.x - px, q.z - pz))} m`;
  if (alive) {
    for (const n of lastSnap.nades ?? []) {
      if (n.kind !== "frag" || time - lastThrow < 0.8) continue;
      const d = Math.hypot(n.x - px, n.y - py, n.z - pz);
      if (d < FRAG_R + 1.5) list.push({ key: `f${list.length}`, kind: "frag", at: { x: n.x, y: n.y + 0.3, z: n.z }, label: "Grenade", pin: true });
    }
  }
  const mark = alive && prefs.markers && !br && (fighting || match.phase === "freeze");
  if (mark) {
    for (const p of lastSnap.pawns) {
      const g = clientPawns.get(p.id);
      if (!g || !p.alive || p.absent || p.team !== side || (p.netId ?? 0) === net.peerId) continue;
      const at = { x: g.position.x, y: g.position.y + (p.prone ? 0.8 : p.crouch ? 1.55 : 2.02), z: g.position.z };
      let look = clearTo.get(p.id);
      if (!look || time - look.at > 0.25) clearTo.set(p.id, (look = { at: time, ok: hasLos(eye.x, eye.y, eye.z, at.x, at.y, at.z, world.colliders) }));
      const near = Math.hypot(at.x - px, at.z - pz) < 24;
      list.push({ key: `m${p.id}`, kind: "mate", at, label: near ? displayName(p.name) : "", dim: !look.ok, team: p.team });
    }
    const wire = match.wire;
    if (wire.mode !== "carried") {
      list.push({ key: "wire", kind: "wire", at: { x: wire.x, y: wire.y + 0.7, z: wire.z }, label: wire.mode === "planted" ? "The Wire" : "Wire dropped", sub: away(wire), pin: true });
    }
    if (wire.mode !== "planted") {
      for (const s of world.sites) {
        const c = siteCentroid(sitePads(s));
        list.push({ key: `s${s.id}`, kind: "site", at: { x: c.x, y: s.y + 2.3, z: c.z }, label: s.call, sub: away(c) });
      }
    }
  }
  showSiteSigns(!mark);
  marks.tick(camera, list, ads);
}

/** The signs hanging in the world would double up with the ones on screen. */
function showSiteSigns(on: boolean) {
  for (const o of siteSigns()) o.visible = on;
}

// A menu that answers. Silent until the page has made a sound of its own.
for (const [type, press] of [["click", true], ["pointerover", false]] as const) {
  addEventListener(type, (e) => {
    const b = (e.target as HTMLElement | null)?.closest?.("button, select, [role=button]");
    if (!b || locked || (b as HTMLButtonElement).disabled) return;
    if (press) uiTick(sound(), true);
    else if (audio && !b.contains((e as PointerEvent).relatedTarget as Node | null)) uiTick(audio, false);
  }, true);
}

function roundSpawn() {
  const you = slotById(match, playerId);
  const planter = plantingTeam(match);
  const list = you && you.team === planter ? world.plantSpawns : world.watchSpawns;
  const spawn = list[2]!;
  possessId = null;
  specId = null;
  killCam = null;
  freeLook = false;
  document.body.classList.remove("killcam");
  prone = false;
  diveT = 0;
  diveVx = 0;
  diveVz = 0;
  hp = HP_MAX;
  alive = true;
  mag = magCap();
  reloading = 0;
  weapon = "rifle";
  bashT = 0;
  clearFire(fireQ);
  px = spawn.x;
  py = spawn.y;
  pz = spawn.z;
  vy = 0;
  yaw = spawnYaw(spawn, world);
  pitch = 0;
  lean = 0;
  lastDamage = "No damage taken";
  lastHit = "—";
  spawnProtectUntil = time + 1.2;
  nadeBag = { ...NADE_MAX };
  nadeKind = "smoke";
  throwT = 0;
  throwHeld = null;
  paintNadeView();
  flashT = 0;
  stunT = 0;
  restoreHomeSeats(match, remotes);
  setRoundResult(null);
  hideDeath();
  resetBots(bots, world, match);
  for (const r of remotes.values()) {
    const list = r.team === planter ? world.plantSpawns : world.watchSpawns;
    const spawnAt = list[r.slotId % list.length]!;
    r.x = spawnAt.x;
    r.y = spawnAt.y;
    r.z = spawnAt.z;
    r.vy = 0;
    r.hp = 100;
    r.alive = true;
    r.root.position.copy(spawnAt);
    r.root.rotation.set(0, spawnYaw(spawnAt, world), 0);
    r.root.visible = true;
    r.nades = fullNades();
    r.throw = 0;
    r.throwDrop = false;
    restorePawnHead(r.root);
  }
  clearTape(tape);
  lastRecord = -1;
  ghost.visible = false;
  for (const b of bots) b.root.visible = true;
  const dock = calloutAt(spawn.x, spawn.z, spawn.y);
  if (onRoyaleMap()) return;
  showSpawn(
    you && you.team === planter
      ? `${dock} · you carry the Bomb`
      : `${dock} · hold ${world.sites[0]?.name ?? "A"} and ${world.sites[1]?.name ?? "B"}`,
    time,
  );
}

function botShoot(from: THREE.Vector3, dir: THREE.Vector3, target: { id: number; team: string }, shooterId: number) {
  if (isCow(shooterId)) return;
  interruptPlant(match, shooterId);
  const worldHit = rayShot(from, dir, 80, world.colliders);
  if (inMatch()) farShot(sound(), from.x, from.z);
  fx.muzzle(from.clone().addScaledVector(dir, 0.7), dir, false);
  const shooter = nearestBot(from);
  const where = calloutAt(from.x, from.z);
  const name = shooter ? `${slotById(match, shooter.id)?.name ?? "Rifle"} · ${where}` : `Rifle · ${where}`;
  const extra: LiveBody[] = [
    {
      id: actorId(),
      team: slotById(match, actorId())?.team ?? "ember",
      x: px + Math.cos(yaw) * lastLeanM,
      y: py,
      z: pz - Math.sin(yaw) * lastLeanM,
      alive,
    },
  ];
  if (shotPeople(from, dir, worldHit, shooterId, from, { extra, shooterName: name })) return;
  if (worldHit) {
    impact(worldHit.point, worldHit.normal, false, false);
    tracer(from, worldHit.point);
  } else {
    tracer(from, from.clone().addScaledVector(dir, 30));
  }
}

function playBlast(x: number, y: number, z: number, big = false) {
  const d = Math.hypot(x - camera.position.x, y - camera.position.y, z - camera.position.z);
  if (hearing()) explosion(sound(), x, z, big);
  if (alive && inMatch()) deafen(sound(), Math.max(0, 1 - d / (big ? 30 : 11)));
  blastFlash = Math.max(blastFlash, (big ? 1 : 0.55) * Math.max(0, 1 - d / (big ? 40 : 14)));
  lens.kick = Math.max(lens.kick, big ? 1.6 : Math.max(0, 1 - d / 20));
  fx.blast(new THREE.Vector3(x, y, z), big, d);
}

function nadeLos(x: number, y: number, z: number) {
  camera.updateMatrixWorld();
  const eye = new THREE.Vector3();
  camera.getWorldPosition(eye);
  const dest = new THREE.Vector3(x, y + 0.2, z);
  const dir = dest.clone().sub(eye);
  const dist = dir.length();
  if (dist < 0.2) return true;
  dir.multiplyScalar(1 / dist);
  const hit = rayShot(eye, dir, dist - 0.15, world.colliders);
  return !hit;
}

function applyNadePop(pop: NadePop, fxOnly = false) {
  const pos = new THREE.Vector3(pop.x, pop.y, pop.z);
  if (pop.kind === "frag") {
    playBlast(pop.x, pop.y, pop.z);
    if (fxOnly) return;
    const dYou = Math.hypot(px - pop.x, py - pop.y, pz - pop.z);
    if (alive && dYou < FRAG_R) {
      const fall = 1 - dYou / FRAG_R;
      hurtPlayer(Math.round(20 + 80 * fall), "Frag");
    }
    for (const b of bots) {
      if (b.hp <= 0) continue;
      const d = Math.hypot(b.x - pop.x, b.y - pop.y, b.z - pop.z);
      if (d < FRAG_R) {
        const fall = 1 - d / FRAG_R;
        if (hurtBot(b, Math.round(30 + 90 * fall), time)) markDead(match, b.id, b.x, b.y, b.z);
      }
    }
    return;
  }
  if (pop.kind === "flash") {
    bang(880, 0.08, 0.12);
    fx.pop(pos, "flash");
    if (!alive) return;
    const look = new THREE.Vector3();
    camera.getWorldDirection(look);
    const to = pos.clone().sub(new THREE.Vector3(px, py + eyeOff(), pz));
    const dist = to.length();
    if (dist > 28 || !nadeLos(pop.x, pop.y, pop.z)) return;
    to.normalize();
    const facing = Math.max(0, look.dot(to));
    const power = (1 - dist / 28) * (0.35 + 0.65 * facing);
    if (power > 0.12) {
      flashT = Math.max(flashT, 0.6 + power * 2.4);
      if (inMatch()) deafen(sound(), power * 0.85);
    }
    return;
  }
  if (pop.kind === "stun") {
    bang(180, 0.18, 0.1);
    fx.pop(pos, "stun");
    if (alive) {
      const dist = Math.hypot(px - pop.x, py - pop.y, pz - pop.z);
      const hold = dist > STUN_R || !nadeLos(pop.x, pop.y, pop.z) ? 0 : stunDuration(dist);
      if (hold > 0) stunT = Math.max(stunT, hold);
    }
    if (fxOnly) return;
    for (const b of bots) {
      if (b.hp <= 0) continue;
      const d = Math.hypot(b.x - pop.x, b.y - pop.y, b.z - pop.z);
      const hold = stunDuration(d);
      if (hold <= 0) continue;
      b.stunUntil = Math.max(b.stunUntil, time + hold);
      b.aim = false;
      b.seeT = 0;
    }
  }
}

function detonateWire(x: number, y: number, z: number) {
  playBlast(x, y, z, true);
  const plant = plantingTeam(match);
  const you = slotById(match, playerId);
  if (you && you.team !== plant && alive) {
    if (Math.hypot(px - x, py - y, pz - z) < tuning.blastR) hurtPlayer(200, "The Bomb");
  }
  for (const b of bots) {
    if (b.hp <= 0 || b.team === plant) continue;
    if (Math.hypot(b.x - x, b.y - y, b.z - z) < tuning.blastR && hurtBot(b, 200, time)) {
      markDead(match, b.id, b.x, b.y, b.z);
    }
  }
}

function maxLean(desired: number, height: number) {
  if (Math.abs(desired) < 0.01) return 0;
  const sign = Math.sign(desired);
  let lo = 0;
  let hi = Math.abs(desired);
  const rightX = Math.cos(yaw);
  const rightZ = -Math.sin(yaw);
  for (let i = 0; i < 8; i++) {
    const mid = (lo + hi) / 2;
    const ox = rightX * mid * sign;
    const oz = rightZ * mid * sign;
    const t = collideXZ(world.colliders, px + ox, pz + oz, RADIUS, py + 0.1, py + height);
    if (Math.hypot(t.x - (px + ox), t.z - (pz + oz)) <= 0.04) lo = mid;
    else hi = mid;
  }
  return lo * sign;
}

function remoteFire(r: Remote): boolean {
  const kind: RifleId = rifleFromWeapon(r.weapon);
  if (time - r.lastFire < RIFLES[kind].cycle) return false;
  if (r.weapon === "knife" || r.weapon === "smoke" || r.weapon === "frag" || r.weapon === "stun" || r.weapon === "flash") return false;
  r.lastFire = time;
  interruptPlant(match, r.slotId);
  const origin = new THREE.Vector3(r.x, r.y + (r.crouch ? 1.1 : 1.64), r.z);
  const dir = new THREE.Vector3(
    -Math.sin(r.yaw) * Math.cos(r.pitch),
    -Math.sin(r.pitch),
    -Math.cos(r.yaw) * Math.cos(r.pitch),
  ).normalize();
  const worldHit = rayShot(origin, dir, 120, world.colliders);
  if (inMatch()) farShot(sound(), origin.x, origin.z);
  fx.muzzle(origin.clone().addScaledVector(dir, 0.7), dir, false);
  const extra: LiveBody[] = [
    {
      id: actorId(),
      team: slotById(match, actorId())?.team ?? "ember",
      x: px,
      y: py,
      z: pz,
      alive,
    },
  ];
  if (shotPeople(origin, dir, worldHit, r.slotId, origin, { extra, shooterName: r.name })) return true;
  if (worldHit) {
    impact(worldHit.point, worldHit.normal, false, false);
    tracer(origin, worldHit.point);
  }
  return true;
}

function nearestBot(from: THREE.Vector3): Bot | undefined {
  let best = Infinity;
  let found: Bot | undefined;
  for (const b of bots) {
    if (b.hp <= 0) continue;
    const d = Math.hypot(b.x - from.x, b.z - from.z);
    if (d < best) {
      best = d;
      found = b;
    }
  }
  return found;
}

/** Aimed, the open bolt would be in your eye: the rifle comes off the cheek, out and down, and back. */
function dipForBolt(g: THREE.Object3D, k: number) {
  if (k <= 0 || k >= 1) return;
  const w = THREE.MathUtils.smoothstep(k, 0.02, 0.2) * (1 - THREE.MathUtils.smoothstep(k, 0.78, 0.98));
  g.position.x += w * 0.035;
  g.position.y -= w * 0.075;
  g.position.z -= w * 0.15;
  g.rotation.x += w * 0.1;
  g.rotation.y += w * 0.1;
  g.rotation.z -= w * 0.12;
}

/** First-person rifle for the reel, driven by the bot whose eyes we borrow. */
const reelHold = new THREE.Vector3(0.2, -0.2, -0.4);

function poseReelRifle(pov: { aim: boolean; since: number }, dt: number) {
  const hold = rifles.kar;
  showRifle("kar", true);
  reelHold.lerp(pov.aim ? hold.adsPos : hold.hipPos, Math.min(1, dt * 12));
  hold.root.position.copy(reelHold);
  const kick = Math.max(0, 1 - pov.since / 0.22);
  hold.root.position.z += kick * 0.02;
  hold.root.rotation.set((pov.aim ? 0 : 0.1) + kick * 0.05, pov.aim ? 0 : 0.22, pov.aim ? 0 : 0.06);
  hold.flash.visible = pov.since < 0.04;
  const boltK = THREE.MathUtils.clamp((pov.since - 0.2) / 1.05, 0, 1) % 1;
  if (pov.aim) dipForBolt(hold.root, boltK);
  poseBolt(hold, boltK);
  poseAmmo(hold, RIFLES.kar.mag, RIFLES.kar.mag, 0);
  hold.root.updateMatrixWorld(true);
  poseHeldHands(hold, { aiming: pov.aim, rifleOn: true, boltK, knifeOn: false, nadeOn: false, bash: 0 });
}

const showreel = new Showreel({
  scene,
  camera,
  world: () => world,
  mapId: () => (customSpec ? "" : mapId),
  loadMap: (id) => loadMap(id, true),
  shot: (from, to, flesh, hush) => seeShot(from, to, flesh, hush),
  blast: (x, y, z) => playBlast(x, y, z, true),
  smoke: (at) => dropSmoke(scene, at),
  onEnd: () => stopBed(),
});

let last = performance.now();
function frame(now: number) {
  // Booked first: one bad frame must not stop the game for good.
  requestAnimationFrame(frame);
  if (serverGone(
    (document.body.classList.contains("started") ||
      document.body.classList.contains("joined") ||
      document.body.classList.contains("spectating")) &&
      net.status !== "offline",
    lastBeat,
    now,
  )) {
    leaveToLobby();
  }
  const dt = Math.min(0.05, (now - last) / 1000);
  last = now;
  time += dt;

  if (cowId != null && time >= cowUntil) explodeCow();
  refreshCows();
  for (const [id, mesh] of cowMeshes) {
    let cx = px;
    let cy = py;
    let cz = pz;
    if (id !== playerId && id !== possessId) {
      const p = lastSnap?.pawns.find((t) => t.id === id);
      const b = bots.find((t) => t.id === id);
      const r = [...remotes.values()].find((t) => t.slotId === id);
      if (p) {
        cx = p.x;
        cy = p.y;
        cz = p.z;
      } else if (b) {
        cx = b.x;
        cy = b.y;
        cz = b.z;
      } else if (r) {
        cx = r.x;
        cy = r.y;
        cz = r.z;
      }
    }
    mesh.position.set(cx, cy, cz);
    mesh.rotation.y = time * 3;
    mesh.scale.setScalar(1 + Math.sin(time * 18) * 0.04);
    mesh.visible = id !== playerId || reel !== null;
    hideCowPawn(id, true);
  }

  const isClient = net.role === "client";
  if (isClient && lastSnap) applyMatchSnap(match, lastSnap);
  const reeling = match.phase === "bestplay";
  const froze = roundFrozen(match.phase);
  const combatLock = !roundCombatOpen(match.phase);

  if (weapon !== "rifle") clearFire(fireQ);
  else if (mouseDown && !fireQ.held) pressFire(fireQ);
  const wantShot = !studio.on && weapon === "rifle" && fireWantsShot(fireQ);
  if (locked && alive && wantShot && !combatLock && bashT <= 0) tryFire();
  if (!keys.has("KeyF")) plantBroke = false;
  const wantUse = locked && alive && keys.has("KeyF") && !isCow(playerId) && !plantBroke;
  const youTeamNow = slotById(match, actorId())?.team ?? "ember";
  const rooted = isWireRooted(
    match,
    { id: actorId(), team: youTeamNow, x: px, y: py, z: pz, alive, holdingUse: wantUse },
    (site, x, z, y) => inSite(world, site, x, z, y),
  ) || (wantUse && !!myKit() && boxInReach() >= 0);

  crouch = !studio.on && locked && alive && !prone && keys.has("KeyC");
  leanInput = 0;
  if (locked && alive && keys.has("KeyQ")) leanInput -= 1;
  if (locked && alive && keys.has("KeyE")) leanInput += 1;
  ads = locked && alive && weapon === "rifle" && adsMouse;
  document.body.classList.toggle("ads", ads);
  if (diveT > 0) diveT = Math.max(0, diveT - dt);
  if (bashT > 0) bashT = Math.max(0, bashT - dt);
  if (boltT > 0) boltT = Math.max(0, boltT - dt);
  if (throwT > 0) {
    throwT = Math.max(0, throwT - dt);
    if (throwT <= 0) finishThrow();
  }
  if (flashT > 0) flashT = Math.max(0, flashT - dt);
  if (stunT > 0) stunT = Math.max(0, stunT - dt);

  if (reloading > 0) {
    reloading -= dt;
    if (reloading <= 0) {
      reloading = 0;
      const k = myKit();
      mag = k ? Math.max(mag, k.mags[gunHand] ?? 0, Math.min(magCap(), mag + k.ammo)) : magCap();
      if (!fireQ.held) fireQ.queued = false;
    }
  }

  const height = bodyH();
  let stanceMul = prone ? (diveT > 0 ? 1.12 : 0.36) : crouch ? 0.55 : 1;
  if (weapon === "knife" && !ads) stanceMul *= 1.25;
  if (stunT > 0) stanceMul *= 0.42;
  const speed = tuning.walk * stanceMul * (ads ? tuning.adsSlow : 1);
  const gh = groundHeight(world.colliders, px, pz, RADIUS, py);
  grounded = py <= gh + 0.06 && vy <= 0.2;
  let floor = gh;

  if (alive && myKit() && air === "plane") {
    walking = false;
    grounded = false;
    [px, py, pz] = [royale.plane.x, PLANE_Y, royale.plane.z];
    predHist.length = 0;
  } else if (alive && myKit() && air) {
    walking = false;
    grounded = false;
    crouch = prone = ads = false;
    const a = { x: px, y: py, z: pz, vy, air };
    airStep(a, yaw, locked ? keys : [], dt, world.colliders, world.bounds);
    ({ x: px, y: py, z: pz, vy } = a);
    if (a.air !== air && a.air === "chute") chuteOpen(sound());
    if (!a.air) {
      landedAt = time;
      bang(80, 0.12, 0.14);
    }
    air = a.air;
    jumpHeld = true;
  } else if (!studio.on && alive && !froze && locked) {
    const forwardX = -Math.sin(yaw);
    const forwardZ = -Math.cos(yaw);
    const rightX = Math.cos(yaw);
    const rightZ = -Math.sin(yaw);
    let wx = 0;
    let wz = 0;
    if (locked && !rooted) {
      if (keys.has("KeyW")) {
        wx += forwardX;
        wz += forwardZ;
      }
      if (keys.has("KeyS")) {
        wx -= forwardX;
        wz -= forwardZ;
      }
      if (keys.has("KeyD")) {
        wx += rightX;
        wz += rightZ;
      }
      if (keys.has("KeyA")) {
        wx -= rightX;
        wz -= rightZ;
      }
    }
    const len = Math.hypot(wx, wz);
    walking = len > 0 && alive;
    if (len > 0 && alive) {
      const n = walkMove(
        world.colliders,
        { x: px, y: py, z: pz },
        (wx / len) * speed * dt,
        (wz / len) * speed * dt,
        RADIUS,
        height,
        grounded,
      );
      if (n.y > py) floor = n.y;
      px = n.x;
      pz = n.z;
    }
    if (diveT > 0 || (prone && (Math.abs(diveVx) > 0.2 || Math.abs(diveVz) > 0.2))) {
      const n = collideXZ(
        world.colliders,
        px + diveVx * dt,
        pz + diveVz * dt,
        RADIUS,
        py + 0.04,
        py + height,
      );
      px = n.x;
      pz = n.z;
      const damp = grounded ? 6 : 1.6;
      diveVx += (0 - diveVx) * Math.min(1, dt * damp);
      diveVz += (0 - diveVz) * Math.min(1, dt * damp);
    }
    if (locked && alive && grounded && keys.has("Space") && !jumpHeld && !rooted) {
      if (prone) {
        prone = false;
        vy = jumpSpeed() * 0.82;
      } else vy = jumpSpeed();
      grounded = false;
    }
    jumpHeld = keys.has("Space");
    if (grounded && vy <= 0) {
      py = floor;
      vy = 0;
    } else {
      vy += -tuning.gravity * dt;
      py += vy * dt;
      const g2 = groundHeight(world.colliders, px, pz, RADIUS, py);
      if (py < g2) {
        py = g2;
        vy = 0;
        grounded = true;
      }
    }
    if (py < -3.2) {
      py = -2.2;
      vy = 0;
    }
  } else {
    walking = false;
  }

  if (isClient && alive && !studio.on) {
    pushPred(predHist, { t: performance.now(), x: px, y: py, z: pz });
  }

  tickSteps({
    x: px,
    z: pz,
    grounded,
    moving: walking,
    crouch,
    ads,
    prone,
  }, (side, gain) => {
    if (inMatch()) ownStep(sound(), touch(new THREE.Vector3(px, py, pz), UP, openSky(px, py, pz)), gain, side === "left" ? -1 : 1);
  });

  if (roundCombatOpen(match.phase) && !viewingTape() && time - lastRecord >= 1 / 20) {
    recordSnap();
  }

  if (smokeHeld && isNade(weapon) && alive && !combatLock) smokeCharge = Math.min(1, smokeCharge + dt / 0.85);
  else if (!smokeHeld) smokeCharge = 0;

  const fightEye = py + eyeOff();
  const fighters = [
    {
      id: actorId(),
      team: slotById(match, actorId())?.team ?? "ember" as const,
      x: px + Math.cos(yaw) * lastLeanM,
      y: fightEye,
      z: pz - Math.sin(yaw) * lastLeanM,
      alive,
    },
    ...bots.map((b) => ({
      id: b.id,
      team: b.team,
      x: b.x,
      y: b.y + botEye(b),
      z: b.z,
      alive: b.hp > 0 && b.id !== possessId,
    })),
    ...[...remotes.values()].map((r) => ({
      id: r.slotId,
      team: r.team,
      x: r.x,
      y: r.y + 1.5,
      z: r.z,
      alive: r.alive,
    })),
  ];
  if (!reeling && !isClient && inMatch()) {
    botCutting = updateBots(
      bots,
      dt,
      time,
      world.colliders,
      world,
      match,
      fighters,
      combatLock,
      botShoot,
      smokeBlocksLos,
      skipAi(),
      rules.botSkill,
      (b, kind, dir, power) => throwSmoke(scene, new THREE.Vector3(b.x, b.y + 1.5, b.z), dir, power, kind, b.id),
    ).cutting;
  }

  if (!isClient && !studio.on && !locker.on && inMatch()) {
  const youSeat = slotById(match, playerId);
  markSeatsFromBodies(
    match,
    livingSeatIds({
      local: { id: playerId, alive },
      bots,
      remotes: remotes.values(),
      possessId,
    }),
  );
  tickMatch(match, dt, {
    living: (team) =>
      countLiving(
        team,
        combatBodies({
          local: youSeat ? { team: youSeat.team, alive } : null,
          bots,
          remotes: remotes.values(),
          possessId,
        }),
      ),
    inSite: (id, x, z, y) => inSite(world, id, x, z, y),
    holdingUse: wantUse,
    actor: {
      id: actorId(),
      team: slotById(match, actorId())?.team ?? "ember",
      x: px,
      y: py,
      z: pz,
      alive,
      fired: plantBroke,
    },
    actors: [
      {
        id: actorId(),
        team: slotById(match, actorId())?.team ?? "ember",
        x: px,
        y: py,
        z: pz,
        alive,
        holdingUse: wantUse,
        fired: plantBroke,
      },
      ...[...remotes.values()].map((r) => ({
        id: r.slotId,
        team: r.team,
        x: r.x,
        y: r.y,
        z: r.z,
        alive: r.alive,
        holdingUse: !!r.input.use && !r.input.fire,
        fired: !!r.input.fire,
      })),
    ],
    spawnPlant: world.plantSpawns[2]!,
    onDetonate: detonateWire,
    botCutting,
    skipRecap: !rules.highlights,
  });
  }

  if (inMatch() && match.phase === "live" && seenPhase === "freeze" && !lastSnap?.royale) roundLive(sound());
  if (inMatch() && match.phase === "settle" && seenPhase !== "settle") {
    if (isClient && match.endText === "The Bomb ran out") playBlast(match.wire.x, match.wire.y, match.wire.z, true);
    if (match.endText === "The Bomb was cut") wireDead(sound(), match.wire.x, match.wire.z);
    const you = slotById(match, playerId);
    const win = !!you && match.lastWinner === you.team;
    setRoundResult(win ? "Round Victory!" : "Round Loss!", win, win && alive && clutch > 0 ? `Clutch, 1 against ${clutch}` : "");
    roundOver(sound(), win);
  }
  if (inMatch() && match.phase === "bestplay" && seenPhase !== "bestplay") {
    recordSnap();
    setRoundResult(null);
    reelPlayed = false;
  }
  if (inMatch() && match.phase === "planted" && seenPhase !== "planted") {
    wireArmed(sound(), match.wire.x, match.wire.z);
    const you = slotById(match, playerId);
    const win = !!you && you.team === plantingTeam(match);
    setRoundResult("Bomb planted", win);
    plantBannerUntil = time + 3.4;
  }
  const holdingPlant = match.wire.plantHold > 0.02 && (match.phase === "live" || match.phase === "planted");
  const youCut = slotById(match, playerId);
  const watchCut = watchingTeam(match);
  const holdingUseNow = wantUse;
  const cutNow = {
    phase: match.phase,
    wireMode: match.wire.mode,
    watchTeam: watchCut,
    wx: match.wire.x,
    wy: match.wire.y,
    wz: match.wire.z,
  };
  let remoteCutting = false;
  if (cutNow.phase === "planted" && cutNow.wireMode === "planted") {
    for (const r of remotes.values()) {
      if (
        isActivelyCutting({
          ...cutNow,
          holdingUse: r.input.use,
          alive: r.alive,
          cutterTeam: r.team,
          x: r.x,
          y: r.y,
          z: r.z,
        })
      ) {
        remoteCutting = true;
        break;
      }
    }
  }
  const holdingCut =
    isActivelyCutting({
      ...cutNow,
      holdingUse: holdingUseNow,
      alive,
      cutterTeam: youCut?.team ?? "",
      x: px,
      y: py,
      z: pz,
    }) ||
    (cutNow.phase === "planted" && cutNow.wireMode === "planted" && botCutting) ||
    remoteCutting;
  tickHoldSound(holdSound, { holdingPlant, holdingCut, dt }, {
    playCutStart: () => inMatch() && wireOpen(sound(), match.wire.x, match.wire.z),
    playPlantStart: () => inMatch() && wireSetDown(sound(), match.wire.x, match.wire.z),
    playHoldTick: (cutting) => {
      if (!inMatch()) return;
      const { x, z, plantHold, cutHold } = match.wire;
      if (cutting) wireSnip(sound(), x, z, Math.min(1, cutHold / tuning.cut));
      else wireWind(sound(), x, z, Math.min(1, plantHold / tuning.plant));
    },
  });
  if (match.phase === "planted") {
    const sec = Math.max(0, Math.ceil(match.bombTime));
    if (lastBombSec >= 0 && sec < lastBombSec && inMatch()) wireTick(sound(), match.wire.x, match.wire.z, sec);
    lastBombSec = sec;
  } else lastBombSec = -1;
  if (plantBannerUntil && time > plantBannerUntil) {
    if (match.phase === "planted") setRoundResult(null);
    plantBannerUntil = 0;
  }
  if (match.phase === "freeze" && seenPhase !== "freeze") {
    clutch = 0;
    motion.reset();
    setRoundResult(null);
    plantBroke = false;
    if (isClient) {
      clearTape(tape);
      lastRecord = -1;
      nadeBag = { ...NADE_MAX };
      killedBy = "";
      lastDamage = "No damage taken";
      for (const g of clientPawns.values()) restorePawnHead(g);
      plantBannerUntil = 0;
      lastBombSec = -1;
    }
  }
  if (noteUntil && time > noteUntil) {
    setRoundResult(null);
    noteUntil = 0;
  }
  if (inMatch() && lastSnap?.royale && match.phase === "ending" && seenPhase !== "ending") {
    const won = lastSnap.royale.winner === playerId;
    setBigNote(won ? "Last one standing" : "It is over", won ? "You win" : match.endText.replace(/ (is the last one standing|was out in front)$/, " wins"), won ? `${kills} ${kills === 1 ? "kill" : "kills"}` : "", won);
    noteUntil = time + 3.4;
    roundOver(sound(), won);
  }
  seenPhase = match.phase;

  if (!inMatch()) {
    if (reel) stopReel();
    if (killCam) stopKillCam();
  } else if (match.phase === "bestplay") {
    if (killCam) tickKillCam(dt);
    else if (rules.highlights && !reelPlayed) tickReel(dt);
    else if (reel) stopReel();
  } else if (reel) {
    stopReel();
  } else if (killCam) {
    tickKillCam(dt);
  }
  const watching = viewingTape();
  document.body.classList.toggle("ads", watching ? lastReelAds : ads);

  if (net.role === "host" && !reeling) {
    for (const r of remotes.values()) {
      const cowPawn = isCow(r.slotId);
      const rooted = isWireRooted(
        match,
        {
          id: r.slotId,
          team: r.team,
          x: r.x,
          y: r.y,
          z: r.z,
          alive: r.alive,
          holdingUse: !!r.input.use && !r.input.fire,
        },
        (site, x, z, y) => inSite(world, site, x, z, y),
      );
      tickRemote(r, dt, time, world, froze, rooted);
      if (r.input.fire && !r.fireQ.held) pressFire(r.fireQ);
      else if (!r.input.fire && r.fireQ.held) releaseFire(r.fireQ);
      if (fireWantsShot(r.fireQ) && r.alive && !combatLock && !cowPawn && remoteFire(r)) consumeFire(r.fireQ);
    }
  }

  if (isClient && lastSnap && net.peerId != null) {
    applyMatchSnap(match, lastSnap);
    const snapMap = lastSnap.mapId;
    if (!studio.on && !locker.on && snapMap && snapMap !== mapId && !lastSnap.mapCustom && ALL_MAPS.some((m) => m.id === snapMap)) {
      loadMap(snapMap);
    }
    if (snapSeq !== appliedSeq) noteShots(lastSnap);
    if (!viewingTape() && !studio.on && !locker.on) {
      syncClientPawns(scene, lastSnap.pawns, net.peerId, clientPawns, dt, {
        forceSnap: lastSnap.round !== seenRound,
        now: performance.now(),
        snapAt: lastBeat,
        snapSeq,
      });
      for (const p of lastSnap.pawns) {
        if ((p.netId ?? 0) === net.peerId) continue;
        const g = clientPawns.get(p.id);
        if (g && p.cow) g.visible = false;
        if (g && p.alive) restorePawnHead(g);
      }
      for (const b of bots) b.root.visible = false;
      ghost.visible = false;
    }
    for (const p of lastSnap.pawns) {
      if (p.kills != null) applyLine(p.id, p.kills, p.assists ?? 0, p.deaths ?? 0);
    }
    const me = lastSnap.pawns.find((p) => (p.netId ?? 0) === net.peerId);
    if (snapSeq !== appliedSeq) {
      ingestFeed(lastSnap.feed);
      for (const pop of lastSnap.pops ?? []) applyNadePop(pop, true);
      for (const s of lastSnap.shots ?? []) {
        if (s.id === me?.id) continue;
        const shooter = clientPawns.get(s.id);
        if (shooter) kickPawn(shooter);
        seeShot(new THREE.Vector3(s.x, s.y, s.z), new THREE.Vector3(s.tx, s.ty, s.tz), s.flesh);
      }
      for (const id of lastSnap.headPops ?? []) {
        const g = clientPawns.get(id);
        if (g && popPawnHead(g, scene)) {
          bang(70, 0.12, 0.16);
          bang(140, 0.06, 0.1);
        }
      }
      for (const pop of lastSnap.pops ?? []) if (pop.kind === "frag") lastBlast = { x: pop.x, y: pop.y, z: pop.z, at: time };
      if (roundCombatOpen(match.phase)) recordSnap();
      if (me && lastSnap.royale) readKit(lastSnap.royale, me);
      if (me) {
        if (me.nades && !lastSnap.royale) {
          if (!alive && me.alive) nadeBag = { ...me.nades };
          else {
            nadeBag = {
              smoke: Math.min(nadeBag.smoke, me.nades.smoke),
              frag: Math.min(nadeBag.frag, me.nades.frag),
              stun: Math.min(nadeBag.stun, me.nades.stun),
              flash: Math.min(nadeBag.flash, me.nades.flash),
            };
          }
        }
        if (me.hp < hp) {
          lastDamage = `−${Math.round(hp - me.hp)}`;
          hurtEl.style.opacity = "0.55";
          struck(hp - me.hp);
        }
        if (!alive && me.alive && match.round === seenRound && !lastSnap.royale) {
          // Someone else's rifle: full, and pointing where they were looking.
          mag = magCap();
          reloading = 0;
          yaw = me.yaw;
          pitch = 0;
        }
        if (alive && !me.alive) {
          const kill = [...lastSnap.feed].reverse().find((k) => k.victimId === me.id);
          killedBy = kill?.killerName ?? "a rifleman";
          lastDamage = `Killed · ${killedBy}`;
          lastHit = "down";
          const r = lastSnap.royale;
          if (!r || (kill && kill.killerId >= 0)) startKillCam(me.id);
          if (r && kill && kit?.place) {
            if (kill.killerId >= 0) specId = kill.killerId;
            setBigNote("You are out", placeText(kit.place, r.seats), kill.way === "storm" ? "The storm got you" : `Killed by ${displayName(killedBy)}`, false);
            noteUntil = time + 9;
          }
        }
        playerId = me.id;
        hp = me.hp;
        if (!studio.on) {
          alive = me.alive;
          if (!me.alive) {
            px = me.x;
            py = me.y;
            pz = me.z;
            predHist.length = 0;
          } else if (air !== "plane") {
            const ack = performance.now() - lookbackMs(net.pingMs);
            const n = reconcilePredicted(px, py, pz, me.x, me.y, me.z, predHist, ack);
            px = n.x;
            py = n.y;
            pz = n.z;
          }
        }
      }
      appliedSeq = snapSeq;
    }
    if (me) {
      playerId = me.id;
      hp = me.hp;
      if (!studio.on) alive = me.alive;
      if (me.kills != null) {
        kills = me.kills;
        deaths = me.deaths ?? deaths;
      }
      paintTeamPick();
    }
  }

  if (!isClient && match.round !== seenRound) {
    seenRound = match.round;
    roundSpawn();
  }
  if (isClient && lastSnap && match.round !== seenRound) {
    seenRound = match.round;
    faceMap = true;
    mag = magCap();
    reloading = 0;
    nadeBag = { ...NADE_MAX };
    nadeKind = "smoke";
    throwT = 0;
    throwHeld = null;
    predHist.length = 0;
    paintNadeView();
  }

  if (isClient && faceMap && alive && inMatch() && lastSnap) {
    const me = lastSnap.pawns.find((p) => (p.netId ?? 0) === net.peerId);
    if (me?.alive) {
      faceMap = false;
      yaw = spawnYaw(new THREE.Vector3(me.x, me.y, me.z), world);
      pitch = 0;
    }
  }

  const joinMenu =
    onJoinScreen() ||
    document.body.classList.contains("paused") ||
    document.body.classList.contains("spectating");
  if (joinMenu) {
    hideDeath();
    hideDeathOverlay();
    document.body.classList.remove("dead", "killcam");
  } else if (alive || match.phase === "bestplay" || match.phase === "matchover" || match.phase === "settle") {
    if (!killCam) {
      hideDeathOverlay();
      if (alive || match.phase === "bestplay" || match.phase === "matchover") {
        hideDeath();
        document.body.classList.remove("killcam");
      } else document.body.classList.remove("dead");
    }
  } else if (!killCam) {
    document.body.classList.add("dead");
    hideDeathOverlay();
  }

  const eyeY = py + eyeOff();
  const leanTarget = leanInput;
  const leanRate = 1 / 0.11;
  if (lean < leanTarget) lean = Math.min(leanTarget, lean + leanRate * dt);
  else lean = Math.max(leanTarget, lean - leanRate * dt);

  const rightX = Math.cos(yaw);
  const rightZ = -Math.sin(yaw);
  const leanM = maxLean(lean * tuning.leanM, height);
  lastLeanM = leanM;

  const punchSettle = RIFLES[rifleKind].glass && ads ? 6.5 : 12;
  punchP += (0 - punchP) * Math.min(1, dt * punchSettle);
  punchY += (0 - punchY) * Math.min(1, dt * 10);
  punchR += (0 - punchR) * Math.min(1, dt * 10);
  gunKickZ += (0 - gunKickZ) * Math.min(1, dt * 16);
  if (!watching && time > flashUntil) {
    hideRifleFlash();
  }
  hipSpread = hipCone();
  blastFlash += (0 - blastFlash) * Math.min(1, dt * 1.7);
  blastEl.style.opacity = String(blastFlash);
  holdRig.position.set(0, 0, 0);
  holdRig.rotation.set(0, 0, 0);

  if (!atHome()) showreel.stop();
  else if (showreel.mode === "off") showreel.title();
  if (showreel.mode !== "off") {
    for (const b of bots) b.root.visible = false;
    wirePack.visible = false;
    showreel.tick(dt);
    showRifle(rifleKind, false);
    if (showreel.pov) poseReelRifle(showreel.pov, dt);
    setKarGlass(rifleKind, false, 0);
    knife.visible = false;
    nadeView.visible = false;
    if (!showreel.pov) arm.root.visible = false;
    setSpec(null);
    ghost.visible = false;
  } else if (onJoinScreen() || (inMatch() && lastSnap?.royale?.stage === "wait")) {
    // Nothing to do before the plane leaves but look the island over.
    if (lastSnap?.royale) hideMatchPawns();
    applyMatchOverviewCam(dt);
    showRifle(rifleKind, false);
    setKarGlass(rifleKind, false, 0);
    knife.visible = false;
    nadeView.visible = false;
    arm.root.visible = false;
    setSpec(null);
    ghost.visible = false;
  } else if (document.body.classList.contains("spectating") && !document.body.classList.contains("choosing")) {
    unframePodiumView(camera);
    if (!document.body.classList.contains("paused")) tickSpecFly(dt);
    camera.position.set(specFly.x, specFly.y, specFly.z);
    camera.rotation.order = "YXZ";
    camera.rotation.y = yaw;
    camera.rotation.x = pitch;
    camera.rotation.z = 0;
    camera.near = 0.05;
    camera.far = 400;
    fov += (90 - fov) * Math.min(1, dt * 10);
    camera.fov = fov;
    camera.updateProjectionMatrix();
    showRifle(rifleKind, false);
    setKarGlass(rifleKind, false, 0);
    knife.visible = false;
    nadeView.visible = false;
    arm.root.visible = false;
    hideLiveSpecSubject(null);
    setSpec("Spectating · WASD fly · Esc menu");
  } else if (!watching) {
    if (match.phase === "matchover") {
      applyPodiumCam(dt);
      showRifle(rifleKind, false);
      setKarGlass(rifleKind, false, 0);
      knife.visible = false;
      nadeView.visible = false;
      hideArms();
      setSpec(null);
      ghost.visible = false;
      hideMatchPawns();
    } else {
      unframePodiumView(camera);
      const spec = !alive && !studio.on && !freeLook ? specTarget() : undefined;
      if (!alive && !studio.on && freeLook) {
        tickSpecFly(dt);
        camera.position.set(specFly.x, specFly.y, specFly.z);
        camera.rotation.order = "YXZ";
        camera.rotation.y = yaw;
        camera.rotation.x = pitch;
        camera.rotation.z = 0;
        fov += (90 - fov) * Math.min(1, dt * 10);
        camera.fov = fov;
        camera.updateProjectionMatrix();
        showRifle(rifleKind, false);
        setKarGlass(rifleKind, false, 0);
        knife.visible = false;
        nadeView.visible = false;
        hideArms();
        hideLiveSpecSubject(null);
        setSpec(lastSnap?.royale ? "Free look · LMB spectate" : "Free look · LMB spectate · E take over a bot");
      } else if (alive && air === "plane" && myKit()) {
        // Ride outside, where you can see what you are jumping into.
        const cp = Math.cos(pitch);
        camera.position.set(px + Math.sin(yaw) * cp * 25, PLANE_Y + 7 - Math.sin(pitch) * 18, pz + Math.cos(yaw) * cp * 25);
        camera.rotation.order = "YXZ";
        camera.rotation.set(pitch - 0.1, yaw, 0);
        fov += (80 - fov) * Math.min(1, dt * 10);
        camera.fov = fov;
        camera.updateProjectionMatrix();
        showRifle(rifleKind, false);
        setKarGlass(rifleKind, false, 0);
        knife.visible = false;
        nadeView.visible = false;
        hideArms();
        setSpec(null);
      } else if (spec) {
        poseShoulderCam(spec, dt);
        fov += (90 - fov) * Math.min(1, dt * 10);
        camera.fov = fov;
        camera.updateProjectionMatrix();
        showRifle(rifleKind, false);
        setKarGlass(rifleKind, false, 0);
        knife.visible = false;
        nadeView.visible = false;
        hideArms();
        hideLiveSpecSubject(null);
        const mate = spec.team === specMateTeam();
        setSpec(
          `${spec.name}${spec.bot && mate ? " · E take over" : spec.bot ? " · bot" : " · human"} · LMB next · RMB free look`,
        );
      } else {
        setSpec(alive ? (possessId != null ? `On ${slotById(match, possessId)?.name ?? "bot"} · their score` : null) : "No one to spectate · RMB free look");
        const carry = alive ? moveRig(dt) : null;
        camera.position.set(px + rightX * leanM, carry ? py + carry.eye : eyeY, pz + rightZ * leanM);
        camera.rotation.y = yaw;
        camera.rotation.x = (alive ? pitch : Math.min(pitch + 0.35, 0.6)) - punchP * 0.018;
        camera.rotation.z = -lean * THREE.MathUtils.degToRad(8) - punchR * 0.02 + (carry?.tilt ?? 0);
        const fovTarget = ads ? RIFLES[rifleKind].adsFov : prefs.fov;
        const zoomRate = RIFLES[rifleKind].glass ? 6.5 : 10;
        fov += (fovTarget - fov) * Math.min(1, dt * zoomRate);
        camera.fov = fov;
        camera.updateProjectionMatrix();
        const bashing = bashT > 0;
        const throwing = throwT > 0;
        const boltK = boltT > 0 ? 1 - boltT / boltDur : 0;
        const throwK = throwing ? 1 - throwT / throwDur : 0;
        const cowedSelf = isCow(playerId) || air !== ""; // both hands on the lines
        const aiming = ads && alive && weapon === "rifle" && !bashing && !throwing && !cowedSelf;
        const zoom = adsZoomK(rifleKind, fov);
        const rifleOn = !studio.on && alive && weapon === "rifle" && !bashing && !throwing && !cowedSelf;
        showRifle(rifleKind, rifleOn && !glassHidesRifle(rifleKind, aiming, zoom));
        setKarGlass(rifleKind, aiming, zoom);
        knife.visible = !studio.on && alive && (weapon === "knife" || bashing) && !throwing && !cowedSelf;
        nadeView.visible = !studio.on && alive && !bashing && (isNade(weapon) || throwing) && !cowedSelf;
        if (bashing) poseKnifeSlash(knife, 1 - bashT / 0.42);
        else poseKnifeRest(knife);
        if (throwing) {
          if (throwHeld) paintNadeView(throwHeld);
          poseThrow(nadeView, throwK, throwDrop);
        }
        else if (isNade(weapon)) {
          nadeView.userData.loose = false;
          nadeView.rotation.set(0.1 + Math.sin(time * 1.7) * 0.03 + smokeCharge * 0.3, 0.35, -0.12);
          nadeView.position.copy(NADE_REST);
          nadeView.position.y += Math.sin(time * 2.1) * 0.003 + smokeCharge * 0.07;
          nadeView.position.z += smokeCharge * 0.1;
        }
        const hold = liveRifle();
        const rest = (ads ? hold.adsPos : hold.hipPos).clone();
        const wrap = aiming && !!hold.adsGrip;
        const g = hold.root;
        g.position.copy(gunRest.lerp(rest, Math.min(1, dt * 14)));
        // Aimed, the bolt sits at your cheek: cap the travel or recoil drives it through the lens.
        gunRest.z = g.position.z = Math.min(g.position.z + gunKickZ, rest.z + (ads ? 0.028 : 0.12));
        g.rotation.x = wrap && hold.adsPitch != null ? hold.adsPitch : (ads ? 0 : 0.1) - punchP * (wrap ? 0 : 0.04);
        g.rotation.y = ads ? 0 : 0.22;
        g.rotation.z = (ads ? 0 : 0.06) + punchY * (wrap ? 0 : 0.05);
        if (aiming) dipForBolt(g, boltK);
        poseAdsMask(hold, wrap);
        // Fitting a plate takes your hands off the rifle.
        if (kit?.act === "plate" || kit?.act === "med") g.position.y -= 0.16 * Math.sin(Math.PI * Math.min(1, (time - actFrom) / ACT_SECS[kit.act]));
        const reloadK = reloading > 0 ? 1 - reloading / RELOAD : 0;
        if (reloading > 0 && weapon === "rifle") {
          if (!ads) applyReloadPose(g, rifleKind, reloadK);
          poseBolt(hold, reloadBoltK(reloadK));
        } else poseBolt(hold, weapon === "rifle" ? boltK : 0);
        poseAmmo(hold, mag, magCap(), reloadK);
        poseIdleRifles();
        hold.root.updateMatrixWorld(true);
        poseHeldHands(hold, {
          aiming,
          rifleOn,
          boltK: reloading > 0 ? reloadBoltK(reloadK) : boltK,
          knifeOn: knife.visible,
          nadeOn: nadeView.visible || throwing,
          bash: bashing ? 1 - bashT / 0.42 : 0,
        });
      }
    }
  } else {
    setSpec(null);
  }

  setCook(alive && isNade(weapon) && smokeHeld, smokeCharge);

  if (watching) {
    applyNadeSnap(scene, viewFx.nades);
    applyCloudSnap(scene, viewFx.clouds);
    billowClouds(dt);
  } else if (isClient) {
    applyNadeSnap(scene, lastSnap?.nades ?? []);
    applyCloudSnap(scene, lastSnap?.clouds ?? []);
    billowClouds(dt);
  } else updateSmoke(scene, dt, world.colliders, applyNadePop);
  updateGore(scene, dt);

  if (match.wire.mode === "carried") {
    if (match.wire.carrierId === actorId()) {
      wirePack.position.set(px + Math.cos(yaw) * 0.25, py + 0.85, pz - Math.sin(yaw) * 0.05);
    } else {
      const mesh = match.wire.carrierId != null ? clientPawns.get(match.wire.carrierId) : undefined;
      const pawn = lastSnap?.pawns.find((p) => p.id === match.wire.carrierId);
      const carrier = bots.find((b) => b.id === match.wire.carrierId);
      if (mesh) wirePack.position.set(mesh.position.x, mesh.position.y + 0.85, mesh.position.z);
      else if (pawn) wirePack.position.set(pawn.x, pawn.y + 0.85, pawn.z);
      else if (carrier) wirePack.position.set(carrier.x, carrier.y + 0.85, carrier.z);
      else wirePack.position.set(match.wire.x, match.wire.y + 0.85, match.wire.z);
    }
    wirePack.visible = match.wire.carrierId !== actorId() && !lastSnap?.royale;
  } else {
    wirePack.visible = true;
    wirePack.position.set(match.wire.x, match.wire.y, match.wire.z);
  }
  bomb.pulse(time, match.phase === "planted" && match.wire.mode === "planted" ? "planted" : match.wire.mode === "planted" ? "ground" : match.wire.mode);

  const cover = smokeCoverage(px, eyeY, pz);
  veilEl.style.opacity = String(cover * 0.92);
  if (flashVeil) flashVeil.style.opacity = String(flashT > 0 ? Math.min(1, flashT * 0.85) : 0);
  if (stunVeil) stunVeil.style.opacity = String(stunT > 0 ? Math.min(0.7, stunT * 0.28) : 0);

  const hm = Number(hitmark.style.opacity || "0");
  if (hm > 0) hitmark.style.opacity = String(Math.max(0, hm - dt * 4));
  const hurt = Number(hurtEl.style.opacity || "0");
  if (hurt > 0) hurtEl.style.opacity = String(Math.max(0, hurt - dt * 1.6));

  tickBanners(time);
  const mePawn =
    isClient && lastSnap && net.peerId != null
      ? lastSnap.pawns.find((p) => (p.netId ?? 0) === net.peerId)
      : null;
  const youTeam = mePawn?.team ?? slotById(match, playerId)?.team ?? "ember";
  const viewId = mePawn?.id ?? playerId;
  const planter = plantingTeam(match);
  let prompt = "";
  if (waitingForPlayers(match)) prompt = "Waiting for players";
  else if (match.phase === "freeze") prompt = "Hold";
  else if (match.phase === "bestplay") prompt = "";
  else if (match.phase === "ending" || match.phase === "matchover") prompt = match.endText;
  else if (match.wire.mode === "carried" && match.wire.carrierId === viewId) {
    const site = inSite(world, "loft", px, pz, py) ? "ICE" : inSite(world, "well", px, pz, py) ? "SLIP" : "";
    prompt = site
      ? "HOLD F · PLANT"
      : `${displayName(slotById(match, viewId)?.name ?? mePawn?.name ?? prefs.name)} has the Bomb · plant at A or B`;
  } else if (match.wire.mode === "planted" && youTeam !== planter) {
    if (Math.hypot(px - match.wire.x, pz - match.wire.z) < 1.5) prompt = "HOLD F · CUT THE BOMB";
  } else if (match.phase === "planted") {
    prompt = "Bomb live";
  }
  const nextId = lastSnap?.nextMap;
  royaleFrame(dt);
  updateMatchHud(match, prompt, {
    royale: lastSnap?.royale && inMatch() ? royaleHud(lastSnap.royale) : undefined,
    nextMap: nextId ? ALL_MAPS.find((m) => m.id === nextId)?.title ?? nextId : undefined,
  });
  syncKillFeed(lastSnap?.feed, lastSnap?.time ?? time, possessId ?? playerId);
  const holdBoard = holdScoreboard(keys, {
    started: document.body.classList.contains("started"),
    studio: studio.on,
    locker: locker.on,
    settings: document.body.classList.contains("settings"),
    admin: document.body.classList.contains("admin"),
    podium: document.body.classList.contains("podium"),
  });
  const showBoard = holdBoard || match.phase === "matchover";
  document.body.classList.toggle("board", holdBoard);
  if (showBoard) {
    const keys = match.slots.map((s) => s.playerKey).filter((k): k is string => !!k);
    const youKey = accountKey() || prefs.playerKey;
    if (youKey) keys.push(youKey);
    void loadBoard(keys);
    if (youKey) void loadCareer(youKey);
    renderScoreboard(
      match,
      viewId,
      (id) => {
        if (id === viewId) return net.role === "client" ? net.pingMs : 0;
        const remote = [...remotes.values()].find((x) => x.slotId === id);
        if (remote) return remote.ping;
        const pawn = lastSnap?.pawns.find((p) => p.id === id);
        if (pawn && !pawn.netId) return null;
        if (pawn?.ping != null) return pawn.ping;
        if (bots.some((b) => b.id === id)) return null;
        if (pawn && (pawn.netId ?? 0) > 0) return pawn.ping ?? 0;
        return null;
      },
      {
        board: careerBoard(),
        youKey,
        vs: vsRecord,
        places: lastSnap?.royale ? (id) => lastSnap?.royale?.kits[id]?.place ?? 0 : undefined,
      },
    );
  }
  if (match.phase === "matchover") {
    if (!podiumOn) {
      podiumOn = true;
      hideDeath();
      const ranked = [...(lastSnap?.pawns ?? match.slots.map((s) => ({
        id: s.id,
        name: s.name,
        team: s.team,
        kills: line(s.id).kills,
        assists: line(s.id).assists,
        deaths: line(s.id).deaths,
        absent: false as boolean | undefined,
      })))]
        .filter((p) => !p.absent)
        .map((p) => ({
          id: p.id,
          name: p.name,
          team: p.team,
          occupant: "occupant" in p ? p.occupant : slotById(match, p.id)?.occupant,
          you: p.id === viewId,
          kills: p.kills ?? line(p.id).kills,
          assists: p.assists ?? line(p.id).assists,
          deaths: p.deaths ?? line(p.id).deaths,
          skin: "skin" in p ? p.skin : undefined,
          look: "look" in p ? p.look : undefined,
        }))
        .sort((a, b) => {
          const kits = lastSnap?.royale?.kits;
          if (kits) return (kits[a.id]?.place || 99) - (kits[b.id]?.place || 99);
          return b.kills - a.kills || b.assists - a.assists || a.deaths - b.deaths;
        })
        .slice(0, 3);
      showPodium(match, ranked, viewId, lastSnap?.royale && (lastSnap.royale.left > 1 ? "Ahead when the last person went out" : "Last one standing"));
      mountPodium(scene, world, ranked);
    }
  } else if (podiumOn) {
    podiumOn = false;
    hidePodium();
    clearPodium(scene);
    unframePodiumView(camera);
    ghost.visible = false;
  }
  updateHud({
    hp,
    hpMax: HP_MAX,
    alive,
    stance: !alive ? "Down" : prone ? "Prone" : crouch ? "Crouch" : "Stand",
    x: px,
    y: py,
    z: pz,
    lastDamage,
    mag,
    magMax: magCap(),
    reloading,
    kills,
    deaths,
    yaw,
    bots:
      isClient && lastSnap
        ? lastSnap.pawns
            .filter((p) => (p.netId ?? 0) !== (net.peerId ?? -1) && !p.absent)
            .map((p) => ({ x: p.x, z: p.z, team: p.team, hp: p.alive ? p.hp : 0 }))
        : [
            ...bots.map((b) => ({ x: b.x, z: b.z, team: b.team, hp: b.hp })),
            ...[...remotes.values()].map((r) => ({
              x: r.x,
              z: r.z,
              team: r.team,
              hp: r.alive ? r.hp : 0,
            })),
          ],
    world,
    smokes: nadeBag.smoke,
    smokeMax: NADE_MAX.smoke,
    nades: nadeBag,
    nadeKind,
    clouds: lastSnap?.clouds ?? activeClouds(),
    air: lastSnap?.nades ?? activeNades(),
    weapon: livePoseWeapon(),
    rifleName: RIFLES[rifleKind].name,
    loadoutKeys: hudWeaponLine(prefs.loadout, nadeKind, nadeBag),
    spread: watching ? (lastReelAds ? 8 : 26) : spreadPx(hipSpread),
    youTeam,
    minimapEnemies: rules.minimapEnemies && !lastSnap?.royale,
    storm: lastSnap?.royale ? stormMap(lastSnap.royale) : undefined,
    bomb: { x: match.wire.x, z: match.wire.z, mode: match.wire.mode },
  });

  const netLine = statusLine(net);
  if (netLine) match.lastJoin = netLine;
  paintNetMeter(
    document.body.classList.contains("started") && net.role === "client"
      ? { ping: net.pingMs, hz: net.snapHz, kbps: net.inKbps }
      : null,
  );

  if (net.role === "host") {
    const snap = buildSnapshot(
      match,
      {
        id: playerId,
        netId: net.peerId ?? 0,
        name: slotById(match, playerId)?.name ?? prefs.name,
        team: slotById(match, playerId)?.team ?? "ember",
        x: px,
        y: py,
        z: pz,
        yaw,
        pitch,
        hp,
        alive,
        weapon: livePoseWeapon(),
        ads,
        crouch,
        prone,
        nades: { ...nadeBag },
        kills: line(playerId).kills,
        assists: line(playerId).assists,
        deaths: line(playerId).deaths,
        ping: 0,
        skin: prefs.skin,
        look: packLook(prefs.look),
        cow: isCow(playerId),
        throw: liveThrowK(),
        throwDrop,
      },
      bots,
      remotes,
      mapId,
      time,
    );
    for (const p of snap.pawns) p.cow = isCow(p.id);
    net.sendSnapshot(snap);
  }
  if (net.role === "client") {
    const mute =
      studio.on ||
      locker.on ||
      onJoinScreen() ||
      document.body.classList.contains("paused") ||
      document.body.classList.contains("spectating");
    net.sendInput(
      collectInput({
        keys: mute ? new Set() : keys,
        yaw,
        pitch,
        fire: mute || isCow(playerId) ? false : wantShot,
        ads: mute ? false : ads,
        lean: mute ? 0 : lean,
        weapon: livePoseWeapon(),
        crouch: mute ? false : crouch,
        prone: mute ? false : prone,
        jump: mute ? false : keys.has("Space"),
        use: mute ? false : wantUse,
        ping: net.pingMs,
        throw: liveThrowK(),
        throwDrop,
      }),
    );
  }

  if (podiumOn || match.phase === "matchover") hideMatchPawns();

  if (locker.on) {
    for (const g of clientPawns.values()) g.visible = false;
    for (const b of bots) b.root.visible = false;
    ghost.visible = false;
    showRifle(rifleKind, false);
    setKarGlass(rifleKind, false, 0);
    knife.visible = false;
    nadeView.visible = false;
    hideArms();
    studioGhost.visible = false;
    lockerPawn.visible = true;
    lastDt = dt;
    // Stable detail view — only turn when the player drags.
    applyLockerCam();
  } else if (studio.on) {
    if (studio.drag?.mode !== "peg") studioPeg.visible = false;
    for (const g of clientPawns.values()) g.visible = false;
    for (const b of bots) b.root.visible = false;
    ghost.visible = false;
    knife.visible = false;
    nadeView.visible = false;
    if (studio.walk) {
      const height = 1.78;
      const speed = tuning.walk;
      const gh = groundHeight(world.colliders, px, pz, RADIUS, py);
      grounded = py <= gh + 0.06 && vy <= 0.2;
      let floor = gh;
      const forwardX = -Math.sin(yaw);
      const forwardZ = -Math.cos(yaw);
      const rightX = Math.cos(yaw);
      const rightZ = -Math.sin(yaw);
      let wx = 0;
      let wz = 0;
      if (keys.has("KeyW")) {
        wx += forwardX;
        wz += forwardZ;
      }
      if (keys.has("KeyS")) {
        wx -= forwardX;
        wz -= forwardZ;
      }
      if (keys.has("KeyD")) {
        wx += rightX;
        wz += rightZ;
      }
      if (keys.has("KeyA")) {
        wx -= rightX;
        wz -= rightZ;
      }
      const len = Math.hypot(wx, wz);
      if (len > 0) {
        const n = walkMove(
          world.colliders,
          { x: px, y: py, z: pz },
          (wx / len) * speed * dt,
          (wz / len) * speed * dt,
          RADIUS,
          height,
          grounded,
        );
        if (n.y > py) floor = n.y;
        px = n.x;
        pz = n.z;
      }
      if (grounded && keys.has("Space") && !jumpHeld) {
        vy = jumpSpeed();
        grounded = false;
      }
      jumpHeld = keys.has("Space");
      if (grounded && vy <= 0) {
        py = floor;
        vy = 0;
      } else {
        vy += -tuning.gravity * dt;
        py += vy * dt;
        const g2 = groundHeight(world.colliders, px, pz, RADIUS, py);
        if (py < g2) {
          py = g2;
          vy = 0;
          grounded = true;
        }
      }
      if (py < -3.2) {
        py = 0;
        vy = 0;
      }
      camera.near = 0.05;
      camera.fov = 90;
      camera.position.set(px, py + 1.64, pz);
      camera.rotation.order = "YXZ";
      camera.rotation.x = pitch;
      camera.rotation.y = yaw;
      camera.rotation.z = 0;
      camera.updateProjectionMatrix();
      showRifle(rifleKind, true);
      setKarGlass(rifleKind, false, 0);
      const hold = liveRifle();
      hold.root.position.copy(hold.hipPos);
      hold.root.rotation.set(0.1, 0.22, 0.06);
      poseBolt(hold, 0);
      poseAdsMask(hold, false);
      hold.root.updateMatrixWorld(true);
      poseHeldHands(hold, {
        aiming: false,
        rifleOn: true,
        boltK: 0,
        knifeOn: false,
        nadeOn: false,
        bash: 0,
      });
      if (isOpeningTool(studio.tool)) {
        studioAim.set(0, 0, -1).applyQuaternion(camera.quaternion);
        const wall = pickBuildingWall(studio.spec, camera.position, studioAim);
        if (wall) {
          const pose = openingPose(wall, studio.tool);
          studioGhost.visible = true;
          studioGhost.scale.set(pose.sx, pose.sy, pose.sz);
          studioGhost.position.set(pose.x, pose.y, pose.z);
        } else studioGhost.visible = false;
      } else if (studio.tool === "wall") {
        studioAim.set(0, 0, -1).applyQuaternion(camera.quaternion);
        const ground = pickWorld(camera.position, studioAim, world.colliders);
        if (ground) {
          const foot = wallFootprint(ground.x, ground.z, ground.x, ground.z, yaw);
          const y = interiorYAt(studio.spec, foot.x, foot.z, py);
          const sy = wallHeightAt(studio.spec, foot.x, foot.z, y);
          studioGhost.visible = true;
          studioGhost.scale.set(foot.w, sy, foot.d);
          studioGhost.position.set(foot.x, y + sy / 2, foot.z);
        } else studioGhost.visible = false;
      } else if (studio.tool === "floor" || studio.tool === "cut") {
        studioAim.set(0, 0, -1).applyQuaternion(camera.quaternion);
        const wall = studio.tool === "cut" ? pickBuildingWall(studio.spec, camera.position, studioAim) : null;
        const ground = pickWorld(camera.position, studioAim, world.colliders);
        if (wall || ground) {
          const gx = snap(wall ? wall.x : ground!.x);
          const gz = snap(wall ? wall.z : ground!.z);
          const y = surfaceAt(studio.spec, gx, gz);
          if (studio.tool === "floor") {
            const fit = snapFloor(studio.spec, gx, gz, gx, gz, y);
            studioGhost.visible = true;
            studioGhost.scale.set(fit.w, 0.16, fit.d);
            studioGhost.position.set(fit.x, fit.y - 0.08, fit.z);
          } else {
            const [sx, sy, sz] = ghostSize("cut", GRID, GRID);
            studioGhost.visible = true;
            studioGhost.scale.set(sx, sy, sz);
            studioGhost.position.set(gx, Math.max(SLAB_Y, y) - 0.08, gz);
          }
        } else studioGhost.visible = false;
      } else if (isAccessoryTool(studio.tool) && studio.tool !== "erase") {
        studioAim.set(0, 0, -1).applyQuaternion(camera.quaternion);
        const ground = pickWorld(camera.position, studioAim, world.colliders);
        if (ground) {
          const [sx, sy, sz] = ghostSize(studio.tool, STAMP, STAMP);
          const gx = studio.tool === "crate" ? snapCell(ground.x) : snap(ground.x);
          const gz = studio.tool === "crate" ? snapCell(ground.z) : snap(ground.z);
          studioGhost.visible = true;
          studioGhost.scale.set(sx, sy, sz);
          studioGhost.position.set(gx, studioStampY(gx, gz) + sy / 2, gz);
        } else studioGhost.visible = false;
      } else studioGhost.visible = false;
      studioSel.visible = false;
    } else {
      showRifle(rifleKind, false);
      setKarGlass(rifleKind, false, 0);
      hideArms();
      applyOrbit(camera, studio.cam);
      studioSel.visible = false;
      if (studio.drag?.mode === "marquee") {
        const w = Math.max(0.4, Math.abs(studio.drag.x1 - studio.drag.x0));
        const d = Math.max(0.4, Math.abs(studio.drag.z1 - studio.drag.z0));
        studioGhost.visible = true;
        studioGhost.scale.set(w, 0.12, d);
        studioGhost.position.set((studio.drag.x0 + studio.drag.x1) / 2, 0.08, (studio.drag.z0 + studio.drag.z1) / 2);
      } else if (studio.drag?.mode === "move" || studio.drag?.mode === "resize") {
        const item = studio.drag.item ?? studio.sels[0];
        const box = item ? itemBox(studio.spec, item) : null;
        if (box) {
          studioGhost.visible = true;
          studioGhost.scale.set(box.sx, box.sy, box.sz);
          studioGhost.position.set(box.x, box.y, box.z);
        } else studioGhost.visible = false;
      } else if (studio.drag?.mode === "rect") {
        if (studio.tool === "floor") {
          const fit = snapFloor(studio.spec, studio.drag.x0, studio.drag.z0, studio.drag.x1, studio.drag.z1, studio.drag.y);
          studioGhost.visible = true;
          studioGhost.scale.set(fit.w, 0.16, fit.d);
          studioGhost.position.set(fit.x, fit.y - 0.08, fit.z);
        } else if (studio.tool === "cut") {
          const w = Math.max(0.4, Math.abs(studio.drag.x1 - studio.drag.x0));
          const d = Math.max(0.4, Math.abs(studio.drag.z1 - studio.drag.z0));
          const y = rectSurfaceY(studio.spec, studio.drag.x0, studio.drag.z0, studio.drag.x1, studio.drag.z1);
          studioGhost.visible = true;
          studioGhost.scale.set(w, 0.16, d);
          studioGhost.position.set((studio.drag.x0 + studio.drag.x1) / 2, Math.max(SLAB_Y, y) - 0.08, (studio.drag.z0 + studio.drag.z1) / 2);
        } else if (studio.tool === "wall") {
          const foot = wallFootprint(studio.drag.x0, studio.drag.z0, studio.drag.x1, studio.drag.z1, studio.faceYaw);
          const y = interiorYAt(studio.spec, foot.x, foot.z, studio.drag.y);
          const sy = wallHeightAt(studio.spec, foot.x, foot.z, y);
          studioGhost.visible = true;
          studioGhost.scale.set(foot.w, sy, foot.d);
          studioGhost.position.set(foot.x, y + sy / 2, foot.z);
        } else if (studio.tool === "ramp") {
          const w = Math.max(GRID, Math.abs(studio.drag.x1 - studio.drag.x0));
          const d = Math.max(GRID, Math.abs(studio.drag.z1 - studio.drag.z0));
          studioGhost.visible = true;
          studioGhost.scale.set(w, RAMP_RISE, d);
          studioGhost.position.set((studio.drag.x0 + studio.drag.x1) / 2, RAMP_RISE / 2, (studio.drag.z0 + studio.drag.z1) / 2);
        } else if (studio.tool === "area" || studio.tool === "siteA" || studio.tool === "siteB") {
          const w = Math.max(GRID, Math.abs(studio.drag.x1 - studio.drag.x0));
          const d = Math.max(GRID, Math.abs(studio.drag.z1 - studio.drag.z0));
          const y = studio.tool === "area"
            ? 0.06
            : rectSurfaceY(studio.spec, studio.drag.x0, studio.drag.z0, studio.drag.x1, studio.drag.z1) + 0.06;
          studioGhost.visible = true;
          studioGhost.scale.set(w, 0.12, d);
          studioGhost.position.set((studio.drag.x0 + studio.drag.x1) / 2, y, (studio.drag.z0 + studio.drag.z1) / 2);
        } else {
          const w = Math.max(GRID, Math.abs(studio.drag.x1 - studio.drag.x0));
          const d = Math.max(GRID, Math.abs(studio.drag.z1 - studio.drag.z0));
          const [, sy] = ghostSize(studio.tool, w, d);
          const y = rectSurfaceY(studio.spec, studio.drag.x0, studio.drag.z0, studio.drag.x1, studio.drag.z1);
          studioGhost.visible = true;
          studioGhost.scale.set(w, sy, d);
          studioGhost.position.set((studio.drag.x0 + studio.drag.x1) / 2, y + sy / 2, (studio.drag.z0 + studio.drag.z1) / 2);
        }
      } else if (isOpeningTool(studio.tool) || studio.tool === "ladder") {
        const ground = studioHit();
        const wall = ground ? nearestBuildingWall(studio.spec, ground.x, ground.z, ground.y) : null;
        if (wall) {
          const pose = studio.tool === "ladder" ? ladderPose(wall) : openingPose(wall, studio.tool);
          studioGhost.visible = true;
          studioGhost.scale.set(pose.sx, pose.sy, pose.sz);
          studioGhost.position.set(pose.x, pose.y, pose.z);
        } else studioGhost.visible = false;
      } else if (studio.tool === "select" || studio.tool === "erase") {
        studioGhost.visible = false;
      } else {
        const hit = studioHit();
        const show = !!hit;
        studioGhost.visible = show;
        if (hit && show) {
          if (studio.tool === "floor") {
            const gx = snap(hit.x);
            const gz = snap(hit.z);
            const fit = snapFloor(studio.spec, gx, gz, gx, gz, surfaceAt(studio.spec, gx, gz));
            studioGhost.scale.set(fit.w, 0.16, fit.d);
            studioGhost.position.set(fit.x, fit.y - 0.08, fit.z);
          } else if (studio.tool === "cut") {
            const [sx, sy, sz] = ghostSize("cut", GRID, GRID);
            studioGhost.scale.set(sx, sy, sz);
            studioGhost.position.set(snap(hit.x), Math.max(SLAB_Y, surfaceAt(studio.spec, hit.x, hit.z)) - 0.08, snap(hit.z));
          } else if (studio.tool === "wall") {
            const foot = wallFootprint(hit.x, hit.z, hit.x, hit.z, studio.faceYaw);
            const y = interiorYAt(studio.spec, foot.x, foot.z, hit.y);
            const h = wallHeightAt(studio.spec, foot.x, foot.z, y);
            studioGhost.scale.set(foot.w, h, foot.d);
            studioGhost.position.set(foot.x, y + h / 2, foot.z);
          } else if (studio.tool === "area") {
            studioGhost.scale.set(STAMP, 0.12, STAMP);
            studioGhost.position.set(snapCell(hit.x), 0.06, snapCell(hit.z));
          } else if (studio.tool === "siteA" || studio.tool === "siteB") {
            const gx = snapCell(hit.x);
            const gz = snapCell(hit.z);
            studioGhost.scale.set(GRID, 0.12, GRID);
            studioGhost.position.set(gx, surfaceAt(studio.spec, gx, gz) + 0.06, gz);
          } else if (studio.tool === "ramp") {
            const dir = wallFromClimb(dirFromYaw(studio.faceYaw));
            const alongX = dir === "e" || dir === "w";
            const sx = alongX ? 4 : 2;
            const sz = alongX ? 2 : 4;
            studioGhost.scale.set(sx, RAMP_RISE, sz);
            studioGhost.position.set(snap(hit.x), RAMP_RISE / 2, snap(hit.z));
          } else {
            const [sx, sy, sz] = ghostSize(studio.tool, STAMP, STAMP);
            const gx = studio.tool === "crate" ? snapCell(hit.x) : snap(hit.x);
            const gz = studio.tool === "crate" ? snapCell(hit.z) : snap(hit.z);
            const y = studioStampY(gx, gz);
            studioGhost.scale.set(sx, sy, sz);
            studioGhost.position.set(gx, y + sy / 2, gz);
          }
        }
      }
    }
  } else {
    studioGhost.visible = false;
    studioSel.visible = false;
  }

  renderer.autoClear = true;
  if (locker.on) {
    const prevExposure = renderer.toneMappingExposure;
    renderer.toneMappingExposure = 1.18;
    renderer.setClearColor(0x0c0e0a, 1);
    renderer.clear();
    renderLockerDetail();
    renderLockerPip();
    renderer.toneMappingExposure = prevExposure;
  } else {
    const glassVm = RIFLES[rifleKind].glass && rifles[rifleKind].root.visible && (watching ? lastReelAds : ads);
    setPlumes(watching ? viewFx.clouds : isClient ? lastSnap?.clouds ?? [] : activeClouds());
    if (showreel.mode === "off") lens.dim = 0;
    lens.hurt = alive && inMatch() ? Math.max(0, 1 - hp / 55) * 0.8 : 0;
    lens.focus += ((ads && !watching ? 1 : 0) - lens.focus) * Math.min(1, dt * 9);
    if (fx.shake > 0) {
      const k = fx.shake * fx.shake * 0.05;
      camera.rotation.x += Math.sin(time * 71) * k;
      camera.rotation.y += Math.sin(time * 57 + 2) * k;
      camera.rotation.z += Math.sin(time * 49 + 4) * k;
    }
    if (devCam.on) {
      camera.position.set(...devCam.at);
      camera.lookAt(...devCam.look);
      camera.fov = devCam.fov;
      camera.updateProjectionMatrix();
      showRifle(rifleKind, false);
      hideArms();
    }
    camera.updateMatrixWorld();
    senses(dt);
    setListener({ x: camera.position.x, y: camera.position.y, z: camera.position.z, yaw });
    tickStage(dt, camera);
    const tucked = clearLens();
    if (studio.on && !studio.walk) renderer.render(scene, camera);
    else if (glassVm) {
      camera.layers.set(0);
      drawStage(scene, camera, () => {
        const savedFov = camera.fov;
        const savedNear = camera.near;
        camera.fov = VM_FOV;
        camera.near = VM_NEAR;
        camera.updateProjectionMatrix();
        camera.layers.set(VM_LAYER);
        renderer.render(scene, camera);
        camera.fov = savedFov;
        camera.near = savedNear;
        camera.updateProjectionMatrix();
      });
      camera.layers.enable(0);
      camera.layers.enable(VM_LAYER);
    } else drawStage(scene, camera);
    for (const root of tucked) root.visible = true;
    if (onJoinScreen()) {
      tickGunPreview(dt);
      renderGunPreview();
    }
  }
}
requestAnimationFrame(frame);

document.querySelector("#home-reel")?.addEventListener("click", openShowreel);
if (new URLSearchParams(location.search).has("reel")) window.setTimeout(openShowreel, 400);

const qualityPick = document.querySelector<HTMLSelectElement>("#set-quality");
if (qualityPick) {
  qualityPick.value = prefs.quality;
  qualityPick.addEventListener("change", () => {
    prefs.quality = qualityPick.value as typeof prefs.quality;
    savePrefs();
    setQuality(prefs.quality);
    renderer.setSize(innerWidth, innerHeight);
  });
}

// Dev console and screenshot hook. Stripped from production builds.
export const devCam: { on: boolean; at: [number, number, number]; look: [number, number, number]; fov: number } = { on: false, at: [0, 2, 0], look: [0, 2, 1], fov: 70 };
if (import.meta.env.DEV) {
  Object.assign(window, { __rifles: { scene, camera, renderer, devCam, fx, lens, loadMap, showreel, startReel: openShowreel, setQuality, THREE, get world() { return world; },
    /** Read the player, and turn them, from a test. */
    get me() { return { x: px, y: py, z: pz, yaw, pitch, hp, alive, mag, ads, weapon, rifleKind, reloading, locked, phase: match.phase, team: slotById(match, actorId())?.team, time }; },
    get snap() { return lastSnap; },
    face(y: number, p: number) { yaw = y; pitch = p; } } });
}

