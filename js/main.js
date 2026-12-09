'use strict';
// ---------- Boot & main loop ----------
let lastT = performance.now(), acc = 0;

let playing = false; // true once a real game is on, not the backdrop behind the welcome letter
function startNew(name) {
  playing = true; newGame(name); afterLoad();
  // the town you walked out on is not forgotten: word of it reaches the new one
  const left = freshAbandon();
  if (left) { G.pending.push({ at: nowM() + 0.25, title: `News from ${left.name}`, text: abandonNews(left), good: false }); markAbandonSeen(); }
  if (!tutDone()) Tut.start(); else notify(`Welcome to ${G.cityName}, Mayor. Start by laying a road off the station road.`, 'info');
}
function continueGame() { playing = true; if (!loadGame()) { playing = false; notify('That save could not be loaded.', 'bad'); return false; } afterLoad(); if (G.tut) Tut.show(); notify(`Welcome back to ${G.cityName}.`, 'info'); return true; }

// ---- walking away from a town ----
const ABANDON_KEY = 'newfound_abandoned';
function abandonedTowns() { try { return JSON.parse(localStorage.getItem(ABANDON_KEY)) || []; } catch (e) { return []; } }
function freshAbandon() { const a = abandonedTowns(); const t = a[a.length - 1]; return t && !t.seen ? t : null; }
function markAbandonSeen() { const a = abandonedTowns(); if (a.length) { a[a.length - 1].seen = true; try { localStorage.setItem(ABANDON_KEY, JSON.stringify(a)); } catch (e) { } } }
function abandonFate(t) {
  if (t.pop < 15) return `the few settlers in ${t.name} packed their bags and caught the next train out`;
  if (t.pop < 120) return `the ${t.pop} people of ${t.name} woke to an empty town hall. The trains stopped calling within the season`;
  return `the ${t.pop} people of ${t.name} had no mayor, no budget and nobody to call. The shops are boarded up now`;
}
function abandonNews(t) {
  return t.pop < 15 ? `A traveller brings word of ${t.name}: the station is shuttered, and the road you laid is already grown over.`
    : `A family off the morning train says they came from ${t.name}. "After the mayor left, the well ran dry and nobody came to fix it," the father says. "We hear you're the same mayor." They took a room anyway.`;
}
// Walking out on empty towns, one after another, wastes the Republic's time. The fourth in a row is the last.
// Leaving people behind is worse: five towns deserted with people in them, and the Republic hangs you for it.
// Running off with the treasury is worse still: the marshals come for you at once.
const STRIKE_KEY = 'newfound_strikes', STRIKES_OUT = 4, DESERT_KEY = 'newfound_deserted', DESERT_OUT = 5;
function strikes() { return +(localStorage.getItem(STRIKE_KEY) || 0); }
function desertions() { return +(localStorage.getItem(DESERT_KEY) || 0); }
function resetStrikes() { try { localStorage.removeItem(STRIKE_KEY); localStorage.removeItem(DESERT_KEY); } catch (e) { } }
function abandonTown(take) {
  const a = abandonedTowns(), pop = S.pop, empty = pop === 0;
  const loot = take ? Math.max(0, Math.round(G.money)) : 0;
  const n = empty ? strikes() + 1 : 0, d = !empty && !take ? desertions() + 1 : desertions();
  a.push({ name: G.cityName, pop, years: +(G.month / 12).toFixed(1), term: G.term, seen: false, ...(loot ? { took: loot } : {}) });
  try { localStorage.setItem(ABANDON_KEY, JSON.stringify(a.slice(-12))); localStorage.setItem(STRIKE_KEY, n); localStorage.setItem(DESERT_KEY, d); localStorage.removeItem(SAVE_KEY); } catch (e) { }
  playing = false; UI.setSpeed(0);
  if (take) return UI.showSentence('embezzled', { town: G.cityName, loot, pop });
  if (n >= STRIKES_OUT) return UI.showSentence('wasted', { towns: a.slice(-n) });
  if (d >= DESERT_OUT) return UI.showSentence('deserter', { towns: a.filter(t => t.pop > 0 && !t.took).slice(-d) });
  UI.showFile(() => UI.showIntro());
}
// after the sentence the slate is wiped: the next mayor gets the first letter, as if none of it happened
function wipeAbandoned() { try { localStorage.removeItem(ABANDON_KEY); } catch (e) { } resetStrikes(); }
function afterLoad() {
  const c = document.getElementById('coach'); if (c) c.remove();
  const ts = document.getElementById('toasts'); if (ts) ts.innerHTML = ''; // notices from the last town stay with it
  bakeAll(); R.agents = []; R.particles = []; R.noisy = []; acc = 0;
  centerOn(HALL.x + 1.5, HALL.y + 2);
  UI.queue = []; UI.modalOpen = false; document.getElementById('modal').classList.remove('show');
  UI.setTool('select'); UI.select(null); UI.setSpeed(1); UI.cat = 'roads'; UI.buildDock(); UI.renderPanel(); UI.hud();
}

// Instantly builds a small village for the title screen backdrop.
function seedDemo() {
  const put = (t, x, y) => { if (world.footprintOK(t, x, y).ok) { const b = placeBuilding(t, x, y, true); if (b && BUILD[t].cap) b.res = BUILD[t].cap; if (b) b.variant = rndi(0, 99); } };
  for (let y = 33; y <= 48; y++) put('road', 41, y);
  for (let x = 28; x <= 52; x++) put('road', x, 36);
  for (let x = 38; x <= 52; x++) put('road', x, 41);
  [[29, 34], [32, 34], [35, 34], [42, 34], [45, 34], [48, 34], [42, 37], [45, 37], [29, 37], [32, 37]].forEach(([x, y]) => put('house', x, y));
  put('shop', 42, 39); put('park', 45, 39); put('well', 39, 37); put('wind', 39, 34); put('wind', 40, 34);
  put('clinic', 42, 42); put('farm', 45, 42); put('house', 38, 42); put('house', 49, 37); put('school', 49, 42);
  G.buildings.filter(b => b.type === 'house').slice(0, 3).forEach(b => b.level = 2);
  recompute();
}

function frame(now) {
  const dt = Math.min(0.1, (now - lastT) / 1000); lastT = now;
  if (G) {
    const pan = 420 / R.zoom * dt;
    if (keys.w || keys.arrowup) R.camY -= pan;
    if (keys.s || keys.arrowdown) R.camY += pan;
    if (keys.a || keys.arrowleft) R.camX -= pan;
    if (keys.d || keys.arrowright) R.camX += pan;
    clampCam();
    const running = !G.gameOver && !UI.modalOpen && UI.speed > 0;
    if (running) {
      acc += dt * UI.speed;
      advanceConstruction(dt * UI.speed);
      while (acc >= TICK_SEC) { acc -= TICK_SEC; dayTick(); if (UI.modalOpen || G.gameOver) { acc = 0; break; } }
    }
    if (dirty) recompute();
    updateAgents(running ? dt * (0.6 + 0.4 * UI.speed) : 0);
    updateParticles(dt, running);
    draw(dt, running);
    if (now - UI.lastHud > 250) { UI.lastHud = now; UI.hud(); }
  }
  requestAnimationFrame(frame);
}

// save when the tab is closed or hidden, so a long month is never lost
window.addEventListener('pagehide', () => { if (playing) saveGame(); });
document.addEventListener('visibilitychange', () => { if (document.hidden && playing) saveGame(); });
window.addEventListener('DOMContentLoaded', async () => {
  // each step yields a moment so the loading bar can move between them
  const SP = window.Splash || { set() {}, ready() {} };
  const step = async (p, text, fn) => { SP.set(p, text); await new Promise(r => setTimeout(r, 20)); fn(); };
  await step(0.64, 'Painting the townsfolk', buildSprites);
  await step(0.8, 'Drawing the map', () => { initRender(); UI.init(); });
  // a living backdrop behind the appointment letter
  await step(0.92, 'Raising the first houses', () => { newGame('New Harrow'); seedDemo(); afterLoad(); R.zoom = 3; centerOn(HALL.x + 1.5, HALL.y + 1); });
  // a returning mayor goes straight back to their city; the letter of appointment is for new ones
  if (hasSave()) SP.onBegin = () => { if (!continueGame()) UI.showIntro(); };
  else UI.showIntro();
  requestAnimationFrame(frame);
  SP.ready();
});
