/* ---------------- UI SHELL & CHROME ---------------- */
let _titleAnim = null;

function stopTitleAnim() {
  if (_titleAnim) { clearInterval(_titleAnim); _titleAnim = null; }
}

function showOverlay(html) {
  const ov = $('overlay');
  ov.innerHTML = html;
  ov.classList.add('show');
  ov.querySelectorAll('[data-action]').forEach(b => {
    b.addEventListener('click', () => doKey(b.dataset.action));
  });
}

function hideOverlay() {
  stopTitleAnim();
  const ov = $('overlay');
  ov.classList.remove('show');
  ov.innerHTML = '';
}

function showStage(mode) {
  $('maze-stage').classList.toggle('active', mode === 'maze');
  $('maze-msg').classList.toggle('show', mode === 'maze' && !G.hudOff);
  $('combat-stage').classList.toggle('active', mode === 'combat');
  $('menu-stage').classList.toggle('active', mode === 'menu');
  $('automap-wrap').classList.toggle('show', mode === 'maze' && G.automap);
  $('roster-band').classList.toggle('hidden', mode === 'none' || (mode === 'maze' && G.hudOff));
}

function setTopBand(leftHtml, rightHtml, centered) {
  const tb = $('top-band');
  tb.classList.toggle('centered', !!centered);
  $('top-left').innerHTML = leftHtml || '';
  $('top-right').innerHTML = rightHtml || '';
}

function setMenuHtml(html) {
  const el = $('menu-stage');
  el.innerHTML = html;
  el.querySelectorAll('[data-action]').forEach(b => {
    b.addEventListener('click', () => {
      if (!b.disabled) doKey(b.dataset.action);
    });
  });
}

function renderKeystrip(items) {
  const ks = $('keystrip');
  ks.innerHTML = '';
  (items || []).forEach(it => {
    const b = document.createElement('button');
    b.className = 'key-btn' + (it.disabled ? ' disabled' : '');
    b.textContent = it.label;
    if (!it.disabled) b.addEventListener('click', () => doKey(it.key));
    ks.appendChild(b);
  });
}

function msg(text, cls) {
  G.log = G.log || [];
  G.log.push({ t: String(text).toUpperCase(), cls: cls || '' });
  if (G.log.length > 60) G.log.shift();
  renderMazeMsg();
}

function clearMsgs() {
  G.log = [];
  renderMazeMsg();
}

function renderMazeMsg() {
  const el = $('maze-msg');
  if (!el) return;
  const recent = (G.log || []).slice(-18);
  el.innerHTML = recent.map(m =>
    '<div class="' + (m.cls ? 'm-' + m.cls : '') + '">' + escapeHtml(m.t) + '</div>'
  ).join('');
  el.scrollTop = el.scrollHeight;
}

function showMazeModal(html, autoHideMs) {
  const m = $('maze-modal');
  if (!m) return;
  if (G.modalTimer) { clearTimeout(G.modalTimer); G.modalTimer = null; }
  if (!html) { m.classList.remove('show'); m.innerHTML = ''; return; }
  m.innerHTML = html;
  m.classList.add('show');
  if (autoHideMs) {
    G.modalTimer = setTimeout(() => { m.classList.remove('show'); m.innerHTML = ''; G.modalTimer = null; }, autoHideMs);
  }
}

/* Persistent full-width bottom party roster matching the Apple II Wizardry table */
function renderRoster(opts) {
  opts = opts || {};
  const box = $('roster-rows');
  if (!box) return;
  const party = getParty();
  if (!party.length) {
    box.innerHTML = '<div class="roster-empty">-- NO ACTIVE PARTY (VISIT GILGAMESH\'S TAVERN OR TRAINING GROUNDS) --</div>';
    return;
  }

  const combat = G.combat;
  box.innerHTML = party.map((c, idx) => {
    let statusTxt = String(c.maxHp);
    let statusCls = 'st-ok';

    if (c.status === 'DEAD') { statusTxt = 'DEAD'; statusCls = 'st-dead'; }
    else if (c.status === 'ASHES') { statusTxt = 'ASHES'; statusCls = 'st-ashes'; }
    else if (c.status === 'PARALY') { statusTxt = 'PARALY'; statusCls = 'st-paraly'; }
    else if (c.status === 'ASLEEP') { statusTxt = 'ASLEEP'; statusCls = 'st-asleep'; }
    else if (c.status === 'POISON') { statusTxt = 'POISON'; statusCls = 'st-poison'; }

    // During combat, show queued/active action in STATUS column (FIGHT, PARRY, SPELL, DISPEL, RUN)
    if (combat && c.status !== 'DEAD' && c.status !== 'ASHES' && c.status !== 'PARALY' && c.status !== 'ASLEEP') {
      const q = combat.actions && combat.actions[idx];
      if (q) {
        statusTxt = q.label || q.type.toUpperCase();
        statusCls = 'st-act';
      }
    }

    const effAc = Math.max(-10, c.ac + (combat ? (combat.acMods[idx] || 0) + (G.partyACBuff || 0) : 0));
    const isActive = combat && combat.phase === 'plan' && combat.planIdx === idx;
    const rowCls = 'roster-grid roster-row' + (isActive ? ' active-turn' : '') + (idx === 3 ? ' back-row' : '');

    return '<div class="' + rowCls + '" data-roster-idx="' + idx + '">' +
      '<span class="r-num">' + (idx + 1) + '</span>' +
      '<span class="r-name">' + escapeHtml(c.name) + '</span>' +
      '<span class="r-cls">' + classCode(c) + '</span>' +
      '<span class="r-ac">' + effAc + '</span>' +
      '<span class="r-hp">' + c.hp + '</span>' +
      '<span class="r-stat ' + statusCls + '">' + escapeHtml(statusTxt) + '</span>' +
      '</div>';
  }).join('');

  box.querySelectorAll('[data-roster-idx]').forEach(row => {
    row.addEventListener('click', () => {
      const idx = parseInt(row.dataset.rosterIdx, 10);
      if (typeof opts.onClick === 'function') opts.onClick(idx);
      else if (G.view === 'castle' || G.view === 'tavern' || G.view === 'maze' || G.view === 'camp') {
        doKey(String(idx + 1));
      }
    });
  });
}

/* ---------------- TITLE SCREEN ---------------- */
function titleScreen() {
  G.view = 'title';
  showStage('none');
  const hasSave = !!loadGame();
  showOverlay(
    '<div style="text-align:center">' +
      '<div class="title-logo">Wizardry I</div>' +
      '<div class="title-sub">WELCOME TO THE WORLD OF WIZARDRY!</div>' +
      '<div class="title-subtitle">PROVING GROUNDS OF THE MAD OVERLORD</div>' +
    '</div>' +
    '<div id="title-sprite-stage"><canvas id="title-canvas" width="320" height="110"></canvas></div>' +
    '<div class="title-box">' +
      '<div style="font-size:12px; color:var(--crt-fg); margin-bottom:10px">CHOOSE AN OPTION TO BEGIN YOUR EXPEDITION:</div>' +
      '<div class="title-btns">' +
        (hasSave ? '<button class="wiz-btn accent" data-action="continue">C)ONTINUE SAVED GAME</button>' : '') +
        '<button class="wiz-btn" data-action="classic">Q)UICK START (6-HERO PARTY)</button>' +
        '<button class="wiz-btn" data-action="start">S)TART EMPTY CASTLE</button>' +
      '</div>' +
      '<div style="font-size:11px; color:var(--crt-mid); margin-top:10px">KEYBOARD DRIVEN &bull; A-W-D / ARROWS TO MOVE &bull; M)AP &bull; H)ELP</div>' +
    '</div>'
  );
  renderKeystrip([]);

  // Cycling 4-color Apple II pixel monsters just like the video's title screen!
  const cycle = [
    ['GIANT_SPIDER', 'ORC', 'SLIME'],
    ['SKELETON', 'KOBOLD', 'GIANT_RAT'],
    ['WRAITH', 'GARGOYLE', 'CHEST'],
    ['OGRE', 'LICH', 'DRAGON'],
  ];
  let frame = 0;
  const paintTitle = () => {
    const c = $('title-canvas');
    if (!c) return;
    const ctx = c.getContext('2d');
    ctx.fillStyle = CRT_BG; ctx.fillRect(0, 0, c.width, c.height);
    const trio = cycle[frame % cycle.length];
    drawSpriteTo(ctx, trio[0], 14, 16, 76, 76);
    drawSpriteTo(ctx, trio[1], 122, 16, 76, 76);
    drawSpriteTo(ctx, trio[2], 230, 16, 76, 76);
    frame++;
  };
  paintTitle();
  stopTitleAnim();
  _titleAnim = setInterval(paintTitle, 1800);

  G.handler = k => {
    if ((k === 'c' || k === 'continue') && hasSave) continueGame();
    else if (k === 'q' || k === 'classic') startQuickClassic();
    else if (k === 's' || k === 'start' || k === 'n') startEmptyCastle();
  };
}

function showHelp(returnFn) {
  showOverlay(
    '<div class="wiz-box" style="max-width:680px; width:100%">' +
      '<div class="wiz-box-title"><span>WIZARDRY I — ADVENTURER\'S MANUAL</span><span>ESC TO CLOSE</span></div>' +
      '<div class="help-block">' +
        '<b>Castle &amp; Edge of Town:</b> Create characters at <b>Training Grounds</b> (allocate bonus points to unlock classes), form a 6-hero party at <b>Gilgamesh\'s Tavern</b>, buy gear at <b>Boltac\'s</b> (use <b>P</b> to Pool Gold), rest &amp; level up at the <b>Adventurer\'s Inn</b>, and cure/resurrect at the <b>Temple of Cant</b>.<br><br>' +
        '<b>Front Row vs. Back Row:</b> Slots <b>1–3</b> are Front Row (melee + take melee hits). Slots <b>4–6</b> are Back Row (safe from enemy melee; cast spells, parry, or use items). Reorder anytime at Tavern or Camp.<br><br>' +
        '<b>Descending AC:</b> Classic Wizardry AC starts at <b>10</b> (unarmored). <b>Lower AC is better</b> (Plate + Shield = AC 1 or lower).<br><br>' +
        '<b>Dungeon Controls:</b> <b>W / F / &uarr;</b> Forward &nbsp;|&nbsp; <b>A / L / &larr;</b> Turn Left &nbsp;|&nbsp; <b>D / R / &rarr;</b> Turn Right &nbsp;|&nbsp; <b>S / B / &darr;</b> Turn Around &nbsp;|&nbsp; <b>K</b> Kick/Open Door &nbsp;|&nbsp; <b>I</b> Search (reveals secret doors) &nbsp;|&nbsp; <b>C</b> Camp (Inspect, Reorder, Equip, Cast Spells, Save) &nbsp;|&nbsp; <b>M</b> Toggle Grid Automap &nbsp;|&nbsp; <b>O</b> Toggle HUD Off.<br><br>' +
        '<b>Combat &amp; Chests:</b> Queue actions for every conscious hero (<b>F</b>ight, <b>P</b>arry, <b>S</b>pell, <b>D</b>ispel undead, <b>U</b>se, <b>R</b>un), then watch the round resolve by Agility. After victory, inspect (<b>I</b>) or cast <b>C</b>alfo on treasure chests before disarming (<b>D</b>) or opening (<b>O</b>)!' +
      '</div>' +
      '<div style="text-align:center; margin-top:14px"><button class="wiz-btn" data-action="close">L&diams;EAVE HELP</button></div>' +
    '</div>'
  );
  G.handler = k => {
    if (k === 'close' || k === 'escape' || k === 'l' || k === 'h' || k === 'enter') {
      hideOverlay();
      if (returnFn) returnFn();
    }
  };
}
