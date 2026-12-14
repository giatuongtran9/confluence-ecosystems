// Buffs, debuffs and crowd control: what an ability does to a body other than hurt it.
//
// A technique can quicken you, harden your skin, fill you with strength or stillness, hide you in a veil; or it can
// weaken a beast, open its hide, poison it, blind it, frighten it, put it to sleep, seal its techniques or throw it
// into the air. Every one of these shows on the body it is on, as a real body would show it, and never as a coloured
// glow or an icon over the head: a weakened beast is pale and slumped and sweating, a poisoned one is blotched and
// fuming, an exposed one bleeds from cracks in its hide, a blinded one has grit in its eyes and wanders, a frightened
// one trembles and runs, a sleeping one sags and breathes slowly, a sealed one wears a paper talisman on its brow, a
// rooted one has vines up its legs. On you: haste leaves wind streaks and kicked-up dust, stone skin grows plates of
// rock that crumble when it ends, might flushes the skin and steams off you in a heat shimmer, renewal breathes warm
// vapour and pollen-fine motes, focus lifts gravel off the ground round your feet, and a veil makes you hard to see.
//
// Statuses live on a unit as unit.fx[kind] = { t, dur, amt, age }. The older crowd control (stun, root, freeze, slow)
// keeps its own fields, so applyStatus routes those there.
import * as THREE from 'three';

export const STATUS = {
  // buffs (on you)
  haste: { name: 'Haste', css: '#d8eef6', buff: true, amt: 0.35, desc: 'faster on your feet; dash recovers sooner' },
  stoneskin: { name: 'Stone Skin', css: '#c4b8a4', buff: true, amt: 0.45, desc: 'takes less damage' },
  might: { name: 'Might', css: '#ff9a5a', buff: true, amt: 0.35, desc: 'deals more damage' },
  regen: { name: 'Renewal', css: '#b8e07a', buff: true, amt: 6, desc: 'heals every second' },
  focus: { name: 'Focus', css: '#f3e2a6', buff: true, amt: 1, desc: 'qi flows twice as fast; techniques recover sooner' },
  veil: { name: 'Veiled', css: '#dfe7ea', buff: true, amt: 1, desc: 'beasts lose sight of you beyond a few paces' },
  // debuffs (on beasts and the rival)
  weaken: { name: 'Weakened', css: '#c8b8a8', amt: 0.45, desc: 'deals less damage' },
  expose: { name: 'Exposed', css: '#e0584a', amt: 0.35, desc: 'takes more damage' },
  poison: { name: 'Poisoned', css: '#9ab84a', amt: 8, desc: 'loses health every second' },
  blind: { name: 'Blinded', css: '#b0a080', amt: 0.7, desc: 'wanders; most attacks miss' },
  fear: { name: 'Terrified', css: '#c0c8e0', amt: 1, desc: 'runs away and cannot attack' },
  sleep: { name: 'Asleep', css: '#b0c0e8', amt: 1, desc: 'cannot act until struck' },
  silence: { name: 'Sealed', css: '#e8d8a0', amt: 1, desc: 'cannot use techniques or spit' },
  lift: { name: 'Airborne', css: '#dfe7ea', amt: 2.4, desc: 'thrown into the air, helpless until it lands' },
};
const CC = { stun: ['Stunned', '#f0e0a0'], root: ['Rooted', '#a8c070'], freeze: ['Frozen', '#cfe8ff'], slow: ['Slowed', '#b0c8d8'] };
export const BUFF_KINDS = Object.keys(STATUS).filter(k => STATUS[k].buff);
export const DEBUFF_KINDS = [...Object.keys(STATUS).filter(k => !STATUS[k].buff), ...Object.keys(CC)];

export const has = (u, k) => !!u?.fx?.[k];
export const amtOf = (u, k) => u?.fx?.[k]?.amt || 0;
// Damage a unit takes and deals, after what is on it.
export const takenMul = u => !u?.fx ? 1 : (1 + amtOf(u, 'expose')) * (1 - amtOf(u, 'stoneskin'));
export const dealtMul = u => !u?.fx ? 1 : (1 + amtOf(u, 'might')) * (1 - amtOf(u, 'weaken'));
// Asleep or in the air: can do nothing at all. Silenced, terrified or helpless: no techniques.
export const helpless = u => has(u, 'sleep') || has(u, 'lift');
export const sealed = u => helpless(u) || has(u, 'silence') || has(u, 'fear');

// Put a status on a unit. Returns true if it took. A status already there is refreshed, not stacked.
export function applyStatus(game, u, kind, duration, amount) {
  if (!u || u.alive === false || u.dead || !(duration > 0)) return false;
  if (CC[kind]) {
    if (u.T?.dummy && kind !== 'slow') return false;
    const fresh = kind === 'stun' ? !(u.stunned > 0) : kind === 'root' ? !(u.rooted > 0) : kind === 'freeze' ? !(u.frozen > 0) : !(u.slowT > 0);
    if (kind === 'stun') u.stunned = Math.max(u.stunned || 0, duration);
    else if (kind === 'root') u.rooted = Math.max(u.rooted || 0, duration);
    else if (kind === 'freeze') u.frozen = Math.max(u.frozen || 0, duration);
    else { const a = amount ?? 0.5; u.slowAmt = u.slowT > 0 ? Math.max(u.slowAmt, a) : a; u.slowT = Math.max(u.slowT || 0, duration); }
    if (fresh) label(game, u, CC[kind][0], CC[kind][1]);
    return true;
  }
  const D = STATUS[kind]; if (!D) return false;
  if (u.T?.dummy && (kind === 'fear' || kind === 'sleep' || kind === 'blind' || kind === 'lift')) return false;
  const F = u.fx || (u.fx = {}), amt = amount ?? D.amt, cur = F[kind];
  // A rival is a cultivator, not a beast: it shakes off sleep and fear in half the time.
  if (u.isRival && (kind === 'sleep' || kind === 'fear')) duration *= 0.5;
  if (cur && kind === 'lift') return true; // already in the air: it comes down before it can be thrown again
  if (cur) { cur.t = Math.max(cur.t, duration); cur.dur = Math.max(cur.dur, cur.t); cur.amt = Math.max(cur.amt, amt); return true; }
  F[kind] = { t: duration, dur: duration, amt, age: 0, acc: 0 };
  label(game, u, D.name, D.css);
  if (kind === 'lift') { u.liftBase = u.pos.y; }
  return true;
}
function label(game, u, name, css) {
  if (u === game.player) return; // your own buffs are named in the HUD
  game.ui?.reaction?.({ x: u.pos.x, y: (u.pos.y || 0) + (u.height || 1.9) * 0.6, z: u.pos.z }, name, css);
}
// End a status early (a sleeper struck awake).
export function clearStatus(game, u, kind) { if (u?.fx?.[kind]) { u.fx[kind].t = 0; tickStatus(game, u, 0); } }

// Run a unit's statuses forward. Poison hurts, renewal heals; what ends, ends in its own way.
export function tickStatus(game, u, dt) {
  const F = u.fx; if (!F) return;
  for (const k in F) {
    const s = F[k]; s.age += dt; s.t -= dt;
    if (k === 'poison' && u.alive !== false && dt) {
      s.acc += s.amt * (game.passive?.potency || 1) * dt;
      if (s.acc >= 4) { const d = s.acc; s.acc = 0; game.combat.dealRaw(u, d, STATUS.poison.css, true); }
    }
    if (k === 'regen' && u === game.player && dt) game.healPlayer(s.amt * dt, true);
    if (s.t <= 0) { delete F[k]; ended(game, u, k); }
  }
}
function ended(game, u, k) {
  const P = game.particles;
  if (k === 'lift') {
    // The body comes down in a thud of dust and lies stunned for a moment.
    P?.dust?.(u.pos, (u.radius || 0.6) * 2, { count: 10, life: 1.2 });
    if (u.alive !== false && u !== game.player) { u.stunned = Math.max(u.stunned || 0, 0.35); game.combat.dealRaw?.(u, 6 * (game.passive?.potency || 1), '#e8dcc8', true); }
    game.shake?.(0.08);
  }
  if (k === 'stoneskin' && u.vis?.plates) crumble(game, u);
  if (k === 'veil' && u.vis) setVeil(u, 1);
  if (k === 'silence' && u.vis?.tag) { u.vis.tag.visible = false; }
  if (k === 'sleep' && u.alive !== false) label(game, u, 'Awake', '#e8e8e8');
}

// ---------------------------------------------------------------------------------------------------------------
// The look of a status on a body
// ---------------------------------------------------------------------------------------------------------------
const tv = new THREE.Vector3(), tq = new THREE.Vector3();
let BARK, PAPER, ROCK, HELIX;
function bark() {
  return BARK ??= new THREE.MeshStandardMaterial({ color: 0x5a4a30, roughness: 0.92, metalness: 0 });
}
// A paper talisman: aged rice paper with a red seal and strokes of ink that read as writing without being any.
function paper() {
  if (PAPER) return PAPER;
  const c = document.createElement('canvas'); c.width = 64; c.height = 160; const x = c.getContext('2d');
  const g = x.createLinearGradient(0, 0, 0, 160); g.addColorStop(0, '#e8d9a8'); g.addColorStop(1, '#d6c48e'); x.fillStyle = g; x.fillRect(0, 0, 64, 160);
  for (let i = 0; i < 400; i++) { x.fillStyle = `rgba(120,90,40,${Math.random() * 0.08})`; x.fillRect(Math.random() * 64, Math.random() * 160, 2, 2); }
  x.strokeStyle = '#a8231a'; x.lineWidth = 3; x.strokeRect(5, 5, 54, 150);
  x.strokeStyle = '#1a1410'; x.lineCap = 'round';
  let y = 22; while (y < 128) { x.lineWidth = 2 + Math.random() * 3; x.beginPath(); const x0 = 18 + Math.random() * 10; x.moveTo(x0, y); x.quadraticCurveTo(32 + (Math.random() - 0.5) * 30, y + 6, 46 - Math.random() * 10, y + Math.random() * 10); x.stroke(); y += 8 + Math.random() * 9; }
  x.fillStyle = '#b02a1e'; x.beginPath(); x.arc(32, 140, 9, 0, 6.28); x.fill(); x.strokeStyle = '#e8d9a8'; x.lineWidth = 1.5; x.strokeRect(27, 135, 10, 10);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
  return PAPER = new THREE.MeshStandardMaterial({ map: t, roughness: 0.85, side: THREE.DoubleSide });
}
function rock() { return ROCK ??= new THREE.MeshStandardMaterial({ color: 0x7a7268, roughness: 0.95, metalness: 0, flatShading: true }); }
// Three vines winding up a unit-height, unit-radius column, thick at the ground and thin at the top.
function helix() {
  if (HELIX) return HELIX;
  const parts = [];
  for (let v = 0; v < 3; v++) {
    const pts = []; for (let i = 0; i <= 24; i++) { const k = i / 24, a = v * 2.09 + k * 7.5; pts.push(new THREE.Vector3(Math.cos(a) * (1 - k * 0.25), k, Math.sin(a) * (1 - k * 0.25))); }
    const geo = new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 48, 0.09, 6);
    const pos = geo.attributes.position; // taper
    for (let i = 0; i < pos.count; i++) { const y = pos.getY(i); tq.set(pos.getX(i), 0, pos.getZ(i)); const c = tq.clone().normalize().multiplyScalar(1 - y * 0.25); const s = 1 - y * 0.6; pos.setXYZ(i, c.x + (tq.x - c.x) * s, y, c.z + (tq.z - c.z) * s); }
    geo.computeVertexNormals(); parts.push(geo);
  }
  HELIX = parts; return HELIX;
}

// What a unit wears for its statuses, made the first time it needs one.
function vis(u) { return u.vis || (u.vis = { stand: 0, pale: 0 }); }
// The point at a unit's head, a little forward of its face.
function head(u, person, out = tv) {
  const yaw = person ? Math.atan2(u.aim?.x || 0, u.aim?.z || 1) : u.mesh.rotation.y, h = person ? 1.62 : (u.height || 1.8) * 0.82, f = person ? 0.16 : (u.radius || 0.6) * 0.75;
  return out.set(u.pos.x + Math.sin(yaw) * f, (u.pos.y || 0) + h, u.pos.z + Math.cos(yaw) * f);
}
const rate = (k, dt) => { const f = k * dt; return Math.floor(f) + (Math.random() < f % 1 ? 1 : 0); };

// Draw every status on a unit for this frame. person: the player or the rival (a robed figure); otherwise a beast.
// Call after the unit's own animation has placed its mesh this frame.
export function statusVisuals(game, u, dt, person = false) {
  const F = u.fx || {}, V = vis(u), P = game.particles, S = game.smoke, C = P?.chunks || P?.streaks, St = P?.streaks, H = game.haze, t = game.time;
  const r = u.radius || 0.6, h = person ? 1.8 : (u.height || 1.8);
  const body = (lo, hi, out = tq) => out.set(u.pos.x + (Math.random() - 0.5) * r * 1.2, (u.pos.y || 0) + h * (lo + Math.random() * (hi - lo)), u.pos.z + (Math.random() - 0.5) * r * 1.2);
  const M = u.mesh;
  // --- posture: slumped, sagging, swaying, trembling or thrown up in the air ------------------------------------
  let pitch = 0, roll = 0, sink = 0, lift = 0;
  if (F.weaken) pitch += 0.16;
  if (F.sleep) { const b = Math.sin(t * 1.4); pitch += 0.12 + b * 0.02; roll += 0.22; sink += 0.08 * h; }
  if (F.fear) { roll += (Math.random() - 0.5) * 0.06; pitch += (Math.random() - 0.5) * 0.04 - 0.05; }
  if (u.stunned > 0 && !person) roll += Math.sin(t * 5.5) * 0.12;
  if (F.blind) roll += Math.sin(t * 7) * 0.05;
  if (F.lift) { const s = F.lift, k = Math.min(1, s.age / s.dur); lift = s.amt * 4 * k * (1 - k); pitch += Math.sin(k * Math.PI) * 0.7; }
  const ease = 1 - Math.exp(-dt * 8);
  V.pitch = (V.pitch || 0) + (pitch - (V.pitch || 0)) * ease; V.roll = (V.roll || 0) + (roll - (V.roll || 0)) * ease; V.sink = (V.sink || 0) + (sink - (V.sink || 0)) * ease;
  if (M) { M.rotation.x = V.pitch; M.rotation.z = V.roll; M.position.y += lift - V.sink; }
  if (!dt) return;

  // --- beasts and the rival -------------------------------------------------------------------------------------
  // Sweat runs off a weakened or frightened body; its breath shows, slow and deep in sleep, quick when afraid.
  const sweat = (F.weaken ? 4 : 0) + (F.fear ? 9 : 0);
  for (let i = rate(sweat, dt); i--;) { const p = body(0.55, 0.95); St?.emit(p.x, p.y, p.z, 0, -0.3, 0, 0xdde6ea, 0.05, 0.5, -12, 0); }
  V.breath = (V.breath || 0) - dt;
  if ((F.weaken || F.sleep || F.fear || F.focus) && V.breath <= 0) {
    V.breath = F.fear ? 0.45 : F.sleep ? 2.2 : F.focus ? 1.6 : 1.1;
    const p = head(u, person), yaw = person ? Math.atan2(u.aim?.x || 0, u.aim?.z || 1) : M.rotation.y, v = F.sleep ? 0.25 : 0.6;
    for (let i = 0; i < 3; i++) S?.emit(p.x, p.y - 0.05, p.z, Math.sin(yaw) * v + (Math.random() - 0.5) * 0.1, 0.05, Math.cos(yaw) * v + (Math.random() - 0.5) * 0.1, 0xeef1f3, 0.12 + i * 0.05, 1.1, 1.6, 0.15, 1.8, 0);
  }
  // Poison: a sour green-grey reek off the hide, and bile dripping from the mouth.
  if (F.poison) {
    for (let i = rate(4, dt); i--;) { const p = body(0.4, 1); S?.emit(p.x, p.y, p.z, (Math.random() - 0.5) * 0.3, 0.35, (Math.random() - 0.5) * 0.3, 0x707a48, 0.3 + Math.random() * 0.2, 1.3, 1.8, 0.25, 1.6, 0); }
    for (let i = rate(3, dt); i--;) { const p = head(u, person); C?.emit(p.x, p.y - 0.12, p.z, 0, -0.4, 0, 0x7a9030, 0.05, 0.6, -14, 0); }
  }
  // Exposed: blood runs from the cracks in its hide.
  if (F.expose) for (let i = rate(3, dt); i--;) { const p = body(0.3, 0.85); C?.emit(p.x, p.y, p.z, 0, -0.2, 0, 0x4a0a08, 0.06, 0.7, -14, 0.2); }
  // Blinded: grit and dust hang round its head; it shakes and paws at it.
  if (F.blind) for (let i = rate(5, dt); i--;) { const p = head(u, person); S?.emit(p.x + (Math.random() - 0.5) * 0.5, p.y + (Math.random() - 0.5) * 0.3, p.z + (Math.random() - 0.5) * 0.5, (Math.random() - 0.5) * 0.4, -0.05, (Math.random() - 0.5) * 0.4, 0x8a7c64, 0.28, 0.8, 1.4, -0.1, 2.2, 0); }
  // Sealed: a paper talisman pasted to its brow, fluttering.
  if (F.silence) {
    if (!V.tag) {
      V.tag = new THREE.Mesh(new THREE.PlaneGeometry(0.17, 0.42), paper()); V.tag.castShadow = true;
      (person ? u.body || M : M).add(V.tag);
    }
    const T = V.tag; T.visible = true;
    if (person) T.position.set(0, 1.72, 0.13); else T.position.set(0, h * 0.82, r * 0.82);
    T.rotation.set(-0.15 + Math.sin(t * 9 + u.pos.x) * 0.12, 0, Math.sin(t * 6) * 0.05);
    const k = Math.min(1, F.silence.age / 0.15); T.scale.setScalar(person ? k : k * Math.max(1, h / 2.2));
  } else if (V.tag) V.tag.visible = false;
  // Rooted: vines climb its legs, thick at the ground.
  if (u.rooted > 0) {
    if (!V.vines) {
      V.vines = new THREE.Group(); for (const g of helix()) { const m = new THREE.Mesh(g, bark()); m.castShadow = true; V.vines.add(m); }
      game.scene.add(V.vines);
    }
    V.vineK = Math.min(1, (V.vineK || 0) + dt * 4);
  } else if (V.vines) V.vineK = Math.max(0, V.vineK - dt * 2.5);
  if (V.vines) {
    V.vines.visible = V.vineK > 0.01; const vr = person ? 0.32 : r * 0.85, vh = (person ? 0.9 : Math.min(h * 0.55, 1.4)) * V.vineK;
    V.vines.position.set(u.pos.x, u.floor ?? u.pos.y ?? 0, u.pos.z); V.vines.scale.set(vr, Math.max(0.01, vh), vr); V.vines.rotation.y = t * 0.05;
    if (u.alive === false || u.dead) { game.scene.remove(V.vines); V.vines = null; }
  }

  // --- your own buffs -------------------------------------------------------------------------------------------
  if (u !== game.player) return;
  const speed = Math.hypot(u.vel?.x || 0, u.vel?.z || 0);
  // Haste: wind streams off you as you run and your feet throw up dust.
  if (F.haste && speed > 3) {
    for (let i = rate(18, dt); i--;) { const p = body(0.15, 1); St?.emit(p.x, p.y, p.z, -u.vel.x * 0.9, 0, -u.vel.z * 0.9, 0xe8f0f4, 0.04, 0.22, 0, 1); }
    for (let i = rate(speed * 1.2, dt); i--;) S?.emit(u.pos.x + (Math.random() - 0.5) * 0.4, u.pos.y + 0.08, u.pos.z + (Math.random() - 0.5) * 0.4, -u.vel.x * 0.12, 0.3, -u.vel.z * 0.12, 0x9a8a70, 0.3, 0.9, 2, 0.1, 2, 0);
    if (Math.random() < 0.5) H?.heat(u.pos.x - u.vel.x * 0.08, u.pos.y + 1, u.pos.z - u.vel.z * 0.08, 1.2, 0.25, 1.2);
  }
  // Might: the skin flushes, the air round you shimmers and steam rolls off your shoulders.
  const flush = F.might ? 1 : 0; V.flush = (V.flush || 0) + (flush - (V.flush || 0)) * Math.min(1, dt * 3);
  if (u.skinMat) { u.skinBase ??= u.skinMat.color.clone(); u.skinMat.color.copy(u.skinBase).lerp(FLUSH, V.flush * 0.45); }
  if (F.might) {
    for (let i = 0; i < 2; i++) { const p = body(0.4, 1); H?.heat(p.x, p.y, p.z, 0.9, 0.3, 1.6); }
    for (let i = rate(7, dt); i--;) { const p = body(0.75, 0.9); S?.emit(p.x, p.y, p.z, (Math.random() - 0.5) * 0.2, 0.9, (Math.random() - 0.5) * 0.2, 0xeef0f2, 0.22, 1.1, 2.2, 0.8, 1.4, 0.2); }
  }
  // Renewal: warm breath of vapour off you and fine motes like pollen drifting up.
  if (F.regen) {
    for (let i = rate(6, dt); i--;) { const p = body(0.2, 0.9); S?.emit(p.x, p.y, p.z, 0, 0.5, 0, 0xf2eee2, 0.3, 1.4, 2.2, 0.4, 1.6, 0.1); }
    for (let i = rate(18, dt); i--;) { const p = body(0, 1); C?.emit(p.x, p.y, p.z, (Math.random() - 0.5) * 0.3, 0.3, (Math.random() - 0.5) * 0.3, Math.random() < 0.5 ? 0xe8dc70 : 0xb8d060, 0.045, 1.6, 0.6, 1.5); }
  }
  // Focus: the gravel round your feet lifts off the ground and hangs, turning slowly upward.
  if (F.focus) for (let i = rate(10, dt); i--;) { const a = Math.random() * 6.28, d = 0.5 + Math.random() * 0.9; C?.emit(u.pos.x + Math.cos(a) * d, u.pos.y + 0.05, u.pos.z + Math.sin(a) * d, 0, 0.35 + Math.random() * 0.3, 0, Math.random() < 0.5 ? 0x5a524a : 0x7a7068, 0.06 + Math.random() * 0.05, 2.2, 0.15, 0.6); }
  // Stone skin: plates of rock grow over the body.
  if (F.stoneskin) { if (!V.plates) grow(game, u); const k = Math.min(1, F.stoneskin.age / 0.35); for (const pl of V.plates) pl.scale.copy(pl.userData.s).multiplyScalar(Math.min(1, k * 1.4 - pl.userData.d)); }
  // Veil: you fade into the air, a shimmer where you stand.
  const want = F.veil ? 0.22 : 1; V.op = V.op ?? 1; if (Math.abs(V.op - want) > 0.005) { V.op += (want - V.op) * Math.min(1, dt * 5); setVeil(u, V.op); }
  if (F.veil) for (let i = 0; i < 2; i++) { const p = body(0.1, 1); H?.heat(p.x, p.y, p.z, 1, 0.3, 1.4); }
}
const FLUSH = new THREE.Color(0xd8705a);

// Stone skin: a dozen flat plates of rock on the chest, back, shoulders and hips, each turned to face outward.
function grow(game, u) {
  const V = vis(u), parent = u.body || u.mesh, geo = new THREE.DodecahedronGeometry(0.1, 0); V.plates = [];
  const spots = [];
  for (let i = 0; i < 8; i++) { const a = i / 8 * 6.28 + 0.2; spots.push([Math.sin(a) * 0.25, 1.15 + (i % 2) * 0.22, Math.cos(a) * 0.21]); }
  for (const s of [-1, 1]) spots.push([s * 0.27, 1.5, 0], [s * 0.3, 0.78, 0.06], [s * 0.3, 0.6, -0.08]);
  spots.forEach(([x, y, z], i) => {
    const m = new THREE.Mesh(geo, rock()); m.position.set(x, y, z); m.castShadow = true;
    m.lookAt(new THREE.Vector3(x * 3, y, z * 3)); m.userData.s = new THREE.Vector3(1 + Math.random() * 0.5, 0.8 + Math.random() * 0.4, 0.4); m.userData.d = i / spots.length * 0.4;
    m.scale.setScalar(0.001); parent.add(m); V.plates.push(m);
  });
}
function crumble(game, u) {
  const V = vis(u), C = game.particles?.chunks || game.particles?.streaks;
  for (const m of V.plates) {
    m.getWorldPosition(tv);
    for (let i = 0; i < 3; i++) C?.emit(tv.x, tv.y, tv.z, (Math.random() - 0.5) * 2, Math.random() * 1.5, (Math.random() - 0.5) * 2, Math.random() < 0.5 ? 0x7a7268 : 0x5a544c, 0.1, 1, -18, 0.2);
    game.smoke?.emit(tv.x, tv.y, tv.z, 0, -0.2, 0, 0x8a8070, 0.3, 1, 1.6, -0.2, 1.6, 0);
    m.parent?.remove(m);
  }
  V.plates[0]?.geometry.dispose(); V.plates = null;
}
// Fade every surface of a figure (not its aura and ward, which are see-through already).
function setVeil(u, op) {
  vis(u).op = op;
  (u.body || u.mesh).traverse(o => {
    const m = o.material; if (!m || Array.isArray(m) || o === u.shieldMesh || o === u.aura) return;
    if (m.userData.veil0 === undefined) m.userData.veil0 = [m.transparent, m.opacity, m.depthWrite];
    const [tr, o0, dw] = m.userData.veil0, was = m.transparent;
    if (op >= 0.999) { m.transparent = tr; m.opacity = o0; m.depthWrite = dw; } else { m.transparent = true; m.opacity = o0 * op; m.depthWrite = false; }
    if (m.transparent !== was) m.needsUpdate = true;
  });
}

// Clear a unit's statuses and what they wear (a new round, a reset).
export function resetStatus(game, u) {
  const V = u.vis;
  if (V?.plates) { for (const m of V.plates) m.parent?.remove(m); V.plates = null; }
  if (V?.vines) { game.scene.remove(V.vines); V.vines = null; }
  if (V?.tag) V.tag.visible = false;
  if (V && V.op !== undefined && V.op < 1) setVeil(u, 1);
  if (u.skinMat && u.skinBase) u.skinMat.color.copy(u.skinBase);
  u.fx = {}; if (V) Object.assign(V, { pitch: 0, roll: 0, sink: 0, flush: 0 });
}

// The buffs on you, for the HUD: [{ kind, name, css, t, dur }].
export function buffList(u) {
  return Object.entries(u.fx || {}).map(([kind, s]) => ({ kind, name: STATUS[kind]?.name || kind, css: STATUS[kind]?.css || '#fff', buff: !!STATUS[kind]?.buff, t: s.t, dur: s.dur }));
}
