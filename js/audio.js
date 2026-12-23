"use strict";
// Fully synthesized soundtrack and sound design (no recorded samples).
// Effects are rendered once through an OfflineAudioContext and replayed as
// buffers with small pitch / pan variation; music is sequenced live so it can
// follow the match: prep → battle → boss → victory, with an intensity control.
const JCCAudio = (() => {
  const store = (k, d) => { try { const v = JSON.parse(localStorage.getItem(k)); return v ?? d; } catch { return d; } };
  const settings = { master: 0.8, music: 0.55, sfx: 0.85, ...store("jcc-audio", {}) };
  let ctx = null, master, musicBus, sfxBus, verb, noiseBuf, unlocked = false;
  const buffers = new Map(), last = new Map();
  let voices = 0;

  function noise(c, seconds = 2) {
    const b = c.createBuffer(1, c.sampleRate * seconds, c.sampleRate), d = b.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    return b;
  }
  function boot() {
    if (ctx) return ctx;
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return null;
    graph(new AC({ latencyHint: "interactive" }));
    return ctx;
  }
  function graph(context) {
    ctx = context;
    const limiter = ctx.createDynamicsCompressor();
    limiter.threshold.value = -9; limiter.ratio.value = 12; limiter.attack.value = 0.002; limiter.release.value = 0.16;
    limiter.connect(ctx.destination);
    master = ctx.createGain(); master.connect(limiter);
    musicBus = ctx.createGain(); musicBus.connect(master);
    sfxBus = ctx.createGain(); sfxBus.connect(master);
    noiseBuf = noise(ctx);
    // Hall: exponentially decaying stereo noise, darker towards the tail.
    const len = ctx.sampleRate * 2.4, ir = ctx.createBuffer(2, len, ctx.sampleRate);
    for (let ch = 0; ch < 2; ch++) {
      const d = ir.getChannelData(ch); let lp = 0;
      for (let i = 0; i < len; i++) { const k = i / len; lp += (Math.random() * 2 - 1 - lp) * (0.75 - k * 0.62); d[i] = lp * (1 - k) ** 3.2; }
    }
    verb = ctx.createConvolver(); verb.buffer = ir;
    const wet = ctx.createGain(); wet.gain.value = 0.55; verb.connect(wet); wet.connect(master);
    apply();
  }
  function apply() {
    if (!ctx) return;
    const t = ctx.currentTime;
    master.gain.setTargetAtTime(api.muted ? 0 : settings.master, t, 0.03);
    musicBus.gain.setTargetAtTime(settings.music * 1.4, t, 0.05);
    sfxBus.gain.setTargetAtTime(settings.sfx, t, 0.03);
  }

  // ---------- effect synthesis kit ----------
  function kit(c, nb) {
    const out = c.destination;
    const env = (g, t, a, d, v, curve = 0.0006) => { g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(v, t + a); g.gain.exponentialRampToValueAtTime(curve, t + a + d); };
    const K = {
      osc(type, f0, f1, t, d, v, o = {}) {
        const s = c.createOscillator(), g = c.createGain();
        s.type = type; s.frequency.setValueAtTime(f0, t);
        if (f1 !== f0) s.frequency.exponentialRampToValueAtTime(Math.max(12, f1), t + (o.glide || d));
        if (o.vib) { const l = c.createOscillator(), lg = c.createGain(); l.frequency.value = o.vib; lg.gain.value = f0 * (o.vibDepth || 0.02); l.connect(lg); lg.connect(s.frequency); l.start(t); l.stop(t + d + 0.2); }
        let n = s;
        if (o.lp) { const f = c.createBiquadFilter(); f.type = "lowpass"; f.frequency.setValueAtTime(o.lp, t); if (o.lp2) f.frequency.exponentialRampToValueAtTime(o.lp2, t + d); f.Q.value = o.q || 0.7; n.connect(f); n = f; }
        env(g, t, o.a ?? 0.004, d, v); n.connect(g); g.connect(o.to || out); s.start(t); s.stop(t + d + (o.a ?? 0.004) + 0.05);
        return s;
      },
      noise(t, d, v, o = {}) {
        const s = c.createBufferSource(), f = c.createBiquadFilter(), g = c.createGain();
        s.buffer = nb; s.loop = true; s.playbackRate.value = o.rate || 1;
        f.type = o.type || "bandpass"; f.Q.value = o.q ?? 0.8; f.frequency.setValueAtTime(o.f || 1200, t); if (o.f2) f.frequency.exponentialRampToValueAtTime(o.f2, t + d);
        env(g, t, o.a ?? 0.003, d, v); s.connect(f); f.connect(g); g.connect(o.to || out); s.start(t, Math.random()); s.stop(t + d + (o.a ?? 0.003) + 0.05);
      },
      // Inharmonic partials: blades, anvils, bells.
      metal(t, f, d, v, ratios = [1, 2.76, 5.4, 8.93]) { ratios.forEach((r, i) => K.osc("sine", f * r, f * r * 0.995, t, d / (1 + i * 0.55), v / (1 + i * 0.7))); },
      fm(t, f, ratio, depth, d, v, o = {}) {
        const m = c.createOscillator(), mg = c.createGain(), s = c.createOscillator(), g = c.createGain();
        m.frequency.value = f * ratio; mg.gain.setValueAtTime(f * depth, t); mg.gain.exponentialRampToValueAtTime(f * 0.01, t + d * 0.8);
        s.frequency.setValueAtTime(f, t); if (o.f2) s.frequency.exponentialRampToValueAtTime(o.f2, t + d);
        m.connect(mg); mg.connect(s.frequency); env(g, t, o.a ?? 0.004, d, v); s.connect(g); g.connect(out); m.start(t); s.start(t); m.stop(t + d + 0.1); s.stop(t + d + 0.1);
      },
      boom(t, v = 0.9, f = 110, d = 0.5) { K.osc("sine", f, 32, t, d, v, { glide: d * 0.6 }); K.noise(t, d * 0.55, v * 0.55, { type: "lowpass", f: 900, f2: 90 }); },
      chime(t, notes, gap, d, v) { notes.forEach((n, i) => { K.fm(t + i * gap, n, 3.5, 1.1, d, v); K.osc("sine", n * 2, n * 2, t + i * gap, d * 0.6, v * 0.3); }); },
      coin(t, f = 2100, v = 0.2) { K.metal(t, f, 0.18, v, [1, 1.51, 2.4]); K.metal(t + 0.045, f * 1.34, 0.32, v, [1, 1.51, 2.4]); },
    };
    return K;
  }
  const N = (m) => 440 * 2 ** ((m - 69) / 12);
  // name: [seconds, volume, min interval, reverb, recipe]
  const SFX = {
    hover: [0.08, 0.16, 0.03, 0, (k) => k.osc("sine", 1500, 1750, 0, 0.05, 0.4)],
    click: [0.12, 0.35, 0.03, 0, (k) => { k.osc("triangle", 720, 420, 0, 0.06, 0.6); k.noise(0, 0.025, 0.4, { f: 3200 }); }],
    error: [0.3, 0.4, 0.15, 0, (k) => { k.osc("square", 190, 150, 0, 0.12, 0.28, { lp: 900 }); k.osc("square", 150, 110, 0.12, 0.14, 0.28, { lp: 800 }); }],
    buy: [0.5, 0.6, 0.04, 0.1, (k) => { k.coin(0, 1900, 0.26); k.noise(0.02, 0.16, 0.28, { f: 700, f2: 2600 }); k.osc("triangle", 420, 840, 0.03, 0.16, 0.35); }],
    sell: [0.6, 0.55, 0.04, 0.1, (k) => { [2300, 2050, 1800, 1600].forEach((f, i) => k.coin(i * 0.055, f, 0.2)); k.osc("triangle", 640, 300, 0, 0.18, 0.25); }],
    coin: [0.45, 0.5, 0.03, 0.1, (k) => k.coin(0, 2200, 0.3)],
    refresh: [0.5, 0.5, 0.05, 0.05, (k) => { for (let i = 0; i < 5; i++) { k.noise(i * 0.045, 0.05, 0.42, { f: 2400 + i * 380, q: 1.4 }); k.osc("triangle", 300 + i * 70, 420 + i * 80, i * 0.045, 0.05, 0.22); } }],
    lock: [0.2, 0.45, 0.05, 0, (k) => { k.metal(0, 900, 0.1, 0.3); k.noise(0, 0.04, 0.5, { f: 1800 }); k.metal(0.07, 640, 0.1, 0.3); }],
    pickup: [0.2, 0.4, 0.04, 0, (k) => { k.noise(0, 0.12, 0.3, { f: 500, f2: 2200 }); k.osc("sine", 340, 620, 0, 0.1, 0.35); }],
    place: [0.35, 0.6, 0.04, 0.1, (k) => { k.osc("sine", 170, 60, 0, 0.16, 0.85); k.noise(0, 0.07, 0.5, { type: "lowpass", f: 1500, f2: 300 }); k.metal(0.01, 520, 0.12, 0.1); }],
    xp: [0.5, 0.5, 0.05, 0.2, (k) => { k.noise(0, 0.3, 0.2, { f: 800, f2: 4200 }); [N(67), N(71), N(74)].forEach((f, i) => k.osc("triangle", f, f, i * 0.05, 0.22, 0.3)); }],
    levelup: [1.6, 0.75, 0.2, 0.5, (k) => { k.chime(0, [62, 66, 69, 74, 78, 81].map(N), 0.07, 0.9, 0.17); k.boom(0, 0.5, 90, 0.4); k.noise(0, 0.5, 0.16, { f: 1000, f2: 7000 }); }],
    item: [0.6, 0.6, 0.05, 0.2, (k) => { k.metal(0, 780, 0.4, 0.3); k.noise(0, 0.06, 0.45, { f: 3400 }); k.osc("triangle", 520, 1040, 0.05, 0.16, 0.25); }],
    craft: [1.4, 0.8, 0.1, 0.45, (k) => { k.metal(0, 620, 0.35, 0.5); k.noise(0, 0.05, 0.7, { f: 2600 }); k.metal(0.17, 830, 0.7, 0.5); k.noise(0.17, 0.05, 0.6, { f: 3400 }); k.chime(0.32, [76, 81, 88].map(N), 0.06, 0.7, 0.14); }],
    star2: [1.8, 0.85, 0.1, 0.6, (k) => { k.noise(0, 0.32, 0.3, { f: 400, f2: 6000, a: 0.22 }); k.boom(0.26, 0.6, 130, 0.4); k.chime(0.26, [69, 73, 76, 81].map(N), 0.06, 1, 0.2); k.metal(0.26, 1200, 0.8, 0.12); }],
    star3: [3.6, 1, 0.2, 0.8, (k) => { k.noise(0, 0.75, 0.4, { f: 250, f2: 8000, a: 0.6 }); k.osc("sawtooth", 80, 320, 0, 0.7, 0.22, { lp: 700, lp2: 3000, a: 0.4 }); k.boom(0.72, 1, 150, 1.1); [62, 69, 74, 78, 81].forEach((n) => k.osc("sawtooth", N(n), N(n), 0.72, 1.7, 0.1, { lp: 3600, lp2: 700, a: 0.03 })); k.chime(0.78, [74, 78, 81, 86, 90, 93, 98].map(N), 0.075, 1.5, 0.15); }],
    round: [1.4, 0.6, 0.3, 0.5, (k) => { [50, 57, 62].forEach((n) => k.osc("sawtooth", N(n), N(n), 0, 0.85, 0.16, { lp: 500, lp2: 1700, a: 0.09 })); k.chime(0.15, [74, 81].map(N), 0.12, 0.7, 0.1); }],
    battle: [2, 0.9, 0.3, 0.5, (k) => { [0, 0.16, 0.32].forEach((t, i) => k.boom(t, 0.55 + i * 0.2, 105 + i * 8, 0.35)); k.boom(0.52, 1, 120, 0.9); [38, 50, 57, 62].forEach((n) => k.osc("sawtooth", N(n), N(n) * 1.003, 0.5, 1.05, 0.17, { lp: 420, lp2: 2200, a: 0.06 })); k.noise(0.52, 1, 0.26, { type: "highpass", f: 5000 }); }],
    tick: [0.12, 0.45, 0.2, 0, (k) => { k.osc("square", 1050, 980, 0, 0.035, 0.3, { lp: 3000 }); k.noise(0, 0.015, 0.4, { f: 4200 }); }],
    win: [2.6, 0.85, 0.3, 0.6, (k) => { [[62, 0], [66, 0.12], [69, 0.24], [74, 0.38]].forEach(([n, t]) => { k.osc("sawtooth", N(n), N(n), t, t > 0.3 ? 1.3 : 0.18, 0.2, { lp: 1200, lp2: 3200, a: 0.02 }); k.osc("sawtooth", N(n - 12), N(n - 12), t, t > 0.3 ? 1.3 : 0.18, 0.14, { lp: 900, a: 0.02 }); }); [66, 69, 78].forEach((n) => k.osc("sawtooth", N(n), N(n), 0.38, 1.3, 0.1, { lp: 2600, a: 0.02 })); k.boom(0.38, 0.8, 110, 0.6); k.chime(0.45, [86, 90, 93].map(N), 0.09, 1, 0.1); }],
    lose: [2.2, 0.75, 0.3, 0.6, (k) => { [[57, 0], [53, 0.26], [50, 0.54]].forEach(([n, t]) => { k.osc("sawtooth", N(n), N(n) * 0.985, t, t > 0.5 ? 1.2 : 0.3, 0.2, { lp: 1100, lp2: 320, a: 0.04 }); k.osc("triangle", N(n - 12), N(n - 12) * 0.985, t, t > 0.5 ? 1.2 : 0.3, 0.3, { a: 0.04 }); }); k.boom(0.54, 0.5, 80, 0.8); }],
    victory: [5, 1, 1, 0.8, (k) => { [[62, 0, 0.2], [62, 0.2, 0.1], [62, 0.3, 0.1], [69, 0.42, 0.5], [67, 0.92, 0.2], [66, 1.12, 0.2], [69, 1.34, 0.3], [74, 1.7, 2.4]].forEach(([n, t, d]) => { for (const o of [0, -12, 4]) k.osc("sawtooth", N(n + o), N(n + o), t, d, 0.14, { lp: 1000, lp2: 3600, a: 0.02 }); k.boom(t, 0.5, 100, 0.3); }); k.chime(1.8, [74, 78, 81, 86, 90, 93].map(N), 0.12, 2, 0.12); k.noise(1.7, 2.6, 0.2, { type: "highpass", f: 6000 }); }],
    defeat: [4, 0.9, 1, 0.8, (k) => { [[57, 0], [56, 0.7], [53, 1.4], [50, 2.1]].forEach(([n, t]) => { for (const o of [0, -12, 3]) k.osc("sawtooth", N(n + o), N(n + o), t, 1.2, 0.12, { lp: 900, lp2: 300, a: 0.1 }); }); k.boom(2.1, 0.7, 70, 1.4); }],
    augment: [2.4, 0.9, 0.3, 0.8, (k) => { k.noise(0, 0.8, 0.3, { f: 300, f2: 5000, a: 0.6 }); k.boom(0.7, 0.8, 140, 0.7); k.chime(0.72, [69, 76, 81, 85, 88].map(N), 0.08, 1.3, 0.18); k.fm(0.7, N(45), 1.5, 3, 1.3, 0.3); }],
    pick: [1.4, 0.8, 0.1, 0.6, (k) => { k.fm(0, N(57), 2, 4, 0.8, 0.4); k.chime(0.04, [76, 81, 88].map(N), 0.05, 0.9, 0.2); k.noise(0, 0.4, 0.25, { f: 6000, f2: 900 }); }],
    portal: [2.6, 0.9, 0.3, 0.9, (k) => { k.osc("sawtooth", 55, 220, 0, 1.6, 0.3, { lp: 260, lp2: 3800, a: 0.9, q: 6 }); k.noise(0, 1.9, 0.35, { f: 200, f2: 5200, a: 1.1, q: 2 }); k.boom(1.35, 1, 120, 1); k.chime(1.4, [74, 81, 86, 93].map(N), 0.07, 1.1, 0.12); }],
    orb: [0.8, 0.6, 0.05, 0.4, (k) => { k.osc("sine", 1300, 420, 0, 0.34, 0.35); k.osc("sine", 190, 80, 0.3, 0.14, 0.7); k.chime(0.32, [88, 93].map(N), 0.05, 0.4, 0.12); }],
    chest: [1.5, 0.85, 0.1, 0.5, (k) => { k.noise(0, 0.22, 0.4, { f: 320, f2: 900, q: 3 }); k.boom(0.2, 0.5, 120, 0.3); [2100, 1900, 2350, 2000, 2500, 2200].forEach((f, i) => k.coin(0.24 + i * 0.06, f, 0.16)); k.chime(0.3, [81, 85, 88, 93].map(N), 0.06, 0.8, 0.13); }],
    quest: [1.7, 0.8, 0.2, 0.6, (k) => { k.chime(0, [69, 74, 78, 81].map(N), 0.1, 0.9, 0.2); k.osc("triangle", N(50), N(50), 0, 0.9, 0.3); }],
    pop: [0.2, 0.4, 0.05, 0, (k) => k.osc("sine", 420, 900, 0, 0.08, 0.6)],
    streak: [1.2, 0.8, 0.2, 0.5, (k) => { k.boom(0, 0.9, 130, 0.4); [57, 64, 69].forEach((n) => k.osc("sawtooth", N(n), N(n), 0.02, 0.6, 0.17, { lp: 900, lp2: 3000, a: 0.02 })); k.metal(0, 1100, 0.6, 0.18); }],
    // combat
    slash: [0.3, 0.5, 0.035, 0.1, (k) => { k.noise(0, 0.13, 0.6, { f: 1500, f2: 5200, q: 1.1, a: 0.02 }); k.metal(0.05, 1700, 0.13, 0.12); k.osc("sine", 160, 70, 0.06, 0.08, 0.5); }],
    blunt: [0.3, 0.6, 0.035, 0.1, (k) => { k.osc("sine", 190, 55, 0, 0.15, 0.9); k.noise(0, 0.08, 0.6, { type: "lowpass", f: 1900, f2: 260 }); }],
    bow: [0.35, 0.45, 0.035, 0.1, (k) => { k.osc("triangle", 210, 120, 0, 0.09, 0.5, { vib: 60, vibDepth: 0.1 }); k.noise(0.015, 0.2, 0.35, { f: 3200, f2: 900, q: 2 }); }],
    gun: [0.4, 0.5, 0.045, 0.25, (k) => { k.noise(0, 0.12, 0.9, { type: "lowpass", f: 6500, f2: 420 }); k.osc("sine", 230, 48, 0, 0.12, 0.8); k.noise(0.03, 0.22, 0.16, { f: 1400, f2: 300 }); }],
    zap: [0.35, 0.4, 0.035, 0.25, (k) => { k.fm(0, 620, 1.5, 2.4, 0.2, 0.45, { f2: 240 }); k.noise(0, 0.1, 0.16, { f: 3000, f2: 1000 }); }],
    throw: [0.35, 0.45, 0.035, 0.1, (k) => { for (let i = 0; i < 4; i++) k.noise(i * 0.045, 0.045, 0.42, { f: 1500 + i * 260, q: 2.4 }); }],
    card: [0.2, 0.45, 0.035, 0, (k) => { k.noise(0, 0.07, 0.5, { f: 4200, f2: 1700, q: 1.4 }); k.osc("triangle", 900, 1500, 0, 0.06, 0.2); }],
    hit: [0.2, 0.32, 0.03, 0, (k) => { k.osc("sine", 240, 80, 0, 0.07, 0.7); k.noise(0, 0.05, 0.5, { f: 1300 }); }],
    crit: [0.5, 0.55, 0.06, 0.2, (k) => { k.metal(0, 1450, 0.3, 0.35); k.osc("sine", 260, 55, 0, 0.16, 0.8); k.noise(0, 0.09, 0.6, { f: 3600 }); }],
    shield: [0.6, 0.4, 0.09, 0.4, (k) => { k.fm(0, 720, 2.01, 1.4, 0.4, 0.3); k.noise(0, 0.2, 0.15, { f: 5200, f2: 2200 }); }],
    heal: [0.8, 0.4, 0.12, 0.5, (k) => k.chime(0, [76, 79, 83].map(N), 0.06, 0.5, 0.18)],
    stun: [0.6, 0.4, 0.12, 0.2, (k) => k.osc("sine", 900, 900, 0, 0.4, 0.3, { vib: 11, vibDepth: 0.22 })],
    dash: [0.4, 0.5, 0.05, 0.15, (k) => { k.noise(0, 0.26, 0.6, { f: 500, f2: 4600, q: 1.6, a: 0.07 }); k.osc("sine", 160, 420, 0, 0.18, 0.3); }],
    death: [0.9, 0.5, 0.06, 0.5, (k) => { k.osc("sawtooth", 300, 60, 0, 0.5, 0.28, { lp: 1300, lp2: 180 }); k.noise(0.04, 0.6, 0.28, { f: 1700, f2: 260 }); k.chime(0.05, [64, 60].map(N), 0.1, 0.5, 0.1); }],
    explode: [1.3, 0.75, 0.07, 0.5, (k) => { k.boom(0, 1, 140, 0.8); k.noise(0, 0.85, 0.6, { type: "lowpass", f: 5000, f2: 120 }); }],
    // spell schools
    c_fire: [1.1, 0.65, 0.1, 0.35, (k) => { k.noise(0, 0.75, 0.6, { type: "lowpass", f: 700, f2: 2600, a: 0.12 }); k.noise(0.1, 0.5, 0.3, { f: 1800, f2: 500 }); k.osc("sine", 90, 190, 0, 0.4, 0.5, { a: 0.08 }); }],
    c_ice: [1.2, 0.6, 0.1, 0.6, (k) => { [2100, 2650, 3150, 3900].forEach((f, i) => k.metal(i * 0.045, f, 0.35, 0.13, [1, 1.7])); k.noise(0, 0.35, 0.3, { type: "highpass", f: 4200 }); k.fm(0.05, 480, 1.41, 2, 0.6, 0.22); }],
    c_thunder: [1.2, 0.7, 0.1, 0.5, (k) => { k.noise(0, 0.07, 1, { type: "highpass", f: 2400 }); k.osc("sawtooth", 1900, 90, 0, 0.16, 0.4); k.noise(0.06, 0.8, 0.5, { type: "lowpass", f: 1100, f2: 110 }); k.boom(0.03, 0.6, 100, 0.5); }],
    c_void: [1.3, 0.65, 0.1, 0.6, (k) => { k.fm(0, 95, 1.41, 7, 1, 0.5, { f2: 48 }); k.osc("sawtooth", 420, 70, 0, 0.7, 0.16, { lp: 1500, lp2: 200, vib: 9, vibDepth: 0.08 }); }],
    c_holy: [1.6, 0.6, 0.1, 0.8, (k) => { [69, 73, 76, 81].forEach((n) => { k.osc("sine", N(n), N(n), 0, 1, 0.17, { a: 0.07, vib: 5, vibDepth: 0.005 }); k.osc("triangle", N(n + 12), N(n + 12), 0.03, 0.7, 0.05, { a: 0.05 }); }); k.noise(0, 0.6, 0.1, { type: "highpass", f: 6000, a: 0.2 }); }],
    c_nature: [1, 0.55, 0.1, 0.4, (k) => { k.noise(0, 0.6, 0.28, { f: 2600, f2: 1100, q: 1.5, a: 0.15 }); [72, 76, 79, 84].forEach((n, i) => k.osc("triangle", N(n), N(n), i * 0.06, 0.32, 0.24)); }],
    c_water: [1.1, 0.6, 0.1, 0.5, (k) => { for (let i = 0; i < 7; i++) k.osc("sine", 300 + i * 90, 760 + i * 110, i * 0.05, 0.09, 0.32); k.noise(0.05, 0.6, 0.32, { type: "lowpass", f: 2200, f2: 300, a: 0.14 }); }],
    c_blade: [0.9, 0.65, 0.09, 0.3, (k) => { k.metal(0, 1250, 0.6, 0.3); k.noise(0, 0.24, 0.6, { f: 900, f2: 6200, a: 0.05 }); k.noise(0.17, 0.12, 0.5, { f: 4200, f2: 1500 }); }],
    c_gun: [1.1, 0.7, 0.1, 0.4, (k) => { for (let i = 0; i < 3; i++) { k.noise(i * 0.085, 0.1, 0.7, { type: "lowpass", f: 6000, f2: 500 }); k.osc("sine", 210, 50, i * 0.085, 0.1, 0.6); } k.boom(0.26, 0.6, 120, 0.5); }],
    c_shadow: [1.1, 0.6, 0.1, 0.5, (k) => { k.noise(0, 0.5, 0.45, { f: 3200, f2: 380, q: 2.2, a: 0.16 }); k.fm(0.1, 150, 2.7, 4, 0.6, 0.35, { f2: 70 }); }],
    c_arcane: [1.1, 0.6, 0.1, 0.6, (k) => { k.fm(0, 330, 2.5, 3, 0.7, 0.32, { f2: 660 }); k.chime(0.08, [79, 86, 91].map(N), 0.06, 0.6, 0.12); }],
    c_wind: [1.1, 0.65, 0.1, 0.4, (k) => { k.noise(0, 0.85, 0.7, { f: 420, f2: 1900, q: 2.6, a: 0.26 }); k.noise(0.1, 0.6, 0.3, { f: 2600, f2: 900, q: 3, a: 0.2 }); }],
    c_quake: [1.4, 0.8, 0.1, 0.4, (k) => { k.boom(0, 1, 85, 1); for (let i = 0; i < 6; i++) k.noise(i * 0.07, 0.09, 0.4, { type: "lowpass", f: 900 - i * 90, f2: 160 }); }],
    c_dragon: [1.9, 0.85, 0.2, 0.7, (k) => { k.osc("sawtooth", 95, 210, 0, 0.5, 0.45, { lp: 650, lp2: 2100, a: 0.14, vib: 23, vibDepth: 0.14 }); k.osc("sawtooth", 215, 62, 0.42, 0.95, 0.45, { lp: 2100, lp2: 280, vib: 27, vibDepth: 0.16 }); k.noise(0.1, 1.2, 0.35, { f: 600, f2: 1400, q: 1.2, a: 0.3 }); }],
    c_moon: [1.3, 0.55, 0.1, 0.8, (k) => { k.osc("sine", N(81), N(76), 0, 0.9, 0.22, { a: 0.06, vib: 5, vibDepth: 0.01 }); k.osc("sine", N(69), N(64), 0.05, 0.9, 0.22, { a: 0.06 }); k.noise(0, 0.6, 0.12, { f: 3000, f2: 900, a: 0.2 }); }],
  };
  const ALIAS = { combine: "star2", cast: "c_arcane", equip: "item" };
  const ELEMENT = {
    Garen: "blade", Mordekaiser: "shadow", Fiora: "blade", Nidalee: "nature", Tristana: "gun", Darius: "blade", Khazix: "void", Elise: "shadow", Camile: "blade", Nami: "water", Varus: "void", Ahri: "moon", Lulu: "nature", Zed: "shadow", Lissandra: "ice", Braum: "ice", Shen: "moon", Pyke: "water", Blitzcrank: "thunder", TwistedFate: "arcane", Jayce: "thunder", Lux: "holy", Kogmaw: "void", Poppy: "quake", Aatrox: "blade", Katarina: "blade", Ashe: "ice", Kennen: "thunder", Rengar: "blade", Morgana: "shadow", Volibear: "thunder", Evelynn: "shadow", Veigar: "arcane", Gangplank: "gun", Shyvana: "dragon", Vi: "quake", Sejuani: "ice", Leona: "holy", Akali: "shadow", Chogath: "quake", AurelionSol: "dragon", Brand: "fire", Draven: "blade", Kindred: "moon", Gnar: "quake", Jinx: "gun", Wukong: "wind", Kayle: "holy", Karthus: "moon", Anivia: "ice", Yasuo: "wind", Swain: "void", MissFortune: "gun", Pantheon: "dragon", Kaisa: "void", TahmKench: "water", Annie: "fire",
  };

  async function render(name) {
    const def = SFX[name];
    if (!def || buffers.has(name)) return;
    buffers.set(name, null);
    try {
      const c = new OfflineAudioContext(1, Math.ceil(44100 * (def[0] + 0.1)), 44100);
      def[4](kit(c, noise(c, 1.5)));
      const b = await c.startRendering(), d = b.getChannelData(0);
      let peak = 0;
      for (let i = 0; i < d.length; i++) peak = Math.max(peak, Math.abs(d[i]));
      if (peak > 0) for (let i = 0, g = 0.85 / peak; i < d.length; i++) d[i] *= g;
      buffers.set(name, b);
    } catch (e) { buffers.delete(name); console.warn("sfx", name, e); }
  }
  let warmed = false;
  function warm() {
    if (warmed) return;
    warmed = true;
    // Render in small idle slices so the first round never hitches.
    const names = Object.keys(SFX), next = () => { const n = names.shift(); if (n) render(n).then(() => setTimeout(next, 8)); };
    next();
  }

  // ---------- music ----------
  const Music = (() => {
    const SEMI = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 };
    const midi = (s) => { const m = /^([A-G])([#b]?)(\d)$/.exec(s); return m ? SEMI[m[1]] + (m[2] === "#" ? 1 : m[2] === "b" ? -1 : 0) + (Number(m[3]) + 1) * 12 : null; };
    // "A4:1.5 D5:.5 -:1" → [{at, n, d}]
    const line = (s) => { let at = 0; const out = []; for (const w of s.trim().split(/\s+/)) { if (w === "|") continue; const [n, d] = w.split(":"), len = Number(d || 1); if (n !== "-") out.push({ at, n: midi(n), d: len }); at += len; } return { notes: out, len: at }; };
    const chord = (s) => s.split(",").map(midi);
    const TRACKS = {
      home: { bpm: 72, gain: 0.8, chords: ["D3,A3,D4,F#4", "B2,F#3,B3,D4", "G2,D3,G3,B3", "A2,E3,A3,C#4", "D3,A3,D4,F#4", "F#2,C#3,F#3,A3", "G2,D3,G3,B3", "A2,E3,A3,E4"], swell: 1,
        lead: line("A4:1.5 D5:.5 F#5:2 | E5:1.5 D5:.5 B4:2 | D5:1 E5:1 G5:1 F#5:1 | E5:3 -:1 | A4:1.5 D5:.5 F#5:1 A5:1 | G5:1.5 F#5:.5 C#5:2 | D5:1 B4:1 G4:1 B4:1 | A4:3 -:1"), arp: [0, 1, 2, 3, 2, 1, 2, 3], voice: "flute" },
      prep: { bpm: 94, chords: ["D3,F3,A3,C4", "G2,B3,D4,F4", "Bb2,D3,F3,A3", "C3,E3,G3,B3", "D3,F3,A3,C4", "A2,C3,E3,G3", "Bb2,D3,F3,A3", "C3,E3,G3,D4"], groove: 1,
        lead: line("-:4 | A4:1 C5:.5 D5:1.5 -:1 | F5:1 E5:.5 D5:.5 C5:1 A4:1 | G4:2 -:2 | D5:1 E5:.5 F5:1.5 E5:1 | C5:1.5 A4:.5 E5:2 | D5:1 C5:.5 Bb4:1.5 A4:1 | G4:1 C5:1 -:2"), arp: [0, 2, 3, 1, 2, 3, 2, 1], voice: "flute" },
      carousel: { bpm: 116, chords: ["G3,B3,D4", "E3,G3,B3", "C3,E3,G3", "D3,F#3,A3", "G3,B3,D4", "B2,D3,F#3", "C3,E3,A3", "D3,F#3,C4"], groove: 1, pizz: 1,
        lead: line("D5:.5 G5:.5 B5:.5 G5:.5 D5:1 B4:1 | E5:.5 G5:.5 B5:1 A5:.5 G5:.5 E5:1 | C5:.5 E5:.5 G5:1 E5:1 C5:1 | D5:.5 F#5:.5 A5:1 F#5:1 D5:1 | G5:1 B5:.5 D6:.5 B5:1 G5:1 | F#5:.5 D5:.5 B4:1 D5:1 F#5:1 | E5:.5 A5:.5 G5:.5 E5:.5 C5:1 E5:1 | D5:1 F#5:1 A5:1 -:1"), arp: [0, 1, 2, 1, 0, 2, 1, 2], voice: "bell" },
      combat: { bpm: 134, gain: 1.25, chords: ["D3,A3,D4,F4", "Bb2,F3,Bb3,D4", "F2,C3,F3,A3", "C3,G3,C4,E4", "D3,A3,D4,F4", "G2,D3,G3,Bb3", "Bb2,F3,Bb3,D4", "A2,E3,A3,C#4"], drums: 1, ostinato: [0, 0, 2, 0, 3, 0, 2, 1],
        lead: line("A4:1.5 D5:.5 E5:1 F5:1 | F5:1.5 E5:.5 D5:1 Bb4:1 | C5:1.5 A4:.5 C5:1 F5:1 | G5:1.5 E5:.5 C5:2 | A5:1.5 F5:.5 D5:1 F5:1 | G5:1 F5:.5 D5:.5 Bb4:2 | D5:1 Bb4:.5 D5:.5 F5:1 E5:.5 D5:.5 | C#5:2 E5:1 A5:1"), voice: "brass" },
      boss: { bpm: 142, gain: 1.25, chords: ["C#3,G#3,C#4,E4", "D3,A3,D4,F#4", "C#3,G#3,C#4,E4", "B2,F#3,B3,D4", "A2,E3,A3,C#4", "G#2,D#3,G#3,B3", "D3,A3,D4,F#4", "G#2,D#3,G#3,C4"], drums: 2, ostinato: [0, 0, 0, 2, 0, 0, 3, 2],
        lead: line("G#4:2 C#5:1.5 B4:.5 | A4:2 D5:2 | E5:1.5 D5:.5 C#5:1 G#4:1 | B4:3 -:1 | C#5:1 E5:1 A5:1.5 G#5:.5 | F#5:1 E5:.5 D#5:.5 B4:2 | F#5:1.5 D5:.5 A5:2 | G#5:3 -:1"), voice: "brass" },
    };
    let track = null, gain = null, nextT = 0, step = 0, timer = 0, name = "", bar = 0;
    let intensity = 0.3;
    const to = () => gain;
    function tone(type, f, t, d, v, { a = 0.01, r = 0.1, lp, lp2, det = 0, wet = 0, vib = 0, pan = 0 } = {}) {
      const o = ctx.createOscillator(), g = ctx.createGain();
      o.type = type; o.frequency.value = f; o.detune.value = det;
      if (vib) { const l = ctx.createOscillator(), lg = ctx.createGain(); l.frequency.value = 5.2; lg.gain.setValueAtTime(0, t); lg.gain.linearRampToValueAtTime(f * vib, t + Math.min(0.5, d)); l.connect(lg); lg.connect(o.frequency); l.start(t); l.stop(t + d + r); }
      g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(v, t + a); g.gain.setValueAtTime(v, t + Math.max(a, d - r * 0.4)); g.gain.exponentialRampToValueAtTime(0.0001, t + d + r);
      let n = o;
      if (lp) { const f2 = ctx.createBiquadFilter(); f2.type = "lowpass"; f2.frequency.setValueAtTime(lp, t); if (lp2) f2.frequency.exponentialRampToValueAtTime(lp2, t + d); n.connect(f2); n = f2; }
      n.connect(g); let out = g;
      if (pan) { const p = ctx.createStereoPanner(); p.pan.value = pan; g.connect(p); out = p; }
      out.connect(to()); if (wet) { const w = ctx.createGain(); w.gain.value = wet; out.connect(w); w.connect(gain.wet); }
      o.start(t); o.stop(t + d + r + 0.05);
    }
    const pluck = (f, t, v, pan = 0, d = 0.9) => { tone("triangle", f, t, 0.02, v, { a: 0.003, r: d, wet: 0.45, pan }); tone("sine", f * 2, t, 0.01, v * 0.35, { a: 0.002, r: d * 0.5, pan }); };
    function hit(t, f, f2, d, v, o = {}) {
      const s = ctx.createBufferSource(), fl = ctx.createBiquadFilter(), g = ctx.createGain();
      s.buffer = noiseBuf; s.loop = true; fl.type = o.type || "bandpass"; fl.frequency.setValueAtTime(f, t); fl.frequency.exponentialRampToValueAtTime(f2, t + d); fl.Q.value = o.q || 0.8;
      g.gain.setValueAtTime(v, t); g.gain.exponentialRampToValueAtTime(0.0001, t + d); s.connect(fl); fl.connect(g); g.connect(to()); if (o.wet) { const w = ctx.createGain(); w.gain.value = o.wet; g.connect(w); w.connect(gain.wet); } s.start(t, Math.random()); s.stop(t + d + 0.02);
    }
    const drum = (t, v, f = 96) => { const o = ctx.createOscillator(), g = ctx.createGain(); o.frequency.setValueAtTime(f, t); o.frequency.exponentialRampToValueAtTime(40, t + 0.22); g.gain.setValueAtTime(v, t); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.38); o.connect(g); g.connect(to()); const w = ctx.createGain(); w.gain.value = 0.3; g.connect(w); w.connect(gain.wet); o.start(t); o.stop(t + 0.42); hit(t, 900, 180, 0.09, v * 0.55, { type: "lowpass" }); };
    function voice(kind, n, t, d, v) {
      const f = N(n);
      if (kind === "flute") { tone("sine", f, t, d * 0.92, v, { a: 0.06, r: 0.14, vib: 0.006, wet: 0.6 }); tone("triangle", f, t, d * 0.9, v * 0.35, { a: 0.05, r: 0.12, vib: 0.006 }); hit(t, f * 2, f * 2, 0.07, v * 0.25, { q: 3 }); }
      else if (kind === "bell") pluck(f, t, v * 1.15, 0.2, 0.7);
      else { for (const det of [-7, 6]) tone("sawtooth", f, t, d * 0.9, v * 0.5, { a: 0.03, r: 0.1, lp: 700, lp2: 2300, det, wet: 0.35, vib: 0.004 }); tone("sawtooth", f / 2, t, d * 0.9, v * 0.32, { a: 0.03, r: 0.1, lp: 900 }); }
    }
    function beatStep(t, spb) {
      const T = track, eighth = step % 8, c = chord(T.chords[bar % T.chords.length]), loop = Math.floor(bar / T.chords.length);
      if (eighth === 0) {
        const d = spb * 4, v = T.drums ? 0.022 : 0.034;
        c.forEach((n, i) => { for (const det of [-9, 8]) tone("sawtooth", N(n + (T.pizz ? 0 : 0)), t, d, v, { a: T.drums ? 0.05 : 0.5, r: 0.5, lp: T.drums ? 1100 : 560 + (T.swell ? 300 : 0), det, wet: 0.5, pan: (i - 1.5) * 0.35 }); });
      }
      // Bass
      if (T.drums ? true : T.groove ? [0, 3, 6].includes(eighth) : eighth === 0) {
        const f = N(c[0] - (c[0] > 47 ? 12 : 0));
        tone("triangle", f, t, spb * (T.drums ? 0.32 : T.groove ? 0.5 : 3.4), T.drums ? 0.13 : 0.15, { a: 0.008, r: 0.1, lp: 520 });
        if (T.drums) tone("sawtooth", f, t, spb * 0.26, 0.045, { a: 0.005, r: 0.06, lp: 420 });
      }
      // Arpeggio
      if (T.arp) { const n = c[T.arp[eighth] % c.length] + 12; pluck(N(n + (T.pizz ? 12 : 0)), t + (T.groove && eighth % 2 ? spb * 0.04 : 0), (T.pizz ? 0.06 : 0.055) * (eighth % 4 ? 0.8 : 1.15), eighth % 2 ? 0.35 : -0.35, T.pizz ? 0.25 : 1); }
      if (T.groove) { hit(t, 7000, 6000, 0.035, eighth % 2 ? 0.035 : 0.018, { type: "highpass" }); if (eighth === 0) drum(t, 0.16, 82); if (eighth === 4) hit(t, 1700, 900, 0.09, 0.07, { q: 2, wet: 0.3 }); if (eighth === 5 && bar % 2) drum(t, 0.1, 100); }
      if (T.ostinato) {
        const n = c[T.ostinato[eighth] % c.length] + 12;
        for (const det of [-6, 7]) tone("sawtooth", N(n), t, spb * 0.2, 0.034 + intensity * 0.012, { a: 0.006, r: 0.07, lp: 2300, det, wet: 0.2, pan: det / 22 });
        if (intensity > 0.45) tone("sawtooth", N(n + 12), t + spb * 0.25, spb * 0.1, 0.02, { a: 0.005, r: 0.05, lp: 3000, pan: 0.3 });
      }
      if (T.drums) {
        const heavy = T.drums > 1 || intensity > 0.6;
        if (eighth === 0) { drum(t, 0.42, 100); if (bar % 4 === 0) hit(t, 7000, 4500, 1.4, 0.1, { type: "highpass", wet: 0.3 }); }
        if (eighth === 3) drum(t, 0.26, 92); if (eighth === 6) drum(t, 0.3, 112); if (heavy && [2, 5, 7].includes(eighth)) drum(t, 0.17, 128);
        if (eighth === 2 || eighth === 6) hit(t, 2000, 1000, 0.13, 0.15 + intensity * 0.05, { q: 0.6, wet: 0.25 });
        hit(t, 8000, 7000, 0.04, eighth % 2 ? 0.045 : 0.025, { type: "highpass" }); if (heavy) hit(t + spb * 0.25, 8500, 7500, 0.03, 0.022, { type: "highpass" });
        if (bar % 8 === 7 && eighth >= 4) { drum(t, 0.24, 118); drum(t + spb * 0.25, 0.3, 132); }
      }
      // Melody: alternate loops leave it out so long rounds never feel nagging.
      const sing = T.drums ? intensity > 0.2 || loop % 2 : T.swell || loop % 3 !== 0 || name === "carousel";
      if (sing) { const beat = (bar % T.chords.length) * 4 + eighth / 2; for (const n of T.lead.notes) if (n.at >= beat - 0.001 && n.at < beat + 0.499) voice(T.voice, n.n + (T.drums && loop % 4 === 3 ? 12 : 0), t + (n.at - beat) * spb, n.d * spb, T.drums ? 0.085 + intensity * 0.02 : 0.085); }
    }
    function tick() {
      if (!track || ctx.state !== "running") return;
      const spb = 60 / track.bpm;
      if (nextT < ctx.currentTime - 0.3) nextT = ctx.currentTime + 0.05;
      while (nextT < ctx.currentTime + 0.22) { beatStep(nextT, spb); nextT += spb / 2; if (++step % 8 === 0) bar++; }
    }
    return {
      TRACKS,
      get name() { return name; },
      set(next, level) {
        if (level !== undefined) intensity = Math.max(0, Math.min(1, level));
        if (!ctx || next === name) { name = next || name; return; }
        const old = gain;
        if (old) { old.gain.cancelScheduledValues(ctx.currentTime); old.gain.setTargetAtTime(0, ctx.currentTime, 0.22); old.wet.gain.setTargetAtTime(0, ctx.currentTime, 0.3); setTimeout(() => { old.disconnect(); old.wet.disconnect(); }, 3500); }
        name = next; track = TRACKS[next] || null; step = bar = 0;
        if (!track) return;
        gain = ctx.createGain(); gain.wet = ctx.createGain(); gain.gain.value = 0.0001; gain.gain.setTargetAtTime(track.gain || 1, ctx.currentTime, track.drums ? 0.05 : 0.5); gain.wet.gain.value = 0.35;
        gain.connect(musicBus); gain.wet.connect(verbIn());
        nextT = ctx.currentTime + (track.drums ? 0.55 : 0.25);
        if (!timer) timer = setInterval(tick, 60);
      },
      // Schedules a whole passage at once (offline rendering only).
      passage(id, seconds, level) {
        const keep = [track, gain, nextT, step, name, bar, intensity];
        [track, step, name, bar, intensity] = [TRACKS[id], 0, id, 0, level];
        gain = ctx.createGain(); gain.gain.value = track.gain || 1; gain.wet = ctx.createGain(); gain.wet.gain.value = 0.35;
        gain.connect(musicBus); gain.wet.connect(verb);
        const spb = 60 / track.bpm;
        for (let t = 0.05; t < seconds; t += spb / 2) { beatStep(t, spb); if (++step % 8 === 0) bar++; }
        [track, gain, nextT, step, name, bar, intensity] = keep;
      },
      restart() { const n = name; name = ""; if (n) this.set(n); },
      get intensity() { return intensity; }, set intensity(v) { intensity = v; },
    };
  })();
  let vIn = null;
  // Music reverb follows the music slider.
  function verbIn() { if (!vIn) { vIn = ctx.createGain(); vIn.gain.value = settings.music * 1.4; vIn.connect(verb); } return vIn; }

  function unlock() {
    if (unlocked) return;
    if (!boot()) return;
    ctx.resume().then(() => { unlocked = true; warm(); Music.restart(); }).catch(() => {});
  }
  const api = {
    muted: false, settings, ELEMENT, SFX, Music,
    get ctx() { return ctx; },
    unlock,
    // o: { pan -1..1, rate, vol, delay }
    play(name, o = {}) {
      if (api.muted || !ctx || ctx.state !== "running") return;
      const custom = window.JCC_AUDIO?.[name];
      name = ALIAS[name] || name;
      const def = SFX[name];
      if (custom) { const a = new Audio(custom); a.volume = settings.master * settings.sfx * 0.5; a.play().catch(() => {}); return; }
      if (!def) return;
      const now = ctx.currentTime;
      if (now - (last.get(name) ?? -9) < def[2] || voices > 34) return;
      last.set(name, now);
      const b = buffers.get(name);
      if (!b) { render(name); return; }
      const s = ctx.createBufferSource(), g = ctx.createGain();
      s.buffer = b; s.playbackRate.value = (o.rate || 1) * (0.96 + Math.random() * 0.08);
      g.gain.value = def[1] * (o.vol ?? 1) * 0.6;
      let out = g;
      s.connect(g);
      if (o.pan) { const p = ctx.createStereoPanner(); p.pan.value = Math.max(-0.8, Math.min(0.8, o.pan)); g.connect(p); out = p; }
      out.connect(sfxBus);
      if (def[3]) { const w = ctx.createGain(); w.gain.value = def[3] * 0.5 * settings.sfx; out.connect(w); w.connect(verb); s.onended = () => { voices--; w.disconnect(); out.disconnect(); }; } else s.onended = () => { voices--; out.disconnect(); };
      voices++;
      s.start(now + (o.delay || 0));
    },
    music(state, level) { Music.set(state, level); },
    set(key, v) { settings[key] = v; try { localStorage.setItem("jcc-audio", JSON.stringify(settings)); } catch {} apply(); if (vIn) vIn.gain.value = settings.music * 1.4; },
    setMuted(m) { api.muted = m; apply(); },
    stop() { apply(); },
    // Offline renders for listening checks: a music passage or one effect.
    async bounce(id, seconds = 20, level = 0.5) {
      const live = [ctx, master, musicBus, sfxBus, verb, noiseBuf];
      try {
        const off = new OfflineAudioContext(2, 44100 * seconds, 44100);
        graph(off);
        Music.passage(id, seconds, level);
        return await off.startRendering();
      } finally { [ctx, master, musicBus, sfxBus, verb, noiseBuf] = live; }
    },
    async sample(id) { await render(id); return buffers.get(id); },
  };
  for (const e of ["pointerdown", "keydown"]) window.addEventListener?.(e, unlock, { capture: true });
  document.addEventListener?.("visibilitychange", () => { if (ctx) document.hidden ? ctx.suspend() : ctx.resume(); });
  return api;
})();
