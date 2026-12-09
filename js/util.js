'use strict';
// ---------- Shared constants & helpers ----------
const T = 16;              // native pixels per tile
const MAP_W = 80, MAP_H = 80;
const SEC_PER_MONTH = 3600;  // real seconds per in-game month at 1x: one real hour (a 2-year term ~ 24 hours of play)
const DAYS_PER_MONTH = 4;    // calendar days, Stardew-style: each is a full sunrise to sunrise of 15 real minutes at 1x
const TICKS_PER_MONTH = 30;  // the city's quiet bookkeeping (money, settlers, moods) runs every 2 real minutes at 1x
const TICK_SEC = SEC_PER_MONTH / TICKS_PER_MONTH;
const TERM_MONTHS = 24;
const THRESHOLDS = [50, 60, 68, 75, 81, 86, 90, 93, 95];
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

function mulberry32(a) {
  return function () {
    a |= 0; a = a + 0x6D2B79F5 | 0;
    let t = Math.imul(a ^ a >>> 15, 1 | a);
    t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t;
    return ((t ^ t >>> 14) >>> 0) / 4294967296;
  };
}
const clamp = (v, a, b) => v < a ? a : v > b ? b : v;
const lerp = (a, b, t) => a + (b - a) * t;
const rnd = (a, b) => a + Math.random() * (b - a);
const rndi = (a, b) => Math.floor(a + Math.random() * (b - a + 1));
const pick = a => a[Math.floor(Math.random() * a.length)];
const hash2 = (x, y) => { let h = (x * 374761393 + y * 668265263) | 0; h = (h ^ (h >>> 13)) * 1274126177 | 0; return ((h ^ (h >>> 16)) >>> 0) / 4294967296; };

function hexToRgb(h) { h = h.replace('#', ''); return [parseInt(h.slice(0, 2), 16), parseInt(h.slice(2, 4), 16), parseInt(h.slice(4, 6), 16)]; }
function rgbToHex(r, g, b) { return '#' + [r, g, b].map(v => clamp(Math.round(v), 0, 255).toString(16).padStart(2, '0')).join(''); }
function shade(h, amt) {
  const [r, g, b] = hexToRgb(h);
  if (amt >= 0) return rgbToHex(r + (255 - r) * amt, g + (255 - g) * amt, b + (255 - b) * amt);
  return rgbToHex(r * (1 + amt), g * (1 + amt), b * (1 + amt));
}
function makeNoise(seed) {
  const r = mulberry32(seed), P = 256, vals = new Float32Array(P * P);
  for (let i = 0; i < vals.length; i++) vals[i] = r();
  const v = (x, y) => vals[((y & 255) * P) + (x & 255)];
  const sm = t => t * t * (3 - 2 * t);
  return (x, y) => {
    const xi = Math.floor(x), yi = Math.floor(y), xf = sm(x - xi), yf = sm(y - yi);
    return lerp(lerp(v(xi, yi), v(xi + 1, yi), xf), lerp(v(xi, yi + 1), v(xi + 1, yi + 1), xf), yf);
  };
}
function fbm(n, x, y, oct = 4) { let s = 0, a = 1, f = 1, t = 0; for (let i = 0; i < oct; i++) { s += n(x * f, y * f) * a; t += a; a *= 0.5; f *= 2; } return s / t; }

function fmtMoney(n) {
  const s = n < 0 ? '-' : ''; n = Math.abs(n);
  if (n >= 1e6) return s + '$' + (n / 1e6).toFixed(2) + 'M';
  if (n >= 1e4) return s + '$' + (n / 1e3).toFixed(1) + 'k';
  return s + '$' + Math.round(n).toLocaleString('en-US');
}
function fmtSigned(n, money) { const v = money ? fmtMoney(Math.abs(n)) : Math.abs(Math.round(n)); return (n >= 0 ? '+' : '−') + v; }
function esc(s) { return String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c])); }
function newCanvas(w, h) { const c = document.createElement('canvas'); c.width = w; c.height = h; return c; }

const FIRST = ['Ada', 'Bram', 'Cora', 'Dev', 'Elif', 'Finn', 'Gita', 'Hugo', 'Iris', 'Jonas', 'Kemi', 'Lars', 'Maya', 'Nico', 'Oona', 'Pavel', 'Quinn', 'Rosa', 'Sami', 'Tomas', 'Uma', 'Vera', 'Wes', 'Yara', 'Zane', 'Anya', 'Ravi', 'Lena', 'Omar', 'Priya', 'Mateo', 'Hana'];
const LAST = ['Fairweather', 'Holloway', 'Ashdown', 'Brennan', 'Castellan', 'Dunmore', 'Everett', 'Greaves', 'Hartley', 'Iverson', 'Kettering', 'Lockwood', 'Marsh', 'Northcott', 'Okafor', 'Penhallow', 'Quill', 'Redfern', 'Sterling', 'Thorne', 'Underhill', 'Vance', 'Whitlock', 'Yardley', 'Mehta', 'Novak', 'Sato', 'Reyes'];
const FIRST_F = ['Ada', 'Cora', 'Elif', 'Gita', 'Iris', 'Kemi', 'Maya', 'Oona', 'Rosa', 'Uma', 'Vera', 'Yara', 'Anya', 'Lena', 'Priya', 'Hana'];
const FIRST_M = ['Bram', 'Dev', 'Finn', 'Hugo', 'Jonas', 'Lars', 'Nico', 'Pavel', 'Sami', 'Tomas', 'Wes', 'Zane', 'Ravi', 'Omar', 'Mateo'];
// fem: true or false picks a name to match; leave it out for any name
const randName = fem => pick(fem === true ? FIRST_F : fem === false ? FIRST_M : FIRST) + ' ' + pick(LAST);
