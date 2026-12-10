// Spirit Root Trial: a Three.js top-down action arena for testing the techniques of every spirit root.
import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { Particles, Transients, groundTexture, formationTexture, solidMat, glowMat, GEO } from './vfx.js';
import { createPlayer, setPlayerRoots, updatePlayerVisuals, createEnemy, updateEnemy, ARENA_RADIUS } from './actors.js';
import { Combat } from './combat.js';
import { UI } from './ui.js';
import { kitFor } from './kits.js';
import { describeRoot } from './roots.js';
import { sortRoots } from './elements.js';

const MAX_CAST_RANGE = 18;
const CAM_OFFSET = new THREE.Vector3(0, 23, 14);

class Game {
  constructor() {
    const renderer = this.renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
    renderer.setPixelRatio(Math.min(devicePixelRatio, 2)); renderer.setSize(innerWidth, innerHeight);
    renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFShadowMap;
    renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = 1.05;
    document.getElementById('app').appendChild(renderer.domElement);

    const scene = this.scene = new THREE.Scene();
    scene.background = new THREE.Color(0x0b1414); scene.fog = new THREE.Fog(0x0b1414, 38, 85);
    this.camera = new THREE.PerspectiveCamera(45, innerWidth / innerHeight, 0.1, 200);
    this.composer = new EffectComposer(renderer);
    this.composer.addPass(new RenderPass(scene, this.camera));
    this.bloom = new UnrealBloomPass(new THREE.Vector2(innerWidth, innerHeight), 0.7, 0.5, 0.92);
    this.composer.addPass(this.bloom); this.composer.addPass(new OutputPass());

    this.particles = new Particles(scene); this.transients = new Transients(scene);
    this.buildArena();
    this.player = createPlayer(scene);
    this.enemies = [];
    this.ui = new UI(this);
    this.combat = new Combat(this);
    this.target = { x: 0, z: -6 }; this.targetClamped = { x: 0, z: -6 };
    this.cooldowns = { primary: 0, secondary: 0, ultimate: 0 };
    this.input = { keys: new Set(), lmb: false, rmb: false, q: false, mouse: new THREE.Vector2(0, 0.3) };
    this.ray = new THREE.Raycaster(); this.groundPlane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
    this.time = 0; this.shakeAmt = 0; this.paused = true; this.mode = null; this.wave = 0;
    this.stats = { kills: 0, reactions: 0, damage: 0, dps: 0 };
    this.dpsWindow = [];
    this.setRoots(['fire']);
    this.bindInput(); this.resize();
    addEventListener('resize', () => this.resize());
    this.ui.showSelect(false);
    this.last = performance.now();
    renderer.setAnimationLoop(() => this.frame());
  }

  buildArena() {
    const s = this.scene;
    s.add(new THREE.HemisphereLight(0x9cc4d8, 0x1a1410, 1.1));
    const sun = new THREE.DirectionalLight(0xfff0d8, 2.2); sun.position.set(-14, 30, 10); sun.castShadow = true;
    sun.shadow.mapSize.set(2048, 2048); Object.assign(sun.shadow.camera, { left: -36, right: 36, top: 36, bottom: -36, near: 1, far: 80 }); sun.shadow.bias = -0.0008;
    s.add(sun); this.sun = sun;
    const ground = new THREE.Mesh(new THREE.CircleGeometry(ARENA_RADIUS + 30, 96).rotateX(-Math.PI / 2), new THREE.MeshStandardMaterial({ map: groundTexture(), roughness: 0.95 }));
    ground.receiveShadow = true; s.add(ground);
    // Inscribed formation in the middle of the arena and a stone rim.
    const seal = new THREE.Mesh(GEO.plane, new THREE.MeshBasicMaterial({ map: formationTexture(5), color: new THREE.Color(0.022, 0.045, 0.04), transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }));
    seal.scale.setScalar(12); seal.position.y = 0.02; s.add(seal); this.seal = seal;
    const rim = new THREE.Mesh(new THREE.TorusGeometry(ARENA_RADIUS + 0.6, 0.35, 8, 120).rotateX(Math.PI / 2), solidMat(0x3a4440)); rim.position.y = 0.1; rim.receiveShadow = true; s.add(rim);
    const glowRim = new THREE.Mesh(new THREE.TorusGeometry(ARENA_RADIUS + 0.6, 0.05, 6, 160).rotateX(Math.PI / 2), glowMat(0x58e2c0, 1.2)); glowRim.position.y = 0.42; s.add(glowRim);
    // Pillars with lanterns around the rim, rocks and distant peaks.
    for (let i = 0; i < 16; i++) {
      const a = i / 16 * Math.PI * 2, r = ARENA_RADIUS + 2.2, x = Math.cos(a) * r, z = Math.sin(a) * r;
      const p = new THREE.Mesh(GEO.box, solidMat(0x4a4a48)); p.scale.set(0.8, 4, 0.8); p.position.set(x, 2, z); p.castShadow = true; s.add(p);
      const cap = new THREE.Mesh(GEO.box, solidMat(0x6a2a24)); cap.scale.set(1.3, 0.3, 1.3); cap.position.set(x, 4.1, z); s.add(cap);
      const lamp = new THREE.Mesh(GEO.sphere, glowMat(0xffb060, 2.2)); lamp.scale.setScalar(0.28); lamp.position.set(x, 4.6, z); s.add(lamp);
    }
    for (let i = 0; i < 40; i++) {
      const a = Math.random() * Math.PI * 2, r = ARENA_RADIUS + 5 + Math.random() * 18;
      const rock = new THREE.Mesh(GEO.dode, solidMat(0x2e3634)); rock.scale.set(1 + Math.random() * 2, 0.6 + Math.random() * 2, 1 + Math.random() * 2);
      rock.position.set(Math.cos(a) * r, 0.3, Math.sin(a) * r); rock.rotation.y = Math.random() * 6; rock.castShadow = true; s.add(rock);
    }
    for (let i = 0; i < 18; i++) {
      const a = i / 18 * Math.PI * 2 + Math.random() * 0.2, r = 70 + Math.random() * 15, h = 14 + Math.random() * 22;
      const peak = new THREE.Mesh(GEO.cone, new THREE.MeshStandardMaterial({ color: 0x1a2a2a, roughness: 1, flatShading: true }));
      peak.scale.set(8 + Math.random() * 8, h, 8 + Math.random() * 8); peak.position.set(Math.cos(a) * r, h / 2 - 1, Math.sin(a) * r); s.add(peak);
    }
    // Aim reticle.
    this.reticle = new THREE.Mesh(GEO.ring, new THREE.MeshBasicMaterial({ color: new THREE.Color(1.6, 1.6, 1.6), transparent: true, opacity: 0.6, depthWrite: false }));
    this.reticle.scale.setScalar(0.6); this.reticle.position.y = 0.08; s.add(this.reticle);
    // Drifting spirit motes for atmosphere.
    this.ambientAcc = 0;
  }

  setRoots(roots) {
    this.roots = sortRoots(roots);
    this.kit = kitFor(this.roots); this.kitState = {};
    const d = describeRoot(this.roots);
    this.passive = d.passive;
    this.player.qiRegen = 9 * (this.passive.qiRegen || 1);
    setPlayerRoots(this.player, this.roots);
    this.ui.setKit(this.kit, d);
    for (const k in this.cooldowns) this.cooldowns[k] = 0;
  }

  start(mode, roots) {
    for (const e of this.enemies) this.scene.remove(e.mesh);
    this.enemies = []; this.combat.reset(); this.ui.clearNumbers();
    this.setRoots(roots);
    const p = this.player;
    Object.assign(p, { hp: p.maxHp, qi: p.maxQi, shield: 0, shieldT: 0, shieldEnd: null, invuln: 0, dash: null, dead: false });
    p.pos.set(0, 0, 0); p.mesh.visible = true;
    this.mode = mode; this.wave = 0; this.nextWaveT = 1.2; this.spawnQueue = []; this.spawnT = 0;
    this.stats = { kills: 0, reactions: 0, damage: 0, dps: 0 }; this.dpsWindow = [];
    if (mode === 'training') {
      [[0, -9], [-6, -7], [6, -7], [-3, -13], [3, -13], [0, -17], [-10, -12], [10, -12]].forEach(([x, z]) => this.enemies.push(createEnemy(this.scene, 'dummy', x, z)));
    }
    this.ui.hideSelect(); this.paused = false;
    this.ui.toast(mode === 'training' ? 'Training Grounds: the dummies never fall' : 'Beast Tide: survive the waves');
  }
  resume(roots) {
    if (sortRoots(roots).join() !== this.roots.join()) { this.setRoots(roots); this.combat.reset(); }
    this.ui.hideSelect(); this.paused = false;
  }
  openSelect() { if (this.player.dead) return; this.paused = true; this.input.lmb = this.input.rmb = this.input.q = false; this.ui.showSelect(this.mode != null); this.ui.selected = [...this.roots]; this.ui.renderSelect(); }

  // --- input ------------------------------------------------------------------------------------------------------
  bindInput() {
    const cv = this.renderer.domElement, I = this.input;
    addEventListener('keydown', e => {
      if (e.code === 'Escape' || e.code === 'Tab') { e.preventDefault(); if (this.ui.selectOpen) { if (this.mode) this.resume(this.ui.selected); } else this.openSelect(); return; }
      I.keys.add(e.code);
      if (e.code === 'KeyQ' && !e.repeat) { I.q = true; this.tryCast('ultimate', true); }
    });
    addEventListener('keyup', e => { I.keys.delete(e.code); if (e.code === 'KeyQ') I.q = false; });
    addEventListener('blur', () => { I.keys.clear(); I.lmb = I.rmb = I.q = false; });
    cv.addEventListener('contextmenu', e => e.preventDefault());
    cv.addEventListener('pointermove', e => { I.mouse.set(e.clientX / innerWidth * 2 - 1, -(e.clientY / innerHeight) * 2 + 1); });
    cv.addEventListener('pointerdown', e => {
      I.mouse.set(e.clientX / innerWidth * 2 - 1, -(e.clientY / innerHeight) * 2 + 1);
      if (e.button === 0) I.lmb = true;
      if (e.button === 2) { I.rmb = true; this.tryCast('secondary', true); }
    });
    addEventListener('pointerup', e => { if (e.button === 0) I.lmb = false; if (e.button === 2) I.rmb = false; });
  }

  tryCast(slot, pressed = false) {
    if (this.paused || this.player.dead) return;
    const s = this.kit.slots.find(x => x.slot === slot), p = this.player;
    if (this.cooldowns[slot] > 0) return;
    if (p.qi < s.qi) { if (pressed) this.ui.toast('Not enough qi'); return; }
    p.qi -= s.qi; this.cooldowns[slot] = s.cd;
    s.cast(this.combat.api, this.kitState);
    if (slot !== 'primary') this.particles.burst(p.pos, this.kit.roots.map(e => ({ metal: 0xf3e2a6, wood: 0x58e27a, water: 0x4fb6ff, fire: 0xff6a2b, earth: 0xd8a157 })[e]), 16, 4, { y: 1.2, up: 0.6, size: 0.6 });
  }

  // --- gameplay ---------------------------------------------------------------------------------------------------
  hurtPlayer(dmg, src) {
    const p = this.player;
    if (p.dead || p.invuln > 0 || this.paused) return;
    if (p.shield > 0) { const a = Math.min(p.shield, dmg); p.shield -= a; dmg -= a; this.particles.burst(p.pos, 0xffffff, 6, 3, { y: 1 }); }
    if (dmg <= 0) return;
    p.hp -= dmg; p.invuln = 0.2; this.ui.hurt(); this.shake(0.25);
    this.ui.number(p.pos, dmg, '#ff5050', 'hurt');
    if (p.hp <= 0) { p.hp = 0; p.dead = true; p.mesh.visible = false; this.particles.burst(p.pos, [0xffffff, 0xff5050], 60, 8, { y: 1 }); setTimeout(() => this.ui.death(this.stats, this.wave), 900); }
  }
  healPlayer(n, silent = false) {
    const p = this.player; if (p.dead || n <= 0) return;
    p.hp = Math.min(p.maxHp, p.hp + n);
    if (!silent && Math.random() < 0.3) this.particles.emit(p.pos.x + (Math.random() - 0.5), 1 + Math.random(), p.pos.z + (Math.random() - 0.5), 0, 2, 0, 0x7aff9a, 0.5, 0.6);
  }
  killEnemy(e) {
    e.alive = false; this.stats.kills++;
    this.player.qi = Math.min(this.player.maxQi, this.player.qi + 2);
    this.particles.burst(e.pos, [0x9a4aff, 0x2a1a3a, 0xff3030], e.T.xp * 14 + 10, 6, { y: 0.8, up: 0.8, size: 0.9 });
    this.transients.shockwave(e.pos, 0x9a4aff, e.radius * 2.5, 0.35);
    this.scene.remove(e.mesh);
  }
  aliveCount() { return this.enemies.filter(e => e.alive).length + (this.spawnQueue?.length || 0); }
  shake(k) { this.shakeAmt = Math.min(1.6, this.shakeAmt + k); }

  updateSpawner(dt) {
    if (this.mode !== 'waves') return;
    if (this.spawnQueue.length) {
      this.spawnT -= dt;
      if (this.spawnT <= 0) {
        this.spawnT = 0.22;
        const [type, scale] = this.spawnQueue.shift(), a = Math.random() * Math.PI * 2, r = ARENA_RADIUS - 1;
        const e = createEnemy(this.scene, type, Math.cos(a) * r, Math.sin(a) * r, scale);
        this.enemies.push(e); this.particles.burst(e.pos, 0x9a4aff, 16, 4, { y: 0.5 });
      }
      return;
    }
    if (this.enemies.some(e => e.alive)) return;
    this.nextWaveT -= dt;
    if (this.nextWaveT > 0) return;
    this.wave++; this.nextWaveT = 2.5;
    const w = this.wave, scale = 1 + (w - 1) * 0.14, q = [];
    for (let i = 0; i < Math.min(26, 5 + w * 2); i++) q.push(['wolf', scale]);
    for (let i = 0; i < (w >= 2 ? Math.min(10, Math.floor(w * 0.8)) : 0); i++) q.push(['spitter', scale]);
    for (let i = 0; i < (w >= 3 ? Math.min(6, Math.floor((w - 1) / 2)) : 0); i++) q.push(['brute', scale]);
    this.spawnQueue = q.sort(() => Math.random() - 0.5);
    this.ui.toast(`Wave ${w}`);
    if (w > 1) this.healPlayer(25);
  }

  update(dt) {
    const p = this.player, I = this.input;
    this.time += dt;
    // Aim at the ground point under the cursor.
    this.ray.setFromCamera(I.mouse, this.camera);
    const hit = new THREE.Vector3();
    if (this.ray.ray.intersectPlane(this.groundPlane, hit)) { this.target.x = hit.x; this.target.z = hit.z; }
    const dx = this.target.x - p.pos.x, dz = this.target.z - p.pos.z, d = Math.hypot(dx, dz) || 1;
    if (d > 0.3) p.aim = { x: dx / d, z: dz / d };
    const k = Math.min(d, MAX_CAST_RANGE) / d;
    this.targetClamped = { x: p.pos.x + dx * k, z: p.pos.z + dz * k };
    this.reticle.position.set(this.targetClamped.x, 0.08, this.targetClamped.z);

    if (!p.dead) {
      // Movement.
      let mx = 0, mz = 0;
      if (I.keys.has('KeyW') || I.keys.has('ArrowUp')) mz -= 1; if (I.keys.has('KeyS') || I.keys.has('ArrowDown')) mz += 1;
      if (I.keys.has('KeyA') || I.keys.has('ArrowLeft')) mx -= 1; if (I.keys.has('KeyD') || I.keys.has('ArrowRight')) mx += 1;
      if (!p.dash && (mx || mz)) {
        const l = Math.hypot(mx, mz); p.pos.x += mx / l * p.speed * dt; p.pos.z += mz / l * p.speed * dt;
        if (Math.random() < 0.3) this.particles.emit(p.pos.x, 0.1, p.pos.z, 0, 0.4, 0, 0x8aa8a0, 0.5, 0.4);
      }
      const r = Math.hypot(p.pos.x, p.pos.z); if (r > ARENA_RADIUS - 0.6) { p.pos.x *= (ARENA_RADIUS - 0.6) / r; p.pos.z *= (ARENA_RADIUS - 0.6) / r; }
      p.qi = Math.min(p.maxQi, p.qi + p.qiRegen * dt);
      p.invuln = Math.max(0, p.invuln - dt);
      for (const s in this.cooldowns) this.cooldowns[s] = Math.max(0, this.cooldowns[s] - dt);
      if (I.lmb) this.tryCast('primary');
      if (I.rmb) this.tryCast('secondary');
      if (I.q) this.tryCast('ultimate');
    }

    this.combat.update(dt);
    for (const e of this.enemies) if (e.alive) updateEnemy(e, dt, this, this.camera);
    this.enemies = this.enemies.filter(e => e.alive);
    this.updateSpawner(dt);

    // Training DPS over the last 3 seconds.
    this.dpsWindow.push([this.time, this.stats.damage]);
    while (this.dpsWindow.length > 2 && this.time - this.dpsWindow[0][0] > 3) this.dpsWindow.shift();
    const first = this.dpsWindow[0]; this.stats.dps = (this.stats.damage - first[1]) / Math.max(0.5, this.time - first[0]);
  }

  frame() {
    const now = performance.now(), dt = Math.min(0.05, (now - this.last) / 1000); this.last = now;
    if (!this.paused) this.update(dt);
    const t = performance.now() / 1000;
    updatePlayerVisuals(this.player, t);
    this.seal.rotation.y = t * 0.03;
    this.particles.update(this.paused ? 0 : dt); this.transients.update(this.paused ? 0 : dt);
    // Ambient spirit motes.
    if (!this.paused && Math.random() < 0.5) { const a = Math.random() * Math.PI * 2, r = Math.random() * ARENA_RADIUS; this.particles.emit(Math.cos(a) * r, 0.2, Math.sin(a) * r, 0, 0.4 + Math.random() * 0.4, 0, 0x6affd0, 0.25, 4); }
    // Camera follow with a slight lead toward the cursor, plus shake.
    const p = this.player.pos, lead = 0.12;
    const fx = p.x + (this.targetClamped.x - p.x) * lead, fz = p.z + (this.targetClamped.z - p.z) * lead;
    this.camPos = this.camPos || new THREE.Vector3(fx, 0, fz);
    this.camPos.lerp(new THREE.Vector3(fx, 0, fz), 1 - Math.exp(-dt * 8));
    this.shakeAmt = Math.max(0, this.shakeAmt - dt * 2.5);
    const sh = this.shakeAmt * this.shakeAmt * 0.8;
    this.camera.position.copy(this.camPos).add(CAM_OFFSET).add(new THREE.Vector3((Math.random() - 0.5) * sh, (Math.random() - 0.5) * sh, (Math.random() - 0.5) * sh));
    this.camera.lookAt(this.camPos.x, 0.5, this.camPos.z);
    this.sun.position.set(this.camPos.x - 14, 30, this.camPos.z + 10); this.sun.target.position.set(this.camPos.x, 0, this.camPos.z); this.sun.target.updateMatrixWorld();
    this.ui.update(this.paused ? 0 : dt);
    this.composer.render();
  }

  resize() {
    const w = innerWidth, h = innerHeight;
    this.renderer.setSize(w, h); this.composer.setSize(w, h); this.bloom.setSize(w, h);
    this.camera.aspect = w / h; this.camera.updateProjectionMatrix();
    this.particles.mat.uniforms.uScale.value = h * this.renderer.getPixelRatio() / (2 * Math.tan(THREE.MathUtils.degToRad(this.camera.fov / 2)));
  }
}

window.game = new Game();
