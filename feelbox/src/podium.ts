import * as THREE from "three";
import type { Team } from "./match";
import { podiumWho } from "./match";
import { buildPawn, poseStance, parseLook, type Appearance } from "./pawn";
import { groundHeight, type World } from "./world";

export type PodiumPlace = {
  id: number;
  name: string;
  team: Team;
  kills: number;
  assists: number;
  deaths: number;
  occupant?: string | null;
  you?: boolean;
  skin?: string;
  look?: string | Appearance;
};

/** Pawns face -Z. The match-end camera sits on -Z looking +Z, so yaw 0 shows faces. */
export const PODIUM_FACE_YAW = 0;

/** Shift the podium frustum down so figures sit this fraction of the screen above the board. */
export const PODIUM_VIEW_LIFT = 0.3;

let group: THREE.Group | null = null;

/** An island has a village where the podium goes, so stand it on the rooftops. */
const lifts = new WeakMap<World, number>();
function podiumLift(world: World) {
  if (!world.loot) return 0;
  const known = lifts.get(world);
  if (known != null) return known;
  const { minX, maxX, minZ, maxZ } = world.bounds;
  let top = 0;
  for (let x = -16; x <= 16; x += 4) for (let z = -28; z <= 6; z += 4) top = Math.max(top, groundHeight(world.colliders, (minX + maxX) / 2 + x, (minZ + maxZ) / 2 + z, 0.3, 60));
  lifts.set(world, top);
  return top;
}

export function mountPodium(scene: THREE.Scene, world: World, places: PodiumPlace[]) {
  clearPodium(scene);
  const { minX, maxX, minZ, maxZ } = world.bounds;
  const cx = (minX + maxX) * 0.5;
  const cz = (minZ + maxZ) * 0.5;
  group = new THREE.Group();
  group.name = "mvp-podium";
  // The camera looks along +Z, so +X is screen left: second place stands over its own card.
  const slots = [
    { place: places[1], x: 3.6, h: 2.25, color: 0xc8d0d8 },
    { place: places[0], x: 0, h: 2.9, color: 0xe8d090 },
    { place: places[2], x: -3.6, h: 1.8, color: 0xc4844a },
  ];
  for (const s of slots) {
    if (!s.place) continue;
    const stand = new THREE.Mesh(
      new THREE.BoxGeometry(2.2, s.h, 2.2),
      new THREE.MeshStandardMaterial({ color: 0x23262c, roughness: 0.62, metalness: 0.2 }),
    );
    stand.position.set(s.x, s.h * 0.5, 0);
    stand.castShadow = true;
    stand.receiveShadow = true;
    group.add(stand);
    // Metal cap, and a lit line in the winner's team colour under it.
    const cap = new THREE.Mesh(new THREE.BoxGeometry(2.34, 0.14, 2.34), new THREE.MeshStandardMaterial({ color: s.color, roughness: 0.28, metalness: 1 }));
    cap.position.set(s.x, s.h - 0.07, 0);
    cap.castShadow = cap.receiveShadow = true;
    group.add(cap);
    const ember = s.place.team === "ember";
    const line = new THREE.Mesh(
      new THREE.BoxGeometry(2.24, 0.07, 2.24),
      new THREE.MeshStandardMaterial({ color: 0x050505, emissive: ember ? 0xff5a14 : 0x3cb4ff, emissiveIntensity: 5 }),
    );
    line.position.set(s.x, s.h - 0.24, 0);
    group.add(line);
    const fig = new THREE.Group();
    buildPawn(fig, s.place.team, s.place.id, parseLook(s.place.look) ?? s.place.skin);
    poseStance(fig, "stand");
    fig.position.set(s.x, s.h, 0);
    fig.rotation.y = PODIUM_FACE_YAW;
    fig.scale.setScalar(1.35);
    group.add(fig);
    const plate = nameplate(s.place);
    if (plate) {
      plate.position.set(s.x, s.h + 2.55, -0.4);
      group.add(plate);
    }
  }
  group.position.set(cx, podiumLift(world), cz);
  group.scale.setScalar(3.4);
  scene.add(group);
}

export function podiumLookAt(world: World) {
  const { minX, maxX, minZ, maxZ } = world.bounds;
  return {
    x: (minX + maxX) * 0.5,
    y: 8.5 + podiumLift(world),
    z: (minZ + maxZ) * 0.5,
  };
}

/** Close front view of the gold/silver/bronze figures, above the bottom HUD. */
export function podiumCam(world: World, t: number) {
  const at = podiumLookAt(world);
  const swing = Math.sin(t * 0.16) * 4.8;
  return {
    x: at.x + swing,
    y: at.y + 8,
    z: at.z - 30,
    lookX: at.x,
    lookY: at.y + 9,
    lookZ: at.z,
  };
}

export function framePodiumView(camera: THREE.PerspectiveCamera, width: number, height: number) {
  camera.setViewOffset(width, height, 0, height * PODIUM_VIEW_LIFT, width, height);
}

export function unframePodiumView(camera: THREE.PerspectiveCamera) {
  camera.clearViewOffset();
}

export function clearPodium(scene: THREE.Scene) {
  if (!group) return;
  scene.remove(group);
  group.traverse((obj) => {
    if (obj instanceof THREE.Mesh || obj instanceof THREE.Sprite) {
      obj.geometry.dispose();
      const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
      for (const m of mats) {
        if (!m) continue;
        const map = "map" in m ? m.map : null;
        if (map && map instanceof THREE.Texture) map.dispose();
        m.dispose();
      }
    }
  });
  group = null;
}

function nameplate(place: PodiumPlace) {
  if (typeof document === "undefined") return null;
  const who = podiumWho(place.name, place.occupant);
  const c = document.createElement("canvas");
  c.width = 768;
  c.height = 192;
  const g = c.getContext("2d");
  if (!g) return null;
  // No plate: the name floats over the figure like the HUD type does.
  g.textAlign = "center";
  g.textBaseline = "middle";
  g.shadowColor = "rgba(9, 13, 20, 0.9)";
  g.shadowBlur = 18;
  g.font = '700 extra-condensed 92px "Archivo Variable", sans-serif';
  g.fillStyle = place.you ? "#f2a33c" : "#ece7db";
  g.fillText(who, 384, 82, 700);
  g.shadowBlur = 0;
  g.fillStyle = place.team === "ember" ? "#ff6a3d" : "#8fd0f7";
  g.fillRect(344, 146, 80, 6);
  const map = new THREE.CanvasTexture(c);
  map.colorSpace = THREE.SRGBColorSpace;
  const sprite = new THREE.Sprite(new THREE.SpriteMaterial({ map, transparent: true, depthWrite: false }));
  sprite.scale.set(2.4, 0.6, 1);
  return sprite;
}
