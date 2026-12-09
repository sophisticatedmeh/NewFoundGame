'use strict';
// ---------- Simulation ----------
let G = null;        // saved game state
let world = null;    // map
let S = { cov: {}, score: {}, factors: [] }; // derived stats, rebuilt by recompute()
let BMAP = new Map();
let dirty = true;

function newGame(cityName) {
  const seed = (Math.random() * 1e9) | 0;
  world = new World(seed); world.generate();
  G = {
    version: 1, seed, cityName, month: 0, day: 0, money: 20000, term: 1, termStart: 0, need: THRESHOLDS[0], monthsLeft: TERM_MONTHS,
    taxes: { res: 9, com: 9, ind: 9 }, funding: { health: 100, education: 100, safety: 100, leisure: 100 },
    approval: 58, fap: { workers: 58, families: 58, business: 58, greens: 58 }, integrity: 60, modifiers: [], flags: {}, petitions: [], petCool: {}, decided: {}, nextDecision: FIRST_DECISION,
    pending: [], scandals: [], loans: [], buildings: [], nextId: 1, history: [], log: [], negMonths: 0,
    campaign: null, opponent: null, peakPop: 0, mile: 0, camp: 0, ledger: { income: [], expense: [], net: 0 }, gameOver: null, upgradedOnce: false, elections: [],
    dark: newDark(), works: [], cw: { traffic: 0, noise: 0 }, clashSeen: {}, laws: {}, lawAt: 0, lawSeen: 0,
  };
  addMod({ label: 'Honeymoon period', approval: 8, months: 8, decay: true });
  placeBuilding('townhall', HALL.x, HALL.y, true);
  recompute();
  ensureFolk();
  checkPetitions(true);
}

// ---- modifiers ----
function addMod(m) { G.modifiers.push(Object.assign({ approval: 0, months: -1, decay: false }, m, { total: m.months, start: G.month })); }
function modSum(k) { let s = 0; for (const m of G.modifiers) if (m[k]) s += m[k]; return s; }
function modMul(k) { let s = 1; for (const m of G.modifiers) if (m[k]) s *= m[k]; return s; }
function modScale(m) { return m.decay && m.total > 0 ? m.months / m.total : 1; }
// People get used to good things: permanent favours fade to 40% over three years; grudges do not.
function fade(m, v) { return m.months < 0 && v > 0 ? v * Math.max(0.4, 1 - (G.month - (m.start ?? G.month)) / 36) : v; }
function modApproval(m) { return fade(m, (m.approval || 0) * modScale(m)); }
function modFac(m, f) { return fade(m, (m.fac && m.fac[f] || 0) * modScale(m)); }
// overall approval is the population-weighted mix of faction approvals
function syncApproval() {
  const sh = S.shares || DEFAULT_SHARES;
  G.approval = FACTIONS.reduce((a, f) => a + sh[f.id] * G.fap[f.id], 0);
}
function swingFactions(all, fac) {
  for (const f of FACTIONS) G.fap[f.id] = clamp(G.fap[f.id] + (all || 0) + (fac && fac[f.id] || 0), 0, 100);
  syncApproval();
}

// ---- building ----
function rebuildMap() { BMAP = new Map(G.buildings.map(b => [b.id, b])); }
function placeBuilding(type, x, y, instant, face) {
  const d0 = BUILD[type];
  // nothing said about facing: square buildings turn their door to the nearest road
  if (face == null) face = ROTATES.has(type) && d0.w === d0.h ? Math.max(0, world.doorFace(x, y, d0.w, d0.h)) : 0;
  if (!ROTATES.has(type)) face = 0;
  const d = Object.assign({}, d0, faceDims(type, face));
  if (type === 'road') {
    const k = world.i(x, y); world.road[k] = 1; world.obj[k] = 0; dirty = true; tileChanged(x, y); return null;
  }
  const b = { id: G.nextId++, type, x, y, w: d.w, h: d.h, res: 0, level: 1, variant: rndi(0, 99), prog: (instant || !d.days) ? 1 : 0, waiting: false, burn: 0, conn: false, active: false, built: G.month, face };
  G.buildings.push(b);
  for (let yy = y; yy < y + d.h; yy++) for (let xx = x; xx < x + d.w; xx++) { const k = world.i(xx, yy); world.bid[k] = b.id; world.obj[k] = 0; }
  rebuildMap(); dirty = true;
  return b;
}
// Turn a building a quarter at a time. Long buildings swap length and depth, so they only turn where the new outline fits.
function turnBuilding(b, dir = 1) {
  if (!ROTATES.has(b.type)) return { ok: false, reason: 'This building looks the same from every side' };
  const free = () => { for (let yy = b.y; yy < b.y + b.h; yy++) for (let xx = b.x; xx < b.x + b.w; xx++) world.bid[world.i(xx, yy)] = -1; };
  const take = () => { for (let yy = b.y; yy < b.y + b.h; yy++) for (let xx = b.x; xx < b.x + b.w; xx++) world.bid[world.i(xx, yy)] = b.id; };
  let why = null;
  for (let step = 1; step < 4; step++) {
    const face = (((b.face | 0) + dir * step) % 4 + 4) % 4, dm = faceDims(b.type, face);
    if (dm.w !== b.w) {
      free();
      const f = world.footprintOK(b.type, b.x, b.y, face), zb = f.ok ? zoningBlock(b.type, b.x, b.y, face) : null;
      if (!f.ok || zb) { take(); why = why || (zb || f.reason); continue; }
      b.w = dm.w; b.h = dm.h;
    }
    b.face = face; take(); dirty = true; return { ok: true, face };
  }
  return { ok: false, reason: why || 'No room to turn here' };
}
function removeBuilding(b) {
  for (let yy = b.y; yy < b.y + b.h; yy++) for (let xx = b.x; xx < b.x + b.w; xx++) world.bid[world.i(xx, yy)] = -1;
  G.buildings = G.buildings.filter(o => o !== b);
  rebuildMap(); dirty = true;
}
function tryBuild(type, x, y, silent, face) {
  const d = BUILD[type];
  if (!unlocked(type).ok) return false;
  const f = world.footprintOK(type, x, y, face);
  if (!f.ok) { if (!silent && !f.skip) notify(f.reason, 'bad'); return false; }
  const zb = zoningBlock(type, x, y, face);
  if (zb) { if (!silent) notify(zb, 'bad'); return false; }
  const { cost } = crewCost(type, x, y, f);
  if (G.money < cost) { if (!silent) notify(`Not enough money (${fmtMoney(cost)} needed)`, 'bad'); return false; }
  G.money -= cost;
  if (type === 'road') {
    // roads are laid by a crew over a few days and only link up once finished
    const k = world.i(x, y), water = world.ter[k] === TER.WATER;
    G.works.push({ x, y, prog: 0, shift: shiftNow(), sec: water ? BRIDGE_SEC : ROAD_SEC });
    world.rw[k] = 1; world.obj[k] = 0; dirty = true;
    return true;
  }
  const nb = placeBuilding(type, x, y, false, face); if (nb && nb.prog < 1) nb.shift = shiftNow();
  if (type !== 'road') sfx('build');
  if (type === 'barracks') { applyDark({ authority: 4, suspicion: 8 }); notify('The Republic takes note of your new militia barracks.', 'info'); }
  if (nb && clashesAt(type, nb.x, nb.y, nb.w, nb.h).length) { S.clashes = findClashes(); neighbourGrudges(false); } // the neighbours hear at once
  return true;
}
function bulldozeAt(x, y) {
  if (!world.inb(x, y)) return false;
  const k = world.i(x, y);
  const id = world.bid[k];
  if (id >= 0) {
    const b = BMAP.get(id);
    if (b.type === 'townhall') { notify('The Town Hall cannot be demolished.', 'bad'); return false; }
    if (b.type === 'chapel') { notify('The faithful guard their chapel day and night. Deal with the Covenant from the Record tab.', 'bad'); return false; }
    const cost = b.type === 'rubble' ? 40 * b.w * b.h : 0;
    if (G.money < cost) { notify('Not enough money to clear the ruins', 'bad'); return false; }
    G.money -= cost;
    removeBuilding(b); sfx('demolish');
    if (UI.selected === b) UI.select(null);
    return true;
  }
  if (world.rw[k]) {
    G.works = G.works.filter(w => !(w.x === x && w.y === y)); world.rw[k] = 0; dirty = true; return true;
  }
  if (world.road[k]) {
    const g = world.gate();
    if (x === g.x && y === g.y) { notify(world.rail ? 'The station road cannot be removed.' : 'The highway link cannot be removed.', 'bad'); return false; }
    world.road[k] = 0; dirty = true; tileChanged(x, y); return true;
  }
  if (world.obj[k]) {
    const c = world.obj[k] === OBJ.ROCK ? 20 : 8;
    if (G.money < c) return false;
    G.money -= c; world.obj[k] = 0; return true;
  }
  return false;
}
function unlocked(type) {
  const u = BUILD[type].unlock;
  if (!u) return { ok: true };
  if (u.pop && G.peakPop < u.pop) { const m = MILESTONES.find(x => x.pop >= u.pop); return { ok: false, why: `Unlocks when the town becomes a ${m ? m.name : 'bigger town'} (${u.pop} citizens)` }; }
  if (u.edu && (S.cov.education || 0) < u.edu) return { ok: false, why: `Needs ${Math.round(u.edu * 100)}% school coverage` };
  if (u.authority && G.dark.authority < u.authority && !G.dark.seceded) return { ok: false, why: `Needs Authority ${u.authority}+ (you have ${Math.round(G.dark.authority)}). Hard-line choices raise it.` };
  return { ok: true };
}

// ---- derived stats ----
function recompute() {
  dirty = false;
  world.computeConnectivity();
  const s = { cov: {}, score: {}, eff: {}, factors: [] };
  let powerSup = 0, powerDem = 0, waterSup = 0, sewCap = 0, housingCap = 0, housed = 0, jobs = 0;
  const houses = [];
  for (const b of G.buildings) {
    const d = BUILD[b.type];
    b.conn = b.type === 'townhall' || world.touchesRoad(b).conn;
    b.active = b.prog >= 1 && b.burn <= 0 && b.conn && b.type !== 'rubble';
    if (d.cap) { if (b.active) { b.cap = b.type === 'house' && b.level > 1 ? 12 : d.cap; housingCap += b.cap; houses.push(b); } housed += b.res; }
    if (!b.active) continue;
    if (d.power < 0) powerSup -= d.power; else if (d.power) powerDem += d.power;
    if (d.water) waterSup += d.water;
    if (d.sewage) sewCap += d.sewage;
    if (d.jobs) jobs += d.jobs;
  }
  powerSup += modSum('powerAdd');
  waterSup *= modMul('waterMult');
  const pop = housed + G.camp;
  s.pop = pop; s.housed = housed; s.housingCap = housingCap; s.freeHousing = housingCap - housed; s.houses = houses;
  powerDem += pop;
  s.powerSup = powerSup; s.powerDem = powerDem; s.pr = powerDem > 0 ? Math.min(1, powerSup / powerDem) : 1;
  s.waterSup = waterSup; s.waterDem = pop; s.wr = G.flags.waterSold ? 1 : (pop > 0 ? Math.min(1, waterSup / pop) : 1);
  if (G.flags.waterSold) s.waterSup = pop;
  s.sewCap = sewCap; s.sr = pop <= 100 ? 1 : Math.min(1, (sewCap + 100) / pop);

  // pollution
  const P = world.pollution; P.fill(0);
  for (const b of G.buildings) {
    if (!b.active) continue; const d = BUILD[b.type];
    const cx = b.x + b.w / 2, cy = b.y + b.h / 2;
    if (d.pollution) {
      const { r, v } = d.pollution;
      for (let y = Math.floor(cy - r); y <= cy + r; y++) for (let x = Math.floor(cx - r); x <= cx + r; x++) {
        if (!world.inb(x, y)) continue; const dd = Math.hypot(x + 0.5 - cx, y + 0.5 - cy); if (dd > r) continue;
        P[world.i(x, y)] += v * (1 - dd / r);
      }
    }
  }
  for (const b of G.buildings) {
    if (!b.active || !BUILD[b.type].clean) continue;
    const cx = b.x + 1, cy = b.y + 1;
    for (let y = cy - 4; y <= cy + 4; y++) for (let x = cx - 4; x <= cx + 4; x++) if (world.inb(x, y)) { const k = world.i(x, y); P[k] = Math.max(0, P[k] - 0.7); }
  }
  // service coverage
  const capSum = {};
  for (const sv of SERVICES) { world.cover[sv].fill(0); capSum[sv] = 0; }
  for (const b of G.buildings) {
    const d = BUILD[b.type];
    if (!b.active || !d.service) continue;
    capSum[d.service] += d.capacity;
    const cx = b.x + b.w / 2, cy = b.y + b.h / 2, r = d.radius, C = world.cover[d.service];
    for (let y = Math.floor(cy - r); y <= cy + r; y++) for (let x = Math.floor(cx - r); x <= cx + r; x++) {
      if (world.inb(x, y) && Math.hypot(x + 0.5 - cx, y + 0.5 - cy) <= r) C[world.i(x, y)] = 1;
    }
  }
  const covPop = {}; for (const sv of SERVICES) covPop[sv] = 0;
  let polSum = 0;
  for (const h of houses) {
    const k = world.i(h.x + 1, h.y + 1);
    h.cov = {};
    for (const sv of SERVICES) { h.cov[sv] = !!world.cover[sv][k]; if (h.cov[sv]) covPop[sv] += h.res; }
    h.pol = P[k]; polSum += h.pol * h.res;
  }
  for (const sv of SERVICES) {
    const f = G.funding[FUND_KEY[sv]] / 100;
    const ff = 0.2 + 0.8 * f;
    s.cov[sv] = pop > 0 ? covPop[sv] / pop : 0;
    s.eff[sv] = covPop[sv] > 0 ? Math.min(1, capSum[sv] * f / covPop[sv]) : 1;
    let sc = s.cov[sv] * s.eff[sv] * ff;
    if (sv === 'education') sc *= modMul('eduMult');
    if (sv === 'leisure' && hasLaw('lease_commons')) sc *= 0.5; // the parks are company yards now
    s.score[sv] = clamp(sc, 0, 1);
  }
  s.pollution = Math.max(0, (housed > 0 ? polSum / housed : 0) + modSum('pollution'));

  // jobs & production
  const workforce = pop * (0.55 + modSum('workforce'));
  const extraJobs = Math.max(0, pop * modSum('jobs'));
  jobs = Math.max(0, jobs + extraJobs);
  const employed = Math.min(workforce, jobs);
  const fill = jobs > 0 ? employed / jobs : 0;
  const prod = fill * (0.5 + 0.5 * s.pr);
  s.workforce = workforce; s.jobs = jobs; s.employed = employed; s.fill = fill; s.unemp = workforce > 0 ? (workforce - employed) / workforce : 0;
  const comTaxDrag = 1 - Math.max(0, G.taxes.com - 12) * 0.05, indTaxDrag = 1 - Math.max(0, G.taxes.ind - 12) * 0.05;
  const comMult = modMul('comMult') * comTaxDrag * (1 - Math.min(0.15, (G.cw ? G.cw.traffic : 0) * 0.012)), indMult = modMul('indMult') * indTaxDrag;
  const uw = G.dark.underworld;
  const comMultU = comMult * (1 - uw * 0.002);
  let food = 0, goods = 0, shopCap = 0, officeRev = 0, night = 0, bars = 0, clubs = 0, tourism = 0;
  for (const b of G.buildings) {
    if (!b.active) continue; const d = BUILD[b.type];
    if (d.food) food += d.food * prod * (G.bumper ? 1.5 : 1) * modMul('foodMult');
    if (d.goods) goods += d.goods * prod * indMult;
    if (d.shop) shopCap += d.shop * prod * comMultU;
    if (d.office) officeRev += d.office * prod * comMultU;
    if (d.night) { night += d.night * prod * comMultU; if (b.type === 'bar') bars++; else if (b.type === 'stripclub') clubs++; }
    if (d.tourism) tourism += d.tourism * prod * comMultU;
  }
  s.bars = bars; s.clubs = clubs; s.night = Math.min(night, pop * 9);
  s.vice = (bars + 3 * clubs) / Math.max(1, pop / 150);
  const foodNeed = pop * 0.25;
  s.food = food; s.foodNeed = foodNeed; s.foodDeficit = foodNeed > 0 ? Math.max(0, foodNeed - food) / foodNeed : 0;
  s.goods = goods;
  const spending = pop * 22 * (0.6 + 0.4 * (1 - s.unemp));
  s.spending = spending; s.shopCap = shopCap; s.shopServe = spending > 0 ? Math.min(1, shopCap / spending) : 1;
  s.captured = Math.min(spending, shopCap); s.officeRev = officeRev;
  s.wage = 100 + 70 * s.score.education + modSum('wage');

  // health & crime
  const overcrowd = pop > 0 ? G.camp / pop : 0;
  s.illness = clamp(0.01 + s.pollution * 0.015 + (1 - s.sr) * 0.07 + modSum('disease') + overcrowd * 0.08, 0, 0.6) * (1 - 0.75 * s.score.health);
  s.crime = clamp(0.015 + s.unemp * 0.25 + pop / 8000 + modSum('crime') + overcrowd * 0.08 + uw * 0.0015 + s.vice * 0.004, 0, 1) * (1 - 0.8 * s.score.safety);
  // what people expect: about 170 citizens after the first hour, slowing as the town matures
  s.expected = 20 + 150 * Math.pow(Math.max(0, nowM()), 0.75);

  // finances (projected for this month)
  const inc = [], exp = [];
  // wealthy households (manors) pay a multiple of the home tax
  const wealth = housed > 0 ? houses.reduce((a, h) => a + h.res * (BUILD[h.type].wealth || 1), 0) / housed : 1;
  inc.push(['Residential tax', s.employed * s.wage * G.taxes.res / 100 * wealth]);
  inc.push(['Commercial tax', (s.captured * 0.45 + officeRev) * G.taxes.com / 100]);
  inc.push(['Industrial tax', (goods * 24 + food * 12) * G.taxes.ind / 100]);
  if (s.night > 0) inc.push(['Nightlife takings', s.night * G.taxes.com / 100 * 1.4]);
  if (tourism > 0) inc.push(['Visitors', tourism * G.taxes.com / 100 * 1.5]);
  const subsidy = G.dark.seceded ? 0 : G.term === 1 ? 1100 : G.term === 2 ? 500 : 0;
  if (subsidy) inc.push(['Ministry settlement grant', subsidy]);
  const foodSurplus = Math.max(0, food - foodNeed);
  if (foodSurplus > 0) inc.push(['Food exports', foodSurplus * 4]);
  let svc = 0, other = 0, roads = 0;
  const upMult = modMul('upkeepMult');
  for (const b of G.buildings) {
    if (b.prog < 1 || b.type === 'rubble') continue;
    const d = BUILD[b.type];
    if (G.flags.waterSold && d.water) continue;
    if (d.service) svc += d.upkeep * (G.funding[FUND_KEY[d.service]] / 100) * upMult;
    else other += d.upkeep * upMult;
  }
  for (let k = 0; k < world.road.length; k++) if (world.road[k]) roads += BUILD.road.upkeep;
  exp.push(['Public services', svc]); exp.push(['Buildings & utilities', other]); exp.push(['Road maintenance', roads * upMult]);
  const flat = modSum('upkeep'); if (flat) exp.push(['Contracts & programmes', flat]);
  const deal = modSum('income'); if (deal > 0) inc.push(['Deals & tourism', deal]); else if (deal < 0) exp.push(['Lost revenue & penalties', -deal]);
  s.importPrice = G.dark.siege > 0 && !G.flags.rationing ? 45 : 15;
  if (s.foodDeficit > 0) exp.push([G.dark.siege > 0 ? 'Food smuggled past the blockade' : 'Food imports', (foodNeed - food) * s.importPrice]);
  // a month is a real hour now, so every running cost and earning is ECON_K times what it was in the 25-second months
  for (const r of inc) r[1] *= ECON_K; for (const r of exp) r[1] *= ECON_K;
  const loanPay = G.loans.reduce((a, l) => a + l.pay, 0); if (loanPay) exp.push(['Loan repayments', loanPay]);
  s.income = inc; s.expense = exp;
  s.net = inc.reduce((a, r) => a + r[1], 0) - exp.reduce((a, r) => a + r[1], 0);

  // approval factors: each faction weighs them differently (FWEIGHTS)
  const F = [], f = (key, label, v, info) => { if (Math.abs(v) >= 0.05) F.push({ key, label, v, info }); };
  if (pop > 0) {
    f('power', 'Power supply', s.pr < 1 ? -22 * (1 - s.pr) : 1, `${Math.round(s.pr * 100)}% of demand met`);
    f('water', 'Water supply', s.wr < 1 ? -22 * (1 - s.wr) : 1, `${Math.round(s.wr * 100)}% of demand met`);
  }
  if (pop > 100) f('sewage', 'Sewage treatment', -12 * (1 - s.sr) + (s.sr >= 1 ? 1 : 0), `${Math.round(s.sr * 100)}% treated`);
  if (pop >= 10) f('jobs', 'Jobs', s.unemp < 0.04 ? 5 : s.unemp < 0.08 ? 2 : -Math.min(22, (s.unemp - 0.08) * 80), `${Math.round(s.unemp * 100)}% unemployed`);
  if (pop >= 10) f('wages', 'Wages', (s.wage - 130) * 0.08, `${fmtMoney(s.wage)}/mo average`);
  if (pop >= 30) f('health', 'Healthcare', (s.score.health - 0.5) * 14, `${Math.round(s.score.health * 100)}% served`);
  if (pop >= 50) f('education', 'Education', (s.score.education - 0.5) * 10, `${Math.round(s.score.education * 100)}% served`);
  if (pop >= 60) f('fire', 'Fire safety', (s.score.fire - 0.5) * 6, `${Math.round(s.score.fire * 100)}% covered`);
  if (pop >= 40) f('leisure', 'Leisure', (s.score.leisure - 0.5) * 10, `${Math.round(s.score.leisure * 100)}% near a park`);
  if (pop >= 80) f('crime', 'Crime', 4 - s.crime * 50, `crime index ${Math.round(s.crime * 100)}`);
  if (pop >= 25) f('shopping', 'Shopping', clamp((s.shopServe - 0.75) * 16, -8, 4), `${Math.round(s.shopServe * 100)}% of demand served`);
  if (pop >= 10) f('food', 'Food prices', -s.foodDeficit * 10 * (hasLaw('ration_book') ? 0.1 : hasLaw('common_table') ? 0.5 : 1), s.foodDeficit > 0 ? `${Math.round(s.foodDeficit * 100)}% imported${hasLaw('ration_book') ? ', shared by the ration book' : ''}` : 'local food');
  f('homeTax', 'Home tax', -(G.taxes.res - 8) * 1.6, `${G.taxes.res}%`);
  f('bizTax', 'Business tax', -((G.taxes.com + G.taxes.ind) / 2 - 9) * 0.5, `shops ${G.taxes.com}% · industry ${G.taxes.ind}%`);
  if (pop >= 10) f('pollution', 'Pollution at home', -s.pollution * 5, s.pollution < 0.2 ? 'clean air' : 'smoky air');
  if (pop >= 10) f('disease', 'Disease', -s.illness * 70, `${(s.illness * 100).toFixed(1)}% ill`);
  if (nowM() >= 0.5) f('growth', 'Growth vs expectations', clamp((pop / s.expected - 1) * 12, -10, 4), `${pop} of ${Math.round(s.expected)} expected`);
  if (G.camp > 0) f('camp', 'Homeless camp', -Math.min(8, G.camp / Math.max(1, pop) * 30) * (hasLaw('common_table') ? 0.5 : 1), `${G.camp} without homes${hasLaw('common_table') ? ', fed at the common table' : ''}`);
  if (G.money < 0) f('debt', 'City in debt', -6, '');
  const cw = G.cw || { traffic: 0, noise: 0 };
  if (cw.traffic > 0.05) f('traffic', 'Roadworks traffic', -Math.min(10, 0.3 + cw.traffic * 1.2), 'daytime lane closures and detours');
  if (cw.noise > 0.2 && pop > 0) f('noise', 'Construction noise at night', -Math.min(12, 0.5 + cw.noise / Math.max(pop, 1) * 40), 'night crews keep people awake');
  f('rep', 'Trust in the mayor', (G.integrity - 50) * TRUST_K, 'what people remember of your choices');
  if (bars + clubs) f('nightlife', 'Nightlife', Math.min(6, (bars + clubs * 1.5) / Math.max(1, pop / 200) * 2.5), `${bars} saloon${bars === 1 ? '' : 's'} · ${clubs} club${clubs === 1 ? '' : 's'}`);
  if (s.vice > 1 || uw > 5) f('image', "City's reputation", -(Math.max(0, s.vice - 1) * 3 + uw * 0.08), uw > 5 ? `Syndicate strength ${Math.round(uw)}` : 'too many vice venues');
  const vn = viceNearSchools(); if (vn) f('viceSchool', 'Vice next to schools', -3 * vn, `${vn} venue${vn > 1 ? 's' : ''} too close`);
  s.clashes = findClashes();
  if (s.clashes.length) { const n = s.clashes.length, w = [...new Set(s.clashes.map(c => c.rule.what))]; f('clash', 'Bad neighbours', -Math.min(20, 2 + n * 2.5), `${n} building${n > 1 ? 's' : ''} next to ${w.join(', ')}`); }
  if (cultLive()) {
    const C = G.dark.cult;
    const praise = C.hostility >= 50 ? -(C.hostility - 50) * 0.15 : Math.min(9, C.influence * 0.12) * (C.restricted ? 0.5 : 1);
    f('lantern', C.hostility >= 50 ? 'Lantern sermons against you' : 'Lantern sermons praise you', praise, `Covenant influence ${Math.round(C.influence)}%`);
  }
  if (G.dark.authority >= 10) f('iron', 'Heavy-handed rule', -G.dark.authority * 0.05, `Authority ${Math.round(G.dark.authority)}`);
  for (const m of G.modifiers) {
    if (!m.approval && !m.fac) continue;
    const fac = {}; for (const fa of FACTIONS) fac[fa.id] = modFac(m, fa.id);
    F.push({ key: 'mod', label: m.label, v: modApproval(m), fac, info: m.months < 0 ? 'ongoing' : `${m.months} mo left` });
  }
  const greens = 0.10 + 0.08 * (s.score.education || 0);
  s.shares = { workers: 1 - greens - 0.45, families: 0.30, business: 0.15, greens };
  s.ftarget = {};
  for (const fa of FACTIONS) {
    let t = 50;
    for (const x of F) t += x.v * fw(fa.id, x.key) + (x.fac ? x.fac[fa.id] : 0);
    s.ftarget[fa.id] = clamp(t, 2, 99);
  }
  for (const x of F) {
    x.by = {}; x.overall = 0;
    for (const fa of FACTIONS) { x.by[fa.id] = x.v * fw(fa.id, x.key) + (x.fac ? x.fac[fa.id] : 0); x.overall += s.shares[fa.id] * x.by[fa.id]; }
  }
  s.factors = F.filter(x => Math.abs(x.overall) >= 0.05).sort((a, b) => b.overall - a.overall);
  s.target = FACTIONS.reduce((a, fa) => a + s.shares[fa.id] * s.ftarget[fa.id], 0);
  s.migrantPressure = (G.approval - 38) / 40 + (s.unemp < 0.06 ? 0.25 : -s.unemp * 1.5) > 0.05;
  S = s;
  G.monthsLeft = G.termStart + TERM_MONTHS - G.month;
}
const ECON_K = 10;
const TRUST_K = 0.2; // each point of hidden integrity moves the approval target this much
const trustDelta = d => Math.max(1, Math.round(Math.abs(d) * TRUST_K));
function integrityLabel(v) { return v < 20 ? 'Corrupt' : v < 40 ? 'Ruthless' : v < 60 ? 'Pragmatic' : v < 80 ? 'Principled' : 'Saintly'; }

// ---- time ----
function dayTick() {
  G.day++;
  for (const b of G.buildings) {
    if (b.burn > 0) {
      const k = world.i(b.x + (b.w >> 1), b.y + (b.h >> 1));
      if (world.cover.fire[k]) { b.burn = 0; notify(`Firefighters saved the ${BUILD[b.type].name}.`, 'good'); folkFire(b, 'saved'); dirty = true; continue; }
      b.burn--;
      if (b.burn <= 0) destroyByFire(b);
    }
  }
  crewDay();
  dailyTick();
  if (G.day >= TICKS_PER_MONTH) { G.day = 0; monthTick(); }
  else if (playing) saveGame(); // months are long now: keep the save fresh every tick (2 real minutes at 1x)
}
function destroyByFire(b) {
  notify(`The ${BUILD[b.type].name} burned down! ${b.res ? b.res + ' people lost their homes.' : ''}`, 'bad');
  folkFire(b, 'lost');
  if (b.res) G.camp += Math.round(b.res * 0.5);
  b.type = 'rubble'; b.res = 0; b.prog = 1; b.burn = 0; b.level = 1;
  addMod({ label: 'Fire tragedy', approval: -3, months: 6, decay: true });
  dirty = true;
}
// A month lasts a real hour, so the city lives tick by tick: each tick (2 real minutes at 1x)
// pays a 30th of the month's budget, brings settlers off the train, and moves opinion a little.
// Growth comes in milestones, like Cities: Skylines: a handful of big moments instead of a trickle of unlocks.
// Each one opens a batch of buildings, may add a builder, and brings a Ministry grant.
function announceUnlocks() {
  if (G.mile == null) G.mile = MILESTONES.filter(m => G.peakPop >= m.pop).length; // older saves: no fanfare for the past
  while (G.mile < MILESTONES.length && G.peakPop >= MILESTONES[G.mile].pop) {
    const m = MILESTONES[G.mile++];
    G.money += m.grant;
    log(`${G.cityName} became a ${m.name}: ${fmtMoney(m.grant)} grant`, 'good');
    UI.queueMilestone(m); UI.renderItems();
  }
}
// every pair of finished buildings that should never have been built side by side
// a building counts from the day it is placed: people object to the plans, not just the finished works
const standing = b => b.type !== 'rubble';
function findClashes(list = G.buildings) {
  const out = [];
  for (const a of list) {
    if (!standing(a)) continue;
    for (const b of G.buildings) {
      if (b === a || !standing(b) || b.id < a.id && list === G.buildings) continue;
      const m = clashRule(a.type, b.type); if (!m) continue;
      if (rectGap(b, a.x, a.y, a.w, a.h) >= m.rule.r) continue;
      const off = m.off === 'a' ? a : b, vic = off === a ? b : a;
      out.push({ off, vic, rule: m.rule, key: off.id + '>' + vic.id });
    }
  }
  return out;
}
// what a building about to go here would clash with
function clashesAt(type, x, y, w, h) {
  const out = [];
  for (const b of G.buildings) {
    if (!standing(b)) continue;
    const m = clashRule(type, b.type); if (!m || rectGap(b, x, y, w, h) >= m.rule.r) continue;
    out.push({ b, rule: m.rule });
  }
  return out;
}
// a new clash costs approval at once, and the neighbours keep grumbling every day until it is fixed
function neighbourGrudges(daily = true) {
  const seen = G.clashSeen || (G.clashSeen = {}), now = {};
  let fresh = [];
  for (const c of S.clashes || []) { now[c.key] = 1; if (!seen[c.key]) fresh.push(c); }
  G.clashSeen = now;
  if (fresh.length) {
    swingFactions(-Math.min(9, 3 * fresh.length), { families: -Math.min(4, 1.5 * fresh.length), greens: -1 });
    const c = fresh[0], n = fresh.length;
    notify(`The people beside the new ${BUILD[c.off.type].name.toLowerCase()} are furious about ${c.rule.what}${n > 1 ? ` (${n} buildings affected)` : ''}. Approval is falling.`, 'bad');
    const f = (G.folk || []).filter(x => x.here && x.regular !== false);
    if (f.length && typeof boardPost === 'function') boardPost(pick(f), c.rule.say, -1, 'clash');
  }
  const n = (S.clashes || []).length;
  if (n && daily) swingFactions(-Math.min(0.6, 0.08 * n)); // about 2.4 points a month for each pair, on top of the lower target
}
function dailyTick() {
  migrate(); dirty = true;
  recompute();
  const share = 1 / TICKS_PER_MONTH;
  G.money += S.net * share;
  const k = 1 - Math.pow(1 - MONTHLY_DRIFT, share);
  for (const fa of FACTIONS) G.fap[fa.id] = clamp(G.fap[fa.id] + (S.ftarget[fa.id] - G.fap[fa.id]) * k, 0, 100);
  syncApproval();
  neighbourGrudges();
  G.peakPop = Math.max(G.peakPop, S.pop);
  announceUnlocks();
  folkDaily();
  checkPetitions(false);
  runPending();
  lawsDaily();
  // a council decision every half hour or so, never on top of an election
  const electionNear = !ruledByForce() && (G.monthsLeft <= 3 || G.campaign);
  if (!G.gameOver && !UI.modalOpen && nowM() >= G.nextDecision && !electionNear && !isNightHour(hourNow())) {
    const d = pickDecision();
    if (d) UI.queueDecision(d); else G.nextDecision = nowM() + 0.2;
  }
  // full, well-served cottages grow into townhouses
  for (const h of S.houses) {
    if (h.type === 'house' && h.level === 1 && h.res >= h.cap && h.cov) {
      const n = SERVICES.filter(sv => h.cov[sv]).length;
      if (n >= 3 && h.pol < 0.6 && G.approval > 50 && Math.random() < 0.025) {
        h.level = 2; dirty = true;
        if (!G.upgradedOnce) { G.upgradedOnce = true; notify('A cottage grew into a townhouse. Well-served streets attract more families.', 'good'); }
      }
    }
  }
}
const FIRST_DECISION = 0.35;  // months (21 real minutes at 1x) before the council's first big question
const DECISION_GAP = [0.4, 0.65]; // months between decisions (24–39 minutes)
const PET_PACE = 0.45;        // petition deadlines and cooldowns, in months, are this share of their listed months (2–4 hours: no rush)
const MONTHLY_DRIFT = 0.3; // share of the gap between today's approval and its target closed over a month
const SETTLE_RATE = 0.2;   // share of free homes filled per tick by an eager city: settlers trickle in, they don't flood
function migrate() {
  recompute();
  const houses = S.houses.filter(h => h.active);
  const attract = (G.approval - 38) / 40 + (S.unemp < 0.06 ? 0.25 : -S.unemp * 1.5) - (G.taxes.res - 9) * 0.05 + modSum('growth');
  const util = 0.4 + 0.6 * Math.min(S.pr, S.wr);
  const space = () => houses.filter(h => h.res < h.cap);
  // camp residents move into free homes first
  while (G.camp > 0) { const sp = space(); if (!sp.length) break; const h = pick(sp); const n = Math.min(G.camp, h.cap - h.res); h.res += n; G.camp -= n; }
  if (G.camp > 0) G.camp = Math.max(0, G.camp - Math.ceil(G.camp * 0.015));
  // disconnected homes empty out
  for (const b of G.buildings) if (BUILD[b.type].cap && !b.active && b.res > 0) { const n = Math.ceil(b.res * 0.3); b.res -= n; }
  const free = S.housingCap - houses.reduce((a, h) => a + h.res, 0);
  if (attract > 0 && free > 0) {
    let n = Math.min(free, Math.ceil(free * SETTLE_RATE * Math.min(1.5, attract) * util) + 1);
    while (n > 0) { const sp = space(); if (!sp.length) break; const h = pick(sp); const k = Math.min(n, h.cap - h.res, rndi(1, 4)); h.res += k; n -= k; }
  }
  if ((G.approval < 30 || S.unemp > 0.22) && !hasLaw('common_ward')) { // under the Ward, nobody may leave
    const occ = houses.filter(h => h.res > 0);
    let n = Math.ceil(occ.reduce((a, h) => a + h.res, 0) * (G.approval < 20 ? 0.02 : 0.01));
    while (n > 0 && occ.length) { const h = pick(occ); if (h.res > 0) { h.res--; n--; } else occ.splice(occ.indexOf(h), 1); }
  }
}
function monthTick() {
  G.month++;
  recompute();
  // money
  G.ledger = { income: S.income, expense: S.expense, net: S.net }; // money itself arrives day by day
  for (const l of G.loans) l.left--;
  G.loans = G.loans.filter(l => l.left > 0);
  G.bumper = false;
  // modifiers
  for (const m of G.modifiers) if (m.months > 0) m.months--;
  G.modifiers = G.modifiers.filter(m => m.months !== 0);
  // fires
  for (const b of G.buildings) {
    if (!b.active || b.type === 'townhall' || b.burn > 0) continue;
    const k = world.i(b.x + (b.w >> 1), b.y + (b.h >> 1));
    if (!world.cover.fire[k] && Math.random() < 0.003 * (1 + 0.2 * G.term)) {
      b.burn = 20; dirty = true;
      notify(`Fire! The ${BUILD[b.type].name} is burning. Build a fire station nearby to save it.`, 'bad'); sfx('alarm'); folkFire(b, 'start');
    }
  }
  recompute();
  G.peakPop = Math.max(G.peakPop, S.pop);
  G.history.push({ m: G.month, pop: S.pop, ap: Math.round(G.approval), money: Math.round(G.money) });
  if (G.history.length > 160) G.history.shift();
  darkMonthly(); if (G.gameOver) return;
  // bankruptcy
  if (G.money < 0) {
    G.negMonths++;
    if (G.negMonths >= 6) return endGame('bankrupt');
    notify(`The treasury is in debt. ${6 - G.negMonths} months until the Ministry takes over.`, 'bad');
  } else G.negMonths = 0;
  // random good fortune
  if (Math.random() < 0.05 && S.pop > 30) { G.bumper = true; notify('Perfect weather: farms expect a bumper harvest this month.', 'good'); }
  if (Math.random() < 0.04 && S.pop > 150) { const t = Math.round(S.pop * 6); G.money += t; notify(`Travellers flock to ${G.cityName}: ${fmtMoney(t)} in tourism.`, 'good'); }
  for (const sc of G.scandals.slice()) {
    if (Math.random() < sc.chance) { G.scandals.splice(G.scandals.indexOf(sc), 1); applyEffects(sc.fx); UI.queueNews(sc.title, sc.text, 'bad'); }
  }
  recompute();
  // elections (none while you rule by force)
  const fd = forcedDecision();
  if (!ruledByForce() && G.monthsLeft === 3 && !G.campaign) UI.queueCampaign();
  else if (!ruledByForce() && G.monthsLeft <= 0) UI.queueElection();
  else if (fd) UI.queueDecision(fd);
  saveGame();
  UI.monthly();
}
function checkPetitions(initial) {
  for (const p of G.petitions.slice()) {
    const def = PETITIONS.find(d => d.key === p.key);
    if (def.done(S, p)) {
      G.petitions.splice(G.petitions.indexOf(p), 1);
      addMod({ label: `You listened: ${def.task.toLowerCase()}`, approval: 6, months: 12, decay: true });
      G.integrity = clamp(G.integrity + 1, 0, 100);
      G.petCool[p.key] = nowM() + 4 * PET_PACE;
      notify(`${p.name} thanks you! "${def.task}" done. Favour is up.`, 'good'); sfx('good');
      folkPromise(p, true, def);
    } else if (nowM() >= p.deadline) {
      G.petitions.splice(G.petitions.indexOf(p), 1);
      addMod({ label: `Ignored: ${def.task.toLowerCase()}`, approval: -4, months: 12, decay: true });
      G.petCool[p.key] = nowM() + 6 * PET_PACE;
      notify(`You ignored ${p.name}'s petition: "${def.task}". Favour is down.`, 'bad');
      folkPromise(p, false, def);
    }
  }
  if (G.petitions.length >= 3) return;
  if (!initial && (isNightHour(hourNow()) || Math.random() < 0.88)) return; // by day only: a new request every half hour or so
  const cand = PETITIONS.filter(d => !G.petitions.some(p => p.key === d.key) && (G.petCool[d.key] || 0) <= nowM() && d.cond(S));
  if (!cand.length) return;
  const def = cand[0];
  const homes = G.buildings.filter(b => BUILD[b.type].cap && b.res > 0);
  const who = folkForPetition(def.key);
  const anchor = (who && G.buildings.find(b => b.id === who.home)) || (homes.length ? pick(homes) : G.buildings.find(b => b.type === 'townhall'));
  G.petitions.push({ key: def.key, since: G.nextId, deadline: nowM() + def.months * PET_PACE, created: nowM(), name: who ? who.name : randName(), folk: who ? who.id : null, anchor: anchor.id });
  if (!initial) { notify(`New petition from ${G.petitions[G.petitions.length - 1].name}: ${def.task}.`, 'info'); sfx('note'); }
}
// Follow-ups to a choice are written in months; a month is an hour of play, so they arrive at this share of it.
// A follow-up written as 7 months lands about half an hour later, while the choice is still fresh.
const FOLLOW_PACE = 0.07;
// What you chose comes back: queued follow-up decisions (by day only) and news.
function runPending() {
  if (!G.pending.length || G.gameOver) return;
  const now = nowM(), night = isNightHour(hourNow());
  for (const p of G.pending.slice()) {
    if (now < p.at) continue;
    if (p.decision) {
      if (night || UI.modalOpen) continue; // the council sits by day; it waits for the morning
      G.pending.splice(G.pending.indexOf(p), 1);
      const d = DECISIONS.find(x => x.id === p.decision);
      if (d && G.decided[d.id] == null && (!d.chain || !d.cond || d.cond(S))) UI.queueDecision(d);
    } else {
      G.pending.splice(G.pending.indexOf(p), 1);
      const cast = p.cast ? castOf(p.cast) : null;
      if (p.fx) applyEffects(p.fx);
      if (p.folk && cast) castEffects(p.folk, cast);
      UI.queueNews(fillCast(p.title, cast), fillCast(p.text, cast), p.good ? 'good' : 'bad');
    }
  }
}
// Prices in decisions were written for a young town with about $20k. They grow with the treasury,
// so a costly choice stays costly in a rich city.
function moneyScale() { return clamp((Math.max(0, G.money) + Math.max(0, S.net || 0)) / 25000, 1, 6); }
function scaleFx(fx, k) {
  if (!fx || typeof fx !== 'object' || k === 1) return fx;
  if (Array.isArray(fx)) return fx.map(x => scaleFx(x, k));
  const out = {};
  for (const key in fx) {
    const v = fx[key];
    if ((key === 'money' || key === 'income' || key === 'upkeep') && typeof v === 'number') out[key] = Math.round(v * k / 100) * 100 || Math.round(v * k);
    else if (v && typeof v === 'object' && ['mod', 'gamble', 'good', 'bad', 'fx', 'delay', 'scandal'].includes(key)) out[key] = scaleFx(v, k);
    else out[key] = v;
  }
  return out;
}
// Later questions open when you win a later term, or when the town grows big enough to face them first.
// A term is a full day of play at 1x, so waiting for the ballot box alone would hide most of them.
const TERM_POP = [0, 0, 130, 220, 300]; // Market Town, Borough, City
function decisionOpen(d) { const t = d.minTerm || 1; return G.term >= t || (!d.termOnly && S.pop >= TERM_POP[Math.min(t, TERM_POP.length - 1)]); }
function pickDecision() {
  const el = DECISIONS.filter(d => !d.chain && !d.forced && G.decided[d.id] == null && decisionOpen(d) && d.cond(S));
  if (!el.length) return null;
  const rig = el.find(d => d.id === 'rig');
  if (rig && Math.random() < 0.6) return rig;
  return pick(el.filter(d => d.id !== 'rig').length ? el.filter(d => d.id !== 'rig') : el);
}
function evalFx(fx) { return typeof fx === 'function' ? fx(S) : (fx || {}); }
function applyEffects(fx) {
  fx = evalFx(fx);
  if (fx.money) G.money += fx.money;
  if (fx.approval || fx.fac) swingFactions(fx.approval, fx.fac);
  if (fx.integrity) G.integrity = clamp(G.integrity + fx.integrity, 0, 100);
  if (fx.flag) G.flags[fx.flag] = true;
  for (const fl of fx.flags || []) G.flags[fl] = true;
  if (fx.unflag) delete G.flags[fx.unflag];
  if (fx.repeal && G.laws && G.laws[fx.repeal]) G.laws[fx.repeal].torn = true;
  if (fx.removeMod) G.modifiers = G.modifiers.filter(m => m.label !== fx.removeMod);
  for (const m of [].concat(fx.mod || [])) addMod(m);
  if (fx.delay) for (const d of fx.delay) G.pending.push({ at: nowM() + d.in * FOLLOW_PACE, title: d.title, text: d.text, fx: d.fx, folk: d.folk, good: d.good, cast: fx.__cast });
  if (fx.chain) G.pending.push({ at: nowM() + fx.chain.in * FOLLOW_PACE, decision: fx.chain.id });
  if (fx.scandal) G.scandals.push(fx.scandal);
  if (fx.spawnPop > 0) G.camp += fx.spawnPop;
  if (fx.graves) G.graves = (G.graves || 0) + fx.graves; // they stay, behind the station
  if (fx.spawnPop < 0) {
    let n = -fx.spawnPop; const occ = G.buildings.filter(b => b.res > 0);
    while (n > 0 && occ.length) { const h = pick(occ); h.res--; n--; if (h.res <= 0) occ.splice(occ.indexOf(h), 1); }
  }
  if (fx.clearForest && world.forestCore) {
    const { x, y } = world.forestCore;
    for (let yy = y - 9; yy <= y + 9; yy++) for (let xx = x - 9; xx <= x + 9; xx++) {
      if (world.inb(xx, yy) && Math.hypot(xx - x, yy - y) < 9) { const k = world.i(xx, yy); if (world.obj[k] && world.obj[k] !== OBJ.ROCK) world.obj[k] = 0; }
    }
  }
  if (fx.gamble) {
    const g = Math.random() < (fx.gamble.odds || 0.5) ? fx.gamble.good : fx.gamble.bad;
    applyEffects(g.fx);
    notify(g.text, g.good === false ? 'bad' : 'good');
  }
  dirty = true;
  if (fx.dark) applyDark(fx.dark);
}
function takeLoan() {
  if (G.loans.length >= 3) { notify('The bank will not lend you more right now.', 'bad'); return; }
  const amt = 10000 + 5000 * (G.term - 1);
  G.money += amt; G.loans.push({ amt, pay: Math.round(amt * 1.1 / 24), left: 24 });
  notify(`Borrowed ${fmtMoney(amt)}. Repay ${fmtMoney(Math.round(amt * 1.1 / 24))} a month for 2 years.`, 'info');
  dirty = true;
}

// ---- elections ----
function makeOpponent() {
  const t = OPP_TYPES[Math.min(G.term - 1, OPP_TYPES.length - 1)];
  return { name: randName(), title: t.title, blurb: t.blurb, seed: rndi(1, 99999) };
}
function predictedAttacks() {
  const mult = 1 + 0.15 * (G.term - 1);
  return Object.keys(ATTACKS).filter(k => G.flags[k]).map(k => ({ line: ATTACKS[k].line, v: Math.round(ATTACKS[k].v * mult) })).sort((a, b) => b.v - a.v).slice(0, 2);
}
function campaignOptions() {
  return [
    { id: 'volunteers', label: 'Door-to-door volunteers', cost: 1000, bonus: 2, tags: ['$1,000', '+2 votes'] },
    { id: 'ads', label: 'Posters and radio ads', cost: 3000 + 1500 * G.term, bonus: 4, tags: [fmtMoney(3000 + 1500 * G.term), '+4 votes'] },
    { id: 'smear', label: 'Dig up dirt on your rival', cost: 0, bonus: 6, integrity: -12, risk: 0.3, tags: ['Free', '+6 votes', `−${trustDelta(12)} approval for good`, '30% backfire'] },
    { id: 'record', label: 'Run on your record', cost: 0, bonus: 0, integrity: 2, tags: ['Free', `+${trustDelta(2)} approval for good`] },
  ].concat(G.dark.authority >= 40 ? [{ id: 'postpone', label: 'Cancel the election', cost: 0, bonus: 0, integrity: -20, tags: ['No vote, no defeat', `−${trustDelta(20)} approval for good`, 'Republic suspicion +35', `Revolt below ${revoltLine()}%`] }] : []);
}
function chooseCampaign(o) {
  G.money -= o.cost;
  if (o.integrity) G.integrity = clamp(G.integrity + o.integrity, 0, 100);
  if (o.id === 'postpone') {
    G.flags.emergencyPowers = true;
    applyDark({ suspend: true, authority: 15, suspicion: 35 });
    addMod({ label: 'Election cancelled', months: -1, fac: { greens: -10, families: -7, workers: -6, business: 2 } });
    return;
  }
  let bonus = o.bonus, note = '';
  if (o.risk && Math.random() < o.risk) { bonus = -5; note = 'The smear backfired. Voters saw it as dirty politics.'; }
  G.campaign = { label: o.label, bonus, note };
}
function runElection() {
  const lines = [['Public approval', Math.round(G.approval)]];
  if (G.campaign) lines.push([`Campaign: ${G.campaign.label}`, G.campaign.bonus]);
  for (const a of predictedAttacks()) lines.push([`Rival: "The mayor ${a.line}"`, -a.v]);
  for (const k in RIVAL_BOOSTS) if (G.flags[k]) lines.push(RIVAL_BOOSTS[k]);
  const donors = Math.round((G.fap.business - 55) * 0.12);
  if (donors) lines.push([donors > 0 ? 'Business owners fund your campaign' : 'Business owners fund your rival', donors]);
  if (cultLive()) { const C = G.dark.cult; const v = C.hostility >= 50 ? -Math.round(C.influence * 0.1) : Math.round(C.influence * 0.08); if (v) lines.push([v > 0 ? 'The Covenant tells its flock to vote for you' : 'The Covenant preaches against you', v]); }
  if (G.flags.mobVotes) lines.push(['The Syndicate "gets out the vote"', 6]);
  const tv = townVoices(); if (tv.vote) lines.push([tv.vote > 0 ? 'Word of mouth from people you know' : 'People you know turn against you', tv.vote]);
  if (G.integrity >= 75) lines.push(['Voters trust you', 3]);
  else if (G.integrity <= 20) lines.push(['Voters think you are corrupt', -6]);
  else if (G.integrity <= 35) lines.push(['Doubts about your character', -3]);
  let exposed = false;
  if (G.flags.rigged) { lines.push(['Friends at the count', 12]); exposed = Math.random() < 0.35; }
  const swing = rndi(-3, 3); lines.push(['Election-day swing', swing]);
  const total = clamp(lines.reduce((a, l) => a + l[1], 0), 0, 100);
  const win = total >= G.need && !exposed;
  G.elections.push({ term: G.term, total, need: G.need, win });
  return { lines, total, need: G.need, win, exposed, opponent: G.opponent, voices: tv.voices };
}
function afterElection(res) {
  if (!res.win) return endGame(res.exposed ? 'fraud' : 'lost', res);
  G.term++; G.termStart = G.month; G.need = THRESHOLDS[Math.min(G.term - 1, THRESHOLDS.length - 1)];
  const grant = 4000 + 2000 * G.term; G.money += grant;
  delete G.flags.rigged; G.campaign = null; G.opponent = null;
  G.decided.rig = undefined; delete G.decided.rig;
  addMod({ label: 'Re-election bounce', approval: 5, months: 6, decay: true });
  G.nextDecision = nowM() + DECISION_GAP[0];
  notify(`Term ${G.term} begins. The Ministry sends ${fmtMoney(grant)}. Next target: ${G.need}%.`, 'good');
  recompute(); saveGame();
}
function endGame(reason, res) {
  if (G.gameOver) return;
  G.gameOver = { reason, res };
  recordEnding(reason);
  if (typeof resetStrikes === 'function') resetStrikes(); // seeing a town through to the end clears your name
  try { localStorage.removeItem(SAVE_KEY); } catch (e) { }
  const e = ENDINGS[reason];
  if (e && e.burn) {
    // let the player watch the city burn before the verdict
    for (const b of G.buildings) if (b.type !== 'rubble' && Math.random() < 0.6) b.burn = 999;
    UI.queue = []; UI.modalOpen = false; document.getElementById('modal').classList.remove('show');
    centerOn(HALL.x + 1.5, HALL.y + 1.5); sfx('alarm');
    const g = G; setTimeout(() => { if (G === g && G.gameOver) UI.showGameOver(); }, 2600);
  } else UI.showGameOver();
}

// ---- save / load ----
const SAVE_KEY = 'newfound_city_v1';
function saveGame() {
  if (!G || G.gameOver) return;
  try {
    const data = { G, world: { seed: world.seed, ter: Array.from(world.ter), obj: Array.from(world.obj), road: Array.from(world.road), pal: Array.from(world.pal), depth: Array.from(world.depth), ocean: Array.from(world.ocean), forestCore: world.forestCore } };
    localStorage.setItem(SAVE_KEY, JSON.stringify(data));
  } catch (e) { }
}
function hasSave() { try { return !!localStorage.getItem(SAVE_KEY); } catch (e) { return false; } }
function loadGame() {
  try {
    const data = JSON.parse(localStorage.getItem(SAVE_KEY));
    G = data.G;
    if (!G.fap) G.fap = { workers: G.approval, families: G.approval, business: G.approval, greens: G.approval };
    ensureDark(); ensureTime(); ensureFolk(); if (!G.laws) { G.laws = {}; G.lawAt = 0; G.lawSeen = 0; }
    world = new World(data.world.seed);
    world.ter.set(data.world.ter); world.obj.set(data.world.obj); world.road.set(data.world.road); world.pal.set(data.world.pal); world.depth.set(data.world.depth);
    world.forestCore = data.world.forestCore;
    if (data.world.ocean) world.ocean.set(data.world.ocean);
    world.findBorders();
    for (const b of G.buildings) for (let y = b.y; y < b.y + b.h; y++) for (let x = b.x; x < b.x + b.w; x++) world.bid[world.i(x, y)] = b.id;
    rebuildMap(); rebuildWorks(); recompute();
    // saves from before buildings could turn: square ones face their road, as new ones do
    let turned = 0;
    for (const b of G.buildings) if (b.face == null) { b.face = 0; if (ROTATES.has(b.type) && b.w === b.h) { b.face = Math.max(0, world.doorFace(b.x, b.y, b.w, b.h)); if (b.face) turned++; } }
    // saves from before bad neighbours counted: existing pairs are not news, but people do start to grumble
    if (G.clashSeen == null) {
      G.clashSeen = {}; for (const c of S.clashes || []) G.clashSeen[c.key] = 1;
      if ((S.clashes || []).length) setTimeout(() => notify(`People living beside the ${BUILD[S.clashes[0].off.type].name.toLowerCase()} have started to complain. See "Bad neighbours" in the Approval tab.`, 'bad'), 1500);
    }
    if (turned) dirty = true;
    return true;
  } catch (e) { return false; }
}

// ---- the town charter ----
const hasLaw = id => !!(G.laws && G.laws[id] && !G.laws[id].torn);
function bookClosed(book) {
  // the third law of one book closes the other from the third law up; a torn-up law still counts
  return LAWS.some(l => l.book !== book && l.tier >= LAW_LOCK_TIER && G.laws[l.id]);
}
function lawState(l) {
  const g = G.laws[l.id];
  if (g) return { s: g.torn ? 'torn' : 'signed' };
  if (l.tier >= LAW_LOCK_TIER && bookClosed(l.book)) return { s: 'closed', why: 'Closed: you chose the other book' };
  const prev = LAWS.find(x => x.book === l.book && x.tier === l.tier - 1);
  if (prev && !G.laws[prev.id]) return { s: 'locked', why: `Sign "${prev.title}" first` };
  if ((S.pop || 0) < l.pop) return { s: 'locked', why: `The council needs ${l.pop} citizens to debate it` };
  if (nowM() < G.lawAt) return { s: 'wait', why: `The council sits again in ${fmtDur((G.lawAt - nowM()) * SEC_PER_MONTH)}` };
  return { s: 'open' };
}
const openLaws = () => LAWS.filter(l => lawState(l).s === 'open');
function lawFx(l) { return scaleFx(evalFx(l.fx), moneyScale()); }
function signLaw(id) {
  const l = lawById(id); if (!l || lawState(l).s !== 'open') return false;
  const fx = lawFx(l);
  G.laws[id] = { m: G.month, at: nowM() };
  G.lawAt = nowM() + LAW_GAP;
  G.flags[l.flag] = true;
  applyEffects(fx);
  (G.choices = G.choices || []).push({ m: G.month, id: l.id, law: true, tier: l.tier, title: 'Law signed', label: l.title, int: (fx.integrity || 0) - (l.tier - 1) * 2 });
  log(`Law signed: ${l.title}`, l.tier >= 4 ? 'bad' : 'info');
  notify(`You signed "${l.title}". ${l.seen}`, l.tier >= 4 ? 'bad' : 'info');
  // the people it lands on speak up, and so do the people it pleases
  const fac = (fx.mod && !Array.isArray(fx.mod) && fx.mod.fac) || {};
  const ranked = Object.keys(fac).sort((a, b) => fac[a] - fac[b]);
  const speaker = fa => { const c = (G.folk || []).filter(f => f.here && f.faction === fa); return c.length ? pick(c) : null; };
  const hurt = ranked.length && fac[ranked[0]] < 0 && speaker(ranked[0]), glad = ranked.length && fac[ranked[ranked.length - 1]] > 0 && speaker(ranked[ranked.length - 1]);
  if (glad && l.posts) { boardPost(glad, l.posts.no, 1, 'law'); glad.mem = clamp(glad.mem + 4, -40, 40); }
  if (hurt && l.posts && hurt !== glad) { boardPost(hurt, l.posts.yes, -1, 'law'); hurt.mem = clamp(hurt.mem - 6, -40, 40); folkLife(hurt, `Lived under "${l.title}"`); }
  sfx(l.breaking ? 'alarm' : 'note');
  recompute(); dirty = true;
  return true;
}
// the council first sits, and a dot on the Laws tab when there is something new to sign
function lawsDaily() {
  if (!G.laws) return;
  const n = openLaws().length;
  if (!G.councilSat && (S.pop || 0) >= LAW_OPEN_POP) {
    G.councilSat = true;
    notify(`${G.cityName} is big enough for a town council. You can now write laws: open the Laws tab.`, 'good');
  }
  if (n === 0) G.lawSeen = 0;
  UI.lawDot = n > (G.lawSeen || 0);
}

// ---- the record: what you did, read back to you ----
const monthLabel = m => `${MONTHS[m % 12]}, Year ${Math.floor(m / 12) + 1}`;
const lifeText = s => (s || '').replace(/^[A-Z][a-z]{2} Y\d+: /, '');
function lastPost(f) { const p = (G.board || []).find(b => b.who === f.id); return p ? p.text : null; }
// the newest thing they posted about you or your laws, from the right side: sign 1 for praise, -1 for complaint
function postAbout(f, sign) { const p = (G.board || []).find(b => b.who === f.id && (b.mood || 0) * sign >= 0 && /mayor|law|town|desk|mill|you/i.test(b.text)); return p ? p.text : null; }
function moralRecord() {
  const ch = G.choices || [];
  const moments = ch.map(c => {
    const l = c.law ? lawById(c.id) : null;
    const torn = l && G.laws[l.id] && G.laws[l.id].torn;
    const title = c.law ? `The law: ${c.label}` : c.title;
    const text = c.law ? `You signed it into the charter${torn ? ', and later tore it up' : ''}.` : `You chose "${c.label}".`;
    return { m: c.m, title, text, int: c.int || 0, law: !!c.law, breaking: !!(l && l.breaking) };
  });
  // only choices that weighed on your conscience count toward the verdict, and the same ones are listed
  const light = moments.filter(x => x.int >= 3).length, dark = moments.filter(x => x.int <= -3).length;
  // the people: who died, who left, who will not forgive you, who would follow you anywhere
  const folk = G.folk || [], people = [];
  const natural = f => f.natural || /^Passed away peacefully/.test(lifeText(f.life[0])); // old age is not on your record
  for (const f of folk.filter(f => f.gone === 'died' && !natural(f))) people.push({ f, kind: 'died', text: lifeText(f.life[0]) });
  for (const f of folk.filter(f => f.gone === 'died' && natural(f)).slice(0, 1)) people.push({ f, kind: 'passed', text: 'Passed away peacefully. Not everything is your doing.' });
  for (const f of folk.filter(f => f.gone === 'left')) people.push({ f, kind: 'left', text: lifeText(f.life[0]) });
  const here = folk.filter(f => f.here);
  const critic = here.filter(f => f.mem <= -15).sort((a, b) => a.mem - b.mem)[0];
  const friend = here.filter(f => f.mem >= 15).sort((a, b) => b.mem - a.mem)[0];
  if (critic) people.push({ f: critic, kind: 'critic', text: postAbout(critic, -1) || 'Crosses the street when they see you.' });
  if (friend) people.push({ f: friend, kind: 'friend', text: postAbout(friend, 1) || 'Would vote for you tomorrow.' });
  const ind = LAWS.filter(l => l.book === 'industry' && G.laws[l.id]).length, com = LAWS.filter(l => l.book === 'commons' && G.laws[l.id]).length;
  const graves = G.graves || 0, i = G.integrity, dead = people.filter(p => p.kind === 'died').length;
  let head;
  if (hasLaw('company_charter')) head = 'The mayor who sold the town';
  else if (hasLaw('common_ward')) head = 'The mayor who locked the gate';
  else if (i >= 75 && graves === 0) head = 'The mayor who kept faith';
  else if (i >= 60) head = 'A decent mayor in a hard place';
  else if (i >= 40) head = 'A mayor of hard bargains';
  else if (i >= 20) head = 'The mayor who did whatever it took';
  else head = 'A name the town says quietly';
  const years = G.month / 12, won = (G.elections || []).filter(e => e.win).length;
  const lines = [];
  lines.push(`${years < 1 ? 'Less than a year' : years.toFixed(1) + ' years'} in office, ${won ? `${won} election${won > 1 ? 's' : ''} won` : 'no elections won yet'}, ${G.peakPop} people at the town's peak.`);
  const times = n => n === 1 ? 'once' : n === 2 ? 'twice' : `${n} times`;
  if (light + dark) lines.push(light && dark ? `You took the kinder road ${times(light)} and the harder one ${times(dark)}.` : light ? `Every hard choice you made, you made kindly.` : `When it came to it, you took the harder road every time.`);
  if (ind || com) {
    const b = ind >= com ? 'Industry' : 'the Commons', n = Math.max(ind, com);
    lines.push(n >= 5 ? `You wrote the Book of ${b === 'Industry' ? 'Industry' : 'the Commons'} to its last page.` : n >= 3 ? `You chose the Book of ${b === 'Industry' ? 'Industry' : 'the Commons'}, and signed ${n} of its laws.` : `You signed ${ind + com} law${ind + com > 1 ? 's' : ''} into the town charter.`);
  }
  const named = Math.min(graves, dead);
  if (graves) lines.push(`${graves} grave${graves > 1 ? 's stand' : ' stands'} behind the station.${named ? ` ${named === 1 ? (graves === 1 ? 'It belongs' : 'One of them belongs') : `${named} of them belong`} to someone you knew by name.` : ''}`);
  return { head, lines, moments, people, light, dark, ind, com, graves };
}
// what the people you know will say on election night, and what it is worth at the ballot box
function townVoices() {
  const here = (G.folk || []).filter(f => f.here);
  const out = [];
  const friend = here.filter(f => f.mem >= 8).sort((a, b) => b.mem - a.mem)[0];
  const critic = here.filter(f => f.mem <= -8).sort((a, b) => a.mem - b.mem)[0];
  const FOR = ['I know what this mayor has done for us. I am voting to keep them.', 'Not perfect. But they listened when it mattered.'];
  const AGAINST = ['I remember every one of their choices. So will the ballot box.', 'They had their chance. I watched what they did with it.'];
  // their own words if they have posted about you or your laws, otherwise what they would say at the polls
  const about = postAbout;
  if (friend) out.push({ f: friend, text: about(friend, 1) || pick(FOR), good: true });
  if (critic) out.push({ f: critic, text: about(critic, -1) || pick(AGAINST), good: false });
  const avg = here.length ? here.reduce((a, f) => a + f.mem, 0) / here.length : 0;
  return { voices: out, vote: here.length >= 3 ? clamp(Math.round(avg / 8), -3, 3) : 0 };
}
