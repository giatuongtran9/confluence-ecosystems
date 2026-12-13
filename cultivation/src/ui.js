// DOM interface: the Spirit Root Awakening screen, the combat HUD, floating numbers and screen flashes.
import * as THREE from 'three';
import { ELEMENTS, ORDER, CYCLE, reactionOf, sortRoots, VARIANTS, isVariant } from './elements.js';
import { TIERS, allRoots, variantRoots, describeRoot, rootKey, pairRelation } from './roots.js';
import { kitFor, CHANNELS, SCHOOLS } from './kits.js';
import { ARTS, artCd } from './arts.js';

const $ = (sel, root = document) => root.querySelector(sel);
const h = (tag, cls, html) => { const e = document.createElement(tag); if (cls) e.className = cls; if (html != null) e.innerHTML = html; return e; };
// First form, second form, ultimate form.
const FORM = { primary: '一式', secondary: '二式', ultimate: '绝式' };
const chip = el => `<span class="glyph" style="--c:${ELEMENTS[el].ink}">${ELEMENTS[el].glyph}</span>`;
const gradient = roots => roots.length === 1 ? ELEMENTS[roots[0]].css : `conic-gradient(${roots.map((e, i) => `${ELEMENTS[e].css} ${i / roots.length * 360}deg ${(i + 1) / roots.length * 360}deg`).join(',')})`;

export class UI {
  constructor(game) {
    this.g = game; this.selected = ['fire']; this.nums = []; this.v = new THREE.Vector3();
    document.body.insertAdjacentHTML('beforeend', `
      <div id="hud" hidden>
        <div class="hud-root"></div>
        <div class="hud-stats"></div>
        <div class="hud-bottom">
          <div class="bars"><div class="bar hp"><i></i><span></span></div><div class="bar qi"><i></i><span></span></div><div class="bar shield"><i></i></div></div>
          <div class="arts"></div>
          <div class="slots"></div>
        </div>
        <div class="crosshair"><i></i></div>
        <div class="hud-help"><b>WASD</b> move · <b>Space</b> jump ×2 · <b>Shift</b> dash · tap or hold <b>LMB</b> <b>RMB</b> <b>Q</b> to gather, steer and charge · <b>E F C X</b> spells · <b>1–6</b> secret arts · <b>V</b> view · <b>R</b> mend the valley · <b>G</b> graphics · <b>Tab</b>/<b>Esc</b> roots</div>
      </div>
      <div id="nums"></div>
      <div id="flash"></div>
      <div id="vignette"></div>
      <div id="select"></div>
      <div id="death" hidden></div>`);
    this.hud = $('#hud'); this.numLayer = $('#nums'); this.flashEl = $('#flash'); this.vignette = $('#vignette');
    this.selectEl = $('#select'); this.deathEl = $('#death');
    this.buildSelect();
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
    this.selectEl.innerHTML = `
      <div class="sel-wrap">
        <header><div class="seal">灵根</div><div><h1>Spirit Root Awakening</h1><p>Choose one to five spirit roots, or one of the rare variant roots (ice, wind, thunder). Fewer roots are purer; more roots react with one another, and with the valley: fire spreads through grass, water quenches and frosts it, wood grows it back.</p></div></header>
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
          <button class="btn" id="go-waves">Beast Tide</button>
          <button class="btn primary" id="go-train">Wander the Valley</button>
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
    $('#fate').addEventListener('click', () => this.fateTest());
    $('#go-waves').addEventListener('click', () => this.g.start('waves', this.selected));
    $('#go-train').addEventListener('click', () => this.g.start('sandbox', this.selected));
    $('#go-resume').addEventListener('click', () => this.g.resume(this.selected));
    this.renderSelect();
  }
  fateTest() {
    // Most mortals awaken mixed roots; a Heavenly Root is one in twenty.
    // and one in thirty is born with a variant root instead: ice, wind or thunder.
    if (Math.random() < 1 / 30) { const v = VARIANTS[Math.floor(Math.random() * 3)], btn = $('#fate'); this.selected = [v]; this.renderSelect(); btn.classList.add('pulse'); setTimeout(() => btn.classList.remove('pulse'), 600); return; }
    const roll = Math.random(), n = roll < 0.05 ? 1 : roll < 0.2 ? 2 : roll < 0.5 ? 3 : roll < 0.8 ? 4 : 5;
    const pool = [...ORDER].sort(() => Math.random() - 0.5);
    const btn = $('#fate'); let k = 0;
    const spin = setInterval(() => {
      k++; this.selected = sortRoots([...ORDER].sort(() => Math.random() - 0.5).slice(0, 1 + Math.floor(Math.random() * 5)));
      this.renderSelect();
      if (k > 10) { clearInterval(spin); this.selected = sortRoots(pool.slice(0, n)); this.renderSelect(); btn.classList.add('pulse'); setTimeout(() => btn.classList.remove('pulse'), 600); }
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
      <div class="arts-list"><h4>Secret Arts · keys 1–6, one from each school, coloured by your roots</h4>${ARTS.map(a => `<div><kbd>${a.n}</kbd><b>${a.cn}</b> ${a.name}<small> · ${SCHOOLS[a.school].name} (${a.anime}) · ${a.cd}s · ${a.qi} qi</small></div>`).join('')}</div>
      <div class="reactions"><h4>Reactions ${reactions.length ? `(${reactions.length})` : ''}</h4>${reactions.length ? `<ul>${reactions.join('')}</ul>` : '<p class="none">A single root cannot react with itself, but every hit lands with full purity. Marks: ' + `${ELEMENTS[roots[0]].mark}, ${ELEMENTS[roots[0]].markDesc}.</p>`}</div>`;
  }
  showSelect(canResume) { this.selectEl.classList.add('open'); $('#go-resume').hidden = !canResume; this.hud.hidden = true; this.renderSelect(); }
  hideSelect() { this.selectEl.classList.remove('open'); this.hud.hidden = false; }
  get selectOpen() { return this.selectEl.classList.contains('open'); }

  // --- HUD --------------------------------------------------------------------------------------------------------
  setKit(kit, desc) {
    $('.hud-root', this.hud).innerHTML = `<div class="badge" style="--g:${gradient(kit.roots)}"></div><div><div class="tier">${desc.tier.cn} · ${desc.tier.name}</div><b>${kit.title}</b><div class="passive-line">${desc.passive.name}: ${desc.passive.desc}</div></div>`;
    const slots = $('.slots', this.hud); slots.innerHTML = '';
    this.slotEls = kit.slots.map(s => {
      const el = h('div', 'slot', `<div class="icon" style="--g:${gradient(kit.roots)}"><span>${FORM[s.slot]}</span></div><div class="cd"></div><kbd>${s.input}</kbd><div class="name">${s.name}</div>${s.qi ? `<div class="cost">${s.qi}</div>` : ''}${s.channel !== 'instant' ? `<div class="hold">${{ gather: 'hold', steer: 'steer', charge: 'charge' }[s.channel]}</div><div class="fill"></div>` : ''}`);
      slots.appendChild(el); return el;
    });
    slots.appendChild(h('div', 'slot-sep'));
    this.spellEls = kit.spells.map(s => {
      const el = h('div', 'slot spell', `<div class="icon" style="--g:${gradient(s.els)}"><span>${s.cn}</span></div><div class="cd"></div><kbd>${s.input}</kbd><div class="name">${s.name}</div><div class="cost">${s.qi}</div>`);
      el.title = `${s.name}: ${s.desc}`; slots.appendChild(el); return el;
    });
    const arts = $('.arts', this.hud); arts.innerHTML = '';
    this.artEls = ARTS.map(a => { const el = h('div', 'art', `<span>${a.cn}</span><div class="cd"></div><kbd>${a.n}</kbd>`); el.title = `${a.name}: ${a.desc}`; el.style.setProperty('--g', gradient(kit.roots)); arts.appendChild(el); return el; });
  }
  update(dt) {
    const g = this.g, p = g.player;
    if (!this.hud.hidden) {
      $('.hp i', this.hud).style.width = `${p.hp / p.maxHp * 100}%`; $('.hp span', this.hud).textContent = `${Math.ceil(p.hp)} / ${p.maxHp}`;
      $('.qi i', this.hud).style.width = `${p.qi / p.maxQi * 100}%`; $('.qi span', this.hud).textContent = `${Math.floor(p.qi)} qi`;
      $('.shield i', this.hud).style.width = `${Math.min(100, p.shield)}%`;
      g.kit.slots.forEach((s, i) => {
        const el = this.slotEls[i], cd = g.cooldowns[s.slot], k = cd / s.cd;
        el.querySelector('.cd').style.background = k > 0 ? `conic-gradient(rgba(0,0,0,.72) ${k * 360}deg, transparent 0)` : 'none';
        el.querySelector('.cd').textContent = cd > 0.5 ? Math.ceil(cd) : '';
        const hl = g.holds[s.slot], hd = s.slot === 'ultimate' ? (g.charge ? Math.min(1, g.charge.t / 1.2) : -1) : hl ? (hl.kind === 'steer' ? 1 - hl.ext / 6 : hl.k) : -1;
        el.classList.toggle('holding', hd >= 0); el.classList.toggle('full', hd >= 1 && s.channel !== 'steer');
        if (hd >= 0) el.querySelector('.fill').style.height = `${hd * 100}%`;
        el.classList.toggle('noqi', p.qi < s.qi); el.classList.toggle('cooling', cd > 0); el.classList.toggle('ready', cd <= 0 && p.qi >= s.qi);
      });
      g.kit.spells.forEach((s, i) => {
        const el = this.spellEls[i], cd = g.cooldowns[s.slot], k = cd / s.cd;
        el.querySelector('.cd').style.background = k > 0 ? `conic-gradient(rgba(0,0,0,.72) ${k * 360}deg, transparent 0)` : 'none';
        el.querySelector('.cd').textContent = cd > 0.5 ? Math.ceil(cd) : '';
        el.classList.toggle('noqi', p.qi < s.qi); el.classList.toggle('cooling', cd > 0); el.classList.toggle('ready', cd <= 0 && p.qi >= s.qi);
      });
      ARTS.forEach((a, i) => {
        const el = this.artEls[i], cd = g.cooldowns[artCd(a.id)], k = cd / a.cd;
        el.querySelector('.cd').style.background = k > 0 ? `conic-gradient(rgba(0,0,0,.72) ${k * 360}deg, transparent 0)` : 'none';
        el.querySelector('.cd').textContent = cd > 0.5 ? Math.ceil(cd) : '';
        el.classList.toggle('active', g.arts.list.some(it => it.kind === a.id));
        el.classList.toggle('noqi', p.qi < a.qi); el.classList.toggle('ready', cd <= 0 && p.qi >= a.qi);
      });
      const st = g.stats;
      const ws = g.world.stats;
      $('.hud-stats', this.hud).innerHTML = g.mode === 'sandbox'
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
  death(stats, wave) {
    this.deathEl.hidden = false;
    this.deathEl.innerHTML = `<div class="box"><h2>Your cultivation has crumbled</h2><p>${wave ? `Wave ${wave} · ` : ''}${stats.kills} beasts slain · ${stats.reactions} reactions</p><button class="btn primary" id="again">Try again</button><button class="btn" id="roots">Choose roots</button></div>`;
    $('#again').onclick = () => { this.deathEl.hidden = true; this.g.start(this.g.mode, this.g.roots); };
    $('#roots').onclick = () => { this.deathEl.hidden = true; this.showSelect(false); };
  }
  clearNumbers() { for (const n of this.nums) n.el.remove(); this.nums = []; }
}
