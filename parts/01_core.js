'use strict';
/* =========================================================================
   WIZARDRY I — PROVING GROUNDS OF THE MAD OVERLORD (Browser Tribute)
   Classic Apple II / DOS UI, Descending AC, Bonus-Point Chargen,
   Front/Back Row Queued Combat, 7-Level Spell Slots, Chests & Traps
   ========================================================================= */

const SAVE_KEY = 'wizardry_ie_save_v2';
const G = {};

function defaultState() {
  return {
    view: 'title',
    day: 1,
    floor: 1,
    roster: [],          // all characters in the Castle / Tavern roster
    party: [],           // active party (up to 6 character ids, 0-2 front, 3-5 back)
    mazes: {},           // floor -> persisted maze state
    combat: null,        // active combat state
    chest: null,         // active post-combat chest state
    chargen: null,       // character creation state
    shop: null,          // Boltac's state
    inspect: null,       // character inspect state
    camp: null,          // camp state
    muted: false,
    automap: false,
    hudOff: false,
    lightSteps: 0,       // MILWA / LOMILWA remaining steps
    partyACBuff: 0,      // KALKI / MATU temporary AC bonus (reduces AC)
    log: [],
    modalTimer: null,
  };
}

/* ---------------- RACES, ALIGNMENTS, CLASSES ---------------- */
const RACES = [
  { id: 'HUMAN',  base: { str: 8,  iq: 8,  pie: 5,  vit: 8,  agi: 8,  luk: 9  } },
  { id: 'ELF',    base: { str: 7,  iq: 10, pie: 10, vit: 6,  agi: 9,  luk: 6  } },
  { id: 'DWARF',  base: { str: 10, iq: 7,  pie: 10, vit: 10, agi: 5,  luk: 6  } },
  { id: 'GNOME',  base: { str: 7,  iq: 7,  pie: 10, vit: 8,  agi: 10, luk: 7  } },
  { id: 'HOBBIT', base: { str: 5,  iq: 7,  pie: 7,  vit: 6,  agi: 10, luk: 15 } },
];

const ALIGNS = ['GOOD', 'NEUTRAL', 'EVIL'];
const STAT_KEYS = ['str', 'iq', 'pie', 'vit', 'agi', 'luk'];
const STAT_LABELS = { str: 'STRENGTH', iq: 'I.Q.', pie: 'PIETY', vit: 'VITALITY', agi: 'AGILITY', luk: 'LUCK' };

const CLASSES = [
  { id: 'FIGHTER', abbr: 'FIG', hd: 10, aligns: ['GOOD', 'NEUTRAL', 'EVIL'], req: { str: 11 } },
  { id: 'MAGE',    abbr: 'MAG', hd: 4,  aligns: ['GOOD', 'NEUTRAL', 'EVIL'], req: { iq: 11 } },
  { id: 'PRIEST',  abbr: 'PRI', hd: 8,  aligns: ['GOOD', 'EVIL'],            req: { pie: 11 } },
  { id: 'THIEF',   abbr: 'THI', hd: 6,  aligns: ['NEUTRAL', 'EVIL'],         req: { agi: 11 } },
  { id: 'BISHOP',  abbr: 'BIS', hd: 6,  aligns: ['GOOD', 'EVIL'],            req: { iq: 12, pie: 12 } },
  { id: 'SAMURAI', abbr: 'SAM', hd: 8,  aligns: ['GOOD', 'NEUTRAL'],         req: { str: 15, iq: 11, pie: 10, vit: 14, agi: 10 } },
  { id: 'LORD',    abbr: 'LOR', hd: 10, aligns: ['GOOD'],                    req: { str: 15, iq: 12, pie: 12, vit: 15, agi: 14, luk: 15 } },
  { id: 'NINJA',   abbr: 'NIN', hd: 6,  aligns: ['EVIL'],                    req: { str: 17, iq: 17, pie: 17, vit: 17, agi: 17, luk: 17 } },
];

function classDef(id) { return CLASSES.find(c => c.id === id) || CLASSES[0]; }
function raceDef(id) { return RACES.find(r => r.id === id) || RACES[0]; }

function classEligible(clsId, align, stats) {
  const cd = classDef(clsId);
  if (!cd.aligns.includes(align)) return false;
  for (const k of Object.keys(cd.req)) {
    if ((stats[k] || 0) < cd.req[k]) return false;
  }
  return true;
}

function classCode(c) {
  const a = (c.align || 'N')[0];
  return a + '-' + classDef(c.cls).abbr;
}

/* ---------------- ITEMS (Classic Boltac's & Dungeon Loot) ---------------- */
// Classic Wizardry descending AC: acMod is NEGATIVE (reduces AC from 10 toward 0 and below)
const ITEMS = {
  dagger:        { id: 'dagger',        name: 'DAGGER',         slot: 'weapon', dmg: [1, 4],  hit: 0, price: 5,    cls: ['FIGHTER', 'MAGE', 'THIEF', 'SAMURAI', 'LORD', 'NINJA'] },
  staff:         { id: 'staff',         name: 'STAFF',          slot: 'weapon', dmg: [1, 5],  hit: 0, price: 10,   cls: ['FIGHTER', 'MAGE', 'PRIEST', 'THIEF', 'BISHOP', 'SAMURAI', 'LORD', 'NINJA'] },
  short_sword:   { id: 'short_sword',   name: 'SHORT SWORD',    slot: 'weapon', dmg: [1, 6],  hit: 1, price: 15,   cls: ['FIGHTER', 'THIEF', 'SAMURAI', 'LORD', 'NINJA'] },
  mace:          { id: 'mace',          name: 'MACE',           slot: 'weapon', dmg: [1, 6],  hit: 1, price: 20,   cls: ['FIGHTER', 'PRIEST', 'BISHOP', 'SAMURAI', 'LORD', 'NINJA'] },
  long_sword:    { id: 'long_sword',    name: 'LONG SWORD',     slot: 'weapon', dmg: [1, 8],  hit: 1, price: 25,   cls: ['FIGHTER', 'SAMURAI', 'LORD', 'NINJA'] },
  flail:         { id: 'flail',         name: 'FLAIL',          slot: 'weapon', dmg: [1, 7],  hit: 1, price: 35,   cls: ['FIGHTER', 'PRIEST', 'SAMURAI', 'LORD', 'NINJA'] },
  battle_axe:    { id: 'battle_axe',    name: 'BATTLE AXE',     slot: 'weapon', dmg: [2, 8],  hit: 1, price: 75,   cls: ['FIGHTER', 'SAMURAI', 'LORD'] },
  sword_plus1:   { id: 'sword_plus1',   name: 'LONG SWORD +1',  slot: 'weapon', dmg: [2, 9],  hit: 2, price: 400,  cls: ['FIGHTER', 'SAMURAI', 'LORD', 'NINJA'], unid: '?SWORD', loot: true },
  mace_plus1:    { id: 'mace_plus1',    name: 'MACE +1',        slot: 'weapon', dmg: [2, 8],  hit: 2, price: 350,  cls: ['FIGHTER', 'PRIEST', 'BISHOP', 'LORD'], unid: '?MACE', loot: true },
  katana:        { id: 'katana',        name: 'MURAMASA BLADE', slot: 'weapon', dmg: [3, 12], hit: 3, price: 1500, cls: ['SAMURAI', 'FIGHTER', 'LORD'], unid: '?BLADE', loot: true },

  robes:         { id: 'robes',         name: 'ROBES',          slot: 'armor',  acMod: -1, price: 15,  cls: ['FIGHTER', 'MAGE', 'PRIEST', 'THIEF', 'BISHOP', 'SAMURAI', 'LORD', 'NINJA'] },
  leather:       { id: 'leather',       name: 'LEATHER ARMOR',  slot: 'armor',  acMod: -2, price: 50,  cls: ['FIGHTER', 'PRIEST', 'THIEF', 'BISHOP', 'SAMURAI', 'LORD', 'NINJA'] },
  chain:         { id: 'chain',         name: 'CHAIN MAIL',     slot: 'armor',  acMod: -4, price: 90,  cls: ['FIGHTER', 'PRIEST', 'SAMURAI', 'LORD', 'NINJA'] },
  breastplate:   { id: 'breastplate',   name: 'BREAST PLATE',   slot: 'armor',  acMod: -5, price: 200, cls: ['FIGHTER', 'SAMURAI', 'LORD'] },
  plate:         { id: 'plate',         name: 'PLATE MAIL',     slot: 'armor',  acMod: -6, price: 750, cls: ['FIGHTER', 'SAMURAI', 'LORD'] },
  leather_plus1: { id: 'leather_plus1', name: 'LEATHER +1',     slot: 'armor',  acMod: -3, price: 300, cls: ['FIGHTER', 'PRIEST', 'THIEF', 'BISHOP', 'SAMURAI', 'LORD', 'NINJA'], unid: '?ARMOR', loot: true },
  chain_plus1:   { id: 'chain_plus1',   name: 'CHAIN MAIL +1',  slot: 'armor',  acMod: -5, price: 600, cls: ['FIGHTER', 'PRIEST', 'SAMURAI', 'LORD'], unid: '?ARMOR', loot: true },

  small_shield:  { id: 'small_shield',  name: 'SMALL SHIELD',   slot: 'shield', acMod: -2, price: 20,  cls: ['FIGHTER', 'PRIEST', 'THIEF', 'BISHOP', 'SAMURAI', 'LORD', 'NINJA'] },
  large_shield:  { id: 'large_shield',  name: 'LARGE SHIELD',   slot: 'shield', acMod: -3, price: 40,  cls: ['FIGHTER', 'PRIEST', 'SAMURAI', 'LORD'] },
  shield_plus1:  { id: 'shield_plus1',  name: 'SHIELD +1',      slot: 'shield', acMod: -4, price: 450, cls: ['FIGHTER', 'PRIEST', 'SAMURAI', 'LORD'], unid: '?SHIELD', loot: true },

  helm:          { id: 'helm',          name: 'HELM',           slot: 'helm',   acMod: -1, price: 100, cls: ['FIGHTER', 'SAMURAI', 'LORD'] },
  gloves:        { id: 'gloves',        name: 'COPPER GLOVES',  slot: 'gloves', acMod: -1, price: 150, cls: ['FIGHTER', 'SAMURAI', 'LORD'] },

  pot_dios:      { id: 'pot_dios',      name: 'POTION OF DIOS', slot: 'misc',   use: 'heal',  power: [2, 8], price: 50,  cls: ['FIGHTER', 'MAGE', 'PRIEST', 'THIEF', 'BISHOP', 'SAMURAI', 'LORD', 'NINJA'] },
  pot_latumofis: { id: 'pot_latumofis', name: 'POTION OF LATUMOFIS', slot: 'misc', use: 'cure', price: 60, cls: ['FIGHTER', 'MAGE', 'PRIEST', 'THIEF', 'BISHOP', 'SAMURAI', 'LORD', 'NINJA'] },
  scroll_katino: { id: 'scroll_katino', name: 'SCROLL OF KATINO', slot: 'misc', use: 'sleep', price: 120, cls: ['FIGHTER', 'MAGE', 'PRIEST', 'THIEF', 'BISHOP', 'SAMURAI', 'LORD', 'NINJA'] },
  ring_prot:     { id: 'ring_prot',     name: 'RING OF PORFIC', slot: 'ring',   acMod: -2, price: 500, cls: ['FIGHTER', 'MAGE', 'PRIEST', 'THIEF', 'BISHOP', 'SAMURAI', 'LORD', 'NINJA'], unid: '?RING', loot: true },
  cursed_ring:   { id: 'cursed_ring',   name: 'RING OF DEATH',  slot: 'ring',   acMod: 2,  price: 10,  cursed: true, cls: ['FIGHTER', 'MAGE', 'PRIEST', 'THIEF', 'BISHOP', 'SAMURAI', 'LORD', 'NINJA'], unid: '?RING', loot: true },
};

const SHOP_STOCK = [
  'dagger', 'small_shield', 'large_shield', 'robes', 'leather', 'chain',
  'short_sword', 'mace', 'long_sword', 'staff', 'flail', 'battle_axe',
  'breastplate', 'plate', 'helm', 'gloves', 'pot_dios', 'pot_latumofis', 'scroll_katino',
];

const LOOT_TABLE = [
  'pot_dios', 'pot_latumofis', 'scroll_katino', 'sword_plus1', 'mace_plus1',
  'leather_plus1', 'chain_plus1', 'shield_plus1', 'ring_prot', 'cursed_ring', 'katana',
];

function itemDef(id) { return ITEMS[id] || null; }
function canUseItem(char, itemId) {
  const d = itemDef(itemId);
  return !!(d && d.cls.includes(char.cls));
}
function itemDisplayName(entry) {
  const d = itemDef(entry.id);
  if (!d) return 'UNKNOWN';
  const base = entry.identified === false ? (d.unid || '?ITEM') : d.name;
  return (entry.equipped ? '*' : '') + (entry.cursed && entry.identified !== false ? '-' : '') + base;
}

/* ---------------- SPELLS (Authentic 7-Level Mage & Priest Books) ---------------- */
const SPELLS = {
  // Mage
  HALITO:    { id: 'HALITO',    school: 'mage',   lvl: 1, mode: 'combat', target: 'one',   dmg: [1, 8],   desc: 'FLAME 1-8 DMG (ONE)' },
  MOGREF:    { id: 'MOGREF',    school: 'mage',   lvl: 1, mode: 'combat', target: 'self',  acBuff: -2,     desc: 'CASTER AC -2' },
  KATINO:    { id: 'KATINO',    school: 'mage',   lvl: 1, mode: 'combat', target: 'group', effect: 'sleep', desc: 'SLEEP ENEMY GROUP' },
  DUMAPIC:   { id: 'DUMAPIC',   school: 'mage',   lvl: 1, mode: 'camp',   target: 'party', effect: 'loc',   desc: 'REVEAL FLOOR COORDS' },
  DILTO:     { id: 'DILTO',     school: 'mage',   lvl: 2, mode: 'combat', target: 'group', effect: 'dark',  desc: 'ENEMY AC +2' },
  SOPIC:     { id: 'SOPIC',     school: 'mage',   lvl: 2, mode: 'combat', target: 'self',  acBuff: -4,     desc: 'CASTER AC -4' },
  MAHALITO:  { id: 'MAHALITO',  school: 'mage',   lvl: 3, mode: 'combat', target: 'group', dmg: [4, 6],   desc: 'FIRE 4D6 (GROUP)' },
  MOLITO:    { id: 'MOLITO',    school: 'mage',   lvl: 3, mode: 'combat', target: 'group', dmg: [3, 6],   desc: 'SPARKS 3D6 (GROUP)' },
  DALTO:     { id: 'DALTO',     school: 'mage',   lvl: 4, mode: 'combat', target: 'group', dmg: [6, 6],   desc: 'BLIZZARD 6D6 (GROUP)' },
  LAHALITO:  { id: 'LAHALITO',  school: 'mage',   lvl: 4, mode: 'combat', target: 'group', dmg: [6, 6],   desc: 'INFERNO 6D6 (GROUP)' },
  MADALTO:   { id: 'MADALTO',   school: 'mage',   lvl: 5, mode: 'combat', target: 'group', dmg: [8, 8],   desc: 'FROST 8D8 (GROUP)' },
  TILTOWAIT: { id: 'TILTOWAIT', school: 'mage',   lvl: 7, mode: 'combat', target: 'all',   dmg: [10, 15], desc: 'NUCLEAR BLAST ALL' },

  // Priest
  KALKI:     { id: 'KALKI',     school: 'priest', lvl: 1, mode: 'combat', target: 'party', acBuff: -1,     desc: 'PARTY AC -1' },
  DIOS:      { id: 'DIOS',      school: 'priest', lvl: 1, mode: 'both',   target: 'ally',  heal: [1, 8],   desc: 'HEAL 1-8 HP' },
  BADIOS:    { id: 'BADIOS',    school: 'priest', lvl: 1, mode: 'combat', target: 'one',   dmg: [1, 8],   desc: 'HARM 1-8 DMG (ONE)' },
  MILWA:     { id: 'MILWA',     school: 'priest', lvl: 1, mode: 'camp',   target: 'party', effect: 'light', desc: 'LIGHT + REVEAL DOORS' },
  MATU:      { id: 'MATU',      school: 'priest', lvl: 2, mode: 'combat', target: 'party', acBuff: -2,     desc: 'PARTY AC -2' },
  CALFO:     { id: 'CALFO',     school: 'priest', lvl: 2, mode: 'chest',  target: 'chest', effect: 'calfo', desc: 'IDENTIFY CHEST TRAP' },
  DIALKO:    { id: 'DIALKO',    school: 'priest', lvl: 3, mode: 'both',   target: 'ally',  effect: 'paraly', desc: 'CURE PARALYSIS/SLEEP' },
  LATUMOFIS: { id: 'LATUMOFIS', school: 'priest', lvl: 3, mode: 'both',   target: 'ally',  effect: 'cure',  desc: 'CURE POISON' },
  DIAL:      { id: 'DIAL',      school: 'priest', lvl: 4, mode: 'both',   target: 'ally',  heal: [2, 8],   desc: 'HEAL 2-16 HP' },
  BADIAL:    { id: 'BADIAL',    school: 'priest', lvl: 4, mode: 'combat', target: 'one',   dmg: [2, 8],   desc: 'HARM 2D8 (ONE)' },
  LORTO:     { id: 'LORTO',     school: 'priest', lvl: 5, mode: 'combat', target: 'group', dmg: [6, 6],   desc: 'BLADES 6D6 (GROUP)' },
  MADI:      { id: 'MADI',      school: 'priest', lvl: 6, mode: 'both',   target: 'ally',  effect: 'madi',  desc: 'FULL HEAL + CURE ALL' },
};

function computeMaxSpellSlots(cls, level) {
  const m = [0, 0, 0, 0, 0, 0, 0];
  const p = [0, 0, 0, 0, 0, 0, 0];
  const fill = (arr, startLvl, step) => {
    for (let s = 0; s < 7; s++) {
      const unlock = startLvl + s * step;
      if (level >= unlock) {
        arr[s] = Math.min(9, 2 + (level - unlock));
      }
    }
  };
  if (cls === 'MAGE') fill(m, 1, 2);
  else if (cls === 'PRIEST') fill(p, 1, 2);
  else if (cls === 'BISHOP') { fill(m, 1, 3); fill(p, 2, 3); }
  else if (cls === 'SAMURAI') fill(m, 3, 3);
  else if (cls === 'LORD') fill(p, 3, 3);
  return { m, p };
}

function spellsKnownFor(c) {
  const known = [];
  for (const id of Object.keys(SPELLS)) {
    const sp = SPELLS[id];
    const maxSlots = sp.school === 'mage' ? (c.mageMax[sp.lvl - 1] || 0) : (c.priestMax[sp.lvl - 1] || 0);
    if (maxSlots > 0) known.push(sp);
  }
  return known;
}

function hasSpellSlot(c, sp) {
  const arr = sp.school === 'mage' ? c.mageSlots : c.priestSlots;
  return (arr[sp.lvl - 1] || 0) > 0;
}
function spendSpellSlot(c, sp) {
  const arr = sp.school === 'mage' ? c.mageSlots : c.priestSlots;
  if ((arr[sp.lvl - 1] || 0) <= 0) return false;
  arr[sp.lvl - 1] -= 1;
  return true;
}

/* ---------------- CHARACTER CREATION / PROGRESSION ---------------- */
let _uidSeq = 1;
function makeChar(name, race, align, cls, stats, goldOverride) {
  const id = 'c_' + Date.now().toString(36) + '_' + (_uidSeq++);
  const cd = classDef(cls);
  const vitMod = stats.vit >= 15 ? 2 : stats.vit >= 12 ? 1 : stats.vit <= 6 ? -1 : 0;
  const maxHp = Math.max(4, cd.hd + vitMod);
  const slots = computeMaxSpellSlots(cls, 1);
  const char = {
    id,
    name: name.toUpperCase().slice(0, 15),
    race, align, cls,
    level: 1,
    xp: 0,
    age: 18 * 52 + ri(0, 150), // stored in weeks, displayed in years
    gold: typeof goldOverride === 'number' ? goldOverride : ri(110, 190),
    stats: Object.assign({}, stats),
    hp: maxHp, maxHp,
    ac: 10,
    status: 'OK',   // OK | POISON | ASLEEP | PARALY | DEAD | ASHES
    inv: [],        // up to 8 items: { id, equipped, identified, cursed }
    mageSlots: slots.m.slice(),
    mageMax: slots.m.slice(),
    priestSlots: slots.p.slice(),
    priestMax: slots.p.slice(),
  };
  recomputeAC(char);
  return char;
}

function xpForNext(level) {
  // Classic-inspired but brisk enough for browser play
  return Math.floor(250 * Math.pow(1.85, level - 1));
}

function recomputeAC(c) {
  let ac = 10;
  for (const entry of (c.inv || [])) {
    if (!entry.equipped) continue;
    const d = itemDef(entry.id);
    if (d && typeof d.acMod === 'number') ac += d.acMod;
  }
  if (c.cls === 'NINJA') ac -= Math.min(6, Math.floor(c.level / 2) + 2);
  if (c.stats.agi >= 15) ac -= 1;
  c.ac = Math.max(-10, Math.min(10, ac));
  return c.ac;
}

function equippedWeapon(c) {
  for (const entry of (c.inv || [])) {
    if (!entry.equipped) continue;
    const d = itemDef(entry.id);
    if (d && d.slot === 'weapon') return d;
  }
  return null;
}

function toggleEquip(c, idx) {
  const entry = c.inv[idx];
  if (!entry) return { ok: false, reason: 'NO ITEM IN SLOT.' };
  const d = itemDef(entry.id);
  if (!d) return { ok: false, reason: 'UNKNOWN ITEM.' };
  if (d.slot === 'misc') return { ok: false, reason: d.name + ' CANNOT BE EQUIPPED (USE IN COMBAT/CAMP).' };
  if (!canUseItem(c, entry.id)) return { ok: false, reason: c.cls + ' CANNOT USE ' + d.name + '.' };
  if (entry.equipped) {
    if (entry.cursed) return { ok: false, reason: 'IT IS CURSED! VISIT BOLTAC\'S TO UNCURSE.' };
    entry.equipped = false;
    recomputeAC(c);
    return { ok: true, msg: c.name + ' UNEQUIPPED ' + d.name + '.' };
  }
  // Unequip existing item in same slot
  for (const other of c.inv) {
    if (other.equipped) {
      const od = itemDef(other.id);
      if (od && od.slot === d.slot) {
        if (other.cursed) return { ok: false, reason: 'CURSED ' + od.name + ' BLOCKS THAT SLOT!' };
        other.equipped = false;
      }
    }
  }
  entry.equipped = true;
  if (d.cursed) entry.cursed = true;
  recomputeAC(c);
  return { ok: true, msg: c.name + ' EQUIPPED ' + itemDisplayName(entry) + '.' };
}

function checkLevelUp(c) {
  let levelsGained = 0;
  const notes = [];
  while (c.xp >= xpForNext(c.level) && levelsGained < 10) {
    c.level += 1;
    levelsGained += 1;
    const cd = classDef(c.cls);
    const vitMod = c.stats.vit >= 15 ? 2 : c.stats.vit >= 12 ? 1 : 0;
    const hpGain = Math.max(1, ri(1, cd.hd) + vitMod);
    c.maxHp += hpGain;
    c.hp = Math.min(c.maxHp, c.hp + hpGain);
    // Stat bump on level up
    const statUp = [];
    for (const k of STAT_KEYS) {
      if (c.stats[k] < 18 && Math.random() < 0.35) {
        c.stats[k] += 1;
        statUp.push(k.toUpperCase() + '+1');
      }
    }
    const slots = computeMaxSpellSlots(c.cls, c.level);
    c.mageMax = slots.m.slice();
    c.priestMax = slots.p.slice();
    c.mageSlots = slots.m.slice();
    c.priestSlots = slots.p.slice();
    recomputeAC(c);
    notes.push(c.name + ' MADE LEVEL ' + c.level + '! (+' + hpGain + ' HP' + (statUp.length ? ', ' + statUp.join(' ') : '') + ')');
  }
  return notes;
}

/* Classic 6-Hero Starter Party inspired by the reference video */
function seedClassicParty() {
  const defs = [
    { name: 'SOPHIA', race: 'HUMAN',  align: 'GOOD',    cls: 'FIGHTER', stats: { str: 14, iq: 8,  pie: 6,  vit: 12, agi: 10, luk: 9  }, gear: ['long_sword', 'chain', 'small_shield'] },
    { name: 'HRUNDY', race: 'DWARF',  align: 'GOOD',    cls: 'FIGHTER', stats: { str: 14, iq: 7,  pie: 10, vit: 13, agi: 7,  luk: 6  }, gear: ['long_sword', 'chain', 'small_shield'] },
    { name: 'ERIC',   race: 'GNOME',  align: 'GOOD',    cls: 'BISHOP',  stats: { str: 10, iq: 12, pie: 13, vit: 9,  agi: 10, luk: 7  }, gear: ['mace', 'leather', 'small_shield'] },
    { name: 'BOBO',   race: 'HOBBIT', align: 'NEUTRAL', cls: 'THIEF',   stats: { str: 7,  iq: 7,  pie: 7,  vit: 9,  agi: 13, luk: 15 }, gear: ['short_sword', 'leather', 'small_shield', 'pot_latumofis'] },
    { name: 'PALOM',  race: 'ELF',    align: 'GOOD',    cls: 'MAGE',    stats: { str: 7,  iq: 14, pie: 10, vit: 7,  agi: 10, luk: 7  }, gear: ['staff', 'robes'] },
    { name: 'POROM',  race: 'ELF',    align: 'GOOD',    cls: 'PRIEST',  stats: { str: 7,  iq: 10, pie: 14, vit: 8,  agi: 9,  luk: 7  }, gear: ['mace', 'robes', 'pot_dios'] },
  ];
  G.roster = [];
  G.party = [];
  for (const d of defs) {
    const c = makeChar(d.name, d.race, d.align, d.cls, d.stats, 45);
    for (const gid of d.gear) {
      const def = itemDef(gid);
      c.inv.push({ id: gid, equipped: def.slot !== 'misc', identified: true, cursed: false });
    }
    recomputeAC(c);
    G.roster.push(c);
    G.party.push(c.id);
  }
}

/* ---------------- UTIL / AUDIO / SAVE ---------------- */
function mulberry32(a) {
  return function() {
    a |= 0; a = a + 0x6D2B79F5 | 0;
    let t = Math.imul(a ^ a >>> 15, 1 | a);
    t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t;
    return ((t ^ t >>> 14) >>> 0) / 4294967296;
  };
}
function ri(min, max) { return min + Math.floor(Math.random() * (max - min + 1)); }
function rollDice(n, sides) { let s = 0; for (let i = 0; i < n; i++) s += ri(1, sides); return s; }
function clamp(v, a, b) { return Math.max(a, Math.min(b, v)); }
function escapeHtml(s) {
  return String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}

const $ = id => document.getElementById(id);

let AC_AUDIO = null;
function audioCtx() {
  if (!AC_AUDIO) { try { AC_AUDIO = new (window.AudioContext || window.webkitAudioContext)(); } catch (e) { return null; } }
  return AC_AUDIO;
}
function beep(freq, dur, vol, type) {
  if (G.muted) return;
  const ctx = audioCtx(); if (!ctx) return;
  try {
    const o = ctx.createOscillator(), g = ctx.createGain();
    o.type = type || 'square'; o.frequency.value = freq;
    g.gain.value = vol || 0.025;
    o.connect(g); g.connect(ctx.destination);
    o.start();
    g.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + dur);
    o.stop(ctx.currentTime + dur);
  } catch (e) {}
}
function sfxStep() { beep(160, 0.04, 0.018, 'square'); }
function sfxBump() { beep(75, 0.11, 0.04, 'square'); }
function sfxHit()  { beep(110, 0.09, 0.04, 'sawtooth'); }
function sfxHeal() { beep(640, 0.14, 0.03, 'triangle'); }
function sfxBad()  { beep(80, 0.22, 0.045, 'sawtooth'); }

function saveGame() {
  try {
    const payload = {
      day: G.day, floor: G.floor,
      roster: G.roster, party: G.party,
      mazes: G.mazes, muted: G.muted,
      automap: G.automap, lightSteps: G.lightSteps,
      view: (G.view === 'maze' || G.view === 'camp') ? 'maze' : 'castle',
    };
    localStorage.setItem(SAVE_KEY, JSON.stringify(payload));
    return true;
  } catch (e) { return false; }
}
function loadGame() {
  try {
    const raw = localStorage.getItem(SAVE_KEY);
    return raw ? JSON.parse(raw) : null;
  } catch (e) { return null; }
}
function clearSave() { try { localStorage.removeItem(SAVE_KEY); } catch (e) {} }

function getParty() {
  return (G.party || []).map(id => G.roster.find(c => c.id === id)).filter(Boolean);
}
function aliveParty() {
  return getParty().filter(c => c.status !== 'DEAD' && c.status !== 'ASHES' && c.hp > 0);
}
function actionableParty() {
  return getParty().filter(c => c.status !== 'DEAD' && c.status !== 'ASHES' && c.status !== 'ASLEEP' && c.status !== 'PARALY' && c.hp > 0);
}
function partyWiped() {
  const p = getParty();
  return p.length > 0 && p.every(c => c.status === 'DEAD' || c.status === 'ASHES' || c.hp <= 0);
}
function partyGoldTotal() {
  return getParty().reduce((s, c) => s + (c.gold || 0), 0);
}

/* ---------------- MAZE GENERATOR (20x20, Doors, Secret Doors, Signs, Dark) ---------------- */
const MAZE_SIZE = 20;
const DIRS = [
  { dx: 0,  dy: 1,  side: 'n', opp: 's', name: 'NORTH', short: 'N' },
  { dx: 1,  dy: 0,  side: 'e', opp: 'w', name: 'EAST',  short: 'E' },
  { dx: 0,  dy: -1, side: 's', opp: 'n', name: 'SOUTH', short: 'S' },
  { dx: -1, dy: 0,  side: 'w', opp: 'e', name: 'WEST',  short: 'W' },
];
// Note: Classic Wizardry uses (x=E, y=N) where (0,0) is SW corner and N increases y!

function genMaze(floor) {
  const seed = floor * 9311 + 1981;
  const rand = mulberry32(seed);
  const W = MAZE_SIZE, H = MAZE_SIZE;
  const walls = [];
  const explored = [];
  for (let x = 0; x < W; x++) {
    walls[x] = []; explored[x] = [];
    for (let y = 0; y < H; y++) {
      walls[x][y] = { n: true, e: true, s: true, w: true };
      explored[x][y] = false;
    }
  }

  // Recursive backtracker carving from (0,0)
  const visited = Array.from({ length: W }, () => Array(H).fill(false));
  const stack = [[0, 0]];
  visited[0][0] = true;
  while (stack.length) {
    const [cx, cy] = stack[stack.length - 1];
    const opts = [];
    for (const d of DIRS) {
      const nx = cx + d.dx, ny = cy + d.dy;
      if (nx >= 0 && nx < W && ny >= 0 && ny < H && !visited[nx][ny]) opts.push([nx, ny, d]);
    }
    if (!opts.length) { stack.pop(); continue; }
    const [nx, ny, d] = opts[Math.floor(rand() * opts.length)];
    walls[cx][cy][d.side] = false;
    walls[nx][ny][d.opp] = false;
    visited[nx][ny] = true;
    stack.push([nx, ny]);
  }

  // Add loops and small 2x2 rooms so corridors feel dungeon-like
  const internal = [];
  for (let x = 0; x < W; x++) for (let y = 0; y < H; y++) {
    if (x > 0 && walls[x][y].w) internal.push([x, y, 'w', x - 1, y, 'e']);
    if (y > 0 && walls[x][y].s) internal.push([x, y, 's', x, y - 1, 'n']);
  }
  const loopCount = Math.floor(internal.length * 0.22);
  for (let i = 0; i < loopCount; i++) {
    if (!internal.length) break;
    const idx = Math.floor(rand() * internal.length);
    const [x, y, side, nx, ny, opp] = internal.splice(idx, 1)[0];
    walls[x][y][side] = false;
    walls[nx][ny][opp] = false;
  }

  // Place normal doors and secret doors on open passages (both sides recorded symmetrically!)
  const openEdges = [];
  for (let x = 1; x < W; x++) for (let y = 0; y < H; y++) {
    if (!walls[x][y].w && !(x === 1 && y === 0)) openEdges.push([x, y, 'w', x - 1, y, 'e']);
  }
  for (let x = 0; x < W; x++) for (let y = 1; y < H; y++) {
    if (!walls[x][y].s && !(x === 0 && y === 1)) openEdges.push([x, y, 's', x, y - 1, 'n']);
  }

  const doors = {}; // key "x,y,side" -> { type: 'door'|'secret', found: bool, open: bool, locked: bool }
  const addDoor = (x, y, side, nx, ny, opp, type, locked) => {
    const obj = { type, found: type === 'door', open: false, locked: !!locked };
    doors[x + ',' + y + ',' + side] = obj;
    doors[nx + ',' + ny + ',' + opp] = obj;
  };

  const doorCount = 14 + Math.floor(rand() * 6);
  for (let i = 0; i < doorCount && openEdges.length; i++) {
    const idx = Math.floor(rand() * openEdges.length);
    const [x, y, side, nx, ny, opp] = openEdges.splice(idx, 1)[0];
    addDoor(x, y, side, nx, ny, opp, 'door', rand() < 0.2);
  }
  const secretCount = 5 + Math.floor(rand() * 3);
  for (let i = 0; i < secretCount && openEdges.length; i++) {
    const idx = Math.floor(rand() * openEdges.length);
    const [x, y, side, nx, ny, opp] = openEdges.splice(idx, 1)[0];
    addDoor(x, y, side, nx, ny, opp, 'secret', false);
  }

  // Fixed encounter rooms (near doors, like Wizardry 1's famous room encounters!)
  const encounters = {};
  const encCount = 12;
  for (let i = 0; i < encCount; i++) {
    const ex = ri(1, W - 1), ey = ri(1, H - 1);
    const k = ex + ',' + ey;
    if (!encounters[k]) encounters[k] = rollEncounter(floor);
  }
  // Classic guaranteed first-floor encounter near start
  if (floor === 1) {
    encounters['2,0'] = [{ type: 'KOBOLD', count: 3 }];
    encounters['0,2'] = [{ type: 'SKELETON', count: 4 }];
  }

  // Dark tiles (on floor 1+, small pockets of darkness)
  const dark = {};
  const darkCount = 4 + floor * 2;
  for (let i = 0; i < darkCount; i++) {
    const dx = Math.floor(rand() * (W - 2)) + 2;
    const dy = Math.floor(rand() * (H - 2)) + 2;
    dark[dx + ',' + dy] = true;
  }

  // Inscriptions / wall signs
  const signs = {};
  signs['0,1'] = floor === 1
    ? 'A SIGN READS: "TREBOR SUX! — WERDNA"'
    : 'A CARVING READS: "TURN BACK, MORTALS. LEVEL ' + floor + ' CLAIMS THE WEAK."';

  const stairsUp = { x: 0, y: 0 };
  const stairsDown = { x: W - 1 - Math.floor(rand() * 3), y: H - 1 - Math.floor(rand() * 3) };
  explored[0][0] = true;

  return {
    seed, floor, size: W, walls, doors, explored, encounters, dark, signs,
    stairsUp, stairsDown,
    player: { x: 0, y: 0, dir: 0 }, // facing NORTH from (0E, 0N)
  };
}

function getMaze(floor) {
  if (!G.mazes[floor]) G.mazes[floor] = genMaze(floor);
  return G.mazes[floor];
}

function doorAt(maze, x, y, side) {
  return maze.doors[x + ',' + y + ',' + side] || null;
}

// Returns null (passable), 'wall', 'door', or 'secret' (hidden unless found/lit)
function cellEdge(maze, x, y, side, revealSecret) {
  const d = doorAt(maze, x, y, side);
  if (d) {
    if (d.open) return null;
    if (d.type === 'secret' && !d.found && !revealSecret) return 'wall';
    return d.type;
  }
  return maze.walls[x][y][side] ? 'wall' : null;
}

/* ---------------- MONSTERS & 4-COLOR APPLE II SPRITES ---------------- */
const MONSTERS = {
  BUBBLY_SLIME: { name: 'BUBBLY SLIME', plural: 'BUBBLY SLIMES', lvl: 1, hp: [2, 5],  ac: 10, dmg: [1, 3], xp: 55,  gold: 18, sprite: 'SLIME' },
  KOBOLD:       { name: 'KOBOLD',       plural: 'KOBOLDS',       lvl: 1, hp: [3, 6],  ac: 8,  dmg: [1, 4], xp: 85,  gold: 25, sprite: 'KOBOLD' },
  GIANT_RAT:    { name: 'GIANT RAT',    plural: 'GIANT RATS',    lvl: 1, hp: [2, 4],  ac: 9,  dmg: [1, 4], xp: 65,  gold: 15, sprite: 'GIANT_RAT', poison: 0.12 },
  ORC:          { name: 'ORC',          plural: 'ORCS',          lvl: 1, hp: [4, 9],  ac: 7,  dmg: [1, 6], xp: 115, gold: 35, sprite: 'ORC' },
  SKELETON:     { name: 'SKELETON',     plural: 'SKELETONS',     lvl: 1, hp: [4, 8],  ac: 7,  dmg: [1, 6], xp: 120, gold: 30, sprite: 'SKELETON', undead: true },
  ROGUE:        { name: 'ROGUE',        plural: 'ROGUES',        lvl: 2, hp: [6, 12], ac: 6,  dmg: [1, 8], xp: 155, gold: 55, sprite: 'ORC' },
  ZOMBIE:       { name: 'ZOMBIE',       plural: 'ZOMBIES',       lvl: 2, hp: [6, 12], ac: 8,  dmg: [1, 6], xp: 160, gold: 35, sprite: 'ZOMBIE', undead: true, paraly: 0.15 },
  CREEPING_CRUD:{ name: 'CREEPING CRUD',plural: 'CREEPING CRUDS',lvl: 2, hp: [8, 14], ac: 8,  dmg: [1, 6], xp: 175, gold: 40, sprite: 'SLIME', poison: 0.25 },
  GIANT_SPIDER: { name: 'GIANT SPIDER', plural: 'GIANT SPIDERS', lvl: 3, hp: [8, 16], ac: 6,  dmg: [2, 6], xp: 240, gold: 65, sprite: 'GIANT_SPIDER', poison: 0.30 },
  OGRE:         { name: 'OGRE',         plural: 'OGRES',         lvl: 3, hp: [14,24], ac: 5,  dmg: [2, 8], xp: 340, gold: 95, sprite: 'OGRE' },
  GARGOYLE:     { name: 'GARGOYLE',     plural: 'GARGOYLES',     lvl: 4, hp: [14,26], ac: 3,  dmg: [2, 8], xp: 420, gold: 120,sprite: 'GARGOYLE' },
  WRAITH:       { name: 'WRAITH',       plural: 'WRAITHS',       lvl: 4, hp: [15,25], ac: 4,  dmg: [2, 6], xp: 500, gold: 140,sprite: 'WRAITH', undead: true, paraly: 0.25 },
  LICH:         { name: 'HIGH WIZARD',  plural: 'HIGH WIZARDS',  lvl: 6, hp: [24,38], ac: 2,  dmg: [3, 8], xp: 850, gold: 260,sprite: 'LICH' },
  DRAGON:       { name: 'FIRE DRAGON',  plural: 'FIRE DRAGONS',  lvl: 8, hp: [45,70], ac: 0,  dmg: [4, 10],xp: 1800,gold: 600,sprite: 'DRAGON' },
};

const FLOOR_TABLES = {
  1: ['BUBBLY_SLIME', 'KOBOLD', 'GIANT_RAT', 'ORC', 'SKELETON'],
  2: ['ORC', 'SKELETON', 'ROGUE', 'ZOMBIE', 'CREEPING_CRUD'],
  3: ['ZOMBIE', 'GIANT_SPIDER', 'OGRE', 'GARGOYLE'],
  4: ['OGRE', 'GARGOYLE', 'WRAITH', 'LICH', 'DRAGON'],
};

function rollEncounter(floor) {
  const tbl = FLOOR_TABLES[clamp(floor, 1, 4)];
  const nGroups = 1 + (Math.random() < 0.45 ? 1 : 0) + (Math.random() < 0.15 ? 1 : 0);
  const groups = [];
  const used = new Set();
  for (let i = 0; i < nGroups; i++) {
    let type = tbl[Math.floor(Math.random() * tbl.length)];
    if (used.has(type)) type = tbl[(tbl.indexOf(type) + 1) % tbl.length];
    used.add(type);
    const maxCnt = Math.min(6, 2 + Math.floor(floor * 0.8) + (type === 'SKELETON' || type === 'KOBOLD' ? 2 : 0));
    const count = ri(1, maxCnt);
    groups.push({ type, count });
  }
  return groups;
}

function groupLabel(type, count) {
  const m = MONSTERS[type];
  if (!m) return count + ' ' + type;
  return count + ' ' + (count === 1 ? m.name : m.plural);
}

/* 4-color Apple II HGR pixel sprites: W=white, C=cyan, M=magenta, O=orange */
const SPRITES = {
  SKELETON: [
    '......WWWW......',
    '.....WCCCCW.....',
    '....WW.WW.WW....',
    '....WWWWWWWW....',
    '.....WW..WW.....',
    '......WWWW......',
    '...CCWWWWWWCC...',
    '..C..W.WW.W..C..',
    '.C...WWWWWW...C.',
    'C....W.WW.W....C',
    '.....WWWWWW.....',
    '......W..W......',
    '.....W....W.....',
    '....W......W....',
    '...WW......WW...',
    '................',
  ],
  KOBOLD: [
    '.....M....M.....',
    '....MMWWWWMM....',
    '....WCMWWMCW....',
    '....WWWWWWWW....',
    '.....WMMMMW.....',
    '...CCWWWWWWCC...',
    '..C.WWWWWWWW.C..',
    '.W..WCMMMMCW..W.',
    '.W..WWWWWWWW..W.',
    '....WWWWWWWW....',
    '....WW....WW....',
    '...WW......WW...',
    '...MM......MM...',
    '................',
    '................',
    '................',
  ],
  GIANT_RAT: [
    '................',
    '....MM....MM....',
    '...MWWW..WWWM...',
    '...WWWWWWWWWW...',
    '..WWCWWWWWWCWW..',
    '..WWWWWWWWWWWW..',
    '.WWWWMMMMMMWWWW.',
    '..WWWWWWWWWWWW..',
    '...CCCCCCCCCC...',
    '..CCWWWWWWWWCC..',
    '.CC.WWWWWWWW.CC.',
    '....WW....WW..M.',
    '...WW......WW.M.',
    '.............MM.',
    '................',
    '................',
  ],
  ORC: [
    '....CCCCCCCC....',
    '...CCWWWWWWCC...',
    '...CWMWWWMWCC...',
    '...CWWWWWWWWC...',
    '....W.W..W.W....',
    '..MMCCCCCCCCMM..',
    '.M.MWWWWWWWWM.M.',
    'W..MWWCCCCWWM..W',
    'W..MWWWWWWWWM..W',
    'W...MMMMMMMM...W',
    '....CC....CC....',
    '...CC......CC...',
    '...WW......WW...',
    '................',
    '................',
    '................',
  ],
  ZOMBIE: [
    '.....CCCCCC.....',
    '....CWWWWWWC....',
    '....CWMWWMWC....',
    '....CWWWWWWC....',
    '.....CCMMCC.....',
    '..CCCWWWWWWCCC..',
    '.C..WWWWWWWW..C.',
    'C...WWMCCMWW...C',
    '....WWWWWWWW....',
    '.....CCCCCC.....',
    '....CC....CC....',
    '....WW....WW....',
    '...WW......WW...',
    '................',
    '................',
    '................',
  ],
  GIANT_SPIDER: [
    '................',
    '.M............M.',
    '..M...WWWW...M..',
    '...M.WCCCCW.M...',
    '.M..MWMMMMWM..M.',
    '..MMWWWWWWWWMM..',
    '...MWWCCCCWWM...',
    '.MM.WWWWWWWW.MM.',
    'M...WCMMMMCW...M',
    '....M.WWWW.M....',
    '...M..M..M..M...',
    '..M..M....M..M..',
    '.M..M......M..M.',
    '................',
    '................',
    '................',
  ],
  SLIME: [
    '................',
    '................',
    '......CCCC......',
    '....CCWWWWCC....',
    '...CWWWWWWWWC...',
    '..CWWMMWWMMWWC..',
    '..CWWWWWWWWWWC..',
    '.CCWWWWWWWWWWCC.',
    '.CWWCCCCCCCCWWC.',
    '.CWWWWWWWWWWWWC.',
    '.CCWWWWWWWWWWCC.',
    '..CCCCCCCCCCCC..',
    '...MM.CCCC.MM...',
    '................',
    '................',
    '................',
  ],
  WRAITH: [
    '......MMMM......',
    '.....MWWWWM.....',
    '....MWCWWCWM....',
    '....MWWWWWWM....',
    '.....MMMMMM.....',
    '...MMCCCCCCMM...',
    '..M.CWWWWWWC.M..',
    '.M..CWWWWWWC..M.',
    '.M..CCMMMMCC..M.',
    '....CWWWWWWC....',
    '....CC.CC.CC....',
    '...C...CC...C...',
    '.......MM.......',
    '................',
    '................',
    '................',
  ],
  OGRE: [
    '....MMMMMMMM....',
    '...MMWWWWWWMM...',
    '...MWCWWWWCWM...',
    '...MWWWWWWWWM...',
    '....W.WWWW.W....',
    '.CCCCMMMMMMCCCC.',
    'C..CMWWWWWWMC..C',
    'C..CMWWWWWWMC..C',
    'W..CMWCCCCWMC..W',
    'W...MMMMMMMM...W',
    '....MM....MM....',
    '...MM......MM...',
    '...CC......CC...',
    '................',
    '................',
    '................',
  ],
  GARGOYLE: [
    '.M...M....M...M.',
    'MM..MMWWWWMM..MM',
    'MWM.WCMWWMCW.MWM',
    'MWWMWWWWWWWWMWWM',
    '.MWWWWWWWWWWWWM.',
    '..MWWCCCCCCWWM..',
    '..MWWWWWWWWWWM..',
    '...MWWMMMMWWM...',
    '....CCCCCCCC....',
    '....CC....CC....',
    '...WW......WW...',
    '..WW........WW..',
    '................',
    '................',
    '................',
    '................',
  ],
  LICH: [
    '.....MMMMMM.....',
    '....MMWWWWMM....',
    '....MWCWWCWM....',
    '.....WWWWWW.....',
    '......W..W......',
    '..MMMMCCCCMMMM..',
    '.M..MCWWWWCM..M.',
    'C...MCWMMWCM...C',
    'C...MCWWWWCM...C',
    '....MMCCCCMM....',
    '....MMMMMMMM....',
    '...MM.WWWW.MM...',
    '..MM........MM..',
    '................',
    '................',
    '................',
  ],
  DRAGON: [
    '..........MM....',
    '.........MWWM...',
    '....M...MWCWM...',
    '...MMM.MWWWWWM..',
    '..MWWMMWWWWWWM..',
    '.MWWWWWWWWWWM...',
    'MWWWCCCCCCWW....',
    'MWWCCCCCCCCW....',
    '.MMWWWWWWWWWM...',
    '...MWWWWWWWWM...',
    '....MM....MM....',
    '...WW......WW...',
    '................',
    '................',
    '................',
    '................',
  ],
  CHEST: [
    '................',
    '................',
    '...WWWWWWWWWW...',
    '..WMMMMMMMMMMW..',
    '.WMMCCCCCCCCMMW.',
    '.WWWWWWWWWWWWWW.',
    '.WMMMMWWWWMMMMW.',
    '.WMMMWCCCCWMMMW.',
    '.WMMMMWWWWMMMMW.',
    '.WMMMMMMMMMMMMW.',
    '.WMMCCCCCCCCMMW.',
    '.WMMMMMMMMMMMMW.',
    '..WWWWWWWWWWWW..',
    '................',
    '................',
    '................',
  ],
};

/* Single-color Apple IIe P31 Green-Phosphor CRT luminance shades */
const CRT_BG = '#020a04';
const CRT_FG = '#39ff6a';
const CRT_HI = '#b4ffc6';
const CRT_MID = '#28b84c';
const CRT_DIM = '#17732e';
const HGR_PAL = { W: '#b4ffc6', C: '#39ff6a', M: '#1fa340', O: '#74ff98' };

function drawSpriteTo(ctx, key, x, y, w, h) {
  const rows = SPRITES[key] || SPRITES.SKELETON;
  const cols = rows[0].length;
  const pw = w / cols, ph = h / rows.length;
  for (let r = 0; r < rows.length; r++) {
    for (let c = 0; c < cols; c++) {
      const ch = rows[r][c];
      const col = HGR_PAL[ch];
      if (col) {
        ctx.fillStyle = col;
        ctx.fillRect(Math.floor(x + c * pw), Math.floor(y + r * ph), Math.ceil(pw), Math.ceil(ph));
      }
    }
  }
}

/* ---------------- PURE APPLE II MONOCHROME WIREFRAME RENDERER ---------------- */
const VIEW = { ctx: null, w: 600, h: 340 };
const VIEW_FX = 0.46;
const VIEW_FY = 0.44;
const WALL_CEIL = -0.58, WALL_FLOOR = 0.58;
const VIEW_DEPTH = 4;

function initView() {
  const c = $('view');
  if (!c) return;
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  const rect = c.getBoundingClientRect();
  const cssW = Math.max(240, Math.round(rect.width) || 600);
  const cssH = Math.max(160, Math.round(rect.height) || 340);
  c.width = Math.round(cssW * dpr);
  c.height = Math.round(cssH * dpr);
  const ctx = c.getContext('2d');
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  VIEW.ctx = ctx; VIEW.w = cssW; VIEW.h = cssH;
}

function vproj(x, y, z) {
  const fx = VIEW.w * VIEW_FX, fy = VIEW.h * VIEW_FY;
  return [VIEW.w / 2 + (x * fx) / z, VIEW.h / 2 + (y * fy) / z];
}

function vline(ctx, a, b) {
  ctx.beginPath(); ctx.moveTo(a[0], a[1]); ctx.lineTo(b[0], b[1]); ctx.stroke();
}

function drawWireQuad(ctx, pts, fillBlack, strokeCol, lw) {
  ctx.beginPath();
  ctx.moveTo(pts[0][0], pts[0][1]);
  for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i][0], pts[i][1]);
  ctx.closePath();
  if (fillBlack) { ctx.fillStyle = CRT_BG; ctx.fill(); }
  ctx.strokeStyle = strokeCol || CRT_FG;
  ctx.lineWidth = lw || 1.6;
  ctx.stroke();
}

function drawDoorRect(ctx, z, lw, isSecret) {
  // Classic Wizardry nested phosphor rectangle doorway
  const dw = 0.52, dh = (WALL_FLOOR - WALL_CEIL) * 0.78;
  const yTop = WALL_FLOOR - dh;
  const col = isSecret ? CRT_HI : CRT_FG;
  drawWireQuad(ctx, [
    vproj(-dw / 2, yTop, z), vproj(dw / 2, yTop, z),
    vproj(dw / 2, WALL_FLOOR, z), vproj(-dw / 2, WALL_FLOOR, z),
  ], true, col, lw);
  const iw = dw * 0.72, iyTop = yTop + dh * 0.12, iyBot = WALL_FLOOR - dh * 0.08;
  drawWireQuad(ctx, [
    vproj(-iw / 2, iyTop, z), vproj(iw / 2, iyTop, z),
    vproj(iw / 2, iyBot, z), vproj(-iw / 2, iyBot, z),
  ], false, col, Math.max(1, lw * 0.75));
}

function drawSideDoor(ctx, xSide, zNear, zFar, lw, isSecret) {
  const z1 = zNear + (zFar - zNear) * 0.22;
  const z2 = zNear + (zFar - zNear) * 0.78;
  const yTop = WALL_FLOOR - (WALL_FLOOR - WALL_CEIL) * 0.76;
  drawWireQuad(ctx, [
    vproj(xSide, yTop, z1), vproj(xSide, yTop, z2),
    vproj(xSide, WALL_FLOOR, z2), vproj(xSide, WALL_FLOOR, z1),
  ], false, isSecret ? CRT_HI : CRT_FG, Math.max(1, lw * 0.85));
}

function drawWireframe(maze) {
  const ctx = VIEW.ctx;
  if (!ctx) return;
  const w = VIEW.w, h = VIEW.h;
  ctx.save();
  ctx.shadowBlur = 0;
  ctx.fillStyle = CRT_BG;
  ctx.fillRect(0, 0, w, h);
  if (!maze) { ctx.restore(); return; }

  const p = maze.player;
  const curKey = p.x + ',' + p.y;
  if (maze.dark && maze.dark[curKey] && G.lightSteps <= 0) {
    ctx.fillStyle = CRT_MID;
    ctx.font = 'bold 14px ui-monospace, Menlo, monospace';
    ctx.textAlign = 'center';
    ctx.fillText('IT IS PITCH DARK!', w / 2, h / 2 - 4);
    ctx.font = '11px ui-monospace, Menlo, monospace';
    ctx.fillText('(CAST MILWA FOR LIGHT)', w / 2, h / 2 + 16);
    ctx.restore();
    return;
  }

  ctx.shadowColor = 'rgba(57, 255, 106, 0.45)';
  ctx.shadowBlur = 4;

  const dir = p.dir;
  const dF = DIRS[dir];
  const dL = DIRS[(dir + 3) % 4];
  const dR = DIRS[(dir + 1) % 4];
  const revealSecret = G.lightSteps > 0;
  const maxDepth = G.lightSteps > 0 ? VIEW_DEPTH : 3;

  // Determine how far down the corridor we can see before hitting a blocking wall/door
  const slices = [];
  for (let i = 0; i <= maxDepth; i++) {
    const cx = p.x + dF.dx * i, cy = p.y + dF.dy * i;
    if (cx < 0 || cy < 0 || cx >= maze.size || cy >= maze.size) break;
    const wL = cellEdge(maze, cx, cy, dL.side, revealSecret);
    const wR = cellEdge(maze, cx, cy, dR.side, revealSecret);
    const wA = cellEdge(maze, cx, cy, dF.side, revealSecret);
    // Check adjacent left/right cells' forward walls for classic side-passage framing
    let adjLA = null, adjRA = null;
    if (!wL) {
      const lx = cx + dL.dx, ly = cy + dL.dy;
      if (lx >= 0 && ly >= 0 && lx < maze.size && ly < maze.size) {
        adjLA = cellEdge(maze, lx, ly, dF.side, revealSecret);
      } else adjLA = 'wall';
    }
    if (!wR) {
      const rx = cx + dR.dx, ry = cy + dR.dy;
      if (rx >= 0 && ry >= 0 && rx < maze.size && ry < maze.size) {
        adjRA = cellEdge(maze, rx, ry, dF.side, revealSecret);
      } else adjRA = 'wall';
    }
    slices.push({ i, cx, cy, wL, wR, wA, adjLA, adjRA });
    if (wA) break;
  }

  // Painter's algorithm: draw farthest slice to nearest slice so nearer solid black faces occlude cleanly
  for (let sIdx = slices.length - 1; sIdx >= 0; sIdx--) {
    const s = slices[sIdx];
    const i = s.i;
    const zNear = i === 0 ? 0.30 : i;
    const zFar = i + 1;
    const lw = i === 0 ? 2.0 : i === 1 ? 1.6 : 1.25;
    const stroke = i === 0 ? CRT_HI : i === 1 ? CRT_FG : CRT_MID;

    // Blocking wall or door at the far end of this slice
    if (s.wA) {
      drawWireQuad(ctx, [
        vproj(-0.5, WALL_CEIL, zFar), vproj(0.5, WALL_CEIL, zFar),
        vproj(0.5, WALL_FLOOR, zFar), vproj(-0.5, WALL_FLOOR, zFar),
      ], true, stroke, lw);
      if (s.wA === 'door' || s.wA === 'secret') {
        drawDoorRect(ctx, zFar, lw, s.wA === 'secret');
      }
    }

    // Left side wall or open passage
    if (s.wL) {
      drawWireQuad(ctx, [
        vproj(-0.5, WALL_CEIL, zNear), vproj(-0.5, WALL_CEIL, zFar),
        vproj(-0.5, WALL_FLOOR, zFar), vproj(-0.5, WALL_FLOOR, zNear),
      ], true, stroke, lw);
      if (s.wL === 'door' || s.wL === 'secret') {
        drawSideDoor(ctx, -0.5, zNear, zFar, lw, s.wL === 'secret');
      }
    } else {
      // Open passage on left: draw horizontal floor/ceiling ticks into the side hallway
      ctx.strokeStyle = stroke; ctx.lineWidth = lw;
      if (s.adjLA) {
        drawWireQuad(ctx, [
          vproj(-1.5, WALL_CEIL, zFar), vproj(-0.5, WALL_CEIL, zFar),
          vproj(-0.5, WALL_FLOOR, zFar), vproj(-1.5, WALL_FLOOR, zFar),
        ], true, stroke, lw * 0.9);
      } else {
        vline(ctx, vproj(-0.5, WALL_CEIL, zFar), vproj(-1.5, WALL_CEIL, zFar));
        vline(ctx, vproj(-0.5, WALL_FLOOR, zFar), vproj(-1.5, WALL_FLOOR, zFar));
      }
      vline(ctx, vproj(-0.5, WALL_CEIL, zFar), vproj(-0.5, WALL_FLOOR, zFar));
      vline(ctx, vproj(-0.5, WALL_CEIL, zNear), vproj(-0.5, WALL_FLOOR, zNear));
    }

    // Right side wall or open passage
    if (s.wR) {
      drawWireQuad(ctx, [
        vproj(0.5, WALL_CEIL, zNear), vproj(0.5, WALL_CEIL, zFar),
        vproj(0.5, WALL_FLOOR, zFar), vproj(0.5, WALL_FLOOR, zNear),
      ], true, stroke, lw);
      if (s.wR === 'door' || s.wR === 'secret') {
        drawSideDoor(ctx, 0.5, zNear, zFar, lw, s.wR === 'secret');
      }
    } else {
      ctx.strokeStyle = stroke; ctx.lineWidth = lw;
      if (s.adjRA) {
        drawWireQuad(ctx, [
          vproj(0.5, WALL_CEIL, zFar), vproj(1.5, WALL_CEIL, zFar),
          vproj(1.5, WALL_FLOOR, zFar), vproj(0.5, WALL_FLOOR, zFar),
        ], true, stroke, lw * 0.9);
      } else {
        vline(ctx, vproj(0.5, WALL_CEIL, zFar), vproj(1.5, WALL_CEIL, zFar));
        vline(ctx, vproj(0.5, WALL_FLOOR, zFar), vproj(1.5, WALL_FLOOR, zFar));
      }
      vline(ctx, vproj(0.5, WALL_CEIL, zFar), vproj(0.5, WALL_FLOOR, zFar));
      vline(ctx, vproj(0.5, WALL_CEIL, zNear), vproj(0.5, WALL_FLOOR, zNear));
    }

    // Stairs (classic white wireframe steps in floor or ceiling)
    const isUp = maze.stairsUp && s.cx === maze.stairsUp.x && s.cy === maze.stairsUp.y;
    const isDown = maze.stairsDown && s.cx === maze.stairsDown.x && s.cy === maze.stairsDown.y;
    if (isUp || isDown) {
      ctx.strokeStyle = CRT_FG;
      ctx.lineWidth = Math.max(1.1, lw * 0.85);
      const yBase = isUp ? WALL_CEIL + 0.04 : WALL_FLOOR - 0.04;
      for (let st = 0; st < 4; st++) {
        const z = zNear + (st + 1) * ((zFar - zNear) / 5);
        const inset = 0.28 - st * 0.03;
        vline(ctx, vproj(-inset, yBase, z), vproj(inset, yBase, z));
      }
      if (i <= 2) {
        const lbl = vproj(0, isUp ? WALL_CEIL + 0.30 : WALL_FLOOR - 0.24, zNear + (zFar - zNear) * 0.5);
        ctx.fillStyle = CRT_HI;
        ctx.font = 'bold 11px ui-monospace, Menlo, monospace';
        ctx.textAlign = 'center';
        ctx.fillText(isUp ? 'STAIRS UP' : 'STAIRS DOWN', lbl[0], lbl[1]);
      }
    }
  }
  ctx.restore();
}

/* ---------------- GRID CARTOGRAPHER-STYLE 2D AUTOMAP (GREEN CRT) ---------------- */
function drawAutomap() {
  const c = $('automap-canvas');
  if (!c) return;
  const maze = getMaze(G.floor);
  const rect = c.getBoundingClientRect();
  const cssW = Math.max(180, Math.round(rect.width) || 260);
  const cssH = Math.max(180, Math.round(rect.height) || 260);
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  c.width = Math.round(cssW * dpr);
  c.height = Math.round(cssH * dpr);
  const ctx = c.getContext('2d');
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

  ctx.fillStyle = CRT_BG;
  ctx.fillRect(0, 0, cssW, cssH);

  const n = maze.size;
  const pad = 16;
  const cell = Math.floor(Math.min((cssW - pad * 2) / n, (cssH - pad * 2) / n));
  const ox = Math.floor((cssW - cell * n) / 2);
  const oy = Math.floor((cssH - cell * n) / 2);

  // Subtle green CRT grid lines
  ctx.strokeStyle = '#092410';
  ctx.lineWidth = 1;
  for (let i = 0; i <= n; i++) {
    ctx.beginPath(); ctx.moveTo(ox + i * cell, oy); ctx.lineTo(ox + i * cell, oy + n * cell); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(ox, oy + i * cell); ctx.lineTo(ox + n * cell, oy + i * cell); ctx.stroke();
  }

  for (let x = 0; x < n; x++) {
    for (let y = 0; y < n; y++) {
      if (!maze.explored[x][y]) continue;
      // Flip Y so North (higher y) is UP!
      const px = ox + x * cell;
      const py = oy + (n - 1 - y) * cell;
      const isDark = maze.dark && maze.dark[x + ',' + y];
      ctx.fillStyle = isDark ? '#061a0b' : '#0d3618';
      ctx.fillRect(px + 1, py + 1, cell - 2, cell - 2);

      // Walls & Doors
      const drawEdge = (side, x1, y1, x2, y2) => {
        const edge = cellEdge(maze, x, y, side, false);
        const dr = doorAt(maze, x, y, side);
        if (dr && (dr.found || dr.open)) {
          ctx.strokeStyle = dr.type === 'secret' ? CRT_HI : CRT_FG;
          ctx.lineWidth = 2;
          ctx.beginPath(); ctx.moveTo(x1, y1); ctx.lineTo(x2, y2); ctx.stroke();
          ctx.fillStyle = dr.open ? CRT_MID : CRT_HI;
          ctx.fillRect((x1 + x2) / 2 - 2, (y1 + y2) / 2 - 2, 4, 4);
        } else if (edge === 'wall') {
          ctx.strokeStyle = CRT_FG;
          ctx.lineWidth = 2;
          ctx.beginPath(); ctx.moveTo(x1, y1); ctx.lineTo(x2, y2); ctx.stroke();
        }
      };
      drawEdge('n', px, py, px + cell, py);
      drawEdge('s', px, py + cell, px + cell, py + cell);
      drawEdge('w', px, py, px, py + cell);
      drawEdge('e', px + cell, py, px + cell, py + cell);

      if (maze.stairsUp.x === x && maze.stairsUp.y === y) {
        ctx.fillStyle = CRT_HI; ctx.font = 'bold 9px monospace'; ctx.textAlign = 'center';
        ctx.fillText('U', px + cell / 2, py + cell / 2 + 3);
      } else if (maze.stairsDown.x === x && maze.stairsDown.y === y) {
        ctx.fillStyle = CRT_HI; ctx.font = 'bold 9px monospace'; ctx.textAlign = 'center';
        ctx.fillText('D', px + cell / 2, py + cell / 2 + 3);
      }
    }
  }

  // Player directional arrow
  const p = maze.player;
  const cx = ox + p.x * cell + cell / 2;
  const cy = oy + (n - 1 - p.y) * cell + cell / 2;
  const ang = [ -Math.PI / 2, 0, Math.PI / 2, Math.PI ][p.dir];
  const r = Math.max(3, cell * 0.34);
  ctx.fillStyle = CRT_HI;
  ctx.beginPath();
  ctx.moveTo(cx + Math.cos(ang) * r, cy + Math.sin(ang) * r);
  ctx.lineTo(cx + Math.cos(ang + 2.4) * r, cy + Math.sin(ang + 2.4) * r);
  ctx.lineTo(cx + Math.cos(ang - 2.4) * r, cy + Math.sin(ang - 2.4) * r);
  ctx.closePath();
  ctx.fill();

  const hdrTitle = $('automap-title');
  const hdrCoords = $('automap-coords');
  if (hdrTitle) hdrTitle.textContent = 'LEVEL ' + G.floor + ' (' + DIRS[p.dir].short + ')';
  if (hdrCoords) hdrCoords.textContent = p.x + 'E, ' + p.y + 'N';
}

function drawPortrait(spriteKey) {
  const c = $('portrait');
  if (!c) return;
  const ctx = c.getContext('2d');
  ctx.fillStyle = CRT_BG;
  ctx.fillRect(0, 0, c.width, c.height);
  if (spriteKey) drawSpriteTo(ctx, spriteKey, 12, 4, 72, 68);
}

function watchViewSize() {
  const wrap = $('viewport-wrap');
  if (!wrap || typeof ResizeObserver === 'undefined') return;
  let pending = null;
  const ro = new ResizeObserver(() => {
    if (pending) return;
    pending = setTimeout(() => {
      pending = null;
      if (G.view === 'maze') { initView(); drawWireframe(getMaze(G.floor)); if (G.automap) drawAutomap(); }
    }, 60);
  });
  ro.observe(wrap);
}
