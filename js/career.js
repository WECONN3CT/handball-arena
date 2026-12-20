// Karriere: ein eigener Spieler, Saison mit Tabelle, Entwicklung, Angebote und Vereinswechsel.
// Reine Logik ohne Bildschirm, damit sie sich auch ohne Browser prüfen lässt. Der Stand ist ein schlichtes Objekt für localStorage.

export const START_OVR = 74;
const gauss = rnd => { let s = 0; for (let i = 0; i < 6; i++) s += rnd(); return (s - 3) * 1.41; };
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const clubs = TEAMS => TEAMS.filter(t => t.country !== 'nat');
const byId = (TEAMS, id) => TEAMS.find(t => t.id === id);

// Startvereine: die sechs schwächsten Vereine, dort ist ein Platz für einen Neuling frei
export function startClubs(TEAMS) { return clubs(TEAMS).slice().sort((a, b) => a.rating - b.rating).slice(0, 6); }

// Die Liga einer Saison. Deutsche Vereine spielen untereinander (jeder einmal gegen jeden).
// Wer im Ausland spielt, tritt in einer Europaliga an: alle Auslandsvereine plus die stärksten deutschen.
export function leagueFor(TEAMS, teamId) {
  const me = byId(TEAMS, teamId), all = clubs(TEAMS);
  if (me.country === 'de') return { name: 'Liga Deutschland', ids: all.filter(t => t.country === 'de').map(t => t.id) };
  const abroad = all.filter(t => t.country !== 'de'), de = all.filter(t => t.country === 'de').sort((a, b) => b.rating - a.rating);
  const ids = abroad.map(t => t.id); let i = 0; while ((ids.length < 14 || ids.length % 2) && i < de.length) ids.push(de[i++].id);
  return { name: 'Europaliga', ids };
}
// Spielplan nach dem Kreisverfahren: jede Mannschaft einmal gegen jede andere
export function schedule(ids, rnd) {
  const a = ids.slice(); for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; }
  if (a.length % 2) a.push(null);
  const n = a.length, rounds = [];
  for (let r = 0; r < n - 1; r++) {
    const m = [];
    for (let i = 0; i < n / 2; i++) { const x = a[i], y = a[n - 1 - i]; if (x && y) m.push(r % 2 ? [y, x] : [x, y]); }
    rounds.push(m); a.splice(1, 0, a.pop());
  }
  return rounds;
}
const emptyRow = () => ({ p: 0, w: 0, d: 0, l: 0, gf: 0, ga: 0, pts: 0 });
function book(tab, a, b, ga, gb) {
  const A = tab[a], B = tab[b]; A.p++; B.p++; A.gf += ga; A.ga += gb; B.gf += gb; B.ga += ga;
  if (ga > gb) { A.w++; B.l++; A.pts += 2; } else if (ga < gb) { B.w++; A.l++; B.pts += 2; } else { A.d++; B.d++; A.pts++; B.pts++; }
}
function startSeason(C, TEAMS, rnd) {
  const lg = leagueFor(TEAMS, C.team);
  C.league = lg.name; C.rounds = schedule(lg.ids, rnd); C.round = 0; C.table = {}; for (const id of lg.ids) C.table[id] = emptyRow();
  C.cur = { games: 0, goals: 0, shots: 0, assists: 0, steals: 0, notes: 0 }; C.last = []; C.done = false; C.offers = null;
}
const cleanName = s => String(s || '').replace(/[<>]/g, '').replace(/\s+/g, ' ').trim().slice(0, 18);
export function newCareer(o, TEAMS, rnd = Math.random) {
  const name = cleanName(o.name) || 'Neuling';
  const C = { v: 1, name, num: clamp(Math.round(+o.num) || 7, 1, 99), role: clamp(o.role | 0, 0, 5), team: o.team, ovr: START_OVR, season: 1, total: { games: 0, goals: 0, assists: 0, notes: 0 }, history: [] };
  startSeason(C, TEAMS, rnd); return C;
}
// freie Rückennummer im Verein: die Wunschnummer, sonst die nächste freie
export function freeNum(team, wish, role) {
  const used = new Set([...team.start.filter((_, i) => i !== role), ...team.bench].map(p => p.num));
  let n = wish; while (used.has(n)) n = n % 99 + 1; return n;
}
// Der eigene Spieler ersetzt im Kader den Stammspieler seiner Position, der rückt auf die Bank (hinter den zweiten Torwart)
export function teamWithMe(C, TEAMS) {
  const t = byId(TEAMS, C.team), short = C.name.split(' ').pop(), me = { num: freeNum(t, C.num, C.role), name: C.name, short, ovr: Math.floor(C.ovr) };
  const start = t.start.slice(), bench = t.bench.slice(), old = start[C.role]; start[C.role] = me; bench.splice(Math.min(1, bench.length), 0, old);
  return Object.assign({}, t, { start, bench });
}
export function nextFixture(C) {
  if (C.done || C.round >= C.rounds.length) return null;
  const m = C.rounds[C.round].find(x => x[0] === C.team || x[1] === C.team);
  if (!m) return { bye: true, round: C.round };
  return { opp: m[0] === C.team ? m[1] : m[0], home: m[0] === C.team, round: C.round };
}
// Tore eines simulierten Spiels, auf die eingestellte Halbzeitlänge umgerechnet (150 s je Halbzeit ergeben rund 9 Tore je Team)
export function simScore(ra, rb, len, rnd) {
  const k = (len || 150) / 150, g = d => Math.max(2, Math.round((9.3 + d * 0.22 + gauss(rnd) * 2.1) * k));
  return [g(ra - rb), g(rb - ra)];
}
// Spielnote von 1 bis 10 aus den eigenen Aktionen
export function note(my, res) {
  const g = my.goals || 0, miss = Math.max(0, (my.shots || 0) - g);
  let n = 5.5 + Math.min(g, 4) * 0.5 + Math.max(0, g - 4) * 0.3 - miss * 0.25 + (my.assists || 0) * 0.4 + (my.steals || 0) * 0.35 - (my.losses || 0) * 0.3 - (my.pens || 0) * 0.5 + Math.min(0.4, (my.passes || 0) * 0.03);
  if (res != null) n += res > 0 ? 0.3 : res < 0 ? -0.2 : 0;
  return Math.round(clamp(n, 1, 10) * 10) / 10;
}
function develop(C, n, simulated) {
  const slow = C.ovr < 80 ? 1 : C.ovr < 86 ? 0.7 : C.ovr < 90 ? 0.45 : 0.25;
  const gain = clamp(0.1 + (n - 6) * 0.1, 0, 0.6) * slow * (simulated ? 0.6 : 1);
  C.ovr = Math.min(96, Math.round((C.ovr + gain) * 100) / 100); return gain;
}
// Spieltag abschließen: das eigene Ergebnis eintragen, alle anderen Spiele simulieren. my = null heißt: auch das eigene Spiel simulieren.
export function finishRound(C, TEAMS, res, my, len, rnd = Math.random) {
  const fx = nextFixture(C); if (!fx) return null;
  const R = id => byId(TEAMS, id).rating; let out = null;
  for (const m of C.rounds[C.round]) {
    if (m[0] === C.team || m[1] === C.team) {
      const simulated = !res; let gf, ga;
      if (simulated) { const s = simScore(R(C.team), R(fx.opp), len, rnd); gf = s[0]; ga = s[1]; const g = clamp(Math.round((C.ovr - 62) / 7 + gauss(rnd) * 1.4), 0, gf); my = { goals: g, shots: g + 1 + Math.floor(rnd() * 3), assists: Math.floor(rnd() * 3), steals: Math.floor(rnd() * 2), losses: Math.floor(rnd() * 2), pens: 0, passes: 8 }; }
      else { gf = res[0]; ga = res[1]; }
      book(C.table, C.team, fx.opp, gf, ga);
      const n = note(my, Math.sign(gf - ga)), before = Math.floor(C.ovr), gain = develop(C, n, simulated);
      C.cur.games++; C.cur.goals += my.goals || 0; C.cur.shots += my.shots || 0; C.cur.assists += my.assists || 0; C.cur.steals += my.steals || 0; C.cur.notes += n;
      C.total.games++; C.total.goals += my.goals || 0; C.total.assists += my.assists || 0; C.total.notes += n;
      out = { opp: fx.opp, gf, ga, note: n, goals: my.goals || 0, assists: my.assists || 0, gain, up: Math.floor(C.ovr) > before, simulated, round: C.round + 1 };
      C.last.unshift(out); if (C.last.length > 5) C.last.length = 5;
    } else { const s = simScore(R(m[0]), R(m[1]), len, rnd); book(C.table, m[0], m[1], s[0], s[1]); }
  }
  C.round++;
  if (C.round >= C.rounds.length) endSeason(C, TEAMS, rnd);
  return out || { bye: true };
}
export function standings(C) {
  return Object.keys(C.table).map(id => Object.assign({ id }, C.table[id])).sort((a, b) => b.pts - a.pts || (b.gf - b.ga) - (a.gf - a.ga) || b.gf - a.gf || (a.id < b.id ? -1 : 1));
}
function endSeason(C, TEAMS, rnd) {
  C.done = true;
  const place = standings(C).findIndex(r => r.id === C.team) + 1, avg = C.cur.games ? C.cur.notes / C.cur.games : 6;
  C.history.push({ season: C.season, team: C.team, league: C.league, place, of: Object.keys(C.table).length, games: C.cur.games, goals: C.cur.goals, assists: C.cur.assists, avg: Math.round(avg * 10) / 10, ovr: Math.floor(C.ovr) });
  // Angebote: Vereine, deren Stärke zur eigenen Stärke und zur Saisonleistung passt, die besten drei
  const cur = byId(TEAMS, C.team), reach = C.ovr + 3 + (avg - 6.5) * 2;
  C.offers = clubs(TEAMS).filter(t => t.id !== C.team && t.rating <= reach && t.rating >= cur.rating).sort((a, b) => b.rating - a.rating + (rnd() - 0.5) * 1.5).slice(0, 3).map(t => t.id);
}
// Neue Saison beim selben oder bei einem neuen Verein (nur einer aus den Angeboten)
export function nextSeason(C, TEAMS, teamId, rnd = Math.random) {
  if (!C.done) return false;
  if (teamId && teamId !== C.team) { if (!C.offers || !C.offers.includes(teamId)) return false; C.team = teamId; }
  C.season++; startSeason(C, TEAMS, rnd); return true;
}
export function valid(C, TEAMS) {
  return !!C && C.v === 1 && !!byId(TEAMS, C.team) && Array.isArray(C.rounds) && C.table && Object.keys(C.table).every(id => byId(TEAMS, id)) && typeof C.ovr === 'number';
}
