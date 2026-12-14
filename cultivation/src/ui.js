// DOM interface: the Spirit Root Awakening screen, the combat HUD, floating numbers and screen flashes.
import * as THREE from 'three';
import { ELEMENTS, ORDER, CYCLE, reactionOf, sortRoots, VARIANTS, isVariant } from './elements.js';
import { TIERS, allRoots, variantRoots, describeRoot, rootKey, pairRelation } from './roots.js';
import { kitFor, CHANNELS, SCHOOLS } from './kits.js';
import { artCd } from './arts.js';
import { RIVAL_PRESETS } from './duel.js';
import { buffList, STATUS } from './status.js';

const $ = (sel, root = document) => root.querySelector(sel);
const h = (tag, cls, html) => { const e = document.createElement(tag); if (cls) e.className = cls; if (html != null) e.innerHTML = html; return e; };
// First form, second form, ultimate form.
const FORM = { primary: '一式', secondary: '二式', ultimate: '绝式' };
const chip = el => `<span class="glyph" style="--c:${ELEMENTS[el].ink}">${ELEMENTS[el].glyph}</span>`;
const gradient = roots => roots.length === 1 ? ELEMENTS[roots[0]].css : `conic-gradient(${roots.map((e, i) => `${ELEMENTS[e].css} ${i / roots.length * 360}deg ${(i + 1) / roots.length * 360}deg`).join(',')})`;

const CHANNEL_TIP = {
  gather: s => s.slot === 'primary'
    ? 'Tap for quick shot, or hold up to 4.0s to empower (up to ×4.4 dmg & ×3.3 size, overpowers rival bolts in mid-air clashes!).'
    : 'Press RMB once to channel automatically for 2.8s (up to ×3.3 dmg). Press again to release early.',
  steer: () => 'Press RMB once to summon & steer the field with your aim for up to 14s. Press again to stop.',
  charge: () => 'Press Q once to channel 5 sky formations over 5.5s (×3.2 dmg). Press Q again to fire early — watch out for Rival interrupts!',
  instant: () => 'Instant cast on press — activates immediately with a ground formation.',
};
const GUARD_ITEM = {
  input: 'V', cn: '护', name: 'Qi Ward / Perfect Parry', cd: 0, qi: 0,
  desc: 'Universal PvP Defense: Hold V to raise an elemental Qi barrier (80% damage reduction, costs Qi per hit; 0 Qi triggers Guard Break). Tap V right before impact (0.34s window) for a PERFECT PARRY — negating 100% damage, gaining +18 Qi, and reflecting projectiles back at your rival!',
};

export class UI {
  constructor(game) {
    this.g = game; this.selected = ['fire']; this.rivalPick = 'random'; this.nums = []; this.v = new THREE.Vector3(); this.guideOpen = false; this.fateSpin = null;
    document.body.insertAdjacentHTML('beforeend', `
      <div id="hud" hidden>
        <div class="hud-root"></div>
        <div id="duel-hud" hidden></div>
        <div id="duel-banner" hidden></div>
        <div class="hud-stats"></div>
        <aside id="guide" hidden></aside>
        <div class="hud-bottom">
          <div id="skill-tip" hidden></div>
          <div id="chan-bar" hidden><div class="cb-head"><b class="cb-name"></b><span class="cb-meta"></span></div><div class="cb-track"><i></i></div></div>
          <div class="buffs"></div>
          <div class="bars"><div class="bar hp"><i></i><span></span></div><div class="bar qi"><i></i><span></span></div><div class="bar shield"><i></i></div></div>
          <div class="slots"></div>
        </div>
        <div class="crosshair"><i></i></div>
        <div class="hud-help"><b>WASD</b> walk · <b>T / Mid-Click</b> lock-on · <b>Mouse / Arrows</b> aim · <b>Shift</b> dash · <b>Hold/Tap V</b> guard/parry · <b>LMB/RMB/Q/E–Z/1–3</b> channel · <b>H</b> guide · <b>Tab</b> roots</div>
      </div>
      <div id="nums"></div>
      <div id="flash"></div>
      <div id="vignette"></div>
      <div id="select"></div>
      <div id="death" hidden></div>`);
    this.hud = $('#hud'); this.numLayer = $('#nums'); this.flashEl = $('#flash'); this.vignette = $('#vignette');
    this.selectEl = $('#select'); this.deathEl = $('#death');
    this.tipEl = $('#skill-tip'); this.guideEl = $('#guide'); this.chanEl = $('#chan-bar');
    this.duelHud = $('#duel-hud'); this.duelBanner = $('#duel-banner');
    this.buildSelect();
  }

  // What is on you: a chip per buff with its name and a bar running down to when it ends.
  drawBuffs(p) {
    const list = buffList(p), box = $('.buffs', this.hud), key = list.map(b => b.kind).join(',');
    if (box.dataset.key !== key) {
      box.dataset.key = key;
      box.innerHTML = list.map(b => `<div class="buff${b.buff ? '' : ' bad'}" data-k="${b.kind}" style="--c:${b.css}" title="${b.name}: ${STATUS[b.kind]?.desc || ''}"><b>${b.name}</b><span></span><i></i></div>`).join('');
    }
    for (const b of list) { const el = box.querySelector(`[data-k="${b.kind}"]`); if (!el) continue; el.querySelector('span').textContent = Math.ceil(b.t) + 's'; el.querySelector('i').style.width = `${Math.max(0, b.t / b.dur * 100)}%`; }
  }

  // --- Spirit Root Awakening --------------------------------------------------------------------------------------
  buildSelect() {
    const S = 300, C = S / 2, R = 112;
    const pt = el => { const i = CYCLE.indexOf(el), a = -Math.PI / 2 + (i - 1) * Math.PI * 2 / 5; return [C + Math.cos(a) * R, C + Math.sin(a) * R]; };
    let edges = '';
    for (const a of CYCLE) for (const b of CYCLE) {
      if (a >= b) continue;
      const rel = pairRelation(a, b), [x1, y1] = pt(rel.from), [x2, y2] = pt(rel.to);
      edges += `<line data-a="${a}" data-b="${b}" class="edge ${rel.kind}" x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}"/>`;
    }
    const nodes = CYCLE.map(el => { const [x, y] = pt(el); return `<g class="node" data-el="${el}" transform="translate(${x},${y})" style="--c:${ELEMENTS[el].ink}"><circle r="30"/><text class="g" y="4">${ELEMENTS[el].glyph}</text><text class="n" y="47">${ELEMENTS[el].name}</text></g>`; }).join('');
    const rows = [1, 2, 3, 4, 5].map(n => [TIERS[n], allRoots().filter(r => r.length === n)]).concat([[TIERS.v, variantRoots()]]);
    const byTier = rows.map(([t, list]) => `<div class="tier-row${t === TIERS.v ? ' variant' : ''}"><span class="tier-label" title="${t.name}">${t.cn}</span>${list.map(r => `<button class="root-chip" data-key="${rootKey(r)}" title="${describeRoot(r).label}">${r.map(e => `<b style="color:${ELEMENTS[e].ink}">${ELEMENTS[e].glyph}</b>`).join('')}</button>`).join('')}</div>`).join('');
    const rivalOpts = RIVAL_PRESETS.map(p => `<option value="${p.key}">${p.label}</option>`).join('');
    this.selectEl.innerHTML = `
      <div class="sel-wrap">
        <header><div class="seal">论道</div><div><h1>Spirit Root Awakening · 1v1 PvP Duel</h1><p>Choose your Spirit Root for a Best-of-3 Cultivator Duel. Every root has its own techniques, spellbook, and <b>variable Secret Arts (1–3)</b> integrated directly into its kit — plus universal <b>Shift</b> Dash, <b>V</b> Qi Guard / Perfect Parry, mid-air Spell Clashes, and channel interrupts.</p></div></header>
        <div class="sel-main">
          <section class="sel-left">
            <svg viewBox="0 0 ${S} ${S}" class="wuxing"><defs><marker id="arr" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="5" markerHeight="5" orient="auto"><path d="M0,0L10,5L0,10z" fill="currentColor"/></marker></defs>${edges}${nodes}</svg>
            <div class="legend"><span class="lg gen">generating 相生</span><span class="lg over">overcoming 相克</span></div>
            <button class="btn ghost" id="fate">🎲 Fate Test: random roots</button>
            <div class="all-roots">${byTier}</div>
          </section>
          <section class="sel-right"></section>
        </div>
        <footer>
          <label class="rival-pick">Rival: <select id="rival-sel">${rivalOpts}</select></label>
          <button class="btn" id="go-waves">Beast Tide</button>
          <button class="btn" id="go-train">Training Valley</button>
          <button class="btn primary" id="go-duel">⚔ Enter 1v1 Duel</button>
          <button class="btn primary" id="go-resume" hidden>Resume with these roots</button>
        </footer>
      </div>`;
    this.selectEl.querySelectorAll('.node').forEach(n => n.addEventListener('click', () => {
      const el = n.dataset.el, s = new Set(this.selected.filter(e => !isVariant(e)));
      if (s.size === 0) { this.selected = [el]; this.renderSelect(); return; }
      if (s.has(el)) { if (s.size > 1) s.delete(el); } else s.add(el);
      this.selected = sortRoots([...s]); this.renderSelect();
    }));
    this.selectEl.querySelectorAll('.root-chip').forEach(b => b.addEventListener('click', () => { this.selected = b.dataset.key.split('+'); this.renderSelect(); }));
    $('#rival-sel').addEventListener('change', e => { this.rivalPick = e.target.value; });
    $('#fate').addEventListener('click', () => this.fateTest());
    $('#go-duel').addEventListener('click', () => {
      const preset = RIVAL_PRESETS.find(p => p.key === this.rivalPick);
      this.g.start('duel', this.selected, preset?.roots || 'random');
    });
    $('#go-waves').addEventListener('click', () => this.g.start('waves', this.selected));
    $('#go-train').addEventListener('click', () => this.g.start('sandbox', this.selected));
    $('#go-resume').addEventListener('click', () => this.g.resume(this.selected));
    this.renderSelect();
  }
  fateTest() {
    if (this.fateSpin) { clearInterval(this.fateSpin); this.fateSpin = null; }
    // Most mortals awaken mixed roots; a Heavenly Root is one in twenty.
    // and one in thirty is born with a variant root instead: ice, wind or thunder.
    if (Math.random() < 1 / 30) { const v = VARIANTS[Math.floor(Math.random() * 3)], btn = $('#fate'); this.selected = [v]; this.renderSelect(); btn.classList.add('pulse'); setTimeout(() => btn.classList.remove('pulse'), 600); return; }
    const roll = Math.random(), n = roll < 0.05 ? 1 : roll < 0.2 ? 2 : roll < 0.5 ? 3 : roll < 0.8 ? 4 : 5;
    const pool = [...ORDER].sort(() => Math.random() - 0.5);
    const btn = $('#fate'); let k = 0;
    this.fateSpin = setInterval(() => {
      k++; this.selected = sortRoots([...ORDER].sort(() => Math.random() - 0.5).slice(0, 1 + Math.floor(Math.random() * 5)));
      this.renderSelect();
      if (k > 10) { clearInterval(this.fateSpin); this.fateSpin = null; this.selected = sortRoots(pool.slice(0, n)); this.renderSelect(); btn.classList.add('pulse'); setTimeout(() => btn.classList.remove('pulse'), 600); }
    }, 60);
  }
  renderSelect() {
    const roots = this.selected, d = describeRoot(roots), kit = kitFor(roots);
    this.selectEl.querySelectorAll('.node').forEach(n => n.classList.toggle('on', roots.includes(n.dataset.el)));
    this.selectEl.querySelectorAll('.edge').forEach(e => {
      const on = roots.includes(e.dataset.a) && roots.includes(e.dataset.b); e.classList.toggle('on', on);
      e.setAttribute('marker-end', on ? 'url(#arr)' : '');
    });
    this.selectEl.querySelectorAll('.root-chip').forEach(b => b.classList.toggle('on', b.dataset.key === d.key));
    const reactions = [];
    for (const a of roots) for (const b of roots) { const r = a !== b && reactionOf(a, b); if (r) reactions.push(`<li><span>${chip(a)}<em>mark</em> + ${chip(b)}<em>hit</em></span><b class="${r.kind}">${r.name}</b><small>${r.desc}</small></li>`); }
    $('.sel-right', this.selectEl).innerHTML = `
      <div class="root-head" style="--g:${gradient(roots)}">
        <div class="orb"></div>
        <div><div class="tier">${d.tier.cn} · ${d.tier.name}</div><h2>${kit.title}</h2><div class="glyphs">${roots.map(chip).join('')}</div></div>
      </div>
      <p class="motto">“${kit.motto}”</p>
      <p class="blurb">${d.tier.blurb}</p>
      <div class="passive"><b>Passive · ${d.passive.name}</b> ${d.passive.desc} <span class="pot">Potency ×${d.passive.potency}</span></div>
      <div class="abilities">${kit.slots.map(s => `<div class="ab"><kbd>${s.input}</kbd><div><h3>${s.name}</h3><p>${s.desc}</p><small>${s.school ? `${SCHOOLS[s.school].name} · ${s.form} · <i>${SCHOOLS[s.school].anime}</i> · ` : ''}${CHANNELS[s.channel]} · ${s.cd}s cooldown${s.qi ? ` · ${s.qi} qi` : ''}</small></div></div>`).join('')}</div>
      <div class="spellbook"><h4>Spellbook · ${kit.spells.length} spells of this root</h4>${kit.spells.map(s => `<div class="ab"><kbd>${s.input}</kbd><div><h3><span class="cn">${s.cn}</span> ${s.name}</h3><p>${s.desc}</p><small>${s.els.map(e => ELEMENTS[e].glyph).join('')} · ${SCHOOLS[s.school].name} · ${s.form} · <i>${SCHOOLS[s.school].anime}</i> · ${s.cd}s cooldown · ${s.qi} qi</small></div></div>`).join('')}</div>
      <div class="arts-list"><h4>Integrated Secret Arts · ${kit.arts.length} bound to this unit (${kit.arts.map(a => a.input).join(' / ')})</h4>${kit.arts.map(a => `<div class="ab secret-ab"><kbd>${a.input}</kbd><div><h3><span class="cn">${a.cn}</span> ${a.name}</h3><p>${a.desc}</p><small>${SCHOOLS[a.school].name} (${a.anime}) · ${a.cd}s cooldown · ${a.qi} qi</small></div></div>`).join('')}</div>
      <div class="reactions"><h4>Reactions ${reactions.length ? `(${reactions.length})` : ''}</h4>${reactions.length ? `<ul>${reactions.join('')}</ul>` : '<p class="none">A single root cannot react with itself, but every hit lands with full purity. Marks: ' + `${ELEMENTS[roots[0]].mark}, ${ELEMENTS[roots[0]].markDesc}.</p>`}</div>`;
  }
  showSelect(canResume) { this.selectEl.classList.add('open'); $('#go-resume').hidden = !canResume; this.hud.hidden = true; this.renderSelect(); }
  hideSelect() { this.selectEl.classList.remove('open'); this.hud.hidden = false; }
  get selectOpen() { return this.selectEl.classList.contains('open'); }

  // --- HUD --------------------------------------------------------------------------------------------------------
  toggleGuide(force) {
    this.guideOpen = force !== undefined ? !!force : !this.guideOpen;
    this.guideEl.hidden = !this.guideOpen;
  }
  showTip(html) { this.tipEl.innerHTML = html; this.tipEl.hidden = false; }
  hideTip() { this.tipEl.hidden = true; }
  skillTipHtml(item, kind, roots) {
    const els = item.els || roots || [];
    const sc = item.school && SCHOOLS[item.school];
    const meta = [
      sc ? `${sc.name}${item.form ? ` · ${item.form}` : ''}${sc.anime ? ` (${sc.anime})` : ''}` : null,
      `${item.cd}s cooldown`,
      item.qi ? `${item.qi} qi` : 'Free',
    ].filter(Boolean).join(' · ');
    const how = kind === 'guard' ? 'Hold V to block 80% dmg (costs Qi) · Tap V right before impact (0.34s) to PERFECT PARRY & reflect rival spells!'
      : kind === 'slot' ? (CHANNEL_TIP[item.channel]?.(item) || '')
      : kind === 'spell' ? 'Press once to channel for 2.2s (scales 0.78× → 1.35× dmg); press again anytime to quick-cast.'
      : 'Integrated Secret Art: press once to channel for 3.2s (press again to unleash early). Only available to roots with this art!';
    const marks = kind === 'guard' ? '' : els.map(e => `${chip(e)}<b>${ELEMENTS[e].mark}</b>: ${ELEMENTS[e].markDesc}`).join(' · ');
    return `<div class="tip-head"><kbd>${item.input || item.n}</kbd><b>${item.cn ? `<span class="cn">${item.cn}</span> ` : ''}${item.name}</b><span class="tip-els">${kind === 'guard' ? '' : els.map(chip).join('')}</span></div>
      <div class="tip-meta">${meta}</div>
      <p class="tip-desc">${item.desc}</p>
      <div class="tip-how">${how}</div>
      ${marks ? `<div class="tip-marks">${marks}</div>` : ''}`;
  }
  setKit(kit, desc) {
    $('.hud-root', this.hud).innerHTML = `<div class="badge" style="--g:${gradient(kit.roots)}"></div><div><div class="tier">${desc.tier.cn} · ${desc.tier.name} <button class="guide-btn" id="btn-guide" title="Toggle full skill explanations (H)">Skills [H]</button></div><b>${kit.title}</b><div class="passive-line">${desc.passive.name}: ${desc.passive.desc}</div></div>`;
    $('#btn-guide', this.hud)?.addEventListener('click', e => { e.stopPropagation(); this.toggleGuide(); });
    const slots = $('.slots', this.hud); slots.innerHTML = '';
    this.slotEls = kit.slots.map(s => {
      const el = h('div', 'slot', `<div class="icon" style="--g:${gradient(kit.roots)}"><span>${FORM[s.slot]}</span></div><div class="cd"></div><kbd>${s.input}</kbd><div class="name">${s.name}</div>${s.qi ? `<div class="cost">${s.qi}</div>` : ''}${s.channel !== 'instant' ? `<div class="hold">${{ gather: 'hold', steer: 'steer', charge: 'charge' }[s.channel]}</div><div class="fill"></div>` : ''}`);
      el.addEventListener('mouseenter', () => this.showTip(this.skillTipHtml(s, 'slot', kit.roots)));
      el.addEventListener('mouseleave', () => this.hideTip());
      slots.appendChild(el); return el;
    });
    // Universal PvP Guard / Perfect Parry slot right inside the unified skill bar.
    const guardEl = h('div', 'slot guard', `<div class="icon"><span>护</span></div><div class="cd"></div><kbd>V</kbd><div class="name">Ward/Parry</div>`);
    guardEl.addEventListener('mouseenter', () => this.showTip(this.skillTipHtml(GUARD_ITEM, 'guard', kit.roots)));
    guardEl.addEventListener('mouseleave', () => this.hideTip());
    slots.appendChild(guardEl);
    this.guardEl = guardEl;

    slots.appendChild(h('div', 'slot-sep'));
    this.spellEls = kit.spells.map(s => {
      const el = h('div', 'slot spell', `<div class="icon" style="--g:${gradient(s.els)}"><span>${s.cn}</span></div><div class="cd"></div><kbd>${s.input}</kbd><div class="name">${s.name}</div><div class="cost">${s.qi}</div>`);
      el.addEventListener('mouseenter', () => this.showTip(this.skillTipHtml(s, 'spell', s.els)));
      el.addEventListener('mouseleave', () => this.hideTip());
      slots.appendChild(el); return el;
    });
    // Integrated variable Secret Arts (1–3 slots unique to this unit!) directly inside the unified skill bar!
    slots.appendChild(h('div', 'slot-sep'));
    this.artEls = kit.arts.map(a => {
      const el = h('div', 'slot secret', `<div class="icon" style="--g:${gradient(kit.roots)}"><span>${a.cn}</span></div><div class="cd"></div><kbd>${a.input}</kbd><div class="name">${a.name}</div><div class="cost">${a.qi}</div>`);
      el.addEventListener('mouseenter', () => this.showTip(this.skillTipHtml(a, 'art', kit.roots)));
      el.addEventListener('mouseleave', () => this.hideTip());
      slots.appendChild(el); return el;
    });
    // Build full in-game skill guide drawer (ONLY this unit's integrated skills & Secret Arts!).
    const reacts = [];
    for (const a of kit.roots) for (const b of kit.roots) { const r = a !== b && reactionOf(a, b); if (r) reacts.push(`<li>${chip(a)}+${chip(b)} <b>${r.name}</b> — ${r.desc}</li>`); }
    this.guideEl.innerHTML = `
      <div class="gd-head"><b>${kit.title} · PvP Skill Kit</b><button class="gd-close" id="gd-close">✕</button></div>
      <div class="gd-sec"><h4>Universal Defense &amp; Mobility</h4>
        <div class="gd-item"><kbd>V</kbd><div><b>Qi Ward / Perfect Parry</b><p>${GUARD_ITEM.desc}</p></div></div>
        <div class="gd-item"><kbd>Shift</kbd><div><b>Spirit Dash</b><p>High-speed burst dodge with 0.25s invulnerability frames (0.75s cooldown).</p></div></div>
      </div>
      <div class="gd-sec"><h4>Core Techniques</h4>${kit.slots.map(s => `<div class="gd-item"><kbd>${s.input}</kbd><div><b>${s.name}</b> <small>${s.cd}s${s.qi ? ` · ${s.qi} qi` : ''}</small><p>${s.desc}</p><em>${CHANNEL_TIP[s.channel]?.(s) || ''}</em></div></div>`).join('')}</div>
      <div class="gd-sec"><h4>Spellbook (${kit.spells.map(s => s.input).join(' ')})</h4>${kit.spells.map(s => `<div class="gd-item"><kbd>${s.input}</kbd><div><b>${s.cn} ${s.name}</b> <small>${SCHOOLS[s.school].name} · ${s.cd}s · ${s.qi} qi</small><p>${s.desc}</p></div></div>`).join('')}</div>
      <div class="gd-sec"><h4>Integrated Secret Arts (${kit.arts.length} · Keys ${kit.arts.map(a => a.input).join(' ')})</h4>${kit.arts.map(a => `<div class="gd-item"><kbd>${a.input}</kbd><div><b>${a.cn} ${a.name}</b> <small>${a.cd}s · ${a.qi} qi</small><p>${a.desc}</p></div></div>`).join('')}</div>
      <div class="gd-sec"><h4>Element Marks &amp; Reactions</h4><p class="gd-marks">${kit.roots.map(e => `${chip(e)}<b>${ELEMENTS[e].mark}</b>: ${ELEMENTS[e].markDesc}`).join('<br>')}</p>${reacts.length ? `<ul class="gd-reacts">${reacts.join('')}</ul>` : ''}</div>`;
    $('#gd-close', this.guideEl)?.addEventListener('click', e => { e.stopPropagation(); this.toggleGuide(false); });
  }
  update(dt) {
    const g = this.g, p = g.player;
    if (!this.hud.hidden) {
      this.hud.classList.toggle('in-duel', g.mode === 'duel');
      $('.bars .hp i', this.hud).style.width = `${Math.max(0, p.hp / p.maxHp * 100)}%`; $('.bars .hp span', this.hud).textContent = `${Math.ceil(Math.max(0, p.hp))} / ${p.maxHp}`;
      $('.bars .qi i', this.hud).style.width = `${Math.max(0, p.qi / p.maxQi * 100)}%`; $('.bars .qi span', this.hud).textContent = `${Math.floor(p.qi)} qi`;
      $('.bars .shield i', this.hud).style.width = `${Math.min(100, p.shield)}%`;
      this.drawBuffs(p);
      const ct = g.chargeTime || 5.5, sm = g.steerMax || 16;
      let activeChan = null;
      g.kit.slots.forEach((s, i) => {
        const el = this.slotEls[i], cd = g.cooldowns[s.slot], k = cd / s.cd;
        el.querySelector('.cd').style.background = k > 0 ? `conic-gradient(rgba(0,0,0,.72) ${k * 360}deg, transparent 0)` : 'none';
        el.querySelector('.cd').textContent = cd > 0.5 ? Math.ceil(cd) : '';
        const hl = g.holds[s.slot], hd = s.slot === 'ultimate' ? (g.charge ? Math.min(1, g.charge.t / ct) : -1) : hl ? (hl.kind === 'steer' ? Math.max(0, 1 - hl.ext / sm) : hl.k) : -1;
        el.classList.toggle('holding', hd >= 0); el.classList.toggle('full', hd >= 1 && s.channel !== 'steer');
        if (hd >= 0) el.querySelector('.fill').style.height = `${hd * 100}%`;
        el.classList.toggle('noqi', p.qi < s.qi); el.classList.toggle('cooling', cd > 0); el.classList.toggle('ready', cd <= 0 && p.qi >= s.qi);
        if (hd >= 0) {
          if (s.slot === 'ultimate') activeChan = { name: s.name, pct: hd, full: hd >= 1, meta: `Channeling Sky Formation · Stage ${1 + Math.floor(hd * 4.99)}/5 · ${Math.round(hd * 100)}% (Q again to fire early)` };
          else if (hl?.kind === 'steer') activeChan = { name: s.name, pct: hd, full: false, meta: `Steering Field · ${Math.max(0, sm - hl.ext).toFixed(1)}s left (RMB to stop)` };
          else if (hl && !hl.released) {
            const maxDmg = s.slot === 'primary' ? 3.5 : 2.4, maxSz = s.slot === 'primary' ? 2.4 : 1.75;
            activeChan = { name: s.name, pct: hd, full: hd >= 1, meta: hl.auto ? `Channeling · ${Math.round(hd * 100)}% · ×${(1 + hd * maxDmg).toFixed(1)} Dmg (RMB to fire early)` : (hd >= 1 ? `MAX CHARGE · ×${(1 + maxDmg).toFixed(1)} Dmg · ×${(1 + maxSz).toFixed(1)} Size (Release!)` : `Gathering Qi · ${Math.round(hd * 100)}% · ×${(1 + hd * maxDmg).toFixed(1)} Dmg`) };
          }
        }
      });
      if (!activeChan && g.spellChannel) {
        const sc = g.spellChannel, pct = Math.min(1, sc.t / sc.dur), left = Math.max(0, sc.dur - sc.t);
        activeChan = { name: sc.item.name, pct, full: pct >= 0.95, meta: `Channeling ${sc.kind === 'art' ? 'Secret Art' : 'Spell'} · ${Math.round(pct * 100)}% · ${left.toFixed(1)}s (press again to fire early)` };
      }
      if (activeChan) {
        this.chanEl.hidden = false; this.chanEl.classList.toggle('full', activeChan.full);
        $('.cb-name', this.chanEl).textContent = activeChan.name;
        $('.cb-meta', this.chanEl).textContent = activeChan.meta;
        $('.cb-track i', this.chanEl).style.width = `${Math.max(2, activeChan.pct * 100)}%`;
      } else this.chanEl.hidden = true;
      g.kit.spells.forEach((s, i) => {
        const el = this.spellEls[i], cd = g.cooldowns[s.slot], k = cd / s.cd;
        el.querySelector('.cd').style.background = k > 0 ? `conic-gradient(rgba(0,0,0,.72) ${k * 360}deg, transparent 0)` : 'none';
        el.querySelector('.cd').textContent = cd > 0.5 ? Math.ceil(cd) : '';
        el.classList.toggle('noqi', p.qi < s.qi); el.classList.toggle('cooling', cd > 0); el.classList.toggle('ready', cd <= 0 && p.qi >= s.qi);
      });
      // Update Guard/Parry slot state.
      if (this.guardEl) {
        this.guardEl.classList.toggle('guard-on', !!p.guarding);
        this.guardEl.classList.toggle('parry-on', p.parryWindow > 0);
        this.guardEl.classList.toggle('broken', p.guardBreakT > 0);
        this.guardEl.classList.toggle('ready', !p.guarding && p.guardBreakT <= 0 && p.qi >= 8);
        this.guardEl.querySelector('.cd').textContent = p.guardBreakT > 0 ? Math.ceil(p.guardBreakT) : '';
      }
      g.kit.arts.forEach((a, i) => {
        const el = this.artEls[i]; if (!el) return;
        const cd = g.cooldowns[artCd(a.id)], k = cd / a.cd;
        el.querySelector('.cd').style.background = k > 0 ? `conic-gradient(rgba(0,0,0,.72) ${k * 360}deg, transparent 0)` : 'none';
        el.querySelector('.cd').textContent = cd > 0.5 ? Math.ceil(cd) : '';
        el.classList.toggle('holding', g.arts.list.some(it => it.kind === a.id) || (g.spellChannel?.kind === 'art' && g.spellChannel.id === a.id));
        el.classList.toggle('noqi', p.qi < a.qi); el.classList.toggle('cooling', cd > 0); el.classList.toggle('ready', cd <= 0 && p.qi >= a.qi);
      });
      // Update top-center PvP Duel HUD & Round Banner.
      const duel = g.duel;
      if (g.mode === 'duel' && duel?.active && duel.rival) {
        const r = duel.rival;
        const pips = n => Array.from({ length: duel.roundsToWin }, (_, i) => `<i class="pip${i < n ? ' on' : ''}"></i>`).join('');
        const rStatus = r.stunned > 0 ? '<span class="d-tag stun">STUNNED</span>'
          : r.guarding ? '<span class="d-tag guard">QI WARD</span>'
          : r.aiChannel ? `<span class="d-tag chan">CHANNELING ${r.aiChannel.name}</span>` : '';
        this.duelHud.hidden = false;
        this.duelHud.innerHTML = `
          <div class="dh-side me">
            <div class="dh-head"><b>You · ${g.kit.title}</b><span class="dh-pips">${pips(duel.score.player)}</span></div>
            <div class="dh-bar hp"><i style="width:${Math.max(0, p.hp / p.maxHp * 100)}%"></i><span>${Math.ceil(p.hp)} / ${p.maxHp}</span></div>
            <div class="dh-bar qi"><i style="width:${Math.max(0, p.qi / p.maxQi * 100)}%"></i></div>
          </div>
          <div class="dh-mid"><span>R${duel.round}</span><b>VS</b></div>
          <div class="dh-side rival">
            <div class="dh-head"><span class="dh-pips">${pips(duel.score.rival)}</span><b>${r.rivalName} · ${r.kit.title}</b> ${r.roots.map(chip).join('')}</div>
            <div class="dh-bar hp"><i style="width:${Math.max(0, r.hp / r.maxHp * 100)}%"></i><span>${Math.ceil(Math.max(0, r.hp))} / ${r.maxHp}</span></div>
            <div class="dh-bar qi"><i style="width:${Math.max(0, r.qi / r.maxQi * 100)}%"></i></div>
            ${rStatus}
          </div>`;
        if (duel.banner) {
          this.duelBanner.hidden = false;
          this.duelBanner.innerHTML = `<h2>${duel.banner}</h2><p>${duel.subBanner || ''}</p>`;
        } else this.duelBanner.hidden = true;
      } else {
        this.duelHud.hidden = true;
        this.duelBanner.hidden = true;
      }
      const st = g.stats;
      const ws = g.world.stats;
      $('.hud-stats', this.hud).innerHTML = g.mode === 'duel'
        ? `<b>1v1 PvP Duel</b><span>Round ${duel.round} · Score ${duel.score.player}–${duel.score.rival}</span><span>${g.lockOn ? '🎯 Lock-On [T]' : '🎥 Free Look [T]'} · DPS ${Math.round(st.dps)}</span>`
        : g.mode === 'sandbox'
        ? `<b>The Valley</b><span>DPS ${Math.round(st.dps)} · Reactions ${st.reactions}</span><span>${ws.burning ? `🔥 ${ws.burning} patches burning` : 'Press R to mend it'}</span>`
        : `<b>Beast Tide · Wave ${g.wave}</b><span>Slain ${st.kills}</span><span>Reactions ${st.reactions}</span><span>${g.aliveCount()} remain</span>`;
    }
    // Floating numbers.
    const cam = g.camera, W = innerWidth, H = innerHeight;
    for (let i = this.nums.length - 1; i >= 0; i--) {
      const n = this.nums[i]; n.t += dt;
      this.v.set(n.x, n.y + n.t * n.rise, n.z).project(cam);
      if (this.v.z > 1) { n.el.style.opacity = 0; if ((n.t += 0) >= n.life) { n.el.remove(); this.nums.splice(i, 1); } continue; }
      n.el.style.transform = `translate(${(this.v.x * 0.5 + 0.5) * W + n.dx}px, ${(-this.v.y * 0.5 + 0.5) * H}px) translate(-50%,-50%) scale(${n.t < 0.12 ? 0.6 + n.t / 0.12 * 0.6 : 1.2 - Math.min(0.2, n.t)})`;
      n.el.style.opacity = Math.min(1, (n.life - n.t) * 3);
      if (n.t >= n.life) { n.el.remove(); this.nums.splice(i, 1); }
    }
    this.flashEl.style.opacity = Math.max(0, parseFloat(this.flashEl.style.opacity || 0) - dt * 3);
    this.vignette.style.opacity = Math.max(0, parseFloat(this.vignette.style.opacity || 0) - dt * 2.5);
  }
  number(pos, dmg, css, kind) {
    if (this.nums.length > 90) { const old = this.nums.shift(); old.el.remove(); }
    const el = h('div', `num ${kind}`, Math.round(dmg)); el.style.color = css;
    this.numLayer.appendChild(el);
    this.nums.push({ el, x: pos.x, y: (pos.y || 0) + 2.2, z: pos.z, t: 0, life: kind === 'dot' ? 0.6 : 0.8, rise: 1.6, dx: (Math.random() - 0.5) * 30 });
  }
  reaction(pos, name, css) {
    const el = h('div', 'num reaction', name); el.style.color = css;
    this.numLayer.appendChild(el);
    this.nums.push({ el, x: pos.x, y: (pos.y || 0) + 3, z: pos.z, t: 0, life: 1.1, rise: 1, dx: 0 });
  }
  flash(color = 0xffffff, k = 0.3) { this.flashEl.style.background = `#${new THREE.Color(color).getHexString()}`; this.flashEl.style.opacity = k; }
  hurt() { this.vignette.style.opacity = 0.8; }
  toast(text) {
    const el = h('div', 'toast', text); document.body.appendChild(el);
    setTimeout(() => el.classList.add('out'), 1400); setTimeout(() => el.remove(), 2000);
  }
  showDuelResult(won, duel) {
    if (document.pointerLockElement) document.exitPointerLock();
    this.deathEl.hidden = false;
    this.deathEl.innerHTML = `<div class="box"><h2>${won ? '⚔ Duel Victory!' : 'Duel Defeat'}</h2><p>${won ? 'You bested' : 'Defeated by'} <b>${duel.rival?.rivalName || 'Rival'}</b> (${duel.rival?.kit.title || ''}) · Score ${duel.score.player}–${duel.score.rival}</p><button class="btn primary" id="duel-rematch">Rematch</button><button class="btn" id="duel-new">New Random Rival</button><button class="btn" id="roots">Choose Roots</button></div>`;
    $('#duel-rematch').onclick = () => { this.deathEl.hidden = true; this.g.start('duel', this.g.roots, duel.rivalRoots); };
    $('#duel-new').onclick = () => { this.deathEl.hidden = true; this.g.start('duel', this.g.roots, 'random'); };
    $('#roots').onclick = () => { this.deathEl.hidden = true; this.showSelect(false); };
  }
  death(stats, wave) {
    this.deathEl.hidden = false;
    this.deathEl.innerHTML = `<div class="box"><h2>Your cultivation has crumbled</h2><p>${wave ? `Wave ${wave} · ` : ''}${stats.kills} beasts slain · ${stats.reactions} reactions</p><button class="btn primary" id="again">Try again</button><button class="btn" id="roots">Choose roots</button></div>`;
    $('#again').onclick = () => { this.deathEl.hidden = true; this.g.start(this.g.mode, this.g.roots); };
    $('#roots').onclick = () => { this.deathEl.hidden = true; this.showSelect(false); };
  }
  clearNumbers() { for (const n of this.nums) n.el.remove(); this.nums = []; }
}
