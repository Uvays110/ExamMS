// J.A.R.V.I.S. AI Core — interactive WebGL scene (three.js).
//
// Layers: plasma heart · displaced holographic shell · geodesic lattice ·
// HUD rings · orbiting particles · light waves · voice shockwaves · star dust.
// Five states (idle, listening, thinking, speaking, error) blend smoothly;
// listening/speaking react to live audio levels. Animation phases are
// integrated on the CPU so speed changes never cause jumps. Quality adapts
// to the device, and rendering pauses when the tab is hidden.
import {
  AdditiveBlending,
  BufferAttribute,
  BufferGeometry,
  Color,
  DoubleSide,
  Group,
  IcosahedronGeometry,
  Line,
  LineSegments,
  Mesh,
  PerspectiveCamera,
  PlaneGeometry,
  Points,
  RingGeometry,
  Scene,
  ShaderMaterial,
  Vector2,
  WebGLRenderer,
  WireframeGeometry,
} from "../vendor/three.min.js";

const NOISE = /* glsl */ `
vec3 mod289(vec3 x){return x-floor(x*(1.0/289.0))*289.0;}
vec4 mod289(vec4 x){return x-floor(x*(1.0/289.0))*289.0;}
vec4 permute(vec4 x){return mod289(((x*34.0)+10.0)*x);}
vec4 taylorInvSqrt(vec4 r){return 1.79284291400159-0.85373472095314*r;}
float snoise(vec3 v){
  const vec2 C=vec2(1.0/6.0,1.0/3.0);
  const vec4 D=vec4(0.0,0.5,1.0,2.0);
  vec3 i=floor(v+dot(v,C.yyy));
  vec3 x0=v-i+dot(i,C.xxx);
  vec3 g=step(x0.yzx,x0.xyz);
  vec3 l=1.0-g;
  vec3 i1=min(g.xyz,l.zxy);
  vec3 i2=max(g.xyz,l.zxy);
  vec3 x1=x0-i1+C.xxx;
  vec3 x2=x0-i2+C.yyy;
  vec3 x3=x0-D.yyy;
  i=mod289(i);
  vec4 p=permute(permute(permute(i.z+vec4(0.0,i1.z,i2.z,1.0))+i.y+vec4(0.0,i1.y,i2.y,1.0))+i.x+vec4(0.0,i1.x,i2.x,1.0));
  float n_=0.142857142857;
  vec3 ns=n_*D.wyz-D.xzx;
  vec4 j=p-49.0*floor(p*ns.z*ns.z);
  vec4 x_=floor(j*ns.z);
  vec4 y_=floor(j-7.0*x_);
  vec4 x=x_*ns.x+ns.yyyy;
  vec4 y=y_*ns.x+ns.yyyy;
  vec4 h=1.0-abs(x)-abs(y);
  vec4 b0=vec4(x.xy,y.xy);
  vec4 b1=vec4(x.zw,y.zw);
  vec4 s0=floor(b0)*2.0+1.0;
  vec4 s1=floor(b1)*2.0+1.0;
  vec4 sh=-step(h,vec4(0.0));
  vec4 a0=b0.xzyw+s0.xzyw*sh.xxyy;
  vec4 a1=b1.xzyw+s1.xzyw*sh.zzww;
  vec3 p0=vec3(a0.xy,h.x);
  vec3 p1=vec3(a0.zw,h.y);
  vec3 p2=vec3(a1.xy,h.z);
  vec3 p3=vec3(a1.zw,h.w);
  vec4 norm=taylorInvSqrt(vec4(dot(p0,p0),dot(p1,p1),dot(p2,p2),dot(p3,p3)));
  p0*=norm.x;p1*=norm.y;p2*=norm.z;p3*=norm.w;
  vec4 m=max(0.5-vec4(dot(x0,x0),dot(x1,x1),dot(x2,x2),dot(x3,x3)),0.0);
  m=m*m;
  return 105.0*dot(m*m,vec4(dot(p0,x0),dot(p1,x1),dot(p2,x2),dot(p3,x3)));
}`;

const SHELL_VERT = /* glsl */ `
${NOISE}
uniform float uPhase, uAmp, uFreq;
varying vec3 vNormal;
varying vec3 vView;
varying vec3 vPos;
varying float vNoise;
void main(){
  vec3 n = normalize(position);
  float d = snoise(n * uFreq + vec3(0.0, uPhase * 0.6, uPhase)) * 0.7
          + snoise(n * uFreq * 2.2 - vec3(uPhase * 1.3)) * 0.3;
  vNoise = d;
  vec3 p = position + normal * d * uAmp;
  vec4 mv = modelViewMatrix * vec4(p, 1.0);
  vView = normalize(-mv.xyz);
  vNormal = normalize(normalMatrix * normal);
  vPos = position;
  gl_Position = projectionMatrix * mv;
}`;

const SHELL_FRAG = /* glsl */ `
uniform vec3 uColorA;
uniform vec3 uColorB;
uniform vec3 uColorC;
uniform float uGlow, uLevel, uScan, uSweep, uPhase;
varying vec3 vNormal;
varying vec3 vView;
varying vec3 vPos;
varying float vNoise;
void main(){
  float facing = clamp(dot(normalize(vNormal), normalize(vView)), 0.0, 1.0);
  float fres = pow(1.0 - facing, 2.3);
  float lat = smoothstep(0.93, 1.0, sin(vPos.y * 30.0 + uPhase * 2.0) * 0.5 + 0.5);
  float ang = atan(vPos.z, vPos.x);
  float sweep = smoothstep(0.965, 1.0, cos(ang - uSweep)) * uScan;
  float cells = smoothstep(0.55, 0.95, vNoise * 0.5 + 0.5);
  vec3 col = mix(uColorB, uColorA, fres);
  col += uColorA * lat * (0.22 + uScan * 0.5);
  col += uColorC * pow(fres, 3.2) * (0.55 + uLevel * 1.6);
  col += uColorA * cells * 0.18;
  col += uColorC * sweep * 0.9;
  float alpha = clamp(fres * 0.9 + 0.1 + lat * 0.25 + cells * 0.12 + sweep * 0.6, 0.0, 1.0);
  gl_FragColor = vec4(col * uGlow, alpha);
}`;

const PLASMA_VERT = /* glsl */ `
varying vec3 vPos;
varying vec3 vNormal;
varying vec3 vView;
void main(){
  vPos = position;
  vec4 mv = modelViewMatrix * vec4(position, 1.0);
  vView = normalize(-mv.xyz);
  vNormal = normalize(normalMatrix * normal);
  gl_Position = projectionMatrix * mv;
}`;

const PLASMA_FRAG = /* glsl */ `
${NOISE}
uniform vec3 uColorA;
uniform vec3 uColorC;
uniform float uPhase, uGlow, uLevel;
varying vec3 vPos;
varying vec3 vNormal;
varying vec3 vView;
void main(){
  float facing = clamp(dot(normalize(vNormal), normalize(vView)), 0.0, 1.0);
  float n = snoise(vPos * 3.2 + vec3(uPhase * 0.9, -uPhase * 0.7, uPhase * 0.5));
  float heat = smoothstep(-0.4, 0.9, n) * 0.6 + pow(facing, 2.0) * 0.7;
  vec3 col = mix(uColorA, uColorC, clamp(heat, 0.0, 1.0));
  float a = (0.35 + pow(facing, 1.4) * 0.75) * (0.85 + uLevel * 0.9);
  gl_FragColor = vec4(col * uGlow * (0.78 + uLevel * 0.9), a * 0.92);
}`;

const LATTICE_VERT = /* glsl */ `
uniform float uPhase;
varying float vA;
void main(){
  vec4 mv = modelViewMatrix * vec4(position, 1.0);
  vec3 n = normalize(normalMatrix * normalize(position));
  float facing = dot(n, normalize(-mv.xyz));
  float pulse = smoothstep(0.82, 1.0, sin(position.y * 5.0 + position.x * 2.0 - uPhase * 3.0));
  vA = smoothstep(-0.35, 0.65, facing) * (0.32 + pulse * 0.9);
  gl_Position = projectionMatrix * mv;
}`;

const LATTICE_FRAG = /* glsl */ `
uniform vec3 uColorA;
uniform float uGlow, uAlpha;
varying float vA;
void main(){ gl_FragColor = vec4(uColorA * uGlow, vA * uAlpha); }`;

const NODE_VERT = /* glsl */ `
uniform float uPhase, uDpr;
varying float vA;
void main(){
  vec4 mv = modelViewMatrix * vec4(position, 1.0);
  vec3 n = normalize(normalMatrix * normalize(position));
  float facing = dot(n, normalize(-mv.xyz));
  float tw = 0.6 + 0.4 * sin(uPhase * 4.0 + position.x * 13.0 + position.y * 7.0);
  vA = smoothstep(-0.2, 0.7, facing) * tw;
  gl_PointSize = 5.0 * uDpr * tw;
  gl_Position = projectionMatrix * mv;
}`;

const DOT_FRAG = /* glsl */ `
uniform vec3 uColorA;
uniform vec3 uColorC;
uniform float uGlow, uAlpha;
varying float vA;
void main(){
  float d = length(gl_PointCoord - 0.5);
  float a = pow(smoothstep(0.5, 0.0, d), 1.7);
  gl_FragColor = vec4(mix(uColorA, uColorC, a) * uGlow, a * vA * uAlpha);
}`;

const RING_VERT = /* glsl */ `
varying vec2 vP;
void main(){ vP = position.xy; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`;

const RING_FRAG = /* glsl */ `
uniform vec3 uColor;
uniform float uDash, uDuty, uArc, uMid, uHalf, uAlpha, uGlow, uOffset;
varying vec2 vP;
void main(){
  float t = fract(atan(vP.y, vP.x) / 6.28318530718 + 0.5 + uOffset);
  float dash = uDash > 0.5 ? step(fract(t * uDash), uDuty) : 1.0;
  float arc = uArc < 0.999 ? smoothstep(0.0, 0.015, t) * (1.0 - smoothstep(uArc - 0.015, uArc, t)) : 1.0;
  float edge = 1.0 - abs(length(vP) - uMid) / uHalf;
  float a = dash * arc * smoothstep(0.0, 0.7, edge) * uAlpha;
  gl_FragColor = vec4(uColor * uGlow, a);
}`;

const ORBIT_VERT = /* glsl */ `
attribute float aRadius;
attribute float aTheta;
attribute float aSpeed;
attribute float aIncl;
attribute float aNode;
attribute float aSize;
attribute float aPhase;
attribute float aHot;
uniform float uOrbit, uSwirl, uPush, uLevel, uDpr, uTime, uCoreDist, uScale;
varying float vA;
varying float vHot;
mat3 rotX(float a){ float c = cos(a), s = sin(a); return mat3(1.0,0.0,0.0, 0.0,c,s, 0.0,-s,c); }
mat3 rotZ(float a){ float c = cos(a), s = sin(a); return mat3(c,s,0.0, -s,c,0.0, 0.0,0.0,1.0); }
void main(){
  float th = aTheta + uOrbit * aSpeed;
  float wobble = sin(uTime * 1.7 + aPhase * 6.2831) * 0.16 * uSwirl;
  float push = uPush * uLevel * (0.25 + 0.75 * fract(aPhase * 7.0)) * 0.55;
  float r = aRadius * (1.0 + wobble + push);
  vec3 p = vec3(cos(th) * r, sin(th) * r, sin(th * 3.0 + aPhase * 6.2831) * 0.08 * uSwirl);
  p = rotZ(aNode) * (rotX(aIncl) * p);
  vec4 mv = modelViewMatrix * vec4(p, 1.0);
  float depth = (-mv.z) - uCoreDist;
  float tw = 0.55 + 0.45 * sin(uTime * (1.2 + aPhase * 2.0) + aPhase * 40.0);
  vA = tw * mix(1.0, 0.3, smoothstep(-1.5 * uScale, 3.0 * uScale, depth));
  vHot = aHot;
  gl_PointSize = aSize * uDpr * (9.0 / max(-mv.z, 0.5)) * (1.0 + uLevel * 0.6 + uSwirl * 0.25) * max(uScale, 0.35);
  gl_Position = projectionMatrix * mv;
}`;

const ORBIT_FRAG = /* glsl */ `
uniform vec3 uColorA;
uniform vec3 uColorC;
uniform float uAlpha, uGlow;
varying float vA;
varying float vHot;
void main(){
  float d = length(gl_PointCoord - 0.5);
  float a = pow(smoothstep(0.5, 0.0, d), 1.6);
  vec3 col = mix(uColorA, uColorC, vHot * 0.85 + a * 0.25);
  gl_FragColor = vec4(col * uGlow, a * vA * uAlpha);
}`;

const WAVE_VERT = /* glsl */ `
attribute float aX;
uniform float uPhase, uAmp, uSigma, uLine, uScaleY, uFar;
varying float vA;
void main(){
  float x = aX;
  float env = exp(-(x * x) / (uSigma * uSigma));
  float k = uLine;
  float y = sin(x * (1.1 + k * 0.17) + uPhase * (1.0 + k * 0.13) + k * 1.7) * 0.55
          + sin(x * (2.6 + k * 0.31) - uPhase * (1.5 + k * 0.09) + k) * 0.3
          + sin(x * (5.3 + k * 0.4) + uPhase * 2.3) * 0.15 * env;
  y *= uAmp * (0.12 + env) * uScaleY;
  vec3 p = vec3(x, y + (k - 2.5) * 0.02 * uScaleY, -0.8 - k * 0.04);
  vA = (uFar + env * (1.0 - uFar)) * (1.0 - smoothstep(6.0, 13.0, abs(x)));
  gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.0);
}`;

const WAVE_FRAG = /* glsl */ `
uniform vec3 uColorA;
uniform vec3 uColorC;
uniform float uAlpha, uGlow, uLine;
varying float vA;
void main(){ gl_FragColor = vec4(mix(uColorA, uColorC, 0.15 + uLine * 0.08) * uGlow, vA * uAlpha); }`;

const GLOW_VERT = /* glsl */ `
varying vec2 vUv;
void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`;

const GLOW_FRAG = /* glsl */ `
uniform vec3 uColorA;
uniform vec3 uColorC;
uniform float uIntensity;
varying vec2 vUv;
void main(){
  float d = length(vUv - 0.5) * 2.0;
  float g = exp(-d * d * 10.0) * 0.85 + exp(-d * d * 2.8) * 0.3;
  float ring = smoothstep(0.012, 0.0, abs(d - 0.33)) * 0.18;
  vec3 col = mix(uColorA, uColorC, exp(-d * d * 30.0));
  float a = (g + ring) * uIntensity * (1.0 - smoothstep(0.85, 1.0, d));
  gl_FragColor = vec4(col * a, a);
}`;

const SHOCK_FRAG = /* glsl */ `
uniform vec3 uColorA;
uniform float uAlpha;
varying vec2 vP;
void main(){
  float r = length(vP);
  float edge = 1.0 - abs(r - 0.985) / 0.015;
  gl_FragColor = vec4(uColorA, smoothstep(0.0, 1.0, edge) * uAlpha);
}`;

const DUST_VERT = /* glsl */ `
attribute float aSize;
attribute float aPhase;
uniform float uTime, uDpr;
varying float vA;
void main(){
  vec3 p = position;
  p.y += sin(uTime * 0.05 + aPhase * 6.2831) * 0.3;
  p.x += cos(uTime * 0.04 + aPhase * 4.0) * 0.2;
  vec4 mv = modelViewMatrix * vec4(p, 1.0);
  vA = (0.25 + 0.75 * (0.5 + 0.5 * sin(uTime * (0.6 + aPhase) + aPhase * 50.0))) * smoothstep(30.0, 6.0, -mv.z);
  gl_PointSize = aSize * uDpr * (6.0 / max(-mv.z, 1.0));
  gl_Position = projectionMatrix * mv;
}`;

const DUST_FRAG = /* glsl */ `
uniform vec3 uColorA;
varying float vA;
void main(){
  float d = length(gl_PointCoord - 0.5);
  float a = pow(smoothstep(0.5, 0.0, d), 2.0);
  gl_FragColor = vec4(uColorA, a * vA * 0.5);
}`;

const COLORS = {
  cyan: new Color("#00d9ff"),
  cyan2: new Color("#7aefff"),
  white: new Color("#eafcff"),
  deep: new Color("#0b2c72"),
  indigo: new Color("#6e8bff"),
  violet: new Color("#8a7dff"),
  amber: new Color("#ffb547"),
  red: new Color("#ff5c7a"),
  ember: new Color("#3a1408"),
};

// Target look per state. Every field is blended smoothly frame by frame.
const PRESETS = {
  idle: { amp: 0.032, freq: 1.4, speed: 0.22, glow: 0.95, orbit: 0.3, swirl: 0, push: 0, ring: 0.22, wave: 0.22, scan: 0.08, sweep: 0.15, alpha: 0.6, halo: 0.75, react: 0, a: "cyan", b: "deep", c: "white" },
  listening: { amp: 0.05, freq: 1.6, speed: 0.5, glow: 1.12, orbit: 0.45, swirl: 0, push: 0.4, ring: 0.45, wave: 0.32, scan: 0.25, sweep: 0.3, alpha: 0.8, halo: 0.95, react: 1, a: "cyan2", b: "deep", c: "white" },
  thinking: { amp: 0.045, freq: 2.7, speed: 1.15, glow: 1.05, orbit: 2.8, swirl: 1, push: 0, ring: 1.9, wave: 0.26, scan: 1, sweep: 2.4, alpha: 1, halo: 0.9, react: 0, a: "indigo", b: "deep", c: "cyan2" },
  speaking: { amp: 0.06, freq: 1.7, speed: 0.75, glow: 1.2, orbit: 0.75, swirl: 0.15, push: 1, ring: 0.6, wave: 0.55, scan: 0.35, sweep: 0.5, alpha: 0.9, halo: 1.05, react: 1, a: "cyan", b: "deep", c: "white" },
  error: { amp: 0.025, freq: 1.2, speed: 0.12, glow: 0.78, orbit: 0.15, swirl: 0, push: 0, ring: 0.08, wave: 0.08, scan: 0, sweep: 0.05, alpha: 0.45, halo: 0.6, react: 0, a: "amber", b: "ember", c: "red" },
};
const NUMERIC = ["amp", "freq", "speed", "glow", "orbit", "swirl", "push", "ring", "wave", "scan", "sweep", "alpha", "halo", "react"];
const OUTER_RADIUS = 2.3; // world radius of the whole core incl. rings

export function supportsWebGL() {
  try {
    const c = document.createElement("canvas");
    return Boolean(window.WebGLRenderingContext && (c.getContext("webgl2") || c.getContext("webgl")));
  } catch {
    return false;
  }
}

const rand = (a, b) => a + Math.random() * (b - a);
const damp = (current, target, lambda, dt) => current + (target - current) * (1 - Math.exp(-lambda * dt));

export class AICore {
  constructor(canvas, { levelProvider } = {}) {
    this.canvas = canvas;
    this.levelProvider = levelProvider || (() => 0);
    this.state = "idle";
    this.reduced = matchMedia("(prefers-reduced-motion: reduce)").matches;
    const coarse = matchMedia("(pointer: coarse)").matches;
    this.mobile = coarse || Math.min(screen.width, screen.height) < 640;
    this.quality = this.mobile ? 1 : 2;
    this.focus = 1;
    this.params = { ...PRESETS.idle };
    this.colA = COLORS.cyan.clone();
    this.colB = COLORS.deep.clone();
    this.colC = COLORS.white.clone();
    this.pointer = new Vector2();
    this.pointerTarget = new Vector2();
    this.spin = new Vector2();
    this.rot = new Vector2();
    this.hover = 0;
    this.level = 0;
    this.prevRaw = 0;
    this.lastWave = 0;
    this.phases = { shell: 0, orbit: 0, ring: 0, wave: 0, sweep: 0, lattice: 0 };
    this.time = 0;
    this.layout = { x: 0, y: 0, s: 0.6, ready: false };
    this.anchor = null;
    this.frameTimes = [];
    this.lastQualityCheck = performance.now();
    this.running = false;
    this.skip = 0;

    this.renderer = new WebGLRenderer({
      canvas,
      antialias: !this.mobile,
      alpha: true,
      powerPreference: "high-performance",
      preserveDrawingBuffer: false,
    });
    this.renderer.setClearColor(0x000000, 0);
    this.dprCap = Math.min(window.devicePixelRatio || 1, 2);
    this.dpr = this.dprCap;
    this.renderer.setPixelRatio(this.dpr);

    this.scene = new Scene();
    this.camera = new PerspectiveCamera(38, 1, 0.1, 100);
    this.camera.position.set(0, 0, 9);

    this.uniforms = {
      phase: { value: 0 },
      dpr: { value: this.dpr },
      time: { value: 0 },
      level: { value: 0 },
      glow: { value: 1 },
      colA: { value: this.colA },
      colB: { value: this.colB },
      colC: { value: this.colC },
    };

    this.build();
    this.resize();
    this.bind();
  }

  // ── Scene construction ────────────────────────────────────────────────
  build() {
    const U = this.uniforms;
    const q = this.quality;
    this.root = new Group();
    this.tilt = new Group();
    this.root.add(this.tilt);
    this.scene.add(this.root);

    // Halo glow (camera-facing billboard behind the core)
    this.glowMat = new ShaderMaterial({
      uniforms: { uColorA: U.colA, uColorC: U.colC, uIntensity: { value: 0.8 } },
      vertexShader: GLOW_VERT,
      fragmentShader: GLOW_FRAG,
      transparent: true,
      depthWrite: false,
      blending: AdditiveBlending,
    });
    this.glow = new Mesh(new PlaneGeometry(8, 8), this.glowMat);
    this.glow.position.z = -1.2;
    this.glow.renderOrder = 0;
    this.root.add(this.glow);

    // Holographic shell
    this.shellMat = new ShaderMaterial({
      uniforms: {
        uPhase: { value: 0 },
        uAmp: { value: 0.05 },
        uFreq: { value: 1.4 },
        uColorA: U.colA,
        uColorB: U.colB,
        uColorC: U.colC,
        uGlow: U.glow,
        uLevel: U.level,
        uScan: { value: 0.1 },
        uSweep: { value: 0 },
      },
      vertexShader: SHELL_VERT,
      fragmentShader: SHELL_FRAG,
      transparent: true,
      depthWrite: false,
      blending: AdditiveBlending,
    });
    this.shell = new Mesh(new IcosahedronGeometry(1, [12, 22, 36][q]), this.shellMat);
    this.shell.renderOrder = 3;
    this.tilt.add(this.shell);

    // Plasma heart
    this.plasmaMat = new ShaderMaterial({
      uniforms: { uColorA: U.colA, uColorC: U.colC, uPhase: { value: 0 }, uGlow: U.glow, uLevel: U.level },
      vertexShader: PLASMA_VERT,
      fragmentShader: PLASMA_FRAG,
      transparent: true,
      depthWrite: false,
      blending: AdditiveBlending,
    });
    this.plasma = new Mesh(new IcosahedronGeometry(0.4, 4), this.plasmaMat);
    this.plasma.renderOrder = 5;
    this.tilt.add(this.plasma);

    // Geodesic lattice + glowing nodes
    const latticeSource = new IcosahedronGeometry(1.22, 1);
    this.latticeMat = new ShaderMaterial({
      uniforms: { uPhase: { value: 0 }, uColorA: U.colA, uGlow: U.glow, uAlpha: { value: 0.5 } },
      vertexShader: LATTICE_VERT,
      fragmentShader: LATTICE_FRAG,
      transparent: true,
      depthWrite: false,
      blending: AdditiveBlending,
    });
    this.lattice = new LineSegments(new WireframeGeometry(latticeSource), this.latticeMat);
    this.lattice.renderOrder = 4;
    this.tilt.add(this.lattice);

    const pos = latticeSource.getAttribute("position");
    const seen = new Map();
    for (let i = 0; i < pos.count; i++) {
      const key = `${pos.getX(i).toFixed(3)},${pos.getY(i).toFixed(3)},${pos.getZ(i).toFixed(3)}`;
      if (!seen.has(key)) seen.set(key, [pos.getX(i), pos.getY(i), pos.getZ(i)]);
    }
    const nodeGeo = new BufferGeometry();
    nodeGeo.setAttribute("position", new BufferAttribute(new Float32Array([...seen.values()].flat()), 3));
    this.nodeMat = new ShaderMaterial({
      uniforms: { uPhase: { value: 0 }, uDpr: U.dpr, uColorA: U.colA, uColorC: U.colC, uGlow: U.glow, uAlpha: { value: 0.9 } },
      vertexShader: NODE_VERT,
      fragmentShader: DOT_FRAG,
      transparent: true,
      depthWrite: false,
      blending: AdditiveBlending,
    });
    this.nodes = new Points(nodeGeo, this.nodeMat);
    this.nodes.renderOrder = 4;
    this.tilt.add(this.nodes);
    latticeSource.dispose();

    // HUD rings
    this.rings = [];
    const ringSpecs = [
      { r: 1.38, w: 0.032, dash: 3, duty: 0.22, arc: 1, alpha: 0.55, speed: -0.32, tilt: [0, 0, 0] },
      { r: 1.56, w: 0.012, dash: 96, duty: 0.55, arc: 1, alpha: 0.5, speed: 0.08, tilt: [0, 0, 0] },
      { r: 1.76, w: 0.007, dash: 0, duty: 1, arc: 0.68, alpha: 0.5, speed: -0.14, tilt: [1.22, 0.28, 0] },
      { r: 1.98, w: 0.024, dash: 180, duty: 0.12, arc: 1, alpha: 0.32, speed: 0.035, tilt: [0, 0, 0] },
      { r: 2.26, w: 0.005, dash: 3, duty: 0.8, arc: 1, alpha: 0.3, speed: 0.05, tilt: [-1.05, -0.2, 0.5] },
    ];
    for (const s of ringSpecs) {
      const mat = new ShaderMaterial({
        uniforms: {
          uColor: U.colA,
          uDash: { value: s.dash },
          uDuty: { value: s.duty },
          uArc: { value: s.arc },
          uMid: { value: s.r },
          uHalf: { value: s.w / 2 },
          uAlpha: { value: s.alpha },
          uGlow: U.glow,
          uOffset: { value: Math.random() },
        },
        vertexShader: RING_VERT,
        fragmentShader: RING_FRAG,
        transparent: true,
        depthWrite: false,
        side: DoubleSide,
        blending: AdditiveBlending,
      });
      const holder = new Group();
      holder.rotation.set(s.tilt[0], s.tilt[1], s.tilt[2]);
      const mesh = new Mesh(new RingGeometry(s.r - s.w / 2, s.r + s.w / 2, 256, 1), mat);
      mesh.renderOrder = 6;
      holder.add(mesh);
      this.tilt.add(holder);
      this.rings.push({ mesh, spec: s, base: s.alpha });
    }

    // Orbiting particles
    const count = [1300, 2600, 5000][q];
    this.particleCount = count;
    const g = new BufferGeometry();
    const attrs = {
      aRadius: new Float32Array(count),
      aTheta: new Float32Array(count),
      aSpeed: new Float32Array(count),
      aIncl: new Float32Array(count),
      aNode: new Float32Array(count),
      aSize: new Float32Array(count),
      aPhase: new Float32Array(count),
      aHot: new Float32Array(count),
    };
    for (let i = 0; i < count; i++) {
      const kind = Math.random();
      let r;
      let incl;
      if (kind < 0.55) {
        r = 1.45 + Math.pow(Math.random(), 1.6) * 2.0; // belt
        incl = rand(-0.22, 0.22) + 1.15;
      } else if (kind < 0.85) {
        r = rand(1.12, 1.55); // tight shell
        incl = Math.acos(rand(-1, 1));
      } else {
        r = rand(3.2, 5.0); // outer halo
        incl = Math.acos(rand(-1, 1));
      }
      attrs.aRadius[i] = r;
      attrs.aTheta[i] = rand(0, Math.PI * 2);
      attrs.aSpeed[i] = (0.55 / Math.pow(r, 1.25)) * rand(0.7, 1.3) * (Math.random() < 0.12 ? -1 : 1);
      attrs.aIncl[i] = incl;
      attrs.aNode[i] = kind < 0.55 ? rand(-0.35, 0.35) + 0.4 : rand(0, Math.PI * 2);
      attrs.aSize[i] = rand(1.2, 3.4) * (Math.random() < 0.06 ? 1.8 : 1);
      attrs.aPhase[i] = Math.random();
      attrs.aHot[i] = Math.random() < 0.16 ? 1 : 0;
    }
    g.setAttribute("position", new BufferAttribute(new Float32Array(count * 3), 3));
    for (const [name, arr] of Object.entries(attrs)) g.setAttribute(name, new BufferAttribute(arr, 1));
    this.orbitMat = new ShaderMaterial({
      uniforms: {
        uOrbit: { value: 0 },
        uSwirl: { value: 0 },
        uPush: { value: 0 },
        uLevel: U.level,
        uDpr: U.dpr,
        uTime: U.time,
        uCoreDist: { value: 9 },
        uScale: { value: 1 },
        uColorA: U.colA,
        uColorC: U.colC,
        uAlpha: { value: 0.6 },
        uGlow: U.glow,
      },
      vertexShader: ORBIT_VERT,
      fragmentShader: ORBIT_FRAG,
      transparent: true,
      depthWrite: false,
      blending: AdditiveBlending,
    });
    this.orbits = new Points(g, this.orbitMat);
    this.orbits.frustumCulled = false;
    this.orbits.renderOrder = 2;
    this.tilt.add(this.orbits);

    // Light waves (not scaled horizontally, so they always span the screen)
    this.waves = new Group();
    this.scene.add(this.waves);
    this.waveMats = [];
    const N = 220;
    const xs = new Float32Array(N);
    for (let i = 0; i < N; i++) xs[i] = -13 + (26 * i) / (N - 1);
    for (let k = 0; k < 6; k++) {
      const wg = new BufferGeometry();
      wg.setAttribute("position", new BufferAttribute(new Float32Array(N * 3), 3));
      wg.setAttribute("aX", new BufferAttribute(xs, 1));
      const mat = new ShaderMaterial({
        uniforms: {
          uPhase: { value: 0 },
          uAmp: { value: 0.2 },
          uSigma: { value: 2.4 },
          uLine: { value: k },
          uScaleY: { value: 1 },
          uFar: { value: 0.12 },
          uColorA: U.colA,
          uColorC: U.colC,
          uAlpha: { value: 0.5 },
          uGlow: U.glow,
        },
        vertexShader: WAVE_VERT,
        fragmentShader: WAVE_FRAG,
        transparent: true,
        depthWrite: false,
        blending: AdditiveBlending,
      });
      const line = new Line(wg, mat);
      line.frustumCulled = false;
      line.renderOrder = 1;
      this.waves.add(line);
      this.waveMats.push(mat);
    }

    // Voice shockwaves
    this.shocks = [];
    for (let i = 0; i < 4; i++) {
      const mat = new ShaderMaterial({
        uniforms: { uColorA: U.colA, uAlpha: { value: 0 } },
        vertexShader: RING_VERT,
        fragmentShader: SHOCK_FRAG,
        transparent: true,
        depthWrite: false,
        blending: AdditiveBlending,
      });
      const mesh = new Mesh(new RingGeometry(0.97, 1.0, 160, 1), mat);
      mesh.visible = false;
      mesh.renderOrder = 7;
      this.root.add(mesh);
      this.shocks.push({ mesh, mat, t: 1, life: 1.4, max: 3.2 });
    }

    // Star dust for depth
    const dustCount = [280, 520, 900][q];
    const dg = new BufferGeometry();
    const dp = new Float32Array(dustCount * 3);
    const ds = new Float32Array(dustCount);
    const dph = new Float32Array(dustCount);
    for (let i = 0; i < dustCount; i++) {
      dp[i * 3] = rand(-16, 16);
      dp[i * 3 + 1] = rand(-10, 10);
      dp[i * 3 + 2] = rand(-18, 3);
      ds[i] = rand(0.8, 2.6);
      dph[i] = Math.random();
    }
    dg.setAttribute("position", new BufferAttribute(dp, 3));
    dg.setAttribute("aSize", new BufferAttribute(ds, 1));
    dg.setAttribute("aPhase", new BufferAttribute(dph, 1));
    this.dustMat = new ShaderMaterial({
      uniforms: { uTime: U.time, uDpr: U.dpr, uColorA: U.colA },
      vertexShader: DUST_VERT,
      fragmentShader: DUST_FRAG,
      transparent: true,
      depthWrite: false,
      blending: AdditiveBlending,
    });
    this.dust = new Points(dg, this.dustMat);
    this.dust.frustumCulled = false;
    this.scene.add(this.dust);
  }

  // ── Events ────────────────────────────────────────────────────────────
  bind() {
    this.onResize = () => this.resize();
    window.addEventListener("resize", this.onResize, { passive: true });
    window.visualViewport?.addEventListener("resize", this.onResize, { passive: true });
    this.onPointer = (e) => {
      this.pointerTarget.set((e.clientX / window.innerWidth) * 2 - 1, -((e.clientY / window.innerHeight) * 2 - 1));
      if (this.anchorRect) {
        const r = this.anchorRect;
        const dx = e.clientX - (r.left + r.width / 2);
        const dy = e.clientY - (r.top + r.height / 2);
        const near = Math.hypot(dx, dy) < Math.min(r.width, r.height) * 0.42;
        this.hoverTarget = near && e.pointerType === "mouse" ? 1 : 0;
      }
    };
    window.addEventListener("pointermove", this.onPointer, { passive: true });
    this.onVisibility = () => (document.hidden ? this.stop() : this.start());
    document.addEventListener("visibilitychange", this.onVisibility);
    this.canvas.addEventListener("webglcontextlost", (e) => {
      e.preventDefault();
      this.stop();
      this.lost = true;
      this.onContextLost?.();
    });
  }

  resize() {
    const w = window.innerWidth;
    const h = window.innerHeight;
    this.viewport = { w, h };
    this.renderer.setSize(w, h, false);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.updateLayoutTarget(true);
  }

  setAnchor(el, { focus = 1 } = {}) {
    this.anchor = el;
    this.focus = focus;
    this.updateLayoutTarget(!this.layout.ready);
  }

  updateLayoutTarget(snap = false) {
    if (!this.anchor || !this.viewport) return;
    const r = this.anchor.getBoundingClientRect();
    if (!r.width || !r.height) return;
    this.anchorRect = r;
    const { w, h } = this.viewport;
    const visH = 2 * this.camera.position.z * Math.tan((this.camera.fov * Math.PI) / 360);
    const upp = visH / h;
    const tx = (r.left + r.width / 2 - w / 2) * upp;
    const ty = -(r.top + r.height / 2 - h / 2) * upp;
    const ts = (Math.min(r.width, r.height * 1.05) * 0.5 * upp) / OUTER_RADIUS;
    this.layoutTarget = { x: tx, y: ty, s: Math.max(0.18, ts) };
    if (snap) {
      this.layout = { ...this.layoutTarget, ready: true };
    }
  }

  setState(state) {
    if (!PRESETS[state] || state === this.state) return;
    const prev = this.state;
    this.state = state;
    if (state === "listening" || (state === "speaking" && prev !== "speaking")) this.emitWave(0.6);
    if (state === "error") this.emitWave(0.4);
  }

  dragBy(dx, dy) {
    this.spin.x += dy * 0.006;
    this.spin.y += dx * 0.006;
  }

  emitWave(strength = 0.7) {
    if (this.reduced) return;
    const shock = this.shocks.find((s) => s.t >= 1) || this.shocks[0];
    shock.t = 0;
    shock.strength = strength;
    shock.mesh.visible = true;
  }

  start() {
    if (this.running || this.lost) return;
    this.running = true;
    this.last = performance.now();
    this.renderer.setAnimationLoop((t) => this.frame(t));
  }

  stop() {
    this.running = false;
    this.renderer.setAnimationLoop(null);
  }

  // ── Frame loop ────────────────────────────────────────────────────────
  frame(now) {
    const dt = Math.min(0.05, Math.max(0.0005, (now - this.last) / 1000));
    this.last = now;
    this.time += dt;
    const motion = this.reduced ? 0.25 : 1;

    // Blend state parameters
    const target = PRESETS[this.state];
    const P = this.params;
    for (const key of NUMERIC) P[key] = damp(P[key], target[key], 3.2, dt);
    this.colA.lerp(COLORS[target.a], 1 - Math.exp(-3 * dt));
    this.colB.lerp(COLORS[target.b], 1 - Math.exp(-3 * dt));
    this.colC.lerp(COLORS[target.c], 1 - Math.exp(-3 * dt));

    // Audio level: fast attack, slow release
    let raw = 0;
    try {
      raw = Math.min(1, Math.max(0, Number(this.levelProvider()) || 0));
    } catch {
      raw = 0;
    }
    raw *= P.react;
    this.level = damp(this.level, raw, raw > this.level ? 18 : 5, dt);
    if (this.state === "speaking" && raw - this.prevRaw > 0.16 && now - this.lastWave > 260) {
      this.emitWave(0.35 + raw * 0.5);
      this.lastWave = now;
    }
    this.prevRaw = damp(this.prevRaw, raw, 10, dt);
    const L = this.level;

    // Integrate phases (no jumps when speeds change)
    const ph = this.phases;
    ph.shell += dt * P.speed * motion;
    ph.orbit += dt * P.orbit * motion;
    ph.ring += dt * P.ring * motion;
    ph.wave += dt * (0.6 + P.wave * 1.6 + L * 3) * motion;
    ph.sweep += dt * P.sweep * motion;
    ph.lattice += dt * (0.4 + P.ring * 0.6) * motion;

    // Pointer parallax, hover and drag inertia
    this.pointer.x = damp(this.pointer.x, this.pointerTarget.x, 3, dt);
    this.pointer.y = damp(this.pointer.y, this.pointerTarget.y, 3, dt);
    this.hover = damp(this.hover, this.hoverTarget || 0, 4, dt);
    this.rot.x += this.spin.x;
    this.rot.y += this.spin.y;
    this.spin.multiplyScalar(Math.exp(-3.5 * dt));
    this.rot.x = damp(this.rot.x, 0, 0.6, dt);
    const idleSpin = this.time * 0.12 * motion;
    this.tilt.rotation.x = 0.18 - this.pointer.y * 0.3 + this.rot.x;
    this.tilt.rotation.y = idleSpin + this.pointer.x * 0.45 + this.rot.y;
    this.camera.position.x = damp(this.camera.position.x, this.pointer.x * 0.35, 2, dt);
    this.camera.position.y = damp(this.camera.position.y, this.pointer.y * 0.25, 2, dt);
    this.camera.lookAt(0, 0, 0);
    this.dust.position.x = -this.pointer.x * 0.8;
    this.dust.position.y = -this.pointer.y * 0.5;

    // Follow the layout anchor (home hero / JARVIS stage)
    if (this.anchor) this.updateLayoutTarget();
    if (this.layoutTarget) {
      const lt = this.layoutTarget;
      this.layout.x = damp(this.layout.x, lt.x, 4.5, dt);
      this.layout.y = damp(this.layout.y, lt.y, 4.5, dt);
      this.layout.s = damp(this.layout.s, lt.s, 4.5, dt);
    }
    const breathe = 1 + Math.sin(this.time * 1.4) * 0.012 * motion;
    const listenPulse = this.state === "listening" ? 1 + Math.sin(this.time * 6.8) * 0.01 * motion : 1;
    const s = this.layout.s;
    this.root.position.set(this.layout.x, this.layout.y, 0);
    this.root.scale.setScalar(s);
    this.shell.scale.setScalar(breathe * listenPulse * (1 + L * 0.075));
    this.plasma.scale.setScalar(1 + L * 0.22 + Math.sin(this.time * 2.1) * 0.03 * motion);
    this.waves.position.set(this.layout.x, this.layout.y, 0);

    // Error flicker
    const flicker = this.state === "error" ? 0.85 + 0.15 * Math.sin(this.time * 23) * Math.sin(this.time * 7.3) : 1;
    this.uniforms.glow.value = P.glow * flicker * this.focus * (1 + this.hover * 0.15) * (1 + L * 0.15);
    this.uniforms.level.value = L;
    this.uniforms.time.value = this.time;

    // Shell
    const sh = this.shellMat.uniforms;
    sh.uPhase.value = ph.shell;
    sh.uAmp.value = P.amp + L * 0.1;
    sh.uFreq.value = P.freq;
    sh.uScan.value = P.scan;
    sh.uSweep.value = ph.sweep * 2;
    this.plasmaMat.uniforms.uPhase.value = ph.shell * 1.6;
    this.latticeMat.uniforms.uPhase.value = ph.lattice;
    this.latticeMat.uniforms.uAlpha.value = 0.36 + P.scan * 0.3 + L * 0.3;
    this.nodeMat.uniforms.uPhase.value = ph.lattice;
    this.lattice.rotation.y = -ph.ring * 0.15;
    this.nodes.rotation.y = this.lattice.rotation.y;

    // Rings
    for (const ring of this.rings) {
      ring.mesh.rotation.z = ph.ring * ring.spec.speed * 4;
      ring.mesh.material.uniforms.uAlpha.value = ring.base * (0.75 + P.scan * 0.4 + L * 0.5) * this.focus;
    }

    // Particles
    const ou = this.orbitMat.uniforms;
    ou.uOrbit.value = ph.orbit;
    ou.uSwirl.value = P.swirl;
    ou.uPush.value = P.push;
    ou.uAlpha.value = P.alpha * this.focus;
    ou.uScale.value = s;
    ou.uCoreDist.value = this.camera.position.distanceTo(this.root.position);

    // Light waves
    for (const m of this.waveMats) {
      m.uniforms.uPhase.value = ph.wave;
      m.uniforms.uAmp.value = (P.wave + L * 1.6) * 1.1;
      m.uniforms.uScaleY.value = s;
      m.uniforms.uSigma.value = 2.6 * Math.max(0.6, s);
      m.uniforms.uAlpha.value = (0.3 + P.wave * 0.5 + L * 0.4) * this.focus;
      m.uniforms.uFar.value = this.focus < 1 ? 0.03 : 0.12;
    }

    // Halo
    this.glowMat.uniforms.uIntensity.value = (P.halo + L * 0.35 + this.hover * 0.15) * flicker * this.focus;

    // Shockwaves
    for (const sw of this.shocks) {
      if (sw.t >= 1) continue;
      sw.t = Math.min(1, sw.t + dt / sw.life);
      const e = 1 - Math.pow(1 - sw.t, 3);
      const sc = 1.15 + e * (sw.max - 1.15);
      sw.mesh.scale.setScalar(sc);
      sw.mat.uniforms.uAlpha.value = (1 - sw.t) * (sw.strength || 0.6) * 0.8;
      if (sw.t >= 1) sw.mesh.visible = false;
    }

    // When the core has scrolled out of view only the dust remains visible,
    // so render at a fraction of the frame rate.
    const r = this.anchorRect;
    const offscreen = r && this.viewport && (r.bottom < -80 || r.top > this.viewport.h + 80);
    this.skip = offscreen ? (this.skip + 1) % 6 : 0;
    if (this.skip === 0) this.renderer.render(this.scene, this.camera);
    if (!offscreen) this.adaptQuality(now, dt);
  }

  // Lower the pixel ratio (then particle count) when frames are slow.
  adaptQuality(now, dt) {
    this.frameTimes.push(dt);
    if (this.frameTimes.length > 120) this.frameTimes.shift();
    if (now - this.lastQualityCheck < 2500 || this.frameTimes.length < 60) return;
    this.lastQualityCheck = now;
    const avg = this.frameTimes.reduce((a, b) => a + b, 0) / this.frameTimes.length;
    if (avg > 1 / 40) {
      if (this.dpr > 1) {
        this.dpr = Math.max(1, Math.round((this.dpr - 0.25) * 100) / 100);
        this.renderer.setPixelRatio(this.dpr);
        this.renderer.setSize(this.viewport.w, this.viewport.h, false);
        this.uniforms.dpr.value = this.dpr;
      } else {
        const g = this.orbits.geometry;
        const current = g.drawRange.count === Infinity ? this.particleCount : g.drawRange.count;
        g.setDrawRange(0, Math.max(600, Math.floor(current * 0.7)));
      }
      this.frameTimes.length = 0;
    }
  }

  dispose() {
    this.stop();
    window.removeEventListener("resize", this.onResize);
    window.visualViewport?.removeEventListener("resize", this.onResize);
    window.removeEventListener("pointermove", this.onPointer);
    document.removeEventListener("visibilitychange", this.onVisibility);
    this.scene.traverse((obj) => {
      obj.geometry?.dispose();
      obj.material?.dispose();
    });
    this.renderer.dispose();
  }
}

// Same interface as AICore, driving the CSS orb when WebGL is unavailable.
export class FallbackCore {
  constructor() {
    this.el = document.querySelector(".core-fallback");
    this.state = "idle";
    this.onResize = () => this.place();
    window.addEventListener("resize", this.onResize, { passive: true });
    window.addEventListener("scroll", this.onResize, { passive: true });
  }
  setAnchor(el) {
    this.anchor = el;
    this.place();
  }
  place() {
    if (!this.anchor || !this.el) return;
    const r = this.anchor.getBoundingClientRect();
    const size = Math.min(r.width, r.height) * 0.62;
    this.el.style.setProperty("--fx", `${r.left + r.width / 2}px`);
    this.el.style.setProperty("--fy", `${r.top + r.height / 2}px`);
    this.el.style.setProperty("--fs", `${size}px`);
  }
  setState(state) {
    this.state = state;
    if (this.el) this.el.dataset.state = state;
  }
  dragBy() {}
  emitWave() {}
  start() {}
  stop() {}
}
