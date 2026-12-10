// The valley: terrain that craters, a painted sky and ink-wash mountains, grass that burns, freezes and regrows,
// and sect buildings made of pieces that break off, collapse when unsupported, tumble and settle as rubble.
import * as THREE from 'three';

export const SIZE = 200, SEG = 160, HALF = SIZE / 2, LIMIT = 80, WATER = -1.2;
const STEP = SIZE / SEG, CELL = 2, GRID = Math.ceil(SIZE / CELL);
const LAKE = { x: -30, z: 24, r: 15 }, HILL = { x: 34, z: -32, r: 22, h: 9 };
const smooth = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };

function baseHeight(x, z) {
  let h = Math.sin(x * 0.045) * 1.5 + Math.cos(z * 0.05 + 1.3) * 1.3 + Math.sin((x + z) * 0.09) * 0.55 + Math.sin(x * 0.17 - z * 0.13) * 0.22;
  h *= 0.3 + 0.7 * smooth(8, 26, Math.hypot(x, z)); // a flat meadow where you start
  const dh = Math.hypot(x - HILL.x, z - HILL.z); h += HILL.h * Math.exp(-(dh * dh) / (2 * (HILL.r * 0.42) ** 2));
  const dl = Math.hypot(x - LAKE.x, z - LAKE.z); h = h + (-4 - h) * smooth(LAKE.r * 1.45, LAKE.r * 0.55, dl);
  const r = Math.hypot(x, z), a = Math.atan2(z, x);
  h += smooth(68, 98, r) * (16 + 9 * Math.sin(a * 5 + 1) + 5 * Math.sin(a * 11));
  return h;
}

// Material colours (pieces) and how hard they are to break.
export const MATS = {
  stone:   { color: 0x9a978c, strength: 6,   density: 2.4 },
  plaster: { color: 0xeee6d6, strength: 3,   density: 1.6 },
  lacquer: { color: 0xa8382c, strength: 3.5, density: 0.9, flam: true },
  wood:    { color: 0x7a5636, strength: 3.2, density: 0.8, flam: true },
  tile:    { color: 0x3c4650, strength: 3,   density: 1.8 },
  gold:    { color: 0xd9b45a, strength: 4,   density: 2 },
  bamboo:  { color: 0x8dbb5a, strength: 1.8, density: 0.5, flam: true },
  leaf:    { color: 0x5f8f4a, strength: 1.4, density: 0.3, flam: true },
  pine:    { color: 0x3f6b4e, strength: 1.4, density: 0.3, flam: true },
  trunk:   { color: 0x5e4630, strength: 2.6, density: 0.8, flam: true },
  lamp:    { color: 0xffd9a0, strength: 2,   density: 1 },
};

// --- sky and distant mountains --------------------------------------------------------------------------------
function buildSky(scene) {
  const sky = new THREE.Mesh(new THREE.SphereGeometry(420, 32, 16), new THREE.ShaderMaterial({
    side: THREE.BackSide, depthWrite: false, fog: false,
    uniforms: { sun: { value: new THREE.Vector3(-0.45, 0.5, -0.74).normalize() } },
    vertexShader: 'varying vec3 vDir; void main(){ vDir = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }',
    fragmentShader: `varying vec3 vDir; uniform vec3 sun;
      void main(){ float h = clamp(vDir.y, -0.2, 1.0);
        vec3 horizon = vec3(0.93, 0.90, 0.80), mid = vec3(0.70, 0.82, 0.86), top = vec3(0.42, 0.62, 0.78);
        vec3 c = mix(horizon, mid, smoothstep(0.0, 0.25, h)); c = mix(c, top, smoothstep(0.25, 0.9, h));
        float s = max(dot(normalize(vDir), sun), 0.0);
        c += vec3(1.0, 0.85, 0.6) * (pow(s, 600.0) * 0.6 + pow(s, 12.0) * 0.18);
        gl_FragColor = vec4(min(c, vec3(0.97)), 1.0); }`,
  }));
  scene.add(sky);
  // Ink-wash ranges: each farther layer is paler, as in a landscape scroll.
  const layers = [[175, 0x5d776d, 34], [235, 0x86a09a, 48], [300, 0xb0c2bb, 62]];
  layers.forEach(([R, col, H], k) => {
    const n = 220, pos = [], idx = [];
    for (let i = 0; i <= n; i++) {
      const a = i / n * Math.PI * 2, t = a * (3 + k);
      const h = H * Math.max(0.05, 0.45 + 0.3 * Math.sin(t * 1.7 + k) + 0.18 * Math.sin(t * 4.3 + k * 2) + 0.1 * Math.sin(t * 9.1)) ** 1.4;
      pos.push(Math.cos(a) * R, -20, Math.sin(a) * R, Math.cos(a) * R, h, Math.sin(a) * R);
      if (i < n) idx.push(i * 2, i * 2 + 1, i * 2 + 2, i * 2 + 1, i * 2 + 3, i * 2 + 2);
    }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx);
    scene.add(new THREE.Mesh(g, new THREE.MeshBasicMaterial({ color: col, side: THREE.DoubleSide, fog: false })));
  });
  // Mist banks at the feet of the ranges.
  const c = document.createElement('canvas'); c.width = c.height = 128; const x = c.getContext('2d');
  const gr = x.createRadialGradient(64, 64, 0, 64, 64, 64); gr.addColorStop(0, 'rgba(255,255,255,0.85)'); gr.addColorStop(1, 'rgba(255,255,255,0)');
  x.fillStyle = gr; x.fillRect(0, 0, 128, 128);
  const tex = new THREE.CanvasTexture(c);
  for (let i = 0; i < 40; i++) {
    const a = Math.random() * Math.PI * 2, R = 150 + Math.random() * 120;
    const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, color: 0xf4f1e6, transparent: true, opacity: 0.55, depthWrite: false, fog: false }));
    s.position.set(Math.cos(a) * R, 6 + Math.random() * 14, Math.sin(a) * R); s.scale.set(90 + Math.random() * 80, 22 + Math.random() * 14, 1);
    scene.add(s);
  }
}

export class World {
  constructor(scene) {
    this.scene = scene;
    this.h = new Float32Array((SEG + 1) ** 2); this.dirt = new Float32Array((SEG + 1) ** 2);
    buildSky(scene);
    this.buildTerrain();
    const water = new THREE.Mesh(new THREE.CircleGeometry(LAKE.r * 1.55, 48).rotateX(-Math.PI / 2), new THREE.MeshStandardMaterial({ color: 0x5f9ea3, transparent: true, opacity: 0.8, roughness: 0.12, metalness: 0.1 }));
    water.position.set(LAKE.x, WATER, LAKE.z); water.receiveShadow = true; scene.add(water);
    this.pieceGeo = { box: new THREE.BoxGeometry(1, 1, 1), cyl: new THREE.CylinderGeometry(0.5, 0.5, 1, 10), cone: new THREE.ConeGeometry(0.5, 1, 8) };
    this.pieceMat = new THREE.MeshLambertMaterial({ color: 0xffffff });
    this.time = 0; this.normalsDirty = false;
    this.reset();
  }

  // --- terrain ----------------------------------------------------------------------------------------------------
  buildTerrain() {
    const g = new THREE.PlaneGeometry(SIZE, SIZE, SEG, SEG).rotateX(-Math.PI / 2);
    g.setAttribute('color', new THREE.Float32BufferAttribute(new Float32Array(g.attributes.position.count * 3), 3));
    this.terrain = new THREE.Mesh(g, new THREE.MeshLambertMaterial({ vertexColors: true }));
    this.terrain.receiveShadow = true; this.scene.add(this.terrain);
    // A far skirt so the edge of the map never shows.
    const skirt = new THREE.Mesh(new THREE.RingGeometry(HALF * 1.35, 420, 48).rotateX(-Math.PI / 2), new THREE.MeshLambertMaterial({ color: 0x7d8f70 }));
    skirt.position.y = 12; this.scene.add(skirt);
  }
  resetTerrain() {
    for (let iz = 0; iz <= SEG; iz++) for (let ix = 0; ix <= SEG; ix++) { const i = iz * (SEG + 1) + ix; this.h[i] = baseHeight(-HALF + ix * STEP, -HALF + iz * STEP); this.dirt[i] = 0; }
    this.refreshTerrain(0, SEG, 0, SEG); this.terrain.geometry.computeVertexNormals();
  }
  refreshTerrain(x0, x1, z0, z1) {
    const pos = this.terrain.geometry.attributes.position, col = this.terrain.geometry.attributes.color, c = new THREE.Color();
    for (let iz = z0; iz <= z1; iz++) for (let ix = x0; ix <= x1; ix++) {
      const i = iz * (SEG + 1) + ix, y = this.h[i], x = -HALF + ix * STEP, z = -HALF + iz * STEP;
      pos.setY(i, y);
      const n = Math.sin(x * 0.21 + z * 0.13) * 0.5 + Math.sin(x * 0.07 - z * 0.11) * 0.5;
      c.setHex(0x7fa457).lerp(new THREE.Color(0xb3b763), 0.35 + 0.3 * n);
      if (y < WATER + 0.6) c.lerp(new THREE.Color(0xcdbb8a), smooth(WATER + 0.6, WATER - 0.2, y));
      if (y > 9) c.lerp(new THREE.Color(0x8b8a7c), smooth(9, 20, y));
      if (this.dirt[i] > 0) c.lerp(new THREE.Color(0x6b5640), Math.min(1, this.dirt[i]));
      col.setXYZ(i, c.r, c.g, c.b);
    }
    pos.needsUpdate = true; col.needsUpdate = true;
  }
  heightAt(x, z) {
    const fx = Math.min(SEG - 1e-3, Math.max(0, (x + HALF) / STEP)), fz = Math.min(SEG - 1e-3, Math.max(0, (z + HALF) / STEP));
    const ix = Math.floor(fx), iz = Math.floor(fz), tx = fx - ix, tz = fz - iz, W = SEG + 1, h = this.h;
    const a = h[iz * W + ix], b = h[iz * W + ix + 1], c = h[(iz + 1) * W + ix], d = h[(iz + 1) * W + ix + 1];
    return (a * (1 - tx) + b * tx) * (1 - tz) + (c * (1 - tx) + d * tx) * tz;
  }
  // Ground you can stand on: cultivators (and beasts) walk on the lake's surface.
  floorAt(x, z) { return Math.max(this.heightAt(x, z), WATER); }
  isWater(x, z) { return this.heightAt(x, z) < WATER - 0.05; }

  crater(x, z, r, depth) {
    const ix0 = Math.max(0, Math.floor((x - r + HALF) / STEP)), ix1 = Math.min(SEG, Math.ceil((x + r + HALF) / STEP));
    const iz0 = Math.max(0, Math.floor((z - r + HALF) / STEP)), iz1 = Math.min(SEG, Math.ceil((z + r + HALF) / STEP));
    for (let iz = iz0; iz <= iz1; iz++) for (let ix = ix0; ix <= ix1; ix++) {
      const d = Math.hypot(-HALF + ix * STEP - x, -HALF + iz * STEP - z) / r; if (d >= 1.25) continue;
      const i = iz * (SEG + 1) + ix;
      if (d < 1) { this.h[i] -= depth * (1 - d * d); this.dirt[i] = Math.max(this.dirt[i], 1 - d * 0.6); }
      else this.h[i] += depth * 0.15 * (1.25 - d) * 4 * (d - 1); // a small lip
    }
    this.refreshTerrain(ix0, ix1, iz0, iz1); this.normalsDirty = true;
    this.forCells(x, z, r, c => { if (c.ok) { this.setCell(c, 4); this.placeBlades(c); } });
    // Pieces standing on ground that is no longer there fall in.
    for (const p of this.piecesNear(x, z, r + 1)) if (p.state === 'static' && p.grounded && p.bb.min.y > this.heightAt(p.pos.x, p.pos.z) + 0.15) this.detach(p, new THREE.Vector3(0, 1, 0));
    for (const p of this.piecesNear(x, z, r + 1)) if (p.state === 'sleep') this.wake(p, new THREE.Vector3(0, 0.5, 0));
  }

  // --- grass: burns, freezes, regrows ---------------------------------------------------------------------------
  buildGrass() {
    if (this.grass) { this.scene.remove(this.grass); this.grass.geometry.dispose(); }
    this.cells = []; const blades = [];
    for (let gz = 0; gz < GRID; gz++) for (let gx = 0; gx < GRID; gx++) {
      const x = -HALF + (gx + 0.5) * CELL, z = -HALF + (gz + 0.5) * CELL;
      const c = { gx, gz, x, z, state: 0, t: 0, ok: false, start: 0, n: 0, char: 0 };
      this.cells.push(c);
      if (Math.hypot(x, z) > LIMIT + 6 || this.heightAt(x, z) < WATER + 0.25 || this.heightAt(x, z) > 14) continue;
      if (this.footprints.some(f => x > f[0] && x < f[1] && z > f[2] && z < f[3])) continue;
      c.ok = true; c.start = blades.length; c.n = 6;
      for (let k = 0; k < c.n; k++) blades.push({ c, dx: (Math.random() - 0.5) * CELL, dz: (Math.random() - 0.5) * CELL, yaw: Math.random() * 6.28, s: 0.6 + Math.random() * 0.8, tone: Math.random() });
    }
    this.blades = blades;
    const geo = new THREE.ConeGeometry(0.075, 0.55, 3).translate(0, 0.275, 0);
    const mat = new THREE.MeshLambertMaterial({ color: 0xffffff });
    mat.onBeforeCompile = sh => {
      sh.uniforms.uTime = this.grassTime = { value: 0 };
      sh.vertexShader = 'uniform float uTime;\n' + sh.vertexShader.replace('#include <begin_vertex>',
        '#include <begin_vertex>\n float sway = sin(uTime * 1.7 + instanceMatrix[3].x * 0.35 + instanceMatrix[3].z * 0.25) * 0.12 + sin(uTime * 3.1 + instanceMatrix[3].x) * 0.03;\n transformed.x += sway * position.y; transformed.z += sway * 0.5 * position.y;');
    };
    this.grass = new THREE.InstancedMesh(geo, mat, blades.length); this.grass.receiveShadow = true;
    this.grass.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(blades.length * 3), 3);
    this.scene.add(this.grass);
    for (const c of this.cells) if (c.ok) { this.placeBlades(c); this.colorCell(c); }
    this.burning = new Set(); this.frozen = new Set();
  }
  placeBlades(c) {
    const m = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), p = new THREE.Vector3(), s = new THREE.Vector3();
    for (let i = c.start; i < c.start + c.n; i++) {
      const b = this.blades[i], x = c.x + b.dx, z = c.z + b.dz, hide = c.state === 4;
      e.set((b.tone - 0.5) * 0.4, b.yaw, (b.s - 1) * 0.3); q.setFromEuler(e);
      p.set(x, this.heightAt(x, z) - 0.05, z); s.set(1, hide ? 0.001 : b.s, 1);
      this.grass.setMatrixAt(i, m.compose(p, q, s));
    }
    this.grass.instanceMatrix.needsUpdate = true;
  }
  colorCell(c) {
    const col = new THREE.Color(), base = new THREE.Color();
    for (let i = c.start; i < c.start + c.n; i++) {
      const b = this.blades[i];
      base.setHex(0x6f9f45).lerp(new THREE.Color(0xc4c45c), b.tone * 0.55);
      if (c.state === 1) col.setHex(b.tone > 0.5 ? 0xff8a2a : 0xffc04a);
      else if (c.state === 2) col.setHex(0x34302b);
      else if (c.state === 3) col.setHex(0xdcf0f6);
      else if (c.state === 5) col.copy(b.tone > 0.7 ? new THREE.Color(0xf4a8c8) : b.tone > 0.5 ? new THREE.Color(0xfff1a0) : base);
      else col.copy(base);
      this.grass.setColorAt(i, col);
    }
    this.grassColorsDirty = true;
  }
  setCell(c, state, t = 0) {
    if (!c.ok) return;
    this.burning.delete(c); this.frozen.delete(c);
    const wasDirt = c.state === 4;
    c.state = state; c.t = t;
    if (state === 1) this.burning.add(c); if (state === 3) this.frozen.add(c);
    this.colorCell(c);
    if (wasDirt !== (state === 4)) this.placeBlades(c);
  }
  cellAt(x, z) { const gx = Math.floor((x + HALF) / CELL), gz = Math.floor((z + HALF) / CELL); return gx >= 0 && gz >= 0 && gx < GRID && gz < GRID ? this.cells[gz * GRID + gx] : null; }
  forCells(x, z, r, fn) {
    const g0 = Math.floor((x - r + HALF) / CELL), g1 = Math.floor((x + r + HALF) / CELL), h0 = Math.floor((z - r + HALF) / CELL), h1 = Math.floor((z + r + HALF) / CELL);
    for (let gz = Math.max(0, h0); gz <= Math.min(GRID - 1, h1); gz++) for (let gx = Math.max(0, g0); gx <= Math.min(GRID - 1, g1); gx++) {
      const c = this.cells[gz * GRID + gx]; if (Math.hypot(c.x - x, c.z - z) <= r + CELL * 0.5) fn(c);
    }
  }
  // How a hit of each phase changes the land around it.
  affect(x, z, r, els, power = 1) {
    if (!els || !els.length) return;
    const fire = els.includes('fire'), water = els.includes('water'), wood = els.includes('wood');
    // Water puts fire out and frosts the grass (with Wood it waters it instead); Fire ignites; Wood regrows.
    this.forCells(x, z, r, c => {
      if (!c.ok) return;
      if (water && wood) { if (c.state !== 0) this.setCell(c, 5, 20); }
      else if (water) { if (c.state === 1 || c.state === 0 || c.state === 5) this.setCell(c, 3, 8 + power * 2); }
      else if (fire) { if (c.state === 0 || c.state === 5) this.setCell(c, 1, 2.2 + Math.random()); else if (c.state === 3) this.setCell(c, 0); }
      else if (wood) { if (c.state === 2 || c.state === 3 || c.state === 4 || (c.state === 0 && Math.random() < 0.5)) this.setCell(c, 5, 20); }
    });
    if (fire) for (const p of this.piecesNear(x, z, r)) if (MATS[p.mat].flam) this.char(p, 0.25);
  }
  char(p, k) { p.char = Math.min(0.85, p.char + k); this.tintPiece(p); }

  // --- pieces ---------------------------------------------------------------------------------------------------
  reset() {
    if (this.meshes) for (const m of Object.values(this.meshes)) { this.scene.remove(m); m.dispose(); }
    this.resetTerrain();
    this.pieces = []; this.hash = new Map(); this.dynamic = new Set(); this.pending = []; this.footprints = [];
    buildValley(this);
    this.meshes = {};
    for (const kind of ['box', 'cyl', 'cone']) {
      const list = this.pieces.filter(p => p.kind === kind);
      const m = new THREE.InstancedMesh(this.pieceGeo[kind], this.pieceMat, Math.max(1, list.length));
      m.castShadow = m.receiveShadow = true; m.count = list.length;
      m.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(Math.max(1, list.length) * 3), 3);
      list.forEach((p, i) => { p.mesh = m; p.idx = i; this.writePiece(p); this.tintPiece(p); });
      this.meshes[kind] = m; this.scene.add(m);
    }
    for (const p of this.pieces) this.link(p);
    this.buildGrass();
  }
  add(kind, x, y, z, w, h, d, mat, tone = 0.06) {
    const p = { kind, mat, pos: new THREE.Vector3(x, y + h / 2, z), quat: new THREE.Quaternion(), size: new THREE.Vector3(w, h, d),
      base: new THREE.Color(MATS[mat].color).offsetHSL(0, 0, (Math.random() - 0.5) * tone), char: 0,
      state: 'static', grounded: false, supporters: new Set(), supports: new Set(), vel: new THREE.Vector3(), ang: new THREE.Vector3(),
      mass: Math.max(0.05, w * h * d * MATS[mat].density), bb: new THREE.Box3(), keys: [], restT: 0, hitCd: 0 };
    if (kind !== 'box') p.mass *= 0.7;
    this.updateBB(p); this.insert(p); this.pieces.push(p);
    return p;
  }
  updateBB(p) {
    const m = new THREE.Matrix4().makeRotationFromQuaternion(p.quat).elements, hx = p.size.x / 2, hy = p.size.y / 2, hz = p.size.z / 2;
    const ex = Math.abs(m[0]) * hx + Math.abs(m[4]) * hy + Math.abs(m[8]) * hz, ey = Math.abs(m[1]) * hx + Math.abs(m[5]) * hy + Math.abs(m[9]) * hz, ez = Math.abs(m[2]) * hx + Math.abs(m[6]) * hy + Math.abs(m[10]) * hz;
    p.bb.min.set(p.pos.x - ex, p.pos.y - ey, p.pos.z - ez); p.bb.max.set(p.pos.x + ex, p.pos.y + ey, p.pos.z + ez);
    p.halfY = ey;
  }
  insert(p) {
    p.keys = [];
    for (let gx = Math.floor((p.bb.min.x + HALF) / CELL); gx <= Math.floor((p.bb.max.x + HALF) / CELL); gx++)
      for (let gz = Math.floor((p.bb.min.z + HALF) / CELL); gz <= Math.floor((p.bb.max.z + HALF) / CELL); gz++) {
        const k = gz * 1000 + gx; let s = this.hash.get(k); if (!s) this.hash.set(k, s = new Set()); s.add(p); p.keys.push(k);
      }
  }
  remove(p) { for (const k of p.keys) this.hash.get(k)?.delete(p); p.keys = []; }
  piecesNear(x, z, r) {
    const out = new Set();
    for (let gx = Math.floor((x - r + HALF) / CELL); gx <= Math.floor((x + r + HALF) / CELL); gx++)
      for (let gz = Math.floor((z - r + HALF) / CELL); gz <= Math.floor((z + r + HALF) / CELL); gz++) { const s = this.hash.get(gz * 1000 + gx); if (s) for (const p of s) out.add(p); }
    return out;
  }
  // Supports: which pieces rest on which. A piece with no ground and no supporter left falls.
  link(p) {
    const ground = Math.max(this.heightAt(p.bb.min.x, p.bb.min.z), this.heightAt(p.bb.max.x, p.bb.max.z), this.heightAt(p.bb.min.x, p.bb.max.z), this.heightAt(p.bb.max.x, p.bb.min.z), this.heightAt(p.pos.x, p.pos.z));
    p.grounded = p.bb.min.y <= ground + 0.1;
    for (const q of this.piecesNear(p.pos.x, p.pos.z, Math.max(p.size.x, p.size.z))) {
      if (q === p || q.pos.y >= p.pos.y - 0.05) continue;
      if (q.bb.max.y < p.bb.min.y - 0.06 || q.bb.max.y > p.bb.min.y + 0.8) continue;
      if (q.bb.max.x <= p.bb.min.x + 0.02 || q.bb.min.x >= p.bb.max.x - 0.02 || q.bb.max.z <= p.bb.min.z + 0.02 || q.bb.min.z >= p.bb.max.z - 0.02) continue;
      p.supporters.add(q); q.supports.add(p);
    }
  }
  writePiece(p) { p.mesh.setMatrixAt(p.idx, new THREE.Matrix4().compose(p.pos, p.quat, p.size)); p.mesh.instanceMatrix.needsUpdate = true; }
  tintPiece(p) { const c = p.base.clone().lerp(new THREE.Color(0x1e1a16), p.char); p.mesh.setColorAt(p.idx, c); p.mesh.instanceColor.needsUpdate = true; }

  detach(p, impulse) {
    if (p.state !== 'static') return;
    p.state = 'dyn'; this.remove(p); this.dynamic.add(p);
    p.vel.copy(impulse); p.ang.set((Math.random() - 0.5) * 6, (Math.random() - 0.5) * 6, (Math.random() - 0.5) * 6).multiplyScalar(Math.min(1.5, impulse.length() * 0.15 + 0.3));
    for (const q of p.supporters) q.supports.delete(p);
    for (const q of p.supports) { q.supporters.delete(p); if (q.state === 'static' && !q.grounded && q.supporters.size === 0) this.pending.push([q, 0.04 + Math.random() * 0.12]); }
    p.supporters.clear(); p.supports.clear();
  }
  wake(p, impulse) { if (p.state !== 'sleep') return; p.state = 'dyn'; this.remove(p); this.dynamic.add(p); p.vel.add(impulse); p.restT = 0; }

  // A blast against the pieces: those hit hard enough break off and fly.
  blast(c, radius, force, { metal = false } = {}) {
    let broke = 0; const dir = new THREE.Vector3();
    for (const p of this.piecesNear(c.x, c.z, radius + 1.5)) {
      const d = Math.max(0, p.pos.distanceTo(c) - Math.min(p.size.x, p.size.y, p.size.z) * 0.5);
      if (d > radius) continue;
      const k = 1 - d / radius, f = force * k * (metal ? 1.5 : 1);
      dir.subVectors(p.pos, c); dir.y = Math.max(dir.y, 0) + 0.6; dir.normalize();
      const v = dir.multiplyScalar(Math.min(26, f * 2.4 / Math.sqrt(p.mass + 0.3)));
      if (p.state === 'static') { if (f >= MATS[p.mat].strength) { this.detach(p, v); broke++; } }
      else if (p.state === 'sleep') this.wake(p, v);
      else p.vel.add(v.multiplyScalar(0.5));
    }
    return broke;
  }
  // Solid pieces for collision and aiming: standing structure and settled rubble.
  solidAt(x, y, z) {
    const s = this.hash.get(Math.floor((z + HALF) / CELL) * 1000 + Math.floor((x + HALF) / CELL));
    if (s) for (const p of s) if (x >= p.bb.min.x && x <= p.bb.max.x && y >= p.bb.min.y && y <= p.bb.max.y && z >= p.bb.min.z && z <= p.bb.max.z) return p;
    return null;
  }
  raycast(o, d, max = 140) {
    const p = new THREE.Vector3();
    for (let t = 0.5; t < max; t += 0.3) {
      p.copy(o).addScaledVector(d, t);
      if (p.y < this.floorAt(p.x, p.z)) {
        let a = t - 0.3, b = t; for (let i = 0; i < 6; i++) { const m = (a + b) / 2; p.copy(o).addScaledVector(d, m); if (p.y < this.floorAt(p.x, p.z)) b = m; else a = m; }
        p.copy(o).addScaledVector(d, b); return { point: p.clone(), dist: b, kind: 'ground' };
      }
      const hit = this.solidAt(p.x, p.y, p.z); if (hit) return { point: p.clone(), dist: t, kind: 'piece', piece: hit };
    }
    return null;
  }
  // Keep a body (cylinder) out of walls; returns the floor height under it (terrain, water or a piece's top).
  resolve(pos, radius, height) {
    let floor = this.floorAt(pos.x, pos.z);
    for (const p of this.piecesNear(pos.x, pos.z, radius + 1)) {
      if (p.state === 'dyn') continue;
      const b = p.bb;
      if (pos.x < b.min.x - radius || pos.x > b.max.x + radius || pos.z < b.min.z - radius || pos.z > b.max.z + radius) continue;
      if (pos.y >= b.max.y - 0.5) { if (pos.x > b.min.x - radius * 0.5 && pos.x < b.max.x + radius * 0.5 && pos.z > b.min.z - radius * 0.5 && pos.z < b.max.z + radius * 0.5) floor = Math.max(floor, b.max.y); continue; }
      if (pos.y + height < b.min.y) continue;
      const px = Math.min(pos.x - (b.min.x - radius), (b.max.x + radius) - pos.x), pz = Math.min(pos.z - (b.min.z - radius), (b.max.z + radius) - pos.z);
      if (px < pz) pos.x += pos.x < (b.min.x + b.max.x) / 2 ? -px : px; else pos.z += pos.z < (b.min.z + b.max.z) / 2 ? -pz : pz;
    }
    return floor;
  }

  update(dt, hooks) {
    this.time += dt;
    if (this.grassTime) this.grassTime.value = this.time;
    // Delayed collapses: pieces whose supports are gone.
    for (let i = this.pending.length - 1; i >= 0; i--) { const it = this.pending[i]; if ((it[1] -= dt) <= 0) { this.pending.splice(i, 1); this.detach(it[0], new THREE.Vector3((Math.random() - 0.5), -0.5, (Math.random() - 0.5))); } }
    // Falling pieces.
    const q = new THREE.Quaternion(), axis = new THREE.Vector3();
    for (const p of this.dynamic) {
      p.vel.y -= 22 * dt; p.pos.addScaledVector(p.vel, dt);
      const w = p.ang.length(); if (w > 1e-3) { q.setFromAxisAngle(axis.copy(p.ang).divideScalar(w), w * dt); p.quat.premultiply(q); }
      this.updateBB(p);
      let floor = this.floorAt(p.pos.x, p.pos.z);
      const below = this.solidAt(p.pos.x, p.bb.min.y - 0.05, p.pos.z);
      if (below && below.bb.max.y - p.bb.min.y < 0.6) floor = Math.max(floor, below.bb.max.y);
      let contact = false;
      if (p.bb.min.y < floor) {
        p.pos.y += floor - p.bb.min.y; contact = true;
        if (p.vel.y < 0) p.vel.y *= -0.25;
        p.vel.x *= 0.82; p.vel.z *= 0.82; p.ang.multiplyScalar(0.7);
      }
      p.hitCd = Math.max(0, p.hitCd - dt);
      const sp = p.vel.length();
      if (sp > 5 && p.hitCd <= 0) hooks?.debris?.(p, sp);
      if (contact && sp < 0.6 && p.ang.length() < 0.8) p.restT += dt; else p.restT = 0;
      if (p.restT > 0.35 || p.pos.y < -30) this.settle(p);
      this.writePiece(p);
    }
    // Fire spreads through dry grass; frost thaws.
    this.fireAcc = (this.fireAcc || 0) + dt;
    if (this.fireAcc > 0.1) {
      const step = this.fireAcc; this.fireAcc = 0;
      for (const c of [...this.burning]) {
        c.t -= step;
        for (const [dx, dz] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
          const n = this.cells[(c.gz + dz) * GRID + c.gx + dx];
          if (n && n.ok && (n.state === 0 || n.state === 5) && Math.random() < 0.55 * step) this.setCell(n, 1, 2 + Math.random() * 1.5);
        }
        if (Math.random() < 0.3) for (const p of this.piecesNear(c.x, c.z, 1)) if (MATS[p.mat].flam) { this.char(p, 0.08); if (p.char > 0.6 && (p.mat === 'leaf' || p.mat === 'pine' || p.mat === 'bamboo') && p.state === 'static' && Math.random() < 0.2) this.detach(p, new THREE.Vector3(0, 0.5, 0)); }
        if (c.t <= 0) this.setCell(c, 2);
      }
      for (const c of [...this.frozen]) if ((c.t -= step) <= 0) this.setCell(c, 0);
    }
    // Flames lick up from burning grass (capped so a wildfire cannot flood the particle pool).
    if (hooks?.flame && this.burning.size) {
      const chance = Math.min(1, dt * 7 * Math.min(1, 90 / this.burning.size));
      for (const c of this.burning) if (Math.random() < chance) hooks.flame(c.x + (Math.random() - 0.5) * CELL, this.heightAt(c.x, c.z), c.z + (Math.random() - 0.5) * CELL, c.t);
    }
    if (this.grassColorsDirty) { this.grass.instanceColor.needsUpdate = true; this.grassColorsDirty = false; }
    if (this.normalsDirty) { this.terrain.geometry.computeVertexNormals(); this.normalsDirty = false; }
  }
  settle(p) {
    this.dynamic.delete(p);
    if (p.pos.y < -30) { p.size.set(0, 0, 0); this.writePiece(p); return; }
    // Square the piece onto its broadest face so rubble lies flat.
    const e = new THREE.Euler().setFromQuaternion(p.quat, 'YXZ');
    e.x = Math.round(e.x / (Math.PI / 2)) * Math.PI / 2; e.z = Math.round(e.z / (Math.PI / 2)) * Math.PI / 2;
    p.quat.setFromEuler(e); p.vel.set(0, 0, 0); p.ang.set(0, 0, 0);
    this.updateBB(p); p.pos.y += this.floorAt(p.pos.x, p.pos.z) - p.bb.min.y; this.updateBB(p);
    const below = this.solidAt(p.pos.x, p.bb.min.y - 0.05, p.pos.z); if (below && below !== p) { p.pos.y += below.bb.max.y - p.bb.min.y; this.updateBB(p); }
    p.state = 'sleep'; this.insert(p); this.writePiece(p);
  }
  get stats() { return { pieces: this.pieces.length, falling: this.dynamic.size, burning: this.burning.size }; }
}

// --- the valley's buildings and plants (all made of pieces) --------------------------------------------------------
function buildValley(W) {
  const ground = (x, z, w, d) => Math.min(...[[0, 0], [-1, -1], [1, -1], [-1, 1], [1, 1]].map(([a, b]) => W.heightAt(x + a * w / 2, z + b * d / 2)));
  const foot = (x, z, w, d) => W.footprints.push([x - w / 2, x + w / 2, z - d / 2, z + d / 2]);
  const roof = (x, y, z, w, d, layers, mat = 'tile') => {
    let ww = w + 1.6, dd = d + 1.6, top = y;
    for (let i = 0; i < layers; i++) { W.add('box', x, top, z, ww, 0.32, dd, mat); top += 0.32; ww *= 0.72; dd *= 0.72; }
    for (const [sx, sz] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) W.add('box', x + sx * (w + 1.6) / 2 * 0.94, y + 0.32, z + sz * (d + 1.6) / 2 * 0.94, 0.3, 0.3, 0.3, 'tile');
    W.add('box', x, top, z, Math.max(0.4, ww * 0.6), 0.25, Math.max(0.4, dd * 0.6), 'tile');
    return top + 0.25;
  };
  // Wall of blocks between two corners, with an optional doorway.
  const wall = (x0, z0, x1, z1, y, h, mat, door = false, bw = 1, bh = 0.7, thick = 0.4) => {
    const len = Math.hypot(x1 - x0, z1 - z0), n = Math.max(1, Math.round(len / bw)), ux = (x1 - x0) / len, uz = (z1 - z0) / len, rows = Math.max(1, Math.round(h / bh)); bh = h / rows;
    for (let r = 0; r < rows; r++) for (let i = 0; i < n; i++) {
      const off = r % 2 ? 0.5 : 0; if (off && i === n - 1) continue;
      const t = (i + 0.5 + off) / n; if (door && Math.abs(t - 0.5) < 0.16 && r < rows * 0.7) continue;
      const cx = x0 + (x1 - x0) * t, cz = z0 + (z1 - z0) * t, seg = len / n;
      W.add('box', cx, y + r * bh, cz, Math.abs(ux) * seg + Math.abs(uz) * thick, bh, Math.abs(uz) * seg + Math.abs(ux) * thick, mat);
    }
  };
  const hall = (x, z, w, d, h, tiers = 1, mat = 'plaster') => {
    const g = ground(x, z, w + 2, d + 2); foot(x, z, w + 2, d + 2);
    W.add('box', x, g - 1, z, w + 1.2, 1.4, d + 1.2, 'stone', 0.02);
    let y = g + 0.4, ww = w, dd = d;
    for (let t = 0; t < tiers; t++) {
      for (const [sx, sz] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) W.add('cyl', x + sx * ww / 2, y, z + sz * dd / 2, 0.42, h, 0.42, 'lacquer', 0.02);
      wall(x - ww / 2 + 0.25, z + dd / 2, x + ww / 2 - 0.25, z + dd / 2, y, h, mat, true);
      wall(x - ww / 2 + 0.25, z - dd / 2, x + ww / 2 - 0.25, z - dd / 2, y, h, mat);
      wall(x - ww / 2, z - dd / 2 + 0.25, x - ww / 2, z + dd / 2 - 0.25, y, h, mat, t > 0);
      wall(x + ww / 2, z - dd / 2 + 0.25, x + ww / 2, z + dd / 2 - 0.25, y, h, mat, t > 0);
      y += h;
      W.add('box', x, y, z, ww + 0.6, 0.18, dd + 0.6, 'wood');
      y += 0.18;
      if (t < tiers - 1) { roof(x, y, z, ww, dd, 1); y += 0.32; ww *= 0.8; dd *= 0.8; h *= 0.85; }
    }
    return roof(x, y, z, ww, dd, 3);
  };
  // Pagoda on the hill.
  { const x = 31, z = -30, top = hall(x, z, 6, 6, 2.6, 5); for (let i = 0; i < 4; i++) W.add('cyl', x, top + i * 0.5, z, 0.5 - i * 0.08, 0.5, 0.5 - i * 0.08, 'gold'); }
  // Main sect hall and its gate.
  hall(0, -42, 14, 8, 3.4, 2);
  { const x = 0, z = -22, g = ground(x, z, 10, 2); foot(x, z, 10, 2);
    for (const sx of [-4, -1.4, 1.4, 4]) W.add('cyl', x + sx, g - 0.5, z, 0.55, (Math.abs(sx) > 2 ? 4.6 : 5.6) + 0.5, 0.55, 'lacquer', 0.02);
    W.add('box', x - 2.7, g + 4.1, z, 3.6, 0.5, 0.6, 'lacquer'); W.add('box', x + 2.7, g + 4.1, z, 3.6, 0.5, 0.6, 'lacquer');
    W.add('box', x, g + 5.1, z, 3.6, 0.5, 0.6, 'lacquer'); W.add('box', x, g + 4.1, z, 1.4, 1, 0.3, 'gold');
    roof(x - 2.7, g + 4.6, z, 2.6, 0.4, 2); roof(x + 2.7, g + 4.6, z, 2.6, 0.4, 2); roof(x, g + 5.6, z, 2.6, 0.4, 2); }
  // Lakeside pavilion.
  { const x = -14, z = 12, g = ground(x, z, 6, 6); foot(x, z, 6, 6);
    W.add('box', x, g - 0.8, z, 6, 1.2, 6, 'stone', 0.02);
    for (const [sx, sz] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) W.add('cyl', x + sx * 2.4, g + 0.4, z + sz * 2.4, 0.36, 3, 0.36, 'lacquer');
    for (const s of [-1, 1]) { wall(x - 2.2, z + s * 2.4, x + 2.2, z + s * 2.4, g + 0.4, 0.7, 'wood', false, 1.1, 0.7, 0.15); }
    W.add('box', x, g + 3.4, z, 5.4, 0.2, 5.4, 'wood'); const t = roof(x, g + 3.6, z, 4.8, 4.8, 4); W.add('cyl', x, t, z, 0.3, 0.6, 0.3, 'gold'); }
  // Village houses.
  for (const [x, z, w, d] of [[20, 14, 5, 4], [27, 20, 4, 4], [17, 23, 4, 5]]) hall(x, z, w, d, 2.4, 1);
  // Stone wall and watchtower on the west side.
  { const g = ground(-44, -14, 3, 30); foot(-44, -14, 3, 30);
    wall(-44, -28, -44, 0, g - 0.6, 3.6, 'stone', false, 1.2, 0.6, 1.2);
    for (let i = 0; i < 12; i++) if (i % 2 === 0) W.add('box', -44, g + 3, -27 + i * 2.3, 1.2, 0.6, 1, 'stone');
    const t = hall(-44, -32, 4, 4, 3, 2, 'stone'); W.add('cyl', -44, t, -32, 0.3, 0.6, 0.3, 'gold'); }
  // Stone lanterns along the path.
  for (let i = 0; i < 5; i++) for (const s of [-1, 1]) {
    const x = s * 3, z = -6 - i * 3.5, g = W.heightAt(x, z);
    W.add('box', x, g - 0.2, z, 0.7, 0.5, 0.7, 'stone'); W.add('box', x, g + 0.3, z, 0.3, 0.8, 0.3, 'stone');
    W.add('box', x, g + 1.1, z, 0.6, 0.5, 0.6, 'lamp'); W.add('box', x, g + 1.6, z, 0.9, 0.2, 0.9, 'stone');
  }
  // Bamboo grove and pines.
  const rnd = (a, b) => a + Math.random() * (b - a);
  for (let i = 0; i < 46; i++) {
    const a = rnd(0, 6.28), r = rnd(0, 9), x = 40 + Math.cos(a) * r, z = 18 + Math.sin(a) * r * 1.3, g = W.heightAt(x, z), segs = 4 + Math.floor(rnd(0, 3));
    for (let s = 0; s < segs; s++) W.add('cyl', x, g - 0.2 + s * 1.3, z, 0.16, 1.3, 0.16, 'bamboo', 0.08);
    W.add('cone', x, g - 0.2 + segs * 1.3 - 0.4, z, 1.6, 2.2, 1.6, 'leaf', 0.1);
  }
  const spots = [];
  while (spots.length < 55) {
    const x = rnd(-LIMIT, LIMIT), z = rnd(-LIMIT, LIMIT), r = Math.hypot(x, z);
    if (r > LIMIT || r < 12 || W.isWater(x, z) || W.heightAt(x, z) < WATER + 0.5) continue;
    if (W.footprints.some(f => x > f[0] - 3 && x < f[1] + 3 && z > f[2] - 3 && z < f[3] + 3) || Math.hypot(x - 40, z - 18) < 13 || Math.abs(x) < 6 && z < 0 && z > -30) continue;
    spots.push([x, z]);
  }
  for (const [x, z] of spots) {
    const g = W.heightAt(x, z), s = rnd(0.8, 1.4);
    W.add('cyl', x, g - 0.3, z, 0.4 * s, 1.9 * s, 0.4 * s, 'trunk');
    let y = g - 0.3 + 1.9 * s - 0.5;
    for (let k = 0; k < 3; k++) { const cw = (3.4 - k * 0.9) * s, ch = (2.2 - k * 0.3) * s; W.add('cone', x, y, z, cw, ch, cw, 'pine', 0.08); y += ch * 0.55; }
  }
}
