import * as THREE from "three";
import type { Mood, Weather } from "./moods";
import { NOISE } from "./glsl";
import { SHELTER, world } from "./surfaces";

const KIND: Record<Weather, { n: number; box: number; fall: number; drift: number; size: number; stretch: number; bright: number }> = {
  snow: { n: 5200, box: 26, fall: 1.15, drift: 0.7, size: 0.014, stretch: 1, bright: 1 },
  blizzard: { n: 7000, box: 26, fall: 1.7, drift: 3.4, size: 0.013, stretch: 2.4, bright: 1 },
  rain: { n: 5200, box: 24, fall: 13, drift: 1.4, size: 0.0035, stretch: 90, bright: 0.6 },
  dust: { n: 1400, box: 22, fall: 0.05, drift: 0.55, size: 0.006, stretch: 1, bright: 0.8 },
  motes: { n: 1300, box: 20, fall: 0.03, drift: 0.16, size: 0.005, stretch: 1, bright: 0.8 },
  embers: { n: 1300, box: 22, fall: -0.12, drift: 0.5, size: 0.006, stretch: 1, bright: 1 },
};

/**
 * Camera-following precipitation. Flakes wrap inside a box around the eye, and
 * stop at roofs because they read the same sky map as the surfaces.
 */
export function makeWeather(m: Mood, lamps: THREE.Vector3[]) {
  const k = KIND[m.weather];
  const n = Math.round(k.n * m.amount);
  const g = new THREE.InstancedBufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3));
  g.setIndex([0, 1, 2, 0, 2, 3]);
  const seed = new Float32Array(n * 4);
  for (let i = 0; i < seed.length; i++) seed[i] = Math.random();
  g.setAttribute("seed", new THREE.InstancedBufferAttribute(seed, 4));
  g.instanceCount = n;
  const near = lamps.slice(0, 12);
  while (near.length < 12) near.push(new THREE.Vector3(0, -999, 0));
  const c = m.fill.sky;
  const uniforms = {
    ...world,
    uBox: { value: k.box },
    uFall: { value: k.fall },
    uDrift: { value: k.drift },
    uSize: { value: k.size },
    uStretch: { value: k.stretch },
    uLamp: { value: near },
    uLampCol: { value: new THREE.Vector3(...m.lamp.color).multiplyScalar(m.lamp.power * 0.055) },
    uBase: {
      value: new THREE.Vector3(...c).multiplyScalar(0.5 * k.bright).add(new THREE.Vector3(...m.sun.color).multiplyScalar(0.05 * m.sun.power)),
    },
    uMode: { value: m.weather === "rain" ? 1 : m.weather === "embers" || m.weather === "motes" || m.weather === "dust" ? 2 : 0 },
  };
  const mat = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    toneMapped: false,
    blending: THREE.NormalBlending,
    uniforms,
    vertexShader: `
      attribute vec4 seed; varying vec2 vQ; varying vec4 vC;
      uniform float uBox,uFall,uDrift,uSize,uStretch,uClock; uniform vec3 uLamp[12]; uniform vec3 uLampCol,uBase; uniform int uMode;
      ${NOISE} ${SHELTER}
      void main(){
        vec3 eye=cameraPosition; float t=uClock; float sp=.7+.6*seed.w;
        vec3 v=vec3(uDrift*(.8+.4*seed.y),-uFall*sp,uDrift*.45);
        vec3 p=seed.xyz*uBox+v*t;
        p.x+=sin(t*(.6+seed.w)+seed.x*40.)*.28*step(uStretch,3.); p.z+=cos(t*(.5+seed.y)+seed.z*40.)*.28*step(uStretch,3.);
        vec3 h=vec3(uBox*.5); p=mod(p-eye+h,uBox)-h+eye;
        float d=distance(p,eye);
        float open=step(topAt(p.xz),p.y+.05);
        float edge=smoothstep(uBox*.5,uBox*.34,d)*smoothstep(.35,1.1,d);
        vec3 c=uBase; for(int i=0;i<12;i++){ vec3 q=uLamp[i]-p; c+=uLampCol/(1.+dot(q,q)*1.1); }
        float a=edge*(uMode==2?1.:open);
        if(uMode==2) a*=.55*(.4+.6*sin(t*.7+seed.x*60.));
        if(uMode==1) a*=.32;
        float px=uSize*(.55+.9*seed.w);
        // Never thinner than a pixel: trade width for opacity so nothing shimmers.
        float minW=d*.0011; float w=max(px,minW); a*=min(1.,px/minW+.12);
        vec4 mv=viewMatrix*vec4(p,1.); vec3 vv=mat3(viewMatrix)*normalize(v); vec2 ax=normalize(vv.xy+vec2(1e-4)); vec2 sd=vec2(-ax.y,ax.x);
        float len=uStretch>1.?px*uStretch*max(length(vv.xy),.12):w;
        mv.xy+=sd*position.x*w+ax*position.y*max(len,w);
        vQ=position.xy; vC=vec4(c,a); gl_Position=projectionMatrix*mv; if(a<.01||p.y<-.05) gl_Position=vec4(2.,2.,2.,1.);
      }`,
    fragmentShader: `
      varying vec2 vQ; varying vec4 vC;
      void main(){ float d=dot(vQ,vQ); float a=smoothstep(1.,.15,d)*vC.a; gl_FragColor=vec4(vC.rgb,a); }`,
  });
  const mesh = new THREE.Mesh(g, mat);
  mesh.name = "weather";
  mesh.frustumCulled = false;
  mesh.renderOrder = 6;
  mesh.raycast = () => {};
  return mesh;
}
