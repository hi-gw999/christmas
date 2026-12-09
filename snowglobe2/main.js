'use strict';
/* main.js —— 引擎：相机（环绕/路径/定点）、水晶球摇晃物理、雪与粒子、精灵组装、输入、主循环。
   剧情在 story.js（通过全局 E 调用这里的能力）。
   绘制顺序：背景 → 天空精灵（星、月、远景光斑、冰面底色）→ 冰湖笔触 → 中间精灵（冰湖上的东西、树后的挂饰）
            → 水晶球笔触 → 前景精灵（树前的挂饰、特效、信封） */

const E = (() => {
  const G = World.G, T = World.T, STAR = World.STAR, LK = World.LAKE, LY = LK.LY;
  const clamp = (x, a = 0, b = 1) => Math.max(a, Math.min(b, x));
  const lerp = (a, b, t) => a + (b - a) * t;
  const ease = (t) => t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
  const easeOut = (t) => 1 - Math.pow(1 - t, 3);
  const backOut = (t) => { const c = 1.7; return 1 + (c + 1) * Math.pow(t - 1, 3) + c * Math.pow(t - 1, 2); };
  const R = Math.random;
  const PARAM = new URLSearchParams(location.search);
  const COARSE = matchMedia('(pointer: coarse)').matches;
  const REDUCED = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const Q = PARAM.get('q') ? +PARAM.get('q') : (COARSE ? 0.72 : 1);

  /* —— 全局状态 —— */
  const S = {
    t: 0, act: 'boot',
    prog: new Float32Array([1, 1, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0]),
    theme: 0, frost: 0, flash: 0, bloom: 0.45, aurora: 0.55, glassA: 1,
    letterA: 0, tip: null, tipGlow: 0,
    starPower: 0, starCall: 0, giftOpen: 0,
    // 按住树时：warm 是暖光爬到的高度（0~1），ember 是指尖下那一点光
    warm: 0, ember: { p: [0, 0, 0], a: 0 },
    // 树上一圈圈荡开的光（轻点树、或者自己隔一会儿从树底往上走一道）：{ h 高度比例, t0 }
    pulses: [], shine: -1,
    // 心形气球：home 是拴着的位置（底部），show 由剧情决定显不显示，free 放飞中
    balloon: { home: [10.2, -1.6, 7.2], p: [10.2, -1.6, 7.2], a: 0, show: false, free: false, vy: 0, away: -99 },
    joy: { cats: 0, snowman: 0 },
    globe: { a: 0, av: 0, b: 0, bv: 0, swirl: 0 },
    ornaments: [], gather: 0,
    // 玻璃外的冰湖：lakeVis 湖景显现，away 镜头离开水晶球（收起球边的光斑），constA 星座完成后的光晕
    lakeVis: 0, away: 0, constA: 0,
    lit: [0, 0, 0, 0, 0], flick: [0, 0, 0, 0, 0], call: -1, stars: [0, 0, 0, 0, 0],
    vil: { po: 0, h: [0, 0, 0, 0], mailCall: 0 },
    spirit: { p: [0, 0, 0], a: 0, size: 1 },
    env: { p: [0, 0, 0], a: 0, size: 2, stamp: 0, rot: 0 },
    hare: { p: LK.hare.slice(), arc: 0 },
    fish: { th: 0, dash: 0, p: LK.fish.slice(), head: 0 },
  };

  /* —— 小工具：补间与计时（跟随画面时间，切后台时自动暂停）—— */
  const tweens = [], timers = [];
  function tween(obj, key, to, dur, fn = ease, delay = 0) {
    return new Promise((res) => tweens.push({ obj, key, from: null, to, dur: Math.max(0.001, dur), fn, t: -delay, res }));
  }
  function wait(sec) { return new Promise((res) => timers.push({ t: sec, res })); }
  function stepTweens(dt) {
    for (let i = tweens.length - 1; i >= 0; i--) {
      const w = tweens[i]; w.t += dt;
      if (w.t < 0) continue;
      if (w.from === null) w.from = w.obj[w.key];
      const k = clamp(w.t / w.dur);
      w.obj[w.key] = lerp(w.from, w.to, w.fn(k));
      if (k >= 1) { tweens.splice(i, 1); w.res(); }
    }
    for (let i = timers.length - 1; i >= 0; i--) { timers[i].t -= dt; if (timers[i].t <= 0) { timers[i].res(); timers.splice(i, 1); } }
  }
  function killTweens(obj) { for (let i = tweens.length - 1; i >= 0; i--) if (!obj || tweens[i].obj === obj) tweens.splice(i, 1); }
  function killKey(obj, key) { for (let i = tweens.length - 1; i >= 0; i--) if (tweens[i].obj === obj && tweens[i].key === key) tweens.splice(i, 1); }
  /* 闪白：减少动态效果时只留一点点 */
  function flash(v, dur = 0.8) {
    killKey(S, 'flash');
    S.flash = Math.max(S.flash, v * (REDUCED ? 0.3 : 1));
    return tween(S, 'flash', 0, dur, easeOut);
  }

  /* —— 相机 —— */
  const cam = { pos: [0, 9, 70], look: [0, 4, 0], fov: 0.87, mode: null, user: { yaw: 0, pitch: 0, zoom: 1, vy: 0, vp: 0, drag: false, idle: 0 } };
  let W = 1, H = 1, cssW = 1, cssH = 1, dpr = 1;
  let V, P, VP, IVP, right = [1, 0, 0], up = [0, 1, 0];

  function orbit(o) { cam.mode = Object.assign({ type: 'orbit', target: [0, 5, 0], yaw: 0, pitch: 0.1, fov: 50, fitH: 13, fitW: 13, k: 2.6, free: false, inside: false }, o); }
  function path(o) {
    const pts = [cam.pos.slice()].concat(o.pts), looks = [cam.look.slice()].concat(o.looks);
    cam.mode = Object.assign({ type: 'path', t0: S.t, dur: 2.5, fov: (cam.fov * 180) / Math.PI, k: 9 }, o, { pts, looks });
  }
  /* 定点机位：站在 pos 看向 look，可以拖动左右张望（松手慢慢回正） */
  function rig(o) { cam.mode = Object.assign({ type: 'rig', fov: 55, k: 1.2 }, o); }
  function crom(pts, u) {
    const n = pts.length - 1, f = Math.min(n - 1e-6, Math.max(0, u * n)), i = Math.floor(f), t = f - i;
    const p0 = pts[Math.max(0, i - 1)], p1 = pts[i], p2 = pts[i + 1], p3 = pts[Math.min(n, i + 2)];
    return [0, 1, 2].map((k) => 0.5 * (2 * p1[k] + (-p0[k] + p2[k]) * t + (2 * p0[k] - 5 * p1[k] + 4 * p2[k] - p3[k]) * t * t + (-p0[k] + 3 * p1[k] - 3 * p2[k] + p3[k]) * t * t * t));
  }
  function orbitPose(m, zoom = 1) {
    let fov = m.fov * Math.PI / 180;
    const th = Math.tan(fov / 2), asp = cssW / cssH;
    let dist = m.dist || Math.max(m.fitH / th, m.fitW / (th * asp));
    const u = cam.user, yaw = m.yaw + u.yaw + (REDUCED ? 0 : Math.sin(S.t * 0.13) * 0.035);
    const pitch = clamp(m.pitch + u.pitch + (REDUCED ? 0 : Math.sin(S.t * 0.09) * 0.015), -0.25, 1.1);
    if (m.inside) {
      const off = [m.target[0] - G.c[0], m.target[1] - G.c[1], m.target[2] - G.c[2]];
      const d = [Math.sin(yaw) * Math.cos(pitch), Math.sin(pitch), Math.cos(yaw) * Math.cos(pitch)];
      const b = off[0] * d[0] + off[1] * d[1] + off[2] * d[2], c = off[0] ** 2 + off[1] ** 2 + off[2] ** 2 - 11 * 11;
      dist = Math.min(dist, -b + Math.sqrt(Math.max(0, b * b - c)));
      // 球里地方有限：放大就是真的走近，缩小就把镜头放广
      if (zoom <= 1) dist *= zoom;
      else fov = Math.min(1.95, 2 * Math.atan(th * zoom));
    } else dist *= zoom;
    const t = m.target;
    return { pos: [t[0] + dist * Math.sin(yaw) * Math.cos(pitch), t[1] + dist * Math.sin(pitch), t[2] + dist * Math.cos(yaw) * Math.cos(pitch)], look: t.slice(), fov };
  }
  function rigPose(m) {
    const bob = REDUCED ? 0 : Math.sin(S.t * 0.8) * 0.06;
    return turnLook([m.pos[0], m.pos[1] + bob, m.pos[2]], [m.look[0], m.look[1] + bob, m.look[2]], m.fov * Math.PI / 180);
  }
  /* 站在 pos 看向 look：叠加用户拖动的环顾角度和缩放（定点机位、飞行路径共用） */
  function turnLook(pos, look, fovR) {
    const u = cam.user;
    let d = [look[0] - pos[0], look[1] - pos[1], look[2] - pos[2]];
    const yaw = -clamp(u.yaw, -0.75, 0.75), pit = clamp(u.pitch, -0.3, 0.5);
    if (yaw || pit) {
      const cy = Math.cos(yaw), sy = Math.sin(yaw);
      d = [d[0] * cy + d[2] * sy, d[1], -d[0] * sy + d[2] * cy];
      const hl = Math.hypot(d[0], d[2]) || 1e-6, L = Math.hypot(d[0], d[1], d[2]);
      const el = clamp(Math.atan2(d[1], hl) + pit, -1.2, 1.3);
      d = [d[0] / hl * Math.cos(el) * L, Math.sin(el) * L, d[2] / hl * Math.cos(el) * L];
    }
    return { pos, look: [pos[0] + d[0], pos[1] + d[1], pos[2] + d[2]], fov: Math.min(1.95, fovR * clamp(u.zoom, 0.5, 1.5)) };
  }
  function updateCam(dt) {
    const m = cam.mode, u = cam.user;
    if (!m) return;
    if (!u.drag) {
      u.yaw += u.vy * dt; u.pitch += u.vp * dt;
      u.vy *= Math.exp(-dt * 3); u.vp *= Math.exp(-dt * 3);
      if (!m.free) { u.yaw *= Math.exp(-dt * 1.6); u.pitch *= Math.exp(-dt * 1.6); }
    }
    if (m.drift && !u.drag && !REDUCED && u.idle > 2.5) u.yaw += dt * m.drift * Math.min(1, (u.idle - 2.5) / 2.5);
    if (m.free) u.pitch = clamp(u.pitch, -0.3 - m.pitch, 0.75 - m.pitch);
    let goal;
    if (m.type === 'orbit') goal = orbitPose(m, u.zoom);
    else if (m.type === 'rig') goal = rigPose(m);
    else {
      const k = (m.ease || ease)(clamp((S.t - m.t0) / m.dur));
      goal = turnLook(crom(m.pts, k), crom(m.looks, k), m.fov * Math.PI / 180);
    }
    const a = 1 - Math.exp(-dt * m.k);
    for (let i = 0; i < 3; i++) { cam.pos[i] += (goal.pos[i] - cam.pos[i]) * a; cam.look[i] += (goal.look[i] - cam.look[i]) * a; }
    cam.fov += (goal.fov - cam.fov) * a;
  }
  function snapCam() { // 直接跳到目标机位（调试跳幕、跳到结尾时用）
    const m = cam.mode; if (!m) return;
    const g = m.type === 'orbit' ? orbitPose(m, cam.user.zoom) : m.type === 'rig' ? rigPose(m) : { pos: m.pts[m.pts.length - 1], look: m.looks[m.looks.length - 1], fov: m.fov * Math.PI / 180 };
    cam.pos = g.pos.slice(); cam.look = g.look.slice(); cam.fov = g.fov;
  }
  function matrices() {
    V = M.lookAt(cam.pos, cam.look, [0, 1, 0]);
    P = M.persp(cam.fov, W / H, 0.1, 900);
    VP = M.mul(P, V); IVP = M.inv(VP);
    right = [V[0], V[4], V[8]]; up = [V[1], V[5], V[9]];
  }
  function project(p) {
    const c = M.xf(VP, p[0], p[1], p[2]);
    if (c[3] <= 0.05) return null;
    return { x: (c[0] / c[3] * 0.5 + 0.5) * cssW, y: (0.5 - c[1] / c[3] * 0.5) * cssH, w: c[3] };
  }
  function ray(x, y) {
    const nx = x / cssW * 2 - 1, ny = 1 - y / cssH * 2;
    const a = M.xf(IVP, nx, ny, -1), b = M.xf(IVP, nx, ny, 1);
    const o = [a[0] / a[3], a[1] / a[3], a[2] / a[3]], e = [b[0] / b[3], b[1] / b[3], b[2] / b[3]];
    const d = [e[0] - o[0], e[1] - o[1], e[2] - o[2]], l = Math.hypot(...d);
    return { o, d: [d[0] / l, d[1] / l, d[2] / l] };
  }
  function forward() {
    const d = [cam.look[0] - cam.pos[0], cam.look[1] - cam.pos[1], cam.look[2] - cam.pos[2]], l = Math.hypot(...d) || 1;
    return [d[0] / l, d[1] / l, d[2] / l];
  }
  /* 镜头正前方 dist 处的点（信封飞到眼前用） */
  function ahead(dist, upOff = 0) {
    const f = forward();
    return [cam.pos[0] + f[0] * dist + up[0] * upOff, cam.pos[1] + f[1] * dist + up[1] * upOff, cam.pos[2] + f[2] * dist + up[2] * upOff];
  }
  /* 让宽 2*halfW、高 2*halfH 的东西完整入画所需的距离 */
  function fitDist(halfW, halfH, fovDeg) {
    const th = Math.tan(fovDeg * Math.PI / 360), asp = cssW / cssH;
    return Math.max(halfH / th, halfW / (th * asp));
  }

  /* —— 水晶球摇晃：绕底座弹簧摆动 —— */
  let model = M.ident();
  function shake(ix, iz = 0) {
    const g = S.globe;
    g.av += ix; g.bv += iz;
    S.globe.swirl = Math.min(3, S.globe.swirl + (Math.abs(ix) + Math.abs(iz)) * 0.9);
  }
  function updateGlobe(dt) {
    const g = S.globe;
    g.av += (-38 * g.a - 4.2 * g.av) * dt; g.a += g.av * dt;
    g.bv += (-38 * g.b - 4.2 * g.bv) * dt; g.b += g.bv * dt;
    g.a = clamp(g.a, -0.22, 0.22); g.b = clamp(g.b, -0.16, 0.16);
    g.swirl *= Math.exp(-dt * 0.55);
    const py = -10, ca = Math.cos(g.a), sa = Math.sin(g.a), cb = Math.cos(g.b), sb = Math.sin(g.b);
    // R = Rz(a) * Rx(b)，绕 (0,py,0) 旋转，再整体平移一点
    const r = [ca, sa, 0, -sa * cb, ca * cb, sb, sa * sb, -ca * sb, cb];
    const tx = -g.a * 1.2;
    model = new Float32Array([r[0], r[1], r[2], 0, r[3], r[4], r[5], 0, r[6], r[7], r[8], 0,
      -(r[3] * py) + tx, py - r[4] * py, -(r[5] * py), 1]);
  }
  const toGlobe = (p) => { const v = M.xf(model, p[0], p[1], p[2]); return [v[0], v[1], v[2]]; };

  /* —— 粒子 —— */
  const snow = [], outer = [], fx = [], lakeSnow = [], skyStars = [], meteors = [], near = [];
  const NB = 6.5; // 前景雪片所在盒子的半径
  const NS = Math.round(380 * Q);
  function spawnSnow(s, top) {
    for (;;) {
      const x = (R() * 2 - 1) * 10.5, z = (R() * 2 - 1) * 10.5, y = top ? 9 + R() * 7.5 : 0.3 + R() * 15;
      if (Math.hypot(x, y - G.c[1], z) < 11.2) { s.x = x; s.y = y; s.z = z; break; }
    }
    s.vx = s.vz = 0; s.vy = -0.2 - R() * 0.3; s.settled = false; s.gather = null; s.a = 1;
  }
  function initParticles() {
    for (let i = 0; i < NS; i++) { // 球里只有雪（不再混彩纸屑）
      const s = { s: 0.06 + R() * 0.12, conf: false, col: [1, 1, 1], rot: R() * 6, vr: (R() - 0.5) * 6 };
      spawnSnow(s, false);
      if (R() < 0.45) { s.y = World.groundY(s.x, s.z) + 0.03; s.settled = true; }
      snow.push(s);
    }
    const warm = [[1, .86, .58], [1, .95, .85], [.85, .88, .55], [1, .7, .72]];
    for (let i = 0; i < 46; i++) outer.push({ k: 'bokeh', p: [(R() - 0.5) * 100, -14 + R() * 52, -32 - R() * 40], s: 1.6 + R() * 5, col: warm[i % 4], a: 0.1 + R() * 0.24, ph: R() * 6 });
    for (let i = 0; i < 20; i++) outer.push({ k: 'burst', p: [(R() - 0.5) * 80, -8 + R() * 40, -26 - R() * 22], s: 3 + R() * 4.5, col: [1, 1, 1], a: 0.25 + R() * 0.25, ph: R() * 6, rot: R() * 6 });
    for (let i = 0; i < Math.round(150 * Q); i++) outer.push({ k: 'dot', fall: 0.5 + R() * 1.3, p: [(R() - 0.5) * 80, -15 + R() * 50, -40 + R() * 66], s: 0.1 + R() * 0.25, col: [1, 1, 1], a: 0.4 + R() * 0.4, ph: R() * 6 });
    for (let i = 0; i < 26; i++) outer.push({ k: 'streak', fall: 7 + R() * 6, p: [(R() - 0.5) * 70, -15 + R() * 50, -16 - R() * 26], s: 1.4 + R() * 1.6, col: [1, 1, 1], a: 0.14 + R() * 0.16, ph: R() * 6 });
    for (let i = 0; i < 14; i++) outer.push({ k: 'flake', fall: 0.25 + R() * 0.35, p: [(R() - 0.5) * 90, -10 + R() * 46, -34 - R() * 36], s: 2.2 + R() * 3.2, col: [.86, .9, 1], a: 0.1 + R() * 0.12, ph: R() * 6, rot: R() * 6 });
    for (let i = 0; i < (REDUCED ? 0 : 22); i++) near.push({ p: [(R() - 0.5) * 2 * NB, (R() - 0.5) * 2 * NB, (R() - 0.5) * 2 * NB], s: 0.05 + R() * 0.11, fall: 0.3 + R() * 0.45, ph: R() * 6, a: 0.16 + R() * 0.16 });
    const cl = [[-11, -7.5, 5, 7], [11.5, -8, 4, 6.5], [-7, -10.2, 8.5, 6], [7.5, -10.4, 9, 6.5], [0, -11, 10.5, 7], [-13, -9.5, -1, 6], [13, -9.5, -1, 6]];
    cl.forEach(([x, y, z, s]) => outer.push({ k: 'cloud', p: [x, y, z], s, col: [.9, .88, .93], a: 0.55, occ: 0.85, ph: R() * 6 }));
    // 冰湖上空的雪（跟着镜头循环）与满天星（固定种子，每次看到的星空一样）
    for (let i = 0; i < Math.round(130 * Q); i++) lakeSnow.push({ x: (R() - 0.5) * 70, y: R() * 26, z: (R() - 0.5) * 70, fall: 0.7 + R() * 1.2, ph: R() * 6, s: 0.09 + R() * 0.16 });
    const RS = World.rng(77);
    for (let i = 0; i < 200; i++) {
      const az = RS() * Math.PI * 2, el = 0.05 + Math.pow(RS(), 0.75) * 1.25, d = 600, big = RS() < 0.08;
      skyStars.push({ p: [Math.sin(az) * Math.cos(el) * d, LY + Math.sin(el) * d * 0.8, -120 + Math.cos(az) * Math.cos(el) * d],
        big, s: big ? 3.6 + RS() * 2.2 : 1.1 + RS() * 1.7, ph: RS() * 6, sp: 0.6 + RS() * 2, col: RS() < 0.3 ? [.8, .88, 1] : [1, .95, .86], a: big ? 0.95 : 0.45 + RS() * 0.45 });
    }
  }
  function updateParticles(dt) {
    const sw = S.globe.swirl, g = S.globe;
    for (const s of snow) {
      s.rot += s.vr * dt;
      if (s.gather) {
        const k = clamp((S.t - s.gather.t0) / s.gather.d);
        const th = s.gather.th + k * 4.5, rr = lerp(s.gather.r0, s.gather.r1, easeOut(k));
        const y = lerp(s.gather.y0, s.gather.y1, ease(k));
        s.x = lerp(s.gather.x0, T.x + Math.cos(th) * rr, ease(k)); s.z = lerp(s.gather.z0, T.z + Math.sin(th) * rr, ease(k)); s.y = y;
        s.a = 1 - clamp((k - 0.7) / 0.3);
        if (k >= 1) { spawnSnow(s, true); s.a = 0; s.delay = 2 + R() * 6; }
        continue;
      }
      if (s.delay > 0) { s.delay -= dt; s.a = 0; continue; }
      s.a = Math.min(1, s.a + dt * 0.8);
      if (s.settled) {
        if (sw > 0.25 && R() < sw * dt * 2.2) { s.settled = false; s.vy = 1.2 + R() * 2.5 * Math.min(sw, 2); s.vx = (R() - 0.5) * 2; s.vz = (R() - 0.5) * 2; }
        else continue;
      }
      const dx = s.x - T.x, dz = s.z - T.z, r = Math.hypot(dx, dz) || 1;
      s.vx += (-dz / r * sw * 2.2 - g.av * 2.5) * dt;
      s.vz += (dx / r * sw * 2.2) * dt;
      s.vy += (-0.55 + sw * 0.35 * (s.y < 6 ? 1 : 0.2)) * dt;
      const drag = Math.exp(-dt * (s.conf ? 1.6 : 1.1));
      s.vx *= drag; s.vy *= drag; s.vz *= drag;
      s.vy = Math.max(s.vy, s.conf ? -0.9 : -0.6);
      s.x += s.vx * dt; s.y += s.vy * dt; s.z += s.vz * dt;
      const ox = s.x - G.c[0], oy = s.y - G.c[1], oz = s.z - G.c[2], d = Math.hypot(ox, oy, oz);
      if (d > 11.3) { const f = 11.3 / d; s.x = G.c[0] + ox * f; s.y = G.c[1] + oy * f; s.z = G.c[2] + oz * f; s.vx *= -0.3; s.vy *= -0.3; s.vz *= -0.3; }
      const gy = World.groundY(s.x, s.z) + 0.03;
      if (s.y < gy) { s.y = gy; s.vx = s.vy = s.vz = 0; s.settled = true; s.vr = 0; }
    }
    for (const o of outer) {
      if (!o.fall) continue;
      o.p[1] -= o.fall * dt; o.p[0] += Math.sin(S.t * 0.5 + o.ph) * 0.2 * dt;
      if (o.k === 'flake') o.rot += dt * 0.08;
      if (o.p[1] < -18) { o.p[1] = 36; o.p[0] = (R() - 0.5) * 80; }
      if (Math.hypot(o.p[0], o.p[1] - 5, o.p[2]) < 12.6 && o.k === 'dot') o.hide = true; else o.hide = false;
    }
    if (S.away > 0.01) {
      for (const s of lakeSnow) {
        s.y -= s.fall * dt; s.x += Math.sin(S.t * 0.4 + s.ph) * 0.25 * dt;
        if (s.y < -1) s.y += 27;
      }
    }
    // 偶尔从球顶补一点新雪
    if (S.act !== 'boot' && R() < dt * 2.5) {
      const s = snow[(R() * snow.length) | 0];
      if (s.settled && !s.gather && R() < 0.5) spawnSnow(s, true);
    }
    // 前景雪片：慢慢落、轻轻飘，出了镜头周围的盒子就从另一边绕回来
    for (const f of near) {
      f.p[1] -= f.fall * dt; f.p[0] += Math.sin(S.t * 0.5 + f.ph) * 0.18 * dt;
      for (let k = 0; k < 3; k++) { const r = f.p[k] - cam.pos[k]; if (r > NB) f.p[k] -= 2 * NB; else if (r < -NB) f.p[k] += 2 * NB; }
    }
    // 心形气球：拴着时轻轻晃，放开后慢慢飘上天，飘远了过一会儿再回来
    const bl = S.balloon;
    if (bl.free) {
      bl.vy = Math.min(3.2, bl.vy + dt * 1.4); bl.p[1] += bl.vy * dt; bl.p[0] += Math.sin(S.t * 0.7) * 0.6 * dt; bl.p[2] -= dt * 0.8;
      if (bl.p[1] > 46) { bl.free = false; bl.away = S.t; bl.a = 0; bl.p = bl.home.slice(); bl.vy = 0; }
    }
    const blShow = bl.show && !bl.free && S.t - bl.away > 6;
    bl.a += ((blShow || bl.free ? 1 : 0) - bl.a) * Math.min(1, dt * (bl.free ? 3 : 1.2));
    // 冰下的鱼慢慢绕圈，被惊动时游快一点
    const f = S.fish;
    f.dash *= Math.exp(-dt * 1.1);
    f.th += dt * (0.2 + f.dash * 1.8);
    f.p = [LK.fish[0] + Math.cos(f.th) * 5, LK.fish[1], LK.fish[2] + Math.sin(f.th) * 5];
    f.head = f.th + Math.PI / 2;
    for (let i = 0; i < 5; i++) S.flick[i] *= Math.exp(-dt * 3);
    for (let i = S.pulses.length - 1; i >= 0; i--) if (S.t - S.pulses[i].t0 > 3.2) S.pulses.splice(i, 1);
    for (let i = meteors.length - 1; i >= 0; i--) if (S.t - meteors[i].t0 > meteors[i].dur * 1.4) meteors.splice(i, 1);
    for (let i = fx.length - 1; i >= 0; i--) {
      const f = fx[i]; f.life += dt;
      if (f.life >= f.max) { fx.splice(i, 1); continue; }
      f.v[1] -= (f.g || 0) * dt;
      const d = Math.exp(-dt * (f.drag || 1.5));
      f.v[0] *= d; f.v[1] *= d; f.v[2] *= d;
      f.p[0] += f.v[0] * dt; f.p[1] += f.v[1] * dt; f.p[2] += f.v[2] * dt;
      f.rot = (f.rot || 0) + (f.spin || 0) * dt;
    }
  }
  /* 让一部分雪花沿螺旋聚拢成树形（“雪变成了一棵树”）*/
  function gatherSnow(dur) {
    let n = 0;
    for (const s of snow) {
      if (s.conf || R() > 0.75) continue;
      const t = R(), y1 = T.y0 + t * T.h;
      s.gather = { t0: S.t + R() * 0.6, d: dur * (0.7 + 0.3 * R()), x0: s.x, y0: s.y, z0: s.z, y1, th: R() * 6.28, r0: 5 + R() * 3, r1: World.radiusAt(y1) * (0.4 + 0.6 * R()) };
      s.settled = false; n++;
    }
    return n;
  }
  function burst(p, o = {}) {
    const n = Math.max(1, Math.round((o.n || 14) * (REDUCED ? 0.5 : 1)));
    for (let i = 0; i < n; i++) {
      const a = R() * 6.283, b = Math.acos(2 * R() - 1), sp = (o.speed || 2.2) * (0.4 + 0.6 * R());
      fx.push({ p: p.slice(), v: [Math.sin(b) * Math.cos(a) * sp, Math.cos(b) * sp + (o.up || 0), Math.sin(b) * Math.sin(a) * sp],
        life: 0, max: (o.life || 1.1) * (0.6 + 0.6 * R()), name: o.names ? o.names[i % o.names.length] : 'spark4', size: (o.size || 0.35) * (0.6 + 0.7 * R()),
        col: o.cols ? o.cols[i % o.cols.length] : [1, 0.92, 0.75], g: o.g || 0, drag: o.drag || 1.6, spin: (R() - 0.5) * 4, rot: R() * 6, inGlobe: o.inGlobe !== false, front: o.front, lake: o.lake });
    }
  }
  function floater(p, name, o = {}) {
    fx.push({ p: p.slice(), v: o.v || [0, 1.1, 0], life: 0, max: o.max || 1.8, name, size: o.size || 0.6, col: o.col || [1, 1, 1], g: 0, drag: o.drag || 0.4, spin: o.spin || 0, rot: o.rot || 0,
      inGlobe: o.inGlobe !== false, front: o.front !== false, fadeIn: 0.15, alpha: o.alpha, grow: o.grow, occ: o.occ, lake: o.lake });
  }
  /* 冰面上一圈圈荡开的波纹（平贴在冰上） */
  function ripple(p, col = [.75, .85, 1], o = {}) {
    const inG = !!o.inGlobe;
    fx.push({ p: p.slice(), v: [0, 0, 0], life: 0, max: o.max || 1.6, name: 'ring', size: o.size || 0.9, grow: o.grow || 5, col, g: 0, drag: 1, spin: 0, rot: 0, inGlobe: inG, mode: 'g', occ: 0, lake: inG ? undefined : true, alpha: o.alpha || 0.7 });
  }
  /* 轻点球里的雪地：附近落着的雪被扬起来 */
  function puff(p, r = 2.4, power = 1) {
    for (const s of snow) {
      if (s.gather) continue;
      const dx = s.x - p[0], dz = s.z - p[2], dd = Math.hypot(dx, dz);
      if (dd > r || s.y > p[1] + 1.5) continue;
      const k = 1 - dd / r;
      s.settled = false; s.delay = 0; s.a = 1;
      s.vy = (1.4 + R() * 2.4) * power * (0.4 + k);
      s.vx = dx / (dd || 1) * (0.6 + R()) * power * k * 1.8;
      s.vz = dz / (dd || 1) * (0.6 + R()) * power * k * 1.8;
    }
  }
  /* 流星：从屏幕上这一点所在的夜空划过 */
  function meteor(x, y) {
    const { o, d } = ray(x, y), dist = 300;
    const p = [o[0] + d[0] * dist, o[1] + d[1] * dist, o[2] + d[2] * dist];
    const s = REDUCED ? 0.6 : 1, len = 130 * s;
    meteors.push({ p, v: [(-right[0] - up[0] * 0.55) * len, (-right[1] - up[1] * 0.55) * len, (-right[2] - up[2] * 0.55) * len], t0: S.t, dur: 1.1, s: 4.5 });
  }

  /* —— 场景里的固定物件 —— */
  const gy = World.groundY;
  const PROPS = {
    snowman: [-4.4, gy(-4.4, 3.4), 3.4], cats: [-0.8, gy(-0.8, 5.4), 5.4],
    gift: [2.5, gy(2.5, 4.4), 4.4], giftW: [3.8, gy(3.8, 2.9), 2.9],
  };
  const PRESET = World.spots(8, 42, 0.1, 0.82).map((s, i) => ({ p: s.p, a: ['baubleR', 'goldstar'][i % 2], b: ['pearl', 'rose', 'star5'][i % 3], size: 0.5, born: -1, preset: true }));
  const DECOR = [];
  World.spots(16, 7, 0.08, 0.84).forEach((s) => DECOR.push({ p: s.p, n: 'rose', size: 0.85 + s.r * 0.5, col: [1, 1, 1] }));
  World.spots(6, 8, 0.15, 0.7).forEach((s) => DECOR.push({ p: s.p, n: 'bow', size: 1.1 + s.r * 0.3, col: [1, 1, 1] }));
  World.spots(18, 9, 0.05, 0.9).forEach((s) => DECOR.push({ p: s.p, n: 'pearl', size: 0.32 + s.r * 0.15, col: [1, 1, 1] }));
  World.spots(22, 10, 0.05, 0.9).forEach((s) => DECOR.push({ p: s.p, n: 'star5', size: 0.45 + s.r * 0.35, col: [1, 1, 1], glow: 1 }));
  World.spots(30, 11, 0.02, 0.95).forEach((s) => DECOR.push({ p: [s.p[0] * 1.02, s.p[1], s.p[2]], n: 'glow', size: 0.22, col: [0.55, 0.95, 1], glow: 1 }));
  const LIGHTS = World.spots(90, 12, 0.03, 0.94).map((s) => ({ p: s.p, ph: s.r * 6.28, size: 0.42 + s.r * 0.6, h: s.t }));
  // 樱粉色从树顶的星星往下流（与 gl.js 里笔触的波前一致）
  const tmAt = (y) => clamp((S.theme * 1.5 - (1 - clamp(y / 12))) / 0.5);
  // 冰湖物件的落脚点
  const LANT_H = 4.4, HEAD = 0.665;
  const lantHead = (i) => { const L = LK.lanterns[i]; return [L[0], LY + LANT_H * HEAD, L[2]]; };
  const PO_B = [LK.po[0], World.groundAt(LK.po[0], LK.po[2]) - 0.3, LK.po[2]];
  const MB_B = [LK.mailbox[0], World.groundAt(LK.mailbox[0], LK.mailbox[2]) - 0.2, LK.mailbox[2]];
  const HOUSE_B = LK.houses.map((h) => [h.p[0], World.groundAt(h.p[0], h.p[2]) - 0.3, h.p[2]]);
  const MB_H = 3.2;

  /* —— 精灵组装 —— */
  const SPF = GL.SP_F, spArr = new Float32Array(GL.SP_CAP * 4 * SPF);
  let atlasMap = null;
  const sky = [], mid = [], front = [];
  let treeAxisDepth = 0, globeFrontDepth = 0;
  function viewDepth(p) { return -(V[2] * p[0] + V[6] * p[1] + V[10] * p[2] + V[14]); }
  /* mode: 'b' 正对镜头；'y' 只绕竖轴转（角色）；'g' 平贴在地面（rot 是朝向）；anchor 'b' 底部对齐 / 't' 顶部对齐；sx 横向拉伸
     lake: 冰湖上的东西——比水晶球远就排在球的笔触之前，比球近就排在最前；远处蒙一层夜雾 */
  function spr(name, p, size, col, a, o = {}) {
    if (a <= 0.003) return;
    const c = atlasMap[name]; if (!c) return;
    const wp = o.world ? p : toGlobe(p);
    const dep = viewDepth(wp);
    if (dep < 0.15) return;
    a *= clamp((dep - 0.4) / 1.6);
    if (a <= 0.003) return;
    const occ = o.occ == null ? 0 : o.occ;
    if (o.lake && o.haze !== false) {
      const hz = clamp((dep - 34) / 300) * 0.7;
      if (hz > 0.001) {
        if (occ > 0.5) col = [col[0] * (1 - hz) + 0.07 * hz, col[1] * (1 - hz) + 0.05 * hz, col[2] * (1 - hz) + 0.072 * hz];
        else a *= 1 - hz * 0.6;
      }
    }
    let pass = o.pass;
    if (!pass) pass = o.lake ? (dep < globeFrontDepth ? front : mid) : (dep > treeAxisDepth ? mid : front);
    pass.push({ c, wp, dep, size, col, a, occ, rot: o.rot || 0, mode: o.mode || 'b', anchor: o.anchor, sx: o.sx || 1 });
  }
  function emit(list, off) {
    list.sort((A, B) => B.dep - A.dep);
    let k = off;
    for (const s of list) {
      if (k >= GL.SP_CAP) break;
      let rx, ry, rz, ux, uy, uz;
      if (s.mode === 'g') {
        const c = Math.cos(s.rot), n = Math.sin(s.rot);
        rx = c; ry = 0; rz = n; ux = -n; uy = 0; uz = c;
      } else {
        if (s.mode === 'y') {
          const tx = cam.pos[0] - s.wp[0], tz = cam.pos[2] - s.wp[2], l = Math.hypot(tx, tz) || 1;
          rx = tz / l; ry = 0; rz = -tx / l; ux = 0; uy = 1; uz = 0;
        } else { rx = right[0]; ry = right[1]; rz = right[2]; ux = up[0]; uy = up[1]; uz = up[2]; }
        if (s.rot) {
          const c = Math.cos(s.rot), n = Math.sin(s.rot);
          const r2 = [rx * c + ux * n, ry * c + uy * n, rz * c + uz * n], u2 = [ux * c - rx * n, uy * c - ry * n, uz * c - rz * n];
          [rx, ry, rz] = r2; [ux, uy, uz] = u2;
        }
      }
      const hh = s.size / 2, hw = hh * s.c.ar * s.sx;
      let cx = s.wp[0], cy = s.wp[1], cz = s.wp[2];
      if (s.anchor === 'b') { cx += ux * hh; cy += uy * hh; cz += uz * hh; }
      else if (s.anchor === 't') { cx -= ux * hh; cy -= uy * hh; cz -= uz * hh; }
      const corners = [[-1, -1, s.c.u0, s.c.v1], [1, -1, s.c.u1, s.c.v1], [1, 1, s.c.u1, s.c.v0], [-1, 1, s.c.u0, s.c.v0]];
      let j = k * 4 * SPF;
      for (const [sx, sy, u, v] of corners) {
        spArr[j] = cx + rx * sx * hw + ux * sy * hh; spArr[j + 1] = cy + ry * sx * hw + uy * sy * hh; spArr[j + 2] = cz + rz * sx * hw + uz * sy * hh;
        spArr[j + 3] = u; spArr[j + 4] = v;
        spArr[j + 5] = s.col[0]; spArr[j + 6] = s.col[1]; spArr[j + 7] = s.col[2]; spArr[j + 8] = s.a;
        spArr[j + 9] = s.occ; spArr[j + 10] = 0;
        j += SPF;
      }
      k++;
    }
    return k - off;
  }
  const wrap = (v, w) => ((v % w) + w * 1.5) % w - w / 2;
  const WARM = [1, .8, .5], WARM2 = [1, .9, .72];
  function lakeSprites(t) {
    const v = S.lakeVis, LW = { world: true, lake: true };
    const fw = forward(), fl = Math.hypot(fw[0], fw[2]) || 1, hx = fw[0] / fl, hz = fw[2] / fl;
    // 冰面底色（跟着镜头铺在前方）+ 一抹天光的反射；天空精灵按远近排序，所以底色放得比反光更远
    spr('solid', [cam.pos[0] + hx * 200, LY - 0.06, cam.pos[2] + hz * 200], 600, [.045, .045, .075], 0.9 * v, { world: true, pass: sky, mode: 'g', occ: 1 });
    spr('glow', [cam.pos[0] + hx * 150, LY - 0.05, cam.pos[2] + hz * 150], 320, [.22, .16, .3], 0.42 * v, { world: true, pass: sky, mode: 'g' });
    // 星空、月亮、信封星座
    for (const s of skyStars) spr(s.big ? 'spark4' : 'dot', s.p, s.s, s.col, v * s.a * (0.6 + 0.4 * Math.sin(t * s.sp + s.ph)), { world: true, pass: sky, rot: s.big ? s.ph : 0 });
    spr('glow', LK.moon, 170, [1, .9, .78], v * 0.16, { world: true, pass: sky });
    spr('moon', LK.moon, 78, [1, 1, 1], v * 0.95, { world: true, pass: sky });
    for (let i = 0; i < 5; i++) {
      const p = LK.stars[i], l = S.stars[i], tw = 0.85 + 0.15 * Math.sin(t * 2.1 + i);
      spr('glow', p, 10 + l * 18 + S.constA * 8, [1, .9, .72], v * (0.1 + l * 0.6) * tw, { world: true, pass: sky });
      spr('spark4', p, 7 + l * 10, [1, .96, .88], v * (0.22 + l * 0.78), { world: true, pass: sky, rot: t * 0.05 + i });
    }
    if (S.constA > 0.01) spr('glow', [0, 90, -330], 140, [1, .82, .72], S.constA * 0.14 * v, { world: true, pass: sky });
    for (const m of meteors) {
      const k = (S.t - m.t0) / m.dur, env = Math.sin(Math.PI * clamp(k));
      for (let j = 0; j < 12; j++) {
        const kk = k - j * 0.02; if (kk < 0 || kk > 1) continue;
        const p = [m.p[0] + m.v[0] * kk, m.p[1] + m.v[1] * kk, m.p[2] + m.v[2] * kk];
        spr(j ? 'glow' : 'spark4', p, m.s * (j ? 1 - j / 14 : 1.7), [1, .95, .85], env * (1 - j / 12), { world: true, pass: sky, rot: t });
      }
    }
    // 灯笼：暗/亮两张图交叠，亮了以后灯头一团光、冰上一汪光、冰里一道倒影
    for (let i = 0; i < 5; i++) {
      const L = LK.lanterns[i], l = clamp(S.lit[i] * (1 - S.flick[i] * 0.7)), head = lantHead(i);
      spr('lanternOff', L, LANT_H, [1, 1, 1], v * (1 - l), { world: true, lake: true, mode: 'y', anchor: 'b', occ: 1 });
      spr('lanternOn', L, LANT_H, [1, 1, 1], v * l, { world: true, lake: true, mode: 'y', anchor: 'b', occ: 1 });
      if (S.call === i) { const c = 0.5 + 0.5 * Math.sin(t * 4); spr('glow', head, 2.4 + c * 1.6, [1, .9, .72], v * (0.25 + 0.3 * c), LW); }
      if (l > 0.01) {
        const fk = REDUCED ? 1 : 0.9 + 0.1 * Math.sin(t * 9 + i * 2);
        spr('glow', head, 3 + l * 5, WARM, v * l * 0.75 * fk, LW);
        spr('glow', [L[0], LY + 0.03, L[2]], 6 + l * 7, WARM, v * l * 0.45, { world: true, lake: true, mode: 'g' });
        spr('refl', [L[0], LY + 0.02, L[2] + 0.08], 4.2, WARM, v * l * 0.42, { world: true, lake: true, mode: 'y', anchor: 't', sx: 1.3 });
      }
    }
    // 冰下的鱼、雪兔
    const f = S.fish;
    spr('glow', f.p, 4.6, [1, .72, .58], v * (0.1 + f.dash * 0.3), { world: true, lake: true, mode: 'g' });
    spr('fish', f.p, 2.6, [1, .86, .74], v * (0.32 + f.dash * 0.5), { world: true, lake: true, mode: 'g', rot: f.head });
    const hr = S.hare;
    spr('hare', [hr.p[0], hr.p[1] + hr.arc, hr.p[2]], 1.45, [1, 1, 1], v, { world: true, lake: true, mode: 'y', anchor: 'b', occ: 1 });
    // 小镇：邮局、小屋、邮筒
    const pl = S.vil.po;
    spr('postOffice', PO_B, LK.poH, [1, 1, 1], v * (1 - pl), { world: true, lake: true, mode: 'y', anchor: 'b', occ: 1 });
    spr('postOfficeLit', PO_B, LK.poH, [1, 1, 1], v * pl, { world: true, lake: true, mode: 'y', anchor: 'b', occ: 1 });
    if (pl > 0.01) {
      spr('glow', [PO_B[0], PO_B[1] + 4.5, PO_B[2] + 0.6], 17, WARM, v * pl * 0.32, LW);
      spr('glow', [PO_B[0], PO_B[1] + 0.35, PO_B[2] + 4], 20, WARM, v * pl * 0.45, { world: true, lake: true, mode: 'g' });
    }
    LK.houses.forEach((h, i) => {
      const b = HOUSE_B[i], l = S.vil.h[i];
      spr(h.k, b, h.h, [1, 1, 1], v * (1 - l), { world: true, lake: true, mode: 'y', anchor: 'b', occ: 1 });
      spr(h.k + 'Lit', b, h.h, [1, 1, 1], v * l, { world: true, lake: true, mode: 'y', anchor: 'b', occ: 1 });
      if (l > 0.01) {
        spr('glow', [b[0], b[1] + h.h * 0.38, b[2] + 0.5], h.h * 1.1, WARM, v * l * 0.26, LW);
        spr('glow', [b[0], b[1] + 0.35, b[2] + 3], h.h * 1.3, WARM, v * l * 0.36, { world: true, lake: true, mode: 'g' });
      }
    });
    spr('mailbox', MB_B, MB_H, [1, 1, 1], v, { world: true, lake: true, mode: 'y', anchor: 'b', occ: 1 });
    if (S.vil.mailCall > 0.01) {
      const c = 0.5 + 0.5 * Math.sin(t * 4);
      spr('glow', [MB_B[0], MB_B[1] + MB_H * 0.62, MB_B[2] + 0.4], 3 + c * 2, [1, .86, .62], v * S.vil.mailCall * (0.3 + 0.4 * c), LW);
    }
    // 冰湖上的雪（离开玻璃球以后才下）
    if (S.away > 0.01) {
      const cx = cam.pos[0] + hx * 26, cz = cam.pos[2] + hz * 26;
      for (const s of lakeSnow) spr('dot', [cx + wrap(s.x - cx, 70), LY + s.y, cz + wrap(s.z - cz, 70)], s.s, [1, 1, 1], 0.75 * S.away, LW);
    }
  }
  function buildSprites() {
    sky.length = 0; mid.length = 0; front.length = 0;
    const t = S.t;
    treeAxisDepth = viewDepth(toGlobe([T.x, 0, T.z]));
    globeFrontDepth = viewDepth(toGlobe(G.c)) - G.r - 1;
    const oa = 1 - S.away;
    // 背景
    for (const o of outer) {
      if (o.hide) continue;
      if (o.k === 'bokeh') spr('bokeh', o.p, o.s, o.col, oa * o.a * (0.75 + 0.25 * Math.sin(t * 0.6 + o.ph)), { world: true, pass: sky });
      else if (o.k === 'burst') spr('burst', o.p, o.s, o.col, oa * o.a * (0.7 + 0.3 * Math.sin(t * 0.8 + o.ph)), { world: true, pass: sky, rot: o.rot + t * 0.03 });
      else if (o.k === 'dot') spr('dot', o.p, o.s, o.col, oa * o.a, { world: true });
      else if (o.k === 'streak') spr('streak', o.p, o.s, o.col, oa * o.a, { world: true, pass: sky });
      else if (o.k === 'cloud') spr('cloud', o.p, o.s, o.col, o.a * (1 - 0.7 * S.lakeVis), { world: true, occ: o.occ });
      else if (o.k === 'flake') spr('flake', o.p, o.s, o.col, oa * o.a, { world: true, pass: sky, rot: o.rot });
    }
    if (S.lakeVis > 0.003) lakeSprites(t);
    // 角色与礼物
    const jc = S.joy.cats, js = S.joy.snowman;
    const hopS = Math.max(0, Math.sin(clamp(js) * Math.PI * 2)) * 0.5;
    const sp = PROPS.snowman;
    spr(js > 0 ? 'snowmanJoy' : 'snowman', [sp[0], sp[1] + hopS, sp[2]], 3.3, [1, 1, 1], 1, { mode: 'y', anchor: 'b', occ: 1, rot: REDUCED ? 0 : Math.sin(t * 0.9) * 0.03 });
    const cp = PROPS.cats, hopC = Math.max(0, Math.sin(clamp(jc) * Math.PI * 3)) * 0.18 + (REDUCED ? 0 : Math.max(0, Math.sin(t * 1.7)) * 0.03);
    spr(jc > 0 ? 'catsJoy' : 'cats', [cp[0], cp[1] + hopC, cp[2]], 2.2, [1, 1, 1], 1, { mode: 'y', anchor: 'b', occ: 1 });
    const gp = PROPS.gift, lid = S.giftOpen;
    spr('giftBody', gp, 1.2, [1, 1, 1], 1, { mode: 'y', anchor: 'b', occ: 1 });
    spr('giftLid', [gp[0] - lid * 0.3, gp[1] + 1.02 + lid * 0.9, gp[2]], 0.6, [1, 1, 1], 1, { mode: 'y', anchor: 'b', occ: 1, rot: lid * 0.5 });
    spr('giftW', PROPS.giftW, 1.0, [1, 1, 1], 0.95, { mode: 'y', anchor: 'b', occ: 0.8 });
    // 树上的挂饰：A 主题（彩球）→ 随粉色波前换成 B（珍珠/玫瑰/白星）
    for (const o of S.ornaments) {
      const age = o.born < 0 ? 9 : t - o.born;
      const vis = o.preset ? clamp((S.prog[2] - (o.p[1] - T.y0) / T.h) * 6) : 1;
      if (vis <= 0) continue;
      const pop = backOut(clamp(age / 0.45)) * vis, m = tmAt(o.p[1]);
      spr(o.a, o.p, o.size * pop, [1, 1, 1], 1 - m, { occ: 0.9 });
      spr(o.b, o.p, o.size * pop * (o.b === 'rose' ? 1.5 : 1.1), [1, 1, 1], m, { occ: o.b === 'star5' ? 0.3 : 0.9 });
    }
    if (S.theme > 0.001) {
      for (const d of DECOR) {
        const m = tmAt(d.p[1]); if (m <= 0) continue;
        const tw = d.glow ? 0.7 + 0.3 * Math.sin(t * 2.3 + d.p[0] * 3) : 1;
        spr(d.n, d.p, d.size * backOut(m), d.col, tw, { occ: d.glow ? 0 : 0.9 });
      }
    }
    // 树上小灯：跟着暖光一路从下往上亮，刚亮的那一下更亮
    const lv = Math.max(S.warm, S.starPower);
    if (lv > 0) {
      for (const l of LIGHTS) {
        const m = tmAt(l.p[1]);
        const col = [1, lerp(0.86, 0.8, m), lerp(0.55, 0.9, m)];
        const d = lv * 1.06 - l.h, on = clamp(d * 10), fresh = Math.exp(-Math.max(0, d) * 26) * on;
        if (on <= 0) continue;
        let wave = 0;
        for (const pu of S.pulses) {
          const age = t - pu.t0, dd = Math.abs(l.h - pu.h) - age * 0.55;
          wave += Math.exp(-dd * dd * 140) * Math.exp(-age * 0.8);
        }
        wave = Math.min(1.4, wave);
        spr('glow', l.p, l.size * (1 + fresh * 1.4 + wave * 1.3), col, (on * (0.42 + 0.3 * Math.sin(t * 2 + l.ph)) + fresh * 0.5 + wave * 0.7) * (1 - 0.5 * m), { occ: 0 });
      }
    }
    // 指尖按住的那一点光
    const em = S.ember;
    if (em.a > 0.003) {
      const pul = REDUCED ? 1 : 0.85 + 0.15 * Math.sin(t * 7);
      spr('glow', em.p, 3 * pul, [1, .74, .42], em.a * 0.6, { pass: front });
      spr('glow', em.p, 1, [1, .97, .88], em.a, { pass: front });
      spr('spark4', em.p, 2 * pul, [1, .93, .8], em.a * 0.85, { pass: front, rot: t * 0.9 });
    }
    // 树顶星
    if (S.prog[2] > 0.85) {
      const sv = clamp((S.prog[2] - 0.85) / 0.15), pw = S.starPower, call = S.starCall * (0.5 + 0.5 * Math.sin(t * 5));
      const m = S.theme;
      spr('glow', STAR, 2.2 + pw * 3.5 + call * 1.2, [1, lerp(0.85, 0.82, m), lerp(0.55, 0.92, m)], sv * (0.35 + 0.4 * pw + 0.3 * call), { occ: 0, pass: front });
      spr('goldstar', STAR, (0.95 + pw * 0.4 + call * 0.25) * (1 - m * 0.4), [1, 1, 1], sv * (1 - m), { occ: 0.6, pass: front });
      spr('star5', STAR, 1.3 + pw * 0.3, [1, 1, 1], sv * m, { occ: 0.4, pass: front });
      if (pw > 0) spr('spark4', STAR, 3.2 + Math.sin(t * 1.7) * 0.4, [1, 0.95, 0.9], pw * 0.9, { occ: 0, pass: front, rot: t * 0.15 });
    }
    // 球内雪与彩纸
    for (const s of snow) {
      if (s.a <= 0) continue;
      if (s.conf) spr('confetti', [s.x, s.y, s.z], s.s, s.col, s.a * 0.9, { rot: s.rot, occ: 0.6 });
      else spr('dot', [s.x, s.y, s.z], s.s, s.col, s.a * (0.62 + 0.3 * Math.sin(t * 2.6 + s.rot * 3)), {});
    }
    // 心形气球（写着收信人的名字）
    if (S.balloon.a > 0.01) {
      const bl = S.balloon, bob = REDUCED ? 0 : Math.sin(t * 1.1) * 0.35;
      spr('balloon', [bl.p[0], bl.p[1] + bob, bl.p[2]], bl.size || 8.4, [1, 1, 1], bl.a, { world: true, mode: 'y', anchor: 'b', occ: 0.9, rot: REDUCED ? 0 : Math.sin(t * 0.8) * 0.05 });
    }
    // 前景虚化的雪片（离镜头越近越大越淡）
    if (near.length) {
      const fw = forward();
      for (const f of near) {
        const r = [f.p[0] - cam.pos[0], f.p[1] - cam.pos[1], f.p[2] - cam.pos[2]], dep = r[0] * fw[0] + r[1] * fw[1] + r[2] * fw[2];
        if (dep < 0.9) continue;
        spr('glow', f.p, f.s * (1 + 1.6 / dep), [1, 1, 1], f.a * clamp((dep - 0.9) / 1.2) * (0.75 + 0.25 * Math.sin(t * 1.3 + f.ph)), { world: true, pass: front });
      }
    }
    // 小星光（从树顶落下来、带路的那一粒）
    const st = S.spirit;
    if (st.a > 0.003) {
      const p = [st.p[0], st.p[1] + (REDUCED ? 0 : Math.sin(t * 2.3) * 0.12), st.p[2]];
      const gc = toGlobe(G.c), inG = Math.hypot(p[0] - gc[0], p[1] - gc[1], p[2] - gc[2]) < G.r;
      const o = inG ? { world: true } : { world: true, lake: true, haze: false };
      spr('glow', p, 2.4 * st.size, [1, .8, .5], st.a * 0.8, o);
      spr('glow', p, 0.9 * st.size, [1, .97, .9], st.a, o);
      spr('spark4', p, 1.7 * st.size, [1, .95, .85], st.a * 0.9, Object.assign({ rot: t * 0.7 }, o));
    }
    // 特效
    for (const f of fx) {
      const k = f.life / f.max;
      const a = (f.fadeIn ? clamp(f.life / f.fadeIn) : 1) * (1 - k * k) * (f.alpha == null ? 1 : f.alpha);
      const sz = f.grow ? f.size * (1 + k * f.grow) : f.size * (f.fadeIn ? 1 : 1 - k * 0.5);
      spr(f.name, f.p, sz, f.col, a, { rot: f.rot, occ: f.occ || 0, world: !f.inGlobe, pass: f.front ? front : undefined, mode: f.mode, lake: f.lake });
    }
    // 信封（总在最前）+ 盖上去的邮戳
    const en = S.env;
    if (en.a > 0.003) {
      spr('envelope', en.p, en.size, [1, 1, 1], en.a, { world: true, pass: front, rot: en.rot, occ: 1 });
      if (en.stamp > 0.001) {
        const fw = forward(), w = en.size * atlasMap.envelope.ar;
        const q = [0, 1, 2].map((i) => en.p[i] + right[i] * w * 0.2 + up[i] * en.size * 0.1 - fw[i] * 0.06);
        spr('postmark', q, en.size * 0.62 * (1 + (1 - clamp(en.stamp)) * 0.7), [1, 1, 1], en.a * clamp(en.stamp * 1.4), { world: true, pass: front, rot: -0.25, occ: 0.9 });
      }
    }
    const nS = emit(sky, 0), nM = emit(mid, nS), nF = emit(front, nS + nM);
    return [nS, nM, nF];
  }

  /* —— 命中检测 —— */
  function hitGlobe(x, y) {
    const { o, d } = ray(x, y), c = toGlobe(G.c);
    const oc = [o[0] - c[0], o[1] - c[1], o[2] - c[2]];
    const b = oc[0] * d[0] + oc[1] * d[1] + oc[2] * d[2], cc = oc[0] ** 2 + oc[1] ** 2 + oc[2] ** 2 - G.r * G.r;
    const h = b * b - cc;
    if (h < 0) return null;
    const t = -b - Math.sqrt(h);
    return t > 0 ? [o[0] + d[0] * t, o[1] + d[1] * t, o[2] + d[2] * t] : null;
  }
  function hitTree(x, y) {
    const { o, d } = ray(x, y);
    for (let t = 0.3; t < 40; t += 0.06) {
      const px = o[0] + d[0] * t, py = o[1] + d[1] * t, pz = o[2] + d[2] * t;
      if (py < T.y0 + 0.2 || py > T.y0 + T.h - 0.6) continue;
      const dx = px - T.x, dz = pz - T.z, r = Math.hypot(dx, dz);
      const rr = World.radiusAt(py);
      if (r < rr * 0.95) {
        const k = (rr * 0.9) / (r || 1);
        return [T.x + dx * Math.max(k, 0.6), py, T.z + dz * Math.max(k, 0.6)];
      }
    }
    return null;
  }
  /* 竖立的公告板（底部在 p、高 h、宽高比 ar）是否被点中；world 为真时 p 是世界坐标 */
  function hitBoard(x, y, p, h, ar, pad, world) {
    const tf = world ? (q) => q : toGlobe;
    const a = project(tf(p)), b = project(tf([p[0], p[1] + h, p[2]]));
    if (!a || !b) return false;
    const ph = Math.abs(a.y - b.y), pw = ph * ar;
    return x > a.x - pw / 2 - pad && x < a.x + pw / 2 + pad && y < a.y + pad && y > b.y - pad;
  }
  const hitProp = (x, y, p, h, ar) => hitBoard(x, y, p, h, ar, 6, false);
  const hitWorld = (x, y, p, h, ar, pad = 12) => hitBoard(x, y, p, h, ar, pad, true);
  function balloonHit(x, y) {
    const bl = S.balloon; if (bl.a < 0.5 || bl.free) return false;
    const sz = bl.size || 8.4;
    return hitBoard(x, y, [bl.p[0], bl.p[1] + sz * 0.42, bl.p[2]], sz * 0.58, atlasMap.balloon.ar * 1.7, 10, true);
  }
  function releaseBalloon() { const bl = S.balloon; if (bl.free) return; bl.free = true; bl.vy = 0.4; }
  function nearScreen(x, y, p, px) { const a = project(toGlobe(p)); return a && Math.hypot(a.x - x, a.y - y) < px; }
  function nearWorld(x, y, p, px) { const a = project(p); return a && Math.hypot(a.x - x, a.y - y) < px; }
  function hitPlane(x, y, py) {
    const { o, d } = ray(x, y);
    if (Math.abs(d[1]) < 1e-4) return null;
    const t = (py - o[1]) / d[1];
    return t > 0 ? [o[0] + d[0] * t, py, o[2] + d[2] * t] : null;
  }

  /* —— 输入 —— */
  const zoomable = () => !!(cam.mode && !cam.mode.noZoom); // 每一幕都能缩放
  const ptrs = new Map();
  let down = null, pinch0 = 0, zoom0 = 1;
  let handlers = { tap() {}, drag() {}, release() {} };
  function bindInput(cv) {
    cv.addEventListener('pointerdown', (e) => {
      cv.setPointerCapture && cv.setPointerCapture(e.pointerId);
      ptrs.set(e.pointerId, { x: e.clientX, y: e.clientY });
      if (ptrs.size === 1) {
        down = { x: e.clientX, y: e.clientY, lx: e.clientX, ly: e.clientY, t: performance.now(), lt: performance.now(), moved: false, vx: 0, vy: 0 };
        handlers.press && handlers.press(e.clientX, e.clientY);
      } else if (ptrs.size === 2) {
        const [a, b] = [...ptrs.values()]; pinch0 = Math.hypot(a.x - b.x, a.y - b.y); zoom0 = cam.user.zoom; down && (down.moved = true);
        handlers.lift && handlers.lift();
      }
      cam.user.drag = true; cam.user.idle = 0;
    });
    cv.addEventListener('pointermove', (e) => {
      if (!ptrs.has(e.pointerId)) return;
      ptrs.set(e.pointerId, { x: e.clientX, y: e.clientY });
      if (ptrs.size === 2) {
        const [a, b] = [...ptrs.values()], d = Math.hypot(a.x - b.x, a.y - b.y);
        if (pinch0 > 0 && zoomable()) cam.user.zoom = clamp(zoom0 * pinch0 / d, 0.5, 1.5);
        return;
      }
      if (!down) return;
      const now = performance.now(), dx = e.clientX - down.lx, dy = e.clientY - down.ly, dtm = Math.max(1, now - down.lt);
      if (!down.moved && Math.hypot(e.clientX - down.x, e.clientY - down.y) > 7) down.moved = true;
      if (down.moved) {
        down.vx = lerp(down.vx, dx / dtm * 1000, 0.5); down.vy = lerp(down.vy, dy / dtm * 1000, 0.5);
        handlers.drag(dx, dy, down.vx, down.vy, e.clientX, e.clientY);
      }
      down.lx = e.clientX; down.ly = e.clientY; down.lt = now;
    });
    const end = (e) => {
      if (!ptrs.has(e.pointerId)) return;
      ptrs.delete(e.pointerId);
      if (ptrs.size > 0) return;
      cam.user.drag = false;
      handlers.lift && handlers.lift();
      if (down && !down.moved && performance.now() - down.t < 600) handlers.tap(e.clientX, e.clientY);
      else if (down) handlers.release(down.vx, down.vy);
      down = null; pinch0 = 0;
    };
    cv.addEventListener('pointerup', end);
    cv.addEventListener('pointercancel', end);
    cv.addEventListener('wheel', (e) => {
      e.preventDefault();
      if (zoomable()) cam.user.zoom = clamp(cam.user.zoom * Math.exp(e.deltaY * 0.0012), 0.5, 1.5);
      cam.user.idle = 0;
    }, { passive: false });
    // 摇手机
    let lastAcc = null;
    window.addEventListener('devicemotion', (e) => {
      const a = e.accelerationIncludingGravity; if (!a || a.x == null) return;
      if (lastAcc) {
        const dx = a.x - lastAcc.x, dz = (a.z || 0) - (lastAcc.z || 0), m = Math.hypot(dx, a.y - lastAcc.y, dz);
        if (m > 6) handlers.deviceShake && handlers.deviceShake(clamp(dx / 30, -0.6, 0.6), clamp(dz / 40, -0.4, 0.4), m);
      }
      lastAcc = { x: a.x, y: a.y, z: a.z };
    });
  }

  /* —— 主循环 —— */
  let cv, last = 0, frames = 0, acc = 0, dprMax = 2, onUpdate = () => {}, letterDirty = false;
  const snapWaiters = [];
  function resize() {
    cssW = innerWidth; cssH = innerHeight;
    W = Math.max(2, Math.round(cssW * dpr)); H = Math.max(2, Math.round(cssH * dpr));
    cv.style.width = cssW + 'px'; cv.style.height = cssH + 'px';
    GL.resize(W, H);
  }
  function frame(now) {
    const dt = Math.min(0.05, (now - last) / 1000 || 0.016); last = now;
    S.t += dt; cam.user.idle += dt;
    stepTweens(dt);
    onUpdate(dt);
    updateGlobe(dt);
    updateParticles(dt);
    updateCam(dt);
    matrices();
    const [nS, nM, nF] = buildSprites();
    // 笔触排序方位：取“从看的点指回相机”的水平方向
    const yaw = Math.atan2(cam.pos[0] - cam.look[0], cam.pos[2] - cam.look[2]);
    const order = ((Math.round(yaw / (Math.PI / 4)) % 8) + 8) % 8;
    if (letterDirty) { GL.setText(Art.letterCanvas); letterDirty = false; }
    const th = Math.tan(cam.fov / 2);
    const passes = [['s', 0, nS]];
    if (S.prog[8] + S.prog[9] + S.prog[10] + S.prog[11] > 0) passes.push(['l', 0]);
    passes.push(['s', nS, nM], ['l', 1], ['s', nS + nM, nF]);
    GL.render({
      vp: VP, invVP: IVP, cam: cam.pos, focal: (H / 2) / th, near: 0.5, pxA: 2 * th / H, time: S.t,
      look: [yaw, Math.atan2(cam.look[1] - cam.pos[1], Math.hypot(cam.look[0] - cam.pos[0], cam.look[2] - cam.pos[2])), S.aurora],
      prog: S.prog, theme: S.theme, model, order, sprites: spArr, nSprites: nS + nM + nF, passes,
      globe: { c: toGlobe(G.c), r: G.r }, fx: [S.frost, S.flash, S.bloom, S.glassA], shine: S.shine,
      tx: [S.letterA, S.tip ? S.tip.u : -1, S.tip ? S.tip.v : -1, S.tipGlow],
    });
    // 明信片截图：必须在同一帧画完之后立刻读
    if (snapWaiters.length) {
      const c = document.createElement('canvas'); c.width = W; c.height = H;
      try { c.getContext('2d').drawImage(cv, 0, 0); } catch (e) { /* 读不到就给一张空图 */ }
      snapWaiters.splice(0).forEach((r) => r(c));
    }
    // 自适应清晰度：持续掉帧就降一点分辨率
    frames++; acc += dt;
    if (frames >= 90) {
      const avg = acc / frames;
      if (avg > 0.027 && dpr > 1) { dpr = Math.max(1, dpr - 0.25); resize(); }
      frames = 0; acc = 0;
    }
    requestAnimationFrame(frame);
  }
  async function start(canvas, update) {
    cv = canvas; onUpdate = update;
    dprMax = Math.min(window.devicePixelRatio || 1, 2);
    dpr = COARSE ? Math.min(dprMax, 1.6) : dprMax;
    if (!GL.init(cv)) return false;
    const atlas = Art.buildAtlas();
    atlasMap = atlas.map;
    GL.setAtlas(atlas.canvas);
    const w = World.build(Q);
    GL.setStrokes([w.lake, w.globe]);
    initParticles();
    S.ornaments = PRESET.slice();
    resize();
    addEventListener('resize', resize);
    bindInput(cv);
    matrices();
    requestAnimationFrame((t) => { last = t; frame(t); });
    if (PARAM.get('debug')) window.__E = E;
    return { verts: w.verts, strokes: w.strokes };
  }

  return {
    S, cam, PARAM, COARSE, REDUCED, PROPS, STAR, T, G, LK, LY,
    start, tween, wait, killTweens, killKey, flash, orbit, path, rig, snapCam, crom, project, ray, shake, gatherSnow, burst, floater, ripple, puff, meteor,
    hitGlobe, hitTree, hitProp, hitWorld, nearScreen, nearWorld, hitPlane, toGlobe, ahead, fitDist, forward, lantHead, balloonHit, releaseBalloon,
    setHandlers(h) { Object.assign(handlers, h); },
    letterChanged() { letterDirty = true; },
    snapshot: () => new Promise((res) => snapWaiters.push(res)),
    pose: (o) => orbitPose(Object.assign({ target: [0, 5, 0], yaw: 0, pitch: 0.1, fov: 50, fitH: 13, fitW: 13 }, o), 1),
    get size() { return { w: cssW, h: cssH }; },
    get right() { return right; }, get up() { return up; },
    PO_B, MB_B, MB_H, LANT_H,
    ease, easeOut, clamp, lerp,
  };
})();
