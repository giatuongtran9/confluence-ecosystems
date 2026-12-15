// 1v1 Cultivator Duel engine: humanoid Rival Cultivator AI with variable Spirit Roots,
// spacing/strafing, reactive dash & Qi Guard, telegraphed elemental spells, and Best-of-3 rounds.
import * as THREE from 'three';
import { ELEMENTS, sortRoots } from './elements.js';
import { describeRoot, allRoots, variantRoots } from './roots.js';
import { kitFor, BOLT } from './kits.js';
import { createPlayer, setPlayerRoots, updatePlayerVisuals, ARENA_RADIUS } from './actors.js';
import { GEO, hdr, softTexture, KIND } from './vfx.js';
import { tickStatus, statusVisuals, resetStatus, has, helpless, sealed, dealtMul } from './status.js';

const V = new THREE.Vector3(), V2 = new THREE.Vector3();
const RIVAL_NAMES = [
  'Elder Shen', 'Lin Qingxue', 'Mo Wuyin', 'Su Yunxiao', 'Gu Zhan', 'Bai Lingshuang', 'Yan Cang', 'Qi Wuchen',
];
const RIVAL_STYLE = {
  fire: 'fireball', metal: 'sword', wood: 'leaf', water: 'droplet', earth: 'rock',
  ice: 'icicle', wind: 'windBlade', thunder: 'ballLightning',
};
const RIVAL_BLAST = {
  fire: 'fire', metal: 'small', wood: 'small', water: 'frost', earth: 'eruption',
  ice: 'shatter', wind: 'gust', thunder: 'thunder',
};
const DUEL_HP = 360;

// Curated rival presets for instant picking + Random Rival.
export const RIVAL_PRESETS = [
  { key: 'random', label: 'Random Rival' },
  { key: 'fire', roots: ['fire'], label: 'Flame Slayer (Fire)' },
  { key: 'metal', roots: ['metal'], label: 'Blade Knight (Metal)' },
  { key: 'ice', roots: ['ice'], label: 'Glacial Sovereign (Ice)' },
  { key: 'thunder', roots: ['thunder'], label: 'Tribulation Lord (Thunder)' },
  { key: 'wind', roots: ['wind'], label: 'Gale Phantom (Wind)' },
  { key: 'metal+water', roots: ['metal', 'water'], label: 'Frost Sword (Metal+Water)' },
  { key: 'earth+fire', roots: ['earth', 'fire'], label: 'Magma Lord (Earth+Fire)' },
  { key: 'fire+water', roots: ['fire', 'water'], label: 'Scalding Steam (Fire+Water)' },
];

export function pickRandomRivalRoots(playerRoots) {
  const pool = [...allRoots().filter(r => r.length <= 3), ...variantRoots()];
  const pKey = sortRoots(playerRoots).join('+');
  const filtered = pool.filter(r => sortRoots(r).join('+') !== pKey);
  return filtered[Math.floor(Math.random() * filtered.length)] || ['thunder'];
}

export function createRival(scene, roots, x, z, gy) {
  const actor = createPlayer(scene);
  // Recolor rival robes to deep obsidian-indigo so the opponent stands out sharply against the valley & player.
  actor.body.traverse(o => {
    if (!o.isMesh || !o.material) return;
    if (o.material.color && o.material !== actor.sash.material && o.material.color.getHex() > 0xc0b0a0) {
      o.material = o.material.clone();
      o.material.color.setHex(0x232732);
      if (o.material.sheenColor) o.material.sheenColor.setHex(0x6a7899);
    }
  });
  setPlayerRoots(actor, roots);
  const kit = kitFor(roots), desc = describeRoot(roots);
  const name = RIVAL_NAMES[Math.floor(Math.random() * RIVAL_NAMES.length)];
  const col = ELEMENTS[roots[0]].color;
  actor.shieldMesh.material.uniforms.uColor.value.copy(hdr(col, 1.35));

  // Add enemy-compatible combat properties so every player skill, AoE, beam, & Secret Art hits the Rival cleanly.
  Object.assign(actor, {
    isRival: true,
    alive: true,
    roots: sortRoots(roots),
    kit,
    desc,
    rivalName: name,
    T: { name: `${name} · ${kit.title}`, hp: DUEL_HP, speed: 5.4, dmg: 16, radius: 0.56, height: 1.9, mass: 1.35, rival: true },
    hp: DUEL_HP,
    maxHp: DUEL_HP,
    qi: 100,
    maxQi: 100,
    qiRegen: 10,
    radius: 0.56,
    height: 1.9,
    mass: 1.35,
    floor: gy,
    marks: {},
    burnDps: 0,
    reactCd: 0,
    stunned: 0,
    rooted: 0,
    frozen: 0,
    slowT: 0,
    slowAmt: 0,
    mud: 0,
    flash: 0,
    hop: 0,
    sinceHit: 99,
    kb: new THREE.Vector2(),
    look: { burn: 0, char: 0, frost: 0, wet: 0, mud: 0 },
    hpBar: { visible: false },
    skin: { emissive: new THREE.Color() },
    // AI tactical state (calm, readable duel tempo)
    guarding: false,
    guardT: 0,
    guardCd: 0,
    strafeDir: Math.random() < 0.5 ? 1 : -1,
    strafeT: 2.2,
    boltCd: 2.2,
    volleyCd: 6.0,
    spellCd: 7.8,
    ultCd: 18.0,
    aiChannel: null,
    telegraphs: [],
  });
  actor.pos.set(x, gy, z);
  actor.lastPos.copy(actor.pos);
  actor.mesh.position.copy(actor.pos);
  return actor;
}

export class DuelManager {
  constructor(game) {
    this.g = game;
    this.active = false;
    this.rival = null;
    this.rivalRoots = ['thunder'];
    this.round = 1;
    this.roundsToWin = 2;
    this.score = { player: 0, rival: 0 };
    this.phase = 'idle'; // 'intro' | 'fight' | 'roundEnd' | 'matchEnd'
    this.phaseT = 0;
    this.banner = '';
    this.subBanner = '';
    this.telegraphs = [];
  }

  startMatch(playerRoots, rivalSpec = 'random') {
    this.clear();
    this.active = true;
    this.round = 1;
    this.score = { player: 0, rival: 0 };
    this.rivalSpec = rivalSpec;
    this.rivalRoots = rivalSpec === 'random' || !Array.isArray(rivalSpec)
      ? pickRandomRivalRoots(playerRoots)
      : sortRoots(rivalSpec);
    this.setupRound();
  }

  setupRound() {
    const g = this.g, p = g.player;
    this.clearTelegraphs();
    g.combat.reset(); g.great.reset(); g.arts.reset(); g.dims.clear();
    g.endCharge(false); g.cancelHolds(); g.spellChannel = null; g.circles.clear();
    g.world.reset();
    for (const e of g.enemies) { resetStatus(g, e); g.scene.remove(e.mesh); }
    resetStatus(g, p);
    g.enemies = [];

    // Reset player with Duel HP & Qi at south courtyard facing north toward rival.
    p.maxHp = DUEL_HP; p.hp = DUEL_HP; p.maxQi = 100; p.qi = 100; p.qiRegen = 12 * (g.passive.qiRegen || 1);
    p.shield = 0; p.shieldT = 0; p.invuln = 0; p.dead = false; p.dash?.ribs?.forEach(r => { r.stop = true; }); p.dash?.anchor?.removeFromParent(); p.dash = null; p.moveDash = null;
    p.guarding = false; p.parryWindow = 0; p.guardBreakT = 0; p.stunT = 0; p.mesh.visible = true;
    const py = g.world.floorAt(0, 11);
    p.pos.set(0, py, 11); p.lastPos.copy(p.pos); p.vel.set(0, 0, 0);
    g.yaw = g.targetYaw = 0; g.pitch = g.targetPitch = -0.06;
    g.lockOn = false; g.lockOffX = 0; g.lockOffY = 0;
    for (const k in g.cooldowns) g.cooldowns[k] = 0;

    // Spawn Rival Cultivator at north side of courtyard facing player.
    const ry = g.world.floorAt(0, -11);
    this.rival = createRival(g.scene, this.rivalRoots, 0, -11, ry);
    this.rival.aim = { x: 0, z: 1 };
    g.enemies.push(this.rival);

    this.phase = 'intro';
    this.phaseT = 1.5;
    this.banner = `ROUND ${this.round}`;
    this.subBanner = `${g.kit.title}  VS  ${this.rival.rivalName} (${this.rival.kit.title})`;
  }

  clearTelegraphs() {
    for (const tg of this.telegraphs) {
      this.g.scene.remove(tg.mesh);
      tg.mesh.geometry?.dispose?.();
      tg.mesh.material?.dispose?.();
    }
    this.telegraphs = [];
  }

  clear() {
    this.clearTelegraphs();
    this.active = false;
    this.rival = null;
    this.phase = 'idle';
    this.banner = '';
    this.subBanner = '';
  }

  onRivalDefeated() {
    if (!this.active || this.phase !== 'fight') return;
    this.score.player++;
    this.clearTelegraphs();
    if (this.rival) {
      this.rival.alive = false;
      this.rival.aiChannel = null;
      this.g.particles.burst(this.rival.pos, [0xffffff, ELEMENTS[this.rival.roots[0]].color], 55, 8, { y: this.rival.pos.y + 1, abs: true });
    }
    if (this.score.player >= this.roundsToWin) {
      this.phase = 'matchEnd';
      this.phaseT = 0;
      this.banner = 'VICTORY';
      this.subBanner = `Defeated ${this.rival?.rivalName || 'Rival'} (${this.score.player} – ${this.score.rival})`;
      this.g.ui.showDuelResult(true, this);
    } else {
      this.phase = 'roundEnd';
      this.phaseT = 2.3;
      this.banner = 'ROUND WON!';
      this.subBanner = `Score ${this.score.player} – ${this.score.rival} · Next round preparing...`;
    }
  }

  onPlayerDefeated() {
    if (!this.active || this.phase !== 'fight') return;
    this.score.rival++;
    this.clearTelegraphs();
    if (this.rival) this.rival.aiChannel = null;
    if (this.score.rival >= this.roundsToWin) {
      this.phase = 'matchEnd';
      this.phaseT = 0;
      this.banner = 'DEFEAT';
      this.subBanner = `${this.rival?.rivalName || 'Rival'} claimed the match (${this.score.player} – ${this.score.rival})`;
      this.g.ui.showDuelResult(false, this);
    } else {
      this.phase = 'roundEnd';
      this.phaseT = 2.3;
      this.banner = 'ROUND LOST';
      this.subBanner = `Score ${this.score.player} – ${this.score.rival} · Recovering qi...`;
    }
  }

  // Called by combat.js when the player lands a hit on the Rival Cultivator.
  handleRivalHit(dmg, h) {
    const r = this.rival, g = this.g;
    if (!r || !r.alive) return { mult: 1 };
    // Neither fighter can be hurt during the countdown or between rounds: only a kill in the fight itself counts.
    if (this.phase !== 'fight') return { mult: 0, negated: true };
    // Rival dash i-frames.
    if (r.invuln > 0) {
      g.ui.reaction(r.pos, 'DODGED!', '#d8f0ff');
      return { mult: 0, negated: true };
    }
    // Rival Qi Guard reduces damage by 75% and drains Qi; hitting 0 Qi causes GUARD BREAK!
    if (r.guarding && r.qi > 5) {
      const qiCost = Math.min(r.qi, dmg * 0.65);
      r.qi = Math.max(0, r.qi - qiCost);
      g.particles.burst(r.pos, [0xffffff, ELEMENTS[r.roots[0]].color], 14, 5, { y: r.pos.y + 1.1, abs: true });
      if (r.qi <= 1) {
        r.guarding = false; r.guardT = 0; r.guardCd = 4.5; r.stunned = Math.max(r.stunned, 1.25);
        g.ui.reaction(r.pos, 'GUARD BREAK!', '#ffd86b');
        g.transients.shockwave(r.pos, 0xffd86b, 4.5, 0.45);
        g.shake(0.3);
        return { mult: 0.7 };
      }
      g.ui.reaction(r.pos, 'GUARDED', '#9ad8ff');
      return { mult: 0.25 };
    }
    // Channel interrupt counterplay: heavy hits (>= 22 raw dmg) or stuns shatter the Rival's active channel!
    if (r.aiChannel && (dmg >= 22 || h.stun || h.freeze || h.big)) {
      const broken = r.aiChannel.name;
      r.aiChannel = null;
      r.stunned = Math.max(r.stunned, 1.15);
      g.ui.reaction(r.pos, 'INTERRUPTED!', '#ff8060');
      g.transients.shockwave(r.pos, 0xff8060, 4.2, 0.4);
      g.particles.burst(r.pos, [0xffd080, 0xff5030], 24, 6, { y: r.pos.y + 1.2, abs: true });
      g.shake(0.25);
      this.clearTelegraphs();
      g.ui.toast(`Interrupted ${r.rivalName}'s ${broken}!`);
    }
    return { mult: 1 };
  }

  addTelegraph(pos, radius, dur, color, onFire) {
    const g = this.g, gy = g.world.floorAt(pos.x, pos.z);
    const mat = new THREE.MeshBasicMaterial({ map: softTexture(), color: hdr(color, 1.8), transparent: true, opacity: 0.35, depthWrite: false, blending: THREE.AdditiveBlending });
    const ringGeo = new THREE.RingGeometry(radius * 0.86, radius, 48).rotateX(-Math.PI / 2);
    const fillGeo = new THREE.CircleGeometry(radius, 40).rotateX(-Math.PI / 2);
    const grp = new THREE.Group();
    const ringM = new THREE.Mesh(ringGeo, new THREE.MeshBasicMaterial({ color: hdr(0xff3838, 2.2), transparent: true, opacity: 0.85, depthWrite: false, blending: THREE.AdditiveBlending }));
    const fillM = new THREE.Mesh(fillGeo, mat);
    fillM.scale.setScalar(0.05);
    grp.add(ringM, fillM);
    grp.position.set(pos.x, gy + 0.14, pos.z);
    g.scene.add(grp);
    this.telegraphs.push({ mesh: grp, ringM, fillM, pos: { x: pos.x, z: pos.z }, radius, dur, t: 0, onFire });
  }

  update(dt, t) {
    if (!this.active) return;
    const g = this.g, r = this.rival, p = g.player;

    if (this.phase === 'intro') {
      this.phaseT -= dt;
      if (this.phaseT <= 0.45) { this.banner = 'FIGHT!'; this.subBanner = 'Shift Dash · Hold V Guard · Tap V Perfect Parry'; }
      if (this.phaseT <= 0) { this.phase = 'fight'; this.banner = ''; this.subBanner = ''; }
      if (r) updatePlayerVisuals(r, t, dt);
      return;
    }
    if (this.phase === 'roundEnd') {
      this.phaseT -= dt;
      if (this.phaseT <= 0) { this.round++; this.setupRound(); }
      if (r && r.alive) updatePlayerVisuals(r, t, dt);
      return;
    }
    if (this.phase === 'matchEnd') {
      if (r && r.alive) updatePlayerVisuals(r, t, dt);
      return;
    }

    // Update active ground danger telegraphs.
    for (let i = this.telegraphs.length - 1; i >= 0; i--) {
      const tg = this.telegraphs[i];
      tg.t += dt;
      const k = Math.min(1, tg.t / tg.dur);
      tg.fillM.scale.setScalar(0.08 + k * 0.92);
      tg.fillM.material.opacity = 0.18 + k * 0.42;
      tg.ringM.material.opacity = 0.55 + 0.45 * Math.sin(k * 28);
      if (k >= 1) {
        g.scene.remove(tg.mesh);
        tg.mesh.traverse(o => { o.geometry?.dispose?.(); o.material?.dispose?.(); });
        this.telegraphs.splice(i, 1);
        if (r && r.alive && !p.dead) tg.onFire?.();
      }
    }

    if (!r || !r.alive || p.dead) return;
    this.updateRivalAI(r, p, dt, t);
  }

  updateRivalAI(r, p, dt, t) {
    const g = this.g;
    // Tick statuses & regen.
    r.qi = Math.min(r.maxQi, r.qi + r.qiRegen * dt);
    r.invuln = Math.max(0, r.invuln - dt);
    r.dashCd = Math.max(0, r.dashCd - dt);
    r.guardCd = Math.max(0, r.guardCd - dt);
    r.boltCd = Math.max(0, r.boltCd - dt);
    r.volleyCd = Math.max(0, r.volleyCd - dt);
    r.spellCd = Math.max(0, r.spellCd - dt);
    r.ultCd = Math.max(0, r.ultCd - dt);
    r.reactCd = Math.max(0, r.reactCd - dt);
    r.stunned = Math.max(0, r.stunned - dt);
    r.rooted = Math.max(0, r.rooted - dt);
    r.frozen = Math.max(0, r.frozen - dt);
    r.slowT = Math.max(0, r.slowT - dt);
    r.mud = Math.max(0, r.mud - dt);
    r.sinceHit += dt;
    for (const k in r.marks) { r.marks[k] -= dt; if (r.marks[k] <= 0) { delete r.marks[k]; if (k === 'fire') r.burnDps = 0; } }
    if (r.burnDps > 0 && r.marks.fire) g.combat.dealRaw(r, r.burnDps * dt, '#ff8040', true);
    tickStatus(g, r, dt);
    if (!r.alive) return;

    // Direction & distance to player.
    const dx = p.pos.x - r.pos.x, dz = p.pos.z - r.pos.z;
    const dist = Math.hypot(dx, dz) || 1;
    const fx = dx / dist, fz = dz / dist;
    r.aim = { x: fx, z: fz };

    // Knockback & movement.
    if (r.kb.lengthSq() > 0.01) {
      r.pos.x += r.kb.x * dt; r.pos.z += r.kb.y * dt;
      r.kb.multiplyScalar(Math.exp(-dt * 8));
    }
    // Asleep or thrown into the air, the rival can do nothing; sealed or terrified, it can cast no technique.
    const immobile = r.stunned > 0 || r.frozen > 0 || helpless(r), afraid = has(r, 'fear'), blind = has(r, 'blind');
    if (sealed(r) && r.aiChannel) { r.aiChannel = null; r.channel = null; }

    // Reactive Defense: spot incoming player projectiles heading directly toward Rival!
    if (!immobile && !r.aiChannel && !r.moveDash) {
      for (const proj of g.combat.projectiles) {
        if (proj.delay > 0 || proj.lob) continue;
        const px = r.pos.x - proj.x, pz = r.pos.z - proj.z;
        const pd = Math.hypot(px, pz);
        if (pd > 13 || pd < 1.2) continue;
        const dot = (px * proj.dir.x + pz * proj.dir.z) / pd;
        if (dot > 0.88) {
          if (r.dashCd <= 0 && Math.random() < 0.45) {
            // Sidestep dash with brief i-frames!
            const s = Math.random() < 0.5 ? 1 : -1;
            r.moveDash = { t: 0.22 };
            r.vel.x = -fz * s * 15; r.vel.z = fx * s * 15;
            r.dashCd = 2.6; r.invuln = 0.26;
            g.particles.burst(r.pos, r.roots.map(e => ELEMENTS[e].color), 14, 4, { y: r.pos.y + 1, abs: true });
            break;
          } else if (r.guardCd <= 0 && r.qi > 22 && !r.guarding) {
            r.guarding = true; r.guardT = 0.95; r.guardCd = 3.6;
            break;
          }
        }
      }
    }

    // Active Guard decay.
    if (r.guarding) {
      r.guardT -= dt;
      r.qi = Math.max(0, r.qi - 4 * dt);
      if (r.guardT <= 0 || r.qi <= 4 || immobile) r.guarding = false;
    }

    // Active AI Channel execution.
    if (r.aiChannel) {
      if (immobile) {
        r.aiChannel = null;
      } else {
        r.aiChannel.t += dt;
        const k = Math.min(1, r.aiChannel.t / r.aiChannel.dur);
        r.channel = { kind: r.aiChannel.kind, k, pitch: 0, t: r.aiChannel.t + 0.2 };
        // Visible channeling sparks & swirl so player can READ & INTERRUPT the Rival!
        const col = ELEMENTS[r.roots[0]].color;
        if (Math.random() < 0.65) {
          const a = Math.random() * 6.28, rad = 1.4 * (1 - k * 0.4);
          g.particles.emit(r.pos.x + Math.cos(a) * rad, r.pos.y + 0.4 + Math.random() * 1.4, r.pos.z + Math.sin(a) * rad, -Math.cos(a) * 2.5, 1.5, -Math.sin(a) * 2.5, col, 0.35 + k * 0.35, 0.35);
        }
        if (r.aiChannel.t >= r.aiChannel.dur) {
          const fn = r.aiChannel.fire;
          r.aiChannel = null; r.channel = null; r.castT = 0.35;
          fn();
        }
      }
    } else {
      r.channel = null;
    }

    // Movement & Spacing.
    if (r.moveDash) {
      r.moveDash.t -= dt;
      r.pos.x += r.vel.x * dt; r.pos.z += r.vel.z * dt;
      if (r.moveDash.t <= 0) { r.moveDash = null; r.vel.set(0, 0, 0); }
    } else if (!immobile && r.rooted <= 0) {
      r.strafeT -= dt;
      if (r.strafeT <= 0) { r.strafeT = 1.1 + Math.random() * 1.4; r.strafeDir *= -1; }
      const slow = (r.slowT > 0 ? 1 - r.slowAmt : 1) * (r.aiChannel ? 0.5 : 1) * (r.guarding ? 0.55 : 1);
      const spd = r.T.speed * slow;
      let mx = -fz * r.strafeDir * 0.85, mz = fx * r.strafeDir * 0.85;
      if (afraid) { mx = -fx * 1.2; mz = -fz * 1.2; }
      else if (dist > 18) { mx += fx * 0.7; mz += fz * 0.7; }
      else if (dist < 8.5) { mx -= fx * 0.8; mz -= fz * 0.8; }
      const ml = Math.hypot(mx, mz) || 1;
      r.pos.x += (mx / ml) * spd * dt;
      r.pos.z += (mz / ml) * spd * dt;
    }

    // Clamp inside duel arena & terrain height.
    const rad = Math.hypot(r.pos.x, r.pos.z);
    if (rad > ARENA_RADIUS - 3) { r.pos.x *= (ARENA_RADIUS - 3) / rad; r.pos.z *= (ARENA_RADIUS - 3) / rad; }
    r.floor = g.world.floorAt(r.pos.x, r.pos.z);
    r.pos.y = r.floor;

    // Offense Decision Tree (only when not immobile, guarding, or already channeling).
    if (!immobile && !afraid && !r.guarding && !r.aiChannel) {
      const silenced = sealed(r);
      const el = r.roots[Math.floor(Math.random() * r.roots.length)];
      const col = ELEMENTS[el].color;
      const style = RIVAL_STYLE[el] || 'fireball';
      const blast = RIVAL_BLAST[el] || 'fire';

      if (!silenced && r.ultCd <= 0 && r.qi >= 45 && dist < 28) {
        // Dramatic telegraphed Rival Signature Ultimate (3.5s channel — huge interrupt/parry window!).
        r.ultCd = 20.0; r.qi -= 45;
        const ultName = r.kit.slots[2]?.name || 'Grand Technique';
        g.circles.spawn({ roots: r.roots, flat: true, at: r.pos.clone(), size: 3.4, life: 3.5, draw: 0.45, grow: 0.45, spin: 2.6, fade: 0.5 });
        g.ui.toast(`${r.rivalName} is channeling ${ultName}! Interrupt or Parry!`);
        r.aiChannel = {
          kind: 'charge', name: ultName, t: 0, dur: 3.5,
          fire: () => {
            const tgt = { x: p.pos.x, z: p.pos.z };
            g.transients.shockwave(r.pos, col, 6.5, 0.55);
            for (let i = 0; i < 3; i++) {
              const ang = i * 2.1, off = i === 0 ? 0 : 3.4;
              const at = { x: tgt.x + Math.cos(ang) * off, z: tgt.z + Math.sin(ang) * off };
              this.addTelegraph(at, 4.2, 1.35 + i * 0.35, col, () => this.rivalDetonate(at, 4.2, 34, el, blast, col));
            }
          },
        };
      } else if (!silenced && r.spellCd <= 0 && r.qi >= 25 && dist < 26) {
        // Telegraphed Signature Ground Spell (1.8s channel -> 1.35s red danger ring -> detonation).
        r.spellCd = 8.5; r.qi -= 25;
        const sp = r.kit.spells[Math.floor(Math.random() * r.kit.spells.length)];
        g.circles.spawn({ roots: r.roots, flat: true, at: r.pos.clone(), size: 2.2, life: 1.8, draw: 0.3, grow: 0.3, spin: 2.0, fade: 0.35 });
        r.aiChannel = {
          kind: 'gather', name: sp?.name || 'Spirit Art', t: 0, dur: 1.8,
          fire: () => {
            const at = { x: p.pos.x + p.vel.x * 0.2, z: p.pos.z + p.vel.z * 0.2 };
            this.addTelegraph(at, 3.6, 1.35, col, () => this.rivalDetonate(at, 3.6, 28, el, blast, col));
          },
        };
      } else if (!silenced && r.volleyCd <= 0 && r.qi >= 15 && dist < 28) {
        // 3-bolt elemental fan (1.1s channel, 13.5 m/s — very readable to clash or Perfect Parry!).
        r.volleyCd = 6.5; r.qi -= 15;
        r.aiChannel = {
          kind: 'gather', name: 'Elemental Fan', t: 0, dur: 1.1,
          fire: () => {
            const baseYaw = Math.atan2(p.pos.x - r.pos.x, p.pos.z - r.pos.z);
            for (const deg of [-14, 0, 14]) {
              const a = baseYaw + deg * Math.PI / 180;
              const dir = new THREE.Vector3(Math.sin(a), (p.pos.y + 1.0 - (r.pos.y + 1.4)) / Math.max(6, dist), Math.cos(a)).normalize();
              g.combat.rivalShot(r, { dir, style, color: col, dmg: 16, speed: 13.5, size: 1.05, els: [el], explode: el === 'fire' });
            }
          },
        };
      } else if (r.boltCd <= 0 && dist < 30) {
        // Readable primary bolt (14 m/s — easy to read, clash, dash, or V-Parry!).
        r.boltCd = 2.4 + Math.random() * 0.7; r.castT = 0.35;
        const aimDir = new THREE.Vector3(p.pos.x + p.vel.x * 0.12 - r.pos.x, p.pos.y + 1.05 - (r.pos.y + 1.4), p.pos.z + p.vel.z * 0.12 - r.pos.z).normalize();
        if (blind) aimDir.applyAxisAngle(new THREE.Vector3(0, 1, 0), (Math.random() - 0.5) * 0.9); // grit in its eyes: a wild shot
        g.combat.rivalShot(r, { dir: aimDir, style, color: col, dmg: 14, speed: 14.0, size: 0.95, els: [el], explode: el === 'fire' });
      }
    }

    // Visuals: show Rival's glowing Qi Ward barrier when guarding!
    r.shield = r.guarding ? 80 : 0;
    updatePlayerVisuals(r, t, dt);
    if (r.stunned > 0 || r.frozen > 0) r.body.rotation.z = Math.sin(t * 28) * 0.08;
    else r.body.rotation.z = 0;
    statusVisuals(g, r, dt, true);
  }

  rivalDetonate(at, radius, dmg, el, blastStyle, col) {
    const g = this.g, p = g.player;
    const gy = g.world.floorAt(at.x, at.z);
    g.transients.shockwave(at, col, radius * 1.2, 0.5);
    g.transients.groundFlash(at, col, radius, 0.4);
    if (blastStyle === 'fire' || blastStyle === 'eruption') {
      g.transients.fireballBlast(at, radius * 0.78, 1.45, { mode: 0, lobes: 2, rise: 0.65 });
    } else if (blastStyle === 'thunder') {
      g.schoolfx?.fx_lightning({ to: at, big: true });
    } else {
      g.particles.burst(at, [0xffffff, col], 28, radius * 2.2, { up: 1.1, size: 0.9, life: 0.6 });
    }
    g.world.affect(at.x, at.z, radius * 0.85, [el]);
    const d = Math.hypot(p.pos.x - at.x, p.pos.z - at.z);
    if (d <= radius + p.radius) {
      g.hurtPlayer(dmg * dealtMul(this.rival), { x: at.x, z: at.z, color: col, el, heavy: true });
    }
  }
}
