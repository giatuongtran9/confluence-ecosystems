// Combat: the primitives that kits call through `api`, hit resolution, element marks and the ten reactions.
import * as THREE from 'three';
import { ELEMENTS, reactionOf } from './elements.js';
import { GEO, glowMat, solidMat, hdr, tendrilGeometry, projectileMesh, strikeMesh, formationTexture, taijiTexture, softTexture, spiralTexture, groundDecal, spinTexture, KIND, matterMat, dustOf } from './vfx.js';
import { markDuration, ARENA_RADIUS, createPlayer } from './actors.js';
import { applyStatus, clearStatus, takenMul, dealtMul, has } from './status.js';

const elColor = (els, fallback = 0xffffff) => (els && els.length ? ELEMENTS[els[0]].color : fallback);
const lerpHex = (a, b, k) => new THREE.Color(a).lerp(new THREE.Color(b), k).getHex();
const v2 = (x, z) => ({ x, z });
const norm = d => { const l = Math.hypot(d.x, d.z) || 1; return { x: d.x / l, z: d.z / l }; };
const V3 = THREE.Vector3;
const rnd = (a, b) => a + Math.random() * (b - a);
// End a dash, letting go of the flame trail it may be dragging.
export const endDash = pl => { const d = pl.dash; if (d?.anchor) { d.ribs.forEach(r => { r.stop = true; }); d.anchor.removeFromParent(); } pl.dash = null; };
// A standing wall of water: deep green-blue at the foot, clearing towards the top, with a broken line of foam along
// the crest and streaks of white where it churns. Drawn with ordinary blending so it reads as water, not light.
function waterWallMat() {
  return new THREE.ShaderMaterial({
    uniforms: { uO: { value: 1 }, uT: { value: 0 } },
    vertexShader: `varying vec2 vUv; varying float vF; void main(){ vUv = uv; vec4 mv = modelViewMatrix*vec4(position,1.);
      vec3 n = normalize(normalMatrix*normal); vF = 1.-abs(dot(n, normalize(-mv.xyz))); gl_Position = projectionMatrix*mv; }`,
    fragmentShader: `uniform float uO, uT; varying vec2 vUv; varying float vF;
      float h(float x){ return fract(sin(x*127.1)*43758.5); }
      float n1(float x){ float i=floor(x), f=fract(x); return mix(h(i),h(i+1.),f*f*(3.-2.*f)); }
      void main(){
        float u = vUv.x*90., y = vUv.y;
        float crest = 0.78 + 0.16*n1(u*1.3 + uT*3.);                 // ragged top edge
        if (y > crest) discard;
        float foam = smoothstep(crest-0.22, crest-0.02, y) * (0.55 + 0.45*n1(u*4. - uT*6.));
        float streak = smoothstep(0.6, 1., n1(u*2.7 + y*3. - uT*4.)) * smoothstep(0.15, 0.6, y);
        vec3 deep = vec3(0.05, 0.16, 0.19), shallow = vec3(0.16, 0.36, 0.40), white = vec3(0.78, 0.86, 0.88);
        vec3 c = mix(deep, shallow, y + 0.3*vF);
        c = mix(c, white, clamp(foam + streak*0.5, 0., 1.));
        float a = (0.42 + 0.3*foam + 0.2*vF) * smoothstep(0., 0.18, y) * uO;
        gl_FragColor = vec4(c, a);
        #include <colorspace_fragment>
      }`,
    transparent: true, depthWrite: false, side: THREE.DoubleSide,
  });
}
const FLAME = () => (Math.random() < 0.4 ? 0xffb040 : Math.random() < 0.6 ? 0xff6a2b : 0xff4a18);
// Things that fly as themselves (steel, stone, water, ice, wood, paper): they leave no trail of light behind them.
// The streak each kind of shot leaves through the air (Ribbons in vfx.js): light for fire, lightning and qi, matter for
// spray, dust and the air a blade cuts. A function of the shot's colour; sizes are for a shot of size 1.
const warm = c => { const k = new THREE.Color(c); return k.r > k.g * 1.2; };
const AIR = { color: 0xdfe8f0, width: 0.09, length: 5, glow: true, k: 0.32, opacity: 0.5 };
const TRAILS = {
  fireball: c => [{ color: 0xff6a1c, width: 0.42, length: 5, glow: true, k: 1.15, opacity: 0.7, rise: 0.8 }, { color: 0x2a2420, width: 0.55, length: 7.5, opacity: 0.32, rise: 1.3, taper: 0.2, fade: 0.8 }],
  ember: c => [{ color: 0xff7a2a, width: 0.14, length: 2.6, glow: true, k: 1.2, opacity: 0.8, rise: 0.5 }],
  lava: c => [{ color: 0xff5a14, width: 0.3, length: 3, glow: true, k: 1.0, opacity: 0.6 }, { color: 0x302824, width: 0.45, length: 5, opacity: 0.35, rise: 1, taper: 0.3, fade: 0.8 }],
  moltenSword: c => [{ color: 0xff6a20, width: 0.1, length: 3.5, glow: true, k: 1.1, opacity: 0.7 }, { color: 0x3a3430, width: 0.22, length: 4, opacity: 0.3, rise: 0.8, fade: 0.7 }],
  droplet: c => [{ color: 0xeaf6ff, width: 0.24, length: 4.5, opacity: 0.7, fade: 0.25 }, { color: 0x9fd0ee, width: 0.08, length: 3.5, glow: true, k: 0.5, opacity: 0.6 }, { color: 0xf0f6fa, width: 0.5, length: 2.6, opacity: 0.16, taper: 0.3, fade: 0.5 }],
  waterShark: c => [{ color: 0xcfe6f4, width: 0.6, length: 6, opacity: 0.4, taper: 0.5, fade: 0.5 }],
  sword: c => [AIR, { color: c, width: 0.12, length: 7, glow: true, k: 1.3, opacity: 0.95 }, { color: c, width: 0.32, length: 3, glow: true, k: 0.45, opacity: 0.35 }],
  leafBlade: c => [AIR, { color: 0x9ae07a, width: 0.05, length: 3, glow: true, k: 0.7, opacity: 0.5, wobble: 0.08 }],
  kunai: c => [AIR], shard: c => [AIR, { color: c, width: 0.04, length: 3, glow: true, k: 0.7, opacity: 0.45 }],
  shuriken: c => [{ ...AIR, width: 0.12, length: 3 }], giantShuriken: c => [{ ...AIR, width: 0.5, length: 6, opacity: 0.3 }],
  icicle: c => [{ color: 0xcfeaff, width: 0.08, length: 4, glow: true, k: 0.65, opacity: 0.55 }, { color: 0xe6f2f8, width: 0.3, length: 2.5, opacity: 0.18, fade: 0.6 }],
  iceSword: c => [{ color: 0xcfeaff, width: 0.06, length: 4, glow: true, k: 0.65, opacity: 0.55 }],
  leaf: c => { const w = warm(c); return [{ color: w ? 0xff8a30 : 0x8ae070, width: 0.14, length: 4.5, glow: true, k: 1.05, opacity: 0.8, wobble: 0.16 }, { color: w ? 0xc8401a : 0x5ab84a, width: 0.3, length: 2.5, glow: true, k: 0.4, opacity: 0.35, wobble: 0.1 }]; },
  seed: c => [{ color: 0x9ae080, width: 0.1, length: 2.6, glow: true, k: 0.8, opacity: 0.6, wobble: 0.1 }],
  thorn: c => [{ color: 0x6a5a3a, width: 0.08, length: 3, opacity: 0.4 }],
  rock: c => [{ color: 0x8a7a62, width: 0.42, length: 3.5, opacity: 0.32, rise: 0.4, taper: 0.4, fade: 0.7 }],
  windBlade: c => [{ color: 0xe8f4f0, width: 0.55, length: 3.5, opacity: 0.2, taper: 0.4 }],
  windStar: c => [{ color: 0xe8f4f0, width: 0.3, length: 3.5, opacity: 0.25 }],
  hound: c => [{ color: 0x120a1c, width: 0.4, length: 3, opacity: 0.5, rise: 0.3, fade: 0.6 }],
  beastOrb: c => [{ color: 0x0a0610, width: 0.8, length: 4, opacity: 0.45, fade: 0.6 }],
  ballLightning: c => [{ color: 0xc8b8ff, width: 0.16, length: 4, glow: true, k: 1.3, opacity: 0.75, wobble: 0.12 }],
  chaos: c => [{ color: 0xb8a0ff, width: 0.35, length: 4.5, glow: true, k: 1.0, opacity: 0.6, wobble: 0.1 }],
  orb: c => [{ color: c, width: 0.22, length: 4, glow: true, k: 1.0, opacity: 0.65 }],
};
TRAILS.default = TRAILS.orb;
// Small shots are drawn bolder than life so they read across the valley: half again as big, with a soft glow of their
// element round them (not for stones, tools and beasts, which are seen by their shape) and a heavier trail.
const HALO = { fireball: 0xff7a2a, ember: 0xff7a2a, moltenSword: 0xff7a2a, droplet: 0x8fd0ff, leaf: 0x7ae070, leafBlade: 0x9ae07a, seed: 0x8ae070, thorn: 0x9ac060,
  icicle: 0xa8dcff, iceSword: 0xa8dcff, ballLightning: 0xb8a8ff, windBlade: 0xd8f4ec, windStar: 0xd8f4ec };
const NO_HALO = new Set(['fireball', 'droplet', 'waterShark', 'rock', 'lava', 'clayBird', 'kunai', 'shuriken', 'giantShuriken', 'hound', 'beastOrb']);
const ghostMats = new Map();
function ghostMat(c) { if (!ghostMats.has(c)) ghostMats.set(c, new THREE.MeshBasicMaterial({ color: hdr(new THREE.Color(c).lerp(new THREE.Color(0xffffff), 0.6).getHex(), 0.9), transparent: true, opacity: 0.3, depthWrite: false, blending: THREE.AdditiveBlending })); return ghostMats.get(c); }
const haloMats = new Map(); let haloTex = null;
// A glow with no edge: brightest at the heart and falling smoothly away to nothing.
function haloTexture() {
  if (haloTex) return haloTex;
  const S = 128, c = document.createElement('canvas'); c.width = c.height = S; const g = c.getContext('2d'), R = S / 2, grad = g.createRadialGradient(R, R, 0, R, R, R);
  for (let i = 0; i <= 10; i++) { const t = i / 10; grad.addColorStop(t, `rgba(255,255,255,${(Math.exp(-t * t * 5.5) * (1 - t)).toFixed(3)})`); }
  g.fillStyle = grad; g.fillRect(0, 0, S, S); haloTex = new THREE.CanvasTexture(c); haloTex.colorSpace = THREE.SRGBColorSpace; return haloTex;
}
function haloMat(c) {
  if (!haloMats.has(c)) haloMats.set(c, new THREE.SpriteMaterial({ map: haloTexture(), color: hdr(c, 1.0), transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, opacity: 0.6 }));
  return haloMats.get(c);
}
const PHYSICAL = new Set(['sword', 'iceSword', 'shard', 'leaf', 'leafBlade', 'thorn', 'icicle', 'shuriken', 'giantShuriken', 'kunai', 'clayBird', 'waterShark', 'rock', 'windStar', 'windBlade', 'beastOrb', 'hound']);
// A field laid on the ground is drawn as the ground it makes: scorched, soaked, churned to mud, mossy, frosted.
// tex: the mark it leaves; color: what that mark darkens or pales the ground to; peak: how strongly.
const GROUND = {
  fire: { tex: 'scorch', color: 0x000000, peak: 0.55 }, lava: { tex: 'scorch', color: 0x000000, peak: 0.8, glow: 0xff5a1a }, steam: { tex: 'soft', color: 0x161210, peak: 0.3 },
  rain: { tex: 'soft', color: 0x14110e, peak: 0.45 }, swamp: { tex: 'soft', color: 0x2a2014, peak: 0.8 }, mud: { tex: 'soft', color: 0x3a2a18, peak: 0.85 },
  whirlpool: { tex: 'spiral', color: 0x1e3a48, peak: 0.6 }, leafStorm: { tex: 'spiral', color: 0x4a4a36, peak: 0.25 },
  vines: { tex: 'soft', color: 0x18240c, peak: 0.6 }, grove: { tex: 'soft', color: 0x18240c, peak: 0.6 },
  // A plain field of an element: what that element does to the ground.
  metal: { tex: 'soft', color: 0x24221e, peak: 0.3 }, wood: { tex: 'soft', color: 0x18240c, peak: 0.5 }, water: { tex: 'soft', color: 0x14110e, peak: 0.45 },
  earth: { tex: 'soft', color: 0x3a2c1e, peak: 0.65 }, ice: { tex: 'frost', color: 0xeef8ff, peak: 0.8 }, thunder: { tex: 'scorch', color: 0x000000, peak: 0.3 }, wind: { tex: 'soft', color: 0x000000, peak: 0 },
};
let ACID;

export class Combat {
  constructor(game) {
    this.g = game; this.scene = game.scene; this.pfx = game.particles; this.fx = game.transients; this.W = game.world;
    this.gy = (x, z) => this.W.floorAt(x, z);
    this.reset();
    const self = this, g = game;
    // The interface kits use. Position, aim and target are read live, so delayed callbacks see the current state.
    this.api = {
      get pos() { return v2(g.player.pos.x, g.player.pos.z); },
      get dir() { return { ...g.aim3 }; }, // 3D aim; x and z are its horizontal part
      get target() { return { ...g.targetClamped }; },
      get potency() { return g.passive.potency; },
      projectile: o => self.projectile(o), explode: o => self.explode(o), zone: o => self.zone(o), wave: o => self.wave(o),
      strike: o => self.strike(o), line: o => self.line(o), dash: o => self.dash(o), shield: o => self.shield(o),
      orbiters: o => self.orbiters(o), summon: o => self.summon(o), blink: o => self.blink(o), after: (t, fn) => self.timers.push({ t, fn }), great: o => g.great.cast(o),
      heal: n => g.healPlayer(n), nearest: (p, r) => self.nearestN(p, r, 1)[0] || null, nearestN: (p, r, n) => self.nearestN(p, r, n),
      flash: (c, k) => g.ui.flash(c, k), shake: k => g.shake(k), vfx: (kind, o) => g.schoolfx?.play(kind, o),
      buff: o => self.buff(o), debuff: o => self.debuff(o),
    };
  }
  reset() {
    for (const list of ['projectiles', 'zones', 'waves', 'strikes', 'summons', 'orbitGroups', 'hostile']) for (const it of this[list] || []) this.dropMesh(it);
    this.projectiles = []; this.zones = []; this.waves = []; this.strikes = []; this.summons = []; this.orbitGroups = []; this.timers = []; this.hostile = [];
  }
  // Remove an effect's meshes; materials made for this one effect (ownMat) are disposed, shared ones are kept.
  dropMesh(it) {
    for (const m of [it.mesh, it.tele, it.extra, it.items?.map(x => x.mesh)].flat()) if (m) this.scene.remove(m);
    for (const m of [it.ownMat, it.tele?.material].flat()) if (m?.dispose) { m.map?.userData?.own && m.map.dispose(); m.dispose(); }
    for (const m of [it.mesh, it.tele]) if (m?.userData?.conform) m.geometry.dispose();
  }

  // A buff on you: { kind | kinds: [...], duration, amount }. Lasts longer with potency.
  buff(o) {
    const g = this.g, pot = g.passive.potency;
    for (const k of [].concat(o.kinds || o.kind)) applyStatus(g, g.player, k, (o.duration || 6) * Math.max(1, pot), o.amount);
  }
  // A debuff on beasts: { kind | kinds, duration, amount } and who it falls on: `target` (one beast), `nearest: n`
  // within `range` of `pos`, a cone `{ cone: arc, range, dir }` from you, or everything within `radius` of `pos`.
  debuff(o) {
    const g = this.g, pot = g.passive.potency, at = o.pos || this.api.target, kinds = [].concat(o.kinds || o.kind);
    let list;
    if (o.target) list = [o.target];
    else if (o.nearest) list = this.nearestN(at, o.range || 16, o.nearest);
    else if (o.cone) {
      const p = g.player.pos, d = norm(o.dir || g.player.aim), cos = Math.cos(o.cone * Math.PI / 360);
      list = this.enemiesIn(p, o.range || 12).filter(e => { const dx = e.pos.x - p.x, dz = e.pos.z - p.z, l = Math.hypot(dx, dz) || 1; return (dx * d.x + dz * d.z) / l >= cos || l < 1.2; });
    } else list = this.enemiesIn(at, o.radius || 4);
    for (const e of list) for (const k of kinds) applyStatus(g, e, k, (o.duration || 3) * pot, o.amount);
    return list;
  }
  nearestN(p, range, n, exclude) {
    const out = [];
    for (const e of this.g.enemies) { if (!e.alive || exclude?.has(e)) continue; const d = Math.hypot(e.pos.x - p.x, e.pos.z - p.z); if (d <= range) out.push([d, e]); }
    return out.sort((a, b) => a[0] - b[0]).slice(0, n).map(x => x[1]);
  }
  enemiesIn(p, r) { return this.g.enemies.filter(e => e.alive && Math.hypot(e.pos.x - p.x, e.pos.z - p.z) <= r + e.radius); }

  // ---------------------------------------------------------------------------------------------------------------
  // Hits
  // ---------------------------------------------------------------------------------------------------------------
  hit(e, h) {
    if (!e.alive) return;
    const P = this.g.passive, pot = P.potency;
    let dmg = (h.dmg || 0) * pot;
    if (e.marks.metal) dmg *= 1.2;
    if (P.frozenDmg && e.frozen > 0) dmg *= P.frozenDmg;
    if (P.stunDmg && e.stunned > 0) dmg *= P.stunDmg;
    // What is on you and on the beast: might and an exposed hide add, its stone skin (none on beasts) takes away.
    dmg *= dealtMul(this.g.player) * takenMul(e);
    // PvP Duel hooks: Rival dash i-frames, Qi Guard damage reduction / Guard Break, channel interrupts, and single-hit softcap.
    if (e.isRival) {
      if (dmg > 95) dmg = 95 + (dmg - 95) * 0.22;
      const res = this.g.duel?.handleRivalHit(dmg, h);
      if (res?.negated) return;
      if (res?.mult != null) dmg *= res.mult;
    }
    const charged = !!e.marks.thunder;
    const els = h.els || [];
    // Reactions use the marks present before this hit; then the hit leaves its own marks.
    if (h.react !== false && els.length && e.reactCd <= 0) {
      outer: for (const b of els) for (const a of Object.keys(e.marks)) {
        const r = a !== b && reactionOf(a, b);
        if (r) { delete e.marks[a]; if (a === 'fire') e.burnDps = 0; e.reactCd = P.reactionIcd ?? 0.5; this.react(r, e, h, b); break outer; }
      }
    }
    if (!e.alive) return;
    for (const b of els) {
      e.marks[b] = Math.max(e.marks[b] || 0, markDuration(pot));
      if (b === 'fire') e.burnDps = Math.max(e.burnDps, (h.dmg || 6) * 0.3 * pot + 2);
      if (b === 'wood' && h.dmg) this.g.healPlayer(dmg * 0.05);
    }
    const sp = pot;
    if (h.root) e.rooted = Math.max(e.rooted, h.root * sp);
    if (h.stun) e.stunned = Math.max(e.stunned, h.stun * sp);
    if (h.freeze) e.frozen = Math.max(e.frozen, h.freeze * sp * (P.freezeMul || 1));
    if (h.slow) { e.slowAmt = e.slowT > 0 ? Math.max(e.slowAmt, h.slow) : h.slow; e.slowT = 2.5; }
    // Riders: a debuff carried by the blow ({ kind, duration, amount }, or a list of them); a sleeper wakes when hit.
    const riders = h.debuff ? [].concat(h.debuff) : [];
    if (dmg > 0 && has(e, 'sleep') && !riders.some(d => d.kind === 'sleep')) clearStatus(this.g, e, 'sleep');
    for (const d of riders) applyStatus(this.g, e, d.kind, (d.duration || 3) * sp, d.amount);
    const kb = ((h.kb || 0) + (els.includes('earth') ? 2 : 0)) * (P.kbMul || 1) * (e.marks.wind ? 2 : 1);
    if (kb && h.src && !e.T.dummy) { const dx = e.pos.x - h.src.x, dz = e.pos.z - h.src.z, d = Math.hypot(dx, dz) || 1; e.kb.x += dx / d * kb * 2.2 / e.mass; e.kb.y += dz / d * kb * 2.2 / e.mass; }
    if (h.heal && dmg) this.g.healPlayer(dmg * h.heal);
    if (dmg > 0) this.dealRaw(e, dmg, ELEMENTS[els[0]]?.css || '#ffffff', false, h.big);
    e.flash = 0.14; e.flashCol = elColor(els, 0xfff0d8); e.flashK = Math.min(1, 0.3 + (h.dmg || 0) / 35 + (h.big ? 0.4 : 0)); // a burn's tick or a graze glows less than a real blow e.recoil = Math.min(0.2, 0.1 + (h.dmg || 0) * 0.002 + (h.big ? 0.06 : 0));
    // Thunder on a Charged beast arcs on to the nearest others (two with a thunder root, one otherwise).
    if (charged && els.includes('thunder') && h.dmg && !h.arc) {
      const near = this.nearestN(e.pos, 7, (P.arcs || 1) + 1).filter(o => o !== e).slice(0, P.arcs || 1);
      for (const o of near) { this.g.schoolfx?.play('lightning', { from: { x: e.pos.x, y: e.pos.y + 1.2, z: e.pos.z, abs: true }, to: { x: o.pos.x, y: o.pos.y + 1.2, z: o.pos.z, abs: true }, small: true }); this.hit(o, { dmg: h.dmg * 0.45, els: ['thunder'], arc: true, react: false, stun: 0.15 }); }
    }
  }
  dealRaw(e, dmg, css, dot = false, big = false) {
    if (!e.alive) return;
    e.hp -= dmg; e.sinceHit = 0;
    this.g.stats.damage += dmg;
    this.g.ui.number(e.pos, dmg, css, dot ? 'dot' : big ? 'big' : '');
    if (e.hp <= 0 && !e.T.dummy) this.g.killEnemy(e);
    if (e.T.dummy && e.hp < 1) e.hp = 1;
  }

  react(r, e, h, el) {
    const g = this.g, P = g.passive, k = P.reactionDmg || 1, at = v2(e.pos.x, e.pos.z), col = ELEMENTS[el].color;
    g.stats.reactions++;
    g.ui.reaction(e.pos, r.name, ELEMENTS[el].css);
    if (P.reactionQi) g.player.qi = Math.min(g.player.maxQi, g.player.qi + P.reactionQi);
    if (P.reactionHeal) g.healPlayer(P.reactionHeal);
    if (P.reactionCdr) for (const s in g.cooldowns) g.cooldowns[s] = Math.max(0, g.cooldowns[s] - P.reactionCdr);
    const plain = (target, dmg, extra = {}) => this.hit(target, { dmg: dmg * k, react: false, src: at, big: true, ...extra });
    switch (r.id) {
      case 'wildfire':
        plain(e, 14);
        for (const o of this.enemiesIn(at, 5.5)) { o.marks.fire = markDuration(P.potency) + 2; o.burnDps = Math.max(o.burnDps, 9 * P.potency * k); this.pfx.burst(o.pos, [0xff6a2b, 0xffc040], 10, 4, { up: 1.2 }); }
        this.fx.shockwave(at, 0xff6a2b, 5.5); break;
      case 'magma':
        this.zone({ pos: at, radius: 2.6, duration: 3, tick: 0.3, dmg: 5 * k, style: 'lava', els: [], react: false }); this.pfx.burst(at, [0xff5a1a, 0x9a3a10], 20, 6, { up: 1.5 }); break;
      case 'orevein':
        this.explode({ pos: at, radius: 2.8, dmg: 26 * k, style: 'orevein', els: [], react: false, after: o => { o.marks.metal = markDuration(P.potency); } }); break;
      case 'frost':
        e.frozen = Math.max(e.frozen, 1.8); plain(e, 12);
        for (let i = 0; i < 5; i++) this.fx.spike(at, 0xbfe8ff, 1.2 + Math.random(), 0.25, 1.4, glowMat(0xbfe8ff, 1.3, 0.85));
        break;
      case 'bloom':
        g.healPlayer(6 * P.potency); e.rooted = Math.max(e.rooted, 1.6); plain(e, 10);
        this.pfx.burst(at, [0x58e27a, 0xff9ad0, 0xffffff], 22, 4, { up: 1.4, grav: -2 }); this.fx.groundFlash(at, 0x58e27a, 2); break;
      case 'steam':
        this.explode({ pos: at, radius: 3.6, dmg: 34 * k, style: 'steam', color: 0x7a90a0, els: [], react: false, shake: 0.25 }); break;
      case 'felling':
        plain(e, Math.max(20, (h.dmg || 10) * 1.6));
        this.slash(at, 0xf3e2a6); break;
      case 'uproot':
        e.stunned = Math.max(e.stunned, 1.6); e.hop = 0.25; plain(e, 16);
        for (let i = 0; i < 4; i++) this.fx.spike(at, 0x6a4a2a, 1.4, 0.18, 0.9, solidMat(0x6a8a3a, 0x2a5a1a, 0.4)); break;
      case 'mudslide':
        this.explode({ pos: at, radius: 3.2, dmg: 18 * k, style: 'mud', els: [], react: false, after: o => { o.mud = 3; } }); break;
      case 'molten':
        e.marks.fire = 5; e.burnDps = Math.max(e.burnDps, 15 * P.potency * k); plain(e, 10);
        this.pfx.burst(at, [0xffd070, 0xff6a2b, 0xff3010], 26, 5, { up: 1, grav: -8 }); this.fx.groundFlash(at, 0xff6a2b, 1.8); break;
    }
  }
  slash(at, color) {
    const m = new THREE.Mesh(GEO.box, new THREE.MeshBasicMaterial({ color: hdr(color, 3), transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }));
    m.position.set(at.x, 1 + this.gy(at.x, at.z), at.z); m.rotation.set(0, Math.random() * Math.PI, 0.6);
    this.fx.add(m, 0.3, (k, o) => { o.scale.set(3.2 * Math.min(1, k * 4), 0.08, 0.08); o.material.opacity = 1 - k; }, { dispose: true });
  }

  // ---------------------------------------------------------------------------------------------------------------
  // Projectiles
  // ---------------------------------------------------------------------------------------------------------------
  projectile(o) {
    const g = this.g, from = o.from ? { ...o.from } : this.api.pos;
    // Shots leave from the hand at the player's height; others from `height` above the ground (or absolute `y`).
    const y0 = o.y ?? (o.from ? this.gy(from.x, from.z) + (o.height ?? 1.2) : g.player.pos.y + 1.45);
    let dir;
    if (o.dir) dir = new V3(o.dir.x, o.dir.y || 0, o.dir.z).normalize();
    else if (o.toward) dir = new V3(o.toward.x - from.x, (o.toward.y !== undefined ? o.toward.y + 0.8 : this.gy(o.toward.x, o.toward.z) + 0.9) - y0, o.toward.z - from.z).normalize();
    else dir = new V3(g.aim3.x, g.aim3.y, g.aim3.z).normalize();
    const color = o.color ?? elColor(o.els, 0xffffff);
    const mesh = projectileMesh(o.style, color, o.size || 1);
    // Fire and lightning light the ground under them as they fly.
    const lit = { fireball: [0xff8a3a, 16], lava: [0xff6a1a, 12], ballLightning: [0xc8b8ff, 12], ember: [0xff7a2a, 5], moltenSword: [0xff7a3a, 8] }[o.style];
    if (lit) this.g.schoolfx?.follow(mesh, lit[0], lit[1] * (o.size || 1));
    const p = { o, mesh, color, x: from.x + dir.x * (o.lob ? 0 : 0.6), z: from.z + dir.z * (o.lob ? 0 : 0.6), y: y0, dir, t: 0, dist: 0,
      pierce: o.pierce || 0, bounce: o.bounce || 0, hitSet: new Set(), delay: o.delay || 0, radius: 0.35 * (o.size || 1) + 0.1 };
    if (o.lob) {
      const to = o.to || this.api.target, d = Math.hypot(to.x - from.x, to.z - from.z);
      p.lob = { fx: from.x, fz: from.z, tx: to.x, tz: to.z, dur: Math.max(0.35, d / (o.speed || 18)), h: 2.5 + d * 0.22, y0, y1: this.gy(to.x, to.z) + 0.2 };
    }
    mesh.visible = p.delay <= 0; mesh.position.set(p.x, p.y, p.z);
    this.scene.add(mesh); this.projectiles.push(p);
    const R = this.pfx.ribbons, tr = !o.noTrail && (TRAILS[o.style] || (o.style === 'clayBird' ? null : TRAILS.default)), sz = o.size || 1, basic = sz <= 1.3;
    if (basic) {
      // (Leaves were already drawn larger, and a fireball is big and bright enough as it is.)
      if (o.style !== 'leaf' && o.style !== 'leafBlade' && o.style !== 'fireball') mesh.scale.multiplyScalar(1.5);
      if (!NO_HALO.has(o.style)) { const h = new THREE.Sprite(haloMat(o.style === 'leaf' && warm(color) ? 0xff8a30 : HALO[o.style] ?? color)); h.scale.setScalar((o.style === 'fireball' ? 1.6 : o.style === 'ballLightning' ? 0.8 : 1.25) * sz / mesh.scale.x); h.renderOrder = 6; h.userData.s0 = h.scale.x; mesh.add(h); p.halo = h; }
      // The shot leaves the hand with a little burst of its own stuff.
      if (!o.from && !p.delay) this.puff(p.x, p.y, p.z, o.els, color, 0.7);
    }
    // A sword leaves with its hilt at the hand, not its middle: a long blade centred on the hand reaches back past the
    // caster's shoulder, into the camera.
    if (o.style === 'sword' && !o.lob && !o.from) { const back = 0.82 * mesh.scale.x; p.x += dir.x * back; p.y += dir.y * back; p.z += dir.z * back; mesh.position.set(p.x, p.y, p.z); }
    if (R && tr) { const s = Math.min(3, sz), b = !basic ? 1 : o.style === 'fireball' ? 1.15 : 1.8; for (const t of tr(color)) R.follow(mesh, { ...t, width: t.width * s * b, length: t.length * Math.sqrt(s) * (basic ? 1.35 : 1), opacity: Math.min(1, (t.opacity ?? 0.8) * (basic ? 1.25 : 1)) }); }
    return p;
  }
  updateProjectiles(dt) {
    const g = this.g;
    for (let i = this.projectiles.length - 1; i >= 0; i--) {
      const p = this.projectiles[i], o = p.o;
      if (p.delay > 0) { p.delay -= dt; if (p.delay > 0) continue; p.mesh.visible = true; }
      p.t += dt;
      let done = false;
      if (p.lob) {
        const L = p.lob, k = Math.min(1, p.t / L.dur);
        p.x = L.fx + (L.tx - L.fx) * k; p.z = L.fz + (L.tz - L.fz) * k; p.y = L.y0 * (1 - k) + L.y1 * k + 4 * L.h * k * (1 - k);
        p.mesh.rotation.x += dt * 8; p.mesh.rotation.z += dt * 5;
        if (k >= 1) done = true;
      } else {
        if (o.homing) {
          const tgt = this.nearestN({ x: p.x, z: p.z }, 11, 4, p.hitSet).find(e => (e.pos.x - p.x) * p.dir.x + (e.pos.z - p.z) * p.dir.z > -1);
          if (tgt) {
            const want = new V3(tgt.pos.x - p.x, tgt.pos.y + tgt.height * 0.5 - p.y, tgt.pos.z - p.z).normalize();
            p.dir.lerp(want, Math.min(1, o.homing * dt * 0.6)).normalize();
          }
        }
        // Move in short substeps so thin walls and fast swords still meet (0.72x pace for readable cinematic clashes).
        const total = (o.speed || 20) * 0.72 * dt, n = Math.ceil(total / 0.35), step = total / n;
        for (let k = 0; k < n && !done; k++) {
          p.x += p.dir.x * step; p.y += p.dir.y * step; p.z += p.dir.z * step; p.dist += step;
          if (p.dist > (o.range || 20) * 1.3 || Math.hypot(p.x, p.z) > ARENA_RADIUS + 6) { done = true; break; }
          const ground = p.y < this.gy(p.x, p.z) + 0.05, piece = !ground && this.W.solidAt(p.x, p.y, p.z);
          if (ground || piece) {
            if (piece && p.hitPieces?.has(piece)) continue;
            this.impact(p, piece);
            if (piece && p.pierce > 0) { p.pierce--; (p.hitPieces ||= new Set()).add(piece); continue; }
            done = true; p.impacted = true;
          }
        }
      }
      // Render position (wobble offsets perpendicular to travel).
      let rx = p.x, rz = p.z;
      if (o.wobble) { const w = o.wobble, s = Math.sin(p.t * w.freq + w.phase) * w.amp * Math.min(1, p.t * 6); rx += -p.dir.z * s; rz += p.dir.x * s; }
      p.mesh.position.set(rx, p.y, rz);
      // Nothing flies through the lens: a shot within its own length of the camera is not drawn (its trail still is).
      { const c = g.camera.position, reach = 0.9 * p.mesh.scale.x * (o.style === 'sword' ? 1.1 : 0.6) + 0.5;
        p.mesh.visible = (c.x - rx) ** 2 + (c.y - p.y) ** 2 + (c.z - rz) ** 2 > reach * reach; }
      if (!p.lob) { p.mesh.rotation.y = Math.atan2(p.dir.x, p.dir.z); p.mesh.rotation.x = -Math.asin(Math.max(-1, Math.min(1, p.dir.y))); }
      // Leaves flutter about their length as they fly, and the small ones swirl round them.
      if (o.style === 'leaf' || o.style === 'leafBlade') for (const c of p.mesh.children) { if (c.userData.flutter) c.rotation.z = Math.sin(p.t * 16 + p.x) * 0.7; else if (c.userData.swirl) c.rotation.z += dt * 11; }
      if (o.style === 'rock') p.mesh.children[0].rotation.x += dt * 10;
      if (o.style === 'ballLightning') { p.mesh.children.forEach((m, k) => { if (k > 1) { m.rotation.x += dt * (9 + k * 3); m.rotation.y += dt * 7; m.visible = Math.random() < 0.7; } }); p.mesh.children[1].scale.setScalar(0.28 + Math.random() * 0.1); }
      // Ninja tools: stars spin flat, clay birds flap, tags flutter, the black orb's colours wind round it.
      if (o.style === 'shuriken' || o.style === 'giantShuriken' || o.style === 'windStar') { const sp = p.mesh.children[0]; sp.rotation.y += dt * (sp.userData.spin || 30); if (o.style === 'windStar' && Math.random() < 0.6) this.pfx.emit(p.x, p.y, p.z, (Math.random() - 0.5) * 6, (Math.random() - 0.5) * 2, (Math.random() - 0.5) * 6, 0xe8fcff, 0.12, 0.25, 0, 3, 0, KIND.spark); }
      else if (o.style === 'clayBird') { for (const c of p.mesh.children) if (c.userData.wing) c.rotation.z = c.userData.wing * Math.sin(p.t * 16) * 0.7; }
      else if (o.style === 'kunai') { for (const c of p.mesh.children) if (c.userData.flutter) c.rotation.z = Math.sin(p.t * 40) * 0.5; }
      else if (o.style === 'beastOrb') { for (const c of p.mesh.children) if (c.userData.spinAxis !== undefined) { c.rotation.x += dt * (3 + c.userData.spinAxis); c.rotation.y += dt * 2.2; } if (Math.random() < 0.5) this.g.smoke.emit(p.x, p.y, p.z, 0, 0.3, 0, 0x140a20, 1.4, 0.8, 1, 0, 2); }
      else if (o.style === 'waterShark') { p.mesh.children[0].rotation.y = Math.sin(p.t * 12) * 0.15; if (Math.random() < 0.7) this.pfx.emit(p.x, p.y, p.z, (Math.random() - 0.5) * 2, 1, (Math.random() - 0.5) * 2, Math.random() < 0.5 ? 0xffffff : 0x9fd8ff, 0.12, 0.5, -10, 0.5, 0, KIND.spark); }
      if (o.style === 'icicle' && Math.random() < 0.5) this.g.schoolfx?.emit(p.mesh.position, { x: 0, y: 0.3, z: 0 }, 0xffffff, 0.1, 0.4, KIND.spark, 0, 1);
      this.trail(p, rx, rz, dt);
      if (p.halo) { // breathing a little; shrinking away right at the lens instead of filling it
        const cam = g.camera.position, dc = Math.hypot(cam.x - rx, cam.y - p.y, cam.z - rz), near = Math.min(1, Math.max(0, (dc - 1.5) / 3.5));
        const f = (0.9 + 0.2 * Math.sin(p.t * 30 + p.x)) * near; p.halo.scale.x = p.halo.scale.y = p.halo.userData.s0 * f + 1e-4; }

      if (!p.lob && !done) {
        for (const e of g.enemies) {
          if (!e.alive || p.hitSet.has(e)) continue;
          if (Math.hypot(e.pos.x - rx, e.pos.z - rz) > e.radius + p.radius || p.y < e.pos.y - 0.4 || p.y > e.pos.y + e.height + 0.4) continue;
          p.hitSet.add(e);
          this.hit(e, { ...o, src: { x: rx - p.dir.x, z: rz - p.dir.z } });
          this.puff(rx, p.y, rz, o.els, p.color, (o.size || 1) <= 1.3 ? 1.5 : 1);
          if (o.explode) this.explode({ pos: v2(rx, rz), els: o.els, color: p.color, style: o.style === 'fireball' ? 'fire' : 'small', ...o.explode });
          o.onHit?.(this.api, v2(rx, rz), e);
          if (p.bounce > 0) {
            const next = this.nearestN({ x: rx, z: rz }, 8, 1, p.hitSet)[0];
            if (next) { p.bounce--; p.dir = new V3(next.pos.x - rx, next.pos.y + next.height * 0.5 - p.y, next.pos.z - rz).normalize(); p.dist = Math.max(0, (o.range || 20) - 9); continue; }
          }
          if (p.pierce > 0) { p.pierce--; continue; }
          done = true; break;
        }
      }
      if (done) {
        o.onEnd?.(this.api, v2(p.x, p.z));
        if (p.lob) { this.puff(p.x, this.gy(p.x, p.z) + 0.4, p.z, o.els, p.color, 1.5); this.pfx.dust({ x: p.x, z: p.z }, 0.8, { count: 4, life: 0.8 }); this.W.blast(new V3(p.x, p.y + 0.3, p.z), 1.4, 2.5); }
        this.scene.remove(p.mesh); this.projectiles.splice(i, 1);
      }
    }
  }
  trail(p, x, z, dt) {
    const s = p.o.style, P = this.pfx, r = () => (Math.random() - 0.5);
    p.fxAcc = (p.fxAcc || 0) + dt;
    if (s === 'sword' && p.fxAcc > 0.04 && p.mesh.visible) { p.fxAcc = 0; // the eye keeps a fading glint of a blade that fast
      // Only the bright edge persists, not a copy of the whole blade: a slab of flat colour reads as cardboard.
      const S = p.mesh.scale.x, m = new THREE.Mesh(GEO.box, ghostMat(p.color)); m.position.copy(p.mesh.position); m.rotation.copy(p.mesh.rotation);
      m.translateZ(0.2 * S); m.scale.set(0.035 * S, 0.012 * S, 0.95 * S);
      this.fx.add(m, 0.14, (k, o) => { o.scale.x = 0.035 * S * (1 - k); o.scale.z = 0.95 * S * (1 - k * 0.4); }); }
    if ((s === 'leaf' || s === 'leafBlade') && p.fxAcc > 0.03) { p.fxAcc = 0;
      if (P.chunks && Math.random() < 0.6) P.chunks.emit(x + r() * 0.4, p.y + r() * 0.4, z + r() * 0.4, r() * 2, r() + 0.5, r() * 2, warm(p.color) ? (Math.random() < 0.5 ? 0x3a1a0c : 0x8a3a12) : Math.random() < 0.5 ? 0x4a9a32 : 0x7ac04a, 0.09, rnd(0.8, 1.4), -1.5, 2.5);
      P.emit(x + r() * 0.5, p.y + r() * 0.5, z + r() * 0.5, r(), 0.6, r(), warm(p.color) ? 0xffa040 : 0xb0ff90, 0.09, 0.6, 0, 1, 0, KIND.spark); }
    // A blade of cut air is seen by what it does to things: the light bends along its edge, its tips draw thin lines
    // of moving air, and low over the ground it tears up dust and cut grass in a wake beneath it.
    if (s === 'windBlade' && p.fxAcc > 0.03) { p.fxAcc = 0;
      const S = p.mesh.scale.x, px = -p.dir.z, pz = p.dir.x, sg = Math.random() < 0.5 ? -1 : 1, gy = this.gy(x, z);
      if (Math.random() < 0.55) this.g.haze?.heat(x + px * sg * 0.45 * S, p.y, z + pz * sg * 0.45 * S, 0.55 * S, 0.22, 2.4);
      if (P.streaks) for (const t of [-1, 1]) P.streaks.emit(x + px * t * 0.62 * S - p.dir.x * 0.3 * S, p.y, z + pz * t * 0.62 * S - p.dir.z * 0.3 * S, -p.dir.x * 5 + px * t, r() * 0.4, -p.dir.z * 5 + pz * t, 0xeef8f2, 0.035, 0.22, 0, 1.5);
      if (p.y - gy < 2.4) {
        this.g.smoke.emit(x + r() * 0.6 * S, gy + 0.15, z + r() * 0.6 * S, px * sg * 2.5 - p.dir.x, 0.9, pz * sg * 2.5 - p.dir.z, 0xb4a88e, 0.35 + 0.2 * Math.random(), 0.8, 0.5, 0.75, 1.2);
        if (P.chunks && Math.random() < 0.7) P.chunks.emit(x + r() * 0.5 * S, gy + 0.1, z + r() * 0.5 * S, px * sg * rnd(1.5, 4), rnd(2, 4.5), pz * sg * rnd(1.5, 4), Math.random() < 0.6 ? 0x5e7e34 : 0x8a9a4a, 0.06, rnd(0.6, 1.1), -9, 0.5);
      } }
    p.trailAcc = (p.trailAcc || 0) + dt;
    const every = s === 'fireball' || s === 'chaos' || s === 'lava' ? 0.012 : 0.025;
    while (p.trailAcc > every) {
      p.trailAcc -= every;
      if (s === 'fireball' || s === 'ember') {
        P.emit(x + r() * 0.3, p.y + r() * 0.3, z + r() * 0.3, r(), 1 + Math.random(), r(), Math.random() < 0.5 ? 0xffb040 : p.color, s === 'ember' ? 0.4 : 0.8, 0.35, 0, 1.5);
        if (s === 'fireball' && Math.random() < 0.22) this.g.smoke.emit(x + r() * 0.3, p.y + r() * 0.3, z + r() * 0.3, r() * 0.5, 0.8, r() * 0.5, 0x3d3733, 0.5 * (p.o.size || 1), 1.1, 0.9, 0.5, 1.5);
        if (Math.random() < 0.15) P.emit(x, p.y, z, r() * 4, 1 + Math.random() * 2, r() * 4, 0xffc060, 0.12, 0.6, -3, 0.5);
      }
      else if (s === 'droplet') { if (P.streaks && Math.random() < 0.7) P.streaks.emit(x + r() * 0.2, p.y + r() * 0.2, z + r() * 0.2, r() * 2 - p.dir.x * 2, r() * 2, r() * 2 - p.dir.z * 2, Math.random() < 0.6 ? 0xeaf6ff : 0x9fcde8, 0.07, 0.4, -9, 0.3); }
      else if (s === 'lava') P.emit(x, p.y, z, r(), 0.5, r(), Math.random() < 0.6 ? 0xff7a2a : 0x553322, 0.7, 0.5, -1, 1);
      else if (s === 'chaos') { const c = p.o.colors ? ELEMENTS[p.o.colors[Math.floor(Math.random() * p.o.colors.length)]].color : 0xffffff; P.emit(x + r() * 0.6, p.y + r() * 0.6, z + r() * 0.6, r() * 2, r() * 2, r() * 2, c, 0.9, 0.5, 0, 2); }
      else if (s === 'rock') P.emit(x + r() * 0.4, p.y - 0.2, z + r() * 0.4, 0, 0, 0, 0x8a7050, 0.5, 0.3, -2);
      // Steel, stone, ice and wood leave only a faint wake of disturbed air; hot metal smokes; light leaves a fading tail.
      else if (PHYSICAL.has(s)) { if (P.streaks && Math.random() < 0.15) P.streaks.emit(x, p.y, z, -p.dir.x * 3, 0, -p.dir.z * 3, 0xdfe6ea, 0.03, 0.12, 0, 0); }
      else if (s === 'moltenSword') { if (Math.random() < 0.2) this.g.smoke.emit(x, p.y, z, 0, 0.6, 0, 0x4a423c, 0.3, 0.9, 0.6, 0.6, 1.5, 1); }
      // Anything else tears through the air: a thin wake of bent light behind it, no trail of coloured glow.
      else if (Math.random() < 0.35) this.g.haze?.heat(x, p.y, z, 0.5 * (p.o.size || 1), 0.18, 1.5);
    }
  }
  // A projectile meets the ground or a piece: it knocks pieces loose, marks the land and bursts if it explodes.
  impact(p, piece) {
    const o = p.o, at = new V3(p.x, p.y, p.z), els = o.els || [];
    this.W.blast(at, 0.9 + (o.size || 1) * 0.4 + (o.explode ? o.explode.radius * 0.5 : 0), 1.6 + (o.dmg || 0) * 0.14 * this.g.passive.potency + (o.kb || 0) * 0.3, { metal: els.includes('metal') });
    this.W.affect(p.x, p.z, o.explode ? o.explode.radius : 1.1, els);
    this.puff(p.x, p.y, p.z, els, p.color, 1.2);
    if (piece && this.pfx.chunks) for (let i = 0; i < 6; i++) this.pfx.chunks.emit(p.x, p.y, p.z, rnd(-3, 3), rnd(1, 4), rnd(-3, 3), Math.random() < 0.5 ? 0xd8cbb0 : 0x8a7a64, 0.1, 0.8, -18, 0.3);
    if (p.y < this.gy(p.x, p.z) + 1.2) this.pfx.dust({ x: p.x, z: p.z }, 0.9 + (o.size || 1) * 0.3, { count: 5, life: 0.9, color: els.includes('water') ? 0xe2e9ee : 0x8f826c });
    if (o.explode) this.explode({ pos: v2(p.x, p.z), els, color: p.color, style: o.style === 'fireball' ? 'fire' : 'small', ...o.explode });
  }
  hostileShot(e, dmg) {
    const p = this.g.player.pos, y = e.pos.y + 0.8, d = new V3(p.x - e.pos.x, p.y + 1 - y, p.z - e.pos.z).normalize();
    // A glob of acid spat at you: wet, green and faintly lit from within, dripping as it flies.
    ACID ??= new THREE.MeshStandardMaterial({ color: 0x8ab02a, roughness: 0.12, metalness: 0, emissive: 0x4a8a10, emissiveIntensity: 0.8 });
    const mesh = new THREE.Mesh(GEO.sphere, ACID); mesh.scale.set(0.26, 0.24, 0.32);
    mesh.position.set(e.pos.x, y, e.pos.z); this.scene.add(mesh);
    this.hostile.push({ mesh, x: e.pos.x, y, z: e.pos.z, d, speed: 11, radius: 0.35, t: 0, dmg, color: 0x8ab02a });
  }
  // Rival Cultivator elemental projectile: clashable mid-air and deflectable via Perfect Parry!
  rivalShot(rival, { dir, style = 'fireball', color = 0xff6a2b, dmg = 14, speed = 22, size = 1, els = ['fire'], explode = false } = {}) {
    const y = rival.pos.y + 1.42;
    const mesh = projectileMesh(style, color, size);
    const x = rival.pos.x + dir.x * 0.7, z = rival.pos.z + dir.z * 0.7;
    mesh.position.set(x, y, z);
    mesh.rotation.y = Math.atan2(dir.x, dir.z);
    this.scene.add(mesh);
    this.hostile.push({ mesh, x, y, z, d: dir.clone().normalize(), speed, radius: 0.42 * size + 0.12, t: 0, dmg: dmg * dealtMul(rival), color, style, els, explode, isRivalShot: true, src: rival });
  }
  updateHostile(dt) {
    const pl = this.g.player;
    for (let i = this.hostile.length - 1; i >= 0; i--) {
      const h = this.hostile[i], spd = h.speed || 11;
      h.t += dt; h.x += h.d.x * spd * dt; h.y += h.d.y * spd * dt; h.z += h.d.z * spd * dt;
      h.mesh.position.set(h.x, h.y, h.z);
      if (h.isRivalShot) {
        h.mesh.rotation.y = Math.atan2(h.d.x, h.d.z);
        h.mesh.rotation.x = -Math.asin(Math.max(-1, Math.min(1, h.d.y)));
        if (Math.random() < 0.7) this.pfx.emit(h.x, h.y, h.z, (Math.random() - 0.5) * 1.2, 0.8, (Math.random() - 0.5) * 1.2, h.color, 0.45, 0.28, 0, 1.4, 0.2, h.style === 'fireball' ? KIND.flame : KIND.glow);
      } else {
        if (Math.random() < 0.5) (this.pfx.chunks || this.pfx.streaks)?.emit(h.x, h.y - 0.1, h.z, 0, -1, 0, 0x6a8a20, 0.06, 0.5, -10, 0.2);
        if (Math.random() < 0.15) this.g.smoke.emit(h.x, h.y, h.z, 0, 0.3, 0, 0x8a9a6a, 0.3, 0.8, 0.6, 0.2, 1.5);
      }
      let gone = h.t > 2.8 || h.y < this.gy(h.x, h.z) || !!this.W.solidAt(h.x, h.y, h.z);
      // Mid-air Spell Clashing: opposing projectiles collide and detonate (or heavier charged casts overpower weaker bolts).
      if (!gone) {
        for (let j = this.projectiles.length - 1; j >= 0; j--) {
          const p = this.projectiles[j];
          if (p.delay > 0 || p.lob) continue;
          const dist = Math.hypot(p.x - h.x, p.y - h.y, p.z - h.z);
          if (dist < p.radius + (h.radius || 0.35) + 0.55) {
            const pPow = (p.o.dmg || 12) + (p.o.explode?.dmg || 0);
            const at = { x: (p.x + h.x) * 0.5, y: (p.y + h.y) * 0.5, z: (p.z + h.z) * 0.5 };
            this.pfx.burst(at, [0xffffff, p.color, h.color || 0xffd080], 26, 7, { y: at.y, abs: true, size: 0.75, life: 0.45 });
            this.fx.shockwave(at, 0xffe8a0, 3.2, 0.35, Math.max(0.2, at.y - this.gy(at.x, at.z)));
            this.g.ui.reaction(at, 'CLASH!', '#ffe89e');
            this.g.shake(0.18);
            gone = true;
            if (pPow < h.dmg * 1.55) {
              this.scene.remove(p.mesh);
              this.projectiles.splice(j, 1);
            }
            break;
          }
        }
      }
      // Player hit / Perfect Parry Reflection / Qi Guard check.
      const hitR = pl.radius + (h.radius || 0.32) + (pl.guarding ? 0.5 : 0.04);
      if (!gone && Math.hypot(pl.pos.x - h.x, pl.pos.z - h.z) < hitR && h.y > pl.pos.y - 0.25 && h.y < pl.pos.y + 2.15) {
        if (pl.parryWindow > 0) {
          this.g.onPerfectParry(h);
          // Deflect the rival's projectile straight back at them supercharged!
          const r = this.g.duel?.rival;
          const backDir = r && r.alive
            ? new V3(r.pos.x - h.x, r.pos.y + 1.15 - h.y, r.pos.z - h.z).normalize()
            : h.d.clone().negate();
          this.projectile({
            from: { x: h.x, z: h.z }, y: h.y, dir: backDir,
            style: h.style || 'fireball', color: 0xffe89e,
            speed: spd * 1.48, dmg: Math.max(18, h.dmg * 1.5), size: 1.25, range: 38,
            els: h.els || this.g.roots.slice(0, 1),
            explode: h.explode ? { radius: 2.6, dmg: 16 } : { radius: 1.6, dmg: 10 },
          });
        } else {
          this.g.hurtPlayer(h.dmg, { x: h.x, z: h.z, color: h.color, el: h.els?.[0], projectile: true });
          if (h.explode) this.fx.fireballBlast({ x: h.x, y: h.y, z: h.z }, 1.6, 0.9, { lobes: 1 });
        }
        gone = true;
      }
      if (gone) { this.scene.remove(h.mesh); this.hostile.splice(i, 1); }
    }
  }

  // ---------------------------------------------------------------------------------------------------------------
  // Area effects
  // ---------------------------------------------------------------------------------------------------------------
  explode(o) {
    const at = o.pos, col = o.color ?? elColor(o.els), P = this.pfx;
    for (const e of this.enemiesIn(at, o.radius)) {
      this.hit(e, { ...o, src: at, big: o.radius > 3 });
      o.after?.(e);
    }
    if (o.shake) this.g.shake(o.shake);
    const r = o.radius, s = o.style, els = o.els || [], pot = this.g.passive.potency, dmg = (o.dmg || 0) * pot;
    // The land and the buildings take the blast too.
    const gyv = this.gy(at.x, at.z);
    // Ultimate-sized and big blasts reach further, dig deeper, and raise towering plumes.
    const huge = dmg >= 45 && r >= 3.0;
    const rVis = r * 1.38;
    this.W.blast(new V3(at.x, gyv + 0.7, at.z), r * (huge ? 1.55 : 1.15), 2.5 + dmg * (huge ? 0.14 : 0.09) + (o.kb || 0) * 0.65, { metal: els.includes('metal') });
    this.W.affect(at.x, at.z, r * 1.05, o.colors && !els.length ? [] : els);
    if (dmg >= 32 && r >= 2.8 && s !== 'quiet' && !o.noCrater) this.W.crater(at.x, at.z, r * (huge ? 0.78 : 0.6), Math.min(huge ? 4.4 : 2.6, 0.4 + dmg / (huge ? 62 : 95)) * (els.includes('earth') || s === 'eruption' ? 1.5 : 1));
    if (s === 'quiet') return;
    const sfx = this.g.schoolfx;
    // Thunder from the sky: a real bolt, its light thrown on the valley, scorched ground.
    if (s === 'thunder') { sfx?.fx_lightning({ to: at, big: r >= 3.0 || o.big }); if (Math.random() < 0.45) this.W.affect(at.x, at.z, Math.min(2.5, r * 0.6), ['fire']);
      this.fx.shockwave(at, 0xc8b8ff, rVis, 0.4); P.dust(at, rVis * 0.85, { color: 0x6a6258, life: 1.2 }); return; }
    // Ice: crystals burst up out of the ground and shatter, frost left behind.
    if (s === 'shatter') { sfx?.crystals(at, { n: 6 + Math.round(r * 2.5), size: 1.1 + r * 0.65, spread: r * 0.55, life: 0.9, grow: 0.08 }); sfx?.scar(at, rVis * 1.1, 'frost', 11); sfx?.light(at, 0xa8d8ff, 35 + r * 18, r * 8, 0.45, 3);
      P.dust(at, rVis * 0.9, { color: 0xe6eef4, life: 1.4 }); return; }
    // Wind: a burst of air, dust and grass flung out in a ring.
    if (s === 'gust') { P.dust(at, rVis, { color: 0x9a8c74, life: 1.1 }); for (let i = 0; i < 12; i++) { const a = i / 12 * 6.28; sfx?.smoke({ x: at.x, y: gyv + 0.3, z: at.z }, { x: Math.cos(a) * rVis * 3.2, y: 0.8, z: Math.sin(a) * rVis * 3.2 }, 0xa89a80, 1.3, 1.0, 2.0, 0.1, 2); }
      this.matter(at, gyv, rVis, ['wind'], col); return; }
    // Fire and frost light the ground round them and leave their mark on it.
    if (sfx && r >= 1) {
      if (s === 'fire' || s === 'lava' || s === 'eruption') { sfx.light(at, 0xff8a3a, Math.min(340, 55 + r * 34 + dmg * 1.1), r * 9.5, 0.65, 3.5); sfx.scar(at, rVis * 0.9, 'scorch', 15); }
      else if (s === 'frost') { sfx.light(at, 0xa8d8ff, 35 + r * 18, r * 8, 0.5, 3); sfx.scar(at, rVis * 1.05, 'frost', 14); }
      else if (s === 'mud' || s === 'steam' || (els.includes('water') && !els.includes('fire'))) sfx.scar(at, rVis * 0.85, 'wet', 11);
      else if (s === 'ray') sfx.light(at, col, 65 + r * 24, r * 10, 0.4, 4);
    }
    if (s === 'ray') { // a shaft of light straight down from the sky
      this.fx.pillar(at, col, 48, Math.max(0.24, r * 0.24), 0.45, 1.5); this.fx.groundFlash(at, col, rVis * 1.25, 0.4); this.fx.shockwave(at, col, rVis * 1.15, 0.4);
      // Where it strikes the ground glows white-hot and spits molten specks; it leaves the ground burnt.
      if (P.streaks) for (let i = 0; i < 16 + r * 9; i++) { const a = Math.random() * 6.28, v = rnd(2.5, 5 + r * 2.6); P.streaks.emit(at.x, gyv + 0.2, at.z, Math.cos(a) * v, rnd(3.5, 9), Math.sin(a) * v, Math.random() < 0.5 ? 0xfff0d0 : 0xffc070, 0.11, rnd(0.5, 0.95), -14, 0.4); }
      if (r >= 1) sfx?.scar(at, rVis * 0.7, 'scorch', 10);
      return;
    }
    if (s === 'chaos') {
      const cols = (o.colors || []).map(e => ELEMENTS[e].color);
      this.fx.shockwave(at, 0xffffff, rVis * 1.15, 0.7);
      this.fx.fireballBlast(at, Math.max(1.8, rVis * 0.85), 1.85, { mode: 1, lobes: r >= 2.5 ? 3 : 2, rise: 0.72 });
      this.fx.machRing(at, rVis * 1.45, 0.58, { color: 0xe8dcff, opacity: 0.6 });
      this.matter(at, gyv, rVis, o.colors?.length ? o.colors : els, col);
      P.burst(at, cols.length ? cols : [0xffffff], 28, rVis * 1.8, { up: 1.0, size: 0.85, life: 0.75 });
      this.fx.pillar(at, 0xffffff, 20, Math.min(2.4, rVis * 0.18), 0.8, 1.9); this.fx.groundFlash(at, 0xffffff, rVis, 0.65);
      if (r >= 1.4) P.dust(at, rVis * 0.95, { life: 1.6 });
      return;
    }
    // A forceful pressure wave, refractive air shock and ground flash; dust and debris carry the physical blast.
    this.fx.shockwave(at, new THREE.Color(col).lerp(new THREE.Color(0xffffff), 0.45).getHex(), rVis, 0.48, 0.08, 0.48);
    this.fx.groundFlash(at, col, rVis * 1.0, 0.35);
    const wet = els.includes('water') || s === 'frost' || s === 'steam';
    if (r >= 1.0) P.dust(at, rVis * 0.95, { color: wet ? 0xe2e9ee : 0x8f826c, life: 1.35 + r * 0.15 });
    const isPyro = s === 'fire' || s === 'lava' || s === 'eruption';
    if (isPyro) {
      const darkPyro = col === 0xa040e0 || col === 0x7a2aa0;
      // Volumetric 3D pyro fireball: dark billowing carbon soot cracking open with blinding blackbody plasma inside.
      this.fx.fireballBlast(at, Math.max(1.35, rVis * 0.82), 1.45 + Math.min(1.8, r * 0.24), {
        mode: darkPyro ? 1 : 0, lobes: r >= 2.8 ? 3 : r >= 1.5 ? 2 : 1, rise: huge ? 0.85 : 0.62,
      });
      if (r >= 2.2) this.fx.machRing(at, rVis * 1.42, 0.5, { color: darkPyro ? 0xe8d0ff : 0xf4eee8, opacity: 0.54 });
      for (let i = 0; i < 8 + r * 3.5; i++) {
        const a = Math.random() * 6.28, d = Math.random() * rVis * 0.55;
        this.g.smoke.emit(at.x + Math.cos(a) * d, gyv + 0.6 + Math.random() * 1.2, at.z + Math.sin(a) * d, Math.cos(a) * 1.5, 2.8 + Math.random() * 3.6, Math.sin(a) * 1.5, Math.random() < 0.5 ? 0x26211f : 0x423831, 1.5 + r * 0.44, 2.5 + Math.random() * 1.9, 1.55 + r * 0.42, 1.05, 1.1, 1.25);
      }
      // Crisp licking flame tongues bursting outward around the volumetric fireball core (kept controlled so contrast pops).
      if (r >= 1.1) for (let i = 0; i < 10 + r * 4; i++) {
        const a = Math.random() * 6.28, e = Math.random() * 1.25, sp = rVis * (0.75 + Math.random() * 1.05);
        P.emit(at.x + Math.cos(a) * 0.4, gyv + 0.5 + Math.random() * 0.8, at.z + Math.sin(a) * 0.4, Math.cos(a) * Math.cos(e) * sp, Math.sin(e) * sp + 3.2, Math.sin(a) * Math.cos(e) * sp,
          Math.random() < 0.42 ? 0xffc050 : Math.random() < 0.68 ? 0xff6a2b : 0xff3c10, 1.15 + r * 0.28, 0.55 + Math.random() * 0.35, 1.8, 2.4, 2.0 + r * 0.35, KIND.flame);
      }
    }
    // Earth thrown up by heavy blasts: tumbling stones and streaking hot sparks/grit.
    if (sfx && r >= 1.3 && !wet && (dmg >= 18 || els.includes('earth') || s === 'eruption' || s === 'fire')) {
      sfx.acc_debris(new THREE.Vector3(at.x, gyv, at.z), null, col, Math.min(1.8, 0.65 + r * 0.18));
      for (let i = 0; i < 18 + r * 7; i++) { const a = Math.random() * 6.28, sp = 4.5 + Math.random() * rVis * 2.6;
        P.emit(at.x, gyv + 0.25, at.z, Math.cos(a) * sp, 5.5 + Math.random() * 8.5, Math.sin(a) * sp, Math.random() < 0.5 ? 0xffc070 : 0xfff0d0, 0.14, 1.05, -18, 0.3, 0, KIND.spark); }
    }
    // Embers drift up out of a fire and come down slowly; bigger blasts raise a towering smoke stem & cap.
    if (isPyro && r >= 1.1) this.embers(at, gyv, rVis);
    if (huge && !wet) this.mushroom(at, gyv, rVis, isPyro);
    if (s === 'fire' || s === 'lava') P.burst(at, [0xffe080, 0xff6a2b, 0xff3010], 14 + r * 6, rVis * 2.6, { up: 1.05, size: 1.05, life: 0.52 });
    else if (s === 'eruption') {
      P.burst(at, [o.color ?? 0xff6a2b, 0xffc040, 0x553322], 50, r * 2.5, { up: 2, size: 1.1, life: 0.9, grav: -16 });
      for (let i = 0; i < 6; i++) this.fx.spike({ x: at.x + Math.cos(i) * r * 0.5, z: at.z + Math.sin(i) * r * 0.5 }, 0x4a3020, 1.8, 0.5, 1.1);
    } else if (s === 'frost') {
      this.matter(at, gyv, r, ['ice'], col);
      if (sfx) for (let i = 0; i < Math.min(7, 2 + Math.round(r)); i++) { const a = Math.random() * 6.28, d = Math.random() * r * 0.8; sfx.crystals({ x: at.x + Math.cos(a) * d, z: at.z + Math.sin(a) * d }, { n: 3 + Math.floor(Math.random() * 3), size: 1 + Math.random() * 1.4, spread: 0.4, life: 2.2, grow: 0.12 }); }
      else for (let i = 0; i < 14; i++) { const a = Math.random() * 6.28, d = Math.random() * r; this.fx.spike({ x: at.x + Math.cos(a) * d, z: at.z + Math.sin(a) * d }, 0xbfe8ff, 1 + Math.random() * 1.5, 0.3, 2.2, glowMat(0xbfe8ff, 1.2, 0.85)); }
    } else if (s === 'steam') { for (let i = 0; i < 6 + r * 2; i++) { const a = Math.random() * 6.28, v = rnd(0.5, 1.5) * r; this.g.smoke.emit(at.x, gyv + 0.5, at.z, Math.cos(a) * v, rnd(2, 4), Math.sin(a) * v, 0xeef2f4, 0.8 + r * 0.25, rnd(1.4, 2.2), 1.8 + r * 0.3, 0.7, 1.4); } }
    else if (s === 'mud') { const Ch = P.chunks || P.streaks; for (let i = 0; i < 16 + r * 8; i++) { const a = Math.random() * 6.28, v = rnd(1, 3) * r; Ch.emit(at.x, gyv + 0.3, at.z, Math.cos(a) * v, rnd(3, 7), Math.sin(a) * v, Math.random() < 0.5 ? 0x3a2a18 : 0x55402a, rnd(0.12, 0.22), rnd(0.6, 1), -18, 0.3); }
      P.dust(at, r * 0.7, { color: 0x5a4a38, life: 1.2 }); }
    else if (s === 'orevein') { this.matter(at, gyv, 1.5, ['metal'], col); for (let i = 0; i < 7; i++) this.fx.spike(at, 0xd8c38a, 1.4 + Math.random(), 0.22, 1, matterMat(0xd8b860, 0.35, 0.9)); }
    else this.matter(at, gyv, r, o.colors || els, col);
  }
  // What a blast is made of, thrown about as the stuff itself rather than as coloured light: sparks off metal,
  // splinters and torn leaves off wood, a crown of water and its spray, clods of earth, flames, splinters of ice,
  // torn grass on the wind, sparks of lightning. Unknown or unlisted phases fall back to a small coloured burst.
  // A small spatter of what a technique is made of where it touches something: sparks off steel, a splash, a lick of
  // flame and smoke, grit and dust, splinters and a leaf, glints of ice, a breath of dust, a crackle of lightning.
  puff(x, y, z, els, col, k = 1) {
    const P = this.pfx, St = P.streaks, Ch = P.chunks || St, S = this.g.smoke, n = m => Math.max(1, Math.round(m * k));
    const out = sp => { const a = Math.random() * 6.28, e = rnd(-0.3, 1.1); return [Math.cos(a) * Math.cos(e) * sp, Math.sin(e) * sp + 1, Math.sin(a) * Math.cos(e) * sp]; };
    const el = (els || []).find(e => ELEMENTS[e]);
    const lamp = (c, pw) => { if (k >= 0.6) this.g.schoolfx?.light({ x, y, z, abs: true }, c, pw * k, 5 + k * 3, 0.14, 0); };
    if (!St || !el) { P.burst({ x, z }, col, n(6), 3, { y, abs: true, size: 0.35, life: 0.3 }); return; }
    switch (el) {
      case 'metal': for (let i = n(18); i--;) St.emit(x, y, z, ...out(rnd(4, 11)), Math.random() < 0.5 ? 0xffd9a0 : 0xfff2dc, 0.13, rnd(0.2, 0.5), -14, 0.4);
        lamp(0xffd8a0, 24); break;
      case 'water': for (let i = n(24); i--;) St.emit(x, y, z, ...out(rnd(2, 6.5)), Math.random() < 0.6 ? 0xeaf6ff : 0x9fcde8, 0.12, rnd(0.4, 0.8), -14, 0.3);
        for (let i = n(6); i--;) Ch.emit(x, y, z, ...out(rnd(1.5, 4)), 0xb8d8ec, 0.09, rnd(0.5, 0.8), -16, 0.3);
        if (k >= 0.6) S?.emit(x, y, z, rnd(-0.6, 0.6), 0.8, rnd(-0.6, 0.6), 0xeef4f8, 0.35 + k * 0.25, 0.8, 1.1, -0.2, 2); break;
      case 'fire': for (let i = n(9); i--;) P.emit(x, y, z, ...out(rnd(1, 3)), FLAME(), 0.28 + k * 0.25, rnd(0.25, 0.5), 1.5, 2, 0.5, KIND.flame);
        lamp(0xff8a3a, 40);
        if (k >= 0.8) S?.emit(x, y + 0.3, z, 0, 1, 0, 0x3a3432, 0.4 + k * 0.2, 1.2, 0.8, 0.6, 1.5, 1); break;
      case 'earth': for (let i = n(16); i--;) Ch.emit(x, y, z, ...out(rnd(2, 6)), Math.random() < 0.5 ? 0x3a2c20 : 0x55452f, rnd(0.1, 0.2), rnd(0.5, 0.9), -18, 0.3);
        if (k >= 0.6) for (let i = 3; i--;) S?.emit(x, y, z, rnd(-1.2, 1.2), rnd(0.4, 1.2), rnd(-1.2, 1.2), 0x8a7c66, 0.5 + k * 0.35, 1.4, 1.4, 0.1, 2); break;
      case 'wood': for (let i = n(5); i--;) Ch.emit(x, y, z, ...out(rnd(2, 4)), Math.random() < 0.6 ? 0x6a5034 : 0x9a8060, 0.1, rnd(0.5, 0.9), -14, 0.6);
        for (let i = n(7); i--;) Ch.emit(x, y, z, ...out(rnd(1, 3.5)), Math.random() < 0.5 ? 0x3e6a26 : 0x6a9a38, 0.2, rnd(1, 1.8), -2.5, 2.5); break;
      case 'ice': for (let i = n(16); i--;) St.emit(x, y, z, ...out(rnd(3, 7)), Math.random() < 0.5 ? 0xe8f6ff : 0xa8d8f0, 0.12, rnd(0.3, 0.6), -16, 0.3);
        for (let i = n(5); i--;) Ch.emit(x, y, z, ...out(rnd(2, 4)), 0xcfe6f2, 0.1, rnd(0.5, 0.8), -18, 0.3);
        if (k >= 0.8) S?.emit(x, y, z, 0, 0.2, 0, 0xe6eef4, 0.4 + k * 0.3, 1.2, 1.4, -0.1, 2); break;
      case 'wind': if (S) for (let i = n(3); i--;) { const a = Math.random() * 6.28; S.emit(x, y, z, Math.cos(a) * 3, 0.4, Math.sin(a) * 3, 0xa89a80, 0.4 + k * 0.3, 0.8, 1.2, 0, 2); } break;
      case 'thunder': for (let i = n(16); i--;) St.emit(x, y, z, ...out(rnd(5, 11)), Math.random() < 0.5 ? 0xd8d0ff : 0xffffff, 0.1, rnd(0.1, 0.3), -6, 0.6);
        lamp(0xc8c0ff, 50); for (let i = Math.min(3, n(2)); i--;) this.g.schoolfx?.crackle?.(new V3(x, y, z), rnd(0.6, 1.2), 0xd8d0ff, false, 0.12); break;
      default: P.burst({ x, z }, col, n(6), 3, { y, abs: true, size: 0.35, life: 0.3 });
    }
  }
  matter(at, gy, r, els, col) {
    const P = this.pfx, St = P.streaks, Ch = P.chunks || P.streaks, S = this.g.smoke, n = k => Math.round(k * (0.6 + r * 0.5)), rnd = (a, b) => a + Math.random() * (b - a);
    const out = (sp, up) => { const a = Math.random() * 6.28, v = sp * rnd(0.35, 1); return [Math.cos(a) * v, up * rnd(0.4, 1), Math.sin(a) * v]; };
    let done = false;
    for (const el of new Set(els)) {
      done = true;
      if (el === 'metal' && St) for (let i = n(16); i--;) { const [x, y, z] = out(r * 5 + 6, 7); St.emit(at.x, gy + 0.7, at.z, x, y, z, Math.random() < 0.5 ? 0xffd9a0 : 0xffffff, 0.14, rnd(0.3, 0.7), -16, 0.4); }
      else if (el === 'wood') { for (let i = n(12); i--;) { const [x, y, z] = out(r * 3 + 3, 6); Ch.emit(at.x, gy + 0.6, at.z, x, y, z, Math.random() < 0.6 ? 0x6a5034 : 0x9a8060, 0.2, rnd(0.6, 1), -14, 0.6); }
        for (let i = n(8); i--;) { const [x, y, z] = out(r * 2 + 2, 5); Ch.emit(at.x, gy + 0.8, at.z, x, y, z, Math.random() < 0.5 ? 0x3e6a26 : 0x5a8a30, 0.3, rnd(1.2, 2), -2.5, 2.5); } }
      else if (el === 'water') this.splash(at, gy, r);
      else if (el === 'earth') { for (let i = n(14); i--;) { const [x, y, z] = out(r * 3 + 3, 8); Ch.emit(at.x, gy + 0.3, at.z, x, y, z, Math.random() < 0.5 ? 0x3a2c20 : 0x55452f, 0.3, rnd(0.6, 1), -20, 0.3); }
        for (let i = n(4); i--;) S?.emit(at.x + rnd(-r, r) * 0.4, gy + 0.4, at.z + rnd(-r, r) * 0.4, rnd(-1, 1), rnd(2, 4), rnd(-1, 1), 0x7a6a54, 0.8 + r * 0.25, 1.8, 2, 0.3, 1.4); }
      else if (el === 'fire') { for (let i = n(10); i--;) { const [x, y, z] = out(r * 2 + 1.5, 4); P.emit(at.x, gy + 0.5, at.z, x, y + 1.5, z, Math.random() < 0.4 ? 0xffb040 : 0xff5a1a, 0.5 + r * 0.12, rnd(0.35, 0.6), 2, 2, 0.9, KIND.flame); }
        this.embers(at, gy, r * 0.6); }
      else if (el === 'ice' && St) { for (let i = n(14); i--;) { const [x, y, z] = out(r * 4 + 4, 6); St.emit(at.x, gy + 0.6, at.z, x, y, z, Math.random() < 0.5 ? 0xe8f6ff : 0xa8d8f0, 0.16, rnd(0.4, 0.8), -18, 0.3); }
        for (let i = n(4); i--;) S?.emit(at.x, gy + 0.5, at.z, rnd(-2, 2), rnd(0.2, 1), rnd(-2, 2), 0xe6eef4, 0.7 + r * 0.2, 1.4, 2.2, -0.1, 2); }
      else if (el === 'wind') { for (let i = n(10); i--;) { const a = Math.random() * 6.28; Ch.emit(at.x, gy + 0.3, at.z, Math.cos(a) * (r * 4 + 6), rnd(0.5, 2), Math.sin(a) * (r * 4 + 6), Math.random() < 0.5 ? 0x4a6a2a : 0x7a6e56, 0.18, rnd(0.4, 0.8), -3, 1.5); } }
      else if (el === 'thunder' && St) for (let i = n(14); i--;) { const [x, y, z] = out(r * 5 + 7, 6); St.emit(at.x, gy + 0.8, at.z, x, y, z, Math.random() < 0.5 ? 0xd8d0ff : 0xffffff, 0.12, rnd(0.15, 0.4), -8, 0.6); }
      else done = false;
    }
    if (!done) P.burst(at, col, 14 + r * 8, r * 2.4, { up: 0.8, size: 0.8, life: 0.5 });
  }
  // Water hitting the ground: a crown of drops flung up and out, a column of white spray, and mist rolling outward.
  splash(at, gy, r) {
    const P = this.pfx, St = P.streaks, S = this.g.smoke, rnd = (a, b) => a + Math.random() * (b - a);
    if (St) for (let i = 0; i < 26 + r * 14; i++) { const a = Math.random() * 6.28, out = rnd(0.25, 1) * (r * 2.4 + 2), up = rnd(4, 9) * (0.8 + r * 0.15);
      St.emit(at.x + Math.cos(a) * r * 0.3, gy + 0.3, at.z + Math.sin(a) * r * 0.3, Math.cos(a) * out, up, Math.sin(a) * out, Math.random() < 0.6 ? 0xeaf6ff : 0x9fcde8, 0.14, rnd(0.7, 1.2), -16, 0.2); }
    for (let i = 0; i < 4 + r * 2; i++) S?.emit(at.x + rnd(-0.4, 0.4) * r, gy + 0.5, at.z + rnd(-0.4, 0.4) * r, rnd(-0.6, 0.6), rnd(3, 6) * (0.7 + r * 0.12), rnd(-0.6, 0.6), 0xf2f6f8, 0.6 + r * 0.25, 1.1, 2.4, -0.6, 1.6);
    for (let i = 0; i < 8; i++) { const a = i / 8 * 6.28; S?.emit(at.x, gy + 0.3, at.z, Math.cos(a) * (r * 2 + 2), 0.4, Math.sin(a) * (r * 2 + 2), 0xe8eef2, 0.7 + r * 0.2, 1.4, 2.2, 0.05, 1.8); }
  }
  // Embers: specks of burning stuff carried up by the heat, wandering, then settling as they cool.
  embers(at, gy, r) {
    const St = this.pfx.streaks; if (!St) return;
    for (let i = 0; i < 10 + r * 8; i++) { const a = Math.random() * 6.28, d = Math.random() * r * 0.7;
      St.emit(at.x + Math.cos(a) * d, gy + 0.5 + Math.random() * r * 0.6, at.z + Math.sin(a) * d, (Math.random() - 0.5) * 2.5, 2 + Math.random() * 4, (Math.random() - 0.5) * 2.5,
        Math.random() < 0.5 ? 0xff8a30 : 0xffb050, 0.07, 1.6 + Math.random() * 1.8, -1.2, 1.4); }
  }
  // A column of smoke climbing from the biggest blasts and spreading into a rolling cap, lit from below while it burns.
  mushroom(at, gy, r, hot) {
    const S = this.g.smoke; if (!S) return;
    const top = gy + Math.min(26, 8 + r * 2.2), x = at.x, z = at.z;
    if (hot) this.fx.vortexRing(at, Math.max(2.6, r * 0.72), Math.min(20, 6.5 + r * 1.6), 3.1, { mode: 0 });
    this.fx.add(new THREE.Group(), 2.6, (k, o, dt) => {
      const t = k * 2.6, n = Math.ceil(dt * 40);
      for (let i = 0; i < n; i++) {
        if (t < 1.6) { // the stem: smoke driven straight up, narrow
          const a = Math.random() * 6.28, d = Math.random() * r * 0.25;
          S.emit(x + Math.cos(a) * d, gy + 0.8 + Math.random() * 2, z + Math.sin(a) * d, Math.cos(a) * 0.6, (top - gy) * (0.9 + Math.random() * 0.3), Math.sin(a) * 0.6, Math.random() < 0.5 ? 0x3a3330 : 0x4c433b, 1 + r * 0.2, 1.6 + Math.random(), 1.4, 0.6, 1.2, hot ? 1 - t / 1.6 : 0);
        }
        if (t > 0.5) { // the cap: smoke rolling outward and slightly down from the top
          const a = Math.random() * 6.28, sp = r * (0.6 + Math.random() * 0.8);
          S.emit(x + Math.cos(a) * r * 0.4, top - Math.random() * 1.5, z + Math.sin(a) * r * 0.4, Math.cos(a) * sp, 0.6 + Math.random(), Math.sin(a) * sp, Math.random() < 0.5 ? 0x2e2a28 : 0x46403a, 2 + r * 0.45, 3.5 + Math.random() * 2, 1.6, 0.15, 0.8, hot && t < 1.4 ? 0.6 : 0);
        }
      }
    });
  }

  zone(o) {
    const pos = { ...(o.pos || this.api.target) }, col = o.color ?? elColor(o.els);
    const z = { o, pos, t: 0, tickT: o.delay ? -o.delay : 0, n: 0, extra: [] };
    // Formations draw a circle of glyphs; elemental ground effects a soft disc; vortices a spiral.
    // A formation is a circle of glyphs written in light; every other field is drawn as what it does to the ground.
    const formation = o.style === 'array', taiji = o.style === 'taiji';
    const look = formation || taiji ? null : GROUND[o.style] || GROUND[(o.cycle || o.els || [])[0]] || { tex: 'soft', color: 0x24221e, peak: 0.3 };
    const sfx = this.g.schoolfx, tex = taiji ? taijiTexture(ELEMENTS.fire.css, ELEMENTS.water.css) : formation ? formationTexture(o.sides || 0)
      : look.tex === 'spiral' ? spiralTexture() : look.tex !== 'soft' && sfx ? sfx.groundTex(look.tex) : softTexture();
    z.tint = taiji ? new THREE.Color(0.55, 0.55, 0.55) : formation ? hdr(col, 0.8) : new THREE.Color(look.color);
    z.peak = formation ? 0.5 : taiji ? 0.7 : look.peak; z.formation = formation;
    const map = spinTexture(tex); map.userData.own = true;
    const mat = new THREE.MeshBasicMaterial({ map, color: z.tint, transparent: true, depthWrite: false, blending: look ? THREE.NormalBlending : THREE.AdditiveBlending, opacity: 0, polygonOffset: true, polygonOffsetFactor: -2 });
    z.mesh = groundDecal(mat, o.radius, this.gy, pos.x, pos.z); z.ownMat = [mat];
    // Molten ground glows through its crust; a burning field lights everything round it.
    if (look?.glow) { const gm = new THREE.MeshBasicMaterial({ map: softTexture(), color: hdr(look.glow, 0.9), transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, opacity: 0 });
      z.glow = new THREE.Mesh(z.mesh.geometry, gm); z.glow.position.y = 0.02; z.glow.renderOrder = 3; z.mesh.add(z.glow); z.ownMat.push(gm); }
    if (!o.hidden && (o.style === 'fire' || o.style === 'lava' || (!o.style && (o.els || [])[0] === 'fire'))) sfx?.follow(z.mesh, 0xff7a30, 8 + o.radius * 3, o.radius * 3 + 4);
    // A hidden field still strikes, but draws nothing of its own: the spell that laid it brings its own look.
    this.scene.add(z.mesh); if (o.hidden || z.peak <= 0) z.mesh.visible = false;
    // Array pillars, one per phase.
    if (o.style === 'array' && o.cycle) o.cycle.forEach((el, i) => {
      const a = i / o.cycle.length * Math.PI * 2 - Math.PI / 2, m = new THREE.Mesh(GEO.cyl, solidMat(0x8a847a, ELEMENTS[el].color, 0.025)); // standing stones, a breath of their phase in them
      const px = pos.x + Math.cos(a) * o.radius * 0.86, pz = pos.z + Math.sin(a) * o.radius * 0.86;
      m.scale.set(0.3, 2.4, 0.3); m.position.set(px, 1.2 + this.gy(px, pz), pz); m.castShadow = true; m.userData.base = this.gy(px, pz); m.userData.off = { x: px - pos.x, z: pz - pos.z };
      this.scene.add(m); z.extra.push(m);
    });
    this.zones.push(z);
    return z;
  }
  updateZones(dt) {
    const g = this.g, pl = g.player;
    for (let i = this.zones.length - 1; i >= 0; i--) {
      const z = this.zones[i], o = z.o, R = o.radius;
      z.t += dt;
      // A field follows the aim when the technique says so, or while the player holds it (a steered channel).
      if (o.follow === 'cursor' || z.steer) {
        const t = g.targetClamped, d = Math.hypot(t.x - z.pos.x, t.z - z.pos.z), s = Math.min(d, (z.steer ? 11 : o.speed || 8) * dt);
        if (d > 0.01) {
          z.pos.x += (t.x - z.pos.x) / d * s; z.pos.z += (t.z - z.pos.z) / d * s; z.mesh.userData.conform(z.pos.x, z.pos.z);
          for (const m of z.extra) { const f = m.userData.off; m.position.x = z.pos.x + f.x; m.position.z = z.pos.z + f.z; m.userData.base = this.gy(m.position.x, m.position.z); }
        }
      }
      const fade = Math.min(1, z.t * 5, (o.duration - z.t) * 3);
      z.mesh.material.map.rotation += dt * (o.style === 'whirlpool' || o.style === 'taiji' ? 3 : o.style === 'leafStorm' ? 4 : 0.5);
      z.mesh.material.opacity = Math.max(0, fade) * z.peak;
      if (z.glow) z.glow.material.opacity = Math.max(0, fade) * (0.3 + 0.08 * Math.sin(z.t * 3));
      if (z.extra.length) z.extra.forEach(m => { m.position.y = m.userData.base + 1.2 * Math.max(0, Math.min(1, fade)); });
      this.zoneParticles(z, dt);
      // Continuous effects.
      for (const e of g.enemies) {
        if (!e.alive) continue;
        const dx = z.pos.x - e.pos.x, dz = z.pos.z - e.pos.z, d = Math.hypot(dx, dz);
        if (d > R + e.radius) continue;
        if (o.slow) e.zoneSlow = Math.max(e.zoneSlow, o.slow);
        if (o.pull && d > 0.4 && !e.T.dummy) { const s = Math.min(d, o.pull * dt / Math.sqrt(e.mass)); e.pos.x += dx / d * s; e.pos.z += dz / d * s; }
      }
      if (o.healPlayer && Math.hypot(pl.pos.x - z.pos.x, pl.pos.z - z.pos.z) < R) g.healPlayer(o.healPlayer * dt * g.passive.potency, true);
      // Ticks.
      z.tickT += dt;
      if (z.tickT >= (o.tick || 0.5)) {
        z.tickT -= o.tick || 0.5;
        const els = o.cycle ? [o.cycle[z.n % o.cycle.length]] : o.alternate ? [o.els[z.n % o.els.length]] : o.els;
        z.n++;
        for (const e of this.enemiesIn(z.pos, R)) this.hit(e, { dmg: o.dmg, els, root: o.root, react: o.react, src: z.pos, debuff: o.debuff });
        this.W.affect(z.pos.x, z.pos.z, R * 0.85, els);
        if (o.dmg) this.W.blast(new V3(z.pos.x, this.gy(z.pos.x, z.pos.z) + 1, z.pos.z), R, 0.8 + o.dmg * 0.15, { metal: els.includes('metal') });
        if (o.cycle || o.alternate) { const c = ELEMENTS[els[0]].color; this.fx.shockwave(z.pos, c, R, 0.35); if (z.formation) z.mesh.material.color.copy(hdr(c, 0.8)); }
      }
      if (z.t >= o.duration) { o.onEnd?.(this.api, z.pos); this.dropMesh(z); this.zones.splice(i, 1); }
    }
  }
  // What a field throws up as it lasts, made of its own stuff: rain falling in streaks and splashing, flames and smoke
  // over burning ground, mud bubbling, spray whirled round, leaves torn about, steam rising, frost mist creeping.
  zoneParticles(z, dt) {
    const o = z.o, R = o.radius, P = this.pfx, St = P.streaks, Ch = P.chunks || St, S = this.g.smoke, p = z.pos;
    const s = o.style && o.style !== 'array' ? o.style : (o.cycle ? o.cycle[(z.n + 1) % o.cycle.length] : (o.els || [])[0]) || 'none';
    const rate = { rain: 9, leafStorm: 8, fire: 2.2, lava: 2, steam: 0.8, swamp: 1, mud: 1, whirlpool: 3, vines: 0.8, grove: 0.8, taiji: 3 }[s] ?? 1.2;
    z.acc = (z.acc || 0) + dt * R * R * rate; const n = Math.floor(z.acc); z.acc -= n;
    for (let k = 0; k < n; k++) {
      const a = Math.random() * Math.PI * 2, d = Math.sqrt(Math.random()) * R, x = p.x + Math.cos(a) * d, zz = p.z + Math.sin(a) * d, g0 = this.gy(x, zz);
      const tx = -Math.sin(a), tz = Math.cos(a);
      switch (s) {
        case 'rain': if (St) { St.emit(x + 0.2, g0 + 9, zz, -0.6, -26, 0, 0xcfe0ea, 0.035, 0.34, 0, 0); if (Math.random() < 0.5) St.emit(x, g0 + 0.05, zz, rnd(-1, 1), rnd(1.5, 3), rnd(-1, 1), 0xeaf4fa, 0.04, 0.22, -14, 0); }
          if (Math.random() < 0.02) S?.emit(x, g0 + 0.3, zz, 0, 0.1, 0, 0xdfe6ea, 1.2, 2.5, 1.2, 0, 1); break;
        case 'fire': case 'lava':
          P.emit(x, g0 + 0.1, zz, rnd(-0.3, 0.3), rnd(1.2, 2.6), rnd(-0.3, 0.3), FLAME(), s === 'lava' ? rnd(0.3, 0.6) : rnd(0.5, 0.9), rnd(0.4, 0.7), 1, 1.5, 0.2, KIND.flame);
          if (Math.random() < 0.12) S?.emit(x, g0 + 1, zz, 0, rnd(1, 2), 0, Math.random() < 0.5 ? 0x2e2a28 : 0x4a423c, 0.8, 2.2, 1.2, 0.8, 1.2, 1);
          if (Math.random() < 0.1 && St) St.emit(x, g0 + 0.4, zz, rnd(-1, 1), rnd(2, 4), rnd(-1, 1), 0xff9a40, 0.06, rnd(1, 2), -1, 1.4);
          if (s === 'lava' && Math.random() < 0.15) Ch.emit(x, g0 + 0.05, zz, rnd(-1, 1), rnd(2, 4), rnd(-1, 1), Math.random() < 0.5 ? 0xff6a1a : 0x2a1a12, 0.1, 0.5, -16, 0.2); break;
        case 'swamp': case 'mud': Ch.emit(x, g0 + 0.05, zz, rnd(-0.6, 0.6), rnd(1.5, 3), rnd(-0.6, 0.6), Math.random() < 0.5 ? 0x3a2a18 : 0x4a3824, 0.1, 0.5, -14, 0.2);
          if (Math.random() < 0.12) S?.emit(x, g0 + 0.2, zz, 0, 0.4, 0, 0x7a7a5c, 0.7, 2, 1, 0.2, 1.5); break;
        case 'whirlpool': St?.emit(x, g0 + 0.25, zz, tx * 6 - Math.cos(a) * d, rnd(0.5, 2), tz * 6 - Math.sin(a) * d, Math.random() < 0.6 ? 0xeaf6ff : 0x9fcde8, 0.06, 0.4, -8, 0.5);
          if (Math.random() < 0.15) S?.emit(x, g0 + 0.3, zz, tx * 3, 0.3, tz * 3, 0xe8eef2, 0.8, 1.2, 1.4, 0, 1.5); break;
        case 'leafStorm': Ch.emit(x, g0 + rnd(0.2, 3), zz, tx * 9, 0.5, tz * 9, Math.random() < 0.6 ? 0x3e6a26 : 0x8a7a40, 0.16, 0.5, -1, 0.5);
          if (Math.random() < 0.1) S?.emit(x, g0 + 0.3, zz, tx * 4, 0.4, tz * 4, 0x9a8c74, 0.8, 1, 1.4, 0, 1.5); break;
        case 'steam': S?.emit(x, g0 + 0.2, zz, rnd(-0.2, 0.2), rnd(1, 2), rnd(-0.2, 0.2), 0xe8ecee, rnd(0.6, 1), rnd(1.4, 2), 1.6, 0.6, 1.2); break;
        case 'vines': case 'grove': case 'wood': Ch.emit(x, g0 + rnd(1.5, 3), zz, rnd(-0.5, 0.5), 0, rnd(-0.5, 0.5), Math.random() < 0.6 ? 0x3e6a26 : 0x6a8a30, 0.14, 1.6, -1.5, 2.5);
          if (Math.random() < 0.5) P.emit(x, g0 + rnd(0.2, 1.5), zz, rnd(-0.2, 0.2), 0.3, rnd(-0.2, 0.2), 0xf3e2a6, 0.07, 1.4, 0, 0.5, 0, KIND.glow); break;
        case 'taiji': P.emit(x, g0 + 0.2, zz, 0, 1.5, 0, Math.random() < 0.5 ? 0xff6a2b : 0x4fb6ff, 0.6, 0.5); break;
        case 'water': St?.emit(x, g0 + 0.1, zz, rnd(-0.5, 0.5), rnd(1.5, 3), rnd(-0.5, 0.5), 0xeaf6ff, 0.05, 0.4, -12, 0.2); if (Math.random() < 0.1) S?.emit(x, g0 + 0.3, zz, 0, 0.2, 0, 0xe8eef2, 0.8, 1.6, 1.2, 0, 1.5); break;
        case 'earth': Ch.emit(x, g0 + 0.05, zz, rnd(-0.8, 0.8), rnd(1, 2.5), rnd(-0.8, 0.8), Math.random() < 0.5 ? 0x3a2c20 : 0x55452f, 0.09, 0.4, -16, 0.2); if (Math.random() < 0.12) S?.emit(x, g0 + 0.2, zz, 0, 0.5, 0, 0x8a7c66, 0.8, 1.4, 1.2, 0.1, 1.8); break;
        case 'metal': if (St && Math.random() < 0.5) St.emit(x, g0 + rnd(0.1, 1.2), zz, rnd(-2, 2), rnd(0, 2), rnd(-2, 2), Math.random() < 0.5 ? 0xffffff : 0xffe0b0, 0.05, 0.15, -6, 0.5); break;
        case 'ice': S?.emit(x, g0 + 0.15, zz, rnd(-0.3, 0.3), 0.05, rnd(-0.3, 0.3), 0xe6eef4, rnd(0.6, 1), 1.8, 1.2, -0.15, 1.5); if (St && Math.random() < 0.3) St.emit(x, g0 + 0.3, zz, 0, 0.4, 0, 0xffffff, 0.04, 0.2, 0, 0); break;
        case 'wind': S?.emit(x, g0 + 0.2, zz, tx * 5, 0.3, tz * 5, 0xa89a80, 0.7, 0.9, 1.2, 0, 1.5); break;
        case 'thunder': if (St) St.emit(x, g0 + 0.2, zz, rnd(-6, 6), rnd(1, 4), rnd(-6, 6), Math.random() < 0.5 ? 0xd8d0ff : 0xffffff, 0.05, 0.12, -4, 0.6); break;
        default: P.emit(x, g0 + 0.15, zz, 0, 1.4, 0, o.color ?? elColor(o.els), 0.35, 0.6);
      }
    }
  }

  // Expanding ring (arc 360) or forward arc.
  wave(o) {
    const from = { ...(o.from || this.api.pos) }, dir = norm(o.dir || this.g.player.aim), arc = (o.arc ?? 360) * Math.PI / 180;
    const col = o.color ?? elColor(o.els), phi = Math.atan2(dir.z, dir.x);
    const geo = arc >= Math.PI * 2 - 1e-3 ? new THREE.RingGeometry(0.86, 1, 96) : new THREE.RingGeometry(0.8, 1, 48, 1, -phi - arc / 2, arc);
    geo.rotateX(-Math.PI / 2);
    // The front shows as the lifted band of dust (or spray) it drives before it, not as a ring of light.
    const mesh = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ color: (o.els || [])[0] === 'ice' ? 0x9fb6c4 : o.style === 'wave' || (o.els || [])[0] === 'water' ? 0xe8f0f4 : dustOf(col, 0.25), transparent: true, depthWrite: false, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -2 }));
    mesh.position.set(from.x, this.gy(from.x, from.z) + 0.3, from.z); this.scene.add(mesh);
    if (o.shake) this.g.shake(o.shake);
    const w = { o, from, dir, arc, phi, col, mesh, r: 0.5, hitSet: new Set(), spikeAcc: 0, ownGeo: geo, ownMat: mesh.material };
    // Water stands up: a curling wall of green-blue water with a foaming crest rolls outwards, not a pale ring.
    const el0 = (o.els || [])[0], wet = el0 === 'water' || (o.style === 'wave' && el0 !== 'ice');
    if (wet) {
      const full = arc >= Math.PI * 2 - 1e-3;
      const wg = new THREE.CylinderGeometry(1, 1, 1, full ? 96 : 48, 6, true, full ? 0 : Math.PI / 2 - phi - arc / 2, full ? Math.PI * 2 : arc).translate(0, 0.5, 0);
      const wall = new THREE.Mesh(wg, waterWallMat());
      wall.position.copy(mesh.position).y -= 0.45; wall.renderOrder = 2; this.scene.add(wall);
      w.extra = wall; w.wallGeo = wg; w.ownMat = [mesh.material, wall.material]; w.wallH = Math.min(2.6, 1.1 + (o.width || 1.3) * 0.5);
      mesh.material.color.setHex(0x6c8c98);
    }
    this.waves.push(w);
  }
  updateWaves(dt) {
    for (let i = this.waves.length - 1; i >= 0; i--) {
      const w = this.waves[i], o = w.o;
      w.r += (o.speed || 14) * dt;
      const full = w.arc >= Math.PI * 2 - 1e-3, width = o.width || 1.3;
      const left = Math.max(0, 1 - w.r / o.range);
      w.mesh.scale.set(w.r, 1, w.r); w.mesh.material.opacity = left * (w.extra ? 0.1 : (o.els || [])[0] === 'ice' ? 0.12 : 0.22);
      if (w.extra) {
        // The wall rises in its first metres, then sinks and thins as it spends itself.
        const h = w.wallH * Math.min(1, w.r / 2.5) * (0.35 + 0.65 * Math.sqrt(left));
        w.extra.scale.set(w.r, h, w.r); const u = w.extra.material.uniforms; u.uO.value = Math.min(1, left * 2.2); u.uT.value += dt;
      }
      for (const e of this.g.enemies) {
        if (!e.alive || w.hitSet.has(e)) continue;
        const dx = e.pos.x - w.from.x, dz = e.pos.z - w.from.z, d = Math.hypot(dx, dz);
        if (d > w.r + e.radius || d < w.r - width - e.radius - 1.5) continue;
        if (!full) { let da = Math.atan2(dz, dx) - w.phi; da = Math.atan2(Math.sin(da), Math.cos(da)); if (Math.abs(da) > w.arc / 2 + 0.15) continue; }
        w.hitSet.add(e); this.hit(e, { ...o, src: w.from });
      }
      // The front is made of its own stuff: a wall of water throwing spray, a slop of mud, dust and grit, a line of
      // flame, ice splinters and frost mist, sparks, torn leaves.
      const kind = o.style === 'wave' && (o.els || [])[0] !== 'ice' ? 'water' : o.style === 'mud' ? 'mud' : o.style === 'dust' || o.style === 'spikes' ? 'earth' : (o.els || [])[0] || 'earth';
      const n = Math.ceil(w.r * (full ? 1.6 : 1) * w.arc / Math.PI), P = this.pfx, St = P.streaks, Ch = P.chunks || St, S = this.g.smoke;
      for (let k = 0; k < n; k++) {
        const a = (full ? Math.random() * Math.PI * 2 : w.phi + (Math.random() - 0.5) * w.arc), ca = Math.cos(a), sa = Math.sin(a), x = w.from.x + ca * w.r, z = w.from.z + sa * w.r, g0 = this.gy(x, z);
        const smoke = (c, sz, life) => { if (S && Math.random() < 0.3 && this.fx.take(1)) S.emit(x, g0 + 0.3, z, ca * 3, 0.8, sa * 3, c, sz, life, 1.6, 0.1, 2); };
        switch (kind) {
          case 'water': St?.emit(x, g0 + 0.3 + (w.extra ? w.extra.scale.y * 0.8 : 0), z, ca * rnd(2, 5), rnd(2, 5), sa * rnd(2, 5), Math.random() < 0.6 ? 0xdcecf2 : 0x8ab8cc, 0.09, rnd(0.5, 0.9), -14, 0.2); if (Math.random() < 0.25) smoke(0xb4c4ca, 0.9, 0.9); break;
          case 'mud': Ch.emit(x, g0 + 0.3, z, ca * rnd(2, 4), rnd(3, 6), sa * rnd(2, 4), Math.random() < 0.5 ? 0x3a2a18 : 0x55402a, 0.16, 0.7, -16, 0.3); smoke(0x5a4a38, 0.9, 1); break;
          case 'fire': P.emit(x, g0 + 0.2, z, ca * 2, rnd(1.5, 3), sa * 2, FLAME(), rnd(0.5, 0.8), rnd(0.35, 0.5), 1, 1.5, 0.3, KIND.flame); smoke(0x3a3432, 0.9, 1.6); break;
          case 'ice': St?.emit(x, g0 + 0.3, z, ca * rnd(2, 5), rnd(2, 5), sa * rnd(2, 5), Math.random() < 0.5 ? 0xe8f6ff : 0xa8d8f0, 0.1, rnd(0.4, 0.7), -16, 0.3); if (Math.random() < 0.3) smoke(0xb8c8d2, 0.9, 1.2); break;
          case 'metal': St?.emit(x, g0 + 0.4, z, ca * rnd(4, 8), rnd(2, 5), sa * rnd(4, 8), Math.random() < 0.5 ? 0xffd9a0 : 0xffffff, 0.08, rnd(0.2, 0.4), -14, 0.4); smoke(0x9a8c74, 0.9, 1); break;
          case 'wood': Ch.emit(x, g0 + 0.5, z, ca * rnd(2, 4), rnd(1, 3), sa * rnd(2, 4), Math.random() < 0.6 ? 0x3e6a26 : 0x6a5034, 0.16, rnd(0.8, 1.4), -3, 2); smoke(0x9a8c74, 0.8, 1); break;
          case 'thunder': St?.emit(x, g0 + 0.3, z, ca * rnd(5, 9), rnd(1, 4), sa * rnd(5, 9), Math.random() < 0.5 ? 0xd8d0ff : 0xffffff, 0.06, rnd(0.1, 0.25), -6, 0.6); smoke(0x8a8478, 0.8, 0.8); break;
          case 'wind': Ch.emit(x, g0 + 0.3, z, ca * rnd(5, 8), rnd(0.5, 2), sa * rnd(5, 8), Math.random() < 0.5 ? 0x4a6a2a : 0x7a6e56, 0.14, rnd(0.4, 0.7), -3, 1.5); smoke(0xa89a80, 0.9, 0.9); break;
          default: Ch.emit(x, g0 + 0.2, z, ca * rnd(2, 4), rnd(2, 5), sa * rnd(2, 4), Math.random() < 0.5 ? 0x3a2c20 : 0x6a5a44, 0.12, rnd(0.5, 0.8), -18, 0.3); smoke(0x9a8c74, 1, 1.2);
        }
      }
      // The front breaks what it passes through and marks the ground.
      w.breakAcc = (w.breakAcc || 0) + dt;
      if (w.breakAcc > 0.08) {
        w.breakAcc = 0;
        const m = Math.max(1, Math.ceil(w.r * w.arc / 2.2));
        for (let k = 0; k < m; k++) {
          const a = full ? k / m * Math.PI * 2 : w.phi - w.arc / 2 + (k + 0.5) / m * w.arc, x = w.from.x + Math.cos(a) * w.r, z = w.from.z + Math.sin(a) * w.r;
          this.W.blast(new V3(x, this.gy(x, z) + 0.8, z), 1.7, 1.5 + (o.dmg || 0) * 0.1 * this.g.passive.potency + (o.kb || 0) * 0.4, { metal: (o.els || []).includes('metal') });
          this.W.affect(x, z, 1.4, o.els);
        }
      }
      if (o.style === 'spikes') {
        w.spikeAcc += dt;
        if (w.spikeAcc > 0.05) { w.spikeAcc = 0; const m = Math.ceil(w.r * 1.1); for (let k = 0; k < m; k++) { const a = k / m * Math.PI * 2 + Math.random() * 0.2; this.fx.spike({ x: w.from.x + Math.cos(a) * w.r, z: w.from.z + Math.sin(a) * w.r }, 0x8a6a44, 1.2 + Math.random() * 0.8, 0.35, 0.7); } }
      }
      if (w.r >= o.range) { this.dropMesh(w); w.ownGeo.dispose(); w.wallGeo?.dispose(); this.waves.splice(i, 1); }
    }
  }

  // Something falls from the sky onto a telegraphed circle, then explodes.
  strike(o) {
    const pos = { ...(o.pos || this.api.target) }, col = o.color ?? elColor(o.els), style = o.style || 'orbFall';
    const map = spinTexture(formationTexture(0)); map.userData.own = true;
    const tele = groundDecal(new THREE.MeshBasicMaterial({ map, color: hdr(col, 0.9), transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, opacity: 0 }), o.radius, this.gy, pos.x, pos.z);
    this.scene.add(tele);
    const mesh = strikeMesh(style, col); this.scene.add(mesh);
    const big = style === 'meteor' || style === 'iceSword' || style === 'sword';
    const s = { o, pos, col, tele, mesh, t: 0, delay: o.delay ?? 0.6, h: big ? 20 : 12, side: style === 'meteor' ? 12 : 0, landed: false, base: this.gy(pos.x, pos.z) };
    s.mesh.position.set(pos.x + s.side * 0.4, s.base + s.h, pos.z - s.side);
    this.strikes.push(s);
    // What falls from the sky streaks down: a meteor trails fire and a long column of smoke, a sword cuts a line of air.
    const R = this.pfx.ribbons;
    if (R && style === 'meteor') { R.follow(mesh, { color: 0xff5a14, width: 1.3, length: 10, glow: true, k: 0.55, opacity: 0.45, rise: 1, fade: 0.2 }); R.follow(mesh, { color: 0x2a2420, width: 2.6, length: 22, opacity: 0.45, rise: 1.6, taper: 0.1, fade: 1.6 }); }
    else if (R && (style === 'sword' || style === 'iceSword')) R.follow(mesh, { color: style === 'sword' ? 0xe4ecf2 : 0xd6eefc, width: 0.32, length: 9, opacity: 0.3, fade: 0.25 });
  }
  updateStrikes(dt) {
    for (let i = this.strikes.length - 1; i >= 0; i--) {
      const s = this.strikes[i], o = s.o; s.t += dt;
      if (!s.landed) {
        const k = Math.min(1, s.t / s.delay), e = k * k;
        s.mesh.position.set(s.pos.x + s.side * 0.4 * (1 - e), s.base + s.h * (1 - e), s.pos.z - s.side * (1 - e));
        s.tele.material.opacity = 0.25 + 0.5 * k; s.tele.material.map.rotation += dt * 2;
        if (o.style === 'meteor') { s.mesh.rotation.x += dt * 4; const m = s.mesh.position;
          // A trail of fire streaming off it, thick dark smoke behind that, and burning fragments shed as it falls.
          for (let n = 0; n < 3; n++) this.pfx.emit(m.x + (Math.random() - 0.5) * 1.4, m.y + 1 + Math.random(), m.z + (Math.random() - 0.5) * 1.4, 0, 2, 0, Math.random() < 0.5 ? 0xff6a2a : 0xffb050, 1.0, 0.4, 0, 1, 0.3, KIND.flame);
          this.g.smoke.emit(m.x + (Math.random() - 0.5), m.y + 2.5, m.z + (Math.random() - 0.5), 0, 1, 0, 0x2c2622, 1.8, 2.2, 1.6, 0.3, 1, 1);
          if (Math.random() < 0.5) this.pfx.emit(m.x, m.y, m.z, (Math.random() - 0.5) * 8, 2 + Math.random() * 4, (Math.random() - 0.5) * 8, 0xffc060, 0.14, 1, -14, 0.2, 0, KIND.spark); }
        else if (o.style === 'sword' || o.style === 'iceSword') { if (this.pfx.streaks && Math.random() < 0.35) this.pfx.streaks.emit(s.mesh.position.x + rnd(-0.4, 0.4), s.mesh.position.y + rnd(1, 7), s.mesh.position.z + rnd(-0.4, 0.4), 0, 14, 0, 0xc8d0d8, 0.02, 0.12, 0, 0); }
        else if (Math.random() < 0.6) this.pfx.emit(s.mesh.position.x, s.mesh.position.y + 0.5, s.mesh.position.z, 0, 2, 0, s.col, 0.6, 0.3);
        if (k >= 1) {
          s.landed = true; s.t = 0;
          const style = o.style === 'meteor' ? 'eruption' : o.style === 'iceSword' ? 'frost' : o.style === 'moltenSword' ? 'fire' : 'element';
          this.explode({ ...o, pos: s.pos, style, color: s.col });
          o.onImpact?.(this.api, s.pos);
          if (o.style === 'meteor') { this.fx.pillar(s.pos, 0xff5a18, 7, 0.55, 0.25, 1.2); s.mesh.visible = false; }
          if (o.style === 'orbFall') { this.fx.pillar(s.pos, s.col, 10, 0.8, 0.4); s.mesh.visible = false; }
        }
      } else {
        // Landed swords and pillars linger, then sink.
        const life = o.style === 'iceSword' || o.style === 'sword' ? 1.6 : o.style === 'pillar' ? 1.4 : o.style === 'moltenSword' ? 0.8 : 0.3;
        s.tele.material.opacity = Math.max(0, 0.75 * (1 - s.t / 0.5));
        if (s.t > life * 0.6) s.mesh.position.y -= dt * 8;
        if (s.t >= life) { this.dropMesh(s); this.strikes.splice(i, 1); }
      }
    }
  }

  // A row of eruptions along a direction (vines, bamboo, spikes).
  line(o) {
    const from = { ...(o.from || this.api.pos) }, dir = norm(o.dir || this.g.player.aim), step = o.length / o.count;
    const look = { vine: [0x2e4a22, 0x58e27a], bamboo: [0x6aa04a, 0x9adf6a], ironSpike: [0x8a8070, 0xf3e2a6], spike: [0x7a5a3a, 0xd8a157] }[o.style] || [0x888888, elColor(o.els)];
    for (let i = 0; i < o.count; i++) this.timers.push({ t: i * o.interval, fn: () => {
      const at = { x: from.x + dir.x * (1.4 + step * i), z: from.z + dir.z * (1.4 + step * i) };
      this.explode({ ...o, pos: at, radius: o.radius, style: 'quiet' });
      if (o.style === 'crystal' && this.g.schoolfx) { this.g.schoolfx.crystals(at, { n: 5, size: 2 + Math.random(), spread: 0.6, life: o.life || 3, grow: 0.12 }); this.g.schoolfx.scar(at, 1.4, 'frost', 8); this.matter(at, this.gy(at.x, at.z), 0.8, ['ice'], 0xbfe8ff); return; }
      const mat = matterMat(look[0], 0.8);
      // Vines come up as curling, thorned tendrils, not cones.
      for (let k = 0; k < 3; k++) this.fx.spike(at, look[0], o.style === 'bamboo' ? 2.4 : o.style === 'vine' ? 1.8 + Math.random() * 0.9 : 1.6 + Math.random() * 0.6, o.style === 'bamboo' ? 0.16 : o.style === 'vine' ? 0.16 : 0.28, 0.9, mat,
        o.style === 'bamboo' ? GEO.cyl : o.style === 'vine' ? tendrilGeometry() : GEO.cone);
      this.matter(at, this.gy(at.x, at.z), 0.8, [{ vine: 'wood', bamboo: 'wood', ironSpike: 'metal', spike: 'earth' }[o.style] || (o.els || [])[0] || 'earth'], look[1]);
    } });
  }

  dash(o) {
    const pl = this.g.player, dir = norm(o.dir || pl.aim);
    endDash(pl); pl.dash = { o, dir, speed: o.dist / o.duration, t: o.duration, hitSet: new Set(), trailAcc: 0 };
    pl.invuln = Math.max(pl.invuln, o.duration + 0.15);
    // A charge of fire is a comet: flame pouring back off the body and a tail of fire behind it, the ground lit orange
    // as it passes, and smoke rolling up in its wake.
    const R = this.pfx.ribbons;
    if (o.style === 'flame' && R && pl.mesh) {
      const anchor = new THREE.Object3D(); anchor.position.y = 1.1; pl.mesh.add(anchor); pl.dash.anchor = anchor;
      pl.dash.ribs = [R.follow(anchor, { color: 0xff6a1c, width: 1.5, length: 9, glow: true, k: 0.75, opacity: 0.7, rise: 1.4, fade: 0.35, wobble: 0.3 }),
        R.follow(anchor, { color: 0xffc060, width: 0.5, length: 5, glow: true, k: 0.9, opacity: 0.8, rise: 0.8, fade: 0.25 })];
      this.g.schoolfx?.light(pl.pos, 0xff7a30, 90, 12, o.duration + 0.3, 2);
    }
  }
  updateDash(dt) {
    const pl = this.g.player, d = pl.dash; if (!d) return;
    d.t -= dt; d.trailAcc += dt;
    const nx = pl.pos.x + d.dir.x * d.speed * dt, nz = pl.pos.z + d.dir.z * d.speed * dt;
    if (Math.hypot(nx, nz) < ARENA_RADIUS) { pl.pos.x = nx; pl.pos.z = nz; }
    pl.vel?.set?.(0, 0, 0);
    for (const e of this.enemiesIn(pl.pos, 1.3)) if (!d.hitSet.has(e)) { d.hitSet.add(e); this.hit(e, { ...d.o, kb: 4, src: pl.pos }); }
    this.W.blast(new V3(pl.pos.x, pl.pos.y + 1, pl.pos.z), 1.4, 4.5);
    // Dust torn up from under the feet, the air streaming past, and a little of the technique's own stuff shed behind.
    const g0 = this.gy(pl.pos.x, pl.pos.z), St = this.pfx.streaks;
    if (this.fx.take(1)) this.g.smoke.emit(pl.pos.x - d.dir.x * 0.6, g0 + 0.2, pl.pos.z - d.dir.z * 0.6, -d.dir.x * 2 + rnd(-1, 1), 0.6, -d.dir.z * 2 + rnd(-1, 1), 0x9a8c74, 0.8, 1.1, 1.3, 0.1, 2);
    if (St) for (let k = 0; k < 3; k++) St.emit(pl.pos.x + rnd(-0.6, 0.6), pl.pos.y + rnd(0.2, 1.9), pl.pos.z + rnd(-0.6, 0.6), -d.dir.x * 16, 0, -d.dir.z * 16, 0xe8eef2, 0.03, 0.1, 0, 0);
    this.puff(pl.pos.x, pl.pos.y + rnd(0.4, 1.6), pl.pos.z, d.o.els, d.o.color ?? elColor(d.o.els), 0.35);
    if (d.anchor && this.fx.take(1)) this.g.smoke.emit(pl.pos.x - d.dir.x * 1.2, pl.pos.y + 1.2, pl.pos.z - d.dir.z * 1.2, rnd(-0.5, 0.5), 1.6, rnd(-0.5, 0.5), 0x2e2a28, 1.1, 1.6, 1.4, 0.15, 2);
    if (d.anchor) for (let k = 0; k < 8; k++) this.pfx.emit(pl.pos.x + rnd(-0.5, 0.5), pl.pos.y + rnd(0.3, 1.8), pl.pos.z + rnd(-0.5, 0.5), -d.dir.x * rnd(4, 9), rnd(0.5, 2.5), -d.dir.z * rnd(4, 9), FLAME(), rnd(0.5, 0.9), rnd(0.25, 0.45), 1, 1.5, 0.3, KIND.flame);
    if (d.o.trail && d.trailAcc > 0.06) { d.trailAcc = 0; this.zone({ ...d.o.trail, pos: v2(pl.pos.x, pl.pos.z) }); }
    if (d.t <= 0) endDash(pl);
  }

  // Step from where you are to a point at once (shadow steps, swaps, gates): a burst where you left and where you land.
  blink(o) {
    const pl = this.g.player, from = v2(pl.pos.x, pl.pos.z);
    let to = { x: o.to.x, z: o.to.z }; const d = Math.hypot(to.x, to.z), max = ARENA_RADIUS - 2;
    if (d > max) to = { x: to.x * max / d, z: to.z * max / d };
    const col = o.color ?? elColor(o.els);
    // Gone in a rush of displaced air: dust blown out along the ground where you were and where you land.
    for (const p of [from, to]) { this.fx.shockwave(p, col, 2.2, 0.35); this.pfx.dust(p, 1.1, { count: 8, life: 1 }); this.puff(p.x, this.gy(p.x, p.z) + 1, p.z, o.els, col, 0.8); }
    pl.pos.x = to.x; pl.pos.z = to.z; pl.pos.y = this.gy(to.x, to.z) + 0.05; pl.vel?.set?.(0, 0, 0); endDash(pl);
    pl.invuln = Math.max(pl.invuln, o.invuln ?? 0.3);
    return from;
  }
  shield(o) {
    const pl = this.g.player;
    if (pl.shieldEnd) { const f = pl.shieldEnd; pl.shieldEnd = null; f(this.api); }
    pl.shield = o.amount * this.g.passive.potency; pl.shieldT = o.duration; pl.shieldEnd = o.onEnd || null;
    // The ward is a clear shell lit only at its rim, with a breath of its element's colour; its own stuff plays over it.
    const c = new THREE.Color(ELEMENTS[o.el]?.color ?? 0xffffff); c.lerp(new THREE.Color(0xffffff), 0.45);
    pl.shieldMesh.material.uniforms.uColor.value.copy(c.multiplyScalar(0.55)); pl.shieldEl = o.el;
    this.fx.shockwave(pl.pos, ELEMENTS[o.el]?.color ?? 0xffffff, 2.5, 0.4);
  }
  updateShield(dt) {
    const pl = this.g.player;
    if (pl.shield > 0 && Math.random() < 0.5) {
      const a = Math.random() * 6.28, e = rnd(-0.2, 1.2), R = 1.3, x = pl.pos.x + Math.cos(a) * Math.cos(e) * R, y = pl.pos.y + 1.1 + Math.sin(e) * R, z = pl.pos.z + Math.sin(a) * Math.cos(e) * R;
      const P = this.pfx, Ch = P.chunks || P.streaks;
      // Earth wards carry grit round with them, water wards run with water, fire wards burn at the foot; others shed their stuff.
      if (pl.shieldEl === 'earth') Ch.emit(x, y, z, -Math.sin(a) * 3, 0.2, Math.cos(a) * 3, Math.random() < 0.5 ? 0x5a4a36 : 0x3a2c20, 0.1, 0.5, -3, 0.5);
      else if (pl.shieldEl === 'water') P.streaks?.emit(x, y, z, 0, -2, 0, 0xeaf6ff, 0.05, 0.5, -6, 0.5);
      else if (pl.shieldEl === 'fire') P.emit(pl.pos.x + Math.cos(a) * R, this.gy(x, z) + 0.15, pl.pos.z + Math.sin(a) * R, 0, 1.8, 0, FLAME(), 0.4, 0.4, 1, 1.5, 0.2, KIND.flame);
      else this.puff(x, y, z, [pl.shieldEl], ELEMENTS[pl.shieldEl]?.color ?? 0xffffff, 0.3);
    }
    if (pl.shieldT > 0) { pl.shieldT -= dt; if (pl.shieldT <= 0 || pl.shield <= 0) { pl.shield = 0; pl.shieldT = 0; const f = pl.shieldEnd; pl.shieldEnd = null; f?.(this.api); } }
  }

  orbiters(o) {
    const els = o.els && o.els.length ? o.els : ['metal'];
    const items = Array.from({ length: o.count }, (_, i) => {
      const el = els[i % els.length], col = o.mode === 'launch' ? (o.shot?.color ?? ELEMENTS[el].color) : ELEMENTS[el].color;
      const mesh = projectileMesh(o.style, col, o.mode === 'turret' ? 1.4 : 1); this.scene.add(mesh);
      return { el, mesh, a: i / o.count * Math.PI * 2, live: true, cd: (o.interval || 1) * i / o.count };
    });
    this.orbitGroups.push({ o, items, t: 0, launched: 0, nextLaunch: o.hold || 0.8 });
  }
  updateOrbiters(dt) {
    const pl = this.g.player;
    for (let i = this.orbitGroups.length - 1; i >= 0; i--) {
      const grp = this.orbitGroups[i], o = grp.o; grp.t += dt;
      for (const it of grp.items) {
        if (!it.live) continue;
        it.a += dt * (o.mode === 'launch' ? 2.2 : 1.6);
        const R = o.radius * Math.min(1, grp.t * 4);
        const x = pl.pos.x + Math.cos(it.a) * R, z = pl.pos.z + Math.sin(it.a) * R;
        it.mesh.position.set(x, pl.pos.y + 1.4 + Math.sin(grp.t * 3 + it.a) * 0.2, z);
        if (o.mode === 'launch') it.mesh.rotation.y = Math.atan2(Math.cos(it.a + Math.PI / 2), Math.sin(it.a + Math.PI / 2)) + Math.PI;
        else {
          it.cd -= dt;
          if (it.cd <= 0) {
            const tgt = this.nearestN({ x, z }, o.range || 12, 1)[0];
            if (tgt) { it.cd = o.interval || 0.8; this.projectile({ ...o.shotFor(it.el), from: { x, z }, y: it.mesh.position.y, toward: tgt.pos }); }
          }
        }
        if (!PHYSICAL.has(o.style) && Math.random() < 0.3) this.pfx.emit(x, it.mesh.position.y, z, 0, 0.5, 0, ELEMENTS[it.el].color, 0.25, 0.3, 0, 0, 0.05, KIND.glow);
      }
      if (o.mode === 'launch' && grp.t >= grp.nextLaunch && grp.launched < grp.items.length) {
        grp.nextLaunch += o.interval || 0.07;
        const it = grp.items[grp.launched++], from = { x: it.mesh.position.x, z: it.mesh.position.z };
        const targets = this.nearestN(pl.pos, 22, 12), tgt = targets.length ? targets[(grp.launched - 1) % targets.length] : null;
        const y = it.mesh.position.y;
        const dir = tgt ? { x: tgt.pos.x - from.x, y: tgt.pos.y + tgt.height * 0.5 - y, z: tgt.pos.z - from.z } : { x: this.g.aim3.x + (Math.random() - 0.5) * 0.3, y: this.g.aim3.y, z: this.g.aim3.z + (Math.random() - 0.5) * 0.3 };
        this.projectile({ ...o.shot, from, y, dir });
        it.live = false; this.scene.remove(it.mesh);
      }
      const over = o.mode === 'launch' ? grp.launched >= grp.items.length : grp.t >= o.duration;
      if (over) { for (const it of grp.items) this.scene.remove(it.mesh); this.orbitGroups.splice(i, 1); }
    }
  }

  summon(o) {
    const pos = { ...(o.pos || this.api.target) }, mesh = summonMesh(o.style), sc = o.scale || 1;
    mesh.position.set(pos.x, this.gy(pos.x, pos.z), pos.z); mesh.scale.setScalar(0.01); this.scene.add(mesh);
    if (mesh.userData.tint) mesh.traverse(m => { if (m.material) { m.material = m.material.clone(); m.material.color.copy(hdr(o.color ?? elColor(o.els), 2)); } });
    // A called figure wears the colour of what called it in its sash.
    if (mesh.userData.figure) mesh.userData.figure.sash.material.color.set(o.color ?? elColor(o.els)).multiplyScalar(0.7);
    this.fx.shockwave(pos, o.style === 'volcano' ? 0xff6a2b : 0x58e27a, 3 * sc);
    this.summons.push({ o, pos, mesh, t: 0, acc: 0, sc });
  }
  updateSummons(dt) {
    for (let i = this.summons.length - 1; i >= 0; i--) {
      const s = this.summons[i], o = s.o, b = s.mesh.position.y; s.t += dt; s.acc += dt;
      const grow = Math.min(1, s.t * 3), shrink = Math.min(1, (o.duration - s.t) * 2);
      s.mesh.scale.setScalar(Math.max(0.01, s.sc * (1 - (1 - grow) ** 3) * Math.max(0, shrink)));
      if (o.style === 'burningTree' && Math.random() < 0.7) this.pfx.emit(s.pos.x + (Math.random() - 0.5) * 1.5, b + 1.5 + Math.random() * 2, s.pos.z + (Math.random() - 0.5) * 1.5, 0, 2.5, 0, Math.random() < 0.5 ? 0xff6a2b : 0xffc040, 0.9, 0.5, 0, 1);
      if (o.style === 'volcano' && Math.random() < 0.8) this.pfx.emit(s.pos.x + (Math.random() - 0.5) * 0.8, b + 2.6, s.pos.z + (Math.random() - 0.5) * 0.8, (Math.random() - 0.5) * 2, 5, (Math.random() - 0.5) * 2, Math.random() < 0.6 ? 0xff6a2b : 0x553322, 1.2, 0.7, -6, 0.5);
      if (o.style === 'spirit') { const F = s.mesh.userData.figure, e = this.nearestN(s.pos, 20, 1)[0];
        // It turns to the nearest beast and its casting hand comes up each time it acts; mist curls round its feet.
        if (e) F.body.rotation.y = Math.atan2(e.pos.x - s.pos.x, e.pos.z - s.pos.z); F.rig.armL.rotation.x = -1.4 * Math.max(0, 1 - s.acc / 0.25);
        F.rig.ribbon.rotation.x = 0.2 + Math.sin(s.t * 3) * 0.1; if (Math.random() < 0.4) this.g.smoke?.emit(s.pos.x + (Math.random() - 0.5) * 1.2, b + 0.1, s.pos.z + (Math.random() - 0.5) * 1.2, (Math.random() - 0.5) * 0.3, 0.1, (Math.random() - 0.5) * 0.3, 0xeef1f2, 0.6, 1.6, 2, 0.05, 1.8, 0); if (Math.random() < 0.5) this.pfx.emit(s.pos.x + (Math.random() - 0.5), b + 1 + Math.random() * 1.6, s.pos.z + (Math.random() - 0.5), 0, 0.8, 0, o.color ?? elColor(o.els), 0.5, 0.6); }
      if (o.style === 'tree' && Math.random() < 0.3) this.pfx.emit(s.pos.x + (Math.random() - 0.5) * 3, b + 2 + Math.random() * 2, s.pos.z + (Math.random() - 0.5) * 3, 0, -0.6, 0, 0x8fffa0, 0.4, 1.5);
      if (s.acc >= o.interval && s.t > 0.3) { s.acc = 0; o.act(this.api, s); }
      if (s.t >= o.duration) { this.scene.remove(s.mesh); if (s.mesh.userData.figure) s.mesh.traverse(m => { if (m.isMesh) { m.geometry.dispose(); m.material.map?.dispose(); m.material.dispose(); } }); if (s.mesh.userData.tint) s.mesh.traverse(m => { m.material?.dispose?.(); if (m.userData.ownGeo) m.geometry.dispose(); }); this.summons.splice(i, 1); }
    }
  }

  update(dt) {
    for (let i = this.timers.length - 1; i >= 0; i--) { const t = this.timers[i]; t.t -= dt; if (t.t <= 0) { this.timers.splice(i, 1); t.fn(this.api); } }
    this.updateDash(dt); this.updateShield(dt);
    this.updateProjectiles(dt); this.updateHostile(dt); this.updateZones(dt); this.updateWaves(dt);
    this.updateStrikes(dt); this.updateOrbiters(dt); this.updateSummons(dt);
  }
}

function summonMesh(style) {
  const g = new THREE.Group();
  const add = (geo, mat, s, p) => { const m = new THREE.Mesh(geo, mat); m.scale.set(...s); m.position.set(...p); m.castShadow = true; g.add(m); return m; };
  if (style === 'volcano') {
    add(new THREE.ConeGeometry(1, 1, 9, 1, true), solidMat(0x3a2a22), [2.6, 2.6, 2.6], [0, 1.3, 0]);
    add(GEO.cyl, glowMat(0xff6a2b, 2), [0.7, 0.2, 0.7], [0, 2.45, 0]);
  } else if (style === 'spirit') {
    // A called spirit, shikigami or double: a robed cultivator like you, standing in a curl of mist, not a glow.
    const F = createPlayer({ add() {} }); F.aura.visible = false; F.shieldMesh.visible = false;
    F.body.position.y = 0; g.add(F.body); g.userData.figure = F;
  } else {
    const burning = style === 'burningTree';
    add(GEO.cyl, solidMat(0x5a3a22), [0.28, 2.6, 0.28], [0, 1.3, 0]);
    const leaf = burning ? solidMat(0x3a1a0e, 0xff4a10, 0.9) : solidMat(0x3aa85a, 0x2a8a4a, 0.5);
    add(GEO.ico, leaf, [1.5, 1.2, 1.5], [0, 2.9, 0]); add(GEO.ico, leaf, [1.1, 0.9, 1.1], [0.6, 3.6, 0.2]); add(GEO.ico, leaf, [1, 0.8, 1], [-0.6, 3.4, -0.3]);
    if (!burning) add(GEO.sphere, glowMat(0xb0ffc0, 2), [0.25, 0.25, 0.25], [0, 3.2, 0.9]);
  }
  return g;
}
