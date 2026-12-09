'use strict';
// ---------- Boot & main loop ----------
let lastT = performance.now(), acc = 0;

let playing = false; // true once a real game is on, not the backdrop behind the welcome letter
function startNew(name) { playing = true; newGame(name); afterLoad(); if (!tutDone()) Tut.start(); else notify(`Welcome to ${G.cityName}, Mayor. Start by laying a road off the station road.`, 'info'); }
function continueGame() { playing = true; if (!loadGame()) { notify('That save could not be loaded.', 'bad'); return; } afterLoad(); if (G.tut) Tut.show(); notify(`Welcome back to ${G.cityName}.`, 'info'); }
function afterLoad() {
  const c = document.getElementById('coach'); if (c) c.remove();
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
  UI.showIntro();
  requestAnimationFrame(frame);
  SP.ready();
});
