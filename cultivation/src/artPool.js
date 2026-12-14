// Master Secret Arts catalog & per-root variable Secret Art assignment (integrated into each unit's kit).
import { sortRoots } from './elements.js';
import { rootKey } from './roots.js';

export const ARTS = [
  { id: 'volley', key: 'Digit1', n: '1', cn: '斉射', name: 'Hundred-Circle Barrage', school: 'mage', anime: 'Frieren', cd: 7, qi: 25, desc: 'The way a mage of the old wars fights: a fan of nine circles opens behind you and each fires a piercing ray at your aim, one after another.' },
  { id: 'breath', key: 'Digit2', n: '2', cn: '竜咆', name: "Slayer's Breath", school: 'guild', anime: 'Fairy Tail', cd: 9, qi: 30, desc: 'Breathe in your first element and roar it out for two seconds, steered by your aim: fire, a water jet, a gale of blades, spores or sand.' },
  { id: 'codex', key: 'Digit3', n: '3', cn: '魔典', name: 'Grimoire of Chained Runes', school: 'grimoire', anime: 'Black Clover', cd: 11, qi: 30, desc: 'Your grimoire opens at your side; twelve rune pages fly out, stick to rivals or the ground, and go off in a chain.' },
  { id: 'gourd', key: 'Digit4', n: '4', cn: '暴食', name: "Glutton's Maw", school: 'monster', anime: 'That Time I Got Reincarnated as a Slime', cd: 15, qi: 35, desc: 'A black orb of hunger opens over your shoulder and swallows rubble and foes for two seconds, then spits everything it swallowed where you aim.' },
  { id: 'tribulation', key: 'Digit5', n: '5', cn: '審判', name: 'Super-Tier: Ninefold Judgement', school: 'rite', anime: 'Overlord', cd: 26, qi: 60, desc: 'A super-tier rite: storm and three great rites gather over the target, nine bolts of judgement fall on it, then a pillar of light.' },
  { id: 'realm', key: 'Digit6', n: '6', cn: '領域', name: 'Realm of My Own', school: 'cursed', anime: 'Jujutsu Kaisen', cd: 32, qi: 70, desc: 'Seal the ground around you in a dome of your own realm for ten seconds: rivals inside are slowed, marked with all your elements and struck each second.' },
  { id: 'army', key: 'Digit7', n: '7', cn: '千影', name: 'Army of Shadow Doubles', school: 'ninja', anime: 'Naruto', cd: 18, qi: 45, desc: 'Cross your fingers in a seal and a dozen doubles of you burst out of smoke round you. Each runs down the target, strikes with your phases, and vanishes in smoke.' },
];

export const artCd = id => `art_${id}`;
const BY_ID = Object.fromEntries(ARTS.map(a => [a.id, a]));
const SCHOOL_ART = { mage: 'volley', guild: 'breath', grimoire: 'codex', monster: 'gourd', rite: 'tribulation', cursed: 'realm', ninja: 'army' };

// Hand-tuned variable Secret Art assignments for single, variant, and dual roots (1 to 2 arts each).
const SINGLE_ARTS = {
  fire: ['breath'],
  metal: ['volley'],
  wood: ['codex'],
  water: ['realm'],
  earth: ['gourd'],
  ice: ['realm'],
  wind: ['army'],
  thunder: ['tribulation'],
};
const DUAL_ARTS_RAW = {
  'metal+water': ['volley', 'realm'],
  'wood+water': ['codex'],
  'fire+wood': ['breath', 'codex'],
  'earth+fire': ['gourd'],
  'earth+metal': ['gourd', 'tribulation'],
  'metal+wood': ['army'],
  'earth+wood': ['codex', 'gourd'],
  'earth+water': ['realm', 'gourd'],
  'fire+water': ['breath', 'army'],
  'fire+metal': ['volley', 'breath'],
};
const DUAL_ARTS = Object.fromEntries(Object.entries(DUAL_ARTS_RAW).map(([k, v]) => [rootKey(k.split('+')), v]));

// Returns this unit's variable Secret Arts (1–3 arts), bound sequentially to keys 1..N inside its unified skill set.
export function artsFor(els, abilities = []) {
  const roots = sortRoots(els), key = rootKey(roots);
  let ids;
  if (roots.length === 1) {
    ids = SINGLE_ARTS[roots[0]] || ['volley'];
  } else if (roots.length === 2) {
    ids = DUAL_ARTS[key] || ['volley', 'breath'];
  } else if (roots.length === 5) {
    ids = ['volley', 'tribulation', 'realm'];
  } else {
    // Triple & Quad roots derive 1–2 Secret Arts from the schools present in their kit (variable per root!).
    const schoolOrder = [];
    for (const ab of abilities) {
      const id = ab?.school && SCHOOL_ART[ab.school];
      if (id && !schoolOrder.includes(id)) schoolOrder.push(id);
    }
    for (const r of roots) {
      const id = SINGLE_ARTS[r]?.[0];
      if (id && !schoolOrder.includes(id)) schoolOrder.push(id);
    }
    // Deterministic hash decides whether a triple gets 1 apex Secret Art or 2 tactical Secret Arts; quads get 2.
    let h = 0;
    for (let i = 0; i < key.length; i++) h = (h * 31 + key.charCodeAt(i)) >>> 0;
    const count = roots.length === 3 ? (h % 3 === 0 ? 1 : 2) : 2;
    if (count === 1) {
      // Single-art triples receive one of their heavier capstone Secret Arts.
      const heavy = schoolOrder.find(id => id === 'tribulation' || id === 'realm' || id === 'army' || id === 'gourd');
      ids = [heavy || schoolOrder[0] || 'tribulation'];
    } else {
      ids = schoolOrder.slice(0, 2);
      if (ids.length < 2) ids.push('volley');
    }
  }
  return ids.map((id, i) => ({
    ...BY_ID[id],
    slotIndex: i,
    key: `Digit${i + 1}`,
    n: String(i + 1),
    input: String(i + 1),
    els: [...roots],
  }));
}
