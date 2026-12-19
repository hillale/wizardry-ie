/* ---------------- MAZE VIEW -------------------- */
function renderMaze() {
  G.view = 'maze';
  hideOverlay();
  const m = G.maze;
  setPrompt('THE MAZE', 'FLOOR ' + G.floor + '  |  CELL ' + m.player.x + ',' + m.player.y + '  |  GOLD ' + fmtMoney(G.gold));
  renderKeystrip([
    { label: 'F Forward', key: 'f' },
    { label: 'L Left', key: 'l' },
    { label: 'R Right', key: 'r' },
    { label: 'B Back', key: 'b' },
    { label: 'K Kick', key: 'k' },
    { label: 'O Door', key: 'o' },
    { label: 'C Camp', key: 'c' },
    { label: 'S Stairs', key: 's' },
    { label: 'E Exit', key: 'e' },
    { label: 'Q Quit', key: 'q' },
    { label: 'M Automap', key: 'm' },
  ]);
  G.handler = k => mazeKey(k);
  renderAll();
}

function mazeCellKey(m, x, y) { return x + ',' + y; }

function currentCellMonsters() {
  const m = G.maze;
  const key = mazeCellKey(m, m.player.x, m.player.y);
  return m.monsters[key] || null;
}

function forwardCell() {
  const m = G.maze;
  const d = DIRS[m.player.dir];
  return { x: m.player.x + d.dx, y: m.player.y + d.dy, side: d.side };
}

function mazeKey(k) {
  const m = G.maze;
  const p = m.player;
  switch (k) {
    case 'f': mazeForward(); break;
    case 'l': p.dir = (p.dir + 3) % 4; sfxStep(); msg('You turn left.', 'dim'); renderMaze(); break;
    case 'r': p.dir = (p.dir + 1) % 4; sfxStep(); msg('You turn right.', 'dim'); renderMaze(); break;
    case 'b': p.dir = (p.dir + 2) % 4; sfxStep(); msg('You turn around.', 'dim'); renderMaze(); break;
    case 'k': mazeKick(); break;
    case 'o': mazeOpen(); break;
    case 'c': mazeCamp(); break;
    case 's': mazeStairs(); break;
    case 'e': exitMaze(); break;
    case 'q': mazeQuit(); break;
    case 'm': G.automap = !G.automap; renderMaze(); break;
  }
}

function mazeForward() {
  const m = G.maze;
  const p = m.player;
  const d = DIRS[p.dir];
  const nx = p.x + d.dx, ny = p.y + d.dy;
  const wx = wallBetween(m, p.x, p.y, d.side);
  if (wx === 'door') { msg('A door blocks the way. (O open / K kick)', 'warn'); renderAll(); return; }
  if (wx === 'wall') { msg('There is a wall.', 'dim'); renderAll(); return; }
  if (nx < 0 || ny < 0 || nx >= m.size || ny >= m.size) { msg('There is a wall.', 'dim'); renderAll(); return; }
  // monsters blocking this cell
  const cellKey = mazeCellKey(m, nx, ny);
  const here = m.monsters[cellKey];
  if (here) {
    startCombat(here.map(g => ({ type: g.type, count: g.count })), cellKey);
    return;
  }
  // random encounter roll
  if (Math.random() < 0.3) {
    const groups = rollEncounter(m.floor);
    startCombat(groups);
    return;
  }
  p.x = nx; p.y = ny;
  sfxStep();
  const arrived = m.monsters[mazeCellKey(m, p.x, p.y)];
  if (arrived) {
    startCombat(arrived.map(g => ({ type: g.type, count: g.count })), mazeCellKey(m, p.x, p.y));
    return;
  }
  if (isStairs(m, p.x, p.y)) {
    msg('You see the stairs. (S to descend)', 'good');
  }
  renderMaze();
}

function isStairs(m, x, y) {
  return (x === m.stairsDown.x && y === m.stairsDown.y) || (x === m.stairsUp.x && y === m.stairsUp.y);
}

function currentDoor() {
  const m = G.maze;
  const p = m.player;
  const d = DIRS[p.dir];
  return doorAt(m, p.x, p.y, d.side);
}

function mazeKick() {
  const door = currentDoor();
  if (!door) { msg('No door in front.', 'dim'); renderMaze(); return; }
  if (door.open) { msg('Door already open.', 'dim'); renderMaze(); return; }
  if (!door.locked) { msg('Not locked — try O.', 'warn'); renderMaze(); return; }
  if (Math.random() < 0.4) {
    door.open = true;
    msg('You kick the door open!', 'good');
    sfxHeal();
  } else {
    msg('The kick fails. The door holds.', 'warn');
    sfxBad();
  }
  renderMaze();
}

function mazeOpen() {
  const door = currentDoor();
  if (!door) { msg('No door in front.', 'dim'); renderMaze(); return; }
  if (door.open) { msg('Door already open.', 'dim'); renderMaze(); return; }
  if (door.locked) { msg('Locked. Try K.', 'warn'); renderMaze(); return; }
  door.open = true;
  msg('You open the door.', 'good');
  renderMaze();
}

function mazeCamp() {
  // heal 50%
  for (const c of aliveParty()) {
    if (c.status !== 'DEAD' && c.status !== 'ASHES') {
      const heal = Math.max(1, Math.floor(c.maxHp * 0.5));
      c.hp = Math.min(c.maxHp, c.hp + heal);
    }
  }
  G.day++;
  msg('The party camps for the night. Day ' + G.day, 'good');
  // interruption chance
  if (Math.random() < 0.4) {
    const cellKey = mazeCellKey(G.maze, G.maze.player.x, G.maze.player.y);
    const here = G.maze.monsters[cellKey];
    const groups = here ? here.map(g => ({ type: g.type, count: g.count })) : rollEncounter(G.maze.floor);
    startCombat(groups, cellKey);
    return;
  }
  sfxHeal();
  renderMaze();
}

function mazeStairs() {
  const m = G.maze;
  const p = m.player;
  const isDown = p.x === m.stairsDown.x && p.y === m.stairsDown.y;
  const isUp = p.x === m.stairsUp.x && p.y === m.stairsUp.y;
  if (!isDown && !isUp) { msg('No stairs here.', 'dim'); renderMaze(); return; }
  if (isDown) {
    G.floor += 1;
    G.maze = genMaze(G.floor);
    msg('You descend to floor ' + G.floor + '.', 'good');
  } else {
    if (G.floor <= 1) { exitMaze(); return; }
    G.floor -= 1;
    G.maze = genMaze(G.floor);
    msg('You ascend to floor ' + G.floor + '.', 'good');
  }
  renderMaze();
}

function exitMaze() {
  G.maze = null;
  msg('Back in town.', 'dim');
  renderTown();
}

function mazeQuit() {
  saveGame();
  msg('Game saved. Back to town.', 'dim');
  G.maze = null;
  renderTown();
}
