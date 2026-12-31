import * as THREE from "three";
import { NOISE } from "./glsl";
import type { Mood } from "./moods";
import { sunDirection } from "./moods";
import { world as surfaceWorld } from "./surfaces";

export type Quality = "low" | "medium" | "high";
export const QUALITY: Record<Quality, { scale: number; samples: number; steps: number; ao: number; shadow: number }> = {
  low: { scale: 0.7, samples: 0, steps: 8, ao: 0, shadow: 1024 },
  medium: { scale: 1, samples: 2, steps: 12, ao: 8, shadow: 2048 },
  high: { scale: 1.5, samples: 4, steps: 20, ao: 14, shadow: 4096 },
};

export const MAX_HALOS = 10;
export const MAX_PLUMES = 6;

/** Screen feel, written by the game each frame. */
export const lens = {
  /** 0..1 red edge and desaturation as health drops. */
  hurt: 0,
  /** Short white-hot bloom kick on shots and blasts. */
  kick: 0,
  /** Darken for title and cinematic framing. */
  dim: 0,
  /** Narrow focus vignette while aiming. */
  focus: 0,
  fade: 0,
};

export type Halo = { pos: THREE.Vector3; color: THREE.Vector3 };
export type Plume = { x: number; y: number; z: number; radius: number; opacity: number };

const VERT = "varying vec2 vUv; void main(){ vUv=uv; gl_Position=vec4(position.xy,0.,1.); }";
const DEPTH = /* glsl */ `
uniform sampler2D tDepth; uniform mat4 uInvProj, uInvView; uniform vec2 uNF;
float rawZ(vec2 uv){ return texture2D(tDepth,uv).r; }
// First-person geometry lives in the front slice of the depth buffer.
bool isGun(float z){ return z<.06; }
float viewZ(float z){ float n=uNF.x,f=uNF.y; return n*f/(f-z*(f-n)); }
vec3 viewPos(vec2 uv,float z){ vec4 p=uInvProj*vec4(vec3(uv,z)*2.-1.,1.); return p.xyz/p.w; }
float ign(vec2 p){ return fract(52.9829189*fract(dot(p,vec2(.06711056,.00583715)))); }
`;

function pass(fragment: string, uniforms: Record<string, THREE.IUniform>, defines: Record<string, string | number> = {}) {
  return new THREE.ShaderMaterial({
    vertexShader: VERT,
    fragmentShader: fragment,
    uniforms,
    defines,
    depthTest: false,
    depthWrite: false,
    toneMapped: false,
  });
}

export class Pipeline {
  quality: Quality = "high";
  private quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2));
  private stage = new THREE.Scene();
  private flat = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
  private main!: THREE.WebGLRenderTarget;
  private air!: THREE.WebGLRenderTarget;
  private airB!: THREE.WebGLRenderTarget;
  private occ!: THREE.WebGLRenderTarget;
  private occB!: THREE.WebGLRenderTarget;
  private mips: THREE.WebGLRenderTarget[] = [];
  private size = new THREE.Vector2();
  private frame = 0;
  private sun: THREE.DirectionalLight | null = null;
  private blank = new THREE.DataTexture(new Uint8Array([255, 255, 255, 255]), 1, 1);
  private depth = {
    tDepth: { value: null as THREE.Texture | null },
    uInvProj: { value: new THREE.Matrix4() },
    uInvView: { value: new THREE.Matrix4() },
    uNF: { value: new THREE.Vector2() },
  };
  private uAir = {
    ...this.depth,
    tShadow: { value: this.blank as THREE.Texture },
    uShadowM: { value: new THREE.Matrix4() },
    uHasShadow: { value: false },
    uSun: { value: new THREE.Vector3() },
    uSunCol: { value: new THREE.Vector3() },
    uFog: { value: new THREE.Vector3() },
    uDensity: { value: 0 },
    uHeight: { value: 8 },
    uFrame: { value: 0 },
    uTime: { value: 0 },
    uHalo: { value: Array.from({ length: MAX_HALOS }, () => new THREE.Vector3()) },
    uHaloCol: { value: Array.from({ length: MAX_HALOS }, () => new THREE.Vector3()) },
    uHalos: { value: 0 },
    uPlume: { value: Array.from({ length: MAX_PLUMES }, () => new THREE.Vector4()) },
    uPlumeOp: { value: new Array<number>(MAX_PLUMES).fill(0) },
    uPlumes: { value: 0 },
    uAmbient: { value: new THREE.Vector3() },
    uTop: surfaceWorld.uTop,
    uTopBox: surfaceWorld.uTopBox,
  };
  private mAir!: THREE.ShaderMaterial;
  private mAo!: THREE.ShaderMaterial;
  private mBlur = pass(
    `varying vec2 vUv; uniform sampler2D tSrc; uniform vec2 uStep; ${DEPTH}
    void main(){
      float z0=viewZ(rawZ(vUv)); vec4 s=texture2D(tSrc,vUv)*.28; float w=.28;
      for(int i=1;i<=3;i++){ float g=exp(-float(i*i)*.16)*.24;
        for(int k=-1;k<=1;k+=2){ vec2 uv=vUv+uStep*float(i*k); float z=viewZ(rawZ(uv));
          float b=g*exp(-abs(z-z0)*(8./max(z0,.4))); s+=texture2D(tSrc,uv)*b; w+=b; } }
      gl_FragColor=s/w;
    }`,
    { tSrc: { value: null }, uStep: { value: new THREE.Vector2() }, ...this.depth },
  );
  private mDown = pass(
    `varying vec2 vUv; uniform sampler2D tSrc; uniform vec2 uPx; uniform bool uFirst;
    vec3 t(float x,float y){ vec3 c=texture2D(tSrc,vUv+uPx*vec2(x,y)).rgb; return min(c,vec3(60.)); }
    vec3 k(vec3 c){ return uFirst?c/(1.+max(c.r,max(c.g,c.b))):c; }
    void main(){
      vec3 a=k(t(-1.,-1.)),b=k(t(1.,-1.)),c=k(t(-1.,1.)),d=k(t(1.,1.));
      vec3 e=k(t(-2.,-2.)),f=k(t(0.,-2.)),g=k(t(2.,-2.)),h=k(t(-2.,0.)),i=k(t(0.,0.)),j=k(t(2.,0.)),l=k(t(-2.,2.)),m=k(t(0.,2.)),n=k(t(2.,2.));
      vec3 s=(a+b+c+d)*.125+(e+g+l+n)*.03125+(f+h+j+m)*.0625+i*.125;
      if(uFirst) s=s/max(1.-max(s.r,max(s.g,s.b)),.02);
      gl_FragColor=vec4(max(s,0.),1.);
    }`,
    { tSrc: { value: null }, uPx: { value: new THREE.Vector2() }, uFirst: { value: false } },
  );
  private mUp = pass(
    `varying vec2 vUv; uniform sampler2D tSrc; uniform vec2 uPx; uniform float uGain;
    void main(){ vec3 s=vec3(0.);
      for(int y=-1;y<=1;y++)for(int x=-1;x<=1;x++){ float w=(2.-abs(float(x)))*(2.-abs(float(y)))/16.; s+=w*texture2D(tSrc,vUv+uPx*vec2(x,y)).rgb; }
      gl_FragColor=vec4(s*uGain,1.); }`,
    { tSrc: { value: null }, uPx: { value: new THREE.Vector2() }, uGain: { value: 1 } },
  );
  private uOut = {
    tMain: { value: null as THREE.Texture | null },
    tAir: { value: null as THREE.Texture | null },
    tOcc: { value: null as THREE.Texture | null },
    tBloom: { value: null as THREE.Texture | null },
    ...this.depth,
    uExposure: { value: 1 },
    uShadows: { value: new THREE.Vector3(1, 1, 1) },
    uHighs: { value: new THREE.Vector3(1, 1, 1) },
    uSat: { value: 1 },
    uCon: { value: 1 },
    uTime: { value: 0 },
    uPx: { value: new THREE.Vector2() },
    uAirPx: { value: new THREE.Vector2() },
    uHurt: { value: 0 },
    uKick: { value: 0 },
    uDim: { value: 0 },
    uFocus: { value: 0 },
    uFade: { value: 0 },
    uAo: { value: true },
  };
  private mOut = pass(
    `varying vec2 vUv; uniform sampler2D tMain,tAir,tOcc,tBloom; uniform float uExposure,uSat,uCon,uTime,uHurt,uKick,uDim,uFocus,uFade; uniform vec3 uShadows,uHighs; uniform vec2 uPx,uAirPx; uniform bool uAo;
    ${DEPTH}
    vec3 aces(vec3 x){ // Stephen Hill's fit, keeps saturated lamps from clipping to flat yellow.
      const mat3 i=mat3(.59719,.07600,.02840,.35458,.90834,.13383,.04823,.01566,.83777);
      const mat3 o=mat3(1.60475,-.10208,-.00327,-.53108,1.10813,-.07276,-.07367,-.00605,1.07602);
      x=i*x; x=(x*(x+.0245786)-.000090537)/(x*(.983729*x+.4329510)+.238081); return clamp(o*x,0.,1.); }
    // Depth-aware upsample so fog never bleeds over a near silhouette.
    vec4 airAt(vec2 uv,float z){ vec4 s=vec4(0.); float w=0.; 
      vec2 b=(floor(uv/uAirPx-.5)+.5)*uAirPx;
      for(int y=0;y<=1;y++)for(int x=0;x<=1;x++){ vec2 q=b+uAirPx*vec2(x,y); vec2 f=1.-abs(uv-q)/uAirPx; float zz=viewZ(rawZ(q));
        float k=(f.x*f.y+.001)*(1./(.02+abs(zz-z)/z)); s+=texture2D(tAir,q)*k; w+=k; }
      return s/w; }
    void main(){
      vec2 uv=vUv,c=uv-.5; float r2=dot(c,c);
      float zr=rawZ(uv),z=viewZ(zr); bool gun=isGun(zr);
      vec3 col=texture2D(tMain,uv).rgb;
      // A breath of lateral colour at the frame edge only.
      vec2 ca=c*r2*(.0022+.006*uKick); col.r=texture2D(tMain,uv+ca).r; col.b=texture2D(tMain,uv-ca).b;
      vec3 blur=(texture2D(tMain,uv+vec2(uPx.x,0.)).rgb+texture2D(tMain,uv-vec2(uPx.x,0.)).rgb+texture2D(tMain,uv+vec2(0.,uPx.y)).rgb+texture2D(tMain,uv-vec2(0.,uPx.y)).rgb)*.25;
      vec3 sharp=col-blur; col=max(col+clamp(sharp,-.12*col-.01,.12*col+.01)*1.1,0.);
      if(uAo&&!gun){ float a=texture2D(tOcc,uv).r; float l=dot(col,vec3(.3,.6,.1)); col*=mix(a,1.,smoothstep(1.2,4.,l)); }
      if(!gun){ vec4 a=airAt(uv,z); col=col*a.a+a.rgb; }
      vec3 bl=texture2D(tBloom,uv).rgb; col=mix(col,bl,.055+.05*uKick)+bl*.022;
      col*=uExposure*(1.+.25*uKick);
      col*=mix(1.,smoothstep(.62,.08,r2),.34+.36*uFocus+.2*uDim);
      col=aces(col*1.35);
      float l=dot(col,vec3(.2126,.7152,.0722));
      col=mix(vec3(l),col,uSat*(1.-.55*uHurt));
      col*=mix(uShadows,uHighs,smoothstep(.05,.75,l));
      col=mix(vec3(.18),col,uCon); col=max(col,0.);
      col=mix(col,col*vec3(1.15,.35,.28),uHurt*smoothstep(.06,.42,r2));
      col=mix(col,vec3(0.),uFade);
      col=mix(12.92*col,1.055*pow(max(col,vec3(.0031)),vec3(1./2.4))-.055,step(.0031,col));
      float g=ign(gl_FragCoord.xy+fract(uTime*7.13)*vec2(47.,17.)*7.)-.5;
      col+=g*(.022*(1.-.6*l)+.004);
      gl_FragColor=vec4(col,1.);
    }`,
    this.uOut,
  );

  constructor(private renderer: THREE.WebGLRenderer) {
    this.blank.needsUpdate = true;
    this.quad.frustumCulled = false;
    this.stage.add(this.quad);
    this.setQuality("high");
  }

  setQuality(q: Quality) {
    this.quality = q;
    const { steps, ao, shadow, scale } = QUALITY[q];
    this.renderer.setPixelRatio(Math.min(devicePixelRatio, scale));
    this.mAir?.dispose();
    this.mAir = pass(this.airShader(), this.uAir, { STEPS: steps });
    this.mAo?.dispose();
    this.mAo = pass(
      `varying vec2 vUv; uniform float uFrame; uniform mat4 uProj; ${DEPTH}
      void main(){
        // Land on a depth texel, and build the normal from its true neighbours.
        vec2 full=vec2(textureSize(tDepth,0)),px=1./full; vec2 c=(floor(vUv*full-.25)+.5)*px;
        float zr=rawZ(c); if(zr>=.99999||isGun(zr)){ gl_FragColor=vec4(1.); return; }
        vec3 p=viewPos(c,zr);
        vec2 ex=vec2(px.x*2.,0.),ey=vec2(0.,px.y*2.);
        vec3 xa=viewPos(c+ex,rawZ(c+ex))-p,xb=p-viewPos(c-ex,rawZ(c-ex)),ya=viewPos(c+ey,rawZ(c+ey))-p,yb=p-viewPos(c-ey,rawZ(c-ey));
        vec3 n=normalize(cross(abs(xa.z)<abs(xb.z)?xa:xb,abs(ya.z)<abs(yb.z)?ya:yb));
        float spin=ign(gl_FragCoord.xy)*6.2832; float o=0.; float R=.95; float scr=R*uProj[1][1]*.5/-p.z; scr=min(scr,.22);
        for(int i=0;i<TAPS;i++){ float k=(float(i)+.5)/float(TAPS); float a=spin+float(i)*2.39996; float r=k*k*scr+.0015;
          vec2 uv=(floor((c+vec2(cos(a)*uProj[0][0]/uProj[1][1],sin(a))*r)*full)+.5)*px; float zz=rawZ(uv); if(isGun(zz)) continue;
          vec3 d=viewPos(uv,zz)-p; float l=dot(d,d); o+=max(0.,dot(d,n)/sqrt(l+1e-4)-.1)*smoothstep(R*R*1.6,0.,l); }
        o=1.-o*2.1/float(TAPS); gl_FragColor=vec4(vec3(clamp(o*o,.12,1.)),1.);
      }`,
      { ...this.depth, uFrame: this.uAir.uFrame, uProj: { value: new THREE.Matrix4() } },
      { TAPS: Math.max(1, ao) },
    );
    if (this.sun) this.sizeShadow(this.sun, shadow);
    this.size.set(0, 0);
  }

  private sizeShadow(sun: THREE.DirectionalLight, px: number) {
    sun.shadow.mapSize.set(px, px);
    sun.shadow.map?.dispose();
    sun.shadow.map = null;
  }

  setMood(m: Mood, sun: THREE.DirectionalLight | null) {
    this.sun = sun;
    if (sun) this.sizeShadow(sun, QUALITY[this.quality].shadow);
    const u = this.uAir;
    u.uSun.value.set(...sunDirection(m));
    u.uSunCol.value.set(...m.sun.color).multiplyScalar(m.sun.power * m.fog.shafts);
    u.uFog.value.set(...m.fog.color);
    u.uDensity.value = m.fog.density;
    u.uHeight.value = m.fog.height;
    u.uAmbient.value.set(...m.fill.sky).multiplyScalar(0.34 * Math.min(1, m.fill.power));
    const o = this.uOut;
    o.uExposure.value = m.exposure;
    o.uShadows.value.set(...m.grade.shadows);
    o.uHighs.value.set(...m.grade.highlights);
    o.uSat.value = m.grade.saturation;
    o.uCon.value = m.grade.contrast;
  }

  setHalos(list: Halo[]) {
    const n = Math.min(list.length, MAX_HALOS);
    for (let i = 0; i < n; i++) {
      this.uAir.uHalo.value[i]!.copy(list[i]!.pos);
      this.uAir.uHaloCol.value[i]!.copy(list[i]!.color);
    }
    this.uAir.uHalos.value = n;
  }

  setPlumes(list: Plume[]) {
    let n = 0;
    for (const p of list) {
      if (n >= MAX_PLUMES || p.opacity < 0.02) continue;
      this.uAir.uPlume.value[n]!.set(p.x, p.y + 1.15, p.z, p.radius);
      this.uAir.uPlumeOp.value[n] = p.opacity;
      n += 1;
    }
    this.uAir.uPlumes.value = n;
  }

  private airShader() {
    return `varying vec2 vUv;
    #include <packing>
    uniform sampler2D tShadow; uniform mat4 uShadowM; uniform bool uHasShadow;
    uniform vec3 uSun,uSunCol,uFog,uAmbient; uniform float uDensity,uHeight,uFrame,uTime;
    uniform vec3 uHalo[${MAX_HALOS}],uHaloCol[${MAX_HALOS}]; uniform int uHalos;
    uniform vec4 uPlume[${MAX_PLUMES}]; uniform float uPlumeOp[${MAX_PLUMES}]; uniform int uPlumes;
    uniform sampler2D uTop; uniform vec4 uTopBox;
    ${NOISE} ${DEPTH}
    float sunAt(vec3 p){ if(!uHasShadow) return .6; vec4 s=uShadowM*vec4(p,1.); s.xyz/=s.w; if(any(lessThan(s.xy,vec2(0.)))||any(greaterThan(s.xy,vec2(1.)))||s.z>1.) return 1.;
      return step(s.z-.0015,unpackRGBAToDepth(texture2D(tShadow,s.xy))); }
    float dens(vec3 p){ return uDensity*(exp(-max(p.y,0.)/uHeight))*(.62+.76*vn3(p*vec3(.16,.3,.16)+vec3(uTime*.12,0.,uTime*.05))); }
    float smoke(vec3 p,vec4 s,float op){
      vec3 q=(p-s.xyz)/vec3(s.w,s.w*.78,s.w); float d=length(q); if(d>1.) return 0.;
      vec3 w=p*.85+vec3(uTime*.1,-uTime*.22,uTime*.06); float n=vn3(w)*.55+vn3(w*2.3+3.)*.3+vn3(w*5.1)*.15;
      return op*smoothstep(1.,.7,d+.42*(n-.45)); }
    void main(){
      float zr=rawZ(vUv); vec3 ro=cameraPosition; vec3 vp=viewPos(vUv,isGun(zr)?.999:zr);
      vec3 wp=(uInvView*vec4(vp,1.)).xyz; vec3 rd=wp-ro; float len=length(rd); rd/=len; bool sky=zr>=.99999; if(isGun(zr)) len=1.;
      float end=min(len,sky?150.:len); float jit=ign(gl_FragCoord.xy+mod(uFrame,8.)*5.588);
      float mu=dot(rd,uSun); float g=.72; float hg=(1.-g*g)/pow(1.+g*g-2.*g*mu,1.5)*.0796; float ph=hg+.035;
      vec3 L=vec3(0.); float T=1.;
      float near=min(end,60.); float prev=0.;
      for(int i=0;i<STEPS;i++){ float k=(float(i)+jit)/float(STEPS); float t=near*k*k; float nx=near*pow((float(i)+1.)/float(STEPS),2.); float ds=nx-prev; prev=nx;
        vec3 p=ro+rd*t; float d=dens(p); float a=1.-exp(-d*ds);
        L+=T*a*(uFog+uSunCol*ph*sunAt(p)); T*=1.-a; }
      if(end>near){ float d=uDensity*exp(-max(ro.y+rd.y*min(end,90.)*.6,0.)/uHeight); float a=1.-exp(-d*(end-near)); L+=T*a*(uFog+uSunCol*ph*.7); T*=1.-a; }
      if(sky) { float keep=.55; L*=keep; T=mix(1.,T,keep); }
      // Lamps: closed-form single scattering from a point light along the ray.
      for(int i=0;i<${MAX_HALOS};i++){ if(i>=uHalos) break; vec3 q=ro-uHalo[i]; float b=dot(rd,q),c=dot(q,q); float s=1./sqrt(max(c-b*b,.012));
        float l=s*(atan((len+b)*s)-atan(b*s)); L+=uHaloCol[i]*l*uDensity; }
      // Smoke grenades are lit volume, not sprites.
      for(int i=0;i<${MAX_PLUMES};i++){ if(i>=uPlumes) break; vec4 s=uPlume[i]; vec3 q=(ro-s.xyz); float b=dot(rd,q),c=dot(q,q)-s.w*s.w; float h=b*b-c; if(h<0.) continue; h=sqrt(h);
        float t0=max(-b-h,0.),t1=min(-b+h,len); if(t1<=t0) continue; float ds=(t1-t0)/14.; vec3 sl=vec3(0.); float st=1.;
        for(int j=0;j<14;j++){ vec3 p=ro+rd*(t0+(float(j)+jit)*ds); float d=smoke(p,s,uPlumeOp[i]); if(d<.004) continue;
          float a=1.-exp(-d*ds*6.5); float occ=smoke(p+uSun*.9,s,uPlumeOp[i])*.6+smoke(p+uSun*2.,s,uPlumeOp[i])*.4;
          float ht=clamp((p.y-s.y)/s.w*.5+.55,0.,1.);
          vec3 li=mix(uAmbient,vec3(dot(uAmbient,vec3(.33))),.4)*(.35+.75*ht)+uSunCol*.1*exp(-occ*3.2)*sunAt(p)*(1.+3.*ph);
          for(int k=0;k<4;k++){ if(k>=uHalos) break; vec3 e=uHalo[k]-p; li+=uHaloCol[k]*.05/(1.+dot(e,e)*.35); }
          sl+=st*a*li; st*=1.-a; if(st<.01) break; }
        L=L*mix(1.,st,smoothstep(0.,1.,t0<len?1.:0.))+sl*mix(1.,T,.4); T*=st; }
      gl_FragColor=vec4(L,T);
    }`;
  }

  private resize() {
    const s = this.renderer.getDrawingBufferSize(new THREE.Vector2());
    if (s.equals(this.size)) return;
    this.size.copy(s);
    for (const t of [this.main, this.air, this.airB, this.occ, this.occB, ...this.mips]) t?.dispose();
    const hdr = { type: THREE.HalfFloatType, depthBuffer: false };
    this.main = new THREE.WebGLRenderTarget(s.x, s.y, { type: THREE.HalfFloatType, samples: QUALITY[this.quality].samples });
    this.main.depthTexture = new THREE.DepthTexture(s.x, s.y, THREE.UnsignedIntType);
    const hx = Math.max(1, s.x >> 1);
    const hy = Math.max(1, s.y >> 1);
    this.air = new THREE.WebGLRenderTarget(hx, hy, hdr);
    this.airB = this.air.clone();
    this.occ = new THREE.WebGLRenderTarget(hx, hy, { depthBuffer: false });
    this.occB = this.occ.clone();
    this.mips = [];
    let w = hx;
    let h = hy;
    for (let i = 0; i < 6 && Math.min(w, h) > 8; i++) {
      this.mips.push(new THREE.WebGLRenderTarget(w, h, hdr));
      w = w >> 1;
      h = h >> 1;
    }
  }

  private draw(mat: THREE.ShaderMaterial, to: THREE.WebGLRenderTarget | null) {
    this.quad.material = mat;
    this.renderer.setRenderTarget(to);
    this.renderer.render(this.stage, this.flat);
  }

  /** Draw the scene. `gun` runs a second draw for the scoped viewmodel's own lens. */
  render(scene: THREE.Scene, camera: THREE.PerspectiveCamera, time: number, gun?: () => void) {
    const r = this.renderer;
    this.resize();
    this.frame += 1;
    const auto = r.autoClear;
    const tone = r.toneMapping;
    r.toneMapping = THREE.NoToneMapping;
    r.setRenderTarget(this.main);
    r.autoClear = false;
    r.clear();
    r.render(scene, camera);
    // Keep the world lens for reconstruction; the gun may swap it below.
    const proj = camera.projectionMatrix.clone();
    this.depth.uInvProj.value.copy(camera.projectionMatrixInverse);
    this.depth.uInvView.value.copy(camera.matrixWorld);
    this.depth.uNF.value.set(camera.near, camera.far);
    gun?.();
    r.setRenderTarget(null); // resolves MSAA
    r.shadowMap.autoUpdate = false;

    this.depth.tDepth.value = this.main.depthTexture;
    const eye = camera.matrixWorld;
    const u = this.uAir;
    u.uFrame.value = this.frame;
    u.uTime.value = time;
    const map = this.sun?.castShadow ? this.sun.shadow.map : null;
    u.uHasShadow.value = !!map;
    u.tShadow.value = map ? map.texture : this.blank;
    if (map && this.sun) u.uShadowM.value.copy(this.sun.shadow.matrix);
    this.flat.position.setFromMatrixPosition(eye); // `cameraPosition` in the air pass
    this.flat.updateMatrixWorld();
    this.draw(this.mAir, this.air);
    const blur = this.mBlur.uniforms;
    const smooth = (a: THREE.WebGLRenderTarget, b: THREE.WebGLRenderTarget, n: number) => {
      for (let i = 0; i < n; i++) {
        blur.tSrc.value = a.texture;
        blur.uStep.value.set((1 + i) / a.width, 0);
        this.draw(this.mBlur, b);
        blur.tSrc.value = b.texture;
        blur.uStep.value.set(0, (1 + i) / a.height);
        this.draw(this.mBlur, a);
      }
    };
    smooth(this.air, this.airB, 1);
    const ao = QUALITY[this.quality].ao > 0;
    if (ao) {
      this.mAo.uniforms.uProj.value.copy(proj);
      this.draw(this.mAo, this.occ);
      smooth(this.occ, this.occB, 1);
    }

    let src: THREE.Texture = this.main.texture;
    let sw = this.size.x;
    let sh = this.size.y;
    this.mips.forEach((m, i) => {
      const d = this.mDown.uniforms;
      d.tSrc.value = src;
      d.uPx.value.set(1 / sw, 1 / sh);
      d.uFirst.value = i === 0;
      this.draw(this.mDown, m);
      src = m.texture;
      sw = m.width;
      sh = m.height;
    });
    this.mUp.blending = THREE.AdditiveBlending;
    this.mUp.transparent = true;
    for (let i = this.mips.length - 1; i > 0; i--) {
      const m = this.mips[i]!;
      this.mUp.uniforms.tSrc.value = m.texture;
      this.mUp.uniforms.uPx.value.set(1 / m.width, 1 / m.height);
      this.mUp.uniforms.uGain.value = 0.82;
      this.draw(this.mUp, this.mips[i - 1]!);
    }

    const o = this.uOut;
    o.tMain.value = this.main.texture;
    o.tAir.value = this.air.texture;
    o.tOcc.value = this.occ.texture;
    o.tBloom.value = this.mips[0]!.texture;
    o.uPx.value.set(1 / this.size.x, 1 / this.size.y);
    o.uAirPx.value.set(1 / this.air.width, 1 / this.air.height);
    o.uTime.value = time;
    o.uAo.value = ao;
    o.uHurt.value = lens.hurt;
    o.uKick.value = lens.kick;
    o.uDim.value = lens.dim;
    o.uFocus.value = lens.focus;
    o.uFade.value = lens.fade;
    this.draw(this.mOut, null);
    r.shadowMap.autoUpdate = true;
    r.autoClear = auto;
    r.toneMapping = tone;
  }
}
