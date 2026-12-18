import * as THREE from "three";

// Retain Three's shadow maps, fog and local lights. Compress the diffuse
// response into soft bands and put a fine ink edge on curved silhouettes.
export function illustrate(root: THREE.Object3D, environment = false) {
  if (typeof document === "undefined") return;
  const visited = new Set<THREE.Material>();
  root.traverse(obj => {
    if (!(obj instanceof THREE.Mesh)) return;
    const material = obj.material;
    if (!(material instanceof THREE.MeshStandardMaterial) || material.userData.rifleFinish || visited.has(material)) return;
    visited.add(material);
    material.customProgramCacheKey = () => environment ? "painted" : "cel";
    material.onBeforeCompile = shader => {
      shader.fragmentShader = shader.fragmentShader.replace("#include <opaque_fragment>", `
        float facing = max(0., dot(normal, normalize(vViewPosition)));
        float key = dot(normal, normalize(mat3(viewMatrix) * vec3(-.42,.8,.36)));
        float band = smoothstep(.06,.14,key) + .48*smoothstep(.72,.78,key);
        vec3 ink = vec3(.014,.019,.045);
        vec3 base = diffuseColor.rgb;
        ${environment ? `
          vec3 wash = mix(vec3(.40,.48,.68), vec3(1.22,1.09,.93), band * .68);
          outgoingLight = outgoingLight * .76 + base * wash * .44 + vec3(.017,.024,.046);
        ` : `
          vec3 shade = mix(vec3(.43,.46,.68), vec3(1.13,1.04,.94), band * .68);
          vec3 paint = base * shade + vec3(.011,.014,.03);
          outgoingLight = mix(outgoingLight, paint, .68);
          outgoingLight += vec3(.16,.19,.24) * smoothstep(.68,.74,key) * (1.-smoothstep(.26,.42,facing));
          outgoingLight = mix(ink, outgoingLight, smoothstep(.095,.17,facing));
        `}
        #include <opaque_fragment>
      `);
    };
  });
}

// Broad, stepped cloud banks with a warm edge and a cool underside.
export const paintedSky = `
  varying vec3 vP;
  uniform vec3 uH;
  uniform vec3 uZ;
  float hash(vec2 p) {
    vec3 q = fract(p.xyx * vec3(.1031,.103,.0973));
    q += dot(q, q.yzx + 33.33);
    return fract((q.x + q.y) * q.z);
  }
  float noise2(vec2 p) {
    vec2 i = floor(p), f = fract(p);
    f = f*f*(3.-2.*f);
    return mix(mix(hash(i),hash(i+vec2(1,0)),f.x),
      mix(hash(i+vec2(0,1)),hash(i+vec2(1,1)),f.x),f.y);
  }
  void main() {
    vec3 dir = normalize(vP);
    float h = max(dir.y,0.);
    vec3 horizon = mix(uH,vec3(.99,.82,.68),.48);
    vec3 high = mix(uZ,vec3(.09,.39,.77),.72);
    vec3 sky = mix(horizon,high,smoothstep(-.12,.63,h));
    vec2 p = dir.xz * 1.6 / (h + .14);
    float n = noise2(p)*.66 + .24*noise2(p*3.1) + .10*noise2(p*8.);
    vec3 cloud = mix(vec3(.65,.74,.89),vec3(1.,.96,.86),smoothstep(.57,.6,n));
    sky = mix(sky,cloud,smoothstep(.49,.51,n)*smoothstep(.01,.2,h)*.94);
    gl_FragColor = vec4(sky,1.);
    #include <colorspace_fragment>
  }
`;
