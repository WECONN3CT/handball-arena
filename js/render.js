// 3D-Darstellung: Halle, Feld, Tore, Zuschauer, Figuren, Ball, Kamera.
import * as THREE from '../lib/three.module.min.js';
import { L, W, GY0, GY1, GC } from './sim.js';

const SKIN = 0xd6a583, HAIR = 0x2b2420, SHOE = 0x15171c;
const lerp = (a, b, t) => a + (b - a) * t;
const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
const X = x => x - L / 2, Z = y => y - W / 2;

function canvasTex(w, h, draw) {
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  draw(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4;
  return t;
}

// ---------------------------------------------------------------- Figur

const G = {};
function geos() {
  if (G.torso) return;
  G.torso = new THREE.CylinderGeometry(0.245, 0.185, 0.56, 12); G.torso.scale(1, 1, 0.62);
  G.shorts = new THREE.CylinderGeometry(0.2, 0.215, 0.27, 12); G.shorts.scale(1, 1, 0.66);
  G.head = new THREE.SphereGeometry(0.115, 14, 10);
  G.hair = new THREE.SphereGeometry(0.122, 14, 8, 0, Math.PI * 2, 0, Math.PI * 0.52);
  G.neck = new THREE.CylinderGeometry(0.05, 0.055, 0.1, 8);
  G.upper = new THREE.CapsuleGeometry(0.054, 0.2, 3, 8);
  G.fore = new THREE.CapsuleGeometry(0.045, 0.19, 3, 8);
  G.hand = new THREE.SphereGeometry(0.056, 8, 6);
  G.thigh = new THREE.CapsuleGeometry(0.078, 0.3, 3, 8);
  G.shin = new THREE.CapsuleGeometry(0.058, 0.3, 3, 8);
  G.shoe = new THREE.BoxGeometry(0.105, 0.085, 0.27);
  G.plate = new THREE.PlaneGeometry(0.34, 0.34);
  G.blob = new THREE.CircleGeometry(0.46, 20);
}
const mat = c => new THREE.MeshStandardMaterial({ color: c, roughness: 0.72, metalness: 0 });
const skinM = mat(SKIN), hairM = mat(HAIR), shoeM = mat(SHOE);
const blobM = new THREE.MeshBasicMaterial({ color: 0x000000, transparent: true, opacity: 0.38, depthWrite: false });

class Figure {
  constructor(kit, p) {
    geos();
    const jersey = mat(kit.main), trim = mat(kit.trim), legM = kit.pants ? mat(kit.pants) : skinM;
    const m = (g, ma, par, x, y, z) => { const o = new THREE.Mesh(g, ma); o.position.set(x || 0, y || 0, z || 0); par.add(o); return o; };
    const grp = (par, x, y, z) => { const o = new THREE.Group(); o.position.set(x || 0, y || 0, z || 0); par.add(o); return o; };
    this.root = new THREE.Group();
    { const w = p.gk ? 1.05 : [0.94, 1.04, 1, 1.04, 0.94, 1.15][p.role], h = p.gk ? 1.04 : p.role === 5 ? 1.03 : (p.role === 0 || p.role === 4) ? 0.96 : 1.02; this.root.scale.set(1.1 * w, 1.1 * h, 1.1 * w); }
    this.tilt = grp(this.root);
    this.hips = grp(this.tilt, 0, 0.98, 0);
    m(G.shorts, trim, this.hips, 0, -0.04, 0);
    this.chest = grp(this.hips, 0, 0.07, 0);
    m(G.torso, jersey, this.chest, 0, 0.29, 0);
    m(G.neck, skinM, this.chest, 0, 0.6, 0);
    this.head = grp(this.chest, 0, 0.74, 0);
    m(G.head, skinM, this.head); const hr = m(G.hair, hairM, this.head, 0, 0.005, -0.008); hr.rotation.x = -0.25;
    const tex = canvasTex(128, 128, (c) => {
      c.textAlign = 'center'; c.fillStyle = kit.num;
      c.font = '700 20px "Arial Narrow", Arial, sans-serif';
      let nm = p.name.toUpperCase(); if (nm.length > 11) nm = nm.slice(0, 10) + '.';
      c.fillText(nm, 64, 26, 120);
      c.font = '800 78px "Arial Narrow", Arial, sans-serif'; c.fillText(String(p.num), 64, 100);
    });
    const pm = new THREE.MeshBasicMaterial({ map: tex, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2 });
    const back = m(G.plate, pm, this.chest, 0, 0.33, -0.158); back.rotation.y = Math.PI;
    const front = m(G.plate, pm, this.chest, 0, 0.3, 0.158); front.scale.setScalar(0.6);
    this.plateTex = tex;
    const arm = s => {
      const sh = grp(this.chest, s * 0.275, 0.5, 0);
      m(G.upper, jersey, sh, 0, -0.15, 0);
      const el = grp(sh, 0, -0.3, 0);
      m(G.fore, skinM, el, 0, -0.13, 0); m(G.hand, skinM, el, 0, -0.28, 0);
      return { sh, el };
    };
    const leg = s => {
      const hp = grp(this.hips, s * 0.11, -0.1, 0);
      m(G.thigh, legM, hp, 0, -0.22, 0);
      const kn = grp(hp, 0, -0.45, 0);
      m(G.shin, legM, kn, 0, -0.2, 0); m(G.shoe, shoeM, kn, 0, -0.4, 0.05);
      return { hp, kn };
    };
    this.aL = arm(1); this.aR = arm(-1); this.lL = leg(1); this.lR = leg(-1);
    this.blob = new THREE.Mesh(G.blob, blobM); this.blob.rotation.x = -Math.PI / 2; this.blob.position.y = 0.012;
    this.phase = Math.random() * 6; this.px = null; this.pz = null;
    this.c = { hipY: 0, roll: 0, lean: 0.05, twist: 0, lsx: 0, lsz: 0.12, lel: -0.2, rsx: 0, rsz: -0.12, rel: -0.2, lhx: 0, lkn: 0, rhx: 0, rkn: 0, head: 0 };
    this.t = Object.assign({}, this.c);
  }
  dispose() { this.plateTex.dispose(); }

  update(S, p, dt, time) {
    const T = this.t, b = S.ball;
    const wx = X(p.x), wz = Z(p.y);
    const moved = this.px === null ? 0 : Math.hypot(wx - this.px, wz - this.pz);
    this.px = wx; this.pz = wz;
    const speed = Math.hypot(p.vx, p.vy), k = clamp(speed / 6, 0, 1.15);
    this.phase += moved * 3.3;
    const s = Math.sin(this.phase), co = Math.cos(this.phase);
    const held = b.state === 'held' && b.holder === p.id;
    const defending = S.poss !== p.team && !p.gk && S.phase !== 'goal';
    // Grundhaltung: Stand und Lauf
    T.hipY = -0.03 * k + Math.abs(s) * 0.04 * k + Math.sin(time * 2 + p.id) * 0.006; T.roll = 0; T.twist = 0; T.head = 0;
    T.lean = 0.06 + 0.22 * k;
    T.lhx = -s * 0.95 * k; T.rhx = s * 0.95 * k;
    T.lkn = k * (0.3 + 0.8 * Math.max(0, co)); T.rkn = k * (0.3 + 0.8 * Math.max(0, -co));
    T.lsx = s * 0.85 * k; T.rsx = -s * 0.85 * k; T.lsz = 0.14; T.rsz = -0.14; T.lel = -(0.25 + 0.9 * k); T.rel = -(0.25 + 0.9 * k);
    if (defending && k < 0.75) {
      const d = 1 - k; T.hipY -= 0.09 * d; T.lhx -= 0.4 * d; T.rhx -= 0.4 * d; T.lkn += 0.75 * d; T.rkn += 0.75 * d;
      T.lsz = lerp(T.lsz, 1.15, d); T.rsz = lerp(T.rsz, -1.15, d); T.lel = -0.45; T.rel = -0.45; T.lean = 0.2;
    }
    if (held && !p.gk) { T.rsx = -0.75; T.rsz = -0.2; T.rel = -1.55; }
    if (p.drib) { const hn = clamp((b.h - 0.13) / 0.9, 0, 1); T.rsx = -0.2 - 0.6 * hn; T.rsz = -0.28; T.rel = -0.3 - 0.8 * hn; T.lean += 0.1; }
    if (p.feint > 0) { const side = (-Math.sin(p.face) * p.vx + Math.cos(p.face) * p.vy) > 0 ? 1 : -1; T.roll = 0.32 * side; T.hipY -= 0.08; }
    if (p.gk) {
      T.hipY -= 0.08; T.lhx -= 0.3; T.rhx -= 0.3; T.lkn += 0.6; T.rkn += 0.6; T.lean = 0.12;
      T.lsz = 1.75; T.rsz = -1.75; T.lel = -0.25; T.rel = -0.25; T.lsx = -0.2; T.rsx = -0.2;
      if (held) { T.lsz = 0.5; T.rsz = -0.5; T.lsx = -1.0; T.rsx = -1.0; T.lel = -1.2; T.rel = -1.2; }
      if (p.dive) {
        const right = Math.cos(p.face) * p.dive > 0 ? 1 : -1;
        T.roll = 0.8 * right; T.hipY -= 0.1;
        if (right > 0) { T.rsz = -2.7; T.lsz = 1.2; T.rhx = 0; T.rkn = 0.1; } else { T.lsz = 2.7; T.rsz = -1.2; T.lhx = 0; T.lkn = 0.1; }
      }
    }
    if (p.blockT > 0) { T.lsz = 2.9; T.rsz = -2.9; T.lel = 0; T.rel = 0; T.lsx = -0.1; T.rsx = -0.1; T.lean = 0; }
    if (p.shot) { T.rsx = 0.55; T.rsz = -1.95; T.rel = -1.35; T.twist = -0.75; T.lsx = -1.1; T.lsz = 0.5; T.lel = -0.5; T.lean = -0.08; T.head = 0.4; }
    else if (p.armT > 0 && !held) { T.rsx = -1.35; T.rsz = -0.35; T.rel = -0.25; T.twist = 0.55; T.lean = 0.38; T.lsx = 0.5; }
    if (p.jumpT > 0) { T.lhx = -1.0; T.lkn = 1.35; T.rhx = 0.45; T.rkn = 0.7; }
    if (p.stun > 0) { T.lean = 0.65; T.lsz = 0.5; T.rsz = -0.5; T.hipY -= 0.08; }
    if (S.phase === 'goal' && S.goalTeam === p.team && !p.gk) {
      const j = Math.abs(Math.sin(time * 7 + p.id)); T.hipY = j * 0.12; T.lsz = 2.6; T.rsz = -2.6; T.lel = -0.2; T.rel = -0.2; T.lean = -0.05; T.lsx = 0; T.rsx = 0;
    }
    // weich überblenden
    const C = this.c, f = Math.min(1, dt * (p.shot || p.armT > 0 || p.dive || p.blockT > 0 ? 26 : 14));
    for (const key in C) C[key] += (T[key] - C[key]) * (key === 'rsx' || key === 'rel' ? Math.min(1, f * (p.drib ? 2.2 : 1)) : f);
    this.root.position.set(wx, p.h, wz);
    this.root.rotation.y = Math.PI / 2 - p.face;
    this.tilt.rotation.z = C.roll; this.tilt.position.y = C.hipY + (C.roll ? -Math.abs(C.roll) * 0.35 : 0);
    this.chest.rotation.x = C.lean; this.chest.rotation.y = C.twist; this.head.rotation.y = C.head;
    this.aL.sh.rotation.set(C.lsx, 0, C.lsz); this.aL.el.rotation.x = C.lel;
    this.aR.sh.rotation.set(C.rsx, 0, C.rsz); this.aR.el.rotation.x = C.rel;
    this.lL.hp.rotation.x = C.lhx; this.lL.kn.rotation.x = C.lkn; this.lR.hp.rotation.x = C.rhx; this.lR.kn.rotation.x = C.rkn;
    this.blob.position.set(wx, 0.012, wz); const bs = 1 - p.h * 0.5; this.blob.scale.setScalar(bs);
  }
}

// ---------------------------------------------------------------- Arena

export class Arena {
  constructor(canvas) {
    const r = this.renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
    this.pr = Math.min(window.devicePixelRatio || 1, 2); r.setPixelRatio(this.pr);
    r.toneMapping = THREE.ACESFilmicToneMapping; r.toneMappingExposure = 1.05;
    const sc = this.scene = new THREE.Scene();
    sc.background = new THREE.Color(0x06080c); sc.fog = new THREE.Fog(0x06080c, 46, 105);
    this.cam = new THREE.PerspectiveCamera(30, 2, 0.5, 200);
    this.side = 1; this.camX = 0; this.camZ = 0; this.yaw = 0; this.fx = 0; this.fz = -1; this.shake = 0; this.time = 0; this.figs = []; this.cheer = 0; this.slow = 0; this.frames = 0;
    sc.add(new THREE.HemisphereLight(0xdfe8ff, 0x1a2030, 1.7));
    const d1 = new THREE.DirectionalLight(0xffffff, 2.3); d1.position.set(8, 30, 18); sc.add(d1);
    const d2 = new THREE.DirectionalLight(0xbcd0ff, 1.1); d2.position.set(-14, 22, -16); sc.add(d2);
    this.buildCourt(); this.buildGoals(); this.buildBoards(); this.buildStands(); this.buildRig(); this.buildBall(); this.buildMarkers();
    this.players = new THREE.Group(); sc.add(this.players);
  }

  buildCourt() {
    const PW = 46, PH = 23, pxm = 2048 / PW;
    const tex = canvasTex(2048, 1024, (c, w, h) => {
      const cx = w / 2, cy = h / 2, m = v => v * pxm;
      c.fillStyle = '#10141c'; c.fillRect(0, 0, w, h);
      // Auslaufzone
      c.fillStyle = '#16233d'; c.fillRect(cx - m(22.4), cy - m(11.3), m(44.8), m(22.6));
      // Spielfläche
      const g = c.createLinearGradient(0, cy - m(10), 0, cy + m(10)); g.addColorStop(0, '#262b35'); g.addColorStop(0.5, '#2c323d'); g.addColorStop(1, '#242932');
      c.fillStyle = g; c.fillRect(cx - m(20), cy - m(10), m(40), m(20));
      // feine Dielenstruktur
      c.globalAlpha = 0.05; c.strokeStyle = '#fff'; c.lineWidth = 1;
      for (let y = -10; y <= 10; y += 0.5) { c.beginPath(); c.moveTo(cx - m(20), cy + m(y)); c.lineTo(cx + m(20), cy + m(y)); c.stroke(); }
      c.globalAlpha = 1;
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
        crease(gx, dir, 6); const cg = c.createRadialGradient(gx, cy, m(1), gx, cy, m(7.5)); cg.addColorStop(0, '#2b74e8'); cg.addColorStop(1, '#1a4fb8');
        c.fillStyle = cg; c.fill();
        c.lineWidth = 3.2; c.strokeStyle = '#ffffff'; crease(gx, dir, 6); c.stroke();
        c.setLineDash([m(0.15) * 4.4, m(0.15) * 4.4]); crease(gx, dir, 9); c.stroke(); c.setLineDash([]);
        c.restore();
        c.fillStyle = '#fff'; c.fillRect(gx + dir * m(7) - 1.6, cy - m(0.5), 3.2, m(1)); c.fillRect(gx + dir * m(4) - 1.6, cy - m(0.075), 3.2, m(0.15));
      }
      c.strokeStyle = '#fff'; c.lineWidth = 3.2; c.strokeRect(cx - m(20), cy - m(10), m(40), m(20));
      c.beginPath(); c.moveTo(cx, cy - m(10)); c.lineTo(cx, cy + m(10)); c.stroke();
      c.beginPath(); c.arc(cx, cy, m(2), 0, 7); c.stroke();
      c.globalAlpha = 0.07; c.fillStyle = '#fff'; c.font = '900 italic 120px "Arial Narrow", Arial, sans-serif'; c.textAlign = 'center';
      c.fillText('HANDBALL ARENA', cx, cy - m(4.2)); c.fillText('HANDBALL ARENA', cx, cy + m(6.3)); c.globalAlpha = 1;
    });
    const court = new THREE.Mesh(new THREE.PlaneGeometry(PW, PH), new THREE.MeshStandardMaterial({ map: tex, roughness: 0.42, metalness: 0.05 }));
    court.rotation.x = -Math.PI / 2; this.scene.add(court);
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
      this.nets.push({ back, top, dir, kick: 0 });
      this.scene.add(g);
    }
  }

  buildBoards() {
    const words = ['HANDBALL ARENA', 'TEMPO', 'KREIS', 'GEGENSTOSS', 'SIEBENMETER', 'RÜCKRAUM', 'HEIMSPIEL', 'PARADE'];
    const tex = canvasTex(2048, 64, (c, w, h) => {
      const g = c.createLinearGradient(0, 0, w, 0); g.addColorStop(0, '#0b1a3a'); g.addColorStop(0.5, '#123a8a'); g.addColorStop(1, '#0b1a3a');
      c.fillStyle = g; c.fillRect(0, 0, w, h);
      c.fillStyle = '#fff'; c.font = '900 italic 40px "Arial Narrow", Arial, sans-serif'; c.textBaseline = 'middle';
      let x = 20, i = 0; while (x < w - 200) { const t = words[i++ % words.length]; c.fillStyle = i % 3 === 0 ? '#ffd23a' : '#ffffff'; c.fillText(t, x, 34); x += c.measureText(t).width + 70; }
    });
    tex.wrapS = THREE.RepeatWrapping; this.boardTex = tex;
    const mk = (len, x, z, ry, rep) => {
      const t = tex.clone(); t.needsUpdate = true; t.wrapS = THREE.RepeatWrapping; t.repeat.x = rep;
      const mats = [0, 1, 2, 3, 4, 5].map(i => i === 4 ? new THREE.MeshBasicMaterial({ map: t }) : new THREE.MeshStandardMaterial({ color: 0x0a0c11 }));
      const m = new THREE.Mesh(new THREE.BoxGeometry(len, 0.95, 0.14), mats); m.position.set(x, 0.475, z); m.rotation.y = ry; this.scene.add(m);
      (this.boards = this.boards || []).push(t); return m;
    };
    mk(45, 0, -11.45, 0, 1.4); mk(22.9, -22.5, 0, Math.PI / 2, 0.7); mk(22.9, 22.5, 0, -Math.PI / 2, 0.7);
    this.nearObjs = [mk(45, 0, 11.45, Math.PI, 1.4)];
  }

  buildStands() {
    const seats = [];
    const add = (x, y, z) => seats.push([x, y, z]);
    for (let i = 0; i < 13; i++) for (let x = -24; x <= 24; x += 0.64) add(x + (i % 2) * 0.32, 1.25 + i * 0.56, -13 - i * 0.82);
    for (const d of [-1, 1]) for (let i = 0; i < 11; i++) for (let z = -11.5; z <= 13; z += 0.64) add(d * (24.2 + i * 0.82), 1.25 + i * 0.56, z + (i % 2) * 0.32);
    const slab = new THREE.MeshStandardMaterial({ color: 0x11141b, roughness: 0.95 });
    const s1 = new THREE.Mesh(new THREE.BoxGeometry(54, 0.4, 14), slab); s1.position.set(0, 4.0, -18.4); s1.rotation.x = 0.6; this.scene.add(s1);
    const s2 = new THREE.Mesh(new THREE.BoxGeometry(54, 0.4, 14), slab); s2.position.set(0, 4.0, 18.4); s2.rotation.x = -0.6; this.scene.add(s2); this.nearObjs.push(s2);
    const wall2 = new THREE.Mesh(new THREE.BoxGeometry(90, 16, 0.5), new THREE.MeshStandardMaterial({ color: 0x0a0c11, roughness: 1 })); wall2.position.set(0, 12, 25.5); this.scene.add(wall2); this.nearObjs.push(wall2);
    const nearSeats = []; for (let i = 0; i < 13; i++) for (let x = -24; x <= 24; x += 0.64) nearSeats.push([x + (i % 2) * 0.32, 1.25 + i * 0.56, 13 + i * 0.82]);
    for (const d of [-1, 1]) { const s = new THREE.Mesh(new THREE.BoxGeometry(12, 0.4, 30), slab); s.position.set(d * 28.6, 3.5, 0.8); s.rotation.z = -d * 0.6; this.scene.add(s); }
    const wall = new THREE.Mesh(new THREE.BoxGeometry(90, 16, 0.5), new THREE.MeshStandardMaterial({ color: 0x0a0c11, roughness: 1 })); wall.position.set(0, 12, -25.5); this.scene.add(wall);
    const body = new THREE.BoxGeometry(0.46, 0.62, 0.3), head = new THREE.SphereGeometry(0.135, 6, 5);
    const bm = new THREE.MeshLambertMaterial({ color: 0x8d94a3 }), hm = new THREE.MeshLambertMaterial({ color: 0xa9a9a9 });
    const cloth = [0x2a3a5e, 0x40485a, 0x6b7280, 0x8a2f3a, 0x1f2937, 0xb9c2d0, 0x35506b, 0x574b3f, 0x1d4d3a];
    const skin = [0xe6c1a4, 0xc99873, 0x9a6b4c, 0xf0d2bb];
    this.crowd = [];
    const groups = [[], [], [], nearSeats];
    for (const s of seats) groups[(Math.random() * 3) | 0].push(s);
    const o = new THREE.Object3D(), col = new THREE.Color();
    for (const gp of groups) {
      const bi = new THREE.InstancedMesh(body, bm, gp.length), hi = new THREE.InstancedMesh(head, hm, gp.length);
      gp.forEach((s, i) => {
        o.position.set(s[0], s[1], s[2]); o.rotation.set(0, 0, 0); o.updateMatrix(); bi.setMatrixAt(i, o.matrix);
        o.position.set(s[0], s[1] + 0.46, s[2]); o.updateMatrix(); hi.setMatrixAt(i, o.matrix);
        bi.setColorAt(i, col.setHex(cloth[(Math.random() * cloth.length) | 0])); hi.setColorAt(i, col.setHex(skin[(Math.random() * skin.length) | 0]));
      });
      bi.userData.seats = gp; this.scene.add(bi); this.scene.add(hi);
      this.crowd.push({ bi, hi, ph: Math.random() * 6 }); if (gp === nearSeats) this.nearObjs.push(bi, hi);
    }
    this.fanMat = bm;
  }

  colorCrowd(homeHex, awayHex) {
    const col = new THREE.Color(), h = new THREE.Color(homeHex), a = new THREE.Color(awayHex);
    for (const g of this.crowd) {
      const seats = g.bi.userData.seats;
      for (let i = 0; i < seats.length; i++) {
        const r = Math.random(); if (r > 0.3) continue;
        const away = seats[i][0] > 17;
        col.copy(away ? a : h).multiplyScalar(0.7); g.bi.setColorAt(i, col);
      }
      g.bi.instanceColor.needsUpdate = true;
    }
  }

  buildRig() {
    const tm = new THREE.MeshStandardMaterial({ color: 0x1b1f28, roughness: 0.8 });
    const lm = new THREE.MeshBasicMaterial({ color: 0xffffff });
    for (const z of [-9, 3]) {
      const t = new THREE.Mesh(new THREE.BoxGeometry(50, 0.35, 0.35), tm); t.position.set(0, 17.5, z); this.scene.add(t);
      for (let x = -21; x <= 21; x += 6) {
        const l = new THREE.Mesh(new THREE.BoxGeometry(1.5, 0.12, 0.7), lm); l.position.set(x, 17.25, z); this.scene.add(l);
        const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: this.glowTex, color: 0xcfe0ff, transparent: true, opacity: 0.5, blending: THREE.AdditiveBlending, depthWrite: false }));
        s.position.set(x, 17.2, z); s.scale.setScalar(5); this.scene.add(s);
      }
    }
  }

  buildBall() {
    const tex = canvasTex(128, 64, (c) => {
      c.fillStyle = '#ffe04a'; c.fillRect(0, 0, 128, 64);
      c.fillStyle = '#1d4fd0'; for (let i = 0; i < 4; i++) { c.beginPath(); c.ellipse(16 + i * 32, 32, 9, 22, 0, 0, 7); c.fill(); }
      c.fillStyle = '#e3252f'; c.fillRect(0, 2, 128, 6); c.fillRect(0, 56, 128, 6);
    });
    this.ball = new THREE.Mesh(new THREE.SphereGeometry(0.135, 18, 14), new THREE.MeshStandardMaterial({ map: tex, roughness: 0.55, emissive: 0x332a00 }));
    this.scene.add(this.ball);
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

  setMatch(S, kits) {
    for (const f of this.figs) { this.players.remove(f.root); this.scene.remove(f.blob); f.dispose(); }
    this.figs = [];
    const gkCols = ['#c6f432', '#ff7a1a', '#19d3ff', '#ff3ea5'];
    const far = (a, b) => { const x = new THREE.Color(a), y = new THREE.Color(b); return Math.hypot(x.r - y.r, x.g - y.g, x.b - y.b) > 0.45; };
    const gk = [];
    for (let t = 0; t < 2; t++) gk[t] = gkCols.find(c => far(c, kits[0].main) && far(c, kits[1].main) && c !== gk[0]) || gkCols[t];
    for (const p of S.players) {
      const kit = p.gk ? { main: gk[p.team], trim: '#14161b', num: '#14161b', pants: '#14161b' } : kits[p.team];
      const f = new Figure(kit, p); this.figs.push(f); this.players.add(f.root); this.scene.add(f.blob);
    }
    this.kits = kits; this.colorCrowd(kits[0].main, kits[1].main);
    this.camX = 0; this.camZ = 0; this.yaw = S.poss === 0 ? 0 : Math.PI; this.hist.length = 0; this.tagId = -1;
  }

  resize(w, h) { this.renderer.setSize(w, h, false); this.cam.aspect = w / h; this.cam.updateProjectionMatrix(); }

  event(e, S) {
    if (e.type === 'goal') {
      this.shake = 0.5; this.cheer = 2.6;
      const n = this.nets[e.team === 0 ? 1 : 0]; n.kick = 1;
      const gx = e.team === 0 ? 19 : -19, pos = this.conf.geometry.attributes.position.array, v = this.confV;
      for (let i = 0; i < pos.length; i += 3) { pos[i] = gx + (Math.random() - 0.5) * 9; pos[i + 1] = 5 + Math.random() * 6; pos[i + 2] = (Math.random() - 0.5) * 12; v[i] = (Math.random() - 0.5) * 2; v[i + 1] = -1 - Math.random() * 2.5; v[i + 2] = (Math.random() - 0.5) * 2; }
      this.conf.material.color.set(this.kits ? this.kits[e.team].main : '#ffffff'); this.confT = 2.6;
    }
    if (e.type === 'save' || e.type === 'post' || e.type === 'block') { this.shake = 0.18; this.cheer = Math.max(this.cheer, 0.7); }
  }

  update(S, dt, view) {
    this.time += dt; const time = this.time, b = S.ball, side = this.side;
    for (let i = 0; i < S.players.length; i++) this.figs[i].update(S, S.players[i], dt, time);
    // Ball
    const bx = X(b.x), bz = Z(b.y);
    this.ball.position.set(bx, Math.max(0.135, b.h), bz);
    const sp = Math.hypot(b.vx, b.vy);
    this.ball.rotation.z -= sp * dt * 2; this.ball.rotation.x += sp * dt;
    this.ballBlob.position.set(bx, 0.013, bz); this.ballBlob.material.opacity = b.state === 'held' ? 0 : 0.4; this.ballBlob.scale.setScalar(1 + b.h * 0.25);
    this.hist.unshift([bx, this.ball.position.y, bz]); if (this.hist.length > 16) this.hist.pop();
    const fast = (b.state === 'shot' || (b.state === 'pass' && sp > 17));
    this.trail.forEach((m, i) => { const h = this.hist[(i + 1) * 2 - 1]; if (h && fast) { m.position.set(h[0], h[1], h[2]); m.material.opacity = 0.42 * (1 - i / 7); } else m.material.opacity = 0; });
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
    // Zuschauer, Banden, Netz, Konfetti
    this.cheer = Math.max(0, this.cheer - dt);
    const amp = 0.035 + Math.min(1, this.cheer) * 0.24;
    for (const g of this.crowd) { const y = Math.abs(Math.sin(time * (this.cheer > 0 ? 9 : 2.2) + g.ph)) * amp; g.bi.position.y = y; g.hi.position.y = y; }
    if (this.boards) for (const t of this.boards) t.offset.x += dt * 0.035;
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
    const tv = view && view.cam === 'tv';
    for (const o of this.nearObjs) o.visible = !tv;
    if (tv) {
      const lead = clamp(bx + b.vx * 0.25, -20, 20) * 0.8;
      this.camX += (clamp(lead, -10.5, 10.5) - this.camX) * Math.min(1, dt * 3.2);
      this.camZ += (bz - this.camZ) * Math.min(1, dt * 2.5);
      const nearGoal = clamp((Math.abs(bx) - 9) / 9, 0, 1);
      this.cam.fov = lerp(24.5, 23, nearGoal) + wide * 9; this.cam.updateProjectionMatrix();
      this.cam.position.set(this.camX + sx, 11.5 + sy, 23.5 + this.camZ * 0.25);
      this.cam.lookAt(this.camX * 0.94, 0.7, 1 + this.camZ * 0.45);
      this.fx = 0; this.fz = -1;
    } else {
      // Action-Kamera: immer hinter dem Angriff, Blick aufs Tor. Bei Ballwechsel schwenkt sie herum.
      const want = S.poss === 0 ? 0 : Math.PI;
      let d = want - this.yaw; while (d > Math.PI) d -= 2 * Math.PI; while (d < -Math.PI) d += 2 * Math.PI;
      this.yaw += d * Math.min(1, dt * 2.4);
      const fx = Math.cos(this.yaw), fz = Math.sin(this.yaw);
      this.fx = fx; this.fz = fz;
      this.camX += (bx - this.camX) * Math.min(1, dt * 4); this.camZ += (bz - this.camZ) * Math.min(1, dt * 3);
      const D = 12.5 + wide * 5, H = 7.4;
      this.cam.fov = 40 + wide * 8; this.cam.updateProjectionMatrix();
      this.cam.position.set(clamp(this.camX - fx * D, -27, 27) + sx, H + sy, this.camZ * 0.55 - fz * D);
      this.cam.lookAt(this.camX + fx * 5.5, 0.9, this.camZ * 0.7 + fz * 5.5);
    }
  }

  render(dtReal) {
    this.renderer.render(this.scene, this.cam);
    // bei schwachen Geräten Auflösung senken
    if (dtReal) {
      this.frames++; if (dtReal > 0.03) this.slow++;
      if (this.frames >= 150) { if (this.slow > 90 && this.pr > 1) { this.pr = Math.max(1, this.pr - 0.5); this.renderer.setPixelRatio(this.pr); const c = this.renderer.domElement; this.renderer.setSize(c.clientWidth, c.clientHeight, false); } this.frames = this.slow = 0; }
    }
  }
}
