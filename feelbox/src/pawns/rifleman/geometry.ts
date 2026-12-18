import * as T from "three";
import { RoundedBoxGeometry } from "three/addons/geometries/RoundedBoxGeometry.js";

// Author parts in millimetres. Bake them into one indexed surface per moving
// section, with linear vertex colours for the dye, seams and contact shadows.
export type Point = [number, number, number];
export type Ring = [height: number, widthRadius: number, depthRadius: number, z?: number, shade?: number];
const up = new T.Vector3(0, 1, 0);
const oval = new T.SphereGeometry(1, 12, 8);
const block = new RoundedBoxGeometry(1, 1, 1, 1, 0.115);
const flat = new T.BoxGeometry();
const tube = new T.CylinderGeometry(1, 1, 1, 10);
const v = new T.Vector3(),
  n = new T.Vector3();
const normalMatrix = new T.Matrix3();

export class Surface {
  private positions: number[] = [];
  private normals: number[] = [];
  private colors: number[] = [];
  private indices: number[] = [];

  private put(g: T.BufferGeometry, color: number, at: Point, size: Point, rotation: T.Quaternion) {
    const m = new T.Matrix4().compose(new T.Vector3(...at), rotation, new T.Vector3(...size));
    normalMatrix.getNormalMatrix(m);
    const { position, normal, color: tint } = g.attributes;
    const base = this.positions.length / 3;
    const rgb = new T.Color(color);
    for (let i = 0; i < position.count; i++) {
      v.fromBufferAttribute(position, i).applyMatrix4(m);
      n.fromBufferAttribute(normal, i).applyNormalMatrix(normalMatrix);
      const light = 0.89 + 0.11 * n.y;
      this.positions.push(v.x * 0.001, v.y * 0.001, v.z * 0.001);
      this.normals.push(n.x, n.y, n.z);
      this.colors.push(
        rgb.r * light * (tint?.getX(i) ?? 1),
        rgb.g * light * (tint?.getY(i) ?? 1),
        rgb.b * light * (tint?.getZ(i) ?? 1),
      );
    }
    if (g.index) {
      for (const i of g.index.array) this.indices.push(base + i);
    } else {
      for (let i = 0; i < position.count; i++) this.indices.push(base + i);
    }
  }

  box(c: number, at: Point, size: Point, roll = 0, pitch = 0, yaw = 0) {
    this.put(
      Math.min(...size) < 7 ? flat : block,
      c,
      at,
      size,
      new T.Quaternion().setFromEuler(new T.Euler(pitch, yaw, roll)),
    );
  }

  oval(c: number, at: Point, radii: Point, roll = 0, pitch = 0) {
    this.put(oval, c, at, radii, new T.Quaternion().setFromEuler(new T.Euler(pitch, 0, roll)));
  }

  bar(c: number, a: Point, b: Point, r: number, width?: number) {
    const axis = new T.Vector3(...b).sub(new T.Vector3(...a));
    const mid = axis
      .clone()
      .multiplyScalar(0.5)
      .add(new T.Vector3(...a));
    this.put(
      width ? block : tube,
      c,
      mid.toArray(),
      [width ?? r, axis.length(), r],
      new T.Quaternion().setFromUnitVectors(up, axis.normalize()),
    );
  }

  line(c: number, r: number, ...path: Point[]) {
    for (let i = 1; i < path.length; i++) this.bar(c, path[i - 1], path[i], r);
  }

  // Closed horizontal cross sections, with optional deformation for muscle,
  // facial planes and folds. The first and last rows close the end caps.
  loft(
    c: number,
    rings: Ring[],
    at: Point = [0, 0, 0],
    segments = 20,
    sculpt?: (p: T.Vector3, a: number, color: T.Color) => void,
    rotation = new T.Quaternion(),
  ) {
    const xyz: number[] = [],
      idx: number[] = [],
      tint: number[] = [];
    const point = new T.Vector3(),
      shade = new T.Color();
    rings.forEach(([y, w, d, z = 0, k = 1], row) => {
      for (let i = 0; i < segments; i++) {
        const a = (2 * Math.PI * i) / segments;
        point.set(w * Math.sin(a), y, z - d * Math.cos(a));
        shade.setRGB(k, k, k);
        sculpt?.(point, a, shade);
        xyz.push(point.x, point.y, point.z);
        tint.push(shade.r, shade.g, shade.b);
        const j = row * segments + i,
          next = row * segments + ((i + 1) % segments);
        if (row) idx.push(j - segments, j, next, j - segments, next, next - segments);
        if (i > 0 && i < segments - 1) {
          if (!row) idx.push(0, i, i + 1);
          if (row === rings.length - 1) idx.push(row * segments, j + 1, j);
        }
      }
    });
    const g = new T.BufferGeometry();
    g.setAttribute("position", new T.Float32BufferAttribute(xyz, 3));
    g.setAttribute("color", new T.Float32BufferAttribute(tint, 3));
    g.setIndex(idx);
    g.computeVertexNormals();
    this.put(g, c, at, [1, 1, 1], rotation);
    g.dispose();
  }

  sleeve(c: number, a: Point, b: Point, start: number, end: number, folds = 1) {
    const axis = new T.Vector3(...b).sub(new T.Vector3(...a));
    const length = axis.length();
    const sections: Ring[] = [];
    for (let i = 0; i <= 14; i++) {
      const f = i / 14;
      const radius = T.MathUtils.lerp(start, end, f) * (1 + 0.08 * Math.sin(Math.PI * f));
      sections.push([length * f, radius, radius * 0.98]);
    }
    this.loft(
      c,
      sections,
      a,
      16,
      (p, angle, tint) => {
        const f = p.y / length;
        const crease = Math.pow(0.5 + 0.5 * Math.sin(27 * f + 1.6 * Math.cos(angle * 2 + f * 4)), 4) * folds;
        p.x *= 1 - crease * 0.092;
        p.z *= 1 - crease * 0.092;
        tint.multiplyScalar(1 - crease * 0.31);
      },
      new T.Quaternion().setFromUnitVectors(up, axis.normalize()),
    );
  }

  mesh(material: T.MeshStandardMaterial) {
    const g = new T.BufferGeometry();
    g.setAttribute("position", new T.Float32BufferAttribute(this.positions, 3));
    g.setAttribute("normal", new T.Float32BufferAttribute(this.normals, 3));
    g.setAttribute("color", new T.Float32BufferAttribute(this.colors, 3));
    g.setIndex(this.indices);
    const mesh = new T.Mesh(g, material);
    mesh.castShadow = mesh.receiveShadow = true;
    mesh.raycast = () => {};
    return mesh;
  }
}

// One repeatable noise tile for fine weave, mottled wool and worn leather.
function weaveTexture() {
  const pixels = new Uint8Array(256 * 256);
  let seed = 871;
  for (let i = 0; i < pixels.length; i++) {
    seed = (Math.imul(1664525, seed) + 1013904223) | 0;
    pixels[i] = seed >>> 24;
  }
  const t = new T.DataTexture(pixels, 256, 256, T.RedFormat);
  t.generateMipmaps = true;
  t.wrapS = t.wrapT = T.RepeatWrapping;
  t.minFilter = T.LinearMipmapLinearFilter;
  t.magFilter = T.LinearFilter;
  t.needsUpdate = true;
  return t;
}
const weave = weaveTexture();

// A shared, local-space weave stays fixed to the moving limbs. Filtering the
// fine threads out at distance keeps the fabric from shimmering in motion.
export function material(roughness: number, metalness = 0, fabric = false) {
  const m = new T.MeshStandardMaterial({ vertexColors: true, roughness, metalness });
  if (fabric) {
    m.onBeforeCompile = (shader) => {
      shader.uniforms.weave = { value: weave };
      shader.vertexShader =
        "varying vec3 textile;\n" +
        shader.vertexShader.replace(
          "#include <begin_vertex>",
          "#include <begin_vertex>\n textile = position * 1000.;",
        );
      shader.fragmentShader =
        "uniform sampler2D weave; varying vec3 textile;\n" +
        shader.fragmentShader.replace(
          "#include <color_fragment>",
          `
        #include <color_fragment>
        vec2 thread = vec2(textile.x + .68 * textile.z, textile.y + .35 * textile.z);
        float fade = 1. - smoothstep(.55, 2.4, length(fwidth(thread)));
        float grain = texture2D(weave,thread*.0039).r;
        float dye = texture2D(weave,thread*.000135).r;
        float scuff = texture2D(weave,thread*.00065).r;
        float threadLight = .085*sin(thread.x*3.)*sin(thread.y*3.)*fade;
        diffuseColor.rgb *= .99 + threadLight + .36*(grain-.5) + .26*(dye-.5) + .26*(scuff-.5);
        diffuseColor.rgb += vec3(.032,.024,.013)*smoothstep(.65,.93,scuff)*dye;
      `,
        );
    };
  }
  return m;
}

export function portraitMaterial() {
  const m = material(0.71);
  m.onBeforeCompile = (shader) => {
    shader.uniforms.grainMap = { value: weave };
    shader.vertexShader =
      "varying vec3 localPoint;\n" +
      shader.vertexShader.replace("#include <begin_vertex>", "#include <begin_vertex>\n localPoint=position*1000.;");
    shader.fragmentShader =
      "uniform sampler2D grainMap; varying vec3 localPoint;\n" +
      shader.fragmentShader.replace(
        "#include <color_fragment>",
        `
      #include <color_fragment>
      vec2 uvSkin=vec2(atan(localPoint.x,-localPoint.z)*97.,localPoint.y+.22*localPoint.x);
      float grain=texture2D(grainMap,uvSkin*.006).r;
      float variation=texture2D(grainMap,uvSkin*.00032).r;
      diffuseColor.rgb*=1.+.17*(grain-.5)+.12*(variation-.5);
    `,
      );
  };
  return m;
}
