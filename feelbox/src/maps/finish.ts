import { RoundedBoxGeometry } from "three/addons/geometries/RoundedBoxGeometry.js";
import { illustrate } from "../illustration";
import * as THREE from "three";
import { Detail } from "../detail";
import type { World } from "../world";

export function finishMap(scene: THREE.Scene, world: World) {
  // Lift faces and shaded walls while retaining each map's sky tint.
  for (const light of scene.children) {
    if (light instanceof THREE.HemisphereLight) {
      light.intensity *= 2.15;
      light.groundColor.lerp(new THREE.Color(0xb1a697), 0.58);
    }
    if (light instanceof THREE.DirectionalLight) light.intensity *= 1.45;
  }
  const detail = new Detail();
  for (const mesh of world.shootables) {
    if (!(mesh instanceof THREE.Mesh) || !(mesh.geometry instanceof THREE.BoxGeometry)) continue;
    const map = mesh.material.map as THREE.Texture | undefined;
    if (map?.name === "leaf") {
      const { width, height, depth } = mesh.geometry.parameters;
      const crown = new THREE.Mesh(new RoundedBoxGeometry(width, height, depth, 2, 0.55), mesh.material);
      crown.material.flatShading = true;
      crown.castShadow = crown.receiveShadow = true;
      crown.raycast = () => {};
      mesh.material = new THREE.MeshBasicMaterial({ visible: false });
      mesh.add(crown);
      continue;
    }
    if (!map || !["brick", "plaster", "metal", "wood", "lime"].includes(map.name)) continue;
    const { width: w, height: h, depth: d } = mesh.geometry.parameters;
    const { x, y, z } = mesh.position;
    const { position, normal, uv } = mesh.geometry.attributes;
    const colors = [];
    // Project each face at a consistent physical scale, including narrow wall ends.
    for (let i = 0; i < position.count; i++) {
      const nx = normal.getX(i), ny = normal.getY(i), nz = normal.getZ(i);
      const px = position.getX(i) + x, py = position.getY(i) + y, pz = position.getZ(i) + z;
      const u = nx ? -pz * nx : ny ? px : px * nz;
      const v = ny ? -pz * ny : py;
      uv.setXY(i, u / (2.2 * map.repeat.x), v / (2.2 * map.repeat.y));
      const shade = ny > 0 ? 1 : position.getY(i) < 0 ? 0.66 : 1.08;
      colors.push(shade, shade, shade);
    }
    mesh.geometry.setAttribute("color", new THREE.Float32BufferAttribute(colors, 3));
    mesh.material.vertexColors = true;

    if (map.name === "wood" && h >= 0.7 && h <= 2.5 && Math.min(w, d) >= 0.65 && Math.max(w, d) <= 3) {
      for (const side of [-1, 1]) {
        detail.box(0x433b31, x, y + side * (h / 2 - 0.13), z, w + 0.024, 0.065, d + 0.024);
        detail.box(0xa37d50, x + side * (w / 2 - 0.06), y, z, 0.09, h, d + 0.035);
      }
    }
    if (h < 4 || !["brick", "plaster", "lime"].includes(map.name)) continue;
    const top = y + h / 2;
    detail.box(0x334561, x, top - 0.12, z, w + 0.09, 0.19, d + 0.09);
    detail.box(0xa6bfd7, x, top - 0.025, z, w + 0.1, 0.035, d + 0.1);
    detail.box(0x827c70, x, y - h / 2 + 0.21, z, w + 0.035, 0.42, d + 0.035);
    // Recessed-looking clerestory panels, entirely on solid wall sections.
    for (const alongX of [true, false]) {
      const span = alongX ? w : d;
      const count = Math.floor(span / 3.6);
      for (let i = 0; i < count; i++) {
        const center = span * ((i + 0.5) / count - 0.5);
        for (const sign of [-1, 1]) {
          const panel = (color: number, offset: number, dy: number, width: number, height: number, depth: number) => {
            const a = center + offset;
            const b = sign * (alongX ? d : w) / 2;
            detail.box(color, x + (alongX ? a : b), top - 1.19 + dy, z + (alongX ? b : a),
              alongX ? width : depth, height, alongX ? depth : width);
          };
          panel(0x25324a, 0, 0, 2.14, 1.16, 0.05);
          const glass = (i + Math.round(x + z)) % 5 === 0 ? 0xffc885 : 0x74b1d2;
          for (const pane of [-1, 0, 1]) panel(glass, pane * 0.67, 0, 0.61, 0.97, 0.068);
          for (const pane of [-1, 0, 1]) {
            panel(glass === 0xffc885 ? 0xffdfa1 : 0xa4d9ef, pane * 0.67, 0.31, 0.61, 0.31, 0.075);
          }
          panel(0x314056, 0, 0.14, 2.06, 0.053, 0.084);
          panel(0xf6dfbd, 0, -0.6, 2.3, 0.085, 0.16);
        }
      }
    }
  }
  detail.attach(world.root ?? scene);
  illustrate(world.root ?? scene, true);
  if (scene.fog) scene.fog.color.lerp(new THREE.Color(0xb7cfee), 0.48);
}
