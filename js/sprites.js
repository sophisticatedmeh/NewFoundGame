'use strict';
// ---------- Procedural pixel-art sprites ----------
// Every sprite is drawn at native resolution (16px per tile) and scaled up with
// nearest-neighbour sampling, so the city keeps a crisp hand-made pixel look.

class P {
  constructor(w, h, seed) { this.c = newCanvas(w, h); this.x = this.c.getContext('2d'); this.w = w; this.h = h; this.r = mulberry32(seed || 7); }
  rect(x, y, w, h, c) { if (w <= 0 || h <= 0) return; this.x.fillStyle = c; this.x.fillRect(Math.round(x), Math.round(y), Math.round(w), Math.round(h)); }
  px(x, y, c) { this.rect(x, y, 1, 1, c); }
  ell(cx, cy, rx, ry, c) {
    if (ry <= 0) { this.rect(cx - rx, cy, rx * 2 + 1, 1, c); return; }
    for (let yy = -ry; yy <= ry; yy++) {
      const hw = Math.round(rx * Math.sqrt(Math.max(0, 1 - (yy * yy) / (ry * ry))));
      this.rect(cx - hw, cy + yy, hw * 2 + 1, 1, c);
    }
  }
  rand() { return this.r(); }
  ri(a, b) { return Math.floor(a + this.r() * (b - a + 1)); }
}

// Soft "selective" outline: each edge pixel takes a deep shade of the colour it borders
// (a red roof gets a dark red-brown rim, a green coat a dark green one) instead of flat black.
// `col` is a warm dark tint mixed in so every outline still sits in the same family.
function outlineCanvas(c, col, k = 0.42, m = 0.38) {
  const x = c.getContext('2d'), W = c.width, H = c.height;
  const d = x.getImageData(0, 0, W, H), a = d.data, o = new Uint8ClampedArray(a);
  const [TR, TG, TB] = hexToRgb(col);
  for (let y = 0; y < H; y++) for (let X = 0; X < W; X++) {
    const i = (y * W + X) * 4;
    if (a[i + 3] > 0) continue;
    let r = 0, g = 0, b = 0, n = 0;
    const take = j => { if (a[j + 3] > 128) { r += a[j]; g += a[j + 1]; b += a[j + 2]; n++; } };
    if (X > 0) take(i - 4);
    if (X < W - 1) take(i + 4);
    if (y > 0) take(i - W * 4);
    if (y < H - 1) take(i + W * 4);
    if (!n) continue;
    r /= n; g /= n; b /= n;
    // darken the neighbour colour, keep some of its hue, then pull toward the tint
    o[i] = r * k * (1 - m) + TR * m; o[i + 1] = g * k * (1 - m) + TG * m; o[i + 2] = b * k * (1 - m) + TB * m; o[i + 3] = 255;
  }
  d.data.set(o); x.putImageData(d, 0, 0);
}
// Adds an outline and a soft drop shadow toward the bottom-right.
function finalize(p, oc = '#2a1c12', shadow = true, k, m) {
  outlineCanvas(p.c, oc, k, m);
  if (!shadow) return p.c;
  const c = newCanvas(p.w + 3, p.h + 2), x = c.getContext('2d');
  const s = newCanvas(p.w, p.h), sx = s.getContext('2d');
  sx.drawImage(p.c, 0, 0); sx.globalCompositeOperation = 'source-in'; sx.fillStyle = '#1a2a10'; sx.fillRect(0, 0, p.w, p.h);
  x.globalAlpha = 0.25; x.drawImage(s, 3, 2); x.globalAlpha = 1; x.drawImage(p.c, 0, 0);
  return c;
}

// ---- building parts ----
function roofGable(p, x0, y0, w, h, col) {
  const dk = shade(col, -0.28), d1 = shade(col, -0.16), l1 = shade(col, 0.1), l2 = shade(col, 0.3);
  // back slope
  const back = Math.max(3, Math.round(h * 0.18));
  p.rect(x0, y0, w, back, d1);
  for (let x = 0; x < w; x += 3) p.rect(x0 + x, y0, 1, back, dk);
  p.rect(x0, y0 + back, w, 2, l2); // ridge
  for (let y = back + 2; y < h; y++) {
    const row = Math.floor((y - back - 2) / 3), off = (row % 2) * 2;
    for (let x = 0; x < w; x++) {
      let c = col;
      if ((y - back - 2) % 3 === 2) c = d1;
      else if ((x + off) % 4 === 0) c = d1;
      else if ((y - back - 2) % 3 === 0) c = l1;
      p.px(x0 + x, y0 + y, c);
    }
  }
  p.rect(x0, y0 + h - 2, w, 2, dk);
  p.rect(x0, y0, 1, h, dk); p.rect(x0 + w - 1, y0, 1, h, dk);
}
function roofFlat(p, x0, y0, w, h, col) {
  const dk = shade(col, -0.3), lt = shade(col, 0.2);
  p.rect(x0, y0, w, h, col);
  p.rect(x0, y0, w, 2, lt); p.rect(x0, y0, 2, h, lt);
  p.rect(x0 + w - 2, y0, 2, h, dk); p.rect(x0, y0 + h - 2, w, 2, dk);
  for (let i = 0; i < w * h / 14; i++) p.px(x0 + 3 + p.ri(0, w - 6), y0 + 3 + p.ri(0, h - 6), shade(col, p.rand() < 0.5 ? -0.08 : 0.08));
}
function wall(p, x0, y0, w, h, col, style) {
  const dk = shade(col, -0.2), lt = shade(col, 0.14);
  p.rect(x0, y0, w, h, col);
  if (style === 'wood') {
    for (let x = 1; x < w; x += 3) p.rect(x0 + x, y0, 1, h, dk);
    for (let i = 0; i < w * h / 12; i++) p.px(x0 + p.ri(0, w - 1), y0 + p.ri(0, h - 1), lt);
  } else if (style === 'brick') {
    for (let y = 1; y < h; y += 3) {
      p.rect(x0, y0 + y, w, 1, dk);
      const off = ((y - 1) / 3) % 2 ? 2 : 0;
      for (let x = off; x < w; x += 5) p.rect(x0 + x, y0 + y + 1, 1, 2, dk);
    }
  } else if (style === 'stone') {
    for (let y = 1; y < h; y += 4) {
      p.rect(x0, y0 + y, w, 1, dk);
      const off = ((y - 1) / 4) % 2 ? 3 : 0;
      for (let x = off; x < w; x += 6) p.rect(x0 + x, y0 + y + 1, 1, 3, dk);
    }
    for (let i = 0; i < w * h / 16; i++) p.px(x0 + p.ri(0, w - 1), y0 + p.ri(0, h - 1), lt);
  } else if (style === 'plaster') {
    for (let i = 0; i < w * h / 10; i++) p.px(x0 + p.ri(0, w - 1), y0 + p.ri(0, h - 1), p.rand() < 0.5 ? dk + '' : lt);
    p.rect(x0, y0, w, h, col + '00');
  } else if (style === 'glass') {
    for (let y = 0; y < h; y += 4) for (let x = 0; x < w; x += 4) {
      p.rect(x0 + x, y0 + y, 3, 3, ((x + y) / 4) % 3 === 0 ? '#9fd0ee' : '#5c96c4');
    }
    for (let k = -h; k < w; k += 9) for (let i = 0; i < 4; i++) { const xx = k + i, yy = h - i - (k > 0 ? 0 : 0); if (xx >= 0 && xx < w) p.rect(x0 + xx, y0, 1, h, 'rgba(255,255,255,0.12)'); }
  }
  p.rect(x0, y0, w, 2, shade(col, -0.26));        // shadow under eaves
  p.rect(x0, y0 + h - 2, w, 2, shade(col, -0.32)); // base trim
}
function win(p, x, y, w = 5, h = 5, frame = '#f3e6c6') {
  p.rect(x - 1, y - 1, w + 2, h + 2, frame);
  p.rect(x, y, w, h, '#4f80ad');
  p.rect(x, y, w, 2, '#86b9e0');
  p.px(x, y, '#d4ecfa');
  if (w >= 5) p.rect(x + (w >> 1), y, 1, h, frame);
  p.rect(x - 1, y + h + 1, w + 2, 1, shade(frame, -0.26));
}
function door(p, x, y, w, h, col) {
  p.rect(x - 1, y - 1, w + 2, h + 1, shade(col, -0.32));
  p.rect(x, y, w, h, col);
  p.rect(x + 1, y + 1, w - 2, h - 2, shade(col, 0.12));
  p.rect(x + 1, y + 1, w - 2, 2, '#8fc2e6');
  p.px(x + w - 2, y + (h >> 1) + 1, '#f3d36b');
}
function flowerBox(p, x, y, w) {
  p.rect(x, y, w, 2, '#7a4a2a');
  for (let i = 0; i < w; i++) if (p.rand() < 0.7) p.px(x + i, y - 1, p.rand() < 0.5 ? '#4f9a3a' : pick(['#f06a8a', '#f5d65b', '#f4f4f4', '#b07ae0']));
}
function chimney(p, x, y, h) {
  p.rect(x, y, 5, h, '#8b4a3a'); p.rect(x, y, 5, 1, '#5b2f25');
  p.rect(x + 1, y + 2, 1, h - 2, '#a65c48');
  p.rect(x - 1, y, 7, 2, '#6d3a2d');
}

// ---- terrain tiles ----
const GRASS_PAL = [
  { b: '#6db342', d: '#5b9e37', l: '#82c752', t: '#4c8c2c' },
  { b: '#5fa23b', d: '#4f8f31', l: '#73b649', t: '#417a27' },
];
function grassTile(seed, pal) {
  const p = new P(16, 16, seed), g = GRASS_PAL[pal];
  p.rect(0, 0, 16, 16, g.b);
  for (let i = 0; i < 26; i++) p.px(p.ri(0, 15), p.ri(0, 15), p.rand() < 0.5 ? g.d : g.l);
  for (let i = 0; i < 3; i++) {
    const x = p.ri(1, 14), y = p.ri(2, 14);
    p.px(x, y, g.t); p.px(x - 1, y - 1, g.t); p.px(x + 1, y - 1, g.t); p.px(x, y - 1, g.l);
  }
  if (p.rand() < 0.16) {
    const x = p.ri(2, 13), y = p.ri(2, 13), fc = ['#f7f2e6', '#f3a6c4', '#f6d35b', '#b9d1fa'][p.ri(0, 3)];
    p.px(x, y - 1, fc); p.px(x - 1, y, fc); p.px(x + 1, y, fc); p.px(x, y + 1, fc); p.px(x, y, '#f2b632');
  }
  return p.c;
}
function sandTile(seed) {
  const p = new P(16, 16, seed);
  p.rect(0, 0, 16, 16, '#e2c88b');
  for (let i = 0; i < 30; i++) p.px(p.ri(0, 15), p.ri(0, 15), p.rand() < 0.5 ? '#d2b373' : '#efdca8');
  if (p.rand() < 0.2) { const x = p.ri(3, 12), y = p.ri(3, 12); p.px(x, y, '#b8a08c'); p.px(x + 1, y, '#9e8774'); }
  return p.c;
}
function waterTile(seed, depth) {
  const p = new P(16, 16, seed);
  const base = ['#55aadf', '#418fd0', '#3679bb'][depth];
  p.rect(0, 0, 16, 16, base);
  for (let i = 0; i < 3; i++) { const x = p.ri(0, 11), y = p.ri(1, 14); p.rect(x, y, p.ri(3, 5), 1, shade(base, 0.22)); }
  for (let i = 0; i < 10; i++) p.px(p.ri(0, 15), p.ri(0, 15), shade(base, -0.08));
  return p.c;
}
// Road autotile: mask bits N=1 E=2 S=4 W=8
function roadTile(mask, bridge) {
  const p = new P(16, 16, 99 + mask);
  const inside = (x, y) => {
    if (x >= 2 && x < 14 && y >= 2 && y < 14) return true;
    if ((mask & 1) && x >= 2 && x < 14 && y < 2) return true;
    if ((mask & 4) && x >= 2 && x < 14 && y >= 14) return true;
    if ((mask & 8) && y >= 2 && y < 14 && x < 2) return true;
    if ((mask & 2) && y >= 2 && y < 14 && x >= 14) return true;
    return false;
  };
  const insideX = (x, y) => (x < 0 ? !!(mask & 8) && y >= 2 && y < 14 : x > 15 ? !!(mask & 2) && y >= 2 && y < 14 : y < 0 ? !!(mask & 1) && x >= 2 && x < 14 : y > 15 ? !!(mask & 4) && x >= 2 && x < 14 : inside(x, y));
  for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) {
    if (!inside(x, y)) continue;
    let c;
    if (bridge) { c = (y % 4 === 3 && (mask & 10) && !(mask & 5)) || (x % 4 === 3 && (mask & 5)) ? '#6d4a2b' : ((x + y) % 7 === 0 ? '#b07c4a' : '#a06e3f'); }
    else {
      const bx = Math.floor((x + (Math.floor(y / 4) % 2) * 2) / 4), by = Math.floor(y / 4);
      const mortar = (x + (Math.floor(y / 4) % 2) * 2) % 4 === 0 || y % 4 === 0;
      const h = hash2(bx + mask * 7, by);
      c = mortar ? '#9a8a72' : h < 0.33 ? '#c4b394' : h < 0.66 ? '#b8a684' : '#ccbd9f';
    }
    const edge = !insideX(x - 1, y) || !insideX(x + 1, y) || !insideX(x, y - 1) || !insideX(x, y + 1);
    p.px(x, y, edge ? (bridge ? '#4f341d' : '#7d6d58') : c);
  }
  return p.c;
}

// ---- nature ----
function treeSprite(seed, kind) {
  const p = new P(20, 28, seed);
  if (kind === 'pine') {
    p.rect(9, 21, 3, 6, '#7a5032'); p.px(9, 21, '#94654a');
    const cols = ['#2a6a44', '#33804f', '#43965e', '#63b274'];
    for (let layer = 0; layer < 4; layer++) {
      const top = 1 + layer * 5, hh = 9;
      for (let y = 0; y < hh; y++) {
        const hw = Math.round(1 + y * (0.55 + layer * 0.12));
        p.rect(10 - hw, top + y, hw * 2 + 1, 1, cols[0]);
        p.rect(10 - hw + 1, top + y, hw, 1, cols[1]);
        if (y < hh - 3) p.rect(10 - Math.max(0, hw - 2), top + y, Math.max(1, hw - 1), 1, cols[2]);
      }
      p.px(9, top + 2, cols[3]); p.px(8, top + 4, cols[3]);
    }
    return finalize(p, '#3a6a48', true, 0.6, 0.3);
  }
  const pal = kind === 'blossom' ? ['#a9467c', '#d0679f', '#ec95c4', '#fbd0e6'] : kind === 'autumn' ? ['#9a4a1e', '#c66a24', '#e3912f', '#f6c15a'] : ['#3a7a34', '#4a9539', '#5fb048', '#8ccf60'];
  p.rect(8, 18, 4, 9, '#7a5032'); p.rect(8, 18, 1, 9, '#94654a'); p.rect(11, 18, 1, 9, '#634029');
  p.px(7, 26, '#6b4426'); p.px(12, 26, '#6b4426');
  const blobs = [[10, 6], [5, 11], [15, 11], [7, 16], [13, 16], [10, 11]];
  for (const [x, y] of blobs) p.ell(x + p.ri(-1, 1), y, 5, 5, pal[0]);
  for (const [x, y] of blobs) if (y < 16) p.ell(x - 1, y - 1, 4, 4, pal[1]);
  for (const [x, y] of blobs.slice(0, 3)) p.ell(x - 2, y - 2, 2, 2, pal[2]);
  for (let i = 0; i < 9; i++) p.px(p.ri(3, 14), p.ri(2, 12), pal[3]);
  if (kind === 'blossom') for (let i = 0; i < 12; i++) p.px(p.ri(2, 17), p.ri(2, 19), '#fff1f8');
  return finalize(p, kind === 'blossom' ? '#8a4a6a' : kind === 'autumn' ? '#7a4a24' : '#3a6230', true, 0.6, 0.3);
}
function bushSprite(seed) {
  const p = new P(14, 11, seed);
  p.ell(7, 6, 6, 4, '#3f8a34'); p.ell(6, 5, 4, 3, '#55a53f'); p.ell(5, 4, 2, 1, '#78c455');
  if (p.rand() < 0.5) for (let i = 0; i < 4; i++) p.px(p.ri(2, 11), p.ri(3, 8), '#f06a8a');
  return finalize(p, '#3a6230', true, 0.6, 0.3);
}
function rockSprite(seed) {
  const p = new P(14, 10, seed);
  p.ell(7, 6, 6, 3, '#8a8680'); p.ell(6, 5, 5, 3, '#a6a29b'); p.ell(5, 4, 2, 1, '#cbc7c0');
  p.ell(11, 7, 2, 2, '#96928b');
  return finalize(p, '#6a645a', true, 0.62, 0.3);
}

// ---- citizens ----
const SKIN = ['#f2c9a0', '#e0a878', '#c68652', '#8d5a36', '#5e3b22'];
const HAIR = ['#2a1b12', '#5a3417', '#a56a2f', '#e0c36a', '#7a2a1a', '#cfcfcf'];
const SHIRT = ['#d34e4e', '#3f7fd1', '#4fa858', '#e3a83a', '#8e5cc7', '#e07fb4', '#2f9a95', '#f2efe6'];
const PANTS = ['#30476e', '#4b3a2a', '#2b2b33', '#6b5a3a', '#4a6b3a'];
// Each citizen is a small chibi figure (12x17 art inside a 14x19 canvas) with its own
// face, hair, outfit and age, drawn facing front, back and sideways with a 3-frame walk.
function mixHex(a, b, t) { const A = hexToRgb(a), B = hexToRgb(b); return rgbToHex(A[0] + (B[0] - A[0]) * t, A[1] + (B[1] - A[1]) * t, A[2] + (B[2] - A[2]) * t); }
const OLD_HAIR = ['#d8d4cc', '#b8b4ae', '#efece6', '#9a958e'];
const DENIM = ['#3f5f8a', '#35507a', '#4a6a5a', '#6b5a3a'];
function makeLook(seed, opts = {}) {
  const r = mulberry32(seed * 7 + 3), pk = a => a[Math.floor(r() * a.length)];
  const age = opts.age || (r() < 0.16 ? 'kid' : r() < 0.2 ? 'old' : 'adult');
  const fem = opts.fem ?? r() < 0.5;
  let style = fem ? pk(['long', 'bun', 'pony', 'bob', 'braids', 'long']) : pk(['short', 'short', 'spiky', 'bald', 'cap', 'short', 'shaggy']);
  if (age === 'kid' && style === 'bald') style = 'spiky';
  if (age === 'old' && !fem && r() < 0.4) style = 'bald';
  let outfit = fem ? pk(['dress', 'dress', 'shirt', 'dress', 'overalls', 'vest', 'apron']) : pk(['shirt', 'overalls', 'vest', 'jacket', 'shirt', 'overalls', 'apron']);
  if (age === 'kid' && (outfit === 'jacket' || outfit === 'apron')) outfit = 'shirt';
  const L = {
    seed, age, fem, style, outfit,
    skin: pk(SKIN), hair: age === 'old' ? pk(OLD_HAIR) : pk(HAIR.slice(0, 5)),
    top: pk(SHIRT), bottom: outfit === 'overalls' ? pk(DENIM) : pk(PANTS), accent: pk(['#7a4a2a', '#3a5a3a', '#5a3a5a', '#2e4a7a', '#8a3a3a', '#6b6a5a']),
    shoes: pk(['#4a3020', '#2a2a30', '#6b4426', '#5a2a2a']), hat: pk(['#d9b25a', '#6b3a2a', '#3a5a8a', '#8a3a3a', '#4a6a3a']),
    beard: !fem && age !== 'kid' && r() < (age === 'old' ? 0.6 : 0.22), blush: fem ? r() < 0.7 : r() < 0.25, glasses: age === 'old' ? r() < 0.4 : age === 'adult' && r() < 0.06,
  };
  if (L.top === L.bottom) L.top = '#f2efe6';
  return Object.assign(L, opts);
}
// dir: 'front' | 'back' | 'side' (facing right). f: 0 standing, 1 and 2 stepping.
function drawPerson(p, L, dir, f) {
  const R = (x, y, w, h, c) => p.rect(x + 1, y + 1, w, h, c);
  const kid = L.age === 'kid', H = kid ? 4 : 1;
  const ty = H + 8, tb = kid ? H + 9 : H + 11, belt = H + 12, ly = kid ? H + 10 : H + 13, shoeY = 16;
  const skin = L.skin, skD = shade(skin, -0.2), skL = shade(skin, 0.14);
  const sr = hexToRgb(skin), darkSkin = (sr[0] * 0.3 + sr[1] * 0.59 + sr[2] * 0.11) < 120;
  const eyeB = darkSkin ? mixHex(skin, '#1a100c', 0.6) : mixHex(skin, '#3a2630', 0.72), eyeT = darkSkin ? mixHex(skin, '#efe4d4', 0.7) : mixHex(eyeB, '#8a7a9a', 0.55);
  const brow = h => mixHex(h, skin, 0.3), mouth = mixHex(skin, '#9a4a46', 0.32);
  const hair = L.hair, hD = shade(hair, -0.32), hL = shade(hair, 0.3);
  const robe = L.outfit === 'robe', uniform = L.outfit === 'uniform';
  let top = L.top, bot = L.bottom;
  if (L.outfit === 'jacket' || uniform) top = L.accent;
  const tD = shade(top, -0.28), tL = shade(top, 0.2), bD = shade(bot, -0.3);
  const side = dir === 'side', back = dir === 'back';
  const step = f === 0 ? 0 : f === 1 ? 1 : -1;
  const longSkirt = L.outfit === 'dress' || robe;

  // ---- legs and shoes ----
  if (side) {
    const legC = longSkirt ? skD : bot, legD = longSkirt ? skD : bD;
    if (step === 0) { R(4, ly, 4, shoeY - ly, legC); R(6, ly, 1, shoeY - ly, legD); R(4, shoeY, 2, 1, L.shoes); R(6, shoeY, 3, 1, L.shoes); }
    else {
      const a = step === 1 ? 2 : 6, b = step === 1 ? 6 : 2; // back leg, front leg
      R(a, ly, 2, shoeY - ly, legD); R(a - (step === 1 ? 1 : 0), shoeY, 3, 1, shade(L.shoes, -0.2));
      R(b, ly, 2, shoeY - ly - 1, legC); R(b, shoeY - 1, 3, 1, L.shoes);
    }
  } else {
    const leg = (x, lift) => {
      if (longSkirt) { R(x + 1, ly, 1, shoeY - ly - (lift ? 1 : 0), skD); }
      else { R(x, ly, 3, shoeY - ly - (lift ? 1 : 0), bot); R(x + (x < 5 ? 0 : 2), ly, 1, shoeY - ly - (lift ? 1 : 0), bD); }
      R(x, lift ? shoeY - 1 : shoeY, 3, 1, L.shoes); R(x, lift ? shoeY - 1 : shoeY, 1, 1, shade(L.shoes, 0.25));
    };
    leg(3, step === 1); leg(6, step === -1);
  }

  // ---- body ----
  const bx = side ? 4 : 3, bw = side ? 4 : 6;
  R(bx, ty, bw, tb - ty + 1, top);
  R(bx, ty, 1, tb - ty + 1, tL); R(bx + bw - 1, ty, 1, tb - ty + 1, tD);
  if (!kid && !longSkirt) { R(bx, belt, bw, 1, '#5a4232'); if (!back && !side) R(5, belt, 2, 1, '#c9a24a'); }
  if (!back && !side) {
    if (L.outfit === 'shirt' || L.outfit === 'apron') { R(5, ty, 2, 1, tL); R(6, ty + 1, 1, tb - ty, tD); }
    if (L.outfit === 'overalls') { R(4, ty + 1, 4, tb - ty, bot); R(4, ty, 1, 1, bot); R(7, ty, 1, 1, bot); R(5, ty + 2, 2, 1, bD); }
    if (L.outfit === 'vest') { R(5, ty, 2, tb - ty + 1, '#f2efe6'); R(3, ty, 2, tb - ty + 1, L.accent); R(7, ty, 2, tb - ty + 1, shade(L.accent, -0.2)); R(4, ty + 2, 1, 1, '#e3c35a'); }
    if (L.outfit === 'jacket') { R(5, ty, 2, tb - ty + 1, L.top); R(5, ty, 1, 2, tL); R(6, ty, 1, 2, tL); }
    if (uniform) { R(5, ty, 2, tb - ty + 1, shade(top, -0.15)); R(4, ty + 1, 1, 1, '#e8b44a'); R(7, ty + 1, 1, 1, '#e8b44a'); R(3, ty, 6, 1, '#e8b44a'); }
  }
  if (back && L.outfit === 'overalls') { R(4, ty, 1, tb - ty + 1, bot); R(7, ty, 1, tb - ty + 1, bot); }
  if (back && L.outfit === 'apron') R(4, ty + 2, 4, 1, '#f2efe6');
  // skirts, robes and aprons
  if (longSkirt) {
    const sc = robe ? top : top, sD = shade(sc, -0.25);
    for (let y = tb + 1; y < shoeY - 1; y++) { const fl = Math.min(1, Math.floor((y - tb) / 2)); R(bx - fl, y, bw + fl * 2, 1, sc); R(bx + bw - 1 + fl, y, 1, 1, sD); if ((y - tb) % 2 === 0 && !side) R(bx + 2, y, 1, 1, sD); }
    if (!side && L.outfit === 'dress') R(bx, tb, bw, 1, shade(sc, 0.25));
    if (robe && !side && !back) R(5, ty, 2, tb - ty + 1, shade(sc, -0.12));
  }
  if (L.outfit === 'apron' && !back && !side) { R(4, ty + 1, 4, shoeY - ty - 3, '#f4efe2'); R(7, ty + 1, 1, shoeY - ty - 3, '#d8d0bc'); R(5, ty + 3, 2, 1, '#d8d0bc'); }

  // shadow under the chin
  if (!back) R(side ? 5 : 4, ty, side ? 3 : 4, 1, shade(top, -0.38));
  // ---- arms (swing while walking) ----
  const sleeve = L.outfit === 'vest' ? '#f2efe6' : longSkirt && L.outfit === 'dress' ? top : top;
  const sleeveD = shade(sleeve, -0.25);
  if (side) {
    const ax = step === 1 ? 6 : step === -1 ? 3 : 5;
    R(ax, ty, 2, tb - ty, sleeveD); R(ax, tb, 2, 1, skin);
    if (robe) R(ax + 1, tb + 1, 1, 2, '#fff2b0');
  } else {
    const lA = tb - ty - (step === 1 ? 1 : 0), rA = tb - ty - (step === -1 ? 1 : 0);
    R(2, ty, 1, lA, sleeve); R(2, ty + lA, 1, 1, skin);
    R(9, ty, 1, rA, sleeveD); R(9, ty + rA, 1, 1, skD);
    if (robe && !back) { R(9, ty + rA + 1, 1, 2, '#fff2b0'); R(9, ty + rA + 1, 1, 1, '#f2c94c'); }
  }

  // ---- head ----
  const hood = L.style === 'hood', capped = L.style === 'cap' || L.style === 'kepi';
  const capC = L.style === 'kepi' ? '#2e4a7a' : L.hat;
  if (back) {
    R(5, H + 8, 2, 1, skD);
    if (hood) { R(2, H, 8, 8, top); R(1, H + 2, 10, 6, top); R(4, H + 1, 4, 5, shade(top, 0.15)); return; }
    if (L.style === 'bald') { R(3, H, 6, 1, skin); R(2, H + 1, 8, 7, skin); R(3, H + 1, 3, 1, skL); R(2, H + 4, 8, 3, hair); R(1, H + 4, 1, 2, skin); R(10, H + 4, 1, 2, skin); }
    else {
      R(3, H, 6, 1, hair); R(2, H + 1, 8, 7, hair); R(1, H + 2, 10, 4, hair); R(3, H + 1, 3, 1, hL); R(2, H + 7, 8, 1, hD);
      if (['long', 'braids'].includes(L.style)) { R(2, H + 7, 8, 3, hair); R(3, H + 9, 6, 1, hD); }
      if (L.style === 'bun') { R(4, H - 1, 4, 2, hD); R(5, H - 1, 2, 1, hair); }
      if (L.style === 'pony') { R(5, H + 7, 2, 4, hair); R(5, H + 10, 2, 1, hD); }
      if (L.style === 'spiky') { R(2, H - 1, 1, 1, hair); R(5, H - 1, 1, 1, hair); R(8, H - 1, 1, 1, hair); }
    }
    if (capped) { R(2, H, 8, 3, capC); R(3, H, 4, 1, shade(capC, 0.2)); if (L.style === 'kepi') R(2, H + 2, 8, 1, '#e8b44a'); }
    return;
  }
  if (side) {
    // face toward the right
    R(4, H + 3, 6, 5, skin); R(5, H + 7, 4, 1, skin); R(10, H + 5, 1, 1, skin); R(8, H + 7, 1, 1, shade(skin, -0.22));
    R(8, H + 4, 1, 2, eyeB); R(8, H + 4, 1, 1, eyeT); R(8, H + 3, 1, 1, brow(hD));
    if (L.blush) R(7, H + 6, 1, 1, mixHex(skin, '#e05a5a', 0.35));
    if (hood) { R(2, H, 8, 3, top); R(2, H + 3, 3, 6, top); R(9, H + 1, 1, 3, shade(top, -0.2)); R(4, H + 3, 1, 5, shade(skin, -0.22)); return; }
    if (L.style !== 'bald') {
      R(3, H, 6, 1, hair); R(2, H + 1, 8, 2, hair); R(2, H + 3, 3, 4, hair); R(8, H + 3, 2, 1, hair); R(3, H + 1, 4, 1, hL);
      if (['long', 'braids'].includes(L.style)) { R(2, H + 3, 3, 7, hair); R(2, H + 9, 3, 1, hD); }
      if (L.style === 'bob') R(2, H + 3, 3, 5, hair);
      if (L.style === 'bun') { R(1, H, 2, 3, hD); }
      if (L.style === 'pony') { R(1, H + 2, 2, 5, hair); R(1, H + 6, 1, 1, hD); }
      if (L.style === 'spiky') { R(3, H - 1, 1, 1, hair); R(6, H - 1, 1, 1, hair); R(9, H, 1, 1, hair); }
      if (L.style === 'shaggy') R(8, H + 3, 2, 2, hair);
    } else { R(3, H, 6, 1, skin); R(2, H + 1, 8, 2, skin); R(3, H + 1, 3, 1, skL); R(2, H + 3, 2, 3, hair); }
    R(5, H + 4, 1, 2, skD); // ear
    if (capped) { R(2, H, 7, 3, capC); R(8, H + 2, 3, 1, shade(capC, -0.3)); if (L.style === 'kepi') R(2, H + 2, 6, 1, '#e8b44a'); }
    if (L.beard) { R(5, H + 6, 4, 2, hair); R(8, H + 7, 1, 1, hD); }
    if (L.glasses) { R(7, H + 4, 3, 1, '#5a4438'); R(8, H + 4, 1, 1, '#b4dcee'); }
    return;
  }
  // front: face
  R(2, H + 3, 8, 4, skin); R(3, H + 7, 6, 1, skin); R(9, H + 3, 1, 4, skD); R(3, H + 7, 1, 1, skD); R(8, H + 7, 1, 1, skD);
  R(1, H + 4, 1, 2, skin); R(10, H + 4, 1, 2, skD); // ears
  // eyes with a glint, brows, mouth, blush
  R(4, H + 4, 1, 2, eyeB); R(7, H + 4, 1, 2, eyeB); R(4, H + 4, 1, 1, eyeT); R(7, H + 4, 1, 1, eyeT);
  if (!kid) { R(4, H + 3, 1, 1, brow(hD)); R(7, H + 3, 1, 1, brow(hD)); }
  R(5, H + 6, 2, 1, mouth);
  if (L.blush) { R(3, H + 5, 1, 1, mixHex(skin, '#e05a5a', 0.35)); R(8, H + 5, 1, 1, mixHex(skin, '#e05a5a', 0.35)); }
  if (L.age === 'old') { R(3, H + 6, 1, 1, skD); R(8, H + 6, 1, 1, skD); }
  if (hood) {
    R(2, H, 8, 3, top); R(1, H + 2, 1, 7, top); R(10, H + 2, 1, 7, top); R(2, H + 3, 1, 1, top); R(9, H + 3, 1, 1, top);
    R(3, H, 4, 1, shade(top, 0.2)); R(2, H + 3, 8, 1, shade(skin, -0.24)); R(10, H + 2, 1, 7, shade(top, -0.2));
    return;
  }
  // hair
  if (L.style === 'bald') {
    R(3, H, 6, 1, skin); R(2, H + 1, 8, 2, skin); R(3, H + 1, 3, 1, skL); R(9, H + 1, 1, 2, skD);
    R(1, H + 3, 1, 2, hair); R(10, H + 3, 1, 2, hair); R(2, H + 3, 1, 1, hair); R(9, H + 3, 1, 1, hair);
  } else {
    R(3, H, 6, 1, hair); R(2, H + 1, 8, 1, hair); R(1, H + 2, 10, 1, hair); R(3, H + 1, 3, 1, hL); R(2, H + 2, 2, 1, hL);
    // fringe
    if (L.style === 'spiky' || L.style === 'shaggy') { R(2, H + 3, 2, 1, hair); R(5, H + 3, 1, 1, hair); R(8, H + 3, 2, 1, hair); }
    else if (L.style === 'bob' || L.style === 'long' || L.style === 'braids') { R(2, H + 3, 3, 1, hair); R(7, H + 3, 3, 1, hair); }
    else { R(2, H + 3, 2, 1, hair); R(6, H + 3, 4, 1, hair); }
    R(1, H + 3, 1, 1, hair); R(10, H + 3, 1, 1, hair);
    if (L.style === 'spiky') { R(2, H - 1, 1, 1, hair); R(5, H - 1, 1, 1, hair); R(8, H - 1, 1, 1, hair); R(3, H, 1, 1, hL); }
    if (L.style === 'shaggy') { R(1, H + 4, 1, 2, hair); R(10, H + 4, 1, 2, hair); }
    if (L.style === 'long') { R(1, H + 3, 1, 8, hair); R(10, H + 3, 1, 8, hD); R(2, H + 8, 1, 3, hair); R(9, H + 8, 1, 3, hD); }
    if (L.style === 'braids') { R(1, H + 3, 1, 8, hair); R(10, H + 3, 1, 8, hair); for (let y = H + 5; y < H + 11; y += 2) { R(1, y, 1, 1, hD); R(10, y, 1, 1, hD); } R(1, H + 11, 1, 1, '#d94a4a'); R(10, H + 11, 1, 1, '#d94a4a'); }
    if (L.style === 'bob') { R(1, H + 3, 1, 5, hair); R(10, H + 3, 1, 5, hD); R(2, H + 7, 1, 1, hair); R(9, H + 7, 1, 1, hD); }
    if (L.style === 'bun') { R(4, H - 1, 4, 2, hair); R(5, H - 1, 2, 1, hL); R(1, H + 3, 1, 2, hair); R(10, H + 3, 1, 2, hD); }
    if (L.style === 'pony') { R(1, H + 3, 1, 2, hair); R(10, H + 3, 1, 4, hD); R(11, H + 4, 1, 4, hair); }
  }
  if (capped) {
    R(2, H, 8, 3, capC); R(3, H, 4, 1, shade(capC, 0.25)); R(9, H, 1, 3, shade(capC, -0.2));
    R(1, H + 3, 10, 1, shade(capC, -0.35));
    if (L.style === 'kepi') { R(2, H + 2, 8, 1, '#e8b44a'); R(5, H + 1, 2, 1, '#e8b44a'); }
  }
  if (L.beard) { R(2, H + 5, 1, 2, hair); R(9, H + 5, 1, 2, hair); R(3, H + 6, 2, 2, hair); R(7, H + 6, 2, 2, hair); R(4, H + 7, 4, 1, hair); R(4, H + 5, 4, 1, hair); R(5, H + 6, 2, 1, mouth); }
  if (L.glasses) { R(3, H + 4, 1, 1, '#6a5446'); R(5, H + 4, 2, 1, '#6a5446'); R(8, H + 4, 1, 1, '#6a5446'); }
}
// Returns { look, front[3], back[3], side[3], sideL[3] } canvases (14x19, feet at row 17).
function personSprite(look) {
  const frames = dir => [0, 1, 2].map(f => { const p = new P(14, 19, look.seed + f); drawPerson(p, look, dir, f); return finalize(p, '#4a3024', false); });
  const side = frames('side');
  const sideL = side.map(c => { const o = newCanvas(c.width, c.height), x = o.getContext('2d'); x.translate(c.width, 0); x.scale(-1, 1); x.drawImage(c, 0, 0); return o; });
  return { look, front: frames('front'), back: frames('back'), side, sideL };
}
const PORTRAITS = {};
// Head-and-shoulders picture for decision voices, rivals and the citizen card.
function personPortrait(look) {
  const k = JSON.stringify(look);
  if (PORTRAITS[k]) return PORTRAITS[k];
  const p = new P(14, 19, look.seed); drawPerson(p, look, 'front', 0); const fr = finalize(p, '#4a3024', false);
  const c = newCanvas(16, 16), x = c.getContext('2d');
  x.fillStyle = '#e9d9b4'; x.fillRect(0, 0, 16, 16);
  x.fillStyle = '#dcc79c'; x.fillRect(0, 11, 16, 5);
  x.drawImage(fr, 1, look.age === 'kid' ? -2 : 1);
  return (PORTRAITS[k] = c.toDataURL());
}
function strHash(s) { let h = 2166136261; for (const ch of String(s)) { h ^= ch.charCodeAt(0); h = Math.imul(h, 16777619); } return (h >>> 0) % 100000; }
function portraitSprite(seed) {
  const r = mulberry32(seed), pk = a => a[Math.floor(r() * a.length)];
  const p = new P(24, 24, seed), skin = pk(SKIN), hair = pk(HAIR), suit = pk(['#2d3a5a', '#5a2d3a', '#2d4a3a', '#3a3a3a', '#6a4a2a']);
  p.rect(0, 0, 24, 24, '#e9d9b4');
  p.ell(12, 25, 10, 6, suit); p.rect(10, 18, 4, 5, '#f3efe6'); p.rect(11, 19, 2, 5, pk(['#c33', '#36c', '#c93', '#3a3']));
  p.ell(12, 11, 6, 7, skin);
  p.ell(12, 6, 7, 3, hair); p.rect(5, 6, 2, 6, hair); p.rect(17, 6, 2, 5, hair);
  const pe = mixHex(skin, '#3a2630', 0.7); p.rect(9, 10, 2, 2, pe); p.rect(14, 10, 2, 2, pe); p.rect(9, 10, 1, 1, mixHex(pe, '#efe4d4', 0.45)); p.rect(14, 10, 1, 1, mixHex(pe, '#efe4d4', 0.45));
  p.rect(10, 15, 4, 1, mixHex(skin, '#9a4a46', 0.32));
  if (r() < 0.4) p.rect(8, 13, 8, 1, shade(skin, -0.15));
  outlineCanvas(p.c, '#4a3024');
  return p.c;
}

// ---- tiny UI / bubble icons (8x8 bitmaps) ----
const ICON_DEF = {
  drop: ['#4aa3e8', '#c4e6fc', ['...k....', '..k#k...', '..k#k...', '.k#+#k..', 'k##+##k.', 'k#####k.', '.k###k..', '..kkk...']],
  bolt: ['#f5c542', '#fff0a8', ['....kkk.', '...k##k.', '..k##k..', '.k####k.', '.kk##k..', '..k#k...', '..kk....', '..k.....']],
  cross: ['#e04848', '#fff', ['..kkkk..', '..k##k..', 'kkk##kkk', 'k######k', 'k######k', 'kkk##kkk', '..k##k..', '..kkkk..']],
  book: ['#4a78c8', '#f3ecd6', ['........', 'kkkkkkk.', 'k##k++k.', 'k##k++k.', 'k##k++k.', 'k##k++k.', 'kkkkkkk.', '........']],
  home: ['#c8553a', '#f3e3c3', ['...kk...', '..k##k..', '.k####k.', 'k######k', '.k++++k.', '.k+kk+k.', '.k+kk+k.', '.kkkkkk.']],
  job: ['#8a5a32', '#c79a5a', ['..kkkk..', '..k..k..', 'kkkkkkkk', 'k######k', 'k##++##k', 'k######k', 'k######k', 'kkkkkkkk']],
  tree: ['#4c9a3c', '#8a5a32', ['..kkkk..', '.k####k.', 'k######k', 'k######k', '.k####k.', '..kk+k..', '...k+k..', '...kkk..']],
  flame: ['#f08a24', '#ffd257', ['...k....', '..k#k...', '..k#k.k.', '.k##k#k.', 'k##+##k.', 'k#+++#k.', '.k###k..', '..kkk...']],
  shield: ['#3f6fb8', '#f2c94c', ['kkkkkkk.', 'k##+##k.', 'k#+++#k.', 'k##+##k.', '.k###k..', '.k###k..', '..k#k...', '...k....']],
  bag: ['#d0a24a', '#f7e2a8', ['..kkk...', '.k...k..', 'kkkkkkk.', 'k#####k.', 'k##+##k.', 'k#####k.', 'k#####k.', 'kkkkkkk.']],
  wheat: ['#e0b43a', '#f7e08a', ['...k....', '..k#k...', '.k#k+k..', '..k#k...', '.k+k#k..', '..k#k...', '...k....', '...k....']],
  pipe: ['#7a8a52', '#b4c27e', ['........', 'kkkkkk..', 'k#++#k..', 'kkk##k..', '..k##kkk', '..k#++#k', '..kkkkkk', '........']],
  coin: ['#f2c94c', '#fff2b0', ['..kkkk..', '.k####k.', 'k##++##k', 'k#+##+#k', 'k#+##+#k', 'k##++##k', '.k####k.', '..kkkk..']],
  road: ['#b8a684', '#f3efe6', ['kkkkkkkk', 'k######k', 'k######k', 'k++##++k', 'k######k', 'k######k', 'kkkkkkkk', '........']],
  warn: ['#f5c542', '#2a1c12', ['...kk...', '..k##k..', '..k+#k..', '.k#+##k.', '.k#+##k.', 'k######k', 'k##+###k', 'kkkkkkkk']],
  people: ['#3f7fd1', '#f2c9a0', ['.kk..kk.', 'k++kk++k', 'k++kk++k', '.kk..kk.', 'k##kk##k', 'k##kk##k', 'k##kk##k', 'kkkkkkkk']],
  mug: ['#e3a83a', '#fff6d8', ['.kkkk...', 'k++++k..', 'k####kk.', 'k####k.k', 'k####k.k', 'k####kk.', 'k####k..', '.kkkk...']],
  lantern: ['#e8e4d8', '#fff2b0', ['...kk...', '..k..k..', '.kkkkkk.', '.k#++#k.', '.k++++k.', '.k#++#k.', '.kkkkkk.', '..kkkk..']],
  crown: ['#f2c94c', '#d94a4a', ['........', 'k..k..k.', 'kk.k.kk.', 'k#k#k#k.', 'k#+#+#k.', 'k#####k.', 'kkkkkkk.', '........']],
  heart: ['#e04868', '#ff9ab0', ['........', '.kk.kk..', 'k++k##k.', 'k+####k.', 'k#####k.', '.k###k..', '..k#k...', '...k....']],
  grump: ['#8a8f98', '#f5c542', ['..kkk...', '.k###kk.', 'k######k', 'k######k', '.kk+kkk.', '..k+k...', '.k+k....', '.kk.....']],
  skull: ['#e8e4d8', '#2a1c12', ['.kkkkk..', 'k#####k.', 'k#+#+#k.', 'k#+#+#k.', 'k##k##k.', '.k###k..', '.k#k#k..', '.kkkkk..']],
};
const ICONS = {};
function makeIcon(name) {
  const [c1, c2, rows] = ICON_DEF[name];
  const p = new P(8, 8, 1);
  rows.forEach((row, y) => [...row].forEach((ch, x) => { if (ch === 'k') p.px(x, y, '#2a1c12'); else if (ch === '#') p.px(x, y, c1); else if (ch === '+') p.px(x, y, c2); }));
  return p.c;
}

// ---- buildings ----
const ROOFS = ['#b5462f', '#3f6aa6', '#4b8a46', '#8b5a36', '#2f8a86', '#7a4a8a'];
const WALLS = [{ c: '#cf9152', s: 'wood' }, { c: '#e8d9b5', s: 'plaster' }, { c: '#c46f55', s: 'brick' }, { c: '#bfa88e', s: 'stone' }];

function spHouse(v, level) {
  const up = level === 1 ? 10 : 20, W = 32, H = 32 + up, p = new P(W, H, 11 + v * 31 + level);
  const R = ROOFS[v % ROOFS.length], WL = WALLS[(v >> 1) % WALLS.length];
  const wallH = level === 1 ? 17 : 27, wy = H - wallH;
  wall(p, 3, wy, 26, wallH - 1, WL.c, WL.s);
  roofGable(p, 1, 1, 30, wy, R);
  if (v % 3 !== 2) chimney(p, 21, 0, 8);
  door(p, 14, H - 11, 5, 9, ['#7a4a2a', '#3f5f8a', '#5a7a3a', '#8a3a3a'][v % 4]);
  p.rect(12, H - 2, 9, 1, '#a89a88');
  if (level === 1) { win(p, 6, wy + 5, 5, 5); win(p, 22, wy + 5, 5, 5); flowerBox(p, 5, wy + 12, 7); }
  else {
    win(p, 6, wy + 4, 5, 5); win(p, 14, wy + 4, 5, 5); win(p, 22, wy + 4, 5, 5);
    win(p, 6, wy + 15, 5, 5); win(p, 22, wy + 15, 5, 5); flowerBox(p, 5, wy + 22, 7); flowerBox(p, 21, wy + 22, 7);
    p.rect(3, wy + 12, 26, 1, shade(WL.c, -0.3));
  }
  return v % 3 !== 2 ? { img: finalize(p), up, chim: [23, 1] } : { img: finalize(p), up };
}
function spApartment(v) {
  const up = 34, W = 32, H = 32 + up, p = new P(W, H, 300 + v);
  const col = ['#b8664a', '#a45a48', '#c98a5a'][v % 3];
  roofFlat(p, 2, 3, 28, 14, '#8f857a');
  p.rect(5, 0, 6, 5, '#b9b2a6'); p.rect(5, 0, 6, 1, '#d6d0c4'); // water tank / vent
  p.rect(20, 1, 4, 4, '#6b6560');
  wall(p, 3, 17, 26, H - 18, col, 'brick');
  for (let r = 0; r < 4; r++) for (let c = 0; c < 4; c++) { if (r === 3 && (c === 1 || c === 2)) continue; win(p, 5 + c * 6, 21 + r * 10, 3, 5, '#e9dcc0'); }
  door(p, 13, H - 11, 6, 9, '#3f4f6a');
  p.rect(11, H - 13, 10, 2, '#2f7a6a'); p.rect(11, H - 13, 10, 1, '#45a08c');
  return { img: finalize(p), up };
}
function spShop(v) {
  const up = 12, W = 32, H = 32 + up, p = new P(W, H, 400 + v);
  const aw = [['#d94a4a', '#f6efe2'], ['#3f8fd1', '#f6efe2'], ['#4fa858', '#f6efe2'], ['#e3a83a', '#fff']][v % 4];
  const wy = H - 19;
  wall(p, 3, wy, 26, 18, ['#f0e2c4', '#e6d0e0', '#d6e6d0'][v % 3], 'plaster');
  roofGable(p, 1, 1, 30, wy, ['#6d4f8a', '#4a6a8a', '#8a5a36'][v % 3]);
  p.rect(7, 3, 18, 6, '#6b4426'); p.rect(8, 4, 16, 4, '#f3e6c6'); for (let i = 0; i < 4; i++) p.rect(10 + i * 3, 5, 2, 2, aw[0]);
  for (let x = 0; x < 28; x++) { const c = Math.floor(x / 3) % 2 ? aw[1] : aw[0]; p.rect(2 + x, wy + 1, 1, 5, c); if (x % 3 === 1) p.px(2 + x, wy + 6, c); }
  p.rect(5, wy + 9, 7, 6, '#4f80ad'); p.rect(5, wy + 9, 7, 2, '#9fd0ee');
  p.rect(20, wy + 9, 7, 6, '#4f80ad'); p.rect(20, wy + 9, 7, 2, '#9fd0ee');
  p.px(7, wy + 13, '#e3a83a'); p.px(9, wy + 14, '#d94a4a'); p.px(23, wy + 13, '#4fa858');
  door(p, 14, H - 10, 4, 8, '#6b4426');
  p.rect(1, H - 6, 3, 4, '#a0744a'); p.rect(1, H - 7, 3, 1, '#e3a83a');
  return { img: finalize(p), up };
}
function spOffice(v) {
  const up = 42, W = 32, H = 32 + up, p = new P(W, H, 500 + v);
  roofFlat(p, 3, 4, 26, 10, '#7d8590');
  p.rect(15, 0, 1, 5, '#555'); p.px(15, 0, '#e04848');
  p.rect(3, 14, 26, H - 15, '#3d5f86');
  for (let y = 0; y < H - 20; y += 4) for (let x = 0; x < 24; x += 4) p.rect(4 + x, 16 + y, 3, 3, (x + y) % 12 === 0 ? '#a9d6f2' : '#6aa2cf');
  for (let k = 0; k < 3; k++) for (let i = 0; i < H - 18; i++) { const x = 4 + ((i + k * 9) % 24); p.px(x, 16 + i, 'rgba(255,255,255,0.18)'); }
  p.rect(3, 14, 26, 2, '#2b4563');
  p.rect(11, H - 11, 10, 9, '#2b4563'); p.rect(12, H - 10, 8, 8, '#9fd0ee'); p.rect(15, H - 10, 1, 8, '#2b4563');
  return { img: finalize(p), up };
}
function spFarm(v) {
  const up = 10, W = 48, H = 48 + up, p = new P(W, H, 600 + v);
  // field
  const fx = 2, fy = 18, fw = 44, fh = H - 20;
  p.rect(fx, fy, fw, fh, '#8a5a35');
  for (let y = 0; y < fh; y += 4) { p.rect(fx, fy + y, fw, 1, '#6e4528'); p.rect(fx, fy + y + 1, fw, 1, '#9a6a42'); }
  const crop = ['#5aa040', '#e3a83a', '#e07a2a', '#7cc254'][v % 4];
  for (let y = 2; y < fh - 1; y += 4) for (let x = 2; x < fw - 1; x += 3) {
    if (x < 22 && y < 10) continue;
    p.px(fx + x, fy + y, '#3f7a2c'); p.px(fx + x, fy + y - 1, '#5aa040'); p.px(fx + x - 1, fy + y, '#4f9a3a');
    if (p.rand() < 0.4) p.px(fx + x + 1, fy + y, crop);
  }
  // fence
  for (let x = 1; x < W - 1; x += 4) p.rect(x, H - 4, 1, 3, '#7a4a2a');
  p.rect(1, H - 3, W - 2, 1, '#a0744a');
  // barn
  const bx = 2, by = 0;
  p.rect(bx, by + 6, 22, 6, '#8a2f24'); // roof
  for (let i = 0; i < 6; i++) p.rect(bx - 1 + (i < 3 ? 0 : 0), by + 6 + i, 24, 1, i % 2 ? '#a83a2c' : '#8a2f24');
  p.rect(bx + 2, by + 2, 18, 4, '#7a2a20'); p.rect(bx + 2, by + 2, 18, 1, '#b5473a');
  p.rect(bx, by + 12, 22, 14, '#b5432f');
  for (let x = 1; x < 22; x += 3) p.rect(bx + x, by + 12, 1, 14, '#9a3626');
  p.rect(bx + 7, by + 15, 8, 11, '#f0e6d2'); p.rect(bx + 8, by + 16, 6, 10, '#8a2f24');
  for (let i = 0; i < 6; i++) { p.px(bx + 8 + i, by + 16 + i * 1.6, '#f0e6d2'); p.px(bx + 13 - i, by + 16 + i * 1.6, '#f0e6d2'); }
  p.rect(bx + 9, by + 8, 4, 3, '#f0e6d2'); p.rect(bx + 10, by + 9, 2, 2, '#4f80ad');
  // silo
  p.rect(28, 2, 8, 18, '#c8c2b4'); p.rect(28, 2, 2, 18, '#e6e0d2'); p.rect(34, 2, 2, 18, '#a29a8a');
  p.ell(32, 2, 4, 2, '#8a8478'); for (let y = 5; y < 20; y += 4) p.rect(28, y, 8, 1, '#a29a8a');
  // hay
  p.ell(41, 14, 4, 3, '#e3c35a'); p.ell(40, 13, 2, 1, '#f3dc8a');
  return { img: finalize(p), up };
}
function spFactory(v) {
  const up = 28, W = 48, H = 48 + up, p = new P(W, H, 700 + v);
  // chimney
  p.rect(37, 0, 7, 40, '#a24a3a'); for (let y = 2; y < 40; y += 8) p.rect(37, y, 7, 3, '#e8e2d6');
  p.rect(37, 0, 2, 40, 'rgba(255,255,255,0.18)'); p.rect(36, 0, 9, 2, '#5a2a20');
  // sawtooth roof
  const ry = 14, rh = 24;
  p.rect(2, ry, 34, rh, '#7f858d');
  for (let t = 0; t < 3; t++) {
    const x0 = 2 + t * 12;
    for (let y = 0; y < rh; y++) { p.rect(x0, ry + y, 9, 1, y % 3 === 0 ? '#9aa1a9' : '#8a9199'); }
    p.rect(x0 + 9, ry, 3, rh, '#5e9ac8'); p.rect(x0 + 9, ry, 1, rh, '#a9d6f2');
  }
  p.rect(2, ry + rh - 2, 44, 2, '#4f545a');
  p.rect(36, ry + 6, 10, rh - 6, '#8a9199');
  // walls
  wall(p, 2, ry + rh, 44, H - ry - rh - 1, '#9a6b55', 'brick');
  p.rect(18, H - 14, 12, 12, '#5a5f66'); for (let y = 0; y < 12; y += 2) p.rect(18, H - 14 + y, 12, 1, '#4a4f55');
  win(p, 6, ry + rh + 5, 7, 4, '#d6d0c4'); win(p, 34, ry + rh + 5, 7, 4, '#d6d0c4');
  p.rect(4, H - 7, 6, 5, '#7a5a3a'); p.rect(4, H - 7, 6, 1, '#a0744a'); p.rect(11, H - 5, 4, 3, '#7a5a3a');
  return { img: finalize(p), up, smoke: [[40, 0]] };
}
function spClinic() {
  const up = 12, W = 32, H = 32 + up, p = new P(W, H, 801);
  const wy = H - 18;
  wall(p, 3, wy, 26, 17, '#eef0ea', 'plaster');
  roofGable(p, 1, 1, 30, wy, '#3d8f8a');
  p.rect(12, 3, 9, 9, '#f6f6f2'); p.rect(15, 4, 3, 7, '#e04848'); p.rect(13, 6, 7, 3, '#e04848');
  win(p, 6, wy + 5, 5, 5); win(p, 22, wy + 5, 5, 5);
  door(p, 13, H - 11, 7, 9, '#5aa0a0');
  p.rect(12, H - 2, 9, 1, '#c8c2b4');
  return { img: finalize(p), up };
}
function spHospital() {
  const up = 26, W = 48, H = 48 + up, p = new P(W, H, 802);
  roofFlat(p, 2, 2, 44, 26, '#c9c6be');
  p.ell(14, 14, 8, 8, '#e3a83a'); p.ell(14, 14, 6, 6, '#c9c6be');
  p.rect(11, 10, 2, 9, '#f6f6f2'); p.rect(16, 10, 2, 9, '#f6f6f2'); p.rect(11, 14, 7, 2, '#f6f6f2');
  p.rect(30, 6, 10, 8, '#8a8a8a'); p.rect(31, 7, 8, 2, '#a0a0a0');
  wall(p, 2, 28, 44, H - 29, '#f1f2ee', 'plaster');
  for (let r = 0; r < 3; r++) for (let c = 0; c < 6; c++) { if (r === 2 && c >= 2 && c <= 3) continue; win(p, 5 + c * 7, 32 + r * 11, 4, 5, '#d6e8f0'); }
  p.rect(19, 30, 10, 10, '#e04848'); p.rect(22, 31, 4, 8, '#fff'); p.rect(20, 33, 8, 4, '#fff');
  p.rect(16, H - 14, 16, 3, '#3d8f8a'); door(p, 19, H - 11, 10, 9, '#5aa0a0');
  // ambulance
  p.rect(36, H - 8, 9, 6, '#f6f6f2'); p.rect(36, H - 6, 9, 1, '#e04848'); p.rect(42, H - 7, 3, 2, '#8fc2e6'); p.px(37, H - 2, '#222'); p.px(43, H - 2, '#222');
  return { img: finalize(p), up };
}
function spSchool() {
  const up = 22, W = 48, H = 32 + up, p = new P(W, H, 803);
  const wy = H - 20;
  wall(p, 3, wy, 42, 19, '#c4704d', 'brick');
  roofGable(p, 1, 6, 46, wy - 6, '#4b5a6e');
  // tower
  p.rect(19, 0, 10, 2, '#3a4658'); p.rect(18, 2, 12, 3, '#4b5a6e');
  p.rect(20, 5, 8, 14, '#d8c9a8'); p.rect(21, 7, 6, 6, '#3a2a1a'); p.rect(23, 8, 2, 4, '#e3b33a');
  p.ell(24, 16, 2, 2, '#f6f2e6'); p.px(24, 15, '#2a1c12'); p.px(25, 16, '#2a1c12');
  for (let c = 0; c < 6; c++) if (c !== 2 && c !== 3) win(p, 6 + c * 7, wy + 5, 4, 5);
  door(p, 21, H - 11, 6, 9, '#2f5a8a');
  p.rect(1, wy - 6, 1, 14, '#888'); p.rect(2, wy - 6, 5, 3, '#d94a4a'); p.rect(2, wy - 5, 5, 1, '#f6efe2');
  return { img: finalize(p), up };
}
function spPolice() {
  const up = 12, W = 32, H = 32 + up, p = new P(W, H, 804);
  const wy = H - 18;
  wall(p, 3, wy, 26, 17, '#c8ccd2', 'stone');
  roofGable(p, 1, 1, 30, wy, '#2e4a7a');
  p.rect(13, 0, 6, 3, '#3a5a9a'); p.rect(15, 0, 2, 2, '#7ab8ff');
  p.rect(11, 4, 10, 8, '#2e4a7a'); p.rect(12, 5, 8, 6, '#f2c94c'); p.rect(15, 5, 2, 6, '#2e4a7a'); p.rect(13, 7, 6, 2, '#2e4a7a');
  win(p, 6, wy + 5, 5, 5, '#9aa3ad'); win(p, 22, wy + 5, 5, 5, '#9aa3ad');
  door(p, 13, H - 11, 6, 9, '#2e4a7a');
  return { img: finalize(p), up };
}
function spFire() {
  const up = 14, W = 32, H = 32 + up, p = new P(W, H, 805);
  const wy = H - 20;
  wall(p, 3, wy, 26, 19, '#b5432f', 'brick');
  roofGable(p, 1, 1, 30, wy, '#4f3a34');
  p.rect(12, 3, 8, 5, '#f2c94c'); p.rect(13, 4, 6, 3, '#b5432f');
  p.rect(6, wy + 5, 20, 13, '#e8e2d6');
  for (let i = 0; i < 4; i++) { p.rect(7, wy + 6 + i * 3, 18, 2, i === 0 ? '#9fd0ee' : '#d94a4a'); }
  p.rect(15, wy + 5, 2, 13, '#e8e2d6');
  p.rect(26, wy + 4, 2, 6, '#3a3a3a'); p.px(27, wy + 4, '#e04848');
  return { img: finalize(p), up };
}
function spPark(v) {
  const up = 10, W = 32, H = 32 + up, p = new P(W, H, 900 + v);
  p.rect(1, up + 1, 30, 30, '#7cc552');
  for (let i = 0; i < 40; i++) p.px(p.ri(2, 29), p.ri(up + 2, H - 3), p.rand() < 0.5 ? '#6ab546' : '#93d466');
  p.rect(14, up + 1, 4, 30, '#dccca6'); p.rect(1, up + 14, 30, 4, '#dccca6');
  p.ell(16, up + 16, 6, 5, '#b8b0a2'); p.ell(16, up + 16, 4, 3, '#6fb7ea'); p.ell(15, up + 15, 1, 1, '#d4ecfa'); p.rect(16, up + 11, 1, 5, '#d4ecfa');
  for (const [x, y] of [[5, up + 24], [25, up + 24]]) for (let i = 0; i < 6; i++) p.px(x + p.ri(-3, 3), y + p.ri(-2, 2), pick(['#f06a8a', '#f5d65b', '#f4f4f4', '#b07ae0']));
  p.rect(22, H - 6, 7, 2, '#8a5a32'); p.rect(22, H - 4, 1, 2, '#5a3a22'); p.rect(28, H - 4, 1, 2, '#5a3a22');
  const t = (cx, cy) => { p.rect(cx - 1, cy, 3, 6, '#6b4426'); p.ell(cx, cy - 3, 5, 5, '#3f8a34'); p.ell(cx - 1, cy - 4, 3, 3, '#5aab44'); p.px(cx - 2, cy - 6, '#86cc5c'); };
  t(6, up + 4); t(26, up + 4);
  return { img: finalize(p), up };
}
function spStadium() {
  const up = 8, W = 48, H = 48 + up, p = new P(W, H, 950);
  p.rect(1, 1, 46, 14, '#8a8f98');
  for (let r = 0; r < 4; r++) for (let x = 2; x < 46; x += 2) p.rect(x, 2 + r * 3, 1, 2, pick(['#d94a4a', '#3f7fd1', '#f2c94c', '#f2efe6', '#4fa858']));
  p.rect(1, 13, 46, 2, '#5f646b');
  p.rect(1, 15, 46, H - 16, '#5fae46');
  for (let x = 1; x < 47; x += 6) p.rect(x, 15, 3, H - 16, '#68b84e');
  p.rect(4, 18, 40, 1, '#f6f6f2'); p.rect(4, H - 4, 40, 1, '#f6f6f2'); p.rect(4, 18, 1, H - 21, '#f6f6f2'); p.rect(43, 18, 1, H - 21, '#f6f6f2');
  p.rect(24, 18, 1, H - 21, '#f6f6f2'); p.ell(24, (18 + H - 4) >> 1, 5, 5, '#f6f6f2'); p.ell(24, (18 + H - 4) >> 1, 4, 4, '#5fae46');
  p.rect(2, 30, 2, 10, '#f6f6f2'); p.rect(44, 30, 2, 10, '#f6f6f2');
  return { img: finalize(p), up };
}
function spWell() {
  const up = 12, W = 16, H = 16 + up, p = new P(W, H, 960);
  p.ell(8, H - 6, 6, 4, '#8f8a84'); p.ell(8, H - 7, 4, 2, '#2f4a6a'); p.ell(8, H - 7, 2, 1, '#4f7aa6');
  for (let x = 2; x < 15; x += 3) p.px(x, H - 4, '#6b6660');
  p.rect(2, 4, 1, H - 9, '#6b4426'); p.rect(13, 4, 1, H - 9, '#6b4426');
  p.rect(0, 2, 16, 4, '#8a3a2a'); p.rect(0, 2, 16, 1, '#b5543a'); p.rect(0, 5, 16, 1, '#5a2a1a');
  p.rect(7, 6, 1, 5, '#555'); p.rect(6, 11, 3, 2, '#7a4a2a');
  return { img: finalize(p), up };
}
function spWaterTower() {
  const up = 30, W = 32, H = 32 + up, p = new P(W, H, 961);
  for (const x of [6, 25]) p.rect(x, 26, 2, H - 28, '#6b4426');
  for (const x of [11, 20]) p.rect(x, 26, 2, H - 26, '#7a5030');
  for (let i = 0; i < 2; i++) { const y = 34 + i * 12; for (let k = 0; k < 14; k++) { p.px(8 + k, y + Math.floor(k / 2), '#5a3a22'); p.px(24 - k, y + Math.floor(k / 2), '#5a3a22'); } }
  p.rect(4, 8, 24, 18, '#9a6a3f'); for (let x = 5; x < 28; x += 3) p.rect(x, 8, 1, 18, '#7d5330');
  p.rect(4, 8, 3, 18, '#b07c4a'); p.rect(25, 8, 3, 18, '#6d4528');
  for (const y of [11, 17, 23]) p.rect(4, y, 24, 1, '#4a4a4a');
  p.rect(3, 25, 26, 2, '#5a3a22');
  for (let y = 0; y < 8; y++) { const hw = Math.round(3 + y * 1.7); p.rect(16 - hw, y + 1, hw * 2, 1, y % 2 ? '#3f6aa6' : '#4a78b8'); }
  p.rect(15, 0, 2, 2, '#2f4a7a');
  p.rect(18, H - 9, 10, 7, '#c8c2b4'); p.rect(18, H - 10, 10, 2, '#3f6aa6'); door(p, 21, H - 7, 3, 5, '#5a3a22');
  return { img: finalize(p), up };
}
function spWind() {
  const up = 34, W = 16, H = 16 + up, p = new P(W, H, 962);
  p.ell(8, H - 4, 5, 2, '#9a958c');
  for (let y = 6; y < H - 4; y++) { const w = 2 + Math.floor((y - 6) / 14); p.rect(8 - (w >> 1), y, w, 1, '#efeee8'); p.px(8 - (w >> 1), y, '#ffffff'); }
  p.rect(6, 4, 5, 4, '#dcdad2'); p.rect(6, 4, 5, 1, '#fff');
  return { img: finalize(p), up, hub: [8, 6] };
}
function spCoal() {
  const up = 36, W = 48, H = 48 + up, p = new P(W, H, 963);
  for (const x of [28, 38]) { p.rect(x, 0, 7, 46, '#8d8f93'); p.rect(x, 0, 2, 46, '#b0b3b8'); p.rect(x + 5, 0, 2, 46, '#6e7075'); p.rect(x - 1, 0, 9, 2, '#4f5155'); p.rect(x, 8, 7, 2, '#d94a4a'); }
  roofGable(p, 1, 20, 26, 22, '#7a4a3a');
  p.rect(27, 30, 20, 14, '#6e7075');
  wall(p, 2, 42, 44, H - 43, '#9a9c9f', 'stone');
  p.rect(18, H - 14, 12, 12, '#4f5155'); for (let y = 0; y < 12; y += 2) p.rect(18, H - 14 + y, 12, 1, '#3f4145');
  win(p, 6, 47, 6, 4, '#b8b8b8'); win(p, 36, 47, 6, 4, '#b8b8b8');
  p.ell(7, H - 4, 5, 3, '#2a2a2e'); p.ell(6, H - 5, 3, 2, '#3a3a40'); p.px(5, H - 6, '#5a5a60');
  return { img: finalize(p), up, smoke: [[31, 0], [41, 0]] };
}
function spSolar() {
  const up = 4, W = 48, H = 48 + up, p = new P(W, H, 964);
  p.rect(1, 5, 46, H - 6, '#86b860');
  for (let i = 0; i < 30; i++) p.px(p.ri(2, 45), p.ri(6, H - 2), '#74a650');
  for (let r = 0; r < 4; r++) {
    const y = 1 + r * 13;
    p.rect(3, y + 9, 42, 2, 'rgba(0,0,0,0.25)');
    for (let x = 3; x < 45; x += 2) p.rect(x, y + 9, 1, 3, '#777');
    p.rect(3, y, 42, 9, '#244a86');
    for (let x = 3; x < 45; x += 4) p.rect(x, y, 1, 9, '#6c8fc9');
    p.rect(3, y + 4, 42, 1, '#6c8fc9'); p.rect(3, y, 42, 1, '#9cb8e6');
  }
  return { img: finalize(p), up };
}
function spSewage() {
  const up = 10, W = 48, H = 48 + up, p = new P(W, H, 965);
  p.rect(1, up + 1, 46, H - up - 2, '#b9b4a8');
  for (let i = 0; i < 40; i++) p.px(p.ri(2, 45), p.ri(up + 2, H - 3), '#a8a396');
  for (const [cx, cy] of [[13, up + 13], [35, up + 13]]) { p.ell(cx, cy, 10, 8, '#e0dbce'); p.ell(cx, cy, 8, 6, '#7a8a52'); p.ell(cx - 2, cy - 2, 3, 2, '#9aaa6c'); p.rect(cx - 8, cy, 16, 1, '#5a5a50'); }
  p.rect(6, H - 16, 14, 13, '#c8c2b4'); roofGable(p, 5, H - 22, 16, 7, '#5a7a4a'); win(p, 9, H - 12, 3, 3); door(p, 15, H - 11, 3, 8, '#5a5a50');
  p.rect(24, H - 8, 22, 3, '#6b7a8a'); p.rect(24, H - 8, 22, 1, '#8a9aaa');
  return { img: finalize(p), up };
}
function spTownHall() {
  const up = 40, W = 48, H = 48 + up, p = new P(W, H, 970);
  const wy = H - 26;
  wall(p, 3, wy, 42, 25, '#e6d9b8', 'stone');
  roofGable(p, 1, 14, 46, wy - 14, '#34507a');
  // tower
  p.rect(18, 4, 12, 30, '#e6d9b8'); p.rect(18, 4, 2, 30, '#f6eed8'); p.rect(28, 4, 2, 30, '#c7b994');
  for (let y = 0; y < 8; y++) { const hw = Math.max(1, Math.round(7 - y * 0.85)); p.rect(24 - hw, -1 + y + 1, hw * 2, 1, y % 2 ? '#2a4266' : '#34507a'); }
  p.ell(24, 14, 4, 4, '#f6f2e6'); p.ell(24, 14, 4, 4, '#f6f2e6'); p.rect(24, 11, 1, 4, '#2a1c12'); p.rect(24, 14, 3, 1, '#2a1c12');
  p.rect(20, 21, 8, 8, '#4f80ad'); p.rect(20, 21, 8, 2, '#9fd0ee'); p.rect(23, 21, 2, 8, '#e6d9b8');
  p.rect(23, 0, 1, 3, '#555');
  // columns + portico
  p.rect(10, wy + 2, 28, 3, '#f6eed8');
  for (let c = 0; c < 5; c++) { p.rect(11 + c * 6, wy + 5, 3, 16, '#f8f3e6'); p.rect(13 + c * 6, wy + 5, 1, 16, '#cfc4a6'); }
  door(p, 20, H - 12, 8, 10, '#6b3a2a');
  win(p, 5, wy + 8, 3, 7, '#f6eed8'); win(p, 40, wy + 8, 3, 7, '#f6eed8');
  p.rect(8, H - 3, 32, 2, '#d8cdb0'); p.rect(10, H - 5, 28, 2, '#e8dfc6');
  return { img: finalize(p), up, flag: [24, 0] };
}
function spBar(v) {
  const up = 14, W = 32, H = 32 + up, p = new P(W, H, 1100 + v);
  const wy = H - 20;
  wall(p, 3, wy, 26, 19, ['#9a6a3f', '#8a5a36'][v % 2], 'wood');
  roofGable(p, 1, 1, 30, wy, ['#5a3a2a', '#3f4a3a'][v % 2]);
  // false front sign board
  p.rect(6, 2, 20, 8, '#6b4426'); p.rect(7, 3, 18, 6, '#e8d4a0');
  p.rect(10, 4, 4, 4, '#e3a83a'); p.rect(10, 4, 4, 1, '#fff6d8'); p.rect(14, 5, 1, 2, '#e3a83a'); // mug
  p.rect(17, 5, 6, 1, '#6b4426'); p.rect(17, 7, 4, 1, '#6b4426');
  // warm lit windows
  for (const x of [5, 22]) { p.rect(x - 1, wy + 5, 7, 7, '#5a3a22'); p.rect(x, wy + 6, 5, 5, '#f6c05a'); p.rect(x, wy + 6, 5, 1, '#ffe7a0'); p.rect(x + 2, wy + 6, 1, 5, '#5a3a22'); }
  // swinging doors
  p.rect(13, H - 12, 7, 10, '#2a1a12'); p.rect(13, H - 9, 3, 5, '#a0744a'); p.rect(17, H - 9, 3, 5, '#a0744a');
  // porch + barrels
  p.rect(2, H - 3, 28, 2, '#7a5030');
  for (const x of [3, 26]) { p.rect(x, H - 8, 4, 6, '#8a5a32'); p.rect(x, H - 7, 4, 1, '#4a4a4a'); p.rect(x, H - 4, 4, 1, '#4a4a4a'); }
  return { img: finalize(p), up };
}
function spClub(v) {
  const up = 18, W = 32, H = 32 + up, p = new P(W, H, 1200 + v);
  const wy = H - 22;
  roofFlat(p, 2, 4, 28, wy - 4, '#3a2a44');
  wall(p, 3, wy, 26, 21, '#4a2f5a', 'brick');
  // neon sign: heart + bars
  p.rect(5, 0, 22, 8, '#1a1020'); p.rect(6, 1, 20, 6, '#2a1830');
  p.px(9, 2, '#ff5fb8'); p.px(11, 2, '#ff5fb8'); p.rect(8, 3, 5, 1, '#ff5fb8'); p.rect(9, 4, 3, 1, '#ff5fb8'); p.px(10, 5, '#ff5fb8');
  p.rect(15, 3, 9, 1, '#7ae8ff'); p.rect(15, 5, 6, 1, '#7ae8ff');
  // blacked windows with purple glow
  for (const x of [5, 22]) { p.rect(x, wy + 5, 5, 6, '#1a1020'); p.rect(x, wy + 10, 5, 1, '#c060ff'); }
  // marquee + door
  p.rect(10, wy + 4, 12, 3, '#ff5fb8'); for (let x = 10; x < 22; x += 2) p.px(x, wy + 5, '#fff2fa');
  p.rect(12, H - 12, 8, 10, '#120a16'); p.rect(15, H - 12, 1, 10, '#3a2a44');
  // velvet rope
  p.rect(6, H - 6, 1, 4, '#d8c070'); p.rect(25, H - 6, 1, 4, '#d8c070'); p.rect(7, H - 5, 4, 1, '#b02040'); p.rect(21, H - 5, 4, 1, '#b02040');
  // bouncer
  p.rect(23, H - 11, 3, 3, '#c68652'); p.rect(22, H - 8, 5, 5, '#111');
  return { img: finalize(p, '#3a2440'), up, glow: [5, 0, 22, 8] };
}
function spUniversity() {
  const up = 30, W = 48, H = 48 + up, p = new P(W, H, 1300);
  const wy = H - 28;
  wall(p, 2, wy, 44, 27, '#d8cfbc', 'stone');
  roofGable(p, 0, 16, 48, wy - 16, '#5a4a6e');
  // copper dome
  p.rect(16, 14, 16, 10, '#d8cfbc');
  p.ell(24, 14, 9, 9, '#4f9a86'); p.ell(22, 12, 5, 5, '#6fbaa4'); p.ell(21, 10, 2, 2, '#a0dccc');
  p.rect(14, 14, 20, 2, '#3a7a68'); p.rect(15, 16, 18, 8, '#e6ddc8');
  for (let c = 0; c < 4; c++) p.rect(17 + c * 4, 17, 2, 7, '#bfb49c');
  p.rect(23, 2, 2, 4, '#c8a040'); p.px(23, 1, '#f2d36b');
  // columns + pediment
  for (let y = 0; y < 5; y++) p.rect(24 - (y * 3 + 2), wy + y, (y * 3 + 2) * 2, 1, y === 4 ? '#bfb49c' : '#efe8d6');
  for (let c = 0; c < 6; c++) { p.rect(10 + c * 5, wy + 6, 3, 17, '#f6f0e2'); p.rect(12 + c * 5, wy + 6, 1, 17, '#c9bfa6'); }
  door(p, 21, H - 12, 6, 10, '#4a3a5a');
  win(p, 4, wy + 8, 3, 8, '#efe8d6'); win(p, 41, wy + 8, 3, 8, '#efe8d6');
  p.rect(6, H - 3, 36, 2, '#c9bfa6'); p.rect(8, H - 5, 32, 2, '#e6ddc8');
  return { img: finalize(p), up, flag: [24, 0] };
}
function spBarracks() {
  const up = 16, W = 48, H = 32 + up, p = new P(W, H, 1400);
  const wy = H - 18;
  // palisade at back
  for (let x = 1; x < W - 1; x += 3) { p.rect(x, 4, 3, wy - 2, '#7a5030'); p.rect(x, 4, 1, wy - 2, '#9a6a3f'); p.px(x + 1, 3, '#7a5030'); }
  wall(p, 4, wy, 40, 17, '#8f8a80', 'stone');
  p.rect(3, wy - 4, 42, 5, '#4a4f3a'); p.rect(3, wy - 4, 42, 1, '#6a7050');
  for (let x = 4; x < 44; x += 4) p.rect(x, wy - 6, 2, 2, '#8f8a80');
  for (const x of [8, 34]) { p.rect(x, wy + 5, 6, 3, '#1a1a1a'); p.rect(x, wy + 5, 6, 1, '#3a3a3a'); }
  p.rect(19, H - 13, 10, 11, '#3a2a1a'); for (let x = 20; x < 29; x += 2) p.rect(x, H - 13, 1, 11, '#5a4a3a');
  p.rect(2, wy - 14, 1, 14, '#555');
  return { img: finalize(p), up, flag: [3, wy - 14], flagCol: '#3a3a3a' };
}
function spChapel() {
  const up = 30, W = 32, H = 32 + up, p = new P(W, H, 1500);
  const wy = H - 20;
  wall(p, 4, wy, 24, 19, '#efece4', 'plaster');
  roofGable(p, 2, 14, 28, wy - 14, '#6a6a72');
  // steeple
  p.rect(13, 8, 6, 14, '#efece4'); p.rect(13, 8, 1, 14, '#ffffff');
  for (let y = 0; y < 8; y++) { const hw = Math.max(1, Math.round(4 - y * 0.45)); p.rect(16 - hw, y, hw * 2, 1, '#55555e'); }
  p.rect(14, 11, 4, 5, '#2a2a30'); p.rect(15, 12, 2, 3, '#fff2b8'); p.px(15, 12, '#ffffff');
  // pale lantern over the door
  door(p, 13, H - 12, 6, 10, '#3a3a42');
  p.rect(15, wy + 1, 2, 3, '#fff6d0'); p.rect(14, wy, 4, 1, '#55555e');
  win(p, 6, wy + 6, 3, 7, '#d8d4c8'); win(p, 23, wy + 6, 3, 7, '#d8d4c8');
  p.rect(2, H - 3, 28, 2, '#bcb8ae');
  return { img: finalize(p, '#3a3640'), up, lantern: [16, 13] };
}
function spTent(v) {
  const p = new P(20, 16, 1600 + v);
  const col = v % 2 ? '#2e4a7a' : '#3a5a8a';
  for (let y = 0; y < 11; y++) { const hw = Math.round(1 + y * 0.85); p.rect(10 - hw, 3 + y, hw * 2 + 1, 1, y % 3 === 0 ? shade(col, 0.15) : col); }
  p.rect(9, 7, 3, 7, '#14203a');
  p.rect(10, 0, 1, 4, '#5a4a3a'); p.rect(11, 0, 4, 2, '#e3b33a');
  p.rect(1, 14, 18, 1, shade(col, -0.3));
  return finalize(p, '#2a3444');
}
// a settler's tent: patched canvas on crooked poles, nothing like the Republic's tidy blue ones
function spCampTent(v) {
  const p = new P(20, 16, 1700 + v);
  const col = ['#c9b48a', '#b59a70', '#a8946e'][v % 3], patch = ['#8f7a5a', '#d6c49e', '#9a6a4a'][(v + 1) % 3];
  for (let y = 0; y < 10; y++) { const hw = Math.round(1 + y * 0.9) + (v === 2 && y > 6 ? 1 : 0); p.rect(10 - hw, 4 + y, hw * 2 + 1, 1, y % 4 === 1 ? shade(col, -0.1) : col); }
  p.rect(6 + v, 9, 3, 3, patch); p.rect(12, 7 - (v & 1), 2, 2, patch);
  p.rect(9, 8, 3, 6, '#2a2016');
  p.rect(10, 1, 1, 4, '#6a5038'); if (v === 1) p.rect(2, 12, 1, 3, '#6a5038');
  p.rect(1, 14, 18, 1, shade(col, -0.35));
  return finalize(p, '#3a2c1c');
}
function spGrave(v) {
  const p = new P(8, 10, 1800 + v);
  p.rect(1, 8, 6, 2, '#5a4a30');
  if (v) { p.rect(3, 1, 2, 8, '#d8d0bc'); p.rect(1, 3, 6, 2, '#d8d0bc'); }
  else { p.rect(2, 2, 4, 7, '#a8a296'); p.rect(3, 1, 2, 1, '#a8a296'); p.rect(3, 4, 2, 1, '#6a665e'); }
  return finalize(p, '#2a2420');
}
function spPlaza() {
  const up = 10, W = 48, H = 48 + up, p = new P(W, H, 1500);
  // paving
  p.rect(1, up + 1, W - 2, H - up - 2, '#cbbf9f');
  for (let y = up + 1; y < H - 1; y += 4) for (let x = 1 + ((y >> 2) % 2) * 2; x < W - 1; x += 4) { p.px(x, y, '#b5a886'); p.px(x + 1, y + 2, '#d9cfb2'); }
  p.rect(1, up + 1, W - 2, 1, '#a89a7a'); p.rect(1, H - 2, W - 2, 1, '#a89a7a');
  // fountain in the middle
  const cx = W >> 1, cy = up + 22;
  p.ell(cx, cy, 11, 8, '#9a9080'); p.ell(cx, cy, 9, 6, '#6fb7ea'); p.ell(cx - 2, cy - 2, 3, 2, '#a8daf6');
  p.rect(cx - 1, cy - 9, 3, 9, '#c8c0b0'); p.ell(cx, cy - 9, 3, 1, '#b0a898'); p.rect(cx, cy - 13, 1, 4, '#d4ecfa'); p.px(cx - 1, cy - 12, '#d4ecfa'); p.px(cx + 1, cy - 12, '#d4ecfa');
  // trees in the corners, benches and lamps
  const t = (tx, ty) => { p.ell(tx, ty + 6, 4, 2, '#8a7a5a'); p.rect(tx - 1, ty, 3, 6, '#6b4426'); p.ell(tx, ty - 3, 5, 5, '#3f8a34'); p.ell(tx - 1, ty - 4, 3, 3, '#5aab44'); p.px(tx - 2, ty - 6, '#86cc5c'); };
  t(7, up + 6); t(W - 8, up + 6); t(7, H - 12); t(W - 8, H - 12);
  for (const [bx, by] of [[16, H - 7], [27, H - 7]]) { p.rect(bx, by, 6, 2, '#8a5a32'); p.rect(bx, by + 2, 1, 2, '#5a3a22'); p.rect(bx + 5, by + 2, 1, 2, '#5a3a22'); }
  for (const lx of [14, W - 15]) { p.rect(lx, up + 3, 1, 10, '#3a3a3a'); p.rect(lx - 1, up + 2, 3, 2, '#f2d48a'); }
  for (let i = 0; i < 10; i++) p.px(p.ri(12, W - 13), p.ri(up + 34, H - 9), pick(['#f06a8a', '#f5d65b', '#f4f4f4', '#b07ae0']));
  return { img: finalize(p), up };
}
function spScaffold(w, h) {
  const up = 8, W = w * 16, H = h * 16 + up, p = new P(W, H, 990 + w * 10 + h);
  p.rect(1, up + 2, W - 2, H - up - 3, '#a07a4a');
  for (let i = 0; i < W * 2; i++) p.px(p.ri(2, W - 3), p.ri(up + 3, H - 3), p.rand() < 0.5 ? '#8a663a' : '#b88e5a');
  for (let x = 3; x < W - 2; x += 8) p.rect(x, 2, 2, H - 4, '#7a5030');
  for (let y = 4; y < H - 4; y += 7) p.rect(2, y, W - 4, 2, '#9a6a3f');
  for (let x = 3; x < W - 8; x += 8) for (let k = 0; k < 7; k++) p.px(x + k, 4 + k, '#5a3a22');
  p.rect(W - 12, H - 8, 8, 5, '#c8c2b4'); p.rect(W - 12, H - 8, 8, 1, '#e6e0d2');
  return { img: finalize(p, '#2a1c12', false), up };
}
function spRubble(w, h) {
  const up = 4, W = w * 16, H = h * 16 + up, p = new P(W, H, 995 + w);
  p.rect(1, up + 1, W - 2, H - up - 2, '#5a4a3e');
  for (let i = 0; i < W * 3; i++) p.px(p.ri(2, W - 3), p.ri(up + 2, H - 3), pick(['#3a302a', '#6e5e50', '#2a2420', '#8a7a6a']));
  for (let i = 0; i < w * 3; i++) { const x = p.ri(3, W - 10), y = p.ri(up + 3, H - 6); p.rect(x, y, p.ri(5, 9), 2, '#2a1f18'); }
  return { img: finalize(p, '#1f1812', false), up };
}

// ---- registry ----
const SPRITES = { tiles: {}, trees: {}, house: [], house2: [], apartment: [], shop: [], office: [], farm: [], factory: [], park: [], cit: [], scaffold: {}, rubble: {}, turned: {}, road: [], bridge: [] };
function buildSprites() {
  const S = SPRITES;
  S.grass = [0, 1].map(pal => Array.from({ length: 8 }, (_, i) => grassTile(100 + i * 13 + pal * 500, pal)));
  S.sand = Array.from({ length: 4 }, (_, i) => sandTile(300 + i));
  S.water = [0, 1, 2].map(d => Array.from({ length: 4 }, (_, i) => waterTile(400 + i * 7 + d * 50, d)));
  for (let m = 0; m < 16; m++) { S.road[m] = roadTile(m, false); S.bridge[m] = roadTile(m, true); }
  S.trees = { oak: [0, 1, 2].map(i => treeSprite(10 + i, 'oak')), pine: [0, 1].map(i => treeSprite(20 + i, 'pine')), blossom: [treeSprite(30, 'blossom')], autumn: [treeSprite(40, 'autumn')] };
  S.bush = [0, 1, 2].map(i => bushSprite(50 + i));
  S.rock = [0, 1].map(i => rockSprite(60 + i));
  for (let v = 0; v < 8; v++) { S.house.push(spHouse(v, 1)); S.house2.push(spHouse(v, 2)); }
  for (let v = 0; v < 3; v++) S.apartment.push(spApartment(v));
  for (let v = 0; v < 4; v++) { S.shop.push(spShop(v)); S.farm.push(spFarm(v)); }
  for (let v = 0; v < 2; v++) { S.office.push(spOffice(v)); S.factory.push(spFactory(v)); S.park.push(spPark(v)); }
  S.clinic = [spClinic()]; S.hospital = [spHospital()]; S.school = [spSchool()]; S.police = [spPolice()]; S.fire = [spFire()];
  S.stadium = [spStadium()]; S.well = [spWell()]; S.watertower = [spWaterTower()]; S.wind = [spWind()]; S.coal = [spCoal()];
  S.solar = [spSolar()]; S.sewage = [spSewage()]; S.townhall = [spTownHall()];
  S.bar = [spBar(0), spBar(1)]; S.stripclub = [spClub(0)]; S.university = [spUniversity()]; S.barracks = [spBarracks()]; S.chapel = [spChapel()];
  S.tent = [0, 1, 2].map(spTent);
  S.campTent = [0, 1, 2].map(spCampTent);
  S.grave = [0, 1].map(spGrave);
  for (const t in NEW_VARIANTS) S[t] = Array.from({ length: NEW_VARIANTS[t] }, (_, v) => spTurned(t, v, 1, 0));
  S.plaza = [spPlaza()];
  buildBorderSprites();
  S.cultist = [0, 1, 2, 3].map(i => personSprite(makeLook(2000 + i * 11, { outfit: 'robe', style: 'hood', top: '#e8e4d8', age: 'adult', beard: false, glasses: false })));
  S.soldier = [0, 1].map(i => personSprite(makeLook(3000 + i * 7, { outfit: 'uniform', style: 'kepi', accent: '#2e4a7a', bottom: '#2a3550', age: 'adult', fem: false, beard: i === 1, glasses: false })));
  for (let i = 0; i < 40; i++) S.cit.push(personSprite(makeLook(1000 + i * 17)));
  for (const k in ICON_DEF) ICONS[k] = makeIcon(k);
}
function spriteFor(b) {
  if (b.prog < 1) { const k = b.w + 'x' + b.h; return SPRITES.scaffold[k] || (SPRITES.scaffold[k] = spScaffold(b.w, b.h)); }
  if (b.type === 'rubble') { const k = b.w + 'x' + b.h; return SPRITES.rubble[k] || (SPRITES.rubble[k] = spRubble(b.w, b.h)); }
  const arr = b.type === 'house' ? (b.level > 1 ? SPRITES.house2 : SPRITES.house) : SPRITES[b.type];
  const v = b.variant % arr.length, f = b.face | 0;
  if (f && ROTATES.has(b.type)) {
    const lv = b.type === 'house' && b.level > 1 ? 2 : 1, k = `${b.type}:${v}:${lv}:${f}`;
    return SPRITES.turned[k] || (SPRITES.turned[k] = spTurned(b.type, v, lv, f));
  }
  return arr[v];
}

// ---- turned buildings ----
// face: which way the front door looks. 0 south (toward the camera, the original art), 1 east, 2 north, 3 west.
// Side and back views are drawn on first use from a short description of each building.
const ROTATES = new Set(['house', 'apartment', 'shop', 'office', 'factory', 'clinic', 'hospital', 'school', 'police', 'fire', 'bar', 'stripclub', 'university', 'barracks', 'chapel',
  'boarding', 'rowhouse', 'manor', 'bakery', 'blacksmith', 'sawmill', 'brewery', 'post', 'bank', 'library', 'courthouse', 'inn', 'theatre', 'museum']);
// buildings drawn only by the turning code, front view included
const NEW_VARIANTS = { boarding: 2, rowhouse: 3, manor: 2, bakery: 1, blacksmith: 1, sawmill: 1, brewery: 1, post: 1, bank: 1, library: 1, courthouse: 1, inn: 1, theatre: 1, museum: 1 };
const FACE_ARROW = ['↓', '→', '↑', '←'], FACE_WORD = ['south', 'east', 'north', 'west'], FACE_ORDER = [0, 1, 3, 2];
function faceDims(type, face) { const d = BUILD[type]; return (face & 1) && ROTATES.has(type) ? { w: d.h, h: d.w } : { w: d.w, h: d.h }; }
function turnSpec(type, v, lv) {
  switch (type) {
    case 'house': { const WL = WALLS[(v >> 1) % WALLS.length]; return { roof: 'gable', rc: ROOFS[v % ROOFS.length], wc: WL.c, ws: WL.s, wallH: lv === 1 ? 17 : 27, up: lv === 1 ? 10 : 20, floors: lv, chimney: v % 3 !== 2, flowers: true, dc: ['#7a4a2a', '#3f5f8a', '#5a7a3a', '#8a3a3a'][v % 4] }; }
    case 'apartment': return { roof: 'flat', rc: '#8f857a', wc: ['#b8664a', '#a45a48', '#c98a5a'][v % 3], ws: 'brick', wallH: 49, up: 34, floors: 4, tank: true, escape: true, dc: '#3f4f6a', awn: '#2f7a6a' };
    case 'shop': return { roof: 'gable', rc: ['#6d4f8a', '#4a6a8a', '#8a5a36'][v % 3], wc: ['#f0e2c4', '#e6d0e0', '#d6e6d0'][v % 3], ws: 'plaster', wallH: 19, up: 12, awn: ['#d94a4a', '#3f8fd1', '#4fa858', '#e3a83a'][v % 4], sign: '#e3a83a', crates: true, dc: '#6b4426' };
    case 'office': return { roof: 'flat', rc: '#7d8590', wc: '#3d5f86', ws: 'glass', wallH: 60, up: 42, floors: 0, antenna: true, dc: '#2b4563' };
    case 'factory': return { roof: 'saw', rc: '#7f858d', wc: '#9a6b55', ws: 'brick', wallH: 38 - (0), up: 28, stack: true, frame: '#d6d0c4', crates: true, dc: '#5a5f66' };
    case 'clinic': return { roof: 'gable', rc: '#3d8f8a', wc: '#eef0ea', ws: 'plaster', wallH: 18, up: 12, badge: 'cross', dc: '#5aa0a0' };
    case 'hospital': return { roof: 'flat', rc: '#c9c6be', wc: '#f1f2ee', ws: 'plaster', wallH: 46, up: 26, floors: 3, helipad: true, badge: 'cross', frame: '#d6e8f0', dc: '#5aa0a0', awn: '#3d8f8a' };
    case 'school': return { roof: 'gable', roofTop: 6, rc: '#4b5a6e', wc: '#c4704d', ws: 'brick', wallH: 20, up: 22, tower: '#d8c9a8', dc: '#2f5a8a' };
    case 'police': return { roof: 'gable', rc: '#2e4a7a', wc: '#c8ccd2', ws: 'stone', wallH: 18, up: 12, badge: 'star', beacon: true, frame: '#9aa3ad', dc: '#2e4a7a' };
    case 'fire': return { roof: 'gable', rc: '#4f3a34', wc: '#b5432f', ws: 'brick', wallH: 20, up: 14, badge: 'flame', siren: true, dc: '#d94a4a' };
    case 'bar': return { roof: 'gable', rc: ['#5a3a2a', '#3f4a3a'][v % 2], wc: ['#9a6a3f', '#8a5a36'][v % 2], ws: 'wood', wallH: 20, up: 14, warm: true, sign: '#e8d4a0', barrels: true, dc: '#2a1a12' };
    case 'stripclub': return { roof: 'flat', rc: '#3a2a44', wc: '#4a2f5a', ws: 'brick', wallH: 22, up: 18, dark: true, neon: true, oc: '#3a2440', dc: '#120a16' };
    case 'university': return { roof: 'gable', roofTop: 16, rc: '#5a4a6e', wc: '#d8cfbc', ws: 'stone', wallH: 28, up: 30, floors: 2, dome: true, frame: '#efe8d6', dc: '#4a3a5a' };
    case 'barracks': return { roof: 'fort', rc: '#4a4f3a', wc: '#8f8a80', ws: 'stone', wallH: 18, up: 16, palisade: true, slits: true, dc: '#3a2a1a' };
    case 'boarding': return { roof: 'gable', rc: ['#6a5a4a', '#4a5a6a'][v % 2], wc: ['#bfa88e', '#cf9152'][v % 2], ws: 'wood', wallH: 26, up: 18, floors: 2, sign: '#e8d4a0', mark: 'bed', dc: '#5a3a22' };
    case 'rowhouse': { const R = ROOFS[(v * 2 + 1) % ROOFS.length]; return { roof: 'gable', rc: R, wc: ['#b8664a', '#c98a5a', '#a45a48'][v % 3], ws: 'brick', wallH: 26, up: 18, floors: 2, doors: 3, chimney: true, flowers: true, dc: ['#3f5f8a', '#5a7a3a', '#8a3a3a'][v % 3] }; }
    case 'manor': return { roof: 'gable', rc: ['#3f4a5a', '#4b6a46'][v % 2], wc: '#efe6d2', ws: 'plaster', wallH: 30, up: 24, floors: 2, chimney: true, columns: 3, pw: 18, hedges: true, frame: '#ffffff', dc: '#4a3a2a' };
    case 'bakery': return { roof: 'gable', rc: '#a0522d', wc: '#f0e2c4', ws: 'plaster', wallH: 19, up: 12, awnFull: ['#d9a24a', '#f6efe2'], sign: '#f3e6c6', mark: 'bread', chimney: true, dc: '#6b4426' };
    case 'blacksmith': return { roof: 'gable', rc: '#4a4a4a', wc: '#8f8a80', ws: 'stone', wallH: 18, up: 12, chimney: true, forge: true, sign: '#c8c2b4', mark: 'anvil', dc: '#2a2420' };
    case 'sawmill': return { roof: 'gable', rc: '#6b4426', wc: '#9a6a3f', ws: 'wood', wallH: 22, up: 14, logs: true, dw: 12, sign: '#e8d4a0', mark: 'saw', dc: '#4a3020' };
    case 'brewery': return { roof: 'gable', roofTop: 14, rc: '#7a3a2a', wc: '#c46f55', ws: 'brick', wallH: 28, up: 22, floors: 2, stack: true, barrels: true, sign: '#e3a83a', mark: 'mug', dw: 8, dc: '#5a3a22' };
    case 'post': return { roof: 'gable', rc: '#3f5f8a', wc: '#e8d9b5', ws: 'plaster', wallH: 19, up: 12, awn: '#3f5f8a', sign: '#f2c94c', mark: 'letter', pole: true, dc: '#3f5f8a' };
    case 'bank': return { roof: 'flat', rc: '#a8a296', wc: '#d8d2c4', ws: 'stone', wallH: 30, up: 22, tall: true, frame: '#efe8d6', columns: 4, pw: 22, pediment: true, mark: 'coin', dc: '#4a3a2a' };
    case 'library': return { roof: 'gable', rc: '#4a6a5a', wc: '#c46f55', ws: 'brick', wallH: 22, up: 14, tall: true, frame: '#efe8d6', columns: 2, pw: 12, sign: '#f3ecd6', mark: 'book', dc: '#2f5a4a' };
    case 'courthouse': return { roof: 'flat', rc: '#b0a898', wc: '#e6dfcf', ws: 'stone', wallH: 40, up: 30, floors: 2, frame: '#efe8d6', columns: 5, pw: 28, pediment: true, clock: true, mark: 'scales', dc: '#4a3a2a' };
    case 'inn': return { roof: 'gable', rc: '#5a3a2a', wc: '#cf9152', ws: 'wood', wallH: 28, up: 20, floors: 2, warm: true, chimney: true, sign: '#e8d4a0', mark: 'bed', barrels: true, dc: '#5a3a22' };
    case 'theatre': return { roof: 'flat', rc: '#5a2a3a', wc: '#8a2a3a', ws: 'brick', wallH: 28, up: 22, frame: '#e8c87a', tall: true, marquee: true, pediment: true, dw: 8, oc: '#3a1a22', dc: '#2a1218' };
    case 'museum': return { roof: 'flat', rc: '#a8a296', wc: '#ece6d6', ws: 'stone', wallH: 36, up: 26, tall: true, frame: '#ffffff', columns: 6, pw: 30, pediment: true, pole: true, banners: true, dc: '#3a3a42' };
    case 'chapel': return { roof: 'gable', roofTop: 14, rc: '#6a6a72', wc: '#efece4', ws: 'plaster', wallH: 20, up: 30, steeple: true, tall: true, frame: '#d8d4c8', oc: '#3a3640', dc: '#3a3a42' };
  }
}
// roof seen from the gable end: the ridge runs away from the camera
function roofEnd(p, x0, y0, w, h, col) {
  const dk = shade(col, -0.28), d1 = shade(col, -0.14), l1 = shade(col, 0.1), l2 = shade(col, 0.3), mid = x0 + (w >> 1);
  for (let y = 0; y < h; y++) {
    const row = Math.floor(y / 3), seam = y % 3 === 2;
    for (let x = 0; x < w; x++) {
      const left = x0 + x < mid, base = left ? d1 : col;
      let c = seam ? shade(base, -0.12) : base;
      if (!seam && (x + row * 2) % 5 === 0) c = shade(base, -0.08);
      if (!left && y % 3 === 0 && !seam) c = l1;
      p.px(x0 + x, y0 + y, c);
    }
  }
  p.rect(mid - 1, y0, 2, h, l2);
  p.rect(x0, y0, 1, h, dk); p.rect(x0 + w - 1, y0, 1, h, dk); p.rect(x0, y0, w, 1, dk);
}
function gableEnd(p, x0, wy, w, apex, col, roofCol) {
  // the triangular wall under the ridge, with a rake board along each slope
  const half = w / 2, dk = shade(roofCol, -0.3);
  for (let i = 0; i < apex; i++) {
    const hw = Math.round(half * (1 - (i + 1) / (apex + 1)));
    const cx = x0 + half;
    p.rect(cx - hw, wy - 1 - i, hw * 2, 1, i === 0 ? shade(col, -0.2) : col);
    p.px(cx - hw - 1, wy - 1 - i, dk); p.px(cx + hw, wy - 1 - i, dk);
  }
  p.rect(x0 - 1, wy - 1, w + 2, 1, dk);
}
function windowRow(p, s, W, y, opt = {}) {
  const n = Math.max(2, Math.floor((W - 8) / 7)), span = n * 7 - 3, x0 = Math.round((W - span) / 2);
  for (let i = 0; i < n; i++) {
    const x = x0 + i * 7;
    if (opt.skip && opt.skip(x)) continue;
    if (s.warm) { p.rect(x - 1, y - 1, 6, 6, '#5a3a22'); p.rect(x, y, 4, 4, '#f6c05a'); p.rect(x, y, 4, 1, '#ffe7a0'); }
    else if (s.dark) { p.rect(x, y, 4, 5, '#1a1020'); p.rect(x, y + 4, 4, 1, '#c060ff'); }
    else if (s.tall) win(p, x + 1, y, 2, 7, s.frame);
    else win(p, x, y, 4, 4, s.frame || '#f3e6c6');
  }
}
function signMark(p, cx, cy, kind) {
  const k = '#2a1c12';
  if (kind === 'bread') { p.rect(cx - 3, cy - 1, 6, 3, '#c8853a'); p.rect(cx - 2, cy - 2, 4, 1, '#e0a85a'); p.px(cx - 1, cy, '#f3d38a'); p.px(cx + 1, cy - 1, '#f3d38a'); }
  else if (kind === 'anvil') { p.rect(cx - 3, cy - 2, 6, 2, '#5a5f66'); p.rect(cx - 1, cy, 2, 1, '#5a5f66'); p.rect(cx - 2, cy + 1, 4, 1, '#3a3f46'); p.px(cx + 3, cy - 2, '#5a5f66'); }
  else if (kind === 'saw') { p.ell(cx, cy, 2, 2, '#9aa1a9'); p.px(cx, cy, k); p.px(cx - 3, cy, '#9aa1a9'); p.px(cx + 3, cy, '#9aa1a9'); p.px(cx, cy - 3, '#9aa1a9'); p.px(cx, cy + 3, '#9aa1a9'); }
  else if (kind === 'mug') { p.rect(cx - 2, cy - 2, 3, 4, '#e3a83a'); p.rect(cx - 2, cy - 2, 3, 1, '#fff6d8'); p.px(cx + 1, cy - 1, '#e3a83a'); p.px(cx + 1, cy, '#e3a83a'); }
  else if (kind === 'letter') { p.rect(cx - 3, cy - 2, 6, 4, '#f6f6f2'); p.px(cx - 2, cy - 1, k); p.px(cx - 1, cy, k); p.px(cx, cy, k); p.px(cx + 1, cy - 1, k); }
  else if (kind === 'book') { p.rect(cx - 3, cy - 2, 6, 4, '#4a78c8'); p.rect(cx, cy - 2, 1, 4, '#f3ecd6'); }
  else if (kind === 'bed') { p.rect(cx - 3, cy, 6, 2, '#7a4a2a'); p.rect(cx - 3, cy - 1, 2, 1, '#f6f6f2'); p.rect(cx - 1, cy - 1, 4, 1, '#c84a4a'); p.px(cx - 3, cy - 2, '#7a4a2a'); }
  else if (kind === 'coin') { p.ell(cx, cy, 2, 2, '#f2c94c'); p.rect(cx, cy - 2, 1, 5, '#a07a1a'); }
  else if (kind === 'scales') { p.rect(cx, cy - 2, 1, 5, '#a07a1a'); p.rect(cx - 3, cy - 2, 7, 1, '#a07a1a'); p.rect(cx - 3, cy, 2, 1, '#a07a1a'); p.rect(cx + 2, cy, 2, 1, '#a07a1a'); }
}
function spTurned(type, v, lv, face) {
  if (face === 3) {
    // the west view is the east view seen in a mirror
    const e = spTurnedRaw(type, v, lv, 1), W = e.p.w, q = new P(W, e.p.h, 1);
    q.x.translate(W, 0); q.x.scale(-1, 1); q.x.drawImage(e.p.c, 0, 0); q.x.setTransform(1, 0, 0, 1, 0, 0);
    const o = { img: finalize(q, e.s.oc), up: e.s.up };
    for (const k of ['smoke', 'flag', 'glow', 'glowCol', 'lantern', 'chim']) if (e.props[k]) o[k] = e.props[k];
    if (o.smoke) o.smoke = o.smoke.map(([x, y]) => [W - 1 - x, y]);
    if (o.chim) o.chim = [W - 1 - o.chim[0], o.chim[1]];
    if (o.flag) o.flag = [W - 8 - o.flag[0], o.flag[1]];
    if (o.lantern) o.lantern = [W - o.lantern[0], o.lantern[1]];
    if (o.glow) o.glow = [W - o.glow[0] - o.glow[2], o.glow[1], o.glow[2], o.glow[3]];
    return o;
  }
  const e = spTurnedRaw(type, v, lv, face);
  return Object.assign({ img: finalize(e.p, e.s.oc), up: e.s.up }, e.props);
}
function spTurnedRaw(type, v, lv, face) {
  const s = turnSpec(type, v, lv), dm = faceDims(type, face), side = face === 1;
  const W = dm.w * T, up = s.up, H = dm.h * T + up, p = new P(W, H, 7000 + v * 13 + face * 101 + lv * 7 + type.length);
  const wy = H - s.wallH, top = s.roofTop != null ? s.roofTop : 1, props = {}, front = face === 0;
  // front doors and porch, worked out first so the ground-floor windows can leave room for them
  const dw = s.dw || 5, nd = s.doors || 1;
  const doorXs = Array.from({ length: nd }, (_, i) => (nd === 1 ? (W >> 1) : Math.round(W * (i + 0.5) / nd)) - (dw >> 1));
  const pw = s.columns ? Math.min(W - 8, s.pw || 20) : 0, px0 = (W - pw) >> 1;
  const frontSkip = x => (pw && x + 4 > px0 - 2 && x < px0 + pw + 2) || doorXs.some(dx => x + 4 > dx - 2 && x < dx + dw + 2);
  // ---- behind the building ----
  if (s.palisade) for (let x = 1; x < W - 1; x += 3) { p.rect(x, 4, 3, wy - 2, '#7a5030'); p.rect(x, 4, 1, wy - 2, '#9a6a3f'); p.px(x + 1, 3, '#7a5030'); }
  if (s.stack) {
    const sx = side ? 6 : W - 11; p.rect(sx, 0, 7, 40, '#a24a3a'); for (let y = 2; y < 40; y += 8) p.rect(sx, y, 7, 3, '#e8e2d6');
    p.rect(sx, 0, 2, 40, 'rgba(255,255,255,0.18)'); p.rect(sx - 1, 0, 9, 2, '#5a2a20'); props.smoke = [[sx + 3, 0]];
  }
  // ---- roof ----
  const rh = wy - top;
  if (s.roof === 'gable') {
    if (side) roofEnd(p, 1, top, W - 2, rh, s.rc); else roofGable(p, 1, top, W - 2, rh, s.rc);
  } else if (s.roof === 'flat') {
    roofFlat(p, 2, top + 2, W - 4, rh - 2, s.rc);
  } else if (s.roof === 'saw') {
    const ry = 14; p.rect(2, ry, W - 4, wy - ry, s.rc);
    if (side) for (let x = 2; x < W - 2; x += 10) { for (let xx = 0; xx < 7 && x + xx < W - 2; xx++) p.rect(x + xx, ry, 1, wy - ry, xx % 3 === 0 ? '#9aa1a9' : '#8a9199'); p.rect(x + 7, ry, 3, wy - ry, '#5e9ac8'); p.rect(x + 7, ry, 1, wy - ry, '#a9d6f2'); }
    else for (let y = ry; y < wy - 2; y += 8) { p.rect(2, y, W - 4, 3, '#5e9ac8'); p.rect(2, y, W - 4, 1, '#a9d6f2'); for (let yy = 3; yy < 8 && y + yy < wy; yy++) p.rect(2, y + yy, W - 4, 1, yy % 3 === 0 ? '#9aa1a9' : '#8a9199'); }
    p.rect(2, wy - 2, W - 4, 2, '#4f545a');
  } else if (s.roof === 'fort') {
    p.rect(3, wy - 4, W - 6, 5, s.rc); p.rect(3, wy - 4, W - 6, 1, '#6a7050');
    for (let x = 4; x < W - 4; x += 4) p.rect(x, wy - 6, 2, 2, s.wc);
  }
  if (s.tank) { const tx = side ? W - 12 : 5; p.rect(tx, top, 6, 5, '#b9b2a6'); p.rect(tx, top, 6, 1, '#d6d0c4'); p.rect(side ? 6 : W - 12, top + 2, 4, 4, '#6b6560'); }
  if (s.antenna) { p.rect((W >> 1) - 1, 0, 1, 5, '#555'); p.px((W >> 1) - 1, 0, '#e04848'); }
  if (s.helipad) { const cx = W >> 1, cy = top + ((rh) >> 1) + 1; p.ell(cx, cy, 7, 6, '#e3a83a'); p.ell(cx, cy, 5, 4, s.rc); p.rect(cx - 3, cy - 3, 1, 7, '#f6f6f2'); p.rect(cx + 2, cy - 3, 1, 7, '#f6f6f2'); p.rect(cx - 3, cy, 6, 1, '#f6f6f2'); }
  if (s.chimney) { const cx = side ? 5 : W - 11; chimney(p, cx, 0, 8); props.chim = [cx + 2, 1]; }
  // ---- wall ----
  wall(p, 3, wy, W - 6, s.wallH - 1, s.wc, s.ws);
  if (s.roof === 'gable' && side) gableEnd(p, 3, wy, W - 6, Math.min(rh - 3, Math.round((W - 6) / 3.2)), s.wc, s.rc);
  if (s.roof === 'gable' && side && !s.tower && !s.steeple && !s.dome) { const cx = W >> 1, ay = wy - Math.min(6, (rh >> 1)); p.rect(cx - 2, ay, 4, 3, '#2a2a30'); p.rect(cx - 1, ay + 1, 2, 1, s.warm ? '#f6c05a' : '#86b9e0'); }
  // windows: one row per floor; glass walls are windows already
  const floors = s.floors != null ? s.floors : 1;
  if (s.ws !== 'glass') {
    const step = floors > 1 ? Math.floor((s.wallH - 6) / floors) : 0;
    for (let f = 0; f < Math.max(1, floors); f++) {
      const y = floors > 1 ? wy + 4 + f * step : wy + 5, ground = f === Math.max(1, floors) - 1;
      windowRow(p, s, W, y, { skip: x => (side && ground && x > W - 15) || (front && ground && frontSkip(x)) });
    }
    if (floors > 1 && s.ws !== 'brick') for (let f = 1; f < floors; f++) p.rect(3, wy + 2 + f * step, W - 6, 1, shade(s.wc, -0.3));
  }
  if (s.slits) for (let x = 7; x < W - 8; x += 12) { p.rect(x, wy + 5, 5, 3, '#1a1a1a'); p.rect(x, wy + 5, 5, 1, '#3a3a3a'); }
  if (s.flowers && !side && !front) flowerBox(p, 5, wy + (floors > 1 ? s.wallH - 7 : 12), 7);
  // ---- the way in ----
  if (side) {
    // the door is round the corner: an edge-on door, a step, a little canopy and a sign
    // a door at the corner, half turned away: frame, a sliver of door, the step and path leading off to the side
    const dx = W - 9;
    p.rect(dx - 1, H - 12, 6, 11, shade(s.wc, -0.35));
    p.rect(dx, H - 11, 4, 9, shade(s.dc, -0.25)); p.rect(dx + 2, H - 11, 2, 9, s.dc); p.px(dx + 2, H - 7, '#f3d36b');
    p.rect(dx - 2, H - 13, 8, 2, s.awn || s.rc); p.rect(dx - 2, H - 11, 8, 1, shade(s.awn || s.rc, -0.35));
    p.rect(dx - 1, H - 2, 6, 2, '#a89a88'); p.rect(dx + 5, H - 2, W - dx - 5, 2, '#c8b89a');
    if (s.sign || s.badge) {
      p.rect(W - 4, wy + 1, 4, 1, '#4a3a2a'); p.rect(W - 5, wy + 2, 4, 6, s.sign || '#f6f6f2');
      if (s.badge === 'cross') { p.rect(W - 4, wy + 3, 2, 4, '#e04848'); p.rect(W - 5, wy + 4, 4, 2, '#e04848'); }
      else if (s.badge === 'star') p.rect(W - 4, wy + 3, 2, 4, '#2e4a7a');
      else if (s.badge === 'flame') p.rect(W - 4, wy + 3, 2, 4, '#d94a4a');
      else p.rect(W - 4, wy + 4, 2, 2, '#6b4426');
    }
    if (s.neon) { p.rect(W - 5, wy - 10, 4, 14, '#1a1020'); p.rect(W - 4, wy - 9, 2, 3, '#ff5fb8'); p.rect(W - 4, wy - 4, 2, 5, '#7ae8ff'); props.glow = [W - 5, wy - 10, 4, 14]; }
  } else if (front) {
    if (s.awnFull) for (let x = 0; x < W - 4; x++) { const c = Math.floor(x / 3) % 2 ? s.awnFull[1] : s.awnFull[0]; p.rect(2 + x, wy + 1, 1, 5, c); if (x % 3 === 1) p.px(2 + x, wy + 6, c); }
    if (pw) {
      // a columned porch: shaded recess, lintel, columns and steps
      p.rect(px0, wy + 3, pw, H - wy - 5, shade(s.wc, -0.3));
      p.rect(px0 - 1, wy + 1, pw + 2, 2, shade(s.wc, 0.12)); p.rect(px0 - 1, wy + 3, pw + 2, 1, shade(s.wc, -0.4));
      const n = s.columns, gap = (pw - 2) / (n - 1);
      for (let i = 0; i < n; i++) { const cx = Math.round(px0 + i * gap); p.rect(cx, wy + 4, 2, H - wy - 7, '#f4efe2'); p.px(cx + 1, wy + 4, '#d8d2c4'); p.rect(cx + 1, wy + 5, 1, H - wy - 8, '#d8d2c4'); }
    }
    for (const dx of doorXs) {
      if (s.forge) { p.rect(dx - 1, H - 12, dw + 4, 11, '#2a2420'); p.rect(dx, H - 10, dw + 2, 8, '#f08a24'); p.rect(dx + 1, H - 8, dw, 5, '#ffd257'); props.glow = [dx, H - 10, dw + 2, 8]; props.glowCol = '255,150,60'; }
      else door(p, dx, H - 11, dw, 9, s.dc);
      p.rect(dx - 1, H - 2, dw + 2, 2, '#a89a88');
      if (s.awn) { p.rect(dx - 2, H - 14, dw + 4, 2, s.awn); p.rect(dx - 2, H - 12, dw + 4, 1, shade(s.awn, -0.35)); }
    }
    if (pw) p.rect(px0 - 2, H - 3, pw + 4, 2, '#d8d2c4');
    if (s.forge) { const ax = doorXs[0] + dw + 5; p.rect(ax, H - 6, 5, 2, '#5a5f66'); p.rect(ax + 1, H - 4, 3, 2, '#3a3f46'); }
    if (s.sign) {
      // a board over the door with the trade's mark
      const cx = W >> 1, sy = s.roof === 'gable' ? wy - 8 : wy + 2;
      p.rect(cx - 7, sy, 14, 7, '#6b4426'); p.rect(cx - 6, sy + 1, 12, 5, s.sign); signMark(p, cx, sy + 3, s.mark);
    } else if (s.mark && s.pediment) signMark(p, W >> 1, wy - 3, s.mark);
    if (s.marquee) {
      const mx = (W >> 1) - 12; p.rect(mx, H - 16, 24, 4, '#2a1218'); p.rect(mx + 1, H - 15, 22, 2, '#f2c94c');
      for (let x = mx + 1; x < mx + 23; x += 2) p.px(x, H - 16, '#fff6c8');
      p.rect(W - 9, wy - 12, 5, 22, '#2a1218'); for (let y = wy - 10; y < wy + 8; y += 3) p.rect(W - 8, y, 3, 2, '#f2c94c');
      props.glow = [mx, H - 16, 24, 4]; props.glowCol = '255,200,110';
    }
    if (s.banners) for (const bx of [px0 - 6, px0 + pw + 3]) { p.rect(bx, wy + 4, 3, 12, '#b5462f'); p.rect(bx, wy + 6, 3, 1, '#f2c94c'); }
    if (s.logs) for (let i = 0; i < 3; i++) for (let j = 0; j < 3 - i; j++) { const lx = 4 + j * 4 + i * 2, ly = H - 4 - i * 3; p.ell(lx, ly, 2, 1, '#a0744a'); p.px(lx, ly, '#e0b47a'); }
    if (s.barrels) { const x = W - 8; p.rect(x, H - 8, 4, 6, '#8a5a32'); p.rect(x, H - 7, 4, 1, '#4a4a4a'); p.rect(x, H - 4, 4, 1, '#4a4a4a'); }
    if (s.hedges) for (const hx of [4, W - 12]) { p.rect(hx, H - 5, 8, 4, '#3f8a34'); p.rect(hx, H - 5, 8, 1, '#5aab44'); }
    if (s.flowers) for (let i = 0; i < nd; i++) flowerBox(p, doorXs[i] + dw + 2, wy + s.wallH - 9, 4);
  } else {
    // seen from the back: no door, just the yard
    if (s.crates) { p.rect(5, H - 7, 5, 5, '#a0744a'); p.rect(5, H - 7, 5, 1, '#c89a64'); p.rect(11, H - 5, 4, 3, '#8a5a32'); }
    if (s.barrels) for (const x of [4, W - 8]) { p.rect(x, H - 8, 4, 6, '#8a5a32'); p.rect(x, H - 7, 4, 1, '#4a4a4a'); p.rect(x, H - 4, 4, 1, '#4a4a4a'); }
    if (s.escape) { for (let y = wy + 6; y < H - 8; y += 10) { p.rect(W - 11, y, 7, 1, '#3a3a3a'); for (let i = 0; i < 6; i++) p.px(W - 11 + i, y + 1 + i, '#3a3a3a'); } }
    if (s.neon) { p.rect(8, wy - 7, 16, 6, '#1a1020'); p.rect(10, wy - 5, 12, 1, '#7ae8ff'); props.glow = [8, wy - 7, 16, 6]; }
    if (s.logs) for (let i = 0; i < 3; i++) for (let j = 0; j < 4 - i; j++) { const lx = 5 + j * 4 + i * 2, ly = H - 4 - i * 3; p.ell(lx, ly, 2, 1, '#a0744a'); p.px(lx, ly, '#e0b47a'); }
    if (!s.crates && !s.barrels && !s.escape && !s.neon && !s.logs) { p.rect(5, H - 5, 3, 3, '#5f6a66'); p.rect(9, H - 5, 3, 3, '#5f6a66'); p.rect(5, H - 6, 7, 1, '#3f4a46'); }
  }
  // ---- landmarks on top ----
  if (s.badge && !side && s.roof === 'gable') { const cx = W >> 1, by = top + 3; p.rect(cx - 3, by, 7, 6, '#f6f6f2'); p.rect(cx - 1, by + 1, 2, 4, s.badge === 'cross' ? '#e04848' : s.badge === 'star' ? '#2e4a7a' : '#d94a4a'); p.rect(cx - 2, by + 2, 4, 2, s.badge === 'cross' ? '#e04848' : s.badge === 'star' ? '#f2c94c' : '#f2c94c'); }
  if (s.pediment && front) { const pw2 = (pw || Math.min(W - 10, 24)) + 6, pa = Math.min(8, wy - top - 2); gableEnd(p, (W - pw2) >> 1, wy + 1, pw2, pa, shade(s.wc, 0.08), '#8a8478'); if (s.mark && !s.sign) signMark(p, W >> 1, wy - 2, s.mark); }
  if (s.clock) { const cx = W >> 1; p.rect(cx - 5, 2, 10, 12, s.wc); p.rect(cx - 6, 0, 12, 3, '#6a6a72'); p.ell(cx, 8, 3, 3, '#f6f2e6'); p.px(cx, 6, '#2a1c12'); p.px(cx, 7, '#2a1c12'); p.px(cx + 1, 8, '#2a1c12'); p.rect(cx - 2, 14, 4, 1, shade(s.wc, -0.3)); }
  if (s.pole) { const fx = side ? 2 : W - 3; p.rect(fx, wy - 16, 1, 18, '#6a6a6a'); props.flag = [fx - 7 < 0 ? 0 : fx - 7, wy - 16]; }
  if (s.beacon) { const cx = W >> 1; p.rect(cx - 3, 0, 6, 3, '#3a5a9a'); p.rect(cx - 1, 0, 2, 2, '#7ab8ff'); }
  if (s.siren) { p.rect(side ? 4 : W - 6, wy + 2, 2, 6, '#3a3a3a'); p.px(side ? 5 : W - 5, wy + 2, '#e04848'); }
  if (s.tower) {
    const cx = W >> 1;
    p.rect(cx - 5, 0, 10, 2, '#3a4658'); p.rect(cx - 6, 2, 12, 3, s.rc);
    p.rect(cx - 4, 5, 8, 14, s.tower); p.rect(cx - 3, 7, 6, 6, '#3a2a1a'); p.rect(cx - 1, 8, 2, 4, '#e3b33a');
    p.rect(side ? 1 : W - 2, wy - 6, 1, 14, '#888'); p.rect(side ? 2 : W - 7, wy - 6, 5, 3, '#d94a4a'); p.rect(side ? 2 : W - 7, wy - 5, 5, 1, '#f6efe2');
  }
  if (s.dome) {
    const cx = W >> 1;
    p.rect(cx - 8, 14, 16, 10, s.wc);
    p.ell(cx, 14, 9, 9, '#4f9a86'); p.ell(cx - 2, 12, 5, 5, '#6fbaa4'); p.ell(cx - 3, 10, 2, 2, '#a0dccc');
    p.rect(cx - 10, 14, 20, 2, '#3a7a68'); p.rect(cx - 9, 16, 18, 8, '#e6ddc8');
    for (let c = 0; c < 4; c++) p.rect(cx - 7 + c * 4, 17, 2, 7, '#bfb49c');
    props.flag = [cx, 0]; p.rect(cx - 1, 2, 2, 4, '#c8a040');
  }
  if (s.palisade) { p.rect(side ? W - 3 : 2, wy - 14, 1, 14, '#555'); props.flag = [side ? W - 10 : 3, wy - 14]; props.flagCol = '#3a3a3a'; }
  if (s.steeple) {
    const cx = W >> 1;
    p.rect(cx - 3, 8, 6, 14, s.wc); p.rect(cx - 3, 8, 1, 14, '#ffffff');
    for (let y = 0; y < 8; y++) { const hw = Math.max(1, Math.round(4 - y * 0.45)); p.rect(cx - hw, y, hw * 2, 1, '#55555e'); }
    p.rect(cx - 2, 11, 4, 5, '#2a2a30'); p.rect(cx - 1, 12, 2, 3, '#fff2b8');
    props.lantern = [cx, 13];
  }
  return { p, s, props };
}
