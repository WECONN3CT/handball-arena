// Eingabe: mitwandernder Stick links, drei Tasten rechts, dazu Tastatur für den Test am Rechner.
// Das Spiel läuft immer im Querformat. Hält jemand das Gerät hochkant, wird die Oberfläche gedreht
// und die Fingerbewegung hier passend umgerechnet.

const DEAD = 0.14;   // Anteil des Stickwegs ohne Wirkung
const FULL = 0.62;   // ab hier volles Lauftempo
const SPRINT = 1.2;  // Finger über den Ring hinaus gezogen: Sprint
const FOLLOW = 1.55; // weiter weg wandert der Stick mit dem Finger mit
const KEYS = {};     // gedrückte Tasten, für beide Spieler gemeinsam

// root: die Steuerfläche (für den zweiten Spieler eine eigene, um 180 Grad gedrehte). who: 0 oder 1.
export function createInput(app, root, who) {
  root = root || app; who = who || 0;
  const flip = who === 1;   // gedrehte Fläche: Anzeige spiegeln, die Laufrichtung bleibt die Richtung des Fingers auf dem Bildschirm
  const st = { jx: 0, jy: 0, a: 0, b: 0, c: 0, sprint: 0, rot: false, enabled: false, two: false };
  const zone = root.querySelector('#stickzone'), base = root.querySelector('#stickbase'), knob = root.querySelector('#stickknob');
  const R = () => base.offsetWidth * 0.42 || 46;
  let pid = null, ox = 0, oy = 0;

  // Bildschirmkoordinaten in die (eventuell gedrehte) Spielfläche umrechnen
  const toApp = (x, y) => (st.rot ? [y, window.innerWidth - x] : [x, y]);
  const dApp = (dx, dy) => (st.rot ? [dy, -dx] : [dx, dy]);
  const dScr = (dx, dy) => (st.rot ? [-dy, dx] : [dx, dy]);

  function place() { let [ax, ay] = toApp(ox, oy); if (flip) { ax = root.clientWidth - ax; ay = root.clientHeight - ay; } base.style.left = ax + 'px'; base.style.top = ay + 'px'; }
  function setKnob(dx, dy) { if (flip) { dx = -dx; dy = -dy; } knob.style.transform = `translate(${dx}px,${dy}px)`; }
  function move(cx, cy) {
    let [dx, dy] = dApp(cx - ox, cy - oy);
    const r = R(), d = Math.hypot(dx, dy);
    if (d > r * FOLLOW) {
      // der Stick wandert mit, damit ein Richtungswechsel nie einen langen Rückweg braucht
      const k = (d - r * FOLLOW) / d, [sx, sy] = dScr(dx * k, dy * k);
      ox += sx; oy += sy; place();
      dx -= dx * k; dy -= dy * k;
    }
    const n = Math.hypot(dx, dy) / r, ux = n > 0 ? dx / (n * r) : 0, uy = n > 0 ? dy / (n * r) : 0;
    const kn = Math.min(1, n) * r; setKnob(ux * kn, uy * kn);
    const run = n <= DEAD ? 0 : Math.min(1, (n - DEAD) / (FULL - DEAD));
    st.jx = ux * run; st.jy = uy * run;
    const sp = n > SPRINT ? 1 : 0;
    if (sp !== st.sprint) { st.sprint = sp; base.classList.toggle('sprint', !!sp); }
  }
  zone.addEventListener('pointerdown', e => {
    if (pid !== null) return;
    pid = e.pointerId; try { zone.setPointerCapture(pid); } catch (_) {}
    ox = e.clientX; oy = e.clientY; place(); base.classList.add('on'); setKnob(0, 0);
    e.preventDefault();
  });
  zone.addEventListener('pointermove', e => { if (e.pointerId === pid) move(e.clientX, e.clientY); });
  const end = e => { if (e.pointerId !== pid) return; pid = null; st.jx = st.jy = 0; st.sprint = 0; base.classList.remove('on', 'sprint'); setKnob(0, 0); };
  zone.addEventListener('pointerup', end); zone.addEventListener('pointercancel', end);

  for (const k of ['a', 'b', 'c']) {
    const el = root.querySelector('#btn-' + k);
    const dn = e => { st[k] = 1; el.classList.add('down'); try { el.setPointerCapture(e.pointerId); } catch (_) {} e.preventDefault(); };
    const up = () => { st[k] = 0; el.classList.remove('down'); };
    el.addEventListener('pointerdown', dn); el.addEventListener('pointerup', up); el.addEventListener('pointercancel', up);
    el.addEventListener('contextmenu', e => e.preventDefault());
  }

  // Tastatur: Pfeile oder WASD, J oder Leertaste = Pass/Wechsel, K = Wurf/Zugriff, L = Finte/Block, Umschalt = Sprint
  // Zu zweit ist die Tastatur geteilt: Spieler 1 WASD, C = Pass/Wechsel, V = Wurf/Zugriff, B = Finte/Block, Umschalt links = Sprint;
  // Spieler 2 Pfeile, J, K, L und Umschalt rechts.
  const keys = KEYS;
  const kb = () => {
    const wasd = !st.two || who === 0, arr = !st.two || who === 1;
    const x = ((arr && keys.ArrowRight) || (wasd && keys.KeyD) ? 1 : 0) - ((arr && keys.ArrowLeft) || (wasd && keys.KeyA) ? 1 : 0);
    const y = ((arr && keys.ArrowDown) || (wasd && keys.KeyS) ? 1 : 0) - ((arr && keys.ArrowUp) || (wasd && keys.KeyW) ? 1 : 0);
    const m = Math.hypot(x, y) || 1;
    return [x / m, y / m];
  };
  const kbBtn = () => {
    if (!st.two) return [keys.KeyJ || keys.Space || keys.KeyC, keys.KeyK || keys.KeyV, keys.KeyL || keys.KeyB, keys.ShiftLeft || keys.ShiftRight];
    return who === 0 ? [keys.KeyC, keys.KeyV, keys.KeyB, keys.ShiftLeft] : [keys.KeyJ, keys.KeyK, keys.KeyL, keys.ShiftRight];
  };
  // Controller: allein steuert jeder angeschlossene Controller das eigene Team. Zu zweit gehört der erste Spieler 1 und der zweite Spieler 2;
  // ist nur einer da, spielt Spieler 2 damit (Spieler 1 nimmt Tastatur oder Touch).
  const pad = () => {
    let list = []; try { list = Array.from(navigator.getGamepads ? navigator.getGamepads() : []).filter(g => g && g.connected); } catch (_) {}
    const g = !st.two ? list[0] : list.length > 1 ? list[who] : who === 1 ? list[0] : null;
    if (!g) return null;
    const bt = i => !!(g.buttons[i] && g.buttons[i].pressed);
    let x = g.axes[0] || 0, y = g.axes[1] || 0; if (Math.hypot(x, y) < 0.22) x = y = 0;
    if (bt(14)) x = -1; if (bt(15)) x = 1; if (bt(12)) y = -1; if (bt(13)) y = 1;
    return { x, y, a: bt(0), b: bt(2) || bt(7), c: bt(1) || bt(3), s: bt(5) || bt(4) || bt(6), start: bt(9) };
  };
  if (who === 0) {
    window.addEventListener('keydown', e => { keys[e.code] = true; if (st.enabled && (e.code.startsWith('Arrow') || e.code === 'Space')) e.preventDefault(); });
    window.addEventListener('keyup', e => { keys[e.code] = false; });
  }
  window.addEventListener('blur', () => { for (const k in keys) keys[k] = false; st.a = st.b = st.c = 0; });

  // kein Zoom, kein Scrollen, kein Kontextmenü
  if (who === 0) {
    for (const ev of ['gesturestart', 'gesturechange', 'gestureend']) document.addEventListener(ev, e => e.preventDefault(), { passive: false });
    document.addEventListener('touchmove', e => { if (e.touches.length > 1 || st.enabled) e.preventDefault(); }, { passive: false });
    document.addEventListener('contextmenu', e => { if (st.enabled) e.preventDefault(); });
  }

  return {
    state: st,
    // wird der Stick gerade gehalten? (für die Kamera, damit sich die Laufrichtung beim Schwenk nicht unter dem Finger dreht)
    held() { const [kx, ky] = kb(), g = pad(); return Math.hypot(st.jx + kx + (g ? g.x : 0), st.jy + ky + (g ? g.y : 0)) > 0.2; },
    start() { const g = pad(); return !!(g && g.start); },
    // fx, fz: Blickrichtung der Kamera auf dem Boden. Stick hoch läuft in Blickrichtung, Stick rechts nach rechts im Bild.
    read(fx, fz) {
      const [kx, ky] = kb(), kbt = kbBtn(), g = pad();
      let x = st.jx + kx + (g ? g.x : 0), y = st.jy + ky + (g ? g.y : 0); const m = Math.hypot(x, y); if (m > 1) { x /= m; y /= m; }
      return {
        mx: -fx * y - fz * x, my: -fz * y + fx * x,
        a: st.a || kbt[0] || (g && g.a) ? 1 : 0, b: st.b || kbt[1] || (g && g.b) ? 1 : 0, c: st.c || kbt[2] || (g && g.c) ? 1 : 0,
        s: st.sprint || kbt[3] || (g && g.s) ? 1 : 0
      };
    },
    reset() { st.jx = st.jy = 0; st.a = st.b = st.c = 0; st.sprint = 0; pid = null; base.classList.remove('on', 'sprint'); }
  };
}
