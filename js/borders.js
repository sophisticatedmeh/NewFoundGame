'use strict';
// ---------- Map borders: mountains (north), the sea (east and south), the railway (west) ----------
// The map stops where nature and the Republic's railway stop it, and the scenery carries on past the edge.

// ---- sprites ----
function rockTile(seed) {
  const p = new P(16, 16, seed);
  p.rect(0, 0, 16, 16, '#8c8173');
  for (let i = 0; i < 34; i++) p.px(p.ri(0, 15), p.ri(0, 15), pick(['#7d7265', '#9a8f80', '#857a6c', '#a59a8a']));
  for (let i = 0; i < 2; i++) { const x = p.ri(2, 12), y = p.ri(2, 12); p.rect(x, y, 3, 1, '#6f6558'); p.px(x + 3, y + 1, '#6f6558'); p.rect(x, y - 1, 3, 1, '#b2a696'); }
  if (p.rand() < 0.35) { const x = p.ri(2, 12), y = p.ri(3, 12); p.px(x, y, '#5f8f3c'); p.px(x + 1, y, '#4f7d33'); p.px(x, y - 1, '#6fa24a'); }
  return p.c;
}
// A mountain peak in 3/4 view: sunlit west face, shaded east face, snow on the tall ones.
function peakSprite(seed, size) {
  const dims = [[26, 22], [36, 32], [48, 44]][size], [W, H] = dims, p = new P(W, H, seed);
  const lit = ['#a39684', '#9d907e', '#a8998a'][size], mid = '#8a7d6d', dark = '#6d6256', snow = '#f1f3f6', snowSh = '#cdd6e2';
  const ridge = Math.round(W / 2 + (p.rand() - 0.5) * W * 0.18), peakY = 1;
  for (let y = peakY; y < H; y++) {
    const t = (y - peakY) / (H - peakY);
    const jl = Math.round(Math.sin(y * 0.9 + seed) * 1.2), jr = Math.round(Math.cos(y * 0.7 + seed) * 1.2);
    const l = Math.round(ridge - t * (ridge - 1)) + jl, r = Math.round(ridge + t * (W - 2 - ridge)) + jr;
    p.rect(l, y, ridge - l, 1, lit); p.rect(ridge, y, r - ridge + 1, 1, mid);
    if (r - ridge > 3) p.rect(r - Math.max(1, Math.round((r - ridge) * 0.35)), y, Math.max(1, Math.round((r - ridge) * 0.35)), 1, dark);
    if (size > 0 && t < (size === 2 ? 0.38 : 0.26)) { p.rect(l + 1, y, ridge - l - 1, 1, snow); p.rect(ridge, y, Math.max(1, Math.round((r - ridge) * 0.7)), 1, snowSh); }
  }
  // crags and a few ledges of snow trickling down
  for (let i = 0; i < W * H / 40; i++) { const y = p.ri(H * 0.35, H - 3), x = p.ri(3, W - 4); p.rect(x, y, 2, 1, p.rand() < 0.5 ? dark : '#b8ab9a'); }
  if (size > 0) for (let i = 0; i < 4; i++) { const y = Math.round(H * (size === 2 ? 0.4 : 0.3)) + i, x = ridge - 3 + p.ri(-2, 2); p.rect(x, y, p.ri(1, 3), 1, snow); }
  // pines at the foot
  for (let i = 0; i < W / 7; i++) { const x = p.ri(2, W - 4), y = H - p.ri(2, 5); p.rect(x, y - 2, 3, 3, '#3f7a44'); p.px(x + 1, y - 3, '#4f8f50'); }
  return finalize(p, '#5a5248', true, 0.6, 0.3);
}
function railTile(crossing) {
  const p = new P(16, 16, 77);
  if (!crossing) {
    p.rect(3, 0, 10, 16, '#9c9283');
    for (let i = 0; i < 26; i++) p.px(p.ri(3, 12), p.ri(0, 15), pick(['#8a8072', '#b0a696', '#7e7466']));
    for (let y = 1; y < 16; y += 4) { p.rect(2, y, 12, 2, '#6e4c30'); p.rect(2, y, 12, 1, '#875e3c'); }
  }
  for (const x of [5, 10]) { p.rect(x, 0, 1, 16, '#5d616b'); p.rect(x + 1, 0, 1, 16, '#c9ced6'); }
  return p.c;
}
function platformTile(seed) {
  const p = new P(16, 16, seed);
  p.rect(0, 0, 16, 16, '#c9bfae');
  for (let y = 0; y < 16; y += 4) p.rect(0, y, 16, 1, '#b3a894');
  for (let y = 0; y < 16; y += 4) for (let x = (y / 4) % 2 ? 2 : 6; x < 16; x += 8) p.rect(x, y + 1, 1, 3, '#b3a894');
  for (let i = 0; i < 10; i++) p.px(p.ri(0, 15), p.ri(0, 15), '#d8cfbf');
  return p.c;
}
function spStation() {
  const up = 26, W = 48, H = 48 + up, p = new P(W, H, 1201);
  // platform edge with the yellow safety line, facing the tracks on the west
  p.rect(0, up - 6, 14, H - up + 6, '#c9bfae'); p.rect(0, up - 6, 2, H - up + 6, '#e8c84a'); p.rect(2, up - 6, 1, H - up + 6, '#a8a08f');
  // station house
  const wy = H - 30;
  wall(p, 16, wy, 31, 28, '#b65f45', 'brick');
  roofGable(p, 14, 8, 35, wy - 8 + 2, '#3d6b55');
  chimney(p, 39, 4, 8);
  win(p, 20, wy + 9, 4, 6, '#efe3c2'); win(p, 38, wy + 9, 4, 6, '#efe3c2');
  door(p, 28, H - 14, 7, 12, '#5a3a24');
  // name board and clock
  p.rect(22, wy + 1, 19, 5, '#2f4a3c'); p.rect(23, wy + 2, 17, 3, '#f3e7c6');
  for (let x = 24; x < 39; x += 2) p.px(x, wy + 3, '#2f4a3c');
  p.ell(31, 13, 3, 3, '#f6f1e2'); p.px(31, 11, '#2a1c12'); p.px(31, 12, '#2a1c12'); p.px(32, 13, '#2a1c12');
  // canopy over the platform on iron posts
  p.rect(1, up - 10, 16, 6, '#3d6b55'); p.rect(1, up - 10, 16, 1, '#5d8f75'); p.rect(1, up - 5, 16, 1, '#2c5040');
  for (let x = 2; x < 17; x += 3) p.px(x, up - 4, '#e8dcc0');
  for (const y of [up + 4, up + 22, up + 40]) { p.rect(12, y - 14, 1, 14, '#3a3f46'); p.rect(11, y, 3, 1, '#3a3f46'); }
  // benches, a lamp and luggage
  p.rect(5, up + 12, 2, 8, '#8a5a34'); p.rect(4, up + 12, 1, 8, '#6b4426');
  p.rect(5, up + 30, 2, 8, '#8a5a34'); p.rect(4, up + 30, 1, 8, '#6b4426');
  p.rect(8, H - 12, 4, 3, '#a0663c'); p.rect(8, H - 12, 4, 1, '#c08050'); p.rect(9, H - 15, 3, 3, '#6a7fa0');
  return { img: finalize(p), up, lamp: [12, up - 2] };
}
function spPortal() {
  const W = 22, H = 24, p = new P(W, H, 1202);
  p.rect(1, 2, 20, 22, '#9a8f80');
  for (let y = 3; y < H; y += 4) { p.rect(1, y, 20, 1, '#7f7468'); for (let x = (y % 8 < 4 ? 2 : 5); x < 21; x += 6) p.rect(x, y + 1, 1, 3, '#7f7468'); }
  p.rect(0, 0, 22, 3, '#857a6c'); p.rect(0, 0, 22, 1, '#b0a596');
  p.ell(11, 13, 6, 6, '#1d1814'); p.rect(5, 13, 13, 11, '#1d1814'); p.rect(6, 12, 2, 12, '#2a231d');
  p.rect(7, 20, 1, 4, '#c9ced6'); p.rect(14, 20, 1, 4, '#c9ced6');
  return finalize(p, '#5a5248', true, 0.55, 0.3);
}
// A small steam train seen from above, nose pointing south. Cars are drawn top to bottom.
function spTrain() {
  const p = new P(12, 64, 1203);
  // carriages
  for (const [y, col] of [[0, '#2f5d7a'], [21, '#7a3a2f']]) {
    p.rect(1, y, 10, 19, col); p.rect(1, y, 10, 2, shade(col, 0.25)); p.rect(1, y + 17, 10, 2, shade(col, -0.25));
    for (let wy = y + 4; wy < y + 16; wy += 4) { p.rect(1, wy, 1, 2, '#f2d98a'); p.rect(10, wy, 1, 2, '#f2d98a'); }
    p.rect(3, y + 3, 6, 13, shade(col, 0.12));
  }
  // locomotive
  p.rect(1, 42, 10, 20, '#2b2b30'); p.rect(2, 44, 8, 10, '#3d3d45'); p.rect(3, 45, 6, 2, '#55555f');
  p.rect(4, 56, 4, 3, '#1a1a1e'); p.rect(1, 61, 10, 3, '#b83a2a'); p.rect(5, 62, 2, 2, '#ffe9a0');
  p.rect(2, 42, 8, 4, '#4a2e22');
  return finalize(p, '#2a2a30', true, 0.5, 0.3);
}
function buildBorderSprites() {
  const S = SPRITES;
  S.rockTile = [0, 1, 2, 3].map(i => rockTile(700 + i * 9));
  S.peaks = [0, 1, 2].map(size => [0, 1, 2].map(v => peakSprite(800 + size * 17 + v * 5, size)));
  S.rail = railTile(false); S.crossing = railTile(true);
  S.platform = [0, 1].map(i => platformTile(900 + i));
  S.station = spStation(); S.portal = spPortal(); S.train = spTrain();
}

// ---- terrain baking hooks ----
function bakeBorderTile(c, x, y, px, py, k, v) {
  const t = world.ter[k];
  if (t === TER.MOUNTAIN) { c.drawImage(SPRITES.rockTile[v & 3], px, py); return true; }
  if (t === TER.RAIL) {
    if (world.isStation(x, y)) { c.drawImage(SPRITES.platform[v & 1], px, py); return true; }
    c.drawImage(SPRITES.grass[world.pal[k]][v], px, py);
    if (world.road[k]) { c.drawImage(SPRITES.road[world.roadMask(x, y)], px, py); c.drawImage(SPRITES.crossing, px, py); }
    else c.drawImage(SPRITES.rail, px, py);
    // buffer stop at the end of the line
    if (world.rail && y === world.rail.bottom) { c.fillStyle = '#6e4c30'; c.fillRect(px + 3, py + 12, 10, 3); c.fillStyle = '#d94a3a'; c.fillRect(px + 4, py + 11, 8, 2); c.fillStyle = '#f6efe2'; c.fillRect(px + 6, py + 11, 4, 2); }
    return true;
  }
  return false;
}

// ---- beyond the map edge ----
// Fills what the camera can see past the map: more mountains, more sea, and to the west the double track, the line fence and a wood.
function drawOutside(ctx, camX, camY, vw, vh) {
  if (!world.rail) return;
  const ox0 = Math.floor(camX / T) - 1, ox1 = Math.ceil((camX + vw) / T) + 1, oy0 = Math.floor(camY / T) - 1, oy1 = Math.ceil((camY + vh) / T) + 1;
  for (let y = oy0; y <= oy1; y++) for (let x = ox0; x <= ox1; x++) {
    if (x >= 0 && y >= 0 && x < MAP_W && y < MAP_H) continue;
    const v = Math.floor(hash2(x + 500, y + 500) * 8), px = x * T, py = y * T;
    if (y < 0) ctx.drawImage(SPRITES.rockTile[v & 3], px, py);
    else if (x < 0 && y <= world.rail.bottom) {
      ctx.drawImage(SPRITES.grass[1][v], px, py);
      if (x === -1) ctx.drawImage(SPRITES.rail, px, py);
      else if (x === -2) drawLineFence(ctx, px, py);
    }
    else ctx.drawImage(SPRITES.water[x < -1 || x > MAP_W || y > MAP_H ? 2 : 1][v & 3], px, py);
  }
}
// The railway's post-and-rail fence: the company's land ends here.
function drawLineFence(ctx, px, py) {
  ctx.fillStyle = '#6e4c30'; ctx.fillRect(px + 6, py, 4, 16);
  ctx.fillStyle = '#9a7048'; ctx.fillRect(px + 7, py, 2, 16);
  ctx.fillStyle = 'rgba(40,30,20,0.18)'; ctx.fillRect(px + 10, py, 2, 16);
  for (const y of [3, 11]) { ctx.fillStyle = '#5b3d26'; ctx.fillRect(px + 5, py + y, 6, 3); ctx.fillStyle = '#b08458'; ctx.fillRect(px + 6, py + y, 4, 1); }
}
// Mountain peaks, the station and the tunnel mouth, for the y-sorted draw list.
function borderDrawables(list, camX, camY, vw, vh) {
  if (!world.rail || !world.mtnEdge) return;
  const x0 = Math.floor(camX / T) - 2, x1 = Math.ceil((camX + vw) / T) + 2, y0 = Math.floor(camY / T) - 2, y1 = Math.ceil((camY + vh) / T) + 3;
  const top = y0;
  for (let x = x0; x <= x1; x++) {
    const edge = x >= 0 && x < MAP_W ? world.mtnEdge[x] : world.mtnEdge[clamp(x, 0, MAP_W - 1)];
    for (let y = top; y < edge && y <= y1; y++) {
      const depth = edge - y, h = hash2(x * 3 + 11, y * 7 + 5);
      if (h > (depth === 1 ? 0.75 : 0.55)) continue;
      const size = depth >= 3 ? 2 : depth === 2 ? 1 : 0;
      list.push({ y: y * T + 15, k: 5, peak: SPRITES.peaks[size][Math.floor(hash2(x, y) * 3)], px: x * T + 8 + Math.round((hash2(y, x) - 0.5) * 8), py: (y + 1) * T + 3 });
    }
  }
  if (STATION.x <= x1 && STATION.y <= y1 && STATION.y + STATION.h >= y0) list.push({ y: (STATION.y + STATION.h) * T - 1, k: 6, sp: SPRITES.station, px: STATION.x * T, py: STATION.y * T - SPRITES.station.up });
  // a thick wood beyond the railway fence
  const r = world.rail;
  for (let x = Math.max(x0, -9); x <= Math.min(x1, -3); x++) for (let y = Math.max(y0, r.top + 1); y <= Math.min(y1, r.bottom); y++) {
    const h = hash2(x * 5 + 3, y * 11 + 1);
    if (h > (x === -3 ? 0.55 : 0.9)) continue;
    const img = h < 0.45 ? SPRITES.trees.pine[Math.floor(hash2(y, x) * 2)] : SPRITES.trees.oak[Math.floor(hash2(x, y) * 3)];
    list.push({ y: y * T + 15, k: 5, tree: img, px: x * T + 8 - 10 + Math.round((hash2(y, x * 2) - 0.5) * 6), py: y * T + 16 - 28 });
  }
  list.push({ y: r.top * T + 6, k: 6, sp: { img: SPRITES.portal, up: 0 }, px: r.x * T - 3, py: r.top * T - 14 });
}
function drawBorderItem(ctx, d) {
  if (d.tree) ctx.drawImage(d.tree, d.px, d.py);
  else if (d.peak) ctx.drawImage(d.peak, d.px - Math.floor(d.peak.width / 2), d.py - d.peak.height);
  else ctx.drawImage(d.sp.img, d.px, d.py);
}

// ---- the train ----
// Every so often a train comes out of the tunnel, stops at the platform and heads back north.
const TRAIN = { period: 48, run: 7, dwell: 6 };
function trainPos() {
  if (!world.rail || !G) return null;
  const r = world.rail, t = (R.trainT || 0) % TRAIN.period;
  const yTop = r.top * T - 70, yStop = (STATION.y + STATION.h) * T - 2;
  const ease = u => u * u * (3 - 2 * u);
  let y;
  if (t < TRAIN.run) y = lerp(yTop, yStop, ease(t / TRAIN.run));
  else if (t < TRAIN.run + TRAIN.dwell) y = yStop;
  else if (t < TRAIN.run * 2 + TRAIN.dwell) y = lerp(yStop, yTop, ease((t - TRAIN.run - TRAIN.dwell) / TRAIN.run));
  else return null;
  return { x: r.x * T + 2, y: Math.round(y) }; // y is the front of the locomotive
}
function updateTrain(dt) { R.trainT = (R.trainT || 30) + dt; }
function drawTrain(ctx) {
  const tp = trainPos(); if (!tp) return;
  const r = world.rail, clipY = r.top * T + 2;
  ctx.save(); ctx.beginPath(); ctx.rect(tp.x - 4, clipY, 24, MAP_H * T); ctx.clip();
  ctx.drawImage(SPRITES.train, tp.x - 0, tp.y - SPRITES.train.height + 2);
  ctx.restore();
  // a puff of steam from the chimney while moving
  const t = (R.trainT || 0) % TRAIN.period, moving = t < TRAIN.run || (t > TRAIN.run + TRAIN.dwell);
  if (moving && tp.y - 14 > clipY && Math.random() < 0.25) emit(tp.x + 6, tp.y - 14, 'chim');
}
function borderLights(add, e) {
  if (!world.rail) return;
  const sp = SPRITES.station;
  add(STATION.x * T + sp.lamp[0], STATION.y * T - sp.up + sp.lamp[1] + 10, 30, 0.85, 'lamp', 0.3, lightOn(e, 5, 18.4));
  const tp = trainPos();
  if (tp && tp.y > world.rail.top * T) add(tp.x + 6, tp.y + 8, 22, 0.9, 'lamp', 0.35, 1);
}
