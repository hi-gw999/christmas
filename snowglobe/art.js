'use strict';
/* art.js —— 用 Canvas 2D 一次性手绘出所有贴图，打包成一张图集；另有一张“雾面写字”的文字蒙版 */

const Art = (() => {
  const TAU = Math.PI * 2;
  function rng(seed) {
    let a = seed >>> 0;
    return () => { a = (a + 0x6D2B79F5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  }
  function radial(c, x, y, r, stops) {
    const g = c.createRadialGradient(x, y, 0, x, y, r);
    stops.forEach(([o, col]) => g.addColorStop(o, col));
    c.fillStyle = g; c.beginPath(); c.arc(x, y, r, 0, TAU); c.fill();
  }
  function dabs(c, R, cx, cy, rx, ry, n, col, s0, s1, a) {
    c.save(); c.globalAlpha = a; c.fillStyle = col;
    for (let i = 0; i < n; i++) {
      const t = R() * TAU, r = Math.sqrt(R());
      const x = cx + Math.cos(t) * rx * r, y = cy + Math.sin(t) * ry * r, s = s0 + (s1 - s0) * R();
      c.beginPath(); c.ellipse(x, y, s, s * (0.4 + 0.4 * R()), R() * TAU, 0, TAU); c.fill();
    }
    c.restore();
  }

  /* ———— 小物件 ———— */
  const D = {
    glow(c, w) { radial(c, w / 2, w / 2, w / 2, [[0, 'rgba(255,255,255,1)'], [.25, 'rgba(255,255,255,.55)'], [.6, 'rgba(255,255,255,.12)'], [1, 'rgba(255,255,255,0)']]); },
    dot(c, w) { radial(c, w / 2, w / 2, w / 2, [[0, 'rgba(255,255,255,1)'], [.45, 'rgba(255,255,255,.9)'], [.75, 'rgba(255,255,255,.25)'], [1, 'rgba(255,255,255,0)']]); },
    bokeh(c, w) {
      const r = w / 2;
      radial(c, r, r, r, [[0, 'rgba(255,255,255,.42)'], [.7, 'rgba(255,255,255,.36)'], [.86, 'rgba(255,255,255,.5)'], [.93, 'rgba(255,255,255,.2)'], [1, 'rgba(255,255,255,0)']]);
    },
    spark4(c, w) {
      const r = w / 2;
      radial(c, r, r, r * 0.55, [[0, 'rgba(255,255,255,.9)'], [.3, 'rgba(255,255,255,.3)'], [1, 'rgba(255,255,255,0)']]);
      c.fillStyle = '#fff';
      for (let k = 0; k < 4; k++) {
        c.save(); c.translate(r, r); c.rotate(k * Math.PI / 2);
        c.beginPath(); c.moveTo(0, -r * 0.98); c.quadraticCurveTo(r * 0.06, -r * 0.1, 0, 0); c.quadraticCurveTo(-r * 0.06, -r * 0.1, 0, -r * 0.98); c.fill();
        c.restore();
      }
      c.save(); c.translate(r, r); c.rotate(Math.PI / 4); c.globalAlpha = 0.5;
      for (let k = 0; k < 4; k++) { c.rotate(Math.PI / 2); c.beginPath(); c.moveTo(0, -r * 0.45); c.lineTo(r * 0.03, 0); c.lineTo(-r * 0.03, 0); c.fill(); }
      c.restore();
    },
    star5(c, w) {
      const r = w / 2;
      radial(c, r, r, r, [[0, 'rgba(255,255,255,.45)'], [.5, 'rgba(255,255,255,.12)'], [1, 'rgba(255,255,255,0)']]);
      c.save(); c.translate(r, r);
      c.beginPath();
      for (let k = 0; k < 10; k++) { const a = -Math.PI / 2 + k * Math.PI / 5, rr = k % 2 ? r * 0.27 : r * 0.58; c.lineTo(Math.cos(a) * rr, Math.sin(a) * rr); }
      c.closePath();
      c.lineJoin = 'round'; c.lineWidth = r * 0.16; c.strokeStyle = '#fff'; c.fillStyle = '#fff';
      c.shadowColor = 'rgba(255,255,255,.9)'; c.shadowBlur = r * 0.2;
      c.stroke(); c.fill(); c.restore();
    },
    burst(c, w) {
      const R = rng(11), r = w / 2;
      c.save(); c.translate(r, r); c.lineCap = 'round';
      for (let k = 0; k < 34; k++) {
        const a = k / 34 * TAU + R() * 0.12, l = r * (0.45 + 0.5 * R());
        c.strokeStyle = `rgba(225,222,230,${0.25 + 0.3 * R()})`; c.lineWidth = 1 + R() * 1.4;
        c.beginPath(); c.moveTo(Math.cos(a) * r * 0.08, Math.sin(a) * r * 0.08); c.lineTo(Math.cos(a) * l, Math.sin(a) * l); c.stroke();
      }
      c.restore();
      radial(c, r, r, r * 0.18, [[0, 'rgba(255,255,255,.7)'], [1, 'rgba(255,255,255,0)']]);
    },
    streak(c, w, h) {
      const g = c.createLinearGradient(0, 0, 0, h);
      g.addColorStop(0, 'rgba(255,255,255,0)'); g.addColorStop(.7, 'rgba(255,255,255,.8)'); g.addColorStop(1, 'rgba(255,255,255,0)');
      c.fillStyle = g; c.fillRect(w / 2 - 1.5, 0, 3, h);
    },
    rose(c, w) {
      const r = w / 2, R = rng(5);
      radial(c, r, r, r, [[0, 'rgba(255,200,220,.35)'], [1, 'rgba(255,200,220,0)']]);
      c.save(); c.translate(r, r); c.lineCap = 'round';
      const ring = (n, dist, pr, col, rot) => {
        for (let k = 0; k < n; k++) {
          const a = k / n * TAU + rot, x = Math.cos(a) * dist, y = Math.sin(a) * dist;
          const g = c.createRadialGradient(x * 0.6, y * 0.6, pr * 0.1, x, y, pr);
          g.addColorStop(0, col[0]); g.addColorStop(1, col[1]);
          c.fillStyle = g; c.beginPath(); c.ellipse(x, y, pr, pr * 0.78, a, 0, TAU); c.fill();
          c.strokeStyle = 'rgba(196,76,118,.42)'; c.lineWidth = r * 0.022;
          c.beginPath(); c.ellipse(x, y, pr, pr * 0.78, a, -0.9, 0.9); c.stroke();
        }
      };
      ring(5, r * 0.4, r * 0.36, ['#f9c3d4', '#e98aac'], 0.2);
      ring(5, r * 0.25, r * 0.28, ['#fcd2df', '#f09fba'], 0.83);
      ring(4, r * 0.12, r * 0.2, ['#ffe0ea', '#f4adc5'], 0.4);
      radial(c, 0, 0, r * 0.13, [[0, '#ffe8ef'], [1, '#f2a3bf']]);
      c.strokeStyle = 'rgba(186,66,108,.55)'; c.lineWidth = r * 0.028;
      c.beginPath();
      for (let t = 0; t < 2.6 * Math.PI; t += 0.1) { const rr = r * 0.015 + t * r * 0.016; c.lineTo(Math.cos(t) * rr, Math.sin(t) * rr); }
      c.stroke();
      c.strokeStyle = 'rgba(255,245,248,.55)'; c.lineWidth = r * 0.025;
      for (let k = 0; k < 4; k++) { const a = R() * TAU; c.beginPath(); c.arc(0, 0, r * (0.32 + 0.2 * R()), a, a + 0.6); c.stroke(); }
      c.restore();
    },
    bow(c, w) {
      const r = w / 2;
      c.save(); c.translate(r, r * 0.9); c.lineJoin = 'round';
      const loop = (s) => {
        c.beginPath(); c.moveTo(0, 0);
        c.bezierCurveTo(s * r * 0.35, -r * 0.6, s * r * 0.95, -r * 0.45, s * r * 0.8, -r * 0.02);
        c.bezierCurveTo(s * r * 0.7, r * 0.25, s * r * 0.3, r * 0.12, 0, 0);
        const g = c.createLinearGradient(0, -r * .5, 0, r * .2); g.addColorStop(0, '#ffe3ec'); g.addColorStop(1, '#f095b5');
        c.fillStyle = g; c.fill(); c.strokeStyle = '#d9668f'; c.lineWidth = r * 0.04; c.stroke();
      };
      const tail = (s) => {
        c.beginPath(); c.moveTo(s * r * 0.05, r * 0.05); c.quadraticCurveTo(s * r * 0.3, r * 0.45, s * r * 0.42, r * 0.95);
        c.lineTo(s * r * 0.22, r * 0.85); c.quadraticCurveTo(s * r * 0.15, r * 0.4, -s * r * 0.05, r * 0.08);
        c.fillStyle = '#f4a5c1'; c.fill(); c.strokeStyle = '#d9668f'; c.lineWidth = r * 0.03; c.stroke();
      };
      tail(-1); tail(1); loop(-1); loop(1);
      c.fillStyle = '#f7b9cf'; c.beginPath(); c.ellipse(0, 0, r * 0.14, r * 0.16, 0, 0, TAU); c.fill(); c.stroke();
      c.restore();
    },
    pearl(c, w) {
      const r = w / 2;
      radial(c, r, r, r * 0.95, [[0, '#ffffff'], [.5, '#f4e4ec'], [.85, '#c9a9bb'], [1, 'rgba(160,120,140,0)']]);
      radial(c, r * 0.72, r * 0.68, r * 0.3, [[0, 'rgba(255,255,255,1)'], [1, 'rgba(255,255,255,0)']]);
    },
    bauble(c, w, h, hue) {
      const r = w / 2, cols = hue === 'r' ? ['#ff8c8c', '#d11f2b', '#5c0510'] : ['#8fb3ff', '#2546c9', '#0b1450'];
      c.fillStyle = '#d9b45a'; c.fillRect(r - r * 0.16, r * 0.06, r * 0.32, r * 0.2);
      const g = c.createRadialGradient(r * 0.75, r * 0.82, r * 0.05, r, r * 1.08, r * 0.82);
      g.addColorStop(0, cols[0]); g.addColorStop(.45, cols[1]); g.addColorStop(1, cols[2]);
      c.fillStyle = g; c.beginPath(); c.arc(r, r * 1.08, r * 0.8, 0, TAU); c.fill();
      radial(c, r * 0.72, r * 0.8, r * 0.22, [[0, 'rgba(255,255,255,.95)'], [1, 'rgba(255,255,255,0)']]);
    },
    goldstar(c, w) {
      const r = w / 2;
      radial(c, r, r, r, [[0, 'rgba(255,220,120,.6)'], [.5, 'rgba(255,200,90,.15)'], [1, 'rgba(255,200,90,0)']]);
      c.save(); c.translate(r, r); c.beginPath();
      for (let k = 0; k < 10; k++) { const a = -Math.PI / 2 + k * Math.PI / 5, rr = k % 2 ? r * 0.22 : r * 0.55; c.lineTo(Math.cos(a) * rr, Math.sin(a) * rr); }
      c.closePath(); const g = c.createLinearGradient(0, -r * .5, 0, r * .5); g.addColorStop(0, '#fff1b8'); g.addColorStop(1, '#e4a326');
      c.fillStyle = g; c.fill(); c.restore();
    },
    flake(c, w) {
      const r = w / 2;
      c.save(); c.translate(r, r); c.strokeStyle = '#c8f4ff'; c.lineCap = 'round'; c.lineWidth = r * 0.07;
      c.shadowColor = 'rgba(140,230,255,.9)'; c.shadowBlur = r * 0.15;
      for (let k = 0; k < 6; k++) {
        c.rotate(TAU / 6); c.beginPath(); c.moveTo(0, 0); c.lineTo(0, -r * 0.8);
        for (const s of [0.35, 0.58]) { c.moveTo(0, -r * s); c.lineTo(r * 0.18, -r * (s + 0.16)); c.moveTo(0, -r * s); c.lineTo(-r * 0.18, -r * (s + 0.16)); }
        c.stroke();
      }
      c.restore();
    },
    note(c, w) {
      c.save(); c.fillStyle = '#fff'; c.strokeStyle = '#fff'; c.lineWidth = w * 0.07;
      c.beginPath(); c.ellipse(w * 0.36, w * 0.74, w * 0.16, w * 0.12, -0.4, 0, TAU); c.fill();
      c.beginPath(); c.moveTo(w * 0.5, w * 0.72); c.lineTo(w * 0.5, w * 0.14); c.quadraticCurveTo(w * 0.62, w * 0.3, w * 0.8, w * 0.34); c.stroke();
      c.restore();
    },
    heart(c, w) {
      c.save(); c.translate(w / 2, w * 0.55); const s = w * 0.4;
      c.beginPath(); c.moveTo(0, s * 0.7);
      c.bezierCurveTo(-s * 1.2, -s * 0.1, -s * 0.6, -s * 1.0, 0, -s * 0.4);
      c.bezierCurveTo(s * 0.6, -s * 1.0, s * 1.2, -s * 0.1, 0, s * 0.7);
      c.fillStyle = '#ff8fb5'; c.shadowColor = 'rgba(255,120,170,.8)'; c.shadowBlur = w * 0.12; c.fill(); c.restore();
    },
    confetti(c, w, h) { c.fillStyle = '#fff'; c.fillRect(1, 1, w - 2, h - 2); },
    cloud(c, w, h) {
      const R = rng(21);
      for (let i = 0; i < 30; i++) {
        const a = R() * TAU, rr = Math.sqrt(R());
        const x = w / 2 + Math.cos(a) * w * 0.3 * rr, y = h * 0.56 + Math.sin(a) * h * 0.22 * rr, s = 28 + R() * 36;
        const low = (y - h * 0.4) / (h * 0.5);
        const col = low > 0.5 ? '214,214,224' : '250,250,255';
        radial(c, x, y, s, [[0, `rgba(${col},.5)`], [.6, `rgba(${col},.22)`], [1, `rgba(${col},0)`]]);
      }
      dabs(c, R, w / 2, h * 0.5, w * 0.3, h * 0.22, 90, '#ffffff', 2, 7, 0.16);
    },
    meow(c, w, h) {
      c.font = `700 ${h * 0.62}px "Ma Shan Zheng", "KaiTi", "STKaiti", serif`;
      c.textAlign = 'center'; c.textBaseline = 'middle';
      c.fillStyle = '#ffe08a'; c.shadowColor = 'rgba(255,210,110,.9)'; c.shadowBlur = 8;
      c.fillText('喵～', w / 2, h / 2);
    },
  };

  /* ———— 小雪人（参考插画：红帽、红围巾、胡萝卜鼻子）———— */
  function ball(c, R, x, y, rx, ry) {
    c.save(); c.shadowColor = 'rgba(255,255,255,.35)'; c.shadowBlur = 10;
    const g = c.createRadialGradient(x + rx * 0.3, y - ry * 0.35, rx * 0.1, x, y, rx * 1.05);
    g.addColorStop(0, '#ffffff'); g.addColorStop(.55, '#f0f2f8'); g.addColorStop(.85, '#cbd2e1'); g.addColorStop(1, '#a7b0c4');
    c.fillStyle = g; c.beginPath(); c.ellipse(x, y, rx, ry, 0, 0, TAU); c.fill(); c.restore();
    c.save(); c.beginPath(); c.ellipse(x, y, rx, ry, 0, 0, TAU); c.clip();
    dabs(c, R, x + rx * 0.2, y - ry * 0.25, rx * 0.7, ry * 0.6, 60, '#ffffff', 3, 9, 0.22);
    dabs(c, R, x - rx * 0.35, y + ry * 0.4, rx * 0.6, ry * 0.45, 40, '#9aa6c0', 3, 8, 0.14);
    c.restore();
  }
  function fluffy(c, R, x, y, rx, ry, n) {
    for (let i = 0; i < n; i++) {
      const a = R() * TAU, rr = Math.sqrt(R());
      radial(c, x + Math.cos(a) * rx * rr, y + Math.sin(a) * ry * rr, 6 + R() * 7, [[0, 'rgba(255,255,255,.95)'], [.6, 'rgba(240,242,250,.7)'], [1, 'rgba(220,225,240,0)']]);
    }
  }
  function snowman(c, w, h, happy) {
    const R = rng(7);
    c.lineCap = 'round'; c.strokeStyle = '#4a3428'; c.lineWidth = 5;
    c.beginPath(); c.moveTo(62, 215); c.lineTo(14, 186); c.moveTo(30, 196); c.lineTo(22, 174); c.moveTo(22, 191); c.lineTo(4, 194);
    c.moveTo(194, 212); c.lineTo(242, 184); c.moveTo(228, 192); c.lineTo(238, 170); c.stroke();
    ball(c, R, 128, 262, 90, 84);
    ball(c, R, 128, 138, 62, 58);
    // 围巾
    const sg = c.createLinearGradient(0, 178, 0, 214); sg.addColorStop(0, '#de4149'); sg.addColorStop(1, '#8f1720');
    c.fillStyle = sg;
    c.beginPath(); c.moveTo(72, 180); c.quadraticCurveTo(128, 204, 186, 178); c.lineTo(188, 198); c.quadraticCurveTo(128, 226, 70, 200); c.closePath(); c.fill();
    c.beginPath(); c.moveTo(150, 198); c.quadraticCurveTo(164, 232, 156, 266); c.lineTo(181, 262); c.quadraticCurveTo(184, 228, 174, 192); c.closePath(); c.fill();
    c.strokeStyle = 'rgba(255,190,190,.35)'; c.lineWidth = 2;
    for (let i = 0; i < 5; i++) { c.beginPath(); c.moveTo(80 + i * 22, 188 + Math.sin(i) * 3); c.lineTo(86 + i * 22, 204 + Math.sin(i) * 3); c.stroke(); }
    c.strokeStyle = '#b8262f'; c.lineWidth = 3;
    for (let i = 0; i < 5; i++) { c.beginPath(); c.moveTo(158 + i * 5, 264); c.lineTo(157 + i * 5, 276); c.stroke(); }
    // 帽子
    const hg = c.createLinearGradient(60, 20, 180, 90); hg.addColorStop(0, '#e2464c'); hg.addColorStop(1, '#951a24');
    c.fillStyle = hg;
    c.beginPath(); c.moveTo(74, 90); c.quadraticCurveTo(76, 42, 58, 30); c.quadraticCurveTo(120, 16, 152, 40); c.quadraticCurveTo(180, 62, 184, 90); c.closePath(); c.fill();
    c.strokeStyle = 'rgba(90,10,20,.45)'; c.lineWidth = 3;
    c.beginPath(); c.moveTo(110, 40); c.quadraticCurveTo(122, 62, 118, 86); c.moveTo(150, 52); c.quadraticCurveTo(156, 70, 160, 86); c.stroke();
    fluffy(c, R, 129, 90, 60, 12, 40);
    fluffy(c, R, 58, 30, 12, 12, 14);
    // 脸
    c.fillStyle = 'rgba(255,140,150,.35)';
    c.beginPath(); c.arc(100, 158, 10, 0, TAU); c.arc(158, 158, 10, 0, TAU); c.fill();
    c.fillStyle = '#1d1a22'; c.strokeStyle = '#1d1a22'; c.lineWidth = 4;
    if (happy) {
      c.beginPath(); c.moveTo(103, 144); c.quadraticCurveTo(110, 134, 117, 144); c.moveTo(139, 144); c.quadraticCurveTo(146, 134, 153, 144); c.stroke();
      c.lineWidth = 3; c.beginPath(); c.moveTo(118, 168); c.quadraticCurveTo(128, 176, 138, 168); c.stroke();
    } else {
      c.beginPath(); c.ellipse(110, 140, 5.5, 7.5, 0, 0, TAU); c.ellipse(146, 140, 5.5, 7.5, 0, 0, TAU); c.fill();
      c.fillStyle = '#fff'; c.beginPath(); c.arc(112, 137, 1.8, 0, TAU); c.arc(148, 137, 1.8, 0, TAU); c.fill();
    }
    c.fillStyle = '#f08a2c';
    c.beginPath(); c.moveTo(126, 150); c.lineTo(154, 157); c.lineTo(126, 161); c.closePath(); c.fill();
  }

  /* ———— 两只围同一条围巾的小猫（参考视频：黑猫戴小金冠）———— */
  function cat(c, cx, dark, happy, tilt) {
    const body = dark ? '#16141a' : '#fbfbfd', line = dark ? 'rgba(255,255,255,.22)' : 'rgba(40,40,52,.55)';
    c.save(); c.lineCap = 'round'; c.lineJoin = 'round';
    // 尾巴
    c.strokeStyle = body; c.lineWidth = 13;
    c.beginPath();
    if (dark) { c.moveTo(cx - 36, 254); c.bezierCurveTo(cx - 92, 266, cx - 104, 222, cx - 80, 204); }
    else { c.moveTo(cx + 36, 254); c.bezierCurveTo(cx + 92, 266, cx + 104, 222, cx + 80, 204); }
    c.stroke();
    c.strokeStyle = line; c.lineWidth = 2;
    // 身体
    c.fillStyle = body;
    c.beginPath(); c.moveTo(cx - 48, 262); c.quadraticCurveTo(cx - 60, 168, cx, 158); c.quadraticCurveTo(cx + 60, 168, cx + 48, 262); c.quadraticCurveTo(cx, 276, cx - 48, 262); c.fill(); c.stroke();
    if (!dark) {
      const g = c.createLinearGradient(cx - 50, 0, cx + 50, 0); g.addColorStop(0, 'rgba(170,180,200,.4)'); g.addColorStop(.5, 'rgba(255,255,255,0)');
      c.fillStyle = g; c.fill(); c.fillStyle = body;
    }
    // 头
    c.translate(cx, 150); c.rotate(tilt); c.translate(-cx, -150);
    c.beginPath();
    c.moveTo(cx - 46, 106); c.lineTo(cx - 40, 58); c.lineTo(cx - 12, 82);
    c.lineTo(cx + 12, 82); c.lineTo(cx + 40, 58); c.lineTo(cx + 46, 106); c.closePath();
    c.fill(); c.stroke();
    c.beginPath(); c.ellipse(cx, 120, 52, 45, 0, 0, TAU); c.fill(); c.stroke();
    c.fillStyle = dark ? 'rgba(255,150,190,.35)' : '#ffc4d4';
    c.beginPath(); c.moveTo(cx - 38, 70); c.lineTo(cx - 34, 92); c.lineTo(cx - 20, 84); c.fill();
    c.beginPath(); c.moveTo(cx + 38, 70); c.lineTo(cx + 34, 92); c.lineTo(cx + 20, 84); c.fill();
    // 脸
    if (happy) {
      c.strokeStyle = dark ? '#fff' : '#1b1a20'; c.lineWidth = 3.5;
      c.beginPath(); c.moveTo(cx - 26, 122); c.quadraticCurveTo(cx - 18, 112, cx - 10, 122); c.moveTo(cx + 10, 122); c.quadraticCurveTo(cx + 18, 112, cx + 26, 122); c.stroke();
      c.fillStyle = 'rgba(255,130,170,.45)'; c.beginPath(); c.arc(cx - 30, 134, 7, 0, TAU); c.arc(cx + 30, 134, 7, 0, TAU); c.fill();
    } else if (dark) {
      c.fillStyle = '#fff'; c.beginPath(); c.ellipse(cx - 18, 118, 9, 10, 0, 0, TAU); c.ellipse(cx + 18, 118, 9, 10, 0, 0, TAU); c.fill();
      c.fillStyle = '#111'; c.beginPath(); c.ellipse(cx - 17, 119, 4, 6.5, 0, 0, TAU); c.ellipse(cx + 19, 119, 4, 6.5, 0, 0, TAU); c.fill();
    } else {
      c.fillStyle = '#1b1a20'; c.beginPath(); c.ellipse(cx - 18, 119, 5, 6.5, 0, 0, TAU); c.ellipse(cx + 18, 119, 5, 6.5, 0, 0, TAU); c.fill();
      c.fillStyle = '#fff'; c.beginPath(); c.arc(cx - 16, 116, 1.6, 0, TAU); c.arc(cx + 20, 116, 1.6, 0, TAU); c.fill();
    }
    c.fillStyle = '#ff9cb8'; c.beginPath(); c.moveTo(cx - 4, 132); c.lineTo(cx + 4, 132); c.lineTo(cx, 137); c.fill();
    c.strokeStyle = dark ? '#ff9fbf' : '#7c7c88'; c.lineWidth = 1.8;
    for (const s of [-1, 1]) for (let k = -1; k <= 1; k++) {
      c.beginPath(); c.moveTo(cx + s * 24, 134 + k * 4); c.lineTo(cx + s * 56, 128 + k * 9); c.stroke();
    }
    c.restore();
  }
  function cats(c, w, h, happy) {
    const A = 120, B = 262;
    cat(c, A, true, happy, 0);
    cat(c, B, false, happy, happy ? -0.17 : 0);
    // 共用的浅蓝围巾
    const g = c.createLinearGradient(0, 150, 0, 196); g.addColorStop(0, '#c4ecff'); g.addColorStop(.5, '#8ed3f4'); g.addColorStop(1, '#4f9fd0');
    c.fillStyle = g;
    c.beginPath(); c.moveTo(A - 46, 156); c.quadraticCurveTo((A + B) / 2, 186, B + 46, 152); c.lineTo(B + 44, 176); c.quadraticCurveTo((A + B) / 2, 210, A - 44, 180); c.closePath(); c.fill();
    c.beginPath(); c.moveTo(A - 10, 172); c.quadraticCurveTo(A - 16, 206, A - 8, 238); c.lineTo(A + 16, 236); c.quadraticCurveTo(A + 10, 204, A + 14, 176); c.closePath(); c.fill();
    c.strokeStyle = 'rgba(255,255,255,.55)'; c.lineWidth = 2;
    c.beginPath(); c.moveTo(A - 40, 162); c.quadraticCurveTo((A + B) / 2, 190, B + 40, 158); c.stroke();
    c.strokeStyle = '#4f9fd0'; c.lineWidth = 2.5;
    for (let i = 0; i < 5; i++) { c.beginPath(); c.moveTo(A - 6 + i * 5, 236); c.lineTo(A - 7 + i * 5, 246); c.stroke(); }
    // 小金冠
    c.save(); c.strokeStyle = '#ffd35a'; c.lineWidth = 4; c.lineJoin = 'round'; c.shadowColor = 'rgba(255,200,80,.9)'; c.shadowBlur = 10;
    c.beginPath(); c.moveTo(A - 24, 62); c.lineTo(A - 26, 38); c.lineTo(A - 12, 50); c.lineTo(A, 30); c.lineTo(A + 12, 50); c.lineTo(A + 26, 38); c.lineTo(A + 24, 62); c.closePath(); c.stroke();
    c.fillStyle = '#ffe28a'; for (const [x, y] of [[A - 26, 36], [A, 27], [A + 26, 36]]) { c.beginPath(); c.arc(x, y, 3.5, 0, TAU); c.fill(); }
    c.restore();
  }

  /* ———— 礼物 ———— */
  function giftBody(c, w, h) {
    const g = c.createLinearGradient(0, 20, 0, h); g.addColorStop(0, '#e0414a'); g.addColorStop(1, '#8e141d');
    c.fillStyle = g; c.fillRect(10, 20, 116, h - 26);
    c.fillStyle = '#7a1018'; c.beginPath(); c.moveTo(126, 20); c.lineTo(150, 10); c.lineTo(150, h - 14); c.lineTo(126, h - 6); c.fill();
    const R = rng(3); dabs(c, R, 68, 70, 54, 46, 40, '#ff8080', 2, 6, 0.12);
    c.fillStyle = '#f3c450'; c.fillRect(58, 20, 18, h - 26);
    c.fillStyle = '#d29b2a'; c.beginPath(); c.moveTo(134, 17); c.lineTo(142, 14); c.lineTo(142, h - 11); c.lineTo(134, h - 8); c.fill();
    c.fillStyle = 'rgba(255,255,255,.35)'; c.fillRect(60, 20, 4, h - 26);
  }
  function giftLid(c, w, h) {
    c.save(); c.lineJoin = 'round';
    c.fillStyle = '#f3c450'; c.strokeStyle = '#c48a1c'; c.lineWidth = 3;
    c.beginPath(); c.ellipse(64, 26, 24, 15, -0.5, 0, TAU); c.fill(); c.stroke();
    c.beginPath(); c.ellipse(104, 26, 24, 15, 0.5, 0, TAU); c.fill(); c.stroke();
    const g = c.createLinearGradient(0, 40, 0, 70); g.addColorStop(0, '#ef5a61'); g.addColorStop(1, '#a51a24');
    c.fillStyle = g; c.fillRect(4, 40, 148, 28);
    c.fillStyle = '#86121b'; c.beginPath(); c.moveTo(152, 40); c.lineTo(172, 32); c.lineTo(172, 58); c.lineTo(152, 68); c.fill();
    c.fillStyle = '#f3c450'; c.fillRect(70, 40, 18, 28);
    c.beginPath(); c.arc(84, 38, 9, 0, TAU); c.fill();
    c.restore();
  }
  function giftW(c, w, h) {
    const R = rng(9);
    c.lineCap = 'round'; c.lineJoin = 'round';
    c.fillStyle = 'rgba(160,215,255,.5)'; c.fillRect(16, 46, 96, 74);
    for (let k = 0; k < 2; k++) {
      c.strokeStyle = `rgba(255,255,255,${0.9 - k * 0.4})`; c.lineWidth = 3 - k;
      const j = () => (R() - 0.5) * 4;
      c.beginPath(); c.moveTo(14 + j(), 46 + j()); c.lineTo(114 + j(), 44 + j()); c.lineTo(112 + j(), 122 + j()); c.lineTo(16 + j(), 120 + j()); c.closePath(); c.stroke();
    }
    c.strokeStyle = '#1b2a44'; c.lineWidth = 4;
    c.beginPath(); c.moveTo(64, 46); c.lineTo(64, 120); c.moveTo(16, 82); c.lineTo(112, 82); c.stroke();
    c.strokeStyle = '#fff'; c.lineWidth = 3;
    c.beginPath(); c.ellipse(52, 34, 14, 9, -0.6, 0, TAU); c.moveTo(90, 34); c.ellipse(76, 34, 14, 9, 0.6, 0, TAU); c.stroke();
    c.fillStyle = '#f4a6c3'; c.beginPath(); c.arc(64, 42, 6, 0, TAU); c.fill();
  }

  /* ———— 打包图集 ———— */
  const ITEMS = [
    ['snowman', 256, 352, (c, w, h) => snowman(c, w, h, false)],
    ['snowmanJoy', 256, 352, (c, w, h) => snowman(c, w, h, true)],
    ['cats', 384, 288, (c, w, h) => cats(c, w, h, false)],
    ['catsJoy', 384, 288, (c, w, h) => cats(c, w, h, true)],
    ['cloud', 256, 192, D.cloud],
    ['giftBody', 160, 140, giftBody], ['giftLid', 176, 80, giftLid], ['giftW', 128, 128, giftW],
    ['glow', 128, 128, D.glow], ['bokeh', 128, 128, D.bokeh], ['spark4', 128, 128, D.spark4], ['star5', 128, 128, D.star5],
    ['burst', 128, 128, D.burst], ['rose', 128, 128, D.rose], ['bow', 128, 128, D.bow],
    ['baubleR', 96, 96, (c, w, h) => D.bauble(c, w, h, 'r')], ['baubleB', 96, 96, (c, w, h) => D.bauble(c, w, h, 'b')],
    ['goldstar', 96, 96, D.goldstar], ['flake', 96, 96, D.flake], ['meow', 160, 80, D.meow],
    ['pearl', 64, 64, D.pearl], ['note', 64, 64, D.note], ['heart', 64, 64, D.heart], ['dot', 32, 32, D.dot],
    ['streak', 16, 128, D.streak], ['confetti', 24, 12, D.confetti],
  ];
  function buildAtlas() {
    const AW = 2048, AH = 1024, PAD = 2;
    const cv = document.createElement('canvas'); cv.width = AW; cv.height = AH;
    const c = cv.getContext('2d');
    const map = {};
    const list = ITEMS.slice().sort((a, b) => b[2] - a[2]);
    let x = 0, y = 0, rowH = 0;
    for (const [name, w, h, fn] of list) {
      if (x + w + PAD > AW) { x = 0; y += rowH + PAD; rowH = 0; }
      c.save(); c.translate(x, y); c.beginPath(); c.rect(0, 0, w, h); c.clip();
      fn(c, w, h);
      c.restore();
      map[name] = { u0: (x + 0.5) / AW, v0: (y + 0.5) / AH, u1: (x + w - 0.5) / AW, v1: (y + h - 0.5) / AH, ar: w / h };
      x += w + PAD; rowH = Math.max(rowH, h);
    }
    return { canvas: cv, map };
  }

  /* ———— 雾面上的字：逐字“手写”显现 ———— */
  const LW = 1024, LH = 640;
  const lcv = document.createElement('canvas'); lcv.width = LW; lcv.height = LH;
  const lc = lcv.getContext('2d');
  let glyphs = [], total = 0;
  const FONT_EN = '"Dancing Script", "Segoe Script", "Brush Script MT", "Snell Roundhand", cursive';
  const FONT_CN = '"Ma Shan Zheng", "KaiTi", "STKaiti", "Kaiti SC", "BiauKai", serif';
  /* 换行：放得下就一行；放不下时每行尽量等长，靠近断点有标点就断在标点后 */
  function wrap(text, font, maxW) {
    lc.font = font;
    const out = [];
    let rest = Array.from(text);
    while (rest.length) {
      const s = rest.join(''), total = lc.measureText(s).width;
      if (total <= maxW) { out.push(s); break; }
      const target = total / Math.ceil(total / maxW);
      let best = 0, bestScore = Infinity;
      for (let i = 0; i < rest.length - 1; i++) {
        const w = lc.measureText(rest.slice(0, i + 1).join('')).width;
        if (w > maxW) break;
        const score = Math.abs(w - target) - (/[，。！？、,.!?~～]/.test(rest[i]) ? target * 0.35 : 0);
        if (score < bestScore) { bestScore = score; best = i; }
      }
      out.push(rest.slice(0, best + 1).join(''));
      rest = rest.slice(best + 1);
    }
    return out;
  }
  function setLetter({ to, msg, from }) {
    const rows = [];
    rows.push({ text: 'Merry Christmas', font: `600 118px ${FONT_EN}`, size: 118, gap: 24 });
    rows.push({ text: `To: ${to} ♡`, font: `600 74px ${FONT_EN.replace('cursive', FONT_CN)}`, size: 74, gap: 26 });
    if (msg) wrap(msg, `56px ${FONT_CN}`, 760).slice(0, 3).forEach((t) => rows.push({ text: t, font: `56px ${FONT_CN}`, size: 56, gap: 16 }));
    if (from) rows.push({ text: `—— ${from}`, font: `50px ${FONT_CN}`, size: 50, gap: 0, right: true });
    const hTot = rows.reduce((s, r) => s + r.size + r.gap, 0);
    let y = (LH - hTot) / 2;
    glyphs = []; total = 0;
    for (const r of rows) {
      y += r.size;
      lc.font = r.font;
      const chars = Array.from(r.text);
      const width = lc.measureText(r.text).width;
      let x = r.right ? 770 - width : (LW - width) / 2;
      for (const ch of chars) {
        const w = lc.measureText(ch).width;
        glyphs.push({ ch, x, y, w, font: r.font, size: r.size });
        x += w; total += w;
      }
      total += 60; // 换行停顿
      glyphs.push({ pause: 60 });
      y += r.gap;
    }
  }
  function drawLetter(p) {
    lc.clearRect(0, 0, LW, LH);
    lc.fillStyle = '#fff'; lc.shadowColor = '#fff'; lc.shadowBlur = 3; lc.textBaseline = 'alphabetic';
    let left = p * total, tip = null;
    for (const g of glyphs) {
      if (g.pause) { left -= g.pause; if (left <= 0) break; continue; }
      lc.font = g.font;
      if (left >= g.w) { lc.fillText(g.ch, g.x, g.y); left -= g.w; tip = { u: (g.x + g.w) / LW, v: (g.y - g.size * 0.35) / LH }; continue; }
      if (left > 0) {
        lc.save(); lc.beginPath(); lc.rect(g.x - 30, g.y - g.size * 1.3, left + 30, g.size * 1.8); lc.clip();
        lc.fillText(g.ch, g.x, g.y); lc.restore();
        tip = { u: (g.x + left) / LW, v: (g.y - g.size * 0.35) / LH };
      }
      left = 0; break;
    }
    return tip;
  }
  function fontsReady(text) {
    if (!document.fonts || !document.fonts.load) return Promise.resolve();
    const all = Promise.all([
      document.fonts.load(`600 80px "Dancing Script"`, 'Merry Christmas To'),
      document.fonts.load(`56px "Ma Shan Zheng"`, text + '喵～'),
    ]).catch(() => {});
    return Promise.race([all, new Promise((r) => setTimeout(r, 2500))]);
  }

  return { buildAtlas, setLetter, drawLetter, letterCanvas: lcv, fontsReady };
})();
