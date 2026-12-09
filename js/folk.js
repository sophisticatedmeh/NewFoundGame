'use strict';
// ---------- Townsfolk ----------
// A handful of regulars who stay for the whole game. Each has a face, a home, a job, two traits
// and a past. They make the requests, remember whether the mayor kept their word, post on the
// notice board, walk the streets on their own routines, marry, have children, move away or grow old.

const TRAITS = {
  gossip: { name: 'Gossip', desc: 'Posts on the notice board about everything.', chatty: 2.5 },
  grumpy: { name: 'Grumpy', desc: 'Always finds something to complain about.', bias: -12 },
  optimist: { name: 'Optimist', desc: 'Sees the bright side, even in a crisis.', bias: 12 },
  penny: { name: 'Penny-pincher', desc: 'Watches every tax rise like a hawk.', likes: ['taxdown'], hates: ['taxup'] },
  nightowl: { name: 'Night owl', desc: 'Out and about after dark.', walk: 'night', likes: ['bar', 'theatre', 'inn'] },
  sleeper: { name: 'Light sleeper', desc: 'Hates night crews and late saloons.', hates: ['noise', 'bar', 'stripclub'] },
  pious: { name: 'Churchgoer', desc: 'Frowns on saloons and vice.', hates: ['bar', 'stripclub', 'brewery'], likes: ['library', 'school'] },
  drinker: { name: 'Saloon regular', desc: 'Heads to the saloon most evenings.', walk: 'bar', likes: ['bar', 'brewery', 'inn'] },
  green: { name: 'Nature lover', desc: 'Loves parks, hates smoke.', walk: 'park', likes: ['park', 'plaza', 'wind', 'solar'], hates: ['factory', 'coal', 'sawmill', 'smoke'] },
  ambitious: { name: 'Go-getter', desc: 'Wants the town to grow big and rich.', likes: ['office', 'bank', 'factory', 'growth'] },
  homebody: { name: 'Homebody', desc: 'Rarely leaves the house.', walk: 'home' },
  booster: { name: 'Town booster', desc: 'Cheers every new building.', likes: ['*'] },
  worrier: { name: 'Worrier', desc: 'Frets about fire, crime and sickness.', likes: ['fire', 'police', 'clinic', 'hospital', 'courthouse'], hates: ['firebad', 'crime', 'sick'] },
  bookish: { name: 'Bookish', desc: 'Never far from a book.', walk: 'library', likes: ['library', 'school', 'university', 'museum'] },
};
const TRAIT_CLASH = [['grumpy', 'optimist'], ['nightowl', 'sleeper'], ['pious', 'drinker'], ['nightowl', 'homebody'], ['homebody', 'drinker']];
const STORIES = [
  'Came west after the mill back east burned down.', 'Ran a river ferry until the new bridge put it out of business.',
  'Won the train ticket here in a card game. Still not sure it was a win.', 'Left a big smoky city to breathe clean air.',
  'Third generation of a family of blacksmiths.', 'Arrived with one suitcase and a fiddle.', 'Taught school in the old country.',
  'Served in the border war and wants a quiet life now.', 'Followed a sweetheart out here. The sweetheart left; the dream stayed.',
  'Keeps bees and talks to them.', 'Was a cook on a riverboat for eleven years.', 'Lost the family farm to a flood.',
  'Writes a long letter home every Sunday.', 'Swears this town was their idea first.', 'Came for the silver rush, stayed for the bread.',
  'Once shook hands with the President of the Republic. Mentions it often.', 'Grew up in an orphanage and wants a big family.',
  'Paints the sunset every evening, badly.', 'Used to act on the stage. Still does, really.', 'Collects rocks and has opinions about them.',
  'Sold patent medicine from a wagon. Says it was mostly honest.', 'Can fix any clock, but never on time.', 'Walked here from the coast. On purpose.',
  'Had a shop in the capital until the landlord doubled the rent.',
];
const PET_PREF = {
  homes: ['families', 'booster'], water: ['workers', 'worrier'], power: ['workers', 'bookish'], food: ['families', 'penny'], jobs: ['workers', 'ambitious'],
  shops: ['business', 'ambitious'], health: ['families', 'worrier'], school: ['families', 'bookish'], park: ['greens', 'green'], fire: ['families', 'worrier'],
  police: ['business', 'worrier'], sewage: ['greens', 'worrier'], clean: ['greens', 'green'], taxes: ['workers', 'penny'], hospital: ['families', 'worrier'], stadium: ['workers', 'booster'],
};
const FOLK_MAX = 10;
const FOLK_SPR = {};

function ensureFolk() {
  if (!G) return;
  if (!G.folk) G.folk = [];
  if (!G.board) G.board = [];
  if (!G.folkNext) G.folkNext = 1;
  if (!G.folkTax) G.folkTax = Object.assign({}, G.taxes);
}
const folkById = id => G.folk && G.folk.find(f => f.id === id);
const folkHere = () => (G.folk || []).filter(f => f.here);
const hasTrait = (f, t) => f.traits.includes(t);
const folkLook = f => makeLook(f.seed, { age: f.old ? 'old' : 'adult', fem: f.fem });
function folkSprite(f) { return FOLK_SPR[f.id] || (FOLK_SPR[f.id] = personSprite(folkLook(f))); }
const folkFace = (f, cls = 'face') => `<img class="${cls}" src="${personPortrait(folkLook(f))}" alt="">`;
const first = f => f.name.split(' ')[0];
function dateLabel() { return `${MONTHS[G.month % 12]} ${calDay()}, Year ${Math.floor(G.month / 12) + 1}`; }
function folkTrust(f) {
  const bias = f.traits.reduce((a, t) => a + (TRAITS[t].bias || 0), 0);
  return clamp(Math.round((G.fap[f.faction] || 50) + bias + f.mem), 0, 100);
}
function folkLife(f, text) { f.life.unshift(`${MONTHS[G.month % 12]} Y${Math.floor(G.month / 12) + 1}: ${text}`); if (f.life.length > 8) f.life.pop(); }
function homesWithPeople() { return G.buildings.filter(b => BUILD[b.type].cap && b.res > 0 && b.prog >= 1); }

function folkJob(f) {
  const has = t => G.buildings.some(b => b.type === t && b.prog >= 1);
  if (f.old && Math.random() < 0.7) return pick(['Retired', 'Retired farmer', 'Retired seamstress', 'Retired sea captain', 'Grandparent']);
  const pool = [
    ['farm', 'Farmhand', 'workers'], ['factory', 'Factory hand', 'workers'], ['shop', 'Shopkeeper', 'business'], ['bar', 'Barkeep', 'workers'],
    ['school', 'Teacher', 'families'], ['clinic', 'Nurse', 'families'], ['hospital', 'Doctor', 'families'], ['office', 'Clerk', 'business'],
    ['bakery', 'Baker', 'families'], ['blacksmith', 'Blacksmith', 'workers'], ['sawmill', 'Sawyer', 'workers'], ['brewery', 'Brewer', 'workers'],
    ['post', 'Postmaster', 'business'], ['bank', 'Bank teller', 'business'], ['library', 'Librarian', 'greens'], ['inn', 'Innkeeper', 'business'],
    ['theatre', 'Actor', 'greens'], ['museum', 'Curator', 'greens'], ['courthouse', 'Lawyer', 'business'], ['park', 'Park keeper', 'greens'],
    ['police', 'Deputy', 'families'], ['fire', 'Firefighter', 'workers'], ['university', 'Professor', 'greens'],
    [null, 'Builder', 'workers'], [null, 'Carter', 'workers'], [null, 'Seamstress', 'families'], [null, 'Merchant', 'business'], [null, 'Beekeeper', 'greens'], [null, 'Painter', 'greens'],
  ].filter(([t]) => !t || has(t));
  const mine = pool.filter(p => p[2] === f.faction);
  if (hasTrait(f, 'drinker') && has('bar') && Math.random() < 0.4) return 'Barkeep';
  if (hasTrait(f, 'bookish') && has('library') && Math.random() < 0.5) return 'Librarian';
  return pick(mine.length && Math.random() < 0.8 ? mine : pool)[1];
}
function newFolk(opts = {}) {
  ensureFolk();
  const homes = homesWithPeople(); if (!homes.length) return null;
  const used = new Set(G.folk.map(f => f.name));
  const firsts = new Set(G.folk.filter(f => f.here).map(f => f.name.split(' ')[0])), lasts = new Set(G.folk.filter(f => f.here).map(f => f.name.split(' ')[1]));
  let name = randName(); for (let i = 0; i < 60 && (used.has(name) || firsts.has(name.split(' ')[0]) || lasts.has(name.split(' ')[1])); i++) name = randName();
  const traits = [];
  const keys = Object.keys(TRAITS);
  while (traits.length < 2) { const t = pick(keys); if (traits.includes(t) || TRAIT_CLASH.some(([a, b]) => (a === t && traits.includes(b)) || (b === t && traits.includes(a)))) continue; traits.push(t); }
  const old = opts.old ?? Math.random() < 0.15;
  const usedStories = new Set(G.folk.map(f => f.story));
  let story = pick(STORIES); for (let i = 0; i < 10 && usedStories.has(story); i++) story = pick(STORIES);
  const f = {
    id: G.folkNext++, name, seed: rndi(1, 99999), fem: Math.random() < 0.5, old, years: old ? rndi(64, 79) : rndi(20, 52), faction: pickFaction(),
    traits, story, job: '', home: pick(homes).id, mem: 0, kept: 0, broken: 0, here: true, partner: null, kids: 0, since: nowM(), life: [], gone: null,
  };
  f.job = folkJob(f);
  G.folk.push(f);
  folkLife(f, 'Arrived in town');
  return f;
}

// ---- notice board ----
function boardPost(f, text, mood = 0, tag = null) {
  ensureFolk(); if (!f) return;
  const share = (S.shares && S.shares[f.faction]) || 0.25, agree = clamp(0.5 + mood * 0.25 + ((G.fap[f.faction] || 50) - 50) / 200, 0.05, 1);
  const nods = Math.max(0, Math.round((S.pop || 0) * share * agree * rnd(0.12, 0.4)));
  G.board.unshift({ who: f.id, text, nods, when: dateLabel(), mood, tag });
  if (G.board.length > 40) G.board.pop();
  f.lastPost = nowM();
  UI.boardNew = (UI.boardNew || 0) + 1;
  if (typeof UI.refreshBoard === 'function') UI.refreshBoard();
}
// the regular most likely to speak up about a tag: someone who loves or hates it, or a gossip
function posterFor(tag, opts = {}) {
  const pool = folkHere().filter(f => !opts.not || f.id !== opts.not);
  if (!pool.length) return null;
  let best = null, bs = -1e9;
  for (const f of pool) {
    let s = Math.random() * 2;
    for (const t of f.traits) {
      const T = TRAITS[t];
      if (T.likes && (T.likes.includes(tag) || (T.likes.includes('*') && opts.built))) s += 3;
      if (T.hates && T.hates.includes(tag)) s += 3.5;
      if (T.chatty) s += 1.2;
    }
    if (opts.faction && f.faction === opts.faction) s += 2.5;
    if (f.lastPost != null && nowM() - f.lastPost < 0.12) s -= 3.5;
    if (s > bs) { bs = s; best = f; }
  }
  return best;
}
const feels = (f, tag) => f.traits.some(t => TRAITS[t].hates && TRAITS[t].hates.includes(tag)) ? -1 : f.traits.some(t => TRAITS[t].likes && (TRAITS[t].likes.includes(tag) || TRAITS[t].likes.includes('*'))) ? 1 : 0;

const BUILT_LINES = {
  house: ['New neighbours moving in down the road. I baked a pie.', ''],
  bakery: ['Fresh bread in town! I may never cook again.', ''],
  bar: ['First round at the new saloon is on me. Well, the second round.', 'A saloon. In our town. Heaven help us.'],
  stripclub: ['Finally, a bit of excitement around here.', 'That new club is a disgrace. Think of the children!'],
  brewery: ['A brewery! This town finally has its priorities straight.', 'The whole street smells of malt now. All day.'],
  school: ['A proper school! The little ones start on Monday.', ''],
  library: ['The library is open. I have already borrowed nine books.', ''],
  clinic: ['A real doctor at last. My knee thanks the mayor.', ''],
  hospital: ['A hospital! I can stop worrying. A little.', ''],
  fire: ['Fire station is up. I sleep easier already.', ''],
  police: ['A sheriff in town. Things will be calmer now.', ''],
  courthouse: ['A courthouse. Now we can sue each other properly.', ''],
  park: ['New park! Picnic on Sunday, everyone welcome.', ''],
  plaza: ['Meet me by the new fountain at noon!', ''],
  factory: ['A factory means jobs. Good jobs.', 'Another smokestack. Wonderful. Just wonderful.'],
  coal: ['Cheap power at last.', 'That coal plant will choke us all.'],
  sawmill: ['A sawmill! Planks for everyone.', 'The sawmill whines from dawn to dusk.'],
  office: ['An office tower! We are a real city now.', ''],
  bank: ['A bank. I shall open an account and feel important.', ''],
  post: ['A post office! My letters home will finally arrive this year.', ''],
  inn: ['The new inn is already full of travellers. Good for trade.', ''],
  theatre: ['Opening night at the theatre! Wear your best hat.', ''],
  museum: ['The museum has a stuffed bear. Ten out of ten.', ''],
  stadium: ['A sports field! Come on, you townsfolk!', ''],
  university: ['A university in our little town. Who would have thought it?', ''],
  wind: ['Look at that turbine spin. Clean power.', ''],
  solar: ['Power from sunshine. What will they think of next?', ''],
  watertower: ['Water pressure like a waterfall. Bless that tower.', ''],
  sewage: ['The ditches no longer smell. Small mercies.', ''],
  manor: ['Someone very rich is moving into the new manor.', 'A manor for the rich, while families live in tents.'],
};
function folkBuilt(b) {
  ensureFolk(); b.doneAt = nowM();
  const L = BUILT_LINES[b.type]; if (!L) return;
  const firstOne = G.buildings.filter(x => x.type === b.type && x.prog >= 1).length === 1;
  if (!firstOne && Math.random() < 0.85) return;
  const f = posterFor(b.type, { built: true }); if (!f) return;
  const mood = feels(f, b.type);
  if (mood < 0 && L[1]) boardPost(f, L[1], -1);
  else if (L[0] && (mood > 0 || Math.random() < 0.6)) boardPost(f, L[0], 1);
}
function folkFire(b, what) {
  const f = posterFor('firebad'); if (!f) return;
  const n = BUILD[b.type].name.toLowerCase();
  if (what === 'start') boardPost(f, pick([`Smoke over the ${n}! Everyone grab a bucket!`, `The ${n} is on fire! Where is the fire wagon?`]), -1);
  else if (what === 'saved') boardPost(f, `Hats off to the fire crew. They saved the ${n}.`, 1);
  else boardPost(f, `The ${n} is gone. Just ash and a chimney left standing.`, -1);
}
function folkDecision(d, c, fx) {
  const fac = fx.fac || {}; let fid = null, v = 0;
  for (const k in fac) if (Math.abs(fac[k]) > Math.abs(v)) { v = fac[k]; fid = k; }
  if (!fid && fx.approval) v = fx.approval;
  if (!v || Math.random() < 0.35) return;
  const f = posterFor('decision', { faction: fid }); if (!f) return;
  const what = c.label.replace(/\.$/, '');
  boardPost(f, v > 0 ? pick([`"${what}." About time somebody listened.`, `Good call by the mayor: ${what.toLowerCase()}.`]) : pick([`"${what}"? Nobody asked us.`, `${what}. I will remember that on election day.`]), v > 0 ? 1 : -1);
}

// ---- requests ----
function folkForPetition(key) {
  const pool = folkHere().filter(f => !G.petitions.some(p => p.folk === f.id));
  if (!pool.length) return null;
  const pref = PET_PREF[key] || [];
  let best = null, bs = -1e9;
  for (const f of pool) { const s = Math.random() * 2 + (pref.includes(f.faction) ? 2 : 0) + (f.traits.some(t => pref.includes(t)) ? 3 : 0); if (s > bs) { bs = s; best = f; } }
  return best;
}
function folkPromise(p, kept, def) {
  const f = p.folk && folkById(p.folk);
  for (const o of folkHere()) o.mem = clamp(o.mem + (kept ? 2 : -2), -40, 40);
  if (!f) return;
  if (kept) { f.kept++; f.mem = clamp(f.mem + 14, -40, 40); folkLife(f, `The mayor did what they asked: ${def.task.toLowerCase()}`); boardPost(f, pick([`I asked the mayor to ${def.task.toLowerCase()}. It's done. Credit where it's due.`, `Promise kept: ${def.task.toLowerCase()}. Thank you, Mayor.`]), 1); }
  else { f.broken++; f.mem = clamp(f.mem - 20, -40, 40); folkLife(f, `Was ignored: ${def.task.toLowerCase()}`); boardPost(f, pick([`Asked the mayor to ${def.task.toLowerCase()}. Heard nothing back. Remember that come election day.`, `So much for "${def.task.toLowerCase()}". Talk is cheap.`]), -1); }
}

// ---- every game day ----
function folkDaily() {
  ensureFolk();
  const here = folkHere();
  // newcomers: about one regular per 18 citizens, up to ten
  const target = Math.min(FOLK_MAX, Math.floor(S.pop / 18) + (S.pop > 0 ? 2 : 0));
  if (here.length < target && Math.random() < (here.length < 2 ? 1 : 0.35)) {
    const f = newFolk();
    if (f && G.folk.length > 2) boardPost(f, pick([`Just stepped off the train. ${pick(['Smaller than the posters said.', 'Bigger than I expected!', 'Where does one buy a hat around here?'])}`, `Hello, ${G.cityName}! ${f.story}`, `New in town. ${f.job === 'Retired' ? 'Looking for a good bench.' : 'Looking for work as a ' + f.job.toLowerCase() + '.'}`]), 1);
  }
  for (const f of here) {
    f.mem *= 0.98;
    const home = G.buildings.find(b => b.id === f.home);
    if (!home || !BUILD[home.type].cap || home.res <= 0) {
      const homes = homesWithPeople();
      if (homes.length) { f.home = pick(homes).id; folkLife(f, 'Moved house'); }
      else folkLeave(f, 'had nowhere to live');
    }
  }
  // unhappy regulars give up and leave
  for (const f of folkHere()) {
    f.low = folkTrust(f) < 25 ? (f.low || 0) + 1 : 0;
    if (f.low === 4) boardPost(f, pick(['Thinking about leaving town. Somebody give me a reason to stay.', 'Looked at train times today. Just looking.']), -1);
    if (f.low >= 8 && Math.random() < 0.15) folkLeave(f, 'lost faith in the town');
  }
  if (Math.random() < 0.14) lifeEvent();
  if (Math.random() < 0.4) conditionPost();
}
function folkLeave(f, why) {
  f.here = false; f.gone = 'left'; folkLife(f, `Left town: ${why}`);
  boardPost(f, why === 'had nowhere to live' ? `No room for us here any more. Goodbye, ${G.cityName}.` : pick([`We're packing up. This town isn't what we hoped. Goodbye.`, `Leaving on the morning train. I gave this place my best years.`]), -1);
  if (f.partner) { const p = folkById(f.partner); if (p && p.here) { p.here = false; p.gone = 'left'; folkLife(p, `Left town with ${first(f)}`); } }
}
function lifeEvent() {
  const here = folkHere(); if (!here.length) return;
  const r = Math.random();
  const singles = here.filter(f => !f.partner && !f.old);
  if (r < 0.25 && singles.length >= 2) {
    const a = pick(singles), b = pick(singles.filter(x => x !== a));
    a.partner = b.id; b.partner = a.id; b.home = a.home;
    folkLife(a, `Married ${b.name}`); folkLife(b, `Married ${a.name}`);
    boardPost(pick([a, b]), `${first(a)} and ${first(b)} are getting married on Saturday! Everyone is invited. Bring a chair.`, 1);
    return;
  }
  const couples = here.filter(f => f.partner && !f.old && f.kids < 3 && f.id < f.partner);
  if (r < 0.45 && couples.length) {
    const a = pick(couples), b = folkById(a.partner); const baby = pick(FIRST);
    a.kids++; if (b) b.kids++;
    folkLife(a, `Welcomed baby ${baby}`); if (b) folkLife(b, `Welcomed baby ${baby}`);
    boardPost(a, `Welcome to the world, little ${baby}! Nobody in our house will sleep for a year.`, 1);
    return;
  }
  const elders = here.filter(f => f.old && f.years >= 72);
  if (r < 0.5 && elders.length && Math.random() < 0.5) {
    const f = pick(elders); f.here = false; f.gone = 'died'; f.natural = true; folkLife(f, 'Passed away peacefully');
    const o = posterFor('funeral', { not: f.id });
    if (o) boardPost(o, `${f.name} passed away last night. ${f.story.replace(/\.$/, '')}. We'll miss them.`, -1);
    if (f.partner) { const p = folkById(f.partner); if (p) { folkLife(p, `Lost ${first(f)}`); p.partner = null; } }
    return;
  }
  if (r < 0.62) {
    const f = pick(here); const job = folkJob(f);
    if (job !== f.job) { folkLife(f, `Became a ${job.toLowerCase()}`); boardPost(f, `Starting a new job tomorrow: ${job.toLowerCase()}. Wish me luck!`, 1); f.job = job; }
    return;
  }
  const f = pick(here); f.years++; folkLife(f, `Turned ${f.years}`);
  if (hasTrait(f, 'gossip') || Math.random() < 0.4) boardPost(f, `Turning ${f.years} today. ${f.old ? 'Still the fastest walker on my street.' : 'Cake at mine, bring your own fork.'}`, 1);
}
// what the regulars grumble or cheer about, based on how the town is doing
function conditionPost() {
  const s = S; if (!folkHere().length) return;
  const opts = [];
  const t = G.taxes, o = G.folkTax;
  if (t.res > o.res) opts.push(['taxup', -1, `Home tax up to ${t.res}%? My purse is already empty.`]);
  if (t.res < o.res) opts.push(['taxdown', 1, `Home tax down to ${t.res}%. I might even buy a second hat.`]);
  G.folkTax = Object.assign({}, t);
  const P = (tag, mood, lines) => opts.push([tag, mood, pick(lines)]);
  if (s.wr < 0.95) P('water', -1, ['No water from the tap again. I washed my face in the horse trough.', 'Bucket in one hand, empty well in the other. Lovely.', 'We need more water, Mayor. The pumps cough dust.']);
  if (s.pr < 0.95) P('power', -1, ['Lights went out mid-supper. We ate by candle. Romantic, but no.', 'The power cut out again. Third time this week.']);
  if (s.unemp > 0.1) P('jobs', -1, [`Still looking for work. ${Math.round(s.unemp * 100)}% of us are.`, 'Knocked on every door in town today. Nobody is hiring.', 'Idle hands, empty plates. We need jobs.']);
  if (s.freeHousing < 0 || G.camp > 4) P('homes', -1, ['Families are sleeping in tents by the station. We need homes.', 'Three families in one cottage on our street. It’s a squeeze.']);
  if (s.crime > 0.08) P('crime', -1, ['Someone stole my washing off the line. The whole line.', 'Locked my door for the first time since we came here.']);
  if (s.pollution > 0.9) P('smoke', -1, ['The air tastes of coal. My washing comes in grey.', 'Can’t see the hills for smoke today.']);
  if (s.illness > 0.08) P('sick', -1, ['Half my street has a cough. Is it the water?', 'The doctor is run off their feet. Everyone is sick.']);
  if (G.cw && G.cw.noise > 0.3) P('noise', -1, ['Hammering all night again. Some of us work days, Mayor!', 'Night crews sawing under my window. At 3 in the morning.']);
  if (s.foodDeficit > 0.2) P('food', -1, ['Bread costs a fortune. We skipped supper again.', 'Imported potatoes at gold prices. Plant a farm, somebody.']);
  if (s.pop > 40 && s.pop > s.expected) P('growth', 1, [`New faces every week. ${G.cityName} is going places!`, 'Counted four new wagons on the road today.']);
  if (s.cov.leisure > 0.7) P('park', 1, ['Lovely evening in the park. Ducks were in fine form.', 'Sunday picnic, sunshine, no complaints.']);
  if (s.unemp < 0.04 && s.pop > 30) P('jobs', 1, ['Everyone on my street has work. Can’t remember the last time that happened.']);
  // the same subject is not raised again until a few other things have been said
  const recent = G.board.slice(0, 6).map(p => p.tag);
  const fresh = opts.filter(o2 => !recent.includes(o2[0]));
  if (!fresh.length || Math.random() < 0.3) { chatter(); return; }
  const [tag, mood, text] = pick(fresh);
  const f = posterFor(tag); if (!f) return;
  boardPost(f, text, mood, tag);
}
const CHATTER = {
  gossip: ['Did you hear who was seen leaving the saloon at dawn? I could not possibly say.', 'Somebody painted their door purple. Bold choice.', 'The baker and the blacksmith are not speaking. Ask me why.'],
  grumpy: ['Too many people walking on my side of the road.', 'In my day we did not need a fountain to be happy.', 'The birds are too loud this morning.'],
  optimist: ['What a morning! Even the mud looks nice today.', 'I love this town. That is all. Carry on.'],
  penny: ['Found a coin in the road. Best day this month.', 'Why is everything a penny more than last week?'],
  nightowl: ['The stars out here are something else.', 'Anyone else up? No? Just me and the owls, then.'],
  sleeper: ['Who is whistling at 3 in the morning? I know where you live.'],
  pious: ['Sunday service at nine. Wear something clean.', 'Be kind to the newcomers. We were all new once.'],
  drinker: ['Quiz night at the saloon! Prize is a pickled egg.', 'Lost my hat at the saloon. If found, it is mine.'],
  green: ['Saw a fox by the river this morning. Leave it be!', 'Plant a tree today. Your grandchildren will thank you.'],
  ambitious: ['This town could be a city. A real city. With trams!', 'Looking for partners for a new venture. Serious offers only.'],
  homebody: ['Made soup. Not going out. Lovely.', 'Rearranged my furniture again.'],
  booster: [`${'{city}'} is the finest town on the frontier and I will fight anyone who disagrees.`, 'Tell your cousins back east to come out here!'],
  worrier: ['Does anyone else check the stove three times before bed?', 'That cloud looks like rain. Or a fire. Probably rain.'],
  bookish: ['Finished a novel about a lighthouse. I am not all right.', 'The library needs more shelves. And more books. And more library.'],
};
function chatter() {
  const pool = folkHere(); if (!pool.length) return;
  const f = pick(pool.filter(x => hasTrait(x, 'gossip')).concat(pool));
  const t = pick(f.traits); const line = pick(CHATTER[t] || CHATTER.optimist).replace('{city}', G.cityName);
  if (G.board.slice(0, 15).some(p => p.text === line)) return;
  boardPost(f, line, TRAITS[t].bias < 0 ? -1 : 0);
}

// ---- out on the street ----
// spawn a regular near their home when their routine says they would be out
function folkWalker() {
  const h = hourNow(), night = isNightHour(h);
  const out = folkHere().filter(f => !R.agents.some(a => a.folk === f.id));
  const cands = out.filter(f => {
    const w = f.traits.map(t => TRAITS[t].walk).find(Boolean);
    if (w === 'home') return Math.random() < 0.15;
    if (w === 'night') return night || Math.random() < 0.3;
    return !night || (w === 'bar' && h < 23 && h >= 18);
  });
  if (!cands.length) return null;
  const f = pick(cands), home = G.buildings.find(b => b.id === f.home);
  const tile = home ? roadBeside(home) : null; if (!tile) return null;
  return { f, tile };
}
function roadBeside(b) {
  const out = [];
  for (let x = b.x - 1; x <= b.x + b.w; x++) for (let y = b.y - 1; y <= b.y + b.h; y++) {
    if (x >= b.x && x < b.x + b.w && y >= b.y && y < b.y + b.h) continue;
    if ((x === b.x - 1 || x === b.x + b.w) && (y === b.y - 1 || y === b.y + b.h)) continue;
    if (!world.inb(x, y)) continue; const k = world.i(x, y);
    if (world.road[k] && world.conn[k]) out.push([x, y]);
  }
  return out.length ? pick(out) : null;
}
// where a walker heads: work in the morning, school or the park for children, shops and saloons in the evening, home at night
function pickGoal(a) {
  const h = hourNow(), kid = a.spr.look.age === 'kid', f = a.folk && folkById(a.folk);
  let types;
  const w = f && f.traits.map(t => TRAITS[t].walk).find(Boolean);
  if (w === 'bar' && h >= 17) types = ['bar', 'inn', 'brewery'];
  else if (w === 'park') types = ['park', 'plaza'];
  else if (w === 'library') types = ['library', 'museum', 'school'];
  else if (kid && G.flags.childLabour && h >= 6 && h < 19) types = ['factory', 'sawmill', 'blacksmith', 'brewery', 'farm']; // to the mills, not the school
  else if (kid) types = h < 15 ? ['school', 'park'] : ['park', 'plaza', 'house'];
  else if (h >= 6 && h < 10) types = ['farm', 'shop', 'factory', 'office', 'bakery', 'sawmill', 'blacksmith', 'post', 'bank', 'clinic', 'school'];
  else if (h >= 10 && h < 17) types = ['shop', 'bakery', 'park', 'plaza', 'post', 'bank', 'library', 'market', 'museum', 'clinic'];
  else if (h >= 17 && h < 23) types = ['bar', 'theatre', 'inn', 'plaza', 'park', 'shop', 'stripclub'];
  else types = ['house', 'rowhouse', 'boarding', 'apartment'];
  const near = G.buildings.filter(b => types.includes(b.type) && b.prog >= 1 && Math.abs(b.x - a.tx) + Math.abs(b.y - a.ty) < 30);
  if (!near.length) return null;
  const b = pick(near), t = roadBeside(b);
  return t ? { x: t[0], y: t[1], b: b.id } : null;
}

// ---- speech ----
const SAY = {
  bakery: ['Smells like fresh bread!', 'One loaf. Maybe two.'], bar: ['One more round!', 'Who\'s buying?'], shop: ['Nails, flour and a new hat.', 'They\'re out of pickles again.'],
  factory: ['*cough*', 'Smoky today.'], coal: ['*cough cough*', 'My eyes sting.'], park: ['Lovely day for it.', 'Look, ducks!'], plaza: ['Meet you by the fountain.', 'I threw in a coin. Wish granted?'],
  school: ['Homework again...', 'I got a gold star!'], clinic: ['Just a check-up.', 'Doctor says I\'ll live.'], hospital: ['Visiting my aunt.', 'Get well soon, Grandpa.'],
  police: ['Morning, Deputy.', 'I didn\'t do it!'], fire: ['Hope they never need to ride out.'], townhall: ['The mayor works too hard. Or not enough.', 'I should write a strongly worded letter.'],
  theatre: ['Two tickets for tonight!', 'To be, or... what was it?'], museum: ['Is that a real bear?', 'Very old. Very dusty.'], library: ['Shh!', 'Overdue again...'],
  bank: ['Saving up for a cow.', 'Interest! How interesting.'], inn: ['Rooms are full of travellers.', 'Best stew west of the river.'], post: ['A letter from home!', 'Stamps went up again.'],
  sawmill: ['Mind the sawdust.', 'Timber!'], blacksmith: ['Clang, clang, clang.', 'Need a horseshoe fixed.'], farm: ['Good crop this year.', 'Corn as high as my hat.'],
  brewery: ['Smells like Saturday.', 'Hops and hope.'], stripclub: ['Don\'t tell my mother.'], stadium: ['Come on, you lot!', 'What a match!'], university: ['Exams next week. Help.'],
  chapel: ['Did you hear the bell?'], courthouse: ['Order in the court!'], manor: ['Fancy curtains.', 'Must be nice.'], watertower: ['Tallest thing in town.'], wind: ['Whoosh.'],
};
const TRAIT_SAY = { grumpy: ['Hmph.', 'Kids these days.'], optimist: ['What a day!', 'Love this town!'], gossip: ['Did you hear?', 'You didn\'t hear it from me...'], penny: ['Too expensive.'], worrier: ['Is that smoke?'], booster: ['Best town on the frontier!'], nightowl: ['Nice and quiet now.'], bookish: ['Just one more chapter.'] };
function sayLine(a) {
  const f = a.folk && folkById(a.folk), h = hourNow(), night = isNightHour(h), kid = a.spr.look.age === 'kid';
  // what the mayor chose shows up in what people say
  if (kid && G.flags.childLabour && !night && Math.random() < 0.6) return pick(['My hands hurt.', "Foreman says I'm quick.", 'I miss school.', 'Twelve hours today.', 'Ma needs my wage.']);
  if (!kid && G.flags.manualSewer && Math.random() < 0.08) return pick(['My brother works the sewers. He coughs all night.', 'Sewer crew walked past. You can smell them a street away.']);
  if (!kid && (G.graves || 0) > 0 && Math.random() < 0.05) return pick(['Walked past the graves by the station today.', 'Somebody left flowers on the new graves.']);
  if (!kid && G.flags.turnedAway && Math.random() < 0.04) return 'Do you think about the ones we turned away?';
  // the laws you signed, in their words
  const LAW_SAY = [
    ['long_day', 0.06, ['Twelve hours. My back is done.', 'Home after dark again.', 'Saw the sun once today. Through a window.']],
    ['scrip', 0.05, ['Paid in paper again.', 'Scrip buys half what a dollar does.']],
    ['debt_work', 0.05, ['Owe a dollar, lose a month.', 'They marched the Pikes off to the mill this morning.']],
    ['lease_commons', 0.05, ['Used to picnic there. Now it is a lumber yard.', 'Private yard. Keep out. In our own park.']],
    ['company_charter', 0.07, ['Rent is due to the mill now.', 'The company owns my house, my job and my mayor.']],
    ['common_table', 0.05, ['Stew at the common table tonight.', 'Nobody on our street went to bed hungry.']],
    ['town_service', 0.04, ['My two days on the new road. Done!', 'Service tomorrow. Bring gloves.']],
    ['ration_book', 0.05, ['Same ration as the banker. Fair is fair.', 'Lost my ration book. Please let someone find it.']],
    ['wardens', 0.06, ['Careful. The warden is listening.', 'Do not say that so loud.', 'Who reported the Abells?']],
    ['common_ward', 0.07, ['I just want to see my sister.', 'They stamp your papers to buy a train ticket now.', 'Nobody leaves. Nobody.']],
  ];
  if (!kid) for (const [id, p, lines] of LAW_SAY) if (hasLaw(id) && Math.random() < p) return pick(lines);
  if (f && Math.random() < 0.3) { const t = f.traits.find(x => TRAIT_SAY[x]); if (t) return pick(TRAIT_SAY[t]); }
  const near = new Map();
  for (let y = a.ty - 3; y <= a.ty + 3; y++) for (let x = a.tx - 3; x <= a.tx + 3; x++) {
    if (!world.inb(x, y)) continue; const id = world.bid[world.i(x, y)]; if (!id) continue;
    const b = G.buildings.find(q => q.id === id); if (b) near.set(b.id, b);
  }
  const bs = [...near.values()];
  const site = bs.find(b => b.prog < 1 && b.type !== 'rubble' && !b.waiting);
  if (site && Math.random() < 0.5) return night ? 'Hammering at this hour?!' : pick(['What are they building?', 'Mind the scaffolding.']);
  const fresh = bs.find(b => b.doneAt != null && nowM() - b.doneAt < 0.05 && b.prog >= 1);
  if (fresh) return `A new ${BUILD[fresh.type].name.toLowerCase()}!`;
  const burning = bs.find(b => b.burn > 0); if (burning) return 'FIRE! Fetch water!';
  if (S.wr < 0.95 && Math.random() < 0.3) return 'Taps are dry again.';
  if (S.freeHousing < 0 && Math.random() < 0.2) return 'Sleeping in a tent tonight...';
  const known = bs.filter(b => SAY[b.type] && b.prog >= 1 && (b.type !== 'bar' || night || h >= 17));
  if (known.length) { const b = pick(known); if (a.spr.look.age === 'kid' && b.type === 'bar') return null; return pick(SAY[b.type]); }
  return null;
}

// ---- decisions about people you know ----
// A decision can cast roles from your regulars: d.cast = { role: { score(f), job, old, fem } }.
// Its text then names them with {role}, {role.first} or {role.job}. If nobody fits, a stranger with a
// name stands in, so the story still reads; only real regulars remember and react.
// d.castFrom = 'other_id' shares the cast of an earlier decision (follow-ups).
function castFor(d) {
  G.cast = G.cast || {};
  const id = d.castFrom || d.id, spec = Object.assign({}, (d.castFrom && (DECISIONS.find(x => x.id === d.castFrom) || {}).cast) || {}, d.cast || {});
  const c = G.cast[id] = G.cast[id] || {};
  // nobody plays two parts: a regular already in another story is left out, and a stranger takes the role instead
  const taken = new Set(Object.values(G.cast).flatMap(x => Object.values(x)).map(r => r.folk).filter(Boolean));
  for (const role in spec) {
    if (c[role] && (!c[role].folk || (folkById(c[role].folk) || {}).here)) continue;
    const s = spec[role];
    let best = null, bs = -1e9;
    for (const f of folkHere()) {
      if (taken.has(f.id)) continue;
      const sc = (s.score ? s.score(f) : 0) + Math.random();
      if (sc > bs) { bs = sc; best = f; }
    }
    if (best && bs >= (s.min ?? 0)) {
      c[role] = { folk: best.id }; taken.add(best.id);
      // a role that is a job (the teacher, the nurse): the regular takes it on, so the story and their card agree
      if (s.becomes && !s.becomes.test(best.job)) { const j = s.job.charAt(0).toUpperCase() + s.job.slice(1); best.job = j; folkLife(best, `Became the town's ${s.job}`); }
    }
    else { const fem = s.fem ?? Math.random() < 0.5; c[role] = { name: randName(fem), job: s.job || '', fem, old: !!s.old }; }
  }
  return castOf(id);
}
// the cast of a decision, with each role resolved to a folk (if still in town) and a display name
function castOf(id) {
  const c = (G.cast || {})[id]; if (!c) return null;
  const out = {};
  for (const role in c) {
    const r = c[role], f = r.folk && folkById(r.folk);
    out[role] = f ? { folk: f, name: f.name, job: f.job.toLowerCase(), fem: f.fem } : { name: r.name || role, job: r.job || '', fem: r.fem, old: r.old };
  }
  return out;
}
function fillCast(str, cast) {
  if (!str || !cast) return str;
  return str.replace(/\{(\w+)(?:\.(first|job))?\}/g, (m, role, part) => {
    const r = cast[role]; if (!r) return m;
    return part === 'first' ? r.name.split(' ')[0] : part === 'job' ? r.job : r.name;
  });
}
// what a choice does to the people in it: { role: { mem, post, life, job, leave, die } }
function castEffects(spec, cast) {
  if (!spec || !cast) return;
  for (const role in spec) {
    const r = cast[role], e = spec[role]; if (!r || !r.folk || !r.folk.here) continue;
    const f = r.folk;
    if (e.mem) f.mem = clamp(f.mem + e.mem, -40, 40);
    if (e.job) f.job = e.job;
    if (e.life) folkLife(f, fillCast(e.life, cast));
    if (e.post) boardPost(f, fillCast(e.post, cast), Math.sign(e.mem || 0) || -1);
    if (e.die) { f.here = false; f.gone = 'died'; folkLife(f, fillCast(e.die, cast)); }
    else if (e.leave) folkLeave(f, fillCast(e.leave, cast));
  }
}
// A speaker in a decision card can be a cast role: '{teacher}, teacher' shows that regular's face.
function castSpeaker(label, cast) {
  const m = /\{(\w+)/.exec(label), r = m && cast && cast[m[1]];
  const name = fillCast(label, cast);
  if (r && r.folk) return { name, face: folkFace(r.folk, 'vface') };
  if (r) return { name, face: `<img class="vface" src="${personPortrait(makeLook(strHash(r.name), { fem: r.fem, age: r.old ? 'old' : 'adult' }))}" alt="">` };
  return { name, face: null };
}
