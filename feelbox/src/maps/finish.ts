import * as THREE from "three";
import { groundHint, stageMap } from "../gfx/stage";
import type { Kind } from "../gfx/surfaces";
import type { World } from "../world";

/** Client-only: swap a map's collision boxes for the dressed, lit world. */
export function finishMap(scene: THREE.Scene, world: World, theme?: string) {
  for (const o of world.shootables) {
    if (!(o instanceof THREE.Mesh)) continue;
    const m = o.material as THREE.MeshStandardMaterial;
    if (m.polygonOffset && m.map?.name) groundHint.current = m.map.name as Kind;
  }
  stageMap(scene, world, theme);
}
