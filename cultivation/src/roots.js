// Spirit roots (灵根): every combination of one to five phases, its tier and its passive.
import { ELEMENTS, ORDER, CYCLE, VARIANTS, isVariant, generates, overcomes, sortRoots } from './elements.js';

export const TIERS = {
  1: { count: 1, name: 'Heavenly Root',   cn: '天灵根',   potency: 1.5,  blurb: 'One pure phase. The rarest talent: every technique strikes at full purity.' },
  2: { count: 2, name: 'Dual Root',       cn: '双灵根',   potency: 1.25, blurb: 'Two phases bound together. Their bond shapes every technique.' },
  3: { count: 3, name: 'Triple Root',     cn: '三灵根',   potency: 1.1,  blurb: 'Heaven, Earth and Man. Three phases woven into formations.' },
  4: { count: 4, name: 'Quad Root',       cn: '四灵根',   potency: 1.0,  blurb: 'The Four Symbols. Broad but diluted; the missing phase leaves a gap in the cycle.' },
  5: { count: 5, name: 'Five-Phase Root', cn: '五行灵根', potency: 0.9,  blurb: 'Called trash talent by the sects. Complete the cycle and it becomes Primordial Chaos.' },
  v: { count: 1, name: 'Variant Root',    cn: '异灵根',   potency: 1.5,  blurb: 'One phase turned into something rarer: ice out of water, wind out of wood, thunder out of fire. Rarer than a heavenly root, and it mixes with nothing.' },
};
// The three variant roots, each a root of one variant phase.
export const variantRoots = () => VARIANTS.map(v => [v]);
export const tierOf = els => (els.length === 1 && isVariant(els[0]) ? TIERS.v : TIERS[els.length]);

export const rootKey = els => sortRoots(els).join('+');
export const rootGlyphs = els => sortRoots(els).map(e => ELEMENTS[e].glyph).join('');

// Every non-empty subset of the five phases: 5 + 10 + 10 + 5 + 1 = 31 roots.
export function allRoots() {
  const out = [];
  for (let mask = 1; mask < 32; mask++) out.push(ORDER.filter((_, i) => mask & (1 << i)));
  return out.sort((a, b) => a.length - b.length || ORDER.indexOf(a[0]) - ORDER.indexOf(b[0]) || rootKey(a).localeCompare(rootKey(b)));
}

// Relation of a pair: generating (harmony) or overcoming (conflict), with the leading phase first.
export function pairRelation(a, b) {
  if (generates(a, b)) return { kind: 'generate', from: a, to: b };
  if (generates(b, a)) return { kind: 'generate', from: b, to: a };
  if (overcomes(a, b)) return { kind: 'overcome', from: a, to: b };
  return { kind: 'overcome', from: b, to: a };
}

// Three phases are harmonious when they are consecutive in the generating cycle (two generating links).
export function isHarmonious(els) {
  const idx = els.map(e => CYCLE.indexOf(e)).sort((x, y) => x - y);
  for (let start = 0; start < 5; start++) if ([0, 1, 2].every(k => idx.includes((start + k) % 5))) return true;
  return false;
}

// Each variant root has a passive of its own.
const VARIANT_PASSIVE = {
  ice: { name: 'Absolute Cold', desc: 'Frozen beasts take 40% more damage, and every freeze lasts half again as long.', frozenDmg: 1.4, freezeMul: 1.5 },
  wind: { name: 'Riding the Wind', desc: 'You move 30% faster, and everything you knock back flies half again as far.', moveMul: 1.3, kbMul: 1.5 },
  thunder: { name: 'Tribulation Body', desc: 'A thunder hit on a Charged beast arcs to two more, and stunned beasts take 25% more damage.', arcs: 2, stunDmg: 1.25 },
};

export function passiveFor(els) {
  if (els.length === 1 && isVariant(els[0])) return { ...VARIANT_PASSIVE[els[0]], potency: TIERS.v.potency };
  const n = els.length, potency = TIERS[n].potency;
  if (n === 1) return { name: 'Purity', desc: `Techniques deal ${Math.round((potency - 1) * 100)}% more damage and marks last longer.`, potency };
  if (n === 2) {
    const rel = pairRelation(els[0], els[1]);
    return rel.kind === 'generate'
      ? { name: 'Mutual Generation', desc: `${ELEMENTS[rel.from].name} feeds ${ELEMENTS[rel.to].name}: every reaction restores 6 qi and 3 health.`, potency, reactionQi: 6, reactionHeal: 3 }
      : { name: 'Mutual Restraint', desc: `${ELEMENTS[rel.from].name} overcomes ${ELEMENTS[rel.to].name}: reactions deal 60% more damage.`, potency, reactionDmg: 1.6 };
  }
  if (n === 3) return { name: 'Three Talents', desc: 'Reactions restore 4 qi and can trigger twice as often on the same enemy.', potency, reactionQi: 4, reactionIcd: 0.25 };
  if (n === 4) {
    const missing = ORDER.find(e => !els.includes(e));
    return { name: 'Four Symbols', desc: `Qi flows 50% faster. Lacking ${ELEMENTS[missing].name}, the cycle is broken there.`, potency, qiRegen: 1.5, reactionQi: 3 };
  }
  return { name: 'Endless Cycle', desc: 'Every reaction shortens all cooldowns by 0.3s and restores 2 qi.', potency, reactionCdr: 0.3, reactionQi: 2 };
}

export function describeRoot(els) {
  const roots = sortRoots(els), tier = tierOf(roots);
  return { key: rootKey(roots), roots, tier, glyphs: rootGlyphs(roots), passive: passiveFor(roots), label: roots.map(e => ELEMENTS[e].name).join('·') };
}
