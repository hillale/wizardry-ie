
'use strict';
/* =========================================================================
   WIZARDRY - a tribute recreation
   Sections: STATE / UTIL / AUDIO / MAZE GEN / RENDER / UI / VIEWS / INPUT
   ========================================================================= */

/* ---------------- STATE ---------------- */
const SAVE_KEY = 'wizardry_ie_save_v1';
const G = {};

function defaultState() {
  return {
    view: 'title',           // title | town | chargen | inn | boltacs | temple | maze | combat | dead-party
    day: 1,
    gold: 0,
    floor: 1,
    party: [],               // characters
    maze: null,              // current floor maze state
    combat: null,
    chargen: null,           // temp chargen progress
    muted: false,
    automap: false,
    helpOpen: false,
    log: [],
  };
}

function freshChar(name, race, align, cls, attrs, level) {
  return {
    name, race, align, cls, level: level || 1,
    xp: 0, age: 18 + Math.floor(Math.random() * 30),
    stats: attrs,             // {str,iq,pie,vit,agi,luk,con}
    hp: 0, maxHp: 0,
    sp: 0, maxSp: 0,          // spell points
    ac: 9,
    status: 'OK',             // OK ASLEEP DEAD ASHES PARALYZED POISONED
    weapon: null, armor: null, shield: null, misc: [], // misc = consumables/rings
    spellsKnown: [],
  };
}

function totalStats(a) { return a.str + a.iq + a.pie + a.vit + a.agi + a.luk + a.con; }

function xpForNext(level) { return 40 + (level - 1) * 40; }

function maxHpFor(c) {
  const hd = c.level * (c.cls === 'FIGHTER' || c.cls === 'LORD' || c.cls === 'SAMURAI' ? 10 : (c.cls === 'PRIEST' || c.cls === 'THIEF' || c.cls === 'NINJA') ? 8 : 6);
  const vitBonus = Math.floor(c.stats.vit / 3);
  return Math.max(4, Math.floor(hd / 2) + vitBonus + c.level * 2);
}

function spellSlotsPerLevel(cls) {
  if (cls === 'MAGE') return 2;
  if (cls === 'PRIEST') return 2;
  if (cls === 'BISHOP') return 1;
  if (cls === 'LORD' || cls === 'SAMURAI') return c => c.level >= 3 ? 1 : 0;
  return 0;
}

/* ---------------- UTIL ---------------- */
function mulberry32(a) {
  return function() {
    a |= 0; a = a + 0x6D2B79F5 | 0;
    let t = Math.imul(a ^ a >>> 15, 1 | a);
    t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t;
    return ((t ^ t >>> 14) >>> 0) / 4294967296;
  };
}
function rng() { return Math.random(); }
function ri(min, max) { return min + Math.floor(Math.random() * (max - min + 1)); }
function roll3d6() { return ri(1,6) + ri(1,6) + ri(1,6); }
function rollDice(n, sides) { let s = 0; for (let i = 0; i < n; i++) s += ri(1, sides); return s; }
function clamp(v, a, b) { return Math.max(a, Math.min(b, v)); }
/* Append a line to the transcript. The log is trimmed by both count and
   rendered height so a long play session cannot bloat the DOM. */
function msg(t, cls) {
  G.log = G.log || [];
  G.log.push({ t: t, cls: cls || '' });
  if (G.log.length > 80) G.log.shift();
  renderMessages();
}
function clearMsgs() { G.log = []; renderMessages(); }

function saveGame() {
  try {
    const s = JSON.parse(JSON.stringify({
      view: G.view === 'combat' ? 'maze' : G.view,
      day: G.day, gold: G.gold, floor: G.floor,
      party: G.party, maze: G.maze, muted: G.muted,
    }));
    localStorage.setItem(SAVE_KEY, JSON.stringify(s));
    return true;
  } catch (e) { return false; }
}
function loadGame() {
  try {
    const raw = localStorage.getItem(SAVE_KEY);
    if (!raw) return null;
    return JSON.parse(raw);
  } catch (e) { return null; }
}
function clearSave() { try { localStorage.removeItem(SAVE_KEY); } catch (e) {} }
function fmtMoney(n) { return n + ' GP'; }
function dieStr(n, sides) { return n + 'd' + sides; }

/* ---------------- AUDIO ---------------- */
let AC = null;
function audioCtx() {
  if (!AC) { try { AC = new (window.AudioContext || window.webkitAudioContext)(); } catch (e) { return null; } }
  return AC;
}
function beep(freq, dur, vol, type) {
  if (G.muted) return;
  const ctx = audioCtx(); if (!ctx) return;
  try {
    const o = ctx.createOscillator(), g = ctx.createGain();
    o.type = type || 'square'; o.frequency.value = freq;
    g.gain.value = vol || 0.03;
    o.connect(g); g.connect(ctx.destination);
    o.start();
    g.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + dur);
    o.stop(ctx.currentTime + dur);
  } catch (e) {}
}
function sfxStep() { beep(180, 0.06, 0.02, 'triangle'); }
function sfxHit() { beep(90, 0.12, 0.05, 'sawtooth'); }
function sfxHeal() { beep(660, 0.18, 0.04, 'sine'); }
function sfxBad() { beep(70, 0.25, 0.05, 'sawtooth'); }

/* ---------------- DOM HELPERS ---------------- */
const $ = id => document.getElementById(id);
const rosterEl = () => $('roster');
const statusEl = () => $('status-line');
const msgsEl = () => $('messages');
const promptEl = () => $('prompt-text');
const promptSubEl = () => $('prompt-sub');
const keystripEl = () => $('keystrip');
const overlayEl = () => $('overlay');

function setPrompt(t, sub) {
  promptEl().textContent = t || '';
  promptSubEl().textContent = sub || '';
}

function renderMessages() {
  const el = msgsEl();
  if (!el) return;
  // Respect a reader who has scrolled up to re-read the log.
  const atBottom = el.scrollHeight - el.scrollTop - el.clientHeight < 24;
  el.innerHTML = (G.log || []).map(m =>
    '<div class="msg ' + (m.cls || '') + '">' + escapeHtml(m.t) + '</div>').join('');
  if (atBottom) el.scrollTop = el.scrollHeight;
  updateLogAffordance();
}

/* Show the "older messages above" cue only when there is history off-screen. */
function updateLogAffordance() {
  const el = msgsEl();
  const wrap = document.getElementById('msg-wrap');
  if (!el || !wrap) return;
  const above = el.scrollTop > 4;
  wrap.classList.toggle('scrolled-up', above);
}

function escapeHtml(s) {
  return String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}

function renderStatus() {
  statusEl().textContent = 'DAY ' + G.day + '  |  FLOOR ' + G.floor + '  |  GOLD ' + fmtMoney(G.gold) + (G.muted ? '  |  MUTED' : '');
}
function renderRoster() {
  rosterEl().innerHTML = (G.party || []).map((c, i) => {
    const cls = c.status === 'OK' ? 'status-ok' : c.status === 'ASLEEP' ? 'status-asleep' : c.status === 'DEAD' || c.status === 'ASHES' ? 'status-dead' : c.status === 'PARALYZED' ? 'status-paralyzed' : c.status === 'POISONED' ? 'status-poisoned' : 'status-ok';
    return '<div class="row"><span class="name">' + escapeHtml(c.name) + '</span><span>' + escapeHtml(c.cls) + '</span><span>AC ' + c.ac + '</span><span>HP ' + c.hp + '/' + c.maxHp + '</span><span class="' + cls + '">' + c.status + '</span></div>';
  }).join('') || '<div class="dim">NO PARTY</div>';
}
function renderKeystrip(items) {
  keystripEl().innerHTML = '';
  items.forEach(it => {
    const b = document.createElement('button');
    b.className = 'key-btn' + (it.disabled ? ' disabled' : '');
    b.textContent = it.label;
    b.dataset.key = it.key;
    if (!it.disabled) b.addEventListener('click', () => doKey(it.key));
    keystripEl().appendChild(b);
  });
}
function renderChrome() { renderStatus(); renderRoster(); }

/* ---------------- MAZE GEN ---------------- */
const MAZE_SIZE = 16;
function genMaze(floor) {
  const seed = floor * 7919 + 1337;
  const rand = mulberry32(seed);
  const W = MAZE_SIZE, H = MAZE_SIZE;
  const walls = [];
  for (let x = 0; x < W; x++) { walls[x] = []; for (let y = 0; y < H; y++) walls[x][y] = { n: true, e: true, s: true, w: true }; }
  const visited = [];
  for (let x = 0; x < W; x++) { visited[x] = []; for (let y = 0; y < H; y++) visited[x][y] = false; }
  const stack = [[0, 0]];
  visited[0][0] = true;
  const dirs = [ [0, -1, 'n', 's'], [1, 0, 'e', 'w'], [0, 1, 's', 'n'], [-1, 0, 'w', 'e'] ];
  while (stack.length) {
    const [cx, cy] = stack[stack.length - 1];
    const options = [];
    for (const [dx, dy, side, opp] of dirs) {
      const nx = cx + dx, ny = cy + dy;
      if (nx >= 0 && nx < W && ny >= 0 && ny < H && !visited[nx][ny]) options.push([nx, ny, side, opp]);
    }
    if (!options.length) { stack.pop(); continue; }
    const [nx, ny, side, opp] = options[Math.floor(rand() * options.length)];
    walls[cx][cy][side] = false;
    walls[nx][ny][opp] = false;
    visited[nx][ny] = true;
    stack.push([nx, ny]);
  }
  const internal = [];
  for (let x = 0; x < W; x++) for (let y = 0; y < H; y++) {
    if (x > 0 && walls[x][y]['w']) internal.push([x, y, 'w', x - 1, y, 'e']);
    if (y > 0 && walls[x][y]['n']) internal.push([x, y, 'n', x, y - 1, 's']);
  }
  const loopCount = Math.floor(internal.length * 0.18);
  for (let i = 0; i < loopCount; i++) {
    const idx = Math.floor(rand() * internal.length);
    const [x, y, side, nx, ny, opp] = internal.splice(idx, 1)[0];
    walls[x][y][side] = false;
    walls[nx][ny][opp] = false;
  }
  const edges = [];
  for (let x = 1; x < W; x++) for (let y = 0; y < H; y++) {
    if (!walls[x][y]['w']) edges.push({ x, y, side: 'w' });
  }
  for (let x = 0; x < W; x++) for (let y = 1; y < H; y++) {
    if (!walls[x][y]['n']) edges.push({ x, y, side: 'n' });
  }
  const doors = {};
  const doorCount = 6 + Math.floor(rand() * 4);
  for (let i = 0; i < doorCount; i++) {
    if (!edges.length) break;
    const idx = Math.floor(rand() * edges.length);
    const e = edges.splice(idx, 1)[0];
    const key = e.x + ',' + e.y + ',' + e.side;
    doors[key] = { locked: rand() < 0.35, open: false };
    walls[e.x][e.y][e.side] = true; // will render as door, treated as closed until opened
  }
  let far = { x: W - 1, y: H - 1 }, best = -1;
  for (let x = 0; x < W; x++) for (let y = 0; y < H; y++) {
    const dd = x * x + y * y;
    if (dd > best) { best = dd; far = { x, y }; }
  }
  const maze = {
    seed, floor, size: W, walls, doors,
    stairsDown: far, stairsUp: { x: 0, y: 0 },
    monsters: {},
    player: { x: 0, y: 0, dir: 1 },
  };
  if (floor === 1) {
    maze.monsters['1,0'] = [{ type: 'ORC', count: 2 }];
    maze.monsters['3,0'] = [{ type: 'KOBOLD', count: 3 }];
  }
  return maze;
}
function doorAt(maze, x, y, side) { return maze.doors[x + ',' + y + ',' + side] || null; }
function wallBetween(maze, x, y, side) {
  const d = doorAt(maze, x, y, side);
  if (d) return d.open ? null : 'door';
  return maze.walls[x][y][side] ? 'wall' : null;
}
function otherSide(side) { return { n: 's', e: 'w', s: 'n', w: 'e' }[side]; }
const DIRS = [ { dx: 0, dy: -1, side: 'n' }, { dx: 1, dy: 0, side: 'e' }, { dx: 0, dy: 1, side: 's' }, { dx: -1, dy: 0, side: 'w' } ];
function mazeNext(maze, x, y, dir) {
  const d = DIRS[dir];
  return { x: x + d.dx, y: y + d.dy };
}

/* ---------------- RENDER ---------------- */
const VIEW = { ctx: null, w: 560, h: 380 };
/* Size the canvas backing store to its CSS box (x devicePixelRatio) so lines
   stay crisp instead of being upscaled from a fixed 560x380 buffer. Drawing
   coordinates stay in CSS pixels because the context is scaled by dpr. */
function initView() {
  const c = $('view');
  if (!c) return;
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  const rect = c.getBoundingClientRect();
  const cssW = Math.max(240, Math.round(rect.width) || 560);
  const cssH = Math.max(180, Math.round(rect.height) || 380);
  c.width = Math.round(cssW * dpr);
  c.height = Math.round(cssH * dpr);
  const ctx = c.getContext('2d');
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  VIEW.ctx = ctx;
  VIEW.w = cssW;
  VIEW.h = cssH;
}

/* Re-init on container resize, then repaint. */
function watchViewSize() {
  const wrap = document.getElementById('viewport-wrap');
  if (!wrap || typeof ResizeObserver === 'undefined') return;
  let pending = null;
  const ro = new ResizeObserver(() => {
    if (pending) return;
    pending = setTimeout(() => { pending = null; initView(); drawView(); }, 80);
  });
  ro.observe(wrap);
}
/* ---------------- WIREFRAME VIEW ----------------
   Real perspective projection: (x, y, z) in cell units maps to
   sx = cx + x*fx/z, sy = cy + y*fy/z. Walls are quads between depth planes,
   an open side is a gap in the outline, and a blocking wall ends the ray.
   x: -0.5 left .. +0.5 right   y: ceil (neg) .. floor (pos)   z: depth     */
const VIEW_FX = 0.44;
const VIEW_FY = 0.42;
const WALL_CEIL = -0.58, WALL_FLOOR = 0.58;
const VIEW_DEPTH = 4;

const COL_EDGE_NEAR = 'rgba(255,255,255,0.98)';
const COL_EDGE_FAR = 'rgba(170,170,170,0.75)';
const COL_FACE_FILL = '#4a4a4a';     // far wall: clearly a surface
const COL_SIDE_FILL = '#313131';     // side walls: one step darker
const COL_NEAR_FILL = '#5a5a5a';     // near geometry reads brightest

function vproj(x, y, z) {
  const fx = VIEW.w * VIEW_FX;
  const fy = VIEW.h * VIEW_FY;
  return [VIEW.w / 2 + (x * fx) / z, VIEW.h / 2 + (y * fy) / z];
}

function vquad(pts, fill, stroke, width) {
  const ctx = VIEW.ctx;
  ctx.beginPath();
  ctx.moveTo(pts[0][0], pts[0][1]);
  for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i][0], pts[i][1]);
  ctx.closePath();
  if (fill) { ctx.fillStyle = fill; ctx.fill(); }
  if (stroke) { ctx.strokeStyle = stroke; ctx.lineWidth = width || 1; ctx.stroke(); }
}

function sideWall(x, zA, zB) {
  return [
    vproj(x, WALL_CEIL, zA), vproj(x, WALL_CEIL, zB),
    vproj(x, WALL_FLOOR, zB), vproj(x, WALL_FLOOR, zA),
  ];
}

function frontWall(z) {
  return [
    vproj(-0.5, WALL_CEIL, z), vproj(0.5, WALL_CEIL, z),
    vproj(0.5, WALL_FLOOR, z), vproj(-0.5, WALL_FLOOR, z),
  ];
}

/* Floor + ceiling rails at a given depth. These converge on the vanishing
   point, which is what makes the corridor legible as receding space. */
function depthRails(z, alpha) {
  const ctx = VIEW.ctx;
  ctx.strokeStyle = 'rgba(210,210,210,' + alpha.toFixed(3) + ')';
  ctx.lineWidth = 1.2;
  const fl = vproj(-0.5, WALL_FLOOR, z), fr = vproj(0.5, WALL_FLOOR, z);
  ctx.beginPath(); ctx.moveTo(fl[0], fl[1]); ctx.lineTo(fr[0], fr[1]); ctx.stroke();
  const cl = vproj(-0.5, WALL_CEIL, z), cr = vproj(0.5, WALL_CEIL, z);
  ctx.beginPath(); ctx.moveTo(cl[0], cl[1]); ctx.lineTo(cr[0], cr[1]); ctx.stroke();
}

/* A solid wall surface: fill, bright outline, corner posts and two courses
   of masonry so it reads as a wall rather than a dark void. */
/* Lighten/darken a #rrggbb colour by factor f. */
function shade(hex, f) {
  const n = parseInt(hex.slice(1), 16);
  const r = Math.min(255, Math.round(((n >> 16) & 255) * f));
  const g = Math.min(255, Math.round(((n >> 8) & 255) * f));
  const b = Math.min(255, Math.round((n & 255) * f));
  return 'rgb(' + r + ',' + g + ',' + b + ')';
}

function wallFace(z, edge, alpha, fill) {
  const ctx = VIEW.ctx;
  const pts = frontWall(z);
  vquad(pts, fill || COL_FACE_FILL, edge, 2.0);

  // corner posts
  ctx.strokeStyle = edge;
  ctx.lineWidth = 1.8;
  for (const px of [-0.5, 0.5]) {
    const a = vproj(px, WALL_CEIL, z), b = vproj(px, WALL_FLOOR, z);
    ctx.beginPath(); ctx.moveTo(a[0], a[1]); ctx.lineTo(b[0], b[1]); ctx.stroke();
  }

  // two horizontal courses
  ctx.strokeStyle = 'rgba(190,190,190,' + (alpha * 0.55).toFixed(3) + ')';
  ctx.lineWidth = 1;
  for (const fy of [-0.19, 0.19]) {
    const a = vproj(-0.5, fy, z), b = vproj(0.5, fy, z);
    ctx.beginPath(); ctx.moveTo(a[0], a[1]); ctx.lineTo(b[0], b[1]); ctx.stroke();
  }
}

function drawWireframe(maze) {
  const ctx = VIEW.ctx;
  const w = VIEW.w, h = VIEW.h;
  ctx.fillStyle = '#000';
  ctx.fillRect(0, 0, w, h);

  if (!maze) {
    ctx.fillStyle = '#3a3a3a';
    ctx.textAlign = 'center';
    ctx.font = '15px ui-monospace, Menlo, monospace';
    ctx.fillText('THE EDGE OF TOWN', w / 2, h / 2 - 6);
    ctx.font = '11px ui-monospace, Menlo, monospace';
    ctx.fillText('PRESS (E) TO ENTER THE MAZE', w / 2, h / 2 + 18);
    return;
  }

  const dir = maze.player.dir;
  const AHEAD = DIRS[dir].side;
  const LEFT = ['w', 'n', 'e', 's'][dir];
  const RIGHT = ['e', 's', 'w', 'n'][dir];

  for (let i = 0; i <= VIEW_DEPTH; i++) {
    const cellX = maze.player.x + DIRS[dir].dx * i;
    const cellY = maze.player.y + DIRS[dir].dy * i;
    const inBounds = cellX >= 0 && cellY >= 0 && cellX < maze.size && cellY < maze.size;

    const t = Math.max(0, 1 - i / (VIEW_DEPTH + 0.6));
    const edge = t > 0.45 ? COL_EDGE_NEAR : COL_EDGE_FAR;

    // Cell i spans z = i .. i+1 (z=0 is the camera). The cell the player
    // stands in must start close enough that its side walls run off the
    // edges of the frame; drawing it from z=1 is what left the near walls
    // missing and made the corridor look like it had lost a frame.
    const zNear = (i === 0) ? 0.28 : i;
    const zFar = i + 1;

    if (!inBounds) {
      if (i === 0) wallFace(zFar, edge, t, shade(COL_NEAR_FILL, 1));
      break;
    }

    // Floor/ceiling rails make the depth readable.
    depthRails(zFar, 0.30 + 0.55 * t);

    const wallL = wallBetween(maze, cellX, cellY, LEFT);
    const wallR = wallBetween(maze, cellX, cellY, RIGHT);
    const wallA = wallBetween(maze, cellX, cellY, AHEAD);

    const sideShade = shade(COL_SIDE_FILL, 0.5 + 0.5 * t);
    if (wallL) vquad(sideWall(-0.5, zNear, zFar), wallL === 'door' ? '#3a2c1a' : sideShade, edge, 1.6);
    if (wallR) vquad(sideWall(0.5, zNear, zFar), wallR === 'door' ? '#3a2c1a' : sideShade, edge, 1.6);

    // Far jambs for open sides so the mouth of a passage has an outline.
    if (!wallL) {
      const a = vproj(-0.5, WALL_CEIL, zFar), b = vproj(-0.5, WALL_FLOOR, zFar);
      ctx.strokeStyle = 'rgba(185,185,185,0.55)'; ctx.lineWidth = 1;
      ctx.beginPath(); ctx.moveTo(a[0], a[1]); ctx.lineTo(b[0], b[1]); ctx.stroke();
    }
    if (!wallR) {
      const a = vproj(0.5, WALL_CEIL, zFar), b = vproj(0.5, WALL_FLOOR, zFar);
      ctx.strokeStyle = 'rgba(185,185,185,0.55)'; ctx.lineWidth = 1;
      ctx.beginPath(); ctx.moveTo(a[0], a[1]); ctx.lineTo(b[0], b[1]); ctx.stroke();
    }

    // Stairs on the floor of this cell.
    const isDown = maze.stairsDown && cellX === maze.stairsDown.x && cellY === maze.stairsDown.y;
    const isUp = maze.stairsUp && cellX === maze.stairsUp.x && cellY === maze.stairsUp.y;
    if (isDown || isUp) {
      ctx.strokeStyle = '#8df08d';
      ctx.lineWidth = 1.5;
      for (let s = 0; s < 4; s++) {
        const z = zNear + (s + 1) * ((zFar - zNear) / 5);
        const inset = 0.30 - s * 0.045;
        const a = vproj(-inset, WALL_FLOOR - 0.02, z);
        const b = vproj(inset, WALL_FLOOR - 0.02, z);
        ctx.beginPath(); ctx.moveTo(a[0], a[1]); ctx.lineTo(b[0], b[1]); ctx.stroke();
      }
      const lbl = vproj(0, WALL_FLOOR + 0.07, zNear + (zFar - zNear) * 0.5);
      ctx.fillStyle = '#8df08d';
      ctx.font = 'bold 10px ui-monospace, Menlo, monospace';
      ctx.textAlign = 'center';
      ctx.fillText(isUp ? 'UP' : 'DOWN', lbl[0], lbl[1]);
    }

    // Monsters standing in this cell.
    const mk = cellX + ',' + cellY;
    const groups = maze.monsters && maze.monsters[mk];
    if (groups && groups.length) {
      const zc = zNear + (zFar - zNear) * 0.45;
      const unit = (h * VIEW_FY) / zc;
      const size = Math.min(unit * 0.60, h * 0.52);
      const n = groups.length;
      groups.forEach((g, gi) => {
        const px = (gi - (n - 1) / 2) * size * 0.9;
        const footX = vproj(px / (w * VIEW_FX), 0, zc)[0];
        const footY = vproj(0, WALL_FLOOR, zc)[1];
        drawSprite(g.type, footX - size / 2, footY - size, size, size);
      });
    }

    if (wallA) {
      wallFace(zFar, edge, t, shade(COL_FACE_FILL, 0.55 + 0.45 * t));
      if (wallA === 'door') {
        const dh = (WALL_FLOOR - WALL_CEIL) * 0.74, dw = 0.60;
        const yTop = WALL_FLOOR - dh;
        vquad([
          vproj(-dw / 2, yTop, zFar), vproj(dw / 2, yTop, zFar),
          vproj(dw / 2, WALL_FLOOR, zFar), vproj(-dw / 2, WALL_FLOOR, zFar),
        ], '#1d1710', '#ffcc66', 1.6);
        const knob = vproj(dw / 2 - 0.08, (yTop + WALL_FLOOR) / 2, zFar);
        ctx.fillStyle = '#ffcc66';
        ctx.beginPath(); ctx.arc(knob[0], knob[1], Math.max(1.5, 2.6 * t + 0.8), 0, Math.PI * 2); ctx.fill();
        const dr = doorAt(maze, cellX, cellY, AHEAD);
        if (dr && dr.locked) {
          const lk = vproj(0, yTop - 0.10, zFar);
          ctx.fillStyle = '#ff9d66';
          ctx.font = 'bold 9px ui-monospace, Menlo, monospace';
          ctx.fillText('LOCKED', lk[0], lk[1]);
        }
      }
      break;
    }
  }

  const grad = ctx.createRadialGradient(w / 2, h / 2, h * 0.36, w / 2, h / 2, h * 0.95);
  grad.addColorStop(0, 'rgba(0,0,0,0)');
  grad.addColorStop(1, 'rgba(0,0,0,0.55)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, w, h);
}

const SPRITES = {
  KOBOLD:   ['. . . . . . . . . . . . . . . . .','. . . . . . . . . . . . . . . . .','. . . . . . . # . . . . . . . . .','. . . . # # # # # # . . . . . . .','. . . # # # # # # # # . . . . . .','. . . # . # # # . # # . . . . . .','. . . # # . # . . # # . . . . . .','. . . # # # # # # # . . . . . . .','. . . # . # . # . # . . . . . . .','. . . . # # # # # . . . . . . . .','. . . # # # # . . . # # # # . . .','. . # # # . . . . . . # # # # . .','. # # # . . . . . . . . . . # # .','. # # . . . . . . . . . . . . # .','. . . . . . . . . . . . . . . . .','. . . . . . . . . . . . . . . . .'],
  GIANT_RAT: ['. . . . . . . . . . . . . . . . .','. . . . . . . # . . . . . . . . .','. . . . . . . # # . . . . . . . .','. . . . . . # # # . . . . . . . .','. . . . # # # # # . . . . . . . .','. . . # # # # # # # . . . . . . .','. . . # # . # . . # # . . . . . .','. . . # # # # # # # # . . . . . .','. . . # . . . # . . # . . . . . .','. . . # . . . . . . # # # # . . .','. . # # . . . . . . . # # # . . .','. # # . . . . . . . . . # # . . .','. # # . . . . . . . . . . # . . .','. # # . . . . . . . . . . . . . .','. . . . . . . . . . . . . . . . .','. . . . . . . . . . . . . . . . .'],
  ORC: ['. . . . . . # # # # . . . . . . . . .','. . . . . # # # # # # # . . . . . .','. . . . . # . # . # # # . . . . . . .','. . . . # # # # # # . # # . . . . .','. . . . # # # # # # # # # . . . . .','. . . # # . # # . # # . # # . . . . .','. . . # # # # # # # # # # # . . . . .','. . . # . # . # # . . # . # # . . . .','. . . # . # # # # # # . . # # # . . .','. . . # # # # . # # # . . . . . . .','. . # # # # . . . # # # # # . . . . .','. # # # . . . . . # # # # . . . . .','. # # . . . . . . . . . . . . . . . .','. . . . . . . . . . . . . . . . .','. . . . . . . . . . . . . . . . .','. . . . . . . . . . . . . . . . .'],
  SKELETON: ['. . . . . . . # # # . . . . . . .','. . . . . . # # # # # # # . . . .','. . . . . # . # . # . # . . . . .','. . . . . # . # # # . # # . . . .','. . . . . # # # . # # . # . . . .','. . . . . . # # # # # # . . . . .','. . . . . . # # # # # . . . . .','. . . . . . . # # # . . . . .','. . . . . . # # # # # # # # . . .','. . . . . #  . . # . . . . . . .','. . . . # . . # # # . . . . . . .','. . . #  . . # . # . . . . . . .','. . . . # . . # # # # . . . . . .','. . . . # # # # # # . . . . . .','. . . . # # # . # # # . . . . . .','. . . . # # # . # # # . . . . . .'],
  ZOMBIE: ['. . . . . . # # # . . . . . . . . .','. . . . # # # # # # . . . . . . .','. . . # . # . # # . . . . . . . . .','. . . # # # # . # # . . . . . . .','. . . # # # # # # # # . . . . . . .','. . . # . # . # . # . . . . . . .','. . . # . # # # # # # # # . . . . .','. . . # # # . # # # . # # . . . . .','. . . . # # # # # # # # . . . . . .','. . . . . # # # # # # . . . . . . .','. . . # # # . . # # . . . . . . . .','. . . . # # . . # # # # . . . . . .','. . . . # # . . # # # . . . . . .','. . . . . # # . . . # # . . . . . .','. . . . . . # # . . . # # . . . . .','. . . . . . . # . . . . # # . . . .'],
  GOBLIN: ['. . . . . . . . . . . . . . . . . .','. . . . . . # . . . . # . . . . . .','. . . . . # # # # # # . . . . . . .','. . . . # . # . # # # . . . . . . .','. . . . # # # # . # # . . . . . . .','. . . . # . # # # # # . . . . . . .','. . . # # # . # # . # # # . . . . .','. . # # . # # . # # # # . . . . . .','. . # . # # # # # # . # . . . . . .','. . # # . # . # # # . # . . . . . .','. . . # # # # . # . # . . . . . .','. . . . # . . # # # . # . . . . . .','. . . . # # . # # . . # . . . . . .','. . . # . # # . # . . . . . . . .','. . . # # # . . . . . . . . . . . .','. . . . . . . . . . . . . . . . .'],
  GIANT_SPIDER: ['. . . # . . . . . . . . # . .','. . # # . . . . . . . # # . .','. # . . . # # # # # . . . # .','. # . # # # # # # # # # . # .','. . # . # . # # # # . . # . .','. . . # # # . # . # # . . . .','. . . . . # # # # . . . . . .','. . . . # # # # # # # # . . .','. . . . # # # # # # # . . . .','. . . . # . # # # # . . . . .','. . . . . # . # . # # . . . .','. . . . # . . # # . # . . . .','. . . . # . . # # . . # . . .','. . . # . . . # # . . # . . .','. . . # # . . . . . . . # # . .','. . # . . . . . . . . . . . . .'],
  SLIME: ['. . . . . . . . . . . . . . . . . . .','. . . . . . . . . # . . . . . . . . .','. . . . . . . . # # # # . . . . . . .','. . . . . . . # # # # # # # . . . . .','. . . . . # # # # # # # # # # . . . .','. . . . # # # # # # # # . # # # . . .','. . . . # . # # # # # # # # # # . . .','. . . . # # # # . # . # # # # # . . .','. . . . # # # # # # # # # # # # . . .','. . . # # # # # # # # # # # # # . . .','. . # # # # # # # # # # # # # # . .','. . # # # # . # # # # # # # # # . .','. . # # # # # # # # # # # # # # . .','. . . # # # # # # # # # # # # . . .','. . . . . # # # # # # # # # . . . . .','. . . . . . . . . . . . . . . . . .'],
  WRAITH: ['. . . . . . . . . . . . . . . . . .','. . . . . . . . . # # . . . . . . .','. . . . . . . . . # # # . . . . . .','. . . . . . . # # # # # . . . . .','. . . . . . . # # # # . # # . . . . .','. . . . . . # # # # # . # # . . . . .','. . . . . # # # # # # # # # # . . .','. . . . . # # . # # # . # # . . . .','. . . . . # . # # # # # # # # . . .','. . . . # # . . # . . # . # . . . .','. . . . # . . # # # . . # . . . .','. . . . . . # . # # # . . . . .','. . . . . . . # . # . # . . . . .','. . . . . . . . # . # . . . . .','. . . . . . . . . # # . . . . .','. . . . . . . . . . # . . . . .'],
  OGRE: ['. . . . . . # # # # . . . . . . . . .','. . . . . # # # # # # # # . . . . .','. . . . . # # . # # # . # # . . . . .','. . . . . # # # # # # . # # . . . . .','. . . . # # . # # . # . # . # . . . . .','. . . . # # # # # # . # # . # # . . . .','. . . . # . # # # # # # # . # # . . . .','. . . # # . # . # # # # # # . # . . .','. . # # # # . # # # . # . . # # . .','. . # # . # # # # # # # # . # . # # .','. . # # # # # # # # # # # # # # . .','. . # . # # . # # . # # . . # # . . .','. . # . . # . . # # . # # # # . . . .','. . # # . . . . # . # # . # . . . . .','. . # # # # . . . . # # # . . . . .','. . . . . . . . . . . . . . . . . .'],
  GARGOYLE: ['. . . # . . . . . . . . # . . . .','. . . # # . . . . . . . # # . . .','. . . # . . . . # # . . . . . . .','. . . # . . . # # # # # . . . . .','. . . . . # # # # # # # . . . . .','. . . . # # # . # # . # # . . . .','. . . . # # # # # # # # . # . . .','. . . . # . # # # # . # # . . . .','. . . . . # # # # # # # # . . . .','. . . # . . # . # . # . . # . . .','. . . # . . . # # . . # . . # . .','. . . . . . . # # # . . . . . # .','. . . . . . # . # # . # # . # . .','. . . . . # . . # # # # # # # # . .','. . . . . # # . . . . . . . # . .','. . . . . . . . . . . . . . . . .'],
  LICH: ['. . . . . . . . . . . . . . . . . . .','. . . . . . . # # # # . . . . . . .','. . . . . . . # # # # # # # # . . .','. . . . . . . # . # . # . # # . . .','. . . . . . . # # # . # . # . . . .','. . . . . . . # # . # # # . . . . .','. . . . . . . . . # # . . . . . . .','. . . . . . . . # # # # # # . . . .','. . . . . . . # # . . # # . # # . .','. . . . . . # # . . # # # . # . . .','. . . . . # # . # . . # . # . # . .','. . . . # # . # . . . # . . . # . .','. . . . # . # . . # . # . . . # . .','. . . . # . . . # . . # . . . # . .','. . . . . . . . . . . . . . . # . .','. . . . . . . . . . . . . . . # . .'],
  DRAGON: ['. . . . . . . . . . . . . . . . . .','. . . . . . . . . . . . # . . . .','. . . . . . . . . . . . # # . . .','. . . . . . . . . . . # # # # . .','. . . . . . . . . . . # # # # . .','. . . . . . . . . . # # # . # . .','. . . . . . . . . # # # . # . . .','. . . . . . . . . # # . # . . . .','. . . . . . . # # # # # # . . . .','. . . . . . . # . # . # # . . . .','. . . . . . # # # # . # . # # # .','. . . . . # # # # . . . # . # # #','. . . . # # # # . . . . # # # . .','. . . . # # . . . . . . # . . . .','. . . . # . . . . . . . . . . . .','. . . . . . . . . . . . . . . . . .'],
};
const SPRITE_COLORS = {
  KOBOLD: '#9ee07e', GIANT_RAT: '#caa07a', ORC: '#6fae5e', SKELETON: '#d8d8c4',
  ZOMBIE: '#8fae6a', GOBLIN: '#5fae6f', GIANT_SPIDER: '#b07a9e', SLIME: '#7ec0ff',
  WRAITH: '#9fb8d8', OGRE: '#c88a4e', GARGOYLE: '#9aa0b0', LICH: '#8e8ec8', DRAGON: '#e05a4a',
};

function drawSprite(type, x, y, w, h) {
  const ctx = VIEW.ctx;
  const rows = SPRITES[type];
  if (!rows) return;
  ctx.fillStyle = SPRITE_COLORS[type] || '#fff';
  const px = w / 16, py = h / 16;
  for (let r = 0; r < rows.length; r++) {
    const row = rows[r];
    for (let c = 0; c < row.length; c++) {
      const ch = row[c];
      if (ch !== ' ' && ch !== '.') ctx.fillRect(x + c * px, y + r * py, Math.ceil(px), Math.ceil(py));
    }
  }
}
function drawAutomap() {
  const ctx = VIEW.ctx;
  const w = VIEW.w, h = VIEW.h;
  ctx.fillStyle = '#000'; ctx.fillRect(0, 0, w, h);
  const maze = G.maze; if (!maze) return;
  const n = maze.size;
  const cell = Math.min((w - 20) / n, (h - 20) / n);
  const ox = (w - cell * n) / 2, oy = (h - cell * n) / 2;
  for (let x = 0; x < n; x++) for (let y = 0; y < n; y++) {
    const px = ox + x * cell, py = oy + y * cell;
    const walls = maze.walls[x][y];
    ctx.fillStyle = '#05130a'; ctx.fillRect(px, py, cell, cell);
    ctx.strokeStyle = '#9fe0a0'; ctx.lineWidth = 1;
    ctx.beginPath();
    if (walls.n) { ctx.moveTo(px, py); ctx.lineTo(px + cell, py); }
    if (walls.s) { ctx.moveTo(px, py + cell); ctx.lineTo(px + cell, py + cell); }
    if (walls.w) { ctx.moveTo(px, py); ctx.lineTo(px, py + cell); }
    if (walls.e) { ctx.moveTo(px + cell, py); ctx.lineTo(px + cell, py + cell); }
    ctx.stroke();
    for (const side of ['n', 'e', 's', 'w']) {
      const d = doorAt(maze, x, y, side);
      if (d) {
        ctx.strokeStyle = d.open ? '#557755' : '#ffcc66'; ctx.lineWidth = 2;
        const mid = cell / 2;
        if (side === 'n') { ctx.beginPath(); ctx.moveTo(px + mid - 4, py); ctx.lineTo(px + mid + 4, py); ctx.stroke(); }
        if (side === 's') { ctx.beginPath(); ctx.moveTo(px + mid - 4, py + cell); ctx.lineTo(px + mid + 4, py + cell); ctx.stroke(); }
        if (side === 'w') { ctx.beginPath(); ctx.moveTo(px, py + mid - 4); ctx.lineTo(px, py + mid + 4); ctx.stroke(); }
        if (side === 'e') { ctx.beginPath(); ctx.moveTo(px + cell, py + mid - 4); ctx.lineTo(px + cell, py + mid + 4); ctx.stroke(); }
      }
    }
    if (maze.stairsDown && maze.stairsDown.x === x && maze.stairsDown.y === y) { ctx.fillStyle = '#8df08d'; ctx.font = '10px ui-monospace, Menlo, monospace'; ctx.textAlign = 'center'; ctx.fillText('D', px + cell/2, py + cell/2 + 3); }
    if (maze.stairsUp && maze.stairsUp.x === x && maze.stairsUp.y === y) { ctx.fillStyle = '#88ffaa'; ctx.font = '10px ui-monospace, Menlo, monospace'; ctx.textAlign = 'center'; ctx.fillText('U', px + cell/2, py + cell/2 + 3); }
    const mk = x + ',' + y;
    if (maze.monsters && maze.monsters[mk]) { ctx.fillStyle = '#ff5544'; ctx.font = 'bold 12px ui-monospace, Menlo, monospace'; ctx.textAlign = 'center'; ctx.fillText('!', px + cell/2, py + cell/2 + 4); }
  }
  const p = maze.player;
  const px = ox + p.x * cell + cell / 2, py = oy + p.y * cell + cell / 2;
  ctx.fillStyle = '#ffcc66';
  ctx.beginPath(); ctx.arc(px, py, 4, 0, Math.PI * 2); ctx.fill();
}
function drawView() {
  if (!VIEW.ctx) initView();
  if (G.automap && G.maze) drawAutomap(); else drawWireframe(G.maze);
}
function renderAll() { renderChrome(); drawView(); }

/* Monsters & spells */
const MONSTERS = {
  KOBOLD: { level: 1, hp: 4, ac: 10, dmg: [2, 4], xp: 10, gold: 2, sprite: 'KOBOLD' },
  GIANT_RAT: { level: 1, hp: 3, ac: 11, dmg: [1, 4], xp: 8, gold: 1, sprite: 'GIANT_RAT' },
  ORC: { level: 2, hp: 6, ac: 9, dmg: [2, 6], xp: 20, gold: 5, sprite: 'ORC' },
  SKELETON: { level: 2, hp: 5, ac: 10, dmg: [1, 6], xp: 18, gold: 4, sprite: 'SKELETON' },
  ZOMBIE: { level: 2, hp: 6, ac: 10, dmg: [1, 6], xp: 18, gold: 4, sprite: 'ZOMBIE' },
  GOBLIN: { level: 2, hp: 5, ac: 9, dmg: [1, 6], xp: 20, gold: 5, sprite: 'GOBLIN' },
  SLIME: { level: 2, hp: 8, ac: 11, dmg: [1, 4], xp: 15, gold: 3, sprite: 'SLIME' },
  GIANT_SPIDER: { level: 3, hp: 6, ac: 10, dmg: [1, 6], xp: 30, gold: 6, sprite: 'GIANT_SPIDER', poison: true },
  WRAITH: { level: 4, hp: 10, ac: 9, dmg: [2, 6], xp: 40, gold: 8, sprite: 'WRAITH', drain: true },
  OGRE: { level: 3, hp: 10, ac: 10, dmg: [2, 6], xp: 45, gold: 10, sprite: 'OGRE' },
  GARGOYLE: { level: 4, hp: 9, ac: 10, dmg: [2, 4], xp: 45, gold: 9, sprite: 'GARGOYLE' },
  LICH: { level: 6, hp: 16, ac: 9, dmg: [3, 6], xp: 90, gold: 25, sprite: 'LICH' },
  DRAGON: { level: 8, hp: 24, ac: 8, dmg: [4, 6], xp: 150, gold: 60, sprite: 'DRAGON' },
};
const FLOOR_TABLES = {
  1: ['KOBOLD', 'GIANT_RAT', 'ORC'],
  2: ['ORC', 'SKELETON', 'ZOMBIE', 'GOBLIN', 'SLIME'],
  3: ['ZOMBIE', 'GOBLIN', 'GIANT_SPIDER', 'OGRE', 'GARGOYLE'],
  4: ['OGRE', 'GARGOYLE', 'WRAITH', 'LICH', 'DRAGON'],
};
function rollEncounter(floor) {
  const table = FLOOR_TABLES[clamp(floor, 1, 4)];
  const nGroups = 1 + (Math.random() < 0.5 ? 1 : 0) + (Math.random() < 0.2 ? 1 : 0);
  const groups = [];
  const used = new Set();
  for (let i = 0; i < nGroups; i++) {
    let type = table[Math.floor(Math.random() * table.length)];
    if (used.has(type)) type = table[(table.indexOf(type) + 1) % table.length];
    used.add(type);
    const maxMonsters = 1 + Math.floor(floor * 0.9);
    const count = 1 + Math.floor(Math.random() * maxMonsters);
    groups.push({ type, count });
  }
  return groups;
}
function groupName(type, count) {
  const plural = { KOBOLD: 'KOBOLDS', GIANT_RAT: 'GIANT RATS', ORC: 'ORCS', SKELETON: 'SKELETONS', ZOMBIE: 'ZOMBIES', GOBLIN: 'GOBLINS', SLIME: 'SLIMES', GIANT_SPIDER: 'GIANT SPIDERS', WRAITH: 'WRAITHS', OGRE: 'OGRES', GARGOYLE: 'GARGOYLES', LICH: 'LICHS', DRAGON: 'DRAGONS' }[type] || (type + 'S');
  return count + ' ' + plural;
}
function describeGroups(groups) { return groups.map(g => groupName(g.type, g.count)).join(' AND '); }

const SPELLS = {
  HALITO: { name: 'HALITO', school: 'mage', level: 1, dmg: [1, 8], target: 'one', desc: '1d8 damage' },
  KATINO: { name: 'KATINO', school: 'mage', level: 2, effect: 'sleep', target: 'group', desc: 'sleep a group' },
  MAHALITO: { name: 'MAHALITO', school: 'mage', level: 4, dmg: [2, 8], target: 'group', desc: '2d8 fire' },
  MOLITO: { name: 'MOLITO', school: 'mage', level: 5, dmg: [3, 8], target: 'group', desc: '3d8 damage' },
  LAHALITO: { name: 'LAHALITO', school: 'mage', level: 6, dmg: [4, 8], target: 'group', desc: '4d8 damage' },
  MORLIS: { name: 'MORLIS', school: 'mage', level: 7, dmg: [6, 8], target: 'group', desc: '6d8 damage' },
  DIOS: { name: 'DIOS', school: 'priest', level: 1, heal: [1, 8], target: 'one', desc: 'heal 1d8' },
  DIOS_PLUS: { name: 'DIOS+', school: 'priest', level: 2, heal: [2, 8], target: 'one', desc: 'heal 2d8' },
  BADIOS: { name: 'BADIOS', school: 'priest', level: 3, dmg: [1, 6], target: 'group', desc: '1d6 damage' },
  LATUMOFIS: { name: 'LATUMOFIS', school: 'priest', level: 4, effect: 'cure', target: 'one', desc: 'cure poison' },
  MADIOS: { name: 'MADIOS', school: 'priest', level: 5, heal: [2, 8], target: 'group', desc: 'heal 2d8' },
  LORTO: { name: 'LORTO', school: 'priest', level: 6, heal: [3, 8], target: 'group', desc: 'heal 3d8' },
  MALOR: { name: 'MALOR', school: 'priest', level: 7, heal: [4, 8], target: 'group', desc: 'heal 4d8' },
};
function classSpells(cls) {
  switch (cls) {
    case 'MAGE': return ['HALITO', 'KATINO', 'MAHALITO', 'MOLITO', 'LAHALITO', 'MORLIS'];
    case 'PRIEST': return ['DIOS', 'DIOS_PLUS', 'BADIOS', 'LATUMOFIS', 'MADIOS', 'LORTO', 'MALOR'];
    case 'BISHOP': return ['HALITO', 'DIOS', 'KATINO', 'MAHALITO', 'MADIOS', 'MOLITO', 'LORTO', 'MALOR'];
    case 'LORD': return ['HALITO', 'DIOS', 'MAHALITO'];
    case 'SAMURAI': return ['HALITO'];
    default: return [];
  }
}
function spellPointsFor(c) {
  const base = c.level;
  if (c.cls === 'MAGE') return 2 * base + 2;
  if (c.cls === 'PRIEST') return 2 * base + 2;
  if (c.cls === 'BISHOP') return base + 1;
  if (c.cls === 'LORD' || c.cls === 'SAMURAI') return c.level >= 3 ? 1 : 0;
  return 0;
}
function spellsKnownAtLevel(cls, level) {
  return classSpells(cls).filter(s => SPELLS[s].level <= level);
}

const WEAPONS = [
  { id: 'dagger', name: 'Dagger', dmg: [1, 4], price: 15, bonus: 1 },
  { id: 'short', name: 'Short Sword', dmg: [1, 6], price: 40, bonus: 2 },
  { id: 'long', name: 'Long Sword', dmg: [1, 8], price: 80, bonus: 3 },
  { id: 'mace', name: 'Mace', dmg: [1, 8], price: 75, bonus: 2 },
  { id: 'staff', name: 'Staff', dmg: [1, 6], price: 100, bonus: 2 },
  { id: 'flail', name: 'Flail', dmg: [1, 8], price: 90, bonus: 3 },
];
const ARMOR = [
  { id: 'leather', name: 'Leather', ac: 3, price: 30, cls: ['FIGHTER', 'THIEF', 'NINJA', 'LORD'] },
  { id: 'chain', name: 'Chain Mail', ac: 5, price: 80, cls: ['FIGHTER', 'LORD', 'SAMURAI'] },
  { id: 'plate', name: 'Plate Mail', ac: 7, price: 160, cls: ['FIGHTER', 'LORD', 'SAMURAI'] },
  { id: 'shield', name: 'Shield', ac: 2, price: 50, cls: ['FIGHTER', 'LORD', 'SAMURAI', 'THIEF'] },
];
const MISC = [
  { id: 'potion', name: 'Potion of Healing', price: 40, desc: 'restores 1d6 HP' },
  { id: 'ring', name: 'Ring of Might', price: 120, desc: '+2 STR' },
];
const RACES = ['Human', 'Elf', 'Dwarf', 'Gnome', 'Hobbit'];
const ALIGNS = ['Good', 'Neutral', 'Evil'];
const CLASSES = ['FIGHTER', 'MAGE', 'PRIEST', 'THIEF', 'BISHOP', 'SAMURAI', 'LORD', 'NINJA'];
/* Minimum attribute per class, used both for eligibility and for telling the
   player exactly what a class needs when they cannot qualify. */
const CLASS_REQS = {
  FIGHTER: { str: 11 },
  MAGE:    { iq: 11 },
  PRIEST:  { pie: 11 },
  THIEF:   { agi: 11 },
  BISHOP:  { iq: 11, pie: 11 },
  SAMURAI: { str: 11, iq: 11, vit: 11 },
  LORD:    { str: 11, pie: 11, vit: 11 },
  NINJA:   { str: 15, iq: 15, pie: 15, vit: 15, agi: 15, luk: 15, con: 15 },
};

function classAvailable(cls, attrs) {
  const req = CLASS_REQS[cls];
  if (!req || !attrs) return false;
  return Object.keys(req).every(k => (attrs[k] || 0) >= req[k]);
}
function classBonus(cls) {
  switch (cls) {
    case 'FIGHTER': return { wp: 2, ac: 0 };
    case 'MAGE': return { wp: 1, ac: 0 };
    case 'PRIEST': return { wp: 1, ac: 0 };
    case 'THIEF': return { wp: 1, ac: 1 };
    case 'BISHOP': return { wp: 1, ac: 0 };
    case 'SAMURAI': return { wp: 3, ac: 1 };
    case 'LORD': return { wp: 2, ac: 0 };
    case 'NINJA': return { wp: 2, ac: 1 };
  }
  return { wp: 0, ac: 0 };
}
function weaponForClass(cls) {
  switch (cls) {
    case 'MAGE': return 'staff';
    case 'PRIEST': return 'mace';
    case 'BISHOP': return 'mace';
    case 'THIEF': return 'dagger';
    case 'NINJA': return 'dagger';
    case 'SAMURAI': return 'long';
    case 'LORD': return 'long';
    default: return 'short';
  }
}
