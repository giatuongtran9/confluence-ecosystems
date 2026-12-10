// The cultivator and the demonic beasts: meshes, movement, status marks and enemy behaviour.
import * as THREE from 'three';
import { ELEMENTS, ORDER } from './elements.js';
import { GEO, glowMat, solidMat, formationTexture, hdr } from './vfx.js';

export const ARENA_RADIUS = 80; // the walkable valley (see world.js LIMIT)

// --- player ---------------------------------------------------------------------------------------------------------
export function createPlayer(scene) {
  const g = new THREE.Group();
  const robe = new THREE.Mesh(new THREE.ConeGeometry(0.62, 1.5, 10, 1, true), solidMat(0xe9e4d6));
  robe.position.y = 0.8; robe.castShadow = true;
  const sash = new THREE.Mesh(new THREE.CylinderGeometry(0.33, 0.36, 0.16, 12), solidMat(0x2d6e6a)); sash.position.y = 1.18; sash.castShadow = true;
  const torso = new THREE.Mesh(new THREE.CylinderGeometry(0.26, 0.34, 0.55, 10), solidMat(0xe9e4d6)); torso.position.y = 1.4; torso.castShadow = true;
  const head = new THREE.Mesh(GEO.sphere, solidMat(0xf0d2b4)); head.scale.setScalar(0.24); head.position.y = 1.86; head.castShadow = true;
  const hair = new THREE.Mesh(GEO.sphere, solidMat(0x141414)); hair.scale.set(0.25, 0.2, 0.26); hair.position.set(0, 1.93, -0.04);
  const bun = new THREE.Mesh(GEO.sphere, solidMat(0x141414)); bun.scale.setScalar(0.12); bun.position.set(0, 2.12, -0.06);
  const pin = new THREE.Mesh(GEO.box, glowMat(0xf3e2a6, 1.6)); pin.scale.set(0.36, 0.025, 0.025); pin.position.set(0, 2.14, -0.06);
  const sleeveL = new THREE.Mesh(new THREE.ConeGeometry(0.16, 0.6, 8, 1, true), solidMat(0xe9e4d6)); sleeveL.position.set(-0.36, 1.32, 0.05); sleeveL.rotation.z = 0.5;
  const sleeveR = sleeveL.clone(); sleeveR.position.x = 0.36; sleeveR.rotation.z = -0.5;
  const body = new THREE.Group(); body.add(robe, sash, torso, head, hair, bun, pin, sleeveL, sleeveR);
  // Facing marker: a sword at the back, pointing where you aim.
  const sword = new THREE.Mesh(GEO.box, glowMat(0xcfd8e0, 1)); sword.scale.set(0.05, 0.05, 1); sword.position.set(0.25, 1.5, -0.3); sword.rotation.z = 0.6;
  body.add(sword);
  g.add(body);
  // Root aura: a formation circle under the feet and one mote per spirit root.
  const aura = new THREE.Mesh(GEO.plane, new THREE.MeshBasicMaterial({ map: formationTexture(0), transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, opacity: 0.55 }));
  aura.scale.setScalar(1.25); aura.position.y = 0.04; g.add(aura);
  const shieldMesh = new THREE.Mesh(GEO.sphere, new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.18, depthWrite: false, blending: THREE.AdditiveBlending }));
  shieldMesh.scale.setScalar(1.3); shieldMesh.position.y = 1.1; shieldMesh.visible = false; g.add(shieldMesh);
  scene.add(g);
  return {
    mesh: g, body, aura, shieldMesh, motes: [],
    pos: new THREE.Vector3(0, 0, 0), aim: { x: 0, z: -1 }, radius: 0.5, vel: new THREE.Vector3(), onGround: true, jumps: 0, dashCd: 0, moveDash: null,
    hp: 120, maxHp: 120, qi: 100, maxQi: 100, qiRegen: 9, speed: 9,
    shield: 0, shieldT: 0, shieldEnd: null, invuln: 0, hurtT: 0, dash: null, dead: false,
  };
}

export function setPlayerRoots(player, roots) {
  for (const m of player.motes) player.mesh.remove(m);
  player.motes = roots.map(el => { const m = new THREE.Mesh(GEO.sphere, glowMat(ELEMENTS[el].color, 2.6)); m.scale.setScalar(0.11); player.mesh.add(m); return m; });
  const col = roots.length === 1 ? ELEMENTS[roots[0]].color : roots.reduce((c, el) => c.add(new THREE.Color(ELEMENTS[el].color).multiplyScalar(1 / roots.length)), new THREE.Color(0, 0, 0));
  player.aura.material.color.copy(new THREE.Color(col)).multiplyScalar(1.4);
  player.body.children[1].material = solidMat(new THREE.Color(col).getHex());
}

export function updatePlayerVisuals(player, t) {
  const { mesh, body, aura, motes } = player;
  mesh.position.copy(player.pos);
  body.position.y = 0.12 + Math.sin(t * 2.4) * 0.06;
  body.rotation.y = Math.atan2(player.aim.x, player.aim.z);
  body.visible = !player.firstPerson;
  aura.rotation.y = t * 0.6;
  motes.forEach((m, i) => { const a = t * 1.8 + i / motes.length * Math.PI * 2; m.position.set(Math.cos(a) * 0.95, 1.2 + Math.sin(t * 3 + i) * 0.15, Math.sin(a) * 0.95); });
  player.shieldMesh.visible = player.shield > 0;
  if (player.shield > 0) { player.shieldMesh.rotation.y = t; player.shieldMesh.material.opacity = 0.14 + Math.sin(t * 6) * 0.04; }
  if (!player.firstPerson) body.visible = !(player.invuln > 0 && player.dash == null && !player.moveDash && Math.floor(t * 20) % 2 === 0);
}

// --- enemies --------------------------------------------------------------------------------------------------------
export const ENEMY_TYPES = {
  wolf:    { name: 'Shadow Wolf',    hp: 42,  speed: 6.3, dmg: 8,  radius: 0.65, height: 1.3, mass: 1,   xp: 1 },
  spitter: { name: 'Venom Toad',     hp: 30,  speed: 4.2, dmg: 7,  radius: 0.6,  height: 1.1, mass: 0.9, xp: 1, ranged: true },
  brute:   { name: 'Horned Ogre',    hp: 230, speed: 3.6, dmg: 18, radius: 1.2,  height: 3.3, mass: 3.5, xp: 4 },
  dummy:   { name: 'Training Dummy', hp: 2000, speed: 0,  dmg: 0,  radius: 0.7,  height: 2.3, mass: 99,  xp: 0, dummy: true },
};

function enemyMesh(type) {
  const g = new THREE.Group(), skin = new THREE.MeshStandardMaterial({ color: 0x3a3045, roughness: 0.8, emissive: 0x000000 });
  const add = (geo, mat, s, p, r) => { const m = new THREE.Mesh(geo, mat); m.scale.set(...s); m.position.set(...p); if (r) m.rotation.set(...r); m.castShadow = true; g.add(m); return m; };
  const eye = glowMat(0xff3030, 3);
  if (type === 'wolf') {
    skin.color.set(0x3b3346);
    add(GEO.box, skin, [0.6, 0.55, 1.2], [0, 0.65, 0]); add(GEO.box, skin, [0.45, 0.42, 0.5], [0, 0.9, 0.7]);
    add(GEO.box, skin, [0.25, 0.2, 0.3], [0, 0.82, 1.02]);
    add(GEO.cone, skin, [0.1, 0.25, 0.1], [-0.15, 1.2, 0.62]); add(GEO.cone, skin, [0.1, 0.25, 0.1], [0.15, 1.2, 0.62]);
    for (const [x, z] of [[-0.2, 0.4], [0.2, 0.4], [-0.2, -0.4], [0.2, -0.4]]) add(GEO.box, skin, [0.14, 0.45, 0.14], [x, 0.22, z]);
    add(GEO.box, skin, [0.1, 0.1, 0.6], [0, 0.85, -0.8], [0.6, 0, 0]);
    add(GEO.sphere, eye, [0.06, 0.06, 0.06], [-0.12, 0.98, 0.95]); add(GEO.sphere, eye, [0.06, 0.06, 0.06], [0.12, 0.98, 0.95]);
  } else if (type === 'spitter') {
    skin.color.set(0x35503a);
    add(GEO.sphere, skin, [0.6, 0.48, 0.62], [0, 0.55, 0]);
    add(GEO.sphere, glowMat(0x9dff5a, 2), [0.28, 0.12, 0.1], [0, 0.5, 0.55]);
    add(GEO.sphere, eye, [0.1, 0.1, 0.1], [-0.25, 0.95, 0.3]); add(GEO.sphere, eye, [0.1, 0.1, 0.1], [0.25, 0.95, 0.3]);
    for (const x of [-0.45, 0.45]) add(GEO.box, skin, [0.2, 0.15, 0.45], [x, 0.12, 0.2]);
  } else if (type === 'brute') {
    skin.color.set(0x5a3838);
    add(GEO.box, skin, [1.4, 1.5, 1], [0, 1.6, 0]); add(GEO.box, skin, [0.7, 0.6, 0.65], [0, 2.65, 0.15]);
    add(GEO.cone, solidMat(0xe0d6c0), [0.14, 0.6, 0.14], [-0.3, 3.1, 0.15], [0, 0, 0.4]); add(GEO.cone, solidMat(0xe0d6c0), [0.14, 0.6, 0.14], [0.3, 3.1, 0.15], [0, 0, -0.4]);
    add(GEO.box, skin, [0.4, 1.3, 0.4], [-0.95, 1.4, 0.1]); add(GEO.box, skin, [0.4, 1.3, 0.4], [0.95, 1.4, 0.1]);
    add(GEO.box, skin, [0.45, 0.9, 0.45], [-0.35, 0.45, 0]); add(GEO.box, skin, [0.45, 0.9, 0.45], [0.35, 0.45, 0]);
    add(GEO.sphere, eye, [0.08, 0.08, 0.08], [-0.15, 2.72, 0.48]); add(GEO.sphere, eye, [0.08, 0.08, 0.08], [0.15, 2.72, 0.48]);
  } else {
    skin.color.set(0x8a6a44);
    add(GEO.cyl, skin, [0.12, 2, 0.12], [0, 1, 0]); add(GEO.cyl, solidMat(0xc9b06a), [0.42, 0.9, 0.42], [0, 1.35, 0]);
    add(GEO.box, skin, [1.4, 0.12, 0.12], [0, 1.6, 0]); add(GEO.sphere, solidMat(0xc9b06a), [0.28, 0.28, 0.28], [0, 2.05, 0]);
    add(GEO.cyl, solidMat(0x4a3a2a), [0.6, 0.12, 0.6], [0, 0.06, 0]);
  }
  return { g, skin };
}

const barGeo = new THREE.PlaneGeometry(1, 0.12);
export function createEnemy(scene, type, x, z, scale = 1) {
  const T = ENEMY_TYPES[type], { g, skin } = enemyMesh(type);
  g.position.set(x, 0, z); scene.add(g);
  const hpBar = new THREE.Group();
  const bg = new THREE.Mesh(barGeo, new THREE.MeshBasicMaterial({ color: 0x000000, transparent: true, opacity: 0.6, depthWrite: false }));
  const fg = new THREE.Mesh(barGeo, new THREE.MeshBasicMaterial({ color: type === 'dummy' ? 0xd8c070 : 0xe04848, depthWrite: false }));
  fg.position.z = 0.001; hpBar.add(bg, fg); hpBar.position.y = type === 'brute' ? 3.7 : type === 'dummy' ? 2.6 : 1.7; hpBar.scale.x = T.radius * 1.8;
  g.add(hpBar);
  const marks = ORDER.map(el => { const m = new THREE.Mesh(GEO.sphere, glowMat(ELEMENTS[el].color, 2.6)); m.scale.setScalar(0.11); m.visible = false; hpBar.add(m); return m; });
  return {
    type, T, mesh: g, skin, hpBar, fg, markMeshes: marks, alive: true,
    pos: g.position, radius: T.radius, height: T.height, mass: T.mass, floor: 0,
    hp: T.hp * scale, maxHp: T.hp * scale, dmg: T.dmg * (0.85 + scale * 0.15), speed: T.speed * (0.9 + Math.random() * 0.2),
    kb: new THREE.Vector2(), atkCd: 0.6 + Math.random(), shootCd: 1.5 + Math.random() * 1.5,
    marks: {}, burnDps: 0, rooted: 0, frozen: 0, stunned: 0, mud: 0, zoneSlow: 0, slowT: 0, slowAmt: 0,
    reactCd: 0, flash: 0, hop: 0, sinceHit: 9, dotAcc: 0, dotShown: 0,
  };
}

const MARK_DUR = 4, tmpQ = new THREE.Quaternion();
export const markDuration = pot => MARK_DUR * Math.max(1, pot);

export function updateEnemy(e, dt, game, camera) {
  // Status timers.
  for (const el in e.marks) if ((e.marks[el] -= dt) <= 0) delete e.marks[el];
  if (!e.marks.fire) e.burnDps = 0;
  e.rooted = Math.max(0, e.rooted - dt); e.frozen = Math.max(0, e.frozen - dt); e.stunned = Math.max(0, e.stunned - dt);
  e.mud = Math.max(0, e.mud - dt); e.slowT = Math.max(0, e.slowT - dt); e.reactCd = Math.max(0, e.reactCd - dt);
  e.sinceHit += dt;

  // Damage over time: burning and wood's poison.
  const dps = e.burnDps + (e.marks.wood ? 3 * game.passive.potency : 0);
  if (dps > 0) { e.dotAcc += dps * dt; if (e.dotAcc >= 4 || (e.dotAcc > 0 && (e.dotShown += dt) > 0.5)) { const d = e.dotAcc; e.dotAcc = 0; e.dotShown = 0; game.combat.dealRaw(e, d, e.marks.fire ? ELEMENTS.fire.css : ELEMENTS.wood.css, true); if (!e.alive) return; } }

  // Speed: every slow multiplies.
  let mult = 1;
  if (e.marks.water) mult *= 0.65; if (e.marks.wood) mult *= 0.8; if (e.marks.earth) mult *= 0.85;
  if (e.mud > 0) mult *= 0.35; if (e.slowT > 0) mult *= 1 - e.slowAmt; if (e.zoneSlow > 0) mult *= 1 - e.zoneSlow;
  e.zoneSlow = 0;
  const held = e.rooted > 0 || e.frozen > 0 || e.stunned > 0, disabled = e.frozen > 0 || e.stunned > 0;

  const p = game.player.pos, dx = p.x - e.pos.x, dz = p.z - e.pos.z, dist = Math.hypot(dx, dz) || 1;
  // Grass on fire burns what stands in it; frosted grass slows.
  const cell = game.world.cellAt(e.pos.x, e.pos.z);
  if (cell?.state === 1 && !e.T.dummy) { e.marks.fire = Math.max(e.marks.fire || 0, 1.5); e.burnDps = Math.max(e.burnDps, 7); }
  if (cell?.state === 3) e.zoneSlow = Math.max(e.zoneSlow, 0.35);
  let mx = 0, mz = 0;
  if (!held && !e.T.dummy && !game.player.dead) {
    if (e.T.ranged) { const want = dist > 10 ? 1 : dist < 7 ? -1 : 0; mx = dx / dist * want; mz = dz / dist * want; if (want === 0) { mx = -dz / dist * 0.4; mz = dx / dist * 0.4; } }
    else { mx = dx / dist; mz = dz / dist; }
    // Separation from other enemies.
    for (const o of game.enemies) {
      if (o === e || !o.alive) continue;
      const ox = e.pos.x - o.pos.x, oz = e.pos.z - o.pos.z, d2 = ox * ox + oz * oz, min = e.radius + o.radius;
      if (d2 < min * min && d2 > 1e-4) { const d = Math.sqrt(d2), push = (min - d) / min * 1.5; mx += ox / d * push; mz += oz / d * push; }
    }
  }
  const sp = e.speed * mult;
  e.pos.x += (mx * sp + e.kb.x) * dt; e.pos.z += (mz * sp + e.kb.y) * dt;
  e.kb.multiplyScalar(Math.max(0, 1 - 7 * dt));
  const r = Math.hypot(e.pos.x, e.pos.z); if (r > ARENA_RADIUS + 4) { e.pos.x *= (ARENA_RADIUS + 4) / r; e.pos.z *= (ARENA_RADIUS + 4) / r; }
  e.pos.y = e.floor; e.floor = game.world.resolve(e.pos, e.radius * 0.8, e.height);

  // Attacks.
  e.atkCd -= dt; e.shootCd -= dt;
  if (!disabled && !game.player.dead && !e.T.dummy) {
    const reach = Math.abs(p.y - e.floor) < 2 ? e.radius + game.player.radius + 0.35 : 0;
    const weak = e.marks.earth ? 0.7 : 1;
    if (!e.T.ranged && dist < reach && e.atkCd <= 0) { e.atkCd = 1.1; e.hop = 0.25; game.hurtPlayer(e.dmg * weak, e); }
    if (e.T.ranged && dist < 16 && e.shootCd <= 0) { e.shootCd = 2.2 + Math.random(); game.combat.hostileShot(e, e.dmg * weak); }
  }

  // Training dummies recover once left alone.
  if (e.T.dummy && e.sinceHit > 3) e.hp = Math.min(e.maxHp, e.hp + e.maxHp * dt);

  // Visuals.
  if (!e.T.dummy && (mx || mz) && !held) e.mesh.rotation.y = Math.atan2(dx, dz);
  e.hop = Math.max(0, e.hop - dt);
  e.mesh.position.y = e.floor + (e.hop > 0 ? Math.sin(e.hop / 0.25 * Math.PI) * 0.4 : 0) + (e.stunned > 0 ? Math.abs(Math.sin(game.time * 10)) * 0.15 : 0);
  e.flash = Math.max(0, e.flash - dt);
  e.skin.emissive.setHex(e.flash > 0 ? 0xffffff : e.frozen > 0 ? 0x2a6aa0 : e.marks.fire ? 0x501800 : 0x000000);
  e.skin.emissiveIntensity = e.flash > 0 ? 0.9 : 1;
  e.fg.scale.x = Math.max(0.001, e.hp / e.maxHp); e.fg.position.x = -(1 - e.fg.scale.x) / 2;
  e.hpBar.quaternion.copy(camera.quaternion).premultiply(tmpQ.copy(e.mesh.quaternion).invert());
  let k = 0; const shown = ORDER.filter(el => e.marks[el]);
  e.markMeshes.forEach((m, i) => { const on = !!e.marks[ORDER[i]]; m.visible = on; if (on) { m.position.set((k - (shown.length - 1) / 2) * 0.28 / e.hpBar.scale.x, 0.22, 0); m.scale.set(0.11 / e.hpBar.scale.x, 0.11, 0.11); k++; } });
}
