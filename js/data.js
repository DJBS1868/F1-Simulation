/* ============================================================
   TWELVE — data, utilities, cars, scripts
   ============================================================ */
(function () {
  'use strict';
  const TW = (window.TW = window.TW || {});

  // ---------- math / helpers ----------
  TW.clamp = (v, a, b) => Math.min(b, Math.max(a, v));
  TW.lerp = (a, b, t) => a + (b - a) * t;
  TW.mod = (n, m) => ((n % m) + m) % m;
  TW.rand = (a = 0, b = 1) => a + Math.random() * (b - a);
  TW.smoothstep = (a, b, x) => {
    const t = TW.clamp((x - a) / (b - a), 0, 1);
    return t * t * (3 - 2 * t);
  };
  TW.ease = (t) => 1 - Math.pow(1 - t, 3);
  TW.dist = (x1, y1, x2, y2) => Math.hypot(x2 - x1, y2 - y1);

  TW.pointSegDist = function (px, py, ax, ay, bx, by) {
    const dx = bx - ax, dy = by - ay;
    if (dx === 0 && dy === 0) return Math.hypot(px - ax, py - ay);
    let t = ((px - ax) * dx + (py - ay) * dy) / (dx * dx + dy * dy);
    t = TW.clamp(t, 0, 1);
    return Math.hypot(px - (ax + t * dx), py - (ay + t * dy));
  };

  TW.roundRect = function (ctx, x, y, w, h, r) {
    const rr = Math.min(r, Math.abs(w) / 2, Math.abs(h) / 2);
    ctx.beginPath();
    ctx.moveTo(x + rr, y);
    ctx.arcTo(x + w, y, x + w, y + h, rr);
    ctx.arcTo(x + w, y + h, x, y + h, rr);
    ctx.arcTo(x, y + h, x, y, rr);
    ctx.arcTo(x, y, x + w, y, rr);
    ctx.closePath();
  };

  TW.fmtClock = function (seconds) {
    const s = Math.max(0, seconds);
    const m = Math.floor(s / 60);
    const sec = Math.floor(s % 60);
    const ms = Math.floor((s % 1) * 1000);
    return `${String(m).padStart(2, '0')}:${String(sec).padStart(2, '0')}.${String(ms).padStart(3, '0')}`;
  };
  TW.fmtGap = function (seconds) {
    if (!isFinite(seconds) || seconds <= 0.001) return '+0.000';
    if (seconds < 60) return '+' + seconds.toFixed(3);
    return '+' + TW.fmtClock(seconds).slice(1);
  };

  TW.mulberry32 = function (seed) {
    let a = seed >>> 0;
    return function () {
      a |= 0; a = (a + 0x6d2b79f5) | 0;
      let t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  };

  TW.hashStr = function (str) {
    let h = 2166136261;
    for (let i = 0; i < str.length; i++) { h ^= str.charCodeAt(i); h = Math.imul(h, 16777619); }
    return h >>> 0;
  };

  TW.hexToRgb = function (hex) {
    const h = hex.replace('#', '');
    const v = h.length === 3 ? h.split('').map(c => c + c).join('') : h;
    return { r: parseInt(v.slice(0, 2), 16), g: parseInt(v.slice(2, 4), 16), b: parseInt(v.slice(4, 6), 16) };
  };
  TW.shade = function (hex, amt) {
    const { r, g, b } = TW.hexToRgb(hex);
    const f = (v) => TW.clamp(Math.round(v + amt), 0, 255);
    return `rgb(${f(r)},${f(g)},${f(b)})`;
  };
  TW.rgba = function (hex, a) {
    const { r, g, b } = TW.hexToRgb(hex);
    return `rgba(${r},${g},${b},${a})`;
  };

  // ---------- the twelve ----------
  TW.CARS = [
    { id: 'jan', code: 'JAN', name: 'January',   color: '#7fb3ff', accent: '#eaf3ff', pace: 1.003, grid: 4 },
    { id: 'feb', code: 'FEB', name: 'February',  color: '#b18cff', accent: '#f2e9ff', pace: 0.992, grid: 9 },
    { id: 'mar', code: 'MAR', name: 'March',     color: '#3fdc8a', accent: '#dcffee', pace: 1.007, grid: 0 },
    { id: 'apr', code: 'APR', name: 'April',     color: '#ffd166', accent: '#fff7d9', pace: 0.996, grid: 8 },
    { id: 'may', code: 'MAY', name: 'May',       color: '#ff82c0', accent: '#ffe4f2', pace: 1.002, grid: 5 },
    { id: 'jun', code: 'JUN', name: 'June',      color: '#4fd8e8', accent: '#defbff', pace: 0.994, grid: 6 },
    { id: 'jul', code: 'JUL', name: 'July',      color: '#ff9a2e', accent: '#ffe7c7', pace: 1.009, grid: 1 },
    { id: 'aug', code: 'AUG', name: 'August',    color: '#ff5a4e', accent: '#ffe1dd', pace: 1.005, grid: 2 },
    { id: 'sep', code: 'SEP', name: 'September', color: '#d4a72c', accent: '#fff2c6', pace: 0.990, grid: 11 },
    { id: 'oct', code: 'OCT', name: 'October',   color: '#d9773c', accent: '#ffe7d5', pace: 1.003, grid: 3 },
    { id: 'nov', code: 'NOV', name: 'November',  color: '#93a0b5', accent: '#eef3fb', pace: 0.995, grid: 10 },
    { id: 'dec', code: 'DEC', name: 'December',  color: '#e8eef8', accent: '#ffffff', pace: 0.998, grid: 7 },
  ];
  TW.CAR_BY_ID = Object.fromEntries(TW.CARS.map(c => [c.id, c]));
  TW.MONTH_IDS = TW.CARS.map(c => c.id);

  // ---------- palettes ----------
  TW.PALETTES = {
    silverstone: {
      ground: '#2c4a2b', ground2: '#35572f', stripe: '#3d6036', stripeAlpha: 0.16,
      runoff: '#2a4327', runoff2: '#33512d', asphalt: '#2a2d33', asphalt2: '#31353c',
      curb: '#d9261c', water: false, city: false, trees: 260, treeCol: ['#21401f', '#2c5128', '#37622f'],
      stand: '#b8bdc5', gravel: '#6d6352', board: '#e10600', fog: '#2c4a2b',
    },
    monza: {
      ground: '#243d26', ground2: '#2b4a2c', stripe: '#345833', stripeAlpha: 0.18,
      runoff: '#22391f', runoff2: '#2c4828', asphalt: '#282b30', asphalt2: '#30343a',
      curb: '#d9261c', water: false, city: false, trees: 330, treeCol: ['#193319', '#234424', '#2e512b'],
      stand: '#c6cad1', gravel: '#7b6d55', board: '#1f7a4c', fog: '#243d26',
    },
    monaco: {
      ground: '#3c3b37', ground2: '#474641', stripe: '#51504a', stripeAlpha: 0.09,
      runoff: '#3d3e42', runoff2: '#47484d', asphalt: '#34373d', asphalt2: '#3c4047',
      curb: '#d9261c', water: true, city: true, trees: 42, treeCol: ['#26452a', '#315436', '#3a5f3b'],
      stand: '#d8d5cd', gravel: '#6b6558', board: '#1f6fa8', fog: '#3c3b37',
    },
  };

  // ---------- scripts ----------
  const OPENER_EVENTS = [
    { type: 'overtake', at: 0.075, car: 'jul', target: 'mar', note: 'July takes the lead at the first opportunity' },
    { type: 'overtake', at: 0.205, car: 'oct', target: 'aug', note: 'October picks off August' },
    { type: 'crash',    at: 0.315, car: 'nov', target: '',     note: '' },
    { type: 'overtake', at: 0.455, car: 'mar', target: 'jul', note: 'March fights back into the lead' },
    { type: 'spin',     at: 0.605, car: 'apr', target: '',     note: 'April loses it under braking' },
    { type: 'overtake', at: 0.705, car: 'may', target: 'oct', note: 'May is through for the podium' },
    { type: 'overtake', at: 0.865, car: 'jul', target: 'mar', note: 'July snatches it back at the last corner' },
  ];

  TW.makeScript = function (preset) {
    const opener = {
      name: 'SEASON OPENER',
      finishOrder: ['jul', 'mar', 'oct', 'may', 'jan', 'aug', 'jun', 'dec', 'feb', 'sep', 'apr', 'nov'],
      events: OPENER_EVENTS.map(e => ({ ...e })),
    };
    if (preset === 'chaos') {
      return {
        name: 'FULL SEND',
        finishOrder: ['may', 'dec', 'mar', 'jun', 'sep', 'jan', 'jul', 'oct', 'feb', 'apr', 'nov', 'aug'],
        events: [
          { type: 'overtake', at: 0.055, car: 'may', target: 'mar', note: 'May steals the lead at lights out' },
          { type: 'crash',    at: 0.135, car: 'aug', target: '',     note: 'August is in the wall' },
          { type: 'crash',    at: 0.245, car: 'nov', target: '',     note: 'November out at speed' },
          { type: 'spin',     at: 0.345, car: 'jul', target: '',     note: 'July spins from third' },
          { type: 'crash',    at: 0.455, car: 'feb', target: '',     note: 'February joins the retirement list' },
          { type: 'spin',     at: 0.565, car: 'oct', target: '',     note: 'October runs wide and spins' },
          { type: 'crash',    at: 0.665, car: 'apr', target: '',     note: 'April is out — four cars gone' },
          { type: 'overtake', at: 0.775, car: 'dec', target: 'may', note: 'December takes the lead' },
          { type: 'overtake', at: 0.905, car: 'may', target: 'dec', note: 'May wins the drag race to the line' },
        ],
      };
    }
    if (preset === 'clean') {
      return {
        name: 'NO MERCY',
        finishOrder: ['jul', 'mar', 'oct', 'may', 'jan', 'aug', 'jun', 'dec', 'feb', 'sep', 'apr', 'nov'],
        events: [
          { type: 'overtake', at: 0.26, car: 'jul', target: 'mar', note: 'July sweeps into the lead' },
          { type: 'overtake', at: 0.58, car: 'mar', target: 'jul', note: 'March answers immediately' },
          { type: 'overtake', at: 0.84, car: 'jul', target: 'mar', note: 'July makes the winning move' },
        ],
      };
    }
    return opener;
  };

  TW.cloneScript = function (s) {
    return { name: s.name, finishOrder: [...s.finishOrder], events: s.events.map(e => ({ ...e })) };
  };

  TW.uid = function () {
    return 'e' + Math.random().toString(36).slice(2, 9);
  };

  TW.esc = function (str) {
    return String(str).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  };

  // ---------- sound ----------
  TW.Sound = {
    ctx: null, master: null, engineGain: null, engineOsc: null, engineOsc2: null,
    engineFilter: null, noiseGain: null, enabled: true, started: false,
    init() {
      if (this.ctx) { if (this.ctx.state === 'suspended') this.ctx.resume(); return; }
      try {
        const AC = window.AudioContext || window.webkitAudioContext;
        if (!AC) return;
        const ctx = (this.ctx = new AC());
        this.master = ctx.createGain();
        this.master.gain.value = this.enabled ? 0.5 : 0;
        this.master.connect(ctx.destination);

        this.engineFilter = ctx.createBiquadFilter();
        this.engineFilter.type = 'lowpass';
        this.engineFilter.frequency.value = 460;
        this.engineFilter.Q.value = 3;
        this.engineGain = ctx.createGain();
        this.engineGain.gain.value = 0;
        this.engineGain.connect(this.master);
        this.engineFilter.connect(this.engineGain);

        this.engineOsc = ctx.createOscillator();
        this.engineOsc.type = 'sawtooth';
        this.engineOsc.frequency.value = 52;
        this.engineOsc.connect(this.engineFilter);
        this.engineOsc2 = ctx.createOscillator();
        this.engineOsc2.type = 'square';
        this.engineOsc2.frequency.value = 79;
        this.engineOsc2.detune.value = 7;
        this.engineOsc2.connect(this.engineFilter);
        this.engineOsc.start(); this.engineOsc2.start();

        // crowd / wind
        const len = ctx.sampleRate * 2;
        const buf = ctx.createBuffer(1, len, ctx.sampleRate);
        const data = buf.getChannelData(0);
        for (let i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;
        const noise = ctx.createBufferSource();
        noise.buffer = buf; noise.loop = true;
        const bp = ctx.createBiquadFilter();
        bp.type = 'bandpass'; bp.frequency.value = 420; bp.Q.value = 0.7;
        this.noiseGain = ctx.createGain();
        this.noiseGain.gain.value = 0;
        noise.connect(bp); bp.connect(this.noiseGain); this.noiseGain.connect(this.master);
        noise.start();
        this.started = true;
      } catch (e) { /* audio is a bonus */ }
    },
    setEnabled(on) {
      this.enabled = on;
      if (this.master) this.master.gain.value = on ? 0.5 : 0;
      if (on) this.init();
    },
    engine(active, intensity = 0) {
      if (!this.ctx) return;
      const t = this.ctx.currentTime;
      const gain = active ? 0.035 : 0;
      this.engineGain.gain.setTargetAtTime(gain, t, 0.25);
      this.engineFilter.frequency.setTargetAtTime(300 + intensity * 620, t, 0.2);
      this.engineOsc.frequency.setTargetAtTime(48 + intensity * 44, t, 0.2);
      this.engineOsc2.frequency.setTargetAtTime(72 + intensity * 66, t, 0.2);
      if (this.noiseGain) this.noiseGain.gain.setTargetAtTime(active ? 0.012 : 0, t, 0.4);
    },
    beep(freq = 520, dur = 0.1, type = 'square', vol = 0.05) {
      if (!this.ctx || !this.enabled) return;
      const t = this.ctx.currentTime;
      const o = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      o.type = type; o.frequency.value = freq;
      g.gain.setValueAtTime(0, t);
      g.gain.linearRampToValueAtTime(vol, t + 0.008);
      g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
      o.connect(g); g.connect(this.master);
      o.start(t); o.stop(t + dur + 0.02);
    },
    crash() {
      if (!this.ctx || !this.enabled) return;
      const ctx = this.ctx, t = ctx.currentTime;
      const len = ctx.sampleRate * 0.7;
      const buf = ctx.createBuffer(1, len, ctx.sampleRate);
      const d = buf.getChannelData(0);
      for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, 2);
      const src = ctx.createBufferSource(); src.buffer = buf;
      const f = ctx.createBiquadFilter(); f.type = 'lowpass';
      f.frequency.setValueAtTime(1800, t); f.frequency.exponentialRampToValueAtTime(180, t + 0.6);
      const g = ctx.createGain(); g.gain.value = 0.32;
      src.connect(f); f.connect(g); g.connect(this.master);
      src.start(t);
      this.beep(90, 0.4, 'sawtooth', 0.08);
    },
    cheer() {
      if (!this.ctx || !this.enabled) return;
      const ctx = this.ctx, t = ctx.currentTime;
      const len = ctx.sampleRate * 1.6;
      const buf = ctx.createBuffer(1, len, ctx.sampleRate);
      const d = buf.getChannelData(0);
      for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * Math.min(1, i / 8000) * (1 - i / len);
      const src = ctx.createBufferSource(); src.buffer = buf;
      const f = ctx.createBiquadFilter(); f.type = 'bandpass'; f.frequency.value = 900; f.Q.value = 0.5;
      const g = ctx.createGain(); g.gain.value = 0.14;
      src.connect(f); f.connect(g); g.connect(this.master);
      src.start(t);
    },
  };
})();
