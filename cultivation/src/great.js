// Great techniques: ultimates at the scale of the valley. A sword of qi that splits everything along a line, a
// mesa torn out of the ground and thrown, a waterspout that lifts buildings, a sun brought down, a world tree that
// heaves the ground, and a return to chaos that lifts the whole valley and smashes it down. They work on the
// world's own pieces and height field, so what they break stays broken until the valley is mended.
import * as THREE from 'three';
import { ELEMENTS } from './elements.js';
import { hdr, projectileMesh, softTexture } from './vfx.js';

const V = new THREE.Vector3(), V2 = new THREE.Vector3(), Q = new THREE.Quaternion(), UP = new THREE.Vector3(0, 1, 0);
const ease = k => k * k * (3 - 2 * k), clamp01 = k => Math.max(0, Math.min(1, k));
const add = (o, ...m) => { for (const x of m) o.add(x); return o; };
// How close to the caster each great technique may land.
const NEAR = { tree: 18, sun: 24, uplift: 13, spout: 13, chaos: 26 };

// Dust and smoke: soft, lit-looking clouds (normal blending, so they darken what is behind them).
class Smoke {
  constructor(scene, max = 2500) {
    this.max = max; this.i = 0;
    const g = new THREE.BufferGeometry();
    this.pos = new Float32Array(max * 3); this.vel = new Float32Array(max * 3); this.col = new Float32Array(max * 3);
    this.size = new Float32Array(max); this.alpha = new Float32Array(max); this.life = new Float32Array(max); this.max0 = new Float32Array(max); this.grow = new Float32Array(max);
    g.setAttribute('position', new THREE.BufferAttribute(this.pos, 3).setUsage(THREE.DynamicDrawUsage));
    g.setAttribute('color', new THREE.BufferAttribute(this.col, 3).setUsage(THREE.DynamicDrawUsage));
    g.setAttribute('size', new THREE.BufferAttribute(this.size, 1).setUsage(THREE.DynamicDrawUsage));
    g.setAttribute('alpha', new THREE.BufferAttribute(this.alpha, 1).setUsage(THREE.DynamicDrawUsage));
    this.mat = new THREE.ShaderMaterial({
      uniforms: { uScale: { value: 600 }, uMap: { value: softTexture() } },
      vertexShader: `attribute float size; attribute float alpha; attribute vec3 color; varying vec3 vC; varying float vA; uniform float uScale;
        void main(){ vC = color; vA = alpha; vec4 mv = modelViewMatrix * vec4(position, 1.0); gl_PointSize = size * uScale / -mv.z; gl_Position = projectionMatrix * mv; }`,
      fragmentShader: `varying vec3 vC; varying float vA; uniform sampler2D uMap;
        void main(){ vec4 t = texture2D(uMap, gl_PointCoord); float d = length(gl_PointCoord - 0.5); float a = t.a * smoothstep(0.5, 0.15, d) * vA; if (a < 0.004) discard;
          gl_FragColor = vec4(vC * (0.85 + 0.3 * (0.5 - gl_PointCoord.y)), a); }`,
      transparent: true, depthWrite: false,
    });
    this.points = new THREE.Points(g, this.mat); this.points.frustumCulled = false; this.points.renderOrder = 2; scene.add(this.points);
  }
  emit(x, y, z, vx, vy, vz, color, size, life, grow = 2) {
    const i = this.i, i3 = i * 3; this.i = (this.i + 1) % this.max;
    this.pos[i3] = x; this.pos[i3 + 1] = y; this.pos[i3 + 2] = z; this.vel[i3] = vx; this.vel[i3 + 1] = vy; this.vel[i3 + 2] = vz;
    const c = new THREE.Color(color); this.col[i3] = c.r; this.col[i3 + 1] = c.g; this.col[i3 + 2] = c.b;
    this.size[i] = size; this.life[i] = life; this.max0[i] = life; this.grow[i] = grow;
  }
  update(dt) {
    for (let i = 0; i < this.max; i++) {
      if (this.life[i] <= 0) { this.alpha[i] = 0; continue; }
      this.life[i] -= dt; const i3 = i * 3, k = 1 - this.life[i] / this.max0[i], drag = Math.exp(-dt * 1.6);
      this.vel[i3] *= drag; this.vel[i3 + 1] = this.vel[i3 + 1] * drag + dt * 0.6; this.vel[i3 + 2] *= drag;
      this.pos[i3] += this.vel[i3] * dt; this.pos[i3 + 1] += this.vel[i3 + 1] * dt; this.pos[i3 + 2] += this.vel[i3 + 2] * dt;
      this.size[i] += this.grow[i] * dt;
      this.alpha[i] = Math.min(1, k * 8) * (1 - k) * 0.75;
    }
    const a = this.points.geometry.attributes; a.position.needsUpdate = a.size.needsUpdate = a.alpha.needsUpdate = a.color.needsUpdate = true;
  }
}

// A rim-lit shell (sun corona, singularity halo, dome of a blast).
function rimMaterial(color, power = 2, k = 2.4) {
  return new THREE.ShaderMaterial({
    uniforms: { uC: { value: hdr(color, k) }, uO: { value: 1 } },
    vertexShader: `varying vec3 vN; varying vec3 vV; void main(){ vec4 mv = modelViewMatrix * vec4(position, 1.0); vN = normalize(normalMatrix * normal); vV = normalize(-mv.xyz); gl_Position = projectionMatrix * mv; }`,
    fragmentShader: `varying vec3 vN; varying vec3 vV; uniform vec3 uC; uniform float uO; void main(){ float r = pow(1.0 - abs(dot(vN, vV)), ${power.toFixed(1)}); gl_FragColor = vec4(uC, (0.08 + r) * uO); }`,
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
  });
}
// The funnel of a waterspout: twisted streaks of spray climbing it.
function funnelMaterial(color, alpha) {
  return new THREE.ShaderMaterial({
    uniforms: { uTime: { value: 0 }, uC: { value: new THREE.Color(color) }, uA: { value: alpha } },
    vertexShader: `varying vec2 vUv; varying vec3 vN; varying vec3 vV; void main(){ vUv = uv; vec4 mv = modelViewMatrix * vec4(position, 1.0); vN = normalize(normalMatrix * normal); vV = normalize(-mv.xyz); gl_Position = projectionMatrix * mv; }`,
    fragmentShader: `varying vec2 vUv; varying vec3 vN; varying vec3 vV; uniform float uTime; uniform vec3 uC; uniform float uA;
      float h(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
      float n(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(h(i), h(i + vec2(1, 0)), f.x), mix(h(i + vec2(0, 1)), h(i + vec2(1, 1)), f.x), f.y); }
      void main(){ vec2 p = vec2(vUv.x * 10.0 + vUv.y * 6.0 - uTime * 1.6, vUv.y * 3.0 - uTime * 2.2);
        float s = n(p) * 0.6 + n(p * 2.3) * 0.4; s = smoothstep(0.35, 0.85, s);
        float edge = pow(1.0 - abs(dot(vN, vV)), 1.5);
        float a = (0.25 + s * 0.75) * (0.35 + edge) * smoothstep(0.0, 0.08, vUv.y) * smoothstep(1.0, 0.75, vUv.y) * uA;
        gl_FragColor = vec4(uC * (0.75 + s * 0.5), a); }`,
    transparent: true, depthWrite: false, side: THREE.DoubleSide,
  });
}

export class Great {
  constructor(game) {
    this.g = game; this.scene = game.scene; this.P = game.particles; this.fx = game.transients;
    this.smoke = new Smoke(game.scene);
    this.light = new THREE.PointLight(0xffb060, 0, 140, 1.2); game.scene.add(this.light); // always present: no shader recompiles
    this.list = [];
  }
  get W() { return this.g.world; }
  get C() { return this.g.combat; }
  resize(scale) { this.smoke.mat.uniforms.uScale.value = scale; }
  cast(o) {
    // A great technique is cast out into the valley: if the aim lands close (a tree or wall in the way), push it out
    // along the aim so the caster is not standing inside it.
    const near = NEAR[o.kind], P = this.g.player;
    if (o.pos && near) {
      const dx = o.pos.x - P.pos.x, dz = o.pos.z - P.pos.z, d = Math.hypot(dx, dz);
      if (d < near) { const ax = d > 0.5 ? dx / d : P.aim?.x ?? 0, az = d > 0.5 ? dz / d : P.aim?.z ?? -1; o.pos = { ...o.pos, x: P.pos.x + ax * near, z: P.pos.z + az * near }; }
    }
    const it = { o, t: 0, kind: o.kind, objs: [] };
    this[`${o.kind}Start`](it);
    this.list.push(it);
    return it;
  }
  update(dt) {
    this.light.intensity = 0;
    for (let i = this.list.length - 1; i >= 0; i--) {
      const it = this.list[i]; it.t += dt;
      if (this[`${it.kind}Update`](it, dt) === false) { this.end(it); this.list.splice(i, 1); }
    }
    this.smoke.update(dt);
  }
  end(it) {
    it.onEnd?.();
    for (const o of it.objs) { this.scene.remove(o); o.traverse?.(m => { if (m.material && m.userData.own) m.material.dispose(); if (m.geometry && m.userData.ownGeo) m.geometry.dispose(); }); }
  }
  reset() { for (const it of this.list) this.end(it); this.list = []; }
  addObj(it, o, own = true) { this.scene.add(o); it.objs.push(o); if (own) o.traverse(m => { m.userData.own = true; }); return o; }

  // --- shared pieces of spectacle ---------------------------------------------------------------------------------
  gy(x, z) { return this.W.floorAt(x, z); }
  hitArea(at, r, h, falloff = 0.5) {
    for (const e of this.C.enemiesIn(at, r)) {
      const d = Math.hypot(e.pos.x - at.x, e.pos.z - at.z) / r;
      this.C.hit(e, { ...h, dmg: (h.dmg || 0) * (1 - falloff * d), src: at, big: true });
    }
  }
  dust(x, z, r, n, color = 0x8a7a64, up = 3, size = 4) {
    for (let i = 0; i < n; i++) {
      const a = Math.random() * Math.PI * 2, d = Math.sqrt(Math.random()) * r, px = x + Math.cos(a) * d, pz = z + Math.sin(a) * d;
      this.smoke.emit(px, this.gy(px, pz) + 0.5 + Math.random(), pz, Math.cos(a) * (2 + Math.random() * 6), up * (0.5 + Math.random()), Math.sin(a) * (2 + Math.random() * 6),
        new THREE.Color(color).multiplyScalar(0.8 + Math.random() * 0.35), size * (0.6 + Math.random() * 0.8), 2.5 + Math.random() * 2.5, size * 0.8);
    }
  }
  // Rocks thrown out by an impact: they arc, bounce once and sink away.
  rocks(at, n, speed, size = 0.6) {
    for (let i = 0; i < n; i++) {
      const m = projectileMesh('rock', 0, size * (0.5 + Math.random())), a = Math.random() * Math.PI * 2, s = speed * (0.4 + Math.random() * 0.8);
      const v = new THREE.Vector3(Math.cos(a) * s, speed * (0.5 + Math.random() * 0.7), Math.sin(a) * s), w = new THREE.Vector3(Math.random() * 8, Math.random() * 8, 0);
      m.position.set(at.x, at.y + 1, at.z); let bounced = 0;
      this.fx.add(m, 2.6 + Math.random(), (k, o, dt) => {
        v.y -= 22 * dt; o.position.addScaledVector(v, dt); o.rotation.x += w.x * dt; o.rotation.y += w.y * dt;
        const g = this.gy(o.position.x, o.position.z);
        if (o.position.y < g + 0.2) { if (bounced++ < 1) { o.position.y = g + 0.2; v.y = Math.abs(v.y) * 0.3; v.x *= 0.5; v.z *= 0.5; w.multiplyScalar(0.4); } else { v.set(0, 0, 0); w.set(0, 0, 0); o.position.y = g + 0.2 - Math.max(0, k - 0.75) * 3; } }
      });
    }
  }
  dome(at, color, r, life = 0.6, k = 2.4) {
    const m = new THREE.Mesh(new THREE.SphereGeometry(1, 40, 24, 0, Math.PI * 2, 0, Math.PI / 2), rimMaterial(color, 2.2, k));
    m.position.set(at.x, at.y, at.z);
    this.fx.add(m, life, (q, o) => { o.scale.setScalar(0.5 + r * (1 - (1 - q) ** 3)); o.material.uniforms.uO.value = (1 - q) ** 1.5; }, { dispose: true, geo: true });
  }
  // A glowing seam on the ground (the line a sword cut, the cracks of the chaos).
  seam(a, b, color, width, life) {
    // A glowing crack that hugs the ground: a jagged ribbon, widest in the middle, sampled every metre or so.
    const dx = b.x - a.x, dz = b.z - a.z, len = Math.hypot(dx, dz) || 1, nx = -dz / len, nz = dx / len;
    const N = Math.max(2, Math.ceil(len / 1.1)), pos = new Float32Array((N + 1) * 6), idx = [];
    let j = 0;
    for (let i = 0; i <= N; i++) {
      const s = i / N, w = width * (0.25 + 0.75 * Math.sin(Math.PI * Math.min(1, s * 1.15))) * (0.7 + Math.random() * 0.6) / 2;
      const off = i === 0 || i === N ? 0 : (Math.random() - 0.5) * width * 1.4;
      const cx = a.x + dx * s + nx * off, cz = a.z + dz * s + nz * off;
      for (const sd of [-1, 1]) { const x = cx + nx * w * sd, z = cz + nz * w * sd; pos[j++] = x; pos[j++] = this.gy(x, z) + 0.07; pos[j++] = z; }
      if (i < N) { const k = i * 2; idx.push(k, k + 2, k + 1, k + 1, k + 2, k + 3); }
    }
    const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.BufferAttribute(pos, 3)); geo.setIndex(idx);
    const m = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ color: hdr(color, 3), transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending }));
    m.frustumCulled = false;
    this.fx.add(m, life, (q, o) => { o.material.opacity = (1 - q) ** 2; }, { dispose: true, geo: true });
    return m;
  }
  enemyPull(at, r, strength, dt) {
    for (const e of this.C.enemiesIn(at, r)) {
      if (e.T.dummy) continue;
      const dx = at.x - e.pos.x, dz = at.z - e.pos.z, d = Math.hypot(dx, dz) || 1, s = Math.min(d, strength * dt / Math.sqrt(e.mass));
      e.pos.x += dx / d * s; e.pos.z += dz / d * s;
    }
  }

  // --- Metal: Heaven-Splitting Sword Qi ---------------------------------------------------------------------------
  // A sword of qi as long as the valley falls along the aim; everything it crosses is cut in two along the line,
  // and the ground opens in a trench.
  cleaveStart(it) {
    const o = it.o, p = this.g.player.pos, d = new THREE.Vector3(o.dir.x, 0, o.dir.z).normalize();
    it.d = d; it.n = new THREE.Vector3(-d.z, 0, d.x); it.len = o.length || 70; it.done = 0;
    it.a = new THREE.Vector3(p.x + d.x * 1.5, 0, p.z + d.z * 1.5); it.a.y = this.gy(it.a.x, it.a.z);
    const col = o.color ?? ELEMENTS.metal.color;
    // The blade: a long diamond section of light, edge down, lying along the line. Local +z runs along it.
    const blade = new THREE.CylinderGeometry(0, 1, 1, 4, 1).rotateX(Math.PI / 2).translate(0, 0, 0.5).scale(0.18, 2.6, 1);
    blade.rotateZ(0); // the diamond's points are its top edge and its cutting edge
    const core = new THREE.Mesh(blade, new THREE.MeshBasicMaterial({ color: hdr(col, 3.2).lerp(new THREE.Color(3, 3, 3), 0.5), transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }));
    const glow = new THREE.Mesh(blade, rimMaterial(col, 1.2, 1.6)); glow.scale.set(3, 1.4, 1.02);
    core.userData.ownGeo = true;
    it.sword = this.addObj(it, add(new THREE.Group(), core, glow));
    it.sword.rotation.y = Math.atan2(d.x, d.z);
    it.col = col; it.cut = new Set();
    this.g.ui.flash(0xf4ecd0, 0.1);
  }
  cleaveUpdate(it, dt) {
    const o = it.o, SW = 0.32, RUN = 0.32, L = it.len;
    // The blade forms high over the line, then falls edge-first onto it.
    const k = clamp01(it.t / SW), drop = k * k, fade = it.t > SW + RUN ? Math.max(0, 1 - (it.t - SW - RUN) * 2.5) : 1;
    const near = it.a.clone().addScaledVector(it.d, 2.5);
    it.sword.position.set(near.x, near.y + 1.3 + (1 - drop) * 34, near.z);
    it.sword.scale.set(Math.min(1, it.t * 8) * fade, Math.min(1, it.t * 8) * (0.4 + 0.6 * fade), L);
    it.sword.children.forEach(m => { if (m.material.uniforms) m.material.uniforms.uO.value = fade; else m.material.opacity = fade; });
    if (it.t < SW) return true;
    if (!it.hit) { it.hit = true; this.g.shake(1.2); this.g.ui.flash(0xffffff, 0.22); }
    // The cut runs out along the line.
    const to = Math.min(L, (it.t - SW) / RUN * L), from = it.done;
    if (to > from) {
      it.done = to;
      const A = V2.copy(it.a).addScaledVector(it.d, from), B = it.a.clone().addScaledVector(it.d, to), w = o.width || 1.6, depth = o.depth || 3.2;
      const ax = it.a.x, az = it.a.z, dx = it.d.x, dz = it.d.z;
      this.W.sculpt(Math.min(A.x, B.x) - w * 2, Math.min(A.z, B.z) - w * 2, Math.max(A.x, B.x) + w * 2, Math.max(A.z, B.z) + w * 2, (x, z, h) => {
        const s = (x - ax) * dx + (z - az) * dz; if (s < from || s > to || s > L) return undefined;
        const q = Math.abs((x - ax) * -dz + (z - az) * dx) / w; if (q >= 1) return undefined;
        return h - depth * (1 - q * q) * (1 - 0.6 * s / L);
      }, { bare: 0.3 });
      // Everything standing across the line is cut.
      for (let s = from; s <= to + 2; s += 2) {
        const cx = ax + dx * s, cz = az + dz * s;
        for (const p of this.W.piecesNear(cx, cz, 2.5)) {
          if (it.cut.has(p)) continue;
          const off = (p.pos.x - ax) * it.n.x + (p.pos.z - az) * it.n.z, along = (p.pos.x - ax) * dx + (p.pos.z - az) * dz;
          const ext = (p.bb.max.x - p.bb.min.x) / 2 * Math.abs(it.n.x) + (p.bb.max.z - p.bb.min.z) / 2 * Math.abs(it.n.z);
          if (Math.abs(off) > ext || along < -1 || along > L + 1) continue;
          it.cut.add(p); this.W.split(p, it.a, it.n, 2.2);
        }
        for (const e of this.C.enemiesIn({ x: cx, z: cz }, w + 0.6)) if (!it.cut.has(e)) { it.cut.add(e); this.C.hit(e, { dmg: o.dmg, els: ['metal'], big: true, src: { x: cx - it.n.x, z: cz - it.n.z }, kb: 4 }); }
        if (Math.random() < 0.7) for (let k2 = 0; k2 < 6; k2++) { const sg = Math.random() < 0.5 ? -1 : 1; this.P.emit(cx, this.gy(cx, cz) + 0.3, cz, it.n.x * sg * (4 + Math.random() * 8), 3 + Math.random() * 6, it.n.z * sg * (4 + Math.random() * 8), Math.random() < 0.5 ? it.col : 0xffffff, 0.35, 0.5, -14); }
        if (Math.random() < 0.5) this.dust(cx, cz, 1.2, 1, 0x9a8a70, 2, 3);
      }
      this.seam(new THREE.Vector3(A.x, this.gy(A.x, A.z), A.z), new THREE.Vector3(B.x, this.gy(B.x, B.z), B.z), it.col, 0.5, 1.6);
    }
    return it.t < SW + RUN + 0.8;
  }

  // --- Earth: Mountain-Moving Art ----------------------------------------------------------------------------------
  // A disc of land is torn out of the ground with everything on it and rises; at the top it flies to wherever you
  // aim and comes down as a new hill.
  upliftStart(it) {
    const o = it.o, R = it.R = o.radius || 9, c = o.pos, W = this.W, cy = this.gy(c.x, c.z);
    it.c0 = new THREE.Vector3(c.x, cy, c.z); it.D = R * 1.15;
    // The chunk: the ground's own surface on top, raw rock tapering beneath.
    const NA = 48, NR = 9, pos = [], col = [], mix = [], fx = [], idx = [], ring = [];
    const top = (x, z) => W.heightAt(c.x + x, c.z + z) - cy;
    pos.push(0, top(0, 0), 0); col.push(1, 1, 1); mix.push(0, 0, 0);
    for (let j = 1; j <= NR; j++) for (let i = 0; i < NA; i++) {
      const a = i / NA * Math.PI * 2, r = R * j / NR * (j === NR ? 1 + 0.06 * Math.sin(a * 7) : 1), x = Math.cos(a) * r, z = Math.sin(a) * r;
      pos.push(x, top(x, z), z); col.push(1, 1, 1); mix.push(j >= NR - 1 ? 0.8 : 0, 0, 0);
    }
    for (let i = 0; i < NA; i++) { const i1 = (i + 1) % NA; idx.push(0, 1 + i1, 1 + i); }
    for (let j = 1; j < NR; j++) for (let i = 0; i < NA; i++) {
      const i1 = (i + 1) % NA, a = 1 + (j - 1) * NA + i, b = 1 + (j - 1) * NA + i1, cc = 1 + j * NA + i, d = 1 + j * NA + i1;
      idx.push(a, b, cc, b, d, cc);
    }
    // Underside: jagged rings narrowing to a point.
    let prev = Array.from({ length: NA }, (_, i) => 1 + (NR - 1) * NA + i);
    const DR = 6;
    for (let j = 1; j <= DR; j++) {
      const t = j / DR, cur = [];
      for (let i = 0; i < NA; i++) {
        const a = i / NA * Math.PI * 2, r = R * (1 - t) ** 0.8 * (0.85 + 0.3 * Math.random()) * (j === DR ? 0 : 1);
        const p = pos.length / 3; pos.push(Math.cos(a) * r, -it.D * t * (0.85 + 0.3 * Math.random()) - 0.5, Math.sin(a) * r); col.push(0.85, 0.82, 0.78); mix.push(0.3, 1, 0); cur.push(p);
      }
      for (let i = 0; i < NA; i++) { const i1 = (i + 1) % NA; idx.push(prev[i], prev[i1], cur[i], prev[i1], cur[i1], cur[i]); }
      prev = cur;
    }
    for (let i = 0; i < pos.length / 3; i++) fx.push(0, 0);
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
    g.setAttribute('aMix', new THREE.Float32BufferAttribute(mix, 3)); g.setAttribute('aFx', new THREE.Float32BufferAttribute(fx, 2));
    g.setIndex(idx); g.computeVertexNormals();
    it.chunk = this.addObj(it, new THREE.Mesh(g, W.terrain.material), false); it.chunk.userData.ownGeo = true;
    it.chunk.castShadow = it.chunk.receiveShadow = true; it.chunk.position.copy(it.c0);
    // Everything standing on it comes along.
    it.held = [];
    for (const p of W.piecesNear(c.x, c.z, R)) {
      if (Math.hypot(p.pos.x - c.x, p.pos.z - c.z) > R * 0.9 || p.bb.min.y > cy + 30) continue;
      if (W.carry(p)) it.held.push({ p, rel: p.pos.clone().sub(it.c0), q: p.quat.clone() });
    }
    // The pit it leaves.
    W.sculpt(c.x - R - 2, c.z - R - 2, c.x + R + 2, c.z + R + 2, (x, z, h) => {
      const d = Math.hypot(x - c.x, z - c.z) / R; if (d >= 1.15) return undefined;
      return d < 1 ? Math.min(h, cy - it.D * 0.4 * (1 - d * d) - 0.4) : h - 0.6 * (1.15 - d) / 0.15;
    }, { bare: 0.2 });
    it.quat = new THREE.Quaternion(); it.phase = 'rise'; it.col = o.color ?? ELEMENTS.earth.color;
    this.hitArea(c, R, { dmg: (o.dmg || 0) * 0.2, els: ['earth'], stun: 1.2 }, 0);
    this.g.shake(0.8);
  }
  upliftUpdate(it, dt) {
    const o = it.o, R = it.R, RISE = 1.7, HOLD = 0.4;
    const ch = it.chunk;
    if (it.phase === 'rise') {
      const k = ease(clamp01(it.t / RISE));
      ch.position.set(it.c0.x + Math.sin(it.t * 31) * 0.05 * (1 - k), it.c0.y + k * (13 + R * 0.4), it.c0.z);
      it.quat.setFromAxisAngle(V.set(1, 0, 0.6).normalize(), Math.sin(it.t * 2) * 0.05 * k);
      this.g.shake(dt * 1.5 * (1 - k));
      if (Math.random() < 0.6) this.dust(it.c0.x, it.c0.z, R, 1, 0x8a7a64, 2, 4);
      // Soil and stones pour off the underside as it climbs.
      for (let i = 0; i < 3; i++) { const a = Math.random() * 6.28, r = Math.random() * R * 0.7; this.P.emit(ch.position.x + Math.cos(a) * r, ch.position.y - Math.random() * it.D * 0.6, ch.position.z + Math.sin(a) * r, 0, -2, 0, 0x7a6448, 0.5, 1.2, -20, 0, 0.3); }
      if (it.t >= RISE + HOLD) { it.phase = 'fly'; it.t0 = it.t; const T = this.g.targetClamped; it.from = ch.position.clone(); it.to = new THREE.Vector3(T.x, this.gy(T.x, T.z), T.z); it.F = Math.max(0.7, Math.min(1.5, it.from.distanceTo(it.to) / 24)); }
    } else if (it.phase === 'fly') {
      const k = clamp01((it.t - it.t0) / it.F), e = k * k;
      ch.position.lerpVectors(it.from, it.to, k); ch.position.y = it.from.y + (it.to.y + it.D * 0.35 - it.from.y) * e + Math.sin(k * Math.PI) * 6;
      it.quat.setFromAxisAngle(V.set(it.to.z - it.from.z, 0, it.from.x - it.to.x).normalize(), -k * 0.35);
      if (Math.random() < 0.8) this.smoke.emit(ch.position.x, ch.position.y - it.D * 0.5, ch.position.z, 0, 0, 0, 0x8a7a64, 4, 1.5, 3);
      if (k >= 1) { this.upliftLand(it); return false; }
    }
    ch.quaternion.copy(it.quat);
    for (const h of it.held) {
      h.p.pos.copy(h.rel).applyQuaternion(it.quat).add(ch.position); h.p.quat.copy(it.quat).multiply(h.q); this.W.writePiece(h.p);
    }
    return true;
  }
  upliftLand(it) {
    const o = it.o, R = it.R, L = it.to, W = this.W, H = it.D * 0.4;
    // The land it carried becomes a hill where it falls.
    W.sculpt(L.x - R * 1.4, L.z - R * 1.4, L.x + R * 1.4, L.z + R * 1.4, (x, z, h) => {
      const d = Math.hypot(x - L.x, z - L.z) / (R * 1.1); if (d >= 1.25) return undefined;
      const jag = 1 + 0.18 * Math.sin(Math.atan2(z - L.z, x - L.x) * 6 + x * 0.3);
      return d < 1 ? h + H * jag * (1 - d * d) ** 0.7 : h - 0.5 * (1.25 - d) / 0.25;
    }, { bare: 0.4 });
    for (const h of it.held) {
      W.updateBB(h.p); const out = V.set(h.p.pos.x - L.x, 0, h.p.pos.z - L.z).normalize();
      W.drop(h.p, new THREE.Vector3(out.x * (3 + Math.random() * 7), 4 + Math.random() * 7, out.z * (3 + Math.random() * 7)), 3);
    }
    W.blast(new THREE.Vector3(L.x, L.y + 1, L.z), R * 1.7, 30);
    this.hitArea(L, R * 1.5, { dmg: o.dmg, els: ['earth'], kb: 14, stun: 2 });
    this.dust(L.x, L.z, R * 1.4, 60, 0x8a7a64, 4, 6); this.rocks(new THREE.Vector3(L.x, L.y + H, L.z), 26, 14, 0.7);
    this.fx.shockwave(L, it.col, R * 2.4, 0.7); this.fx.shockwave(L, 0xffffff, R * 1.5, 0.45);
    this.g.shake(1.8); this.g.ui.flash(0xfff0d0, 0.12);
  }

  // --- Water: Coiling Dragon Waterspout -------------------------------------------------------------------------
  // A waterspout follows your aim, tearing pieces loose and carrying them round and up; when it dies it flings
  // everything it holds.
  spoutStart(it) {
    const o = it.o; it.pos = new THREE.Vector3(o.pos.x, 0, o.pos.z); it.dur = o.duration || 8; it.held = []; it.tick = 0;
    const H = it.H = 30;
    const mk = (rt, rb, a, c) => { const m = new THREE.Mesh(new THREE.CylinderGeometry(rt, rb, H, 48, 24, true).translate(0, H / 2, 0), funnelMaterial(c, a)); m.userData.ownGeo = true; return m; };
    it.inner = mk(6, 1.3, 0.85, 0xdcefff); it.outer = mk(10, 2.6, 0.4, 0xa8cde0);
    it.group = this.addObj(it, add(new THREE.Group(), it.inner, it.outer));
    it.cloud = 0;
  }
  spoutUpdate(it, dt) {
    const o = it.o, W = this.W, T = this.g.targetClamped, life = it.t < it.dur ? 1 : Math.max(0, 1 - (it.t - it.dur) / 0.8);
    if (it.t < it.dur) { const dx = T.x - it.pos.x, dz = T.z - it.pos.z, d = Math.hypot(dx, dz), s = Math.min(d, 7 * dt); if (d > 0.01) { it.pos.x += dx / d * s; it.pos.z += dz / d * s; } }
    it.pos.y = this.gy(it.pos.x, it.pos.z);
    const grow = clamp01(it.t / 0.8);
    it.group.position.copy(it.pos); it.group.scale.set(grow * (0.8 + 0.2 * life), grow * life, grow * (0.8 + 0.2 * life));
    it.inner.material.uniforms.uTime.value = it.t; it.outer.material.uniforms.uTime.value = it.t * 0.7 + 3;
    it.inner.rotation.y -= dt * 3; it.outer.rotation.y -= dt * 1.8;
    if (it.t < it.dur) {
      // Tear pieces loose at the foot of the spout.
      for (const p of W.piecesNear(it.pos.x, it.pos.z, 5)) {
        if (it.held.length >= 260) break;
        const d = Math.hypot(p.pos.x - it.pos.x, p.pos.z - it.pos.z);
        if (d > 5 || Math.random() > dt * 4 * (1.2 - d / 5)) continue;
        if (W.carry(p)) it.held.push({ p, a: Math.atan2(p.pos.z - it.pos.z, p.pos.x - it.pos.x), r: d, y: p.pos.y - it.pos.y, spin: new THREE.Vector3(Math.random() - 0.5, Math.random() - 0.5, Math.random() - 0.5).normalize(), w: 1 + Math.random() * 3 });
      }
      this.enemyPull(it.pos, 9, 9, dt);
      if ((it.tick += dt) > 0.3) {
        it.tick = 0; this.hitArea(it.pos, 5.5, { dmg: o.dmg, els: ['water'], slow: 0.5 }, 0.3);
        W.affect(it.pos.x, it.pos.z, 4, ['water']); W.blast(new THREE.Vector3(it.pos.x, it.pos.y + 1, it.pos.z), 4, 2.5);
      }
      for (let i = 0; i < 6; i++) { const a = Math.random() * 6.28, r = 1.5 + Math.random() * 3; this.P.emit(it.pos.x + Math.cos(a) * r, it.pos.y + 0.2, it.pos.z + Math.sin(a) * r, -Math.sin(a) * 6, 3 + Math.random() * 5, Math.cos(a) * 6, 0xcfe8ff, 0.5, 0.9, -6, 0.5, 0.2); }
      if (Math.random() < 0.7) { const a = Math.random() * 6.28; this.smoke.emit(it.pos.x + Math.cos(a) * 9, it.pos.y + it.H * (0.95 + Math.random() * 0.1), it.pos.z + Math.sin(a) * 9, Math.cos(a) * 3, 0.5, Math.sin(a) * 3, 0x5a6670, 12, 3.5, 4); }
      if (Math.random() < 0.4) this.smoke.emit(it.pos.x, it.pos.y + 0.5, it.pos.z, (Math.random() - 0.5) * 6, 1, (Math.random() - 0.5) * 6, 0xdde8ee, 3, 1.4, 4);
    }
    // Carried round and up.
    for (const h of it.held) {
      h.y = Math.min(it.H * 0.8, h.y + dt * (3 + h.w)); const rr = 2.2 + h.y * 0.2 + h.r * 0.15;
      h.a += dt * (2.6 + 6 / rr); h.r = rr;
      h.p.pos.set(it.pos.x + Math.cos(h.a) * rr, it.pos.y + h.y, it.pos.z + Math.sin(h.a) * rr);
      Q.setFromAxisAngle(h.spin, dt * h.w * 2); h.p.quat.premultiply(Q); this.W.writePiece(h.p);
    }
    if (it.t >= it.dur && !it.flung) {
      it.flung = true;
      for (const h of it.held) { this.W.updateBB(h.p); const tx = -Math.sin(h.a), tz = Math.cos(h.a); this.W.drop(h.p, new THREE.Vector3(tx * 18 + Math.cos(h.a) * 8, 4 + Math.random() * 6, tz * 18 + Math.sin(h.a) * 8), 3); }
      this.P.burst({ x: it.pos.x, z: it.pos.z }, [0xcfe8ff, 0x9fd0ff, 0xffffff], 160, 14, { up: 1.2, size: 0.9, life: 1.2, grav: -12 });
      this.fx.shockwave(it.pos, 0x9fd0ff, 14, 0.8);
      this.hitArea(it.pos, 9, { dmg: o.dmg * 3, els: ['water'], kb: 10, freeze: 1.5 });
      it.held = [];
    }
    return it.t < it.dur + 0.8;
  }

  // --- Fire: Great Sun Descends -----------------------------------------------------------------------------------
  // A small sun forms high over the target, then falls into the valley.
  sunStart(it) {
    const o = it.o; it.c = new THREE.Vector3(o.pos.x, this.gy(o.pos.x, o.pos.z), o.pos.z); it.R = o.radius || 20;
    const core = new THREE.Mesh(new THREE.SphereGeometry(1, 32, 20), new THREE.MeshBasicMaterial({ color: new THREE.Color(6, 4.2, 2.4) }));
    const corona = new THREE.Mesh(new THREE.SphereGeometry(1.45, 32, 20), rimMaterial(0xff8a2a, 1.6, 2.2));
    const halo = new THREE.Sprite(new THREE.SpriteMaterial({ map: softTexture(), color: new THREE.Color(2.4, 1.2, 0.4), transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }));
    halo.scale.setScalar(7);
    core.userData.ownGeo = corona.userData.ownGeo = true;
    it.sun = this.addObj(it, add(new THREE.Group(), core, corona, halo));
    it.corona = corona; it.halo = halo;
  }
  sunUpdate(it, dt) {
    const o = it.o, FORM = 1.3, FALL = 0.75, c = it.c, R = it.R;
    if (!it.landed) {
      const k = clamp01(it.t / FORM), f = clamp01((it.t - FORM) / FALL), size = 1 + 5 * ease(k);
      const y = c.y + 48 - k * 8 - (40 - size * 0.4) * f * f;
      it.sun.position.set(c.x, y, c.z); it.sun.scale.setScalar(size * (1 + Math.sin(it.t * 23) * 0.02));
      it.corona.material.uniforms.uO.value = 0.8 + 0.2 * Math.sin(it.t * 9);
      this.light.position.copy(it.sun.position); this.light.color.set(0xffa050); this.light.intensity = 700 * k + 1600 * f;
      if (Math.random() < 0.8) for (let i = 0; i < 4; i++) { V.randomDirection().multiplyScalar(size * 1.2); this.P.emit(it.sun.position.x + V.x, it.sun.position.y + V.y, it.sun.position.z + V.z, V.x * 1.5, V.y * 1.5 - 3, V.z * 1.5, Math.random() < 0.5 ? 0xffb040 : 0xff5a10, 0.9, 0.8, -6); }
      if (f > 0.2) this.g.shake(dt * 2);
      if (f >= 1) { it.landed = true; it.t0 = it.t; it.sun.visible = false; this.sunImpact(it); }
      return true;
    }
    const s = it.t - it.t0;
    this.light.position.set(c.x, c.y + 6 + s * 4, c.z); this.light.color.set(0xff7a30); this.light.intensity = 5000 * Math.exp(-s * 2.2);
    // The smoke column and its spreading cap.
    if (s < 3.5) for (let i = 0; i < 4; i++) {
      const a = Math.random() * 6.28, r = Math.random() * 3.5, up = 8 + Math.random() * 10;
      this.smoke.emit(c.x + Math.cos(a) * r, c.y + 2 + s * up * 0.8, c.z + Math.sin(a) * r, Math.cos(a) * 2, up * (1 - s / 4), Math.sin(a) * 2, s < 0.6 ? 0x6a4a3a : 0x3e3a38, 6 + s * 2, 3 + Math.random() * 2, 5);
    }
    if (s < 2 && Math.random() < 0.8) { const a = Math.random() * 6.28, r = Math.random() * R; this.P.emit(c.x + Math.cos(a) * r, c.y + 18 + Math.random() * 10, c.z + Math.sin(a) * r, 0, -4, 0, 0xff8a2a, 0.5, 1.5, -12, 0, 0.2); }
    return s < 4.5;
  }
  sunImpact(it) {
    const o = it.o, c = it.c, R = it.R, W = this.W;
    W.blast(new THREE.Vector3(c.x, c.y + 2, c.z), R * 1.1, 46);
    W.crater(c.x, c.z, R * 0.5, 5.5);
    W.affect(c.x, c.z, R * 1.3, ['fire']);
    for (const p of W.piecesNear(c.x, c.z, R)) if (Math.hypot(p.pos.x - c.x, p.pos.z - c.z) < R) W.char(p, 0.6);
    this.hitArea(c, R * 1.1, { dmg: o.dmg, els: ['fire'], kb: 16 });
    this.C.zone({ pos: { x: c.x, z: c.z }, radius: R * 0.35, duration: 6, tick: 0.4, dmg: 10, style: 'lava', els: ['fire'] });
    const top = new THREE.Vector3(c.x, this.gy(c.x, c.z), c.z);
    this.dome(top, 0xffc070, R * 1.3, 0.7, 3); this.dome(top, 0xff5a20, R * 0.9, 1.2, 2);
    this.fx.shockwave(c, 0xffa050, R * 1.8, 0.9); this.fx.shockwave(c, 0xffffff, R * 1.1, 0.5);
    this.P.burst({ x: c.x, z: c.z }, [0xffd070, 0xff6a2b, 0xff3010], 400, R * 1.6, { up: 1.2, size: 1.4, life: 1.2, grav: -10 });
    this.dust(c.x, c.z, R * 1.2, 90, 0x5a4a40, 3, 7);
    this.rocks(top, 30, 18, 0.8);
    this.g.shake(2.2); this.g.ui.flash(0xfff0c0, 0.55);
  }

  // --- Wood: Jianmu, the Sky-Ladder Tree --------------------------------------------------------------------------
  // A tree tall enough to climb to heaven bursts from the ground; its roots heave the land and throw what stands
  // on it, and the whole meadow comes into flower.
  treeStart(it) {
    const o = it.o, W = this.W, c = it.c = new THREE.Vector3(o.pos.x, this.gy(o.pos.x, o.pos.z), o.pos.z);
    it.dur = o.duration || 22; it.steps = 0;
    const inst = (kind, mat, n) => { const m = new THREE.InstancedMesh(W.kindGeo(kind), mat, n); m.castShadow = m.receiveShadow = true; m.frustumCulled = false; m.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(n * 3).fill(1), 3); return m; };
    it.trunk = inst('trunk', W.pieceMat, 1 + 8 + 10);   // trunk, branches, roots
    it.crown = inst('crown', W.foliageMat, 22);
    for (let i = 0; i < 22; i++) it.crown.setColorAt(i, new THREE.Color(0.75 + Math.random() * 0.35, 0.95 + Math.random() * 0.2, 0.7));
    for (let i = 0; i < 19; i++) it.trunk.setColorAt(i, new THREE.Color(0.75, 0.68, 0.6));
    it.parts = [];
    const H = 30, M = new THREE.Matrix4();
    it.parts.push({ m: it.trunk, i: 0, at: new THREE.Vector3(0, H / 2 - 1, 0), q: new THREE.Quaternion(), s: new THREE.Vector3(4.6, H, 4.6), d: 0 });
    for (let i = 0; i < 8; i++) {
      const a = i / 8 * Math.PI * 2 + Math.random() * 0.4, tilt = 0.75 + Math.random() * 0.35, L = 9 + Math.random() * 4, y = H * (0.6 + Math.random() * 0.3);
      const q = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(-Math.sin(a), 0, Math.cos(a)), -tilt);
      const dir = new THREE.Vector3(0, 1, 0).applyQuaternion(q);
      it.parts.push({ m: it.trunk, i: 1 + i, at: new THREE.Vector3(0, y, 0).addScaledVector(dir, L / 2), q, s: new THREE.Vector3(1.1, L, 1.1), d: 0.35 });
    }
    for (let i = 0; i < 10; i++) {
      const a = i / 10 * Math.PI * 2 + Math.random() * 0.3, L = 10 + Math.random() * 6;
      const q = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(-Math.sin(a), 0, Math.cos(a)), -1.35 - Math.random() * 0.15);
      const dir = new THREE.Vector3(0, 1, 0).applyQuaternion(q);
      it.parts.push({ m: it.trunk, i: 9 + i, at: new THREE.Vector3(0, 0.4, 0).addScaledVector(dir, L / 2), q, s: new THREE.Vector3(1.4, L, 1.4), d: 0.1 });
    }
    for (let i = 0; i < 22; i++) {
      const a = Math.random() * Math.PI * 2, r = Math.sqrt(Math.random()) * 13, y = H * 0.82 + Math.random() * 8 - r * 0.25, s = 8 + Math.random() * 5;
      it.parts.push({ m: it.crown, i, at: new THREE.Vector3(Math.cos(a) * r, y, Math.sin(a) * r), q: new THREE.Quaternion().setFromAxisAngle(UP, Math.random() * 6), s: new THREE.Vector3(s, s * 0.8, s), d: 0.5 + Math.random() * 0.3 });
    }
    it.group = this.addObj(it, add(new THREE.Group(), it.trunk, it.crown), false);
    it.group.position.copy(c); it.M = M;
    it.trunk.userData.own = false;
    W.blast(new THREE.Vector3(c.x, c.y + 1, c.z), 9, 22);
    this.hitArea(c, 15, { dmg: o.dmg, els: ['wood'], root: 3, kb: 10 });
    this.C.api.heal(o.heal || 40); this.C.shield({ amount: 90, duration: 6, el: 'wood' });
    for (let i = 0; i < 10; i++) this.C.line({ from: { x: c.x, z: c.z }, dir: { x: Math.cos(i / 10 * 6.28), z: Math.sin(i / 10 * 6.28) }, length: 16, count: 8, interval: 0.05, radius: 1.6, dmg: (o.dmg || 0) * 0.3, root: 2, style: 'vine', els: ['wood'] });
    this.g.shake(1.2);
  }
  treeUpdate(it, dt) {
    const c = it.c, GROW = 2.6, W = this.W;
    const k = clamp01(it.t / GROW), sink = it.t > it.dur ? clamp01((it.t - it.dur) / 2.5) : 0;
    for (const p of it.parts) {
      const g = clamp01((k - p.d * 0.6) / (1 - p.d * 0.6)), e = g <= 0 ? 0 : 1 + 2.2 * (g - 1) ** 3 + 1.2 * (g - 1) ** 2;
      V.copy(p.at).multiplyScalar(Math.max(0.001, e)); V.y -= sink * 34;
      V2.copy(p.s).multiplyScalar(Math.max(0.001, e));
      p.m.setMatrixAt(p.i, it.M.compose(V, p.q, V2));
    }
    it.trunk.instanceMatrix.needsUpdate = it.crown.instanceMatrix.needsUpdate = true;
    // The ground heaves in root ridges as it grows.
    if (it.steps < 4 && it.t > 0.25 + it.steps * 0.6) {
      it.steps++;
      const seed = it.o.pos.x * 0.37;
      W.sculpt(c.x - 15, c.z - 15, c.x + 15, c.z + 15, (x, z, h) => {
        const dx = x - c.x, dz = z - c.z, d = Math.hypot(dx, dz); if (d < 2 || d > 15) return undefined;
        const ridge = Math.max(0, Math.cos(Math.atan2(dz, dx) * 5 + seed + d * 0.15)) ** 3;
        return h + 0.55 * (0.4 + ridge * 1.6) * Math.min(1, (d - 2) / 2) * (1 - d / 15);
      }, { bare: 0.35 });
      this.dust(c.x, c.z, 14, 24, 0x8a7a5a, 3, 5); this.g.shake(0.5);
      if (it.steps === 2) W.affect(c.x, c.z, 28, ['wood']);
    }
    if (it.t < GROW + 1 && Math.random() < 0.9) for (let i = 0; i < 3; i++) { const a = Math.random() * 6.28, r = Math.random() * 14; this.P.emit(c.x + Math.cos(a) * r, c.y + 24 + Math.random() * 10, c.z + Math.sin(a) * r, 0, -1.5, 0, Math.random() < 0.3 ? 0xffe08a : 0x9ad86a, 0.45, 3, -0.6, 0.4, 0.2); }
    if (Math.random() < 0.25) { const a = Math.random() * 6.28, r = Math.random() * 12; this.P.emit(c.x + Math.cos(a) * r, c.y + 22 + Math.random() * 8, c.z + Math.sin(a) * r, 0.5, -1, 0, 0x7ad35a, 0.4, 4, -0.4, 0.3, 0.3); }
    if (it.t > it.dur && it.t < it.dur + 0.1) this.dust(c.x, c.z, 5, 30, 0x8a7a5a, 2, 5);
    return it.t < it.dur + 2.5;
  }

  // --- Five phases: Return to Primordial Chaos --------------------------------------------------------------------
  // The valley comes loose: everything for forty paces rises into a darkened sky, the ground cracks in the five
  // colours, all of it is drawn into one point, and then it bursts.
  chaosStart(it) {
    const o = it.o; it.c = new THREE.Vector3(o.pos.x, this.gy(o.pos.x, o.pos.z), o.pos.z); it.R = o.radius || 36; it.held = []; it.taken = new Set();
    it.core = new THREE.Vector3(it.c.x, it.c.y + 18, it.c.z);
    const hole = new THREE.Mesh(new THREE.SphereGeometry(1, 32, 20), new THREE.MeshBasicMaterial({ color: 0x000000 }));
    const rim = new THREE.Mesh(new THREE.SphereGeometry(1.3, 32, 20), rimMaterial(0xb08aff, 1.4, 2.6));
    const disc = new THREE.Mesh(new THREE.RingGeometry(1.5, 4.5, 96), new THREE.MeshBasicMaterial({ color: new THREE.Color(2.2, 1.6, 2.8), transparent: true, opacity: 0.6, side: THREE.DoubleSide, depthWrite: false, blending: THREE.AdditiveBlending }));
    disc.rotation.x = -Math.PI / 2 + 0.3; hole.userData.ownGeo = rim.userData.ownGeo = disc.userData.ownGeo = true;
    it.hole = this.addObj(it, add(new THREE.Group(), hole, rim, disc)); it.hole.position.copy(it.core); it.hole.scale.setScalar(0.001); it.disc = disc;
    it.sun0 = this.g.sun.intensity; it.env0 = this.scene.environmentIntensity;
    it.onEnd = () => { this.g.sun.intensity = it.sun0; this.scene.environmentIntensity = it.env0; };
    this.g.ui.flash(0xffffff, 0.25);
  }
  chaosUpdate(it, dt) {
    const o = it.o, c = it.c, R = it.R, W = this.W, LIFT = [0.4, 3.0], PULL = 3.6, BURST = 4.3;
    const dark = it.t < BURST ? clamp01(it.t / 1.2) : Math.max(0, 1 - (it.t - BURST) / 1.2);
    this.g.sun.intensity = it.sun0 * (1 - 0.75 * dark); this.scene.environmentIntensity = it.env0 * (1 - 0.6 * dark);
    // The cracks, once.
    if (it.t > 0.5 && !it.cracked) {
      it.cracked = true;
      const cols = Object.keys(ELEMENTS);
      for (let i = 0; i < 5; i++) {
        const a = i / 5 * Math.PI * 2 + 0.3, dx = Math.cos(a), dz = Math.sin(a), L = R * 0.9;
        W.sculpt(c.x - L - 2, c.z - L - 2, c.x + L + 2, c.z + L + 2, (x, z, h) => {
          const s = (x - c.x) * dx + (z - c.z) * dz; if (s < 3 || s > L) return undefined;
          const q = Math.abs((x - c.x) * -dz + (z - c.z) * dx) / (1.3 + Math.sin(s * 0.7) * 0.3); if (q >= 1) return undefined;
          return h - 2.6 * (1 - q * q) * (1 - s / L * 0.5);
        }, { bare: 0.3 });
        const A = new THREE.Vector3(c.x + dx * 3, 0, c.z + dz * 3), B = new THREE.Vector3(c.x + dx * L, 0, c.z + dz * L); A.y = this.gy(A.x, A.z) + 0.2; B.y = this.gy(B.x, B.z) + 0.2;
        this.seam(A, B, ELEMENTS[cols[i]].color, 0.9, 4.2);
      }
      this.g.shake(1);
    }
    // Everything rises, from the centre outward.
    if (it.t > LIFT[0] && it.t < PULL) {
      const reach = R * clamp01((it.t - LIFT[0]) / (LIFT[1] - LIFT[0]));
      for (const p of W.piecesNear(c.x, c.z, reach)) {
        if (it.taken.has(p) || it.held.length > 1400) continue;
        if (Math.hypot(p.pos.x - c.x, p.pos.z - c.z) > reach) continue;
        it.taken.add(p);
        if (W.carry(p)) it.held.push({ p, v: new THREE.Vector3((Math.random() - 0.5) * 2, 2 + Math.random() * 3, (Math.random() - 0.5) * 2), ty: p.pos.y + 6 + Math.random() * 16, spin: new THREE.Vector3().randomDirection(), w: 0.3 + Math.random() * 1.2 });
      }
      for (const e of this.C.enemiesIn(c, reach)) e.stunned = Math.max(e.stunned, 0.5);
      if (Math.random() < 0.6) this.dust(c.x, c.z, reach, 2, 0x6a6070, 3, 5);
    }
    const s = clamp01((it.t - LIFT[0]) / 1.5), pull = it.t > PULL && it.t < BURST;
    it.hole.scale.setScalar(Math.max(0.001, (it.t < BURST ? 0.5 + 2.5 * s + (pull ? (it.t - PULL) * 3 : 0) : 0)));
    it.disc.rotation.z += dt * 3;
    for (const h of it.held) {
      if (pull) { V.subVectors(it.core, h.p.pos); const d = V.length() || 1; h.v.lerp(V.multiplyScalar(Math.min(40, 14 + d * 1.5) / d), Math.min(1, dt * 5)); }
      else { h.v.y += ((h.ty - h.p.pos.y) * 1.5 - h.v.y * 1.2) * dt; h.v.x += (-(h.p.pos.z - c.z) * 0.06 - h.v.x * 0.5) * dt; h.v.z += ((h.p.pos.x - c.x) * 0.06 - h.v.z * 0.5) * dt; }
      h.p.pos.addScaledVector(h.v, dt);
      Q.setFromAxisAngle(h.spin, dt * h.w); h.p.quat.premultiply(Q); W.writePiece(h.p);
    }
    if (pull) { this.enemyPull(c, R, 10, dt); this.g.shake(dt * 3); }
    if (it.t >= BURST && !it.burst) {
      it.burst = true;
      for (const h of it.held) {
        W.updateBB(h.p); V.subVectors(h.p.pos, it.core).normalize(); V.add(V2.randomDirection().multiplyScalar(0.5)).normalize();
        W.drop(h.p, new THREE.Vector3(V.x * (18 + Math.random() * 20), Math.abs(V.y) * 10 + 4, V.z * (18 + Math.random() * 20)), 4);
      }
      it.held = [];
      W.blast(new THREE.Vector3(c.x, c.y + 2, c.z), R, 60);
      W.crater(c.x, c.z, R * 0.42, 6.5);
      this.hitArea(c, R, { dmg: o.dmg, els: [], kb: 18, stun: 1.5 }, 0.4);
      const cols = Object.values(ELEMENTS).map(e => e.color);
      cols.forEach((col, i) => this.fx.shockwave(c, col, R * (1.1 + i * 0.15), 0.6 + i * 0.1));
      this.dome(it.core, 0xffffff, R * 0.9, 0.7, 3); this.dome(c, 0xb08aff, R * 1.2, 1.1, 2);
      this.P.burst({ x: it.core.x, z: it.core.z }, cols, 500, R * 1.4, { y: it.core.y - this.gy(it.core.x, it.core.z), up: 0.4, size: 1.3, life: 1.4, grav: -6 });
      this.dust(c.x, c.z, R, 110, 0x5a5460, 4, 8);
      this.g.shake(2.4); this.g.ui.flash(0xffffff, 0.7);
    }
    return it.t < BURST + 1.4;
  }
}
