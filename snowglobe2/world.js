'use strict';
/* world.js —— 用 3D 笔触“画”出水晶球里的世界，以及玻璃外面的冰湖（单位：世界坐标，y 向上）
   顶点布局 24 float：pos3 tan3 | side u wA seed | colA rgba | colB rgb aB | occ group order sway | glow wB
   分组 group：0 雪地/球底积雪 1 红绒底座 2 树 3 金线/银丝带 4 粉色垂珠 5 背景金线（不随球晃动）6 枝上积雪 7 树干
   冰湖层（不随球晃动）：8 冰面/小岛/湖岸雪 9 松树与远山 10 冰上的暖光小路 11 星座连线
   两层各用一份顶点缓冲，每层顶点数必须 < 65000（Uint16 索引）；超出的笔触会被丢弃并计数。 */

const World = (() => {
  const G = { c: [0, 5, 0], r: 12 };
  const T = { x: 0.6, z: -1.0, y0: 1.1, h: 10.5, R: 4.8, tiers: 6 };
  const STAR = [T.x, T.y0 + T.h + 0.5, T.z];
  const L = norm([0.65, 0.45, 0.62]);

  /* —— 玻璃外的冰湖：球立在湖边的小雪岛上，湖对岸是星光邮局和小镇 —— */
  const LY = -10.6;
  const LAKE = {
    LY,
    center: [0, -62], ax: 58, az: 80, island: 19,
    start: [-3, LY, -19.5],
    lanterns: [[-5, LY, -32], [6, LY, -52], [-6, LY, -72], [5, LY, -92], [-2, LY, -112]],
    po: [3, LY, -150], poH: 15, mailbox: [-5, LY, -141],
    houses: [
      { p: [-19, LY, -158], h: 10.5, k: 'houseA' }, { p: [22, LY, -160], h: 11, k: 'houseB' },
      { p: [-36, LY, -166], h: 9.5, k: 'houseB' }, { p: [39, LY, -154], h: 9, k: 'houseA' },
    ],
    hare: [-1, LY, -42], fish: [3, LY - 0.12, -62],
    // 星座：D A E B C 依次点亮，连成一只信封（矩形 + 封口的 V）
    stars: [[-40, 66, -330], [-40, 114, -330], [0, 84, -330], [40, 114, -330], [40, 66, -330]],
    moon: [-230, 160, -520],
  };
  LAKE.trailPts = [LAKE.start].concat(LAKE.lanterns, [[LAKE.po[0], LY, LAKE.po[2] + 1.2]]);
  const SPAN = 0.14, TRAIL_ORD = (k) => k * 0.86 / 6, CONST_ORD = [0, 0.2, 0.4, 0.6, 0.74, 0.8];
  /* 进度值 → 第 k 段完整画出（笔触按 ord 依次显现，见 gl.js 的 loc） */
  LAKE.trailT = (k) => Math.min(1, (TRAIL_ORD(k) + SPAN) / (1 + SPAN));
  LAKE.constT = (k) => Math.min(1, (CONST_ORD[k] + SPAN) / (1 + SPAN));
  LAKE.inLake = (x, z) => (x / LAKE.ax) ** 2 + ((z - LAKE.center[1]) / LAKE.az) ** 2 < 1;
  LAKE.islandY = (r) => LY + 1.45 * Math.pow(Math.max(0, 1 - (r / LAKE.island) ** 2), 0.6);

  function norm(v) { const l = Math.hypot(v[0], v[1], v[2]) || 1; return [v[0] / l, v[1] / l, v[2] / l]; }
  function rng(seed) {
    let a = seed >>> 0;
    return () => { a = (a + 0x6D2B79F5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  }
  const lerp = (a, b, t) => a + (b - a) * t;
  const clamp = (x, a = 0, b = 1) => Math.max(a, Math.min(b, x));
  function ramp(stops, t) {
    t = clamp(t);
    for (let i = 1; i < stops.length; i++) {
      if (t <= stops[i][0]) {
        const a = stops[i - 1], b = stops[i], k = (t - a[0]) / (b[0] - a[0]);
        return [lerp(a[1], b[1], k), lerp(a[2], b[2], k), lerp(a[3], b[3], k)];
      }
    }
    const s = stops[stops.length - 1]; return [s[1], s[2], s[3]];
  }
  // 松绿（参考插画）与 樱粉（参考视频）两套色带
  const GREEN = [[0, .035, .075, .045], [.32, .085, .18, .085], [.58, .19, .33, .11], [.8, .46, .52, .21], [1, .84, .80, .48]];
  const PINK = [[0, .15, .085, .12], [.32, .40, .19, .29], [.58, .76, .40, .55], [.8, .92, .62, .74], [1, .98, .86, .91]];
  const RED = [[0, .2, .03, .055], [.35, .43, .085, .13], [.7, .66, .2, .26], [1, .86, .5, .55]];
  const ROSE = [[0, .24, .055, .1], [.35, .5, .15, .25], [.7, .74, .34, .45], [1, .92, .64, .7]];

  function radiusAt(y) {
    const t = (y - T.y0) / T.h;
    if (t < 0 || t > 1) return 0;
    const f = (t * T.tiers) % 1;
    return T.R * Math.pow(1 - t, 1.0) * (0.66 + 0.34 * Math.pow(1 - f, 1.3)) + 0.22 * (1 - t);
  }
  function groundY(x, z) { const r2 = x * x + z * z; return 0.55 * (1 - r2 / 119) - 0.05; }

  function bez(p0, p1, p2, n) {
    const o = [];
    for (let i = 0; i < n; i++) {
      const t = i / (n - 1), a = (1 - t) * (1 - t), b = 2 * (1 - t) * t, c = t * t;
      o.push([a * p0[0] + b * p1[0] + c * p2[0], a * p0[1] + b * p1[1] + c * p2[1], a * p0[2] + b * p1[2] + c * p2[2]]);
    }
    return o;
  }
  const rgba = (c, a) => [c[0], c[1], c[2], a];
  const mix3 = (a, b, t) => [lerp(a[0], b[0], t), lerp(a[1], b[1], t), lerp(a[2], b[2], t)];

  /* 一层笔触：顶点缓冲 + 8 个方位的远→近索引。bias 用来让整类笔触固定画在前/后（冰面最先，暖光小路最后） */
  function makeLayer(R) {
    const MAXV = 65000, F = 24;
    const D = new Float32Array(MAXV * F);
    const strokes = [];
    let nv = 0, dropped = 0;

    /* pts: [[x,y,z]…]；o: { w, wB, taper(0 羽毛/1 两头尖/2 平), a0,a1,b0,b1 (rgba), occ, g, ord, sway, bias, wf(i,u), wfB(i,u) } */
    function add(pts, o) {
      const n = pts.length;
      if (n < 2) return;
      if (nv + n * 2 > MAXV) { dropped++; return; }
      const seed = R();
      const i0 = nv;
      let cx = 0, cy = 0, cz = 0;
      for (let i = 0; i < n; i++) {
        const p = pts[i], u = i / (n - 1);
        const a = pts[Math.max(0, i - 1)], b = pts[Math.min(n - 1, i + 1)];
        const t = norm([b[0] - a[0], b[1] - a[1], b[2] - a[2]]);
        let f;
        if (o.taper === 1) f = Math.pow(Math.sin(Math.PI * (0.04 + 0.92 * u)), 0.6);
        else if (o.taper === 2) f = 0.85 + 0.15 * Math.sin(Math.PI * u);
        else f = (0.35 + 0.65 * Math.min(1, u / 0.15)) * Math.pow(1 - u * 0.92, 0.7);
        const wa = o.w * f * (o.wf ? o.wf(i, u) : 1);
        const wb = (o.wB != null ? o.wB : o.w) * f * (o.wfB ? o.wfB(i, u) : 1);
        const k = Math.pow(u, 0.8);
        const ca = [lerp(o.a0[0], o.a1[0], k), lerp(o.a0[1], o.a1[1], k), lerp(o.a0[2], o.a1[2], k), lerp(o.a0[3], o.a1[3], k)];
        const b0 = o.b0 || o.a0, b1 = o.b1 || o.a1;
        const cb = [lerp(b0[0], b1[0], k), lerp(b0[1], b1[1], k), lerp(b0[2], b1[2], k), lerp(b0[3], b1[3], k)];
        for (let s = -1; s <= 1; s += 2) {
          const j = nv * F;
          D[j] = p[0]; D[j + 1] = p[1]; D[j + 2] = p[2];
          D[j + 3] = t[0]; D[j + 4] = t[1]; D[j + 5] = t[2];
          D[j + 6] = s; D[j + 7] = u; D[j + 8] = wa; D[j + 9] = seed;
          D[j + 10] = ca[0]; D[j + 11] = ca[1]; D[j + 12] = ca[2]; D[j + 13] = ca[3];
          D[j + 14] = cb[0]; D[j + 15] = cb[1]; D[j + 16] = cb[2]; D[j + 17] = cb[3];
          D[j + 18] = o.occ; D[j + 19] = o.g; D[j + 20] = o.ord; D[j + 21] = o.sway || 0;
          D[j + 22] = 0; D[j + 23] = wb;
          nv++;
        }
        cx += p[0]; cy += p[1]; cz += p[2];
      }
      strokes.push({ i0, n, c: [cx / n, cy / n, cz / n], g: o.g, bias: o.bias || 0 });
    }

    // 8 个方位的远→近排序（摄像机朝向哪边就挑哪一组）；5、11 组是天上的线，永远最先画
    function finish(name) {
      const orders = [];
      let cnt = 0;
      for (const s of strokes) cnt += (s.n - 1) * 6;
      for (let k = 0; k < 8; k++) {
        const a = k * Math.PI / 4, dx = Math.sin(a), dz = Math.cos(a);
        const key = strokes.map((s, i) => [s.g === 5 || s.g === 11 ? -1e9 : s.bias + s.c[0] * dx + s.c[2] * dz, i]);
        key.sort((A, B) => A[0] - B[0]);
        const idx = new Uint16Array(cnt);
        let j = 0;
        for (const [, si] of key) {
          const s = strokes[si];
          for (let p = 0; p < s.n - 1; p++) {
            const a0 = s.i0 + p * 2;
            idx[j++] = a0; idx[j++] = a0 + 1; idx[j++] = a0 + 2;
            idx[j++] = a0 + 1; idx[j++] = a0 + 3; idx[j++] = a0 + 2;
          }
        }
        orders.push(idx);
      }
      if (dropped && typeof console !== 'undefined') console.warn(`[world] ${name}: ${dropped} strokes over budget`);
      return { data: D.subarray(0, nv * F), orders, verts: nv, strokes: strokes.length, dropped };
    }
    return { add, finish };
  }

  function build(q) {
    const R = rng(20261225);
    const layer = makeLayer(R), add = layer.add;
    const N = (k) => Math.max(8, Math.round(k * q));

    /* —— 天空里的金色细线（插画里那道弧线），最先画，永远在最远处 —— */
    function skyLine(seed, x0, x1, yA, yB, zc, alpha) {
      const pts = [];
      for (let i = 0; i <= 420; i++) {
        const t = i / 420;
        pts.push([lerp(x0, x1, t) + 3 * Math.sin(t * 17 + seed),
          lerp(yA, yB, t) + 13 * Math.sin(Math.PI * t * 1.05 + 0.1) + 2.6 * Math.cos(t * 17 + seed),
          zc - 4 * Math.sin(t * 6 + seed)]);
      }
      for (let i = 0; i < pts.length - 1; i += 13) {
        add(pts.slice(i, i + 15), { w: 0.07, taper: 2, a0: [1, .8, .4, alpha], a1: [1, .86, .5, alpha], occ: 0, g: 5, ord: i / pts.length, sway: 0 });
      }
    }
    skyLine(0.3, -30, 30, -6, 4, -18, 0.75);
    skyLine(2.1, 28, -24, -12, 10, -26, 0.35);

    /* —— 红绒底座（插画）：外扩的裙摆 + 褶皱 —— */
    const rb = (y, th) => { const s = clamp((-3 - y) / 7); return 9.2 + 3.4 * Math.pow(s, 0.9) + 0.35 * Math.sin(th * 7 + s * 2) * s; };
    for (let i = 0, n = N(560); i < n; i++) {
      const y = -2.9 - Math.pow(R(), 0.9) * 6.8, th0 = R() * Math.PI * 2, len = 3 + R() * 2.6;
      const pts = [];
      for (let k = 0; k < 11; k++) { // 11 个点（原 14）：省下顶点让金线、枝上积雪、垂珠在桌面高画质下也画得出来
        const th = th0 + (k / 10) * len / rb(y, th0), r = rb(y, th), yy = y + 0.12 * Math.sin(k * 0.91 + th0);
        pts.push([Math.sin(th) * r, yy, Math.cos(th) * r]);
      }
      const nx = Math.sin(th0), nz = Math.cos(th0);
      const lam = Math.max(0, nx * L[0] + 0.3 * L[1] + nz * L[2]);
      const fold = 0.5 + 0.5 * Math.cos(th0 * 7 + 2 * clamp((-3 - y) / 7));
      const tn = clamp(0.12 + 0.45 * lam + 0.3 * fold + 0.15 * R() - 0.18 * clamp((-3 - y) / 7));
      const ca = ramp(RED, tn), cb = ramp(ROSE, tn);
      add(pts, { w: 0.5 + R() * 0.45, taper: 1, a0: rgba(ca, .85), a1: rgba(ramp(RED, tn + .1), .7), b0: rgba(cb, .85), b1: rgba(ramp(ROSE, tn + .1), .75), occ: 0.96, g: 1, ord: R(), sway: 0 });
    }
    for (let i = 0, n = N(60); i < n; i++) {
      const th = (Math.floor(R() * 7) * 2 + 1) * Math.PI / 7 + (R() - 0.5) * 0.15, pts = [];
      for (let k = 0; k < 6; k++) { const y = -3.4 - k * 1.1, r = rb(y, th) + 0.05; pts.push([Math.sin(th) * r, y, Math.cos(th) * r]); }
      add(pts, { w: 0.3 + R() * 0.2, taper: 1, a0: rgba(ramp(RED, .02), .3), a1: rgba(ramp(RED, .08), .2), b0: rgba(ramp(ROSE, .02), .3), b1: rgba(ramp(ROSE, .08), .2), occ: 0.9, g: 1, ord: R() });
    }
    for (let i = 0, n = N(70); i < n; i++) {
      const th0 = R() * Math.PI * 2, y = -2.75 - R() * 0.4, pts = [];
      for (let k = 0; k < 8; k++) { const th = th0 + k * 0.05; pts.push([Math.sin(th) * 9.35, y, Math.cos(th) * 9.35]); }
      add(pts, { w: 0.18, taper: 1, a0: [.95, .62, .66, .6], a1: [.98, .72, .76, .5], b0: [1, .74, .8, .6], b1: [1, .82, .86, .5], occ: 0.8, g: 1, ord: R() });
    }

    /* —— 球底积雪（从球外透过玻璃看到的下半球雪）—— */
    for (let i = 0, n = N(380); i < n; i++) {
      const y = -6.3 + R() * 6.4, hr = Math.sqrt(Math.max(0, 11.7 * 11.7 - (y - 5) * (y - 5)));
      const th0 = R() * Math.PI * 2, len = 1 + R() * 1.4, pts = [];
      for (let k = 0; k < 6; k++) { const th = th0 + (k / 5) * len / hr; pts.push([Math.sin(th) * hr, y + 0.1 * Math.sin(k), Math.cos(th) * hr]); }
      const s = clamp((y + 6.3) / 6.4), c = [lerp(.5, .84, s), lerp(.51, .85, s), lerp(.58, .9, s)];
      add(pts, { w: 0.45 + R() * 0.35, taper: 1, a0: rgba(c, .82), a1: rgba(c, .75), occ: 0.97, g: 0, ord: R() });
    }

    /* —— 球内雪地：树下有阴影，粉色主题时树下是一汪粉光 —— */
    for (let i = 0, n = N(760); i < n; i++) {
      const r = 10.6 * Math.sqrt(R()), th = R() * Math.PI * 2;
      const x = Math.sin(th) * r, z = Math.cos(th) * r;
      const dir = th + Math.PI / 2 + (R() - 0.5) * 1.2, len = 0.6 + R() * 1.1, pts = [];
      for (let k = 0; k < 5; k++) {
        const s = (k / 4 - 0.5) * len, px = x + Math.sin(dir) * s, pz = z + Math.cos(dir) * s;
        pts.push([px, groundY(px, pz) + 0.02, pz]);
      }
      const dT = Math.hypot(x - T.x, z - T.z), sh = Math.exp(-dT * dT / 9);
      const lit = 0.5 + 0.5 * clamp((x * 0.5 + z * 0.6) / 10 + 0.3);
      const tone = clamp(0.55 + 0.4 * lit + 0.1 * R() - 0.35 * sh);
      const ca = [lerp(.5, .9, tone), lerp(.52, .91, tone), lerp(.6, .95, tone)];
      const pk = Math.exp(-dT * dT / 16);
      const cb = [lerp(ca[0], .95, pk), lerp(ca[1], .62, pk), lerp(ca[2], .78, pk)];
      add(pts, { w: 0.3 + R() * 0.36, taper: 1, a0: rgba(ca, .7), a1: rgba(ca, .62), b0: rgba(cb, .7), b1: rgba(cb, .62), occ: 0.95, g: 0, ord: R() });
    }

    /* —— 树干 —— */
    for (let i = 0; i < 8; i++) {
      const th = R() * Math.PI * 2, r = 0.12 + R() * 0.22, pts = [];
      for (let k = 0; k < 6; k++) { const y = k / 5 * (T.y0 + 1); pts.push([T.x + Math.sin(th) * r * (1 - k * 0.08), y, T.z + Math.cos(th) * r]); }
      add(pts, { w: 0.13, taper: 2, a0: [.17, .10, .07, .9], a1: [.24, .15, .10, .8], b0: [.24, .12, .17, .9], b1: [.32, .18, .24, .8], occ: 0.9, g: 7, ord: R() * 0.5 });
    }

    /* —— 树：内层暗笔触 → 分层下垂的枝 → 外表面细针叶 → 枝上积雪 —— */
    const surf = (th, r, y) => [T.x + Math.cos(th) * r, y, T.z + Math.sin(th) * r];
    for (let i = 0, n = N(260); i < n; i++) {
      const t = Math.pow(R(), 1.2), y = T.y0 + t * T.h, th = R() * Math.PI * 2;
      const r1 = radiusAt(y) * (0.25 + 0.45 * R()), r0 = r1 * 0.3;
      const pts = bez(surf(th, r0, y + 0.2), surf(th + 0.1, (r0 + r1) / 2, y + 0.25), surf(th + 0.2, r1, y - 0.3), 6);
      const tn = 0.02 + R() * 0.14;
      add(pts, { w: 0.22 + R() * 0.15, taper: 0, a0: rgba(ramp(GREEN, tn), .65), a1: rgba(ramp(GREEN, tn + .1), .6), b0: rgba(ramp(PINK, tn), .55), b1: rgba(ramp(PINK, tn + .1), .5), occ: 0.9, g: 2, ord: t * 0.9 + R() * 0.04, sway: 0.3 });
    }
    for (let i = 0, n = N(900); i < n;) {
      const t = R(), y = T.y0 + t * T.h, f = (t * T.tiers) % 1;
      if (R() > 0.35 + 0.65 * (1 - f)) continue;
      i++;
      const th = R() * Math.PI * 2, rE = radiusAt(y) * (0.78 + 0.3 * R()), r0 = rE * (0.08 + 0.22 * R());
      const ys = y + 0.25 + 0.25 * R(), droop = (0.35 + 0.55 * R()) * (0.5 + rE / T.R), tw = (R() - 0.5) * 0.35;
      const pts = bez(surf(th, r0, ys), surf(th + tw * 0.5, (r0 + rE) * 0.55, ys + 0.12), surf(th + tw, rE, y - droop * 0.9), 8);
      const nn = norm([Math.cos(th), 0.4, Math.sin(th)]);
      const lam = Math.max(0, nn[0] * L[0] + nn[1] * L[1] + nn[2] * L[2]);
      const t0 = 0.1 + 0.18 * R(), t1 = clamp(0.32 + 0.5 * lam + 0.22 * R() + 0.08 * t);
      const w = 0.13 + 0.12 * R();
      add(pts, { w, wB: w * 1.05, taper: 0, a0: rgba(ramp(GREEN, t0), .78), a1: rgba(ramp(GREEN, t1), .92), b0: rgba(ramp(PINK, t0), .72), b1: rgba(ramp(PINK, t1 * .95 + .05), .9), occ: 0.82, g: 2, ord: t * 0.92 + R() * 0.06, sway: 0.6 });
    }
    for (let i = 0, n = N(1500); i < n; i++) {
      const t = 1 - Math.sqrt(R()), y = T.y0 + t * T.h, th = R() * Math.PI * 2;
      const r = radiusAt(y) * (0.82 + 0.22 * R());
      const d = norm([Math.cos(th) * 0.75, -0.6 - 0.3 * R(), Math.sin(th) * 0.75]);
      const len = (0.55 + 0.75 * R()) * (0.6 + 0.4 * (1 - t));
      const s = surf(th, r, y), pts = [];
      for (let k = 0; k < 5; k++) {
        const u = k / 4 - 0.25;
        pts.push([s[0] + d[0] * len * u, s[1] + d[1] * len * u - 0.08 * u * u, s[2] + d[2] * len * u]);
      }
      const nn = norm([Math.cos(th), 0.4, Math.sin(th)]);
      const lam = Math.max(0, nn[0] * L[0] + nn[1] * L[1] + nn[2] * L[2]);
      const tn = clamp(0.4 + 0.5 * lam + 0.15 * R());
      add(pts, { w: 0.05 + 0.05 * R(), taper: 0, a0: rgba(ramp(GREEN, tn - .1), .8), a1: rgba(ramp(GREEN, tn + .15), .9), b0: rgba(ramp(PINK, tn - .1), .78), b1: rgba(ramp(PINK, tn + .15), .9), occ: 0.72, g: 2, ord: t * 0.92 + 0.04 + R() * 0.04, sway: 1 });
    }
    for (let i = 0, n = N(150); i < n; i++) {
      const tier = Math.floor(R() * T.tiers), t = (tier + 0.04 + R() * 0.5) / T.tiers, y = T.y0 + t * T.h;
      const r = radiusAt(y) * (0.6 + 0.38 * R()), th0 = R() * Math.PI * 2, len = 0.22 + 0.35 * R(), pts = [];
      for (let k = 0; k < 4; k++) { const th = th0 + (k / 3) * len / Math.max(r, 0.5); pts.push(surf(th, r, y + 0.05 - 0.08 * Math.abs(k - 1.5))); }
      add(pts, { w: 0.1 + 0.08 * R(), taper: 1, a0: [.86, .88, .93, .34], a1: [.92, .93, .97, .3], b0: [.95, .9, .93, .34], b1: [.97, .94, .96, .3], occ: 0.75, g: 6, ord: t * 0.92 + 0.05, sway: 0.5 });
    }

    /* —— 金线（松绿）/ 银丝带（樱粉）螺旋绕树，分段以便正确前后排序 —— */
    {
      const pts = [], turns = 3.6, n = 380;
      for (let i = 0; i <= n; i++) {
        const t = 0.05 + 0.88 * i / n, y = T.y0 + t * T.h, th = 0.4 + t * turns * Math.PI * 2;
        const r = T.R * (1 - t) * 0.88 + 0.32;
        pts.push(surf(th, r, y - 0.2 * Math.abs(Math.sin(th * 1.5))));
      }
      for (let i = 0; i < n; i += 11) {
        const seg = pts.slice(i, i + 13), gi = i;
        add(seg, { w: 0.045, wB: 0.2, taper: 2, a0: [1, .8, .38, .95], a1: [1, .86, .5, .95], b0: [.95, .94, 1, .72], b1: [.98, .96, 1, .72], occ: 0.15, g: 3, ord: Math.max(0, 1 - (i + 12) / n), sway: 0.15,
          wfB: (k) => 0.3 + 0.7 * Math.abs(Math.cos((gi + k) * 0.11)) });
      }
      for (let c = 0; c < 3; c++) {
        const cp = [], th0 = c * 2.1 + 0.5, y0 = T.y0 + 2 + c * 2.8;
        for (let i = 0; i <= 60; i++) { const u = i / 60, th = th0 + u * 2.2; cp.push(surf(th, radiusAt(y0) + 1.2 + 1.5 * Math.sin(u * 3), y0 + u * 2.2 + Math.sin(u * 9) * 0.4)); }
        for (let i = 0; i < 60; i += 11) add(cp.slice(i, i + 13), { w: 0.01, wB: 0.12, taper: 2, a0: [1, 1, 1, 0], a1: [1, 1, 1, 0], b0: [.95, .95, 1, .5], b1: [.95, .95, 1, .4], occ: 0, g: 3, ord: 0.5 + c * 0.15 + i / 200, sway: 0.4 });
      }
    }

    /* —— 粉色垂珠（视频里树底那些往下滴的光）—— */
    for (let i = 0, n = N(60); i < n; i++) {
      const th = R() * Math.PI * 2, r = radiusAt(T.y0 + 0.25) * (0.7 + 0.3 * R());
      const yTop = T.y0 + 0.1, yBot = 0.2 + R() * 0.35, pts = [];
      for (let k = 0; k < 4; k++) pts.push(surf(th, r, lerp(yTop, yBot, k / 3)));
      add(pts, { w: 0.03, taper: 2, a0: [1, 1, 1, 0], a1: [1, 1, 1, 0], b0: [1, .62, .78, .8], b1: [1, .86, .92, .35], occ: 0.1, g: 4, ord: R(), sway: 0.2 });
    }

    const globe = layer.finish('globe');
    const lake = buildLake(q);
    return { globe, lake, verts: globe.verts + lake.verts, strokes: globe.strokes + lake.strokes };
  }

  /* 湖面/湖岸的大致地面高度（精灵落脚、暖光小路贴地用） */
  function groundAt(x, z) {
    const r = Math.hypot(x, z);
    if (r < LAKE.island) return LAKE.islandY(r);
    if (LAKE.inLake(x, z)) return LY;
    const s = Math.sqrt((x / LAKE.ax) ** 2 + ((z - LAKE.center[1]) / LAKE.az) ** 2);
    return LY + 0.2 + Math.min(0.6, (s - 1) * 3.2);
  }
  LAKE.groundAt = groundAt;

  /* —— 冰湖世界：冰面、小雪岛、湖岸、松树、远山（8/9 组），暖光小路（10 组），信封星座（11 组）—— */
  function buildLake(q) {
    const R = rng(1224);
    const layer = makeLayer(R), add = layer.add;
    const N = (k) => Math.max(6, Math.round(k * q));
    const TAU = Math.PI * 2, cz = LAKE.center[1];
    const ordOf = (x, z) => clamp(Math.hypot(x, z) / 240) * 0.92; // 从玻璃球向外，一圈一圈画开

    /* 冰面：深蓝紫的长笔触 + 浅色反光 + 细裂纹；整类最先画 */
    for (let i = 0, n = N(820); i < n;) {
      const x = (R() * 2 - 1) * LAKE.ax, z = cz + (R() * 2 - 1) * LAKE.az;
      if (!LAKE.inLake(x, z) || Math.hypot(x, z) < LAKE.island - 0.5) continue;
      i++;
      const kind = R(), crack = kind < 0.12, glint = !crack && kind < 0.32;
      const dir = (R() - 0.5) * 0.5 + (crack ? (R() - 0.5) * 2.4 : 0);
      const len = crack ? 1.5 + R() * 3 : 3 + R() * 7, pts = [];
      for (let k = 0; k < 6; k++) {
        const s = (k / 5 - 0.5) * len, j = crack ? (R() - 0.5) * 0.45 : 0;
        pts.push([x + Math.cos(dir) * s + j, LY + 0.01, z + Math.sin(dir) * s + j]);
      }
      const o = { g: 8, ord: ordOf(x, z), taper: 1, sway: 0 };
      if (crack) Object.assign(o, { w: 0.05 + R() * 0.04, a0: [.55, .62, .8, .38], a1: [.7, .76, .9, .3], b0: [.72, .6, .78, .38], b1: [.84, .72, .86, .3], occ: 0.3, bias: -9e6 });
      else if (glint) {
        const t = R();
        Object.assign(o, { w: 0.12 + R() * 0.1, a0: rgba(mix3([.18, .22, .34], [.3, .35, .5], t), .55), a1: rgba(mix3([.22, .26, .4], [.36, .4, .56], t), .45),
          b0: rgba(mix3([.26, .18, .32], [.4, .3, .46], t), .55), b1: rgba(mix3([.3, .22, .36], [.46, .36, .52], t), .45), occ: 0.6, bias: -9e6 });
      } else {
        const t = R();
        Object.assign(o, { w: 0.45 + R() * 0.4, a0: rgba(mix3([.055, .065, .11], [.1, .12, .19], t), .68), a1: rgba(mix3([.07, .08, .13], [.12, .14, .21], t), .62),
          b0: rgba(mix3([.085, .055, .1], [.14, .1, .18], t), .68), b1: rgba(mix3([.1, .07, .12], [.16, .12, .2], t), .62), occ: 0.92, bias: -1e7 });
      }
      add(pts, o);
    }

    /* 玻璃球脚下的小雪岛（底座半埋在雪里） */
    for (let i = 0, n = N(380); i < n; i++) {
      const r = 12.4 + Math.pow(R(), 0.8) * (LAKE.island + 1.2 - 12.4), th = R() * TAU;
      const dir = th + Math.PI / 2 + (R() - 0.5) * 0.9, len = 0.8 + R() * 1.6, pts = [];
      for (let k = 0; k < 5; k++) {
        const s = (k / 4 - 0.5) * len, px = Math.sin(th) * r + Math.sin(dir) * s, pz = Math.cos(th) * r + Math.cos(dir) * s;
        pts.push([px, LAKE.islandY(Math.hypot(px, pz)) + 0.03, pz]);
      }
      const lit = clamp(0.5 + 0.5 * (Math.sin(th) * 0.5 + Math.cos(th) * 0.6));
      const tone = clamp(0.32 + 0.45 * lit + 0.18 * R());
      const ca = [lerp(.34, .78, tone), lerp(.36, .8, tone), lerp(.46, .9, tone)], cb = [lerp(.42, .88, tone), lerp(.32, .7, tone), lerp(.44, .82, tone)];
      add(pts, { w: 0.35 + R() * 0.4, taper: 1, a0: rgba(ca, .8), a1: rgba(ca, .72), b0: rgba(cb, .8), b1: rgba(cb, .72), occ: 0.95, g: 8, ord: ordOf(pts[2][0], pts[2][2]) * 0.5 });
    }
    /* 兔子蹲着的小雪堆 */
    for (let i = 0; i < 16; i++) {
      const th = R() * TAU, r = R() * 1.9, x = LAKE.hare[0] + Math.cos(th) * r, z = LAKE.hare[2] + Math.sin(th) * r, len = 0.6 + R() * 0.8, pts = [];
      for (let k = 0; k < 4; k++) { const s = (k / 3 - 0.5) * len; pts.push([x + Math.sin(th) * s, LY + 0.3 * (1 - r / 2) + 0.02, z - Math.cos(th) * s]); }
      add(pts, { w: 0.3 + R() * 0.2, taper: 1, a0: [.62, .64, .76, .8], a1: [.7, .72, .84, .7], b0: [.7, .6, .72, .8], b1: [.78, .68, .8, .7], occ: 0.95, g: 8, ord: ordOf(x, z) });
    }

    /* 湖岸：沿椭圆湖沿的积雪，越往外越高 */
    for (let i = 0, n = N(460); i < n; i++) {
      const ph = R() * TAU, s = 1.005 + Math.pow(R(), 1.7) * 0.5;
      const x = Math.cos(ph) * LAKE.ax * s, z = cz + Math.sin(ph) * LAKE.az * s;
      const tx = -Math.sin(ph) * LAKE.ax, tz = Math.cos(ph) * LAKE.az, tl = Math.hypot(tx, tz) || 1;
      const len = 2.5 + R() * 5 * s, h0 = LY + 0.2 + Math.min(0.6, (s - 1) * 3.2), pts = [];
      for (let k = 0; k < 5; k++) { const u = (k / 4 - 0.5) * len; pts.push([x + tx / tl * u, h0 + 0.08 * Math.sin(k + ph * 9), z + tz / tl * u]); }
      const tone = clamp(0.42 + 0.4 * R() + (s - 1) * 0.4);
      const ca = [lerp(.28, .62, tone), lerp(.3, .64, tone), lerp(.4, .76, tone)], cb = [lerp(.34, .7, tone), lerp(.26, .56, tone), lerp(.38, .7, tone)];
      add(pts, { w: 0.45 + R() * 0.55, taper: 1, a0: rgba(ca, .82), a1: rgba(ca, .74), b0: rgba(cb, .82), b1: rgba(cb, .74), occ: 0.95, g: 8, ord: ordOf(x, z) });
    }
    /* 对岸的雪原（小镇就在上面） */
    for (let i = 0, n = N(260); i < n;) {
      const x = (R() * 2 - 1) * 175, z = -140 - R() * 82;
      if (LAKE.inLake(x, z)) continue;
      i++;
      const len = 5 + R() * 8, dir = (R() - 0.5) * 0.3, y0 = LY + 0.55 + R() * 0.45, pts = [];
      for (let k = 0; k < 5; k++) { const u = (k / 4 - 0.5) * len; pts.push([x + Math.cos(dir) * u, y0, z + Math.sin(dir) * u]); }
      const tone = 0.4 + 0.45 * R();
      const ca = [lerp(.26, .58, tone), lerp(.28, .6, tone), lerp(.38, .72, tone)], cb = [lerp(.32, .66, tone), lerp(.24, .52, tone), lerp(.36, .66, tone)];
      add(pts, { w: 0.7 + R() * 0.6, taper: 1, a0: rgba(ca, .8), a1: rgba(ca, .7), b0: rgba(cb, .8), b1: rgba(cb, .7), occ: 0.95, g: 8, ord: ordOf(x, z) });
    }

    /* 松树：一层层下垂的枝 + 枝头积雪 */
    const DK = [.03, .055, .055], LT = [.09, .16, .14];
    function pine(x, z, h, det) {
      const y0 = groundAt(x, z), tiers = det ? 6 : 4, per = det ? 7 : 5, ord = ordOf(x, z), sc = 0.6 + h / 14;
      add([[x, y0 - 0.2, z], [x, y0 + h * 0.3, z]], { w: 0.12 + h * 0.012, taper: 2, a0: [.1, .07, .06, .9], a1: [.12, .09, .07, .9], occ: 0.95, g: 9, ord });
      for (let t = 0; t < tiers; t++) {
        const f = t / tiers, yT = y0 + h * (0.2 + 0.75 * f), r = h * 0.34 * (1 - f * 0.85) + 0.25;
        for (let k = 0; k < per; k++) {
          const th = (k / per) * TAU + R() * 0.6;
          const lam = clamp(0.5 + 0.5 * (Math.cos(th) * L[0] + Math.sin(th) * L[2]));
          const pts = bez([x, yT + h * 0.09, z], [x + Math.cos(th) * r * 0.55, yT + h * 0.05, z + Math.sin(th) * r * 0.55], [x + Math.cos(th) * r, yT - r * 0.35, z + Math.sin(th) * r], 5);
          add(pts, { w: (0.22 + R() * 0.12) * sc, taper: 0, a0: rgba(mix3(DK, LT, lam * 0.4), .92), a1: rgba(mix3(DK, LT, 0.3 + lam * 0.7), .9), occ: 0.93, g: 9, ord, sway: 0.12 });
        }
        const th0 = R() * TAU, sp = [];
        for (let k = 0; k < 3; k++) { const th = th0 + k * 0.55; sp.push([x + Math.cos(th) * r * 0.62, yT + 0.05 + h * 0.02, z + Math.sin(th) * r * 0.62]); }
        add(sp, { w: 0.16 * sc, taper: 1, a0: [.64, .68, .8, .75], a1: [.78, .82, .92, .7], b0: [.76, .66, .78, .75], b1: [.86, .78, .88, .7], occ: 0.85, g: 9, ord });
      }
    }
    for (let i = 0, n = N(22); i < n; i++) pine((R() * 2 - 1) * 150, -172 - R() * 30, 9 + R() * 9, false);
    for (let i = 0, n = N(16); i < n; i++) { const s = i % 2 ? 1 : -1; pine(s * (64 + R() * 22), -8 - R() * 132, 7 + R() * 6, true); }
    pine(-16, 4, 6.2, true); pine(14.5, -9, 5.2, true); pine(-13.5, -12.5, 4.6, true);

    /* 远山：三圈层叠的山影（越远越淡），山脊一道月光 */
    for (let lh = 0; lh < 3; lh++) {
      const RL = 200 + lh * 34, rows = N(10), nseg = Math.round(TAU * RL / 46);
      const tint = [[.05, .045, .08], [.075, .062, .105], [.1, .082, .135]][lh];
      const rim = mix3(tint, [.42, .4, .56], 0.5);
      const ridge = (ph) => 8 + lh * 5 + (6 + lh * 4) * (0.5 + 0.5 * Math.sin(ph * 5 + lh * 1.3)) + 3 * Math.sin(ph * 13 + lh * 2.1);
      const at = (ph, y) => [Math.sin(ph) * RL, y, -70 + Math.cos(ph) * RL];
      for (let sI = 0; sI < nseg; sI++) {
        const ph0 = (sI / nseg) * TAU, dph = (TAU / nseg) * 1.2;
        for (let r = 0; r < rows; r++) {
          const f = (r + 0.7) / rows, pts = [];
          for (let k = 0; k < 7; k++) { const ph = ph0 + (k / 6 - 0.1) * dph; pts.push(at(ph, LY - 0.6 + f * (ridge(ph) + 0.6))); }
          add(pts, { w: (ridge(ph0) + 0.6) / rows * 0.62 + 0.4, taper: 2, a0: rgba(tint, .95), a1: rgba(tint, .95), occ: 0.97, g: 9, ord: 0.8 + lh * 0.05 + f * 0.04 });
        }
        const pts = [];
        for (let k = 0; k < 7; k++) { const ph = ph0 + (k / 6 - 0.1) * dph; pts.push(at(ph, LY + ridge(ph) - 0.15)); }
        add(pts, { w: 0.32, taper: 1, a0: rgba(rim, .6), a1: rgba(rim, .5), occ: 0.4, g: 9, ord: 0.94 });
      }
    }

    /* 暖光小路：从雪岛到每一盏灯，最后到邮局门口；每段三股细金线，按段依次画出；整类最后画（贴在冰面上） */
    for (let k = 0; k < 6; k++) {
      const a = LAKE.trailPts[k], b = LAKE.trailPts[k + 1];
      const dx = b[0] - a[0], dz = b[2] - a[2], dl = Math.hypot(dx, dz) || 1, nx = -dz / dl, nz = dx / dl;
      for (let s = 0; s < 3; s++) {
        const off = (s - 1) * 0.32, ph = R() * TAU, pts = [];
        for (let i = 0; i < 28; i++) {
          const u = i / 27, wob = Math.sin(u * Math.PI * 2.2 + ph) * 0.9 * Math.sin(u * Math.PI) + off;
          const x = a[0] + dx * u + nx * wob, z = a[2] + dz * u + nz * wob;
          pts.push([x, groundAt(x, z) + 0.07, z]);
        }
        add(pts, { w: s === 1 ? 0.2 : 0.1, taper: 1, a0: [1, .74, .38, .9], a1: [1, .88, .6, .85], b0: [1, .66, .74, .9], b1: [1, .84, .9, .85], occ: 0.08, g: 10, ord: TRAIL_ORD(k), bias: 1e7 });
      }
    }

    /* 信封星座：D→A→E→B→C 随灯笼依次连上，最后补上底边和顶边 */
    const S5 = LAKE.stars, segs = [[0, 1], [1, 2], [2, 3], [3, 4], [4, 0], [1, 3]];
    segs.forEach(([i, j], k) => {
      const p = S5[i], qq = S5[j], pts = [];
      for (let m = 0; m < 14; m++) {
        const u = 0.06 + 0.88 * m / 13, w = Math.sin(u * Math.PI * 3 + k) * 0.5;
        pts.push([lerp(p[0], qq[0], u) + w * 0.4, lerp(p[1], qq[1], u) + w, lerp(p[2], qq[2], u)]);
      }
      add(pts, { w: 0.55, taper: 1, a0: [1, .86, .55, .9], a1: [1, .9, .66, .9], b0: [1, .78, .88, .9], b1: [1, .86, .92, .9], occ: 0, g: 11, ord: CONST_ORD[k] });
    });

    return layer.finish('lake');
  }

  /* 树表面上的点（挂饰用）：t=高度比例，th=角度，k=半径系数 */
  function onTree(t, th, k = 0.9) {
    const y = T.y0 + t * T.h, r = radiusAt(y) * k;
    return [T.x + Math.cos(th) * r, y - 0.1, T.z + Math.sin(th) * r];
  }
  function spots(n, seed, t0 = 0.08, t1 = 0.86) {
    const R = rng(seed), o = [];
    for (let i = 0; i < n; i++) {
      const t = t0 + (t1 - t0) * Math.pow(R(), 0.85), th = R() * Math.PI * 2;
      o.push({ p: onTree(t, th, 0.86 + 0.1 * R()), t, th, r: R() });
    }
    return o;
  }

  return { G, T, STAR, LAKE, radiusAt, groundY, groundAt, build, onTree, spots, rng };
})();
