// Eingabe: mitwandernder Stick links, drei Tasten rechts, dazu Tastatur für den Test am Rechner.
// Das Spiel läuft immer im Querformat. Hält jemand das Gerät hochkant, wird die Oberfläche gedreht
// und die Fingerbewegung hier passend umgerechnet.

const DEAD = 0.14;   // Anteil des Stickwegs ohne Wirkung
const FULL = 0.62;   // ab hier volles Lauftempo
const SPRINT = 1.2;  // Finger über den Ring hinaus gezogen: Sprint
const FOLLOW = 1.55; // weiter weg wandert der Stick mit dem Finger mit

export function createInput(app) {
  const st = { jx: 0, jy: 0, a: 0, b: 0, c: 0, sprint: 0, rot: false, enabled: false };
  const zone = app.querySelector('#stickzone'), base = app.querySelector('#stickbase'), knob = app.querySelector('#stickknob');
  const R = () => base.offsetWidth * 0.42 || 46;
  let pid = null, ox = 0, oy = 0;

  // Bildschirmkoordinaten in die (eventuell gedrehte) Spielfläche umrechnen
  const toApp = (x, y) => (st.rot ? [y, window.innerWidth - x] : [x, y]);
  const dApp = (dx, dy) => (st.rot ? [dy, -dx] : [dx, dy]);
  const dScr = (dx, dy) => (st.rot ? [-dy, dx] : [dx, dy]);

  function place() { const [ax, ay] = toApp(ox, oy); base.style.left = ax + 'px'; base.style.top = ay + 'px'; }
  function setKnob(dx, dy) { knob.style.transform = `translate(${dx}px,${dy}px)`; }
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
    const el = app.querySelector('#btn-' + k);
    const dn = e => { st[k] = 1; el.classList.add('down'); try { el.setPointerCapture(e.pointerId); } catch (_) {} e.preventDefault(); };
    const up = () => { st[k] = 0; el.classList.remove('down'); };
    el.addEventListener('pointerdown', dn); el.addEventListener('pointerup', up); el.addEventListener('pointercancel', up);
    el.addEventListener('contextmenu', e => e.preventDefault());
  }

  // Tastatur: Pfeile oder WASD, J oder Leertaste = Pass/Wechsel, K = Wurf/Zugriff, L = Finte/Block, Umschalt = Sprint
  const keys = {};
  const kb = () => {
    const x = (keys.ArrowRight || keys.KeyD ? 1 : 0) - (keys.ArrowLeft || keys.KeyA ? 1 : 0);
    const y = (keys.ArrowDown || keys.KeyS ? 1 : 0) - (keys.ArrowUp || keys.KeyW ? 1 : 0);
    const m = Math.hypot(x, y) || 1;
    return [x / m, y / m];
  };
  window.addEventListener('keydown', e => { keys[e.code] = true; if (st.enabled && (e.code.startsWith('Arrow') || e.code === 'Space')) e.preventDefault(); });
  window.addEventListener('keyup', e => { keys[e.code] = false; });
  window.addEventListener('blur', () => { for (const k in keys) keys[k] = false; st.a = st.b = st.c = 0; });

  // kein Zoom, kein Scrollen, kein Kontextmenü
  for (const ev of ['gesturestart', 'gesturechange', 'gestureend']) document.addEventListener(ev, e => e.preventDefault(), { passive: false });
  document.addEventListener('touchmove', e => { if (e.touches.length > 1 || st.enabled) e.preventDefault(); }, { passive: false });
  document.addEventListener('contextmenu', e => { if (st.enabled) e.preventDefault(); });

  return {
    state: st,
    // wird der Stick gerade gehalten? (für die Kamera, damit sich die Laufrichtung beim Schwenk nicht unter dem Finger dreht)
    held() { const [kx, ky] = kb(); return Math.hypot(st.jx + kx, st.jy + ky) > 0.2; },
    // fx, fz: Blickrichtung der Kamera auf dem Boden. Stick hoch läuft in Blickrichtung, Stick rechts nach rechts im Bild.
    read(fx, fz) {
      const [kx, ky] = kb();
      let x = st.jx + kx, y = st.jy + ky; const m = Math.hypot(x, y); if (m > 1) { x /= m; y /= m; }
      return {
        mx: -fx * y - fz * x, my: -fz * y + fx * x,
        a: st.a || keys.KeyJ || keys.Space ? 1 : 0, b: st.b || keys.KeyK ? 1 : 0, c: st.c || keys.KeyL ? 1 : 0,
        s: st.sprint || keys.ShiftLeft || keys.ShiftRight ? 1 : 0
      };
    },
    reset() { st.jx = st.jy = 0; st.a = st.b = st.c = 0; st.sprint = 0; pid = null; base.classList.remove('on', 'sprint'); }
  };
}
