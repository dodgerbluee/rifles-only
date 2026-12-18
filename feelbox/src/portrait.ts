import * as THREE from "three";
import type { Appearance } from "./look";

const portraits = new Map<string, THREE.CanvasTexture>();

// Draw around the middle of a cylindrical unwrap. The seam sits behind the ears.
function portrait(skin: number, cool: boolean) {
  const key = skin + "-" + cool;
  const cached = portraits.get(key);
  if (cached) return cached;
  const canvas = document.createElement("canvas");
  canvas.width = 1024;
  canvas.height = 512;
  const g = canvas.getContext("2d")!;
  g.fillStyle = "#" + skin.toString(16).padStart(6, "0");
  g.fillRect(0, 0, 1024, 512);
  g.translate(512, 256);
  const ink = "#241b31";
  const paint = (path: string, color: string) => {
    g.fillStyle = color;
    g.fill(new Path2D(path));
  };
  const oval = (x: number, y: number, rx: number, ry: number, color: string) => {
    g.fillStyle = color;
    g.beginPath();
    g.ellipse(x, y, rx, ry, 0, 0, Math.PI * 2);
    g.fill();
  };
  for (const side of [-1, 1]) {
    g.save();
    g.scale(side, 1);
    oval(82, 25, 28, 8, "#d350432e");
    paint("M23 2 Q42 -35 97 -21 Q88 22 46 17 Z", "#fff8ef");
    oval(57, -3, 19, 21, ink);
    oval(57, -1, 15, 16, cool ? "#408aa3" : "#ad542d");
    oval(57, -6, 9, 14, ink);
    oval(51, -11, 5, 5, "#ffffff");
    oval(63, 9, 4, 2, cool ? "#95f5ff" : "#ffcc68");
    paint("M21 3 Q40 -36 93 -27 L104 -30 L94 -15 Q45 -25 21 3", ink);
    paint("M60 18 Q83 16 92 2 Q87 16 60 18", ink);
    paint("M17 -33 L21 -42 Q70 -66 102 -52 Q72 -55 17 -33", "#362235");
    g.restore();
  }
  paint("M1 19 L-6 37 L5 38 L-1 34 Z", "#793e3bb0");
  paint("M-26 65 Q-6 59 25 64 Q-7 64 -21 68 Z", "#522938");
  paint("M-11 73 L12 72 L-1 77 Z", "#a0464533");
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 4;
  portraits.set(key, texture);
  return texture;
}

export function addPortrait(head: THREE.Mesh, look: Appearance, skin: number, hair: number, cool: boolean) {
  const geo = new THREE.SphereGeometry(0.17, 40, 24, Math.PI / 2);
  const pos = geo.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const y = pos.getY(i);
    const jaw = Math.max(0, -y / 0.17);
    pos.setX(i, pos.getX(i) * (1 - jaw * (look.face === "square" ? 0.04 : 0.29)));
    pos.setY(i, y * 1.04);
    if (pos.getZ(i) < 0) pos.setZ(i, pos.getZ(i) * (1 + jaw * 0.17));
  }
  geo.computeVertexNormals();
  const face = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ map: portrait(skin, cool), roughness: 1 }));
  face.raycast = () => {};
  face.castShadow = true;
  head.add(face);

  // Sculpt the fringe as a continuous crown with tapered locks along its edge.
  const mop = look.hair === "mop";
  const short = look.hair === "buzz" || look.hair === "fade";
  const bare = look.hat === "none";
  const cap = new THREE.SphereGeometry(1, 72, 12, Math.PI / 2, Math.PI * 2, 0, Math.PI / 2);
  const p = cap.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const u = (i % 73) / 72;
    const t = Math.floor(i / 73) / 12;
    const a = (u - 0.5) * Math.PI * 2;
    const front = Math.cos(a);
    const lock = Math.pow(0.5 + 0.5 * Math.cos(18 * a + 1.5 * Math.sin(5 * a)), 2);
    const fringe = short ? 0.05 : mop ? 0.44 : 0.26;
    const edge = 1.98 - 0.96 * THREE.MathUtils.smoothstep(front, 0.48, 0.84)
      + fringe * lock + 0.09 * Math.sin(3 * a);
    const theta = t * edge;
    const radius = (bare ? (mop ? 0.196 : 0.184) : 0.178) + lock * 0.006 * t;
    const sweep = a + 0.22 * (1 - t);
    p.setXYZ(i, radius * Math.sin(theta) * Math.sin(sweep),
      radius * Math.cos(theta) * (bare && !short ? 1.14 : 1.02),
      -radius * Math.sin(theta) * Math.cos(sweep));
  }
  cap.computeVertexNormals();
  const crown = new THREE.Mesh(cap, new THREE.MeshStandardMaterial({ color: hair, side: THREE.DoubleSide }));
  crown.raycast = () => {};
  crown.castShadow = true;
  head.add(crown);
}
