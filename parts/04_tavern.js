/* ---------------- TAVERN / CHARGEN -------------------- */
function renderTavern() {
  G.view = 'tavern';
  hideOverlay();
  setPrompt('TAVERN', 'CREATE CHARACTERS');
  renderKeystrip([
    { label: 'N New', key: 'n' },
    { label: 'V Roster', key: 'v' },
    { label: 'D Delete', key: 'd', disabled: G.party.length === 0 },
    { label: 'Close', key: 'escape' },
  ]);
  G.handler = k => {
    switch (k) {
      case 'n': startChargen(); break;
      case 'v': showRoster(); break;
      case 'd': showDeletePrompt(); break;
      case 'escape': renderTown(); break;
    }
  };
  renderAll();
}

function showRoster() {
  const rows = G.party.map((c, i) =>
    '<div style="display:flex; justify-content:space-between; padding:4px 6px; border-bottom:1px dotted #222">' +
    '<span>' + escapeHtml(c.name) + ' (' + escapeHtml(c.cls) + ')</span>' +
    '<button class="btn" style="padding:2px 8px; font-size:11px" data-action="detail:' + i + '">DETAIL</button></div>').join('');
  showOverlay('<h2>ROSTER</h2><div style="max-height:300px; overflow:auto; min-width:340px">' + rows + '</div>' +
    '<button class="btn" data-action="close">CLOSE</button>');
  G.handler = k => {
    const m = /^detail:(\d+)$/.exec(k);
    if (m) { showCharDetail(parseInt(m[1], 10)); return; }
    if (k === 'close' || k === 'escape' || k === 'v') renderTavern();
  };
}

function showCharDetail(idx) {
  const c = G.party[idx]; if (!c) return;
  const a = c.stats;
  showOverlay('<h2>' + escapeHtml(c.name) + '</h2><div class="help-block" style="max-width:420px">' +
    '<div class="statline"><span>CLASS <b>' + escapeHtml(c.cls) + '</b></span><span>LEVEL <b>' + c.level + '</b></span><span>RACE <b>' + escapeHtml(c.race) + '</b></span></div>' +
    '<div class="statline" style="margin-top:8px"><span>HP <b>' + c.hp + '/' + c.maxHp + '</b></span><span>SP <b>' + c.sp + '/' + c.maxSp + '</b></span><span>AC <b>' + c.ac + '</b></span></div>' +
    '<div class="statline" style="margin-top:8px"><span>STR <b>' + a.str + '</b></span><span>IQ <b>' + a.iq + '</b></span><span>PIE <b>' + a.pie + '</b></span></div>' +
    '<div class="statline"><span>VIT <b>' + a.vit + '</b></span><span>AGI <b>' + a.agi + '</b></span><span>LUK <b>' + a.luk + '</b></span><span>CON <b>' + a.con + '</b></span></div>' +
    '<div style="margin-top:8px; text-align:center; color:#aaa">WEAPON: <b>' + escapeHtml(c.weapon || 'none') + '</b> &nbsp; ARMOR: <b>' + escapeHtml(c.armor || 'none') + '</b> &nbsp; STATUS: <b>' + c.status + '</b></div>' +
    '<div style="margin-top:6px; text-align:center; color:#aaa">SPELLS: <b>' + escapeHtml(c.spellsKnown.join(', ') || 'none') + '</b></div>' +
    '</div><button class="btn" data-action="roster">ROSTER</button>');
  G.handler = k => {
    if (k === 'roster' || k === 'escape') showRoster();
    if (k === 'close' || k === 'c') renderTavern();
  };
}

function showDeletePrompt() {
  const rows = G.party.map((c, i) =>
    '<div style="display:flex; justify-content:space-between; padding:4px 6px; border-bottom:1px dotted #222">' +
    '<span>' + escapeHtml(c.name) + ' (' + escapeHtml(c.cls) + ')</span>' +
    '<button class="btn" style="padding:2px 8px; font-size:11px; color:#ff7a6a; border-color:#7a3a3a" data-action="del:' + i + '">DELETE</button></div>').join('');
  showOverlay('<h2>DELETE CHARACTER</h2><div style="max-height:300px; overflow:auto; min-width:340px">' + rows + '</div>' +
    '<button class="btn" data-action="cancel">CANCEL</button>');
  G.handler = k => {
    const m = /^del:(\d+)$/.exec(k);
    if (m) { deleteCharacter(parseInt(m[1], 10)); return; }
    if (k === 'cancel' || k === 'escape' || k === 'd') renderTavern();
  };
}

function deleteCharacter(idx) {
  const c = G.party[idx]; if (!c) return;
  G.party.splice(idx, 1);
  msg(c.name + ' was removed from the party.', 'warn');
  renderTavern();
}

/* ---------------- chargen wizard ---------------- */
function startChargen() {
  if (G.party.length >= 6) { msg('Party is full (max 6).', 'warn'); renderTavern(); return; }
  G.chargen = { step: 'race', race: null, align: null, cls: null, attrs: null, rerolls: 2 };
  showChargenStep();
}

function showChargenStep() {
  const cg = G.chargen;
  let html = '';
  if (cg.step === 'race') {
    html = '<h2>STEP 1: RACE</h2><div style="display:flex; flex-wrap:wrap; justify-content:center; gap:6px">' +
      RACES.map((r, i) => '<span class="class-pill" data-action="race:' + r + '">' + (i + 1) + ' ' + r.toUpperCase() + '</span>').join('') + '</div>';
  } else if (cg.step === 'align') {
    html = '<h2>STEP 2: ALIGNMENT</h2><div style="display:flex; flex-wrap:wrap; justify-content:center; gap:6px">' +
      ALIGNS.map((a, i) => '<span class="class-pill" data-action="align:' + a + '">' + (i + 1) + ' ' + a.toUpperCase() + '</span>').join('') + '</div>';
  } else if (cg.step === 'class') {
    // Roll now so class choice is made against real stats, and show which
    // classes actually qualify. Picking an ineligible class is what used to
    // bounce the player back here in an endless loop.
    if (!cg.attrs) cg.attrs = rollAttrs();
    const a = cg.attrs;
    const pills = CLASSES.map((cls, i) => {
      const ok = classAvailable(cls, a);
      return '<span class="class-pill' + (ok ? '' : ' disabled') + '" data-action="class:' + cls + '"' +
        (ok ? '' : ' title="attributes too low"') + '>' + (i + 1) + ' ' + cls + (ok ? '' : ' ✕') + '</span>';
    }).join('');
    html = '<h2>STEP 3: CLASS</h2>' +
      '<div class="statline" style="font-size:11px; color:#9a9a9a; margin-bottom:2px">' +
        'STR <b>' + a.str + '</b> &nbsp; IQ <b>' + a.iq + '</b> &nbsp; PIE <b>' + a.pie + '</b> &nbsp; ' +
        'VIT <b>' + a.vit + '</b> &nbsp; AGI <b>' + a.agi + '</b> &nbsp; LUK <b>' + a.luk + '</b> &nbsp; CON <b>' + a.con + '</b>' +
      '</div>' +
      '<div style="display:flex; flex-wrap:wrap; justify-content:center; gap:6px">' + pills + '</div>' +
      '<div style="font-size:11px; color:#777; letter-spacing:1px; margin-top:6px">✕ = attributes too low. ROLL STATS to try again.</div>' +
      '<button class="btn" data-action="reroll-stats">ROLL STATS</button>';
  } else if (cg.step === 'roll') {
    if (!cg.attrs) { cg.attrs = rollAttrs(); }
    const a = cg.attrs;
    const ok = classAvailable(cg.cls, a);
    const short = shortfall(cg.cls, a);
    // The verdict must be on THIS screen. Writing it to the message log is
    // invisible behind the overlay and makes a failed ACCEPT look like a hang.
    const verdict = ok
      ? '<div class="verdict ok">' + cg.cls + ' — QUALIFIES</div>' +
        '<div class="verdict-hint">Press ENTER or click ACCEPT to continue.</div>'
      : '<div class="verdict bad">' + cg.cls + ' NEEDS ' + short.toUpperCase().replace(/,/g, ' &amp; ') + '</div>' +
        '<div class="verdict-hint">Reroll for better stats, or go BACK and pick another class.</div>';
    html = '<h2>STEP 4: ATTRIBUTES</h2>' +
      '<div class="statline" style="flex-direction:column; gap:6px">' +
      '<div>STR <b>' + a.str + '</b> &nbsp; IQ <b>' + a.iq + '</b> &nbsp; PIE <b>' + a.pie + '</b> &nbsp; VIT <b>' + a.vit + '</b></div>' +
      '<div>AGI <b>' + a.agi + '</b> &nbsp; LUK <b>' + a.luk + '</b> &nbsp; CON <b>' + a.con + '</b> &nbsp; &nbsp;</div>' +
      '</div>' + verdict +
      '<button class="btn" data-action="reroll">REROLL (' + cg.rerolls + ' LEFT)</button>' +
      '<button class="btn' + (ok ? '' : ' dim') + '" data-action="accept">ACCEPT</button>' +
      '<button class="btn" data-action="back-class">BACK</button>' +
      '<div style="font-size:11px; color:#888; letter-spacing:1px; margin-top:6px">[R]EROLL &nbsp; [ENTER] ACCEPT &nbsp; [B]ACK</div>';
  } else if (cg.step === 'name') {
    html = '<h2>NAME YOUR CHARACTER</h2><input id="name-input" maxlength="14" placeholder="NAME" style="background:#111; color:#ffe08a; border:1px solid #555; padding:10px; font-size:16px; letter-spacing:2px; text-align:center; width:260px">' +
      '<div class="press">PRESS ENTER</div>';
  }
  showOverlay(html);
  if (cg.step === 'name') {
    const inp = $('name-input');
    if (inp) { inp.focus(); }
  }
  G.handler = k => {
    if (k === 'escape' && cg.step !== 'name') { renderTavern(); return; }
    // Number keys pick the matching option on race / alignment / class steps
    if (/^[1-9]$/.test(k)) {
      const idx = +k - 1;
      if (cg.step === 'race' && RACES[idx]) { cg.race = RACES[idx]; cg.step = 'align'; showChargenStep(); return; }
      if (cg.step === 'align' && ALIGNS[idx]) { cg.align = ALIGNS[idx]; cg.step = 'class'; showChargenStep(); return; }
      if (cg.step === 'class' && CLASSES[idx]) { pickClass(CLASSES[idx]); return; }
    }
    if (cg.step === 'roll') {
      if (k === 'r' || k === 'reroll') { doRoll(); return; }
      if (k === 'enter' || k === 'accept') { acceptChargen(); return; }
      if (k === 'back-class' || k === 'back' || k === 'b') { cg.step = 'class'; showChargenStep(); return; }
    }
    if (cg.step === 'race' && /^race:/.test(k)) { cg.race = k.split(':')[1]; cg.step = 'align'; showChargenStep(); return; }
    if (cg.step === 'align' && /^align:/.test(k)) { cg.align = k.split(':')[1]; cg.step = 'class'; showChargenStep(); return; }
    if (cg.step === 'class' && /^class:/.test(k)) { pickClass(k.split(':')[1]); return; }
    if (k === 'reroll-stats') { doRoll(); return; }
    if (cg.step === 'name') {
      if (k === 'enter') {
        const v = ($('name-input') ? $('name-input').value : '').trim();
        if (!v) return;
        finalizeChargen(v);
      }
    }
  };
  renderAll();
}

/* Pick a class, refusing ineligible ones with a concrete reason. */
function pickClass(cls) {
  const cg = G.chargen;
  if (!classAvailable(cls, cg.attrs)) {
    msg(cls + ' unavailable: needs ' + shortfall(cls, cg.attrs) + '.', 'bad');
    showChargenStep();
    return;
  }
  cg.cls = cls;
  cg.step = 'roll';
  showChargenStep();
}

/* Re-roll stats. Free the first time on each step; if the player burns
   through them, replenish rather than stranding them on a dead screen. */
function doRoll() {
  const cg = G.chargen;
  if (cg.rerolls > 0) {
    cg.attrs = rollAttrs();
    cg.rerolls--;
  } else {
    cg.attrs = rollAttrs();
    cg.rerolls = 2;
    msg('Rerolls replenished.', 'warn');
  }
  showChargenStep();
}

function rollAttrs() {
  return {
    str: roll3d6(), iq: roll3d6(), pie: roll3d6(), vit: roll3d6(),
    agi: roll3d6(), luk: roll3d6(), con: roll3d6(),
  };
}

/* Human-readable shortfall, e.g. "STR 9/11, VIT 10/11". */
function shortfall(cls, attrs) {
  const need = CLASS_REQS[cls] || {};
  return Object.keys(need)
    .filter(k => (attrs[k] || 0) < need[k])
    .map(k => k.toUpperCase() + ' ' + (attrs[k] || 0) + '/' + need[k])
    .join(', ');
}

function acceptChargen() {
  const cg = G.chargen;
  if (!classAvailable(cg.cls, cg.attrs)) {
    // Re-render so the inline verdict is unmistakable (and flash it), rather
    // than silently doing nothing while the screen looks frozen.
    showChargenStep();
    flashVerdict();
    return;
  }
  cg.step = 'name'; showChargenStep();
}

/* Briefly pulse the red verdict line so a repeated ACCEPT is visibly refused. */
function flashVerdict() {
  const el = document.querySelector('#overlay .verdict.bad');
  if (!el) return;
  el.classList.remove('flash');
  void el.offsetWidth;   // restart the animation
  el.classList.add('flash');
}

function finalizeChargen(name) {
  const cg = G.chargen;
  const c = setChar(name.toUpperCase(), cg.race, cg.align, cg.cls, cg.attrs);
  G.party.push(c);
  msg(c.name + ' the ' + c.cls.toLowerCase() + ' joins the party!', 'good');
  G.chargen = null;
  renderTavern();
}
