// Technique kits: left click (primary), right click (secondary) and Q (ultimate) for each of the 31 spirit roots,
// and each root's spellbook (spells.js) on E, F, C, X (and Z).
// Every root's three techniques are its own: no technique appears in two kits, and no spell in two spellbooks.
// The triple and quad kits draw on the seven schools of spells.js. Kits only describe intent through `api`
// (see combat.js), which keeps this file free of Three.js and testable in Node.
import { ELEMENTS, CYCLE, reactionOf, sortRoots } from './elements.js';
import { rootKey, isHarmonious, pairRelation } from './roots.js';

import { rot, add, fan, ring, around, spellbookFor, SCHOOLS } from './spells.js';
import { ACCENTS } from './accents.js';
import { ninjaize } from './ninja.js';
import { artsFor } from './artPool.js';
export { rot, SCHOOLS };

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
    title: 'Knight of a Hundred Blades', motto: 'Change armour, change blade, never stop cutting.',
    primary: { school: 'guild', form: 'Requip', name: 'Requip: Flying Blade', cd: 0.32, desc: 'A sword is called out of your armoury in a flash of light and thrown in the same motion. It passes through two beasts.',
      cast: a => a.projectile({ dir: a.dir, style: 'sword', speed: 36, dmg: 14, pierce: 2, range: 24, els: ['metal'] }) },
    secondary: { school: 'guild', form: 'Requip', name: 'Requip: Winged Blade Armour', cd: 4, qi: 20, desc: 'You change into winged armour in a burst of light and seven swords fly from its wings in a fan, cutting through everything in their path.',
      cast: a => void a.vfx?.('requip', { color: 0xffe080 }) || fan(a.dir, 7, 54).forEach((d, i) => a.projectile({ dir: d, style: 'sword', size: 1.2, speed: 30, dmg: 18, pierce: 99, range: 18, kb: 2, els: ['metal'], delay: Math.abs(i - 3) * 0.03 })) },
    ultimate: { school: 'cursed', form: 'World Cut', name: 'World-Severing Cleave', cd: 18, qi: 50, desc: 'A cut aimed at the world itself rather than anything in it. A seam of white a hundred paces long opens down your aim, and halls, trees, beasts and the hill are cut in two along it while the ground splits into a trench.',
      cast: a => { a.vfx?.('cut', { from: a.pos, dir: a.dir, length: 70 }); a.great({ kind: 'cleave', dir: a.dir, length: 70, dmg: 220, width: 1.6, depth: 3.2 }); } },
  },
  wood: {
    title: 'Mage of the Flower Field', motto: 'A spell to make flowers bloom is still a spell.',
    primary: { school: 'grimoire', form: 'Plant Healing', name: 'Page of Healing Leaves', cd: 0.36, desc: 'A page sheds two leaves that seek out beasts. Each leaf that strikes sends a little of its life back to heal you.',
      cast: a => fan(a.dir, 2, 16).forEach(d => a.projectile({ dir: d, style: 'leaf', speed: 22, dmg: 9, homing: 5, heal: 0.18, range: 22, els: ['wood'] })) },
    secondary: { school: 'grimoire', form: 'Plant Binding', name: 'Page of Binding Thorns', cd: 5, qi: 20, desc: 'A page opens and thorned vines burst from the ground in a line, binding everything they catch.',
      cast: a => a.line({ dir: a.dir, length: 15, count: 9, interval: 0.045, radius: 1.7, dmg: 16, root: 2, style: 'vine', els: ['wood'] }) },
    ultimate: { school: 'mage', form: 'Flower Field', name: 'Spell of the Blooming World-Tree', cd: 20, qi: 50, desc: 'An old spell meant only to make flowers bloom, cast with far too much mana. A tree tall enough to reach the clouds bursts up at the target: its roots heave the land and throw what stands on it, beasts are bound and crushed, you are shielded and healed, and the whole meadow flowers.',
      cast: a => a.great({ kind: 'tree', pos: a.target, dmg: 150, heal: 40, duration: 22 }) },
  },
  water: {
    title: 'Rain Mage', motto: 'The rain follows me, and the storm follows the rain.',
    primary: { school: 'monster', form: 'Water Bullet', name: 'Water Bullet', cd: 0.34, desc: 'A bullet of water pressed hard enough to punch through hide. It bounces on to two more beasts.',
      cast: a => a.projectile({ dir: a.dir, style: 'droplet', speed: 27, dmg: 12, bounce: 2, range: 22, els: ['water'] }) },
    secondary: { school: 'guild', form: 'Rain Body', name: 'Wave of the Rain Mage', cd: 5, qi: 20, desc: 'Your body turns to water for an instant and breaks over the ground as a wide wave, throwing beasts far back and chilling them.',
      cast: a => a.wave({ dir: a.dir, arc: 75, speed: 17, range: 14, dmg: 20, kb: 9, style: 'wave', els: ['water'] }) },
    ultimate: { school: 'monster', form: 'Storm Dragon', name: "Storm Dragon's Waterspout", cd: 20, qi: 50, desc: 'The storm that a sealed dragon carries with it touches down at the target and follows your aim for 8s, tearing buildings loose, carrying them round and up and dragging beasts in. When it dies it flings everything it holds.',
      cast: a => a.great({ kind: 'spout', pos: a.target, duration: 8, dmg: 14 }) },
  },
  fire: {
    title: 'Flame Slayer', motto: 'Fire is for eating, and for burning everything else.',
    primary: { school: 'rite', form: 'Third Tier', name: 'Third-Tier Fireball', cd: 0.4, desc: 'A third-tier spell, the first a battle mage learns: a fireball that bursts on impact and sets beasts burning.',
      cast: a => a.projectile({ dir: a.dir, style: 'fireball', speed: 23, dmg: 12, range: 22, explode: { radius: 2.3, dmg: 10 }, els: ['fire'] }) },
    secondary: { school: 'guild', form: 'Slayer', name: "Flame Slayer's Comet Charge", cd: 5, qi: 20, desc: 'Fire bursts from your elbows and wings of flame open behind you; you drive through the beasts like a comet and leave a trail of fire.',
      cast: a => void a.vfx?.('wings', { color: 0xff6a2b, duration: 0.6 }) || a.dash({ dir: a.dir, dist: 9, duration: 0.22, dmg: 26, els: ['fire'], style: 'flame',
        trail: { radius: 1.6, duration: 3, tick: 0.3, dmg: 5, style: 'fire', els: ['fire'] } }) },
    ultimate: { school: 'rite', form: 'Super-Tier', name: 'Super-Tier: Falling Sun', cd: 20, qi: 50, desc: 'A super-tier rite drawn across the sky: a small sun forms high over the target, then falls into the valley. Nothing within twenty paces is left standing, the grass burns for fifty, and the crater glows with magma.',
      cast: a => { a.vfx?.('skyCircle', { pos: a.target, height: 30, size: 16, school: 'rite', color: 0xffc070, life: 2.4 }); a.great({ kind: 'sun', pos: a.target, radius: 20, dmg: 280 }); } },
  },
  earth: {
    title: 'Lord of the Floating Hills', motto: 'Turn gravity over, and the mountain falls up.',
    primary: { school: 'grimoire', form: 'Creation', name: 'Page of the Stone Bullet', cd: 0.55, desc: 'A page creates a stone the size of a head and hurls it. It knocks beasts back and cracks apart on impact.',
      cast: a => a.projectile({ dir: a.dir, style: 'rock', size: 1.2, speed: 21, dmg: 22, kb: 6, range: 20, explode: { radius: 1.5, dmg: 8 }, els: ['earth'] }) },
    secondary: { school: 'guild', form: 'Earth Armour', name: 'Rock-Iron Body', cd: 7, qi: 20, desc: 'Your skin turns to rock and iron for 5s: plates of stone grow over you, a ward takes the first blows and the plates turn almost half of the rest; they crumble away when it ends. The ground round you bursts outward and throws beasts away.',
      cast: a => { a.shield({ amount: 60, duration: 5, el: 'earth' }); a.buff({ kind: 'stoneskin', duration: 5 }); a.wave({ arc: 360, speed: 16, range: 5.5, dmg: 18, kb: 10, style: 'dust', els: ['earth'] }); } },
    ultimate: { school: 'monster', form: 'Gravity', name: 'Gravity Lift: Floating Hill', cd: 18, qi: 50, desc: 'You turn gravity over the target upside down. The land there tears out of the ground with every hall and tree on it and rises into the sky; aim while it rises and it flies there and comes down as a new hill.',
      cast: a => { a.vfx?.('gravity', { pos: a.target, radius: 9, duration: 2.5 }); a.great({ kind: 'uplift', pos: a.target, radius: 9, dmg: 200 }); } },
  },
};

// --- Dual roots: five generating pairs (harmony) and five overcoming pairs (conflict) ----------------------------------
const DUAL = {
  'metal+water': {
    title: 'Frost Sword', motto: 'Metal gathers dew; the blade grows cold.',
    primary: { school: 'guild', form: 'Moulding', name: 'Ice-Moulded Sword', cd: 0.3, desc: 'A sword moulded out of ice in your hand and thrown, piercing two beasts, cutting and chilling them.',
      cast: a => a.projectile({ dir: a.dir, style: 'iceSword', color: 0xbfe8ff, speed: 36, dmg: 12, pierce: 2, range: 24, els: ['metal', 'water'] }) },
    secondary: { school: 'mage', form: 'Sword Ring', name: 'Ring of Mirror-Ice Swords', cd: 4.5, qi: 20, desc: 'Twelve swords of mirror-bright ice appear in a ring round you and burst outward in every direction.',
      cast: a => ring(12).forEach(d => a.projectile({ dir: d, style: 'sword', color: 0xbfe8ff, speed: 26, dmg: 16, pierce: 99, range: 13, els: ['metal', 'water'] })) },
    ultimate: { school: 'rite', form: 'Ninth Tier', name: 'Ninth-Tier Glacial Sword', cd: 14, qi: 50, desc: 'A ninth-tier rite: a colossal sword of ice falls from the sky onto the target, freezing everything near it, then shatters into flying shards.',
      cast: a => {
        const at = a.target;
        a.strike({ pos: at, delay: 0.7, radius: 6, dmg: 110, freeze: 2.5, style: 'iceSword', els: ['metal', 'water'], shake: 1, onImpact: api =>
          ring(10).forEach(d => api.projectile({ from: at, dir: d, style: 'shard', color: 0xbfe8ff, speed: 22, dmg: 14, pierce: 2, range: 10, els: ['water'] })) });
      } },
  },
  'wood+water': {
    title: 'Spring Rain', motto: 'Water nourishes wood; the rain brings the spring.',
    primary: { school: 'mage', form: 'Ordinary Spell', name: 'Spell of Rain Seeds', cd: 0.38, desc: 'One of the ordinary spells a travelling mage collects: three raindrops with seeds in them, which seek beasts, chill and bind them and heal you.',
      cast: a => fan(a.dir, 3, 22).forEach(d => a.projectile({ dir: d, style: 'droplet', color: 0x7fe8c0, size: 0.7, speed: 24, dmg: 6, homing: 4.5, heal: 0.2, range: 20, els: ['water', 'wood'] })) },
    secondary: { school: 'guild', form: 'Rain Body', name: 'Healing Rain of the Rain Mage', cd: 6, qi: 20, desc: 'The rain that always follows you falls over the target for 5s. Beasts in it are slowed and worn down; you heal while you stand in it.',
      cast: a => a.zone({ pos: a.target, radius: 5, duration: 5, tick: 0.4, dmg: 7, slow: 0.4, healPlayer: 6, style: 'rain', els: ['water', 'wood'] }) },
    ultimate: { school: 'grimoire', form: 'Plant Binding', name: 'Page of the Green Tide', cd: 15, qi: 50, desc: 'A page pours out a wave of green water; vines bloom out of it and root every beast it strikes.',
      cast: a => a.wave({ dir: a.dir, arc: 110, speed: 13, range: 16, dmg: 32, kb: 5, root: 2.4, style: 'wave', color: 0x6ff0b0, els: ['water', 'wood'] }) },
  },
  'fire+wood': {
    title: 'Wildfire', motto: 'Wood feeds fire; the forest becomes a pyre.',
    primary: { school: 'grimoire', form: 'Flame Spirit', name: 'Page of Burning Leaves', cd: 0.36, desc: 'A page of the flame spirit sheds two burning leaves that seek out beasts.',
      cast: a => fan(a.dir, 2, 14).forEach(d => a.projectile({ dir: d, style: 'leaf', color: 0xffa040, speed: 23, dmg: 9, homing: 4.5, range: 22, els: ['wood', 'fire'] })) },
    secondary: { school: 'rite', form: 'Blast Mines', name: 'Seeded Blast Mines', cd: 5, qi: 20, desc: 'Five seeds are sown round the target as mines; each one bursts into flame a moment after it lands.',
      cast: a => {
        const at = a.target;
        [{ x: 0, z: 0 }, ...ring(4)].forEach((d, i) => {
          const to = add(at, d, 2.6);
          a.projectile({ lob: true, to, style: 'seed', color: 0xffb050, speed: 18, dmg: 0, els: [], delay: i * 0.05,
            onEnd: (api, p) => api.after(0.5, x => x.explode({ pos: p, radius: 2.7, dmg: 28, style: 'fire', els: ['wood', 'fire'] })) });
        });
      } },
    ultimate: { school: 'monster', form: 'Fire Treants', name: 'Grove of Burning Treants', cd: 16, qi: 50, desc: 'Six treants of burning wood rise in a ring for 6s, scorching the ground under them and hurling burning leaves at the nearest beast.',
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
    primary: { school: 'grimoire', form: 'Creation', name: 'Page of the Lava Stone', cd: 0.5, desc: 'A page creates a lump of molten rock and lobs it at the target. It splashes and leaves a small pool of lava.',
      cast: a => a.projectile({ lob: true, to: a.target, style: 'lava', speed: 22, dmg: 0, els: [],
        onEnd: (api, p) => { api.explode({ pos: p, radius: 2.1, dmg: 20, style: 'lava', els: ['fire', 'earth'] }); api.zone({ pos: p, radius: 1.5, duration: 2, tick: 0.35, dmg: 3, style: 'lava', els: ['fire'] }); } }) },
    secondary: { school: 'cursed', form: 'Volcano', name: 'Earth-Splitting Eruption', cd: 5, qi: 20, desc: 'Cursed flame is driven into the ground under the target, which splits and erupts, hurling beasts and leaving lava for 4s.',
      cast: a => { const at = a.target; a.explode({ pos: at, radius: 4, dmg: 36, kb: 6, style: 'eruption', els: ['earth', 'fire'], shake: 0.6 }); a.zone({ pos: at, radius: 3.8, duration: 4, tick: 0.3, dmg: 5, style: 'lava', els: ['fire'] }); } },
    ultimate: { school: 'rite', form: 'Summoning', name: 'Rite of the Fire Mountain', cd: 16, qi: 50, desc: 'A summoning rite calls a small volcano up out of the ground for 5s. It rains lava bombs on everything round it.',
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
    primary: { school: 'guild', form: 'Slayer', name: "Iron Slayer's Shards", cd: 0.45, desc: 'You bite down on the iron in the ground and spit it out: three heavy shards that knock beasts back.',
      cast: a => fan(a.dir, 3, 18).forEach(d => a.projectile({ dir: d, style: 'shard', color: 0xd8c38a, speed: 28, dmg: 9, kb: 3, range: 15, els: ['earth', 'metal'] })) },
    secondary: { school: 'mage', form: 'Defensive Ward', name: 'Golden Ward', cd: 7, qi: 20, desc: 'A ward of gold shields you for 5s and rings out a blast. When it fades it breaks into shards that fly outward.',
      cast: a => {
        a.wave({ arc: 360, speed: 18, range: 6, dmg: 20, kb: 11, style: 'dust', color: 0xffd877, els: ['earth', 'metal'] });
        a.shield({ amount: 80, duration: 5, el: 'metal', style: 'bell', onEnd: api => ring(12).forEach(d => api.projectile({ dir: d, style: 'shard', color: 0xffd877, speed: 26, dmg: 16, pierce: 1, range: 12, els: ['metal'] })) });
      } },
    ultimate: { school: 'rite', form: 'Wall of Stakes', name: 'Fifth-Tier Iron Stakes', cd: 15, qi: 50, desc: 'A fifth-tier rite: five rows of iron stakes burst from the ground in a wide cone, stunning everything they impale.',
      cast: a => fan(a.dir, 5, 64).forEach(d => a.line({ dir: d, length: 14, count: 7, interval: 0.04, radius: 1.5, dmg: 30, stun: 0.9, style: 'ironSpike', els: ['earth', 'metal'] })) },
  },
  'metal+wood': {
    title: 'Blade and Thorn', motto: 'Metal fells wood, and the felled wood becomes a blade.',
    primary: { school: 'grimoire', form: 'Plant Blades', name: 'Page of Razor Leaves', cd: 0.34, desc: 'A page throws three spinning leaves with edges like razors; each cuts through one beast.',
      cast: a => fan(a.dir, 3, 22).forEach(d => a.projectile({ dir: d, style: 'leafBlade', speed: 27, dmg: 8, pierce: 1, range: 20, els: ['metal', 'wood'] })) },
    secondary: { school: 'guild', form: 'Moulding', name: 'Moulded Bamboo Spears', cd: 5, qi: 20, desc: 'Sharpened bamboo is moulded up out of the ground in a line toward your aim.',
      cast: a => a.line({ dir: a.dir, length: 14, count: 10, interval: 0.035, radius: 1.5, dmg: 26, kb: 2, style: 'bamboo', els: ['wood', 'metal'] }) },
    ultimate: { school: 'mage', form: 'Whirlwind', name: 'Whirlwind of Falling Blades', cd: 15, qi: 50, desc: 'A whirlwind full of leaf-blades follows your aim for 5s and shreds everything inside it.',
      cast: a => a.zone({ pos: a.target, radius: 4.5, duration: 5, tick: 0.15, dmg: 6, follow: 'cursor', speed: 9, style: 'leafStorm', els: ['wood', 'metal'] }) },
  },
  'earth+wood': {
    title: 'Ancient Root', motto: 'Wood parts earth; the roots split the mountain.',
    primary: { school: 'cursed', form: 'Cursed Buds', name: 'Cursed Seed Pod', cd: 0.45, desc: 'A seed pod full of cursed buds that bursts on impact and roots the beasts round it for a breath.',
      cast: a => a.projectile({ dir: a.dir, style: 'seed', speed: 21, dmg: 14, range: 20, explode: { radius: 1.9, dmg: 8, root: 0.5 }, els: ['wood', 'earth'] }) },
    secondary: { school: 'cursed', form: 'Flower Field', name: 'Cursed Flower Snare', cd: 6, qi: 20, desc: 'A field of cursed flowers opens over the target for 3s; their roots claw up through the ground and hold and crush the beasts on it.',
      cast: a => a.zone({ pos: a.target, radius: 4.5, duration: 3, tick: 0.5, dmg: 9, root: 0.6, style: 'vines', els: ['wood', 'earth'] }) },
    ultimate: { school: 'grimoire', form: 'Creation', name: 'Page of the World Tree', cd: 16, qi: 50, desc: 'A page creates a world tree right beneath you: beasts are flung away and stunned, and you are shielded and healed.',
      cast: a => {
        a.explode({ pos: a.pos, radius: 7.5, dmg: 60, kb: 15, stun: 1.2, style: 'eruption', color: 0x7ad35a, els: ['earth', 'wood'], shake: 1 });
        a.shield({ amount: 100, duration: 6, el: 'wood' }); a.heal(35);
        a.summon({ pos: a.pos, style: 'tree', scale: 1.6, duration: 4, interval: 99, act: () => {} });
      } },
  },
  'earth+water': {
    title: 'Mire', motto: 'Earth dams water; the flood becomes a swamp.',
    primary: { school: 'mage', form: 'Ordinary Spell', name: 'Spell of the Mud Ball', cd: 0.42, desc: 'An ordinary spell no mage takes seriously: a ball of mud that splashes on impact and slows.',
      cast: a => a.projectile({ dir: a.dir, style: 'orb', color: 0x9c7a4a, speed: 23, dmg: 13, range: 21, explode: { radius: 1.7, dmg: 6, slow: 0.5 }, els: ['water', 'earth'] }) },
    secondary: { school: 'grimoire', form: 'Trap Runes', name: 'Page of the Sucking Swamp', cd: 6, qi: 20, desc: 'A page turns the ground over the target into sucking mud for 5s, crippling and wearing down the beasts in it.',
      cast: a => a.zone({ pos: a.target, radius: 5.5, duration: 5, tick: 0.5, dmg: 7, slow: 0.65, style: 'swamp', els: ['water', 'earth'] }) },
    ultimate: { school: 'rite', form: 'Landslide', name: 'Seventh-Tier Mudslide', cd: 15, qi: 50, desc: 'A seventh-tier rite: a towering wall of mud rolls forward, burying and stunning everything it reaches.',
      cast: a => a.wave({ dir: a.dir, arc: 120, speed: 12, range: 17, dmg: 45, kb: 13, stun: 1.5, style: 'mud', els: ['water', 'earth'], shake: 0.6 }) },
  },
  'fire+water': {
    title: 'Steam Mage', motto: 'Water quenches fire; from their clash rises steam.',
    primary: { school: 'mage', form: 'Twin Elements', name: 'Twin Spiral Orbs', cd: 0.36, desc: 'An orb of fire and an orb of water spiral round each other. Water striking a burning beast bursts into steam.',
      cast: a => [['fire', 0], ['water', Math.PI]].forEach(([el, ph]) => a.projectile({ dir: a.dir, style: el === 'fire' ? 'fireball' : 'droplet', size: 0.8, speed: 24, dmg: 8, range: 21, wobble: { amp: 0.9, freq: 10, phase: ph }, els: [el] })) },
    secondary: { school: 'monster', form: 'Geyser', name: 'Boiling Geyser', cd: 5, qi: 20, desc: 'A geyser of boiling water erupts under the target and hangs there as scalding steam.',
      cast: a => { const at = a.target; a.after(0.25, api => { api.explode({ pos: at, radius: 3.6, dmg: 32, kb: 4, style: 'steam', els: ['fire', 'water'], shake: 0.4 }); api.zone({ pos: at, radius: 3, duration: 2.5, tick: 0.35, dmg: 5, style: 'steam', els: ['water'] }); }); } },
    ultimate: { school: 'cursed', form: 'Attraction', name: 'Vortex of Fire and Water', cd: 16, qi: 50, desc: 'A point that pulls opens over the target for 4s, and fire and water take turns falling into it, setting off a Steam Burst again and again.',
      cast: a => { a.vfx?.('blue', { pos: a.target, duration: 4, radius: 6 }); a.zone({ pos: a.target, radius: 6, duration: 4, tick: 0.3, dmg: 7, pull: 2.5, alternate: true, style: 'whirlpool', color: 0x9a7aff, els: ['fire', 'water'] }); } },
  },
  'fire+metal': {
    title: 'Forge Knight', motto: 'Fire melts metal, and from the melt a finer blade.',
    primary: { school: 'guild', form: 'Requip', name: 'Requip: Red-Hot Blade', cd: 0.32, desc: 'A sword still red from the forge is called from your armoury and thrown. It pierces and sets its target burning.',
      cast: a => a.projectile({ dir: a.dir, style: 'moltenSword', color: 0xff8a3a, speed: 34, dmg: 13, pierce: 1, range: 23, els: ['metal', 'fire'] }) },
    secondary: { school: 'monster', form: 'Shrapnel', name: 'Molten Shrapnel', cd: 4, qi: 20, desc: 'A close-range cone of molten shrapnel blown out of your palm.',
      cast: a => fan(a.dir, 11, 56).forEach(d => a.projectile({ dir: d, style: 'ember', speed: 28 + Math.random() * 6, dmg: 11, range: 9, els: ['fire', 'metal'] })) },
    ultimate: { school: 'rite', form: 'Sword Rain', name: 'Tenth-Tier Rain of Molten Swords', cd: 15, qi: 50, desc: 'A tenth-tier rite drawn in the sky over the target: for 2.5s, molten swords rain down round it.',
      cast: a => { const at = a.target; a.vfx?.('skyCircle', { pos: at, height: 18, size: 9, school: 'rite', color: 0xff9a50, life: 2.8 }); for (let i = 0; i < 30; i++) a.after(i * 0.08, api => api.strike({ pos: around(at, 6), delay: 0.35, radius: 1.9, dmg: 24, style: 'moltenSword', els: ['metal', 'fire'], shake: 0.12 })); } },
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

// Every triple and quad has its own three techniques; none is shared with another root. Each is tagged with the
// school (spells.js) it was drawn from.
const GOLD = 0xf3e2a6, ICE = 0xbfe8ff, MUD = 0x8a6a44, flat = d => { const h = Math.hypot(d.x, d.z) || 1; return { x: d.x / h, z: d.z / h }; };
const M = 'metal', W = 'wood', A = 'water', F = 'fire', E = 'earth', COL = e => ELEMENTS[e].color;
const T = (school, name, cd, qi, desc, cast) => ({ school, name, cd, ...(qi ? { qi } : {}), desc, cast });

const TRIPLE_KITS = {
  'metal+wood+water': {
    primary: T('mage', 'Dew-Edge Darts', 0.36, 0, 'A leaf-blade of bamboo between two dewdrops: the blade pierces, the drops leap on to another beast.',
      a => { a.projectile({ dir: a.dir, style: 'leafBlade', speed: 30, dmg: 11, pierce: 1, range: 22, els: [W, M] }); fan(a.dir, 2, 14).forEach(d => a.projectile({ dir: d, style: 'droplet', speed: 26, dmg: 7, bounce: 1, range: 20, els: [A] })); }),
    secondary: T('realm', 'Misty Grove', 6, 20, 'A grove of mist for 4s that you lead with your aim. It strikes metal, then water, then wood, each feeding the next.',
      a => a.zone({ pos: a.target, radius: 4.8, duration: 4, tick: 0.35, dmg: 7, slow: 0.45, cycle: [M, A, W], style: 'rain', color: 0x9fe8c0, els: [M, A, W] })),
    ultimate: T('rite', 'Ten-Mile Bamboo Sea', 18, 50, 'Bamboo bursts up in twelve rows for ten paces around the target, rain falls on it for 5s, and swords of dew drop among the stems.',
      a => { const at = a.target; ring(12).forEach(d => a.line({ from: at, dir: d, length: 10, count: 6, interval: 0.05, radius: 1.4, dmg: 22, root: 1, style: 'bamboo', els: [W, M] }));
        a.zone({ pos: at, radius: 9, duration: 5, tick: 0.4, dmg: 6, slow: 0.4, style: 'rain', els: [A, W], delay: 0.4 });
        for (let i = 0; i < 16; i++) a.strike({ pos: around(at, 8), delay: 0.8 + i * 0.15, radius: 1.6, dmg: 26, style: 'iceSword', color: ICE, els: [M, A] }); }),
  },
  'metal+wood+fire': {
    primary: T('slayer', 'Cinder Leaf-Blades', 0.38, 0, 'Two burning leaf-blades that seek the beasts and burst into flame.',
      a => fan(a.dir, 2, 12).forEach((d, i) => a.projectile({ dir: d, style: 'leafBlade', color: 0xffa040, speed: 28, dmg: 8, homing: 3, range: 22, explode: { radius: 1.4, dmg: 5, style: 'fire' }, els: i ? [F] : [M, W] }))),
    secondary: T('grimoire', 'Ring of Smouldering Swords', 9, 25, 'Six red-hot swords circle you for 6s, each throwing burning leaf-blades at the nearest beast.',
      a => a.orbiters({ count: 6, radius: 2, style: 'moltenSword', els: [M, W, F], mode: 'turret', duration: 6, interval: 0.7, range: 13,
        shotFor: el => ({ style: 'leafBlade', color: 0xffa040, speed: 28, dmg: 9, range: 15, explode: { radius: 1.2, dmg: 5, style: 'fire' }, els: [el] }) })),
    ultimate: T('grimoire', 'Forest-Felling Pyre', 18, 50, 'One axe-stroke of qi sixty paces long fells everything along your aim, and the felled line goes up in flames behind it.',
      a => { const p = a.pos, d = flat(a.dir); a.great({ kind: 'cleave', dir: a.dir, length: 60, dmg: 160, width: 1.4, depth: 2.4 });
        for (let i = 1; i <= 10; i++) a.after(0.5 + i * 0.06, api => api.zone({ pos: add(p, d, i * 5), radius: 2.6, duration: 5, tick: 0.4, dmg: 6, style: 'fire', els: [F, W] })); }),
  },
  'metal+wood+earth': {
    primary: T('grimoire', 'Iron Seed Shot', 0.4, 0, 'A heavy iron seed. Where it lands or strikes, roots snatch at whatever is there.',
      a => a.projectile({ dir: a.dir, style: 'seed', color: GOLD, speed: 26, dmg: 13, kb: 2, range: 20, els: [M],
        onEnd: (api, p) => api.zone({ pos: p, radius: 1.4, duration: 1.2, tick: 0.4, dmg: 3, root: 0.4, style: 'vines', els: [W] }) })),
    secondary: T('grimoire', 'Rootspike Rows', 6, 20, 'Three rows burst up in a fan: iron spikes on the outside that daze, roots in the middle that bind.',
      a => fan(a.dir, 3, 36).forEach((d, i) => a.line({ dir: d, length: 13, count: 8, interval: 0.045, radius: 1.4, dmg: 16, ...(i === 1 ? { root: 1.6 } : { stun: 0.5 }), style: i === 1 ? 'vine' : 'ironSpike', els: i === 1 ? [W] : [M, E] }))),
    ultimate: T('rite', 'Iron Forest Rising', 18, 50, 'An iron forest bursts out of the ground around the target in three widening rings, and roots hold everything inside it for 4s.',
      a => { const at = a.target; [3, 6, 9].forEach((r, j) => ring(6 + j * 4).forEach((d, i) => a.strike({ pos: add(at, rot(d, j * 15), r), delay: 0.4 + j * 0.3 + i * 0.02, radius: 1.6, dmg: 30, stun: 0.6, style: 'pillar', color: j % 2 ? 0x9adf6a : GOLD, els: j % 2 ? [W, E] : [M, E] })));
        a.zone({ pos: at, radius: 9, duration: 4, tick: 0.5, dmg: 6, root: 0.5, style: 'vines', els: [W, E], delay: 0.6 }); }),
  },
  'metal+water+fire': {
    primary: T('mage', 'Quench Needles', 0.32, 0, 'Needles by turns red-hot and frozen: each one sets the next to react.',
      (a, s) => { s.n = (s.n || 0) + 1; a.projectile(s.n % 2 ? { dir: a.dir, style: 'moltenSword', size: 0.7, speed: 36, dmg: 11, pierce: 1, range: 22, els: [F, M] } : { dir: a.dir, style: 'shard', color: ICE, speed: 36, dmg: 10, freeze: 0.3, range: 22, els: [A] }); }),
    secondary: T('realm', 'Steam Veil', 6, 20, 'A veil of steam for 4s that you lead with your aim. It is fire and water by turns, scalding, slowing and blinding what is caught in it.',
      a => a.zone({ pos: a.target, radius: 4.5, duration: 4, tick: 0.35, dmg: 8, slow: 0.4, alternate: true, style: 'steam', els: [F, A], debuff: { kind: 'blind', duration: 2 } })),
    ultimate: T('slayer', 'Thousand-Fold Tempering', 18, 50, 'Five times a hammer of white-hot qi falls on the target and five times frost quenches it; then the whole forge bursts in steam.',
      a => { const at = a.target; for (let i = 0; i < 5; i++) { a.strike({ pos: around(at, 1.5), delay: 0.4 + i * 0.5, radius: 4, dmg: 34, style: 'moltenSword', els: [M, F], shake: 0.3 });
        a.after(0.7 + i * 0.5, api => api.explode({ pos: at, radius: 4.5, dmg: 16, freeze: 0.4, style: 'frost', els: [A] })); }
        a.after(3.1, api => api.explode({ pos: at, radius: 9, dmg: 110, kb: 10, style: 'steam', els: [F, A], shake: 1 })); }),
  },
  'metal+water+earth': {
    primary: T('slayer', 'Spring-Ice Pebbles', 0.36, 0, 'A pebble sheathed in ice that skips from beast to beast, chilling each.',
      a => a.projectile({ dir: a.dir, style: 'rock', size: 0.7, speed: 24, dmg: 11, bounce: 2, freeze: 0.25, range: 20, els: [E, A] })),
    secondary: T('grimoire', 'Cold-Spring Geysers', 6, 20, 'Six cold springs burst out of the rock down your aim, throwing beasts up and freezing them.',
      a => { const p = a.pos, d = flat(a.dir); for (let i = 0; i < 6; i++) a.after(i * 0.08, api => api.explode({ pos: add(p, d, 3 + i * 2.2), radius: 2, dmg: 16, kb: 6, freeze: 0.5, style: 'eruption', color: ICE, els: [A, E] })); }),
    ultimate: T('rite', 'Ice-Vein Mountain', 18, 50, 'A mountain of ice grows out of the target in three rings of pillars, then the cold in its veins freezes everything for nine paces.',
      a => { const at = a.target; [2.5, 5, 7.5].forEach((r, j) => ring(5 + j * 4).forEach(d => a.strike({ pos: add(at, d, r), delay: 0.3 + j * 0.25, radius: 1.7, dmg: 32, style: 'pillar', color: ICE, els: [M, E] })));
        a.after(1.2, api => api.explode({ pos: at, radius: 9, dmg: 50, freeze: 2, style: 'frost', els: [A], shake: 0.8 })); }),
  },
  'metal+fire+earth': {
    primary: T('slayer', 'Slag Shot', 0.4, 0, 'A lump of molten slag that bursts where it lands.',
      a => a.projectile({ dir: a.dir, style: 'lava', size: 0.8, speed: 22, dmg: 12, range: 20, explode: { radius: 1.6, dmg: 8, style: 'lava' }, els: [F, E] })),
    secondary: T('slayer', 'Bellows Blast', 6, 20, 'A blast of furnace air in a cone, throwing beasts up and back and peppering them with embers.',
      a => { a.wave({ dir: a.dir, arc: 70, speed: 22, range: 11, width: 1.8, dmg: 20, kb: 8, style: 'dust', color: 0xffa050, els: [F, E], debuff: { kind: 'lift', duration: 0.7, amount: 1.4 } });
        fan(a.dir, 8, 60).forEach(d => a.projectile({ dir: d, style: 'ember', speed: 26, dmg: 6, range: 12, els: [F] })); }),
    ultimate: T('grimoire', 'Casting of Ten Thousand Blades', 18, 50, 'A pool of molten metal floods the target, and from it twenty-four new-cast swords rise and fly outward in a spiral.',
      a => { const at = a.target; a.zone({ pos: at, radius: 5, duration: 4, tick: 0.35, dmg: 7, style: 'lava', els: [F, E] }); a.explode({ pos: at, radius: 5, dmg: 50, style: 'lava', els: [E, F], shake: 0.6 });
        for (let i = 0; i < 24; i++) a.projectile({ from: at, height: 1, dir: { x: Math.cos(i * 0.785), z: Math.sin(i * 0.785) }, style: 'moltenSword', size: 1.3, speed: 26, dmg: 24, pierce: 3, range: 16, delay: 0.5 + i * 0.06, els: [M, F] }); }),
  },
  'wood+water+fire': {
    primary: T('mage', 'Sap-Fire Drops', 0.36, 0, 'A drop of burning sap and a seeking leaf: the drop bursts into flame, the leaf heals you.',
      a => { a.projectile({ dir: a.dir, style: 'droplet', color: 0xffb040, speed: 26, dmg: 9, range: 20, explode: { radius: 1.6, dmg: 7, style: 'fire' }, els: [F] });
        a.projectile({ dir: rot(a.dir, 8), style: 'leaf', speed: 22, dmg: 6, homing: 4, heal: 0.15, range: 20, els: [W, A] }); }),
    secondary: T('realm', 'Monsoon Front', 6, 20, 'A front of warm rain for 4s that you lead with your aim. It strikes water, then wood, then fire, each feeding the next.',
      a => a.zone({ pos: a.target, radius: 5, duration: 4, tick: 0.4, dmg: 7, slow: 0.35, cycle: [A, W, F], style: 'rain', els: [A, W, F] })),
    ultimate: T('devourer', 'Season of Fire and Flood', 18, 50, 'A waterspout rises over the target and follows your aim, while a ring of fires burns around where it rose, and you heal.',
      a => { const at = a.target; a.great({ kind: 'spout', pos: at, duration: 6, dmg: 12 }); a.heal(20);
        ring(8).forEach((d, i) => a.zone({ pos: add(at, d, 9), radius: 2.5, duration: 6, tick: 0.4, dmg: 6, style: 'fire', els: [F, W], delay: 0.3 + i * 0.05 })); }),
  },
  'wood+water+earth': {
    primary: T('devourer', 'Silt Seeds', 0.36, 0, 'Two seeds of wet silt that seek the beasts and slow them.',
      a => fan(a.dir, 2, 14).forEach(d => a.projectile({ dir: d, style: 'seed', color: MUD, speed: 22, dmg: 9, slow: 0.4, homing: 2, range: 20, els: [W, E] }))),
    secondary: T('grimoire', 'Reedbed Snare', 7, 20, 'A bed of reeds for 4s that you lead with your aim, holding fast every beast it passes over.',
      a => a.zone({ pos: a.target, radius: 4.5, duration: 4, tick: 0.5, dmg: 7, root: 0.5, slow: 0.3, style: 'vines', color: 0x9fd8a0, els: [W, A] })),
    ultimate: T('devourer', 'Delta of Ten Thousand Roots', 18, 50, 'A river delta opens at the target for 6s: its whirlpool drags beasts in from eight paces, ten rivers of roots bind them, and the mud bursts when it ends.',
      a => { const at = a.target; a.zone({ pos: at, radius: 8, duration: 6, tick: 0.4, dmg: 7, pull: 4, slow: 0.4, style: 'whirlpool', els: [A, W],
        onEnd: (api, p) => api.explode({ pos: p, radius: 6, dmg: 70, stun: 1, style: 'mud', els: [E, A], shake: 0.7 }) });
        a.after(0.5, api => ring(10).forEach(d => api.line({ from: at, dir: d, length: 9, count: 6, interval: 0.05, radius: 1.4, dmg: 14, root: 1.5, style: 'vine', els: [W, E] }))); }),
  },
  'wood+fire+earth': {
    primary: T('mage', 'Ash-Bloom Seeds', 0.38, 0, 'A smouldering seed that turns toward the beasts and bursts in a bloom of fire.',
      a => a.projectile({ dir: a.dir, style: 'seed', color: 0xff9a40, speed: 22, dmg: 9, homing: 1.5, range: 20, explode: { radius: 1.8, dmg: 8, style: 'fire' }, els: [W, F] })),
    secondary: T('grimoire', 'Kiln Wall', 6, 20, 'A wall of fired clay rises across your aim at the target, and flames burst along its foot.',
      a => { const at = a.target, side = rot(flat(a.dir), 90); a.line({ from: add(at, side, -6.4), dir: side, length: 11, count: 8, interval: 0.04, radius: 1.4, dmg: 18, kb: 5, style: 'spike', els: [E] });
        for (let i = -2; i <= 2; i++) a.after(0.35 + Math.abs(i) * 0.05, api => api.explode({ pos: add(at, side, i * 2.4), radius: 1.8, dmg: 12, style: 'fire', els: [F, W] })); }),
    ultimate: T('rite', 'Ash Into Forest', 20, 50, 'The field at the target burns for 2s; then out of the ash a sky-high tree bursts up, binding beasts, shielding you and making the meadow flower.',
      a => { const at = a.target; a.zone({ pos: at, radius: 9, duration: 2, tick: 0.3, dmg: 8, style: 'fire', els: [F, W] });
        a.after(2, api => api.great({ kind: 'tree', pos: at, dmg: 120, heal: 30, duration: 15 })); }),
  },
  'water+fire+earth': {
    primary: T('devourer', 'Mud-Steam Ball', 0.4, 0, 'A ball of hot mud that slows what it hits and bursts in steam.',
      a => a.projectile({ dir: a.dir, style: 'orb', color: MUD, size: 1.1, speed: 20, dmg: 11, slow: 0.3, range: 20, explode: { radius: 1.8, dmg: 8, style: 'steam' }, els: [E, A] })),
    secondary: T('slayer', 'Scalding Faults', 6, 20, 'Three cracks split the ground in a fan, and steam blasts out of the end of each.',
      a => { const p = a.pos; fan(a.dir, 3, 40).forEach(d => { a.line({ dir: d, length: 12, count: 7, interval: 0.04, radius: 1.3, dmg: 14, style: 'spike', els: [E] });
        a.after(0.35, api => api.explode({ pos: add(p, flat(d), 13), radius: 2.6, dmg: 18, kb: 6, style: 'steam', els: [F, A] })); }); }),
    ultimate: T('rite', 'Primeval Hot Spring', 18, 50, 'The ground heaves up at the target and throws off what stands on it; then a pit of boiling mud opens there for 4s, dragging beasts in and bursting with steam.',
      a => { const at = a.target; a.great({ kind: 'uplift', pos: at, radius: 8, dmg: 140 });
        a.zone({ pos: at, radius: 6, duration: 4, tick: 0.4, dmg: 6, pull: 3, slow: 0.4, style: 'mud', els: [A, E], delay: 1.2 });
        for (let i = 0; i < 6; i++) a.after(1.5 + i * 0.6, api => api.explode({ pos: around(at, 4), radius: 3, dmg: 24, style: 'steam', els: [F], shake: 0.2 })); }),
  },
};

// Four Symbols: three guardians and the centre (Earth is the Yellow Dragon); the guardian of the missing phase is absent.
const QUAD_KITS = {
  'metal+wood+water+fire': { // no earth
    primary: T('mage', 'Twin Spirit Bolts', 0.3, 0, 'Each shot is two bolts, of two phases next to each other in the cycle, so they always react; the pair moves on with every shot.',
      (a, s) => { const O = [W, F, M, A]; s.i = ((s.i ?? -1) + 1) % 4; fan(a.dir, 2, 8).forEach((d, k) => a.projectile({ dir: d, ...bolt(O[(s.i + k) % 4], 9) })); }),
    secondary: T('slayer', 'Storm Step', 8, 22, 'You dash through the beasts as a storm, and the ground behind you strikes with each phase in turn.',
      a => a.dash({ dir: a.dir, dist: 10, duration: 0.25, dmg: 20, els: [M, W, A, F], trail: { radius: 1.6, duration: 3, tick: 0.35, dmg: 5, cycle: [W, F, M, A], style: 'rain', color: 0xc8b0ff, els: [W, F, M, A] } })),
    ultimate: T('devourer', 'Storm Without a Centre', 18, 50, 'Four storms rise around the target, one for each phase, and for 7s they hunt your aim at different speeds, pulling beasts in until they meet.',
      a => { const at = a.target; [W, F, M, A].forEach((el, i) => a.zone({ pos: add(at, ring(4)[i], 7), radius: 3.5, duration: 7, tick: 0.3, dmg: 8, pull: 1.5, follow: 'cursor', speed: 4 + i * 2, style: 'whirlpool', color: COL(el), els: [el] })); }),
  },
  'metal+wood+water+earth': { // no fire
    primary: T('grimoire', 'Shattering Frost Seed', 0.4, 0, 'A frozen seed that shatters into three shards on whatever it hits.',
      a => a.projectile({ dir: a.dir, style: 'seed', color: ICE, speed: 26, dmg: 12, range: 20, els: [A, W],
        onHit: (api, p) => ring(3).forEach(d => api.projectile({ from: p, height: 1.2, dir: d, style: 'shard', color: GOLD, speed: 26, dmg: 5, range: 6, els: [M] })) })),
    secondary: T('realm', 'Cold Garden Cage', 7, 22, 'A square cage of qi for 4s that you lead with your aim. Inside, earth, metal, water and wood strike in turn and hold beasts fast.',
      a => a.zone({ pos: a.target, radius: 5, duration: 4, tick: 0.4, dmg: 7, root: 0.4, slow: 0.4, cycle: [E, M, A, W], style: 'array', sides: 4, els: [E, M, A, W] })),
    ultimate: T('rite', 'Great Glacier Garden', 18, 50, 'A sky-high tree bursts up at the target in a garden of ice: three rings of frost roll out from it, freezing what its roots have bound.',
      a => { const at = a.target; a.great({ kind: 'tree', pos: at, dmg: 130, heal: 30, duration: 18 });
        for (let i = 0; i < 3; i++) a.after(0.8 + i * 0.5, api => api.wave({ from: at, arc: 360, speed: 14, range: 10 + i * 3, dmg: 18, freeze: 1, style: 'wave', color: ICE, els: [A, M] })); }),
  },
  'metal+wood+fire+earth': { // no water
    primary: T('slayer', 'Ember-Iron Pellets', 0.34, 0, 'Three small pellets in a fan, each of the next phase in the cycle.',
      (a, s) => { const O = [W, F, E, M]; s.i = ((s.i ?? -1) + 1) % 4; fan(a.dir, 3, 14).forEach((d, k) => a.projectile({ dir: d, ...bolt(O[(s.i + k) % 4], 7), size: 0.75 })); }),
    secondary: T('mage', 'Pyre Rampart', 9, 25, 'A burning ward closes round you for 5s, and a ring of fire throws back every beast near you.',
      a => { a.shield({ amount: 70, duration: 5, el: F }); a.wave({ arc: 360, speed: 18, range: 6, dmg: 18, kb: 8, style: 'wave', color: COL(F), els: [F, W] }); }),
    ultimate: T('rite', 'Burning Iron Forest', 18, 50, 'Three burning trees burst up around the target for 7s and hurl fire, while rows of iron spikes break out of the ground between them.',
      a => { const at = a.target; ring(3).forEach(d => a.summon({ pos: add(at, d, 5), style: 'burningTree', scale: 1.1, duration: 7, interval: 0.4, act: (api, s) => { const e = api.nearest(s.pos, 14);
        if (e) api.projectile({ from: s.pos, height: 3, toward: e.pos, style: 'fireball', size: 0.8, speed: 22, dmg: 12, range: 16, explode: { radius: 1.8, dmg: 8 }, els: [F, W] }); } }));
        ring(6).forEach((d, i) => a.after(0.4 + i * 0.08, api => api.line({ from: at, dir: rot(d, 30), length: 9, count: 6, interval: 0.04, radius: 1.4, dmg: 22, stun: 0.6, style: 'ironSpike', els: [M, E] }))); }),
  },
  'metal+water+fire+earth': { // no wood
    primary: T('grimoire', 'Siege Bolt', 0.42, 0, 'A heavy iron-shod bolt that punches through everything; every third one bursts in the phase of the turn.',
      (a, s) => { const O = [E, M, A, F]; s.n = (s.n || 0) + 1; const el = O[s.n % 4];
        a.projectile({ dir: a.dir, style: 'rock', size: 0.8, speed: 30, dmg: 14, pierce: 99, kb: 4, range: 22, els: [E, M], ...(s.n % 3 === 0 ? { explode: { radius: 2.2, dmg: 14, style: 'element', color: COL(el), els: [el] } } : {}) }); }),
    secondary: T('slayer', 'Forge-Sea Tide', 6, 22, 'A tide of cold water rolls out in front of you, and a tide of fire follows on its heels to boil it.',
      a => { const d = a.dir; a.wave({ dir: d, arc: 100, speed: 18, range: 13, width: 1.8, dmg: 16, kb: 6, style: 'wave', els: [A] });
        a.after(0.25, api => api.wave({ dir: d, arc: 100, speed: 18, range: 13, width: 1.8, dmg: 18, style: 'wave', color: COL(F), els: [F] })); }),
    ultimate: T('rite', 'Molten Sea Rising', 18, 50, 'Four meteors fall around the target; then a sea-tide rolls out from it and quenches the craters in a storm of steam.',
      a => { const at = a.target; ring(4).forEach((d, i) => a.strike({ pos: add(at, rot(d, 45), 5), delay: 0.7 + i * 0.2, radius: 4, dmg: 50, style: 'meteor', els: [F, E], shake: 0.4 }));
        a.after(1.8, api => { api.wave({ from: at, arc: 360, speed: 16, range: 12, dmg: 30, kb: 10, style: 'wave', els: [A] });
          ring(4).forEach(d => api.after(0.4, b => b.explode({ pos: add(at, rot(d, 45), 5), radius: 4, dmg: 30, style: 'steam', els: [A, M], shake: 0.3 }))); }); }),
  },
  'wood+water+fire+earth': { // no metal
    primary: T('rite', 'Season Seeds', 0.4, 0, 'Each shot is a seed of the next season: a spring leaf that heals, a summer ember, an autumn stone and a winter drop.',
      (a, s) => { const O = [W, F, E, A]; s.n = (s.n || 0) + 1; a.projectile({ dir: a.dir, ...bolt(O[(s.n - 1) % 4], 11) }); }),
    secondary: T('devourer', 'Spore Meadow', 7, 22, 'A meadow of spores for 4s that you lead with your aim. It feeds you, and strikes water, wood, fire and earth in turn.',
      a => a.zone({ pos: a.target, radius: 5, duration: 4, tick: 0.4, dmg: 6, healPlayer: 2, cycle: [A, W, F, E], style: 'grove', els: [A, W, F, E] })),
    ultimate: T('slayer', 'Primordial Flood', 18, 50, 'A great shadow beast of water rises at the target and floods the ground three times over; then six cracks of lava open outward from where it stood.',
      a => { const at = a.target; [8, 11, 14].forEach((r, i) => a.after(i * 0.4, api => api.wave({ from: at, arc: 360, speed: 14, range: r, dmg: 22, kb: 6, style: i === 1 ? 'mud' : 'wave', els: i === 1 ? [E, A] : [A] })));
        ring(6).forEach(d => { for (let i = 0; i < 6; i++) a.after(1.4 + i * 0.07, api => api.explode({ pos: add(at, d, 2 + i * 1.8), radius: 1.7, dmg: 16, style: 'lava', els: [F, E] })); }); }),
  },
};
// The school and form of each triple and quad technique.
const KIT_FORMS = {
  'Dew-Edge Darts': ['mage', 'Piercing Ray'],
  'Misty Grove': ['mage', 'Weather'],
  'Ten-Mile Bamboo Sea': ['rite', 'Super-Tier'],
  'Cinder Leaf-Blades': ['guild', 'Slayer'],
  'Ring of Smouldering Swords': ['guild', 'Requip'],
  'Forest-Felling Pyre': ['grimoire', 'Qi-Severing Blade'],
  'Iron Seed Shot': ['grimoire', 'Trap Runes'],
  'Rootspike Rows': ['grimoire', 'Creation'],
  'Iron Forest Rising': ['rite', 'Wall of Stakes'],
  'Quench Needles': ['mage', 'Piercing Ray'],
  'Steam Veil': ['monster', 'Poison Breath'],
  'Thousand-Fold Tempering': ['guild', 'Requip'],
  'Spring-Ice Pebbles': ['guild', 'Moulding'],
  'Cold-Spring Geysers': ['grimoire', 'Trap Runes'],
  'Ice-Vein Mountain': ['rite', 'Time Halt'],
  'Slag Shot': ['guild', 'Slayer'],
  'Bellows Blast': ['mage', 'Whirlwind'],
  'Casting of Ten Thousand Blades': ['grimoire', 'Creation'],
  'Sap-Fire Drops': ['mage', 'Hellfire'],
  'Monsoon Front': ['mage', 'Weather'],
  'Season of Fire and Flood': ['monster', 'Storm'],
  'Silt Seeds': ['cursed', 'Cursed Buds'],
  'Reedbed Snare': ['monster', 'Steel Thread'],
  'Delta of Ten Thousand Roots': ['rite', 'Black Hole'],
  'Ash-Bloom Seeds': ['cursed', 'Ember Swarm'],
  'Kiln Wall': ['grimoire', 'Creation'],
  'Ash Into Forest': ['rite', 'Super-Tier'],
  'Mud-Steam Ball': ['guild', 'Moulding'],
  'Scalding Faults': ['cursed', 'Disaster Flames'],
  'Primeval Hot Spring': ['rite', 'Super-Tier'],
  'Twin Spirit Bolts': ['guild', 'Star Key'],
  'Storm Step': ['monster', 'Storm'],
  'Storm Without a Centre': ['monster', 'Storm'],
  'Shattering Frost Seed': ['cursed', 'Nail Resonance'],
  'Cold Garden Cage': ['grimoire', 'Seal'],
  'Great Glacier Garden': ['rite', 'Super-Tier'],
  'Ember-Iron Pellets': ['mage', 'Piercing Ray'],
  'Pyre Rampart': ['mage', 'Ward'],
  'Burning Iron Forest': ['rite', 'Summoning'],
  'Siege Bolt': ['grimoire', 'Creation'],
  'Forge-Sea Tide': ['guild', 'Slayer'],
  'Molten Sea Rising': ['rite', 'Meteor Fall'],
  'Season Seeds': ['mage', 'Flower Field'],
  'Spore Meadow': ['monster', 'Poison Breath'],
  'Primordial Flood': ['cursed', 'Shadow Beast'],
};
for (const kit of [...Object.values(TRIPLE_KITS), ...Object.values(QUAD_KITS)]) for (const slot of ['primary', 'secondary', 'ultimate']) [kit[slot].school, kit[slot].form] = KIT_FORMS[kit[slot].name];
const TRIPLE_KITS_BY_KEY = Object.fromEntries(Object.entries(TRIPLE_KITS).map(([k, v]) => [rootKey(k.split('+')), v]));
const QUAD_KITS_BY_KEY = Object.fromEntries(Object.entries(QUAD_KITS).map(([k, v]) => [rootKey(k.split('+')), v]));

function tripleKit(els) {
  const harmony = isHarmonious(els), key = rootKey(els), [title, motto] = TRIPLE_TITLES[key];
  return { title, motto: `${motto} ${harmony ? 'Three Talents in accord.' : 'Three Calamities at war.'}`, ...TRIPLE_KITS_BY_KEY[key] };
}

function quadKit(els) {
  const missing = CYCLE.find(e => !els.includes(e));
  return { title: `Four Symbols without the ${GUARDIAN[missing]}`, motto: `Three guardians and the centre hold, but ${name(missing)} is the gap in the cycle.`, ...QUAD_KITS_BY_KEY[rootKey(els)] };
}

function fiveKit() {
  const order = CYCLE; // generating order: every consecutive hit is a generating reaction.
  return {
    title: 'Archmage of the Five Elements', motto: 'Wood, Fire, Earth, Metal, Water, and around again, until there is nothing but the One.',
    primary: { school: 'mage', form: 'Elemental Barrage', name: 'Five-Element Barrage', cd: 0.28, desc: 'Each shot is the next element in the cycle. Every sixth shot is an orb that carries all five.',
      cast: (a, s) => {
        s.n = (s.n || 0) + 1;
        if (s.n % 6 === 0) a.projectile({ dir: a.dir, style: 'chaos', size: 1.3, speed: 20, dmg: 40, pierce: 99, range: 22, els: [...order], colors: order });
        else a.projectile({ dir: a.dir, ...bolt(order[(s.n - 1) % 6], 12) });
      } },
    secondary: { school: 'rite', form: 'Elemental Circle', name: 'Rite of the Five-Element Wheel', cd: 6, qi: 25, desc: 'A spinning pentagram rite for 5s that pulls beasts in and pulses all five elements in turn.',
      cast: a => a.zone({ pos: a.target, radius: 5.2, duration: 5, tick: 0.3, dmg: 8, pull: 1.8, cycle: order, style: 'array', sides: 5, els: order }) },
    ultimate: { school: 'monster', form: 'Swallowing', name: 'Gluttonous Devouring of the Valley', cd: 30, qi: 80, desc: 'Hunger opens over the target. Everything for forty paces rises into a darkening sky and is drawn into one point, the ground cracks in five colours, and then everything it has swallowed bursts.',
      cast: a => { a.flash(0xffffff, 0.15); a.vfx?.('maw', { pos: a.target, radius: 7, duration: 2.5 }); a.great({ kind: 'chaos', pos: a.target, radius: 36, dmg: 380 }); } },
  };
}

// --- Variant roots (one pure root that left the five phases: ice from water, wind from wood, thunder from fire) ----------
const VI = 'ice', VW = 'wind', VT = 'thunder';
const VARIANT_KITS = {
  ice: {
    title: 'Winter Immortal', motto: 'Water that has forgotten how to yield.',
    primary: T('mage', 'Icicle Lance', 0.34, 0, 'A six-sided lance of clear ice that passes through one beast into the next, chilling both, and bursts into crystals where it ends.',
      a => a.projectile({ dir: a.dir, style: 'icicle', speed: 34, dmg: 13, pierce: 1, slow: 0.35, range: 24, explode: { radius: 1.3, dmg: 5, style: 'shatter' }, els: [VI] })),
    secondary: T('guild', 'Moulded Ice Barricade', 6, 20, 'Mould the cold into a wall of ice crystals running down your aim. Everything it bursts up under is frozen solid, and it stands for 3s before it shatters.',
      a => a.line({ dir: a.dir, length: 14, count: 8, interval: 0.04, radius: 1.6, dmg: 16, freeze: 1.2, style: 'crystal', life: 3, els: [VI] })),
    ultimate: T('rite', 'Eternal Winter Descends', 20, 50, 'The cold of the high places comes down on the target. A glacier grows outward in rings of crystal, snow falls, every beast within ten paces slows to a crawl and then freezes solid, and then the glacier shatters.',
      a => { const at = a.target; a.vfx('glacier', { pos: at, radius: 9, duration: 4.5 });
        a.zone({ pos: at, radius: 10, duration: 4.5, tick: 0.4, dmg: 8, slow: 0.65, style: 'array', hidden: true, els: [VI] });
        [3, 6, 9].forEach((r, j) => a.after(0.3 + j * 0.35, api => api.wave({ from: at, arc: 360, speed: 18, range: r, dmg: 18, freeze: 0.8 + j * 0.4, style: 'wave', color: 0xd8f0ff, els: [VI] })));
        a.after(4.5, api => { api.explode({ pos: at, radius: 10, dmg: 120, freeze: 2.5, style: 'shatter', els: [VI], shake: 0.5 }); api.flash(0xe0f4ff, 0.1); }); }),
  },
  wind: {
    title: 'Wind Wanderer', motto: 'Nothing holds the wind, and the wind holds nothing back.',
    primary: T('grimoire', 'Wind Blade', 0.3, 0, 'A crescent of cut air that passes clean through four beasts and throws each one back.',
      a => { a.projectile({ dir: a.dir, style: 'windBlade', color: 0xc4f2dc, speed: 34, dmg: 11, pierce: 3, kb: 3, range: 22, els: [VW] }); a.vfx('gust', { dir: a.dir, length: 8, width: 1.5 }); }),
    secondary: T('mage', 'Riding the Gale', 5, 20, 'Ride a gust eleven paces down your aim, cutting through what you pass, while the air you leave behind bursts out to either side and hurls beasts away. The wind stays at your back for 4s.',
      a => { const p = a.pos, d = flat(a.dir); a.vfx('gust', { dir: a.dir, length: 14, width: 4 });
        a.dash({ dir: a.dir, dist: 11, duration: 0.22, dmg: 18, kb: 6, els: [VW] }); a.buff({ kind: 'haste', duration: 4 });
        for (const s of [-1, 1]) a.wave({ from: add(p, d, 5), dir: { x: -d.z * s, z: d.x * s, y: 0 }, arc: 120, speed: 20, range: 7, dmg: 12, kb: 10, style: 'dust', color: 0xd8f0e4, els: [VW] }); }),
    ultimate: T('monster', 'Heaven-Scouring Tempest', 20, 50, 'A tornado of dust and torn grass rises at the target and follows your aim for 8s. It strips the roofs, lifts halls whole, drags beasts into it and flings everything it holds when it dies.',
      a => a.great({ kind: 'spout', look: 'wind', pos: a.target, duration: 8, dmg: 14 })),
  },
  thunder: {
    title: 'Thunder Tribulation Lord', motto: 'Heaven tests the cultivator with lightning. You answer in kind.',
    primary: T('mage', 'Arc Bolt', 0.3, 0, 'A ball of lightning that leaps from beast to beast, stunning each for a breath and leaving it Charged.',
      a => a.projectile({ dir: a.dir, style: 'ballLightning', color: 0xb8a8ff, speed: 40, dmg: 11, bounce: 2, stun: 0.12, range: 22, els: [VT] })),
    secondary: T('guild', "Thunder God's Step", 5, 20, 'Become lightning for an instant: you strike ten paces down your aim, every beast along the path is shocked and stunned, and a bolt falls where you land. The lightning stays in your legs for 3s.',
      a => { const from = a.pos, d = flat(a.dir), to = add(from, d, 10);
        a.vfx('lightning', { from: { x: from.x, z: from.z }, to: { x: to.x, y: 1, z: to.z } });
        a.blink({ to, els: [VT], color: 0xc8b8ff });
        for (let i = 1; i <= 5; i++) a.explode({ pos: add(from, d, i * 2), radius: 1.6, dmg: 14, stun: 0.6, style: 'quiet', els: [VT] });
        a.explode({ pos: to, radius: 2.6, dmg: 22, stun: 0.5, style: 'thunder', els: [VT] }); a.buff({ kind: 'haste', duration: 3, amount: 0.45 }); }),
    ultimate: T('rite', 'Nine Heavens Tribulation', 22, 55, 'Storm clouds mass over the target and the tribulation falls: eight bolts strike among the beasts one after another, and the ninth, the heaviest, comes down on the centre and leaves a crater.',
      a => { const at = a.target; a.vfx('stormcloud', { pos: at, radius: 12, height: 24, duration: 4.6 });
        for (let i = 0; i < 8; i++) a.after(0.9 + i * 0.32, api => { const e = api.nearestN(at, 10, 8)[i]; api.explode({ pos: e ? { x: e.pos.x, z: e.pos.z } : around(at, 8), radius: 3, dmg: 48, stun: 0.8, style: 'thunder', els: [VT], shake: 0.25 }); });
        a.after(3.8, api => { api.explode({ pos: at, radius: 6, dmg: 170, stun: 1.5, style: 'thunder', big: true, els: [VT], shake: 0.6 }); api.flash(0xd8d0ff, 0.12); }); }),
  },
};
const VARIANT_FORMS = {
  'Icicle Lance': 'Piercing Ray', 'Moulded Ice Barricade': 'Moulding', 'Eternal Winter Descends': 'Super-Tier',
  'Wind Blade': 'Wind Spirit', 'Riding the Gale': 'Whirlwind', 'Heaven-Scouring Tempest': 'Storm',
  'Arc Bolt': 'Chain Lightning', "Thunder God's Step": 'Lightning Body', 'Nine Heavens Tribulation': 'Super-Tier',
};
for (const kit of Object.values(VARIANT_KITS)) for (const slot of ['primary', 'secondary', 'ultimate']) kit[slot].form = VARIANT_FORMS[kit[slot].name];
export { VARIANT_KITS };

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
    after: (t, fn) => fn(api), heal() {}, flash() {}, shake() {}, vfx() {}, nearest: () => null, nearestN: () => [] };
  for (const n of ['projectile', 'explode', 'zone', 'wave', 'strike', 'line', 'dash', 'shield', 'orbiters', 'summon', 'great', 'blink', 'buff', 'debuff']) api[n] = () => { used.add(n); };
  def.cast(api, {});
  if (used.has('dash') || used.has('shield') || used.has('orbiters') || used.has('blink') || used.has('buff')) return 'instant';
  return used.has('zone') ? 'steer' : 'gather';
}

// An ability with its accent: after it is cast, its own touch plays where it lands, on you, at your hand or down
// your aim (see accents.js).
function accented(s, els) {
  const ac = ACCENTS[s.name]; if (!ac) return s;
  const [kind, where] = ac, cast = s.cast;
  return { ...s, accent: kind, cast: (a, st) => {
    const r = cast(a, st), d = flat(a.dir), small = s.slot === 'primary';
    const pos = where === 'target' ? a.target : where === 'aim' ? add(a.pos, d, 7) : where === 'hand' ? add(a.pos, d, 1.2) : a.pos;
    a.vfx?.('accent', { kind, pos, dir: d, els, color: ELEMENTS[els[0]].color, size: small ? 0.6 : 1, delay: where === 'target' ? 0.35 : where === 'aim' ? 0.15 : 0 });
    return r;
  } };
}

// Kit for any combination of phases, with the slot keys and a stable identity.
export function kitFor(els) {
  const roots = sortRoots(els), key = rootKey(roots);
  let kit;
  if (roots.length === 1) kit = VARIANT_KITS[roots[0]] || SINGLE[roots[0]];
  else if (roots.length === 2) kit = DUAL_BY_KEY[key];
  else if (roots.length === 3) kit = tripleKit(roots);
  else if (roots.length === 4) kit = quadKit(roots);
  else kit = fiveKit();
  // One ability of every root is a ninja art (ninja.js), swapped in before the accents are laid on.
  const spells = spellbookFor(roots).map(ninjaize).map(s => accented(s, s.els));
  const slots = ['primary', 'secondary', 'ultimate'].map(slot => { const def = ninjaize({ ...kit[slot] });
    return accented({ slot, input: { primary: 'LMB', secondary: 'RMB', ultimate: 'Q' }[slot], ...def, qi: def.qi || 0, channel: channelOf(slot, def) }, roots); });
  return { key, roots, ...kit, spells, slots, arts: artsFor(roots, [...slots, ...spells]) };
}

export const DUAL_KEYS = Object.keys(DUAL_BY_KEY);
export { pairRelation, reactionOf };
