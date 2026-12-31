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
import { studioEnvironment, studioLights } from "./studioLight";

const SIZE = 112;
const cache = new Map<string, string>();

let renderer: THREE.WebGLRenderer | null = null;
let scene: THREE.Scene | null = null;
let cam: THREE.PerspectiveCamera | null = null;
let root: THREE.Group | null = null;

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
  cam = new THREE.PerspectiveCamera(36, 1, 0.08, 40);
  root = new THREE.Group();
  scene.add(root);
}

function frameCam(slot: LookSlot) {
  const base = lookDetailCam(slot);
  const dist = base.dist * (meshStyle.current === "rifleman" && base.aimY > 1.5 ? .52 : .92);
  const theta = meshStyle.current === "rifleman" ? 1.44 : 1.02;
  const phi = Math.PI * 0.92;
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

export function lookOptionThumb(team: Team, base: Appearance, slot: LookSlot, optionId: string): string {
  const look = applyLookChoice(base, slot, optionId);
  const key = `${meshStyle.current}|${team}|${slot}|${optionId}|${packLook(look)}`;
  const hit = cache.get(key);
  if (hit) return hit;

  ensure();
  const prevStyle = pawnStyle.current;
  pawnStyle.current = "limbs";
  buildPawn(root!, team, 0, look);
  if (slot === "melee") {
    const held = makeMelee(look.melee);
    held.scale.setScalar(4.2);
    held.position.set(0.4, 1.02, 0.1);
    held.rotation.set(0.2, 0.35, -0.2);
    root!.add(held);
  }
  pawnStyle.current = prevStyle;
  frameCam(slot);
  renderer!.render(scene!, cam!);
  const url = renderer!.domElement.toDataURL("image/png");
  cache.set(key, url);
  return url;
}

export function clearLookThumbs() {
  cache.clear();
}
