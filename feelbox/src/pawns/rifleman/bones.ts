import * as THREE from "three";
import { SOLDIER_WRIST } from "../../hands";

/**
 * The soldier's skeleton, in metres, facing -Z. `d` is +1 for the +X side (the firing
 * hand) and -1 for the other. Everything here is the bind pose the cloth is cut to.
 */

/** The rifle is modelled at 0.72 scale; a soldier carries it full size, butt at the origin. */
export const RIFLE_SCALE = 1 / 0.72;
export const BUTT = 251;

export const BODY_Y = 1.18;
export const HIP_Y = 0.893;
export const HIP_X = 0.092;
export const THIGH = 0.435;
export const SHIN = 0.36;
/** Ankle above the ground with the sole flat. */
export const ANKLE = 0.1;
/** Waist joint over the hips, and the torso mesh's centre over the waist. */
export const WAIST = 0.09;
export const SPINE = BODY_Y - HIP_Y - WAIST;

export const shoulderAt = (d: number) => new THREE.Vector3(d * 0.192, 0.182, 0.004);

const UPPER = 0.274;
const FORE = 0.238;
const upperDir = (d: number) => new THREE.Vector3(d * 0.24, -0.96, -0.1).normalize();
const foreDir = (d: number) => new THREE.Vector3(-d * 0.1, -0.84, -0.54).normalize();
const elbow = (d: number) => shoulderAt(d).addScaledVector(upperDir(d), UPPER);

export const ARM = {
  upper: UPPER,
  fore: FORE,
  upperDir,
  foreDir,
  elbow,
  wrist: (d: number) => elbow(d).addScaledVector(foreDir(d), FORE),
  /** The support hand rides this far (mm) behind where a player holds it. */
  supportBack: 128,
};

/** Where each wrist sits on the carried rifle. */
export const GRIPS = [1, -1].map((d) => {
  const [x, y, z] = d > 0 ? SOLDIER_WRIST.right : SOLDIER_WRIST.left;
  return new THREE.Vector3(x, y, z + (d > 0 ? 0 : ARM.supportBack) - BUTT).multiplyScalar(RIFLE_SCALE * 0.001);
});

const _x = new THREE.Vector3();
const _y = new THREE.Vector3();
const _z = new THREE.Vector3();
const _m = new THREE.Matrix4();

/** Bone turned so its -Y runs along `dir`, with +Z as near `back` as it can be. */
export function along(out: THREE.Quaternion, dir: THREE.Vector3, back: THREE.Vector3) {
  _y.copy(dir).normalize().negate();
  _z.copy(back).addScaledVector(_y, -back.dot(_y));
  if (_z.lengthSq() < 1e-8) _z.set(0, 0, 1).addScaledVector(_y, -_y.z);
  _z.normalize();
  _x.crossVectors(_y, _z);
  return out.setFromRotationMatrix(_m.makeBasis(_x, _y, _z));
}

const _d = new THREE.Vector3();
const _p = new THREE.Vector3();

/**
 * Middle joint of a two-bone limb from `a` toward `b`, bent toward `pole`.
 * A target out of reach pulls the limb straight and `b` in to where it ends.
 */
export function bend(out: THREE.Vector3, a: THREE.Vector3, b: THREE.Vector3, la: number, lb: number, pole: THREE.Vector3) {
  _d.subVectors(b, a);
  let D = _d.length() || 1e-4;
  _d.divideScalar(D);
  const most = (la + lb) * 0.998,
    least = Math.abs(la - lb) + 0.02;
  if (D > most || D < least) {
    D = D > most ? most : least;
    b.copy(a).addScaledVector(_d, D);
  }
  const k = (la * la - lb * lb + D * D) / (2 * D);
  const h = Math.sqrt(Math.max(0, la * la - k * k));
  _p.copy(pole).addScaledVector(_d, -pole.dot(_d)).normalize();
  return out.copy(a).addScaledVector(_d, k).addScaledVector(_p, h);
}

/** The side the elbow points to in the bind pose. */
export function bindBack(d: number) {
  return new THREE.Vector3().addVectors(ARM.upperDir(d), ARM.foreDir(d).negate());
}
