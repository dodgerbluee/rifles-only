/** Noise shared by the baker, sky, surfaces and the volumetric pass. */
export const NOISE = /* glsl */ `
float h11(float p){ p=fract(p*.1031); p*=p+33.33; p*=p+p; return fract(p); }
float h21(vec2 p){ vec3 q=fract(p.xyx*.1031); q+=dot(q,q.yzx+33.33); return fract((q.x+q.y)*q.z); }
vec2 h22(vec2 p){ vec3 q=fract(p.xyx*vec3(.1031,.103,.0973)); q+=dot(q,q.yzx+33.33); return fract((q.xx+q.yz)*q.zy); }
float h31(vec3 p){ p=fract(p*.1031); p+=dot(p,p.zyx+31.32); return fract((p.x+p.y)*p.z); }
float vn(vec2 p){ vec2 i=floor(p),f=fract(p); f=f*f*(3.-2.*f);
  return mix(mix(h21(i),h21(i+vec2(1,0)),f.x),mix(h21(i+vec2(0,1)),h21(i+vec2(1,1)),f.x),f.y); }
float vn3(vec3 p){ vec3 i=floor(p),f=fract(p); f=f*f*(3.-2.*f);
  return mix(mix(mix(h31(i),h31(i+vec3(1,0,0)),f.x),mix(h31(i+vec3(0,1,0)),h31(i+vec3(1,1,0)),f.x),f.y),
             mix(mix(h31(i+vec3(0,0,1)),h31(i+vec3(1,0,1)),f.x),mix(h31(i+vec3(0,1,1)),h31(i+vec3(1,1,1)),f.x),f.y),f.z); }
float fbm(vec2 p){ float s=0.,a=.5; for(int i=0;i<5;i++){ s+=a*vn(p); p=mat2(1.6,1.2,-1.2,1.6)*p+7.3; a*=.5; } return s; }
`;

/** Directional sky colour. Needs the uniforms in SKY_UNIFORMS. */
export const SKY = /* glsl */ `
uniform vec3 uSunDir, uSunCol, uZenith, uHorizon, uGlow, uCloud;
uniform float uDisc, uCover, uStars, uAurora, uTime;
vec3 skyBase(vec3 d){
  float h=max(d.y,0.);
  float sd=max(dot(d,uSunDir),0.);
  float az=max(dot(normalize(d.xz+1e-4),normalize(uSunDir.xz+1e-4)),0.);
  vec3 c=mix(uHorizon,uZenith,1.-exp(-h*4.2));
  c+=uGlow*(.62*pow(az,3.)*exp(-h*7.5)+.5*pow(sd,10.)+.7*pow(sd,64.));
  c=mix(c,uHorizon*.5,smoothstep(0.,-.35,d.y));
  return c;
}
`;
