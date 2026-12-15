// Great techniques: ultimates at the scale of the valley. A sword of qi that splits everything along a line, a
// mesa torn out of the ground and thrown, a waterspout that lifts buildings, a sun brought down, a world tree that
// heaves the ground, and a return to chaos that lifts the whole valley and smashes it down. They work on the
// world's own pieces and height field, so what they break stays broken until the valley is mended.
import * as THREE from 'three';
import { ELEMENTS } from './elements.js';
import { vnoise, rockTextures } from './textures.js';

let UNDER = null; // the Floating Hill's underside rock, shared by every cast
import { hdr, projectileMesh, softTexture, flameMaterial, flameMesh, solarMaterial, NOISE_GLSL } from './vfx.js';

const V = new THREE.Vector3(), V2 = new THREE.Vector3(), Q = new THREE.Quaternion(), UP = new THREE.Vector3(0, 1, 0);
const ease = k => k * k * (3 - 2 * k), clamp01 = k => Math.max(0, Math.min(1, k));
const add = (o, ...m) => { for (const x of m) o.add(x); return o; };
// How close to the caster each great technique may land.
const GEO_FS = new THREE.SphereGeometry(1, 32, 22);
const NEAR = { tree: 18, sun: 24, uplift: 13, spout: 13, chaos: 26 };

// A rim-lit shell (sun corona, singularity halo, dome of a blast).
// With rough set, the shell is broken up by noise, like a front of hot air and dust rather than a glass bubble.
function rimMaterial(color, power = 2, k = 2.4, rough = 0) {
  return new THREE.ShaderMaterial({
    uniforms: { uC: { value: hdr(color, k) }, uO: { value: 1 } },
    vertexShader: `varying vec3 vN; varying vec3 vV; varying vec3 vP; void main(){ vP = position; vec4 mv = modelViewMatrix * vec4(position, 1.0); vN = normalize(normalMatrix * normal); vV = normalize(-mv.xyz); gl_Position = projectionMatrix * mv; }`,
    fragmentShader: `${NOISE_GLSL}
      varying vec3 vN; varying vec3 vV; varying vec3 vP; uniform vec3 uC; uniform float uO;
      void main(){ float r = pow(max(0.0, 1.0 - abs(dot(normalize(vN), normalize(vV)))), ${power.toFixed(1)});
        float n = ${rough ? 'fbm3(vP * 5.0)' : '0.5'}, a = mix(0.08 + r, smoothstep(0.35, 0.75, n) * (0.25 + r * 1.2), ${rough.toFixed(2)});
        gl_FragColor = vec4(uC * (0.8 + n * 0.6), a * uO); }`,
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
        float edge = pow(max(0.0, 1.0 - abs(dot(normalize(vN), normalize(vV)))), 1.5);
        float a = (0.25 + s * 0.75) * (0.35 + edge) * smoothstep(0.0, 0.08, vUv.y) * smoothstep(1.0, 0.75, vUv.y) * uA;
        gl_FragColor = vec4(uC * (0.75 + s * 0.5), a); }`,
    transparent: true, depthWrite: false, side: THREE.DoubleSide,
  });
}

export class Great {
  constructor(game) {
    this.g = game; this.scene = game.scene; this.P = game.particles; this.fx = game.transients;
    this.smoke = game.smoke;
    this.light = new THREE.PointLight(0xffb060, 0, 140, 1.2); game.scene.add(this.light); // always present: no shader recompiles
    this.list = [];
  }
  get W() { return this.g.world; }
  get C() { return this.g.combat; }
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
    this.circles(it);
    this.list.push(it);
    return it;
  }
  // Every great technique is laid down by a great circle drawn over the valley where it falls (and, for the sun and
  // Chaos, another in the sky where it gathers; for the sword qi, one standing before you that the blade comes through).
  circles(it) {
    const C = this.g.circles, o = it.o, roots = this.g.kit.roots, P = this.g.player; if (!C) return;
    const R = { tree: 13, sun: 16, uplift: 11, spout: 8, chaos: 26 }[o.kind];
    if (o.pos && R) C.spawn({ roots, flat: true, at: new THREE.Vector3(o.pos.x, 0, o.pos.z), follow: o.kind === 'spout' ? it.pos : null, size: R,
      life: o.kind === 'chaos' ? 4.4 : o.kind === 'spout' ? it.dur : 1.9, draw: 0.8, grow: 0.6, spin: 0.3, fade: 1.2, bright: 2 });
    if (o.kind === 'sun') C.spawn({ roots, at: new THREE.Vector3(o.pos.x, this.gy(o.pos.x, o.pos.z) + 46, o.pos.z), dir: UP, size: 11, life: 1.4, draw: 0.6, grow: 0.5, spin: -0.6, fade: 0.6, swell: 0.4 });
    if (o.kind === 'chaos') C.spawn({ roots, at: new THREE.Vector3(o.pos.x, this.gy(o.pos.x, o.pos.z) + 18, o.pos.z), dir: UP, size: 12, life: 3.9, draw: 0.9, grow: 0.8, spin: 0.9, fade: 0.5, swell: 0.6 });
    if (o.kind === 'cleave') {
      const d = new THREE.Vector3(o.dir.x, 0, o.dir.z).normalize();
      C.spawn({ roots, at: new THREE.Vector3(P.pos.x, P.pos.y + 1.6, P.pos.z).addScaledVector(d, 2.2), dir: d, size: 1.8, life: 0.45, draw: 0.15, grow: 0.15, spin: 4, fade: 0.4, swell: 0.6 });
      C.spawn({ roots, at: new THREE.Vector3(P.pos.x, P.pos.y + 6, P.pos.z).addScaledVector(d, 6), dir: new THREE.Vector3(d.x, 0.35, d.z).normalize(), size: 4.5, life: 0.7, draw: 0.25, grow: 0.3, spin: -1.2, fade: 0.6, swell: 0.3 });
    }
  }
  update(dt) {
    this.light.intensity = 0;
    for (let i = this.list.length - 1; i >= 0; i--) {
      const it = this.list[i]; it.t += dt;
      if (this[`${it.kind}Update`](it, dt) === false) { this.end(it); this.list.splice(i, 1); }
    }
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
    const m = new THREE.Mesh(new THREE.SphereGeometry(1, 40, 24, 0, Math.PI * 2, 0, Math.PI / 2), rimMaterial(color, 2.2, k, 1));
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
    // The core is drawn solid, not added: seen end-on from behind the caster, seventy metres of added light would pile
    // up into one white blot. The glow round it is a thin rim only.
    const core = new THREE.Mesh(blade, new THREE.MeshBasicMaterial({ color: hdr(col, 1.5).lerp(new THREE.Color(1.6, 1.6, 1.6), 0.3), transparent: true, depthWrite: false }));
    const glow = new THREE.Mesh(blade, rimMaterial(col, 2.2, 0.7)); glow.scale.set(2.2, 1.25, 1.02);
    core.userData.ownGeo = true;
    it.sword = this.addObj(it, add(new THREE.Group(), core, glow));
    it.sword.rotation.y = Math.atan2(d.x, d.z);
    it.col = col; it.cut = new Set();
    this.g.ui.flash(0xf4ecd0, 0.05);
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
    if (!it.hit) { it.hit = true; this.g.shake(1.2); this.g.ui.flash(0xfff4e0, 0.1); }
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
        if (Math.random() < 0.7) for (let k2 = 0; k2 < 6; k2++) { const sg = Math.random() < 0.5 ? -1 : 1; this.P.emit(cx, this.gy(cx, cz) + 0.3, cz, it.n.x * sg * (4 + Math.random() * 8), 3 + Math.random() * 6, it.n.z * sg * (4 + Math.random() * 8), Math.random() < 0.5 ? it.col : 0xffd9a0, 0.25, 0.5, -14); }
        if (Math.random() < 0.5) this.dust(cx, cz, 1.2, 1, 0x9a8a70, 2, 3);
      }
      this.seam(new THREE.Vector3(A.x, this.gy(A.x, A.z), A.z), new THREE.Vector3(B.x, this.gy(B.x, B.z), B.z), 0xffb060, 0.4, 1.6);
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
    // Underside: torn rock and soil narrowing to a ragged point, in crags and buttresses (coherent noise round the
    // ring and down it; independent jitter per vertex only smooths out into a dark cone). It has a rock material of its
    // own, lit from below as well: hanging over the valley it catches the light the sunlit ground throws up, which the
    // sky light alone does not give it, and without that it is a black cone.
    const topCount = idx.length;
    let prev = Array.from({ length: NA }, (_, i) => 1 + (NR - 1) * NA + i);
    const DR = 12, sd = Math.random() * 50;
    for (let j = 1; j <= DR; j++) {
      const t = j / DR, cur = [];
      for (let i = 0; i < NA; i++) {
        const a = i / NA * Math.PI * 2, cx = Math.cos(a), sz = Math.sin(a);
        const crag = vnoise(cx * 2.6 + sd, sz * 2.6 + t * 3.2, 1 << 20, 71), fine = vnoise(cx * 7 + sd, sz * 7 + t * 9, 1 << 20, 72);
        const r = R * (1 - t) ** 0.72 * (0.7 + 0.45 * crag + 0.16 * fine) * (j === DR ? 0 : 1);
        const y = -it.D * t * (0.75 + 0.5 * vnoise(cx * 1.8 + sd + 9, sz * 1.8, 1 << 20, 73)) - 0.5 - (j === 1 ? 0.6 * fine : 0);
        const soil = 1 - Math.min(1, t / 0.3), b = 0.85 + 0.3 * fine;
        const p = pos.length / 3; pos.push(cx * r, y, sz * r); col.push(b * (1 + 0.1 * soil), b * (0.97 + 0.02 * soil), b * (0.92 - 0.08 * soil)); mix.push(0.3 + 0.5 * soil, 1 - 0.5 * soil, 0); cur.push(p);
      }
      for (let i = 0; i < NA; i++) { const i1 = (i + 1) % NA; idx.push(prev[i], prev[i1], cur[i], prev[i1], cur[i1], cur[i]); }
      prev = cur;
    }
    for (let i = 0; i < pos.length / 3; i++) fx.push(0, 0);
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
    g.setAttribute('aMix', new THREE.Float32BufferAttribute(mix, 3)); g.setAttribute('aFx', new THREE.Float32BufferAttribute(fx, 2));
    g.setIndex(idx); g.computeVertexNormals();
    const uv = []; for (let i = 0; i < pos.length; i += 3) uv.push(Math.atan2(pos[i + 2], pos[i]) / (Math.PI * 2) * R * 0.45, pos[i + 1] * 0.3);
    g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    g.addGroup(0, topCount, 0); g.addGroup(topCount, idx.length - topCount, 1);
    if (!UNDER) { const rock = rockTextures().map; UNDER = new THREE.MeshStandardMaterial({ map: rock, color: 0xb8a690, vertexColors: true, roughness: 0.95, emissive: 0x5a4c3e, emissiveMap: rock, flatShading: true }); }
    it.chunk = this.addObj(it, new THREE.Mesh(g, [W.terrain.material, UNDER]), false); it.chunk.userData.ownGeo = true;
    it.chunk.castShadow = it.chunk.receiveShadow = true; it.chunk.position.copy(it.c0);
    // Roots torn out with it hang from the soil under the rim, swinging as it moves.
    const rootGeo = new THREE.ConeGeometry(0.09, 1, 5).translate(0, -0.5, 0), rootMat = new THREE.MeshStandardMaterial({ color: 0x4a3626, roughness: 0.95 });
    it.roots = [];
    for (let i = 0; i < 22; i++) {
      const a = Math.random() * 6.28, r = R * (0.62 + Math.random() * 0.3), m = new THREE.Mesh(rootGeo, rootMat), L = 1.2 + Math.random() * 3.2;
      m.position.set(Math.cos(a) * r, -0.6 - Math.random() * 1.2, Math.sin(a) * r); m.scale.set(0.6 + Math.random() * 1.2, L, 0.6 + Math.random() * 1.2);
      m.rotation.set((Math.random() - 0.5) * 0.5, 0, (Math.random() - 0.5) * 0.5); m.userData.ph = Math.random() * 6; m.castShadow = true;
      it.chunk.add(m); it.roots.push(m);
    }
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
    for (const m of it.roots || []) { m.rotation.x = Math.sin(it.t * 2.3 + m.userData.ph) * 0.12; m.rotation.z = Math.cos(it.t * 1.9 + m.userData.ph) * 0.12; }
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
    // A waterspout, or with look 'wind' a tornado of dust and torn grass.
    it.wind = o.look === 'wind';
    // Water seen against the sky is grey-green spray, not a column of light.
    it.inner = mk(6, 1.3, it.wind ? 0.7 : 0.75, it.wind ? 0xb8ae9a : 0x8aa6b0); it.outer = mk(10, 2.6, it.wind ? 0.45 : 0.32, it.wind ? 0x8a8272 : 0x5e7c88);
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
        it.tick = 0; this.hitArea(it.pos, 5.5, { dmg: o.dmg, els: [it.wind ? 'wind' : 'water'], slow: 0.5 }, 0.3);
        if (!it.wind) W.affect(it.pos.x, it.pos.z, 4, ['water']); W.blast(new THREE.Vector3(it.pos.x, it.pos.y + 1, it.pos.z), 4, 2.5);
      }
      for (let i = 0; i < 6; i++) { const a = Math.random() * 6.28, r = 1.5 + Math.random() * 3; this.P.emit(it.pos.x + Math.cos(a) * r, it.pos.y + 0.2, it.pos.z + Math.sin(a) * r, -Math.sin(a) * 6, 3 + Math.random() * 5, Math.cos(a) * 6, it.wind ? (i % 2 ? 0x6a7a3a : 0x9a8a6a) : 0xcfe8ff, it.wind ? 0.3 : 0.5, 0.9, -6, 0.5, 0.2); }
      if (Math.random() < 0.7) { const a = Math.random() * 6.28; this.smoke.emit(it.pos.x + Math.cos(a) * 9, it.pos.y + it.H * (0.95 + Math.random() * 0.1), it.pos.z + Math.sin(a) * 9, Math.cos(a) * 3, 0.5, Math.sin(a) * 3, it.wind ? 0x4a4c50 : 0x5a6670, 12, 3.5, 4); }
      if (Math.random() < (it.wind ? 0.9 : 0.4)) { const a = Math.random() * 6.28; this.smoke.emit(it.pos.x + Math.cos(a) * 3, it.pos.y + 0.5, it.pos.z + Math.sin(a) * 3, -Math.sin(a) * 8, it.wind ? 2.5 : 1, Math.cos(a) * 8, it.wind ? 0x9a8c74 : 0xdde8ee, it.wind ? 4 : 3, 1.4, 4); }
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
      this.P.burst({ x: it.pos.x, z: it.pos.z }, [0xeaf6ff, 0x9fcde8, 0xffffff], 160, 14, { up: 1.2, size: 0.14, life: 1.2, grav: -14 }); this.dust(it.pos.x, it.pos.z, 9, 40, 0xe8eef2, 3, 4);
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
    // Boiling NASA SDO-style photosphere granulation core with crisp limb corona (never a flat orange blob).
    it.solMat = solarMaterial();
    const core = new THREE.Mesh(new THREE.SphereGeometry(1, 40, 28), it.solMat);
    const corona = new THREE.Mesh(new THREE.SphereGeometry(1.36, 32, 20), rimMaterial(0xff8a22, 2.5, 1.85));
    const halo = new THREE.Sprite(new THREE.SpriteMaterial({ map: softTexture(), color: new THREE.Color(1.25, 0.55, 0.14), transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }));
    halo.scale.setScalar(4.4);
    core.userData.ownGeo = corona.userData.ownGeo = true;
    // Magnetic solar-flare prominence loops arcing off the boiling star.
    it.proms = [];
    const promGeo = new THREE.TorusGeometry(1.16, 0.055, 8, 40, Math.PI * 1.15);
    const promMat = flameMaterial(0xfff4d0, 0xff7818, 0x701404, { opacity: 0.85, speed: 3.2, scale: 2.6 });
    const grp = add(new THREE.Group(), core, corona, halo);
    for (let i = 0; i < 3; i++) {
      const arc = flameMesh(promGeo, promMat);
      arc.rotation.set(0.6 + i * 1.05, i * 2.1, i * 0.85);
      arc.userData.ownGeo = i === 0;
      grp.add(arc); it.proms.push(arc);
    }
    const boil = flameMesh(GEO_FS, flameMaterial(0xffd888, 0xff6214, 0x580c02, { opacity: 0.48, speed: 2.4, scale: 2.4 })); boil.scale.setScalar(1.16);
    grp.add(boil);
    it.sun = this.addObj(it, grp, false);
    for (const m of [core, corona, halo]) m.userData.own = true;
    it.corona = corona; it.halo = halo;
  }
  sunUpdate(it, dt) {
    const o = it.o, FORM = 1.3, FALL = 0.75, c = it.c, R = it.R;
    if (!it.landed) {
      const k = clamp01(it.t / FORM), f = clamp01((it.t - FORM) / FALL), size = 1.1 + 5.2 * ease(k);
      const y = c.y + 48 - k * 8 - (40 - size * 0.4) * f * f;
      it.sun.position.set(c.x, y, c.z); it.sun.scale.setScalar(size * (1 + Math.sin(it.t * 23) * 0.02));
      if (it.solMat) it.solMat.uniforms.uTime.value += dt;
      if (it.proms) it.proms.forEach((arc, i) => { arc.rotation.z += dt * (1.6 + i * 0.7); arc.rotation.y += dt * (0.9 - i * 0.35); });
      it.corona.material.uniforms.uO.value = 0.72 + 0.22 * Math.sin(it.t * 11);
      this.light.position.copy(it.sun.position); this.light.color.set(0xff9840); this.light.intensity = 650 * k + 1150 * f;
      if (Math.random() < 0.85) for (let i = 0; i < 4; i++) { V.randomDirection().multiplyScalar(size * 1.15); this.P.emit(it.sun.position.x + V.x, it.sun.position.y + V.y, it.sun.position.z + V.z, V.x * 1.4, V.y * 1.4 - 3.5, V.z * 1.4, Math.random() < 0.5 ? 0xffc050 : 0xff5a10, 0.85, 0.75, -6); }
      if (f > 0.15 && Math.random() < 0.8) this.smoke.emit(it.sun.position.x + (Math.random() - 0.5) * size, it.sun.position.y + size * 0.7, it.sun.position.z + (Math.random() - 0.5) * size, (Math.random() - 0.5) * 3, 4.5, (Math.random() - 0.5) * 3, 0x2a2422, size * 0.75, 1.8, size * 0.9, 0.8, 1.1, 1.0);
      if (f > 0.2) this.g.shake(dt * 2);
      if (f >= 1) { it.landed = true; it.t0 = it.t; it.sun.visible = false; this.sunImpact(it); }
      return true;
    }
    const s = it.t - it.t0;
    this.light.position.set(c.x, c.y + 6 + s * 4, c.z); this.light.color.set(0xff7a30); this.light.intensity = 680 * Math.exp(-s * 3.2);
    // Dark billowing convection stem feeding the rising mushroom vortex cap.
    if (s < 3.6) for (let i = 0; i < 4; i++) {
      const a = Math.random() * 6.28, r = Math.random() * 3.2, up = 8 + Math.random() * 9;
      this.smoke.emit(c.x + Math.cos(a) * r, c.y + 1.8 + s * up * 0.75, c.z + Math.sin(a) * r, Math.cos(a) * 1.8, up * (1 - s / 4.2), Math.sin(a) * 1.8, s < 0.8 ? 0x2c221d : 0x1e1b1a, 5.0 + s * 1.6, 3.2 + Math.random() * 2, 4.2, 0.75, 1.0, Math.max(0, 1.1 - s * 0.75));
    }
    if (s < 2.2 && Math.random() < 0.8) { const a = Math.random() * 6.28, r = Math.random() * R; this.P.emit(c.x + Math.cos(a) * r, c.y + 18 + Math.random() * 10, c.z + Math.sin(a) * r, 0, -4, 0, 0xff8a2a, 0.45, 1.5, -12, 0, 0.2); }
    return s < 4.8;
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
    // High-contrast volumetric thermobaric detonation: framed dark carbon soot+plasma fireball + soaring mushroom vortex cap + Mach condensation dome.
    this.fx.fireballBlast(top, R * 0.44, 3.8, { mode: 0, lobes: 3, rise: 0.95, yOff: 0.8 });
    this.fx.vortexRing(top, R * 0.42, Math.min(28, R * 1.28), 4.4, { mode: 0 });
    this.fx.machRing(top, R * 1.48, 0.78, { color: 0xf6f0e8, opacity: 0.62 });
    this.fx.shockwave(c, 0xffa050, R * 1.8, 0.9); this.fx.shockwave(c, 0xffffff, R * 1.1, 0.5);
    // Crisp high-velocity molten sparks & embers instead of flat additive soup.
    this.P.burst({ x: c.x, z: c.z }, [0xffe090, 0xff6a2b, 0xff3010], 110, R * 1.7, { up: 1.25, size: 1.05, life: 1.1, grav: -11 });
    this.dust(c.x, c.z, R * 1.2, 85, 0x4a3d34, 3, 7);
    this.rocks(top, 30, 18, 0.8);
    this.g.shake(2.2); this.g.ui.flash(0xfff0c0, 0.16);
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
    it.onEnd = () => this.g.dim(it, 1);
    this.g.ui.flash(0xf0e8ff, 0.12);
  }
  chaosUpdate(it, dt) {
    const o = it.o, c = it.c, R = it.R, W = this.W, LIFT = [0.4, 3.0], PULL = 3.6, BURST = 4.3;
    const dark = it.t < BURST ? clamp01(it.t / 1.2) : Math.max(0, 1 - (it.t - BURST) / 1.2);
    this.g.dim(it, 1 - 0.75 * dark, 1 - 0.6 * dark);
    // The cracks, once.
    if (it.t > 0.5 && !it.cracked) {
      it.cracked = true;
      const cols = Object.keys(ELEMENTS);
      for (let i = 0; i < 5; i++) {
        const a = i / 5 * Math.PI * 2 + 0.3, dx = Math.cos(a), dz = Math.sin(a);
        // A crack heading for the caster stops short of their feet.
        const P = this.g.player.pos, along = (P.x - c.x) * dx + (P.z - c.z) * dz, off = Math.abs((P.x - c.x) * -dz + (P.z - c.z) * dx);
        const L = along > 0 && off < 4 ? Math.max(4, Math.min(R * 0.9, along - 5)) : R * 0.9;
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
      this.fx.shockwave(c, 0xe8e0f0, R * 1.3, 0.9); this.fx.shockwave(c, 0xe8e0f0, R * 0.7, 0.5);
      this.dome(it.core, 0xfff0e0, R * 0.9, 0.7, 1.5); this.dome(c, 0xb08aff, R * 1.2, 1.1, 2);
      this.P.burst({ x: it.core.x, z: it.core.z }, [...cols, 0xffffff, 0xffffff], 260, R * 1.6, { y: it.core.y - this.gy(it.core.x, it.core.z), up: 0.4, size: 0.16, life: 1.6, grav: -9 });
      this.dust(c.x, c.z, R, 110, 0x5a5460, 4, 8);
      this.g.shake(2.4); this.g.ui.flash(0xfff0e0, 0.3);
    }
    return it.t < BURST + 1.4;
  }
}
