'use strict';
// ---- the gallows at dawn: the secret ending's cutscene ----
// Drawn in silhouette on a small canvas and scaled up, so it matches the pixel art of the town.
// Everything in front of the sky is one dark colour: no faces, no detail, only shapes against the dawn.
const Cutscene = (() => {
  const W = 256, H = 144, GROUND = 112, INK = '#140d16', FAR = '#3a2537', MID = '#2a1a2a'; // far things sit in the haze, the gallows and the people in front
  const LEN = 15.5; // seconds, black card included
  // where things stand
  const PLAT = { x0: 134, x1: 182, y: 92 }, BEAM_Y = 52, ROPE_X = 152, POST_X = 172, STEP_X = 118;
  const CAPTIONS = [
    [0.4, 5.5, 'The Ministry courtyard. Dawn.'],
    [5.8, 9.6, 'The clerk who stamped your letters was made to watch.'],
    [12.4, LEN, 'On a desk upstairs, a new name is being typed onto a fresh letter of appointment.'],
  ];
  let el, cv, ctx, cap, raf, t0, done, onEnd, birds, sounded, still, queue, qi;

  const lerp = (a, b, k) => a + (b - a) * Math.max(0, Math.min(1, k));
  const ease = k => { k = Math.max(0, Math.min(1, k)); return k * k * (3 - 2 * k); };
  const R = (x, y, w, h, c = INK) => { ctx.fillStyle = c; ctx.fillRect(Math.round(x), Math.round(y), Math.round(w), Math.round(h)); };
  // a filled disc from horizontal spans, so it stays crisp when scaled up
  const disc = (cx, cy, r, c) => { for (let dy = -r; dy <= r; dy++) { const w = Math.round(Math.sqrt(r * r - dy * dy)); R(cx - w, cy + dy, w * 2 + 1, 1, c); } };
  // warm light added on top of the night, in soft steps
  const glow = (cx, cy, r, a) => { ctx.save(); ctx.globalCompositeOperation = 'lighter'; for (let i = 3; i >= 1; i--) disc(cx, cy, Math.round(r * i / 3), `rgba(255,170,80,${(a / 3).toFixed(3)})`); ctx.restore(); };

  // ---- sound: a bell and a thud, from the game's own audio context ----
  function tone(f, at, dur, type, vol) {
    if (typeof AC === 'undefined' || !AC || !UI.sound) return;
    try {
      const now = AC.currentTime + at, o = AC.createOscillator(), g = AC.createGain();
      o.type = type; o.frequency.setValueAtTime(f, now);
      g.gain.setValueAtTime(0.0001, now); g.gain.exponentialRampToValueAtTime(vol, now + 0.01); g.gain.exponentialRampToValueAtTime(0.0001, now + dur);
      o.connect(g).connect(AC.destination); o.start(now); o.stop(now + dur + 0.05);
    } catch (e) { }
  }
  const bell = () => { tone(147, 0, 3.2, 'sine', 0.09); tone(294, 0, 2.2, 'sine', 0.035); tone(441, 0, 1.4, 'triangle', 0.015); };
  const thud = () => { tone(70, 0, 0.35, 'square', 0.06); tone(48, 0.02, 0.5, 'sine', 0.08); };

  // ---- the scene ----
  function sky(t) {
    // the sun climbs a little while it all happens
    const rows = [[0, '#1b1735'], [0.35, '#3a2448'], [0.62, '#7a3a52'], [0.82, '#c86a4e'], [1, '#f2a65a']];
    const g = ctx.createLinearGradient(0, 0, 0, GROUND); for (const [o, c] of rows) g.addColorStop(o, c);
    ctx.fillStyle = g; ctx.fillRect(0, 0, W, GROUND);
    disc(212, Math.round(lerp(92, 84, t / 12)), 13, '#ffd27e');
    disc(212, Math.round(lerp(92, 84, t / 12)), 9, '#ffe2a2');
    for (const [x, y, w] of [[18, 22, 40], [150, 30, 56], [92, 40, 30], [210, 18, 34]]) R(x + (t * 0.6) % 6, y, w, 1, 'rgba(255,190,150,.35)');
  }
  function ministry() {
    const c = FAR;
    R(4, 62, 70, GROUND - 62, c);                // the hall
    R(0, 58, 78, 4, c);                          // cornice
    for (let i = 0; i < 9; i++) R(4 + i * 8, 54, 4, 4, c); // parapet
    R(30, 30, 18, 32, c); R(34, 22, 10, 8, c); R(38, 14, 2, 8, c); // clock tower and spire
    R(36, 36, 6, 6, '#5a3a4c'); R(38.5, 37, 1, 3, c); R(38.5, 39, 2, 1, c); // the clock face: almost six
    R(56, 70, 5, 6, '#f2b45a');               // one lit window upstairs: the desk
    R(57, 70, 1, 6, '#c47a32'); R(56, 72, 5, 1, '#c47a32');
  }
  function wall() {
    R(74, 98, W - 74, GROUND - 98, MID);
    for (let x = 76; x < W; x += 10) R(x, 95, 6, 3, MID);
    R(0, GROUND, W, H - GROUND); // the courtyard floor, in front of everything far
  }
  function gallows(trap) {
    R(PLAT.x0, PLAT.y, PLAT.x1 - PLAT.x0, 3);                 // deck
    for (const x of [PLAT.x0 + 1, PLAT.x0 + 22, PLAT.x1 - 4]) R(x, PLAT.y, 3, GROUND - PLAT.y); // legs
    R(PLAT.x0, PLAT.y + 9, PLAT.x1 - PLAT.x0, 2);             // rail under the deck
    for (let i = 0; i < 5; i++) R(STEP_X + i * 3.2, GROUND - 4 - i * 4, 16 - i * 3.2, 4); // steps
    R(POST_X, BEAM_Y, 3, PLAT.y - BEAM_Y);                     // upright
    R(ROPE_X - 4, BEAM_Y - 1, POST_X - ROPE_X + 7, 3);         // beam
    for (let i = 0; i < 9; i++) R(POST_X - 1 - i, BEAM_Y + 2 + i, 2, 2); // brace
    R(POST_X - 6, PLAT.y - 7, 1, 7); R(POST_X - 7, PLAT.y - 8, 3, 2);    // the lever
    // the trapdoor: a gap in the deck that swings open
    const tx = ROPE_X - 6;
    if (trap > 0) {
      ctx.fillStyle = '#7a3a52'; ctx.fillRect(tx, PLAT.y, 12, 3);
      const a = trap * Math.PI / 2 * 0.95; // the leaf hangs from its hinge
      ctx.save(); ctx.translate(tx, PLAT.y + 1); ctx.rotate(a); R(0, -1, 12, 2); ctx.restore();
    }
  }
  // a figure, 16px tall, feet at (x, y). walk: phase of the stride, or null to stand
  function figure(x, y, o = {}) {
    const step = o.walk == null ? 0 : Math.round(Math.sin(o.walk * Math.PI * 2) * 1.5);
    const bob = o.walk == null ? 0 : Math.abs(step) > 0 ? 0 : -0.5;
    y += bob;
    R(x - 2 + step * 0.5, y - 6, 2, 6); R(x + 0.5 - step * 0.5, y - 6, 2, 6); // legs
    R(x - 2.5, y - 12, 5, 7);            // coat
    if (o.coat) R(x - 3, y - 7, 6, 2);   // the long coats of the marshals
    R(x - 1, y - 14, 2, 2);              // neck
    R(x - 1.5, y - 16.5, 3.5, 3);        // head
    if (o.hat) { R(x - 3.5, y - 15.5, 7, 1); R(x - 1.5, y - 18, 4, 3); }
    if (o.paper) { R(x + 2.5, y - 10, 2, 1); R(x + 3.5, y - 12, 2, 3, '#e9d9bf'); }
    if (o.arms === 'down') { R(x - 3.5, y - 11, 1, 5); R(x + 2.5, y - 11, 1, 5); }
    if (o.lantern) { const lx = x + 3, ly = y - 7; R(lx + 0.5, ly - 3, 1, 2); R(lx, ly - 1, 2, 3, '#ffd27e'); glow(lx + 1, ly + 1, 6, 0.16); }
    // the prisoner's hands are tied behind, so no arms show
  }
  function rope(x0, y0, x1, y1) { // straight rope from the beam down to the knot
    const n = Math.max(Math.abs(x1 - x0), Math.abs(y1 - y0));
    for (let i = 0; i <= n; i++) R(x0 + (x1 - x0) * i / n, y0 + (y1 - y0) * i / n, 1, 1);
  }
  function makeBirds() { return Array.from({ length: 7 }, (_, i) => ({ x: 84 + i * 21 + (i % 2) * 5, y: 94, vx: (i % 2 ? 1 : -1) * (14 + i * 3), vy: -(18 + (i * 7) % 11), wing: i })); }
  function drawBirds(t, flown) {
    for (const b of birds) {
      if (!flown) { R(b.x, b.y - 1, 3, 1); R(b.x + 1, b.y - 2, 1, 1); continue; }
      const k = t - flown, x = b.x + b.vx * k, y = b.y + b.vy * k + 4 * k * k * 0.2;
      const up = Math.floor((t * 9 + b.wing) % 2) === 0;
      R(x, y, 1, 1); R(x - 1, y + (up ? -1 : 1), 1, 1); R(x + 1, y + (up ? -1 : 1), 1, 1);
    }
  }

  // ---- the timeline ----
  const T = { walkEnd: 4.4, climbEnd: 6.0, noose: 6.6, bell: 7.4, drop: 8.8, fade0: 10.6, fade1: 12.2 };
  function gallowsFrame(t) {
    ctx.clearRect(0, 0, W, H);
    sky(t); ministry(); wall();
    const dropK = t < T.drop ? 0 : Math.min(1, (t - T.drop) / 0.18);
    gallows(dropK);
    drawBirds(t, t >= T.drop + 0.05 ? T.drop + 0.05 : 0);
    // the clerk, by the wall, papers in hand
    figure(86, GROUND, { paper: true, arms: 'down' });
    // the march: marshal, prisoner, marshal
    let px, py, walking = null;
    if (t < T.walkEnd) { px = lerp(-14, STEP_X - 2, ease(t / T.walkEnd)); py = GROUND; walking = t * 1.6; }
    else if (t < T.climbEnd) { const k = ease((t - T.walkEnd) / (T.climbEnd - T.walkEnd)); px = lerp(STEP_X - 2, ROPE_X, k); py = Math.round(lerp(GROUND, PLAT.y, Math.min(1, k * 1.6))); walking = t * 1.6; }
    else { px = ROPE_X; py = PLAT.y; }
    const m1x = t < T.climbEnd ? px + 12 : lerp(ROPE_X + 12, POST_X - 6, ease((t - T.climbEnd) / 0.8));
    const m1y = t < T.walkEnd ? GROUND : t < T.climbEnd ? Math.round(lerp(GROUND, PLAT.y, ease((t - T.walkEnd) / (T.climbEnd - T.walkEnd)) * 1.6)) : PLAT.y;
    const m2x = t < T.walkEnd ? px - 12 : lerp(STEP_X - 14, STEP_X - 6, ease((t - T.walkEnd) / 1.2)); // waits at the foot of the steps
    figure(m2x, GROUND, { hat: true, coat: true, arms: 'down', walk: t < T.walkEnd ? t * 1.6 + 0.5 : null });
    figure(Math.min(m1x, POST_X - 6), Math.min(m1y, GROUND), { hat: true, coat: true, arms: 'down', walk: t < T.climbEnd ? t * 1.6 + 0.25 : null });
    // the rope: hanging free, then on, then taut
    if (t < T.noose) { rope(ROPE_X, BEAM_Y + 2, ROPE_X, BEAM_Y + 22); R(ROPE_X - 1, BEAM_Y + 22, 3, 3); R(ROPE_X, BEAM_Y + 23, 1, 1, '#7a3a52'); }
    if (t < T.drop) {
      figure(px, py, { walk: walking });
      if (t >= T.noose) rope(ROPE_X, BEAM_Y + 2, ROPE_X, py - 14);
    } else {
      // the drop, and a slow sway that dies away; shown only as a shape against the sky
      const k = Math.min(1, (t - T.drop) / 0.22), fall = 12 * k * k;
      // whole-pixel shifts, not a canvas rotation, so the shape stays crisp
      const dx = still ? 0 : Math.round(Math.sin((t - T.drop) * 2.4) * 2.2 * Math.exp(-(t - T.drop) * 0.45) * k);
      rope(ROPE_X, BEAM_Y + 2, ROPE_X + dx, PLAT.y + fall - 14);
      figure(ROPE_X + dx, PLAT.y + fall, {});
    }
    // fade to black, then the last card
    const dark = t < T.fade0 ? 0 : Math.min(1, (t - T.fade0) / (T.fade1 - T.fade0));
    const open = Math.max(0, 1 - t / 0.9);
    if (dark || open) { ctx.fillStyle = `rgba(0,0,0,${Math.max(dark, open)})`; ctx.fillRect(0, 0, W, H); }
    if (t >= T.fade1) { R(0, 0, W, H, '#000'); if (t > 13) { const k = Math.min(1, (t - 13) / 0.8); ctx.globalAlpha = k; R(122, 70, 12, 1, '#f2b45a'); ctx.globalAlpha = 1; } }
  }
  // ---- the cabin in the woods: where the marshals find a mayor who ran with the treasury ----
  const NIGHT = '#06070d', PINE_FAR = '#232c4a', PINE_MID = '#0d1120';
  const STARS = Array.from({ length: 46 }, (_, i) => [(i * 53 + 17) % W, (i * 29 + 7) % 74, i % 4]);
  function nightSky(t) {
    const g = ctx.createLinearGradient(0, 0, 0, GROUND);
    for (const [o, c] of [[0, '#05070f'], [0.5, '#0f1630'], [1, '#2a3354']]) g.addColorStop(o, c);
    ctx.fillStyle = g; ctx.fillRect(0, 0, W, GROUND);
    for (const [x, y, k] of STARS) { const a = 0.35 + 0.35 * Math.sin(t * (1.3 + k * 0.4) + x); R(x, y, 1, 1, `rgba(230,232,255,${a.toFixed(2)})`); }
    // a thin crescent moon: the lit disc minus an offset one, row by row
    for (let dy = -7; dy <= 7; dy++) { const w = Math.round(Math.sqrt(49 - dy * dy)), oy = dy + 2, cut = Math.abs(oy) <= 6 ? 49 + 3 - Math.round(Math.sqrt(36 - oy * oy)) : 99; R(46 - w, 26 + dy, Math.max(0, Math.min(46 + w + 1, cut) - (46 - w)), 1, '#ece6cc'); }
  }
  function pine(x, base, h, c) { for (let dy = 0; dy < h; dy++) { const w = Math.round(dy * 0.42) + (dy % 4 === 3 ? 1 : 0); R(x - w, base - h + dy, w * 2 + 1, 1, c); } R(x - 1, base, 3, 3, c); }
  function forest(t) {
    for (let x = -4, i = 0; x < W + 8; x += 11, i++) pine(x, 104, 22 + (i * 7) % 12, PINE_FAR);
    for (const [x, h] of [[8, 52], [22, 44], [226, 48], [246, 56]]) pine(x, 110, h, PINE_MID); // near trees frame the edges, clear of the path
    R(0, GROUND - 6, W, 6, PINE_MID); R(0, GROUND, W, H - GROUND, NIGHT);
  }
  function cabin(t, open) {
    const x0 = 150, x1 = 196, y = 88;
    // smoke from the chimney, drifting
    for (let i = 0; i < 4; i++) { const k = ((t * 0.35 + i * 0.25) % 1); disc(Math.round(189 + k * 10), Math.round(66 - k * 26), 2 + Math.round(k * 3), `rgba(170,180,205,${(0.22 * (1 - k)).toFixed(2)})`); }
    const CAB = '#2e2639'; // a shade lighter than the people, so the arrest reads against the walls
    R(186, 68, 5, 14, CAB);                                    // chimney
    for (let dy = 0; dy <= 16; dy++) { const w = 3 + dy * 1.7; R(173 - w, 72 + dy, w * 2, 1, '#241d2e'); } // roof
    R(x0, y, x1 - x0, GROUND - y, CAB);                        // log walls
    for (let ly = y + 4; ly < GROUND; ly += 5) R(x0, ly, x1 - x0, 1, '#262031'); // the seams between logs
    // the lit window, and its glow
    R(158, 95, 9, 7, '#f2b45a'); R(162, 95, 1, 7); R(158, 98, 9, 1); glow(162, 98, 11, 0.12);
    if (open) {
      const k = Math.min(1, open);
      R(178, 96, Math.round(8 * k), 16, '#f2b45a'); glow(182, 104, 16, 0.18 * k); // the door swings open on a lit room
      ctx.fillStyle = `rgba(242,180,90,${(0.28 * k).toFixed(2)})`; ctx.beginPath(); ctx.moveTo(178, GROUND); ctx.lineTo(186, GROUND); ctx.lineTo(194, H); ctx.lineTo(166, H); ctx.fill();
    } else R(178, 96, 8, 16, '#1b1420');
  }
  const C = { walkIn: [0.6, 5.0], knock1: 5.5, knock2: 6.0, open: 6.8, out: [7.3, 8.3], leave: [8.6, 11.4], fade0: 10.4, fade1: 11.6 };
  function cabinFrame(t) {
    ctx.clearRect(0, 0, W, H);
    nightSky(t); forest(t);
    cabin(t, t < C.open ? 0 : (t - C.open) / 0.4);
    const walk = (a, b) => (t - a) / (b - a);
    let ax, bx, px = null, moving;
    if (t < C.leave[0]) {
      const k = ease(walk(...C.walkIn)); ax = lerp(-18, 194, k); bx = lerp(-34, 150, k); // one each side of the door moving = t > C.walkIn[0] && t < C.walkIn[1];
      if (t >= C.open + 0.3) px = t < C.out[0] ? 182 : lerp(182, 170, ease(walk(...C.out)));
    } else {
      const k = ease(walk(...C.leave)); bx = lerp(150, -40, k); px = lerp(170, -24, k); ax = lerp(194, -8, k); moving = k < 1;
    }
    const stride = moving ? t * 1.7 : null;
    // the prisoner is led out between the two lanterns
    if (px != null && t < C.leave[0] && t < C.out[0]) figure(px, GROUND, {});
    figure(bx, GROUND, { hat: true, coat: true, lantern: true, walk: stride == null ? null : stride + 0.5 });
    if (px != null && !(t < C.leave[0] && t < C.out[0])) figure(px, GROUND, { walk: t > C.out[0] && (t < C.out[1] || t > C.leave[0]) ? t * 1.7 + 0.2 : null });
    figure(ax, GROUND, { hat: true, coat: true, lantern: true, walk: stride });
    const dark = t < C.fade0 ? 0 : Math.min(1, (t - C.fade0) / (C.fade1 - C.fade0)), openK = Math.max(0, 1 - t / 0.9);
    if (dark || openK) { ctx.fillStyle = `rgba(0,0,0,${Math.max(dark, openK)})`; ctx.fillRect(0, 0, W, H); }
  }
  const knock = () => { tone(110, 0, 0.12, 'square', 0.05); tone(82, 0.01, 0.16, 'sine', 0.06); };

  const SCENES = {
    cabin: { len: 12, frame: cabinFrame, caps: [[0.5, 5.4, 'You got as far as the woods.'], [5.6, 11.4, "They found you in a cabin three valleys over, with the Republic's money under the floorboards."]], cues: [[C.knock1, knock], [C.knock2, knock]] },
    gallows: { len: LEN, frame: gallowsFrame, caps: CAPTIONS, cues: [[T.bell, bell], [T.drop, thud]] },
  };

  function captions(t, caps) {
    const c = caps.find(([a, b]) => t >= a && t < b);
    const txt = c ? c[2] : '';
    if (cap.dataset.txt !== txt) { cap.dataset.txt = txt; cap.textContent = txt; cap.classList.toggle('on', !!txt); }
  }
  function tick(now) {
    if (done) return;
    const sc = SCENES[queue[qi]], t = (now - t0) / 1000;
    sc.cues.forEach(([at, fn], i) => { if (!sounded[i] && t >= at) { sounded[i] = 1; fn(); } });
    sc.frame(t); captions(t, sc.caps);
    if (t >= sc.len) { if (++qi >= queue.length) return finish(); t0 = now; sounded = {}; }
    raf = requestAnimationFrame(tick);
  }
  function finish() {
    if (done) return; done = true;
    cancelAnimationFrame(raf); removeEventListener('keydown', onKey, true);
    el.classList.add('out');
    setTimeout(() => { el.remove(); if (onEnd) onEnd(); }, 450);
  }
  function onKey(e) { if (['Escape', 'Enter', ' '].includes(e.key)) { e.preventDefault(); e.stopPropagation(); finish(); } }

  return {
    // play one or more scenes back to back; Skip ends the whole sequence
    play(cb, scenes = ['gallows']) {
      onEnd = cb; done = false; sounded = {}; birds = makeBirds(); queue = scenes; qi = 0;
      still = matchMedia('(prefers-reduced-motion: reduce)').matches;
      el = document.createElement('div'); el.id = 'cutscene'; el.setAttribute('role', 'dialog');
      el.setAttribute('aria-label', scenes.includes('cabin') ? 'Cutscene: marshals arrest you at a cabin in the woods, then the sentence is carried out at dawn, shown in silhouette' : 'Cutscene: the sentence is carried out at dawn, shown in silhouette');
      el.innerHTML = '<div class="cs-bar"></div><canvas width="256" height="144"></canvas><div class="cs-bar"><p class="cs-cap" aria-live="polite"></p></div><button class="cs-skip">Skip ▸</button>';
      document.body.appendChild(el);
      cv = el.querySelector('canvas'); ctx = cv.getContext('2d'); ctx.imageSmoothingEnabled = false; cap = el.querySelector('.cs-cap');
      el.querySelector('.cs-skip').onclick = finish;
      addEventListener('keydown', onKey, true);
      el.querySelector('.cs-skip').focus({ preventScroll: true });
      t0 = performance.now(); raf = requestAnimationFrame(tick);
    },
    // for checking frames by hand
    frameAt(t, scene = 'gallows') { SCENES[scene].frame(t); captions(t, SCENES[scene].caps); },
  };
})();
