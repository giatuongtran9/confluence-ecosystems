// Spellbooks: the spells on E, F, C and X (and Z for the five-phase root). There are 125 of them and every one is in
// exactly one of the 31 roots' books, so no two roots share a single spell.
//
// 55 come from the libraries below (PHASE, PAIR and the triple and quad SIGNATURES); the other 70 (NEW) are written
// for one root each. Every spell belongs to one of seven SCHOOLS, ways of casting that each grew from the magic of a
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
    S('破甲', 'Armour-Breaking Lance', 7, 25, 'One huge sword flies straight down your aim, through everything for forty paces, splitting the hide of all it passes: for 5s they take more from every blow.',
      a => a.projectile({ dir: a.dir, style: 'sword', size: 2.4, speed: 52, dmg: 60, pierce: 99, kb: 6, range: 40, els: ['metal'], debuff: { kind: 'expose', duration: 5 } })),
    S('万剑', 'Ten Thousand Swords Fall', 10, 30, 'Fourteen swords fall from the sky one after another around the target.',
      a => { const at = a.target; for (let i = 0; i < 14; i++) a.strike({ pos: around(at, 5), delay: 0.4 + i * 0.07, radius: 1.6, dmg: 26, style: 'sword', els: ['metal'], shake: 0.08 }); }),
    S('剑轮', 'Sword Wheel', 8, 25, 'Eight swords wheel around you, then fly one by one at the nearest beasts.',
      a => a.orbiters({ count: 8, radius: 1.9, style: 'sword', els: ['metal'], mode: 'launch', hold: 0.9, interval: 0.08,
        shot: { style: 'sword', speed: 34, dmg: 18, pierce: 1, range: 26, els: ['metal'] } })),
  ],
  wood: [ // partners: metal, water, fire, earth
    S('荆旋', 'Thorn Spiral', 6, 20, 'Twelve thorns spiral out from you in every direction and seek the nearest beasts.',
      a => ring(12).forEach((d, i) => a.projectile({ dir: d, style: 'thorn', speed: 20, dmg: 11, homing: 2.5, range: 16, delay: i * 0.03, els: ['wood'] }))),
    S('回春', 'Grove of Renewal', 12, 30, 'A ring of green qi grows around you for 6s and beasts in it are slowed; the renewal goes with you, healing you wherever you go for 6s.',
      a => { a.zone({ pos: a.pos, radius: 5, duration: 6, tick: 0.6, dmg: 6, slow: 0.35, style: 'grove', els: ['wood'] }); a.buff({ kind: 'regen', duration: 6, amount: 7 }); }),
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
    S('地震', 'Earthquake', 9, 25, 'You stamp, and the ground breaks outward in a ring of spikes that throws everything near you into the air; they come down stunned.',
      a => a.wave({ arc: 360, speed: 14, range: 10, dmg: 26, stun: 1, kb: 4, style: 'spikes', els: ['earth'], shake: 0.8, debuff: { kind: 'lift', duration: 0.9, amount: 1.8 } })),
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
  'metal+wood+earth': S('铁根', 'Iron-Root Prison', 13, 35, 'Rows of iron spikes and roots close in on the target from all sides, binding the beasts and sealing them: for 4s they can use nothing but tooth and claw.',
    a => { const at = a.target; ring(8).forEach((d, i) => a.line({ from: add(at, d, 7.5), dir: { x: -d.x, z: -d.z }, length: 6, count: 4, interval: 0.06, radius: 1.4, dmg: 20, root: 1.5,
      style: i % 2 ? 'vine' : 'ironSpike', els: i % 2 ? ['wood', 'earth'] : ['metal', 'earth'], debuff: { kind: 'silence', duration: 4 } })); }),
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
// Every spell belongs to one school and is one of that school's forms. Each school grew from the many kinds of magic
// seen in one story (see the README), told again in qi, formations and the five phases rather than copied: names,
// characters and looks are this valley's own.
export const SCHOOLS = {
  mage:     { cn: '法师道', name: "Mage's Way", anime: 'Frieren',
    note: 'Spells studied for a thousand years: piercing rays, layered wards, fields of flowers, a binding gaze, hellfire, whirlwinds, weather, arrows of light from the sky and mirror doubles.' },
  guild:    { cn: '公会术', name: 'Guild Magic', anime: 'Fairy Tail',
    note: 'Every guild-mate casts differently: slayer roars, armour changed in a blink, shapes moulded out of a phase, beast souls taken over, the bodies of heaven, spirits called through star-keys, words written in the air, water prisons and a light that judges only foes.' },
  grimoire: { cn: '魔典页', name: 'Grimoire Pages', anime: 'Black Clover',
    note: 'Each page of the grimoire holds a spell: creations of every kind, a blade that severs qi, trap runes, seals, a wind spirit and a siege engine.' },
  monster:  { cn: '魔王术', name: "Monster Lord's Arts", anime: 'That Time I Got Reincarnated as a Slime',
    note: 'The magic of monsters who became lords: sunlight focused through lenses of water, black lightning, domes of black flame, water blades, steel thread, shadow steps, storms, gravity, poison breath, disintegration and swallowing.' },
  rite:     { cn: '位阶',   name: 'Tiered Rites', anime: 'Overlord',
    note: 'Spells counted in tiers: hearts grasped from afar, space itself cut, time halted, servants called up, mines, walls of stakes, black holes, meteors and super-tier rites drawn across the whole sky.' },
  ninja:    { cn: '忍道',   name: 'Ninja Way', anime: 'Naruto',
    note: 'Arts of chakra shaped by hand seals: doubles that appear in a puff of smoke, a spiralling sphere driven in by hand, breaths of fire, water dragons and sharks, sand that buries, iron sand, mirrors of ice, crystal prisons, living wood, clay that explodes, paper that burns, sealing walls, summoned beasts, inner gates and a black orb of every colour.' },
  cursed:   { cn: '咒法',   name: 'Curse Arts', anime: 'Jujutsu Kaisen',
    note: 'Techniques of cursed qi: sealed realms, each with its own rule; a point that pulls, a point that pushes and the violet mass where they meet; cuts, flame arrows, the black spark, echoing fists, shadow beasts, cursed buds, swaps and the seven-three strike.' },
};
// The school and form of each of the library spells above.
const SCHOOL_OF = {
  'Crescent Sword Qi': ['cursed', 'Dismantling Cut'], 'Armour-Breaking Lance': ['mage', 'Piercing Ray'], 'Ten Thousand Swords Fall': ['guild', 'Requip'],
  'Sword Wheel': ['grimoire', 'Creation'], 'Thorn Spiral': ['rite', 'Negative Burst'], 'Grove of Renewal': ['mage', 'Flower Field'],
  'Strangling Roots': ['grimoire', 'Creation'], 'Seed Rain': ['grimoire', 'Trap Runes'], 'Ice Lance Volley': ['guild', 'Moulding'],
  'Threefold Tide': ['cursed', 'Shadow Beast'], 'Maelstrom': ['monster', 'Swallowing'], 'Frost Nova': ['rite', 'Time Halt'],
  'Flame Serpent': ['guild', 'Slayer'], 'Phoenix Feathers': ['grimoire', 'Wind Spirit'], 'Fire Lotus': ['mage', 'Hellfire'],
  'Meteor Shower': ['rite', 'Meteor Fall'], 'Stone Spire Row': ['grimoire', 'Creation'], 'Earthquake': ['guild', 'Slayer'],
  'Sand Burial': ['monster', 'Gravity'], 'Boulder Toss': ['guild', 'Take-Over'],
  'Icicle Sword Rain': ['guild', 'Moulding'], 'Mirror-Lake Ward': ['mage', 'Ward'], 'Lotus Pond': ['mage', 'Flower Field'],
  'Willow Lash': ['monster', 'Steel Thread'], 'Burning Thorns': ['cursed', 'Ember Swarm'], 'Prairie Fire': ['rite', 'Hellflame Seed'],
  'Molten Star': ['guild', 'Heavenly Body'], 'Lava Fissure': ['rite', 'Blast Mine'], 'Iron Avalanche': ['grimoire', 'Creation'],
  'Bell-Toll Quake': ['cursed', 'Echo Fist'], 'Leaf-Blade Whirl': ['grimoire', 'Wind Spirit'], 'Bamboo Cage': ['rite', 'Wall of Stakes'],
  'Camphor Guardian': ['rite', 'Summoning'], 'Root Quake': ['grimoire', 'Seal'], 'Quicksand Vortex': ['monster', 'Gravity'],
  'Mud Fists': ['guild', 'Moulding'], 'Steam Cannon': ['cursed', 'Repulsion'], 'Boiling Rain': ['mage', 'Weather'],
  'Forge Hammer': ['guild', 'Requip'], 'Molten Wheels': ['grimoire', 'Creation'],
  'Ashen Rebirth': ['rite', 'Super-Tier'], 'Furnace Mountain': ['cursed', 'Disaster Flames'], 'Spring of Blades': ['grimoire', 'Creation'],
  'Dew-Bamboo Sword Forest': ['grimoire', 'Creation'], 'Monsoon Blaze': ['mage', 'Weather'], 'Quenching Strike': ['guild', 'Requip'],
  'Iron-Root Prison': ['grimoire', 'Seal'], 'Burning Blade Storm': ['monster', 'Storm'], 'Drowned Forest': ['rite', 'Summoning'],
  'Boiling Mire Pit': ['rite', 'Black Hole'],
};

// --- helpers for the spells below ---------------------------------------------------------------------------------
const C = { metal: GOLD, wood: 0x58e27a, water: 0x4fb6ff, fire: 0xff6a2b, earth: SAND };
const N = (school, form, els, cn, name, cd, qi, desc, cast) => ({ ...S(cn, name, cd, qi, desc, cast), school, form, els });
// Something dropped from high over a point: it falls straight down and lands there.
const sky = (a, at, o, h = 22) => a.projectile({ from: at, height: h, dir: { x: 0.02, y: -1, z: 0.02 }, speed: 34, range: h + 8, ...o });
// A sealed realm: a formation closed around where you stand that strikes everything inside it.
// Its field draws nothing: the realm's own dome (api.vfx 'dome') is what is seen.
const realm = (a, o) => a.zone({ pos: a.pos, radius: 7, duration: 4, tick: 0.3, style: 'array', sides: 8, hidden: true, ...o });
// The look of a spell: api.vfx draws a school's own effects and changes nothing in the fight. fx() returns nothing, so
// `fx(...) || cast` lays down the look and then casts.
const fx = (a, ...list) => { for (const [k, o] of list) a.vfx?.(k, o); };
// The i-th of the beasts near a point, going round them in turn; and the toughest of them.
const nth = (api, c, r, i) => { const t = api.nearestN(c, r, 8); return t.length ? t[i % t.length] : null; };
const toughest = (api, c, r) => api.nearestN(c, r, 12).reduce((b, e) => (!b || (e.hp ?? 0) > (b.hp ?? 0) ? e : b), null);
const M = 'metal', W = 'wood', A = 'water', F = 'fire', E = 'earth';
const VIOLET = 0x9a5aff, LIGHT = 0xffd890;

// --- NEW: the spells found in one book only ----------------------------------------------------------------------
const NEW = {
  // Heavenly roots: two more of their own phase beside the two library spells they keep.
  metal: [
    N('cursed', 'Realm · Open Shrine', [M], '万斩祠', 'Open Shrine of Ten Thousand Cuts', 14, 40, 'You open a realm with no wall for 4s. Its rule is the cut: small cuts fall on every beast within its reach, going round them, and once a second the toughest is cleaved.',
      a => { const c = a.pos; fx(a, ['dome', { pos: c, radius: 8.5, duration: 4, kind: 'shrine' }]); realm(a, { radius: 8.5, duration: 4, tick: 0.6, dmg: 3, slow: 0.25, sides: 12, color: 0xff7060, els: [M] });
        for (let i = 0; i < 26; i++) a.after(0.2 + i * 0.14, api => { const e = nth(api, c, 8.5, i); if (e) { api.explode({ pos: e.pos, radius: 1.2, dmg: 10, style: 'small', color: GOLD, els: [M] }); fx(api, ['slashes', { pos: e.pos, radius: 1.4, count: 3, over: 0.08 }]); } });
        for (let i = 1; i <= 4; i++) a.after(i * 0.95, api => { const e = toughest(api, c, 8.5); if (e) { api.strike({ pos: e.pos, delay: 0.15, radius: 2, dmg: 34, style: 'sword', color: 0xff9080, els: [M] }); fx(api, ['slashes', { pos: e.pos, radius: 2, count: 6, over: 0.15, len: 1.6 }]); } }); }),
    N('rite', 'Whetting', [M], '砺意', 'Rite of the Whetted Will', 12, 35, 'A tenth-tier rite with no target: you draw two fingers down an edge that is not there and whet your own will on it. Sparks run off your hand and iron filings stand up out of the earth round you. For 8s every blow you strike cuts two-fifths deeper.',
      a => { fx(a, ['whetstone', { life: 1.1 }]); a.buff({ kind: 'might', duration: 8, amount: 0.4 }); a.flash(0xfff0d0, 0.04); }),
  ],
  wood: [
    N('cursed', 'Cursed Buds', [W], '咒芽', 'Budding Curse', 10, 30, 'Six cursed seeds fly to the nearest beasts and take root in them; where each strikes, a patch of buds holds the beast and drinks it for 4s, feeding you.',
      a => { const t = a.nearestN(a.pos, 22, 6), at = a.target; for (let i = 0; i < 6; i++)
        a.projectile({ toward: t.length ? t[i % t.length].pos : around(at, 3), style: 'seed', color: 0x9adf6a, speed: 24, dmg: 8, homing: 5, range: 26, delay: i * 0.06, els: [W],
          onHit: (api, p) => api.zone({ pos: p, radius: 1.7, duration: 4, tick: 0.5, dmg: 6, root: 0.4, healPlayer: 1, style: 'grove', els: [W] }) }); }),
    N('guild', 'Sleep Magic', [W], '眠花', 'Pollen of the Long Sleep', 14, 35, 'A wanderer’s quiet magic: golden pollen and pale petals drift down over the target and a low mist lies on the grass. Every beast in it sags and falls asleep for 6s, breathing slow, until something strikes it.',
      a => { const at = a.target; fx(a, ['sleepPollen', { pos: at, r: 5, life: 2.4 }]); a.after(0.5, api => api.debuff({ kind: 'sleep', pos: at, radius: 5.5, duration: 6 })); }),
  ],
  water: [
    N('guild', 'Water Prison', [A], '水牢', 'Water Prison', 11, 30, 'The three beasts nearest the target are each shut in a sphere of water for 3s, held and drowning, and frozen when it breaks; half-drowned, they stay weak for 6s.',
      a => { const t = a.nearestN(a.target, 12, 3), spots = t.length ? t.map(e => e.pos) : [a.target];
        spots.forEach(p => fx(a, ['bubble', { pos: p, radius: 1.6, duration: 3 }]) || a.zone({ pos: { x: p.x, z: p.z }, radius: 1.6, duration: 3, tick: 0.3, dmg: 7, root: 0.5, style: 'whirlpool', els: [A], hidden: true,
          onEnd: (api, q) => api.explode({ pos: q, radius: 2, dmg: 20, freeze: 1.2, style: 'frost', els: [A], debuff: { kind: 'weaken', duration: 6 } }) })); }),
    N('cursed', 'Compressed Stream', [A], '穿流', 'Piercing Stream', 9, 30, 'You press water into a single point in your palm for a breath, then let it go: a stream thin as a needle and faster than sight, through everything for forty paces.',
      a => { a.explode({ pos: add(a.pos, flat(a.dir), 1), radius: 0.8, dmg: 0, style: 'small', color: 0x7fd0ff, els: [] }); fx(a, ['blue', { pos: add(a.pos, flat(a.dir), 1), duration: 0.4, radius: 2.5, size: 0.35 }]);
        a.after(0.35, api => [0, 0.05, 0.1].forEach((t, i) => api.after(t, b => b.projectile({ dir: b.dir, style: 'shard', color: 0x7fd0ff, size: 0.8 - i * 0.2, speed: 110, dmg: i ? 15 : 55, pierce: 99, range: 44, els: [A] })))); }),
  ],
  fire: [
    N('monster', 'Black Flame Dome', [F], '黑焰穹', 'Dome of Black Flame', 13, 40, 'A dome of black fire closes over the target for 3s. Everything inside burns fast, and when it closes it collapses in on them.',
      a => { const at = a.target; a.zone({ pos: at, radius: 5, duration: 3, tick: 0.25, dmg: 8, style: 'fire', color: 0x7a2aa0, els: [F] });
        fx(a, ['dome', { pos: at, radius: 5.2, duration: 3, kind: 'blackflame' }]);
        a.after(3, api => api.explode({ pos: at, radius: 5, dmg: 60, style: 'fire', color: 0xa040e0, els: [F], shake: 0.6 })); }),
    N('cursed', 'Inner Furnace', [F], '内炉', 'Rite of the Inner Furnace', 12, 30, 'You draw a long breath and turn the fire inward instead of out. The air round you bends with heat, embers are drawn in from the ground and your skin flushes. For 8s you strike a third harder and move a third faster.',
      a => { fx(a, ['innerFurnace', { life: 1.4 }]); a.buff({ kinds: ['might', 'haste'], duration: 8 }); }),
  ],
  earth: [
    N('grimoire', 'Unmaking', [E], '朽甲页', 'Page of Crumbling Hide', 10, 30, 'A page of your grimoire flies to the target and unwrites the hide of every beast there: it flakes away in grey scales and splits along raw red cracks. For 7s they take a third more from everything.',
      a => { const at = a.target; fx(a, ['crumbleHide', { pos: at, r: 4.5 }]); a.after(0.3, api => api.explode({ pos: at, radius: 4.5, dmg: 12, style: 'quiet', els: [E], debuff: { kind: 'expose', duration: 7 } })); }),
    N('rite', 'Super-Tier', [E], '坠峰', 'Super-Tier Rite: Falling Peak', 16, 45, 'A rite drawn across the sky lowers a whole peak onto the target. It shatters on landing and stuns everything nearby.',
      a => fx(a, ['skyCircle', { pos: a.target, height: 30, size: 12, color: 0xa898ff, school: 'rite', life: 1.6 }]) || sky(a, a.target, { style: 'rock', size: 6, speed: 22, dmg: 40, els: [E],
        onEnd: (api, p) => api.explode({ pos: p, radius: 7, dmg: 100, kb: 10, stun: 1.5, style: 'eruption', color: 0x8a6a44, els: [E], shake: 1 }) }, 30)),
  ],

  // Dual roots: two more beside the two spells of their pair.
  'metal+water': [
    N('monster', 'Water Blade', [M, A], '水刃', 'Water-Blade Sweep', 8, 25, 'Water pressed until it cuts like steel: five thin blades sweep out one after another from left to right, through everything for twenty-five paces.',
      a => { const d = a.dir; for (let i = 0; i < 5; i++) a.projectile({ dir: rot(d, -40 + i * 20), style: 'shard', color: 0x9fdcff, size: 0.7, speed: 70, dmg: 24, pierce: 99, range: 25, delay: i * 0.05, els: [A, M] }); }),
    N('cursed', 'Realm · Planted Blades', [M, A], '镜刃界', 'Realm of the Mirror Blades', 14, 40, 'You seal a realm of still water around you for 4s and are warded inside it. Blades stand in its floor, and every half second each beast inside meets one of them.',
      a => { const c = a.pos; a.shield({ amount: 40, duration: 4, el: A }); fx(a, ['dome', { pos: c, radius: 7, duration: 4, kind: 'mirror' }]); realm(a, { radius: 7, duration: 4, tick: 0.5, dmg: 4, slow: 0.3, sides: 4, color: ICE, els: [A] });
        for (let i = 0; i < 8; i++) a.after(0.4 + i * 0.5, api => api.nearestN(c, 7, 5).forEach(e => api.strike({ pos: e.pos, delay: 0.25, radius: 1.4, dmg: 14, style: 'iceSword', color: ICE, els: [M, A] }))); }),
  ],
  'wood+water': [
    N('rite', 'Summoning', [W, A], '雨灵', 'Rite of the Rain Spirit', 15, 40, 'A rite calls a rain spirit up beside you for 7s. It heals you a little each time it acts, and throws bolts of water that leap from beast to beast.',
      a => fx(a, ['skyCircle', { pos: add(a.pos, rot(flat(a.dir), 60), 3.5), height: 0.15, size: 2.6, color: 0x9a8aff, school: 'rite', life: 1.2 }]) || a.summon({ pos: add(a.pos, rot(flat(a.dir), 60), 3.5), style: 'spirit', color: 0x7fe8ff, duration: 7, interval: 0.7, act: (api, s) => { api.heal(2); const e = api.nearest(s.pos, 14);
        if (e) api.projectile({ from: s.pos, height: 2.3, toward: e.pos, style: 'droplet', speed: 26, dmg: 11, bounce: 3, range: 16, els: [A, W] }); } })),
    N('cursed', 'Realm · Endless Shore', [W, A], '无边海界', 'Realm of the Endless Shore', 14, 40, 'You seal a seashore around you for 4s. Its rule is the shoal: spirit fish rise from the water and dart at every beast inside, twenty times, and none of them miss.',
      a => { const c = a.pos; fx(a, ['dome', { pos: c, radius: 7.5, duration: 4, kind: 'shore' }]); realm(a, { radius: 7.5, duration: 4, tick: 0.5, dmg: 3, slow: 0.3, sides: 10, color: 0x5fd8ff, els: [A] });
        for (let i = 0; i < 20; i++) a.after(0.2 + i * 0.18, api => { const e = nth(api, c, 7.5, i); if (e) api.projectile({ from: around(c, 6), height: 0.6, toward: e.pos, style: 'droplet', color: 0x7fe8c0, speed: 24, dmg: 12, homing: 8, range: 18, els: [A, W] }); }); }),
  ],
  'fire+wood': [
    N('guild', 'Slayer', [F, W], '野火翼', 'Wildfire Slayer Wings', 9, 30, 'Two wings of wildfire sweep out from your shoulders, and the grass catches behind each wing.',
      a => { const p = a.pos, d = flat(a.dir); fx(a, ['wings', { color: C.fire }]); [-55, 55].forEach(ang => { const w = rot(d, ang);
        a.wave({ dir: w, arc: 80, speed: 20, range: 12, width: 1.6, dmg: 22, kb: 4, style: 'wave', color: C.fire, els: [F, W] });
        for (let i = 1; i <= 3; i++) a.zone({ pos: add(p, w, i * 3.2), radius: 1.8, duration: 3, tick: 0.4, dmg: 4, style: 'fire', els: [F], delay: 0.2 + i * 0.1 }); }); }),
    N('monster', 'Poison Breath', [W, F], '孢息', 'Smouldering Spore Breath', 9, 30, 'You breathe out a cloud of smouldering spores that rolls down your aim and hangs for 3s, numbing, choking and blinding every beast in it and poisoning them for 6s.',
      a => { const p = a.pos, d = flat(a.dir); fx(a, ['breath', { dir: d, color: 0x5a6a28, length: 11 }]); [3.5, 7, 10.5].forEach((r, i) => a.zone({ pos: add(p, d, r), radius: 2.2 + i * 0.4, duration: 3, tick: 0.4, dmg: 5, root: 0.3, slow: 0.6, style: 'steam', color: 0xa8c060, els: [W, F], delay: i * 0.12, debuff: [{ kind: 'poison', duration: 6 }, { kind: 'blind', duration: 2 }] })); }),
  ],
  'earth+fire': [
    N('grimoire', 'Creation', [E, F], '熔矛页', 'Page of the Magma Spears', 9, 30, 'A page makes six spears of magma over your shoulders. They are hurled down your aim one after another and burst where they land.',
      a => { const p = a.pos, side = rot(flat(a.dir), 90); fx(a, ['rune', { pos: add(p, flat(a.dir), 1.5), radius: 2.2, color: 0xff8a3a, life: 0.9 }]); for (let i = 0; i < 6; i++) { const k = (i % 2 ? 1 : -1) * (0.6 + Math.floor(i / 2) * 0.5);
        a.projectile({ from: add(p, side, k), height: 2.6, dir: a.dir, style: 'lava', size: 0.9, speed: 34, dmg: 14, pierce: 2, range: 26, delay: i * 0.1, explode: { radius: 1.8, dmg: 10, style: 'lava' }, els: [E, F] }); } }),
    N('cursed', 'Realm · Iron Mountain', [E, F], '火山界', 'Realm Inside the Iron Mountain', 15, 40, 'You seal the inside of a volcano around you for 4s. Its rule is the eruption: the floor runs with lava and bursts open ten times under it.',
      a => { const c = a.pos; fx(a, ['dome', { pos: c, radius: 7, duration: 4, kind: 'volcano' }]); a.zone({ pos: c, radius: 7, duration: 4, tick: 0.35, dmg: 5, style: 'lava', els: [F, E] });
        for (let i = 0; i < 10; i++) a.after(0.3 + i * 0.36, api => api.explode({ pos: around(c, 6), radius: 2.6, dmg: 26, kb: 6, style: 'eruption', els: [E, F], shake: 0.15 })); }),
  ],
  'earth+metal': [
    N('mage', 'Piercing Ray', [M, E], '矿脉光', 'Ore-Vein Rays', 8, 25, 'Three circles open above you and fire rays of gold-bearing ore that cross at the target, piercing everything on the way.',
      a => { const p = a.pos, d = flat(a.dir), at = a.target; [-1, 0, 1].forEach((k, j) => { fx(a, ['muzzle', { pos: add(p, rot(d, 90), k * 1.6), y: 3 + Math.abs(k) * 0.5, dir: { x: at.x - p.x, y: -0.15, z: at.z - p.z }, color: GOLD, size: 0.8, life: 0.8 }]); for (let i = 0; i < 4; i++)
        a.projectile({ from: add(p, rot(d, 90), k * 1.6), height: 3 + Math.abs(k) * 0.5, toward: at, style: 'shard', color: GOLD, size: 1, speed: 60, dmg: 11, pierce: 3, range: 30, delay: j * 0.05 + i * 0.12, els: [M, E] }); }); }),
    N('rite', 'Heart Grasp', [M, E], '握心', 'Grasp of the Iron Heart', 12, 40, 'A ninth-tier rite: you close your hand, and far away the heart of the toughest beast near the target is crushed in an iron grip.',
      a => { const at = a.target, e0 = toughest(a, at, 10); fx(a, ['heart', { pos: e0 ? e0.pos : at }]); a.after(0.6, api => { const e = toughest(api, at, 10); const p = e ? e.pos : at; api.flash(0x400010, 0.08);
        api.explode({ pos: { x: p.x, z: p.z }, radius: 1.2, dmg: 140, stun: 2, style: 'small', color: 0xff3050, els: [M, E], shake: 0.3 }); }); }),
  ],
  'metal+wood': [
    N('guild', 'Take-Over', [M, W], '螳魂', 'Mantis Soul Take-Over', 7, 25, 'You take over the soul of a great mantis: you dart through the beasts, and at the end two crossing scythes of qi cut all around you.',
      a => { const d = a.dir; fx(a, ['soul', { kind: 'mantis', color: 0x9adf6a, duration: 0.6 }]); a.dash({ dir: d, dist: 7, duration: 0.2, dmg: 22, els: [M] });
        a.after(0.22, api => [0, 1].forEach(i => api.after(i * 0.12, b => b.wave({ dir: rot(d, i ? 90 : -90), arc: 200, speed: 26, range: 6.5, width: 1.4, dmg: 18, kb: 3, style: 'dust', color: i ? 0x9adf6a : GOLD, els: i ? [W] : [M] })))); }),
    N('monster', 'Steel Thread', [M, W], '钢丝网', 'Web of Steel Thread', 10, 30, 'Steel threads shoot out from the target in eight directions and spin a web there for 3s that cuts and holds whatever is caught in it.',
      a => { const at = a.target; ring(8).forEach((d, i) => a.projectile({ from: at, height: 1, dir: d, style: 'shard', color: GOLD, size: 0.6, speed: 40, dmg: 10, root: 1.5, pierce: 99, range: 7, delay: i * 0.02, els: [M] }));
        fx(a, ['web', { pos: at, radius: 5, duration: 3.2 }]); a.zone({ pos: at, radius: 5, duration: 3, tick: 0.5, dmg: 4, root: 0.4, style: 'vines', color: 0xe8e0b0, els: [W, M], delay: 0.2, hidden: true }); }),
  ],
  'earth+wood': [
    N('mage', 'Binding Gaze', [W, E], '定身', 'Gaze of the Old Oak', 10, 30, 'You look down your aim with the stillness of an old oak, and every beast you look at is held where it stands for 2s, and stays cowed and weak for 6s after.',
      a => { a.flash(0xc0ffd0, 0.05); fx(a, ['muzzle', { pos: add(a.pos, flat(a.dir), 1.2), dir: a.dir, color: 0xc0ffd0, size: 1.3, life: 0.8 }]); a.wave({ dir: a.dir, arc: 60, speed: 32, range: 16, width: 2.5, dmg: 8, stun: 2, root: 2, style: 'dust', color: 0xc0ffd0, els: [W, E], debuff: { kind: 'weaken', duration: 6 } }); }),
    N('monster', 'Swallowing', [E, W], '苔噬', 'Moss Swallow', 12, 30, 'Moss spreads across the target for 4s and holds the beasts down while it feeds you. Then the mossy ground swallows them in a burst of earth.',
      a => fx(a, ['maw', { pos: a.target, radius: 5, duration: 4, color: 0x3a4a24 }]) || a.zone({ pos: a.target, radius: 5, duration: 4, tick: 0.5, dmg: 4, root: 0.4, healPlayer: 3, style: 'grove', color: 0x8fbf5a, els: [W, E],
        onEnd: (api, p) => api.explode({ pos: p, radius: 5, dmg: 45, stun: 1, style: 'mud', els: [E, W], shake: 0.5 }) })),
  ],
  'earth+water': [
    N('mage', 'Ward', [E, A], '叠泥障', 'Layered Clay Ward', 12, 30, 'Three layers of wet clay ward you for 5s. When the ward breaks or ends, it bursts outward as mud that slows all it reaches.',
      a => fx(a, ['hexward', { duration: 5, color: 0xd8b070 }]) || a.shield({ amount: 90, duration: 5, el: E, onEnd: api => api.wave({ arc: 360, speed: 16, range: 8, dmg: 22, kb: 6, slow: 0.6, style: 'mud', els: [E, A], shake: 0.3 }) })),
    N('cursed', 'Swap', [E, A], '换位掌', 'Mud-Swap Clap', 9, 30, 'You clap, and you and the beast nearest the target change places. It lands where you stood, in a burst of mud that holds it fast; you land ready.',
      a => { const p0 = a.pos, e = a.nearest(a.target, 7), to = e ? { x: e.pos.x, z: e.pos.z } : a.target; fx(a, ['shadow', { pos: p0, radius: 1.6 }], ['shadow', { pos: to, radius: 1.6 }]); a.blink({ to, els: [E] });
        if (e) { e.pos.x = p0.x; e.pos.z = p0.z; }
        a.explode({ pos: p0, radius: 2.8, dmg: 28, stun: 1.5, slow: 0.6, style: 'mud', els: [E, A], shake: 0.3 }); a.wave({ from: to, arc: 360, speed: 18, range: 4, dmg: 10, kb: 6, style: 'mud', els: [A] }); }),
  ],
  'fire+water': [
    N('grimoire', 'Trap Runes', [F, A], '间泉页', 'Page of the Geysers', 10, 30, 'A page lays seven geyser runes in a zigzag toward the target. They burst one after another and throw the beasts over them into the air.',
      a => { const p = a.pos, at = a.target, dx = at.x - p.x, dz = at.z - p.z, side = rot(flat({ x: dx, z: dz }), 90);
        for (let i = 1; i <= 7; i++) { const q = add({ x: p.x + dx * i / 7, z: p.z + dz * i / 7 }, side, i % 2 ? 1.5 : -1.5); fx(a, ['rune', { pos: q, radius: 1.4, color: 0x9fdcff, life: 0.3 + i * 0.12 }]);
          a.after(i * 0.12, api => api.explode({ pos: q, radius: 2, dmg: 18, kb: 6, style: 'steam', color: ICE, els: [A, F], shake: 0.1 })); } }),
    N('monster', 'Sun Lens', [F, A], '百镜', 'Hundred Water Lenses', 14, 40, 'A hundred lenses of water hang in the sky and bend the sunlight down: three times, a needle of burning light falls on every beast near the target.',
      a => { const at = a.target; a.flash(LIGHT, 0.06); fx(a, ['lenses', { pos: at, count: 18, radius: 9, height: 9, duration: 2.2 }]); for (let k = 0; k < 3; k++) a.after(0.5 + k * 0.45, api => api.nearestN(at, 16, 14).forEach(e =>
        api.explode({ pos: { x: e.pos.x, z: e.pos.z }, radius: 1.2, dmg: 22, style: 'ray', color: LIGHT, els: [F] }))); }),
  ],
  'fire+metal': [
    N('mage', 'Piercing Ray', [F, M], '白热针', 'White-Hot Needle Rays', 8, 25, 'Four circles open around you and fire twelve white-hot needles that seek out the nearest beasts.',
      a => { const p = a.pos, t = a.nearestN(p, 24, 6), at = a.target; ring(4).forEach((d, j) => { fx(a, ['muzzle', { pos: add(p, d, 1.4), y: 1.8, dir: { x: d.x, y: 0.2, z: d.z }, color: 0xfff0c0, size: 0.6, life: 0.6 }]); for (let i = 0; i < 3; i++) { const e = t.length ? t[(j * 3 + i) % t.length] : null;
        a.projectile({ from: add(p, d, 1.4), height: 1.8, toward: e ? e.pos : around(at, 2), style: 'ember', color: 0xfff0c0, size: 1.4, speed: 52, dmg: 11, homing: 6, pierce: 1, range: 28, delay: i * 0.1 + j * 0.03, els: [M, F] }); } }); }),
    N('cursed', 'Black Spark', [F, M], '黑闪', 'Black Spark of the Forge', 6, 25, 'You lunge and strike. If the blow lands within a hair of your qi, space warps in a black spark and it hits two and a half times as hard; otherwise it is only a hard blow.',
      a => { const d = a.dir; a.dash({ dir: d, dist: 5, duration: 0.15, dmg: 12, els: [M] });
        a.after(0.17, api => { const spark = Math.random() < 0.5, at = add(api.pos, flat(d), 1.5);
          if (spark) { api.flash(0x200008, 0.12); fx(api, ['spark', { pos: at }]); api.explode({ pos: at, radius: 3, dmg: 95, kb: 12, style: 'small', color: 0xff2040, els: [F, M], shake: 0.6 }); }
          else api.explode({ pos: at, radius: 2, dmg: 38, kb: 6, style: 'fire', els: [F], shake: 0.2 }); }); }),
  ],

  // Triples: two more beside their signature and one library spell of one of their phases.
  'metal+wood+water': [
    N('mage', 'Piercing Ray', [M, W, A], '露珠光', 'Dewdrop Prism Rays', 8, 25, 'A hanging dewdrop splits the light into five rays, gold, green and blue, that pierce straight down your aim.',
      a => fx(a, ['prism', { dir: a.dir }]) || fan(a.dir, 5, 18).forEach((d, i) => a.projectile({ dir: d, style: 'orb', size: 0.6, color: [GOLD, C.wood, C.water][i % 3], speed: 66, dmg: 15, pierce: 99, range: 32, delay: i * 0.04, els: [[M], [W], [A]][i % 3] }))),
    N('guild', 'Requip', [M, A], '换装露钢', 'Requip: Dew-Steel Armour', 12, 35, 'In a flash you change into armour of dew-steel: it wards you for 5s, and ten swords of ice appear around you and fly at the beasts.',
      a => { fx(a, ['requip', { color: ICE }]); a.shield({ amount: 55, duration: 5, el: M }); a.orbiters({ count: 10, radius: 2, style: 'sword', els: [A], mode: 'launch', hold: 0.6, interval: 0.06,
        shot: { style: 'sword', color: ICE, speed: 34, dmg: 16, pierce: 1, freeze: 0.3, range: 24, els: [M, A] } }); }),
  ],
  'metal+wood+fire': [
    N('grimoire', 'Qi-Severing Blade', [M, F], '断法剑页', 'Page of the Qi-Severing Blade', 11, 35, 'A page draws a greatsword that cuts qi itself. It sweeps through a half-circle in front of you, and what it cuts is dazed and set alight.',
      a => { const p = a.pos, d = flat(a.dir); fx(a, ['blade', { dir: d, length: 7, over: 0.4 }]); for (let k = 0; k <= 8; k++) a.after(k * 0.045, api => [2.5, 4.5, 6.5].forEach(r =>
        api.explode({ pos: add(p, rot(d, -90 + k * 22.5), r), radius: 1.5, dmg: 9, stun: 0.3, style: 'small', color: k % 2 ? 0xffa040 : 0xd8d0ff, els: k % 2 ? [F] : [M] }))); }),
    N('rite', 'Blast Mine', [F, W], '三重爆雷', 'Thrice-Strengthened Blast Mines', 12, 35, 'Three rune-mines are laid around the target, each strengthened three times over. For 3s they sting what stands on them; then they go off.',
      a => { const at = a.target; ring(3).forEach((d, i) => a.zone({ pos: add(at, d, 3), radius: 1.6, duration: 3, tick: 0.5, dmg: 4, style: 'array', sides: 3, color: 0xff8040, els: [F], delay: i * 0.1,
        onEnd: (api, p) => api.explode({ pos: p, radius: 3.5, dmg: 55, kb: 8, style: 'fire', els: [F, W], shake: 0.4 }) })); }),
  ],
  'metal+wood+earth': [
    N('guild', 'Heavenly Body', [M, E], '七铁星', 'Seven Iron Stars', 13, 40, 'Seven iron stars fall around the target in the shape of the Dipper, one after another.',
      a => { const at = a.target, d = flat(a.dir), s = rot(d, 90), uv = [[-4, -1], [-2, -1.6], [0, -1], [1.6, 0], [1, 2], [3, 2.6], [4.2, 1]];
        fx(a, ['stars', { points: uv.map(([u, v]) => add(add(at, s, u), d, v)), color: 0xffe8a0 }]); uv.forEach(([u, v], i) =>
        a.strike({ pos: add(add(at, s, u), d, v), delay: 0.4 + i * 0.12, radius: 2.2, dmg: 34, style: 'orbFall', color: GOLD, els: [M, E], shake: 0.15 })); }),
    N('cursed', 'Seven-Three', [W, M], '七三劈', 'Seven-Three Strike', 9, 30, 'You mark the four nearest beasts at the point seven-tenths of the way along them, their weak point, and strike all four there at once, leaving the weak point open for 5s.',
      a => { const t = a.nearestN(a.pos, 16, 4), spots = t.length ? t.map(e => ({ x: e.pos.x, z: e.pos.z })) : [a.target];
        spots.forEach(p => a.explode({ pos: p, radius: 0.8, dmg: 0, style: 'small', color: GOLD, els: [] }));
        a.after(0.45, api => spots.forEach(p => fx(api, ['slashes', { pos: p, radius: 0.6, count: 2, over: 0.04, len: 1.2 }]) || api.explode({ pos: p, radius: 1.4, dmg: 55, stun: 0.8, style: 'small', color: 0xfff0a0, els: [M, W], shake: 0.1, debuff: { kind: 'expose', duration: 5 } }))); }),
  ],
  'metal+water+fire': [
    N('grimoire', 'Seal', [M, F, A], '淬链页', 'Page of the Tempering Chains', 10, 30, 'A page throws three sealing chains of tempered steel at the nearest beasts. Each chain glows red, then is quenched on its victim in a burst of steam, leaving a sealing talisman on its brow: for 5s it cannot spit or cast.',
      a => { const t = a.nearestN(a.pos, 24, 3), at = a.target; for (let i = 0; i < 3; i++) { const q = t.length ? t[i % t.length].pos : around(at, 2);
        fx(a, ['chain', { to: q, life: 0.8 }]); a.projectile({ toward: q, style: 'shard', color: GOLD, size: 1.2, speed: 48, dmg: 14, stun: 0.8, range: 26, delay: i * 0.08, els: [M], debuff: { kind: 'silence', duration: 5 } });
        a.after(0.6 + i * 0.08, api => api.explode({ pos: q, radius: 2.6, dmg: 26, style: 'steam', els: [F, A] })); } }),
    N('cursed', 'Violet Mass', [A, F], '虚紫', 'Violet of Pull and Push', 16, 50, 'A point that pulls, of water, and a point that pushes, of fire, open on either side of you and are forced together into one violet mass, which erases everything along your aim.',
      a => { const p = a.pos, side = rot(flat(a.dir), 90);
        fx(a, ['violet', { pos: p, dir: a.dir, t: 0.6 }]); void side;
        a.after(0.6, api => { api.flash(VIOLET, 0.08); fx(api, ['trench', { from: api.pos, dir: api.dir, length: 40, width: 3, speed: 22, life: 3 }]); api.projectile({ dir: api.dir, style: 'orb', color: VIOLET, size: 3.5, speed: 22, dmg: 100, kb: 6, pierce: 99, range: 40, els: [A, F],
          onEnd: (b, q) => b.explode({ pos: q, radius: 4, dmg: 40, style: 'small', color: VIOLET, els: [A], shake: 0.6 }) }); }); }),
  ],
  'metal+water+earth': [
    N('rite', 'Super-Tier', [M, A], '冰库', 'Rite of the Frozen Vault', 16, 45, 'A rite opens the sky over the target, and nine swords of ice fall at once in a square. Then the whole square freezes solid.',
      a => { const at = a.target; fx(a, ['skyCircle', { pos: at, height: 18, size: 7, color: 0x9ad8ff, school: 'rite', life: 1.3 }]); for (let x = -1; x <= 1; x++) for (let z = -1; z <= 1; z++) a.strike({ pos: { x: at.x + x * 3, z: at.z + z * 3 }, delay: 0.8, radius: 1.7, dmg: 30, style: 'iceSword', color: ICE, els: [M, A], shake: 0.1 });
        a.after(1.05, api => api.explode({ pos: at, radius: 6, dmg: 25, freeze: 2, style: 'frost', els: [A], shake: 0.5 })); }),
    N('cursed', 'Attraction', [A, E], '苍引', 'Point of Blue Pull', 11, 35, 'A point that pulls everything to it opens at the target for 2s. Beasts are dragged into it from six paces, then crushed together.',
      a => fx(a, ['blue', { pos: a.target, duration: 1.8, radius: 6, size: 1 }]) || a.zone({ pos: a.target, radius: 6, duration: 1.8, tick: 0.2, dmg: 4, pull: 10, style: 'whirlpool', color: 0x3a6aff, els: [A], hidden: true,
        onEnd: (api, p) => api.explode({ pos: p, radius: 3, dmg: 60, stun: 0.8, style: 'small', color: 0x5a8aff, els: [A, E], shake: 0.5 }) })),
  ],
  'metal+fire+earth': [
    N('mage', 'Sky Arrows', [F, E], '渣光', 'Slag-Ray Barrage', 8, 25, 'Three circles above your head rain rays of molten slag down on the ground around the target.',
      a => { const p = a.pos, at = a.target, r3 = ring(3); r3.forEach(d => fx(a, ['muzzle', { pos: add(p, d, 1.2), y: 5, dir: { x: at.x - p.x, y: -0.5, z: at.z - p.z }, color: 0xffb070, size: 0.9, life: 1.1 }])); for (let i = 0; i < 12; i++)
        a.projectile({ from: add(p, r3[i % 3], 1.2), height: 5, toward: around(at, 3), style: 'lava', size: 0.55, speed: 50, dmg: 9, range: 34, delay: i * 0.07, explode: { radius: 1.6, dmg: 9, style: 'lava' }, els: [F, E] }); }),
    N('monster', 'Black Lightning', [M, F], '黑雷', 'Black Iron Lightning', 11, 35, 'Black lightning falls on the beast nearest the target and forks from it to five more, stunning each.',
      a => { const at = a.target; a.after(0.25, api => { const hit = new Set(); let from = at;
        for (let i = 0; i < 6; i++) { const e = api.nearestN(from, 9, 6).find(x => !hit.has(x)); if (!e) break; hit.add(e); const q = i ? from : null; from = { x: e.pos.x, z: e.pos.z };
          const p = from; api.after(i * 0.08, b => fx(b, ['blackBolt', { from: q, to: p }]) || b.explode({ pos: p, radius: 1.6, dmg: 36, stun: 0.5, style: 'small', color: 0x8a50ff, els: [M, F] })); }
        if (!hit.size) { fx(api, ['blackBolt', { to: at }]); api.explode({ pos: at, radius: 1.6, dmg: 36, stun: 0.5, style: 'small', color: 0x8a50ff, els: [M, F] }); } }); }),
  ],
  'wood+water+fire': [
    N('monster', 'Poison Breath', [A, F], '麻雾', 'Numbing Mist Breath', 10, 30, 'You breathe out a cone of warm, numbing mist. Every beast it touches is stunned and left weak for 5s, and the mist settles where it ends for 3s.',
      a => { const d = a.dir; fx(a, ['breath', { dir: d, color: 0xb8c8d8, length: 12 }]); a.wave({ dir: d, arc: 70, speed: 18, range: 12, width: 2.2, dmg: 14, stun: 1.2, style: 'wave', color: 0xd8e8ff, els: [A, F], debuff: { kind: 'weaken', duration: 5 } });
        a.zone({ pos: add(a.pos, flat(d), 10), radius: 3.5, duration: 3, tick: 0.4, dmg: 5, slow: 0.6, style: 'steam', els: [A], delay: 0.5 }); }),
    N('guild', 'Script', [W, F, A], '书咒', 'Written Words: Burn, Drown, Grow', 11, 35, 'You write three words in the air and each flies to one of the beasts nearest the target: on the first BURN goes off, on the second DROWN, on the third GROW.',
      a => { const t = a.nearestN(a.target, 14, 3), at = a.target, p = i => (t.length ? { x: t[i % t.length].pos.x, z: t[i % t.length].pos.z } : around(at, 2));
        fx(a, ['word', { pos: p(0), text: 'BURN', color: 0xff8a40, delay: 0.3 }], ['word', { pos: p(1), text: 'DROWN', color: 0x60c0ff, delay: 0.45 }], ['word', { pos: p(2), text: 'GROW', color: 0x70ff90, delay: 0.6 }]);
        a.after(0.3, api => api.explode({ pos: p(0), radius: 2.5, dmg: 40, style: 'fire', els: [F] }));
        a.after(0.45, api => api.zone({ pos: p(1), radius: 2, duration: 2, tick: 0.3, dmg: 8, pull: 2, root: 0.3, style: 'whirlpool', els: [A] }));
        a.after(0.6, api => ring(5).forEach(d => api.line({ from: p(2), dir: d, length: 4, count: 3, interval: 0.04, radius: 1.3, dmg: 12, root: 1.5, style: 'vine', els: [W] }))); }),
  ],
  'wood+water+earth': [
    N('grimoire', 'Creation', [W, A], '芦墙页', 'Page of the Reed Wall', 9, 25, 'A page raises a wall of reeds four lanes wide that marches down your aim, slowing and pushing back everything in front of it.',
      a => { const p = a.pos, d = flat(a.dir), side = rot(d, 90); [-2.4, -0.8, 0.8, 2.4].forEach(k => a.line({ from: add(p, side, k), dir: d, length: 13, count: 8, interval: 0.06, radius: 1.1, dmg: 10, slow: 0.5, kb: 3, style: 'bamboo', els: [W, A] })); }),
    N('mage', 'Whirlwind', [W, A], '卷芦风', 'Reed-Tossing Whirlwind', 12, 35, 'A whirlwind full of reeds and rain rises at the target and follows your aim for 4s, dragging beasts in and tossing them into the air again and again.',
      a => { const z = a.zone({ pos: a.target, radius: 3.5, duration: 4, tick: 0.3, dmg: 7, pull: 2, follow: 'cursor', speed: 7, style: 'leafStorm', color: 0xb0e0c0, els: [W, A], debuff: { kind: 'lift', duration: 0.8, amount: 2.2 } }); fx(a, ['tornado', { anchor: z, duration: 4, radius: 3, color: 0xb0e0c0 }]); }),
  ],
  'wood+fire+earth': [
    N('guild', 'Take-Over', [E, F], '烬牛', 'Cinder Ox Take-Over', 8, 25, 'You take over the soul of an ox of cinders and charge, trampling and dazing what you hit; the ground breaks open in front of you where you stop.',
      a => { const d = a.dir; fx(a, ['soul', { kind: 'ox', color: 0xff8a3a, duration: 0.6 }]); a.dash({ dir: d, dist: 10, duration: 0.3, dmg: 20, stun: 0.6, els: [E] });
        a.after(0.32, api => api.wave({ dir: d, arc: 120, speed: 16, range: 8, dmg: 22, kb: 6, style: 'spikes', color: 0xff8a3a, els: [E, F], shake: 0.5 })); }),
    N('cursed', 'Realm · Flower Garden', [F, W, E], '灰园界', 'Realm of the Ash Garden', 14, 40, 'You seal a garden of ash around you for 5s. It heals you and burns the beasts, and flowers of flame bloom under them and hold them fast.',
      a => { const c = a.pos; fx(a, ['dome', { pos: c, radius: 7, duration: 5, kind: 'garden' }]); realm(a, { radius: 7, duration: 5, tick: 0.5, dmg: 5, healPlayer: 3, sides: 5, color: 0xffa060, els: [F, W] });
        for (let i = 0; i < 8; i++) a.after(0.5 + i * 0.55, api => { const e = nth(api, c, 7, i); if (e) api.explode({ pos: e.pos, radius: 1.8, dmg: 16, root: 0.8, style: 'fire', els: [F, W] }); }); }),
  ],
  'water+fire+earth': [
    N('mage', 'Ward', [E, F], '黑曜障', 'Obsidian Ward', 12, 30, 'A ward of cooling obsidian closes over you for 5s. When it breaks or ends it shatters outward in sixteen glassy shards.',
      a => fx(a, ['hexward', { duration: 5, color: 0x9a7ac0 }]) || a.shield({ amount: 85, duration: 5, el: F, onEnd: api => ring(16).forEach((d, i) => api.projectile({ dir: d, style: 'shard', color: 0x6a5a7a, size: 1.2, speed: 30, dmg: 14, pierce: 1, range: 14, delay: i * 0.01, els: [E, F] })) })),
    N('monster', 'Gravity', [A, E], '沉重', 'Weight of the Sunken Mire', 13, 35, 'For 3s the target weighs a hundred times what it should: beasts there can barely move and are pressed flat again and again, then crushed.',
      a => { const at = a.target; fx(a, ['gravity', { pos: at, radius: 6, duration: 3 }]); a.zone({ pos: at, radius: 6, duration: 3, tick: 0.3, dmg: 5, slow: 0.85, pull: 1.5, style: 'mud', color: 0x5a4a70, els: [A, E], hidden: true });
        for (let i = 1; i <= 2; i++) a.after(i, api => api.explode({ pos: at, radius: 6, dmg: 12, stun: 0.6, style: 'small', color: 0x8a70b0, els: [E] }));
        a.after(3, api => api.explode({ pos: at, radius: 6, dmg: 60, stun: 1, style: 'eruption', color: 0x5a4a70, els: [E, A], shake: 0.6 })); }),
  ],

  // Quads: three more beside their guardians' descent.
  'metal+wood+water+fire': [
    N('guild', 'Slayer', [M, W, A, F], '四兽吼', 'Roar of Four Slayers', 10, 30, 'Four roars, one after another: steel, leaf, tide and flame roll out down your aim, each reacting with the last.',
      a => { const d = a.dir; [M, W, A, F].forEach((el, i) => a.after(i * 0.22, api => fx(api, ['roar', { dir: d, color: C[el], length: 15 }]) || api.wave({ dir: d, arc: 50, speed: 24, range: 15, width: 1.8, dmg: 16, kb: 5, style: el === A ? 'wave' : 'dust', color: C[el], els: [el] }))); }),
    N('mage', 'Mirror Doubles', [M, W, A, F], '镜身', 'Four Mirror Selves', 15, 40, 'Four doubles of you step out of mirrors around you for 5s, one of each phase, and each fires its own phase at the nearest beast.',
      a => { const p = a.pos, look = { metal: ['sword', 34], wood: ['leaf', 22], water: ['droplet', 26], fire: ['fireball', 22] };
        [M, W, A, F].forEach((el, i) => fx(a, ['mirror', { pos: add(p, ring(4)[i], 2.8), color: C[el] }]) || a.summon({ pos: add(p, ring(4)[i], 2.8), style: 'spirit', color: C[el], duration: 5, interval: 0.55, act: (api, s) => { const e = api.nearest(s.pos, 16);
          if (e) api.projectile({ from: s.pos, height: 2.2, toward: e.pos, style: look[el][0], speed: look[el][1], dmg: 10, range: 18, homing: el === W ? 4 : 0, els: [el] }); } })); }),
    N('monster', 'Storm', [W, F, M, A], '四相风暴', 'Four-Phase Storm Dragon', 14, 40, 'A storm dragon of everything you hold coils at the target and follows your aim for 5s, pulling beasts in and striking with each phase in turn.',
      a => { const z = a.zone({ pos: a.target, radius: 4.5, duration: 5, tick: 0.25, dmg: 5, pull: 3, follow: 'cursor', speed: 8, cycle: [W, F, M, A], style: 'whirlpool', color: 0xc8b0ff, els: [W, F, M, A] });
        fx(a, ['dragon', { anchor: z, duration: 5, radius: 4.5, colors: [C.wood, C.fire, GOLD, C.water] }]); }),
  ],
  'metal+wood+water+earth': [
    N('guild', 'Judgement Light', [M, W, A, E], '亲缘光', 'Light That Spares Kin', 18, 50, 'You gather light for a breath, then let it fill everything for twenty paces around you. It strikes every beast in it and passes over you without harm.',
      a => { a.flash(0xffffff, 0.04); fx(a, ['nova', { gather: 1, radius: 20, color: 0xfff0c0 }]); a.after(1, api => { api.flash(0xfff8e0, 0.2); api.nearestN(api.pos, 22, 30).forEach((e, i) =>
        api.explode({ pos: { x: e.pos.x, z: e.pos.z }, radius: 1.6, dmg: 60, style: 'ray', color: LIGHT, els: [[M], [W], [A], [E]][i % 4] })); }); }),
    N('grimoire', 'Seal', [M, W, A, E], '四壁页', 'Page of the Four Walls', 11, 30, 'A page builds four walls around the target, of iron, bamboo, ice and stone, boxing in and crushing what is inside.',
      a => { const at = a.target, r4 = ring(4); [['ironSpike', M], ['bamboo', W], ['spike', A], ['spike', E]].forEach(([st, el], i) => { const t = rot(r4[i], 90);
        a.line({ from: add(add(at, r4[i], 4.5), t, -4.5), dir: t, length: 8, count: 6, interval: 0.04, radius: 1.3, dmg: 16, stun: 0.4, style: st, color: C[el], els: [el] }); });
        a.zone({ pos: at, radius: 4, duration: 2, tick: 0.5, dmg: 6, slow: 0.5, style: 'array', sides: 4, els: [E, M, A, W], delay: 0.3 }); }),
    N('cursed', 'Shadow Beast', [W, E], '影犬', 'Twin Shadow Hounds', 12, 35, 'Two hounds of shadow leap out of your shadow and run down the beasts, leaping from one to the next five times.',
      a => fx(a, ['shadow', { radius: 2.2, life: 0.9 }]) || [-1, 1].forEach((k, i) => a.projectile({ dir: rot(a.dir, k * 25), style: 'hound', color: 0x7a6ad0, size: 1.5, speed: 16, dmg: 22, homing: 6, bounce: 5, range: 40, delay: i * 0.15, els: i ? [E] : [W] }))),
  ],
  'metal+wood+fire+earth': [
    N('cursed', 'Echo Fist', [W, F, E], '回响拳', 'Three Echoing Fists', 9, 30, 'Three short lunges, each ending in a blow of a different phase: wood, fire, earth. A breath after each blow lands, its echo lands again.',
      a => { const d = a.dir; [[W, 'small'], [F, 'fire'], [E, 'eruption']].forEach(([el, st], i) => a.after(i * 0.3, api => { fx(api, ['fist', { dir: d, color: C[el], delay: 0.12 }]); api.dash({ dir: d, dist: 3.5, duration: 0.14, dmg: 8, els: [el] });
        api.after(0.15, b => { const at = add(b.pos, flat(d), 1.5), o = { pos: at, radius: 2.4 + i * 0.5, dmg: 16 + i * 6, kb: 3 + i * 2, style: st, color: C[el], els: [el], shake: 0.2 + i * 0.1 };
          b.explode(o); b.after(0.3, c => c.explode({ ...o, kb: 0, style: 'small' })); }); })); }),
    N('grimoire', 'Creation', [M, W, F, E], '铁木军', 'Page of the Iron-Wood Host', 16, 45, 'A page grows a host of three around the target for 6s: a burning tree that throws fire, a living tree that throws leaves, and an iron-barked one that stamps out spikes.',
      a => { const at = a.target, [r1, r2, r3] = ring(3); fx(a, ['page', { to: add(at, r1, 4) }], ['page', { to: add(at, r2, 4), delay: 0.45 }], ['page', { to: add(at, r3, 4), delay: 0.55 }]);
        a.summon({ pos: add(at, r1, 4), style: 'burningTree', scale: 0.8, duration: 6, interval: 0.7, act: (api, s) => { const e = api.nearest(s.pos, 12);
          if (e) api.projectile({ from: s.pos, height: 2.5, toward: e.pos, style: 'fireball', size: 0.6, speed: 22, dmg: 9, explode: { radius: 1.4, dmg: 6 }, range: 14, els: [F] }); } });
        a.summon({ pos: add(at, r2, 4), style: 'tree', scale: 0.8, duration: 6, interval: 0.5, act: (api, s) => { const e = api.nearest(s.pos, 12);
          if (e) api.projectile({ from: s.pos, height: 2.5, toward: e.pos, style: 'leaf', speed: 22, dmg: 8, homing: 5, heal: 0.15, range: 14, els: [W] }); } });
        a.summon({ pos: add(at, r3, 4), style: 'tree', scale: 0.9, duration: 6, interval: 1.4, act: (api, s) => api.wave({ from: s.pos, arc: 360, speed: 12, range: 5.5, dmg: 14, stun: 0.4, style: 'spikes', color: GOLD, els: [M, E] }) }); }),
    N('monster', 'Shadow Step', [M, W], '影步', 'Shadow Step Assassin', 12, 35, 'You sink into your shadow and step out of the shadows of the five nearest beasts, one after another, cutting each as you pass.',
      a => { const t = a.nearestN(a.pos, 20, 5), at = a.target;
        if (!t.length) { a.blink({ to: at, els: [M] }); return; }
        t.forEach((e, i) => a.after(i * 0.22, api => { const p = { x: e.pos.x, z: e.pos.z }; fx(api, ['shadow', { pos: p, radius: 1.3, life: 0.5 }], ['slashes', { pos: p, radius: 0.8, count: 3, over: 0.06 }]); api.blink({ to: { x: p.x + 1.2, z: p.z }, els: [M], invuln: 0.5 });
          api.explode({ pos: p, radius: 1.8, dmg: 34, stun: 0.5, style: 'small', color: 0x9080b0, els: [M, W] }); })); }),
  ],
  'metal+water+fire+earth': [
    N('mage', 'Piercing Ray', [M, A, F, E], '四光矛', 'Four Lances of Light', 9, 30, 'Four great lances, of steel, ice, flame and stone, fly one behind another down your aim and pierce everything, each reacting with the last.',
      a => fx(a, ...[GOLD, ICE, C.fire, SAND].map((c, i) => ['muzzle', { pos: add(a.pos, flat(a.dir), 0.8 + i * 0.5), dir: a.dir, color: c, size: 0.6 + i * 0.15, life: 0.6 + i * 0.12 }])) || [['sword', M, GOLD], ['shard', A, ICE], ['fireball', F, C.fire], ['rock', E, SAND]].forEach(([st, el, col], i) =>
        a.projectile({ dir: a.dir, style: st, color: col, size: 1.6, speed: 48, dmg: 22, pierce: 99, kb: 2, range: 34, delay: i * 0.12, els: [el] }))),
    N('cursed', 'Realm · Court', [M, E], '审判界', 'Realm of the Iron Court', 16, 45, 'You seal a court around you for 4s. Its rule is the trial: beasts inside are slowed while the toughest of them is judged, and at the end it is sentenced to a blow it cannot survive lightly.',
      a => { const c = a.pos; fx(a, ['dome', { pos: c, radius: 7.5, duration: 4, kind: 'court' }]); realm(a, { radius: 7.5, duration: 4, tick: 0.5, dmg: 3, slow: 0.5, sides: 4, color: 0xffe080, els: [M] });
        a.after(4, api => { const e = toughest(api, c, 7.5), p = e ? { x: e.pos.x, z: e.pos.z } : c; api.flash(0xffe080, 0.08);
          api.explode({ pos: p, radius: 1.6, dmg: 160, stun: 3, style: 'ray', color: 0xffe080, els: [M, E], shake: 0.6 }); }); }),
    N('grimoire', 'Creation', [E, M], '攻城页', 'Page of the Siege Ballista', 11, 35, 'A page builds a ballista at your side. It looses five huge bolts of iron-shod stone straight down your aim, punching through everything and dazing it.',
      a => { const p = a.pos, side = rot(flat(a.dir), 90); fx(a, ['ballista', { side: -1.2, life: 1.5 }]); for (let i = 0; i < 5; i++)
        a.projectile({ from: add(p, side, 1.2), height: 1.6, dir: a.dir, style: 'rock', size: 1.6, speed: 40, dmg: 26, pierce: 99, kb: 10, stun: 0.6, range: 30, delay: 0.2 + i * 0.22, els: [E, M] }); }),
  ],
  'wood+water+fire+earth': [
    N('monster', 'Swallowing', [E, A, W], '地噬', 'Gaping Earth', 13, 35, 'The earth opens like a mouth at the target, drags beasts in with roots and water for 3s and feeds you. Then its jaws of stone snap shut.',
      a => fx(a, ['maw', { pos: a.target, radius: 6, duration: 3 }]) || a.zone({ pos: a.target, radius: 6, duration: 3, tick: 0.4, dmg: 5, pull: 5, root: 0.15, healPlayer: 3, style: 'mud', els: [E, A],
        onEnd: (api, p) => { ring(2).forEach(d => api.line({ from: add(p, d, 6.5), dir: { x: -d.x, z: -d.z }, length: 6, count: 5, interval: 0.03, radius: 1.6, dmg: 30, stun: 1, style: 'spike', els: [E] }));
          api.after(0.2, b => b.explode({ pos: p, radius: 3.5, dmg: 40, style: 'eruption', els: [E, W], shake: 0.7 })); } })),
    N('grimoire', 'Creation', [W, F, E, A], '四季页', 'Page of the Turning Seasons', 16, 45, 'A page grows a tree at the target that turns through the seasons in 8s: spring leaves that heal you, summer fire, autumn falling stones and winter frost.',
      a => fx(a, ['page', { to: a.target }]) || a.summon({ pos: a.target, style: 'tree', scale: 1.2, duration: 8, interval: 0.5, act: (api, s) => { s.k = (s.k || 0) + 1;
        const season = Math.floor((s.k - 1) / 4) % 4, e = api.nearest(s.pos, 13), to = e ? e.pos : around(s.pos, 6);
        if (season === 0) api.projectile({ from: s.pos, height: 3, toward: to, style: 'leaf', speed: 22, dmg: 9, homing: 5, heal: 0.25, range: 15, els: [W] });
        else if (season === 1) api.projectile({ from: s.pos, height: 3, toward: to, style: 'fireball', size: 0.8, speed: 22, dmg: 10, explode: { radius: 1.8, dmg: 8 }, range: 15, els: [F] });
        else if (season === 2) api.strike({ pos: to, delay: 0.4, radius: 1.8, dmg: 22, style: 'pillar', color: SAND, els: [E] });
        else api.explode({ pos: to, radius: 2.2, dmg: 14, freeze: 0.8, style: 'frost', els: [A] }); } })),
    N('guild', 'Heavenly Body', [F, E], '彗身', 'Comet Body', 10, 35, 'Your body becomes a comet: you streak fourteen paces down your aim, scorching a trail of lava, and land in a blast.',
      a => { const d = a.dir; fx(a, ['comet', { duration: 0.35 }]); a.dash({ dir: d, dist: 14, duration: 0.35, dmg: 24, els: [F], trail: { radius: 1.5, duration: 2.5, tick: 0.35, dmg: 5, style: 'lava', els: [F, E] } });
        a.after(0.37, api => api.explode({ pos: add(api.pos, flat(d), 1), radius: 4.5, dmg: 55, kb: 9, style: 'eruption', els: [E, F], shake: 0.7 })); }),
  ],

  // The five-phase root: five spells of its own, one from each school but the tiered rites.
  'metal+wood+water+fire+earth': [
    N('mage', 'Sky Arrows', [...CYCLE], '千光矢', 'Rain of a Thousand Light Arrows', 15, 45, 'Arrows of light in all five colours fall from the sky over the target for 2s, forty of them, each bursting where it lands.',
      a => { const at = a.target; fx(a, ['skyCircle', { pos: at, height: 30, size: 11, color: 0xfff0d0, life: 2.6 }]); for (let i = 0; i < 40; i++) { const el = CYCLE[i % 5];
        sky(a, around(at, 7), { style: 'orb', size: 0.45, color: C[el], speed: 60, dmg: 0, delay: 0.3 + i * 0.05, els: [], onEnd: (api, p) => api.explode({ pos: p, radius: 1.6, dmg: 14, style: 'small', color: C[el], els: [el] }) }, 30); } }),
    N('grimoire', 'Creation', [...CYCLE], '五兵页', 'Page of the Five Weapons', 10, 35, 'A page makes five weapons, a sword, a leaf-blade, a water-blade, a flame-spear and a stone hammer, that fly at the beasts one after another.',
      a => { const t = a.nearestN(a.pos, 24, 5), at = a.target; [['sword', M, 1.4], ['leafBlade', W, 1.4], ['droplet', A, 1.6], ['fireball', F, 1.2], ['rock', E, 1.4]].forEach(([st, el, sz], i) => {
        a.projectile({ toward: t.length ? t[i % t.length].pos : around(at, 2), style: st, size: sz, speed: 32, dmg: 24, homing: 3, pierce: 1, range: 26, delay: i * 0.12, explode: { radius: 2, dmg: 12, style: 'element' }, els: [el] }); }); }),
    N('monster', 'Disintegration', [...CYCLE], '五行分解', 'Five-Phase Disintegration', 15, 45, 'A sphere of light in five colours closes over the target and pulls everything in for 2s; then it unmakes what it holds in one shaft of white.',
      a => { const at = a.target; fx(a, ['orb', { pos: at, radius: 6, duration: 2, colors: CYCLE.map(e => C[e]) }]); a.zone({ pos: at, radius: 6, duration: 2, tick: 0.25, dmg: 5, pull: 3, cycle: CYCLE, style: 'array', sides: 5, color: 0xffffff, els: [...CYCLE], hidden: true });
        a.after(2, api => { api.explode({ pos: at, radius: 6, dmg: 110, style: 'ray', color: 0xffffff, els: [], shake: 0.8 }); api.explode({ pos: at, radius: 6, dmg: 0, style: 'chaos', colors: CYCLE, els: [] }); }); }),
    N('guild', 'Star Key', [...CYCLE], '五星门', 'Five Star Gates', 18, 50, 'Five star-gates open around the target and a spirit of each phase steps out for 6s, each with its own blow: a falling sword, binding vines, frost, fire and a ring of spikes.',
      a => { const at = a.target, r5 = ring(5), blow = {
        metal: (api, p) => api.strike({ pos: p, delay: 0.3, radius: 1.8, dmg: 26, style: 'sword', els: [M] }),
        wood: (api, p) => api.line({ from: p, dir: { x: 1, z: 0 }, length: 1, count: 1, interval: 0, radius: 2, dmg: 12, root: 1.5, style: 'vine', els: [W] }),
        water: (api, p) => api.explode({ pos: p, radius: 2.2, dmg: 16, freeze: 0.8, style: 'frost', els: [A] }),
        fire: (api, p) => api.explode({ pos: p, radius: 2.2, dmg: 22, style: 'fire', els: [F] }),
        earth: (api, p, s) => api.wave({ from: s.pos, arc: 360, speed: 12, range: 5, dmg: 16, stun: 0.5, style: 'spikes', els: [E] }) };
        CYCLE.forEach((el, i) => fx(a, ['gate', { pos: add(at, r5[i], 5), color: C[el] }]) || a.summon({ pos: add(at, r5[i], 5), style: 'spirit', color: C[el], duration: 6, interval: 0.9, act: (api, s) => { const e = api.nearest(s.pos, 12);
          if (e || el === E) blow[el](api, e ? { x: e.pos.x, z: e.pos.z } : s.pos, s); } })); }),
    N('cursed', 'Realm · Boundless Void', [...CYCLE], '无量空界', 'Realm of the Boundless Void', 18, 50, 'You seal a realm around you for 4s that pours endless knowledge into every beast inside: they stand stunned, unable to act, while the five phases strike them in turn, until the realm bursts.',
      a => { const c = a.pos; fx(a, ['dome', { pos: c, radius: 9, duration: 4, kind: 'void' }]); realm(a, { radius: 9, duration: 4, tick: 0.4, dmg: 4, stun: 0.6, cycle: CYCLE, sides: 5, color: 0xe0f0ff, els: [...CYCLE] });
        for (let i = 1; i <= 3; i++) a.after(i, api => api.nearestN(c, 9, 12).forEach(e => api.explode({ pos: { x: e.pos.x, z: e.pos.z }, radius: 1.2, dmg: 18, style: 'ray', color: 0xe0f0ff, els: [CYCLE[i]] })));
        a.after(4, api => api.explode({ pos: c, radius: 9, dmg: 60, style: 'chaos', colors: CYCLE, els: [], shake: 0.6 })); }),
  ],
};

// --- composing a book ---------------------------------------------------------------------------------------------
// Every book is four spells (five for the five phases), and no spell is in two books:
//   - a heavenly root keeps two of its phase's library spells; the other two go to triples that hold that phase;
//   - a dual root keeps both spells of its pair;
//   - a triple keeps its signature and one library spell of one of its phases;
//   - a quad keeps its guardians' descent;
// and each fills the rest of its book from NEW.
// Variant roots: a book of five of their own, each from a different school.
const VI = 'ice', VW = 'wind', VT = 'thunder', FROST = 0xd8f0ff, GALE = 0xc4f2dc, BOLTC = 0xc8b8ff;
const VARIANT = {
  ice: [
    N('cursed', 'Frost Breath', [VI], '霜息', 'Breath of the Frozen Calm', 8, 25, 'You breathe out the cold that lives in you: a white cone twelve paces long that freezes every beast it touches, leaves them numb and weak for 5s after, and leaves frost on the ground.',
      a => { fx(a, ['frostbreath', { dir: a.dir, length: 12 }]); a.wave({ dir: a.dir, arc: 50, speed: 16, range: 12, dmg: 20, freeze: 1.5, style: 'wave', color: FROST, els: [VI], debuff: { kind: 'weaken', duration: 5 } }); }),
    N('guild', 'Moulding', [VI], '千枪冰塑', 'Moulded Thousand Lances', 10, 30, 'Mould ten lances of ice in a ring around you. They hang a breath, then fly one after another at the nearest beasts and burst into crystal.',
      a => a.orbiters({ count: 10, radius: 1.9, style: 'icicle', mode: 'launch', hold: 0.6, interval: 0.07, els: [VI],
        shot: { style: 'icicle', color: FROST, speed: 42, dmg: 14, pierce: 1, slow: 0.3, range: 26, explode: { radius: 1.2, dmg: 5, style: 'shatter' }, els: [VI] } })),
    N('grimoire', 'Seal', [VI], '冰棺页', 'Page of the Ice Coffin', 12, 35, 'A page flies to the target and the three beasts nearest it are sealed in coffins of ice for 3s. When the coffins burst, the ice cuts them.',
      a => { const t = a.nearestN(a.target, 10, 3), spots = t.length ? t.map(e => ({ x: e.pos.x, z: e.pos.z })) : [a.target]; fx(a, ['page', { to: a.target, delay: 0.3 }]);
        spots.forEach(p => a.after(0.3, api => { fx(api, ['iceblock', { pos: p, duration: 3 }]); api.explode({ pos: p, radius: 1.6, dmg: 12, freeze: 2.2, style: 'quiet', els: [VI] });
          api.after(3, b => b.explode({ pos: p, radius: 2.4, dmg: 45, style: 'shatter', els: [VI] })); })); }),
    N('monster', 'Glacier Fang', [VI], '冰川獠牙', 'Glacier Fang', 9, 30, 'A fang of glacier ice taller than a hall bursts up under the toughest beast near the target, throwing everything round it into the air.',
      a => { const e = toughest(a, a.target, 8), p = e ? { x: e.pos.x, z: e.pos.z } : a.target; a.after(0.2, api => { fx(api, ['spire', { pos: p, size: 7 }]); api.explode({ pos: p, radius: 3.2, dmg: 70, kb: 6, freeze: 1, style: 'shatter', els: [VI], noCrater: true }); }); }),
    N('rite', 'Time Halt', [VI], '冻时', 'Rite of the Frozen Hour', 18, 50, 'An eighth-tier rite: the cold is so deep that the hour itself stops. Every beast within fourteen paces is frozen where it stands for 3s under falling snow, and then the ice in them breaks all at once.',
      a => { const c = a.pos; a.flash(0xe8f6ff, 0.12); fx(a, ['snow', { pos: c, radius: 14, duration: 3 }]); a.explode({ pos: c, radius: 14, dmg: 10, freeze: 3, style: 'frost', els: [VI], noCrater: true });
        a.after(3, api => { for (const e of api.nearestN(c, 15, 10)) api.explode({ pos: { x: e.pos.x, z: e.pos.z }, radius: 1.6, dmg: 42, style: 'shatter', els: [VI] }); api.shake(0.3); }); }),
  ],
  wind: [
    N('guild', 'Slayer', [VW], '天灭吼', "Sky Slayer's Roar", 9, 25, 'You draw the wind into your lungs and roar it out: a gale sixteen paces long that hurls beasts away with grit in their eyes, blind for 4s. The air you breathed in heals you.',
      a => { const d = a.dir; a.heal(12); fx(a, ['roar', { dir: d, color: GALE, length: 16 }], ['gust', { dir: d, length: 16, width: 6 }]); a.wave({ dir: d, arc: 40, speed: 24, range: 16, dmg: 24, kb: 14, style: 'dust', color: GALE, els: [VW], debuff: { kind: 'blind', duration: 4 } }); }),
    N('grimoire', 'Wind Spirit', [VW], '风灵页', 'Page of the Spirit Storm', 14, 35, 'A page tears loose and becomes a wind spirit that stays beside you for 7s, throwing crescents of cut air at the nearest beast.',
      a => { const p = add(a.pos, rot(flat(a.dir), 70), 3); fx(a, ['page', { to: p, delay: 0.3 }]);
        a.summon({ pos: p, style: 'spirit', color: GALE, duration: 7, interval: 0.45, act: (api, s) => { const e = api.nearest(s.pos, 18); if (e) api.projectile({ from: s.pos, height: 2.2, toward: e.pos, style: 'windBlade', color: GALE, speed: 34, dmg: 10, pierce: 2, kb: 2, range: 20, els: [VW] }); } }); }),
    N('monster', 'Vacuum Blades', [VW], '真空刃', 'Vacuum Blades', 8, 25, 'The air round you is cut away all at once: twelve blades of vacuum fly outward in a ring through everything for sixteen paces, and the air rushing back in throws what they cut.',
      a => { const p = a.pos; ring(12).forEach((d, i) => a.projectile({ from: p, dir: { x: d.x, y: 0, z: d.z }, style: 'windBlade', color: GALE, size: 1.3, speed: 30, dmg: 16, pierce: 99, kb: 4, range: 16, delay: i * 0.015, els: [VW] }));
        a.explode({ pos: p, radius: 3, dmg: 6, kb: 8, style: 'gust', els: [VW] }); }),
    N('rite', 'Cyclone Wall', [VW], '旋风壁', 'Rite of the Cyclone Wall', 15, 40, 'Six whirlwinds stand round you for 6s, circling. They turn aside blows (a shield of wind) and hurl away and cut every beast that comes near.',
      a => { fx(a, ['cyclones', { duration: 6, radius: 4.5, count: 6 }]); a.shield({ amount: 45, duration: 6, el: VW });
        for (let i = 0; i < 20; i++) a.after(0.3 + i * 0.3, api => api.explode({ pos: api.pos, radius: 5.5, dmg: 6, kb: 6, style: 'quiet', els: [VW] })); }),
    N('mage', 'Weather', [VW], '千风', 'Thousand Winds', 16, 45, 'You turn the weather over the target: three whirlwinds touch down and wander under your aim for 5s, dragging beasts in and tearing the grass up.',
      a => { const at = a.target; ring(3).forEach((d, i) => { const z = a.zone({ pos: add(at, d, 3.5), radius: 3, duration: 5, tick: 0.3, dmg: 6, pull: 1.6, follow: 'cursor', speed: 5 + i, style: 'leafStorm', hidden: true, els: [VW] }); fx(a, ['tornado', { anchor: z, duration: 5, radius: 2.4 }]); }); }),
  ],
  thunder: [
    N('guild', 'Slayer', [VT], '雷灭吼', "Thunder Slayer's Roar", 9, 25, 'You roar out a storm: lightning runs ahead of your voice for sixteen paces, stunning every beast in it; when they come to, they turn and run for 4s.',
      a => { const p = a.pos, d = flat(a.dir); fx(a, ['roar', { dir: a.dir, color: BOLTC, length: 16 }]);
        for (let i = 0; i < 5; i++) a.after(i * 0.05, api => fx(api, ['lightning', { from: add(p, rot(d, (Math.random() - 0.5) * 30), 1), to: add(p, rot(d, (Math.random() - 0.5) * 30), 6 + i * 2.2), small: true }]));
        a.wave({ dir: a.dir, arc: 45, speed: 26, range: 16, dmg: 26, stun: 0.8, style: 'dust', color: BOLTC, els: [VT], debuff: { kind: 'fear', duration: 4 } }); }),
    N('grimoire', 'Thunder Gauntlets', [VT], '雷拳页', 'Page of the Thunder Gauntlets', 13, 35, 'A page wraps your hands in lightning for 6s. Twice a second a bolt leaps from your hand to the nearest beast within nine paces.',
      a => { fx(a, ['page', { to: a.pos, delay: 0.2 }]);
        for (let i = 0; i < 12; i++) a.after(0.3 + i * 0.5, api => { const e = api.nearest(api.pos, 9); if (!e) return; fx(api, ['lightning', { from: api.pos, to: { x: e.pos.x, y: e.pos.y + 1, z: e.pos.z, abs: true } }]); api.explode({ pos: { x: e.pos.x, z: e.pos.z }, radius: 1.4, dmg: 18, stun: 0.3, style: 'quiet', els: [VT] }); }); }),
    N('rite', 'Summoning', [VT], '雷龙召', 'Rite of the Thunder Dragon', 18, 50, 'A ninth-tier rite calls a dragon of lightning out of the clouds. For 5s it coils over your aim, and bolts fall from it onto the beasts beneath.',
      a => { const z = a.zone({ pos: a.target, radius: 4.5, duration: 5, tick: 0.3, dmg: 6, stun: 0.15, follow: 'cursor', speed: 8, style: 'array', hidden: true, els: [VT] }) || { pos: a.target };
        fx(a, ['dragon', { anchor: z, duration: 5, radius: 4.5, colors: [0xffffff, BOLTC, 0x8a70ff] }]);
        for (let i = 0; i < 11; i++) a.after(0.5 + i * 0.4, api => { const e = api.nearest(z.pos, 6); api.explode({ pos: e ? { x: e.pos.x, z: e.pos.z } : around(z.pos, 3), radius: 2.2, dmg: 28, stun: 0.5, style: 'thunder', els: [VT] }); }); }),
    N('monster', 'Storm', [VT], '万雷枪', 'Storm of Spears', 14, 40, 'A storm masses over the target and throws spears of lightning down into it for 3s, a dozen of them, wherever a beast is standing.',
      a => { const at = a.target; fx(a, ['stormcloud', { pos: at, radius: 9, height: 20, duration: 3.6 }]);
        for (let i = 0; i < 12; i++) a.after(0.6 + i * 0.24, api => { const e = nth(api, at, 9, i); api.explode({ pos: e ? { x: e.pos.x, z: e.pos.z } : around(at, 7), radius: 2, dmg: 30, stun: 0.5, style: 'thunder', els: [VT] }); }); }),
    N('cursed', 'Charge', [VT], '蓄放', 'Charge and Discharge', 11, 35, 'You let cursed lightning seep out over fourteen paces: every beast in it is Charged and stunned. A breath later you discharge it all at once, a bolt from you to each of them.',
      a => { const c = a.pos; a.explode({ pos: c, radius: 14, dmg: 4, stun: 1.2, style: 'quiet', els: [VT] }); for (const d of ring(10)) fx(a, ['lightning', { from: c, to: add(c, rot(d, Math.random() * 30), 6 + Math.random() * 8), small: true }]);
        a.after(1.1, api => { for (const e of api.nearestN(api.pos, 15, 10)) { fx(api, ['lightning', { from: api.pos, to: { x: e.pos.x, y: e.pos.y + 1, z: e.pos.z, abs: true } }]); api.explode({ pos: { x: e.pos.x, z: e.pos.z }, radius: 1.2, dmg: 40, stun: 0.4, style: 'quiet', els: [VT], react: false }); } api.shake(0.4); }); }),
  ],
};

const KEEP_PHASE = { metal: [2, 3], wood: [1, 2], water: [2, 3], fire: [2, 3], earth: [1, 2] };
const TRIPLE_PHASE = { // the library spell each triple takes: [phase, index]
  'metal+wood+water': ['metal', 0], 'metal+water+fire': ['metal', 1], 'metal+wood+earth': ['wood', 0], 'wood+fire+earth': ['wood', 3],
  'metal+water+earth': ['water', 0], 'wood+water+earth': ['water', 1], 'metal+wood+fire': ['fire', 0], 'wood+water+fire': ['fire', 1],
  'metal+fire+earth': ['earth', 3], 'water+fire+earth': ['earth', 0],
};
const byKey = o => Object.fromEntries(Object.entries(o).map(([k, v]) => [rootKey(k.split('+')), v]));
const NEW_BY_KEY = byKey(NEW), TRIPLE_PHASE_BY_KEY = byKey(TRIPLE_PHASE);
const lib = (s, els) => ({ ...s, els, school: SCHOOL_OF[s.name][0], form: SCHOOL_OF[s.name][1] });

export function spellbookFor(roots) {
  const n = roots.length, key = rootKey(roots), own = NEW_BY_KEY[key];
  let book;
  if (n === 1 && VARIANT[roots[0]]) book = VARIANT[roots[0]];
  else if (n === 1) book = [...KEEP_PHASE[roots[0]].map(i => lib(PHASE[roots[0]][i], roots)), ...own];
  else if (n === 2) book = [...PAIR[key].map(s => lib(s, roots)), ...own];
  else if (n === 3) { const [el, i] = TRIPLE_PHASE_BY_KEY[key]; book = [lib(TRIPLE[key], roots), lib(PHASE[el][i], [el]), ...own]; }
  else if (n === 4) book = [{ ...quadSignature(roots), els: roots, school: 'rite', form: 'Summoning' }, ...own];
  else book = own;
  return book.map((s, i) => ({ ...s, els: [...new Set(s.els)], i, key: SPELL_KEYS[i], input: SPELL_INPUTS[i], slot: `spell${i}` }));
}
export const SPELL_COUNTS = { phase: Object.values(PHASE).flat().length, pair: Object.values(PAIR).flat().length, triple: Object.keys(TRIPLE).length,
  new: Object.values(NEW).flat().length, variant: Object.values(VARIANT).flat().length };
