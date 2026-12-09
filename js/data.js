'use strict';
// ---------- Buildings ----------
// cost: build price · upkeep: monthly · jobs: workers employed · cap: residents
const BUILD = {
  road: { name: 'Road', cat: 'roads', w: 1, h: 1, cost: 15, upkeep: 0.3, icon: 'road', desc: 'Every building must touch a road that links back to the railway station. Drag to lay a line. Crossing water builds a bridge ($90 a tile).' },
  house: { name: 'Cottage', cat: 'housing', w: 2, h: 2, cost: 300, upkeep: 2, cap: 6, days: 8, icon: 'home', desc: 'Home for 6 settlers. Grows into a two-storey townhouse (12) when the street has good services and clean air.' },
  apartment: { name: 'Apartments', cat: 'housing', w: 2, h: 2, cost: 1800, upkeep: 18, cap: 30, power: 8, days: 20, icon: 'home', unlock: { pop: 130 }, desc: 'Dense housing for 30. Needs more services nearby to keep tenants happy.' },
  farm: { name: 'Farm', cat: 'work', w: 3, h: 3, cost: 600, upkeep: 10, jobs: 8, food: 45, days: 10, icon: 'wheat', desc: 'Grows 45 food a month. Each citizen eats 0.25. Surplus is exported; shortfalls are imported at a premium.' },
  shop: { name: 'General Store', cat: 'work', w: 2, h: 2, cost: 700, upkeep: 6, jobs: 6, shop: 1600, days: 10, icon: 'bag', desc: 'Turns citizen spending into commercial tax. Citizens get upset when there are too few shops.' },
  factory: { name: 'Factory', cat: 'work', w: 3, h: 3, cost: 2200, upkeep: 30, jobs: 25, goods: 70, power: 25, pollution: { r: 7, v: 3 }, days: 18, icon: 'job', desc: 'Many jobs and goods to tax, but it pollutes the air around it, which hurts nearby homes and health.' },
  office: { name: 'Office Tower', cat: 'work', w: 2, h: 2, cost: 4200, upkeep: 40, jobs: 30, office: 3200, power: 15, days: 24, icon: 'job', unlock: { pop: 160, edu: 0.5 }, desc: 'Clean, high-paying jobs. Needs an educated city (half the city covered by schools).' },
  clinic: { name: 'Clinic', cat: 'services', w: 2, h: 2, cost: 1500, upkeep: 60, jobs: 5, service: 'health', radius: 10, capacity: 250, days: 12, icon: 'cross', desc: 'Basic healthcare for homes within reach. Treats up to 250 people.' },
  hospital: { name: 'Hospital', cat: 'services', w: 3, h: 3, cost: 6000, upkeep: 220, jobs: 22, service: 'health', radius: 16, capacity: 1200, power: 20, days: 24, icon: 'cross', unlock: { pop: 160 }, desc: 'Large reach, treats up to 1,200 people and cuts disease hard.' },
  school: { name: 'School', cat: 'services', w: 3, h: 2, cost: 2500, upkeep: 90, jobs: 9, service: 'education', radius: 14, capacity: 500, days: 16, icon: 'book', desc: 'Educated citizens earn higher wages, so they pay more tax. Unlocks office towers.' },
  police: { name: 'Police Station', cat: 'services', w: 2, h: 2, cost: 2000, upkeep: 80, jobs: 8, service: 'safety', radius: 14, capacity: 900, days: 12, icon: 'shield', desc: 'Lowers crime in its area.' },
  fire: { name: 'Fire Station', cat: 'services', w: 2, h: 2, cost: 1800, upkeep: 70, jobs: 6, service: 'fire', radius: 14, capacity: 99999, days: 12, icon: 'flame', desc: 'Buildings out of reach of a fire station can burn down.' },
  park: { name: 'Park', cat: 'leisure', w: 2, h: 2, cost: 500, upkeep: 10, service: 'leisure', radius: 10, capacity: 99999, clean: 1, days: 6, icon: 'tree', desc: 'Leisure for nearby homes and slightly cleaner air.' },
  stadium: { name: 'Sports Field', cat: 'leisure', w: 3, h: 3, cost: 5000, upkeep: 110, jobs: 10, service: 'leisure', radius: 19, capacity: 99999, days: 20, icon: 'tree', unlock: { pop: 220 }, desc: 'A big leisure boost across a wide area.' },
  well: { name: 'Water Well', cat: 'utilities', w: 1, h: 1, cost: 250, upkeep: 5, water: 50, days: 4, icon: 'drop', desc: 'Supplies water for 50 people. Cheap, small and simple.' },
  watertower: { name: 'Water Tower', cat: 'utilities', w: 2, h: 2, cost: 1500, upkeep: 35, jobs: 2, water: 420, days: 14, icon: 'drop', unlock: { pop: 50 }, desc: 'Supplies water for 420 people.' },
  wind: { name: 'Wind Turbine', cat: 'utilities', w: 1, h: 1, cost: 900, upkeep: 12, power: -70, days: 8, icon: 'bolt', desc: 'Clean power for about 70 people.' },
  coal: { name: 'Coal Plant', cat: 'utilities', w: 3, h: 3, cost: 3500, upkeep: 90, jobs: 16, power: -900, pollution: { r: 9, v: 4 }, days: 22, icon: 'bolt', unlock: { pop: 130 }, desc: 'Cheap power for about 900 people, and a lot of smoke.' },
  solar: { name: 'Solar Farm', cat: 'utilities', w: 3, h: 3, cost: 6500, upkeep: 30, jobs: 2, power: -420, days: 16, icon: 'bolt', unlock: { pop: 220 }, desc: 'Clean power for about 420 people. Expensive to build.' },
  sewage: { name: 'Sewage Works', cat: 'utilities', w: 3, h: 3, cost: 3000, upkeep: 70, jobs: 6, sewage: 900, days: 18, icon: 'pipe', unlock: { pop: 90 }, desc: 'Treats waste for 900 people. Above 100 citizens, untreated waste spreads disease.' },
  university: { name: 'University', cat: 'services', w: 3, h: 3, cost: 9000, upkeep: 260, jobs: 25, service: 'education', radius: 18, capacity: 1500, power: 20, days: 26, icon: 'book', unlock: { pop: 300 }, desc: 'Higher learning across a wide area. Raises wages and grows the Conservationist vote. Saloons and clubs must keep their distance.' },
  barracks: { name: 'Militia Barracks', cat: 'services', w: 3, h: 2, cost: 4000, upkeep: 150, jobs: 15, service: 'safety', radius: 10, capacity: 600, days: 16, icon: 'shield', unlock: { authority: 25 }, desc: 'A militia sworn to you, not to the Republic. Cuts crime nearby and defends the city if it ever comes to war. The Republic notices every one you build.' },
  bar: { name: 'Saloon', cat: 'nightlife', w: 2, h: 2, cost: 1200, upkeep: 0, jobs: 5, night: 900, vice: 1, days: 8, icon: 'mug', unlock: { pop: 130 }, zone: { r: 5, near: ['school', 'university'] }, desc: 'Drinks, cards and a piano. Workers love it and it pays tax. Must be 5 tiles from schools and universities. Too many venues for the population feeds organised crime.' },
  stripclub: { name: 'Strip Club', cat: 'nightlife', w: 2, h: 2, cost: 3000, upkeep: 25, jobs: 8, night: 2600, vice: 3, days: 12, icon: 'mug', unlock: { pop: 300 }, zone: { r: 8, near: ['school', 'university', 'park', 'clinic', 'hospital'] }, desc: 'Big takings and big controversy. Families hate it. Must be 8 tiles from schools, universities, parks and clinics. Counts triple toward the vice that grows the criminal underworld.' },
  boarding: { name: 'Boarding House', cat: 'housing', w: 2, h: 2, cost: 700, upkeep: 6, cap: 12, days: 10, icon: 'home', unlock: { pop: 25 }, desc: 'Cheap rooms for 12 workers. Quick to fill, plain to look at.' },
  rowhouse: { name: 'Row Houses', cat: 'housing', w: 3, h: 2, cost: 1400, upkeep: 10, cap: 20, power: 4, days: 14, icon: 'home', unlock: { pop: 90 }, desc: 'Three narrow homes under one roof, for 20 people. Good value per plot.' },
  manor: { name: 'Manor', cat: 'housing', w: 3, h: 3, cost: 4000, upkeep: 30, cap: 10, wealth: 3, days: 20, icon: 'home', unlock: { pop: 220 }, desc: 'A grand house for 10 wealthy settlers, who pay three times the home tax.' },
  bakery: { name: 'Bakery', cat: 'work', w: 2, h: 2, cost: 800, upkeep: 6, jobs: 5, food: 15, shop: 500, days: 8, icon: 'wheat', unlock: { pop: 25 }, desc: 'Bakes 15 food a month and sells it over the counter, so it also earns shop tax.' },
  blacksmith: { name: 'Blacksmith', cat: 'work', w: 2, h: 2, cost: 1000, upkeep: 8, jobs: 6, goods: 30, pollution: { r: 3, v: 1 }, days: 10, icon: 'job', unlock: { pop: 50 }, desc: 'Tools and horseshoes to tax. The forge smokes a little.' },
  sawmill: { name: 'Sawmill', cat: 'work', w: 3, h: 3, cost: 1800, upkeep: 15, jobs: 14, goods: 45, power: 6, pollution: { r: 4, v: 1.5 }, days: 14, icon: 'job', unlock: { pop: 90 }, desc: '14 jobs cutting timber into planks. Noisy and a bit dusty.' },
  brewery: { name: 'Brewery', cat: 'work', w: 3, h: 3, cost: 2800, upkeep: 20, jobs: 16, goods: 55, power: 10, pollution: { r: 3, v: 1 }, days: 16, icon: 'mug', unlock: { pop: 160 }, desc: '16 jobs and plenty of goods to tax. Smells of malt for streets around.' },
  post: { name: 'Post Office', cat: 'work', w: 2, h: 2, cost: 1500, upkeep: 20, jobs: 8, office: 900, days: 10, icon: 'bag', unlock: { pop: 130 }, desc: 'Letters, parcels and money orders: clean jobs that earn business tax.' },
  bank: { name: 'Bank', cat: 'work', w: 2, h: 2, cost: 5000, upkeep: 40, jobs: 12, office: 2800, days: 20, icon: 'coin', unlock: { pop: 220 }, desc: 'Well-paid clerks and a lot of business tax.' },
  library: { name: 'Library', cat: 'services', w: 2, h: 2, cost: 1400, upkeep: 40, jobs: 4, service: 'education', radius: 10, capacity: 300, days: 10, icon: 'book', unlock: { pop: 90 }, desc: 'Books for homes within reach: a small school that also counts toward office towers.' },
  courthouse: { name: 'Courthouse', cat: 'services', w: 3, h: 3, cost: 5500, upkeep: 120, jobs: 14, service: 'safety', radius: 16, capacity: 1500, days: 22, icon: 'shield', unlock: { pop: 300 }, desc: 'Judges and a jail: cuts crime across a wide area for up to 1,500 people.' },
  plaza: { name: 'Town Square', cat: 'leisure', w: 3, h: 3, cost: 900, upkeep: 12, service: 'leisure', radius: 12, capacity: 99999, clean: 1, days: 8, icon: 'tree', unlock: { pop: 50 }, desc: 'A paved square with a fountain. Leisure for a wide area.' },
  inn: { name: 'Inn', cat: 'leisure', w: 2, h: 2, cost: 1600, upkeep: 10, jobs: 6, tourism: 500, days: 12, icon: 'mug', unlock: { pop: 90 }, desc: 'Beds for travellers off the train. Brings in visitor money every month.' },
  theatre: { name: 'Theatre', cat: 'leisure', w: 3, h: 2, cost: 4200, upkeep: 50, jobs: 10, service: 'leisure', radius: 14, capacity: 99999, night: 700, days: 18, icon: 'tree', unlock: { pop: 220 }, desc: 'Plays and music halls: leisure nearby and evening takings, without the vice of a saloon.' },
  museum: { name: 'Museum', cat: 'leisure', w: 3, h: 3, cost: 6000, upkeep: 60, jobs: 8, service: 'leisure', radius: 16, capacity: 99999, tourism: 900, days: 20, icon: 'book', unlock: { pop: 300 }, desc: 'Draws visitors from across the Republic and gives a wide area somewhere to go.' },
  chapel: { name: 'Lantern Chapel', cat: 'none', w: 2, h: 2, cost: 0, upkeep: 0, days: 0, icon: 'lantern', desc: 'The Covenant of the Pale Lantern gathers here. Deal with them from the Record tab.' },
  townhall: { name: 'Town Hall', cat: 'none', w: 3, h: 3, cost: 0, upkeep: 40, jobs: 6, days: 0, icon: 'coin', desc: 'Your office. The heart of the settlement.' },
  rubble: { name: 'Ruins', cat: 'none', w: 1, h: 1, cost: 0, upkeep: 0, days: 0, icon: 'warn', desc: 'Burnt-out remains. Bulldoze to clear the plot.' },
};
// Milestones: the town opens up in a few big steps, each with a Ministry grant (every building's unlock.pop is one of these)
const MILESTONES = [
  { pop: 25, name: 'Hamlet', grant: 1500, blurb: 'A few chimneys and a lot of mud. The bakers and lodging-house keepers are coming.' },
  { pop: 50, name: 'Village', grant: 3000, blurb: 'Folk start calling it a village. Tradesmen and a proper water supply follow.' },
  { pop: 90, name: 'Township', grant: 5000, blurb: 'The Ministry draws your town on its maps now.' },
  { pop: 130, name: 'Market Town', grant: 7000, blurb: 'Farmers ride in from the valleys to sell. The town needs more homes and more power.' },
  { pop: 160, name: 'Town', grant: 10000, blurb: 'A real town, with a hospital and an office district of its own.' },
  { pop: 220, name: 'Borough', grant: 14000, blurb: 'Money and culture arrive by the same train.' },
  { pop: 300, name: 'City', grant: 20000, blurb: 'The frontier has a city. The capital is watching.' },
  { pop: 600, name: 'Frontier Capital', grant: 40000, blurb: 'The biggest city west of the mountains.' },
];

// Real seconds of building work at 1x speed. Builders work round the clock; only the number of builders limits how many sites move at once.
const BUILD_SEC = {
  house: 120, well: 60, park: 90, wind: 150, shop: 180, farm: 180, bar: 240, watertower: 300, clinic: 300,
  police: 360, fire: 360, apartment: 420, factory: 480, school: 480, stripclub: 420, sewage: 540, coal: 600,
  solar: 600, barracks: 600, office: 720, stadium: 900, hospital: 1080, university: 1200,
  boarding: 180, rowhouse: 300, manor: 720, bakery: 180, blacksmith: 240, sawmill: 420, brewery: 540, post: 300,
  bank: 720, library: 300, courthouse: 900, plaza: 240, inn: 360, theatre: 720, museum: 900,
};
const buildSec = type => BUILD_SEC[type] || 120;
const ROAD_SEC = 30, BRIDGE_SEC = 90;
const CATS = [
  { id: 'roads', name: 'Roads', icon: 'road' },
  { id: 'housing', name: 'Homes', icon: 'home' },
  { id: 'work', name: 'Work', icon: 'job' },
  { id: 'services', name: 'Services', icon: 'cross' },
  { id: 'utilities', name: 'Utilities', icon: 'bolt' },
  { id: 'leisure', name: 'Leisure', icon: 'tree' },
  { id: 'nightlife', name: 'Nightlife', icon: 'mug' },
];
const SERVICES = ['health', 'education', 'safety', 'fire', 'leisure'];
const SERVICE_NAMES = { health: 'Healthcare', education: 'Education', safety: 'Police', fire: 'Fire cover', leisure: 'Leisure' };
const FUND_KEY = { health: 'health', education: 'education', safety: 'safety', fire: 'safety', leisure: 'leisure' };

// ---------- Citizen petitions ----------
// cond(s) decides when the petition appears; done(s, p) when it is fulfilled.
const builtSince = (types, p) => G.buildings.filter(b => types.includes(b.type) && b.id >= p.since && b.prog >= 1).length;
const PETITIONS = [
  { key: 'homes', icon: 'home', cond: s => s.freeHousing < 4 && s.migrantPressure, text: 'Families are camping out by the station with nowhere to live.', task: 'Build 3 new homes', done: (s, p) => builtSince(['house', 'apartment', 'boarding', 'rowhouse', 'manor'], p) >= 3, months: 6 },
  { key: 'water', icon: 'drop', cond: s => s.pop >= 6 && s.wr < 0.95, text: 'Our taps run dry by noon. We need clean water!', task: 'Supply enough water', done: s => s.wr >= 1, months: 4 },
  { key: 'power', icon: 'bolt', cond: s => s.pop >= 12 && s.pr < 0.95, text: 'We are reading by candlelight. Give us electricity!', task: 'Supply enough power', done: s => s.pr >= 1, months: 4 },
  { key: 'food', icon: 'wheat', cond: s => s.pop >= 20 && s.foodDeficit > 0.2, text: 'Imported food is so expensive we skip meals.', task: 'Build a farm', done: (s, p) => builtSince(['farm'], p) >= 1, months: 5 },
  { key: 'jobs', icon: 'job', cond: s => s.pop >= 25 && s.unemp > 0.1, text: 'Half my street is out of work. We need jobs, mayor!', task: 'Get unemployment under 6%', done: s => s.unemp < 0.06, months: 6 },
  { key: 'shops', icon: 'bag', cond: s => s.pop >= 30 && s.shopServe < 0.75, text: 'We walk an hour just to buy bread and nails.', task: 'Build a general store or bakery', done: (s, p) => builtSince(['shop', 'bakery'], p) >= 1, months: 5 },
  { key: 'health', icon: 'cross', cond: s => s.pop >= 40 && s.cov.health < 0.6, text: 'My daughter has a fever and there is no doctor nearby.', task: 'Build a clinic or hospital', done: (s, p) => builtSince(['clinic', 'hospital'], p) >= 1, months: 6 },
  { key: 'school', icon: 'book', cond: s => s.pop >= 60 && s.cov.education < 0.6, text: 'Our children are growing up without schooling.', task: 'Build a school', done: (s, p) => builtSince(['school'], p) >= 1, months: 6 },
  { key: 'park', icon: 'tree', cond: s => s.pop >= 50 && s.cov.leisure < 0.5, text: 'There is nowhere for the kids to play or for us to rest.', task: 'Build a park or town square', done: (s, p) => builtSince(['park', 'stadium', 'plaza'], p) >= 1, months: 5 },
  { key: 'fire', icon: 'flame', cond: s => s.pop >= 80 && s.cov.fire < 0.6, text: 'If a fire breaks out, who will put it out?', task: 'Build a fire station', done: (s, p) => builtSince(['fire'], p) >= 1, months: 6 },
  { key: 'police', icon: 'shield', cond: s => s.pop >= 110 && s.crime > 0.06, text: 'Someone broke into my workshop again last night.', task: 'Build a police station', done: (s, p) => builtSince(['police'], p) >= 1, months: 6 },
  { key: 'sewage', icon: 'pipe', cond: s => s.pop > 100 && s.sr < 0.9, text: 'The smell from the ditches is unbearable and people are falling ill.', task: 'Build sewage works', done: (s, p) => builtSince(['sewage'], p) >= 1, months: 6 },
  { key: 'clean', icon: 'tree', cond: s => s.pollution > 0.9 && s.pop >= 60, text: 'The smoke from the chimneys makes my children cough.', task: 'Build 2 parks', done: (s, p) => builtSince(['park', 'plaza'], p) >= 2, months: 6 },
  { key: 'taxes', icon: 'coin', cond: s => G.taxes.res >= 12, text: 'These taxes are crushing working families.', task: 'Lower residential tax to 9% or less', done: s => G.taxes.res <= 9, months: 4 },
  { key: 'hospital', icon: 'cross', cond: s => s.pop >= 320 && !G.buildings.some(b => b.type === 'hospital'), text: 'The clinic is overwhelmed. A growing city needs a real hospital.', task: 'Build a hospital', done: (s, p) => builtSince(['hospital'], p) >= 1, months: 8 },
  { key: 'stadium', icon: 'tree', cond: s => s.pop >= 500 && !G.buildings.some(b => b.type === 'stadium'), text: 'A proper city deserves a sports ground!', task: 'Build a sports field', done: (s, p) => builtSince(['stadium'], p) >= 1, months: 8 },
];

// ---------- Citizen factions ----------
// Citizens are not one bloc. Each faction weighs the city differently, and every
// decision pleases some of them while angering others.
const FACTIONS = [
  { id: 'workers', name: 'Workers', icon: 'job', cares: 'jobs, wages, home tax' },
  { id: 'families', name: 'Families', icon: 'home', cares: 'schools, healthcare, safe streets' },
  { id: 'business', name: 'Business owners', icon: 'coin', cares: 'business tax, growth, customers' },
  { id: 'greens', name: 'Conservationists', icon: 'tree', cares: 'clean air, parks, nature' },
];
const DEFAULT_SHARES = { workers: 0.45, families: 0.30, business: 0.15, greens: 0.10 };
// Bad neighbours. Nothing stops you building these side by side, but the people next door turn on you fast:
// a sharp drop the day it opens, then approval keeps sliding until one of them goes.
const HOMES = ['house', 'apartment', 'boarding', 'rowhouse', 'manor'];
const CLASH = [
  { id: 'stench', a: ['sewage'], b: [...HOMES, 'school', 'clinic', 'hospital', 'bakery', 'shop', 'inn', 'park', 'plaza', 'farm', 'museum'], r: 5, what: 'the stench',
    say: 'You can smell the sewage works from my kitchen. My kitchen!' },
  { id: 'soot', a: ['coal'], b: [...HOMES, 'school', 'clinic', 'hospital', 'park', 'farm', 'bakery'], r: 4, what: 'soot and smoke',
    say: 'Black soot on the washing, black soot on the bread. Who put a coal plant here?' },
  { id: 'fumes', a: ['factory'], b: [...HOMES, 'school', 'clinic', 'hospital', 'farm'], r: 2, what: 'fumes and clatter',
    say: 'The factory wall is right outside our window. The children cough all night.' },
  { id: 'racket', a: ['sawmill', 'blacksmith', 'stadium'], b: ['clinic', 'hospital', 'school', 'library'], r: 3, what: 'the racket',
    say: 'The sick need quiet. Instead they get saws and hammers from dawn to dusk.' },
  { id: 'rowdy', a: ['bar', 'stripclub'], b: ['house', 'manor', 'chapel'], r: 2, what: 'drunks at all hours',
    say: 'Singing and fighting under my window until three in the morning.' },
];
const CLASH_MAP = {};
for (const c of CLASH) for (const x of c.a) for (const y of c.b) { CLASH_MAP[x + '|' + y] = { rule: c, off: 'a' }; CLASH_MAP[y + '|' + x] = { rule: c, off: 'b' }; }
const clashRule = (ta, tb) => CLASH_MAP[ta + '|' + tb] || null;

const FWEIGHTS = {
  jobs: { workers: 1.6, families: 1, business: 0.6, greens: 0.6 },
  wages: { workers: 1.5, families: 0.8, business: -0.8, greens: 0.3 },
  homeTax: { workers: 1.3, families: 1.2, business: 0.5, greens: 0.8 },
  bizTax: { workers: 0.3, families: 0.3, business: 4, greens: 0.2 },
  health: { workers: 1, families: 1.5, business: 0.6, greens: 1 },
  education: { workers: 0.7, families: 1.8, business: 0.8, greens: 1.2 },
  fire: { workers: 1, families: 1, business: 1.3, greens: 0.8 },
  leisure: { workers: 0.8, families: 1.3, business: 0.5, greens: 1.6 },
  crime: { workers: 0.8, families: 1.5, business: 1.3, greens: 0.8 },
  shopping: { workers: 1, families: 1, business: 1.6, greens: 0.6 },
  food: { workers: 1.3, families: 1.2, business: 0.8, greens: 0.8 },
  pollution: { workers: 0.7, families: 1.3, business: 0.3, greens: 2.4 },
  disease: { workers: 1, families: 1.4, business: 0.6, greens: 1.2 },
  growth: { workers: 1, families: 0.6, business: 2, greens: -0.3 },
  nightlife: { workers: 1.5, families: -0.8, business: 1.2, greens: 0.2 },
  image: { workers: 0.5, families: 1.5, business: 1, greens: 1 },
  viceSchool: { workers: 0.5, families: 2, business: 0.3, greens: 1 },
  clash: { workers: 1.1, families: 1.6, business: 0.6, greens: 1.3 },
  lantern: { workers: 1, families: 1.1, business: 0.6, greens: 0.7 },
  iron: { workers: 1, families: 0.9, business: 0.3, greens: 1.6 },
  traffic: { workers: 1.4, families: 0.6, business: 1.6, greens: 0.4 },
  noise: { workers: 1.1, families: 1.7, business: 0.3, greens: 0.8 },
};
const fw = (f, k) => (FWEIGHTS[k] && FWEIGHTS[k][f] !== undefined) ? FWEIGHTS[k][f] : 1;
// Election-night lines from people backing your rival.
const RIVAL_BOOSTS = {
  vaneRival: ['Marcus Vane bankrolls your rival', -3],
  rigRival: ['The fixer now works for your rival', -3],
  unionRival: ['The union campaigns against you', -4],
  chamberRival: ['The Chamber of Industry backs your rival', -3],
};

// ---------- Moral decisions ----------
// Every option must carry at least one gain and one cost. The tags shown to the
// player are generated from fx (see fxTags in ui.js), so hints never lie.
// fx (object, or function of the current stats S):
//   money, integrity, approval (everyone, instant), fac {faction: instant swing}
//   mod {label, months (-1 = permanent), decay, approval, fac, jobs, workforce, wage, disease, crime,
//        pollution, indMult, comMult, eduMult, foodMult, waterMult, powerAdd, growth, upkeep, upkeepMult, income}
//   flag/unflag, removeMod, chain {id, in}, delay [...], scandal {...}, gamble {odds, good, bad}, spawnPop, clearForest
const DECISIONS = [
  // ===== Term 1 =====
  {
    id: 'old_forest', minTerm: 1, cond: s => s.pop >= 25, icon: 'tree',
    cast: { sawyer: { score: f => (f.faction === 'workers' ? 3 : 0) + (/sawyer|hand|builder|carter|smith/i.test(f.job) ? 2 : 0), job: 'sawyer', becomes: /sawyer|foreman/i }, naturalist: { score: f => (f.faction === 'greens' ? 3 : 0) + (f.traits.includes('green') ? 3 : 0) + (/beekeeper|painter|park/i.test(f.job) ? 2 : 0), job: 'beekeeper' } },
    title: 'The old forest',
    text: 'Ridgeline Timber Co. wants the ancient woods outside town. They offer $6,000 and a sawmill that would hire local hands. The same forest holds the hillside together and keeps the river clean.',
    voices: [['{sawyer}, {sawyer.job}', 'Steady wages for a whole crew, mayor. My men have families to feed.'], ['{naturalist}, {naturalist.job}', 'Those trees are three hundred years old. Cut them and the hillside comes down with them.']],
    choices: [
      { label: 'Sell the logging rights', fx: { money: 6000, clearForest: 1, mod: { label: 'Sawmill jobs', months: 24, jobs: 0.04, fac: { workers: 5, greens: -12 } }, chain: { id: 'mudslide', in: 8 } },
        folk: { sawyer: { mem: 10, post: 'Timber contract signed. Full crews at the mill come spring.' }, naturalist: { mem: -16, post: 'They are felling the old forest. Three hundred years, gone by Friday.' } } },
      { label: 'Declare a nature reserve', fx: { mod: { label: 'Nature reserve', months: 24, upkeep: 90, fac: { greens: 10, families: 5, workers: -6 } }, chain: { id: 'eco_lodge', in: 6 } },
        folk: { naturalist: { mem: 14, post: 'The old forest is safe. I walked it this morning and cried a little.' }, sawyer: { mem: -10, post: 'No timber contract. My crew is looking at the train timetable.' } } },
    ],
  },
  {
    id: 'mudslide', chain: true, castFrom: 'old_forest', minTerm: 1, cond: () => true, icon: 'warn',
    title: 'The hillside gives way',
    text: 'Without its trees, the slope above the east road collapsed after a week of rain. Mud buried two barns and fouled the wells downstream. {naturalist} warned you this would happen. Ridgeline Timber says it is "an act of nature".',
    voices: [['City engineer', 'Retaining walls now, or the next storm takes houses.'], ['City lawyer', 'Their contract has a land-care clause. We could make them pay, if we win.']],
    choices: [
      { label: 'Build retaining walls', fx: { money: -4000, mod: { label: 'Slope made safe', months: 12, upkeep: 40, disease: -0.01, fac: { families: 6 } } } },
      { label: 'Sue Ridgeline Timber', fx: { mod: { label: 'Lawsuit against Ridgeline', months: 12, fac: { business: -6, greens: 4 } }, gamble: { odds: 0.5, good: { text: 'The court orders Ridgeline to pay $5,000 for the damage.', fx: { money: 5000 } }, bad: { good: false, text: 'You lost the case and owe $2,500 in legal fees.', fx: { money: -2500 } } } } },
    ],
  },
  {
    id: 'eco_lodge', chain: true, minTerm: 1, cond: () => true, icon: 'tree',
    title: 'A lodge in the reserve',
    text: 'Your new nature reserve is drawing visitors. The Silverpine hotel chain wants to build a lodge on the lake inside it and pay the city a share of every booking.',
    voices: [['Silverpine agent', 'Tourists pay for wilderness. Let us bring them in comfortably.'], ['Reserve ranger', 'A lodge means roads, generators and boats on a lake that has none.']],
    choices: [
      { label: 'Allow the lodge', fx: { mod: { label: 'Silverpine lodge', months: -1, income: 450, pollution: 0.05, fac: { business: 6, greens: -10 } } } },
      { label: 'Keep it wild', fx: { mod: { label: 'Wild reserve', months: 18, upkeep: 60, fac: { greens: 6, families: 3, business: -6 } } } },
    ],
  },
  {
    id: 'child_labour', minTerm: 1, cond: s => s.pop >= 50, icon: 'job',
    cast: { teacher: { score: f => (/teacher/i.test(f.job) ? 6 : 0) + (f.traits.includes('bookish') ? 2 : 0) + (f.faction === 'families' ? 1 : 0), job: 'schoolteacher', becomes: /teacher|professor|librarian/i }, owner: { score: f => (f.faction === 'business' ? 3 : 0) + (f.traits.includes('ambitious') ? 2 : 0) + (f.traits.includes('penny') ? 1 : 0), job: 'mill owner', becomes: /owner|banker|merchant/i } },
    title: 'Working age',
    text: 'The mills and farms are short of hands. {owner} and the Chamber of Industry ask you to lower the minimum working age to 12. Poorer families would gain a second wage. {teacher} would lose half the class.',
    voices: [['{owner}, {owner.job}', 'Every farm boy back home worked at twelve. It built character, and it built cities.'], ['{teacher}, {teacher.job}', 'Half my class would vanish into the mills. Is that the town you want to build?']],
    choices: [
      { label: 'Lower it to 12', fx: { integrity: -16, flag: 'childLabour', mod: { label: 'Child labour', months: -1, workforce: 0.13, indMult: 1.1, eduMult: 0.75, fac: { business: 10, families: -12 } }, chain: { id: 'factory_accident', in: 7 } },
        folk: { teacher: { mem: -20, post: 'Eleven empty desks in my classroom this morning. Eleven.' }, owner: { mem: 10, post: 'Full shifts at the mill at last. This mayor understands business.' } } },
      { label: 'Refuse. Children belong in school', fx: { integrity: 6, flag: 'chamberRival', mod: { label: 'Industry short of hands', months: 18, indMult: 0.88, fac: { families: 6, business: -9 } } },
        folk: { teacher: { mem: 14, post: 'The mayor kept the children in school. Thank you, from all of us.' }, owner: { mem: -10, post: 'Half-empty mills, and a mayor who could not care less.' } } },
    ],
  },
  {
    id: 'factory_accident', chain: true, castFrom: 'child_labour', minTerm: 1, cond: () => !!G.flags.childLabour, icon: 'warn',
    cast: { mother: { min: 99, job: 'washerwoman', fem: true }, boy: { min: 99 } },
    title: 'A child at the machines',
    text: '{boy.first}, twelve years old, lost two fingers in a press at the mill yesterday. {teacher} taught {boy.first} to read last spring. Reporters are at the mill gate. The mother, {mother}, is at yours.',
    voices: [['{owner}, {owner.job}', 'Accidents happen to grown men too. Change the law now and you will cripple us.'], ['{mother}, mother of {boy.first}', 'You made this legal. Now make it right.']],
    choices: [
      { label: 'Restore the age limit', fx: { integrity: 6, removeMod: 'Child labour', unflag: 'childLabour', mod: { label: 'Child labour banned again', months: 12, decay: true, fac: { families: 8, business: -10 } } }, tags: [['Workforce shrinks', 'neg'], ['Schools refill', 'pos']],
        folk: { teacher: { mem: 10, post: '{boy.first} is back at a school desk, learning to write left-handed.' }, owner: { mem: -12, post: 'One accident and the mayor folds. Good luck filling the mills now.' } } },
      { label: 'Pay {mother.first} to stay quiet', fx: { money: -3000, integrity: -12, fac: { business: 3 }, scandal: { chance: 0.08, title: 'Hush money exposed', text: 'The mother went to the papers with your envelope.', fx: { approval: -8, integrity: -6, mod: { label: 'Hush-money scandal', months: 12, decay: true, approval: -6 } } },
        delay: [{ in: 3, title: '{mother} leaves town', text: '{mother} took your money and her child and left on the morning train. Before she went, she told {teacher} everything.', fx: { integrity: -3 }, folk: { teacher: { mem: -15, post: '{boy.first} had the neatest handwriting in my class. Those fingers will never hold a pen properly again. I know what the mayor paid for.' } } }] }, tags: [['Mills keep their workers', 'pos']],
        folk: { owner: { mem: 6 } } },
    ],
  },
  {
    id: 'sewer_cleaning', minTerm: 1, cond: s => s.pop >= 90, icon: 'pipe',
    cast: { digger: { score: f => (f.faction === 'workers' ? 3 : 0) + (f.old ? -6 : 0) + (f.partner ? 1 : 0), job: 'labourer' } },
    title: 'Who cleans the sewers?',
    text: 'The new sewer tunnels clog every month. Someone, or something, has to go down there. {digger} has already put a name down for the work.',
    voices: [['{digger}, {digger.job}', 'It is filthy work, but it is work. My family needs it.'], ['City doctor', 'Men in sewers carry cholera home to their children. Machines do not.']],
    choices: [
      { label: 'Hire manual crews', fx: { flag: 'manualSewer', mod: { label: 'Sewer crews', months: -1, jobs: 0.04, disease: 0.035, fac: { workers: 6, families: -4 } }, chain: { id: 'sewer_fever', in: 6 } },
        folk: { digger: { mem: 10, job: 'Sewer worker', life: 'Went down the sewers for the town', post: 'First day in the tunnels. Smells like money. Well. It smells.' } } },
      { label: 'Buy cleaning robots', fx: { money: -4000, flag: 'robotSewer', mod: [{ label: 'Sewer robots', months: -1, disease: -0.015, fac: { business: 3 } }, { label: '"Robots took our jobs"', months: 18, decay: true, fac: { workers: -9 } }] },
        folk: { digger: { mem: -10, post: 'The mayor bought machines instead of hiring us. My family cannot eat a machine.' } } },
    ],
  },
  {
    id: 'settlers', minTerm: 1, cond: s => s.pop >= 40, icon: 'people',
    cast: { foreman: { score: f => (f.faction === 'workers' ? 3 : 0) + (/hand|sawyer|smith|builder|carter/i.test(f.job) ? 2 : 0) + (f.old ? -4 : 0), job: 'farmhand' } },
    title: 'Settlers at the gate',
    text: 'Forty people from a failed colony walked here along the railway with what they could carry. You have no homes for them. They would sleep in tents by the station until you build some, and they will take any work at any wage.',
    voices: [['Camp elder', 'We buried six on the way. We will work. We only ask for a place to sleep.'], ['{foreman}, {foreman.job}', 'Forty hungry men will work for half my wage. Who do you think gets laid off first?']],
    choices: [
      { label: 'Let them in', fx: { integrity: 5, spawnPop: 40, fac: { workers: -6 }, mod: [{ label: 'Settlers undercut wages', months: 8, decay: true, wage: -8, fac: { workers: -4, business: 4 } }, { label: 'Overcrowded tent camp', months: 10, crime: 0.04, disease: 0.03 }], chain: { id: 'camp_fever', in: 5 } },
        folk: { foreman: { mem: -10, post: 'Forty more hands at half the wage. Thanks a lot, mayor.' } } },
      { label: 'Turn them away', fx: { integrity: -12, flag: 'turnedAway', fac: { workers: 5, families: 2 }, delay: [{ in: 6, title: 'Found on the north road', text: 'Railway workers found four of the settlers you turned away in a cutting twenty miles up the line. They had run out of food. {foreman} has not said a word about it since.', fx: { integrity: -4, fac: { families: -6, greens: -4 } }, folk: { foreman: { mem: -4, life: 'Heard what happened to the settlers on the north road' } } }] },
        folk: { foreman: { mem: 8, post: 'The mayor kept our wages safe. Hard call, but somebody had to make it.' } } },
    ],
  },

  {
    id: 'sewer_fever', chain: true, castFrom: 'sewer_cleaning', minTerm: 1, cond: () => !!G.flags.manualSewer, icon: 'warn',
    title: 'Fever in the tunnels',
    text: '{digger} came up from the east tunnel shaking with fever, and two more of the crew are sick. The doctor says the crews need masks, boots and a wash-house, and they need them now.',
    voices: [['{digger}, sewer worker', 'I can still work. Do not take the job off me.'], ['City doctor', 'Gear and a wash-house, or I will be signing death certificates by spring.']],
    choices: [
      { label: 'Pay for proper gear', fx: { money: -3000, mod: { label: 'Sewer safety gear', months: -1, upkeep: 60, disease: -0.02, fac: { workers: 6 } } },
        folk: { digger: { mem: 10, post: 'Back in the tunnels with boots that keep the muck out. Thank you, mayor.' } } },
      { label: 'The work comes with risks', fx: { integrity: -8, fac: { workers: -6 }, delay: [{ in: 3, title: 'A death in the east tunnel', text: '{digger} died of the fever last night. The crew went back down the next morning. They could not afford not to.', fx: { integrity: -4, fac: { workers: -8, families: -4 }, graves: 1 }, folk: { digger: { die: 'Died of a fever caught in the sewers' } } }] },
        folk: { digger: { mem: -6 } } },
    ],
  },
  {
    id: 'camp_fever', chain: true, castFrom: 'settlers', minTerm: 1, cond: () => G.camp >= 8, icon: 'cross',
    cast: { nurse: { score: f => (/nurse|doctor/i.test(f.job) ? 6 : 0) + (f.faction === 'families' ? 1 : 0) + (f.traits.includes('worrier') ? -2 : 0), job: 'nurse', becomes: /nurse|doctor/i } },
    title: 'Fever in the camp',
    text: 'Fever has broken out in the tents by the station. Three children are already sick. {nurse} wants to bring them into town to be treated. Half the street wants the camp fenced off until it passes.',
    voices: [['{nurse}, {nurse.job}', 'They are children, not a plague. Give me beds and clean water and I can save most of them.'], ['A worried father', 'My girl is six. I am not having that fever on our street.']],
    choices: [
      { label: 'Treat them in town', fx: { money: -2500, integrity: 4, mod: { label: 'Fever spreads into town', months: 4, decay: true, disease: 0.03, fac: { families: -6 } } },
        folk: { nurse: { mem: 12, post: 'We saved eleven of the twelve. The mayor gave us the beds. Remember that.' } } },
      { label: 'Fence off the camp', fx: { integrity: -10, mod: { label: 'Camp fenced off', months: 4, decay: true, fac: { families: 4, greens: -6 } }, delay: [{ in: 3, title: 'Graves by the station', text: 'Seven fresh graves have been dug behind the fenced camp. Most of them are small. {nurse} was turned back at the fence twice.', fx: { integrity: -4, fac: { families: -4, workers: -3 }, graves: 7 }, folk: { nurse: { mem: -10 } } }] },
        folk: { nurse: { mem: -18, post: 'They fenced in sick children and called it public health.' } } },
    ],
  },
  {
    id: 'min_wage', minTerm: 1, cond: s => s.pop >= 120, icon: 'coin',
    title: 'The minimum wage',
    text: 'Shop owners say the wage floor stops them hiring. Workers say it is the only thing between them and poverty.',
    voices: [['Shopkeepers\' guild', 'Scrap it and we will hire tomorrow.'], ['Union organiser', 'Raise it, and those workers will spend it in the same shops.']],
    choices: [
      { label: 'Scrap the minimum wage', fx: { integrity: -10, flag: 'noMinWage', mod: { label: 'No minimum wage', months: -1, comMult: 1.25, jobs: 0.03, wage: -20, fac: { business: 10, workers: -12 } } } },
      { label: 'Raise it to a living wage', fx: { integrity: 4, mod: { label: 'Living wage', months: -1, wage: 15, jobs: -0.02, comMult: 0.88, fac: { workers: 10, families: 4, business: -12 } } } },
    ],
  },
  // ===== Term 2 =====
  {
    id: 'dumping', minTerm: 2, cond: () => G.buildings.some(b => b.type === 'factory'), icon: 'warn',
    title: 'Poison in the river',
    text: 'A whistle-blower brings proof that your biggest factory dumps waste into the river at night. The owner offers a $3,000 "donation" if it stays quiet. He also employs a lot of voters.',
    voices: [['Whistle-blower', 'Fish are floating belly-up below the outflow. Children swim there.'], ['Factory owner', 'Filters would cost me a fortune. Make me pay and I lay people off.']],
    choices: [
      { label: 'Fine them and go public', fx: { money: 1500, integrity: 8, mod: { label: 'Factory crackdown', months: 6, indMult: 0.75, fac: { business: -10, greens: 8 } } } },
      { label: 'Take the donation', fx: { money: 3000, integrity: -18, flag: 'coverUp', mod: { label: 'Polluted river', months: 24, disease: 0.035, pollution: 0.1, fac: { business: 4 } }, scandal: { chance: 0.06, title: 'Dumping cover-up exposed!', text: 'Journalists found the factory "donation". The public is furious.', fx: { approval: -10, integrity: -5, mod: { label: 'Cover-up scandal', months: 12, decay: true, approval: -8 } } } } },
    ],
  },
  {
    id: 'cameras', minTerm: 2, cond: s => s.pop >= 150, icon: 'shield',
    title: 'Eyes on every corner',
    text: 'A security firm offers street cameras with face recognition on every block. Burglaries would fall. So would privacy.',
    voices: [['Police chief', 'I cannot be on every corner. A camera can.'], ['Civil liberties club', 'Today they watch thieves. Tomorrow they watch protesters.']],
    choices: [
      { label: 'Cameras on every street', fx: { money: -5000, integrity: -6, flag: 'surveillance', dark: { authority: 8, suspicion: 5 }, mod: { label: 'City-wide cameras', months: -1, crime: -0.06, fac: { families: 6, greens: -8 } }, chain: { id: 'camera_leak', in: 10 } } },
      { label: 'Hire community officers instead', fx: { integrity: 3, mod: { label: 'Community officers', months: -1, upkeep: 150, crime: -0.025, fac: { greens: 5, business: -4 } } } },
    ],
  },
  {
    id: 'camera_leak', chain: true, minTerm: 2, cond: () => true, icon: 'warn',
    title: 'The footage leaks',
    text: 'Camera recordings of citizens, including a councillor leaving a gambling den, turned up in a gossip paper. The security firm blames a "rogue employee".',
    voices: [['Security firm', 'One bad apple. Our network still stops crime.'], ['Your press officer', 'People want to know who is watching them.']],
    choices: [
      { label: 'Cancel the contract', fx: { money: 2000, removeMod: 'City-wide cameras', unflag: 'surveillance', mod: { label: 'Cameras switched off', months: 12, crime: 0.02, fac: { greens: 6, families: -3 } } } },
      { label: 'Deny any wrongdoing', fx: { integrity: -10, fac: { business: 2 }, scandal: { chance: 0.07, title: 'Camera cover-up', text: 'Emails show your office knew about the leaks for months.', fx: { approval: -7, mod: { label: 'Surveillance scandal', months: 12, decay: true, approval: -5 } } } }, tags: [['Cameras stay on', 'pos'], ['Risk of scandal', 'warn']] },
    ],
  },
  {
    id: 'donor', minTerm: 2, cond: s => s.pop >= 160, icon: 'coin',
    title: 'A generous friend',
    text: 'Developer Marcus Vane offers $10,000 for your re-election war chest. In return he wants the next public-works contracts without a tender. If you refuse, he will find a candidate who says yes.',
    voices: [['Marcus Vane', 'Friends help friends, mayor. Enemies fund your opponent.'], ['City auditor', 'No-bid contracts always come in over budget.']],
    choices: [
      { label: 'Accept the deal', fx: { money: 10000, integrity: -16, flag: 'donorDeal', mod: { label: 'Overpriced public works', months: 24, upkeep: 150, fac: { business: 6 } } } },
      { label: 'Refuse him', fx: { integrity: 6, flag: 'vaneRival', mod: { label: 'Vane turns on you', months: 12, fac: { business: -4, families: 3 } } } },
    ],
  },
  {
    id: 'migrant_workers', minTerm: 2, cond: s => s.unemp < 0.05 && s.pop >= 150, icon: 'people',
    title: 'Guest workers',
    text: 'Employers cannot fill their posts. A labour agency can ship in workers on short contracts with few rights. The union wants the jobs kept for people who already live here.',
    voices: [['Labour agency', 'Cheap, flexible, gone when you no longer need them.'], ['Union organiser', 'Bring them in as equals or not at all. Otherwise they undercut us.']],
    choices: [
      { label: 'Sign the agency contract', fx: { integrity: -8, mod: { label: 'Guest workers with few rights', months: 24, workforce: 0.12, fac: { business: 8, workers: -9 } } } },
      { label: 'Keep jobs for locals', fx: { mod: { label: 'Labour shortage', months: 12, wage: 5, indMult: 0.88, comMult: 0.95, fac: { workers: 5, business: -8 } } } },
    ],
  },
  {
    id: 'strike', minTerm: 2, cond: s => s.pop >= 180 && G.buildings.some(b => b.type === 'factory'), icon: 'job',
    title: 'The great strike',
    text: 'Factory workers walk out, demanding 15% more pay. Production has stopped. The owners want the police to clear the gates.',
    voices: [['Strike leader', 'We built this city. We want a fair share of it.'], ['Factory owners', 'Every day closed costs us. Clear the gates or we close for good.']],
    choices: [
      { label: 'Back the workers', fx: { integrity: 6, flag: 'chamberRival', mod: { label: 'Fair wages won', months: 18, decay: true, indMult: 0.88, wage: 12, fac: { workers: 12, business: -10 } } } },
      { label: 'Send in the police', fx: { integrity: -16, flag: 'brokeStrike', dark: { authority: 10, suspicion: 6 }, mod: { label: 'Strike crushed', months: 18, decay: true, indMult: 1.05, fac: { workers: -15, business: 8 } } } },
    ],
  },
  {
    id: 'fever', minTerm: 2, cond: s => s.pop >= 200, icon: 'cross',
    title: 'Fever in the east quarter',
    text: 'Doctors report a fast-spreading fever. A quarantine would close shops for three months. Business leaders beg you to keep it quiet.',
    voices: [['Chief physician', 'Close the quarter now and we contain it in weeks.'], ['Merchants\' guild', 'A panic will ruin us faster than any fever.']],
    choices: [
      { label: 'Quarantine and tell the truth', fx: { integrity: 6, mod: { label: 'Quarantine', months: 3, comMult: 0.6, indMult: 0.8, fac: { business: -10, families: 6 } } } },
      { label: 'Downplay it and stay open', fx: { integrity: -12, flag: 'downplayed', fac: { business: 6, workers: 2 }, mod: { label: 'Fever spreading', months: 6, disease: 0.06 }, delay: [{ in: 4, title: 'The fever explodes', text: 'Hospitals overflow. People learn you knew it was serious.', fx: { approval: -8, mod: { label: 'Fever cover-up anger', months: 12, decay: true, approval: -6 } } }] } },
    ],
  },
  {
    id: 'housing_crisis', minTerm: 2, cond: s => s.pop >= 200, icon: 'home',
    title: 'The rent is too high',
    text: 'Rents have doubled in two years. Young workers sleep four to a room while landlords buy up whole streets.',
    voices: [['Tenants\' league', 'Cap the rents or we cannot stay in the city we work in.'], ['Builders\' association', 'Let us build taller and faster, and prices will fall on their own.']],
    choices: [
      { label: 'Introduce rent control', fx: { mod: { label: 'Rent control', months: -1, growth: -0.12, fac: { workers: 8, families: 4, business: -10 } } } },
      { label: 'Scrap building rules', fx: { mod: { label: 'Building free-for-all', months: -1, growth: 0.25, pollution: 0.08, fac: { business: 10, workers: -6 } } } },
    ],
  },
  {
    id: 'school_deal', minTerm: 2, cond: () => G.buildings.some(b => b.type === 'school'), icon: 'book',
    title: 'Who pays for the schools?',
    text: 'Kessler Industries will fund every classroom in the city, if the schools teach what its factories need.',
    voices: [['Kessler director', 'We need welders, not poets.'], ['Head teacher', 'Children are not a factory\'s raw material.']],
    choices: [
      { label: 'Take Kessler\'s money', fx: { money: 4000, mod: { label: 'Factory curriculum', months: -1, eduMult: 0.9, workforce: 0.03, fac: { business: 6, families: -5 } } } },
      { label: 'Fund a broad education ourselves', fx: { mod: { label: 'Broad curriculum', months: -1, upkeep: 150, eduMult: 1.15, fac: { families: 5, business: -3 } } } },
    ],
  },
  // ===== Term 3 =====
  {
    id: 'press', minTerm: 3, cond: () => true, icon: 'book',
    title: 'The Courier bites',
    text: 'The local paper publishes a stinging editorial on your record. Your chief of staff suggests pulling all city advertising until it "corrects its tone".',
    voices: [['Chief of staff', 'They need our ad money more than we need their good opinion.'], ['Editor', 'Print what powerful people do not want printed. That is the job.']],
    choices: [
      { label: 'Squeeze the paper', fx: { integrity: -16, flag: 'pressCensor', approval: 4, dark: { authority: 12, suspicion: 8 }, scandal: { chance: 0.05, title: 'Press freedom scandal', text: 'National papers report you strangled the Courier.', fx: { approval: -9, mod: { label: 'Press scandal', months: 12, decay: true, approval: -6 } } } } },
      { label: 'Give an open interview', fx: { integrity: 4, mod: { label: 'Bad press', months: 6, decay: true, approval: -2 }, gamble: { odds: 0.55, good: { text: 'The interview went well. Readers liked your honesty.', fx: { approval: 6 } }, bad: { good: false, text: 'The interview went badly. You looked defensive.', fx: { approval: -4 } } } } },
    ],
  },
  {
    id: 'water_sale', minTerm: 3, cond: () => G.buildings.some(b => b.type === 'watertower'), icon: 'drop',
    title: 'Selling the water',
    text: 'Your water pipes are old and leaking. AquaPrime offers $20,000 to take over the utility, fix it, and bill citizens directly.',
    voices: [['AquaPrime', 'We run water in forty cities. Yours would be the forty-first, and the best.'], ['Families\' association', 'Water is not a product. Our bills will triple.']],
    choices: [
      { label: 'Sell the water utility', fx: { money: 20000, integrity: -10, flag: 'waterSold', mod: { label: 'Water bills soaring', months: -1, waterFree: 1, fac: { workers: -4, families: -7, business: 4 } } } },
      { label: 'Keep it public and replace the pipes', fx: { money: -6000, integrity: 3, mod: { label: 'New water pipes', months: 12, decay: true, upkeep: 60, fac: { families: 3 } } } },
    ],
  },
  {
    id: 'highway', minTerm: 3, cond: s => s.pop >= 300, icon: 'road',
    title: 'The bypass',
    text: 'The Ministry will fund a regional highway that brings trade and settlers. The cheap route runs straight through the old Mill Street neighbourhood.',
    voices: [['Ministry engineer', 'The straight line is the cheap line, mayor.'], ['Mill Street resident', 'My grandfather built this house. You want to pave it.']],
    choices: [
      { label: 'Bulldoze Mill Street', fx: { integrity: -10, spawnPop: -30, mod: { label: 'Mill Street evictions', months: 24, decay: true, growth: 0.4, fac: { families: -9, business: 9 } } } },
      { label: 'Pay for the long route through the marsh', fx: { money: -12000, mod: { label: 'New highway', months: 24, decay: true, growth: 0.3, pollution: 0.05, fac: { business: 5 } } } },
    ],
  },
  {
    id: 'automation', minTerm: 3, cond: s => s.pop >= 250, icon: 'job',
    title: 'Automate city hall',
    text: 'A tech firm offers to automate permits, billing and records. Running costs would fall by a fifth. So would public-sector jobs.',
    voices: [['Tech firm', 'Your clerks spend all day copying forms. Let machines do it.'], ['Clerks\' union', 'Those clerks are your neighbours.']],
    choices: [
      { label: 'Automate everything', fx: { money: -3000, mod: [{ label: 'Automated city hall', months: -1, upkeepMult: 0.8, jobs: -0.03, fac: { business: 4 } }, { label: 'Clerks laid off', months: 24, decay: true, fac: { workers: -10 } }] } },
      { label: 'Keep human staff', fx: { mod: { label: 'Permit backlog', months: 12, jobs: 0.01, comMult: 0.95, fac: { workers: 5, business: -4 } } } },
    ],
  },
  {
    id: 'prison_labour', minTerm: 3, cond: () => G.buildings.some(b => b.type === 'police'), icon: 'shield',
    title: 'Chain gangs',
    text: 'The police chief proposes using prisoners as unpaid labour for roads and parks. "They owe the city."',
    voices: [['Police chief', 'Hard work straightens out a crooked man.'], ['Prison chaplain', 'Unpaid labour has an older name, mayor.']],
    choices: [
      { label: 'Approve unpaid prison labour', fx: { integrity: -12, flag: 'prisonLabour', dark: { authority: 6, suspicion: 3 }, mod: { label: 'Prison labour', months: -1, upkeepMult: 0.88, fac: { families: 3, workers: -6 } } } },
      { label: 'Paid rehabilitation work', fx: { money: -2500, integrity: 5, mod: { label: 'Rehabilitation programme', months: 18, crime: -0.02, upkeep: 60 } } },
    ],
  },
  {
    id: 'refugees', minTerm: 3, cond: s => s.pop >= 250, icon: 'people',
    title: 'Floods upriver',
    text: 'A dam failure upriver has left 80 people homeless. The Ministry asks which cities can take them in, and pays a grant per family.',
    voices: [['Ministry envoy', 'We will cover their first months. After that, they are yours.'], ['Local worker', 'Eighty more people chasing the same jobs.']],
    choices: [
      { label: 'Welcome all 80', fx: { integrity: 10, money: 4000, spawnPop: 80, mod: { label: 'Strained services', months: 8, decay: true, crime: 0.02, fac: { workers: -5, families: -3 } } } },
      { label: 'Say the city is full', fx: { integrity: -8, mod: { label: 'Ministry displeased', months: 12, income: -300, fac: { workers: 3, families: 3 } } } },
    ],
  },
  {
    id: 'dam', minTerm: 3, cond: s => s.pop >= 300, icon: 'bolt',
    title: 'A dam on the river',
    text: 'Engineers propose a hydro dam on the river. Cheap, clean power for a growing city. It would also flood the valley and end the salmon run your farmers fish.',
    voices: [['Chief engineer', 'Power for a thousand homes, forever, without a puff of smoke.'], ['River fishers', 'No salmon, no smokehouses, no winter food.']],
    choices: [
      { label: 'Build the big dam', fx: { money: -15000, mod: { label: 'Hydro dam', months: -1, powerAdd: 1200, foodMult: 0.9, fac: { greens: -12, business: 4 } } } },
      { label: 'Leave the river wild', fx: { mod: { label: 'Power worries', months: 12, growth: -0.05, foodMult: 1.05, fac: { greens: 6, business: -5 } } } },
    ],
  },
  // ===== Term 4 =====
  {
    id: 'luxury', minTerm: 4, cond: s => s.pop >= 400, icon: 'home',
    title: 'Luxury quarter',
    text: 'Investors want to replace a low-rent district with luxury villas. Tax money would pour in. The tenants would have to go.',
    voices: [['Investor', 'Wealthy residents pay for everyone else\'s schools.'], ['Tenant', 'Where are forty people supposed to go?']],
    choices: [
      { label: 'Approve the redevelopment', fx: { money: 15000, integrity: -14, spawnPop: -40, mod: { label: 'Displaced tenants', months: 18, decay: true, income: 300, fac: { business: 8, workers: -10 } } } },
      { label: 'Reject it', fx: { mod: { label: 'Investors snubbed', months: 12, growth: -0.05, fac: { workers: 4, families: 3, business: -8 } } } },
    ],
  },
  {
    id: 'corporate_hq', minTerm: 4, cond: s => s.pop >= 450, icon: 'job',
    title: 'A corporate headquarters',
    text: 'TechNova wants to move its headquarters here, bringing hundreds of well-paid jobs. Its price: no business tax for ten years.',
    voices: [['TechNova', 'Other cities are begging. We chose to ask you first.'], ['Treasurer', 'Every other business will ask why they still pay.']],
    choices: [
      { label: 'Grant the tax holiday', fx: { mod: { label: 'TechNova HQ', months: -1, jobs: 0.05, wage: 15, growth: 0.3, income: -600, fac: { workers: 5, business: -5 } } } },
      { label: 'No special deals', fx: { integrity: 3, mod: { label: 'TechNova goes elsewhere', months: 12, growth: -0.05, fac: { business: 3, workers: -5 } } } },
    ],
  },
  {
    id: 'rig', minTerm: 3, termOnly: true, cond: () => !G.dark.suspended && !G.dark.seceded && G.monthsLeft <= 6 && G.monthsLeft >= 4 && G.approval < G.need + 6, icon: 'warn',
    title: 'A quiet offer',
    text: 'A man in a grey coat says he can "help with the count" on election night. Twelve points, guaranteed. Nobody will ever know. Probably. Turn him down and he will offer the same help to your rival.',
    voices: [['The fixer', 'Every winner has friends at the count. Be a winner.'], ['Your conscience', 'If they find out, it is over. All of it.']],
    choices: [
      { label: 'Accept his help', fx: { integrity: -40, flag: 'rigged', dark: { authority: 10, suspicion: 10 } }, tags: [['+12 votes', 'pos'], ['35% chance of ruin', 'warn']] },
      { label: 'Throw him out', fx: { integrity: 8, flag: 'rigRival', fac: { greens: 3, business: -2 } } },
    ],
  },
];

// Opponents grow tougher each term.
const OPP_TYPES = [
  { title: 'The Shopkeeper', blurb: 'A friendly local merchant promising lower taxes.' },
  { title: 'The Reformer', blurb: 'A young idealist campaigning on clean government.' },
  { title: 'The Industrialist', blurb: 'A factory baron promising jobs, jobs, jobs.' },
  { title: 'The Populist', blurb: 'A fiery orator who blames you for everything.' },
  { title: 'The Ministry Darling', blurb: 'Backed by the capital, polished and well funded.' },
  { title: 'The Legend', blurb: 'A beloved war hero. Nobody has ever beaten them.' },
];
const ATTACKS = {
  childLabour: { line: 'put children to work in the factories', v: 6 },
  coverUp: { line: 'took money to hide poison in our river', v: 5 },
  surveillance: { line: 'spies on every citizen', v: 3 },
  donorDeal: { line: 'sold city contracts to a donor', v: 5 },
  brokeStrike: { line: 'set police on striking workers', v: 5 },
  pressCensor: { line: 'silenced the free press', v: 6 },
  waterSold: { line: 'sold our water to a corporation', v: 4 },
  downplayed: { line: 'lied about the fever', v: 5 },
  turnedAway: { line: 'turned starving settlers away', v: 3 },
  noMinWage: { line: 'abolished the minimum wage', v: 4 },
  prisonLabour: { line: 'runs chain gangs', v: 3 },
};
