import * as THREE from "three";
import type { Solid } from "../surface";

/**
 * Pooled combat effects. Nothing here allocates a light or material mid-match,
 * so the first shot of a round never stalls on a shader compile.
 */
const MAX = 1400;
const DECALS = 96;
const TRACERS = 16;
const CASES = 24;

type Style = "smoke" | "spark" | "fire" | "chunk" | "blood" | "snow" | "ring";
const STYLE: Record<Style, number> = { smoke: 0, spark: 1, fire: 2, chunk: 3, blood: 4, snow: 5, ring: 6 };

const rnd = (a: number, b: number) => a + Math.random() * (b - a);

/** Dust colour against plain grey, and how much of what flies off. */
const DEBRIS: Record<Solid, { dust: [number, number, number]; puffs: number; chips: number; sparks: number; mark: number }> = {
  stone: { dust: [1, 0.97, 0.9], puffs: 14, chips: 11, sparks: 6, mark: 1 },
  brick: { dust: [1.35, 0.68, 0.48], puffs: 15, chips: 13, sparks: 4, mark: 1.1 },
  wood: { dust: [1.15, 0.84, 0.55], puffs: 7, chips: 22, sparks: 0, mark: 0.72 },
  metal: { dust: [0.7, 0.72, 0.78], puffs: 4, chips: 2, sparks: 26, mark: 0.6 },
  snow: { dust: [1.5, 1.55, 1.65], puffs: 16, chips: 12, sparks: 0, mark: 0.8 },
  sand: { dust: [1.5, 1.2, 0.82], puffs: 18, chips: 10, sparks: 0, mark: 0.7 },
  dirt: { dust: [0.72, 0.56, 0.42], puffs: 13, chips: 16, sparks: 0, mark: 0.7 },
  grass: { dust: [0.58, 0.56, 0.38], puffs: 9, chips: 16, sparks: 0, mark: 0.6 },
};

export class Fx {
  readonly root = new THREE.Group();
  private pos = new Float32Array(MAX * 3);
  private vel = new Float32Array(MAX * 3);
  private col = new Float32Array(MAX * 4);
  private meta = new Float32Array(MAX * 4); // size, rotation, style, life 0..1
  private grow = new Float32Array(MAX);
  private life = new Float32Array(MAX);
  private span = new Float32Array(MAX).fill(1);
  private drag = new Float32Array(MAX);
  private grav = new Float32Array(MAX);
  private alpha = new Float32Array(MAX);
  private head = 0;
  private geo = new THREE.InstancedBufferGeometry();
  private lights: { l: THREE.PointLight; t: number; d: number; p: number }[] = [];
  private decals: THREE.InstancedMesh;
  private decalAt = 0;
  private tracers: { m: THREE.Mesh; t: number; d: number }[] = [];
  private tracerAt = 0;
  private cases: { m: THREE.Mesh; v: THREE.Vector3; w: THREE.Vector3; t: number; floor: number }[] = [];
  private caseAt = 0;
  /** Camera trauma from blasts, 0..1. */
  shake = 0;
  ambient = new THREE.Color(0.3, 0.36, 0.46);
  snowy = false;

  constructor() {
    this.root.name = "fx";
    const g = this.geo;
    g.setAttribute("position", new THREE.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3));
    g.setIndex([0, 1, 2, 0, 2, 3]);
    const dyn = (name: string, a: Float32Array, n: number) => {
      const b = new THREE.InstancedBufferAttribute(a, n);
      b.setUsage(THREE.DynamicDrawUsage);
      g.setAttribute(name, b);
    };
    dyn("iPos", this.pos, 3);
    dyn("iVel", this.vel, 3);
    dyn("iCol", this.col, 4);
    dyn("iMeta", this.meta, 4);
    g.instanceCount = MAX;
    const mat = new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      toneMapped: false,
      // Premultiplied: smoke covers, fire adds, in a single draw.
      blending: THREE.CustomBlending,
      blendSrc: THREE.OneFactor,
      blendDst: THREE.OneMinusSrcAlphaFactor,
      vertexShader: `
        attribute vec3 iPos,iVel; attribute vec4 iCol,iMeta; varying vec2 vQ; varying vec4 vC; varying vec2 vM;
        void main(){ vQ=position.xy; vC=iCol; vM=iMeta.zw;
          if(iCol.a<=.001){ gl_Position=vec4(2.,2.,2.,1.); return; }
          vec4 mv=viewMatrix*vec4(iPos,1.); vec2 q=position.xy*iMeta.x;
          if(iMeta.z==1.||iMeta.z==3.){ vec3 vv=mat3(viewMatrix)*iVel; float sp=length(vv.xy); vec2 ax=sp>.01?vv.xy/sp:vec2(0.,1.);
            float w=max(iMeta.x,-mv.z*.0009); q=vec2(-ax.y,ax.x)*position.x*w+ax*position.y*(iMeta.z==1.?w+sp*.016:w); }
          else { float c=cos(iMeta.y),s=sin(iMeta.y); q=mat2(c,s,-s,c)*q; }
          mv.xy+=q; gl_Position=projectionMatrix*mv;
          // Puffs sit in front of the ground they rest on, or it slices them into hard-edged tiles.
          if(iMeta.z<.5||iMeta.z==2.){ vec4 nd=projectionMatrix*vec4(mv.xy,min(mv.z+iMeta.x,-.08),1.); gl_Position.z=nd.z/nd.w*gl_Position.w; } }`,
      fragmentShader: `
        varying vec2 vQ; varying vec4 vC; varying vec2 vM;
        float h(vec2 p){ vec3 q=fract(p.xyx*.1031); q+=dot(q,q.yzx+33.33); return fract((q.x+q.y)*q.z); }
        float n(vec2 p){ vec2 i=floor(p),f=fract(p); f=f*f*(3.-2.*f); return mix(mix(h(i),h(i+vec2(1,0)),f.x),mix(h(i+vec2(0,1)),h(i+vec2(1,1)),f.x),f.y); }
        void main(){ float d=length(vQ); if(d>1.) discard; float st=vM.x,k=vM.y; float a; vec3 c=vC.rgb;
          if(st<.5||st>4.5&&st<5.5){ float w=n(vQ*2.2+vC.a*3.+c.r*20.)*.6+n(vQ*5.+7.)*.4; a=smoothstep(1.,.15,d+.55*(w-.35)); c*=.72+.5*(vQ.y*.35+.5)+.15*w; a*=vC.a; gl_FragColor=vec4(c*a,a); }
          else if(st<1.5){ a=(1.-d*d)*vC.a; gl_FragColor=vec4(c*a,a*.2); }
          else if(st<2.5){ float w=n(vQ*2.6+k*2.)*.6+n(vQ*6.-k*3.)*.4; a=smoothstep(1.,.1,d+.8*(w-.3)+k*.35)*vC.a; vec3 hot=mix(vec3(1.,.9,.6),vec3(1.,.22,.03),clamp(k*1.5+d*.5,0.,1.)); gl_FragColor=vec4(c*hot*a,a*.55); }
          else if(st<4.5){ a=smoothstep(1.,.7,d)*vC.a; gl_FragColor=vec4(c*a,a); }
          else { a=smoothstep(.72,.95,d)*smoothstep(1.,.96,d)*vC.a; gl_FragColor=vec4(c*a,a*.4); } }`,
    });
    const mesh = new THREE.Mesh(g, mat);
    mesh.frustumCulled = false;
    mesh.renderOrder = 7;
    mesh.raycast = () => {};
    this.root.add(mesh);

    for (let i = 0; i < 3; i++) {
      const l = new THREE.PointLight(0xffffff, 0, 16, 1.7);
      this.root.add(l);
      this.lights.push({ l, t: 0, d: 1, p: 0 });
    }

    const hole = new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -3,
      polygonOffsetUnits: -3,
      vertexShader: `varying vec2 vQ; varying float vF; void main(){ vQ=position.xy*2.; vF=instanceColor.r; gl_Position=projectionMatrix*viewMatrix*modelMatrix*instanceMatrix*vec4(position,1.); }`,
      fragmentShader: `varying vec2 vQ; varying float vF;
        float h(vec2 p){ return fract(sin(dot(p,vec2(12.98,78.23)))*43758.5); }
        void main(){ float d=length(vQ); float a=atan(vQ.y,vQ.x); float j=h(vec2(floor(a*5.),vF*9.)); 
          if(vF>.75){ float s=smoothstep(.62+.35*j,.2,d); gl_FragColor=vec4(vec3(.09,.006,.004),s*.85); return; }
          float core=smoothstep(.2,.13,d); float chip=smoothstep(.42+.3*j,.24,d); float soot=smoothstep(1.,.2,d)*.42;
          vec3 c=mix(vec3(.02),vec3(.42,.4,.37)*(.7+.5*j),chip*(1.-core)); gl_FragColor=vec4(mix(c,vec3(.008),core),max(max(chip*.8,core),soot*.7)); }`,
    });
    this.decals = new THREE.InstancedMesh(new THREE.PlaneGeometry(1, 1), hole, DECALS);
    this.decals.setColorAt(0, new THREE.Color(0, 0, 0));
    this.decals.frustumCulled = false;
    this.decals.raycast = () => {};
    this.decals.renderOrder = 2;
    this.root.add(this.decals);

    const tg = new THREE.CylinderGeometry(1, 1, 1, 5, 1, true).rotateX(Math.PI / 2).translate(0, 0, 0.5);
    for (let i = 0; i < TRACERS; i++) {
      const m = new THREE.Mesh(
        tg,
        new THREE.ShaderMaterial({
          transparent: true,
          depthWrite: false,
          toneMapped: false,
          blending: THREE.AdditiveBlending,
          uniforms: { uK: { value: 0 } },
          vertexShader: "varying float vZ; void main(){ vZ=position.z; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }",
          fragmentShader: `varying float vZ; uniform float uK; void main(){ float h=uK*1.5; float hot=smoothstep(.16,.0,abs(vZ-h))*5.; float trail=smoothstep(h,h-.8,vZ)*step(vZ,h)*.0+step(vZ,h)*.35*(1.-uK); gl_FragColor=vec4(vec3(1.,.74,.42)*(hot+trail),1.); }`,
        }),
      );
      m.visible = false;
      m.frustumCulled = false;
      m.raycast = () => {};
      this.root.add(m);
      this.tracers.push({ m, t: 0, d: 0.12 });
    }

    const brass = new THREE.MeshStandardMaterial({ color: 0xc89545, metalness: 1, roughness: 0.28 });
    const shell = new THREE.LatheGeometry(
      [[0, -0.028], [0.0062, -0.028], [0.0062, -0.024], [0.0055, -0.023], [0.0059, 0.012], [0.0042, 0.018], [0.0041, 0.027], [0, 0.027]].map(([x, y]) => new THREE.Vector2(x, y)),
      10,
    );
    for (let i = 0; i < CASES; i++) {
      const m = new THREE.Mesh(shell, brass);
      m.visible = false;
      m.raycast = () => {};
      this.root.add(m);
      this.cases.push({ m, v: new THREE.Vector3(), w: new THREE.Vector3(), t: 0, floor: 0 });
    }
  }

  emit(style: Style, p: THREE.Vector3, v: THREE.Vector3, o: { size: number; life: number; color: [number, number, number]; alpha?: number; grow?: number; drag?: number; gravity?: number }) {
    const i = this.head;
    this.head = (i + 1) % MAX;
    this.pos.set([p.x, p.y, p.z], i * 3);
    this.vel.set([v.x, v.y, v.z], i * 3);
    this.col.set([...o.color, o.alpha ?? 1], i * 4);
    this.meta.set([o.size, Math.random() * 6.28, STYLE[style], 0], i * 4);
    this.grow[i] = o.grow ?? 0;
    this.span[i] = o.life;
    this.life[i] = o.life;
    this.drag[i] = o.drag ?? 1;
    this.grav[i] = o.gravity ?? 0;
    this.alpha[i] = o.alpha ?? 1;
  }

  flash(p: THREE.Vector3, color: number, power: number, dur: number, reach = 16) {
    const slot = this.lights.reduce((a, b) => (a.t < b.t ? a : b));
    slot.l.position.copy(p);
    slot.l.color.set(color);
    slot.l.distance = reach;
    slot.t = slot.d = dur;
    slot.p = power;
    slot.l.intensity = power;
  }

  private lit(k = 1): [number, number, number] {
    return [this.ambient.r * k, this.ambient.g * k, this.ambient.b * k];
  }

  muzzle(p: THREE.Vector3, dir: THREE.Vector3, own: boolean) {
    this.flash(p.clone().addScaledVector(dir, 0.25), 0xffa04a, own ? 34 : 26, 0.075, 18);
    const v = new THREE.Vector3();
    for (let i = 0; i < 9; i++) {
      v.copy(dir).multiplyScalar(rnd(1, 5.5)).add(new THREE.Vector3(rnd(-0.35, 0.35), rnd(-0.1, 0.5), rnd(-0.35, 0.35)));
      this.emit("smoke", p, v, { size: 0.025, life: rnd(0.5, 1.3), color: this.lit(1.15), alpha: own ? 0.17 : 0.3, grow: rnd(0.2, 0.42), drag: 4.2, gravity: -0.35 });
    }
    for (let i = 0; i < 7; i++) {
      v.copy(dir).multiplyScalar(rnd(6, 20)).add(new THREE.Vector3(rnd(-2, 2), rnd(-1.5, 2), rnd(-2, 2)));
      this.emit("spark", p, v, { size: 0.0024, life: rnd(0.05, 0.16), color: [9, 4.4, 1.3], drag: 3, gravity: 6 });
    }
  }

  tracer(from: THREE.Vector3, to: THREE.Vector3) {
    const s = this.tracers[this.tracerAt]!;
    this.tracerAt = (this.tracerAt + 1) % TRACERS;
    s.m.position.copy(from);
    s.m.lookAt(to);
    s.m.scale.set(0.006, 0.006, Math.max(0.1, from.distanceTo(to)));
    s.d = s.t = 0.1;
    s.m.visible = true;
  }

  casing(p: THREE.Vector3, right: THREE.Vector3, floor: number) {
    const c = this.cases[this.caseAt]!;
    this.caseAt = (this.caseAt + 1) % CASES;
    c.m.position.copy(p);
    c.v.copy(right).multiplyScalar(rnd(1.5, 2.3));
    c.v.y += rnd(1.2, 1.9);
    c.w.set(rnd(-16, 16), rnd(-9, 9), rnd(-16, 16));
    c.t = 6;
    c.floor = floor;
    c.m.visible = true;
  }

  /** Light from the sky, falling on something of this colour. */
  private tint(c: readonly [number, number, number], k = 1): [number, number, number] {
    return [this.ambient.r * c[0] * k, this.ambient.g * c[1] * k, this.ambient.b * c[2] * k];
  }

  /** What a boot throws up. */
  scuff(p: THREE.Vector3, what: Solid, k: number) {
    if (what !== "snow" && what !== "sand" && what !== "dirt") return;
    const d = DEBRIS[what];
    const v = new THREE.Vector3();
    const at = p.clone().setY(p.y + 0.03);
    for (let i = 0; i < 4 * k; i++) this.emit("smoke", at, v.set(rnd(-0.5, 0.5), rnd(0.15, 0.55), rnd(-0.5, 0.5)).multiplyScalar(k), { size: 0.03, life: rnd(0.35, 0.8), color: this.tint(d.dust), alpha: 0.24, grow: rnd(0.15, 0.32), drag: 3.4, gravity: 0.3 });
    for (let i = 0; i < 5 * k; i++) this.emit("chunk", at, v.set(rnd(-0.9, 0.9), rnd(0.5, 1.5), rnd(-0.9, 0.9)).multiplyScalar(k), { size: rnd(0.004, 0.011), life: rnd(0.25, 0.5), color: this.tint(d.dust, 1.1), gravity: 9 });
  }

  /** Breath on cold air. */
  breath(p: THREE.Vector3, dir: THREE.Vector3, k = 1) {
    const v = new THREE.Vector3();
    for (let i = 0; i < 5; i++) {
      v.copy(dir).multiplyScalar(rnd(0.3, 0.75)).add(new THREE.Vector3(rnd(-0.05, 0.05), rnd(0.02, 0.12), rnd(-0.05, 0.05)));
      this.emit("smoke", p, v, { size: 0.02, life: rnd(0.7, 1.4), color: this.lit(1.7), alpha: 0.13 * k, grow: rnd(0.11, 0.2), drag: 2.2, gravity: -0.1 });
    }
  }

  /** A hot barrel, trailing. */
  wisp(p: THREE.Vector3, k: number) {
    this.emit("smoke", p, new THREE.Vector3(rnd(-0.05, 0.05), rnd(0.25, 0.45), rnd(-0.05, 0.05)), { size: 0.007, life: rnd(0.5, 0.95), color: this.lit(1.35), alpha: 0.17 * k, grow: rnd(0.03, 0.07), drag: 0.9, gravity: -0.25 });
  }

  impact(p: THREE.Vector3, n: THREE.Vector3, flesh: boolean, head = false, what: Solid = "stone") {
    const m = new THREE.Matrix4().lookAt(n, new THREE.Vector3(), Math.abs(n.y) > 0.9 ? new THREE.Vector3(1, 0, 0) : new THREE.Vector3(0, 1, 0));
    const at = p.clone().addScaledVector(n, 0.004);
    const v = new THREE.Vector3();
    const spray = (k: number, s: number) =>
      v.copy(n).multiplyScalar(rnd(0.3, 1) * k).add(new THREE.Vector3(rnd(-s, s), rnd(-s * 0.5, s), rnd(-s, s)));
    if (flesh) {
      for (let i = 0; i < (head ? 20 : 12); i++) {
        this.emit("smoke", at, spray(1.8, 0.7), { size: 0.02, life: rnd(0.2, 0.5), color: [0.16, 0.008, 0.006], alpha: 0.6, grow: 0.22, drag: 4 });
        this.emit("blood", at, spray(3, 1.6), { size: rnd(0.004, 0.012), life: rnd(0.4, 0.9), color: [0.13, 0.006, 0.004], gravity: 9 });
      }
      return;
    }
    const stuff = DEBRIS[what];
    const s = rnd(0.1, 0.15) * stuff.mark;
    m.scale(new THREE.Vector3(s, s, s)).setPosition(at);
    this.decals.setMatrixAt(this.decalAt, m);
    this.decals.setColorAt(this.decalAt, new THREE.Color(Math.random() * 0.5, 0, 0));
    this.decals.instanceMatrix.needsUpdate = true;
    this.decals.instanceColor!.needsUpdate = true;
    this.decalAt = (this.decalAt + 1) % DECALS;
    const ground = n.y > 0.7;
    for (let i = 0; i < stuff.puffs; i++) {
      this.emit("smoke", at, spray(ground ? 2.6 : 1.9, 0.6), { size: 0.03, life: rnd(0.5, 1.5), color: this.tint(stuff.dust, rnd(0.8, 1.1)), alpha: what === "snow" ? 0.6 : 0.46, grow: rnd(0.25, 0.62), drag: 3.6, gravity: what === "snow" ? 1 : 0.15 });
    }
    // Splinters are longer than grit, and stay bright where they broke.
    const chip = what === "wood" ? 1.25 : 0.62;
    for (let i = 0; i < stuff.chips; i++) this.emit("chunk", at, spray(4.6, 2), { size: rnd(0.004, 0.014), life: rnd(0.4, 1), color: this.tint(stuff.dust, chip), gravity: 10 });
    for (let i = 0; i < stuff.sparks; i++) this.emit("spark", at, spray(9, 4), { size: 0.0028, life: rnd(0.08, 0.42), color: [8, 3.6, 0.9], gravity: 9, drag: 1.5 });
    if (what === "metal") this.flash(at.clone().addScaledVector(n, 0.15), 0xffb060, 9, 0.07, 5);
  }

  blast(p: THREE.Vector3, big: boolean, dist: number) {
    const k = big ? 2.1 : 1;
    const v = new THREE.Vector3();
    const ball = (s: number, up = 0.4) => v.set(rnd(-1, 1), rnd(-0.1, 1) + up, rnd(-1, 1)).normalize().multiplyScalar(s);
    const at = p.clone();
    at.y += 0.35;
    this.flash(at.clone().setY(at.y + 0.8), 0xff8a35, 260 * k, 0.5 * k, 34 * k);
    for (let i = 0; i < 34 * k; i++) this.emit("fire", at, ball(rnd(1, 6.5) * k), { size: rnd(0.2, 0.42) * k, life: rnd(0.3, 0.85) * Math.sqrt(k), color: [rnd(6, 11), rnd(2.4, 4.6), rnd(0.5, 1.4)], alpha: 0.95, grow: rnd(1.4, 3.2) * k, drag: 4 });
    for (let i = 0; i < 46 * k; i++) this.emit("smoke", at.clone().add(ball(rnd(0.3, 1.5) * k, 0.5)), ball(rnd(1.5, 8) * k, 0.7), { size: 0.3 * k, life: rnd(1.6, 4.4), color: this.lit(rnd(0.25, 0.6)), alpha: 0.72, grow: rnd(0.55, 1.15) * k, drag: 2.4, gravity: -0.75 });
    for (let i = 0; i < 70 * k; i++) this.emit("spark", at, ball(rnd(7, 24) * Math.sqrt(k)), { size: 0.005, life: rnd(0.3, 1.2), color: [9, 3.8, 0.9], gravity: 10, drag: 1.1 });
    for (let i = 0; i < 40 * k; i++) this.emit("chunk", at, ball(rnd(3, 12)), { size: rnd(0.012, 0.045), life: rnd(0.8, 1.8), color: this.snowy ? this.lit(1.6) : this.lit(0.3), gravity: 11 });
    this.emit("ring", at, new THREE.Vector3(), { size: 0.4, life: 0.16, color: [1.4, 1, 0.8], alpha: 0.12, grow: 26 * k, drag: 0 });
    this.shake = Math.min(1, this.shake + k * Math.max(0, 1 - dist / (26 * k)));
  }

  pop(p: THREE.Vector3, kind: "flash" | "stun") {
    const c = kind === "flash" ? 0xffffff : 0x9fc4ff;
    this.flash(p.clone().setY(p.y + 0.5), c, kind === "flash" ? 420 : 130, 0.28, 30);
    const v = new THREE.Vector3();
    for (let i = 0; i < 40; i++) this.emit("spark", p, v.set(rnd(-1, 1), rnd(0, 1.2), rnd(-1, 1)).multiplyScalar(rnd(4, 15)), { size: 0.004, life: rnd(0.15, 0.6), color: kind === "flash" ? [12, 12, 12] : [4, 7, 12], gravity: 7, drag: 2 });
    for (let i = 0; i < 10; i++) this.emit("smoke", p, v.set(rnd(-1, 1), rnd(0, 1), rnd(-1, 1)), { size: 0.15, life: rnd(0.8, 1.8), color: this.lit(1.2), alpha: 0.4, grow: 0.9, drag: 2 });
  }

  clear() {
    this.life.fill(0);
    for (let i = 0; i < MAX; i++) this.col[i * 4 + 3] = 0;
    for (const t of this.tracers) t.m.visible = false;
    for (const c of this.cases) c.m.visible = false;
    const zero = new THREE.Matrix4().makeScale(0, 0, 0);
    for (let i = 0; i < DECALS; i++) this.decals.setMatrixAt(i, zero);
    this.decals.instanceMatrix.needsUpdate = true;
    this.shake = 0;
  }

  update(dt: number) {
    let live = false;
    for (let i = 0; i < MAX; i++) {
      if (this.life[i]! <= 0) continue;
      live = true;
      const l = (this.life[i]! -= dt);
      const j = i * 3;
      const q = i * 4;
      if (l <= 0) {
        this.col[q + 3] = 0;
        continue;
      }
      const k = 1 - l / this.span[i]!;
      const f = Math.exp(-this.drag[i]! * dt);
      this.vel[j]! *= f;
      this.vel[j + 1] = this.vel[j + 1]! * f - this.grav[i]! * dt;
      this.vel[j + 2]! *= f;
      this.pos[j]! += this.vel[j]! * dt;
      this.pos[j + 1]! += this.vel[j + 1]! * dt;
      this.pos[j + 2]! += this.vel[j + 2]! * dt;
      const g = this.grow[i]!;
      this.meta[q]! += g * dt * (1 - k * 0.6);
      this.meta[q + 1]! += dt * 0.35;
      this.meta[q + 3] = k;
      this.col[q + 3] = this.alpha[i]! * Math.min(1, (1 - k) * 1.7) * (g > 0 ? Math.min(1, k * 14 + 0.3) : 1);
    }
    if (live || this.dirty) for (const n of ["iPos", "iVel", "iCol", "iMeta"]) this.geo.attributes[n]!.needsUpdate = true;
    this.dirty = live;
    for (const s of this.lights) {
      if (s.t <= 0) continue;
      s.t = Math.max(0, s.t - dt);
      s.l.intensity = s.p * (s.t / s.d) ** 2;
    }
    for (const t of this.tracers) {
      if (!t.m.visible) continue;
      t.t -= dt;
      (t.m.material as THREE.ShaderMaterial).uniforms.uK!.value = 1 - Math.max(0, t.t) / t.d;
      if (t.t <= 0) t.m.visible = false;
    }
    for (const c of this.cases) {
      if (!c.m.visible) continue;
      c.t -= dt;
      if (c.t <= 0) {
        c.m.visible = false;
        continue;
      }
      if (c.v.lengthSq() < 1e-4) continue;
      c.v.y -= 9.8 * dt;
      c.m.position.addScaledVector(c.v, dt);
      c.m.rotation.x += c.w.x * dt;
      c.m.rotation.y += c.w.y * dt;
      c.m.rotation.z += c.w.z * dt;
      if (c.m.position.y < c.floor + 0.008) {
        c.m.position.y = c.floor + 0.008;
        if (Math.abs(c.v.y) < 0.6) {
          c.v.set(0, 0, 0);
          c.m.rotation.set(Math.PI / 2, c.m.rotation.y, 0);
        } else {
          c.v.set(c.v.x * 0.5, -c.v.y * 0.32, c.v.z * 0.5);
          c.w.multiplyScalar(0.5);
        }
      }
    }
    this.shake = Math.max(0, this.shake - dt * 1.5);
  }
  private dirty = true;
}
