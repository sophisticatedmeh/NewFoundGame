'use strict';
// ---------- First-time tutorial: the core loop in a few short, hands-on steps ----------
const TUT_KEY = 'newfound_tutorial_v1';
const tutDone = () => { try { return localStorage.getItem(TUT_KEY) === 'done'; } catch (e) { return false; } };
const tutPlaced = t => G.buildings.filter(b => b.type === t).length;
const tutRoads = () => G.works.length + world.road.reduce((a, v) => a + v, 0);

const TUTORIAL = [
  { title: 'Welcome, Mayor', text: 'Drag the map to look around. Scroll to zoom.', next: 'Let\'s build' },
  { title: 'Lay a road', text: 'Pick <b>Road</b>, then drag out from the road by the town hall.', cat: 'roads', hi: ['#cats [data-c="roads"]', '#items [data-t="road"]'], done: () => tutRoads() > G.tut.roads0 },
  { title: 'Build homes', text: 'Open <b>Homes</b> and place 3 cottages along your road.', cat: 'housing', hi: ['#cats [data-c="housing"]', '#items [data-t="house"]'], done: () => tutPlaced('house') >= 3 },
  { title: 'Water and power', text: 'Homes need both. From <b>Utilities</b>, build a well and a wind turbine.', cat: 'utilities', hi: ['#cats [data-c="utilities"]', '#items [data-t="well"]', '#items [data-t="wind"]'], done: () => tutPlaced('well') && tutPlaced('wind') },
  { title: 'Jobs and food', text: 'From <b>Work</b>, add a farm and a general store.', cat: 'work', hi: ['#cats [data-c="work"]', '#items [data-t="farm"]', '#items [data-t="shop"]'], done: () => tutPlaced('farm') && tutPlaced('shop') },
  { title: 'Clear the land', text: 'Pick <b>Bulldoze</b> and click a tree or a rock.', hi: ['#cats [data-tool="bulldoze"]'], done: () => G.tut.cleared },
  { title: 'Day and night', text: 'Pause with <b>Space</b>. Building at night costs more and wakes neighbours; by day it can jam traffic.', hi: ['#speed', '#clock'], next: 'Got it' },
  { title: 'Approval', text: 'How much people like you. Be above the marker on election day.', hi: ['#hud .chip.wide'], next: 'Got it' },
  { title: 'Petitions', text: 'Your townsfolk ask for things on the <b>Town</b> tab and gossip on its notice board. Deliver in time and they remember. Meet them on the <b>Folk</b> tab.', hi: ['#tabs [data-t="requests"]'], tab: 'requests', next: 'Got it' },
  { title: 'Hard choices', text: 'Sometimes you must decide. Every option wins something and loses something.', next: 'Start governing' },
];

const Tut = {
  start() {
    if (!G) return;
    G.tut = { step: 0, cleared: false, roads0: tutRoads(), t: 0 };
    this.show();
  },
  show() {
    let el = $('#coach');
    if (!el) { el = document.createElement('div'); el.id = 'coach'; el.setAttribute('role', 'status'); document.body.appendChild(el); }
    this.render();
  },
  step() { return G && G.tut ? TUTORIAL[G.tut.step] : null; },
  render() {
    const el = $('#coach'), s = this.step();
    if (!el) return;
    if (!s) { el.remove(); this.clearHi(); return; }
    const n = G.tut.step + 1, ok = G.tut.ok;
    el.className = ok ? 'ok' : '';
    el.innerHTML = `<div class="ch"><small>Tutorial · ${n} of ${TUTORIAL.length}</small><button class="skip" id="tutSkip">Skip tutorial</button></div>
      <b>${ok ? '✓ ' : ''}${s.title}</b><p>${s.text}</p>
      ${s.next ? `<button class="btn primary" id="tutNext">${s.next}</button>` : `<div class="todo">${ok ? 'Done!' : 'Your turn'}</div>`}
      <div class="dots">${TUTORIAL.map((_, i) => `<i class="${i < G.tut.step ? 'd' : i === G.tut.step ? 'c' : ''}"></i>`).join('')}</div>`;
    $('#tutSkip').onclick = () => this.finish();
    const nx = $('#tutNext'); if (nx) nx.onclick = () => this.advance();
    if (s.cat && UI.cat !== s.cat && !G.tut.catShown) { G.tut.catShown = true; UI.cat = s.cat; UI.buildDock(); }
    if (s.tab) { UI.tab = s.tab; if (!UI.panelOpen) $('#panelToggle').click(); UI.renderPanel(); }
  },
  advance() {
    G.tut.step++; G.tut.ok = false; G.tut.catShown = false;
    if (G.tut.step >= TUTORIAL.length) { this.finish(); return; }
    sfx('note'); this.render();
  },
  finish() {
    try { localStorage.setItem(TUT_KEY, 'done'); } catch (e) { }
    if (G) G.tut = null;
    this.render();
  },
  // runs with the HUD refresh: checks the goal and keeps the highlights on (the dock rebuilds itself)
  tick() {
    const s = this.step();
    if (!s) { this.clearHi(); return; }
    if (!$('#coach')) this.show();
    if (s.done && !G.tut.ok && s.done()) {
      G.tut.ok = true; sfx('good'); this.render();
      setTimeout(() => { if (G && G.tut && TUTORIAL[G.tut.step] === s) this.advance(); }, 1300);
    }
    const want = new Set((s.hi || []).flatMap(q => Array.from(document.querySelectorAll(q))));
    document.querySelectorAll('.tut-hi').forEach(e => { if (!want.has(e)) e.classList.remove('tut-hi'); });
    want.forEach(e => e.classList.add('tut-hi'));
  },
  clearHi() { document.querySelectorAll('.tut-hi').forEach(e => e.classList.remove('tut-hi')); },
};

// Clearing anything with the bulldozer counts for the "Clear the land" step.
const _bulldozeAt = bulldozeAt;
bulldozeAt = function (x, y) { const ok = _bulldozeAt(x, y); if (ok && G && G.tut) G.tut.cleared = true; return ok; };
