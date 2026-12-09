'use strict';
// ---------- Rendering ----------
const R = {
  cv: null, ctx: null, zoom: 3, camX: 0, camY: 0, w: 0, h: 0, dpr: 1,
  terrain: null, tctx: null, time: 0, particles: [], agents: [], clouds: [], overlay: null, cloudImg: null,
};
function initRender() {
  R.cv = document.getElementById('view'); R.ctx = R.cv.getContext('2d');
  R.terrain = newCanvas(MAP_W * T, MAP_H * T); R.tctx = R.terrain.getContext('2d');
  // soft cloud shadow
  const c = newCanvas(160, 80), x = c.getContext('2d');
  for (const [cx, cy, r] of [[50, 42, 32], [85, 36, 38], [118, 44, 28], [80, 52, 30]]) {
    const g = x.createRadialGradient(cx, cy, 2, cx, cy, r); g.addColorStop(0, 'rgba(20,40,30,0.55)'); g.addColorStop(1, 'rgba(20,40,30,0)');
    x.fillStyle = g; x.fillRect(0, 0, 160, 80);
  }
  R.cloudImg = c;
  R.clouds = Array.from({ length: 6 }, () => ({ x: rnd(0, MAP_W * T), y: rnd(0, MAP_H * T), s: rnd(1.2, 2.2), v: rnd(3, 6) }));
  resize();
  window.addEventListener('resize', resize);
}
function resize() {
  R.dpr = Math.min(2, window.devicePixelRatio || 1);
  R.w = window.innerWidth; R.h = window.innerHeight;
  R.cv.width = Math.round(R.w * R.dpr); R.cv.height = Math.round(R.h * R.dpr);
  R.cv.style.width = R.w + 'px'; R.cv.style.height = R.h + 'px';
  clampCam();
}
function centerOn(tx, ty) { R.camX = tx * T - R.w / R.zoom / 2; R.camY = ty * T - R.h / R.zoom / 2; clampCam(); }
function clampCam() {
  const vw = R.w / R.zoom, vh = R.h / R.zoom, m = 4 * T;
  R.camX = clamp(R.camX, -m, Math.max(-m, MAP_W * T - vw + m));
  R.camY = clamp(R.camY, -m - 40, Math.max(-m, MAP_H * T - vh + m + 60));
}
function setZoom(z, sx, sy) {
  z = clamp(z, 2, 5); if (z === R.zoom) return;
  sx = sx ?? R.w / 2; sy = sy ?? R.h / 2;
  const wx = R.camX + sx / R.zoom, wy = R.camY + sy / R.zoom;
  R.zoom = z; R.camX = wx - sx / z; R.camY = wy - sy / z; clampCam();
}
const screenToWorld = (sx, sy) => [R.camX + sx / R.zoom, R.camY + sy / R.zoom];

// ---- terrain baking ----
function bakeTile(x, y) {
  if (!world.inb(x, y)) return;
  const c = R.tctx, k = world.i(x, y), px = x * T, py = y * T, t = world.ter[k];
  const v = Math.floor(hash2(x, y) * 8);
  if (bakeBorderTile(c, x, y, px, py, k, v)) return;
  if (t === TER.WATER) {
    c.drawImage(SPRITES.water[world.depth[k]][v & 3], px, py);
    const land = (xx, yy) => world.inb(xx, yy) && world.ter[world.i(xx, yy)] !== TER.WATER;
    c.fillStyle = '#d9f0fb';
    if (land(x, y - 1)) c.fillRect(px, py, 16, 1);
    if (land(x, y + 1)) c.fillRect(px, py + 15, 16, 1);
    if (land(x - 1, y)) c.fillRect(px, py, 1, 16);
    if (land(x + 1, y)) c.fillRect(px + 15, py, 1, 16);
  } else if (t === TER.SAND) c.drawImage(SPRITES.sand[v & 3], px, py);
  else c.drawImage(SPRITES.grass[world.pal[k]][v], px, py);
  if (world.road[k]) c.drawImage((t === TER.WATER ? SPRITES.bridge : SPRITES.road)[world.roadMask(x, y)], px, py);
}
function bakeAll() { for (let y = 0; y < MAP_H; y++) for (let x = 0; x < MAP_W; x++) bakeTile(x, y); }
function tileChanged(x, y) { bakeTile(x, y); bakeTile(x + 1, y); bakeTile(x - 1, y); bakeTile(x, y + 1); bakeTile(x, y - 1); }

// ---- agents (walking citizens) ----
function updateAgents(dt) {
  const want = Math.floor(Math.min(90, Math.floor((S.pop || 0) / 4)) * crowdAt(hourNow()));
  if (R.agents.length < want && Math.random() < 0.2 && G.folk && Math.random() < 0.3) {
    const w = folkWalker();
    if (w) {
      const { f, tile: [x, y] } = w, spr = folkSprite(f);
      const a = { x: x * T + 8, y: y * T + 8, tx: x, ty: y, px: -1, py: -1, spr, robe: false, off: rnd(-3, 3), sp: f.old ? rnd(8, 12) : rnd(13, 18), ph: rnd(0, 6), dir: 'front',
        name: f.name, faction: f.faction, years: f.years, folk: f.id, emote: 0, emoteT: rnd(3, 9), id: Math.random() };
      a.goal = pickGoal(a); a.goalT = 0; R.agents.push(a);
    }
  } else if (R.agents.length < want && Math.random() < 0.2) {
    const roads = [];
    for (let i = 0; i < 40; i++) { const k = rndi(0, world.road.length - 1); if (world.road[k] && world.conn[k]) { roads.push(k); break; } }
    if (roads.length) {
      const k = roads[0], x = k % MAP_W, y = (k / MAP_W) | 0;
      const robe = cultLive() && Math.random() < G.dark.cult.influence / 160;
      const spr = robe ? pick(SPRITES.cultist) : pick(SPRITES.cit), age = spr.look.age;
      R.agents.push({ x: x * T + 8, y: y * T + 8, tx: x, ty: y, px: -1, py: -1, spr, robe, off: rnd(-3, 3), sp: robe ? rnd(9, 13) : age === 'old' ? rnd(8, 12) : rnd(13, 20), ph: rnd(0, 6), dir: 'front',
        name: randName(), faction: age === 'kid' ? 'families' : pickFaction(), years: age === 'kid' ? rndi(6, 13) : age === 'old' ? rndi(64, 86) : rndi(18, 58), emote: 0, emoteT: rnd(4, 14), id: Math.random() });
      const na = R.agents[R.agents.length - 1]; if (!robe && Math.random() < 0.65) { na.goal = pickGoal(na); na.goalT = 0; }
    }
  }
  if (R.agents.length > want + 2) { const i = R.agents.findIndex(a => !a.folk && UI.selCit !== a); R.agents.splice(i >= 0 ? i : R.agents.length - 1, 1); }
  for (let i = R.agents.length - 1; i >= 0; i--) {
    const a = R.agents[i];
    if (!world.road[world.i(a.tx, a.ty)] || (a.robe && !cultLive())) { if (UI.selCit === a) UI.selCit = null; R.agents.splice(i, 1); continue; }
    // now and then a citizen shows how they feel
    if (dt > 0) {
      a.emoteT -= dt;
      if (a.emoteT <= 0) {
        const m = a.robe ? 80 : G.fap[a.faction];
        a.emote = m >= 62 ? 'heart' : m < 38 ? 'grump' : 0;
        a.emoteShow = a.emote ? 2.2 : 0; a.emoteT = rnd(8, 22);
        const talking = R.agents.filter(o => o.say).length;
        if (!a.robe && talking < 4 && Math.random() < (a.folk ? 0.7 : 0.4)) { const line = sayLine(a); if (line) { a.say = { text: line, t: 3.4 }; a.emoteShow = 0; } }
      }
      if (a.emoteShow > 0) a.emoteShow -= dt;
      if (a.say && (a.say.t -= dt) <= 0) a.say = null;
      if (a.goal) a.goalT += dt;
    }
    const gx = a.tx * T + 8, gy = a.ty * T + 8, dx = gx - a.x, dy = gy - a.y, d = Math.hypot(dx, dy);
    const step = a.sp * dt;
    if (d <= step) {
      a.x = gx; a.y = gy;
      const opts = [[1, 0], [-1, 0], [0, 1], [0, -1]].map(([ox, oy]) => [a.tx + ox, a.ty + oy]).filter(([x, y]) => world.inb(x, y) && world.road[world.i(x, y)] && world.conn[world.i(x, y)]);
      let next = opts.filter(([x, y]) => !(x === a.px && y === a.py));
      if (!next.length) next = opts;
      if (!next.length) { R.agents.splice(i, 1); continue; }
      if (a.goal && a.tx === a.goal.x && a.ty === a.goal.y) {
        // arrived: go inside, or find somewhere else to be
        a.goal = null;
        if (UI.selCit !== a && !(UI.selFolk && UI.selFolk.id === a.folk) && Math.random() < 0.6) { R.agents.splice(i, 1); continue; }
        if (Math.random() < 0.5) { a.goal = pickGoal(a); a.goalT = 0; }
      }
      if (a.goal && a.goalT > 90) a.goal = null;
      let n;
      if (a.goal && Math.random() < 0.8) { const dist = ([x, y]) => Math.abs(x - a.goal.x) + Math.abs(y - a.goal.y); n = next.slice().sort((p, q) => dist(p) - dist(q))[0]; }
      else n = pick(next); a.px = a.tx; a.py = a.ty; a.tx = n[0]; a.ty = n[1];
    } else { a.x += dx / d * step; a.y += dy / d * step; a.dir = Math.abs(dx) > Math.abs(dy) ? (dx < 0 ? 'sideL' : 'side') : (dy < 0 ? 'back' : 'front'); }
  }
}
// ---- particles ----
function emit(x, y, kind) {
  if (R.particles.length > 600) return;
  if (kind === 'smoke') R.particles.push({ x, y, vx: rnd(2, 6), vy: rnd(-9, -6), life: 0, max: rnd(2.5, 4), s: rnd(2, 3), g: 1.2, col: [rndi(170, 200), rndi(170, 200), rndi(170, 200)] });
  else if (kind === 'chim') R.particles.push({ x, y, vx: rnd(1, 3), vy: rnd(-5, -3), life: 0, max: rnd(1.6, 2.4), s: 1.5, g: 0.8, col: [215, 215, 210] });
  else if (kind === 'fire') R.particles.push({ x, y, vx: rnd(-3, 3), vy: rnd(-16, -9), life: 0, max: rnd(0.5, 1), s: rnd(2, 3), g: -0.5, col: pick([[255, 190, 60], [245, 120, 40], [255, 230, 120]]) });
  else if (kind === 'dust') R.particles.push({ x, y, vx: rnd(-6, 6), vy: rnd(-8, -2), life: 0, max: rnd(0.4, 0.8), s: 2, g: 0.5, col: [190, 160, 110] });
}
function updateParticles(dt, simRunning) {
  for (const b of G.buildings) {
    if (b.burn > 0) {
      if (Math.random() < dt * 30) emit(b.x * T + rnd(2, b.w * T - 2), b.y * T + rnd(0, b.h * T * 0.6), 'fire');
      if (Math.random() < dt * 8) emit(b.x * T + rnd(4, b.w * T - 4), b.y * T, 'smoke');
      continue;
    }
    if (!simRunning) continue;
    if (b.prog < 1) { if (!b.waiting && b.type !== 'rubble' && Math.random() < dt * 2) emit(b.x * T + rnd(2, b.w * T), (b.y + b.h) * T - 3, 'dust'); continue; }
    if (!b.active) continue;
    const sp = spriteFor(b);
    if (sp.smoke) for (const [sx, sy] of sp.smoke) if (Math.random() < dt * 5) emit(b.x * T + sx, b.y * T - sp.up + sy, 'smoke');
    if (sp.chim && (b.type !== 'house' || (b.level === 1 && b.res > 0)) && Math.random() < dt * 0.6 * hearth(hourNow())) emit(b.x * T + sp.chim[0], b.y * T - sp.up + sp.chim[1], 'chim');
  }
  for (let i = R.particles.length - 1; i >= 0; i--) {
    const p = R.particles[i]; p.life += dt;
    if (p.life >= p.max) { R.particles.splice(i, 1); continue; }
    p.x += p.vx * dt; p.y += p.vy * dt; p.s += p.g * dt;
  }
}

// ---- drawing ----
function draw(dt, simRunning) {
  R.time += dt;
  const ctx = R.ctx, z = R.zoom * R.dpr;
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.imageSmoothingEnabled = false;
  ctx.fillStyle = '#3679bb'; ctx.fillRect(0, 0, R.cv.width, R.cv.height);
  const camX = Math.round(R.camX * z) / z, camY = Math.round(R.camY * z) / z;
  ctx.setTransform(z, 0, 0, z, -camX * z, -camY * z);
  const vw = R.w / R.zoom, vh = R.h / R.zoom;
  if (simRunning) updateTrain(dt * UI.speed);
  drawOutside(ctx, camX, camY, vw, vh);
  // terrain
  const sx = clamp(Math.floor(camX), 0, MAP_W * T), sy = clamp(Math.floor(camY), 0, MAP_H * T);
  const ex = clamp(Math.ceil(camX + vw) + 1, 0, MAP_W * T), ey = clamp(Math.ceil(camY + vh) + 1, 0, MAP_H * T);
  if (ex > sx && ey > sy) ctx.drawImage(R.terrain, sx, sy, ex - sx, ey - sy, sx, sy, ex - sx, ey - sy);
  const x0 = Math.max(0, Math.floor(camX / T) - 2), x1 = Math.min(MAP_W - 1, Math.ceil((camX + vw) / T) + 2);
  const y0 = Math.max(0, Math.floor(camY / T) - 1), y1 = Math.min(MAP_H - 1, Math.ceil((camY + vh) / T) + 4);
  // water glints
  ctx.fillStyle = 'rgba(230,248,255,0.85)';
  for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) {
    const k = world.i(x, y); if (world.ter[k] !== TER.WATER || world.road[k]) continue;
    const h = hash2(x, y), ph = (R.time * 0.6 + h * 10) % 4;
    if (ph < 0.5) { const gx = x * T + Math.floor(h * 12) + 1, gy = y * T + Math.floor(hash2(y, x) * 12) + 2; ctx.fillRect(gx, gy, ph < 0.25 ? 2 : 3, 1); }
  }
  // overlay
  const ov = R.overlay || UI.autoOverlay();
  if (ov) drawOverlay(ctx, ov, x0, x1, y0, y1);
  drawWorks(ctx, x0, x1, y0, y1, simRunning);
  drawTrain(ctx);
  // y-sorted drawables
  const list = [];
  for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) {
    const o = world.obj[world.i(x, y)]; if (!o) continue;
    list.push({ y: y * T + 15, k: 0, x, ty: y, o });
  }
  for (const b of G.buildings) {
    if (b.x + b.w < x0 - 1 || b.x > x1 + 1 || b.y > y1 + 1 || b.y + b.h < y0) continue;
    list.push({ y: (b.y + b.h) * T - 1, k: 1, b });
  }
  for (const a of R.agents) if (a.x > camX - 16 && a.x < camX + vw + 16 && a.y > camY - 16 && a.y < camY + vh + 32) list.push({ y: a.y + 3, k: 2, a });
  if (G.dark && G.dark.seceded && G.dark.siege > 0) {
    for (const t of siegeCamp()) list.push({ y: t.y + 15, k: 3, t });
    for (const sd of siegeGuards()) list.push({ y: sd.y, k: 4, sd });
  }
  for (const t of campSpots().tents) list.push({ y: t.y + 15, k: 7, t });
  for (const g of campSpots().graves) list.push({ y: g.y + 9, k: 8, g });
  for (const l of lawSpots()) list.push({ y: l.y + (l.h || 8), k: 9, l });
  borderDrawables(list, camX, camY, vw, vh);
  list.sort((p, q) => p.y - q.y || p.k - q.k);
  for (const d of list) {
    if (d.k === 0) drawObj(ctx, d.x, d.ty, d.o);
    else if (d.k === 1) drawBuilding(ctx, d.b);
    else if (d.k === 3) drawTent(ctx, d.t);
    else if (d.k === 7) drawCampItem(ctx, d.t, simRunning);
    else if (d.k === 8) ctx.drawImage(SPRITES.grave[d.g.v], d.g.x, d.g.y);
    else if (d.k === 9) drawLawItem(ctx, d.l, simRunning);
    else if (d.k === 4) ctx.drawImage(d.sd.spr[d.sd.f], d.sd.x - 7, d.sd.y - 17);
    else if (d.k === 5 || d.k === 6) drawBorderItem(ctx, d);
    else {
      const a = d.a, moving = simRunning, f = moving ? 1 + (Math.floor(R.time * 6 + a.ph) % 2) : 0;
      const ax = Math.round(a.x + a.off * (a.ty === a.py ? 0 : 1)), ay = Math.round(a.y + a.off * (a.tx === a.px ? 0 : 1));
      if (UI.selCit === a || (UI.selFolk && a.folk === UI.selFolk.id)) { ctx.fillStyle = 'rgba(255,243,176,0.85)'; ctx.fillRect(ax - 5, ay + 1, 10, 2); ctx.fillRect(ax - 4, ay, 8, 4); }
      else if (UI.hoverCit === a) { ctx.fillStyle = 'rgba(255,255,255,0.5)'; ctx.fillRect(ax - 4, ay + 1, 8, 2); }
      ctx.drawImage(a.spr[a.dir || 'front'][f], ax - 7, ay - 17);
      if (a.folk) { ctx.fillStyle = '#2a1c12'; ctx.fillRect(ax - 2, ay - 22, 4, 3); ctx.fillRect(ax - 1, ay - 23, 2, 5); ctx.fillStyle = '#f2c94c'; ctx.fillRect(ax - 1, ay - 22, 2, 3); }
      a.sx = ax; a.sy = ay;
    }
  }
  // particles
  for (const p of R.particles) {
    const t = p.life / p.max, a = (1 - t) * 0.85;
    ctx.fillStyle = `rgba(${p.col[0]},${p.col[1]},${p.col[2]},${a})`;
    const s = Math.max(1, Math.round(p.s)); ctx.fillRect(Math.round(p.x - s / 2), Math.round(p.y - s / 2), s, s);
  }
  drawNight(ctx, camX, camY, x0, x1, y0, y1);
  // status markers
  const blink = Math.floor(R.time * 1.2) % 3 === 0;
  if (blink && R.noisy && R.noisy.length && isNightHour(hourNow())) for (const b of R.noisy) {
    if (!G.buildings.includes(b) || b.x + b.w < x0 || b.x > x1 || b.y > y1 + 2 || b.y + b.h < y0) continue;
    const sp = spriteFor(b); bubble(ctx, b.x * T + b.w * T / 2, b.y * T - sp.up - 2, 'grump', true);
  }
  for (const b of G.buildings) {
    if (b.x + b.w < x0 || b.x > x1 || b.y > y1 + 2 || b.y + b.h < y0) continue;
    const sp = spriteFor(b), cx = b.x * T + b.w * T / 2, top = b.y * T - sp.up - 4;
    if (b.prog < 1) {
      ctx.fillStyle = '#2a1c12'; ctx.fillRect(cx - 10, top + 2, 20, 4);
      ctx.fillStyle = b.waiting ? '#9aa3b0' : '#f2c94c'; ctx.fillRect(cx - 9, top + 3, Math.max(1, Math.round(18 * b.prog)), 2);
      if (b.type !== 'rubble' && R.zoom >= 1.5) {
        const label = b.waiting ? 'waiting' : fmtDur(buildLeft(b) / Math.max(1, UI.speed || 1));
        ctx.font = '6px monospace'; ctx.textAlign = 'center'; ctx.textBaseline = 'bottom';
        ctx.fillStyle = '#2a1c12'; ctx.fillText(label, cx + 0.5, top + 1.5); ctx.fillStyle = b.waiting ? '#c9cfd8' : '#fff4cf'; ctx.fillText(label, cx, top + 1);
      }
    } else if (!b.conn && b.type !== 'rubble') bubble(ctx, cx, top, 'road', true);
  }
  for (const a of R.agents) if (a.say && a.sx !== undefined) speech(ctx, a.sx, a.sy - (a.folk ? 24 : 18) + (a.spr.look.age === 'kid' ? 3 : 0), a.say.text, a.folk);
  for (const a of R.agents) if (a.emoteShow > 0 && !a.say && a.sx !== undefined) bubble(ctx, a.sx, a.sy - 17 + (a.spr.look.age === 'kid' ? 3 : 0), a.emote, false);
  for (const p of G.petitions) {
    const b = BMAP.get(p.anchor); if (!b) continue;
    const sp = spriteFor(b); const def = PETITIONS.find(d => d.key === p.key);
    bubble(ctx, b.x * T + b.w * T / 2, b.y * T - sp.up - 2 + Math.round(Math.sin(R.time * 3) * 1.5), def.icon, false);
  }
  UI.drawPreview(ctx);
  // clouds
  ctx.globalAlpha = 0.16;
  for (const c of R.clouds) {
    if (simRunning) c.x += c.v * dt;
    if (c.x > MAP_W * T + 200) { c.x = -320; c.y = rnd(0, MAP_H * T); }
    ctx.drawImage(R.cloudImg, c.x, c.y, 160 * c.s, 80 * c.s);
  }
  ctx.globalAlpha = 1;
}
function drawObj(ctx, x, y, o) {
  const h = hash2(x * 3, y * 7);
  let img;
  if (o === OBJ.OAK) img = SPRITES.trees.oak[Math.floor(h * 3)];
  else if (o === OBJ.PINE) img = SPRITES.trees.pine[Math.floor(h * 2)];
  else if (o === OBJ.BLOSSOM) img = SPRITES.trees.blossom[0];
  else if (o === OBJ.AUTUMN) img = SPRITES.trees.autumn[0];
  else if (o === OBJ.BUSH) img = SPRITES.bush[Math.floor(h * 3)];
  else img = SPRITES.rock[Math.floor(h * 2)];
  const ox = Math.round((h - 0.5) * 4);
  const tall = o !== OBJ.BUSH && o !== OBJ.ROCK;
  ctx.drawImage(img, x * T + 8 - (tall ? 10 : 7) + ox, y * T + 16 - (tall ? 28 : 10));
}
function drawBuilding(ctx, b) {
  const sp = spriteFor(b), px = b.x * T, py = b.y * T - sp.up;
  const hov = UI.hoverB === b || UI.selected === b;
  if (b.burn > 0) { ctx.filter = 'brightness(0.65) sepia(0.5)'; }
  ctx.drawImage(sp.img, px, py);
  ctx.filter = 'none';
  if (b.prog >= 1 && b.type === 'wind') {
    const [hx, hy] = sp.hub, a = b.active ? R.time * 3 + b.id : b.id;
    ctx.save(); ctx.translate(px + hx + 0.5, py + hy + 0.5); ctx.rotate(a); for (let i = 0; i < 3; i++) { ctx.rotate(Math.PI * 2 / 3); ctx.fillStyle = '#2a1c12'; ctx.fillRect(-1.1, -11, 2.2, 11); ctx.fillStyle = '#ffffff'; ctx.fillRect(-0.6, -10.5, 1.2, 10); } ctx.restore();
    ctx.fillStyle = '#c8c6be'; ctx.fillRect(px + hx - 1, py + hy - 1, 3, 3);
  }
  if (sp.flag && b.prog >= 1) {
    // the Republic's red and white, or the city's own black and gold once it breaks away
    const [fx, fy] = sp.flag, w = Math.sin(R.time * 4) > 0 ? 1 : 0;
    const own = b.type === 'barracks' || (G.dark && G.dark.seceded && b.type === 'townhall');
    const lantern = G.dark && G.dark.cult.allied && cultLive() && b.type === 'townhall';
    const c1 = lantern ? '#efece4' : own ? '#2a2a2a' : '#d94a4a', c2 = lantern ? '#fff2b0' : own ? '#e8b44a' : '#f6efe2';
    ctx.fillStyle = '#2a1c12'; ctx.fillRect(px + fx + 1, py + fy - 1, 7, 6);
    ctx.fillStyle = c1; ctx.fillRect(px + fx + 1, py + fy, 6, 2 + w); ctx.fillStyle = c2; ctx.fillRect(px + fx + 1, py + fy + 2 + w, 6, 2 - w);
  }
  if (b.active && sp.glow) {
    // pulsing neon sign
    const [gx, gy, gw, gh] = sp.glow, a = 0.18 + 0.14 * Math.sin(R.time * 5 + b.id);
    ctx.globalCompositeOperation = 'lighter'; ctx.fillStyle = `rgba(${sp.glowCol || '255,80,180'},${a})`;
    ctx.fillRect(px + gx - 2, py + gy - 2, gw + 4, gh + 4); ctx.globalCompositeOperation = 'source-over';
  }
  if (sp.lantern && b.prog >= 1) {
    const [lx, ly] = sp.lantern, a = 0.25 + 0.15 * Math.sin(R.time * 2);
    ctx.globalCompositeOperation = 'lighter'; ctx.fillStyle = `rgba(255,240,180,${a})`;
    ctx.fillRect(px + lx - 4, py + ly - 4, 8, 8); ctx.fillRect(px + lx - 2, py + ly - 6, 4, 12); ctx.globalCompositeOperation = 'source-over';
  }
  if (hov) {
    ctx.strokeStyle = UI.selected === b ? '#fff3b0' : 'rgba(255,255,255,0.7)'; ctx.lineWidth = 1 / R.zoom * 2;
    ctx.strokeRect(b.x * T + 0.5, b.y * T + 0.5, b.w * T - 1, b.h * T - 1);
  }
}
// Republic army tents along the railway during a siege.
function siegeCamp() {
  const out = [];
  for (let i = 0; i < 14; i++) {
    const h = hash2(i * 13, 7), tx = 1 + (i % 4) * 2 + Math.floor(h * 2), ty = ENTRY.y - 9 + Math.floor(i / 4) * 5 + Math.floor(hash2(i, 3) * 3) + (i % 2 ? 1 : 0);
    if (!world.inb(tx, ty) || world.road[world.i(tx, ty)] || world.ter[world.i(tx, ty)] !== TER.GRASS && world.ter[world.i(tx, ty)] !== TER.SAND || world.bid[world.i(tx, ty)] >= 0) continue;
    out.push({ x: tx * T - 2, y: ty * T, v: i % 3 });
  }
  return out;
}
function drawTent(ctx, t) { ctx.drawImage(SPRITES.tent[t.v], t.x, t.y); }
// The homeless camp by the station: a tent for every few people without a home, and a fire once it's a crowd.
// Graves from the town's hard choices sit across the road from it, and stay.
const CAMP = { t: -9, tents: [], graves: [] };
function campFree(x, y) {
  if (!world.inb(x, y)) return false; const k = world.i(x, y), t = world.ter[k];
  return (t === TER.GRASS || t === TER.SAND) && !world.road[k] && world.bid[k] < 0 && !world.obj[k] && !world.isStation(x, y);
}
function campSpots() {
  if (R.time - CAMP.t < 2 && CAMP.n === G.camp && CAMP.g === (G.graves || 0)) return CAMP;
  CAMP.t = R.time; CAMP.n = G.camp; CAMP.g = G.graves || 0; CAMP.tents = []; CAMP.graves = [];
  const near = (cx, cy, r) => { const out = []; for (let y = cy - r; y <= cy + r; y++) for (let x = cx - r; x <= cx + r; x++) out.push([x, y, Math.hypot(x - cx, (y - cy) * 1.4) + hash2(x, y) * 1.2]); return out.sort((a, b) => a[2] - b[2]); };
  const gx = world.rail ? STATION.x + 3 : 2;
  const want = G.camp > 0 ? Math.min(14, Math.ceil(G.camp / 4)) : 0;
  for (const [x, y] of near(gx + 2, ENTRY.y + 3, 6)) {
    if (CAMP.tents.length >= want) break;
    if (!campFree(x, y) || CAMP.tents.some(t => Math.abs(t.tx - x) < 2 && Math.abs(t.ty - y) < 1)) continue;
    CAMP.tents.push({ tx: x, ty: y, x: x * T - 2 + Math.round(hash2(x, 9) * 4 - 2), y: y * T, v: Math.floor(hash2(x, y) * 3) });
  }
  if (CAMP.tents.length >= 3) { const t = CAMP.tents[1]; CAMP.tents.push({ fire: true, x: t.x + 22, y: t.y + 4, tx: t.tx + 1, ty: t.ty }); }
  const ng = Math.min(30, G.graves || 0);
  for (const [x, y] of near(gx + 2, ENTRY.y - 4, 5)) {
    if (CAMP.graves.length >= ng) break;
    if (!campFree(x, y)) continue;
    for (const ox of [0, 8]) if (CAMP.graves.length < ng) CAMP.graves.push({ x: x * T + ox, y: y * T + 4 + (ox ? 2 : 0), v: (x + y + ox) % 3 === 0 ? 1 : 0 });
  }
  return CAMP;
}
function drawCampItem(ctx, t, running) {
  if (!t.fire) { ctx.drawImage(SPRITES.campTent[t.v], t.x, t.y); return; }
  // a cooking fire: two logs and a flicker; it glows after dark
  ctx.fillStyle = '#4a3020'; ctx.fillRect(t.x, t.y + 9, 8, 2); ctx.fillStyle = '#6a4a30'; ctx.fillRect(t.x + 1, t.y + 8, 6, 1);
  const f = Math.floor(R.time * 8) % 3;
  ctx.fillStyle = '#f59e3a'; ctx.fillRect(t.x + 2, t.y + 5 + (f === 1 ? 1 : 0), 4, 3); ctx.fillStyle = '#ffe08a'; ctx.fillRect(t.x + 3, t.y + 6 + (f === 2 ? 1 : 0), 2, 2);
  if (running && Math.random() < 0.05) emit(t.x + 4, t.y + 4, 'chim');
}
// What the laws look like: a soup kitchen by the town hall, fences round the leased parks, a barrier at the station.
const LAWV = { t: -9, key: '', items: [] };
function lawSpots() {
  if (!G.laws) return [];
  const key = [hasLaw('common_table'), hasLaw('lease_commons'), hasLaw('common_ward'), G.buildings.length].join();
  if (R.time - LAWV.t < 3 && LAWV.key === key) return LAWV.items;
  LAWV.t = R.time; LAWV.key = key; const out = LAWV.items = [];
  if (hasLaw('common_table')) {
    // the nearest free pair of tiles to the town hall's front
    let best = null, bd = 1e9;
    for (let y = HALL.y - 3; y <= HALL.y + 7; y++) for (let x = HALL.x - 4; x <= HALL.x + 6; x++) {
      if (!campFree(x, y) || !campFree(x + 1, y)) continue;
      const d = Math.hypot(x - HALL.x - 1, (y - HALL.y - 3) * 1.3); if (d < bd) { bd = d; best = [x, y]; }
    }
    if (best) out.push({ kind: 'soup', x: best[0] * T, y: best[1] * T + 4, h: 10 });
  }
  if (hasLaw('lease_commons')) for (const b of G.buildings) if ((b.type === 'park' || b.type === 'plaza') && b.prog >= 1) out.push({ kind: 'fence', b, x: b.x * T, y: (b.y + b.h) * T - 3, h: 2 });
  if (hasLaw('common_ward')) {
    // across the first road tile out of the station
    for (let x = STATION.x + STATION.w; x < STATION.x + STATION.w + 6; x++) if (world.road[world.i(x, ENTRY.y)]) { out.push({ kind: 'barrier', x: x * T, y: ENTRY.y * T, h: 15 }); break; }
  }
  return out;
}
function drawLawItem(ctx, l, running) {
  if (l.kind === 'soup') {
    const x = l.x, y = l.y;
    // two trestle tables, a kettle on a little fire, and steam
    ctx.fillStyle = '#6a4424'; ctx.fillRect(x + 1, y + 4, 12, 3); ctx.fillRect(x + 17, y + 4, 12, 3);
    ctx.fillStyle = '#4a2e18'; ctx.fillRect(x + 2, y + 7, 1, 3); ctx.fillRect(x + 11, y + 7, 1, 3); ctx.fillRect(x + 18, y + 7, 1, 3); ctx.fillRect(x + 27, y + 7, 1, 3);
    ctx.fillStyle = '#e9dcc0'; for (let i = 0; i < 4; i++) { ctx.fillRect(x + 2 + i * 3, y + 3, 2, 1); ctx.fillRect(x + 18 + i * 3, y + 3, 2, 1); }
    ctx.fillStyle = '#2b2b30'; ctx.fillRect(x + 13, y - 1, 5, 5); ctx.fillStyle = '#44444c'; ctx.fillRect(x + 13, y - 1, 5, 1);
    const f = Math.floor(R.time * 8) % 2; ctx.fillStyle = f ? '#f59e3a' : '#ffcf6a'; ctx.fillRect(x + 14, y + 4, 3, 2);
    if (running && Math.random() < 0.06) emit(x + 15, y - 2, 'chim');
  } else if (l.kind === 'fence') {
    const b = l.b, x0 = b.x * T + 1, y0 = b.y * T + 1, w = b.w * T - 2, h = b.h * T - 2;
    ctx.fillStyle = '#5a3b22';
    ctx.fillRect(x0, y0, w, 1); ctx.fillRect(x0, y0 + h - 1, w, 1); ctx.fillRect(x0, y0, 1, h); ctx.fillRect(x0 + w - 1, y0, 1, h);
    ctx.fillStyle = '#3a2614';
    for (let i = 0; i <= w; i += 5) { ctx.fillRect(x0 + Math.min(i, w - 1), y0 - 1, 1, 3); ctx.fillRect(x0 + Math.min(i, w - 1), y0 + h - 2, 1, 3); }
    for (let i = 0; i <= h; i += 5) { ctx.fillRect(x0 - 1, y0 + Math.min(i, h - 1), 3, 1); ctx.fillRect(x0 + w - 2, y0 + Math.min(i, h - 1), 3, 1); }
    // the company's sign
    const sx = x0 + 3, sy = y0 + h - 9; ctx.fillStyle = '#3a2614'; ctx.fillRect(sx + 4, sy + 5, 1, 4); ctx.fillStyle = '#d9c9a0'; ctx.fillRect(sx, sy, 10, 6); ctx.fillStyle = '#9a2a22'; ctx.fillRect(sx + 1, sy + 2, 8, 1); ctx.fillRect(sx + 1, sy + 4, 5, 1);
  } else if (l.kind === 'barrier') {
    // a striped boom across the road and a warden's sentry box beside it
    const x = l.x, y = l.y - 2;
    ctx.fillStyle = '#4a3020'; ctx.fillRect(x + 1, y - 9, 7, 9); ctx.fillStyle = '#6a4a30'; ctx.fillRect(x + 1, y - 10, 7, 2); ctx.fillStyle = '#f5d56a'; ctx.fillRect(x + 3, y - 7, 3, 2);
    ctx.fillStyle = '#2a1c12'; ctx.fillRect(x + 10, y - 2, 3, 4);
    for (let i = 0; i < 16; i++) { ctx.fillStyle = Math.floor(i / 3) % 2 ? '#f2efe6' : '#c0392b'; ctx.fillRect(x + 11, y + i, 2, 1); }
    ctx.fillStyle = '#2a1c12'; ctx.fillRect(x + 10, y + 16, 4, 1);
  }
}
// Republic soldiers standing guard by the camp, turning now and then.
function siegeGuards() {
  const out = [];
  for (let i = 0; i < 5; i++) {
    const x = (2 + i * 2) * T + 8, y = (ENTRY.y + (i % 2 ? 1 : -1) * (1 + (i % 3))) * T + 12;
    const look = Math.floor(R.time / 3 + i) % 4, dirs = ['front', 'side', 'front', 'sideL'];
    out.push({ x, y, spr: SPRITES.soldier[i % 2][dirs[look]], f: 0 });
  }
  return out;
}
function pickFaction() {
  const sh = S.shares || DEFAULT_SHARES; let r = Math.random();
  for (const f of FACTIONS) { r -= sh[f.id]; if (r <= 0) return f.id; }
  return 'workers';
}
function pickAgentAt(wx, wy) {
  let best = null;
  for (const a of R.agents) {
    if (a.sx === undefined) continue;
    if (wx >= a.sx - 6 && wx <= a.sx + 6 && wy >= a.sy - 17 && wy <= a.sy + 1 && (!best || a.sy > best.sy)) best = a;
  }
  return best;
}
// a little speech balloon with text, in world pixels
function speech(ctx, cx, y, text, gold) {
  ctx.font = '600 6px "Pixelify Sans", monospace'; ctx.textBaseline = 'middle'; ctx.textAlign = 'left';
  const w = Math.ceil(ctx.measureText(text).width) + 6, h = 9, x = Math.round(cx - w / 2); y = Math.round(y - h - 2);
  ctx.fillStyle = '#2a1c12'; ctx.fillRect(x, y + 1, w, h - 2); ctx.fillRect(x + 1, y, w - 2, h);
  ctx.fillStyle = gold ? '#fff3c4' : '#fffaf0'; ctx.fillRect(x + 1, y + 1, w - 2, h - 2);
  ctx.fillStyle = '#2a1c12'; ctx.fillRect(Math.round(cx) - 1, y + h, 3, 1); ctx.fillRect(Math.round(cx), y + h + 1, 1, 1);
  ctx.fillStyle = gold ? '#fff3c4' : '#fffaf0'; ctx.fillRect(Math.round(cx), y + h - 1, 1, 1);
  ctx.fillStyle = '#2a1c12'; ctx.fillText(text, x + 3, y + h / 2 + 0.5);
}
function bubble(ctx, cx, y, icon, warn) {
  const x = Math.round(cx - 7); y = Math.round(y - 14);
  ctx.fillStyle = '#2a1c12'; ctx.fillRect(x, y + 1, 14, 10); ctx.fillRect(x + 1, y, 12, 12);
  ctx.fillStyle = warn ? '#ffd9cf' : '#fffaf0'; ctx.fillRect(x + 1, y + 1, 12, 10);
  ctx.fillStyle = '#2a1c12'; ctx.fillRect(x + 5, y + 12, 3, 1); ctx.fillRect(x + 6, y + 13, 1, 1);
  ctx.fillStyle = warn ? '#ffd9cf' : '#fffaf0'; ctx.fillRect(x + 6, y + 11, 2, 1);
  ctx.drawImage(ICONS[icon], x + 3, y + 2);
}
function drawOverlay(ctx, ov, x0, x1, y0, y1) {
  for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) {
    const k = world.i(x, y); if (world.ter[k] === TER.WATER) continue;
    if (ov === 'pollution') { const v = world.pollution[k]; if (v > 0.05) { ctx.fillStyle = `rgba(120,60,30,${Math.min(0.55, v * 0.16)})`; ctx.fillRect(x * T, y * T, T, T); } }
    else if (ov === 'roads') { if (world.road[k]) { ctx.fillStyle = world.conn[k] ? 'rgba(80,220,120,0.45)' : 'rgba(240,70,50,0.5)'; ctx.fillRect(x * T, y * T, T, T); } }
    else { ctx.fillStyle = world.cover[ov][k] ? 'rgba(90,230,140,0.22)' : 'rgba(230,80,60,0.12)'; ctx.fillRect(x * T, y * T, T, T); }
  }
}
function pickBuildingAt(wx, wy) {
  let best = null;
  for (const b of G.buildings) {
    const sp = spriteFor(b), px = b.x * T, py = b.y * T - sp.up;
    if (wx >= px && wx < px + b.w * T && wy >= py && wy < (b.y + b.h) * T) {
      if (!best || b.y + b.h > best.y + best.h) best = b;
    }
  }
  return best;
}
