// The Ninja Way: one technique in every root's kit or book is a ninja art, after Naruto. These are original
// techniques in that spirit (hand seals and chakra, doubles in a puff of smoke, a spiralling sphere in the palm,
// summonings, sand, iron sand, ice mirrors, paper, clay, sealing walls, inner gates), retold in the five phases and
// the variant roots; none borrows a name from the story. Each replaces the ability named as its key, keeping its key
// binding, and draws its own look through api.vfx (schoolfx.js). No Three.js here, so the kits stay testable in Node.
import { ELEMENTS } from './elements.js';
import { add, fan, ring, around, rot } from './spells.js';

const flat = d => { const h = Math.hypot(d.x, d.z) || 1; return { x: d.x / h, z: d.z / h }; };
const col = e => ELEMENTS[e].color;
const N = (cn, name, form, desc, cast, extra = {}) => ({ cn, name, form, desc, cast, school: 'ninja', ...extra });
// Strike every beast in a list, one after another, through a hidden blast (the art brings its own look).
const hitEach = (a, list, o, gap = 0.12) => list.forEach((e, i) => a.after(i * gap, api => api.explode({ pos: { x: e.pos.x, z: e.pos.z }, style: 'quiet', ...o })));

export const NINJA = {
  // --- heavenly roots -------------------------------------------------------------------------------------------
  'Sword Wheel': N('手里剑', 'Shuriken Storm', 'Shuriken', 'A great four-bladed shuriken unfolds from your sleeve and is thrown spinning down your aim, through everything for thirty paces, while eight small stars fly after it at the nearest beasts.',
    a => { a.vfx?.('shurikenThrow', { pos: a.pos, dir: a.dir });
      a.projectile({ dir: a.dir, style: 'giantShuriken', speed: 26, dmg: 34, pierce: 99, range: 30, kb: 3, els: ['metal'] });
      fan(a.dir, 8, 50).forEach((d, i) => a.projectile({ dir: d, style: 'shuriken', speed: 34, dmg: 10, homing: 3, range: 24, delay: 0.15 + i * 0.04, els: ['metal'] })); }, { els: ['metal'] }),
  'Strangling Roots': N('树界', 'Birth of a Living Forest', 'Living Wood', 'Your palms meet and living trunks burst out of the ground round the target, thick as pillars, coiling over the beasts and pinning them while the forest stands.',
    a => { const at = a.target; a.vfx?.('woodForest', { pos: at, r: 6 });
      a.zone({ pos: at, radius: 6, duration: 3.5, tick: 0.5, dmg: 8, root: 1, hidden: true, els: ['wood'] }); a.explode({ pos: at, radius: 6, dmg: 26, stun: 0.8, style: 'quiet', els: ['wood'] }); }, { els: ['wood'] }),
  'Maelstrom': N('水龙', 'Water Dragon Torrent', 'Water Dragon', 'Water gathers in front of you and rears up as a dragon, coils once in the air and dives on the target, crashing over it and throwing beasts back.',
    a => { const at = a.target; a.vfx?.('waterDragon', { from: a.pos, to: at });
      a.after(0.9, api => { api.explode({ pos: at, radius: 4.8, dmg: 44, kb: 9, style: 'steam', els: ['water'], shake: 0.4 }); api.wave({ from: at, arc: 360, speed: 14, range: 7, dmg: 10, kb: 5, style: 'wave', els: ['water'] }); }); }, { els: ['water'] }),
  'Fire Lotus': N('豪火', 'Great Fire Breath', 'Fire Breath', 'A quick run of hand seals, a deep breath, and you breathe out a rolling ball of fire as tall as a house that burns its way down your aim and bursts.',
    a => { a.vfx?.('fireBreath', { dir: a.dir, big: 1 });
      a.projectile({ dir: a.dir, style: 'fireball', size: 3.4, speed: 15, dmg: 26, pierce: 99, range: 18, delay: 0.25, explode: { radius: 4.2, dmg: 34 }, els: ['fire'] }); }, { els: ['fire'] }),
  'Sand Burial': N('沙瀑', 'Desert Wave Burial', 'Sand Gourd', 'Sand pours from the ground and rolls out as a wave taller than you, breaks over the target and closes round everything there in a clenching fist of sand.',
    a => { const at = a.target; a.vfx?.('sandTsunami', { from: a.pos, to: at });
      a.wave({ dir: a.dir, arc: 60, speed: 16, range: 10, dmg: 12, kb: 3, style: 'dust', els: ['earth'] });
      a.zone({ pos: at, radius: 4.5, duration: 1.6, tick: 0.4, dmg: 5, slow: 0.8, pull: 2, hidden: true, els: ['earth'],
        onEnd: (api, p) => api.explode({ pos: p, radius: 4.5, dmg: 48, stun: 1, style: 'quiet', els: ['earth'], shake: 0.5 }) }); }, { els: ['earth'] }),
  'Moulded Thousand Lances': N('魔镜', 'Dome of Ice Mirrors', 'Ice Mirrors', 'Twelve tall mirrors of ice rise in a dome round the target. Your image flickers from mirror to mirror and needles of ice fly from every one of them into the middle.',
    a => { const at = a.target; a.vfx?.('iceMirrors', { pos: at, r: 5, life: 3 });
      a.zone({ pos: at, radius: 5, duration: 3, tick: 0.25, dmg: 5, slow: 0.5, hidden: true, els: ['ice'] });
      for (let i = 0; i < 24; i++) { const d = ring(12)[i % 12], from = add(at, d, 5); a.after(0.5 + i * 0.1, api => api.projectile({ from, height: 1.4 + (i % 3) * 0.6, dir: { x: -d.x, y: 0, z: -d.z }, style: 'shard', color: 0xe8f6ff, size: 0.6, speed: 40, dmg: 6, range: 10, els: ['ice'] })); } }, { els: ['ice'] }),
  'Vacuum Blades': N('风星', 'Spinning Wind Star', 'Wind Star', 'A whirring star of wind forms in your palm, shrieking as it spins. Thrown, it bursts where it lands into a sphere of countless tiny blades that grinds everything inside it.',
    a => { a.vfx?.('windStarForm', {});
      a.projectile({ dir: a.dir, style: 'windStar', speed: 22, dmg: 20, range: 22, delay: 0.3, els: ['wind'],
        onEnd: (api, p) => { api.vfx?.('windSphere', { pos: p, r: 4.5 }); api.zone({ pos: p, radius: 4.5, duration: 1.6, tick: 0.12, dmg: 4, pull: 3, hidden: true, els: ['wind'] }); api.explode({ pos: p, radius: 4.5, dmg: 30, kb: 6, style: 'quiet', els: ['wind'] }); } }); }, { els: ['wind'] }),
  'Page of the Thunder Gauntlets': N('千雷', 'Crackling Hand Thrust', 'Lightning Hand', 'Lightning gathers in your hand with the sound of a thousand crackles. You run through the beasts at a speed the eye cannot follow and drive the hand through the first one in your way.',
    a => { const d = flat(a.dir); a.vfx?.('lightningHand', { dir: d });
      a.dash({ dir: a.dir, dist: 11, duration: 0.2, dmg: 46, stun: 0.6, els: ['thunder'], style: 'flame' });
      a.after(0.22, api => api.explode({ pos: add(a.pos, d, 11), radius: 2.6, dmg: 30, stun: 0.5, style: 'thunder', els: ['thunder'] })); }, { els: ['thunder'] }),

  // --- dual roots -------------------------------------------------------------------------------------------------
  'Iron Avalanche': N('砂铁', 'Iron Sand Rain', 'Iron Sand', 'Black iron sand streams up out of the ground into a cloud over the target, then hardens into a thousand thorns and rains down.',
    a => { const at = a.target; a.vfx?.('ironSand', { pos: at, r: 5 });
      for (let i = 0; i < 14; i++) a.after(0.9 + i * 0.07, api => api.explode({ pos: around(at, 5), radius: 1.6, dmg: 14, style: 'quiet', els: i % 2 ? ['metal'] : ['earth'] })); }, { els: ['metal', 'earth'] }),
  'Molten Wheels': N('起爆', 'Exploding-Tag Kunai', 'Explosive Tags', 'Five kunai fly in a fan, each with a paper tag tied to its ring. They stick in the ground or in hide, the tags burn down for a breath, and then they all go off.',
    a => void a.vfx?.('kunaiThrow', {}) || fan(a.dir, 5, 40).forEach((d, i) => a.projectile({ dir: d, style: 'kunai', speed: 30, dmg: 8, range: 14, delay: i * 0.04, els: ['metal'],
      onEnd: (api, p) => { api.vfx?.('tagFuse', { pos: p, fuse: 0.7 }); api.after(0.7, b => b.explode({ pos: p, radius: 2.6, dmg: 26, style: 'fire', els: ['fire'], shake: 0.15 })); } })), { els: ['metal', 'fire'] }),
  'Water-Blade Sweep': N('雾隐', 'Hidden in the Mist', 'Hidden Mist', 'A thick white mist rolls out of you and over the ground for five seconds. You fade into it, and beasts lost in it are blind and cut again and again by blades they never see coming.',
    a => { const at = a.pos; a.vfx?.('hiddenMist', { pos: at, r: 9, life: 5 });
      a.zone({ pos: at, radius: 9, duration: 5, tick: 0.45, dmg: 9, slow: 0.35, hidden: true, els: ['metal'], debuff: { kind: 'blind', duration: 1.5 } }); a.buff({ kind: 'veil', duration: 5 }); }, { els: ['metal', 'water'] }),
  'Leaf-Blade Whirl': N('旋风', 'Leaf Whirlwind Kick', 'Body Arts', 'No seals at all: you drop low and spin into a sweeping kick so fast it lifts a whirlwind of leaves, knocking down everything round you, then follow it with a rising kick.',
    a => { a.vfx?.('spinKick', {});
      a.wave({ arc: 360, speed: 20, range: 5.5, dmg: 28, kb: 9, stun: 0.5, style: 'dust', els: ['wood'], shake: 0.3 });
      a.after(0.3, api => api.explode({ pos: add(api.pos, flat(api.dir), 2), radius: 2.4, dmg: 22, kb: 12, style: 'quiet', els: ['metal'] })); }, { els: ['metal', 'wood'] }),
  'Camphor Guardian': N('千手', 'Thousand Wooden Hands', 'Living Wood', 'Giant hands of living wood burst up out of the ground round the target, one after another, and slam down on whatever is under them.',
    a => { const at = a.target; a.vfx?.('woodHands', { pos: at, n: 6 });
      for (let i = 0; i < 6; i++) { const p = add(at, ring(6)[i], 3); a.after(0.75 + i * 0.16, api => api.explode({ pos: p, radius: 2.8, dmg: 30, stun: 0.7, kb: 4, style: 'quiet', els: i % 2 ? ['earth'] : ['wood'], shake: 0.2 })); } }, { els: ['wood', 'earth'] }),
  'Prairie Fire': N('凤仙', 'Scattered Fire Blossoms', 'Fire Breath', 'You breathe out a spray of small fireballs that scatter like blossoms, and in each one hides a shuriken that keeps going when the flame bursts.',
    a => { a.vfx?.('fireBreath', { dir: a.dir, big: 0.45 });
      fan(a.dir, 9, 60).forEach((d, i) => { a.projectile({ dir: d, style: 'fireball', size: 0.8, speed: 20, dmg: 10, range: 16, delay: 0.1 + i * 0.03, explode: { radius: 1.6, dmg: 9 }, els: ['fire'] });
        a.projectile({ dir: d, style: 'shuriken', speed: 24, dmg: 8, pierce: 2, range: 20, delay: 0.14 + i * 0.03, els: ['wood'] }); }); }, { els: ['wood', 'fire'] }),
  'Willow Lash': N('水分', 'Water Doubles', 'Doubles', 'Three doubles of you rise out of puddles at your feet, run at the nearest beasts and strike them twice each before they splash apart.',
    a => { const list = a.nearestN(a.pos, 18, 3) || []; a.vfx?.('waterDoubles', { n: 3, targets: list.map(e => ({ x: e.pos.x, z: e.pos.z })) });
      hitEach(a, list, { radius: 2, dmg: 22, kb: 3, els: ['water'] }, 0.05); a.after(0.45, api => hitEach(api, list, { radius: 2, dmg: 18, kb: 6, els: ['wood'] }, 0.05)); }, { els: ['wood', 'water'] }),
  'Mud Fists': N('土龙', 'Mud Dragon Volley', 'Earth Dragon', 'A dragon’s head of mud rears out of the ground in front of you and spits a volley of mud balls down your aim, each bursting and miring what it hits.',
    a => { const d = flat(a.dir), at = add(a.pos, d, 2.5); a.vfx?.('mudDragon', { pos: at, dir: d });
      for (let i = 0; i < 6; i++) a.after(0.45 + i * 0.12, api => api.projectile({ from: at, height: 3.2, dir: { ...rot(api.dir, (i % 3 - 1) * 8), y: 0.05 }, style: 'rock', color: 0x5a4430, size: 1.1, speed: 24, dmg: 14, range: 20, explode: { radius: 1.8, dmg: 8, slow: 0.5 }, els: i % 2 ? ['water'] : ['earth'] })); }, { els: ['water', 'earth'] }),
  'Boiling Geyser': N('蒸危', 'Steam-Armoured Rush', 'Steam Armour', 'Boiling steam bursts from your skin and wraps you like armour. You charge straight through the beasts, scalding everything you pass, and the steam blasts out when you stop.',
    a => { const d = flat(a.dir); a.vfx?.('steamArmour', { life: 0.6 });
      a.dash({ dir: a.dir, dist: 10, duration: 0.35, dmg: 24, kb: 5, els: ['water', 'fire'], style: 'flame' });
      a.after(0.37, api => api.explode({ pos: add(a.pos, d, 10), radius: 3.2, dmg: 22, style: 'steam', els: ['fire'] })); }),
  'Lava Fissure': N('熔遁', 'Spat Lava Globs', 'Lava Spit', 'You spit globs of molten rock that arc through the air, splash where they land and stay there burning, setting the grass alight.',
    a => { const at = a.target; for (let i = 0; i < 5; i++) { const to = around(at, 3.5); a.projectile({ lob: true, to, style: 'lava', size: 1.1, speed: 18, dmg: 0, delay: i * 0.08, els: [],
      onEnd: (api, p) => { api.vfx?.('lavaSplat', { pos: p }); api.zone({ pos: p, radius: 1.8, duration: 4, tick: 0.5, dmg: 7, hidden: true, els: ['fire'] }); api.explode({ pos: p, radius: 1.8, dmg: 16, style: 'lava', els: ['earth'] }); } }); } }, { els: ['fire', 'earth'] }),

  // --- triple roots -----------------------------------------------------------------------------------------------
  'Boulder Toss': N('爆粘', 'Exploding Clay Birds', 'Clay Art', 'You knead clay in your palms into five little white birds. They glide out, find the beasts and dive on them, and every one goes off like a shell.',
    a => { a.vfx?.('clayKnead', {});
      fan(a.dir, 5, 70).forEach((d, i) => a.projectile({ dir: { ...d, y: 0.25 }, style: 'clayBird', speed: 13, dmg: 6, homing: 2.2, range: 30, delay: 0.35 + i * 0.1, els: ['earth'],
        explode: { radius: 2.8, dmg: 30, style: 'fire', els: ['fire'] } })); }, { els: ['metal', 'fire', 'earth'] }),
  'Ice Lance Volley': N('晶牢', 'Hexagonal Crystal Prison', 'Crystal', 'Rose-violet crystal grows up out of the ground round every beast near the target in six-sided columns, sealing them inside, then shatters.',
    a => { const at = a.target, list = a.nearestN(at, 6, 6) || []; a.vfx?.('crystalPrison', { pos: at, targets: list.map(e => ({ x: e.pos.x, z: e.pos.z })) });
      a.explode({ pos: at, radius: 6, dmg: 20, stun: 2, style: 'quiet', els: ['earth'] }); a.after(2, api => api.explode({ pos: at, radius: 6, dmg: 36, style: 'quiet', els: ['metal'] })); }, { els: ['metal', 'earth'] }),
  'Quenching Strike': N('螺旋', 'Spiralling Sphere', 'Spiralling Sphere', 'Chakra in your palm is spun in every direction at once and pressed into a sphere that howls. You run in and drive it into the first beast; it grinds into it and blasts it away spinning.',
    a => { const d = flat(a.dir); a.vfx?.('sphere', { dir: d, hold: 0.35 });
      a.after(0.3, api => api.dash({ dir: d, dist: 7, duration: 0.2, dmg: 20, els: ['water'], style: 'flame' }));
      a.after(0.52, api => { const p = add(api.pos, d, 1.2); api.vfx?.('sphereBurst', { pos: p, dir: d }); api.explode({ pos: p, radius: 3.4, dmg: 56, kb: 16, style: 'quiet', els: ['metal', 'fire'], shake: 0.5 }); }); }, { els: ['metal', 'water', 'fire'] }),
  'Thorn Spiral': N('骨林', 'Forest of Ivory Spikes', 'Bone Forest', 'Ivory-white spikes, curved like tusks, burst up out of the ground in rings that spread out from you, impaling and throwing what they meet.',
    a => { a.vfx?.('boneForest', { pos: a.pos, r: 10 });
      a.wave({ arc: 360, speed: 12, range: 10, dmg: 26, stun: 0.7, kb: 3, style: 'quiet', els: ['metal'] }); }, { els: ['metal', 'wood', 'earth'] }),
  'Thrice-Strengthened Blast Mines': N('火线', 'Burning Wire Snare', 'Wire Fire', 'Shuriken trailing fine wire whip round the nearest beasts and bind them where they stand; then you breathe fire along the wires and it runs to every one of them.',
    a => { const list = a.nearestN(a.pos, 16, 5) || []; a.vfx?.('wireFire', { targets: list.map(e => ({ x: e.pos.x, z: e.pos.z })), delay: 0.6 });
      hitEach(a, list, { radius: 1.6, dmg: 8, stun: 1.2, els: ['metal'] }, 0.04); a.after(0.75, api => hitEach(api, list, { radius: 2.4, dmg: 32, els: ['fire'], style: 'fire' }, 0.06)); }, { els: ['metal', 'wood', 'fire'] }),
  'Crescent Sword Qi': N('鲛弹', 'Five Water Sharks', 'Water Shark', 'Five sharks of water burst from the ground at your feet and swim through the air at the beasts, jaws first, each crashing apart on the one it bites.',
    a => void a.vfx?.('sharkRise', { pos: a.pos }) || fan(a.dir, 5, 50).forEach((d, i) => a.projectile({ dir: d, style: 'waterShark', speed: 17, dmg: 22, homing: 2.5, range: 26, delay: i * 0.09, els: ['water'],
      explode: { radius: 2.2, dmg: 14, style: 'steam', kb: 4 } })), { els: ['water', 'metal'] }),
  'Seed Rain': N('口寄', 'Summoning: Mountain Salamander', 'Summoning', 'You bite your thumb, press your hand to the ground, and in a great burst of smoke a salamander as big as a hall lands on the target, crushing it, and breathes fire across the beasts before it goes.',
    a => { const at = a.target; a.vfx?.('salamander', { pos: at, dir: flat(a.dir), life: 3.4 });
      a.after(0.5, api => api.explode({ pos: at, radius: 5, dmg: 44, stun: 1, kb: 6, style: 'quiet', els: ['earth'], shake: 0.6 }));
      a.after(1.6, api => api.wave({ from: at, dir: api.dir, arc: 70, speed: 14, range: 11, dmg: 20, style: 'fire', els: ['fire'] })); }, { els: ['wood', 'fire', 'earth'] }),
  'Threefold Tide': N('瀑布', 'Great Waterfall', 'Water Wall', 'Water climbs out of the ground behind you into a wall as high as the hall roofs, hangs for a breath, then falls forward as a waterfall and floods out across the field.',
    a => { const d = flat(a.dir); a.vfx?.('waterfall', { pos: a.pos, dir: d });
      a.after(0.75, api => api.wave({ dir: d, arc: 110, speed: 15, range: 17, dmg: 30, kb: 10, style: 'wave', els: ['water'], shake: 0.5 })); }, { els: ['water', 'earth'] }),
  'Phoenix Feathers': N('纸蝶', 'Storm of Paper Butterflies', 'Paper', 'Your sleeves come apart into thousands of white paper sheets that fold themselves into butterflies, swarm the beasts round the target and wrap them, and then every sheet catches fire.',
    a => { const at = a.target; a.vfx?.('paperStorm', { from: a.pos, to: at, burn: 1.4 });
      a.zone({ pos: at, radius: 4.5, duration: 1.5, tick: 0.3, dmg: 4, slow: 0.7, hidden: true, els: ['wood'] });
      a.after(1.4, api => api.explode({ pos: at, radius: 4.5, dmg: 40, style: 'fire', els: ['fire'], shake: 0.3 })); }, { els: ['wood', 'fire'] }),
  'Stone Spire Row': N('溶雾', 'Melting Mist', 'Boil Mist', 'You breathe out a hot, sour mist that hangs over the ground ahead. Hide blisters and even stone softens in it, and beasts caught in it are slowed and burned.',
    a => { const d = flat(a.dir), at = add(a.pos, d, 6); a.vfx?.('acidMist', { from: a.pos, to: at, life: 4 });
      a.zone({ pos: at, radius: 5, duration: 4, tick: 0.4, dmg: 8, slow: 0.45, hidden: true, els: ['water', 'fire'] }); }, { els: ['water', 'fire', 'earth'] }),

  // --- quad roots and the five-phase root --------------------------------------------------------------------------
  'Forge-Sea Tide': N('影分身', 'Barrage of Shadow Doubles', 'Shadow Doubles', 'Four doubles of you appear in puffs of smoke, each rushes a different beast and beats it with a flurry of blows, then they vanish the way they came.',
    a => { const list = a.nearestN(a.pos, 20, 4) || []; a.vfx?.('shadowDoubles', { n: 4, targets: list.map(e => ({ x: e.pos.x, z: e.pos.z })) });
      for (let k = 0; k < 3; k++) a.after(0.35 + k * 0.18, api => hitEach(api, list, { radius: 1.8, dmg: 14, kb: k === 2 ? 8 : 1, els: [['metal', 'water', 'fire', 'earth'][k]] }, 0.03)); }),
  'Pyre Rampart': N('孔雀', 'Peacock of Burning Fists', 'Inner Gates', 'You force open an inner gate: steam pours off your skin, and you throw punches so fast the air ignites, a fan of burning fists spread out like a peacock’s tail. The gate stays open for 6s: you hit harder and move faster.',
    a => { a.vfx?.('innerGate', { life: 1.2 }); a.buff({ kinds: ['might', 'haste'], duration: 6, amount: 0.3 });
      for (let i = 0; i < 15; i++) a.after(0.2 + i * 0.04, api => api.projectile({ dir: rot(api.dir, -42 + (i * 37) % 84), style: 'fireball', size: 0.7, speed: 30, dmg: 9, range: 14, explode: { radius: 1.4, dmg: 7 }, els: i % 2 ? ['fire'] : ['metal'] })); }, ),
  'Cold Garden Cage': N('四柱', 'Four-Post Sealing Wall', 'Barrier Seal', 'Four posts drive themselves into the ground round the target and a shimmering violet wall stands between them for four seconds; beasts inside cannot get out, are sealed from spitting or casting, and are worn down.',
    a => { const at = a.target; a.vfx?.('sealBarrier', { pos: at, r: 5, life: 4 });
      a.zone({ pos: at, radius: 5, duration: 4, tick: 0.5, dmg: 7, root: 0.6, pull: 1.5, hidden: true, els: ['metal', 'earth'], debuff: { kind: 'silence', duration: 2 } }); }),
  'Storm Step': N('飞雷', 'Marked-Kunai Flash', 'Space-Time Mark', 'You throw three marked kunai at the nearest beasts and flash to each mark in turn, a streak of yellow light, cutting as you arrive.',
    a => { const near = (a.nearestN(a.pos, 20, 3) || []).map(e => ({ x: e.pos.x, z: e.pos.z })), list = near.length ? near : [a.target], start = a.pos;
      a.vfx?.('kunaiFlash', { from: start, targets: list });
      list.forEach((p, i) => a.after(0.2 + i * 0.18, api => { api.blink({ to: { x: p.x + 1.2, z: p.z + 1.2 }, color: 0xffe066, els: ['metal'], invuln: 0.3 }); api.explode({ pos: p, radius: 2.2, dmg: 30, kb: 4, style: 'quiet', els: [['metal', 'wood', 'water'][i % 3]] }); })); }),
  'Spore Meadow': N('仙术', 'Nature-Energy Kata', 'Sage Arts', 'You stand still for a moment and the qi of the land flows into you, ringing your eyes with gold. Then you strike the air, and the force of nature itself hits everything ahead of you, twice. The stillness stays with you for 8s: qi flows twice as fast.',
    a => { const d = flat(a.dir); a.vfx?.('sageKata', { dir: d, life: 1.2 }); a.buff({ kind: 'focus', duration: 8 });
      a.after(0.55, api => api.wave({ dir: d, arc: 70, speed: 26, range: 11, dmg: 30, kb: 8, style: 'quiet', els: ['wood'], shake: 0.3 }));
      a.after(0.9, api => api.wave({ dir: d, arc: 70, speed: 26, range: 13, dmg: 30, kb: 10, style: 'quiet', els: ['earth'], shake: 0.4 })); }),
  'Page of the Five Weapons': N('兽玉', "Beast's Black Orb", 'Beast Orb', 'Five streams of colour pour together in front of you into a single orb so dense it turns black. It is fired down your aim, and where it lands it bursts in a dome that levels the ground.',
    a => { a.vfx?.('beastOrbForm', { dir: flat(a.dir), life: 0.8 });
      a.projectile({ dir: a.dir, style: 'beastOrb', speed: 20, dmg: 30, range: 30, delay: 0.8, els: ['metal', 'wood', 'water', 'fire', 'earth'],
        onEnd: (api, p) => { api.vfx?.('beastBlast', { pos: p, r: 8 }); api.explode({ pos: p, radius: 8, dmg: 90, kb: 14, style: 'quiet', els: ['metal', 'wood', 'water', 'fire', 'earth'], shake: 1 }); } }); }, { els: ['metal', 'wood', 'water', 'fire', 'earth'] }),
};

// Swap in the ninja art for the ability it replaces; everything else passes through unchanged.
export function ninjaize(s) {
  const n = NINJA[s.name]; if (!n) return s;
  return { ...s, ...n, els: n.els || s.els, replaces: s.name };
}
