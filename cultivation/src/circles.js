// Casting circles (法阵): the formation that opens in front of the hand as a technique is cast, the stack of circles
// it throws along the technique's path when it is loosed, circles drawn on the ground under fields and dashes, and
// the great circles laid over the valley by the great techniques. Each circle is two layers turning against each
// other: an outer band of script, trigrams and ticks, and an inner star of the caster's phases around a glyph.
// They draw themselves in with a sweep of light, then fade.
import * as THREE from 'three';
import { ELEMENTS, CYCLE } from './elements.js';

const V = new THREE.Vector3(), Q = new THREE.Quaternion(), Z = new THREE.Vector3(0, 0, 1);
const ease = k => 1 - (1 - k) ** 3, clamp01 = k => Math.max(0, Math.min(1, k));
const FONT = '"Noto Serif CJK SC","Noto Serif SC","Source Han Serif SC","Songti SC","SimSun","Noto Sans CJK SC",serif';

// The opening of the Thousand Character Classic, for the band of script round the rim.
const SCRIPT = '天地玄黃宇宙洪荒日月盈昃辰宿列張寒來暑往秋收冬藏閏餘成歲律呂調陽';
// The eight trigrams (乾兌離震巽坎艮坤), bottom line first: 1 is a whole line, 0 a broken one.
const TRIGRAMS = [[1, 1, 1], [1, 1, 0], [1, 0, 1], [1, 0, 0], [0, 1, 1], [0, 1, 0], [0, 0, 1], [0, 0, 0]];
// Each phase's star: {n/k}.
const STAR = { metal: [8, 3], wood: [7, 2], water: [9, 4], fire: [6, 2], earth: [8, 2], ice: [6, 1], wind: [10, 3], thunder: [7, 3] };
const CENTER = { 2: '合', 3: '才', 4: '象', 5: '元' };

const cache = new Map();
function canvas(S) { const c = document.createElement('canvas'); c.width = c.height = S; const g = c.getContext('2d'); g.translate(S / 2, S / 2); g.strokeStyle = g.fillStyle = '#fff'; g.lineCap = 'round'; return [c, g]; }
function tex(c) { const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; t.generateMipmaps = true; t.minFilter = THREE.LinearMipmapLinearFilter; return t; }
const ring = (g, r, w, a = 1) => { g.globalAlpha = a; g.lineWidth = w; g.beginPath(); g.arc(0, 0, r, 0, Math.PI * 2); g.stroke(); g.globalAlpha = 1; };
function star(g, r, n, k, w) {
  g.lineWidth = w; g.beginPath();
  const loops = gcd(n, k);
  for (let l = 0; l < loops; l++) for (let i = 0; i <= n / loops; i++) { const a = ((i * k + l) / n) * Math.PI * 2 - Math.PI / 2; i ? g.lineTo(Math.cos(a) * r, Math.sin(a) * r) : g.moveTo(Math.cos(a) * r, Math.sin(a) * r); }
  g.stroke();
}
const gcd = (a, b) => (b ? gcd(b, a % b) : a);

// The outer band, the same for every caster.
function outerTexture() {
  if (cache.has('outer')) return cache.get('outer');
  const S = 1024, R = S / 2, [c, g] = canvas(S);
  ring(g, R - 8, 8); ring(g, R - 22, 2.5);
  // Script.
  g.font = `bold 40px ${FONT}`; g.textAlign = 'center'; g.textBaseline = 'middle';
  for (let i = 0; i < SCRIPT.length; i++) { const a = i / SCRIPT.length * Math.PI * 2; g.save(); g.rotate(a); g.translate(0, -(R - 52)); g.fillText(SCRIPT[i], 0, 0); g.restore(); }
  ring(g, R - 82, 3);
  // Ticks.
  for (let i = 0; i < 180; i++) { const a = i / 180 * Math.PI * 2, l = i % 15 === 0 ? 22 : i % 5 === 0 ? 14 : 8; g.lineWidth = i % 15 === 0 ? 3.5 : 2; g.beginPath(); g.moveTo(Math.cos(a) * (R - 86), Math.sin(a) * (R - 86)); g.lineTo(Math.cos(a) * (R - 86 - l), Math.sin(a) * (R - 86 - l)); g.stroke(); }
  ring(g, R - 112, 2, 0.8);
  // Trigrams, with nodes between them.
  for (let i = 0; i < 8; i++) {
    const a = i / 8 * Math.PI * 2;
    g.save(); g.rotate(a); g.translate(0, -(R - 154));
    TRIGRAMS[i].forEach((whole, j) => { const y = 16 - j * 16, w = 60; g.fillRect(-w / 2, y - 4, whole ? w : w * 0.42, 8); if (!whole) g.fillRect(w * 0.08, y - 4, w * 0.42, 8); });
    g.restore();
    g.save(); g.rotate(a + Math.PI / 8); g.translate(0, -(R - 154));
    ring(g, 14, 2.5); g.beginPath(); g.arc(0, 0, 5, 0, Math.PI * 2); g.fill();
    g.restore();
  }
  ring(g, R - 196, 4); ring(g, R - 206, 1.5, 0.7);
  // Fine lines joining the trigram ring to the inner circle.
  for (let i = 0; i < 16; i++) { const a = (i + 0.5) / 16 * Math.PI * 2; g.lineWidth = 1.5; g.globalAlpha = 0.6; g.beginPath(); g.moveTo(Math.cos(a) * (R - 116), Math.sin(a) * (R - 116)); g.lineTo(Math.cos(a) * (R - 192), Math.sin(a) * (R - 192)); g.stroke(); }
  g.globalAlpha = 1;
  const t = tex(c); cache.set('outer', t); return t;
}

// The inner star: one phase's star around its glyph, or the caster's phases at the points of a star.
function innerTexture(roots) {
  const key = 'in' + roots.join(); if (cache.has(key)) return cache.get(key);
  const S = 1024, R = S / 2, [c, g] = canvas(S), n = roots.length;
  ring(g, R - 8, 7); ring(g, R - 26, 2, 0.8);
  g.textAlign = 'center'; g.textBaseline = 'middle';
  if (n === 1) {
    const [sn, sk] = STAR[roots[0]];
    star(g, R - 30, sn, sk, 5); star(g, R * 0.62, sn, 1, 2.5);
    ring(g, R * 0.36, 5); ring(g, R * 0.32, 2);
    g.font = `bold ${Math.round(R * 0.42)}px ${FONT}`; g.fillText(ELEMENTS[roots[0]].glyph, 0, R * 0.02);
  } else {
    // The phases in generating order, each in a small circle at a point of the star.
    const order = CYCLE.filter(e => roots.includes(e)), rr = R - 30, small = n === 2 ? R * 0.28 : R * 0.2;
    if (n === 2) { ring(g, R * 0.5, 4); g.lineWidth = 4; g.beginPath(); g.moveTo(0, -rr); g.lineTo(0, rr); g.stroke(); }
    else if (n === 5) star(g, rr, 5, 2, 5);
    else { star(g, rr, n, 1, 5); if (n === 4) star(g, rr * 0.7071, 4, 1, 2.5); }
    star(g, rr, n * 2, 1, 1.5);
    order.forEach((e, i) => {
      const a = i / n * Math.PI * 2 - Math.PI / 2, x = Math.cos(a) * (rr - small * 0.2), y = Math.sin(a) * (rr - small * 0.2);
      g.save(); g.translate(x, y);
      g.globalCompositeOperation = 'destination-out'; g.beginPath(); g.arc(0, 0, small, 0, Math.PI * 2); g.fill(); g.globalCompositeOperation = 'source-over';
      ring(g, small, 4); ring(g, small - 10, 1.5);
      g.font = `bold ${Math.round(small * 1.15)}px ${FONT}`; g.fillText(ELEMENTS[e].glyph, 0, small * 0.04);
      g.restore();
    });
    ring(g, R * 0.24, 4);
    g.font = `bold ${Math.round(R * 0.28)}px ${FONT}`; g.fillText(CENTER[n], 0, R * 0.01);
  }
  const t = tex(c); cache.set(key, t); return t;
}

// The circle's material: the texture turned in the shader, drawn in by an angular sweep with a bright edge, a
// faint luminous disc behind it, and a ripple of brightness running out from the centre.
function circleMaterial(map, color) {
  return new THREE.ShaderMaterial({
    uniforms: { map: { value: map }, uColor: { value: color.clone() }, uO: { value: 0 }, uReveal: { value: 0 }, uRot: { value: 0 }, uTime: { value: 0 }, uFill: { value: 0.07 } },
    vertexShader: `varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
    fragmentShader: `uniform sampler2D map; uniform vec3 uColor; uniform float uO, uReveal, uRot, uTime, uFill; varying vec2 vUv;
      void main(){
        vec2 p = vUv - 0.5; float r = length(p) * 2.0; if (r > 1.0) discard;
        float s = fract(atan(p.x, p.y) / 6.2831853 + 0.5);
        float c = cos(uRot), sn = sin(uRot);
        vec4 t = texture2D(map, vec2(c * p.x - sn * p.y, sn * p.x + c * p.y) + 0.5);
        float shown = uReveal >= 1.0 ? 1.0 : smoothstep(uReveal + 0.004, uReveal - 0.01, s);
        float edge = uReveal >= 1.0 ? 0.0 : exp(-max(0.0, uReveal - s) * 70.0) * step(s, uReveal + 0.004);
        float pulse = 0.8 + 0.35 * pow(0.5 + 0.5 * sin(uTime * 4.0 - r * 9.0), 4.0);
        float line = t.a * shown;
        float a = (line * pulse + uFill * shown * smoothstep(1.0, 0.2, r) + edge * line * 2.0 + edge * 0.12) * uO;
        gl_FragColor = vec4(uColor * (1.0 + edge * 1.5), a);
      }`,
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide,
  });
}

const PLANE = new THREE.PlaneGeometry(2, 2);
// How big a circle is at this moment of its life: it grows open as it draws in, and swells as it fades.
const scaleOf = c => (0.35 + 0.65 * ease(clamp01(c.t / Math.max(0.01, c.grow)))) * (1 + c.swell * (c.out || 0));

export class Circles {
  constructor(scene, ground) {
    this.scene = scene; this.ground = ground; this.list = []; this.held = new Map(); this.time = 0;
  }
  // A circle. opts: roots, size (radius), at, dir (the way it faces) or flat (lies on the ground, draped over it),
  // life (seconds; Infinity while held), draw (seconds to draw in), spin, alpha, k (brightness).
  spawn(opts) {
    const roots = opts.roots, cols = roots.map(e => new THREE.Color(ELEMENTS[e].color));
    const k = opts.k ?? 1, bright = (opts.bright ?? 2.4) * (0.75 + 0.25 * k);
    const cOut = cols[0].clone().multiplyScalar(bright), cIn = (cols[1] || cols[0]).clone().lerp(new THREE.Color(1, 1, 1), 0.25).multiplyScalar(bright);
    const c = { t: 0, life: opts.life ?? 1, draw: opts.draw ?? 0.3, spin: opts.spin ?? 0.8, alpha: opts.alpha ?? 1, size: opts.size ?? 1, grow: opts.grow ?? 0.25,
      flat: !!opts.flat, at: (opts.at || new THREE.Vector3()).clone(), dir: (opts.dir || Z).clone().normalize(), fade: opts.fade ?? 0.35, swell: opts.swell ?? 0, rot: Math.random() * 6.28, follow: opts.follow || null };
    c.outer = circleMaterial(outerTexture(), cOut); c.inner = circleMaterial(innerTexture(roots), cIn);
    c.inner.uniforms.uFill.value = 0.04;
    if (c.flat) {
      // Draped over the ground: one segmented plane per layer, reshaped when the circle moves.
      const seg = c.size > 6 ? 40 : 20;
      c.geoO = new THREE.PlaneGeometry(2, 2, seg, seg).rotateX(-Math.PI / 2); c.geoI = c.geoO.clone();
      c.mO = new THREE.Mesh(c.geoO, c.outer); c.mI = new THREE.Mesh(c.geoI, c.inner);
      c.mO.renderOrder = c.mI.renderOrder = 3; c.mO.frustumCulled = c.mI.frustumCulled = false;
      c.group = new THREE.Group(); c.group.add(c.mO, c.mI);
      this.drape(c);
    } else {
      c.mO = new THREE.Mesh(PLANE, c.outer); c.mI = new THREE.Mesh(PLANE, c.inner); c.mI.scale.setScalar(0.59); c.mI.position.z = 0.004;
      c.group = new THREE.Group(); c.group.add(c.mO, c.mI);
    }
    this.scene.add(c.group); this.list.push(c);
    this.place(c);
    return c;
  }
  drape(c) {
    const s = c.size * scaleOf(c), cx = c.at.x, cz = c.at.z, base = this.ground(cx, cz);
    for (const [geo, f] of [[c.geoO, 1], [c.geoI, 0.59]]) {
      const pos = geo.attributes.position, seg = Math.round(Math.sqrt(pos.count)) - 1;
      for (let i = 0; i < pos.count; i++) {
        const u = (i % (seg + 1)) / seg * 2 - 1, v = Math.floor(i / (seg + 1)) / seg * 2 - 1, x = u * s * f, z = v * s * f;
        pos.setXYZ(i, x, this.ground(cx + x, cz + z) - base + 0.12 + (f < 1 ? 0.02 : 0), z);
      }
      pos.needsUpdate = true;
    }
    c.group.position.set(cx, base, cz); c.drapedAt = s;
  }
  place(c) {
    if (c.flat) { if (Math.abs(c.drapedAt - c.size * scaleOf(c)) > 0.02 * c.size || c.moved) { this.drape(c); c.moved = false; } return; }
    c.group.position.copy(c.at); c.group.quaternion.setFromUnitVectors(Z, c.dir); c.group.scale.setScalar(c.size * scaleOf(c));
  }
  // Hold a circle under a name (created on first call, moved and resized each frame after).
  hold(name, opts) {
    let c = this.held.get(name);
    if (!c || c.dead) { if (!opts.roots) return null; c = this.spawn({ ...opts, life: Infinity }); this.held.set(name, c); }
    if (opts.at) { c.moved = c.flat && (c.at.x !== opts.at.x || c.at.z !== opts.at.z); c.at.copy(opts.at); }
    if (opts.dir) c.dir.copy(opts.dir).normalize();
    if (opts.size != null) c.size = opts.size;
    if (opts.spin != null) c.spin = opts.spin;
    if (opts.k != null) c.kNow = opts.k;
    return c;
  }
  // Let a held circle go: it fades (and, if loosed, swells as it goes).
  drop(name, { swell = 0, fade = 0.3 } = {}) {
    const c = this.held.get(name); if (!c) return null;
    this.held.delete(name); c.life = c.t; c.fade = fade; c.swell = swell; c.end = c.t;
    return c;
  }
  dropAll(prefix) { for (const name of [...this.held.keys()]) if (name.startsWith(prefix)) this.drop(name); }
  // A technique loosed through a circle: the circle flares, and smaller circles open one after another along its
  // path, each turning the other way, and all of them swell and fade.
  loose(name, { at, dir, roots, size, k = 1 }) {
    this.drop(name, { swell: 0.5, fade: 0.4 });
    const n = k > 0.6 ? 3 : 2;
    for (let i = 0; i < n; i++) {
      const c = this.spawn({ roots, at: V.copy(at).addScaledVector(dir, 0.35 + i * (0.5 + 0.5 * k)), dir, size: size * (1 - i * 0.18), life: 0.12 + i * 0.07, draw: 0.08, grow: 0.08, fade: 0.32, swell: 0.6, spin: (i % 2 ? -1 : 1) * 5, k });
      c.delay = i * 0.04; c.group.visible = false;
    }
  }
  clear() { for (const c of this.list) this.remove(c); this.list = []; this.held.clear(); }
  remove(c) { this.scene.remove(c.group); c.outer.dispose(); c.inner.dispose(); c.geoO?.dispose(); c.geoI?.dispose(); c.dead = true; }
  update(dt) {
    this.time += dt;
    for (let i = this.list.length - 1; i >= 0; i--) {
      const c = this.list[i];
      if (c.delay > 0) { c.delay -= dt; if (c.delay > 0) continue; c.group.visible = true; }
      c.t += dt;
      if (c.follow) { c.at.x = c.follow.x; c.at.z = c.follow.z; c.moved = c.flat; }
      const out = c.t > c.life ? clamp01((c.t - c.life) / c.fade) : 0;
      if (out >= 1) { this.remove(c); this.list.splice(i, 1); continue; }
      c.rot += dt * c.spin;
      const reveal = clamp01(c.t / c.draw), a = c.alpha * (1 - out) ** 1.5 * (c.kNow != null ? 0.55 + 0.45 * c.kNow : 1);
      for (const [m, sg, f] of [[c.outer, 1, 1], [c.inner, -1.7, 1]]) {
        const u = m.uniforms; u.uO.value = a * f; u.uReveal.value = reveal >= 1 ? 1 : reveal; u.uRot.value = c.rot * sg; u.uTime.value = this.time;
      }
      c.out = out;
      this.place(c);
    }
  }
}
