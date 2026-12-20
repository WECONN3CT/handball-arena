// Klang komplett aus dem Synthesizer: Publikum, Pfiff, Wurf, Jubel. Keine Audiodateien.
let ctx = null, master = null, crowdGain = null, crowdFilter = null, on = true, noiseBuf = null;

function noise() {
  if (noiseBuf) return noiseBuf;
  const n = ctx.sampleRate * 2, b = ctx.createBuffer(1, n, ctx.sampleRate), d = b.getChannelData(0);
  let last = 0; for (let i = 0; i < n; i++) { const w = Math.random() * 2 - 1; last = (last + 0.04 * w) / 1.04; d[i] = last * 3.2 + w * 0.08; }
  return (noiseBuf = b);
}

export const audio = {
  start() {
    if (ctx) { if (ctx.state === 'suspended') ctx.resume().catch(() => {}); return; }
    try {
      const AC = window.AudioContext || window.webkitAudioContext; if (!AC) return;
      ctx = new AC(); master = ctx.createGain(); master.gain.value = on ? 0.9 : 0; master.connect(ctx.destination);
      const src = ctx.createBufferSource(); src.buffer = noise(); src.loop = true;
      crowdFilter = ctx.createBiquadFilter(); crowdFilter.type = 'bandpass'; crowdFilter.frequency.value = 700; crowdFilter.Q.value = 0.5;
      crowdGain = ctx.createGain(); crowdGain.gain.value = 0.1;
      src.connect(crowdFilter); crowdFilter.connect(crowdGain); crowdGain.connect(master); src.start();
    } catch (e) { ctx = null; }
  },
  setOn(v) { on = v; if (master) master.gain.value = v ? 0.9 : 0; },
  isOn() { return on; },
  swell(level, time) {
    if (!ctx) return; const t = ctx.currentTime;
    crowdGain.gain.cancelScheduledValues(t); crowdGain.gain.setTargetAtTime(level, t, 0.08); crowdGain.gain.setTargetAtTime(0.1, t + time, 0.7);
    crowdFilter.frequency.cancelScheduledValues(t); crowdFilter.frequency.setTargetAtTime(700 + level * 1400, t, 0.1); crowdFilter.frequency.setTargetAtTime(700, t + time, 0.8);
  },
  tone(freq, dur, type, vol, slide) {
    if (!ctx) return; const t = ctx.currentTime, o = ctx.createOscillator(), g = ctx.createGain();
    o.type = type || 'sine'; o.frequency.setValueAtTime(freq, t); if (slide) o.frequency.exponentialRampToValueAtTime(slide, t + dur);
    g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(vol || 0.2, t + 0.01); g.gain.exponentialRampToValueAtTime(0.001, t + dur);
    o.connect(g); g.connect(master); o.start(t); o.stop(t + dur + 0.05);
  },
  burst(dur, freq, vol) {
    if (!ctx) return; const t = ctx.currentTime, s = ctx.createBufferSource(), f = ctx.createBiquadFilter(), g = ctx.createGain();
    s.buffer = noise(); f.type = 'bandpass'; f.frequency.value = freq; f.Q.value = 0.9;
    g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.001, t + dur);
    s.connect(f); f.connect(g); g.connect(master); s.start(t, Math.random()); s.stop(t + dur + 0.05);
  },
  whistle(soft) {
    if (!ctx) return; const t = ctx.currentTime, dur = soft ? 0.18 : 0.42;
    for (const fq of [2350, 2520]) {
      const o = ctx.createOscillator(), g = ctx.createGain(), l = ctx.createOscillator(), lg = ctx.createGain();
      o.type = 'square'; o.frequency.value = fq; l.frequency.value = 34; lg.gain.value = 0.04;
      l.connect(lg); lg.connect(g.gain); g.gain.setValueAtTime(soft ? 0.03 : 0.055, t); g.gain.setTargetAtTime(0.0001, t + dur, 0.03);
      o.connect(g); g.connect(master); o.start(t); l.start(t); o.stop(t + dur + 0.2); l.stop(t + dur + 0.2);
    }
  },
  horn() { this.tone(196, 1.1, 'sawtooth', 0.16); this.tone(98, 1.1, 'square', 0.1); },
  pass() { this.burst(0.07, 1800, 0.18); },
  catch() { this.tone(150, 0.07, 'sine', 0.25, 80); this.burst(0.04, 900, 0.12); },
  shot() { this.burst(0.16, 2600, 0.3); this.tone(240, 0.1, 'triangle', 0.2, 90); },
  post() { this.tone(980, 0.5, 'sine', 0.3); this.tone(1470, 0.35, 'sine', 0.12); this.swell(0.3, 0.6); },
  save() { this.tone(120, 0.12, 'sine', 0.4, 60); this.burst(0.08, 600, 0.3); this.swell(0.32, 0.9); },
  goal() { this.burst(0.25, 500, 0.35); this.swell(0.75, 2.4); },
  ooh() { this.swell(0.28, 0.6); },
  bounce() { this.tone(110, 0.07, 'sine', 0.2, 55); },
  feint() { this.burst(0.12, 1200, 0.16); },
  click() { this.tone(660, 0.05, 'triangle', 0.12); },
  // Hallenstimmung: Trommel und rhythmisches Klatschen, Netz beim Tor, kurze Fanfare beim eigenen Treffer
  drum() { this.tone(82, 0.22, 'sine', 0.3, 42); },
  clap() { this.burst(0.06, 2300, 0.13); this.burst(0.05, 1500, 0.08); },
  net() { this.burst(0.32, 3600, 0.16); },
  fanfare() { if (!ctx) return; [392, 523, 659, 784].forEach((f, i) => setTimeout(() => this.tone(f, 0.22, 'square', 0.06), i * 110)); }
};
