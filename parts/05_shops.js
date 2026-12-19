/* ---------------- INN / SHOPS / TEMPLE -------------------- */
function renderInn() {
  G.view = 'inn';
  hideOverlay();
  setPrompt('INN', 'DAY ' + G.day);
  renderKeystrip([
    { label: 'R Rest', key: 'r' },
    { label: 'Close', key: 'escape' },
  ]);
  G.handler = k => {
    if (k === 'r') doInnRest();
    else if (k === 'escape') renderTown();
  };
  renderAll();
}

function doInnRest() {
  const alive = G.party.filter(c => c.status !== 'DEAD' && c.status !== 'ASHES');
  if (!alive.length) { msg('No one to rest.', 'bad'); return; }
  const cost = alive.reduce((s, c) => s + c.level * 10, 0);
  if (G.gold < cost) { msg('Not enough gold. Need ' + cost + ' GP.', 'bad'); return; }
  G.gold -= cost;
  G.day++;
  for (const c of alive) {
    if (c.status === 'ASLEEP' || c.status === 'POISONED') c.status = 'OK';
    c.hp = c.maxHp;
    c.sp = c.maxSp;
  }
  checkLevelUp();
  sfxHeal();
  msg('The party rests. Day ' + G.day + ' begins. (-' + cost + ' GP)', 'good');
  renderInn();
}

/* ---------------- BOLTAC'S -------------------- */
function renderBoltacs() {
  G.view = 'boltacs';
  if (!G.shop) G.shop = { tab: 'weapons', charIdx: 0 };
  hideOverlay();
  setPrompt("BOLTAC'S", 'ITEM SELLER');
  renderKeystrip([
    { label: 'W Weapons', key: 'w' },
    { label: 'A Armor', key: 'a' },
    { label: 'M Misc', key: 'm' },
    { label: 'C Char', key: 'c' },
    { label: 'Close', key: 'escape' },
  ]);
  G.handler = k => {
    const s = G.shop;
    if (k === 'w') s.tab = 'weapons';
    else if (k === 'a') s.tab = 'armor';
    else if (k === 'm') s.tab = 'misc';
    else if (k === 'c') { s.charIdx = (s.charIdx + 1) % Math.max(1, G.party.length); }
    else if (k === 'escape') { hideOverlay(); renderTown(); return; }
    else if (k === 'close' || k === 'back') { hideOverlay(); renderTown(); return; }
    else if (k.startsWith('buy:')) { buyItem(k.slice(4)); return; }
    else if (k.startsWith('sell:')) { sellItem(k.slice(5)); return; }
    showBoltacsOverlay();
  };
  showBoltacsOverlay();
  renderAll();
}

function shopChar() {
  const s = G.shop;
  if (G.party.length === 0) return null;
  s.charIdx = s.charIdx % G.party.length;
  return G.party[s.charIdx];
}

function showBoltacsOverlay() {
  const s = G.shop;
  const c = shopChar();
  const items = s.tab === 'weapons' ? WEAPONS : s.tab === 'armor' ? ARMOR : MISC;
  let rows;
  if (c) {
    rows = items.map(it => {
      if (s.tab === 'misc') {
        const owned = (c.misc || []).filter(x => x === it.id).length;
        return '<div style="display:flex; justify-content:space-between; padding:4px 6px; border-bottom:1px dotted #222">' +
          '<span>' + escapeHtml(it.name) + ' <span style="color:#777">(' + owned + ' held)</span></span>' +
          '<span class="statline" style="display:flex; gap:4px; font-size:12px"><b>' + it.price + ' GP</b>' +
          '<button class="btn" data-action="buy:' + it.id + '">BUY</button>' +
          (owned ? '<button class="btn" data-action="sell:' + it.id + '">SELL</button>' : '') + '</span></div>';
      }
      const owned = (s.tab === 'weapons' ? c.weapon : c.armor) === it.id;
      const clsOk = !it.cls || it.cls.includes(c.cls);
      const buyBtn = clsOk
        ? '<button class="btn" data-action="buy:' + it.id + '">BUY</button>'
        : '<button class="btn" data-action="buy:' + it.id + '" disabled style="opacity:0.35; cursor:not-allowed" title="Not for ' + c.cls + '">NO</button>';
      return '<div style="display:flex; justify-content:space-between; padding:4px 6px; border-bottom:1px dotted #222">' +
        '<span>' + escapeHtml(it.name) + ' <span style="color:#777">' + (s.tab === 'weapons' ? 'dmg ' + it.dmg.join('-') : 'AC +' + it.ac) + (clsOk ? '' : ' (' + it.cls.join('/') + ')') + '</span></span>' +
        '<span class="statline" style="display:flex; gap:4px; font-size:12px"><b>' + it.price + ' GP</b>' +
        buyBtn +
        (owned ? '<button class="btn" data-action="sell:' + it.id + '">SELL</button>' : '') + '</span></div>';
    }).join('');
  } else {
    rows = '<div class="dim">NO PARTY — CREATE CHARACTERS FIRST</div>';
  }
  showOverlay('<h2>BOLTAC\'S &mdash; ' + (s.tab === 'weapons' ? 'WEAPONS' : s.tab === 'armor' ? 'ARMOR' : 'MISC') + '</h2>' +
    '<div class="statline"><span>BUYER: <b>' + (c ? escapeHtml(c.name) + ' (' + c.cls + ')' : '—') + '</b></span><span>GOLD: <b>' + fmtMoney(G.gold) + '</b></span></div>' +
    '<div style="max-height:280px; overflow:auto; min-width:380px; text-align:left">' + rows + '</div>' +
    '<button class="btn" data-action="back">CLOSE</button>');
  G.handler = k => {
    if (k === 'back' || k === 'close' || k === 'escape') { hideOverlay(); renderTown(); return; }
    if (k === 'c') { G.shop.charIdx = (G.shop.charIdx + 1) % Math.max(1, G.party.length); showBoltacsOverlay(); return; }
    if (k.startsWith('buy:')) { buyItem(k.slice(4)); return; }
    if (k.startsWith('sell:')) { sellItem(k.slice(5)); return; }
    // tab keys also work from overlay
    if (k === 'w' || k === 'a' || k === 'm') {
      G.shop.tab = k === 'w' ? 'weapons' : k === 'a' ? 'armor' : 'misc';
      showBoltacsOverlay();
    }
  };
}

function buyItem(id) {
  const s = G.shop;
  const c = shopChar();
  if (!c) return;
  const items = s.tab === 'weapons' ? WEAPONS : s.tab === 'armor' ? ARMOR : MISC;
  const it = items.find(i => i.id === id);
  if (!it) return;
  if (G.gold < it.price) { msg('Not enough gold.', 'bad'); showBoltacsOverlay(); return; }
  G.gold -= it.price;
  if (s.tab === 'misc') {
    c.misc = c.misc || [];
    if (it.id === 'ring' && c.misc.includes('ring')) {
      G.gold += it.price; msg('Already holding that ring.', 'warn'); showBoltacsOverlay(); return;
    }
    c.misc.push(it.id);
    msg(c.name + ' buys ' + it.name + '.', 'good');
  } else if (s.tab === 'weapons') {
    if (c.weapon && c.weapon !== it.id) {
      const old = WEAPONS.find(w => w.id === c.weapon);
      if (old) { G.gold += Math.floor(old.price / 2); msg('Sold ' + old.name + ' (' + Math.floor(old.price / 2) + ' GP).', 'dim'); }
    }
    c.weapon = it.id;
    msg(c.name + ' equips ' + it.name + '.', 'good');
  } else {
    if (c.armor && c.armor !== it.id) {
      const old = ARMOR.find(a => a.id === c.armor);
      if (old) { G.gold += Math.floor(old.price / 2); msg('Sold ' + old.name + ' (' + Math.floor(old.price / 2) + ' GP).', 'dim'); }
    }
    c.armor = it.id; recomputeAC(c);
    msg(c.name + ' equips ' + it.name + '.', 'good');
  }
  showBoltacsOverlay();
  renderAll();
}

function sellItem(id) {
  const s = G.shop;
  const c = shopChar();
  if (!c) return;
  if (s.tab === 'misc') {
    const idx = (c.misc || []).indexOf(id);
    if (idx === -1) return;
    const it = MISC.find(i => i.id === id);
    c.misc.splice(idx, 1);
    G.gold += Math.floor(it.price / 2);
    msg('Sold ' + it.name + ' for ' + Math.floor(it.price / 2) + ' GP.', 'good');
  } else if (s.tab === 'weapons') {
    if (c.weapon !== id) return;
    const it = WEAPONS.find(w => w.id === id);
    c.weapon = null;
    G.gold += Math.floor(it.price / 2);
    msg('Sold ' + it.name + ' for ' + Math.floor(it.price / 2) + ' GP.', 'good');
  } else {
    if (c.armor !== id) return;
    const it = ARMOR.find(a => a.id === id);
    c.armor = null; recomputeAC(c);
    G.gold += Math.floor(it.price / 2);
    msg('Sold ' + it.name + ' for ' + Math.floor(it.price / 2) + ' GP.', 'good');
  }
  showBoltacsOverlay();
  renderAll();
}

/* ---------------- TEMPLE -------------------- */
function renderTemple() {
  G.view = 'temple';
  hideOverlay();
  setPrompt('TEMPLE', 'RESTORE THE SOUL');
  renderKeystrip([
    { label: 'Close', key: 'escape' },
  ]);
  G.handler = k => {
    if (k === 'escape' || k === 'close') renderTown();
    else if (k.startsWith('heal:')) doTempleHeal(parseInt(k.slice(5), 10));
    else if (k.startsWith('resurrect:')) doTempleResurrect(parseInt(k.slice(10), 10));
  };
  showTempleOverlay();
  renderAll();
}

function showTempleOverlay() {
  const rows = G.party.map((c, i) => {
    const healable = c.status !== 'DEAD' && c.status !== 'ASHES' && (c.hp < c.maxHp || c.status === 'POISONED' || c.status === 'ASLEEP');
    const dead = c.status === 'DEAD';
    return '<div style="display:flex; justify-content:space-between; align-items:center; padding:6px; border-bottom:1px dotted #222">' +
      '<span>' + escapeHtml(c.name) + ' <span style="color:#777">' + c.cls + ' Lv' + c.level + '</span> <span class="' + (c.status === 'OK' ? 'status-ok' : c.status === 'DEAD' ? 'status-dead' : 'status-asleep') + '">' + c.status + '</span></span>' +
      '<span style="display:flex; gap:4px; font-size:12px">' +
      (healable ? '<button class="btn" data-action="heal:' + i + '">HEAL (' + (5 * c.level) + ' GP)</button>' : '') +
      (dead ? '<button class="btn" style="color:#ffd66a; border-color:#7a6a3a" data-action="resurrect:' + i + '">RESURRECT (' + (25 * c.level) + ' GP)</button>' : '') +
      (c.status === 'ASHES' ? '<span style="color:#ff6a6a; font-size:11px; padding:4px">ASHES</span>' : '') +
      '</span></div>';
  }).join('');
  showOverlay('<h2>TEMPLE</h2>' +
    '<div style="max-height:300px; overflow:auto; min-width:420px; text-align:left">' + (rows || '<div class="dim">NO PARTY</div>') + '</div>' +
    '<button class="btn" data-action="close">CLOSE</button>');
  G.handler = k => {
    if (k === 'close' || k === 'escape') { renderTown(); return; }
    if (k.startsWith('heal:')) { doTempleHeal(parseInt(k.slice(5), 10)); return; }
    if (k.startsWith('resurrect:')) { doTempleResurrect(parseInt(k.slice(10), 10)); return; }
  };
}

function doTempleHeal(i) {
  const c = G.party[i]; if (!c) return;
  if (c.status === 'DEAD' || c.status === 'ASHES') return;
  const cost = 5 * c.level;
  if (G.gold < cost) { msg('Not enough gold.', 'bad'); showTempleOverlay(); return; }
  G.gold -= cost;
  const wasPoison = c.status === 'POISONED';
  c.status = 'OK';
  c.hp = c.maxHp;
  sfxHeal();
  msg(c.name + ' is healed. (-' + cost + ' GP)', 'good');
  showTempleOverlay(); renderAll();
}

function doTempleResurrect(i) {
  const c = G.party[i]; if (!c) return;
  if (c.status !== 'DEAD') return;
  const cost = 25 * c.level;
  if (G.gold < cost) { msg('Not enough gold.', 'bad'); showTempleOverlay(); return; }
  G.gold -= cost;
  if (Math.random() < 0.5) {
    c.status = 'OK';
    c.hp = Math.max(1, Math.floor(c.maxHp / 2));
    msg(c.name + ' is resurrected! (-' + cost + ' GP)', 'good');
    sfxHeal();
  } else {
    c.status = 'ASHES';
    c.hp = 0;
    msg('The ritual fails. ' + c.name + ' is turned to ashes... (-' + cost + ' GP)', 'bad');
    sfxBad();
  }
  showTempleOverlay(); renderAll();
}
