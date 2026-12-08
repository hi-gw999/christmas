/* scenes-a.js —— 片头、第一幕「雪做的邮差」、第二幕「一封信」
   共用的布景与雪人动作挂在 window.SC 上，scenes-b.js 也会用到。 */
(() => {
  'use strict';
  const view = E.view;
  const TAU = Math.PI * 2;
  const GY = 640;

  /* ---------------- 共用：布景与雪人动作 ---------------- */
  let starList = [], starW = 0;
  function starField() {
    if (starW !== Math.round(view.w)) { starW = Math.round(view.w); starList = Art.makeStars(view.w, 520, Math.round(view.w * 0.22), 7); }
    return starList;
  }
  function layout() {
    const w = view.w, cx = w / 2;
    const hutW = Math.min(170, w * 0.42);
    const hutX = Math.min(w - hutW * 0.62, cx + 230);
    const size = Math.min(250, w * 0.56);
    const manX = Math.max(size * 0.42, Math.min(cx - 60, hutX - hutW * 0.6 - size * 0.32));
    return { w, cx, hutX, hutW, manX, size, gy: GY };
  }
  function backdrop(ctx, T, o) {
    o = o || {};
    const w = view.w;
    Art.sky(ctx, w, [[0, '#070618'], [0.55, '#151036'], [1, '#2a1f55']]);
    Art.glow(ctx, w * 0.3, 380, Math.max(w, 600) * 0.5, '120,60,200', 0.18);
    Art.stars(ctx, starField(), T, o.stars == null ? 1 : o.stars);
    Art.moon(ctx, w * 0.82, 118, 32);
    Art.ridge(ctx, w, 470, 40, 0.004, 0, '#3b3374', '#1d1840', 1.3);
    Art.ridge(ctx, w, 540, 22, 0.007, 0, '#8c86c9', '#4a4590', 2.1);
    for (let i = 0; i < Math.ceil(w / 70) + 1; i++) {
      const x = i * 70 + Art.hash(i) * 40;
      Art.pine(ctx, x, Art.ridgeY(x, 540, 22, 0.007, 0, 2.1) + 6, 40 + Art.hash(i + 9) * 30, '#2b2560', '#b9b4ea');
    }
  }
  function frontGround(ctx) { Art.ridge(ctx, view.w, GY, 6, 0.005, 0, '#e4e0ff', '#9f99dc', 0.5); }
  function newMan(L, alive) {
    return {
      x: L.manX, y: L.gy, size: L.size, sy: 1, rot: 0, jump: 0, lean: 0,
      face: alive ? 'open' : 'closed', mood: null, blinkT: 2,
      parts: { body: alive ? 1 : 0, head: alive ? 1 : 0, scarf: alive ? 1 : 0, hat: alive ? 1 : 0 },
      lit: alive ? 1 : 0, arms: alive ? 1 : 0, aL: -0.5, aR: -0.5, headDy: 0, hatDy: 0, hatRot: 0,
      lantern: null, letter: false, alive: !!alive
    };
  }
  /* 活过来之后的小动作：轻轻摇摆、眨眼；mood 可以临时换成 happy / worry */
  function idle(m, T, dt) {
    if (!m.alive) return;
    m.rot = (m.lean || 0) + Math.sin(T * 1.7) * 0.025;
    if (m.mood) { m.face = m.mood; return; }
    m.blinkT -= dt;
    if (m.blinkT < 0) {
      m.face = 'closed';
      if (m.blinkT < -0.13) { m.face = 'open'; m.blinkT = 2.4 + Math.random() * 3; }
    } else m.face = 'open';
  }
  async function hop(m, h) {
    h = h || 22;
    m.hopping = true;
    await E.tween(m, 'sy', 0.86, 0.1);
    E.tween(m, 'sy', 1.06, 0.18);
    await E.tween(m, 'jump', -h, 0.2, 'out');
    E.tween(m, 'sy', 1, 0.25);
    await E.tween(m, 'jump', 0, 0.22, 'in');
    m.hopping = false;
  }
  function walkAnim(m, moving, T) {
    if (m.hopping) return;
    if (moving) { m.jump = -Math.abs(Math.sin(T * 10)) * 8; m.sy = 1 + Math.sin(T * 20) * 0.025; }
    else if (m.jump < 0) { m.jump *= 0.8; m.sy = 1; }
  }
  window.SC = { GY, layout, backdrop, frontGround, newMan, idle, hop, walkAnim, starField };

  /* ======================= 片头 ======================= */
  let LA = layout();
  E.register('title', {
    setup() { LA = layout(); E.Snow.set({ density: 0.7, wind: 0.12 }); E.film(false); E.clock(null); },
    resize() { LA = layout(); },
    run() { E.Au.wind(0.12); },
    draw(ctx, T) {
      backdrop(ctx, T);
      E.Snow.draw(ctx, false);
      Art.house(ctx, LA.hutX, GY, LA.hutW, { lit: 0.2 + 0.08 * Math.sin(T * 2), sign: '雪人邮局' }, T);
      frontGround(ctx);
      E.Snow.draw(ctx, true);
    }
  });

  /* ======================= 第一幕：雪做的邮差 ======================= */
  const B = { chapter: ['第一幕', '雪做的邮差'] };
  let L = layout(), st = null;

  function homes() {
    const h = L.hutW * 0.62, roofTop = L.gy - h - L.hutW * 0.42;
    return {
      scarf: [L.hutX - L.hutW * 0.2, L.gy - h * 0.2, L.size * 0.38],
      hat: [L.hutX + 4, roofTop - L.size * 0.4 * 0.12, L.size * 0.4]
    };
  }
  B.setup = function () {
    L = layout();
    st = { man: newMan(L, false), ball: null, fly: null, star: null, office: 0, onTap: null, busy: false, misses: 0 };
    E.Snow.set({ density: 0.8, wind: 0.12 });
    E.film(true);
    E.clock(null);
  };
  B.resize = function () {
    L = layout();
    if (st) { st.man.x = L.manX; st.man.y = L.gy; st.man.size = L.size; }
  };
  B.run = async function () {
    E.Au.music('lullaby');
    E.Au.wind(0.2);
    await E.lines([
      '平安夜。北边的小山坡上，有一间很小很小的邮局。',
      '它一年只送一封信。今年这一封，马上就要到了。',
      '可是邮局里，还没有邮差。',
      '邮差，得由你亲手堆出来。'
    ]);
    await roll('body');
    E.say('好圆的肚子！', 1.8);
    await E.wait(1.2);
    await roll('head');
    await E.say('他好像还缺了点什么……');
    await dress();
    await E.say('最后，还差一点点魔法。');
    await wakeUp();
    await E.lines(['他醒了。', '邮局的灯，也跟着亮了。', '雪人邮差，上班啦。']);
    await E.wait(0.5);
    E.go('letter');
  };

  /* --- 滚雪球 --- */
  function roll(kind) {
    return new Promise((res) => {
      const body = kind === 'body';
      const tr = L.size * (body ? 0.29 : 0.235);
      const sx = body ? Math.max(40, L.manX - Math.min(160, L.w * 0.3)) : Math.min(L.w - 40, L.manX + Math.min(150, L.w * 0.32));
      st.ball = { kind, x: sx, y: null, r: 12, rot: 0, tr, done: false, res };
      E.hint(body ? '按住雪地，左右拖动，滚一个大雪球' : '再滚一个小一点的雪球，当他的脑袋');
      B.interactive = true;
    });
  }
  function grow(b, amt) {
    if (b.done) return;
    b.r = Math.min(b.tr, b.r + amt);
    if (b.r >= b.tr) finishBall(b);
  }
  async function finishBall(b) {
    b.done = true;
    B.interactive = false;
    E.hint(null);
    E.Au.roll(0);
    E.Au.sfx.pop();
    const m = st.man;
    await E.tween(b, 'x', L.manX, Math.min(1.2, Math.abs(b.x - L.manX) / 300 + 0.3));
    if (b.kind === 'body') {
      E.burst(L.manX, L.gy - b.r, 16, { colors: ['#ffffff', '#e6e2ff', '#c9c3f0'], speed: 140 });
      m.parts.body = 1;
      st.ball = null;
      m.sy = 0.85;
      E.tween(m, 'sy', 1, 0.4, 'back');
    } else {
      b.y = L.gy - b.r;
      const headY = Art.at(m, 175, 140)[1];
      await E.tween(b, 'y', headY - 50, 0.45, 'out');
      await E.tween(b, 'y', headY, 0.2, 'in');
      E.Au.sfx.pop();
      E.burst(L.manX, headY + b.r * 0.7, 14, { colors: ['#ffffff', '#e6e2ff'], speed: 110 });
      m.parts.head = 1;
      st.ball = null;
      m.sy = 0.9;
      E.tween(m, 'sy', 1, 0.4, 'back');
    }
    b.res();
  }

  /* --- 围巾、帽子、树枝手臂 --- */
  function dress() {
    return new Promise((res) => {
      const steps = [
        ['scarf', '轻点屏幕，把邮局墙上那条围巾给他系上'],
        ['hat', '再点一下，把屋顶上那顶帽子给他戴上'],
        ['arms', '再点一下，给他两根树枝当手臂']
      ];
      let i = 0;
      E.hint(steps[0][1]);
      B.interactive = true;
      st.onTap = async () => {
        if (st.busy) return;
        st.busy = true;
        const what = steps[i][0];
        E.hint(null);
        const m = st.man;
        if (what === 'arms') {
          E.Au.sfx.pop();
          m.arms = 0.01;
          await E.tween(m, 'arms', 1, 0.5, 'back');
          const l = Art.handAt(m, -1), r = Art.handAt(m, 1);
          E.burst(l[0], l[1], 8, { speed: 90 });
          E.burst(r[0], r[1], 8, { speed: 90 });
        } else {
          const h = homes()[what], to = Art.partAt(m, what);
          const f = { name: what, x: h[0], y: h[1], x0: h[0], y0: h[1], x1: to[0], y1: to[1], size: h[2], rot: 0, u: 0 };
          st.fly = f;
          E.Au.sfx.paper();
          E.tween(f, 'size', L.size, 0.9);
          E.tween(f, 'rot', what === 'hat' ? TAU : -TAU * 0.5, 0.9);
          await E.tween(f, 'u', 1, 0.9);
          st.fly = null;
          m.parts[what] = 1;
          E.Au.sfx.pop();
          E.burst(to[0], to[1], 14);
          m.sy = 0.92;
          E.tween(m, 'sy', 1, 0.35, 'back');
        }
        E.Au.sfx.chime(5 + i);
        i++;
        st.busy = false;
        if (i >= steps.length) { B.interactive = false; st.onTap = null; res(); }
        else E.hint(steps[i][1]);
      };
    });
  }

  /* --- 摘星星，唤醒雪人 --- */
  function wakeUp() {
    return new Promise((res) => {
      st.star = { x: Math.min(L.w - 50, L.manX + Math.max(110, L.w * 0.22)), y: 150, u: 0, falling: false };
      E.hint('点一下天上最亮的那颗星星');
      B.interactive = true;
      st.onTap = async (p) => {
        const s = st.star;
        if (!s || s.falling) return;
        if (p && Math.hypot(p.x - s.x, p.y - s.y) > 130 && ++st.misses < 3) {
          E.say('是最亮的那一颗，在雪人头顶的右上方。', 2.4);
          return;
        }
        s.falling = true;
        B.interactive = false;
        st.onTap = null;
        E.hint(null);
        E.Au.sfx.chime(8);
        const chest = Art.at(st.man, 175, 268);
        s.x0 = s.x; s.y0 = s.y; s.x1 = chest[0]; s.y1 = chest[1];
        await E.tween(s, 'u', 1, 1.3, 'in');
        st.star = null;
        E.Au.sfx.magic();
        E.shake(6);
        E.burst(s.x1, s.y1, 44, { speed: 280 });
        await E.tween(st.man, 'lit', 1, 0.8);
        await E.wait(0.4);
        const m = st.man;
        m.alive = true;
        m.mood = 'happy';
        hop(m, 26);
        E.tween(st, 'office', 1, 1.2);
        E.Au.sfx.chime(10);
        await E.wait(1.3);
        m.mood = null;
        m.blinkT = 0.5;
        res();
      };
    });
  }
  function drawBigStar(ctx, s, T) {
    let x = s.x, y = s.y;
    if (s.falling) {
      x = s.x0 + (s.x1 - s.x0) * s.u;
      y = s.y0 + (s.y1 - s.y0) * s.u - Math.sin(s.u * Math.PI) * 90;
      if (Math.random() < 0.7) E.burst(x, y, 1, { speed: 30, up: 0, g: 20, life: 0.8, colors: ['#ffe29a', '#ffffff'] });
    }
    const p = 1 + Math.sin(T * 4) * 0.15;
    Art.glow(ctx, x, y, 64 * p, '255,226,154', 0.45);
    Art.star4(ctx, x, y, 17 * p, '#ffe29a');
    Art.star4(ctx, x, y, 7 * p, '#ffffff');
    if (!s.falling) {
      const k = (T % 1.6) / 1.6;
      ctx.strokeStyle = 'rgba(255,226,154,' + (0.6 * (1 - k)).toFixed(3) + ')';
      ctx.lineWidth = 1.5;
      ctx.beginPath(); ctx.arc(x, y, 22 + k * 40, 0, TAU); ctx.stroke();
    }
  }

  B.down = function (p) {
    const b = st.ball;
    if (b && !b.done) { grow(b, (b.tr - 12) * 0.05); return; }
    if (st.onTap) st.onTap(p);
  };
  B.key = function () {
    const b = st.ball;
    if (b && !b.done) { grow(b, (b.tr - 12) * 0.1); return; }
    if (st.onTap) st.onTap(null);
  };
  B.update = function (dt, T) {
    const b = st.ball;
    if (b && !b.done && B.interactive && E.ptr.down) {
      const tx = Math.max(b.r + 4, Math.min(L.w - b.r - 4, E.ptr.x));
      const nx = b.x + (tx - b.x) * Math.min(1, dt * 10);
      const d = nx - b.x;
      b.x = nx;
      b.rot += d / Math.max(8, b.r);
      E.Au.roll(Math.abs(d) / Math.max(dt, 0.001) / 500, 420 + b.r * 3);
      if (Math.abs(d) > 0.6 && Math.random() < 0.35) {
        E.burst(b.x - Math.sign(d) * b.r * 0.7, L.gy - 3, 1, { colors: ['#ffffff'], speed: 40, up: 40, g: 140, life: 0.6, size: 1.8 });
      }
      grow(b, Math.abs(d) * (b.tr - 12) / 650);
    } else if (!b || b.done || !E.ptr.down) E.Au.roll(0);
    if (st.fly) {
      const f = st.fly;
      f.x = f.x0 + (f.x1 - f.x0) * f.u;
      f.y = f.y0 + (f.y1 - f.y0) * f.u - Math.sin(f.u * Math.PI) * 110;
    }
    idle(st.man, T, dt);
  };
  B.draw = function (ctx, T) {
    backdrop(ctx, T);
    E.Snow.draw(ctx, false);
    Art.house(ctx, L.hutX, L.gy, L.hutW, { lit: st.office, sign: '雪人邮局', smoke: st.office > 0.5, mailbox: L.w > 600, wreath: true }, T);
    const h = homes(), m = st.man;
    if (!m.parts.scarf && !(st.fly && st.fly.name === 'scarf')) {
      ctx.fillStyle = '#c9a25a';
      ctx.beginPath(); ctx.arc(h.scarf[0], h.scarf[1] - h.scarf[2] * 0.12, 2.5, 0, TAU); ctx.fill();
      Art.part(ctx, 'scarf', h.scarf[0], h.scarf[1], h.scarf[2], 0.1);
    }
    if (!m.parts.hat && !(st.fly && st.fly.name === 'hat')) Art.part(ctx, 'hat', h.hat[0], h.hat[1], h.hat[2], -0.1);
    frontGround(ctx);
    Art.snowman(ctx, m, T);
    if (st.ball) Art.snowball(ctx, st.ball.x, st.ball.y == null ? L.gy - st.ball.r : st.ball.y, st.ball.r, st.ball.rot);
    if (st.fly) Art.part(ctx, st.fly.name, st.fly.x, st.fly.y, st.fly.size, st.fly.rot);
    if (st.star) drawBigStar(ctx, st.star, T);
    E.drawFx(ctx);
    E.Snow.draw(ctx, true);
  };
  E.register('build', B);

  /* ======================= 第二幕：一封信 ======================= */
  const LT = { chapter: ['第二幕', '一封信'] };
  let ls = null;
  /* 让信落在离雪人有一段距离的地方，必须挪过去才接得到 */
  function farFrom(x) {
    const gap = Math.max(L.size * 0.75, L.w * 0.25);
    const right = x + gap, left = x - gap;
    const okR = right < L.w - 50, okL = left > 50;
    if (okR && okL) return Math.random() < 0.5 ? right : left;
    return okR ? right : okL ? left : L.w / 2;
  }
  LT.setup = function () {
    L = layout();
    const m = newMan(L, true);
    const base = farFrom(m.x);
    ls = { man: m, tx: m.x, env: { x: base, y: -60, base, rot: 0, active: false }, misses: 0, assist: false, caught: null, walking: false };
    E.Snow.set({ density: 0.9, wind: 0.18 });
    E.film(true);
  };
  LT.resize = function () {
    L = layout();
    if (ls) { ls.man.size = L.size; ls.man.y = L.gy; if (!ls.walking) { ls.man.x = Math.min(ls.man.x, L.w - 40); ls.tx = ls.man.x; } }
  };
  LT.run = async function () {
    E.Au.music('lullaby');
    E.Au.wind(0.25);
    E.clock('23:00');
    await E.lines(['晚上十一点整。', '一封信从很高很高的地方，慢慢飘了下来。']);
    E.hint('按住拖动，让雪人去接住那封信');
    ls.env.active = true;
    LT.interactive = true;
    await new Promise((res) => { ls.caught = res; });
    LT.interactive = false;
    E.hint(null);
    E.Au.sfx.chime(9);
    E.Au.sfx.paper();
    const m = ls.man;
    m.letter = true;
    m.mood = 'happy';
    hop(m, 18);
    E.burst(Art.handAt(m, -1)[0], Art.handAt(m, -1)[1], 18);
    await E.wait(1.1);
    m.mood = null;
    document.getElementById('envTo').textContent = E.data.to;
    E.Au.sfx.paper();
    E.show('envelopeView');
    await E.waitTap(document.getElementById('envelopeView'), 10);
    E.show('envelopeView', false);
    await E.wait(0.5);
    await E.lines(['信封上写着：' + E.data.to + '收。', '地址只有一句话：山的那一边，亮着灯的那扇窗。', '必须在午夜钟声响起之前送到。']);
    m.lantern = 0;
    m.aR = -0.15;
    E.tween(m, 'lantern', 1, 0.8);
    E.Au.sfx.chime(6);
    await E.say('雪人提起邮局门口的灯笼，出发了。');
    ls.walking = true;
    ls.tx = L.w + 200;
    await E.wait(2.4);
    E.go('storm');
  };
  LT.update = function (dt, T) {
    const m = ls.man;
    if (LT.interactive && E.ptr.down) ls.tx = Math.max(L.size * 0.3, Math.min(L.w - L.size * 0.3, E.ptr.x));
    const old = m.x;
    if (ls.walking) m.x += 150 * dt;
    else m.x += (ls.tx - m.x) * Math.min(1, dt * 4);
    const moving = Math.abs(m.x - old) > 0.25;
    walkAnim(m, moving, T);
    idle(m, T, dt);
    if (moving) m.rot += Math.max(-0.12, Math.min(0.12, (m.x - old) * 0.03));
    const e = ls.env;
    if (e.active) {
      e.y += (ls.assist ? 58 : 46) * dt;
      if (ls.assist) e.base += (m.x - e.base) * Math.min(1, dt * 0.9);
      e.x = e.base + Math.sin(T * 1.3) * Math.min(70, L.w * 0.15);
      e.rot = Math.sin(T * 2.2) * 0.45;
      const handY = L.gy - L.size * 0.55;
      if (e.y > handY - 30 && Math.abs(e.x - m.x) < L.size * 0.38) {
        e.active = false;
        if (ls.caught) ls.caught();
      } else if (e.y > L.gy - 8) {
        ls.misses++;
        if (ls.misses >= 2) ls.assist = true;
        e.y = -60;
        e.base = ls.assist ? L.w * (0.3 + Math.random() * 0.4) : farFrom(m.x);
        E.say('差一点！风又把信吹回了天上。', 2.2);
        E.Au.sfx.whoosh();
      }
    }
  };
  LT.draw = function (ctx, T) {
    backdrop(ctx, T);
    E.Snow.draw(ctx, false);
    Art.house(ctx, L.hutX, L.gy, L.hutW, { lit: 1, sign: '雪人邮局', smoke: true, mailbox: L.w > 600, wreath: true }, T);
    frontGround(ctx);
    Art.snowman(ctx, ls.man, T);
    if (ls.env.active) Art.envelope(ctx, ls.env.x, ls.env.y, 46, ls.env.rot);
    E.drawFx(ctx);
    E.Snow.draw(ctx, true);
  };
  E.register('letter', LT);
})();
