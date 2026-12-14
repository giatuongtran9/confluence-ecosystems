// The Secret Arts: seven techniques on keys 1-7, open to every root.
import test from 'node:test';
import assert from 'node:assert/strict';
import { ARTS, Arts, artCd } from '../cultivation/src/arts.js';

test('seven secret arts on keys 1 to 7, each with its own cooldown key', () => {
  assert.equal(ARTS.length, 7);
  assert.deepEqual(ARTS.map(a => a.key), ['Digit1', 'Digit2', 'Digit3', 'Digit4', 'Digit5', 'Digit6', 'Digit7']);
  assert.deepEqual(ARTS.map(a => a.n), ['1', '2', '3', '4', '5', '6', '7']);
  assert.equal(new Set(ARTS.map(a => artCd(a.id))).size, 7);
});

test('every art has a name, glyphs, a description, a cooldown, a qi cost and an implementation', () => {
  for (const a of ARTS) {
    assert.ok(a.name && a.cn && a.desc, a.id);
    assert.ok(a.cd > 0 && a.qi > 0 && a.qi <= 100, a.id);
    assert.equal(typeof Arts.prototype[`${a.id}Start`], 'function', `${a.id}Start`);
    assert.equal(typeof Arts.prototype[`${a.id}Update`], 'function', `${a.id}Update`);
  }
});

test('the bigger arts cost more and cool down longer', () => {
  const by = id => ARTS.find(a => a.id === id);
  for (const small of ['volley', 'breath', 'codex']) for (const big of ['tribulation', 'realm']) {
    assert.ok(by(big).qi > by(small).qi && by(big).cd > by(small).cd, `${big} > ${small}`);
  }
});

test('secret arts are variable and integrated per root (1-3 per unit, never all 7)', async () => {
  const { allRoots, variantRoots } = await import('../cultivation/src/roots.js');
  const { kitFor } = await import('../cultivation/src/kits.js');
  const counts = new Set(), sets = new Set();
  for (const r of [...allRoots(), ...variantRoots()]) {
    const kit = kitFor(r);
    assert.ok(Array.isArray(kit.arts) && kit.arts.length >= 1 && kit.arts.length <= 3, `${r} has 1-3 integrated arts`);
    assert.deepEqual(kit.arts.map(a => a.input), kit.arts.map((_, i) => String(i + 1)));
    assert.equal(new Set(kit.arts.map(a => a.id)).size, kit.arts.length, `${r} has no duplicate art`);
    counts.add(kit.arts.length);
    sets.add(kit.arts.map(a => a.id).join('+'));
  }
  assert.deepEqual([...counts].sort(), [1, 2, 3], 'units vary across 1, 2, and 3 integrated secret arts');
  assert.ok(sets.size >= 10, `expected rich variety of secret art sets, got ${sets.size}`);
});
