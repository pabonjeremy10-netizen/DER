/* motor.js — Renderizador WebGL2 propio para grabar los videos de la portada y del acceso.
   Sombreado físico (GGX), sombras suaves, entorno procedural, niebla, reflejo en el piso,
   desenfoque de movimiento y profundidad de campo por acumulación, bloom y tonemapping ACES. */
"use strict";

/* ---------------- Matemáticas (matrices column-major, como WebGL) ---------------- */
const V3 = {
  add: (a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]],
  sub: (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]],
  mul: (a, s) => [a[0] * s, a[1] * s, a[2] * s],
  dot: (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2],
  cross: (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]],
  len: (a) => Math.hypot(a[0], a[1], a[2]),
  norm: (a) => { const l = Math.hypot(a[0], a[1], a[2]) || 1; return [a[0] / l, a[1] / l, a[2] / l]; },
  lerp: (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t]
};
const M4 = {
  ident: () => [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1],
  mul(a, b) { const r = new Array(16); for (let c = 0; c < 4; c++) for (let w = 0; w < 4; w++) { let s = 0; for (let k = 0; k < 4; k++) s += a[k * 4 + w] * b[c * 4 + k]; r[c * 4 + w] = s; } return r; },
  trans: (x, y, z) => [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, x, y, z, 1],
  scale: (s) => [s, 0, 0, 0, 0, s, 0, 0, 0, 0, s, 0, 0, 0, 0, 1],
  rotX: (a) => { const c = Math.cos(a), s = Math.sin(a); return [1, 0, 0, 0, 0, c, s, 0, 0, -s, c, 0, 0, 0, 0, 1]; },
  rotY: (a) => { const c = Math.cos(a), s = Math.sin(a); return [c, 0, -s, 0, 0, 1, 0, 0, s, 0, c, 0, 0, 0, 0, 1]; },
  rotZ: (a) => { const c = Math.cos(a), s = Math.sin(a); return [c, s, 0, 0, -s, c, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1]; },
  /** Rotación alrededor de un punto (eje Z) */
  rotZAt: (a, px, py) => M4.mul(M4.trans(px, py, 0), M4.mul(M4.rotZ(a), M4.trans(-px, -py, 0))),
  persp(fovy, asp, n, f, ox = 0, oy = 0) { const t = 1 / Math.tan(fovy / 2); return [t / asp, 0, 0, 0, 0, t, 0, 0, ox, oy, (f + n) / (n - f), -1, 0, 0, 2 * f * n / (n - f), 0]; },
  ortho(l, r, b, t, n, f) { return [2 / (r - l), 0, 0, 0, 0, 2 / (t - b), 0, 0, 0, 0, -2 / (f - n), 0, -(r + l) / (r - l), -(t + b) / (t - b), -(f + n) / (f - n), 1]; },
  look(e, c, up) {
    const z = V3.norm(V3.sub(e, c)), x = V3.norm(V3.cross(up, z)), y = V3.cross(z, x);
    return [x[0], y[0], z[0], 0, x[1], y[1], z[1], 0, x[2], y[2], z[2], 0, -V3.dot(x, e), -V3.dot(y, e), -V3.dot(z, e), 1];
  },
  apply(m, p) { return [m[0] * p[0] + m[4] * p[1] + m[8] * p[2] + m[12], m[1] * p[0] + m[5] * p[1] + m[9] * p[2] + m[13], m[2] * p[0] + m[6] * p[1] + m[10] * p[2] + m[14]]; },
  invert(m) {
    const a = m, inv = new Array(16);
    inv[0] = a[5] * a[10] * a[15] - a[5] * a[11] * a[14] - a[9] * a[6] * a[15] + a[9] * a[7] * a[14] + a[13] * a[6] * a[11] - a[13] * a[7] * a[10];
    inv[4] = -a[4] * a[10] * a[15] + a[4] * a[11] * a[14] + a[8] * a[6] * a[15] - a[8] * a[7] * a[14] - a[12] * a[6] * a[11] + a[12] * a[7] * a[10];
    inv[8] = a[4] * a[9] * a[15] - a[4] * a[11] * a[13] - a[8] * a[5] * a[15] + a[8] * a[7] * a[13] + a[12] * a[5] * a[11] - a[12] * a[7] * a[9];
    inv[12] = -a[4] * a[9] * a[14] + a[4] * a[10] * a[13] + a[8] * a[5] * a[14] - a[8] * a[6] * a[13] - a[12] * a[5] * a[10] + a[12] * a[6] * a[9];
    inv[1] = -a[1] * a[10] * a[15] + a[1] * a[11] * a[14] + a[9] * a[2] * a[15] - a[9] * a[3] * a[14] - a[13] * a[2] * a[11] + a[13] * a[3] * a[10];
    inv[5] = a[0] * a[10] * a[15] - a[0] * a[11] * a[14] - a[8] * a[2] * a[15] + a[8] * a[3] * a[14] + a[12] * a[2] * a[11] - a[12] * a[3] * a[10];
    inv[9] = -a[0] * a[9] * a[15] + a[0] * a[11] * a[13] + a[8] * a[1] * a[15] - a[8] * a[3] * a[13] - a[12] * a[1] * a[11] + a[12] * a[3] * a[9];
    inv[13] = a[0] * a[9] * a[14] - a[0] * a[10] * a[13] - a[8] * a[1] * a[14] + a[8] * a[2] * a[13] + a[12] * a[1] * a[10] - a[12] * a[2] * a[9];
    inv[2] = a[1] * a[6] * a[15] - a[1] * a[7] * a[14] - a[5] * a[2] * a[15] + a[5] * a[3] * a[14] + a[13] * a[2] * a[7] - a[13] * a[3] * a[6];
    inv[6] = -a[0] * a[6] * a[15] + a[0] * a[7] * a[14] + a[4] * a[2] * a[15] - a[4] * a[3] * a[14] - a[12] * a[2] * a[7] + a[12] * a[3] * a[6];
    inv[10] = a[0] * a[5] * a[15] - a[0] * a[7] * a[13] - a[4] * a[1] * a[15] + a[4] * a[3] * a[13] + a[12] * a[1] * a[7] - a[12] * a[3] * a[5];
    inv[14] = -a[0] * a[5] * a[14] + a[0] * a[6] * a[13] + a[4] * a[1] * a[14] - a[4] * a[2] * a[13] - a[12] * a[1] * a[6] + a[12] * a[2] * a[5];
    inv[3] = -a[1] * a[6] * a[11] + a[1] * a[7] * a[10] + a[5] * a[2] * a[11] - a[5] * a[3] * a[10] - a[9] * a[2] * a[7] + a[9] * a[3] * a[6];
    inv[7] = a[0] * a[6] * a[11] - a[0] * a[7] * a[10] - a[4] * a[2] * a[11] + a[4] * a[3] * a[10] + a[8] * a[2] * a[7] - a[8] * a[3] * a[6];
    inv[11] = -a[0] * a[5] * a[11] + a[0] * a[7] * a[9] + a[4] * a[1] * a[11] - a[4] * a[3] * a[9] - a[8] * a[1] * a[7] + a[8] * a[3] * a[5];
    inv[15] = a[0] * a[5] * a[10] - a[0] * a[6] * a[9] - a[4] * a[1] * a[10] + a[4] * a[2] * a[9] + a[8] * a[1] * a[6] - a[8] * a[2] * a[5];
    let det = a[0] * inv[0] + a[1] * inv[4] + a[2] * inv[8] + a[3] * inv[12]; det = 1 / det;
    return inv.map((v) => v * det);
  }
};
const ease = {
  io: (t) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2),
  out: (t) => 1 - Math.pow(1 - t, 3),
  in: (t) => t * t * t,
  sine: (t) => -(Math.cos(Math.PI * t) - 1) / 2
};
const clamp = (x, a = 0, b = 1) => Math.max(a, Math.min(b, x));
const smooth = (a, b, x) => { const t = clamp((x - a) / (b - a)); return t * t * (3 - 2 * t); };
function rng(seed) { let s = seed >>> 0; return () => { s = (s + 0x6D2B79F5) >>> 0; let t = s; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }

/* ---------------- Shaders ---------------- */
const SH_COMMON = `
uniform int uEnv; uniform float uEnvI; uniform vec3 uSunDir; uniform vec3 uSunCol; uniform float uT;
vec3 envStudio(vec3 d){
  vec3 c = mix(vec3(0.0025,0.0022,0.0026), vec3(0.010,0.006,0.007), smoothstep(-0.3,0.5,d.y));
  // caja de luz cenital
  if (d.y > 0.2) { vec2 q = d.xz / d.y; float b = smoothstep(0.62,0.55,abs(q.x)) * smoothstep(0.34,0.28,abs(q.y)); c += vec3(2.6,2.55,2.5) * b; }
  // tiras verticales de luz (blanca, blanca y roja)
  float az = atan(d.z, d.x);
  float h = smoothstep(-0.25,-0.1,d.y) * smoothstep(0.75,0.55,d.y);
  c += vec3(2.2) * h * smoothstep(0.045,0.02,abs(az - 2.45));
  c += vec3(1.4) * h * smoothstep(0.04,0.015,abs(az + 0.55));
  c += vec3(3.0,0.35,0.3) * h * smoothstep(0.06,0.02,abs(az + 2.35));
  c += vec3(2.5,0.3,0.25) * smoothstep(0.02,0.0,abs(d.y + 0.02)) * 0.25;
  return c;
}
vec3 envDusk(vec3 d){
  float y = d.y;
  vec3 sd = normalize(uSunDir);
  float sa = max(dot(normalize(vec3(d.x,0.,d.z)+1e-5), normalize(vec3(sd.x,0.,sd.z)+1e-5)), 0.);
  vec3 hor = mix(vec3(0.34,0.36,0.46), vec3(1.3,0.58,0.27), pow(sa, 2.5));
  vec3 zen = vec3(0.05,0.09,0.21);
  vec3 sky = mix(hor, zen, pow(smoothstep(0.0,0.55,y), 0.7));
  float sun = max(dot(d, sd), 0.);
  sky += vec3(1.0,0.55,0.25) * (pow(sun, 12.0)*0.9 + pow(sun, 900.0)*40.0);
  vec3 gnd = mix(vec3(0.05,0.045,0.04), vec3(0.016,0.02,0.016), smoothstep(0.0,-0.3,y));
  return mix(gnd, sky, smoothstep(-0.02,0.015,y));
}
vec3 env(vec3 d){ return uEnv == 0 ? envStudio(d) : envDusk(d); }
float hashC(vec2 p){ return fract(sin(dot(p, vec2(127.1,311.7)))*43758.5453); }
float nC(vec2 p){ vec2 i=floor(p), f=fract(p); f=f*f*(3.-2.*f); return mix(mix(hashC(i),hashC(i+vec2(1,0)),f.x), mix(hashC(i+vec2(0,1)),hashC(i+vec2(1,1)),f.x), f.y); }
float fbmC(vec2 p){ float a=0.5, s=0.; for(int i=0;i<5;i++){ s+=a*nC(p); p=p*2.03+vec2(1.7,9.2); a*=0.5; } return s; }
vec3 envCielo(vec3 d){
  vec3 c = env(d);
  if (uEnv == 1 && d.y > 0.0) {
    vec2 uv = d.xz/(d.y+0.08)*0.9 + vec2(0.3, 0.1);
    float n = fbmC(uv*1.3);
    float cov = smoothstep(0.44, 0.72, n) * smoothstep(0.0, 0.06, d.y);
    vec3 sd = normalize(uSunDir);
    float lado = pow(max(dot(normalize(d), sd), 0.), 4.);
    vec3 nube = mix(vec3(0.20,0.18,0.24), vec3(1.25,0.62,0.36), clamp(lado*1.4 + (n-0.6)*0.8, 0., 1.));
    c = mix(c, nube, cov*0.85);
  }
  return c;
}
float hash12(vec2 p){ vec3 p3 = fract(vec3(p.xyx) * .1031); p3 += dot(p3, p3.yzx + 33.33); return fract((p3.x + p3.y) * p3.z); }
`;

const VS_MAIN = `#version 300 es
in vec3 aP; in vec3 aN; in vec3 aC; in vec2 aUV;
uniform mat4 uVP; uniform mat4 uM; uniform float uMirror;
out vec3 vW; out vec3 vN; out vec3 vC; out vec2 vUV;
void main(){
  vec4 w = uM * vec4(aP,1.);
  vec3 n = mat3(uM) * aN;
  if (uMirror > 0.5) { w.y = -w.y; n.y = -n.y; }
  vW = w.xyz; vN = n; vC = aC; vUV = aUV;
  gl_Position = uVP * w;
}`;

const FS_MAIN = `#version 300 es
precision highp float; precision highp sampler2DShadow;
in vec3 vW; in vec3 vN; in vec3 vC; in vec2 vUV;
uniform vec3 uCam;
uniform vec3 uBase; uniform float uMetal; uniform float uRough; uniform float uAlpha; uniform float uCoat; uniform vec3 uEmis; uniform int uMode; uniform float uGhost;
uniform sampler2DShadow uShadow; uniform mat4 uLVP; uniform float uShadowOn; uniform float uTexel;
uniform int uNL; uniform vec3 uLP[8]; uniform vec3 uLC[8]; uniform vec3 uLD[8]; uniform vec2 uLCone[8]; uniform float uLR[8];
uniform vec3 uFogC; uniform float uFogD; uniform float uFogH; uniform float uMirror; uniform float uFloorR;
uniform vec3 uAmbTop; uniform vec3 uAmbBot;
${SH_COMMON}
out vec4 o;
const float PI = 3.14159265;
float D_GGX(float NoH, float a){ float a2=a*a; float d=NoH*NoH*(a2-1.)+1.; return a2/(PI*d*d); }
float V_SmithGGX(float NoV, float NoL, float a){ float a2=a*a; float gv=NoL*sqrt(NoV*NoV*(1.-a2)+a2); float gl=NoV*sqrt(NoL*NoL*(1.-a2)+a2); return 0.5/max(gv+gl,1e-5); }
vec3 F_Schlick(float u, vec3 f0){ return f0 + (1.-f0)*pow(1.-u,5.); }
vec3 brdf(vec3 N, vec3 V, vec3 L, vec3 diffC, vec3 F0, float a){
  vec3 H = normalize(V+L); float NoL = max(dot(N,L),0.); if (NoL<=0.) return vec3(0);
  float NoV = max(dot(N,V),1e-3), NoH = max(dot(N,H),0.), VoH = max(dot(V,H),0.);
  vec3 F = F_Schlick(VoH,F0);
  vec3 spec = D_GGX(NoH,a)*V_SmithGGX(NoV,NoL,a)*F;
  return (diffC*(1.-F)/PI + spec) * NoL;
}
const vec2 PD[16] = vec2[](vec2(-0.94201624,-0.39906216),vec2(0.94558609,-0.76890725),vec2(-0.09418410,-0.92938870),vec2(0.34495938,0.29387760),
 vec2(-0.91588581,0.45771432),vec2(-0.81544232,-0.87912464),vec2(-0.38277543,0.27676845),vec2(0.97484398,0.75648379),
 vec2(0.44323325,-0.97511554),vec2(0.53742981,-0.47373420),vec2(-0.26496911,-0.41893023),vec2(0.79197514,0.19090188),
 vec2(-0.24188840,0.99706507),vec2(-0.81409955,0.91437590),vec2(0.19984126,0.78641367),vec2(0.14383161,-0.14100790));
float shadowAt(vec3 p, vec3 N){
  if (uShadowOn < 0.5) return 1.;
  vec4 q = uLVP * vec4(p + N*0.006, 1.); vec3 s = q.xyz/q.w*0.5+0.5;
  if (s.x<0.||s.y<0.||s.x>1.||s.y>1.||s.z>1.) return 1.;
  float r = hash12(gl_FragCoord.xy + uT*37.)*6.283; mat2 R = mat2(cos(r),sin(r),-sin(r),cos(r));
  float acc = 0.;
  for (int i=0;i<16;i++) acc += texture(uShadow, vec3(s.xy + R*PD[i]*uTexel*2.2, s.z-0.0012));
  return acc/16.;
}
vec3 envSpec(vec3 R, float rough){
  if (rough < 0.08 || rough > 0.72) return env(normalize(R + vec3(0., rough*0.6, 0.)));
  vec3 up = abs(R.y)<0.99 ? vec3(0,1,0) : vec3(1,0,0);
  vec3 T = normalize(cross(up,R)), B = cross(R,T);
  float rot = hash12(gl_FragCoord.xy*1.37 + uT*13.)*6.283; float spread = rough*rough*1.25;
  vec3 acc = vec3(0);
  for (int i=0;i<10;i++){
    float fi = float(i)+0.5; float r = sqrt(fi/10.)*spread; float a = fi*2.39996 + rot;
    acc += env(normalize(R + (T*cos(a)+B*sin(a))*r));
  }
  return acc/10.;
}
// textura procedural de asfalto
float vnoise(vec2 p){ vec2 i=floor(p), f=fract(p); f=f*f*(3.-2.*f);
  return mix(mix(hash12(i),hash12(i+vec2(1,0)),f.x), mix(hash12(i+vec2(0,1)),hash12(i+vec2(1,1)),f.x), f.y); }
void main(){
  vec3 N = normalize(vN); if (!gl_FrontFacing) N = -N;
  vec3 V = normalize(uCam - vW);
  vec3 base = uBase * vC; float rough = uRough, metal = uMetal, alpha = uAlpha; vec3 emis = uEmis;
  if (uMode == 1) { // carretera: u en [0,1] a lo ancho, v = metros a lo largo
    float n = vnoise(vW.xz*7.)*0.5 + vnoise(vW.xz*31.)*0.35 + vnoise(vW.xz*1.3)*0.3;
    base = vec3(0.085,0.085,0.09) * (0.75 + 0.45*n);
    rough = 0.9 - 0.12*n;
    float u = vUV.x, v = vUV.y;
    float edge = step(abs(u-0.045),0.012) + step(abs(u-0.955),0.012);
    float dash = step(abs(u-0.5),0.009) * step(fract(v/9.),0.45);
    float paint = clamp(edge+dash,0.,1.) * (0.75+0.25*vnoise(vW.xz*20.));
    base = mix(base, vec3(0.78,0.76,0.70), paint); rough = mix(rough, 0.62, paint);
    float wear = smoothstep(0.12,0.0,abs(u-0.3)) + smoothstep(0.12,0.0,abs(u-0.7));
    base *= 1.0 - 0.18*wear;
  } else if (uMode == 3) { // pasto / tierra
    float n = vnoise(vW.xz*0.35)*0.6 + vnoise(vW.xz*3.)*0.4;
    base = mix(vec3(0.045,0.06,0.025), vec3(0.08,0.075,0.035), n) * vC;
    rough = 0.95;
  }
  float a = max(rough,0.045); a = a*a;
  vec3 F0 = mix(vec3(0.04), base, metal), diffC = base*(1.-metal);
  float NoV = max(dot(N,V),1e-3);
  vec3 col = vec3(0);
  float sh = shadowAt(vW, N);
  col += brdf(N,V,normalize(uSunDir),diffC,F0,a) * uSunCol * sh;
  for (int i=0;i<8;i++){
    if (i>=uNL) break;
    vec3 Lv = uLP[i]-vW; float d = length(Lv); vec3 L = Lv/d;
    float att = 1./(1.+d*d); att *= pow(clamp(1.-pow(d/uLR[i],4.),0.,1.),2.);
    if (uLCone[i].x > -1.5) att *= smoothstep(uLCone[i].y, uLCone[i].x, dot(-L, uLD[i]));
    col += brdf(N,V,L,diffC,F0,a) * uLC[i] * att;
  }
  vec3 Fr = F0 + (max(vec3(1.-rough),F0)-F0)*pow(1.-NoV,5.);
  vec3 R = reflect(-V,N);
  float hemi = N.y*0.5+0.5;
  float occ = mix(0.55, 1.0, sh);
  col += diffC * mix(uAmbBot, uAmbTop, hemi) * uEnvI * occ;
  col += Fr * envSpec(R, rough) * uEnvI * mix(0.35,1.,sh) * (1.-0.5*rough);
  if (uCoat > 0.) { float fc = 0.04 + 0.96*pow(1.-NoV,5.); col = col*(1.-fc*uCoat) + env(R)*fc*uCoat*uEnvI; }
  col += emis;
  if (uGhost > 0.) { // rayos X: bordes rojizos, centro transparente
    float rim = pow(1.-NoV, 2.2);
    vec3 g = vec3(1.0,0.26,0.2)*rim*0.75 + vec3(0.6,0.65,0.7)*rim*rim*0.35;
    col = mix(col, g, uGhost);
    alpha = mix(alpha, 0.03 + 0.5*rim*rim, uGhost);
  }
  if (uMirror > 0.5) col *= exp(vW.y*5.0) * 0.55;
  if (uMode == 2) { // piso de estudio: deja ver el reflejo
    float fr = 0.18 + 0.62*pow(1.-NoV,4.);
    alpha = 1. - fr*uFloorR;
  }
  float dist = length(vW-uCam);
  float fog = 1. - exp(-pow(dist*uFogD, 1.6)) ;
  fog *= exp(-max(vW.y,0.)*uFogH);
  col = mix(col, uFogC, clamp(fog,0.,1.));
  if (uMode == 1 || uMode == 3 || uMode == 4) alpha = 1.;
  o = vec4(max(col,0.), alpha);
}`;

const VS_DEPTH = `#version 300 es
in vec3 aP; uniform mat4 uVP; uniform mat4 uM; void main(){ gl_Position = uVP*uM*vec4(aP,1.); }`;
const FS_DEPTH = `#version 300 es
precision mediump float; out vec4 o; void main(){ o = vec4(1); }`;

const VS_QUAD = `#version 300 es
in vec2 aP; out vec2 vUV; void main(){ vUV = aP*0.5+0.5; gl_Position = vec4(aP,0.,1.); }`;
const FS_BG = `#version 300 es
precision highp float; in vec2 vUV; uniform mat4 uInvVP; uniform vec3 uFogC; uniform float uBgFog; ${SH_COMMON}
out vec4 o;
void main(){
  vec4 a = uInvVP*vec4(vUV*2.-1., 1., 1.); vec3 d = normalize(a.xyz/a.w);
  vec4 b = uInvVP*vec4(vUV*2.-1., -1., 1.); d = normalize(a.xyz/a.w - b.xyz/b.w);
  vec3 c = envCielo(d) * uEnvI;
  if (uEnv == 0) c = mix(vec3(0.0035,0.003,0.0035), vec3(0.016,0.007,0.008), smoothstep(-0.1,0.6,d.y)*smoothstep(1.0,0.2,d.y));
  c = mix(c, uFogC, uBgFog*smoothstep(0.25,-0.05,d.y));
  o = vec4(c,1.);
}`;
const FS_COPY = `#version 300 es
precision highp float; in vec2 vUV; uniform sampler2D uTex; uniform float uK; out vec4 o; void main(){ o = texture(uTex,vUV)*uK; }`;
const FS_BRIGHT = `#version 300 es
precision highp float; in vec2 vUV; uniform sampler2D uTex; uniform float uTh; uniform vec2 uPx; out vec4 o;
void main(){ vec3 c = vec3(0); for(int i=-1;i<=1;i++) for(int j=-1;j<=1;j++) c += texture(uTex, vUV+vec2(i,j)*uPx).rgb; c/=9.;
  float l = max(c.r,max(c.g,c.b)); float k = max(l-uTh,0.)/max(l,1e-4); o = vec4(min(c*k, vec3(60.)),1.); }`;
const FS_DOWN = `#version 300 es
precision highp float; in vec2 vUV; uniform sampler2D uTex; uniform vec2 uPx; out vec4 o;
void main(){ vec3 c = texture(uTex,vUV).rgb*0.25;
  c += (texture(uTex,vUV+uPx*vec2(-1,-1)).rgb+texture(uTex,vUV+uPx*vec2(1,-1)).rgb+texture(uTex,vUV+uPx*vec2(-1,1)).rgb+texture(uTex,vUV+uPx*vec2(1,1)).rgb)*0.125;
  c += (texture(uTex,vUV+uPx*vec2(-2,0)).rgb+texture(uTex,vUV+uPx*vec2(2,0)).rgb+texture(uTex,vUV+uPx*vec2(0,-2)).rgb+texture(uTex,vUV+uPx*vec2(0,2)).rgb)*0.0625;
  o = vec4(c,1.); }`;
const FS_UP = `#version 300 es
precision highp float; in vec2 vUV; uniform sampler2D uTex; uniform vec2 uPx; out vec4 o;
void main(){ vec3 c = vec3(0);
  c += texture(uTex,vUV+uPx*vec2(-1,-1)).rgb + texture(uTex,vUV+uPx*vec2(1,-1)).rgb + texture(uTex,vUV+uPx*vec2(-1,1)).rgb + texture(uTex,vUV+uPx*vec2(1,1)).rgb;
  c += (texture(uTex,vUV+uPx*vec2(-1,0)).rgb + texture(uTex,vUV+uPx*vec2(1,0)).rgb + texture(uTex,vUV+uPx*vec2(0,-1)).rgb + texture(uTex,vUV+uPx*vec2(0,1)).rgb)*2.;
  c += texture(uTex,vUV).rgb*4.;
  o = vec4(c/16.,1.); }`;
const FS_FINAL = `#version 300 es
precision highp float; in vec2 vUV; uniform sampler2D uTex; uniform sampler2D uBloom; uniform float uBloomK; uniform float uExp; uniform float uVig; uniform float uGrain; uniform float uFade; uniform float uSeed; uniform vec3 uTint;
out vec4 o;
float h(vec2 p){ vec3 p3 = fract(vec3(p.xyx) * .1031); p3 += dot(p3, p3.yzx + 33.33); return fract((p3.x + p3.y) * p3.z); }
vec3 aces(vec3 x){ return clamp((x*(2.51*x+0.03))/(x*(2.43*x+0.59)+0.14),0.,1.); }
void main(){
  vec3 c = texture(uTex,vUV).rgb + texture(uBloom,vUV).rgb*uBloomK;
  c *= uExp * uTint;
  vec2 q = vUV-0.5; float v = 1. - uVig*dot(q*vec2(1.15,1.0),q*vec2(1.15,1.0))*1.9;
  c *= clamp(v,0.,1.);
  c = aces(c);
  c = pow(c, vec3(1./2.2));
  c += (h(gl_FragCoord.xy + uSeed*91.7) - 0.5) * uGrain;
  c *= 1. - uFade;
  o = vec4(c,1.);
}`;

/* ---------------- Motor ---------------- */
function crearMotor(canvas, W, H, opciones = {}) {
  const gl = canvas.getContext("webgl2", { antialias: false, preserveDrawingBuffer: true, alpha: false, depth: false, stencil: false });
  if (!gl) throw new Error("Sin WebGL2");
  gl.getExtension("EXT_color_buffer_float"); gl.getExtension("OES_texture_float_linear");
  canvas.width = W; canvas.height = H;
  const MSAA = opciones.msaa == null ? 4 : opciones.msaa;

  function prog(vs, fs, attrs) {
    const mk = (t, s) => { const x = gl.createShader(t); gl.shaderSource(x, s); gl.compileShader(x); if (!gl.getShaderParameter(x, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(x) + "\n" + s.split("\n").map((l, i) => i + 1 + ": " + l).join("\n").slice(0, 3000)); return x; };
    const p = gl.createProgram(); gl.attachShader(p, mk(gl.VERTEX_SHADER, vs)); gl.attachShader(p, mk(gl.FRAGMENT_SHADER, fs));
    (attrs || ["aP", "aN", "aC", "aUV"]).forEach((a, i) => gl.bindAttribLocation(p, i, a));
    gl.linkProgram(p); if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(p));
    const u = {}; const n = gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS);
    for (let i = 0; i < n; i++) { const inf = gl.getActiveUniform(p, i); const nm = inf.name.replace(/\[0\]$/, ""); u[nm] = gl.getUniformLocation(p, inf.name); }
    return { p, u };
  }
  const P = {
    main: prog(VS_MAIN, FS_MAIN), depth: prog(VS_DEPTH, FS_DEPTH, ["aP"]),
    bg: prog(VS_QUAD, FS_BG, ["aP"]), copy: prog(VS_QUAD, FS_COPY, ["aP"]), bright: prog(VS_QUAD, FS_BRIGHT, ["aP"]),
    down: prog(VS_QUAD, FS_DOWN, ["aP"]), up: prog(VS_QUAD, FS_UP, ["aP"]), fin: prog(VS_QUAD, FS_FINAL, ["aP"])
  };
  const quad = gl.createVertexArray(); gl.bindVertexArray(quad);
  { const b = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, b); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW); gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0); }
  gl.bindVertexArray(null);

  function tex(w, h, fmt = gl.RGBA16F, filt = gl.LINEAR) {
    const t = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, t);
    gl.texStorage2D(gl.TEXTURE_2D, 1, fmt, w, h);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, filt); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, filt);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    return t;
  }
  function fboTex(t) { const f = gl.createFramebuffer(); gl.bindFramebuffer(gl.FRAMEBUFFER, f); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, t, 0); return f; }

  // Escena HDR (MSAA) → resuelta → acumulación
  const msFbo = gl.createFramebuffer(); gl.bindFramebuffer(gl.FRAMEBUFFER, msFbo);
  const rbC = gl.createRenderbuffer(); gl.bindRenderbuffer(gl.RENDERBUFFER, rbC);
  if (MSAA > 1) gl.renderbufferStorageMultisample(gl.RENDERBUFFER, MSAA, gl.RGBA16F, W, H); else gl.renderbufferStorage(gl.RENDERBUFFER, gl.RGBA16F, W, H);
  gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.RENDERBUFFER, rbC);
  const rbD = gl.createRenderbuffer(); gl.bindRenderbuffer(gl.RENDERBUFFER, rbD);
  if (MSAA > 1) gl.renderbufferStorageMultisample(gl.RENDERBUFFER, MSAA, gl.DEPTH_COMPONENT24, W, H); else gl.renderbufferStorage(gl.RENDERBUFFER, gl.DEPTH_COMPONENT24, W, H);
  gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.RENDERBUFFER, rbD);
  const resT = tex(W, H), resF = fboTex(resT);
  const accT = tex(W, H), accF = fboTex(accT);
  // bloom
  const niveles = []; { let w = W >> 1, h = H >> 1; for (let i = 0; i < 6; i++) { const t = tex(Math.max(w, 1), Math.max(h, 1)); niveles.push({ t, f: fboTex(t), w: Math.max(w, 1), h: Math.max(h, 1) }); w >>= 1; h >>= 1; } }
  // sombras
  const SM = opciones.shadowSize || 2048;
  const shT = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, shT);
  gl.texStorage2D(gl.TEXTURE_2D, 1, gl.DEPTH_COMPONENT24, SM, SM);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_COMPARE_MODE, gl.COMPARE_REF_TO_TEXTURE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_COMPARE_FUNC, gl.LEQUAL);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
  const shF = gl.createFramebuffer(); gl.bindFramebuffer(gl.FRAMEBUFFER, shF); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.TEXTURE_2D, shT, 0);
  gl.drawBuffers([gl.NONE]); gl.readBuffer(gl.NONE);
  gl.bindFramebuffer(gl.FRAMEBUFFER, null);

  const meshes = [];
  /** Agrega una malla. g = {pos: Float32Array, nor, idx, col?, uv?}; mat = {color, metal, rough, alpha, coat, emis, mode} */
  function malla(g, mat, nombre) {
    const va = gl.createVertexArray(); gl.bindVertexArray(va);
    const buf = (data, loc, n) => { const b = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, b); gl.bufferData(gl.ARRAY_BUFFER, data, gl.STATIC_DRAW); gl.enableVertexAttribArray(loc); gl.vertexAttribPointer(loc, n, gl.FLOAT, false, 0, 0); return b; };
    buf(g.pos, 0, 3); buf(g.nor, 1, 3);
    if (g.col) buf(g.col, 2, 3);
    if (g.uv) buf(g.uv, 3, 2);
    const eb = gl.createBuffer(); gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, eb); gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, g.idx, gl.STATIC_DRAW);
    gl.bindVertexArray(null);
    let mn = [1e9, 1e9, 1e9], mx = [-1e9, -1e9, -1e9];
    for (let i = 0; i < g.pos.length; i += 3) for (let k = 0; k < 3; k++) { mn[k] = Math.min(mn[k], g.pos[i + k]); mx[k] = Math.max(mx[k], g.pos[i + k]); }
    const m = {
      nombre: nombre || "", va, n: g.idx.length, tipo: g.idx instanceof Uint32Array ? gl.UNSIGNED_INT : gl.UNSIGNED_SHORT,
      tieneCol: !!g.col, tieneUV: !!g.uv, min: mn, max: mx, centro: V3.mul(V3.add(mn, mx), 0.5),
      mat: Object.assign({ color: [1, 1, 1], metal: 0, rough: 0.5, alpha: 1, coat: 0, emis: [0, 0, 0], mode: 0, ghost: 0 }, mat),
      model: M4.ident(), visible: true, sombra: true, espejo: true, capa: "bike"
    };
    meshes.push(m); return m;
  }

  function dibujar(pr, m, mirror) {
    const u = pr.u;
    gl.uniformMatrix4fv(u.uM, false, m.model);
    if (pr === P.main) {
      const t = m.mat;
      gl.uniform3fv(u.uBase, t.color); gl.uniform1f(u.uMetal, t.metal); gl.uniform1f(u.uRough, t.rough); gl.uniform1f(u.uAlpha, t.alpha);
      gl.uniform1f(u.uCoat, t.coat); gl.uniform3fv(u.uEmis, t.emis); gl.uniform1i(u.uMode, t.mode); gl.uniform1f(u.uGhost, t.ghost || 0);
      gl.uniform1f(u.uMirror, mirror ? 1 : 0);
    }
    gl.bindVertexArray(m.va);
    if (!m.tieneCol) gl.vertexAttrib3f(2, 1, 1, 1);
    if (!m.tieneUV) gl.vertexAttrib2f(3, 0, 0);
    gl.drawElements(gl.TRIANGLES, m.n, m.tipo, 0);
  }

  function pasarQuad(pr, destF, w, h) { gl.bindFramebuffer(gl.FRAMEBUFFER, destF); gl.viewport(0, 0, w, h); gl.disable(gl.DEPTH_TEST); gl.depthMask(false); gl.useProgram(pr.p); gl.bindVertexArray(quad); }
  function bindTex(pr, nombre, t, unidad) { gl.activeTexture(gl.TEXTURE0 + unidad); gl.bindTexture(gl.TEXTURE_2D, t); gl.uniform1i(pr.u[nombre], unidad); }

  /** Renderiza una sub-imagen HDR a la textura resuelta. s = estado de escena */
  function subImagen(s) {
    const cam = s.cam, asp = W / H;
    const view = M4.look(cam.eye, cam.target, cam.up || [0, 1, 0]);
    const jx = (cam.jitter ? cam.jitter[0] : 0) * 2 / W, jy = (cam.jitter ? cam.jitter[1] : 0) * 2 / H;
    const proj = M4.persp(cam.fov * Math.PI / 180, asp, cam.near || 0.05, cam.far || 600, (cam.shift ? cam.shift[0] : 0) + jx, (cam.shift ? cam.shift[1] : 0) + jy);
    const vp = M4.mul(proj, view);
    const sun = s.sun;
    // --- sombras
    let lvp = null;
    if (sun.sombra) {
      const c = sun.sombra.centro, r = sun.sombra.radio, d = V3.norm(sun.dir);
      const eye = V3.add(c, V3.mul(d, r * 3));
      const lv = M4.look(eye, c, Math.abs(d[1]) > 0.95 ? [1, 0, 0] : [0, 1, 0]);
      lvp = M4.mul(M4.ortho(-r, r, -r, r, 0.1, r * 6), lv);
      gl.bindFramebuffer(gl.FRAMEBUFFER, shF); gl.viewport(0, 0, SM, SM);
      gl.enable(gl.DEPTH_TEST); gl.depthMask(true); gl.clear(gl.DEPTH_BUFFER_BIT); gl.disable(gl.BLEND); gl.disable(gl.CULL_FACE);
      gl.enable(gl.POLYGON_OFFSET_FILL); gl.polygonOffset(1.5, 2.0);
      gl.useProgram(P.depth.p); gl.uniformMatrix4fv(P.depth.u.uVP, false, lvp);
      for (const m of meshes) if (m.visible && m.sombra && m.mat.alpha > 0.5 && !m.mat.ghost) dibujar(P.depth, m);
      gl.disable(gl.POLYGON_OFFSET_FILL);
    }
    // --- fondo
    gl.bindFramebuffer(gl.FRAMEBUFFER, msFbo); gl.viewport(0, 0, W, H);
    gl.disable(gl.DEPTH_TEST); gl.depthMask(true); gl.clearColor(0, 0, 0, 1); gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT); gl.depthMask(false);
    gl.useProgram(P.bg.p);
    gl.uniformMatrix4fv(P.bg.u.uInvVP, false, M4.invert(vp));
    comunes(P.bg, s);
    gl.uniform3fv(P.bg.u.uFogC, s.fog.color); gl.uniform1f(P.bg.u.uBgFog, s.fog.fondo || 0);
    gl.bindVertexArray(quad); gl.drawArrays(gl.TRIANGLES, 0, 3);
    // --- geometría
    const pr = P.main; gl.useProgram(pr.p);
    gl.uniformMatrix4fv(pr.u.uVP, false, vp); gl.uniform3fv(pr.u.uCam, cam.eye);
    comunes(pr, s);
    gl.uniform1f(pr.u.uShadowOn, lvp ? 1 : 0); if (lvp) gl.uniformMatrix4fv(pr.u.uLVP, false, lvp);
    gl.uniform1f(pr.u.uTexel, 1 / SM);
    gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, shT); gl.uniform1i(pr.u.uShadow, 0);
    const L = s.luces || []; gl.uniform1i(pr.u.uNL, L.length);
    if (L.length) {
      const lp = [], lc = [], ld = [], lco = [], lr = [];
      L.forEach((l) => { lp.push(...l.pos); lc.push(...V3.mul(l.color, l.i)); ld.push(...V3.norm(l.dir || [0, -1, 0])); lco.push(l.cono ? Math.cos(l.cono[0]) : -2, l.cono ? Math.cos(l.cono[1]) : -2); lr.push(l.alcance || 30); });
      gl.uniform3fv(pr.u.uLP, lp); gl.uniform3fv(pr.u.uLC, lc); gl.uniform3fv(pr.u.uLD, ld); gl.uniform2fv(pr.u.uLCone, lco); gl.uniform1fv(pr.u.uLR, lr);
    }
    gl.uniform3fv(pr.u.uFogC, s.fog.color); gl.uniform1f(pr.u.uFogD, s.fog.dens); gl.uniform1f(pr.u.uFogH, s.fog.altura || 0);
    gl.uniform3fv(pr.u.uAmbTop, s.amb.arriba); gl.uniform3fv(pr.u.uAmbBot, s.amb.abajo);
    gl.uniform1f(pr.u.uFloorR, s.pisoReflejo || 0);
    gl.enable(gl.DEPTH_TEST); gl.depthMask(true); gl.disable(gl.CULL_FACE);
    const opacas = meshes.filter((m) => m.visible && m.mat.alpha >= 1 && !m.mat.ghost && m.mat.mode !== 2);
    // reflejo en el piso (estudio): la moto reflejada, luego el piso semitransparente encima
    if (s.pisoReflejo) {
      gl.disable(gl.BLEND); gl.depthMask(true);
      for (const m of opacas) if (m.espejo) dibujar(pr, m, true);
      gl.enable(gl.BLEND); gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);
      gl.depthMask(false);
      for (const m of meshes) if (m.visible && m.mat.mode === 2) dibujar(pr, m);
      gl.depthMask(true); gl.clear(gl.DEPTH_BUFFER_BIT);
      // depth del piso para que lo de arriba no se mezcle con el reflejo
      gl.colorMask(false, false, false, false); for (const m of meshes) if (m.visible && m.mat.mode === 2) dibujar(pr, m); gl.colorMask(true, true, true, true);
      gl.disable(gl.BLEND);
    } else {
      for (const m of meshes) if (m.visible && m.mat.mode === 2) dibujar(pr, m);
    }
    gl.disable(gl.BLEND); gl.depthMask(true);
    opacas.map((m) => ({ m, d: m.lejos ? 1e6 + m.lejos : V3.len(V3.sub(M4.apply(m.model, m.centro), cam.eye)) })).sort((a, b) => a.d - b.d).forEach(({ m }) => dibujar(pr, m));
    // transparentes (vidrios y rayos X), de atrás hacia adelante
    const trans = meshes.filter((m) => m.visible && (m.mat.alpha < 1 || m.mat.ghost) && m.mat.mode !== 2)
      .map((m) => ({ m, d: V3.len(V3.sub(M4.apply(m.model, m.centro), cam.eye)) })).sort((a, b) => b.d - a.d);
    gl.enable(gl.BLEND); gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA); gl.depthMask(false);
    for (const { m } of trans) dibujar(pr, m);
    gl.depthMask(true); gl.disable(gl.BLEND);
    // resolver MSAA
    gl.bindFramebuffer(gl.READ_FRAMEBUFFER, msFbo); gl.bindFramebuffer(gl.DRAW_FRAMEBUFFER, resF);
    gl.blitFramebuffer(0, 0, W, H, 0, 0, W, H, gl.COLOR_BUFFER_BIT, gl.NEAREST);
    gl.bindFramebuffer(gl.READ_FRAMEBUFFER, null); gl.bindFramebuffer(gl.DRAW_FRAMEBUFFER, null);
  }
  function comunes(pr, s) {
    const u = pr.u;
    if (u.uEnv) gl.uniform1i(u.uEnv, s.env.modo);
    if (u.uEnvI) gl.uniform1f(u.uEnvI, s.env.i);
    if (u.uSunDir) gl.uniform3fv(u.uSunDir, V3.norm(s.sun.dir));
    if (u.uSunCol) gl.uniform3fv(u.uSunCol, V3.mul(s.sun.color, s.sun.i));
    if (u.uT) gl.uniform1f(u.uT, s.semilla || 0);
  }

  /** Cuadro final: acumula K sub-imágenes (desenfoque de movimiento / profundidad de campo) y aplica el revelado. */
  function cuadro(K, estadoDe, post) {
    gl.bindFramebuffer(gl.FRAMEBUFFER, accF); gl.viewport(0, 0, W, H); gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT);
    for (let i = 0; i < K; i++) {
      const s = estadoDe(i, K);
      subImagen(s);
      gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE);
      pasarQuad(P.copy, accF, W, H); bindTex(P.copy, "uTex", resT, 0); gl.uniform1f(P.copy.u.uK, 1 / K);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
      gl.disable(gl.BLEND);
    }
    // bloom
    gl.useProgram(P.bright.p); pasarQuad(P.bright, niveles[0].f, niveles[0].w, niveles[0].h);
    bindTex(P.bright, "uTex", accT, 0); gl.uniform1f(P.bright.u.uTh, post.umbral == null ? 1.0 : post.umbral); gl.uniform2f(P.bright.u.uPx, 1 / W, 1 / H);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
    for (let i = 1; i < niveles.length; i++) {
      gl.useProgram(P.down.p); pasarQuad(P.down, niveles[i].f, niveles[i].w, niveles[i].h);
      bindTex(P.down, "uTex", niveles[i - 1].t, 0); gl.uniform2f(P.down.u.uPx, 1 / niveles[i - 1].w, 1 / niveles[i - 1].h); gl.drawArrays(gl.TRIANGLES, 0, 3);
    }
    gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE);
    for (let i = niveles.length - 1; i > 0; i--) {
      gl.useProgram(P.up.p); pasarQuad(P.up, niveles[i - 1].f, niveles[i - 1].w, niveles[i - 1].h);
      bindTex(P.up, "uTex", niveles[i].t, 0); gl.uniform2f(P.up.u.uPx, 1 / niveles[i].w, 1 / niveles[i].h); gl.drawArrays(gl.TRIANGLES, 0, 3);
    }
    gl.disable(gl.BLEND);
    // revelado final
    gl.useProgram(P.fin.p); pasarQuad(P.fin, null, W, H);
    bindTex(P.fin, "uTex", accT, 0); bindTex(P.fin, "uBloom", niveles[0].t, 1);
    const u = P.fin.u;
    gl.uniform1f(u.uBloomK, post.bloom == null ? 0.25 : post.bloom); gl.uniform1f(u.uExp, post.exposicion || 1);
    gl.uniform1f(u.uVig, post.vineta == null ? 0.35 : post.vineta); gl.uniform1f(u.uGrain, post.grano == null ? 0.02 : post.grano);
    gl.uniform1f(u.uFade, post.fundido || 0); gl.uniform1f(u.uSeed, post.semilla || 0); gl.uniform3fv(u.uTint, post.tinte || [1, 1, 1]);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
    gl.finish();
  }

  function leer(cual, x, y) { const f = { res: resF, acc: accF }[cual]; gl.bindFramebuffer(gl.FRAMEBUFFER, f); const px = new Float32Array(4); gl.readPixels(x, y, 1, 1, gl.RGBA, gl.FLOAT, px); gl.bindFramebuffer(gl.FRAMEBUFFER, null); return Array.from(px).map((v) => +v.toFixed(3)); }
  return { gl, malla, meshes, cuadro, leer, W, H };
}

/* ---------------- Carga del GLB (solo posiciones, normales y materiales por factor) ---------------- */
async function cargarGLB(url) {
  const ab = await (await fetch(url)).arrayBuffer();
  const dv = new DataView(ab); const jl = dv.getUint32(12, true);
  const j = JSON.parse(new TextDecoder().decode(new Uint8Array(ab, 20, jl)));
  const bin = 20 + jl + 8;
  const acc = (i) => {
    const a = j.accessors[i], bv = j.bufferViews[a.bufferView]; const off = bin + (bv.byteOffset || 0) + (a.byteOffset || 0);
    const T = { 5126: [Float32Array, 4], 5125: [Uint32Array, 4], 5123: [Uint16Array, 2], 5121: [Uint8Array, 1] }[a.componentType];
    const c = { SCALAR: 1, VEC2: 2, VEC3: 3, VEC4: 4 }[a.type];
    let arr = new T[0](ab.slice(off, off + a.count * c * T[1]));
    if (arr instanceof Uint8Array) arr = Uint16Array.from(arr);
    return arr;
  };
  const piezas = [];
  j.nodes.forEach((n) => {
    if (n.mesh == null) return;
    j.meshes[n.mesh].primitives.forEach((p) => {
      const m = j.materials[p.material] || {}; const pb = m.pbrMetallicRoughness || {};
      piezas.push({
        nombre: n.name, matNombre: m.name,
        g: { pos: acc(p.attributes.POSITION), nor: acc(p.attributes.NORMAL), idx: acc(p.indices) },
        mat: {
          color: (pb.baseColorFactor || [1, 1, 1, 1]).slice(0, 3), alpha: (pb.baseColorFactor || [1, 1, 1, 1])[3],
          metal: pb.metallicFactor == null ? 1 : pb.metallicFactor, rough: pb.roughnessFactor == null ? 1 : pb.roughnessFactor,
          emis: m.emissiveFactor || [0, 0, 0], coat: m.extensions && m.extensions.KHR_materials_clearcoat ? (m.extensions.KHR_materials_clearcoat.clearcoatFactor || 0) : 0
        }
      });
    });
  });
  return piezas;
}

/* ---------------- Geometría procedural ---------------- */
const GEO = {
  /** Superficie paramétrica u,v ∈ [0,1] */
  param(nu, nv, f) {
    const pos = [], nor = [], idx = [];
    for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) {
      const u = i / nu, v = j / nv, p = f(u, v);
      const e = 1e-3, pu = V3.sub(f(Math.min(u + e, 1), v), f(Math.max(u - e, 0), v)), pv = V3.sub(f(u, Math.min(v + e, 1)), f(u, Math.max(v - e, 0)));
      let n = V3.norm(V3.cross(pu, pv)); if (!isFinite(n[0]) || V3.len(n) < 0.5) n = V3.norm(V3.sub(p, f(0.5, 0.5)));
      pos.push(...p); nor.push(...n);
    }
    for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) { const a = j * (nu + 1) + i, b = a + 1, c = a + nu + 1, d = c + 1; idx.push(a, c, b, b, c, d); }
    return { pos: new Float32Array(pos), nor: new Float32Array(nor), idx: new Uint32Array(idx) };
  },
  /** Elipsoide centrado en c con radios r=[rx,ry,rz] y orientación por base (ejes X,Y,Z) */
  elipsoide(c, r, base, nu = 32, nv = 20, recorte) {
    const B = base || [[1, 0, 0], [0, 1, 0], [0, 0, 1]];
    const g = GEO.param(nu, nv, (u, v) => {
      const th = u * Math.PI * 2, ph = v * Math.PI;
      const l = [Math.sin(ph) * Math.cos(th) * r[0], Math.cos(ph) * r[1], Math.sin(ph) * Math.sin(th) * r[2]];
      return [c[0] + B[0][0] * l[0] + B[1][0] * l[1] + B[2][0] * l[2], c[1] + B[0][1] * l[0] + B[1][1] * l[1] + B[2][1] * l[2], c[2] + B[0][2] * l[0] + B[1][2] * l[1] + B[2][2] * l[2]];
    });
    // normales correctas de elipsoide
    for (let i = 0; i < g.pos.length; i += 3) {
      const d = [g.pos[i] - c[0], g.pos[i + 1] - c[1], g.pos[i + 2] - c[2]];
      const l = [V3.dot(d, B[0]) / (r[0] * r[0]), V3.dot(d, B[1]) / (r[1] * r[1]), V3.dot(d, B[2]) / (r[2] * r[2])];
      const n = V3.norm([B[0][0] * l[0] + B[1][0] * l[1] + B[2][0] * l[2], B[0][1] * l[0] + B[1][1] * l[1] + B[2][1] * l[2], B[0][2] * l[0] + B[1][2] * l[1] + B[2][2] * l[2]]);
      g.nor[i] = n[0]; g.nor[i + 1] = n[1]; g.nor[i + 2] = n[2];
    }
    if (recorte) { // quita triángulos fuera de la zona (para visores)
      const keep = []; const ix = g.idx;
      for (let t = 0; t < ix.length; t += 3) { const ok = [ix[t], ix[t + 1], ix[t + 2]].every((k) => recorte([g.pos[k * 3], g.pos[k * 3 + 1], g.pos[k * 3 + 2]])); if (ok) keep.push(ix[t], ix[t + 1], ix[t + 2]); }
      g.idx = new Uint32Array(keep);
    }
    return g;
  },
  /** Cápsula (extremidad) de a a b con radios ra→rb; aplasta con "plano" (0..1) en la dirección lateral */
  capsula(a, b, ra, rb, ancho = 1, nu = 24, nv = 18) {
    const ax = V3.norm(V3.sub(b, a)), L = V3.len(V3.sub(b, a));
    const up = Math.abs(ax[1]) < 0.9 ? [0, 1, 0] : [1, 0, 0];
    const X = V3.norm(V3.cross(up, ax)), Y = V3.cross(ax, X);
    return GEO.param(nu, nv, (u, v) => {
      const th = u * Math.PI * 2;
      // v: 0..0.25 tapa a, 0.25..0.75 cuerpo, 0.75..1 tapa b
      let along, rad, r;
      if (v < 0.25) { const ph = (v / 0.25) * Math.PI / 2; r = ra; along = -Math.cos(ph) * ra; rad = Math.sin(ph) * ra; }
      else if (v > 0.75) { const ph = ((v - 0.75) / 0.25) * Math.PI / 2; r = rb; along = L + Math.sin(ph) * rb; rad = Math.cos(ph) * rb; }
      else { const k = (v - 0.25) / 0.5; along = k * L; rad = ra + (rb - ra) * k; }
      const cx = Math.cos(th) * rad * ancho, cy = Math.sin(th) * rad;
      return V3.add(V3.add(a, V3.mul(ax, along)), V3.add(V3.mul(X, cx), V3.mul(Y, cy)));
    });
  },
  caja(c, s) {
    const pos = [], nor = [], idx = [];
    const caras = [[[1, 0, 0], [0, 1, 0], [0, 0, 1]], [[-1, 0, 0], [0, 1, 0], [0, 0, -1]], [[0, 1, 0], [0, 0, 1], [1, 0, 0]], [[0, -1, 0], [0, 0, -1], [1, 0, 0]], [[0, 0, 1], [1, 0, 0], [0, 1, 0]], [[0, 0, -1], [-1, 0, 0], [0, 1, 0]]];
    caras.forEach(([n, a, b]) => {
      const o = pos.length / 3;
      [[-1, -1], [1, -1], [1, 1], [-1, 1]].forEach(([i, j]) => {
        pos.push(c[0] + (n[0] + a[0] * i + b[0] * j) * s[0] / 2, c[1] + (n[1] + a[1] * i + b[1] * j) * s[1] / 2, c[2] + (n[2] + a[2] * i + b[2] * j) * s[2] / 2); nor.push(...n);
      });
      idx.push(o, o + 1, o + 2, o, o + 2, o + 3);
    });
    return { pos: new Float32Array(pos), nor: new Float32Array(nor), idx: new Uint32Array(idx) };
  },
  cono(c, r, h, n = 10) {
    const pos = [], nor = [], idx = [];
    for (let i = 0; i <= n; i++) { const a = i / n * Math.PI * 2, x = Math.cos(a), z = Math.sin(a); const nn = V3.norm([x * h, r, z * h]);
      pos.push(c[0] + x * r, c[1], c[2] + z * r, c[0], c[1] + h, c[2]); nor.push(...nn, ...nn); }
    for (let i = 0; i < n; i++) idx.push(i * 2, i * 2 + 1, i * 2 + 2);
    return { pos: new Float32Array(pos), nor: new Float32Array(nor), idx: new Uint32Array(idx) };
  },
  /** Une geometrías (opcionalmente con color por geometría) */
  unir(lista) {
    let nv = 0, ni = 0; lista.forEach(({ g }) => { nv += g.pos.length; ni += g.idx.length; });
    const pos = new Float32Array(nv), nor = new Float32Array(nv), col = new Float32Array(nv), uv = new Float32Array(nv / 3 * 2), idx = new Uint32Array(ni);
    let ov = 0, oi = 0;
    lista.forEach(({ g, color }) => {
      pos.set(g.pos, ov); nor.set(g.nor, ov);
      const c = color || [1, 1, 1]; for (let i = 0; i < g.pos.length; i += 3) col.set(c, ov + i);
      if (g.uv) uv.set(g.uv, ov / 3 * 2);
      for (let i = 0; i < g.idx.length; i++) idx[oi + i] = g.idx[i] + ov / 3;
      ov += g.pos.length; oi += g.idx.length;
    });
    return { pos, nor, col, uv, idx };
  }
};

window.MOTOR = { crearMotor, cargarGLB, GEO, M4, V3, ease, clamp, smooth, rng };
