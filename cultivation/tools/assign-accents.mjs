// Regenerates src/accents.js: node cultivation/tools/assign-accents.mjs > cultivation/src/accents.js.tmp && mv cultivation/src/accents.js.tmp cultivation/src/accents.js
import { allRoots, variantRoots } from '../src/roots.js';
import { kitFor } from '../src/kits.js';
const BY_EL = {
  fire: ['emberRise', 'magmaCracks', 'ashFall', 'smokeRing', 'lanterns', 'lensFlare'],
  water: ['ripples', 'splashCrown', 'bubbles', 'rainSheet', 'mistBank'],
  wood: ['petals', 'vineCoil', 'leafSwirl', 'pollen', 'butterflies', 'lotus', 'thornBurst'],
  metal: ['sparkShower', 'glint', 'mirrorShards', 'bell', 'goldDust', 'orbitRings'],
  earth: ['debris', 'dustColumn', 'cracks', 'sandSwirl', 'pebbleHop'],
  ice: ['frostCreep', 'crystalRing', 'snowBurst', 'mistBank', 'glint'],
  wind: ['feathers', 'leafSwirl', 'sandSwirl', 'shockCone', 'speedLines'],
  thunder: ['staticArcs', 'starBurst', 'lensFlare', 'softPillar'],
};
const BY_SCHOOL = { mage: ['sigilFloat', 'starBurst', 'softPillar'], guild: ['glint', 'starBurst', 'shockCone'], grimoire: ['runeRise', 'butterflies', 'inkSplash'],
  monster: ['shadowTendrils', 'wisps', 'inkSplash'], rite: ['softPillar', 'orbitRings', 'sigilFloat'], cursed: ['shadowTendrils', 'inkSplash', 'wisps'] };
const SELF_ONLY = new Set(['orbitRings', 'speedLines', 'shockCone']);
function look(s) {
  const rec = new Set(), pos = [];
  const api = { pos: { x: 0, z: 0 }, dir: { x: 0, z: -1, y: 0 }, target: { x: 0, z: -8 }, potency: 1, after: (t, f) => f(api), heal() {}, flash() {}, shake() {},
    nearest: () => ({ pos: { x: 0.5, z: -7.5 } }), nearestN: () => [{ pos: { x: 0.5, z: -7.5 } }], vfx: k => { if (k !== 'accent') rec.add('fx:' + k); } };
  for (const n of ['projectile', 'explode', 'zone', 'wave', 'strike', 'line', 'dash', 'shield', 'orbiters', 'summon', 'great', 'blink']) api[n] = o => {
    rec.add(n + ':' + (o?.kind || o?.style || '-') + (o?.look ? '/' + o.look : '')); pos.push([n, o?.pos || o?.to]);
    if (o?.explode) rec.add('explode:' + (o.explode.style || 'small'));
    for (const k of ['onEnd', 'onImpact', 'onHit']) if (typeof o?.[k] === 'function') o[k](api, { x: 1, z: 1 });
    if (n === 'summon') o.act(api, { pos: { x: 0, z: -8 } }); if (n === 'orbiters' && o.shot) rec.add('projectile:' + o.shot.style); if (n === 'orbiters' && o.shotFor) rec.add('projectile:' + o.shotFor('fire').style);
    return n === 'zone' ? { pos: { x: 0, z: -8 } } : undefined; };
  s.cast(api, {});
  // Where its accent goes: where the ability lands, on you, or at your hand as it leaves.
  const far = pos.some(([n, q]) => q && Math.hypot(q.x, q.z) > 3 && n !== 'blink');
  const names = pos.map(p => p[0]);
  const where = far ? 'target' : names.some(n => ['dash', 'shield', 'orbiters', 'blink'].includes(n)) || (names.includes('zone') && !far) ? 'self' : names.some(n => ['wave', 'line'].includes(n)) ? 'aim' : 'hand';
  return { prims: [...rec].sort(), where };
}
const all = [];
for (const r of [...allRoots(), ...variantRoots()]) { const kit = kitFor(r); for (const s of [...kit.slots, ...kit.spells]) { const L = look(s); all.push({ root: r.join('+'), name: s.name, school: s.school, slot: s.slot || 'spell', els: s.els || kit.roots, ...L }); } }
const sig = a => a.prims.join(' ') + '|' + a.school + '|' + (a.accent || '');
const count = new Map(); for (const a of all) count.set(sig(a), (count.get(sig(a)) || 0) + 1);
const needs = all.filter(a => !a.prims.some(x => x.startsWith('fx:')) || count.get(sig(a)) > 1);
const used = new Map(), perRoot = new Map(), sigs = new Set(all.filter(a => !needs.includes(a)).map(sig));
for (const a of needs) {
  const els = [...new Set(a.els)], cands = [...new Set([...(els.includes('fire') && els.includes('water') ? ['steamPlume'] : []),...els.flatMap(e => BY_EL[e] || []), ...(BY_SCHOOL[a.school] || [])])].filter(k => a.where === 'self' || !SELF_ONLY.has(k));
  const inRoot = perRoot.get(a.root) || new Set();
  const order = cands.filter(k => !inRoot.has(k)).sort((x, y) => (used.get(x) || 0) - (used.get(y) || 0));
  const pick = order.find(k => !sigs.has(sig({ ...a, accent: k })));
  if (!pick) throw new Error('no accent for ' + a.name);
  a.accent = pick; used.set(pick, (used.get(pick) || 0) + 1); inRoot.add(pick); perRoot.set(a.root, inRoot); sigs.add(sig(a));
}
let out = `// Accents: the one touch of its own that each ability built from the shared pieces (projectiles, blasts, fields,
// falling swords) carries on top of them, so that no two abilities look the same. [effect, where it plays]:
// 'target' where the ability lands, 'self' on you, 'hand' at your hand as it leaves, 'aim' down your aim.
// Chosen to suit the ability's elements and school, never the same effect twice in one root's set of abilities.
// The effects themselves are the acc_* methods in schoolfx.js.
export const ACCENTS = {\n`;
let cur = '';
for (const a of needs) { if (a.root !== cur) { out += `  // ${a.root}\n`; cur = a.root; } out += `  ${JSON.stringify(a.name)}: ['${a.accent}', '${a.where}'],\n`; }
out += '};\n';
process.stdout.write(out);
console.error('assigned', needs.length, 'kinds used', used.size, 'max uses', Math.max(...used.values()));
console.error([...used.entries()].sort((a, b) => b[1] - a[1]).map(e => e.join(':')).join(' '));
