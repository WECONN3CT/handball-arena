// 3D-Darstellung: Halle, Feld, Tore, Zuschauer, Figuren, Ball, Kamera.
import * as THREE from '../lib/three.module.min.js';
import { L, W, GY0, GY1, GC, createMatch } from './sim.js?v=36';
import { SIL, SIL_W } from './logo.js?v=36';

const SKIN = 0xd6a583;
const lerp = (a, b, t) => a + (b - a) * t;
const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
const ease = t => t * t * (3 - 2 * t);
const wrap = a => { while (a > Math.PI) a -= 2 * Math.PI; while (a < -Math.PI) a += 2 * Math.PI; return a; };
const X = x => x - L / 2, Z = y => y - W / 2;

function canvasTex(w, h, draw) {
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  draw(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4;
  return t;
}

// ---------------------------------------------------------------- Figur
// Jede Figur ist ein Körper aus einem Guss: eine Haut über einem Skelett aus 17 Knochen.
// Gelenke knicken dadurch weich, statt dass Einzelteile aneinanderstoßen.

// Name, Elternknochen, Lage relativ zum Elternknochen (Grundhaltung: aufrecht, Arme hängen)
const BONES = [
  ['hips', -1, 0, 0.98, 0], ['spine', 0, 0, 0.12, 0], ['chest', 1, 0, 0.18, 0], ['neck', 2, 0, 0.30, 0], ['head', 3, 0, 0.09, 0],
  ['armL', 2, 0.225, 0.26, 0], ['elbL', 5, 0, -0.29, 0], ['handL', 6, 0, -0.26, 0],
  ['armR', 2, -0.225, 0.26, 0], ['elbR', 8, 0, -0.29, 0], ['handR', 9, 0, -0.26, 0],
  ['legL', 0, 0.095, -0.04, 0], ['kneeL', 11, 0, -0.44, 0], ['footL', 12, 0, -0.42, 0],
  ['legR', 0, -0.095, -0.04, 0], ['kneeR', 14, 0, -0.44, 0], ['footR', 15, 0, -0.42, 0]
];

// Haut: übereinanderliegende Ellipsenringe, die zu Röhren verbunden werden. Jeder Ring hängt an einem oder zwei Knochen.
function buildBody(o) {
  const pal = o.pal, pos = [], col = [], si = [], sw = [], idx = [];
  const one = a => [[a, 1]], two = (a, b, t) => [[a, 1 - t], [b, t]];
  // ring: [y, rx, rz, Gewichte, Farbe (Name oder Funktion aus Winkel und Höhe), zVersatz]
  function loft(rings, seg, cx) {
    const base = pos.length / 3, n = rings.length;
    for (const r of rings) for (let i = 0; i < seg; i++) {
      const a = i / seg * Math.PI * 2, ca = Math.cos(a), sa = Math.sin(a);
      pos.push(cx + ca * r[1], r[0], (r[5] || 0) + sa * r[2]);
      const c = pal[typeof r[4] === 'function' ? r[4](ca, sa, r[0]) : r[4]]; col.push(c.r, c.g, c.b);
      const w = r[3]; si.push(w[0][0], w[1] ? w[1][0] : 0, 0, 0); sw.push(w[0][1], w[1] ? w[1][1] : 0, 0, 0);
    }
    for (let j = 0; j < n - 1; j++) for (let i = 0; i < seg; i++) { const a = base + j * seg + i, b = base + j * seg + (i + 1) % seg, c = a + seg, d = b + seg; idx.push(a, c, b, b, c, d); }
    for (const top of [0, 1]) {
      const r = rings[top ? n - 1 : 0], c0 = pos.length / 3, rb = base + (top ? n - 1 : 0) * seg;
      pos.push(cx, r[0], r[5] || 0); const c = pal[typeof r[4] === 'function' ? r[4](0, 0, r[0]) : r[4]]; col.push(c.r, c.g, c.b);
      const w = r[3]; si.push(w[0][0], w[1] ? w[1][0] : 0, 0, 0); sw.push(w[0][1], w[1] ? w[1][1] : 0, 0, 0);
      for (let i = 0; i < seg; i++) { const a = rb + i, b = rb + (i + 1) % seg; if (top) idx.push(c0, b, a); else idx.push(c0, a, b); }
    }
  }
  // Trikot: Seitenstreifen, je nach Verein dazu Brustring oder farbige Schulterpartie, vorn ein V-Ausschnitt
  const pat = o.pat || 0;
  const jersey = (ca, sa, y) => (y > 1.56 && sa > 0.55 && Math.abs(ca) < 0.6 ? 'skin' : y > 1.595 ? 'trim' : Math.abs(ca) > 0.93 && y < 1.5 ? 'trim'
    : pat === 1 && y > 1.27 && y < 1.37 ? 'trim' : pat === 2 && y > 1.49 ? 'trim' : 'jersey');
  const shorts = ca => (Math.abs(ca) > 0.95 ? 'jersey' : 'shorts');
  loft([
    [0.81, 0.05, 0.07, one(0), 'shorts'], [0.85, 0.115, 0.092, one(0), 'shorts'], [0.9, 0.152, 0.106, one(0), 'shorts'], [0.95, 0.168, 0.116, one(0), shorts], [1.0, 0.173, 0.12, one(0), shorts], [1.04, 0.17, 0.116, two(0, 1, 0.3), shorts], [1.07, 0.166, 0.112, two(0, 1, 0.5), 'shorts'],
    [1.07, 0.171, 0.117, two(0, 1, 0.5), 'jersey'], [1.11, 0.158, 0.108, two(0, 1, 0.8), jersey], [1.16, 0.151, 0.103, one(1), jersey], [1.22, 0.157, 0.106, two(1, 2, 0.3), jersey], [1.2699, 0.167, 0.11, two(1, 2, 0.55), jersey], [1.2701, 0.167, 0.11, two(1, 2, 0.55), jersey], [1.28, 0.169, 0.111, two(1, 2, 0.6), jersey],
    [1.34, 0.183, 0.119, one(2), jersey, 0.008], [1.3699, 0.189, 0.1215, one(2), jersey, 0.01], [1.3701, 0.189, 0.1215, one(2), jersey, 0.01], [1.4, 0.195, 0.124, one(2), jersey, 0.012], [1.46, 0.203, 0.121, one(2), jersey, 0.008], [1.4899, 0.2037, 0.1155, one(2), jersey, 0.004], [1.4901, 0.2037, 0.1155, one(2), jersey, 0.004], [1.51, 0.204, 0.112, one(2), jersey, 0.002], [1.545, 0.192, 0.1, one(2), jersey],
    [1.572, 0.14, 0.086, two(2, 3, 0.3), jersey], [1.592, 0.092, 0.074, two(2, 3, 0.5), jersey], [1.606, 0.063, 0.063, one(3), jersey],
    [1.606, 0.053, 0.056, one(3), 'skin'], [1.64, 0.05, 0.054, two(3, 4, 0.4), 'skin'], [1.68, 0.05, 0.055, two(3, 4, 0.7), 'skin']
  ], 20, 0);
  for (const s of [1, -1]) {
    const A = s > 0 ? 5 : 8, E = A + 1, H = A + 2, fore = s < 0 ? 'foreR' : 'fore', X0 = s * 0.225;
    loft([
      [0.805, 0.011, 0.024, one(H), 'hand'], [0.84, 0.017, 0.04, one(H), 'hand'], [0.895, 0.02, 0.046, one(H), 'hand'], [0.945, 0.021, 0.042, one(H), 'hand'], [0.978, 0.026, 0.031, two(E, H, 0.6), 'hand'],
      [0.99, 0.028, 0.03, two(E, H, 0.4), fore], [1.03, 0.032, 0.034, one(E), fore], [1.1, 0.041, 0.043, one(E), fore], [1.17, 0.047, 0.048, one(E), fore], [1.215, 0.044, 0.045, two(A, E, 0.75), fore],
      [1.25, 0.041, 0.042, two(A, E, 0.5), 'arm'], [1.285, 0.045, 0.046, two(A, E, 0.25), 'arm'], [1.34, 0.053, 0.054, one(A), 'arm'], [1.385, 0.052, 0.053, one(A), 'arm'],
      [1.385, 0.058, 0.059, one(A), 'trim'], [1.4, 0.058, 0.06, one(A), 'trim'], [1.4, 0.058, 0.06, one(A), 'jersey'], [1.45, 0.061, 0.063, one(A), 'jersey'], [1.505, 0.068, 0.07, one(A), 'jersey'],
      [1.55, 0.063, 0.066, two(2, A, 0.7), 'jersey'], [1.582, 0.046, 0.05, two(2, A, 0.5), 'jersey'], [1.6, 0.024, 0.027, two(2, A, 0.4), 'jersey']
    ], 14, X0);
    // Daumen
    loft([[0.87, 0.007, 0.008, one(H), 'hand', 0.052], [0.9, 0.011, 0.012, one(H), 'hand', 0.05], [0.935, 0.012, 0.014, one(H), 'hand', 0.042], [0.955, 0.012, 0.014, one(H), 'hand', 0.03]], 6, X0);
    const Lg = s > 0 ? 11 : 14, K = Lg + 1, F = Lg + 2;
    const shoe = (ca, sa) => (Math.abs(ca) > 0.8 && sa > -0.3 && sa < 0.55 ? 'white' : 'shoe');
    loft([
      [0.0, 0.047, 0.128, one(F), 'white', 0.052], [0.02, 0.049, 0.132, one(F), 'white', 0.052], [0.02, 0.049, 0.132, one(F), 'shoe', 0.052], [0.045, 0.049, 0.126, one(F), shoe, 0.05], [0.075, 0.045, 0.098, one(F), shoe, 0.034],
      [0.1, 0.04, 0.058, two(K, F, 0.6), 'shoe', 0.012], [0.115, 0.036, 0.04, two(K, F, 0.3), 'sock'], [0.19, 0.039, 0.043, one(K), 'sock'], [0.245, 0.044, 0.049, one(K), 'sock', -0.003], [0.245, 0.045, 0.05, one(K), 'white', -0.003],
      [0.265, 0.046, 0.052, one(K), 'white', -0.004], [0.265, 0.046, 0.052, one(K), 'leg', -0.004], [0.33, 0.053, 0.06, one(K), 'leg', -0.01], [0.39, 0.055, 0.062, one(K), 'leg', -0.011], [0.45, 0.049, 0.053, one(K), 'leg', -0.004],
      [0.48, 0.05, 0.054, two(Lg, K, 0.7), 'knee'], [0.51, 0.054, 0.057, two(Lg, K, 0.4), 'knee'], [0.545, 0.057, 0.06, one(Lg), 'leg'], [0.61, 0.066, 0.07, one(Lg), 'leg', 0.004], [0.68, 0.075, 0.079, one(Lg), 'leg', 0.006], [0.745, 0.08, 0.084, one(Lg), 'leg', 0.004],
      [0.745, 0.089, 0.094, one(Lg), 'jersey'], [0.762, 0.09, 0.095, one(Lg), 'jersey'], [0.762, 0.09, 0.095, one(Lg), 'shorts'], [0.86, 0.099, 0.1, one(Lg), 'shorts'], [0.93, 0.094, 0.099, two(0, Lg, 0.5), 'shorts']
    ], 14, s * 0.095);
  }
  // Kopf: Kinn, Kiefer, Schädel. Frisur: 0 kurz, 1 sehr kurz, 2 länger oben, 3 Dutt, 4 Stirnband. Dazu bei manchen ein Bart.
  const st = o.style, big = st === 2 ? 1.09 : 1;
  const hair = (ca, sa, y) => (st === 4 && y > 1.815 && y < 1.85 ? 'trim' : y > 1.86 || (sa < -0.15 && y > 1.715) || (sa < 0.5 && y > 1.83) || (Math.abs(ca) > 0.9 && y > 1.77) ? 'hair'
    : o.beard && y < 1.725 && sa > -0.25 ? 'beard' : 'skin');
  const hd = [[1.655, 0.03, 0.036, one(4), hair, 0.03], [1.675, 0.056, 0.066, one(4), hair, 0.024], [1.7, 0.075, 0.086, one(4), hair, 0.018], [1.73, 0.087, 0.098, one(4), hair, 0.013], [1.765, 0.094, 0.106, one(4), hair, 0.012],
    [1.8, 0.098, 0.11, one(4), hair, 0.012], [1.835, 0.096 * big, 0.108 * big, one(4), hair, 0.012], [1.865, 0.087 * big, 0.098 * big, one(4), hair, 0.012], [1.89, 0.067 * big, 0.076 * big, one(4), hair, 0.012], [1.908, 0.036 * big, 0.042 * big, one(4), hair, 0.012]];
  if (st === 2) hd.push([1.932, 0.022, 0.03, one(4), 'hair', 0.022]);
  loft(hd, 18, 0);
  // Gesicht nur angedeutet: Augen, Brauen, Nase, Mund, Ohren
  const dot = (x, y, z, rx, rz, c, sy) => loft([[y - sy, rx * 0.35, rz * 0.35, one(4), c, z], [y, rx, rz, one(4), c, z], [y + sy, rx * 0.35, rz * 0.35, one(4), c, z]], 6, x);
  for (const sg of [1, -1]) {
    dot(sg * 0.037, 1.797, 0.113, 0.0105, 0.0105, 'white', 0.008); dot(sg * 0.037, 1.797, 0.119, 0.0062, 0.0062, 'dark', 0.006);
    dot(sg * 0.038, 1.815, 0.114, 0.017, 0.008, 'hair', 0.0035); dot(sg * 0.1, 1.785, 0.012, 0.012, 0.02, 'skin', 0.026);
  }
  dot(0, 1.768, 0.124, 0.013, 0.014, 'skin', 0.02); dot(0, 1.727, 0.113, 0.022, 0.008, 'lip', 0.004);
  if (st === 3) loft([[1.83, 0.018, 0.018, one(4), 'hair', -0.112], [1.865, 0.04, 0.04, one(4), 'hair', -0.112], [1.9, 0.018, 0.018, one(4), 'hair', -0.112]], 8, 0);
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  g.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(si, 4)); g.setAttribute('skinWeight', new THREE.Float32BufferAttribute(sw, 4));
  g.setIndex(idx); g.computeVertexNormals();
  return g;
}

const G = {};
const bodyM = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.62, metalness: 0 });
const blobM = new THREE.MeshBasicMaterial({ color: 0x000000, transparent: true, opacity: 0.38, depthWrite: false });

// Äußere Merkmale je Spieler: frei erfunden und aus Name und Nummer abgeleitet, keine Nachbildung echter Personen
const HAIRS = [0x1c1714, 0x2e221a, 0x4a3524, 0x8a6a3c, 0xb9975a, 0x6b3a22];
const SHOES = [0x15171c, 0xf2f2f2, 0xd8ff2a, 0xff5a2a, 0x2a7bff, 0xf2f2f2, 0x15171c];
function looks(p) {
  let h = ((p.num | 0) * 131 + 7) >>> 0; const s = p.full || p.name || '';
  for (let i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) >>> 0;
  const fix = globalThis.__lookFix ? globalThis.__lookFix(p) : null;
  return Object.assign({ hair: HAIRS[h % 6], style: (h >>> 3) % 5, shoe: SHOES[(h >>> 6) % 7], sleeve: (h >>> 9) % 5 === 0, pad: (h >>> 14) % 4 === 0, beard: (h >>> 23) % 4 === 0, tone: (h >>> 26) % 4, bald: (h >>> 28) % 7 === 0, tall: 0.975 + ((h >>> 17) % 7) / 100, wide: 0.97 + ((h >>> 20) % 7) / 100 }, fix);
}

// Posen. Kanäle: Schulter (sx Pendeln vor/zurück, sz Abspreizen, sp den abgespreizten Arm nach vorn führen, sy Drehung um die Armachse), Ellbogen (el), Hüfte (hx, hz), Knie (kn),
// dazu Rumpf: lean (vor), twist (Drehung), bend (zur Seite), pitch (ganzer Körper kippt nach vorn), roll, hipY.
const REST = { hipY: 0, pitch: 0, roll: 0, lean: 0.05, twist: 0, bend: 0, head: 0, nod: 0, lsx: 0, lsy: 0, lsz: 0.1, lsp: 0, lel: -0.2, rsx: 0, rsy: 0, rsz: -0.1, rsp: 0, rel: -0.2, lhx: 0, lhz: 0, lkn: 0, lft: 0, rhx: 0, rhz: 0, rkn: 0, rft: 0 };
const POSE = {
  // Sprung- und Schlagwurf: Ausholen mit hohem Ellbogen, Ball hinter dem Kopf, Gegenarm zeigt zum Tor
  windOver: { rsz: -1.5, rsp: -0.5, rsy: -2.05, rsx: 0, rel: -1.6, twist: -0.8, lean: -0.12, lsx: 0, lsz: 1.25, lsp: 1.25, lel: -0.25, head: 0.5 },
  relOver: { rsz: -1.25, rsp: 1.15, rsy: -0.35, rsx: 0, rel: -0.25, twist: 0.8, lean: 0.42, lsx: 0.4, lsz: 0.2, lsp: 0, lel: -1.2, head: -0.3 },
  // Hüftwurf: Arm seitlich tief, Körper weicht zur Gegenseite aus, Ball geht auf Hüfthöhe am Block vorbei
  windHip: { rsz: -0.85, rsp: -0.95, rsy: 0, rsx: 0, rel: -0.35, twist: -0.7, lean: 0.22, bend: 0.4, hipY: -0.14, lsx: -0.5, lsz: 0.5, lel: -0.9, lkn: 0.5, rkn: 0.6, lhx: -0.45, rhx: 0.25, head: 0.4 },
  relHip: { rsz: -0.95, rsp: 1.3, rsy: 0, rsx: 0, rel: -0.15, twist: 0.7, lean: 0.3, bend: 0.32, hipY: -0.1, lsx: 0.4, lsz: 0.3, lel: -1.0, lkn: 0.55, rkn: 0.3, lhx: -0.5, rhx: 0.35 },
  // Schlagwurf aus dem Stand: Stemmschritt mit dem linken Bein
  stemm: { lhx: -0.55, lkn: 0.25, rhx: 0.4, rkn: 0.55, hipY: -0.05 },
  // Schlagwurf seitlich am Block vorbei. Side: auf der Wurfarmseite, Arm weit außen auf Schulterhöhe, Rumpf kippt mit.
  // Lean: auf der anderen Seite, der Oberkörper knickt weit zur Gegenhand ab, der Arm kommt über den Kopf.
  windSide: { rsz: -1.5, rsp: -0.95, rsy: -0.5, rsx: 0, rel: -0.5, twist: -0.9, lean: 0.02, bend: -0.34, roll: -0.16, lsx: 0, lsz: 0.9, lsp: 1.0, lel: -0.5, head: 0.55, hipY: -0.08 },
  relSide: { rsz: -1.35, rsp: 1.1, rsy: 0, rsx: 0, rel: -0.1, twist: 0.9, lean: 0.26, bend: -0.4, roll: -0.2, lsx: 0.4, lsz: 0.25, lsp: 0, lel: -1.15, head: -0.35, hipY: -0.1 },
  windLean: { rsz: -2.35, rsp: -0.35, rsy: -1.9, rsx: 0, rel: -1.35, twist: -0.6, lean: 0, bend: 0.42, roll: 0.2, lsx: -0.2, lsz: 0.55, lsp: 0.3, lel: -1.0, head: 0.3, hipY: -0.08 },
  relLean: { rsz: -2.2, rsp: 0.95, rsy: -0.5, rsx: 0, rel: -0.2, twist: 0.65, lean: 0.3, bend: 0.5, roll: 0.24, lsx: 0.3, lsz: 0.3, lsp: 0, lel: -1.2, head: -0.2, hipY: -0.1 },
  // Absprung vom linken Bein: es hängt lang nach unten, das rechte ist im Knie nach hinten angewinkelt
  jump: { lhx: 0.42, lkn: 0.28, rhx: -0.5, rkn: 1.75, lhz: 0.05, rhz: -0.12, lft: 0.5, rft: 0.4 },
  pass: { rsx: 0, rsz: -1.0, rsp: 1.25, rsy: -0.7, rel: -0.3, twist: 0.5, lean: 0.28, lsx: 0.4, lel: -0.8 },
  passF: { rsx: 0.1, rsz: -0.45, rsp: 1.5, rsy: 0, rel: -0.35, twist: 0.7, lean: 0.34, lsx: 0.5, lel: -0.9 },
  clap: { lsx: -1.15, rsx: -1.15, lsz: -0.25, rsz: 0.25, lel: -1.0, rel: -1.0, lean: 0.05, twist: 0 },
  hips: { lsz: 0.42, rsz: -0.42, lel: -1.9, rel: -1.9, lsx: 0.32, rsx: 0.32 },
  swipe: { lean: 0.5, hipY: -0.12, rsx: -1.2, rsz: -0.2, rel: -0.25, lsx: -0.9, lel: -0.5, lkn: 0.5, rkn: 0.7, lhx: -0.6, rhx: 0.2 },
  catch: { lsx: -1.25, rsx: -1.25, lsz: 0.2, rsz: -0.2, lel: -0.55, rel: -0.55 },
  block: { lsz: 2.9, rsz: -2.9, lel: 0, rel: 0, lsx: -0.12, rsx: -0.12, lean: 0, head: 0 },
  prone: { pitch: 1.32, lsx: -2.6, rsx: -2.6, lsz: 0.3, rsz: -0.3, lel: -0.3, rel: -0.3, lean: -0.2, lhx: 0.1, rhx: 0.1, lkn: 0.2, rkn: 0.5 },
  stun: { lean: 0.6, hipY: -0.1, lsz: 0.55, rsz: -0.55, lkn: 0.4, rkn: 0.4, lhx: -0.3, rhx: -0.3 },
  cheer: { lsz: 2.5, rsz: -2.5, lel: -0.3, rel: -0.3, lean: -0.08, lsx: 0, rsx: 0, twist: 0 },
  // Zumachen: tief, Arme nehmen den Gegenspieler vor der Brust auf
  clinch: { lean: 0.3, hipY: -0.13, lsx: -1.2, rsx: -1.2, lsz: 0.5, rsz: -0.5, lel: -0.85, rel: -0.85, lkn: 0.7, rkn: 0.75, lhx: -0.6, rhx: -0.15, lhz: 0.22, rhz: -0.22, head: 0 },
  push: { lsx: -1.45, rsx: -1.45, lel: -0.15, rel: -0.15, lsz: 0.25, rsz: -0.25, lean: 0.25, lhx: -0.5, rkn: 0.4 },
  sad: { lean: 0.28, nod: 0.5, lsz: 0.4, rsz: -0.4, lel: -1.9, rel: -1.9, lsx: 0.35, rsx: 0.35, hipY: -0.03, head: 0 },
  // Torwart: Hampelmann bei Würfen auf den Körper, dazu Paraden zur rechten Seite in drei Höhen (links wird gespiegelt)
  gkX: { hipY: 0.18, lsz: 2.3, rsz: -2.3, lel: -0.05, rel: -0.05, lsx: -0.1, rsx: -0.1, lhz: 0.75, rhz: -0.75, lkn: 0.1, rkn: 0.1, lhx: 0, rhx: 0, lean: 0 },
  gkHigh: { roll: 0.38, hipY: 0.22, bend: -0.25, rsz: -2.8, rel: -0.05, rsx: -0.1, lsz: 1.4, lel: -0.4, rhz: -0.5, rkn: 0.1, rhx: 0, lkn: 0.5, lhx: -0.2, lhz: 0.1, lean: 0 },
  gkMid: { roll: 0.55, hipY: 0.05, bend: -0.3, rsz: -1.8, rel: -0.05, rsx: -0.1, lsz: 1.0, lel: -0.3, rhz: -1.25, rkn: 0.1, rhx: -0.1, lkn: 0.35, lhx: 0, lhz: 0.05, lean: 0 },
  gkLow: { roll: 0.3, hipY: -0.42, bend: -0.35, rsz: -0.75, rel: -0.1, rsx: -0.2, lsz: 0.9, lel: -0.5, rhz: -1.35, rkn: 0.05, rhx: -0.1, lkn: 1.5, lhx: -0.5, lhz: 0.3, lean: 0.1 },
  fist: { rsz: -2.6, rsp: 0.4, rsy: -1.5, rel: -1.3, lsz: 0.3, lel: -1.5, lsx: -0.4, lean: -0.1, twist: 0 }
};

// Pose spiegeln: rechts und links tauschen, seitliche Winkel umkehren
function mirror(pose) {
  const o = {};
  for (const k in pose) {
    const v = pose[k], c = k[0], r = k.slice(1);
    if (k === 'roll' || k === 'bend' || k === 'twist' || k === 'head') o[k] = -v;
    else if ((c === 'l' || c === 'r') && k !== 'lean' && k !== 'roll') { const m = (c === 'l' ? 'r' : 'l') + r; o[m] = r === 'sz' || r === 'hz' ? -v : v; }
    else o[k] = v;
  }
  return o;
}
for (const k of ['gkHigh', 'gkMid', 'gkLow']) POSE[k + 'L'] = mirror(POSE[k]);

const _qa = new THREE.Quaternion(), _qb = new THREE.Quaternion(), AX = new THREE.Vector3(1, 0, 0), AY = new THREE.Vector3(0, 1, 0), AZ = new THREE.Vector3(0, 0, 1);
// Schulter: erst um die Armachse drehen, dann abspreizen, dann nach vorn führen, zuletzt pendeln
function armQ(bone, sx, sp, sz, sy) {
  _qa.setFromAxisAngle(AX, sx).multiply(_qb.setFromAxisAngle(AY, sp)).multiply(_qb.setFromAxisAngle(AZ, sz)).multiply(_qb.setFromAxisAngle(AY, sy));
  bone.quaternion.copy(_qa);
}

class Figure {
  constructor(kit, p) {
    const lk = looks(p), C = c => new THREE.Color(c);
    const pal = { jersey: C(kit.main), trim: C(kit.trim), shorts: C(kit.pants || kit.trim), skin: C(SKIN), hair: C(lk.hair), shoe: C(lk.shoe), white: C(0xf1f1f1), dark: C(0x15171c), sock: C(kit.pants ? kit.pants : kit.trim) };
    if (lk.style === 1) pal.hair = pal.skin.clone().lerp(pal.hair, 0.6);
    pal.leg = kit.pants ? C(kit.pants) : pal.skin; pal.knee = lk.pad || p.gk ? pal.dark : pal.leg; pal.arm = p.gk ? pal.jersey : pal.skin;
    pal.fore = p.gk ? pal.jersey : pal.skin; pal.foreR = p.gk ? pal.jersey : lk.sleeve ? pal.dark : pal.skin; pal.hand = p.gk ? pal.dark : pal.skin;
    pal.lip = pal.skin.clone().multiplyScalar(0.72); pal.beard = pal.skin.clone().lerp(C(lk.hair), 0.55);
    let kh = 0; for (const ch of String(kit.main)) kh = (kh * 31 + ch.charCodeAt(0)) >>> 0;
    this.kit = kit; this.root = new THREE.Group(); this.tilt = new THREE.Group(); this.root.add(this.tilt);
    const w = p.gk ? 1.04 : [0.95, 1.03, 1, 1.03, 0.95, 1.12][p.role], h = p.gk ? 1.04 : p.role === 5 ? 1.03 : (p.role === 0 || p.role === 4) ? 0.96 : 1.02;
    this.root.scale.set(0.985 * w * lk.wide, 1.075 * h * lk.tall, 0.985 * w * lk.wide);
    // Rückennummer und Name
    if (!G.plate) { G.plate = new THREE.PlaneGeometry(0.3, 0.3); G.blob = new THREE.CircleGeometry(0.42, 20); }
    this.plateTex = canvasTex(128, 128, (c) => {
      c.textAlign = 'center'; c.fillStyle = kit.num;
      c.font = '700 20px "Arial Narrow", Arial, sans-serif';
      let nm = p.name.toUpperCase(); if (nm.length > 11) nm = nm.slice(0, 10) + '.';
      c.fillText(nm, 64, 26, 120);
      c.font = '800 78px "Arial Narrow", Arial, sans-serif'; c.fillText(String(p.num), 64, 100);
    });
    this.build(kit, p, lk, pal, p.gk ? 0 : kh % 3);
    this.blob = new THREE.Mesh(G.blob, blobM); this.blob.rotation.x = -Math.PI / 2; this.blob.position.y = 0.012;
    this.phase = Math.random() * 6; this.px = null; this.pz = null; this.pf = p.face; this.ps = 0; this.turn = 0; this.accel = 0; this.land = 0; this.air = false;
    this.c = Object.assign({}, REST); this.t = Object.assign({}, REST); this.v = {}; for (const key in REST) this.v[key] = 0;
  }
  // Körper aus eigenen Ringen (Reserve, falls das 3D-Modell nicht geladen werden kann)
  build(kit, p, lk, pal, pat) {
    this.geo = buildBody({ pal, style: lk.style, beard: lk.beard, pat });
    this.bones = BONES.map(b => { const o = new THREE.Bone(); o.name = b[0]; o.position.set(b[2], b[3], b[4]); return o; });
    BONES.forEach((b, i) => { if (b[1] >= 0) this.bones[b[1]].add(this.bones[i]); });
    const mesh = this.mesh = new THREE.SkinnedMesh(this.geo, bodyM);
    mesh.add(this.bones[0]); mesh.updateMatrixWorld(true); mesh.bind(new THREE.Skeleton(this.bones));
    mesh.frustumCulled = false; mesh.castShadow = true; this.tilt.add(mesh);
    const pm = this.plateMat = new THREE.MeshBasicMaterial({ map: this.plateTex, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2 });
    const back = new THREE.Mesh(G.plate, pm); back.position.set(0, 0.11, -0.129); back.rotation.y = Math.PI; this.bones[2].add(back);
    const front = new THREE.Mesh(G.plate, pm); front.position.set(0, 0.14, 0.145); front.scale.setScalar(0.5); this.bones[2].add(front);
  }
  dispose() { this.geo.dispose(); this.mesh.skeleton.dispose(); this.plateTex.dispose(); this.plateMat.dispose(); }
  apply(C) {
    const B = this.bones;
    B[0].position.y = 0.98 + C.hipY;
    B[1].rotation.set(C.lean * 0.5, C.twist * 0.45, C.bend * 0.5); B[2].rotation.set(C.lean * 0.5, C.twist * 0.55, C.bend * 0.5);
    B[4].rotation.set(-C.lean * 0.6 - C.pitch * 0.5 + C.nod, C.head - C.twist, 0);
    armQ(B[5], C.lsx, -C.lsp, C.lsz, -C.lsy); B[6].rotation.x = C.lel; armQ(B[8], C.rsx, C.rsp, C.rsz, C.rsy); B[9].rotation.x = C.rel;
    B[11].rotation.set(C.lhx, 0, C.lhz); B[12].rotation.x = C.lkn; B[14].rotation.set(C.rhx, 0, C.rhz); B[15].rotation.x = C.rkn;
    // Füße bleiben beim Stehen und Laufen annähernd waagerecht
    B[13].rotation.x = -(C.lhx + C.lkn) * 0.7 + C.lft; B[16].rotation.x = -(C.rhx + C.rkn) * 0.7 + C.rft;
  }

  // Mitte der Wurfhand in Weltkoordinaten (dort liegt der Ball, solange er gehalten wird)
  hand(v, both) {
    this.root.updateMatrixWorld(true);
    this.bones[10].localToWorld(v.set(0.03, -0.13, 0.04));
    if (both) { const u = new THREE.Vector3(); this.bones[7].localToWorld(u.set(-0.03, -0.13, 0.04)); v.lerp(u, 0.5); }
    return v;
  }

  update(S, p, dt, time, ext) {
    const T = this.t, b = S.ball, mix = (pose, k) => { for (const key in pose) T[key] += (pose[key] - T[key]) * k; };
    Object.assign(T, REST);
    const wx = X(p.x + p.vx * ext), wz = Z(p.y + p.vy * ext);
    const moved = this.px === null ? 0 : Math.hypot(wx - this.px, wz - this.pz);
    this.px = wx; this.pz = wz;
    const speed = Math.hypot(p.vx, p.vy), k = clamp(speed / 6.3, 0, 1.25);
    // Bewegung relativ zur Blickrichtung: vorwärts, rückwärts oder seitlich
    const cf = Math.cos(p.face), sf = Math.sin(p.face);
    const vf = clamp((p.vx * cf + p.vy * sf) / 6.3, -1, 1.25), vs = clamp((-p.vx * sf + p.vy * cf) / 6.3, -1, 1);
    const fw = Math.abs(vf), sd = Math.abs(vs), dir = vf < -0.12 ? -0.7 : 1;
    if (dt > 0) {
      const q = Math.min(1, dt * 8);
      this.turn += (clamp(wrap(p.face - this.pf) / dt, -9, 9) - this.turn) * q;
      this.accel += (clamp((speed - this.ps) / dt, -30, 30) - this.accel) * q;
      this.land = Math.max(0, this.land - dt);
      if (this.air && p.jumpT <= 0 && p.prone <= 0) this.land = 0.22;
    }
    this.pf = p.face; this.ps = speed; this.air = p.jumpT > 0;
    // Schrittlänge wächst mit dem Tempo: im Gehen kurze, im Lauf lange Schritte (ein Doppelschritt gut 3,5 m)
    this.phase += moved * (lerp(3.3, 1.75, clamp(speed / 6, 0, 1)) + 0.9 * sd);
    const s = Math.sin(this.phase), co = Math.cos(this.phase);
    const held = b.state === 'held' && b.holder === p.id;
    const benched = p.out > 0, defending = S.poss !== p.team && !p.gk && S.phase !== 'goal' && !benched;
    // Grundbewegung: Stand, Lauf, Rückwärtslauf, Seitschritt
    const amp = p.sprint ? 1.15 : 1;
    T.hipY = -0.035 * k + Math.abs(s) * 0.065 * k * amp + Math.sin(time * 2 + p.id) * 0.006;
    T.roll = clamp(this.turn * 0.03 * k, -0.22, 0.22);
    T.lean = 0.05 + 0.26 * fw * (vf > 0 ? 1 : -0.35) + clamp(this.accel * 0.007, -0.12, 0.16);
    T.twist = -s * 0.26 * fw; T.bend = s * 0.05 * fw;
    T.lhx = -(s * 0.95 + 0.12) * fw * dir * amp; T.rhx = (s * 0.95 - 0.12) * fw * dir * amp;
    // Fuß rollt ab: vorn setzt die Ferse auf (Zehen hoch), hinten drückt der Ballen ab (Zehen runter)
    T.lft = fw * (-0.3 * Math.max(0, s) + 0.65 * Math.max(0, -s)); T.rft = fw * (-0.3 * Math.max(0, -s) + 0.65 * Math.max(0, s));
    T.lkn = fw * (0.22 + 1.35 * Math.max(0, co * dir)) + sd * (0.3 + 0.25 * Math.abs(s)); T.rkn = fw * (0.22 + 1.35 * Math.max(0, -co * dir)) + sd * (0.3 + 0.25 * Math.abs(s));
    T.lhz = sd * (0.08 + 0.3 * (0.5 + 0.5 * s)); T.rhz = -sd * (0.08 + 0.3 * (0.5 - 0.5 * s));
    T.lsx = s * 1.0 * fw * amp; T.rsx = -s * 1.0 * fw * amp; T.lsz = 0.1 + sd * 0.25; T.rsz = -0.1 - sd * 0.25;
    // Ellbogen: im Lauf gut gebeugt, beim Vorschwung etwas mehr
    T.lel = -(0.2 + 1.2 * Math.min(1, k) + 0.3 * fw * Math.max(0, -s)); T.rel = -(0.2 + 1.2 * Math.min(1, k) + 0.3 * fw * Math.max(0, s));
    if (!p.gk && !held) T.head = -clamp(wrap(Math.atan2(b.y - p.y, b.x - p.x) - p.face), -0.9, 0.9);
    if (defending && k < 0.9) {
      // Abwehrhaltung: tief, Arme breit, bei Wurfgefahr Hände hoch
      const d = 1 - k * 0.8, hs = b.state === 'held' ? S.players[b.holder] : null, near = hs && Math.hypot(hs.x - p.x, hs.y - p.y) < 3.2;
      T.hipY -= 0.11 * d; T.lhx -= 0.45 * d; T.rhx -= 0.45 * d; T.lkn += 0.85 * d; T.rkn += 0.85 * d; T.lhz += 0.16 * d; T.rhz -= 0.16 * d; T.lean = 0.2;
      T.lsz = lerp(T.lsz, near ? 1.9 : 0.8, d); T.rsz = lerp(T.rsz, near ? -1.9 : -0.8, d); T.lel = near ? -0.9 : -1.05; T.rel = T.lel; if (!near) { T.lsx = lerp(T.lsx, -0.35, d); T.rsx = lerp(T.rsx, -0.35, d); }
    }
    if (held && !p.gk) { T.rsx = -0.7; T.rsz = -0.25; T.rel = -1.5; T.twist *= 0.4; }
    if (p.drib) { const hn = clamp((b.h - 0.13) / 0.9, 0, 1); T.rsx = -0.25 - 0.55 * hn; T.rsz = -0.3; T.rel = -0.25 - 0.9 * hn; T.lean += 0.1; T.lsz = 0.5; T.lel = -0.95; T.hipY -= 0.03; }
    if (b.state === 'pass' && b.target === p.id && b.t > b.dur * 0.3) { mix(POSE.catch, 1); T.twist = -clamp(wrap(Math.atan2(b.y - p.y, b.x - p.x) - p.face), -0.8, 0.8) * 0.8; T.lean += 0.08; }
    if (p.lunge > 0 && !held) mix(POSE.swipe, 0.8);
    if (p.swipe > 0 && !held) { mix(POSE.swipe, 1); const u = ease(clamp(1 - p.swipe / 0.3, 0, 1)); T.rsx = lerp(-1.65, -0.8, u); T.rsz = lerp(-1.05, 0.5, u); T.rel = lerp(-0.95, -0.1, u); T.twist = lerp(-0.6, 0.7, u); T.lean = 0.5; }
    if (p.feint > 0) {
      // Finte: erst tief in den Täuschschritt, dann explosiv zur anderen Seite. Beim Überzieher geht der Ball mit gestrecktem Arm über den Abwehrspieler.
      const sgn = (-Math.sin(p.face) * p.vx + Math.cos(p.face) * p.vy) > 0 ? 1 : -1, go = p.feint < 0.27;
      T.roll = (go ? 0.44 : 0.3) * sgn; T.bend = -0.28 * sgn; T.hipY -= go ? 0.11 : 0.17; T.lkn += 0.5; T.rkn += 0.5; T.lean += go ? 0.2 : 0.05;
      if (sgn > 0) { T.lhz += 0.45; T.rkn += 0.25; } else { T.rhz -= 0.45; T.lkn += 0.25; }
      if (held && p.fkind === 'over') {
        if (go) { T.rsz = -2.75; T.rsp = 0.25; T.rel = -0.4; T.rsx = 0; T.rsy = -0.6; T.twist = 0.5 * sgn; T.lsz = 0.95; T.lel = -1.0; }
        else { T.rsz = -1.4; T.rsp = 0.55; T.rel = -0.55; T.rsx = 0; }
      }
    } else if (p.burst > 0 && held) T.lean += 0.08;
    if (held && p.clamp > 0 && !p.shot) { T.lean -= 0.14; T.hipY -= 0.07; T.twist += 0.4; T.rsz = -0.55; T.rsx = 0.35; T.rel = -1.7; T.lsx = -0.9; T.lel = -1.1; T.lkn += 0.3; T.rkn += 0.3; }
    if (p.clinch > 0 && !held) mix(POSE.clinch, 1);
    if (p.gk) {
      // Grundstellung; droht ein Wurf, geht der Torwart tiefer, nimmt die Arme hoch und federt auf den Fußballen
      const rdy = p.ready ? 1 : 0, bob = rdy * Math.abs(Math.sin(time * 9 + p.id)) * 0.035;
      T.hipY -= 0.08 + 0.05 * rdy - bob; T.lhx -= 0.3; T.rhx -= 0.3; T.lkn += 0.6 + 0.2 * rdy; T.rkn += 0.6 + 0.2 * rdy; T.lean = 0.12 + 0.08 * rdy; T.lhz = 0.24; T.rhz = -0.24; T.twist = 0;
      T.lsz = rdy ? 2.15 : 1.55; T.rsz = -T.lsz; T.lel = -0.35; T.rel = -0.35; T.lsx = -0.2; T.rsx = -0.2;
      if (held) { T.lsz = 0.45; T.rsz = -0.45; T.lsx = -1.0; T.rsx = -1.0; T.lel = -1.2; T.rel = -1.2; }
      else if (p.saveT > 0) {
        const right = Math.cos(p.face) * p.dive > 0, nm = ['gkLow', 'gkMid', 'gkHigh'][p.saveH] || 'gkMid';
        mix(p.dive ? POSE[nm + (right ? '' : 'L')] : POSE.gkX, clamp((0.8 - p.saveT) / 0.08, 0, 1) * clamp(p.saveT / 0.2, 0, 1));
      }
    }
    if (p.push > 0 && !held) mix(POSE.push, 1);
    if (p.bump > 0 && held) { T.lean -= 0.22; T.hipY -= 0.05; T.twist += 0.3; }
    if (p.sprint) T.lean += 0.1;
    if (k < 0.12 && !defending && !p.gk && !held) {
      // Stand: Gewicht pendelt. Weit weg vom Ball stützt mancher die Hände in die Hüften.
      T.bend = Math.sin(time * 0.9 + p.id * 1.7) * 0.05; T.lsz += 0.05; T.rsz -= 0.05; T.hipY -= 0.015; T.lkn += 0.12; T.rkn += 0.12; T.lhx -= 0.06; T.rhx -= 0.06;
      if (p.id % 3 === 0 && Math.hypot(b.x - p.x, b.y - p.y) > 11 && S.phase === 'play') mix(POSE.hips, 1);
    }
    if (p.gk && !held && !p.ready && p.saveT <= 0 && Math.abs(b.x - p.x) > 22) { T.lsz = 0.2; T.rsz = -0.2; T.lel = -0.3; T.rel = -0.3; T.hipY += 0.06; T.lkn -= 0.4; T.rkn -= 0.4; T.lhx += 0.2; T.rhx += 0.2; T.lean = 0.04; }
    // Zeitstrafe: steht an der Seitenlinie, Hände in den Hüften, schaut dem Spiel zu
    if (benched) { mix(POSE.hips, 1); T.lean = 0.06; T.hipY = 0; }
    if (p.blockT > 0) mix(POSE.block, 1);
    // Würfe: Ausholen, Abwurf, Durchschwung
    const kind = p.shot ? p.shot.kind : p.thr, shotArm = !p.shot && p.armT > 0 && !held && kind !== 'pass' && p.swipe <= 0;
    const wsd = kind === 'stand' ? (p.shot ? p.shot.side || 0 : p.thrSide || 0) : 0;
    if (p.shot) { const w = ease(clamp((p.shot.w != null ? p.shot.w : p.shot.el) / 0.18, 0, 1)); mix(wsd > 0 ? POSE.windSide : wsd < 0 ? POSE.windLean : kind === 'hip' ? POSE.windHip : POSE.windOver, w); if (kind === 'stand') mix(POSE.stemm, wsd ? w : 1); }
    else if (shotArm) { const v = 1 - p.armT / 0.4; mix(wsd > 0 ? POSE.relSide : wsd < 0 ? POSE.relLean : kind === 'hip' ? POSE.relHip : POSE.relOver, v < 0.45 ? 1 : 1 - (v - 0.45) / 0.55); if (kind === 'stand') mix(POSE.stemm, 1 - v); }
    else if (p.armT > 0 && !held && kind === 'pass' && p.swipe <= 0) { if (p.armT > 0.14) mix(POSE.pass, 1); else mix(POSE.passF, clamp(p.armT / 0.1, 0, 1)); }
    if (p.jumpT > 0) {
      mix(POSE.jump, 1);
      if (kind === 'dive') { const u = clamp(1 - p.jumpT / p.jumpDur, 0, 1); T.pitch = 0.95 * u * u; T.lhx = 0.5; T.rhx = 0.2 - 0.8 * (1 - u); T.rkn = 1.2 * (1 - u) + 0.3; T.lkn = 0.4; }
    }
    if (p.prone > 0) mix(POSE.prone, clamp(p.prone / 0.22, 0, 1));
    if (this.land > 0) { const d = this.land / 0.22; T.hipY -= 0.14 * d; T.lkn += 0.75 * d; T.rkn += 0.75 * d; T.lhx -= 0.42 * d; T.rhx -= 0.42 * d; T.lean += 0.16 * d; }
    if (p.stun > 0 && p.prone <= 0 && !(p.push > 0)) { mix(POSE.stun, 1); if (!held) T.roll = clamp(vs * 1.2, -0.35, 0.35); }
    // Halbzeit und Abpfiff: das führende Team freut sich, das andere lässt den Kopf hängen
    const over = S.phase === 'end' || S.phase === 'half', lead = over ? (S.score[0] === S.score[1] ? -1 : S.score[0] > S.score[1] ? 0 : 1) : -1;
    const happy = (S.phase === 'goal' && S.goalTeam === p.team) || (over && lead === p.team && S.phase === 'end'), down = (S.phase === 'goal' && S.goalTeam !== p.team) || (S.phase === 'end' && lead >= 0 && lead !== p.team);
    if (down) mix(POSE.sad, p.gk ? 1 : 0.8);
    if (over && !happy && !down && !benched) { T.lsz = 0.35; T.rsz = -0.35; T.lel = -0.5; T.rel = -0.5; }
    if (happy && (!p.gk || over)) {
      const sc = S.phase === 'goal' ? S.lastScorer && S.lastScorer.num === p.num : p.id === S.hero, j = Math.abs(Math.sin(time * 7 + p.id));
      if (sc) { mix(POSE.fist, 1); T.rel = -1.2 + Math.sin(time * 14) * 0.5; T.hipY = j * 0.13; }
      else if (p.id % 2) { mix(POSE.clap, 1); const c2 = Math.sin(time * 16 + p.id); T.lsz = -0.25 + 0.3 * c2; T.rsz = 0.25 - 0.3 * c2; T.hipY = 0; }
      else { mix(POSE.cheer, 1); T.hipY = j * 0.13; }
    }
    // der Kopf folgt dem Ball: die Spieler schauen hin, statt starr geradeaus zu blicken
    if (!held && !p.shot && !(p.prone > 0) && b.state !== 'dead' && S.phase !== 'goal') {
      const rel = wrap(Math.atan2(b.y - p.y, b.x - p.x) - p.face);
      if (Math.abs(rel) < 2.3) T.head += clamp(-rel, -0.95, 0.95) * 0.8;
    }
    // weich überblenden
    const C = this.c, fast = p.shot || p.armT > 0 || p.dive || p.blockT > 0 || this.land > 0 || p.swipe > 0 || p.prone > 0;
    // gefedert statt linear: Bewegungen schwingen leicht nach, das wirkt weniger steif
    const V = this.v, hh = Math.min(dt, 0.034), w0 = fast ? 34 : 19;
    // in kleinen Schritten rechnen: bei niedriger Bildrate würde die Feder sonst überschwingen
    const sub = Math.max(1, Math.ceil(hh * w0 * 1.7 / 0.45)), h1 = hh / sub;
    for (let n = 0; n < sub; n++) for (const key in C) { const w = p.drib && (key === 'rsx' || key === 'rel') ? w0 * 1.7 : w0; V[key] += ((T[key] - C[key]) * w * w - V[key] * 1.5 * w) * h1; C[key] += V[key] * h1; }
    this.root.position.set(wx, p.h * (1 - Math.min(1, C.pitch) * 0.35), wz);
    this.root.rotation.y = Math.PI / 2 - p.face;
    this.tilt.rotation.set(C.pitch, 0, C.roll); this.tilt.position.y = -Math.abs(C.roll) * 0.3;
    this.mv = { speed, fw: p.vx * cf + p.vy * sf, moved, defending, k, goal: S.phase === 'goal', catching: b.state === 'pass' && b.target === p.id };
    this.apply(C, p, held, dt);
    this.blob.position.set(wx, 0.012, wz); this.blob.scale.setScalar(1 - p.h * 0.5);
  }
}

// ---------------------------------------------------------------- Figur aus dem 3D-Paket
// Körper, Frisuren und Hauttextur stammen aus "Universal Base Characters" von Quaternius (CC0). Die Bewegungen kommen weiter aus den Posen oben:
// sie werden als Drehungen im Raum auf das Skelett des Modells (65 Knochen, Grundhaltung mit waagerechten Armen) übertragen.
let ATH = null;
const TONES = [[1.16, 1.12, 1.1], [1.08, 1.05, 1.03], [1, 0.99, 0.98], [0.93, 0.9, 0.88]];
function prepareAthlete(d) {
  const M = d.meta, T = M.table, bs = atob(d.bin), u8 = new Uint8Array(bs.length); for (let i = 0; i < bs.length; i++) u8[i] = bs.charCodeAt(i);
  const arr = name => { const [ty, off, n] = T[name], C = { uint16: Uint16Array, int8: Int8Array, uint8: Uint8Array, int16: Int16Array, float32: Float32Array }[ty]; return new C(u8.buffer, off, n); };
  const deq = (name, dim) => { const q = arr(name), e = T[name][3], o = new Float32Array(q.length); for (let i = 0; i < q.length; i++) { const k = i % dim; o[i] = e.lo[k] + (e.hi[k] - e.lo[k]) * q[i] / 65535; } return o; };
  const scl = (name, f) => { const q = arr(name), o = new Float32Array(q.length); for (let i = 0; i < q.length; i++) o[i] = q[i] / f; return o; };
  const mk = pre => { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(deq(pre + 'pos', 3), 3)); g.setAttribute('normal', new THREE.BufferAttribute(scl(pre + 'nor', 127), 3)); g.setAttribute('uv', new THREE.BufferAttribute(deq(pre + 'uv', 2), 2)); g.setIndex(new THREE.BufferAttribute(arr(pre + 'idx').slice(), 1)); return g; };
  const geo = mk('');
  geo.setAttribute('skinIndex', new THREE.BufferAttribute(Uint16Array.from(arr('si')), 4)); geo.setAttribute('skinWeight', new THREE.BufferAttribute(scl('sw', 255), 4)); geo.setAttribute('rg', new THREE.BufferAttribute(Float32Array.from(arr('rg')), 1));
  const tex = (src, rep) => { const img = new Image(), t = new THREE.Texture(img); t.colorSpace = THREE.SRGBColorSpace; t.flipY = false; t.anisotropy = 4; if (rep) t.wrapS = t.wrapT = THREE.RepeatWrapping; img.onload = () => { t.needsUpdate = true; }; img.src = src; return t; };
  // Grundhaltung: Drehung jedes Knochens im Raum. Bezugshaltung für die Arme: hängend (wie beim Posen-Skelett), also um 90 Grad nach unten gedreht.
  const n = M.bones.length, I = {}, restL = [], restW = [], ref = [];
  M.bones.forEach((b, i) => { I[b.n] = i; restL[i] = new THREE.Quaternion().fromArray(b.q); restW[i] = b.p < 0 ? restL[i].clone() : restW[b.p].clone().multiply(restL[i]); });
  const down = s => new THREE.Quaternion().setFromAxisAngle(AZ, s * Math.PI / 2);
  for (let i = 0; i < n; i++) { const nm = M.bones[i].n, arm = /^(upperarm|lowerarm)_/.test(nm); ref[i] = arm ? down(nm.endsWith('_l') ? -1 : 1).multiply(restW[i]) : restW[i].clone(); }
  // Finger: Beugeachse im eigenen Knochen
  const fingers = [[], []];
  M.bones.forEach((b, i) => { const m = /^(index|middle|ring|pinky)_0[123]_([lr])$/.exec(b.n); if (m) fingers[m[2] === 'l' ? 0 : 1].push([i, new THREE.Vector3(0, 0, m[2] === 'l' ? -1 : 1).applyQuaternion(restW[i].clone().invert())]); });
  // Schablone des Skeletts für feste Maße: Lage des Kopfknochens (Frisur) und der Handfläche (Ball)
  const tb = M.bones.map(b => { const o = new THREE.Bone(); o.position.fromArray(b.t); o.quaternion.fromArray(b.q); o.scale.fromArray(b.s); return o; });
  M.bones.forEach((b, i) => { if (b.p >= 0) tb[b.p].add(tb[i]); }); tb[0].updateMatrixWorld(true);
  const headInv = tb[I.Head].matrixWorld.clone().invert();
  const palm = s => { const h = tb[I[s < 0 ? 'hand_r' : 'hand_l']], v = new THREE.Vector3().setFromMatrixPosition(h.matrixWorld); v.x += s * 0.1; v.y -= 0.072; v.z += 0.025; return h.worldToLocal(v); };
  const upL = new THREE.Vector3(0, 1, 0).applyQuaternion(restW[0].clone().invert()).divideScalar(M.bones[0].s[1] || 1);
  const hair = {}; for (const k in M.hairs) hair[k] = { geo: mk(k + '_'), tex: M.hairs[k] };
  // Laufbewegungen aus der Animationsbibliothek: je Bild die Drehungen von 22 Knochen und der Versatz des Beckens
  const clips = {}; const CB = M.clipBones || [];
  for (const k in (M.clips || {})) clips[k] = Object.assign({ q: arr('clip_' + k + '_q'), t: arr('clip_' + k + '_t') }, M.clips[k]);
  // Gewichtung je Knochen: Beine und Becken (1), Kopf und Hals (0, die schauen weiter zum Ball), Rest Oberkörper (2)
  const part = CB.map(i => { const nm = M.bones[i].n; return /^(pelvis|thigh|calf|foot|ball)/.test(nm) ? 1 : /^(neck|Head)/.test(nm) ? 0 : 2; });
  ATH = { meta: M, geo, hair, clips, CB, part, hasClips: !!clips.jog && !/[?&]lauf=alt/.test(location.search), skin: tex(d.tex.skin, true), eye: tex(d.tex.eye, true), hairTex: [null, tex(d.tex.hair1, true)], hairMat: {}, I, restL, restW, ref, fingers, headInv, palmR: palm(-1), palmL: palm(1), upL };
  return ATH;
}
export const athleteReady = (/[?&]fig=alt/.test(location.search) ? Promise.reject(new Error('abgeschaltet')) : import('../models/athlete.js?v=36')).then(m => prepareAthlete(m.default)).catch(e => { console.warn('3D-Modell nicht geladen, Reservefiguren bleiben', e); return null; });

// Trikot, Hose, Stutzen und Schuhe werden nicht als Textur gemalt, sondern im Shader aus der Lage auf dem Körper (Grundhaltung) bestimmt: scharfe Kanten in jeder Auflösung, Vereinsfarben frei wählbar.
function athleteMaterial(kit, p, lk, pat, numTex) {
  const C = c => new THREE.Color(c), K = ATH.meta.K, f = v => v.toFixed(4);
  const tn = TONES[lk.tone];
  const u = { uMain: { value: C(kit.main) }, uTrim: { value: C(kit.trim) }, uShorts: { value: C(kit.pants || kit.trim) }, uSock: { value: C(kit.pants || kit.trim) }, uShoe: { value: C(lk.shoe) }, uHair: { value: C(lk.hair) }, uNumCol: { value: C(kit.num) },
    uTone: { value: new THREE.Vector3(tn[0], tn[1], tn[2]) }, uOpt: { value: new THREE.Vector4(pat, p.gk ? 1 : 0, lk.sleeve && !p.gk ? 1 : 0, lk.pad || p.gk ? 1 : 0) }, uEye: { value: ATH.eye }, uNum: { value: numTex } };
  const m = new THREE.MeshStandardMaterial({ map: ATH.skin, roughness: 0.6, metalness: 0 });
  m.onBeforeCompile = sh => {
    Object.assign(sh.uniforms, u);
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nattribute float rg; varying vec3 vRest; varying vec3 vRestN; varying float vRg;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvRest = position; vRestN = normal; vRg = rg;');
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nuniform vec3 uMain, uTrim, uShorts, uSock, uShoe, uHair, uNumCol, uTone; uniform vec4 uOpt; uniform sampler2D uEye, uNum; varying vec3 vRest; varying vec3 vRestN; varying float vRg;')
      .replace('#include <map_fragment>', `
      vec3 kc = texture2D( map, vMapUv ).rgb * uTone; float kRough = 0.44;
      kc = mix( vec3( dot( kc, vec3( 0.3, 0.59, 0.11 ) ) ), kc, 0.8 );
      vec3 kEye = texture2D( uEye, vMapUv ).rgb;
      float ax = abs( vRest.x ), ky = vRest.y;
      vec2 qb = vec2( 0.5 - vRest.x / 0.30, ( ky - 1.165 ) / 0.30 ), qf = vec2( 0.5 + vRest.x / 0.17, 0.19 + ( ky - 1.355 ) / 0.085 * 0.5 );
      float nb = texture2D( uNum, qb ).a, nf = texture2D( uNum, qf ).a;
      vec3 dk = vec3( 0.012, 0.014, 0.018 );
      if ( vRg > 2.5 ) {
        // Schuh: helle Sohle, farbiger Schaft, Seitenstreifen
        float lum = dot( uShoe, vec3( 0.3, 0.59, 0.11 ) ); vec3 acc = lum > 0.35 ? dk : vec3( 0.85 );
        kc = ky < 0.021 ? vec3( 0.82 ) : uShoe; kRough = 0.45;
        if ( ky > 0.03 && ky < 0.085 && abs( vRestN.x ) > 0.55 && abs( vRest.z + 0.02 + ( ky - 0.03 ) * 0.9 ) < 0.016 ) kc = acc;
        if ( ky > 0.118 ) kc = dk;
      }
      else if ( vRg > 1.5 ) { kc = uHair * ( 0.55 + 0.45 * smoothstep( -0.2, 0.9, vRestN.y ) ); kRough = 0.62; }
      else if ( vRg > 0.5 ) { kc = kEye; kRough = 0.3; }
      else if ( ax < 0.34 && ky < ${f(K.waistY)} ) {
        if ( ky < ${f(K.sockY)} ) { kc = ky > ${f(K.sockY - 0.028)} ? vec3( 0.86 ) : uSock; kRough = 0.85; }
        else if ( ky > ${f(K.hemY)} ) { kc = ax > 0.135 && abs( vRest.z + 0.03 ) < 0.028 ? uMain : uShorts; kRough = 0.8; if ( ky < ${f(K.hemY + 0.012)} ) kc = uMain; }
        else if ( uOpt.y > 0.5 ) { kc = uShorts; kRough = 0.8; }
        else if ( uOpt.w > 0.5 && ky > 0.47 && ky < 0.61 ) { kc = dk; kRough = 0.7; }
      } else if ( ky >= ${f(K.waistY)} ) {
        float cy = vRest.z > 0.0 ? min( 1.565, 1.492 + ax * 1.15 ) : 1.565;
        if ( ky < cy && ax < ${f(K.sleeveX)} ) {
          kc = uMain; kRough = 0.8;
          if ( ky > cy - 0.014 || ax > ${f(K.sleeveX - 0.02)} ) kc = uTrim;
          else if ( ax > 0.1 && ax < 0.2 && ky < 1.37 && abs( vRest.z + 0.012 ) < 0.026 ) kc = uTrim;
          else if ( uOpt.x > 0.5 && uOpt.x < 1.5 && ax < 0.215 && ky > 1.265 && ky < 1.335 && vRestN.z > -0.1 ) kc = uTrim;
          else if ( uOpt.x > 1.5 && ( ky > 1.46 || ax > 0.215 ) ) kc = uTrim;
          if ( ax < 0.2 ) {
            if ( vRestN.z < -0.15 && qb.x > 0.0 && qb.x < 1.0 && qb.y > 0.0 && qb.y < 1.0 ) kc = mix( kc, uNumCol, nb );
            else if ( vRestN.z > 0.15 && qf.x > 0.0 && qf.x < 1.0 && qf.y > 0.19 && qf.y < 0.69 ) kc = mix( kc, uNumCol, nf );
          }
        } else if ( ky < 1.6 && ax >= ${f(K.sleeveX)} && ax < ${f(K.wristX)} ) {
          if ( uOpt.y > 0.5 ) { kc = uMain; kRough = 0.8; }
          else if ( uOpt.z > 0.5 && vRest.x < 0.0 ) { kc = dk; kRough = 0.7; }
        }
      }
      // Tiefe: Flächen, die nach unten zeigen (unter Kinn, Armen, Trikotsaum), liegen im Schatten. Stoff ist oben an Brust und Schultern heller.
      kc *= mix( 0.66, 1.0, smoothstep( -0.8, 0.2, vRestN.y ) );
      if ( kRough > 0.75 && vRg < 0.5 ) kc *= 0.9 + 0.12 * smoothstep( 0.95, 1.5, ky );
      diffuseColor.rgb = kc;`)
      .replace('#include <opaque_fragment>', `#include <opaque_fragment>
      { float rim = pow( 1.0 - saturate( dot( normalize( vViewPosition ), normal ) ), 3.2 ); gl_FragColor.rgb += rim * vec3( 0.11, 0.13, 0.18 ); }`)
      .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nroughnessFactor = kRough;');
  };
  m.customProgramCacheKey = () => 'athlete';
  return m;
}

const _e = new THREE.Euler(), _q1 = new THREE.Quaternion(), _q2 = new THREE.Quaternion(), _q3 = new THREE.Quaternion(), _qh = new THREE.Quaternion(), _qn = new THREE.Quaternion(), _qi = new THREE.Quaternion(), _qt = new THREE.Quaternion(), _qu = new THREE.Quaternion(), _arm = { quaternion: new THREE.Quaternion() }, _v3 = new THREE.Vector3();
// Pose aus einer Laufbewegung holen: zwischen zwei Bildern mischen, die Schleife läuft rund
const _pa = [], _pb = [], _ta = new THREE.Vector3(), _tb = new THREE.Vector3();
function clipPose(c, ph, out, tout) {
  const nb = ATH.CB.length, x = (((ph % 1) + 1) % 1) * c.n, i0 = Math.floor(x) % c.n, i1 = (i0 + 1) % c.n, f = x - Math.floor(x), q = c.q, t = c.t;
  for (let b = 0; b < nb; b++) {
    const a = (i0 * nb + b) * 4, d = (i1 * nb + b) * 4, sg = q[a] * q[d] + q[a + 1] * q[d + 1] + q[a + 2] * q[d + 2] + q[a + 3] * q[d + 3] < 0 ? -f : f, g = 1 - f;
    (out[b] || (out[b] = new THREE.Quaternion())).set(q[a] * g + q[d] * sg, q[a + 1] * g + q[d + 1] * sg, q[a + 2] * g + q[d + 2] * sg, q[a + 3] * g + q[d + 3] * sg).normalize();
  }
  tout.set(t[i0 * 3] + (t[i1 * 3] - t[i0 * 3]) * f, t[i0 * 3 + 1] + (t[i1 * 3 + 1] - t[i0 * 3 + 1]) * f, t[i0 * 3 + 2] + (t[i1 * 3 + 2] - t[i0 * 3 + 2]) * f);
}
const HAIRSTYLE = ['simpleparted', 'buzzed', 'simpleparted', 'buzzed', 'simpleparted'];
class Athlete extends Figure {
  build(kit, p, lk, pal, pat) {
    const A = ATH, M = A.meta;
    const nb = this.nb = M.bones.map(b => { const o = new THREE.Bone(); o.name = b.n; o.position.fromArray(b.t); o.quaternion.fromArray(b.q); o.scale.fromArray(b.s); return o; });
    M.bones.forEach((b, i) => { if (b.p >= 0) nb[b.p].add(nb[i]); });
    this.mat = athleteMaterial(kit, p, lk, pat, this.plateTex);
    const mesh = this.mesh = new THREE.SkinnedMesh(A.geo, this.mat);
    mesh.add(nb[0]); mesh.updateMatrixWorld(true); mesh.bind(new THREE.Skeleton(nb));
    mesh.frustumCulled = false; mesh.castShadow = true; this.tilt.add(mesh);
    const add = (key, col) => {
      const h = A.hair[key], id = key + col; if (!h) return;
      const hm = A.hairMat[id] || (A.hairMat[id] = new THREE.MeshStandardMaterial({ map: A.hairTex[h.tex], color: new THREE.Color(col).multiplyScalar(1.5), roughness: 0.78, metalness: 0, side: THREE.DoubleSide }));
      const o = new THREE.Mesh(h.geo, hm); o.matrixAutoUpdate = false; o.matrix.copy(A.headInv); o.castShadow = true; o.frustumCulled = false; nb[A.I.Head].add(o);
    };
    if (!lk.bald) add(HAIRSTYLE[lk.style], lk.hair);
    if (lk.beard) add('beard', lk.hair);
    this.w = M.bones.map((b, i) => A.restW[i].clone()); this.cl = 0.22; this.cr = 0.22; this.lw = 0; this.uw = 0; this.lph = Math.random(); this.iph = Math.random();
  }
  dispose() { this.mesh.skeleton.dispose(); this.mat.dispose(); this.plateTex.dispose(); }

  hand(v, both) {
    this.root.updateMatrixWorld(true);
    this.nb[ATH.I.hand_r].localToWorld(v.copy(ATH.palmR));
    if (both) { this.nb[ATH.I.hand_l].localToWorld(_v3.copy(ATH.palmL)); v.lerp(_v3, 0.5); }
    return v;
  }

  apply(C, p, held, dt) {
    const A = ATH, I = A.I, W = this.w, nb = this.nb, B = A.meta.bones;
    // Zieldrehung im Raum setzen und in die Drehung relativ zum Elternknochen umrechnen
    const put = (i, qd) => { W[i].copy(qd).multiply(A.ref[i]); nb[i].quaternion.copy(_qi.copy(W[B[i].p]).invert()).multiply(W[i]); };
    const keep = i => { W[i].copy(W[B[i].p]).multiply(A.restL[i]); };
    nb[I.pelvis].position.fromArray(B[I.pelvis].t).addScaledVector(A.upL, C.hipY * 1.03);
    keep(I.pelvis);
    _q1.setFromEuler(_e.set(C.lean * 0.5, C.twist * 0.45, C.bend * 0.5));
    _q3.copy(_q1).multiply(_qt.setFromEuler(_e.set(C.lean * 0.5, C.twist * 0.55, C.bend * 0.5)));
    _q2.copy(_q1).slerp(_q3, 0.5);
    _qh.copy(_q3).multiply(_qt.setFromEuler(_e.set(-C.lean * 0.6 - C.pitch * 0.5 + C.nod, C.head - C.twist, 0)));
    _qn.copy(_q3).slerp(_qh, 0.45);
    put(I.spine_01, _q1); put(I.spine_02, _q2); put(I.spine_03, _q3); put(I.neck_01, _qn); put(I.Head, _qh);
    for (const s of [1, -1]) {
      const L = s > 0, sfx = L ? '_l' : '_r';
      if (L) armQ(_arm, C.lsx, -C.lsp, C.lsz, -C.lsy); else armQ(_arm, C.rsx, C.rsp, C.rsz, C.rsy);
      // Schultergürtel geht mit, wenn der Arm über die Waagerechte steigt
      const up = Math.acos(clamp(-_v3.set(0, -1, 0).applyQuaternion(_arm.quaternion).y, -1, 1)), sh = clamp((up - 1.0) / 1.5, 0, 1) * 0.38 * s;
      const ic = I['clavicle' + sfx];
      W[ic].copy(_q3).multiply(_qt.setFromAxisAngle(AZ, sh)).multiply(A.restW[ic]); nb[ic].quaternion.copy(_qi.copy(W[B[ic].p]).invert()).multiply(W[ic]);
      _qu.copy(_q3).multiply(_arm.quaternion); put(I['upperarm' + sfx], _qu);
      _qu.multiply(_qt.setFromAxisAngle(AX, L ? C.lel : C.rel)); put(I['lowerarm' + sfx], _qu);
      _qu.setFromEuler(_e.set(L ? C.lhx : C.rhx, 0, L ? C.lhz : C.rhz)); put(I['thigh' + sfx], _qu);
      const kn = L ? C.lkn : C.rkn, hx = L ? C.lhx : C.rhx;
      _qu.multiply(_qt.setFromAxisAngle(AX, kn)); put(I['calf' + sfx], _qu);
      _qu.multiply(_qt.setFromAxisAngle(AX, -(hx + kn) * 0.7 + (L ? C.lft : C.rft))); put(I['foot' + sfx], _qu);
    }
    // Laufen, Gehen, Sprinten und ruhiges Stehen kommen aus aufgenommenen Bewegungen, solange die Figur nichts anderes tut.
    // Beine und Becken folgen ihnen immer dann, der Oberkörper nur ohne Ball. Würfe, Abwehrhaltung, Seit- und Rückwärtsschritte bleiben eigene Posen.
    const mv = this.mv;
    if (A.hasClips && mv) {
      const busy = p.gk || p.shot || p.jumpT > 0 || p.prone > 0 || p.stun > 0 || p.feint > 0 || p.lunge > 0 || p.swipe > 0 || p.blockT > 0 || p.clinch > 0 || p.push > 0 || p.bump > 0 || this.land > 0 || mv.goal || (mv.defending && mv.k < 0.9);
      const sp = mv.speed, sc = this.root.scale.y;
      let tl = 0, tu = 0;
      if (!busy) { const fwd = sp < 0.4 ? 1 : clamp(mv.fw / sp, 0, 1); tl = clamp((fwd - 0.55) / 0.3, 0, 1); tu = held || mv.catching || p.armT > 0 || p.clamp > 0 || p.out > 0 ? 0 : tl; }
      const kk = Math.min(1, (dt || 0.016) * 9); this.lw += (tl - this.lw) * kk; this.uw += (tu - this.uw) * kk;
      if (this.lw > 0.01) {
        const CL = A.clips; let ca, cb, mixv, pha, phb, stride;
        // Solange ein Schritt so lang ist wie in der Aufnahme, rutscht kein Fuß. Deshalb läuft über weite Tempobereiche genau eine Bewegung (nur langsamer oder schneller),
        // gemischt wird nur in schmalen Übergängen: Stehen/Gehen bis 0,9 m/s, Gehen/Laufen von 1,7 bis 3,1 m/s, Laufen/Sprint ab 6,7 m/s oder mit Sprinttaste.
        if (sp < 1.7) { ca = CL.idle; cb = CL.walk; mixv = clamp((sp - 0.12) / 0.8, 0, 1); stride = CL.walk.stride * sc; this.smix = 0; }
        else if (sp < 3.1) { ca = CL.walk; cb = CL.jog; mixv = ease((sp - 1.7) / 1.4); stride = lerp(CL.walk.stride, CL.jog.stride, mixv) * sc; this.smix = 0; }
        else { ca = CL.jog; cb = CL.sprint; this.smix = (this.smix || 0) + ((p.sprint ? 1 : clamp((sp - 6.7) / 1.4, 0, 1)) - (this.smix || 0)) * Math.min(1, (dt || 0.016) * 6); mixv = this.smix; stride = lerp(CL.jog.stride, CL.sprint.stride, mixv) * sc; }
        this.lph += mv.moved / stride; this.iph += (dt || 0) / 2.5;
        clipPose(ca, ca === CL.idle ? this.iph : this.lph + ca.off, _pa, _ta); clipPose(cb, this.lph + cb.off, _pb, _tb);
        const CB = A.CB, part = A.part, lw = this.lw, uw = this.uw;
        for (let b = 0; b < CB.length; b++) { const w = part[b] === 1 ? lw : part[b] === 2 ? uw : 0; if (w > 0.005) nb[CB[b]].quaternion.slerp(_pa[b].slerp(_pb[b], mixv), w); }
        nb[I.pelvis].position.lerp(_v3.fromArray(B[I.pelvis].t).add(_ta.lerp(_tb, mixv)), lw);
        // kein Fuß unter dem Hallenboden: sinkt einer durch das Mischen zu tief, hebt sich das Becken um genau so viel
        if (p.h <= 0) {
          nb[0].updateMatrixWorld(true); let lift = 0;
          for (const nm of ['ball_l', 'ball_r', 'foot_l', 'foot_r']) { this.mesh.worldToLocal(_v3.setFromMatrixPosition(nb[I[nm]].matrixWorld)); lift = Math.max(lift, (nm[0] === 'b' ? 0.013 : 0.055) - _v3.y); }
          if (lift > 0) nb[I.pelvis].position.addScaledVector(A.upL, Math.min(lift, 0.2) * lw);
        }
      }
    }
    // Finger: locker gekrümmt, am Ball fester, im Block und beim Torwart gestreckt
    const open = p.blockT > 0 || p.swipe > 0 || (p.gk && !held), tl = open ? 0.04 : held && p.gk ? 0.42 : 0.22, tr = open ? 0.04 : held ? 0.42 : 0.22, k = Math.min(1, (dt || 0.016) * 14);
    this.cl += (tl - this.cl) * k; this.cr += (tr - this.cr) * k;
    for (let h = 0; h < 2; h++) { const c = h ? this.cr : this.cl; for (const fg of A.fingers[h]) nb[fg[0]].quaternion.copy(A.restL[fg[0]]).multiply(_qt.setFromAxisAngle(fg[1], c)); }
  }
}

// ---------------------------------------------------------------- Arena

export const NAME = 'HARZ';

// Abwehrbild der Kamera "Mein Team": Abstand hinter dem Ball, Höhe, Blickpunkt vor dem Ball, Bildwinkel, größte Tiefe hinter der Feldmitte.
// CAMSHOT gilt, solange der Gegner wirft: die Kamera weicht ein Stück zurück, damit Tor und Torwart ins Bild kommen.
export const CAMDEF = { back: 11.8, h: 6.6, ahead: -0.8, fov: 46, max: 26.6 };
export const CAMSHOT = { back: 13.4, h: 7.4, ahead: -1.7, fov: 45, max: 28.2 };

export class Arena {
  constructor(canvas) {
    const r = this.renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
    this.pr = Math.min(window.devicePixelRatio || 1, 2); r.setPixelRatio(this.pr);
    r.toneMapping = THREE.ACESFilmicToneMapping; r.toneMappingExposure = 1.12;
    // auf Handys eine kleinere Schattenkarte und einfachere Filterung, damit es flüssig bleibt
    const touch = typeof matchMedia === 'function' && matchMedia('(pointer: coarse)').matches; this.touch = touch;
    r.shadowMap.enabled = true; r.shadowMap.type = touch ? THREE.PCFShadowMap : THREE.PCFSoftShadowMap; this.shadows = true;
    const sc = this.scene = new THREE.Scene();
    sc.background = new THREE.Color(0x06080c); sc.fog = new THREE.Fog(0x06080c, 46, 105);
    this.cam = new THREE.PerspectiveCamera(30, 2, 0.5, 200);
    this.side = 1; this.camX = 0; this.camZ = 0; this.yaw = 0; this.iyaw = 0; this.defK = 0; this.shotK = 0; this.intro = 0; this.fx = 0; this.fz = -1; this.shake = 0; this.time = 0; this.figs = []; this.cheer = 0; this.slow = 0; this.frames = 0;
    athleteReady.then(A => { if (A && this.lastS && this.kits) this.setMatch(this.lastS, this.kits, true); });
    sc.add(new THREE.HemisphereLight(0xdfe8ff, 0x1a2030, 1.35));
    const d1 = new THREE.DirectionalLight(0xfff6ea, 2.75); d1.position.set(6, 30, 12); sc.add(d1);
    d1.castShadow = true; d1.shadow.mapSize.set(touch ? 1024 : 2048, touch ? 1024 : 2048); d1.shadow.bias = -0.0006; d1.shadow.normalBias = 0.02; d1.shadow.radius = 3;
    { const c = d1.shadow.camera; c.left = -24; c.right = 24; c.top = 14; c.bottom = -14; c.near = 5; c.far = 60; c.updateProjectionMatrix(); }
    this.sun = d1;
    const d2 = new THREE.DirectionalLight(0xbcd0ff, 1.1); d2.position.set(-14, 22, -16); sc.add(d2);
    // Kantenlicht von beiden Stirnseiten: hebt die Umrisse der Spieler vom dunklen Boden ab
    for (const sx of [1, -1]) { const rim = new THREE.DirectionalLight(0xd8e6ff, 0.5); rim.position.set(sx * 26, 17, 0); sc.add(rim); }
    // Glänzender Hallenboden: Spieler, Ball, Tore, Banden und Scheinwerfer spiegeln sich. Dafür wird die Szene ein zweites Mal von unten
    // in ein kleines Bild gezeichnet (nur Ebene 1) und im Bodenmaterial nach Blickwinkel eingeblendet.
    this.reflOn = true; this.reflRT = new THREE.WebGLRenderTarget(640, 320); this.reflCam = new THREE.PerspectiveCamera(); this.reflCam.layers.set(1);
    this.reflU = { tRefl: { value: this.reflRT.texture }, uRes: { value: new THREE.Vector2(1, 1) }, uRefl: { value: 1 } }; this._rv = new THREE.Vector3(); this._rs = new THREE.Vector2();
    const mark = (from) => { for (let i = from; i < sc.children.length; i++) sc.children[i].traverse(o => o.layers.enable(1)); };
    mark(0);                                   // alle Lichter
    this.buildCourt(); let n0 = sc.children.length;
    this.buildGoals(); this.buildBoards(); mark(n0); n0 = sc.children.length;
    this.buildStands(); this.buildSideline(); this.buildCube(); n0 = sc.children.length;
    this.buildRig(); n0 = sc.children.length;      // die Scheinwerfer spiegeln sich nicht: ihr Schein würde den Boden vorn ausbleichen
    this.buildBall(); mark(n0);
    this.buildMarkers();
    this.players = new THREE.Group(); sc.add(this.players);
  }

  buildCourt() {
    const PW = 46, PH = 23, pxm = 2048 / PW;
    const tex = canvasTex(2048, 1024, (c, w, h) => {
      const cx = w / 2, cy = h / 2, m = v => v * pxm;
      c.fillStyle = '#0a0f1a'; c.fillRect(0, 0, w, h);
      // Auslaufzone: dunkles Blau mit hellem Rand, darin spiegeln sich die Banden
      c.fillStyle = '#0f1d38'; c.fillRect(cx - m(22.4), cy - m(11.3), m(44.8), m(22.6));
      for (const sgn of [-1, 1]) { const g0 = c.createLinearGradient(0, cy + sgn * m(11.3), 0, cy + sgn * m(9.9)); g0.addColorStop(0, 'rgba(150,190,255,.26)'); g0.addColorStop(1, 'rgba(150,190,255,0)'); c.fillStyle = g0; c.fillRect(cx - m(22.4), cy + (sgn > 0 ? m(9.9) : -m(11.3)), m(44.8), m(1.4)); }
      // Spielfläche: kräftiges Hallenblau, zur Mitte heller, mit Lichtschein der Scheinwerfer
      const g = c.createLinearGradient(cx - m(20), 0, cx + m(20), 0); g.addColorStop(0, '#1b4f9e'); g.addColorStop(0.5, '#2b72cc'); g.addColorStop(1, '#1b4f9e');
      c.fillStyle = g; c.fillRect(cx - m(20), cy - m(10), m(40), m(20));
      const gl = c.createRadialGradient(cx, cy - m(2), m(2), cx, cy, m(21)); gl.addColorStop(0, 'rgba(255,255,255,.13)'); gl.addColorStop(0.6, 'rgba(255,255,255,.03)'); gl.addColorStop(1, 'rgba(0,0,20,.22)');
      c.fillStyle = gl; c.fillRect(cx - m(20), cy - m(10), m(40), m(20));
      // Bahnen des Sportbodens
      c.globalAlpha = 0.045; c.strokeStyle = '#fff'; c.lineWidth = 1;
      for (let x = -20; x <= 20; x += 1) { c.beginPath(); c.moveTo(cx + m(x), cy - m(10)); c.lineTo(cx + m(x), cy + m(10)); c.stroke(); }
      c.globalAlpha = 1;
      // Bodenaufkleber: Wortmarke in beiden Hälften
      c.save(); c.globalAlpha = 0.12; c.fillStyle = '#fff'; c.font = '900 italic 150px "Arial Narrow", Arial, sans-serif'; c.textAlign = 'center'; c.textBaseline = 'middle';
      for (const sgn of [-1, 1]) c.fillText(NAME, cx + sgn * m(6.3), cy + sgn * m(5.6));
      c.font = '800 34px "Arial Narrow", Arial, sans-serif'; c.globalAlpha = 0.15;
      for (const sgn of [-1, 1]) c.fillText('H A N D B A L L', cx + sgn * m(6.3), cy + sgn * m(5.6) + 92);
      c.restore();
      // Bodenaufkleber: erfundene Sponsoren und WECONN3CT, so gedreht, dass man sie aus der Spielkamera lesen kann
      const decal = (xm, ym, wm, hm, bg, fg, text, grad) => {
        c.save(); c.translate(cx + m(xm), cy + m(ym)); c.rotate(xm > 0 ? Math.PI / 2 : -Math.PI / 2);
        c.globalAlpha = 0.92; c.fillStyle = bg; c.fillRect(-m(wm) / 2, -m(hm) / 2, m(wm), m(hm)); c.globalAlpha = 1;
        if (grad) { const gg = c.createLinearGradient(-m(wm) / 2, 0, m(wm) / 2, 0); gg.addColorStop(0, '#2b3f8f'); gg.addColorStop(0.5, '#7a4fd0'); gg.addColorStop(1, '#3f6fd8'); c.fillStyle = gg; c.font = '300 ' + Math.round(m(hm) * 0.78) + 'px "Helvetica Neue", "Segoe UI", Arial, sans-serif'; }
        else { c.fillStyle = fg; c.font = '900 italic ' + Math.round(m(hm) * 0.7) + 'px "Arial Narrow", Arial, sans-serif'; }
        c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText(text, 0, m(hm) * 0.04, m(wm) * 0.9); c.restore();
      };
      for (const sgn of [-1, 1]) {
        decal(sgn * 16.2, 0, 4.4, 0.85, '#c8102e', '#ffffff', 'TORHUNGER');
        decal(sgn * 9.4, -sgn * 6.6, 3.5, 0.62, '#ffffff', '#123a8a', 'WE \u221e NN3CT', true);
        decal(sgn * 3.4, -sgn * 7.4, 4.0, 0.8, '#ffd23a', '#111318', 'KLEBSTARK');
      }
      const crease = (gx, dir, r) => {
        c.beginPath();
        c.moveTo(gx, cy - m(1.5) - m(r));
        c.arc(gx, cy - m(1.5), m(r), -Math.PI / 2, dir > 0 ? 0 : Math.PI, dir < 0);
        c.lineTo(gx + dir * m(r), cy + m(1.5));
        c.arc(gx, cy + m(1.5), m(r), dir > 0 ? 0 : Math.PI, Math.PI / 2, dir < 0);
        c.closePath();
      };
      for (const dir of [1, -1]) {
        const gx = cx - dir * m(20);
        c.save(); c.beginPath(); c.rect(cx - m(20), cy - m(10), m(40), m(20)); c.clip();
        crease(gx, dir, 6); const cg = c.createRadialGradient(gx, cy, m(1), gx, cy, m(7.5)); cg.addColorStop(0, '#0d2450'); cg.addColorStop(1, '#0a1a3c');
        c.fillStyle = cg; c.fill();
        c.lineWidth = 3.2; c.strokeStyle = '#ffffff'; crease(gx, dir, 6); c.stroke();
        c.setLineDash([m(0.15) * 4.4, m(0.15) * 4.4]); crease(gx, dir, 9); c.stroke(); c.setLineDash([]);
        c.restore();
        c.fillStyle = '#fff'; c.fillRect(gx + dir * m(7) - 1.6, cy - m(0.5), 3.2, m(1)); c.fillRect(gx + dir * m(4) - 1.6, cy - m(0.075), 3.2, m(0.15));
      }
      c.strokeStyle = '#fff'; c.lineWidth = 3.2; c.strokeRect(cx - m(20), cy - m(10), m(40), m(20));
      c.beginPath(); c.moveTo(cx, cy - m(10)); c.lineTo(cx, cy + m(10)); c.stroke();
      // Mittelkreis mit dem Logo: gelbe Scheibe, dunkle Figur im Sprungwurf
      c.beginPath(); c.arc(cx, cy, m(2), 0, 7); c.fillStyle = '#ffd23a'; c.fill();
      { const sc = m(3.1) / 1000; c.save(); c.translate(cx - SIL_W * sc / 2 + m(0.08), cy - m(1.55)); c.scale(sc, sc); c.fillStyle = '#0a0e17'; c.fill(new Path2D(SIL), 'evenodd'); c.restore(); }
      c.beginPath(); c.arc(cx, cy, m(2), 0, 7); c.stroke();
      // Wechselzonen an der Seitenlinie
      c.fillStyle = '#fff'; for (const sgn of [-1, 1]) c.fillRect(cx + sgn * m(4.5) - 1.6, cy + m(10) - m(0.15), 3.2, m(0.3));
    });
    // sobald das echte WECONN3CT-Logo geladen ist, ersetzt es die gezeichnete Wortmarke auf dem Bodenaufkleber
    this.wcDecal = (img) => {
      const c = tex.image.getContext('2d'), m = v => v * pxm, cx = 1024, cy = 512;
      for (const sgn of [-1, 1]) {
        c.save(); c.translate(cx + m(sgn * 9.4), cy + m(-sgn * 6.6)); c.rotate(sgn > 0 ? Math.PI / 2 : -Math.PI / 2);
        c.fillStyle = '#ffffff'; c.fillRect(-m(3.5) / 2, -m(0.62) / 2, m(3.5), m(0.62));
        const s = Math.min(m(3.5) * 0.88 / img.width, m(0.62) * 0.7 / img.height); c.drawImage(img, -img.width * s / 2, -img.height * s / 2, img.width * s, img.height * s); c.restore();
      }
      tex.needsUpdate = true;
    };
    const cmat = new THREE.MeshStandardMaterial({ map: tex, roughness: 0.3, metalness: 0.08 });
    cmat.onBeforeCompile = (sh) => {
      Object.assign(sh.uniforms, this.reflU);
      sh.fragmentShader = 'uniform sampler2D tRefl; uniform vec2 uRes; uniform float uRefl;\n' + sh.fragmentShader.replace('#include <opaque_fragment>', `#include <opaque_fragment>
        if (uRefl > 0.0) {
          vec2 suv = gl_FragCoord.xy / uRes; suv.y = 1.0 - suv.y;
          vec2 px = vec2(2.2, 4.0) / uRes;
          vec3 rf = texture2D(tRefl, suv).rgb * 0.36 + (texture2D(tRefl, suv + vec2(px.x, 0.0)).rgb + texture2D(tRefl, suv - vec2(px.x, 0.0)).rgb + texture2D(tRefl, suv + vec2(0.0, px.y)).rgb + texture2D(tRefl, suv - vec2(0.0, px.y)).rgb) * 0.16;
          float fr = pow(1.0 - saturate(dot(normalize(vViewPosition), normal)), 2.2);
          gl_FragColor.rgb += rf * uRefl * (0.12 + 0.7 * fr);
        }`);
    };
    const court = new THREE.Mesh(new THREE.PlaneGeometry(PW, PH), cmat);
    court.rotation.x = -Math.PI / 2; court.receiveShadow = true; this.scene.add(court); this.court = court;
    const outer = new THREE.Mesh(new THREE.PlaneGeometry(140, 110), new THREE.MeshStandardMaterial({ color: 0x0c0f15, roughness: 0.9 }));
    outer.rotation.x = -Math.PI / 2; outer.position.y = -0.02; this.scene.add(outer);
    // Lichtkegel auf dem Boden
    const glow = canvasTex(128, 128, (c) => { const g = c.createRadialGradient(64, 64, 0, 64, 64, 64); g.addColorStop(0, 'rgba(255,255,255,.55)'); g.addColorStop(1, 'rgba(255,255,255,0)'); c.fillStyle = g; c.fillRect(0, 0, 128, 128); });
    this.glowTex = glow;
    for (const [x, z, s] of [[-11, -3, 17], [11, -3, 17], [0, 4, 20], [-17, 3, 13], [17, 3, 13]]) {
      const p = new THREE.Mesh(new THREE.PlaneGeometry(s, s), new THREE.MeshBasicMaterial({ map: glow, transparent: true, opacity: 0.1, blending: THREE.AdditiveBlending, depthWrite: false }));
      p.rotation.x = -Math.PI / 2; p.position.set(x, 0.015, z); this.scene.add(p);
    }
  }

  buildGoals() {
    const stripe = canvasTex(16, 160, (c) => { for (let i = 0; i < 10; i++) { c.fillStyle = i % 2 ? '#f4f4f4' : '#e0202b'; c.fillRect(0, i * 16, 16, 16); } });
    const pm = new THREE.MeshStandardMaterial({ map: stripe, roughness: 0.5 });
    const net = canvasTex(64, 64, (c) => { c.strokeStyle = 'rgba(255,255,255,.75)'; c.lineWidth = 2; c.strokeRect(0, 0, 64, 64); c.beginPath(); c.moveTo(32, 0); c.lineTo(32, 64); c.moveTo(0, 32); c.lineTo(64, 32); c.stroke(); });
    net.wrapS = net.wrapT = THREE.RepeatWrapping;
    this.nets = [];
    for (const dir of [-1, 1]) {
      const g = new THREE.Group(); g.position.set(dir * 20, 0, 0);
      const post = z => { const m = new THREE.Mesh(new THREE.BoxGeometry(0.08, 2.08, 0.08), pm); m.position.set(dir * 0.04, 1.04, z); g.add(m); };
      post(-1.54); post(1.54);
      const bar = new THREE.Mesh(new THREE.BoxGeometry(0.08, 3.16, 0.08), pm); bar.rotation.x = Math.PI / 2; bar.position.set(dir * 0.04, 2.04, 0); g.add(bar);
      const nm = (w, h, rx, ry, x, y, z, ru, rv) => {
        const t = net.clone(); t.needsUpdate = true; t.repeat.set(ru, rv);
        const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ map: t, transparent: true, opacity: 0.55, side: THREE.DoubleSide, depthWrite: false }));
        m.rotation.set(rx, ry, 0); m.position.set(x, y, z); g.add(m); return m;
      };
      const back = nm(3.08, 2.0, 0, Math.PI / 2, dir * 1.0, 1.0, 0, 15, 10);
      nm(1.0, 2.0, 0, 0, dir * 0.5, 1.0, -1.54, 5, 10); nm(1.0, 2.0, 0, 0, dir * 0.5, 1.0, 1.54, 5, 10);
      const top = nm(1.0, 3.08, Math.PI / 2, 0, dir * 0.5, 2.04, 0, 5, 15);
      this.nets.push({ back, top, dir, kick: 0, all: g.children.filter(o => o.material && o.material.transparent) });
      this.scene.add(g);
    }
  }

  buildBoards() {
    // Bandenwerbung: der Spielname und frei erfundene Sponsoren, acht gleich breite LED-Felder
    const ads = [[NAME, '#ffd23a', '#111318'], ['KLEBSTARK', '#0b1a3a', '#ffffff'], ['TORHUNGER', '#c8102e', '#ffffff'], [NAME + ' HANDBALL', '#111318', '#ffd23a'],
      ['FLINKFUSS', '#f4f4f4', '#123a8a'], ['BLITZWURF', '#0f6b45', '#ffffff'], ['NORDKURVE', '#123a8a', '#ffd23a'], ['SIEBENMEILEN', '#2a2f3a', '#ffffff']];
    const tex = canvasTex(2048, 64, (c) => {
      c.textAlign = 'center'; c.textBaseline = 'middle'; c.font = '900 italic 38px "Arial Narrow", Arial, sans-serif';
      ads.forEach((a, i) => { c.fillStyle = a[1]; c.fillRect(i * 256, 0, 256, 64); c.fillStyle = 'rgba(0,0,0,.25)'; c.fillRect(i * 256 + 254, 0, 2, 64); c.fillStyle = a[2]; c.fillText(a[0], i * 256 + 128, 34, 232); });
    });
    tex.wrapS = THREE.RepeatWrapping; this.boardTex = tex;
    // WECONN3CT: eigenes Feld in der Bande (statt eines erfundenen Sponsors) und alle halbe Minute die ganze Bande als Banner.
    // Gezeichnet wird zuerst die nachgebaute Wortmarke. Liegt das echte Logo als Datei vor (img/weconn3ct.png) oder lässt es sich von der
    // Firmenseite laden, ersetzt es die Zeichnung.
    const wcDraw = (c, x, w, h, img) => {
      c.fillStyle = '#ffffff'; c.fillRect(x, 0, w, h);
      if (img) { const s = Math.min((w - 20) / img.width, (h - 14) / img.height) * 0.86; c.drawImage(img, x + (w - img.width * s) / 2, (h - img.height * s) / 2, img.width * s, img.height * s); return; }
      const g = c.createLinearGradient(x + w * 0.2, 0, x + w * 0.8, 0); g.addColorStop(0, '#2b3f8f'); g.addColorStop(0.45, '#7a4fd0'); g.addColorStop(1, '#3f6fd8');
      c.fillStyle = g; c.strokeStyle = g; c.textBaseline = 'middle'; c.textAlign = 'left'; c.font = '300 30px "Helvetica Neue", "Segoe UI", Arial, sans-serif';
      const parts = ['W', 'E', '\u221e', 'N', 'N', '3', 'C', 'T'], gap = 7; let tw = 0; const ws = parts.map(p => { const v = p === '\u221e' ? 40 : c.measureText(p).width; tw += v + gap; return v; });
      let px = x + (w - tw + gap) / 2;
      parts.forEach((p, i) => {
        if (p === '\u221e') { const cx = px + 20, cy = h / 2 + 1, a = 18; c.lineWidth = 3; c.beginPath(); for (let k = 0; k <= 64; k++) { const t = k / 64 * Math.PI * 2, d = 1 + Math.sin(t) * Math.sin(t), X = cx + a * Math.cos(t) / d, Y = cy + a * 1.25 * Math.sin(t) * Math.cos(t) / d; if (k) c.lineTo(X, Y); else c.moveTo(X, Y); } c.closePath(); c.stroke(); }
        else c.fillText(p, px, h / 2 + 2);
        px += ws[i] + gap;
      });
    };
    const wcTex = canvasTex(1024, 64, (c) => { for (let i = 0; i < 4; i++) wcDraw(c, i * 256, 256, 64, null); });
    wcTex.wrapS = THREE.RepeatWrapping; this.boardMats = [];
    const wcApply = (img) => {
      const c = tex.image.getContext('2d'); wcDraw(c, 7 * 256, 256, 64, img); c.fillStyle = 'rgba(0,0,0,.25)'; c.fillRect(7 * 256 + 254, 0, 2, 64); tex.needsUpdate = true; for (const t of this.boards || []) t.needsUpdate = true;
      const c2 = wcTex.image.getContext('2d'); for (let i = 0; i < 4; i++) wcDraw(c2, i * 256, 256, 64, img); wcTex.needsUpdate = true; for (const b of this.boardMats) b.wc.needsUpdate = true;
    };
    wcApply(null);
    if (typeof Image !== 'undefined') {
      const tryLoad = (list) => { if (!list.length) return; const im = new Image(); im.crossOrigin = 'anonymous'; im.onload = () => { try { wcApply(im); if (this.wcDecal) this.wcDecal(im); } catch (e) { } }; im.onerror = () => tryLoad(list.slice(1)); im.src = list[0]; };
      tryLoad(['img/weconn3ct.png', 'https://www.weconn3ct.de/assets/logo.png']);
    }
    const mk = (len, x, z, ry, rep) => {
      const t = tex.clone(); t.needsUpdate = true; t.wrapS = THREE.RepeatWrapping; t.repeat.x = rep;
      const mats = [0, 1, 2, 3, 4, 5].map(i => i === 4 ? new THREE.MeshBasicMaterial({ map: t }) : new THREE.MeshStandardMaterial({ color: 0x0a0c11 }));
      const m = new THREE.Mesh(new THREE.BoxGeometry(len, 0.95, 0.14), mats); m.position.set(x, 0.475, z); m.rotation.y = ry; this.scene.add(m);
      (this.boards = this.boards || []).push(t);
      const wc = wcTex.clone(); wc.needsUpdate = true; wc.wrapS = THREE.RepeatWrapping; wc.repeat.x = rep * 1.5; this.boardMats.push({ mat: mats[4], t, wc });
      return m;
    };
    mk(45, 0, -11.45, 0, 1.4); mk(22.9, -22.5, 0, Math.PI / 2, 0.7); mk(22.9, 22.5, 0, -Math.PI / 2, 0.7);
    this.nearObjs = [mk(45, 0, 11.45, Math.PI, 1.4)];
  }

  buildStands() {
    const seats = [];
    const aisle = v => Math.abs(((v + 24 + 96) % 9.6) - 4.8) < 0.55;      // alle 9,6 m ein Treppenaufgang
    const add = (x, y, z) => seats.push([x, y, z]);
    for (let i = 0; i < 13; i++) for (let x = -24; x <= 24; x += 0.64) if (!aisle(x)) add(x + (i % 2) * 0.32, 1.25 + i * 0.56, -13 - i * 0.82);
    for (let i = 0; i < 6; i++) for (let x = -26; x <= 26; x += 0.8) if (!aisle(x)) add(x + (i % 2) * 0.4, 10.2 + i * 0.62, -25.2 - i * 0.9);   // Oberrang
    for (const d of [-1, 1]) for (let i = 0; i < 11; i++) for (let z = -11.5; z <= 13; z += 0.64) add(d * (24.2 + i * 0.82), 1.25 + i * 0.56, z + (i % 2) * 0.32);
    const slab = new THREE.MeshStandardMaterial({ color: 0x11141b, roughness: 0.95 });
    const s1 = new THREE.Mesh(new THREE.BoxGeometry(54, 0.4, 14), slab); s1.position.set(0, 4.0, -18.4); s1.rotation.x = 0.6; this.scene.add(s1);
    const s2 = new THREE.Mesh(new THREE.BoxGeometry(54, 0.4, 14), slab); s2.position.set(0, 4.0, 18.4); s2.rotation.x = -0.6; this.scene.add(s2); this.nearObjs.push(s2);
    const wall2 = new THREE.Mesh(new THREE.BoxGeometry(90, 16, 0.5), new THREE.MeshStandardMaterial({ color: 0x0a0c11, roughness: 1 })); wall2.position.set(0, 12, 33.5); this.scene.add(wall2); this.nearObjs.push(wall2);
    const nearSeats = []; for (let i = 0; i < 13; i++) for (let x = -24; x <= 24; x += 0.64) if (!aisle(x)) nearSeats.push([x + (i % 2) * 0.32, 1.25 + i * 0.56, 13 + i * 0.82]);
    for (let i = 0; i < 6; i++) for (let x = -26; x <= 26; x += 0.8) if (!aisle(x)) nearSeats.push([x + (i % 2) * 0.4, 10.2 + i * 0.62, 25.2 + i * 0.9]);
    for (const d of [-1, 1]) { const s = new THREE.Mesh(new THREE.BoxGeometry(12, 0.4, 30), slab); s.position.set(d * 28.6, 3.5, 0.8); s.rotation.z = d * 0.6; this.scene.add(s); }
    const wall = new THREE.Mesh(new THREE.BoxGeometry(90, 16, 0.5), new THREE.MeshStandardMaterial({ color: 0x0a0c11, roughness: 1 })); wall.position.set(0, 12, -33.5); this.scene.add(wall);
    // Oberrang: Betonstufen, Brüstung mit Leuchtband, darunter der dunkle Umgang
    const ribbon = canvasTex(1024, 32, (c) => { c.fillStyle = '#0b1020'; c.fillRect(0, 0, 1024, 32); c.font = '900 italic 22px "Arial Narrow", Arial, sans-serif'; c.textBaseline = 'middle'; c.fillStyle = '#ffd23a'; for (let i = 0; i < 4; i++) { c.fillText(NAME + ' HANDBALL', i * 256 + 14, 17); c.fillStyle = i % 2 ? '#ffd23a' : '#9fc0ff'; } });
    ribbon.wrapS = THREE.RepeatWrapping; ribbon.repeat.x = 3; this.ribbon = ribbon;
    for (const d of [-1, 1]) {
      const up = new THREE.Mesh(new THREE.BoxGeometry(56, 0.4, 7.4), slab); up.position.set(0, 11.2, d * 27.6); up.rotation.x = d * -0.6; this.scene.add(up);
      const fas = new THREE.Mesh(new THREE.BoxGeometry(56, 1.1, 0.3), new THREE.MeshStandardMaterial({ color: 0x0b0e15, roughness: 0.8 })); fas.position.set(0, 9.2, d * 24.3); this.scene.add(fas);
      const led = new THREE.Mesh(new THREE.PlaneGeometry(56, 0.55), new THREE.MeshBasicMaterial({ map: ribbon })); led.position.set(0, 9.25, d * 24.14); if (d > 0) led.rotation.y = Math.PI; this.scene.add(led);
      const gap = new THREE.Mesh(new THREE.BoxGeometry(56, 1.2, 0.3), new THREE.MeshBasicMaterial({ color: 0x030406 })); gap.position.set(0, 8.3, d * 24.6); this.scene.add(gap);
      if (d > 0) this.nearObjs.push(up, fas, led, gap);
      // blaue Bande zwischen LED-Bande und erster Reihe
      const hb = new THREE.Mesh(new THREE.BoxGeometry(46, 1.2, 0.12), new THREE.MeshStandardMaterial({ color: 0x1b4fa0, roughness: 0.85 })); hb.position.set(0, 0.6, d * 12.25); this.scene.add(hb); if (d > 0) this.nearObjs.push(hb);
      const he = new THREE.Mesh(new THREE.BoxGeometry(0.12, 1.2, 24.6), new THREE.MeshStandardMaterial({ color: 0x1b4fa0, roughness: 0.85 })); he.position.set(d * 23.4, 0.6, 0); this.scene.add(he);
    }
    // Treppen in den Aufgängen
    const stairM = new THREE.MeshLambertMaterial({ color: 0x2a3142 });
    for (let x = -24 + 4.8; x <= 24; x += 9.6) for (const d of [-1, 1]) { const st = new THREE.Mesh(new THREE.BoxGeometry(0.9, 0.12, 12.6), stairM); st.position.set(x, 4.35, d * 18.0); st.rotation.x = d * -0.6; this.scene.add(st); if (d > 0) this.nearObjs.push(st); }
    // wenige Dreiecke je Zuschauer: auf die Entfernung sieht man den Unterschied nicht, auf dem Handy zählt jeder
    const body = new THREE.CapsuleGeometry(0.2, 0.3, 1, 5); body.scale(1.22, 1, 0.74);
    const head = new THREE.SphereGeometry(0.118, 5, 3), hair = new THREE.SphereGeometry(0.128, 5, 2, 0, Math.PI * 2, 0, Math.PI * 0.52);
    const bm = new THREE.MeshLambertMaterial({ color: 0x8d94a3 }), hm = new THREE.MeshLambertMaterial({ color: 0xa9a9a9 }), am = new THREE.MeshLambertMaterial({ color: 0xffffff });
    const hairs = [0x1a1512, 0x2b1d14, 0x4a3320, 0x6b4a2a, 0xb08a4e, 0x8a8a8a, 0x111111, 0x3a2a22];
    const cloth = [0x2a3a5e, 0x40485a, 0x6b7280, 0x8a2f3a, 0x1f2937, 0xb9c2d0, 0x35506b, 0x574b3f, 0x1d4d3a];
    const skin = [0xe6c1a4, 0xc99873, 0x9a6b4c, 0xf0d2bb];
    this.crowd = [];
    const groups = [[], [], [], nearSeats];
    for (const s of seats) groups[(Math.random() * 3) | 0].push(s);
    const o = new THREE.Object3D(), col = new THREE.Color();
    for (const gp of groups) {
      const bi = new THREE.InstancedMesh(body, bm, gp.length), hi = new THREE.InstancedMesh(head, hm, gp.length), ai = new THREE.InstancedMesh(hair, am, gp.length);
      gp.forEach((s, i) => {
        // das Licht liegt auf dem Spielfeld: die oberen Reihen stehen im Halbdunkel
        const dim = clamp(0.86 - (s[1] - 1.25) * 0.072, 0.34, 0.86), sz = 0.92 + Math.random() * 0.16, lean = (Math.random() - 0.5) * 0.16;
        o.scale.set(sz, sz, sz); o.rotation.set(0, 0, lean);
        o.position.set(s[0], s[1] + 0.02, s[2]); o.updateMatrix(); bi.setMatrixAt(i, o.matrix);
        o.position.set(s[0] - lean * 0.4, s[1] + 0.47 * sz, s[2]); o.updateMatrix(); hi.setMatrixAt(i, o.matrix); ai.setMatrixAt(i, o.matrix);
        bi.setColorAt(i, col.setHex(cloth[(Math.random() * cloth.length) | 0]).multiplyScalar(dim)); hi.setColorAt(i, col.setHex(skin[(Math.random() * skin.length) | 0]).multiplyScalar(dim));
        ai.setColorAt(i, col.setHex(hairs[(Math.random() * hairs.length) | 0]).multiplyScalar(dim));
      });
      o.scale.set(1, 1, 1); o.rotation.set(0, 0, 0);
      bi.userData.seats = gp; this.scene.add(bi); this.scene.add(hi); this.scene.add(ai);
      this.crowd.push({ bi, hi, ai, ph: Math.random() * 6 }); if (gp === nearSeats) this.nearObjs.push(bi, hi, ai);
    }
    this.fanMat = bm;
    const sm = new THREE.MeshLambertMaterial({ color: 0x1b2333 }), rows = [];
    for (let i = 0; i < 13; i++) { rows.push([49.5, 0, 1.0 + i * 0.56, -13.22 - i * 0.82, 0]); rows.push([49.5, 0, 1.0 + i * 0.56, 13.22 + i * 0.82, 1]); }
    for (const d of [-1, 1]) for (let i = 0; i < 11; i++) rows.push([25, d * (24.42 + i * 0.82), 1.0 + i * 0.56, 0.75, 2]);
    for (const w of rows) { const m = new THREE.Mesh(new THREE.BoxGeometry(w[4] === 2 ? 0.08 : w[0], 0.5, w[4] === 2 ? w[0] : 0.08), sm); m.position.set(w[4] === 2 ? w[1] : 0, w[2], w[4] === 2 ? w[3] : w[3]); this.scene.add(m); if (w[4] === 1) this.nearObjs.push(m); }
  }

  // Videowürfel unter dem Dach: vier Seiten mit Spielstand
  buildCube() {
    const cv = document.createElement('canvas'); cv.width = 512; cv.height = 256; this.cubeCv = cv;
    const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace; this.cubeTex = t;
    const g = new THREE.Group(); g.position.set(0, 13.4, 0);
    const body = new THREE.Mesh(new THREE.BoxGeometry(5.2, 3.0, 5.2), new THREE.MeshStandardMaterial({ color: 0x0b0d12, roughness: 0.6 })); g.add(body);
    const sm = new THREE.MeshBasicMaterial({ map: t });
    for (let i = 0; i < 4; i++) { const s = new THREE.Mesh(new THREE.PlaneGeometry(4.9, 2.5), sm); const a = i * Math.PI / 2; s.position.set(Math.sin(a) * 2.62, 0, Math.cos(a) * 2.62); s.rotation.y = a; g.add(s); }
    const ring = new THREE.Mesh(new THREE.BoxGeometry(5.6, 0.3, 5.6), new THREE.MeshBasicMaterial({ color: 0xffd23a })); ring.position.y = -1.65; g.add(ring);
    for (const [x, z] of [[-2, -2], [2, -2], [-2, 2], [2, 2]]) { const w = new THREE.Mesh(new THREE.BoxGeometry(0.06, 3.2, 0.06), new THREE.MeshBasicMaterial({ color: 0x20242c })); w.position.set(x, 3.1, z); g.add(w); }
    this.scene.add(g); this.drawCube(null);
  }
  drawCube(S) {
    const c = this.cubeCv.getContext('2d'); c.fillStyle = '#0a0e17'; c.fillRect(0, 0, 512, 256);
    c.textAlign = 'center'; c.textBaseline = 'middle';
    if (!S) { c.fillStyle = '#ffd23a'; c.font = '900 italic 110px "Arial Narrow", Arial, sans-serif'; c.fillText(NAME, 256, 132); }
    else {
      const k = this.kits || [{ main: '#ffffff' }, { main: '#ffffff' }];
      c.fillStyle = k[0].main; c.fillRect(0, 0, 256, 14); c.fillStyle = k[1].main; c.fillRect(256, 0, 256, 14);
      c.fillStyle = '#ffffff'; c.font = '800 54px "Arial Narrow", Arial, sans-serif'; c.fillText(S.teams[0].abbr, 128, 62); c.fillText(S.teams[1].abbr, 384, 62);
      c.font = '900 150px "Arial Narrow", Arial, sans-serif'; c.fillText(String(S.score[0]), 128, 172); c.fillText(String(S.score[1]), 384, 172);
      c.fillStyle = '#ffd23a'; c.fillRect(252, 96, 8, 150);
    }
    this.cubeTex.needsUpdate = true; this.cubeScore = S ? S.score[0] * 100 + S.score[1] : -1;
  }

  // Leben am Spielfeldrand: Auswechselbänke mit Spielern in Vereinsfarben, Trainer, Kampfgericht und Fotografen hinter den Toren
  buildSideline() {
    const P = [];   // [x, y, z, drehung, teil, farbe, sx, sy, sz]
    const torso = new THREE.CapsuleGeometry(0.2, 0.34, 2, 8); torso.scale(1.2, 1, 0.75);
    const head = new THREE.SphereGeometry(0.115, 10, 8), hair = new THREE.SphereGeometry(0.124, 10, 6, 0, Math.PI * 2, 0, Math.PI * 0.52), limb = new THREE.BoxGeometry(1, 1, 1);
    const skins = [0xe6c1a4, 0xc99873, 0x9a6b4c, 0xf0d2bb], hairs = [0x1a1512, 0x2b1d14, 0x4a3320, 0x8a6a3a, 0x111111];
    const pick = a => a[(Math.random() * a.length) | 0];
    const seated = (x, z, ry, shirt, legs, tag) => {
      const sk = pick(skins), fx = Math.sin(ry), fz = Math.cos(ry);
      P.push([x, 0.86, z, ry, 0, shirt, 1, 1, 1, tag], [x, 1.33, z, ry, 1, sk, 1, 1, 1], [x, 1.33, z, ry, 2, pick(hairs), 1, 1, 1]);
      P.push([x + fx * 0.24, 0.56, z + fz * 0.24, ry, 3, legs, 0.34, 0.15, 0.5, tag ? tag + 2 : 0], [x + fx * 0.47, 0.28, z + fz * 0.47, ry, 3, sk, 0.3, 0.5, 0.13]);
    };
    const standing = (x, z, ry, shirt, legs) => {
      const sk = pick(skins);
      P.push([x, 1.2, z, ry, 0, shirt, 1, 1.12, 1], [x, 1.72, z, ry, 1, sk, 1, 1, 1], [x, 1.72, z, ry, 2, pick(hairs), 1, 1, 1], [x, 0.46, z, ry, 3, legs, 0.36, 0.92, 0.2]);
    };
    const bench = new THREE.MeshStandardMaterial({ color: 0x1a1f2b, roughness: 0.7 });
    const add = (m) => { m.traverse(o => o.layers.enable(1)); this.scene.add(m); return m; };
    for (const d of [-1, 1]) {
      const b = new THREE.Mesh(new THREE.BoxGeometry(5.6, 0.1, 0.42), bench); b.position.set(d * 7.2, 0.46, -10.86); add(b);
      const bk = new THREE.Mesh(new THREE.BoxGeometry(5.6, 0.5, 0.06), bench); bk.position.set(d * 7.2, 0.78, -11.08); add(bk);
      for (let i = 0; i < 7; i++) seated(d * (4.75 + i * 0.8), -10.84, 0, 0xffffff, 0x222222, d < 0 ? 1 : 2);
      standing(d * 3.3, -10.5, d * -0.5, 0x161a22, 0x161a22);          // Trainer
    }
    // Kampfgericht in der Mitte
    const tb = new THREE.Mesh(new THREE.BoxGeometry(3.4, 0.76, 0.5), new THREE.MeshStandardMaterial({ color: 0x0d1018, roughness: 0.5 })); tb.position.set(0, 0.38, -10.72); add(tb);
    const led = new THREE.Mesh(new THREE.PlaneGeometry(3.3, 0.6), new THREE.MeshBasicMaterial({ map: canvasTex(512, 96, (c) => { c.fillStyle = '#ffd23a'; c.fillRect(0, 0, 512, 96); c.fillStyle = '#0a0e17'; c.font = '900 italic 62px "Arial Narrow", Arial, sans-serif'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText(NAME + ' HANDBALL', 256, 52, 480); }) }));
    led.position.set(0, 0.4, -10.465); add(led);
    for (const x of [-1, 0, 1]) seated(x * 0.95, -11.02, 0, 0x2a3140, 0x1c2029, 0);
    // Fotografen sitzen hinter der Torauslinie neben den Toren
    const cams = [];
    for (const d of [-1, 1]) for (const z of [-6.4, -5.2, -3.9, 3.9, 5.1, 6.5]) {
      const x = d * (21.25 + Math.random() * 0.35), ry = d > 0 ? -Math.PI / 2 : Math.PI / 2;
      const sk = pick(skins), fx = Math.sin(ry), fz = Math.cos(ry);
      P.push([x, 0.5, z, ry, 0, pick([0x20242c, 0x2c3340, 0x3a3f4a, 0x1d2a3a]), 1, 1, 1], [x, 0.96, z, ry, 1, sk, 1, 1, 1], [x, 0.96, z, ry, 2, pick(hairs), 1, 1, 1], [x + fx * 0.3, 0.13, z + fz * 0.3, ry, 3, 0x1c2029, 0.4, 0.16, 0.6]);
      cams.push([x + fx * 0.3, 0.9, z + fz * 0.3, ry]);
    }
    const geo = [torso, head, hair, limb], mats = geo.map(() => new THREE.MeshLambertMaterial({ color: 0xffffff }));
    const o = new THREE.Object3D(), col = new THREE.Color(); this.benchInst = [];
    for (let k = 0; k < 4; k++) {
      const L = P.filter(q => q[4] === k), im = new THREE.InstancedMesh(geo[k], mats[k], L.length);
      L.forEach((q, i) => { o.position.set(q[0], q[1], q[2]); o.rotation.set(0, q[3], 0); o.scale.set(q[6], q[7], q[8]); o.updateMatrix(); im.setMatrixAt(i, o.matrix); im.setColorAt(i, col.setHex(q[5])); });
      im.userData.list = L; add(im); this.benchInst.push(im);
    }
    const cg = new THREE.BoxGeometry(0.2, 0.14, 0.34), ci = new THREE.InstancedMesh(cg, new THREE.MeshStandardMaterial({ color: 0x0b0d12, roughness: 0.4 }), cams.length);
    cams.forEach((q, i) => { o.position.set(q[0], q[1], q[2]); o.rotation.set(0, q[3], 0); o.scale.set(1, 1, 1); o.updateMatrix(); ci.setMatrixAt(i, o.matrix); }); add(ci);
  }
  // Bankspieler tragen die Farben ihres Teams
  dressBench(homeHex, awayHex, homeTrim, awayTrim) {
    if (!this.benchInst) return; const col = new THREE.Color();
    for (const im of this.benchInst) { im.userData.list.forEach((q, i) => { const tag = q[9] || 0; if (!tag) return; const home = tag === 1 || tag === 3; col.set(tag > 2 ? (home ? homeTrim : awayTrim) : (home ? homeHex : awayHex)); im.setColorAt(i, col); }); if (im.instanceColor) im.instanceColor.needsUpdate = true; }
  }

  colorCrowd(homeHex, awayHex) {
    const col = new THREE.Color(), h = new THREE.Color(homeHex), a = new THREE.Color(awayHex);
    for (const g of this.crowd) {
      const seats = g.bi.userData.seats;
      for (let i = 0; i < seats.length; i++) {
        const r = Math.random(); if (r > 0.3) continue;
        const away = seats[i][0] > 17;
        col.copy(away ? a : h).lerp(new THREE.Color(0x3a4050), 0.35).multiplyScalar(0.62 * clamp(1.0 - (seats[i][1] - 1.25) * 0.08, 0.4, 1)); g.bi.setColorAt(i, col);
      }
      g.bi.instanceColor.needsUpdate = true;
    }
  }

  buildRig() {
    const tm = new THREE.MeshStandardMaterial({ color: 0x1b1f28, roughness: 0.8 });
    const lm = new THREE.MeshBasicMaterial({ color: 0xffffff }); this.rigObjs = [];
    for (const z of [-9, 3]) {
      const t = new THREE.Mesh(new THREE.BoxGeometry(50, 0.35, 0.35), tm); t.position.set(0, 17.5, z); this.scene.add(t); this.rigObjs.push(t);
      for (let x = -21; x <= 21; x += 6) {
        const l = new THREE.Mesh(new THREE.BoxGeometry(1.5, 0.12, 0.7), lm); l.position.set(x, 17.25, z); this.scene.add(l); this.rigObjs.push(l);
        const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: this.glowTex, color: 0xcfe0ff, transparent: true, opacity: 0.5, blending: THREE.AdditiveBlending, depthWrite: false }));
        s.position.set(x, 17.2, z); s.scale.setScalar(5); this.scene.add(s); this.rigObjs.push(s);
      }
    }
  }

  buildBall() {
    // Handball: 32 vernähte Felder (12 Fünfecke, 20 Sechsecke) wie bei einem handgenähten Lederball. Eigene Farbgebung, kein Markenmuster.
    // Die Felder werden im Shader aus der Richtung auf der Kugel bestimmt, die Nähte bleiben dadurch in jeder Entfernung sauber.
    const ph = (1 + Math.sqrt(5)) / 2, C = [];
    const cyc = (a, b, c) => [[a, b, c], [c, a, b], [b, c, a]];
    for (const s1 of [1, -1]) for (const s2 of [1, -1]) for (const v of cyc(0, s1, s2 * ph)) C.push([v, s1 * s2 > 0 ? 0 : 2]);
    for (const s1 of [1, -1]) for (const s2 of [1, -1]) { for (const s3 of [1, -1]) C.push([[s1, s2, s3], 1]); for (const v of cyc(0, s1 / ph, s2 * ph)) C.push([v, 1]); }
    let code = '';
    for (const [v, kind] of C) { const l = Math.hypot(v[0], v[1], v[2]), w = kind !== 1 ? 1 / 2.327 : 1 / 2.267;
      code += `bs = dot( bn, vec3( ${(v[0] / l).toFixed(5)}, ${(v[1] / l).toFixed(5)}, ${(v[2] / l).toFixed(5)} ) ) * ${w.toFixed(5)}; if ( bs > b1 ) { b2 = b1; b1 = bs; bk = ${kind}.0; } else if ( bs > b2 ) b2 = bs;\n`; }
    const mat = new THREE.MeshStandardMaterial({ roughness: 0.62, metalness: 0, emissive: 0x161616 });
    mat.onBeforeCompile = sh => {
      sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vBallN;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvBallN = position;');
      sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vBallN;').replace('#include <map_fragment>', `
        vec3 bn = normalize( vBallN ); float b1 = -1.0, b2 = -1.0, bs, bk = 0.0;
        ${code}
        vec3 bc = bk < 0.5 ? vec3( 0.03, 0.13, 0.58 ) : bk < 1.5 ? vec3( 0.9, 0.88, 0.82 ) : vec3( 0.72, 0.04, 0.04 );
        diffuseColor.rgb = mix( vec3( 0.02, 0.022, 0.03 ), bc, smoothstep( 0.0015, 0.007, b1 - b2 ) );`);
    };
    this.ball = new THREE.Mesh(new THREE.SphereGeometry(0.11, 24, 18), mat);
    this.ball.castShadow = true; this.scene.add(this.ball);
    this.ballBlob = new THREE.Mesh(new THREE.CircleGeometry(0.2, 16), blobM.clone()); this.ballBlob.rotation.x = -Math.PI / 2; this.scene.add(this.ballBlob);
    this.trail = [];
    for (let i = 0; i < 7; i++) {
      const m = new THREE.Mesh(new THREE.SphereGeometry(0.12 - i * 0.012, 8, 6), new THREE.MeshBasicMaterial({ color: 0xffe04a, transparent: true, opacity: 0, depthWrite: false }));
      this.scene.add(m); this.trail.push(m);
    }
    this.hist = [];
  }

  buildMarkers() {
    const ring = (a, b, col) => { const m = new THREE.Mesh(new THREE.RingGeometry(a, b, 40), new THREE.MeshBasicMaterial({ color: col, transparent: true, opacity: 0.95, side: THREE.DoubleSide, depthWrite: false })); m.rotation.x = -Math.PI / 2; m.visible = false; this.scene.add(m); return m; };
    this.ctrlRing = [ring(0.56, 0.7, 0xffffff), ring(0.56, 0.7, 0xffffff)];
    this.passRing = ring(0.5, 0.58, 0xffd23a);
    // Zielanzeige im Tor, solange der eigene Spieler zum Wurf ausholt
    this.aim = new THREE.Mesh(new THREE.RingGeometry(0.22, 0.3, 24), new THREE.MeshBasicMaterial({ color: 0xffd23a, transparent: true, opacity: 0.9, side: THREE.DoubleSide, depthTest: false })); this.aim.rotation.y = Math.PI / 2; this.aim.visible = false; this.aim.renderOrder = 9; this.scene.add(this.aim);
    this.stealRing = ring(0.62, 0.8, 0x39d98a); this.stealState = 0; this.fire = 0; this._v = new THREE.Vector3();
    // Festmachen: ein Ring um den Ballführer füllt sich in drei Sekunden, erst gelb, im festen Griff rot
    this.festGeo = []; for (let k = 1; k <= 24; k++) this.festGeo.push(new THREE.RingGeometry(1.2, 1.5, 48, 1, Math.PI / 2, -k / 24 * Math.PI * 2));
    this.festRing = ring(1.2, 1.5, 0xffd23a); this.festRing.geometry.dispose(); this.festRing.geometry = this.festGeo[0]; this.festRing.renderOrder = 8;
    this.festBack = ring(1.2, 1.5, 0x000000); this.festBack.material.opacity = 0.4;
    this.arrow = new THREE.Mesh(new THREE.ConeGeometry(0.17, 0.32, 4), new THREE.MeshBasicMaterial({ color: 0xffd23a })); this.arrow.rotation.x = Math.PI; this.arrow.visible = false; this.scene.add(this.arrow);
    const lg = new THREE.BufferGeometry(); lg.setAttribute('position', new THREE.BufferAttribute(new Float32Array(6), 3));
    this.passLine = new THREE.Line(lg, new THREE.LineBasicMaterial({ color: 0xffd23a, transparent: true, opacity: 0.55 })); this.passLine.visible = false; this.passLine.frustumCulled = false; this.scene.add(this.passLine);
    this.tagCanvas = document.createElement('canvas'); this.tagCanvas.width = 256; this.tagCanvas.height = 64;
    this.tagTex = new THREE.CanvasTexture(this.tagCanvas); this.tagTex.colorSpace = THREE.SRGBColorSpace;
    this.tag = new THREE.Sprite(new THREE.SpriteMaterial({ map: this.tagTex, transparent: true, depthTest: false })); this.tag.scale.set(3.2, 0.8, 1); this.tag.visible = false; this.tag.renderOrder = 10; this.scene.add(this.tag);
    this.tagId = -1;
    // Konfetti
    const n = 220, pos = new Float32Array(n * 3);
    const cg = new THREE.BufferGeometry(); cg.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    this.conf = new THREE.Points(cg, new THREE.PointsMaterial({ size: 0.22, color: 0xffffff, transparent: true, opacity: 0, depthWrite: false }));
    this.conf.frustumCulled = false; this.confV = new Float32Array(n * 3); this.confT = 0; this.scene.add(this.conf);
  }

  // Auswechslung: nur die eine Figur neu aufbauen (neuer Name, neue Nummer, neues Aussehen)
  refig(S, id) {
    const old = this.figs[id]; if (!old) return;
    const kit = old.kit; this.players.remove(old.root); this.scene.remove(old.blob); old.dispose();
    const f = ATH ? new Athlete(kit, S.players[id]) : new Figure(kit, S.players[id]); this.figs[id] = f; this.players.add(f.root); f.root.traverse(o => o.layers.enable(1)); this.scene.add(f.blob);
  }
  // Vorschau bei der Mannschaftswahl: der stärkste Feldspieler des gewählten Teams steht im Trikot mit Ball da und dreht sich langsam.
  // Er wird in eine Ecke der Spielfläche gerendert, das Menü kopiert dieses Stück in sein kleines Vorschaufeld.
  setShow(team) {
    if (this.show && this.show.team === team && this.show.ath === !!ATH) return;
    if (!this.showScene) {
      const sc = this.showScene = new THREE.Scene(); sc.background = new THREE.Color(0x131b2c);
      sc.add(new THREE.HemisphereLight(0xdfe8ff, 0x20242e, 1.5));
      const key = new THREE.DirectionalLight(0xffffff, 2.4); key.position.set(2.5, 4, 4); sc.add(key);
      const rim = new THREE.DirectionalLight(0x9fc0ff, 1.6); rim.position.set(-3, 3, -4); sc.add(rim);
      const disc = new THREE.Mesh(new THREE.CircleGeometry(1.25, 40), new THREE.MeshStandardMaterial({ color: 0x1b3f86, roughness: 0.5 })); disc.rotation.x = -Math.PI / 2; sc.add(disc);
      const ring = new THREE.Mesh(new THREE.RingGeometry(1.25, 1.31, 48), new THREE.MeshBasicMaterial({ color: 0xffd23a })); ring.rotation.x = -Math.PI / 2; ring.position.y = 0.004; sc.add(ring);
      this.showBall = new THREE.Mesh(this.ball.geometry, this.ball.material); sc.add(this.showBall);
      this.showCam = new THREE.PerspectiveCamera(27, 0.6, 0.1, 50);
    }
    if (this.show) { this.showScene.remove(this.show.fig.root); this.showScene.remove(this.show.fig.blob); this.show.fig.dispose(); }
    const S = createMatch({ teams: [team, team], human: [false, false], halfLen: 150 });
    let best = 0; for (let i = 1; i < 6; i++) if (team.start[i].ovr > team.start[best].ovr) best = i;
    const p = S.players[best]; p.x = L / 2; p.y = W / 2; S.phase = 'play'; S.poss = 0; S.ball.state = 'held'; S.ball.holder = p.id;
    const fig = ATH ? new Athlete(team.kit, p) : new Figure(team.kit, p);
    this.showScene.add(fig.root); this.showScene.add(fig.blob);
    this.show = { team, ath: !!ATH, S, p, fig, t: 0, who: team.start[best] };
  }
  renderShow(dt, w, h) {
    let sh = this.show; if (!sh) return false;
    if (sh.ath !== !!ATH) { this.setShow(sh.team); sh = this.show; }
    sh.t += dt; sh.p.face = Math.PI / 2 + Math.sin(sh.t * 0.55) * 1.0;
    sh.fig.update(sh.S, sh.p, dt, sh.t, 0); sh.fig.hand(this._v); this.showBall.position.copy(this._v); this.showBall.rotation.y = sh.t;
    const r = this.renderer, cam = this.showCam, full = r.getSize(new THREE.Vector2());
    cam.aspect = w / h; cam.position.set(0, 1.25, 5.1); cam.lookAt(0, 1.04, 0); cam.updateProjectionMatrix();
    r.setViewport(0, 0, w, h); r.setScissor(0, 0, w, h); r.setScissorTest(true);
    r.render(this.showScene, cam);
    r.setScissorTest(false); r.setViewport(0, 0, full.x, full.y);
    return true;
  }
  setMatch(S, kits, keep) {
    this.lastS = S;
    for (const f of this.figs) { this.players.remove(f.root); this.scene.remove(f.blob); f.dispose(); }
    for (const q of this.refs || []) { this.players.remove(q.f.root); q.f.dispose(); }
    if (!keep) this.defK = 0;
    this.figs = [];
    const gkCols = ['#c6f432', '#ff7a1a', '#19d3ff', '#ff3ea5'];
    const far = (a, b) => { const x = new THREE.Color(a), y = new THREE.Color(b); return Math.hypot(x.r - y.r, x.g - y.g, x.b - y.b) > 0.45; };
    const gk = [];
    for (let t = 0; t < 2; t++) gk[t] = gkCols.find(c => far(c, kits[0].main) && far(c, kits[1].main) && c !== gk[0]) || gkCols[t];
    for (const p of S.players) {
      const kit = p.gk ? { main: gk[p.team], trim: '#14161b', num: '#14161b', pants: '#14161b' } : kits[p.team];
      const f = ATH ? new Athlete(kit, p) : new Figure(kit, p); this.figs.push(f); this.players.add(f.root); f.root.traverse(o => o.layers.enable(1)); this.scene.add(f.blob);
    }
    this.refs = [];
    try {
      const rk = { main: '#17191f', trim: '#ffd23a', num: '#17191f', pants: '#17191f' };
      for (let i = 0; i < 2; i++) {
        const rp = Object.assign({}, S.players[2 + i], { id: 90 + i, team: 2, role: 2, gk: false, name: '', num: '', x: 20, y: i ? 4 : 16.8, vx: 0, vy: 0, face: 0, out: 0, shot: null, jumpT: 0, h: 0, stun: 0, clamp: 0, clinch: 0, drib: false, open: false, prone: 0, blockT: 0, feint: 0, lunge: 0, swipe: 0, armT: -1 });
        const f = ATH ? new Athlete(rk, rp) : new Figure(rk, rp); this.players.add(f.root); f.root.traverse(o => o.layers.enable(1)); this.refs.push({ f, p: rp });
      }
    } catch (e) { this.refs = []; }
    this.kits = kits; this.drawCube(S); this.colorCrowd(kits[0].main, kits[1].main); this.dressBench(kits[0].main, kits[1].main, kits[0].trim || '#222222', kits[1].trim || '#222222');
    if (!keep) { this.camX = 0; this.camZ = 0; this.yaw = this.iyaw = S.poss === 0 ? 0 : Math.PI; this.hist.length = 0; this.tagId = -1; }
  }

  // Kamera ohne Schwenk auf den Ball setzen (Beginn und Ende einer Wiederholung)
  cut(S) { this.camX = X(S.ball.x); this.camZ = Z(S.ball.y); this.proX = null; }

  resize(w, h) { this.renderer.setSize(w, h, false); this.cam.aspect = w / h; this.cam.updateProjectionMatrix(); }

  event(e, S) {
    if (e.type === 'goal') {
      this.shake = 0.5; this.cheer = 2.6;
      const n = this.nets[e.team === 0 ? 1 : 0]; n.kick = 1;
      const gx = e.team === 0 ? 19 : -19, pos = this.conf.geometry.attributes.position.array, v = this.confV;
      for (let i = 0; i < pos.length; i += 3) { pos[i] = gx + (Math.random() - 0.5) * 9; pos[i + 1] = 5 + Math.random() * 6; pos[i + 2] = (Math.random() - 0.5) * 12; v[i] = (Math.random() - 0.5) * 2; v[i + 1] = -1 - Math.random() * 2.5; v[i + 2] = (Math.random() - 0.5) * 2; }
      this.conf.material.color.set(this.kits ? this.kits[e.team].main : '#ffffff'); this.confT = 2.6;
    }
    if (e.type === 'shot' && e.perfect) this.fire = 1;
    if (e.type === 'steal' && e.knock) this.shake = Math.max(this.shake, 0.1);
    if (e.type === 'save' || e.type === 'post' || e.type === 'block') { this.shake = 0.18; this.cheer = Math.max(this.cheer, 0.7); }
  }

  // ext: Zeit seit dem letzten Rechenschritt. Um so viel wird die Bewegung vorausgezeichnet, damit das Bild nicht ruckelt.
  update(S, dt, view, ext) {
    ext = ext || 0;
    this.time += dt; const time = this.time, b = S.ball;
    for (let i = 0; i < S.players.length; i++) { const f = this.figs[i]; f.update(S, S.players[i], dt, time, ext); f.blob.visible = !this.shadows; }
    if (this.refs && this.refs.length) try {
      const dir = S.poss === 0 ? 1 : -1, sb = S.ball, tg = [[clamp(sb.x - dir * 9, 3, 37), 16.9], [S.poss === 0 ? 40.55 : -0.55, 5.4]];
      this.refs.forEach((q, i) => {
        const p = q.p, dx = tg[i][0] - p.x, dy = tg[i][1] - p.y, d = Math.hypot(dx, dy), sp = Math.min(5.4, d * 2.2);
        p.vx = d > 0.08 ? dx / d * sp : 0; p.vy = d > 0.08 ? dy / d * sp : 0; if (dt > 0) { p.x += p.vx * dt; p.y += p.vy * dt; }
        const ta = d > 1 ? Math.atan2(p.vy, p.vx) : Math.atan2(sb.y - p.y, sb.x - p.x); p.face += wrap(ta - p.face) * Math.min(1, Math.max(dt, 0) * 8);
        q.f.update(S, p, dt, time, 0);
      });
    } catch (e) { for (const q of this.refs) this.players.remove(q.f.root); this.refs = []; }
    if (S.score && S.teams && this.cubeScore !== S.score[0] * 100 + S.score[1]) this.drawCube(S);   // Wiederholungen liefern nur Spieler und Ball, keinen Spielstand
    if (this.ribbon) this.ribbon.offset.x += dt * 0.02;
    // Ball: fliegt er, kommt die Lage aus der Spiellogik. Wird er gehalten, liegt er in der Wurfhand der Figur.
    const bh = b.state === 'held' ? S.players[b.holder] : b;
    const bx = X(b.x + bh.vx * ext), bz = Z(b.y + bh.vy * ext);
    this.ball.position.set(bx, Math.max(0.1, b.h), bz);
    if (b.state === 'held' && !bh.drib) { const v = this.figs[b.holder].hand(this._v, bh.gk); this.ball.position.set(v.x, Math.max(0.1, v.y), v.z); }
    const sp = Math.hypot(b.vx, b.vy);
    this.ball.rotation.z -= sp * dt * 2; this.ball.rotation.x += sp * dt;
    this.ballBlob.position.set(bx, 0.013, bz); this.ballBlob.material.opacity = b.state === 'held' ? 0 : 0.4; this.ballBlob.scale.setScalar(1 + b.h * 0.25);
    this.hist.unshift([bx, this.ball.position.y, bz]); if (this.hist.length > 16) this.hist.pop();
    const fast = (b.state === 'shot' || (b.state === 'pass' && sp > 17));
    if (b.state !== 'shot') this.fire = 0;
    this.trail.forEach((m, i) => { const h = this.hist[(i + 1) * 2 - 1]; if (h && fast) { m.position.set(h[0], h[1], h[2]); m.material.opacity = (this.fire ? 0.8 : 0.42) * (1 - i / 7); m.material.color.setHex(this.fire ? 0xff7a1a : 0xffe04a); m.scale.setScalar(this.fire ? 1.5 : 1); } else m.material.opacity = 0; });
    // Markierungen
    let tagP = null;
    for (let t = 0; t < 2; t++) {
      const r = this.ctrlRing[t], show = view && view.human[t] && S.phase !== 'end';
      r.visible = !!show;
      if (show) {
        const p = S.players[S.ctrl[t]]; r.position.set(X(p.x), 0.02, Z(p.y)); const s = 1 + Math.sin(time * 6) * 0.05; r.scale.set(s, s, 1);
        r.material.color.set(this.kits[t].main === '#f4f4f4' || this.kits[t].main === '#17181c' ? '#ffd23a' : '#ffffff');
        if (t === view.me) tagP = p;
      }
    }
    if (tagP) {
      this.arrow.visible = true; this.arrow.position.set(X(tagP.x), 2.42 + tagP.h + Math.sin(time * 5) * 0.05, Z(tagP.y)); this.arrow.rotation.y = time * 2;
      if (this.tagId !== tagP.id) {
        this.tagId = tagP.id; const c = this.tagCanvas.getContext('2d'); c.clearRect(0, 0, 256, 64);
        c.font = '800 italic 34px "Arial Narrow", Arial, sans-serif'; c.textAlign = 'center'; c.textBaseline = 'middle';
        const txt = tagP.num + '  ' + tagP.name.toUpperCase(); c.lineWidth = 7; c.strokeStyle = 'rgba(5,7,10,.85)'; c.strokeText(txt, 128, 34, 246); c.fillStyle = '#fff'; c.fillText(txt, 128, 34, 246);
        this.tagTex.needsUpdate = true;
      }
      this.tag.visible = true; this.tag.position.set(X(tagP.x), 2.95 + tagP.h, Z(tagP.y));
      const tgt = tagP.passT >= 0 && b.state === 'held' && b.holder === tagP.id ? S.players[tagP.passT] : null;
      this.passRing.visible = this.passLine.visible = !!tgt;
      if (tgt) {
        this.passRing.position.set(X(tgt.x), 0.022, Z(tgt.y));
        const a = this.passLine.geometry.attributes.position; a.setXYZ(0, X(tagP.x), 0.05, Z(tagP.y)); a.setXYZ(1, X(tgt.x), 0.05, Z(tgt.y)); a.needsUpdate = true;
      }
    } else { this.arrow.visible = this.tag.visible = this.passRing.visible = this.passLine.visible = false; }
    { const sh = tagP && tagP.shot && tagP.shot.human; this.aim.visible = !!sh;
      if (sh) { const a = (view && view.aim) || 0, on = Math.abs(a) > 0.35; this.aim.position.set(X(tagP.team === 0 ? L : 0), 1.15, Z(GC + (on ? Math.sign(a) * 1.05 : 0))); this.aim.material.opacity = on ? 0.95 : 0.4; const sc = 1 + Math.sin(time * 14) * 0.08; this.aim.scale.set(sc, sc, 1); } }
    { const fh = b.state === 'held' ? S.players[b.holder] : null, fr = this.festRing; let on = false;
      if (fh && fh.clamp > 0 && fh.clampT > 0.1 && S.phase === 'play') {
        fr.geometry = this.festGeo[Math.min(23, Math.floor(fh.clampT / 3 * 24))]; fr.position.set(X(fh.x), 0.034, Z(fh.y)); this.festBack.position.set(X(fh.x), 0.03, Z(fh.y));
        fr.material.color.setHex(fh.clampT >= 1 ? 0xff5a3c : 0xffd23a); on = true;
      }
      fr.visible = this.festBack.visible = on; }
    // Herausspielen: Ring unter dem gegnerischen Ballführer. Gelb = in Reichweite, grün pulsierend = Ball ist frei, jetzt zugreifen.
    { const meT = view && view.human[view.me] ? view.me : -1, hs = b.state === 'held' ? S.players[b.holder] : null; let st = 0;
      if (meT >= 0 && hs && hs.team !== meT && !hs.gk && S.phase === 'play') {
        const c = S.players[S.ctrl[meT]], d = Math.hypot(hs.x - c.x, hs.y - c.y);
        st = d < 1.75 ? (hs.open ? 3 : 2) : d < 4.5 ? 1 : 0;
        if (st) { const r = this.stealRing; r.position.set(X(hs.x + hs.vx * ext), 0.024, Z(hs.y + hs.vy * ext)); r.material.color.setHex(st === 3 ? 0x39d98a : st === 2 ? 0xffd23a : 0xffffff); r.material.opacity = st === 3 ? 1 : st === 2 ? 0.8 : 0.3; const sc = st === 3 ? 1.15 + Math.sin(time * 22) * 0.12 : 1; r.scale.set(sc, sc, 1); }
      }
      this.stealRing.visible = st > 0; this.stealState = st;
      if (!this.steal2) this.steal2 = [0, 0];
      for (let t = 0; t < 2; t++) {
        let s2 = 0;
        if (view && view.human[t] && hs && hs.team !== t && !hs.gk && S.phase === 'play') { const c = S.players[S.ctrl[t]], d = Math.hypot(hs.x - c.x, hs.y - c.y); s2 = d < 1.75 ? (hs.open ? 3 : 2) : d < 4.5 ? 1 : 0; }
        this.steal2[t] = s2;
      } }
    // Zuschauer, Banden, Netz, Konfetti
    this.cheer = Math.max(0, this.cheer - dt);
    const amp = 0.035 + Math.min(1, this.cheer) * 0.24;
    for (const g of this.crowd) { const y = Math.abs(Math.sin(time * (this.cheer > 0 ? 9 : 2.2) + g.ph)) * amp; g.bi.position.y = y; g.hi.position.y = y; g.ai.position.y = y; }
    if (this.boards) for (const t of this.boards) t.offset.x += dt * 0.035;
    // alle 32 Sekunden läuft für 7 Sekunden das WECONN3CT-Banner über die ganze Bande
    if (this.boardMats) { const wcOn = (time % 32) > 25; if (wcOn !== this.wcOn) { this.wcOn = wcOn; for (const b of this.boardMats) { b.mat.map = wcOn ? b.wc : b.t; b.mat.needsUpdate = true; } } if (wcOn) for (const b of this.boardMats) b.wc.offset.x += dt * 0.05; }
    for (const n of this.nets) { if (n.kick > 0) { n.kick = Math.max(0, n.kick - dt * 1.6); const k = Math.sin(n.kick * 18) * n.kick * 0.22; n.back.position.x = n.dir * (1.0 + Math.abs(k) + n.kick * 0.25); } }
    if (this.confT > 0) {
      this.confT -= dt; const pos = this.conf.geometry.attributes.position.array, v = this.confV;
      for (let i = 0; i < pos.length; i += 3) { pos[i] += v[i] * dt; pos[i + 1] += v[i + 1] * dt; pos[i + 2] += v[i + 2] * dt; if (pos[i + 1] < 0.05) pos[i + 1] = 0.05; }
      this.conf.geometry.attributes.position.needsUpdate = true; this.conf.material.opacity = Math.min(1, this.confT);
    } else this.conf.material.opacity = 0;
    // Kamera
    const aspect = this.cam.aspect, wide = clamp((2.1 - aspect) / 0.8, 0, 1);
    this.shake = Math.max(0, this.shake - dt);
    const sh = this.shake * 0.5, sx = (Math.random() - 0.5) * sh, sy = (Math.random() - 0.5) * sh;
    const zoom = view && view.zoom ? view.zoom : 1;
    if (this.dbg) { this.cam.fov = this.dbg.fov || 30; this.cam.updateProjectionMatrix(); this.cam.position.fromArray(this.dbg.pos); this.cam.lookAt(this.dbg.look[0], this.dbg.look[1], this.dbg.look[2]); return; }
    const solid = () => { for (const o of this.nearObjs) o.visible = true; for (const n of this.nets) { if (n.op !== 0.55) { n.op = 0.55; for (const m of n.all) m.material.opacity = 0.55; } } };
    if (this.cine) {
      // gestellte Szene (Vorspann): Kamera kommt fertig von außen
      const c = this.cine; this.cam.fov = c.fov; this.cam.updateProjectionMatrix(); this.cam.position.set(c.pos[0] + sx, c.pos[1] + sy, c.pos[2]); this.cam.lookAt(c.look[0], c.look[1], c.look[2]); solid(); return;
    }
    // Torjubel: nach dem Treffer (und nach der Wiederholung) geht die Kamera nah an den Torschützen und fährt langsam um ihn herum
    // Nach einem Tor gibt es keine Nahaufnahme des jubelnden Spielers mehr, nur noch die Torwiederholung
    const ls = S.lastScorer, cel = null;
    if (cel) {
      this.celT = (this.celT || 0) + dt;
      const a = cel.face + 0.55 + this.celT * 0.3, px = X(cel.x), pz = Z(cel.y), d = 4.3 + wide * 1.2;
      this.cam.fov = 31; this.cam.updateProjectionMatrix();
      this.cam.position.set(clamp(px + Math.cos(a) * d, -21.5, 21.5) + sx, 1.5 + sy, clamp(pz + Math.sin(a) * d, -10.6, 10.6)); this.cam.lookAt(px, 1.32, pz);
      this.camX = bx; this.camZ = clamp(bz, -9, 9); solid(); return;
    }
    this.celT = 0;
    if (view && view.cam === 'replay') {
      // Wiederholung: tiefe Kamera seitlich vor dem Tor, folgt dem Ball
      const r = view.rp, f = r.f;
      this.camX += (bx - this.camX) * Math.min(1, dt * 5); this.camZ += (bz - this.camZ) * Math.min(1, dt * 5);
      this.cam.fov = 34; this.cam.updateProjectionMatrix();
      this.cam.position.set(f * 13.5 + (this.camX - f * 13.5) * 0.25, 2.1, r.side * 8.5 + this.camZ * 0.2);
      this.cam.lookAt(this.camX * 0.75 + f * 4.5, 1.35, this.camZ * 0.7);
      for (const o of this.nearObjs) o.visible = true;
      for (const n of this.nets) { if (n.op !== 0.55) { n.op = 0.55; for (const m of n.all) m.material.opacity = 0.55; } }
      return;
    }
    const tv = view && view.cam === 'tv', top = view && view.cam === 'top';
    const me = view ? (view.human[view.me] ? view.me : -1) : -1, team = view && view.cam === 'team' && me >= 0;
    for (const o of this.nearObjs) o.visible = !tv && !top;
    if (this.rigObjs && this.rigTop !== !!top) { this.rigTop = !!top; for (const o of this.rigObjs) o.visible = !top; }
    let fade = 0;
    if (top) {
      // Draufsicht für zwei, die sich gegenübersitzen: das ganze Feld steht still im Bild, beide sehen dasselbe (einer auf dem Kopf)
      this.camX = 0; this.camZ = 0;
      const asp = this.cam.aspect || 2, need = Math.max(11.6, 21.6 / asp), H = 34;
      this.cam.fov = 2 * Math.atan(need / H) * 180 / Math.PI; this.cam.updateProjectionMatrix();
      this.cam.position.set(sx, H + sy, 0.02); this.cam.lookAt(0, 0, 0);
      this.fx = 0; this.fz = -1;
    } else if (tv) {
      const lead = clamp(bx + b.vx * 0.25, -20, 20) * 0.8;
      this.camX += (clamp(lead, -10.5, 10.5) - this.camX) * Math.min(1, dt * 3.2);
      this.camZ += (bz - this.camZ) * Math.min(1, dt * 2.5);
      const nearGoal = clamp((Math.abs(bx) - 9) / 9, 0, 1);
      this.cam.fov = lerp(24.5, 23, nearGoal) + wide * 9; this.cam.updateProjectionMatrix();
      this.cam.position.set(this.camX + sx, 11.5 + sy, 23.5 + this.camZ * 0.25);
      this.cam.lookAt(this.camX * 0.94, 0.7, 1 + this.camZ * 0.45);
      this.fx = 0; this.fz = -1;
    } else if (team) {
      // Kamera "Mein Team": blickt immer in die eigene Angriffsrichtung und dreht sich nie.
      // Im Angriff steht sie hinter dem Ballführer, in der Abwehr hinter dem eigenen Tor: der Gegner kommt auf einen zu.
      const f = me === 0 ? 1 : -1;
      this.defK += ((S.poss !== me ? 1 : 0) - this.defK) * Math.min(1, dt * 1.5);
      const e = this.defK * this.defK * (3 - 2 * this.defK);
      this.fx = f; this.fz = 0; this.yaw = this.iyaw = f > 0 ? 0 : Math.PI;
      // in der Abwehr bleibt der Blick vor dem eigenen Tor, auch wenn der Ball ins Netz oder ins Aus fliegt
      const fbx = lerp(bx, f > 0 ? Math.max(bx, -14.5) : Math.min(bx, 14.5), e);
      this.camX += (fbx - this.camX) * Math.min(1, dt * 4); this.camZ += (clamp(bz, -9, 9) - this.camZ) * Math.min(1, dt * 3);
      const hs = b.state === 'held' ? S.players[b.holder] : null;
      const shooting = S.poss !== me && ((hs && hs.shot) || (b.state === 'shot' && b.shot && b.shot.team !== me) || (S.phase === 'goal' && S.goalTeam !== me));
      this.shotK += ((shooting ? 1 : 0) - this.shotK) * Math.min(1, dt * (shooting ? 6 : 1.6));
      const D = {}; for (const key in CAMDEF) D[key] = lerp(CAMDEF[key], CAMSHOT[key], this.shotK);
      // im Angriff nah am Geschehen, in der Abwehr geht die Kamera zurück und höher
      const back = lerp(8.7, D.back, e) + wide * 5, H = lerp(5.1, D.h, e), ahead = lerp(4.6, D.ahead, e);
      this.cam.fov = (lerp(43, D.fov, e) + wide * 8) * zoom; this.cam.updateProjectionMatrix();
      // hinter dem eigenen Tor nicht beliebig tief in die Tribüne
      const px = f > 0 ? Math.max(this.camX - back, -D.max) : Math.min(this.camX + back, D.max);
      this.cam.position.set(px + sx, H + sy, this.camZ * lerp(0.55, 0.4, e));
      this.cam.lookAt(this.camX + f * ahead, 0.9, this.camZ * lerp(0.7, 0.62, e));
      // Karriere: die Kamera sitzt nah hinter dem eigenen Spieler. Sie blickt weiter in die Angriffsrichtung und dreht sich nicht,
      // rückt aber heran, wenn der Ball nah ist, und geht zurück und höher, wenn er weit weg ist, damit beide im Bild bleiben.
      const pp = view.pro != null && view.pro >= 0 ? S.players[view.pro] : null;
      if (pp) {
        const out = pp.out > 0, ppx = out ? bx : X(pp.x), ppz = out ? bz : Z(pp.y), dist = Math.hypot(bx - ppx, bz - ppz), k = clamp(dist / 18, 0, 1);
        const tx = lerp(ppx, bx, 0.28 + 0.22 * k), tz = clamp(lerp(ppz, bz, 0.28 + 0.22 * k), -9.5, 9.5);
        if (this.proX == null || this.cutNow) { this.proX = tx; this.proZ = tz; this.proD = dist; }
        this.proX += (tx - this.proX) * Math.min(1, dt * 4.5); this.proZ += (tz - this.proZ) * Math.min(1, dt * 4.5); this.proD += (dist - this.proD) * Math.min(1, dt * 2.5);
        const pb = 5.9 + this.proD * 0.5 + wide * 5 + this.shotK * 1.5, pH = 2.85 + this.proD * 0.22 + this.shotK * 0.8, pa = 3.2 + this.proD * 0.12;
        this.cam.fov = (47 + wide * 8) * zoom; this.cam.updateProjectionMatrix();
        const cx = f > 0 ? Math.max(this.proX - pb, -D.max) : Math.min(this.proX + pb, D.max);
        this.cam.position.set(cx + sx, pH + sy, this.proZ * 0.92);
        this.cam.lookAt(this.proX + f * pa, 1.0, this.proZ * 0.97); this.endLook = [this.proX + f * pa, 1.0, this.proZ * 0.97];
      } else { this.proX = null; this.endLook = [this.camX + f * ahead, 0.9, this.camZ * 0.7]; }
      if (this.intro > 0) {
        // Einlauf: die Kamera kommt aus der Totalen unter dem Hallendach herunter auf die Spielposition
        this.intro = Math.max(0, this.intro - dt);
        // erst nah um den Spieler am Anwurf herum, dann hebt die Kamera ab und fährt in die Spielposition
        const tt = 3.8 - this.intro, hp = b.state === 'held' ? S.players[b.holder] : null, hx = hp ? X(hp.x) : 0, hz = hp ? Z(hp.y) : 0;
        const a = (f > 0 ? 0 : Math.PI) + 0.9 - Math.min(tt, 1.7) * 0.42, cx = hx + Math.cos(a) * 3.9, cz = hz + Math.sin(a) * 3.9, cy = 1.25 + Math.min(tt, 1.7) * 0.2;
        const u = ease(clamp((tt - 1.5) / 2.3, 0, 1)), P = this._v.copy(this.cam.position);
        this.cam.position.set(lerp(cx, P.x, u), lerp(cy, P.y, u) + Math.sin(Math.PI * u) * 2.2, lerp(cz, P.z, u));
        this.cam.lookAt(lerp(hx, this.endLook[0], u), lerp(1.3, this.endLook[1], u), lerp(hz, this.endLook[2], u));
        this.cam.fov = lerp(33, this.cam.fov, u); this.cam.updateProjectionMatrix();
      }
      fade = e;
    } else {
      // Kamera im 2K-Stil: immer hinter dem Angriff, Blick aufs Tor. Bei Ballwechsel schwenkt sie herum.
      const want = S.poss === 0 ? 0 : Math.PI;
      const d = wrap(want - this.yaw);
      this.yaw += d * Math.min(1, dt * 3.4);
      // Laufrichtung: solange der Stick gehalten wird, bleibt sie während des Schwenks, wie sie war
      if (!(view && view.held)) this.iyaw = Math.abs(d) < Math.PI / 2 ? want : want + Math.PI;
      this.fx = Math.round(Math.cos(this.iyaw)); this.fz = 0;
      const fx = Math.cos(this.yaw), fz = Math.sin(this.yaw);
      this.camX += (bx - this.camX) * Math.min(1, dt * 4); this.camZ += (bz - this.camZ) * Math.min(1, dt * 3);
      const D = 12.5 + wide * 5, H = 7.4;
      this.cam.fov = 40 + wide * 8; this.cam.updateProjectionMatrix();
      this.cam.position.set(clamp(this.camX - fx * D, -27, 27) + sx, H + sy, this.camZ * 0.55 - fz * D);
      this.cam.lookAt(this.camX + fx * 5.5, 0.9, this.camZ * 0.7 + fz * 5.5);
    }
    // das eigene Tor wird von hinten gesehen fast durchsichtig
    for (const n of this.nets) { const o = team && n.dir === (me === 0 ? -1 : 1) ? 0.55 * (1 - 0.8 * fade) : 0.55; if (n.op !== o) { n.op = o; for (const m of n.all) m.material.opacity = o; } }
  }

  render(dtReal) {
    const R = this.renderer, sm = R.shadowMap;
    if (this.reflOn) {
      // Kamera an der Bodenebene gespiegelt. Das Bild steht dadurch auf dem Kopf, der Boden liest es mit umgedrehter Höhe aus.
      const c = this.cam, rc = this.reflCam, d = c.getWorldDirection(this._rv), bs = R.getDrawingBufferSize(this._rs);
      const rw = Math.max(256, Math.min(960, Math.round(bs.x * 0.5))), rh = Math.max(128, Math.round(rw * bs.y / bs.x));
      if (this.reflRT.width !== rw || this.reflRT.height !== rh) this.reflRT.setSize(rw, rh);
      this.reflU.uRes.value.copy(bs);
      rc.fov = c.fov; rc.aspect = c.aspect; rc.near = 0.3; rc.far = c.far; rc.updateProjectionMatrix();
      rc.position.set(c.position.x, -c.position.y, c.position.z); rc.up.set(0, 1, 0); rc.lookAt(c.position.x + d.x, -c.position.y - d.y, c.position.z + d.z);
      sm.autoUpdate = false; sm.needsUpdate = true;      // Schatten nur einmal je Bild berechnen
      const bg = this.scene.background; this.scene.background = null; R.setRenderTarget(this.reflRT); R.setClearColor(0x05070b, 1); R.clear();
      R.render(this.scene, rc); R.setRenderTarget(null); this.scene.background = bg;
      R.render(this.scene, this.cam); sm.autoUpdate = true;
    } else R.render(this.scene, this.cam);
    // bei schwachen Geräten Auflösung senken
    if (dtReal) {
      this.frames++; if (dtReal > 0.024) this.slow++;
      if (this.frames >= 150) { if (this.slow > 60 && this.reflOn) { this.reflOn = false; this.reflU.uRefl.value = 0; } else if (this.slow > 70 && this.shadows) { this.shadows = false; this.renderer.shadowMap.enabled = false; this.sun.castShadow = false; this.court.material.needsUpdate = true; bodyM.needsUpdate = true; } else if (this.slow > 90 && this.pr > 1) { this.pr = Math.max(1, this.pr - 0.5); this.renderer.setPixelRatio(this.pr); const c = this.renderer.domElement; this.renderer.setSize(c.clientWidth, c.clientHeight, false); } this.frames = this.slow = 0; }
    }
  }
}
