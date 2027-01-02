import { carriedKar } from "../../rifleModel";
import * as T from "three";
import type { Team } from "../../match";
import type { PawnParts, PawnSkin } from "../../pawn";
import { resolveLook, packLook, skinFromLook, type Appearance } from "../../look";
import type { Forge } from "../../forge";
import { sculptHead } from "./head";
import { BODY_Y, HIP_X, HIP_Y, SHIN, THIGH } from "./bones";
import { glove } from "./kit";
import { rigPawn } from "./motion";
import { BONE, BONES, bindInverses, bodyGeometry } from "./skin";
import { PALETTES, headMaterial, soldierMaterial } from "./palette";

const hidden = new T.MeshBasicMaterial({ visible: false });

// Outfits repeat across a match and every respawn, so parts are cached by the
// choices that shape them. Disposing one only drops its GPU copy; it uploads
// again if another soldier still wears it.
const parts = new Map<string, T.BufferGeometry>();
function cached(key: string, build: () => T.BufferGeometry) {
  let g = parts.get(key);
  if (!g) parts.set(key, (g = build()));
  return g;
}
function part(key: string, build: () => Forge, material: T.Material) {
  const m = new T.Mesh(cached(key, () => build().geometry()), material);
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
  (root.userData.skeleton as T.Skeleton | undefined)?.dispose();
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
  const body = target(root, new T.CylinderGeometry(0.223, 0.18, 0.585, 12), BODY_Y);
  const head = target(body, new T.SphereGeometry(0.136, 14, 10), 0.426, "head");
  const helm = target(head, new T.SphereGeometry(0.116, 12, 6), 0.039, "head");
  const group = (parent: T.Object3D, y = 0) => {
    const g = new T.Group();
    g.position.y = y;
    parent.add(g);
    return g;
  };
  const pelvis = group(root, HIP_Y);
  const held = group(body);
  held.userData.shouldered = true;
  const sides = [1, -1].map((d) => {
    const hip = group(root, HIP_Y);
    hip.position.x = d * HIP_X;
    const knee = group(hip, -THIGH);
    const foot = group(knee, -SHIN);
    hits.push(target(hip, new T.CapsuleGeometry(0.091, 0.303, 3, 8), -0.204));
    hits.push(target(knee, new T.CapsuleGeometry(0.075, 0.314, 3, 8), -0.226));
    const upper = group(body),
      fore = group(body),
      hand = group(body);
    hits.push(target(upper, new T.CapsuleGeometry(0.07, 0.174, 3, 8), -0.137));
    return { hip, knee, foot, upper, fore, hand };
  });
  const [left, right] = sides as [(typeof sides)[0], (typeof sides)[0]];
  const walk = { lHip: left.hip, rHip: right.hip, lKnee: left.knee, rKnee: right.knee };

  const fabric = typeof document !== "undefined" ? soldierMaterial() : null;
  let skeleton: T.Skeleton | undefined;
  if (fabric) {
    const c = PALETTES[team];
    const wrap = look.accessory === "scarf";
    const bones: T.Object3D[] = new Array(BONES);
    bones[BONE.pelvis] = pelvis;
    bones[BONE.chest] = body;
    sides.forEach((s, i) => {
      bones[BONE.hip[i]!] = s.hip;
      bones[BONE.knee[i]!] = s.knee;
      bones[BONE.foot[i]!] = s.foot;
      bones[BONE.upper[i]!] = s.upper;
      bones[BONE.fore[i]!] = s.fore;
    });
    // Any node can drive a skeleton; it only reads world matrices.
    skeleton = new T.Skeleton(bones as T.Bone[], bindInverses());
    const suit = new T.SkinnedMesh(
      cached(`suit|${wrap}|${team}|${look.shirt}|${look.pants}|${look.shoes}`, () => bodyGeometry(look, c)),
      fabric,
    );
    suit.bind(skeleton, new T.Matrix4());
    // Covers every pose, so culling never has to measure the skin.
    suit.boundingSphere = new T.Sphere(new T.Vector3(0, 0.8, 0), 1.7);
    suit.castShadow = suit.receiveShadow = true;
    suit.raycast = () => {};
    suit.userData.fieldUniform = true;
    cloth.push(suit);
    root.add(suit);
    const { face, beard, hair, hat, accessory } = look;
    head.add(part(`head|${team}|${face}|${beard}|${hair}|${hat}|${accessory}`, () => sculptHead(look, 0, 0, c), headMaterial()));
    sides.forEach((s, i) => s.hand.add(part(`glove|${i}`, () => glove(i ? -1 : 1), headMaterial())));
    held.add(carriedKar());
  }
  Object.assign(root.userData, {
    riflemanCloth: fabric,
    skeleton,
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
  const each = <K extends keyof (typeof sides)[0]>(k: K) => sides.map((s) => s[k]);
  rigPawn(
    root,
    { pelvis, body, head, held, hips: each("hip"), knees: each("knee"), feet: each("foot"), uppers: each("upper"), fores: each("fore"), hands: each("hand") },
    (botId ?? 0) * 1.37,
  );
  return { body, head, helm, rifle: held, walk, cloth, hits };
}
