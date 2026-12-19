/* ---------------- BANDED COMBAT & TREASURE CHESTS (matches video 53:08 & 1:11:51) ---------------- */

function startCombat(groups, cellKey) {
  if (!groups || !groups.length) { renderMaze(); return; }
  const party = getParty();
  const built = [];
  for (const g of groups) {
    const def = MONSTERS[g.type];
    if (!def) continue;
    const units = [];
    for (let i = 0; i < g.count; i++) {
      const hp = ri(def.hp[0], def.hp[1]);
      units.push({ hp, maxHp: hp, asleep: false });
    }
    built.push({
      type: g.type,
      name: def.name,
      plural: def.plural,
      ac: def.ac,
      acMod: 0,
      dmg: def.dmg,
      xp: def.xp,
      gold: def.gold,
      undead: !!def.undead,
      poison: def.poison || 0,
      paraly: def.paraly || 0,
      sprite: def.sprite,
      units,
    });
  }
  if (!built.length) { renderMaze(); return; }

  G.combat = {
    groups: built,
    round: 1,
    phase: 'plan', // plan | resolve | done
    planIdx: -1,
    actions: Array(party.length).fill(null),
    acMods: Array(party.length).fill(0),
    lines: [],
    cellKey: cellKey || null,
    sub: null, // null | 'target' | 'spell' | 'spell_target' | 'use'
    pendingSpell: null,
  };
  G.view = 'combat';
  sfxBad();
  beginPlanningRound();
}

function livingUnits(g) { return g.units.filter(u => u.hp > 0); }
function aliveGroups() { return G.combat ? G.combat.groups.filter(g => livingUnits(g).length > 0) : []; }

function nextPlannable(start) {
  const party = getParty();
  for (let i = start; i < party.length; i++) {
    const c = party[i];
    if (c.status !== 'DEAD' && c.status !== 'ASHES' && c.status !== 'ASLEEP' && c.status !== 'PARALY' && c.hp > 0) return i;
  }
  return -1;
}

function beginPlanningRound() {
  const cb = G.combat;
  if (!cb) return;
  const party = getParty();
  cb.phase = 'plan';
  cb.sub = null;
  cb.actions = Array(party.length).fill(null);
  cb.planIdx = nextPlannable(0);
  if (cb.planIdx === -1) {
    resolveCombatRound();
    return;
  }
  renderCombat();
}

function renderCombat() {
  const cb = G.combat;
  if (!cb) return;
  hideOverlay();
  showStage('combat');

  const groups = cb.groups;
  const lead = aliveGroups()[0] || groups[0];
  setTopBand('COMBAT &mdash; ROUND ' + cb.round, 'LEVEL ' + G.floor);

  // 1) Top Band: Monster groups exactly like "1) 5 SKELETONS           (5)"
  $('combat-top').innerHTML = groups.map((g, i) => {
    const alive = livingUnits(g);
    const asleepCnt = alive.filter(u => u.asleep).length;
    const tag = asleepCnt ? '<span class="en-tag">[ASLEEP:' + asleepCnt + ']</span>' : (g.acMod > 0 ? '<span class="en-tag">[DARK]</span>' : '');
    return '<div class="enemy-row' + (alive.length ? '' : ' dead') + '">' +
      '<span>' + (i + 1) + ') ' + escapeHtml(groupLabel(g.type, g.units.length)) + tag + '</span>' +
      '<span>(' + alive.length + ')</span>' +
    '</div>';
  }).join('');

  // 3) Center Framed Portrait Band: 4-color Apple II pixel monster
  drawPortrait(lead ? lead.sprite : 'SKELETON');

  // 2) Middle Band: Action Prompt OR Resolution Log
  const mid = $('combat-mid');
  if (cb.phase === 'plan') {
    const party = getParty();
    const c = party[cb.planIdx];
    const isFront = cb.planIdx < 3;
    const canSpell = spellsKnownFor(c).some(sp => (sp.mode === 'combat' || sp.mode === 'both') && hasSpellSlot(c, sp));
    const canDispel = (c.cls === 'PRIEST' || c.cls === 'BISHOP' || c.cls === 'LORD') && aliveGroups().some(g => g.undead);
    const hasUsable = c.inv.some(e => { const d = itemDef(e.id); return d && d.slot === 'misc'; });

    if (cb.sub === 'target') {
      const alive = aliveGroups();
      mid.innerHTML =
        '<div class="c-line c-cyan">' + escapeHtml(c.name) + ' — FIGHT WHICH GROUP?</div>' +
        '<div class="wiz-menu" style="margin-top:4px">' +
          alive.map((g, i) => {
            const gIdx = cb.groups.indexOf(g);
            return '<button class="wiz-opt" data-action="tgt:' + gIdx + '"><span>' + (i + 1) + ') ' + escapeHtml(groupLabel(g.type, livingUnits(g).length)) + '</span><span class="dim">AC ' + (g.ac + g.acMod) + '</span></button>';
          }).join('') +
        '</div>';
      wireMidButtons();
      renderKeystrip(alive.map((g, i) => ({ label: (i + 1) + ') ' + g.name, key: 'tgt:' + cb.groups.indexOf(g) })).concat([{ label: 'Esc Back', key: 'back' }]));
      G.handler = k => {
        if (k === 'escape' || k === 'back') { cb.sub = null; renderCombat(); return; }
        if (/^[1-4]$/.test(k) && alive[+k - 1]) k = 'tgt:' + cb.groups.indexOf(alive[+k - 1]);
        if (k.startsWith('tgt:')) {
          const gi = +k.slice(4);
          queueAction({ type: 'fight', label: 'FIGHT', targetGroup: gi });
        }
      };
    } else if (cb.sub === 'spell') {
      const spells = spellsKnownFor(c).filter(sp => (sp.mode === 'combat' || sp.mode === 'both') && hasSpellSlot(c, sp));
      mid.innerHTML =
        '<div class="c-line c-cyan">' + escapeHtml(c.name) + ' — SELECT SPELL:</div>' +
        '<div class="wiz-menu" style="margin-top:4px">' +
          spells.map((sp, i) =>
            '<button class="wiz-opt" data-action="sp:' + sp.id + '"><span>' + (i + 1) + ') ' + sp.id + ' (L' + sp.lvl + ')</span><span class="dim">' + sp.desc + '</span></button>'
          ).join('') +
        '</div>';
      wireMidButtons();
      renderKeystrip(spells.slice(0, 6).map((sp, i) => ({ label: (i + 1) + ') ' + sp.id, key: 'sp:' + sp.id })).concat([{ label: 'Esc Back', key: 'back' }]));
      G.handler = k => {
        if (k === 'escape' || k === 'back') { cb.sub = null; renderCombat(); return; }
        if (/^[1-9]$/.test(k) && spells[+k - 1]) k = 'sp:' + spells[+k - 1].id;
        if (k.startsWith('sp:')) {
          const sp = SPELLS[k.slice(3)];
          if (!sp) return;
          if (sp.target === 'self' || sp.target === 'party' || sp.target === 'all') {
            queueAction({ type: 'spell', label: sp.id, spellId: sp.id });
          } else {
            cb.pendingSpell = sp;
            cb.sub = 'spell_target';
            renderCombat();
          }
        }
      };
    } else if (cb.sub === 'spell_target') {
      const sp = cb.pendingSpell;
      if (sp.target === 'ally') {
        mid.innerHTML =
          '<div class="c-line c-cyan">' + escapeHtml(c.name) + ' — CAST ' + sp.id + ' ON WHO?</div>' +
          '<div class="wiz-menu" style="margin-top:4px">' +
            party.map((a, i) => '<button class="wiz-opt" data-action="at:' + i + '"><span>' + (i + 1) + ') ' + escapeHtml(a.name) + '</span><span class="dim">HP ' + a.hp + '/' + a.maxHp + ' ' + a.status + '</span></button>').join('') +
          '</div>';
        wireMidButtons();
        renderKeystrip(party.map((a, i) => ({ label: (i + 1) + ') ' + a.name, key: 'at:' + i })).concat([{ label: 'Esc Back', key: 'back' }]));
        G.handler = k => {
          if (k === 'escape' || k === 'back') { cb.sub = 'spell'; renderCombat(); return; }
          if (/^[1-6]$/.test(k) && party[+k - 1]) k = 'at:' + (+k - 1);
          if (k.startsWith('at:')) queueAction({ type: 'spell', label: sp.id, spellId: sp.id, targetAlly: +k.slice(3) });
        };
      } else {
        const alive = aliveGroups();
        mid.innerHTML =
          '<div class="c-line c-cyan">' + escapeHtml(c.name) + ' — CAST ' + sp.id + ' ON WHICH GROUP?</div>' +
          '<div class="wiz-menu" style="margin-top:4px">' +
            alive.map((g, i) => '<button class="wiz-opt" data-action="gt:' + cb.groups.indexOf(g) + '"><span>' + (i + 1) + ') ' + escapeHtml(groupLabel(g.type, livingUnits(g).length)) + '</span></button>').join('') +
          '</div>';
        wireMidButtons();
        renderKeystrip(alive.map((g, i) => ({ label: (i + 1) + ') ' + g.name, key: 'gt:' + cb.groups.indexOf(g) })).concat([{ label: 'Esc Back', key: 'back' }]));
        G.handler = k => {
          if (k === 'escape' || k === 'back') { cb.sub = 'spell'; renderCombat(); return; }
          if (/^[1-4]$/.test(k) && alive[+k - 1]) k = 'gt:' + cb.groups.indexOf(alive[+k - 1]);
          if (k.startsWith('gt:')) queueAction({ type: 'spell', label: sp.id, spellId: sp.id, targetGroup: +k.slice(3) });
        };
      }
    } else if (cb.sub === 'use') {
      const items = c.inv.map((e, i) => ({ e, i, d: itemDef(e.id) })).filter(x => x.d && x.d.slot === 'misc');
      mid.innerHTML =
        '<div class="c-line c-cyan">' + escapeHtml(c.name) + ' — USE WHICH ITEM?</div>' +
        '<div class="wiz-menu" style="margin-top:4px">' +
          items.map((x, n) => '<button class="wiz-opt" data-action="ui:' + x.i + '"><span>' + (n + 1) + ') ' + escapeHtml(x.d.name) + '</span></button>').join('') +
        '</div>';
      wireMidButtons();
      renderKeystrip(items.map((x, n) => ({ label: (n + 1) + ') ' + x.d.name, key: 'ui:' + x.i })).concat([{ label: 'Esc Back', key: 'back' }]));
      G.handler = k => {
        if (k === 'escape' || k === 'back') { cb.sub = null; renderCombat(); return; }
        if (/^[1-8]$/.test(k) && items[+k - 1]) k = 'ui:' + items[+k - 1].i;
        if (k.startsWith('ui:')) queueAction({ type: 'use', label: 'USE', invIdx: +k.slice(3) });
      };
    } else {
      // Main per-character action prompt + previous round log snippet
      const recent = cb.lines.slice(-3).map(l => '<div class="c-line ' + (l.cls || 'c-dim') + '">' + escapeHtml(l.t) + '</div>').join('');
      mid.innerHTML =
        recent +
        '<div class="c-line" style="margin-top:4px; color:var(--crt-hi)"><b>' + escapeHtml(c.name) + '</b> (' + (isFront ? 'FRONT ROW' : 'BACK ROW — NO MELEE') + ') OPTIONS:</div>' +
        '<div style="display:flex; flex-wrap:wrap; gap:6px; margin-top:6px">' +
          (isFront ? '<button class="wiz-btn" data-action="f">F)IGHT</button>' : '') +
          '<button class="wiz-btn" data-action="p">P)ARRY</button>' +
          (canSpell ? '<button class="wiz-btn" data-action="s">S)PELL</button>' : '') +
          (canDispel ? '<button class="wiz-btn" data-action="d">D)ISPEL</button>' : '') +
          (hasUsable ? '<button class="wiz-btn" data-action="u">U)SE</button>' : '') +
          '<button class="wiz-btn" data-action="r">R)UN</button>' +
          (cb.planIdx > 0 ? '<button class="wiz-btn" data-action="b">B)ACK</button>' : '') +
        '</div>';
      wireMidButtons();
      renderKeystrip([
        { label: 'F Fight', key: 'f', disabled: !isFront },
        { label: 'P Parry', key: 'p' },
        { label: 'S Spell', key: 's', disabled: !canSpell },
        { label: 'D Dispel', key: 'd', disabled: !canDispel },
        { label: 'U Use', key: 'u', disabled: !hasUsable },
        { label: 'R Run', key: 'r' },
        { label: 'B Undo', key: 'b', disabled: cb.planIdx === 0 },
      ]);
      G.handler = k => {
        if (k === 'f' && isFront) {
          const alive = aliveGroups();
          if (alive.length > 1) { cb.sub = 'target'; renderCombat(); }
          else queueAction({ type: 'fight', label: 'FIGHT', targetGroup: cb.groups.indexOf(alive[0]) });
        }
        else if (k === 'p') queueAction({ type: 'parry', label: 'PARRY' });
        else if (k === 's' && canSpell) { cb.sub = 'spell'; renderCombat(); }
        else if (k === 'd' && canDispel) queueAction({ type: 'dispel', label: 'DISPEL' });
        else if (k === 'u' && hasUsable) { cb.sub = 'use'; renderCombat(); }
        else if (k === 'r') queueAction({ type: 'run', label: 'RUN' });
        else if (k === 'b' && cb.planIdx > 0) {
          for (let j = cb.planIdx - 1; j >= 0; j--) {
            if (cb.actions[j]) { cb.actions[j] = null; cb.planIdx = j; break; }
          }
          renderCombat();
        }
      };
    }
  } else {
    // Resolution log display (matches "A SKELETON LEAPS AT ERIC AND MISSES")
    mid.innerHTML = cb.lines.map(l => '<div class="c-line ' + (l.cls || '') + '">' + escapeHtml(l.t) + '</div>').join('');
    mid.scrollTop = mid.scrollHeight;
    renderKeystrip([{ label: 'Enter / Space Continue', key: 'enter' }]);
    G.handler = k => {
      if (k === 'enter' || k === ' ' || k === 'next') advanceAfterResolve();
    };
  }

  renderRoster();
}

function wireMidButtons() {
  $('combat-mid').querySelectorAll('[data-action]').forEach(b => {
    b.addEventListener('click', () => doKey(b.dataset.action));
  });
}

function queueAction(act) {
  const cb = G.combat;
  cb.actions[cb.planIdx] = act;
  cb.sub = null;
  cb.pendingSpell = null;
  const nxt = nextPlannable(cb.planIdx + 1);
  if (nxt === -1) {
    resolveCombatRound();
  } else {
    cb.planIdx = nxt;
    renderCombat();
  }
}

function indef(name) {
  return (/^[AEIOU]/i.test(name) ? 'AN ' : 'A ') + name;
}

function cLog(text, cls) {
  if (!G.combat) return;
  G.combat.lines.push({ t: String(text).toUpperCase(), cls: cls || '' });
  if (G.combat.lines.length > 40) G.combat.lines.shift();
}

function resolveCombatRound() {
  const cb = G.combat;
  cb.phase = 'resolve';
  cb.lines = [];
  const party = getParty();

  // Apply PARRY AC bonus (-2 AC for this round)
  const parryBonus = Array(party.length).fill(0);
  party.forEach((c, idx) => {
    if (cb.actions[idx] && cb.actions[idx].type === 'parry') parryBonus[idx] = -2;
  });

  // Build initiative queue: party members + monster groups
  const actors = [];
  party.forEach((c, idx) => {
    if (cb.actions[idx]) actors.push({ kind: 'hero', idx, init: c.stats.agi + ri(1, 10) });
  });
  cb.groups.forEach((g, gi) => {
    if (livingUnits(g).length > 0) actors.push({ kind: 'monster', gi, init: 7 + ri(1, 10) });
  });
  actors.sort((a, b) => b.init - a.init);

  let fled = false;
  for (const act of actors) {
    if (aliveGroups().length === 0 || partyWiped() || fled) break;

    if (act.kind === 'hero') {
      const c = party[act.idx];
      const q = cb.actions[act.idx];
      if (!c || !q || c.status === 'DEAD' || c.status === 'ASHES' || c.status === 'PARALY' || c.status === 'ASLEEP' || c.hp <= 0) continue;

      if (q.type === 'parry') {
        cLog(c.name + ' PARRIES.', 'c-dim');
      } else if (q.type === 'run') {
        const chance = clamp(0.40 + c.stats.agi * 0.02 - G.floor * 0.05, 0.25, 0.85);
        if (Math.random() < chance) {
          cLog(c.name + ' LEADS THE PARTY IN RETREAT — YOU ESCAPE!', 'c-good');
          fled = true;
          break;
        } else {
          cLog(c.name + ' TRIES TO RUN, BUT CANNOT ESCAPE!', 'c-warn');
        }
      } else if (q.type === 'fight') {
        let g = cb.groups[q.targetGroup];
        if (!g || !livingUnits(g).length) g = aliveGroups()[0];
        if (!g) break;
        const targetUnit = livingUnits(g)[0];
        const wp = equippedWeapon(c);
        const swings = (c.cls === 'FIGHTER' || c.cls === 'SAMURAI' || c.cls === 'LORD' || c.cls === 'NINJA')
          ? 1 + Math.floor(c.level / 5) : 1;
        let totalDmg = 0, hits = 0;
        for (let s = 0; s < swings; s++) {
          const strBonus = c.stats.str >= 16 ? 2 : c.stats.str >= 13 ? 1 : 0;
          const hitMod = (wp ? wp.hit : 0) + Math.floor(c.level / 2) + strBonus;
          const targetAc = (g.ac + g.acMod) + (targetUnit.asleep ? 4 : 0);
          // Classic descending AC hit formula: need d20 + hitMod >= 20 - targetAc
          if (ri(1, 20) + hitMod >= (20 - targetAc)) {
            const lo = wp ? wp.dmg[0] : 1, hi = wp ? wp.dmg[1] : 3;
            const d = Math.max(1, ri(lo, hi) + strBonus);
            totalDmg += d; hits++;
          }
        }
        if (hits > 0) {
          targetUnit.hp -= totalDmg;
          targetUnit.asleep = false;
          sfxHit();
          if (targetUnit.hp <= 0) {
            cLog(c.name + ' STRIKES ' + g.name + ' FOR ' + totalDmg + ' AND KILLS IT!', 'c-good');
          } else {
            cLog(c.name + ' HITS ' + g.name + ' FOR ' + totalDmg + ' DAMAGE.', 'c-good');
          }
        } else {
          cLog(c.name + ' SWINGS AT ' + g.name + ' AND MISSES.', 'c-dim');
        }
      } else if (q.type === 'dispel') {
        const ug = aliveGroups().find(g => g.undead);
        if (!ug) { cLog(c.name + ' INVOKES DISPEL, BUT NO UNDEAD REMAIN.', 'c-dim'); continue; }
        let dispelled = 0;
        for (const u of livingUnits(ug)) {
          if (Math.random() < clamp(0.45 + c.level * 0.08, 0.4, 0.9)) {
            u.hp = 0; dispelled++;
          }
        }
        if (dispelled > 0) { sfxHeal(); cLog(c.name + ' DISPELS ' + dispelled + ' ' + (dispelled === 1 ? ug.name : ug.plural) + '!', 'c-cyan'); }
        else cLog(c.name + ' TRIES TO DISPEL ' + ug.plural + ' — NO EFFECT!', 'c-warn');
      } else if (q.type === 'spell') {
        const sp = SPELLS[q.spellId];
        if (!sp || !spendSpellSlot(c, sp)) { cLog(c.name + ' FIZZLES ' + (q.spellId || 'SPELL') + '.', 'c-warn'); continue; }
        if (sp.target === 'self' && sp.acBuff) {
          cb.acMods[act.idx] = (cb.acMods[act.idx] || 0) + sp.acBuff;
          sfxHeal();
          cLog(c.name + ' CASTS ' + sp.id + ' (AC ' + sp.acBuff + ')!', 'c-cyan');
        } else if (sp.target === 'party' && sp.acBuff) {
          G.partyACBuff += sp.acBuff;
          sfxHeal();
          cLog(c.name + ' CASTS ' + sp.id + ' — PARTY AC IMPROVED BY ' + Math.abs(sp.acBuff) + '!', 'c-cyan');
        } else if (sp.target === 'ally') {
          const ally = party[q.targetAlly];
          if (ally && ally.status !== 'DEAD' && ally.status !== 'ASHES') {
            sfxHeal();
            if (sp.heal) {
              const amt = rollDice(sp.heal[0], sp.heal[1]);
              ally.hp = Math.min(ally.maxHp, ally.hp + amt);
              cLog(c.name + ' CASTS ' + sp.id + ' ON ' + ally.name + ' (+' + amt + ' HP).', 'c-good');
            } else if (sp.effect === 'cure') {
              if (ally.status === 'POISON') ally.status = 'OK';
              cLog(c.name + ' CURES ' + ally.name + ' OF POISON!', 'c-good');
            } else if (sp.effect === 'paraly') {
              if (ally.status === 'PARALY' || ally.status === 'ASLEEP') ally.status = 'OK';
              cLog(c.name + ' CASTS DIALKO ON ' + ally.name + '!', 'c-good');
            } else if (sp.effect === 'madi') {
              ally.status = 'OK'; ally.hp = ally.maxHp;
              cLog(c.name + ' CASTS MADI — ' + ally.name + ' FULLY RESTORED!', 'c-good');
            }
          }
        } else if (sp.target === 'all') {
          sfxHit();
          let kills = 0;
          for (const g of aliveGroups()) {
            for (const u of livingUnits(g)) {
              u.hp -= rollDice(sp.dmg[0], sp.dmg[1]);
              if (u.hp <= 0) kills++;
            }
          }
          cLog(c.name + ' UNLEASHES ' + sp.id + '! (' + kills + ' SLAIN)', 'c-mag');
        } else {
          let g = cb.groups[q.targetGroup];
          if (!g || !livingUnits(g).length) g = aliveGroups()[0];
          if (!g) break;
          if (sp.effect === 'sleep') {
            let slept = 0;
            for (const u of livingUnits(g)) {
              if (Math.random() < 0.72) { u.asleep = true; slept++; }
            }
            sfxHeal();
            cLog(c.name + ' CASTS KATINO — ' + slept + ' ' + g.plural + ' FALL ASLEEP!', 'c-cyan');
          } else if (sp.effect === 'dark') {
            g.acMod += 2;
            sfxHeal();
            cLog(c.name + ' CASTS DILTO — ' + g.plural + ' SHROUDED IN DARKNESS!', 'c-cyan');
          } else if (sp.target === 'one') {
            const u = livingUnits(g)[0];
            const d = rollDice(sp.dmg[0], sp.dmg[1]);
            u.hp -= d; sfxHit();
            cLog(c.name + ' CASTS ' + sp.id + ' AT ' + g.name + ' FOR ' + d + (u.hp <= 0 ? ' — SLAIN!' : '!'), 'c-mag');
          } else {
            let kills = 0, tot = 0;
            for (const u of livingUnits(g)) {
              const d = rollDice(sp.dmg[0], sp.dmg[1]);
              u.hp -= d; tot += d;
              if (u.hp <= 0) kills++;
            }
            sfxHit();
            cLog(c.name + ' CASTS ' + sp.id + ' ON ' + g.plural + ' (' + tot + ' DMG, ' + kills + ' SLAIN)!', 'c-mag');
          }
        }
      } else if (q.type === 'use') {
        const entry = c.inv[q.invIdx];
        const d = entry && itemDef(entry.id);
        if (d && d.use === 'heal') {
          const amt = rollDice(d.power[0], d.power[1]);
          c.hp = Math.min(c.maxHp, c.hp + amt);
          c.inv.splice(q.invIdx, 1);
          sfxHeal();
          cLog(c.name + ' DRINKS ' + d.name + ' (+' + amt + ' HP).', 'c-good');
        } else if (d && d.use === 'cure') {
          if (c.status === 'POISON') c.status = 'OK';
          c.inv.splice(q.invIdx, 1);
          sfxHeal();
          cLog(c.name + ' DRINKS ' + d.name + ' — POISON CURED!', 'c-good');
        } else if (d && d.use === 'sleep') {
          const g = aliveGroups()[0];
          if (g) livingUnits(g).forEach(u => { if (Math.random() < 0.7) u.asleep = true; });
          c.inv.splice(q.invIdx, 1);
          sfxHeal();
          cLog(c.name + ' READS SCROLL OF KATINO!', 'c-cyan');
        }
      }
    } else {
      // Monster group turn: melee targets living FRONT ROW (0-2) first!
      const g = cb.groups[act.gi];
      for (const u of livingUnits(g)) {
        if (partyWiped()) break;
        if (u.asleep) {
          if (Math.random() < 0.25) { u.asleep = false; cLog(indef(g.name) + ' WAKES UP!', 'c-warn'); }
          continue;
        }
        const living = party.map((c, i) => ({ c, i })).filter(x => x.c.status !== 'DEAD' && x.c.status !== 'ASHES' && x.c.hp > 0);
        if (!living.length) break;
        const front = living.filter(x => x.i < 3);
        const pool = front.length ? front : living;
        const pick = pool[ri(0, pool.length - 1)];
        const hero = pick.c;
        const heroAc = Math.max(-10, hero.ac + (cb.acMods[pick.i] || 0) + parryBonus[pick.i] + (G.partyACBuff || 0));
        const verb = g.type === 'SKELETON' ? 'LEAPS AT' : g.type === 'GIANT_RAT' ? 'BITES AT' : 'ATTACKS';
        if (ri(1, 20) + Math.floor(g.xp / 200) >= (20 - heroAc)) {
          const dmg = ri(g.dmg[0], g.dmg[1]);
          hero.hp = Math.max(0, hero.hp - dmg);
          sfxHit();
          let extra = '';
          if (hero.hp <= 0) {
            hero.status = 'DEAD';
            extra = ' — ' + hero.name + ' IS SLAIN!';
          } else if (g.poison && hero.status === 'OK' && Math.random() < g.poison) {
            hero.status = 'POISON';
            extra = ' AND POISONS ' + hero.name + '!';
          } else if (g.paraly && hero.status === 'OK' && Math.random() < g.paraly) {
            hero.status = 'PARALY';
            extra = ' AND PARALYZES ' + hero.name + '!';
          }
          cLog(indef(g.name) + ' ' + verb + ' ' + hero.name + ' FOR ' + dmg + '!' + extra, 'c-bad');
        } else {
          cLog(indef(g.name) + ' ' + verb + ' ' + hero.name + ' AND MISSES.', 'c-dim');
        }
      }
    }
  }

  if (fled) {
    cb.outcome = 'fled';
  } else if (partyWiped()) {
    cb.outcome = 'wipe';
    cLog('YOUR PARTY HAS BEEN ANNIHILATED...', 'c-bad');
  } else if (aliveGroups().length === 0) {
    cb.outcome = 'win';
    const totalXp = cb.groups.reduce((s, g) => s + g.xp * g.units.length, 0);
    const living = aliveParty();
    const xpEach = living.length ? Math.max(1, Math.floor(totalXp / living.length)) : 0;
    living.forEach(c => { c.xp += xpEach; });
    cLog('VICTORY! EACH SURVIVOR RECEIVES ' + xpEach + ' E.P.', 'c-good');
    if (cb.cellKey) {
      const m = getMaze(G.floor);
      if (m.encounters) delete m.encounters[cb.cellKey];
    }
    sfxHeal();
  } else {
    cb.outcome = 'continue';
    cLog('PRESS ENTER FOR NEXT ROUND.', 'c-cyan');
  }

  renderCombat();
}

function advanceAfterResolve() {
  const cb = G.combat;
  if (!cb) return;
  if (cb.outcome === 'fled') {
    G.combat = null;
    G.partyACBuff = 0;
    renderMaze();
    return;
  }
  if (cb.outcome === 'wipe') {
    G.combat = null;
    G.partyACBuff = 0;
    G.floor = 1;
    renderCastle();
    return;
  }
  if (cb.outcome === 'win') {
    const baseGold = cb.groups.reduce((s, g) => s + g.gold * g.units.length, 0);
    G.combat = null;
    G.partyACBuff = 0;
    // 80% chance of a classic Wizardry Treasure Chest!
    if (Math.random() < 0.80) {
      startChest(baseGold);
    } else {
      const living = aliveParty();
      const share = living.length ? Math.floor(baseGold / living.length) : 0;
      living.forEach(c => { c.gold += share; });
      msg('FOUND ' + baseGold + ' GP ON THE FALLEN FOES (' + share + ' GP EACH).', 'good');
      renderMaze();
    }
    return;
  }
  cb.round += 1;
  beginPlanningRound();
}

/* ---------------- TREASURE CHEST & TRAP SCREEN (matches video 53:08) ---------------- */
const TRAPS = [
  { id: 'NONE',          name: 'UNTRAPPED' },
  { id: 'POISON_NEEDLE', name: 'POISON NEEDLE' },
  { id: 'GAS_BOMB',      name: 'GAS BOMB' },
  { id: 'CROSSBOW_BOLT', name: 'CROSSBOW BOLT' },
  { id: 'EXPLODING_BOX', name: 'EXPLODING BOX' },
  { id: 'STUNNER',       name: 'STUNNER' },
  { id: 'ALARM',         name: 'ALARM' },
];

function startChest(baseGold) {
  const isTrapped = Math.random() < 0.72;
  const trap = isTrapped ? TRAPS[ri(1, TRAPS.length - 1)] : TRAPS[0];
  const gold = Math.max(15, Math.floor(baseGold * (1.2 + Math.random() * 0.8)));
  let lootId = null;
  if (Math.random() < 0.38) {
    const maxTier = Math.min(LOOT_TABLE.length - 1, 2 + G.floor * 2);
    lootId = LOOT_TABLE[ri(0, maxTier)];
  }
  G.chest = {
    trap,
    gold,
    lootId,
    suspected: null,
    disarmed: !isTrapped,
    lines: ['YOU DISCOVER A WOODEN TREASURE CHEST!'],
    sub: null, // null | 'pick_actor' | 'pick_trap' | 'done'
    pendingVerb: null,
  };
  G.view = 'chest';
  renderChest();
}

function renderChest() {
  const ch = G.chest;
  if (!ch) { renderMaze(); return; }
  showStage('combat');
  setTopBand('TREASURE CHEST', 'LEVEL ' + G.floor);
  drawPortrait('CHEST');

  const top = $('combat-top');
  const mid = $('combat-mid');

  if (ch.sub === 'done') {
    top.innerHTML = '<div>CHEST RESOLVED.</div>';
    mid.innerHTML = ch.lines.map(l => '<div class="c-line">' + escapeHtml(l) + '</div>').join('') +
      '<div class="c-line c-cyan" style="margin-top:6px">PRESS ENTER TO CONTINUE.</div>';
    renderRoster();
    renderKeystrip([{ label: 'Enter Continue', key: 'enter' }]);
    G.handler = k => {
      if (k === 'enter' || k === ' ' || k === 'l' || k === 'escape') {
        const triggerAlarm = ch.alarmTriggered;
        G.chest = null;
        if (partyWiped()) { G.floor = 1; renderCastle(); }
        else if (triggerAlarm) startCombat(rollEncounter(G.floor), null);
        else renderMaze();
      }
    };
    return;
  }

  top.innerHTML =
    '<div style="margin-bottom:4px"><b>A CHEST!</b> &nbsp; YOU MAY:</div>' +
    '<div style="display:flex; flex-wrap:wrap; gap:14px; font-size:12px">' +
      '<span>O)PEN</span><span>I)NSPECT</span><span>C)ALFO</span><span>D)ISARM</span><span>L)EAVE ALONE</span>' +
    '</div>';

  if (ch.sub === 'pick_actor') {
    const living = actionableParty();
    mid.innerHTML =
      '<div class="c-line c-cyan">WHO WILL ' + ch.pendingVerb.toUpperCase() + ' THE CHEST?</div>' +
      '<div class="wiz-menu" style="margin-top:4px">' +
        living.map((c, i) => {
          const hint = ch.pendingVerb === 'calfo'
            ? (spellsKnownFor(c).some(s => s.id === 'CALFO' && hasSpellSlot(c, s)) ? 'HAS CALFO' : 'NO CALFO')
            : (c.cls === 'THIEF' || c.cls === 'NINJA' ? 'EXPERT' : 'AGI ' + c.stats.agi);
          return '<button class="wiz-opt" data-action="act:' + c.id + '"><span>' + (i + 1) + ') ' + escapeHtml(c.name) + ' (' + classCode(c) + ')</span><span class="dim">' + hint + '</span></button>';
        }).join('') +
      '</div>';
    wireMidButtons();
    renderKeystrip(living.map((c, i) => ({ label: (i + 1) + ') ' + c.name, key: 'act:' + c.id })).concat([{ label: 'Esc Back', key: 'back' }]));
    G.handler = k => {
      if (k === 'escape' || k === 'back') { ch.sub = null; renderChest(); return; }
      if (/^[1-6]$/.test(k) && living[+k - 1]) k = 'act:' + living[+k - 1].id;
      if (k.startsWith('act:')) {
        const hero = living.find(c => c.id === k.slice(4));
        if (hero) executeChestVerb(ch.pendingVerb, hero);
      }
    };
  } else if (ch.sub === 'pick_trap') {
    const hero = ch.disarmHero;
    mid.innerHTML =
      '<div class="c-line c-cyan">' + escapeHtml(hero.name) + ' — DISARM WHICH TRAP?</div>' +
      '<div class="wiz-menu" style="margin-top:4px">' +
        TRAPS.slice(1).map((t, i) =>
          '<button class="wiz-opt" data-action="trp:' + t.id + '"><span>' + (i + 1) + ') ' + t.name + '</span></button>'
        ).join('') +
      '</div>';
    wireMidButtons();
    renderKeystrip(TRAPS.slice(1).map((t, i) => ({ label: (i + 1) + ') ' + t.name, key: 'trp:' + t.id })).concat([{ label: 'Esc Back', key: 'back' }]));
    G.handler = k => {
      if (k === 'escape' || k === 'back') { ch.sub = null; renderChest(); return; }
      if (/^[1-6]$/.test(k) && TRAPS[+k]) k = 'trp:' + TRAPS[+k].id;
      if (k.startsWith('trp:')) attemptDisarm(hero, k.slice(4));
    };
  } else {
    mid.innerHTML = ch.lines.map(l => '<div class="c-line">' + escapeHtml(l) + '</div>').join('');
    mid.scrollTop = mid.scrollHeight;
    renderKeystrip([
      { label: 'O Open', key: 'o' },
      { label: 'I Inspect', key: 'i' },
      { label: 'C Calfo', key: 'c' },
      { label: 'D Disarm', key: 'd' },
      { label: 'L Leave Alone', key: 'l' },
    ]);
    G.handler = k => {
      if (k === 'o') { ch.pendingVerb = 'open'; ch.sub = 'pick_actor'; renderChest(); }
      else if (k === 'i') { ch.pendingVerb = 'inspect'; ch.sub = 'pick_actor'; renderChest(); }
      else if (k === 'c') { ch.pendingVerb = 'calfo'; ch.sub = 'pick_actor'; renderChest(); }
      else if (k === 'd') { ch.pendingVerb = 'disarm'; ch.sub = 'pick_actor'; renderChest(); }
      else if (k === 'l' || k === 'escape') {
        msg('YOU LEAVE THE CHEST UNTOUCHED.', 'dim');
        G.chest = null;
        renderMaze();
      }
    };
  }
  renderRoster();
}

function executeChestVerb(verb, hero) {
  const ch = G.chest;
  ch.sub = null;
  if (verb === 'inspect') {
    const skill = (hero.cls === 'THIEF' ? 0.65 : hero.cls === 'NINJA' ? 0.55 : 0.25) + hero.stats.agi * 0.015;
    // Slight chance of accidentally springing the trap if non-thief fumbles
    if (!ch.disarmed && Math.random() < (hero.cls === 'THIEF' ? 0.04 : 0.14)) {
      ch.lines.push(hero.name + ' FUMBLES WHILE INSPECTING AND SPRINGS THE TRAP!');
      triggerTrap(hero);
      return;
    }
    if (Math.random() < skill) {
      ch.suspected = ch.trap.name;
      sfxHeal();
      ch.lines.push(hero.name + ' INSPECTS THE CHEST: IT LOOKS LIKE ' + (ch.disarmed ? 'UNTRAPPED' : ch.trap.name) + '.');
    } else {
      const fake = TRAPS[ri(0, TRAPS.length - 1)].name;
      ch.lines.push(hero.name + ' IS UNSURE... THINKS IT MIGHT BE ' + fake + '.');
    }
    renderChest();
  } else if (verb === 'calfo') {
    const sp = SPELLS.CALFO;
    if (!spellsKnownFor(hero).some(s => s.id === 'CALFO') || !spendSpellSlot(hero, sp)) {
      sfxBad();
      ch.lines.push(hero.name + ' DOES NOT HAVE CALFO AVAILABLE!');
      renderChest();
      return;
    }
    sfxHeal();
    const accurate = Math.random() < 0.95;
    const seen = accurate ? (ch.disarmed ? 'UNTRAPPED' : ch.trap.name) : TRAPS[ri(0, TRAPS.length - 1)].name;
    ch.lines.push(hero.name + ' CASTS CALFO: THE TRAP IS ' + seen + '!');
    renderChest();
  } else if (verb === 'disarm') {
    ch.disarmHero = hero;
    ch.sub = 'pick_trap';
    renderChest();
  } else if (verb === 'open') {
    if (!ch.disarmed) {
      triggerTrap(hero);
      return;
    }
    grantChestLoot();
  }
}

function attemptDisarm(hero, guessId) {
  const ch = G.chest;
  ch.sub = null;
  if (ch.disarmed) {
    ch.lines.push('THE CHEST WAS NOT TRAPPED.');
    renderChest();
    return;
  }
  const skill = (hero.cls === 'THIEF' ? 0.68 : hero.cls === 'NINJA' ? 0.55 : 0.22) + hero.stats.agi * 0.015 + hero.level * 0.02;
  if (guessId === ch.trap.id && Math.random() < skill) {
    ch.disarmed = true;
    sfxHeal();
    ch.lines.push(hero.name + ' DISARMS THE ' + ch.trap.name + '!');
    renderChest();
  } else {
    ch.lines.push(hero.name + ' FAILS TO DISARM THE TRAP!');
    triggerTrap(hero);
  }
}

function triggerTrap(opener) {
  const ch = G.chest;
  const tid = ch.trap.id;
  ch.disarmed = true;
  sfxBad();
  ch.lines.push('TRAP TRIGGERED: ' + ch.trap.name + '!');
  const living = aliveParty();
  if (tid === 'POISON_NEEDLE') {
    opener.status = 'POISON';
    opener.hp = Math.max(1, opener.hp - ri(1, 4));
    ch.lines.push(opener.name + ' IS PRICKED AND POISONED!');
  } else if (tid === 'CROSSBOW_BOLT') {
    const dmg = rollDice(Math.max(1, G.floor), 6);
    opener.hp = Math.max(0, opener.hp - dmg);
    ch.lines.push('A BOLT STRIKES ' + opener.name + ' FOR ' + dmg + ' DAMAGE!');
    if (opener.hp <= 0) { opener.status = 'DEAD'; ch.lines.push(opener.name + ' IS KILLED!'); }
  } else if (tid === 'GAS_BOMB') {
    for (const c of living) {
      if (Math.random() < 0.55) { c.status = 'POISON'; ch.lines.push(c.name + ' IS POISONED BY GAS!'); }
    }
  } else if (tid === 'EXPLODING_BOX') {
    for (const c of living) {
      const dmg = rollDice(Math.max(1, G.floor), 6);
      c.hp = Math.max(0, c.hp - dmg);
      if (c.hp <= 0) { c.status = 'DEAD'; ch.lines.push(c.name + ' IS BLASTED FOR ' + dmg + ' AND DIES!'); }
      else ch.lines.push(c.name + ' TAKES ' + dmg + ' BLAST DAMAGE!');
    }
  } else if (tid === 'STUNNER') {
    opener.status = 'PARALY';
    ch.lines.push(opener.name + ' IS PARALYZED!');
  } else if (tid === 'ALARM') {
    ch.alarmTriggered = true;
    ch.lines.push('AN ALARM RINGS THROUGH THE CORRIDOR! MONSTERS APPROACH!');
  }
  grantChestLoot(true);
}

function grantChestLoot(fromTrap) {
  const ch = G.chest;
  const living = aliveParty();
  if (living.length) {
    const share = Math.max(1, Math.floor(ch.gold / living.length));
    living.forEach(c => { c.gold += share; });
    ch.lines.push('THE PARTY FINDS ' + ch.gold + ' GOLD PIECES (' + share + ' GP EACH)!');
    if (ch.lootId) {
      const holder = living.find(c => c.inv.length < 8);
      if (holder) {
        const d = itemDef(ch.lootId);
        const entry = { id: ch.lootId, equipped: false, identified: !d.unid, cursed: !!d.cursed };
        holder.inv.push(entry);
        ch.lines.push(holder.name + ' FOUND: ' + itemDisplayName(entry) + '!');
      }
    }
    if (!fromTrap) sfxHeal();
  }
  ch.sub = 'done';
  renderChest();
}
