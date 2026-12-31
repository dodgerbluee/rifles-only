import * as THREE from "three";
import { NOISE, SKY } from "./glsl";
import { sunDirection, type Mood } from "./moods";

export function skyUniforms(m: Mood) {
  const v = (c: readonly number[]) => new THREE.Vector3(c[0], c[1], c[2]);
  return {
    uSunDir: { value: v(sunDirection(m)) },
    uSunCol: { value: v(m.sun.color).multiplyScalar(m.sun.power) },
    uZenith: { value: v(m.sky.zenith) },
    uHorizon: { value: v(m.sky.horizon) },
    uGlow: { value: v(m.sky.glow) },
    uCloud: { value: v(m.sky.cloud) },
    uDisc: { value: m.sun.disc },
    uCover: { value: m.sky.cover },
    uStars: { value: m.sky.stars },
    uAurora: { value: m.sky.aurora },
    uTime: { value: 0 },
  };
}

/** HDR sky dome pinned to the far plane. Also rendered once into the reflection probe. */
export function makeSky(m: Mood) {
  const mat = new THREE.ShaderMaterial({
    side: THREE.BackSide,
    depthWrite: false,
    fog: false,
    toneMapped: false,
    uniforms: skyUniforms(m),
    vertexShader: `
      varying vec3 vP;
      void main(){
        vP=position;
        vec4 p=projectionMatrix*mat4(mat3(modelViewMatrix))*vec4(position,1.);
        gl_Position=p.xyww;
      }`,
    fragmentShader: `
      varying vec3 vP;
      ${NOISE}
      ${SKY}
      void main(){
        vec3 d=normalize(vP);
        vec3 c=skyBase(d);
        float h=max(d.y,0.);
        float sd=max(dot(d,uSunDir),0.);
        // Stars, thinned by haze near the ground.
        if(uStars>0.){
          vec2 g=vec2(atan(d.x,d.z)*70.,asin(clamp(d.y,-1.,1.))*110.);
          vec2 id=floor(g); vec2 r=h22(id);
          float s=smoothstep(.12,.0,length(fract(g)-.2-.6*r))*step(.86,h21(id+3.1));
          c+=vec3(.75,.86,1.)*s*uStars*(.4+1.6*r.x)*smoothstep(.06,.4,h);
        }
        if(uAurora>0.&&d.y>.02){
          vec2 p=d.xz/(d.y+.22);
          float t=uTime*.03;
          float band=0.;
          for(int i=0;i<3;i++){
            float fi=float(i);
            float y=p.y*.62+.52*sin(p.x*.8+fi*1.9+t*2.)+.28*vn(vec2(p.x*1.7+t*3.,fi*7.))+fi*.72-.35;
            float rays=.45+.55*vn(vec2(p.x*9.+fi*13.,t*5.));
            band+=exp(-abs(y)*4.4)*rays*(1.-.24*fi);
          }
          vec3 a=mix(vec3(.05,.95,.48),vec3(.4,.18,.9),smoothstep(.25,.78,h));
          c+=a*band*uAurora*.42*smoothstep(.04,.24,h)*smoothstep(1.,.45,h);
        }
        // Two cloud decks; the sun side edges catch the low light.
        vec2 q=d.xz/(h+.12);
        vec2 drift=vec2(uTime*.004,uTime*.002);
        float n=fbm(q*.55+drift)+.35*(fbm(q*1.9-drift*2.)-.5);
        float edge=1.-uCover;
        float cl=smoothstep(edge*.72+.14,edge*.72+.42,n)*smoothstep(.0,.14,h);
        float lit=clamp((n-fbm((q+uSunDir.xz*.42)*.55+drift))*2.2+.35,0.,1.);
        vec3 cc=uCloud*(.55+.5*lit)+uGlow*(.05+.55*pow(sd,5.)+.12*pow(sd,2.))*lit;
        cc=mix(cc,c,.35*smoothstep(.35,0.,h));
        c=mix(c,cc,cl*.92);
        c+=uSunCol*uDisc*(1.-cl*.85)*(smoothstep(.99955,.99975,sd)*9.+.1*pow(sd,900.));
        gl_FragColor=vec4(max(c,0.),1.);
      }`,
  });
  const sky = new THREE.Mesh(new THREE.SphereGeometry(1, 48, 24), mat);
  sky.name = "sky";
  sky.frustumCulled = false;
  sky.renderOrder = -10;
  sky.raycast = () => {};
  return sky;
}
