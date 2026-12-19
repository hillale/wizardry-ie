/* ---------------- UI SHELL -------------------- */
function showOverlay(html) {
  overlayEl().innerHTML = html;
  overlayEl().classList.add('show');
  overlayEl().querySelectorAll('[data-action]').forEach(b => {
    b.addEventListener('click', () => doKey(b.dataset.action));
  });
}
function hideOverlay() {
  overlayEl().classList.remove('show');
  overlayEl().innerHTML = '';
}

function titleHtml() {
  const hasSave = !!loadGame();
  return '<h1>WIZARDRY</h1><h2>A TRIBUTE</h2>' +
    '<p>THE FORGOTTEN MAZE AWAITS</p>' +
    '<div class="press">PRESS N FOR NEW GAME</div>' +
    '<div style="display:flex; gap:8px; flex-wrap:wrap; justify-content:center">' +
      '<button class="btn" data-action="new">NEW GAME</button>' +
      (hasSave ? '<button class="btn" data-action="continue">CONTINUE</button>' : '') +
    '</div>' +
    '<div class="credits">A WIZARDRY-STYLE TEXT ADVENTURE RECREATED IN A SINGLE HTML FILE.<br>CLICK OR PRESS KEYS TO ADVANCE.</div>';
}

function titleScreen() {
  G.view = 'title';
  hideOverlay();
  showOverlay(titleHtml());
  setPrompt('', '');
  renderKeystrip([]);
  G.handler = k => {
    if (k === 'n' || k === 'new') { newGame(); }
    else if (k === 'c' || k === 'continue') { continueGame(); }
  };
  renderAll();
}

/* ---------------- PARTY HELPERS -------------------- */
function aliveParty() { return G.party.filter(c => c.status !== 'DEAD' && c.status !== 'ASHES' && c.hp > 0); }
function livingParty() { return G.party.filter(c => c.status !== 'DEAD' && c.status !== 'ASHES' && c.status !== 'ASLEEP' && c.hp > 0); }
function partyDead() { return G.party.every(c => c.status === 'DEAD' || c.status === 'ASHES' || c.hp <= 0); }
function partyAC(c) { return typeof c.ac === 'number' ? c.ac : 9; }

function setChar(name, race, align, cls, attrs) {
  const c = freshChar(name, race, align, cls, attrs, 1);
  c.maxHp = maxHpFor(c);
  c.hp = c.maxHp;
  c.maxSp = spellPointsFor(c);
  c.sp = c.maxSp;
  const wpwn = weaponForClass(cls);
  const w = WEAPONS.find(w => w.id === wpwn);
  if (w) c.weapon = w.id;
  c.ac = 8 + (classBonus(cls).ac || 0);
  c.spellsKnown = spellsKnownAtLevel(cls, 1);
  return c;
}

function effectiveStr(c) { return c.stats.str + (c.misc && c.misc.includes('ring') ? 2 : 0); }
function recomputeAC(c) {
  const bonus = classBonus(c.cls).ac || 0;
  const armor = ARMOR.find(a => a.id === c.armor);
  const armorAc = armor ? armor.ac : 0;
  c.ac = 8 + bonus + armorAc;
}

function recomputeMaxHp(c) {
  c.maxHp = maxHpFor(c);
}

function levelUpCheck(c) {
  let leveled = false;
  let guard = 0;
  while (c.xp >= xpForNext(c.level) && guard < 20) {
    c.xp -= xpForNext(c.level);
    c.level += 1;
    const oldMax = c.maxHp;
    c.maxHp = maxHpFor(c);
    c.hp = Math.min(c.maxHp, c.hp + (c.maxHp - oldMax) + 2);
    c.maxSp = spellPointsFor(c);
    c.sp = c.maxSp;
    c.spellsKnown = spellsKnownAtLevel(c.cls, c.level);
    recomputeAC(c);
    leveled = true;
    guard++;
  }
  return leveled;
}

function xpGain(amount) {
  for (const c of aliveParty()) {
    if (c.status === 'DEAD' || c.status === 'ASHES') continue;
    c.xp += amount;
  }
}

function checkLevelUp() {
  for (const c of aliveParty()) {
    if (levelUpCheck(c)) msg(c.name + ' reached level ' + c.level + '!', 'good');
  }
}
