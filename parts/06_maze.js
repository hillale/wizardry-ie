/* ---------------- MAZE EXPLORATION & CAMP MENU ---------------- */
function enterMazeFromTown() {
  G.floor = 1;
  const m = getMaze(1);
  m.player = { x: 0, y: 0, dir: 0 };
  m.explored[0][0] = true;
  G.partyACBuff = 0;
  clearMsgs();
  msg('YOU DESCEND THE STAIRS INTO LEVEL 1 OF THE MAZE.', 'cyan');
  renderMaze();
}

function renderMaze() {
  G.view = 'maze';
  hideOverlay();
  showStage('maze');
  const m = getMaze(G.floor);
  const p = m.player;
  m.explored[p.x][p.y] = true;

  const lightHtml = G.lightSteps > 0 ? '<span class="light-ind">*LIGHT:' + G.lightSteps + '*</span>' : '';
  setTopBand(
    'C)AMP &nbsp; I)NSPECT &nbsp; M)AP &nbsp; O)FF &nbsp;&nbsp; A-W-D &nbsp; K',
    'LVL ' + G.floor + ' &nbsp; ' + DIRS[p.dir].short + lightHtml
  );

  initView();
  drawWireframe(m);
  if (G.automap) drawAutomap();
  renderRoster();
  renderMazeMsg();

  const onUp = p.x === m.stairsUp.x && p.y === m.stairsUp.y;
  const onDown = p.x === m.stairsDown.x && p.y === m.stairsDown.y;
  const aheadEdge = cellEdge(m, p.x, p.y, DIRS[p.dir].side, G.lightSteps > 0);

  renderKeystrip([
    { label: 'W Forward', key: 'w' },
    { label: 'A Left', key: 'a' },
    { label: 'D Right', key: 'd' },
    { label: 'K Kick/Door', key: 'k', disabled: aheadEdge !== 'door' && aheadEdge !== 'secret' },
    { label: 'I Search', key: 'i' },
    { label: 'C Camp', key: 'c' },
    { label: onUp ? 'U Stairs Up' : onDown ? 'U Stairs Down' : 'U Stairs', key: 'u', disabled: !onUp && !onDown },
    { label: G.automap ? 'M Map On' : 'M Map Off', key: 'm' },
    { label: G.hudOff ? 'O HUD Off' : 'O HUD On', key: 'o' },
  ]);

  G.handler = k => mazeKey(k);
}

function mazeKey(k) {
  const m = getMaze(G.floor);
  const p = m.player;

  if (k === 'w' || k === 'f' || k === 'arrowup') { mazeMoveForward(); return; }
  if (k === 'a' || k === 'l' || k === 'arrowleft') { p.dir = (p.dir + 3) % 4; sfxStep(); renderMaze(); return; }
  if (k === 'd' || k === 'r' || k === 'arrowright') { p.dir = (p.dir + 1) % 4; sfxStep(); renderMaze(); return; }
  if (k === 's' || k === 'b' || k === 'arrowdown') { p.dir = (p.dir + 2) % 4; sfxStep(); renderMaze(); return; }
  if (k === 'k') { mazeKickDoor(); return; }
  if (k === 'i') { mazeSearch(); return; }
  if (k === 'c') { renderCamp(); return; }
  if (k === 'm') { G.automap = !G.automap; renderMaze(); return; }
  if (k === 'o') { G.hudOff = !G.hudOff; renderMaze(); return; }
  if (k === 'u' || k === 'enter') { mazeUseStairs(); return; }
  if (k === 'h') { showHelp(() => renderMaze()); return; }
  if (/^[1-6]$/.test(k)) {
    const hero = getParty()[+k - 1];
    if (hero) renderCharInspect(hero.id, () => renderMaze());
  }
}

function mazeStepTick() {
  if (G.lightSteps > 0) {
    G.lightSteps -= 1;
    if (G.lightSteps === 0) msg('YOUR MILWA LIGHT FADES AWAY.', 'warn');
  }
  // Poison ticks while walking in the maze!
  let poisonDead = false;
  for (const c of aliveParty()) {
    if (c.status === 'POISON' && Math.random() < 0.25) {
      c.hp = Math.max(0, c.hp - 1);
      msg(c.name + ' SUFFERS FROM POISON! (-1 HP)', 'bad');
      if (c.hp <= 0) {
        c.status = 'DEAD';
        msg(c.name + ' DIED OF POISON!', 'bad');
        poisonDead = true;
      }
    }
  }
  if (poisonDead && partyWiped()) {
    msg('THE ENTIRE PARTY HAS PERISHED IN THE MAZE...', 'bad');
    G.floor = 1;
    renderCastle();
    return false;
  }
  return true;
}

function mazeMoveForward() {
  const m = getMaze(G.floor);
  const p = m.player;
  const d = DIRS[p.dir];
  const edge = cellEdge(m, p.x, p.y, d.side, G.lightSteps > 0);
  if (edge === 'wall') {
    sfxBump();
    showMazeModal('OUCH!<br><span style="font-size:11px; color:var(--crt-mid)">A SOLID WALL BLOCKS YOUR PATH.</span>', 900);
    return;
  }
  if (edge === 'door' || edge === 'secret') {
    sfxBump();
    showMazeModal('A CLOSED DOOR BLOCKS THE WAY.<br><span style="font-size:11px; color:var(--crt-hi)">PRESS (K) TO KICK IT OPEN.</span>', 1200);
    return;
  }
  const nx = p.x + d.dx, ny = p.y + d.dy;
  if (nx < 0 || ny < 0 || nx >= m.size || ny >= m.size) { sfxBump(); return; }

  p.x = nx; p.y = ny;
  m.explored[p.x][p.y] = true;
  sfxStep();
  showMazeModal(null);

  if (!mazeStepTick()) return;

  const key = p.x + ',' + p.y;
  if (m.signs && m.signs[key]) {
    msg(m.signs[key], 'cyan');
    showMazeModal(escapeHtml(m.signs[key]), 2400);
  }
  if (p.x === m.stairsUp.x && p.y === m.stairsUp.y) {
    msg('STAIRS LEAD UP TO ' + (G.floor === 1 ? 'THE CASTLE' : 'LEVEL ' + (G.floor - 1)) + '. PRESS (U) TO ASCEND.', 'good');
  } else if (p.x === m.stairsDown.x && p.y === m.stairsDown.y) {
    msg('STAIRS LEAD DOWN TO LEVEL ' + (G.floor + 1) + '. PRESS (U) TO DESCEND.', 'mag');
  }

  // Fixed encounter room
  if (m.encounters && m.encounters[key]) {
    const groups = m.encounters[key];
    startCombat(groups, key);
    return;
  }
  // Wandering monster check
  if (!(p.x === 0 && p.y === 0) && Math.random() < 0.14) {
    startCombat(rollEncounter(G.floor), null);
    return;
  }
  renderMaze();
}

function mazeKickDoor() {
  const m = getMaze(G.floor);
  const p = m.player;
  const d = DIRS[p.dir];
  const dr = doorAt(m, p.x, p.y, d.side);
  if (!dr || (dr.type === 'secret' && !dr.found && G.lightSteps <= 0)) {
    sfxBump();
    msg('THERE IS NO DOOR IN FRONT OF YOU.', 'dim');
    return;
  }
  if (!dr.open) {
    if (dr.locked && Math.random() < 0.35) {
      sfxBump();
      showMazeModal('THE DOOR IS STUCK!<br><span style="font-size:11px; color:var(--crt-hi)">TRY KICKING IT AGAIN.</span>', 900);
      return;
    }
    dr.open = true;
    dr.found = true;
    msg('YOU KICK THE DOOR OPEN AND STEP THROUGH!', 'good');
  }
  // Classic Wizardry: kicking a door steps you directly through it!
  const nx = p.x + d.dx, ny = p.y + d.dy;
  if (nx >= 0 && ny >= 0 && nx < m.size && ny < m.size) {
    p.x = nx; p.y = ny;
    m.explored[p.x][p.y] = true;
    sfxStep();
    if (!mazeStepTick()) return;
    const key = p.x + ',' + p.y;
    if (m.encounters && m.encounters[key]) {
      startCombat(m.encounters[key], key);
      return;
    }
    // Opening a door into a room has higher classic Wizardry encounter rate!
    if (Math.random() < 0.35) {
      startCombat(rollEncounter(G.floor), null);
      return;
    }
  }
  renderMaze();
}

function mazeSearch() {
  const m = getMaze(G.floor);
  const p = m.player;
  showMazeModal('SEARCHING....');
  sfxStep();
  setTimeout(() => {
    if (G.view !== 'maze') return;
    let foundAny = false;
    for (const d of DIRS) {
      const dr = doorAt(m, p.x, p.y, d.side);
      if (dr && dr.type === 'secret' && !dr.found) {
        dr.found = true;
        foundAny = true;
        msg('YOU FOUND A SECRET DOOR TO THE ' + d.name + '!', 'cyan');
      }
    }
    if (foundAny) {
      sfxHeal();
      showMazeModal('<span style="color:var(--crt-hi)">SECRET DOOR DISCOVERED!</span>', 1600);
      renderMaze();
    } else {
      showMazeModal('YOU FIND NOTHING.', 1100);
      msg('SEARCHED THE AREA — FOUND NOTHING.', 'dim');
    }
  }, 550);
}

function mazeUseStairs() {
  const m = getMaze(G.floor);
  const p = m.player;
  if (p.x === m.stairsUp.x && p.y === m.stairsUp.y) {
    if (G.floor <= 1) {
      saveGame();
      msg('YOU ASCEND BACK TO THE CASTLE.', 'good');
      renderCastle();
      return;
    }
    G.floor -= 1;
    const upM = getMaze(G.floor);
    upM.player = { x: upM.stairsDown.x, y: upM.stairsDown.y, dir: 0 };
    msg('ASCENDED TO LEVEL ' + G.floor + '.', 'good');
    renderMaze();
    return;
  }
  if (p.x === m.stairsDown.x && p.y === m.stairsDown.y) {
    G.floor += 1;
    const dnM = getMaze(G.floor);
    dnM.player = { x: dnM.stairsUp.x, y: dnM.stairsUp.y, dir: 0 };
    msg('DESCENDED TO LEVEL ' + G.floor + '! DANGER INCREASES.', 'mag');
    renderMaze();
  }
}

/* ---------------- CAMP MENU (matches 46:33 / 53:20 video) ---------------- */
function renderCamp(notice) {
  G.view = 'camp';
  showStage('menu');
  const m = getMaze(G.floor);
  setTopBand('CAMP', 'LEVEL ' + G.floor + ' &nbsp;|&nbsp; ' + m.player.x + 'E, ' + m.player.y + 'N');

  setMenuHtml(
    (notice ? '<div class="wiz-box" style="border-color:var(--crt-hi); color:var(--crt-hi); padding:5px 10px">' + escapeHtml(notice) + '</div>' : '') +
    '<div class="wiz-box">' +
      '<div class="wiz-box-title"><span>CAMP</span><span style="color:var(--crt-mid); font-size:11px">IN THE MAZE</span></div>' +
      '<div class="wiz-menu">' +
        '<button class="wiz-opt" data-action="inspect"><span><span class="key">#)</span>INSPECT</span><span class="dim">PRESS 1-6 TO INSPECT / EQUIP CHARACTER</span></button>' +
        '<button class="wiz-opt" data-action="r"><span><span class="key">R)</span>EORDER</span><span class="dim">CHANGE FRONT (1-3) &amp; BACK (4-6) ORDER</span></button>' +
        '<button class="wiz-opt" data-action="c"><span><span class="key">C)</span>AST SPELL</span><span class="dim">DIOS, DIAL, LATUMOFIS, MILWA, DUMAPIC</span></button>' +
        '<button class="wiz-opt" data-action="s"><span><span class="key">S)</span>AVE GAME</span><span class="dim">SAVE PROGRESS AT CURRENT FLOOR</span></button>' +
        '<button class="wiz-opt" data-action="l"><span><span class="key">L</span><span class="diamond">&diams;</span>EAVE</span><span class="dim">BREAK CAMP &amp; RETURN TO MAZE</span></button>' +
      '</div>' +
    '</div>'
  );

  renderRoster();
  renderKeystrip([
    { label: '1-6 Inspect/Equip', key: '1' },
    { label: 'R Reorder', key: 'r' },
    { label: 'C Cast Spell', key: 'c' },
    { label: 'S Save', key: 's' },
    { label: 'L Leave Camp', key: 'l' },
  ]);

  G.handler = k => {
    if (k === 'l' || k === 'escape') { renderMaze(); return; }
    if (k === 'r') { renderReorder(() => renderCamp('PARTY REORDERED.')); return; }
    if (k === 'c') { renderCampSpellCaster(); return; }
    if (k === 's') { saveGame(); renderCamp('GAME SAVED.'); return; }
    if (k === 'inspect') { renderCamp('PRESS 1-6 OR CLICK A HERO IN THE ROSTER BELOW.'); return; }
    if (/^[1-6]$/.test(k)) {
      const hero = getParty()[+k - 1];
      if (hero) renderCharInspect(hero.id, () => renderCamp());
    }
  };
}

function renderCampSpellCaster() {
  const casters = actionableParty().filter(c =>
    spellsKnownFor(c).some(sp => (sp.mode === 'camp' || sp.mode === 'both') && hasSpellSlot(c, sp))
  );
  if (!casters.length) { renderCamp('NO ONE HAS CAMP SPELLS AVAILABLE.'); return; }
  setMenuHtml(
    '<div class="wiz-box">' +
      '<div class="wiz-box-title"><span>WHO WILL CAST A SPELL?</span><span>ESC CANCEL</span></div>' +
      '<div class="wiz-menu">' +
        casters.map((c, i) => '<button class="wiz-opt" data-action="cst:' + c.id + '"><span>' + (i + 1) + ') ' + escapeHtml(c.name) + '</span><span class="dim">M:' + c.mageSlots.slice(0, 4).join('/') + ' P:' + c.priestSlots.slice(0, 4).join('/') + '</span></button>').join('') +
        '<button class="wiz-opt" data-action="l"><span><span class="key">L</span><span class="diamond">&diams;</span>EAVE</span></button>' +
      '</div>' +
    '</div>'
  );
  G.handler = k => {
    if (k === 'l' || k === 'escape') { renderCamp(); return; }
    if (/^[1-6]$/.test(k) && casters[+k - 1]) k = 'cst:' + casters[+k - 1].id;
    if (k.startsWith('cst:')) {
      const caster = casters.find(x => x.id === k.slice(4));
      if (caster) renderCampSpellPick(caster);
    }
  };
}

function renderCampSpellPick(caster) {
  const list = spellsKnownFor(caster).filter(sp => (sp.mode === 'camp' || sp.mode === 'both') && hasSpellSlot(caster, sp));
  setMenuHtml(
    '<div class="wiz-box">' +
      '<div class="wiz-box-title"><span>' + escapeHtml(caster.name) + ' — CAST SPELL</span><span>ESC CANCEL</span></div>' +
      '<div class="wiz-menu">' +
        list.map((sp, i) => '<button class="wiz-opt" data-action="sp:' + sp.id + '"><span>' + (i + 1) + ') ' + sp.id + ' (L' + sp.lvl + ')</span><span class="dim">' + sp.desc + '</span></button>').join('') +
        '<button class="wiz-opt" data-action="l"><span><span class="key">L</span><span class="diamond">&diams;</span>EAVE</span></button>' +
      '</div>' +
    '</div>'
  );
  G.handler = k => {
    if (k === 'l' || k === 'escape') { renderCamp(); return; }
    if (/^[1-9]$/.test(k) && list[+k - 1]) k = 'sp:' + list[+k - 1].id;
    if (k.startsWith('sp:')) {
      const sp = SPELLS[k.slice(3)];
      if (!sp) return;
      if (sp.target === 'party') {
        spendSpellSlot(caster, sp);
        if (sp.effect === 'loc') {
          const m = getMaze(G.floor);
          sfxHeal();
          renderCamp('DUMAPIC: LEVEL ' + G.floor + ', ' + m.player.x + ' EAST, ' + m.player.y + ' NORTH, FACING ' + DIRS[m.player.dir].name + '.');
        } else if (sp.effect === 'light') {
          G.lightSteps = Math.max(G.lightSteps, 35);
          sfxHeal();
          renderCamp('MILWA: A SOFT LIGHT ILLUMINATES THE CORRIDORS & SECRET DOORS (35 STEPS).');
        }
        return;
      }
      // Single ally target
      const party = getParty();
      setMenuHtml(
        '<div class="wiz-box">' +
          '<div class="wiz-box-title"><span>CAST ' + sp.id + ' ON WHO?</span><span>ESC CANCEL</span></div>' +
          '<div class="wiz-menu">' +
            party.map((a, i) => '<button class="wiz-opt" data-action="al:' + a.id + '"><span>' + (i + 1) + ') ' + escapeHtml(a.name) + '</span><span class="dim">HP ' + a.hp + '/' + a.maxHp + ' (' + a.status + ')</span></button>').join('') +
          '</div>' +
        '</div>'
      );
      G.handler = ak => {
        if (ak === 'escape' || ak === 'l') { renderCamp(); return; }
        if (/^[1-6]$/.test(ak) && party[+ak - 1]) ak = 'al:' + party[+ak - 1].id;
        if (ak.startsWith('al:')) {
          const ally = party.find(x => x.id === ak.slice(3));
          if (!ally || ally.status === 'DEAD' || ally.status === 'ASHES') { renderCamp('CANNOT CAST ON THE DEAD.'); return; }
          spendSpellSlot(caster, sp);
          sfxHeal();
          if (sp.heal) {
            const amt = rollDice(sp.heal[0], sp.heal[1]);
            ally.hp = Math.min(ally.maxHp, ally.hp + amt);
            renderCamp(caster.name + ' CASTS ' + sp.id + ' ON ' + ally.name + ' (+' + amt + ' HP).');
          } else if (sp.effect === 'cure') {
            if (ally.status === 'POISON') ally.status = 'OK';
            renderCamp(caster.name + ' CASTS LATUMOFIS — ' + ally.name + ' IS CURED OF POISON.');
          } else if (sp.effect === 'paraly') {
            if (ally.status === 'PARALY' || ally.status === 'ASLEEP') ally.status = 'OK';
            renderCamp(caster.name + ' CASTS DIALKO — ' + ally.name + ' RECOVERS.');
          } else if (sp.effect === 'madi') {
            ally.status = 'OK'; ally.hp = ally.maxHp;
            renderCamp(caster.name + ' CASTS MADI — ' + ally.name + ' IS FULLY RESTORED!');
          }
        }
      };
    }
  };
}
