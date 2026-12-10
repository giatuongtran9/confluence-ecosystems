// Technique kits: left click (primary), right click (secondary) and Q (ultimate) for each of the 31 spirit roots.
// Single and dual roots are hand-built. Triple, quad and five-phase kits are composed from their phases, so each
// combination fires its own bolts and reacts in its own order. Kits only describe intent through `api`
// (see combat.js), which keeps this file free of Three.js and testable in Node.
import { ELEMENTS, CYCLE, reactionOf, reactionOrder, sortRoots } from './elements.js';
import { rootKey, isHarmonious, pairRelation } from './roots.js';

// --- small vector helpers on {x, z} -------------------------------------------------------------------------------
// Rotates the horizontal part of a direction; a 3D aim keeps its pitch (y).
export const rot = (d, deg) => { const a = deg * Math.PI / 180, c = Math.cos(a), s = Math.sin(a); return { x: d.x * c - d.z * s, z: d.x * s + d.z * c, y: d.y }; };
const add = (p, d, k = 1) => ({ x: p.x + d.x * k, z: p.z + d.z * k });
const fan = (dir, count, spread) => Array.from({ length: count }, (_, i) => rot(dir, count === 1 ? 0 : -spread / 2 + spread * i / (count - 1)));
const ring = count => Array.from({ length: count }, (_, i) => ({ x: Math.cos(i / count * Math.PI * 2), z: Math.sin(i / count * Math.PI * 2) }));
const around = (c, r) => { const a = Math.random() * Math.PI * 2, d = Math.sqrt(Math.random()) * r; return { x: c.x + Math.cos(a) * d, z: c.z + Math.sin(a) * d }; };
const name = e => ELEMENTS[e].name;

// The signature bolt of each phase, used by composed kits and by single-root reactions.
export const BOLT = {
  metal: d => ({ style: 'sword',    speed: 34, dmg: d * 1.1, pierce: 1, range: 22 }),
  wood:  d => ({ style: 'leaf',     speed: 22, dmg: d * 0.9, homing: 4, heal: 0.12, range: 20 }),
  water: d => ({ style: 'droplet',  speed: 26, dmg: d, bounce: 1, range: 20 }),
  fire:  d => ({ style: 'fireball', speed: 22, dmg: d * 0.8, explode: { radius: 1.9, dmg: d * 0.55 }, range: 20 }),
  earth: d => ({ style: 'rock',     speed: 19, dmg: d * 1.3, kb: 5, range: 18 }),
};
const bolt = (el, d, extra = {}) => ({ ...BOLT[el](d), els: [el], ...extra });

// --- Heavenly roots (one phase) ---------------------------------------------------------------------------------
const SINGLE = {
  metal: {
    title: 'Sword Immortal', motto: 'One sword, ten thousand edges.',
    primary: { name: 'Flying Sword', cd: 0.32, desc: 'Loose a flying sword that pierces two foes.',
      cast: a => a.projectile({ dir: a.dir, style: 'sword', speed: 36, dmg: 14, pierce: 2, range: 24, els: ['metal'] }) },
    secondary: { name: 'Sword Fan', cd: 4, qi: 20, desc: 'Seven swords fan out and cut through everything in their path.',
      cast: a => fan(a.dir, 7, 54).forEach((d, i) => a.projectile({ dir: d, style: 'sword', size: 1.2, speed: 30, dmg: 18, pierce: 99, range: 18, kb: 2, els: ['metal'], delay: Math.abs(i - 3) * 0.03 })) },
    ultimate: { name: 'Myriad Swords Formation', cd: 14, qi: 50, desc: 'Twelve swords gather around you, then hunt down the nearest enemies one after another.',
      cast: a => a.orbiters({ count: 12, radius: 2.4, style: 'sword', els: ['metal'], mode: 'launch', hold: 0.8, interval: 0.07,
        shot: { style: 'sword', size: 1.4, speed: 40, dmg: 42, pierce: 3, range: 30, els: ['metal'] } }) },
  },
  wood: {
    title: 'Verdant Sage', motto: 'The forest is patient. The forest endures.',
    primary: { name: 'Spirit Leaves', cd: 0.36, desc: 'Two seeking leaves. Each hit heals you a little.',
      cast: a => fan(a.dir, 2, 16).forEach(d => a.projectile({ dir: d, style: 'leaf', speed: 22, dmg: 9, homing: 5, heal: 0.18, range: 22, els: ['wood'] })) },
    secondary: { name: 'Entangling Vines', cd: 5, qi: 20, desc: 'Vines burst from the ground in a line, rooting everything they catch.',
      cast: a => a.line({ dir: a.dir, length: 15, count: 9, interval: 0.045, radius: 1.7, dmg: 16, root: 2, style: 'vine', els: ['wood'] }) },
    ultimate: { name: 'Spirit Tree Sanctuary', cd: 16, qi: 50, desc: 'Raise a spirit tree for 8s. It heals you while you stand near it and lashes nearby enemies with thorns.',
      cast: a => {
        const at = a.target;
        a.zone({ pos: at, radius: 6, duration: 8, tick: 0.5, dmg: 0, healPlayer: 4, style: 'grove', els: [] });
        a.summon({ pos: at, style: 'tree', duration: 8, interval: 0.45, act: (api, s) => {
          for (const e of api.nearestN(s.pos, 10, 3)) api.projectile({ from: s.pos, height: 2.5, toward: e.pos, style: 'thorn', speed: 30, dmg: 20, homing: 8, root: 0.8, range: 14, els: ['wood'] });
        } });
      } },
  },
  water: {
    title: 'Tide Sovereign', motto: 'Water yields, and water wears down mountains.',
    primary: { name: 'Water Bolt', cd: 0.34, desc: 'A bolt of water that bounces between two more enemies.',
      cast: a => a.projectile({ dir: a.dir, style: 'droplet', speed: 27, dmg: 12, bounce: 2, range: 22, els: ['water'] }) },
    secondary: { name: 'Tidal Wave', cd: 5, qi: 20, desc: 'A wide wave that pushes enemies far back and chills them.',
      cast: a => a.wave({ dir: a.dir, arc: 75, speed: 17, range: 14, dmg: 20, kb: 9, style: 'wave', els: ['water'] }) },
    ultimate: { name: 'Abyssal Whirlpool', cd: 16, qi: 50, desc: 'A whirlpool drags enemies in for 4s, then freezes everything inside.',
      cast: a => {
        const at = a.target;
        a.zone({ pos: at, radius: 7, duration: 4, tick: 0.25, dmg: 5, pull: 8, style: 'whirlpool', els: ['water'],
          onEnd: api => api.explode({ pos: at, radius: 7.5, dmg: 60, freeze: 2.2, style: 'frost', els: ['water'], shake: 0.6 }) });
      } },
  },
  fire: {
    title: 'Vermilion Flame', motto: 'Burn bright. Burn everything.',
    primary: { name: 'Fireball', cd: 0.4, desc: 'A fireball that explodes on impact and sets enemies burning.',
      cast: a => a.projectile({ dir: a.dir, style: 'fireball', speed: 23, dmg: 12, range: 22, explode: { radius: 2.3, dmg: 10 }, els: ['fire'] }) },
    secondary: { name: 'Phoenix Dash', cd: 5, qi: 20, desc: 'Dash through enemies, scorching them and leaving a trail of fire.',
      cast: a => a.dash({ dir: a.dir, dist: 9, duration: 0.22, dmg: 26, els: ['fire'], style: 'flame',
        trail: { radius: 1.6, duration: 3, tick: 0.3, dmg: 5, style: 'fire', els: ['fire'] } }) },
    ultimate: { name: 'Sun-Scorching Meteor', cd: 15, qi: 50, desc: 'Call down a meteor. Its impact scatters embers and leaves the ground burning.',
      cast: a => {
        const at = a.target;
        a.strike({ pos: at, delay: 0.9, radius: 6.5, dmg: 130, kb: 10, style: 'meteor', els: ['fire'], shake: 1.2, onImpact: api => {
          api.zone({ pos: at, radius: 5, duration: 4, tick: 0.3, dmg: 6, style: 'fire', els: ['fire'] });
          ring(10).forEach(d => api.projectile({ from: at, dir: d, style: 'ember', speed: 16, dmg: 12, range: 9, els: ['fire'] }));
        } });
      } },
  },
  earth: {
    title: 'Mountain Monarch', motto: 'Stand like the mountain. Fall like the avalanche.',
    primary: { name: 'Stone Bullet', cd: 0.55, desc: 'A heavy stone that knocks enemies back and cracks on impact.',
      cast: a => a.projectile({ dir: a.dir, style: 'rock', size: 1.2, speed: 21, dmg: 22, kb: 6, range: 20, explode: { radius: 1.5, dmg: 8 }, els: ['earth'] }) },
    secondary: { name: 'Stone Skin', cd: 7, qi: 20, desc: 'Gain a stone shield for 5s and blast nearby enemies away.',
      cast: a => { a.shield({ amount: 60, duration: 5, el: 'earth' }); a.wave({ arc: 360, speed: 16, range: 5.5, dmg: 18, kb: 10, style: 'dust', els: ['earth'] }); } },
    ultimate: { name: 'Rising Peaks', cd: 15, qi: 50, desc: 'Three rings of stone spikes ripple outward, stunning everything they touch.',
      cast: a => [0, 0.35, 0.7].forEach(t => a.after(t, api => api.wave({ arc: 360, speed: 14, range: 13, dmg: 40, stun: 1.2, kb: 3, style: 'spikes', els: ['earth'], shake: 0.5 }))) },
  },
};

// --- Dual roots: five generating pairs (harmony) and five overcoming pairs (conflict) ----------------------------------
const DUAL = {
  'metal+water': {
    title: 'Frost Sword', motto: 'Metal gathers dew; the blade grows cold.',
    primary: { name: 'Frost-Edge Sword', cd: 0.3, desc: 'A sword of ice that pierces two foes, sundering and chilling.',
      cast: a => a.projectile({ dir: a.dir, style: 'sword', color: 0xbfe8ff, speed: 36, dmg: 12, pierce: 2, range: 24, els: ['metal', 'water'] }) },
    secondary: { name: 'Mirror-Lake Sword Ring', cd: 4.5, qi: 20, desc: 'Twelve ice swords burst outward in every direction.',
      cast: a => ring(12).forEach(d => a.projectile({ dir: d, style: 'sword', color: 0xbfe8ff, speed: 26, dmg: 16, pierce: 99, range: 13, els: ['metal', 'water'] })) },
    ultimate: { name: 'Glacial Sword Tomb', cd: 14, qi: 50, desc: 'A colossal ice sword falls from the sky, freezing everything nearby, then shatters into shards.',
      cast: a => {
        const at = a.target;
        a.strike({ pos: at, delay: 0.7, radius: 6, dmg: 110, freeze: 2.5, style: 'iceSword', els: ['metal', 'water'], shake: 1, onImpact: api =>
          ring(10).forEach(d => api.projectile({ from: at, dir: d, style: 'shard', color: 0xbfe8ff, speed: 22, dmg: 14, pierce: 2, range: 10, els: ['water'] })) });
      } },
  },
  'wood+water': {
    title: 'Spring Rain', motto: 'Water nourishes wood; the rain brings the spring.',
    primary: { name: 'Rain Seeds', cd: 0.38, desc: 'Three seeking raindrops that chill, entwine and heal you.',
      cast: a => fan(a.dir, 3, 22).forEach(d => a.projectile({ dir: d, style: 'droplet', color: 0x7fe8c0, size: 0.7, speed: 24, dmg: 6, homing: 4.5, heal: 0.2, range: 20, els: ['water', 'wood'] })) },
    secondary: { name: 'Nourishing Rain', cd: 6, qi: 20, desc: 'Rain falls for 5s: enemies inside are slowed and hurt, and you heal while standing in it.',
      cast: a => a.zone({ pos: a.target, radius: 5, duration: 5, tick: 0.4, dmg: 7, slow: 0.4, healPlayer: 6, style: 'rain', els: ['water', 'wood'] }) },
    ultimate: { name: 'Verdant Tide', cd: 15, qi: 50, desc: 'A wave of green water sweeps forward; vines bloom from it and root every enemy struck.',
      cast: a => a.wave({ dir: a.dir, arc: 110, speed: 13, range: 16, dmg: 32, kb: 5, root: 2.4, style: 'wave', color: 0x6ff0b0, els: ['water', 'wood'] }) },
  },
  'fire+wood': {
    title: 'Wildfire', motto: 'Wood feeds fire; the forest becomes a pyre.',
    primary: { name: 'Ember Leaves', cd: 0.36, desc: 'Two burning leaves that seek their targets.',
      cast: a => fan(a.dir, 2, 14).forEach(d => a.projectile({ dir: d, style: 'leaf', color: 0xffa040, speed: 23, dmg: 9, homing: 4.5, range: 22, els: ['wood', 'fire'] })) },
    secondary: { name: 'Ember Seeds', cd: 5, qi: 20, desc: 'Scatter five seeds around the target. Each one bursts into flame a moment after landing.',
      cast: a => {
        const at = a.target;
        [{ x: 0, z: 0 }, ...ring(4)].forEach((d, i) => {
          const to = add(at, d, 2.6);
          a.projectile({ lob: true, to, style: 'seed', color: 0xffb050, speed: 18, dmg: 0, els: [], delay: i * 0.05,
            onEnd: (api, p) => api.after(0.5, x => x.explode({ pos: p, radius: 2.7, dmg: 28, style: 'fire', els: ['wood', 'fire'] })) });
        });
      } },
    ultimate: { name: 'Burning Forest', cd: 16, qi: 50, desc: 'Six burning trees rise in a ring for 6s, scorching the ground and hurling embers.',
      cast: a => {
        const at = a.target;
        ring(6).forEach(d => {
          const p = add(at, d, 4.5);
          a.zone({ pos: p, radius: 2.4, duration: 6, tick: 0.3, dmg: 6, style: 'fire', els: ['fire'] });
          a.summon({ pos: p, style: 'burningTree', duration: 6, interval: 0.7, act: (api, s) => {
            const e = api.nearest(s.pos, 9);
            if (e) api.projectile({ from: s.pos, height: 2.2, toward: e.pos, style: 'leaf', color: 0xffa040, speed: 22, dmg: 12, homing: 5, range: 12, els: ['wood', 'fire'] });
          } });
        });
      } },
  },
  'earth+fire': {
    title: 'Magma', motto: 'Fire makes earth; ash becomes stone becomes fire again.',
    primary: { name: 'Lava Rock', cd: 0.5, desc: 'Lob molten rock at the cursor. It splashes and leaves a small lava pool.',
      cast: a => a.projectile({ lob: true, to: a.target, style: 'lava', speed: 22, dmg: 0, els: [],
        onEnd: (api, p) => { api.explode({ pos: p, radius: 2.1, dmg: 20, style: 'lava', els: ['fire', 'earth'] }); api.zone({ pos: p, radius: 1.5, duration: 2, tick: 0.35, dmg: 3, style: 'lava', els: ['fire'] }); } }) },
    secondary: { name: 'Volcanic Eruption', cd: 5, qi: 20, desc: 'The ground erupts under the cursor, hurling enemies and leaving lava for 4s.',
      cast: a => { const at = a.target; a.explode({ pos: at, radius: 4, dmg: 36, kb: 6, style: 'eruption', els: ['earth', 'fire'], shake: 0.6 }); a.zone({ pos: at, radius: 3.8, duration: 4, tick: 0.3, dmg: 5, style: 'lava', els: ['fire'] }); } },
    ultimate: { name: 'Volcano', cd: 16, qi: 50, desc: 'Raise a volcano for 5s that rains lava bombs on the area around it.',
      cast: a => {
        const at = a.target;
        a.explode({ pos: at, radius: 3, dmg: 40, kb: 8, style: 'eruption', els: ['earth'], shake: 0.8 });
        a.summon({ pos: at, style: 'volcano', duration: 5, interval: 0.16, act: (api, s) => {
          const to = around(s.pos, 8);
          api.projectile({ from: s.pos, height: 2.5, lob: true, to, style: 'lava', speed: 16, dmg: 0, els: [],
            onEnd: (x, p) => x.explode({ pos: p, radius: 2.2, dmg: 22, style: 'lava', els: ['fire', 'earth'] }) });
        } });
      } },
  },
  'earth+metal': {
    title: 'Iron Mountain', motto: 'Earth bears metal; the mountain hides a blade.',
    primary: { name: 'Iron Shot', cd: 0.45, desc: 'Three heavy iron shards that knock enemies back.',
      cast: a => fan(a.dir, 3, 18).forEach(d => a.projectile({ dir: d, style: 'shard', color: 0xd8c38a, speed: 28, dmg: 9, kb: 3, range: 15, els: ['earth', 'metal'] })) },
    secondary: { name: 'Golden Bell', cd: 7, qi: 20, desc: 'A golden bell shields you for 5s and rings out a blast. When it fades, it shatters into shards.',
      cast: a => {
        a.wave({ arc: 360, speed: 18, range: 6, dmg: 20, kb: 11, style: 'dust', color: 0xffd877, els: ['earth', 'metal'] });
        a.shield({ amount: 80, duration: 5, el: 'metal', style: 'bell', onEnd: api => ring(12).forEach(d => api.projectile({ dir: d, style: 'shard', color: 0xffd877, speed: 26, dmg: 16, pierce: 1, range: 12, els: ['metal'] })) });
      } },
    ultimate: { name: 'Iron Spike Forest', cd: 15, qi: 50, desc: 'Five rows of iron spikes erupt in a wide cone, stunning everything they impale.',
      cast: a => fan(a.dir, 5, 64).forEach(d => a.line({ dir: d, length: 14, count: 7, interval: 0.04, radius: 1.5, dmg: 30, stun: 0.9, style: 'ironSpike', els: ['earth', 'metal'] })) },
  },
  'metal+wood': {
    title: 'Blade and Thorn', motto: 'Metal fells wood, and the felled wood becomes a blade.',
    primary: { name: 'Leaf Blades', cd: 0.34, desc: 'Three spinning razor leaves that cut through one foe each.',
      cast: a => fan(a.dir, 3, 22).forEach(d => a.projectile({ dir: d, style: 'leafBlade', speed: 27, dmg: 8, pierce: 1, range: 20, els: ['metal', 'wood'] })) },
    secondary: { name: 'Bamboo Spear Thicket', cd: 5, qi: 20, desc: 'A line of sharpened bamboo erupts toward the cursor.',
      cast: a => a.line({ dir: a.dir, length: 14, count: 10, interval: 0.035, radius: 1.5, dmg: 26, kb: 2, style: 'bamboo', els: ['wood', 'metal'] }) },
    ultimate: { name: 'Falling-Leaf Sword Storm', cd: 15, qi: 50, desc: 'A storm of leaf-blades follows your cursor for 5s, shredding everything inside.',
      cast: a => a.zone({ pos: a.target, radius: 4.5, duration: 5, tick: 0.15, dmg: 6, follow: 'cursor', speed: 9, style: 'leafStorm', els: ['wood', 'metal'] }) },
  },
  'earth+wood': {
    title: 'Ancient Root', motto: 'Wood parts earth; the roots split the mountain.',
    primary: { name: 'Seed Pod', cd: 0.45, desc: 'A seed pod that bursts on impact, briefly rooting nearby enemies.',
      cast: a => a.projectile({ dir: a.dir, style: 'seed', speed: 21, dmg: 14, range: 20, explode: { radius: 1.9, dmg: 8, root: 0.5 }, els: ['wood', 'earth'] }) },
    secondary: { name: 'Root Snare Field', cd: 6, qi: 20, desc: 'Roots claw up through the ground for 3s, holding and crushing enemies.',
      cast: a => a.zone({ pos: a.target, radius: 4.5, duration: 3, tick: 0.5, dmg: 9, root: 0.6, style: 'vines', els: ['wood', 'earth'] }) },
    ultimate: { name: 'World-Tree Awakening', cd: 16, qi: 50, desc: 'A world tree bursts up beneath you: enemies are flung away and stunned, and you are shielded and healed.',
      cast: a => {
        a.explode({ pos: a.pos, radius: 7.5, dmg: 60, kb: 15, stun: 1.2, style: 'eruption', color: 0x7ad35a, els: ['earth', 'wood'], shake: 1 });
        a.shield({ amount: 100, duration: 6, el: 'wood' }); a.heal(35);
        a.summon({ pos: a.pos, style: 'tree', scale: 1.6, duration: 4, interval: 99, act: () => {} });
      } },
  },
  'earth+water': {
    title: 'Mire', motto: 'Earth dams water; the flood becomes a swamp.',
    primary: { name: 'Mud Ball', cd: 0.42, desc: 'A ball of mud that splashes on impact and slows.',
      cast: a => a.projectile({ dir: a.dir, style: 'orb', color: 0x9c7a4a, speed: 23, dmg: 13, range: 21, explode: { radius: 1.7, dmg: 6, slow: 0.5 }, els: ['water', 'earth'] }) },
    secondary: { name: 'Swamp', cd: 6, qi: 20, desc: 'Turn the ground to sucking mud for 5s, crippling and wearing down enemies.',
      cast: a => a.zone({ pos: a.target, radius: 5.5, duration: 5, tick: 0.5, dmg: 7, slow: 0.65, style: 'swamp', els: ['water', 'earth'] }) },
    ultimate: { name: 'Mudslide', cd: 15, qi: 50, desc: 'A towering wall of mud rolls forward, burying and stunning everything it reaches.',
      cast: a => a.wave({ dir: a.dir, arc: 120, speed: 12, range: 17, dmg: 45, kb: 13, stun: 1.5, style: 'mud', els: ['water', 'earth'], shake: 0.6 }) },
  },
  'fire+water': {
    title: 'Steam and Taiji', motto: 'Water quenches fire; from their clash rises steam.',
    primary: { name: 'Yin-Yang Orbs', cd: 0.36, desc: 'A fire orb and a water orb spiral around each other. Water striking fire bursts into steam.',
      cast: a => [['fire', 0], ['water', Math.PI]].forEach(([el, ph]) => a.projectile({ dir: a.dir, style: el === 'fire' ? 'fireball' : 'droplet', size: 0.8, speed: 24, dmg: 8, range: 21, wobble: { amp: 0.9, freq: 10, phase: ph }, els: [el] })) },
    secondary: { name: 'Scalding Geyser', cd: 5, qi: 20, desc: 'A geyser of boiling water erupts under the cursor and lingers as scalding steam.',
      cast: a => { const at = a.target; a.after(0.25, api => { api.explode({ pos: at, radius: 3.6, dmg: 32, kb: 4, style: 'steam', els: ['fire', 'water'], shake: 0.4 }); api.zone({ pos: at, radius: 3, duration: 2.5, tick: 0.35, dmg: 5, style: 'steam', els: ['water'] }); }); } },
    ultimate: { name: 'Taiji Vortex', cd: 16, qi: 50, desc: 'A spinning taiji for 4s that alternates fire and water, setting off a Steam Burst again and again.',
      cast: a => a.zone({ pos: a.target, radius: 6, duration: 4, tick: 0.3, dmg: 7, pull: 2.5, alternate: true, style: 'taiji', els: ['fire', 'water'] }) },
  },
  'fire+metal': {
    title: 'Heavenly Forge', motto: 'Fire melts metal, and from the melt a finer blade.',
    primary: { name: 'Molten Sword', cd: 0.32, desc: 'A red-hot sword that pierces and sets its target burning.',
      cast: a => a.projectile({ dir: a.dir, style: 'sword', color: 0xff8a3a, speed: 34, dmg: 13, pierce: 1, range: 23, els: ['metal', 'fire'] }) },
    secondary: { name: 'Forge Sparks', cd: 4, qi: 20, desc: 'A close-range cone of molten shrapnel.',
      cast: a => fan(a.dir, 11, 56).forEach(d => a.projectile({ dir: d, style: 'ember', speed: 28 + Math.random() * 6, dmg: 11, range: 9, els: ['fire', 'metal'] })) },
    ultimate: { name: 'Molten Sword Rain', cd: 15, qi: 50, desc: 'For 2.5s, molten swords rain down around the cursor.',
      cast: a => { const at = a.target; for (let i = 0; i < 30; i++) a.after(i * 0.08, api => api.strike({ pos: around(at, 6), delay: 0.35, radius: 1.9, dmg: 24, style: 'moltenSword', els: ['metal', 'fire'], shake: 0.12 })); } },
  },
};

// Normalise the hand-written keys to the canonical root key (金木水火土 order).
const DUAL_BY_KEY = Object.fromEntries(Object.entries(DUAL).map(([k, v]) => [rootKey(k.split('+')), v]));

// --- Composed kits ----------------------------------------------------------------------------------------------
// Each triple has its own name; harmonious triples run three steps of the generating cycle, the rest clash.
const TRIPLE_TITLES = {
  'wood+fire+earth':  ['Ashen Field',      'Wood feeds the fire, and the fire leaves rich ash.'],
  'metal+fire+earth': ['Furnace Mountain', 'Flame becomes stone becomes ore.'],
  'metal+water+earth': ['Mountain Spring', 'From stone, metal; from metal, the cold spring.'],
  'metal+wood+water': ['Dew Bamboo',       'Metal gathers dew, and the dew feeds the bamboo.'],
  'wood+water+fire':  ['Rain-Fed Blaze',   'The rain grows the forest that the fire will take.'],
  'metal+water+fire': ['Steel and Steam',  'The quench that hardens the blade.'],
  'metal+wood+earth': ['Iron Root',        'Roots split the stone; the axe fells the root.'],
  'metal+wood+fire':  ['Burning Blade',    'Fire melts the blade that fells the tree that feeds the fire.'],
  'wood+water+earth': ['Silted Grove',     'A drowned forest on a crumbling bank.'],
  'water+fire+earth': ['Boiling Mire',     'Mud, steam and magma in one sullen pool.'],
};
// Four Symbols: the guardian of the missing phase is absent (Earth is the centre, the Yellow Dragon).
const GUARDIAN = { wood: 'Azure Dragon', fire: 'Vermilion Bird', metal: 'White Tiger', water: 'Black Tortoise', earth: 'Yellow Dragon' };

function tripleKit(els) {
  const order = reactionOrder(els), harmony = isHarmonious(els), [title, motto] = TRIPLE_TITLES[rootKey(els)];
  return {
    title, motto: `${motto} ${harmony ? 'Three Talents in accord.' : 'Three Calamities at war.'}`,
    primary: { name: 'Three Talents Bolt', cd: 0.4, desc: `Fire one bolt of each phase at once: ${order.map(name).join(', ')}.`,
      cast: a => fan(a.dir, 3, 12).forEach((d, i) => a.projectile({ dir: d, ...bolt(order[i], 9) })) },
    secondary: { name: 'Three Talents Array', cd: 6, qi: 20, desc: `A triangular array for 4s that pulses ${order.map(name).join(' → ')} in turn, setting off reactions.`,
      cast: a => a.zone({ pos: a.target, radius: 4.8, duration: 4, tick: 0.35, dmg: 9, cycle: order, style: 'array', sides: 3, els: order }) },
    ultimate: { name: harmony ? 'Heaven-Earth-Man Accord' : 'Clash of Three Calamities', cd: 15, qi: 50,
      desc: `Strike the cursor with ${order.map(name).join(', then ')}; each strike reacts with the last. Then all three converge${harmony ? ' and heal you' : ' in a violent blast'}.`,
      cast: a => {
        const at = a.target;
        order.forEach((el, i) => a.strike({ pos: at, delay: 0.45 + i * 0.3, radius: 5.5, dmg: 38, style: 'pillar', color: ELEMENTS[el].color, els: [el], shake: 0.3 }));
        a.after(0.45 + order.length * 0.3 + 0.15, api => {
          api.explode({ pos: at, radius: harmony ? 6.5 : 7.5, dmg: harmony ? 60 : 95, kb: 9, style: 'chaos', els: [], colors: order, shake: 0.9 });
          if (harmony) api.heal(30);
        });
      } },
  };
}

function quadKit(els) {
  const order = reactionOrder(els), missing = CYCLE.find(e => !els.includes(e));
  return {
    title: `Four Symbols without the ${GUARDIAN[missing]}`, motto: `Three guardians and the centre hold, but ${name(missing)} is the gap in the cycle.`,
    primary: { name: 'Four Phase Rotation', cd: 0.3, desc: `Each shot is the next phase (${order.map(name).join(' → ')}), so consecutive hits react. Every fourth shot fires all four.`,
      cast: (a, s) => {
        s.n = (s.n || 0) + 1;
        if (s.n % 4 === 0) fan(a.dir, 4, 16).forEach((d, i) => a.projectile({ dir: d, ...bolt(order[i], 13) }));
        else a.projectile({ dir: a.dir, ...bolt(order[(s.i = ((s.i ?? -1) + 1) % 4)], 13) });
      } },
    secondary: { name: 'Four Symbols Guardians', cd: 9, qi: 25, desc: 'Four guardian orbs, one per phase, circle you for 8s and fire at nearby enemies.',
      cast: a => a.orbiters({ count: 4, radius: 2, style: 'orb', els: order, mode: 'turret', duration: 8, interval: 0.75, range: 13, shotFor: el => bolt(el, 10) }) },
    ultimate: { name: `Four Symbols Seal (lacking ${name(missing)})`, cd: 15, qi: 50, desc: 'Four pillars fall around the cursor and seal it. The sealed ground erupts once per phase, stunning all inside.',
      cast: a => {
        const at = a.target;
        ring(4).forEach((d, i) => a.strike({ pos: add(at, rot(d, 45), 5), delay: 0.5, radius: 1.6, dmg: 20, style: 'pillar', color: ELEMENTS[order[i]].color, els: [order[i]] }));
        a.zone({ pos: at, radius: 5.5, duration: 2.2, tick: 99, dmg: 0, style: 'array', sides: 4, els: order, delay: 0.5 });
        order.forEach((el, i) => a.after(0.75 + i * 0.3, api => api.explode({ pos: at, radius: 5.8, dmg: 34, stun: 0.6, style: 'element', color: ELEMENTS[el].color, els: [el], shake: 0.35 })));
      } },
  };
}

function fiveKit() {
  const order = CYCLE; // generating order: every consecutive hit is a generating reaction.
  return {
    title: 'Primordial Chaos', motto: 'Wood, Fire, Earth, Metal, Water, and around again, until there is nothing but the One.',
    primary: { name: 'Five Phases Bolt', cd: 0.28, desc: 'Each shot is the next phase in the generating cycle. Every sixth shot is a Chaos Orb that carries all five.',
      cast: (a, s) => {
        s.n = (s.n || 0) + 1;
        if (s.n % 6 === 0) a.projectile({ dir: a.dir, style: 'chaos', size: 1.3, speed: 20, dmg: 40, pierce: 99, range: 22, els: [...order], colors: order });
        else a.projectile({ dir: a.dir, ...bolt(order[(s.n - 1) % 6], 12) });
      } },
    secondary: { name: 'Five Phases Wheel', cd: 6, qi: 25, desc: 'A spinning pentagram for 5s that pulls enemies in and pulses all five phases in generating order.',
      cast: a => a.zone({ pos: a.target, radius: 5.2, duration: 5, tick: 0.3, dmg: 8, pull: 1.8, cycle: order, style: 'array', sides: 5, els: order }) },
    ultimate: { name: 'Return to Primordial Chaos', cd: 18, qi: 60, desc: 'Five phase orbs spiral out and strike the cursor one after another, then collapse into a chaos detonation.',
      cast: a => {
        const at = a.target;
        a.flash(0xffffff, 0.15);
        order.forEach((el, i) => a.strike({ pos: add(at, ring(5)[i], 2), delay: 0.5 + i * 0.22, radius: 4.5, dmg: 34, style: 'orbFall', color: ELEMENTS[el].color, els: [el], shake: 0.25 }));
        a.after(0.5 + 5 * 0.22 + 0.25, api => {
          api.explode({ pos: at, radius: 9.5, dmg: 150, kb: 14, stun: 1.5, style: 'chaos', els: [], colors: order, shake: 1.6 });
          api.flash(0xffffff, 0.35);
        });
      } },
  };
}

// How each technique is held. Left click always gathers (tap for a quick shot, hold to grow it, let go to loose it);
// Q always charges. Right click is read from what the technique does: dashes, shields and guardians go off at once,
// fields on the ground are steered with the aim while the button is held, everything else gathers like left click.
export const CHANNELS = {
  gather: 'Hold to gather, let go to loose it bigger',
  steer: 'Hold to steer it with your aim and keep it alive',
  charge: 'Hold to charge; at full it goes off by itself',
  instant: 'Goes off at once',
};
export function channelOf(slot, def) {
  if (slot === 'primary') return 'gather';
  if (slot === 'ultimate') return 'charge';
  const used = new Set(), api = { pos: { x: 0, z: 0 }, dir: { x: 0, z: -1, y: 0 }, target: { x: 0, z: -8 }, potency: 1,
    after: (t, fn) => fn(api), heal() {}, flash() {}, shake() {}, nearest: () => null, nearestN: () => [] };
  for (const n of ['projectile', 'explode', 'zone', 'wave', 'strike', 'line', 'dash', 'shield', 'orbiters', 'summon']) api[n] = () => { used.add(n); };
  def.cast(api, {});
  if (used.has('dash') || used.has('shield') || used.has('orbiters')) return 'instant';
  return used.has('zone') ? 'steer' : 'gather';
}

// Kit for any combination of phases, with the slot keys and a stable identity.
export function kitFor(els) {
  const roots = sortRoots(els), key = rootKey(roots);
  let kit;
  if (roots.length === 1) kit = SINGLE[roots[0]];
  else if (roots.length === 2) kit = DUAL_BY_KEY[key];
  else if (roots.length === 3) kit = tripleKit(roots);
  else if (roots.length === 4) kit = quadKit(roots);
  else kit = fiveKit();
  return { key, roots, ...kit, slots: ['primary', 'secondary', 'ultimate'].map(slot => ({ slot, input: { primary: 'LMB', secondary: 'RMB', ultimate: 'Q' }[slot], ...kit[slot], qi: kit[slot].qi || 0, channel: channelOf(slot, kit[slot]) })) };
}

export const DUAL_KEYS = Object.keys(DUAL_BY_KEY);
export { pairRelation, reactionOf };
