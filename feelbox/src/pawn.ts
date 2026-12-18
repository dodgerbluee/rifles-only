import { addPortrait } from "./portrait";
import { illustrate } from "./illustration";
import * as THREE from "three";
import { Detail } from "./detail";
import type { Team } from "./match";
import {
  packLook,
  resolveLook,
  skinFromLook,
  type AccessoryId,
  type Appearance,
  type BeardId,
  type HairId,
  type HatId,
  type PantsId,
  type ShirtId,
  type ShoesId,
} from "./look";
import { makeWorldKar } from "./weapons";
import { MESH_BUILDERS, type MeshId } from "./pawns/index";

export { parseLook, packLook, resolveLook, lookFor, looksEqual, type Appearance } from "./look";
export { MESH_IDS, MESH_STYLES, parseMeshId, type MeshId } from "./pawns/ids";

/** Cylinder body (current). Keep so we can revert from admin. */
export type PawnStyle = "classic" | "limbs";
export type PawnSkin = "rifle" | "field" | "unit" | "frame";

export const SKINS: { id: PawnSkin; label: string; blurb: string }[] = [
  { id: "rifle", label: "Rifle", blurb: "Bowl helm" },
  { id: "field", label: "Field", blurb: "Cap and kit" },
  { id: "unit", label: "Unit", blurb: "Visor chassis" },
  { id: "frame", label: "Frame", blurb: "Box head" },
];

export function parseSkin(raw: unknown): PawnSkin | undefined {
  if (raw === "rifle" || raw === "field" || raw === "unit" || raw === "frame") return raw;
}

export const pawnStyle: { current: PawnStyle } = { current: "limbs" };
/** Which limbs figure to build. `current` is the pre-bake-off pawn. */
export const meshStyle: { current: MeshId } = { current: "rifleman" };

export type PawnParts = {
  body: THREE.Mesh;
  head: THREE.Mesh;
  helm: THREE.Mesh;
  rifle: THREE.Object3D;
  cloth: THREE.Mesh[];
  hits: THREE.Mesh[];
  walk?: WalkRig;
};

export type WalkRig = {
  lHip: THREE.Group;
  rHip: THREE.Group;
  lKnee: THREE.Group;
  rKnee: THREE.Group;
};

const EMBER = 0xe44930;
const STONE = 0x3066c7;
const BOOT = 0x1c1814;
const STEEL = 0x303950;
const FACE_HEX: Record<Appearance["face"], number> = {
  pale: 0xe0c4a8,
  tan: 0xc4a07a,
  olive: 0x8a6a48,
  umber: 0x5a3a28,
  square: 0xb89268,
};
const HAIR_HEX: Record<HairId, number> = {
  buzz: 0x29273c,
  crew: 0x42304a,
  mop: 0xcc8541,
  fade: 0x272e48,
  bun: 0x853b3d,
};
const BEARD_HEX = 0x2a2018;
const _up = new THREE.Vector3(0, 1, 0);
const _dir = new THREE.Vector3();
const _mid = new THREE.Vector3();
const _a = new THREE.Vector3();
const _b = new THREE.Vector3();

export function teamCloth(team: Team) {
  return team === "ember" ? EMBER : STONE;
}

export function teamHelm(team: Team) {
  return team === "ember" ? 0x8a280c : 0x163a68;
}

export function teamTrim(team: Team) {
  return team === "ember" ? 0xf0a030 : 0x7ec8ff;
}

export type Stance = "stand" | "crouch" | "prone" | "down";

export function skinFor(id?: number): PawnSkin {
  if (id == null) return "rifle";
  return (["rifle", "field", "unit", "frame"] as const)[Math.abs(id) % 4]!;
}

export function setPawnCloth(cloth: THREE.Mesh[], color: number) {
  for (const m of cloth) {
    const material = m.material as THREE.MeshStandardMaterial;
    if (m.userData.fieldUniform) {
      // The team colours are part of the painted uniform. Only tint damage and death.
      material.color.set(color === EMBER || color === STONE ? 0xffffff : color);
      material.emissive.set(color === 0xdeece0 ? 0x827460 : 0);
    } else material.color.set(color);
  }
}

export function buildPawn(root: THREE.Group, team: Team, botId?: number, kit?: PawnSkin | Appearance | string): PawnParts {
  if (pawnStyle.current !== "classic" && meshStyle.current !== "current") {
    const build = MESH_BUILDERS[meshStyle.current];
    if (build) {
      const parts = build(root, team, botId, kit);
      if (meshStyle.current !== "rifleman") illustrate(root);
      return parts;
    }
  }
  clearGroup(root);
  const look = resolveLook(kit, botId);
  const parts = pawnStyle.current === "classic" ? classicPawn(team, look) : limbsPawn(team, look);
  stamp(parts, team, botId);
  if (parts.walk && typeof document !== "undefined") dressPawn(parts, team, look);
  root.add(parts.body, parts.head, parts.rifle);
  if (!parts.helm.parent) root.add(parts.helm);
  if (parts.walk) root.add(parts.walk.lHip, parts.walk.rHip);
  for (const m of parts.hits) {
    if (!m.parent) root.add(m);
  }
  illustrate(root);
  root.userData.body = parts.body;
  root.userData.bodyRestY = parts.body.position.y;
  root.userData.cloth = parts.cloth;
  root.userData.head = parts.head;
  root.userData.helm = parts.helm;
  root.userData.rifle = parts.rifle;
  root.userData.walk = parts.walk ?? null;
  root.userData.skin = skinFromLook(look);
  root.userData.look = look;
  root.userData.lookId = packLook(look);
  root.userData.team = team;
  if (root.userData.gait == null) root.userData.gait = 0;
  root.userData.walkX = root.position.x;
  root.userData.walkZ = root.position.z;
  return parts;
}

const BODY_REST_Y = 1.18;

export function stepWalkFromPos(root: THREE.Group, x: number, z: number, moving: boolean) {
  const lx = typeof root.userData.walkX === "number" ? root.userData.walkX : x;
  const lz = typeof root.userData.walkZ === "number" ? root.userData.walkZ : z;
  let dist = Math.hypot(x - lx, z - lz);
  root.userData.walkX = x;
  root.userData.walkZ = z;
  if (dist > 1.2) dist = 0;
  dist = Math.min(dist, 0.22);
  stepWalk(root, dist, moving && dist > 0.003);
}

/** Gait advance per metre. Left plant at sin peak (π/2), right at trough (3π/2). */
export const GAIT_PER_DIST = 2.2;
export type Stride = "left" | "right";

export function consumeStride(prev: number, next: number): Stride | null {
  if (!(next > prev)) return null;
  const cycle = Math.PI * 2;
  if (Math.floor((next - Math.PI / 2) / cycle) > Math.floor((prev - Math.PI / 2) / cycle)) return "left";
  if (Math.floor((next - Math.PI * 1.5) / cycle) > Math.floor((prev - Math.PI * 1.5) / cycle)) return "right";
  return null;
}

export function stepWalk(root: THREE.Group, dist: number, moving: boolean) {
  const rig = root.userData.walk as WalkRig | null | undefined;
  if (!rig) return;
  let gait = Number(root.userData.gait) || 0;
  if (moving) gait += dist * GAIT_PER_DIST;
  root.userData.gait = gait;
  poseWalk(rig, gait, moving, root.userData.body instanceof THREE.Mesh ? root.userData.body : undefined);
}

export function setPawnHeldVisible(root: THREE.Object3D, on: boolean) {
  const rifle = root.userData.rifle as THREE.Object3D | undefined;
  if (rifle) rifle.visible = on;
}

export function poseStance(root: THREE.Group, stance: Stance) {
  const previous = root.userData.stance;
  root.userData.stance = stance;
  const body = root.userData.body instanceof THREE.Mesh ? root.userData.body : undefined;
  const rest = typeof root.userData.bodyRestY === "number" ? root.userData.bodyRestY : BODY_REST_Y;
  const rig = root.userData.walk as WalkRig | null | undefined;
  root.rotation.order = "YXZ";
  const yaw = root.rotation.y;
  if (root.userData.rifle?.userData.shouldered && rig && body) {
    // The rifleman carries its entire upper body on the torso joint.
    const flat = stance === "prone" || stance === "down";
    const crouch = stance === "crouch";
    root.rotation.set(flat ? -Math.PI / 2 : 0, yaw, 0);
    body.position.z = flat ? .297 : 0;
    const shoulders = root.userData.rifle.parent as THREE.Group;
    shoulders.rotation.x = flat ? 1.85 : 0;
    shoulders.position.z = flat ? .025 : -.05;
    if (crouch || previous !== stance) body.position.y = rest - (crouch ? .34 : 0);
    const skull = root.userData.head as THREE.Mesh;
    skull.rotation.x = stance === "prone" ? 1.35 : 0;
    skull.position.z = flat ? .058 : -.055;
    for (const joint of [rig.lKnee, rig.rKnee]) {
      const foot = joint.userData.foot as THREE.Mesh | undefined;
      if (foot) foot.rotation.x = crouch ? .72 : 0;
    }
    rig.lHip.position.set(.092, .893 - (crouch ? .34 : 0), flat ? .18 : -.033);
    rig.rHip.position.set(-.092, rig.lHip.position.y, flat ? .18 : .033);
    if (flat || crouch || previous !== stance) {
      rig.lHip.rotation.x = rig.rHip.rotation.x = crouch ? 1.16 : 0;
      rig.lKnee.rotation.x = rig.rKnee.rotation.x = crouch ? -1.88 : 0;
    }
    return;
  }
  if (stance === "down") {
    root.rotation.set(1.25, yaw, 0);
    return;
  }
  if (stance === "prone") {
    root.rotation.set(1.08, yaw, 0);
    if (body) body.position.y = rest;
    if (rig) {
      rig.lHip.rotation.x = 0.18;
      rig.rHip.rotation.x = 0.18;
      rig.lKnee.rotation.x = 0.06;
      rig.rKnee.rotation.x = 0.06;
    }
    return;
  }
  root.rotation.set(0, yaw, 0);
  if (stance === "crouch") {
    if (body) body.position.y = rest - 0.34;
    if (rig) {
      rig.lHip.rotation.x = 0.82 + rig.lHip.rotation.x * 0.28;
      rig.rHip.rotation.x = 0.82 + rig.rHip.rotation.x * 0.28;
      rig.lKnee.rotation.x = -1.12 + rig.lKnee.rotation.x * 0.2;
      rig.rKnee.rotation.x = -1.12 + rig.rKnee.rotation.x * 0.2;
    }
  }
}

function poseWalk(rig: WalkRig, phase: number, moving: boolean, body?: THREE.Mesh) {
  const root = body?.parent;
  const stance = root && typeof (root as THREE.Object3D).userData?.stance === "string" ? (root as THREE.Object3D).userData.stance : "stand";
  if (stance === "prone" || stance === "down") return;
  if (!moving) {
    rig.lHip.rotation.x *= 0.72;
    rig.rHip.rotation.x *= 0.72;
    rig.lKnee.rotation.x *= 0.72;
    rig.rKnee.rotation.x *= 0.72;
    if (body && stance !== "crouch") body.position.y += (BODY_REST_Y - body.position.y) * 0.35;
    return;
  }
  const s = Math.sin(phase);
  rig.lHip.rotation.x = s * 0.58;
  rig.rHip.rotation.x = -s * 0.58;
  rig.lKnee.rotation.x = -0.1 - Math.max(0, -s) * 0.82;
  rig.rKnee.rotation.x = -0.1 - Math.max(0, s) * 0.82;
  if (body) body.position.y = BODY_REST_Y + Math.abs(s) * 0.028;
}

function stamp(parts: PawnParts, team: Team, botId?: number) {
  const mark = (m: THREE.Mesh, part: "body" | "head") => {
    m.castShadow = true;
    if (botId != null) m.userData = { botId, part, team };
  };
  mark(parts.body, "body");
  parts.head.traverse((o) => {
    if (o instanceof THREE.Mesh) mark(o, "head");
  });
  parts.helm.traverse((o) => {
    if (o instanceof THREE.Mesh) mark(o, "head");
  });
  for (const m of parts.hits) mark(m, "body");
}

function classicPawn(team: Team, look: Appearance): PawnParts {
  const color = teamCloth(team);
  const body = new THREE.Mesh(
    new THREE.CylinderGeometry(0.26, 0.3, 1.38, 10),
    mat(color, 0.85),
  );
  body.position.y = 0.78;
  const head = new THREE.Mesh(new THREE.SphereGeometry(0.24, 12, 10), mat(FACE_HEX[look.face], 0.7));
  head.position.y = 1.68;
  const helm = new THREE.Mesh(
    new THREE.SphereGeometry(0.255, 12, 8, 0, Math.PI * 2, 0, Math.PI * 0.55),
    mat(teamHelm(team), 0.6, 0.15),
  );
  helm.position.y = 1.74;
  const rifle = makeWorldKar();
  rifle.position.set(0.22, 1.18, -0.3);
  return { body, head, helm, rifle, cloth: [body], hits: [] };
}

type Kit = {
  tunic: THREE.MeshStandardMaterial;
  pants: THREE.MeshStandardMaterial;
  flesh: THREE.MeshStandardMaterial;
  boot: THREE.MeshStandardMaterial;
  helm: THREE.MeshStandardMaterial;
  plate: THREE.MeshStandardMaterial;
  hair: THREE.MeshStandardMaterial;
};

function kitFor(team: Team, look: Appearance): Kit {
  const ember = team === "ember";
  const plate = look.shirt === "plate";
  return {
    tunic: mat(teamCloth(team), plate ? 0.42 : 0.82, plate ? 0.45 : 0.04),
    pants: mat(ember ? 0x643448 : 0x29395e, look.pants === "armor" ? 0.4 : 0.9, look.pants === "armor" ? 0.45 : 0.04),
    flesh: mat(FACE_HEX[look.face], 0.72),
    boot: shoeMat(look.shoes),
    helm: mat(teamHelm(team), look.hat === "helmet" ? 0.5 : 0.72, look.hat === "helmet" ? 0.22 : 0.06),
    plate: mat(STEEL, 0.48, 0.35),
    hair: mat(HAIR_HEX[look.hair], 0.88),
  };
}

function shoeMat(id: ShoesId) {
  if (id === "sneaker") return mat(0x3a342c, 0.78);
  if (id === "wrap") return mat(0x4a3a28, 0.9);
  if (id === "steel") return mat(0x4a4e52, 0.38, 0.62);
  if (id === "bare") return mat(0xc4a07a, 0.74);
  return mat(BOOT, 0.92);
}

function limbsPawn(team: Team, look: Appearance): PawnParts {
  const k = kitFor(team, look);
  const cloth: THREE.Mesh[] = [];
  const hits: THREE.Mesh[] = [];
  const extras: THREE.Mesh[] = [];

  const body = makeShirt(look.shirt, k, team, cloth, extras);
  body.position.y = 1.18;

  const hips = new THREE.Mesh(new THREE.SphereGeometry(0.2, 8, 6), k.pants);
  hips.position.y = 0.92;
  hips.scale.copy(hipScale(look.pants));
  cloth.push(hips);
  hits.push(hips);

  const belt = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.22, 0.055, 8), look.shirt === "plate" ? k.plate : mat(0x2a2218, 0.9));
  belt.position.y = 0.98;

  const lLeg = makeLeg(-1, k, extras, look);
  const rLeg = makeLeg(1, k, extras, look);
  cloth.push(...lLeg.cloth, ...rLeg.cloth);
  hits.push(...lLeg.hits, ...rLeg.hits);

  const armR = look.shirt === "parka" ? 0.082 : look.shirt === "tee" ? 0.056 : 0.068;
  const lArm = bone(-0.24, 1.36, 0.02, -0.16, 1.2, -0.16, armR, look.shirt === "tee" ? k.flesh : k.tunic);
  const lFore = bone(-0.16, 1.2, -0.16, 0.02, 1.14, -0.38, armR * 0.86, look.shirt === "tee" || look.shirt === "vest" ? k.flesh : k.tunic);
  const rArm = bone(0.24, 1.36, 0.02, 0.22, 1.18, -0.1, armR, look.shirt === "tee" ? k.flesh : k.tunic);
  const rFore = bone(0.22, 1.18, -0.1, 0.14, 1.12, -0.28, armR * 0.86, look.shirt === "tee" || look.shirt === "vest" ? k.flesh : k.tunic);
  if (look.shirt !== "tee") cloth.push(lArm, rArm);
  if (look.shirt !== "tee" && look.shirt !== "vest") cloth.push(lFore, rFore);
  hits.push(lArm, lFore, rArm, rFore);

  const lHand = new THREE.Mesh(new THREE.SphereGeometry(0.05, 8, 6), k.flesh);
  lHand.position.set(0.02, 1.14, -0.4);
  const rHand = new THREE.Mesh(new THREE.SphereGeometry(0.05, 8, 6), k.flesh);
  rHand.position.set(0.14, 1.12, -0.3);

  const head = makeHead(look, k);
  head.position.y = 1.62;
  const facePieces = head.children.length;
  dressHair(head, look.hair, k);
  // Preserve the original raycast shapes while drawing the illustrated face.
  if (typeof document !== "undefined") {
    head.material = new THREE.MeshStandardMaterial({ visible: false });
    for (const [index, part] of head.children.entries()) {
      if (!(part instanceof THREE.Mesh) || part.name === "ear") continue;
      if (look.hair === "bun" && index > facePieces) continue;
      part.material = head.material;
    }
  }
  dressBeard(head, look.beard, k);
  const helm = dressHat(head, look.hat, k, team, cloth);
  dressAccessory(head, look.accessory, k, team, cloth);

  const rifle = makeWorldKar();
  rifle.position.set(0.12, 1.14, -0.3);
  rifle.rotation.x = 0.06;
  rifle.rotation.y = 0.1;

  return {
    body,
    head,
    helm,
    rifle,
    cloth,
    hits: [...hits, lHand, rHand, belt, ...extras],
    walk: { lHip: lLeg.hip, rHip: rLeg.hip, lKnee: lLeg.knee, rKnee: rLeg.knee },
  };
}

// Keep cosmetic details out of the stamped combat meshes.
function dressPawn({ body, head, rifle, walk, cloth }: PawnParts, team: Team, look: Appearance) {
  const gear = new Detail();
  const webbing = 0x26263c;
  const canvas = 0x51536a;
  const trim = teamTrim(team);
  // The jacket follows the torso's walk bob. Keep the old torso as the hit mesh.
  const bulky = look.shirt === "parka" || look.shirt === "plate";
  const depth = bulky ? 0.19 : 0.17;
  const profile = [
    [0, -0.26], [0.21, -0.26], [0.218, -0.22], [0.194, -0.18],
    [0.212, -0.13], [0.204, -0.09], [0.237, 0.09], [0.235, 0.18],
    [0.216, 0.224], [0.13, 0.267], [0.135, 0.306], [0.09, 0.31], [0, 0.31],
  ].map(([x, y]) => new THREE.Vector2(x, y));
  const jacket = new THREE.Mesh(new THREE.LatheGeometry(profile, 16), body.material);
  jacket.scale.set(bulky ? 1.09 : 1, 1, depth / 0.237);
  jacket.castShadow = true;
  jacket.raycast = () => {};
  body.material = new THREE.MeshStandardMaterial({ visible: false });
  body.add(jacket);
  if (cloth.includes(body)) cloth.push(jacket);
  gear.box(webbing, 0, 0.086, -depth, 0.014, 0.218, 0.008);
  gear.box(webbing, 0, -0.21, -depth + 0.02, 0.34, 0.052, 0.052);
  gear.box(0xad9e89, 0, -0.21, -depth - 0.01, 0.07, 0.042, 0.018);
  for (const side of [-1, 1]) {
    gear.box(teamHelm(team), side * 0.072, 0.221, -0.116, 0.055, 0.153, 0.066, -side * 0.69);
    gear.box(trim, side * 0.077, 0.229, -0.152, 0.012, 0.12, 0.009, -side * 0.69);
    // Shoulder straps, adjusters and a pair of flapped belt pouches.
    for (const face of [-1, 1]) {
      gear.box(webbing, side * 0.119, 0.087, face * (depth - 0.038), 0.049, 0.4, 0.084, -side * 0.13);
      gear.box(0x95846a, side * 0.125, 0.134, face * (depth + 0.006), 0.058, 0.024, 0.014);
    }
    gear.box(canvas, side * 0.082, -0.104, -depth, 0.145, 0.144, 0.076);
    gear.box(webbing, side * 0.082, -0.066, -depth - 0.039, 0.15, 0.052, 0.018);
    gear.box(0xb09871, side * 0.082, -0.075, -depth - 0.05, 0.015, 0.015, 0.008);
  }
  gear.box(teamHelm(team), 0, 0.018, depth, 0.295, 0.32, 0.09);
  gear.box(webbing, 0, 0.095, depth + 0.05, 0.307, 0.115, 0.035);
  for (const side of [-1, 1]) {
    gear.box(trim, side * 0.046, 0.097, depth + 0.072, 0.108, 0.032, 0.012, -side * 0.42);
  }
  gear.box(trim, 0, 0.079, -depth, 0.114, 0.03, 0.026);
  gear.attach(body);

  if (walk && look.pants !== "shorts") {
    for (const knee of [walk.lKnee, walk.rKnee]) {
      const pad = new Detail();
      const width = look.pants === "slim" ? 0.12 : 0.15;
      pad.box(webbing, 0, 0, 0, width, 0.105, width);
      pad.box(canvas, 0, 0, -width / 2, width * 0.85, 0.135, 0.04);
      pad.box(webbing, 0, 0, -width / 2 - 0.02, width * 0.6, 0.016, 0.008);
      pad.attach(knee);
    }
  }

  addPortrait(head, look, FACE_HEX[look.face], HAIR_HEX[look.hair], team === "stone");

  const gun = new Detail();
  gun.box(0x80482a, 0, -0.02, -0.064, 0.054, 0.044, 0.395);
  gun.box(0x383c3e, 0, 0.009, 0.032, 0.058, 0.052, 0.183);
  gun.box(STEEL, 0, -0.052, -0.031, 0.041, 0.068, 0.073);
  gun.box(STEEL, 0, 0.008, -0.424, 0.021, 0.021, 0.17);
  gun.box(STEEL, 0, 0.025, -0.47, 0.016, 0.04, 0.02);
  gun.box(0x97603b, 0, -0.033, 0.273, 0.053, 0.082, 0.166);
  gun.attach(rifle);
}

function hipScale(id: PantsId) {
  if (id === "slim") return new THREE.Vector3(1.02, 0.62, 0.82);
  if (id === "shorts") return new THREE.Vector3(1.28, 0.72, 1.02);
  if (id === "wrap") return new THREE.Vector3(1.16, 0.68, 0.92);
  if (id === "armor") return new THREE.Vector3(1.2, 0.78, 0.98);
  return new THREE.Vector3(1.28, 0.7, 1.02);
}

function makeShirt(id: ShirtId, k: Kit, team: Team, cloth: THREE.Mesh[], extras: THREE.Mesh[]) {
  if (id === "parka") {
    const body = new THREE.Mesh(new THREE.BoxGeometry(0.52, 0.58, 0.36), k.tunic);
    cloth.push(body);
    const hood = new THREE.Mesh(new THREE.TorusGeometry(0.11, 0.038, 6, 10), k.tunic);
    hood.position.set(0, 1.44, -0.02);
    hood.rotation.x = 1.15;
    extras.push(hood);
    cloth.push(hood);
    return body;
  }
  if (id === "vest") {
    const body = new THREE.Mesh(new THREE.CapsuleGeometry(0.2, 0.34, 4, 8), mat(0x2a241c, 0.88));
    extras.push(body);
    const flapL = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.42, 0.08), k.tunic);
    flapL.position.set(-0.12, 1.2, 0.1);
    const flapR = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.42, 0.08), k.tunic);
    flapR.position.set(0.12, 1.2, 0.1);
    extras.push(flapL, flapR);
    cloth.push(flapL, flapR);
    return body;
  }
  if (id === "plate") {
    const body = new THREE.Mesh(new THREE.CapsuleGeometry(0.22, 0.36, 4, 8), k.tunic);
    cloth.push(body);
    const plate = new THREE.Mesh(new THREE.BoxGeometry(0.38, 0.28, 0.12), k.plate);
    plate.position.set(0, 1.22, 0.1);
    extras.push(plate);
    const trim = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.04, 0.04), mat(teamTrim(team), 0.4, 0.25));
    trim.position.set(0, 1.3, 0.16);
    extras.push(trim);
    cloth.push(trim);
    return body;
  }
  const body = new THREE.Mesh(new THREE.CapsuleGeometry(id === "henley" ? 0.23 : 0.21, 0.36, 4, 8), k.tunic);
  cloth.push(body);
  if (id === "henley") {
    const collar = new THREE.Mesh(new THREE.TorusGeometry(0.09, 0.028, 6, 10), k.tunic);
    collar.position.set(0, 1.42, 0);
    collar.rotation.x = 1.2;
    extras.push(collar);
    cloth.push(collar);
  }
  return body;
}

function makeHead(look: Appearance, k: Kit) {
  const head =
    look.face === "square"
      ? new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.3, 0.3), k.flesh)
      : new THREE.Mesh(new THREE.SphereGeometry(look.face === "pale" ? 0.175 : look.face === "umber" ? 0.168 : 0.17, 12, 10), k.flesh);
  if (look.face === "olive") head.scale.set(0.92, 1.08, 1);
  const eyeM = mat(0x1a1410, 0.4);
  const eyeL = new THREE.Mesh(new THREE.BoxGeometry(0.045, 0.028, 0.03), eyeM);
  eyeL.position.set(-0.055, 0.02, -0.14);
  const eyeR = eyeL.clone();
  eyeR.position.x = 0.055;
  head.add(eyeL, eyeR);
  if (look.face === "square") {
    const brow = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.04, 0.06), k.flesh);
    brow.position.set(0, 0.08, -0.14);
    head.add(brow);
  } else {
    const nose = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.05, 0.05), k.flesh);
    nose.position.set(0, -0.01, -0.16);
    head.add(nose);
  }
  const earL = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.06, 0.04), k.flesh);
  earL.name = "ear";
  earL.position.set(-0.16, 0, 0);
  const earR = earL.clone();
  earR.position.x = 0.16;
  head.add(earL, earR);
  return head;
}

function dressHair(head: THREE.Mesh, id: HairId, k: Kit) {
  const hair = k.hair;
  if (id === "buzz") {
    const cap = new THREE.Mesh(new THREE.SphereGeometry(0.175, 10, 8, 0, Math.PI * 2, 0, Math.PI * 0.48), hair);
    cap.position.y = 0.02;
    head.add(cap);
    return;
  }
  if (id === "crew") {
    const top = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.08, 0.2), hair);
    top.position.set(0, 0.14, 0.02);
    head.add(top);
    return;
  }
  if (id === "mop") {
    const top = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.12, 0.3), hair);
    top.position.set(0, 0.12, 0.02);
    const bang = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.08, 0.08), hair);
    bang.position.set(0, 0.06, -0.16);
    head.add(top, bang);
    return;
  }
  if (id === "fade") {
    const top = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.1, 0.18), hair);
    top.position.set(0, 0.14, 0);
    const sideL = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.12, 0.16), hair);
    sideL.position.set(-0.14, 0.04, 0);
    const sideR = sideL.clone();
    sideR.position.x = 0.14;
    head.add(top, sideL, sideR);
    return;
  }
  const top = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.08, 0.18), hair);
  top.position.set(0, 0.12, 0.04);
  const bun = new THREE.Mesh(new THREE.SphereGeometry(0.07, 8, 6), hair);
  bun.position.set(0, 0.16, 0.14);
  head.add(top, bun);
}

function dressBeard(head: THREE.Mesh, id: BeardId, k: Kit) {
  if (id === "none") return;
  const hair = mat(BEARD_HEX, 0.9);
  if (id === "stubble") {
    const jaw = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.04, 0.12), hair);
    jaw.position.set(0, -0.12, -0.08);
    head.add(jaw);
    return;
  }
  if (id === "goatee") {
    const chin = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.1, 0.08), hair);
    chin.position.set(0, -0.16, -0.12);
    head.add(chin);
    return;
  }
  if (id === "full") {
    const jaw = new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.14, 0.16), hair);
    jaw.position.set(0, -0.14, -0.06);
    const cheekL = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.12, 0.1), hair);
    cheekL.position.set(-0.12, -0.08, -0.08);
    const cheekR = cheekL.clone();
    cheekR.position.x = 0.12;
    head.add(jaw, cheekL, cheekR);
    return;
  }
  if (id === "braid") {
    const chin = new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.08, 0.07), hair);
    chin.position.set(0, -0.16, -0.12);
    const braid = new THREE.Mesh(new THREE.BoxGeometry(0.045, 0.18, 0.045), hair);
    braid.position.set(0, -0.28, -0.12);
    const tie = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.03, 0.06), k.helm);
    tie.position.set(0, -0.22, -0.12);
    head.add(chin, braid, tie);
    return;
  }
  if (id === "stache") {
    const stache = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.035, 0.06), hair);
    stache.position.set(0, -0.06, -0.15);
    const tipL = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.025, 0.04), hair);
    tipL.position.set(-0.09, -0.08, -0.14);
    const tipR = tipL.clone();
    tipR.position.x = 0.09;
    head.add(stache, tipL, tipR);
    return;
  }
  if (id === "mutton") {
    const chopL = new THREE.Mesh(new THREE.BoxGeometry(0.055, 0.18, 0.1), hair);
    chopL.position.set(-0.14, -0.08, -0.04);
    const chopR = chopL.clone();
    chopR.position.x = 0.14;
    const burnL = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.1, 0.06), hair);
    burnL.position.set(-0.15, 0.04, 0);
    const burnR = burnL.clone();
    burnR.position.x = 0.15;
    head.add(chopL, chopR, burnL, burnR);
    return;
  }
  if (id === "soul") {
    const patch = new THREE.Mesh(new THREE.BoxGeometry(0.045, 0.055, 0.04), hair);
    patch.position.set(0, -0.12, -0.155);
    head.add(patch);
    return;
  }
  if (id === "forked") {
    const jaw = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.1, 0.12), hair);
    jaw.position.set(0, -0.14, -0.08);
    const tineL = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.16, 0.06), hair);
    tineL.position.set(-0.06, -0.26, -0.1);
    const tineR = tineL.clone();
    tineR.position.x = 0.06;
    head.add(jaw, tineL, tineR);
    return;
  }
  const brush = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.07, 0.08), hair);
  brush.position.set(0, -0.07, -0.15);
  const hang = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.08, 0.07), hair);
  hang.position.set(0, -0.13, -0.16);
  const chin = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.08, 0.08), hair);
  chin.position.set(0, -0.18, -0.12);
  head.add(brush, hang, chin);
}

function dressAccessory(head: THREE.Mesh, id: AccessoryId, k: Kit, team: Team, cloth: THREE.Mesh[]) {
  if (id === "none") return;
  if (id === "glasses") {
    const frame = mat(0x1a1814, 0.35, 0.25);
    const lens = mat(0x3a4a58, 0.18, 0.55);
    const bridge = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.02, 0.02), frame);
    bridge.position.set(0, 0.02, -0.16);
    const rimL = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.05, 0.02), frame);
    rimL.position.set(-0.06, 0.02, -0.155);
    const rimR = rimL.clone();
    rimR.position.x = 0.06;
    const glassL = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.035, 0.012), lens);
    glassL.position.set(-0.06, 0.02, -0.162);
    const glassR = glassL.clone();
    glassR.position.x = 0.06;
    const armL = new THREE.Mesh(new THREE.BoxGeometry(0.02, 0.015, 0.12), frame);
    armL.position.set(-0.1, 0.025, -0.08);
    const armR = armL.clone();
    armR.position.x = 0.1;
    head.add(bridge, rimL, rimR, glassL, glassR, armL, armR);
    return;
  }
  if (id === "scarf") {
    const wrap = new THREE.Mesh(new THREE.TorusGeometry(0.12, 0.042, 6, 12), k.tunic);
    wrap.position.set(0, -0.26, 0.02);
    wrap.rotation.x = 1.15;
    const tail = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.22, 0.04), k.tunic);
    tail.position.set(0.1, -0.36, 0.04);
    tail.rotation.z = -0.25;
    const knot = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.06, 0.06), mat(teamTrim(team), 0.5, 0.12));
    knot.position.set(0.02, -0.28, -0.1);
    head.add(wrap, tail, knot);
    cloth.push(wrap, tail);
    return;
  }
  if (id === "earpro") {
    const band = new THREE.Mesh(new THREE.TorusGeometry(0.17, 0.018, 5, 12, Math.PI), k.helm);
    band.position.y = 0.04;
    band.rotation.z = Math.PI;
    const cupL = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.1, 0.08), k.helm);
    cupL.position.set(-0.18, 0.02, 0);
    const cupR = cupL.clone();
    cupR.position.x = 0.18;
    const padL = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.08, 0.06), mat(0x2a241c, 0.9));
    padL.position.set(-0.14, 0.02, 0);
    const padR = padL.clone();
    padR.position.x = 0.14;
    head.add(band, cupL, cupR, padL, padR);
    cloth.push(band, cupL, cupR);
    return;
  }
  if (id === "mask") {
    const cover = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.12, 0.1), mat(0x2a241c, 0.82));
    cover.position.set(0, -0.08, -0.12);
    const vent = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.04, 0.04), k.plate);
    vent.position.set(0, -0.1, -0.17);
    const strapL = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.03, 0.14), mat(0x1a1814, 0.88));
    strapL.position.set(-0.12, -0.04, -0.02);
    const strapR = strapL.clone();
    strapR.position.x = 0.12;
    head.add(cover, vent, strapL, strapR);
    return;
  }
  const cup = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.08, 0.05), k.helm);
  cup.position.set(-0.18, 0.02, 0.02);
  const boom = new THREE.Mesh(new THREE.BoxGeometry(0.015, 0.015, 0.16), k.plate);
  boom.position.set(-0.12, -0.04, -0.08);
  boom.rotation.y = 0.45;
  boom.rotation.x = 0.2;
  const mic = new THREE.Mesh(new THREE.SphereGeometry(0.022, 6, 5), k.plate);
  mic.position.set(-0.04, -0.08, -0.16);
  const cable = new THREE.Mesh(new THREE.BoxGeometry(0.012, 0.1, 0.012), mat(0x1a1814, 0.9));
  cable.position.set(-0.16, -0.1, 0.04);
  head.add(cup, boom, mic, cable);
  cloth.push(cup);
}

function dressHat(head: THREE.Mesh, id: HatId, k: Kit, _team: Team, cloth: THREE.Mesh[]) {
  if (id === "none") {
    const helm = new THREE.Mesh(new THREE.SphereGeometry(0.01, 4, 4), k.helm);
    helm.visible = false;
    head.add(helm);
    return helm;
  }
  if (id === "watch") {
    const cap = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.19, 0.14, 10), k.helm);
    cap.position.y = 0.1;
    head.add(cap);
    cloth.push(cap);
    return cap;
  }
  if (id === "ushanka") {
    const crown = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.16, 0.32), k.helm);
    crown.position.y = 0.12;
    const flapL = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.16, 0.16), k.helm);
    flapL.position.set(-0.2, 0.02, 0);
    const flapR = flapL.clone();
    flapR.position.x = 0.2;
    crown.add(flapL, flapR);
    head.add(crown);
    cloth.push(crown, flapL, flapR);
    return crown;
  }
  if (id === "boonie") {
    const dome = new THREE.Mesh(new THREE.SphereGeometry(0.175, 10, 8, 0, Math.PI * 2, 0, Math.PI * 0.52), k.helm);
    dome.position.y = 0.08;
    const brim = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.28, 0.02, 12), k.helm);
    brim.position.y = -0.02;
    dome.add(brim);
    head.add(dome);
    cloth.push(dome, brim);
    return dome;
  }
  const helm = new THREE.Mesh(new THREE.SphereGeometry(0.19, 12, 8, 0, Math.PI * 2, 0, Math.PI * 0.58), k.helm);
  helm.position.y = 0.04;
  const brim = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.03, 0.12), k.helm);
  brim.position.set(0, -0.04, -0.1);
  helm.add(brim);
  head.add(helm);
  cloth.push(helm, brim);
  return helm;
}

function makeLeg(side: 1 | -1, k: Kit, extras: THREE.Mesh[], look: Appearance) {
  const hip = new THREE.Group();
  hip.position.set(side * 0.1, 0.88, side > 0 ? -0.02 : 0.02);
  hip.rotation.z = side * 0.03;
  const thighR = look.pants === "slim" ? 0.068 : look.pants === "cargo" ? 0.096 : 0.088;
  const thighLen = 0.4;
  const thigh = bone(0, 0, 0, 0, -thighLen, 0, thighR, k.pants);
  hip.add(thigh);
  const cloth: THREE.Mesh[] = [thigh];
  if (look.pants === "cargo") {
    const pouch = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.1, 0.08), k.pants);
    pouch.position.set(side * 0.08, -0.18, 0.04);
    hip.add(pouch);
    extras.push(pouch);
    cloth.push(pouch);
  }
  const knee = new THREE.Group();
  knee.position.y = -thighLen;
  hip.add(knee);
  const shinLen = look.pants === "shorts" ? 0.32 : 0.42;
  const shinMat = look.pants === "shorts" ? k.flesh : k.pants;
  const shinR = look.pants === "slim" ? 0.058 : look.pants === "shorts" ? 0.06 : 0.078;
  const shin = bone(0, 0, 0, 0, -shinLen, 0, shinR, shinMat);
  knee.add(shin);
  if (look.pants !== "shorts") cloth.push(shin);
  if (look.pants === "wrap") {
    const puttee = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.082, 0.22, 8), k.pants);
    puttee.position.y = -shinLen * 0.45;
    knee.add(puttee);
    cloth.push(puttee);
  }
  if (look.pants === "armor") {
    const plate = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.22, 0.1), k.plate);
    plate.position.set(0, -shinLen * 0.45, 0.04);
    knee.add(plate);
    extras.push(plate);
  }
  const foot = makeShoe(look.shoes, k, shinLen);
  knee.add(foot);
  return { hip, knee, cloth, hits: [thigh, shin, foot] };
}

function makeShoe(id: ShoesId, k: Kit, shinLen: number) {
  if (id === "sneaker") {
    const foot = new THREE.Mesh(new THREE.BoxGeometry(0.13, 0.07, 0.2), k.boot);
    foot.position.set(0, -shinLen - 0.035, -0.07);
    const stripe = new THREE.Mesh(new THREE.BoxGeometry(0.132, 0.02, 0.06), mat(0xd8d0c4, 0.7));
    stripe.position.set(0, 0.02, -0.02);
    foot.add(stripe);
    foot.castShadow = true;
    return foot;
  }
  if (id === "wrap") {
    const foot = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.05, 0.16), k.boot);
    foot.position.set(0, -shinLen - 0.025, -0.05);
    foot.castShadow = true;
    return foot;
  }
  if (id === "steel") {
    const foot = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.1, 0.24), k.boot);
    foot.position.set(0, -shinLen - 0.05, -0.08);
    const cap = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.08, 0.08), k.plate);
    cap.position.set(0, 0.01, -0.1);
    foot.add(cap);
    foot.castShadow = true;
    return foot;
  }
  if (id === "bare") {
    const foot = new THREE.Mesh(new THREE.SphereGeometry(0.07, 8, 6), k.flesh);
    foot.scale.set(1.1, 0.7, 1.4);
    foot.position.set(0, -shinLen - 0.03, -0.05);
    foot.castShadow = true;
    return foot;
  }
  const foot = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.09, 0.22), k.boot);
  foot.position.set(0, -shinLen - 0.045, -0.08);
  foot.castShadow = true;
  return foot;
}

function bone(
  ax: number,
  ay: number,
  az: number,
  bx: number,
  by: number,
  bz: number,
  r: number,
  material: THREE.Material,
) {
  _a.set(ax, ay, az);
  _b.set(bx, by, bz);
  const dist = _a.distanceTo(_b);
  const mid = Math.max(0.02, dist - r * 1.6);
  const mesh = new THREE.Mesh(new THREE.CapsuleGeometry(r, mid, 3, 6), material);
  _mid.addVectors(_a, _b).multiplyScalar(0.5);
  mesh.position.copy(_mid);
  _dir.subVectors(_b, _a);
  if (_dir.lengthSq() > 1e-8) mesh.quaternion.setFromUnitVectors(_up, _dir.normalize());
  mesh.castShadow = true;
  return mesh;
}

function mat(color: number, roughness: number, metalness = 0.04) {
  return new THREE.MeshStandardMaterial({ color, roughness, metalness });
}

function clearGroup(root: THREE.Group) {
  const kids = [...root.children];
  for (const c of kids) {
    root.remove(c);
    c.traverse((obj) => {
      if (obj instanceof THREE.Mesh) obj.geometry.dispose();
    });
  }
}
