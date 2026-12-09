'use strict';
// ---------- Day and night, and the construction crews that work by them ----------
// A month lasts a real hour at 1x and holds four calendar days. Each day is one turn of the sun, 15 minutes
// at 1x (Stardew Valley's is about 14): 7.5 minutes of daylight, then 7.5 of night.
// Day 06:00–18:00 and night 18:00–06:00 are equal halves.
const DAY_START = 6, NIGHT_START = 18;
const CYCLE_SEC = SEC_PER_MONTH / DAYS_PER_MONTH; // real seconds for a full day and night at 1x: 900
const CYCLE_MONTHS = CYCLE_SEC / SEC_PER_MONTH;
const NIGHT_PREMIUM = 0.4;   // night crews earn 40% more
const DETOUR_FEE = 10;       // flaggers and signs for each tile of daytime work beside a live road
const NOISE_R = 3;           // tiles of sleepless neighbours around a night site
const ROAD_DAYS = 4, BRIDGE_DAYS = 9;
const CREW = {
  day: { name: 'Day crew', icon: '☀', hours: '06:00–18:00' },
  night: { name: 'Night crew', icon: '☾', hours: '18:00–06:00' },
};

function ensureTime() {
  if (!G.works) G.works = [];
  if (!G.cw) G.cw = { traffic: 0, noise: 0 };
}
function rebuildWorks() { world.rw.fill(0); for (const w of G.works) world.rw[world.i(w.x, w.y)] = 1; }

// ---- the clock ----
// how far through the current month we are (drives the month bar)
// months since the founding, counting today's share of this month
function nowM() { return G ? G.month + G.day / TICKS_PER_MONTH : 0; }
function monthFrac() {
  if (!G) return 0;
  const part = typeof acc === 'number' ? acc / TICK_SEC : 0;
  return clamp((G.day + clamp(part, 0, 0.999)) / TICKS_PER_MONTH, 0, 1);
}
// today's date on the calendar: the day of the month, 1 to 4
function calDay() { return Math.min(DAYS_PER_MONTH, Math.floor(monthFrac() * DAYS_PER_MONTH) + 1); }
function dateText() { return `${MONTHS[G.month % 12]} ${calDay()} · Year ${Math.floor(G.month / 12) + 1}`; }
// how far through the current day/night cycle we are, 0 = dawn
function dayFrac() {
  if (!G) return 0.3;
  return cycleAt(G.month + monthFrac());
}
// where in the day/night turn a moment falls, from months since the founding (whole seconds keep it exact)
function cycleAt(months) { return ((months * SEC_PER_MONTH) % CYCLE_SEC + CYCLE_SEC) % CYCLE_SEC / CYCLE_SEC; }
const hourAt = frac => (DAY_START + frac * 24) % 24;
const hourNow = () => hourAt(dayFrac());
const isNightHour = h => h >= NIGHT_START || h < DAY_START;
const shiftAtHour = h => isNightHour(h) ? 'night' : 'day';
const shiftNow = () => shiftAtHour(hourNow());
const shiftOnDay = d => shiftAtHour(hourAt(cycleAt(G.month + d / TICKS_PER_MONTH)));
function clockText() { const h = hourNow(); return `${isNightHour(h) ? CREW.night.icon : CREW.day.icon} ${String(Math.floor(h)).padStart(2, '0')}:${Math.floor(h % 1 * 6)}0`; }
function untilShift(shift) {
  const h = hourNow(), start = shift === 'day' ? DAY_START : NIGHT_START;
  return Math.round((start - h + 24) % 24);
}

// ---- crew costs and side effects ----
const nextToLiveRoad = (x, y, w = 1, h = 1) => {
  for (let xx = x - 1; xx <= x + w; xx++) for (let yy = y - 1; yy <= y + h; yy++) {
    if ((xx >= x && xx < x + w && yy >= y && yy < y + h) || !world.inb(xx, yy)) continue;
    if ((xx === x - 1 || xx === x + w) && (yy === y - 1 || yy === y + h)) continue; // corners don't count
    const k = world.i(xx, yy); if (world.road[k] && world.conn[k]) return true;
  }
  return false;
};
// The crew is whoever is on shift when you order the work: build at night to dodge traffic, by day to spare sleepers.
function crewCost(type, x, y, f, shift = shiftNow()) {
  const d = BUILD[type], base = d.cost + (f.clear || 0);
  if (shift === 'night') return { cost: Math.round(base * (1 + NIGHT_PREMIUM)), extra: Math.round(base * NIGHT_PREMIUM), detour: false };
  const detour = type === 'road' && nextToLiveRoad(x, y);
  return { cost: base + (detour ? DETOUR_FEE : 0), extra: detour ? DETOUR_FEE : 0, detour };
}
// Homes within earshot of a set of work sites (rects), counted once each.
function homesNear(rects) {
  const out = [];
  for (const b of G.buildings) {
    if (!BUILD[b.type].cap || b.res <= 0 || b.prog < 1) continue;
    for (const r of rects) {
      const dx = Math.max(r.x - (b.x + b.w - 1), b.x - (r.x + r.w - 1), 0), dy = Math.max(r.y - (b.y + b.h - 1), b.y - (r.y + r.h - 1), 0);
      if (Math.max(dx, dy) <= NOISE_R) { out.push(b); break; }
    }
  }
  return out;
}
function crewSites(shift) {
  const s = [];
  for (const w of G.works) if (w.shift === shift) s.push({ x: w.x, y: w.y, w: 1, h: 1, road: true });
  for (const b of G.buildings) if (b.prog < 1 && !b.waiting && b.type !== 'rubble' && b.shift === shift) s.push(b);
  return s;
}
// How much the crews of one shift disturb the city while they work.
function crewDisturbance(shift) {
  const sites = crewSites(shift);
  if (shift === 'day') {
    let traffic = 0;
    for (const s of sites) if (nextToLiveRoad(s.x, s.y, s.w, s.h)) traffic += s.road ? 1 : 0.25 * s.w * s.h;
    return { traffic, noise: 0, homes: [] };
  }
  const homes = homesNear(sites);
  return { traffic: 0, noise: homes.reduce((a, b) => a + b.res, 0), homes };
}

// ---- construction, in real time ----
// Builders: how many building sites can be worked at once. Roads have their own gangs and all move together.
function builderCount() { const p = G.peakPop || 0; return BUILDERS_START + BUILDER_POP.filter(n => p >= n).length; }
let BUILDERS_START = 3, BUILDER_POP = [50, 160, 300, 600]; // one more at the Village, Town, City and Capital milestones
function sitesWorking() { return G.buildings.filter(b => b.prog < 1 && b.type !== 'rubble' && !b.waiting).length; }
// gs: game seconds that passed (real seconds × speed)
function advanceConstruction(gs) {
  for (const w of G.works.slice()) {
    if (!w.sec) w.sec = w.days === BRIDGE_DAYS ? BRIDGE_SEC : ROAD_SEC;
    w.prog += gs / w.sec;
    if (w.prog >= 1) {
      G.works.splice(G.works.indexOf(w), 1);
      const k = world.i(w.x, w.y); world.rw[k] = 0; world.road[k] = 1; tileChanged(w.x, w.y); dirty = true;
    }
  }
  let free = builderCount();
  for (const b of G.buildings) {
    if (b.prog >= 1 || b.type === 'rubble') continue;
    if (free <= 0) { b.waiting = true; continue; }
    free--; b.waiting = false;
    b.prog = Math.min(1, b.prog + gs / buildSec(b.type));
    if (b.prog >= 1) { dirty = true; sfx('done'); folkBuilt(b); }
  }
}
// seconds of work left on a site at 1x, counting the sites queued ahead of it
function buildLeft(b) { return Math.max(0, (1 - b.prog) * buildSec(b.type)); }
function fmtDur(sec) { sec = Math.ceil(sec); if (sec >= 3600) return `${Math.floor(sec / 3600)}h ${Math.round(sec % 3600 / 60)}m`; return `${Math.floor(sec / 60)}:${String(sec % 60).padStart(2, '0')}`; }

// ---- daily work ----
function crewDay() {
  const shift = shiftOnDay(G.day);
  const live = crewDisturbance(shift);
  R.noisy = shift === 'night' ? live.homes : [];
  // the first time it happens, say what the storm clouds over homes mean
  if (R.noisy.length && !G.seenNoise && isNightHour(hourNow()) && typeof playing !== 'undefined' && playing) {
    G.seenNoise = true;
    notify(`The storm clouds mean a night crew is keeping ${R.noisy.length === 1 ? 'a home' : R.noisy.length + ' homes'} awake. It costs approval; order work near homes by day.`, 'info');
  }
  const before = G.cw.traffic + G.cw.noise;
  G.cw.traffic = G.cw.traffic * 0.93 + live.traffic * 0.07;
  G.cw.noise = G.cw.noise * 0.93 + live.noise * 0.07;
  if (G.cw.traffic < 0.02) G.cw.traffic = 0;
  if (G.cw.noise < 0.05) G.cw.noise = 0;
  if (before + G.cw.traffic + G.cw.noise > 0) dirty = true;
  if (shift !== G.cw.last) { G.cw.last = shift; dirty = true; }
}
// Building progress for one day. Old saves and instant builds have no crew and always work.
function buildProgress(b) {
  const d = Math.max(1, BUILD[b.type].days);
  if (!b.shift) return 1 / d;
  return shiftShare(b.shift, G.day) / d;
}
// how much of game day d (the stretch since the day before) falls in a crew's working hours: a game day is several clock hours long
function shiftShare(shift, d) {
  let n = 0; for (let i = 0; i < 12; i++) if (shiftOnDay(d - 1 + (i + 0.5) / 12) === shift) n++;
  return n / 12;
}

// ---- the city's daily rhythm ----
// How many people are out: quiet at night, busy at the morning and evening rush.
const CROWD_KEYS = [[0, 0.15], [5, 0.12], [6.5, 0.45], [8, 1.15], [9.5, 0.85], [16, 0.9], [17.5, 1.15], [19.5, 0.6], [22, 0.25], [24, 0.15]];
const HEARTH_KEYS = [[0, 0.2], [5.5, 0.3], [7, 1.6], [9, 0.6], [17, 0.6], [19, 1.6], [22, 0.5], [24, 0.2]];
function keyed(keys, h) { for (let i = 1; i < keys.length; i++) { const [h1, v1] = keys[i - 1], [h2, v2] = keys[i]; if (h <= h2) return v1 + (v2 - v1) * (h - h1) / (h2 - h1); } return keys[keys.length - 1][1]; }
const crowdAt = h => keyed(CROWD_KEYS, h);
const hearth = h => keyed(HEARTH_KEYS, h); // chimney smoke for breakfast and supper

// ---- night lighting ----
const DARK_KEYS = [[0, 0.66], [4.5, 0.66], [6, 0.34], [7.3, 0], [16, 0], [17.6, 0.24], [19, 0.55], [24, 0.66]];
function darknessAt(h) {
  for (let i = 1; i < DARK_KEYS.length; i++) {
    const [h1, v1] = DARK_KEYS[i - 1], [h2, v2] = DARK_KEYS[i];
    if (h <= h2) return v1 + (v2 - v1) * (h - h1) / (h2 - h1);
  }
  return 0.66;
}
function tintAt(h, a) {
  // dusk and dawn glow amber-violet; deep night is blue
  const t = clamp(a / 0.55, 0, 1), dusk = [96, 52, 66], night = [14, 18, 50];
  return dusk.map((c, i) => Math.round(c + (night[i] - c) * t)).join(',');
}
const LIGHT_COL = { warm: '255,196,120', lamp: '255,222,150', work: '225,238,255', neon: '255,90,190', lantern: '255,240,180', fire: '255,140,60' };
// Hours counted from noon (0 = 12:00, 6 = 18:00, 12 = midnight, 18 = 06:00) so evening schedules don't wrap.
const fromNoon = h => (h - 12 + 24) % 24;
// 0..1: a light that switches on at `on` and off at `off` (noon-based hours), easing over ~20 minutes.
function lightOn(e, on, off) { return clamp(Math.min((e - on) / 0.35, (off - e) / 0.35), 0, 1); }
// Each building keeps its own routine: some families turn in early, others read past midnight, bakers wake before dawn.
function routine(b, e) {
  const d = BUILD[b.type], r1 = hash2(b.id, 3), r2 = hash2(b.id, 7), r3 = hash2(b.id, 11);
  if (d.night) return lightOn(e, 4.8 + r1 * 0.6, 16 + r2);
  if (d.cap) return b.res > 0 ? Math.max(lightOn(e, 5 + r1 * 1.6, 9.8 + r2 * 4.6), r3 < 0.45 ? lightOn(e, 16.6 + r1, 18.6) : 0) : 0;
  if (b.type === 'chapel') return lightOn(e, 5.2, 17.8 + r1 * 0.5);
  if (d.service === 'health' || d.service === 'safety' || d.service === 'fire' || b.type === 'townhall') return lightOn(e, 5.4 + r1 * 0.5, 18.4);
  // under the twelve-hour day the workshops keep their lamps lit into the evening
  if (d.goods && typeof hasLaw === 'function' && hasLaw('long_day')) return lightOn(e, 5.4 + r1 * 0.8, 12.4 + r2); // past midnight
  if (d.shop || d.office || d.jobs) return lightOn(e, 5.4 + r1 * 0.8, 8.8 + r2 * 2.4);
  return 0;
}
function collectLights(h, x0, x1, y0, y1) {
  const L = [], e = fromNoon(h), add = (x, y, r, cut, col, glow, f = 1) => { if (f > 0.01) L.push({ x, y, r, cut: cut * f, col, glow: glow * f }); };
  for (const b of G.buildings) {
    if (b.x + b.w < x0 - 2 || b.x > x1 + 2 || b.y > y1 + 2 || b.y + b.h < y0 - 2) continue;
    const cx = b.x * T + b.w * T / 2, cy = (b.y + b.h * 0.6) * T, size = Math.sqrt(b.w * b.h);
    if (b.burn > 0) { add(cx, cy, 34 * size, 1, 'fire', 0.55, 0.85 + 0.15 * Math.sin(R.time * 9 + b.id)); continue; }
    if (b.prog < 1) {
      if (b.shift === 'night') add(cx, cy, 26 + 8 * size, 0.95, 'work', 0.35, lightOn(e, 6, 18));
      continue;
    }
    if (!b.active) continue;
    const d = BUILD[b.type], f = routine(b, e);
    if (d.night) add(cx, cy, 24 * size, 0.9, 'neon', 0.4, f);
    else if (d.cap) add(cx, cy, 12 + 8 * size, 0.82, 'warm', 0.3, f);
    else if (b.type === 'chapel') add(cx, cy, 30, 0.85, 'lantern', 0.4, f);
    else add(cx, cy, (d.service ? 14 : 12) + 8 * size, d.service ? 0.75 : 0.6, 'warm', d.service ? 0.25 : 0.18, f);
  }
  for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) {
    const k = world.i(x, y), r = hash2(x * 5, y * 11);
    if (world.road[k] && world.conn[k] && r < 0.16) add(x * T + 8, y * T + 8, 20, 0.62, 'lamp', 0.16, lightOn(e, 5.2 + r * 3, 18.1 + r * 3));
  }
  borderLights(add, e);
  for (const w of G.works) if (w.shift === 'night' && w.x >= x0 && w.x <= x1 && w.y >= y0 && w.y <= y1) add(w.x * T + 8, w.y * T + 8, 22, 0.9, 'work', 0.3, lightOn(e, 6, 18));
  for (const t of campSpots().tents) if (t.fire) add(t.x + 4, t.y + 7, 30, 0.95, 'fire', 0.45, 0.85 + 0.15 * Math.sin(R.time * 7));
  for (const l of lawSpots()) if (l.kind === 'soup') add(l.x + 15, l.y + 3, 34, 0.9, 'warm', 0.35, lightOn(e, 5.6, 9.5));
  return L;
}
// Colour of the light through the day: cool dawn, clear noon, golden afternoon, red dusk.
const GRADE_KEYS = [
  [0, [0, 0, 0, 0]], [5.2, [120, 110, 190, 0.10]], [6.3, [255, 165, 120, 0.16]], [8, [255, 210, 160, 0.07]], [10, [255, 240, 210, 0]],
  [13.5, [255, 230, 180, 0]], [15.3, [255, 196, 110, 0.09]], [16.9, [255, 150, 70, 0.17]], [18.1, [220, 95, 100, 0.16]], [19.7, [90, 70, 150, 0]], [24, [0, 0, 0, 0]],
];
function gradeAt(h) {
  for (let i = 1; i < GRADE_KEYS.length; i++) {
    const [h1, c1] = GRADE_KEYS[i - 1], [h2, c2] = GRADE_KEYS[i];
    if (h <= h2) { const t = (h - h1) / (h2 - h1); return c1.map((v, j) => v + (c2[j] - v) * t); }
  }
  return [0, 0, 0, 0];
}
function drawNight(ctx, camX, camY, x0, x1, y0, y1) {
  const h = hourNow(), a = darknessAt(h), gr = gradeAt(h);
  const W = R.cv.width, H = R.cv.height;
  if (gr[3] > 0.005) {
    ctx.save(); ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.fillStyle = `rgba(${gr.slice(0, 3).map(Math.round).join(',')},${gr[3]})`; ctx.fillRect(0, 0, W, H);
    ctx.restore();
  }
  if (a <= 0.01) return;
  const z = R.zoom * R.dpr;
  if (!R.nc || R.nc.width !== W || R.nc.height !== H) { R.nc = newCanvas(W, H); R.nx = R.nc.getContext('2d'); }
  const n = R.nx, lights = collectLights(h, x0, x1, y0, y1), lit = clamp(a / 0.35, 0, 1);
  n.globalCompositeOperation = 'source-over'; n.clearRect(0, 0, W, H);
  n.fillStyle = `rgba(${tintAt(h, a)},${a})`; n.fillRect(0, 0, W, H);
  n.globalCompositeOperation = 'destination-out';
  for (const l of lights) {
    const sx = (l.x - camX) * z, sy = (l.y - camY) * z, r = l.r * z;
    const g = n.createRadialGradient(sx, sy, 0, sx, sy, r);
    g.addColorStop(0, `rgba(0,0,0,${l.cut * lit})`); g.addColorStop(0.55, `rgba(0,0,0,${l.cut * lit * 0.45})`); g.addColorStop(1, 'rgba(0,0,0,0)');
    n.fillStyle = g; n.fillRect(sx - r, sy - r, r * 2, r * 2);
  }
  ctx.save(); ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.drawImage(R.nc, 0, 0);
  ctx.globalCompositeOperation = 'lighter';
  for (const l of lights) {
    const sx = (l.x - camX) * z, sy = (l.y - camY) * z, r = l.r * z * 0.7;
    const g = ctx.createRadialGradient(sx, sy, 0, sx, sy, r);
    g.addColorStop(0, `rgba(${LIGHT_COL[l.col]},${l.glow * lit})`); g.addColorStop(1, `rgba(${LIGHT_COL[l.col]},0)`);
    ctx.fillStyle = g; ctx.fillRect(sx - r, sy - r, r * 2, r * 2);
  }
  ctx.restore();
}

// ---- road works on the map ----
function drawWorks(ctx, x0, x1, y0, y1, running) {
  const shift = shiftNow();
  for (const w of G.works) {
    if (w.x < x0 || w.x > x1 || w.y < y0 || w.y > y1) continue;
    const px = w.x * T, py = w.y * T, water = world.ter[world.i(w.x, w.y)] === TER.WATER, on = w.shift === shift;
    ctx.fillStyle = water ? '#8a6a44' : '#b49468'; ctx.fillRect(px + 1, py + 1, 14, 14);
    ctx.fillStyle = water ? '#6e5234' : '#9a7a52';
    for (let i = 0; i < 6; i++) ctx.fillRect(px + 2 + Math.floor(hash2(w.x * 7 + i, w.y) * 11), py + 2 + Math.floor(hash2(w.y * 5, w.x + i) * 11), 2, 1);
    // finished part of the surface
    const done = Math.floor(14 * w.prog);
    if (done > 0) { ctx.fillStyle = water ? '#a07a4c' : '#9c9488'; ctx.fillRect(px + 1, py + 15 - done, 14, done); }
    // cones, with a barrier facing any live road
    const cone = (cx, cy) => { ctx.fillStyle = '#e8733a'; ctx.fillRect(cx, cy, 3, 3); ctx.fillRect(cx + 1, cy - 1, 1, 1); ctx.fillStyle = '#fff4e6'; ctx.fillRect(cx, cy + 1, 3, 1); };
    cone(px + 1, py + 2); cone(px + 12, py + 11);
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const xx = w.x + dx, yy = w.y + dy; if (!world.inb(xx, yy) || !world.road[world.i(xx, yy)]) continue;
      const bx = dx === 1 ? px + 14 : dx === -1 ? px : px + 2, by = dy === 1 ? py + 14 : dy === -1 ? py : py + 2;
      const bw = dx ? 2 : 12, bh = dx ? 12 : 2;
      ctx.fillStyle = '#f2c94c'; ctx.fillRect(bx, by, bw, bh);
      ctx.fillStyle = '#3a2a1a'; for (let i = 0; i < 12; i += 4) dx ? ctx.fillRect(bx, by + i, bw, 2) : ctx.fillRect(bx + i, by, 2, bh);
    }
    if (on && running && Math.random() < 0.05) emit(px + rnd(3, 13), py + rnd(4, 12), 'dust');
  }
}
