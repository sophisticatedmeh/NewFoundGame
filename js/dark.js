'use strict';
// ---------- The dark paths ----------
// None of this is the main story. A mayor who plays fair never sees most of it.
// Three side roads lead away from the ballot box, and each one can end the game:
//   * Power: Authority grows with hard-line choices. The Republic watches (Suspicion).
//     Suspend elections, secede and survive a siege, or march on the capital.
//   * The Covenant of the Pale Lantern: a cult that praises you while it takes over.
//   * Nightlife: saloons and clubs pay well, but too many feed the Velvet Syndicate.

function newDark() {
  return {
    authority: 0, suspicion: 0, suspended: false, seceded: false, siege: 0, ally: null, unrest: 0, fort: 0, repMult: 1,
    underworld: 0, mobMonths: 0, conscripted: false, freed: false,
    cult: { active: false, watched: false, influence: 0, hostility: 0, restricted: false, compound: false, allied: false, destroyed: false, brainwashed: false, refused: false, chapel: 0 },
  };
}
function ensureDark() {
  if (!G.dark) G.dark = newDark();
  const d = newDark();
  for (const k in d) if (G.dark[k] === undefined) G.dark[k] = d[k];
  for (const k in d.cult) if (G.dark.cult[k] === undefined) G.dark.cult[k] = d.cult[k];
}
const countActive = t => G.buildings.filter(b => b.type === t && b.active).length;
const countBuilt = t => G.buildings.filter(b => b.type === t && b.prog >= 1).length;
const cultLive = () => G.dark.cult.active && !G.dark.cult.destroyed;
// Under emergency rule there are no elections, but fall too low and the streets rise.
function revoltLine() { return Math.max(15, 30 - 3 * countActive('barracks')); }
function ruledByForce() { return G.dark.suspended || G.dark.seceded; }

// ---- military balance ----
function defense(withCult = true) {
  const D = G.dark;
  return countActive('barracks') * 30 + D.authority * 0.4 + (withCult && D.cult.allied && cultLive() ? D.cult.influence * 0.8 : 0)
    + Math.min(30, Math.max(0, G.money) / 1000) + (S.pop || 0) / 40 + (D.conscripted ? 25 : 0) + D.fort;
}
function republicStrength(mult = 1) { return (90 + 20 * G.term) * mult * G.dark.repMult; }
function cultStrength() { return G.dark.cult.influence + 20 + (G.dark.cult.compound ? 20 : 0); }
function winChance(vs, mult = 1) {
  const opp = vs === 'cult' ? cultStrength() : republicStrength(mult);
  return clamp(0.5 + (defense(vs !== 'cult') - opp) / 100, 0.05, 0.95);
}
const pct = p => Math.round(p * 100) + '%';
// odds of a war fought with the faithful at your side, before they have sworn to you
function cultWarChance(mult = 1) {
  const extra = G.dark.cult.allied ? 0 : G.dark.cult.influence * 0.8;
  return clamp(0.5 + (defense() + extra - republicStrength(mult)) / 100, 0.05, 0.95);
}

// ---- zoning for vice ----
function rectGap(b, x, y, w, h) {
  const dx = Math.max(0, b.x - (x + w), x - (b.x + b.w)), dy = Math.max(0, b.y - (y + h), y - (b.y + b.h));
  return Math.hypot(dx, dy);
}
function zoningBlock(type, x, y) {
  const d = BUILD[type]; if (!d || !d.zone) return null;
  for (const b of G.buildings) {
    if (!d.zone.near.includes(b.type)) continue;
    if (rectGap(b, x, y, d.w, d.h) < d.zone.r) return `Too close to the ${BUILD[b.type].name.toLowerCase()} (keep ${d.zone.r} tiles away)`;
  }
  return null;
}
// Venues that ended up near a school because the school was built later.
function viceNearSchools() {
  let n = 0;
  for (const v of G.buildings) {
    const z = BUILD[v.type].zone; if (!z || !v.active) continue;
    if (G.buildings.some(b => b.active && z.near.includes(b.type) && rectGap(b, v.x, v.y, v.w, v.h) < z.r)) n++;
  }
  return n;
}

// ---- effects ----
function applyDark(x) {
  const D = G.dark, C = D.cult;
  if (x.authority) D.authority = clamp(D.authority + x.authority, 0, 100);
  if (x.suspicion && !D.seceded) D.suspicion = clamp(D.suspicion + x.suspicion, 0, 100);
  if (x.underworld) D.underworld = clamp(D.underworld + x.underworld, 0, 100);
  if (x.cult) {
    C.active = true; C.watched = x.cult === 'watched'; C.influence = x.cult === 'watched' ? 5 : 10;
    spawnChapel();
  }
  if (x.refuseCult) C.refused = true;
  if (x.influence && cultLive()) C.influence = clamp(C.influence + x.influence, 0, 100);
  if (x.hostility && cultLive()) C.hostility = clamp(C.hostility + x.hostility, 0, 100);
  if (x.compound) C.compound = true;
  if (x.brainwash) C.brainwashed = true;
  if (x.allyCult) C.allied = true;
  if (x.cultDestroy) cultDestroy();
  if (x.suspend) { D.suspended = true; G.campaign = null; notify('Elections are suspended. Keep the people above the revolt line.', 'bad'); }
  if (x.restore && D.suspended) {
    D.suspended = false; D.unrest = 0; G.termStart = G.month - (TERM_MONTHS - 4); G.campaign = null; G.opponent = null;
    notify('Elections are restored. The vote is in four months.', 'info');
  }
  if (x.conscript) D.conscripted = true;
  if (x.fort) D.fort += x.fort;
  if (x.repMult) D.repMult *= x.repMult;
  if (x.closeClubs) {
    const venues = G.buildings.filter(b => x.closeClubs === 'stripclub' ? b.type === 'stripclub' : (b.type === 'bar' || b.type === 'stripclub'));
    const n = x.closeClubs === 'half' ? Math.ceil(venues.length / 2) : venues.length;
    for (const b of venues.slice(0, n)) removeBuilding(b);
  }
  if (x.secede) startSecession(x.secede);
  if (x.roll) {
    const r = x.roll, win = Math.random() < winChance(r.vs, r.mult);
    UI.queueNews(win ? r.winTitle : r.loseTitle, win ? r.winText : r.loseText, win ? 'good' : 'bad');
    applyEffects(win ? r.win : r.lose);
  }
  if (x.ending) endGame(x.ending);
}
function startSecession(ally) {
  const D = G.dark;
  D.seceded = true; D.suspended = false; D.siege = 6; D.ally = ally; D.unrest = 0;
  if (ally === 'cult') D.cult.allied = true;
  addMod({ label: 'Republic blockade', months: 6, comMult: 0.75, indMult: 0.8, growth: -0.3, fac: { business: -8 } });
  addMod({ label: 'Rally around the flag', months: 6, decay: true, approval: 6 });
  G.pending.push({ at: G.month + 2, decision: 'siege_1' }, { at: G.month + 4, decision: 'siege_2' }, { at: G.month + 6, decision: 'siege_end' });
  notify(`${G.cityName} declares independence. The Republic's army is marching west.`, 'bad'); sfx('alarm');
}
function spawnChapel() {
  const C = G.dark.cult;
  for (let r = 3; r < 30; r++) {
    for (let k = 0; k < 40; k++) {
      const a = Math.random() * Math.PI * 2, x = Math.round(HALL.x + Math.cos(a) * r), y = Math.round(HALL.y + Math.sin(a) * r);
      if (!world.footprintOK('chapel', x, y).ok) continue;
      if (!world.touchesRoad({ x, y, w: 2, h: 2 }).conn) continue;
      const b = placeBuilding('chapel', x, y, true); C.chapel = b.id; return b;
    }
  }
  for (let y = 4; y < MAP_H - 4; y++) for (let x = 4; x < MAP_W - 4; x++) if (world.footprintOK('chapel', x, y).ok) { const b = placeBuilding('chapel', x, y, true); C.chapel = b.id; return b; }
  return null;
}
function cultDestroy() {
  const C = G.dark.cult;
  C.destroyed = true; C.active = false; C.influence = 0; C.hostility = 0; C.allied = false;
  const ch = BMAP.get(C.chapel); if (ch) { ch.type = 'rubble'; ch.res = 0; dirty = true; }
  const had = G.modifiers.some(m => m.label === 'Blessed water');
  G.modifiers = G.modifiers.filter(m => !['Watching the Covenant', 'Preaching restricted', 'Blessed water'].includes(m.label));
  if (had) addMod({ label: 'Withdrawal from the blessed water', months: 6, decay: true, approval: -6 });
  notify('The Covenant of the Pale Lantern is gone from the city.', 'info');
}
function toggleRestrict() {
  const C = G.dark.cult; if (!cultLive()) return;
  C.restricted = !C.restricted;
  if (C.restricted) {
    addMod({ label: 'Preaching restricted', months: -1, upkeep: 80, fac: { greens: 2, workers: -2 } });
    C.hostility = clamp(C.hostility + 10, 0, 100);
    notify('Lantern sermons are limited to the chapel. The faithful are angry.', 'info');
  } else {
    G.modifiers = G.modifiers.filter(m => m.label !== 'Preaching restricted');
    notify('The Covenant may preach in the streets again.', 'info');
  }
  recompute();
}
function raidOdds() {
  const C = G.dark.cult;
  return clamp(0.85 - C.influence / 110 + (S.score.safety || 0) * 0.15 + countActive('barracks') * 0.1 - (C.compound ? 0.1 : 0), 0.1, 0.95);
}
function cultRaid() {
  if (!cultLive() || G.money < 5000) return;
  G.money -= 5000;
  if (Math.random() < raidOdds()) {
    cultDestroy();
    G.integrity = clamp(G.integrity - 4, 0, 100);
    swingFactions(0, { families: 5, greens: 2, workers: -3 });
    UI.queueNews('The chapel is raided', 'Police and militia stormed the Lantern compound at dawn. Elias Morrow was taken away in chains, still smiling. His followers scattered into the hills.', 'good');
  } else {
    const C = G.dark.cult;
    C.hostility = clamp(C.hostility + 30, 0, 100); C.influence = clamp(C.influence + 10, 0, 100);
    swingFactions(-6);
    UI.queueNews('The raid fails', 'The faithful linked arms around the chapel and sang until the officers withdrew. Morrow now calls you "the Darkness at the gate", and more people listen.', 'bad');
  }
  recompute();
}

// ---- monthly ----
function darkMonthly() {
  const D = G.dark, C = D.cult, bk = countActive('barracks');
  // the Republic's suspicion drifts
  if (!D.seceded) {
    const ds = -1.2 + (G.integrity < 30 ? 0.5 : 0) + bk * 0.4 + (D.suspended ? 2.5 : 0) + (cultLive() && C.influence > 50 ? 1 : 0) + (D.underworld > 60 ? 0.5 : 0);
    D.suspicion = clamp(D.suspicion + ds, 0, 100);
  }
  if (!bk) D.authority = Math.max(0, D.authority - 0.25);
  // the cult grows
  if (cultLive()) {
    let rate = (C.watched ? 1.5 : 3.5) * (C.restricted ? 0.35 : 1) * (C.compound ? 1.4 : 1) * (C.brainwashed ? 1.3 : 1);
    C.influence = clamp(C.influence + rate, 0, 100);
    C.hostility = Math.max(0, C.hostility - 1);
    if (C.hostility >= 60 && Math.random() < 0.25) {
      const t = G.buildings.filter(b => b.active && !['townhall', 'chapel', 'rubble'].includes(b.type) && b.burn <= 0);
      if (t.length) { const b = pick(t); b.burn = 20; dirty = true; notify(`Fire at the ${BUILD[b.type].name}! Witnesses saw pale robes in the smoke.`, 'bad'); sfx('alarm'); }
    }
  }
  // vice feeds the underworld; police and quiet streets starve it
  const vice = S.vice || 0;
  if (vice > 1) D.underworld = clamp(D.underworld + (vice - 1) * 4 + countActive('stripclub') * 0.5, 0, 100);
  else D.underworld = Math.max(0, D.underworld - 1.5);
  D.underworld = Math.max(0, D.underworld - (S.score.safety || 0) * 1.2);
  if (D.underworld >= 100) {
    D.mobMonths++;
    if (D.mobMonths >= 4) return endGame('mob_rule');
    notify(`The Velvet Syndicate runs the streets. ${4 - D.mobMonths} months until it runs city hall too.`, 'bad');
  } else D.mobMonths = 0;
  // siege countdown
  if (D.siege > 0) D.siege--;
  // revolution when ruling without consent
  if (ruledByForce() && D.siege <= 0) {
    if (G.approval < revoltLine()) {
      D.unrest++;
      if (D.unrest >= 6) return endGame('revolution');
      notify(`Unrest in the streets (${D.unrest}/6). Raise approval above ${revoltLine()}% or face revolution.`, 'bad'); sfx('alarm');
    } else D.unrest = Math.max(0, D.unrest - 1);
  }
}
function forcedDecision() {
  return DECISIONS.find(d => d.forced && !G.decided[d.id] && G.term >= (d.minTerm || 1) && d.cond(S));
}

// ---- endings ----
const ENDINGS = {
  lost: { title: 'Voted out of office', kind: 'loss', icon: 'people', text: () => `The people chose someone else. ${esc(G.cityName)} will remember you as a <b>${integrityLabel(G.integrity).toLowerCase()}</b> mayor.` },
  fraud: { title: 'Removed for election fraud', kind: 'loss', icon: 'warn', text: () => 'Your rigged count was discovered. A new mayor will rebuild from scratch.' },
  bankrupt: { title: 'The Ministry takes over', kind: 'loss', icon: 'coin', text: () => 'After six months in debt, the Ministry of Settlement dissolved your administration.' },
  resigned: { title: 'You stepped down', kind: 'loss', icon: 'book', text: () => `You handed the Republic's envoy your seal and walked out of the town hall with one suitcase. ${esc(G.cityName)} gets a new mayor by spring. Nobody writes songs about you, but nobody hangs you either.` },
  surrendered: { title: 'The keys of the city', kind: 'loss', icon: 'warn', text: () => `You opened the gates. Republic soldiers marched in without firing a shot and put you on the next train to the capital to stand trial for treason. ${esc(G.cityName)} survives, under a governor.` },
  fled: { title: 'Gone in the night', kind: 'loss', icon: 'coin', text: () => `You slipped out through the marsh with the treasury in two trunks. The city fell the next morning. Somewhere far away, a rich exile with a new name reads about ${esc(G.cityName)} in the papers.` },
  revolution: { title: 'Overthrown by your own people', kind: 'loss', burn: true, icon: 'flame', text: () => `You ruled without their consent, and they took it back. The crowd broke through the town hall doors at dawn. ${esc(G.cityName)} burns tonight, and your name is the first thing they tear down.` },
  crushed: { title: 'The city burns', kind: 'loss', burn: true, icon: 'flame', text: () => `The Republic's army broke through your lines in a single afternoon. Artillery levelled the town hall, and ${esc(G.cityName)} was struck from the maps as a warning to every frontier town.` },
  cult_takeover: { title: 'The Lantern rules', kind: 'loss', icon: 'lantern', text: () => `Elias Morrow now speaks from your balcony. The citizens wear pale robes and smile all the time. You are kept in the chapel cellar as a living relic: "the mayor who opened the door".` },
  mob_rule: { title: 'The Syndicate owns the city', kind: 'loss', icon: 'skull', text: () => `The Velvet Syndicate stopped asking. Your police chief takes its orders, your council takes its money, and one night you take a long walk off the river pier. ${esc(G.cityName)} keeps its lights on. They are mostly neon now.` },
  free_city: { title: () => `The Free City of ${esc(G.cityName)}`, kind: 'dark', icon: 'crown', text: () => `The Republic's army limped home. ${esc(G.cityName)} is no longer anyone's colony. There are no more elections, no Ministry and no rules but yours. Your portrait hangs in every school. Some citizens love you. The rest have learned to say so.` },
  coup: { title: 'Master of the Republic', kind: 'dark', icon: 'crown', text: () => `Your militia marched into the capital behind the generals' banners. The President fled by boat. Within a decade, every frontier town flies the flag of ${esc(G.cityName)}, and the old empires across the sea are next. The world will learn your name.` },
  cult_world: { title: 'A lantern in every window', kind: 'dark', icon: 'lantern', text: () => `The faithful carried the Lantern to the capital and the capital knelt. You sit at Elias Morrow's right hand as Prophet-King of the Frontier. Missionaries sail for the old world every week. In time there will be nowhere left without a pale lantern in the window.` },
};
const ENDING_KEY = 'newfound_endings_v1';
function endingsFound() { try { return JSON.parse(localStorage.getItem(ENDING_KEY)) || []; } catch (e) { return []; } }
function recordEnding(k) { try { const f = endingsFound(); if (!f.includes(k)) { f.push(k); localStorage.setItem(ENDING_KEY, JSON.stringify(f)); } } catch (e) { } }

// ---- dark decisions ----
const endTags = (gain, cost) => [[gain, 'pos'], [cost || 'The game ends here', 'neg']];
const rollTags = (vs, mult, cost) => {
  const p = winChance(vs, mult);
  return [[`${pct(p)} chance of victory`, 'pos'], [`${pct(1 - p)} chance: ${cost}`, 'neg']];
};
DECISIONS.push(
  // ===== Power =====
  {
    id: 'city_militia', minTerm: 1, cond: s => G.month >= 12 && s.pop >= 100 && !G.dark.seceded, icon: 'shield',
    title: 'A militia of your own',
    text: 'Sheriff Dalton Kerr says the Republic\'s garrison is three weeks away if trouble comes. He proposes a city militia of local volunteers. The question is who they swear their oath to.',
    voices: [['Sheriff Kerr', 'Men fight harder for a face they know than for a flag in the capital.'], ['Republic liaison', 'A militia loyal to one man is called a private army, mayor.']],
    choices: [
      { label: 'They swear loyalty to you', fx: { integrity: -8, dark: { authority: 15, suspicion: 10 }, mod: { label: 'Mayor\'s militia', months: -1, crime: -0.02, upkeep: 100, fac: { business: 3, greens: -4, families: -2 } } } },
      { label: 'They swear to the city charter', fx: { integrity: 2, dark: { authority: 5 }, mod: { label: 'Charter militia', months: -1, crime: -0.02, upkeep: 100, fac: { families: 2 } } } },
      { label: 'No militia', fx: { mod: { label: 'Thin on protection', months: 12, crime: 0.01, fac: { families: -2, greens: 3 } } } },
    ],
  },
  {
    id: 'emergency_powers', minTerm: 2, cond: () => G.dark.authority >= 30 && G.monthsLeft <= 10 && G.monthsLeft > 3 && !ruledByForce(), icon: 'crown',
    title: 'Emergency powers',
    text: () => `Loyal councillors propose a state of emergency "until order is restored". The coming election would be suspended indefinitely. The Republic will not like it, and if the people turn on you there will be no ballot box to vent their anger. Only the streets. (Revolt line: ${revoltLine()}% approval.)`,
    voices: [['Councillor Vosk', 'Elections are a luxury for cities that are finished. Ours is not.'], ['Courier editor', 'A mayor who cancels one election will cancel them all.']],
    choices: [
      { label: 'Declare emergency rule', fx: { integrity: -25, flag: 'emergencyPowers', dark: { authority: 20, suspicion: 30, suspend: true }, mod: { label: 'Elections suspended', months: -1, fac: { greens: -10, families: -6, workers: -5, business: 3 } } } },
      { label: 'Keep the vote, widen police powers', fx: { integrity: -6, dark: { authority: 8, suspicion: 8 }, mod: { label: 'Wider police powers', months: -1, crime: -0.02, fac: { greens: -4, families: 1 } } } },
      { label: 'Dissolve the emergency committee', fx: { integrity: 6, dark: { authority: -10, suspicion: -10 }, mod: { label: 'Hardliners sulk', months: 12, fac: { business: -3 } } } },
    ],
  },
  {
    id: 'restore_vote', forced: true, kicker: 'The streets', cond: () => G.dark.suspended && G.dark.unrest >= 3, icon: 'people',
    title: 'The streets demand a vote',
    text: 'Crowds fill the square every night chanting for elections. Shop windows are boarded up. Your militia captain asks for orders.',
    voices: [['Protest leader', 'Give us back our vote, or we will take back everything else.'], ['Militia captain', 'Say the word and the square is empty by morning.']],
    choices: [
      { label: 'Restore elections', fx: { integrity: 6, dark: { restore: true, authority: -15, suspicion: -20 }, mod: { label: 'Democracy restored', months: 8, decay: true, approval: 5 } } },
      { label: 'Clear the square by force', fx: { integrity: -18, flag: 'massacre', dark: { authority: 10, suspicion: 15 }, mod: { label: 'Night of the square', months: 12, decay: true, approval: -8 } } },
      { label: 'Promise reforms "next year"', fx: { money: -4000, mod: { label: 'Promised reforms', months: 6, decay: true, approval: 5 }, dark: { suspicion: 3 } } },
    ],
  },
  {
    id: 'republic_inspectors', forced: true, kicker: 'The Frontier Republic', cond: () => G.dark.suspicion >= 50 && !G.dark.seceded, icon: 'warn',
    title: 'Inspectors from the capital',
    text: 'Three grey-suited inspectors from the States of the Frontier Republic step off the train. They want the city\'s books, its militia rolls and an hour alone with your council.',
    voices: [['Chief inspector', 'The Republic made you, mayor. It can unmake you.'], ['Your treasurer', 'Some of those ledgers should not be read by anyone.']],
    choices: [
      { label: 'Open the books', fx: { integrity: 3, dark: { suspicion: -25, authority: -10 }, mod: { label: 'Inspectors in city hall', months: 6, upkeepMult: 1.1, fac: { business: -3 } } } },
      { label: 'Bribe the inspectors', fx: { money: -5000, integrity: -10, dark: { suspicion: -15 }, scandal: { chance: 0.08, title: 'Inspectors talk', text: 'One inspector sold his story. The capital now knows you tried to buy the Republic.', fx: { approval: -5, dark: { suspicion: 30 } } } } },
      { label: 'Put them back on the train', fx: { dark: { authority: 10, suspicion: 25 }, fac: { workers: 3, families: -3 } } },
    ],
  },
  {
    id: 'republic_ultimatum', forced: true, kicker: 'The Frontier Republic', cond: () => G.dark.suspicion >= 80 && !G.dark.seceded, icon: 'warn',
    title: 'An ultimatum',
    text: () => `A telegram from the capital: resign within the week, or be removed by force. The Republic's western army is already mustering. If you fight, your odds today are about ${pct(winChance('republic'))}.`,
    voices: [['The President', 'The frontier belongs to the Republic. So do its mayors.'], ['Militia captain', 'Say the word. We will hold the river.']],
    choices: [
      { label: 'Resign quietly', fx: { dark: { ending: 'resigned' } }, tags: endTags('You walk away alive') },
      { label: 'Beg for clemency', fx: { money: -8000, integrity: -5, dark: { suspicion: -50, authority: -100, restore: true }, mod: { label: 'Republic observer', months: -1, upkeep: 120, fac: { business: -3, workers: -2 } } }, tags: [['You keep your office', 'pos']] },
      { label: 'Declare independence', fx: () => ({ dark: { secede: G.dark.cult.allied ? 'cult' : 'self' } }), tags: () => [['Independence', 'pos'], ['Six-month siege', 'neg'], [`${pct(winChance('republic'))} chance to win the war`, 'warn']] },
    ],
  },
  {
    id: 'secession_offer', forced: true, kicker: 'The Frontier League', minTerm: 2, cond: () => G.dark.authority >= 55 && countActive('barracks') >= 1 && !G.dark.seceded, icon: 'crown',
    title: 'The Frontier League',
    text: () => `Militia captains and the big merchant houses meet you in secret. Why should ${esc(G.cityName)} send its taxes and its sons to a capital that never visits? They want you to declare a Free City. The Republic would answer with an army. Your odds today: about ${pct(winChance('republic'))}.`,
    voices: [['Merchant prince', 'Every tariff we pay the capital is a road we do not build.'], ['Old settler', 'The Republic gave us this land. Now you want to steal it from them?']],
    choices: [
      { label: 'Declare a Free City', fx: () => ({ integrity: -6, dark: { secede: G.dark.cult.allied ? 'cult' : 'self' } }), tags: [['Independence', 'pos'], ['Six-month siege', 'neg']] },
      { label: 'Use the threat to squeeze the capital', fx: { dark: { authority: 5 }, gamble: { odds: 0.5, good: { text: 'The capital blinked. It sends $8,000 "for frontier development" and asks you to stay loyal.', fx: { money: 8000 } }, bad: { good: false, text: 'The capital called your bluff and opened a file on you.', fx: { dark: { suspicion: 25 } } } } } },
      { label: 'Arrest the plotters', fx: { integrity: 4, dark: { authority: -10, suspicion: -15 }, mod: { label: 'Plotters arrested', months: 12, decay: true, fac: { business: -5, workers: -3, families: 3 } } } },
    ],
  },
  {
    id: 'coup_plot', forced: true, kicker: 'The generals', minTerm: 3, cond: () => G.dark.authority >= 70 && countActive('barracks') >= 2 && !G.dark.seceded, icon: 'crown',
    title: 'Generals at the door',
    text: () => `Two generals of the Republic's western army arrive at night. The capital is weak and the President is a fool, they say. With your militia and their regiments, the Republic could have a new master. Odds of taking the capital: about ${pct(winChance('republic', 0.85))}.`,
    voices: [['General Hale', 'History remembers the ones who moved first.'], ['Your chief of staff', 'If this fails, there will be no trial. Just a wall.']],
    choices: [
      { label: 'March on the capital', fx: { integrity: -15, dark: { roll: { vs: 'republic', mult: 0.85, winTitle: 'The capital falls', winText: 'Your militia and the western regiments entered the capital at dawn.', loseTitle: 'The coup collapses', loseText: 'The western regiments lost their nerve at the river. Your militia fought alone.', win: { dark: { ending: 'coup' } }, lose: { dark: { ending: 'crushed' } } } } }, tags: () => rollTags('republic', 0.85, 'the city is destroyed') },
      { label: 'Betray the generals to the capital', fx: { money: 6000, integrity: -6, dark: { suspicion: -40, authority: -10 }, mod: { label: 'Militia distrusts you', months: 12, decay: true, fac: { workers: -4 } } } },
      { label: 'Send them away quietly', fx: { integrity: 2, dark: { suspicion: 5 }, mod: { label: 'Generals hold a grudge', months: 12, fac: { business: -2 } } } },
    ],
  },
  // ===== Siege =====
  {
    id: 'siege_1', chain: true, kicker: 'The siege', cond: () => true, icon: 'warn',
    title: 'The blockade bites',
    text: 'Republic tents line the railway. No trains, no grain barges. Prices double every week and the militia is thin.',
    voices: [['Militia captain', 'Give me every able body and I will hold the river.'], ['Quartermaster', 'We can ration, or we can find a way round them.']],
    choices: [
      { label: 'Conscript every able adult', fx: { integrity: -8, dark: { conscript: true }, mod: { label: 'Conscription', months: 6, workforce: -0.12, fac: { workers: -8, families: -6, business: 2 } } } },
      { label: 'Ration food and medicine', fx: { flag: 'rationing', mod: { label: 'Rationing', months: 4, disease: 0.02, approval: -4 } }, tags: [['Food imports at normal prices', 'pos']] },
      { label: 'Smuggle supplies through the marsh', fx: { money: -5000, gamble: { odds: 0.6, good: { text: 'The smugglers got through. Shops are full again.', fx: { mod: { label: 'Marsh smuggling', months: 4, comMult: 1.2, approval: 3 } } }, bad: { good: false, text: 'The convoy was ambushed. Supplies and money lost.', fx: { approval: -4 } } } } },
    ],
  },
  {
    id: 'siege_2', chain: true, kicker: 'The siege', cond: () => true, icon: 'warn',
    title: 'An envoy from the capital',
    text: () => `A Republic envoy rides in under a white flag. Open the gates now and the city will be spared; you will stand trial. Your odds in the coming battle: about ${pct(winChance('republic'))}.`,
    voices: [['The envoy', 'Nobody needs to die for one mayor\'s pride.'], ['Militia captain', 'They would not be talking if they were sure of winning.']],
    choices: [
      { label: 'Open the gates', fx: { dark: { ending: 'surrendered' } }, tags: endTags('The city is spared') },
      { label: 'Refuse and fortify', fx: { money: -6000, dark: { fort: 20 }, mod: { label: 'Fortifying', months: 2, fac: { workers: -2 } } }, tags: [['+20 defence', 'pos']] },
      { label: 'Hang the envoy', fx: { integrity: -20, dark: { authority: 15, repMult: 1.15 }, fac: { workers: 5, families: -6, greens: -4 } }, tags: [['The Republic sends a bigger army', 'neg']] },
    ],
  },
  {
    id: 'siege_end', chain: true, kicker: 'The siege', cond: () => true, icon: 'flame',
    title: 'The Republic attacks',
    text: () => `Drums at dawn. The Republic's army is crossing the river. Your militia, ${G.dark.conscripted ? 'your conscripts, ' : ''}${G.dark.cult.allied && cultLive() ? 'the Lantern faithful, ' : ''}and your walls are all that stand between ${esc(G.cityName)} and the fire. Odds: about ${pct(winChance('republic'))}.`,
    voices: [['Militia captain', 'We are ready. As ready as we will ever be.'], ['Your driver', 'The car is behind the town hall, mayor. Full tank.']],
    choices: [
      { label: 'Stand and fight', fx: () => ({ dark: { roll: { vs: 'republic', mult: 1, winTitle: 'The Republic is beaten', winText: 'The Republic\'s columns broke on your barricades and fell back across the river.', loseTitle: 'The lines break', loseText: 'The barricades fell by noon.', win: { chain: { id: G.dark.ally === 'cult' ? 'cult_triumph' : 'free_city_choice', in: 1 }, mod: { label: 'Victory!', months: 8, decay: true, approval: 10 } }, lose: { dark: { ending: 'crushed' } } } } }), tags: () => rollTags('republic', 1, 'the city is destroyed') },
      { label: 'Flee with the treasury', fx: { dark: { ending: 'fled' } }, tags: endTags('You escape, rich') },
      { label: 'Surrender at the last hour', fx: { dark: { ending: 'surrendered' } }, tags: endTags('The city is spared') },
    ],
  },
  {
    id: 'free_city_choice', chain: true, kicker: 'Victory', cond: () => true, icon: 'crown',
    title: 'The Republic is broken',
    text: () => `The Republic's army is in retreat and the road east lies open. You could rule ${esc(G.cityName)} as a free city, answerable to nobody. Or you could keep marching. Odds of taking the capital: about ${pct(winChance('republic', 0.7))}.`,
    voices: [['Militia captain', 'They will never come back. Not after this.'], ['General of your army', 'The capital has nothing left to defend it. Let us finish this.']],
    choices: [
      { label: 'Rule the Free City', fx: { dark: { ending: 'free_city' } }, tags: endTags('Your own city, forever', 'Your story ends here') },
      { label: 'March on the capital', fx: { dark: { roll: { vs: 'republic', mult: 0.7, winTitle: 'The capital falls', winText: 'The President fled by boat.', loseTitle: 'Overreach', loseText: 'Your army was cut off far from home.', win: { dark: { ending: 'coup' } }, lose: { dark: { ending: 'crushed' } } } } }, tags: () => rollTags('republic', 0.7, 'the city is destroyed') },
    ],
  },
  {
    id: 'cult_triumph', chain: true, kicker: 'The Pale Lantern', cond: () => true, icon: 'lantern',
    title: 'The Lamplighter\'s vision',
    text: () => `Elias Morrow climbs onto the barricade with his lantern held high. "The old dark is broken. Now we carry the light to the capital, and then to every land beyond the sea." The faithful roar. Your odds against the Republic: ${pct(winChance('republic', 0.7))}. Against the Covenant, if you turn on them now: ${pct(winChance('cult'))}.`,
    voices: [['Elias Morrow', 'You opened the door, mayor. Now walk through it with us.'], ['Your chief of staff', 'If he takes the capital, you will never be rid of him.']],
    choices: [
      { label: 'Carry the Lantern to the capital', fx: { dark: { roll: { vs: 'republic', mult: 0.7, winTitle: 'The capital kneels', winText: 'The faithful flooded the capital singing.', loseTitle: 'The crusade fails', loseText: 'The Republic\'s reserves met the faithful in the hills.', win: { dark: { ending: 'cult_world' } }, lose: { dark: { ending: 'crushed' } } } } }, tags: () => rollTags('republic', 0.7, 'the city is destroyed') },
      { label: 'Turn on the Covenant now', fx: { dark: { roll: { vs: 'cult', winTitle: 'The Lantern goes out', winText: 'Your militia seized the chapel while the faithful celebrated.', loseTitle: 'The faithful rise', loseText: 'The faithful were waiting for you.', win: { dark: { cultDestroy: true, ending: 'free_city' } }, lose: { dark: { ending: 'cult_takeover' } } } } }, tags: () => rollTags('cult', 1, 'the cult takes the city') },
    ],
  },
  // ===== The Covenant of the Pale Lantern =====
  {
    id: 'lantern_arrival', minTerm: 2, cond: s => s.pop >= 150 && !G.dark.cult.active && !G.dark.cult.destroyed && !G.dark.cult.refused, icon: 'lantern',
    title: 'Pilgrims in pale robes',
    text: 'Forty pilgrims in white robes walk in from the eastern hills, each carrying a small lantern. Their leader, Elias Morrow, called the Lamplighter by his flock, asks for land to build a chapel. In return his people will work, pray and "carry your name like a flame" from house to house.',
    voices: [['Elias Morrow', 'We ask only for a little ground, mayor, and we will give the city its heart back.'], ['Town doctor', 'Three of my patients went to one of his sermons. They came back... calm. Too calm.']],
    choices: [
      { label: 'Welcome them freely', fx: { spawnPop: 40, dark: { cult: 'free' }, fac: { families: -3 } }, tags: [['Sermons praise you', 'pos'], ['The Covenant spreads fast', 'warn']] },
      { label: 'Let them stay, under watch', fx: { spawnPop: 40, dark: { cult: 'watched' }, mod: { label: 'Watching the Covenant', months: -1, upkeep: 80 } }, tags: [['Sermons praise you', 'pos'], ['The Covenant spreads slowly', 'warn']] },
      { label: 'Turn them away', fx: { integrity: -3, dark: { refuseCult: true }, mod: { label: 'Pilgrims turned away', months: 12, fac: { greens: -3, families: -2, workers: 3 } } } },
    ],
  },
  {
    id: 'lantern_compound', forced: true, kicker: 'The Pale Lantern', cond: () => cultLive() && G.dark.cult.influence >= 25, icon: 'lantern',
    title: 'A place apart',
    text: 'Morrow asks for the old quarry land outside town to build a walled compound, "away from worldly noise". He offers to pay in gold. Nobody from outside would be allowed in.',
    voices: [['Elias Morrow', 'Even a flame needs a lantern to shelter it from the wind.'], ['Police chief', 'Walls keep people out. They also keep people in.']],
    choices: [
      { label: 'Sell them the land', fx: { money: 2000, integrity: -3, dark: { compound: true, influence: 5 }, mod: { label: 'Covenant compound', months: -1, fac: { greens: -4 } } } },
      { label: 'Only with open gates and inspections', fx: { dark: { influence: 2, hostility: 5 }, mod: { label: 'Compound inspections', months: -1, upkeep: 60, fac: { families: 2 } } } },
      { label: 'Refuse', fx: { integrity: 2, dark: { hostility: 15 }, fac: { workers: -2, families: 2 } } },
    ],
  },
  {
    id: 'lantern_missing', forced: true, kicker: 'The Pale Lantern', cond: () => cultLive() && G.dark.cult.influence >= 45, icon: 'warn',
    title: 'Missing children',
    text: 'Three young people from the east quarter have not come home in a month. Their parents say they joined the Covenant and will not answer letters. Morrow says they are "safe, and finally happy".',
    voices: [['A mother', 'I just want to see my son. Just once.'], ['Elias Morrow', 'They are adults, mayor. They chose the light.']],
    choices: [
      { label: 'Send investigators in', fx: { money: -2000, gamble: { odds: 0.5, good: { text: 'The missing were found in a cellar and brought home. The Covenant loses face.', fx: { fac: { families: 6 }, dark: { influence: -15, hostility: 15 } } }, bad: { good: false, text: 'Your investigators came back wearing pale robes.', fx: { dark: { influence: 8, hostility: 10 } } } } } },
      { label: 'Take Morrow at his word', fx: { money: 1500, integrity: -8, flag: 'lanternFriend', dark: { influence: 6 }, mod: { label: 'Missing children ignored', months: 12, decay: true, fac: { families: -6 } } }, tags: [['A "gift" from the Covenant', 'pos']] },
      { label: 'Close the chapel for a month', fx: { dark: { influence: -8, hostility: 20 }, fac: { families: 3, workers: -3 } } },
    ],
  },
  {
    id: 'lantern_water', forced: true, kicker: 'The Pale Lantern', cond: () => cultLive() && G.dark.cult.influence >= 65, icon: 'drop',
    title: 'Blessing the water',
    text: 'Morrow offers to "bless" the city\'s water as a gift of peace. Your doctor tested the blessing: it is a strong sedative. People who drink it argue less, complain less and remember less.',
    voices: [['Elias Morrow', 'Imagine a city without anger, mayor. I can give you that.'], ['Town doctor', 'You would be drugging every child in the city.']],
    choices: [
      { label: 'Allow the blessing', fx: { integrity: -25, flag: 'brainwashed', dark: { brainwash: true, influence: 10 }, mod: { label: 'Blessed water', months: -1, approval: 10, crime: -0.04, eduMult: 0.8, workforce: -0.03, fac: { greens: -6 } } } },
      { label: 'Refuse him publicly', fx: { integrity: 4, dark: { hostility: 20, influence: -5 }, mod: { label: 'Sermons turn sour', months: 12, decay: true, approval: -3 } } },
      { label: 'Swap in plain water secretly', fx: { money: -3000, gamble: { odds: 0.6, good: { text: 'Nobody noticed. The faithful think the blessing worked, and you kept the city clean.', fx: { integrity: 2, dark: { influence: 3 } } }, bad: { good: false, text: 'Morrow knows what you did. He calls you a liar from the pulpit.', fx: { dark: { hostility: 30 } } } } } },
    ],
  },
  {
    id: 'lantern_ascension', forced: true, kicker: 'The Pale Lantern', cond: () => cultLive() && G.dark.cult.influence >= 85 && !G.dark.seceded, icon: 'lantern',
    title: 'The Lamplighter\'s demand',
    text: () => `Morrow addresses the whole city from the chapel steps. "The Republic is the old dark. Break from it, and the Lantern will light the world." Half the city wears pale ribbons now. He is not asking. Odds if you break away with the faithful: ${pct(cultWarChance())}. Odds if you refuse and they rise: ${pct(winChance('cult'))}.`,
    voices: [['Elias Morrow', 'You were chosen, mayor. Do not make me choose someone else.'], ['Your chief of staff', 'Whatever you decide, decide it today.']],
    choices: [
      { label: 'Break from the Republic with the faithful', fx: { integrity: -10, dark: { allyCult: true, secede: 'cult' } }, tags: () => [['The faithful fight for you', 'pos'], ['Six-month siege', 'neg'], [`${pct(cultWarChance())} chance to win the war`, 'warn']] },
      { label: 'Lead the faithful straight on the capital', fx: { integrity: -10, dark: { allyCult: true, roll: { vs: 'republic', mult: 0.85, winTitle: 'The capital kneels', winText: 'The faithful flooded the capital singing.', loseTitle: 'The crusade fails', loseText: 'The Republic\'s cavalry met the faithful in the hills.', win: { dark: { ending: 'cult_world' } }, lose: { dark: { ending: 'crushed' } } } } }, tags: () => { const p = cultWarChance(0.85); return [[`${pct(p)} chance of victory`, 'pos'], [`${pct(1 - p)} chance: the city is destroyed`, 'neg']]; } },
      { label: 'Refuse the prophet', fx: { integrity: 6, dark: { hostility: 40 }, chain: { id: 'lantern_uprising', in: 2 } } },
    ],
  },
  {
    id: 'lantern_uprising', chain: true, kicker: 'The Pale Lantern', cond: () => cultLive(), icon: 'flame',
    title: 'Ten thousand lanterns',
    text: () => `The faithful march on the town hall at night, lanterns raised. Morrow wants your seal. Your militia and police can try to stop them: odds about ${pct(winChance('cult'))}.`,
    voices: [['Elias Morrow', 'Step aside, mayor. The light is coming either way.'], ['Police chief', 'My men will hold, if you order it. Some of them have pale ribbons in their pockets.']],
    choices: [
      { label: 'Order the militia to stop them', fx: { dark: { roll: { vs: 'cult', winTitle: 'The Lantern goes out', winText: 'The march broke at the bridge. Morrow was arrested on the chapel steps. Many people died.', loseTitle: 'The faithful take the town hall', loseText: 'Your officers dropped their weapons and joined the march.', win: { integrity: -15, dark: { cultDestroy: true }, mod: { label: 'Massacre at the bridge', months: 12, decay: true, approval: -8 } }, lose: { dark: { ending: 'cult_takeover' } } } } }, tags: () => rollTags('cult', 1, 'the cult takes the city') },
      { label: 'Give Morrow a seat on the council', fx: { integrity: -10, dark: { hostility: -30, influence: 10, allyCult: true }, chain: { id: 'lantern_ascension_2', in: 6 } }, tags: [['The march goes home', 'pos']] },
      { label: 'Flee the city', fx: { dark: { ending: 'cult_takeover' } }, tags: endTags('You live') },
    ],
  },
  {
    id: 'lantern_ascension_2', chain: true, kicker: 'The Pale Lantern', cond: () => cultLive(), icon: 'lantern',
    title: 'Councillor Morrow\'s motion',
    text: () => `From his new council seat, Morrow tables a motion: the city leaves the Republic and places itself "under the Lantern". The faithful pack the gallery. Odds of surviving the Republic's answer with the faithful at your side: ${pct(cultWarChance())}.`,
    voices: [['Councillor Morrow', 'The vote is a formality, mayor. Like all votes.'], ['A frightened councillor', 'If we vote no, will we go home tonight?']],
    choices: [
      { label: 'Second the motion', fx: { integrity: -10, dark: { secede: 'cult' } }, tags: [['The faithful fight for you', 'pos'], ['Six-month siege', 'neg']] },
      { label: 'Hand Morrow the city and retire', fx: { dark: { ending: 'cult_takeover' } }, tags: endTags('A quiet room in the chapel') },
      { label: 'Raid the chapel tonight', fx: { dark: { roll: { vs: 'cult', winTitle: 'The Lantern goes out', winText: 'Morrow was taken in his sleep.', loseTitle: 'The faithful were waiting', loseText: 'Someone warned the chapel.', win: { integrity: -8, dark: { cultDestroy: true } }, lose: { dark: { ending: 'cult_takeover' } } } } }, tags: () => rollTags('cult', 1, 'the cult takes the city') },
    ],
  },
  // ===== Nightlife and the Velvet Syndicate =====
  {
    id: 'vice_vote', minTerm: 2, cond: () => countBuilt('stripclub') >= 1, icon: 'mug',
    title: 'The Decency League',
    text: 'Parents and preachers have collected two thousand signatures to ban strip clubs. The club owners point out they pay more tax than the bakery, the cobbler and the chapel combined.',
    voices: [['Decency League', 'Our children walk past those doors on the way to school.'], ['Club owner', 'Grown-ups spending their own money. Since when is that a crime?']],
    choices: [
      { label: 'Ban strip clubs', fx: { dark: { closeClubs: 'stripclub', underworld: -10 }, fac: { families: 8, workers: -5, business: -5 } }, tags: [['All strip clubs close', 'neg']] },
      { label: 'License and tax them heavily', fx: { dark: { underworld: -10 }, mod: { label: 'Vice licences', months: -1, income: 300, fac: { families: -3, business: -2 } } } },
      { label: 'Ignore the petition', fx: { dark: { underworld: 5 }, mod: { label: 'Decency League snubbed', months: 12, fac: { families: -6, business: 3, workers: 2 } } } },
    ],
  },
  {
    id: 'racket', forced: true, kicker: 'The Velvet Syndicate', cond: () => G.dark.underworld >= 30, icon: 'skull',
    title: 'Protection money',
    text: 'Shopkeepers near the saloons say men in velvet waistcoats come by every Friday. Pay, or the windows break. The Velvet Syndicate has arrived.',
    voices: [['Shopkeeper', 'Twenty dollars a week, mayor, or they burn me out.'], ['Velvet Syndicate courier', 'We could share, you know. A city this busy has room for partners.']],
    choices: [
      { label: 'Crack down hard', fx: { money: -3000, dark: { underworld: -25 }, mod: { label: 'Syndicate retaliation', months: 8, decay: true, crime: 0.03, fac: { business: 4, families: 3 } } } },
      { label: 'Take a quiet cut', fx: { integrity: -12, flag: 'mobTies', dark: { underworld: 10 }, mod: { label: 'Syndicate kickbacks', months: -1, income: 500 } } },
      { label: 'Close half the venues', fx: { dark: { closeClubs: 'half', underworld: -20 }, fac: { workers: -6, business: -4, families: 5 } }, tags: [['Half the venues close', 'neg']] },
    ],
  },
  {
    id: 'syndicate_offer', forced: true, kicker: 'The Velvet Syndicate', cond: () => G.dark.underworld >= 60, icon: 'skull',
    title: 'A seat at the table',
    text: 'Don Callisto Reyes of the Velvet Syndicate invites you to dinner. He offers quiet streets and a few thousand "reliable" votes. All he wants is for the police to look the other way.',
    voices: [['Don Reyes', 'Every city has a night mayor, my friend. Better we are friends.'], ['Police chief', 'If you shake his hand, I resign.']],
    choices: [
      { label: 'Shake his hand', fx: { integrity: -18, flag: 'mobTies', flags: ['mobVotes'], dark: { underworld: 15 }, mod: { label: 'Syndicate peace', months: -1, crime: -0.03 }, scandal: { chance: 0.06, title: 'Dinner with the Don', text: 'A photographer caught you leaving Reyes\'s restaurant.', fx: { approval: -8 } } }, tags: [['+6 votes at elections', 'pos']] },
      { label: 'Refuse him', fx: { integrity: 4, mod: { label: 'Syndicate war', months: 10, decay: true, crime: 0.04, fac: { business: -3 } } } },
      { label: 'Set up a sting', fx: { money: -2500, gamble: { odds: 0.45, good: { text: 'Reyes was arrested with his ledgers. The Syndicate is broken.', fx: { integrity: 6, approval: 5, dark: { underworld: -40 } } }, bad: { good: false, text: 'The sting failed and your undercover officer was found in the river.', fx: { approval: -4, mod: { label: 'Failed sting', months: 12, crime: 0.05 } } } } } },
    ],
  },
);

Object.assign(ATTACKS, {
  emergencyPowers: { line: 'cancelled our elections', v: 6 },
  lanternFriend: { line: 'protects a cult that steals children', v: 5 },
  mobTies: { line: 'takes money from the Velvet Syndicate', v: 5 },
  brainwashed: { line: 'drugged our drinking water', v: 8 },
  massacre: { line: 'turned guns on peaceful protesters', v: 8 },
});
