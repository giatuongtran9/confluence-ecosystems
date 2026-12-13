// Spirit Root Trial: a third-person cultivation sandbox in a destructible mountain valley, built with Three.js.
import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { Particles, Smoke, Streaks, Transients, GEO, hdr } from './vfx.js';
import { HazePass, LensPass } from './realism.js';
import { createPlayer, setPlayerRoots, updatePlayerVisuals, createEnemy, updateEnemy, ARENA_RADIUS } from './actors.js';
import { World, WATER, SUN_DIR, FOG_COLOR, skyMaterial } from './world.js';
import { Combat } from './combat.js';
import { UI } from './ui.js';
import { kitFor } from './kits.js';
import { SPELL_KEYS } from './spells.js';
import { ChannelFX } from './channel.js';
import { Circles } from './circles.js';
import { SchoolFX } from './schoolfx.js';
import { Great } from './great.js';
import { Arts, ARTS, artCd } from './arts.js';
import { describeRoot } from './roots.js';
import { ELEMENTS, sortRoots } from './elements.js';

const MAX_CAST_RANGE = 30, CHARGE_TIME = 1.2;
// Held techniques. Gathering grows the shot while qi drains; let go and it is loosed with more damage and size.
const GATHER = { primary: { time: 0.9, dmg: 1.5, size: 0.9, drain: 16 }, secondary: { time: 1.1, dmg: 0.8, size: 0.5, drain: 18 } };
const TAP = 0.16, STEER_DRAIN = 7, STEER_MAX = 6;
const V = new THREE.Vector3();

class Game {
  constructor() {
    const renderer = this.renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
    renderer.setPixelRatio(Math.min(devicePixelRatio, 2)); renderer.setSize(innerWidth, innerHeight);
    renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFShadowMap;
    renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = 0.95;
    document.getElementById('app').appendChild(renderer.domElement);

    const scene = this.scene = new THREE.Scene();
    scene.fog = new THREE.FogExp2(FOG_COLOR, 0.0029);
    this.camera = new THREE.PerspectiveCamera(62, innerWidth / innerHeight, 0.1, 3000);
    // Multisampled HDR target so edges stay smooth through the post-processing.
    this.composer = new EffectComposer(renderer, new THREE.WebGLRenderTarget(innerWidth, innerHeight, { type: THREE.HalfFloatType, samples: 4 }));
    this.composer.addPass(new RenderPass(scene, this.camera));
    // Hot air and blasts bend the light behind them, before the glow is added.
    this.haze = new HazePass(this.camera); this.composer.addPass(this.haze);
    this.bloom = new UnrealBloomPass(new THREE.Vector2(innerWidth, innerHeight), 0.45, 0.45, 1.0);
    this.composer.addPass(this.bloom);
    // The lens and the eye: sun shafts, adaptation to flashes, grade, vignette and grain (see realism.js).
    this.lens = new LensPass(this.camera, SUN_DIR); this.composer.addPass(this.lens);
    this.composer.addPass(new OutputPass());

    // Light: the sky itself (as an environment map) for soft fill and reflections, plus the sun.
    const pmrem = new THREE.PMREMGenerator(renderer), skyScene = new THREE.Scene();
    skyScene.add(new THREE.Mesh(new THREE.SphereGeometry(100, 32, 16), skyMaterial()));
    scene.environment = pmrem.fromScene(skyScene, 0.02).texture; scene.environmentIntensity = 0.85;
    scene.add(new THREE.HemisphereLight(0xcfe0ee, 0x4d5536, 0.35));
    const sun = this.sun = new THREE.DirectionalLight(0xfff1dc, 3.2); sun.castShadow = true;
    sun.shadow.mapSize.set(4096, 4096); Object.assign(sun.shadow.camera, { left: -55, right: 55, top: 55, bottom: -55, near: 1, far: 220 });
    sun.shadow.bias = -0.0004; sun.shadow.normalBias = 0.05; sun.shadow.radius = 2.5;
    scene.add(sun, sun.target);

    this.world = new World(scene, renderer);
    this.particles = new Particles(scene); this.transients = new Transients(scene); this.smoke = this.particles.smoke = new Smoke(scene);
    this.particles.ground = this.transients.ground = (x, z) => this.world.floorAt(x, z);
    // Sparks streak and bounce; flames shimmer the air; smoke is lit by the sun and soft against the ground.
    this.particles.streaks = new Streaks(scene); this.particles.streaks.ground = this.smoke.ground = this.particles.ground;
    this.particles.chunks = new Streaks(scene, 1500, true); this.particles.chunks.ground = this.particles.ground;
    this.particles.haze = this.transients.haze = this.haze; this.smoke.mat.uniforms.uSun.value.copy(SUN_DIR);
    this.chan = new ChannelFX(scene, this.particles, (x, z) => this.world.floorAt(x, z)); this.circles = new Circles(scene, (x, z) => this.world.floorAt(x, z)); this.holds = { primary: null, secondary: null };
    this.player = createPlayer(scene);
    this.enemies = [];
    this.ui = new UI(this);
    this.aim3 = { x: 0, y: 0, z: -1 };
    this.combat = new Combat(this); this.schoolfx = new SchoolFX(this); this.great = new Great(this); this.arts = new Arts(this);
    // Blast fronts roll dust, spikes throw dirt, and flashes and beams light the ground through the effect lamps.
    this.transients.smoke = this.smoke; this.transients.chunks = this.particles.chunks; this.transients.light = (...a) => this.schoolfx.light(...a);
    // Techniques that darken the sky ask for it here; the darkest wish wins, and it lifts when they let go.
    this.sunBase = this.sun.intensity; this.envBase = scene.environmentIntensity; this.dims = new Map();
    this.target = { x: 0, z: -8 }; this.targetClamped = { x: 0, z: -8 };
    this.cooldowns = { primary: 0, secondary: 0, ultimate: 0 };
    for (const a of ARTS) this.cooldowns[artCd(a.id)] = 0;
    for (let i = 0; i < SPELL_KEYS.length; i++) this.cooldowns[`spell${i}`] = 0;
    this.input = { keys: new Set(), lmb: false, rmb: false };
    this.yaw = 0; this.pitch = -0.12; this.firstPerson = false;
    this.time = 0; this.shakeAmt = 0; this.paused = true; this.mode = null; this.wave = 0;
    this.stats = { kills: 0, reactions: 0, damage: 0, dps: 0 }; this.dpsWindow = [];
    this.reticle = new THREE.Mesh(GEO.ring, new THREE.MeshBasicMaterial({ color: new THREE.Color(1.4, 1.3, 1.1), transparent: true, opacity: 0.7, depthWrite: false }));
    this.reticle.scale.setScalar(0.5); scene.add(this.reticle);
    this.chargeRings = [];
    this.setRoots(['fire']);
    this.player.pos.set(0, this.world.floorAt(0, 6), 6);
    this.quality = 0; this.bindInput(); this.resize();
    addEventListener('resize', () => this.resize());
    this.ui.showSelect(false);
    this.last = performance.now();
    renderer.setAnimationLoop(() => this.frame());
  }

  setRoots(roots) {
    this.roots = sortRoots(roots);
    this.kit = kitFor(this.roots); this.kitState = {};
    const d = describeRoot(this.roots);
    this.passive = d.passive;
    this.player.qiRegen = 9 * (this.passive.qiRegen || 1);
    setPlayerRoots(this.player, this.roots); this.chan.setRoots(this.roots);
    this.ui.setKit(this.kit, d);
    for (const k in this.cooldowns) this.cooldowns[k] = 0;
  }

  start(mode, roots) {
    for (const e of this.enemies) this.scene.remove(e.mesh);
    this.enemies = []; this.combat.reset(); this.great.reset(); this.arts.reset(); this.dims.clear(); this.ui.clearNumbers(); this.endCharge(false); this.cancelHolds(); this.circles.clear();
    this.world.reset();
    this.setRoots(roots);
    const p = this.player;
    Object.assign(p, { hp: p.maxHp, qi: p.maxQi, shield: 0, shieldT: 0, shieldEnd: null, invuln: 0, dash: null, moveDash: null, dead: false });
    p.pos.set(0, this.world.floorAt(0, 6), 6); p.vel.set(0, 0, 0); p.mesh.visible = true; this.yaw = 0; this.pitch = -0.12;
    this.mode = mode; this.wave = 0; this.nextWaveT = 3; this.spawnQueue = []; this.spawnT = 0;
    this.stats = { kills: 0, reactions: 0, damage: 0, dps: 0 }; this.dpsWindow = [];
    if (mode === 'sandbox') for (const [x, z] of [[-6, -4], [6, -4], [-11, -11], [11, -11], [0, -9]]) this.addEnemy('dummy', x, z);
    this.ui.hideSelect(); this.paused = false; this.lock();
    if (this.autoQ === undefined) this.autoQ = { t: 0, n: 0, sum: 0, k: 0 };
    this.ui.toast(mode === 'sandbox' ? 'The valley is yours. Break it, burn it, grow it back.' : 'Beast Tide: survive the waves');
  }
  resume(roots) {
    if (sortRoots(roots).join() !== this.roots.join()) { this.setRoots(roots); this.combat.reset(); }
    this.ui.hideSelect(); this.paused = false; this.lock();
  }
  openSelect() {
    if (this.player.dead) return;
    this.paused = true; this.input.lmb = this.input.rmb = false; this.endCharge(false); this.cancelHolds();
    if (document.pointerLockElement) document.exitPointerLock();
    this.ui.showSelect(this.mode != null); this.ui.selected = [...this.roots]; this.ui.renderSelect();
  }
  lock() { this.renderer.domElement.requestPointerLock?.()?.catch?.(() => {}); }
  addEnemy(type, x, z, scale) { const e = createEnemy(this.scene, type, x, z, scale); e.floor = this.world.floorAt(x, z); e.pos.y = e.floor; this.enemies.push(e); return e; }

  // --- input ------------------------------------------------------------------------------------------------------
  bindInput() {
    const cv = this.renderer.domElement, I = this.input;
    addEventListener('keydown', e => {
      if (e.code === 'Tab') { e.preventDefault(); if (this.ui.selectOpen) { if (this.mode) this.resume(this.ui.selected); } else this.openSelect(); return; }
      if (this.paused) return;
      I.keys.add(e.code);
      if (e.repeat) return;
      if (e.code === 'KeyQ') this.beginCharge();
      if (e.code === 'Space') { e.preventDefault(); this.jump(); }
      if (e.code === 'ShiftLeft' || e.code === 'ShiftRight') this.dodge();
      if (e.code === 'KeyV') { this.firstPerson = !this.firstPerson; this.player.firstPerson = this.firstPerson; }
      if (e.code === 'KeyR' && !this.world.mending) { this.great.reset(); this.arts.reset(); this.world.beginMend(); this.ui.toast('The valley mends itself'); }
      const art = ARTS.find(a => a.key === e.code); if (art) this.arts.cast(art.id);
      const si = SPELL_KEYS.indexOf(e.code); if (si >= 0) this.castSpell(si);
      if (e.code === 'KeyG') { this.autoQ = null; this.setQuality((this.quality + 1) % 3, true); }
    });
    addEventListener('keyup', e => { I.keys.delete(e.code); if (e.code === 'KeyQ') this.endCharge(true); });
    addEventListener('blur', () => { I.keys.clear(); I.lmb = I.rmb = false; this.endCharge(false); this.cancelHolds(); });
    document.addEventListener('pointerlockchange', () => { if (!document.pointerLockElement && !this.paused && !this.player.dead) this.openSelect(); });
    cv.addEventListener('contextmenu', e => e.preventDefault());
    addEventListener('mousemove', e => {
      if (document.pointerLockElement !== cv) return;
      this.yaw -= e.movementX * 0.0023; this.pitch = Math.max(-1.25, Math.min(1.0, this.pitch - e.movementY * 0.0023));
    });
    cv.addEventListener('pointerdown', e => {
      if (this.paused) return;
      if (document.pointerLockElement !== cv) { this.lock(); return; }
      if (e.button === 0) { I.lmb = true; this.beginHold('primary'); }
      if (e.button === 2) { I.rmb = true; this.beginHold('secondary'); }
    });
    addEventListener('pointerup', e => { if (e.button === 0) { I.lmb = false; this.endHold('primary', true); } if (e.button === 2) { I.rmb = false; this.endHold('secondary', true); } });
  }

  tryCast(slot, pressed = false, mult = 1, capture = null, size = 1) {
    if (this.paused || this.player.dead) return false;
    const s = this.kit.slots.find(x => x.slot === slot), p = this.player;
    if (this.cooldowns[slot] > 0) return false;
    if (p.qi < s.qi) { if (pressed) this.ui.toast('Not enough qi'); return false; }
    p.qi -= s.qi; this.cooldowns[slot] = s.cd;
    s.cast(mult === 1 && size === 1 && !capture ? this.combat.api : this.scaledApi(mult, size, capture), this.kitState); p.castT = 0.35;
    if (slot !== 'primary' && s.school) { p.mesh.updateMatrixWorld(true); this.schoolfx.sign(s.school, s.form, { hand: p.rig.armL.userData.hand.getWorldPosition(new THREE.Vector3()), dir: new THREE.Vector3(this.aim3.x, this.aim3.y, this.aim3.z), els: this.kit.roots, big: 0.8 }); }
    if (slot !== 'primary') this.particles.burst(p.pos, this.kit.roots.map(e => ELEMENTS[e].color), 16, 4, { y: p.pos.y + 1.2, abs: true, up: 0.6, size: 0.6 });
    return true;
  }
  // A spell from the root's spellbook (E, F, C, X, Z): cast at once, through a circle that opens at the hand.
  castSpell(i) {
    if (this.paused || this.player.dead) return false;
    const s = this.kit.spells[i], p = this.player;
    if (!s || this.cooldowns[s.slot] > 0) return false;
    if (p.qi < s.qi) { this.ui.toast('Not enough qi'); return false; }
    p.qi -= s.qi; this.cooldowns[s.slot] = s.cd;
    s.cast(this.combat.api, this.kitState); p.castT = 0.35;
    p.mesh.updateMatrixWorld(true);
    const hand = p.rig.armL.userData.hand.getWorldPosition(new THREE.Vector3()), dir = new THREE.Vector3(this.aim3.x, this.aim3.y, this.aim3.z);
    // Each school casts in its own way; a spell with no school opens the cultivator's own circle.
    if (s.school) this.schoolfx.sign(s.school, s.form, { hand, dir, els: s.els });
    else this.circles.loose('spell', { at: hand.addScaledVector(dir, 0.4), dir, roots: s.els, size: 0.62, k: 1 });
    this.particles.burst(p.pos, s.els.map(e => ELEMENTS[e].color), 18, 4, { y: p.pos.y + 1.2, abs: true, up: 0.6, size: 0.6 });
    this.shake(0.08);
    return true;
  }
  // A charged or gathered technique: the same technique with more damage, a wider reach and bigger shots.
  // `capture` collects the fields it lays down, so a steered channel can move them.
  scaledApi(m, size = 1, capture = null) {
    const base = this.combat.api, api = Object.create(base);
    const sc = o => ({ ...o, dmg: o.dmg != null ? o.dmg * m : o.dmg, radius: o.radius ? o.radius * (1 + (m - 1) * 0.4) : o.radius,
      size: size !== 1 ? (o.size || 1) * size : o.size, speed: o.speed && size !== 1 ? o.speed * (1 + (size - 1) * 0.25) : o.speed,
      explode: o.explode && { ...o.explode, dmg: (o.explode.dmg || 0) * m, radius: o.explode.radius * (1 + (size - 1) * 0.6) },
      shot: o.shot && { ...o.shot, dmg: o.shot.dmg * m } });
    for (const k of ['projectile', 'explode', 'zone', 'wave', 'strike', 'line', 'orbiters', 'great']) api[k] = o => base[k](sc(o));
    if (capture) api.zone = o => { const z = base.zone(sc(o)); capture.push(z); return z; };
    api.after = (t, fn) => base.after(t, () => fn(api));
    return api;
  }
  // --- held techniques --------------------------------------------------------------------------------------------
  beginHold(slot) {
    if (this.paused || this.player.dead || this.holds[slot]) return;
    const s = this.kit.slots.find(x => x.slot === slot), p = this.player;
    const roots = this.kit.roots;
    if (s.channel === 'instant') {
      // Dashes, shields and guardians: a circle opens on the ground under you.
      if (this.tryCast(slot, true)) this.circles.spawn({ roots, flat: true, at: p.pos, size: 2.4, life: 0.35, draw: 0.14, grow: 0.12, spin: 3, swell: 0.5, fade: 0.4 });
      return;
    }
    if (s.channel === 'steer') {
      const zones = [];
      if (this.tryCast(slot, true, 1, zones)) {
        this.holds[slot] = { slot, kind: 'steer', t: 0, zones, ext: 0 };
        // Each field is laid down by a circle drawn on the ground under it, which follows it as you lead it.
        for (const z of zones) this.circles.spawn({ roots, flat: true, at: new THREE.Vector3(z.pos.x, 0, z.pos.z), follow: z.pos, size: (z.o.radius || 3) * 1.15, life: 0.8, draw: 0.35, grow: 0.3, spin: 1.4, fade: 0.6, alpha: 0.85 });
      }
      return;
    }
    if (p.qi < s.qi) { this.ui.toast('Not enough qi'); return; }
    this.holds[slot] = { slot, kind: 'gather', t: 0, k: 0, released: false, wait: 0 };
  }
  endHold(slot, cast) {
    const h = this.holds[slot]; if (!h) return;
    if (h.kind === 'steer' || !cast) { for (const z of h.zones || []) z.steer = false; this.holds[slot] = null; return; }
    h.released = true; // loosed as soon as the cooldown allows
  }
  cancelHolds() { for (const slot in this.holds) this.endHold(slot, false); }
  updateHolds(dt) {
    const p = this.player;
    for (const slot in this.holds) {
      const h = this.holds[slot]; if (!h) continue;
      const s = this.kit.slots.find(x => x.slot === slot);
      h.t += dt;
      if (h.kind === 'steer') {
        // Lead the field with the aim; holding keeps it alive as long as the qi lasts.
        const live = h.zones.filter(z => this.combat.zones.includes(z));
        if (!live.length) { if (h.t > 0.6) this.holds[slot] = null; continue; }
        const cost = STEER_DRAIN * dt;
        if (p.qi >= cost && h.ext < STEER_MAX) { p.qi -= cost; h.ext += dt; for (const z of live) z.o.duration += dt; }
        for (const z of live) z.steer = true;
        continue;
      }
      const G = GATHER[slot];
      if (!h.released) {
        // Gathering draws qi, but never the cost of the technique itself.
        const cost = G.drain * dt;
        if (h.k < 1 && h.t > TAP && p.qi - s.qi >= cost) { p.qi -= cost; h.k = Math.min(1, h.k + dt / G.time); }
        continue;
      }
      if (this.cooldowns[slot] > 0) { if ((h.wait += dt) > 0.6) this.holds[slot] = null; continue; }
      const k = h.t < TAP ? 0 : h.k, at = this.chanAt ? this.chanAt.clone() : null;
      this.holds[slot] = null;
      const ok = this.tryCast(slot, true, 1 + k * G.dmg, null, 1 + k * G.size);
      if (ok && at) {
        // Loosed through the circle: it flares, and more open one after another along the technique's path.
        const dir = new THREE.Vector3(this.aim3.x, this.aim3.y, this.aim3.z), big = slot === 'primary' ? 1 : 1.35;
        this.circles.loose('hand', { at: at.clone().addScaledVector(dir, 0.45 + 0.45 * k * big), dir, roots: this.kit.roots, size: (0.36 + 0.5 * k) * big, k: 0.4 + 0.6 * k });
      }
      if (ok && k > 0.05) {
        this.shake(0.08 + 0.3 * k);
        if (at) { this.chan.releaseDir = V.set(this.aim3.x, this.aim3.y, this.aim3.z); this.chan.release(at, k, this.transients); }
        if (k >= 1) this.ui.flash(0xfff4d0, 0.06);
      }
    }
  }
  // What the player is doing with their hands this frame, for the pose.
  channelPose() {
    const h = this.holds.primary || this.holds.secondary, pitch = Math.asin(Math.max(-1, Math.min(1, this.aim3.y)));
    if (this.charge) return { kind: 'charge', k: Math.min(1, this.charge.t / CHARGE_TIME), pitch };
    if (h && h.kind === 'steer') return { kind: 'steer', k: 1, pitch };
    if (h && !h.released) return { kind: 'gather', k: h.k, pitch, t: h.t };
    return null;
  }
  drawChannel(t, dt) {
    const p = this.player, c = p.channel;
    if (!c || p.dead) { this.chanAt = null; this.chan.update(t, dt, null, null); this.circles.drop('hand'); this.circles.drop('feet'); return; }
    if (c.kind !== 'gather') this.circles.drop('hand');
    if (c.kind !== 'charge') this.circles.drop('feet');
    p.mesh.updateMatrixWorld(true);
    const hand = p.rig.armL.userData.hand.getWorldPosition(new THREE.Vector3());
    const aim = V.set(this.aim3.x, this.aim3.y, this.aim3.z);
    if (c.kind === 'gather') {
      const big = this.holds.primary ? 1 : 1.35;
      const at = this.chanAt = hand.addScaledVector(aim, 0.16 + 0.3 * c.k * big);
      this.chan.update(t, dt, { at, k: c.t < TAP ? 0 : c.k, big }, null);
      // The casting circle opens in front of the hand, wider and faster as the qi gathers.
      this.circles.hold('hand', { roots: this.kit.roots, at: new THREE.Vector3().copy(at).addScaledVector(aim, 0.45 + 0.45 * c.k * big), dir: aim, size: (0.36 + 0.5 * c.k) * big,
        k: 0.45 + 0.55 * c.k, spin: 1 + 4 * c.k, draw: 0.2, grow: 0.16 });
    } else if (c.kind === 'charge') {
      const at = this.chanAt = hand.add(V.set(0, 0.25 + 0.35 * c.k, 0)), ring = this.chargeRings[0];
      this.chan.update(t, dt, { at, k: c.k, big: 0.95 }, ring ? { from: at.clone(), to: ring.at.clone(), k: c.k } : null);
      // And a circle under your feet, widening as the charge fills.
      this.circles.hold('feet', { roots: this.kit.roots, flat: true, at: p.pos, size: 1.6 + 2.4 * c.k, k: 0.5 + 0.5 * c.k, spin: 0.8 + 2.5 * c.k, draw: 0.35, grow: 0.3 });
    } else {
      const h = this.holds.primary?.kind === 'steer' ? this.holds.primary : this.holds.secondary, z = h.zones.find(q => this.combat.zones.includes(q));
      this.chanAt = hand;
      const to = z ? new THREE.Vector3(z.pos.x, this.world.floorAt(z.pos.x, z.pos.z) + 0.4, z.pos.z) : null;
      this.chan.update(t, dt, { at: hand.clone().addScaledVector(aim, 0.08), k: 0.25, big: 0.8 }, to ? { from: hand.clone(), to, k: 1 } : null);
    }
  }
  beginCharge() {
    const s = this.kit.slots[2];
    if (this.paused || this.player.dead || this.charge || this.cooldowns.ultimate > 0) return;
    if (this.player.qi < s.qi) { this.ui.toast('Not enough qi'); return; }
    this.charge = { t: 0 };
  }
  endCharge(cast) {
    if (!this.charge) return;
    const k = Math.min(1, this.charge.t / CHARGE_TIME); this.charge = null;
    this.chargeRings.forEach((r, i) => this.circles.drop(`sky${i}`, cast ? { swell: 0.5 + i * 0.1, fade: 0.5 } : { fade: 0.25 }));
    this.chargeRings = [];
    if (this.chargeBeam) { this.scene.remove(this.chargeBeam); this.chargeBeam.material.dispose(); this.chargeBeam = null; }
    if (cast && this.tryCast('ultimate', true, 1 + k * 0.6) && k > 0.5) {
      this.shake(0.3 * k); this.ui.flash(0xfff4d0, 0.12 * k);
      const t = this.targetClamped; this.transients.pillar(t, ELEMENTS[this.roots[0]].color, 10, 1.6 * k, 0.45);
    }
  }
  // Formation circles gather in the sky over the target, one more with each stage of the charge; a column of
  // light reaches down as it fills, and at full charge, held a moment longer, it goes off by itself.
  updateCharge(dt) {
    if (!this.charge) return;
    this.charge.t += dt;
    const k = Math.min(1, this.charge.t / CHARGE_TIME), want = 1 + Math.floor(k * 4.99), t = this.targetClamped;
    const cols = this.kit.roots.map(e => ELEMENTS[e].color), gy = this.world.floorAt(t.x, t.z), sky = gy + 9;
    while (this.chargeRings.length < want) {
      // Each stage opens one more circle, in the next of the caster's phases.
      const i = this.chargeRings.length, rr = this.kit.roots, roots = [...rr.slice(i % rr.length), ...rr.slice(0, i % rr.length)];
      const m = this.circles.hold(`sky${i}`, { roots, at: new THREE.Vector3(t.x, sky + i * 1.4, t.z), dir: new THREE.Vector3(0, 1, 0), size: 2.6 + i * 0.9, draw: 0.3, grow: 0.3, spin: i % 2 ? -1.5 : 1.5 });
      this.chargeRings.push(m);
      this.particles.burst({ x: t.x, z: t.z }, cols, 24, 4, { y: sky + i * 1.4, up: 0.1, size: 0.8 });
      this.transients.shockwave({ x: t.x, z: t.z }, cols[i % cols.length], 3 + i, 0.5, sky + i * 1.4 - gy);
    }
    this.chargeRings.forEach((m, i) => {
      const grow = 1 - (1 - Math.min(1, m.t / 0.35)) ** 3;
      this.circles.hold(`sky${i}`, { at: V.set(t.x, sky + i * 1.4 + (1 - grow) * 2, t.z), size: 2.6 + i * 0.9 + Math.sin(this.time * 4 + i) * 0.08, spin: (i % 2 ? -1.5 : 1.5) * (1 + k), k: 0.55 + 0.45 * k });
    });
    // The column of light from the circles to the ground, and the mark it will strike.
    if (!this.chargeBeam) {
      this.chargeBeam = new THREE.Mesh(GEO.cyl, new THREE.MeshBasicMaterial({ color: hdr(cols[0], 1.6), transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, opacity: 0 }));
      this.scene.add(this.chargeBeam);
    }
    const b = this.chargeBeam, w = 0.15 + 1.4 * k * k + (k >= 1 ? Math.sin(this.time * 30) * 0.12 : 0);
    b.scale.set(w, sky - gy, w); b.position.set(t.x, (sky + gy) / 2, t.z); b.material.opacity = 0.08 + 0.3 * k * k;
    if (Math.random() < 0.3 + k) this.particles.emit(t.x + (Math.random() - 0.5) * 2 * w, sky, t.z + (Math.random() - 0.5) * 2 * w, 0, -10 - 10 * k, 0, cols[Math.floor(Math.random() * cols.length)], 0.4, 0.45);
    if (Math.random() < 0.6) this.particles.emit(t.x + (Math.random() - 0.5) * 3, gy + 0.2, t.z + (Math.random() - 0.5) * 3, 0, 4 + k * 6, 0, cols[Math.floor(Math.random() * cols.length)], 0.5, 0.6);
    if (this.charge.t >= CHARGE_TIME + 0.4) this.endCharge(true);
  }
  jump() {
    const p = this.player; if (p.dead) return;
    if (p.onGround) { p.vel.y = 9.5; p.onGround = false; p.jumps = 1; }
    else if (p.jumps < 2) { p.vel.y = 8.5; p.jumps = 2; this.particles.burst(p.pos, this.kit.roots.map(e => ELEMENTS[e].color), 14, 3, { y: p.pos.y + 0.2, abs: true, up: 0.1 }); this.transients.shockwave(p.pos, ELEMENTS[this.roots[0]].color, 1.6, 0.3, p.pos.y - this.world.floorAt(p.pos.x, p.pos.z) + 0.1); }
  }
  dodge() {
    const p = this.player; if (p.dead || p.dashCd > 0 || p.dash) return;
    const w = this.wishDir(); const d = w.lengthSq() > 0 ? w : new THREE.Vector3(-Math.sin(this.yaw), 0, -Math.cos(this.yaw));
    p.moveDash = { t: 0.18 }; p.vel.x = d.x * 26; p.vel.z = d.z * 26; p.dashCd = 0.75; p.invuln = Math.max(p.invuln, 0.25);
  }
  wishDir() {
    const K = this.input.keys, f = new THREE.Vector3(-Math.sin(this.yaw), 0, -Math.cos(this.yaw)), r = new THREE.Vector3(Math.cos(this.yaw), 0, -Math.sin(this.yaw)), w = new THREE.Vector3();
    if (K.has('KeyW') || K.has('ArrowUp')) w.add(f); if (K.has('KeyS') || K.has('ArrowDown')) w.sub(f);
    if (K.has('KeyD') || K.has('ArrowRight')) w.add(r); if (K.has('KeyA') || K.has('ArrowLeft')) w.sub(r);
    return w.lengthSq() ? w.normalize() : w;
  }

  // --- gameplay ---------------------------------------------------------------------------------------------------
  hurtPlayer(dmg, src) {
    const p = this.player;
    if (p.dead || p.invuln > 0 || this.paused) return;
    if (p.shield > 0) { const a = Math.min(p.shield, dmg); p.shield -= a; dmg -= a; this.particles.burst(p.pos, 0xffffff, 6, 3, { y: p.pos.y + 1, abs: true }); }
    if (dmg <= 0) return;
    p.hp -= dmg; p.invuln = 0.2; this.ui.hurt(); this.shake(0.25);
    this.ui.number(p.pos, dmg, '#ff5050', 'hurt');
    if (p.hp <= 0) this.die();
  }
  die() {
    const p = this.player; p.hp = 0; p.dead = true; p.mesh.visible = false; this.endCharge(false); this.cancelHolds();
    this.particles.burst(p.pos, [0xffffff, 0xff5050], 60, 8, { y: p.pos.y + 1, abs: true });
    if (document.pointerLockElement) document.exitPointerLock();
    setTimeout(() => this.ui.death(this.stats, this.wave), 900);
  }
  healPlayer(n, silent = false) {
    const p = this.player; if (p.dead || n <= 0) return;
    p.hp = Math.min(p.maxHp, p.hp + n);
    if (!silent && Math.random() < 0.3) this.particles.emit(p.pos.x + (Math.random() - 0.5), p.pos.y + 1 + Math.random(), p.pos.z + (Math.random() - 0.5), 0, 2, 0, 0x7aff9a, 0.5, 0.6);
  }
  killEnemy(e) {
    e.alive = false; this.stats.kills++;
    this.player.qi = Math.min(this.player.maxQi, this.player.qi + 2);
    this.fallDead(e);
  }
  // A beast dies as a body would: no flash of light. A frozen one shatters; any other topples away from you, hits the
  // ground in a thud of dust, lies a few seconds (smouldering if it was burning) and sinks into the earth.
  fallDead(e) {
    const m = e.mesh, L = e.look || {}, sfx = this.schoolfx, P = this.particles, h = e.height || 2, gy = e.floor;
    e.hpBar.visible = false; e.skin.emissive.setHex(0x000000);
    if (L.frost > 0.5) {
      this.scene.remove(m);
      const c = new THREE.Vector3(e.pos.x, gy + h * 0.5, e.pos.z);
      for (let i = 0; i < 3; i++) sfx.shards(c.clone().add(new THREE.Vector3((Math.random() - 0.5) * e.radius, (Math.random() - 0.4) * h * 0.6, (Math.random() - 0.5) * e.radius)), 10, 1.4 + e.radius * 0.6);
      for (let i = 0; i < 10; i++) this.smoke.emit(c.x, gy + Math.random() * h, c.z, (Math.random() - 0.5) * 2, 0.2, (Math.random() - 0.5) * 2, 0xe6eef4, 0.8 + e.radius * 0.4, 1.6, 2, -0.2, 1.6);
      P.dust(e.pos, e.radius * 1.6, { color: 0xe2e9ee, life: 1.2 });
      return;
    }
    const dir = new THREE.Vector3(e.pos.x - this.player.pos.x, 0, e.pos.z - this.player.pos.z); if (dir.lengthSq() < 1e-4) dir.set(0, 0, -1); dir.normalize();
    const axis = new THREE.Vector3(dir.z, 0, -dir.x), q0 = m.quaternion.clone(), q = new THREE.Quaternion(), burnt = (L.char || 0) > 0.3 || (L.burn || 0) > 0.3;
    const life = 4.2, fallT = 0.55 + h * 0.08; let landed = false;
    this.transients.add(m, life, (k, o, dt) => {
      const t = k * life, f = Math.min(1, t / fallT), ang = f * f * Math.PI * 0.47;
      o.quaternion.copy(q.setFromAxisAngle(axis, ang)).multiply(q0);
      if (f >= 1 && !landed) { landed = true; const at = { x: e.pos.x + dir.x * h * 0.6, z: e.pos.z + dir.z * h * 0.6 };
        P.dust(at, e.radius * 1.4 + h * 0.3, { color: 0x8f826c, life: 1.3 }); this.shake(Math.min(0.25, 0.05 * h)); }
      if (burnt && Math.random() < dt * 12) { const p = o.position, d = Math.random() * h * 0.8;
        this.smoke.emit(p.x + dir.x * d + (Math.random() - 0.5) * 0.5, gy + 0.4, p.z + dir.z * d + (Math.random() - 0.5) * 0.5, 0, 0.8 + Math.random(), 0, Math.random() < 0.5 ? 0x2a2624 : 0x3c3632, 0.5, 2, 2.2, 0.8, 1.2, t < 2 ? 0.5 : 0); }
      if (t > life - 1.4) o.position.y = gy - (t - (life - 1.4)) / 1.4 * (e.radius + 0.6);
    });
  }
  aliveCount() { return this.enemies.filter(e => e.alive && !e.T.dummy).length + (this.spawnQueue?.length || 0); }
  shake(k) { this.shakeAmt = Math.min(1.6, this.shakeAmt + k); }

  updateSpawner(dt) {
    if (this.mode !== 'waves') return;
    const p = this.player.pos;
    if (this.spawnQueue.length) {
      this.spawnT -= dt;
      if (this.spawnT <= 0) {
        this.spawnT = 0.25;
        for (let tries = 0; tries < 12; tries++) {
          const a = Math.random() * Math.PI * 2, r = 24 + Math.random() * 10, x = p.x + Math.cos(a) * r, z = p.z + Math.sin(a) * r;
          if (Math.hypot(x, z) > ARENA_RADIUS - 2 || this.world.isWater(x, z)) continue;
          const [type, scale] = this.spawnQueue.shift(), e = this.addEnemy(type, x, z, scale);
          this.particles.burst(e.pos, 0x9a4aff, 16, 4, { y: 0.5 }); break;
        }
      }
      return;
    }
    if (this.enemies.some(e => e.alive && !e.T.dummy)) return;
    this.nextWaveT -= dt;
    if (this.nextWaveT > 0) return;
    this.wave++; this.nextWaveT = 3;
    const w = this.wave, scale = 1 + (w - 1) * 0.14, q = [];
    for (let i = 0; i < Math.min(26, 5 + w * 2); i++) q.push(['wolf', scale]);
    for (let i = 0; i < (w >= 2 ? Math.min(10, Math.floor(w * 0.8)) : 0); i++) q.push(['spitter', scale]);
    for (let i = 0; i < (w >= 3 ? Math.min(6, Math.floor((w - 1) / 2)) : 0); i++) q.push(['brute', scale]);
    this.spawnQueue = q.sort(() => Math.random() - 0.5);
    this.ui.toast(`Wave ${w}`);
    if (w > 1) this.healPlayer(25);
  }

  // Camera basis and aim: a ray from the camera through the crosshair into the valley.
  updateAim() {
    const p = this.player, cp = Math.cos(this.pitch);
    const fwd = new THREE.Vector3(-Math.sin(this.yaw) * cp, Math.sin(this.pitch), -Math.cos(this.yaw) * cp);
    const right = new THREE.Vector3(Math.cos(this.yaw), 0, -Math.sin(this.yaw));
    const head = new THREE.Vector3(p.pos.x, p.pos.y + 1.65, p.pos.z);
    const cam = this.camPos = this.firstPerson ? head.clone().addScaledVector(fwd, 0.25)
      : head.clone().addScaledVector(fwd, -6.2).addScaledVector(right, 1.35).add(V.set(0, 0.8, 0));
    if (!this.firstPerson) cam.y = Math.max(cam.y, this.world.floorAt(cam.x, cam.z) + 0.6);
    this.camFwd = fwd;
    let hit = this.world.raycast(cam, fwd, 160), best = hit ? hit.dist : Infinity;
    for (const e of this.enemies) {
      if (!e.alive) continue;
      const c = V.set(e.pos.x, e.pos.y + e.height * 0.5, e.pos.z).sub(cam), t = c.dot(fwd);
      if (t > 0 && t < best && c.lengthSq() - t * t < (e.radius + 0.35) ** 2) { best = t; hit = { point: cam.clone().addScaledVector(fwd, t), dist: t, kind: 'enemy' }; }
    }
    const aimPoint = this.aimPoint = hit ? hit.point : cam.clone().addScaledVector(fwd, 90);
    const hand = this.firstPerson ? head : new THREE.Vector3(p.pos.x, p.pos.y + 1.45, p.pos.z).addScaledVector(right, 0.3);
    const a = aimPoint.clone().sub(hand).normalize();
    this.aim3 = { x: a.x, y: a.y, z: a.z };
    const fh = Math.hypot(fwd.x, fwd.z) || 1; p.aim = { x: fwd.x / fh, z: fwd.z / fh };
    let tx = hit ? aimPoint.x : p.pos.x + p.aim.x * MAX_CAST_RANGE, tz = hit ? aimPoint.z : p.pos.z + p.aim.z * MAX_CAST_RANGE;
    this.target = { x: tx, z: tz };
    const d = Math.hypot(tx - p.pos.x, tz - p.pos.z); if (d > MAX_CAST_RANGE) { tx = p.pos.x + (tx - p.pos.x) / d * MAX_CAST_RANGE; tz = p.pos.z + (tz - p.pos.z) / d * MAX_CAST_RANGE; }
    this.targetClamped = { x: tx, z: tz };
    this.reticle.position.set(tx, this.world.floorAt(tx, tz) + 0.12, tz);
  }

  updatePlayer(dt) {
    const p = this.player, I = this.input;
    p.invuln = Math.max(0, p.invuln - dt); p.dashCd = Math.max(0, p.dashCd - dt);
    if (p.moveDash) {
      p.moveDash.t -= dt; if (p.moveDash.t <= 0) p.moveDash = null;
      for (let k = 0; k < 3; k++) this.particles.emit(p.pos.x + (Math.random() - 0.5) * 0.6, p.pos.y + 0.3 + Math.random() * 1.4, p.pos.z + (Math.random() - 0.5) * 0.6, 0, 0.3, 0, ELEMENTS[this.roots[k % this.roots.length]].color, 0.6, 0.35);
    } else if (!p.dash) {
      const w = this.wishDir(), speed = 9 * (this.passive.moveMul || 1), k = 1 - Math.exp(-dt * (p.onGround ? 14 : 4));
      p.vel.x += (w.x * speed - p.vel.x) * k; p.vel.z += (w.z * speed - p.vel.z) * k;
    }
    p.vel.y -= 26 * dt;
    p.pos.addScaledVector(p.vel, dt);
    const r = Math.hypot(p.pos.x, p.pos.z); if (r > ARENA_RADIUS) { p.pos.x *= ARENA_RADIUS / r; p.pos.z *= ARENA_RADIUS / r; }
    const floor = this.world.resolve(p.pos, p.radius, 1.8);
    const wasGround = p.onGround;
    if (p.pos.y <= floor || (wasGround && p.vel.y <= 0 && p.pos.y - floor < 0.45)) { p.pos.y = floor; p.vel.y = 0; p.onGround = true; p.jumps = 0; }
    else p.onGround = false;
    // Walking on water leaves ripples; standing in flames burns unless Fire is one of your roots.
    if (p.onGround && this.world.isWater(p.pos.x, p.pos.z) && Math.hypot(p.vel.x, p.vel.z) > 2 && Math.random() < 0.3) this.transients.shockwave(p.pos, 0xcfe8f0, 1.2, 0.6, 0.02);
    const cell = this.world.cellAt(p.pos.x, p.pos.z);
    if (p.onGround && cell?.state === 1 && !this.roots.includes('fire') && p.invuln <= 0) { p.hp -= 6 * dt; if (Math.random() < 0.05) this.ui.hurt(); if (p.hp <= 0) this.die(); }
    p.qi = Math.min(p.maxQi, p.qi + p.qiRegen * dt);
    for (const s in this.cooldowns) this.cooldowns[s] = Math.max(0, this.cooldowns[s] - dt);
  }

  update(dt) {
    this.time += dt;
    this.updateAim();
    if (!this.player.dead) this.updatePlayer(dt);
    this.updateCharge(dt); this.updateHolds(dt);
    this.combat.update(dt); this.schoolfx.update(); this.great.update(dt); this.arts.update(dt); this.world.updateMend(dt);
    this.world.update(dt, { debris: (piece, sp) => this.debrisHit(piece, sp), flame: (x, y, z) => this.flame(x, y, z) });
    for (const e of this.enemies) if (e.alive) updateEnemy(e, dt, this, this.camera);
    this.enemies = this.enemies.filter(e => e.alive);
    this.updateSpawner(dt);
    this.dpsWindow.push([this.time, this.stats.damage]);
    while (this.dpsWindow.length > 2 && this.time - this.dpsWindow[0][0] > 3) this.dpsWindow.shift();
    const first = this.dpsWindow[0]; this.stats.dps = (this.stats.damage - first[1]) / Math.max(0.5, this.time - first[0]);
    this.applyDims();
  }
  dim(owner, sun = 1, env = sun) { if (sun >= 1 && env >= 1) this.dims.delete(owner); else this.dims.set(owner, [sun, env]); }
  applyDims() {
    let s = 1, e = 1; for (const [a, b] of this.dims.values()) { s = Math.min(s, a); e = Math.min(e, b); }
    this.sun.intensity = this.sunBase * s; this.scene.environmentIntensity = this.envBase * e;
  }
  flame(x, y, z) {
    const P = this.particles, r = Math.random();
    P.emit(x, y + 0.15, z, (Math.random() - 0.5) * 0.4, 1.6 + Math.random() * 1.4, (Math.random() - 0.5) * 0.4, r < 0.5 ? 0xff5a14 : r < 0.85 ? 0xff8a20 : 0xffc040, 0.55 + Math.random() * 0.4, 0.45 + Math.random() * 0.3, -0.5, 0.5, 0.1);
    if (r < 0.15) P.emit(x, y + 0.4, z, (Math.random() - 0.5) * 1.2, 3 + Math.random() * 2, (Math.random() - 0.5) * 1.2, 0xffb040, 0.14, 1.2, 0, 0.6, 0.05);
  }
  // Flying rubble hurts the beasts it hits.
  debrisHit(piece, speed) {
    for (const e of this.enemies) {
      if (!e.alive || e.T.dummy && speed < 8) continue;
      const reach = e.radius + Math.max(piece.size.x, piece.size.z) * 0.5 + 0.2;
      if (Math.hypot(e.pos.x - piece.pos.x, e.pos.z - piece.pos.z) > reach || piece.pos.y < e.pos.y - 0.5 || piece.pos.y > e.pos.y + e.height + 0.5) continue;
      piece.hitCd = 0.5;
      this.combat.hit(e, { dmg: Math.min(45, piece.mass * speed * 0.8 + 4), els: [], kb: 3, src: { x: piece.pos.x - piece.vel.x, z: piece.pos.z - piece.vel.z } });
      return;
    }
  }

  frame() {
    const now = performance.now(), dt = Math.min(0.05, (now - this.last) / 1000); this.last = now;
    if (!this.paused) this.update(dt); else this.updateAim();
    this.autoQuality(dt);
    const t = now / 1000;
    this.player.channel = this.channelPose();
    updatePlayerVisuals(this.player, t, this.paused ? 0 : dt);
    this.drawChannel(t, this.paused ? 0 : dt);
    this.particles.update(this.paused ? 0 : dt); this.transients.update(this.paused ? 0 : dt); this.circles.update(this.paused ? 0 : dt); this.haze.update(this.paused ? 0 : dt); this.lens.update(this.paused ? 0 : dt);
    this.shakeAmt = Math.max(0, this.shakeAmt - dt * 2.5);
    const sh = this.shakeAmt * this.shakeAmt * 0.5;
    this.camera.position.copy(this.camPos).add(V.set((Math.random() - 0.5) * sh, (Math.random() - 0.5) * sh, (Math.random() - 0.5) * sh));
    this.camera.lookAt(this.camPos.clone().add(this.camFwd));
    const p = this.player.pos;
    this.sun.position.set(p.x + SUN_DIR.x * 110, p.y + SUN_DIR.y * 110, p.z + SUN_DIR.z * 110); this.sun.target.position.set(p.x, p.y, p.z);
    this.ui.update(this.paused ? 0 : dt);
    this.composer.render();
  }

  // Graphics quality: resolution, shadow detail and how far grass is drawn.
  setQuality(q, announce = false) {
    const Q = [{ pr: Math.min(devicePixelRatio, 2), sh: 4096, far: 92 }, { pr: 1, sh: 2048, far: 70 }, { pr: 0.75, sh: 1024, far: 45 }][q];
    this.quality = q;
    this.renderer.setPixelRatio(Q.pr); this.composer.setPixelRatio(Q.pr);
    this.sun.shadow.mapSize.set(Q.sh, Q.sh); if (this.sun.shadow.map) { this.sun.shadow.map.dispose(); this.sun.shadow.map = null; }
    this.world.grassFar.value = Q.far; this.lens.shafts = q < 2 ? 1 : 0;
    this.resize();
    if (announce) this.ui.toast(`Graphics: ${['High', 'Medium', 'Low'][q]} · press G to change`);
  }
  // Step quality down once or twice if the first seconds of play run slowly.
  autoQuality(dt) {
    const a = this.autoQ; if (!a || this.paused) return;
    a.t += dt; a.n++;
    if (a.t < 1) { a.sum = 0; a.k = 0; return; }
    a.sum += dt; a.k++;
    if (a.t > 4) { if (a.sum / a.k > 1 / 32 && this.quality < 2) { this.setQuality(this.quality + 1, true); this.autoQ = { t: 0, n: 0, sum: 0, k: 0 }; } else this.autoQ = null; }
  }
  resize() {
    const w = innerWidth, h = innerHeight;
    this.renderer.setSize(w, h); this.composer.setSize(w, h); this.bloom.setSize(w, h);
    this.camera.aspect = w / h; this.camera.updateProjectionMatrix();
    this.particles.mat.uniforms.uScale.value = h * this.renderer.getPixelRatio() / (2 * Math.tan(THREE.MathUtils.degToRad(this.camera.fov / 2)));
    this.smoke.mat.uniforms.uScale.value = this.particles.mat.uniforms.uScale.value;
    this.haze.mat.uniforms.uScale.value = this.particles.mat.uniforms.uScale.value * this.haze.scale;
  }
}

window.game = new Game();
