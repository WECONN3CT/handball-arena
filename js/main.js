// Ablauf: Menü, Teamwahl, Spielschleife, Anzeige.
import { createMatch, step, nextHalf, displayClock } from './sim.js';
import { Arena } from './render.js';
import { TEAMS, POS, pickKits } from './teams.js';
import { createInput } from './input.js';
import { audio } from './audio.js';

const $ = s => document.querySelector(s);
const app = $('#app');
const cfg = { home: 4, away: 0, diff: 'mittel', len: 150, sound: true };
try { Object.assign(cfg, JSON.parse(localStorage.getItem('hba-cfg') || '{}')); } catch (e) {}
const save = () => { try { localStorage.setItem('hba-cfg', JSON.stringify(cfg)); } catch (e) {} };

let arena, input, S = null, mode = 'attract', paused = false, kits = null, acc = 0, last = 0, seenHow = false;
const view = { human: [false, false], me: 0 };

// ---------------------------------------------------------------- Layout (immer Querformat, kein Zoom)

function layout() {
  const w = window.innerWidth, h = window.innerHeight, rot = h > w * 1.05;
  const aw = rot ? h : w, ah = rot ? w : h;
  app.style.width = aw + 'px'; app.style.height = ah + 'px';
  app.style.transform = rot ? `translate(${w}px,0) rotate(90deg)` : 'none';
  app.style.fontSize = Math.max(10.5, Math.min(22, ah / 26, aw / 52)) + 'px';
  if (input) input.state.rot = rot;
  if (arena) arena.resize(aw, ah);
}

// ---------------------------------------------------------------- Bildschirme

const screens = ['menu', 'select', 'howto', 'pause', 'report'];
function show(id) { for (const s of screens) $('#' + s).classList.toggle('on', s === id); }
let howBack = 'menu';

function startAttract() {
  const a = TEAMS[(Math.random() * TEAMS.length) | 0]; let b = a; while (b === a) b = TEAMS[(Math.random() * TEAMS.length) | 0];
  kits = pickKits(a, b);
  S = createMatch({ teams: [a, b], human: [false, false], diff: 'mittel', halfLen: 120 });
  view.human = [false, false]; arena.setMatch(S, kits); mode = 'attract'; paused = false;
  app.classList.remove('playing'); if (input) input.state.enabled = false;
}

function startMatch() {
  const a = TEAMS[cfg.home], b = TEAMS[cfg.away];
  kits = pickKits(a, b);
  S = createMatch({ teams: [a, b], human: [true, false], diff: cfg.diff, halfLen: cfg.len });
  view.human = [true, false]; view.me = 0; arena.setMatch(S, kits); mode = 'match'; paused = false; acc = 0;
  document.documentElement.style.setProperty('--home', kits[0].main); document.documentElement.style.setProperty('--away', kits[1].main);
  $('#ab0').textContent = a.abbr; $('#ab1').textContent = b.abbr;
  input.reset(); input.state.enabled = true;
  app.classList.add('playing'); show(null);
  audio.start(); audio.setOn(cfg.sound);
  if (!seenHow) { seenHow = true; howBack = 'game'; paused = true; show('howto'); }
}

function renderSelect() {
  [cfg.home, cfg.away].forEach((ti, i) => {
    const t = TEAMS[ti], c = $('#c' + i);
    c.style.setProperty('--kc', t.kit.main);
    c.querySelector('.nm b').textContent = t.name;
    c.querySelector('.str i b').style.width = ((t.rating - 70) / 25 * 100) + '%';
    c.querySelector('.str span').textContent = t.rating;
    const ol = c.querySelector('ol'); ol.textContent = '';
    const order = [6, 0, 1, 2, 3, 4, 5];
    for (const k of order) { const p = t.start[k], li = document.createElement('li'); const s = document.createElement('span'); s.textContent = POS[k]; const e = document.createElement('em'); e.textContent = p.num; li.append(s, e, document.createTextNode(p.name)); ol.append(li); }
    for (const p of t.bench) { const li = document.createElement('li'); li.style.opacity = '.55'; const s = document.createElement('span'); s.textContent = 'Bank'; const e = document.createElement('em'); e.textContent = p.num; li.append(s, e, document.createTextNode(p.name)); ol.append(li); }
  });
  for (const b of $('#o-diff').children) b.classList.toggle('on', b.dataset.v === cfg.diff);
  for (const b of $('#o-len').children) b.classList.toggle('on', +b.dataset.v === cfg.len);
}

function report(end) {
  const st = S.stats, pc = Math.round(st.poss[0] / (st.poss[0] + st.poss[1]) * 100);
  $('#r-kick').textContent = end ? (S.score[0] > S.score[1] ? 'Abpfiff · Sieg' : S.score[0] < S.score[1] ? 'Abpfiff · Niederlage' : 'Abpfiff · Unentschieden') : 'Halbzeit';
  $('#r-n0').textContent = S.teams[0].name; $('#r-n1').textContent = S.teams[1].name; $('#r-sc').textContent = S.score[0] + ':' + S.score[1];
  const q = t => (st.shots[t] ? Math.round(S.score[t] / st.shots[t] * 100) : 0) + ' %';
  const rows = [[st.shots[0], 'Würfe', st.shots[1]], [q(0), 'Wurfquote', q(1)], [st.saves[0], 'Paraden', st.saves[1]], [st.steals[0], 'Ballgewinne', st.steals[1]], [st.passes[0], 'Pässe', st.passes[1]], [pc + ' %', 'Ballbesitz', (100 - pc) + ' %']];
  const tab = $('#r-tab'); tab.textContent = '';
  for (const r of rows) { const tr = document.createElement('tr'); for (const c of r) { const td = document.createElement('td'); td.textContent = c; tr.append(td); } tab.append(tr); }
  const by = {}; for (const s of S.scorers) { const k = s.team + '|' + s.name; by[k] = (by[k] || 0) + 1; }
  const list = t => Object.entries(by).filter(e => e[0].startsWith(t + '|')).sort((a, b) => b[1] - a[1]).slice(0, 5).map(e => e[0].split('|')[1] + ' ' + e[1]).join(', ');
  $('#r-sco').textContent = [list(0) && S.teams[0].abbr + ': ' + list(0), list(1) && S.teams[1].abbr + ': ' + list(1)].filter(Boolean).join('   ·   ');
  $('#r-go').textContent = end ? 'Revanche' : '2. Halbzeit';
  show('report');
}

// ---------------------------------------------------------------- Ereignisse aus der Simulation

let toastT = 0;
function toast(t, ms) { const e = $('#toast'); e.textContent = t; e.classList.add('on'); toastT = performance.now() + (ms || 1300); }
function onEvent(e) {
  arena.event(e, S);
  const live = mode === 'match';
  switch (e.type) {
    case 'whistle': if (live) audio.whistle(e.soft); break;
    case 'kickoff': if (live) toast('Anwurf ' + S.teams[e.team].abbr); break;
    case 'pass': if (live) audio.pass(); break;
    case 'catch': if (live) audio.catch(); break;
    case 'shot': if (live) { audio.shot(); audio.ooh(); } break;
    case 'goal':
      if (!live) break;
      audio.goal();
      { const b = $('#banner'), k = kits[e.team];
        const light = k.main === '#f4f4f4';
        b.style.setProperty('--bc', light ? '#14161b' : k.main); b.style.setProperty('--bt', k.main === '#f6c915' ? '#111' : '#fff');
        $('#bwho').textContent = (e.num !== '' ? e.num + ' ' : '') + e.name; $('#bsc').textContent = S.teams[0].abbr + ' ' + S.score[0] + ':' + S.score[1] + ' ' + S.teams[1].abbr;
        b.classList.remove('on'); void b.offsetWidth; b.classList.add('on'); }
      try { navigator.vibrate && navigator.vibrate(e.team === view.me ? [40, 40, 120] : 60); } catch (_) {}
      break;
    case 'save': if (live) { audio.save(); toast('Parade ' + e.name + '!'); } break;
    case 'post': if (live) { audio.post(); toast('Pfosten!'); } break;
    case 'block': if (live) { audio.save(); toast('Block!'); } break;
    case 'steal': if (live) { audio.catch(); toast(e.team === view.me ? 'Ballgewinn!' : 'Ballverlust'); } break;
    case 'passiveWarn': break;
    case 'passive': if (live) { audio.whistle(); toast('Zeitspiel'); } break;
    case 'restart': if (live) toast(e.kind === 'gk' ? 'Abwurf ' + S.teams[e.team].abbr : 'Einwurf ' + S.teams[e.team].abbr, 900); break;
    case 'horn': if (live) audio.horn(); break;
  }
}

// ---------------------------------------------------------------- Schleife

const STEP = 1 / 60;
function frame(now) {
  requestAnimationFrame(frame);
  const dt = Math.min(0.1, (now - last) / 1000 || 0); last = now;
  if (S && !paused) {
    acc += dt; let n = 0;
    while (acc >= STEP && n++ < 5) {
      const inp = mode === 'match' ? [input.read(arena.side), null] : null;
      step(S, STEP, inp);
      if (S.events.length) { for (const e of S.events) onEvent(e); S.events.length = 0; }
      acc -= STEP;
      if (mode === 'attract') { if (S.phase === 'half') nextHalf(S); else if (S.phase === 'end') { startAttract(); break; } }
      else if (S.phase === 'half' || S.phase === 'end') { if (!$('#report').classList.contains('on')) { setTimeout(() => report(S.phase === 'end'), 900); paused = true; input.state.enabled = false; } break; }
    }
    if (acc > STEP * 5) acc = 0;
  }
  if (S) arena.update(S, paused ? 0 : dt, view);
  arena.render(dt);
  if (mode === 'match' && S) hud(now);
}

let lastClock = '', lastSc = '', lastAtk = null;
function hud(now) {
  const c = displayClock(S); if (c !== lastClock) { lastClock = c; $('#clock').textContent = c; }
  const sc = S.score[0] + ':' + S.score[1] + S.half; if (sc !== lastSc) { lastSc = sc; $('#sc0').textContent = S.score[0]; $('#sc1').textContent = S.score[1]; $('#hz').textContent = S.half + '. HALBZEIT'; }
  const p = S.players[S.ctrl[0]], b = S.ball;
  const atk = S.poss === 0 && b.state !== 'loose';
  if (atk !== lastAtk) { lastAtk = atk; $('#la').textContent = atk ? 'Pass' : 'Wechsel'; $('#lb').textContent = atk ? 'Wurf' : 'Zugriff'; }
  $('#btn-b').style.setProperty('--p', p.charging ? Math.min(100, p.charge / 0.7 * 100) : 0);
  $('#btn-c').style.setProperty('--s', Math.round(p.stam * 100));
  $('#passive').classList.toggle('on', S.phase === 'play' && S.shotClock > 22 && S.poss === 0);
  if (toastT && now > toastT) { toastT = 0; $('#toast').classList.remove('on'); }
}

// ---------------------------------------------------------------- Start

function boot(data) {
  if (boot.done) return; boot.done = true;
  if (data && data.cfg) Object.assign(cfg, data.cfg);
  cfg.home = Math.max(0, Math.min(TEAMS.length - 1, cfg.home | 0)); cfg.away = Math.max(0, Math.min(TEAMS.length - 1, cfg.away | 0));
  if (cfg.home === cfg.away) cfg.away = (cfg.home + 1) % TEAMS.length;
  arena = new Arena($('#gl')); input = createInput(app);
  layout(); window.addEventListener('resize', layout); window.addEventListener('orientationchange', () => setTimeout(layout, 250));
  startAttract(); renderSelect();

  const click = (sel, fn) => $(sel).addEventListener('click', e => { audio.start(); audio.click(); fn(e); });
  click('#m-play', () => { show('select'); });
  click('#m-how', () => { howBack = 'menu'; show('howto'); });
  click('#m-full', () => {
    try { const el = document.documentElement, rq = el.requestFullscreen || el.webkitRequestFullscreen; const p = rq && rq.call(el); if (p && p.then) p.then(() => { try { screen.orientation.lock('landscape').catch(() => {}); } catch (_) {} setTimeout(layout, 300); }).catch(() => {}); } catch (_) {}
  });
  click('#s-back', () => show('menu'));
  click('#s-go', () => { save(); startMatch(); });
  click('#h-ok', () => { if (howBack === 'game') { paused = false; show(null); } else if (howBack === 'pause') show('pause'); else show('menu'); });
  for (let i = 0; i < 2; i++) for (const b of $('#c' + i).querySelectorAll('.pick button')) b.addEventListener('click', () => {
    audio.click(); const key = i ? 'away' : 'home', other = i ? 'home' : 'away', n = TEAMS.length;
    do { cfg[key] = (cfg[key] + +b.dataset.d + n) % n; } while (cfg[key] === cfg[other]);
    renderSelect();
  });
  for (const b of $('#o-diff').children) b.addEventListener('click', () => { cfg.diff = b.dataset.v; renderSelect(); });
  for (const b of $('#o-len').children) b.addEventListener('click', () => { cfg.len = +b.dataset.v; renderSelect(); });
  const pause = () => { if (mode !== 'match' || paused) return; paused = true; input.state.enabled = false; $('#p-snd').textContent = cfg.sound ? 'Ton aus' : 'Ton an'; show('pause'); };
  $('#pausebtn').addEventListener('click', pause);
  click('#p-go', () => { paused = false; input.reset(); input.state.enabled = true; show(null); });
  click('#p-snd', () => { cfg.sound = !cfg.sound; audio.setOn(cfg.sound); save(); $('#p-snd').textContent = cfg.sound ? 'Ton aus' : 'Ton an'; });
  click('#p-how', () => { howBack = 'pause'; show('howto'); });
  click('#p-quit', () => { startAttract(); show('menu'); });
  click('#r-go', () => {
    if (S.phase === 'half') { nextHalf(S); paused = false; input.reset(); input.state.enabled = true; show(null); }
    else startMatch();
  });
  click('#r-menu', () => { startAttract(); renderSelect(); show('select'); });
  document.addEventListener('visibilitychange', () => { if (document.hidden) pause(); });
  window.addEventListener('keydown', e => { if (e.code === 'Escape' || e.code === 'KeyP') pause(); });
  try { window.claude?.hot?.snapshot?.(() => ({ cfg })); } catch (e) {}
  requestAnimationFrame(t => { last = t; requestAnimationFrame(frame); });
  window.__hba = { get S() { return S; }, cfg, startMatch, arena, input };
}

const hot = window.claude && window.claude.hot;
if (hot && hot.ready) { hot.ready(boot); setTimeout(() => boot({}), 1500); } else boot((hot && hot.data) || {});
