// Spirit Root Trial: a third-person cultivation sandbox in a destructible mountain valley, built with Three.js.
import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { GTAOPass } from 'three/addons/postprocessing/GTAOPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { HDRLoader } from 'three/addons/loaders/HDRLoader.js';
import { loadValleyPBRProps } from './pbrAssets.js';
import { loadCreatures } from './creatures.js';
import { Particles, Smoke, Streaks, Ribbons, Transients, GEO, hdr, soften, loadFlipbooks } from './vfx.js';
import { HazePass, LensPass, CameraPass, installAtmosphere, AirMotes } from './realism.js';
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
import { DuelManager } from './duel.js';
import { describeRoot } from './roots.js';
import { ELEMENTS, sortRoots } from './elements.js';
import { tickStatus, statusVisuals, resetStatus, has, amtOf, takenMul } from './status.js';

// Deliberate, cinematic PvP channeling timings: long enough for dramatic reads & interrupts, with press-again early release.
const MAX_CAST_RANGE = 34, CHARGE_TIME = 5.5;
const GATHER = { primary: { time: 4.0, dmg: 3.4, size: 2.3, drain: 5 }, secondary: { time: 2.8, dmg: 2.3, size: 1.75, drain: 6 } };
const SPELL_CHANNEL = 2.2, ART_CHANNEL = 3.2;
const PARRY_WINDOW = 0.34;
const TAP = 0.16, STEER_DRAIN = 3.5, STEER_MAX = 14;
const V = new THREE.Vector3();

class Game {
  constructor() {
    const renderer = this.renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
    renderer.setPixelRatio(Math.min(devicePixelRatio, 2)); renderer.setSize(innerWidth, innerHeight);
    renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFShadowMap;
    renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = 0.8;
    document.getElementById('app').appendChild(renderer.domElement);

    const scene = this.scene = new THREE.Scene();
    // A darker, heavier afternoon: the haze in the valley is a little grey and a little thicker.
    // Valley haze that lies low, thins with height, blues the far ranges and glows towards the sun (see realism.js).
    installAtmosphere(SUN_DIR, { floor: 0, falloff: 0.012 });
    scene.fog = new THREE.FogExp2(new THREE.Color(FOG_COLOR).multiplyScalar(0.8), 0.0026);
    this.camera = new THREE.PerspectiveCamera(62, innerWidth / innerHeight, 0.1, 3000);
    // Multisampled HDR target so edges stay smooth through the post-processing.
    // It keeps the depth it was drawn with, for the camera's focus and motion blur.
    const target = new THREE.WebGLRenderTarget(innerWidth, innerHeight, { type: THREE.HalfFloatType, samples: 4 });
    target.depthTexture = new THREE.DepthTexture(innerWidth, innerHeight); target.depthTexture.type = THREE.UnsignedIntType;
    this.composer = new EffectComposer(renderer, target);
    this.composer.addPass(new RenderPass(scene, this.camera));
    // The camera: soft focus far off and right at the lens, and motion blur while it turns or rushes (see realism.js).
    this.cameraPass = new CameraPass(this.camera); this.composer.addPass(this.cameraPass);
    // Ground-Truth Ambient Occlusion (GTAO) for realistic contact shadows under buildings, rocks, lanterns, and feet.
    this.gtao = new GTAOPass(scene, this.camera, innerWidth, innerHeight);
    this.gtao.output = GTAOPass.OUTPUT.Default;
    this.gtao.blendIntensity = 0.48;
    this.gtao.updateGtaoMaterial({ radius: 0.45, distanceExponent: 1.5, thickness: 1.4, scale: 1.0, samples: 12, distanceFallOff: 0.9 });
    // GTAO draws the scene again for its depth and normals. Left to itself it draws see-through things too (ground
    // decals, glows, smoke, a fading circle), and the ground under an invisible plane went dark in a hard square.
    // Only solid, depth-writing surfaces may occlude, and not the far ranges (at that depth it only adds banding).
    this.gtao._overrideVisibility = function () {
      const cache = this._visibilityCache;
      this.scene.traverse(o => {
        if (!o.visible) return;
        const m = o.material, clear = m && (Array.isArray(m) ? m.every(x => x.transparent || !x.depthWrite) : m.transparent || !m.depthWrite);
        if (o.isPoints || o.isLine || o.isLine2 || o.isSprite || o.userData.noAO || (o.isMesh && clear)) { o.visible = false; cache.push(o); }
      });
    };
    this.composer.addPass(this.gtao);
    // Hot air and blasts bend the light behind them, before the glow is added.
    this.haze = new HazePass(this.camera); this.composer.addPass(this.haze);
    // Crisp high-threshold bloom: only true incandescent plasma cores bloom while dark soot & flames keep razor contrast.
    this.bloom = new UnrealBloomPass(new THREE.Vector2(innerWidth, innerHeight), 0.34, 0.38, 1.22);
    this.composer.addPass(this.bloom);
    // The lens and the eye: sun shafts, adaptation to flashes, grade, vignette and grain (see realism.js).
    this.lens = new LensPass(this.camera, SUN_DIR); this.composer.addPass(this.lens);
    this.composer.addPass(new OutputPass());

    // Instant procedural sky IBL fallback, upgraded seamlessly to the 2K real mountain HDRI sky once loaded.
    const pmrem = new THREE.PMREMGenerator(renderer), skyScene = new THREE.Scene();
    const skyGeo = new THREE.SphereGeometry(100, 32, 16), skyMat = skyMaterial();
    skyScene.add(new THREE.Mesh(skyGeo, skyMat));
    scene.environment = pmrem.fromScene(skyScene, 0.02).texture; scene.environmentIntensity = 0.7;
    pmrem.dispose(); skyGeo.dispose(); skyMat.dispose();
    new HDRLoader().load('../assets/cultivation/sky.hdr', hdrTex => {
      hdrTex.mapping = THREE.EquirectangularReflectionMapping;
      const pm = new THREE.PMREMGenerator(renderer);
      const envRT = pm.fromEquirectangular(hdrTex);
      if (scene.environment) scene.environment.dispose?.();
      scene.environment = envRT.texture;
      this.envBase = scene.environmentIntensity = 0.74;
      scene.background = hdrTex; scene.backgroundIntensity = 0.72;
      if (this.world?.sky) this.world.sky.visible = false;
      pm.dispose();
    });
    scene.add(new THREE.HemisphereLight(0xb4cbe0, 0x2e3620, 0.3));
    const sun = this.sun = new THREE.DirectionalLight(0xffe4c8, 3.15); sun.castShadow = true;
    sun.shadow.mapSize.set(4096, 4096); Object.assign(sun.shadow.camera, { left: -55, right: 55, top: 55, bottom: -55, near: 1, far: 220 });
    sun.shadow.bias = -0.0003; sun.shadow.normalBias = 0.035; sun.shadow.radius = 2.5;
    scene.add(sun, sun.target);
    this.chargeTime = CHARGE_TIME; this.steerMax = STEER_MAX;

    this.world = new World(scene, renderer);
    loadValleyPBRProps(scene, this.world, renderer);
    this.creaturesReady = loadCreatures();
    this.particles = new Particles(scene); this.transients = new Transients(scene); this.smoke = this.particles.smoke = new Smoke(scene);
    this.particles.ground = this.transients.ground = (x, z) => this.world.floorAt(x, z);
    // Sparks streak and bounce; flames shimmer the air; smoke is lit by the sun and soft against the ground.
    this.particles.streaks = new Streaks(scene); this.particles.streaks.ground = this.smoke.ground = this.particles.ground;
    this.particles.chunks = new Streaks(scene, 1500, true); this.particles.chunks.ground = this.particles.ground;
    // Streaks that follow fast things through the air (see Ribbons in vfx.js).
    this.particles.ribbons = new Ribbons(scene); this.particles.ribbons.camera = this.camera;
    // Dust and pollen hanging in the air round you, lit up when you look toward the sun.
    this.motes = new AirMotes(scene, SUN_DIR);
    loadFlipbooks(this.particles, this.smoke);
    this.particles.haze = this.transients.haze = this.haze; this.smoke.mat.uniforms.uSun.value.copy(SUN_DIR);
    this.chan = new ChannelFX(scene, this.particles, (x, z) => this.world.floorAt(x, z)); this.circles = new Circles(scene, (x, z) => this.world.floorAt(x, z)); this.holds = { primary: null, secondary: null };
    this.player = createPlayer(scene);
    this.enemies = [];
    this.ui = new UI(this);
    this.aim3 = { x: 0, y: 0, z: -1 };
    this.combat = new Combat(this); this.schoolfx = new SchoolFX(this); this.great = new Great(this); this.arts = new Arts(this);
    this.duel = new DuelManager(this);
    // Blast fronts roll dust, spikes throw dirt, and flashes and beams light the ground through the effect lamps.
    this.transients.smoke = this.smoke; this.transients.chunks = this.particles.chunks; this.transients.light = (...a) => this.schoolfx.light(...a);
    // Techniques that darken the sky ask for it here; the darkest wish wins, and it lifts when they let go.
    this.sunBase = this.sun.intensity; this.envBase = scene.environmentIntensity; this.dims = new Map();
    this.target = { x: 0, z: -8 }; this.targetClamped = { x: 0, z: -8 };
    this.cooldowns = { primary: 0, secondary: 0, ultimate: 0 };
    for (const a of ARTS) this.cooldowns[artCd(a.id)] = 0;
    for (let i = 0; i < SPELL_KEYS.length; i++) this.cooldowns[`spell${i}`] = 0;
    this.input = { keys: new Set(), lmb: false, rmb: false };
    this.yaw = 0; this.pitch = -0.12; this.targetYaw = 0; this.targetPitch = -0.12;
    this.lockOn = false; this.lockOffX = 0; this.lockOffY = 0; this.firstPerson = false;
    this.time = 0; this.shakeAmt = 0; this.baseFov = this.camera.fov; this.fovKick = 0; this.paused = true; this.mode = null; this.wave = 0;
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

  start(mode, roots, rivalSpec = 'random') {
    for (const e of this.enemies) { resetStatus(this, e); this.scene.remove(e.mesh); }
    resetStatus(this, this.player);
    this.enemies = []; this.combat.reset(); this.great.reset(); this.arts.reset(); this.duel.clear(); this.dims.clear(); this.ui.clearNumbers(); this.endCharge(false); this.cancelHolds(); this.spellChannel = null; this.circles.clear();
    this.world.reset();
    this.setRoots(roots);
    const p = this.player;
    const isDuel = mode === 'duel';
    Object.assign(p, {
      maxHp: isDuel ? 360 : 120, hp: isDuel ? 360 : 120, qi: p.maxQi,
      shield: 0, shieldT: 0, shieldEnd: null, invuln: 0, dash: null, moveDash: null,
      guarding: false, parryWindow: 0, guardBreakT: 0, stunT: 0, dead: false,
    });
    p.pos.set(0, this.world.floorAt(0, 6), 6); p.vel.set(0, 0, 0); p.mesh.visible = true;
    this.yaw = this.targetYaw = 0; this.pitch = this.targetPitch = isDuel ? -0.06 : -0.12;
    this.lockOn = false; this.lockOffX = 0; this.lockOffY = 0;
    this.mode = mode; this.wave = 0; this.nextWaveT = 3; this.spawnQueue = []; this.spawnT = 0;
    this.stats = { kills: 0, reactions: 0, damage: 0, dps: 0 }; this.dpsWindow = [];
    if (isDuel) {
      this.duel.startMatch(this.roots, rivalSpec);
    } else if (mode === 'sandbox') {
      for (const [x, z] of [[-6, -4], [6, -4], [-11, -11], [11, -11], [0, -9]]) this.addEnemy('dummy', x, z);
    }
    this.ui.hideSelect(); this.paused = false; this.lock();
    if (this.autoQ === undefined) this.autoQ = { t: 0, n: 0, sum: 0, k: 0 };
    if (!isDuel) this.ui.toast(mode === 'sandbox' ? 'The valley is yours. Break it, burn it, grow it back.' : 'Beast Tide: survive the waves');
  }
  resume(roots) {
    if (sortRoots(roots).join() !== this.roots.join()) {
      this.setRoots(roots); this.combat.reset();
      if (this.mode === 'duel') this.duel.startMatch(this.roots, this.duel.rivalSpec || 'random');
    }
    this.ui.hideSelect(); this.paused = false; this.lock();
  }
  openSelect() {
    if (this.player.dead) return;
    this.paused = true; this.input.lmb = this.input.rmb = false; this.endCharge(false); this.cancelHolds(); this.spellChannel = null;
    if (document.pointerLockElement) document.exitPointerLock();
    this.ui.showSelect(this.mode != null); this.ui.selected = [...this.roots]; this.ui.renderSelect();
  }
  lock() {
    if (this.freeLook) return;
    const cv = this.renderer.domElement;
    if (!cv.requestPointerLock) return;
    try {
      const p = cv.requestPointerLock({ unadjustedMovement: true });
      if (p?.catch) p.catch(() => cv.requestPointerLock?.()?.catch?.(() => {}));
    } catch { cv.requestPointerLock?.()?.catch?.(() => {}); }
  }
  addEnemy(type, x, z, scale) { const e = createEnemy(this.scene, type, x, z, scale); e.floor = this.world.floorAt(x, z); e.pos.y = e.floor; this.enemies.push(e); return e; }

  // --- input ------------------------------------------------------------------------------------------------------
  bindInput() {
    const cv = this.renderer.domElement, I = this.input;
    this.freeLook = true; this.lastMouse = null; this.mouseX = null; this.mouseY = null; this.orbitDrag = false; this.skipMove = 0;
    addEventListener('keydown', e => {
      if (e.code === 'Tab') { e.preventDefault(); if (this.ui.selectOpen) { if (this.mode) this.resume(this.ui.selected); } else this.openSelect(); return; }
      if (e.code === 'Escape' && this.freeLook && !this.paused && !this.player.dead) { if (this.ui.guideOpen) { this.ui.toggleGuide(false); return; } this.openSelect(); return; }
      if (this.paused) return;
      I.keys.add(e.code);
      if (e.repeat) return;
      if (e.code === 'KeyH') { this.ui.toggleGuide(); return; }
      if (e.code === 'KeyT') { this.toggleLockOn(); return; }
      if (e.code === 'KeyL') {
        this.freeLook = !this.freeLook; this.lastMouse = null; this.orbitDrag = false;
        if (this.freeLook) { if (document.pointerLockElement) document.exitPointerLock(); this.ui.toast('Mouse: Smooth Free Look (press T to Lock-On, L for Pointer Lock)'); }
        else { this.lockOn = false; this.lock(); this.ui.toast('Mouse: Pointer Lock (press L for Free Look)'); }
        return;
      }
      if (e.code === 'KeyQ') { if (this.charge) this.endCharge(true); else this.beginCharge(); }
      if (e.code === 'Space') { e.preventDefault(); this.jump(); }
      if (e.code === 'ShiftLeft' || e.code === 'ShiftRight') this.dodge();
      if (e.code === 'KeyV' || e.code === 'ControlLeft') this.beginGuard();
      if (e.code === 'KeyP') { this.firstPerson = !this.firstPerson; this.player.firstPerson = this.firstPerson; }
      if (e.code === 'KeyR' && !this.world.mending && this.mode !== 'duel') { this.great.reset(); this.arts.reset(); this.world.beginMend(); this.ui.toast('The valley mends itself'); }
      // Only this unit's integrated variable Secret Arts (1–3) are active!
      const art = this.kit.arts.find(a => a.key === e.code); if (art) this.beginArtChannel(art);
      const si = SPELL_KEYS.indexOf(e.code); if (si >= 0) this.beginSpellChannel(si);
      if (e.code === 'KeyG') { this.autoQ = null; this.setQuality((this.quality + 1) % 3, true); }
    });
    addEventListener('keyup', e => {
      I.keys.delete(e.code);
      if (e.code === 'KeyV' || e.code === 'ControlLeft') this.endGuard();
    });
    addEventListener('blur', () => { I.keys.clear(); I.lmb = I.rmb = false; this.endGuard(); this.orbitDrag = false; this.lastMouse = null; this.mouseX = null; this.endCharge(false); this.cancelHolds(); this.spellChannel = null; });
    cv.addEventListener('mouseenter', () => { this.lastMouse = null; });
    cv.addEventListener('mouseleave', () => { this.lastMouse = null; this.mouseX = null; this.orbitDrag = false; });
    document.addEventListener('pointerlockchange', () => {
      if (document.pointerLockElement === cv) { this.skipMove = 2; return; }
      if (!document.pointerLockElement && !this.freeLook && !this.paused && !this.player.dead) this.openSelect();
    });
    cv.addEventListener('contextmenu', e => e.preventDefault());
    addEventListener('mousemove', e => {
      if (this.paused || this.player.dead) return;
      if (this.freeLook) {
        // Ignore mouse movement over HUD panels/tooltips so hovering skills never yanks the camera.
        if (!this.orbitDrag && e.target !== cv) { this.lastMouse = null; this.mouseX = null; return; }
        this.mouseX = e.clientX;
        if (this.lastMouse) {
          const dx = e.clientX - this.lastMouse.x, dy = e.clientY - this.lastMouse.y;
          if (Math.abs(dx) < 200 && Math.abs(dy) < 200) {
            if (this.lockOn && !this.orbitDrag && !e.altKey) {
              this.lockOffX = Math.max(-0.22, Math.min(0.22, this.lockOffX - dx * 0.0014));
              this.lockOffY = Math.max(-0.14, Math.min(0.14, this.lockOffY - dy * 0.0011));
            } else {
              // Direct 1:1 mouse-to-camera/facing/WASD sync (zero lag).
              const dragging = this.orbitDrag || e.altKey;
              const sx = dragging ? 0.0085 : 0.0068, sy = dragging ? 0.0060 : 0.0046;
              this.yaw -= dx * sx;
              this.pitch = Math.max(-1.1, Math.min(0.85, this.pitch - dy * sy));
              this.targetYaw = this.yaw; this.targetPitch = this.pitch;
            }
          }
        }
        this.lastMouse = { x: e.clientX, y: e.clientY };
        return;
      }
      if (document.pointerLockElement !== cv) return;
      if (this.skipMove > 0) { this.skipMove--; return; }
      if (Math.abs(e.movementX) > 180 || Math.abs(e.movementY) > 180) return;
      this.yaw -= e.movementX * 0.0024; this.pitch = Math.max(-1.1, Math.min(0.85, this.pitch - e.movementY * 0.0024));
      this.targetYaw = this.yaw; this.targetPitch = this.pitch;
    });
    cv.addEventListener('pointerdown', e => {
      if (this.paused) return;
      if (e.button === 1) {
        e.preventDefault();
        if (this.mode === 'duel' && !e.altKey) { this.toggleLockOn(); return; }
        this.orbitDrag = true; this.lastMouse = { x: e.clientX, y: e.clientY }; return;
      }
      if (this.freeLook && e.altKey) { this.orbitDrag = true; this.lastMouse = { x: e.clientX, y: e.clientY }; return; }
      if (!this.freeLook && document.pointerLockElement !== cv) { this.lock(); return; }
      if (e.button === 0) { I.lmb = true; this.beginHold('primary'); }
      if (e.button === 2) { I.rmb = true; this.beginHold('secondary'); }
    });
    addEventListener('pointerup', e => {
      if (e.button === 1 || this.orbitDrag) this.orbitDrag = false;
      if (e.button === 0) { I.lmb = false; this.endHold('primary', true); }
      if (e.button === 2) { I.rmb = false; if (!this.holds.secondary?.auto) this.endHold('secondary', true); }
    });
  }

  tryCast(slot, pressed = false, mult = 1, capture = null, size = 1) {
    if (this.paused || this.player.dead) return false;
    const s = this.kit.slots.find(x => x.slot === slot), p = this.player;
    if (this.cooldowns[slot] > 0) return false;
    if (p.qi < s.qi) { if (pressed) this.ui.toast('Not enough qi'); return false; }
    p.qi -= s.qi; this.cooldowns[slot] = s.cd;
    s.cast(mult === 1 && size === 1 && !capture ? this.combat.api : this.scaledApi(mult, size, capture), this.kitState); p.castT = 0.35;
    if (slot !== 'primary' && s.school) { p.mesh.updateMatrixWorld(true); this.schoolfx.sign(s.school, s.form, { hand: p.rig.armL.userData.hand.getWorldPosition(new THREE.Vector3()), dir: new THREE.Vector3(this.aim3.x, this.aim3.y, this.aim3.z), els: this.kit.roots, big: 0.8 }); }
    if (slot !== 'primary') this.particles.burst(p.pos, this.kit.roots.map(e => ELEMENTS[e].color), 16, 4, { y: p.pos.y + 1.2, abs: true, up: 0.6, size: 0.14, life: 0.4 });
    return true;
  }
  // Press-to-channel for spells (E, F, C, X, Z) and Secret Arts (1-7): single press begins a dramatic channel,
  // automatically unleashing when complete (or press the same key again to unleash early).
  beginSpellChannel(i) {
    if (this.paused || this.player.dead) return false;
    const s = this.kit.spells[i], p = this.player;
    if (!s || this.cooldowns[s.slot] > 0) return false;
    if (this.spellChannel?.kind === 'spell' && this.spellChannel.index === i) { this.finishSpellChannel(); return true; }
    if (p.qi < s.qi) { this.ui.toast('Not enough qi'); return false; }
    this.spellChannel = { kind: 'spell', index: i, item: s, t: 0, dur: SPELL_CHANNEL, els: s.els };
    p.mesh.updateMatrixWorld(true);
    const hand = p.rig.armL.userData.hand.getWorldPosition(new THREE.Vector3()), dir = new THREE.Vector3(this.aim3.x, this.aim3.y, this.aim3.z);
    if (s.school) this.schoolfx.sign(s.school, s.form, { hand, dir, els: s.els });
    return true;
  }
  beginArtChannel(art) {
    if (this.paused || this.player.dead) return false;
    const p = this.player, cdKey = artCd(art.id);
    if (this.cooldowns[cdKey] > 0) return false;
    if (this.spellChannel?.kind === 'art' && this.spellChannel.id === art.id) { this.finishSpellChannel(); return true; }
    if (p.qi < art.qi) { this.ui.toast('Not enough qi'); return false; }
    this.spellChannel = { kind: 'art', id: art.id, item: art, t: 0, dur: ART_CHANNEL, els: this.kit.roots };
    p.mesh.updateMatrixWorld(true);
    const hand = p.rig.armL.userData.hand.getWorldPosition(new THREE.Vector3()), dir = new THREE.Vector3(this.aim3.x, this.aim3.y, this.aim3.z);
    if (art.school) this.schoolfx.sign(art.school, art.name, { hand, dir, els: this.kit.roots, big: 1.15 });
    return true;
  }
  updateSpellChannel(dt) {
    const sc = this.spellChannel; if (!sc) return;
    sc.t += dt;
    if (sc.t >= sc.dur) this.finishSpellChannel();
  }
  finishSpellChannel() {
    const sc = this.spellChannel; if (!sc) return;
    const k = Math.min(1, sc.t / Math.max(0.1, sc.dur));
    this.spellChannel = null;
    const at = this.chanAt ? this.chanAt.clone() : null;
    // PvP scaling: quick early release casts at 0.78x; full channel empowers to 1.35x!
    const mult = 0.78 + k * 0.57;
    const ok = sc.kind === 'spell' ? this.castSpell(sc.index, mult) : this.arts.cast(sc.id);
    if (ok && at) {
      this.chan.releaseDir = V.set(this.aim3.x, this.aim3.y, this.aim3.z);
      this.chan.release(at, sc.kind === 'art' ? 1 : 0.75, this.transients);
      this.circles.loose('hand', { at: at.clone().addScaledVector(this.chan.releaseDir, 0.55), dir: this.chan.releaseDir.clone(), roots: sc.els, size: sc.kind === 'art' ? 1.1 : 0.8, k: 1 });
    }
  }
  // A spell from the root's spellbook (E, F, C, X, Z): cast once its channel completes.
  castSpell(i, mult = 1) {
    if (this.paused || this.player.dead) return false;
    const s = this.kit.spells[i], p = this.player;
    if (!s || this.cooldowns[s.slot] > 0) return false;
    if (p.qi < s.qi) { this.ui.toast('Not enough qi'); return false; }
    p.qi -= s.qi; this.cooldowns[s.slot] = s.cd;
    s.cast(mult === 1 ? this.combat.api : this.scaledApi(mult, 0.9 + mult * 0.12), this.kitState); p.castT = 0.35;
    p.mesh.updateMatrixWorld(true);
    const hand = p.rig.armL.userData.hand.getWorldPosition(new THREE.Vector3()), dir = new THREE.Vector3(this.aim3.x, this.aim3.y, this.aim3.z);
    // Each school casts in its own way; a spell with no school opens the cultivator's own circle.
    if (s.school) this.schoolfx.sign(s.school, s.form, { hand, dir, els: s.els });
    else this.circles.loose('spell', { at: hand.addScaledVector(dir, 0.4), dir, roots: s.els, size: 0.62, k: 1 });
    this.particles.burst(p.pos, s.els.map(e => ELEMENTS[e].color), 18, 4, { y: p.pos.y + 1.2, abs: true, up: 0.6, size: 0.14, life: 0.4 });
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
  // --- held & press-to-channel techniques -------------------------------------------------------------------------
  beginHold(slot) {
    if (this.paused || this.player.dead) return;
    // Secondary (RMB) uses press-to-channel: clicking again while active releases/stops early.
    if (slot === 'secondary' && this.holds.secondary) {
      const h = this.holds.secondary;
      if (h.kind === 'steer') this.endHold('secondary', false);
      else h.released = true;
      return;
    }
    if (this.holds[slot]) return;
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
        this.holds[slot] = { slot, kind: 'steer', auto: slot === 'secondary', t: 0, zones, ext: 0 };
        for (const z of zones) this.circles.spawn({ roots, flat: true, at: new THREE.Vector3(z.pos.x, 0, z.pos.z), follow: z.pos, size: (z.o.radius || 3) * 1.15, life: 0.8, draw: 0.35, grow: 0.3, spin: 1.4, fade: 0.6, alpha: 0.85 });
      }
      return;
    }
    if (p.qi < s.qi) { this.ui.toast('Not enough qi'); return; }
    this.holds[slot] = { slot, kind: 'gather', auto: slot === 'secondary', t: 0, k: 0, released: false, wait: 0 };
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
        const live = h.zones.filter(z => this.combat.zones.includes(z));
        if (!live.length) { if (h.t > 0.6) this.holds[slot] = null; continue; }
        const cost = STEER_DRAIN * dt;
        if (p.qi >= cost && h.ext < STEER_MAX) { p.qi -= cost; h.ext += dt; for (const z of live) z.o.duration += dt; }
        else if (h.auto) { this.endHold(slot, false); continue; }
        for (const z of live) z.steer = true;
        continue;
      }
      const G = GATHER[slot];
      if (!h.released) {
        // Gathering draws qi, but never the cost of the technique itself.
        const cost = G.drain * dt;
        if (h.k < 1 && (h.auto || h.t > TAP)) {
          if (p.qi - s.qi >= cost) { p.qi -= cost; h.k = Math.min(1, h.k + dt / G.time); }
          else if (h.auto) { h.released = true; continue; }
        }
        // Auto-channeled techniques (RMB) unleash automatically when the channel reaches 100%.
        if (h.auto && h.k >= 1) h.released = true;
        else continue;
      }
      if (this.cooldowns[slot] > 0) { if ((h.wait += dt) > 0.6) this.holds[slot] = null; continue; }
      const k = (!h.auto && h.t < TAP) ? 0 : h.k, at = this.chanAt ? this.chanAt.clone() : null;
      this.holds[slot] = null;
      const ok = this.tryCast(slot, true, 1 + k * G.dmg, null, 1 + k * G.size);
      if (ok && at) {
        const dir = new THREE.Vector3(this.aim3.x, this.aim3.y, this.aim3.z), big = slot === 'primary' ? 1 : 1.35;
        this.circles.loose('hand', { at: at.clone().addScaledVector(dir, 0.45 + 0.45 * k * big), dir, roots: this.kit.roots, size: (0.36 + 0.5 * k) * big, k: 0.4 + 0.6 * k });
      }
      if (ok && k > 0.05) {
        this.shake(0.08 + 0.35 * k);
        if (at) { this.chan.releaseDir = V.set(this.aim3.x, this.aim3.y, this.aim3.z); this.chan.release(at, k, this.transients); }
        if (k >= 1) this.ui.flash(0xfff4d0, 0.08);
      }
    }
  }
  // What the player is doing with their hands this frame, for the pose.
  channelPose() {
    const h = this.holds.primary || this.holds.secondary, pitch = Math.asin(Math.max(-1, Math.min(1, this.aim3.y)));
    if (this.charge) return { kind: 'charge', k: Math.min(1, this.charge.t / CHARGE_TIME), pitch };
    if (this.spellChannel) return { kind: 'gather', k: Math.min(1, this.spellChannel.t / this.spellChannel.dur), pitch, t: this.spellChannel.t + TAP, spell: true, big: this.spellChannel.kind === 'art' ? 1.4 : 1.15 };
    if (h && h.kind === 'steer') return { kind: 'steer', k: 1, pitch };
    if (h && !h.released) return { kind: 'gather', k: h.k, pitch, t: h.auto ? h.t + TAP : h.t };
    return null;
  }
  drawChannel(t, dt) {
    const p = this.player, c = p.channel;
    if (!c || p.dead) { this.chanAt = null; this.chan.update(t, dt, null, null); this.circles.drop('hand'); this.circles.drop('feet'); return; }
    if (c.kind !== 'gather') this.circles.drop('hand');
    if (c.kind !== 'charge' && !c.spell) this.circles.drop('feet');
    p.mesh.updateMatrixWorld(true);
    const hand = p.rig.armL.userData.hand.getWorldPosition(new THREE.Vector3());
    const aim = V.set(this.aim3.x, this.aim3.y, this.aim3.z);
    if (c.kind === 'gather') {
      const big = c.big || (this.holds.primary ? 1 : 1.35);
      const roots = c.spell && this.spellChannel ? this.spellChannel.els : this.kit.roots;
      const at = this.chanAt = hand.addScaledVector(aim, 0.16 + 0.3 * c.k * big);
      this.chan.update(t, dt, { at, k: c.t < TAP ? 0 : c.k, big }, null);
      this.circles.hold('hand', { roots, at: new THREE.Vector3().copy(at).addScaledVector(aim, 0.45 + 0.45 * c.k * big), dir: aim, size: (0.36 + 0.55 * c.k) * big,
        k: 0.45 + 0.55 * c.k, spin: 1 + 4 * c.k, draw: 0.2, grow: 0.16 });
      if (c.spell) this.circles.hold('feet', { roots, flat: true, at: p.pos, size: 1.4 + 1.8 * c.k, k: 0.4 + 0.6 * c.k, spin: 1 + 2.2 * c.k, draw: 0.25, grow: 0.25 });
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
    this.dim('charge', 1);
    this.chargeRings.forEach((r, i) => this.circles.drop(`sky${i}`, cast ? { swell: 0.7 + i * 0.14, fade: 0.65 } : { fade: 0.25 }));
    this.chargeRings = [];
    if (this.chargeBeam) { this.scene.remove(this.chargeBeam); this.chargeBeam.material.dispose(); this.chargeBeam = null; }
    if (cast && this.tryCast('ultimate', true, 1 + k * 2.2, null, 1 + k * 1.2) && k > 0.25) {
      this.shake(0.65 * k); this.ui.flash(0xfff4d0, 0.22 * k);
      const t = this.targetClamped; this.transients.pillar(t, ELEMENTS[this.roots[0]].color, 24, 3.0 * k, 0.85);
    }
  }
  // Formation circles gather in the sky over the target across 5 stages (5.5s) while the valley darkens;
  // at full charge you can hold and aim for 3s more before it unleashes at full scale.
  updateCharge(dt) {
    if (!this.charge) return;
    this.charge.t += dt;
    const k = Math.min(1, this.charge.t / CHARGE_TIME), want = 1 + Math.floor(k * 4.99), t = this.targetClamped;
    this.dim('charge', 1 - 0.45 * k, 1 - 0.32 * k);
    const cols = this.kit.roots.map(e => ELEMENTS[e].color), gy = this.world.floorAt(t.x, t.z), sky = gy + 12;
    while (this.chargeRings.length < want) {
      const i = this.chargeRings.length, rr = this.kit.roots, roots = [...rr.slice(i % rr.length), ...rr.slice(0, i % rr.length)];
      const m = this.circles.hold(`sky${i}`, { roots, at: new THREE.Vector3(t.x, sky + i * 2.0, t.z), dir: new THREE.Vector3(0, 1, 0), size: 3.8 + i * 1.6, draw: 0.45, grow: 0.45, spin: i % 2 ? -1.6 : 1.6 });
      this.chargeRings.push(m);
      this.particles.burst({ x: t.x, z: t.z }, cols, 40, 6.5, { y: sky + i * 2.0, up: 0.15, size: 1.1 });
      this.transients.shockwave({ x: t.x, z: t.z }, cols[i % cols.length], 5 + i * 1.6, 0.7, sky + i * 2.0 - gy);
      this.shake(0.08 + i * 0.04);
    }
    this.chargeRings.forEach((m, i) => {
      const grow = 1 - (1 - Math.min(1, m.t / 0.45)) ** 3;
      this.circles.hold(`sky${i}`, { at: V.set(t.x, sky + i * 2.0 + (1 - grow) * 2.8, t.z), size: 3.8 + i * 1.6 + Math.sin(this.time * 4 + i) * 0.14, spin: (i % 2 ? -1.6 : 1.6) * (1 + k * 1.6), k: 0.55 + 0.45 * k });
    });
    if (!this.chargeBeam) {
      this.chargeBeam = new THREE.Mesh(GEO.cyl, soften(new THREE.MeshBasicMaterial({ color: hdr(cols[0], 1.9), transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, opacity: 0 }), 1.8));
      this.scene.add(this.chargeBeam);
    }
    const b = this.chargeBeam, w = 0.26 + 2.6 * k * k + (k >= 1 ? Math.sin(this.time * 30) * 0.2 : 0);
    b.scale.set(w, sky - gy, w); b.position.set(t.x, (sky + gy) / 2, t.z); b.material.opacity = 0.12 + 0.4 * k * k;
    if (Math.random() < 0.55 + k) this.particles.emit(t.x + (Math.random() - 0.5) * 2.6 * w, sky, t.z + (Math.random() - 0.5) * 2.6 * w, 0, -14 - 16 * k, 0, cols[Math.floor(Math.random() * cols.length)], 0.65, 0.55);
    if (Math.random() < 0.85) this.particles.emit(t.x + (Math.random() - 0.5) * 5.5, gy + 0.25, t.z + (Math.random() - 0.5) * 5.5, 0, 6 + k * 10, 0, cols[Math.floor(Math.random() * cols.length)], 0.75, 0.8);
    if (this.charge.t >= CHARGE_TIME) this.endCharge(true);
  }
  jump() {
    const p = this.player; if (p.dead) return;
    if (p.onGround) { p.vel.y = 8.4; p.onGround = false; p.jumps = 1; }
    else if (p.jumps < 2) { p.vel.y = 7.6; p.jumps = 2; this.particles.dust(p.pos, 0.9, { count: 6, life: 0.9 }); this.transients.shockwave(p.pos, ELEMENTS[this.roots[0]].color, 1.6, 0.3, p.pos.y - this.world.floorAt(p.pos.x, p.pos.z) + 0.1); }
  }
  dodge() {
    const p = this.player; if (p.dead || p.dashCd > 0 || p.dash || p.stunT > 0) return;
    if (p.guarding) this.endGuard();
    const w = this.wishDir(); const d = w.lengthSq() > 0 ? w : new THREE.Vector3(-Math.sin(this.yaw), 0, -Math.cos(this.yaw));
    p.moveDash = { t: 0.20 }; p.vel.x = d.x * 20; p.vel.z = d.z * 20; p.dashCd = 0.95; p.invuln = Math.max(p.invuln, 0.30);
  }
  toggleLockOn() {
    const hasTarget = !!(this.duel?.rival?.alive || this.enemies.some(e => e.alive));
    if (!this.lockOn && !hasTarget) { this.ui.toast('No target to lock onto'); return; }
    this.lockOn = !this.lockOn;
    this.lockOffX = 0; this.lockOffY = 0;
    this.targetYaw = this.yaw; this.targetPitch = this.pitch;
    this.ui.toast(this.lockOn ? 'Target Lock-On: ON (press T or Mid-Click to unlock)' : 'Target Lock-On: OFF (Free Camera)');
  }
  // Universal PvP Defense: Hold V for elemental Qi Ward (80% dmg reduction), tap right before impact for Perfect Parry!
  beginGuard() {
    const p = this.player;
    if (p.dead || p.guardBreakT > 0 || p.stunT > 0 || p.qi < 8) return;
    // Defensive cancel: raising guard bails out of any greedy channel immediately.
    if (this.charge) this.endCharge(false);
    if (this.spellChannel) this.spellChannel = null;
    this.cancelHolds();
    p.guarding = true;
    p.parryWindow = PARRY_WINDOW;
    this.particles.burst(p.pos, [0xffffff, ELEMENTS[this.roots[0]].color], 12, 4, { y: p.pos.y + 1.1, abs: true, size: 0.12, life: 0.3 });
  }
  endGuard() {
    this.player.guarding = false;
    this.player.parryWindow = 0;
  }
  onPerfectParry(src) {
    const p = this.player;
    p.parryWindow = 0;
    p.invuln = Math.max(p.invuln, 0.35);
    p.qi = Math.min(p.maxQi, p.qi + 18);
    this.ui.reaction(p.pos, 'PERFECT PARRY!', '#ffe89e');
    this.ui.flash(0xfff4c8, 0.18);
    this.transients.shockwave(p.pos, 0xffe89e, 5.2, 0.42);
    this.particles.burst(p.pos, [0xffffff, 0xffe080, ELEMENTS[this.roots[0]].color], 44, 10, { y: p.pos.y + 1.2, abs: true, size: 0.13, life: 0.5, grav: -10 }); this.schoolfx.light({ x: p.pos.x, y: p.pos.y + 1.2, z: p.pos.z, abs: true }, 0xffe8a0, 140, 12, 0.3, 0);
    this.shake(0.32);
  }
  interruptPlayerChannel() {
    const wasChan = !!(this.charge || this.spellChannel || this.holds.primary || this.holds.secondary);
    if (!wasChan) return;
    this.endCharge(false); this.cancelHolds(); this.spellChannel = null;
    this.player.stunT = Math.max(this.player.stunT, 0.35);
    this.ui.reaction(this.player.pos, 'INTERRUPTED!', '#ff7060');
  }
  wishDir() {
    const K = this.input.keys, f = new THREE.Vector3(-Math.sin(this.yaw), 0, -Math.cos(this.yaw)), r = new THREE.Vector3(Math.cos(this.yaw), 0, -Math.sin(this.yaw)), w = new THREE.Vector3();
    if (K.has('KeyW')) w.add(f); if (K.has('KeyS')) w.sub(f);
    if (K.has('KeyD')) w.add(r); if (K.has('KeyA')) w.sub(r);
    return w.lengthSq() ? w.normalize() : w;
  }

  // --- gameplay ---------------------------------------------------------------------------------------------------
  hurtPlayer(dmg, src) {
    const p = this.player;
    if (p.dead || p.invuln > 0 || this.paused) return;
    // In a duel nobody is hurt during the countdown or between rounds (a death there would never be scored).
    if (this.mode === 'duel' && this.duel.phase !== 'fight') return;
    // Perfect Parry negates 100% of incoming strikes & AoEs too!
    if (p.parryWindow > 0) { this.onPerfectParry(src); return; }
    // Active Qi Ward absorbs 80% damage in exchange for Qi; hitting 0 Qi causes GUARD BREAK!
    if (p.guarding && p.qi > 2) {
      const qiSpend = dmg * 0.5;
      p.qi = Math.max(0, p.qi - qiSpend);
      this.particles.burst(p.pos, [0xffffff, 0x9ad8ff], 14, 6, { y: p.pos.y + 1.1, abs: true, size: 0.11, life: 0.3, grav: -10 });
      if (p.qi <= 1) {
        p.guarding = false; p.guardBreakT = 1.6; p.stunT = 0.85;
        this.ui.reaction(p.pos, 'GUARD BREAK!', '#ff6050');
        this.transients.shockwave(p.pos, 0xff6050, 4.2, 0.45);
        this.shake(0.35);
        dmg *= 0.6;
      } else {
        this.ui.reaction(p.pos, 'GUARDED', '#9ad8ff');
        dmg *= 0.2;
      }
    } else if (dmg >= 22 || src?.heavy) {
      // Heavy unguarded hits interrupt active channels!
      this.interruptPlayerChannel();
    }
    dmg *= takenMul(p); // stone skin
    if (p.shield > 0) { const a = Math.min(p.shield, dmg); p.shield -= a; dmg -= a; this.particles.burst(p.pos, [0xffffff, 0xe8eef4], 8, 6, { y: p.pos.y + 1, abs: true, size: 0.1, life: 0.3 }); }
    if (dmg <= 0) return;
    p.hp -= dmg; p.invuln = 0.2; this.ui.hurt(); this.shake(0.25);
    this.ui.number(p.pos, dmg, '#ff5050', 'hurt');
    if (p.hp <= 0) this.die();
  }
  die() {
    const p = this.player; p.hp = 0; p.dead = true; p.guarding = false; p.mesh.visible = false; this.endCharge(false); this.cancelHolds(); this.spellChannel = null;
    this.particles.dust(p.pos, 1.4, { count: 14, life: 1.6 });
    if (this.mode === 'duel') { this.duel.onPlayerDefeated(); return; }
    if (document.pointerLockElement) document.exitPointerLock();
    setTimeout(() => this.ui.death(this.stats, this.wave), 900);
  }
  healPlayer(n, silent = false) {
    const p = this.player; if (p.dead || n <= 0) return;
    p.hp = Math.min(p.maxHp, p.hp + n);
    if (!silent && Math.random() < 0.3) this.particles.emit(p.pos.x + (Math.random() - 0.5), p.pos.y + 1 + Math.random(), p.pos.z + (Math.random() - 0.5), 0, 2, 0, 0x7aff9a, 0.5, 0.6);
  }
  killEnemy(e) {
    // A rival brought down outside the fight (a burn ticking through the countdown) is left standing on its last breath.
    if (e.isRival && this.duel.phase !== 'fight') { e.hp = Math.max(1, e.hp); return; }
    e.alive = false; this.stats.kills++;
    this.player.qi = Math.min(this.player.maxQi, this.player.qi + 2);
    if (e.isRival) { this.duel.onRivalDefeated(); return; }
    this.fallDead(e);
  }
  // A beast dies as a body would: no flash of light. A frozen one shatters; any other topples away from you, hits the
  // ground in a thud of dust, lies a few seconds (smouldering if it was burning) and sinks into the earth.
  fallDead(e) {
    const m = e.mesh, L = e.look || {}, sfx = this.schoolfx, P = this.particles, h = e.height || 2, gy = e.floor;
    e.hpBar.visible = false; e.skin.emissive.setHex(0x000000); resetStatus(this, e); m.rotation.x = m.rotation.z = 0;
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
  shake(k) {
    this.shakeAmt = Math.min(1.6, this.shakeAmt + k);
    if (k >= 0.25) this.fovKick = Math.min(9.5, this.fovKick + k * 4.2);
  }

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
          this.particles.dust(e.pos, 1.2, { count: 8, color: 0x6a6258, life: 1.2 }); break;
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
    tickStatus(this, p, dt);
    // Haste: dash recovers faster. Focus: qi flows twice as fast and every technique recovers half again as fast.
    const haste = amtOf(p, 'haste'), focus = has(p, 'focus');
    p.invuln = Math.max(0, p.invuln - dt); p.dashCd = Math.max(0, p.dashCd - dt * (1 + haste));
    p.parryWindow = Math.max(0, p.parryWindow - dt); p.guardBreakT = Math.max(0, p.guardBreakT - dt); p.stunT = Math.max(0, p.stunT - dt);
    if (p.guarding) {
      p.qi = Math.max(0, p.qi - 4.5 * dt);
      if (p.qi <= 1 || p.stunT > 0) p.guarding = false;
    }
    if (p.moveDash) {
      p.moveDash.t -= dt; if (p.moveDash.t <= 0) p.moveDash = null;
      for (let k = 0; k < 3; k++) this.particles.emit(p.pos.x + (Math.random() - 0.5) * 0.6, p.pos.y + 0.3 + Math.random() * 1.4, p.pos.z + (Math.random() - 0.5) * 0.6, 0, 0.3, 0, ELEMENTS[this.roots[k % this.roots.length]].color, 0.6, 0.35);
    } else if (!p.dash) {
      const channeling = !!(this.charge || this.spellChannel || (this.holds.primary && this.holds.primary.t > TAP) || this.holds.secondary);
      const pace = p.stunT > 0 ? 0.18 : p.guarding ? 0.65 : channeling ? 0.70 : 1;
      const w = this.wishDir(), speed = 7.4 * (this.passive.moveMul || 1) * pace * (1 + haste), k = 1 - Math.exp(-dt * (p.onGround ? 12.5 : 4.2));
      p.vel.x += (w.x * speed - p.vel.x) * k; p.vel.z += (w.z * speed - p.vel.z) * k;
    }
    p.vel.y -= 23 * dt;
    p.pos.addScaledVector(p.vel, dt);
    const r = Math.hypot(p.pos.x, p.pos.z); if (r > ARENA_RADIUS) { p.pos.x *= ARENA_RADIUS / r; p.pos.z *= ARENA_RADIUS / r; }
    const floor = this.world.resolve(p.pos, p.radius, 1.8);
    const wasGround = p.onGround;
    if (p.pos.y <= floor || (wasGround && p.vel.y <= 0 && p.pos.y - floor < 0.45)) { p.pos.y = floor; p.vel.y = 0; p.onGround = true; p.jumps = 0; }
    else p.onGround = false;
    // Walking on water leaves ripples; standing in flames burns unless Fire is one of your roots.
    if (p.onGround && this.world.isWater(p.pos.x, p.pos.z) && Math.hypot(p.vel.x, p.vel.z) > 2 && Math.random() < 0.3) this.transients.shockwave(p.pos, 0xcfe8f0, 1.2, 0.6, 0.02);
    const cell = this.world.cellAt(p.pos.x, p.pos.z);
    if (p.onGround && cell?.state === 1 && !this.roots.includes('fire') && p.invuln <= 0) {
      let bd = 6 * dt;
      if (p.shield > 0) { const a = Math.min(p.shield, bd); p.shield -= a; bd -= a; }
      if (bd > 0) { p.hp -= bd; if (Math.random() < 0.05) this.ui.hurt(); if (p.hp <= 0) this.die(); }
    }
    p.qi = Math.min(p.maxQi, p.qi + p.qiRegen * dt * (focus ? 2 : 1));
    for (const s in this.cooldowns) this.cooldowns[s] = Math.max(0, this.cooldowns[s] - dt * (focus ? 1.5 : 1));
  }

  update(dt) {
    this.time += dt;
    if (!this.player.dead) {
      const K = this.input.keys;
      if (K.has('ArrowLeft')) { this.yaw += 1.85 * dt; this.targetYaw = this.yaw; }
      if (K.has('ArrowRight')) { this.yaw -= 1.85 * dt; this.targetYaw = this.yaw; }
      if (K.has('ArrowUp')) { this.pitch = Math.min(0.85, this.pitch + 1.2 * dt); this.targetPitch = this.pitch; }
      if (K.has('ArrowDown')) { this.pitch = Math.max(-1.1, this.pitch - 1.2 * dt); this.targetPitch = this.pitch; }
      // Optional Target Lock-On (toggle with T or Mid-Click); otherwise direct 1:1 mouse-synced camera & WASD steering.
      const lockTgt = this.lockOn ? (this.duel?.rival?.alive ? this.duel.rival : this.combat.nearestN(this.player.pos, 45, 1)[0]) : null;
      if (lockTgt && !this.orbitDrag) {
        const dx = lockTgt.pos.x - this.player.pos.x, dz = lockTgt.pos.z - this.player.pos.z;
        const dist = Math.hypot(dx, dz) || 1;
        const wantYaw = Math.atan2(-dx, -dz) + this.lockOffX;
        const dy = (lockTgt.pos.y + lockTgt.height * 0.55) - (this.player.pos.y + 1.85);
        const wantPitch = Math.max(-0.65, Math.min(0.45, Math.atan2(dy, dist) - 0.04 + this.lockOffY));
        let diff = wantYaw - this.yaw;
        while (diff > Math.PI) diff -= Math.PI * 2;
        while (diff < -Math.PI) diff += Math.PI * 2;
        const s = 1 - Math.exp(-dt * 7.5);
        this.yaw += diff * s;
        this.pitch += (wantPitch - this.pitch) * s;
        this.targetYaw = this.yaw; this.targetPitch = this.pitch;
        const dec = Math.exp(-dt * 3.5);
        this.lockOffX *= dec; this.lockOffY *= dec;
      } else if (this.freeLook && this.mouseX != null && !this.orbitDrag) {
        // Gentle narrow outer-8% edge turn ONLY while cursor is on the canvas (lets you turn 360° smoothly without wild spin).
        const nx = this.mouseX / Math.max(1, innerWidth);
        if (nx < 0.08) this.yaw += 1.75 * ((0.08 - nx) / 0.08) * dt;
        else if (nx > 0.92) this.yaw -= 1.75 * ((nx - 0.92) / 0.08) * dt;
        this.targetYaw = this.yaw;
      }
    }
    this.updateAim();
    if (!this.player.dead) this.updatePlayer(dt);
    this.updateCharge(dt); this.updateHolds(dt); this.updateSpellChannel(dt);
    this.combat.update(dt); this.schoolfx.update(); this.great.update(dt); this.arts.update(dt); this.duel.update(dt, this.time); this.world.updateMend(dt);
    this.world.update(dt, { debris: (piece, sp) => this.debrisHit(piece, sp), flame: (x, y, z) => this.flame(x, y, z) });
    for (const e of this.enemies) if (e.alive && !e.isRival) updateEnemy(e, dt, this, this.camera);
    this.enemies = this.enemies.filter(e => e.alive || e.isRival);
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
    if (!this.player.dead) statusVisuals(this, this.player, this.paused ? 0 : dt, true);
    this.drawChannel(t, this.paused ? 0 : dt);
    this.particles.update(this.paused ? 0 : dt); this.transients.update(this.paused ? 0 : dt); this.circles.update(this.paused ? 0 : dt); this.haze.update(this.paused ? 0 : dt); this.lens.update(this.paused ? 0 : dt); this.motes.update(dt, this.camera, this.renderer.getPixelRatio());
    this.shakeAmt = Math.max(0, this.shakeAmt - dt * 2.5);
    this.fovKick *= Math.exp(-dt * 6.5);
    const chK = Math.max(
      this.charge?.t ? Math.min(1, this.charge.t / this.chargeTime) : 0,
      this.spellChannel ? Math.min(1, this.spellChannel.t / Math.max(0.1, this.spellChannel.max)) : 0,
    );
    const targetFov = this.baseFov - chK * 3.8 + this.fovKick;
    if (Math.abs(targetFov - this.camera.fov) > 0.02) {
      this.camera.fov += (targetFov - this.camera.fov) * Math.min(1, dt * 14);
      this.camera.updateProjectionMatrix();
    }
    const sh = this.shakeAmt * this.shakeAmt * 0.5;
    // The camera's steady path (before shake) is what motion blur follows: a shake is a jolt, not a sweep.
    this.camera.position.copy(this.camPos); this.camera.lookAt(this.camPos.clone().add(this.camFwd)); this.camera.updateMatrixWorld(); this.cameraPass.steady(this.camera);
    this.camera.position.copy(this.camPos).add(V.set((Math.random() - 0.5) * sh, (Math.random() - 0.5) * sh, (Math.random() - 0.5) * sh));
    this.camera.lookAt(this.camPos.clone().add(this.camFwd));
    const p = this.player.pos;
    this.sun.position.set(p.x + SUN_DIR.x * 110, p.y + SUN_DIR.y * 110, p.z + SUN_DIR.z * 110); this.sun.target.position.set(p.x, p.y, p.z);
    this.ui.update(this.paused ? 0 : dt);
    this.cameraPass.dt = dt || 1 / 60;
    this.composer.render();
  }

  // Graphics quality: resolution, shadow detail and how far grass is drawn.
  setQuality(q, announce = false) {
    const Q = [{ pr: Math.min(devicePixelRatio, 2), sh: 4096, far: 92 }, { pr: 1, sh: 2048, far: 70 }, { pr: 0.75, sh: 1024, far: 45 }][q];
    this.quality = q;
    this.renderer.setPixelRatio(Q.pr); this.composer.setPixelRatio(Q.pr);
    this.sun.shadow.mapSize.set(Q.sh, Q.sh); if (this.sun.shadow.map) { this.sun.shadow.map.dispose(); this.sun.shadow.map = null; }
    this.world.grassFar.value = Q.far; this.lens.shafts = q < 2 ? 1 : 0; this.cameraPass.enabled = q < 2; if (this.gtao) this.gtao.enabled = q === 0;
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
    this.renderer.setSize(w, h); this.composer.setSize(w, h); this.bloom.setSize(w, h); this.gtao?.setSize(w, h);
    this.camera.aspect = w / h; this.camera.updateProjectionMatrix();
    this.particles.mat.uniforms.uScale.value = h * this.renderer.getPixelRatio() / (2 * Math.tan(THREE.MathUtils.degToRad(this.camera.fov / 2)));
    this.smoke.mat.uniforms.uScale.value = this.particles.mat.uniforms.uScale.value;
    this.haze.mat.uniforms.uScale.value = this.particles.mat.uniforms.uScale.value * this.haze.scale;
  }
}

window.game = new Game();
