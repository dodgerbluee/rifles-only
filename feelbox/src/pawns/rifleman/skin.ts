import * as THREE from "three";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";
import { smoothstep } from "../../forge";
import type { Appearance } from "../../look";
import { ARM, BODY_Y, HIP_X, HIP_Y, SHIN, THIGH, along, bindBack, shoulderAt } from "./bones";
import { bands, boot, coat, gear, onArm, trousers } from "./kit";
import type { Palette } from "./palette";

/** Bone order in the skeleton. Sides come as +X then -X. */
export const BONE = { pelvis: 0, chest: 1, hip: [2, 5], knee: [3, 6], foot: [4, 7], upper: [8, 10], fore: [9, 11] } as const;
export const BONES = 12;

type Weigh = (p: THREE.Vector3) => [bone: number, weight: number][];

/** Fix each vertex to up to four bones, and move the part into the root frame. */
function bind(g: THREE.BufferGeometry, place: THREE.Matrix4, weigh: Weigh) {
  g.applyMatrix4(place);
  const pos = g.attributes.position!;
  const index = new Uint8Array(pos.count * 4);
  const weight = new Float32Array(pos.count * 4);
  const p = new THREE.Vector3();
  for (let i = 0; i < pos.count; i++) {
    p.fromBufferAttribute(pos, i);
    const on = weigh(p).filter((w) => w[1] > 0.001);
    const sum = on.reduce((s, w) => s + w[1], 0);
    on.slice(0, 4).forEach(([b, w], k) => {
      index[i * 4 + k] = b;
      weight[i * 4 + k] = w / sum;
    });
  }
  g.setAttribute("skinIndex", new THREE.Uint8BufferAttribute(index, 4));
  g.setAttribute("skinWeight", new THREE.Float32BufferAttribute(weight, 4));
  return g;
}

/** Waist to chest, and below the belt the skirt swings with the thighs. */
const trunk: Weigh = (p) => {
  const y = p.y - BODY_Y;
  // The pack hangs off the shoulders in one piece.
  const pack = y > -0.15 && p.z > 0.142;
  const chest = pack ? 1 : smoothstep(y, -0.2, 0.06);
  const skirt = Math.max(smoothstep(-y, 0.21, 0.36) * 0.62, smoothstep(-y, 0.3, 0.5) * 0.96);
  const side = smoothstep(p.x, -0.09, 0.09);
  const low = 1 - chest;
  return [
    [BONE.chest, chest],
    [BONE.pelvis, low * (1 - skirt)],
    [BONE.hip[0], low * skirt * side],
    [BONE.hip[1], low * skirt * (1 - side)],
  ];
};

/** Trunk and sleeves are one surface, so each point is shared out by which it lies on. */
const coatCloth: Weigh = (p) => {
  const k = onArm(p.x * 1000, (p.y - BODY_Y) * 1000, p.z * 1000);
  const out = k < 1 ? trunk(p).map(([b, w]) => [b, w * (1 - k)] as [number, number]) : [];
  if (k > 0) for (const [b, w] of arm(p)) out.push([b, w * k]);
  const chest = out.filter((w) => w[0] === BONE.chest).reduce((t, w) => t + w[1], 0);
  return [[BONE.chest, chest] as [number, number], ...out.filter((w) => w[0] !== BONE.chest)].sort((a, b) => b[1] - a[1]);
};

const trouser = (i: 0 | 1): Weigh => (p) => {
  const y = p.y - HIP_Y;
  const hip = smoothstep(-y, -0.03, 0.09);
  const knee = smoothstep(-y, THIGH - 0.062, THIGH + 0.062);
  const foot = smoothstep(-y, THIGH + SHIN - 0.03, THIGH + SHIN + 0.035);
  return [
    [BONE.pelvis, 1 - hip],
    [BONE.hip[i], hip * (1 - knee)],
    [BONE.knee[i], knee * (1 - foot)],
    [BONE.foot[i], foot],
  ];
};

const arm: Weigh = (p) => {
  const i = p.x > 0 ? 0 : 1;
  const d = p.x > 0 ? 1 : -1;
  const s = shoulderAt(d).setY(shoulderAt(d).y + BODY_Y);
  const e = ARM.elbow(d).setY(ARM.elbow(d).y + BODY_Y);
  const upper = smoothstep(p.clone().sub(s).dot(ARM.upperDir(d)) + (Math.abs(p.x) - Math.abs(s.x)) * 0.9, -0.075, 0.045);
  const across = ARM.upperDir(d).add(ARM.foreDir(d)).normalize();
  const fore = smoothstep(p.sub(e).dot(across), -0.05, 0.05);
  return [
    [BONE.chest, 1 - upper],
    [BONE.upper[i], upper * (1 - fore)],
    [BONE.fore[i], upper * fore],
  ];
};

/** Coat, kit, trousers and boots as one surface that bends at the joints. `cell` is the cloth's grid in mm. */
export function bodyGeometry(look: Appearance, c: Palette, cell = 13) {
  const at = (x: number, y: number) => new THREE.Matrix4().makeTranslation(x, y, 0);
  const chest = at(0, BODY_Y);
  const parts = [
    bind(coat(look, c, cell).geometry(), chest, coatCloth),
    bind(gear(look, c).geometry(), chest, trunk),
    bind(bands(look, c).geometry(), chest, arm),
    bind(trousers(look, c, cell).geometry(), at(0, HIP_Y), (p) => trouser(p.x > 0 ? 0 : 1)(p)),
  ];
  for (const i of [0, 1] as const) {
    const d = i ? -1 : 1;
    parts.push(bind(boot(look, d, c, Math.min(12, cell * 0.68)).geometry(), at(d * HIP_X, HIP_Y - THIGH), trouser(i)));
  }
  const g = mergeGeometries(parts);
  for (const p of parts) p.dispose();
  return g;
}

/** Where each bone stands while the cloth is cut, as inverses for the skeleton. */
export function bindInverses() {
  const one = new THREE.Vector3(1, 1, 1);
  const none = new THREE.Quaternion();
  const m: THREE.Matrix4[] = [];
  const set = (bone: number, p: THREE.Vector3, q = none) => (m[bone] = new THREE.Matrix4().compose(p, q, one).invert());
  set(BONE.pelvis, new THREE.Vector3(0, HIP_Y, 0));
  set(BONE.chest, new THREE.Vector3(0, BODY_Y, 0));
  for (const i of [0, 1] as const) {
    const d = i ? -1 : 1;
    set(BONE.hip[i], new THREE.Vector3(d * HIP_X, HIP_Y, 0));
    set(BONE.knee[i], new THREE.Vector3(d * HIP_X, HIP_Y - THIGH, 0));
    set(BONE.foot[i], new THREE.Vector3(d * HIP_X, HIP_Y - THIGH - SHIN, 0));
    const back = bindBack(d);
    const lift = (v: THREE.Vector3) => v.setY(v.y + BODY_Y);
    set(BONE.upper[i], lift(shoulderAt(d)), along(new THREE.Quaternion(), ARM.upperDir(d), back));
    set(BONE.fore[i], lift(ARM.elbow(d)), along(new THREE.Quaternion(), ARM.foreDir(d), back));
  }
  return m;
}
