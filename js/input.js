// Eingabe: frei platzierbarer Stick links, drei Tasten rechts, dazu Tastatur für den Test am Rechner.
// Das Spiel läuft immer im Querformat. Hält jemand das Gerät hochkant, wird die Oberfläche gedreht
// und die Fingerbewegung hier passend umgerechnet.

export function createInput(app) {
  const st = { jx: 0, jy: 0, a: 0, b: 0, c: 0, rot: false, enabled: false };
  const zone = app.querySelector('#stickzone'), base = app.querySelector('#stickbase'), knob = app.querySelector('#stickknob');
  const R = () => base.offsetWidth * 0.42 || 46;
  let pid = null, ox = 0, oy = 0;

  const toApp = (x, y) => (st.rot ? [y, window.innerWidth - x] : [x, y]);
  const dApp = (dx, dy) => (st.rot ? [dy, -dx] : [dx, dy]);

  function setKnob(dx, dy) { knob.style.transform = `translate(${dx}px,${dy}px)`; }
  zone.addEventListener('pointerdown', e => {
    if (pid !== null) return;
    pid = e.pointerId; try { zone.setPointerCapture(pid); } catch (_) {}
    ox = e.clientX; oy = e.clientY;
    const [ax, ay] = toApp(ox, oy);
    base.style.left = ax + 'px'; base.style.top = ay + 'px'; base.classList.add('on'); setKnob(0, 0);
    e.preventDefault();
  });
  zone.addEventListener('pointermove', e => {
    if (e.pointerId !== pid) return;
    let [dx, dy] = dApp(e.clientX - ox, e.clientY - oy);
    const r = R(), d = Math.hypot(dx, dy);
    if (d > r) { dx *= r / d; dy *= r / d; }
    setKnob(dx, dy);
    let jx = dx / r, jy = dy / r; const m = Math.hypot(jx, jy);
    if (m < 0.18) { jx = jy = 0; }
    st.jx = jx; st.jy = jy;
  });
  const end = e => { if (e.pointerId !== pid) return; pid = null; st.jx = st.jy = 0; base.classList.remove('on'); setKnob(0, 0); };
  zone.addEventListener('pointerup', end); zone.addEventListener('pointercancel', end);

  for (const k of ['a', 'b', 'c']) {
    const el = app.querySelector('#btn-' + k);
    const dn = e => { st[k] = 1; el.classList.add('down'); try { el.setPointerCapture(e.pointerId); } catch (_) {} e.preventDefault(); };
    const up = () => { st[k] = 0; el.classList.remove('down'); };
    el.addEventListener('pointerdown', dn); el.addEventListener('pointerup', up); el.addEventListener('pointercancel', up);
    el.addEventListener('contextmenu', e => e.preventDefault());
  }

  // Tastatur: Pfeile oder WASD, J oder Leertaste = Pass/Wechsel, K = Wurf/Zugriff, L oder Umschalt = Sprint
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
    // fx, fz: Blickrichtung der Kamera auf dem Boden. Stick hoch läuft in Blickrichtung, Stick rechts nach rechts im Bild.
    read(fx, fz) {
      const [kx, ky] = kb();
      let x = st.jx + kx, y = st.jy + ky; const m = Math.hypot(x, y); if (m > 1) { x /= m; y /= m; }
      return { mx: -fx * y - fz * x, my: -fz * y + fx * x, a: st.a || keys.KeyJ || keys.Space ? 1 : 0, b: st.b || keys.KeyK ? 1 : 0, c: st.c || keys.KeyL || keys.ShiftLeft || keys.ShiftRight ? 1 : 0 };
    },
    reset() { st.jx = st.jy = 0; st.a = st.b = st.c = 0; pid = null; base.classList.remove('on'); }
  };
}
