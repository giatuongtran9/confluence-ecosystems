// Secret Arts: seven techniques any root can use, on keys 1-7, coloured by their roots. Each is one school's signature
// magic, from one of the anime the schools grew from:
//   1 Hundred-Circle Barrage (Mage's Way, Frieren): a fan of circles opens behind you, each firing a piercing ray.
//   2 Slayer's Breath (Guild Magic, Fairy Tail): a torrent of your first element roared out along your aim, steered.
//   3 Grimoire of Chained Runes (Grimoire Pages, Black Clover): rune pages fly out, stick, and go off in a chain.
//   4 Glutton's Maw (Monster Lord's Arts, Slime): a black orb of hunger swallows rubble and beasts, then spits it all.
//   5 Super-Tier: Ninefold Judgement (Tiered Rites, Overlord): storm and rites gather, nine bolts fall, then light.
//   6 Realm of My Own (Curse Arts, Jujutsu Kaisen): you seal the ground round you in a realm of your own, where every
//     beast inside is slowed, marked with all your elements and struck every second.
//   7 Army of Shadow Doubles (Ninja Way, Naruto): a dozen doubles of you burst out of smoke, run the beasts down and
//     beat them, each with a blow of one of your phases, then vanish.
import * as THREE from 'three';
import { ELEMENTS } from './elements.js';
import { hdr, glowMat, flameMaterial, flameMesh, NOISE_GLSL } from './vfx.js';
import { sigil } from './circles.js';

export const ARTS = [
  { id: 'volley', key: 'Digit1', n: '1', cn: '斉射', name: 'Hundred-Circle Barrage', school: 'mage', anime: 'Frieren', cd: 7, qi: 25, desc: 'The way a mage of the old wars fights: a fan of nine circles opens behind you and each fires a piercing ray at your aim, one after another.' },
  { id: 'breath', key: 'Digit2', n: '2', cn: '竜咆', name: "Slayer's Breath", school: 'guild', anime: 'Fairy Tail', cd: 9, qi: 30, desc: 'Breathe in your first element and roar it out for two seconds, steered by your aim: fire, a water jet, a gale of blades, spores or sand.' },
  { id: 'codex', key: 'Digit3', n: '3', cn: '魔典', name: 'Grimoire of Chained Runes', school: 'grimoire', anime: 'Black Clover', cd: 11, qi: 30, desc: 'Your grimoire opens at your side; twelve rune pages fly out, stick to beasts or the ground, and go off in a chain.' },
  { id: 'gourd', key: 'Digit4', n: '4', cn: '暴食', name: "Glutton's Maw", school: 'monster', anime: 'That Time I Got Reincarnated as a Slime', cd: 15, qi: 35, desc: 'A black orb of hunger opens over your shoulder and swallows rubble and beasts for two seconds, then spits everything it swallowed where you aim.' },
  { id: 'tribulation', key: 'Digit5', n: '5', cn: '審判', name: 'Super-Tier: Ninefold Judgement', school: 'rite', anime: 'Overlord', cd: 26, qi: 60, desc: 'A super-tier rite: storm and three great rites gather over the target, nine bolts of judgement fall on it, then a pillar of light.' },
  { id: 'realm', key: 'Digit6', n: '6', cn: '領域', name: 'Realm of My Own', school: 'cursed', anime: 'Jujutsu Kaisen', cd: 32, qi: 70, desc: 'Seal the ground around you in a dome of your own realm for ten seconds: every beast inside is slowed, marked with all your elements and struck each second.' },
  { id: 'army', key: 'Digit7', n: '7', cn: '千影', name: 'Army of Shadow Doubles', school: 'ninja', anime: 'Naruto', cd: 18, qi: 45, desc: 'Cross your fingers in a seal and a dozen doubles of you burst out of smoke round you. Each runs down a beast, beats it three times with a blow of one of your phases, and vanishes in smoke.' },
];
export const artCd = id => `art_${id}`;

const V = new THREE.Vector3(), V2 = new THREE.Vector3(), Q = new THREE.Quaternion(), UP = new THREE.Vector3(0, 1, 0);
const clamp01 = k => Math.max(0, Math.min(1, k)), ease = k => 1 - (1 - k) ** 3;
const add = (o, ...m) => { for (const x of m) o.add(x); return o; };
const CYL = new THREE.CylinderGeometry(1, 1, 1, 8, 1, true);
// Each phase's breath: flame palette (hot, mid, cool) and the particles it carries.
const BREATH = {
  fire: { pal: [0xfff1c0, 0xff8a2a, 0xb02a08], parts: [0xffd070, 0xff6a2b, 0xff3010], smoke: 0x3a3432, size: 0.9 },
  water: { pal: [0xd8f2ff, 0x4fa8ee, 0x123e78], parts: [0x4fb6ff, 0x2f86d8, 0x9fd8ff], smoke: 0xc8d8e4, smokeP: 0.15, size: 0.5 },
  metal: { pal: [0xfffbe8, 0xf3e2a6, 0x8a6d22], parts: [0xfff4c0, 0xffffff, 0xf3e2a6], smoke: 0, size: 0.18 },
  wood: { pal: [0xf0ffe0, 0x7ae27a, 0x1f6a2a], parts: [0x9aff8a, 0x58e27a, 0xd8ffb0], smoke: 0, size: 0.45 },
  earth: { pal: [0xfff0d0, 0xd8a157, 0x6a4020], parts: [0xd8a157, 0xe8c080, 0xc8a070], smoke: 0x8f826c, size: 0.6 },
  ice: { pal: [0xf4fbff, 0xa8e4ff, 0x2a6a98], parts: [0xe8f8ff, 0xa8e4ff, 0xffffff], smoke: 0xe8f2f8, smokeP: 0.3, size: 0.3 },
  wind: { pal: [0xf4fff8, 0xc4f2dc, 0x6a9a88], parts: [0xe8fff0, 0xc4f2dc, 0xa8c8b8], smoke: 0xb8b0a0, smokeP: 0.2, size: 0.4 },
  thunder: { pal: [0xffffff, 0xc8b8ff, 0x4a3ab0], parts: [0xffffff, 0xd8d0ff, 0xa898ff], smoke: 0, size: 0.16 },
};
const BLAST_STYLE = { fire: 'fire', water: 'steam', metal: 'small', wood: 'small', earth: 'small', ice: 'frost', wind: 'small', thunder: 'small' };

// A talisman: yellow paper, a red border and red brush characters, the phase's glyph in the middle.
const talCache = new Map();
function talismanTexture(el) {
  if (talCache.has(el)) return talCache.get(el);
  const W = 96, H = 288, c = document.createElement('canvas'); c.width = W; c.height = H; const g = c.getContext('2d');
  // A page torn from a grimoire: old parchment, a gilt border, a rune circle round the element's sigil.
  g.fillStyle = '#e8dcbc'; g.fillRect(0, 0, W, H);
  for (let i = 0; i < 900; i++) { g.fillStyle = `rgba(${110 + Math.random() * 50},${90 + Math.random() * 40},50,${Math.random() * 0.1})`; g.fillRect(Math.random() * W, Math.random() * H, 2, 2 + Math.random() * 4); }
  const ink = ELEMENTS[el].ink; g.strokeStyle = '#a8842e'; g.lineWidth = 3; g.strokeRect(6, 6, W - 12, H - 12);
  g.strokeStyle = g.fillStyle = ink; g.lineWidth = 1.2; g.strokeRect(11, 11, W - 22, H - 22);
  g.save(); g.translate(W / 2, H / 2); g.lineWidth = 3; g.beginPath(); g.arc(0, 0, 38, 0, Math.PI * 2); g.stroke(); g.lineWidth = 1.2; g.beginPath(); g.arc(0, 0, 32, 0, Math.PI * 2); g.stroke();
  for (let i = 0; i < 12; i++) { const a = i / 12 * Math.PI * 2; g.beginPath(); g.arc(Math.cos(a) * 35, Math.sin(a) * 35, 1.6, 0, Math.PI * 2); g.fill(); }
  sigil(g, el, 20, 3.5); g.restore();
  g.lineWidth = 1.5; for (const y0 of [36, H - 64]) for (let i = 0; i < 3; i++) { g.beginPath(); for (let x = 20; x < W - 20; x += 8) { const y = y0 + i * 10 + Math.sin(x * 0.7 + i * 3 + y0) * 2.5; x === 20 ? g.moveTo(x, y) : g.lineTo(x, y); } g.stroke(); }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; talCache.set(el, t); return t;
}
const TAL_GEO = new THREE.PlaneGeometry(0.26, 0.78);

// The glutton's maw: a black orb with a wide lipped mouth, turned on a lathe.
let GOURD = null;
function gourdParts() {
  if (GOURD) return GOURD;
  const pts = [];
  for (let i = 0; i <= 40; i++) {
    const h = i / 40 * 1.8;
    const r = h < 1.62 ? 0.66 * Math.sin(Math.min(Math.PI, (h + 0.04) / 1.9 * Math.PI)) ** 0.55 : 0.4 + (h - 1.62) * 0.4;
    pts.push(new THREE.Vector2(Math.max(0.02, r), h));
  }
  GOURD = {
    body: new THREE.LatheGeometry(pts, 40),
    skin: new THREE.MeshStandardMaterial({ color: 0x120c18, roughness: 0.18, metalness: 0.4, emissive: 0x200a38, emissiveIntensity: 0.6 }),
    cord: new THREE.MeshBasicMaterial({ color: hdr(0x9a50ff, 2.2) }),
    gold: new THREE.MeshStandardMaterial({ color: 0x2a1e30, metalness: 0.8, roughness: 0.25 }),
  };
  return GOURD;
}
// The book: leather covers, gilt corners, cream pages.
let BOOK = null;
function bookParts() {
  if (BOOK) return BOOK;
  BOOK = {
    cover: new THREE.MeshStandardMaterial({ color: 0x5a1418, roughness: 0.65 }),
    pages: new THREE.MeshStandardMaterial({ color: 0xeee2c4, roughness: 0.9 }),
    gold: new THREE.MeshStandardMaterial({ color: 0xc9a04e, metalness: 1, roughness: 0.3 }),
    box: new THREE.BoxGeometry(1, 1, 1),
  };
  return BOOK;
}
// The inner world's sky, seen on the dome from inside: deep colour of your phases, slow currents, rings of script.
function realmMaterial(a, b) {
  return new THREE.ShaderMaterial({
    uniforms: { uA: { value: new THREE.Color(a) }, uB: { value: new THREE.Color(b) }, uTime: { value: 0 }, uO: { value: 0 } },
    vertexShader: `varying vec3 vP; varying vec3 vN; varying vec3 vV; void main(){ vP = position; vec4 mv = modelViewMatrix * vec4(position, 1.0); vN = normalize(normalMatrix * normal); vV = normalize(-mv.xyz); gl_Position = projectionMatrix * mv; }`,
    fragmentShader: `${NOISE_GLSL}
      uniform vec3 uA, uB; uniform float uTime, uO; varying vec3 vP; varying vec3 vN; varying vec3 vV;
      void main(){
        float y = clamp(vP.y, 0.0, 1.0), ang = atan(vP.z, vP.x);
        float n = fbm3(vec3(ang * 2.0, y * 3.0 - uTime * 0.15, uTime * 0.1));
        vec3 c = mix(uA * 0.2, uB * 0.07, y) * (0.5 + 0.9 * n);
        float fr = fract(y * 7.0 - uTime * 0.08), fm = fract(ang / 6.2831853 * 24.0);
        float rings = 1.0 - smoothstep(0.0, 0.03, min(fr, 1.0 - fr));
        float meridians = (1.0 - smoothstep(0.0, 0.02, min(fm, 1.0 - fm))) * (1.0 - y);
        float rim = smoothstep(0.12, 0.0, y) + pow(1.0 - abs(dot(normalize(vN), normalize(vV))), 3.0) * 0.6;
        c += mix(uA, uB, 0.5) * 1.6 * (rings * 0.6 + meridians * 0.45 + rim * 0.6);
        gl_FragColor = vec4(c, uO * (0.7 + 0.2 * n + 0.1 * rings)); }`,
    transparent: true, depthWrite: false, side: THREE.DoubleSide,
  });
}

export class Arts {
  constructor(game) {
    this.g = game; this.scene = game.scene; this.W = game.world; this.C = game.combat; this.P = game.particles; this.smoke = game.smoke; this.fx = game.transients;
    this.G = game.great; this.list = [];
    // Always in the scene (lit at 0 when idle), so lighting an art never recompiles shaders.
    this.light = new THREE.PointLight(0xc8b8ff, 0, 60, 1.3); this.scene.add(this.light);
  }
  get roots() { return this.g.kit.roots; }
  cast(id) {
    const g = this.g, p = g.player, art = ARTS.find(a => a.id === id);
    if (!art || g.paused || p.dead) return false;
    const k = artCd(id);
    if (g.cooldowns[k] > 0) return false;
    if (p.qi < art.qi) { g.ui.toast('Not enough qi'); return false; }
    p.qi -= art.qi; g.cooldowns[k] = art.cd; p.castT = 0.35;
    const roots = [...this.roots], it = { kind: id, t: 0, objs: [], roots, cols: roots.map(e => ELEMENTS[e].color) };
    this[`${id}Start`](it);
    this.list.push(it);
    return true;
  }
  update(dt) {
    this.light.intensity = 0;
    const p = this.g.player; p.mesh.updateMatrixWorld(true);
    for (let i = this.list.length - 1; i >= 0; i--) {
      const it = this.list[i]; it.t += dt;
      if (this[`${it.kind}Update`](it, dt) === false) { this.end(it); this.list.splice(i, 1); }
    }
  }
  end(it) {
    it.onEnd?.();
    for (const o of it.objs) { this.scene.remove(o); o.traverse?.(m => { if (m.material && m.userData.own) m.material.dispose(); if (m.geometry && m.userData.ownGeo) m.geometry.dispose(); }); }
  }
  reset() { for (const it of this.list) this.end(it); this.list = []; this.g.circles?.drop('breath'); }
  addObj(it, o, own = true) { this.scene.add(o); it.objs.push(o); if (own) o.traverse(m => { m.userData.own = true; }); return o; }

  // --- shared ------------------------------------------------------------------------------------------------------
  gy(x, z) { return this.W.floorAt(x, z); }
  aimPoint() { return (this.g.aimPoint || new THREE.Vector3(this.g.targetClamped.x, 0, this.g.targetClamped.z)).clone(); }
  // March a ray until it meets the ground or a piece.
  march(o, d, max) {
    for (let s = 0.4; s <= max; s += 0.4) {
      V.copy(o).addScaledVector(d, s);
      if (V.y < this.gy(V.x, V.z)) return { pt: V.clone(), dist: s };
      for (const p of this.W.piecesNear(V.x, V.z, 1.2)) if (p.bb?.containsPoint(V)) return { pt: V.clone(), dist: s, piece: p };
    }
    return { pt: o.clone().addScaledVector(d, max), dist: max };
  }
  // Every beast whose body comes within r of the segment a-b.
  enemiesOnSegment(a, b, r) {
    const ab = V2.subVectors(b, a), L2 = ab.lengthSq() || 1, out = [];
    for (const e of this.g.enemies) {
      if (!e.alive) continue;
      const c = new THREE.Vector3(e.pos.x, e.pos.y + e.height * 0.5, e.pos.z), t = clamp01(c.clone().sub(a).dot(ab) / L2);
      if (c.distanceTo(a.clone().addScaledVector(ab, t)) < r + e.radius + e.height * 0.3) out.push(e);
    }
    return out;
  }
  // A straight beam: a white core in a coloured glow, thinning as it fades.
  beam(a, b, color, width, life) {
    const len = a.distanceTo(b), grp = new THREE.Group();
    const core = new THREE.Mesh(CYL, new THREE.MeshBasicMaterial({ color: new THREE.Color(4, 4, 4), transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }));
    const glow = new THREE.Mesh(CYL, new THREE.MeshBasicMaterial({ color: hdr(color, 2.2), transparent: true, opacity: 0.45, depthWrite: false, blending: THREE.AdditiveBlending }));
    grp.add(core, glow); grp.position.copy(a).lerp(b, 0.5); grp.quaternion.setFromUnitVectors(UP, V.subVectors(b, a).normalize());
    this.fx.add(grp, life, (q, o) => { const w = width * (1 - q * 0.8); core.scale.set(w * 0.3, len, w * 0.3); glow.scale.set(w, len, w); core.material.opacity = 1 - q; glow.material.opacity = 0.45 * (1 - q); }, { dispose: true });
  }
  // A jagged bolt of lightning with a few branches, flickering out.
  bolt(a, b, color, width, life) {
    const grp = new THREE.Group();
    const coreM = new THREE.MeshBasicMaterial({ color: new THREE.Color(5, 5, 6), transparent: true, depthWrite: false, blending: THREE.AdditiveBlending });
    const glowM = new THREE.MeshBasicMaterial({ color: hdr(color, 2.4), transparent: true, opacity: 0.4, depthWrite: false, blending: THREE.AdditiveBlending });
    const path = (from, to, n, jag, w) => {
      let prev = from.clone();
      for (let i = 1; i <= n; i++) {
        const t = i / n, p = from.clone().lerp(to, t);
        if (i < n) { const j = jag * Math.sin(t * Math.PI); p.x += (Math.random() - 0.5) * j; p.z += (Math.random() - 0.5) * j; p.y += (Math.random() - 0.5) * j * 0.3; }
        const len = prev.distanceTo(p), q = new THREE.Quaternion().setFromUnitVectors(UP, V.subVectors(p, prev).normalize()), mid = prev.clone().lerp(p, 0.5);
        for (const [m, r] of [[coreM, w * 0.28], [glowM, w]]) { const s = new THREE.Mesh(CYL, m); s.position.copy(mid); s.quaternion.copy(q); s.scale.set(r, len, r); grp.add(s); }
        prev = p;
      }
    };
    path(a, b, 14, a.distanceTo(b) * 0.16, width);
    for (let k = 0; k < 3; k++) {
      const t = 0.2 + Math.random() * 0.5, from = a.clone().lerp(b, t), to = from.clone().add(new THREE.Vector3((Math.random() - 0.5) * 10, -4 - Math.random() * 6, (Math.random() - 0.5) * 10));
      path(from, to, 6, 2.5, width * 0.5);
    }
    this.fx.add(grp, life, (q) => { const f = q < 0.5 ? (Math.random() < 0.75 ? 1 : 0.3) : 1 - q; coreM.opacity = f; glowM.opacity = 0.4 * f; }, { dispose: true });
  }
  strikeGround(at, r, force, color) {
    const gy = this.gy(at.x, at.z), p = new THREE.Vector3(at.x, gy, at.z);
    this.W.blast(new THREE.Vector3(at.x, gy + 0.6, at.z), r, force);
    this.fx.shockwave(p, color, r * 1.4, 0.4); this.fx.groundFlash(p, color, r * 1.2, 0.3);
    this.P.dust(p, r, { life: 1.4 });
  }

  // --- 1. Hundred-Circle Volley -------------------------------------------------------------------------------------
  volleyStart(it) {
    const g = this.g, P = g.player, a3 = g.aim3, fwd = new THREE.Vector3(a3.x, 0, a3.z).normalize(), right = new THREE.Vector3(-fwd.z, 0, fwd.x);
    it.N = 9; it.fired = 0; it.circles = [];
    for (let i = 0; i < it.N; i++) {
      const a = -1.25 + 2.5 * i / (it.N - 1), at = new THREE.Vector3(P.pos.x, P.pos.y, P.pos.z)
        .addScaledVector(right, Math.sin(a) * 2.7).addScaledVector(UP, 1.7 + Math.cos(a) * 1.5).addScaledVector(fwd, -0.4 - Math.cos(a) * 0.3);
      const c = g.circles.spawn({ roots: [it.roots[i % it.roots.length]], at, dir: new THREE.Vector3(a3.x, a3.y, a3.z), size: 0.55, life: 0.55 + i * 0.09, draw: 0.16, grow: 0.14, spin: i % 2 ? 3 : -3, fade: 0.35, swell: 0.4 });
      c.delay = i * 0.035; c.group.visible = false; it.circles.push(c);
    }
  }
  volleyUpdate(it, dt) {
    const g = this.g;
    while (it.fired < it.N && it.t >= 0.32 + it.fired * 0.085) {
      const i = it.fired++, c = it.circles[i], el = it.roots[i % it.roots.length], col = ELEMENTS[el].color;
      const from = c.at.clone(), aim = this.aimPoint(), d = aim.clone().sub(from).normalize();
      c.dir.copy(d);
      const hit = this.march(from, d, 80), to = hit.pt;
      this.beam(from, to, col, 0.22, 0.3);
      for (const e of this.enemiesOnSegment(from, to, 0.6)) this.C.hit(e, { dmg: 26, els: [el], kb: 2, src: from, big: true });
      if (hit.dist < 80) {
        this.W.blast(to, 1.5, 11, { metal: el === 'metal' }); this.W.affect(to.x, to.z, 1.2, [el]);
        this.P.burst({ x: to.x, z: to.z }, [0xffffff, col], 14, 6, { y: to.y, abs: true, size: 0.18, life: 0.35 });
        this.P.dust({ x: to.x, z: to.z }, 0.9, { count: 4, life: 0.9 });
        this.fx.shockwave({ x: to.x, z: to.z }, col, 1.6, 0.3, Math.max(0.08, to.y - this.gy(to.x, to.z)));
      }
      this.light.position.copy(from); this.light.color.set(col); this.light.intensity = 120;
      g.shake(0.06);
    }
    if (it.t < 0.32 + it.N * 0.085 && it.fired) { this.light.intensity = Math.max(this.light.intensity, 60); }
    return it.t < 0.32 + it.N * 0.085 + 0.3;
  }

  // --- 2. Phase-Dragon Exhalation ----------------------------------------------------------------------------------
  breathStart(it) {
    const el = it.el = it.roots[0], B = it.B = BREATH[el];
    it.dur = 2.2; it.tick = 0; it.L = 0;
    const mk = (r0, r1, opts) => { const geo = new THREE.CylinderGeometry(r1, r0, 1, 32, 16, true).translate(0, 0.5, 0).rotateX(Math.PI / 2); const m = flameMesh(geo, flameMaterial(...B.pal, opts)); m.userData.ownGeo = true; m.frustumCulled = false; return m; };
    it.outer = mk(0.3, 4.4, { opacity: 0.55, speed: 7, scale: 3 }); it.inner = mk(0.18, 1.8, { opacity: 0.9, speed: 9, scale: 4 });
    it.group = this.addObj(it, add(new THREE.Group(), it.outer, it.inner), false);
    it.outer.userData.ownGeo = it.inner.userData.ownGeo = true;
  }
  breathUpdate(it, dt) {
    const g = this.g, P = g.player, B = it.B, el = it.el, col = ELEMENTS[el].color;
    const head = P.rig.head.getWorldPosition(new THREE.Vector3()), d = new THREE.Vector3(g.aim3.x, g.aim3.y, g.aim3.z).normalize();
    const mouth = head.addScaledVector(d, 0.3).add(V.set(0, -0.05, 0));
    const on = it.t < it.dur, Lmax = 26;
    it.L = on ? Math.min(Lmax, it.L + dt * 80) : Math.max(0, it.L - dt * 60);
    const hit = this.march(mouth, d, Lmax), L = Math.min(it.L, hit.dist + 1.5);
    it.group.position.copy(mouth); it.group.quaternion.setFromUnitVectors(V.set(0, 0, 1), d);
    const flick = 1 + Math.sin(it.t * 40) * 0.04;
    it.outer.scale.set(flick, flick, Math.max(0.01, L)); it.inner.scale.set(1, 1, Math.max(0.01, L * 0.92));
    if (on) {
      P.castT = 0.35;
      g.circles.hold('breath', { roots: [el], at: mouth.clone().addScaledVector(d, 0.35), dir: d, size: 0.55, spin: 6, draw: 0.12, grow: 0.12 });
      // The torrent itself, and what it throws off.
      for (let i = 0; i < 12; i++) {
        const s = Math.random() * L, sp = 0.05 + s / Lmax * 0.18, x = mouth.x + d.x * s, y = mouth.y + d.y * s, z = mouth.z + d.z * s;
        const vx = d.x * 22 + (Math.random() - 0.5) * 22 * sp, vy = d.y * 22 + (Math.random() - 0.5) * 22 * sp, vz = d.z * 22 + (Math.random() - 0.5) * 22 * sp;
        this.P.emit(x, y, z, vx, vy, vz, B.parts[i % 3], B.size * (0.6 + s / Lmax), 0.3 + Math.random() * 0.2, el === 'water' || el === 'earth' ? -8 : 0, 1.5, B.size * 0.3);
      }
      if (B.smoke && Math.random() < (B.smokeP ?? 0.6)) { const s = L * (0.5 + Math.random() * 0.5); this.smoke.emit(mouth.x + d.x * s, mouth.y + d.y * s, mouth.z + d.z * s, d.x * 6, 1.5, d.z * 6, B.smoke, 1.4, 1.6, 2, 0.6, 1.2); }
      this.light.position.copy(mouth).addScaledVector(d, Math.min(L, 6)); this.light.color.set(col); this.light.intensity = 90;
      if ((it.tick += dt) > 0.12) {
        it.tick = 0;
        const reach = Math.atan(4.4 / Lmax) + 0.06;
        for (const e of g.enemies) {
          if (!e.alive) continue;
          V.set(e.pos.x - mouth.x, e.pos.y + e.height * 0.5 - mouth.y, e.pos.z - mouth.z); const dist = V.length();
          if (dist > L + e.radius || V.normalize().angleTo(d) > reach + e.radius / Math.max(1, dist)) continue;
          this.C.hit(e, { dmg: 8, els: [el], kb: el === 'water' ? 3 : el === 'wind' ? 6 : 1, slow: el === 'water' || el === 'wood' || el === 'ice' ? 0.4 : 0, src: mouth });
        }
        if (hit.dist < Lmax && L >= hit.dist) {
          this.W.blast(hit.pt, 1.7, el === 'water' || el === 'earth' ? 7 : 5, { metal: el === 'metal' });
          this.W.affect(hit.pt.x, hit.pt.z, 2.4, [el]);
        }
        for (const s of [0.45, 0.75]) { V.copy(mouth).addScaledVector(d, L * s); if (V.y - this.gy(V.x, V.z) < 2.5) this.W.affect(V.x, V.z, 1.6, [el]); }
      }
    } else g.circles.drop('breath');
    return on || it.L > 0;
  }

  // --- 3. Talisman Codex -------------------------------------------------------------------------------------------
  codexStart(it) {
    const B = bookParts(), cover = (sx) => { const pv = new THREE.Group(); const c = new THREE.Mesh(B.box, B.cover); c.scale.set(0.5, 0.035, 0.72); c.position.x = 0.25 * sx;
      const pg = new THREE.Mesh(B.box, B.pages); pg.scale.set(0.46, 0.05, 0.68); pg.position.set(0.24 * sx, 0.04, 0); const tr = new THREE.Mesh(B.box, B.gold); tr.scale.set(0.08, 0.04, 0.08); tr.position.set(0.46 * sx, 0.005, 0.32);
      pv.add(c, pg, tr); c.castShadow = true; return pv; };
    it.left = cover(-1); it.right = cover(1);
    const spine = new THREE.Mesh(B.box, B.cover); spine.scale.set(0.06, 0.08, 0.72);
    it.book = this.addObj(it, add(new THREE.Group(), it.left, it.right, spine), false);
    it.tals = []; it.launched = 0; it.N = 12; it.dur = 4.2;
    const C = this.g.circles;
    it.circle = C.spawn({ roots: it.roots, at: new THREE.Vector3(), dir: UP, size: 0.7, life: 2.4, draw: 0.3, grow: 0.3, spin: 2, fade: 0.5 });
    // Targets: the beasts nearest the aim, else points scattered round it.
    const T = this.g.targetClamped, foes = this.C.nearestN(T, 14, it.N);
    it.targets = Array.from({ length: it.N }, (_, i) => foes.length ? { e: foes[i % foes.length], off: new THREE.Vector3((Math.random() - 0.5) * 0.5, 0.6 + Math.random() * 0.8, (Math.random() - 0.5) * 0.5) }
      : (() => { const a = Math.random() * Math.PI * 2, r = 1 + Math.sqrt(Math.random()) * 6; return { at: new THREE.Vector3(T.x + Math.cos(a) * r, 0, T.z + Math.sin(a) * r) }; })());
  }
  codexUpdate(it, dt) {
    const g = this.g, P = g.player, a3 = g.aim3, fwd = V2.set(a3.x, 0, a3.z).normalize();
    // The book floats at your left shoulder, opening as it rises.
    const open = ease(clamp01(it.t / 0.4)) * (1 - clamp01((it.t - it.dur + 0.5) / 0.5));
    it.book.position.set(P.pos.x, P.pos.y, P.pos.z).add(V.set(fwd.z * 0.95, 1.75 + Math.sin(it.t * 3) * 0.06, -fwd.x * 0.95)).addScaledVector(fwd, 0.35);
    it.book.rotation.set(0, Math.atan2(fwd.x, fwd.z), 0); it.book.rotateX(-0.6);
    it.left.rotation.z = open * 1.25; it.right.rotation.z = -open * 1.25;
    it.book.scale.setScalar(Math.max(0.01, Math.min(1, it.t / 0.25)) * (it.t > it.dur - 0.3 ? Math.max(0.01, (it.dur - it.t) / 0.3) : 1));
    it.circle.at.copy(it.book.position).add(V.set(0, 0.45, 0));
    if (it.t < 1.6 && Math.random() < 0.5) this.P.emit(it.book.position.x, it.book.position.y + 0.3, it.book.position.z, (Math.random() - 0.5), 1.5, (Math.random() - 0.5), it.cols[Math.floor(Math.random() * it.cols.length)], 0.15, 0.6);
    // Talismans fly out one by one.
    while (it.launched < it.N && it.t > 0.35 + it.launched * 0.1) {
      const i = it.launched++, el = it.roots[i % it.roots.length];
      const mat = new THREE.MeshStandardMaterial({ map: talismanTexture(el), side: THREE.DoubleSide, roughness: 0.85, emissive: new THREE.Color(ELEMENTS[el].color), emissiveIntensity: 0 });
      const m = this.addObj(it, new THREE.Mesh(TAL_GEO, mat)); m.castShadow = true;
      const from = it.book.position.clone(), lift = new THREE.Vector3((Math.random() - 0.5) * 4, 3 + Math.random() * 2, (Math.random() - 0.5) * 4).addScaledVector(fwd, 2);
      it.tals.push({ m, mat, el, from, lift, t0: it.t, fly: 0.55 + Math.random() * 0.25, tg: it.targets[i], boom: 2.0 + i * 0.12, done: false });
    }
    for (const s of it.tals) {
      if (s.done) continue;
      const tg = s.tg, alive = tg.e && tg.e.alive;
      const end = alive ? new THREE.Vector3(tg.e.pos.x, tg.e.pos.y, tg.e.pos.z).add(tg.off) : tg.at ? new THREE.Vector3(tg.at.x, this.gy(tg.at.x, tg.at.z) + 0.06, tg.at.z) : s.m.position.clone().setY(this.gy(s.m.position.x, s.m.position.z) + 0.06);
      if (!alive && tg.e) { tg.at = end.clone(); tg.e = null; }
      const k = clamp01((it.t - s.t0) / s.fly);
      if (k < 1) {
        // A curve up and over, spinning as it flies.
        const a = s.from.clone().lerp(s.from.clone().add(s.lift), k), b = s.from.clone().add(s.lift).lerp(end, k);
        s.m.position.copy(a.lerp(b, k)); s.m.rotation.set(it.t * 9 + s.t0, it.t * 5, 0);
      } else {
        s.m.position.copy(end);
        if (alive) s.m.rotation.set(0, Math.atan2(P.pos.x - end.x, P.pos.z - end.z), Math.sin(it.t * 20 + s.t0) * 0.1);
        else s.m.rotation.set(-Math.PI / 2, 0, s.t0 * 7);
      }
      // Glowing as its time comes, then gone in a burst of its phase and a puff of ash.
      s.mat.emissiveIntensity = clamp01((it.t - (s.boom - 0.5)) / 0.5) * 2.5 * (0.8 + 0.2 * Math.sin(it.t * 40));
      if (it.t >= s.boom && k >= 1) {
        s.done = true; s.m.visible = false;
        const at = { x: s.m.position.x, z: s.m.position.z };
        this.C.explode({ pos: at, radius: 2.6, dmg: 34, els: [s.el], style: BLAST_STYLE[s.el], shake: 0.12 });
        this.P.burst(at, [0x3a3432, 0x4a4038], 6, 3, { y: s.m.position.y, abs: true, size: 0.5, life: 0.8 });
        this.light.position.copy(s.m.position); this.light.color.set(ELEMENTS[s.el].color); this.light.intensity = 160;
      }
    }
    return it.t < Math.max(it.dur, 2.0 + it.N * 0.12 + 0.6);
  }

  // --- 4. Heaven-Swallowing Gourd ----------------------------------------------------------------------------------
  gourdStart(it) {
    const G = gourdParts(), body = new THREE.Mesh(G.body, G.skin); body.castShadow = true;
    // A thin violet seam round its middle, a ring of dark teeth round the mouth, and nothing inside.
    const cord = new THREE.Mesh(new THREE.TorusGeometry(0.66, 0.018, 6, 48), G.cord); cord.rotation.x = Math.PI / 2; cord.position.y = 0.86; cord.userData.ownGeo = true;
    const tassel = new THREE.Group(); for (let i = 0; i < 14; i++) { const a = i / 14 * Math.PI * 2, t = new THREE.Mesh(new THREE.ConeGeometry(0.05, 0.22, 5), G.gold); t.position.set(Math.cos(a) * 0.43, 1.74, Math.sin(a) * 0.43); t.rotation.set(Math.sin(a) * 0.5, 0, -Math.cos(a) * 0.5); t.userData.ownGeo = true; tassel.add(t); }
    const lip = new THREE.Mesh(new THREE.TorusGeometry(0.46, 0.05, 8, 32), G.gold); lip.rotation.x = Math.PI / 2; lip.position.y = 1.8; lip.userData.ownGeo = true;
    const maw = new THREE.Mesh(new THREE.CircleGeometry(0.44, 32), new THREE.MeshBasicMaterial({ color: 0x000000 })); maw.rotation.x = -Math.PI / 2; maw.position.y = 1.72; maw.userData.ownGeo = true;
    const inner = new THREE.Group(); inner.add(body, cord, tassel, lip, maw); inner.position.y = -0.9;
    it.gourd = this.addObj(it, add(new THREE.Group(), inner), false); maw.userData.own = true;
    it.inside = []; it.flying = []; it.SUCK = 2.3; it.SPIT = 1.1; it.tick = 0; it.spat = 0;
  }
  gourdUpdate(it, dt) {
    const g = this.g, P = g.player, W = this.W, a3 = g.aim3, d = new THREE.Vector3(a3.x, a3.y, a3.z).normalize(), fwd = new THREE.Vector3(a3.x, 0, a3.z).normalize();
    const grow = ease(clamp01(it.t / 0.35)), out = it.t > it.SUCK + it.SPIT ? clamp01((it.t - it.SUCK - it.SPIT) / 0.4) : 0;
    // It hangs off your left shoulder, clear of the sight line (the camera looks over the right).
    it.gourd.position.set(P.pos.x, P.pos.y + 2.9 + Math.sin(it.t * 4) * 0.08, P.pos.z).addScaledVector(fwd, 0.6).add(V.set(fwd.z * 1.9, 0, -fwd.x * 1.9));
    it.gourd.scale.setScalar(Math.max(0.01, grow * (1 - out)) * 1.15);
    // Mouth towards the aim, tipped up a little while it drinks, levelled when it spits.
    const spit = it.t >= it.SUCK, look = d.clone().add(V.set(0, spit ? 0.05 : 0.35, 0)).normalize();
    it.gourd.quaternion.setFromUnitVectors(UP, look);
    const mouth = it.gourd.position.clone().addScaledVector(look, 1.04);
    if (!spit) {
      // Draw in: pieces before the mouth come loose and spiral in, shrinking into it; beasts are dragged towards it.
      const zone = mouth.clone().addScaledVector(fwd, 7);
      for (const p of W.piecesNear(zone.x, zone.z, 16)) {
        if (it.inside.length + it.flying.length >= 160) break;
        if (p.state === 'carried' || p.state === 'mend') continue;
        V.subVectors(p.pos, zone); const dist = Math.hypot(V.x, V.z);
        if (dist > 16 || Math.random() > dt * 7 * (1.2 - dist / 16) * it.t / it.SUCK) continue;
        if (W.carry(p)) it.flying.push({ p, s0: p.size.clone(), spin: new THREE.Vector3(Math.random() - 0.5, Math.random() - 0.5, Math.random() - 0.5).normalize() });
      }
      this.G.enemyPull(zone, 16, 10, dt);
      if ((it.tick += dt) > 0.3) { it.tick = 0; this.G.hitArea(mouth, 3.5, { dmg: 10, els: it.roots.slice(0, 1) }, 0.3); }
      for (let i = 0; i < 6; i++) { V.randomDirection().multiplyScalar(3 + Math.random() * 7).addScaledVector(d, 4).add(mouth); V2.subVectors(mouth, V).multiplyScalar(2.2); this.P.emit(V.x, V.y, V.z, V2.x, V2.y, V2.z, it.cols[i % it.cols.length], 0.14, 0.42, 0, 0, 0.05); }
      if (Math.random() < 0.5) { V.randomDirection().multiplyScalar(6).add(mouth); V.y = this.gy(V.x, V.z) + 0.4; V2.subVectors(mouth, V).multiplyScalar(0.8); this.smoke.emit(V.x, V.y, V.z, V2.x, V2.y, V2.z, 0x8f826c, 1.2, 1.2, 0.4, 0, 0.3); }
      g.circles.hold('gourd', { roots: it.roots, at: mouth.clone().addScaledVector(look, 0.4), dir: look, size: 1.1, spin: -5, draw: 0.2, grow: 0.2 });
    } else g.circles.drop('gourd', { swell: 0.6 });
    for (let i = it.flying.length - 1; i >= 0; i--) {
      const f = it.flying[i], p = f.p;
      V.subVectors(mouth, p.pos); const dist = V.length() || 1;
      const sp = Math.min(32, 5 + 60 / (dist + 1)) * dt;
      V.multiplyScalar(Math.min(1, sp / dist)); V2.crossVectors(UP, V).multiplyScalar(0.6 * Math.min(1, dist / 6));
      p.pos.add(V).add(V2);
      if (dist < 2) p.size.multiplyScalar(Math.exp(-dt * 9));
      Q.setFromAxisAngle(f.spin, dt * 8); p.quat.premultiply(Q); W.writePiece(p);
      if (p.size.x < f.s0.x * 0.06 || dist < 0.4) { p.size.copy(f.s0).multiplyScalar(0.01); p.pos.copy(mouth); W.writePiece(p); it.inside.push(f); it.flying.splice(i, 1); }
    }
    for (const f of it.inside) { f.p.pos.copy(mouth); W.writePiece(f.p); }
    if (spit) {
      // Spit it all back out, piece by piece, full size, where you aim.
      if (!it.spitStart) { it.spitStart = true; it.inside.push(...it.flying); it.flying = []; it.n = it.inside.length; g.shake(0.4); }
      const want = Math.ceil(clamp01((it.t - it.SUCK) / (it.SPIT * 0.75)) * it.n);
      while (it.spat < want && it.inside.length) {
        const f = it.inside.shift(); it.spat++;
        f.p.size.copy(f.s0); f.p.pos.copy(mouth).addScaledVector(d, 0.8 + Math.random()); W.updateBB(f.p);
        W.drop(f.p, d.clone().multiplyScalar(36 + Math.random() * 10).add(V.set((Math.random() - 0.5) * 6, 2 + Math.random() * 4, (Math.random() - 0.5) * 6)), 4);
        this.P.emit(mouth.x, mouth.y, mouth.z, d.x * 20, d.y * 20, d.z * 20, 0xffffff, 0.5, 0.25);
      }
      if (!it.boomed && it.t > it.SUCK + it.SPIT * 0.8) {
        it.boomed = true; const T = g.targetClamped;
        this.C.explode({ pos: { x: T.x, z: T.z }, radius: 3 + Math.min(4, it.n * 0.03), dmg: 30 + Math.min(120, it.n * 0.9), els: it.roots, colors: it.roots, style: 'small', shake: 0.4 });
      }
    }
    it.onEnd = () => { for (const f of [...it.inside, ...it.flying]) { f.p.size.copy(f.s0); W.updateBB(f.p); W.drop(f.p, new THREE.Vector3(0, -1, 0), 1); } it.inside = []; it.flying = []; g.circles.drop('gourd'); };
    return out < 1;
  }

  // --- 5. Heavenly Tribulation -------------------------------------------------------------------------------------
  tribulationStart(it) {
    const g = this.g, P = g.player, T = g.targetClamped, C = g.circles;
    let x = T.x, z = T.z; const dx = x - P.pos.x, dz = z - P.pos.z, d = Math.hypot(dx, dz);
    if (d < 16) { const ux = d > 0.5 ? dx / d : P.aim.x, uz = d > 0.5 ? dz / d : P.aim.z; x = P.pos.x + ux * 16; z = P.pos.z + uz * 16; }
    const c = it.c = new THREE.Vector3(x, this.gy(x, z), z); it.R = 13; it.H = 24; it.bolts = 0;
    for (const [i, [h, s]] of [[20, 15], [22.5, 10.5], [25, 6.5]].entries()) {
      const k = C.spawn({ roots: [it.roots[i % it.roots.length]], at: new THREE.Vector3(x, c.y + h, z), dir: UP, size: s, life: 5.3 - i * 0.35, draw: 0.7, grow: 0.6, spin: i % 2 ? -0.5 : 0.5, fade: 0.6, swell: 0.3, bright: 2 });
      k.delay = i * 0.35; k.group.visible = false;
    }
    C.spawn({ roots: it.roots, flat: true, at: c, size: 14, life: 5.4, draw: 1.0, grow: 0.8, spin: 0.25, fade: 1.0, bright: 1.8 });
    it.onEnd = () => g.dim(it, 1);
  }
  tribulationUpdate(it, dt) {
    const g = this.g, c = it.c, R = it.R, H = it.H, GATHER = 2.4, GAP = 0.3, FINAL = GATHER + 9 * GAP + 0.4;
    const dark = clamp01(it.t / 1.2) * (1 - clamp01((it.t - FINAL - 0.6) / 1.2));
    g.dim(it, 1 - 0.65 * dark, 1 - 0.5 * dark);
    // The storm: dark cloud wheeling over the circles, lit from within.
    if (it.t < FINAL + 0.5) for (let i = 0; i < 6; i++) {
      const a = Math.random() * Math.PI * 2, r = Math.sqrt(Math.random()) * 17;
      this.smoke.emit(c.x + Math.cos(a) * r, c.y + H + 1 + Math.random() * 4, c.z + Math.sin(a) * r, -Math.sin(a) * 4, (Math.random() - 0.5), Math.cos(a) * 4, Math.random() < 0.5 ? 0x2a2c36 : 0x3a3a48, 5 + Math.random() * 4, 3 + Math.random() * 1.5, 2, 0, 0.4);
    }
    if (it.t < GATHER && Math.random() < dt * 6) { this.light.position.set(c.x + (Math.random() - 0.5) * 20, c.y + H + 3, c.z + (Math.random() - 0.5) * 20); this.light.color.set(0xb8a8ff); this.light.intensity = 500 + Math.random() * 600; }
    if (it.t < GATHER) g.shake(dt * 0.6);
    // Nine bolts.
    while (it.bolts < 9 && it.t >= GATHER + it.bolts * GAP) {
      const i = it.bolts++, foes = this.C.enemiesIn(c, R + 3);
      let x, z;
      if (foes.length) { const e = foes[i % foes.length]; x = e.pos.x; z = e.pos.z; }
      else { const a = Math.random() * Math.PI * 2, r = Math.sqrt(Math.random()) * R * 0.8; x = c.x + Math.cos(a) * r; z = c.z + Math.sin(a) * r; }
      const gy = this.gy(x, z), to = new THREE.Vector3(x, gy, z), from = new THREE.Vector3(x + (Math.random() - 0.5) * 6, c.y + H, z + (Math.random() - 0.5) * 6);
      const el = it.roots[i % it.roots.length];
      this.bolt(from, to, 0xa890ff, 0.45, 0.32);
      this.strikeGround(to, 2.8, 22, 0xc8b8ff); this.W.crater(x, z, 1.6, 0.7); this.W.affect(x, z, 2, [el]);
      this.G.hitArea(to, 3.4, { dmg: 75, els: [el], stun: 0.5 }, 0.3);
      this.P.burst({ x, z }, [0xffffff, 0xc8b8ff, ELEMENTS[el].color], 30, 9, { size: 0.2, life: 0.5, up: 0.9 });
      this.light.position.set(x, gy + 4, z); this.light.color.set(0xd8d0ff); this.light.intensity = 1100;
      g.shake(0.35); g.ui.flash(0xe8e4ff, 0.06);
    }
    // The last and greatest: a pillar of light.
    if (it.t >= FINAL && !it.pillar) {
      it.pillar = true;
      const core = new THREE.Mesh(CYL, new THREE.MeshBasicMaterial({ color: new THREE.Color(2.6, 2.5, 3.2), transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }));
      const glow = new THREE.Mesh(CYL, new THREE.MeshBasicMaterial({ color: hdr(0xa890ff, 1.4), transparent: true, opacity: 0.3, depthWrite: false, blending: THREE.AdditiveBlending }));
      const grp = add(new THREE.Group(), core, glow); grp.position.set(c.x, c.y + H / 2, c.z);
      this.fx.add(grp, 1.1, (q) => { const w = q < 0.1 ? q / 0.1 : 1 - (q - 0.1) / 0.9 * 0.85; core.scale.set(2.4 * w, H, 2.4 * w); glow.scale.set(5 * w, H, 5 * w); core.material.opacity = 1 - q * q; glow.material.opacity = 0.3 * (1 - q); }, { dispose: true });
      this.W.blast(new THREE.Vector3(c.x, c.y + 1, c.z), 10, 42); this.W.crater(c.x, c.z, 5.5, 3.2); this.W.affect(c.x, c.z, 8, it.roots);
      this.G.hitArea(c, 9.5, { dmg: 240, els: it.roots, stun: 1, kb: 8 }, 0.4);
      this.G.dome(c, 0xb8a8ff, 11, 0.8, 1.0); this.G.dust(c.x, c.z, 12, 55, 0x8a7d6a, 4, 5); this.G.rocks(c, 18, 14);
      this.fx.shockwave(c, 0xc8b8ff, 18, 0.9);
      g.shake(2); g.ui.flash(0xf0ecff, 0.14);
      it.tP = it.t;
    }
    if (it.pillar) { const s = it.t - it.tP; this.light.position.set(c.x, c.y + 8, c.z); this.light.color.set(0xd8d0ff); this.light.intensity = Math.max(this.light.intensity, 1300 * Math.exp(-s * 3)); }
    return it.t < FINAL + 2;
  }

  // --- 6. Cave-Heaven Unfolding ------------------------------------------------------------------------------------
  // 7: a dozen doubles, each sent at a beast (or out across the field if there are too few), three blows each.
  armyStart(it) {
    const sfx = this.g.schoolfx, p = this.g.player.pos, targets = this.C.nearestN({ x: p.x, z: p.z }, 30, 12), n = 12;
    sfx?.sign('ninja', 'Shadow Doubles', { els: it.roots, big: 1.2 });
    for (let i = 0; i < n; i++) {
      const a = i / n * Math.PI * 2, from = new THREE.Vector3(p.x + Math.cos(a) * 2.2, p.y, p.z + Math.sin(a) * 2.2), e = targets.length ? targets[i % targets.length] : null;
      const to = e ? new THREE.Vector3(e.pos.x + Math.cos(a) * 0.9, 0, e.pos.z + Math.sin(a) * 0.9) : new THREE.Vector3(p.x + Math.cos(a) * 9, 0, p.z + Math.sin(a) * 9);
      to.y = this.gy(to.x, to.z); from.y = this.gy(from.x, from.z);
      this.C.api.after(i * 0.04, () => sfx?.runAndStrike(from, to, 1.25, {}));
      for (let k = 0; k < 3; k++) this.C.api.after(i * 0.04 + 0.35 + k * 0.18, api => api.explode({ pos: { x: to.x, z: to.z }, radius: 1.8, dmg: 16, kb: k === 2 ? 7 : 1, els: [it.roots[(i + k) % it.roots.length]], style: 'quiet' }));
    }
    this.g.shake(0.25);
  }
  armyUpdate(it) { return it.t < 2; }

  realmStart(it) {
    const g = this.g, P = g.player, c = it.c = new THREE.Vector3(P.pos.x, this.gy(P.pos.x, P.pos.z), P.pos.z);
    it.R = 18; it.dur = 10; it.tick = 0.4;
    const A = it.cols[0], B = it.cols[1] ?? it.cols[0];
    it.dome = this.addObj(it, new THREE.Mesh(new THREE.SphereGeometry(1, 64, 32, 0, Math.PI * 2, 0, Math.PI / 2), realmMaterial(A, B)));
    it.dome.userData.ownGeo = true; it.dome.position.copy(c); it.dome.renderOrder = 4; it.dome.scale.setScalar(0.01);
    it.ring = g.circles.spawn({ roots: it.roots, flat: true, at: c, size: it.R, life: it.dur, draw: 0.6, grow: 0.5, spin: 0.2, fade: 0.8, bright: 1.3, alpha: 0.7 });
    g.circles.spawn({ roots: it.roots, at: new THREE.Vector3(c.x, c.y + it.R * 0.98, c.z), dir: UP, size: 4, life: it.dur, draw: 0.8, grow: 0.6, spin: -0.4, fade: 0.8, bright: 2.2 });
    this.W.affect(c.x, c.z, it.R * 0.9, it.roots);
    g.shake(0.8); g.ui.flash(new THREE.Color(A).getHex(), 0.12);
    it.onEnd = () => g.dim(it, 1);
  }
  realmUpdate(it, dt) {
    const g = this.g, c = it.c, R = it.R, P = g.player;
    const close = ease(clamp01(it.t / 0.8)), open = it.t > it.dur ? clamp01((it.t - it.dur) / 0.7) : 0;
    it.dome.scale.setScalar(Math.max(0.01, R * close * (1 + open * 0.08)));
    it.dome.material.uniforms.uTime.value = it.t; it.dome.material.uniforms.uO.value = close * (1 - open);
    g.dim(it, 1 - 0.7 * close * (1 - open), 1 - 0.55 * close * (1 - open));
    if (it.t < it.dur) {
      const inside = e => Math.hypot(e.pos.x - c.x, e.pos.z - c.z) < R;
      // Inside your world: beasts slow, you recover.
      for (const e of g.enemies) if (e.alive && inside(e)) { e.slowAmt = Math.max(e.slowT > 0 ? e.slowAmt : 0, 0.5); e.slowT = Math.max(e.slowT, 0.3); }
      if (Math.hypot(P.pos.x - c.x, P.pos.z - c.z) < R) { P.qi = Math.min(P.maxQi, P.qi + 8 * dt); g.healPlayer(3 * dt, true); }
      // Every second, each beast inside is struck: marked with all your phases at once.
      if (it.t > 0.8 && (it.tick -= dt) <= 0) {
        it.tick = 1;
        for (const e of g.enemies) if (e.alive && inside(e)) {
          const col = it.cols[Math.floor(Math.random() * it.cols.length)];
          this.fx.pillar(e.pos, col, 9, 0.22, 0.3);
          this.P.burst(e.pos, it.cols, 12, 5, { size: 0.3, life: 0.4 });
          this.C.hit(e, { dmg: 28, els: it.roots, slow: 0.5, big: true });
        }
      }
      // The world's weather: embers, bubbles, petals, glints or floating grit.
      for (let i = 0; i < 6; i++) {
        const el = it.roots[i % it.roots.length], a = Math.random() * Math.PI * 2, r = Math.sqrt(Math.random()) * R * 0.95, x = c.x + Math.cos(a) * r, z = c.z + Math.sin(a) * r;
        const y = this.gy(x, z) + Math.random() * R * 0.5 * (1 - r / R) + 0.3;
        if (el === 'fire') this.P.emit(x, y, z, 0, 1.5 + Math.random(), 0, Math.random() < 0.5 ? 0xff8a20 : 0xffc040, 0.14, 1.6, 0, 0.3);
        else if (el === 'water') this.P.emit(x, y, z, 0, 0.8, 0, 0xbfe8ff, 0.3, 1.8, 0, 0.5, 0.1);
        else if (el === 'wood') this.P.emit(x, y + 3, z, Math.sin(it.t + i), -0.8, Math.cos(it.t + i), Math.random() < 0.5 ? 0xffb8d0 : 0x9aff8a, 0.32, 2.2, 0, 0.2, 0.2);
        else if (el === 'metal') this.P.emit(x, y + 1, z, 0, 0, 0, 0xfff4c0, 0.12, 0.5);
        else this.P.emit(x, y, z, 0, 0.5, 0, 0xd8a157, 0.35, 2, 0, 0.5, 0.2);
      }
    }
    if (open > 0 && !it.broke) {
      it.broke = true;
      for (let i = 0; i < 160; i++) { V.randomDirection(); V.y = Math.abs(V.y); V.multiplyScalar(R).add(c); this.P.emit(V.x, V.y, V.z, (V.x - c.x) * 0.3, 1, (V.z - c.z) * 0.3, it.cols[i % it.cols.length], 0.5, 0.8, -4, 1); }
      this.fx.shockwave(c, it.cols[0], R * 1.2, 0.8); g.shake(0.5);
    }
    return open < 1;
  }
}
