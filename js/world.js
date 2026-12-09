'use strict';
// ---------- The map ----------
const TER = { GRASS: 0, SAND: 1, WATER: 2, MOUNTAIN: 3, RAIL: 4 };
const OBJ = { NONE: 0, OAK: 1, PINE: 2, BLOSSOM: 3, ROCK: 4, BUSH: 5, AUTUMN: 6 };
const ENTRY = { x: 0, y: 41 };
const HALL = { x: 36, y: 38 };
// The railway station on the western line; the town road starts at its forecourt.
const STATION = { x: 1, y: ENTRY.y - 3, w: 3, h: 3 };

class World {
  constructor(seed) {
    this.seed = seed; this.w = MAP_W; this.h = MAP_H;
    const n = MAP_W * MAP_H;
    this.ter = new Uint8Array(n); this.obj = new Uint8Array(n); this.road = new Uint8Array(n);
    this.bid = new Int32Array(n).fill(-1); this.pal = new Uint8Array(n); this.depth = new Uint8Array(n);
    this.conn = new Uint8Array(n); this.rw = new Uint8Array(n); this.ocean = new Uint8Array(n);
    this.mtnEdge = null; this.rail = null; // rail: { x, top, bottom } // rw: road works in progress
    this.pollution = new Float32Array(n);
    this.cover = {}; for (const s of SERVICES) this.cover[s] = new Uint8Array(n);
    this.forestCore = null;
  }
  i(x, y) { return y * this.w + x; }
  inb(x, y) { return x >= 0 && y >= 0 && x < this.w && y < this.h; }

  generate() {
    const n1 = makeNoise(this.seed), n2 = makeNoise(this.seed + 11), n3 = makeNoise(this.seed + 23), r = mulberry32(this.seed + 5);
    const W = this.w, H = this.h;
    const riverX = y => 62 + Math.sin(y / 9 + this.seed % 7) * 4 + (n3(3, y / 6) - 0.5) * 6;
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
      const k = this.i(x, y);
      const d = Math.hypot(x - 40, y - 40);
      const e = fbm(n1, x / 13, y / 13);
      // a few small ponds away from town, and one narrow river
      let water = e < 0.26 && d > 16;
      const rx = riverX(y); if (Math.abs(x - rx) < 0.9 + n3(x / 5, y / 5) * 0.8) water = true;
      if (x < 2 || y < 2 || y > H - 3) water = water && false;
      this.ter[k] = water ? TER.WATER : TER.GRASS;
      this.pal[k] = fbm(n2, x / 9 + 50, y / 9) > 0.5 ? 1 : 0;
    }
    // protect the starting corridor and town centre
    for (let x = 0; x < 46; x++) for (let y = ENTRY.y - 2; y <= ENTRY.y + 2; y++) this.ter[this.i(x, y)] = TER.GRASS;
    for (let y = 30; y < 50; y++) for (let x = 28; x < 50; x++) if (Math.hypot(x - 40, y - 40) < 11) this.ter[this.i(x, y)] = TER.GRASS;
    this.makeBorders();
    // sand shores & water depth
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
      const k = this.i(x, y);
      if (this.ter[k] === TER.WATER) {
        let dmin = 9;
        for (let dy = -3; dy <= 3; dy++) for (let dx = -3; dx <= 3; dx++) { const xx = x + dx, yy = y + dy; if (this.inb(xx, yy) && this.ter[this.i(xx, yy)] !== TER.WATER) dmin = Math.min(dmin, Math.max(Math.abs(dx), Math.abs(dy))); }
        this.depth[k] = dmin <= 1 ? 0 : dmin <= 2 ? 1 : 2;
        continue;
      }
      let nearW = false;
      for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) { const xx = x + dx, yy = y + dy; if (this.inb(xx, yy) && this.ter[this.i(xx, yy)] === TER.WATER) nearW = true; }
      if (nearW && this.ter[k] === TER.GRASS) this.ter[k] = TER.SAND;
    }
    // forests & props
    let best = -1;
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
      const k = this.i(x, y); if (this.ter[k] === TER.WATER || this.ter[k] === TER.MOUNTAIN || this.ter[k] === TER.RAIL) continue;
      const f = fbm(n2, x / 10, y / 10, 3);
      // pines and boulders gather in the foothills
      if (y < this.mtnEdge[x] + 3 && r() < 0.3) { this.obj[k] = r() < 0.55 ? OBJ.PINE : OBJ.ROCK; continue; }
      const d = Math.hypot(x - 40, y - 40);
      const corridor = Math.abs(y - ENTRY.y) <= 2 && x < 46;
      if (d < 8 || corridor) continue;
      const rr = r();
      if (this.ter[k] === TER.SAND) { if (rr < 0.04) this.obj[k] = OBJ.ROCK; continue; }
      if (f > 0.57 && rr < 0.75) {
        this.obj[k] = r() < 0.35 ? OBJ.PINE : (r() < 0.05 ? OBJ.AUTUMN : OBJ.OAK);
        if (f > best && d > 16) { best = f; this.forestCore = { x, y }; }
      }
      else if (rr < 0.025) this.obj[k] = r() < 0.2 ? OBJ.BLOSSOM : OBJ.OAK;
      else if (rr < 0.045) this.obj[k] = OBJ.BUSH;
      else if (rr < 0.058) this.obj[k] = OBJ.ROCK;
    }
    for (let x = 0; x < 38; x++) this.road[this.i(x, ENTRY.y)] = 1;
    if (this.rail) this.road[this.i(0, ENTRY.y)] = 0; // the town road starts at the station, not across the line
  }

  // Natural limits: mountains to the north, the sea to the east and south, the railway to the west.
  makeBorders() {
    const W = this.w, H = this.h, nb = makeNoise(this.seed + 41);
    this.mtnEdge = new Uint8Array(W);
    for (let x = 0; x < W; x++) this.mtnEdge[x] = 4 + Math.round(nb(x / 5, 3.5) * 3 + nb(x / 2.3, 9.1) * 1.5);
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
      const k = this.i(x, y);
      const east = W - 2 - Math.round(nb(7.7, y / 5) * 2 + nb(2.2, y / 2.1) * 0.8);
      const south = H - 2 - Math.round(nb(x / 5, 13.3) * 2 + nb(x / 2.1, 5.5) * 0.8);
      if (y < this.mtnEdge[x]) { this.ter[k] = TER.MOUNTAIN; this.obj[k] = 0; }
      else if (x > east || y > south) { this.ter[k] = TER.WATER; this.ocean[k] = 1; this.obj[k] = 0; }
    }
    // the western line runs from a tunnel in the mountains down to a buffer stop by the shore
    const top = this.mtnEdge[0];
    let bottom = top; while (bottom + 1 < H && this.ter[this.i(0, bottom + 1)] !== TER.WATER) bottom++;
    this.rail = { x: 0, top, bottom };
    for (let y = top; y <= bottom; y++) { const k = this.i(0, y); this.ter[k] = TER.RAIL; this.obj[k] = 0; }
    for (let y = STATION.y; y < STATION.y + STATION.h; y++) for (let x = STATION.x; x < STATION.x + STATION.w; x++) { const k = this.i(x, y); this.ter[k] = TER.RAIL; this.obj[k] = 0; }
  }
  // rebuilds border info for a saved map (older saves have no borders)
  findBorders() {
    if (!this.ter.some(t => t === TER.MOUNTAIN)) { this.mtnEdge = null; this.rail = null; return; }
    this.mtnEdge = new Uint8Array(this.w);
    for (let x = 0; x < this.w; x++) { let y = 0; while (y < this.h && this.ter[this.i(x, y)] === TER.MOUNTAIN) y++; this.mtnEdge[x] = y; }
    const top = this.mtnEdge[0]; let bottom = top; while (bottom + 1 < this.h && this.ter[this.i(0, bottom + 1)] === TER.RAIL) bottom++;
    this.rail = { x: 0, top, bottom };
    this.road[this.i(0, ENTRY.y)] = 0; // older border saves had a level crossing here
  }
  // where the town's road network starts: the station forecourt, or the old highway on maps without borders
  gate() { return { x: this.rail ? STATION.x : 0, y: ENTRY.y }; }
  isStation(x, y) { return !!this.rail && x >= STATION.x && x < STATION.x + STATION.w && y >= STATION.y && y < STATION.y + STATION.h; }

  footprintOK(type, x, y, face) {
    const d = faceDims(type, face | 0);
    let cost = 0;
    for (let yy = y; yy < y + d.h; yy++) for (let xx = x; xx < x + d.w; xx++) {
      if (!this.inb(xx, yy)) return { ok: false, reason: 'Off the map' };
      const k = this.i(xx, yy);
      if (this.bid[k] >= 0) return { ok: false, reason: 'Something is already built here' };
      if (this.rw[k]) return type === 'road' ? { ok: false, reason: 'Road works already here', skip: true } : { ok: false, reason: 'Road works in the way' };
      const t = this.ter[k];
      if (t === TER.MOUNTAIN) return { ok: false, reason: 'The mountains are in the way' };
      if (t === TER.RAIL && !this.road[k]) return { ok: false, reason: this.isStation(xx, yy) ? 'That is the railway station' : 'The railway is in the way' };
      if (this.ocean[k]) return { ok: false, reason: type === 'road' ? 'Too far out to sea for a bridge' : 'Cannot build on water' };
      if (type === 'road') {
        if (this.road[k]) return { ok: false, reason: 'Already a road', skip: true };
        if (this.ter[k] === TER.WATER) cost += 75;
      } else {
        if (this.road[k]) return { ok: false, reason: 'Cannot build on a road' };
        if (this.ter[k] === TER.WATER) return { ok: false, reason: 'Cannot build on water' };
      }
      const o = this.obj[k];
      if (o) cost += o === OBJ.ROCK ? 20 : 8;
    }
    return { ok: true, clear: cost };
  }
  roadMask(x, y) {
    const r = (xx, yy) => this.inb(xx, yy) ? this.road[this.i(xx, yy)] : (xx < 0 && yy === ENTRY.y && !this.rail ? 1 : 0);
    return (r(x, y - 1) ? 1 : 0) | (r(x + 1, y) ? 2 : 0) | (r(x, y + 1) ? 4 : 0) | (r(x - 1, y) ? 8 : 0);
  }
  // flood from the town's gate through roads
  computeConnectivity() {
    this.conn.fill(0);
    const q = [], g = this.gate();
    const s = this.i(g.x, g.y);
    if (this.road[s]) { this.conn[s] = 1; q.push(s); }
    while (q.length) {
      const k = q.pop(), x = k % this.w, y = (k / this.w) | 0;
      for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        const xx = x + dx, yy = y + dy; if (!this.inb(xx, yy)) continue;
        const kk = this.i(xx, yy);
        if (this.road[kk] && !this.conn[kk]) { this.conn[kk] = 1; q.push(kk); }
      }
    }
  }
  touchesRoad(b) {
    let any = false, conn = false;
    const chk = (x, y) => { if (!this.inb(x, y)) return; const k = this.i(x, y); if (this.road[k]) { any = true; if (this.conn[k]) conn = true; } };
    for (let x = b.x; x < b.x + b.w; x++) { chk(x, b.y - 1); chk(x, b.y + b.h); }
    for (let y = b.y; y < b.y + b.h; y++) { chk(b.x - 1, y); chk(b.x + b.w, y); }
    return { any, conn };
  }
  // which side of a w×h block at (x,y) touches a road: the door goes there (south first, then east, west, north)
  // how many road tiles run along one side of a footprint (0 if none)
  sideRoad(x, y, w, h, f, live) {
    const cells = [];
    if (f === 0 || f === 2) for (let xx = x; xx < x + w; xx++) cells.push([xx, f === 0 ? y + h : y - 1]);
    else for (let yy = y; yy < y + h; yy++) cells.push([f === 1 ? x + w : x - 1, yy]);
    return cells.filter(([xx, yy]) => { if (!this.inb(xx, yy)) return false; const k = this.i(xx, yy); return live ? this.road[k] && this.conn[k] : this.road[k] || this.rw[k]; }).length;
  }
  // the side with the most road along it, linked roads first; ties go south, east, west, north
  doorFace(x, y, w, h) {
    for (const live of [true, false]) {
      let best = -1, most = 0;
      for (const f of FACE_ORDER) { const n = this.sideRoad(x, y, w, h, f, live); if (n > most) { most = n; best = f; } }
      if (best >= 0) return best;
    }
    return -1;
  }
}
