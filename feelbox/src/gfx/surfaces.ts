import * as THREE from "three";
import { NOISE } from "./glsl";
import type { Mood } from "./moods";

/**
 * Physically based surfaces, baked on the GPU at start-up. Every material kind
 * the map builders know becomes one shared, world-projected material, so a wall
 * and the crate beside it always have the same texel size and no visible UVs.
 */
export type Kind =
  | "brick" | "plaster" | "asphalt" | "dirt" | "wood" | "metal"
  | "sand" | "snow" | "grass" | "leaf" | "cobble" | "lime" | "rock";

/** Metres covered by one texture tile, relief in metres, metalness. */
const SPEC: Record<Kind, { tile: number; relief: number; metal: number }> = {
  brick: { tile: 1.92, relief: 0.016, metal: 0 },
  plaster: { tile: 3, relief: 0.012, metal: 0 },
  asphalt: { tile: 2.6, relief: 0.014, metal: 0 },
  dirt: { tile: 3.2, relief: 0.03, metal: 0 },
  wood: { tile: 1.44, relief: 0.014, metal: 0 },
  metal: { tile: 1.6, relief: 0.03, metal: 0.3 },
  sand: { tile: 3, relief: 0.03, metal: 0 },
  snow: { tile: 4, relief: 0.05, metal: 0 },
  grass: { tile: 2.4, relief: 0.05, metal: 0 },
  leaf: { tile: 1.6, relief: 0.08, metal: 0 },
  cobble: { tile: 1.8, relief: 0.03, metal: 0 },
  lime: { tile: 2.7, relief: 0.02, metal: 0 },
  rock: { tile: 7, relief: 0.32, metal: 0 },
};
export const KINDS = Object.keys(SPEC) as Kind[];

const BAKE = /* glsl */ `
precision highp float;
varying vec2 vUv;
uniform int uKind;
uniform float uRelief;
${NOISE}
// Tileable noise: wrap the lattice at the period.
float pv(vec2 p,float per){ vec2 i=floor(p),f=fract(p); f=f*f*(3.-2.*f);
  vec2 a=mod(i,per),b=mod(i+1.,per);
  return mix(mix(h21(a),h21(vec2(b.x,a.y)),f.x),mix(h21(vec2(a.x,b.y)),h21(b),f.x),f.y); }
float pf(vec2 uv,float per){ float s=0.,a=.5; for(int i=0;i<6;i++){ s+=a*pv(uv*per+float(i)*17.,per); per*=2.; a*=.52; } return s; }
// Periodic cells: x nearest distance, y edge distance, z cell id.
vec3 cells(vec2 uv,vec2 per){ vec2 p=uv*per,i=floor(p),f=fract(p); float d1=9.,d2=9.,id=0.;
  for(int y=-1;y<=1;y++)for(int x=-1;x<=1;x++){ vec2 g=vec2(x,y); vec2 c=mod(i+g,per); vec2 r=g+.15+.7*h22(c+3.)-f; float d=dot(r,r);
    if(d<d1){ d2=d1; d1=d; id=h21(c+9.); } else if(d<d2) d2=d; }
  return vec3(sqrt(d1),sqrt(d2)-sqrt(d1),id); }
struct S { vec3 a; float h; float r; float o; };
S blocks(vec2 uv,float nx,float ny,float gap,float wob){
  S s; vec2 w=uv+wob*(vec2(pf(uv,12.),pf(uv+.37,12.))-.5);
  float row=floor(w.y*ny); float x=w.x*nx+.5*mod(row,2.);
  vec2 id=vec2(mod(floor(x),nx),mod(row,ny)); vec2 f=vec2(fract(x),fract(w.y*ny));
  vec2 e=min(f,1.-f)/vec2(nx,ny);
  float chip=pf(uv,40.);
  float d=min(e.x,e.y)-gap*(.8+.7*chip);
  s.h=smoothstep(0.,gap*1.3,d); s.o=h21(id+5.); s.r=h21(id+31.); s.a=vec3(id,chip); return s; }
S surf(vec2 uv){
  S s; float n=pf(uv,6.),m=pf(uv+.31,24.),g=pf(uv+.7,90.);
  if(uKind==0){ // engineering brick, soot and lime bloom
    S b=blocks(uv,8.,24.,.0022,.0026); float k=b.o;
    vec3 c=mix(vec3(.2,.092,.068),vec3(.31,.155,.108),k);
    c=mix(c,vec3(.115,.075,.07),step(.78,b.r)); c=mix(c,vec3(.36,.22,.15),step(.9,k)*.7);
    c*=.68+.65*m; c=mix(c,vec3(.5,.46,.41),.24*smoothstep(.56,.8,n)*g*1.8);
    vec3 mort=vec3(.27,.25,.225)*(.6+.7*g);
    s.a=mix(mort,c,b.h); s.h=b.h*(.72+.16*k+.2*m)+.12*g; s.r=mix(.95,.8-.12*k,b.h); s.o=mix(.45,1.,b.h);
  } else if(uKind==1){ // lime render over masonry
    float cr=cells(uv+.03*n,vec2(4.)).y; float crack=1.-smoothstep(.0,.016+.02*m,cr+.05*step(.5,pf(uv+.2,3.)));
    float fall=smoothstep(.735,.765,n+.12*(m-.5));
    vec3 c=vec3(.56,.5,.41)*(.72+.42*n+.18*m); c=mix(c,vec3(.36,.31,.25),.6*smoothstep(.5,.75,pf(uv+.5,9.)));
    S b=blocks(uv,10.,30.,.0022,.003); vec3 bc=mix(vec3(.25,.17,.13),vec3(.36,.27,.2),b.o)*(.6+.6*g);
    s.a=mix(c,mix(vec3(.3,.27,.23),bc,b.h),fall); s.a*=1.-.55*crack;
    s.h=mix(.85+.12*n+.12*g,.3+.3*b.h,fall)-.3*crack; s.r=.9; s.o=1.-.4*crack-.2*fall;
  } else if(uKind==2){ // wet-season asphalt, patched and cracked
    vec3 c1=cells(uv,vec2(90.)); float st=1.-smoothstep(.1,.6,c1.x);
    float cr=cells(uv+.05*n,vec2(3.)).y; float crack=1.-smoothstep(0.,.014,cr);
    float patchy=smoothstep(.52,.55,n);
    s.a=vec3(.075,.079,.086)*(.75+.7*st*c1.z+.4*m)*(1.-.28*patchy); s.a*=1.-.7*crack;
    s.h=.5+.3*st*c1.z+.35*n-.12*patchy-.5*crack; s.r=.88-.12*patchy; s.o=1.-.6*crack;
  } else if(uKind==3){ // packed earth and gravel
    vec3 a=cells(uv,vec2(26.)),b=cells(uv+.4,vec2(64.));
    float p=smoothstep(.42,.2,a.x)*step(.88,a.z),q=smoothstep(.45,.15,b.x)*step(.72,b.z);
    vec3 c=mix(vec3(.21,.145,.092),vec3(.36,.26,.17),n)*(.72+.5*m);
    c=mix(c,vec3(.22,.18,.14)*(.6+.7*a.z),p*.7); c=mix(c,vec3(.24,.19,.14)*(.6+.7*b.z),q*.5);
    s.a=c; s.h=.32*n+.22*m+.4*p*(1.-a.x)+.2*q; s.r=.95-.12*p; s.o=.75+.25*max(p,1.-q);
  } else if(uKind==4){ // weathered boards, 12 cm
    float nb=12.; float x=uv.x*nb,id=mod(floor(x),nb),f=fract(x); float r=h21(vec2(id,2.)); float r2=h21(vec2(id,8.));
    vec2 q=vec2(uv.x*nb*3.+r*31.,uv.y); float warp=pv(vec2(uv.x*24.,uv.y*4.+r*8.),24.)*1.7;
    float ring=.5+.5*sin(38.*(uv.x*2.+.05*warp*3.)+warp*7.+r*40.);
    float grain=pv(vec2(uv.x*220.,uv.y*8.+floor(r*9.)),220.)*.6+pv(vec2(uv.x*110.,uv.y*3.),110.)*.4;
    float gap=smoothstep(0.,.055,min(f,1.-f)); float joint=abs(fract(uv.y+r2)-.5); float jn=smoothstep(.0,.003,joint); 
    vec2 nail=vec2(abs(f-.5)-.3,abs(joint-.022)); float nl=smoothstep(.07,.045,length(vec2(nail.x,nail.y*nb)));
    vec3 c=mix(vec3(.155,.088,.048),vec3(.3,.185,.105),r)*(.55+.45*ring*.55+.65*grain);
    c=mix(c,vec3(.27,.25,.225)*(.6+.6*grain),.52*smoothstep(.38,.72,pf(uv+r,5.)));
    c=mix(c,vec3(.09,.07,.06),nl*.85); c*=mix(.18,1.,gap*jn);
    s.a=c; s.h=(.6+.22*r+.2*grain+.08*ring)*mix(.1,1.,gap*jn)-.15*nl; s.r=.84-.14*grain; s.o=mix(.35,1.,gap*jn);
  } else if(uKind==5){ // corrugated, painted, rusting
    float x=uv.x*16.; float w=.5+.5*cos(x*6.28318); w=smoothstep(.05,.95,w);
    float seam=min(fract(uv.y*2.),1.-fract(uv.y*2.)); float sm=smoothstep(0.,.012,seam);
    vec2 rv=vec2(fract(uv.x*8.)-.5,fract(uv.y*2.)-.07); float riv=smoothstep(.014,.008,length(rv*vec2(.125,.5)));
    float run=pv(vec2(uv.x*60.,uv.y*3.),60.)*.55+pf(uv,7.)*.6;
    float rust=smoothstep(.56,.72,run+.18*(1.-sm)+.1*riv); float chip=smoothstep(.62,.66,pf(uv+.13,18.));
    vec3 paint=vec3(.105,.155,.185)*(.75+.5*n); vec3 ru=mix(vec3(.2,.075,.03),vec3(.38,.17,.07),m)*(.6+.7*g);
    s.a=mix(paint,vec3(.3,.31,.31),chip*.35*(1.-rust)); s.a=mix(s.a,ru,rust); s.a*=mix(.45,1.,sm);
    s.h=.75*w+.25*sm+.3*riv+.07*rust*g; s.r=mix(.42+.2*m,.93,rust); s.o=mix(.55,1.,w);
  } else if(uKind==6){ float rp=.5+.5*sin((uv.y*14.+1.6*n)*6.28318);
    s.a=vec3(.46,.35,.22)*(.75+.3*n+.25*g); s.h=.3*rp+.5*n+.1*g; s.r=.95; s.o=.85+.15*rp;
  } else if(uKind==7){ // trodden snow
    vec3 f=cells(uv+.02*m,vec2(11.)); float pr=smoothstep(.36,.1,f.x)*step(.86,f.z);
    s.a=mix(vec3(.62,.69,.8),vec3(.83,.87,.93),smoothstep(.3,.7,n)); s.a=mix(s.a,vec3(.55,.61,.72),pr*.35); s.a*=.95+.08*g;
    s.h=.62*n+.2*m+.05*g-.24*pr; s.r=.74-.2*g; s.o=1.-.25*pr;
  } else if(uKind==8){ float bl=pv(vec2(uv.x*150.,uv.y*34.),150.)*.6+pv(vec2(uv.x*80.,uv.y*20.+5.),80.)*.4;
    s.a=mix(vec3(.045,.06,.022),vec3(.16,.17,.065),bl)*(.6+.8*n); s.a=mix(s.a,vec3(.2,.16,.09),.4*smoothstep(.5,.7,m));
    s.h=bl*.8+.3*n; s.r=.92; s.o=.45+.55*bl;
  } else if(uKind==9){ vec3 a=cells(uv,vec2(20.));
    s.a=mix(vec3(.018,.04,.022),vec3(.07,.12,.055),a.z)*(.6+.8*m); s.h=1.-a.x; s.r=.8; s.o=smoothstep(.0,.35,a.y)*.6+.4;
  } else if(uKind==10){ // granite setts
    S b=blocks(uv,14.,14.,.0052,.0035); vec2 w=vec2(b.o,b.r);
    float rnd=pf(uv+.2,28.); vec3 c=mix(vec3(.15,.155,.165),vec3(.31,.295,.275),w.x)*(.65+.6*rnd); c=mix(c,vec3(.24,.17,.135),step(.86,w.y));
    vec3 dirt=vec3(.09,.08,.066)*(.6+.8*g);
    vec2 f=vec2(fract(uv.x*14.+.5*mod(floor(uv.y*14.),2.)),fract(uv.y*14.))-.5; float dome=1.-1.4*dot(f,f);
    s.a=mix(dirt,c,b.h); s.h=b.h*(.55*dome+.3+.25*w.x)+.1*g; s.r=mix(.96,.62+.2*rnd,b.h); s.o=mix(.4,1.,b.h);
  } else if(uKind==12){ // quarried rock face: tilted beds, vertical drill scars, fallen flakes
    float warp=pf(uv,3.)*.16+pf(uv+.4,9.)*.035; float y=uv.y+warp;
    float bed=pv(vec2(uv.x*2.,y*9.),9.)*.6+pv(vec2(uv.x*5.,y*31.+3.),31.)*.4; float ledge=abs(fract(y*5.+.35*n)-.5)*2.;
    vec3 f=cells(uv+.05*n,vec2(5.,9.)); float crack=smoothstep(.0,.022,f.y+.02*g); float face=f.z;
    vec3 c=mix(vec3(.32,.215,.14),vec3(.56,.42,.29),bed)*(.7+.4*n+.2*m); c=mix(c,vec3(.4,.2,.11)*(.7+.5*m),.55*smoothstep(.55,.75,pv(vec2(uv.x*2.,y*6.+9.),6.)));
    c*=mix(.74,1.,crack)*(.88+.2*face)*(.8+.3*ledge);
    s.a=c; s.h=.5*bed+.1*face*crack+.32*ledge+.16*n+.05*g; s.r=.93; s.o=mix(.45,1.,crack)*(.75+.25*ledge);
  } else { // coursed limestone ashlar
    S b=blocks(uv,3.,6.,.003,.004); float pit=smoothstep(.62,.8,pf(uv+.6,30.)); float bed=pv(vec2(uv.x*3.,uv.y*60.+4.*n),60.);
    vec3 c=mix(vec3(.5,.42,.31),vec3(.57,.485,.365),b.o)*(.72+.3*n+.22*m+.12*bed); c=mix(c,vec3(.33,.26,.19),.4*pit); c=mix(c,c*vec3(.84,.79,.75),step(.84,b.r));
    s.a=mix(vec3(.4,.335,.25)*(.6+.6*g),c,b.h); s.h=b.h*(.72+.12*b.o)+.16*m+.06*bed-.2*pit; s.r=.9; s.o=mix(.5,1.,b.h)*(1.-.25*pit);
  }
  return s; }
uniform bool uSecond;
uniform float uTile;
void main(){
  S s=surf(vUv);
  if(!uSecond){ gl_FragColor=vec4(sqrt(clamp(s.a,0.,1.)),s.r); return; }
  float e=1./1024.;
  float dx=surf(vUv+vec2(e,0.)).h-surf(vUv-vec2(e,0.)).h, dy=surf(vUv+vec2(0.,e)).h-surf(vUv-vec2(0.,e)).h;
  vec2 g=vec2(dx,dy)*uRelief/(2.*e*uTile);
  g/=sqrt(1.+dot(g,g));
  gl_FragColor=vec4(g*.5+.5,clamp(s.h,0.,1.),s.o);
}`;

type Baked = { a: THREE.Texture; b: THREE.Texture };
let baked: Record<Kind, Baked> | null = null;

export function bakeSurfaces(renderer: THREE.WebGLRenderer, size = 1024): Record<Kind, Baked> {
  if (baked) return baked;
  const scene = new THREE.Scene();
  const cam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
  const mat = new THREE.ShaderMaterial({
    uniforms: { uKind: { value: 0 }, uSecond: { value: false }, uRelief: { value: 0 }, uTile: { value: 1 } },
    vertexShader: "varying vec2 vUv; void main(){ vUv=uv; gl_Position=vec4(position.xy,0.,1.); }",
    fragmentShader: BAKE,
    depthTest: false,
    depthWrite: false,
  });
  scene.add(new THREE.Mesh(new THREE.PlaneGeometry(2, 2), mat));
  const out = {} as Record<Kind, Baked>;
  const prev = renderer.getRenderTarget();
  KINDS.forEach((kind, i) => {
    const shot = (second: boolean) => {
      const rt = new THREE.WebGLRenderTarget(size, size, {
        generateMipmaps: true,
        minFilter: THREE.LinearMipmapLinearFilter,
        magFilter: THREE.LinearFilter,
        wrapS: THREE.RepeatWrapping,
        wrapT: THREE.RepeatWrapping,
        depthBuffer: false,
        anisotropy: 8,
      });
      mat.uniforms.uKind.value = i;
      mat.uniforms.uSecond.value = second;
      mat.uniforms.uRelief.value = SPEC[kind].relief;
      mat.uniforms.uTile.value = SPEC[kind].tile;
      renderer.setRenderTarget(rt);
      renderer.render(scene, cam);
      return rt.texture;
    };
    out[kind] = { a: shot(false), b: shot(true) };
  });
  renderer.setRenderTarget(prev);
  mat.dispose();
  baked = out;
  return out;
}

/** Uniforms every surface shares. One object, so a map change updates them all. */
export const world = {
  uTop: { value: null as THREE.Texture | null },
  uTopBox: { value: new THREE.Vector4(-50, -50, 100, 100) },
  uSnow: { value: 0 },
  uWet: { value: 0 },
  uRain: { value: 0 },
  uClock: { value: 0 },
};

/**
 * Top-down height of the map: tells a pixel whether it can see the sky. Drives
 * snow and rain cover, puddles, and how dark an interior gets.
 */
export const SHELTER = /* glsl */ `
uniform sampler2D uTop; uniform vec4 uTopBox;
float topAt(vec2 xz){ return texture2D(uTop,(xz-uTopBox.xy)/uTopBox.zw).r; }
float openSky(vec3 p,float soft){
  float o=0.;
  for(int i=0;i<4;i++){ vec2 d=vec2(i==0?1.:i==1?-1.:0.,i==2?1.:i==3?-1.:0.)*soft; o+=step(topAt(p.xz+d),p.y+.12); }
  return o*.25;
}
float skyVis(vec3 p,vec3 n,float spin){
  float v=0.;
  for(int i=0;i<10;i++){
    float a=(float(i)+spin)*2.39996; float r=.25+5.2*float(i*i)/81.;
    vec3 q=p+n*.12; vec2 o=vec2(cos(a),sin(a))*r;
    float up=topAt(q.xz+o)-q.y;
    v+=1.-clamp(up/(r*.9+.35),0.,1.);
  }
  return v*.1;
}
`;

export function surfaceMaterial(kind: Kind, tex: Record<Kind, Baked>, mood: Mood, paint = false) {
  const { tile, metal } = SPEC[kind];
  const m = new THREE.MeshStandardMaterial({ roughness: 1, metalness: 1 });
  m.name = paint ? "surface-paint" : `surface-${kind}`;
  m.vertexColors = paint;
  m.userData.surface = true;
  const tint = mood.tint[kind] ?? [1, 1, 1];
  const ground = ["asphalt", "dirt", "cobble", "sand", "grass", "snow"].includes(kind);
  const uniforms = {
    uA: { value: tex[kind].a },
    uB: { value: tex[kind].b },
    uSA: { value: tex.snow.a },
    uSB: { value: tex.snow.b },
    uTint: { value: new THREE.Vector3(...tint) },
  };
  m.customProgramCacheKey = () => (paint ? "surface-paint" : `surface-${kind}`);
  m.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, uniforms, world);
    s.vertexShader = s.vertexShader
      .replace("#include <common>", "#include <common>\nvarying vec3 vWP; varying vec3 vWN;")
      .replace(
        "#include <fog_vertex>",
        "#include <fog_vertex>\nvWP=(modelMatrix*vec4(transformed,1.)).xyz; vWN=mat3(modelMatrix)*objectNormal;",
      );
    s.fragmentShader = s.fragmentShader
      .replace(
        "#include <common>",
        `#include <common>
        varying vec3 vWP; varying vec3 vWN;
        uniform sampler2D uA,uB,uSA,uSB; uniform vec3 uTint; uniform float uSnow,uWet,uRain,uClock;
        ${NOISE}
        ${SHELTER}
        vec3 gN; float gR,gM,gO,gA; float ao_(){ return mix(.5,1.,gA); }`,
      )
      .replace(
        "#include <map_fragment>",
        `
        vec3 wn=normalize(vWN); vec3 an=abs(wn); vec2 p; vec3 T,B;
        if(an.y>.6){ p=vWP.xz; T=vec3(1,0,0); B=vec3(0,0,1); }
        else if(an.x>an.z){ p=vWP.zy; T=vec3(0,0,1); B=vec3(0,1,0); }
        else { p=vWP.xy; T=vec3(1,0,0); B=vec3(0,1,0); }
        vec2 uv=p/${tile.toFixed(2)};
        vec3 V=normalize(cameraPosition-vWP); float dist=distance(cameraPosition,vWP);
        // Relief: slide the lookup along the view ray by the sampled height.
        float hh=texture2D(uB,uv).b; vec2 slide=vec2(dot(V,T),dot(V,B))/max(.35,dot(V,wn));
        uv+=slide*(hh-.6)*${(SPEC[kind].relief * 0.9).toFixed(4)}/${tile.toFixed(2)}*smoothstep(14.,4.,dist);
        vec4 A=texture2D(uA,uv),N=texture2D(uB,uv);
        ${
          ground
            ? `// Break the repeat on open ground with a second, rotated read.
        vec2 uv2=mat2(.8,.6,-.6,.8)*uv*.73+.37; float mixer=smoothstep(.36,.64,vn(p*.31+3.));
        A=mix(A,texture2D(uA,uv2),mixer); vec4 N2=texture2D(uB,uv2);
        N2.xy=mat2(.8,-.6,.6,.8)*(N2.xy-.5)+.5; N=mix(N,N2,mixer);`
            : ""
        }
        vec3 col=A.rgb*A.rgb*uTint; float ro=A.a; vec2 g=(N.xy-.5)*2.; float ht=N.b; float ao=N.a; float me=${metal.toFixed(2)}*(1.-smoothstep(.75,.9,ro));
        col*=.78+.44*vn(p*.22+11.)*(.7+.6*vn(p*1.3));
        float open=openSky(vWP+wn*.06,.22); float spin=h21(gl_FragCoord.xy);
        float vis=skyVis(vWP,wn,spin*.6);
        ${
          ground
            ? ""
            : `// Splash and soot along the foot of walls, streaks under the coping.
        float foot=an.y<.5?exp(-max(vWP.y,0.)*2.4)*(.5+.7*vn(p*vec2(3.,1.2))):0.;
        col*=1.-.42*foot; float run=an.y<.5?smoothstep(.5,.86,vn(vec2(p.x*5.,p.y*.35+4.))):0.; col*=1.-.24*run;`
        }
        vec3 nn=normalize(wn-T*g.x-B*g.y);
        ${paint ? "col=vColor.rgb*(.8+.22*vn(p*.8)+.1*vn(p*vec2(7.,.8))+.08*ht); ro=.45+.25*vn(p*1.1+8.); me=0.; ao=1.; nn=normalize(wn-T*g.x*.35-B*g.y*.35);" : ""}
        // Standing water collects in the low parts of the relief.
        float flatUp=smoothstep(.9,.98,wn.y);
        float pool=0.;
        if(uWet>0.){
          float low=smoothstep(.44,.66,fbm(vWP.xz*.34+5.)+.22*(.55-ht));
          pool=low*flatUp*uWet*(.25+.75*open);
          float damp=uWet*(flatUp*.7*(.3+.7*open)+(1.-flatUp)*.22*open);
          col*=mix(1.,.52,damp); ro=mix(ro,ro*.5,damp);
          vec3 wnn=wn;
          if(uRain>0.&&open>.3&&dist<22.){
            vec2 c=vWP.xz*3.2; vec2 rip=vec2(0.);
            for(int i=0;i<2;i++){ vec2 q=c*(1.+.37*float(i))+float(i)*7.; vec2 id=floor(q); vec2 r=h22(id); vec2 f=fract(q)-.25-.5*r;
              float t=fract(uClock*1.3+h21(id+2.)); float d=length(f); float w=sin(38.*(d-t*.42))*smoothstep(.07,.0,abs(d-t*.42))*(1.-t); rip+=f/max(d,.01)*w; }
            wnn=normalize(wn+vec3(rip.x,0.,rip.y)*.22*uRain);
          }
          nn=normalize(mix(nn,wnn,pool)); ro=mix(ro,.045,pool); col=mix(col,col*.45,pool); ao=mix(ao,1.,pool); me*=1.-pool;
        }
        ${
          kind === "snow" || kind === "leaf"
            ? kind === "snow"
              ? `// Under a roof there is boarding and frost, not a drift.
        float bare=(1.-open)*smoothstep(.25,.6,vn(p*1.4)+.25);
        col=mix(col,vec3(.2,.19,.185)*(.6+.6*ht),bare*.72); ro=mix(ro,.8,bare);
        // Packed tracks show the ice beneath.
        float ice=smoothstep(.6,.74,fbm(vWP.xz*.21+2.))*open; col=mix(col,vec3(.3,.42,.54),ice*.5); ro=mix(ro,.12,ice*.8); nn=normalize(mix(nn,wn,ice*.75));`
              : `float cap=smoothstep(.15,.7,nn.y+.35*(ht-.5))*uSnow*open; col=mix(col,vec3(.78,.84,.92),cap);`
            : `if(uSnow>0.){
          vec4 SA=texture2D(uSA,vWP.xz*.25),SB=texture2D(uSB,vWP.xz*.25);
          float drift=vn(vWP.xz*1.7)*.5+vn(vWP.xz*6.)*.25;
          float lie=smoothstep(.55,.8,wn.y)*open*smoothstep(.0,.35,.62+drift-.3*ht);
          // Rime clings to ledges and to the bottom of walls the wind reaches.
          float up=(1.-smoothstep(.5,.8,an.y))*open;
          float rime=up*(smoothstep(.16,.5,nn.y+.22*ht)*.8+smoothstep(.34+.3*drift,.0,vWP.y)*.95+smoothstep(.66,.9,vn(p*vec2(.9,2.2)))*.22)${paint ? "*.3" : ""};
          float k=clamp(max(lie,rime),0.,1.)*uSnow;
          col=mix(col,SA.rgb*SA.rgb,k); ro=mix(ro,SA.a,k); me*=1.-k; ao=mix(ao,1.,k);
          nn=normalize(mix(nn,normalize(wn-vec3(1,0,0)*(SB.x-.5)*2.*wn.y-vec3(0,0,1)*(SB.y-.5)*2.*wn.y),lie));
        }`
        }
        diffuseColor.rgb=col; gN=nn; gR=ro; gM=me; gA=ao; gO=ao*mix(.5,1.,vis);
        `,
      )
      .replace("#include <color_fragment>", "")
      .replace("#include <roughnessmap_fragment>", "float roughnessFactor=clamp(gR,.04,1.);")
      .replace("#include <metalnessmap_fragment>", "float metalnessFactor=gM;")
      .replace("#include <normal_fragment_maps>", "normal=normalize((viewMatrix*vec4(gN,0.)).xyz);")
      .replace(
        "#include <aomap_fragment>",
        `reflectedLight.indirectDiffuse*=gO; reflectedLight.indirectDiffuse+=diffuseColor.rgb*vec3(.105,.082,.06)*(1.-vis)*ao_(); reflectedLight.indirectSpecular*=gO*mix(.25,1.,vis);
        ${
          kind === "snow"
            ? `// Ice crystals: a few facets per hand-span catch the light.
        vec2 gc=vWP.xz*95.; vec2 gi=floor(gc); float gl=step(.991,h21(gi+floor(V.xz*24.)))*smoothstep(9.,1.,dist);
        reflectedLight.directDiffuse+=gl*(reflectedLight.directDiffuse*5.+reflectedLight.indirectDiffuse*2.);`
            : ""
        }`,
      );
  };
  return m;
}
