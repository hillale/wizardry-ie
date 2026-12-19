/* ---------------- INPUT / BOOT ---------------- */
function doKey(k) {
  if (typeof G.handler === 'function') G.handler(k);
}

function startEmptyCastle() {
  Object.assign(G, defaultState());
  hideOverlay();
  renderCastle();
}

function startQuickClassic() {
  Object.assign(G, defaultState());
  seedClassicParty();
  saveGame();
  hideOverlay();
  renderCastle();
}

function continueGame() {
  const s = loadGame();
  if (!s || !Array.isArray(s.roster)) {
    startQuickClassic();
    return;
  }
  Object.assign(G, defaultState(), s);
  G.combat = null;
  G.chest = null;
  G.chargen = null;
  hideOverlay();
  if (s.view === 'maze' && aliveParty().length) renderMaze();
  else renderCastle();
}

function boot() {
  Object.assign(G, defaultState());
  watchViewSize();
  window.addEventListener('keydown', e => {
    const t = e.target;
    const isInput = t && (t.tagName === 'INPUT' || t.tagName === 'TEXTAREA');
    const raw = e.key;
    const k = raw.toLowerCase();

    if (isInput) {
      if (k === 'enter') { e.preventDefault(); doKey('enter'); }
      else if (k === 'escape') { e.preventDefault(); doKey('escape'); }
      return;
    }

    if (e.metaKey || e.ctrlKey || e.altKey) return;

    if (k === 'arrowup' || k === 'arrowdown' || k === 'arrowleft' || k === 'arrowright') {
      e.preventDefault(); doKey(k); return;
    }
    if (k === 'enter' || k === 'escape' || k === ' ') {
      e.preventDefault(); doKey(k === ' ' ? 'enter' : k); return;
    }
    if (k === '+' || k === '=' || k === '-') {
      e.preventDefault(); doKey(k); return;
    }
    if (/^[a-z0-9]$/.test(k)) {
      e.preventDefault(); doKey(k);
    }
  });
  titleScreen();
}

window.addEventListener('load', boot);
