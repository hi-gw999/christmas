'use strict';
/* main.js —— 引擎：相机（环绕/路径）、水晶球摇晃物理、雪与粒子、精灵组装、输入、主循环。
   剧情在 story.js（通过全局 E 调用这里的能力）。 */

const E = (() => {
  const G = World.G, T = World.T, STAR = World.STAR;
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
    prog: new Float32Array([1, 1, 0, 0, 0, 0, 0, 0]),
    theme: 0, frost: 0, flash: 0, bloom: 0.45, aurora: 0.55, glassA: 1,
    letterA: 0, tip: null, tipGlow: 0,
    starPower: 0, starCall: 0, giftOpen: 0,
    joy: { cats: 0, snowman: 0 },
    globe: { a: 0, av: 0, b: 0, bv: 0, swirl: 0 },
    ornaments: [], gather: 0,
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

  /* —— 相机 —— */
  const cam = { pos: [0, 9, 70], look: [0, 4, 0], fov: 0.87, mode: null, user: { yaw: 0, pitch: 0, zoom: 1, vy: 0, vp: 0, drag: false, idle: 0 } };
  let W = 1, H = 1, cssW = 1, cssH = 1, dpr = 1;
  let V, P, VP, IVP, right = [1, 0, 0], up = [0, 1, 0];

  function orbit(o) { cam.mode = Object.assign({ type: 'orbit', target: [0, 5, 0], yaw: 0, pitch: 0.1, fov: 50, fitH: 13, fitW: 13, k: 2.6, free: false, inside: false }, o); }
  function path(o) {
    const pts = [cam.pos.slice()].concat(o.pts), looks = [cam.look.slice()].concat(o.looks);
    cam.mode = Object.assign({ type: 'path', t0: S.t, dur: 2.5, fov: (cam.fov * 180) / Math.PI, k: 9 }, o, { pts, looks });
  }
  function crom(pts, u) {
    const n = pts.length - 1, f = Math.min(n - 1e-6, Math.max(0, u * n)), i = Math.floor(f), t = f - i;
    const p0 = pts[Math.max(0, i - 1)], p1 = pts[i], p2 = pts[i + 1], p3 = pts[Math.min(n, i + 2)];
    return [0, 1, 2].map((k) => 0.5 * (2 * p1[k] + (-p0[k] + p2[k]) * t + (2 * p0[k] - 5 * p1[k] + 4 * p2[k] - p3[k]) * t * t + (-p0[k] + 3 * p1[k] - 3 * p2[k] + p3[k]) * t * t * t));
  }
  function orbitPose(m, zoom = 1) {
    const fov = m.fov * Math.PI / 180, th = Math.tan(fov / 2), asp = cssW / cssH;
    let dist = m.dist || Math.max(m.fitH / th, m.fitW / (th * asp));
    dist *= zoom;
    const u = cam.user, yaw = m.yaw + u.yaw + (REDUCED ? 0 : Math.sin(S.t * 0.13) * 0.035);
    const pitch = clamp(m.pitch + u.pitch + (REDUCED ? 0 : Math.sin(S.t * 0.09) * 0.015), -0.25, 1.1);
    if (m.inside) {
      const off = [m.target[0] - G.c[0], m.target[1] - G.c[1], m.target[2] - G.c[2]];
      const d = [Math.sin(yaw) * Math.cos(pitch), Math.sin(pitch), Math.cos(yaw) * Math.cos(pitch)];
      const b = off[0] * d[0] + off[1] * d[1] + off[2] * d[2], c = off[0] ** 2 + off[1] ** 2 + off[2] ** 2 - 10.6 * 10.6;
      dist = Math.min(dist, -b + Math.sqrt(Math.max(0, b * b - c)));
    }
    const t = m.target;
    return { pos: [t[0] + dist * Math.sin(yaw) * Math.cos(pitch), t[1] + dist * Math.sin(pitch), t[2] + dist * Math.cos(yaw) * Math.cos(pitch)], look: t.slice(), fov };
  }
  function updateCam(dt) {
    const m = cam.mode, u = cam.user;
    if (!m) return;
    if (!u.drag) {
      u.yaw += u.vy * dt; u.pitch += u.vp * dt;
      u.vy *= Math.exp(-dt * 3); u.vp *= Math.exp(-dt * 3);
      if (!m.free) { u.yaw *= Math.exp(-dt * 1.6); u.pitch *= Math.exp(-dt * 1.6); }
    }
    if (m.free) u.pitch = clamp(u.pitch, -0.3 - m.pitch, 0.75 - m.pitch);
    let goal;
    if (m.type === 'orbit') goal = orbitPose(m, u.zoom);
    else {
      const k = (m.ease || ease)(clamp((S.t - m.t0) / m.dur));
      goal = { pos: crom(m.pts, k), look: crom(m.looks, k), fov: m.fov * Math.PI / 180 };
    }
    const a = 1 - Math.exp(-dt * m.k);
    for (let i = 0; i < 3; i++) { cam.pos[i] += (goal.pos[i] - cam.pos[i]) * a; cam.look[i] += (goal.look[i] - cam.look[i]) * a; }
    cam.fov += (goal.fov - cam.fov) * a;
  }
  function snapCam() { // 直接跳到目标机位（调试跳幕、跳到结尾时用）
    const m = cam.mode; if (!m) return;
    const g = m.type === 'orbit' ? orbitPose(m, cam.user.zoom) : { pos: m.pts[m.pts.length - 1], look: m.looks[m.looks.length - 1], fov: m.fov * Math.PI / 180 };
    cam.pos = g.pos.slice(); cam.look = g.look.slice(); cam.fov = g.fov;
  }
  function matrices() {
    V = M.lookAt(cam.pos, cam.look, [0, 1, 0]);
    P = M.persp(cam.fov, W / H, 0.1, 400);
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
  const focalPx = () => (cssH / 2) / Math.tan(cam.fov / 2);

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
  const snow = [], outer = [], fx = [];
  const NS = Math.round(380 * Q);
  function spawnSnow(s, top) {
    for (;;) {
      const x = (R() * 2 - 1) * 10.5, z = (R() * 2 - 1) * 10.5, y = top ? 9 + R() * 7.5 : 0.3 + R() * 15;
      if (Math.hypot(x, y - G.c[1], z) < 11.2) { s.x = x; s.y = y; s.z = z; break; }
    }
    s.vx = s.vz = 0; s.vy = -0.2 - R() * 0.3; s.settled = false; s.gather = null; s.a = 1;
  }
  function initParticles() {
    const confCol = [[0.9, .2, .25], [.25, .35, .95], [1, .78, .3], [1, .55, .7]];
    for (let i = 0; i < NS; i++) {
      const conf = i % 7 === 0;
      const s = { s: conf ? 0.13 : 0.06 + R() * 0.12, conf, col: conf ? confCol[i % 4] : [1, 1, 1], rot: R() * 6, vr: (R() - 0.5) * 6 };
      spawnSnow(s, false);
      if (R() < 0.45) { s.y = World.groundY(s.x, s.z) + 0.03; s.settled = true; }
      snow.push(s);
    }
    const warm = [[1, .86, .58], [1, .95, .85], [.85, .88, .55], [1, .7, .72]];
    for (let i = 0; i < 46; i++) outer.push({ k: 'bokeh', p: [(R() - 0.5) * 100, -14 + R() * 52, -32 - R() * 40], s: 1.6 + R() * 5, col: warm[i % 4], a: 0.1 + R() * 0.24, ph: R() * 6 });
    for (let i = 0; i < 20; i++) outer.push({ k: 'burst', p: [(R() - 0.5) * 80, -8 + R() * 40, -26 - R() * 22], s: 3 + R() * 4.5, col: [1, 1, 1], a: 0.25 + R() * 0.25, ph: R() * 6, rot: R() * 6 });
    for (let i = 0; i < Math.round(150 * Q); i++) outer.push({ k: 'dot', fall: 0.5 + R() * 1.3, p: [(R() - 0.5) * 80, -15 + R() * 50, -40 + R() * 66], s: 0.1 + R() * 0.25, col: [1, 1, 1], a: 0.4 + R() * 0.4, ph: R() * 6 });
    for (let i = 0; i < 26; i++) outer.push({ k: 'streak', fall: 7 + R() * 6, p: [(R() - 0.5) * 70, -15 + R() * 50, -16 - R() * 26], s: 1.4 + R() * 1.6, col: [1, 1, 1], a: 0.14 + R() * 0.16, ph: R() * 6 });
    const cl = [[-11, -7.5, 5, 7], [11.5, -8, 4, 6.5], [-7, -10.2, 8.5, 6], [7.5, -10.4, 9, 6.5], [0, -11, 10.5, 7], [-13, -9.5, -1, 6], [13, -9.5, -1, 6]];
    cl.forEach(([x, y, z, s]) => outer.push({ k: 'cloud', p: [x, y, z], s, col: [.9, .88, .93], a: 0.55, occ: 0.85, ph: R() * 6 }));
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
      if (o.p[1] < -18) { o.p[1] = 36; o.p[0] = (R() - 0.5) * 80; }
      if (Math.hypot(o.p[0], o.p[1] - 5, o.p[2]) < 12.6 && o.k === 'dot') o.hide = true; else o.hide = false;
    }
    // 偶尔从球顶补一点新雪
    if (S.act !== 'boot' && R() < dt * 2.5) {
      const s = snow[(R() * snow.length) | 0];
      if (s.settled && !s.gather && R() < 0.5) spawnSnow(s, true);
    }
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
    const n = o.n || 14;
    for (let i = 0; i < n; i++) {
      const a = R() * 6.283, b = Math.acos(2 * R() - 1), sp = (o.speed || 2.2) * (0.4 + 0.6 * R());
      fx.push({ p: p.slice(), v: [Math.sin(b) * Math.cos(a) * sp, Math.cos(b) * sp + (o.up || 0), Math.sin(b) * Math.sin(a) * sp],
        life: 0, max: (o.life || 1.1) * (0.6 + 0.6 * R()), name: o.names ? o.names[i % o.names.length] : 'spark4', size: (o.size || 0.35) * (0.6 + 0.7 * R()),
        col: o.cols ? o.cols[i % o.cols.length] : [1, 0.92, 0.75], g: o.g || 0, drag: o.drag || 1.6, spin: (R() - 0.5) * 4, rot: R() * 6, inGlobe: o.inGlobe !== false, front: o.front });
    }
  }
  function floater(p, name, o = {}) {
    fx.push({ p: p.slice(), v: o.v || [0, 1.1, 0], life: 0, max: o.max || 1.8, name, size: o.size || 0.6, col: o.col || [1, 1, 1], g: 0, drag: 0.4, spin: 0, rot: 0, inGlobe: o.inGlobe !== false, front: true, fadeIn: 0.15 });
  }

  /* —— 场景里的固定物件 —— */
  const gy = World.groundY;
  const PROPS = {
    snowman: [-4.4, gy(-4.4, 3.4), 3.4], cats: [-0.8, gy(-0.8, 5.4), 5.4],
    gift: [2.5, gy(2.5, 4.4), 4.4], giftW: [3.8, gy(3.8, 2.9), 2.9],
  };
  const PRESET = World.spots(10, 42, 0.1, 0.82).map((s, i) => ({ p: s.p, a: ['baubleR', 'baubleB', 'goldstar'][i % 3], b: ['pearl', 'rose', 'star5'][i % 3], size: 0.5, born: -1, preset: true }));
  const DECOR = [];
  World.spots(16, 7, 0.08, 0.84).forEach((s) => DECOR.push({ p: s.p, n: 'rose', size: 0.85 + s.r * 0.5, col: [1, 1, 1] }));
  World.spots(6, 8, 0.15, 0.7).forEach((s) => DECOR.push({ p: s.p, n: 'bow', size: 1.1 + s.r * 0.3, col: [1, 1, 1] }));
  World.spots(18, 9, 0.05, 0.9).forEach((s) => DECOR.push({ p: s.p, n: 'pearl', size: 0.32 + s.r * 0.15, col: [1, 1, 1] }));
  World.spots(22, 10, 0.05, 0.9).forEach((s) => DECOR.push({ p: s.p, n: 'star5', size: 0.45 + s.r * 0.35, col: [1, 1, 1], glow: 1 }));
  World.spots(30, 11, 0.02, 0.95).forEach((s) => DECOR.push({ p: [s.p[0] * 1.02, s.p[1], s.p[2]], n: 'glow', size: 0.22, col: [0.55, 0.95, 1], glow: 1 }));
  const LIGHTS = World.spots(40, 12, 0.03, 0.92).map((s) => ({ p: s.p, ph: s.r * 6.28, size: 0.5 + s.r * 0.6 }));
  const tmAt = (y) => clamp((S.theme * 1.5 - y / 12) / 0.5);

  /* —— 精灵组装 —— */
  const SPF = GL.SP_F, spArr = new Float32Array(GL.SP_CAP * 4 * SPF);
  let atlasMap = null;
  const back = [], front = [];
  let treeAxisDepth = (y) => 0;
  function viewDepth(p) { return -(V[2] * p[0] + V[6] * p[1] + V[10] * p[2] + V[14]); }
  /* mode: 'b' 正对镜头；'y' 只绕竖轴转（角色）；anchor 'b' 底部对齐 */
  function spr(name, p, size, col, a, o = {}) {
    if (a <= 0.003) return;
    const c = atlasMap[name]; if (!c) return;
    const wp = o.world ? p : toGlobe(p);
    const dep = viewDepth(wp);
    if (dep < 0.15) return;
    a *= clamp((dep - 0.4) / 1.6);
    if (a <= 0.003) return;
    let pass = o.pass;
    if (!pass) pass = dep > treeAxisDepth(wp[1]) ? back : front;
    pass.push({ c, wp, dep, size, col, a, occ: o.occ == null ? 0 : o.occ, rot: o.rot || 0, mode: o.mode || 'b', anchor: o.anchor });
  }
  function emit(list, off) {
    list.sort((A, B) => B.dep - A.dep);
    let k = off;
    for (const s of list) {
      if (k >= GL.SP_CAP) break;
      let rx, ry, rz, ux, uy, uz;
      if (s.mode === 'y') {
        const tx = cam.pos[0] - s.wp[0], tz = cam.pos[2] - s.wp[2], l = Math.hypot(tx, tz) || 1;
        rx = tz / l; ry = 0; rz = -tx / l; ux = 0; uy = 1; uz = 0;
      } else { rx = right[0]; ry = right[1]; rz = right[2]; ux = up[0]; uy = up[1]; uz = up[2]; }
      if (s.rot) {
        const c = Math.cos(s.rot), n = Math.sin(s.rot);
        const r2 = [rx * c + ux * n, ry * c + uy * n, rz * c + uz * n], u2 = [ux * c - rx * n, uy * c - ry * n, uz * c - rz * n];
        [rx, ry, rz] = r2; [ux, uy, uz] = u2;
      }
      const hh = s.size / 2, hw = hh * s.c.ar;
      let cx = s.wp[0], cy = s.wp[1], cz = s.wp[2];
      if (s.anchor === 'b') { cx += ux * hh; cy += uy * hh; cz += uz * hh; }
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
  function buildSprites() {
    back.length = 0; front.length = 0;
    const t = S.t;
    const tc = toGlobe([T.x, 0, T.z]);
    const dTree = viewDepth(tc);
    treeAxisDepth = () => dTree;
    const W1 = { world: true, pass: back };
    // 背景
    for (const o of outer) {
      if (o.hide) continue;
      if (o.k === 'bokeh') spr('bokeh', o.p, o.s, o.col, o.a * (0.75 + 0.25 * Math.sin(t * 0.6 + o.ph)), W1);
      else if (o.k === 'burst') spr('burst', o.p, o.s, o.col, o.a * (0.7 + 0.3 * Math.sin(t * 0.8 + o.ph)), { world: true, pass: back, rot: o.rot + t * 0.03 });
      else if (o.k === 'dot') spr('dot', o.p, o.s, o.col, o.a, { world: true });
      else if (o.k === 'streak') spr('streak', o.p, o.s, o.col, o.a, { world: true, pass: back });
      else if (o.k === 'cloud') spr('cloud', o.p, o.s, o.col, o.a, { world: true, occ: o.occ });
    }
    // 角色与礼物
    const jc = S.joy.cats, js = S.joy.snowman;
    const hopS = Math.max(0, Math.sin(clamp(js) * Math.PI * 2)) * 0.5;
    const sp = PROPS.snowman;
    spr(js > 0 ? 'snowmanJoy' : 'snowman', [sp[0], sp[1] + hopS, sp[2]], 3.3, [1, 1, 1], 1, { mode: 'y', anchor: 'b', occ: 1 });
    const cp = PROPS.cats, hopC = Math.max(0, Math.sin(clamp(jc) * Math.PI * 3)) * 0.18;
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
    // 树上小灯：点亮后闪烁
    if (S.starPower > 0) {
      for (const l of LIGHTS) {
        const m = tmAt(l.p[1]);
        const col = [lerp(1, 1, m), lerp(0.86, 0.8, m), lerp(0.55, 0.9, m)];
        const on = clamp((S.starPower * 1.35 - (1 - l.p[1] / 12)) * 4);
        spr('glow', l.p, l.size, col, on * (0.35 + 0.35 * Math.sin(t * 2 + l.ph)), { occ: 0 });
      }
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
      else spr('dot', [s.x, s.y, s.z], s.s, s.col, s.a * 0.85, {});
    }
    // 特效
    for (const f of fx) {
      const k = f.life / f.max;
      const a = (f.fadeIn ? clamp(f.life / f.fadeIn) : 1) * (1 - k * k);
      spr(f.name, f.p, f.size * (f.fadeIn ? 1 : 1 - k * 0.5), f.col, a, { rot: f.rot, occ: f.occ || 0, world: !f.inGlobe, pass: f.front ? front : undefined });
    }
    const nB = emit(back, 0), nF = emit(front, nB);
    return [nB, nF];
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
  function hitProp(x, y, p, h, ar) {
    const a = project(toGlobe(p)), b = project(toGlobe([p[0], p[1] + h, p[2]]));
    if (!a || !b) return false;
    const ph = Math.abs(a.y - b.y), pw = ph * ar;
    return x > a.x - pw / 2 && x < a.x + pw / 2 && y < a.y + 6 && y > b.y - 6;
  }
  function nearScreen(x, y, p, px) { const a = project(toGlobe(p)); return a && Math.hypot(a.x - x, a.y - y) < px; }

  /* —— 输入 —— */
  const ptrs = new Map();
  let down = null, pinch0 = 0, zoom0 = 1;
  let handlers = { tap() {}, drag() {}, release() {} };
  function bindInput(cv) {
    cv.addEventListener('pointerdown', (e) => {
      cv.setPointerCapture && cv.setPointerCapture(e.pointerId);
      ptrs.set(e.pointerId, { x: e.clientX, y: e.clientY });
      if (ptrs.size === 1) down = { x: e.clientX, y: e.clientY, lx: e.clientX, ly: e.clientY, t: performance.now(), lt: performance.now(), moved: false, vx: 0, vy: 0 };
      else if (ptrs.size === 2) { const [a, b] = [...ptrs.values()]; pinch0 = Math.hypot(a.x - b.x, a.y - b.y); zoom0 = cam.user.zoom; down && (down.moved = true); }
      cam.user.drag = true; cam.user.idle = 0;
    });
    cv.addEventListener('pointermove', (e) => {
      if (!ptrs.has(e.pointerId)) return;
      ptrs.set(e.pointerId, { x: e.clientX, y: e.clientY });
      if (ptrs.size === 2) {
        const [a, b] = [...ptrs.values()], d = Math.hypot(a.x - b.x, a.y - b.y);
        if (pinch0 > 0 && cam.mode && cam.mode.free) cam.user.zoom = clamp(zoom0 * pinch0 / d, 0.62, 1.4);
        return;
      }
      if (!down) return;
      const now = performance.now(), dx = e.clientX - down.lx, dy = e.clientY - down.ly, dtm = Math.max(1, now - down.lt);
      if (!down.moved && Math.hypot(e.clientX - down.x, e.clientY - down.y) > 7) down.moved = true;
      if (down.moved) {
        down.vx = lerp(down.vx, dx / dtm * 1000, 0.5); down.vy = lerp(down.vy, dy / dtm * 1000, 0.5);
        handlers.drag(dx, dy, down.vx, down.vy);
      }
      down.lx = e.clientX; down.ly = e.clientY; down.lt = now;
    });
    const end = (e) => {
      if (!ptrs.has(e.pointerId)) return;
      ptrs.delete(e.pointerId);
      if (ptrs.size > 0) return;
      cam.user.drag = false;
      if (down && !down.moved && performance.now() - down.t < 600) handlers.tap(e.clientX, e.clientY);
      else if (down) handlers.release(down.vx, down.vy);
      down = null; pinch0 = 0;
    };
    cv.addEventListener('pointerup', end);
    cv.addEventListener('pointercancel', end);
    cv.addEventListener('wheel', (e) => {
      e.preventDefault();
      if (cam.mode && cam.mode.free) cam.user.zoom = clamp(cam.user.zoom * Math.exp(e.deltaY * 0.0012), 0.62, 1.4);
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
    const [nB, nF] = buildSprites();
    const yaw = Math.atan2(cam.pos[0], cam.pos[2]);
    const order = ((Math.round(yaw / (Math.PI / 4)) % 8) + 8) % 8;
    if (letterDirty) { GL.setText(Art.letterCanvas); letterDirty = false; }
    const th = Math.tan(cam.fov / 2);
    GL.render({
      vp: VP, invVP: IVP, cam: cam.pos, focal: (H / 2) / th, near: 0.5, pxA: 2 * th / H, time: S.t,
      look: [yaw, Math.atan2(cam.look[1] - cam.pos[1], Math.hypot(cam.look[0] - cam.pos[0], cam.look[2] - cam.pos[2])), S.aurora],
      prog: S.prog, theme: S.theme, model, order, sprites: spArr, nBack: nB, nFront: nF,
      globe: { c: toGlobe(G.c), r: G.r }, fx: [S.frost, S.flash, S.bloom, S.glassA],
      tx: [S.letterA, S.tip ? S.tip.u : -1, S.tip ? S.tip.v : -1, S.tipGlow],
    });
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
    GL.setStrokes(w.data, w.orders);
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
    S, cam, PARAM, COARSE, REDUCED, PROPS, STAR, T, G,
    start, tween, wait, killTweens, orbit, path, snapCam, project, ray, shake, gatherSnow, burst, floater,
    hitGlobe, hitTree, hitProp, nearScreen, toGlobe, setHandlers(h) { Object.assign(handlers, h); },
    letterChanged() { letterDirty = true; },
    pose: (o) => orbitPose(Object.assign({ target: [0, 5, 0], yaw: 0, pitch: 0.1, fov: 50, fitH: 13, fitW: 13 }, o), 1),
    get size() { return { w: cssW, h: cssH }; },
    ease, easeOut, clamp, lerp,
  };
})();
