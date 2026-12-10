// Combat: the primitives that kits call through `api`, hit resolution, element marks and the ten reactions.
import * as THREE from 'three';
import { ELEMENTS, reactionOf } from './elements.js';
import { GEO, glowMat, solidMat, hdr, projectileMesh, strikeMesh, formationTexture, taijiTexture, softTexture, spiralTexture } from './vfx.js';
import { markDuration, ARENA_RADIUS } from './actors.js';

const elColor = (els, fallback = 0xffffff) => (els && els.length ? ELEMENTS[els[0]].color : fallback);
const lerpHex = (a, b, k) => new THREE.Color(a).lerp(new THREE.Color(b), k).getHex();
const v2 = (x, z) => ({ x, z });
const norm = d => { const l = Math.hypot(d.x, d.z) || 1; return { x: d.x / l, z: d.z / l }; };

export class Combat {
  constructor(game) {
    this.g = game; this.scene = game.scene; this.pfx = game.particles; this.fx = game.transients;
    this.reset();
    const self = this, g = game;
    // The interface kits use. Position, aim and target are read live, so delayed callbacks see the current state.
    this.api = {
      get pos() { return v2(g.player.pos.x, g.player.pos.z); },
      get dir() { return { ...g.player.aim }; },
      get target() { return { ...g.targetClamped }; },
      get potency() { return g.passive.potency; },
      projectile: o => self.projectile(o), explode: o => self.explode(o), zone: o => self.zone(o), wave: o => self.wave(o),
      strike: o => self.strike(o), line: o => self.line(o), dash: o => self.dash(o), shield: o => self.shield(o),
      orbiters: o => self.orbiters(o), summon: o => self.summon(o), after: (t, fn) => self.timers.push({ t, fn }),
      heal: n => g.healPlayer(n), nearest: (p, r) => self.nearestN(p, r, 1)[0] || null, nearestN: (p, r, n) => self.nearestN(p, r, n),
      flash: (c, k) => g.ui.flash(c, k), shake: k => g.shake(k),
    };
  }
  reset() {
    for (const list of ['projectiles', 'zones', 'waves', 'strikes', 'summons', 'orbitGroups', 'hostile']) for (const it of this[list] || []) this.dropMesh(it);
    this.projectiles = []; this.zones = []; this.waves = []; this.strikes = []; this.summons = []; this.orbitGroups = []; this.timers = []; this.hostile = [];
  }
  // Remove an effect's meshes; materials made for this one effect (ownMat) are disposed, shared ones are kept.
  dropMesh(it) {
    for (const m of [it.mesh, it.tele, it.extra, it.items?.map(x => x.mesh)].flat()) if (m) this.scene.remove(m);
    for (const m of [it.ownMat, it.tele?.material].flat()) if (m?.dispose) m.dispose();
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
    if (h.freeze) e.frozen = Math.max(e.frozen, h.freeze * sp);
    if (h.slow) { e.slowAmt = e.slowT > 0 ? Math.max(e.slowAmt, h.slow) : h.slow; e.slowT = 2.5; }
    const kb = (h.kb || 0) + (els.includes('earth') ? 2 : 0);
    if (kb && h.src && !e.T.dummy) { const dx = e.pos.x - h.src.x, dz = e.pos.z - h.src.z, d = Math.hypot(dx, dz) || 1; e.kb.x += dx / d * kb * 2.2 / e.mass; e.kb.y += dz / d * kb * 2.2 / e.mass; }
    if (h.heal && dmg) this.g.healPlayer(dmg * h.heal);
    if (dmg > 0) this.dealRaw(e, dmg, ELEMENTS[els[0]]?.css || '#ffffff', false, h.big);
    e.flash = 0.08;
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
    m.position.set(at.x, 1, at.z); m.rotation.set(0, Math.random() * Math.PI, 0.6);
    this.fx.add(m, 0.3, (k, o) => { o.scale.set(3.2 * Math.min(1, k * 4), 0.08, 0.08); o.material.opacity = 1 - k; }, { dispose: true });
  }

  // ---------------------------------------------------------------------------------------------------------------
  // Projectiles
  // ---------------------------------------------------------------------------------------------------------------
  projectile(o) {
    const g = this.g, from = o.from ? { ...o.from } : this.api.pos;
    let dir = o.dir ? norm(o.dir) : o.toward ? norm({ x: o.toward.x - from.x, z: o.toward.z - from.z }) : { ...g.player.aim };
    const color = o.color ?? elColor(o.els, 0xffffff);
    const mesh = projectileMesh(o.style, color, o.size || 1);
    const p = { o, mesh, color, x: from.x + dir.x * (o.lob ? 0 : 0.6), z: from.z + dir.z * (o.lob ? 0 : 0.6), y: o.height ?? 1.2, dir, t: 0, dist: 0,
      pierce: o.pierce || 0, bounce: o.bounce || 0, hitSet: new Set(), delay: o.delay || 0, radius: 0.35 * (o.size || 1) + 0.1 };
    if (o.lob) {
      const to = o.to || this.api.target, d = Math.hypot(to.x - from.x, to.z - from.z);
      p.lob = { fx: from.x, fz: from.z, tx: to.x, tz: to.z, dur: Math.max(0.35, d / (o.speed || 18)), h: 2.5 + d * 0.22, y0: p.y };
    }
    mesh.visible = p.delay <= 0; mesh.position.set(p.x, p.y, p.z);
    this.scene.add(mesh); this.projectiles.push(p);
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
        p.x = L.fx + (L.tx - L.fx) * k; p.z = L.fz + (L.tz - L.fz) * k; p.y = L.y0 * (1 - k) + 4 * L.h * k * (1 - k);
        p.mesh.rotation.x += dt * 8; p.mesh.rotation.z += dt * 5;
        if (k >= 1) { p.y = 0.2; done = true; }
      } else {
        if (o.homing) {
          const tgt = this.nearestN({ x: p.x, z: p.z }, 11, 4, p.hitSet).find(e => (e.pos.x - p.x) * p.dir.x + (e.pos.z - p.z) * p.dir.z > -1);
          if (tgt) {
            const want = Math.atan2(tgt.pos.z - p.z, tgt.pos.x - p.x), cur = Math.atan2(p.dir.z, p.dir.x);
            let d = want - cur; d = Math.atan2(Math.sin(d), Math.cos(d));
            const a = cur + Math.max(-o.homing * dt, Math.min(o.homing * dt, d)); p.dir = { x: Math.cos(a), z: Math.sin(a) };
          }
        }
        const step = (o.speed || 20) * dt;
        p.x += p.dir.x * step; p.z += p.dir.z * step; p.dist += step;
        if (p.dist > (o.range || 20) || Math.hypot(p.x, p.z) > ARENA_RADIUS + 6) done = true;
      }
      // Render position (wobble offsets perpendicular to travel).
      let rx = p.x, rz = p.z;
      if (o.wobble) { const w = o.wobble, s = Math.sin(p.t * w.freq + w.phase) * w.amp * Math.min(1, p.t * 6); rx += -p.dir.z * s; rz += p.dir.x * s; }
      p.mesh.position.set(rx, p.y, rz);
      if (!p.lob) p.mesh.rotation.y = Math.atan2(p.dir.x, p.dir.z);
      if (o.style === 'leaf' || o.style === 'leafBlade') p.mesh.children[0].rotation.y += dt * 18;
      if (o.style === 'rock') p.mesh.children[0].rotation.x += dt * 10;
      this.trail(p, rx, rz, dt);

      if (!p.lob && !done) {
        for (const e of g.enemies) {
          if (!e.alive || p.hitSet.has(e)) continue;
          if (Math.hypot(e.pos.x - rx, e.pos.z - rz) > e.radius + p.radius) continue;
          p.hitSet.add(e);
          this.hit(e, { ...o, src: { x: rx - p.dir.x, z: rz - p.dir.z } });
          this.pfx.burst({ x: rx, z: rz }, p.color, 8, 4, { y: p.y, size: 0.5, life: 0.35 });
          if (o.explode) this.explode({ pos: v2(rx, rz), els: o.els, color: p.color, style: o.style === 'fireball' ? 'fire' : 'small', ...o.explode });
          o.onHit?.(this.api, v2(rx, rz), e);
          if (p.bounce > 0) {
            const next = this.nearestN({ x: rx, z: rz }, 8, 1, p.hitSet)[0];
            if (next) { p.bounce--; p.dir = norm({ x: next.pos.x - rx, z: next.pos.z - rz }); p.dist = Math.max(0, (o.range || 20) - 9); continue; }
          }
          if (p.pierce > 0) { p.pierce--; continue; }
          done = true; break;
        }
      }
      if (done) {
        o.onEnd?.(this.api, v2(p.x, p.z));
        if (p.lob) this.pfx.burst({ x: p.x, z: p.z }, p.color, 10, 4, { size: 0.6 });
        this.scene.remove(p.mesh); this.projectiles.splice(i, 1);
      }
    }
  }
  trail(p, x, z, dt) {
    const s = p.o.style, P = this.pfx, r = () => (Math.random() - 0.5);
    p.trailAcc = (p.trailAcc || 0) + dt;
    const every = s === 'fireball' || s === 'chaos' || s === 'lava' ? 0.012 : 0.025;
    while (p.trailAcc > every) {
      p.trailAcc -= every;
      if (s === 'fireball' || s === 'ember') P.emit(x + r() * 0.3, p.y + r() * 0.3, z + r() * 0.3, r(), 1 + Math.random(), r(), Math.random() < 0.5 ? 0xffb040 : p.color, s === 'ember' ? 0.4 : 0.8, 0.35, 0, 1.5);
      else if (s === 'lava') P.emit(x, p.y, z, r(), 0.5, r(), Math.random() < 0.6 ? 0xff7a2a : 0x553322, 0.7, 0.5, -1, 1);
      else if (s === 'chaos') { const c = p.o.colors ? ELEMENTS[p.o.colors[Math.floor(Math.random() * p.o.colors.length)]].color : 0xffffff; P.emit(x + r() * 0.6, p.y + r() * 0.6, z + r() * 0.6, r() * 2, r() * 2, r() * 2, c, 0.9, 0.5, 0, 2); }
      else if (s === 'rock') P.emit(x + r() * 0.4, p.y - 0.2, z + r() * 0.4, 0, 0, 0, 0x8a7050, 0.5, 0.3, -2);
      else P.emit(x + r() * 0.15, p.y + r() * 0.15, z + r() * 0.15, 0, 0, 0, p.color, s === 'sword' ? 0.45 : 0.5, 0.25, 0, 0);
    }
  }
  hostileShot(e, dmg) {
    const p = this.g.player.pos, d = norm({ x: p.x - e.pos.x, z: p.z - e.pos.z });
    const mesh = new THREE.Mesh(GEO.sphere, glowMat(0x9dff5a, 2)); mesh.scale.setScalar(0.28);
    mesh.position.set(e.pos.x, 0.8, e.pos.z); this.scene.add(mesh);
    this.hostile.push({ mesh, x: e.pos.x, z: e.pos.z, d, t: 0, dmg });
  }
  updateHostile(dt) {
    const pl = this.g.player;
    for (let i = this.hostile.length - 1; i >= 0; i--) {
      const h = this.hostile[i]; h.t += dt; h.x += h.d.x * 11 * dt; h.z += h.d.z * 11 * dt;
      h.mesh.position.set(h.x, 0.8, h.z);
      if (Math.random() < 0.5) this.pfx.emit(h.x, 0.8, h.z, 0, 0, 0, 0x9dff5a, 0.4, 0.3);
      let gone = h.t > 2.5;
      if (!gone && Math.hypot(pl.pos.x - h.x, pl.pos.z - h.z) < pl.radius + 0.3) { this.g.hurtPlayer(h.dmg, null); gone = true; }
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
    const r = o.radius, s = o.style;
    if (s === 'quiet') return;
    if (s === 'chaos') {
      const cols = (o.colors || []).map(e => ELEMENTS[e].color);
      cols.forEach((c, i) => this.fx.shockwave(at, c, r * (0.6 + i * 0.1), 0.5 + i * 0.08));
      P.burst(at, cols.length ? cols : [0xffffff], 160, r * 2.2, { up: 0.8, size: 1.2, life: 1 });
      this.fx.pillar(at, 0xffffff, 14, Math.min(1.6, r * 0.15), 0.6); this.fx.groundFlash(at, 0xffffff, r, 0.5);
      return;
    }
    this.fx.shockwave(at, col, r);
    this.fx.groundFlash(at, col, r * 0.9, 0.3);
    if (s === 'fire' || s === 'lava') P.burst(at, [0xffd070, 0xff6a2b, 0xff3010], 18 + r * 10, r * 2.6, { up: 0.9, size: 1, life: 0.5 });
    else if (s === 'eruption') {
      P.burst(at, [o.color ?? 0xff6a2b, 0xffc040, 0x553322], 50, r * 2.5, { up: 2, size: 1.1, life: 0.9, grav: -16 });
      for (let i = 0; i < 6; i++) this.fx.spike({ x: at.x + Math.cos(i) * r * 0.5, z: at.z + Math.sin(i) * r * 0.5 }, 0x4a3020, 1.8, 0.5, 1.1);
    } else if (s === 'frost') {
      P.burst(at, [0xbfe8ff, 0x4fb6ff, 0xffffff], 70, r * 2, { up: 0.6, size: 0.9, life: 0.8 });
      for (let i = 0; i < 14; i++) { const a = Math.random() * 6.28, d = Math.random() * r; this.fx.spike({ x: at.x + Math.cos(a) * d, z: at.z + Math.sin(a) * d }, 0xbfe8ff, 1 + Math.random() * 1.5, 0.3, 2.2, glowMat(0xbfe8ff, 1.2, 0.85)); }
    } else if (s === 'steam') P.burst(at, [0x9aa8b0, 0x7a98b0], 28, r * 1.6, { up: 1.6, size: 1.1, life: 0.8, grav: 2, drag: 3 });
    else if (s === 'mud') P.burst(at, [0x7a5a3a, 0x5a4028], 40, r * 2, { up: 1.2, size: 1, life: 0.7, grav: -12 });
    else if (s === 'orevein') { P.burst(at, [0xf3e2a6, 0xd8a157], 24, 5, { up: 1 }); for (let i = 0; i < 7; i++) this.fx.spike(at, 0xd8c38a, 1.4 + Math.random(), 0.22, 1, glowMat(0xf3e2a6, 1.4)); }
    else P.burst(at, (o.colors || o.els || []).map(e => ELEMENTS[e].color).concat(col), 14 + r * 8, r * 2.4, { up: 0.8, size: 0.8, life: 0.5 });
  }

  zone(o) {
    const pos = { ...(o.pos || this.api.target) }, col = o.color ?? elColor(o.els);
    const z = { o, pos, t: 0, tickT: o.delay ? -o.delay : 0, n: 0, extra: [] };
    // Formations draw a circle of glyphs; elemental ground effects a soft disc; vortices a spiral.
    const formation = ['array', 'grove', 'vines'].includes(o.style), spiral = ['whirlpool', 'leafStorm'].includes(o.style);
    const tex = o.style === 'taiji' ? taijiTexture(ELEMENTS.fire.css, ELEMENTS.water.css) : formation ? formationTexture(o.sides || 0) : spiral ? spiralTexture() : softTexture();
    z.tint = o.style === 'taiji' ? new THREE.Color(0.55, 0.55, 0.55) : hdr(col, formation ? 1.1 : spiral ? 1 : 0.55);
    z.peak = formation ? 0.6 : spiral ? 0.7 : o.style === 'taiji' ? 0.7 : 0.8;
    const mat = new THREE.MeshBasicMaterial({ map: tex, color: z.tint, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, opacity: 0 });
    z.mesh = new THREE.Mesh(GEO.plane, mat); z.mesh.scale.setScalar(o.radius); z.mesh.position.set(pos.x, 0.05, pos.z);
    z.ownMat = mat; this.scene.add(z.mesh);
    // Array pillars, one per phase.
    if (o.style === 'array' && o.cycle) o.cycle.forEach((el, i) => {
      const a = i / o.cycle.length * Math.PI * 2 - Math.PI / 2, m = new THREE.Mesh(GEO.cyl, solidMat(0x2a2a30, ELEMENTS[el].color, 0.9));
      m.scale.set(0.3, 2.4, 0.3); m.position.set(pos.x + Math.cos(a) * o.radius * 0.86, 1.2, pos.z + Math.sin(a) * o.radius * 0.86); m.castShadow = true;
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
      if (o.follow === 'cursor') { const t = g.target, d = Math.hypot(t.x - z.pos.x, t.z - z.pos.z), s = Math.min(d, (o.speed || 8) * dt); if (d > 0.01) { z.pos.x += (t.x - z.pos.x) / d * s; z.pos.z += (t.z - z.pos.z) / d * s; } }
      const fade = Math.min(1, z.t * 5, (o.duration - z.t) * 3);
      z.mesh.position.set(z.pos.x, 0.05, z.pos.z); z.mesh.rotation.y += dt * (o.style === 'whirlpool' || o.style === 'taiji' ? 3 : o.style === 'leafStorm' ? 4 : 0.5);
      z.mesh.material.opacity = Math.max(0, fade) * z.peak;
      if (z.extra.length) z.extra.forEach(m => { m.position.y = 1.2 * Math.max(0, Math.min(1, fade)); });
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
        for (const e of this.enemiesIn(z.pos, R)) this.hit(e, { dmg: o.dmg, els, root: o.root, react: o.react, src: z.pos });
        if (o.cycle || o.alternate) { const c = ELEMENTS[els[0]].color; this.fx.shockwave(z.pos, c, R, 0.35); if (o.style !== 'taiji') z.mesh.material.color.copy(hdr(c, 1.1)); }
      }
      if (z.t >= o.duration) { o.onEnd?.(this.api, z.pos); this.dropMesh(z); this.zones.splice(i, 1); }
    }
  }
  zoneParticles(z, dt) {
    const o = z.o, R = o.radius, P = this.pfx, p = z.pos, s = o.style, col = o.color ?? elColor(o.els);
    const n = Math.ceil(dt * R * R * (s === 'rain' ? 9 : s === 'leafStorm' ? 10 : 3));
    for (let k = 0; k < n; k++) {
      const a = Math.random() * Math.PI * 2, d = Math.sqrt(Math.random()) * R, x = p.x + Math.cos(a) * d, zz = p.z + Math.sin(a) * d;
      switch (s) {
        case 'rain': P.emit(x, 7, zz, 0, -22, 0, 0x9fd8ff, 0.35, 0.3); break;
        case 'fire': P.emit(x, 0.2, zz, 0, 2 + Math.random() * 2, 0, Math.random() < 0.5 ? 0xff6a2b : 0xffb040, 0.8, 0.5, 0, 1); break;
        case 'lava': P.emit(x, 0.1, zz, 0, 1 + Math.random(), 0, Math.random() < 0.7 ? 0xff5a1a : 0xffc040, 0.6, 0.5, -2); break;
        case 'swamp': case 'mud': P.emit(x, 0.1, zz, 0, 0.6, 0, 0x6a5030, 0.9, 0.8); break;
        case 'whirlpool': { const ta = a + 1.4; P.emit(x, 0.3, zz, Math.cos(ta) * 6 - Math.cos(a) * d, 0.3, Math.sin(ta) * 6 - Math.sin(a) * d, 0x4fb6ff, 0.6, 0.5, 0, 0.5); break; }
        case 'leafStorm': { const ta = a + 1.5, h = Math.random() * 3; P.emit(x, h, zz, Math.cos(ta) * 9, 0.5, Math.sin(ta) * 9, Math.random() < 0.6 ? 0x58e27a : 0xf3e2a6, 0.45, 0.3, 0, 0.5); break; }
        case 'steam': P.emit(x, 0.3, zz, 0, 2, 0, 0x8a98a0, 0.9, 0.7, 1, 1); break;
        case 'vines': case 'grove': P.emit(x, 0.1, zz, 0, 1.2, 0, 0x58e27a, 0.5, 0.6); break;
        case 'taiji': P.emit(x, 0.2, zz, 0, 1.5, 0, Math.random() < 0.5 ? 0xff6a2b : 0x4fb6ff, 0.6, 0.5); break;
        default: P.emit(x, 0.15, zz, 0, 1.4, 0, (o.cycle ? ELEMENTS[o.cycle[(z.n + 1) % o.cycle.length]].color : col), 0.5, 0.6);
      }
    }
  }

  // Expanding ring (arc 360) or forward arc.
  wave(o) {
    const from = { ...(o.from || this.api.pos) }, dir = norm(o.dir || this.g.player.aim), arc = (o.arc ?? 360) * Math.PI / 180;
    const col = o.color ?? elColor(o.els), phi = Math.atan2(dir.z, dir.x);
    const geo = arc >= Math.PI * 2 - 1e-3 ? new THREE.RingGeometry(0.86, 1, 96) : new THREE.RingGeometry(0.8, 1, 48, 1, -phi - arc / 2, arc);
    geo.rotateX(-Math.PI / 2);
    const mesh = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ color: hdr(col, 2), transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide }));
    mesh.position.set(from.x, 0.15, from.z); this.scene.add(mesh);
    if (o.shake) this.g.shake(o.shake);
    this.waves.push({ o, from, dir, arc, phi, col, mesh, r: 0.5, hitSet: new Set(), spikeAcc: 0, ownGeo: geo, ownMat: mesh.material });
  }
  updateWaves(dt) {
    for (let i = this.waves.length - 1; i >= 0; i--) {
      const w = this.waves[i], o = w.o;
      w.r += (o.speed || 14) * dt;
      const full = w.arc >= Math.PI * 2 - 1e-3, width = o.width || 1.3;
      w.mesh.scale.set(w.r, 1, w.r); w.mesh.material.opacity = Math.max(0, 1 - w.r / o.range) * 0.9 + 0.1;
      for (const e of this.g.enemies) {
        if (!e.alive || w.hitSet.has(e)) continue;
        const dx = e.pos.x - w.from.x, dz = e.pos.z - w.from.z, d = Math.hypot(dx, dz);
        if (d > w.r + e.radius || d < w.r - width - e.radius - 1.5) continue;
        if (!full) { let da = Math.atan2(dz, dx) - w.phi; da = Math.atan2(Math.sin(da), Math.cos(da)); if (Math.abs(da) > w.arc / 2 + 0.15) continue; }
        w.hitSet.add(e); this.hit(e, { ...o, src: w.from });
      }
      // Front particles / spikes.
      const n = Math.ceil(w.r * (full ? 2.2 : 1.2) * w.arc / Math.PI);
      for (let k = 0; k < n; k++) {
        const a = (full ? Math.random() * Math.PI * 2 : w.phi + (Math.random() - 0.5) * w.arc), x = w.from.x + Math.cos(a) * w.r, z = w.from.z + Math.sin(a) * w.r;
        const c = o.style === 'wave' ? (Math.random() < 0.4 ? 0xffffff : w.col) : o.style === 'mud' ? 0x7a5a3a : o.style === 'dust' || o.style === 'spikes' ? 0xc8a070 : w.col;
        this.pfx.emit(x, 0.3 + Math.random() * (o.style === 'mud' || o.style === 'wave' ? 1.6 : 0.6), z, Math.cos(a) * 3, 1.5, Math.sin(a) * 3, c, o.style === 'mud' ? 1.1 : 0.7, 0.4, -4, 1);
      }
      if (o.style === 'spikes') {
        w.spikeAcc += dt;
        if (w.spikeAcc > 0.05) { w.spikeAcc = 0; const m = Math.ceil(w.r * 1.1); for (let k = 0; k < m; k++) { const a = k / m * Math.PI * 2 + Math.random() * 0.2; this.fx.spike({ x: w.from.x + Math.cos(a) * w.r, z: w.from.z + Math.sin(a) * w.r }, 0x8a6a44, 1.2 + Math.random() * 0.8, 0.35, 0.7); } }
      }
      if (w.r >= o.range) { this.dropMesh(w); w.ownGeo.dispose(); this.waves.splice(i, 1); }
    }
  }

  // Something falls from the sky onto a telegraphed circle, then explodes.
  strike(o) {
    const pos = { ...(o.pos || this.api.target) }, col = o.color ?? elColor(o.els), style = o.style || 'orbFall';
    const tele = new THREE.Mesh(GEO.plane, new THREE.MeshBasicMaterial({ map: formationTexture(0), color: hdr(col, 1.4), transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, opacity: 0 }));
    tele.position.set(pos.x, 0.07, pos.z); tele.scale.setScalar(o.radius); this.scene.add(tele);
    const mesh = strikeMesh(style, col); this.scene.add(mesh);
    const big = style === 'meteor' || style === 'iceSword' || style === 'sword';
    const s = { o, pos, col, tele, mesh, t: 0, delay: o.delay ?? 0.6, h: big ? 20 : 12, side: style === 'meteor' ? 12 : 0, landed: false };
    s.mesh.position.set(pos.x + s.side * 0.4, s.h, pos.z - s.side);
    this.strikes.push(s);
  }
  updateStrikes(dt) {
    for (let i = this.strikes.length - 1; i >= 0; i--) {
      const s = this.strikes[i], o = s.o; s.t += dt;
      if (!s.landed) {
        const k = Math.min(1, s.t / s.delay), e = k * k;
        s.mesh.position.set(s.pos.x + s.side * 0.4 * (1 - e), s.h * (1 - e), s.pos.z - s.side * (1 - e));
        s.tele.material.opacity = 0.25 + 0.5 * k; s.tele.rotation.y += dt * 2;
        if (o.style === 'meteor') { s.mesh.rotation.x += dt * 4; for (let n = 0; n < 6; n++) this.pfx.emit(s.mesh.position.x + (Math.random() - 0.5), s.mesh.position.y + (Math.random() - 0.5), s.mesh.position.z + (Math.random() - 0.5), 0, 1, 0, Math.random() < 0.5 ? 0xff7a2a : 0xffd070, 2, 0.5, 0, 1); }
        else if (Math.random() < 0.6) this.pfx.emit(s.mesh.position.x, s.mesh.position.y + 0.5, s.mesh.position.z, 0, 2, 0, s.col, 0.6, 0.3);
        if (k >= 1) {
          s.landed = true; s.t = 0;
          const style = o.style === 'meteor' ? 'eruption' : o.style === 'iceSword' ? 'frost' : o.style === 'moltenSword' ? 'fire' : 'element';
          this.explode({ ...o, pos: s.pos, style, color: s.col });
          o.onImpact?.(this.api, s.pos);
          if (o.style === 'meteor') { this.fx.pillar(s.pos, 0xff7a2a, 12, 3, 0.5); s.mesh.visible = false; }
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
    const look = { vine: [0x3a8a3a, 0x58e27a], bamboo: [0x6aa04a, 0x9adf6a], ironSpike: [0x8a8070, 0xf3e2a6], spike: [0x7a5a3a, 0xd8a157] }[o.style] || [0x888888, elColor(o.els)];
    for (let i = 0; i < o.count; i++) this.timers.push({ t: i * o.interval, fn: () => {
      const at = { x: from.x + dir.x * (1.4 + step * i), z: from.z + dir.z * (1.4 + step * i) };
      this.explode({ ...o, pos: at, radius: o.radius, style: 'quiet' });
      const mat = solidMat(look[0], look[1], 0.5);
      for (let k = 0; k < 3; k++) this.fx.spike(at, look[0], o.style === 'bamboo' ? 2.4 : 1.6 + Math.random() * 0.6, o.style === 'bamboo' ? 0.16 : 0.28, 0.9, mat, o.style === 'bamboo' ? GEO.cyl : GEO.cone);
      this.pfx.burst(at, look[1], 8, 3, { up: 1 });
    } });
  }

  dash(o) {
    const pl = this.g.player, dir = norm(o.dir || pl.aim);
    pl.dash = { o, dir, speed: o.dist / o.duration, t: o.duration, hitSet: new Set(), trailAcc: 0 };
    pl.invuln = Math.max(pl.invuln, o.duration + 0.15);
  }
  updateDash(dt) {
    const pl = this.g.player, d = pl.dash; if (!d) return;
    d.t -= dt; d.trailAcc += dt;
    const nx = pl.pos.x + d.dir.x * d.speed * dt, nz = pl.pos.z + d.dir.z * d.speed * dt;
    if (Math.hypot(nx, nz) < ARENA_RADIUS) { pl.pos.x = nx; pl.pos.z = nz; }
    for (const e of this.enemiesIn(pl.pos, 1.3)) if (!d.hitSet.has(e)) { d.hitSet.add(e); this.hit(e, { ...d.o, kb: 4, src: pl.pos }); }
    for (let k = 0; k < 6; k++) this.pfx.emit(pl.pos.x + (Math.random() - 0.5), 0.4 + Math.random() * 1.6, pl.pos.z + (Math.random() - 0.5), 0, 1, 0, Math.random() < 0.5 ? 0xff6a2b : 0xffd070, 1, 0.45, 0, 1);
    if (d.o.trail && d.trailAcc > 0.06) { d.trailAcc = 0; this.zone({ ...d.o.trail, pos: v2(pl.pos.x, pl.pos.z) }); }
    if (d.t <= 0) pl.dash = null;
  }

  shield(o) {
    const pl = this.g.player;
    if (pl.shieldEnd) { const f = pl.shieldEnd; pl.shieldEnd = null; f(this.api); }
    pl.shield = o.amount * this.g.passive.potency; pl.shieldT = o.duration; pl.shieldEnd = o.onEnd || null;
    pl.shieldMesh.material.color.copy(hdr(ELEMENTS[o.el]?.color ?? 0xffffff, 1.2));
    this.fx.shockwave(pl.pos, ELEMENTS[o.el]?.color ?? 0xffffff, 2.5, 0.4, 1);
  }
  updateShield(dt) {
    const pl = this.g.player;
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
        it.mesh.position.set(x, 1.4 + Math.sin(grp.t * 3 + it.a) * 0.2, z);
        if (o.mode === 'launch') it.mesh.rotation.y = Math.atan2(Math.cos(it.a + Math.PI / 2), Math.sin(it.a + Math.PI / 2)) + Math.PI;
        else {
          it.cd -= dt;
          if (it.cd <= 0) {
            const tgt = this.nearestN({ x, z }, o.range || 12, 1)[0];
            if (tgt) { it.cd = o.interval || 0.8; this.projectile({ ...o.shotFor(it.el), from: { x, z }, height: 1.4, toward: tgt.pos }); }
          }
        }
        if (Math.random() < 0.3) this.pfx.emit(x, 1.4, z, 0, 0.5, 0, ELEMENTS[it.el].color, 0.4, 0.3);
      }
      if (o.mode === 'launch' && grp.t >= grp.nextLaunch && grp.launched < grp.items.length) {
        grp.nextLaunch += o.interval || 0.07;
        const it = grp.items[grp.launched++], from = { x: it.mesh.position.x, z: it.mesh.position.z };
        const targets = this.nearestN(pl.pos, 22, 12), tgt = targets.length ? targets[(grp.launched - 1) % targets.length] : null;
        const dir = tgt ? { x: tgt.pos.x - from.x, z: tgt.pos.z - from.z } : { x: pl.aim.x + (Math.random() - 0.5) * 0.5, z: pl.aim.z + (Math.random() - 0.5) * 0.5 };
        this.projectile({ ...o.shot, from, height: 1.4, dir });
        it.live = false; this.scene.remove(it.mesh);
      }
      const over = o.mode === 'launch' ? grp.launched >= grp.items.length : grp.t >= o.duration;
      if (over) { for (const it of grp.items) this.scene.remove(it.mesh); this.orbitGroups.splice(i, 1); }
    }
  }

  summon(o) {
    const pos = { ...(o.pos || this.api.target) }, mesh = summonMesh(o.style), sc = o.scale || 1;
    mesh.position.set(pos.x, 0, pos.z); mesh.scale.setScalar(0.01); this.scene.add(mesh);
    this.fx.shockwave(pos, o.style === 'volcano' ? 0xff6a2b : 0x58e27a, 3 * sc);
    this.summons.push({ o, pos, mesh, t: 0, acc: 0, sc });
  }
  updateSummons(dt) {
    for (let i = this.summons.length - 1; i >= 0; i--) {
      const s = this.summons[i], o = s.o; s.t += dt; s.acc += dt;
      const grow = Math.min(1, s.t * 3), shrink = Math.min(1, (o.duration - s.t) * 2);
      s.mesh.scale.setScalar(Math.max(0.01, s.sc * (1 - (1 - grow) ** 3) * Math.max(0, shrink)));
      if (o.style === 'burningTree' && Math.random() < 0.7) this.pfx.emit(s.pos.x + (Math.random() - 0.5) * 1.5, 1.5 + Math.random() * 2, s.pos.z + (Math.random() - 0.5) * 1.5, 0, 2.5, 0, Math.random() < 0.5 ? 0xff6a2b : 0xffc040, 0.9, 0.5, 0, 1);
      if (o.style === 'volcano' && Math.random() < 0.8) this.pfx.emit(s.pos.x + (Math.random() - 0.5) * 0.8, 2.6, s.pos.z + (Math.random() - 0.5) * 0.8, (Math.random() - 0.5) * 2, 5, (Math.random() - 0.5) * 2, Math.random() < 0.6 ? 0xff6a2b : 0x553322, 1.2, 0.7, -6, 0.5);
      if (o.style === 'tree' && Math.random() < 0.3) this.pfx.emit(s.pos.x + (Math.random() - 0.5) * 3, 2 + Math.random() * 2, s.pos.z + (Math.random() - 0.5) * 3, 0, -0.6, 0, 0x8fffa0, 0.4, 1.5);
      if (s.acc >= o.interval && s.t > 0.3) { s.acc = 0; o.act(this.api, s); }
      if (s.t >= o.duration) { this.scene.remove(s.mesh); this.summons.splice(i, 1); }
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
  } else {
    const burning = style === 'burningTree';
    add(GEO.cyl, solidMat(0x5a3a22), [0.28, 2.6, 0.28], [0, 1.3, 0]);
    const leaf = burning ? solidMat(0x3a1a0e, 0xff4a10, 0.9) : solidMat(0x3aa85a, 0x2a8a4a, 0.5);
    add(GEO.ico, leaf, [1.5, 1.2, 1.5], [0, 2.9, 0]); add(GEO.ico, leaf, [1.1, 0.9, 1.1], [0.6, 3.6, 0.2]); add(GEO.ico, leaf, [1, 0.8, 1], [-0.6, 3.4, -0.3]);
    if (!burning) add(GEO.sphere, glowMat(0xb0ffc0, 2), [0.25, 0.25, 0.25], [0, 3.2, 0.9]);
  }
  return g;
}
