// Visual effects: a pooled additive particle field, short-lived meshes (shockwaves, spikes, flashes),
// a procedurally drawn formation-circle texture, and the meshes for every projectile style.
import * as THREE from 'three';
import { rockTextures } from './textures.js';
import { boulderGeometry } from './shapes.js';

const tmpColor = new THREE.Color();
export const hdr = (hex, k = 2.2) => new THREE.Color(hex).multiplyScalar(k);

// --- particles ------------------------------------------------------------------------------------------------------
export class Particles {
  constructor(scene, max = 12000) {
    this.max = max; this.cursor = 0;
    const g = new THREE.BufferGeometry();
    this.pos = new Float32Array(max * 3); this.col = new Float32Array(max * 3);
    this.size = new Float32Array(max); this.alpha = new Float32Array(max);
    this.vel = new Float32Array(max * 3); this.life = new Float32Array(max); this.maxLife = new Float32Array(max);
    this.grav = new Float32Array(max); this.drag = new Float32Array(max); this.s0 = new Float32Array(max); this.s1 = new Float32Array(max);
    g.setAttribute('position', new THREE.BufferAttribute(this.pos, 3).setUsage(THREE.DynamicDrawUsage));
    g.setAttribute('color', new THREE.BufferAttribute(this.col, 3).setUsage(THREE.DynamicDrawUsage));
    g.setAttribute('size', new THREE.BufferAttribute(this.size, 1).setUsage(THREE.DynamicDrawUsage));
    g.setAttribute('alpha', new THREE.BufferAttribute(this.alpha, 1).setUsage(THREE.DynamicDrawUsage));
    this.geo = g;
    this.mat = new THREE.ShaderMaterial({
      uniforms: { uScale: { value: 600 } },
      vertexShader: `attribute float size; attribute float alpha; attribute vec3 color; varying vec3 vColor; varying float vAlpha; uniform float uScale;
        void main(){ vColor = color; vAlpha = alpha; vec4 mv = modelViewMatrix * vec4(position,1.0); gl_PointSize = size * uScale / -mv.z; gl_Position = projectionMatrix * mv; }`,
      fragmentShader: `varying vec3 vColor; varying float vAlpha;
        void main(){ float d = length(gl_PointCoord - 0.5); float a = smoothstep(0.5, 0.0, d); a *= a; if (vAlpha * a < 0.003) discard; gl_FragColor = vec4(vColor * 1.7, vAlpha * a); }`,
      transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
    });
    this.points = new THREE.Points(g, this.mat); this.points.frustumCulled = false;
    scene.add(this.points);
  }
  emit(x, y, z, vx, vy, vz, color, size = 0.6, life = 0.6, grav = 0, drag = 0, sizeEnd = 0) {
    const i = this.cursor; this.cursor = (this.cursor + 1) % this.max;
    const i3 = i * 3; tmpColor.set(color);
    this.pos[i3] = x; this.pos[i3 + 1] = y; this.pos[i3 + 2] = z;
    this.vel[i3] = vx; this.vel[i3 + 1] = vy; this.vel[i3 + 2] = vz;
    this.col[i3] = tmpColor.r; this.col[i3 + 1] = tmpColor.g; this.col[i3 + 2] = tmpColor.b;
    this.life[i] = life; this.maxLife[i] = life; this.grav[i] = grav; this.drag[i] = drag;
    this.s0[i] = size; this.s1[i] = sizeEnd; this.size[i] = size; this.alpha[i] = 1;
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
  update(dt) {
    const { pos, vel, life, maxLife, grav, drag, size, s0, s1, alpha } = this;
    for (let i = 0; i < this.max; i++) {
      if (life[i] <= 0) { if (alpha[i] !== 0) alpha[i] = 0; continue; }
      life[i] -= dt;
      const i3 = i * 3, k = Math.max(0, 1 - drag[i] * dt);
      vel[i3] *= k; vel[i3 + 1] = vel[i3 + 1] * k + grav[i] * dt; vel[i3 + 2] *= k;
      pos[i3] += vel[i3] * dt; pos[i3 + 1] += vel[i3 + 1] * dt; pos[i3 + 2] += vel[i3 + 2] * dt;
      const t = Math.max(0, life[i] / maxLife[i]);
      size[i] = s1[i] + (s0[i] - s1[i]) * t; alpha[i] = Math.min(1, t * 2.2);
    }
    for (const n of ['position', 'color', 'size', 'alpha']) this.geo.attributes[n].needsUpdate = true;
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
  plane: new THREE.PlaneGeometry(2, 2).rotateX(-Math.PI / 2),
};
export { G as GEO };

export class Transients {
  constructor(scene) { this.scene = scene; this.list = []; this.ground = () => 0; }
  add(obj, life, update, { dispose = false, geo = false } = {}) { this.scene.add(obj); this.list.push({ obj, life, t: 0, update, dispose, geo }); return obj; }
  update(dt) {
    for (let i = this.list.length - 1; i >= 0; i--) {
      const it = this.list[i]; it.t += dt; const k = Math.min(1, it.t / it.life);
      it.update?.(k, it.obj, dt);
      if (k >= 1) { this.scene.remove(it.obj); if (it.dispose) it.obj.traverse(o => o.material?.dispose?.()); if (it.geo) it.obj.geometry.dispose(); this.list.splice(i, 1); }
    }
  }
  // Expanding ring on the ground.
  shockwave(p, color, radius, life = 0.45, y = 0.08) {
    const m = new THREE.Mesh(G.ring, new THREE.MeshBasicMaterial({ color: hdr(color, 2.5), transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide }));
    m.position.set(p.x, y + this.ground(p.x, p.z), p.z);
    return this.add(m, life, (k, o) => { const s = 0.3 + radius * (1 - (1 - k) ** 3); o.scale.set(s, 1, s); o.material.opacity = 1 - k; }, { dispose: true });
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
  pillar(p, color, h = 8, r = 0.6, life = 0.5) {
    const m = new THREE.Mesh(G.cyl, new THREE.MeshBasicMaterial({ color: hdr(color, 2.5), transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }));
    m.position.set(p.x, h / 2 + this.ground(p.x, p.z), p.z);
    return this.add(m, life, (k, o) => { const s = r * (1 - k * 0.7); o.scale.set(s, h, s); o.material.opacity = 1 - k; }, { dispose: true });
  }
}

// --- projectile meshes ----------------------------------------------------------------------------------------------
export function projectileMesh(style, color, size = 1) {
  const grp = new THREE.Group(); let core;
  const add = (geo, mat, sx, sy, sz, z = 0, y = 0) => { const m = new THREE.Mesh(geo, mat); m.scale.set(sx, sy, sz); m.position.set(0, y, z); grp.add(m); return m; };
  switch (style) {
    case 'sword': case 'moltenSword': {
      core = add(G.box, glowMat(color, 2.6), 0.11, 0.035, 1.15, 0.15);
      add(G.oct, glowMat(color, 2.6), 0.055, 0.02, 0.22, 0.78);
      add(G.box, glowMat(color, 1.4), 0.46, 0.06, 0.08, -0.45);
      add(G.box, glowMat(0x553322, 1), 0.06, 0.06, 0.32, -0.65);
      break;
    }
    case 'leaf': case 'leafBlade': core = add(G.sphere, glowMat(color, 2.2), 0.24, 0.05, 0.48); if (style === 'leafBlade') add(G.box, glowMat(0xf3e2a6, 2.6), 0.03, 0.03, 0.9); break;
    case 'thorn': core = add(G.cone, glowMat(color, 2.2), 0.12, 0.7, 0.12); core.rotation.x = Math.PI / 2; break;
    case 'droplet': core = add(G.sphere, glowMat(color, 2.4), 0.26, 0.26, 0.38); break;
    case 'orb': core = add(G.sphere, glowMat(color, 1.9), 0.3, 0.3, 0.3); break;
    case 'fireball': core = add(G.sphere, glowMat(0xfff0c0, 3), 0.24, 0.24, 0.24); add(G.sphere, glowMat(color, 2.2, 0.55), 0.42, 0.42, 0.42); break;
    case 'ember': core = add(G.sphere, glowMat(color, 3), 0.13, 0.13, 0.13); break;
    case 'rock': core = add(rockMats().geo, rockMats().stone, 0.9, 0.75, 0.85); core.castShadow = true; break;
    case 'lava': core = add(rockMats().geo, rockMats().magma, 0.8, 0.7, 0.8); add(G.sphere, glowMat(0xff7a2a, 1.4, 0.35), 0.48, 0.48, 0.48); break;
    case 'shard': core = add(G.oct, glowMat(color, 2.2), 0.12, 0.12, 0.5); break;
    case 'seed': core = add(G.sphere, glowMat(color, 1.8), 0.22, 0.2, 0.28); break;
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
    case 'meteor': add(rockMats().geo, rockMats().magma, 3.6, 3.2, 3.4); add(G.sphere, glowMat(0xff7a2a, 1.5, 0.3), 2.4, 2.4, 2.4); break;
    case 'pillar': add(rockMats().column, rockMats().stone, 0.75, 5, 0.75, 2.5); add(rockMats().geo, rockMats().stone, 1.7, 0.9, 1.6, 5.0); add(G.cyl, glowMat(color, 1.6, 0.6), 0.8, 0.12, 0.8, 1.6); break;
    case 'orbFall': add(G.sphere, glowMat(color, 2.6), 0.8, 0.8, 0.8); break;
    default: add(G.sphere, glowMat(color, 2), 1, 1, 1);
  }
  return grp;
}
