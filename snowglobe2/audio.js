'use strict';
/* audio.js —— 全部 Web Audio 实时合成：原创八音盒华尔兹伴奏 + 暖光爬上树时一路升高的八音盒旋律 + 各种音效 */

const Sound = (() => {
  let ctx = null, master, bus, wet, noiseBuf, muted = false, timer = 0, level = 0;
  let nextBar = 0, bar = 0;
  const mtof = (m) => 440 * Math.pow(2, (m - 69) / 12);
  const CHORDS = [[60, 64, 67], [57, 60, 64], [53, 57, 60], [55, 59, 62], [60, 64, 67], [52, 55, 59], [53, 57, 60], [55, 59, 62]];
  const EIGHTH = 60 / 72 / 2;

  function init() {
    if (ctx) { if (ctx.state !== 'running') ctx.resume(); return; }
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    ctx = new AC();
    master = ctx.createGain(); master.gain.value = muted ? 0 : 0.85;
    const comp = ctx.createDynamicsCompressor(); comp.threshold.value = -16; comp.ratio.value = 3;
    master.connect(comp); comp.connect(ctx.destination);
    bus = ctx.createGain(); bus.connect(master);
    // 混响：程序生成的衰减噪声脉冲
    const len = ctx.sampleRate * 2.8, ir = ctx.createBuffer(2, len, ctx.sampleRate);
    for (let ch = 0; ch < 2; ch++) {
      const d = ir.getChannelData(ch);
      for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, 2.6);
    }
    const conv = ctx.createConvolver(); conv.buffer = ir;
    wet = ctx.createGain(); wet.gain.value = 0.42;
    bus.connect(conv); conv.connect(wet); wet.connect(master);
    noiseBuf = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate);
    const nd = noiseBuf.getChannelData(0);
    for (let i = 0; i < nd.length; i++) nd[i] = Math.random() * 2 - 1;
    document.addEventListener('visibilitychange', () => {
      if (!ctx) return;
      if (document.hidden) ctx.suspend(); else if (!muted) ctx.resume();
    });
  }
  const now = () => (ctx ? ctx.currentTime : 0);

  /* 八音盒音色：基频 + 略失谐泛音，快起慢衰 */
  function bell(m, when = now(), vol = 0.2, dur = 1.6, bright = 1) {
    if (!ctx) return;
    const f = mtof(m), g = ctx.createGain();
    g.gain.setValueAtTime(0, when);
    g.gain.linearRampToValueAtTime(vol, when + 0.004);
    g.gain.exponentialRampToValueAtTime(0.0008, when + dur);
    g.connect(bus);
    [[1, 1], [2, 0.32 * bright], [3.01, 0.12 * bright], [4.2, 0.05 * bright]].forEach(([k, a]) => {
      const o = ctx.createOscillator(), og = ctx.createGain();
      o.type = 'sine'; o.frequency.value = f * k; og.gain.value = a;
      o.connect(og); og.connect(g); o.start(when); o.stop(when + dur + 0.05);
    });
  }
  function pad(notes, when, dur, vol) {
    if (!ctx) return;
    const g = ctx.createGain(), lp = ctx.createBiquadFilter();
    lp.type = 'lowpass'; lp.frequency.value = 1200;
    g.gain.setValueAtTime(0, when);
    g.gain.linearRampToValueAtTime(vol, when + dur * 0.35);
    g.gain.linearRampToValueAtTime(0, when + dur);
    g.connect(lp); lp.connect(bus);
    notes.forEach((m, i) => {
      for (const det of [-6, 6]) {
        const o = ctx.createOscillator(); o.type = i === 0 ? 'triangle' : 'sine';
        o.frequency.value = mtof(m); o.detune.value = det;
        o.connect(g); o.start(when); o.stop(when + dur + 0.1);
      }
    });
  }
  function noise(when, dur, vol, f0, f1, q = 1.2, type = 'bandpass') {
    if (!ctx) return;
    const s = ctx.createBufferSource(); s.buffer = noiseBuf; s.loop = true;
    const bp = ctx.createBiquadFilter(); bp.type = type; bp.Q.value = q;
    bp.frequency.setValueAtTime(f0, when); bp.frequency.exponentialRampToValueAtTime(Math.max(40, f1), when + dur);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0, when); g.gain.linearRampToValueAtTime(vol, when + dur * 0.3); g.gain.linearRampToValueAtTime(0, when + dur);
    s.connect(bp); bp.connect(g); g.connect(bus);
    s.start(when, Math.random()); s.stop(when + dur + 0.05);
  }

  function schedule() {
    if (!ctx) return;
    while (nextBar < ctx.currentTime + 0.3) {
      const ch = CHORDS[bar % CHORDS.length], t0 = nextBar;
      const arp = [ch[0], ch[1], ch[2], ch[0] + 12, ch[2], ch[1]];
      arp.forEach((m, i) => bell(m + 12, t0 + i * EIGHTH, i === 0 ? 0.075 : 0.05, 1.5, 0.8));
      if (level >= 1) {
        pad(ch, t0, EIGHTH * 6 + 0.4, 0.028);
        bell(ch[0] - 12, t0, 0.06, 2.2, 0.3);
      }
      if (level >= 2) {
        for (let i = 0; i < 6; i++) if (Math.random() < 0.3) bell(ch[i % 3] + 24, t0 + i * EIGHTH, 0.04, 1.2, 1);
        noise(t0, 0.25, 0.012, 8000, 9000, 2, 'highpass');
        noise(t0 + EIGHTH * 3, 0.25, 0.01, 8000, 9000, 2, 'highpass');
      }
      nextBar += EIGHTH * 6; bar++;
    }
  }
  function music(on) {
    if (!ctx) return;
    clearInterval(timer);
    if (on) { nextBar = Math.max(nextBar, ctx.currentTime + 0.1); timer = setInterval(schedule, 60); schedule(); }
  }
  function setLevel(l) { level = l; }

  const PENTA = [72, 74, 76, 79, 81, 84, 86, 88, 91, 93, 96];
  let lastTink = 0;
  return {
    init, music, setLevel,
    get ready() { return !!ctx; },
    get muted() { return muted; },
    setMuted(m) {
      muted = m;
      if (!ctx) return;
      master.gain.setTargetAtTime(m ? 0 : 0.85, ctx.currentTime, 0.08);
      if (!m && ctx.state !== 'running') ctx.resume();
    },
    /* 暖光爬树：第 k 个音（一句慢慢升起来的五声音阶旋律），爬到树顶正好落在主音上 */
    rise(k) {
      const RISE = [60, 62, 64, 67, 69, 72, 74, 76, 79, 81, 84, 86, 88, 91];
      const t = now(), m = RISE[Math.max(0, Math.min(RISE.length - 1, k))];
      bell(m + 12, t, 0.12, 2.6, 0.85); if (m + 24 <= 103) bell(m + 24, t + 0.015, 0.028, 1.5, 0.5);
      if (k % 4 === 0) bell(m, t, 0.05, 3, 0.25);
    },
    /* 星星被点亮：一串向上的高音 + 一团和声 */
    ignite() {
      const t = now();
      [84, 88, 91, 96, 100, 103, 108].forEach((m, i) => bell(m, t + i * 0.055, 0.07, 2.8, 1.2));
      pad([60, 64, 67, 71, 74], t + 0.05, 4.5, 0.05);
      noise(t, 1.4, 0.05, 2400, 9000, 0.6);
      bell(48, t, 0.11, 4.5, 0.3);
    },
    /* 指尖擦过起雾的玻璃：很轻的一声“吱” */
    wipe(v) {
      const t = now(); if (t - lastTink < 0.07) return; lastTink = t;
      noise(t, 0.22, Math.min(0.045, 0.01 + v * 0.00003), 2600, 3400, 3.5);
    },
    chime(vol = 0.12) { bell(PENTA[(Math.random() * PENTA.length) | 0] + 12, now(), vol, 1.4); },
    tick() { bell(PENTA[(Math.random() * 6) | 0] + 12, now(), 0.045, 0.7, 0.5); },
    tinkle(e) {
      const t = now(); if (t - lastTink < 0.06) return; lastTink = t;
      bell(PENTA[(Math.random() * PENTA.length) | 0] + 12, t, Math.min(0.12, 0.03 + e * 0.05), 0.9, 1.2);
      noise(t, 0.35, Math.min(0.05, e * 0.03), 600, 1800, 0.8);
    },
    whoosh(dur = 1.2, vol = 0.12, f0 = 300, f1 = 2400) { noise(now(), dur, vol, f0, f1, 0.9); },
    swish(v) { noise(now(), 0.3, Math.min(0.06, v), 1800, 4200, 0.7); },
    glass() {
      const t = now();
      [96, 100, 103, 108].forEach((m, i) => bell(m, t + i * 0.05, 0.07, 1.6, 1.3));
      noise(t, 0.8, 0.07, 2000, 7000, 0.6);
    },
    grow() {
      const t = now();
      [60, 64, 67, 72, 76, 79, 84].forEach((m, i) => bell(m + 12, t + i * 0.32, 0.09, 2.2));
      noise(t, 3.2, 0.05, 500, 3000, 0.6);
    },
    bloom() {
      const t = now();
      PENTA.concat([98, 100]).forEach((m, i) => bell(m, t + i * 0.08, 0.08, 2.4, 1.2));
      pad([60, 64, 67, 72], t + 0.1, 4.5, 0.06);
      noise(t, 1.6, 0.07, 400, 6000, 0.5);
      bell(48, t, 0.12, 4, 0.4);
    },
    pop() {
      const t = now();
      noise(t, 0.18, 0.14, 900, 300, 1.5);
      [79, 84, 88].forEach((m, i) => bell(m, t + 0.05 + i * 0.07, 0.1, 1.2));
    },
    boop() {
      if (!ctx) return;
      const t = now(), o = ctx.createOscillator(), g = ctx.createGain();
      o.type = 'sine'; o.frequency.setValueAtTime(420, t); o.frequency.exponentialRampToValueAtTime(820, t + 0.12);
      g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(0.14, t + 0.01); g.gain.exponentialRampToValueAtTime(0.001, t + 0.3);
      o.connect(g); g.connect(bus); o.start(t); o.stop(t + 0.35);
      bell(84, t + 0.1, 0.06, 0.8);
    },
    /* —— 冰湖与小镇 —— */
    lantern(i = 0) { // 每盏灯一个上行的音，像一句慢慢升起来的旋律
      const t = now(), m = [67, 71, 74, 79, 83][i % 5];
      bell(m, t, 0.16, 2.6, 1); bell(m + 12, t + 0.05, 0.05, 1.8, 0.8); bell(m - 12, t, 0.05, 3, 0.3);
      noise(t, 0.6, 0.035, 300, 1100, 0.7);
    },
    star() { const t = now(); [96, 103, 108].forEach((m, i) => bell(m, t + 0.2 + i * 0.07, 0.045, 1.8, 1.2)); },
    constellation() {
      const t = now();
      [67, 71, 74, 79, 83, 86, 91].forEach((m, i) => bell(m, t + i * 0.11, 0.08, 2.6, 1.1));
      pad([55, 59, 62, 67], t, 5, 0.055);
      noise(t, 2, 0.035, 600, 5000, 0.5);
    },
    ice() { // 冰面“唱歌”：一声快速下滑的哨音，后面跟一个更轻的回声
      if (!ctx) return;
      const t = now();
      for (const [d, v, f0] of [[0, 0.07, 2400 + Math.random() * 900], [0.09, 0.03, 1700 + Math.random() * 600]]) {
        const o = ctx.createOscillator(), g = ctx.createGain();
        o.type = 'sine'; o.frequency.setValueAtTime(f0, t + d); o.frequency.exponentialRampToValueAtTime(320, t + d + 0.55);
        g.gain.setValueAtTime(0, t + d); g.gain.linearRampToValueAtTime(v, t + d + 0.006); g.gain.exponentialRampToValueAtTime(0.0008, t + d + 0.65);
        o.connect(g); g.connect(bus); o.start(t + d); o.stop(t + d + 0.7);
      }
    },
    bubbles() { const t = now(); for (let i = 0; i < 5; i++) bell(84 + ((Math.random() * 10) | 0), t + i * 0.07, 0.04, 0.35, 0.4); },
    hop() {
      if (!ctx) return;
      const t = now(), o = ctx.createOscillator(), g = ctx.createGain();
      o.type = 'sine'; o.frequency.setValueAtTime(520, t); o.frequency.exponentialRampToValueAtTime(980, t + 0.1);
      g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(0.07, t + 0.01); g.gain.exponentialRampToValueAtTime(0.001, t + 0.2);
      o.connect(g); g.connect(bus); o.start(t); o.stop(t + 0.25);
    },
    meteor() {
      const t = now();
      noise(t, 1.1, 0.05, 6000, 1400, 0.8);
      [100, 98, 96, 93, 91].forEach((m, i) => bell(m, t + 0.1 + i * 0.08, 0.04, 1.4, 1.2));
    },
    warm() { // 邮局亮灯：一团暖和的和弦
      const t = now();
      pad([60, 64, 67, 71], t, 4.2, 0.07);
      [72, 76, 79, 84, 88].forEach((m, i) => bell(m, t + 0.1 + i * 0.12, 0.08, 2.2));
      noise(t, 1.2, 0.045, 200, 900, 0.6);
    },
    doorbell() { const t = now(); bell(88, t, 0.09, 1.4, 1.3); bell(84, t + 0.18, 0.08, 1.6, 1.3); },
    stamp() {
      if (!ctx) return;
      const t = now();
      noise(t, 0.14, 0.22, 260, 110, 1.0, 'lowpass');
      noise(t + 0.02, 0.25, 0.035, 3000, 6000, 0.8);
      bell(55, t, 0.07, 0.5, 0.2);
      bell(91, t + 0.12, 0.05, 1.2, 1);
    },
    meow() {
      if (!ctx) return;
      const t = now(), o = ctx.createOscillator(), bp = ctx.createBiquadFilter(), g = ctx.createGain(), lfo = ctx.createOscillator(), lg = ctx.createGain();
      o.type = 'sawtooth';
      o.frequency.setValueAtTime(560, t); o.frequency.linearRampToValueAtTime(880, t + 0.14); o.frequency.exponentialRampToValueAtTime(520, t + 0.55);
      lfo.frequency.value = 7; lg.gain.value = 14; lfo.connect(lg); lg.connect(o.frequency);
      bp.type = 'bandpass'; bp.Q.value = 3;
      bp.frequency.setValueAtTime(1100, t); bp.frequency.linearRampToValueAtTime(1800, t + 0.15); bp.frequency.linearRampToValueAtTime(900, t + 0.55);
      g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(0.11, t + 0.05); g.gain.setValueAtTime(0.1, t + 0.35); g.gain.exponentialRampToValueAtTime(0.001, t + 0.6);
      o.connect(bp); bp.connect(g); g.connect(bus);
      o.start(t); lfo.start(t); o.stop(t + 0.62); lfo.stop(t + 0.62);
    },
  };
})();
