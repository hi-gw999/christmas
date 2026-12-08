/* scenes-b.js —— 第三幕「风雪」、第四幕「熄灭的星空」、第五幕「窗」、终幕「圣诞快乐」 */
(() => {
  'use strict';
  const view = E.view;
  const TAU = Math.PI * 2;
  const $ = (id) => document.getElementById(id);
  const lerp = (a, b, u) => a + (b - a) * u;
  const NIGHT = [[0, '#070618'], [0.55, '#151036'], [1, '#2a1f55']];

  /* ======================= 第三幕：风雪 ======================= */
  const S3 = { chapter: ['第三幕', '风雪'] };
  let s3 = null;
  S3.setup = function () {
    const size = Math.min(230, view.w * 0.52);
    const m = SC.newMan({ manX: view.w * 0.32, gy: 648, size }, true);
    m.lantern = 1; m.letter = true; m.aR = -0.15;
    s3 = { man: m, dist: 0, D: 1100, speed: 0, gust: 0, nextGust: 3, said: {}, white: 0, dark: 0, phase: 'intro', hatWob: 0, cam: 0 };
    E.Snow.set({ density: 2, wind: -0.7, streak: 0.4 });
    E.film(true);
    E.clock('23:20');
    E.journey(0);
  };
  S3.resize = function () { if (s3) { s3.man.x = view.w * 0.32; s3.man.size = Math.min(230, view.w * 0.52); } };
  S3.run = async function () {
    E.Au.music(null);
    E.Au.wind(0.75);
    await E.lines(['翻过邮局后面的山坡，风一下子大了起来。', '雪往脸上扑，灯笼在手里直晃。']);
    E.hint('按住屏幕不放，帮雪人顶着风往前走');
    s3.phase = 'walk';
    S3.interactive = true;
  };
  async function blackout() {
    const s = s3;
    E.Au.sfx.whoosh();
    E.Au.wind(1);
    s.gust = 1.6;
    E.shake(12);
    E.tween(s, 'white', 0.85, 0.5);
    await E.tween(s.man, 'lantern', 0, 0.6);
    await E.wait(0.4);
    E.tween(s, 'white', 0, 1.2);
    E.tween(s, 'dark', 0.8, 1.6);
    E.Au.wind(0.3);
    s.man.mood = 'worry';
    await E.lines(['呼——', '灯，灭了。']);
    E.go('stars');
  }
  S3.update = function (dt, T) {
    const s = s3, m = s.man;
    const holding = E.ptr.down && S3.interactive;
    if (s.phase === 'walk') {
      s.nextGust -= dt;
      if (s.nextGust <= 0) { s.gust = 1; s.nextGust = 3.2 + Math.random() * 2.4; E.Au.sfx.whoosh(); E.shake(3); }
      const g = s.gust > 0.35;
      const want = holding ? (g ? 30 : 88) : (g ? -26 : 0);
      s.speed += (want - s.speed) * Math.min(1, dt * 3);
      s.dist = Math.max(0, Math.min(s.D, s.dist + s.speed * dt));
      const p = s.dist / s.D;
      E.journey(p);
      if (p > 0.1 && !s.said.h) { s.said.h = 1; E.hint(null); }
      if (p > 0.38 && !s.said.a) { s.said.a = 1; s.hatWob = 1; E.say('一阵大风，差点把他的帽子掀跑。'); }
      if (p > 0.72 && !s.said.b) { s.said.b = 1; E.say('灯笼里的火苗，一下一下地发抖。'); }
      if (s.dist >= s.D) { s.phase = 'out'; S3.interactive = false; E.hint(null); blackout(); }
      m.lantern = Math.max(0.3, 1 - s.gust * 0.55 + Math.sin(T * 17) * 0.08);
    } else s.speed *= Math.pow(0.05, dt);
    s.gust = Math.max(0, s.gust - dt * 0.55);
    E.Snow.cfg.gust = -s.gust * 1.4;
    E.Snow.cfg.streak = 0.4 + s.gust * 0.8;
    E.Au.wind(s.phase === 'walk' ? 0.6 + s.gust * 0.4 : 0.3);
    s.hatWob = Math.max(0, s.hatWob - dt * 0.35);
    m.hatDy = -Math.abs(Math.sin(T * 26)) * 8 * s.hatWob;
    m.hatRot = Math.sin(T * 19) * 0.12 * s.hatWob;
    m.aL = s.hatWob > 0.2 ? 1.5 : -0.5;
    m.lean = holding ? 0.14 + s.gust * 0.08 : -0.05 - s.gust * 0.12;
    if (s.phase === 'walk' && !m.mood) m.face = s.gust > 0.5 ? 'closed' : m.face;
    SC.walkAnim(m, s.speed > 8, T);
    SC.idle(m, T, dt);
    if (s.phase === 'walk' && s.gust > 0.5 && !m.mood) m.face = 'closed';
    s.cam += (s.dist * 1.8 - s.cam) * Math.min(1, dt * 6);
  };
  S3.draw = function (ctx, T) {
    const w = view.w, s = s3, cam = s.cam;
    Art.sky(ctx, w, [[0, '#0a0a1f'], [0.6, '#1c1a40'], [1, '#2f2b5c']]);
    Art.stars(ctx, SC.starField(), T, 0.3);
    Art.ridge(ctx, w, 430, 55, 0.003, cam * 0.08, '#2e2a5e', '#191637', 0.7);
    const o1 = cam * 0.3;
    Art.ridge(ctx, w, 520, 30, 0.006, o1, '#6e69aa', '#36326c', 1.9);
    for (let i = Math.floor(o1 / 90) - 1; i < (o1 + w) / 90 + 1; i++) {
      const x = i * 90 + Art.hash(i) * 50 - o1;
      Art.pine(ctx, x, Art.ridgeY(x, 520, 30, 0.006, o1, 1.9) + 8, 55 + Art.hash(i + 3) * 45, '#2a2458', '#aaa5dd');
    }
    E.Snow.draw(ctx, false);
    const o2 = cam * 0.65;
    for (let i = Math.floor(o2 / 260) - 1; i < (o2 + w) / 260 + 1; i++) {
      if (Art.hash(i + 50) < 0.35) continue;
      const x = i * 260 + Art.hash(i + 7) * 120 - o2;
      Art.pine(ctx, x, 612, 150 + Art.hash(i + 11) * 90, '#1c1740', '#d8d4fa');
    }
    // 终点前远远出现一点暖光
    const p = s.dist / s.D;
    if (p > 0.75) Art.glow(ctx, w * 0.95, 560, 120, '255,190,110', (p - 0.75) * 1.2);
    Art.ridge(ctx, w, 640, 8, 0.004, cam, '#e2deff', '#9a94d8', 0.3);
    ctx.fillStyle = '#3a2c4e';
    let prev = null;
    for (let i = Math.floor(cam / 150) - 1; i < (cam + w) / 150 + 1; i++) {
      const x = i * 150 - cam, y = Art.ridgeY(x, 640, 8, 0.004, cam, 0.3);
      ctx.fillStyle = '#3a2c4e';
      ctx.fillRect(x - 4, y - 46, 8, 50);
      ctx.fillStyle = '#f0ecff';
      ctx.beginPath(); ctx.ellipse(x, y - 47, 7, 3.5, 0, 0, TAU); ctx.fill();
      if (prev) {
        ctx.strokeStyle = '#3a2c4e'; ctx.lineWidth = 3;
        ctx.beginPath(); ctx.moveTo(prev[0], prev[1] - 34); ctx.lineTo(x, y - 34); ctx.stroke();
      }
      prev = [x, y];
    }
    Art.snowman(ctx, s.man, T);
    E.drawFx(ctx);
    E.Snow.draw(ctx, true);
    if (s.gust > 0.1) {
      ctx.globalAlpha = s.gust * 0.16;
      ctx.fillStyle = '#e8e6ff';
      for (let k = 0; k < 6; k++) {
        const y = 140 + k * 95 + Math.sin(T + k) * 30;
        const x = w - ((T * 1100 + k * 330) % (w + 700));
        ctx.fillRect(x, y, 420, 2.5);
      }
      ctx.globalAlpha = 1;
    }
    if (s.white > 0) { ctx.globalAlpha = s.white; ctx.fillStyle = '#eeeaff'; ctx.fillRect(0, 0, w, 800); ctx.globalAlpha = 1; }
    if (s.dark > 0) { ctx.globalAlpha = s.dark; ctx.fillStyle = '#000'; ctx.fillRect(0, 0, w, 800); ctx.globalAlpha = 1; }
  };
  E.register('storm', S3);

  /* ======================= 第四幕：熄灭的星空 ======================= */
  const S4 = { chapter: ['第四幕', '熄灭的星空'] };
  const TREE = [[0.5, 0], [0.28, 0.42], [0.4, 0.42], [0.12, 0.9], [0.88, 0.9], [0.6, 0.42], [0.72, 0.42]];
  const SEQ = [0, 1, 2, 3, 4, 5, 6, 0];
  let s4 = null;
  function inside(poly, x, y) {
    let c = false;
    for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
      const a = poly[i], b = poly[j];
      if ((a.y > y) !== (b.y > y) && x < (b.x - a.x) * (y - a.y) / (b.y - a.y) + a.x) c = !c;
    }
    return c;
  }
  function layout4() {
    const w = view.w;
    const bw = Math.min(w * 0.8, 440), bh = Math.min(330, bw * 0.85), bx = (w - bw) / 2, by = 140;
    s4.pts = TREE.map(([u, v]) => ({ x: bx + u * bw, y: by + v * bh }));
    const r = Art.rng(5);
    s4.orn = [];
    for (let i = 0; i < 40 && s4.orn.length < 16; i++) {
      const x = bx + r() * bw, y = by + r() * bh;
      if (inside(s4.pts, x, y)) s4.orn.push({ x, y, c: ['#ff9be3', '#9af3ff', '#ffe29a'][s4.orn.length % 3], ph: r() * TAU });
    }
    const size = Math.min(200, w * 0.48);
    s4.man.x = w > 700 ? w * 0.3 : w * 0.5;
    s4.man.size = size;
    s4.man.y = 700;
    s4.stars = Art.makeStars(w, 600, Math.round(w * 0.3), 21);
  }
  S4.setup = function () {
    const m = SC.newMan({ manX: view.w * 0.5, gy: 700, size: 200 }, true);
    m.lantern = 0; m.letter = true; m.aR = -0.15; m.mood = 'worry';
    s4 = { man: m, k: 0, glow: 0, sky: 0, done: false, shoot: null };
    layout4();
    E.Snow.set({ density: 0.25, wind: 0.04 });
    E.film(true);
    E.clock('23:40');
  };
  S4.resize = function () { if (s4) layout4(); };
  S4.run = async function () {
    E.Au.music(null);
    E.Au.wind(0.15);
    await E.lines(['四周一下子黑了。天上，连一颗星星也没有。', '雪人想起邮局墙上写着的一句话：', '“迷路的时候，就把星星连起来。”']);
    E.hint('从最亮的那颗星开始，按顺序把星星连起来');
    S4.interactive = true;
  };
  function connect() {
    if (s4.done) return;
    const p = s4.pts[SEQ[s4.k]];
    E.Au.sfx.chime(3 + s4.k);
    E.burst(p.x, p.y, 10, { speed: 90, colors: ['#ffe29a', '#ffffff'] });
    s4.k++;
    if (s4.k === 1) E.hint('继续，一颗接一颗');
    if (s4.k === 3) E.hint(null);
    if (s4.k >= SEQ.length) complete();
  }
  function tryConnect(p) {
    if (s4.done) return;
    const t = s4.pts[SEQ[s4.k]];
    if (Math.hypot(p.x - t.x, p.y - t.y) < 44) connect();
  }
  S4.down = tryConnect;
  S4.move = (p) => { if (p.down) tryConnect(p); };
  S4.key = connect;
  async function complete() {
    s4.done = true;
    S4.interactive = false;
    E.hint(null);
    E.Au.sfx.magic();
    E.tween(s4, 'glow', 1, 1.2);
    await E.wait(0.6);
    E.tween(s4, 'sky', 1, 2.5);
    await E.say('星星连成了一棵树，亮在天上。');
    const top = s4.pts[0], hand = Art.handAt(s4.man, 1);
    s4.shoot = { x0: top.x, y0: top.y, x1: hand[0], y1: hand[1] + 30, u: 0 };
    E.Au.sfx.chime(11);
    await E.tween(s4.shoot, 'u', 1, 1.1, 'in');
    s4.shoot = null;
    E.burst(hand[0], hand[1] + 30, 32, { speed: 220 });
    E.Au.sfx.magic();
    E.shake(4);
    await E.tween(s4.man, 'lantern', 1, 0.6);
    s4.man.mood = 'happy';
    SC.hop(s4.man, 20);
    E.Au.music('lullaby');
    await E.lines(['一颗星星落进灯笼，火苗重新亮了。', '树尖那颗星，正对着山那边的方向。']);
    s4.man.mood = null;
    E.go('window');
  }
  function drawConstellation(ctx, T) {
    const s = s4, pts = s.pts;
    ctx.lineCap = 'round';
    if (s.glow > 0) {
      ctx.fillStyle = 'rgba(255,226,154,' + (0.08 * s.glow).toFixed(3) + ')';
      ctx.beginPath(); pts.forEach((p, i) => (i ? ctx.lineTo(p.x, p.y) : ctx.moveTo(p.x, p.y))); ctx.closePath(); ctx.fill();
      for (const o of s.orn) {
        ctx.globalAlpha = s.glow * (0.5 + 0.5 * Math.sin(T * 3 + o.ph));
        Art.glow(ctx, o.x, o.y, 12, '255,240,220', 0.5);
        Art.star4(ctx, o.x, o.y, 4, o.c);
      }
      ctx.globalAlpha = 1;
    }
    for (let i = 0; i < s.k - 1; i++) {
      const a = pts[SEQ[i]], b = pts[SEQ[i + 1]];
      ctx.strokeStyle = 'rgba(255,226,154,' + (0.22 + 0.2 * s.glow).toFixed(3) + ')'; ctx.lineWidth = 7;
      ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.lineTo(b.x, b.y); ctx.stroke();
      ctx.strokeStyle = 'rgba(255,244,210,.95)'; ctx.lineWidth = 1.8;
      ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.lineTo(b.x, b.y); ctx.stroke();
    }
    if (!s.done && s.k > 0 && E.ptr.down && S4.interactive) {
      const a = pts[SEQ[s.k - 1]];
      ctx.setLineDash([4, 6]);
      ctx.strokeStyle = 'rgba(255,226,154,.55)'; ctx.lineWidth = 1.5;
      ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.lineTo(E.ptr.x, E.ptr.y); ctx.stroke();
      ctx.setLineDash([]);
    }
    const litSet = new Set(SEQ.slice(0, s.k));
    pts.forEach((p, i) => {
      const big = i === 0 ? 1.5 : 1;
      if (litSet.has(i) || s.glow > 0) {
        Art.glow(ctx, p.x, p.y, 28 * big, '255,226,154', 0.5);
        Art.star4(ctx, p.x, p.y, 7 * big, '#fff4cf');
      } else {
        Art.glow(ctx, p.x, p.y, 10 * big, '200,200,255', 0.25);
        ctx.fillStyle = 'rgba(220,220,255,.55)';
        ctx.beginPath(); ctx.arc(p.x, p.y, 2.2 * big, 0, TAU); ctx.fill();
      }
      if (!s.done && SEQ[s.k] === i && S4.interactive) {
        const k = (T % 1.4) / 1.4;
        ctx.strokeStyle = 'rgba(255,226,154,' + (0.75 * (1 - k)).toFixed(3) + ')';
        ctx.lineWidth = 1.6;
        ctx.beginPath(); ctx.arc(p.x, p.y, 10 + k * 28, 0, TAU); ctx.stroke();
      }
    });
  }
  S4.update = function (dt, T) { SC.idle(s4.man, T, dt); };
  S4.draw = function (ctx, T) {
    const w = view.w, s = s4;
    Art.sky(ctx, w, [[0, '#020208'], [0.6, '#07071a'], [1, '#12102e']]);
    Art.glow(ctx, w / 2, 300, w * 0.6, '90,60,180', 0.08 + 0.12 * s.sky);
    Art.stars(ctx, s.stars, T, s.sky);
    drawConstellation(ctx, T);
    const g = ctx.createLinearGradient(0, 600, 0, 800);
    g.addColorStop(0, '#191744'); g.addColorStop(1, '#09081c');
    ctx.fillStyle = g;
    ctx.fillRect(0, 600, w, 200);
    ctx.save();
    ctx.globalAlpha = 0.22;
    ctx.translate(0, 600); ctx.scale(1, -0.35); ctx.translate(0, -600);
    ctx.beginPath(); ctx.rect(0, 0, w, 600); ctx.clip();
    drawConstellation(ctx, T);
    ctx.restore();
    ctx.strokeStyle = 'rgba(190,200,255,.18)'; ctx.lineWidth = 1;
    ctx.beginPath(); ctx.moveTo(0, 600.5); ctx.lineTo(w, 600.5); ctx.stroke();
    Art.ridge(ctx, w, 690, 5, 0.006, 0, '#4a4585', '#1f1c48', 0.8);
    const hand = Art.handAt(s.man, 1);
    if (s.man.lantern > 0) Art.glow(ctx, hand[0], 700, 160, '255,200,130', 0.2 * s.man.lantern);
    Art.snowman(ctx, s.man, T);
    if (s.shoot) {
      const u = s.shoot.u;
      const x = lerp(s.shoot.x0, s.shoot.x1, u), y = lerp(s.shoot.y0, s.shoot.y1, u) - Math.sin(u * Math.PI) * 60;
      Art.glow(ctx, x, y, 40, '255,226,154', 0.6);
      Art.star4(ctx, x, y, 9, '#ffffff');
      if (Math.random() < 0.8) E.burst(x, y, 1, { speed: 25, up: 0, g: 10, life: 0.7, colors: ['#ffe29a', '#ffffff'] });
    }
    E.drawFx(ctx);
    E.Snow.draw(ctx, true);
  };
  E.register('stars', S4);

  /* ======================= 第五幕：窗 ======================= */
  const S5 = { chapter: ['第五幕', '窗'] };
  const GX = 16, GYc = 12;
  let s5 = null;
  function paintInside(c, W, H) {
    const g = c.createLinearGradient(0, 0, 0, H);
    g.addColorStop(0, '#ffd59a'); g.addColorStop(1, '#ec9a62');
    c.fillStyle = g; c.fillRect(0, 0, W, H);
    c.fillStyle = 'rgba(255,255,255,.09)';
    for (let x = 0; x < W; x += W * 0.09) c.fillRect(x, 0, W * 0.03, H * 0.78);
    c.fillStyle = '#9c5a3c'; c.fillRect(0, H * 0.78, W, H * 0.22);
    c.fillStyle = 'rgba(0,0,0,.12)'; for (let x = 0; x < W; x += W * 0.12) c.fillRect(x, H * 0.78, 2, H * 0.22);
    // 壁炉
    const fx = W * 0.6, fw = W * 0.34, fy = H * 0.4, fb = H * 0.78;
    c.fillStyle = '#a1473c'; c.fillRect(fx, fy, fw, fb - fy);
    c.strokeStyle = 'rgba(0,0,0,.18)'; c.lineWidth = 2;
    for (let y = fy; y < fb; y += H * 0.05) { c.beginPath(); c.moveTo(fx, y); c.lineTo(fx + fw, y); c.stroke(); }
    c.fillStyle = '#6e3a2a'; c.fillRect(fx - W * 0.025, fy - H * 0.05, fw + W * 0.05, H * 0.055);
    const ox = fx + fw * 0.2, oy = fy + (fb - fy) * 0.32, ow = fw * 0.6, oh = (fb - fy) * 0.68;
    c.fillStyle = '#2a1410'; c.fillRect(ox, oy, ow, oh);
    const fg = c.createRadialGradient(ox + ow / 2, oy + oh, 2, ox + ow / 2, oy + oh, oh);
    fg.addColorStop(0, 'rgba(255,200,90,1)'); fg.addColorStop(1, 'rgba(255,120,40,0)');
    c.fillStyle = fg; c.fillRect(ox, oy, ow, oh);
    c.fillStyle = '#ffb347';
    for (let i = 0; i < 3; i++) {
      const cx = ox + ow * (0.3 + i * 0.2), hh = oh * (0.45 + (i % 2) * 0.2);
      c.beginPath(); c.moveTo(cx - ow * 0.1, oy + oh); c.quadraticCurveTo(cx, oy + oh - hh * 1.3, cx + ow * 0.1, oy + oh); c.fill();
    }
    // 圣诞袜，写着收信人的名字
    const sx = fx + fw * 0.5, sTop = fy + H * 0.005, cw = W * 0.12, ch = H * 0.055;
    c.fillStyle = '#d9365e';
    c.beginPath();
    c.moveTo(sx - cw * 0.42, sTop + ch);
    c.lineTo(sx - cw * 0.42, sTop + ch + H * 0.13);
    c.quadraticCurveTo(sx - cw * 0.42, sTop + ch + H * 0.19, sx - cw * 1.05, sTop + ch + H * 0.17);
    c.quadraticCurveTo(sx - cw * 1.25, sTop + ch + H * 0.12, sx - cw * 0.8, sTop + ch + H * 0.1);
    c.lineTo(sx + cw * 0.42, sTop + ch + H * 0.1);
    c.lineTo(sx + cw * 0.42, sTop + ch);
    c.closePath(); c.fill();
    c.fillStyle = '#fff7f0';
    c.fillRect(sx - cw / 2, sTop, cw, ch);
    let name = E.data.to;
    let fs = ch * 0.62;
    c.font = fs + 'px "Kaiti SC", STKaiti, KaiTi, serif';
    while (c.measureText(name).width > cw * 0.92 && fs > ch * 0.34) { fs -= 1; c.font = fs + 'px "Kaiti SC", STKaiti, KaiTi, serif'; }
    if (c.measureText(name).width > cw * 0.92) name = Array.from(name).slice(0, 4).join('') + '…';
    c.fillStyle = '#b02a4e'; c.textAlign = 'center'; c.textBaseline = 'middle';
    c.fillText(name, sx, sTop + ch / 2 + 1);
    // 圣诞树
    const tx = W * 0.2, tb = H * 0.8, th = H * 0.62;
    c.fillStyle = '#5a3a2a'; c.fillRect(tx - W * 0.015, tb - th * 0.1, W * 0.03, th * 0.1);
    c.fillStyle = '#2f7a5a';
    [[1, 0.55, 0.16], [0.78, 0.33, 0.13], [0.55, 0.1, 0.1]].forEach(([ap, bs, hw]) => {
      c.beginPath(); c.moveTo(tx, tb - th * ap); c.lineTo(tx - W * hw, tb - th * bs); c.lineTo(tx + W * hw, tb - th * bs); c.closePath(); c.fill();
    });
    const r = Art.rng(3);
    ['#ffe29a', '#ff6aa8', '#7af0ff', '#ffffff'].forEach((col, ci) => {
      for (let i = 0; i < 5; i++) {
        const v = 0.15 + r() * 0.75, half = W * 0.15 * (1 - v);
        c.fillStyle = col; c.beginPath(); c.arc(tx + (r() * 2 - 1) * half * 0.8, tb - th * v, W * 0.008 + ci * 0.3, 0, TAU); c.fill();
      }
    });
    Art.star4(c, tx, tb - th * 1.02, W * 0.03, '#ffe29a');
    // 地毯上睡着的猫
    c.fillStyle = '#c0506a'; c.beginPath(); c.ellipse(W * 0.46, H * 0.9, W * 0.13, H * 0.04, 0, 0, TAU); c.fill();
    c.fillStyle = '#5b5070';
    c.beginPath(); c.ellipse(W * 0.46, H * 0.865, W * 0.06, H * 0.035, 0, 0, TAU); c.fill();
    c.beginPath(); c.arc(W * 0.51, H * 0.85, H * 0.028, 0, TAU); c.fill();
    c.beginPath(); c.moveTo(W * 0.5, H * 0.83); c.lineTo(W * 0.505, H * 0.805); c.lineTo(W * 0.515, H * 0.83); c.fill();
    c.beginPath(); c.moveTo(W * 0.515, H * 0.83); c.lineTo(W * 0.525, H * 0.805); c.lineTo(W * 0.532, H * 0.832); c.fill();
    c.strokeStyle = '#5b5070'; c.lineWidth = W * 0.008; c.lineCap = 'round';
    c.beginPath(); c.moveTo(W * 0.4, H * 0.875); c.quadraticCurveTo(W * 0.37, H * 0.9, W * 0.42, H * 0.905); c.stroke();
  }
  function paintFrost(c, W, H) {
    c.clearRect(0, 0, W, H);
    const g = c.createRadialGradient(W / 2, H / 2, Math.min(W, H) * 0.1, W / 2, H / 2, Math.max(W, H) * 0.7);
    g.addColorStop(0, 'rgba(206,212,246,.93)'); g.addColorStop(1, 'rgba(240,244,255,.99)');
    c.fillStyle = g; c.fillRect(0, 0, W, H);
    for (let i = 0; i < (W * H) / 70; i++) {
      c.fillStyle = 'rgba(255,255,255,' + (Math.random() * 0.5).toFixed(2) + ')';
      c.fillRect(Math.random() * W, Math.random() * H, 1.6, 1.6);
    }
    c.strokeStyle = 'rgba(255,255,255,.6)'; c.lineWidth = 1.4; c.lineCap = 'round';
    const fern = (x, y, a, len, d) => {
      if (d === 0 || len < 4) return;
      const x2 = x + Math.cos(a) * len, y2 = y + Math.sin(a) * len;
      c.beginPath(); c.moveTo(x, y); c.lineTo(x2, y2); c.stroke();
      fern(x2, y2, a + (Math.random() - 0.5) * 0.4, len * 0.75, d - 1);
      fern((x + x2) / 2, (y + y2) / 2, a + 0.9, len * 0.45, d - 1);
      fern((x + x2) / 2, (y + y2) / 2, a - 0.9, len * 0.45, d - 1);
    };
    for (let i = 0; i < 14; i++) {
      const side = i % 4;
      const x = side === 0 ? 0 : side === 1 ? W : Math.random() * W;
      const y = side === 2 ? 0 : side === 3 ? H : Math.random() * H;
      fern(x, y, Math.atan2(H / 2 - y, W / 2 - x) + (Math.random() - 0.5) * 0.8, Math.min(W, H) * 0.12, 5);
    }
    c.fillStyle = 'rgba(120,110,170,.55)';
    c.font = Math.round(H * 0.06) + 'px "Kaiti SC", STKaiti, KaiTi, serif';
    c.textAlign = 'center';
    c.fillText('擦一擦', W / 2, H / 2);
  }
  function layout5() {
    const w = view.w;
    const ww = Math.min(w * 0.66, 440), wh = Math.min(320, ww * 0.78);
    const wx = (w - ww) / 2 + (w > 700 ? 90 : 0), wy = 150;
    const changed = !s5.win || Math.abs(s5.win.w - ww) > 1 || Math.abs(s5.win.h - wh) > 1;
    s5.win = { x: wx, y: wy, w: ww, h: wh };
    const size = Math.min(210, w * 0.5);
    s5.man.size = size;
    s5.man.y = 700;
    s5.man.x = w > 700 ? wx + ww * 0.2 : w * 0.5;
    if (changed) {
      const W2 = Math.round(ww * 2), H2 = Math.round(wh * 2);
      s5.inside = document.createElement('canvas'); s5.inside.width = W2; s5.inside.height = H2;
      paintInside(s5.inside.getContext('2d'), W2, H2);
      if (!s5.done) {
        s5.frost = document.createElement('canvas'); s5.frost.width = W2; s5.frost.height = H2;
        paintFrost(s5.frost.getContext('2d'), W2, H2);
        s5.cells = new Uint8Array(GX * GYc);
        s5.cleared = 0;
      }
    }
  }
  S5.setup = function () {
    const m = SC.newMan({ manX: view.w * 0.5, gy: 700, size: 200 }, true);
    m.lantern = 1; m.letter = true; m.aR = -0.15;
    s5 = { man: m, win: null, frostA: 1, done: false, lightUp: 0, letter: null, lastP: null, cleared: 0 };
    layout5();
    E.Snow.set({ density: 0.6, wind: 0.08 });
    E.film(true);
    E.clock('23:55');
  };
  S5.resize = function () { if (s5) layout5(); };
  S5.run = async function () {
    E.Au.music('lullaby');
    E.Au.wind(0.12);
    await E.say('山的那一边，真的有一扇亮着灯的窗。');
    s5.man.mood = 'worry';
    await E.lines(['屋里很暖和。可雪人不能进去——他会化掉的。', '他只想看一眼，收信的人是不是住在这里。']);
    s5.man.mood = null;
    E.hint('用手指擦掉窗户上的霜');
    S5.interactive = true;
  };
  function inWin(p) { const v = s5.win; return p.x > v.x - 10 && p.x < v.x + v.w + 10 && p.y > v.y - 10 && p.y < v.y + v.h + 10; }
  function wipe(px, py) {
    const s = s5, v = s.win, c = s.frost.getContext('2d');
    const x = (px - v.x) * 2, y = (py - v.y) * 2;
    const from = s.lastP || { x, y };
    const steps = Math.max(1, Math.ceil(Math.hypot(x - from.x, y - from.y) / 10));
    c.save();
    c.globalCompositeOperation = 'destination-out';
    const R = Math.max(40, s.frost.width * 0.06);
    for (let i = 1; i <= steps; i++) {
      const ix = from.x + (x - from.x) * i / steps, iy = from.y + (y - from.y) * i / steps;
      const g = c.createRadialGradient(ix, iy, 0, ix, iy, R);
      g.addColorStop(0, 'rgba(0,0,0,1)'); g.addColorStop(0.6, 'rgba(0,0,0,.92)'); g.addColorStop(1, 'rgba(0,0,0,0)');
      c.fillStyle = g;
      c.beginPath(); c.arc(ix, iy, R, 0, TAU); c.fill();
      const cw = s.frost.width / GX, chh = s.frost.height / GYc;
      for (let gy = 0; gy < GYc; gy++) for (let gx = 0; gx < GX; gx++) {
        const idx = gy * GX + gx;
        if (s.cells[idx]) continue;
        if (Math.hypot((gx + 0.5) * cw - ix, (gy + 0.5) * chh - iy) < R * 0.8) { s.cells[idx] = 1; s.cleared++; }
      }
    }
    c.restore();
    s.lastP = { x, y };
    if (!s.done && s.cleared / (GX * GYc) >= 0.5) reveal();
  }
  S5.down = (p) => { s5.lastP = null; if (inWin(p)) wipe(p.x, p.y); };
  S5.move = (p) => {
    if (!p.down) return;
    if (inWin(p)) { wipe(p.x, p.y); E.Au.roll(Math.min(1, Math.hypot(p.x - p.px, p.y - p.py) / 10), 2600); }
    else s5.lastP = null;
  };
  S5.up = () => { s5.lastP = null; E.Au.roll(0); };
  S5.key = () => {
    const v = s5.win;
    s5.lastP = null;
    for (let i = 0; i < 3; i++) wipe(v.x + Math.random() * v.w, v.y + Math.random() * v.h);
  };
  async function reveal() {
    const s = s5;
    s.done = true;
    S5.interactive = false;
    E.hint(null);
    E.Au.roll(0);
    await E.tween(s, 'frostA', 0, 1.2);
    E.Au.sfx.magic();
    await E.lines(['壁炉边挂着一只圣诞袜，上面写着——', E.data.to + '。', '就是这里了。']);
    const m = s.man, hand = Art.handAt(m, -1);
    m.letter = false;
    m.aL = 1.1;
    s.letter = { x0: hand[0], y0: hand[1], x1: s.win.x + s.win.w * 0.28, y1: s.win.y + s.win.h + 2, u: 0 };
    E.Au.sfx.paper();
    await E.tween(s.letter, 'u', 1, 1.0);
    m.aL = -0.5;
    await E.wait(0.4);
    for (let i = 0; i < 2; i++) {
      m.aL = 0.7;
      E.Au.sfx.knock();
      E.shake(5);
      await E.wait(0.2);
      m.aL = 0.3;
      await E.wait(0.25);
    }
    m.aL = -0.5;
    await E.say('咚，咚。', 1.6);
    E.tween(s, 'lightUp', 1, 1.2);
    m.mood = 'happy';
    await E.wait(0.8);
    E.clock('24:00');
    for (let i = 0; i < 3; i++) { E.Au.sfx.bell(); E.shake(2); await E.wait(1.2); }
    E.Snow.set({ density: 1.2, wind: 0.05, goldChance: 0.35 });
    E.burst(view.w / 2, 300, 50, { speed: 320 });
    await E.lines(['午夜的钟声响了。', '信，准时送到了。']);
    E.go('finale');
  }
  S5.update = function (dt, T) {
    SC.idle(s5.man, T, dt);
    const l = s5.letter;
    if (l) { l.x = lerp(l.x0, l.x1, l.u); l.y = lerp(l.y0, l.y1, l.u) - Math.sin(l.u * Math.PI) * 80; }
  };
  S5.draw = function (ctx, T) {
    const w = view.w, s = s5, v = s.win;
    Art.sky(ctx, w, NIGHT);
    Art.stars(ctx, SC.starField(), T, 1);
    E.Snow.draw(ctx, false);
    const hx0 = Math.max(-20, v.x - v.w * 0.75), hx1 = Math.min(w + 20, v.x + v.w * 1.75);
    const wg = ctx.createLinearGradient(0, 60, 0, 700);
    wg.addColorStop(0, '#3a2c63'); wg.addColorStop(1, '#231a45');
    ctx.fillStyle = wg; ctx.fillRect(hx0, 60, hx1 - hx0, 640);
    ctx.strokeStyle = 'rgba(255,255,255,.05)'; ctx.lineWidth = 2;
    for (let y = 100; y < 700; y += 40) { ctx.beginPath(); ctx.moveTo(hx0, y); ctx.lineTo(hx1, y); ctx.stroke(); }
    ctx.fillStyle = '#2a1f4a'; ctx.fillRect(hx0 - 30, 34, hx1 - hx0 + 60, 32);
    ctx.fillStyle = '#f3f0ff'; ctx.fillRect(hx0 - 34, 24, hx1 - hx0 + 68, 14);
    for (let x = hx0; x < hx1; x += 26) {
      const len = 10 + Art.hash(Math.round(x)) * 18;
      ctx.fillStyle = 'rgba(230,236,255,.85)';
      ctx.beginPath(); ctx.moveTo(x, 66); ctx.lineTo(x + 6, 66); ctx.lineTo(x + 3, 66 + len); ctx.closePath(); ctx.fill();
    }
    const bulbs = ['#ff6aa8', '#ffe29a', '#7af0ff', '#9be38f'];
    for (let i = 0, x = hx0 + 20; x < hx1; x += 46, i++) {
      const on = 0.55 + 0.45 * Math.sin(T * 3 + i * 1.7);
      ctx.strokeStyle = '#1b1430'; ctx.lineWidth = 1.5;
      ctx.beginPath(); ctx.moveTo(x, 70); ctx.quadraticCurveTo(x + 23, 84, x + 46, 70); ctx.stroke();
      Art.glow(ctx, x + 23, 80, 14, '255,230,200', 0.3 * on);
      ctx.fillStyle = bulbs[i % 4]; ctx.globalAlpha = 0.5 + 0.5 * on;
      ctx.beginPath(); ctx.arc(x + 23, 80, 4, 0, TAU); ctx.fill();
      ctx.globalAlpha = 1;
    }
    const flick = Math.sin(T * 9) * Math.sin(T * 5.3);
    Art.glow(ctx, v.x + v.w / 2, v.y + v.h / 2, v.w * 0.95, '255,190,110', 0.22 + 0.25 * s.lightUp + flick * 0.03);
    ctx.drawImage(s.inside, v.x, v.y, v.w, v.h);
    Art.glow(ctx, v.x + v.w * 0.77, v.y + v.h * 0.72, v.w * 0.3, '255,170,80', 0.22 + 0.08 * flick);
    if (s.lightUp > 0) { ctx.fillStyle = 'rgba(255,235,190,' + (0.18 * s.lightUp).toFixed(3) + ')'; ctx.fillRect(v.x, v.y, v.w, v.h); }
    if (s.frostA > 0) { ctx.globalAlpha = s.frostA; ctx.drawImage(s.frost, v.x, v.y, v.w, v.h); ctx.globalAlpha = 1; }
    ctx.strokeStyle = '#5a3f6e'; ctx.lineWidth = 10;
    ctx.strokeRect(v.x, v.y, v.w, v.h);
    ctx.lineWidth = 6;
    ctx.beginPath(); ctx.moveTo(v.x + v.w / 2, v.y); ctx.lineTo(v.x + v.w / 2, v.y + v.h); ctx.moveTo(v.x, v.y + v.h / 2); ctx.lineTo(v.x + v.w, v.y + v.h / 2); ctx.stroke();
    ctx.fillStyle = '#4a3360'; ctx.fillRect(v.x - 16, v.y + v.h + 4, v.w + 32, 12);
    ctx.fillStyle = '#f3f0ff';
    ctx.beginPath(); ctx.ellipse(v.x + v.w / 2, v.y + v.h + 4, v.w / 2 + 14, 6, 0, Math.PI, TAU); ctx.fill();
    if (s.letter) Art.envelope(ctx, s.letter.x, s.letter.y, 40, -0.15 + s.letter.u * 0.1);
    ctx.fillStyle = 'rgba(255,200,130,.16)';
    ctx.beginPath(); ctx.ellipse(v.x + v.w / 2, 700, v.w * 0.7, 26, 0, 0, TAU); ctx.fill();
    Art.ridge(ctx, w, 690, 6, 0.005, 0, '#e4e0ff', '#a29cdc', 0.9);
    Art.snowman(ctx, s.man, T);
    E.drawFx(ctx);
    E.Snow.draw(ctx, true);
  };
  E.register('window', S5);

  /* ======================= 终幕：圣诞快乐 ======================= */
  const S6 = { chapter: ['终幕', '圣诞快乐'] };
  let s6 = null;
  function layout6() {
    const w = view.w;
    s6.hw = Math.min(260, w * 0.5);
    s6.hx = w > 700 ? w * 0.68 : w * 0.64;
    if (!s6.walked) { s6.man.x = s6.hx - s6.hw * 0.85; s6.man.size = Math.min(170, w * 0.4); }
    const bw = Math.min(200, w * 0.36), bx = w > 700 ? w * 0.12 : w * 0.06, by = 110;
    s6.tree = TREE.map(([u, v]) => ({ x: bx + u * bw, y: by + v * bw * 0.85 }));
  }
  S6.setup = function () {
    const m = SC.newMan({ manX: view.w * 0.4, gy: 662, size: 170 }, true);
    m.lantern = 1; m.aR = -0.15;
    s6 = { man: m, walk: false, walked: false, wave: false, ended: false };
    layout6();
    E.Snow.set({ density: 1, wind: 0.05, goldChance: 0.3 });
    E.film(true);
    E.clock(null);
  };
  S6.resize = function () { if (s6) layout6(); };
  async function typeLetter() {
    const el = $('lMsg'), lv = $('letterView');
    const chars = Array.from(E.data.msg);
    let fast = false;
    const onTap = () => { fast = true; };
    lv.addEventListener('click', onTap);
    el.textContent = '';
    el.classList.add('typing');
    for (let i = 1; i <= chars.length; i++) {
      if (fast) break;
      el.textContent = chars.slice(0, i).join('');
      await E.wait(E.RM ? 0 : 0.07);
    }
    el.textContent = E.data.msg;
    el.classList.remove('typing');
    lv.removeEventListener('click', onTap);
  }
  function buildCredits() {
    const roll = $('creditsRoll');
    roll.textContent = '';
    const add = (tag, cls, text) => { const n = document.createElement(tag); if (cls) n.className = cls; n.textContent = text; roll.appendChild(n); return n; };
    add('p', 'credit-title', '雪人邮差');
    [
      ['出品', '星夜雪人邮局'],
      ['主演', '雪人邮差'],
      ['特别出演', '一颗落进灯笼的星星'],
      ['收信人', E.data.to],
      ['寄信人', E.data.from],
      ['堆雪人 · 系围巾 · 连星星 · 擦窗户', '你'],
      ['配乐', 'We Wish You a Merry Christmas（英国传统颂歌）八音盒改编'],
      ['投递记录', E.data.year + ' 年 12 月 24 日 24:00 · 准时送达']
    ].forEach(([k, v]) => {
      const dl = document.createElement('dl'); dl.className = 'credit';
      const dt = document.createElement('dt'); dt.textContent = k;
      const dd = document.createElement('dd'); dd.textContent = v;
      dl.append(dt, dd); roll.appendChild(dl);
    });
    add('p', 'credit-end', 'Merry Christmas');
  }
  async function credits() {
    buildCredits();
    const roll = $('creditsRoll');
    roll.style.animation = 'none';
    void roll.offsetWidth;
    roll.style.animation = '';
    E.show('credits');
    await Promise.race([E.wait(E.RM ? 42 : 18.5), E.waitTap($('credits'))]);
    E.show('credits', false);
  }
  function ending() {
    if (s6.ended) return;
    s6.ended = true;
    s6.walk = false;
    s6.wave = true;
    E.show('letterView', false);
    E.show('credits', false);
    E.show('ending');
  }
  S6.skip = ending;
  S6.run = async function () {
    E.Au.music('carol');
    E.Au.wind(0.05);
    await E.wait(1.2);
    if (s6.ended) return;
    $('lTo').textContent = E.data.to;
    $('lFrom').textContent = E.data.from;
    E.show('letterView');
    E.Au.sfx.paper();
    await typeLetter();
    if (s6.ended) return;
    const btn = $('letterDone');
    btn.classList.add('show');
    await E.waitTap(btn, 60);
    btn.classList.remove('show');
    if (s6.ended) return;
    E.show('letterView', false);
    await E.wait(0.8);
    await E.lines(['每一封信的背后，', '都有人在风雪里，走了很远很远的路。']);
    if (s6.ended) return;
    s6.walk = true;
    s6.walked = true;
    await E.wait(2.8);
    s6.walk = false;
    s6.wave = true;
    s6.man.mood = 'happy';
    await E.say('圣诞快乐，' + E.data.to + '。', 3.4);
    await E.wait(0.8);
    if (s6.ended) return;
    await credits();
    ending();
  };
  S6.update = function (dt, T) {
    const m = s6.man;
    if (s6.walk) {
      m.x -= 48 * dt;
      m.size *= 1 - 0.07 * dt;
      m.y -= 9 * dt;
    }
    SC.walkAnim(m, s6.walk, T);
    m.aL = s6.wave ? 0.9 + Math.sin(T * 7) * 0.45 : -0.5;
    SC.idle(m, T, dt);
  };
  S6.draw = function (ctx, T) {
    const w = view.w;
    Art.sky(ctx, w, [[0, '#080720'], [0.55, '#1b1442'], [1, '#3b2a62']]);
    Art.glow(ctx, w * 0.5, 520, w * 0.6, '255,170,120', 0.08);
    Art.stars(ctx, SC.starField(), T, 1);
    const t = s6.tree;
    ctx.strokeStyle = 'rgba(255,226,154,.5)'; ctx.lineWidth = 1.4;
    ctx.beginPath(); SEQ.forEach((i, k) => (k ? ctx.lineTo(t[i].x, t[i].y) : ctx.moveTo(t[i].x, t[i].y))); ctx.stroke();
    t.forEach((p, i) => { Art.glow(ctx, p.x, p.y, i ? 14 : 22, '255,226,154', 0.45); Art.star4(ctx, p.x, p.y, i ? 4 : 6, '#fff4cf'); });
    Art.moon(ctx, w * 0.86, 120, 26);
    Art.ridge(ctx, w, 500, 36, 0.004, 0, '#3b3374', '#1d1840', 1.1);
    Art.ridge(ctx, w, 575, 24, 0.006, 0, '#8c86c9', '#4a4590', 2.6);
    for (let i = 0; i < Math.ceil(w / 80) + 1; i++) {
      const x = i * 80 + Art.hash(i + 4) * 40;
      Art.pine(ctx, x, Art.ridgeY(x, 575, 24, 0.006, 0, 2.6) + 6, 36 + Art.hash(i + 2) * 26, '#2b2560', '#b9b4ea');
    }
    E.Snow.draw(ctx, false);
    Art.house(ctx, s6.hx, 662, s6.hw, { lit: 1, smoke: true, wreath: true }, T);
    Art.ridge(ctx, w, 662, 6, 0.005, 0, '#e4e0ff', '#a29cdc', 0.4);
    Art.snowman(ctx, s6.man, T);
    E.drawFx(ctx);
    E.Snow.draw(ctx, true);
  };
  E.register('finale', S6);
})();
