/* ---------------- BOLTAC'S TRADING POST, ADVENTURER'S INN & TEMPLE OF CANT ---------------- */

/* ---------------- BOLTAC'S TRADING POST ---------------- */
function renderBoltacs(notice) {
  G.view = 'boltacs';
  hideOverlay();
  showStage('menu');
  const party = getParty();
  if (!party.length) { renderCastle(); return; }
  if (!G.shop || G.shop.charIdx >= party.length) G.shop = { charIdx: 0, page: 0 };
  const c = party[G.shop.charIdx];

  setTopBand('CASTLE', 'BOLTAC\'S TRADING POST');
  setMenuHtml(
    (notice ? '<div class="wiz-box" style="border-color:var(--crt-hi); color:var(--crt-hi); padding:5px 10px">' + escapeHtml(notice) + '</div>' : '') +
    '<div class="wiz-box">' +
      '<div class="wiz-box-title"><span>WELCOME, ' + escapeHtml(c.name) + ' (' + classCode(c) + ').</span><span style="color:var(--crt-hi)">YOU HAVE ' + c.gold + ' GP.</span></div>' +
      '<div class="wiz-menu">' +
        '<button class="wiz-opt" data-action="b"><span><span class="key">B)</span>UY</span><span class="dim">BROWSE WEAPONS, ARMOR, SHIELDS &amp; POTIONS</span></button>' +
        '<button class="wiz-opt" data-action="s"><span><span class="key">S)</span>ELL</span><span class="dim">SELL ITEMS FROM ' + escapeHtml(c.name) + '\'S PACK (' + c.inv.length + '/8)</span></button>' +
        '<button class="wiz-opt" data-action="i"><span><span class="key">I)</span>DENTIFY</span><span class="dim">IDENTIFY MYSTERIOUS DUNGEON LOOT (100 GP)</span></button>' +
        '<button class="wiz-opt" data-action="u"><span><span class="key">U)</span>NCURSE</span><span class="dim">REMOVE CURSED GEAR (250 GP)</span></button>' +
        '<button class="wiz-opt" data-action="p"><span><span class="key">P)</span>OOL GOLD</span><span class="dim">GATHER ALL ' + partyGoldTotal() + ' GP TO ' + escapeHtml(c.name) + '</span></button>' +
        '<button class="wiz-opt" data-action="c"><span><span class="key">C)</span>HANGE SHOPPER</span><span class="dim">OR PRESS 1-' + party.length + ' TO SWITCH HERO</span></button>' +
        '<button class="wiz-opt" data-action="l"><span><span class="key">L</span><span class="diamond">&diams;</span>EAVE</span><span class="dim">RETURN TO CASTLE</span></button>' +
      '</div>' +
    '</div>'
  );

  renderRoster({ onClick: idx => { G.shop.charIdx = idx; renderBoltacs(); } });
  renderKeystrip([
    { label: 'B Buy', key: 'b' },
    { label: 'S Sell', key: 's' },
    { label: 'I Identify', key: 'i' },
    { label: 'U Uncurse', key: 'u' },
    { label: 'P Pool Gold', key: 'p' },
    { label: 'C Switch Hero', key: 'c' },
    { label: 'L Leave', key: 'l' },
  ]);

  G.handler = k => {
    if (k === 'l' || k === 'escape') { renderCastle(); return; }
    if (k === 'b') { G.shop.page = 0; renderBoltacsBuy(); return; }
    if (k === 's') { renderBoltacsSell(); return; }
    if (k === 'i') { renderBoltacsIdentify(); return; }
    if (k === 'u') { renderBoltacsUncurse(); return; }
    if (k === 'p') {
      const total = partyGoldTotal();
      party.forEach(m => { m.gold = 0; });
      c.gold = total;
      sfxHeal();
      renderBoltacs('POOLED ' + total + ' GP INTO ' + c.name + '\'S PURSE.');
      return;
    }
    if (k === 'c') { G.shop.charIdx = (G.shop.charIdx + 1) % party.length; renderBoltacs(); return; }
    if (/^[1-6]$/.test(k) && party[+k - 1]) { G.shop.charIdx = +k - 1; renderBoltacs(); }
  };
}

function renderBoltacsBuy(notice) {
  const party = getParty();
  const c = party[G.shop.charIdx];
  const perPage = 6;
  const maxPage = Math.ceil(SHOP_STOCK.length / perPage) - 1;
  G.shop.page = clamp(G.shop.page, 0, maxPage);
  const slice = SHOP_STOCK.slice(G.shop.page * perPage, (G.shop.page + 1) * perPage);

  const rows = slice.map((id, i) => {
    const it = itemDef(id);
    const usable = canUseItem(c, id);
    const statTag = it.dmg ? (it.dmg[0] + 'D' + it.dmg[1]) : (typeof it.acMod === 'number' ? ('AC ' + it.acMod) : 'USE');
    return '<button class="wiz-opt" data-action="buy:' + id + '">' +
      '<span><span class="key">' + (i + 1) + ')</span> ' + escapeHtml(it.name) + ' <span class="dim">(' + statTag + ')</span></span>' +
      '<span><span class="price">' + it.price + '</span>' + (usable ? '' : ' <span class="useless">USELESS</span>') + '</span>' +
    '</button>';
  }).join('');

  setMenuHtml(
    (notice ? '<div class="wiz-box" style="border-color:var(--crt-hi); color:var(--crt-hi); padding:5px 10px">' + escapeHtml(notice) + '</div>' : '') +
    '<div class="wiz-box">' +
      '<div class="wiz-box-title"><span>BOLTAC\'S — BUY (' + escapeHtml(c.name) + ', PACK ' + c.inv.length + '/8)</span><span style="color:var(--crt-hi)">' + c.gold + ' GP LEFT</span></div>' +
      '<div class="wiz-menu">' + rows + '</div>' +
      '<div style="margin-top:8px; display:flex; gap:8px; flex-wrap:wrap; border-top:1px solid var(--crt-dim); padding-top:6px">' +
        '<button class="wiz-btn" data-action="prev"' + (G.shop.page <= 0 ? ' disabled' : '') + '>B)ACKWARD</button>' +
        '<button class="wiz-btn" data-action="next"' + (G.shop.page >= maxPage ? ' disabled' : '') + '>F)ORWARD</button>' +
        '<button class="wiz-btn" data-action="l">L&diams;EAVE</button>' +
        '<span style="color:var(--crt-mid); font-size:11px; margin-left:auto; align-self:center">PAGE ' + (G.shop.page + 1) + '/' + (maxPage + 1) + '</span>' +
      '</div>' +
    '</div>'
  );
  renderRoster();
  renderKeystrip([
    { label: '1-6 Purchase', key: 'buy:' + slice[0] },
    { label: 'B Backward', key: 'prev', disabled: G.shop.page <= 0 },
    { label: 'F Forward', key: 'next', disabled: G.shop.page >= maxPage },
    { label: 'L Leave', key: 'l' },
  ]);

  G.handler = k => {
    if (k === 'l' || k === 'escape') { renderBoltacs(); return; }
    if (k === 'f' || k === 'next' || k === 'arrowright') { if (G.shop.page < maxPage) { G.shop.page++; renderBoltacsBuy(); } return; }
    if (k === 'b' || k === 'prev' || k === 'arrowleft') { if (G.shop.page > 0) { G.shop.page--; renderBoltacsBuy(); } return; }
    if (/^[1-6]$/.test(k) && slice[+k - 1]) k = 'buy:' + slice[+k - 1];
    if (k.startsWith('buy:')) {
      const id = k.slice(4), it = itemDef(id);
      if (!it) return;
      if (c.inv.length >= 8) { renderBoltacsBuy('PACK IS FULL (8/8). SELL OR DROP AN ITEM FIRST.'); return; }
      if (c.gold < it.price) { sfxBad(); renderBoltacsBuy('NOT ENOUGH GOLD! NEED ' + it.price + ' GP (USE P TO POOL GOLD).'); return; }
      c.gold -= it.price;
      const entry = { id: it.id, equipped: false, identified: true, cursed: false };
      c.inv.push(entry);
      // Auto-equip if usable and slot is empty
      let extra = '';
      if (it.slot !== 'misc' && canUseItem(c, it.id)) {
        const hasSlot = c.inv.some(e => e.equipped && itemDef(e.id) && itemDef(e.id).slot === it.slot);
        if (!hasSlot) { entry.equipped = true; recomputeAC(c); extra = ' AND EQUIPPED IT.'; }
      }
      sfxHeal();
      renderBoltacsBuy(c.name + ' BOUGHT ' + it.name + ' (-' + it.price + ' GP)' + (extra || '.'));
    }
  };
}

function renderBoltacsSell(notice) {
  const c = getParty()[G.shop.charIdx];
  const rows = c.inv.length
    ? c.inv.map((e, i) => {
        const d = itemDef(e.id);
        const val = d ? Math.max(1, Math.floor(d.price / 2)) : 1;
        return '<button class="wiz-opt" data-action="sell:' + i + '"><span><span class="key">' + (i + 1) + ')</span> ' + escapeHtml(itemDisplayName(e)) + '</span><span class="price">+' + val + ' GP</span></button>';
      }).join('')
    : '<div style="color:var(--crt-mid); padding:6px">NO ITEMS TO SELL.</div>';

  setMenuHtml(
    (notice ? '<div class="wiz-box" style="border-color:var(--crt-hi); color:var(--crt-hi); padding:5px 10px">' + escapeHtml(notice) + '</div>' : '') +
    '<div class="wiz-box">' +
      '<div class="wiz-box-title"><span>SELL FROM ' + escapeHtml(c.name) + '</span><span style="color:var(--crt-hi)">' + c.gold + ' GP</span></div>' +
      '<div class="wiz-menu">' + rows + '<button class="wiz-opt" data-action="l"><span><span class="key">L</span><span class="diamond">&diams;</span>EAVE</span></button></div>' +
    '</div>'
  );
  renderRoster();
  G.handler = k => {
    if (k === 'l' || k === 'escape') { renderBoltacs(); return; }
    if (/^[1-8]$/.test(k) && c.inv[+k - 1]) k = 'sell:' + (+k - 1);
    if (k.startsWith('sell:')) {
      const idx = +k.slice(5), entry = c.inv[idx];
      if (!entry) return;
      if (entry.equipped && entry.cursed) { sfxBad(); renderBoltacsSell('CURSED! CANNOT SELL UNTIL UNCURSED.'); return; }
      const d = itemDef(entry.id);
      const val = d ? Math.max(1, Math.floor(d.price / 2)) : 1;
      c.inv.splice(idx, 1);
      c.gold += val;
      recomputeAC(c);
      sfxHeal();
      renderBoltacsSell('SOLD ' + (d ? d.name : 'ITEM') + ' FOR ' + val + ' GP.');
    }
  };
}

function renderBoltacsIdentify() {
  const c = getParty()[G.shop.charIdx];
  const unids = c.inv.map((e, i) => ({ e, i })).filter(x => x.e.identified === false);
  if (!unids.length) { renderBoltacs(c.name + ' HAS NO UNIDENTIFIED ITEMS.'); return; }
  setMenuHtml(
    '<div class="wiz-box">' +
      '<div class="wiz-box-title"><span>IDENTIFY (100 GP EACH)</span><span style="color:var(--crt-hi)">' + c.gold + ' GP</span></div>' +
      '<div class="wiz-menu">' +
        unids.map((x, n) => '<button class="wiz-opt" data-action="id:' + x.i + '"><span>' + (n + 1) + ') ' + escapeHtml(itemDisplayName(x.e)) + '</span><span class="price">100 GP</span></button>').join('') +
        '<button class="wiz-opt" data-action="l"><span><span class="key">L</span><span class="diamond">&diams;</span>EAVE</span></button>' +
      '</div>' +
    '</div>'
  );
  G.handler = k => {
    if (k === 'l' || k === 'escape') { renderBoltacs(); return; }
    if (/^[1-8]$/.test(k) && unids[+k - 1]) k = 'id:' + unids[+k - 1].i;
    if (k.startsWith('id:')) {
      const entry = c.inv[+k.slice(3)];
      if (!entry) return;
      if (c.gold < 100) { sfxBad(); renderBoltacs('NEED 100 GP TO IDENTIFY.'); return; }
      c.gold -= 100;
      entry.identified = true;
      sfxHeal();
      renderBoltacs('IDENTIFIED AS: ' + itemDef(entry.id).name + '!');
    }
  };
}

function renderBoltacsUncurse() {
  const c = getParty()[G.shop.charIdx];
  const cursed = c.inv.map((e, i) => ({ e, i })).filter(x => x.e.cursed);
  if (!cursed.length) { renderBoltacs(c.name + ' HAS NO CURSED ITEMS.'); return; }
  setMenuHtml(
    '<div class="wiz-box">' +
      '<div class="wiz-box-title"><span>UNCURSE (250 GP EACH)</span><span style="color:var(--crt-hi)">' + c.gold + ' GP</span></div>' +
      '<div class="wiz-menu">' +
        cursed.map((x, n) => '<button class="wiz-opt" data-action="uc:' + x.i + '"><span>' + (n + 1) + ') ' + escapeHtml(itemDisplayName(x.e)) + '</span><span class="price">250 GP</span></button>').join('') +
        '<button class="wiz-opt" data-action="l"><span><span class="key">L</span><span class="diamond">&diams;</span>EAVE</span></button>' +
      '</div>' +
    '</div>'
  );
  G.handler = k => {
    if (k === 'l' || k === 'escape') { renderBoltacs(); return; }
    if (/^[1-8]$/.test(k) && cursed[+k - 1]) k = 'uc:' + cursed[+k - 1].i;
    if (k.startsWith('uc:')) {
      const idx = +k.slice(3);
      if (c.gold < 250) { sfxBad(); renderBoltacs('NEED 250 GP TO UNCURSE.'); return; }
      c.gold -= 250;
      c.inv.splice(idx, 1);
      recomputeAC(c);
      sfxHeal();
      renderBoltacs('CURSED ITEM DESTROYED AND REMOVED!');
    }
  };
}

/* ---------------- ADVENTURER'S INN ---------------- */
const INN_ROOMS = [
  { id: 'stables',  name: 'THE STABLES',     cost: 0,   hpPerWeek: 0,  desc: 'FREE — RESTORES SPELLS & CHECKS LEVEL UP' },
  { id: 'cot',      name: 'A COT',           cost: 10,  hpPerWeek: 1,  desc: '10 GP/WK — HEALS 1 HP/WK' },
  { id: 'economy',  name: 'ECONOMY ROOM',    cost: 50,  hpPerWeek: 3,  desc: '50 GP/WK — HEALS 3 HP/WK' },
  { id: 'merchant', name: 'MERCHANT SUITES', cost: 200, hpPerWeek: 7,  desc: '200 GP/WK — HEALS 7 HP/WK' },
  { id: 'royal',    name: 'THE ROYAL SUITE', cost: 500, hpPerWeek: 15, desc: '500 GP/WK — FULL RECOVERY FAST' },
];

function renderInn(notice) {
  G.view = 'inn';
  hideOverlay();
  showStage('menu');
  const party = getParty();
  if (!party.length) { renderCastle(); return; }

  setTopBand('CASTLE', 'THE ADVENTURER\'S INN &nbsp;|&nbsp; DAY ' + G.day);
  setMenuHtml(
    (notice ? '<div class="wiz-box" style="border-color:var(--crt-hi); color:var(--crt-hi); padding:6px 10px">' + notice + '</div>' : '') +
    '<div class="wiz-box">' +
      '<div class="wiz-box-title"><span>THE ADVENTURER\'S INN</span><span style="color:var(--crt-hi)">PARTY GOLD: ' + partyGoldTotal() + ' GP</span></div>' +
      '<div style="font-size:12px; color:var(--crt-fg); margin-bottom:6px">CHOOSE ACCOMMODATIONS FOR THE WHOLE LIVING PARTY:</div>' +
      '<div class="wiz-menu">' +
        INN_ROOMS.map((r, i) =>
          '<button class="wiz-opt" data-action="room:' + r.id + '"><span><span class="key">' + (i + 1) + ')</span> ' + r.name + '</span><span class="dim">' + r.desc + '</span></button>'
        ).join('') +
        '<button class="wiz-opt" data-action="l"><span><span class="key">L</span><span class="diamond">&diams;</span>EAVE</span><span class="dim">RETURN TO CASTLE</span></button>' +
      '</div>' +
    '</div>'
  );
  renderRoster();
  renderKeystrip([
    { label: '1 Stables (Free)', key: 'room:stables' },
    { label: '2 Cot', key: 'room:cot' },
    { label: '3 Economy', key: 'room:economy' },
    { label: '4 Merchant', key: 'room:merchant' },
    { label: '5 Royal', key: 'room:royal' },
    { label: 'L Leave', key: 'l' },
  ]);

  G.handler = k => {
    if (k === 'l' || k === 'escape') { renderCastle(); return; }
    if (/^[1-5]$/.test(k)) k = 'room:' + INN_ROOMS[+k - 1].id;
    if (k.startsWith('room:')) {
      const room = INN_ROOMS.find(r => r.id === k.slice(5));
      if (!room) return;
      const living = aliveParty();
      if (!living.length) { renderInn('NO LIVING HEROES TO REST.'); return; }
      const lines = [];
      let totalSpent = 0;
      let weeksMax = 1;
      for (const c of living) {
        // Restore spells
        c.mageSlots = c.mageMax.slice();
        c.priestSlots = c.priestMax.slice();
        if (c.status === 'ASLEEP') c.status = 'OK';
        // Heal if room heals
        if (room.hpPerWeek > 0 && c.hp < c.maxHp) {
          const neededWks = Math.ceil((c.maxHp - c.hp) / room.hpPerWeek);
          const affordWks = room.cost > 0 ? Math.floor(partyGoldTotal() / room.cost) : neededWks;
          const wks = Math.max(0, Math.min(neededWks, affordWks));
          if (wks > 0) {
            const cost = wks * room.cost;
            deductPartyGold(cost);
            totalSpent += cost;
            c.hp = Math.min(c.maxHp, c.hp + wks * room.hpPerWeek);
            c.age += wks;
            weeksMax = Math.max(weeksMax, wks);
          }
        }
        const lvls = checkLevelUp(c);
        if (lvls.length) lines.push(...lvls);
      }
      G.day += weeksMax;
      sfxHeal();
      saveGame();
      const summary = 'RESTED IN ' + room.name + ' (' + weeksMax + ' WK' + (weeksMax > 1 ? 'S' : '') + ', -' + totalSpent + ' GP). SPELLS RESTORED.' +
        (lines.length ? '<br>' + lines.map(escapeHtml).join('<br>') : '');
      renderInn(summary);
    }
  };
}

function deductPartyGold(amount) {
  let rem = amount;
  for (const c of getParty()) {
    if (rem <= 0) break;
    const take = Math.min(c.gold, rem);
    c.gold -= take;
    rem -= take;
  }
}

/* ---------------- TEMPLE OF CANT ---------------- */
function renderTemple(notice) {
  G.view = 'temple';
  hideOverlay();
  showStage('menu');
  const party = getParty();
  setTopBand('CASTLE', 'TEMPLE OF CANT &nbsp;|&nbsp; PARTY GOLD: ' + partyGoldTotal() + ' GP');

  const rows = party.map((c, i) => {
    const needCure = c.status === 'POISON' || c.status === 'PARALY';
    const needRes = c.status === 'DEAD';
    const needAsh = c.status === 'ASHES';
    const fee = needCure ? 100 * c.level : needRes ? 250 * c.level : needAsh ? 500 * c.level : 0;
    const svc = needCure ? 'CURE ' + c.status : needRes ? 'RESURRECT' : needAsh ? 'RESTORE ASHES' : 'HEALTHY';
    return '<button class="wiz-opt" data-action="svc:' + i + '"' + (!fee ? ' disabled' : '') + '>' +
      '<span><span class="key">' + (i + 1) + ')</span> ' + escapeHtml(c.name) + ' (' + c.status + ')</span>' +
      '<span class="' + (fee ? 'price' : 'dim') + '">' + svc + (fee ? ' — ' + fee + ' GP' : '') + '</span>' +
    '</button>';
  }).join('');

  setMenuHtml(
    (notice ? '<div class="wiz-box" style="border-color:var(--crt-hi); color:var(--crt-hi); padding:6px 10px">' + escapeHtml(notice) + '</div>' : '') +
    '<div class="wiz-box">' +
      '<div class="wiz-box-title"><span>TEMPLE OF CANT — WHO NEEDS AID?</span><span style="color:var(--crt-hi)">' + partyGoldTotal() + ' GP</span></div>' +
      '<div class="wiz-menu">' +
        (rows || '<div style="color:var(--crt-mid)">NO PARTY.</div>') +
        '<button class="wiz-opt" data-action="l"><span><span class="key">L</span><span class="diamond">&diams;</span>EAVE</span><span class="dim">RETURN TO CASTLE</span></button>' +
      '</div>' +
    '</div>'
  );
  renderRoster();
  renderKeystrip([
    { label: '1-6 Select Hero', key: 'svc:0' },
    { label: 'L Leave', key: 'l' },
  ]);

  G.handler = k => {
    if (k === 'l' || k === 'escape') { renderCastle(); return; }
    if (/^[1-6]$/.test(k) && party[+k - 1]) k = 'svc:' + (+k - 1);
    if (k.startsWith('svc:')) {
      const c = party[+k.slice(4)];
      if (!c) return;
      if (c.status === 'POISON' || c.status === 'PARALY') {
        const fee = 100 * c.level;
        if (partyGoldTotal() < fee) { sfxBad(); renderTemple('INSUFFICIENT DONATION! NEED ' + fee + ' GP.'); return; }
        deductPartyGold(fee);
        c.status = 'OK';
        sfxHeal();
        renderTemple(c.name + ' IS CURED! (-' + fee + ' GP)');
      } else if (c.status === 'DEAD') {
        const fee = 250 * c.level;
        if (partyGoldTotal() < fee) { sfxBad(); renderTemple('INSUFFICIENT DONATION! NEED ' + fee + ' GP.'); return; }
        deductPartyGold(fee);
        const chance = clamp(0.55 + c.stats.vit * 0.025, 0.5, 0.95);
        if (Math.random() < chance) {
          c.status = 'OK';
          c.hp = Math.max(1, c.hp || 1);
          c.age += 26;
          sfxHeal();
          renderTemple('MURMUR... CHANT... ' + c.name + ' LIVES! (-' + fee + ' GP)');
        } else {
          c.status = 'ASHES';
          sfxBad();
          renderTemple('OH NO! ' + c.name + ' TURNED TO ASHES! (-' + fee + ' GP)');
        }
      } else if (c.status === 'ASHES') {
        const fee = 500 * c.level;
        if (partyGoldTotal() < fee) { sfxBad(); renderTemple('INSUFFICIENT DONATION! NEED ' + fee + ' GP.'); return; }
        deductPartyGold(fee);
        const chance = clamp(0.45 + c.stats.vit * 0.025, 0.4, 0.90);
        if (Math.random() < chance) {
          c.status = 'OK';
          c.hp = c.maxHp;
          c.age += 52;
          sfxHeal();
          renderTemple('A MIRACLE! ' + c.name + ' RISES FROM THE ASHES! (-' + fee + ' GP)');
        } else {
          sfxBad();
          renderTemple('THE RITUAL FAILED. ' + c.name + ' REMAINS ASHES. (-' + fee + ' GP)');
        }
      }
      saveGame();
    }
  };
}
