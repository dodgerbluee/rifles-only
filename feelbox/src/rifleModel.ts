import * as THREE from "three";
import { Surface, material, type Ring } from "./pawns/rifleman/geometry";

// Profiles follow the original viewmodel's -Z axis. Each row gives distance
// forward of the receiver origin, half width, half height and vertical centre.
const forward = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1, 0, 0), -Math.PI / 2);
const blue = 0x414a51,
  bright = 0x81898a,
  oxide = 0x252b30,
  black = 0x17191b,
  brass = 0xbb924e;

function finish(wood: boolean) {
  const m = new THREE.MeshStandardMaterial({
    vertexColors: true,
    roughness: wood ? 0.62 : 0.36,
    metalness: wood ? 0.02 : 0.49,
  });
  m.userData.rifleFinish = true;
  m.customProgramCacheKey = () => (wood ? "oiled-walnut" : "blued-steel");
  m.onBeforeCompile = (shader) => {
    shader.vertexShader =
      "varying vec3 localRifle;\n" +
      shader.vertexShader.replace(
        "#include <begin_vertex>",
        "#include <begin_vertex>\nlocalRifle = position * 1000.;",
      );
    shader.fragmentShader =
      "varying vec3 localRifle;\n" +
      shader.fragmentShader.replace(
        "#include <opaque_fragment>",
        `
      vec3 p=localRifle;
      float edge=pow(1.-clamp(dot(normal,normalize(vViewPosition)),0.,1.),3.);
      ${
        wood
          ? `
        // Continuous grain around the comb and both faces of the stock.
        float h = p.y + .26*p.x + .013*p.z + 1.6*sin(p.z*.031+p.y*.08);
        float ring = h*1.9 + 1.8*sin(.53*h + .025*p.z) + .19*sin(6.*h);
        float fine = 1.-smoothstep(.7,3.,fwidth(ring));
        float stain = .96+.12*sin(h*.45+.01*p.z) + fine*(.1*sin(ring)-.26*pow(.5+.5*sin(ring*1.67),6.));
        outgoingLight=(outgoingLight+.23*diffuseColor.rgb)*stain+edge*vec3(.04,.024,.015);
      `
          : `
        float sheen = smoothstep(.48,.95,dot(normal,normalize(vec3(-.5,.85,.15))));
        outgoingLight += diffuseColor.rgb*(.33+.58*sheen)+vec3(.075,.089,.105)*edge;
      `
      }
      #include <opaque_fragment>
    `,
      );
  };
  return m;
}
const walnut = finish(true),
  metal = finish(false);

function stock(mosin: boolean) {
  const s = new Surface(),
    color = mosin ? 0x834627 : 0xa25c31;
  const tip = mosin ? 397 : 339;
  const butt = mosin ? 293 : 246;
  const profile: Ring[] = [
    [-butt, 21, 45, -20],
    [-butt + 8, 23, 46, -19],
    [-190, 24, 41, -15],
    [-137, 22, 32, -8],
    [-117, 21, 29, -5],
    [-99, 19, 21, -4],
    [-83, 17, 17, 1],
    [-53, 16, 15, 7],
    [-32, 18, 16, 9],
    [-17, 20, 18, 10],
    [28, 20, 18, 10],
    [70, 19, 17, 11],
    [95, 18, 16, 12],
    [124, 17, 15, 13],
    [tip - 46, 14, 13, 15],
    [tip, 13, 12, 16],
  ];
  s.loft(
    color,
    profile,
    [0, 0, 0],
    28,
    (p, a, tint) => {
      const f = THREE.MathUtils.smoothstep(p.y, -43, 0);
      p.x *= 1 + 0.19 * f * Math.cos(a) ** 2;
      if (p.y > 70 && p.z > 16) p.z += 1.5;
      tint.multiplyScalar(0.93 + 0.07 * Math.cos(a * 2));
    },
    forward,
  );
  s.loft(
    mosin ? 0x945630 : 0x92512c,
    [
      [113, 15, 8, 30],
      [119, 16, 9, 31],
      [tip - 37, 13, 9, 30],
      [tip - 20, 12, 7, 30],
    ],
    [0, 0, 0],
    24,
    undefined,
    forward,
  );
  return s.mesh(walnut);
}

function fittings(mosin: boolean, carried: boolean) {
  const s = new Surface(),
    tip = mosin ? 397 : 339,
    butt = mosin ? 293 : 246,
    muzzle = mosin ? 570 : 510;
  const back = mosin ? 40 : 20;
  s.loft(
    oxide,
    [
      [-butt - 6, 20, 44, -20],
      [-butt - 4, 22, 46, -20],
      [-butt + 1, 22, 46, -20],
    ],
    [0, 0, 0],
    24,
    undefined,
    forward,
  );
  // Inlaid stock hardware and recessed side channels.
  for (const d of [-1, 1]) {
    s.oval(oxide, [d * 22, -8, butt - 39], [2, 7, 14]);
    s.oval(brass, [d * 23, -8, butt - 39], [1.6, 4, 10]);
    s.oval(black, [d * 24, -8, butt - 39], [1, 2, 7]);
    s.oval(blue, [d * 19, 10, -38], [2.5, 6, 6]);
    s.box(bright, [d * 21.5, 10, -38], [1, 1, 7], 0, 0.4);
    s.oval(0x522b18, [d * 16.4, 16, -145], [2, 4, 54]);
    s.bar(0xc7834a, [d * 17, 12, -103], [d * 16, 12, -181], 0.7);
    s.bar(black, [d * 15, 27, -123], [d * 12, 27, -tip + 22], 1.1);
  }
  // Receiver, breech rails and magazine casing sit below the existing sights.
  s.bar(blue, [0, 34, back], [0, 34, -91], 13);
  for (const d of [-1, 1]) {
    s.box(oxide, [d * 12, 31, -12], [5, 10, 102]);
    s.box(bright, [d * 11, 36, -12], [1.5, 1.1, 96]);
  }
  for (const z of [back - 7, -66, -85]) {
    s.bar(oxide, [0, 34, z - 3], [0, 34, z + 3], 13.35);
    s.bar(bright, [0, 34, z - 3], [0, 34, z - 2], 13.48);
  }
  s.box(oxide, [0, -9, -24], [30, mosin ? 37 : 13, 67]);
  s.box(blue, [0, mosin ? -28 : -16, -24], [31, 4, 69]);
  s.box(blue, [0, -7, 22], [17, 5, 54]);
  s.line(blue, 2.8, [0, -5, 45], [0, -24, 40], [0, -31, 32], [0, -31, 9], [0, -25, 3], [0, -10, 1]);
  s.line(oxide, 2.3, [0, -7, 27], [0, -16, 30], [0, -24, 26]);
  for (const z of [147, tip - 43, tip - 6]) {
    const w = z === 147 ? 18.6 : 15.5;
    s.loft(
      blue,
      [
        [z - 5, w, 20, 22],
        [z - 4, w + 0.5, 21, 22],
        [z + 5, w + 0.5, 21, 22],
        [z + 6, w, 20, 22],
      ],
      [0, 0, 0],
      24,
      undefined,
      forward,
    );
    for (const d of [-1, 1]) s.oval(bright, [d * w, 19, -z], [1.4, 2.3, 2.3]);
  }
  // Retaining clip, witness marks and a worn edge on the top rail.
  s.box(oxide, [0, 44, -114], [15, 4, 43]);
  for (const d of [-1, 1]) {
    s.box(blue, [d * 6.8, 46, -114], [2, 2, 43]);
    for (let i = 0; i < 6; i++) s.box(bright, [d * 4.5, 46.1, -99 - i * 5], [i % 2 ? 2 : 4, 0.4, 1]);
  }
  s.bar(oxide, [0, 34, -tip], [0, 34, -tip - 18], 9.2);
  s.bar(blue, [0, 34, -muzzle + 22], [0, 34, -muzzle + 7], 8.3);
  s.bar(oxide, [0, 34, -muzzle + 2], [0, 34, -muzzle - 1], 7.7);
  s.bar(black, [0, 34, -muzzle - 1], [0, 34, -muzzle - 1.6], 5.2);
  s.box(blue, [0, 41, -muzzle + 11], [9, 6, 17]);
  if (mosin || carried) s.box(oxide, [0, 46, -muzzle + 10], [2, 9, 4]);
  if (carried) {
    s.bar(blue, [0, 34, -89], [0, 34, -muzzle], 7.2);
    s.box(oxide, [0, 47, -80], [22, 9, 23]);
    // Keep the sling under the world model, clear of the first-person camera.
    s.line(0x553623, 4, [0, -54, butt - 32], [0, -82, 82], [0, -78, -66], [0, 1, -tip + 42]);
    s.box(brass, [0, -78, -51], [13, 10, 17]);
  }
  return s.mesh(metal);
}

function handle(mosin: boolean) {
  const s = new Surface();
  s.bar(bright, [0, 0, -37], [0, 0, 13], 10.5);
  s.bar(oxide, [0, 0, 12], [0, 0, 20], 11.3);
  s.oval(blue, [0, 0, 21], [10, 10, 4]);
  s.bar(blue, [0, 0, 20], [0, 0, 26], 8.5);
  s.bar(oxide, [0, 0, 26], [0, 0, 27], 6);
  s.bar(bright, [0, 0, 27], [0, 0, 28], 3.5);
  s.box(oxide, [0, 0, 28.2], [1, 6, 1]);
  s.box(blue, [-8, 1, 13], [12, 9, 9], -0.3);
  s.bar(bright, [7, 4, 0], [mosin ? 74 : 48, 6, 0], 4.7);
  if (!mosin) s.line(blue, 5, [47, 6, 0], [54, 2, 0], [56, -31, 0]);
  s.oval(blue, mosin ? [74, 6, 0] : [56, -31, 0], [10, 10, 10]);
  return s.mesh(metal);
}

export function dressRifle(root: THREE.Group, bolt: THREE.Group, mosin: boolean) {
  const wood = stock(mosin),
    action = fittings(mosin, false);
  wood.name = "rifle-stock";
  action.name = "rifle-fittings";
  const lever = handle(mosin);
  // First-person parts are on the camera layer. World rifles opt in separately.
  for (const mesh of [wood, action, lever]) mesh.castShadow = mesh.receiveShadow = false;
  root.add(wood, action);
  bolt.add(lever);
}

export function carriedKar() {
  const gun = new THREE.Group();
  const lever = handle(false);
  lever.geometry.translate(0, 0.034, 0.02);
  for (const mesh of [stock(false), fittings(false, true), lever]) {
    // Fit the same profile between the existing shoulder and forward palm.
    const p = mesh.geometry.attributes.position;
    for (let i = 0; i < p.count; i++) {
      const z = p.getZ(i);
      p.setXYZ(i, p.getX(i) * 1.32, p.getY(i) * 1.35, z > 0 ? z * 0.82 - 0.207 : z * 1.71 - 0.207);
    }
    mesh.geometry.computeVertexNormals();
    gun.add(mesh);
  }
  return gun;
}

// A single support glove travels with the active rifle during recoil and reload.
export function supportGlove() {
  const s = new Surface();
  const glove = 0x463529,
    worn = 0x785539;
  s.sleeve(0x58583e, [-217, -183, -8], [-64, -51, -157], 59, 38);
  s.sleeve(0x37372a, [-90, -73, -133], [-59, -46, -162], 42, 37, 0);
  s.sleeve(glove, [-65, -49, -159], [-33, -23, -190], 34, 29, 0);
  s.oval(glove, [-19, -13, -196], [32, 26, 42], -0.48);
  s.oval(worn, [-24, 9, -188], [13, 32, 14], 0.29, -0.42);
  for (let i = 0; i < 4; i++) {
    const z = -222 + i * 17;
    s.oval(glove, [7, -8, z], [23, 13, 10], 0.27);
    s.oval(worn, [22, 6, z], [10, 19 - i, 9], -0.15);
    s.oval(glove, [18, 20 - i, z], [10, 8, 9], 0.36);
  }
  const mesh = s.mesh(material(0.86, 0, true));
  mesh.castShadow = mesh.receiveShadow = false;
  mesh.visible = false;
  return mesh;
}
