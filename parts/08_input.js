/* ---------------- INPUT / BOOT -------------------- */
function doKey(k) {
  const h = G.handler;
  if (h) h(k);
}

function newGame() {
  Object.assign(G, defaultState());
  clearMsgs();
  hideOverlay();
  msg('A new adventure begins...', 'good');
  renderTown();
}

function continueGame() {
  const s = loadGame();
  if (!s) {
    msg('No save found.', 'bad');
    titleScreen();
    return;
  }
  Object.assign(G, s);
  clearMsgs();
  hideOverlay();
  msg('Save loaded — Day ' + s.day, 'good');
  if (s.view === 'maze' || s.view === 'combat') renderMaze();
  else if (s.view === 'town' || s.view === 'chargen') renderTown();
  else renderTown();
  renderAll();
}

function wireLogScroll() {
  const el = msgsEl();
  if (!el) return;
  el.addEventListener('scroll', updateLogAffordance, { passive: true });
}

function boot() {
  initView();
  watchViewSize();
  wireLogScroll();
  clearMsgs();
  window.addEventListener('keydown', e => {
    const t = e.target;
    const isInput = t && (t.tagName === 'INPUT' || t.tagName === 'TEXTAREA');
    const k = e.key.length === 1 ? e.key.toLowerCase() : e.key.toLowerCase();
    if (isInput) {
      if (k === 'enter') { e.preventDefault(); doKey('enter'); }
      return;
    }
    if (k === 'enter') { e.preventDefault(); doKey('enter'); return; }
    if (k === 'escape') { e.preventDefault(); doKey('escape'); return; }
    if (k === ' ') { e.preventDefault(); doKey('enter'); return; }
    if (/^[a-z0-9]$/.test(k) || k === 'tab') { e.preventDefault(); doKey(k); }
  });
  titleScreen();
}

window.addEventListener('load', boot);
