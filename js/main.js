// Ablauf: Startbildschirm, Teamwahl (Land, Verein, beste Sieben), Spielschleife, Anzeige.
import { substitute, createMatch, step, nextHalf, displayClock } from './sim.js?v=36';
import { Arena, athleteReady } from './render.js?v=36';
import { emblem } from './logo.js?v=36';
import { TEAMS, COUNTRIES, POS, pickKits, crest, WM_GROUPS } from './teams.js?v=36';
import { createInput } from './input.js?v=36';
import { audio } from './audio.js?v=36';
import * as K from './career.js?v=36';
import * as WMX from './wm.js?v=36';
import { openLink, makeCode, cleanCode, validCode, flat, diff, patch, unflat, makeSmoother, makeRemoteInput } from './net.js?v=36';

const $ = s => document.querySelector(s);
const el = (tag, cls, txt) => { const e = document.createElement(tag); if (cls) e.className = cls; if (txt != null) e.textContent = txt; return e; };
const app = $('#app');
const byId = id => TEAMS.find(t => t.id === id);
// Kamera: 'team' = immer in die eigene Angriffsrichtung, 'action' = 2K-Stil (schwenkt bei Ballwechsel), 'tv' = von der Seite
const CAMS = ['team'];   // feste Kamera: immer in die eigene Angriffsrichtung, nicht umstellbar
const cfg = { v: 3, home: 'thw', away: 'scm', diff: 'mittel', len: 150, sound: true, cam: 'team', replay: true, two: false, seat: '' };
const adopt = o => { if (!o) return; const keepCam = o.v === 3; Object.assign(cfg, o, keepCam ? null : { cam: 'team' }); cfg.v = 3; cfg.cam = 'team'; };
try { adopt(JSON.parse(localStorage.getItem('hba-cfg3') || localStorage.getItem('hba-cfg2') || 'null')); } catch (e) {}
const save = () => { try { localStorage.setItem('hba-cfg3', JSON.stringify(cfg)); } catch (e) {} };

let arena, input, S = null, mode = 'attract', paused = false, kits = null, acc = 0, last = 0, seenHow = false;
const view = { human: [false, false], me: 0, cam: 'team', held: false, zoom: 1 };
let input2 = null; const padEls = [], hudLast = [{}, {}];
// zu zweit an einem Gerät (nicht bei der WM)
const duo = () => view.human[0] && view.human[1] && !online;
const mine = t => view.human[t];
// Zeitlupe bei perfekten Würfen und Wiederholung eigener Tore
let timeScale = 1, slowEnd = 0, rec = [], rpWait = null, rp = null, hintN = 0;
let clampAt = 0, endScene = null, pauseFn = null, startWas = false;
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
  if (input) input.state.rot = input2.state.rot = rot;
  if (arena) arena.resize(aw, ah);
}

// ---------------------------------------------------------------- Bildschirme

const screens = ['hub', 'select', 'howto', 'settings', 'apphint', 'pause', 'report', 'subs', 'online', 'career', 'carnew', 'wm'];
function show(id) { for (const s of screens) $('#' + s).classList.toggle('on', s === id); }
let howBack = 'hub';

function segs() {
  const set = (id, v) => { for (const b of $(id).children) b.classList.toggle('on', b.dataset.v === String(v)); };
  set('#o-two', cfg.two ? 1 : 0); set('#o-seat', cfg.seat); $('#seg-seat').style.display = cfg.two ? '' : 'none'; $('#seg-diff').style.display = cfg.two ? 'none' : '';
  { const k = $('#sd1').querySelector('.k'); if (k) k.textContent = cfg.two ? 'Spieler 2 · Gast' : 'Computer · Gast'; }
  set('#o-diff', cfg.diff); set('#o-diff2', cfg.diff); set('#o-len', cfg.len); set('#o-snd', cfg.sound ? 1 : 0); set('#o-rep', cfg.replay ? 1 : 0);
}

function renderHub() {
  const a = byId(cfg.home), b = byId(cfg.away);
  $('#hub-c0').innerHTML = crest(a, 44); $('#hub-c1').innerHTML = crest(b, 44);
  $('#hub-mu').textContent = a.name + ' · ' + b.name;
  $('#t-wm-k').textContent = wm && !wm.done ? byId(wm.me).name + ' · ' + (wm.out ? 'ausgeschieden' : WMX.STAGE[wm.stage]) : '32 Nationen · echte Gruppen';
  $('#t-car-k').textContent = car ? car.name + ' · ' + byId(car.team).abbr + ' · Stärke ' + Math.floor(car.ovr) : 'Dein Spieler · vom Neuling zum Star';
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
  const pvb = el('div', 'pvbox'), pv = el('div', 'pv'), cv = el('canvas');
  arena.setShow(t); const who = arena.show.who; pv.append(cv, el('span', '', who.num + ' ' + who.short)); pvCanvas = cv; pvb.append(court, pv);
  sh.append(top, bars, pvb, bench);
}
let pvCanvas = null;
// Vorschau zeichnen: die Figur wird unten links in die Spielfläche gerendert und von dort in das kleine Feld kopiert
function drawPreview(dt) {
  const cv = pvCanvas; if (!cv || !cv.isConnected) return;
  const w = cv.clientWidth, h = cv.clientHeight, pr = arena.renderer.getPixelRatio(); if (w < 8 || h < 8) return;
  if (cv.width !== Math.round(w * pr)) { cv.width = Math.round(w * pr); cv.height = Math.round(h * pr); }
  if (!arena.renderShow(dt, w, h)) return;
  const g = arena.renderer.domElement;
  cv.getContext('2d').drawImage(g, 0, g.height - cv.height, cv.width, cv.height, 0, 0, cv.width, cv.height);
}

// ---------------------------------------------------------------- Wechsel
let subBack = 'pause', subSel = -1, tiredSaid = {}, subTeam = 0;
function renderSubs() {
  const t = duo() ? subTeam : view.me; $('#sub-team').style.display = duo() ? '' : 'none'; $('#sub-team').textContent = S.teams[t].abbr + ' · Team wechseln';
  const on = $('#sub-on'), off = $('#sub-off'); on.textContent = ''; off.textContent = '';
  on.append(el('h4', '', 'Auf dem Feld')); off.append(el('h4', '', 'Bank'));
  const row = (pos, q, cls) => { const b = el('button', 'srow ' + cls), i = el('i'), u = el('u', q.fit < 0.8 ? 'low' : q.fit < 0.9 ? 'mid' : ''); u.style.width = Math.round((q.fit - 0.6) / 0.4 * 100) + '%'; i.append(u); b.append(el('small', '', pos), el('small', '', q.num), el('b', '', q.name), el('em', '', q.ovr), i); return b; };
  for (let r = 0; r < 7; r++) {
    const p = S.players[t * 7 + r], b = row(POS[r], p, (subSel === r ? 'on ' : '') + (p.out > 0 ? 'no' : ''));
    b.addEventListener('click', () => { if (p.out > 0) return; audio.click(); subSel = subSel === r ? -1 : r; renderSubs(); }); on.append(b);
  }
  S.bench[t].forEach((q, bi) => {
    const b = row('', q, subSel < 0 ? 'no' : '');
    b.addEventListener('click', () => {
      if (subSel < 0) return;
      if (online && online.role === 'guest') { online.link.send({ k: 'sub', role: subSel, bi }); audio.click(); subSel = -1; toast('Wechsel angefragt', 900); show(subBack); return; }
      if (substitute(S, t, subSel, bi)) { const k = S.events.findIndex(e => e.type === 'sub'); if (k >= 0) { if (online) online.evq.push(Object.assign(netEvent(S.events[k]), { quiet: 1 })); S.events.splice(k, 1); } arena.refig(S, t * 7 + subSel); audio.click(); subSel = -1; renderSubs(); }
      else toast('Gerade nicht möglich', 900);
    }); off.append(b);
  });
  $('#sub-hint').textContent = subSel < 0 ? 'Erst einen Spieler auf dem Feld antippen, dann einen von der Bank' : S.players[t * 7 + subSel].name + ' raus. Wer kommt?';
}


function startAttract() {
  endScene = null; if (arena) arena.cine = null; view.pro = -1;
  const a = TEAMS[(Math.random() * TEAMS.length) | 0]; let b = a; while (b === a) b = TEAMS[(Math.random() * TEAMS.length) | 0];
  kits = pickKits(a, b);
  S = createMatch({ teams: [a, b], human: [false, false], diff: 'mittel', halfLen: 120 });
  view.human = [false, false]; view.cam = cfg.cam; arena.setMatch(S, kits); mode = 'attract'; paused = false; timeScale = 1; view.zoom = 1; rpWait = null; endReplay();
  app.classList.remove('playing'); if (input) input.state.enabled = input2.state.enabled = false;
}

// ---------------------------------------------------------------- Vorspann
// Beim Öffnen läuft eine kurze gestellte Szene in der Halle: Anlauf, Sprungwurf in Zeitlupe über den Block, Tor, dann schlägt das Logo ein.
// Die Szene nutzt die Spielfiguren und ihre Posen, die Spiellogik läuft dabei nicht. Tippen überspringt.
let intro = null;
function beginIntro() {
  if (mode !== 'wait') return;
  const P = S.players, sh = P.find(p => p.team === 0 && !p.gk && p.role === 2) || P[2];
  for (const p of P) { p.vx = p.vy = 0; p.h = 0; p.jumpT = 0; p.shot = null; p.armT = 0; p.blockT = 0; p.stun = 0; p.drib = false; p.feint = 0; p.saveT = 0; p.dive = 0; p.ready = false; p.sprint = false; }
  const def = P.filter(p => p.team === 1 && !p.gk), gk = P.find(p => p.team === 1 && p.gk), own = P.find(p => p.team === 0 && p.gk);
  def.forEach((p, i) => { const y = 4.6 + i * 2.16; p.x = 33.5 + Math.abs(y - 10) * 0.17; p.y = y; p.face = Math.PI; });
  gk.x = 39.2; gk.y = 10.1; gk.face = Math.PI; gk.ready = true; own.x = 0.9; own.y = 10; own.face = 0;
  const spots = [[36.6, 1.6], [28.6, 4.3], [28.6, 15.7], [36.6, 18.4], [34.0, 11.6]];
  P.filter(p => p.team === 0 && !p.gk && p !== sh).forEach((p, i) => { p.x = spots[i][0]; p.y = spots[i][1]; p.face = Math.atan2(10 - p.y, 40 - p.x); });
  sh.x = 20.4; sh.y = 9.7; sh.face = 0;
  S.phase = 'play'; S.poss = 0; S.goalTeam = -1; const b = S.ball; b.state = 'held'; b.holder = sh.id; b.vx = b.vy = 0;
  intro = { ts: 0, real: 0, sh, gk, bl: [def[2], def[3]], goal: false, logoAt: 0, from: null, cam: null };
  mode = 'intro'; $('#intro').classList.add('play'); audio.swell(0.3, 2.2);
}
function introStep(dtReal, dtRaw) {
  const I = intro, sh = I.sh, b = S.ball; I.real += dtRaw;   // Dauer in echter Zeit, damit der Vorspann auf langsamen Geräten nicht ewig läuft
  if (I.real > 11) { endIntro(); return 0; }
  const rate = I.ts > 1.26 && I.ts < 1.64 ? 0.25 : I.ts >= 1.64 && I.ts < 1.86 ? 0.45 : 1, dt = dtReal * rate; I.ts += dt; const t = I.ts, tj = t - 1.2;
  if (tj < 0) { sh.vx = 6.2; sh.x += 6.2 * dt; }
  else if (tj < 0.66) { sh.jumpDur = 0.66; sh.jumpT = 0.66 - tj; sh.h = Math.sin(Math.PI * tj / 0.66) * 0.8; sh.vx = 3.2; sh.x += 3.2 * dt; }
  else { sh.jumpT = 0; sh.h = 0; sh.vx *= Math.pow(0.02, dt); sh.x += sh.vx * dt; }
  if (tj >= 0 && tj < 0.36) { sh.shot = { el: tj, kind: 'jump' }; sh.thr = 'jump'; }
  else if (tj >= 0.36) { sh.shot = null; sh.armT = Math.max(0, 0.4 - (tj - 0.36)); }
  for (const d of I.bl) { const u = Math.min(1, Math.max(0, (tj - 0.04) / 0.52)); d.blockT = tj > 0.04 && tj < 0.62 ? 0.4 : 0; d.h = tj > 0.04 ? Math.sin(Math.PI * u) * 0.34 : 0; }
  if (tj >= 0.36 && !I.goal) {
    // Ball fliegt von der Wurfhand ins lange Eck
    if (!I.from) { const v = arena.figs[sh.id].hand(arena._v); I.from = [v.x + 20, v.z + 10, v.y]; b.state = 'shot'; b.holder = -1; b.vx = 24; b.vy = -3; audio.shot(); }
    const u = Math.min(1, (tj - 0.36) / 0.34); b.x = I.from[0] + (39.75 - I.from[0]) * u; b.y = I.from[1] + (8.72 - I.from[1]) * u; b.h = I.from[2] + (1.62 - I.from[2]) * u + Math.sin(Math.PI * u) * 0.12;
    if (u >= 1) { I.goal = true; arena.event({ type: 'goal', team: 0 }, S); S.phase = 'goal'; S.phaseT = 2.8; S.goalTeam = 0; S.lastScorer = { team: 0, name: sh.name, num: sh.num }; b.state = 'loose'; b.vx = b.vy = 0; audio.net(); audio.goal(); }
  }
  if (I.goal) { b.x = Math.min(40.7, b.x + 2 * dt); b.h = Math.max(0.14, b.h - 3.2 * dt); }
  if (t > 1.62) { I.gk.saveT = Math.max(0.05, 0.8 - (t - 1.62) * 0.9); I.gk.dive = -1; I.gk.saveH = 2; I.gk.y = Math.max(9.2, I.gk.y - 2.4 * dt); }
  // Kamera
  const X = sh.x - 20, Z = sh.y - 10, Y = sh.h; let c;
  if (tj < 0) c = { pos: [X + 6.2 - t * 1.5, 0.75, Z + 2.6 - t * 0.5], look: [X, 1.2, Z], fov: 36 };
  else if (tj < 0.36) { const u = tj / 0.36, a = 0.75 + u * 1.15; c = { pos: [X + Math.cos(a) * 4.4, 0.85 + u * 0.35, Z + Math.sin(a) * 4.4], look: [X + 0.2, 1.25 + Y * 0.9, Z], fov: 31 }; }
  else if (!I.goal) { const u = Math.min(1, (tj - 0.36) / 0.34), a = 1.9 + u * 0.5; c = { pos: [X + Math.cos(a) * (4.4 + u * 1.2), 1.2 + u * 0.9, Z + Math.sin(a) * (4.4 - u * 1.4)], look: [X + (b.x - 20 - X) * (0.25 + 0.6 * u), 1.25 + Y * 0.8 * (1 - u) + 0.3 * u, Z + (b.y - 10 - Z) * 0.7 * u], fov: 31 + u * 9 }; }
  else { const a = 1.25 + (t - 1.9) * 0.22; sh.face += (1.25 - sh.face) * Math.min(1, dt * 5); c = { pos: [X + Math.cos(a) * 4.2, 1.3, Z + Math.sin(a) * 4.2], look: [X, 1.34 + Y * 0.6, Z], fov: 30 }; }
  arena.cine = c;
  if (I.goal && !I.logoAt && t > 2.5) { I.logoAt = I.real; $('#intro').classList.add('logo'); arena.shake = 0.25; audio.drum(); audio.clap(); setTimeout(() => audio.fanfare(), 120); }
  if (I.logoAt && I.real - I.logoAt > 2.1) endIntro();
  return dt;
}
function endIntro(quiet) {
  if (mode !== 'intro' && mode !== 'wait') return;
  intro = null; arena.cine = null; const e = $('#intro'); e.classList.add('out'); setTimeout(() => e.classList.remove('on'), 460);
  if (!quiet) { startAttract(); renderHub(); show('hub'); } else mode = 'attract';
}

// ---------------------------------------------------------------- Online-Duell: Profil, Freunde, Verbindung
// online ist gesetzt, solange ein Raum offen ist oder ein Duell läuft. role 'host' rechnet das Spiel, 'guest' zeigt den Stand des Gastgebers.
let online = null;
const QS = new URLSearchParams(location.search);
const profile = { name: '', code: '', w: 0, d: 0, l: 0, friends: [] };
try { Object.assign(profile, JSON.parse(localStorage.getItem('harz-profile') || '{}')); } catch (e) {}
if (!validCode(profile.code)) { profile.code = makeCode(); try { localStorage.setItem('harz-profile', JSON.stringify(profile)); } catch (e) {} }
if (!Array.isArray(profile.friends)) profile.friends = [];
// nur für Tests mit zwei Fenstern im selben Browser: ?me=CODE gibt dem Fenster ein eigenes Profil, das nicht gespeichert wird
const TESTME = validCode(cleanCode(QS.get('me'))) ? cleanCode(QS.get('me')) : '';
if (TESTME) { profile.code = TESTME; profile.name = 'Test ' + TESTME; profile.friends = []; }
const saveProfile = () => { if (TESTME) return; try { localStorage.setItem('harz-profile', JSON.stringify(profile)); } catch (e) {} };
const myName = () => (profile.name || '').trim() || 'Spieler ' + profile.code.slice(0, 3);
// Einladungen zeigen immer auf die Spielseite: in der Vorschau bei Claude wäre der Link für andere nicht erreichbar
const SITE = 'https://weconn3ct.github.io/handball-arena/';
const joinUrl = () => (/github\.io$|^localhost$|^127\./.test(location.hostname) ? location.origin + location.pathname : SITE) + '?join=' + profile.code;
const WHY = { taken: 'Dein Raum ist schon offen, vielleicht in einem anderen Tab.', none: 'Kein offenes Spiel unter diesem Code. Dein Gegner muss zuerst „Spiel erstellen“ antippen.', net: 'Keine Verbindung zum Vermittlungsdienst. Online-Duelle laufen über die Spielseite im Browser (GitHub), nicht in dieser Vorschau, und brauchen Internet.', lost: 'Verbindung abgerissen.', bye: 'Dein Gegner hat das Spiel verlassen.' };
function netStat(t, bad) { const e = $('#n-stat'); e.textContent = t || ''; e.classList.toggle('bad', !!bad); }
function netWait(t) { const e = $('#netwait'); e.textContent = t || ''; e.classList.toggle('on', !!t); }
function renderOnline() {
  const o = $('#online'); o.classList.toggle('hosting', !!online && online.role === 'host' && !online.up); o.classList.toggle('busy', !!online);
  if (document.activeElement !== $('#n-name')) $('#n-name').value = profile.name || '';
  $('#n-name').placeholder = myName(); $('#n-code').textContent = profile.code; $('#n-team').textContent = byId(cfg.home).name;
  $('#n-rec').textContent = 'Bilanz: ' + profile.w + ' Siege · ' + profile.d + ' Unentschieden · ' + profile.l + ' Niederlagen';
  $('#n-link').textContent = joinUrl();
  const box = $('#n-friends'); box.textContent = '';
  if (!profile.friends.length) box.append(el('p', '', 'Noch niemand. Wer einmal mit dir gespielt hat, steht danach hier. Zum Wiedersehen muss einer von euch „Spiel erstellen“ offen haben, der andere tippt auf „Beitreten“.'));
  for (const f of profile.friends) {
    const r = el('div', 'fr'), go = el('button', '', 'Beitreten'), x = el('button', 'x', '✕'); x.setAttribute('aria-label', f.name + ' entfernen');
    r.append(el('b', '', f.name), el('small', '', f.code + ' · ' + (f.w || 0) + ':' + (f.l || 0)), go, x);
    go.addEventListener('click', () => { audio.click(); netJoin(f.code); });
    x.addEventListener('click', () => { audio.click(); profile.friends = profile.friends.filter(q => q !== f); saveProfile(); renderOnline(); });
    box.append(r);
  }
}
function netFriend(o) {
  if (!o || !validCode(o.code) || o.code === profile.code) return null;
  let f = profile.friends.find(q => q.code === o.code);
  if (!f) { f = { code: o.code, name: '', w: 0, d: 0, l: 0 }; profile.friends.unshift(f); if (profile.friends.length > 20) profile.friends.length = 20; }
  f.name = String(o.name || 'Spieler').slice(0, 14); saveProfile(); return f;
}
function netClose(text, bad) {
  const N = online; online = null; netWait('');
  if (N && N.link) N.link.close();
  if (mode === 'match' && N && N.up) { endScene = null; arena.cine = null; startAttract(); show('online'); }
  renderOnline(); netStat(text || '', bad);
}
const netHandlers = N => ({
  wait() { if (online !== N) return; renderOnline(); netStat('Raum offen. Warte auf deinen Gegner …'); },
  open() {
    if (online !== N) return; N.up = true;
    if (N.role === 'guest') { netStat('Verbunden. Das Spiel startet …'); N.link.send({ k: 'hello', name: myName(), code: profile.code, team: cfg.home }); }
  },
  close(why) { if (online !== N) return; netClose(WHY[why] || 'Verbindung beendet.', why !== 'bye'); },
  msg(d) { if (online === N) netMsg(N, d); }
});
function netOpen(role, code) {
  if (online) netClose('');
  const N = online = { role, code, up: false, opp: null, home: cfg.home, away: cfg.away, len: cfg.len, remote: makeRemoteInput(), smooth: makeSmoother(14, 0.085), prev: null, vals: null, n: 0, evq: [], broke: false, cnt: [0, 0, 0], lastBtn: [0, 0, 0], inKey: '', inAt: 0, oppPause: false, counted: false };
  N.link = openLink(role, code, netHandlers(N), { transport: QS.get('net') === 'bc' ? 'bc' : 'peer', base: new URL('.', location.href).href });
  renderOnline();
}
function netHost() { netOpen('host', profile.code); netStat('Raum wird geöffnet …'); }
function netJoin(code) {
  code = cleanCode(code);
  if (!validCode(code)) { netStat('Der Code hat fünf Zeichen.', true); return; }
  if (code === profile.code) { netStat('Das ist dein eigener Code.', true); return; }
  netOpen('guest', code); netStat('Verbinde mit ' + code + ' …');
}
function netMsg(N, d) {
  if (!d || typeof d !== 'object') return;
  if (N.role === 'host') {
    if (d.k === 'hello') { N.opp = { name: String(d.name || 'Gegner').slice(0, 14), code: cleanCode(d.code) }; netFriend(N.opp); N.home = cfg.home; N.away = byId(d.team) ? d.team : cfg.away; N.len = cfg.len; ctx = null; startMatch(); }
    else if (d.k === 'i' && Array.isArray(d.v)) N.remote.feed(d.v);
    else if (d.k === 'pause') { N.oppPause = !!d.on; netWait(N.oppPause ? 'Gegner pausiert' : ''); }
    else if (d.k === 'go') netGo();
    else if (d.k === 'sub' && S && mode === 'match') substitute(S, 1, d.role | 0, d.bi | 0);
  } else {
    if (d.k === 'init') { N.opp = { name: String(d.name || 'Gegner').slice(0, 14), code: cleanCode(d.code) }; netFriend(N.opp); N.home = byId(d.home) ? d.home : 'thw'; N.away = byId(d.away) ? d.away : 'scm'; N.len = +d.len || 150; ctx = null; startMatch(); }
    else if (d.k === 's' && S && mode === 'match') {
      N.vals = patch(N.vals, d); if (!N.vals) return;
      if (d.e) for (const e of d.e) if (e.type === 'sub' && e.pl) { Object.assign(S.players[e.id], e.pl); if (e.bench) S.bench[e.team] = e.bench; }
      unflat(S, N.vals); N.smooth.push(S, performance.now() / 1000);
      if (d.st) { S.stats = d.st.stats; S.scorers = d.st.scorers; }
      if (d.e) for (const e of d.e) onEvent(e);
      if (S.phase !== 'half' && S.phase !== 'end') N.broke = false;
    }
    else if (d.k === 'pause') { N.oppPause = !!d.on; netWait(N.oppPause ? 'Gegner pausiert' : ''); }
    else if (d.k === 'resume') { paused = false; endScene = null; arena.cine = null; N.broke = true; input.reset(); input.state.enabled = true; show(null); }
  }
}
const netEvent = e => e.type === 'sub' ? Object.assign({}, e, { pl: (p => ({ name: p.name, full: p.full, num: p.num, ovr: p.ovr, fit: p.fit }))(S.players[e.id]), bench: S.bench[e.team] }) : e;
// Gastgeber: Stand an den Gast, rund 30 Mal pro Sekunde, alle vier Sekunden vollständig
function netSend(force) {
  const N = online; if (!N || N.role !== 'host' || !N.up) return;
  if (!force && ++N.n % 2) return;
  const cur = flat(S), m = diff(N.n % 240 < 2 ? null : N.prev, cur); N.prev = cur; m.k = 's';
  if (N.evq.length) { m.e = N.evq; N.evq = []; }
  if (S.phase === 'half' || S.phase === 'end') m.st = { stats: S.stats, scorers: S.scorers };
  N.link.send(m);
}
// Gast: Eingaben zum Gastgeber, Bild aus den empfangenen Ständen
function guestFrame(now) {
  const N = online;
  if (mode !== 'match' || !S) return;
  const I = input.state.enabled ? input.read(arena.fx, arena.fz) : { mx: 0, my: 0, a: 0, b: 0, c: 0, s: 0 }, c = N.cnt, l = N.lastBtn;
  if (I.a && !l[0]) c[0]++; if (I.b && !l[1]) c[1]++; if (I.c && !l[2]) c[2]++; l[0] = I.a; l[1] = I.b; l[2] = I.c;
  const v = [Math.round(I.mx * 100) / 100, Math.round(I.my * 100) / 100, I.s, I.a, I.b, I.c, c[0], c[1], c[2]], key = v.join();
  if (key !== N.inKey || now - N.inAt > 250) { N.inKey = key; N.inAt = now; N.link.send({ k: 'i', v }); }
  view.aim = I.my; view.held = input.held();
  N.smooth.apply(S, now / 1000);
  if ((S.phase === 'half' || S.phase === 'end') && !N.broke && !endScene) { N.broke = true; phaseBreak(); }
}
// Weiter nach Halbzeit oder Abpfiff: gilt für beide, der Gastgeber führt es aus
function netGo() {
  const N = online; if (!N || !S) return;
  if (N.role === 'guest') { N.link.send({ k: 'go' }); toast('Weiter angefragt', 900); return; }
  if (S.phase === 'half') { nextHalf(S); paused = false; input.reset(); input.state.enabled = true; show(null); N.link.send({ k: 'resume' }); }
  else if (S.phase === 'end') startMatch();
}
function netResult() {
  const N = online; if (!N || N.counted || !S) return; N.counted = true;
  const me = view.me, a = S.score[me], b = S.score[1 - me], k = a > b ? 'w' : a < b ? 'l' : 'd', f = N.opp && profile.friends.find(q => q.code === N.opp.code);
  profile[k]++; if (f) f[k] = (f[k] || 0) + 1; saveProfile();
}

// ---------------------------------------------------------------- Karriere: ein eigener Spieler, Saison, Entwicklung, Vereinswechsel
let car = null, cctx = null, proSt = null;   // cctx ist gesetzt, solange ein Karrierespiel läuft; proSt zählt die eigenen Aktionen
try { car = JSON.parse(localStorage.getItem('harz-career') || 'null'); } catch (e) {}
if (car && !K.valid(car, TEAMS)) car = null;
const saveCar = () => { try { if (car) localStorage.setItem('harz-career', JSON.stringify(car)); else localStorage.removeItem('harz-career'); } catch (e) {} };
const POSNAME = ['Linksaußen', 'Rückraum links', 'Rückraum Mitte', 'Rückraum rechts', 'Rechtsaußen', 'Kreisläufer'];
const cn = { role: 2, team: '' };
function renderCarNew() {
  const clubsEl = $('#cn-clubs'), pos = $('#cn-pos'), list = K.startClubs(TEAMS); if (!cn.team) cn.team = list[0].id;
  pos.textContent = ''; POS.slice(0, 6).forEach((p, i) => { const b = el('button', i === cn.role ? 'on' : '', p); b.addEventListener('click', () => { audio.click(); cn.role = i; renderCarNew(); }); pos.append(b); });
  $('#cn-posname').textContent = POSNAME[cn.role];
  clubsEl.textContent = '';
  for (const t of list) { const b = el('button', t.id === cn.team ? 'on' : ''), x = el('span'); x.innerHTML = crest(t, 22); b.append(x, el('b', '', t.name), el('em', '', t.rating)); b.addEventListener('click', () => { audio.click(); cn.team = t.id; renderCarNew(); }); clubsEl.append(b); }
}
function proLine(o) { return 'Note ' + o.note.toFixed(1) + ' · ' + o.goals + (o.goals === 1 ? ' Tor' : ' Tore') + ' · ' + o.assists + (o.assists === 1 ? ' Vorlage' : ' Vorlagen'); }
function renderCareer(out) {
  if (!car) { renderCarNew(); show('carnew'); return; }
  const club = byId(car.team), fx = K.nextFixture(car), nR = car.rounds.length;
  $('#ca-cr').innerHTML = crest(club, 30); $('#ca-name').textContent = car.name;
  $('#ca-when').textContent = '#' + K.freeNum(club, car.num, car.role) + ' · ' + POSNAME[car.role] + ' · ' + club.name + ' · Saison ' + car.season + ' · ' + car.league + ' · ' + (car.done ? 'beendet' : 'Spieltag ' + (car.round + 1) + ' von ' + nR);
  // links: nächstes Spiel oder Saisonende mit Angeboten
  const nx = $('#ca-next'); nx.textContent = '';
  if (out && !out.bye) nx.append(el('p', 'k', (out.simulated ? 'Simuliert' : 'Gespielt') + ': ' + club.abbr + ' ' + out.gf + ':' + out.ga + ' ' + byId(out.opp).abbr + ' · ' + proLine(out) + (out.up ? ' · Stärke steigt auf ' + Math.floor(car.ovr) : '')));
  if (car.done) {
    const h = car.history[car.history.length - 1];
    nx.append(el('h4', '', 'Saison ' + h.season + ' beendet'), el('p', 'lastg', 'Platz ' + h.place + ' von ' + h.of + ' · ' + h.games + ' Spiele · ' + h.goals + ' Tore · Note ' + h.avg.toFixed(1)));
    nx.append(el('p', 'k', car.offers.length ? 'Angebote für die neue Saison' : 'Kein Angebot. Spiel dich in den Vordergrund.'));
    for (const id of car.offers) { const t = byId(id), b = el('button', 'offer'), x = el('span'); x.innerHTML = crest(t, 22); const d = el('div'); d.append(el('b', '', 'Wechsel zu ' + t.name), el('em', '', 'Stärke ' + t.rating + ' · ' + K.leagueFor(TEAMS, id).name)); b.append(x, d); b.addEventListener('click', () => { audio.click(); if (K.nextSeason(car, TEAMS, id)) { saveCar(); renderCareer(); toast('Willkommen bei ' + t.name, 1800); } }); nx.append(b); }
    const stay = el('button', 'go', 'Bleiben'); stay.addEventListener('click', () => { audio.click(); if (K.nextSeason(car, TEAMS, car.team)) { saveCar(); renderCareer(); } }); nx.append(stay);
  } else if (fx.bye) {
    nx.append(el('h4', '', 'Spielfrei'), el('p', 'lastg', 'An diesem Spieltag hat dein Verein kein Spiel.'));
    const go = el('button', 'go', 'Weiter'); go.addEventListener('click', () => { audio.click(); K.finishRound(car, TEAMS, null, null, cfg.len); saveCar(); renderCareer(); }); nx.append(go);
  } else {
    const opp = byId(fx.opp), f = el('div', 'fix'), a = el('span'), b = el('span'); a.innerHTML = crest(club, 26); b.innerHTML = crest(opp, 26);
    f.append(a, el('span', '', club.abbr), el('i', '', 'gegen'), el('span', '', opp.abbr), b);
    nx.append(el('h4', '', 'Nächstes Spiel'), f, el('p', 'lastg', opp.name + ' · Stärke ' + opp.rating + (fx.home ? ' · Heimspiel' : ' · Auswärtsspiel')));
    const row = el('div', 'row'), go = el('button', 'go', 'Spielen'), sim = el('button', 'go ghost', 'Simulieren');
    go.addEventListener('click', () => { audio.start(); audio.click(); cctx = { opp: fx.opp }; ctx = null; startMatch(); });
    sim.addEventListener('click', () => { audio.click(); const o = K.finishRound(car, TEAMS, null, null, cfg.len); saveCar(); renderCareer(o); });
    row.append(go, sim); nx.append(row);
  }
  if (car.last.length) { nx.append(el('p', 'k', 'Letzte Spiele')); for (const g of car.last) { const p = el('p', 'lastg'), r = g.gf > g.ga ? 'S' : g.gf < g.ga ? 'N' : 'U'; p.append(el('b', r === 'S' ? 'w' : r === 'N' ? 'l' : '', r + ' ' + g.gf + ':' + g.ga), document.createTextNode(' ' + byId(g.opp).abbr + ' '), el('span', '', '· ' + proLine(g))); nx.append(p); } }
  // Mitte: Tabelle
  const tb = $('#ca-tab'), tab = el('table', 'tab'); tb.textContent = ''; tb.append(el('h4', '', 'Tabelle'));
  K.standings(car).forEach((r, i) => { const tr = el('tr', r.id === car.team ? 'me' : ''), d = r.gf - r.ga; for (const c of [i + 1, byId(r.id).name, r.p, (d > 0 ? '+' : '') + d, r.pts]) tr.append(el('td', '', c)); tab.append(tr); });
  const tw = el('div', 'tw'); tw.append(tab); tb.append(tw); const meRow = tab.querySelector('tr.me'); if (meRow) setTimeout(() => { tw.scrollTop = Math.max(0, meRow.offsetTop - tw.clientHeight / 2); }, 0);
  // rechts: der eigene Spieler
  const me = $('#ca-me'); me.textContent = '';
  const ov = el('div', 'ovr'), bar = el('div', 'xpbar'), u = el('u'); u.style.width = Math.round((car.ovr - Math.floor(car.ovr)) * 100) + '%'; bar.append(u);
  ov.append(el('b', '', Math.floor(car.ovr)), el('span', '', 'Stärke · nächster Punkt'));
  const kv = el('dl', 'kv'), add = (k, v) => { kv.append(el('dt', '', k), el('dd', '', v)); }, c = car.cur, t = car.total;
  add('Saison: Spiele', c.games); add('Tore', c.goals); add('Vorlagen', c.assists); add('Ø Note', c.games ? (c.notes / c.games).toFixed(1) : '–');
  add('Karriere: Spiele', t.games); add('Tore', t.goals); add('Ø Note', t.games ? (t.notes / t.games).toFixed(1) : '–');
  me.append(el('h4', '', 'Dein Spieler'), ov, bar, kv);
  if (car.history.length) { me.append(el('p', 'k', 'Laufbahn')); for (const h of car.history.slice(-4).reverse()) me.append(el('p', 'lastg', 'Saison ' + h.season + ' · ' + byId(h.team).abbr + ' · Platz ' + h.place + ' · ' + h.goals + ' Tore · Stärke ' + h.ovr)); }
  const del = el('button', 'linkb', 'Laufbahn beenden'); let sure = false;
  del.addEventListener('click', () => { audio.click(); if (!sure) { sure = true; del.textContent = 'Wirklich löschen? Noch einmal tippen'; del.style.color = 'var(--hot)'; return; } car = null; saveCar(); renderHub(); renderCarNew(); show('carnew'); });
  me.append(del);
  show('career');
}
// nach dem Abpfiff eines Karrierespiels: Ergebnis und eigene Leistung eintragen, die anderen Spiele des Spieltags laufen mit
function carFinish() {
  const out = K.finishRound(car, TEAMS, [S.score[0], S.score[1]], proSt, cfg.len); saveCar();
  cctx = null; proSt = null; app.classList.remove('career'); startAttract(); renderHub(); renderCareer(out);
}
function proNote() { if (!proSt) return; const e = $('#pronote'); e.textContent = ''; e.append(document.createTextNode('Note'), el('b', '', K.note(proSt).toFixed(1)), document.createTextNode(proSt.goals + (proSt.goals === 1 ? ' Tor' : ' Tore'))); }

// ---------------------------------------------------------------- Weltmeisterschaft: 32 Nationen, echte Gruppen, Vorrunde, Hauptrunde, K.-o.
let wm = null;
try { wm = JSON.parse(localStorage.getItem('harz-wm') || 'null'); } catch (e) {}
if (wm && !WMX.valid(wm, TEAMS)) wm = null;
const saveWM = () => { try { if (wm) localStorage.setItem('harz-wm', JSON.stringify(wm)); else localStorage.removeItem('harz-wm'); } catch (e) {} };
const wmName = t => t.name + (t.anon ? ' °' : '');
function wmLine(o) { const opp = byId(o.opp); return o.label + ': ' + byId(wm.me).abbr + ' ' + o.gf + ':' + o.ga + ' ' + opp.abbr + (o.shoot ? (o.won ? ' · Sieg im Siebenmeterwerfen' : ' · Niederlage im Siebenmeterwerfen') : ''); }
function renderWM(out) {
  const body = $('#w-body'); body.textContent = '';
  if (!wm) {
    $('#w-sub').textContent = 'Wähle deine Nation · 32 Teams in acht Gruppen';
    const grid = el('div', 'wgrid');
    for (const g of Object.keys(WM_GROUPS)) {
      const box = el('div', 'wgrp'); box.append(el('h5', '', 'Gruppe ' + g));
      for (const id of WM_GROUPS[g]) { const t = byId(id), b = el('button'), x = el('span'); x.innerHTML = crest(t, 20); b.append(x, el('b', '', wmName(t)), el('i', '', t.rating)); b.addEventListener('click', () => { audio.click(); wm = WMX.newWM(id, WM_GROUPS); saveWM(); renderHub(); renderWM(); }); box.append(b); }
      grid.append(box);
    }
    body.append(grid); show('wm'); return;
  }
  const me = byId(wm.me), fx = WMX.fixture(wm), grid = el('div', 'ngrid'), nx = el('div', 'npan'), tb = el('div', 'npan'), info = el('div', 'npan');
  $('#w-sub').textContent = me.name + ' · ' + (wm.done ? 'Turnier beendet' : wm.out ? 'ausgeschieden' : fx.label);
  if (out) nx.append(el('p', 'k', (out.simulated ? 'Simuliert · ' : 'Gespielt · ') + wmLine(out)));
  if (fx) {
    const opp = byId(fx.opp), f = el('div', 'fix'), a = el('span'), b = el('span'); a.innerHTML = crest(me, 26); b.innerHTML = crest(opp, 26);
    f.append(a, el('span', '', me.abbr), el('i', '', 'gegen'), el('span', '', opp.abbr), b);
    nx.append(el('h4', '', 'Nächstes Spiel'), f, el('p', 'lastg', wmName(opp) + ' · Stärke ' + opp.rating + ' · ' + fx.label));
    const row = el('div', 'row'), go = el('button', 'go', 'Anwurf'), sim = el('button', 'go ghost', 'Simulieren');
    go.addEventListener('click', () => { audio.start(); audio.click(); ctx = { opp: fx.opp, diff: cfg.diff, wm: true }; cctx = null; startMatch(); });
    sim.addEventListener('click', () => { audio.click(); const o = WMX.advance(wm, TEAMS, null, cfg.len); saveWM(); renderWM(o); });
    row.append(go, sim); nx.append(row);
  } else {
    if (!wm.done) { WMX.finish(wm, TEAMS, cfg.len); saveWM(); }
    nx.append(el('h4', '', wm.place || 'Turnier beendet'), el('p', 'lastg', 'Weltmeister: ' + byId(wm.champion).name), el('p', 'lastg', 'Zweiter ' + byId(wm.podium[1]).name + ' · Dritter ' + byId(wm.podium[2]).name));
    const again = el('button', 'go', 'Neues Turnier'); again.addEventListener('click', () => { audio.click(); wm = null; saveWM(); renderHub(); renderWM(); }); nx.append(again);
  }
  // Tabelle der eigenen Gruppe
  const T = WMX.table(wm, TEAMS), tab = el('table', 'tab'), tw = el('div', 'tw');
  T.rows.forEach((r, i) => { const tr = el('tr', (r.id === wm.me ? 'me' : '') + (i === T.cut - 1 ? ' cut' : '')), d = r.gf - r.ga; for (const c of [i + 1, wmName(byId(r.id)), r.p, (d > 0 ? '+' : '') + d, r.pts]) tr.append(el('td', '', c)); tab.append(tr); });
  tw.append(tab); tb.append(el('h4', '', T.title), tw, el('p', 'k', wm.ko ? 'Die ersten zwei kamen ins Viertelfinale' : wm.main ? 'Die ersten zwei erreichen das Viertelfinale' : 'Die ersten drei erreichen die Hauptrunde'));
  // rechts: der eigene Weg und, sobald bekannt, die K.-o.-Runde
  info.append(el('h4', '', 'Dein Turnier'));
  if (!wm.log.length) info.append(el('p', 'lastg', 'Drei Spiele in der Vorrunde, drei in der Hauptrunde, dann Viertelfinale, Halbfinale und Finale.'));
  for (const g of wm.log.slice().reverse()) { const p = el('p', 'lastg'); p.append(el('b', g.won ? 'w' : g.gf === g.ga && !g.shoot ? '' : 'l', g.won ? 'S ' : g.gf === g.ga && !g.shoot ? 'U ' : 'N '), document.createTextNode(wmLine(g))); info.append(p); }
  if (wm.ko) { const st = wm.stage === 'qf' ? 'qf' : wm.stage === 'sf' ? 'sf' : 'fin', ms = wm.ko[st] || []; if (ms.length && !wm.done) { info.append(el('p', 'k', WMX.STAGE[st])); for (const x of ms) info.append(el('p', 'lastg', byId(x[0]).abbr + ' gegen ' + byId(x[1]).abbr + (x[2] && x[2] !== 'Finale' ? ' · Platz 3' : ''))); } }
  const del = el('button', 'linkb', 'Turnier abbrechen'); let sure = false;
  del.addEventListener('click', () => { audio.click(); if (!sure) { sure = true; del.textContent = 'Wirklich abbrechen? Noch einmal tippen'; del.style.color = 'var(--hot)'; return; } wm = null; saveWM(); renderHub(); renderWM(); });
  if (!wm.done) info.append(del);
  grid.append(nx, tb, info); body.append(grid); show('wm');
}
function wmFinish() { const out = WMX.advance(wm, TEAMS, [S.score[0], S.score[1]], cfg.len); saveWM(); ctx = null; startAttract(); renderHub(); renderWM(out); }

function startMatch() {
  endIntro(true); endScene = null; arena.cine = null; tiredSaid = {};
  const N = online && online.up ? online : null, guest = !!N && N.role === 'guest';
  if (online && !N) netClose('');
  if (N || ctx) cctx = null;
  const a = cctx ? K.teamWithMe(car, TEAMS) : byId(N ? N.home : ctx ? wm.me : cfg.home), b = byId(cctx ? cctx.opp : N ? N.away : ctx ? ctx.opp : cfg.away);
  kits = pickKits(a, b);
  const two = cfg.two && !ctx && !N && !cctx, face = two && cfg.seat === 'face';
  S = createMatch({ teams: [a, b], human: N ? [true, true] : [true, two], diff: N ? 'mittel' : ctx ? ctx.diff : cfg.diff, halfLen: N ? N.len : cfg.len, pro: cctx ? [car.role, -1] : null });
  view.pro = cctx ? S.pro[0] : -1; proSt = cctx ? { goals: 0, shots: 0, assists: 0, steals: 0, losses: 0, pens: 0, passes: 0 } : null;
  app.classList.toggle('career', !!cctx); proNote();
  for (const P of padEls) { P.el.querySelector('#btn-a .df b').textContent = cctx ? 'Doppeln' : 'Wechsel'; P.el.querySelector('#btn-a .at b').textContent = 'Pass'; }
  $('#p-sub').style.display = cctx ? 'none' : '';
  view.human = guest ? [false, true] : [true, two]; view.me = guest ? 1 : 0; view.cam = two ? (face ? 'top' : 'tv') : cfg.cam;
  if (N) { N.prev = null; N.vals = null; N.n = 0; N.evq = []; N.broke = false; N.counted = false; N.oppPause = false; N.smooth.clear(); N.remote.reset(); netWait(''); if (!guest) N.link.send({ k: 'init', home: a.id, away: b.id, len: N.len, name: myName(), code: profile.code }); }
  app.classList.toggle('two', two); app.classList.toggle('face', face); input.state.two = input2.state.two = two; hudLast[0] = {}; hudLast[1] = {}; subTeam = 0; arena.setMatch(S, kits); mode = 'match'; paused = false; acc = 0;
  timeScale = 1; view.zoom = 1; rec = []; rpWait = null; hintN = 0; endReplay();
  // Einlauf: Kamerafahrt aus der Totalen, dazu die Paarung als Einblendung
  arena.intro = 3.8; S.phaseT = 4.0;
  { const v = $('#vs'); $('#vs-a').textContent = a.name; $('#vs-b').textContent = b.name; v.classList.remove('on'); void v.offsetWidth; v.classList.add('on'); }
  document.documentElement.style.setProperty('--home', kits[0].main); document.documentElement.style.setProperty('--away', kits[1].main);
  $('#ab0').textContent = a.abbr; $('#ab1').textContent = b.abbr; $('#cr0').innerHTML = crest(a, 22); $('#cr1').innerHTML = crest(b, 22);
  input.reset(); input2.reset(); input.state.enabled = input2.state.enabled = true;
  app.classList.add('playing'); show(null);
  audio.start(); audio.setOn(cfg.sound);
  if (!seenHow && !N) { seenHow = true; howBack = 'game'; paused = true; show('howto'); }
  if (N) toast((guest ? 'Gegner: ' : 'Gast: ') + N.opp.name, 2200);
  if (cctx && seenHow && !paused) setTimeout(() => { if (cctx && mode === 'match') toast('Ohne Ball: Pass-Taste fordert den Ball', 2600); }, 4300);
}

function report(end) {
  const st = S.stats, pc = Math.round(st.poss[0] / (st.poss[0] + st.poss[1]) * 100);
  $('#r-kick').textContent = end ? (S.score[0] === S.score[1] ? 'Abpfiff · Unentschieden' : duo() ? 'Abpfiff · ' + S.teams[S.score[0] > S.score[1] ? 0 : 1].name + ' gewinnt' : S.score[view.me] > S.score[1 - view.me] ? 'Abpfiff · Sieg' : 'Abpfiff · Niederlage') : 'Halbzeit';
  if (end && online) netResult();
  $('#r-n0').textContent = S.teams[0].name; $('#r-n1').textContent = S.teams[1].name; $('#r-sc').textContent = S.score[0] + ':' + S.score[1];
  const q = t => (st.shots[t] ? Math.round(S.score[t] / st.shots[t] * 100) : 0) + ' %';
  const rows = [[st.shots[0], 'Würfe', st.shots[1]], [q(0), 'Wurfquote', q(1)], [st.saves[0], 'Paraden', st.saves[1]], [st.steals[0], 'Ballgewinne', st.steals[1]], [st.passes[0], 'Pässe', st.passes[1]], [pc + ' %', 'Ballbesitz', (100 - pc) + ' %']];
  const tab = $('#r-tab'); tab.textContent = '';
  for (const r of rows) { const tr = el('tr'); for (const c of r) tr.append(el('td', '', c)); tab.append(tr); }
  const by = {}; for (const s of S.scorers) { const k = s.team + '|' + s.name; by[k] = (by[k] || 0) + 1; }
  const list = t => Object.entries(by).filter(e => e[0].startsWith(t + '|')).sort((a, b) => b[1] - a[1]).slice(0, 5).map(e => e[0].split('|')[1] + ' ' + e[1]).join(', ');
  $('#r-sco').textContent = [list(0) && S.teams[0].abbr + ': ' + list(0), list(1) && S.teams[1].abbr + ': ' + list(1)].filter(Boolean).join('   ·   ');
  { const top = Object.entries(by).sort((x, y) => y[1] - x[1])[0]; if (end && top) $('#r-sco').textContent = 'Spieler des Spiels: ' + top[0].split('|')[1] + ' (' + top[1] + (top[1] === 1 ? ' Tor)' : ' Tore)') + '   ·   ' + $('#r-sco').textContent; }
  $('#r-sub').style.display = end || cctx ? 'none' : '';
  if (cctx && proSt) $('#r-sco').textContent = 'Du: Note ' + K.note(proSt, end ? Math.sign(S.score[0] - S.score[1]) : null).toFixed(1) + ' · ' + proSt.goals + (proSt.goals === 1 ? ' Tor' : ' Tore') + ' aus ' + proSt.shots + ' Würfen · ' + proSt.assists + (proSt.assists === 1 ? ' Vorlage' : ' Vorlagen') + ' · ' + proSt.steals + (proSt.steals === 1 ? ' Ballgewinn' : ' Ballgewinne') + '   ·   ' + $('#r-sco').textContent;
  $('#r-go').textContent = end && cctx ? 'Weiter' : end ? (ctx ? 'Weiter' : 'Revanche') : '2. Halbzeit';
  $('#r-menu').textContent = online ? 'Verlassen' : ctx ? 'Zum Menü' : 'Teams wählen'; $('#r-menu').style.display = cctx || (ctx && end) ? 'none' : '';
  show('report');
}

// ---------------------------------------------------------------- Turnierspiel

let ctx = null;   // ctx ist gesetzt, solange ein WM-Spiel läuft

// Schiedsrichter-Zeile unter der Anzeigetafel, wie die Einblendung im Fernsehen: Entscheidung und Name
let tickT = 0;
function tick(label, text, ms = 2600) { $('#tick-l').textContent = label; $('#tick-t').textContent = text; $('#ticker').classList.add('on'); clearTimeout(tickT); tickT = setTimeout(() => $('#ticker').classList.remove('on'), ms); }
const pname = id => { const p = S.players[id]; return p ? p.num + ' ' + p.name + ' · ' + S.teams[p.team].abbr : ''; };

// ---------------------------------------------------------------- Ereignisse aus der Simulation

let toastT = 0;
function toast(t, ms) { const e = $('#toast'); e.textContent = t; e.classList.add('on'); toastT = performance.now() + (ms || 1300); }
let shotHints = 0; try { shotHints = +localStorage.getItem('harz.shots') || 0; } catch (err) {}
function timing(e) {
  // Auf Wunsch keine Einblendung mehr beim Werfen (Wurfart, zu früh, zu spät): das hat irritiert. Die Würfe selbst sind unverändert.
  if (!S.seven) { shotHints++; try { localStorage.setItem('harz.shots', shotHints); } catch (err) {} }
  return;
  const t = $('#timing'), good = e.q > 0.8, ok = e.q > 0.45;
  const name = S.seven ? '' : e.kind === 'hip' ? 'Hüftwurf' : e.kind === 'stand' ? 'Schlagwurf' : e.kind === 'dive' ? 'Fallwurf' : 'Sprungwurf';
  t.textContent = e.quick ? (name || 'Schnell') : (name ? name + ' · ' : '') + (good ? 'Perfekt' : ok ? 'Gut' : e.early ? 'Zu früh' : 'Zu spät');
  if (!S.seven) { shotHints++; try { localStorage.setItem('harz.shots', shotHints); } catch (err) {} }
  t.style.color = e.quick ? 'var(--sig)' : good ? 'var(--ok)' : ok ? 'var(--sig)' : 'var(--hot)';
  t.classList.remove('on'); void t.offsetWidth; t.classList.add('on');
}
function onEvent(e) {
  arena.event(e, S);
  if (mode !== 'match') return;
  if (proSt) {
    const me = view.pro, was = JSON.stringify(proSt);
    if (e.type === 'shot' && e.id === me) proSt.shots++;
    else if (e.type === 'goal') { if (e.id === me) proSt.goals++; else if (e.assist === me) { proSt.assists++; toast('Deine Vorlage!', 1100); } }
    else if (e.type === 'steal') { if (e.id === me) proSt.steals++; else if (e.from === me && e.team !== view.me) proSt.losses++; }
    else if (e.type === 'penalty' && e.id === me) proSt.pens++;
    else if (e.type === 'pass' && e.id === me) proSt.passes++;
    else if (e.type === 'call') audio.click();
    if (JSON.stringify(proSt) !== was) proNote();
  }
  switch (e.type) {
    case 'whistle': audio.whistle(e.soft); break;
    case 'kickoff': toast((e.quick ? 'Schnelle Mitte ' : 'Anwurf ') + S.teams[e.team].abbr); break;
    case 'play': if (mine(e.team)) toast(e.kind === 'cross' ? 'Kreuzen!' : 'Außen läuft ein', 900); break;
    case 'pass': audio.pass(); if (e.left >= 0 && mine(e.team)) toast(e.left > 0 ? 'Zeitspiel: noch ' + e.left + (e.left === 1 ? ' Pass' : ' Pässe') : 'Zeitspiel: jetzt werfen!', 900); else if (e.run && mine(e.team)) toast('In den Lauf!', 700); break;
    case 'double': if (mine(e.team)) toast('Doppeln!', 700); break;
    case 'foul': audio.whistle(); tick(e.free ? 'Freiwurf' : 'Siebenmeter', 'Foul von ' + pname(e.id)); if (e.free) toast('Foul! Freiwurf ' + S.teams[1 - e.team].abbr, 1300); break;
    case 'sub': arena.refig(S, e.id); if (mode === 'match' && !e.quiet) toast('Wechsel ' + S.teams[e.team].abbr + ': ' + e.inName + ' für ' + e.outName, 1300); break;
    case 'seven': toast('Foul! Siebenmeter ' + S.teams[e.team].abbr, 1800); break;
    case 'penalty': setTimeout(() => tick('2 Minuten', e.name + ' · ' + S.teams[e.team].abbr, 3200), 1900); setTimeout(() => toast((duo() ? 'Zeitstrafe ' + S.teams[e.team].abbr + ': 2 Minuten für ' : e.team === view.me ? 'Zeitstrafe: 2 Minuten für ' : 'Überzahl: 2 Minuten für ') + e.name, 2200), 1900); break;
    case 'penaltyEnd': if (mode === 'match') toast(e.team === view.me && !duo() ? e.name + ' ist zurück' : S.teams[e.team].abbr + ' wieder komplett', 1200); break;
    case 'catch': audio.catch(); break;
    case 'bounce': audio.bounce(); break;
    case 'feint': audio.feint(); break;
    case 'lunge': audio.feint(); break;
    case 'bump': audio.catch(); if (mine(e.team)) toast('Gestoppt!', 700); break;
    case 'fooled': toast(mine(e.team) ? (e.kind === 'over' ? 'Überzieher!' : 'Ausgetanzt!') : 'Ausgespielt', 800); break;
    case 'clamp': {
      const hb = S.ball.state === 'held' ? S.players[S.ball.holder] : null;
      if (mine(e.team) && performance.now() - clampAt > 3000) { clampAt = performance.now(); audio.catch(); toast('Zugemacht! Halten bis zum Pfiff', 900); }
      else if (hb && mine(hb.team) && S.ctrl[hb.team] === hb.id && !duo()) { audio.catch(); toast('Im Griff! Abspielen oder Finte', 1000); }
      break; }
    case 'fest': audio.whistle(); tick('Freiwurf', 'Festgemacht von ' + pname(e.id)); toast(duo() ? 'Festgemacht! Freiwurf ' + S.teams[1 - e.team].abbr : mine(e.team) ? 'Festgemacht! Angriff gestoppt' : 'Festgemacht: Freiwurf für dich', 1500); break;
    case 'festFree': if (mine(e.team)) toast('Losgerissen!', 800); else if (mode === 'match') toast('Er reißt sich los!', 800); break;
    case 'festHold': if (mine(e.team)) toast(e.hint ? 'Fest im Griff: Finte zum Losreißen' : 'Kommt nicht los', 900); break;
    case 'yellow': setTimeout(() => tick('Gelbe Karte', pname(e.id), 3000), 900); break;
    case 'passiveWarn': if (mine(e.team)) toast('Zeitspiel droht: noch 4 Pässe', 1300); break;
    case 'timing': if (mine(e.team)) timing(e); break;
    case 'shot': audio.shot(); audio.ooh();
      // perfekter Wurf: kurze Zeitlupe, die Kamera rückt etwas heran
      if (e.perfect && mine(e.team) && !online) { timeScale = 0.3; slowEnd = performance.now() + 1100; }
      break;
    case 'tackleFail': if (mine(e.team) && e.early && hintN++ < 4) toast('Von vorn halten macht fest · bei Grün tippen', 1100); break;
    case 'goal': {
      audio.goal(); audio.net(); if (mine(e.team)) audio.fanfare();
      const b = $('#banner'), k = kits[e.team], light = k.main === '#f4f4f4';
      b.style.setProperty('--bc', light ? '#14161b' : k.main); b.style.setProperty('--bt', k.main === '#f6c915' || k.main === '#ffd500' || k.main === '#ffd200' ? '#111' : '#fff');
      $('#bwho').textContent = (e.num !== '' ? e.num + ' ' : '') + e.name; $('#bsc').textContent = S.teams[0].abbr + ' ' + S.score[0] + ':' + S.score[1] + ' ' + S.teams[1].abbr;
      b.classList.remove('on'); void b.offsetWidth; b.classList.add('on');
      try { navigator.vibrate && navigator.vibrate(e.team === view.me ? [40, 40, 120] : 60); } catch (_) {}
      if (mine(e.team) && cfg.replay && !online && e.name !== 'Eigentor') rpWait = { goalT: S.t, f: e.team === 0 ? 1 : -1, side: S.ball.y > 10 ? 1 : -1 };
      break;
    }
    case 'save': audio.save(); toast('Parade ' + e.name + '!'); break;
    case 'post': audio.post(); toast('Pfosten!'); break;
    case 'block': audio.save(); toast('Block!'); break;
    case 'beat': if (e.up && e.human && mine(e.team)) toast(e.kind === 'stand' ? 'Am Block vorbei!' : e.kind === 'hip' ? 'Unter dem Block durch!' : 'Über den Block!', 800); break;
    case 'steal': audio.catch(); toast(duo() ? S.teams[e.team].abbr + ': ' + (e.icept ? 'Abgefangen!' : 'Ballgewinn!') : e.team === view.me ? (e.icept ? 'Abgefangen!' : e.clean ? 'Ball herausgespielt!' : 'Ballgewinn!') : 'Ballverlust'); break;
    case 'lineOut': audio.whistle(); tick(e.kind === 'crease' ? 'Kreis betreten' : 'Aus', (e.kind === 'crease' ? 'Abwurf ' : 'Ballbesitz ') + S.teams[1 - e.team].abbr); if (mine(e.team)) toast(e.kind === 'crease' ? 'Kreis betreten! Der Ball ist weg' : 'Ins Aus gelaufen! Der Ball ist weg', 1500); break;
    case 'passive': audio.whistle(); tick('Zeitspiel', 'Ballbesitz ' + S.teams[1 - e.team].abbr); toast('Zeitspiel'); break;
    case 'restart': if (e.kind !== 'free') toast(e.kind === 'gk' ? (mine(e.team) ? 'Abwurf: Mitspieler wählen, Pass drücken' : 'Abwurf ' + S.teams[e.team].abbr) : 'Einwurf ' + S.teams[e.team].abbr, e.kind === 'gk' && mine(e.team) ? 1600 : 900); break;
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
// Halbzeit und Abpfiff: kurze Szene, die Kamera geht nah an den besten Werfer des führenden Teams, dann kommt der Bericht
function phaseBreak() {
  rpWait = null; paused = true; input.state.enabled = input2.state.enabled = false;
  const lead = S.score[0] === S.score[1] ? view.me : S.score[0] > S.score[1] ? 0 : 1, cnt = {};
  for (const s of S.scorers) if (s.team === lead) cnt[s.num] = (cnt[s.num] || 0) + 1;
  const cand = S.players.filter(p => p.team === lead && !p.gk && !(p.out > 0)).sort((x, y) => (cnt[y.num] || 0) - (cnt[x.num] || 0));
  for (const q of S.players) { q.vx = q.vy = 0; q.sprint = false; q.drib = false; }
  S.hero = cand[0].id; endScene = { t: 0, p: cand[0], end: S.phase === 'end' }; if (S.phase === 'end') audio.swell(0.6, 2.4);
}
function frame(now) {
  requestAnimationFrame(frame);
  let dt = Math.min(0.1, (now - last) / 1000 || 0); last = now;
  if (mode === 'wait') return;
  if (mode === 'intro') { const ds = introStep(Math.min(dt, 0.05), (now - (frame.prev || now)) / 1000); frame.prev = now; if (intro) { arena.update(S, ds, { human: [false, false], me: 0, cam: 'team' }, 0); arena.render(dt); } return; }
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
  const guest = !!online && online.up && online.role === 'guest' && mode === 'match';
  if (guest) { crowdBeat(dt); guestFrame(now); }
  else if (S && !paused && !(online && online.oppPause && mode === 'match')) {
    crowdBeat(dt);
    acc += dt; let n = 0;
    if (mode === 'match') { view.held = input.held(); const st = input.start() || input2.start(); if (st && !startWas && pauseFn) pauseFn(); startWas = st; }
    while (acc >= STEP - 1e-6 && n++ < 5) {
      const hosting = mode === 'match' && online && online.up;
      const inp = mode === 'match' ? [input.read(arena.fx, arena.fz), hosting ? online.remote.read() : view.human[1] ? input2.read(arena.fx, arena.fz) : null] : null;
      if (inp) view.aim = inp[0].my;
      step(S, STEP, inp);
      if (S.events.length) { for (const e of S.events) { if (hosting) online.evq.push(netEvent(e)); onEvent(e); } S.events.length = 0; }
      acc -= STEP;
      if (hosting) netSend(S.phase === 'half' || S.phase === 'end');
      if (mode === 'match') {
        rec.push(snap(S)); if (rec.length > 190) rec.shift();
        if (rpWait && S.t > rpWait.goalT + 0.75) {
          const fr = rec.filter(r => r.t > rpWait.goalT - 1.35 && r.t < rpWait.goalT + 0.35);
          if (fr.length > 30) { rp = Object.assign({ frames: fr, pos: 0 }, rpWait); arena.cut(fr[0]); $('#replay').classList.add('on'); }
          rpWait = null; if (rp) break;
        }
      }
      if (mode === 'attract') { if (S.phase === 'half') nextHalf(S); else if (S.phase === 'end') { startAttract(); break; } }
      else if (S.phase === 'half' || S.phase === 'end') {
        phaseBreak();
        break;
      }
    }
    if (acc > STEP * 5) acc = 0;
  }
  if (endScene) {
    const e = endScene, p = e.p; e.t += dt;
    const a = p.face + 0.7 + e.t * 0.35, px = p.x - 20, pz = p.y - 10;
    arena.cine = { pos: [Math.max(-21.5, Math.min(21.5, px + Math.cos(a) * 4.4)), 1.5, Math.max(-10.6, Math.min(10.6, pz + Math.sin(a) * 4.4))], look: [px, 1.32, pz], fov: 31 };
    if (e.t > (e.end ? 2.8 : 1.8)) { endScene = null; arena.cine = null; report(e.end); }
  }
  if (S) arena.update(S, guest ? dt : paused && !endScene ? 0 : dt, view, guest || paused || S.phase === 'pre' ? 0 : Math.max(0, acc));
  if (mode === 'attract' && $('#select').classList.contains('on')) drawPreview(dt);
  arena.render(dt);
  if (mode === 'match' && S) hud(now);
}

const lastPen = ['', ''];
let lastClock = '', lastSc = '', lastAtk = null, lastFill = -1, lastStam = -1, lastTired = null, lastHot = -1, lastGk = null;
// Tasten, Wurfanzeige und Sprintring einer Steuerfläche (k) für das Team t
function padHud(t, k) {
  const P = padEls[k], Lh = hudLast[k], p = S.players[S.ctrl[t]], b = S.ball;
  const atk = S.poss === t && b.state !== 'loose';
  if (atk !== Lh.atk) { Lh.atk = atk; P.el.classList.toggle('def', !atk); }
  const gkc = p.gk && b.state === 'held' && b.holder === p.id; if (gkc !== Lh.gk) { Lh.gk = gkc; P.el.classList.toggle('gk', gkc); }
  const hot = atk || !arena.steal2 ? 0 : arena.steal2[t]; if (hot !== Lh.hot) { Lh.hot = hot; P.bb.classList.toggle('hot', hot === 3); P.bb.classList.toggle('near', hot === 2); }
  const fill = p.shot && p.shot.human && !p.shot.auto && p.shot.kind !== 'pre' ? Math.min(100, Math.round(p.shot.el / 0.62 * 100)) : 0;
  if (cctx) { const lab = b.state === 'held' && b.holder === p.id ? 'Pass' : 'Ball her'; if (lab !== Lh.alab) { Lh.alab = lab; P.el.querySelector('#btn-a .at b').textContent = lab; } }
  const hint = false; if (hint !== Lh.hint) { Lh.hint = hint; P.el.classList.toggle('hint', hint); }
  if (fill !== Lh.fill || atk !== Lh.atk2) { Lh.fill = fill; Lh.atk2 = atk; P.fill.setAttribute('stroke-dasharray', fill + ' ' + (100 - fill)); P.zone.setAttribute('opacity', atk ? 1 : 0); }
  const stam = Math.round(p.stam * 100); if (stam !== Lh.stam) { Lh.stam = stam; P.base.style.setProperty('--s', stam); }
  if (p.tired !== Lh.tired) { Lh.tired = p.tired; P.base.classList.toggle('tired', !!p.tired); }
}
function hud(now) {
  const c = displayClock(S); if (c !== lastClock) { lastClock = c; $('#clock').textContent = c; }
  const sc = S.score[0] + ':' + S.score[1] + S.half; if (sc !== lastSc) { lastSc = sc; $('#sc0').textContent = S.score[0]; $('#sc1').textContent = S.score[1]; $('#hz').textContent = S.half + '. HALBZEIT'; }
  if (online) padHud(view.me, 0); else { padHud(0, 0); if (view.human[1]) padHud(1, 1); }
  // Hinweis, wenn ein eigener Feldspieler müde wird
  if (mode === 'match') for (let r = 0; r < 12; r++) { const tm = r < 6 ? 0 : 1; if (!view.human[tm]) continue; const q = S.players[tm * 7 + r % 6]; if (q.fit < 0.8 && !tiredSaid[q.name]) { tiredSaid[q.name] = 1; toast(q.name + ' ist müde. Pause: Wechsel', 1800); break; } }
  // Zeitstrafen: Restzeit in Spielminuten unter dem Vereinskürzel
  for (let t = 0; t < 2; t++) {
    let rest = 0, n = 0; for (const q of S.players) if (q.team === t && q.out > 0) { n++; rest = Math.max(rest, q.out / q.outDur * 120); }
    const txt = n ? (n > 1 ? '2× ' : '') + '2 MIN ' + Math.floor(rest / 60) + ':' + String(Math.floor(rest % 60)).padStart(2, '0') : '';
    if (txt !== lastPen[t]) { lastPen[t] = txt; const e = $('#pen' + t); e.textContent = txt; e.classList.toggle('on', !!txt); }
  }
  $('#passive').classList.toggle('on', S.phase === 'play' && S.shotClock > 22 && mine(S.poss));
  { // Festmachen: Balken, solange ein Ballführer im Griff ist. Für den Abwehrspieler zählt er zum Pfiff hoch, für den Gehaltenen zeigt er, wie lange er noch abspielen kann.
    const fh = S.ball.state === 'held' ? S.players[S.ball.holder] : null, on = !!fh && fh.clamp > 0 && fh.clampT > 0.1 && S.phase === 'play', fb = $('#festbar');
    fb.classList.toggle('on', on);
    if (on) { const grip = fh.clampT >= 1, held = mine(fh.team) && !duo(); fb.classList.toggle('grip', grip); $('#festfill').style.width = Math.min(100, fh.clampT / 3 * 100).toFixed(0) + '%';
      const lab = held ? (grip ? 'IM GRIFF · FINTE!' : 'ABSPIELEN!') : (grip ? 'FEST · HALTEN' : 'FESTMACHEN'); if (fb.dataset.l !== lab) { fb.dataset.l = lab; $('#festlab').textContent = lab; } }
  }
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
  arena = new Arena($('#gl'));
  // zweite Steuerfläche für Spieler 2: Kopie der ersten, um 180 Grad gedreht (für zwei, die sich gegenübersitzen)
  { const p1 = $('#pad'), p2 = p1.cloneNode(true); p2.id = 'pad2'; p1.after(p2); input = createInput(app, p1, 0); input2 = createInput(app, p2, 1);
    for (const el of [p1, p2]) padEls.push({ el, bb: el.querySelector('#btn-b'), fill: el.querySelector('#m-fill'), zone: el.querySelector('#m-zone'), base: el.querySelector('#stickbase') }); }
  if (!cfg.seat) cfg.seat = typeof matchMedia === 'function' && matchMedia('(pointer: coarse)').matches ? 'face' : 'side';
  layout(); window.addEventListener('resize', layout); window.addEventListener('orientationchange', () => setTimeout(layout, 250));
  // Nach dem Tippen (Name, Code) kann die Seite auf dem Handy verschoben oder vergrößert stehen bleiben, dann liegen die Knöpfe neben dem Finger.
  // Deshalb nach jedem Eingabefeld und bei jeder Änderung des sichtbaren Bereichs zurück an den Anfang und neu einpassen.
  const settle = () => { window.scrollTo(0, 0); document.documentElement.scrollTop = 0; document.body.scrollTop = 0; layout(); };
  document.addEventListener('focusout', e => { if (e.target && e.target.tagName === 'INPUT') { const vp = document.querySelector('meta[name=viewport]'), c = vp && vp.content; if (vp) { vp.content = c + ', minimum-scale=1'; setTimeout(() => { vp.content = c; }, 60); } for (const t of [0, 120, 400]) setTimeout(settle, t); } });
  if (window.visualViewport) window.visualViewport.addEventListener('resize', () => { if (!(document.activeElement && document.activeElement.tagName === 'INPUT')) settle(); });
  startAttract(); renderHub(); segs();
  $('#hub-em').innerHTML = emblem(); $('#intro-em').innerHTML = emblem();
  // Vorspann: erst wenn die Spielfiguren geladen sind (höchstens drei Sekunden warten). Wer weniger Bewegung eingestellt hat, landet direkt im Menü.
  const calm = typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;
  // Einladungslink: ohne Vorspann gleich in den Online-Bildschirm und beitreten
  const jc = cleanCode(QS.get('join'));
  if (validCode(jc)) { $('#intro').classList.remove('on'); renderOnline(); show('online'); $('#n-join').value = jc; if (jc !== profile.code) netJoin(jc); else netStat('Das ist dein eigener Einladungslink. Schick ihn deinem Gegner.'); }
  else if (calm || /[?&]intro=0/.test(location.search)) $('#intro').classList.remove('on');
  else {
    mode = 'wait'; show(null);
    Promise.race([athleteReady, new Promise(r => setTimeout(r, 3000))]).then(() => setTimeout(beginIntro, 60));
    $('#intro').addEventListener('pointerdown', () => { audio.start(); endIntro(); });
    window.addEventListener('keydown', () => endIntro(), { once: true });
  }

  const click = (s, fn) => $(s).addEventListener('click', e => { audio.start(); audio.click(); fn(e); });
  click('#t-play', () => { sel.side = 0; sel.show = null; sel.country = byId(cfg.home).country; renderSelect(); show('select'); });
  click('#t-how', () => { howBack = 'hub'; show('howto'); });
  click('#t-set', () => { segs(); show('settings'); });
  click('#t-app', () => show('apphint'));
  click('#t-cup', () => { renderWM(); });
  click('#w-back', () => { renderHub(); show('hub'); });
  click('#t-car', () => { renderCareer(); });
  click('#ca-back', () => { renderHub(); show('hub'); }); click('#cn-back', () => { renderHub(); show('hub'); });
  $('#cn-num').addEventListener('input', e => { e.target.value = e.target.value.replace(/[^0-9]/g, '').slice(0, 2); });
  for (const id of ['#cn-name', '#cn-num']) $(id).addEventListener('keydown', e => { if (e.key === 'Enter') e.target.blur(); });
  click('#cn-go', () => { car = K.newCareer({ name: $('#cn-name').value, num: $('#cn-num').value, role: cn.role, team: cn.team }, TEAMS); saveCar(); renderHub(); renderCareer(); });
  click('#t-net', () => { renderOnline(); netStat(''); show('online'); });
  click('#n-back', () => { if (online) netClose(''); renderHub(); show('hub'); });
  click('#n-host', netHost); click('#n-stop', () => netClose(''));
  click('#n-go', () => netJoin($('#n-join').value));
  $('#n-join').addEventListener('input', e => { e.target.value = cleanCode(e.target.value); });
  $('#n-join').addEventListener('keydown', e => { if (e.key === 'Enter') { e.target.blur(); netJoin(e.target.value); } });
  $('#n-name').addEventListener('input', e => { profile.name = e.target.value.replace(/[<>]/g, '').slice(0, 14); saveProfile(); });
  $('#n-name').addEventListener('keydown', e => { if (e.key === 'Enter') e.target.blur(); });
  for (const [id, d] of [['#n-tp', -1], ['#n-tn', 1]]) click(id, () => { if (online) return; const i = TEAMS.findIndex(t => t.id === cfg.home); cfg.home = TEAMS[(i + d + TEAMS.length) % TEAMS.length].id; if (cfg.away === cfg.home) cfg.away = TEAMS[(i + d * 2 + TEAMS.length * 2) % TEAMS.length].id; save(); renderOnline(); });
  click('#n-share', async () => { const url = joinUrl(), text = myName() + ' fordert dich zum Handball-Duell in HARZ heraus.'; try { if (navigator.share) { await navigator.share({ title: 'HARZ Handball', text, url }); return; } } catch (e) { if (e && e.name === 'AbortError') return; } try { await navigator.clipboard.writeText(url); toast('Link kopiert', 1200); } catch (e) { toast('Link steht oben, bitte von Hand kopieren', 2200); } });
  click('#app-ok', () => show('hub')); click('#app-full', () => { fullscreen(); show('hub'); });
  click('#set-ok', () => { save(); view.cam = cfg.cam; show('hub'); });
  click('#s-back', () => { save(); renderHub(); show('hub'); });
  click('#s-go', () => { save(); ctx = null; cctx = null; startMatch(); });
  for (let i = 0; i < 2; i++) click('#sd' + i, () => { sel.side = i; sel.show = null; sel.country = byId(i ? cfg.away : cfg.home).country; renderSelect(); });
  click('#h-ok', () => { if (howBack === 'game') { paused = false; show(null); } else show(howBack); });
  const seg = (id, fn) => { for (const b of $(id).children) b.addEventListener('click', () => { audio.click(); fn(b.dataset.v); segs(); }); };
  seg('#o-diff', v => cfg.diff = v); seg('#o-diff2', v => cfg.diff = v); seg('#o-len', v => cfg.len = +v);
  seg('#o-two', v => { cfg.two = v === '1'; renderSelect(); }); seg('#o-seat', v => cfg.seat = v);
  seg('#o-snd', v => { cfg.sound = v === '1'; audio.setOn(cfg.sound); }); seg('#o-rep', v => { cfg.replay = v === '1'; });
  $('#replay').addEventListener('pointerdown', endReplay);
  const pause = () => { if (mode !== 'match' || paused) return; endReplay(); paused = true; input.state.enabled = input2.state.enabled = false; pauseLabels(); show('pause'); if (online && online.up) online.link.send({ k: 'pause', on: 1 }); };
  const pauseLabels = () => { $('#p-snd').textContent = cfg.sound ? 'Ton aus' : 'Ton an'; };
  $('#pausebtn').addEventListener('click', pause);
  click('#p-go', () => { paused = false; input.reset(); input2.reset(); input.state.enabled = input2.state.enabled = true; show(null); if (online && online.up) online.link.send({ k: 'pause', on: 0 }); });
  click('#p-snd', () => { cfg.sound = !cfg.sound; audio.setOn(cfg.sound); save(); pauseLabels(); });
  click('#p-how', () => { howBack = 'pause'; show('howto'); });
  click('#p-sub', () => { subBack = 'pause'; subSel = -1; renderSubs(); show('subs'); });
  click('#r-sub', () => { subBack = 'report'; subSel = -1; renderSubs(); show('subs'); });
  click('#sub-back', () => show(subBack));
  click('#sub-team', () => { subTeam = 1 - subTeam; subSel = -1; renderSubs(); });
  pauseFn = pause;
  click('#p-quit', () => { if (online) { netClose('Du hast das Spiel verlassen.'); return; } if (cctx) { cctx = null; proSt = null; app.classList.remove('career'); startAttract(); renderHub(); renderCareer(); return; } ctx = null; startAttract(); renderHub(); show('hub'); });
  click('#r-go', () => {
    if (online) { netGo(); return; }
    if (cctx && S.phase === 'end') { carFinish(); return; }
    if (S.phase === 'half') { nextHalf(S); paused = false; input.reset(); input2.reset(); input.state.enabled = input2.state.enabled = true; show(null); }
    else if (ctx) wmFinish();
    else startMatch();
  });
  click('#r-menu', () => { if (online) { netClose('Du hast das Spiel verlassen.'); return; } if (ctx) { if (S.phase === 'end') { wmFinish(); return; } ctx = null; startAttract(); renderHub(); renderWM(); return; } startAttract(); sel.side = 0; sel.show = null; renderSelect(); show('select'); });
  document.addEventListener('visibilitychange', () => { if (document.hidden) pause(); });
  window.addEventListener('keydown', e => { if ((e.code === 'Escape' || e.code === 'KeyP') && !(e.target && e.target.tagName === 'INPUT')) pause(); });
  try { window.claude?.hot?.snapshot?.(() => ({ cfg })); } catch (e) {}
  requestAnimationFrame(t => { last = t; requestAnimationFrame(frame); });
  window.__hba = { get S() { return S; }, cfg, startMatch, arena, input, view, get car() { return car; }, get proSt() { return proSt; }, get online() { return online; }, profile, netHost, netJoin };
}

const hot = window.claude && window.claude.hot;
if (hot && hot.ready) { hot.ready(boot); setTimeout(() => boot({}), 1500); } else boot((hot && hot.data) || {});
