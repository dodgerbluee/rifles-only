/**
 * Small WebGL snapshots for Model option tiles (shirt / hat / melee / …).
 */
import * as THREE from "three";
import { makeMelee } from "./knife-variants";
import {
  applyLookChoice,
  lookDetailCam,
  packLook,
  type Appearance,
  type LookSlot,
} from "./look";
import type { Team } from "./match";
import { buildPawn, pawnStyle, meshStyle } from "./pawn";
import { headMaterial } from "./pawns/rifleman/palette";
import { sew } from "./pawns/rifleman/tailor";
import { studioEnvironment, studioLights } from "./studioLight";

const SIZE = 176;
const cache = new Map<string, string>();

let renderer: THREE.WebGLRenderer | null = null;
let scene: THREE.Scene | null = null;
let cam: THREE.PerspectiveCamera | null = null;
let root: THREE.Group | null = null;
/** Length of a picture of nothing. */
let blank: number | undefined;

function ensure() {
  if (renderer && scene && cam && root) return;
  renderer = new THREE.WebGLRenderer({
    antialias: true,
    alpha: false,
    preserveDrawingBuffer: true,
    powerPreference: "low-power",
  });
  renderer.setSize(SIZE, SIZE);
  renderer.setPixelRatio(1);
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.2;
  scene = new THREE.Scene();
  scene.background = new THREE.Color(0x141920);
  scene.environment = studioEnvironment(renderer, "studio");
  studioLights(scene);
  // Faces look down -Z, so the soft front light sits there.
  const front = new THREE.DirectionalLight(0xdfe8ff, 2.4);
  front.position.set(-1.8, 3.4, -4);
  scene.add(front);
  scene.add(new THREE.HemisphereLight(0xe6edf8, 0x6a625a, 1.5));
  cam = new THREE.PerspectiveCamera(36, 1, 0.08, 40);
  root = new THREE.Group();
  scene.add(root);
}

function frameCam(slot: LookSlot) {
  const base = lookDetailCam(slot);
  const dist = base.dist * 0.92;
  const theta = meshStyle.current === "rifleman" ? 1.46 : 1.02;
  const phi = Math.PI * 0.86;
  cam!.fov = base.fov;
  cam!.near = 0.08;
  cam!.far = 40;
  cam!.position.set(
    dist * Math.sin(theta) * Math.sin(phi),
    base.aimY + dist * Math.cos(theta),
    dist * Math.sin(theta) * Math.cos(phi),
  );
  cam!.lookAt(0, base.aimY, 0);
  cam!.updateProjectionMatrix();
}

const EYES_AT = 1.606;

/** Just the piece in question, off the rack: no need to dress a whole soldier for a picture of a hat. */
async function piece(team: Team, look: Appearance, slot: LookSlot) {
  ensure();
  const c = cam!;
  if (slot === "melee") {
    const m = makeMelee(look.melee);
    const box = new THREE.Box3().setFromObject(m);
    const mid = box.getCenter(new THREE.Vector3());
    const r = box.getSize(new THREE.Vector3()).length() / 2;
    return () => {
      root!.add(m);
      c.fov = 30;
      c.position.copy(mid).add(new THREE.Vector3(-1, 0.25, 0.1).normalize().multiplyScalar(r / Math.sin(THREE.MathUtils.degToRad(15))));
      c.up.set(0, 0.7, -0.7);
      c.lookAt(mid);
      c.up.set(0, 1, 0);
    };
  }
  const head = lookDetailCam(slot).aimY > 1.5;
  const g = await sew({ what: head ? "head" : "suit", look, team });
  return () => {
    const m = new THREE.Mesh(g, headMaterial());
    if (head) m.position.y = EYES_AT;
    root!.add(m);
    const [aim, dist, fov, turn] = head ? [1.6, 0.94, 23, 0.5] : slot === "shirt" ? [1.1, 2.5, 28, 0.35] : slot === "pants" ? [0.66, 2.1, 28, 0.45] : [0.2, 1.25, 26, 0.9];
    c.fov = fov;
    c.position.set(Math.sin(turn) * dist, aim + 0.08 * dist, -Math.cos(turn) * dist);
    c.lookAt(0, aim, 0);
  };
}

const empty = () => root!.clear();

/** Hands a picture of one option to `show`, now if it is ready and otherwise as soon as it is. */
export function lookOptionThumb(team: Team, base: Appearance, slot: LookSlot, optionId: string, show: (url: string) => void) {
  const look = applyLookChoice(base, slot, optionId);
  const key = `${meshStyle.current}|${team}|${slot}|${optionId}|${packLook(look)}`;
  const hit = cache.get(key);
  if (hit) return show(hit);
  const shoot = (place: () => void, tries = 6) => {
    empty();
    place();
    cam!.updateProjectionMatrix();
    renderer!.render(scene!, cam!);
    const url = renderer!.domElement.toDataURL("image/png");
    empty();
    // Now and then the canvas reads back bare although everything was drawn. Take it again.
    blank ??= (renderer!.render(scene!, cam!), renderer!.domElement.toDataURL("image/png").length);
    if (url.length <= blank && tries > 0) return void requestAnimationFrame(() => shoot(place, tries - 1));
    cache.set(key, url);
    show(url);
  };
  if (meshStyle.current === "rifleman" || slot === "melee") {
    void piece(team, look, slot).then((place) => shoot(place));
    return;
  }
  ensure();
  shoot(() => {
    const prevStyle = pawnStyle.current;
    pawnStyle.current = "limbs";
    buildPawn(root!, team, 0, look);
    pawnStyle.current = prevStyle;
    frameCam(slot);
  });
}

export function clearLookThumbs() {
  cache.clear();
}
