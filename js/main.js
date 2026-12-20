// Ablauf: Startbildschirm, Teamwahl (Land, Verein, beste Sieben), Spielschleife, Anzeige.
import { createMatch, step, nextHalf, displayClock } from './sim.js?v=16';
import { Arena } from './render.js?v=16';
import { TEAMS, COUNTRIES, POS, pickKits, crest } from './teams.js?v=16';
import { createInput } from './input.js?v=16';
import { audio } from './audio.js?v=16';

const $ = s => document.querySelector(s);
const el = (tag, cls, txt) => { const e = document.createElement(tag); if (cls) e.className = cls; if (txt != null) e.textContent = txt; return e; };
const app = $('#app');
const byId = id => TEAMS.find(t => t.id === id);
// Kamera: 'team' = immer in die eigene Angriffsrichtung, 'action' = 2K-Stil (schwenkt bei Ballwechsel), 'tv' = von der Seite
const CAMS = ['team'];   // feste Kamera: immer in die eigene Angriffsrichtung, nicht umstellbar
const cfg = { v: 3, home: 'thw', away: 'scm', diff: 'mittel', len: 150, sound: true, cam: 'team', replay: true };
const adopt = o => { if (!o) return; const keepCam = o.v === 3; Object.assign(cfg, o, keepCam ? null : { cam: 'team' }); cfg.v = 3; cfg.cam = 'team'; };
try { adopt(JSON.parse(localStorage.getItem('hba-cfg3') || localStorage.getItem('hba-cfg2') || 'null')); } catch (e) {}
const save = () => { try { localStorage.setItem('hba-cfg3', JSON.stringify(cfg)); } catch (e) {} };

let arena, input, S = null, mode = 'attract', paused = false, kits = null, acc = 0, last = 0, seenHow = false;
const view = { human: [false, false], me: 0, cam: 'team', held: false, zoom: 1 };
// Zeitlupe bei perfekten Würfen und Wiederholung eigener Tore
let timeScale = 1, slowEnd = 0, rec = [], rpWait = null, rp = null, hintN = 0;
let clampAt = 0;
const snap = S => ({ t: S.t, phase: S.phase, poss: S.poss, goalTeam: S.goalTeam, ctrl: S.ctrl.slice(), lastScorer: S.lastScorer,
  players: S.players.map(p => Object.assign({}, p, { shot: p.shot ? Object.assign({}, p.shot) : null })),
  ball: Object.assign({}, S.ball, { shot: S.ball.shot ? Object.assign({}, S.ball.shot) : null }) });
function endReplay() { if (!rp) return; rp = null; $('#replay').classList.remove('on'); last = performance.now(); if (S) arena.cut(S); }
const sel = { side: 0, country: 'de', show: null };

// ---------------------------------------------------------------- Layout (immer Querformat, kein Zoom)

function layout() {
  const w = window.innerWidth, h = window.innerHeight, rot = h > w * 1.05;
  const aw = rot ? h : w, ah = rot ? w : h;
  app.style.width = aw + 'px'; app.style.height = ah + 'px';
  app.style.transform = rot ? `translate(${w}px,0) rotate(90deg)` : 'none';
  app.classList.toggle('rot', rot);
  app.style.fontSize = Math.max(10, Math.min(22, ah / 25, aw / 54)) + 'px';
  if (input) input.state.rot = rot;
  if (arena) arena.resize(aw, ah);
}

// ---------------------------------------------------------------- Bildschirme

const screens = ['hub', 'select', 'howto', 'settings', 'apphint', 'pause', 'report', 'cup'];
function show(id) { for (const s of screens) $('#' + s).classList.toggle('on', s === id); }
let howBack = 'hub';

function segs() {
  const set = (id, v) => { for (const b of $(id).children) b.classList.toggle('on', b.dataset.v === String(v)); };
  set('#o-diff', cfg.diff); set('#o-diff2', cfg.diff); set('#o-len', cfg.len); set('#o-snd', cfg.sound ? 1 : 0); set('#o-rep', cfg.replay ? 1 : 0);
}

function renderHub() {
  const a = byId(cfg.home), b = byId(cfg.away);
  $('#hub-c0').innerHTML = crest(a, 44); $('#hub-c1').innerHTML = crest(b, 44);
  $('#hub-mu').textContent = a.name + ' · ' + b.name;
}

function flagCss(c) {
  if (c.css) return c.css;
  const [x, y, z] = c.flag, d = c.dir === 'h' ? 'to bottom' : 'to right';
  return `linear-gradient(${d},${x} 33.3%,${y} 33.3% 66.6%,${z} 66.6%)`;
}

function renderSelect() {
  const teams = [byId(cfg.home), byId(cfg.away)];
  teams.forEach((t, i) => { const b = $('#sd' + i); b.classList.toggle('on', sel.side === i); b.firstElementChild.innerHTML = crest(t, 26); b.querySelector('b').textContent = t.name; });
  const lands = $('#lands'); lands.textContent = '';
  for (const c of COUNTRIES) {
    const b = el('button', c.id === sel.country ? 'on' : ''), f = el('span', 'flag'), d = el('div');
    f.style.background = flagCss(c); d.append(el('b', '', c.name), el('small', '', c.league)); b.append(f, d);
    b.addEventListener('click', () => { audio.click(); sel.country = c.id; renderSelect(); });
    lands.append(b);
  }
  const clubs = $('#clubs'); clubs.textContent = '';
  const other = sel.side === 0 ? cfg.away : cfg.home, mine = sel.side === 0 ? cfg.home : cfg.away;
  for (const t of TEAMS.filter(t => t.country === sel.country)) {
    const b = el('button', (t.id === mine ? 'on ' : '') + (t.id === other ? 'taken' : ''));
    const cr = el('div'); cr.innerHTML = crest(t, 34);
    b.append(cr, el('span', '', t.name), el('em', '', t.ovr));
    b.addEventListener('click', () => {
      audio.click(); sel.show = t.id;
      if (t.id !== other) { if (sel.side === 0) cfg.home = t.id; else cfg.away = t.id; }
      renderSelect();
    });
    clubs.append(b);
  }
  renderSheet(byId(sel.show || mine));
  segs();
}

const SPOT = [[11, 30], [25, 70], [50, 81], [75, 70], [89, 30], [50, 49], [50, 14]];
function renderSheet(t) {
  const sh = $('#sheet'); sh.textContent = '';
  const top = el('div', 'sh-top'), cr = el('div'), nm = el('div'), ov = el('div', 'ovr', t.ovr);
  cr.innerHTML = crest(t, 40);
  const c = COUNTRIES.find(c => c.id === t.country);
  nm.append(el('h3', '', t.name), el('span', 'k', c.name + ' · ' + c.league.split(' · ')[0])); ov.append(el('small', '', 'GESAMT'));
  top.append(cr, nm, ov);
  const bars = el('div', 'bars');
  for (const [lab, v] of [['Angriff', t.att], ['Abwehr', t.def], ['Torwart', t.gk]]) { const d = el('div'), i = el('i'), b = el('b'); b.style.width = Math.max(4, (v - 60) / 39 * 100) + '%'; i.append(b); d.append(el('span', '', lab), el('b', '', v), i); bars.append(d); }
  const court = el('div', 'court'); court.append(el('span', 'k tag', 'Beste Sieben'));
  t.start.forEach((p, k) => {
    const ch = el('div', 'chip'), u = el('u', '', p.ovr);
    ch.style.left = SPOT[k][0] + '%'; ch.style.top = SPOT[k][1] + '%';
    if (k === 6) { u.style.setProperty('--kc', '#c6f432'); u.style.setProperty('--kt', '#111'); } else { u.style.setProperty('--kc', t.kit.main); u.style.setProperty('--kt', t.kit.num); }
    ch.append(u, el('b', '', p.short), el('small', '', POS[k] + ' · ' + p.num)); court.append(ch);
  });
  const bench = el('p', 'bench'); bench.append(el('b', '', 'Bank: '), document.createTextNode(t.bench.map(p => p.short + ' ' + p.ovr).join(' · ')));
  sh.append(top, bars, court, bench);
}

function startAttract() {
  const a = TEAMS[(Math.random() * TEAMS.length) | 0]; let b = a; while (b === a) b = TEAMS[(Math.random() * TEAMS.length) | 0];
  kits = pickKits(a, b);
  S = createMatch({ teams: [a, b], human: [false, false], diff: 'mittel', halfLen: 120 });
  view.human = [false, false]; view.cam = cfg.cam; arena.setMatch(S, kits); mode = 'attract'; paused = false; timeScale = 1; view.zoom = 1; rpWait = null; endReplay();
  app.classList.remove('playing'); if (input) input.state.enabled = false;
}

function startMatch() {
  const a = byId(ctx ? cup.me : cfg.home), b = byId(ctx ? ctx.opp : cfg.away);
  kits = pickKits(a, b);
  S = createMatch({ teams: [a, b], human: [true, false], diff: ctx ? ctx.diff : cfg.diff, halfLen: cfg.len });
  view.human = [true, false]; view.me = 0; view.cam = cfg.cam; arena.setMatch(S, kits); mode = 'match'; paused = false; acc = 0;
  timeScale = 1; view.zoom = 1; rec = []; rpWait = null; hintN = 0; endReplay();
  // Einlauf: Kamerafahrt aus der Totalen, dazu die Paarung als Einblendung
  arena.intro = 2.8; S.phaseT = 3.0;
  { const v = $('#vs'); $('#vs-a').textContent = a.name; $('#vs-b').textContent = b.name; v.classList.remove('on'); void v.offsetWidth; v.classList.add('on'); }
  document.documentElement.style.setProperty('--home', kits[0].main); document.documentElement.style.setProperty('--away', kits[1].main);
  $('#ab0').textContent = a.abbr; $('#ab1').textContent = b.abbr; $('#cr0').innerHTML = crest(a, 22); $('#cr1').innerHTML = crest(b, 22);
  input.reset(); input.state.enabled = true;
  app.classList.add('playing'); show(null);
  audio.start(); audio.setOn(cfg.sound);
  if (!seenHow) { seenHow = true; howBack = 'game'; paused = true; show('howto'); }
}

function report(end) {
  const st = S.stats, pc = Math.round(st.poss[0] / (st.poss[0] + st.poss[1]) * 100);
  $('#r-kick').textContent = end ? (S.score[0] > S.score[1] ? 'Abpfiff · Sieg' : S.score[0] < S.score[1] ? 'Abpfiff · Niederlage' : 'Abpfiff · Unentschieden') : 'Halbzeit';
  $('#r-n0').textContent = S.teams[0].name; $('#r-n1').textContent = S.teams[1].name; $('#r-sc').textContent = S.score[0] + ':' + S.score[1];
  const q = t => (st.shots[t] ? Math.round(S.score[t] / st.shots[t] * 100) : 0) + ' %';
  const rows = [[st.shots[0], 'Würfe', st.shots[1]], [q(0), 'Wurfquote', q(1)], [st.saves[0], 'Paraden', st.saves[1]], [st.steals[0], 'Ballgewinne', st.steals[1]], [st.passes[0], 'Pässe', st.passes[1]], [pc + ' %', 'Ballbesitz', (100 - pc) + ' %']];
  const tab = $('#r-tab'); tab.textContent = '';
  for (const r of rows) { const tr = el('tr'); for (const c of r) tr.append(el('td', '', c)); tab.append(tr); }
  const by = {}; for (const s of S.scorers) { const k = s.team + '|' + s.name; by[k] = (by[k] || 0) + 1; }
  const list = t => Object.entries(by).filter(e => e[0].startsWith(t + '|')).sort((a, b) => b[1] - a[1]).slice(0, 5).map(e => e[0].split('|')[1] + ' ' + e[1]).join(', ');
  $('#r-sco').textContent = [list(0) && S.teams[0].abbr + ': ' + list(0), list(1) && S.teams[1].abbr + ': ' + list(1)].filter(Boolean).join('   ·   ');
  { const top = Object.entries(by).sort((x, y) => y[1] - x[1])[0]; if (end && top) $('#r-sco').textContent = 'Spieler des Spiels: ' + top[0].split('|')[1] + ' (' + top[1] + (top[1] === 1 ? ' Tor)' : ' Tore)') + '   ·   ' + $('#r-sco').textContent; }
  $('#r-go').textContent = end ? (ctx ? (S.score[0] === S.score[1] ? 'Wiederholungsspiel' : 'Weiter im Pokal') : 'Revanche') : '2. Halbzeit';
  $('#r-menu').textContent = ctx ? 'Zum Menü' : 'Teams wählen';
  show('report');
}

// ---------------------------------------------------------------- Pokal: acht Teams, drei K.-o.-Runden, der Stand bleibt auf dem Gerät gespeichert

const ROUNDS = ['Viertelfinale', 'Halbfinale', 'Finale'], HARDER = { leicht: 'mittel', mittel: 'schwer', schwer: 'schwer' };
let cup = null, ctx = null;   // ctx ist gesetzt, solange ein Pokalspiel läuft
try { cup = JSON.parse(localStorage.getItem('harz-cup') || 'null'); } catch (e) {}
const saveCup = () => { try { localStorage.setItem('harz-cup', JSON.stringify(cup)); } catch (e) {} };
function newCup() {
  const others = TEAMS.filter(t => t.id !== cfg.home).sort(() => Math.random() - 0.5).slice(0, 7).map(t => t.id);
  cup = { me: cfg.home, alive: [cfg.home, ...others], round: 0, out: false, won: false, log: [] }; saveCup();
}
// Ergebnis des eigenen Spiels eintragen. Die anderen Paarungen werden nach Spielstärke ausgelost.
function cupAdvance(win) {
  cup.log.push(ROUNDS[cup.round] + ' ' + byId(cup.me).abbr + ' ' + S.score[0] + ':' + S.score[1] + ' ' + byId(cup.alive[1]).abbr);
  if (!win) { cup.out = true; saveCup(); return; }
  const next = [cup.me];
  for (let i = 2; i < cup.alive.length; i += 2) { const a = byId(cup.alive[i]), b = byId(cup.alive[i + 1]); next.push(Math.random() < 1 / (1 + Math.pow(10, (b.ovr - a.ovr) / 12)) ? a.id : b.id); }
  cup.alive = next; if (next.length === 1) cup.won = true; else cup.round++; saveCup();
}
function renderCup() {
  if (!cup || !byId(cup.me) || cup.alive.some(id => !byId(id))) newCup();
  const me = byId(cup.me), fin = cup.won || cup.out;
  $('#c-round').textContent = cup.won ? 'Pokalsieger' : cup.out ? 'Ausgeschieden im ' + ROUNDS[cup.round] : ROUNDS[cup.round];
  const box = $('#c-pairs'); box.textContent = '';
  if (fin) { const row = el('div', 'pair mine'), x = el('span'); x.innerHTML = crest(me, 34); row.append(x, el('b', '', cup.won ? me.name + ' gewinnt den Pokal' : me.name + ' ist raus')); box.append(row); }
  else for (let i = 0; i < cup.alive.length; i += 2) {
    const a = byId(cup.alive[i]), b = byId(cup.alive[i + 1]), row = el('div', i === 0 ? 'pair mine' : 'pair'), x = el('span'), y = el('span');
    x.innerHTML = crest(a, 24); y.innerHTML = crest(b, 24); row.append(x, el('b', '', a.name), el('i', '', 'gegen'), el('b', '', b.name), y); box.append(row);
  }
  $('#c-log').textContent = cup.log.join('   ·   ');
  $('#c-go').textContent = fin ? 'Neuer Pokal' : 'Anwurf';
  $('#c-new').style.display = fin ? 'none' : '';
}

// ---------------------------------------------------------------- Ereignisse aus der Simulation

let toastT = 0;
function toast(t, ms) { const e = $('#toast'); e.textContent = t; e.classList.add('on'); toastT = performance.now() + (ms || 1300); }
function timing(e) {
  const t = $('#timing'), good = e.q > 0.8, ok = e.q > 0.45;
  t.textContent = e.quick ? (e.kind === 'hip' ? 'Hüftwurf' : 'Schlagwurf') : good ? 'Perfekt' : ok ? 'Gut' : e.early ? 'Zu früh' : 'Zu spät';
  t.style.color = e.quick ? 'var(--sig)' : good ? 'var(--ok)' : ok ? 'var(--sig)' : 'var(--hot)';
  t.classList.remove('on'); void t.offsetWidth; t.classList.add('on');
}
function onEvent(e) {
  arena.event(e, S);
  if (mode !== 'match') return;
  switch (e.type) {
    case 'whistle': audio.whistle(e.soft); break;
    case 'kickoff': toast('Anwurf ' + S.teams[e.team].abbr); break;
    case 'pass': audio.pass(); if (e.run && e.team === view.me) toast('In den Lauf!', 700); break;
    case 'double': if (e.team === view.me) toast('Doppeln!', 700); break;
    case 'foul': audio.whistle(); break;
    case 'seven': toast('Foul! Siebenmeter ' + S.teams[e.team].abbr, 1800); break;
    case 'catch': audio.catch(); break;
    case 'bounce': audio.bounce(); break;
    case 'feint': audio.feint(); break;
    case 'lunge': audio.feint(); break;
    case 'bump': audio.catch(); if (e.team === view.me) toast('Gestoppt!', 700); break;
    case 'fooled': toast(e.team === view.me ? (e.kind === 'over' ? 'Überzieher!' : 'Ausgetanzt!') : 'Ausgespielt', 800); break;
    case 'clamp': if (e.team === view.me && performance.now() - clampAt > 4000) { clampAt = performance.now(); audio.catch(); toast('Zugemacht!', 700); } break;
    case 'timing': if (e.team === view.me) timing(e); break;
    case 'shot': audio.shot(); audio.ooh();
      // perfekter Wurf: kurze Zeitlupe, die Kamera rückt etwas heran
      if (e.perfect && e.team === view.me) { timeScale = 0.3; slowEnd = performance.now() + 1100; }
      break;
    case 'tackleFail': if (e.team === view.me && e.early && hintN++ < 4) toast('Zugriff halten, bis er prellt', 1000); break;
    case 'goal': {
      audio.goal(); audio.net(); if (e.team === view.me) audio.fanfare();
      const b = $('#banner'), k = kits[e.team], light = k.main === '#f4f4f4';
      b.style.setProperty('--bc', light ? '#14161b' : k.main); b.style.setProperty('--bt', k.main === '#f6c915' || k.main === '#ffd500' || k.main === '#ffd200' ? '#111' : '#fff');
      $('#bwho').textContent = (e.num !== '' ? e.num + ' ' : '') + e.name; $('#bsc').textContent = S.teams[0].abbr + ' ' + S.score[0] + ':' + S.score[1] + ' ' + S.teams[1].abbr;
      b.classList.remove('on'); void b.offsetWidth; b.classList.add('on');
      try { navigator.vibrate && navigator.vibrate(e.team === view.me ? [40, 40, 120] : 60); } catch (_) {}
      if (e.team === view.me && cfg.replay && e.name !== 'Eigentor') rpWait = { goalT: S.t, f: view.me === 0 ? 1 : -1, side: S.ball.y > 10 ? 1 : -1 };
      break;
    }
    case 'save': audio.save(); toast('Parade ' + e.name + '!'); break;
    case 'post': audio.post(); toast('Pfosten!'); break;
    case 'block': audio.save(); toast('Block!'); break;
    case 'steal': audio.catch(); toast(e.team === view.me ? (e.icept ? 'Abgefangen!' : e.clean ? 'Ball herausgespielt!' : 'Ballgewinn!') : 'Ballverlust'); break;
    case 'passive': audio.whistle(); toast('Zeitspiel'); break;
    case 'restart': toast(e.kind === 'gk' ? (e.team === view.me ? 'Abwurf: Mitspieler wählen, Pass drücken' : 'Abwurf ' + S.teams[e.team].abbr) : 'Einwurf ' + S.teams[e.team].abbr, e.kind === 'gk' && e.team === view.me ? 1600 : 900); break;
    case 'horn': audio.horn(); break;
  }
}

// ---------------------------------------------------------------- Schleife

const STEP = 1 / 60;
// Hallenstimmung: im eigenen Angriff klatscht und trommelt das Publikum alle paar Sekunden im Takt
let beat = 0; const BEAT = [0, 0.5, 1.0, 1.25, 1.5];
function crowdBeat(dt) {
  if (mode !== 'match' || !S || S.phase !== 'play' || S.poss !== view.me) return;
  const a = beat % 7, b = a + dt; beat += dt;
  BEAT.forEach((t, i) => { if (a < t && b >= t) { audio.clap(); if (i % 2 === 0) audio.drum(); } });
}
function frame(now) {
  requestAnimationFrame(frame);
  let dt = Math.min(0.1, (now - last) / 1000 || 0); last = now;
  // Bildabstände, die fast genau ein, zwei oder drei Rechenschritte lang sind, zählen als genau so lang.
  // Sonst fällt ab und zu ein Schritt aus oder es laufen zwei auf einmal, und das sieht man als Ruckeln.
  const nf = Math.round(dt / STEP); if (nf >= 1 && nf <= 3 && Math.abs(dt - nf * STEP) < 0.004) dt = nf * STEP;
  if (rp) {
    // Wiederholung: die aufgezeichneten Zustände laufen langsam aus einer tiefen Kamera noch einmal ab
    rp.pos += dt * 0.5 / STEP;
    const i = Math.floor(rp.pos);
    if (i >= rp.frames.length - 1) endReplay();
    else { arena.update(rp.frames[i], dt * 0.5, { human: [false, false], me: view.me, cam: 'replay', rp }, (rp.pos - i) * STEP); arena.render(dt); if (mode === 'match' && S) hud(now); return; }
  }
  if (timeScale < 1 && (now > slowEnd || !S || S.ball.state !== 'shot')) { timeScale = Math.min(1, timeScale + dt * 4); }
  view.zoom += ((timeScale < 1 ? 0.9 : 1) - view.zoom) * Math.min(1, dt * 6);
  dt *= timeScale;
  if (S && !paused) {
    crowdBeat(dt);
    acc += dt; let n = 0;
    if (mode === 'match') view.held = input.held();
    while (acc >= STEP - 1e-6 && n++ < 5) {
      const inp = mode === 'match' ? [input.read(arena.fx, arena.fz), null] : null;
      if (inp) view.aim = inp[0].my;
      step(S, STEP, inp);
      if (S.events.length) { for (const e of S.events) onEvent(e); S.events.length = 0; }
      acc -= STEP;
      if (mode === 'match') {
        rec.push(snap(S)); if (rec.length > 190) rec.shift();
        if (rpWait && S.t > rpWait.goalT + 0.75) {
          const fr = rec.filter(r => r.t > rpWait.goalT - 1.35 && r.t < rpWait.goalT + 0.35);
          if (fr.length > 30) { rp = Object.assign({ frames: fr, pos: 0 }, rpWait); arena.cut(fr[0]); $('#replay').classList.add('on'); }
          rpWait = null; if (rp) break;
        }
      }
      if (mode === 'attract') { if (S.phase === 'half') nextHalf(S); else if (S.phase === 'end') { startAttract(); break; } }
      else if (S.phase === 'half' || S.phase === 'end') { rpWait = null; setTimeout(() => report(S.phase === 'end'), 900); paused = true; input.state.enabled = false; break; }
    }
    if (acc > STEP * 5) acc = 0;
  }
  if (S) arena.update(S, paused ? 0 : dt, view, paused || S.phase === 'pre' ? 0 : Math.max(0, acc));
  arena.render(dt);
  if (mode === 'match' && S) hud(now);
}

let lastClock = '', lastSc = '', lastAtk = null, lastFill = -1, lastStam = -1, lastTired = null, lastHot = -1, lastGk = null;
function hud(now) {
  const c = displayClock(S); if (c !== lastClock) { lastClock = c; $('#clock').textContent = c; }
  const sc = S.score[0] + ':' + S.score[1] + S.half; if (sc !== lastSc) { lastSc = sc; $('#sc0').textContent = S.score[0]; $('#sc1').textContent = S.score[1]; $('#hz').textContent = S.half + '. HALBZEIT'; }
  const p = S.players[S.ctrl[0]], b = S.ball;
  const atk = S.poss === 0 && b.state !== 'loose';
  if (atk !== lastAtk) { lastAtk = atk; $('#pad').classList.toggle('def', !atk); }
  const gkc = p.gk && b.state === 'held' && b.holder === p.id; if (gkc !== lastGk) { lastGk = gkc; $('#pad').classList.toggle('gk', gkc); }
  const hot = atk ? 0 : arena.stealState; if (hot !== lastHot) { lastHot = hot; const bb = $('#btn-b'); bb.classList.toggle('hot', hot === 3); bb.classList.toggle('near', hot === 2); }
  const fill = p.shot && p.shot.human ? Math.min(100, Math.round(p.shot.el / 0.62 * 100)) : 0;
  if (fill !== lastFill) { lastFill = fill; $('#m-fill').setAttribute('stroke-dasharray', fill + ' ' + (100 - fill)); $('#m-zone').setAttribute('opacity', atk ? 1 : 0); }
  const stam = Math.round(p.stam * 100); if (stam !== lastStam) { lastStam = stam; $('#stickbase').style.setProperty('--s', stam); }
  if (p.tired !== lastTired) { lastTired = p.tired; $('#stickbase').classList.toggle('tired', !!p.tired); }
  $('#passive').classList.toggle('on', S.phase === 'play' && S.shotClock > 22 && S.poss === 0);
  if (toastT && now > toastT) { toastT = 0; $('#toast').classList.remove('on'); }
}

// ---------------------------------------------------------------- Start

function fullscreen() {
  try { const e = document.documentElement, rq = e.requestFullscreen || e.webkitRequestFullscreen; const p = rq && rq.call(e); if (p && p.then) p.then(() => { try { screen.orientation.lock('landscape').catch(() => {}); } catch (_) {} setTimeout(layout, 300); }).catch(() => {}); } catch (_) {}
}

function boot(data) {
  if (boot.done) return; boot.done = true;
  if (data && data.cfg) adopt(data.cfg);
  if (!byId(cfg.home)) cfg.home = 'thw'; if (!byId(cfg.away) || cfg.away === cfg.home) cfg.away = cfg.home === 'scm' ? 'fbe' : 'scm';
  arena = new Arena($('#gl')); input = createInput(app);
  layout(); window.addEventListener('resize', layout); window.addEventListener('orientationchange', () => setTimeout(layout, 250));
  startAttract(); renderHub(); segs();

  const click = (s, fn) => $(s).addEventListener('click', e => { audio.start(); audio.click(); fn(e); });
  click('#t-play', () => { sel.side = 0; sel.show = null; sel.country = byId(cfg.home).country; renderSelect(); show('select'); });
  click('#t-how', () => { howBack = 'hub'; show('howto'); });
  click('#t-set', () => { segs(); show('settings'); });
  click('#t-app', () => show('apphint'));
  click('#t-cup', () => { renderCup(); show('cup'); });
  click('#c-back', () => { renderHub(); show('hub'); });
  click('#c-new', () => { newCup(); renderCup(); });
  click('#c-go', () => {
    if (cup.won || cup.out) { newCup(); renderCup(); return; }
    ctx = { opp: cup.alive[1], diff: cup.round === 0 ? cfg.diff : cup.round === 1 ? HARDER[cfg.diff] : 'schwer' }; startMatch();
  });
  click('#app-ok', () => show('hub')); click('#app-full', () => { fullscreen(); show('hub'); });
  click('#set-ok', () => { save(); view.cam = cfg.cam; show('hub'); });
  click('#s-back', () => { save(); renderHub(); show('hub'); });
  click('#s-go', () => { save(); ctx = null; startMatch(); });
  for (let i = 0; i < 2; i++) click('#sd' + i, () => { sel.side = i; sel.show = null; sel.country = byId(i ? cfg.away : cfg.home).country; renderSelect(); });
  click('#h-ok', () => { if (howBack === 'game') { paused = false; show(null); } else show(howBack); });
  const seg = (id, fn) => { for (const b of $(id).children) b.addEventListener('click', () => { audio.click(); fn(b.dataset.v); segs(); }); };
  seg('#o-diff', v => cfg.diff = v); seg('#o-diff2', v => cfg.diff = v); seg('#o-len', v => cfg.len = +v);
  seg('#o-snd', v => { cfg.sound = v === '1'; audio.setOn(cfg.sound); }); seg('#o-rep', v => { cfg.replay = v === '1'; });
  $('#replay').addEventListener('pointerdown', endReplay);
  const pause = () => { if (mode !== 'match' || paused) return; endReplay(); paused = true; input.state.enabled = false; pauseLabels(); show('pause'); };
  const pauseLabels = () => { $('#p-snd').textContent = cfg.sound ? 'Ton aus' : 'Ton an'; };
  $('#pausebtn').addEventListener('click', pause);
  click('#p-go', () => { paused = false; input.reset(); input.state.enabled = true; show(null); });
  click('#p-snd', () => { cfg.sound = !cfg.sound; audio.setOn(cfg.sound); save(); pauseLabels(); });
  click('#p-how', () => { howBack = 'pause'; show('howto'); });
  click('#p-quit', () => { ctx = null; startAttract(); renderHub(); show('hub'); });
  click('#r-go', () => {
    if (S.phase === 'half') { nextHalf(S); paused = false; input.reset(); input.state.enabled = true; show(null); }
    else if (ctx && S.score[0] !== S.score[1]) { cupAdvance(S.score[0] > S.score[1]); ctx = null; startAttract(); renderCup(); show('cup'); }
    else startMatch();
  });
  click('#r-menu', () => { if (ctx) { if (S.phase === 'end' && S.score[0] !== S.score[1]) cupAdvance(S.score[0] > S.score[1]); ctx = null; startAttract(); renderHub(); show('hub'); return; } startAttract(); sel.side = 0; sel.show = null; renderSelect(); show('select'); });
  document.addEventListener('visibilitychange', () => { if (document.hidden) pause(); });
  window.addEventListener('keydown', e => { if (e.code === 'Escape' || e.code === 'KeyP') pause(); });
  try { window.claude?.hot?.snapshot?.(() => ({ cfg })); } catch (e) {}
  requestAnimationFrame(t => { last = t; requestAnimationFrame(frame); });
  window.__hba = { get S() { return S; }, cfg, startMatch, arena, input, view };
}

const hot = window.claude && window.claude.hot;
if (hot && hot.ready) { hot.ready(boot); setTimeout(() => boot({}), 1500); } else boot((hot && hot.data) || {});
