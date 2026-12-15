// The cultivator and the demonic beasts: meshes, movement, status marks and enemy behaviour.
import * as THREE from 'three';
import { ELEMENTS, ORDER, ALL } from './elements.js';
import { GEO, glowMat, formationTexture, hdr, KIND, shellMat } from './vfx.js';
import { creatureTexture, clothTexture } from './textures.js';
import { tickStatus, statusVisuals, has, amtOf, helpless } from './status.js';
import { CREATURE } from './creatures.js';
const WHITE = new THREE.Color(0xffffff);

export const ARENA_RADIUS = 80; // the walkable valley (see world.js LIMIT)

// --- shared materials (made on first use) -------------------------------------------------------------------------
let M = null;
function mats() {
  if (M) return M;
  const cloth = clothTexture(); cloth.repeat.set(3, 3);
  const robe = new THREE.MeshPhysicalMaterial({ color: 0xcfc8b8, map: cloth, roughness: 0.9, sheen: 0.35, sheenColor: new THREE.Color(0xfff6e8), sheenRoughness: 0.6, side: THREE.DoubleSide });
  M = {
    robe,
    inner: new THREE.MeshPhysicalMaterial({ color: 0xa9b4b0, map: cloth, roughness: 0.85, sheen: 0.4, sheenColor: new THREE.Color(0xffffff), side: THREE.DoubleSide }),
    trim: new THREE.MeshPhysicalMaterial({ color: 0x24363a, map: cloth, roughness: 0.75, sheen: 0.5, sheenColor: new THREE.Color(0x88aaaa) }),
    skin: new THREE.MeshPhysicalMaterial({ color: 0xe2b899, roughness: 0.55, sheen: 0.3, sheenColor: new THREE.Color(0xffd0c0) }),
    hair: new THREE.MeshPhysicalMaterial({ color: 0x14100d, roughness: 0.38, sheen: 0.8, sheenColor: new THREE.Color(0x6a5a50) }),
    gold: new THREE.MeshStandardMaterial({ color: 0xd8b25a, roughness: 0.3, metalness: 1 }),
    scabbard: new THREE.MeshStandardMaterial({ color: 0x2a1a14, roughness: 0.35, metalness: 0.1 }),
    boots: new THREE.MeshStandardMaterial({ color: 0x1c1a18, roughness: 0.6 }),
    eye: new THREE.MeshStandardMaterial({ color: 0x111111, roughness: 0.2 }),
    fur: creatureTexture(0x8a8290, 0x2a2630, { streak: 0.65, seed: 3 }),
    wart: creatureTexture(0x7d9a4a, 0x22301a, { warts: 1, seed: 5 }),
    hide: creatureTexture(0x8a5a48, 0x3a2420, { seed: 7 }),
    grain: creatureTexture(0xa0784c, 0x5a3c22, { streak: 0.9, seed: 9 }),
  };
  M.grain.repeat.set(1, 3);
  return M;
}
const shadow = m => { m.traverse(o => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; } }); return m; };
function mesh(geo, mat, p = [0, 0, 0], s = [1, 1, 1], r = [0, 0, 0]) { const m = new THREE.Mesh(geo, mat); m.position.set(...p); m.scale.set(...s); m.rotation.set(...r); return m; }
// A lathe from (radius, height) pairs, with optional radial folds that deepen towards the bottom.
function lathe(pts, seg = 28, folds = 0, foldAmp = 0) {
  const g = new THREE.LatheGeometry(pts.map(([r, y]) => new THREE.Vector2(r, y)), seg);
  if (folds) {
    const p = g.attributes.position, top = Math.max(...pts.map(q => q[1])), bot = Math.min(...pts.map(q => q[1]));
    for (let i = 0; i < p.count; i++) {
      const x = p.getX(i), y = p.getY(i), z = p.getZ(i), a = Math.atan2(z, x), k = 1 + Math.sin(a * folds + Math.sin(a * 3) * 1.5) * foldAmp * ((top - y) / (top - bot));
      p.setXYZ(i, x * k, y, z * k);
    }
    g.computeVertexNormals();
  }
  return g;
}
const capsule = (r, len) => new THREE.CapsuleGeometry(r, len, 6, 14);

// --- player ---------------------------------------------------------------------------------------------------------
export function createPlayer(scene) {
  const T = mats(), g = new THREE.Group(), body = new THREE.Group();
  // A layered hanfu: a long skirt that flares with soft folds, an under-robe, a fitted upper robe with a crossed collar.
  const skirt = mesh(lathe([[0.2, 1.06], [0.26, 0.8], [0.36, 0.35], [0.44, 0.03], [0.43, 0.0]], 40, 11, 0.07), T.robe);
  const under = mesh(lathe([[0.18, 0.9], [0.3, 0.3], [0.37, 0.05]], 28, 7, 0.05), T.inner);
  const torso = mesh(lathe([[0.19, 1.04], [0.22, 1.22], [0.23, 1.38], [0.2, 1.5], [0.08, 1.58], [0.055, 1.66]], 28), T.robe, [0, 0, 0], [1.22, 1, 0.92]);
  // Crossed collar, left over right: the outer edge sweeps to the far side of the waist, the inner one tucks in at the chest.
  const outer = new THREE.CatmullRomCurve3([new THREE.Vector3(-0.075, 1.61, 0.04), new THREE.Vector3(-0.03, 1.47, 0.2), new THREE.Vector3(0.1, 1.24, 0.215), new THREE.Vector3(0.2, 1.11, 0.15)]);
  const inner = new THREE.CatmullRomCurve3([new THREE.Vector3(0.075, 1.61, 0.04), new THREE.Vector3(0.035, 1.49, 0.195), new THREE.Vector3(-0.01, 1.4, 0.21)]);
  const collarL = mesh(new THREE.TubeGeometry(outer, 18, 0.02, 6), T.trim), collarR = mesh(new THREE.TubeGeometry(inner, 10, 0.016, 6), T.trim);
  const sash = mesh(new THREE.CylinderGeometry(0.225, 0.215, 0.13, 32, 1, true), new THREE.MeshPhysicalMaterial({ color: 0x2d6e6a, roughness: 0.6, sheen: 0.6, sheenColor: new THREE.Color(0xffffff), side: THREE.DoubleSide }), [0, 1.06, 0], [1.2, 1, 0.95]);
  const ribbon = new THREE.Group(); ribbon.position.set(0.1, 1.02, 0.2);
  for (const dx of [-0.03, 0.03]) ribbon.add(mesh(new THREE.BoxGeometry(0.05, 0.5, 0.008).translate(0, -0.25, 0), sash.material, [dx, 0, 0], [1, 1, 1], [0.05, 0, dx * 3]));
  const boots = [-0.1, 0.1].map(x => mesh(capsule(0.055, 0.12), T.boots, [x, 0.05, 0.08], [1, 1, 1], [Math.PI / 2, 0, 0]));
  // Head, hair and the bun with its hairpin; long hair falling down the back.
  const head = new THREE.Group(); head.position.set(0, 1.78, 0.01);
  head.add(mesh(new THREE.SphereGeometry(0.115, 24, 18), T.skin, [0, 0, 0], [0.92, 1.1, 1]));
  head.add(mesh(new THREE.SphereGeometry(0.122, 24, 18, 0, Math.PI * 2, 0, Math.PI * 0.58), T.hair, [0, 0.012, -0.012], [0.96, 1.1, 1.04], [-0.25, 0, 0]));
  head.add(mesh(new THREE.SphereGeometry(0.06, 16, 12), T.hair, [0, 0.13, -0.035], [1, 0.85, 1]));
  head.add(mesh(new THREE.CylinderGeometry(0.006, 0.006, 0.26, 6), T.gold, [0, 0.14, -0.035], [1, 1, 1], [0, 0, Math.PI / 2]));
  for (const x of [-0.038, 0.038]) {
    head.add(mesh(new THREE.SphereGeometry(0.014, 10, 8), T.eye, [x, 0.012, 0.104], [1.3, 0.8, 0.6]));
    head.add(mesh(new THREE.BoxGeometry(0.04, 0.007, 0.01), T.hair, [x * 1.05, 0.04, 0.106], [1, 1, 1], [0, 0, x > 0 ? -0.15 : 0.15]));
  }
  head.add(mesh(new THREE.SphereGeometry(0.016, 8, 6), T.skin, [0, -0.012, 0.122], [0.8, 1.2, 0.9]));
  head.add(mesh(new THREE.BoxGeometry(0.032, 0.006, 0.008), new THREE.MeshStandardMaterial({ color: 0x8a4a40, roughness: 0.5 }), [0, -0.052, 0.104]));
  const neck = mesh(new THREE.CylinderGeometry(0.045, 0.05, 0.14, 12), T.skin, [0, 1.66, 0.01]);
  const tail = mesh(new THREE.BoxGeometry(0.17, 0.55, 0.035).translate(0, -0.275, 0), T.hair, [0, 1.82, -0.1], [1, 1, 1], [0.12, 0, 0]);
  // Arms in wide sleeves, pivoting at the shoulder.
  const arm = side => {
    const pivot = new THREE.Group(); pivot.position.set(side * 0.25, 1.5, 0);
    const sleeve = mesh(lathe([[0.055, 0], [0.075, -0.15], [0.12, -0.4], [0.17, -0.57], [0.16, -0.61]], 22, 6, 0.08), T.robe, [0, 0, 0], [0.8, 1, 0.9]);
    const hand = mesh(new THREE.SphereGeometry(0.042, 12, 10), T.skin, [0, -0.6, 0.02], [0.8, 1.2, 0.9]);
    pivot.add(sleeve, hand); pivot.rotation.z = side * 0.12; pivot.userData.hand = hand;
    return pivot;
  };
  const armL = arm(-1), armR = arm(1);
  // A sheathed sword across the back.
  const sword = new THREE.Group(); sword.position.set(0.02, 1.28, -0.2); sword.rotation.set(0, 0, 0.55); sword.scale.setScalar(0.78);
  sword.add(mesh(new THREE.CylinderGeometry(0.022, 0.018, 0.82, 10), T.scabbard));
  sword.add(mesh(new THREE.CylinderGeometry(0.014, 0.014, 0.2, 8), T.trim, [0, 0.52, 0]));
  sword.add(mesh(new THREE.BoxGeometry(0.12, 0.02, 0.04), T.gold, [0, 0.42, 0]));
  sword.add(mesh(new THREE.SphereGeometry(0.02, 8, 6), T.gold, [0, 0.63, 0]));
  body.add(skirt, under, torso, collarL, collarR, sash, ribbon, ...boots, head, neck, tail, armL, armR, sword);
  shadow(body); g.add(body);
  // Root aura: a formation circle under the feet and one mote per spirit root.
  const aura = new THREE.Mesh(GEO.plane, new THREE.MeshBasicMaterial({ map: formationTexture(0), transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, opacity: 0.45 }));
  aura.scale.setScalar(1.25); aura.position.y = 0.04; g.add(aura);
  // A ward: clear where you look straight through it, faintly lit only at its rim, as a bubble is.
  const shieldMesh = new THREE.Mesh(GEO.fsphere, shellMat(0xffffff, 0.5));
  shieldMesh.scale.setScalar(1.3); shieldMesh.position.y = 1.1; shieldMesh.visible = false; g.add(shieldMesh);
  scene.add(g);
  return {
    mesh: g, body, aura, shieldMesh, motes: [], sash, skinMat: T.skin, rig: { skirt, under, armL, armR, ribbon, tail, head }, stride: 0, castT: 0, lastPos: new THREE.Vector3(),
    pos: new THREE.Vector3(0, 0, 0), aim: { x: 0, z: -1 }, radius: 0.5, vel: new THREE.Vector3(), onGround: true, jumps: 0, dashCd: 0, moveDash: null,
    hp: 120, maxHp: 120, qi: 100, maxQi: 100, qiRegen: 9, speed: 9,
    shield: 0, shieldT: 0, shieldEnd: null, invuln: 0, hurtT: 0, dash: null, dead: false,
    guarding: false, parryWindow: 0, guardBreakT: 0, stunT: 0,
  };
}

export function setPlayerRoots(player, roots) {
  for (const m of player.motes) player.mesh.remove(m);
  player.motes = roots.map(el => { const m = new THREE.Mesh(GEO.sphere, glowMat(ELEMENTS[el].color, 1.7)); m.scale.setScalar(0.07); player.mesh.add(m); return m; });
  const col = roots.length === 1 ? ELEMENTS[roots[0]].color : roots.reduce((c, el) => c.add(new THREE.Color(ELEMENTS[el].color).multiplyScalar(1 / roots.length)), new THREE.Color(0, 0, 0));
  player.aura.material.color.copy(new THREE.Color(col)).multiplyScalar(1.4);
  player.sash.material.color.copy(new THREE.Color(col)).multiplyScalar(0.7);
}

export function updatePlayerVisuals(player, t, dt = 0.016) {
  const { mesh, body, aura, motes, rig } = player;
  mesh.position.copy(player.pos);
  // Walk cycle from the distance actually travelled.
  const moved = Math.hypot(player.pos.x - player.lastPos.x, player.pos.z - player.lastPos.z); player.lastPos.copy(player.pos);
  const speed = dt > 0 ? Math.min(12, moved / dt) : 0, walk = player.onGround ? Math.min(1, speed / 6) : 0;
  player.stride += moved * 1.9; player.castT = Math.max(0, player.castT - dt);
  const ph = player.stride;
  body.position.y = player.onGround ? Math.abs(Math.sin(ph)) * 0.04 * walk : 0;
  body.rotation.y = Math.atan2(player.aim.x, player.aim.z);
  body.rotation.x = walk * 0.08 + (player.onGround ? 0 : -0.06);
  rig.skirt.rotation.x = Math.sin(ph) * 0.05 * walk - walk * 0.05; rig.under.rotation.x = rig.skirt.rotation.x * 0.6;
  // The casting hand is the figure's own right hand (rig.armL, on its right as it faces away from the camera).
  const C = rig.armL, O = rig.armR, air = player.onGround ? 0 : -0.5, airZ = player.onGround ? 0 : 0.35;
  const cast = player.castT > 0 ? Math.sin(Math.min(1, (0.35 - player.castT) / 0.12) * Math.PI / 2) : 0;
  O.rotation.x = Math.sin(ph) * 0.45 * walk + air; O.rotation.z = 0.12 + airZ;
  C.rotation.x = -Math.sin(ph) * 0.45 * walk * (1 - cast) - cast * 1.45 + air * (1 - cast); C.rotation.z = -0.12 - airZ * (1 - cast);
  rig.ribbon.rotation.x = 0.15 + walk * 0.5 + Math.sin(t * 3) * 0.08; rig.tail.rotation.x = 0.12 + walk * 0.3 + Math.sin(t * 2.2) * 0.04;
  // Holding a technique: the casting hand goes out toward the aim (or up to the sky for a charge), the other hand
  // cups toward it, and the qi stirs the sash ribbons and hair.
  const ch = player.channel;
  player.chW = (player.chW || 0) + ((ch ? 1 : 0) - (player.chW || 0)) * Math.min(1, dt * 12);
  if (ch) player.chLast = ch;
  const w = player.chW, c = player.chLast;
  if (w > 0.001 && c) {
    const k = c.k || 0, shake = k >= 1 ? Math.sin(t * 40) * 0.03 : 0, pitch = c.pitch || 0;
    const cx = c.kind === 'charge' ? -2.85 + k * 0.1 : -1.35 - pitch * 0.9, cz = c.kind === 'charge' ? -0.12 : -0.42;
    const ox = c.kind === 'charge' ? -0.5 - k * 0.4 : c.kind === 'steer' ? -0.7 : -1.05 - pitch * 0.6, oz = c.kind === 'gather' ? -0.3 : 0.35;
    C.rotation.x += (cx + shake - C.rotation.x) * w; C.rotation.z += (cz - C.rotation.z) * w;
    O.rotation.x += (ox - O.rotation.x) * w; O.rotation.z += (oz - O.rotation.z) * w;
    const stir = w * (0.2 + 0.6 * k);
    rig.ribbon.rotation.x += stir * (0.6 + Math.sin(t * 13) * 0.25); rig.tail.rotation.x += stir * (0.25 + Math.sin(t * 11) * 0.1);
    body.rotation.x -= 0.05 * w * k;
  }
  rig.head.rotation.x = -walk * 0.06;
  aura.rotation.y = t * (0.6 + 3 * (player.chW || 0) * ((player.chLast?.k) || 0)); aura.scale.setScalar(1.25 + 0.4 * (player.chW || 0) * ((player.chLast?.k) || 0));
  motes.forEach((m, i) => { const a = t * 1.8 + i / motes.length * Math.PI * 2; m.position.set(Math.cos(a) * 0.95, 1.2 + Math.sin(t * 3 + i) * 0.15, Math.sin(a) * 0.95); });
  const wardOn = player.shield > 0 || player.guarding;
  player.shieldMesh.visible = wardOn;
  if (wardOn) {
    player.shieldMesh.rotation.y = t * (player.parryWindow > 0 ? 5.5 : 1.2);
    const parrying = player.parryWindow > 0;
    player.shieldMesh.scale.setScalar(parrying ? 1.48 : 1.3);
    player.shieldMesh.material.uniforms.uOpacity.value = parrying ? 1.0 : (player.guarding ? 0.92 : 0.85) + Math.sin(t * 4) * 0.1;
    if (player.guarding) {
      player.shieldMesh.material.uniforms.uColor.value.setRGB(parrying ? 2.6 : 1.1, parrying ? 2.2 : 1.55, parrying ? 1.1 : 2.1);
    }
  }
  body.visible = !player.firstPerson && !(player.invuln > 0 && player.dash == null && !player.moveDash && Math.floor(t * 20) % 2 === 0);
}

// --- enemies --------------------------------------------------------------------------------------------------------
export const ENEMY_TYPES = {
  wolf:    { name: 'Shadow Wolf',    hp: 42,  speed: 6.3, dmg: 8,  radius: 0.65, height: 1.3, mass: 1,   xp: 1 },
  spitter: { name: 'Venom Toad',     hp: 30,  speed: 4.2, dmg: 7,  radius: 0.6,  height: 1.1, mass: 0.9, xp: 1, ranged: true },
  brute:   { name: 'Horned Ogre',    hp: 230, speed: 3.6, dmg: 18, radius: 1.2,  height: 3.3, mass: 3.5, xp: 4 },
  dummy:   { name: 'Training Dummy', hp: 2000, speed: 0,  dmg: 0,  radius: 0.7,  height: 2.3, mass: 99,  xp: 0, dummy: true },
};

// A two-segment limb hanging from a pivot: [pivot, knee].
function limb(mat, r1, l1, r2, l2, foot) {
  const pivot = new THREE.Group(), knee = new THREE.Group();
  pivot.add(mesh(capsule(r1, l1), mat, [0, -l1 / 2, 0])); knee.position.y = -l1; pivot.add(knee);
  knee.add(mesh(capsule(r2, l2), mat, [0, -l2 / 2, 0]));
  if (foot) knee.add(foot(-l2));
  return [pivot, knee];
}
// The sculpted beasts (creatures.js): the same rigs as below, with the sculpted parts hung where the primitives were.
function sculptedMesh(type) {
  const C = CREATURE[{ wolf: 'wolf', spitter: 'toad', brute: 'ogre' }[type]]; if (!C) return null;
  const T = mats(), g = new THREE.Group(), rig = { legs: [], arms: [] };
  const part = (name, mat, p = [0, 0, 0], r = [0, 0, 0]) => mesh(C[name], mat, p, [1, 1, 1], r);
  const wetEye = new THREE.MeshPhysicalMaterial({ color: 0x0a0806, roughness: 0.05, clearcoat: 1, clearcoatRoughness: 0.03 });
  let skin;
  // A two-segment sculpted limb on a pivot, the knee at the end of the upper segment.
  const limb2 = (up, low, len) => { const pivot = new THREE.Group(), knee = new THREE.Group(); pivot.add(part(up, skin)); knee.position.y = -len; pivot.add(knee); knee.add(part(low, skin)); return [pivot, knee]; };
  if (type === 'wolf') {
    skin = new THREE.MeshStandardMaterial({ map: T.fur, roughness: 0.95, color: 0xffffff, vertexColors: true });
    g.add(part('torso', skin));
    const head = new THREE.Group(); head.position.set(0, 1.08, 0.72); g.add(head); rig.head = head;
    head.add(part('head', skin));
    // Amber eyes with a wet black pupil, set in the sockets; a black leathery nose.
    for (const x of [-0.07, 0.07]) { head.add(mesh(GEO.sphere, new THREE.MeshPhysicalMaterial({ color: 0x8a5a14, roughness: 0.1, clearcoat: 1 }), [x, 0.035, 0.125], [0.026, 0.024, 0.02])); head.add(mesh(GEO.sphere, wetEye, [x * 1.02, 0.035, 0.14], [0.012, 0.016, 0.01])); }
    head.add(mesh(GEO.sphere, new THREE.MeshPhysicalMaterial({ color: 0x111010, roughness: 0.3, clearcoat: 0.6 }), [0, -0.03, 0.34], [0.035, 0.028, 0.03]));
    for (const [x, z, ph] of [[-0.17, 0.42, 0], [0.17, 0.42, Math.PI], [-0.16, -0.4, Math.PI], [0.16, -0.4, 0]]) {
      const [p, k] = limb2('legU', 'legL', 0.3); p.position.set(x, 0.72, z); g.add(p); rig.legs.push({ p, k, ph, swing: 0.55 });
    }
    const tail = new THREE.Group(); tail.position.set(0, 0.9, -0.72); g.add(tail); rig.tail = tail;
    tail.add(part('tail', skin, [0, 0, 0], [-0.7, 0, 0]));
  } else if (type === 'spitter') {
    skin = new THREE.MeshPhysicalMaterial({ map: T.wart, roughness: 0.45, color: 0xf0f0e0, vertexColors: true, clearcoat: 0.4, clearcoatRoughness: 0.5 });
    g.add(part('body', skin, [0, 0, 0]));
    const head = new THREE.Group(); head.position.set(0, 0.62, 0.48); g.add(head); rig.head = head;
    head.add(part('head', skin));
    // The vocal sac under the chin, pale and thin-skinned; it swells as the toad readies to spit.
    const throat = mesh(new THREE.SphereGeometry(0.22, 18, 12), new THREE.MeshPhysicalMaterial({ color: 0xd8d090, roughness: 0.25, clearcoat: 0.8, transmission: 0.15, thickness: 0.3 }), [0, -0.2, 0.14], [1.1, 0.7, 0.9]); head.add(throat); rig.throat = throat;
    for (const x of [-0.24, 0.24]) {
      head.add(mesh(new THREE.SphereGeometry(0.1, 16, 12), new THREE.MeshPhysicalMaterial({ color: 0xb89030, roughness: 0.08, clearcoat: 1 }), [x, 0.2, 0.14]));
      head.add(mesh(new THREE.SphereGeometry(0.05, 10, 8), wetEye, [x * 1.05, 0.21, 0.225], [1.3, 0.7, 0.6]));
    }
  } else {
    skin = new THREE.MeshStandardMaterial({ map: T.hide, roughness: 0.7, color: 0xffffff, vertexColors: true });
    const cloth = new THREE.MeshStandardMaterial({ color: 0x3e3224, roughness: 0.95, map: T.fur });
    g.add(part('torso', skin));
    g.add(mesh(new THREE.CylinderGeometry(0.74, 0.66, 0.5, 20, 1, true), cloth, [0, 1.28, 0], [1.1, 1, 0.95]));
    const head = new THREE.Group(); head.position.set(0, 2.95, 0.22); g.add(head); rig.head = head;
    head.add(part('head', skin));
    for (const s of [-1, 1]) {
      const horn = new THREE.TubeGeometry(new THREE.QuadraticBezierCurve3(new THREE.Vector3(0, 0, 0), new THREE.Vector3(s * 0.3, 0.2, -0.05), new THREE.Vector3(s * 0.3, 0.55, -0.2)), 12, 0.06, 8);
      head.add(mesh(horn, new THREE.MeshStandardMaterial({ color: 0xd8ccb0, roughness: 0.4 }), [s * 0.2, 0.22, -0.05]));
      head.add(mesh(new THREE.ConeGeometry(0.035, 0.14, 8), new THREE.MeshStandardMaterial({ color: 0xeee4cc, roughness: 0.3 }), [s * 0.1, -0.12, 0.32], [1, 1, 1], [0.2, 0, 0]));
      head.add(mesh(GEO.sphere, wetEye, [s * 0.11, 0.05, 0.27], [0.035, 0.03, 0.02]));
      const [ap, ak] = limb2('armU', 'armL', 0.55); ap.position.set(s * 0.92, 2.45, 0.05); ap.rotation.z = s * 0.15; g.add(ap); rig.arms.push({ p: ap, k: ak, s });
      const [lp, lk] = limb2('legU', 'legL', 0.45); lp.position.set(s * 0.38, 1.25, 0); g.add(lp); rig.legs.push({ p: lp, k: lk, ph: s > 0 ? 0 : Math.PI, swing: 0.4 });
    }
    const club = mesh(new THREE.CylinderGeometry(0.13, 0.07, 1.3, 10).translate(0, -0.65, 0), new THREE.MeshStandardMaterial({ map: T.grain, roughness: 0.85 }), [0, -0.62, 0.12], [1, 1, 1], [1.2, 0, 0]);
    rig.arms[1].k.add(club);
  }
  shadow(g);
  return { g, skin, rig };
}
function enemyMesh(type) {
  const sc = sculptedMesh(type); if (sc) return sc;
  const T = mats(), g = new THREE.Group(), rig = { legs: [], arms: [] };
  const eye = glowMat(0xff3a20, 3);
  let skin;
  if (type === 'wolf') {
    skin = new THREE.MeshStandardMaterial({ map: T.fur, roughness: 0.95, color: 0xc8c0c8 });
    g.add(mesh(new THREE.SphereGeometry(0.5, 24, 16), skin, [0, 0.78, -0.12], [0.62, 0.62, 1.3]));
    g.add(mesh(new THREE.SphereGeometry(0.5, 24, 16), skin, [0, 0.86, 0.32], [0.74, 0.8, 0.8]));
    const head = new THREE.Group(); head.position.set(0, 1.08, 0.72); g.add(head); rig.head = head;
    head.add(mesh(new THREE.SphereGeometry(0.2, 20, 14), skin, [0, 0, 0], [1, 0.92, 1.15]));
    head.add(mesh(new THREE.CylinderGeometry(0.06, 0.11, 0.3, 14), skin, [0, -0.05, 0.25], [1, 0.8, 1], [Math.PI / 2 + 0.15, 0, 0]));
    head.add(mesh(new THREE.SphereGeometry(0.035, 10, 8), T.eye, [0, -0.02, 0.41]));
    for (const x of [-0.1, 0.1]) { head.add(mesh(new THREE.ConeGeometry(0.06, 0.17, 8), skin, [x, 0.18, -0.03], [1, 1, 0.6], [-0.15, 0, x * 1.5])); head.add(mesh(GEO.sphere, eye, [x * 0.8, 0.05, 0.17], [0.025, 0.02, 0.02])); }
    for (const [x, z, ph] of [[-0.17, 0.42, 0], [0.17, 0.42, Math.PI], [-0.16, -0.4, Math.PI], [0.16, -0.4, 0]]) {
      const [p, k] = limb(skin, 0.075, 0.3, 0.05, 0.3, y => mesh(new THREE.SphereGeometry(0.06, 10, 8), skin, [0, y - 0.03, 0.04], [1, 0.6, 1.4]));
      p.position.set(x, 0.72, z); g.add(p); rig.legs.push({ p, k, ph, swing: 0.55 });
    }
    const tail = new THREE.Group(); tail.position.set(0, 0.9, -0.72); g.add(tail); rig.tail = tail;
    tail.add(mesh(new THREE.CylinderGeometry(0.09, 0.03, 0.62, 10).translate(0, -0.31, 0), skin, [0, 0, 0], [1, 1, 1], [-0.7, 0, 0]));
  } else if (type === 'spitter') {
    skin = new THREE.MeshStandardMaterial({ map: T.wart, roughness: 0.55, color: 0xffffff });
    const bg = new THREE.SphereGeometry(0.5, 32, 22), p = bg.attributes.position;
    for (let i = 0; i < p.count; i++) { const y = p.getY(i); p.setY(i, y < -0.2 ? -0.2 + (y + 0.2) * 0.4 : y); }
    bg.computeVertexNormals();
    g.add(mesh(bg, skin, [0, 0.52, -0.05], [1.3, 0.95, 1.4]));
    const head = new THREE.Group(); head.position.set(0, 0.62, 0.48); g.add(head); rig.head = head;
    head.add(mesh(new THREE.SphereGeometry(0.42, 24, 16), skin, [0, 0, 0], [1.1, 0.62, 0.85]));
    const throat = mesh(new THREE.SphereGeometry(0.22, 18, 12), new THREE.MeshStandardMaterial({ color: 0xb8d87a, roughness: 0.3, emissive: 0x5aa020, emissiveIntensity: 0.6 }), [0, -0.2, 0.14], [1.1, 0.7, 0.9]); head.add(throat); rig.throat = throat;
    for (const x of [-0.24, 0.24]) {
      head.add(mesh(new THREE.SphereGeometry(0.11, 16, 12), new THREE.MeshStandardMaterial({ color: 0xd8c040, roughness: 0.15, emissive: 0x302800 }), [x, 0.2, 0.12]));
      head.add(mesh(new THREE.SphereGeometry(0.05, 10, 8), T.eye, [x * 1.05, 0.22, 0.21], [1, 1.3, 0.6]));
    }
    for (const s of [-1, 1]) {
      g.add(mesh(capsule(0.13, 0.36), skin, [s * 0.52, 0.28, -0.32], [1, 1, 1], [1.1, 0, s * 0.5]));
      g.add(mesh(new THREE.SphereGeometry(0.1, 12, 8), skin, [s * 0.62, 0.06, -0.06], [1.2, 0.4, 2]));
      g.add(mesh(capsule(0.06, 0.3), skin, [s * 0.36, 0.22, 0.52], [1, 1, 1], [0.3, 0, s * 0.3]));
    }
  } else if (type === 'brute') {
    skin = new THREE.MeshStandardMaterial({ map: T.hide, roughness: 0.75, color: 0xffffff });
    const cloth = new THREE.MeshStandardMaterial({ color: 0x3e3224, roughness: 0.95, map: T.fur });
    g.add(mesh(capsule(0.55, 0.7), skin, [0, 2.05, 0], [1.3, 1, 0.95]));
    g.add(mesh(new THREE.SphereGeometry(0.6, 24, 16), skin, [0, 1.6, 0.12], [1.15, 0.85, 0.95]));
    g.add(mesh(new THREE.CylinderGeometry(0.72, 0.62, 0.55, 20), cloth, [0, 1.3, 0], [1.1, 1, 0.95]));
    const head = new THREE.Group(); head.position.set(0, 2.95, 0.22); g.add(head); rig.head = head;
    head.add(mesh(new THREE.SphereGeometry(0.33, 22, 16), skin, [0, 0, 0], [1, 0.95, 1]));
    head.add(mesh(new THREE.SphereGeometry(0.2, 16, 12), skin, [0, -0.14, 0.2], [1.3, 0.8, 0.9]));
    for (const s of [-1, 1]) {
      const horn = new THREE.TubeGeometry(new THREE.QuadraticBezierCurve3(new THREE.Vector3(0, 0, 0), new THREE.Vector3(s * 0.3, 0.2, -0.05), new THREE.Vector3(s * 0.3, 0.55, -0.2)), 12, 0.06, 8);
      head.add(mesh(horn, new THREE.MeshStandardMaterial({ color: 0xd8ccb0, roughness: 0.4 }), [s * 0.2, 0.18, 0]));
      head.add(mesh(new THREE.ConeGeometry(0.04, 0.16, 8), new THREE.MeshStandardMaterial({ color: 0xeee4cc, roughness: 0.3 }), [s * 0.12, -0.22, 0.32], [1, 1, 1], [0.2, 0, 0]));
      head.add(mesh(GEO.sphere, eye, [s * 0.11, 0.06, 0.29], [0.04, 0.03, 0.03]));
      const [ap, ak] = limb(skin, 0.2, 0.55, 0.18, 0.5, y => mesh(new THREE.SphereGeometry(0.2, 14, 10), skin, [0, y - 0.1, 0.02]));
      ap.position.set(s * 0.92, 2.45, 0.05); ap.rotation.z = s * 0.15; g.add(ap); rig.arms.push({ p: ap, k: ak, s });
      const [lp, lk] = limb(skin, 0.24, 0.45, 0.2, 0.45, y => mesh(new THREE.BoxGeometry(0.3, 0.14, 0.42), skin, [0, y - 0.1, 0.08]));
      lp.position.set(s * 0.38, 1.25, 0); g.add(lp); rig.legs.push({ p: lp, k: lk, ph: s > 0 ? 0 : Math.PI, swing: 0.4 });
    }
    // A knotted club in the right hand.
    const club = mesh(new THREE.CylinderGeometry(0.13, 0.07, 1.3, 10).translate(0, -0.65, 0), new THREE.MeshStandardMaterial({ map: T.grain, roughness: 0.85 }), [0, -0.55, 0.1], [1, 1, 1], [1.2, 0, 0]);
    rig.arms[1].k.add(club);
  } else {
    // A wooden training dummy: a post with three arms and a leg, held in a frame.
    skin = new THREE.MeshStandardMaterial({ map: T.grain, roughness: 0.6, color: 0xffffff });
    const dark = new THREE.MeshStandardMaterial({ map: T.grain, roughness: 0.7, color: 0x8a7a6a });
    g.add(mesh(new THREE.CylinderGeometry(0.17, 0.18, 1.55, 18), skin, [0, 1.35, 0]));
    g.add(mesh(new THREE.SphereGeometry(0.17, 18, 10, 0, Math.PI * 2, 0, Math.PI / 2), skin, [0, 2.12, 0]));
    for (const s of [-1, 1]) g.add(mesh(new THREE.CylinderGeometry(0.032, 0.026, 0.5, 8).translate(0, 0.25, 0), skin, [s * 0.08, 1.62, 0.12], [1, 1, 1], [1.25, 0, -s * 0.38]));
    g.add(mesh(new THREE.CylinderGeometry(0.034, 0.028, 0.5, 8).translate(0, 0.25, 0), skin, [0, 1.38, 0.14], [1, 1, 1], [1.45, 0, 0]));
    const leg = new THREE.Group(); leg.position.set(0, 0.95, 0.15); leg.rotation.x = 0.75; g.add(leg);
    leg.add(mesh(new THREE.CylinderGeometry(0.045, 0.04, 0.5, 8).translate(0, -0.25, 0), skin));
    for (const s of [-1, 1]) { g.add(mesh(new THREE.BoxGeometry(0.1, 2.1, 0.1), dark, [s * 0.55, 1.05, -0.05])); g.add(mesh(new THREE.BoxGeometry(0.22, 0.08, 0.5), dark, [s * 0.55, 0.04, -0.05])); }
    for (const y of [1.0, 1.85]) g.add(mesh(new THREE.BoxGeometry(1.2, 0.09, 0.07), dark, [0, y, -0.18]));
  }
  shadow(g);
  return { g, skin, rig };
}

// What has happened to a beast shows on its body, not as a glow: fire chars the hide in black patches with cracks
// that glow while it burns; frost builds white rime on the faces turned to the sky and a clear glaze elsewhere;
// water darkens the hide, makes it glossy and runs down it in streaks; mud cakes the legs. Each beast's skin carries
// its own amounts, which ease in and out (a hide dries over a few seconds, char fades slowly, frost melts into wet).
const STATUS_GLSL = `
  varying vec3 vStW; varying vec3 vStN;
  uniform float uFrost, uWet, uChar, uBurn, uMud, uFloor, uStT, uPale, uSick, uWound, uDust, uDustH; uniform vec3 uHead;
  float stH(vec3 p){ return fract(sin(dot(p, vec3(127.1, 311.7, 74.7))) * 43758.5453); }
  float stN(vec3 p){ vec3 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
    return mix(mix(mix(stH(i), stH(i + vec3(1,0,0)), f.x), mix(stH(i + vec3(0,1,0)), stH(i + vec3(1,1,0)), f.x), f.y),
               mix(mix(stH(i + vec3(0,0,1)), stH(i + vec3(1,0,1)), f.x), mix(stH(i + vec3(0,1,1)), stH(i + vec3(1,1,1)), f.x), f.y), f.z); }
  float stF(vec3 p){ return stN(p) * 0.55 + stN(p * 2.3 + 7.1) * 0.3 + stN(p * 5.1 + 3.3) * 0.15; }
`;
function statusSkin(mat) {
  const u = { uFrost: { value: 0 }, uWet: { value: 0 }, uChar: { value: 0 }, uBurn: { value: 0 }, uMud: { value: 0 }, uFloor: { value: 0 }, uStT: { value: 0 }, uPale: { value: 0 }, uSick: { value: 0 }, uWound: { value: 0 }, uDust: { value: 0 }, uDustH: { value: 2 }, uHead: { value: new THREE.Vector3() } };
  mat.userData.st = u; mat.customProgramCacheKey = () => 'status-skin-4';
  mat.onBeforeCompile = sh => {
    Object.assign(sh.uniforms, u);
    sh.vertexShader = 'varying vec3 vStW; varying vec3 vStN;\n' + sh.vertexShader.replace('#include <project_vertex>', `#include <project_vertex>
      vStW = (modelMatrix * vec4(transformed, 1.0)).xyz; vStN = normalize(mat3(modelMatrix) * objectNormal);`);
    sh.fragmentShader = STATUS_GLSL + sh.fragmentShader
      .replace('#include <color_fragment>', `#include <color_fragment>
        float stn = stF(vStW * 2.2), stUp = clamp(vStN.y * 0.65 + 0.45, 0.0, 1.0);
        // Water: porous hide darkens; runnels stream down it.
        float run = smoothstep(0.55, 0.8, stN(vec3(vStW.x * 9.0, vStW.y * 1.2 + uStT * 0.9, vStW.z * 9.0)));
        diffuseColor.rgb *= 1.0 - uWet * (0.38 + 0.15 * run);
        // Mud cakes the legs from the ground up, patchy at its edge.
        float stMud = uMud * smoothstep(1.25, 0.35, vStW.y - uFloor + (stn - 0.5) * 0.7);
        diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.2, 0.15, 0.1) * (0.8 + stn * 0.4), stMud);
        // Fire: black char in patches.
        float stCh = uChar * smoothstep(0.5, 0.64, stn + uChar * 0.1);
        diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.035, 0.03, 0.028), stCh);
        // Frost: rime on the upper faces, a thin pale glaze everywhere else.
        float stRime = uFrost * smoothstep(0.38, 0.72, stUp * 0.75 + stn * 0.45);
        diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.86, 0.92, 0.97), stRime);
        diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * vec3(0.8, 0.92, 1.08) + vec3(0.05, 0.08, 0.12), uFrost * (1.0 - stRime) * 0.8);
        // Weak, afraid or asleep: the blood leaves the hide; it goes grey and dull.
        float stL = dot(diffuseColor.rgb, vec3(0.3, 0.59, 0.11));
        diffuseColor.rgb = mix(diffuseColor.rgb, vec3(stL) * vec3(1.02, 1.0, 1.04) * 1.08, uPale * 0.6);
        // Poison: sickly yellow-green blotches spreading, with dark veins running through them.
        float stSk = uSick * smoothstep(0.56, 0.74, stF(vStW * 1.9 + 5.0) + uSick * 0.06);
        float stVn = 1.0 - smoothstep(0.0, 0.022, abs(stF(vStW * 4.3 + 2.0) - 0.5));
        diffuseColor.rgb *= mix(vec3(1.0), vec3(0.86, 0.95, 0.62), uSick * 0.7);
        diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * vec3(0.7, 0.85, 0.3) + vec3(0.16, 0.18, 0.04) * (0.7 + stn * 0.6), stSk * 0.85);
        diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.08, 0.11, 0.05), stVn * uSick * 0.7);
        // Exposed: the hide splits along cracks, raw and dark red inside, with blood run down from them.
        float stWd = uWound * (1.0 - smoothstep(0.0, 0.03, abs(stF(vStW * 2.6 + 17.0) - 0.5)));
        float stBl = uWound * smoothstep(0.74, 0.86, stN(vec3(vStW.x * 9.0, vStW.y * 0.7 + 3.0, vStW.z * 9.0))) * smoothstep(0.0, 0.08, 0.5 - abs(stF(vStW * 2.6 + 17.0) - 0.5) + 0.06) * 0.55;
        diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.2, 0.018, 0.012), max(stWd, stBl) * 0.8);
        // Blinded: grit and dust caked on the head and shoulders.
        float stDs = uDust * smoothstep(uDustH * 0.55, uDustH * 0.15, distance(vStW, uHead) + (stn - 0.5) * uDustH * 0.3);
        diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.55, 0.5, 0.42) * (0.8 + stn * 0.4), stDs * 0.85);`)
      .replace('#include <roughnessmap_fragment>', `#include <roughnessmap_fragment>
        roughnessFactor = mix(roughnessFactor, 0.16, uWet * 0.85 * (1.0 - stCh));
        roughnessFactor = mix(roughnessFactor, 0.45, stMud * 0.8);
        roughnessFactor = mix(roughnessFactor, 0.95, stCh);
        roughnessFactor = mix(roughnessFactor, 0.25, max(stWd, stBl));
        roughnessFactor = mix(roughnessFactor, 0.35, stSk * 0.5);
        roughnessFactor = mix(roughnessFactor, 0.97, stDs);
        roughnessFactor = mix(roughnessFactor, mix(0.08, 0.75, stRime / max(uFrost, 1e-3)), uFrost * 0.9);`)
      .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
        // A blow's light (and a charge's flicker) sits on the rim of the body, not flooded over it: the hide keeps its
        // shading and colour face-on while the outline flares in the colour of what struck it.
        { float stRim = 1.0 - abs(dot(normal, normalize(vViewPosition))); totalEmissiveRadiance *= 0.2 + 2.4 * stRim * stRim; }
        // While it burns, the char splits along cracks that glow and pulse; hoar frost catches the light in specks.
        float stCr = 1.0 - smoothstep(0.0, 0.045, abs(stF(vStW * 3.1 + 11.0) - 0.5));
        float stFl = 0.65 + 0.35 * sin(uStT * 9.0 + stn * 20.0);
        totalEmissiveRadiance += vec3(1.0, 0.33, 0.07) * stCr * uBurn * smoothstep(0.05, 0.6, stCh) * stFl * 1.8;
        totalEmissiveRadiance += vec3(0.9, 0.95, 1.0) * step(0.992, stH(floor(vStW * 38.0))) * stRime * 0.7;`);
  };
  return u;
}

const barGeo = new THREE.PlaneGeometry(1, 0.12);
export function createEnemy(scene, type, x, z, scale = 1) {
  const T = ENEMY_TYPES[type], { g, skin, rig } = enemyMesh(type), st = statusSkin(skin);
  g.position.set(x, 0, z); scene.add(g);
  const hpBar = new THREE.Group();
  const bg = new THREE.Mesh(barGeo, new THREE.MeshBasicMaterial({ color: 0x000000, transparent: true, opacity: 0.6, depthWrite: false }));
  const fg = new THREE.Mesh(barGeo, new THREE.MeshBasicMaterial({ color: type === 'dummy' ? 0xd8c070 : 0xe04848, depthWrite: false }));
  fg.position.z = 0.001; hpBar.add(bg, fg); hpBar.position.y = type === 'brute' ? 3.7 : type === 'dummy' ? 2.6 : 1.7; hpBar.scale.x = T.radius * 1.8;
  g.add(hpBar);
  const marks = ALL.map(el => { const m = new THREE.Mesh(GEO.sphere, glowMat(ELEMENTS[el].color, 2.6)); m.scale.setScalar(0.11); m.visible = false; hpBar.add(m); return m; });
  return {
    type, T, mesh: g, skin, rig, stride: Math.random() * 6, hpBar, fg, markMeshes: marks, alive: true,
    pos: g.position, radius: T.radius, height: T.height, mass: T.mass, floor: 0,
    hp: T.hp * scale, maxHp: T.hp * scale, dmg: T.dmg * (0.85 + scale * 0.15), speed: T.speed * (0.9 + Math.random() * 0.2),
    kb: new THREE.Vector2(), atkCd: 0.6 + Math.random(), shootCd: 1.5 + Math.random() * 1.5,
    marks: {}, burnDps: 0, rooted: 0, frozen: 0, stunned: 0, mud: 0, zoneSlow: 0, slowT: 0, slowAmt: 0,
    reactCd: 0, flash: 0, hop: 0, sinceHit: 9, dotAcc: 0, dotShown: 0,
    st, look: { frost: 0, wet: 0, char: 0, burn: 0, mud: 0, emit: 0 },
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
  tickStatus(game, e, dt); if (!e.alive) return;

  // Damage over time: burning and wood's poison.
  const dps = e.burnDps + (e.marks.wood ? 3 * game.passive.potency : 0);
  if (dps > 0) { e.dotAcc += dps * dt; if (e.dotAcc >= 4 || (e.dotAcc > 0 && (e.dotShown += dt) > 0.5)) { const d = e.dotAcc; e.dotAcc = 0; e.dotShown = 0; game.combat.dealRaw(e, d, e.marks.fire ? ELEMENTS.fire.css : ELEMENTS.wood.css, true); if (!e.alive) return; } }

  // Speed: every slow multiplies.
  let mult = 1;
  if (e.marks.water) mult *= 0.65; if (e.marks.wood) mult *= 0.8; if (e.marks.earth) mult *= 0.85;
  if (e.marks.ice) mult *= 0.5; if (e.marks.wind) mult *= 0.8;
  if (e.mud > 0) mult *= 0.35; if (e.slowT > 0) mult *= 1 - e.slowAmt; if (e.zoneSlow > 0) mult *= 1 - e.zoneSlow;
  e.zoneSlow = 0;
  const held = e.rooted > 0 || e.frozen > 0 || e.stunned > 0 || helpless(e), disabled = e.frozen > 0 || e.stunned > 0 || helpless(e);
  if (has(e, 'weaken')) mult *= 0.75;

  const p = game.player.pos, dx = p.x - e.pos.x, dz = p.z - e.pos.z, dist = Math.hypot(dx, dz) || 1;
  // Grass on fire burns what stands in it; frosted grass slows.
  const cell = game.world.cellAt(e.pos.x, e.pos.z);
  if (cell?.state === 1 && !e.T.dummy) { e.marks.fire = Math.max(e.marks.fire || 0, 1.5); e.burnDps = Math.max(e.burnDps, 7); }
  if (cell?.state === 3) e.zoneSlow = Math.max(e.zoneSlow, 0.35);
  let mx = 0, mz = 0;
  if (!held && !e.T.dummy && !game.player.dead) {
    if (e.T.ranged) { const want = dist > 10 ? 1 : dist < 7 ? -1 : 0; mx = dx / dist * want; mz = dz / dist * want; if (want === 0) { mx = -dz / dist * 0.4; mz = dx / dist * 0.4; } }
    else { mx = dx / dist; mz = dz / dist; }
    // Terrified: it runs from you. Blinded, or you veiled and more than a few paces off: it has lost you and wanders.
    if (has(e, 'fear')) { mx = -dx / dist * 1.25; mz = -dz / dist * 1.25; }
    else if (has(e, 'blind') || (has(game.player, 'veil') && dist > 3.5)) {
      e.wander = (e.wander ?? Math.random() * 6.28) + (Math.random() - 0.5) * dt * 6;
      const k = has(e, 'blind') ? 0.55 : 0.35; mx = Math.cos(e.wander) * k; mz = Math.sin(e.wander) * k;
    }
    // Separation from other enemies.
    for (const o of game.enemies) {
      if (o === e || !o.alive) continue;
      const ox = e.pos.x - o.pos.x, oz = e.pos.z - o.pos.z, d2 = ox * ox + oz * oz, min = e.radius + o.radius;
      if (d2 < min * min && d2 > 1e-4) { const d = Math.sqrt(d2), push = (min - d) / min * 1.5; mx += ox / d * push; mz += oz / d * push; }
    }
  }
  const sp = e.speed * mult, ox = e.pos.x, oz = e.pos.z;
  e.pos.x += (mx * sp + e.kb.x) * dt; e.pos.z += (mz * sp + e.kb.y) * dt;
  e.kb.multiplyScalar(Math.max(0, 1 - 7 * dt));
  const r = Math.hypot(e.pos.x, e.pos.z); if (r > ARENA_RADIUS + 4) { e.pos.x *= (ARENA_RADIUS + 4) / r; e.pos.z *= (ARENA_RADIUS + 4) / r; }
  e.pos.y = e.floor; e.floor = game.world.resolve(e.pos, e.radius * 0.8, e.height);
  const moved = Math.hypot(e.pos.x - ox, e.pos.z - oz); e.stride += moved * (e.type === 'brute' ? 1.3 : 2.4);
  animateRig(e, dt, Math.min(1, moved / Math.max(1e-4, dt) / 3), game.time);

  // Attacks.
  e.atkCd -= dt; e.shootCd -= dt;
  if (!disabled && !game.player.dead && !e.T.dummy) {
    const reach = Math.abs(p.y - e.floor) < 2 ? e.radius + game.player.radius + 0.35 : 0;
    const weak = (e.marks.earth ? 0.7 : 1) * (1 - amtOf(e, 'weaken'));
    // A terrified beast does not fight; a blinded one mostly swings at air; a sealed one cannot spit; a veiled
    // cultivator is out of sight beyond a few paces.
    const lost = has(e, 'fear') || (has(game.player, 'veil') && dist > 3.5), miss = has(e, 'blind') && Math.random() < amtOf(e, 'blind');
    if (!lost && !e.T.ranged && dist < reach && e.atkCd <= 0) { e.atkCd = 1.1; e.hop = 0.25; if (miss) game.ui?.reaction?.({ x: e.pos.x, y: e.pos.y + e.height * 0.7, z: e.pos.z }, 'Miss', '#c8c0b0'); else game.hurtPlayer(e.dmg * weak, e); }
    if (!lost && !has(e, 'silence') && e.T.ranged && dist < 16 && e.shootCd <= 0) { e.shootCd = 2.2 + Math.random(); if (!miss) game.combat.hostileShot(e, e.dmg * weak); }
  }

  // Training dummies recover once left alone.
  if (e.T.dummy && e.sinceHit > 3) e.hp = Math.min(e.maxHp, e.hp + e.maxHp * dt);

  // Visuals.
  if (!e.T.dummy && (mx || mz) && !held) e.mesh.rotation.y = has(e, 'fear') || has(e, 'blind') || has(game.player, 'veil') && dist > 3.5 ? Math.atan2(mx, mz) : Math.atan2(dx, dz);
  e.hop = Math.max(0, e.hop - dt);
  e.mesh.position.y = e.floor + (e.hop > 0 ? Math.sin(e.hop / 0.25 * Math.PI) * 0.4 : 0) + (e.stunned > 0 ? Math.abs(Math.sin(game.time * 10)) * 0.15 : 0);
  e.flash = Math.max(0, e.flash - dt);
  // A blow lights the hide for a moment in the colour of what struck it (fire orange, water blue, qi gold), and the
  // body gives under it: squashed down and out, springing back. A charged beast flickers faintly violet.
  const zap = e.marks.thunder && Math.random() < 0.2;
  if (e.flash > 0) {
    // A blow lights the hide in the colour of what struck it. Pale colours (wind, frost, steel) would bleach the
    // beast white at full strength, so the brighter and greyer the colour, the weaker the glow.
    const f = (e.flash / 0.14) ** 1.5, c = e.skin.emissive.setHex(e.flashCol ?? 0xfff0d8);
    const mx = Math.max(c.r, c.g, c.b), sat = mx > 0 ? (mx - Math.min(c.r, c.g, c.b)) / mx : 0;
    c.lerp(WHITE, 0.1); e.skin.emissiveIntensity = (0.22 + 0.62 * sat) * f * (e.flashK ?? 1);
  }
  else { e.skin.emissive.setHex(zap ? 0x120a2c : 0x000000); e.skin.emissiveIntensity = 1; }
  e.recoil = Math.max(0, (e.recoil || 0) - dt);
  { const r = e.recoil > 0 ? Math.sin((1 - e.recoil / 0.2) * Math.PI) * e.recoil / 0.2 : 0; e.mesh.scale.set(1 + 0.09 * r, 1 - 0.12 * r, 1 + 0.09 * r); }
  statusLook(e, dt, game);
  statusVisuals(game, e, dt);
  e.fg.scale.x = Math.max(0.001, e.hp / e.maxHp); e.fg.position.x = -(1 - e.fg.scale.x) / 2;
  e.hpBar.quaternion.copy(camera.quaternion).premultiply(tmpQ.copy(e.mesh.quaternion).invert());
  let k = 0; const shown = ALL.filter(el => e.marks[el]);
  e.markMeshes.forEach((m, i) => { const on = !!e.marks[ALL[i]]; m.visible = on; if (on) { m.position.set((k - (shown.length - 1) / 2) * 0.28 / e.hpBar.scale.x, 0.22, 0); m.scale.set(0.11 / e.hpBar.scale.x, 0.11, 0.11); k++; } });
}

// Ease each beast's status toward what is on it, write it to its skin, and throw off what it would throw off:
// flames and smoke while burning (steam if it is also wet), drips while wet, cold mist while frozen, sparks while charged.
const tmpV = new THREE.Vector3();
function statusLook(e, dt, game) {
  const L = e.look, u = e.st, m = e.marks, ease = (v, to, up, down) => v + Math.max(-down * dt, Math.min(up * dt, to - v));
  const frozen = e.frozen > 0;
  const wasFrost = L.frost;
  L.frost = ease(L.frost, frozen ? 1 : m.ice ? 0.5 : 0, 3, 0.5);
  L.burn = ease(L.burn, m.fire ? 1 : 0, 3, 0.8);
  L.wet = ease(L.wet, m.water || e.mud > 0 ? 1 : 0, 4, 0.22 + L.burn * 0.8);
  if (wasFrost > L.frost) L.wet = Math.min(1, L.wet + (wasFrost - L.frost) * 1.2); // melting frost leaves it wet
  L.char = Math.min(1, Math.max(0, L.char + (L.burn > 0.2 ? dt * 0.45 : -dt * 0.05)));
  L.mud = ease(L.mud, e.mud > 0 ? 1 : m.earth ? 0.6 : 0, 3, 0.15);
  const F = e.fx || {};
  L.pale = ease(L.pale || 0, F.weaken || F.fear || F.sleep ? 1 : 0, 2, 0.6); L.sick = ease(L.sick || 0, F.poison ? 1 : 0, 1.2, 0.3);
  L.wound = ease(L.wound || 0, F.expose ? 1 : 0, 4, 0.4); L.dust = ease(L.dust || 0, F.blind ? 1 : 0, 4, 0.5);
  u.uPale.value = L.pale; u.uSick.value = L.sick; u.uWound.value = L.wound; u.uDust.value = L.dust; u.uDustH.value = Math.max(0.8, (e.height || 2) * 0.55);
  if (L.dust > 0) { const yaw = e.mesh.rotation.y, f = (e.radius || 0.6) * 0.8; u.uHead.value.set(e.pos.x + Math.sin(yaw) * f, e.pos.y + (e.height || 2) * 0.8, e.pos.z + Math.cos(yaw) * f); }
  u.uFrost.value = L.frost; u.uWet.value = L.wet; u.uChar.value = L.char; u.uBurn.value = L.burn; u.uMud.value = L.mud; u.uFloor.value = e.floor; u.uStT.value = game.time;
  if (!dt || e.T.dummy && !L.burn && !L.wet && !L.frost) return;
  const P = game.particles, S = game.smoke, h = e.height || 2, r = e.radius || 0.8;
  const body = (lo = 0.15, hi = 0.95) => tmpV.set(e.pos.x + (Math.random() - 0.5) * r * 1.3, e.pos.y + h * (lo + Math.random() * (hi - lo)), e.pos.z + (Math.random() - 0.5) * r * 1.3);
  const n = k => { const f = k * dt; return Math.floor(f) + (Math.random() < f % 1 ? 1 : 0); };
  for (let i = n(L.burn * 40); i--;) { const p = body(); P.emit(p.x, p.y, p.z, (Math.random() - 0.5) * 0.6, 1.4 + Math.random() * 1.8, (Math.random() - 0.5) * 0.6, Math.random() < 0.25 ? 0xffc060 : Math.random() < 0.6 ? 0xff6a20 : 0xe03a10, 0.5 + Math.random() * 0.45, 0.4 + Math.random() * 0.35, 2.4, 1, 0.15, KIND.flame); }
  for (let i = n(L.burn * 5 + L.char * 1.5); i--;) { const p = body(0.6, 1.1); S?.emit(p.x, p.y, p.z, (Math.random() - 0.5) * 0.4, 1.2 + Math.random(), (Math.random() - 0.5) * 0.4, Math.random() < 0.5 ? 0x2a2624 : 0x3a3430, 0.5 + Math.random() * 0.4, 1.6 + Math.random(), 2.2, 0.9, 1.2, L.burn); }
  if (L.burn > 0.2 && L.wet > 0.2) for (let i = n(10 * L.wet); i--;) { const p = body(0.3, 1); S?.emit(p.x, p.y, p.z, 0, 1.5 + Math.random(), 0, 0xe8ecef, 0.4, 0.9, 2.4, 1.2, 1.5, 0); }
  if (P.streaks) for (let i = n(L.wet * 12 * (1 - L.frost)); i--;) { const p = body(0.25, 0.9); P.streaks.emit(p.x, p.y, p.z, 0, -0.5, 0, 0xcfe4f0, 0.1, 0.6, -14, 0); }
  for (let i = n(L.frost * 5); i--;) { const p = body(0.2, 0.9); S?.emit(p.x, p.y, p.z, (Math.random() - 0.5) * 0.3, -0.35, (Math.random() - 0.5) * 0.3, 0xe6eef4, 0.45, 1.3, 1.6, -0.25, 1.6, 0); }
  for (let i = n(L.mud * 3 * (e.mud > 0 ? 1 : 0)); i--;) { const p = body(0.05, 0.35); (P.chunks || P.streaks)?.emit(p.x, p.y, p.z, 0, -0.2, 0, 0x3a2a1c, 0.14, 0.5, -12, 0); }
  if (m.thunder && Math.random() < dt * 3) { const p = body(0.3, 1); game.schoolfx?.crackle?.(p.clone(), 0.6, 0xb8c8ff, false, 0.07); }
  // A burning beast lights the ground round it.
  if (L.burn > 0.5 && Math.random() < dt * 1.5) game.schoolfx?.light?.(e.pos, 0xff7a2a, 10 * L.burn, 6, 0.6, 1.2);
}

// Limbs swing with the distance travelled; idle creatures breathe; the ogre swings its club when it strikes.
function animateRig(e, dt, walk, t) {
  const r = e.rig; if (!r) return;
  const ph = e.stride;
  for (const L of r.legs) { const a = Math.sin(ph + L.ph); L.p.rotation.x = a * L.swing * walk; L.k.rotation.x = Math.max(0, -Math.cos(ph + L.ph)) * 0.7 * walk; }
  if (r.tail) { r.tail.rotation.y = Math.sin(t * 6 + ph) * 0.35; r.tail.rotation.x = -0.1 + walk * 0.3; }
  if (r.head) r.head.rotation.x = Math.sin(ph * 2) * 0.05 * walk + Math.sin(t * 1.5) * 0.03;
  if (r.throat) r.throat.scale.set(1.2, 0.8, 1).multiplyScalar(1 + Math.max(0, Math.sin(t * 4)) * 0.18);
  const strike = e.hop > 0 ? Math.sin((1 - e.hop / 0.25) * Math.PI) : 0;
  for (const A of r.arms) { A.p.rotation.x = -Math.sin(ph + (A.s > 0 ? Math.PI : 0)) * 0.35 * walk - (A.s > 0 ? strike * 1.8 : 0); A.k.rotation.x = -0.3 - (A.s > 0 ? strike * 0.6 : 0); }
}
