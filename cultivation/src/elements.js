// The Five Phases (五行): element data, the generating and overcoming cycles, and the reactions between marks.
// Pure data and functions: no Three.js, so the root and kit rules can be tested in Node.

export const ELEMENTS = {
  metal: { id: 'metal', name: 'Metal', glyph: '金', color: 0xf3e2a6, css: '#f3e2a6', ink: '#8a6d22', mark: 'Sundered', markDesc: 'takes +20% damage' },
  wood:  { id: 'wood',  name: 'Wood',  glyph: '木', color: 0x58e27a, css: '#58e27a', ink: '#3c7a45', mark: 'Entwined', markDesc: 'slowed, poisoned; hits heal you' },
  water: { id: 'water', name: 'Water', glyph: '水', color: 0x4fb6ff, css: '#4fb6ff', ink: '#2c6a90', mark: 'Chilled',  markDesc: 'slowed 35%' },
  fire:  { id: 'fire',  name: 'Fire',  glyph: '火', color: 0xff6a2b, css: '#ff6a2b', ink: '#b03f26', mark: 'Burning',  markDesc: 'takes damage over time' },
  earth: { id: 'earth', name: 'Earth', glyph: '土', color: 0xd8a157, css: '#d8a157', ink: '#86602f', mark: 'Shaken',   markDesc: 'knocked back, deals less damage' },
  // The variant phases (异灵根): one phase turned into something rarer. Each is a root on its own, never mixed.
  ice:     { id: 'ice',     name: 'Ice',     glyph: '冰', color: 0xa8e4ff, css: '#a8e4ff', ink: '#2f7aa6', mark: 'Frostbitten', markDesc: 'slowed by half', variant: 'water' },
  wind:    { id: 'wind',    name: 'Wind',    glyph: '风', color: 0xc4f2dc, css: '#c4f2dc', ink: '#3a8a68', mark: 'Buffeted',    markDesc: 'slowed, and knocked twice as far', variant: 'wood' },
  thunder: { id: 'thunder', name: 'Thunder', glyph: '雷', color: 0xc8b8ff, css: '#c8b8ff', ink: '#5a48b0', mark: 'Charged',     markDesc: 'a thunder hit on it arcs to the next beast', variant: 'fire' },
};

// Traditional listing order (金木水火土) for names and keys.
export const ORDER = ['metal', 'wood', 'water', 'fire', 'earth'];
// The variant phases, and the phase each grew out of (ice from water, wind from wood, thunder from fire).
export const VARIANTS = ['ice', 'wind', 'thunder'];
export const ALL = [...ORDER, ...VARIANTS];
export const isVariant = el => VARIANTS.includes(el);
export const baseOf = el => ELEMENTS[el]?.variant || el;
// Generating cycle (相生): Wood feeds Fire, Fire makes Earth, Earth bears Metal, Metal collects Water, Water nourishes Wood.
export const CYCLE = ['wood', 'fire', 'earth', 'metal', 'water'];

const at = el => CYCLE.indexOf(el);
export const generates = (a, b) => CYCLE[(at(a) + 1) % 5] === b;
// Overcoming cycle (相克): each phase overcomes the one two steps ahead in the generating cycle.
export const overcomes = (a, b) => CYCLE[(at(a) + 2) % 5] === b;

// A reaction fires when a hit of element `hit` lands on an enemy carrying the mark of element `mark`.
// Generating: the mark feeds the incoming phase. Overcoming: the incoming phase destroys the mark.
// Every unordered pair of phases has exactly one reacting direction, so any set of roots reacts with itself.
export const REACTIONS = {
  'wood>fire':   { id: 'wildfire', name: 'Wildfire',    kind: 'generate', desc: 'Burning spreads to every nearby enemy.' },
  'fire>earth':  { id: 'magma',    name: 'Magma',       kind: 'generate', desc: 'Leaves a pool of lava.' },
  'earth>metal': { id: 'orevein',  name: 'Ore Vein',    kind: 'generate', desc: 'Metal spikes erupt and sunder the area.' },
  'metal>water': { id: 'frost',    name: 'Frost Edge',  kind: 'generate', desc: 'Freezes the target solid.' },
  'water>wood':  { id: 'bloom',    name: 'Bloom',       kind: 'generate', desc: 'Roots the target and heals you.' },
  'fire>water':  { id: 'steam',    name: 'Steam Burst', kind: 'overcome', desc: 'Water quenches fire: a scalding explosion.' },
  'wood>metal':  { id: 'felling',  name: 'Felling',     kind: 'overcome', desc: 'Metal fells wood: heavy bonus damage.' },
  'earth>wood':  { id: 'uproot',   name: 'Uproot',      kind: 'overcome', desc: 'Wood parts earth: stuns the target.' },
  'water>earth': { id: 'mudslide', name: 'Mudslide',    kind: 'overcome', desc: 'Earth dams water: an area of crippling mud.' },
  'metal>fire':  { id: 'molten',   name: 'Molten',      kind: 'overcome', desc: 'Fire melts metal: an intense, lasting burn.' },
};

export const reactionOf = (mark, hit) => REACTIONS[`${mark}>${hit}`] || null;

// Order a set of phases so that each consecutive pair reacts (mark of one, hit of the next).
// The reaction relation is a tournament, so such an order always exists; insertion builds it.
export function reactionOrder(els) {
  const out = [];
  for (const el of sortRoots(els)) {
    let i = out.findIndex(o => reactionOf(el, o));
    if (i < 0) i = out.length;
    out.splice(i, 0, el);
  }
  return out;
}

export const sortRoots = els => [...new Set(els)].sort((a, b) => ALL.indexOf(a) - ALL.indexOf(b));
