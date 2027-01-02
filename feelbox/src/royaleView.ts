/** What a battle royale adds to the world you look at: boxes, loot, the plane, parachutes and the storm. */
import * as THREE from "three";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";
import { nadeMesh } from "./nades";
import { isGun, PLANE_SPEED, PLANE_Y, type Item, type ItemKind, type RoyaleSnap } from "./royale";
import { makeWorldGun } from "./weapons";
import { LOOT_BOX, type World } from "./world";

const [BW, BH, BD] = LOOT_BOX;
const LID = 0.16;
const SEE = 48;

function tinted(g: THREE.BufferGeometry, color: number) {
  const c = new THREE.Color(color);
  const n = g.getAttribute("position").count;
  const a = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) c.toArray(a, i * 3);
  g.setAttribute("color", new THREE.BufferAttribute(a, 3));
  g.deleteAttribute("uv");
  return g.index ? g.toNonIndexed() : g;
}
const box = (w: number, h: number, d: number, x: number, y: number, z: number, color: number) => tinted(new THREE.BoxGeometry(w, h, d).translate(x, y, z), color);

function crateGeometry() {
  const wood = 0x5d6142;
  const dark = 0x3b3e2b;
  const steel = 0x84888c;
  const h = BH - LID;
  const t = 0.05;
  const parts = [
    box(BW, 0.05, BD, 0, 0.025, 0, dark),
    box(BW, h, t, 0, h / 2, BD / 2 - t / 2, wood),
    box(BW, h, t, 0, h / 2, -BD / 2 + t / 2, wood),
    box(t, h, BD, BW / 2 - t / 2, h / 2, 0, wood),
    box(t, h, BD, -BW / 2 + t / 2, h / 2, 0, wood),
  ];
  for (const s of [-1, 1]) {
    parts.push(box(0.07, h + 0.005, BD + 0.025, s * BW * 0.32, h / 2, 0, dark));
    for (const q of [-1, 1]) parts.push(box(0.06, h, 0.06, s * (BW / 2 - 0.02), h / 2, q * (BD / 2 - 0.02), steel));
  }
  return mergeGeometries(parts)!;
}
/** Hinged along its back edge, so that edge is the origin. */
function lidGeometry() {
  const wood = 0x676b49;
  const parts = [box(BW + 0.03, LID, BD + 0.03, 0, LID / 2, BD / 2, wood)];
  for (const s of [-1, 1]) parts.push(box(0.08, LID + 0.02, BD + 0.05, s * BW * 0.32, LID / 2, BD / 2, 0x3b3e2b));
  parts.push(box(0.14, 0.1, 0.03, 0, 0.02, BD + 0.025, 0x9a9ea2));
  return mergeGeometries(parts)!;
}
const stripGeometry = () => new THREE.BoxGeometry(BW * 0.5, 0.035, BD + 0.055).translate(0, LID * 0.55, BD / 2);

function glowTexture() {
  const c = document.createElement("canvas");
  c.width = c.height = 64;
  const g = c.getContext("2d")!;
  const r = g.createRadialGradient(32, 32, 2, 32, 32, 31);
  r.addColorStop(0, "rgba(255,255,255,0.85)");
  r.addColorStop(0.45, "rgba(255,255,255,0.28)");
  r.addColorStop(1, "rgba(255,255,255,0)");
  g.fillStyle = r;
  g.fillRect(0, 0, 64, 64);
  return new THREE.CanvasTexture(c);
}

const GLOW: Partial<Record<ItemKind, number>> = { ammo: 0xe6d9a8, plate: 0x7cc4ff, med: 0x9be08a };
const glowOf = (k: ItemKind) => (isGun(k) ? 0xffa630 : (GLOW[k] ?? 0xff7a4d));

function planeModel() {
  const g = new THREE.Group();
  const skin = new THREE.MeshStandardMaterial({ color: 0x69705c, roughness: 0.55, metalness: 0.35 });
  const dark = new THREE.MeshStandardMaterial({ color: 0x23272a, roughness: 0.4, metalness: 0.4 });
  const add = (geo: THREE.BufferGeometry, m: THREE.Material, x: number, y: number, z: number) => {
    const o = new THREE.Mesh(geo, m);
    o.position.set(x, y, z);
    g.add(o);
    return o;
  };
  // Nose towards -Z, like everything else that faces somewhere.
  add(new THREE.CapsuleGeometry(1.5, 11, 8, 18).rotateX(Math.PI / 2), skin, 0, 0, 0);
  add(new THREE.SphereGeometry(1.2, 16, 10).scale(1, 0.7, 1.2), dark, 0, 0.72, -5.4);
  add(new THREE.BoxGeometry(25, 0.28, 3.1), skin, 0, -0.5, -1.2);
  add(new THREE.BoxGeometry(8.4, 0.2, 1.7), skin, 0, 0.5, 6.1);
  add(new THREE.BoxGeometry(0.22, 3.2, 1.9), skin, 0, 1.9, 6.1);
  add(new THREE.BoxGeometry(0.06, 1.9, 1.4), dark, 1.5, 0, 2.6);
  const props: THREE.Object3D[] = [];
  for (const s of [-1, 1]) {
    add(new THREE.CapsuleGeometry(0.62, 2.6, 6, 14).rotateX(Math.PI / 2), skin, s * 4.6, -0.45, -2.4);
    const hub = new THREE.Group();
    hub.position.set(s * 4.6, -0.45, -4.5);
    for (let i = 0; i < 3; i++) {
      const blade = new THREE.Mesh(new THREE.BoxGeometry(0.16, 3.4, 0.05), dark);
      blade.rotation.z = (i * Math.PI) / 3;
      hub.add(blade);
    }
    g.add(hub);
    props.push(hub);
  }
  return { g, props };
}

function chuteModel() {
  const g = new THREE.Group();
  const top = new THREE.SphereGeometry(3, 16, 6, 0, Math.PI * 2, 0, Math.PI * 0.42).toNonIndexed();
  top.scale(1, 0.62, 1);
  const pos = top.getAttribute("position");
  const col = new Float32Array(pos.count * 3);
  const [a, b] = [new THREE.Color(0xd9d3c2), new THREE.Color(0xa9683a)];
  for (let i = 0; i < pos.count; i += 3) {
    const mx = (pos.getX(i) + pos.getX(i + 1) + pos.getX(i + 2)) / 3;
    const mz = (pos.getZ(i) + pos.getZ(i + 1) + pos.getZ(i + 2)) / 3;
    const c = Math.floor(((Math.atan2(mz, mx) + Math.PI) / (Math.PI * 2)) * 8) % 2 ? a : b;
    for (let k = 0; k < 3; k++) c.toArray(col, (i + k) * 3);
  }
  top.setAttribute("color", new THREE.BufferAttribute(col, 3));
  const dome = new THREE.Mesh(top, new THREE.MeshStandardMaterial({ vertexColors: true, side: THREE.DoubleSide, roughness: 0.9 }));
  dome.position.y = 4.2;
  g.add(dome);
  const rim = 3 * Math.sin(Math.PI * 0.42);
  const rimY = 4.2 + 3 * 0.62 * Math.cos(Math.PI * 0.42);
  const line: number[] = [];
  for (let i = 0; i < 12; i++) {
    const t = (i / 12) * Math.PI * 2;
    line.push(Math.cos(t) * rim, rimY, Math.sin(t) * rim, Math.cos(t) > 0 ? 0.2 : -0.2, 1.5, 0);
  }
  const ropes = new THREE.BufferGeometry();
  ropes.setAttribute("position", new THREE.Float32BufferAttribute(line, 3));
  g.add(new THREE.LineSegments(ropes, new THREE.LineBasicMaterial({ color: 0x2b2a26 })));
  return g;
}

/** A wall of weather you can see through from either side. */
function stormModel() {
  const geo = new THREE.CylinderGeometry(1, 1, 1, 128, 1, true).translate(0, 0.5, 0);
  const mat = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    uniforms: { t: { value: 0 }, r: { value: 100 }, k: { value: 1 } },
    vertexShader: `varying vec3 w; varying vec2 v; void main(){ v = uv; vec4 p = modelMatrix * vec4(position, 1.0); w = p.xyz; gl_Position = projectionMatrix * viewMatrix * p; }`,
    fragmentShader: `
      varying vec3 w; varying vec2 v; uniform float t; uniform float r; uniform float k;
      float h(vec2 p){ return fract(sin(dot(p, vec2(41.3, 289.1))) * 43758.5); }
      float n(vec2 p){ vec2 i = floor(p), f = fract(p); f = f*f*(3.0-2.0*f); return mix(mix(h(i), h(i+vec2(1,0)), f.x), mix(h(i+vec2(0,1)), h(i+vec2(1,1)), f.x), f.y); }
      void main(){
        float around = v.x * 6.2832 * r;
        float fog = n(vec2(around * 0.09 + t * 0.5, w.y * 0.06 - t * 0.35)) * 0.6 + n(vec2(around * 0.27 - t * 0.9, w.y * 0.16 - t * 0.8)) * 0.4;
        float foot = exp(-max(0.0, w.y) * 0.05);
        float a = (0.2 + fog * 0.34 + foot * 0.2) * (1.0 - smoothstep(0.35, 1.0, v.y)) * k;
        gl_FragColor = vec4(mix(vec3(0.22, 0.2, 0.42), vec3(0.62, 0.56, 0.95), fog * 0.75 + foot * 0.25), a);
      }`,
  });
  const m = new THREE.Mesh(geo, mat);
  m.frustumCulled = false;
  m.renderOrder = 8;
  return m;
}

export type RoyaleView = ReturnType<typeof createRoyaleView>;
export function createRoyaleView() {
  const root = new THREE.Group();
  root.name = "royale";
  root.visible = false;
  const wood = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.82, metalness: 0.06 });
  const lamp = new THREE.MeshStandardMaterial({ color: 0x1a1206, emissive: 0xff9a22, emissiveIntensity: 1.7 });
  const glowMap = glowTexture();
  const glowGeo = new THREE.PlaneGeometry(1.15, 1.15).rotateX(-Math.PI / 2);
  const glowMats = new Map<number, THREE.MeshBasicMaterial>();
  const protos = new Map<ItemKind, THREE.Object3D>();
  const { g: plane, props } = planeModel();
  const storm = stormModel();
  root.add(plane, storm);
  let builtFor: World | null = null;
  let crates: THREE.InstancedMesh | null = null;
  let lids: THREE.InstancedMesh | null = null;
  let strips: THREE.InstancedMesh | null = null;
  let lift: number[] = [];
  const loot = new Map<number, { at: THREE.Group; kind: ItemKind }>();
  const chutes = new Map<number, THREE.Group>();
  const spare: THREE.Group[] = [];
  const zone = { x: 0, z: 0, r: 0, on: false };
  const air = { x: 0, z: 0, seq: -1, age: 0 };
  const m = new THREE.Matrix4();
  const q = new THREE.Quaternion();
  const one = new THREE.Vector3(1, 1, 1);
  const none = new THREE.Vector3(0, 0, 0);

  function proto(kind: ItemKind) {
    const had = protos.get(kind);
    if (had) return had;
    const g = new THREE.Group();
    const std = (color: number, rough = 0.6, metal = 0.1) => new THREE.MeshStandardMaterial({ color, roughness: rough, metalness: metal });
    const put = (geo: THREE.BufferGeometry, mat: THREE.Material, x: number, y: number, z: number) => {
      const o = new THREE.Mesh(geo, mat);
      o.position.set(x, y, z);
      o.castShadow = true;
      g.add(o);
    };
    if (isGun(kind)) {
      const gun = makeWorldGun(kind);
      gun.rotation.set(0, 0.5, Math.PI / 2, "YXZ");
      gun.position.y = 0.06;
      g.add(gun);
    } else if (kind === "ammo") {
      put(new THREE.BoxGeometry(0.3, 0.17, 0.17), std(0x4d5636), 0, 0.085, 0);
      put(new THREE.BoxGeometry(0.31, 0.03, 0.18), std(0x2c3120), 0, 0.15, 0);
      for (let i = 0; i < 5; i++) put(new THREE.CylinderGeometry(0.014, 0.014, 0.11, 8), std(0xd0a04a, 0.3, 0.9), -0.1 + i * 0.05, 0.22, 0);
    } else if (kind === "plate") {
      for (const i of [0, 1]) put(new THREE.BoxGeometry(0.34, 0.035, 0.42), std(i ? 0x6f9fc4 : 0x3c4a56, 0.35, 0.7), i * 0.03, 0.03 + i * 0.045, i * 0.02);
    } else if (kind === "med") {
      put(new THREE.CylinderGeometry(0.085, 0.085, 0.16, 16).rotateZ(Math.PI / 2), std(0xe8e2d2, 0.95, 0), 0, 0.085, 0);
      put(new THREE.CylinderGeometry(0.088, 0.088, 0.035, 16).rotateZ(Math.PI / 2), std(0x6a9a58, 0.9, 0), 0, 0.085, 0);
    } else {
      const n = nadeMesh(kind);
      n.scale.setScalar(1.7);
      n.rotation.z = Math.PI / 2;
      n.position.y = 0.07;
      g.add(n);
    }
    protos.set(kind, g);
    return g;
  }

  function drop(i: Item) {
    const at = new THREE.Group();
    at.add(proto(i.kind).clone());
    const hue = glowOf(i.kind);
    let mat = glowMats.get(hue);
    if (!mat) glowMats.set(hue, (mat = new THREE.MeshBasicMaterial({ color: hue, map: glowMap, transparent: true, opacity: 0.55, depthWrite: false, blending: THREE.AdditiveBlending })));
    const ring = new THREE.Mesh(glowGeo, mat);
    ring.position.y = 0.03;
    if (isGun(i.kind)) ring.scale.setScalar(1.5);
    at.add(ring);
    at.position.set(i.x, i.y, i.z);
    at.rotation.y = i.id * 2.4;
    root.add(at);
    loot.set(i.id, { at, kind: i.kind });
  }

  function build(world: World) {
    for (const o of [crates, lids, strips]) {
      if (!o) continue;
      root.remove(o);
      o.geometry.dispose();
      o.dispose();
    }
    builtFor = world;
    const list = world.loot ?? [];
    lift = list.map(() => 0);
    const made = (geo: THREE.BufferGeometry, mat: THREE.Material) => {
      const o = new THREE.InstancedMesh(geo, mat, list.length);
      o.castShadow = o.receiveShadow = true;
      o.frustumCulled = false;
      root.add(o);
      return o;
    };
    crates = made(crateGeometry(), wood);
    lids = made(lidGeometry(), wood);
    strips = made(stripGeometry(), lamp);
    strips.castShadow = false;
    list.forEach((b, i) => {
      crates!.setMatrixAt(i, m.makeTranslation(b.x, b.y, b.z));
      setLid(i, 0);
    });
    flush();
  }
  function setLid(i: number, k: number) {
    const b = builtFor!.loot![i]!;
    const p = new THREE.Vector3(b.x, b.y + BH - LID, b.z - BD / 2);
    lids!.setMatrixAt(i, m.compose(p, q.setFromAxisAngle(new THREE.Vector3(1, 0, 0), -k * 1.85), one));
    strips!.setMatrixAt(i, m.compose(p, q, k > 0 ? none : one));
  }
  function flush() {
    for (const o of [crates, lids, strips]) if (o) o.instanceMatrix.needsUpdate = true;
  }

  return {
    root,
    /** Where the plane is drawn this frame. */
    plane: air,
    hide() {
      root.visible = false;
      zone.on = false;
      for (const { at } of loot.values()) root.remove(at);
      loot.clear();
      for (const c of chutes.values()) c.visible = false;
    },
    update(o: { snap: RoyaleSnap; seq: number; world: World; dt: number; time: number; eye: THREE.Vector3; chutes: { id: number; x: number; y: number; z: number; yaw: number }[] }) {
      const { snap, world, dt } = o;
      root.visible = true;
      if (builtFor !== world) build(world);
      const open = new Set(snap.opened);
      let moved = false;
      for (let i = 0; i < lift.length; i++) {
        const want = open.has(i) ? 1 : 0;
        if (lift[i] === want) continue;
        lift[i] = want ? Math.min(1, lift[i]! + dt * 3.2) : 0;
        setLid(i, 1 - (1 - lift[i]!) ** 2);
        moved = true;
      }
      if (moved) flush();

      const here = new Set<number>();
      for (const i of snap.items) {
        here.add(i.id);
        if (!loot.has(i.id)) drop(i);
      }
      for (const [id, { at }] of loot) {
        if (!here.has(id)) {
          root.remove(at);
          loot.delete(id);
        } else at.visible = at.position.distanceToSquared(o.eye) < SEE * SEE;
      }

      // The circle arrives in steps; slide between them.
      const z = snap.zone;
      const k = zone.on && Math.abs(z.r - zone.r) < 12 ? Math.min(1, dt * 9) : 1;
      zone.on = true;
      zone.x += (z.x - zone.x) * k;
      zone.z += (z.z - zone.z) * k;
      zone.r += (z.r - zone.r) * k;
      storm.visible = snap.stage !== "wait";
      storm.position.set(zone.x, -3, zone.z);
      storm.scale.set(Math.max(0.05, zone.r), 75, Math.max(0.05, zone.r));
      const u = (storm.material as THREE.ShaderMaterial).uniforms;
      u.t!.value = o.time;
      u.r!.value = Math.max(1, zone.r);
      u.k!.value = z.stage === 0 && !z.closing ? 0.3 : 1;

      plane.visible = !!snap.plane;
      if (snap.plane) {
        if (air.seq !== o.seq) Object.assign(air, { seq: o.seq, age: 0 });
        else air.age += dt;
        const on = Math.min(0.25, air.age) * PLANE_SPEED;
        const [x, zz] = [snap.plane.x + snap.plane.dx * on, snap.plane.z + snap.plane.dz * on];
        const s = Math.hypot(x - air.x, zz - air.z) > 20 ? 1 : Math.min(1, dt * 14);
        air.x += (x - air.x) * s;
        air.z += (zz - air.z) * s;
        plane.position.set(air.x, PLANE_Y + 0.4 + Math.sin(o.time * 0.9) * 0.25, air.z);
        plane.rotation.set(0, Math.atan2(-snap.plane.dx, -snap.plane.dz), Math.sin(o.time * 0.6) * 0.03, "YXZ");
        for (const p of props) p.rotation.z += dt * 34;
      }

      const up = new Set<number>();
      for (const c of o.chutes) {
        up.add(c.id);
        let g = chutes.get(c.id);
        if (!g) {
          g = spare.pop() ?? chuteModel();
          root.add(g);
          g.scale.setScalar(0.15);
          chutes.set(c.id, g);
        }
        g.visible = true;
        g.children[1]!.visible = true;
        g.scale.setScalar(Math.min(1, g.scale.x + dt * 2.6));
        g.position.set(c.x, c.y, c.z);
        g.rotation.set(Math.sin(o.time * 1.3 + c.id) * 0.06, c.yaw, Math.sin(o.time * 1.7 + c.id) * 0.07);
      }
      for (const [id, g] of chutes) {
        if (up.has(id)) continue;
        // Let it fall away rather than blink out.
        g.children[1]!.visible = false;
        g.scale.y -= dt * 1.6;
        g.position.y -= dt * 1.5;
        if (g.scale.y > 0.06) continue;
        root.remove(g);
        chutes.delete(id);
        spare.push(g);
      }
    },
  };
}
