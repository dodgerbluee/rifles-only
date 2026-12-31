import { carriedKar } from "../../rifleModel";
import * as T from "three";
import type { Team } from "../../match";
import type { PawnParts, PawnSkin } from "../../pawn";
import { resolveLook, packLook, skinFromLook, type Appearance } from "../../look";
import type { Forge } from "../../forge";
import { sculptHead } from "./head";
import { CARRY, boot, uniform, sleeves, leg } from "./kit";
import { PALETTES, headMaterial, soldierMaterial } from "./palette";

const hidden = new T.MeshBasicMaterial({ visible: false });

// Outfits repeat across a match and every respawn, so parts are cached by the
// choices that shape them. Disposing one only drops its GPU copy; it uploads
// again if another soldier still wears it.
const parts = new Map<string, T.BufferGeometry>();
function part(key: string, build: () => Forge, material: T.Material) {
  let g = parts.get(key);
  if (!g) {
    g = build().geometry();
    parts.set(key, g);
  }
  const m = new T.Mesh(g, material);
  m.castShadow = m.receiveShadow = true;
  m.raycast = () => {};
  return m;
}

export function buildRifleman(
  root: T.Group,
  team: Team,
  botId?: number,
  kit?: PawnSkin | Appearance | string,
): PawnParts {
  root.traverse((o) => {
    if (o instanceof T.Mesh) o.geometry.dispose();
  });
  (root.userData.riflemanCloth as T.Material | undefined)?.dispose();
  root.clear();
  const look = resolveLook(kit, botId);
  const hits: T.Mesh[] = [],
    cloth: T.Mesh[] = [];
  // Gameplay uses a fixed silhouette for every outfit. The server only builds
  // these simple surfaces, never the high-resolution cosmetic geometry.
  function target(parent: T.Object3D, shape: T.BufferGeometry, y: number, part: "body" | "head" = "body") {
    const m = new T.Mesh(shape, hidden);
    m.position.y = y;
    m.userData = { botId, team, part };
    parent.add(m);
    return m;
  }
  const body = target(root, new T.CylinderGeometry(0.223, 0.18, 0.585, 12), 1.18);
  const head = target(body, new T.SphereGeometry(0.136, 14, 10), 0.426, "head");
  head.position.z = -0.055;
  const helm = target(head, new T.SphereGeometry(0.116, 12, 6), 0.039, "head");
  for (const d of [-1, 1]) {
    const arm = target(body, new T.CapsuleGeometry(0.077, 0.233, 3, 8), 0.068);
    arm.position.x = d * 0.223;
    arm.position.z = -0.075;
    arm.rotation.x = 0.54;
    hits.push(arm);
  }
  const held = new T.Group();
  const shoulders = new T.Group();
  shoulders.position.set(0, 0.19, -0.05);
  body.add(shoulders);
  // Butt in the right shoulder, muzzle closing on the line of sight.
  held.position.set(CARRY.x, CARRY.y - 0.19, CARRY.z + 0.05);
  held.rotation.set(CARRY.pitch, CARRY.yaw, 0, "YXZ");
  held.userData.shouldered = true;
  shoulders.add(held);
  const render = typeof document !== "undefined";
  const fabric = render ? soldierMaterial() : null;
  const c = PALETTES[team];
  const kitKey = `${team}|${look.shirt}|${look.pants}|${look.shoes}`;
  function limb(d: number) {
    const hip = new T.Group(),
      knee = new T.Group();
    hip.position.set(d * 0.092, 0.893, -d * 0.033);
    hip.rotation.z = d * 0.116;
    hip.rotation.y = -d * 0.14;
    knee.position.y = -0.435;
    hip.add(knee);
    root.add(hip);
    hits.push(target(hip, new T.CapsuleGeometry(0.091, 0.303, 3, 8), -0.204));
    hits.push(target(knee, new T.CapsuleGeometry(0.075, 0.314, 3, 8), -0.226));
    if (fabric) {
      hip.add(part(`thigh|${d}|${kitKey}`, () => leg(look, d, false, c), fabric));
      knee.add(part(`shin|${d}|${kitKey}`, () => leg(look, d, true, c), fabric));
      // Pivot at the ankle.
      const foot = new T.Group();
      foot.position.y = -0.36;
      const sole = part(`boot|${d}|${kitKey}`, () => boot(look, d, c), fabric);
      sole.position.y = 0.36;
      foot.add(sole);
      knee.add(foot);
      knee.userData.foot = foot;
    }
    return { hip, knee };
  }
  const left = limb(1),
    right = limb(-1);
  const walk = { lHip: left.hip, rHip: right.hip, lKnee: left.knee, rKnee: right.knee };
  if (fabric) {
    const wrap = look.accessory === "scarf";
    const coat = part(`coat|${wrap}|${kitKey}`, () => uniform(look, 0, 0, c), fabric);
    coat.userData.fieldUniform = true;
    cloth.push(coat);
    body.add(coat);
    const arms = part(`arms|${kitKey}`, () => sleeves(look, 0, 0, c), fabric);
    arms.position.set(0, -0.19, 0.05);
    shoulders.add(arms);
    const { face, beard, hair, hat, accessory } = look;
    head.add(part(`head|${team}|${face}|${beard}|${hair}|${hat}|${accessory}`, () => sculptHead(look, 0, 0, c), headMaterial()));
    held.add(carriedKar());
  }
  Object.assign(root.userData, {
    riflemanCloth: fabric,
    shoulders,
    body,
    bodyRestY: body.position.y,
    head,
    helm,
    cloth,
    walk,
    rifle: held,
    team,
    look,
    lookId: packLook(look),
    skin: skinFromLook(look),
    gait: root.userData.gait ?? 0,
    walkX: root.position.x,
    walkZ: root.position.z,
  });
  return { body, head, helm, rifle: held, walk, cloth, hits };
}
