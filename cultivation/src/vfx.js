// Visual effects: a pooled additive particle field, short-lived meshes (shockwaves, spikes, flashes),
// a procedurally drawn formation-circle texture, and the meshes for every projectile style.
import * as THREE from 'three';
import { rockTextures } from './textures.js';
import { boulderGeometry } from './shapes.js';
import { SUN_DIR } from './world.js';

const tmpColor = new THREE.Color();
export const hdr = (hex, k = 2.2) => new THREE.Color(hex).multiplyScalar(k);

// --- particles ------------------------------------------------------------------------------------------------------
// Each particle is drawn from one of four sprites in an atlas: a soft glow, a tongue of flame (hot at its core), a
// billow of smoke and a spark. Fire-coloured particles become flames or sparks; dark, dull ones (dust, ash, mud,
// smoke) go to a second system with ordinary blending, so they darken what is behind them instead of glowing.
export const KIND = { glow: 0, flame: 1, smoke: 2, spark: 3 };

// Value noise for the sprites.
function noise2(seed) {
  const h = (x, y) => { const n = Math.sin(x * 127.1 + y * 311.7 + seed * 74.7) * 43758.5453; return n - Math.floor(n); };
  const sm = t => t * t * (3 - 2 * t);
  const v = (x, y) => { const ix = Math.floor(x), iy = Math.floor(y), fx = sm(x - ix), fy = sm(y - iy);
    return (h(ix, iy) * (1 - fx) + h(ix + 1, iy) * fx) * (1 - fy) + (h(ix, iy + 1) * (1 - fx) + h(ix + 1, iy + 1) * fx) * fy; };
  return (x, y, o = 4) => { let a = 0, w = 0.5, f = 1; for (let i = 0; i < o; i++) { a += v(x * f, y * f) * w; w *= 0.5; f *= 2.03; } return a / (1 - 0.5 ** o); };
}
// Draw a sprite per pixel: fn(u, v) in -1..1 (v up) returns [heat 0..1, alpha 0..1].
function paint(g, ox, oy, S, fn) {
  const img = g.createImageData(S, S), d = img.data;
  for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
    const u = (x + 0.5) / S * 2 - 1, v = 1 - (y + 0.5) / S * 2, [heat, a] = fn(u, v), i = (y * S + x) * 4;
    const k = Math.max(0, Math.min(1, heat)); d[i] = k * 255; d[i + 1] = k * 255; d[i + 2] = k * 255; d[i + 3] = Math.max(0, Math.min(1, a)) * 255;
  }
  g.putImageData(img, ox, oy);
}
const sstep = (a, b, x) => { const t = Math.max(0, Math.min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
let ATLAS = null;
export function particleAtlas() {
  if (ATLAS) return ATLAS;
  const S = 128, c = document.createElement('canvas'); c.width = c.height = S * 2; const g = c.getContext('2d');
  const n1 = noise2(1), n2 = noise2(2), n3 = noise2(3);
  // Glow: a soft round light.
  paint(g, 0, 0, S, (u, v) => { const r = Math.hypot(u, v) / 0.92; const a = Math.max(0, 1 - r) ** 2; return [a, a]; });
  // Flame: a teardrop tongue with ragged, licking edges, white-hot at the root.
  paint(g, S, 0, S, (u, v) => {
    const y = (v + 0.85) / 1.75, w = 0.5 * Math.sqrt(Math.max(0, y)) * (1 - y) ** 0.7 * 1.6 + 0.02;
    const nz = n1(u * 2.6 + 3, v * 2.2 - y * 1.5, 4), dx = Math.abs(u + (nz - 0.5) * 0.35 * y) / Math.max(0.02, w);
    const body = sstep(1.05, 0.55, dx + (nz - 0.5) * 0.9) * sstep(1.0, 0.85, y) * sstep(-0.05, 0.12, y);
    const heat = body * sstep(0.95, 0.15, y + dx * 0.55) ;
    return [heat, body * (0.55 + 0.45 * nz)];
  });
  // Smoke: a billowing puff, lumpy at the edges.
  paint(g, 0, S, S, (u, v) => {
    const r = Math.hypot(u, v), nz = n2(u * 2.2 + 7, v * 2.2 + 1, 5), lump = n3(u * 4.5, v * 4.5, 3);
    const a = sstep(0.95, 0.25, r + (nz - 0.5) * 0.75) * (0.55 + 0.45 * lump);
    return [0.35 + 0.65 * sstep(-0.6, 0.8, v + (nz - 0.5)), a];
  });
  // Spark: a hot point with a faint cross.
  paint(g, S, S, S, (u, v) => { const r = Math.hypot(u, v); const core = Math.exp(-r * r * 60), star = Math.exp(-Math.abs(u * v) * 900) * Math.max(0, 1 - r) * 0.6; const a = Math.min(1, core + star + Math.max(0, 1 - r / 0.6) ** 3 * 0.35); return [Math.min(1, core * 1.5 + star), a]; });
  ATLAS = new THREE.CanvasTexture(c); ATLAS.colorSpace = THREE.NoColorSpace; ATLAS.generateMipmaps = false; ATLAS.minFilter = THREE.LinearFilter;
  return ATLAS;
}
const ATLAS_UV = `vec2 atlasUv(vec2 pc, float rot, float kind){
    vec2 q = pc - 0.5; float c = cos(rot), s = sin(rot); q = vec2(c * q.x - s * q.y, s * q.x + c * q.y) + 0.5;
    q = clamp(q, 0.004, 0.996); q.y = 1.0 - q.y;
    return q * 0.5 + vec2(mod(kind, 2.0) * 0.5, 0.5 - floor(kind / 2.0 + 0.01) * 0.5); }
  float pHash(vec2 p){ p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
  float pNoise(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
    return mix(mix(pHash(i), pHash(i + vec2(1.0, 0.0)), f.x), mix(pHash(i + vec2(0.0, 1.0)), pHash(i + vec2(1.0, 1.0)), f.x), f.y); }
  float pFbm(vec2 p){ float v = 0.0, a = 0.5; for (int i = 0; i < 4; i++) { v += a * pNoise(p); p = p * 2.04 + vec2(3.1, 1.7); a *= 0.5; } return v; }
  // Physical blackbody temperature ramp: soot -> deep crimson -> orange -> blinding gold-white core.
  vec3 blackbody(float t){
    t = clamp(t, 0.0, 1.0);
    vec3 c0 = vec3(0.05, 0.02, 0.015), c1 = vec3(0.75, 0.09, 0.01), c2 = vec3(1.55, 0.52, 0.05), c3 = vec3(2.8, 1.95, 0.85), c4 = vec3(4.2, 3.8, 3.1);
    if (t < 0.28) return mix(c0, c1, t / 0.28);
    if (t < 0.58) return mix(c1, c2, (t - 0.28) / 0.30);
    if (t < 0.84) return mix(c2, c3, (t - 0.58) / 0.26);
    return mix(c3, c4, (t - 0.84) / 0.16);
  }`;

// Reading a frame of a baked 8x8 flipbook (see tools/bake_flipbooks.py), blending to the next for smooth motion.
const FLIP_GLSL = `vec4 flipAt(sampler2D t, vec2 pc, float i){ i = mod(i, 64.0); float fx = mod(i, 8.0), fy = floor(i / 8.0);
      pc = clamp(pc, 0.008, 0.992); return texture2D(t, vec2((fx + pc.x) / 8.0, 1.0 - (fy + pc.y) / 8.0)); }
    vec4 flip(sampler2D t, vec2 pc, float fr, bool loop){ if (!loop) fr = clamp(fr, 0.0, 62.999); float f0 = floor(fr); return mix(flipAt(t, pc, f0), flipAt(t, pc, f0 + 1.0), fr - f0); }`;
// The flipbooks load after the game starts; until then the particles draw their procedural look.
export function loadFlipbooks(particles, smoke, base = '../assets/cultivation/fx/') {
  const L = new THREE.TextureLoader();
  const prep = t => { t.colorSpace = THREE.NoColorSpace; t.generateMipmaps = true; t.minFilter = THREE.LinearMipmapLinearFilter; t.anisotropy = 4; return t; };
  L.load(base + 'fire.png', t => { particles.mat.uniforms.uFire.value = prep(t); particles.mat.uniforms.uFB.value = 1; });
  if (smoke) L.load(base + 'smoke.png', t => { smoke.mat.uniforms.uSmoke.value = prep(t); smoke.mat.uniforms.uFB.value = 1; });
}
export class Particles {
  constructor(scene, max = 12000) {
    this.max = max; this.cursor = 0; this.smoke = null;
    const g = new THREE.BufferGeometry();
    this.pos = new Float32Array(max * 3); this.col = new Float32Array(max * 3);
    this.size = new Float32Array(max); this.alpha = new Float32Array(max); this.kind = new Float32Array(max); this.rot = new Float32Array(max); this.spin = new Float32Array(max);
    this.vel = new Float32Array(max * 3); this.life = new Float32Array(max); this.maxLife = new Float32Array(max); this.age = new Float32Array(max); this.gy = new Float32Array(max);
    this.streaks = null; this.chunks = null; this.haze = null; this.ground = null;
    this.grav = new Float32Array(max); this.drag = new Float32Array(max); this.s0 = new Float32Array(max); this.s1 = new Float32Array(max);
    g.setAttribute('position', new THREE.BufferAttribute(this.pos, 3).setUsage(THREE.DynamicDrawUsage));
    g.setAttribute('color', new THREE.BufferAttribute(this.col, 3).setUsage(THREE.DynamicDrawUsage));
    g.setAttribute('size', new THREE.BufferAttribute(this.size, 1).setUsage(THREE.DynamicDrawUsage));
    g.setAttribute('alpha', new THREE.BufferAttribute(this.alpha, 1).setUsage(THREE.DynamicDrawUsage));
    g.setAttribute('kind', new THREE.BufferAttribute(this.kind, 1).setUsage(THREE.DynamicDrawUsage));
    g.setAttribute('rot', new THREE.BufferAttribute(this.rot, 1).setUsage(THREE.DynamicDrawUsage));
    g.setAttribute('age', new THREE.BufferAttribute(this.age, 1).setUsage(THREE.DynamicDrawUsage));
    g.setAttribute('gy', new THREE.BufferAttribute(this.gy, 1).setUsage(THREE.DynamicDrawUsage));
    this.geo = g;
    this.mat = new THREE.ShaderMaterial({
      uniforms: { uScale: { value: 600 }, uMap: { value: particleAtlas() }, uTime: { value: 0 }, uFire: { value: null }, uFB: { value: 0 } },
      vertexShader: `attribute float size; attribute float alpha; attribute vec3 color; attribute float kind; attribute float rot; attribute float age; attribute float gy;
        varying vec3 vColor; varying float vAlpha; varying float vKind; varying float vRot; varying float vAge; varying float vY; varying float vGy; varying float vSize; uniform float uScale; uniform float uFB;
        void main(){ vColor = color; vAlpha = alpha; vKind = kind; vRot = rot; vAge = age; vY = position.y; vGy = gy; vSize = size; vec4 mv = modelViewMatrix * vec4(position,1.0);
          gl_PointSize = (alpha > 0.0 && mv.z < -0.2) ? clamp(size * uScale / -mv.z * (kind > 0.5 && kind < 1.5 ? 1.35 + 0.35 * uFB : 1.0), 0.0, 512.0) : 0.0; gl_Position = projectionMatrix * mv; }`,
      fragmentShader: `varying vec3 vColor; varying float vAlpha; varying float vKind; varying float vRot; varying float vAge; varying float vY; varying float vGy; varying float vSize; uniform sampler2D uMap; uniform float uTime; uniform sampler2D uFire; uniform float uFB;
        ${ATLAS_UV}
        ${FLIP_GLSL}
        void main(){
          float flame = step(0.5, vKind) * step(vKind, 1.5);
          float spark = step(2.5, vKind);
          float a = 0.0;
          vec3 c = vColor;
          if (flame > 0.5 && uFB > 0.5) {
            // A flame from the simulated flipbook: real buoyant, curling fire, looping, each at its own point in the loop
            // (some mirrored) and cooling as it ages.
            float seed = vRot * 13.7;
            vec2 pc = gl_PointCoord; if (fract(seed * 0.37) > 0.5) pc.x = 1.0 - pc.x;
            vec4 f = flip(uFire, pc, uTime * 30.0 + fract(seed * 0.173) * 64.0, true);
            float temp = clamp(f.r * (0.86 - vAge * 0.45), 0.0, 1.0);
            a = f.a * vAlpha * smoothstep(0.04, 0.3, temp) * 0.9 * smoothstep(0.5, 0.3, length(gl_PointCoord - 0.5));
            vec3 bb = blackbody(temp);
            float warmFire = step(vColor.g, vColor.r * 1.05) * step(vColor.b, vColor.r * 0.65);
            c = mix(vColor * (0.45 + temp * 2.4) + vec3(1.0) * smoothstep(0.75, 1.0, temp) * 1.6, bb, warmFire);
          } else if (flame > 0.5) {
            // Live animated domain-warped turbulent fire with physical blackbody ramp (crisp licking tongues, not static blobs).
            vec2 q = gl_PointCoord * 2.0 - 1.0; q.y = -q.y;
            float seed = vRot * 13.7;
            float rise = uTime * 3.8 + vAge * 2.6;
            vec2 wp = q * 2.1 + vec2(seed, -rise);
            float warp = pFbm(wp * 1.15);
            float turb = pFbm(wp * 1.85 + vec2(warp * 1.4 - 0.7, -rise * 0.5));
            // Teardrop fire silhouette pinched toward the licking tip.
            float y01 = clamp((q.y + 0.88) / 1.78, 0.0, 1.0);
            float rad = abs(q.x + (warp - 0.5) * 0.55 * y01) / max(0.08, 0.78 * sqrt(max(0.0, y01)) * pow(max(0.0, 1.0 - y01), 0.55) + 0.06);
            float mask = smoothstep(1.18, 0.35, rad + (turb - 0.5) * 1.15) * smoothstep(1.0, 0.78, y01) * smoothstep(0.0, 0.14, y01);
            float temp = clamp(mask * (1.05 - y01 * 0.58) * (1.08 - vAge * 0.65) + (turb - 0.45) * 0.55, 0.0, 1.0);
            a = mask * vAlpha * smoothstep(0.06, 0.35, temp) * 0.82;
            vec3 bb = blackbody(temp);
            // Respect elemental flame tints (e.g. violet/blue/green flames) while keeping realistic orange fire true blackbody.
            float warmFire = step(vColor.g, vColor.r * 1.05) * step(vColor.b, vColor.r * 0.65);
            c = mix(vColor * (0.45 + temp * 2.4) + vec3(1.0) * smoothstep(0.75, 1.0, temp) * 1.6, bb, warmFire);
            c *= 0.92 + 0.16 * sin(uTime * 27.0 + seed);
          } else {
            vec4 t = texture2D(uMap, atlasUv(gl_PointCoord, vRot, vKind));
            a = t.a * vAlpha;
            c = vColor * mix(1.45, 2.2, spark);
          }
          // Soft where they meet the ground, instead of a hard line cut through the sprite.
          float fy = vY + (0.5 - gl_PointCoord.y) * vSize * 1.2;
          a *= mix(smoothstep(vGy - 0.02, vGy + 0.12 + vSize * 0.22, fy), 1.0, flame * 0.55);
          if (!(a >= 0.004)) discard;
          gl_FragColor = vec4(c, a); }`,
      transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
    });
    this.points = new THREE.Points(g, this.mat); this.points.frustumCulled = false;
    scene.add(this.points);
  }
  // kind: one of KIND, or left out to be read from the colour and size.
  emit(x, y, z, vx, vy, vz, color, size = 0.6, life = 0.6, grav = 0, drag = 0, sizeEnd = 0, kind) {
    tmpColor.set(color);
    if (kind === undefined) {
      tmpColor.getHSL(HSL);
      // Dark, dull colours are dust, ash, mud and smoke: drawn as smoke that darkens the scene.
      if (this.smoke && HSL.l < 0.48 && HSL.s < 0.55) {
        const falling = grav < -3;
        this.smoke.emit(x, y, z, vx, vy * (falling ? 1 : 0.6), vz, color, size * (falling ? 1.1 : 1.7), life * (falling ? 1.2 : 1.8), falling ? 0.4 : size * 1.2, falling ? grav : 0.8, falling ? Math.max(0.3, drag) : 1.4);
        return;
      }
      // Fire's colours are fully saturated reds, oranges and ambers; Earth's ochre and Metal's pale gold are not.
      const fiery = (HSL.h < 0.14 || HSL.h > 0.96) && HSL.s > 0.9 && HSL.l > 0.3 && HSL.l < 0.75;
      kind = size < 0.22 ? KIND.spark : fiery ? KIND.flame : KIND.glow;
    }
    // Nothing in the valley is a floating ball of coloured light. A big soft ball of colour is a breath of vapour or dust
    // with a little of that colour in it; a small one is a speck of real stuff (a petal, pollen, a snowflake, a grain)
    // that takes the light instead of giving it.
    if (kind === KIND.glow) {
      tmpColor.getHSL(HSL);
      if (size >= 0.35 && this.smoke) { tmpColor.setHSL(HSL.h, HSL.s * 0.3, Math.min(0.86, 0.5 + HSL.l * 0.35)); this.smoke.emit(x, y, z, vx, vy, vz, tmpColor.getHex(), size * 1.2, life * 1.5, size * 1.3, 0.3, Math.max(1.2, drag)); return; }
      if (this.chunks) { this.chunks.emit(x, y, z, vx, vy, vz, tmpColor.getHex(), Math.min(size, 0.3), life * 1.2, grav, drag); return; }
    }
    // Sparks are drawn as streaks along their flight, and bounce where they land.
    if (kind === KIND.spark && this.streaks) { this.streaks.emit(x, y, z, vx, vy, vz, color, size, life, grav, drag); return; }
    // Flames make the air above them shimmer.
    if (kind === KIND.flame && this.haze && size > 0.4 && Math.random() < 0.22) this.haze.heat(x, y + size * 0.6, z, size * 1.8, life * 1.6, 1);
    const i = this.cursor; this.cursor = (this.cursor + 1) % this.max;
    const i3 = i * 3;
    this.pos[i3] = x; this.pos[i3 + 1] = y; this.pos[i3 + 2] = z;
    this.vel[i3] = vx; this.vel[i3 + 1] = vy; this.vel[i3 + 2] = vz;
    this.col[i3] = tmpColor.r; this.col[i3 + 1] = tmpColor.g; this.col[i3 + 2] = tmpColor.b;
    this.life[i] = life; this.maxLife[i] = life; this.grav[i] = grav; this.drag[i] = drag;
    this.s0[i] = size; this.s1[i] = sizeEnd; this.size[i] = size; this.alpha[i] = 1; this.kind[i] = kind; this.age[i] = 0;
    this.gy[i] = this.ground ? this.ground(x, z) : -1e4;
    // Flames lick upward with a little sway; everything else turns as it goes.
    this.rot[i] = kind === KIND.flame ? (Math.random() - 0.5) * 0.7 : Math.random() * 6.28; this.spin[i] = (Math.random() - 0.5) * (kind === KIND.flame ? 1.5 : 3);
  }
  // A radial burst on the ground plane (plus upward spread).
  // Heights are measured from the ground under p unless abs is set.
  burst(p, color, count = 20, speed = 6, { y = 0.6, size = 0.7, life = 0.6, up = 0.5, grav = -4, drag = 2, spread = 0.3, abs = false } = {}) {
    if (!abs && this.ground) y += this.ground(p.x, p.z);
    for (let k = 0; k < count; k++) {
      const a = Math.random() * Math.PI * 2, s = speed * (0.35 + Math.random() * 0.65);
      this.emit(p.x + (Math.random() - 0.5) * spread, y, p.z + (Math.random() - 0.5) * spread, Math.cos(a) * s, (Math.random() * up + up * 0.3) * s, Math.sin(a) * s,
        Array.isArray(color) ? color[k % color.length] : color, size * (0.6 + Math.random() * 0.6), life * (0.6 + Math.random() * 0.6), grav, drag, 0);
    }
  }
  // A ring of dust thrown up and out along the ground by a blast.
  dust(p, r, { color = 0x8f826c, count = 0, up = 1.2, life = 1.6 } = {}) {
    if (!this.smoke) return;
    const n = count || Math.round(8 + r * 5), gy = this.ground ? this.ground(p.x, p.z) : 0;
    for (let k = 0; k < n; k++) {
      const a = Math.random() * Math.PI * 2, d = r * (0.2 + Math.random() * 0.6), sp = r * (0.9 + Math.random() * 1.2);
      tmpColor.set(color).multiplyScalar(0.8 + Math.random() * 0.35);
      this.smoke.emit(p.x + Math.cos(a) * d, gy + 0.3 + Math.random() * 0.6, p.z + Math.sin(a) * d, Math.cos(a) * sp, up * (0.5 + Math.random()), Math.sin(a) * sp,
        tmpColor.getHex(), 0.8 + r * 0.25 * Math.random() + r * 0.2, life * (0.7 + Math.random() * 0.6), 0.6 + r * 0.35, 0.2, 2.2);
    }
  }
  update(dt) {
    const { pos, vel, life, maxLife, grav, drag, size, s0, s1, alpha, rot, spin, age, kind, col } = this;
    this.mat.uniforms.uTime.value += dt; let smokes = 0;
    for (let i = 0; i < this.max; i++) {
      if (life[i] <= 0) { if (alpha[i] !== 0) alpha[i] = 0; continue; }
      life[i] -= dt;
      // A big flame of fire's colours leaves a puff of smoke, still glowing from below, where it burns out.
      if (life[i] <= 0 && kind[i] === KIND.flame && s0[i] > 0.5 && this.smoke && smokes < 6 && col[i * 3] > col[i * 3 + 1] && col[i * 3] > col[i * 3 + 2] * 1.6 && Math.random() < 0.4) {
        smokes++; const i3 = i * 3, g = 0.16 + Math.random() * 0.1;
        this.smoke.emit(pos[i3], pos[i3 + 1], pos[i3 + 2], vel[i3] * 0.3, 0.8 + Math.random(), vel[i3 + 2] * 0.3, tmpColor.setRGB(g, g * 0.92, g * 0.86).getHex(), s0[i] * 1.3, 1.6 + Math.random() * 1.4, s0[i] * 0.9, 0.7, 1.2, 1);
      }
      const i3 = i * 3, k = Math.max(0, 1 - drag[i] * dt);
      vel[i3] *= k; vel[i3 + 1] = vel[i3 + 1] * k + grav[i] * dt; vel[i3 + 2] *= k;
      pos[i3] += vel[i3] * dt; pos[i3 + 1] += vel[i3 + 1] * dt; pos[i3 + 2] += vel[i3 + 2] * dt;
      rot[i] += spin[i] * dt;
      const t = Math.max(0, life[i] / maxLife[i]);
      size[i] = s1[i] + (s0[i] - s1[i]) * t; alpha[i] = Math.min(1, t * 2.2); age[i] = 1 - t;
    }
    for (const n of ['position', 'color', 'size', 'alpha', 'kind', 'rot', 'age', 'gy']) this.geo.attributes[n].needsUpdate = true;
    this.smoke?.update(dt); this.streaks?.update(dt); this.chunks?.update(dt); this.ribbons?.update(dt);
  }
}
const HSL = {};

// Trails. A thing that flies fast is seen as a streak: the eye keeps where it was a moment ago. A ribbon follows the
// thing through the air, turned to face the camera, widest and densest at the head and thinning and fading toward
// its tail, and when the thing is gone what is left of the streak fades out where it lies.
//   glow: light (fire, lightning, qi), added to what is behind it; otherwise matter (spray, dust, air), laid over it.
const RIB_N = 28;
export class Ribbons {
  constructor(scene) {
    this.scene = scene; this.list = []; this.camera = null;
    const mk = add => new THREE.ShaderMaterial({
      vertexShader: `attribute vec4 rc; attribute vec2 ruv; varying vec4 vC; varying vec2 vUv;
        void main(){ vC = rc; vUv = ruv; vec4 mv = viewMatrix * vec4(position, 1.0); vC.a *= smoothstep(1.2, 4.0, -mv.z); gl_Position = projectionMatrix * mv; }`,
      fragmentShader: `varying vec4 vC; varying vec2 vUv; uniform float uTime;
        float h(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
        float n(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(h(i), h(i + vec2(1, 0)), f.x), mix(h(i + vec2(0, 1)), h(i + vec2(1, 1)), f.x), f.y); }
        void main(){
          // Soft across its width; broken up along its length, the broken parts sliding back as the streak is drawn.
          float across = 1.0 - abs(vUv.y * 2.0 - 1.0);
          float body = pow(max(across, 0.0), 1.6);
          float grain = 0.55 + 0.45 * n(vec2(vUv.x * 9.0 - uTime * 6.0, vUv.y * 3.0)) * n(vec2(vUv.x * 23.0 + uTime * 3.0, vUv.y * 5.0 + 3.0));
          float a = vC.a * body * mix(1.0, grain, smoothstep(0.08, 0.6, vUv.x));
          if (!(a >= 0.004)) discard;
          // The heart of a light streak runs hotter than its edges.
          vec3 c = vC.rgb * (1.0 + ${add ? '0.9' : '0.15'} * pow(across, 6.0));
          gl_FragColor = vec4(c, a);
        }`,
      uniforms: { uTime: { value: 0 } }, transparent: true, depthWrite: false, side: THREE.DoubleSide,
      blending: add ? THREE.AdditiveBlending : THREE.NormalBlending,
    });
    this.mats = { glow: mk(true), matter: mk(false) };
    const idx = []; for (let i = 0; i < RIB_N - 1; i++) { const a = i * 2; idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); } this.index = idx;
  }
  // o: { color, width, length (metres of streak), glow, k (brightness), opacity, fade (s after the thing is gone), taper }
  follow(obj, o = {}) {
    const g = new THREE.BufferGeometry(), N = RIB_N;
    g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(N * 6), 3).setUsage(THREE.DynamicDrawUsage));
    g.setAttribute('rc', new THREE.BufferAttribute(new Float32Array(N * 8), 4).setUsage(THREE.DynamicDrawUsage));
    g.setAttribute('ruv', new THREE.BufferAttribute(new Float32Array(N * 4), 2).setUsage(THREE.DynamicDrawUsage));
    g.setIndex(this.index);
    const m = new THREE.Mesh(g, o.glow ? this.mats.glow : this.mats.matter); m.frustumCulled = false; m.renderOrder = o.glow ? 5 : 3;
    const c = new THREE.Color(o.color ?? 0xffffff).multiplyScalar(o.k ?? 1);
    const r = { obj, mesh: m, pts: [], col: c, w: o.width ?? 0.3, len: o.length ?? 4, op: o.opacity ?? 0.8, fade: o.fade ?? 0.35, taper: o.taper ?? 1, gone: 0, wob: o.wobble || 0, t: Math.random() * 10, rise: o.rise || 0 };
    this.scene.add(m); this.list.push(r); return r;
  }
  update(dt) {
    this.mats.glow.uniforms.uTime.value += dt; this.mats.matter.uniforms.uTime.value += dt;
    const cam = this.camera?.position; if (!cam) return;
    const P = new THREE.Vector3(), T = new THREE.Vector3(), V = new THREE.Vector3(), S = new THREE.Vector3();
    for (let i = this.list.length - 1; i >= 0; i--) {
      const r = this.list[i]; r.t += dt;
      if (r.obj?.parent && r.obj.visible === false && !r.pts.length) continue; // not let loose yet
      const alive = r.obj && r.obj.parent && r.obj.visible !== false && !r.stop;
      if (alive) {
        r.obj.getWorldPosition(P);
        const last = r.pts[0];
        if (!last || last.p.distanceToSquared(P) > 0.0004) r.pts.unshift({ p: P.clone(), age: 0 });
        else last.p.copy(P);
      } else r.gone += dt;
      // Drop the tail past the streak's length; let the old points drift up a little (hot air, spray settling).
      let d = 0;
      for (let k = 0; k < r.pts.length; k++) { const q = r.pts[k]; q.age += dt; if (r.rise) q.p.y += r.rise * dt; if (k > 0) d += q.p.distanceTo(r.pts[k - 1].p); if (d > r.len || k >= RIB_N - 1) { r.pts.length = k + 1; break; } }
      const life = alive ? 1 : Math.max(0, 1 - r.gone / r.fade);
      if (life <= 0 || (!alive && r.pts.length < 2)) { this.scene.remove(r.mesh); r.mesh.geometry.dispose(); this.list.splice(i, 1); continue; }
      const pa = r.mesh.geometry.attributes.position.array, ca = r.mesh.geometry.attributes.rc.array, ua = r.mesh.geometry.attributes.ruv.array, n = r.pts.length;
      let run = 0;
      for (let k = 0; k < RIB_N; k++) {
        const q = r.pts[Math.min(k, n - 1)], prev = r.pts[Math.max(0, Math.min(k, n - 1) - 1)], next = r.pts[Math.min(n - 1, k + 1)];
        if (k > 0 && k < n) run += q.p.distanceTo(r.pts[k - 1].p);
        const u = Math.min(1, run / r.len);
        T.subVectors(prev.p, next.p); if (T.lengthSq() < 1e-8) T.set(0, 0, 1); T.normalize();
        V.subVectors(cam, q.p).normalize(); S.crossVectors(T, V); if (S.lengthSq() < 1e-8) S.set(0, 1, 0); S.normalize();
        const wob = r.wob ? Math.sin(r.t * 9 - run * 3) * r.wob * u : 0;
        const w = r.w * (1 - u * r.taper * 0.85) * (k >= n ? 0 : 1) * (0.6 + 0.4 * life);
        const j = k * 6;
        pa[j] = q.p.x + S.x * (w + wob); pa[j + 1] = q.p.y + S.y * (w + wob); pa[j + 2] = q.p.z + S.z * (w + wob);
        pa[j + 3] = q.p.x - S.x * (w - wob); pa[j + 4] = q.p.y - S.y * (w - wob); pa[j + 5] = q.p.z - S.z * (w - wob);
        const a = r.op * life * (1 - u) ** 1.3 * Math.min(1, run / (r.w * 2 + 0.05) + 0.25) * (k >= n ? 0 : 1);
        for (const s of [0, 4]) { ca[k * 8 + s] = r.col.r; ca[k * 8 + s + 1] = r.col.g; ca[k * 8 + s + 2] = r.col.b; ca[k * 8 + s + 3] = a; }
        ua[k * 4] = u; ua[k * 4 + 1] = 0; ua[k * 4 + 2] = u; ua[k * 4 + 3] = 1;
      }
      const at = r.mesh.geometry.attributes; at.position.needsUpdate = at.rc.needsUpdate = at.ruv.needsUpdate = true;
    }
  }
}

// Dust and smoke: soft billows with ordinary blending, so they darken what is behind them, lit from above and
// turning slowly as they rise, spread and thin.
export class Smoke {
  constructor(scene, max = 4000) {
    this.max = max; this.i = 0;
    const g = new THREE.BufferGeometry();
    this.pos = new Float32Array(max * 3); this.vel = new Float32Array(max * 3); this.col = new Float32Array(max * 3);
    this.size = new Float32Array(max); this.alpha = new Float32Array(max); this.life = new Float32Array(max); this.max0 = new Float32Array(max); this.grow = new Float32Array(max);
    this.rot = new Float32Array(max); this.spin = new Float32Array(max); this.buoy = new Float32Array(max); this.drag = new Float32Array(max);
    this.warm = new Float32Array(max); this.gy = new Float32Array(max); this.age = new Float32Array(max); this.ground = null;
    g.setAttribute('position', new THREE.BufferAttribute(this.pos, 3).setUsage(THREE.DynamicDrawUsage));
    g.setAttribute('color', new THREE.BufferAttribute(this.col, 3).setUsage(THREE.DynamicDrawUsage));
    g.setAttribute('size', new THREE.BufferAttribute(this.size, 1).setUsage(THREE.DynamicDrawUsage));
    g.setAttribute('alpha', new THREE.BufferAttribute(this.alpha, 1).setUsage(THREE.DynamicDrawUsage));
    g.setAttribute('rot', new THREE.BufferAttribute(this.rot, 1).setUsage(THREE.DynamicDrawUsage));
    g.setAttribute('warm', new THREE.BufferAttribute(this.warm, 1).setUsage(THREE.DynamicDrawUsage));
    g.setAttribute('gy', new THREE.BufferAttribute(this.gy, 1).setUsage(THREE.DynamicDrawUsage));
    g.setAttribute('age', new THREE.BufferAttribute(this.age, 1).setUsage(THREE.DynamicDrawUsage));
    this.mat = new THREE.ShaderMaterial({
      uniforms: { uScale: { value: 600 }, uMap: { value: particleAtlas() }, uSun: { value: new THREE.Vector3(0.4, 0.8, 0.3) }, uTime: { value: 0 }, uSmoke: { value: null }, uFB: { value: 0 } },
      vertexShader: `attribute float size; attribute float alpha; attribute vec3 color; attribute float rot; attribute float warm; attribute float gy; attribute float age;
        varying vec3 vC; varying float vA; varying float vRot; varying float vWarm; varying float vY; varying float vGy; varying float vSize; varying vec2 vSun; varying float vAge; uniform float uScale; uniform vec3 uSun;
        void main(){ vAge = age; vC = color; vA = alpha; vRot = rot; vWarm = warm; vY = position.y; vGy = gy; vSize = size; vec4 mv = modelViewMatrix * vec4(position, 1.0);
          vec3 s = mat3(viewMatrix) * uSun; vSun = normalize(vec2(s.x, -s.y) + 1e-4);
          vA *= smoothstep(0.8, 3.5, -mv.z - size * 0.5);
          gl_PointSize = (alpha > 0.0 && mv.z < -0.2) ? clamp(size * uScale / -mv.z, 0.0, 512.0) : 0.0; gl_Position = projectionMatrix * mv; }`,
      fragmentShader: `varying vec3 vC; varying float vA; varying float vRot; varying float vWarm; varying float vY; varying float vGy; varying float vSize; varying vec2 vSun; varying float vAge; uniform sampler2D uMap; uniform float uTime; uniform sampler2D uSmoke; uniform float uFB;
        ${ATLAS_UV}
        ${FLIP_GLSL}
        void main(){
          if (uFB > 0.5) {
            // A puff from the simulated flipbook, played over the puff's life: dense and round at birth, curling apart
            // as it ages. Its light is the light that reached each point from above through the smoke over it.
            vec2 pc = gl_PointCoord; if (fract(vRot * 1.37) > 0.5) pc.x = 1.0 - pc.x;
            float seed = fract(vRot * 0.61);
            vec4 f = flip(uSmoke, pc, 4.0 + (vAge * 0.85 + seed * 0.15) * 58.0, false);
            float edge = smoothstep(0.5, 0.26, length(gl_PointCoord - 0.5));
            float a = pow(f.a, 1.25) * vA * 1.1 * edge;
            float fy = vY + (0.5 - gl_PointCoord.y) * vSize * 1.1;
            a *= smoothstep(vGy - 0.05, vGy + 0.2 + vSize * 0.3, fy);
            if (!(a >= 0.005)) discard;
            vec2 q = gl_PointCoord - 0.5;
            float sun = clamp(0.45 + dot(q, vSun) * 1.4, 0.0, 1.0);
            float lit = 0.3 + 0.55 * f.r * (0.6 + 0.4 * sun) + 0.22 * f.g * sun;
            vec3 c = vC * lit * mix(vec3(0.86, 0.90, 0.96), vec3(1.08, 1.03, 0.96), f.r);
            c += blackbody(0.35 + 0.4 * f.g) * vWarm * (0.2 + 0.7 * f.g * (1.0 - f.r * 0.5)) * smoothstep(0.25, 0.75, f.a);
            gl_FragColor = vec4(c, a); return;
          }
          vec2 q = gl_PointCoord - 0.5;
          float cs = cos(vRot), sn = sin(vRot);
          vec2 qr = vec2(cs * q.x - sn * q.y, sn * q.x + cs * q.y);
          float r = length(q) * 2.0;
          if (r > 1.0) discard;
          // Live animated curling volumetric smoke wisps with Beer-Lambert-style self-shadowing & internal fire scatter.
          vec2 np = qr * 3.4 + vec2(vRot * 3.7, -uTime * 0.45);
          float w1 = pFbm(np);
          float dens = pFbm(np * 1.45 + vec2(w1 * 1.1, -w1 * 0.9));
          float billow = smoothstep(0.96, 0.22, r + (dens - 0.48) * 0.85);
          float a = billow * (0.58 + 0.42 * dens) * vA;
          float fy = vY + (0.5 - gl_PointCoord.y) * vSize * 1.1;
          a *= smoothstep(vGy - 0.05, vGy + 0.2 + vSize * 0.3, fy);
          if (!(a >= 0.005)) discard;
          float sun = clamp(0.5 + dot(q, vSun) * 1.9 + (dens - 0.5) * 0.55, 0.0, 1.0);
          float rim = pow(clamp(1.0 - billow, 0.0, 1.0), 1.6) * (0.35 + 0.65 * sun);
          // Deep shaded core + warm sunlit upper billows + subtle silver-lining rim.
          float lit = 0.26 + 0.68 * sun * (0.55 + 0.45 * dens) + 0.22 * (0.5 - gl_PointCoord.y) + rim * 0.45;
          vec3 c = vC * lit * mix(vec3(0.86, 0.90, 0.96), vec3(1.08, 1.03, 0.96), sun);
          // Firelight scattering through thin billowing crevices when over an active blast or fire.
          float crevice = smoothstep(0.32, 0.82, 1.0 - dens) * smoothstep(-0.4, 0.5, gl_PointCoord.y);
          c += blackbody(0.35 + 0.48 * crevice) * vWarm * (0.45 + 1.15 * crevice);
          gl_FragColor = vec4(c, a); }`,
      transparent: true, depthWrite: false,
    });
    this.points = new THREE.Points(g, this.mat); this.points.frustumCulled = false; this.points.renderOrder = 2; scene.add(this.points);
  }
  // buoy: upward acceleration (negative falls); drag: how quickly it slows.
  emit(x, y, z, vx, vy, vz, color, size, life, grow = 2, buoy = 0.6, drag = 1.6, warm = 0) {
    const i = this.i, i3 = i * 3; this.i = (this.i + 1) % this.max;
    this.warm[i] = warm * 0.6; this.gy[i] = this.ground ? this.ground(x, z) : -1e4;
    this.pos[i3] = x; this.pos[i3 + 1] = y; this.pos[i3 + 2] = z; this.vel[i3] = vx; this.vel[i3 + 1] = vy; this.vel[i3 + 2] = vz;
    tmpColor.set(color); this.col[i3] = tmpColor.r; this.col[i3 + 1] = tmpColor.g; this.col[i3 + 2] = tmpColor.b;
    this.size[i] = size; this.life[i] = life; this.max0[i] = life; this.grow[i] = grow; this.buoy[i] = buoy; this.drag[i] = drag;
    this.rot[i] = Math.random() * 6.28; this.spin[i] = (Math.random() - 0.5) * 0.8;
  }
  update(dt) {
    this.mat.uniforms.uTime.value += dt;
    for (let i = 0; i < this.max; i++) {
      if (this.life[i] <= 0) { this.alpha[i] = 0; continue; }
      this.life[i] -= dt;
      if (this.life[i] <= 0) { this.alpha[i] = 0; continue; }
      const i3 = i * 3, k = Math.max(0, Math.min(1, 1 - this.life[i] / this.max0[i])), drag = Math.exp(-dt * this.drag[i]);
      this.vel[i3] *= drag; this.vel[i3 + 1] = this.vel[i3 + 1] * drag + dt * this.buoy[i]; this.vel[i3 + 2] *= drag;
      this.pos[i3] += this.vel[i3] * dt; this.pos[i3 + 1] += this.vel[i3 + 1] * dt; this.pos[i3 + 2] += this.vel[i3 + 2] * dt;
      this.size[i] += this.grow[i] * dt; this.rot[i] += this.spin[i] * dt; this.age[i] = k;
      this.alpha[i] = Math.min(1, k * 8) * Math.max(0, 1 - k) ** 1.3 * 0.8;
      if (this.warm[i] > 0) this.warm[i] = Math.max(0, this.warm[i] - dt * 0.9);
    }
    const a = this.points.geometry.attributes; a.position.needsUpdate = a.size.needsUpdate = a.alpha.needsUpdate = a.color.needsUpdate = a.rot.needsUpdate = a.warm.needsUpdate = a.gy.needsUpdate = a.age.needsUpdate = true;
  }
}

// Sparks as real sparks: thin streaks drawn along their flight (the eye smears a fast hot point into a line), white-hot
// at the head and cooling down the tail, falling under their weight and skipping off the ground where they land.
export class Streaks {
  // solid: bits of matter (clods, splinters, drops of mud) rather than light: drawn with ordinary blending in their own
  // colour, so a dark clod darkens what is behind it, and smeared less along their flight.
  constructor(scene, max = 4000, solid = false) {
    this.max = max; this.i = 0; this.ground = null; this.solid = solid;
    const q = new THREE.InstancedBufferGeometry();
    q.setAttribute('position', new THREE.Float32BufferAttribute([-1, 0, 0, 1, 0, 0, 1, 1, 0, -1, 1, 0], 3)); q.setIndex([0, 1, 2, 0, 2, 3]);
    this.pos = new Float32Array(max * 3); this.vel = new Float32Array(max * 3); this.col = new Float32Array(max * 3);
    this.w = new Float32Array(max); this.alpha = new Float32Array(max); this.life = new Float32Array(max); this.max0 = new Float32Array(max);
    this.grav = new Float32Array(max); this.drag = new Float32Array(max); this.gy = new Float32Array(max);
    const ia = (arr, n) => new THREE.InstancedBufferAttribute(arr, n).setUsage(THREE.DynamicDrawUsage);
    q.setAttribute('iPos', ia(this.pos, 3)); q.setAttribute('iVel', ia(this.vel, 3)); q.setAttribute('iCol', ia(this.col, 3)); q.setAttribute('iW', ia(this.w, 1)); q.setAttribute('iA', ia(this.alpha, 1));
    q.instanceCount = max; this.geo = q;
    this.mat = new THREE.ShaderMaterial({
      vertexShader: `attribute vec3 iPos; attribute vec3 iVel; attribute vec3 iCol; attribute float iW; attribute float iA; varying vec3 vC; varying float vA; varying vec2 vQ;
        void main(){ vC = iCol; vA = iA; vQ = position.xy;
          if (iA <= 0.0) { gl_Position = vec4(2.0, 2.0, 2.0, 1.0); return; }
          vec3 head = (viewMatrix * vec4(iPos, 1.0)).xyz, tail = (viewMatrix * vec4(iPos - iVel * ${solid ? '0.02' : '0.045'}, 1.0)).xyz;
          vec3 ax = head - tail; float L = length(ax); ax = L > 1e-4 ? ax / L : vec3(0.0, 1.0, 0.0);
          // Never shorter than it is wide, so a spark at rest is still a round point.
          tail = head - ax * max(L, iW * 2.0);
          vec3 hv = length(head) > 1e-4 ? normalize(head) : vec3(0.0, 0.0, -1.0);
          vec3 cr = cross(ax, hv);
          vec3 side = (dot(cr, cr) > 1e-6 ? normalize(cr) : vec3(1.0, 0.0, 0.0)) * iW;
          vec3 p = mix(tail - ax * iW, head + ax * iW, position.y) + side * position.x;
          gl_Position = projectionMatrix * vec4(p, 1.0); }`,
      fragmentShader: solid ? `varying vec3 vC; varying float vA; varying vec2 vQ;
        void main(){ float a = smoothstep(0.0, 0.35, 1.0 - vQ.x * vQ.x) * smoothstep(0.0, 0.2, vQ.y) * smoothstep(1.0, 0.8, vQ.y) * min(1.0, vA * 1.5); if (a < 0.05) discard;
          gl_FragColor = vec4(vC * (0.75 + 0.35 * vQ.y), a); }` : `varying vec3 vC; varying float vA; varying vec2 vQ;
        void main(){ float across = 1.0 - vQ.x * vQ.x, along = smoothstep(0.0, 0.85, vQ.y) * (1.0 - smoothstep(0.92, 1.0, vQ.y) * 0.6);
          float a = across * across * along * vA; if (a < 0.004) discard;
          vec3 c = mix(vC * 1.8, vec3(1.0, 0.95, 0.85) * 3.0, smoothstep(0.55, 1.0, vQ.y) * across * vA);
          gl_FragColor = vec4(c, a); }`,
      transparent: true, depthWrite: false, blending: solid ? THREE.NormalBlending : THREE.AdditiveBlending,
    });
    this.mesh = new THREE.Mesh(q, this.mat); this.mesh.frustumCulled = false; this.mesh.renderOrder = solid ? 2 : 3; scene.add(this.mesh);
  }
  emit(x, y, z, vx, vy, vz, color, size = 0.15, life = 0.6, grav = 0, drag = 0) {
    const i = this.i, i3 = i * 3; this.i = (this.i + 1) % this.max;
    this.pos[i3] = x; this.pos[i3 + 1] = y; this.pos[i3 + 2] = z; this.vel[i3] = vx; this.vel[i3 + 1] = vy; this.vel[i3 + 2] = vz;
    tmpColor.set(color);
    // A spark is hot metal, grit or a drop of water: it burns white, yellow or orange, or shines pale. A strongly coloured
    // spark of violet, green or blue light does not exist, so such colours fade toward a pale, white-hot tint.
    if (!this.solid) { tmpColor.getHSL(HSL); if (HSL.s > 0.45 && HSL.l > 0.3 && HSL.l < 0.8 && HSL.h > 0.17 && HSL.h < 0.95) tmpColor.setHSL(HSL.h, HSL.s * 0.25, Math.max(0.82, HSL.l)); }
    this.col[i3] = tmpColor.r; this.col[i3 + 1] = tmpColor.g; this.col[i3 + 2] = tmpColor.b;
    this.w[i] = Math.min(this.solid ? 0.14 : 0.09, Math.max(0.025, size * (this.solid ? 0.4 : 0.28))); this.life[i] = this.max0[i] = life * 1.25; this.alpha[i] = 1;
    this.grav[i] = grav; this.drag[i] = Math.min(drag, 2.5); this.gy[i] = this.ground ? this.ground(x, z) : -1e4;
  }
  update(dt) {
    const { pos, vel, life, max0, alpha, grav, drag, gy } = this;
    for (let i = 0; i < this.max; i++) {
      if (life[i] <= 0) { if (alpha[i] !== 0) alpha[i] = 0; continue; }
      life[i] -= dt; if (life[i] <= 0) { alpha[i] = 0; continue; }
      const i3 = i * 3, k = Math.exp(-drag[i] * dt);
      vel[i3] *= k; vel[i3 + 1] = vel[i3 + 1] * k + grav[i] * dt; vel[i3 + 2] *= k;
      pos[i3] += vel[i3] * dt; pos[i3 + 1] += vel[i3 + 1] * dt; pos[i3 + 2] += vel[i3 + 2] * dt;
      // Skip off the ground, losing most of the speed.
      if (pos[i3 + 1] < gy[i] + 0.03 && vel[i3 + 1] < 0) { pos[i3 + 1] = gy[i] + 0.03; vel[i3 + 1] *= -0.32; vel[i3] *= 0.55; vel[i3 + 2] *= 0.55; if (this.ground) gy[i] = this.ground(pos[i3], pos[i3 + 2]); }
      const t = life[i] / max0[i]; alpha[i] = this.solid ? Math.min(1, t * 4) : Math.min(1, t * 2.5) * (0.75 + 0.25 * Math.random());
    }
    const a = this.geo.attributes; a.iPos.needsUpdate = a.iVel.needsUpdate = a.iCol.needsUpdate = a.iW.needsUpdate = a.iA.needsUpdate = true;
  }
}

// --- textures -------------------------------------------------------------------------------------------------------
const texCache = new Map();
// A formation (阵法) circle: rings, tick marks, an inscribed polygon or star, and the five phase glyphs.
export function formationTexture(sides = 0) {
  if (texCache.has(sides)) return texCache.get(sides);
  const S = 512, c = document.createElement('canvas'); c.width = c.height = S;
  const g = c.getContext('2d'), R = S / 2;
  g.translate(R, R); g.strokeStyle = '#fff'; g.fillStyle = '#fff';
  const circle = (r, w) => { g.lineWidth = w; g.beginPath(); g.arc(0, 0, r, 0, Math.PI * 2); g.stroke(); };
  circle(R - 6, 6); circle(R - 22, 2); circle(R - 70, 3); circle(R * 0.28, 2);
  for (let i = 0; i < 72; i++) { const a = i / 72 * Math.PI * 2, l = i % 6 === 0 ? 20 : 9; g.lineWidth = 2; g.beginPath(); g.moveTo(Math.cos(a) * (R - 24), Math.sin(a) * (R - 24)); g.lineTo(Math.cos(a) * (R - 24 - l), Math.sin(a) * (R - 24 - l)); g.stroke(); }
  g.font = 'bold 34px serif'; g.textAlign = 'center'; g.textBaseline = 'middle';
  const glyphs = ['木', '火', '土', '金', '水', '乾', '坤', '震'];
  for (let i = 0; i < 8; i++) { const a = i / 8 * Math.PI * 2 - Math.PI / 2; g.save(); g.translate(Math.cos(a) * (R - 46), Math.sin(a) * (R - 46)); g.rotate(a + Math.PI / 2); g.fillText(glyphs[i], 0, 0); g.restore(); }
  const n = sides || 6, r = R - 72;
  g.lineWidth = 4; g.beginPath();
  const step = n === 5 ? 2 : 1; // pentagram for five phases
  for (let k = 0; k <= n; k++) { const a = (k * step) / n * Math.PI * 2 - Math.PI / 2; k ? g.lineTo(Math.cos(a) * r, Math.sin(a) * r) : g.moveTo(Math.cos(a) * r, Math.sin(a) * r); }
  g.stroke();
  if (!sides) { g.beginPath(); for (let k = 0; k <= 3; k++) { const a = k / 3 * Math.PI * 2 + Math.PI / 2; k ? g.lineTo(Math.cos(a) * r, Math.sin(a) * r) : g.moveTo(Math.cos(a) * r, Math.sin(a) * r); } g.stroke(); }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4;
  texCache.set(sides, t); return t;
}

// A taiji (yin-yang) disc, tinted by vertex colour of the material.
export function taijiTexture(c1 = '#ff6a2b', c2 = '#4fb6ff') {
  const key = `taiji${c1}${c2}`; if (texCache.has(key)) return texCache.get(key);
  const S = 256, c = document.createElement('canvas'); c.width = c.height = S; const g = c.getContext('2d'), R = S / 2;
  g.translate(R, R);
  g.fillStyle = c1; g.beginPath(); g.arc(0, 0, R - 4, -Math.PI / 2, Math.PI / 2); g.fill();
  g.fillStyle = c2; g.beginPath(); g.arc(0, 0, R - 4, Math.PI / 2, Math.PI * 1.5); g.fill();
  g.fillStyle = c1; g.beginPath(); g.arc(0, R / 2 - 2, R / 2 - 2, 0, Math.PI * 2); g.fill();
  g.fillStyle = c2; g.beginPath(); g.arc(0, -R / 2 + 2, R / 2 - 2, 0, Math.PI * 2); g.fill();
  g.fillStyle = c2; g.beginPath(); g.arc(0, R / 2 - 2, R / 9, 0, Math.PI * 2); g.fill();
  g.fillStyle = c1; g.beginPath(); g.arc(0, -R / 2 + 2, R / 9, 0, Math.PI * 2); g.fill();
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; texCache.set(key, t); return t;
}

// Soft glowing disc with mottled edges, for elemental ground effects (fire, lava, rain, mud, steam).
export function softTexture() {
  if (texCache.has('soft')) return texCache.get('soft');
  const S = 256, c = document.createElement('canvas'); c.width = c.height = S; const g = c.getContext('2d'), R = S / 2;
  const grad = g.createRadialGradient(R, R, 0, R, R, R);
  grad.addColorStop(0, 'rgba(255,255,255,0.55)'); grad.addColorStop(0.75, 'rgba(255,255,255,0.35)'); grad.addColorStop(0.92, 'rgba(255,255,255,0.7)'); grad.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = grad; g.fillRect(0, 0, S, S);
  g.globalCompositeOperation = 'destination-out';
  for (let i = 0; i < 60; i++) { const a = Math.random() * 6.28, d = Math.random() * R * 0.8; g.fillStyle = `rgba(0,0,0,${0.15 + Math.random() * 0.3})`; g.beginPath(); g.arc(R + Math.cos(a) * d, R + Math.sin(a) * d, 6 + Math.random() * 18, 0, 6.28); g.fill(); }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; texCache.set('soft', t); return t;
}
// The front of a blast seen on the ground: a soft, broken band of lifted dust, thickest at its leading edge.
export function ringTexture() {
  if (texCache.has('ring')) return texCache.get('ring');
  const S = 256, c = document.createElement('canvas'); c.width = c.height = S; const g = c.getContext('2d'), R = S / 2;
  const grad = g.createRadialGradient(R, R, 0, R, R, R);
  grad.addColorStop(0, 'rgba(255,255,255,0)'); grad.addColorStop(0.55, 'rgba(255,255,255,0.05)'); grad.addColorStop(0.84, 'rgba(255,255,255,0.55)');
  grad.addColorStop(0.93, 'rgba(255,255,255,0.8)'); grad.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = grad; g.fillRect(0, 0, S, S);
  g.globalCompositeOperation = 'destination-out';
  for (let i = 0; i < 140; i++) { const a = Math.random() * 6.28, d = R * (0.6 + Math.random() * 0.4); g.fillStyle = `rgba(0,0,0,${0.2 + Math.random() * 0.5})`; g.beginPath(); g.arc(R + Math.cos(a) * d, R + Math.sin(a) * d, 3 + Math.random() * 10, 0, 6.28); g.fill(); }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; texCache.set('ring', t); return t;
}
// Spiral arms for whirlpools and storms.
export function spiralTexture() {
  if (texCache.has('spiral')) return texCache.get('spiral');
  const S = 256, c = document.createElement('canvas'); c.width = c.height = S; const g = c.getContext('2d'), R = S / 2;
  g.translate(R, R); g.strokeStyle = '#fff'; g.lineCap = 'round';
  for (let arm = 0; arm < 4; arm++) for (let k = 0; k < 60; k++) {
    const t = k / 60, a = arm * Math.PI / 2 + t * 4.2, r = (1 - t) * (R - 6);
    g.globalAlpha = 0.15 + 0.6 * (1 - t); g.lineWidth = 2 + 7 * (1 - t);
    g.beginPath(); g.arc(0, 0, r, a, a + 0.12); g.stroke();
  }
  g.globalAlpha = 0.5; g.lineWidth = 4; g.beginPath(); g.arc(0, 0, R - 4, 0, 6.28); g.stroke();
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; texCache.set('spiral', t); return t;
}

export function groundTexture() {
  const S = 1024, c = document.createElement('canvas'); c.width = c.height = S; const g = c.getContext('2d');
  g.fillStyle = '#1b2421'; g.fillRect(0, 0, S, S);
  for (let i = 0; i < 9000; i++) { const v = 22 + Math.random() * 18; g.fillStyle = `rgba(${v},${v + 8},${v + 4},${0.25 + Math.random() * 0.3})`; g.fillRect(Math.random() * S, Math.random() * S, 2 + Math.random() * 3, 2 + Math.random() * 3); }
  g.strokeStyle = 'rgba(120,150,130,0.10)'; g.lineWidth = 3;
  for (let i = 0; i <= 8; i++) { g.beginPath(); g.moveTo(i * S / 8, 0); g.lineTo(i * S / 8, S); g.stroke(); g.beginPath(); g.moveTo(0, i * S / 8); g.lineTo(S, i * S / 8); g.stroke(); }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(6, 6); t.anisotropy = 8;
  return t;
}

// A disc that drapes over the terrain (for zones, telegraphs and impact glows). Call conform() after moving it.
export function groundDecal(material, radius, ground, x, z, seg = 18) {
  const g = new THREE.PlaneGeometry(2, 2, seg, seg).rotateX(-Math.PI / 2);
  const m = new THREE.Mesh(g, material); m.renderOrder = 2;
  m.userData.conform = (cx, cz, r = radius) => {
    const pos = g.attributes.position, base = ground(cx, cz);
    for (let i = 0; i < pos.count; i++) { const u = (i % (seg + 1)) / seg * 2 - 1, v = Math.floor(i / (seg + 1)) / seg * 2 - 1; pos.setXYZ(i, u * r, ground(cx + u * r, cz + v * r) - base + 0.1, v * r); }
    pos.needsUpdate = true; g.computeBoundingSphere(); m.position.set(cx, base, cz);
  };
  m.userData.conform(x, z);
  return m;
}
// A per-decal copy of a texture, so each can rotate on its own.
export function spinTexture(tex) { const t = tex.clone(); t.center.set(0.5, 0.5); t.needsUpdate = true; return t; }

// --- materials and transient meshes --------------------------------------------------------------------------------
const matCache = new Map();
export function glowMat(hex, k = 2.2, opacity = 1) {
  const key = `${hex}|${k}|${opacity}`;
  if (!matCache.has(key)) matCache.set(key, new THREE.MeshBasicMaterial({ color: hdr(hex, k), transparent: opacity < 1, opacity, depthWrite: opacity >= 1 }));
  return matCache.get(key);
}
export function solidMat(hex, emissive = 0, ek = 0.6) {
  const key = `s${hex}|${emissive}|${ek}`;
  if (!matCache.has(key)) matCache.set(key, new THREE.MeshStandardMaterial({ color: hex, roughness: 0.75, metalness: 0.1, emissive: emissive || 0x000000, emissiveIntensity: ek }));
  return matCache.get(key);
}
// Light in air has no hard edge. An aura is brightest where you look through the most of it and fades to nothing at its
// rim, its heart running toward white; a shell (rim) is the other way round, clear in the middle and lit at the edge,
// as a bubble or a sheet of force is. A beam is an aura that also thins out along its length and shimmers.
const AURA_VS = `varying vec3 vN; varying vec3 vV; varying vec2 vUv;
  void main(){ vec4 w = modelMatrix * vec4(position, 1.0); vN = normalize(mat3(modelMatrix) * normal); vV = normalize(cameraPosition - w.xyz); vUv = uv;
    gl_Position = projectionMatrix * viewMatrix * w; }`;
const AURA_FS = `uniform vec3 uColor; uniform float uOpacity; uniform float uTime; varying vec3 vN; varying vec3 vV; varying vec2 vUv;
  void main(){ float f = clamp(abs(dot(normalize(vN), normalize(vV))), 0.0, 1.0);
  #ifdef RIM
    float a = pow(max(0.0, 1.0 - f), 3.0) * 0.85 + 0.03; vec3 c = uColor;
  #else
    float a = pow(max(0.0, f), POW); vec3 c = mix(uColor, vec3(max(uColor.r, max(uColor.g, uColor.b))) * 1.15, smoothstep(0.7, 1.0, f) * 0.7);
  #endif
  #ifdef BEAM
    a *= smoothstep(0.0, 0.03, vUv.y) * (1.0 - smoothstep(0.35, 1.0, vUv.y)) * (0.82 + 0.18 * sin(vUv.y * 90.0 - uTime * 40.0 + vUv.x * 6.28));
  #endif
    gl_FragColor = vec4(c, a * uOpacity); }`;
function auraMaterial(hex, k, opacity, { rim = false, beam = false, pow = 1.6 } = {}) {
  const defines = { POW: pow.toFixed(2) }; if (rim) defines.RIM = 1; if (beam) defines.BEAM = 1;
  return new THREE.ShaderMaterial({ uniforms: { uColor: { value: hdr(hex, k) }, uOpacity: { value: opacity }, uTime: { value: 0 } }, defines, vertexShader: AURA_VS, fragmentShader: AURA_FS,
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: rim ? THREE.DoubleSide : THREE.FrontSide });
}
// A column of light of its own (not shared, so it can fade on its own): soft round flanks, fading out along its
// length, on the round open beam geometry rather than a prism, so no edge or cap ever shows.
export function beamMat(hex, k = 2, pow = 1.8) { return auraMaterial(hex, k, 1, { beam: true, pow }); }
export function auraMat(hex, k = 1.6, opacity = 1, o = {}) {
  const key = `a${hex}|${k}|${opacity}|${o.rim ? 1 : 0}|${o.pow || 1.6}`;
  if (!matCache.has(key)) matCache.set(key, auraMaterial(hex, k, opacity, o));
  return matCache.get(key);
}
// Any glowing mesh made soft: its light thins out toward its silhouette, as a glow in air does, and its heart runs
// toward white, instead of ending in a hard coloured edge. The material keeps its colour, opacity and blending.
export function soften(mat, pow = 1.5, heart = 0.5) {
  mat.onBeforeCompile = sh => {
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vSoftN; varying vec3 vSoftV;')
      .replace('#include <project_vertex>', '#include <project_vertex>\nvSoftN = normalize(normalMatrix * normal); vSoftV = normalize(-mvPosition.xyz);');
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vSoftN; varying vec3 vSoftV;')
      .replace('#include <opaque_fragment>', `float softF = abs(dot(normalize(vSoftN), normalize(vSoftV)));
        diffuseColor.a *= pow(softF, ${pow.toFixed(2)});
        outgoingLight = mix(outgoingLight, vec3(max(outgoingLight.r, max(outgoingLight.g, outgoingLight.b))) * 1.1, smoothstep(0.75, 1.0, softF) * ${heart.toFixed(2)});
        #include <opaque_fragment>`);
  };
  mat.customProgramCacheKey = () => `soft${pow}|${heart}`;
  mat.side = THREE.FrontSide;
  return mat;
}
// A shell whose colour and strength are set every frame (the player's ward), so not shared.
export function shellMat(hex, k = 0.8) { return auraMaterial(hex, k, 1, { rim: true }); }
// Stuff of the world, not light: a dull stone or wood colour that takes the sun and casts no glow of its own.
export function matterMat(hex, rough = 0.85, metal = 0.05) {
  const key = `m${hex}|${rough}|${metal}`;
  if (!matCache.has(key)) matCache.set(key, new THREE.MeshStandardMaterial({ color: hex, roughness: rough, metalness: metal }));
  return matCache.get(key);
}
// The colour of the dust a blast of some element raises: mostly the dust of the valley, a little of the element in it.
const DUST = new THREE.Color(0xb3a892), tmpDust = new THREE.Color();
export function dustOf(hex, k = 0.18) { tmpDust.set(hex); const l = (tmpDust.r + tmpDust.g + tmpDust.b) / 3; tmpDust.lerp(new THREE.Color(l, l, l), 0.5); return DUST.clone().lerp(tmpDust, k).getHex(); }

// Fire: a shell of turbulent flame. Noise rolls through it and back along the way it flies; it is white-yellow where
// you look into it, and orange to red at its ragged rim. One material per palette, its clock kept by the renderer.
export const NOISE_GLSL = `
  float hash3(vec3 p){ p = fract(p * 0.3183099 + 0.1); p *= 17.0; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }
  float vnoise(vec3 x){ vec3 i = floor(x); vec3 f = fract(x); f = f * f * (3.0 - 2.0 * f);
    return mix(mix(mix(hash3(i), hash3(i + vec3(1,0,0)), f.x), mix(hash3(i + vec3(0,1,0)), hash3(i + vec3(1,1,0)), f.x), f.y),
               mix(mix(hash3(i + vec3(0,0,1)), hash3(i + vec3(1,0,1)), f.x), mix(hash3(i + vec3(0,1,1)), hash3(i + vec3(1,1,1)), f.x), f.y), f.z); }
  float fbm3(vec3 p){ float a = 0.0, w = 0.5; for (int i = 0; i < 4; i++){ a += w * vnoise(p); p *= 2.03; w *= 0.5; } return a; }`;
export function flameMaterial(hot = 0xfff1c0, mid = 0xff8a2a, cool = 0xc0300c, { opacity = 1, speed = 3, scale = 2.6 } = {}) {
  const key = `flame${hot}|${mid}|${cool}|${opacity}|${speed}|${scale}`;
  if (matCache.has(key)) return matCache.get(key);
  const m = new THREE.ShaderMaterial({
    uniforms: { uTime: { value: 0 }, uHot: { value: new THREE.Color(hot) }, uMid: { value: new THREE.Color(mid) }, uCool: { value: new THREE.Color(cool) }, uO: { value: opacity }, uSpeed: { value: speed }, uScale: { value: scale } },
    vertexShader: `${NOISE_GLSL}
      uniform float uTime, uSpeed, uScale; varying vec3 vP; varying vec3 vN; varying vec3 vV;
      void main(){ vec3 p = position; float n = fbm3(p * uScale * 0.8 + vec3(0.0, 0.0, uTime * uSpeed));
        p *= 1.0 + 0.28 * (n - 0.5); p.z -= max(0.0, -position.z) * n * 0.9; vP = position;
        vec4 mv = modelViewMatrix * vec4(p, 1.0); vN = normalize(normalMatrix * normal); vV = normalize(-mv.xyz); gl_Position = projectionMatrix * mv; }`,
    fragmentShader: `${NOISE_GLSL}
      uniform float uTime, uO, uSpeed, uScale; uniform vec3 uHot, uMid, uCool; varying vec3 vP; varying vec3 vN; varying vec3 vV;
      void main(){
        float n = fbm3(vP * uScale + vec3(0.0, -uTime * uSpeed * 0.6, uTime * uSpeed));
        float face = abs(dot(normalize(vN), normalize(vV)));
        float heat = clamp(face * 0.95 + (n - 0.5) * 1.3, 0.0, 1.0);
        vec3 c = heat > 0.55 ? mix(uMid, uHot, (heat - 0.55) / 0.45) : mix(uCool, uMid, heat / 0.55);
        float a = smoothstep(0.08, 0.55, n * 0.9 + face * 0.6) * uO;
        gl_FragColor = vec4(c * (0.55 + heat * 1.3), a * 0.85); }`,
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
  });
  matCache.set(key, m); return m;
}
// A mesh drawn with a flame material: its clock follows the frame.
export function flameMesh(geo, mat) { const m = new THREE.Mesh(geo, mat); m.onBeforeRender = () => { mat.uniforms.uTime.value = performance.now() / 1000; }; return m; }

// Shared blackbody + cauliflower-billow 3D pyro GLSL block for volumetric fireballs, vortex rings, and solar fire.
const PYRO_GLSL = `${NOISE_GLSL}
  float ridged3(vec3 p){
    float a = 0.0, w = 0.55;
    for (int i = 0; i < 4; i++) {
      float n = 1.0 - abs(vnoise(p) * 2.0 - 1.0);
      a += w * n * n;
      p = p * 2.07 + vec3(1.7, 3.1, 2.3);
      w *= 0.5;
    }
    return a;
  }
  vec3 pyroBlackbody(float t){
    t = clamp(t, 0.0, 1.0);
    vec3 c0 = vec3(0.03, 0.02, 0.018), c1 = vec3(0.68, 0.07, 0.008), c2 = vec3(1.65, 0.42, 0.03), c3 = vec3(2.85, 1.55, 0.42), c4 = vec3(3.8, 3.3, 2.4);
    if (t < 0.28) return mix(c0, c1, t / 0.28);
    if (t < 0.58) return mix(c1, c2, (t - 0.28) / 0.30);
    if (t < 0.84) return mix(c2, c3, (t - 0.58) / 0.26);
    return mix(c3, c4, (t - 0.84) / 0.16);
  }
  vec3 darkFirePalette(float t){
    t = clamp(t, 0.0, 1.0);
    vec3 c0 = vec3(0.012, 0.006, 0.018), c1 = vec3(0.14, 0.015, 0.18), c2 = vec3(0.75, 0.06, 0.36), c3 = vec3(1.85, 0.32, 1.15), c4 = vec3(3.2, 2.1, 3.6);
    if (t < 0.38) return mix(c0, c1, t / 0.38);
    if (t < 0.68) return mix(c1, c2, (t - 0.38) / 0.30);
    if (t < 0.88) return mix(c2, c3, (t - 0.68) / 0.20);
    return mix(c3, c4, (t - 0.88) / 0.12);
  }`;

// 3D volumetric cauliflower pyro explosion material (NormalBlending: dark sunlit carbon soot cracking open with searing blackbody fire inside).
// Clear water as a body of it looks: you see through the middle, where the light passes straight through and picks
// up only a little of the deep teal water takes on in depth, while toward the edges it reflects the sky more and more
// (Fresnel) and grows opaque. It gives off no light of its own: what makes it read is the sky in it and the glint.
function clearWater() {
  const m = new THREE.MeshPhysicalMaterial({ color: 0x3f8fae, metalness: 0, roughness: 0.02, clearcoat: 1, clearcoatRoughness: 0.03, transparent: true, opacity: 1, envMapIntensity: 2.6, specularIntensity: 1 });
  m.customProgramCacheKey = () => 'clear-water-1';
  m.onBeforeCompile = sh => {
    sh.fragmentShader = sh.fragmentShader.replace('#include <opaque_fragment>', `#include <opaque_fragment>
      { float fr = pow(1.0 - abs(dot(normalize(normal), normalize(vViewPosition))), 2.2);
        gl_FragColor.a = mix(0.22, 0.95, fr); gl_FragColor.rgb += vec3(0.06, 0.1, 0.12) * fr; }`);
  };
  return m;
}

// A thorned vine tendril, a unit tall and centred like G.cone so it can stand in for one: it tapers from a thick base
// to a fine tip, curls as it climbs, and carries hooked thorns. A few variants, so a row of them is not a row of clones.
const TENDRILS = [];
export function tendrilGeometry(v = Math.floor(Math.random() * 4)) {
  if (TENDRILS[v]) return TENDRILS[v];
  const N = 12, S = 7, pos = [], idx = [], ph = v * 1.7 + 0.4, A = 1.6 + v * 0.35;
  const C = t => [Math.sin(Math.PI * t * 1.3 + ph) * A * t * t, t - 0.5, Math.cos(Math.PI * t * 0.9 + ph) * A * 0.6 * t * t];
  for (let j = 0; j <= N; j++) {
    const t = j / N, [cx, cy, cz] = C(t), r = 1.05 * (1 - t) ** 0.85 + 0.03;
    for (let i = 0; i < S; i++) { const a = i / S * Math.PI * 2; pos.push(cx + Math.cos(a) * r, cy, cz + Math.sin(a) * r); }
  }
  for (let j = 0; j < N; j++) for (let i = 0; i < S; i++) { const a = j * S + i, b = j * S + (i + 1) % S, c = a + S, d = b + S; idx.push(a, c, b, b, c, d); }
  // Thorns: little hooked tetrahedra standing out of the stem, on alternate sides.
  for (let j = 2; j < N - 1; j += 1) {
    const t = j / N, [cx, cy, cz] = C(t), r = 1.05 * (1 - t) ** 0.85 + 0.03, a = j * 2.4 + v, o = pos.length / 3, L = r * 1.9 + 0.25;
    const ux = Math.cos(a), uz = Math.sin(a);
    pos.push(cx + ux * r * 0.8 - uz * r * 0.4, cy - 0.025, cz + uz * r * 0.8 + ux * r * 0.4, cx + ux * r * 0.8 + uz * r * 0.4, cy - 0.025, cz + uz * r * 0.8 - ux * r * 0.4,
      cx + ux * r * 0.8, cy + 0.035, cz + uz * r * 0.8, cx + ux * L, cy + 0.03, cz + uz * L);
    idx.push(o, o + 1, o + 3, o + 1, o + 2, o + 3, o + 2, o, o + 3);
  }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx); g.computeVertexNormals();
  return (TENDRILS[v] = g);
}

export function pyroMaterial({ mode = 0, scale = 2.4, seed = 0, roll = 0, opacity = 1 } = {}) {
  return new THREE.ShaderMaterial({
    uniforms: {
      uTime: { value: 0 },
      uProg: { value: 0 },
      uMode: { value: mode },
      uScale: { value: scale },
      uSeed: { value: seed },
      uRoll: { value: roll },
      uOp: { value: opacity },
      uSun: { value: SUN_DIR },
    },
    vertexShader: `${PYRO_GLSL}
      uniform float uTime, uProg, uScale, uSeed, uRoll;
      varying vec3 vObj; varying vec3 vWPos; varying vec3 vWNorm; varying float vDisp;
      void main(){
        vec3 p = position;
        vec3 nrm = normalize(normal);
        // Optional toroidal poloidal vortex roll for mushroom caps.
        vec3 flow = vec3(uSeed * 3.7, -uTime * (1.35 + uRoll * 0.9), uSeed * 2.1);
        vec3 sp = p * uScale + flow;
        float billow = ridged3(sp * 0.85);
        float fine = fbm3(sp * 1.9 + vec3(0.0, -uTime * 1.6, 0.0));
        float disp = billow * 0.72 + fine * 0.28;
        // Swell cauliflower lobes smoothly outward without jagged polygon edges.
        float amp = mix(0.26, 0.5, smoothstep(0.0, 0.6, uProg));
        vec3 displaced = p + nrm * ((disp - 0.42) * amp);
        // Buoyant upward stretch of the top crown.
        displaced.y += smoothstep(-0.3, 1.0, p.y) * uProg * 0.22;
        vDisp = disp;
        vObj = p;
        vec4 wp = modelMatrix * vec4(displaced, 1.0);
        vWPos = wp.xyz;
        vWNorm = normalize(mat3(modelMatrix) * normalize(nrm + (disp - 0.5) * 0.45 * vec3(p.x, p.y * 0.6, p.z)));
        gl_Position = projectionMatrix * viewMatrix * wp;
      }`,
    fragmentShader: `${PYRO_GLSL}
      uniform float uTime, uProg, uMode, uScale, uSeed, uOp;
      uniform vec3 uSun;
      varying vec3 vObj; varying vec3 vWPos; varying vec3 vWNorm; varying float vDisp;
      void main(){
        vec3 V = normalize(cameraPosition - vWPos);
        vec3 N = normalize(vWNorm);
        float ndv = clamp(abs(dot(N, V)), 0.0, 1.0);
        // Fine turbulent domain-warped noise to carve sharp glowing fire fissures between dense dark carbon smoke lobes.
        vec3 q = vObj * (uScale * 1.45) + vec3(uSeed * 4.1, -uTime * 2.1, uSeed * 1.9);
        float w = fbm3(q * 0.9);
        float turb = ridged3(q + vec3(w * 1.35 - 0.65, -uTime * 0.9, w * 0.9 - 0.45));
        float fine = fbm3(q * 2.8 - vec3(0.0, uTime * 2.5, 0.0));
        // Sharp deep valleys burn fiercely while ~65% of outer protruding cauliflower billows stay dark sunlit carbon soot!
        float valley = clamp(1.04 - (vDisp * 0.78 + turb * 0.58), 0.0, 1.0);
        float fissure = pow(max(0.0, valley), 1.45);
        float coolCurve = smoothstep(0.08, 0.85, uProg);
        float flash = 1.0 - smoothstep(0.0, 0.14, uProg);
        float heat = clamp(fissure * (1.52 - coolCurve * 1.08) + flash * 0.4 + (fine - 0.52) * 0.34, 0.0, 1.0);
        // Underside of mushroom/fireball stays hotter from rising stem convection.
        heat = clamp(heat + smoothstep(0.2, -0.85, vObj.y) * 0.18 * (1.0 - uProg * 0.65), 0.0, 1.0);
        // High-contrast sunlit dark charcoal/obsidian soot shading.
        float sunL = clamp(dot(N, uSun) * 0.5 + 0.5, 0.0, 1.0);
        float rim = pow(max(0.0, 1.0 - ndv), 2.4);
        vec3 sootDark = uMode > 0.5 ? vec3(0.012, 0.007, 0.022) : vec3(0.032, 0.026, 0.024);
        vec3 sootLit  = uMode > 0.5 ? vec3(0.08, 0.03, 0.13)    : vec3(0.135, 0.125, 0.118);
        vec3 soot = mix(sootDark, sootLit, pow(sunL, 1.5) * (0.62 + 0.38 * fine)) + sootLit * rim * 0.28;
        vec3 fireCol = uMode > 0.5 ? darkFirePalette(heat) : pyroBlackbody(heat);
        // Crisp transition so dark billowing soot frames the incandescent magma/plasma cracks dramatically.
        float fireMask = smoothstep(0.42, 0.76, heat);
        vec3 col = mix(soot, fireCol, fireMask);
        // Warm internal scattering illuminating soot crevices right alongside the fire cracks.
        vec3 bounceTint = uMode > 0.5 ? vec3(0.55, 0.06, 0.34) : vec3(0.95, 0.24, 0.025);
        col += bounceTint * smoothstep(0.18, 0.55, heat) * (1.0 - fireMask) * 0.68 * (1.0 - uProg * 0.55);
        // Organic turbulent erosion at end of life.
        float erode = smoothstep(0.58, 1.0, uProg);
        // The silhouette thins into wisps instead of ending in a hard outline: a billow is thin at its edge.
        float edgeSoft = smoothstep(0.1, 0.62, ndv + (turb - 0.5) * 0.45);
        float alpha = smoothstep(erode * 1.15 - 0.12, erode * 1.15 + 0.34, vDisp * 0.65 + fine * 0.55) * edgeSoft;
        alpha *= smoothstep(0.0, 0.04, uProg) * (1.0 - smoothstep(0.86, 1.0, uProg));
        if (!(alpha >= 0.008)) discard;
        // Smoke lets some light through; the fire in it does not.
        alpha *= mix(0.82, 1.0, fireMask);
        gl_FragColor = vec4(col, clamp(alpha * 0.97 * uOp, 0.0, 0.98));
      }`,
    transparent: true,
    depthWrite: false,
    blending: THREE.NormalBlending,
  });
}

// Boiling solar photosphere material (NASA SDO-style convection granulation + incandescent limb corona, zero flat washout).
export function solarMaterial({ dark = false } = {}) {
  return new THREE.ShaderMaterial({
    uniforms: { uTime: { value: 0 }, uHeat: { value: 1.0 }, uDark: { value: dark ? 1.0 : 0.0 } },
    vertexShader: `${PYRO_GLSL}
      uniform float uTime;
      varying vec3 vObj; varying vec3 vWNorm; varying vec3 vWPos; varying float vCell;
      void main(){
        vec3 p = position;
        float g = ridged3(p * 3.2 + vec3(uTime * 0.55, -uTime * 0.42, uTime * 0.35));
        vec3 disp = p * (1.0 + (g - 0.45) * 0.11);
        vObj = p; vCell = g;
        vec4 wp = modelMatrix * vec4(disp, 1.0);
        vWPos = wp.xyz;
        vWNorm = normalize(mat3(modelMatrix) * normal);
        gl_Position = projectionMatrix * viewMatrix * wp;
      }`,
    fragmentShader: `${PYRO_GLSL}
      uniform float uTime, uHeat, uDark;
      varying vec3 vObj; varying vec3 vWNorm; varying vec3 vWPos; varying float vCell;
      void main(){
        vec3 N = normalize(vWNorm);
        vec3 V = normalize(cameraPosition - vWPos);
        float ndv = clamp(abs(dot(N, V)), 0.0, 1.0);
        vec3 q = vObj * 4.2 + vec3(uTime * 0.48, -uTime * 0.62, uTime * 0.31);
        float w = fbm3(q * 0.75);
        float gran = ridged3(q + vec3(w * 1.1, -w * 0.8, w * 0.9));
        float lanes = fbm3(q * 2.5 - vec3(0.0, uTime * 1.1, 0.0));
        // Sharp solar granulation: blinding white-gold convection cells separated by cooler crimson plasma lanes & sunspots.
        float spot = smoothstep(0.22, 0.42, fbm3(vObj * 2.1 + vec3(uTime * 0.18)));
        float temp = clamp((gran * 0.72 + lanes * 0.38) * (0.45 + 0.55 * spot) * (0.72 + 0.32 * ndv) * uHeat, 0.0, 1.0);
        // Blazing incandescent rim prominence.
        float corona = pow(max(0.0, 1.0 - ndv), 2.8);
        vec3 base = uDark > 0.5 ? darkFirePalette(temp) : pyroBlackbody(clamp(temp * 0.95 + 0.12, 0.0, 1.0));
        vec3 rimC = uDark > 0.5 ? vec3(2.4, 0.28, 0.85) : vec3(2.8, 0.85, 0.12);
        vec3 col = base * 0.78 + rimC * corona * (0.9 + 0.5 * gran);
        gl_FragColor = vec4(col, 1.0);
      }`,
    transparent: false,
    depthWrite: true,
  });
}

// High-velocity volumetric plasma/flame jet material (for Great Fire Breath, flame lances, beam sheaths).
export function plasmaJetMaterial({ mode = 0, speed = 8.5, scale = 3.2, opacity = 1.0 } = {}) {
  return new THREE.ShaderMaterial({
    uniforms: { uTime: { value: 0 }, uProg: { value: 0 }, uMode: { value: mode }, uSpeed: { value: speed }, uScale: { value: scale }, uOpacity: { value: opacity } },
    vertexShader: `${PYRO_GLSL}
      uniform float uTime, uSpeed, uScale;
      varying vec2 vUv; varying vec3 vWNorm; varying vec3 vWPos; varying float vTurb;
      void main(){
        vUv = uv;
        // Cylinder UV.y runs 0 (nozzle/origin) -> 1 (distant expanding tip).
        float t = vUv.y;
        float n = fbm3(vec3(position.x * uScale, position.y * uScale * 1.4 - uTime * uSpeed, position.z * uScale));
        // Jet billows dramatically outward as it travels away from the mouth/nozzle.
        float flare = (0.14 + t * 0.62) * (n - 0.35);
        vec3 p = position + vec3(normal.x * flare, 0.0, normal.z * flare);
        vTurb = n;
        vec4 wp = modelMatrix * vec4(p, 1.0);
        vWPos = wp.xyz;
        vWNorm = normalize(mat3(modelMatrix) * normal);
        gl_Position = projectionMatrix * viewMatrix * wp;
      }`,
    fragmentShader: `${PYRO_GLSL}
      uniform float uTime, uProg, uMode, uSpeed, uScale, uOpacity;
      varying vec2 vUv; varying vec3 vWNorm; varying vec3 vWPos; varying float vTurb;
      void main(){
        vec3 N = normalize(vWNorm);
        vec3 V = normalize(cameraPosition - vWPos);
        float ndv = clamp(abs(dot(N, V)), 0.0, 1.0);
        float along = vUv.y;
        // Fast scrolling helical/turbulent flow along the cone.
        float ang = vUv.x * 6.28318;
        vec3 sp = vec3(cos(ang) * 1.4, along * uScale * 2.4 - uTime * uSpeed, sin(ang) * 1.4);
        float w = fbm3(sp * 0.8);
        float flames = ridged3(sp * 1.35 + vec3(w * 1.2, -uTime * uSpeed * 0.35, w * 1.2));
        // Mach shock diamonds near the nozzle + roaring turbulent tongues further out.
        float mach = 0.5 + 0.5 * sin(along * 26.0 - uTime * uSpeed * 2.2);
        float nozzleHot = (1.0 - smoothstep(0.0, 0.42, along)) * (0.75 + 0.25 * mach);
        float edgeMask = pow(max(0.0, ndv), 0.72);
        float endFade = smoothstep(0.0, 0.07, along) * (1.0 - smoothstep(0.58, 1.0, along + (flames - 0.5) * 0.32));
        float temp = clamp(nozzleHot * 0.52 + flames * 0.68 * (1.0 - along * 0.58) + edgeMask * 0.24 - 0.22, 0.0, 1.0);
        vec3 col = uMode > 0.5 ? darkFirePalette(temp) : pyroBlackbody(temp);
        float alpha = smoothstep(0.22, 0.66, flames * 0.88 + edgeMask * 0.42) * endFade * uOpacity * (1.0 - smoothstep(0.75, 1.0, uProg));
        if (!(alpha >= 0.006)) discard;
        gl_FragColor = vec4(col * 0.56, alpha * 0.82);
      }`,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    side: THREE.DoubleSide,
  });
}

// Real-looking stuff for the things techniques throw: polished steel, water, ice, leaves.
let REAL = null;
// A four-pointed throwing star (or the great folding kind, with long swept blades), with a hole in the middle.
const STAR = {};
function starGeo(big) {
  const k = big ? 'big' : 'small'; if (STAR[k]) return STAR[k];
  const sh = new THREE.Shape(), n = 4;
  for (let i = 0; i < n; i++) {
    const a = i / n * Math.PI * 2, b = a + Math.PI / n;
    const tip = [Math.cos(a), Math.sin(a)], inner = [Math.cos(b) * 0.26, Math.sin(b) * 0.26];
    if (big) { const sw = a + 0.45; i === 0 ? sh.moveTo(tip[0], tip[1]) : sh.lineTo(tip[0], tip[1]); sh.quadraticCurveTo(Math.cos(sw) * 0.55, Math.sin(sw) * 0.55, inner[0], inner[1]); }
    else { i === 0 ? sh.moveTo(tip[0], tip[1]) : sh.lineTo(tip[0], tip[1]); sh.lineTo(inner[0], inner[1]); }
  }
  sh.closePath(); const hole = new THREE.Path(); hole.absarc(0, 0, 0.09, 0, Math.PI * 2, true); sh.holes.push(hole);
  return (STAR[k] = new THREE.ExtrudeGeometry(sh, { depth: 0.06, bevelEnabled: true, bevelThickness: 0.02, bevelSize: 0.02, bevelSegments: 1 }).rotateX(-Math.PI / 2).translate(0, -0.03, 0));
}
// One swept blade of wind, a flat crescent.
let BLADE = null;
function bladeGeo() {
  if (BLADE) return BLADE;
  const sh = new THREE.Shape(); sh.moveTo(0.2, 0); sh.quadraticCurveTo(0.9, 0.15, 1.2, 0.6); sh.quadraticCurveTo(0.7, 0.3, 0.2, 0.12); sh.closePath();
  return (BLADE = new THREE.ShapeGeometry(sh).rotateX(-Math.PI / 2));
}
let TORUS_G = null; const GEO_TORUS = () => (TORUS_G ??= new THREE.TorusGeometry(1, 0.06, 8, 40));
// An explosive tag: a strip of paper with a red border and brushed strokes round a circle.
let TAG = null;
export function tagTexture() {
  if (TAG) return TAG;
  const W = 64, H = 192, c = document.createElement('canvas'); c.width = W; c.height = H; const g = c.getContext('2d');
  g.fillStyle = '#efe6cf'; g.fillRect(0, 0, W, H); g.strokeStyle = '#b02a20'; g.lineWidth = 4; g.strokeRect(4, 4, W - 8, H - 8);
  g.strokeStyle = '#1a1410'; g.lineCap = 'round'; g.lineWidth = 6; g.beginPath(); g.arc(W / 2, H * 0.42, 15, 0, Math.PI * 2); g.stroke();
  g.lineWidth = 5; for (let i = 0; i < 4; i++) { g.beginPath(); g.moveTo(W * 0.3 + i * 5, H * 0.6 + i * 14); g.quadraticCurveTo(W * 0.6, H * 0.62 + i * 14, W * 0.72 - i * 3, H * 0.66 + i * 14); g.stroke(); }
  g.beginPath(); g.moveTo(W / 2, 18); g.lineTo(W / 2, H * 0.3); g.moveTo(W * 0.3, 34); g.lineTo(W * 0.7, 34); g.stroke();
  TAG = new THREE.CanvasTexture(c); TAG.colorSpace = THREE.SRGBColorSpace; return TAG;
}
function realMats() {
  if (REAL) return REAL;
  REAL = {
    steel: new THREE.MeshStandardMaterial({ color: 0xa9b0b8, metalness: 1, roughness: 0.27, envMapIntensity: 0.95 }),
    gold: new THREE.MeshStandardMaterial({ color: 0xc9a04e, metalness: 1, roughness: 0.32 }),
    grip: new THREE.MeshStandardMaterial({ color: 0x2c1a12, roughness: 0.85 }),
    water: clearWater(),
    ice: new THREE.MeshPhysicalMaterial({ color: 0xd8f0ff, metalness: 0.05, roughness: 0.08, clearcoat: 1, transparent: true, opacity: 0.85, flatShading: true, envMapIntensity: 2, emissive: 0x3a8ad0, emissiveIntensity: 0.35 }),
    leaf: new THREE.MeshStandardMaterial({ color: 0x5cb04a, roughness: 0.55, side: THREE.DoubleSide, emissive: 0x2f8a3a, emissiveIntensity: 0.45 }),
    blued: new THREE.MeshStandardMaterial({ color: 0x4a5058, metalness: 1, roughness: 0.28, envMapIntensity: 1.4 }),
    clay: new THREE.MeshStandardMaterial({ color: 0xefe9dc, roughness: 0.92, flatShading: true }),
  };
  return REAL;
}

// Real rock for earth and fire: lumpy stone, and stone split by glowing magma.
let ROCKMAT = null;
function rockMats() {
  if (ROCKMAT) return ROCKMAT;
  const T = rockTextures();
  ROCKMAT = {
    geo: boulderGeometry(),
    stone: new THREE.MeshStandardMaterial({ map: T.map, color: 0xb8ab98, roughness: 0.95 }),
    magma: new THREE.MeshStandardMaterial({ map: T.map, color: 0x6a5a50, roughness: 0.9, emissive: 0xffffff, emissiveMap: T.emi, emissiveIntensity: 3.2 }),
    column: new THREE.CylinderGeometry(1, 1.15, 1, 9, 4),
  };
  const p = ROCKMAT.column.attributes.position;
  for (let i = 0; i < p.count; i++) { const k = 1 + (Math.sin(i * 12.9898) * 43758.5453 % 1) * 0.12; p.setX(i, p.getX(i) * k); p.setZ(i, p.getZ(i) * k); }
  ROCKMAT.column.computeVertexNormals();
  return ROCKMAT;
}
const G = {
  sphere: new THREE.SphereGeometry(1, 16, 12), ico: new THREE.IcosahedronGeometry(1, 0), dode: new THREE.DodecahedronGeometry(1, 0),
  oct: new THREE.OctahedronGeometry(1, 0), box: new THREE.BoxGeometry(1, 1, 1), cone: new THREE.ConeGeometry(1, 1, 7), cyl: new THREE.CylinderGeometry(1, 1, 1, 12),
  ring: new THREE.RingGeometry(0.9, 1, 72).rotateX(-Math.PI / 2), disc: new THREE.CircleGeometry(1, 64).rotateX(-Math.PI / 2),
  plane: new THREE.PlaneGeometry(2, 2).rotateX(-Math.PI / 2), fsphere: new THREE.SphereGeometry(1, 28, 20),
  hexLance: new THREE.LatheGeometry([new THREE.Vector2(0, -0.5), new THREE.Vector2(0.5, -0.38), new THREE.Vector2(0.45, 0.2), new THREE.Vector2(0, 0.5)], 6),
  crescent: new THREE.RingGeometry(0.62, 0.7, 40, 1, Math.PI * 0.15, Math.PI * 0.7), arcRing: new THREE.TorusGeometry(1, 0.02, 3, 12, Math.PI * 1.2),
  beam: new THREE.CylinderGeometry(1, 1, 1, 24, 1, true),
  fireball: new THREE.IcosahedronGeometry(1, 5),
  pyroTorus: new THREE.TorusGeometry(1, 0.44, 24, 56).rotateX(Math.PI / 2),
  jetCyl: new THREE.CylinderGeometry(1, 0.22, 1, 24, 16, true).translate(0, 0.5, 0),
};
export { G as GEO };

export class Transients {
  constructor(scene) { this.scene = scene; this.list = []; this.ground = () => 0; this.budget = 90; }
  add(obj, life, update, { dispose = false, geo = false, end = null } = {}) { this.scene.add(obj); this.list.push({ obj, life, t: 0, update, dispose, geo, end }); return obj; }
  update(dt) {
    this.budget = 90; this.dt = dt;
    for (let i = this.list.length - 1; i >= 0; i--) {
      const it = this.list[i]; it.t += dt; const k = Math.min(1, it.t / it.life);
      it.update?.(k, it.obj, dt);
      if (k >= 1) { this.scene.remove(it.obj); if (it.dispose) it.obj.traverse(o => o.material?.dispose?.()); if (it.geo) it.obj.geometry.dispose(); it.end?.(it.obj); this.list.splice(i, 1); }
    }
  }
  // Puffs of smoke or dust, shared out so that a frame full of blasts does not bury the valley. Returns how many it may make.
  take(n) { const k = Math.max(0, Math.min(n, this.budget)); this.budget -= k; return k; }
  // The front of a blast. Not a hoop of light: the air it shoves out bends the light behind it, and along the ground it
  // rolls a thick ring of dust and kicked-up grit outward, its leading edge a faint pale band.
  shockwave(p, color, radius, life = 0.55, y = 0.08, peak = 1) {
    const gy = this.ground(p.x, p.z), dust = dustOf(color), R = radius * 1.3;
    const m = new THREE.Mesh(G.plane, new THREE.MeshBasicMaterial({ map: ringTexture(), color: dust, transparent: true, depthWrite: false, opacity: 0, polygonOffset: true, polygonOffsetFactor: -2 }));
    m.position.set(p.x, y + gy, p.z); m.renderOrder = 2;
    if (this.haze && R >= 1.1) this.haze.shock({ x: p.x, y: m.position.y, z: p.z }, R * 1.25, Math.min(0.85, life * 1.35), Math.min(1.8, 0.7 + R * 0.14), 1.3);
    if (this.smoke && y < 0.6) {
      const n = this.take(Math.round(8 + R * 3.0)), sp = R / Math.max(0.25, life) * 1.05;
      for (let i = 0; i < n; i++) { const a = (i + Math.random() * 0.6) / n * 6.28, v = sp * (0.7 + Math.random() * 0.45);
        this.smoke.emit(p.x + Math.cos(a) * 0.6, gy + 0.25 + Math.random() * 0.35, p.z + Math.sin(a) * 0.6, Math.cos(a) * v, 0.45 + Math.random() * 0.9, Math.sin(a) * v,
          dust, 0.75 + R * 0.16, 1.15 + R * 0.1 + Math.random() * 0.45, 0.7 + R * 0.2, 0.18, 2.3); }
    }
    if (this.chunks && y < 0.6 && R >= 1.5) {
      const cn = Math.min(14, Math.round(4 + R * 1.4));
      for (let i = 0; i < cn; i++) { const a = Math.random() * 6.28, v = R * (1.2 + Math.random() * 1.4);
        this.chunks.emit(p.x + Math.cos(a) * R * 0.25, gy + 0.2, p.z + Math.sin(a) * R * 0.25, Math.cos(a) * v, 2.5 + Math.random() * 4.5, Math.sin(a) * v, Math.random() < 0.5 ? 0x3b2f22 : 0x5c4b37, 0.14, 0.8 + Math.random() * 0.4, -18, 0.3); }
    }
    const top = (y < 0.6 ? 0.55 : 0.22) * peak;
    return this.add(m, life, (k, o) => { const s = 0.35 + R * (1 - (1 - k) ** 3); o.scale.set(s, 1, s); o.material.opacity = (1 - k) * (1 - k) * top; }, { dispose: true });
  }
  // The flash of an impact is the light it throws on the ground round it: a bright lamp lit for an instant,
  // illuminating nearby trees, grass and buildings.
  groundFlash(p, color, radius, life = 0.42) {
    this.light?.(p, color, 45 + radius * 36, radius * 7.5 + 6, life * 1.35, 1.6);
    const m = new THREE.Mesh(G.plane, new THREE.MeshBasicMaterial({ map: softTexture(), color: hdr(color, 0.95), transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }));
    const d = groundDecal(m.material, radius * 1.05, this.ground, p.x, p.z);
    return this.add(d, life, (k, o) => { o.material.opacity = (1 - k) * (1 - k) * 0.28; }, { dispose: true, geo: true });
  }
  // Rock (or wood, or ice) that bursts out of the ground and sinks back, throwing up dirt as it breaks through.
  spike(p, color, h = 2.2, w = 0.44, life = 0.9, mat = null, geo = G.cone) {
    const m = new THREE.Mesh(geo, mat || matterMat(color));
    m.position.set(p.x + (Math.random() - 0.5) * 0.7, 0, p.z + (Math.random() - 0.5) * 0.7);
    const gy = this.ground(m.position.x, m.position.z);
    m.rotation.set((Math.random() - 0.5) * 0.5, Math.random() * 6, (Math.random() - 0.5) * 0.5); m.castShadow = true;
    if (this.smoke && Math.random() < 0.65 && this.take(1)) this.smoke.emit(m.position.x, gy + 0.2, m.position.z, (Math.random() - 0.5) * 1.8, 0.8, (Math.random() - 0.5) * 1.8, 0x8a7c66, 0.7 + w, 1.3, 0.8, 0.15, 2);
    if (this.chunks) for (let i = 0; i < 3; i++) { const a = Math.random() * 6.28; this.chunks.emit(m.position.x, gy + 0.2, m.position.z, Math.cos(a) * 2.5, 3.5 + Math.random() * 3.5, Math.sin(a) * 2.5, Math.random() < 0.5 ? 0x3a2c20 : 0x5a4a36, 0.14, 0.8, -18, 0.3); }
    return this.add(m, life, k => { const up = k < 0.15 ? k / 0.15 : k > 0.7 ? 1 - (k - 0.7) / 0.3 : 1; const e = 1 - (1 - up) ** 3; m.scale.set(w, h * e, w); m.position.y = gy + h * e / 2 - 0.05; });
  }
  // A shaft of light: a white-hot core in a wide shimmering column, bending air with heat and lighting the valley.
  pillar(p, color, h = 11, r = 0.85, life = 0.65, k = 2.8) {
    const gy = this.ground(p.x, p.z), g = new THREE.Group(), R = r * 1.45, H = h * 1.25;
    const outer = auraMaterial(color, k * 0.62, 1, { beam: true, pow: 2.4 }), inner = auraMaterial(0xffffff, k * 0.85, 1, { beam: true, pow: 1.3 });
    const mo = new THREE.Mesh(G.beam, outer), mi = new THREE.Mesh(G.beam, inner); g.add(mo, mi);
    g.position.set(p.x, gy + H / 2 - 0.1, p.z);
    if (this.haze) for (let i = 0; i < 5; i++) this.haze.heat(p.x, gy + 0.8 + i * Math.min(H, 10) / 5, p.z, R * 3.5 + 1.2, life * 2.0, 1.2);
    this.light?.(p, color, 70 + R * 105, 12 + R * 12, life * 1.25, 2.0);
    return this.add(g, life, (q, o, dt) => { const s = R * (1 - q * 0.65), f = (1 - q) ** 1.4;
      mo.scale.set(s, H, s); mi.scale.set(s * 0.25, H, s * 0.25);
      outer.uniforms.uOpacity.value = f * 0.75; inner.uniforms.uOpacity.value = f; outer.uniforms.uTime.value += dt || 0.016; inner.uniforms.uTime.value = outer.uniforms.uTime.value; }, { dispose: true });
  }
  // 3D volumetric cauliflower pyro explosion: dark carbon soot shell cracking open with blinding blackbody fire inside.
  fireballBlast(p, radius = 2.6, life = 1.65, { mode = 0, rise = 0.65, yOff = 0.35, lobes = 1 } = {}) {
    const gy = this.ground(p.x, p.z);
    const grp = new THREE.Group();
    const baseY = (p.y != null ? Math.max(gy + yOff, p.y) : gy + yOff);
    grp.position.set(p.x, baseY, p.z);
    const mats = [];
    const count = Math.max(1, Math.min(3, lobes));
    for (let i = 0; i < count; i++) {
      const mat = pyroMaterial({ mode, scale: 2.1 + i * 0.45, seed: Math.random() * 17.3 });
      const m = new THREE.Mesh(G.fireball, mat);
      m.renderOrder = 4 + i;
      if (i > 0) {
        const a = Math.random() * 6.28;
        m.position.set(Math.cos(a) * radius * 0.32, radius * (0.18 + i * 0.14), Math.sin(a) * radius * 0.32);
        m.userData.sMul = 0.68 - i * 0.1;
      } else m.userData.sMul = 1.0;
      m.rotation.set(Math.random() * 6.28, Math.random() * 6.28, Math.random() * 6.28);
      grp.add(m);
      mats.push(mat);
    }
    return this.add(grp, life, (k, o, dt) => {
      // Explosive rapid expansion (1 - (1-k)^4) then slower buoyant billow + upward climb.
      const expand = 0.22 + 0.78 * (1 - (1 - Math.min(1, k * 1.45)) ** 4) + k * 0.32;
      const rNow = radius * expand;
      o.position.y = baseY + k * radius * rise;
      for (let i = 0; i < o.children.length; i++) {
        const ch = o.children[i];
        ch.scale.setScalar(rNow * (ch.userData.sMul || 1));
        ch.rotation.y += (dt || 0.016) * (0.28 + i * 0.14);
        mats[i].uniforms.uTime.value += dt || 0.016;
        mats[i].uniforms.uProg.value = k;
      }
    }, { dispose: true });
  }
  // Buoyant boiling pyro vortex ring (mushroom cap) rolling outward and climbing above huge detonations.
  vortexRing(p, radius = 4.5, riseHeight = 14, life = 3.2, { mode = 0 } = {}) {
    const gy = this.ground(p.x, p.z);
    const mat = pyroMaterial({ mode, scale: 2.0, seed: Math.random() * 23.1, roll: 1.0 });
    const m = new THREE.Mesh(G.pyroTorus, mat);
    m.position.set(p.x, gy + 1.2, p.z);
    m.renderOrder = 5;
    return this.add(m, life, (k, o, dt) => {
      const climb = 1 - (1 - k) ** 2.4;
      const sx = radius * (0.42 + climb * 0.92);
      const sy = radius * (0.32 + climb * 0.52);
      o.scale.set(sx, sy, sx);
      o.position.y = gy + 1.2 + climb * riseHeight;
      o.rotation.y += (dt || 0.016) * 0.22;
      mat.uniforms.uTime.value += dt || 0.016;
      mat.uniforms.uProg.value = k;
    }, { dispose: true });
  }
  // Supersonic Wilson condensation / shockwave dome snapping outward ahead of massive blasts.
  machRing(p, radius = 8, life = 0.55, { color = 0xeaf4ff, opacity = 0.58 } = {}) {
    const gy = this.ground(p.x, p.z);
    const mat = new THREE.ShaderMaterial({
      uniforms: { uColor: { value: new THREE.Color(color) }, uOpacity: { value: opacity }, uProg: { value: 0 } },
      vertexShader: `varying vec3 vN; varying vec3 vV; varying float vY;
        void main(){ vec4 w = modelMatrix * vec4(position, 1.0); vN = normalize(mat3(modelMatrix) * normal); vV = normalize(cameraPosition - w.xyz); vY = position.y;
          gl_Position = projectionMatrix * viewMatrix * w; }`,
      fragmentShader: `uniform vec3 uColor; uniform float uOpacity, uProg; varying vec3 vN; varying vec3 vV; varying float vY;
        void main(){
          float ndv = clamp(abs(dot(normalize(vN), normalize(vV))), 0.0, 1.0);
          float rim = pow(max(0.0, 1.0 - ndv), 3.4);
          float band = smoothstep(-0.08, 0.14, vY) * (1.0 - smoothstep(0.65, 1.0, vY));
          float a = (rim * 0.92 + 0.02) * band * uOpacity * 0.55 * (1.0 - uProg) * (1.0 - uProg);
          if (!(a >= 0.005)) discard;
          gl_FragColor = vec4(uColor * (0.72 + rim * 0.3), a);
        }`,
      transparent: true, depthWrite: false, blending: THREE.NormalBlending, side: THREE.DoubleSide,
    });
    const m = new THREE.Mesh(G.fsphere, mat);
    m.position.set(p.x, gy + 0.1, p.z);
    m.renderOrder = 6;
    return this.add(m, life, (k, o) => {
      const s = radius * (0.18 + 0.95 * (1 - (1 - k) ** 3));
      o.scale.set(s, s * 0.62, s);
      mat.uniforms.uProg.value = k;
    }, { dispose: true });
  }
  // Volumetric roaring plasma/flame jet shooting along a 3D direction vector (for Great Fire Breath, flame lances, beams).
  plasmaJet(from, dir, len = 14, r0 = 0.25, r1 = 2.6, life = 0.85, { mode = 0, speed = 9.0, follow = null } = {}) {
    const grp = new THREE.Group();
    const outerMat = plasmaJetMaterial({ mode, speed, scale: 2.8, opacity: 0.92 });
    const innerMat = plasmaJetMaterial({ mode, speed: speed * 1.35, scale: 4.0, opacity: 0.95 });
    const outer = new THREE.Mesh(G.jetCyl, outerMat);
    const inner = new THREE.Mesh(G.jetCyl, innerMat);
    outer.renderOrder = 5; inner.renderOrder = 6;
    grp.add(outer, inner);
    const up = new THREE.Vector3(0, 1, 0);
    const dVec = new THREE.Vector3(dir.x, dir.y, dir.z).normalize();
    grp.position.set(from.x, from.y, from.z);
    grp.quaternion.setFromUnitVectors(up, dVec);
    return this.add(grp, life, (k, o, dt) => {
      if (follow) {
        const f = follow(k);
        if (f?.pos) o.position.set(f.pos.x, f.pos.y, f.pos.z);
        if (f?.dir) { dVec.set(f.dir.x, f.dir.y, f.dir.z).normalize(); o.quaternion.setFromUnitVectors(up, dVec); }
      }
      const reach = len * Math.min(1, 0.25 + k * 4.2);
      const swell = Math.min(1, k * 5.0) * (1 - Math.max(0, (k - 0.72) / 0.28) * 0.45);
      outer.scale.set(r1 * swell, reach, r1 * swell);
      inner.scale.set(Math.max(r0, r1 * 0.44) * swell, reach * 0.86, Math.max(r0, r1 * 0.44) * swell);
      outerMat.uniforms.uTime.value += dt || 0.016;
      outerMat.uniforms.uProg.value = k;
      innerMat.uniforms.uTime.value += dt || 0.016;
      innerMat.uniforms.uProg.value = k;
    }, { dispose: true });
  }
}

// --- projectile meshes ----------------------------------------------------------------------------------------------
// A leaf one unit long lying in the xz plane, pointing +z: a pointed oval with a raised midrib and edges curling up.
let LEAF_GEO = null, FIRE_LEAF = null;
const fireLeafMat = () => FIRE_LEAF || (FIRE_LEAF = new THREE.MeshStandardMaterial({ color: 0x8a3a12, roughness: 0.6, side: THREE.DoubleSide, emissive: 0xff5a10, emissiveIntensity: 0.9 }));
function leafGeo() {
  if (LEAF_GEO) return LEAF_GEO;
  const s = new THREE.Shape(); s.moveTo(0, -0.5);
  s.bezierCurveTo(0.34, -0.3, 0.3, 0.2, 0, 0.5); s.bezierCurveTo(-0.3, 0.2, -0.34, -0.3, 0, -0.5);
  const g = new THREE.ShapeGeometry(s, 10); g.rotateX(-Math.PI / 2);
  const p = g.attributes.position; for (let i = 0; i < p.count; i++) { const x = p.getX(i), z = p.getZ(i); p.setY(i, 0.05 * (1 - Math.abs(x) / 0.3) * (Math.abs(x) < 0.03 ? 1 : 0.3) + 0.5 * x * x - 0.06 * z * z); p.setZ(i, -z); }
  g.computeVertexNormals(); LEAF_GEO = g; return g;
}
export function projectileMesh(style, color, size = 1) {
  const grp = new THREE.Group(); let core;
  const add = (geo, mat, sx, sy, sz, z = 0, y = 0) => { const m = new THREE.Mesh(geo, mat); m.scale.set(sx, sy, sz); m.position.set(0, y, z); grp.add(m); return m; };
  switch (style) {
    case 'sword': {
      // A flying sword of polished steel, its edge lit with qi.
      const R = realMats();
      core = add(G.box, R.steel, 0.1, 0.028, 1.15, 0.15); core.castShadow = true;
      add(G.oct, R.steel, 0.05, 0.016, 0.22, 0.78);
      for (const s of [-1, 1]) add(G.box, glowMat(color, 1.6, 0.85), 0.014, 0.03, 1.12, 0.15).position.x = s * 0.054;
      add(G.oct, glowMat(0xfff2d0, 2.4), 0.03, 0.03, 0.09, 0.9);
      add(G.box, R.gold, 0.42, 0.06, 0.07, -0.45);
      add(G.cyl, R.grip, 0.035, 0.3, 0.035, -0.64).rotation.x = Math.PI / 2;
      add(G.sphere, R.gold, 0.045, 0.045, 0.045, -0.81);
      break;
    }
    case 'iceSword': {
      // A sword moulded of clear ice: faceted blade, frosted guard, no steel in it.
      const ice = realMats().ice;
      core = add(G.box, ice, 0.12, 0.04, 1.2, 0.15); core.castShadow = true;
      add(G.oct, ice, 0.06, 0.02, 0.24, 0.8);
      
      add(G.oct, ice, 0.28, 0.07, 0.1, -0.45); add(G.cyl, ice, 0.035, 0.3, 0.035, -0.64).rotation.x = Math.PI / 2;
      break;
    }
    case 'moltenSword': {
      core = add(G.box, glowMat(color, 2.6), 0.11, 0.035, 1.15, 0.15);
      add(G.oct, glowMat(color, 2.6), 0.055, 0.02, 0.22, 0.78);
      add(G.box, glowMat(color, 1.4), 0.46, 0.06, 0.08, -0.45);
      add(G.box, realMats().grip, 0.06, 0.06, 0.32, -0.65);
      break;
    }
    case 'leaf': case 'leafBlade': {
      const hot = new THREE.Color(color), burning = hot.r > hot.g * 1.2; // the flame spirit's leaves burn orange
      const L = burning ? fireLeafMat() : realMats().leaf, rib = glowMat(burning ? 0xffc070 : 0xb8ff9a, 1.5, 0.85);
      core = add(leafGeo(), L, 0.6, 1, 0.82); core.castShadow = true; core.userData.flutter = true;
      add(G.box, rib, 0.012, 0.012, 0.7, 0.02, 0.03).userData.flutter = true;
      if (style === 'leafBlade') add(G.box, realMats().steel, 0.025, 0.02, 0.9);
      const swirl = new THREE.Group(); swirl.userData.swirl = true; grp.add(swirl);
      for (let i = 0; i < 2; i++) { const m = new THREE.Mesh(leafGeo(), L), a = i * Math.PI; m.scale.set(0.3, 1, 0.42); m.position.set(Math.cos(a) * 0.34, Math.sin(a) * 0.34, -0.25 - i * 0.15); m.rotation.set(0.4, a, 0.6); swirl.add(m); }
      break;
    }
    case 'thorn': core = add(G.cone, matterMat(0x5a4a2a, 0.7), 0.1, 0.7, 0.1); core.rotation.x = Math.PI / 2; core.castShadow = true; break;
    case 'droplet': core = add(G.sphere, realMats().water, 0.26, 0.26, 0.38); break;
    case 'orb': core = add(G.sphere, auraMat(0xffffff, 2.2, 1, { pow: 2.5 }), 0.12, 0.12, 0.12); add(G.sphere, auraMat(color, 1.8, 1, { pow: 1.3 }), 0.38, 0.38, 0.38); break;
    case 'fireball': {
      // A boiling solar-granulated incandescent core inside multi-layer turbulent plasma streaming back into a bow-shock wake.
      const solMat = solarMaterial();
      core = flameMesh(G.fsphere, solMat); core.scale.set(0.36, 0.36, 0.42); grp.add(core);
      const f1 = flameMesh(G.fsphere, flameMaterial(0xffd890, 0xff7a1c, 0xa01a04, { speed: 5.5, scale: 3.2 })); f1.scale.set(0.58, 0.58, 0.92); f1.position.z = -0.14; grp.add(f1);
      const f2 = flameMesh(G.fsphere, flameMaterial(0xffb858, 0xe8440a, 0x3a0802, { opacity: 0.72, speed: 6.8, scale: 4.1 })); f2.scale.set(0.86, 0.86, 1.55); f2.position.z = -0.36; grp.add(f2);
      const f3 = flameMesh(G.fsphere, flameMaterial(0xff6a20, 0x8a1604, 0x160301, { opacity: 0.42, speed: 7.5, scale: 4.8 })); f3.scale.set(1.08, 1.08, 2.15); f3.position.z = -0.62; grp.add(f3);
      // A ball of fire as big as a house is mostly smoke: black soot rolls over it, torn open where the fire burns through.
      if (size >= 2) {
        const pm = pyroMaterial({ scale: 2.6, seed: Math.random() * 17, opacity: 0.8 }); pm.uniforms.uProg.value = 0.2;
        const soot = new THREE.Mesh(G.fireball, pm); soot.scale.set(0.68, 0.66, 0.9); soot.position.z = -0.12; soot.renderOrder = 3;
        soot.onBeforeRender = () => { pm.uniforms.uTime.value = performance.now() / 1000; soot.rotation.x -= 0.02; }; grp.add(soot);
      }
      break;
    }
    case 'ember': core = add(G.sphere, glowMat(0xffd8a0, 2.4), 0.08, 0.08, 0.08); add(G.sphere, auraMat(color, 1.8, 1, { pow: 1.4 }), 0.24, 0.24, 0.24); break;
    case 'rock': core = add(rockMats().geo, rockMats().stone, 0.9, 0.75, 0.85); core.castShadow = true; break;
    case 'lava': { core = add(rockMats().geo, rockMats().magma, 0.8, 0.7, 0.8); const f = flameMesh(G.fsphere, flameMaterial(0xffd080, 0xff6a1a, 0x501004, { opacity: 0.6, speed: 3.5 })); f.scale.set(0.62, 0.62, 0.8); f.position.z = -0.1; grp.add(f); break; }
    // --- ninja tools and arts ---
    case 'shuriken': case 'giantShuriken': {
      // A throwing star of dark blued steel, lying flat and spinning; the great one folds out four long curved blades.
      const big = style === 'giantShuriken', R = realMats(), spin = new THREE.Group(); grp.add(spin); spin.userData.spin = big ? 22 : 34;
      const m = new THREE.Mesh(starGeo(big), R.blued); m.scale.setScalar(big ? 1.5 : 0.32); m.castShadow = true; spin.add(m);
      const blur = new THREE.Mesh(G.disc, glowMat(0xcfd8e0, 0.5, big ? 0.12 : 0.1)); blur.scale.setScalar(big ? 1.45 : 0.3); spin.add(blur);
      core = m; break;
    }
    case 'kunai': {
      // A kunai: a leaf-shaped blade, a cord-wrapped grip, a ring, and a paper tag fluttering from the ring.
      const R = realMats();
      core = add(G.oct, R.blued, 0.07, 0.02, 0.3, 0.22); core.castShadow = true;
      add(G.cyl, R.grip, 0.025, 0.2, 0.025, -0.05).rotation.x = Math.PI / 2;
      const r = add(GEO_TORUS(), R.blued, 0.05, 0.05, 0.05, -0.19); r.rotation.y = Math.PI / 2;
      const tag = add(G.plane, new THREE.MeshStandardMaterial({ map: tagTexture(), side: THREE.DoubleSide, roughness: 0.9 }), 0.045, 1, 0.13, -0.34); tag.userData.flutter = true;
      break;
    }
    case 'windStar': {
      // A whirring star of compressed wind: a bright core and four swept blades of moving air, spinning too fast to see.
      const spin = new THREE.Group(); grp.add(spin); spin.userData.spin = 40;
      spin.add(new THREE.Mesh(G.sphere, glowMat(0xeafcff, 2.2, 0.9))); spin.children[0].scale.setScalar(0.32);
      for (let i = 0; i < 4; i++) { const b = new THREE.Mesh(bladeGeo(), glowMat(0xc4f2ff, 1.6, 0.5)); b.rotation.y = i * Math.PI / 2; spin.add(b); }
      const disc = new THREE.Mesh(G.disc, glowMat(0xc4f2ff, 0.8, 0.18)); disc.scale.setScalar(1.3); spin.add(disc);
      core = spin; break;
    }
    case 'clayBird': {
      // A little bird of white clay with flapping wings.
      const clay = realMats().clay;
      core = add(G.sphere, clay, 0.16, 0.13, 0.3); core.castShadow = true;
      add(G.sphere, clay, 0.09, 0.09, 0.09, 0.27, 0.07); add(G.cone || G.oct, clay, 0.03, 0.03, 0.08, 0.36, 0.07);
      add(G.box, clay, 0.12, 0.02, 0.16, -0.3, 0.03);
      for (const sd of [-1, 1]) { const piv = new THREE.Group(); piv.position.set(sd * 0.1, 0.05, 0); piv.userData.wing = sd; const w = new THREE.Mesh(G.box, clay); w.scale.set(0.42, 0.02, 0.2); w.position.x = sd * 0.21; piv.add(w); grp.add(piv); }
      break;
    }
    case 'waterShark': {
      // A shark of water, jaws first, its body clear and catching the light.
      const W = realMats().water;
      core = add(G.sphere, W, 0.42, 0.4, 1.2); core.castShadow = true;
      add(G.oct, W, 0.05, 0.42, 0.3, -0.1, 0.42); add(G.oct, W, 0.05, 0.5, 0.3, -1.1, 0.1).rotation.x = -0.4;
      for (const sd of [-1, 1]) add(G.oct, W, 0.4, 0.04, 0.22, 0.1, -0.15).position.x = sd * 0.4;
      break;
    }
    case 'beastOrb': {
      // An orb so dense it is black, every colour wound round it at the rim.
      core = add(G.sphere, new THREE.MeshStandardMaterial({ color: 0x030205, roughness: 0.2, metalness: 0.5, envMapIntensity: 0.8 }), 1.1, 1.1, 1.1);
      const cols = [0xf3e2a6, 0x58e27a, 0x4fb6ff, 0xff6a2b, 0xd8a157];
      cols.forEach((c, i) => { const r = add(GEO_TORUS(), glowMat(c, 1.3, 0.4), 1.18 + i * 0.03, 1.25 + i * 0.05, 1.25 + i * 0.05); r.rotation.set(i * 0.7, i * 1.3, 0); r.userData.spinAxis = i; });
      add(G.sphere, glowMat(0x7a4aff, 0.8, 0.1, THREE.BackSide), 1.35, 1.35, 1.35);
      break;
    }
    case 'shard': core = add(G.oct, color === 0xf3e2a6 ? realMats().steel : realMats().ice, 0.12, 0.12, 0.5); core.castShadow = true; break;
    case 'seed': core = add(G.sphere, matterMat(0x6a5232, 0.6), 0.16, 0.14, 0.22); add(G.sphere, auraMat(color, 0.9, 1, { pow: 1.4 }), 0.3, 0.3, 0.36); break;
    case 'hound': {
      // A hound of shadow: a dark lean body, pricked ears and two lit eyes, running nose first.
      const dark = solidMat(0x0c0812, 0x1a1030, 0.5);
      core = add(G.sphere, dark, 0.32, 0.3, 0.7); add(G.sphere, dark, 0.2, 0.2, 0.28, 0.55, 0.12); add(G.cone, dark, 0.07, 0.2, 0.07, 0.45, 0.32).rotation.x = -0.3;
      add(G.cone, dark, 0.07, 0.2, 0.07, 0.45, 0.32).position.x = 0.1; grp.children[grp.children.length - 2].position.x = -0.1;
      for (const s of [-1, 1]) add(G.sphere, glowMat(color, 3), 0.045, 0.035, 0.03, 0.72, 0.16).position.x = s * 0.08;
      add(G.sphere, auraMat(color, 0.8, 1, { pow: 1.2 }), 0.5, 0.45, 1.0, -0.1);
      break;
    }
    case 'icicle': {
      // A lance of clear ice, six-sided and needle-tipped, frost smoking off it.
      core = add(G.hexLance, realMats().ice, 0.16, 0.16, 1.1); core.rotation.x = Math.PI / 2; core.castShadow = true;
      break;
    }
    case 'windBlade': {
      // A crescent of moving air, barely there: a pale edge and a faint shimmer behind it.
      core = add(G.crescent, glowMat(0xeafff4, 0.9, 0.42), 1.1, 1.1, 1.1); core.rotation.x = -Math.PI / 2;
      add(G.crescent, glowMat(color, 0.5, 0.1), 1.35, 1.35, 1.6, -0.15).rotation.x = -Math.PI / 2;
      break;
    }
    case 'ballLightning': {
      // A ball of lightning: a small white-hot heart in a thin violet skin, crawling with arcs. The arcs carry it; a
      // big soft glow round it only blooms into a white blot that hides them.
      core = add(G.sphere, glowMat(0xffffff, 2.4), 0.1, 0.1, 0.1);
      add(G.sphere, auraMat(color, 1.1, 0.8, { pow: 2.2 }), 0.4, 0.4, 0.4);
      for (let i = 0; i < 5; i++) { const t = add(G.arcRing, glowMat(0xece6ff, 2.2, 0.85), 0.3 + 0.08 * Math.random(), 0.3 + 0.08 * Math.random(), 0.3 + 0.08 * Math.random()); t.rotation.set(Math.random() * 3, Math.random() * 3, 0); }
      break;
    }
    case 'chaos': core = add(G.sphere, auraMat(0xffffff, 2.6, 1, { pow: 2.2 }), 0.22, 0.22, 0.22); add(G.sphere, auraMat(0x9a7aff, 1.6, 1, { pow: 1.2 }), 0.62, 0.62, 0.62); break;
    default: core = add(G.sphere, auraMat(0xffffff, 2, 1, { pow: 2.5 }), 0.12, 0.12, 0.12); add(G.sphere, auraMat(color, 1.8, 1, { pow: 1.3 }), 0.38, 0.38, 0.38);
  }
  // A big fireball is drawn the size it hits, not swollen past it: past a size of 1.5 it grows more slowly.
  grp.scale.setScalar(style === 'fireball' && size > 1.5 ? 1.45 * 1.5 * (size / 1.5) ** 0.55 : size * 1.45); grp.userData.core = core;
  return grp;
}

// Falling objects for strikes.
export function strikeMesh(style, color) {
  const grp = new THREE.Group();
  const add = (geo, mat, sx, sy, sz, y = 0) => { const m = new THREE.Mesh(geo, mat); m.scale.set(sx, sy, sz); m.position.y = y; m.castShadow = !mat.transparent; grp.add(m); return m; };
  switch (style) {
    case 'iceSword': case 'sword': {
      // A great sword of real steel (or clear ice), point down; only a thin line of qi runs along its edges.
      const R = realMats(), blade = style === 'iceSword' ? R.ice : R.steel;
      const b = add(G.box, blade, 0.7, 7, 0.12, 3.5); b.castShadow = true; add(G.oct, blade, 0.35, 1.2, 0.06, -0.4);
      for (const s of [-1, 1]) add(G.box, glowMat(color, 0.7, 0.35), 0.025, 7.0, 0.05, 3.5).position.x = s * 0.36;
      add(G.box, style === 'iceSword' ? R.ice : R.gold, 2.6, 0.35, 0.4, 7.2).castShadow = true; add(G.box, style === 'iceSword' ? R.ice : R.grip, 0.3, 1.6, 0.3, 8.2);
      if (style === 'sword') add(G.sphere, R.gold, 0.32, 0.32, 0.32, 9.1);
      break; }
    case 'moltenSword': add(G.box, glowMat(color, 2.4), 0.18, 1.9, 0.05, 0.95); add(G.box, glowMat(color, 1.2), 0.6, 0.09, 0.1, 1.95); break;
    case 'meteor': {
      // Superheated magma-cracked asteroid with blazing atmospheric re-entry plasma bow-shock cone streaming above it.
      add(rockMats().geo, rockMats().magma, 3.8, 3.3, 3.6);
      // Additive, so it is kept orange and thin: seven of them falling together must not add up to a white wall.
      const bow = flameMesh(G.fsphere, flameMaterial(0xffb050, 0xe85a10, 0x5a0e02, { opacity: 0.42, speed: 6.2, scale: 2.4 }));
      bow.scale.set(2.1, 3.6, 2.1); bow.position.y = 2.0; grp.add(bow);
      const wake = flameMesh(G.fsphere, flameMaterial(0xe0701c, 0x8a1c04, 0x1a0301, { opacity: 0.22, speed: 7.4, scale: 3.2 }));
      wake.scale.set(2.6, 5.4, 2.6); wake.position.y = 3.8; grp.add(wake);
      break;
    }
    case 'pillar': add(rockMats().column, rockMats().stone, 0.75, 5, 0.75, 2.5); add(rockMats().geo, rockMats().stone, 1.7, 0.9, 1.6, 5.0); break;
    case 'orbFall': add(G.sphere, auraMat(0xffffff, 2.4, 1, { pow: 2.4 }), 0.35, 0.35, 0.35); add(G.sphere, auraMat(color, 2, 1, { pow: 1.3 }), 1.1, 1.1, 1.1); break;
    default: add(G.sphere, auraMat(0xffffff, 2.2, 1, { pow: 2.4 }), 0.4, 0.4, 0.4); add(G.sphere, auraMat(color, 1.8, 1, { pow: 1.3 }), 1.2, 1.2, 1.2);
  }
  return grp;
}
