// Weltmeisterschaft 2027 als Turniermodus: Vorrunde (acht Vierergruppen), Hauptrunde (vier Sechsergruppen), Viertelfinale, Halbfinale, Finale.
// Reine Logik ohne Bildschirm. Modus wie beim echten Turnier: die ersten drei jeder Vorrundengruppe kommen weiter und nehmen die Ergebnisse
// gegeneinander mit, in der Hauptrunde spielen sie gegen die drei Teams der Nachbargruppe, die ersten zwei jeder Hauptrundengruppe stehen im Viertelfinale.
// Die Paarungen ab dem Viertelfinale sind hier über Kreuz angesetzt (I gegen III, II gegen IV), der Präsidentenpokal der Gruppenletzten wird nicht gespielt.
import { simScore } from './career.js?v=31';

export const MAIN = { I: ['A', 'B'], II: ['C', 'D'], III: ['E', 'F'], IV: ['G', 'H'] };
const PRE_DAYS = [[[0, 3], [1, 2]], [[0, 2], [3, 1]], [[0, 1], [2, 3]]];
const row = () => ({ p: 0, w: 0, d: 0, l: 0, gf: 0, ga: 0, pts: 0 });
function book(tab, a, b, ga, gb) {
  const A = tab[a], B = tab[b]; A.p++; B.p++; A.gf += ga; A.ga += gb; B.gf += gb; B.ga += ga;
  if (ga > gb) { A.w++; B.l++; A.pts += 2; } else if (ga < gb) { B.w++; A.l++; B.pts += 2; } else { A.d++; B.d++; A.pts++; B.pts++; }
}
const rating = (TEAMS, id) => TEAMS.find(t => t.id === id).rating;
export function ranked(TEAMS, tab, ids) {
  return ids.slice().sort((a, b) => tab[b].pts - tab[a].pts || (tab[b].gf - tab[b].ga) - (tab[a].gf - tab[a].ga) || tab[b].gf - tab[a].gf || rating(TEAMS, b) - rating(TEAMS, a) || (a < b ? -1 : 1));
}
export function newWM(me, GROUPS) {
  const W = { v: 1, me, stage: 'pre', day: 0, done: false, out: null, place: '', champion: null, log: [], pre: {}, main: null, ko: null };
  for (const g of Object.keys(GROUPS)) { const ids = GROUPS[g].slice(), tab = {}; for (const id of ids) tab[id] = row(); W.pre[g] = { ids, tab, games: [] }; }
  return W;
}
const groupOf = (W, id) => Object.keys(W.pre).find(g => W.pre[g].ids.includes(id));
const mainOf = (W, id) => W.main && Object.keys(W.main).find(g => W.main[g].ids.includes(id));
// alle Paarungen des aktuellen Spieltags
function matches(W) {
  const out = [];
  if (W.stage === 'pre') for (const g of Object.keys(W.pre)) for (const [i, j] of PRE_DAYS[W.day]) out.push({ a: W.pre[g].ids[i], b: W.pre[g].ids[j], g });
  else if (W.stage === 'main') for (const g of Object.keys(W.main)) { const M = W.main[g]; for (let i = 0; i < 3; i++) out.push({ a: M.a[i], b: M.b[(i + W.day) % 3], g }); }
  else for (const m of W.ko[W.stage]) out.push({ a: m[0], b: m[1], g: m[2] || '' });
  return out;
}
export const STAGE = { pre: 'Vorrunde', main: 'Hauptrunde', qf: 'Viertelfinale', sf: 'Halbfinale', fin: 'Finale' };
// das nächste eigene Spiel, oder null, wenn das Turnier für das eigene Team vorbei ist
export function fixture(W) {
  if (W.done || W.out) return null;
  const m = matches(W).find(x => x.a === W.me || x.b === W.me); if (!m) return null;
  const label = W.stage === 'pre' ? 'Vorrunde · Gruppe ' + m.g + ' · Spieltag ' + (W.day + 1) : W.stage === 'main' ? 'Hauptrunde · Gruppe ' + m.g + ' · Spieltag ' + (W.day + 1) : W.stage === 'fin' ? (m.g || 'Finale') : STAGE[W.stage];
  return { opp: m.a === W.me ? m.b : m.a, label, stage: W.stage };
}
// Tabelle, in der das eigene Team gerade steht (oder zuletzt stand)
export function table(W, TEAMS) {
  const mg = mainOf(W, W.me);
  if (mg) { const M = W.main[mg]; return { title: 'Hauptrunde · Gruppe ' + mg, cut: 2, rows: ranked(TEAMS, M.tab, M.ids).map(id => Object.assign({ id }, M.tab[id])) }; }
  const g = groupOf(W, W.me), P = W.pre[g];
  return { title: 'Vorrunde · Gruppe ' + g, cut: 3, rows: ranked(TEAMS, P.tab, P.ids).map(id => Object.assign({ id }, P.tab[id])) };
}
function koWinner(TEAMS, m, ga, gb, rnd) {
  if (ga !== gb) return ga > gb ? m.a : m.b;
  // Unentschieden nach 60 Minuten: Siebenmeterwerfen, leicht zugunsten des stärkeren Teams
  return rnd() < 0.5 + (rating(TEAMS, m.a) - rating(TEAMS, m.b)) * 0.01 ? m.a : m.b;
}
// Spieltag abschließen. res = [eigene Tore, Gegentore] für das eigene Spiel, sonst wird auch dieses simuliert.
export function advance(W, TEAMS, res, len, rnd = Math.random) {
  if (W.done) return null;
  const R = id => rating(TEAMS, id), ms = matches(W), winners = {}; let mine = null;
  for (const m of ms) {
    const isMe = !W.out && (m.a === W.me || m.b === W.me); let ga, gb;
    if (isMe && res) { ga = m.a === W.me ? res[0] : res[1]; gb = m.a === W.me ? res[1] : res[0]; }
    else { const s = simScore(R(m.a), R(m.b), len, rnd); ga = s[0]; gb = s[1]; }
    if (W.stage === 'pre') { book(W.pre[m.g].tab, m.a, m.b, ga, gb); W.pre[m.g].games.push({ a: m.a, b: m.b, ga, gb }); }
    else if (W.stage === 'main') book(W.main[m.g].tab, m.a, m.b, ga, gb);
    else winners[m.a + m.b] = koWinner(TEAMS, m, ga, gb, rnd);
    if (isMe) {
      const gf = m.a === W.me ? ga : gb, gg = m.a === W.me ? gb : ga, opp = m.a === W.me ? m.b : m.a, ko = W.stage !== 'pre' && W.stage !== 'main';
      const won = ko ? winners[m.a + m.b] === W.me : gf > gg;
      mine = { stage: W.stage, label: W.stage === 'fin' ? (m.g || 'Finale') : STAGE[W.stage], opp, gf, ga: gg, won, shoot: ko && gf === gg, simulated: !res };
      W.log.push(mine);
    }
  }
  const lost = (m) => (winners[m.a + m.b] === m.a ? m.b : m.a);
  if (W.stage === 'pre' || W.stage === 'main') {
    W.day++;
    if (W.day >= 3) {
      if (W.stage === 'pre') {
        // Hauptrunde bilden: je Gruppe die ersten drei, Ergebnisse untereinander zählen weiter
        W.main = {};
        for (const k of Object.keys(MAIN)) {
          const [ga, gb] = MAIN[k], a = ranked(TEAMS, W.pre[ga].tab, W.pre[ga].ids).slice(0, 3), b = ranked(TEAMS, W.pre[gb].tab, W.pre[gb].ids).slice(0, 3), ids = [...a, ...b], tab = {};
          for (const id of ids) tab[id] = row();
          for (const g of [ga, gb]) for (const x of W.pre[g].games) if (ids.includes(x.a) && ids.includes(x.b)) book(tab, x.a, x.b, x.ga, x.gb);
          W.main[k] = { a, b, ids, tab };
        }
        if (!W.out && !mainOf(W, W.me)) { W.out = 'Vorrunde'; W.place = 'Aus in der Vorrunde'; }
        W.stage = 'main'; W.day = 0;
      } else {
        const top = k => ranked(TEAMS, W.main[k].tab, W.main[k].ids).slice(0, 2), I = top('I'), II = top('II'), III = top('III'), IV = top('IV');
        W.ko = { qf: [[I[0], III[1]], [II[0], IV[1]], [III[0], I[1]], [IV[0], II[1]]], sf: [], fin: [] };
        if (!W.out && !W.ko.qf.some(m => m.includes(W.me))) { W.out = 'Hauptrunde'; W.place = 'Aus in der Hauptrunde'; }
        W.stage = 'qf'; W.day = 0;
      }
    }
  } else if (W.stage === 'qf') {
    const w = ms.map(m => winners[m.a + m.b]); W.ko.sf = [[w[0], w[1]], [w[2], w[3]]];
    if (!W.out && !w.includes(W.me)) { W.out = 'Viertelfinale'; W.place = 'Aus im Viertelfinale'; }
    W.stage = 'sf';
  } else if (W.stage === 'sf') {
    const w = ms.map(m => winners[m.a + m.b]), l = ms.map(lost); W.ko.fin = [[w[0], w[1], 'Finale'], [l[0], l[1], 'Spiel um Platz 3']];
    W.stage = 'fin';
  } else {
    const f = ms[0], b = ms[1]; W.champion = winners[f.a + f.b]; W.podium = [W.champion, lost(f), winners[b.a + b.b], lost(b)];
    const i = W.podium.indexOf(W.me); if (i >= 0) W.place = ['Weltmeister', 'Zweiter Platz', 'Dritter Platz', 'Vierter Platz'][i];
    W.done = true;
  }
  return mine;
}
// Turnier ohne eigenes Zutun zu Ende rechnen (wenn das eigene Team ausgeschieden ist)
export function finish(W, TEAMS, len, rnd = Math.random) { let n = 0; while (!W.done && n++ < 20) advance(W, TEAMS, null, len, rnd); return W; }
export function valid(W, TEAMS) {
  return !!W && W.v === 1 && !!TEAMS.find(t => t.id === W.me) && W.pre && Object.keys(W.pre).every(g => W.pre[g].ids.every(id => TEAMS.find(t => t.id === id)));
}
