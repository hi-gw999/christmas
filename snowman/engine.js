/* engine.js —— 放映引擎
   画布与虚拟坐标（高 800）、时间与补间、指针输入、字幕/提示/标题卡、雪、粒子、声音（八音盒 + 风声 + 音效）、场景切换。
   场景脚本用 async/await 写剧情；切场景时清空计时器，旧剧情的 await 会自然停住。 */
window.E = (() => {
  'use strict';
  const $ = (id) => document.getElementById(id);
  const TAU = Math.PI * 2;
  const RM = !!(window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches);
  const cv = $('stage');
  const ctx = cv.getContext('2d');
  const view = { w: 800, h: 800, s: 1, dpr: 1, portrait: false };
  const data = { to: '亲爱的你', from: '一个记挂你的人', msg: '' };
  const ORDER = ['title', 'build', 'letter', 'storm', 'stars', 'window', 'finale'];
  const scenes = {};
  let scene = null, sceneName = '', goToken = 0;
  let T = 0, last = performance.now();
  let timers = [], tweens = [];
  let fade = 1, fadeFrom = 1, fadeGoal = 1, fadeDur = 0, fadeT = 0, fadeRes = null;
  let shakeAmt = 0, vignette = null, grainPat = null;

  /* ---------------- 尺寸 ---------------- */
  function resize() {
    view.dpr = Math.min(2, window.devicePixelRatio || 1);
    const W = window.innerWidth, H = window.innerHeight;
    cv.width = Math.round(W * view.dpr);
    cv.height = Math.round(H * view.dpr);
    view.s = H / 800;
    view.w = W / view.s;
    view.portrait = W < H;
    vignette = null;
    if (scene && scene.resize) scene.resize();
  }

  /* ---------------- 时间与补间 ---------------- */
  const EASE = {
    linear: (u) => u,
    in: (u) => u * u * u,
    out: (u) => 1 - Math.pow(1 - u, 3),
    inOut: (u) => (u < 0.5 ? 4 * u * u * u : 1 - Math.pow(-2 * u + 2, 3) / 2),
    back: (u) => { const c = 1.70158, c3 = c + 1; return 1 + c3 * Math.pow(u - 1, 3) + c * Math.pow(u - 1, 2); }
  };
  function wait(sec) { return new Promise((res) => timers.push({ at: T + sec, fn: res })); }
  function tween(obj, key, to, dur, ease) {
    return new Promise((res) => tweens.push({ obj, key, from: obj[key], to, dur: Math.max(0.001, dur), t: 0, ease: EASE[ease || 'inOut'], res }));
  }
  function fadeTo(a, dur) {
    return new Promise((res) => {
      if (fadeRes) { const r = fadeRes; fadeRes = null; r(); }
      fadeFrom = fade; fadeGoal = a; fadeDur = Math.max(0.01, dur); fadeT = 0; fadeRes = res;
    });
  }

  /* ---------------- 字幕 / 提示 / 时钟 / 进度 / 标题卡 ---------------- */
  const subEl = $('sub'), hintEl = $('hint');
  let lineSkip = null;
  function say(text, dur) {
    return new Promise((res) => {
      subEl.textContent = text;
      subEl.classList.add('show');
      const d = dur || Math.min(6.5, 1.6 + Array.from(text).length * 0.14);
      let done = false;
      const finish = () => {
        if (done) return;
        done = true;
        if (lineSkip === finish) lineSkip = null;
        subEl.classList.remove('show');
        timers.push({ at: T + 0.4, fn: res });
      };
      lineSkip = finish;
      timers.push({ at: T + d, fn: finish });
    });
  }
  async function lines(arr) { for (const l of arr) await say(l); }
  function skipLine() { if (lineSkip) lineSkip(); }
  function hint(text) {
    if (text) { hintEl.textContent = text; hintEl.classList.add('show'); }
    else hintEl.classList.remove('show');
  }
  const clockEl = $('clock'), clockTime = $('clockTime');
  function clock(text) {
    if (!text) { clockEl.classList.remove('show'); return; }
    clockTime.textContent = text;
    clockEl.classList.add('show');
    clockEl.classList.toggle('midnight', text === '24:00');
  }
  const jEl = $('journey'), jFill = $('journeyFill'), jDot = $('journeyDot');
  function journey(v) {
    if (v == null) { jEl.classList.remove('show'); return; }
    jEl.classList.add('show');
    const p = (Math.max(0, Math.min(1, v)) * 100).toFixed(1) + '%';
    jFill.style.width = p;
    jDot.style.left = p;
  }
  const chEl = $('chapter');
  async function chapter(no, title) {
    $('chapterNo').textContent = no;
    $('chapterTitle').textContent = title;
    chEl.classList.add('show');
    await wait(RM ? 1.6 : 2.6);
    chEl.classList.remove('show');
  }
  function show(id, on) { $(id).classList.toggle('show', on !== false); }
  function waitTap(el, maxSec) {
    return new Promise((res) => {
      let done = false;
      const fin = () => { if (done) return; done = true; el.removeEventListener('click', fin); res(); };
      el.addEventListener('click', fin);
      if (maxSec) timers.push({ at: T + maxSec, fn: fin });
    });
  }
  const toastEl = $('toast');
  let toastTimer = 0;
  function toast(msg, ms) {
    toastEl.textContent = msg;
    toastEl.classList.add('show');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => toastEl.classList.remove('show'), ms || 2600);
  }
  function shake(a) { shakeAmt = Math.max(shakeAmt, RM ? a * 0.3 : a); }
  function film(on) { document.body.classList.toggle('film', !!on); }

  /* ---------------- 雪 ---------------- */
  const Snow = (() => {
    const DEF = { density: 1, wind: 0.15, gust: 0, color: '#eef1ff', streak: 0, goldChance: 0 };
    const cfg = Object.assign({}, DEF);
    let flakes = [];
    function make(top) {
      const z = Math.random();
      return {
        x: Math.random() * (view.w + 60) - 30, y: top ? -10 - Math.random() * 80 : Math.random() * 800,
        z, r: 0.7 + z * z * 3.4, vy: 22 + z * 62, ph: Math.random() * TAU, sw: 4 + Math.random() * 12,
        gold: cfg.goldChance > 0 && Math.random() < cfg.goldChance
      };
    }
    function target() { return Math.round(Math.min(720, view.w * 0.17 * cfg.density * (RM ? 0.5 : 1))); }
    function fill() { flakes = []; const n = target(); for (let i = 0; i < n; i++) flakes.push(make(false)); }
    function set(o) { Object.assign(cfg, DEF, o || {}); }
    function update(dt) {
      const tgt = target();
      for (let i = 0; i < 10 && flakes.length < tgt; i++) flakes.push(make(true));
      const wind = cfg.wind + cfg.gust;
      for (let i = flakes.length - 1; i >= 0; i--) {
        const f = flakes[i];
        f.y += f.vy * dt * (1 + Math.abs(cfg.gust) * 0.4);
        f.x += (Math.sin(T * 1.2 + f.ph) * f.sw + wind * (40 + f.z * 170)) * dt;
        if (f.x < -40) f.x += view.w + 80; else if (f.x > view.w + 40) f.x -= view.w + 80;
        if (f.y > 815) {
          if (flakes.length > tgt) { flakes.splice(i, 1); continue; }
          f.y = -10; f.x = Math.random() * view.w;
          f.gold = cfg.goldChance > 0 && Math.random() < cfg.goldChance;
        }
      }
    }
    function draw(c, front) {
      const wind = cfg.wind + cfg.gust;
      c.lineCap = 'round';
      for (const f of flakes) {
        if ((f.z >= 0.62) !== !!front) continue;
        c.globalAlpha = 0.3 + f.z * 0.6;
        const col = f.gold ? '#ffe29a' : cfg.color;
        if (cfg.streak > 0.05) {
          c.strokeStyle = col; c.lineWidth = f.r;
          c.beginPath(); c.moveTo(f.x, f.y);
          c.lineTo(f.x - wind * (40 + f.z * 170) * 0.07 * cfg.streak, f.y - f.vy * 0.05);
          c.stroke();
        } else {
          c.fillStyle = col;
          c.beginPath(); c.arc(f.x, f.y, f.r, 0, TAU); c.fill();
        }
      }
      c.globalAlpha = 1;
    }
    return { cfg, set, fill, update, draw };
  })();

  /* ---------------- 粒子 ---------------- */
  const fx = [];
  const PAL = ['#ffe29a', '#ff9be3', '#9af3ff', '#ffffff'];
  function burst(x, y, n, o) {
    o = o || {};
    const cnt = RM ? Math.ceil(n / 2) : n;
    for (let i = 0; i < cnt; i++) {
      const a = Math.random() * TAU, sp = (o.speed || 150) * (0.35 + Math.random() * 0.75), life = (o.life || 1.1) * (0.7 + Math.random() * 0.6);
      const cols = o.colors || PAL;
      fx.push({ x, y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp - (o.up == null ? 40 : o.up), life, max: life, r: (o.size || 2.4) * (0.6 + Math.random() * 0.8), star: Math.random() < 0.4, c: cols[(Math.random() * cols.length) | 0], g: o.g == null ? 90 : o.g });
    }
  }
  function updateFx(dt) {
    for (let i = fx.length - 1; i >= 0; i--) {
      const p = fx[i];
      p.life -= dt;
      if (p.life <= 0) { fx.splice(i, 1); continue; }
      p.vy += p.g * dt;
      p.vx *= Math.pow(0.4, dt); p.vy *= Math.pow(0.6, dt);
      p.x += p.vx * dt; p.y += p.vy * dt;
    }
  }
  function drawFx(c) {
    for (const p of fx) {
      c.globalAlpha = Math.max(0, p.life / p.max);
      if (p.star) Art.star4(c, p.x, p.y, p.r * 2.4, p.c);
      else { c.fillStyle = p.c; c.beginPath(); c.arc(p.x, p.y, p.r, 0, TAU); c.fill(); }
    }
    c.globalAlpha = 1;
  }

  /* ---------------- 声音 ---------------- */
  const Au = (() => {
    let ac = null, master, sfxBus, musicBus, noise, windG, windF, rollG, rollF;
    let muted = false, pendingMusic = null, pendingWind = 0, musicGain = null, musicName = null, musicTimer = 0;
    const SONGS = {};
    (function buildSongs() {
      const CH = [[392, 493.88, 587.33, 783.99], [329.63, 392, 493.88, 659.25], [261.63, 329.63, 392, 523.25], [293.66, 369.99, 440, 587.33],
        [261.63, 329.63, 392, 523.25], [392, 493.88, 587.33, 783.99], [220, 261.63, 329.63, 440], [293.66, 369.99, 440, 587.33]];
      const TOP = [987.77, 783.99, 659.25, 739.99, 659.25, 587.33, 523.25, 587.33];
      const PAT = [0, 1, 2, 3, 2, 1];
      const ev = [];
      CH.forEach((ch, b) => { PAT.forEach((n, i) => ev.push([b * 6 + i, ch[n], 0.026, 1.2])); ev.push([b * 6, TOP[b], 0.04, 2.4]); });
      SONGS.lullaby = { beat: 0.3, len: 48, events: ev };
      /* We Wish You a Merry Christmas（英国传统颂歌，3/4 拍） */
      const N = { G3: 196, A3: 220, B3: 246.94, C4: 261.63, D4: 293.66, D5: 587.33, E5: 659.25, Fs5: 739.99, G5: 783.99, A5: 880, B5: 987.77, C6: 1046.5 };
      const MEL = [['D5', 1], ['G5', 1], ['G5', .5], ['A5', .5], ['G5', .5], ['Fs5', .5], ['E5', 1], ['E5', 1], ['E5', 1],
        ['A5', 1], ['A5', .5], ['B5', .5], ['A5', .5], ['G5', .5], ['Fs5', 1], ['D5', 1], ['D5', 1],
        ['B5', 1], ['B5', .5], ['C6', .5], ['B5', .5], ['A5', .5], ['G5', 1], ['E5', 1], ['D5', .5], ['D5', .5],
        ['E5', 1], ['A5', 1], ['Fs5', 1], ['G5', 3]];
      const ev2 = [];
      let t = 0;
      MEL.forEach(([n, b]) => { ev2.push([t, N[n], 0.055, 1.5]); t += b; });
      ['G3', 'C4', 'A3', 'D4', 'B3', 'C4', 'D4', 'G3'].forEach((n, i) => ev2.push([1 + 3 * i, N[n], 0.035, 2.4]));
      SONGS.carol = { beat: 0.4, len: 27, events: ev2 };
    })();

    function init() {
      if (ac) { if (ac.state === 'suspended') ac.resume(); return; }
      const C = window.AudioContext || window.webkitAudioContext;
      if (!C) return;
      try {
        ac = new C();
        master = ac.createGain(); master.gain.value = muted ? 0 : 1; master.connect(ac.destination);
        sfxBus = ac.createGain(); sfxBus.gain.value = 0.9; sfxBus.connect(master);
        musicBus = ac.createGain(); musicBus.gain.value = 0.8; musicBus.connect(master);
        noise = ac.createBuffer(1, ac.sampleRate * 2, ac.sampleRate);
        const d = noise.getChannelData(0);
        for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
        const ws = ac.createBufferSource(); ws.buffer = noise; ws.loop = true;
        windF = ac.createBiquadFilter(); windF.type = 'bandpass'; windF.frequency.value = 400; windF.Q.value = 0.6;
        windG = ac.createGain(); windG.gain.value = 0;
        ws.connect(windF); windF.connect(windG); windG.connect(master); ws.start();
        const rs = ac.createBufferSource(); rs.buffer = noise; rs.loop = true;
        rollF = ac.createBiquadFilter(); rollF.type = 'lowpass'; rollF.frequency.value = 700;
        rollG = ac.createGain(); rollG.gain.value = 0;
        rs.connect(rollF); rollF.connect(rollG); rollG.connect(sfxBus); rs.start();
        wind(pendingWind);
        if (pendingMusic) music(pendingMusic);
      } catch (e) { ac = null; }
    }
    const now = () => (ac ? ac.currentTime : 0);
    function pluck(freq, when, peak, decay, bus) {
      if (!ac) return;
      [[1, 1, 1], [2, 0.3, 0.45], [3, 0.08, 0.3]].forEach(([h, amp, dk]) => {
        const o = ac.createOscillator(), g = ac.createGain();
        o.type = 'sine'; o.frequency.value = freq * h;
        g.gain.setValueAtTime(0.0001, when);
        g.gain.exponentialRampToValueAtTime(peak * amp, when + 0.008);
        g.gain.exponentialRampToValueAtTime(0.0001, when + decay * dk);
        o.connect(g); g.connect(bus || sfxBus);
        o.start(when); o.stop(when + decay * dk + 0.05);
      });
    }
    function tone(f0, f1, dur, peak) {
      if (!ac) return;
      const o = ac.createOscillator(), g = ac.createGain(), t = now();
      o.type = 'sine';
      o.frequency.setValueAtTime(f0, t); o.frequency.exponentialRampToValueAtTime(f1, t + dur);
      g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(peak, t + 0.01); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
      o.connect(g); g.connect(sfxBus); o.start(t); o.stop(t + dur + 0.05);
    }
    function noiseHit(dur, freq, q, peak, sweepTo) {
      if (!ac) return;
      const s = ac.createBufferSource(); s.buffer = noise;
      const f = ac.createBiquadFilter(); f.type = 'bandpass'; f.frequency.value = freq; f.Q.value = q;
      const g = ac.createGain(), t = now();
      g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(peak, t + dur * 0.3); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
      if (sweepTo) f.frequency.exponentialRampToValueAtTime(sweepTo, t + dur);
      s.connect(f); f.connect(g); g.connect(sfxBus);
      s.start(t, Math.random() * 1.2); s.stop(t + dur + 0.05);
    }
    const PENTA = [392, 440, 493.88, 587.33, 659.25, 783.99, 880, 987.77, 1174.66, 1318.51, 1567.98, 1760];
    const sfx = {
      chime(i) { if (!ac) return; const f = i == null ? PENTA[5 + ((Math.random() * 5) | 0)] : PENTA[Math.max(0, Math.min(PENTA.length - 1, i))]; pluck(f, now() + 0.01, 0.06, 1.4); },
      magic() { if (!ac) return; [5, 6, 7, 8, 9, 10, 11].forEach((n, i) => pluck(PENTA[n], now() + 0.02 + i * 0.07, 0.045, 1.4)); },
      pop() { tone(560, 170, 0.16, 0.14); },
      whoosh() { noiseHit(1.5, 450, 0.7, 0.4, 1500); },
      knock() { tone(160, 60, 0.18, 0.45); noiseHit(0.07, 1800, 1, 0.1); },
      paper() { noiseHit(0.32, 3200, 0.9, 0.08); },
      bell() {
        if (!ac) return;
        const t = now();
        [[1, 0.13, 4.5], [2, 0.06, 3.2], [2.4, 0.05, 2.6], [3, 0.04, 2], [4.2, 0.03, 1.4], [0.5, 0.07, 5]].forEach(([m, p, d]) => {
          const o = ac.createOscillator(), g = ac.createGain();
          o.type = 'sine'; o.frequency.value = 330 * m;
          g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(p, t + 0.01); g.gain.exponentialRampToValueAtTime(0.0001, t + d);
          o.connect(g); g.connect(sfxBus); o.start(t); o.stop(t + d + 0.05);
        });
      }
    };
    function wind(level) {
      pendingWind = level;
      if (!ac) return;
      windG.gain.setTargetAtTime(level * 0.22, ac.currentTime, 0.5);
      windF.frequency.setTargetAtTime(260 + level * 900, ac.currentTime, 0.5);
    }
    function roll(level, freq) {
      if (!ac) return;
      rollG.gain.setTargetAtTime(Math.min(1, level) * 0.14, ac.currentTime, 0.05);
      if (freq) rollF.frequency.setTargetAtTime(freq, ac.currentTime, 0.05);
    }
    function music(name) {
      pendingMusic = name;
      if (!ac) return;
      if (musicName === name && musicGain) return;
      clearTimeout(musicTimer);
      if (musicGain) { const g = musicGain; g.gain.setTargetAtTime(0.0001, ac.currentTime, 0.5); setTimeout(() => g.disconnect(), 3000); musicGain = null; }
      musicName = name;
      if (!name) return;
      const song = SONGS[name], g = ac.createGain();
      g.connect(musicBus);
      musicGain = g;
      const loop = (t0) => {
        if (musicGain !== g) return;
        song.events.forEach(([b, f, p, d]) => pluck(f, t0 + b * song.beat, p, d, g));
        const next = t0 + song.len * song.beat;
        musicTimer = setTimeout(() => loop(Math.max(next, ac.currentTime + 0.05)), Math.max(0, (next - ac.currentTime - 0.8) * 1000));
      };
      loop(ac.currentTime + 0.15);
    }
    function mute(on) {
      muted = on;
      if (ac) master.gain.setTargetAtTime(on ? 0 : 1, ac.currentTime, 0.05);
    }
    return { init, sfx, wind, roll, music, mute, get muted() { return muted; } };
  })();

  /* ---------------- 输入 ---------------- */
  const ptr = { x: 0, y: 0, px: 0, py: 0, down: false };
  function setPos(e) { ptr.px = ptr.x; ptr.py = ptr.y; ptr.x = e.clientX / view.s; ptr.y = e.clientY / view.s; }
  cv.addEventListener('pointerdown', (e) => {
    Au.init();
    setPos(e); ptr.px = ptr.x; ptr.py = ptr.y; ptr.down = true;
    try { cv.setPointerCapture(e.pointerId); } catch (err) { /* 忽略 */ }
    if (scene && scene.interactive && scene.down) scene.down(ptr);
    else skipLine();
  });
  cv.addEventListener('pointermove', (e) => {
    setPos(e);
    if (scene && scene.interactive && scene.move) scene.move(ptr);
  });
  const up = () => {
    if (!ptr.down) return;
    ptr.down = false;
    if (scene && scene.up) scene.up(ptr);
  };
  cv.addEventListener('pointerup', up);
  cv.addEventListener('pointercancel', up);
  window.addEventListener('blur', up);
  /* 键盘：空格 / 回车 = 点一下（长按空格 = 按住） */
  window.addEventListener('keydown', (e) => {
    if ((e.key !== ' ' && e.key !== 'Enter') || e.repeat) return;
    if (e.target && e.target.closest && e.target.closest('button, input, textarea, a')) return;
    e.preventDefault();
    Au.init();
    if (scene && scene.interactive && scene.key) { scene.key(); return; }
    if (scene && scene.interactive && scene.down) { ptr.down = true; scene.down(ptr); return; }
    skipLine();
  });
  window.addEventListener('keyup', (e) => { if (e.key === ' ' || e.key === 'Enter') up(); });

  /* ---------------- 场景切换 ---------------- */
  function register(name, obj) { scenes[name] = obj; }
  async function go(name) {
    const token = ++goToken;
    if (fade < 0.999) await fadeTo(1, 0.8);
    if (token !== goToken) return;
    timers = []; tweens = []; lineSkip = null; fx.length = 0;
    subEl.classList.remove('show'); hint(null); journey(null); chEl.classList.remove('show');
    document.querySelectorAll('.envelope-view, .letter-view, .credits, .ending').forEach((el) => el.classList.remove('show'));
    Au.roll(0);
    if (scene && scene.exit) scene.exit();
    scene = scenes[name]; sceneName = name;
    scene.interactive = false;
    if (scene.setup) scene.setup();
    if (scene.chapter) await chapter(scene.chapter[0], scene.chapter[1]);
    if (token !== goToken) return;
    fadeTo(0, 1.1);
    if (scene.run) scene.run();
  }
  function next() {
    if (sceneName === 'finale') { if (scene.skip) scene.skip(); return; }
    const i = ORDER.indexOf(sceneName);
    go(ORDER[Math.min(ORDER.length - 1, i + 1)]);
  }

  /* ---------------- 主循环 ---------------- */
  function makeGrain() {
    const g = document.createElement('canvas');
    g.width = g.height = 128;
    const gc = g.getContext('2d');
    const im = gc.createImageData(128, 128);
    for (let i = 0; i < 128 * 128; i++) {
      const v = (Math.random() * 255) | 0;
      im.data[i * 4] = im.data[i * 4 + 1] = im.data[i * 4 + 2] = v;
      im.data[i * 4 + 3] = (Math.random() * 120) | 0;
    }
    gc.putImageData(im, 0, 0);
    grainPat = ctx.createPattern(g, 'repeat');
  }
  function post() {
    if (!vignette) {
      vignette = ctx.createRadialGradient(view.w / 2, 400, Math.min(view.w, 800) * 0.35, view.w / 2, 400, Math.max(view.w, 800) * 0.78);
      vignette.addColorStop(0, 'rgba(0,0,0,0)');
      vignette.addColorStop(1, 'rgba(0,0,0,.55)');
    }
    ctx.fillStyle = vignette;
    ctx.fillRect(0, 0, view.w, 800);
    if (grainPat && !RM) {
      ctx.save();
      ctx.globalAlpha = 0.07;
      ctx.translate(Math.random() * 128, Math.random() * 128);
      ctx.fillStyle = grainPat;
      ctx.fillRect(-128, -128, view.w + 256, 800 + 256);
      ctx.restore();
    }
    if (fade > 0.001) {
      ctx.globalAlpha = fade;
      ctx.fillStyle = '#000';
      ctx.fillRect(0, 0, view.w, 800);
      ctx.globalAlpha = 1;
    }
  }
  function frame(nowMs) {
    const dt = Math.min(0.05, (nowMs - last) / 1000);
    last = nowMs;
    T += dt;
    const due = timers.filter((t) => t.at <= T);
    if (due.length) { timers = timers.filter((t) => t.at > T); due.forEach((t) => t.fn()); }
    if (tweens.length) {
      const keep = [];
      const doneList = [];
      for (const tw of tweens) {
        tw.t += dt;
        const u = Math.min(1, tw.t / tw.dur);
        tw.obj[tw.key] = tw.from + (tw.to - tw.from) * tw.ease(u);
        if (u >= 1) doneList.push(tw); else keep.push(tw);
      }
      tweens = keep.concat(tweens.slice(keep.length + doneList.length));
      doneList.forEach((tw) => tw.res());
    }
    if (fadeDur > 0) {
      fadeT += dt;
      const u = Math.min(1, fadeT / fadeDur);
      fade = fadeFrom + (fadeGoal - fadeFrom) * u;
      if (u >= 1) { fadeDur = 0; const r = fadeRes; fadeRes = null; if (r) r(); }
    }
    Snow.update(dt);
    updateFx(dt);
    if (scene && scene.update) scene.update(dt, T);
    shakeAmt *= Math.pow(0.02, dt);
    const sc = view.dpr * view.s;
    ctx.setTransform(sc, 0, 0, sc, 0, 0);
    ctx.globalAlpha = 1;
    ctx.fillStyle = '#05040f';
    ctx.fillRect(0, 0, view.w, 800);
    if (shakeAmt > 0.3) ctx.translate((Math.random() - 0.5) * shakeAmt, (Math.random() - 0.5) * shakeAmt);
    if (scene && scene.draw) scene.draw(ctx, T);
    ctx.setTransform(sc, 0, 0, sc, 0, 0);
    ctx.globalAlpha = 1;
    post();
    requestAnimationFrame(frame);
  }
  function start(name) {
    resize();
    window.addEventListener('resize', resize);
    makeGrain();
    Snow.fill();
    requestAnimationFrame((t) => { last = t; frame(t); });
    go(name);
  }

  return {
    TAU, RM, view, data, ptr, ORDER, Snow, Au,
    get T() { return T; },
    get sceneName() { return sceneName; },
    wait, tween, say, lines, skipLine, hint, clock, journey, chapter, show, waitTap, toast, shake, film,
    burst, drawFx, register, go, next, start
  };
})();
