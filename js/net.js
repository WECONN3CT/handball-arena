// Online-Duell: Verbindung zwischen zwei Geräten und Abgleich des Spielstands.
// Der Gastgeber rechnet das Spiel, der Gast schickt seine Eingaben und bekommt etwa 20 Mal pro Sekunde den Stand.
// Transport: PeerJS (WebRTC-Datenkanal, Vermittlung über den freien PeerJS-Dienst) oder, für Tests auf einem Gerät, BroadcastChannel.

const ABC = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
export function makeCode() { let s = ''; const r = new Uint32Array(5); (globalThis.crypto || { getRandomValues: a => { for (let i = 0; i < a.length; i++) a[i] = Math.random() * 2 ** 32; } }).getRandomValues(r); for (let i = 0; i < 5; i++) s += ABC[r[i] % ABC.length]; return s; }
export function cleanCode(s) { return String(s || '').toUpperCase().replace(/[^A-HJ-NP-Z2-9]/g, '').slice(0, 5); }
export const validCode = s => /^[A-HJ-NP-Z2-9]{5}$/.test(s);

let peerLib = null;
function loadPeer(base) {
  if (globalThis.Peer) return Promise.resolve(globalThis.Peer);
  if (!peerLib) peerLib = new Promise((res, rej) => { const s = document.createElement('script'); s.src = base + 'lib/peerjs.min.js'; s.onload = () => globalThis.Peer ? res(globalThis.Peer) : rej(new Error('lib')); s.onerror = () => { peerLib = null; rej(new Error('lib')); }; document.head.append(s); });
  return peerLib;
}

// Öffnet einen Raum (role 'host') oder tritt einem bei (role 'guest'). h: { open(), msg(o), close(why), wait() }
// why: 'taken' Raum belegt, 'none' Raum nicht gefunden, 'net' keine Verbindung zum Vermittlungsdienst, 'lost' Verbindung abgerissen, 'bye' Gegenseite ist gegangen
export function openLink(role, code, h, o = {}) {
  let dead = false, up = false; const L = { role, code, up: false, send() {}, close() {} };
  const fail = why => { if (dead) return; dead = true; L.up = false; try { L._end && L._end(); } catch (e) {} h.close && h.close(why); };
  const opened = () => { if (dead || up) return; up = true; L.up = true; h.open && h.open(); };
  if (o.transport === 'bc') {
    const ch = new BroadcastChannel('harz-' + code); let hello = null;
    L.send = m => { if (!dead) ch.postMessage({ from: role, m }); };
    L._end = () => { clearInterval(hello); ch.close(); };
    L.close = () => { if (dead) return; ch.postMessage({ from: role, bye: 1 }); dead = true; L.up = false; L._end(); };
    ch.onmessage = e => {
      const d = e.data; if (!d || d.from === role || dead) return;
      if (d.bye) { fail('bye'); return; }
      if (d.hello) { if (role === 'host') { ch.postMessage({ from: role, hello: 1 }); opened(); } else { clearInterval(hello); opened(); } return; }
      if (up) h.msg(d.m);
    };
    if (role === 'guest') { let n = 0; hello = setInterval(() => { if (up) return clearInterval(hello); if (++n > 40) { fail('none'); return; } ch.postMessage({ from: role, hello: 1 }); }, 150); }
    else setTimeout(() => h.wait && h.wait(), 0);
    return L;
  }
  loadPeer(o.base || './').then(Peer => {
    if (dead) return;
    const peer = role === 'host' ? new Peer('harzhb-' + code) : new Peer(); let conn = null, timer = null, brokerT = null;
    const hook = c => {
      conn = c;
      c.on('open', () => { clearTimeout(timer); opened(); });
      c.on('data', d => { if (!dead && d) { if (d.bye) fail('bye'); else h.msg(d); } });
      c.on('close', () => fail('lost')); c.on('error', () => fail('lost'));
    };
    L.send = m => { if (!dead && conn && conn.open) try { conn.send(m); } catch (e) {} };
    L._end = () => { clearTimeout(timer); clearTimeout(brokerT); try { peer.destroy(); } catch (e) {} };
    L.close = () => { if (dead) return; try { conn && conn.open && conn.send({ bye: 1 }); } catch (e) {} dead = true; L.up = false; setTimeout(L._end, 150); };
    // meldet sich der Vermittlungsdienst nicht (gesperrt oder kein Netz), nicht ewig warten
    brokerT = setTimeout(() => fail('net'), 12000);
    peer.on('open', () => {
      clearTimeout(brokerT);
      if (dead) return;
      if (role === 'host') h.wait && h.wait();
      else { hook(peer.connect('harzhb-' + code, { reliable: true, serialization: 'json' })); timer = setTimeout(() => fail('none'), 12000); }
    });
    // der Gastgeber nimmt genau einen Gegner an
    peer.on('connection', c => { if (conn && conn.open) { c.on('open', () => { try { c.send({ bye: 1 }); c.close(); } catch (e) {} }); return; } hook(c); });
    peer.on('error', e => { const t = e && e.type; fail(t === 'unavailable-id' ? 'taken' : t === 'peer-unavailable' ? 'none' : up ? 'lost' : 'net'); });
    peer.on('disconnected', () => { if (!dead && !up) { try { peer.reconnect(); } catch (e) {} } });
  }, () => fail('net'));
  return L;
}

// ---------------------------------------------------------------- Spielstand packen
// Nur was Bild und Anzeige brauchen. Zeitgeber, die nach Ablauf weiter ins Minus laufen, werden bei -1 festgehalten, damit sie sich nicht ständig ändern.
const PK = ['x', 'y', 'vx', 'vy', 'face', 'h', 'jumpT', 'jumpDur', 'shot', 'drib', 'feint', 'tired', 'stun', 'armT', 'blockT', 'lunge', 'stam', 'sprint', 'passT', 'dive', 'bump', 'saveT', 'saveDir', 'saveH', 'ready', 'push', 'open', 'thr', 'thrSide', 'prone', 'swipe', 'fkind', 'burst', 'clamp', 'clampT', 'clinch', 'out', 'outDur', 'fit'];
const TIMER = new Set(['stun', 'armT', 'blockT', 'lunge', 'bump', 'push', 'prone', 'swipe', 'burst', 'clamp', 'clinch', 'saveT', 'feint', 'jumpT']);
const BK = ['x', 'y', 'h', 'vx', 'vy', 'state', 'holder', 'target', 't', 'dur', 'shot'];
const TK = ['t', 'phase', 'phaseT', 'half', 'clock', 'poss', 'shotClock', 'hero', 'goalTeam', 'score', 'ctrl', 'seven', 'lastScorer'];
const NP = PK.length, NB = BK.length;
const r3 = v => Math.round(v * 1000) / 1000;
const val = (v, k) => typeof v === 'number' ? (TIMER.has(k) && v < -1 ? -1 : r3(v)) : v === undefined ? null : v === null || typeof v !== 'object' ? v : JSON.stringify(v);
const shotStr = s => s ? JSON.stringify([r3(s.el), r3(s.w || 0), s.kind, s.side || 0, s.human ? 1 : 0, s.auto ? 1 : 0]) : null;
const bshotStr = s => s ? JSON.stringify([s.team, s.shooter, s.kind, s.human ? 1 : 0]) : null;

export function flat(S) {
  const out = new Array(S.players.length * NP + NB + TK.length); let i = 0;
  for (const p of S.players) for (const k of PK) out[i++] = k === 'shot' ? shotStr(p.shot) : k === 'thrSide' ? p.thrSide || 0 : val(p[k], k);
  for (const k of BK) out[i++] = k === 'shot' ? bshotStr(S.ball.shot) : val(S.ball[k], k);
  for (const k of TK) out[i++] = val(S[k], k);
  return out;
}
// Unterschied zum vorigen Stand als [Stelle, Wert, Stelle, Wert, ...]; ohne vorigen Stand der ganze Stand
export function diff(prev, cur) {
  if (!prev) return { f: cur };
  const d = []; for (let i = 0; i < cur.length; i++) if (cur[i] !== prev[i]) d.push(i, cur[i]);
  return { d };
}
export function patch(vals, m) {
  if (m.f) return m.f.slice();
  if (!vals) return null;
  for (let i = 0; i < m.d.length; i += 2) vals[m.d[i]] = m.d[i + 1];
  return vals;
}
// Stand in ein vorhandenes Spiel schreiben (der Gast hat dasselbe Spiel mit denselben Teams angelegt)
export function unflat(S, vals) {
  let i = 0;
  for (const p of S.players) for (const k of PK) {
    const v = vals[i++];
    if (k === 'shot') { if (v) { const a = JSON.parse(v); p.shot = { el: a[0], w: a[1], kind: a[2], side: a[3], human: !!a[4], auto: !!a[5] }; } else p.shot = null; }
    else p[k] = v;
  }
  const b = S.ball;
  for (const k of BK) { const v = vals[i++]; if (k === 'shot') { if (v) { const a = JSON.parse(v); b.shot = { team: a[0], shooter: a[1], kind: a[2], human: !!a[3] }; } else b.shot = null; } else b[k] = v; }
  for (const k of TK) { const v = vals[i++]; S[k] = typeof v === 'string' && (k === 'score' || k === 'ctrl' || k === 'seven' || k === 'lastScorer') ? JSON.parse(v) : v; }
}

// ---------------------------------------------------------------- Glätten beim Gast
// Zwischen den Ständen wird für Ort, Höhe und Blickrichtung gemittelt, das Bild läuft dafür rund 100 ms hinter dem Gastgeber.
export function makeSmoother(n, delay = 0.1) {
  const buf = [];
  const grab = (S, time) => { const a = new Float32Array(n * 4 + 3); let i = 0; for (const p of S.players) { a[i++] = p.x; a[i++] = p.y; a[i++] = p.h; a[i++] = p.face; } a[i++] = S.ball.x; a[i++] = S.ball.y; a[i++] = S.ball.h; return { time, a }; };
  return {
    push(S, time) { buf.push(grab(S, time)); if (buf.length > 12) buf.shift(); },
    clear() { buf.length = 0; },
    // schreibt die gemittelten Werte für den Zeitpunkt time - delay in S
    apply(S, time) {
      if (!buf.length) return;
      const t = time - delay; let k = buf.length - 1; while (k > 0 && buf[k - 1].time > t) k--;
      const B = buf[k], A = k > 0 ? buf[k - 1] : B, span = B.time - A.time, u = span > 1e-4 ? Math.max(0, Math.min(1, (t - A.time) / span)) : 1;
      let i = 0;
      for (const p of S.players) {
        const ax = A.a[i], ay = A.a[i + 1], bx = B.a[i], by = B.a[i + 1], jump = Math.abs(bx - ax) + Math.abs(by - ay) > 3;
        if (jump) { p.x = bx; p.y = by; p.h = B.a[i + 2]; p.face = B.a[i + 3]; }
        else { p.x = ax + (bx - ax) * u; p.y = ay + (by - ay) * u; p.h = A.a[i + 2] + (B.a[i + 2] - A.a[i + 2]) * u; let df = B.a[i + 3] - A.a[i + 3]; df = Math.atan2(Math.sin(df), Math.cos(df)); p.face = A.a[i + 3] + df * u; }
        i += 4;
      }
      const b = S.ball, far = Math.abs(B.a[i] - A.a[i]) + Math.abs(B.a[i + 1] - A.a[i + 1]) > 6;
      if (far) { b.x = B.a[i]; b.y = B.a[i + 1]; b.h = B.a[i + 2]; } else { b.x = A.a[i] + (B.a[i] - A.a[i]) * u; b.y = A.a[i + 1] + (B.a[i + 1] - A.a[i + 1]) * u; b.h = A.a[i + 2] + (B.a[i + 2] - A.a[i + 2]) * u; }
    }
  };
}

// ---------------------------------------------------------------- Eingaben des Gasts beim Gastgeber
// Tasten kommen als Zustand plus Zähler der Tastendrücke: ein kurzes Tippen geht so nicht verloren, auch wenn zwei Pakete zusammen ankommen.
export function makeRemoteInput() {
  const cur = { mx: 0, my: 0, s: 0, a: 0, b: 0, c: 0 }, cnt = [0, 0, 0], seen = [0, 0, 0], last = [0, 0, 0];
  return {
    feed(v) { cur.mx = v[0]; cur.my = v[1]; cur.s = v[2]; cur.a = v[3]; cur.b = v[4]; cur.c = v[5]; cnt[0] = v[6]; cnt[1] = v[7]; cnt[2] = v[8]; },
    // einmal je Rechenschritt
    read() {
      const o = { mx: cur.mx, my: cur.my, s: cur.s, a: cur.a, b: cur.b, c: cur.c }, ks = ['a', 'b', 'c'];
      for (let i = 0; i < 3; i++) { if (cnt[i] !== seen[i]) { seen[i] = cnt[i]; if (!o[ks[i]] && !last[i]) o[ks[i]] = 1; } last[i] = o[ks[i]]; }
      return o;
    },
    reset() { cur.mx = cur.my = cur.s = cur.a = cur.b = cur.c = 0; }
  };
}
