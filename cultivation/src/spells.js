// Spellbooks: the spells on E, F, C and X (and Z for the five-phase root). There are 125 of them and every one is in
// exactly one of the 31 roots' books, so no two roots share a single spell.
//
// 55 come from the libraries below (PHASE, PAIR and the triple and quad SIGNATURES); the other 70 (NEW) are written
// for one root each. Every spell belongs to one of six SCHOOLS, ways of casting that each grew from the magic of a
// different story, retold in qi and the five phases. See spellbookFor for how a book is put together.
//
// Like kits.js, spells only speak through the combat `api`, so this file is free of Three.js and testable in Node.
import { ELEMENTS, CYCLE, reactionOrder } from './elements.js';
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

// --- PHASE: four spells of each phase; a heavenly root keeps two, and two triples holding the phase take one each ------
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

// --- SCHOOLS: the six ways of casting the spellbooks draw on ----------------------------------------------------
// Every spell belongs to one. They are this valley's own schools; each grew from a way of using magic seen in a
// different story (see the README), told again in qi, phases and formations rather than copied.
export const SCHOOLS = {
  mage:     { cn: '法师道', name: "Mage's Way",        note: 'Plain spells polished until they are perfect: many small circles, piercing rays, layered wards.' },
  slayer:   { cn: '灭兽术', name: 'Beast-Slayer Arts', note: 'Become the beast of your phase: roars, fists, wings and charges of raw element.' },
  grimoire: { cn: '魔典页', name: 'Grimoire Pages',    note: 'Each page holds a creation: hands, spears, walls and blades made of your phase.' },
  devourer: { cn: '噬道',   name: "Devourer's Way",    note: 'Swallow and turn back: maws that drag beasts in and feed you, storms of what was eaten.' },
  rite:     { cn: '位阶',   name: 'Tiered Rites',      note: 'Spells counted in tiers: servants called up, and rites drawn across the whole sky.' },
  realm:    { cn: '封界',   name: 'Sealed Realms',     note: 'Close a realm around you. Inside it every strike lands, by the realm\'s own rule.' },
};
// The school of each of the library spells above.
const SCHOOL_OF = {
  'Crescent Sword Qi': 'slayer', 'Armour-Breaking Lance': 'mage', 'Ten Thousand Swords Fall': 'rite', 'Sword Wheel': 'grimoire',
  'Thorn Spiral': 'mage', 'Grove of Renewal': 'realm', 'Strangling Roots': 'grimoire', 'Seed Rain': 'devourer',
  'Ice Lance Volley': 'mage', 'Threefold Tide': 'slayer', 'Maelstrom': 'devourer', 'Frost Nova': 'rite',
  'Flame Serpent': 'rite', 'Phoenix Feathers': 'slayer', 'Fire Lotus': 'grimoire', 'Meteor Shower': 'rite',
  'Stone Spire Row': 'grimoire', 'Earthquake': 'slayer', 'Sand Burial': 'devourer', 'Boulder Toss': 'slayer',
  'Icicle Sword Rain': 'rite', 'Mirror-Lake Ward': 'mage', 'Lotus Pond': 'realm', 'Willow Lash': 'grimoire',
  'Burning Thorns': 'mage', 'Prairie Fire': 'devourer', 'Molten Star': 'rite', 'Lava Fissure': 'slayer',
  'Iron Avalanche': 'grimoire', 'Bell-Toll Quake': 'slayer', 'Leaf-Blade Whirl': 'mage', 'Bamboo Cage': 'realm',
  'Camphor Guardian': 'rite', 'Root Quake': 'slayer', 'Quicksand Vortex': 'devourer', 'Mud Fists': 'slayer',
  'Steam Cannon': 'mage', 'Boiling Rain': 'realm', 'Forge Hammer': 'grimoire', 'Molten Wheels': 'slayer',
  'Ashen Rebirth': 'rite', 'Furnace Mountain': 'rite', 'Spring of Blades': 'grimoire', 'Dew-Bamboo Sword Forest': 'grimoire',
  'Monsoon Blaze': 'rite', 'Quenching Strike': 'slayer', 'Iron-Root Prison': 'grimoire', 'Burning Blade Storm': 'devourer',
  'Drowned Forest': 'rite', 'Boiling Mire Pit': 'realm',
};

// --- helpers for the spells below ---------------------------------------------------------------------------------
const C = { metal: GOLD, wood: 0x58e27a, water: 0x4fb6ff, fire: 0xff6a2b, earth: SAND };
const N = (school, els, cn, name, cd, qi, desc, cast) => ({ ...S(cn, name, cd, qi, desc, cast), school, els });
// Something dropped from high over a point: it falls straight down and lands there.
const sky = (a, at, o, h = 22) => a.projectile({ from: at, height: h, dir: { x: 0.02, y: -1, z: 0.02 }, speed: 34, range: h + 8, ...o });
// A sealed realm: a formation closed around where you stand that strikes everything inside it.
const realm = (a, o) => a.zone({ pos: a.pos, radius: 7, duration: 4, tick: 0.3, style: 'array', sides: 8, ...o });
// The i-th of the beasts near a point, going round them in turn.
const nth = (api, c, r, i) => { const t = api.nearestN(c, r, 8); return t.length ? t[i % t.length] : null; };
const M = 'metal', W = 'wood', A = 'water', F = 'fire', E = 'earth';

// --- NEW: the spells found in one book only ----------------------------------------------------------------------
const NEW = {
  // Heavenly roots: two more of their own phase beside the two library spells they keep.
  metal: [
    N('slayer', [M], '铁兽吼', "Iron Beast's Roar", 8, 25, 'You roar like a beast of iron: a blast of steel splinters tears down a narrow cone in front of you.',
      a => { a.wave({ dir: a.dir, arc: 40, speed: 30, range: 18, width: 2, dmg: 22, kb: 8, style: 'dust', color: GOLD, els: [M], shake: 0.35 });
        fan(a.dir, 14, 30).forEach(d => a.projectile({ dir: rot(d, (Math.random() - 0.5) * 4), style: 'shard', color: GOLD, size: 0.9, speed: 44 + Math.random() * 10, dmg: 9, pierce: 3, range: 20, delay: Math.random() * 0.12, els: [M] })); }),
    N('realm', [M], '无形斩界', 'Realm of Unseen Cuts', 14, 40, 'You seal a realm around you for 4s. Its rule is the cut: unseen sword strokes fall on the beasts inside, going round them in turn, twenty-four times.',
      a => { const c = a.pos; realm(a, { radius: 7.5, duration: 4, tick: 0.5, dmg: 4, slow: 0.25, color: GOLD, els: [M] });
        for (let i = 0; i < 24; i++) a.after(0.25 + i * 0.15, api => { const e = nth(api, c, 7.5, i); if (e) api.explode({ pos: e.pos, radius: 1.3, dmg: 12, style: 'small', color: GOLD, els: [M] }); }); }),
  ],
  wood: [
    N('devourer', [W], '青噬', 'Verdant Maw', 11, 30, 'A maw of vines opens at the target for 4s, drags beasts into itself and feeds on them, healing you. When it closes it spits out thorns.',
      a => a.zone({ pos: a.target, radius: 5.5, duration: 4, tick: 0.5, dmg: 7, pull: 4.5, root: 0.2, healPlayer: 4, style: 'vines', els: [W],
        onEnd: (api, p) => ring(10).forEach((d, i) => api.projectile({ from: p, height: 1, dir: d, style: 'thorn', speed: 20, dmg: 10, homing: 3, range: 12, delay: i * 0.02, els: [W] })) })),
    N('rite', [W], '棘林卫', 'Rite of the Thornwood Sentinels', 16, 40, 'A sixth-tier rite calls up three thornwood sentinels around the target for 7s. Each lashes the nearest beast with a line of binding vines.',
      a => { const at = a.target; ring(3).forEach(d => a.summon({ pos: add(at, d, 4), style: 'tree', scale: 0.8, duration: 7, interval: 1.2, act: (api, s) => {
        const e = api.nearest(s.pos, 12); if (e) api.line({ from: s.pos, dir: { x: e.pos.x - s.pos.x, z: e.pos.z - s.pos.z }, length: 10, count: 6, interval: 0.04, radius: 1.3, dmg: 12, root: 1.2, style: 'vine', els: [W] }); } })); }),
  ],
  water: [
    N('mage', [A], '七重霜光', 'Sevenfold Frost Rays', 9, 30, 'Seven small circles open in a row beside you, and each fires a ray of frost straight down your aim, through everything in its way.',
      a => { const side = rot(flat(a.dir), 90), p = a.pos; for (let i = 0; i < 7; i++) { const k = (i - 3) * 0.7;
        a.projectile({ from: add(p, side, k), height: 1.5 + Math.abs(k) * 0.3, dir: a.dir, style: 'shard', color: ICE, size: 1.1, speed: 70, dmg: 18, pierce: 99, freeze: 0.4, range: 34, delay: Math.abs(i - 3) * 0.06, els: [A] }); } }),
    N('slayer', [A], '海兽吼', "Sea Beast's Roar", 10, 30, 'You roar a torrent like a beast of the deep: a stream of water hammers down your aim and bursts into frost at the target.',
      a => { const d = a.dir, at = a.target;
        for (let i = 0; i < 16; i++) a.projectile({ dir: rot(d, (Math.random() - 0.5) * 14), style: 'droplet', size: 1.3, speed: 34, dmg: 7, kb: 5, range: 18, delay: i * 0.03, els: [A] });
        a.wave({ dir: d, arc: 30, speed: 26, range: 18, width: 2, dmg: 14, kb: 12, style: 'wave', els: [A] });
        a.after(0.7, api => api.explode({ pos: at, radius: 4, dmg: 30, freeze: 1.2, style: 'frost', els: [A], shake: 0.3 })); }),
  ],
  fire: [
    N('slayer', [F], '炎兽拳', "Flame Beast's Fist", 7, 25, 'You wrap your fist in fire and hurl yourself down your aim; where you stop, the fist lands in a great blast.',
      a => { const d = a.dir; a.dash({ dir: d, dist: 8, duration: 0.24, dmg: 18, els: [F] });
        a.after(0.26, api => api.explode({ pos: add(api.pos, flat(d), 1.5), radius: 4, dmg: 45, kb: 10, style: 'fire', els: [F], shake: 0.5 })); }),
    N('realm', [F], '炉界', 'Furnace Realm', 14, 40, 'You seal a furnace around you for 4s. Its rule is the flame: the floor burns, and every half second a pillar of fire rises under one of the beasts inside.',
      a => { const c = a.pos; realm(a, { radius: 7.5, duration: 4, tick: 0.35, dmg: 5, sides: 6, color: C.fire, els: [F] });
        for (let i = 0; i < 8; i++) a.after(0.3 + i * 0.48, api => { const e = nth(api, c, 7.5, i); if (e) api.strike({ pos: e.pos, delay: 0.2, radius: 1.8, dmg: 24, style: 'pillar', color: C.fire, els: [F] }); }); }),
  ],
  earth: [
    N('grimoire', [E], '巨掌页', "Page of the Titan's Hand", 10, 30, 'A page of your grimoire makes a giant hand of stone: five fingers burst up around the target, then the palm slams down on it.',
      a => { const at = a.target, d = flat(a.dir);
        [-50, -25, 0, 25, 50].forEach((ang, i) => a.strike({ pos: add(at, rot(d, ang), 4), delay: 0.25 + i * 0.05, radius: 1.3, dmg: 14, style: 'pillar', color: SAND, els: [E] }));
        a.after(0.9, api => api.explode({ pos: at, radius: 5, dmg: 50, stun: 1.2, kb: 4, style: 'eruption', color: SAND, els: [E], shake: 0.6 })); }),
    N('rite', [E], '坠峰', 'Tenth-Tier Rite: Falling Peak', 16, 45, 'A rite drawn across the sky lowers a whole peak onto the target. It shatters on landing and stuns everything nearby.',
      a => sky(a, a.target, { style: 'rock', size: 6, speed: 22, dmg: 40, els: [E],
        onEnd: (api, p) => api.explode({ pos: p, radius: 7, dmg: 100, kb: 10, stun: 1.5, style: 'eruption', color: 0x8a6a44, els: [E], shake: 1 }) }, 30)),
  ],

  // Dual roots: two more beside the two spells of their pair.
  'metal+water': [
    N('slayer', [M, A], '寒钢息', 'Frostforged Breath', 9, 30, 'You breathe out frozen steel: frost bursts march down your aim, then steel splinters scatter from where the breath ends.',
      a => { const p = a.pos, d = flat(a.dir);
        for (let i = 0; i < 6; i++) a.after(i * 0.07, api => api.explode({ pos: add(p, d, 2.5 + i * 2.2), radius: 2 + i * 0.15, dmg: 13, freeze: 0.7, style: 'frost', els: [A] }));
        const end = add(p, d, 15); a.after(0.5, api => ring(8).forEach(r => api.projectile({ from: end, height: 1, dir: r, style: 'shard', color: GOLD, speed: 30, dmg: 12, pierce: 1, range: 9, els: [M] }))); }),
    N('realm', [M, A], '镜刃界', 'Realm of the Mirror Blade', 14, 40, 'You seal a realm of still water around you for 4s and are warded inside it. Its rule is the reflection: every half second each beast inside meets its own blade of ice.',
      a => { const c = a.pos; a.shield({ amount: 40, duration: 4, el: A }); realm(a, { radius: 7, duration: 4, tick: 0.5, dmg: 4, slow: 0.3, sides: 4, color: ICE, els: [A] });
        for (let i = 0; i < 8; i++) a.after(0.4 + i * 0.5, api => api.nearestN(c, 7, 5).forEach(e => api.strike({ pos: e.pos, delay: 0.25, radius: 1.4, dmg: 14, style: 'iceSword', color: ICE, els: [M, A] }))); }),
  ],
  'wood+water': [
    N('devourer', [W, A], '红树噬', 'Mangrove Gorge', 11, 30, 'Three mangrove mouths open down your aim for 4s. Each is a small whirlpool that drinks the beasts it pulls in and passes their life to you.',
      a => { const p = a.pos, d = flat(a.dir); [5, 9.5, 14].forEach((r, i) => a.zone({ pos: add(p, d, r), radius: 2.8, duration: 4, tick: 0.5, dmg: 5, pull: 3, slow: 0.3, healPlayer: 2, style: 'whirlpool', color: 0x7fe8c0, els: [A, W], delay: i * 0.15 })); }),
    N('rite', [W, A], '雨灵', 'Rite of the Rain Spirit', 15, 40, 'A rite calls a rain spirit up beside you for 7s. It heals you a little each time it acts, and throws bolts of water that leap from beast to beast.',
      a => a.summon({ pos: add(a.pos, rot(flat(a.dir), 60), 3.5), style: 'tree', scale: 0.75, duration: 7, interval: 0.7, act: (api, s) => { api.heal(2); const e = api.nearest(s.pos, 14);
        if (e) api.projectile({ from: s.pos, height: 2.5, toward: e.pos, style: 'droplet', speed: 26, dmg: 11, bounce: 3, range: 16, els: [A, W] }); } })),
  ],
  'fire+wood': [
    N('slayer', [F, W], '野火翼', 'Wildfire Wings', 9, 30, 'Two wings of wildfire sweep out from your shoulders, and the grass catches behind each wing.',
      a => { const p = a.pos, d = flat(a.dir); [-55, 55].forEach(ang => { const w = rot(d, ang);
        a.wave({ dir: w, arc: 80, speed: 20, range: 12, width: 1.6, dmg: 22, kb: 4, style: 'wave', color: C.fire, els: [F, W] });
        for (let i = 1; i <= 3; i++) a.zone({ pos: add(p, w, i * 3.2), radius: 1.8, duration: 3, tick: 0.4, dmg: 4, style: 'fire', els: [F], delay: 0.2 + i * 0.1 }); }); }),
    N('rite', [F, W], '焚林', 'Rite of the Burning Grove', 16, 40, 'A rite calls up a burning tree at the target for 6s. The ground around it burns, and it flings fire at the nearest beast twice a second.',
      a => { const at = a.target; a.zone({ pos: at, radius: 3.2, duration: 6, tick: 0.4, dmg: 5, style: 'fire', els: [F, W] });
        a.summon({ pos: at, style: 'burningTree', scale: 1.1, duration: 6, interval: 0.5, act: (api, s) => { const e = api.nearest(s.pos, 13);
          if (e) api.projectile({ from: s.pos, height: 3, toward: e.pos, style: 'fireball', size: 0.7, speed: 22, dmg: 10, range: 15, explode: { radius: 1.5, dmg: 7 }, els: [F, W] }); } }); }),
  ],
  'earth+fire': [
    N('grimoire', [E, F], '熔矛页', 'Page of the Magma Spears', 9, 30, 'A page makes six spears of magma over your shoulders. They are hurled down your aim one after another and burst where they land.',
      a => { const p = a.pos, side = rot(flat(a.dir), 90); for (let i = 0; i < 6; i++) { const k = (i % 2 ? 1 : -1) * (0.6 + Math.floor(i / 2) * 0.5);
        a.projectile({ from: add(p, side, k), height: 2.6, dir: a.dir, style: 'lava', size: 0.9, speed: 34, dmg: 14, pierce: 2, range: 26, delay: i * 0.1, explode: { radius: 1.8, dmg: 10, style: 'lava' }, els: [E, F] }); } }),
    N('realm', [E, F], '火山界', 'Realm of the Caldera', 15, 40, 'You seal a caldera around you for 4s. Its rule is the eruption: the floor runs with lava and bursts open ten times at random under it.',
      a => { const c = a.pos; a.zone({ pos: c, radius: 7, duration: 4, tick: 0.35, dmg: 5, style: 'lava', els: [F, E] });
        for (let i = 0; i < 10; i++) a.after(0.3 + i * 0.36, api => api.explode({ pos: around(c, 6), radius: 2.6, dmg: 26, kb: 6, style: 'eruption', els: [E, F], shake: 0.15 })); }),
  ],
  'earth+metal': [
    N('mage', [M, E], '矿脉光', 'Ore-Vein Rays', 8, 25, 'Three circles open above you and fire rays of gold-bearing ore that cross at the target, piercing everything on the way.',
      a => { const p = a.pos, d = flat(a.dir), at = a.target; [-1, 0, 1].forEach((k, j) => { for (let i = 0; i < 4; i++)
        a.projectile({ from: add(p, rot(d, 90), k * 1.6), height: 3 + Math.abs(k) * 0.5, toward: at, style: 'shard', color: GOLD, size: 1, speed: 60, dmg: 11, pierce: 3, range: 30, delay: j * 0.05 + i * 0.12, els: [M, E] }); }); }),
    N('devourer', [E, M], '磁石噬', 'Lodestone Maw', 12, 30, 'A lodestone opens at the target and drags every beast in for 3s. Then it crushes what it caught and you take their strength.',
      a => a.zone({ pos: a.target, radius: 7, duration: 3, tick: 0.5, dmg: 5, pull: 6, slow: 0.4, style: 'mud', color: 0xb8a070, els: [E, M],
        onEnd: (api, p) => { api.explode({ pos: p, radius: 4, dmg: 50, stun: 1, style: 'orevein', els: [M, E], shake: 0.6 }); api.heal(12); } })),
  ],
  'metal+wood': [
    N('slayer', [M, W], '螳兽镰', 'Mantis Scythes', 7, 25, 'You dart through the beasts like a mantis, and at the end of the dash two crossing scythes of qi cut all around you.',
      a => { const d = a.dir; a.dash({ dir: d, dist: 7, duration: 0.2, dmg: 22, els: [M] });
        a.after(0.22, api => [0, 1].forEach(i => api.after(i * 0.12, b => b.wave({ dir: rot(d, i ? 90 : -90), arc: 200, speed: 26, range: 6.5, width: 1.4, dmg: 18, kb: 3, style: 'dust', color: i ? 0x9adf6a : GOLD, els: i ? [W] : [M] })))); }),
    N('grimoire', [M, W], '竹矛页', 'Page of the Bamboo Spears', 10, 30, 'A page makes nine sharpened bamboo spears high over the target. They fall in a square and leave snares of shoots where they stand.',
      a => { const at = a.target; for (let x = -1; x <= 1; x++) for (let z = -1; z <= 1; z++) sky(a, { x: at.x + x * 2.8, z: at.z + z * 2.8 }, { style: 'shard', color: 0x9adf6a, size: 1.6, speed: 40, dmg: 0, delay: Math.random() * 0.3, els: [],
        onEnd: (api, p) => api.explode({ pos: p, radius: 1.7, dmg: 20, root: 0.8, style: 'small', color: 0x9adf6a, els: [W, M] }) }, 20); }),
  ],
  'earth+wood': [
    N('grimoire', [W, E], '根臂页', "Page of the Root Giant's Arm", 9, 30, 'A page makes a giant arm of roots that bursts from the ground and sweeps across in front of you, throwing and binding what it hits.',
      a => { const d = flat(a.dir); for (let i = 0; i < 7; i++) a.after(i * 0.07, api => api.line({ dir: rot(d, -60 + i * 20), length: 9, count: 5, interval: 0.03, radius: 1.4, dmg: 10, root: 0.8, kb: 4, style: 'vine', els: [W, E] })); }),
    N('devourer', [E, W], '苔噬', 'Moss Swallow', 12, 30, 'Moss spreads across the target for 4s and holds the beasts down while it feeds you. Then the mossy ground swallows them in a burst of earth.',
      a => a.zone({ pos: a.target, radius: 5, duration: 4, tick: 0.5, dmg: 4, root: 0.4, healPlayer: 3, style: 'grove', color: 0x8fbf5a, els: [W, E],
        onEnd: (api, p) => api.explode({ pos: p, radius: 5, dmg: 45, stun: 1, style: 'mud', els: [E, W], shake: 0.5 }) })),
  ],
  'earth+water': [
    N('mage', [E, A], '叠泥障', 'Layered Clay Ward', 12, 30, 'Three layers of wet clay ward you for 5s. When the ward breaks or ends, it bursts outward as mud that slows all it reaches.',
      a => a.shield({ amount: 90, duration: 5, el: E, onEnd: api => api.wave({ arc: 360, speed: 16, range: 8, dmg: 22, kb: 6, slow: 0.6, style: 'mud', els: [E, A], shake: 0.3 }) })),
    N('rite', [E, A], '沉天', 'Rite of the Sunken Sky', 16, 40, 'A rite drawn across the sky drops nine columns of silt in a ring around the target, and the ground inside the ring turns to swamp.',
      a => { const at = a.target; ring(9).forEach((d, i) => a.strike({ pos: add(at, d, 4.5), delay: 0.6 + i * 0.05, radius: 1.6, dmg: 22, stun: 0.5, style: 'pillar', color: 0x8a7a5a, els: [E] }));
        a.zone({ pos: at, radius: 4.5, duration: 4, tick: 0.5, dmg: 6, slow: 0.6, style: 'swamp', els: [A, E], delay: 1 }); }),
  ],
  'fire+water': [
    N('slayer', [F, A], '蒸兽吼', "Steam Beast's Roar", 9, 30, 'You roar scalding steam: bursts of steam march outward in a widening cone in front of you.',
      a => { const p = a.pos, d = flat(a.dir); for (let i = 0; i < 5; i++) a.after(i * 0.09, api => [-1, 0, 1].forEach(k =>
        api.explode({ pos: add(p, rot(d, k * (8 + i * 3)), 3 + i * 2.6), radius: 1.8 + i * 0.2, dmg: 11, kb: 3, style: 'steam', els: [F, A] }))); }),
    N('grimoire', [F, A], '间泉页', 'Page of the Geysers', 10, 30, 'A page opens seven boiling geysers in a zigzag toward the target. Each one throws the beasts over it into the air.',
      a => { const p = a.pos, at = a.target, dx = at.x - p.x, dz = at.z - p.z, side = rot(flat({ x: dx, z: dz }), 90);
        for (let i = 1; i <= 7; i++) { const q = add({ x: p.x + dx * i / 7, z: p.z + dz * i / 7 }, side, i % 2 ? 1.5 : -1.5);
          a.after(i * 0.12, api => api.explode({ pos: q, radius: 2, dmg: 18, kb: 6, style: 'steam', color: ICE, els: [A, F], shake: 0.1 })); } }),
  ],
  'fire+metal': [
    N('mage', [F, M], '白热针', 'White-Hot Needle Rays', 8, 25, 'Four circles open around you and fire twelve white-hot needles that seek out the nearest beasts.',
      a => { const p = a.pos, t = a.nearestN(p, 24, 6), at = a.target; ring(4).forEach((d, j) => { for (let i = 0; i < 3; i++) { const e = t.length ? t[(j * 3 + i) % t.length] : null;
        a.projectile({ from: add(p, d, 1.4), height: 1.8, toward: e ? e.pos : around(at, 2), style: 'ember', color: 0xfff0c0, size: 1.4, speed: 52, dmg: 11, homing: 6, pierce: 1, range: 28, delay: i * 0.1 + j * 0.03, els: [M, F] }); } }); }),
    N('devourer', [F, M], '熔噬', "Smelter's Maw", 12, 30, 'A crucible opens at the target and drags beasts into its molten mouth for 3s, then pours a ring of molten blades outward.',
      a => a.zone({ pos: a.target, radius: 5, duration: 3, tick: 0.4, dmg: 6, pull: 4, style: 'lava', els: [F, M],
        onEnd: (api, p) => ring(10).forEach((d, i) => api.projectile({ from: p, height: 1, dir: d, style: 'moltenSword', speed: 26, dmg: 16, pierce: 2, range: 12, delay: i * 0.02, els: [M, F] })) })),
  ],

  // Triples: two more beside their signature and one library spell of one of their phases.
  'metal+wood+water': [
    N('mage', [M, W, A], '露珠光', 'Dewdrop Prism Rays', 8, 25, 'A hanging dewdrop splits the light into five rays, gold, green and blue, that pierce straight down your aim.',
      a => fan(a.dir, 5, 18).forEach((d, i) => a.projectile({ dir: d, style: 'orb', size: 0.6, color: [GOLD, C.wood, C.water][i % 3], speed: 66, dmg: 15, pierce: 99, range: 32, delay: i * 0.04, els: [[M], [W], [A]][i % 3] }))),
    N('devourer', [W, A, M], '渴竹', 'Thirsty Bamboo', 12, 30, 'Bamboo springs up across the target and drinks for 4s: beasts are dragged in among the stems and their life feeds you.',
      a => { const at = a.target; a.zone({ pos: at, radius: 5, duration: 4, tick: 0.5, dmg: 5, pull: 2.5, healPlayer: 3, style: 'vines', color: 0x9adf6a, els: [W, A] });
        for (let i = 0; i < 8; i++) a.strike({ pos: around(at, 4.5), delay: 0.3 + i * 0.12, radius: 1.1, dmg: 12, style: 'pillar', color: 0x9adf6a, els: [W, M] }); }),
  ],
  'metal+wood+fire': [
    N('slayer', [F, M, W], '烬螳冲', 'Ember Mantis Charge', 8, 25, 'You charge down your aim wreathed in embers, and at the end throw a fan of burning leaf-blades.',
      a => { const d = a.dir; a.dash({ dir: d, dist: 9, duration: 0.25, dmg: 20, els: [F], trail: { radius: 1.4, duration: 2, tick: 0.3, dmg: 4, style: 'fire', els: [F] } });
        a.after(0.27, api => fan(d, 6, 50).forEach(f => api.projectile({ dir: f, style: 'leafBlade', color: 0xffa040, speed: 30, dmg: 12, pierce: 1, range: 16, explode: { radius: 1.3, dmg: 6, style: 'fire' }, els: [M, W] }))); }),
    N('grimoire', [M, F], '灰剑页', 'Page of the Ash Greatsword', 11, 35, 'A page makes a greatsword of ash as long as a house. It sweeps through a half-circle in front of you and sets what it cuts alight.',
      a => { const p = a.pos, d = flat(a.dir); for (let k = 0; k <= 8; k++) a.after(k * 0.045, api => [2.5, 4.5, 6.5].forEach(r =>
        api.explode({ pos: add(p, rot(d, -90 + k * 22.5), r), radius: 1.5, dmg: 9, style: 'small', color: k % 2 ? 0xffa040 : GOLD, els: k % 2 ? [F] : [M] }))); }),
  ],
  'metal+wood+earth': [
    N('rite', [M, E, W], '铁树卫', 'Rite of the Iron Treant', 16, 40, 'A rite calls up an iron-barked tree at the target for 7s. Every 1.5s it stamps, and a ring of iron spikes bursts out around it.',
      a => a.summon({ pos: a.target, style: 'tree', scale: 1.2, duration: 7, interval: 1.5, act: (api, s) => api.wave({ from: s.pos, arc: 360, speed: 13, range: 6.5, dmg: 18, stun: 0.5, kb: 4, style: 'spikes', color: GOLD, els: [M, E], shake: 0.2 }) })),
    N('realm', [W, E, M], '根岳界', 'Realm of the Rooted Mountain', 14, 40, 'You seal a realm around you for 4s. Its rule is stillness: beasts inside are held by roots, and iron stabs up beneath them again and again.',
      a => { const c = a.pos; realm(a, { radius: 7, duration: 4, tick: 0.5, dmg: 5, root: 0.5, sides: 4, color: 0xb8c070, els: [W, E] });
        for (let i = 0; i < 6; i++) a.after(0.5 + i * 0.6, api => api.nearestN(c, 7, 6).forEach(e => api.explode({ pos: e.pos, radius: 1.3, dmg: 13, style: 'orevein', els: [M, E] }))); }),
  ],
  'metal+water+fire': [
    N('grimoire', [M, F, A], '淬链页', 'Page of the Tempering Chains', 10, 30, 'A page throws three chains of tempered steel at the nearest beasts. Each chain glows red, then is quenched on its victim in a burst of steam.',
      a => { const t = a.nearestN(a.pos, 24, 3), at = a.target; for (let i = 0; i < 3; i++) { const q = t.length ? t[i % t.length].pos : around(at, 2);
        a.projectile({ toward: q, style: 'shard', color: GOLD, size: 1.2, speed: 48, dmg: 14, stun: 0.8, range: 26, delay: i * 0.08, els: [M] });
        a.after(0.6 + i * 0.08, api => api.explode({ pos: q, radius: 2.6, dmg: 26, style: 'steam', els: [F, A] })); } }),
    N('realm', [F, A], '淬池界', 'Realm of the Quenching Pool', 15, 40, 'You seal a pool around you for 4s that turns from fire to water and back, scalding everything inside. When it closes the pool freezes over them.',
      a => { const c = a.pos; realm(a, { radius: 7, duration: 4, tick: 0.35, dmg: 6, alternate: true, sides: 6, color: 0xffb080, els: [F, A] });
        a.after(4, api => api.explode({ pos: c, radius: 7, dmg: 30, freeze: 1.8, style: 'frost', els: [A], shake: 0.4 })); }),
  ],
  'metal+water+earth': [
    N('slayer', [A, E], '冰川踏', 'Glacier Stomp', 9, 30, 'You leap forward and land like a glacier: the ground cracks in a ring of icy spikes that freezes what it throws.',
      a => { a.dash({ dir: a.dir, dist: 5, duration: 0.3, dmg: 10, els: [A] });
        a.after(0.32, api => api.wave({ arc: 360, speed: 15, range: 9, dmg: 26, freeze: 1, kb: 5, style: 'spikes', color: ICE, els: [A, E], shake: 0.7 })); }),
    N('rite', [M, A], '冰库', 'Rite of the Frozen Vault', 16, 45, 'A rite opens the sky over the target, and nine swords of ice fall at once in a square. Then the whole square freezes solid.',
      a => { const at = a.target; for (let x = -1; x <= 1; x++) for (let z = -1; z <= 1; z++) a.strike({ pos: { x: at.x + x * 3, z: at.z + z * 3 }, delay: 0.8, radius: 1.7, dmg: 30, style: 'iceSword', color: ICE, els: [M, A], shake: 0.1 });
        a.after(1.05, api => api.explode({ pos: at, radius: 6, dmg: 25, freeze: 2, style: 'frost', els: [A], shake: 0.5 })); }),
  ],
  'metal+fire+earth': [
    N('mage', [F, E], '渣光', 'Slag-Ray Barrage', 8, 25, 'Three circles above your head rain rays of molten slag down on the ground around the target.',
      a => { const p = a.pos, at = a.target, r3 = ring(3); for (let i = 0; i < 12; i++)
        a.projectile({ from: add(p, r3[i % 3], 1.2), height: 5, toward: around(at, 3), style: 'lava', size: 0.55, speed: 50, dmg: 9, range: 34, delay: i * 0.07, explode: { radius: 1.6, dmg: 9, style: 'lava' }, els: [F, E] }); }),
    N('realm', [M, F, E], '砧界', 'Realm of the Anvil', 14, 40, 'You seal a forge around you for 3s. Its rule is the hammer: every beast inside is struck dazed again and again, then the floor erupts in molten ore.',
      a => { const c = a.pos; realm(a, { radius: 7, duration: 3, tick: 0.5, dmg: 6, stun: 0.3, sides: 4, color: 0xffb060, els: [M, F] });
        a.after(3, api => api.explode({ pos: c, radius: 7, dmg: 60, kb: 10, style: 'lava', els: [E, F], shake: 0.7 })); }),
  ],
  'wood+water+fire': [
    N('devourer', [A, F, W], '食雾', 'Mist Eater', 12, 30, 'A warm fog swallows the target for 4s. It pulls beasts into its middle, scalds them, and feeds what it takes to you.',
      a => a.zone({ pos: a.target, radius: 6, duration: 4, tick: 0.4, dmg: 5, pull: 2.5, slow: 0.5, healPlayer: 3, style: 'steam', els: [A, F] })),
    N('grimoire', [W, F, A], '灯莲页', 'Page of the Lotus Lanterns', 10, 30, 'A page sets six lotus lanterns circling you. They drift out to the beasts and burst into scalding rain.',
      a => a.orbiters({ count: 6, radius: 2, style: 'seed', els: [W], mode: 'launch', hold: 0.8, interval: 0.12,
        shot: { style: 'orb', color: 0xff9ad0, size: 1.1, speed: 16, dmg: 8, homing: 4, range: 24, explode: { radius: 2.2, dmg: 16, style: 'steam' }, els: [F, A] } })),
  ],
  'wood+water+earth': [
    N('grimoire', [W, A], '芦墙页', 'Page of the Reed Wall', 9, 25, 'A page raises a wall of reeds four lanes wide that marches down your aim, slowing and pushing back everything in front of it.',
      a => { const p = a.pos, d = flat(a.dir), side = rot(d, 90); [-2.4, -0.8, 0.8, 2.4].forEach(k => a.line({ from: add(p, side, k), dir: d, length: 13, count: 8, interval: 0.06, radius: 1.1, dmg: 10, slow: 0.5, kb: 3, style: 'bamboo', els: [W, A] })); }),
    N('devourer', [A, E], '蛭沼', 'Leech Bog', 12, 30, 'A bog full of leeches opens at the target for 5s. It does not pull, but it drinks deep: every beast wading in it feeds you.',
      a => a.zone({ pos: a.target, radius: 5.5, duration: 5, tick: 0.4, dmg: 6, slow: 0.5, healPlayer: 4, style: 'swamp', els: [A, E] })),
  ],
  'wood+fire+earth': [
    N('slayer', [E, F], '烬牛冲', 'Cinder Ox Charge', 8, 25, 'You charge like an ox of cinders, trampling and dazing what you hit, and the ground breaks open in front of you where you stop.',
      a => { const d = a.dir; a.dash({ dir: d, dist: 10, duration: 0.3, dmg: 20, stun: 0.6, els: [E] });
        a.after(0.32, api => api.wave({ dir: d, arc: 120, speed: 16, range: 8, dmg: 22, kb: 6, style: 'spikes', color: 0xff8a3a, els: [E, F], shake: 0.5 })); }),
    N('realm', [F, W, E], '灰园界', 'Realm of the Ash Garden', 14, 40, 'You seal a garden of ash around you for 5s. It heals you and burns the beasts, and flowers of flame bloom under them and hold them fast.',
      a => { const c = a.pos; realm(a, { radius: 7, duration: 5, tick: 0.5, dmg: 5, healPlayer: 3, sides: 5, color: 0xffa060, els: [F, W] });
        for (let i = 0; i < 8; i++) a.after(0.5 + i * 0.55, api => { const e = nth(api, c, 7, i); if (e) api.explode({ pos: e.pos, radius: 1.8, dmg: 16, root: 0.8, style: 'fire', els: [F, W] }); }); }),
  ],
  'water+fire+earth': [
    N('mage', [E, F], '黑曜障', 'Obsidian Ward', 12, 30, 'A ward of cooling obsidian closes over you for 5s. When it breaks or ends it shatters outward in sixteen glassy shards.',
      a => a.shield({ amount: 85, duration: 5, el: F, onEnd: api => ring(16).forEach((d, i) => api.projectile({ dir: d, style: 'shard', color: 0x6a5a7a, size: 1.2, speed: 30, dmg: 14, pierce: 1, range: 14, delay: i * 0.01, els: [E, F] })) })),
    N('rite', [A, E], '硫泉', 'Rite of the Sulphur Spring', 16, 40, 'A rite raises a sulphur spring at the target for 5s that lobs boiling mud at the beasts around it.',
      a => a.summon({ pos: a.target, style: 'volcano', scale: 0.8, duration: 5, interval: 0.35, act: (api, s) => { const e = api.nearest(s.pos, 12);
        api.projectile({ from: s.pos, height: 2.5, lob: true, to: e ? e.pos : around(s.pos, 6), style: 'orb', color: 0x8a6a44, size: 1, speed: 16, dmg: 0, els: [],
          onEnd: (b, p) => b.explode({ pos: p, radius: 2, dmg: 16, slow: 0.4, style: 'steam', els: [A, E] }) }); } })),
  ],

  // Quads: three more beside their guardians' descent.
  'metal+wood+water+fire': [
    N('slayer', [M, W, A, F], '四兽吼', 'Roar of Four Beasts', 10, 30, 'Four roars, one after another: steel, leaf, tide and flame roll out down your aim, each reacting with the last.',
      a => { const d = a.dir; [M, W, A, F].forEach((el, i) => a.after(i * 0.22, api => api.wave({ dir: d, arc: 50, speed: 24, range: 15, width: 1.8, dmg: 16, kb: 5, style: el === A ? 'wave' : 'dust', color: C[el], els: [el] }))); }),
    N('mage', [M, W, A, F], '四环连射', 'Fourfold Circle Barrage', 10, 30, 'Four circles hang around you for 4s, one for each phase, each firing quick piercing rays at the nearest beast.',
      a => a.orbiters({ count: 4, radius: 1.8, style: 'orb', els: [M, W, A, F], mode: 'turret', duration: 4, interval: 0.35, range: 16,
        shotFor: el => ({ style: 'orb', size: 0.5, color: C[el], speed: 60, dmg: 9, pierce: 3, range: 20, els: [el] }) })),
    N('devourer', [W, F, M, A], '吞风暴', 'Tempest of the Swallowed', 14, 40, 'A storm of everything you have eaten rises at the target and follows your aim for 5s, pulling beasts in and striking with each phase in turn.',
      a => a.zone({ pos: a.target, radius: 4.5, duration: 5, tick: 0.25, dmg: 5, pull: 3, follow: 'cursor', speed: 8, cycle: [W, F, M, A], style: 'whirlpool', color: 0xc8b0ff, els: [W, F, M, A] })),
  ],
  'metal+wood+water+earth': [
    N('mage', [M, W, A, E], '天判', 'Verdant Judgement Ray', 18, 50, 'A hundred small circles stack into one over the target. After a long breath they fire straight down as one column of light, and roots and frost spread from where it struck.',
      a => { const at = a.target; a.flash(0xdfffe0, 0.08); a.strike({ pos: at, delay: 1.6, radius: 7, dmg: 110, kb: 6, style: 'orbFall', color: 0xdfffd0, els: [M, E], shake: 0.9,
        onImpact: (api, p) => { ring(8).forEach(d => api.line({ from: p, dir: d, length: 8, count: 5, interval: 0.04, radius: 1.3, dmg: 10, root: 1.2, style: 'vine', els: [W] }));
          api.explode({ pos: p, radius: 6, dmg: 20, freeze: 1, style: 'frost', els: [A] }); } }); }),
    N('grimoire', [M, W, A, E], '四壁页', 'Page of the Four Walls', 11, 30, 'A page builds four walls around the target, of iron, bamboo, ice and stone, boxing in and crushing what is inside.',
      a => { const at = a.target, r4 = ring(4); [['ironSpike', M], ['bamboo', W], ['spike', A], ['spike', E]].forEach(([st, el], i) => { const t = rot(r4[i], 90);
        a.line({ from: add(add(at, r4[i], 4.5), t, -4.5), dir: t, length: 8, count: 6, interval: 0.04, radius: 1.3, dmg: 16, stun: 0.4, style: st, color: C[el], els: [el] }); });
        a.zone({ pos: at, radius: 4, duration: 2, tick: 0.5, dmg: 6, slow: 0.5, style: 'array', sides: 4, els: [E, M, A, W], delay: 0.3 }); }),
    N('realm', [A, W], '静潭界', 'Realm of the Still Pond', 14, 40, 'You seal a still pond around you for 4s: beasts inside wade as if through ice, and you heal. At the end the pond freezes over them.',
      a => { const c = a.pos; a.zone({ pos: c, radius: 7, duration: 4, tick: 0.4, dmg: 4, slow: 0.7, healPlayer: 3, style: 'rain', color: 0x9fd8ff, els: [A, W] });
        a.after(4, api => api.explode({ pos: c, radius: 7, dmg: 35, freeze: 2, style: 'frost', els: [A], shake: 0.4 })); }),
  ],
  'metal+wood+fire+earth': [
    N('slayer', [W, F, E], '三步兽拳', 'Three-Step Beast Fists', 9, 30, 'Three short lunges in a row, each ending in a blow of a different phase: wood, then fire, then earth.',
      a => { const d = a.dir; [[W, 'small'], [F, 'fire'], [E, 'eruption']].forEach(([el, st], i) => a.after(i * 0.3, api => { api.dash({ dir: d, dist: 3.5, duration: 0.14, dmg: 8, els: [el] });
        api.after(0.15, b => b.explode({ pos: add(b.pos, flat(d), 1.5), radius: 2.6 + i * 0.6, dmg: 18 + i * 8, kb: 4 + i * 2, style: st, color: C[el], els: [el], shake: 0.2 + i * 0.15 })); })); }),
    N('grimoire', [M, W, F, E], '铁木军', 'Page of the Iron-Wood Host', 16, 45, 'A page grows a host of three around the target for 6s: a burning tree that throws fire, a living tree that throws leaves, and an iron-barked one that stamps out spikes.',
      a => { const at = a.target, [r1, r2, r3] = ring(3);
        a.summon({ pos: add(at, r1, 4), style: 'burningTree', scale: 0.8, duration: 6, interval: 0.7, act: (api, s) => { const e = api.nearest(s.pos, 12);
          if (e) api.projectile({ from: s.pos, height: 2.5, toward: e.pos, style: 'fireball', size: 0.6, speed: 22, dmg: 9, explode: { radius: 1.4, dmg: 6 }, range: 14, els: [F] }); } });
        a.summon({ pos: add(at, r2, 4), style: 'tree', scale: 0.8, duration: 6, interval: 0.5, act: (api, s) => { const e = api.nearest(s.pos, 12);
          if (e) api.projectile({ from: s.pos, height: 2.5, toward: e.pos, style: 'leaf', speed: 22, dmg: 8, homing: 5, heal: 0.15, range: 14, els: [W] }); } });
        a.summon({ pos: add(at, r3, 4), style: 'tree', scale: 0.9, duration: 6, interval: 1.4, act: (api, s) => api.wave({ from: s.pos, arc: 360, speed: 12, range: 5.5, dmg: 14, stun: 0.4, style: 'spikes', color: GOLD, els: [M, E] }) }); }),
    N('devourer', [F, W, E, M], '灰噬', 'Ashfall Predation', 12, 35, 'The ground at the target opens into a burning mouth for 3s that drags beasts in and feeds you, then spits what is left out as a ring of hot stones.',
      a => a.zone({ pos: a.target, radius: 5.5, duration: 3, tick: 0.4, dmg: 6, pull: 4, healPlayer: 3, style: 'fire', els: [F, W],
        onEnd: (api, p) => ring(8).forEach(d => api.projectile({ lob: true, from: p, to: add(p, d, 6), style: 'rock', size: 0.9, speed: 14, dmg: 0, els: [],
          onEnd: (b, q) => b.explode({ pos: q, radius: 2, dmg: 18, kb: 5, style: 'eruption', els: [E, M] }) })) })),
  ],
  'metal+water+fire+earth': [
    N('mage', [M, A, F, E], '四光矛', 'Four Lances of Light', 9, 30, 'Four great lances, of steel, ice, flame and stone, fly one behind another down your aim and pierce everything, each reacting with the last.',
      a => [['sword', M, GOLD], ['shard', A, ICE], ['fireball', F, C.fire], ['rock', E, SAND]].forEach(([st, el, col], i) =>
        a.projectile({ dir: a.dir, style: st, color: col, size: 1.6, speed: 48, dmg: 22, pierce: 99, kb: 2, range: 34, delay: i * 0.12, els: [el] }))),
    N('realm', [M, A, F, E], '熔海界', 'Realm of the Forge-Sea', 15, 40, 'You seal a realm around you for 4s with a pillar at each corner. Each pillar in turn floods the whole realm with its phase: earth, metal, water, fire.',
      a => { const c = a.pos, r4 = ring(4); realm(a, { radius: 7.5, duration: 4, tick: 0.5, dmg: 3, sides: 4, color: 0xd0a0ff, els: [E] });
        [E, M, A, F].forEach((el, i) => { a.strike({ pos: add(c, rot(r4[i], 45), 6.5), delay: 0.3, radius: 1.4, dmg: 16, style: 'pillar', color: C[el], els: [el] });
          a.after(0.6 + i * 0.8, api => api.explode({ pos: c, radius: 7.5, dmg: 22, style: 'element', color: C[el], els: [el], shake: 0.3 })); }); }),
    N('grimoire', [E, M], '攻城页', 'Page of the Siege Ballista', 11, 35, 'A page builds a ballista at your side. It looses five huge bolts of iron-shod stone straight down your aim, punching through everything and dazing it.',
      a => { const p = a.pos, side = rot(flat(a.dir), 90); for (let i = 0; i < 5; i++)
        a.projectile({ from: add(p, side, 1.2), height: 1.6, dir: a.dir, style: 'rock', size: 1.6, speed: 40, dmg: 26, pierce: 99, kb: 10, stun: 0.6, range: 30, delay: 0.2 + i * 0.22, els: [E, M] }); }),
  ],
  'wood+water+fire+earth': [
    N('devourer', [E, A, W], '地噬', 'Gaping Earth', 13, 35, 'The earth opens like a mouth at the target, drags beasts in with roots and water for 3s and feeds you. Then its jaws of stone snap shut.',
      a => a.zone({ pos: a.target, radius: 6, duration: 3, tick: 0.4, dmg: 5, pull: 5, root: 0.15, healPlayer: 3, style: 'mud', els: [E, A],
        onEnd: (api, p) => { ring(2).forEach(d => api.line({ from: add(p, d, 6.5), dir: { x: -d.x, z: -d.z }, length: 6, count: 5, interval: 0.03, radius: 1.6, dmg: 30, stun: 1, style: 'spike', els: [E] }));
          api.after(0.2, b => b.explode({ pos: p, radius: 3.5, dmg: 40, style: 'eruption', els: [E, W], shake: 0.7 })); } })),
    N('grimoire', [W, F, E, A], '四季', 'Page of the Turning Seasons', 16, 45, 'A page grows a tree at the target that turns through the seasons in 8s: spring leaves that heal you, summer fire, autumn falling stones and winter frost.',
      a => a.summon({ pos: a.target, style: 'tree', scale: 1.2, duration: 8, interval: 0.5, act: (api, s) => { s.k = (s.k || 0) + 1;
        const season = Math.floor((s.k - 1) / 4) % 4, e = api.nearest(s.pos, 13), to = e ? e.pos : around(s.pos, 6);
        if (season === 0) api.projectile({ from: s.pos, height: 3, toward: to, style: 'leaf', speed: 22, dmg: 9, homing: 5, heal: 0.25, range: 15, els: [W] });
        else if (season === 1) api.projectile({ from: s.pos, height: 3, toward: to, style: 'fireball', size: 0.8, speed: 22, dmg: 10, explode: { radius: 1.8, dmg: 8 }, range: 15, els: [F] });
        else if (season === 2) api.strike({ pos: to, delay: 0.4, radius: 1.8, dmg: 22, style: 'pillar', color: SAND, els: [E] });
        else api.explode({ pos: to, radius: 2.2, dmg: 14, freeze: 0.8, style: 'frost', els: [A] }); } })),
    N('slayer', [F, E, A], '火山兽吼', "Volcano Beast's Roar", 10, 30, 'You roar like a volcano: a stream of lava and boiling water pours down your aim, splashing and bursting as it goes.',
      a => { const d = a.dir; for (let i = 0; i < 14; i++) a.projectile({ dir: rot(d, (Math.random() - 0.5) * 16), style: i % 2 ? 'lava' : 'droplet', color: i % 2 ? undefined : 0xffd0a0, size: 0.9, speed: 30, dmg: 8, range: 18, delay: i * 0.035,
        explode: { radius: 1.4, dmg: 6, style: i % 2 ? 'lava' : 'steam' }, els: i % 2 ? [F, E] : [A] }); }),
  ],

  // The five-phase root: five spells of its own, one from each school but the beast-slayer's.
  'metal+wood+water+fire+earth': [
    N('mage', [...CYCLE], '五环光', 'Pentagram of Rays', 9, 30, 'Five circles stand in a pentagon in front of you, one for each phase. Each fires two piercing rays at the target, so they all cross there.',
      a => { const p = a.pos, d = flat(a.dir), c = add(p, d, 1.2), at = a.target, r5 = ring(5); CYCLE.forEach((el, i) => { for (let k = 0; k < 2; k++)
        a.projectile({ from: add(c, r5[i], 1.6), height: 1.6 + r5[i].z * 0.4, toward: at, style: 'orb', size: 0.6, color: C[el], speed: 64, dmg: 13, pierce: 99, range: 32, delay: i * 0.05 + k * 0.25, els: [el] }); }); }),
    N('grimoire', [...CYCLE], '五兵页', 'Page of the Five Weapons', 10, 35, 'A page makes five weapons, a sword, a leaf-blade, a water-blade, a flame-spear and a stone hammer, that fly at the beasts one after another.',
      a => { const t = a.nearestN(a.pos, 24, 5), at = a.target; [['sword', M, 1.4], ['leafBlade', W, 1.4], ['droplet', A, 1.6], ['fireball', F, 1.2], ['rock', E, 1.4]].forEach(([st, el, sz], i) => {
        a.projectile({ toward: t.length ? t[i % t.length].pos : around(at, 2), style: st, size: sz, speed: 32, dmg: 24, homing: 3, pierce: 1, range: 26, delay: i * 0.12, explode: { radius: 2, dmg: 12, style: 'element' }, els: [el] }); }); }),
    N('devourer', [...CYCLE], '吞五天', 'Swallow the Five Heavens', 14, 40, 'A great maw opens at the target for 4s: it drags beasts in, strikes them with all five phases in turn, and feeds you.',
      a => a.zone({ pos: a.target, radius: 7, duration: 4, tick: 0.3, dmg: 6, pull: 5, healPlayer: 3, cycle: CYCLE, style: 'whirlpool', color: 0xd8c0ff, els: [...CYCLE] })),
    N('rite', [...CYCLE], '五灾', 'Super-Tier Rite: Five Calamities', 18, 50, 'A circle spans the sky. Five calamities fall at five points around the target in the order of the generating cycle, then all five meet in the middle.',
      a => { const at = a.target, look = { wood: 'pillar', fire: 'meteor', earth: 'pillar', metal: 'sword', water: 'iceSword' }, r5 = ring(5);
        CYCLE.forEach((el, i) => a.strike({ pos: add(at, r5[i], 5), delay: 0.8 + i * 0.25, radius: 3, dmg: 40, style: look[el], color: C[el], els: [el], shake: 0.3 }));
        a.after(2.3, api => api.explode({ pos: at, radius: 7, dmg: 70, kb: 8, style: 'chaos', colors: CYCLE, els: [], shake: 0.8 })); }),
    N('realm', [...CYCLE], '太初界', 'Realm of the Primordial Wheel', 16, 50, 'You seal a realm around you for 5s that turns through all five phases four times a second, so nothing inside escapes any of them. Then the wheel bursts.',
      a => { const c = a.pos; realm(a, { radius: 8, duration: 5, tick: 0.25, dmg: 6, cycle: CYCLE, sides: 5, color: 0xffffff, els: [...CYCLE] });
        a.after(5, api => api.explode({ pos: c, radius: 8, dmg: 60, style: 'chaos', colors: CYCLE, els: [], shake: 0.6 })); }),
  ],
};

// --- composing a book ---------------------------------------------------------------------------------------------
// Every book is four spells (five for the five phases), and no spell is in two books:
//   - a heavenly root keeps two of its phase's library spells; the other two go to triples that hold that phase;
//   - a dual root keeps both spells of its pair;
//   - a triple keeps its signature and one library spell of one of its phases;
//   - a quad keeps its guardians' descent;
// and each fills the rest of its book from NEW.
const KEEP_PHASE = { metal: [2, 3], wood: [1, 2], water: [2, 3], fire: [2, 3], earth: [1, 2] };
const TRIPLE_PHASE = { // the library spell each triple takes: [phase, index]
  'metal+wood+water': ['metal', 0], 'metal+water+fire': ['metal', 1], 'metal+wood+earth': ['wood', 0], 'wood+fire+earth': ['wood', 3],
  'metal+water+earth': ['water', 0], 'wood+water+earth': ['water', 1], 'metal+wood+fire': ['fire', 0], 'wood+water+fire': ['fire', 1],
  'metal+fire+earth': ['earth', 3], 'water+fire+earth': ['earth', 0],
};
const byKey = o => Object.fromEntries(Object.entries(o).map(([k, v]) => [rootKey(k.split('+')), v]));
const NEW_BY_KEY = byKey(NEW), TRIPLE_PHASE_BY_KEY = byKey(TRIPLE_PHASE);
const lib = (s, els) => ({ ...s, els, school: SCHOOL_OF[s.name] });

export function spellbookFor(roots) {
  const n = roots.length, key = rootKey(roots), own = NEW_BY_KEY[key];
  let book;
  if (n === 1) book = [...KEEP_PHASE[roots[0]].map(i => lib(PHASE[roots[0]][i], roots)), ...own];
  else if (n === 2) book = [...PAIR[key].map(s => lib(s, roots)), ...own];
  else if (n === 3) { const [el, i] = TRIPLE_PHASE_BY_KEY[key]; book = [lib(TRIPLE[key], roots), lib(PHASE[el][i], [el]), ...own]; }
  else if (n === 4) book = [{ ...quadSignature(roots), els: roots, school: 'rite' }, ...own];
  else book = own;
  return book.map((s, i) => ({ ...s, els: [...new Set(s.els)], i, key: SPELL_KEYS[i], input: SPELL_INPUTS[i], slot: `spell${i}` }));
}
export const SPELL_COUNTS = { phase: Object.values(PHASE).flat().length, pair: Object.values(PAIR).flat().length, triple: Object.keys(TRIPLE).length,
  new: Object.values(NEW).flat().length };
