/* ---------------- TOWN VIEW -------------------- */
function renderTown() {
  G.view = 'town';
  hideOverlay();
  const dead = G.party.length && partyDead();
  setPrompt('TOWN OF WIZARDRY', 'DAY ' + G.day + '  |  GOLD ' + fmtMoney(G.gold));
  renderKeystrip([
    { label: 'A Tavern', key: 'a' },
    { label: 'I Inn', key: 'i' },
    { label: 'B Boltac\'s', key: 'b' },
    { label: 'T Temple', key: 't' },
    { label: 'E Maze', key: 'e', disabled: G.party.length === 0 },
    { label: 'S Save', key: 's' },
    { label: 'H Help', key: 'h' },
    { label: 'M Mute', key: 'm' },
  ]);
  G.handler = k => {
    switch (k) {
      case 'a': renderTavern(); break;
      case 'i': renderInn(); break;
      case 'b': renderBoltacs(); break;
      case 't': renderTemple(); break;
      case 'e': enterMaze(); break;
      case 's': if (saveGame()) msg('Game saved.', 'good'); else msg('Save failed.', 'bad'); renderAll(); break;
      case 'h': showHelp(); break;
      case 'm': G.muted = !G.muted; renderAll(); break;
    }
  };
  if (dead) msg('Your party lies dead. Visit the Temple to resurrect.', 'bad');
  renderAll();
}

function showHelp() {
  showOverlay('<h2>HELP</h2><div class="help-block">' +
    '<b>(A)</b> Tavern &mdash; create characters &nbsp; <b>(I)</b> Inn &mdash; rest &nbsp; <b>(B)</b> Boltac\'s &mdash; buy/sell &nbsp; <b>(T)</b> Temple &mdash; heal/resurrect &nbsp; <b>(E)</b> Enter the maze &nbsp; <b>(S)</b> Save &nbsp; <b>(H)</b> Help<br><br>' +
    'In the maze: <b>F</b>orward <b>L</b>eft <b>R</b>ight <b>B</b>ack &nbsp; <b>K</b>ick door <b>O</b>pen door &nbsp; <b>C</b>amp &nbsp; <b>S</b>tairs &nbsp; <b>E</b>xit to town &nbsp; <b>Q</b>uiet quit &nbsp; <b>M</b> automap<br><br>' +
    'In combat: <b>F</b>ight <b>C</b>ast <b>R</b>un <b>U</b>se misc <b>P</b>ass.<br><br>' +
    'Death &mdash; the Temple may resurrect you. Failure turns you to ashes.' +
    '</div><button class="btn" data-action="close">CLOSE</button>');
  G.handler = k => {
    if (k === 'close' || k === 'h' || k === 'escape' || k === 'enter') hideOverlay();
    else if (k === 's' && G.view === 'town') { if (saveGame()) msg('Game saved.', 'good'); renderAll(); }
  };
}

function enterMaze() {
  if (G.party.length === 0) { msg('Create a party first (A).', 'warn'); return; }
  hideOverlay();
  if (!G.maze) G.maze = genMaze(G.floor);
  G.view = 'maze';
  setPrompt('THE MAZE', 'FLOOR ' + G.floor);
  renderMaze();
}
