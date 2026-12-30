// Reine Spiellogik. Kein DOM, kein Three.js. Läuft auch in Node (Balance-Tests) und später auf dem Host eines Online-Spiels.
// Koordinaten: x = Längsachse 0..40 m, y = Querachse 0..20 m. Team 0 verteidigt x=0 und greift nach x=40 an.

export const L = 40, W = 20, GY0 = 8.5, GY1 = 11.5, GC = 10, R6 = 6, R9 = 9;

const rnd = (a = 1, b) => (b === undefined ? Math.random() * a : a + Math.random() * (b - a));
const gauss = () => { let u = 0; for (let i = 0; i < 4; i++) u += Math.random(); return (u - 2) * 1.732; };
const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
const hyp = Math.hypot;
const lerp = (a, b, t) => a + (b - a) * t;

export const DIFF = {
  leicht: { think: 0.8, shotThr: 0.6, tackle: 0.11, tackleEvery: 1.9, festEvery: 3.4, blockReact: 1.2, gkReact: 0.27, gkSpeed: 4.3, gkReach: 0.5, err: 0.46, icept: 0.2, spd: 0.95, dodge: 0.14, secure: 0.88 },
  mittel: { think: 0.55, shotThr: 0.5, tackle: 0.17, tackleEvery: 1.4, festEvery: 2.2, blockReact: 2.2, gkReact: 0.22, gkSpeed: 4.9, gkReach: 0.56, err: 0.34, icept: 0.36, spd: 1, dodge: 0.3, secure: 0.74 },
  schwer: { think: 0.4, shotThr: 0.44, tackle: 0.23, tackleEvery: 1.1, festEvery: 1.5, blockReact: 3.4, gkReact: 0.18, gkSpeed: 5.4, gkReach: 0.62, err: 0.25, icept: 0.5, spd: 1.03, dodge: 0.44, secure: 0.6 }
};

const fwd = t => (t === 0 ? 1 : -1);
const ownGX = t => (t === 0 ? 0 : L);
const atkGX = t => (t === 0 ? L : 0);
const gkId = t => t * 7 + 6;

export function cdist(x, y, gx) { const dy = y < GY0 ? GY0 - y : y > GY1 ? y - GY1 : 0; return hyp(x - gx, dy); }
function creaseDepth(y) { const dy = y < GY0 ? GY0 - y : y > GY1 ? y - GY1 : 0; return dy >= R6 ? 0 : Math.sqrt(R6 * R6 - dy * dy); }
function segDist(ax, ay, bx, by, px, py) {
  const dx = bx - ax, dy = by - ay, l2 = dx * dx + dy * dy;
  let t = l2 > 0 ? ((px - ax) * dx + (py - ay) * dy) / l2 : 0; t = clamp(t, 0, 1);
  return hyp(px - (ax + dx * t), py - (ay + dy * t));
}

// ---------------------------------------------------------------- Aufbau

export function createMatch(o) {
  const S = {
    t: 0, phase: 'pre', phaseT: 0, half: 1, clock: 0, halfLen: o.halfLen || 150,
    score: [0, 0], poss: 0, shotClock: 0, firstKick: 0, warned: false,
    human: o.human || [true, false], ctrl: [2, 9],
    // Karriere: pro[t] ist der eine Spieler, den der Mensch in Team t steuert (-1 = ganzes Team wie gewohnt). call = wann er den Ball gefordert hat.
    pro: [-1, -1], call: [-9, -9], prevIn: [{ a: 0, b: 0, c: 0 }, { a: 0, b: 0, c: 0 }],
    free: null, viol: null, buf: [{ a: -9, b: -9, c: -9 }, { a: -9, b: -9, c: -9 }], idle: [0, 0], dbl: [0, 0], aHold: [0, 0],
    tac: [newTac(), newTac()], threat: [null, null], mark: [{}, {}], presser: [-1, -1], presser2: [-1, -1], chaser: [-1, -1],
    teams: o.teams.map(t => ({ name: t.name, abbr: t.abbr, rating: t.rating })),
    tp: [], players: [], events: [], scorers: [], lastScorer: null, bench: [[], []], subT: [0, 0],
    stats: { shots: [0, 0], saves: [0, 0], steals: [0, 0], passes: [0, 0], blocks: [0, 0], poss: [0.001, 0.001], fest: [0, 0] },
    warnPass: 0, yellows: [0, 0], cards: {},
    ball: { x: 20, y: 10, h: 1.1, vx: 0, vy: 0, state: 'held', holder: 2, from: -1, target: -1, lastTeam: 0, t: 0, dur: 1, looseT: 0, tested: {}, shot: null, sw: [true, true], tx: 0, ty: 0, h0: 1.5, hT: 1 }
  };
  for (let t = 0; t < 2; t++) {
    const base = S.human[t] ? DIFF.mittel : DIFF[o.diff || 'mittel'];
    const r = ((o.teams[t].rating || 85) - 85) / 10;
    S.tp[t] = { ...base, spd: base.spd * (1 + r * 0.03), err: base.err * (1 - r * 0.14), gkReach: base.gkReach * (1 + r * 0.06) };
    S.bench[t] = (o.teams[t].bench || []).map(b => ({ name: b.short, full: b.name, num: b.num, ovr: b.ovr || 78, fit: 1 }));
    for (let i = 0; i < 7; i++) {
      const src = o.teams[t].start[i];
      S.players.push({
        id: t * 7 + i, team: t, role: i, gk: i === 6, name: src.short, full: src.name, num: src.num, ovr: src.ovr || 80,
        drib: false, dribN: 0, feint: 0, fvx: 0, fvy: 0, fside: 0, tired: false,
        x: 0, y: 0, vx: 0, vy: 0, face: t === 0 ? 0 : Math.PI, h: 0,
        jumpT: 0, jumpDur: 0.5, jvx: 0, jvy: 0, shot: null, charge: 0, charging: false,
        stun: 0, cool: 0, protect: 0, armT: 0, blockT: 0, lunge: 0, think: 0, drive: 0, gotT: 0, lastFrom: -1,
        hold: 0, festBy: -1, holdOn: false, stam: 1, sprint: false, passT: -1, dive: 0, lungeTo: -1, bump: 0, carryT: 0, dph: 0, saveT: 0, saveDir: 0, saveH: 1, ready: false, push: 0, open: false, feintT: -9, thr: 'jump', prone: 0, swipe: 0, fkind: 'step', fkx: 0, fky: 0, burst: 0, clamp: 0, clampT: 0, clinch: 0, out: 0, outDur: 0, pens: 0, fit: 1
      });
    }
  }
  kickoff(S, 0);
  if (o.pro) for (let t = 0; t < 2; t++) if (o.pro[t] != null && o.pro[t] >= 0 && S.human[t]) { S.pro[t] = t * 7 + o.pro[t]; S.ctrl[t] = S.pro[t]; }
  return S;
}

function ev(S, type, d) { S.events.push(Object.assign({ type }, d || {})); }

export function kickoff(S, t, quick) {
  const KD = [3, 6, 0.35, 6, 3, 2.2], KY = [2.5, 6, 10, 14, 17.5, 12];
  const OD = [5, 7, 4.5, 7, 5, 3.6], OY = [3, 6.5, 10, 13.5, 17, 10];
  for (const p of S.players) {
    const f = fwd(p.team), k = p.team === t;
    if (p.gk) { p.x = ownGX(p.team) + f * 1.2; p.y = GC; }
    else { p.x = 20 - f * (k ? KD : OD)[p.role]; p.y = (k ? KY : OY)[p.role]; }
    p.vx = p.vy = 0; p.face = p.team === 0 ? 0 : Math.PI; p.h = 0; p.jumpT = 0; p.shot = null; p.charge = 0; p.charging = false;
    p.stun = 0; p.cool = 0; p.protect = 0; p.armT = 0; p.blockT = 0; p.lunge = 0; p.react = false; p.clamp = 0; p.clampT = 0; p.festBy = -1; p.holdOn = false; p.think = rnd(0.5, 0.9); p.dive = 0; p.feint = 0; p.drib = false; p.lungeTo = -1; p.bump = 0; p.carryT = 0; p.open = false; p.prone = 0; p.swipe = 0; p.saveT = 0; p.ready = false; p.push = 0; p.burst = 0; p.clamp = 0; p.clampT = 0; p.clinch = 0;
  }
  const pick = tm => { const m = S.players[tm * 7 + 2]; return m.out > 0 ? S.players.find(q => q.team === tm && !q.gk && !(q.out > 0)) : m; };
  const kh = pick(t); if (kh.id !== t * 7 + 2) { kh.x = 20 - fwd(t) * 0.35; kh.y = 10; }
  const b = S.ball; b.state = 'held'; b.holder = kh.id; b.vx = b.vy = 0; b.shot = null; b.lastTeam = t;
  S.poss = t; S.shotClock = 0; S.warned = false; S.warnPass = 0; S.ctrl = [S.pro[0] >= 0 ? S.pro[0] : pick(0).id, S.pro[1] >= 0 ? S.pro[1] : pick(1).id]; S.seven = null;
  S.phase = 'pre'; S.phaseT = quick ? 1.15 : 1.5; park(S); autoSub(S, 0); autoSub(S, 1);
  for (let k = 0; k < 2; k++) { const T = S.tac[k]; T.by = GC; T.brk = -9; T.play = null; T.swap = null; T.inId = -1; T.nextPlay = S.t + rnd(5, 8); }
  if (quick) {
    // schnelle Mitte: das Team, das gerade getroffen hat, ist noch nicht ganz zurück. Der Torschütze steht noch jenseits der Mittellinie.
    S.tac[t].brk = S.t + S.phaseT + 3.8;
    const o = 1 - t, sc = S.lastScorer && S.lastScorer.id >= 0 ? S.players[S.lastScorer.id] : null, late = [];
    if (sc && sc.team === o && !sc.gk && !(sc.out > 0)) late.push(sc);
    else { const w = S.players[o * 7 + (Math.random() < 0.5 ? 4 : 0)]; if (!(w.out > 0)) late.push(w); }
    for (const q of late) { q.x = 20 + fwd(o) * 1.8; if (Math.abs(q.y - 10) < 4) q.y = q.y < 10 ? 5.5 : 14.5; }
  }
  holdBall(S);
  ev(S, 'kickoff', { team: t, quick: !!quick });
}

export function nextHalf(S) {
  if (S.phase !== 'half') return;
  S.half = 2; S.clock = 0; kickoff(S, 1 - S.firstKick);
}

// ---------------------------------------------------------------- Formationen

// Taktik je Team: brk = bis wann der Tempogegenstoß läuft, play = laufender Spielzug, swap = zwei Rückraumspieler haben nach dem Kreuzen die Plätze getauscht,
// pivY = Lücke, die der Kreisläufer gerade sucht, inId = Außen, der als zweiter Kreisläufer eingelaufen ist, press = wer zuletzt herausgetreten ist
function newTac() { return { by: GC, brk: -9, play: null, nextPlay: 6, swap: null, swapT: -9, pivY: GC, pivT: 0, inId: -1, inT: -9, press: -1 }; }

const AD = [2.3, 12.1, 12.5, 12.1, 2.3, 6.85], AY = [1.5, 4.6, 10, 15.4, 18.5, 10];
function attackSlot(S, p) {
  const t = p.team, gx = atkGX(t), f = fwd(t), tt = S.t, b = S.ball, T = S.tac[t];
  let r = p.role;
  const h = b.state === 'held' ? S.players[b.holder] : null;
  if (h && h.id === gkId(t)) {
    // der eigene Torwart hat den Ball: der Rückraum bietet sich kurz an, der Kreisläufer rückt nach, die Außen starten zum Gegenstoß
    return { x: ownGX(t) + f * [24, 10.5, 9, 10.5, 24, 16][r], y: [2.5, 4.5, 10, 15.5, 17.5, 10][r], run: 1 };
  }
  if (tt < T.brk) {
    // Tempogegenstoß und schnelle Mitte: die Außen sprinten als erste Welle in die Ecken, der Kreisläufer durch die Mitte an den Kreis,
    // der Rückraum rückt als zweite Welle in drei Bahnen nach und bleibt knapp vor dem Ball anspielbar
    if (r === 0 || r === 4) return { x: gx - f * 3.4, y: r === 0 ? 2.6 : 17.4, run: 1 };
    if (r === 5) return { x: gx - f * 7.3, y: GC + (p.y < GC ? -1.3 : 1.3), run: 1 };
    const ahead = Math.abs(gx - b.x) - 3.5;
    return { x: gx - f * Math.max(10.6, ahead), y: [0, 5.2, 10, 14.8][r], run: 1 };
  }
  // nach dem Kreuzen bleiben die beiden auf dem Platz des anderen
  let crossed = false;
  if (T.swap && tt < T.swapT && r >= 1 && r <= 3) { if (p.id === T.swap[0]) { r = S.players[T.swap[1]].role; crossed = true; } else if (p.id === T.swap[1]) { r = S.players[T.swap[0]].role; crossed = true; } }
  // der eingelaufene Außen steht als zweiter Kreisläufer auf seiner Seite am Kreis
  if (p.id === T.inId && tt < T.inT) { const y = GC + (p.role === 0 ? -3.3 : 3.3); return { x: gx - f * (creaseDepth(y) + 0.85), y, run: 1 }; }
  let d = AD[r], y = AY[r];
  if (r >= 1 && r <= 3) {
    y += (b.y - GC) * 0.12;
    // Stoßen: der Nachbar des Ballführers kommt aus der Tiefe entgegen und nimmt den Ball in der Vorwärtsbewegung an, danach pendelt er zurück
    const hr = h && h.team === t && !h.gk ? h.role : -1;
    if (hr >= 0 && h.id !== p.id && (hr === 5 || Math.abs(AY[hr] - AY[r]) < 6.2)) d -= 1.3;
    d += Math.sin(tt * 0.8 + r * 2 + t) * 0.3;
    // Kreuzen: wer hinter dem Ballführer vorbeiläuft, bleibt dabei hinter ihm
    if (crossed && h && h.team === t && (h.id === T.swap[0] || h.id === T.swap[1]) && T.play && !T.play.passed) d = Math.max(d, cdist(h.x, h.y, gx) + 1.5);
    // der Außen ist eingelaufen: der Halbe auf dieser Seite zieht etwas breiter
    if (T.inId >= 0 && tt < T.inT) { const side = S.players[T.inId].role === 0 ? 1 : 3; if (r === side) y += side === 1 ? -1.6 : 1.6; }
  }
  if (r === 5) { y = T.pivY; d = creaseDepth(y) + 0.85; }
  if (r === 0 || r === 4) { d += Math.sin(tt * 0.6 + r) * 0.35; }
  return { x: gx - f * d, y, run: crossed ? 1 : 0 };
}
const DY = [3.2, 6.0, 8.7, 14.0, 16.8, 11.3];
// Wurfausgang und Wurfauswahl, abgestimmt auf Ligawerte (Rückraum rund 43 %, gesamt rund 62 %, Paradenquote rund 28 %), gemessen mit hbtest/shots2.mjs
const NEARSIG = 0.7, FARSIG = 0.02, FARM = 0.75, OVER = 0.9, FARTHR = -0.13, CPUJ = 2.6, WINGR = 1.5, NEARP = 0.5, FARREACT = 1, FARCLK = 7, FARBLK = 0.25, WTHR = 0.1, PAT = 9, PATK = 0.06, HGAP = 1.15, HTK = 0.65, FEINT = 0.3, CGAP = 1.05, TKL = 0.5, LAG = 0.4, ANT = 1.35, ABS = 0.38, PIVW = 0.75, DSP = 6.2;   // Abstimmung der Abwehr und der Ballführer, gemessen mit hbtest/eng.mjs
function defendSlot(S, p) {
  const t = p.team, gx = ownGX(t), f = fwd(t), b = S.ball;
  const y = DY[p.role] + clamp((S.tac[t].by - GC) * 0.3, -2.3, 2.3);   // die Reihe verschiebt mit etwas Verzögerung: schnelles Passspiel reißt Lücken
  return { x: gx + f * (creaseDepth(y) + 0.9), y };
}

// Taktik eines Teams für diesen Schritt: Gegenstoß beenden, Lücke für den Kreisläufer suchen, Spielzüge ansagen
function tactics(S, t, dt) {
  const T = S.tac[t], b = S.ball, o = 1 - t, gx = atkGX(t), f = fwd(t);
  if (S.poss !== t) { T.play = null; T.inId = -1; T.swap = null; T.brk = -9; if (!T.idle) { T.idle = true; T.nextPlay = Math.random() < 0.3 ? S.t + 99 : 0; } return; }
  if (T.idle) { T.idle = false; T.want = Math.random() < 0.55 ? 'cross' : 'in'; if (T.nextPlay < S.t) T.nextPlay = S.t + rnd(2, 5); else T.nextPlay = S.t + 99; }
  const h = b.state === 'held' ? S.players[b.holder] : null;
  const mine = id => S.human[t] && S.ctrl[t] === id;
  // der Gegenstoß ist vorbei, sobald fünf Abwehrspieler wieder vor ihrem Kreis stehen
  if (S.t < T.brk) { let back = 0; for (const q of S.players) if (q.team === o && !q.gk && !(q.out > 0) && Math.abs(q.x - gx) < 10.5) back++; if (back >= 5) T.brk = -9; }
  // Kreisläufer: sucht die Lücke zwischen zwei Abwehrspielern, am liebsten dort, wo der Ballführer ihn anspielen kann
  T.pivT -= dt;
  if (T.pivT <= 0) {
    T.pivT = 0.4;
    const pressY = S.presser[o] >= 0 ? defendSlot(S, S.players[S.presser[o]]).y : -99, inY = T.inId >= 0 && S.t < T.inT ? GC + (S.players[T.inId].role === 0 ? -3.3 : 3.3) : -99;
    let best = T.pivY, bs = -1e9;
    for (let y = GC - 4.5; y <= GC + 4.51; y += 0.75) {
      const x = gx - f * (creaseDepth(y) + 0.85); let m = 9;
      for (const q of S.players) if (q.team === o && !q.gk && !(q.out > 0)) { const d = hyp(q.x - x, q.y - y); if (d < m) m = d; }
      let sc = Math.min(m, 2.4) - Math.abs(y - b.y) * 0.07 - Math.abs(y - T.pivY) * 0.14;
      if (h && h.team === t && !h.gk && h.role !== 5 && laneClear(S, h, { x, y }, 0.9)) sc += 0.6;
      if (Math.abs(y - pressY) < 1.3) sc += 0.45;       // in den Rücken des Abwehrspielers, der herausgetreten ist
      if (Math.abs(y - inY) < 2.6) sc -= 1.2;           // nicht auf den Füßen des Einläufers stehen
      if (sc > bs) { bs = sc; best = y; }
    }
    T.pivY = best;
  }
  if (T.inId >= 0 && S.t >= T.inT) T.inId = -1;
  if (T.swap && S.t >= T.swapT) T.swap = null;
  const set = h && h.team === t && !h.gk && S.t >= T.brk && cdist(h.x, h.y, gx) < 14.5 && S.phase === 'play';
  const P = T.play;
  if (P) {
    const a = S.players[P.a];
    if (S.t - P.t0 > 2.8 || (!P.passed && (!h || h.id !== P.a || a.clamp > 0 || a.stun > 0))) { T.play = null; if (!P.passed) { T.swap = null; } }
    else if (P.passed && S.t - P.tp > 0.5) T.play = null;
    return;
  }
  if (!set) return;
  const dG = cdist(h.x, h.y, gx), back = h.role >= 1 && h.role <= 3;
  // Kreuzen auf Zuruf des Spielers: zieht der Mensch mit dem Ball quer auf einen Rückraumkollegen zu, läuft der hinter ihm vorbei
  if (mine(h.id) && S.pro[t] < 0) {
    if (!T.swap && back && dG > 9 && dG < 14.5 && Math.abs(h.vy) > 2.6) {
      const dir = h.vy > 0 ? 1 : -1; let m = null, bd = 6;
      for (const q of S.players) if (q.team === t && q.role >= 1 && q.role <= 3 && q.id !== h.id && !(q.out > 0)) { const dy = (q.y - h.y) * dir; if (dy > 0.8 && dy < bd) { bd = dy; m = q; } }
      if (m) { T.swap = [h.id, m.id]; T.swapT = S.t + 3.2; T.play = { kind: 'cross', a: h.id, b: m.id, t0: S.t, passed: false, tp: 0, auto: false }; ev(S, 'play', { team: t, kind: 'cross' }); }
    }
  }
  if (S.t < T.nextPlay || S.shotClock < 2.5 || S.shotClock > 19) return;
  // Einläufer: der ballferne Außen läuft an den Kreis ein, die Abwehr muss zwei Kreisläufer decken
  const weak = S.players[t * 7 + (b.y < GC ? 4 : 0)];
  const canIn = T.inId < 0 && !(weak.out > 0) && !mine(weak.id) && h.id !== weak.id;
  const canCross = T.want === 'cross' && !mine(h.id) && back && dG > 9.8 && dG < 14 && S.t - h.gotT > 0.12 && h.clamp <= 0 && !T.swap;
  if (canCross) {
    const cands = S.players.filter(q => q.team === t && q.role >= 1 && q.role <= 3 && q.id !== h.id && !(q.out > 0) && !mine(q.id) && Math.abs(q.y - h.y) < 7.5);
    if (cands.length) {
      const m = cands[Math.floor(Math.random() * cands.length)];
      T.play = { kind: 'cross', a: h.id, b: m.id, t0: S.t, passed: false, tp: 0, auto: true, ya: h.y, yb: m.y };
      T.swap = [h.id, m.id]; T.swapT = S.t + 4.2; T.nextPlay = S.t + rnd(4, 7); T.want = 'in'; ev(S, 'play', { team: t, kind: 'cross' });
      return;
    }
  }
  if (canIn && T.want === 'in' && (back || h.role === 5)) { T.inId = weak.id; T.inT = S.t + rnd(5, 6.5); T.nextPlay = S.t + rnd(4, 7); T.want = 'cross'; ev(S, 'play', { team: t, kind: 'in' }); }
}

// ---------------------------------------------------------------- Hilfen

function oppDist(S, p) {
  let m = 99;
  for (const o of S.players) if (o.team !== p.team && !o.gk) { const d = hyp(o.x - p.x, o.y - p.y); if (d < m) m = d; }
  return m;
}
function laneClear(S, a, b, w) {
  // ein Gegner dicht am Passgeber zählt nur, wenn er in Passrichtung steht: der Ball fliegt von ihm weg
  const ux = b.x - a.x, uy = b.y - a.y, d = hyp(ux, uy) || 1;
  for (const o of S.players) if (o.team !== a.team && !o.gk && ((o.x - a.x) * ux + (o.y - a.y) * uy) / d > 0.45 && segDist(a.x, a.y, b.x, b.y, o.x, o.y) < w) return false;
  return true;
}
// Auswechslung: ein Bankspieler übernimmt den Platz eines Feldspielers (Name, Nummer, Stärke, Ausdauer), der andere geht auf die Bank.
export function substitute(S, t, role, bi) {
  const p = S.players[t * 7 + role], q = S.bench[t][bi];
  if (!q || p.out > 0 || (S.ball.state === 'held' && S.ball.holder === p.id && S.phase === 'play')) return false;
  const old = { name: p.name, full: p.full, num: p.num, ovr: p.ovr, fit: p.fit };
  p.name = q.name; p.full = q.full; p.num = q.num; p.ovr = q.ovr; p.fit = q.fit; p.stam = 1; p.tired = false;
  S.bench[t][bi] = old;
  ev(S, 'sub', { team: t, id: p.id, inName: p.name, outName: old.name });
  return true;
}
// Der Computer wechselt bei einem Anwurf den müdesten Feldspieler, wenn auf der Bank ein frischer, etwa gleich starker sitzt (der erste Bankplatz gilt als zweiter Torwart).
function autoSub(S, t) {
  const pro = S.pro[t];
  if ((S.human[t] && pro < 0) || S.t - S.subT[t] < 18) return;
  const val = x => x.ovr * (0.55 + 0.45 * x.fit); let worst = null;
  for (let r = 0; r < 6; r++) { const p = S.players[t * 7 + r]; if (p.id !== pro && !(p.out > 0) && p.fit < 0.88 && (!worst || p.fit < worst.fit)) worst = p; }
  if (!worst) return;
  let bi = -1, bv = val(worst) - 0.5;
  S.bench[t].forEach((q, i) => { if (i > 0 && q.fit > 0.94 && val(q) > bv) { bv = val(q); bi = i; } });
  if (bi >= 0 && substitute(S, t, worst.role, bi)) S.subT[t] = S.t;
}

// Zeitstrafe: der Spieler steht für zwei Spielminuten an der Seitenlinie vor der eigenen Bank, sein Team spielt in Unterzahl.
// Höchstens zwei Spieler eines Teams fehlen gleichzeitig; der Torwart bekommt keine Strafe.
export function benchSpot(p) { const n = p.id % 7; return { x: L / 2 + (p.team === 0 ? -1 : 1) * (3.2 + (n % 3) * 0.95), y: -0.85 }; }
function park(S) { for (const p of S.players) if (p.out > 0) { const bs = benchSpot(p); p.x = bs.x; p.y = bs.y; p.vx = p.vy = 0; p.h = 0; p.face = Math.PI / 2; } }
// Progressive Bestrafung: zuerst die Gelbe Karte (je Spieler eine, je Team höchstens drei), danach zwei Minuten
function punish(S, d) {
  const key = d.team + ':' + d.num;
  if (!S.cards[key] && S.yellows[d.team] < 3) { S.cards[key] = 1; S.yellows[d.team]++; ev(S, 'yellow', { id: d.id, team: d.team, name: d.name, num: d.num }); return; }
  suspend(S, d);
}
// Freiwurf: der Angriff beginnt neu, frühestens an der Neun-Meter-Linie, die Abwehr hält drei Meter Abstand.
// fest = true: der Ballführer wurde drei Sekunden festgemacht. Die Zeit bis zum Zeitspiel läuft weiter und rückt etwas vor.
// Festmachen in zwei Stufen: in der ersten Sekunde kann der Ballführer noch abspielen oder werfen. Danach sitzt der Griff: nur Losreißen
// mit der Finte hilft noch. Nach drei Sekunden pfeift der Schiedsrichter Freiwurf.
export const FEST = 3, GRIP = 1;
const PASSIVE_PASSES = 4;
const gripped = p => p.clamp > 0 && p.clampT >= GRIP;
function freeThrow(S, c, d, fest) {
  const t = c.team, gx = atkGX(t); let x = c.x, y = c.y;
  const ny = clamp(y, GY0, GY1), dx = x - gx, dy = y - ny, dd = hyp(dx, dy) || 1;
  if (dd < 9.25) { x = gx + dx / dd * 9.25; y = ny + dy / dd * 9.25; }
  for (const q of S.players) { q.clamp = 0; q.clampT = 0; q.festBy = -1; q.holdOn = false; q.clinch = 0; }
  if (fest) { S.stats.fest[d.team]++; S.shotClock += 2; ev(S, 'fest', { id: d.id, team: d.team, from: c.id }); }
  restart(S, 'free', t, x, y);
  const tk = S.players[S.ball.holder], ogx = ownGX(1 - t);
  for (const q of S.players) {
    if (q.team === t || q.gk || q.out > 0) continue;
    let rx = q.x - tk.x, ry = q.y - tk.y; const r = hyp(rx, ry);
    if (r >= 3) continue;
    if (r < 0.05) { rx = ogx - tk.x; ry = GC - tk.y; }
    const rl = hyp(rx, ry) || 1; q.x = tk.x + rx / rl * 3; q.y = clamp(tk.y + ry / rl * 3, 0.5, W - 0.5); q.vx = q.vy = 0;
    const cd = cdist(q.x, q.y, ogx); if (cd < 6.3) { const qy = clamp(q.y, GY0, GY1), ex = q.x - ogx, ey = q.y - qy, el = hyp(ex, ey) || 1; q.x = ogx + ex / el * 6.3; q.y = qy + ey / el * 6.3; }
  }
  S.tac[t].play = null; S.tac[t].swap = null;
  S.free = { id: tk.id, until: S.t + 1.7 };
}
export function suspend(S, d) {
  if (d.gk || d.out > 0 || (S.ball.state === 'held' && S.ball.holder === d.id) || S.players.filter(q => q.team === d.team && q.out > 0).length >= 2) return false;
  d.outDur = Math.max(14, S.halfLen * 0.1); d.out = d.outDur; d.pens++;
  d.shot = null; d.jumpT = 0; d.h = 0; d.stun = 0; d.lunge = 0; d.lungeTo = -1; d.blockT = 0; d.swipe = 0; d.clinch = 0; d.holdOn = false;
  const bs = benchSpot(d); d.x = bs.x; d.y = bs.y; d.vx = d.vy = 0; d.face = Math.PI / 2;
  if (S.ctrl[d.team] === d.id && S.pro[d.team] < 0) { const n = nearestField(S, d.team, S.ball.x, S.ball.y, d.id); if (n) S.ctrl[d.team] = n.id; }
  ev(S, 'penalty', { id: d.id, team: d.team, name: d.name, num: d.num });
  return true;
}

function nearestField(S, t, x, y, skip) {
  let best = null, bd = 1e9;
  for (const p of S.players) if (p.team === t && !p.gk && p.id !== skip && !(p.out > 0)) { const d = hyp(p.x - x, p.y - y); if (d < bd) { bd = d; best = p; } }
  return best;
}
// Abwehrspieler für die Steuerung: der nächste, der zwischen Ball und eigenem Tor steht
function bestDefender(S, t, x, y, skip) {
  const gx = ownGX(t), dBall = Math.abs(x - gx);
  let best = null, bs = 1e9;
  for (const p of S.players) if (p.team === t && !p.gk && p.id !== skip && !(p.out > 0)) {
    const s = hyp(p.x - x, p.y - y) + (Math.abs(p.x - gx) > dBall + 1.5 ? 9 : 0);
    if (s < bs) { bs = s; best = p; }
  }
  return best;
}
function moveTo(p, tx, ty, spd, dt, acc) {
  spd *= 1 - (1 - p.fit) * 0.35;
  const dx = tx - p.x, dy = ty - p.y, d = hyp(dx, dy);
  let vx = 0, vy = 0;
  if (d > 0.06) { const s = Math.min(spd, d * 5); vx = dx / d * s; vy = dy / d * s; }
  const k = Math.min(1, dt * (acc || 9));
  p.vx += (vx - p.vx) * k; p.vy += (vy - p.vy) * k;
}

// ---------------------------------------------------------------- Ballaktionen

function giveBall(S, p) {
  const b = S.ball, prev = S.poss;
  b.state = 'held'; b.holder = p.id; b.vx = b.vy = 0; b.lastTeam = p.team; b.shot = null;
  p.clamp = 0; p.clampT = 0; p.festBy = -1;
  p.protect = 0.45; p.gotT = S.t; p.think = rnd(0.18, 0.42); p.charge = 0; p.charging = false; p.drive = rnd(-2.2, 2.2); p.driveY = undefined;
  if (p.gk) p.hold = rnd(0.7, 1.1);
  if (prev !== p.team) {
    S.poss = p.team; S.shotClock = 0; S.warned = false; S.warnPass = 0;
    // Ballgewinn in der eigenen Hälfte: Tempogegenstoß
    if (S.phase === 'play' && fwd(p.team) * (p.x - ownGX(p.team)) < 21) S.tac[p.team].brk = S.t + 5.5;
  }
  const t = p.team, o = 1 - t;
  if (S.human[t] && S.pro[t] < 0) S.ctrl[t] = p.id;
  if (S.human[o] && S.pro[o] < 0) {
    const c = S.players[S.ctrl[o]];
    if (c.lunge <= 0 && (prev !== p.team || hyp(c.x - p.x, c.y - p.y) > 5)) { const n = bestDefender(S, o, p.x, p.y, -1); if (n) S.ctrl[o] = n.id; }
  }
  holdBall(S);
}

function holdBall(S) {
  const b = S.ball, p = S.players[b.holder], dt = S.dt || 0;
  // Prellen: wer frei läuft, prellt durchgehend. Steht ein Gegner nah davor, wird der Ball getragen
  // und nur etwa alle anderthalb Sekunden einmal geprellt. In dem Moment ist er frei und kann herausgespielt werden.
  const can = !p.gk && !p.shot && p.jumpT <= 0 && p.stun <= 0 && S.phase === 'play' && hyp(p.vx, p.vy) > 1.6;
  let drib = false;
  if (can) {
    if (oppDist(S, p) > 2.6) { drib = true; p.carryT = 0; }
    else { p.carryT += dt; if (p.carryT > 1.05) drib = true; if (p.carryT > 1.05 + Math.PI / 6.4) p.carryT = 0; }
  } else p.carryT = 0;
  if (drib && !p.drib) p.dph = 0;
  p.drib = drib; p.open = false;
  if (drib) {
    p.dph += dt * 6.4;
    const a = p.face + 0.5;
    b.x = p.x + Math.cos(a) * 0.55; b.y = p.y + Math.sin(a) * 0.55; b.h = 0.13 + 0.9 * Math.pow(Math.abs(Math.cos(p.dph)), 0.8);
    p.open = b.h < 0.8;
    const n = Math.floor(p.dph / Math.PI + 0.5); if (n !== p.dribN) { p.dribN = n; ev(S, 'bounce'); }
    return;
  }
  const hip = p.shot && p.shot.kind === 'hip', sw = p.shot && p.shot.kind === 'stand' && !S.seven ? p.shot.side || 0 : 0;
  const a = p.face + (sw ? sw * 1.25 : hip ? 1.35 : 1.1), r = sw ? 0.62 : hip ? 0.5 : p.shot ? 0.25 : 0.38;
  b.x = p.x + Math.cos(a) * r; b.y = p.y + Math.sin(a) * r;
  b.h = (sw ? 1.45 : hip ? 0.95 : p.shot ? 1.3 + Math.min(1, p.shot.w / 0.2) * 0.8 : p.gk ? 1.25 : 1.05) + p.h;
}

function looseBall(S, x, y, vx, vy, lastTeam) {
  const b = S.ball; b.state = 'loose'; b.holder = -1; b.x = x; b.y = y; b.vx = vx; b.vy = vy; b.looseT = 0; b.lastTeam = lastTeam; b.shot = null; b.sw = [false, false]; b.lockT = 0;
}

function doPass(S, p, m) {
  if (!m) return;
  const b = S.ball, dist = hyp(m.x - p.x, m.y - p.y), spd = clamp(14 + dist * 0.5, 15, 23), tl = dist / spd;
  // Pass in den Lauf: steht der Empfänger frei und deutlich weiter vorn, geht der Ball ein Stück vor ihn, Richtung Tor
  const f = fwd(p.team), run = !m.gk && f * (m.x - p.x) > 6 && oppDist(S, m) > 2.5 && cdist(m.x, m.y, atkGX(p.team)) > 9 ? Math.min(4, dist * 0.2) : 0;
  const tx = clamp(m.x + m.vx * tl * 0.85 + f * run, 0.3, L - 0.3), ty = clamp(m.y + m.vy * tl * 0.85, 0.3, W - 0.3);
  const d = hyp(tx - p.x, ty - p.y) || 1;
  b.state = 'pass'; b.from = p.id; b.target = m.id; b.holder = -1; b.x = p.x; b.y = p.y;
  b.vx = (tx - p.x) / d * spd; b.vy = (ty - p.y) / d * spd; b.tx = tx; b.ty = ty; b.t = 0; b.dur = d / spd; b.tested = {}; b.lastTeam = p.team; b.dist = d;
  p.armT = 0.3; p.thr = 'pass'; p.charge = 0; p.charging = false; p.face = Math.atan2(ty - p.y, tx - p.x);
  m.lastFrom = p.id;
  S.stats.passes[p.team]++;
  if (S.human[p.team] && !m.gk && S.pro[p.team] < 0) S.ctrl[p.team] = m.id;
  p.clamp = 0; p.clampT = 0; p.festBy = -1;
  if (S.warned) S.warnPass++;
  ev(S, 'pass', { run: run > 0, team: p.team, id: p.id, to: m.id, left: S.warned ? Math.max(0, PASSIVE_PASSES - S.warnPass) : -1 });
}

// steht ein Abwehrspieler dicht in der Wurfbahn?
function blockerAhead(S, p) {
  const gx = atkGX(p.team), ux = gx - p.x, uy = GC - p.y, d = hyp(ux, uy) || 1;
  for (const o of S.players) {
    if (o.team === p.team || o.gk || o.stun > 0) continue;
    const rx = o.x - p.x, ry = o.y - p.y, along = (rx * ux + ry * uy) / d, perp = Math.abs(rx * uy - ry * ux) / d;
    if (along > 0.3 && along < 3 && perp < 0.9) return true;
  }
  return false;
}

// Wurfarten: jump = Sprungwurf über den Block, dive = Sprungwurf in den Kreis mit Landung (Fallwurf),
// stand = Schlagwurf vom Boden seitlich am Block vorbei, hip = Hüftwurf unter den Armen durch.
// Mensch: Die Taste startet eine kurze Ausholphase ('pre'). Loslassen in dieser Zeit = Schlagwurf (nach einer Finte Hüftwurf),
// weiter halten = Absprung zum Sprungwurf, dann am höchsten Punkt loslassen.
const PRE = 0.15;
// Abwehrspieler in der Wurfbahn: Vorzeichen sagt, auf welcher Seite der Bahn er steht (+1 = links in Wurfrichtung)
function laneSide(S, p) {
  const gx = atkGX(p.team), ux = gx - p.x, uy = GC - p.y, d = hyp(ux, uy) || 1; let best = 9, side = 0;
  for (const o of S.players) {
    if (o.team === p.team || o.gk || o.stun > 0) continue;
    const rx = o.x - p.x, ry = o.y - p.y, along = (rx * ux + ry * uy) / d, cr = (ux * ry - uy * rx) / d;
    if (along > 0.3 && along < 3.6 && Math.abs(cr) < 1.1 && along < best) { best = along; side = cr >= 0 ? 1 : -1; }
  }
  return side;
}
function airShot(S, p) {
  const gx = atkGX(p.team), dG = cdist(p.x, p.y, gx), speed = hyp(p.vx, p.vy), sh = p.shot, kind = dG < 7.9 ? 'dive' : 'jump';
  sh.kind = kind; sh.el = 0;
  let dx = gx - p.x, dy = GC - p.y; const d = hyp(dx, dy) || 1; dx /= d; dy /= d;
  let ux = dx, uy = dy;
  if (speed > 1.8) { ux = dx * 0.55 + p.vx / speed * 0.45; uy = dy * 0.55 + p.vy / speed * 0.45; const n = hyp(ux, uy) || 1; ux /= n; uy /= n; }
  const wing = Math.abs(p.y - GC) > 5 && Math.abs(gx - p.x) < 5.6;
  if (wing) { const wx = gx - fwd(p.team) * 3.2 - p.x, wy = GC + Math.sign(p.y - GC) * 1.2 - p.y, wn = hyp(wx, wy) || 1; ux = wx / wn; uy = wy / wn; }
  const js = wing ? 4.8 : kind === 'dive' ? 4.5 : !sh.human && dG > 8.9 ? CPUJ : speed > 1.8 ? 3.9 : 2.2;
  p.jumpDur = kind === 'dive' ? 0.7 : 0.62; p.jumpT = p.jumpDur; p.jvx = ux * js; p.jvy = uy * js;
  ev(S, 'windup', { id: p.id, kind });
}
// Wurf vom Boden. my = Stick quer zum Tor: bestimmt die Seite am Block vorbei und die Ecke.
function groundShot(S, p, my, kind) {
  const sh = p.shot, gx = atkGX(p.team), ux = gx - p.x, uy = GC - p.y;
  sh.kind = kind; sh.auto = true; sh.el = 0; sh.rel = kind === 'hip' ? 0.15 : 0.2;
  // Seite: links in Wurfrichtung ist (-uy, ux). Mit Stick dorthin, sonst weg vom Abwehrspieler in der Bahn.
  const lat = my * Math.sign(ux || 1), ls = laneSide(S, p);
  sh.side = Math.abs(lat) > 0.3 ? Math.sign(lat) : ls ? -ls : Math.random() < 0.5 ? -1 : 1;
  p.vx *= 0.4; p.vy *= 0.4;
  ev(S, 'windup', { id: p.id, kind });
}
function startShot(S, p, ty, q, humanCtl) {
  if (p.shot) return;
  const gx = atkGX(p.team), dG = cdist(p.x, p.y, gx), speed = hyp(p.vx, p.vy);
  p.charge = 0; p.charging = false; p.drib = false; p.feint = 0;
  if (S.seven) {
    // el = Zeit seit Ausholen, perfekt bei 0,31 s
    p.shot = { el: 0, w: 0, rel: rnd(0.24, 0.36), ty, q, human: !!humanCtl, kind: 'stand', side: 0 };
    p.vx *= 0.35; p.vy *= 0.35; ev(S, 'windup', { id: p.id, kind: 'stand' }); return;
  }
  if (humanCtl) { p.shot = { el: 0, w: 0, rel: 9, ty, q, human: true, kind: 'pre', side: 0 }; return; }
  p.shot = { el: 0, w: 0, rel: rnd(0.24, 0.36), ty, q, human: false, kind: 'pre', side: 0 };
  const blk = blockerAhead(S, p), r = Math.random();
  if (S.t - p.feintT < 0.75) groundShot(S, p, 0, 'hip');
  else if (blk && r < 0.36) groundShot(S, p, 0, 'stand');
  else if (blk && r < 0.56) groundShot(S, p, 0, 'hip');
  else if (speed > 1.8 || dG < 9.6) airShot(S, p);
  else { groundShot(S, p, 0, 'stand'); p.shot.rel = rnd(0.22, 0.3); }
  p.shot.auto = false;
  if (p.shot.kind === 'hip') p.shot.rel = rnd(0.18, 0.26); else if (p.shot.kind === 'stand' && blk) p.shot.rel = rnd(0.2, 0.26);
}

function releaseShot(S, p) {
  const sh = p.shot; p.shot = null; p.armT = 0.4; p.thr = sh.kind === 'pre' ? 'stand' : sh.kind; p.thrSide = sh.kind === 'stand' && !S.seven ? sh.side || 0 : 0;
  const b = S.ball;
  if (b.state !== 'held' || b.holder !== p.id) return;
  const t = p.team, o = 1 - t, gx = atkGX(t), tp = S.tp[t];
  if (sh.kind === 'pre') sh.kind = 'stand';
  const dG = cdist(p.x, p.y, gx), press = oppDist(S, p), hip = sh.kind === 'hip', stand = sh.kind === 'stand', air = p.jumpT > 0;
  const side = stand && !S.seven ? sh.side || 0 : 0;
  const q = sh.q == null ? 0.6 : sh.q;
  // Streuung: Der Sprungwurf ist aus der Distanz genauer, der Schlagwurf verliert hinter 8,5 m; in der Luft stört der Gegner weniger
  const sigma = tp.err * (sh.human ? 0.4 + 1.3 * (1 - q) : 1) * (1 - (p.ovr - 82) * 0.012) * (1 + (1 - p.fit) * 0.7) * (S.seven ? 1 : dG < 8.2 ? NEARSIG : FARM) + Math.max(0, dG - 8) * (S.seven ? 0.035 : FARSIG) + (press < 1.3 ? (air ? 0.07 : 0.12) * (dG < 8.2 ? NEARP : 1) : 0) + (hip ? 0.05 : 0) + (side ? 0.02 + Math.max(0, dG - 8.5) * 0.03 : 0);
  const gripped = p.clamp > 0 && !S.seven;
  const ty = sh.ty + gauss() * (sigma + (gripped ? 0.16 : 0));
  // der Schlagwurf verlässt die Hand seitlich neben dem Körper: so geht der Ball am Block vorbei
  let sx = p.x, sy = p.y;
  if (side) { const ax = gx - p.x, ay = GC - p.y, ad = hyp(ax, ay) || 1; sx += -ay / ad * side * 0.62; sy += ax / ad * side * 0.62; }
  const dx = gx - sx, dy = ty - sy, d = hyp(dx, dy) || 1, ux = dx / d, uy = dy / d;
  const speed = (hip ? 19 + 6 * q : stand ? 20 + 7 * q : 21 + 8 * q + (air ? 1.5 : 0) + (dG > 9 ? 0.8 : 0)) * (gripped ? 0.86 : 1);
  S.stats.shots[t]++;
  p.face = Math.atan2(uy, ux);
  // Block durch Abwehrspieler in der Wurfbahn. Der Hüftwurf geht meist unter den Armen durch.
  let screened = false, faced = 0;
  for (const q of S.players) {
    if (q.team !== o || q.gk || q.stun > 0) continue;
    const rx = q.x - sx, ry = q.y - sy, along = rx * ux + ry * uy, perp = Math.abs(rx * uy - ry * ux);
    if (along > 0.4 && along < 3.4 && perp < 1.5) screened = true;
    if (along > 0.4 && along < 3.4 && Math.abs((q.x - p.x) * uy - (q.y - p.y) * ux) < 0.85) faced = q.blockT > 0 ? 2 : Math.max(faced, 1);
    if (along > 0.4 && along < 3.4 && perp < 0.85) {
      const up = q.blockT > 0;
      // Springt der Block mit, hilft beim Sprungwurf nur der richtige Moment: am höchsten Punkt geht der Ball drüber.
      // Der Schlagwurf geht seitlich vorbei: gegen hochgerissene Arme fast immer, gegen einen stehenden Abwehrspieler hängt es an der Seite.
      const base = hip ? (up ? 0.19 : 0.075) : stand ? (up ? 0.22 : 0.34) : air ? (up ? lerp(0.85, 0.2, clamp((sh.q == null ? 0.55 : sh.q), 0, 1)) : 0.16) : (up ? 0.75 : 0.3);
      const pb = base * (1 - perp / 0.85) * (dG > 8.6 && air ? FARBLK : 1);
      if (Math.random() < pb) {
        S.stats.blocks[o]++;
        looseBall(S, q.x - ux * 0.4, q.y - uy * 0.4, -ux * rnd(3, 7) + rnd(-3, 3), -uy * rnd(3, 7) + rnd(-3, 3), o);
        q.armT = 0.3; ev(S, 'block', { id: q.id });
        return;
      }
    }
  }
  b.state = 'shot'; b.holder = -1; b.x = sx + ux * 0.4; b.y = sy + uy * 0.4; b.vx = ux * speed; b.vy = uy * speed; b.t = 0; b.lastTeam = t;
  b.h0 = (hip ? 0.95 : side ? 1.5 : 2.05) + p.h; b.hT = hip ? rnd(0.15, 0.9) : side ? rnd(0.2, 1.45) : rnd(0.25, 1.75); b.dist = d; b.h = b.h0;
  // am Block vorbei geworfen sieht der Torwart den Ball spät
  if (faced) ev(S, 'beat', { id: p.id, team: t, kind: sh.kind, up: faced === 2, human: sh.human });
  b.shot = { team: t, shooter: p.id, react: S.tp[o].gkReact * rnd(0.85, 1.25) * (hip ? 1.2 : side && screened ? 1.3 : 1) * (Math.abs(sy - GC) > 5 && Math.abs(gx - sx) < 5.6 ? WINGR : dG > 8.6 && !screened ? FARREACT : 1), perr: gauss() * 0.16, sx, sy, ux, uy, saved: false, speed, q, kind: sh.kind, human: sh.human };
  ev(S, 'shot', { id: p.id, power: q, kind: sh.kind, team: t, perfect: sh.human && q > 0.8 });
}

// Herausspielen des Balls. Entscheidend ist der Moment: Beim Prellen ist der Ball frei (c.open), dann klappt es fast sicher.
// Wird der Ball getragen, ist er gesichert. Ein Foul gibt es nicht, ein Fehlgriff kostet nur Zeit.
function tryTackle(S, d, c, run, auto) {
  d.armT = 0.25; d.swipe = 0.3;
  const humanCtrl = S.human[d.team] && S.ctrl[d.team] === d.id;
  d.cool = humanCtrl ? (auto ? 1.2 : 0.8) : 1.0; d.lunge = 0; d.lungeTo = -1;
  // von vorn (zwischen Ballführer und eigenem Tor) klappt es besser als von hinten
  const gx = ownGX(d.team), front = hyp(d.x - gx, d.y - GC) < hyp(c.x - gx, c.y - GC);
  let ch;
  if (humanCtrl) ch = (c.open ? (front ? S.tp[c.team].secure : 0.42) : c.drib ? (front ? 0.3 : 0.15) : (front ? 0.12 : 0.06)) * (run ? 0.8 : 1) * (auto ? 0.5 : 1);
  else ch = S.tp[d.team].tackle * (c.open ? 1.6 : c.drib ? 1 : 0.6);
  if (Math.random() < ch) {
    const clean = c.open; c.stun = 0.6; c.charge = 0; c.charging = false; c.drib = false; c.open = false; c.clamp = 0;
    S.stats.steals[d.team]++;
    // Der Ball wird mit der offenen Hand herausgespielt: er springt seitlich nach vorn weg und ist frei. Der Ballführer selbst kommt einen Moment nicht heran.
    const b = S.ball, ux = c.x - d.x, uy = c.y - d.y, ul = hyp(ux, uy) || 1, sd = ((b.x - c.x) * -uy + (b.y - c.y) * ux) >= 0 ? 1 : -1, f = fwd(d.team);
    let kx = -uy / ul * sd * 0.75 + f * 0.65, ky = ux / ul * sd * 0.75; const kl = hyp(kx, ky) || 1, sp = rnd(4.6, 5.8);
    if ((b.y < 2.2 && ky < 0) || (b.y > W - 2.2 && ky > 0)) ky = -ky;
    looseBall(S, b.x, b.y, kx / kl * sp, ky / kl * sp, d.team); b.lockT = 0.5; b.lockTeam = c.team;
    ev(S, 'steal', { id: d.id, team: d.team, clean, knock: true, from: c.id });
  } else if (!front && (humanCtrl ? run : true) && cdist(c.x, c.y, gx) < 9.5 && !blockerAhead(S, c) && Math.random() < (humanCtrl ? 0.6 : 0.3)) {
    // Foul: von hinten in einen frei durchgebrochenen Spieler. Das gibt Siebenmeter. Sauberes Herausspielen von vorn bleibt immer straffrei.
    ev(S, 'foul', { id: d.id, team: d.team });
    sevenMeter(S, c.team, c);
    punish(S, d);
  } else if (!front && (humanCtrl ? run : true) && Math.random() < (humanCtrl ? 0.4 : 0.16)) {
    // Foul von hinten ohne klare Torchance: Freiwurf
    ev(S, 'foul', { id: d.id, team: d.team, free: true });
    d.stun = 0.4; freeThrow(S, c, d, false);
  } else {
    // kein Ballgewinn: von vorn wird der Ballführer wenigstens gebremst
    if (front && Math.random() < (run ? 0.25 : 0.35)) { if (!(S.human[c.team] && S.ctrl[c.team] === c.id)) c.bump = 0.3; d.stun = 0.22; d.push = 0.32; ev(S, 'bump', { id: d.id, team: d.team }); }
    else { d.stun = humanCtrl ? (run ? 0.55 : 0.35) : 0.38; ev(S, 'tackleFail', { id: d.id, team: d.team, early: humanCtrl && !c.open }); }
  }
}

// Siebenmeter: Werfer an die Linie, alle anderen Feldspieler hinter die Neun-Meter-Linie, nur Werfer und Torwart handeln
function sevenMeter(S, team, sh) {
  const gx = atkGX(team), f = fwd(team);
  let k = 0;
  for (const p of S.players) {
    p.shot = null; p.jumpT = 0; p.h = 0; p.stun = 0; p.feint = 0; p.lunge = 0; p.vx = p.vy = 0; p.prone = 0; p.bump = 0;
    if (p.gk) { p.x = ownGX(p.team) + fwd(p.team) * (p.team === team ? 1.2 : 1.6); p.y = GC; }
    else if (p === sh) { p.x = gx - f * 7.15; p.y = GC; p.face = f > 0 ? 0 : Math.PI; }
    else { p.x = gx - f * (10.2 + (k % 2) * 1.1); p.y = 3 + (k++) * 1.3; }
  }
  park(S); giveBall(S, sh); sh.protect = 9;
  S.seven = { team, id: sh.id, t: 0 }; S.phase = 'dead'; S.phaseT = 1.4; S.shotClock = 0;
  ev(S, 'seven', { team, name: sh.name });
}

function feint(S, p, mx, my) {
  const t = p.team, gx = atkGX(t);
  let fx = gx - p.x, fy = GC - p.y; const d = hyp(fx, fy) || 1; fx /= d; fy /= d;
  const lx = -fy, ly = fx;
  let side = Math.sign(mx * lx + my * ly); if (!side) side = Math.random() < 0.5 ? -1 : 1;
  // Finte in zwei Teilen: erst ein kurzer Täuschschritt zur falschen Seite, dann der Antritt zur richtigen.
  // Steht der Gegner direkt davor, wird daraus ein Überzieher: der Ball geht mit gestrecktem Arm über den Abwehrspieler hinweg.
  let near = 9;
  for (const o of S.players) { if (o.team === t || o.gk) continue; const rx = o.x - p.x, ry = o.y - p.y; if (rx * fx + ry * fy > 0) near = Math.min(near, hyp(rx, ry)); }
  const humanAtk0 = S.human[t] && S.ctrl[t] === p.id;
  if (p.clamp > 0 && p.clampT > 0.15) {
    // festgemacht: losreißen klappt am ehesten sofort, je länger der Griff sitzt, desto seltener
    const hold = p.festBy >= 0 ? S.players[p.festBy] : null;
    if (Math.random() > (humanAtk0 ? clamp(0.72 - p.clampT * 0.17, 0.18, 0.72) : clamp(0.42 - p.clampT * 0.12, 0.08, 0.42))) { p.cool = 0.75; ev(S, 'festHold', { id: p.id, team: t }); return; }
    if (hold) { hold.stun = 0.6; hold.clinch = 0; hold.holdOn = false; hold.cool = 1.2; }
    ev(S, 'festFree', { id: p.id, team: t });
  }
  p.fkind = near < 1.75 ? 'over' : 'step';
  p.feintT = S.t; p.feint = 0.38; p.fvx = (lx * side * 0.85 + fx * 0.55) * 8.8; p.fvy = (ly * side * 0.85 + fy * 0.55) * 8.8;
  p.fkx = (-lx * side * 0.95 + fx * 0.2) * 2.6; p.fky = (-ly * side * 0.95 + fy * 0.2) * 2.6; p.cool = 0.9; p.fside = side;
  p.protect = Math.max(p.protect, 0.42); p.burst = 1.1; p.clamp = 0; p.clampT = 0; p.festBy = -1;
  const humanAtk = S.human[t] && S.ctrl[t] === p.id;
  for (const o of S.players) {
    if (o.team === t || o.gk || o.stun > 0) continue;
    const rx = o.x - p.x, ry = o.y - p.y;
    if (hyp(rx, ry) > 2.8 || rx * fx + ry * fy < 0) continue;
    let fooled;
    if (S.human[o.team] && S.ctrl[o.team] === o.id) { const mv = o.vx * lx + o.vy * ly; fooled = !(Math.sign(mv) === side && Math.abs(mv) > 1.5); }
    else fooled = Math.random() < (humanAtk ? 0.86 - S.tp[o.team].tackle * 1.2 : 0.5);
    // der Getäuschte macht den Schritt zur falschen Seite mit und braucht einen Moment, bis er wieder steht
    if (fooled) { o.stun = humanAtk ? 0.8 : 0.55; o.vx = -lx * side * 4.2; o.vy = -ly * side * 4.2; o.clinch = 0; ev(S, 'fooled', { id: o.id, by: p.id, team: t, kind: p.fkind }); }
  }
  ev(S, 'feint', { id: p.id, team: t, kind: p.fkind });
}

function restart(S, kind, team, x, y) {
  const b = S.ball; S.seven = null;
  for (const p of S.players) { p.shot = null; p.charge = 0; p.charging = false; }
  if (kind === 'gk') {
    const g = S.players[gkId(team)];
    g.x = ownGX(team) + fwd(team) * 1.4; g.y = GC; g.vx = g.vy = 0;
    giveBall(S, g); g.hold = 1.0;
    S.phase = 'dead'; S.phaseT = 0.7; S.tac[team].brk = S.t + 6;
  } else {
    const p = nearestField(S, team, x, y, -1);
    p.x = clamp(x, 0.6, L - 0.6); p.y = clamp(y, 0.35, W - 0.35); p.vx = p.vy = 0;
    giveBall(S, p); p.protect = 1.2;
    S.phase = 'dead'; S.phaseT = 0.9;
  }
  ev(S, 'restart', { kind, team });
}

function goal(S, team) {
  const b = S.ball, sh = b.shot;
  S.score[team]++;
  let sc = sh && sh.team === team ? S.players[sh.shooter] : null;
  const minute = Math.min(60, Math.floor(((S.half - 1) + S.clock / S.halfLen) * 30) + 1);
  if (sc) { S.scorers.push({ team, name: sc.name, num: sc.num, minute }); S.lastScorer = { team, name: sc.name, num: sc.num, id: sc.id }; }
  else S.lastScorer = { team, name: 'Eigentor', num: '' };
  b.state = 'dead'; b.vx *= 0.25; b.vy *= 0.25; b.shot = null;
  S.phase = 'goal'; S.phaseT = 2.8; S.goalTeam = team;
  ev(S, 'goal', { team, name: S.lastScorer.name, num: S.lastScorer.num, id: sc ? sc.id : -1, assist: sc && sc.lastFrom >= 0 && S.players[sc.lastFrom].team === team && S.t - sc.gotT < 7 ? sc.lastFrom : -1 });
}

// ---------------------------------------------------------------- Mensch

function selectPassTarget(S, p, mx, my) {
  const m = hyp(mx, my), f = fwd(p.team);
  let best = -1, bs = 1e9;
  for (const q of S.players) {
    if (q.team !== p.team || q.gk || q === p || q.out > 0) continue;
    const dx = q.x - p.x, dy = q.y - p.y, d = hyp(dx, dy);
    if (d < 1.5) continue;
    let s;
    if (m > 0.35) { const ang = Math.acos(clamp((dx * mx + dy * my) / (d * m), -1, 1)); s = ang + d * 0.012 + (ang > 1.3 ? 5 : 0); }
    else s = d * 0.08 - (f * dx > 0 ? 0.3 : 0) + (oppDist(S, q) < 1.2 ? 0.6 : 0);
    if (s < bs) { bs = s; best = q.id; }
  }
  return best;
}

function human(S, t, I, dt) {
  const prev = S.prevIn[t], B = S.buf[t], A = I.a && !prev.a, Bdn = I.b && !prev.b, Bup = !I.b && prev.b, Cdn = I.c && !prev.c;
  const b = S.ball, holder = b.state === 'held' ? S.players[b.holder] : null;
  const pro = S.pro[t];
  if (pro >= 0) {
    // Karriere: es bleibt immer bei dem einen Spieler. Sitzt er eine Zeitstrafe ab, schaut er zu.
    S.ctrl[t] = pro;
    if (S.players[pro].out > 0) { prev.a = I.a; prev.b = I.b; prev.c = I.c; return; }
    // Pass-Taste ohne Ball im eigenen Angriff: Ball fordern
    if (A && holder && holder.team === t && holder.id !== pro) { S.call[t] = S.t; ev(S, 'call', { id: pro, team: t }); }
  } else {
  if (S.players[S.ctrl[t]].out > 0) { const n = nearestField(S, t, b.x, b.y, -1); if (n) S.ctrl[t] = n.id; }
  if (holder && holder.team === t && S.ctrl[t] !== holder.id) S.ctrl[t] = holder.id;
  // freier Ball: einmal von selbst auf den nächsten Spieler wechseln, danach mit der Wechsel-Taste
  if (b.state === 'loose' && (A || !b.sw[t])) { b.sw[t] = true; const n = nearestField(S, t, b.x, b.y, -1); if (n) S.ctrl[t] = n.id; }
  }
  // Tastendruck kurz merken: wer Pass oder Wurf drückt, während der Ball noch zu ihm fliegt, spielt direkt weiter
  const ours = holder ? holder.team === t : b.state === 'pass' && S.players[b.from].team === t;
  if (ours) { if (A) B.a = S.t; if (Bdn) B.b = S.t; if (Cdn) B.c = S.t; }
  const p = S.players[S.ctrl[t]];
  const m = Math.min(1, hyp(I.mx, I.my));
  const free = !(p.stun > 0 || p.jumpT > 0 || p.shot || p.feint > 0);
  const oppHas = !!holder && holder.team !== t;
  if (p.stam < 0.04) p.tired = true; else if (p.stam > 0.3) p.tired = false;
  p.sprint = free && !!I.s && m > 0.6 && !p.tired && !p.gk;
  S.idle[t] = m > 0.12 ? 0 : S.idle[t] + dt;
  S.aHold[t] = I.a ? S.aHold[t] + dt : 0;
  if (S.aHold[t] > 0.3 && oppHas && !holder.gk) { if (S.dbl[t] <= 0) ev(S, 'double', { team: t }); S.dbl[t] = 2.2; }
  if (free) {
    const lt = p.lunge > 0 && p.lungeTo >= 0 ? S.players[p.lungeTo] : null;
    if (lt && holder === lt) {
      // Zugriff aus der Distanz: ein schneller Schritt zum Ballführer, bei Kontakt folgt der Zugriff von selbst
      const dx = lt.x - p.x, dy = lt.y - p.y, d = hyp(dx, dy) || 1;
      p.vx = dx / d * 9.4; p.vy = dy / d * 9.4;
      // am Mann angekommen: ist der Ball gerade frei, wird er herausgeschlagen. Sonst packt der Spieler von vorn zu (Festmachen), nur von hinten greift er sofort nach dem Ball.
      if (d < 1.55 && lt.protect <= 0 && !lt.shot) { if (lt.open || !(hyp(p.x - ownGX(t), p.y - GC) < hyp(lt.x - ownGX(t), lt.y - GC))) tryTackle(S, p, lt, true); else { p.lunge = 0; p.lungeTo = -1; } }
    } else if (I.b && oppHas && !holder.gk && !holder.shot && p.lunge <= 0 && hyp(holder.x - p.x, holder.y - p.y) < 6) {
      // Zugriff gehalten: der Spieler deckt den Ballführer von selbst, immer zwischen Ball und Tor. Der Stick lenkt mit.
      const gx = ownGX(t), dx = gx - holder.x, dy = GC - holder.y, d = hyp(dx, dy) || 1;
      moveTo(p, holder.x + dx / d * 1.15 + holder.vx * 0.12 + I.mx * 0.8, holder.y + dy / d * 1.15 + holder.vy * 0.12 + I.my * 0.8, 6.3 * S.tp[t].spd, dt, 16);
      // Zumachen: steht der Abwehrspieler dabei eng und torseitig am Mann, nimmt er ihn mit dem Körper auf. Der Ballführer kommt kaum noch voran.
      const dc = hyp(holder.x - p.x, holder.y - p.y), front = hyp(p.x - gx, p.y - GC) < hyp(holder.x - gx, holder.y - GC);
      if (dc < 1.4 && front && holder.jumpT <= 0 && holder.feint <= 0 && holder.protect <= 0 && S.phase === 'play') {
        if (holder.clamp <= 0) ev(S, 'clamp', { id: p.id, team: t });
        holder.clamp = 0.22; p.clinch = 0.22; holder.festBy = p.id;
      }
    } else if (b.state === 'pass' && b.target === p.id && m < 0.25) {
      // Pass unterwegs und Stick losgelassen: der Empfänger läuft dem Ball entgegen
      moveTo(p, b.tx, b.ty, 6.2 * S.tp[t].spd, dt, 14);
    } else if (oppHas && !holder.gk && S.idle[t] > 0.45 && hyp(defendSlot(S, p).x - p.x, defendSlot(S, p).y - p.y) > 1.8) {
      // Stick losgelassen: der Spieler rückt von selbst zurück in den Abwehrverbund
      const sl = defendSlot(S, p); moveTo(p, sl.x, sl.y, 4.8, dt);
    } else {
      let spd = (p.gk ? 3.4 : holder === p ? 5.5 : 6.3) * S.tp[t].spd * (p.sprint ? 1.22 : 1);
      if (holder === p) spd *= (p.burst > 0 ? 1.2 : 1) * (p.clamp > 0 ? lerp(0.55, 0.16, clamp(p.clampT / 1.4, 0, 1)) : 1);
      spd *= 1 - (1 - p.fit) * 0.35;
      if (p.lunge > 0) spd *= 1.5;
      const tx = I.mx * spd, ty = I.my * spd;
      // Anlaufen zügig, Abstoppen und Umdrehen noch zügiger
      const k = Math.min(1, dt * (m < 0.1 || p.vx * tx + p.vy * ty < 0 ? 22 : 15));
      p.vx += (tx - p.vx) * k; p.vy += (ty - p.vy) * k;
    }
  }
  p.stam = clamp(p.stam + (p.sprint ? -0.2 : 0.22) * dt, 0, 1);
  p.passT = -1;
  if (holder === p) {
    p.passT = selectPassTarget(S, p, I.mx, I.my);
    if (p.shot && p.shot.human && !p.shot.auto) {
      const aim = () => { if (Math.abs(I.my) > 0.35) p.shot.ty = GC + Math.sign(I.my) * lerp(0.75, 1.3, (Math.abs(I.my) - 0.35) / 0.65); else p.shot.ty = GC + (p.shot.side ? p.shot.side * Math.sign(atkGX(t) - p.x) : Math.random() < 0.5 ? -1 : 1) * rnd(0.7, 1.2); };
      if (p.shot.kind === 'pre') {
        // angetippt: Wurf vom Boden. Nach einer Finte als Hüftwurf, sonst als Schlagwurf seitlich am Block vorbei.
        if (Bup || !I.b) { const kind = S.t - p.feintT < 0.9 ? 'hip' : 'stand'; groundShot(S, p, I.my, kind); p.shot.q = 0.7; aim(); ev(S, 'timing', { q: 0.7, team: t, kind, quick: true }); }
        else if (p.shot.el >= PRE) airShot(S, p);
      } else if (Bup || !I.b || p.shot.el >= 0.5) {
        const el = p.shot.el, quick = S.seven && el < 0.15;
        const q = quick ? 0.62 : clamp(1 - Math.abs(el - 0.31) / 0.2, 0.12, 1);
        p.shot.q = q; aim();
        ev(S, 'timing', { q, early: el < 0.31, team: t, kind: p.shot.kind, quick });
        releaseShot(S, p);
      }
    } else if (!p.shot && p.feint <= 0) {
      if (gripped(p) && (S.t - B.a < 0.3 || (I.b && S.t - B.b < 0.4))) { B.a = -9; B.b = -9; if (S.t - (p.gripHint || -9) > 1) { p.gripHint = S.t; ev(S, 'festHold', { id: p.id, team: t, hint: true }); } }
      else if (!S.seven && S.t - B.a < 0.3) { B.a = -9; doPass(S, p, S.players[p.passT]); }
      else if (!p.gk && I.b && S.t - B.b < 0.4) { B.b = -9; startShot(S, p, GC, 0.5, true); }
      else if (!p.gk && !S.seven && S.t - B.c < 0.25 && p.cool <= 0 && p.stun <= 0) { B.c = -9; feint(S, p, I.mx, I.my); }
    }
  } else {
    // läuft der gesteuerte Spieler dem Angriff nur hinterher, übernimmt automatisch ein Abwehrspieler vor dem Ball
    if (pro < 0 && oppHas && !holder.gk && p.lunge <= 0 && Math.abs(p.x - ownGX(t)) > Math.abs(holder.x - ownGX(t)) + 4) { const n = bestDefender(S, t, holder.x, holder.y, -1); if (n) S.ctrl[t] = n.id; }
    if (oppHas || b.state === 'shot' || (b.state === 'pass' && S.players[b.from].team !== t)) {
      if (A && pro < 0) {
        const tx = holder ? holder.x : b.x, ty = holder ? holder.y : b.y;
        let n = bestDefender(S, t, tx, ty, -1);
        if (n && n.id === p.id) n = bestDefender(S, t, tx, ty, p.id);
        if (n) { S.ctrl[t] = n.id; p.lunge = 0; }
      }
      if (Cdn && free && p.cool <= 0) { p.blockT = 0.6; p.cool = 0.7; ev(S, 'jumpblock', { id: p.id }); }
      else if ((Bdn || I.b) && free && p.cool <= 0 && holder && !holder.gk) {
        const d = hyp(holder.x - p.x, holder.y - p.y), ok = d < 1.7 && holder.protect <= 0 && !holder.shot;
        // Ball ist frei: herausschlagen. Genau getippt ist sicherer als nur gehalten. Wer den Gegner gerade festmacht, hält weiter und greift nur auf Tippen zu.
        if (ok && holder.open && (Bdn || !(holder.clamp > 0 && holder.festBy === p.id))) tryTackle(S, p, holder, false, !Bdn);
        else if (Bdn && ok && !(holder.clamp > 0 && holder.festBy === p.id) && !(hyp(p.x - ownGX(t), p.y - GC) < hyp(holder.x - ownGX(t), holder.y - GC))) { p.cool = 0.45; ev(S, 'tackleFail', { id: p.id, team: t, early: true }); }
        else if (Bdn && d < 4.5) { p.lunge = 0.34; p.lungeTo = holder.id; p.cool = 0.55; holder.react = true; ev(S, 'lunge', { id: p.id }); }
        else if (Bdn) { p.lunge = 0.22; p.lungeTo = -1; p.cool = 0.4; }
      }
    }
  }
  prev.a = I.a; prev.b = I.b; prev.c = I.c;
}

// ---------------------------------------------------------------- KI

// Wie gut ist die Wurfposition an sich (Winkel und Entfernung, ohne Gegner)?
function spotQ(x, y, gx) {
  const dx = Math.abs(gx - x), dG = cdist(x, y, gx), ang = Math.abs(Math.atan2(GY1 - y, dx) - Math.atan2(GY0 - y, dx));
  return clamp(ang / 0.42, 0, 1) * (dG > 8.5 ? clamp(1 - (dG - 8.5) * 0.16, 0.3, 1) : 1);
}
function shotQuality(S, p, over) {
  const gx = atkGX(p.team), dx = Math.abs(gx - p.x), dG = cdist(p.x, p.y, gx);
  const ang = Math.abs(Math.atan2(GY1 - p.y, dx) - Math.atan2(GY0 - p.y, dx));
  let q = clamp(ang / 0.42, 0, 1);
  if (dG > 8.5) q *= clamp(1 - (dG - 8.5) * 0.16, 0.3, 1);
  const ux = (gx - p.x), uy = (GC - p.y), d = hyp(ux, uy) || 1;
  for (const o of S.players) {
    if (o.team === p.team || o.gk) continue;
    const rx = o.x - p.x, ry = o.y - p.y, along = (rx * ux + ry * uy) / d, perp = Math.abs(rx * uy - ry * ux) / d;
    if (along > 0.3 && along < 3.2 && perp < 0.9) q *= over ? OVER : 0.62;   // der Rückraumwurf geht über den Block
  }
  return q;
}

// Lücke für den Ballführer: der Weg zur Abwehrreihe, auf dem der nächste Abwehrspieler am weitesten weg ist
const BIND = 1.9;
function gapY(S, p) {
  const t = p.team, gx = atkGX(t), f = fwd(t); let best = p.y, bs = -1e9;
  for (const off of [-3, -1.5, 0, 1.5, 3]) {
    const y = clamp(p.y + off, 2.2, 17.8), x = gx - f * (creaseDepth(y) + 2.2);
    let m = 9; for (const o of S.players) if (o.team !== t && !o.gk && !(o.out > 0)) { const d = segDist(p.x, p.y, x, y, o.x, o.y); if (d < m) m = d; }
    const sc = Math.min(m, 2.6) - Math.abs(off) * 0.12 - Math.abs(y - GC) * 0.05 + rnd(0, 0.3);
    if (sc > bs) { bs = sc; best = y; p.gapFree = m; }
  }
  return best;
}

function cpuShoot(S, p) {
  const g = S.players[gkId(1 - p.team)];
  let ty = g.y > GC ? GY0 + 0.4 : GY1 - 0.4;
  if (Math.random() < 0.22) ty = 2 * GC - ty;
  // von außen geht der Wurf meist in die lange Ecke, und der Außen bleibt länger in der Luft
  const wing = Math.abs(p.y - GC) > 5 && Math.abs(atkGX(p.team) - p.x) < 5.6;
  if (wing) ty = Math.random() < 0.85 ? (p.y < GC ? GY1 - 0.3 : GY0 + 0.3) : (p.y < GC ? GY0 + 0.35 : GY1 - 0.35);
  startShot(S, p, ty, null, false);
  if (wing && p.shot && p.shot.kind !== 'hip' && p.shot.kind !== 'stand') p.shot.rel = rnd(0.36, 0.44);
}

function aiCarrier(S, p, dt) {
  const t = p.team, tp = S.tp[t], gx = atkGX(t), f = fwd(t);
  const dG = cdist(p.x, p.y, gx), press = oppDist(S, p);
  p.think -= dt;
  // Karriere: der eigene Spieler hat den Ball gefordert. Ist der Passweg frei, kommt der Ball sofort.
  const pro = S.pro[t];
  if (pro >= 0 && pro !== p.id && S.t - S.call[t] < 0.9 && S.t - p.gotT > 0.25 && p.protect <= 0.3) {
    const m = S.players[pro], dist = hyp(m.x - p.x, m.y - p.y);
    if (!(m.out > 0) && dist > 1.8 && dist < 19 && laneClear(S, p, m, 0.85)) { S.call[t] = -9; doPass(S, p, m); return; }
  }
  if (p.react) {
    // ein Abwehrspieler stürzt heran: je nach Spielstärke weicht der Ballführer aus oder spielt sofort ab
    p.react = false;
    if (p.cool <= 0 && p.protect <= 0.25 && Math.random() < tp.dodge) { feint(S, p, 0, 0); return; }
    if (Math.random() < tp.dodge) p.think = 0;
  }
  const T = S.tac[t], brk = S.t < T.brk, P = T.play;
  if (P && P.kind === 'cross' && P.auto && P.a === p.id && !P.passed) {
    // Kreuzen: quer auf den Mitspieler zuziehen, die Abwehr mitnehmen, und ablegen, sobald er hinter dem Rücken vorbei ist
    const m = S.players[P.b], dir = P.yb > P.ya ? 1 : -1;
    const ty = P.ya + dir * Math.min(4.2, Math.abs(P.yb - P.ya) * 0.75), tx = gx - f * 9.9;
    moveTo(p, tx, ty, 5.0 * tp.spd * (p.bump > 0 ? 0.4 : 1), dt);
    const dist = hyp(m.x - p.x, m.y - p.y);
    if ((m.y - p.y) * dir < -0.5 && dist > 1.4 && dist < 7 && p.protect <= 0.3 && laneClear(S, p, m, 0.7)) {
      P.passed = true; P.tp = S.t; doPass(S, p, m); m.burst = 0.9; m.crossT = S.t; return;
    }
    if (shotQuality(S, p) > tp.shotThr + 0.12 && dG < 10.2) { T.play = null; cpuShoot(S, p); }
    return;
  }
  if (gripped(p)) { if (p.cool <= 0 && p.think <= 0) { p.think = rnd(0.7, 1.1); feint(S, p, 0, 0); } else moveTo(p, p.x, p.y, 1, dt); return; }
  const held = p.clamp > 0 && p.clampT > 0.25 + tp.think * 0.5;
  if (held && p.cool <= 0 && Math.random() < tp.dodge * dt * 6) { feint(S, p, 0, 0); return; }
  if (p.think <= 0 && p.protect <= 0.25) {
    p.think = tp.think * rnd(0.7, 1.3);
    const far = dG > 8.7 && p.role >= 1 && p.role <= 3 && S.t >= T.brk && S.shotClock > FARCLK;
    const q = shotQuality(S, p, far) * (p.clamp > 0 ? 0.6 : 1), late = S.shotClock > 20;
    // Kreisläufer und Außen sind Spezialisten für ihre Würfe: sie nehmen sie früher
    const thr = (far ? FARTHR : 0) + (brk ? tp.shotThr - 0.04 : tp.shotThr + (q > 0.9 ? 0 : Math.max(0, PAT - S.shotClock) * PATK)) - (dG < 7.9 ? (p.role === 5 || p.id === T.inId ? 0.16 : p.role === 0 || p.role === 4 ? WTHR : 0) : 0);
    const lastPass = S.warned && S.warnPass >= PASSIVE_PASSES - 1;   // Zeitspiel: nach vier Pässen muss der Wurf kommen
    if (dG < 10.6 && (q > thr || ((late || lastPass) && q > 0.25) || S.shotClock > 26 || (S.warned && S.warnPass >= PASSIVE_PASSES))) { cpuShoot(S, p); return; }
    if (S.warned && S.warnPass >= PASSIVE_PASSES && dG < 13) { cpuShoot(S, p); return; }
    let best = null, bs = -1e9;
    for (const m of S.players) {
      if (m.team !== t || m.gk || m === p || m.out > 0) continue;
      const dist = hyp(m.x - p.x, m.y - p.y);
      if (dist < 2.2 || dist > 17 || !laneClear(S, p, m, dG > 15 ? 1.3 : cdist(m.x, m.y, gx) < 7.9 ? PIVW : 1.05)) continue;
      const dm = cdist(m.x, m.y, gx), open = clamp(oppDist(S, m), 0, 3) / 3;
      let s;
      if (dG > 15) s = (dG - dm) / 10 + open * 0.3 - 0.5 - (open < 0.5 ? 0.3 : 0);
      else s = open * 0.5 + spotQ(m.x, m.y, gx) * 0.45 + rnd(0, 0.25) - (m.id === p.lastFrom ? 0.2 : 0) + (m.id === pro ? 0.14 : 0) - Math.max(0, dist - 9) * 0.06;
      if (s > bs) { bs = s; best = m; }
    }
    const since = S.t - p.gotT, bound = press < BIND || p.clamp > 0 || p.bump > 0;
    const own = held ? -1 : dG > 15 ? 0 : (clamp(press, 0, 3) / 3) * 0.5 + clamp((13 - dG) / 13, 0, 1) * 0.45 - (since > 2.0 ? 0.4 : 0);
    // Stoßen und Abspielen: wer den Ball bekommt, geht erst in die Lücke. Abgespielt wird, wenn ein Abwehrspieler gebunden ist,
    // wenn ein Mitspieler klar besser steht oder wenn es zu lange dauert.
    const need = dG > 15 ? (brk ? -0.15 : 0.1) : bound ? -0.05 : since > 1.2 ? 0.1 : 0.45;
    // Eins gegen eins: steht der Abwehrspieler direkt davor, wird er auch mal mit einer Finte angegangen statt abzuspielen
    // im Griff: abspielen, wenn jemand frei ist, sonst losreißen
    if (held && p.cool <= 0 && (!best || Math.random() < 0.3)) { feint(S, p, 0, 0); return; }
    const duel = press < 1.7 && dG < 12 && p.cool <= 0 && !held;
    if (duel && Math.random() < FEINT) { feint(S, p, 0, 0); return; }
    if (best && bs > own + need) { doPass(S, p, best); return; }
    if (duel && Math.random() < 0.3) { feint(S, p, 0, 0); return; }
    if (p.role === 0 || p.role === 4) p.driveY = p.role === 0 ? Math.max(p.y, 4.9) : Math.min(p.y, 15.1);   // der Außen zieht am Kreis entlang nach innen, bis der Winkel reicht
    else { p.driveY = gapY(S, p); if (p.gapFree > 2.1 && dG < 13 && dG > 8) p.burst = Math.max(p.burst, 0.5); }
  }
  // nach dem Kreuzen geht der neue Ballführer gerade in die Lücke, die sein Partner aufgezogen hat
  const straight = S.t - (p.crossT || -9) < 1.4;
  const ty = straight ? clamp(p.y + (GC - p.y) * 0.15, 1.5, 18.5) : p.driveY !== undefined && dG < 15 ? p.driveY : clamp(p.y * 0.6 + GC * 0.4 + p.drive, 1.5, 18.5);
  const tx = gx - f * (creaseDepth(ty) + 0.75);
  moveTo(p, tx, ty, (brk && dG > 11 ? 5.9 : 5.3) * tp.spd * (p.bump > 0 ? 0.4 : 1) * (p.clamp > 0 ? lerp(0.45, 0.14, clamp(p.clampT / 1.4, 0, 1)) : 1) * (p.burst > 0 ? 1.12 : 1), dt);
}

function aiField(S, p, dt) {
  if (p.stun > 0 || p.jumpT > 0 || p.shot || p.feint > 0) return;
  const t = p.team, tp = S.tp[t], b = S.ball;
  const holder = b.state === 'held' ? S.players[b.holder] : null;
  if (holder === p) { if (S.phase === 'play') aiCarrier(S, p, dt); return; }
  if (b.state === 'pass' && b.target === p.id) { moveTo(p, b.tx, b.ty, 6.2 * tp.spd, dt); return; }
  if (b.state === 'loose') {
    const inCrease = cdist(b.x, b.y, 0) < 5.3 || cdist(b.x, b.y, L) < 5.3;
    if (!inCrease && S.chaser[t] === p.id) { moveTo(p, b.x + b.vx * 0.2, b.y + b.vy * 0.2, 6.4 * tp.spd, dt, 12); return; }
  }
  if (S.poss === t) {
    const s = attackSlot(S, p);
    const far = hyp(s.x - p.x, s.y - p.y) > 6;
    moveTo(p, s.x, s.y, (s.run ? (S.t < S.tac[t].brk && (p.role === 0 || p.role === 4) ? 7.1 : 6.6) : far ? 6.4 : 5.2) * tp.spd, dt);
    return;
  }
  // Abwehr 6:0. Die Reihe verschiebt zur Ballseite. Der Spieler, in dessen Zone der Ballführer steht, tritt heraus (höchstens bis kurz vor die
  // Neun-Meter-Linie), bei einem Pass schon während der Ball fliegt. Seine Nachbarn sichern die Lücke in seinem Rücken, wer am Kreis einen
  // Angreifer in der Zone hat, deckt ihn ballseitig und übergibt ihn an den Nächsten, wenn er weiterwandert. Nach Ballverlust: Rückzug im Sprint,
  // der Nächste am Ball bremst den Gegenstoß.
  const s = defendSlot(S, p), o = 1 - t, gx = ownGX(t), f = fwd(t);
  let tx = s.x, ty = s.y, spd = DSP;
  const c = S.threat[t], live = !!c && holder === c, brk = S.t < S.tac[o].brk;
  if (c) {
    const dGoal = cdist(c.x, c.y, gx), dist = hyp(c.x - p.x, c.y - p.y);
    const mk = S.mark[t][p.id];
    if ((S.presser[t] === p.id || S.presser2[t] === p.id) && (dGoal < 11.5 || brk)) {
      const dx = gx - c.x, dy = GC - c.y, d = hyp(dx, dy) || 1, gap = !live ? ANT : dGoal >= 11.5 ? 2.1 : S.human[t] && S.pro[t] < 0 ? HGAP : CGAP;
      tx = c.x + dx / d * gap; ty = c.y + dy / d * gap; spd = 6.5;
      if (dGoal < 11.5) { const over = cdist(tx, ty, gx) - 8.6; if (over > 0) { tx += dx / d * over; ty += dy / d * over; } }
      // Festmachen: steht der Heraustreter eng und torseitig am Ballführer, packt er zu und hält. Solange er hält, greift er nicht nach dem Ball.
      const canHold = live && S.phase === 'play' && dist < 1.35 && dGoal < 12 && c.protect <= 0 && !c.shot && c.jumpT <= 0 && c.feint <= 0 && p.stun <= 0 && cdist(p.x, p.y, gx) < dGoal + 0.2;
      if (!canHold) p.holdOn = false;
      else if (!p.holdOn && p.cool <= 0 && c.clamp <= 0 && Math.random() < dt / tp.festEvery) { p.holdOn = true; ev(S, 'clamp', { id: p.id, team: t }); }
      if (p.holdOn) { c.clamp = 0.22; p.clinch = 0.22; c.festBy = p.id; tx = p.x; ty = p.y; }
      else if (live && S.phase === 'play' && dist < 1.45 && p.cool <= 0 && c.protect <= 0 && !c.shot && Math.random() < dt / tp.tackleEvery * (S.human[t] && S.pro[t] < 0 ? HTK : TKL)) tryTackle(S, p, c);
    } else if (mk !== undefined && dGoal < 13) {
      const a = S.players[mk], ux = b.x - a.x, uy = b.y - a.y, d = hyp(ux, uy) || 1;
      ty = clamp(a.y + uy / d * 0.7, s.y - 1.9, s.y + 1.9);
      const cd = creaseDepth(ty), dep = clamp(Math.abs(a.x + ux / d * 0.7 - gx), cd + 0.55, cd + 1.7);
      tx = gx + f * dep;
    } else if (dGoal < 11.5) {
      const pr = S.presser[t] >= 0 ? defendSlot(S, S.players[S.presser[t]]) : null;
      if (pr && Math.abs(pr.y - s.y) < 3.3) ty += (pr.y - ty) * ABS;     // absichern: die Nachbarn schließen die Lücke hinter dem, der heraustritt
      else ty += clamp(c.y - ty, -0.9, 0.9) * 0.6;
      tx = gx + f * (creaseDepth(ty) + 0.9);
    }
    if (live && c.shot && p.blockT <= 0 && dist < 3 && Math.random() < dt * tp.blockReact) {
      const ux = gx - c.x, uy = GC - c.y, d = hyp(ux, uy) || 1;
      const perp = Math.abs((p.x - c.x) * uy - (p.y - c.y) * ux) / d;
      if (perp < 1.1) p.blockT = 0.55;
    }
  }
  moveTo(p, tx, ty, (hyp(tx - p.x, ty - p.y) > 6 ? 7.0 : spd) * tp.spd, dt);
}

function gkThrow(S, g) {
  const t = g.team, f = fwd(t);
  let best = null, bs = -1e9;
  for (const m of S.players) {
    if (m.team !== t || m.gk || m.out > 0) continue;
    const dist = hyp(m.x - g.x, m.y - g.y);
    if (dist < 3) continue;
    const s = clamp(oppDist(S, m), 0, 3) / 3 * 0.5 + clamp(f * (m.x - g.x) / 30, 0, 1) * 0.6 - dist / 70 + (laneClear(S, g, m, 1.1) ? 0 : -1) + rnd(0, 0.1);
    if (s > bs) { bs = s; best = m; }
  }
  if (best) doPass(S, g, best);
}

function aiGK(S, g, dt) {
  const t = g.team, gx = ownGX(t), f = fwd(t), tp = S.tp[t], b = S.ball;
  // Parade: Richtung und Höhe werden einmal je Wurf festgelegt und bleiben kurz stehen, damit man sie sieht
  g.saveT -= dt; g.dive = g.saveT > 0 ? g.saveDir : 0;
  const hs = b.state === 'held' ? S.players[b.holder] : null;
  g.ready = !!(hs && hs.team !== t && !hs.gk && (hs.shot || cdist(hs.x, hs.y, gx) < 9.5));
  if (b.state === 'held' && b.holder === g.id) {
    if (S.human[t] && S.pro[t] < 0) return;   // der Mensch steuert seinen Torwart selbst und wirft ab, wann er will (in der Karriere wirft der Torwart selbst)
    g.vx *= 0.8; g.vy *= 0.8;
    if (S.phase === 'play') { g.hold -= dt; if (g.hold <= 0) gkThrow(S, g); }
    return;
  }
  let tx, ty, spd = tp.gkSpeed * 0.75, acc = 10;
  if (b.state === 'shot' && b.shot.team !== t) {
    if (b.t > b.shot.react) {
      const sh = b.shot, k = Math.abs(sh.ux) > 0.001 ? (g.x - sh.sx) / sh.ux : 0;
      ty = clamp(sh.sy + sh.uy * k + sh.perr, GY0 - 0.35, GY1 + 0.35); tx = g.x; spd = tp.gkSpeed; acc = 30;
      if (g.saveShot !== sh) { g.saveShot = sh; g.saveDir = ty > g.y + 0.15 ? 1 : ty < g.y - 0.15 ? -1 : 0; g.saveH = b.hT < 0.65 ? 0 : b.hT < 1.3 ? 1 : 2; g.saveT = 0.8; }
      g.dive = g.saveDir;
    } else { tx = g.x; ty = g.y; }
  } else if (b.state === 'loose' && cdist(b.x, b.y, gx) < 6.05) { tx = b.x; ty = b.y; spd = 5.6; }
  else {
    const dx = b.x - gx, dy = b.y - GC, d = hyp(dx, dy) || 1, out = clamp(d * 0.12, 0.7, 1.45);
    tx = gx + dx / d * out; ty = clamp(GC + dy / d * out, GY0 + 0.2, GY1 - 0.2);
    if (f * (tx - gx) < 0.5) tx = gx + f * 0.5;
  }
  moveTo(g, tx, ty, spd, dt, acc);
}

// ---------------------------------------------------------------- Physik

function physics(S, dt) {
  const P = S.players, b = S.ball;
  for (const p of P) {
    if (p.out > 0) { const bs = benchSpot(p); p.x = bs.x; p.y = bs.y; p.vx = p.vy = 0; p.h = 0; p.face = Math.PI / 2; p.shot = null; p.jumpT = 0; continue; }
    p.stun -= dt; p.cool -= dt; p.protect -= dt; p.armT -= dt; p.blockT -= dt; p.lunge -= dt; p.bump -= dt; p.prone -= dt; p.swipe -= dt; p.push -= dt;
    p.burst -= dt; p.clinch -= dt; if (p.clamp > 0) { p.clamp -= dt; p.clampT += dt; } else p.clampT = 0;
    if (p.feint > 0) { p.feint -= dt; const fake = p.feint > 0.27; p.vx = fake ? p.fkx : p.fvx; p.vy = fake ? p.fky : p.fvy; if (p.feint <= 0) { p.vx *= 0.55; p.vy *= 0.55; } }
    if (p.jumpT > 0) {
      p.jumpT -= dt; p.x += p.jvx * dt; p.y += p.jvy * dt; p.vx = p.jvx; p.vy = p.jvy;
      p.h = Math.sin(Math.PI * clamp(1 - p.jumpT / p.jumpDur, 0, 1)) * 0.62;
      if (p.jumpT <= 0) { p.h = 0; p.vx *= 0.3; p.vy *= 0.3; if (p.thr === 'dive' && p.armT > -0.4 && !p.shot) { p.prone = 0.55; p.stun = Math.max(p.stun, 0.45); } }
    } else {
      if (p.stun > 0) { p.vx *= 0.8; p.vy *= 0.8; }
      p.x += p.vx * dt; p.y += p.vy * dt;
      p.h = p.blockT > 0 ? Math.sin(Math.PI * clamp(p.blockT / 0.6, 0, 1)) * 0.35 : 0;
    }
    if (p.shot) { p.shot.el += dt; p.shot.w += dt; if ((!p.shot.human || p.shot.auto) && p.shot.el >= p.shot.rel) releaseShot(S, p); else if (p.shot.human && p.shot.el > 0.62) { p.shot.q = 0.12; releaseShot(S, p); } }
    if (p.gk) {
      const gx = ownGX(p.team), f = fwd(p.team), lb = S.ball;
      // liegt ein freier Ball im eigenen Kreis, darf der Torwart ihn auch in der Ecke holen; danach geht er zurück statt zu springen
      const fetch = (lb.state === 'loose' && cdist(lb.x, lb.y, gx) < 6.05) || (lb.state === 'held' && lb.holder === p.id), lo = GY0 - 2.2, hi = GY1 + 2.2;
      if (fetch) p.y = clamp(p.y, 0.6, W - 0.6); else if (p.y < lo) p.y = Math.min(lo, p.y + 4 * dt); else if (p.y > hi) p.y = Math.max(hi, p.y - 4 * dt);
      const rel = clamp(f * (p.x - gx), 0.3, 5.2); p.x = gx + f * rel;
    } else {
      // Der Mensch darf mit dem Ball über die Linien laufen, wie in der Halle. Dann pfeift der Schiedsrichter: ins Aus gelaufen oder Kreis betreten.
      // Kurz vor der Kreislinie bremst der Spieler ab, damit das nicht aus Versehen passiert. Im Sprung darf er über dem Kreis sein.
      const hc = S.human[p.team] && S.ctrl[p.team] === p.id && b.state === 'held' && b.holder === p.id && S.phase === 'play' && !S.seven && p.jumpT <= 0 && !p.shot && !p.gk;
      const agx = atkGX(p.team);
      if (hc) {
        const cd = cdist(p.x, p.y, agx);
        if (cd < R6 + 0.4 && cd < cdist(p.x - p.vx * dt, p.y - p.vy * dt, agx)) { p.x -= p.vx * dt * 0.62; p.y -= p.vy * dt * 0.62; }
        p.x = clamp(p.x, -0.8, L + 0.8); p.y = clamp(p.y, -0.8, W + 0.8);
        if (p.y < -0.2 || p.y > W + 0.2 || p.x < -0.2 || p.x > L + 0.2) S.viol = { kind: 'out', id: p.id };
        else if (cdist(p.x, p.y, agx) < R6 - 0.22) S.viol = { kind: 'crease', id: p.id };
      } else { p.x = clamp(p.x, 0.3, L - 0.3); p.y = clamp(p.y, 0.3, W - 0.3); }
      if (p.jumpT <= 0) for (const gx of [0, L]) {
        if (hc && gx === agx) continue;
        const dy = p.y < GY0 ? p.y - GY0 : p.y > GY1 ? p.y - GY1 : 0, dx = p.x - gx, d = hyp(dx, dy);
        if (d < R6) { const push = Math.min(R6 - d, 10 * dt), n = d || 1; p.x += (d ? dx / n : (gx ? -1 : 1)) * push; p.y += dy / n * push; }
      }
    }
    // Blickrichtung
    const sp = hyp(p.vx, p.vy);
    let ta = p.face;
    const held = b.state === 'held' && b.holder === p.id;
    if (p.shot || (p.armT > 0 && held)) ta = Math.atan2(GC - p.y, atkGX(p.team) - p.x);
    else if (p.gk) { const m = held && p.passT >= 0 ? P[p.passT] : null; ta = held ? (m ? Math.atan2(m.y - p.y, m.x - p.x) : (p.team === 0 ? 0 : Math.PI)) : Math.atan2(b.y - p.y, b.x - p.x); }
    else if (sp > 1.2 && (held || S.poss === p.team)) ta = Math.atan2(p.vy, p.vx);
    else if (S.poss !== p.team) ta = Math.atan2(b.y - p.y, b.x - p.x);
    else if (sp > 0.6) ta = Math.atan2(p.vy, p.vx);
    else if (!held) ta = Math.atan2(b.y - p.y, b.x - p.x);
    let da = ta - p.face; while (da > Math.PI) da -= 2 * Math.PI; while (da < -Math.PI) da += 2 * Math.PI;
    p.face += da * Math.min(1, dt * 11);
  }
  // Freiwurf: bis er ausgeführt ist, bleibt die Abwehr drei Meter vom Werfer weg
  if (S.free) {
    const tk = P[S.free.id];
    if (S.t > S.free.until || b.state !== 'held' || b.holder !== tk.id) S.free = null;
    else for (const q of P) {
      if (q.team === tk.team || q.gk || q.out > 0) continue;
      const rx = q.x - tk.x, ry = q.y - tk.y, r = hyp(rx, ry);
      if (r < 3 && r > 0.01) { q.x = tk.x + rx / r * 3; q.y = clamp(tk.y + ry / r * 3, 0.4, W - 0.4); }
    }
  }
  for (let i = 0; i < P.length; i++) for (let j = i + 1; j < P.length; j++) {
    const a = P[i], c = P[j];
    if (a.gk || c.gk || a.jumpT > 0 || c.jumpT > 0) continue;
    const dx = c.x - a.x, dy = c.y - a.y, d = hyp(dx, dy);
    if (d < 0.85 && d > 0.001) { const k = (0.85 - d) / 2 / d; a.x -= dx * k; a.y -= dy * k; c.x += dx * k; c.y += dy * k; }
  }
}

function crossGoalLine(S, x0, y0, x1, y1, noGoal) {
  // true, wenn der Ball in diesem Schritt eine Torlinie überquert hat (und der Fall behandelt wurde)
  const b = S.ball;
  for (const gx of [0, L]) {
    const out = gx === 0 ? x1 < 0 : x1 > L;
    if (!out) continue;
    const k = Math.abs(x1 - x0) > 1e-6 ? (gx - x0) / (x1 - x0) : 0, yc = y0 + (y1 - y0) * k;
    const defTeam = gx === 0 ? 0 : 1, atkTeam = 1 - defTeam;
    if (!noGoal && yc > GY0 + 0.05 && yc < GY1 - 0.05 && b.h < 2.05) { b.x = gx + (gx ? 0.5 : -0.5); b.y = yc; goal(S, atkTeam); return true; }
    if (!noGoal && (Math.abs(yc - GY0) <= 0.05 || Math.abs(yc - GY1) <= 0.05)) {
      ev(S, 'post');
      looseBall(S, gx + (gx ? -0.3 : 0.3), yc, -b.vx * 0.35, b.vy * 0.5 + rnd(-2, 2), b.lastTeam);
      return true;
    }
    ev(S, 'out'); restart(S, 'gk', defTeam); return true;
  }
  return false;
}

function ballUpdate(S, dt) {
  const b = S.ball, P = S.players;
  if (b.state === 'held') { holdBall(S); return; }
  if (b.state === 'dead') {
    b.x += b.vx * dt; b.y += b.vy * dt; b.vx *= 0.9; b.vy *= 0.9; b.h = Math.max(0.12, b.h - dt * 3);
    // nach einem Tor bleibt der Ball im Netz liegen
    if (S.phase === 'goal') { const gx = b.x > L / 2 ? L : 0, sg = gx ? 1 : -1, dep = sg * (b.x - gx); if (dep > 0.8) { b.x = gx + sg * 0.8; b.vx *= -0.15; } else if (dep < 0.14) b.x = gx + sg * 0.14; if (b.y < GY0 + 0.16) { b.y = GY0 + 0.16; b.vy *= -0.2; } if (b.y > GY1 - 0.16) { b.y = GY1 - 0.16; b.vy *= -0.2; } }
    return;
  }
  if (b.state === 'pass' && b.t < b.dur + 0.1) {
    // der Pass folgt dem Empfänger ein Stück weit, damit er auch ankommt, wenn der Empfänger die Richtung wechselt
    const tg = P[b.target], rem = Math.max(0, b.dur - b.t) * 0.5;
    const ax = tg.x + tg.vx * rem - b.x, ay = tg.y + tg.vy * rem - b.y, ad = hyp(ax, ay), sp = hyp(b.vx, b.vy);
    if (ad > 0.6 && sp > 1) {
      const k = Math.min(1, dt * 7); let nx = b.vx / sp * (1 - k) + ax / ad * k, ny = b.vy / sp * (1 - k) + ay / ad * k; const n = hyp(nx, ny) || 1;
      b.vx = nx / n * sp; b.vy = ny / n * sp;
    }
  }
  const x0 = b.x, y0 = b.y, x1 = b.x + b.vx * dt, y1 = b.y + b.vy * dt;
  if (b.state === 'pass') {
    b.t += dt; const u = clamp(b.t / b.dur, 0, 1.2);
    b.h = lerp(1.5, 1.3, Math.min(1, u)) + Math.sin(Math.PI * Math.min(1, u)) * (0.2 + b.dist * 0.035);
    b.x = x1; b.y = y1;
    const tg = P[b.target], fromTeam = P[b.from].team;
    if (hyp(tg.x - b.x, tg.y - b.y) < 0.9 && tg.stun <= 0) { giveBall(S, tg); ev(S, 'catch'); return; }
    for (const o of P) {
      if (o.id === b.from || o.id === b.target || o.stun > 0 || b.tested[o.id]) continue;
      if (hyp(o.x - b.x, o.y - b.y) > (o.team === fromTeam ? 0.55 : o.blockT > 0 ? 1.45 : 0.8)) continue;
      b.tested[o.id] = 1;
      if (o.team === fromTeam) { if (b.t > 0.15) { giveBall(S, o); ev(S, 'catch'); return; } continue; }
      if (o.jumpT > 0) continue;
      const ch = o.gk ? 0.85 : (S.human[o.team] && S.ctrl[o.team] === o.id ? (o.blockT > 0 ? 0.9 : 0.8) : S.tp[o.team].icept);
      if (Math.random() < ch) { S.stats.steals[o.team]++; const pf = b.from; giveBall(S, o); ev(S, 'steal', { id: o.id, team: o.team, icept: true, from: pf }); return; }
    }
    if (b.t > b.dur + 0.25) { looseBall(S, b.x, b.y, b.vx * 0.5, b.vy * 0.5, b.lastTeam); return; }
  } else if (b.state === 'shot') {
    b.t += dt; const sh = b.shot;
    const u = clamp(hyp(b.x - sh.sx, b.y - sh.sy) / b.dist, 0, 1);
    b.h = lerp(b.h0, b.hT, u);
    const g = P[gkId(1 - sh.team)];
    if (!sh.saved && segDist(x0, y0, x1, y1, g.x, g.y) < S.tp[g.team].gkReach * (1 + (g.ovr - 84) * 0.007)) {
      sh.saved = true; S.stats.saves[g.team]++;
      const f = fwd(g.team);
      if (Math.random() < 0.55) { giveBall(S, g); ev(S, 'save', { id: g.id, team: g.team, name: g.name, caught: true }); }
      else {
        const side = b.y > g.y ? 1 : -1;
        looseBall(S, g.x + f * 0.5, g.y, f * rnd(1, 6), side * rnd(2, 8), g.team);
        ev(S, 'save', { id: g.id, team: g.team, name: g.name, caught: false });
      }
      g.armT = 0.4;
      return;
    }
    b.x = x1; b.y = y1;
    if (crossGoalLine(S, x0, y0, x1, y1)) return;
  } else if (b.state === 'loose') {
    b.looseT += dt; const k = Math.exp(-1.9 * dt); b.vx *= k; b.vy *= k; b.x = x1; b.y = y1;
    b.h = 0.12 + Math.abs(Math.sin(b.looseT * 7)) * Math.exp(-b.looseT * 2) * 0.8;
    if (crossGoalLine(S, x0, y0, x1, y1)) return;
    let best = null, bd = 1e9;
    for (const p of P) {
      if (p.stun > 0 || p.jumpT > 0) continue;
      if (b.lockT > b.looseT && p.team === b.lockTeam) continue;
      const d = hyp(p.x - b.x, p.y - b.y);
      if (d > (p.gk ? 1.15 : 0.9)) continue;
      if (p.gk && cdist(b.x, b.y, ownGX(p.team)) > 6.6) continue;
      if (b.looseT < 0.15) continue;
      if (d < bd) { bd = d; best = p; }
    }
    if (best) { const turnover = best.team !== S.poss; giveBall(S, best); ev(S, 'pickup', { team: best.team, turnover }); return; }
    if (b.looseT > 6) { ev(S, 'out'); restart(S, 'gk', b.x < L / 2 ? 0 : 1); return; }
  }
  // Seitenaus
  if (b.state === 'pass' || b.state === 'loose' || b.state === 'shot') {
    if (b.y < 0 || b.y > W) { ev(S, 'out'); restart(S, 'throwin', 1 - b.lastTeam, b.x, b.y < 0 ? 0.35 : W - 0.35); return; }
    if (b.state === 'pass' && crossGoalLine(S, x0, y0, x1, y1, true)) return;
  }
}

// ---------------------------------------------------------------- Hauptschritt

const NOIN = { mx: 0, my: 0, a: 0, b: 0, c: 0 };

// Regelverstoß des Ballführers (ins Aus gelaufen, Kreis betreten): Ball an den Gegner
function violation(S) {
  const b = S.ball, P = S.players, v = S.viol, p = P[v.id], o = 1 - p.team; S.viol = null;
  if (!(S.phase === 'play' && b.state === 'held' && b.holder === p.id)) return false;
  ev(S, 'lineOut', { kind: v.kind, id: p.id, team: p.team });
  const px = p.x, py = p.y; p.x = clamp(p.x, 0.5, L - 0.5); p.y = clamp(p.y, 0.5, W - 0.5); p.vx = p.vy = 0;
  if (v.kind === 'crease' || px > L || px < 0) restart(S, 'gk', o);       // Kreis betreten oder über die Torauslinie: Abwurf
  else restart(S, 'throwin', o, clamp(px, 0.8, L - 0.8), py < W / 2 ? 0.35 : W - 0.35);
  return true;
}
export function step(S, dt, inputs) {
  S.t += dt; S.dt = dt;
  const b = S.ball;
  if (S.phase === 'half' || S.phase === 'end') return;
  if (S.phase === 'pre') {
    S.phaseT -= dt; holdBall(S);
    if (S.phaseT <= 0) { S.phase = 'play'; ev(S, 'whistle'); }
    return;
  }
  if (S.phase === 'goal') {
    S.phaseT -= dt;
    for (const p of S.players) { p.vx *= 0.9; p.vy *= 0.9; p.shot = null; }
    physics(S, dt); ballUpdate(S, dt);
    if (S.phaseT <= 0) {
      if (S.clock >= S.halfLen) endHalf(S); else kickoff(S, 1 - S.goalTeam, true);
    }
    return;
  }
  // Rollen pro Schritt
  const holder = b.state === 'held' ? S.players[b.holder] : null;
  S.presser = [-1, -1]; S.presser2 = [-1, -1]; S.chaser = [-1, -1];
  for (let t = 0; t < 2; t++) {
    const c = S.human[t] ? S.ctrl[t] : -1, T = S.tac[t], gx = ownGX(t);
    T.by += (b.y - T.by) * Math.min(1, dt / LAG);
    // Gefahr: der Ballführer des Gegners, oder der Spieler, zu dem gerade ein Pass unterwegs ist (die Abwehr geht dem Pass entgegen)
    let thr = null;
    if (holder && holder.team !== t && !holder.gk) thr = holder;
    else if (b.state === 'pass' && b.t > 0.14 && S.players[b.from].team !== t && !S.players[b.target].gk) thr = S.players[b.target];
    S.threat[t] = thr; S.mark[t] = {};
    if (thr) {
      const hc = c >= 0 ? S.players[c] : null, brk = S.t < S.tac[1 - t].brk && cdist(thr.x, thr.y, gx) >= 11.5;
      if (!hc || hyp(hc.x - thr.x, hc.y - thr.y) > 3) {
        let n = null, bs = 1e9;
        for (const q of S.players) if (q.team === t && !q.gk && q.id !== c && !(q.out > 0)) {
          // im Gegenstoß bremst der Nächste, der noch zwischen Ball und Tor ist. Sonst ist es der Spieler der Zone, mit etwas Trägheit, damit zwei Nachbarn nicht dauernd wechseln.
          const v = brk ? hyp(q.x - thr.x, q.y - thr.y) + (Math.abs(q.x - gx) > Math.abs(thr.x - gx) + 1 ? 12 : 0)
            : Math.abs(defendSlot(S, q).y - thr.y) + hyp(q.x - thr.x, q.y - thr.y) * 0.15 - (q.id === T.press ? 0.45 : 0);
          if (v < bs) { bs = v; n = q; }
        }
        if (n) { S.presser[t] = n.id; T.press = n.id; }
      }
      // Angreifer am Kreis ballseitig decken: zuständig ist, wessen Zone am nächsten liegt (so wird übergeben)
      const used = {};
      for (const a of S.players) {
        if (a.team === t || a.gk || a.out > 0 || a === holder || cdist(a.x, a.y, gx) > 7.7 || Math.abs(a.y - GC) > 6.6) continue;
        let n = null, bs = 2.2;
        for (const q of S.players) if (q.team === t && !q.gk && !(q.out > 0) && q.id !== c && q.id !== S.presser[t] && !used[q.id]) { const v = Math.abs(defendSlot(S, q).y - a.y); if (v < bs) { bs = v; n = q; } }
        if (n) { used[n.id] = 1; S.mark[t][n.id] = a.id; }
      }
    }
    S.dbl[t] -= dt;
    if (S.dbl[t] > 0 && holder && holder.team !== t && !holder.gk) { let n = null, bd = 1e9; for (const q of S.players) if (q.team === t && !q.gk && q.id !== c && q.id !== S.presser[t] && !(q.out > 0)) { const d = hyp(q.x - holder.x, q.y - holder.y); if (d < bd) { bd = d; n = q; } } if (n) { S.presser2[t] = n.id; delete S.mark[t][n.id]; } }
    if (b.state === 'loose') { const n = nearestField(S, t, b.x, b.y, c); if (n) S.chaser[t] = n.id; }
  }
  if (S.viol && violation(S)) return;
  if (S.phase === 'play') { tactics(S, 0, dt); tactics(S, 1, dt); }
  if (S.phase === 'dead') {
    S.phaseT -= dt;
    for (const p of S.players) {
      if (p.out > 0) continue;
      if (holder === p) { p.vx = p.vy = 0; continue; }
      if (S.seven && !p.gk) { p.vx = p.vy = 0; continue; }
      if (p.gk) aiGK(S, p, dt);
      else if (S.human[p.team] && S.ctrl[p.team] === p.id) { const I = (inputs && inputs[p.team]) || NOIN, k = Math.min(1, dt * 12); p.vx += (I.mx * 6 - p.vx) * k; p.vy += (I.my * 6 - p.vy) * k; }
      else aiField(S, p, dt);
    }
    physics(S, dt); holdBall(S);
    if (S.phaseT <= 0) { S.phase = 'play'; ev(S, 'whistle', { soft: true }); for (let t = 0; t < 2; t++) { const I = (inputs && inputs[t]) || NOIN, pr = S.prevIn[t]; pr.a = I.a; pr.b = I.b; pr.c = I.c; } }
    return;
  }
  if (S.seven) {
    // Siebenmeter läuft: die Uhr steht, nur der Werfer und die Torhüter handeln. Nach drei Sekunden muss geworfen sein.
    const sv = S.seven, sh = S.players[sv.id]; sv.t += dt;
    if (b.state !== 'held' || b.holder !== sv.id) S.seven = null;
    else {
      if (S.human[sh.team] && S.ctrl[sh.team] === sh.id) { human(S, sh.team, (inputs && inputs[sh.team]) || NOIN, dt); if (sv.t > 3 && !sh.shot) startShot(S, sh, GC + (Math.random() < 0.5 ? -1 : 1), 0.4, false); }
      else if (sv.t > 0.9 && !sh.shot) cpuShoot(S, sh);
      for (const p of S.players) { if (p.gk) aiGK(S, p, dt); else { p.vx = 0; p.vy = 0; } }
      physics(S, dt); ballUpdate(S, dt);
      return;
    }
  }
  // play
  S.clock += dt; S.shotClock += dt; S.stats.poss[S.poss] += dt;
  // Ausdauer: wer auf dem Feld steht, baut über das Spiel ab (wer viel läuft, schneller), die Bank erholt sich
  { const k = dt / (2 * S.halfLen);
    for (const p of S.players) if (!p.gk && !(p.out > 0)) p.fit = Math.max(0.62, p.fit - k * (0.1 + 0.16 * Math.min(1, hyp(p.vx, p.vy) / 6.3) + (p.sprint ? 0.2 : 0)));
    for (let t = 0; t < 2; t++) for (const q of S.bench[t]) q.fit = Math.min(1, q.fit + k * 0.5); }
  for (let t = 0; t < 2; t++) if (S.human[t]) human(S, t, (inputs && inputs[t]) || NOIN, dt);
  for (const p of S.players) {
    if (p.out > 0) { p.out -= dt; if (p.out <= 0) { p.out = 0; p.y = 0.5; p.face = Math.PI / 2; ev(S, 'penaltyEnd', { id: p.id, team: p.team, name: p.name }); } continue; }
    if (p.gk) aiGK(S, p, dt);
    else if (!(S.human[p.team] && S.ctrl[p.team] === p.id)) aiField(S, p, dt);
  }
  physics(S, dt);
  ballUpdate(S, dt);
  if (S.phase !== 'play') return;
  if (S.shotClock > 22 && !S.warned && b.state !== 'shot') { S.warned = true; ev(S, 'passiveWarn', { team: S.poss }); }
  if ((S.shotClock > 30 || (S.warned && S.warnPass > PASSIVE_PASSES)) && b.state !== 'shot') { ev(S, 'passive', { team: S.poss }); restart(S, 'gk', 1 - S.poss); return; }
  if (S.phase === 'play' && b.state === 'held') {
    const h = S.players[b.holder];
    if (h.clamp > 0 && h.clampT >= FEST && h.festBy >= 0 && !h.shot && h.jumpT <= 0) { freeThrow(S, h, S.players[h.festBy], true); return; }
  }
  if (S.clock >= S.halfLen && b.state !== 'shot') endHalf(S);
}

function endHalf(S) {
  ev(S, 'horn');
  if (S.half === 1) S.phase = 'half'; else S.phase = 'end';
}

export function displayClock(S) {
  const m = ((S.half - 1) + clamp(S.clock / S.halfLen, 0, 1)) * 30;
  const mm = Math.floor(m), ss = Math.floor((m - mm) * 60);
  return String(mm).padStart(2, '0') + ':' + String(ss).padStart(2, '0');
}
