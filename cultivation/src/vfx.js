// Visual effects: a pooled additive particle field, short-lived meshes (shockwaves, spikes, flashes),
// a procedurally drawn formation-circle texture, and the meshes for every projectile style.
import * as THREE from 'three';
import { rockTextures } from './textures.js';
import { boulderGeometry } from './shapes.js';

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
    return q * 0.5 + vec2(mod(kind, 2.0) * 0.5, 0.5 - floor(kind / 2.0 + 0.01) * 0.5); }`;

export class Particles {
  constructor(scene, max = 12000) {
    this.max = max; this.cursor = 0; this.smoke = null;
    const g = new THREE.BufferGeometry();
    this.pos = new Float32Array(max * 3); this.col = new Float32Array(max * 3);
    this.size = new Float32Array(max); this.alpha = new Float32Array(max); this.kind = new Float32Array(max); this.rot = new Float32Array(max); this.spin = new Float32Array(max);
    this.vel = new Float32Array(max * 3); this.life = new Float32Array(max); this.maxLife = new Float32Array(max);
    this.grav = new Float32Array(max); this.drag = new Float32Array(max); this.s0 = new Float32Array(max); this.s1 = new Float32Array(max);
    g.setAttribute('position', new THREE.BufferAttribute(this.pos, 3).setUsage(THREE.DynamicDrawUsage));
    g.setAttribute('color', new THREE.BufferAttribute(this.col, 3).setUsage(THREE.DynamicDrawUsage));
    g.setAttribute('size', new THREE.BufferAttribute(this.size, 1).setUsage(THREE.DynamicDrawUsage));
    g.setAttribute('alpha', new THREE.BufferAttribute(this.alpha, 1).setUsage(THREE.DynamicDrawUsage));
    g.setAttribute('kind', new THREE.BufferAttribute(this.kind, 1).setUsage(THREE.DynamicDrawUsage));
    g.setAttribute('rot', new THREE.BufferAttribute(this.rot, 1).setUsage(THREE.DynamicDrawUsage));
    this.geo = g;
    this.mat = new THREE.ShaderMaterial({
      uniforms: { uScale: { value: 600 }, uMap: { value: particleAtlas() } },
      vertexShader: `attribute float size; attribute float alpha; attribute vec3 color; attribute float kind; attribute float rot;
        varying vec3 vColor; varying float vAlpha; varying float vKind; varying float vRot; uniform float uScale;
        void main(){ vColor = color; vAlpha = alpha; vKind = kind; vRot = rot; vec4 mv = modelViewMatrix * vec4(position,1.0);
          gl_PointSize = size * uScale / -mv.z * (kind > 0.5 && kind < 1.5 ? 1.35 : 1.0); gl_Position = projectionMatrix * mv; }`,
      fragmentShader: `varying vec3 vColor; varying float vAlpha; varying float vKind; varying float vRot; uniform sampler2D uMap;
        ${ATLAS_UV}
        void main(){
          vec4 t = texture2D(uMap, atlasUv(gl_PointCoord, vRot, vKind));
          float a = t.a * vAlpha; if (a < 0.003) discard;
          float flame = step(0.5, vKind) * step(vKind, 1.5);
          // Flames run from the colour at their tips to white-yellow at the root; glows and sparks keep their colour.
          float spark = step(2.5, vKind);
          vec3 c = vColor * mix(mix(1.7, 2.2, spark), 0.55 + 0.9 * t.r, flame);
          c = mix(c, vec3(1.0, 0.8, 0.48) * 1.9, flame * 0.75 * smoothstep(0.55, 1.0, t.r));
          gl_FragColor = vec4(c, a * mix(1.0, 0.8, flame)); }`,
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
    const i = this.cursor; this.cursor = (this.cursor + 1) % this.max;
    const i3 = i * 3;
    this.pos[i3] = x; this.pos[i3 + 1] = y; this.pos[i3 + 2] = z;
    this.vel[i3] = vx; this.vel[i3 + 1] = vy; this.vel[i3 + 2] = vz;
    this.col[i3] = tmpColor.r; this.col[i3 + 1] = tmpColor.g; this.col[i3 + 2] = tmpColor.b;
    this.life[i] = life; this.maxLife[i] = life; this.grav[i] = grav; this.drag[i] = drag;
    this.s0[i] = size; this.s1[i] = sizeEnd; this.size[i] = size; this.alpha[i] = 1; this.kind[i] = kind;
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
    const { pos, vel, life, maxLife, grav, drag, size, s0, s1, alpha, rot, spin } = this;
    for (let i = 0; i < this.max; i++) {
      if (life[i] <= 0) { if (alpha[i] !== 0) alpha[i] = 0; continue; }
      life[i] -= dt;
      const i3 = i * 3, k = Math.max(0, 1 - drag[i] * dt);
      vel[i3] *= k; vel[i3 + 1] = vel[i3 + 1] * k + grav[i] * dt; vel[i3 + 2] *= k;
      pos[i3] += vel[i3] * dt; pos[i3 + 1] += vel[i3 + 1] * dt; pos[i3 + 2] += vel[i3 + 2] * dt;
      rot[i] += spin[i] * dt;
      const t = Math.max(0, life[i] / maxLife[i]);
      size[i] = s1[i] + (s0[i] - s1[i]) * t; alpha[i] = Math.min(1, t * 2.2);
    }
    for (const n of ['position', 'color', 'size', 'alpha', 'kind', 'rot']) this.geo.attributes[n].needsUpdate = true;
    this.smoke?.update(dt);
  }
}
const HSL = {};

// Dust and smoke: soft billows with ordinary blending, so they darken what is behind them, lit from above and
// turning slowly as they rise, spread and thin.
export class Smoke {
  constructor(scene, max = 4000) {
    this.max = max; this.i = 0;
    const g = new THREE.BufferGeometry();
    this.pos = new Float32Array(max * 3); this.vel = new Float32Array(max * 3); this.col = new Float32Array(max * 3);
    this.size = new Float32Array(max); this.alpha = new Float32Array(max); this.life = new Float32Array(max); this.max0 = new Float32Array(max); this.grow = new Float32Array(max);
    this.rot = new Float32Array(max); this.spin = new Float32Array(max); this.buoy = new Float32Array(max); this.drag = new Float32Array(max);
    g.setAttribute('position', new THREE.BufferAttribute(this.pos, 3).setUsage(THREE.DynamicDrawUsage));
    g.setAttribute('color', new THREE.BufferAttribute(this.col, 3).setUsage(THREE.DynamicDrawUsage));
    g.setAttribute('size', new THREE.BufferAttribute(this.size, 1).setUsage(THREE.DynamicDrawUsage));
    g.setAttribute('alpha', new THREE.BufferAttribute(this.alpha, 1).setUsage(THREE.DynamicDrawUsage));
    g.setAttribute('rot', new THREE.BufferAttribute(this.rot, 1).setUsage(THREE.DynamicDrawUsage));
    this.mat = new THREE.ShaderMaterial({
      uniforms: { uScale: { value: 600 }, uMap: { value: particleAtlas() } },
      vertexShader: `attribute float size; attribute float alpha; attribute vec3 color; attribute float rot; varying vec3 vC; varying float vA; varying float vRot; uniform float uScale;
        void main(){ vC = color; vA = alpha; vRot = rot; vec4 mv = modelViewMatrix * vec4(position, 1.0); gl_PointSize = size * uScale / -mv.z; gl_Position = projectionMatrix * mv; }`,
      fragmentShader: `varying vec3 vC; varying float vA; varying float vRot; uniform sampler2D uMap;
        ${ATLAS_UV}
        void main(){ vec4 t = texture2D(uMap, atlasUv(gl_PointCoord, vRot, 2.0)); float a = t.a * vA; if (a < 0.004) discard;
          // Lit from above: the tops of the billows catch the sky, their undersides are in shadow.
          float lit = 0.55 + 0.6 * t.r + 0.25 * (0.5 - gl_PointCoord.y);
          gl_FragColor = vec4(vC * lit, a); }`,
      transparent: true, depthWrite: false,
    });
    this.points = new THREE.Points(g, this.mat); this.points.frustumCulled = false; this.points.renderOrder = 2; scene.add(this.points);
  }
  // buoy: upward acceleration (negative falls); drag: how quickly it slows.
  emit(x, y, z, vx, vy, vz, color, size, life, grow = 2, buoy = 0.6, drag = 1.6) {
    const i = this.i, i3 = i * 3; this.i = (this.i + 1) % this.max;
    this.pos[i3] = x; this.pos[i3 + 1] = y; this.pos[i3 + 2] = z; this.vel[i3] = vx; this.vel[i3 + 1] = vy; this.vel[i3 + 2] = vz;
    tmpColor.set(color); this.col[i3] = tmpColor.r; this.col[i3 + 1] = tmpColor.g; this.col[i3 + 2] = tmpColor.b;
    this.size[i] = size; this.life[i] = life; this.max0[i] = life; this.grow[i] = grow; this.buoy[i] = buoy; this.drag[i] = drag;
    this.rot[i] = Math.random() * 6.28; this.spin[i] = (Math.random() - 0.5) * 0.8;
  }
  update(dt) {
    for (let i = 0; i < this.max; i++) {
      if (this.life[i] <= 0) { this.alpha[i] = 0; continue; }
      this.life[i] -= dt; const i3 = i * 3, k = 1 - this.life[i] / this.max0[i], drag = Math.exp(-dt * this.drag[i]);
      this.vel[i3] *= drag; this.vel[i3 + 1] = this.vel[i3 + 1] * drag + dt * this.buoy[i]; this.vel[i3 + 2] *= drag;
      this.pos[i3] += this.vel[i3] * dt; this.pos[i3 + 1] += this.vel[i3 + 1] * dt; this.pos[i3 + 2] += this.vel[i3 + 2] * dt;
      this.size[i] += this.grow[i] * dt; this.rot[i] += this.spin[i] * dt;
      this.alpha[i] = Math.min(1, k * 8) * (1 - k) ** 1.3 * 0.8;
    }
    const a = this.points.geometry.attributes; a.position.needsUpdate = a.size.needsUpdate = a.alpha.needsUpdate = a.color.needsUpdate = a.rot.needsUpdate = true;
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

// Real-looking stuff for the things techniques throw: polished steel, water, ice, leaves.
let REAL = null;
function realMats() {
  if (REAL) return REAL;
  REAL = {
    steel: new THREE.MeshStandardMaterial({ color: 0xe4e8ee, metalness: 1, roughness: 0.16, envMapIntensity: 1.6 }),
    gold: new THREE.MeshStandardMaterial({ color: 0xc9a04e, metalness: 1, roughness: 0.32 }),
    grip: new THREE.MeshStandardMaterial({ color: 0x2c1a12, roughness: 0.85 }),
    water: new THREE.MeshPhysicalMaterial({ color: 0x9ad6ff, metalness: 0, roughness: 0.03, clearcoat: 1, clearcoatRoughness: 0.05, transparent: true, opacity: 0.78, envMapIntensity: 2.2, emissive: 0x1d5f9a, emissiveIntensity: 0.55 }),
    ice: new THREE.MeshPhysicalMaterial({ color: 0xd8f0ff, metalness: 0.05, roughness: 0.08, clearcoat: 1, transparent: true, opacity: 0.85, flatShading: true, envMapIntensity: 2, emissive: 0x3a8ad0, emissiveIntensity: 0.35 }),
    leaf: new THREE.MeshStandardMaterial({ color: 0x5cb04a, roughness: 0.55, side: THREE.DoubleSide, emissive: 0x2f8a3a, emissiveIntensity: 0.45 }),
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
};
export { G as GEO };

export class Transients {
  constructor(scene) { this.scene = scene; this.list = []; this.ground = () => 0; }
  add(obj, life, update, { dispose = false, geo = false, end = null } = {}) { this.scene.add(obj); this.list.push({ obj, life, t: 0, update, dispose, geo, end }); return obj; }
  update(dt) {
    for (let i = this.list.length - 1; i >= 0; i--) {
      const it = this.list[i]; it.t += dt; const k = Math.min(1, it.t / it.life);
      it.update?.(k, it.obj, dt);
      if (k >= 1) { this.scene.remove(it.obj); if (it.dispose) it.obj.traverse(o => o.material?.dispose?.()); if (it.geo) it.obj.geometry.dispose(); it.end?.(it.obj); this.list.splice(i, 1); }
    }
  }
  // Expanding ring on the ground.
  shockwave(p, color, radius, life = 0.45, y = 0.08, peak = 1) {
    const m = new THREE.Mesh(G.ring, new THREE.MeshBasicMaterial({ color: hdr(color, 2.5), transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide }));
    m.position.set(p.x, y + this.ground(p.x, p.z), p.z);
    return this.add(m, life, (k, o) => { const s = 0.3 + radius * (1 - (1 - k) ** 3); o.scale.set(s, 1, s); o.material.opacity = (1 - k) * peak; }, { dispose: true });
  }
  // Flat disc flash (an impact glow on the ground).
  groundFlash(p, color, radius, life = 0.35) {
    const m = new THREE.Mesh(G.plane, new THREE.MeshBasicMaterial({ map: softTexture(), color: hdr(color, 1.2), transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }));
    const d = groundDecal(m.material, radius, this.ground, p.x, p.z);
    return this.add(d, life, (k, o) => { o.material.opacity = (1 - k) * 0.6; }, { dispose: true, geo: true });
  }
  // A spike (cone) that bursts out of the ground and sinks back.
  spike(p, color, h = 1.8, w = 0.35, life = 0.8, mat = null, geo = G.cone) {
    const m = new THREE.Mesh(geo, mat || solidMat(color, color, 0.35));
    m.position.set(p.x + (Math.random() - 0.5) * 0.6, 0, p.z + (Math.random() - 0.5) * 0.6);
    const gy = this.ground(m.position.x, m.position.z);
    m.rotation.set((Math.random() - 0.5) * 0.5, Math.random() * 6, (Math.random() - 0.5) * 0.5); m.castShadow = true;
    return this.add(m, life, k => { const up = k < 0.15 ? k / 0.15 : k > 0.7 ? 1 - (k - 0.7) / 0.3 : 1; const e = 1 - (1 - up) ** 3; m.scale.set(w, h * e, w); m.position.y = gy + h * e / 2 - 0.05; });
  }
  // Vertical beam of light.
  pillar(p, color, h = 8, r = 0.6, life = 0.5, k = 2.5) {
    const m = new THREE.Mesh(G.cyl, new THREE.MeshBasicMaterial({ color: hdr(color, k), transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }));
    m.position.set(p.x, h / 2 + this.ground(p.x, p.z), p.z);
    return this.add(m, life, (k, o) => { const s = r * (1 - k * 0.7); o.scale.set(s, h, s); o.material.opacity = 1 - k; }, { dispose: true });
  }
}

// --- projectile meshes ----------------------------------------------------------------------------------------------
export function projectileMesh(style, color, size = 1) {
  const grp = new THREE.Group(); let core;
  const add = (geo, mat, sx, sy, sz, z = 0, y = 0) => { const m = new THREE.Mesh(geo, mat); m.scale.set(sx, sy, sz); m.position.set(0, y, z); grp.add(m); return m; };
  switch (style) {
    case 'sword': {
      // A flying sword of polished steel, its edge lit with qi.
      const R = realMats();
      core = add(G.box, R.steel, 0.1, 0.028, 1.15, 0.15); core.castShadow = true;
      add(G.oct, R.steel, 0.05, 0.016, 0.22, 0.78);
      add(G.box, glowMat(color, 1.8, 0.35), 0.15, 0.012, 1.3, 0.2);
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
      add(G.box, glowMat(color, 1.2, 0.25), 0.17, 0.02, 1.32, 0.2);
      add(G.oct, ice, 0.28, 0.07, 0.1, -0.45); add(G.cyl, ice, 0.035, 0.3, 0.035, -0.64).rotation.x = Math.PI / 2;
      break;
    }
    case 'moltenSword': {
      core = add(G.box, glowMat(color, 2.6), 0.11, 0.035, 1.15, 0.15);
      add(G.oct, glowMat(color, 2.6), 0.055, 0.02, 0.22, 0.78);
      add(G.box, glowMat(color, 1.4), 0.46, 0.06, 0.08, -0.45);
      add(G.box, glowMat(0x553322, 1), 0.06, 0.06, 0.32, -0.65);
      break;
    }
    case 'leaf': case 'leafBlade': core = add(G.sphere, realMats().leaf, 0.24, 0.035, 0.48); add(G.sphere, glowMat(color, 1.6, 0.3), 0.29, 0.05, 0.56); if (style === 'leafBlade') add(G.box, glowMat(0xf3e2a6, 2.6), 0.03, 0.03, 0.9); break;
    case 'thorn': core = add(G.cone, glowMat(color, 2.2), 0.12, 0.7, 0.12); core.rotation.x = Math.PI / 2; break;
    case 'droplet': core = add(G.sphere, realMats().water, 0.26, 0.26, 0.38); add(G.sphere, glowMat(color, 1.2, 0.22), 0.32, 0.32, 0.46); break;
    case 'orb': core = add(G.sphere, glowMat(color, 1.9), 0.3, 0.3, 0.3); break;
    case 'fireball': {
      // A white-hot heart inside rolling flame that streams back along its flight.
      core = add(G.sphere, glowMat(0xffe0a0, 2.2), 0.16, 0.16, 0.16);
      const f1 = flameMesh(G.fsphere, flameMaterial(0xfff1c0, 0xff8a2a, 0xb02a08, { speed: 4 })); f1.scale.set(0.42, 0.42, 0.6); f1.position.z = -0.08; grp.add(f1);
      const f2 = flameMesh(G.fsphere, flameMaterial(0xffc070, 0xff5a14, 0x601004, { opacity: 0.55, speed: 5, scale: 3.4 })); f2.scale.set(0.6, 0.6, 0.95); f2.position.z = -0.2; grp.add(f2);
      break;
    }
    case 'ember': core = add(G.sphere, glowMat(color, 3), 0.13, 0.13, 0.13); break;
    case 'rock': core = add(rockMats().geo, rockMats().stone, 0.9, 0.75, 0.85); core.castShadow = true; break;
    case 'lava': { core = add(rockMats().geo, rockMats().magma, 0.8, 0.7, 0.8); const f = flameMesh(G.fsphere, flameMaterial(0xffd080, 0xff6a1a, 0x501004, { opacity: 0.6, speed: 3.5 })); f.scale.set(0.62, 0.62, 0.8); f.position.z = -0.1; grp.add(f); break; }
    case 'shard': core = add(G.oct, color === 0xf3e2a6 ? realMats().steel : realMats().ice, 0.12, 0.12, 0.5); add(G.oct, glowMat(color, 1.6, 0.3), 0.16, 0.16, 0.58); break;
    case 'seed': core = add(G.sphere, glowMat(color, 1.8), 0.22, 0.2, 0.28); break;
    case 'hound': {
      // A hound of shadow: a dark lean body, pricked ears and two lit eyes, running nose first.
      const dark = solidMat(0x0c0812, 0x1a1030, 0.5);
      core = add(G.sphere, dark, 0.32, 0.3, 0.7); add(G.sphere, dark, 0.2, 0.2, 0.28, 0.55, 0.12); add(G.cone, dark, 0.07, 0.2, 0.07, 0.45, 0.32).rotation.x = -0.3;
      add(G.cone, dark, 0.07, 0.2, 0.07, 0.45, 0.32).position.x = 0.1; grp.children[grp.children.length - 2].position.x = -0.1;
      for (const s of [-1, 1]) add(G.sphere, glowMat(color, 3), 0.045, 0.035, 0.03, 0.72, 0.16).position.x = s * 0.08;
      add(G.sphere, glowMat(color, 1, 0.3), 0.45, 0.4, 0.95, -0.1);
      break;
    }
    case 'icicle': {
      // A lance of clear ice, six-sided and needle-tipped, frost smoking off it.
      core = add(G.hexLance, realMats().ice, 0.16, 0.16, 1.1); core.rotation.x = Math.PI / 2; core.castShadow = true;
      add(G.sphere, glowMat(color, 0.9, 0.18), 0.22, 0.22, 0.8, -0.05);
      break;
    }
    case 'windBlade': {
      // A crescent of moving air, barely there: a pale edge and a faint shimmer behind it.
      core = add(G.crescent, glowMat(0xeafff4, 1.4, 0.55), 1.1, 1.1, 1.1); core.rotation.x = -Math.PI / 2;
      add(G.crescent, glowMat(color, 0.8, 0.18), 1.35, 1.35, 1.6, -0.15).rotation.x = -Math.PI / 2;
      break;
    }
    case 'ballLightning': {
      // A ball of lightning: a white-hot heart in a violet glow, crawling with arcs.
      core = add(G.sphere, glowMat(0xffffff, 3.2), 0.14, 0.14, 0.14);
      add(G.sphere, glowMat(color, 1.6, 0.4), 0.32, 0.32, 0.32);
      for (let i = 0; i < 3; i++) { const t = add(G.arcRing, glowMat(0xe8e0ff, 2.6, 0.8), 0.36, 0.36, 0.36); t.rotation.set(Math.random() * 3, Math.random() * 3, 0); }
      break;
    }
    case 'chaos': core = add(G.sphere, glowMat(0xffffff, 3), 0.32, 0.32, 0.32); add(G.ico, glowMat(0x9a7aff, 2, 0.5), 0.55, 0.55, 0.55); break;
    default: core = add(G.sphere, glowMat(color, 2), 0.3, 0.3, 0.3);
  }
  grp.scale.setScalar(size); grp.userData.core = core;
  return grp;
}

// Falling objects for strikes.
export function strikeMesh(style, color) {
  const grp = new THREE.Group();
  const add = (geo, mat, sx, sy, sz, y = 0) => { const m = new THREE.Mesh(geo, mat); m.scale.set(sx, sy, sz); m.position.y = y; m.castShadow = !mat.transparent; grp.add(m); return m; };
  switch (style) {
    case 'iceSword': case 'sword':
      add(G.box, glowMat(color, 2.2), 0.7, 7, 0.18, 3.5); add(G.oct, glowMat(color, 2.2), 0.35, 1.2, 0.09, -0.4);
      add(G.box, glowMat(color, 1.2), 2.6, 0.35, 0.4, 7.2); add(G.box, glowMat(0x445566, 1), 0.3, 1.6, 0.3, 8.2); break;
    case 'moltenSword': add(G.box, glowMat(color, 2.4), 0.18, 1.9, 0.05, 0.95); add(G.box, glowMat(color, 1.2), 0.6, 0.09, 0.1, 1.95); break;
    case 'meteor': { add(rockMats().geo, rockMats().magma, 3.6, 3.2, 3.4); const f = flameMesh(G.fsphere, flameMaterial(0xffe0a0, 0xff6a1a, 0x701808, { opacity: 0.75, speed: 3, scale: 1.4 })); f.scale.set(2.5, 3.2, 2.5); f.position.y = 0.6; grp.add(f); break; }
    case 'pillar': add(rockMats().column, rockMats().stone, 0.75, 5, 0.75, 2.5); add(rockMats().geo, rockMats().stone, 1.7, 0.9, 1.6, 5.0); add(G.cyl, glowMat(color, 1.6, 0.6), 0.8, 0.12, 0.8, 1.6); break;
    case 'orbFall': add(G.sphere, glowMat(color, 2.6), 0.8, 0.8, 0.8); break;
    default: add(G.sphere, glowMat(color, 2), 1, 1, 1);
  }
  return grp;
}
