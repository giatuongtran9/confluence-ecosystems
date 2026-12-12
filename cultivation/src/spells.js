// Spellbooks: the spells on E, F, C and X (and Z for the five-phase root), different for every one of the 31 roots.
//
// They are composed from three libraries, so each combination's book follows from what it is made of:
//   - PHASE: four spells of each phase (20). A heavenly root knows all four of its phase's.
//   - PAIR: two spells for each pair of phases (20), shaped by how the two meet.
//   - SIGNATURE: one spell of each triple (10) and of each quad (5), found nowhere else.
// A dual root has both spells of its pair, and from each of its phases the one spell that answers its partner (each
// phase's four spells go one to each of its four partners). A triple has one spell from each of its three pairs and
// its own signature; a quad the spells of its three generating links and its signature; the five-phase root one spell
// for each of the five links of the generating cycle. No two roots have the same book.
//
// Like kits.js, spells only speak through the combat `api`, so this file is free of Three.js and testable in Node.
import { ELEMENTS, ORDER, CYCLE, generates, reactionOrder } from './elements.js';
import { rootKey } from './roots.js';

// --- small vector helpers on {x, z} -------------------------------------------------------------------------------
export const rot = (d, deg) => { const a = deg * Math.PI / 180, c = Math.cos(a), s = Math.sin(a); return { x: d.x * c - d.z * s, z: d.x * s + d.z * c, y: d.y }; };
export const add = (p, d, k = 1) => ({ x: p.x + d.x * k, z: p.z + d.z * k });
export const fan = (dir, count, spread) => Array.from({ length: count }, (_, i) => rot(dir, count === 1 ? 0 : -spread / 2 + spread * i / (count - 1)));
export const ring = count => Array.from({ length: count }, (_, i) => ({ x: Math.cos(i / count * Math.PI * 2), z: Math.sin(i / count * Math.PI * 2) }));
export const around = (c, r) => { const a = Math.random() * Math.PI * 2, d = Math.sqrt(Math.random()) * r; return { x: c.x + Math.cos(a) * d, z: c.z + Math.sin(a) * d }; };
const flat = d => { const h = Math.hypot(d.x, d.z) || 1; return { x: d.x / h, z: d.z / h }; };

export const SPELL_KEYS = ['KeyE', 'KeyF', 'KeyC', 'KeyX', 'KeyZ'];
export const SPELL_INPUTS = ['E', 'F', 'C', 'X', 'Z'];
const S = (cn, name, cd, qi, desc, cast) => ({ cn, name, cd, qi, desc, cast });
const ICE = 0xbfe8ff, GOLD = 0xf3e2a6, SAND = 0xd8a157;

// --- PHASE: four spells of each phase, in the order of its partners (ORDER without itself) ---------------------------
const PHASE = {
  metal: [ // partners: wood, water, fire, earth
    S('月牙', 'Crescent Sword Qi', 6, 20, 'A crescent of sword qi sweeps out in a wide arc in front of you, cutting everything it crosses.',
      a => a.wave({ dir: a.dir, arc: 150, speed: 24, range: 10, width: 1.6, dmg: 34, kb: 4, style: 'dust', color: GOLD, els: ['metal'], shake: 0.25 })),
    S('破甲', 'Armour-Breaking Lance', 7, 25, 'One huge sword flies straight down your aim, through everything for forty paces.',
      a => a.projectile({ dir: a.dir, style: 'sword', size: 2.4, speed: 52, dmg: 60, pierce: 99, kb: 6, range: 40, els: ['metal'] })),
    S('万剑', 'Ten Thousand Swords Fall', 10, 30, 'Fourteen swords fall from the sky one after another around the target.',
      a => { const at = a.target; for (let i = 0; i < 14; i++) a.strike({ pos: around(at, 5), delay: 0.4 + i * 0.07, radius: 1.6, dmg: 26, style: 'sword', els: ['metal'], shake: 0.08 }); }),
    S('剑轮', 'Sword Wheel', 8, 25, 'Eight swords wheel around you, then fly one by one at the nearest beasts.',
      a => a.orbiters({ count: 8, radius: 1.9, style: 'sword', els: ['metal'], mode: 'launch', hold: 0.9, interval: 0.08,
        shot: { style: 'sword', speed: 34, dmg: 18, pierce: 1, range: 26, els: ['metal'] } })),
  ],
  wood: [ // partners: metal, water, fire, earth
    S('荆旋', 'Thorn Spiral', 6, 20, 'Twelve thorns spiral out from you in every direction and seek the nearest beasts.',
      a => ring(12).forEach((d, i) => a.projectile({ dir: d, style: 'thorn', speed: 20, dmg: 11, homing: 2.5, range: 16, delay: i * 0.03, els: ['wood'] }))),
    S('回春', 'Grove of Renewal', 12, 30, 'A ring of green qi grows around you for 6s: you heal while you stand in it, and beasts in it are slowed.',
      a => a.zone({ pos: a.pos, radius: 5, duration: 6, tick: 0.6, dmg: 6, slow: 0.35, healPlayer: 7, style: 'grove', els: ['wood'] })),
    S('缚根', 'Strangling Roots', 8, 25, 'Six lines of roots burst outward from the target, binding everything they catch.',
      a => { const at = a.target; ring(6).forEach(d => a.line({ from: at, dir: d, length: 8, count: 6, interval: 0.05, radius: 1.4, dmg: 14, root: 1.8, style: 'vine', els: ['wood'] })); }),
    S('种雨', 'Seed Rain', 9, 25, 'Eight seeds are lobbed around the target; each sprouts into a snare of vines.',
      a => { const at = a.target; for (let i = 0; i < 8; i++) a.projectile({ lob: true, to: around(at, 4.5), style: 'seed', speed: 18, dmg: 0, els: [], delay: i * 0.05,
        onEnd: (api, p) => api.zone({ pos: p, radius: 1.9, duration: 2.5, tick: 0.5, dmg: 6, root: 0.6, style: 'vines', els: ['wood'] }) }); }),
  ],
  water: [ // partners: metal, wood, fire, earth
    S('冰枪', 'Ice Lance Volley', 6, 20, 'Five lances of ice fly in a fan, piercing and freezing.',
      a => fan(a.dir, 5, 24).forEach((d, i) => a.projectile({ dir: d, style: 'shard', color: ICE, size: 1.4, speed: 34, dmg: 16, pierce: 2, freeze: 0.7, range: 24, delay: Math.abs(i - 2) * 0.04, els: ['water'] }))),
    S('三叠', 'Threefold Tide', 9, 25, 'Three waves roll out one after another, each higher and further than the last.',
      a => { const d = a.dir; [10, 13, 16].forEach((r, i) => a.after(i * 0.35, api => api.wave({ dir: d, arc: 90, speed: 16, range: r, dmg: 16, kb: 6, style: 'wave', els: ['water'] }))); }),
    S('漩涡', 'Maelstrom', 10, 25, 'A whirlpool opens at the target for 4s and drags beasts into its middle.',
      a => a.zone({ pos: a.target, radius: 5.5, duration: 4, tick: 0.4, dmg: 7, pull: 4, slow: 0.3, style: 'whirlpool', els: ['water'] })),
    S('寒霜', 'Frost Nova', 9, 25, 'The air around you freezes at once: every beast near you is frozen solid.',
      a => a.explode({ pos: a.pos, radius: 6.5, dmg: 30, freeze: 1.6, style: 'frost', els: ['water'], shake: 0.4 })),
  ],
  fire: [ // partners: metal, wood, water, earth
    S('火蛇', 'Flame Serpent', 7, 25, 'A serpent of fire races along the ground down your aim, bursting as it goes.',
      a => { const p = a.pos, d = flat(a.dir); for (let i = 0; i < 8; i++) a.after(i * 0.07, api => api.explode({ pos: add(add(p, d, 2.5 + i * 2), rot(d, 90), Math.sin(i * 1.3) * 1.2), radius: 2.1, dmg: 15, style: 'fire', els: ['fire'], shake: 0.05 })); }),
    S('凤羽', 'Phoenix Feathers', 8, 25, 'Ten burning feathers circle you, then dive at the beasts one after another.',
      a => a.orbiters({ count: 10, radius: 1.7, style: 'ember', els: ['fire'], mode: 'launch', hold: 0.7, interval: 0.07,
        shot: { style: 'fireball', size: 0.7, speed: 26, dmg: 12, homing: 3, range: 26, explode: { radius: 1.5, dmg: 8 }, els: ['fire'] } })),
    S('火莲', 'Fire Lotus', 8, 25, 'A lotus of flame opens at the target and throws its petals outward.',
      a => { const at = a.target; a.explode({ pos: at, radius: 3.5, dmg: 34, style: 'fire', els: ['fire'], shake: 0.3 });
        ring(8).forEach((d, i) => a.projectile({ from: at, height: 1, dir: d, style: 'fireball', size: 0.8, speed: 16, dmg: 10, range: 8, delay: 0.1 + i * 0.02, explode: { radius: 1.6, dmg: 9 }, els: ['fire'] })); }),
    S('流星', 'Meteor Shower', 12, 35, 'Seven meteors fall on the ground around the target.',
      a => { const at = a.target; for (let i = 0; i < 7; i++) a.strike({ pos: around(at, 6), delay: 0.7 + i * 0.18, radius: 2.6, dmg: 34, style: 'meteor', els: ['fire'], shake: 0.25 }); }),
  ],
  earth: [ // partners: metal, wood, water, fire
    S('石笋', 'Stone Spire Row', 6, 20, 'A row of stone spires bursts up down your aim, stunning what it throws.',
      a => a.line({ dir: a.dir, length: 14, count: 9, interval: 0.04, radius: 1.5, dmg: 24, stun: 0.8, kb: 3, style: 'spike', els: ['earth'] })),
    S('地震', 'Earthquake', 9, 25, 'You stamp, and the ground breaks outward in a ring of spikes, stunning everything near you.',
      a => a.wave({ arc: 360, speed: 14, range: 10, dmg: 26, stun: 1, kb: 4, style: 'spikes', els: ['earth'], shake: 0.8 })),
    S('流沙', 'Sand Burial', 10, 25, 'The ground at the target turns to sinking sand for 3s, then closes over whatever is in it.',
      a => a.zone({ pos: a.target, radius: 4.5, duration: 3, tick: 0.5, dmg: 6, slow: 0.6, pull: 1.5, style: 'mud', color: SAND, els: ['earth'],
        onEnd: (api, p) => api.explode({ pos: p, radius: 4.5, dmg: 40, stun: 1, style: 'eruption', color: SAND, els: ['earth'], shake: 0.5 }) })),
    S('掷山', 'Boulder Toss', 8, 25, 'Three great boulders are hurled at the target and burst where they land.',
      a => { const at = a.target; for (let i = 0; i < 3; i++) a.projectile({ lob: true, to: around(at, 2.5), style: 'rock', size: 2.2, speed: 18, dmg: 0, els: [], delay: i * 0.15,
        onEnd: (api, p) => api.explode({ pos: p, radius: 3, dmg: 38, kb: 8, style: 'eruption', color: 0x8a6a44, els: ['earth'], shake: 0.4 }) }); }),
  ],
};

// --- PAIR: two spells for each pair of phases --------------------------------------------------------------------
const PAIR_RAW = {
  'metal+water': [
    S('冰剑', 'Icicle Sword Rain', 10, 30, 'Eight swords of ice fall around the target, freezing what they pin.',
      a => { const at = a.target; for (let i = 0; i < 8; i++) a.strike({ pos: around(at, 5), delay: 0.5 + i * 0.1, radius: 1.8, dmg: 26, freeze: 1, style: 'iceSword', color: ICE, els: ['metal', 'water'], shake: 0.1 }); }),
    S('镜湖', 'Mirror-Lake Ward', 11, 25, 'A ward of still water shields you, and a ring of frost blasts the beasts around you away.',
      a => { a.shield({ amount: 70, duration: 5, el: 'water' }); a.wave({ arc: 360, speed: 18, range: 7, dmg: 18, kb: 8, freeze: 0.8, style: 'wave', color: ICE, els: ['water', 'metal'] }); }),
  ],
  'wood+water': [
    S('莲池', 'Lotus Pond', 12, 30, 'A pond of green rain spreads around you for 6s: you heal in it, beasts in it are slowed and snared.',
      a => a.zone({ pos: a.pos, radius: 5.5, duration: 6, tick: 0.5, dmg: 6, slow: 0.4, root: 0.3, healPlayer: 6, style: 'rain', color: 0x7fe8c0, els: ['water', 'wood'] })),
    S('柳鞭', 'Willow Lash', 7, 20, 'Three wet willow whips lash out along the ground, slowing all they catch.',
      a => fan(a.dir, 3, 34).forEach(d => a.line({ dir: d, length: 12, count: 7, interval: 0.04, radius: 1.4, dmg: 14, slow: 0.5, style: 'vine', els: ['wood', 'water'] }))),
  ],
  'fire+wood': [
    S('焚棘', 'Burning Thorns', 7, 25, 'Fourteen burning thorns burst out from you in every direction.',
      a => ring(14).forEach((d, i) => a.projectile({ dir: d, style: 'thorn', color: 0xffa040, speed: 22, dmg: 10, range: 14, delay: i * 0.02, explode: { radius: 1.4, dmg: 7, style: 'fire' }, els: ['wood', 'fire'] }))),
    S('燎原', 'Prairie Fire', 11, 30, 'Fire takes hold at the target and spreads outward through the grass in two rings.',
      a => { const at = a.target, Z = (api, p) => api.zone({ pos: p, radius: 2.4, duration: 3, tick: 0.4, dmg: 5, style: 'fire', els: ['fire', 'wood'] });
        Z(a, at); a.after(0.5, api => ring(5).forEach(d => Z(api, add(at, d, 4)))); a.after(1.0, api => ring(8).forEach(d => Z(api, add(at, rot(d, 22), 7)))); }),
  ],
  'earth+fire': [
    S('熔星', 'Molten Star', 12, 35, 'One great burning stone falls on the target and leaves a pool of lava.',
      a => a.strike({ pos: a.target, delay: 1, radius: 6, dmg: 90, kb: 8, style: 'meteor', els: ['fire', 'earth'], shake: 0.9,
        onImpact: (api, p) => api.zone({ pos: p, radius: 4, duration: 4, tick: 0.35, dmg: 5, style: 'lava', els: ['fire'] }) })),
    S('熔裂', 'Lava Fissure', 9, 25, 'The ground splits open down your aim and lava wells up along the crack.',
      a => { const p = a.pos, d = flat(a.dir); for (let i = 0; i < 7; i++) a.after(i * 0.06, api => {
        const at = add(p, d, 2 + i * 2); api.explode({ pos: at, radius: 1.8, dmg: 16, style: 'lava', els: ['earth', 'fire'] });
        api.zone({ pos: at, radius: 1.4, duration: 3, tick: 0.35, dmg: 4, style: 'lava', els: ['fire'] }); }); }),
  ],
  'earth+metal': [
    S('铁崩', 'Iron Avalanche', 9, 25, 'A dozen iron slabs crash down across the target.',
      a => { const at = a.target; for (let i = 0; i < 12; i++) a.projectile({ lob: true, to: around(at, 5), style: 'shard', color: 0xd8c38a, size: 1.4, speed: 20, dmg: 0, els: [], delay: i * 0.04,
        onEnd: (api, p) => api.explode({ pos: p, radius: 1.8, dmg: 18, kb: 4, els: ['earth', 'metal'] }) }); }),
    S('钟震', 'Bell-Toll Quake', 10, 25, 'A great bell tolls three times; each toll is a ring of force rolling out from you.',
      a => [6, 8, 10].forEach((r, i) => a.after(i * 0.3, api => api.wave({ arc: 360, speed: 16, range: r, dmg: 14, kb: 6, stun: 0.4, style: 'dust', color: 0xffd877, els: ['metal', 'earth'], shake: 0.3 })))),
  ],
  'metal+wood': [
    S('叶刃', 'Leaf-Blade Whirl', 8, 25, 'Twelve razor leaves whirl around you and fly at the beasts.',
      a => a.orbiters({ count: 12, radius: 1.8, style: 'leafBlade', els: ['wood', 'metal'], mode: 'launch', hold: 0.7, interval: 0.05,
        shot: { style: 'leafBlade', speed: 30, dmg: 12, pierce: 1, homing: 2, range: 24, els: ['metal', 'wood'] } })),
    S('竹笼', 'Bamboo Cage', 11, 30, 'Sharpened bamboo shoots up in a ring around the target, and vines bind everything inside.',
      a => { const at = a.target; ring(10).forEach((d, i) => a.strike({ pos: add(at, d, 4.5), delay: 0.3 + i * 0.03, radius: 1.2, dmg: 16, style: 'pillar', color: 0x9adf6a, els: ['wood', 'metal'] }));
        a.zone({ pos: at, radius: 4.5, duration: 3, tick: 0.5, dmg: 8, root: 0.8, style: 'vines', els: ['wood'], delay: 0.4 }); }),
  ],
  'earth+wood': [
    S('樟神', 'Camphor Guardian', 14, 30, 'An old camphor tree grows at the target for 8s and pelts beasts with seeking leaves; you heal a little.',
      a => { a.heal(15); a.summon({ pos: a.target, style: 'tree', scale: 1.3, duration: 8, interval: 0.55, act: (api, s) => {
        const e = api.nearest(s.pos, 11); if (e) api.projectile({ from: s.pos, height: 3, toward: e.pos, style: 'leaf', speed: 22, dmg: 11, homing: 5, heal: 0.1, range: 14, els: ['wood', 'earth'] }); } }); }),
    S('根震', 'Root Quake', 9, 25, 'Roots heave up through the ground in a ring around you, binding every beast near you.',
      a => a.wave({ arc: 360, speed: 13, range: 9, dmg: 20, root: 1.5, style: 'spikes', color: 0x58e27a, els: ['wood', 'earth'], shake: 0.5 })),
  ],
  'earth+water': [
    S('沙涡', 'Quicksand Vortex', 11, 30, 'For 5s the ground at the target swirls into quicksand that drags beasts down.',
      a => a.zone({ pos: a.target, radius: 6, duration: 5, tick: 0.5, dmg: 6, slow: 0.6, pull: 3, style: 'swamp', els: ['water', 'earth'] })),
    S('泥拳', 'Mud Fists', 8, 20, 'Five fists of mud are flung at the nearest beasts and burst, miring them.',
      a => { const t = a.nearestN(a.pos, 20, 5), at = a.target; for (let i = 0; i < 5; i++) a.projectile({ lob: true, to: t.length ? t[i % t.length].pos : around(at, 3), style: 'orb', color: 0x7a5a3a, size: 1.3, speed: 20, dmg: 0, els: [], delay: i * 0.08,
        onEnd: (api, p) => api.explode({ pos: p, radius: 2.2, dmg: 22, slow: 0.6, style: 'mud', els: ['earth', 'water'] }) }); }),
  ],
  'fire+water': [
    S('汽炮', 'Steam Cannon', 7, 25, 'A ball of scalding steam bursts with great force where it strikes.',
      a => a.projectile({ dir: a.dir, style: 'orb', color: 0xe8eef2, size: 2, speed: 20, dmg: 30, range: 26, explode: { radius: 4, dmg: 34, kb: 7, style: 'steam' }, els: ['fire', 'water'] })),
    S('沸雨', 'Boiling Rain', 11, 30, 'For 5s boiling rain falls on the target, by turns fire and water, scalding with steam again and again.',
      a => a.zone({ pos: a.target, radius: 5, duration: 5, tick: 0.35, dmg: 7, alternate: true, style: 'rain', color: 0xffb080, els: ['fire', 'water'] })),
  ],
  'fire+metal': [
    S('锻锤', 'Forge Hammer', 9, 30, 'A white-hot hammer of qi falls on the target and sprays molten sparks.',
      a => a.strike({ pos: a.target, delay: 0.6, radius: 4.5, dmg: 70, kb: 6, stun: 0.8, style: 'moltenSword', els: ['metal', 'fire'], shake: 0.7,
        onImpact: (api, p) => ring(10).forEach(d => api.projectile({ from: p, height: 0.8, dir: d, style: 'ember', speed: 24, dmg: 10, range: 9, els: ['fire', 'metal'] })) })),
    S('熔轮', 'Molten Wheels', 9, 25, 'Six red-hot blades wheel around you, then fly at the beasts, cutting through two each.',
      a => a.orbiters({ count: 6, radius: 2, style: 'moltenSword', els: ['fire', 'metal'], mode: 'launch', hold: 0.8, interval: 0.1,
        shot: { style: 'moltenSword', size: 1.3, speed: 30, dmg: 20, pierce: 2, range: 26, els: ['metal', 'fire'] } })),
  ],
};
const PAIR = Object.fromEntries(Object.entries(PAIR_RAW).map(([k, v]) => [rootKey(k.split('+')), v]));

// --- SIGNATURE: one spell of each triple, found nowhere else -----------------------------------------------------
const TRIPLE_RAW = {
  'wood+fire+earth': S('灰生', 'Ashen Rebirth', 14, 35, 'The ground at the target burns, the burnt field erupts, and from the ash a grove springs up that snares the survivors.',
    a => { const at = a.target; a.zone({ pos: at, radius: 5, duration: 2.4, tick: 0.4, dmg: 7, style: 'fire', els: ['fire', 'wood'] });
      a.after(2.4, api => { api.explode({ pos: at, radius: 5.5, dmg: 50, kb: 7, style: 'eruption', els: ['earth', 'fire'], shake: 0.6 });
        api.zone({ pos: at, radius: 5, duration: 4, tick: 0.5, dmg: 5, root: 0.6, style: 'grove', els: ['wood', 'earth'] }); }); }),
  'metal+fire+earth': S('熔炉', 'Furnace Mountain', 16, 40, 'A furnace mountain rises at the target for 4s, raining molten swords on the ground around it.',
    a => a.summon({ pos: a.target, style: 'volcano', duration: 4, interval: 0.2, act: (api, s) => api.strike({ pos: around(s.pos, 7), delay: 0.4, radius: 1.7, dmg: 22, style: 'moltenSword', els: ['metal', 'fire', 'earth'], shake: 0.06 }) })),
  'metal+water+earth': S('剑泉', 'Spring of Blades', 12, 35, 'A cold spring bursts from the rock at the target and throws ten swords of ice outward.',
    a => { const at = a.target; a.explode({ pos: at, radius: 3.5, dmg: 30, kb: 6, style: 'eruption', color: 0x9fd8ff, els: ['earth', 'water'], shake: 0.4 });
      ring(10).forEach((d, i) => a.projectile({ from: at, height: 1, dir: d, style: 'sword', color: ICE, speed: 24, dmg: 16, pierce: 2, freeze: 0.5, range: 12, delay: 0.1 + i * 0.02, els: ['metal', 'water'] })); }),
  'metal+wood+water': S('露竹', 'Dew-Bamboo Sword Forest', 12, 35, 'Five rows of sharpened bamboo burst out in a fan, and seeking dewdrops follow them in.',
    a => { fan(a.dir, 5, 60).forEach(d => a.line({ dir: d, length: 13, count: 8, interval: 0.035, radius: 1.4, dmg: 18, kb: 2, style: 'bamboo', els: ['wood', 'metal'] }));
      fan(a.dir, 5, 40).forEach((d, i) => a.projectile({ dir: d, style: 'droplet', color: 0x7fe8c0, speed: 22, dmg: 9, homing: 4, range: 20, delay: 0.35 + i * 0.04, els: ['water'] })); }),
  'wood+water+fire': S('季风', 'Monsoon Blaze', 14, 35, 'Rain falls on the target and the field grows lush; then the heat comes and sets all of it ablaze.',
    a => { const at = a.target; a.zone({ pos: at, radius: 6, duration: 2.5, tick: 0.5, dmg: 5, slow: 0.4, style: 'rain', els: ['water', 'wood'] });
      a.after(2.5, api => { api.explode({ pos: at, radius: 6, dmg: 45, style: 'fire', els: ['fire'], shake: 0.6 }); api.zone({ pos: at, radius: 5, duration: 3, tick: 0.4, dmg: 6, style: 'fire', els: ['fire', 'wood'] }); }); }),
  'metal+water+fire': S('淬火', 'Quenching Strike', 11, 35, 'A red-hot blade falls on the target, and a wave of frost quenches it at once in a burst of steam.',
    a => { const at = a.target; a.strike({ pos: at, delay: 0.5, radius: 4, dmg: 50, style: 'moltenSword', els: ['metal', 'fire'], shake: 0.5 });
      a.after(0.9, api => api.explode({ pos: at, radius: 4.5, dmg: 30, freeze: 1, style: 'frost', els: ['water'], shake: 0.4 })); }),
  'metal+wood+earth': S('铁根', 'Iron-Root Prison', 13, 35, 'Rows of iron spikes and roots close in on the target from all sides.',
    a => { const at = a.target; ring(8).forEach((d, i) => a.line({ from: add(at, d, 7.5), dir: { x: -d.x, z: -d.z }, length: 6, count: 4, interval: 0.06, radius: 1.4, dmg: 20, root: 1.5,
      style: i % 2 ? 'vine' : 'ironSpike', els: i % 2 ? ['wood', 'earth'] : ['metal', 'earth'] })); }),
  'metal+wood+fire': S('焚刃', 'Burning Blade Storm', 15, 40, 'A storm of burning leaf-blades follows your aim for 5s, turning from metal to wood to fire.',
    a => a.zone({ pos: a.target, radius: 4.5, duration: 5, tick: 0.2, dmg: 6, follow: 'cursor', speed: 9, cycle: ['metal', 'wood', 'fire'], style: 'leafStorm', color: 0xffa040, els: ['metal', 'wood', 'fire'] })),
  'wood+water+earth': S('沉林', 'Drowned Forest', 13, 35, 'The target sinks into a swamp for 5s, and drowned roots rise from it to bind whatever wades in.',
    a => { const at = a.target; a.zone({ pos: at, radius: 6, duration: 5, tick: 0.5, dmg: 5, slow: 0.6, style: 'swamp', els: ['water', 'earth'] });
      ring(6).forEach((d, i) => a.after(0.4 + i * 0.1, api => api.line({ from: at, dir: d, length: 6, count: 4, interval: 0.06, radius: 1.4, dmg: 12, root: 1.5, style: 'vine', els: ['wood'] }))); }),
  'water+fire+earth': S('沸泥', 'Boiling Mire Pit', 14, 35, 'A pit of mud opens at the target for 4s and sucks beasts in, bursting with steam every second.',
    a => { const at = a.target; a.zone({ pos: at, radius: 5, duration: 4, tick: 0.5, dmg: 6, pull: 3, slow: 0.4, style: 'mud', els: ['water', 'earth'] });
      for (let i = 1; i <= 4; i++) a.after(i, api => api.explode({ pos: at, radius: 4, dmg: 22, style: 'steam', els: ['fire'], shake: 0.25 })); }),
};
const TRIPLE = Object.fromEntries(Object.entries(TRIPLE_RAW).map(([k, v]) => [rootKey(k.split('+')), v]));

// The four guardians: each phase's blow, struck in turn by a quad's signature.
const GUARDIAN = { wood: 'Azure Dragon', fire: 'Vermilion Bird', metal: 'White Tiger', water: 'Black Tortoise', earth: 'Yellow Dragon' };
const GUARDIAN_CN = { wood: '龙', fire: '雀', metal: '虎', water: '龟', earth: '黄' };
const BLOW = {
  metal: (api, at) => api.strike({ pos: at, delay: 0.35, radius: 3.2, dmg: 40, style: 'sword', els: ['metal'], shake: 0.4 }),
  wood: (api, at) => ring(5).forEach(d => api.line({ from: at, dir: d, length: 6, count: 4, interval: 0.05, radius: 1.4, dmg: 14, root: 1.4, style: 'vine', els: ['wood'] })),
  water: (api, at) => api.explode({ pos: at, radius: 4.8, dmg: 30, freeze: 1, style: 'frost', els: ['water'], shake: 0.4 }),
  fire: (api, at) => api.strike({ pos: at, delay: 0.5, radius: 4.2, dmg: 45, style: 'meteor', els: ['fire'], shake: 0.6 }),
  earth: (api, at) => api.wave({ from: at, arc: 360, speed: 12, range: 6.5, dmg: 24, stun: 1, kb: 5, style: 'spikes', els: ['earth'], shake: 0.5 }),
};
function quadSignature(els) {
  const order = reactionOrder(els), missing = CYCLE.find(e => !els.includes(e)), names = order.filter(e => e !== 'earth').map(e => GUARDIAN[e]);
  return S(`${order.filter(e => e !== 'earth').map(e => GUARDIAN_CN[e]).join('')}`, `Descent of the ${names.slice(0, -1).join(', ')} and ${names[names.length - 1]}`, 15, 40,
    `The guardians of ${order.map(e => ELEMENTS[e].name).join(', ')} descend on the target one after another, each with its own blow; only the ${GUARDIAN[missing]} does not come.`,
    a => { const at = a.target; order.forEach((el, i) => a.after(i * 0.45, api => BLOW[el](api, at))); });
}

// --- composing a book ---------------------------------------------------------------------------------------------
const pairOf = (x, y) => PAIR[rootKey([x, y])];
// The phase spell that answers a partner: each phase's four spells go one to each of its partners.
const answer = (el, partner) => PHASE[el][ORDER.filter(e => e !== el).indexOf(partner)];
// Generating links in cycle order among some phases: [a, b] where a generates b.
const links = els => CYCLE.filter(e => els.includes(e)).map(a => [a, CYCLE[(CYCLE.indexOf(a) + 1) % 5]]).filter(([, b]) => els.includes(b));

// Which of a pair's two spells a larger root draws, chosen by a third phase: spreads them evenly across the roots.
const variant = (x, y, z) => (ORDER.indexOf(z) + ORDER.indexOf(x) + ORDER.indexOf(y) + (generates(x, y) || generates(y, x) ? 1 : 0)) % 2;

export function spellbookFor(roots) {
  const n = roots.length, tag = (s, els) => ({ ...s, els: [...new Set(els)] });
  let book;
  if (n === 1) book = PHASE[roots[0]].map(s => tag(s, roots));
  else if (n === 2) {
    const [x, y] = roots, [p, q] = pairOf(x, y);
    book = [tag(p, roots), tag(q, roots), tag(answer(x, y), [x]), tag(answer(y, x), [y])];
  } else if (n === 3) {
    // One spell from each pair; which of the pair's two is set by the third phase, so the three triples that share a
    // pair do not all draw the same spell from it.
    const pairs = [[roots[0], roots[1], roots[2]], [roots[0], roots[2], roots[1]], [roots[1], roots[2], roots[0]]];
    book = pairs.map(([x, y, z]) => tag(pairOf(x, y)[variant(x, y, z)], [x, y]));
    book.push(tag(TRIPLE[rootKey(roots)], roots));
  } else if (n === 4) {
    const missing = ORDER.find(e => !roots.includes(e));
    book = links(roots).map(([x, y]) => tag(pairOf(x, y)[1 - variant(x, y, missing)], [x, y]));
    book.push(tag(quadSignature(roots), roots));
  } else book = links(roots).map(([x, y]) => tag(pairOf(x, y)[0], [x, y]));
  return book.map((s, i) => ({ ...s, i, key: SPELL_KEYS[i], input: SPELL_INPUTS[i], slot: `spell${i}` }));
}
export const SPELL_COUNTS = { phase: Object.values(PHASE).flat().length, pair: Object.values(PAIR).flat().length, triple: Object.keys(TRIPLE).length };
