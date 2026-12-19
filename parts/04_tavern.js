/* ---------------- GILGAMESH'S TAVERN, TRAINING GROUNDS & CHARGEN ---------------- */
function renderTavern(notice) {
  G.view = 'tavern';
  hideOverlay();
  showStage('menu');
  setTopBand('CASTLE', 'GILGAMESH\'S TAVERN &nbsp;|&nbsp; PARTY: ' + G.party.length + '/6');

  const inTavern = G.roster.filter(c => !G.party.includes(c.id));
  setMenuHtml(
    (notice ? '<div class="wiz-box" style="border-color:var(--crt-hi); color:var(--crt-hi)">' + escapeHtml(notice) + '</div>' : '') +
    '<div class="wiz-box">' +
      '<div class="wiz-box-title"><span>GILGAMESH\'S TAVERN</span><span style="color:var(--crt-mid); font-size:11px">AVAILABLE IN TAVERN: ' + inTavern.length + '</span></div>' +
      '<div class="wiz-menu">' +
        '<button class="wiz-opt" data-action="a"' + (G.party.length >= 6 || !inTavern.length ? ' disabled' : '') + '><span><span class="key">A)</span>DD</span><span class="dim">ADD CHARACTER FROM TAVERN ROSTER TO PARTY</span></button>' +
        '<button class="wiz-opt" data-action="r"' + (!G.party.length ? ' disabled' : '') + '><span><span class="key">R)</span>EMOVE</span><span class="dim">REMOVE MEMBER FROM ACTIVE PARTY</span></button>' +
        '<button class="wiz-opt" data-action="o"' + (G.party.length < 2 ? ' disabled' : '') + '><span><span class="key">O)</span>RDER</span><span class="dim">REORDER FRONT ROW (1-3) &amp; BACK ROW (4-6)</span></button>' +
        '<button class="wiz-opt" data-action="d"' + (!G.party.length ? ' disabled' : '') + '><span><span class="key">D)</span>IVVY GOLD</span><span class="dim">SPLIT ' + partyGoldTotal() + ' GP EVENLY ACROSS PARTY</span></button>' +
        '<button class="wiz-opt" data-action="t"><span><span class="key">T)</span>RAINING GROUNDS</span><span class="dim">CREATE A NEW CHARACTER</span></button>' +
        '<button class="wiz-opt" data-action="l"><span><span class="key">L</span><span class="diamond">&diams;</span>EAVE</span><span class="dim">RETURN TO CASTLE</span></button>' +
      '</div>' +
    '</div>' +
    '<div style="color:var(--crt-mid); font-size:11px; margin-top:4px; padding:0 4px">PRESS 1-6 TO INSPECT ANY PARTY MEMBER.</div>'
  );

  renderRoster();
  renderKeystrip([
    { label: 'A Add', key: 'a', disabled: G.party.length >= 6 || !inTavern.length },
    { label: 'R Remove', key: 'r', disabled: !G.party.length },
    { label: 'O Order', key: 'o', disabled: G.party.length < 2 },
    { label: 'D Divvy Gold', key: 'd', disabled: !G.party.length },
    { label: 'T New Char', key: 't' },
    { label: 'L Leave', key: 'l' },
  ]);

  G.handler = k => {
    if (k === 'a' && G.party.length < 6 && inTavern.length) renderTavernAdd();
    else if (k === 'r' && G.party.length) renderTavernRemove();
    else if (k === 'o' && G.party.length >= 2) renderReorder(() => renderTavern('PARTY ORDER UPDATED.'));
    else if (k === 'd' && G.party.length) {
      const party = getParty();
      const total = partyGoldTotal();
      const share = Math.floor(total / party.length);
      let rem = total - share * party.length;
      party.forEach(c => { c.gold = share + (rem-- > 0 ? 1 : 0); });
      sfxHeal();
      renderTavern('DIVVIED ' + total + ' GP (' + share + ' GP EACH).');
    }
    else if (k === 't') renderTrainingGrounds();
    else if (k === 'l' || k === 'escape') renderCastle();
    else if (/^[1-6]$/.test(k)) {
      const p = getParty()[+k - 1];
      if (p) renderCharInspect(p.id, () => renderTavern());
    }
  };
}

function renderTavernAdd() {
  const avail = G.roster.filter(c => !G.party.includes(c.id));
  const activeAligns = new Set(getParty().map(c => c.align));
  setMenuHtml(
    '<div class="wiz-box">' +
      '<div class="wiz-box-title"><span>ADD CHARACTER TO PARTY</span><span>ESC TO CANCEL</span></div>' +
      '<div class="wiz-menu">' +
        avail.map((c, i) => {
          // Classic Wizardry rule: Good & Evil cannot party together
          const clash = (c.align === 'GOOD' && activeAligns.has('EVIL')) || (c.align === 'EVIL' && activeAligns.has('GOOD'));
          return '<button class="wiz-opt" data-action="pick:' + c.id + '"' + (clash ? ' disabled' : '') + '>' +
            '<span><span class="key">' + (i + 1) + ')</span> ' + escapeHtml(c.name) + ' (' + classCode(c) + ' L' + c.level + ')</span>' +
            '<span class="' + (clash ? 'useless' : 'dim') + '">' + (clash ? 'ALIGNMENT CLASH' : 'HP ' + c.hp + '/' + c.maxHp + '  AC ' + c.ac) + '</span>' +
            '</button>';
        }).join('') +
        '<button class="wiz-opt" data-action="l"><span><span class="key">L</span><span class="diamond">&diams;</span>EAVE</span></button>' +
      '</div>' +
    '</div>'
  );
  G.handler = k => {
    if (k === 'l' || k === 'escape') { renderTavern(); return; }
    if (/^[1-9]$/.test(k) && avail[+k - 1]) k = 'pick:' + avail[+k - 1].id;
    if (k.startsWith('pick:')) {
      const id = k.slice(5);
      const c = G.roster.find(x => x.id === id);
      if (c && !G.party.includes(id) && G.party.length < 6) {
        G.party.push(id);
        renderTavern(c.name + ' JOINED THE PARTY.');
      }
    }
  };
}

function renderTavernRemove() {
  const party = getParty();
  setMenuHtml(
    '<div class="wiz-box">' +
      '<div class="wiz-box-title"><span>REMOVE MEMBER FROM PARTY</span><span>ESC TO CANCEL</span></div>' +
      '<div class="wiz-menu">' +
        party.map((c, i) =>
          '<button class="wiz-opt" data-action="rem:' + i + '"><span><span class="key">' + (i + 1) + ')</span> ' + escapeHtml(c.name) + ' (' + classCode(c) + ')</span><span class="dim">RETURN TO TAVERN</span></button>'
        ).join('') +
        '<button class="wiz-opt" data-action="l"><span><span class="key">L</span><span class="diamond">&diams;</span>EAVE</span></button>' +
      '</div>' +
    '</div>'
  );
  G.handler = k => {
    if (k === 'l' || k === 'escape') { renderTavern(); return; }
    if (/^[1-6]$/.test(k) && party[+k - 1]) k = 'rem:' + (+k - 1);
    if (k.startsWith('rem:')) {
      const idx = parseInt(k.slice(4), 10);
      const c = party[idx];
      if (c) { G.party.splice(idx, 1); renderTavern(c.name + ' RETURNED TO THE TAVERN.'); }
    }
  };
}

function renderReorder(doneFn, pickList) {
  const current = getParty();
  const chosen = pickList || [];
  const remaining = current.filter(c => !chosen.includes(c.id));
  if (remaining.length === 0) {
    G.party = chosen.slice();
    doneFn();
    return;
  }
  const slotNum = chosen.length + 1;
  const rowType = slotNum <= 3 ? 'FRONT ROW' : 'BACK ROW';
  setMenuHtml(
    '<div class="wiz-box">' +
      '<div class="wiz-box-title"><span>REORDER PARTY — SLOT ' + slotNum + ' (' + rowType + ')</span><span>ESC CANCEL</span></div>' +
      '<div style="color:var(--crt-hi); font-size:12px; margin-bottom:6px">NEW ORDER: ' +
        (chosen.length ? chosen.map((id, i) => (i + 1) + '.' + G.roster.find(x => x.id === id).name).join('  ') : '(SELECT SLOT 1 FIRST)') +
      '</div>' +
      '<div class="wiz-menu">' +
        remaining.map((c, i) =>
          '<button class="wiz-opt" data-action="ord:' + c.id + '"><span><span class="key">' + (i + 1) + ')</span> ' + escapeHtml(c.name) + ' (' + classCode(c) + ')</span><span class="dim">AC ' + c.ac + '  HP ' + c.hp + '/' + c.maxHp + '</span></button>'
        ).join('') +
      '</div>' +
    '</div>'
  );
  renderRoster();
  G.handler = k => {
    if (k === 'escape' || k === 'l') { doneFn(); return; }
    if (/^[1-6]$/.test(k) && remaining[+k - 1]) k = 'ord:' + remaining[+k - 1].id;
    if (k.startsWith('ord:')) {
      const id = k.slice(4);
      if (remaining.some(c => c.id === id)) renderReorder(doneFn, chosen.concat([id]));
    }
  };
}

/* ---------------- TRAINING GROUNDS ---------------- */
function renderTrainingGrounds(notice) {
  G.view = 'training';
  hideOverlay();
  showStage('menu');
  setTopBand('TRAINING GROUNDS', 'ROSTER: ' + G.roster.length + ' CHARACTERS');
  setMenuHtml(
    (notice ? '<div class="wiz-box" style="border-color:var(--crt-hi); color:var(--crt-hi)">' + escapeHtml(notice) + '</div>' : '') +
    '<div class="wiz-box">' +
      '<div class="wiz-box-title"><span>TRAINING GROUNDS</span></div>' +
      '<div class="wiz-menu">' +
        '<button class="wiz-opt" data-action="c"><span><span class="key">C)</span>REATE A CHARACTER</span><span class="dim">ROLL BONUS POINTS &amp; PICK CLASS</span></button>' +
        '<button class="wiz-opt" data-action="i"' + (!G.roster.length ? ' disabled' : '') + '><span><span class="key">I)</span>NSPECT CHARACTER</span><span class="dim">VIEW STATS, SPELLS &amp; INVENTORY</span></button>' +
        '<button class="wiz-opt" data-action="d"' + (!G.roster.length ? ' disabled' : '') + '><span><span class="key">D)</span>ELETE CHARACTER</span><span class="dim">PERMANENTLY REMOVE FROM ROSTER</span></button>' +
        '<button class="wiz-opt" data-action="l"><span><span class="key">L</span><span class="diamond">&diams;</span>EAVE</span><span class="dim">BACK TO EDGE OF TOWN</span></button>' +
      '</div>' +
    '</div>'
  );
  renderRoster();
  renderKeystrip([
    { label: 'C Create', key: 'c' },
    { label: 'I Inspect', key: 'i', disabled: !G.roster.length },
    { label: 'D Delete', key: 'd', disabled: !G.roster.length },
    { label: 'L Leave', key: 'l' },
  ]);
  G.handler = k => {
    if (k === 'c') startChargen();
    else if (k === 'i' && G.roster.length) renderRosterPicker('INSPECT CHARACTER', id => renderCharInspect(id, () => renderTrainingGrounds()), () => renderTrainingGrounds());
    else if (k === 'd' && G.roster.length) renderRosterPicker('DELETE CHARACTER', id => {
      const idx = G.roster.findIndex(c => c.id === id);
      if (idx >= 0) {
        const name = G.roster[idx].name;
        G.roster.splice(idx, 1);
        G.party = G.party.filter(pid => pid !== id);
        renderTrainingGrounds(name + ' DELETED FROM ROSTER.');
      }
    }, () => renderTrainingGrounds());
    else if (k === 'l' || k === 'escape') renderEdgeOfTown();
  };
}

function renderRosterPicker(title, onPick, onCancel) {
  setMenuHtml(
    '<div class="wiz-box">' +
      '<div class="wiz-box-title"><span>' + escapeHtml(title) + '</span><span>ESC CANCEL</span></div>' +
      '<div class="wiz-menu">' +
        G.roster.map((c, i) =>
          '<button class="wiz-opt" data-action="p:' + c.id + '"><span><span class="key">' + (i + 1) + ')</span> ' + escapeHtml(c.name) + ' (' + classCode(c) + ' L' + c.level + ')</span><span class="dim">' + (G.party.includes(c.id) ? 'IN PARTY' : 'IN TAVERN') + '</span></button>'
        ).join('') +
        '<button class="wiz-opt" data-action="l"><span><span class="key">L</span><span class="diamond">&diams;</span>EAVE</span></button>' +
      '</div>' +
    '</div>'
  );
  G.handler = k => {
    if (k === 'l' || k === 'escape') { onCancel(); return; }
    if (/^[1-9]$/.test(k) && G.roster[+k - 1]) k = 'p:' + G.roster[+k - 1].id;
    if (k.startsWith('p:')) onPick(k.slice(2));
  };
}

/* ---------------- AUTHENTIC BONUS-POINT CHARACTER CREATION ---------------- */
function rollBonusPool() {
  // Classic Wizardry bonus point roll: usually 7-10, rare high rolls 15-24
  let pts = ri(7, 10);
  if (Math.random() < 0.22) pts += ri(5, 10);
  if (Math.random() < 0.08) pts += ri(4, 8);
  return pts;
}

function startChargen() {
  G.view = 'chargen';
  G.chargen = {
    step: 'name',
    name: '',
    race: null,
    align: null,
    base: null,
    stats: null,
    bonus: 0,
    cursor: 0,
  };
  renderChargen();
}

function renderChargen() {
  const cg = G.chargen;
  showStage('menu');
  const alignChar = cg.align ? cg.align[0] : '?';
  const hdr = (cg.name || '???') + ' &nbsp;&nbsp; L 1 ' + alignChar + '-??? ' + (cg.race || '???');
  setTopBand(hdr, 'TRAINING GROUNDS');

  if (cg.step === 'name') {
    setMenuHtml(
      '<div class="wiz-box" style="text-align:center; padding:20px">' +
        '<div style="margin-bottom:12px">ENTER A NAME FOR YOUR CHARACTER:</div>' +
        '<div><span style="color:var(--crt-hi); margin-right:6px">&gt;</span><input id="cg-name" class="wiz-input" maxlength="14" value="' + escapeHtml(cg.name) + '" placeholder="NAME"><span style="color:var(--crt-hi); margin-left:6px">&larr;</span></div>' +
        '<div style="margin-top:14px"><button class="wiz-btn" data-action="next">ENTER TO CONTINUE</button> <button class="wiz-btn" data-action="cancel">ESC CANCEL</button></div>' +
      '</div>'
    );
    const inp = $('cg-name');
    if (inp) {
      requestAnimationFrame(() => { inp.focus(); inp.select(); });
    }
    renderKeystrip([{ label: 'Enter Confirm', key: 'next' }, { label: 'Esc Cancel', key: 'cancel' }]);
    G.handler = k => {
      if (k === 'escape' || k === 'cancel') { renderTrainingGrounds(); return; }
      if (k === 'enter' || k === 'next') {
        const val = ($('cg-name') ? $('cg-name').value : '').trim().toUpperCase();
        if (!val) return;
        cg.name = val.slice(0, 14);
        cg.step = 'race';
        renderChargen();
      }
    };
  } else if (cg.step === 'race') {
    setMenuHtml(
      '<div class="wiz-box">' +
        '<div class="wiz-box-title"><span>CHOOSE RACE</span><span>BASE ATTRIBUTES</span></div>' +
        '<div class="wiz-menu">' +
          RACES.map((r, i) => {
            const b = r.base;
            return '<button class="wiz-opt" data-action="race:' + r.id + '">' +
              '<span><span class="key">' + String.fromCharCode(65 + i) + ')</span> ' + r.id + '</span>' +
              '<span class="dim">STR ' + b.str + ' IQ ' + b.iq + ' PIE ' + b.pie + ' VIT ' + b.vit + ' AGI ' + b.agi + ' LUK ' + b.luk + '</span>' +
              '</button>';
          }).join('') +
        '</div>' +
      '</div>'
    );
    renderKeystrip(RACES.map((r, i) => ({ label: String.fromCharCode(65 + i) + ') ' + r.id, key: 'race:' + r.id })).concat([{ label: 'Esc Back', key: 'back' }]));
    G.handler = k => {
      if (k === 'escape' || k === 'back') { cg.step = 'name'; renderChargen(); return; }
      const idx = ['a', 'b', 'c', 'd', 'e'].indexOf(k);
      if (idx >= 0) k = 'race:' + RACES[idx].id;
      if (/^[1-5]$/.test(k)) k = 'race:' + RACES[+k - 1].id;
      if (k.startsWith('race:')) {
        cg.race = k.slice(5);
        cg.base = Object.assign({}, raceDef(cg.race).base);
        cg.stats = Object.assign({}, cg.base);
        cg.bonus = rollBonusPool();
        cg.step = 'align';
        renderChargen();
      }
    };
  } else if (cg.step === 'align') {
    setMenuHtml(
      '<div class="wiz-box">' +
        '<div class="wiz-box-title"><span>CHOOSE ALIGNMENT</span></div>' +
        '<div class="wiz-menu">' +
          '<button class="wiz-opt" data-action="align:GOOD"><span><span class="key">A)</span> GOOD</span><span class="dim">FIGHTER, MAGE, PRIEST, BISHOP, SAMURAI, LORD</span></button>' +
          '<button class="wiz-opt" data-action="align:NEUTRAL"><span><span class="key">B)</span> NEUTRAL</span><span class="dim">FIGHTER, MAGE, THIEF, SAMURAI</span></button>' +
          '<button class="wiz-opt" data-action="align:EVIL"><span><span class="key">C)</span> EVIL</span><span class="dim">FIGHTER, MAGE, PRIEST, THIEF, BISHOP, NINJA</span></button>' +
        '</div>' +
      '</div>'
    );
    renderKeystrip([
      { label: 'A Good', key: 'align:GOOD' },
      { label: 'B Neutral', key: 'align:NEUTRAL' },
      { label: 'C Evil', key: 'align:EVIL' },
      { label: 'Esc Back', key: 'back' },
    ]);
    G.handler = k => {
      if (k === 'escape' || k === 'back') { cg.step = 'race'; renderChargen(); return; }
      if (k === 'a' || k === '1') k = 'align:GOOD';
      if (k === 'b' || k === '2') k = 'align:NEUTRAL';
      if (k === 'c' || k === '3') k = 'align:EVIL';
      if (k.startsWith('align:')) {
        cg.align = k.slice(6);
        cg.step = 'stats';
        renderChargen();
      }
    };
  } else if (cg.step === 'stats') {
    const eligible = CLASSES.filter(cd => classEligible(cd.id, cg.align, cg.stats));
    const statRows = STAT_KEYS.map((sk, i) => {
      const cur = cg.stats[sk], base = cg.base[sk];
      const active = cg.cursor === i;
      return '<div class="stat-row' + (active ? ' active' : '') + '">' +
        '<span>' + STAT_LABELS[sk] + '</span>' +
        '<span>' +
          '<b>' + String(cur).padStart(2, ' ') + '</b> ' + (active ? '&larr;' : '&nbsp;') +
          '<button class="stat-btn" data-action="dec:' + i + '"' + (cur <= base ? ' disabled' : '') + '>-</button>' +
          '<button class="stat-btn" data-action="inc:' + i + '"' + (cg.bonus <= 0 || cur >= 18 ? ' disabled' : '') + '>+</button>' +
        '</span>' +
      '</div>';
    }).join('');

    const classList = eligible.length
      ? eligible.map((cd, i) =>
          '<button class="wiz-opt" data-action="cls:' + cd.id + '"' + (cg.bonus > 0 ? ' disabled' : '') + '>' +
            '<span><span class="key">' + (i + 1) + ')</span> ' + cd.id + '</span>' +
            '<span class="dim">HD d' + cd.hd + '</span>' +
          '</button>'
        ).join('')
      : '<div style="color:var(--crt-hi); font-size:12px; padding:6px">ALLOCATE POINTS TO QUALIFY FOR A CLASS (E.G. STR 11, IQ 11, PIE 11, OR AGI 11)</div>';

    setMenuHtml(
      '<div class="wiz-cols">' +
        '<div class="wiz-col wiz-box">' +
          '<div class="wiz-box-title"><span>ATTRIBUTES</span><span style="color:var(--crt-hi)">BONUS ' + cg.bonus + '</span></div>' +
          statRows +
          '<div style="margin-top:8px; display:flex; gap:6px; flex-wrap:wrap">' +
            '<button class="wiz-btn" data-action="reroll">R)EROLL BONUS</button>' +
          '</div>' +
        '</div>' +
        '<div class="wiz-col wiz-box">' +
          '<div class="wiz-box-title"><span>AVAILABLE CLASSES</span><span style="color:var(--crt-hi); font-size:11px">' + (cg.bonus > 0 ? 'SPEND ALL BONUS FIRST' : 'PICK A CLASS') + '</span></div>' +
          '<div class="wiz-menu">' + classList + '</div>' +
        '</div>' +
      '</div>' +
      '<div style="color:var(--crt-mid); font-size:11px; text-align:center; margin-top:4px">&uarr;/&darr; MOVE POINTER &bull; &rarr;/+ ADD POINT &bull; &larr;/- REMOVE POINT &bull; SPEND ALL BONUS THEN PICK CLASS (1-' + Math.max(1, eligible.length) + ')</div>'
    );

    renderKeystrip([
      { label: 'Up/Down Stat', key: 'arrowdown' },
      { label: '+ Add Pt', key: 'arrowright', disabled: cg.bonus <= 0 },
      { label: '- Sub Pt', key: 'arrowleft' },
      { label: 'R Reroll Bonus', key: 'reroll' },
      { label: 'Esc Cancel', key: 'cancel' },
    ]);

    G.handler = k => {
      if (k === 'escape' || k === 'cancel') { renderTrainingGrounds(); return; }
      if (k === 'arrowup' || k === 'w') { cg.cursor = (cg.cursor + STAT_KEYS.length - 1) % STAT_KEYS.length; renderChargen(); return; }
      if (k === 'arrowdown' || k === 's') { cg.cursor = (cg.cursor + 1) % STAT_KEYS.length; renderChargen(); return; }
      if (k === 'arrowright' || k === '+' || k === '=' || k === 'd') {
        const sk = STAT_KEYS[cg.cursor];
        if (cg.bonus > 0 && cg.stats[sk] < 18) { cg.stats[sk]++; cg.bonus--; renderChargen(); }
        return;
      }
      if (k === 'arrowleft' || k === '-' || k === 'a') {
        const sk = STAT_KEYS[cg.cursor];
        if (cg.stats[sk] > cg.base[sk]) { cg.stats[sk]--; cg.bonus++; renderChargen(); }
        return;
      }
      if (k.startsWith('inc:')) {
        const i = +k.slice(4), sk = STAT_KEYS[i];
        cg.cursor = i;
        if (cg.bonus > 0 && cg.stats[sk] < 18) { cg.stats[sk]++; cg.bonus--; renderChargen(); }
        return;
      }
      if (k.startsWith('dec:')) {
        const i = +k.slice(4), sk = STAT_KEYS[i];
        cg.cursor = i;
        if (cg.stats[sk] > cg.base[sk]) { cg.stats[sk]--; cg.bonus++; renderChargen(); }
        return;
      }
      if (k === 'r' || k === 'reroll') {
        cg.stats = Object.assign({}, cg.base);
        cg.bonus = rollBonusPool();
        renderChargen();
        return;
      }
      if (/^[1-8]$/.test(k) && cg.bonus === 0 && eligible[+k - 1]) {
        k = 'cls:' + eligible[+k - 1].id;
      }
      if (k.startsWith('cls:') && cg.bonus === 0) {
        const clsId = k.slice(4);
        if (!classEligible(clsId, cg.align, cg.stats)) return;
        const char = makeChar(cg.name, cg.race, cg.align, clsId, cg.stats);
        G.roster.push(char);
        // Auto-add to party if room and no alignment clash
        const activeAligns = new Set(getParty().map(x => x.align));
        const clash = (char.align === 'GOOD' && activeAligns.has('EVIL')) || (char.align === 'EVIL' && activeAligns.has('GOOD'));
        let note = char.name + ' (' + classCode(char) + ') CREATED WITH ' + char.gold + ' GP!';
        if (G.party.length < 6 && !clash) {
          G.party.push(char.id);
          note += ' ADDED TO PARTY.';
        } else {
          note += ' WAITING AT GILGAMESH\'S TAVERN.';
        }
        G.chargen = null;
        sfxHeal();
        saveGame();
        renderTrainingGrounds(note);
      }
    };
  }
  renderRoster();
}

/* ---------------- FULL CHARACTER INSPECTION SCREEN (matches 36:29 / 54:11 video) ---------------- */
function renderCharInspect(charId, returnFn, notice) {
  const c = G.roster.find(x => x.id === charId);
  if (!c) { returnFn(); return; }
  showStage('menu');
  const loc = (G.view === 'maze' || G.view === 'camp') ? 'CAMP' : 'INSPECT';
  setTopBand(loc, c.name + ' &nbsp; L ' + c.level + ' ' + classCode(c) + ' ' + c.race);

  const ageYrs = Math.floor((c.age || 936) / 52);
  const nextXp = xpForNext(c.level);
  const invSlots = [];
  for (let i = 0; i < 8; i++) {
    const entry = c.inv[i];
    if (entry) {
      invSlots.push(
        '<button class="wiz-opt" style="padding:2px 4px" data-action="equip:' + i + '">' +
          '<span><span class="key">' + (i + 1) + ')</span> ' + escapeHtml(itemDisplayName(entry)) + '</span>' +
          '<span class="dim">' + (entry.equipped ? 'EQ' : '') + '</span>' +
        '</button>'
      );
    } else {
      invSlots.push('<div style="color:var(--crt-dim); padding:2px 4px; font-size:12px">' + (i + 1) + ') ---</div>');
    }
  }

  const mageStr = c.mageSlots.join('/');
  const prstStr = c.priestSlots.join('/');
  const known = spellsKnownFor(c).map(s => s.id + '(' + s.lvl + ')').join(', ') || 'NONE';

  setMenuHtml(
    (notice ? '<div class="wiz-box" style="border-color:var(--crt-hi); color:var(--crt-hi); padding:5px 10px">' + escapeHtml(notice) + '</div>' : '') +
    '<div class="wiz-box">' +
      '<div class="wiz-box-title"><span>' + escapeHtml(c.name) + ' &nbsp; L ' + c.level + ' ' + classCode(c) + ' ' + c.race + '</span><span style="color:var(--crt-hi)">STATUS: ' + c.status + '</span></div>' +
      '<div class="wiz-cols">' +
        '<div class="wiz-col" style="font-size:12px; line-height:1.6">' +
          '<div>STRENGTH <b>' + c.stats.str + '</b> &nbsp;&nbsp; VITALITY <b>' + c.stats.vit + '</b></div>' +
          '<div>I.Q. &nbsp;&nbsp;&nbsp; <b>' + c.stats.iq + '</b> &nbsp;&nbsp; AGILITY &nbsp;<b>' + c.stats.agi + '</b></div>' +
          '<div>PIETY &nbsp;&nbsp; <b>' + c.stats.pie + '</b> &nbsp;&nbsp; LUCK &nbsp;&nbsp;&nbsp;&nbsp;<b>' + c.stats.luk + '</b></div>' +
        '</div>' +
        '<div class="wiz-col" style="font-size:12px; line-height:1.6">' +
          '<div>GOLD <b>' + c.gold + '</b> &nbsp;&nbsp; AGE <b>' + ageYrs + '</b> &nbsp;&nbsp; AC <b>' + c.ac + '</b></div>' +
          '<div>E.P. <b>' + c.xp + '</b> / ' + nextXp + ' &nbsp;&nbsp; HITS <b>' + c.hp + '/' + c.maxHp + '</b></div>' +
          '<div class="spell-summary">MAGE ' + mageStr + ' &nbsp; PRST ' + prstStr + '</div>' +
        '</div>' +
      '</div>' +
      '<div style="font-size:11px; color:var(--crt-mid); margin-top:4px; border-top:1px solid var(--crt-dim); padding-top:4px">SPELLS: ' + escapeHtml(known) + '</div>' +
      '<div style="margin-top:6px; border-top:1px solid var(--crt-dim); padding-top:4px">' +
        '<div style="font-size:11px; color:var(--crt-hi); margin-bottom:2px">INVENTORY (CLICK OR PRESS 1-8 TO EQUIP/UNEQUIP, * = EQUIPPED):</div>' +
        '<div class="inv-grid">' + invSlots.join('') + '</div>' +
      '</div>' +
      '<div style="margin-top:8px; display:flex; gap:8px; flex-wrap:wrap">' +
        '<button class="wiz-btn" data-action="trade">T)RADE ITEM</button>' +
        '<button class="wiz-btn" data-action="drop">D)ROP ITEM</button>' +
        '<button class="wiz-btn" data-action="l">L&diams;EAVE</button>' +
      '</div>' +
    '</div>'
  );

  renderRoster();
  renderKeystrip([
    { label: '1-8 Equip/Unequip', key: 'equip:0' },
    { label: 'T Trade', key: 'trade' },
    { label: 'D Drop', key: 'drop' },
    { label: 'L Leave', key: 'l' },
  ]);

  G.handler = k => {
    if (k === 'l' || k === 'escape') { returnFn(); return; }
    if (/^[1-8]$/.test(k)) k = 'equip:' + (+k - 1);
    if (k.startsWith('equip:')) {
      const res = toggleEquip(c, +k.slice(6));
      renderCharInspect(charId, returnFn, res.ok ? res.msg : res.reason);
      return;
    }
    if (k === 'd' || k === 'drop') {
      if (!c.inv.length) { renderCharInspect(charId, returnFn, 'INVENTORY IS EMPTY.'); return; }
      setMenuHtml(
        '<div class="wiz-box"><div class="wiz-box-title"><span>DROP WHICH ITEM?</span><span>ESC CANCEL</span></div><div class="wiz-menu">' +
        c.inv.map((e, i) => '<button class="wiz-opt" data-action="dr:' + i + '"><span>' + (i + 1) + ') ' + escapeHtml(itemDisplayName(e)) + '</span></button>').join('') +
        '</div></div>'
      );
      G.handler = dk => {
        if (dk === 'escape' || dk === 'l') { renderCharInspect(charId, returnFn); return; }
        if (/^[1-8]$/.test(dk) && c.inv[+dk - 1]) dk = 'dr:' + (+dk - 1);
        if (dk.startsWith('dr:')) {
          const idx = +dk.slice(3), entry = c.inv[idx];
          if (entry && entry.equipped && entry.cursed) { renderCharInspect(charId, returnFn, 'CANNOT DROP A CURSED EQUIPPED ITEM!'); return; }
          c.inv.splice(idx, 1);
          recomputeAC(c);
          renderCharInspect(charId, returnFn, 'DROPPED ' + itemDisplayName(entry) + '.');
        }
      };
      return;
    }
    if (k === 't' || k === 'trade') {
      const others = getParty().filter(x => x.id !== c.id);
      if (!c.inv.length || !others.length) { renderCharInspect(charId, returnFn, 'NOTHING TO TRADE OR NO OTHER PARTY MEMBERS.'); return; }
      setMenuHtml(
        '<div class="wiz-box"><div class="wiz-box-title"><span>TRADE WHICH ITEM FROM ' + escapeHtml(c.name) + '?</span><span>ESC CANCEL</span></div><div class="wiz-menu">' +
        c.inv.map((e, i) => '<button class="wiz-opt" data-action="ti:' + i + '"><span>' + (i + 1) + ') ' + escapeHtml(itemDisplayName(e)) + '</span></button>').join('') +
        '</div></div>'
      );
      G.handler = tk => {
        if (tk === 'escape' || tk === 'l') { renderCharInspect(charId, returnFn); return; }
        if (/^[1-8]$/.test(tk) && c.inv[+tk - 1]) tk = 'ti:' + (+tk - 1);
        if (tk.startsWith('ti:')) {
          const idx = +tk.slice(3), entry = c.inv[idx];
          if (!entry) return;
          if (entry.equipped && entry.cursed) { renderCharInspect(charId, returnFn, 'CANNOT TRADE A CURSED EQUIPPED ITEM!'); return; }
          setMenuHtml(
            '<div class="wiz-box"><div class="wiz-box-title"><span>GIVE ' + escapeHtml(itemDisplayName(entry)) + ' TO WHO?</span><span>ESC CANCEL</span></div><div class="wiz-menu">' +
            others.map((o, i) => '<button class="wiz-opt" data-action="to:' + o.id + '"><span>' + (i + 1) + ') ' + escapeHtml(o.name) + ' (' + o.inv.length + '/8)</span></button>').join('') +
            '</div></div>'
          );
          G.handler = ok => {
            if (ok === 'escape' || ok === 'l') { renderCharInspect(charId, returnFn); return; }
            if (/^[1-6]$/.test(ok) && others[+ok - 1]) ok = 'to:' + others[+ok - 1].id;
            if (ok.startsWith('to:')) {
              const dest = others.find(x => x.id === ok.slice(3));
              if (!dest) return;
              if (dest.inv.length >= 8) { renderCharInspect(charId, returnFn, dest.name + '\'S PACK IS FULL.'); return; }
              entry.equipped = false;
              c.inv.splice(idx, 1);
              dest.inv.push(entry);
              recomputeAC(c);
              renderCharInspect(charId, returnFn, 'GAVE ' + itemDisplayName(entry) + ' TO ' + dest.name + '.');
            }
          };
        }
      };
    }
  };
}
