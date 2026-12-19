/* ---------------- COMBAT -------------------- */
function startCombat(groups, cellKey) {
  if (!groups || groups.length === 0) { renderMaze(); return; }
  const comp = { groups: [], round: 1, turnIdx: 0, phase: 'party', cellKey: cellKey || null };
  for (const g of groups) {
    const def = MONSTERS[g.type];
    if (!def) continue;
    const totalHp = def.hp * g.count;
    comp.groups.push({ type: g.type, count: g.count, hp: totalHp, maxHp: totalHp, ac: def.ac, dmg: def.dmg, xp: def.xp, gold: def.gold, asleep: false });
  }
  if (comp.groups.length === 0) { renderMaze(); return; }
  G.combat = comp;
  G.view = 'combat';
  msg('Encounter! ' + describeGroups(groups) + '!', 'warn');
  sfxBad();
  comp.acted = [];
  comp.turnIdx = firstActive(0);
  renderCombat();
}

/* Returns the first conscious, living party member at or after index `start`.
   Does NOT wrap: the caller passes start = turnIdx + 1 to advance the round. */
function firstActive(start) {
  const party = G.party;
  for (let i = start; i < party.length; i++) {
    const c = party[i];
    if (c.status !== 'DEAD' && c.status !== 'ASHES' && c.status !== 'ASLEEP' && c.hp > 0) return i;
  }
  return -1;
}

function aliveGroups() { return G.combat.groups.filter(g => g.hp > 0); }

function renderCombat() {
  if (!G.combat) return;
  hideOverlay();
  setPrompt('COMBAT', 'ROUND ' + G.combat.round + '  |  FLOOR ' + G.floor);
  renderKeystrip([
    { label: 'F Fight', key: 'f' },
    { label: 'C Cast', key: 'c' },
    { label: 'U Use', key: 'u' },
    { label: 'R Run', key: 'r' },
    { label: 'P Pass', key: 'p' },
  ]);
  G.handler = k => combatKey(k);
  renderAll();
}

function combatKey(k) {
  const comp = G.combat;
  if (!comp) { renderMaze(); return; }
  const c = G.party[comp.turnIdx];
  if (!c || c.status === 'DEAD' || c.status === 'ASHES') { nextTurn(); renderCombat(); return; }
  if (k === 'p') { nextTurn(); renderCombat(); return; }
  if (k === 'r') { combatRun(); return; }
  if (k === 'f') { combatAttack(c); return; }
  if (k === 'c') { showSpellMenu(c); return; }
  if (k === 'u') { combatUse(c); return; }
}

function combatAttack(c) {
  const comp = G.combat;
  const groups = aliveGroups();
  if (!groups.length) { victory(); return; }
  if (groups.length > 1) { chooseTarget(c, groups, g => resolveAttack(c, g)); return; }
  resolveAttack(c, groups[0]);
}

/* Let the player pick which monster group to hit when more than one is alive. */
function chooseTarget(c, groups, cb) {
  const rows = groups.map((g, i) =>
    '<div style="display:flex; justify-content:space-between; padding:6px; border-bottom:1px dotted #222; gap:10px">' +
    '<span><b>' + (i + 1) + '.</b> ' + groupName(g.type, g.count) +
    ' <span style="color:#888">(' + g.hp + '/' + g.maxHp + ' HP, AC ' + g.ac + ')</span></span>' +
    '<button class="btn" data-action="target:' + i + '">STRIKE</button></div>').join('');
  showOverlay('<h2>' + escapeHtml(c.name) + ' — CHOOSE A TARGET</h2><div style="min-width:420px">' + rows + '</div>');
  G.handler = k => {
    const m = /^target:(\d+)$/.exec(k);
    if (m && groups[+m[1]]) { hideOverlay(); cb(groups[+m[1]]); return; }
    if (/^[1-9]$/.test(k) && groups[+k - 1]) { hideOverlay(); cb(groups[+k - 1]); return; }
    if (k === 'escape') { hideOverlay(); renderCombat(); }
  };
}

function resolveAttack(c, target) {
  const wp = WEAPONS.find(w => w.id === c.weapon);
  const wpBonus = wp ? wp.bonus : 0;
  const wpLo = wp ? wp.dmg[0] : 1, wpHi = wp ? wp.dmg[1] : 4;
  const roll = roll3d6() + Math.floor(c.level / 3);
  const hit = roll >= target.ac;
  if (hit) {
    const dmg = ri(wpLo, wpHi) + wpBonus;
    target.hp -= dmg;
    sfxHit();
    msg(c.name + ' hits ' + groupName(target.type, target.count) + ' for ' + dmg + '.', 'good');
    if (target.hp <= 0) {
      msg(groupName(target.type, target.count) + ' defeated!', 'good');
      sfxHeal();
    }
  } else {
    msg(c.name + ' misses ' + groupName(target.type, target.count) + '.', 'dim');
  }
  if (aliveGroups().length === 0) { victory(); return; }
  nextTurn(); renderCombat();
}

function showSpellMenu(c) {
  const spells = c.spellsKnown || [];
  if (spells.length === 0) { msg('No spells known.', 'warn'); renderCombat(); return; }
  if (c.sp <= 0) { msg('No SP left.', 'warn'); renderCombat(); return; }
  const rows = spells.map(s => {
    const sp = SPELLS[s];
    return '<div style="display:flex; justify-content:space-between; padding:6px; border-bottom:1px dotted #222; gap:8px"><span><b>' + sp.name + '</b> <span style="color:#888">' + sp.desc + '</span></span><button class="btn" data-action="cast:' + s + '">CAST</button></div>';
  }).join('');
  showOverlay('<h2>CAST</h2><div style="max-height:280px; overflow:auto; min-width:380px">' + rows + '</div><button class="btn" data-action="back">BACK</button>');
  G.handler = k => {
    if (k === 'back' || k === 'escape') { renderCombat(); return; }
    const m = /^cast:(.+)$/.exec(k);
    if (m) { castSpell(c, m[1]); return; }
  };
}

function castSpell(c, spellId) {
  const sp = SPELLS[spellId];
  if (!sp) { renderCombat(); return; }
  if (c.sp <= 0) { msg('No SP left.', 'warn'); renderCombat(); return; }
  c.sp -= 1;
  hideOverlay();
  const healGroup = sp.heal || sp.effect === 'cure';
  if (healGroup) {
    const list = aliveParty().filter(a => a.status !== 'DEAD' && a.status !== 'ASHES');
    if (sp.target === 'group') {
      const heal = ri(sp.heal[0], sp.heal[1]);
      for (const a of list) a.hp = Math.min(a.maxHp, a.hp + heal);
      msg(c.name + ' casts ' + sp.name + ' — party healed ' + heal + '.', 'good');
      sfxHeal();
    } else {
      // single target selection
      showAllyTarget(c, sp, list);
      return;
    }
  } else {
    // damage/sleep targeting enemy groups
    const groups = aliveGroups();
    if (!groups.length) { victory(); return; }
    if (sp.target === 'group' && sp.effect !== 'sleep') {
      // pick a group to hit
      showGroupTarget(c, sp, groups);
      return;
    }
    if (sp.effect === 'sleep') {
      showGroupTarget(c, sp, groups);
      return;
    }
    // single-group damage
    showGroupTarget(c, sp, groups);
    return;
  }
  if (checkCombatEnd()) return;
  nextTurn(); renderCombat();
}

function showAllyTarget(c, sp, list) {
  const rows = list.map((a, i) => '<div style="display:flex; justify-content:space-between; padding:4px 6px; border-bottom:1px dotted #222"><span>' + escapeHtml(a.name) + ' <span style="color:#888">' + a.status + ' ' + a.hp + '/' + a.maxHp + '</span></span><button class="btn" data-action="ally:' + i + '">TARGET</button></div>').join('');
  showOverlay('<h2>TARGET ' + sp.name + '</h2><div>' + rows + '</div><button class="btn" data-action="back">BACK</button>');
  G.handler = k => {
    if (k === 'back' || k === 'escape') { showSpellMenu(c); return; }
    const m = /^ally:(\d+)$/.exec(k);
    if (m) { resolveAllySpell(c, sp, list[parseInt(m[1], 10)]); return; }
  };
}

function resolveAllySpell(c, sp, ally) {
  if (!ally) { showSpellMenu(c); return; }
  hideOverlay();
  if (sp.effect === 'cure') {
    ally.status = 'OK';
    msg(c.name + ' cures ' + ally.name + '.', 'good');
    sfxHeal();
  } else if (sp.heal) {
    const heal = ri(sp.heal[0], sp.heal[1]);
    ally.hp = Math.min(ally.maxHp, ally.hp + heal);
    msg(c.name + ' casts ' + sp.name + ' on ' + ally.name + ' — healed ' + heal + '.', 'good');
    sfxHeal();
  }
  if (checkCombatEnd()) return;
  nextTurn(); renderCombat();
}

function showGroupTarget(c, sp, groups) {
  const rows = groups.map((g, i) => '<div style="display:flex; justify-content:space-between; padding:4px 6px; border-bottom:1px dotted #222"><span>' + groupName(g.type, g.count) + ' <span style="color:#888">HP ' + g.hp + '/' + g.maxHp + '</span></span><button class="btn" data-action="group:' + i + '">TARGET</button></div>').join('');
  showOverlay('<h2>TARGET ' + sp.name + '</h2><div>' + rows + '</div><button class="btn" data-action="back">BACK</button>');
  G.handler = k => {
    if (k === 'back' || k === 'escape') { showSpellMenu(c); return; }
    const m = /^group:(\d+)$/.exec(k);
    if (m) { resolveGroupSpell(c, sp, groups[parseInt(m[1], 10)]); return; }
  };
}

function resolveGroupSpell(c, sp, target) {
  hideOverlay();
  if (!target) { showSpellMenu(c); return; }
  if (sp.effect === 'sleep') {
    target.asleep = true;
    msg(c.name + ' casts ' + sp.name + ' — ' + groupName(target.type, target.count) + ' sleep.', 'good');
    sfxHeal();
  } else if (sp.dmg) {
    const dmg = ri(sp.dmg[0], sp.dmg[1]);
    target.hp -= dmg;
    msg(c.name + ' casts ' + sp.name + ' on ' + groupName(target.type, target.count) + ' — ' + dmg + '.', 'good');
    sfxHit();
    if (target.hp <= 0) msg(groupName(target.type, target.count) + ' defeated!', 'good');
  }
  if (aliveGroups().length === 0) { victory(); return; }
  nextTurn(); renderCombat();
}

function combatUse(c) {
  if (c.misc && c.misc.includes('potion')) {
    c.misc.splice(c.misc.indexOf('potion'), 1);
    const heal = ri(1, 6);
    c.hp = Math.min(c.maxHp, c.hp + heal);
    msg(c.name + ' uses a potion — heals ' + heal + '.', 'good');
    sfxHeal();
  } else {
    msg(c.name + ' has no potions.', 'warn');
  }
  nextTurn(); renderCombat();
}

function combatRun() {
  const c = G.party[G.combat.turnIdx];
  const roll = roll3d6() + Math.floor((c ? c.stats.agi : 6) / 3);
  if (roll >= 13) {
    msg('The party flees!', 'good');
    G.combat = null;
    renderMaze();
    return;
  }
  msg('Could not escape!', 'warn');
  enemyPhase();
}

function nextTurn() {
  const comp = G.combat;
  if (!comp) return;
  comp.turnIdx = firstActive(comp.turnIdx + 1);
  if (comp.turnIdx === -1) { enemyPhase(); return; }
}

function enemyPhase() {
  const comp = G.combat;
  if (!comp) return;
  const targets = aliveParty();
  for (const g of aliveGroups()) {
    if (g.asleep) { msg(groupName(g.type, g.count) + ' stir from sleep.', 'dim'); continue; }
    if (!targets.length) break;
    for (let n = 0; n < g.count; n++) {
      const t = targets[ri(0, targets.length - 1)];
      const ac = partyAC(t);
      const roll = roll3d6() + (g.count > 2 ? 1 : 0);
      if (roll >= ac) {
        const dmg = ri(g.dmg[0], g.dmg[1]);
        t.hp -= dmg;
        sfxHit();
        msg(g.type + ' strikes ' + t.name + ' for ' + dmg + '.', 'bad');
        if (t.hp <= 0) {
          t.hp = 0;
          t.status = 'DEAD';
          msg(t.name + ' falls!', 'bad');
          sfxBad();
          const k = targets.indexOf(t);
          if (k >= 0) targets.splice(k, 1);
        }
      } else {
        msg(g.type + ' misses ' + t.name + '.', 'dim');
      }
    }
  }
  if (checkCombatEnd()) return;
  for (const c of G.party) if (c.status === 'ASLEEP') c.status = 'OK';
  comp.round += 1;
  comp.turnIdx = firstActive(0);
  if (comp.turnIdx === -1) { defeat(); return; }
  renderCombat();
}

function checkCombatEnd() {
  if (!G.combat) return true;
  if (aliveGroups().length === 0) { victory(); return true; }
  if (partyDead()) { defeat(); return true; }
  return false;
}

function victory() {
  const comp = G.combat;
  if (!comp) return;
  const xp = comp.groups.reduce((s, g) => s + g.xp * g.count, 0);
  const gold = comp.groups.reduce((s, g) => s + g.gold * g.count, 0);
  xpGain(xp);
  G.gold += gold;
  msg('Victory! +' + xp + ' XP, +' + gold + ' GP.', 'good');
  sfxHeal();
  // clear monsters in the cell we were encountering
  if (G.maze && comp.cellKey != null) {
    G.maze.monsters[comp.cellKey] = null;
  }
  G.combat = null;
  checkLevelUp();
  renderMaze();
}

function defeat() {
  msg('The party is wiped out...', 'bad');
  G.combat = null;
  renderTown();
}
