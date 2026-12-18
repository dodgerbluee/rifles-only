import * as T from "three";
import type { Team } from "../../match";
import type { PawnParts, PawnSkin } from "../../pawn";
import { resolveLook, packLook, skinFromLook, type Appearance } from "../../look";
import { material, portraitMaterial } from "./geometry";
import { sculptHead } from "./head";
import { boot, uniform, sleeves, leg, rifle } from "./kit";

const hidden = new T.MeshBasicMaterial({ visible: false });
const headFinish = portraitMaterial();
const steelFinish = material(0.53, 0.24);

export function buildRifleman(
  root: T.Group,
  team: Team,
  botId?: number,
  kit?: PawnSkin | Appearance | string,
): PawnParts {
  root.traverse((o) => {
    if (o instanceof T.Mesh) o.geometry.dispose();
  });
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
  held.position.set(-0.174, 0.011, -0.057);
  held.rotation.set(-0.24, -0.74, 0, "YXZ");
  held.userData.shouldered = true;
  shoulders.add(held);
  const render = typeof document !== "undefined";
  const fabric = render ? material(0.9, 0, true) : null;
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
      hip.add(leg(look, d, false).mesh(fabric));
      knee.add(leg(look, d, true).mesh(fabric));
      const foot = boot(look, d).mesh(fabric);
      foot.geometry.translate(0, .36, 0);
      foot.position.y = -.36;
      knee.add(foot);
      knee.userData.foot = foot;
    }
    return { hip, knee };
  }
  const left = limb(1),
    right = limb(-1);
  const walk = { lHip: left.hip, rHip: right.hip, lKnee: left.knee, rKnee: right.knee };
  if (fabric) {
    const dye = team === "ember" ? 0xbd4227 : 0x2c6fad;
    const accent = team === "ember" ? 0xffbb58 : 0xb3e0ef;
    const coat = uniform(look, dye, accent).mesh(fabric);
    coat.geometry.addEventListener("dispose", () => fabric.dispose());
    coat.userData.fieldUniform = true;
    cloth.push(coat);
    body.add(coat);
    const arms = sleeves(look, dye, accent).mesh(fabric);
    arms.position.set(0, -0.19, 0.05);
    shoulders.add(arms);
    head.add(sculptHead(look, dye, accent).mesh(headFinish));
    held.add(rifle().mesh(steelFinish));
  }
  Object.assign(root.userData, {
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
