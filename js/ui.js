'use strict';
// ---------- Interface ----------
const $ = s => document.querySelector(s);
const iconURL = {};
function iconImg(name, cls = 'ico') { if (!iconURL[name]) iconURL[name] = ICONS[name].toDataURL(); return `<img class="${cls}" src="${iconURL[name]}" alt="">`; }
const thumbURL = {};
function thumb(type) {
  if (thumbURL[type]) return thumbURL[type];
  const d = BUILD[type];
  let img;
  if (type === 'road') img = SPRITES.road[10];
  else img = spriteFor({ type, variant: 1, prog: 1, level: 1, w: d.w, h: d.h }).img;
  const c = newCanvas(56, 56), x = c.getContext('2d'); x.imageSmoothingEnabled = false;
  const s = Math.max(1, Math.floor(Math.min(52 / img.width, 52 / img.height) * 2) / 2);
  const w = img.width * s, h = img.height * s;
  x.drawImage(img, Math.round((56 - w) / 2), Math.round(56 - h - 2), w, h);
  return (thumbURL[type] = c.toDataURL());
}

// Builds the gain / cost hints for a decision option straight from its effects.
function fxTags(fx, extra) {
  fx = evalFx(fx);
  const out = [], add = (t, k) => { if (!out.some(o => o[0] === t)) out.push([t, k]); };
  const mods = [].concat(fx.mod || []);
  // Hints, not sums: a decision should be weighed as a mayor, not solved as a spreadsheet.
  if (fx.money) {
    const share = Math.abs(fx.money) / Math.max(5000, G.money);
    add(fx.money > 0 ? (share > 0.35 ? 'A fortune for the treasury' : share > 0.12 ? 'Good money' : 'A little money') : (share > 0.35 ? 'Drains the treasury' : share > 0.12 ? 'Costly' : 'Costs a little'), fx.money > 0 ? 'pos' : 'neg');
  }
  const monthly = ECON_K * mods.reduce((a, m) => a + (m.income || 0) - (m.upkeep || 0), 0);
  if (monthly) add(monthly > 0 ? 'Steady income' : 'An ongoing cost', monthly > 0 ? 'pos' : 'neg');
  const fs = {};
  for (const f of FACTIONS) fs[f.id] = (fx.approval || 0) + (fx.fac && fx.fac[f.id] || 0) + mods.reduce((a, m) => a + (m.approval || 0) + (m.fac && m.fac[f.id] || 0), 0);
  const mood = v => Math.abs(v) >= 8 ? (v > 0 ? 'delighted' : 'furious') : (v > 0 ? 'pleased' : 'upset');
  const vals = FACTIONS.map(f => fs[f.id]);
  if (vals.every(v => v === vals[0]) && vals[0]) add(`Everyone ${mood(vals[0])}`, vals[0] > 0 ? 'pos' : 'neg');
  else for (const f of FACTIONS) if (Math.abs(fs[f.id]) >= 1) add(`${f.name} ${mood(fs[f.id])}`, fs[f.id] > 0 ? 'pos' : 'neg');
  // integrity is never shown: what kind of mayor you are is for you to judge, and for the town to remember
  const sg = (v, p, n, good = true) => { if (v > 0) add(p, good ? 'pos' : 'neg'); else if (v < 0) add(n, good ? 'neg' : 'pos'); };
  for (const m of mods) {
    sg(m.jobs || 0, '+ Jobs', '− Jobs');
    sg(m.workforce || 0, '+ Workforce', '− Workforce');
    sg(m.wage || 0, '+ Wages', '− Wages');
    sg(m.disease || 0, '+ Disease', '− Disease', false);
    sg(m.crime || 0, '+ Crime', '− Crime', false);
    sg(m.pollution || 0, '+ Pollution', '− Pollution', false);
    sg((m.indMult || 1) - 1, '+ Industry output', '− Industry output');
    sg((m.comMult || 1) - 1, '+ Shop trade', '− Shop trade');
    sg((m.eduMult || 1) - 1, '+ School quality', '− School quality');
    sg((m.foodMult || 1) - 1, '+ Food output', '− Food output');
    sg((m.waterMult || 1) - 1, '+ Water supply', '− Water supply');
    sg(m.powerAdd || 0, `+${m.powerAdd} power`, '− Power');
    sg(m.growth || 0, '+ Growth', '− Growth');
    sg(1 - (m.upkeepMult || 1), '− Running costs', '+ Running costs');
    if (m.waterFree) add('No water upkeep', 'pos');
  }
  if (fx.spawnPop > 0) add(`${fx.spawnPop} newcomers with no homes`, 'warn');
  if (fx.spawnPop < 0) add(`${fx.spawnPop} residents`, 'neg');
  if (fx.clearForest) add('Forest lost', 'neg');
  if (fx.flag && RIVAL_BOOSTS[fx.flag]) add('Gives your rival ammunition', 'neg');
  if (fx.gamble) add('Could go either way', 'warn');
  if ((fx.flags || []).includes('mobVotes')) add('Buys votes', 'pos');
  if (fx.chain || fx.delay || fx.scandal) add('This may come back', 'warn');
  const dk = fx.dark;
  if (dk) {
    if (dk.authority > 0) add('More power to you', 'pos');
    if (dk.authority < 0) add(dk.authority <= -100 ? 'Your power is gone' : 'Less power', 'neg');
    if (dk.suspicion > 0) add('The Republic grows suspicious', 'neg');
    if (dk.suspicion < 0) add('The Republic relaxes', 'pos');
    if (dk.underworld > 0) add('Organised crime grows', 'neg');
    if (dk.underworld < 0) add('Organised crime shrinks', 'pos');
    if (dk.cult) add('A cult takes root', 'warn');
    if (dk.influence > 0) add('The Covenant spreads', 'warn');
    if (dk.influence < 0) add('The Covenant loses ground', 'pos');
    if (dk.hostility > 0) add('The Covenant turns hostile', 'neg');
    if (dk.hostility < 0) add('The Covenant calms down', 'pos');
    if (dk.compound) add('A walled compound', 'warn');
    if (dk.cultDestroy) add('The Covenant is destroyed', 'pos');
    if (dk.suspend) { add('No more elections', 'pos'); add('Risk of revolution', 'warn'); }
    if (dk.restore) add('Elections return', 'warn');
    if (dk.conscript) add('+25 defence', 'pos');
    if (dk.fort) add(`+${dk.fort} defence`, 'pos');
    if (dk.closeClubs) add(dk.closeClubs === 'half' ? 'Half the venues close' : 'Venues close', 'neg');
    if (dk.ending && !extra) add('The game ends here', 'warn');
  }
  // hand-written hints lead; the rest follow
  const ex = (extra || []).filter(t => !out.some(o => o[0] === t[0]));
  return ex.concat(out);
}
// ---- why approval is moving ----
// Short names for the HUD, and a nudge toward what fixes each worry.
const FACTOR_SHORT = { power: 'power cuts', water: 'water shortage', sewage: 'sewage', jobs: 'jobs', wages: 'wages', health: 'healthcare', education: 'schools', fire: 'fire safety', leisure: 'parks', crime: 'crime', shopping: 'shops', food: 'food prices', homeTax: 'home tax', bizTax: 'business tax', pollution: 'pollution', disease: 'disease', growth: 'slow growth', camp: 'homeless camp', debt: 'debt', traffic: 'roadworks', noise: 'night noise', rep: 'your record', nightlife: 'nightlife', image: 'reputation', viceSchool: 'vice near schools', clash: 'bad neighbours', lantern: 'sermons', iron: 'heavy hand' };
const FACTOR_FIX = {
  power: 'Build wind turbines or a power plant.', water: 'Dig wells or build a water tower.', sewage: 'Build a sewage plant.',
  jobs: 'Build farms, shops, offices or factories.', wages: 'Offices and factories pay more than farms and shops.',
  health: 'Build a clinic or hospital, or raise healthcare funding.', education: 'Build a school, or raise school funding.',
  fire: 'Build a fire station.', leisure: 'Put parks near homes.', crime: 'Build a police station, or raise police funding.',
  shopping: 'Build more shops.', food: 'Build farms.', homeTax: 'Lower the home tax in Budget.', bizTax: 'Lower business taxes in Budget.',
  pollution: 'Keep factories and coal plants away from homes.', disease: 'Clinics, clean water and sewage treatment help.',
  growth: 'Build homes and jobs so settlers keep coming.', camp: 'Build homes for the people in the camp.',
  debt: 'Raise taxes, trim service funding or take fewer loans.', traffic: 'Lay roads at night, or away from busy streets.',
  noise: 'Lay roads by day when they are near homes.', rep: 'Your past choices. It changes slowly.', image: 'Fewer saloons and clubs.',
  viceSchool: 'Move saloons and clubs away from schools.', clash: 'Bulldoze or move one of the pair. Inspect a building to see who it bothers.', iron: 'Your hard-line choices.', mod: 'A recent decision or event.',
};
const factorShort = f => FACTOR_SHORT[f.key] || f.label.toLowerCase();
function approvalWhy() {
  const fs = S.factors || [];
  return { down: fs.filter(f => f.overall <= -0.3).sort((a, b) => a.overall - b.overall), up: fs.filter(f => f.overall >= 0.3).sort((a, b) => b.overall - a.overall) };
}
// ---- what citizens think ----
const THOUGHTS = {
  jobs: ['Got steady work at last. Feels good to be useful.', 'Three months without work. I don\'t know how we\'ll pay rent.'],
  wages: ['Pay\'s decent here. We even put a little aside.', 'Wages barely cover bread these days.'],
  homeTax: ['Taxes are fair enough, I suppose.', 'Half my pay goes to the city. For what?'],
  bizTax: ['The tax office leaves my shop alone. Good.', 'The business tax is strangling my shop.'],
  health: ['The clinic patched up my boy in an hour.', 'No doctor nearby. If someone gets sick, we just pray.'],
  education: ['My little one reads better than I do now!', 'No school for the children. What future do they have?'],
  fire: ['Good to know the fire wagon is close.', 'If my house catches fire, nobody will come.'],
  leisure: ['Sunday picnics in the park are the best part of my week.', 'There\'s nowhere to sit and rest in this whole town.'],
  crime: ['I leave my door unlocked at night. Imagine that.', 'Somebody broke into the shop again. I\'m scared to walk home.'],
  shopping: ['The store has everything I need.', 'I walk an hour just to buy nails.'],
  food: ['Fresh bread from local wheat. Can\'t beat it.', 'Food costs a fortune. We skip supper twice a week.'],
  pollution: ['Smell that air. Clean as the day we arrived.', 'That smoke gets into everything. My chest hurts.'],
  disease: ['Everyone on our street is healthy, touch wood.', 'Half the street is coughing. Is it the water?'],
  growth: ['New faces every week. This town is going places!', 'Feels like this place is going nowhere.'],
  power: ['Electric light in every room. Like magic.', 'Reading by candlelight again. The power\'s out.'],
  water: ['Clean water from the tap. Never take it for granted.', 'The tap ran dry this morning. Again.'],
  sewage: ['The streets are clean. Someone\'s doing their job.', 'The ditches stink. The kids keep getting sick.'],
  camp: ['', 'Families are sleeping in tents by the road. It breaks my heart.'],
  debt: ['', 'They say the city is broke. Will they close the clinic?'],
  rep: ['Our mayor is honest. That\'s a rare thing.', 'I don\'t trust the mayor as far as I could throw them.'],
  nightlife: ['A drink at the saloon after work. That\'s living.', 'Those clubs keep the whole street awake.'],
  image: ['Proud to tell people where I\'m from.', 'Men in velvet waistcoats on every corner. This town\'s going rotten.'],
  viceSchool: ['', 'There\'s a saloon right by the school. Who allowed that?'],
  clash: ['', 'Who decided to build that thing right next to our homes?'],
  lantern: ['The Lantern sermons give me such peace. The mayor is truly blessed.', 'Now the Lantern people preach against the mayor. It frightens me.'],
  iron: ['', 'Militia on every corner. We whisper now, even at home.'],
};
const LANTERN_THOUGHTS = ['The light is coming. Can you not feel it?', 'Brother Elias says the old dark is ending.', 'We are all so happy now. So very happy.', 'Have you drunk from the blessed water? You should.', 'The mayor opened the door. The Lantern will remember.'];
function citizenThought(a) {
  if (a.robe) return pick(LANTERN_THOUGHTS);
  const mood = G.fap[a.faction], happy = mood >= 50;
  const F = S.factors.filter(x => x.by && (happy ? x.by[a.faction] > 0.3 : x.by[a.faction] < -0.3)).sort((p, q) => happy ? q.by[a.faction] - p.by[a.faction] : p.by[a.faction] - q.by[a.faction]).slice(0, 3);
  for (const x of F.sort(() => Math.random() - 0.5)) {
    if (x.key === 'mod' && /Honeymoon|bounce|Rally|Victory|You listened|Ignored/.test(x.label)) continue;
    if (x.key === 'mod') return happy ? `"${x.label}"? Best thing the mayor has done in ages.` : `"${x.label}"... I won't forget that at the ballot box.`;
    const t = THOUGHTS[x.key]; if (t && t[happy ? 0 : 1]) return t[happy ? 0 : 1];
  }
  if (a.spr.look.age === 'kid') return pick(['When I grow up I want to build a city too!', 'Have you seen the big ducks on the lake?', 'Mum says I can stay out till the lamps come on.']);
  return happy ? pick(['Can\'t complain. Life here is good.', 'We made the right choice coming here.']) : pick(['Some days I wish we\'d never left home.', 'Things have to change around here.']);
}
function citizenJob(a) {
  const L = a.spr.look, has = t => G.buildings.some(b => b.type === t && b.active);
  if (a.robe) return 'Lantern faithful';
  if (L.age === 'kid') return has('school') ? 'Schoolchild' : 'Too young to work';
  if (L.age === 'old') return pick(['Retired', 'Retired farmer', 'Retired seamstress', 'Grandparent']);
  if (Math.random() < (S.unemp || 0)) return 'Out of work';
  const pool = {
    workers: [['farm', 'Farmhand'], ['factory', 'Factory hand'], ['shop', 'Shop assistant'], ['coal', 'Coal stoker'], ['sewage', 'Sewer crew'], ['bar', 'Barkeep'], [null, 'Builder'], [null, 'Carter']],
    families: [['school', 'Teacher'], ['clinic', 'Nurse'], ['hospital', 'Doctor'], [null, 'Baker'], [null, 'Seamstress'], [null, 'Stay-at-home parent']],
    business: [['shop', 'Shopkeeper'], ['office', 'Clerk'], ['factory', 'Mill owner'], [null, 'Merchant'], [null, 'Landlord']],
    greens: [['park', 'Park keeper'], ['university', 'Student'], [null, 'Botanist'], [null, 'Painter'], [null, 'Beekeeper']],
  }[a.faction].filter(([t]) => !t || has(t));
  return pick(pool)[1];
}
const VOICE_FACES = {};
function voiceFace(name) {
  if (/conscience/i.test(name)) return '';
  if (!VOICE_FACES[name]) {
    const opts = { age: /elder|old settler|grand/i.test(name) ? 'old' : 'adult' };
    if (/mother|widow|Mrs|woman|ladies/i.test(name)) opts.fem = true;
    if (/Morrow|Lamplighter/i.test(name)) Object.assign(opts, { outfit: 'robe', style: 'hood', top: '#e8e4d8', beard: true, fem: false });
    if (/General|militia|captain|Sheriff|Police|soldier/i.test(name)) Object.assign(opts, { outfit: 'uniform', style: 'kepi', accent: '#2e4a7a', fem: false });
    if (/Don |Syndicate/i.test(name)) Object.assign(opts, { outfit: 'vest', accent: '#6a2040', fem: false, style: 'short' });
    VOICE_FACES[name] = personPortrait(makeLook(strHash(name), opts));
  }
  return `<img class="vface" src="${VOICE_FACES[name]}" alt="">`;
}
const UI = {
  tool: 'select', buildType: null, cat: 'roads', speed: 1, hover: null, hoverB: null, selected: null,
  drag: null, rot: null, queue: [], modalOpen: false, tab: 'requests', panelOpen: true, sound: true, lastHud: 0,

  init() {
    this.panelOpen = window.innerWidth > 900;
    $('#side').classList.toggle('closed', !this.panelOpen);
    this.buildDock();
    document.querySelectorAll('#speed button').forEach(b => b.onclick = () => this.setSpeed(+b.dataset.s));
    document.querySelectorAll('#tabs button').forEach(b => b.onclick = () => { this.tab = b.dataset.t; this.renderPanel(); });
    $('#newGame').onclick = () => this.confirmAbandon();
    $('#panelToggle').onclick = () => { this.panelOpen = !this.panelOpen; $('#side').classList.toggle('closed', !this.panelOpen); };
    const openApproval = () => { this.tab = 'approval'; this.panelOpen = true; $('#side').classList.remove('closed'); this.renderPanel(); };
    $('#apChip').onclick = openApproval;
    $('#apChip').onkeydown = e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); openApproval(); } };
    $('#zoomIn').onclick = () => setZoom(R.zoom + 1);
    $('#zoomOut').onclick = () => setZoom(R.zoom - 1);
    $('#soundBtn').onclick = () => { this.sound = !this.sound; $('#soundBtn').classList.toggle('off', !this.sound); };
    $('#helpBtn').onclick = () => this.showHelp();
    $('#ovBtn').onclick = () => this.cycleOverlay();
    $('#rotBtn').onclick = () => { this.rot = this.rot == null ? 0 : this.rot === 3 ? null : this.rot + 1; this.syncRot(); };
    this.bindInput();
    const hudRO = new ResizeObserver(() => document.documentElement.style.setProperty('--hudH', $('#hud').offsetHeight + 'px'));
    hudRO.observe($('#hud'));
    const dockRO = new ResizeObserver(() => document.documentElement.style.setProperty('--dockH', $('#dock').offsetHeight + 'px'));
    dockRO.observe($('#dock'));
  },
  setSpeed(s) {
    this.speed = s;
    document.querySelectorAll('#speed button').forEach(b => b.classList.toggle('on', +b.dataset.s === s));
  },
  // ---- dock ----
  buildDock() {
    $('#cats').innerHTML = CATS.map(c => `<button data-c="${c.id}" class="${c.id === this.cat ? 'on' : ''}">${iconImg(c.icon)}<span>${c.name}</span></button>`).join('')
      + `<span class="sep"></span><button data-tool="select" class="tool on" title="Select (Esc)">${iconImg('people')}<span>Inspect</span></button><button data-tool="bulldoze" class="tool" title="Bulldoze (B)">${iconImg('warn')}<span>Bulldoze</span></button>`;
    document.querySelectorAll('#cats [data-c]').forEach(b => b.onclick = () => { this.cat = b.dataset.c; this.renderItems(); document.querySelectorAll('#cats [data-c]').forEach(x => x.classList.toggle('on', x === b)); });
    document.querySelectorAll('#cats [data-tool]').forEach(b => b.onclick = () => this.setTool(b.dataset.tool));
    this.renderItems();
  },
  renderItems() {
    const need = k => (BUILD[k].unlock && BUILD[k].unlock.pop) || 0;
    const types = Object.keys(BUILD).filter(k => BUILD[k].cat === this.cat).sort((a, b) => need(a) - need(b));
    $('#items').innerHTML = types.map(t => {
      const d = BUILD[t], u = unlocked(t);
      return `<button class="item ${u.ok ? '' : 'locked'} ${this.buildType === t && this.tool === 'build' ? 'on' : ''}" data-t="${t}">
        <img src="${thumb(t)}" alt=""><span class="nm">${d.name}</span><span class="cost">${u.ok ? fmtMoney(d.cost) : d.unlock && d.unlock.pop && G.peakPop < d.unlock.pop ? `${d.unlock.pop} citizens` : 'Locked'}</span></button>`;
    }).join('');
    document.querySelectorAll('#items .item').forEach(b => {
      const t = b.dataset.t, d = BUILD[t];
      b.onclick = () => { if (!unlocked(t).ok) { notify(unlocked(t).why, 'bad'); return; } this.setTool('build', t); };
      b.onmouseenter = e => this.showTip(e, this.itemTip(t));
      b.onmouseleave = () => this.hideTip();
    });
  },
  itemTip(t) {
    const d = BUILD[t], u = unlocked(t), bits = [];
    if (d.cap) bits.push(`Houses ${d.cap}`);
    if (d.jobs) bits.push(`${d.jobs} jobs`);
    if (d.power < 0) bits.push(`Power +${-d.power}`);
    if (d.water) bits.push(`Water +${d.water}`);
    if (d.sewage) bits.push(`Sewage +${d.sewage}`);
    if (d.radius) bits.push(`Reach ${d.radius} tiles`);
    if (d.food) bits.push(`Food +${d.food}`);
    if (d.tourism) bits.push('Brings visitors');
    if (d.wealth) bits.push(`Pays ${d.wealth}× home tax`);
    if (d.upkeep) bits.push(`Upkeep ${fmtMoney(d.upkeep * ECON_K)}/mo`);
    if (d.days) bits.push(`Builds in ${fmtDur(buildSec(t))}`);
    if (d.zone) bits.push(`Keep ${d.zone.r} tiles from ${d.zone.near.map(t => BUILD[t].name.toLowerCase() + 's').join(', ')}`);
    const bad = clashSummary(t); if (bad) bits.push(`<span class="bad">${bad}</span>`);
    return `<b>${d.name}</b> · ${fmtMoney(d.cost)}<br>${d.desc}<div class="tipstats">${bits.join(' · ')}</div>${u.ok ? '' : `<div class="bad">${u.why}</div>`}`;
  },
  setTool(tool, type) {
    this.tool = tool; this.buildType = type || null; this.drag = null;
    if (tool !== 'build') this.rot = null;
    this.syncRot();
    document.querySelectorAll('#cats [data-tool]').forEach(b => b.classList.toggle('on', b.dataset.tool === tool));
    this.renderItems();
    if (tool !== 'select') this.select(null);
    R.cv.style.cursor = tool === 'select' ? 'default' : 'crosshair';
  },
  // the facing button only shows while placing something that can turn
  syncRot() {
    const el = $('#rotBtn'); if (!el) return;
    el.hidden = !(this.tool === 'build' && ROTATES.has(this.buildType));
    el.querySelector('span').textContent = this.rot == null ? 'Faces: auto' : `Faces: ${FACE_ARROW[this.rot]} ${FACE_WORD[this.rot]}`;
  },
  turnBy(dir) {
    if (this.tool === 'build' && ROTATES.has(this.buildType)) {
      const base = this.rot != null ? this.rot : (this.placeTarget() || { face: 0 }).face;
      this.rot = ((base + dir) % 4 + 4) % 4; this.syncRot(); return;
    }
    const b = this.selected;
    if (this.tool === 'select' && b && ROTATES.has(b.type)) {
      const r = turnBuilding(b, dir);
      if (!r.ok) notify(r.reason, 'bad'); else { recompute(); this.renderInspect(); }
    }
  },
  cycleOverlay() {
    const opts = [null, 'roads', 'pollution', ...SERVICES];
    R.overlay = opts[(opts.indexOf(R.overlay) + 1) % opts.length];
    const names = { roads: 'Road links', pollution: 'Pollution' };
    $('#ovBtn span').textContent = R.overlay ? (names[R.overlay] || SERVICE_NAMES[R.overlay]) : 'Map view';
  },
  autoOverlay() {
    if (this.tool === 'build') {
      const d = BUILD[this.buildType];
      if (this.buildType === 'road') return 'roads';
      if (d.service) return d.service;
      if (d.pollution) return 'pollution';
    }
    return null;
  },
  // ---- tooltip ----
  showTip(e, html) { const t = $('#tip'); t.innerHTML = html; t.classList.add('show'); this.moveTip(e.clientX, e.clientY); },
  moveTip(x, y) { const t = $('#tip'); const w = t.offsetWidth, h = t.offsetHeight; t.style.left = clamp(x + 14, 4, window.innerWidth - w - 4) + 'px'; t.style.top = clamp(y - h - 12, 4, window.innerHeight - h - 4) + 'px'; },
  hideTip() { $('#tip').classList.remove('show'); },

  // ---- HUD ----
  hud() {
    if (!G) return;
    const s = S;
    $('#cityName').textContent = G.cityName;
    $('#date').textContent = dateText();
    $('#dayBar').style.width = (monthFrac() * 100) + '%';
    Tut.tick();
    const ck = $('#clock'); ck.textContent = clockText(); ck.classList.toggle('night', isNightHour(hourNow()));
    const nB = builderCount(), busy = Math.min(nB, sitesWorking()), queued = G.buildings.filter(b => b.waiting && b.prog < 1).length;
    $('#bld').textContent = `${busy} / ${nB}`;
    $('#bldSub').textContent = queued ? `${queued} waiting` : busy ? 'at work' : 'idle';
    $('#bldChip').classList.toggle('full', busy >= nB && queued > 0);
    const bp = $('#bProg'); if (bp && this.selected) bp.textContent = this.buildState(this.selected);
    const tt = document.querySelector('#tabs [data-t="requests"]'); if (tt) tt.classList.toggle('dot', (this.boardNew || 0) > 0 && this.tab !== 'requests');
    const tl = document.querySelector('#tabs [data-t="laws"]'); if (tl) tl.classList.toggle('dot', !!this.lawDot && this.tab !== 'laws');
    $('#money').textContent = fmtMoney(G.money);
    $('#money').classList.toggle('neg', G.money < 0);
    const net = $('#net'); net.textContent = fmtSigned(s.net, true) + '/mo'; net.className = s.net >= 0 ? 'good' : 'bad';
    $('#pop').textContent = s.pop.toLocaleString('en-US');
    $('#popSub').innerHTML = `<span class="nb">${s.housingCap} homes ·</span> <span class="nb">${Math.round(s.unemp * 100)}% jobless</span>`;
    const ap = Math.round(G.approval);
    $('#apv').textContent = ap + '%';
    $('#apFill').style.width = ap + '%';
    $('#apFill').className = ap >= G.need ? 'good' : 'bad';
    $('#apNeed').style.left = G.need + '%';
    const tr = s.target - G.approval;
    const why = approvalWhy(), dir = tr > 1.5 ? 1 : tr < -1.5 ? -1 : 0, lead = dir < 0 ? why.down[0] : dir > 0 ? why.up[0] : null;
    $('#apTrend').textContent = (dir > 0 ? '▲ rising' : dir < 0 ? '▼ falling' : '● steady') + (lead ? ` · ${factorShort(lead)}` : '');
    $('#apTrend').className = dir > 0 ? 'good' : dir < 0 ? 'bad' : '';
    $('#apChip').title = `Heading toward ${Math.round(s.target)}%.` + (why.down.length ? ` Holding you back: ${why.down.slice(0, 3).map(f => `${f.label} ${fmtSigned(f.overall)}`).join(', ')}.` : '') + (why.up.length ? ` Helping: ${why.up.slice(0, 3).map(f => `${f.label} ${fmtSigned(f.overall)}`).join(', ')}.` : '') + ' Click for details.';
    // say why once when approval starts to slide (at most every few months)
    if (dir < 0 && this.lastDir >= 0 && lead && G.month - (this.warnedAt ?? -99) >= 3) {
      this.warnedAt = G.month;
      notify(`Approval is slipping. The biggest worry is ${lead.label.toLowerCase()}${lead.info ? ` (${lead.info})` : ''}.`, 'bad');
    }
    this.lastDir = dir;
    const D = G.dark, forced = ruledByForce(), line = forced ? revoltLine() : G.need;
    $('#apFill').className = ap >= line ? 'good' : 'bad';
    $('#apNeed').style.left = line + '%';
    if (D.seceded) $('#elect').innerHTML = `<b>${D.siege > 0 ? `Siege: ${D.siege} mo` : 'Free City'}</b> · revolt below <b>${line}%</b>`;
    else if (D.suspended) $('#elect').innerHTML = `<b>Elections suspended</b> · revolt below <b>${line}%</b>`;
    else $('#elect').innerHTML = `<span class="nb"><b>${G.monthsLeft} mo</b> to go ·</span> <span class="nb">need <b>${G.need}%</b></span>`;
    const dc = $('#darkChip'), C = D.cult;
    const showDark = D.suspicion >= 10 || D.authority >= 20 || forced || cultLive() || D.underworld >= 15;
    dc.hidden = !showDark;
    if (showDark) {
      const sub = [];
      if (D.unrest) sub.push(`<span class="bad">Unrest ${D.unrest}/6</span>`);
      if (cultLive()) sub.push(`Lantern ${Math.round(C.influence)}%`);
      if (D.underworld >= 15) sub.push(`Syndicate ${Math.round(D.underworld)}%`);
      if (!sub.length) sub.push(`Authority ${Math.round(D.authority)}`);
      $('#darkVal').textContent = D.seceded ? (D.siege > 0 ? 'At war' : 'Independent') : Math.round(D.suspicion) + '%';
      $('#darkFill').style.width = (D.seceded ? 100 : D.suspicion) + '%';
      $('#darkFill').className = D.suspicion >= 80 || D.seceded ? 'bad' : D.suspicion >= 50 ? 'warn' : '';
      $('#darkSub').innerHTML = sub.join(' · ');
    }
    $('#term').textContent = `Term ${G.term}`;
    const badge = $('#reqBadge'); badge.textContent = G.petitions.length; badge.style.display = G.petitions.length ? '' : 'none';
    if (this.selected) this.renderInspect();
    else if (this.selCit && !R.agents.includes(this.selCit)) { this.selCit = null; $('#inspect').classList.remove('show'); }
  },
  monthly() { this.renderPanel(); this.renderItems(); this.hud(); if (this.selCit) this.renderCitizen(false); if (this.selFolk) this.renderFolk(); },

  // ---- side panels ----
  renderPanel() {
    document.querySelectorAll('#tabs button').forEach(b => b.classList.toggle('on', b.dataset.t === this.tab));
    const p = $('#panel');
    p.innerHTML = this['panel_' + this.tab]();
    if (this.tab === 'budget') this.bindBudget();
    if (this.tab === 'city') this.drawCharts();
    if (this.tab === 'laws') { G.lawSeen = openLaws().length; this.lawDot = false; p.querySelectorAll('[data-law]').forEach(el => el.onclick = () => this.openLaw(el.dataset.law)); }
    if (this.tab === 'record') { this.bindDark(); const ab = $('#abandon'); if (ab) ab.onclick = () => this.confirmAbandon(); }
    this.bindFolk(p);
    p.querySelectorAll('[data-goto]').forEach(el => el.onclick = () => { const b = BMAP.get(+el.dataset.goto); if (b) { centerOn(b.x + b.w / 2, b.y + b.h / 2); this.select(b); } });
  },
  panel_requests() {
    let h = '';
    const ck = this.checklist();
    if (ck) h += `<section class="card"><h3>Founding checklist</h3><ul class="check">${ck.map(c => `<li class="${c.done ? 'done' : ''}"><span class="box">${c.done ? '✓' : ''}</span>${c.t}</li>`).join('')}</ul></section>`;
    if (!G.petitions.length) h += `<p class="muted">No petitions right now.</p>`;
    for (const p of G.petitions) {
      const def = PETITIONS.find(d => d.key === p.key), left = p.deadline - nowM(), tot = def.months * PET_PACE;
      const f = p.folk && folkById(p.folk);
      const face = f ? `<button class="pface" data-folk="${f.id}" title="Open ${esc(f.name)}'s card">${folkFace(f, '')}</button>` : `<span class="pface"><img src="${personPortrait(makeLook(strHash(p.name), { age: 'adult' }))}" alt=""></span>`;
      h += `<section class="card pet" data-goto="${p.anchor}" title="Click to see where ${esc(p.name.split(' ')[0])} lives">
        <div class="pethead">${face}<div><b>${esc(p.name)}</b><span class="muted"> asks:</span>
          ${f ? `<div class="muted small">${f.years} · ${esc(f.job)} · ${f.traits.map(t => TRAITS[t].name).join(', ')}</div>` : ''}
          <div class="task">${iconImg(def.icon)} ${def.task}</div></div></div>
        <q>${def.text}</q>
        <div class="due"><div class="bar"><i style="width:${clamp(left / tot, 0, 1) * 100}%" class="${left <= tot * 0.25 ? 'bad' : ''}"></i></div><span>${fmtDur(Math.max(0, left) * SEC_PER_MONTH)} left</span></div></section>`;
    }
    h += `<section class="card board"><h3>${iconImg('people')} Notice board</h3><div id="board">${this.boardHTML()}</div></section>`;
    this.boardNew = 0;
    return h;
  },
  boardHTML() {
    if (!G.board || !G.board.length) return `<p class="muted small">Nothing pinned up yet. Once settlers move in, they'll have plenty to say.</p>`;
    return G.board.slice(0, 14).map(p => {
      const f = folkById(p.who); if (!f) return '';
      return `<div class="post ${p.mood < 0 ? 'neg' : p.mood > 0 ? 'pos' : ''}"><button class="pface" data-folk="${f.id}" title="Open ${esc(f.name)}'s card">${folkFace(f, '')}</button>
        <div><div class="ph"><b>${esc(f.name)}</b><span>${esc(p.when)}</span></div><p>${esc(p.text)}</p><span class="nods">${p.nods ? `${p.nods} nod${p.nods === 1 ? '' : 's'}` : 'no nods yet'}</span></div></div>`;
    }).join('');
  },
  refreshBoard() {
    const el = $('#board'); if (!el || this.tab !== 'requests') return;
    el.innerHTML = this.boardHTML(); this.bindFolk(el); this.boardNew = 0;
  },
  bindFolk(root) {
    root.querySelectorAll('[data-folk]').forEach(el => el.onclick = e => { e.stopPropagation(); const f = folkById(+el.dataset.folk); if (f) this.selectFolk(f); });
  },
  panel_folk() {
    ensureFolk();
    const here = folkHere(), gone = G.folk.filter(f => !f.here);
    let h = `<section class="card"><h3>Townsfolk</h3><p class="muted small">The regulars of ${esc(G.cityName)}. They make requests, post on the notice board and remember whether you keep your word.</p>`;
    if (!here.length) h += `<p class="muted">Nobody has settled yet. Build cottages and the first regulars will move in.</p>`;
    for (const f of here) {
      const tr = folkTrust(f);
      h += `<button class="frow" data-folk="${f.id}">${folkFace(f, '')}<span class="fi"><b>${esc(f.name)}</b><span class="muted small">${f.years} · ${esc(f.job)}</span>
        <span class="tchips">${f.traits.map(t => `<i title="${TRAITS[t].desc}">${TRAITS[t].name}</i>`).join('')}</span></span>
        <span class="ftrust" title="Trust in you: ${tr}%"><em class="${tr >= 50 ? 'good' : 'bad'}" style="height:${tr}%"></em></span></button>`;
    }
    h += `</section>`;
    if (gone.length) h += `<section class="card"><h3>Moved on</h3>${gone.slice(-8).reverse().map(f => `<button class="frow gone" data-folk="${f.id}">${folkFace(f, '')}<span class="fi"><b>${esc(f.name)}</b><span class="muted small">${f.gone === 'died' ? 'Passed away' : 'Moved away'}</span></span></button>`).join('')}</section>`;
    return h;
  },
  selectFolk(f, agent) {
    this.selected = null; this.selCit = null; this.selFolk = f; sfx('note');
    this.renderFolk(); $('#inspect').classList.add('show');
  },
  renderFolk() {
    const f = this.selFolk, el = $('#inspect'); if (!f) return;
    const fac = FACTIONS.find(x => x.id === f.faction), tr = folkTrust(f), partner = f.partner && folkById(f.partner);
    const walker = R.agents.find(a => a.folk === f.id);
    const fam = [partner ? `Married to ${esc(partner.name)}${partner.here ? '' : partner.gone === 'died' ? ' (late)' : ''}` : 'Single', f.kids ? `${f.kids} child${f.kids > 1 ? 'ren' : ''}` : ''].filter(Boolean).join(' · ');
    el.innerHTML = `<div class="ihead cit">${folkFace(f)}<div><b>${esc(f.name)}</b><div class="muted small">${f.years} years old · ${esc(f.job)}</div>
        <div class="small">${f.here ? `Sides with the ${fac.name}` : f.gone === 'died' ? 'Passed away' : 'Moved away'}</div></div><button class="x" id="inspX" aria-label="Close">×</button></div>
      <div class="tchips big">${f.traits.map(t => `<i title="${TRAITS[t].desc}">${TRAITS[t].name}</i>`).join('')}</div>
      <p class="muted small">${f.traits.map(t => TRAITS[t].desc).join(' ')}</p>
      <q class="thought">${esc(f.story)}</q>
      ${f.here ? `<div class="row"><span>Trust in you</span><b class="${tr >= 50 ? 'good' : 'bad'}">${tr}%</b></div><div class="moodbar"><i class="${tr >= 50 ? 'good' : 'bad'}" style="width:${tr}%"></i></div>` : ''}
      <div class="row"><span>Promises to them</span><b>${f.kept + f.broken ? `kept ${f.kept} of ${f.kept + f.broken}` : 'none yet'}</b></div>
      <div class="row"><span>Family</span><b>${fam}</b></div>
      <ul class="life">${f.life.slice(0, 3).map(l => `<li>${esc(l)}</li>`).join('')}</ul>
      ${f.here ? `<div class="btnrow"><button class="btn" id="fHome">Show home</button>${walker ? `<button class="btn" id="fWalk">Out walking: find</button>` : ''}</div>` : ''}`;
    $('#inspX').onclick = () => { this.selFolk = null; el.classList.remove('show'); };
    const hb = $('#fHome'); if (hb) hb.onclick = () => { const b = BMAP.get(f.home); if (b) centerOn(b.x + b.w / 2, b.y + b.h / 2); };
    const wb = $('#fWalk'); if (wb) wb.onclick = () => { const a = R.agents.find(x => x.folk === f.id); if (a) centerOn(a.x / T, a.y / T); };
  },
  checklist() {
    if (G.month > 14 && S.pop > 40) return null;
    const has = t => G.buildings.some(b => b.type === t && b.prog >= 1);
    const roads = world.road.reduce((a, v) => a + v, 0);
    const list = [
      { t: 'Lay a road off the station road', done: roads > (world.rail ? 37 : 38) },
      { t: 'Build 3 cottages beside a road', done: G.buildings.filter(b => b.type === 'house').length >= 3 },
      { t: 'Dig a water well', done: S.waterSup > 0 },
      { t: 'Put up a wind turbine for power', done: S.powerSup > 0 },
      { t: 'Start a farm and a general store', done: has('farm') && has('shop') },
      { t: 'Reach 40 citizens', done: S.pop >= 40 },
    ];
    return list.every(c => c.done) ? null : list;
  },
  panel_approval() {
    const ap = Math.round(G.approval), tg = Math.round(S.target);
    const max = Math.max(6, ...S.factors.map(f => Math.abs(f.overall)));
    const fac = FACTIONS.map(f => {
      const v = Math.round(G.fap[f.id]), t = Math.round(S.ftarget[f.id]), d = t - v;
      return `<div class="fac2"><div class="fh">${iconImg(f.icon)}<b>${f.name}</b><small>${Math.round(S.shares[f.id] * 100)}% of voters</small><span class="fv ${v >= G.need ? 'good' : 'bad'}">${v}%</span></div>
        <div class="fbar"><i class="${v >= G.need ? 'good' : 'bad'}" style="width:${v}%"></i><em style="left:${G.need}%"></em></div>
        <small class="muted">Cares about ${f.cares} · ${d > 1 ? `▲ heading to ${t}%` : d < -1 ? `▼ heading to ${t}%` : 'steady'}</small></div>`;
    }).join('');
    const why = approvalWhy(), d = tg - ap;
    const row = f => `<li><span class="wl">${esc(f.label)}${f.info ? `<small>${esc(f.info)}</small>` : ''}${FACTOR_FIX[f.key] && f.overall < 0 ? `<small class="fix">${esc(FACTOR_FIX[f.key])}</small>` : ''}</span><b class="${f.overall >= 0 ? 'good' : 'bad'}">${fmtSigned(f.overall)}</b></li>`;
    const whyCard = `<section class="card why"><h3>${d < -1 ? 'Why you are slipping' : d > 1 ? 'Why you are gaining' : 'Why it is steady'}</h3>
      <p class="small muted">Approval drifts toward ${tg}%: 50% plus everything below.</p>
      ${why.down.length ? `<h4>Holding you back</h4><ul class="whyl">${why.down.slice(0, 4).map(row).join('')}</ul>` : ''}
      ${why.up.length ? `<h4>Helping you</h4><ul class="whyl">${why.up.slice(0, 3).map(row).join('')}</ul>` : ''}</section>`;
    return `<section class="card"><div class="bigrow"><div><div class="big ${ap >= G.need ? 'good' : 'bad'}">${ap}%</div><div class="muted">favour you today</div></div>
      <div class="r"><div class="mid">${tg}%</div><div class="muted">heading toward</div></div><div class="r"><div class="mid">${G.need}%</div><div class="muted">needed to win</div></div></div>
</section>${whyCard}
      <section class="card"><h3>Who supports you</h3>${fac}</section>
      <section class="card"><h3>What citizens think</h3><div class="factors">${S.factors.map(f => `<div class="fac" title="${FACTIONS.map(fa => `${fa.name} ${fmtSigned(f.by[fa.id])}`).join(' · ')}"><span class="fl">${esc(f.label)}<small>${esc(f.info || '')}</small></span><span class="fb"><i class="${f.overall >= 0 ? 'pos' : 'neg'}" style="width:${Math.min(50, Math.abs(f.overall) / max * 50)}%"></i></span><span class="fv ${f.overall >= 0 ? 'good' : 'bad'}">${fmtSigned(f.overall)}</span></div>`).join('')}</div>
</section>`;
  },
  panel_budget() {
    const sl = (grp, k, label, min, max, step, unit) => `<label class="sl"><span>${label}</span><input type="range" min="${min}" max="${max}" step="${step}" value="${G[grp][k]}" data-g="${grp}" data-k="${k}"><b id="v_${grp}_${k}">${G[grp][k]}${unit}</b></label>`;
    return `<section class="card"><h3>Tax rates</h3>
      ${sl('taxes', 'res', 'Homes', 0, 20, 1, '%')}${sl('taxes', 'com', 'Shops & offices', 0, 20, 1, '%')}${sl('taxes', 'ind', 'Farms & industry', 0, 20, 1, '%')}
</section>
      <section class="card"><h3>Service funding</h3>
      ${sl('funding', 'health', 'Healthcare', 50, 150, 10, '%')}${sl('funding', 'education', 'Schools', 50, 150, 10, '%')}${sl('funding', 'safety', 'Police & fire', 50, 150, 10, '%')}${sl('funding', 'leisure', 'Parks', 50, 150, 10, '%')}
</section>
      <section class="card" id="ledger">${this.ledgerHTML()}</section>
      <section class="card"><h3>Bank</h3>${G.loans.length ? G.loans.map(l => `<div class="row"><span>Loan ${fmtMoney(l.amt)}</span><span>${fmtMoney(l.pay)}/mo · ${l.left} mo</span></div>`).join('') : '<p class="muted small">No loans.</p>'}
      <button class="btn" id="loanBtn">Borrow ${fmtMoney(10000 + 5000 * (G.term - 1))}</button><p class="muted small">Repaid with 10% interest over 24 months.</p></section>`;
  },
  ledgerHTML() {
    const row = (l, v, neg) => `<div class="row"><span>${l}</span><span class="${neg ? 'bad' : 'good'}">${neg ? '−' : '+'}${fmtMoney(v)}</span></div>`;
    return `<h3>This month (projected)</h3>${S.income.map(r => row(r[0], r[1])).join('')}${S.expense.filter(r => r[1] > 0.5).map(r => row(r[0], r[1], true)).join('')}
      <div class="row total"><span>Net</span><span class="${S.net >= 0 ? 'good' : 'bad'}">${fmtSigned(S.net, true)}</span></div>`;
  },
  bindBudget() {
    document.querySelectorAll('#panel input[type=range]').forEach(inp => {
      inp.oninput = () => {
        const g = inp.dataset.g, k = inp.dataset.k; G[g][k] = +inp.value;
        $(`#v_${g}_${k}`).textContent = inp.value + '%';
        recompute(); $('#ledger').innerHTML = this.ledgerHTML(); this.hud();
      };
    });
    $('#loanBtn').onclick = () => { takeLoan(); recompute(); this.renderPanel(); this.hud(); };
  },
  panel_city() {
    const s = S, bar = (v, bad) => `<div class="bar"><i class="${bad ? 'bad' : ''}" style="width:${clamp(v, 0, 1) * 100}%"></i></div>`;
    const ratio = (l, a, b, tip) => `<div class="stat"><span>${l}</span><span>${Math.round(a).toLocaleString('en-US')} / ${Math.round(b).toLocaleString('en-US')}</span>${bar(b > 0 ? a / b : 1, b > 0 && a < b)}${tip ? `<small class="muted">${tip}</small>` : ''}</div>`;
    return `<section class="card"><h3>Trends</h3><div class="charts"><div><small>Population</small><canvas id="chPop" width="260" height="56"></canvas></div><div><small>Approval vs. target</small><canvas id="chAp" width="260" height="56"></canvas></div><div><small>Treasury</small><canvas id="chMoney" width="260" height="56"></canvas></div></div></section>
      <section class="card"><h3>People</h3>
      <div class="row"><span>Citizens</span><b>${s.pop}</b></div><div class="row"><span>Homes</span><b>${s.housed} / ${s.housingCap}</b></div>
      ${G.camp ? `<div class="row"><span>Living in camps</span><b class="bad">${G.camp}</b></div>` : ''}
      <div class="row"><span>Workers / jobs</span><b>${Math.round(s.workforce)} / ${Math.round(s.jobs)}</b></div>
      <div class="row"><span>Unemployment</span><b class="${s.unemp > 0.08 ? 'bad' : ''}">${Math.round(s.unemp * 100)}%</b></div>
      <div class="row"><span>Average wage</span><b>${fmtMoney(s.wage)}/mo</b></div></section>
      <section class="card"><h3>Supply</h3>
      ${ratio('Power', s.powerSup, s.powerDem)}${ratio('Water', s.waterSup, s.waterDem)}
      ${s.pop > 100 ? ratio('Sewage capacity', s.sewCap + 100, s.pop) : ''}
      ${ratio('Food grown / eaten', s.food, s.foodNeed)}
      ${ratio('Shop capacity / spending', s.shopCap, s.spending)}
      <div class="row"><span>Goods made</span><b>${Math.round(s.goods)}</b></div></section>
      <section class="card"><h3>Services</h3>${SERVICES.map(sv => `<div class="stat"><span>${SERVICE_NAMES[sv]}</span><span>${Math.round(s.score[sv] * 100)}%</span>${bar(s.score[sv], s.score[sv] < 0.5)}</div>`).join('')}
      <div class="row"><span>Crime index</span><b>${Math.round(s.crime * 100)}</b></div><div class="row"><span>Illness</span><b>${(s.illness * 100).toFixed(1)}%</b></div><div class="row"><span>Pollution at homes</span><b>${s.pollution.toFixed(2)}</b></div></section>`;
  },
  drawCharts() {
    const H = G.history;
    const spark = (id, key, col, extra) => {
      const c = $('#' + id); if (!c) return; const x = c.getContext('2d'), W = c.width, Hh = c.height;
      x.clearRect(0, 0, W, Hh);
      if (H.length < 2) { x.fillStyle = '#8a7356'; x.font = '12px sans-serif'; x.fillText('Data appears after the first month', 6, 30); return; }
      const vals = H.map(h => h[key]); let mn = Math.min(...vals, extra ?? Infinity), mx = Math.max(...vals, extra ?? -Infinity);
      if (key === 'ap') { mn = 0; mx = 100; }
      if (mx - mn < 1) mx = mn + 1;
      const px = i => i / (H.length - 1) * (W - 4) + 2, py = v => Hh - 4 - (v - mn) / (mx - mn) * (Hh - 8);
      if (extra !== undefined) { x.strokeStyle = '#c0392b'; x.setLineDash([4, 3]); x.beginPath(); x.moveTo(0, py(extra)); x.lineTo(W, py(extra)); x.stroke(); x.setLineDash([]); }
      x.strokeStyle = col; x.lineWidth = 2; x.beginPath(); vals.forEach((v, i) => i ? x.lineTo(px(i), py(v)) : x.moveTo(px(i), py(v))); x.stroke();
    };
    spark('chPop', 'pop', '#3f7fd1'); spark('chAp', 'ap', '#2e8b57', G.need); spark('chMoney', 'money', '#b8860b', 0);
  },
  panel_laws() {
    const ROMAN = ['', 'I', 'II', 'III', 'IV', 'V'];
    const pop = S.pop || 0, wait = nowM() < G.lawAt;
    const status = pop < LAW_OPEN_POP ? `The council first sits when ${esc(G.cityName)} has ${LAW_OPEN_POP} citizens.`
      : wait ? `The council sits again in <b>${fmtDur((G.lawAt - nowM()) * SEC_PER_MONTH)}</b>.` : '<b>The council is in session.</b> You may sign one law.';
    const book = id => {
      const B = LAW_BOOKS[id], closed = bookClosed(id);
      const rows = LAWS.filter(l => l.book === id).map(l => {
        const st = lawState(l);
        const right = st.s === 'signed' ? '<span class="stamp">Signed</span>' : st.s === 'torn' ? '<span class="stamp torn">Torn up</span>'
          : st.s === 'open' ? `<button class="btn" data-law="${l.id}">Read</button>` : st.s === 'wait' ? `<button class="btn ghost" data-law="${l.id}">Read</button>` : '';
        const sub = st.s === 'torn' ? 'Torn up. Its effects are gone, but people remember it.' : st.s === 'signed' ? esc(l.seen) : st.s === 'open' || st.s === 'wait' ? esc(l.fixes) : esc(st.why);
        return `<li class="law ${st.s}${l.breaking ? ' breaking' : ''}"><span class="tier">${ROMAN[l.tier]}</span><div><b>${esc(l.title)}</b><small>${sub}</small></div>${right}</li>`;
      }).join('');
      return `<section class="card lawbook ${closed ? 'closed' : ''}"><h3>${iconImg(B.icon)} ${esc(B.name)}</h3><p class="muted small motto">${esc(B.motto)}${closed ? ' · <b>closed</b>' : ''}</p><ol class="laws">${rows}</ol></section>`;
    };
    return `<section class="card"><h3>The town charter</h3><p class="small">${status}</p>
      <p class="muted small">Each law fixes a real problem and asks more of the people who live here. Laws cannot be unsigned, and signing the third law of one book closes the other for good.</p></section>
      ${book('industry')}${book('commons')}`;
  },
  openLaw(id) {
    const l = lawById(id); if (!l) return;
    this.enqueue(() => {
      const B = LAW_BOOKS[l.book], st = lawState(l), fx = lawFx(l);
      sfx('note');
      this.card(`<div class="kicker">${iconImg(B.icon, 'ico big')} ${esc(B.name)} · Law ${l.tier} of 5</div><h2>${esc(l.title)}</h2><p>${esc(l.text)}</p>
        <div class="voices">${l.voices.map(v => `<blockquote>${voiceFace(v[0])}<div><span>${esc(v[0])}</span>${esc(v[1])}</div></blockquote>`).join('')}</div>
        <div class="lawwhy"><p class="small"><b>Why sign it:</b> ${esc(l.fixes)}</p><p class="small"><b>What you will see:</b> ${esc(l.seen)}</p></div>
        <div class="choice static">${this.optionHTML(fxTags(fx, l.breaking ? [['A breaking point', 'warn']] : null))}</div>
        ${l.tier === LAW_LOCK_TIER && !bookClosed(l.book) ? `<p class="small bad">Signing this closes ${esc(LAW_BOOKS[l.book === 'industry' ? 'commons' : 'industry'].name)} for good.</p>` : ''}
        <div class="btnrow">${st.s === 'open' ? '<button class="btn primary" id="sign">Sign the law</button>' : `<button class="btn primary" disabled>${esc(st.why || 'Not available')}</button>`}<button class="btn" id="later">Not now</button></div>`, 'decision' + (l.tier >= 4 ? ' darkcard' : ''));
      $('#later').onclick = () => this.close();
      const sg = $('#sign'); if (sg) sg.onclick = () => { if (l.breaking) this.breakingPoint(l); else { signLaw(l.id); this.close(); } };
    });
  },
  // the last law of a book asks the question out loud before you sign it
  breakingPoint(l) {
    this.card(`<div class="kicker">${iconImg('warn', 'ico big')} A breaking point</div><h2>Is this the town you meant to build?</h2>
      <p>${esc(l.breakText)}</p><p class="small muted">${esc(l.title)}: ${esc(l.text)}</p>
      <div class="btnrow"><button class="btn primary" id="tear">Not this. Burn the draft.</button><button class="btn danger" id="sign">Sign it</button></div>`, 'decision darkcard breaking');
    $('#sign').onclick = () => { signLaw(l.id); this.close(); };
    $('#tear').onclick = () => { notify(`You burned the draft of "${l.title}". It can still be signed another day.`, 'info'); this.close(); };
  },
  panel_record() {
    const atk = predictedAttacks();
    const mods = G.modifiers.filter(m => m.label !== 'Honeymoon period' || m.months > 0);
    return this.darkHTML() + `<section class="card"><h3>What your rival will say</h3>${atk.length ? atk.map(a => `<div class="row"><span>"The mayor ${a.line}"</span><b class="bad">−${a.v}</b></div>`).join('') : '<p class="muted small">Your record is clean, for now.</p>'}</section>
      <section class="card"><h3>Active policies & effects</h3>${mods.length ? mods.map(m => `<div class="row"><span>${esc(m.label)}</span><span class="${modApproval(m) >= 0 ? 'good' : 'bad'}">${m.approval ? fmtSigned(modApproval(m)) : ''} <small class="muted">${m.months < 0 ? 'permanent' : m.months + ' mo'}</small></span></div>`).join('') : '<p class="muted small">None yet.</p>'}</section>
      <section class="card">${(G.choices || []).length ? this.recordHTML(moralRecord(), { title: 'Your record so far', all: true }) : '<h3>Your record so far</h3><p class="muted small">No hard choices yet. They are coming.</p>'}</section>
      <section class="card"><h3>Recent news</h3>${G.log.slice(-12).reverse().map(l => `<div class="logl ${l.k}"><small>${MONTHS[l.m % 12]} Y${Math.floor(l.m / 12) + 1}</small> ${esc(l.t)}</div>`).join('') || '<p class="muted small">Quiet so far.</p>'}</section>
      <section class="card"><h3>Start over</h3><p class="muted small">Leave ${esc(G.cityName)} and take an appointment somewhere new. The town stays behind, without you.</p>
        ${(() => { const a = abandonedTowns(); return a.length ? `<p class="muted small">Towns you left: ${a.map(t => `<b>${esc(t.name)}</b> (${t.pop} people)`).join(', ')}</p>` : ''; })()}
        <button class="btn danger" id="abandon">Abandon ${esc(G.cityName)}…</button></section>`;
  },

  darkHTML() {
    const D = G.dark, C = D.cult, bar = (v, cls) => `<div class="bar"><i class="${cls || ''}" style="width:${clamp(v, 0, 100)}%"></i></div>`;
    let h = '';
    const status = D.seceded ? (D.siege > 0 ? `At war with the Republic (${D.siege} months of siege left)` : 'Free City, answerable to nobody') : D.suspended ? 'Emergency rule. Elections are suspended.' : 'Loyal mayor of the Frontier Republic';
    if (D.authority >= 5 || D.suspicion >= 5 || ruledByForce()) {
      h += `<section class="card dark"><h3>${iconImg('crown')} Power</h3><p class="small"><b>${status}</b></p>
        <div class="stat"><span>Authority</span><span>${Math.round(D.authority)}</span>${bar(D.authority)}</div>
        ${D.seceded ? '' : `<div class="stat"><span>Republic suspicion</span><span>${Math.round(D.suspicion)}%</span>${bar(D.suspicion, D.suspicion >= 50 ? 'bad' : '')}<small class="muted">Inspectors come at 50%. At 80% the Republic sends an ultimatum.</small></div>`}
        <div class="row"><span>Your defence</span><b>${Math.round(defense())}</b></div><div class="row"><span>Republic army</span><b>${Math.round(republicStrength())}</b></div>
        <div class="row"><span>Militia barracks</span><b>${countActive('barracks')}</b></div>
        ${ruledByForce() ? `<p class="small ${D.unrest ? 'bad' : 'muted'}">Without elections, the people answer in the streets. Approval under <b>${revoltLine()}%</b> builds unrest (${D.unrest}/6). Each barracks lowers the line.</p>` : '<p class="muted small">Hard-line choices raise Authority. Enough of it opens doors the Republic would rather keep shut.</p>'}</section>`;
    }
    if (cultLive()) {
      const odds = Math.round(raidOdds() * 100);
      h += `<section class="card dark"><h3>${iconImg('lantern')} The Pale Lantern</h3>
        <p class="small">Elias Morrow's Covenant ${C.watched ? 'lives under watch' : 'preaches freely'}${C.compound ? ' from a walled compound' : ''}${C.allied ? ' and has sworn its faithful to you' : ''}.</p>
        <div class="stat"><span>Influence</span><span>${Math.round(C.influence)}%</span>${bar(C.influence, C.influence >= 65 ? 'bad' : '')}</div>
        <div class="stat"><span>Hostility to you</span><span>${Math.round(C.hostility)}%</span>${bar(C.hostility, C.hostility >= 50 ? 'bad' : '')}<small class="muted">Above 50% the sermons turn against you. Above 60% fires start.</small></div>
        <div class="btnrow"><button class="btn" id="restrictBtn">${C.restricted ? 'Let them preach again' : 'Restrict preaching ($80/mo)'}</button>
        <button class="btn danger" id="raidBtn" ${G.money < 5000 ? 'disabled' : ''}>Raid the chapel ($5,000 · ${odds}% success)</button></div>
</section>`;
    }
    if (S.bars + S.clubs || D.underworld >= 1) {
      h += `<section class="card dark"><h3>${iconImg('mug')} Nightlife & underworld</h3>
        <div class="row"><span>Saloons / strip clubs</span><b>${S.bars} / ${S.clubs}</b></div>
        <div class="row"><span>Vice per resident</span><b class="${S.vice > 1 ? 'bad' : ''}">${S.vice.toFixed(2)}${S.vice > 1 ? ' (too many venues)' : ''}</b></div>
        <div class="stat"><span>Velvet Syndicate</span><span>${Math.round(D.underworld)}%</span>${bar(D.underworld, D.underworld >= 60 ? 'bad' : '')}<small class="muted">Grows when vice is above 1.00. Police coverage starves it. At 100% the Syndicate takes the city.</small></div></section>`;
    }
    return h;
  },
  bindDark() {
    const r = $('#restrictBtn'); if (r) r.onclick = () => { toggleRestrict(); this.renderPanel(); this.hud(); };
    const b = $('#raidBtn'); if (b) b.onclick = () => {
      if (!b.dataset.sure) { b.dataset.sure = 1; b.textContent = `Confirm the raid? ${Math.round(raidOdds() * 100)}% chance`; return; }
      cultRaid(); this.renderPanel(); this.hud();
    };
  },

  // ---- citizen card ----
  selectCitizen(a) { if (a.folk && folkById(a.folk)) return this.selectFolk(folkById(a.folk), a); this.selFolk = null; this.selected = null; this.selCit = a; a.thought = null; this.renderCitizen(true); $('#inspect').classList.add('show'); sfx('note'); },
  renderCitizen(fresh) {
    const a = this.selCit, el = $('#inspect'); if (!a) return;
    const L = a.spr.look, fac = FACTIONS.find(f => f.id === a.faction);
    const mood = a.robe ? 85 : Math.round(G.fap[a.faction]);
    const ml = a.robe ? 'Serene' : mood >= 65 ? 'Happy' : mood >= 50 ? 'Content' : mood >= 35 ? 'Worried' : 'Angry';
    if (fresh || !a.thought) { a.thought = citizenThought(a); a.job = a.job || citizenJob(a); }
    el.innerHTML = `<div class="ihead cit"><img class="face" src="${personPortrait(L)}" alt=""><div><b>${esc(a.name)}</b><div class="muted small">${a.years} years old · ${esc(a.job)}</div>
        <div class="small">${a.robe ? 'Follower of the Pale Lantern' : `Sides with the ${fac.name}`}</div></div><button class="x" id="inspX" aria-label="Close">×</button></div>
      <div class="row"><span>Mood</span><b class="${mood >= 50 ? 'good' : 'bad'}">${iconImg(mood >= 50 ? 'heart' : 'grump')} ${ml}</b></div>
      <div class="moodbar"><i class="${mood >= 50 ? 'good' : 'bad'}" style="width:${mood}%"></i></div>
      <q class="thought">${esc(a.thought)}</q>
`;
    $('#inspX').onclick = () => { this.selCit = null; el.classList.remove('show'); };
  },

  // ---- inspector ----
  select(b) { this.selected = b; this.selCit = null; this.selFolk = null; const el = $('#inspect'); if (!b) { el.classList.remove('show'); return; } this.renderInspect(); el.classList.add('show'); },
  buildState(b) {
    if (b.waiting) { const n = builderCount(); return `Waiting for a builder (${n} of ${n} busy)`; }
    return `${Math.floor(b.prog * 100)}% · ${fmtDur(buildLeft(b) / Math.max(1, this.speed || 1))} left`;
  },
  renderInspect() {
    const b = this.selected, el = $('#inspect');
    if (!b || !G.buildings.includes(b)) { el.classList.remove('show'); this.selected = null; return; }
    const d = BUILD[b.type], lines = [];
    if (b.prog < 1 && b.type !== 'rubble') {
      lines.push(`<div class="row"><span>Under construction</span><b id="bProg">${this.buildState(b)}</b></div>`);
      if (b.shift) lines.push(`<div class="row"><span>${CREW[b.shift].icon} ${CREW[b.shift].name}</span><b class="muted">${b.shift === 'night' ? 'costs more, noisy' : 'standard rate'}</b></div>`);
    }
    if (b.burn > 0) lines.push(`<div class="row bad"><span>ON FIRE</span><b>${fmtDur(b.burn * TICK_SEC)} until lost</b></div>`);
    const myClash = (S.clashes || []).filter(c => c.off === b || c.vic === b);
    if (myClash.length) {
      const names = myClash.map(c => { const o = c.off === b ? c.vic : c.off; return BUILD[o.type].name.toLowerCase(); });
      lines.push(`<div class="row bad"><span>${iconImg('grump')} Bad neighbours</span><b>${myClash.length}</b></div><p class="muted small">${[...new Set(myClash.map(c => c.rule.what))].join(' and ').replace(/^./, m => m.toUpperCase())}: next to ${[...new Set(names)].join(', ')}. Approval keeps falling until one of them goes.</p>`);
    }
    if (b.type !== 'rubble') lines.push(`<div class="row"><span>Road link</span><b class="${b.conn ? 'good' : 'bad'}">${b.conn ? 'Connected' : 'Not connected'}</b></div>`);
    if (d.cap) {
      lines.push(`<div class="row"><span>Residents</span><b>${b.res} / ${b.cap || d.cap}</b></div>`);
      if (keptAwake(b)) lines.push(`<div class="row bad"><span>${iconImg('grump')} Can't sleep</span><b>Night crew nearby</b></div><p class="muted small">Building work within ${NOISE_R} tiles is keeping them up, which costs approval. Work you order by day is quiet at night.</p>`);
      if (b.cov) lines.push(`<div class="covs">${SERVICES.map(sv => `<span class="${b.cov[sv] ? 'on' : ''}">${SERVICE_NAMES[sv]}</span>`).join('')}</div>`);
      if (b.type === 'house' && b.level === 1) lines.push(`<p class="muted small">Upgrades to a townhouse when full, near 3+ services, with clean air.</p>`);
    }
    if (d.jobs) lines.push(`<div class="row"><span>Workers</span><b>${Math.round(d.jobs * S.fill)} / ${d.jobs}</b></div>`);
    if (d.food) lines.push(`<div class="row"><span>Food</span><b>${d.food}/mo at full staff</b></div>`);
    if (d.water) lines.push(`<div class="row"><span>Water</span><b>+${d.water}</b></div>`);
    if (d.power < 0) lines.push(`<div class="row"><span>Power</span><b>+${-d.power}</b></div>`);
    if (d.radius) lines.push(`<div class="row"><span>Reach</span><b>${d.radius} tiles</b></div>`);
    if (d.tourism) lines.push(`<div class="row"><span>Visitors</span><b>about ${fmtMoney(d.tourism * G.taxes.com / 100 * 1.5 * ECON_K)}/mo</b></div>`);
    if (d.wealth) lines.push(`<div class="row"><span>Home tax</span><b>${d.wealth}× a cottage</b></div>`);
    if (d.upkeep) lines.push(`<div class="row"><span>Upkeep</span><b>${fmtMoney(d.upkeep * ECON_K)}/mo</b></div>`);
    el.innerHTML = `<div class="ihead"><img src="${thumb(b.type === 'rubble' ? 'road' : b.type)}" alt=""><div><b>${b.type === 'house' && b.level > 1 ? 'Townhouse' : d.name}</b><div class="muted small">${d.desc}</div></div><button class="x" id="inspX" aria-label="Close">×</button></div>${lines.join('')}
      ${ROTATES.has(b.type) ? `<button class="btn" id="turn" title="Q and E also turn the selected building">Turn ↻ <span class="muted">faces ${FACE_WORD[b.face | 0]}</span></button>` : ''}
      ${b.type !== 'townhall' ? `<button class="btn danger" id="demo">${b.type === 'rubble' ? `Clear ruins (${fmtMoney(40 * b.w * b.h)})` : 'Demolish'}</button>` : ''}`;
    $('#inspX').onclick = () => this.select(null);
    const tb = $('#turn'); if (tb) tb.onclick = () => this.turnBy(1);
    const dm = $('#demo'); if (dm) dm.onclick = () => { if (b.res > 0 && !dm.dataset.sure) { dm.dataset.sure = 1; dm.textContent = `Evict ${b.res} residents and demolish?`; return; } bulldozeAt(b.x, b.y); recompute(); this.select(null); };
  },

  // ---- notifications ----
  toast(text, kind) {
    const el = document.createElement('div'); el.className = 'toast ' + (kind || 'info'); el.textContent = text;
    $('#toasts').appendChild(el);
    setTimeout(() => el.classList.add('out'), 5200); setTimeout(() => el.remove(), 5800);
    while ($('#toasts').children.length > 5) $('#toasts').firstChild.remove();
  },

  // ---- modals ----
  enqueue(fn) { this.queue.push(fn); if (!this.modalOpen) this.next(); },
  next() {
    const fn = this.queue.shift();
    if (!fn) { this.modalOpen = false; $('#modal').classList.remove('show'); return; }
    this.modalOpen = true; $('#modal').classList.add('show'); fn();
  },
  close() { this.next(); this.renderPanel(); this.hud(); },
  card(html, cls = '') { const m = $('#modalCard'); m.className = 'mcard ' + cls; m.innerHTML = html; m.scrollTop = 0; const f = m.querySelector('button, input'); if (f) f.focus({ preventScroll: true }); },
  tagHTML(t) {
    const warn = /risk|attack|Gamble|chance|backfire|lost|Hidden/i.test(t);
    const badWords = /Disease|Crime|Upkeep/i.test(t);
    let k = t.startsWith('+') ? 'pos' : t.startsWith('−') ? 'neg' : 'neu';
    if (badWords && k !== 'neu') k = k === 'pos' ? 'neg' : 'pos';
    if (warn) k = 'warn';
    return `<span class="tag ${k}">${esc(t)}</span>`;
  },
  optionHTML(tags) {
    // only the headline gains and costs; the rest is for the player to discover
    const g = tags.filter(t => t[1].startsWith('pos')).slice(0, 2), c = tags.filter(t => !t[1].startsWith('pos')).slice(0, 2);
    const chip = t => `<span class="tag ${t[1]}">${esc(t[0])}</span>`;
    return `<span class="gl"><em>Gain</em><span class="tags">${g.map(chip).join('') || '<span class="tag neu">Nothing you can count</span>'}</span></span><span class="gl"><em>Cost</em><span class="tags">${c.map(chip).join('') || '<span class="tag neu">Nothing</span>'}</span></span>`;
  },
  queueDecision(d) {
    this.enqueue(() => {
      sfx('note');
      const cast = (d.cast || d.castFrom) ? castFor(d) : null, cid = cast ? (d.castFrom || d.id) : null;
      const k = moneyScale();
      const fxs = d.choices.map(c => { const f = scaleFx(evalFx(c.fx), k); return cid ? Object.assign({}, f, { __cast: cid }) : f; });
      const kick = d.kicker || (d.chain ? 'Your earlier choice comes back' : 'A decision for the mayor');
      const text = fillCast(typeof d.text === 'function' ? d.text(S, cast) : d.text, cast);
      const voices = (typeof d.voices === 'function' ? d.voices(cast) : d.voices) || null;
      this.card(`<div class="kicker">${iconImg(d.icon, 'ico big')} ${kick}</div><h2>${fillCast(d.title, cast)}</h2><p>${text}</p>
        ${voices ? `<div class="voices">${voices.map(v => { const sp = castSpeaker(v[0], cast); return `<blockquote>${sp.face || voiceFace(sp.name)}<div><span>${esc(sp.name)}</span>${esc(fillCast(v[1], cast))}</div></blockquote>`; }).join('')}</div>` : ''}
        <div class="choices">${d.choices.map((c, i) => `<button class="choice" data-i="${i}"><b>${fillCast(c.label, cast)}</b>${this.optionHTML(fxTags(fxs[i], typeof c.tags === 'function' ? c.tags() : c.tags))}</button>`).join('')}</div>`, 'decision' + (d.kicker ? ' darkcard' : ''));
      document.querySelectorAll('.choice').forEach(btn => btn.onclick = () => {
        const i = +btn.dataset.i, c = d.choices[i];
        G.decided[d.id] = G.month;
        if (!d.chain) G.nextDecision = nowM() + rnd(DECISION_GAP[0], DECISION_GAP[1]);
        (G.choices = G.choices || []).push({ m: G.month, id: d.id, title: fillCast(d.title, cast), label: fillCast(c.label, cast), int: (fxs[i] && fxs[i].integrity) || 0 });
        log(`${fillCast(d.title, cast)}: ${fillCast(c.label, cast)}`, 'info');
        applyEffects(fxs[i]);
        if (c.folk) castEffects(c.folk, cast); else folkDecision(d, c, fxs[i]);
        if (G.gameOver) return;
        recompute(); this.close();
      });
    });
  },
  queueMilestone(m) {
    const fresh = Object.keys(BUILD).filter(t => BUILD[t].unlock && BUILD[t].unlock.pop === m.pop);
    const extra = BUILDER_POP.includes(m.pop);
    this.enqueue(() => {
      sfx('good');
      this.card(`<div class="kicker">${iconImg('crown', 'ico big')} Milestone</div><h2>${esc(G.cityName)} is now a ${esc(m.name)}</h2>
        <p>${m.pop} people call it home. ${esc(m.blurb)}</p>
        <ul class="mile">${fresh.map(t => `<li>${iconImg(BUILD[t].icon)}<b>${esc(BUILD[t].name)}</b><span>${esc(CATS.find(c => c.id === BUILD[t].cat).name)}${BUILD[t].unlock.edu ? ` · needs ${Math.round(BUILD[t].unlock.edu * 100)}% school coverage` : ''}</span></li>`).join('')}
        ${extra ? `<li>${iconImg('people')}<b>Another builder</b><span>One more site can go up at once</span></li>` : ''}
        <li>${iconImg('coin')}<b>${fmtMoney(m.grant)}</b><span>Grant from the Ministry</span></li></ul>
        <button class="btn primary" id="ok">Onward</button>`);
      $('#ok').onclick = () => this.close();
    });
  },
  queueNews(title, text, kind) {
    this.enqueue(() => {
      sfx(kind === 'bad' ? 'alarm' : 'good');
      this.card(`<div class="kicker">${iconImg('book', 'ico big')} The ${esc(G.cityName)} Courier</div><h2>${esc(title)}</h2><p>${esc(text)}</p><button class="btn primary" id="ok">Continue</button>`, 'news');
      log(title, kind); $('#ok').onclick = () => this.close();
    });
  },
  queueCampaign() {
    G.opponent = makeOpponent();
    this.enqueue(() => {
      const o = G.opponent, atk = predictedAttacks();
      const pimg = personPortrait(makeLook(o.seed, { age: 'adult', outfit: 'jacket' }));
      this.card(`<div class="kicker">${iconImg('people', 'ico big')} Election in 3 months</div><h2>A challenger appears</h2>
        <div class="opp"><img src="${pimg}" alt="Portrait of ${esc(o.name)}"><div><b>${esc(o.name)}</b><div class="muted">${o.title}</div><p class="small">${o.blurb}</p></div></div>
        ${atk.length ? `<p class="small bad">${esc(o.name.split(' ')[0])} will tell voters that the mayor ${atk.map(a => a.line).join(', and that the mayor ')}.</p>` : ''}
        <h3>How will you campaign?</h3><div class="choices">${campaignOptions().map((c, i) => `<button class="choice" data-i="${i}" ${G.money < c.cost ? 'disabled' : ''}><b>${c.label}</b><span class="tags">${c.tags.map(t => this.tagHTML(t)).join('')}</span></button>`).join('')}</div>`, 'decision');
      document.querySelectorAll('.choice').forEach(btn => btn.onclick = () => { chooseCampaign(campaignOptions()[+btn.dataset.i]); if (G.campaign.note) notify(G.campaign.note, 'bad'); log(`Campaign: ${G.campaign.label}`, 'info'); recompute(); this.close(); });
    });
  },
  queueElection() {
    this.enqueue(() => {
      const r = runElection();
      sfx(r.win ? 'good' : 'alarm');
      const o = r.opponent || makeOpponent();
      this.card(`<div class="kicker">${iconImg('coin', 'ico big')} Election night · Term ${G.term}</div><h2>${r.win ? 'Re-elected!' : r.exposed ? 'Fraud exposed' : 'Defeated'}</h2>
        <div class="tally">${r.lines.map(l => `<div class="row"><span>${esc(l[0])}</span><b class="${l[1] >= 0 ? (l[0] === 'Public approval' ? '' : 'good') : 'bad'}">${l[0] === 'Public approval' ? l[1] + '%' : fmtSigned(l[1])}</b></div>`).join('')}
        <div class="row total"><span>Your vote share</span><b>${Math.round(r.total)}%</b></div><div class="row"><span>Needed</span><b>${r.need}%</b></div></div>
        <div class="votebar"><i class="${r.win ? 'good' : 'bad'}" style="width:${r.total}%"></i><em style="left:${r.need}%"></em></div>
        ${(r.voices || []).length ? `<h3 class="rech">What the town remembered at the ballot box</h3><div class="voices">${r.voices.map(v => `<blockquote class="${v.good ? 'pro' : 'con'}">${folkFace(v.f, 'vface')}<div><span>${esc(v.f.name)}, ${esc(v.f.job.toLowerCase())}</span>${esc(v.text)}</div></blockquote>`).join('')}</div>` : ''}
        <p>${r.win ? `The people of ${esc(G.cityName)} want you back. ${esc(o.name)} concedes.` : r.exposed ? 'Investigators traced the extra ballots to your office. You are removed in disgrace.' : `${esc(o.name)} wins. Your time as mayor is over.`}</p>
        <div class="btnrow"><button class="btn primary" id="ok">${r.win ? `Begin term ${G.term + 1}` : 'See your legacy'}</button>${r.win && G.term >= 2 ? '<button class="btn" id="retire">Retire on your record</button>' : ''}</div>`, 'election');
      $('#ok').onclick = () => { this.next(); afterElection(r); this.renderPanel(); this.hud(); };
      const rt = $('#retire'); if (rt) rt.onclick = () => { this.next(); endGame('retired', r); };
    });
  },
  showGameOver() {
    const g = G.gameOver, years = (G.month / 12).toFixed(1), E = ENDINGS[g.reason] || ENDINGS.lost;
    const head = typeof E.title === 'function' ? E.title() : E.title, why = E.text();
    const found = endingsFound().length, total = Object.keys(ENDINGS).filter(k => !ENDINGS[k].secret || endingsFound().includes(k)).length;
    this.queue = [];
    this.modalOpen = true; $('#modal').classList.add('show');
    this.card(`<div class="kicker">${iconImg(E.icon || 'warn', 'ico big')} ${E.kind === 'dark' ? 'A dark victory' : E.kind === 'win' ? 'Retired' : 'Game over'}</div><h2>${head}</h2><p>${why}</p>
      ${this.recordHTML(moralRecord(), { title: `The ${esc(G.cityName)} Courier's last word`, max: 8 })}
      <div class="tally"><div class="row"><span>Time in office</span><b>${years} years</b></div><div class="row"><span>Elections won</span><b>${G.elections.filter(e => e.win).length}</b></div>
      <div class="row"><span>Peak population</span><b>${G.peakPop}</b></div><div class="row"><span>Final treasury</span><b>${fmtMoney(G.money)}</b></div></div>
      <p class="muted small">Endings found: <b>${found} of ${total}</b></p>
      <button class="btn primary" id="again">Start a new run</button>`, 'election' + (E.kind === 'dark' ? ' darkcard' : ''));
    $('#again').onclick = () => { this.modalOpen = false; this.showIntro(); };
  },
  // the record, read back: a verdict, the moments that made it, and the people it landed on
  recordHTML(rec, o = {}) {
    let ms = rec.moments.filter(x => o.all || Math.abs(x.int) >= 3 || x.breaking);
    if (!o.all && o.max && ms.length > o.max) ms = ms.slice().sort((a, b) => Math.abs(b.int) - Math.abs(a.int)).slice(0, o.max).sort((a, b) => a.m - b.m);
    if (o.all) ms = ms.slice().reverse();
    const PK = { died: 'Died', passed: 'Passed away', left: 'Left town', critic: 'Has not forgiven you', friend: 'Still believes in you' };
    return `<div class="record"><div class="rkick">${o.title || 'Your record'}</div><h3 class="rhead">${esc(rec.head)}</h3>${rec.lines.map(l => `<p class="small">${esc(l)}</p>`).join('')}
      ${ms.length ? `<ol class="moments">${ms.map(x => `<li class="${x.int > 0 ? 'light' : x.int < 0 ? 'dark' : ''}${x.breaking ? ' breaking' : ''}"><small>${monthLabel(x.m)}</small><b>${esc(x.title)}</b> ${esc(x.text)}</li>`).join('')}</ol>` : ''}
      ${rec.people.length ? `<div class="rpeople">${rec.people.slice(0, 6).map(p => `<div class="rp ${p.kind}">${folkFace(p.f, 'vface')}<div><b>${esc(p.f.name)}</b> <em>${PK[p.kind]}</em><span>${esc(p.text)}</span></div></div>`).join('')}</div>` : ''}</div>`;
  },
  // abandoning a town: the Ministry reads you its file before it offers you another
  showFile(next) {
    this.queue = []; this.modalOpen = true; $('#modal').classList.add('show');
    this.card(`${this.seal()}<div class="kicker">${iconImg('book', 'ico big')} Ministry of Settlement · Closing file</div><h2>${esc(G.cityName)}</h2>
      ${this.recordHTML(moralRecord(), { title: 'What the file says', max: 7 })}
      <button class="btn primary" id="ok">Read the Ministry's letter</button>`, 'election');
    $('#ok').onclick = () => { this.modalOpen = false; next(); };
  },
  // The three secret endings. Each starts with a card, plays its cutscene, and ends on the gallows.
  //  wasted:    four empty towns in a row
  //  deserter:  five towns left with people in them
  //  embezzled: ran off with a town's treasury
  showSentence(kind, d) {
    recordEnding(kind); wipeAbandoned(); // the slate is wiped now, so closing the game here still sends you back to the first letter
    const word = n => ['zero', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten', 'eleven', 'twelve'][n] || String(n);
    const Word = n => word(n).charAt(0).toUpperCase() + word(n).slice(1);
    const names = ts => { const l = ts.map(t => `<b>${esc(t.name)}</b>`), last = l.pop(); return l.length ? `${l.join(', ')} and ${last}` : last; };
    const towns = d.towns || [], people = towns.reduce((s, t) => s + (t.pop || 0), 0), c = esc(G.cityName);
    const open = {
      wasted: {
        kicker: 'Ministry of Settlement · Warrant of arrest', title: 'The marshals are waiting', go: 'Go quietly', seal: true,
        body: `<p>You never reached the station. Two marshals in grey coats were waiting on the platform at ${c}, with a warrant and your photograph.</p>
          <p>${Word(towns.length)} appointments. ${Word(towns.length)} empty towns: ${names(towns)}. Not one settler in any of them. The Republic paid for the land, the surveys and the railway tickets, and you walked away from every one.</p>
          <p class="margin-note"><i>Charge: wasting the time of the Frontier Republic.</i></p>`,
      },
      deserter: {
        kicker: 'Ministry of Settlement · Warrant of arrest', title: 'The marshals are waiting', go: 'Go quietly', seal: true,
        body: `<p>You never reached the station. Two marshals in grey coats were waiting on the platform at ${c}, with a warrant and a list of names.</p>
          <p>${Word(towns.length)} towns: ${names(towns)}. <b>${people} people</b> who woke up to a locked town hall, a budget nobody would sign and no one to call. You were warned.</p>
          <p class="margin-note"><i>Charge: deserting the people of the Frontier Republic.</i></p>`,
      },
      embezzled: {
        kicker: 'The night train', title: 'You took the money and ran', go: 'Keep running', seal: false,
        body: `<p><b>${fmtMoney(d.loot)}</b> from the treasury of ${c}, stuffed into a carpet bag. You were on the night train before the town hall clock struck twelve.</p>
          <p>In the morning, <b>${d.pop} people</b> found the safe open and the mayor gone. Somebody wired the capital before breakfast.</p>`,
      },
    }[kind];
    this.queue = []; this.modalOpen = true; $('#modal').classList.add('show');
    this.card(`${open.seal ? this.seal() : ''}<div class="kicker">${iconImg('warn', 'ico big')} ${open.kicker}</div>
      <h2>${open.title}</h2>${open.body}
      <button class="btn primary" id="ok">${open.go}</button>`, 'election darkcard');
    const end = {
      wasted: {
        text: `<p>The trial took eleven minutes. The clerk who had stamped all ${word(towns.length)} of your letters of appointment read them aloud, one by one, and the jury did not leave the room.</p>
          <p>You spent the winter in the capital's prison, writing appeals the Ministry filed without opening. The sentence was carried out at dawn, on the gallows in the Ministry courtyard.</p>`,
        rows: [['Towns abandoned in a row', towns.length], ['Settlers in them', 0]],
      },
      deserter: {
        text: `<p>The trial took a whole afternoon, because the prosecutor read out every name. ${people} of them, from ${names(towns)}. Some had written letters. Some had come to the capital to say it themselves.</p>
          <p>The jury was out for four minutes. The sentence was carried out at dawn, on the gallows in the Ministry courtyard.</p>`,
        rows: [['Towns deserted', towns.length], ['People left behind', people]],
      },
      embezzled: {
        text: `<p>The marshals brought you back in irons, with the carpet bag. The jury was shown the money, counted out on the table in front of them: ${fmtMoney(d.loot)}, less what you had spent on a cabin and a winter's food.</p>
          <p>The sentence was carried out at dawn, on the gallows in the Ministry courtyard. The money went back to ${c}, where it paid for a new mayor.</p>`,
        rows: [['Taken from the treasury', fmtMoney(d.loot)], ['People left behind', d.pop]],
      },
    }[kind];
    const sentence = () => {
      $('#modal').classList.add('show');
      const found = endingsFound().length, total = Object.keys(ENDINGS).filter(k => !ENDINGS[k].secret || endingsFound().includes(k)).length;
      this.card(`<div class="kicker">${iconImg('skull', 'ico big')} Secret ending</div><h2>${ENDINGS[kind].title}</h2>
        ${end.text}
        <p>On a desk upstairs, a new name is being typed onto a fresh letter of appointment. The Ministry hopes this one stays.</p>
        <div class="tally">${end.rows.map(([k, v]) => `<div class="row"><span>${k}</span><b>${v}</b></div>`).join('')}</div>
        <p class="muted small">Endings found: <b>${found} of ${total}</b></p>
        <button class="btn primary" id="again">Start over</button>`, 'election darkcard');
      $('#again').onclick = () => { this.modalOpen = false; this.showIntro(); };
    };
    $('#ok').onclick = () => { $('#modal').classList.remove('show'); Cutscene.play(sentence, kind === 'embezzled' ? ['cabin', 'gallows'] : ['gallows']); };
  },
  confirmAbandon() {
    if (!playing || G.gameOver) return;
    this.enqueue(() => {
      const n = S.pop, c = esc(G.cityName), cash = Math.round(G.money);
      const loot = n > 0 && cash > 0; // a town with people in it, and money in the safe
      this.card(`<div class="kicker">${iconImg('warn', 'ico big')} Resignation</div><h2>Abandon ${c}?</h2>
        <p>${n ? `<b>${n} people</b> live in ${c}. If you leave, nobody is coming to replace you. The town hall locks its doors, the budget stops, and they are on their own.` : `${c} is barely more than a station and a road. If you leave, it will not be here for long.`}</p>
        ${loot ? `<p>The treasury holds <b>${fmtMoney(cash)}</b>. Nobody would notice until morning.</p>` : ''}
        <p>This cannot be undone. ${c} will be lost, and the Ministry will remember.</p>
        <div class="btnrow"><button class="btn primary" id="stay">Stay in ${c}</button><button class="btn danger" id="leave">Abandon ${c}</button>${loot ? `<button class="btn loot" id="loot">Take the ${fmtMoney(cash)} and run</button>` : ''}</div>`, 'election');
      $('#stay').onclick = () => this.close();
      $('#leave').onclick = () => { this.queue = []; abandonTown(false); };
      const lb = $('#loot'); if (lb) lb.onclick = () => { this.queue = []; abandonTown(true); };
    });
  },
  // the Ministry of Settlement's own seal: a sun rising over the railway, pressed in red wax
  seal() { return `<svg class="seal" viewBox="0 0 120 140" role="img" aria-label="Seal of the Ministry of Settlement, Frontier Republic"> <defs><radialGradient id="sealWax" gradientUnits="userSpaceOnUse" cx="46" cy="40" r="66"><stop offset="0" stop-color="#cf4a3a"/><stop offset=".55" stop-color="#a4302a"/><stop offset="1" stop-color="#6f1c17"/></radialGradient> <filter id="sealEmb" x="-10%" y="-10%" width="120%" height="120%"><feDropShadow dx=".7" dy=".9" stdDeviation="0" flood-color="#4f100c" flood-opacity=".9"/></filter> <path id="sealTop" d="M31,56 A29,29 0 0 1 89,56"/><path id="sealBot" d="M24.5,56 A35.5,35.5 0 0 0 95.5,56"/><clipPath id="sealIn"><circle cx="60" cy="56" r="23"/></clipPath></defs> <g class="tails"><path d="M54,70 L36,134 L44,127 L49,137 L64,74Z" fill="#2c5a45"/><path d="M66,70 L84,134 L76,127 L71,137 L56,74Z" fill="#244b3a"/><path d="M57,72 L43,128" stroke="#e3a83a" stroke-width="1.6"/><path d="M63,72 L77,128" stroke="#e3a83a" stroke-width="1.6"/></g> <g fill="url(#sealWax)"><circle cx="60" cy="56" r="47"/><circle cx="102.3" cy="71.4" r="6"/><circle cx="75.9" cy="99.7" r="5"/><circle cx="41.2" cy="96.3" r="6.5"/><circle cx="16.3" cy="71.9" r="4.5"/><circle cx="19.2" cy="37.0" r="6"/><circle cx="44.3" cy="12.8" r="5"/><circle cx="82.2" cy="17.5" r="6.5"/><circle cx="103.7" cy="40.1" r="4.5"/></g> <circle cx="60" cy="56" r="39.5" fill="#9a2b24" stroke="#6a1914" stroke-width="1.5"/> <circle cx="60" cy="56" r="39.5" fill="none" stroke="#d9705f" stroke-width=".8" stroke-dasharray="62 186" stroke-dashoffset="-150" opacity=".8"/> <g filter="url(#sealEmb)" fill="#e48a78" stroke="#e48a78"> <circle cx="60" cy="56" r="37" fill="none" stroke-width="1"/><circle cx="60" cy="56" r="27.5" fill="none" stroke-width=".8"/> <g stroke="none" font-family="Pixelify Sans, Trebuchet MS, sans-serif" font-weight="700" font-size="6.2" letter-spacing=".4"> <text><textPath href="#sealTop" startOffset="50%" text-anchor="middle">MINISTRY OF SETTLEMENT</textPath></text> <text><textPath href="#sealBot" startOffset="50%" text-anchor="middle">FRONTIER REPUBLIC</textPath></text></g> <path d="M28,56 l2.2,-2.2 l2.2,2.2 l-2.2,2.2Z M87.6,56 l2.2,-2.2 l2.2,2.2 l-2.2,2.2Z" stroke="none"/> <g stroke="none"><circle cx="85.00" cy="56.00" r="0.9"/><circle cx="84.45" cy="61.20" r="0.9"/><circle cx="82.84" cy="66.17" r="0.9"/><circle cx="80.23" cy="70.69" r="0.9"/><circle cx="76.73" cy="74.58" r="0.9"/><circle cx="72.50" cy="77.65" r="0.9"/><circle cx="67.73" cy="79.78" r="0.9"/><circle cx="62.61" cy="80.86" r="0.9"/><circle cx="57.39" cy="80.86" r="0.9"/><circle cx="52.27" cy="79.78" r="0.9"/><circle cx="47.50" cy="77.65" r="0.9"/><circle cx="43.27" cy="74.58" r="0.9"/><circle cx="39.77" cy="70.69" r="0.9"/><circle cx="37.16" cy="66.17" r="0.9"/><circle cx="35.55" cy="61.20" r="0.9"/><circle cx="35.00" cy="56.00" r="0.9"/><circle cx="35.55" cy="50.80" r="0.9"/><circle cx="37.16" cy="45.83" r="0.9"/><circle cx="39.77" cy="41.31" r="0.9"/><circle cx="43.27" cy="37.42" r="0.9"/><circle cx="47.50" cy="34.35" r="0.9"/><circle cx="52.27" cy="32.22" r="0.9"/><circle cx="57.39" cy="31.14" r="0.9"/><circle cx="62.61" cy="31.14" r="0.9"/><circle cx="67.73" cy="32.22" r="0.9"/><circle cx="72.50" cy="34.35" r="0.9"/><circle cx="76.73" cy="37.42" r="0.9"/><circle cx="80.23" cy="41.31" r="0.9"/><circle cx="82.84" cy="45.83" r="0.9"/><circle cx="84.45" cy="50.80" r="0.9"/></g> <g clip-path="url(#sealIn)"> <path d="M51,60 A9,9 0 0 1 69,60Z" stroke="none"/> <g stroke-width="1.4" stroke-linecap="round"><line x1="70.63" y1="57.15" x2="74.97" y2="55.99"/><line x1="68.78" y1="53.38" x2="72.38" y2="50.67"/><line x1="65.67" y1="50.57" x2="67.98" y2="46.71"/><line x1="61.72" y1="49.14" x2="62.42" y2="44.69"/><line x1="57.53" y1="49.28" x2="56.51" y2="44.90"/><line x1="53.69" y1="50.99" x2="51.11" y2="47.30"/><line x1="50.77" y1="54.01" x2="47.00" y2="51.56"/><line x1="49.20" y1="57.90" x2="44.78" y2="57.04"/></g> <line x1="36" y1="60.5" x2="84" y2="60.5" stroke-width="1.2"/> <g stroke-width="1.3" fill="none"><path d="M58.6,61 L49,82"/><path d="M61.4,61 L71,82"/></g> <g stroke-width="1"><line x1="57.6" y1="64" x2="62.4" y2="64"/><line x1="56.4" y1="67.5" x2="63.6" y2="67.5"/><line x1="54.8" y1="71.6" x2="65.2" y2="71.6"/><line x1="52.8" y1="76.4" x2="67.2" y2="76.4"/></g> <g stroke="none"><path d="M45,47 L40.5,56 L42.6,56 L39.4,60.5 L50.6,60.5 L47.4,56 L49.5,56Z"/><path d="M75,47 L70.5,56 L72.6,56 L69.4,60.5 L80.6,60.5 L77.4,56 L79.5,56Z"/></g> </g></g></svg>`; },
  showIntro() {
    this.queue = [];
    this.modalOpen = true; $('#modal').classList.add('show');
    const left = freshAbandon(), gone = abandonedTowns().map(t => t.name);
    const names = ['New Harrow', 'Port Liora', 'Fairhaven', 'Ashbrook', 'Wrenfield', 'Saltmere', 'Larkspur', 'Emberly'].filter(n => !gone.includes(n));
    const body = left
      ? `<h2>${abandonedTowns().length > 1 ? 'Yet another appointment' : 'A second appointment'}</h2>
      <p>Word of <b>${esc(left.name)}</b> reached the capital. After you left, ${abandonFate(left)}.</p>
      <p>The Ministry has agreed, without enthusiasm, to give you another stretch of empty land. Every two years, its people vote. Try not to walk away from this one.</p>
      ${desertions() >= DESERT_OUT - 1 ? `<p class="margin-note">Written in the margin in red ink: <i>${desertions()} towns, ${abandonedTowns().filter(t => t.pop > 0 && !t.took).slice(-desertions()).reduce((s, t) => s + t.pop, 0)} people left without a mayor. The Minister says the next town you desert will be your last.</i></p>` : ''}
      ${strikes() >= STRIKES_OUT - 1 ? `<p class="margin-note">Written in the margin in red ink: <i>${strikes()} towns and not one settler. The Minister has asked for your file. Do not waste the Republic's time again.</i></p>` : ''}`
      : `<h2>Mayor, the new land is yours</h2>
      <p>The <b>States of the Frontier Republic</b> appoint you first mayor of the empty land beyond the western sea. Build a city people want to live in. Every two years, they vote.</p>`;
    this.card(`${this.seal()}<div class="kicker">${iconImg('coin', 'ico big')} Ministry of Settlement · Letter of appointment</div>
      ${body}
      <label class="namein"><span>Name your city</span><input id="cityIn" maxlength="22" value="${pick(names.length ? names : ['New Harrow'])}"></label>
      <div class="btnrow"><button class="btn primary" id="start">Accept the appointment</button>${hasSave() ? '<button class="btn" id="cont">Continue saved city</button>' : ''}</div>
`, 'intro');
    $('#start').onclick = () => { initAudio(); startNew(($('#cityIn').value || 'New Harrow').trim().slice(0, 22)); };
    $('#cityIn').onkeydown = e => { if (e.key === 'Enter') $('#start').click(); };
    const c = $('#cont'); if (c) c.onclick = () => { initAudio(); continueGame(); };
  },
  showHelp() {
    this.enqueue(() => {
      this.card(`<h2>How to play</h2><ul class="small rules">
        <li><b>Roads first.</b> Every building must touch a road that links back to the railway station.</li>
        <li><b>Homes</b> fill up when citizens like you. They need <b>water</b>, <b>power</b>, <b>jobs</b>, <b>shops</b> and <b>food</b>.</li>
        <li><b>Services</b> (clinic, school, police, fire, parks) cover homes within their reach. Use the map-view button to see coverage.</li>
        <li><b>Laws.</b> Once the town has 40 citizens the council sits, and you can sign one law every 15 minutes from the Laws tab. Each book of laws gets harsher as you go, and signing the third law of one book closes the other.</li>
        <li><b>Bad neighbours.</b> Nobody wants to live next to a sewage works, a coal plant or a factory wall, and the sick need quiet. You can build them side by side, but approval drops at once and keeps falling. An orange outline warns you while placing.</li>
        <li><b>Approval</b> drifts toward a target. The Approval tab shows every factor.</li>
        <li><b>Budget</b>: higher taxes fill the treasury but cost favour. Funding changes how well services work.</li>
        <li><b>People remember.</b> Every hard choice shows up in your approval, and rivals bring up your worst decisions at election time.</li>
        <li><b>Day or night.</b> Crews work when you order them. By day, work beside busy roads means detours and angry commuters; at night it costs more and keeps neighbours awake: a storm cloud over a home means its family can't sleep.</li>
        <li><b>Nightlife</b> unlocks as the city grows. Saloons and clubs must stay away from schools, and too many feed organised crime.</li>
        <li><b>Darker roads</b> exist. Hard-line choices build Authority, and the Republic watches. The Record tab shows where you stand.</li></ul>
        <p class="small"><b>Keys:</b> WASD or arrows pan · scroll or +/− zoom · Space pause · 1/2/3 speed · R road · B bulldoze · Q/E turn a building · Esc cancel</p>
        <p class="small"><b>New game:</b> "New game…" at the foot of the side panel. You will be asked first, and the town you leave is abandoned for good.</p>
        <p class="small"><b>Facing:</b> new buildings turn their front door to the road beside them. Press Q or E while placing (or use the Faces button) to choose a side yourself, or select a finished building and press Turn.</p>
        <div class="btnrow"><button class="btn primary" id="ok">Back to the city</button><button class="btn" id="replay">Replay tutorial</button></div>`, '');
      $('#ok').onclick = () => this.close();
      $('#replay').onclick = () => { this.close(); Tut.start(); };
    });
  },

  // ---- placement preview ----
  placeTarget() {
    if (!this.hover) return null;
    const t = this.buildType;
    const at = face => { const dm = faceDims(t, face); return { x: this.hover.x - Math.floor((dm.w - 1) / 2), y: this.hover.y - Math.floor((dm.h - 1) / 2), w: dm.w, h: dm.h, face }; };
    if (!ROTATES.has(t)) return at(0);
    if (this.rot != null) {
      // turned by hand: if the chosen side misses the road by a tile, slide that way so the door meets it
      const r = at(this.rot), f = this.rot;
      if (!world.sideRoad(r.x, r.y, r.w, r.h, f, false)) {
        const s = { x: r.x + [0, 1, 0, -1][f], y: r.y + [1, 0, -1, 0][f], w: r.w, h: r.h, face: f };
        if (world.sideRoad(s.x, s.y, s.w, s.h, f, false) && world.footprintOK(t, s.x, s.y, f).ok) return Object.assign(s, { snapped: true });
      }
      return r;
    }
    // auto: the side with the most road along its front, linked roads first; ties go south, east, west, north.
    // Long buildings change shape when they turn, so a road on one side can also graze a corner of another shape.
    for (const live of [true, false]) {
      let best = null, most = 0;
      for (const f of FACE_ORDER) { const r = at(f), n = world.sideRoad(r.x, r.y, r.w, r.h, f, live); if (n > most) { most = n; best = r; } }
      if (best) return Object.assign(best, { auto: true });
    }
    // Nothing touches a road here. Tall roofs hide the gap, so a building that looks as if it is on the road can be
    // a tile short of it: slide one tile toward the nearest road and face it.
    for (const live of [true, false]) {
      let best = null, most = 0;
      for (const f of FACE_ORDER) for (const [dx, dy] of [[0, -1], [0, 1], [-1, 0], [1, 0]]) {
        const r = at(f); r.x += dx; r.y += dy;
        if (!world.footprintOK(t, r.x, r.y, f).ok) continue;
        const n = world.sideRoad(r.x, r.y, r.w, r.h, f, live); if (n > most) { most = n; best = r; }
      }
      if (best) return Object.assign(best, { auto: true, snapped: true });
    }
    return Object.assign(at(0), { auto: true });
  },
  roadPath(a, b) {
    const pts = [];
    if (Math.abs(b.x - a.x) >= Math.abs(b.y - a.y)) {
      const sx = Math.sign(b.x - a.x) || 1; for (let x = a.x; x !== b.x + sx; x += sx) pts.push([x, a.y]);
      const sy = Math.sign(b.y - a.y) || 1; for (let y = a.y + sy; b.y !== a.y && y !== b.y + sy; y += sy) pts.push([b.x, y]);
    } else {
      const sy = Math.sign(b.y - a.y) || 1; for (let y = a.y; y !== b.y + sy; y += sy) pts.push([a.x, y]);
      const sx = Math.sign(b.x - a.x) || 1; for (let x = a.x + sx; b.x !== a.x && x !== b.x + sx; x += sx) pts.push([x, b.y]);
    }
    return pts;
  },
  drawPreview(ctx) {
    if (!this.hover || this.modalOpen) return;
    const z = 1 / R.zoom;
    if (this.tool === 'build' && this.buildType === 'road') {
      const pts = this.drag ? this.roadPath(this.drag.start, this.hover) : [[this.hover.x, this.hover.y]];
      let cost = 0, detours = 0; const rects = [];
      for (const [x, y] of pts) {
        const f = world.footprintOK('road', x, y);
        if (f.ok) { const c = crewCost('road', x, y, f); cost += c.cost; if (c.detour) detours++; rects.push({ x, y, w: 1, h: 1 }); }
        ctx.fillStyle = f.ok ? 'rgba(255,240,170,0.55)' : f.skip ? 'rgba(255,255,255,0.15)' : 'rgba(230,60,40,0.45)';
        ctx.fillRect(x * T, y * T, T, T);
      }
      this.cursorText = `Road · ${fmtMoney(cost)}${cost > G.money ? ' (not enough money)' : ''} · ${this.crewNote(rects, detours)}`;
      return;
    }
    if (this.tool === 'build') {
      const d0 = BUILD[this.buildType], p = this.placeTarget(), d = Object.assign({}, d0, { w: p.w, h: p.h }), f = world.footprintOK(this.buildType, p.x, p.y, p.face);
      const cost = crewCost(this.buildType, p.x, p.y, f).cost, ok = f.ok && cost <= G.money;
      const sp = spriteFor({ type: this.buildType, variant: 1, prog: 1, level: 1, w: d.w, h: d.h, face: p.face });
      ctx.fillStyle = ok ? 'rgba(120,240,140,0.35)' : 'rgba(240,70,50,0.45)';
      ctx.fillRect(p.x * T, p.y * T, d.w * T, d.h * T);
      ctx.globalAlpha = 0.7; ctx.drawImage(sp.img, p.x * T, p.y * T - sp.up); ctx.globalAlpha = 1;
      if (ROTATES.has(this.buildType)) {
        // a small arrow just outside the front door
        const cx = (p.x + d.w / 2) * T, cy = (p.y + d.h / 2) * T, dx = [0, 1, 0, -1][p.face], dy = [1, 0, -1, 0][p.face];
        const ax = cx + dx * (d.w * T / 2 + 5), ay = cy + dy * (d.h * T / 2 + 5), s = 4;
        ctx.fillStyle = '#fff3b0'; ctx.strokeStyle = '#2a1c12'; ctx.lineWidth = 1;
        ctx.beginPath(); ctx.moveTo(ax + dx * s, ay + dy * s); ctx.lineTo(ax - dx * s + dy * s, ay - dy * s + dx * s); ctx.lineTo(ax - dx * s - dy * s, ay - dy * s - dx * s); ctx.closePath(); ctx.fill(); ctx.stroke();
      }
      if (d.radius) {
        ctx.strokeStyle = 'rgba(255,255,255,0.85)'; ctx.lineWidth = 2 * z; ctx.setLineDash([4, 3]);
        ctx.beginPath(); ctx.arc((p.x + d.w / 2) * T, (p.y + d.h / 2) * T, d.radius * T, 0, Math.PI * 2); ctx.stroke(); ctx.setLineDash([]);
      }
      const t = world.touchesRoad({ x: p.x, y: p.y, w: d.w, h: d.h });
      const zb = zoningBlock(this.buildType, p.x, p.y, p.face);
      const cl = clashesAt(this.buildType, p.x, p.y, d.w, d.h);
      if (cl.length) {
        // neighbours who would hate it: outline them, and tint the plot amber
        ctx.lineWidth = 1.5 * z; ctx.setLineDash([3, 2]); ctx.strokeStyle = 'rgba(255,150,40,0.95)'; ctx.fillStyle = 'rgba(255,140,30,0.18)';
        for (const c of cl) { ctx.fillRect(c.b.x * T, c.b.y * T, c.b.w * T, c.b.h * T); ctx.strokeRect(c.b.x * T + 0.5, c.b.y * T + 0.5, c.b.w * T - 1, c.b.h * T - 1); }
        ctx.setLineDash([]); ctx.fillStyle = 'rgba(255,140,30,0.3)'; ctx.fillRect(p.x * T, p.y * T, d.w * T, d.h * T);
      }
      const clNote = cl.length ? ` · ⚠ ${cl.length} neighbour${cl.length > 1 ? 's' : ''} will hate ${[...new Set(cl.map(c => c.rule.what))].join(', ')}` : '';
      if (d.zone) {
        // show the no-go areas around schools and other protected buildings
        ctx.lineWidth = 1.5 * z; ctx.setLineDash([3, 3]);
        for (const b of G.buildings) {
          if (!d.zone.near.includes(b.type)) continue;
          ctx.fillStyle = 'rgba(230,60,90,0.10)'; ctx.strokeStyle = 'rgba(255,90,120,0.8)';
          ctx.beginPath(); ctx.roundRect ? ctx.roundRect((b.x - d.zone.r) * T, (b.y - d.zone.r) * T, (b.w + d.zone.r * 2) * T, (b.h + d.zone.r * 2) * T, d.zone.r * T) : ctx.rect((b.x - d.zone.r) * T, (b.y - d.zone.r) * T, (b.w + d.zone.r * 2) * T, (b.h + d.zone.r * 2) * T);
          ctx.fill(); ctx.stroke();
        }
        ctx.setLineDash([]);
        if (zb) { ctx.fillStyle = 'rgba(240,70,50,0.45)'; ctx.fillRect(p.x * T, p.y * T, d.w * T, d.h * T); }
      }
      this.cursorText = `${d.name}${ROTATES.has(this.buildType) ? ` ${FACE_ARROW[p.face]}${p.auto ? '' : ' (Q/E)'}` : ''} · ${fmtMoney(cost)}${f.clear ? ' incl. clearing' : ''} · ${fmtDur(buildSec(this.buildType))}${!f.ok ? ' · ' + f.reason : zb ? ' · ' + zb : cost > G.money ? ' · not enough money' : !t.conn ? ' · needs a linked road' : ' · ' + this.crewNote([{ x: p.x, y: p.y, w: d.w, h: d.h }], nextToLiveRoad(p.x, p.y, d.w, d.h) ? 1 : 0, true)}${clNote}`;
      return;
    }
    if (this.tool === 'bulldoze') {
      const a = this.drag ? this.drag.start : this.hover, b = this.hover;
      const xa = Math.min(a.x, b.x), xb = Math.max(a.x, b.x), ya = Math.min(a.y, b.y), yb = Math.max(a.y, b.y);
      ctx.fillStyle = 'rgba(230,60,40,0.4)'; ctx.fillRect(xa * T, ya * T, (xb - xa + 1) * T, (yb - ya + 1) * T);
      this.cursorText = 'Bulldoze · drag to clear an area';
      return;
    }
    this.cursorText = '';
  },

  // what the chosen crew will cost the neighbours
  crewNote(rects, detours, building) {
    if (shiftNow() === 'night') {
      const n = homesNear(rects).reduce((a, b) => a + b.res, 0);
      return `${CREW.night.icon} night crew +${Math.round(NIGHT_PREMIUM * 100)}%${n ? ` · ${n} residents kept awake` : ' · nobody nearby to wake'}`;
    }
    if (!detours) return `${CREW.day.icon} day crew · no traffic affected`;
    return building ? `${CREW.day.icon} day crew · trucks slow traffic` : `${CREW.day.icon} day crew · ${detours} detour${detours > 1 ? 's' : ''} (+${fmtMoney(detours * DETOUR_FEE)}), traffic delays`;
  },

  // ---- input ----
  bindInput() {
    const cv = R.cv;
    cv.addEventListener('contextmenu', e => e.preventDefault());
    const tileAt = (sx, sy) => { const [wx, wy] = screenToWorld(sx, sy); return { x: Math.floor(wx / T), y: Math.floor(wy / T), wx, wy }; };
    cv.addEventListener('pointerdown', e => {
      if (this.modalOpen || !G || G.gameOver) return;
      cv.setPointerCapture(e.pointerId);
      const t = tileAt(e.clientX, e.clientY); this.hover = t;
      if (e.button === 1 || e.button === 2 || (e.button === 0 && this.tool === 'select') || e.pointerType === 'touch' && this.tool === 'select') {
        this.drag = { pan: true, sx: e.clientX, sy: e.clientY, cx: R.camX, cy: R.camY, moved: false, sel: e.button === 0 };
        return;
      }
      if (e.button !== 0) return;
      if (this.tool === 'build' && this.buildType === 'road') this.drag = { start: t };
      else if (this.tool === 'bulldoze') this.drag = { start: t };
      else if (this.tool === 'build') {
        const p = this.placeTarget();
        if (tryBuild(this.buildType, p.x, p.y, false, p.face)) { recompute(); this.hud(); if (BUILD[this.buildType].cat === 'services') this.renderPanel(); }
        this.drag = { paint: true, last: p };
      }
    });
    cv.addEventListener('pointermove', e => {
      if (!G) return;
      const t = tileAt(e.clientX, e.clientY); this.hover = t;
      if (this.drag && this.drag.pan) {
        const dx = e.clientX - this.drag.sx, dy = e.clientY - this.drag.sy;
        if (Math.abs(dx) + Math.abs(dy) > 4) this.drag.moved = true;
        if (this.drag.moved) { R.camX = this.drag.cx - dx / R.zoom; R.camY = this.drag.cy - dy / R.zoom; clampCam(); }
      } else if (this.drag && this.drag.paint && (BUILD[this.buildType].w === 1)) {
        const p = this.placeTarget(); if (p.x !== this.drag.last.x || p.y !== this.drag.last.y) { if (tryBuild(this.buildType, p.x, p.y, true)) recompute(); this.drag.last = p; }
      }
      this.hoverCit = this.tool === 'select' ? pickAgentAt(t.wx, t.wy) : null;
      this.hoverB = this.tool === 'select' && !this.hoverCit ? pickBuildingAt(t.wx, t.wy) : null;
      cv.style.cursor = this.hoverCit ? 'pointer' : this.tool === 'select' ? 'default' : 'crosshair';
      const ct = $('#ctext');
      const note = this.tool === 'select' && !(this.drag && this.drag.moved) && this.hoverB ? markerNote(this.hoverB) : '';
      const tip = this.tool !== 'select' ? this.cursorText : note;
      if (tip) { ct.textContent = tip; ct.style.display = 'block'; ct.style.left = (e.clientX + 16) + 'px'; ct.style.top = (e.clientY + 18) + 'px'; }
      else ct.style.display = 'none';
    });
    const up = e => {
      if (!this.drag || !G) { this.drag = null; return; }
      const d = this.drag; this.drag = null;
      if (d.pan) {
        if (!d.moved && d.sel) { const a = this.hover && pickAgentAt(this.hover.wx, this.hover.wy); if (a) this.selectCitizen(a); else this.select(this.hoverB); }
        return;
      }
      if (this.tool === 'build' && this.buildType === 'road' && d.start && this.hover) {
        let n = 0, broke = false;
        for (const [x, y] of this.roadPath(d.start, this.hover)) {
          const f = world.footprintOK('road', x, y); if (!f.ok) continue;
          if (G.money < crewCost('road', x, y, f).cost) { broke = true; break; }
          if (tryBuild('road', x, y, true)) n++;
        }
        if (n) sfx('build');
        if (broke) notify('Ran out of money for road building.', 'bad');
        recompute(); this.hud();
      } else if (this.tool === 'bulldoze' && d.start && this.hover) {
        const a = d.start, b = this.hover;
        for (let y = Math.min(a.y, b.y); y <= Math.max(a.y, b.y); y++) for (let x = Math.min(a.x, b.x); x <= Math.max(a.x, b.x); x++) {
          const id = world.inb(x, y) ? world.bid[world.i(x, y)] : -1;
          if (id >= 0 && BMAP.get(id)?.type === 'townhall') continue;
          bulldozeAt(x, y);
        }
        recompute(); this.hud();
      }
    };
    cv.addEventListener('pointerup', up);
    cv.addEventListener('pointercancel', () => { this.drag = null; });
    cv.addEventListener('pointerleave', () => { $('#ctext').style.display = 'none'; });
    cv.addEventListener('wheel', e => { e.preventDefault(); if (this.modalOpen) return; setZoom(R.zoom + (e.deltaY < 0 ? 1 : -1), e.clientX, e.clientY); }, { passive: false });
    window.addEventListener('keydown', e => {
      if (!G || e.target.tagName === 'INPUT') return;
      const k = e.key;
      if (this.modalOpen) return;
      if (k === ' ') { e.preventDefault(); if (this.speed) { this.prevSpeed = this.speed; this.setSpeed(0); } else this.setSpeed(this.prevSpeed || 1); }
      else if (k === '1' || k === '2' || k === '3') this.setSpeed([1, 2, 4][+k - 1]);
      else if (k === 'Escape') { this.setTool('select'); this.select(null); }
      else if (k === 'q' || k === 'Q') this.turnBy(-1);
      else if (k === 'e' || k === 'E') this.turnBy(1);
      else if (k === 'b' || k === 'B') this.setTool('bulldoze');
      else if (k === 'r' || k === 'R') this.setTool('build', 'road');
      else if (k === '+' || k === '=') setZoom(R.zoom + 1);
      else if (k === '-' || k === '_') setZoom(R.zoom - 1);
      else keys[k.toLowerCase()] = true;
    });
    window.addEventListener('keyup', e => { keys[e.key.toLowerCase()] = false; });
    window.addEventListener('blur', () => { for (const k in keys) keys[k] = false; });
  },
};
const keys = {};

// what the little markers over buildings mean, for the hover text
// "Keep away from homes, schools (5 tiles)" in the building tooltips
function clashSummary(t) {
  const out = [];
  for (const c of CLASH) {
    const other = c.a.includes(t) ? c.b : c.b.includes(t) ? c.a : null; if (!other) continue;
    const nm = [...new Set(other.map(x => HOMES.includes(x) ? 'homes' : BUILD[x].name.toLowerCase().replace(/([^s])$/, '$1s')))];
    out.push(`${nm.length > 4 ? nm.slice(0, 4).join(', ') + ' and more' : nm.join(', ')} (${c.r} tiles)`);
  }
  return out.length ? 'Keep away from ' + out.join('; ') : '';
}
function keptAwake(b) { return !!(R.noisy && R.noisy.includes(b) && isNightHour(hourNow())); }
function markerNote(b) {
  if (keptAwake(b)) return "Can't sleep: a night crew is working nearby";
  if (b.prog >= 1 && !b.conn && b.type !== 'rubble') return 'No road link to the station';
  return '';
}
function notify(text, kind) { UI.toast(text, kind); log(text, kind); }
function log(t, k) { if (!G) return; G.log.push({ m: G.month, t, k: k || 'info' }); if (G.log.length > 60) G.log.shift(); }

// ---- tiny sound effects ----
let AC = null;
function initAudio() { try { AC = AC || new (window.AudioContext || window.webkitAudioContext)(); } catch (e) { AC = null; } }
function sfx(name) {
  if (!AC || !UI.sound) return;
  try {
    const now = AC.currentTime;
    const tone = (f, t0, dur, type = 'square', vol = 0.05) => {
      const o = AC.createOscillator(), g = AC.createGain(); o.type = type; o.frequency.setValueAtTime(f, now + t0);
      g.gain.setValueAtTime(vol, now + t0); g.gain.exponentialRampToValueAtTime(0.0008, now + t0 + dur);
      o.connect(g).connect(AC.destination); o.start(now + t0); o.stop(now + t0 + dur + 0.02);
    };
    if (name === 'build') { tone(220, 0, 0.08); tone(330, 0.05, 0.08); }
    else if (name === 'done') { tone(523, 0, 0.1, 'triangle', 0.04); tone(784, 0.08, 0.14, 'triangle', 0.04); }
    else if (name === 'good') { tone(523, 0, 0.1, 'triangle'); tone(659, 0.09, 0.1, 'triangle'); tone(784, 0.18, 0.18, 'triangle'); }
    else if (name === 'alarm') { tone(196, 0, 0.18, 'sawtooth', 0.04); tone(165, 0.18, 0.25, 'sawtooth', 0.04); }
    else if (name === 'note') { tone(880, 0, 0.08, 'sine', 0.05); tone(1175, 0.07, 0.1, 'sine', 0.04); }
    else if (name === 'demolish') { tone(110, 0, 0.15, 'sawtooth', 0.05); tone(80, 0.06, 0.2, 'square', 0.04); }
  } catch (e) { }
}
