'use strict';
// Spirit Root Trial: every combination of the five phases has a full kit, and the reaction rules hold.
const test = require('node:test'), assert = require('node:assert/strict');
const load = () => Promise.all(['elements', 'roots', 'kits'].map(m => import(`../cultivation/src/${m}.js`)));

// A stand-in for the combat api that records every primitive a technique asks for.
function mockApi() {
  const calls = [], rec = name => o => { calls.push([name, o]); for (const k of ['onEnd', 'onImpact', 'onHit']) if (typeof o?.[k] === 'function') o[k](api, { x: 1, z: 1 }); if (name === 'summon') o.act(api, { pos: { x: 0, z: 0 } }); };
  const api = { pos: { x: 0, z: 0 }, dir: { x: 0, z: -1 }, target: { x: 0, z: -8 }, potency: 1, calls,
    after: (t, fn) => { calls.push(['after', t]); fn(api); }, heal: () => {}, flash: () => {}, shake: () => {}, vfx: () => {},
    nearest: () => ({ pos: { x: 2, z: 2 } }), nearestN: () => [{ pos: { x: 2, z: 2 } }] };
  for (const n of ['projectile', 'explode', 'zone', 'wave', 'strike', 'line', 'dash', 'shield', 'orbiters', 'summon', 'great', 'blink', 'buff', 'debuff']) api[n] = rec(n);
  return api;
}

test('there are 31 spirit roots: 5 heavenly, 10 dual, 10 triple, 5 quad, 1 five-phase', async () => {
  const [, R] = await load(), roots = R.allRoots();
  assert.equal(roots.length, 31);
  assert.deepEqual([1, 2, 3, 4, 5].map(n => roots.filter(r => r.length === n).length), [5, 10, 10, 5, 1]);
  assert.equal(new Set(roots.map(R.rootKey)).size, 31);
});

test('every root has a primary, secondary and ultimate that cast without errors', async () => {
  const [, R, K] = await load();
  for (const r of R.allRoots()) {
    const kit = K.kitFor(r);
    assert.ok(kit.title && kit.motto, `${r} has a title`);
    assert.deepEqual(kit.slots.map(s => s.input), ['LMB', 'RMB', 'Q']);
    const state = {};
    for (const s of kit.slots) {
      assert.ok(s.name && s.desc && s.cd > 0, `${r} ${s.slot} is described`);
      for (let i = 0; i < 6; i++) { const api = mockApi(); s.cast(api, state); assert.ok(api.calls.length > 0, `${r} ${s.slot} does something`); }
    }
  }
});

test('all ten dual roots are hand-built and every triple has its own name', async () => {
  const [, R, K] = await load();
  assert.equal(K.DUAL_KEYS.length, 10);
  for (const r of R.allRoots().filter(x => x.length === 2)) assert.ok(K.DUAL_KEYS.includes(R.rootKey(r)), r.join('+'));
  const triples = R.allRoots().filter(x => x.length === 3).map(r => K.kitFor(r).title);
  assert.equal(new Set(triples).size, 10);
});

test('each pair of phases reacts in exactly one direction, following the two cycles', async () => {
  const [E] = await load();
  let gen = 0, over = 0;
  for (const a of E.ORDER) for (const b of E.ORDER) {
    if (a >= b) continue;
    const ab = E.reactionOf(a, b), ba = E.reactionOf(b, a);
    assert.ok(!!ab !== !!ba, `${a}/${b}`);
    const r = ab || ba; r.kind === 'generate' ? gen++ : over++;
  }
  assert.deepEqual([gen, over], [5, 5]);
  assert.equal(E.reactionOf('fire', 'water').name, 'Steam Burst'); // water hitting a burning enemy
  assert.equal(E.reactionOf('wood', 'fire').name, 'Wildfire');
});

test('reactionOrder chains every consecutive pair into a reaction', async () => {
  const [E, R] = await load();
  for (const r of R.allRoots().filter(x => x.length > 1)) {
    const o = E.reactionOrder(r);
    assert.equal(o.length, r.length);
    for (let i = 1; i < o.length; i++) assert.ok(E.reactionOf(o[i - 1], o[i]), `${o.join('>')}`);
  }
});

test('purer roots have higher potency', async () => {
  const [, R] = await load();
  const pot = [1, 2, 3, 4, 5].map(n => R.TIERS[n].potency);
  assert.deepEqual([...pot].sort((a, b) => b - a), pot);
});

test('techniques are held: left click gathers, Q charges, right click gathers, steers or goes off at once', async () => {
  const [, R, K] = await load();
  for (const r of R.allRoots()) {
    const [p, s, u] = K.kitFor(r).slots;
    assert.equal(p.channel, 'gather', r.join('+')); assert.equal(u.channel, 'charge', r.join('+'));
    assert.ok(['gather', 'steer', 'instant'].includes(s.channel), r.join('+'));
    assert.ok(K.CHANNELS[s.channel]);
  }
  const sec = r => K.kitFor(r).slots[1].channel;
  assert.equal(sec(['fire']), 'instant');            // Phoenix Dash
  assert.equal(sec(['earth']), 'instant');           // Stone Skin
  assert.equal(sec(['earth', 'water']), 'steer');    // Swamp
  assert.equal(sec(['metal', 'water', 'fire']), 'steer'); // Steam Veil
  assert.equal(sec(['wood', 'fire', 'earth']), 'gather'); // Kiln Wall
  assert.equal(sec(['metal', 'wood', 'water', 'fire']), 'instant'); // Storm Step
  assert.equal(sec(['metal']), 'gather');            // Sword Fan
});

test('every root has its own spellbook on E, F, C, X (and Z for the five phases), and every spell casts', async () => {
  const [, R, K] = await load(), books = [];
  for (const r of R.allRoots()) {
    const kit = K.kitFor(r), want = r.length === 5 ? 5 : 4;
    assert.equal(kit.spells.length, want, `${r} has ${want} spells`);
    assert.deepEqual(kit.spells.map(s => s.input), ['E', 'F', 'C', 'X', 'Z'].slice(0, want));
    for (const s of kit.spells) {
      assert.ok(s.name && s.cn && s.desc && s.cd > 0 && s.qi > 0 && s.qi <= 50, `${r} ${s.name} is described`);
      assert.ok(s.els.length && s.els.every(e => r.includes(e)), `${r} ${s.name} is of its own phases`);
      for (let i = 0; i < 3; i++) { const api = mockApi(); s.cast(api, {}); assert.ok(api.calls.length > 0, `${r} ${s.name} does something`); }
    }
    assert.equal(new Set(kit.spells.map(s => s.name)).size, want, `${r} has no spell twice`);
    books.push(kit.spells.map(s => s.name).sort().join('|'));
  }
  assert.equal(new Set(books).size, 31, 'no two roots share a spellbook');
});

test('125 spells, each in exactly one book, and every spell belongs to one of the seven schools', async () => {
  const [, R, K] = await load(), S = await import('../cultivation/src/spells.js'), use = {};
  assert.deepEqual(S.SPELL_COUNTS, { phase: 20, pair: 20, triple: 10, new: 70, variant: 15 });
  assert.equal(Object.keys(S.SCHOOLS).length, 7);
  for (const r of R.allRoots()) for (const s of K.kitFor(r).spells) {
    use[s.name] = (use[s.name] || 0) + 1;
    assert.ok(S.SCHOOLS[s.school] && s.form, `${s.name} has a school and a form`);
  }
  assert.equal(Object.keys(use).length, 125);
  assert.equal(Math.max(...Object.values(use)), 1, 'no spell is in two books');
  // No book has two spells of the same school.
  for (const r of R.allRoots()) { const sc = K.kitFor(r).spells.map(s => s.school); assert.equal(new Set(sc).size, sc.length, r.join('+')); }
  assert.deepEqual(K.kitFor(['fire']).spells.map(s => s.name), ['Great Fire Breath', 'Meteor Shower', 'Dome of Black Flame', 'Rite of the Inner Furnace']);
  // Each school is many kinds of magic, not one: at least five forms each, and the curse arts seal many kinds of realm.
  const forms = {};
  for (const r of R.allRoots()) for (const s of [...K.kitFor(r).spells, ...K.kitFor(r).slots]) if (s.school) (forms[s.school] ||= new Set()).add(s.form);
  for (const k of Object.keys(S.SCHOOLS)) assert.ok(forms[k].size >= 5, `${k} has ${forms[k].size} forms`);
  assert.ok([...forms.cursed].filter(f => f.startsWith('Realm')).length >= 6, 'six kinds of sealed realm');
  assert.deepEqual(K.kitFor(['water', 'fire']).spells.slice(0, 2).map(s => s.name), ['Steam Cannon', 'Boiling Rain']);
});

test('every skill of every root is its own: no technique or spell appears for two roots', async () => {
  const [, R, K] = await load(), seen = new Map();
  for (const r of R.allRoots()) for (const s of [...K.kitFor(r).slots, ...K.kitFor(r).spells]) {
    assert.ok(!seen.has(s.name), `${s.name} is in both ${seen.get(s.name)} and ${r.join('+')}`);
    seen.set(s.name, r.join('+'));
  }
  assert.equal(seen.size, 31 * 3 + 30 * 4 + 5);
  // The triple and quad techniques are drawn from the schools too.
  const S = await import('../cultivation/src/spells.js');
  for (const r of R.allRoots().filter(x => x.length === 3 || x.length === 4)) for (const s of K.kitFor(r).slots) assert.ok(S.SCHOOLS[s.school], `${r} ${s.name}`);
});

test('every look a spell asks for is drawn by its school, and every school has a signature', async () => {
  const [, R, K] = await load(), { SchoolFX } = await import('../cultivation/src/schoolfx.js');
  const kinds = new Set();
  for (const r of R.allRoots()) for (const s of K.kitFor(r).spells) {
    const api = mockApi(); api.vfx = (k, o) => { kinds.add(k); assert.ok(o && typeof o === 'object', `${s.name} ${k}`); };
    s.cast(api, {});
  }
  assert.ok(kinds.size >= 30, `only ${kinds.size} kinds of effect`);
  for (const k of kinds) assert.equal(typeof SchoolFX.prototype[`fx_${k}`], 'function', `no effect '${k}'`);
  const src = SchoolFX.prototype.sign.toString();
  for (const school of Object.keys(K.SCHOOLS)) assert.ok(src.includes(`case '${school}'`), `${school} casts in its own way`);
});

test('three variant roots, ice, wind and thunder: pure single roots with their own kit, book of five, mark and passive', async () => {
  const [El, R, K] = await load(), S = await import('../cultivation/src/spells.js'), { SchoolFX } = await import('../cultivation/src/schoolfx.js');
  const vs = R.variantRoots(), seen = new Set();
  assert.deepEqual(vs, [['ice'], ['wind'], ['thunder']]);
  for (const r of R.allRoots()) for (const s of [...K.kitFor(r).slots, ...K.kitFor(r).spells]) seen.add(s.name);
  for (const r of vs) {
    const el = El.ELEMENTS[r[0]], kit = K.kitFor(r), pas = R.passiveFor(r);
    assert.ok(el.mark && el.markDesc && El.isVariant(r[0]) && El.CYCLE.includes(el.variant), `${r} is a variant of a phase`);
    assert.equal(R.tierOf(r).cn, '异灵根');
    assert.ok(pas.name && pas.desc && pas.potency >= 1.5, `${r} has its passive`);
    assert.ok(kit.title && kit.motto && kit.slots.length === 3 && kit.spells.length === 5, `${r} has a full kit and a book of five`);
    assert.equal(new Set(kit.spells.map(s => s.school)).size, 5, `${r}'s book is five different schools`);
    for (const s of [...kit.slots, ...kit.spells]) {
      assert.ok(S.SCHOOLS[s.school] && s.form && s.desc.length > 40, `${s.name} has a school, a form and a description`);
      assert.ok(!seen.has(s.name), `${s.name} is used by another root`); seen.add(s.name);
      const kinds = [], api = mockApi(); api.vfx = k => kinds.push(k);
      s.cast(api, {}); assert.ok(api.calls.length > 0, `${s.name} does something`);
      for (const k of kinds) assert.equal(typeof SchoolFX.prototype[`fx_${k}`], 'function', `no effect '${k}'`);
      for (const [, o] of api.calls) if (o && o.els) assert.ok(o.els.every(e => e === r[0]), `${s.name} stays pure ${r[0]}`);
    }
  }
  assert.equal(seen.size, 31 * 3 + 30 * 4 + 5 + 3 * 8, 'every one of the 242 skills is its own');
  // The new realism: lightning, glaciers, gusts, storm clouds and real ice crystals exist as effects.
  for (const k of ['lightning', 'stormcloud', 'glacier', 'iceblock', 'snow', 'gust', 'cyclones', 'spire', 'frostbreath', 'tornado']) assert.equal(typeof SchoolFX.prototype[`fx_${k}`], 'function', k);
  for (const m of ['light', 'scar', 'crystals', 'shards']) assert.equal(typeof SchoolFX.prototype[m], 'function', m);
});

test('every ability is drawn from an anime school: all techniques of all 34 roots, every spell and every Secret Art', async () => {
  const [, R, K] = await load(), S = await import('../cultivation/src/spells.js'), { SchoolFX } = await import('../cultivation/src/schoolfx.js');
  for (const k of Object.keys(S.SCHOOLS)) assert.ok(S.SCHOOLS[k].anime, `${k} names its anime`);
  for (const r of [...R.allRoots(), ...R.variantRoots()]) for (const s of [...K.kitFor(r).slots, ...K.kitFor(r).spells]) {
    assert.ok(S.SCHOOLS[s.school] && s.form, `${r.join('+')} ${s.name} has a school and a form`);
    const api = mockApi(), kinds = []; api.vfx = k => kinds.push(k); s.cast(api, {});
    for (const k of kinds) assert.equal(typeof SchoolFX.prototype[`fx_${k}`], 'function', `${s.name}: no effect '${k}'`);
  }
});

test('no two of the 242 abilities look the same, and each has an effect of its own', async () => {
  const [, R, K] = await load(), { SchoolFX } = await import('../cultivation/src/schoolfx.js'), seen = new Map();
  for (const r of [...R.allRoots(), ...R.variantRoots()]) {
    const kit = K.kitFor(r), accents = new Set();
    for (const s of [...kit.slots, ...kit.spells]) {
      const rec = new Set(), api = mockApi();
      api.vfx = (k, o) => { rec.add(k === 'accent' ? 'accent:' + o.kind : 'fx:' + k); if (k === 'accent') assert.equal(typeof SchoolFX.prototype[`acc_${o.kind}`], 'function', `${s.name}: no accent '${o.kind}'`); };
      s.cast(api, {});
      for (const [n, o] of api.calls) if (n !== 'after') rec.add(n + ':' + (o?.kind || o?.style || '-') + (o?.look ? '/' + o.look : ''));
      assert.ok([...rec].some(x => x.startsWith('fx:') || x.startsWith('accent:')), `${s.name} has an effect of its own`);
      const key = [...rec].sort().join(' ') + '|' + s.school;
      assert.ok(!seen.has(key), `${s.name} looks exactly like ${seen.get(key)}`); seen.set(key, s.name);
      if (s.accent) { assert.ok(!accents.has(s.accent), `${r.join('+')} uses the accent ${s.accent} twice`); accents.add(s.accent); }
    }
  }
  assert.equal(seen.size, 242);
});

test('the Ninja Way (Naruto) is a seventh school: one original ninja art in every one of the 34 roots, each with its own effects, and a seventh Secret Art', async () => {
  const [, R, K] = await load(), S = await import('../cultivation/src/spells.js'), { SchoolFX } = await import('../cultivation/src/schoolfx.js');
  const { NINJA } = await import('../cultivation/src/ninja.js');
  assert.equal(S.SCHOOLS.ninja.anime, 'Naruto');
  const forms = new Set(), names = new Set();
  for (const r of [...R.allRoots(), ...R.variantRoots()]) {
    const kit = K.kitFor(r), ninja = [...kit.slots, ...kit.spells].filter(s => s.school === 'ninja');
    assert.equal(ninja.length, 1, `${r.join('+')} has one ninja art`);
    const s = ninja[0], kinds = [], api = mockApi(); api.vfx = k => kinds.push(k);
    s.cast(api, {});
    assert.ok(kinds.length >= 1, `${s.name} draws its own look`);
    for (const k of kinds) assert.equal(typeof SchoolFX.prototype[`fx_${k}`], 'function', `${s.name}: no effect '${k}'`);
    forms.add(s.form); names.add(s.name);
  }
  assert.equal(names.size, 34); assert.equal(Object.keys(NINJA).length, 34);
  assert.ok(forms.size >= 20, `${forms.size} ninja forms`);
  // Original names: no technique names taken from the story.
  for (const n of names) assert.ok(!/rasengan|chidori|kage bunshin|amaterasu|susanoo|kirin|sharingan|rinnegan|hokage|jutsu/i.test(n), n);
  const { ARTS } = await import('../cultivation/src/arts.js');
  assert.equal(ARTS.length, 7); assert.ok(ARTS.find(a => a.school === 'ninja' && a.key === 'Digit7'));
  assert.equal(new Set(ARTS.map(a => a.school)).size, 7, 'one Secret Art from each school');
});
