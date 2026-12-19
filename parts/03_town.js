/* ---------------- CASTLE & EDGE OF TOWN ---------------- */
function renderCastle() {
  G.view = 'castle';
  hideOverlay();
  showStage('menu');
  setTopBand('CASTLE', 'DAY ' + G.day + ' &nbsp;|&nbsp; PARTY GOLD: ' + partyGoldTotal() + ' GP' + (G.muted ? ' &nbsp;|&nbsp; MUTED' : ''));

  const deadNote = partyWiped()
    ? '<div class="wiz-box" style="border-color:var(--crt-hi); color:var(--crt-hi); text-align:center">YOUR PARTY LIES FALLEN. VISIT THE TEMPLE OF CANT TO RESURRECT THEM.</div>'
    : '';

  setMenuHtml(
    deadNote +
    '<div class="wiz-box">' +
      '<div class="wiz-box-title"><span>THE CASTLE</span><span style="color:var(--crt-hi); font-size:11px">ROSTER: ' + G.roster.length + ' HEROES</span></div>' +
      '<div class="wiz-menu">' +
        '<button class="wiz-opt" data-action="g"><span><span class="key">G)</span>ILGAMESH\'S TAVERN</span><span class="dim">FORM PARTY, REORDER, DIVVY GOLD</span></button>' +
        '<button class="wiz-opt" data-action="a"><span><span class="key">A)</span>DVENTURER\'S INN</span><span class="dim">REST, RECOVER SPELLS, LEVEL UP</span></button>' +
        '<button class="wiz-opt" data-action="b"><span><span class="key">B)</span>OLTAC\'S TRADING POST</span><span class="dim">BUY, SELL, IDENTIFY, UNCURSE, POOL GOLD</span></button>' +
        '<button class="wiz-opt" data-action="t"><span><span class="key">T)</span>EMPLE OF CANT</span><span class="dim">CURE POISON/PARALYSIS, RESURRECT</span></button>' +
        '<button class="wiz-opt" data-action="e"><span><span class="key">E)</span>DGE OF TOWN</span><span class="dim">TRAINING GROUNDS, MAZE, UTILITIES</span></button>' +
      '</div>' +
    '</div>' +
    '<div style="color:var(--crt-mid); font-size:11px; margin-top:6px; padding:0 4px">PRESS 1-6 TO INSPECT A PARTY MEMBER, OR H FOR HELP.</div>'
  );

  renderRoster();
  renderKeystrip([
    { label: 'G Tavern', key: 'g' },
    { label: 'A Inn', key: 'a' },
    { label: 'B Boltac\'s', key: 'b' },
    { label: 'T Temple', key: 't' },
    { label: 'E Edge of Town', key: 'e' },
    { label: 'S Save', key: 's' },
    { label: 'H Help', key: 'h' },
  ]);

  G.handler = k => {
    if (k === 'g') renderTavern();
    else if (k === 'a') renderInn();
    else if (k === 'b') renderBoltacs();
    else if (k === 't') renderTemple();
    else if (k === 'e') renderEdgeOfTown();
    else if (k === 's') { saveGame(); flashMenuNotice('GAME SAVED TO LOCAL STORAGE.'); }
    else if (k === 'h') showHelp(() => renderCastle());
    else if (/^[1-6]$/.test(k)) {
      const p = getParty()[+k - 1];
      if (p) renderCharInspect(p.id, () => renderCastle());
    }
  };
}

function renderEdgeOfTown() {
  G.view = 'edge';
  hideOverlay();
  showStage('menu');
  setTopBand('EDGE OF TOWN', 'DAY ' + G.day + ' &nbsp;|&nbsp; DEEPEST FLOOR: ' + Math.max(1, Object.keys(G.mazes).length));

  const canMaze = aliveParty().length > 0;
  setMenuHtml(
    '<div class="wiz-box">' +
      '<div class="wiz-box-title"><span>EDGE OF TOWN</span><span style="color:var(--crt-hi); font-size:11px">PROVING GROUNDS</span></div>' +
      '<div class="wiz-menu">' +
        '<button class="wiz-opt" data-action="t"><span><span class="key">T)</span>RAINING GROUNDS</span><span class="dim">CREATE, INSPECT OR DELETE CHARACTERS</span></button>' +
        '<button class="wiz-opt" data-action="m"' + (canMaze ? '' : ' disabled') + '><span><span class="key">M)</span>AZE</span><span class="dim">' + (canMaze ? 'DESCEND INTO LEVEL 1 OF THE MAZE' : 'ADD LIVING HEROES AT TAVERN FIRST') + '</span></button>' +
        '<button class="wiz-opt" data-action="c"><span><span class="key">C)</span>ASTLE</span><span class="dim">RETURN TO TAVERN, INN, SHOPS, TEMPLE</span></button>' +
        '<button class="wiz-opt" data-action="u"><span><span class="key">U)</span>TILITIES</span><span class="dim">SAVE, SOUND, CLASSIC PARTY, HELP</span></button>' +
        '<button class="wiz-opt" data-action="l"><span><span class="key">L</span><span class="diamond">&diams;</span>EAVE GAME</span><span class="dim">SAVE &amp; RETURN TO TITLE SCREEN</span></button>' +
      '</div>' +
    '</div>'
  );

  renderRoster();
  renderKeystrip([
    { label: 'T Training', key: 't' },
    { label: 'M Maze', key: 'm', disabled: !canMaze },
    { label: 'C Castle', key: 'c' },
    { label: 'U Utilities', key: 'u' },
    { label: 'L Leave', key: 'l' },
  ]);

  G.handler = k => {
    if (k === 't') renderTrainingGrounds();
    else if (k === 'm' && canMaze) enterMazeFromTown();
    else if (k === 'c' || k === 'escape') renderCastle();
    else if (k === 'u') renderUtilities();
    else if (k === 'l') { saveGame(); titleScreen(); }
    else if (/^[1-6]$/.test(k)) {
      const p = getParty()[+k - 1];
      if (p) renderCharInspect(p.id, () => renderEdgeOfTown());
    }
  };
}

function renderUtilities(notice) {
  G.view = 'utilities';
  showStage('menu');
  setTopBand('UTILITIES', 'SYSTEM OPTIONS');
  setMenuHtml(
    (notice ? '<div class="wiz-box" style="border-color:var(--crt-hi); color:var(--crt-hi)">' + escapeHtml(notice) + '</div>' : '') +
    '<div class="wiz-box">' +
      '<div class="wiz-box-title"><span>UTILITIES</span></div>' +
      '<div class="wiz-menu">' +
        '<button class="wiz-opt" data-action="s"><span><span class="key">S)</span>AVE GAME</span><span class="dim">WRITE PROGRESS TO BROWSER STORAGE</span></button>' +
        '<button class="wiz-opt" data-action="m"><span><span class="key">M)</span>UTE SOUND: ' + (G.muted ? 'ON' : 'OFF') + '</span><span class="dim">TOGGLE APPLE II BEEPER SFX</span></button>' +
        '<button class="wiz-opt" data-action="q"><span><span class="key">Q)</span>LOAD CLASSIC 6-HERO PARTY</span><span class="dim">SOPHIA, HRUNDY, ERIC, BOBO, PALOM, POROM</span></button>' +
        '<button class="wiz-opt" data-action="h"><span><span class="key">H)</span>ELP / MANUAL</span><span class="dim">CONTROLS &amp; RULES REFERENCE</span></button>' +
        '<button class="wiz-opt" data-action="l"><span><span class="key">L</span><span class="diamond">&diams;</span>EAVE</span><span class="dim">BACK TO EDGE OF TOWN</span></button>' +
      '</div>' +
    '</div>'
  );
  renderRoster();
  renderKeystrip([
    { label: 'S Save', key: 's' },
    { label: 'M Mute', key: 'm' },
    { label: 'Q Classic Party', key: 'q' },
    { label: 'H Help', key: 'h' },
    { label: 'L Leave', key: 'l' },
  ]);
  G.handler = k => {
    if (k === 's') { saveGame(); renderUtilities('GAME SAVED.'); }
    else if (k === 'm') { G.muted = !G.muted; renderUtilities('SOUND ' + (G.muted ? 'MUTED.' : 'ENABLED.')); }
    else if (k === 'q') { seedClassicParty(); saveGame(); renderUtilities('CLASSIC 6-HERO PARTY LOADED & EQUIPPED.'); }
    else if (k === 'h') showHelp(() => renderUtilities());
    else if (k === 'l' || k === 'escape') renderEdgeOfTown();
  };
}

function flashMenuNotice(text) {
  const stage = $('menu-stage');
  if (!stage) return;
  let el = document.getElementById('menu-flash');
  if (!el) {
    el = document.createElement('div');
    el.id = 'menu-flash';
    el.className = 'wiz-box';
    el.style.borderColor = 'var(--crt-hi)';
    el.style.color = 'var(--crt-hi)';
    stage.prepend(el);
  }
  el.textContent = text;
}
