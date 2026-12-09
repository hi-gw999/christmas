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

  /* ———— 冰湖与小镇：灯笼、星光邮局、小屋、邮筒、雪兔、冰下的鱼、信封、邮戳、月亮 ———— */
  let persona = { to: '你', from: '' };
  // 手写（信封、明信片、雾上的字）/ 宋体（招牌、邮戳）/ 英文花体
  const FONT_HAND = '"Long Cang", "KaiTi", "STKaiti", "Kaiti SC", "BiauKai", serif';
  const FONT_SERIF = '"Noto Serif SC", "Songti SC", "STSong", "SimSun", serif';
  const FONT_SCRIPT = '"Great Vibes", "Dancing Script", "Segoe Script", "Snell Roundhand", cursive';
  function snowCap(c, R, pts, thick) { // 沿一条折线堆一层软雪
    c.save(); c.fillStyle = '#eef2fb'; c.shadowColor = 'rgba(255,255,255,.35)'; c.shadowBlur = 6;
    c.beginPath(); c.moveTo(pts[0][0], pts[0][1]);
    for (let i = 1; i < pts.length; i++) c.lineTo(pts[i][0], pts[i][1]);
    for (let i = pts.length - 1; i >= 0; i--) c.lineTo(pts[i][0] + (R() - 0.5) * 3, pts[i][1] + thick * (0.7 + 0.5 * R()));
    c.closePath(); c.fill(); c.restore();
    dabs(c, R, (pts[0][0] + pts[pts.length - 1][0]) / 2, (pts[0][1] + pts[pts.length - 1][1]) / 2 + thick * 0.4, Math.abs(pts[pts.length - 1][0] - pts[0][0]) / 2 + 4, thick * 0.6 + 2, 26, '#ffffff', 1.5, 4, 0.35);
  }
  function lantern(c, w, h, lit) {
    const R = rng(31), cx = w / 2;
    // 雪堆底座
    radial(c, cx, h - 8, 34, [[0, 'rgba(230,236,250,.95)'], [.7, 'rgba(200,210,232,.7)'], [1, 'rgba(200,210,232,0)']]);
    // 木柱
    const pg = c.createLinearGradient(cx - 7, 0, cx + 7, 0); pg.addColorStop(0, '#3a2a24'); pg.addColorStop(.5, '#5d4436'); pg.addColorStop(1, '#2a1d19');
    c.fillStyle = pg; c.fillRect(cx - 6, 112, 12, h - 120);
    c.fillStyle = '#2a1d19'; c.fillRect(cx - 12, 106, 24, 8);
    // 灯罩：顶盖 + 玻璃 + 底座
    c.fillStyle = '#2b2226';
    c.beginPath(); c.moveTo(cx - 30, 46); c.lineTo(cx, 22); c.lineTo(cx + 30, 46); c.closePath(); c.fill();
    c.fillRect(cx - 24, 46, 48, 6); c.fillRect(cx - 20, 98, 40, 8);
    if (lit) {
      const g = c.createRadialGradient(cx, 76, 2, cx, 76, 34); g.addColorStop(0, '#fff6d2'); g.addColorStop(.35, '#ffd27a'); g.addColorStop(.8, '#f08a2e'); g.addColorStop(1, '#a8471c');
      c.fillStyle = g; c.fillRect(cx - 19, 52, 38, 46);
      c.save(); c.shadowColor = 'rgba(255,200,110,1)'; c.shadowBlur = 18; c.fillStyle = '#fffbe8';
      c.beginPath(); c.moveTo(cx, 60); c.quadraticCurveTo(cx + 8, 76, cx, 84); c.quadraticCurveTo(cx - 8, 76, cx, 60); c.fill(); c.restore();
    } else {
      const g = c.createLinearGradient(cx - 19, 52, cx + 19, 98); g.addColorStop(0, '#2d3a52'); g.addColorStop(1, '#141b2a');
      c.fillStyle = g; c.fillRect(cx - 19, 52, 38, 46);
      c.fillStyle = 'rgba(190,215,255,.25)'; c.fillRect(cx - 14, 56, 5, 36);
      c.fillStyle = '#e8e2d6'; c.fillRect(cx - 4, 80, 8, 16);
    }
    c.strokeStyle = '#1d171a'; c.lineWidth = 3; c.strokeRect(cx - 19, 52, 38, 46);
    c.beginPath(); c.moveTo(cx, 52); c.lineTo(cx, 98); c.stroke();
    snowCap(c, R, [[cx - 30, 44], [cx - 12, 28], [cx, 22], [cx + 12, 28], [cx + 30, 44]], 7);
  }
  function windowPane(c, x, y, w, h, lit, arch) {
    c.save();
    c.beginPath();
    if (arch) { c.moveTo(x, y + h); c.lineTo(x, y + w / 2); c.arc(x + w / 2, y + w / 2, w / 2, Math.PI, 0); c.lineTo(x + w, y + h); c.closePath(); }
    else c.rect(x, y, w, h);
    if (lit) {
      const g = c.createRadialGradient(x + w / 2, y + h * 0.55, 2, x + w / 2, y + h / 2, Math.max(w, h) * 0.75);
      g.addColorStop(0, '#fff4c8'); g.addColorStop(.5, '#ffc964'); g.addColorStop(1, '#e0802e');
      c.fillStyle = g; c.shadowColor = 'rgba(255,190,90,.95)'; c.shadowBlur = 16;
    } else {
      const g = c.createLinearGradient(x, y, x + w, y + h); g.addColorStop(0, '#2a3650'); g.addColorStop(1, '#121827');
      c.fillStyle = g;
    }
    c.fill(); c.shadowBlur = 0;
    c.strokeStyle = lit ? '#6b3a22' : '#1b1418'; c.lineWidth = 3; c.stroke();
    c.beginPath(); c.moveTo(x + w / 2, y + (arch ? 4 : 0)); c.lineTo(x + w / 2, y + h); c.moveTo(x, y + h * 0.55); c.lineTo(x + w, y + h * 0.55); c.stroke();
    if (!lit) { c.fillStyle = 'rgba(180,205,255,.18)'; c.fillRect(x + 4, y + 4, 4, h - 8); }
    c.fillStyle = '#eef2fb'; c.fillRect(x - 4, y + h, w + 8, 5);
    c.restore();
  }
  function postOffice(c, w, h, lit) {
    const R = rng(41);
    // 墙
    const wg = c.createLinearGradient(0, 130, 0, h); wg.addColorStop(0, lit ? '#a2493d' : '#6d2f2c'); wg.addColorStop(1, lit ? '#6e2a26' : '#3f1b1c');
    c.fillStyle = wg; c.fillRect(30, 128, 228, h - 132);
    dabs(c, R, 144, 220, 110, 84, 70, lit ? '#d97a62' : '#8a4a44', 2, 6, 0.16);
    c.strokeStyle = 'rgba(30,10,10,.25)'; c.lineWidth = 1.5;
    for (let y = 140; y < h - 6; y += 14) { c.beginPath(); c.moveTo(30, y); c.lineTo(258, y); c.stroke(); }
    // 烟囱
    c.fillStyle = lit ? '#7a3a30' : '#4e2522'; c.fillRect(200, 58, 24, 52);
    c.fillStyle = '#2b1c1c'; c.fillRect(196, 54, 32, 8);
    // 屋顶
    c.fillStyle = '#2c2233';
    c.beginPath(); c.moveTo(12, 138); c.lineTo(144, 38); c.lineTo(276, 138); c.closePath(); c.fill();
    snowCap(c, R, [[8, 140], [76, 88], [144, 36], [212, 88], [280, 140]], 14);
    snowCap(c, R, [[194, 54], [230, 54]], 8);
    // 山墙圆窗（一枚小信封）
    windowPane(c, 128, 84, 32, 32, lit, true);
    // 招牌
    c.save(); c.fillStyle = '#f4e6c6'; c.shadowColor = lit ? 'rgba(255,210,140,.8)' : 'rgba(0,0,0,0)'; c.shadowBlur = lit ? 12 : 0;
    c.beginPath(); c.roundRect ? c.roundRect(82, 146, 124, 34, 8) : c.rect(82, 146, 124, 34); c.fill(); c.restore();
    c.strokeStyle = '#8a5a2a'; c.lineWidth = 2.5; c.beginPath(); c.roundRect ? c.roundRect(82, 146, 124, 34, 8) : c.rect(82, 146, 124, 34); c.stroke();
    c.font = `500 24px ${FONT_SERIF}`; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillStyle = '#8c2430';
    if ('letterSpacing' in c) c.letterSpacing = '4px';
    c.fillText('星光邮局', 146, 164);
    if ('letterSpacing' in c) c.letterSpacing = '0px';
    // 窗
    windowPane(c, 52, 206, 48, 56, lit, false);
    windowPane(c, 188, 206, 48, 56, lit, false);
    // 门
    c.save();
    c.beginPath(); c.moveTo(120, h - 4); c.lineTo(120, 236); c.arc(144, 236, 24, Math.PI, 0); c.lineTo(168, h - 4); c.closePath();
    if (lit) { const g = c.createLinearGradient(0, 212, 0, h); g.addColorStop(0, '#ffd88a'); g.addColorStop(1, '#d97c32'); c.fillStyle = g; c.shadowColor = 'rgba(255,190,90,.9)'; c.shadowBlur = 18; }
    else c.fillStyle = '#2a1c18';
    c.fill(); c.shadowBlur = 0; c.strokeStyle = '#1d1210'; c.lineWidth = 3; c.stroke();
    if (!lit) { c.strokeStyle = 'rgba(255,255,255,.08)'; c.beginPath(); c.moveTo(144, 214); c.lineTo(144, h - 6); c.stroke(); }
    c.restore();
    // 门上的小花环
    c.save(); c.strokeStyle = '#2f5a3c'; c.lineWidth = 6; c.beginPath(); c.arc(144, 236, 9, 0, TAU); c.stroke();
    c.fillStyle = '#d33a44'; c.beginPath(); c.arc(144, 246, 3.5, 0, TAU); c.fill(); c.restore();
    // 门边小灯
    radial(c, 108, 224, lit ? 16 : 6, lit ? [[0, 'rgba(255,240,200,1)'], [.4, 'rgba(255,200,110,.7)'], [1, 'rgba(255,180,90,0)']] : [[0, 'rgba(120,120,140,.8)'], [1, 'rgba(120,120,140,0)']]);
    // 墙脚雪
    snowCap(c, R, [[24, h - 12], [90, h - 16], [200, h - 14], [264, h - 12]], 10);
  }
  function house(c, w, h, kind, lit) {
    const R = rng(kind === 'A' ? 51 : 57);
    const wall = kind === 'A' ? (lit ? ['#4f5f86', '#2e3858'] : ['#2f3a58', '#1b2236']) : (lit ? ['#4f7262', '#2c4638'] : ['#2b4237', '#18261f']);
    const x0 = kind === 'A' ? 44 : 22, x1 = w - x0, roofY = kind === 'A' ? 98 : 116, peak = kind === 'A' ? 24 : 52;
    const wg = c.createLinearGradient(0, roofY, 0, h); wg.addColorStop(0, wall[0]); wg.addColorStop(1, wall[1]);
    c.fillStyle = wg; c.fillRect(x0, roofY, x1 - x0, h - roofY - 4);
    dabs(c, R, w / 2, (roofY + h) / 2, (x1 - x0) / 2, (h - roofY) / 2, 40, lit ? '#8fa7d8' : '#43506e', 2, 5, 0.12);
    c.fillStyle = '#231c27';
    c.beginPath(); c.moveTo(x0 - 14, roofY + 6); c.lineTo(w / 2, peak); c.lineTo(x1 + 14, roofY + 6); c.closePath(); c.fill();
    snowCap(c, R, [[x0 - 18, roofY + 8], [w / 2, peak - 2], [x1 + 18, roofY + 8]], 12);
    if (kind === 'A') {
      windowPane(c, w / 2 - 16, roofY + 22, 32, 36, lit, true);
      c.fillStyle = lit ? '#e4a457' : '#24170f'; c.fillRect(w / 2 - 14, h - 52, 28, 48);
    } else {
      windowPane(c, x0 + 18, roofY + 26, 38, 38, lit, false);
      windowPane(c, x1 - 56, roofY + 26, 38, 38, lit, false);
      c.fillStyle = lit ? '#e4a457' : '#24170f'; c.fillRect(w / 2 - 13, h - 50, 26, 46);
    }
    snowCap(c, R, [[x0 - 6, h - 10], [w / 2, h - 13], [x1 + 6, h - 10]], 8);
  }
  function mailbox(c, w, h) {
    const cx = w / 2, R = rng(61);
    const g = c.createLinearGradient(cx - 26, 0, cx + 26, 0); g.addColorStop(0, '#7e1219'); g.addColorStop(.45, '#d1323b'); g.addColorStop(1, '#6d0f15');
    c.fillStyle = '#1f1a1d'; c.fillRect(cx - 28, h - 16, 56, 12);
    c.fillStyle = g; c.fillRect(cx - 24, 30, 48, h - 46);
    c.beginPath(); c.ellipse(cx, 32, 26, 16, 0, Math.PI, 0); c.fill();
    c.fillStyle = '#e8c15e'; c.fillRect(cx - 25, 56, 50, 5);
    c.fillStyle = '#1b0f12'; c.fillRect(cx - 14, 68, 28, 6);
    c.font = `500 24px ${FONT_SERIF}`; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillStyle = '#f3d27a';
    c.fillText('邮', cx, 98);
    snowCap(c, R, [[cx - 27, 30], [cx, 14], [cx + 27, 30]], 7);
  }
  function hare(c, w, h) {
    c.save();
    radial(c, 62, 96, 40, [[0, 'rgba(150,170,210,.35)'], [1, 'rgba(150,170,210,0)']]);
    const body = (x, y, rx, ry) => { const g = c.createRadialGradient(x - rx * 0.3, y - ry * 0.4, 2, x, y, rx * 1.1); g.addColorStop(0, '#ffffff'); g.addColorStop(.7, '#e6eaf5'); g.addColorStop(1, '#b9c2d8'); c.fillStyle = g; c.beginPath(); c.ellipse(x, y, rx, ry, 0, 0, TAU); c.fill(); };
    body(58, 80, 34, 24);
    c.fillStyle = '#f2f4fa'; c.beginPath(); c.arc(28, 86, 9, 0, TAU); c.fill();
    for (const [x, r] of [[78, -0.25], [90, 0.15]]) { // 耳朵
      c.save(); c.translate(x, 46); c.rotate(r);
      c.fillStyle = '#eef1f8'; c.beginPath(); c.ellipse(0, -18, 7, 22, 0, 0, TAU); c.fill();
      c.fillStyle = '#f5b9c8'; c.beginPath(); c.ellipse(0, -16, 3.2, 15, 0, 0, TAU); c.fill(); c.restore();
    }
    body(86, 58, 18, 16);
    c.fillStyle = '#1a1a24'; c.beginPath(); c.arc(92, 55, 2.6, 0, TAU); c.fill();
    c.fillStyle = '#f39ab0'; c.beginPath(); c.arc(103, 61, 2.2, 0, TAU); c.fill();
    c.restore();
  }
  function fish(c, w, h) {
    c.save(); c.translate(w * 0.42, h / 2);
    radial(c, 0, 0, w * 0.4, [[0, 'rgba(255,220,190,.55)'], [1, 'rgba(255,200,170,0)']]);
    c.fillStyle = 'rgba(255,236,220,.95)'; c.shadowColor = 'rgba(255,190,150,1)'; c.shadowBlur = 10;
    c.beginPath(); c.moveTo(w * 0.36, 0); c.quadraticCurveTo(w * 0.12, -h * 0.3, -w * 0.18, -h * 0.06); c.lineTo(-w * 0.34, -h * 0.28); c.quadraticCurveTo(-w * 0.28, 0, -w * 0.34, h * 0.28); c.lineTo(-w * 0.18, h * 0.06); c.quadraticCurveTo(w * 0.12, h * 0.3, w * 0.36, 0); c.fill();
    c.fillStyle = 'rgba(255,150,120,.7)'; c.beginPath(); c.ellipse(w * 0.06, -h * 0.04, w * 0.07, h * 0.08, 0, 0, TAU); c.fill();
    c.restore();
  }
  function envelope(c, w, h) {
    const R = rng(71);
    c.save();
    c.shadowColor = 'rgba(0,0,0,.35)'; c.shadowBlur = 10; c.shadowOffsetY = 4;
    c.fillStyle = '#f7eedb'; c.beginPath(); c.roundRect ? c.roundRect(8, 8, w - 16, h - 18, 10) : c.rect(8, 8, w - 16, h - 18); c.fill();
    c.restore();
    dabs(c, R, w / 2, h / 2, w / 2 - 20, h / 2 - 20, 60, '#e8d8ba', 2, 6, 0.25);
    c.strokeStyle = 'rgba(160,120,80,.45)'; c.lineWidth = 2.5;
    c.beginPath(); c.moveTo(14, 14); c.lineTo(w / 2, h * 0.56); c.lineTo(w - 14, 14); c.stroke();
    c.beginPath(); c.moveTo(14, h - 14); c.lineTo(w * 0.4, h * 0.6); c.moveTo(w - 14, h - 14); c.lineTo(w * 0.6, h * 0.6); c.stroke();
    // 邮票：一颗小水晶球
    c.save(); c.translate(w - 64, 18);
    c.fillStyle = '#fffaf0'; c.fillRect(0, 0, 46, 54);
    c.fillStyle = '#fffaf0'; for (let i = 0; i <= 6; i++) { c.beginPath(); c.arc(i * 7.6, 0, 2.6, 0, TAU); c.arc(i * 7.6, 54, 2.6, 0, TAU); c.fill(); }
    c.fillStyle = '#3b2a4a'; c.fillRect(4, 4, 38, 46);
    radial(c, 23, 22, 14, [[0, 'rgba(255,214,230,.9)'], [1, 'rgba(255,190,215,.15)']]);
    c.fillStyle = '#f39abc'; c.beginPath(); c.moveTo(23, 12); c.lineTo(31, 30); c.lineTo(15, 30); c.closePath(); c.fill();
    c.fillStyle = '#c42d3a'; c.fillRect(13, 36, 20, 8);
    c.restore();
    // 火漆
    c.save(); c.translate(w / 2, h * 0.56);
    radial(c, 0, 0, 20, [[0, '#e0505a'], [.75, '#a51e2a'], [1, 'rgba(120,10,20,.6)']]);
    c.fillStyle = 'rgba(255,200,200,.5)';
    c.beginPath(); c.moveTo(0, 7); c.bezierCurveTo(-11, -1, -6, -10, 0, -4); c.bezierCurveTo(6, -10, 11, -1, 0, 7); c.fill();
    c.restore();
    // 收信人
    const to = persona.to || '你';
    let fs = 36; c.font = `${fs}px ${FONT_HAND}`;
    while (fs > 18 && c.measureText(`致 ${to}`).width > w * 0.5) { fs -= 2; c.font = `${fs}px ${FONT_HAND}`; }
    c.textAlign = 'left'; c.textBaseline = 'alphabetic'; c.fillStyle = '#6a2a2e';
    c.fillText(`致 ${to}`, 22, h - 22);
  }
  function postmark(c, w) {
    const r = w / 2, R = rng(81);
    c.save(); c.translate(r, r); c.rotate(-0.18);
    c.strokeStyle = 'rgba(196,40,56,.9)'; c.fillStyle = 'rgba(196,40,56,.9)';
    c.lineWidth = 4; c.beginPath(); c.arc(0, 0, r * 0.86, 0, TAU); c.stroke();
    c.lineWidth = 2; c.beginPath(); c.arc(0, 0, r * 0.7, 0, TAU); c.stroke();
    c.textAlign = 'center'; c.textBaseline = 'middle';
    c.font = `500 15px ${FONT_SERIF}`; c.fillText('星光邮局', 0, -r * 0.34);
    const d = new Date();
    c.font = `500 22px ${FONT_SERIF}`; c.fillText(`${d.getMonth() + 1}·${String(d.getDate()).padStart(2, '0')}`, 0, r * 0.06);
    c.font = `500 13px ${FONT_SERIF}`; c.fillText('玻璃球', 0, r * 0.42);
    c.restore();
    c.save(); c.globalCompositeOperation = 'destination-out';
    for (let i = 0; i < 90; i++) { c.globalAlpha = 0.25 + R() * 0.5; c.beginPath(); c.arc(R() * w, R() * w, 0.8 + R() * 2.2, 0, TAU); c.fill(); }
    c.restore();
  }
  /* 心形气球：写着收信人的名字，底下一根细细的线、一个小蝴蝶结（锚点在线的底端） */
  function balloon(c, w, h) {
    const cx = w / 2, cy = 82, R = rng(91);
    // 线
    c.save(); c.strokeStyle = 'rgba(244,214,224,.85)'; c.lineWidth = 2.2; c.lineCap = 'round';
    c.beginPath(); c.moveTo(cx, 160); c.bezierCurveTo(cx + 16, 200, cx - 18, 250, cx + 4, h - 4); c.stroke(); c.restore();
    // 心
    const heart = () => {
      c.beginPath(); c.moveTo(cx, 152);
      c.bezierCurveTo(cx - 92, 96, cx - 70, 8, cx, 46);
      c.bezierCurveTo(cx + 70, 8, cx + 92, 96, cx, 152); c.closePath();
    };
    c.save(); c.shadowColor = 'rgba(255,120,160,.55)'; c.shadowBlur = 16;
    const g = c.createRadialGradient(cx - 26, cy - 24, 6, cx, cy + 10, 96);
    g.addColorStop(0, '#ffd4df'); g.addColorStop(.35, '#ff8fab'); g.addColorStop(.8, '#e8456e'); g.addColorStop(1, '#b8284f');
    heart(); c.fillStyle = g; c.fill(); c.restore();
    c.save(); heart(); c.clip();
    dabs(c, R, cx, cy + 10, 60, 50, 50, '#ffffff', 2, 6, 0.07);
    c.fillStyle = 'rgba(255,255,255,.55)'; c.beginPath(); c.ellipse(cx - 34, cy - 20, 12, 22, -0.7, 0, TAU); c.fill();
    c.fillStyle = 'rgba(255,255,255,.85)'; c.beginPath(); c.ellipse(cx - 30, cy - 34, 4, 7, -0.7, 0, TAU); c.fill();
    c.restore();
    // 打结处和小蝴蝶结
    c.fillStyle = '#d63a62'; c.beginPath(); c.moveTo(cx - 6, 160); c.lineTo(cx + 6, 160); c.lineTo(cx, 151); c.fill();
    c.save(); c.translate(cx, 166); c.fillStyle = '#8fc6ee'; c.strokeStyle = '#5f9fcf'; c.lineWidth = 1.5;
    for (const s2 of [-1, 1]) { c.beginPath(); c.moveTo(0, 0); c.quadraticCurveTo(s2 * 16, -10, s2 * 14, 4); c.quadraticCurveTo(s2 * 8, 8, 0, 0); c.fill(); c.stroke(); }
    c.beginPath(); c.arc(0, 1, 3, 0, TAU); c.fill(); c.restore();
    // 名字
    const to = persona.to && persona.to !== '你' ? `To ${persona.to}` : 'For You';
    let fs = 34; c.font = `${fs}px ${FONT_HAND}`;
    while (fs > 16 && c.measureText(to).width > 104) { fs -= 2; c.font = `${fs}px ${FONT_HAND}`; }
    c.save(); c.translate(cx + 2, cy + 6); c.rotate(-0.08);
    c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillStyle = 'rgba(255,250,252,.96)';
    c.shadowColor = 'rgba(150,20,60,.45)'; c.shadowBlur = 4; c.fillText(to, 0, 0); c.restore();
  }
  function moon(c, w) {
    const r = w / 2;
    radial(c, r, r, r, [[0, 'rgba(255,244,214,.5)'], [.45, 'rgba(255,236,200,.16)'], [1, 'rgba(255,236,200,0)']]);
    c.save(); c.fillStyle = '#fff3d6'; c.shadowColor = 'rgba(255,240,200,.9)'; c.shadowBlur = 14;
    c.beginPath(); c.arc(r, r, r * 0.36, 0, TAU); c.fill(); c.restore();
    c.save(); c.globalCompositeOperation = 'destination-out';
    c.beginPath(); c.arc(r + r * 0.17, r - r * 0.1, r * 0.33, 0, TAU); c.fill(); c.restore();
  }
  function ring(c, w) {
    c.save(); c.strokeStyle = 'rgba(255,255,255,.9)'; c.lineWidth = 3; c.shadowColor = '#fff'; c.shadowBlur = 6;
    c.beginPath(); c.arc(w / 2, w / 2, w * 0.42, 0, TAU); c.stroke(); c.restore();
  }
  function refl(c, w, h) {
    const g = c.createLinearGradient(0, 0, 0, h); g.addColorStop(0, 'rgba(255,255,255,.85)'); g.addColorStop(.35, 'rgba(255,255,255,.35)'); g.addColorStop(1, 'rgba(255,255,255,0)');
    c.fillStyle = g; c.beginPath(); c.ellipse(w / 2, h * 0.45, w * 0.42, h * 0.48, 0, 0, TAU); c.fill();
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
    ['lanternOff', 96, 224, (c, w, h) => lantern(c, w, h, false)], ['lanternOn', 96, 224, (c, w, h) => lantern(c, w, h, true)],
    ['postOffice', 288, 320, (c, w, h) => postOffice(c, w, h, false)], ['postOfficeLit', 288, 320, (c, w, h) => postOffice(c, w, h, true)],
    ['houseA', 192, 224, (c, w, h) => house(c, w, h, 'A', false)], ['houseALit', 192, 224, (c, w, h) => house(c, w, h, 'A', true)],
    ['houseB', 192, 224, (c, w, h) => house(c, w, h, 'B', false)], ['houseBLit', 192, 224, (c, w, h) => house(c, w, h, 'B', true)],
    ['mailbox', 80, 144, mailbox], ['hare', 128, 112, hare], ['fish', 128, 64, fish],
    ['envelope', 256, 176, envelope], ['postmark', 128, 128, postmark], ['moon', 128, 128, moon],
    ['balloon', 160, 320, balloon],
    ['ring', 128, 128, ring], ['refl', 32, 128, refl], ['solid', 16, 16, (c, w, h) => { c.fillStyle = '#fff'; c.fillRect(0, 0, w, h); }],
  ];
  function buildAtlas() {
    const AW = 2048, PAD = 2;
    const list = ITEMS.slice().sort((a, b) => b[2] - a[2]);
    // 先排版算出需要的高度，再画（新增贴图不会溢出画布）
    const place = [];
    let x = 0, y = 0, rowH = 0;
    for (const it of list) {
      const [, w, h] = it;
      if (x + w + PAD > AW) { x = 0; y += rowH + PAD; rowH = 0; }
      place.push([it, x, y]);
      x += w + PAD; rowH = Math.max(rowH, h);
    }
    const AH = Math.ceil((y + rowH + PAD) / 4) * 4;
    const cv = document.createElement('canvas'); cv.width = AW; cv.height = AH;
    const c = cv.getContext('2d');
    const map = {};
    for (const [[name, w, h, fn], px, py] of place) {
      c.save(); c.translate(px, py); c.beginPath(); c.rect(0, 0, w, h); c.clip();
      fn(c, w, h);
      c.restore();
      map[name] = { u0: (px + 0.5) / AW, v0: (py + 0.5) / AH, u1: (px + w - 0.5) / AW, v1: (py + h - 0.5) / AH, ar: w / h };
    }
    return { canvas: cv, map };
  }
  function setPersona(p) { persona = Object.assign({}, persona, p); }

  /* ———— 雾面上的字：逐字“手写”显现 ———— */
  const LW = 1024, LH = 640;
  const lcv = document.createElement('canvas'); lcv.width = LW; lcv.height = LH;
  const lc = lcv.getContext('2d');
  let glyphs = [], total = 0;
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
  /* 雾上的一张便笺：花体 Merry Christmas，下面是称呼、正文和署名；字都加粗一圈，像指尖划出来的 */
  function setLetter({ to, msg, from }) {
    const named = to && to !== '你';
    const fMsg = `74px ${FONT_HAND}`;
    const lines = msg ? wrap(msg, fMsg, 780).slice(0, 3) : [];
    lc.font = fMsg;
    const blockW = Math.max(320, ...lines.map((t) => lc.measureText(t).width));
    const x0 = (LW - blockW) / 2, x1 = Math.min(LW - 90, x0 + blockW);
    const rows = [{ text: 'Merry Christmas', font: `150px ${FONT_SCRIPT}`, size: 124, gap: 28, lw: 4.4 }];
    if (named) rows.push({ text: `${to}：`, font: `72px ${FONT_HAND}`, size: 72, gap: 14, lw: 4.2, at: x0 });
    lines.forEach((t) => rows.push({ text: t, font: fMsg, size: 74, gap: 12, lw: 4.2 }));
    if (from) rows.push({ text: `—— ${from}`, font: `62px ${FONT_HAND}`, size: 62, gap: 0, lw: 3.8, right: x1 });
    const hTot = rows.reduce((s, r) => s + r.size + r.gap, 0) + (from ? 12 : 0);
    let y = (LH - hTot) / 2;
    glyphs = []; total = 0;
    for (const r of rows) {
      if (r.right) y += 12;
      y += r.size;
      lc.font = r.font;
      const width = lc.measureText(r.text).width;
      let x = r.right ? r.right - width : r.at != null ? r.at : (LW - width) / 2;
      for (const ch of Array.from(r.text)) {
        const w = lc.measureText(ch).width;
        glyphs.push({ ch, x, y, w, font: r.font, size: r.size, lw: r.lw });
        x += w; total += w;
      }
      total += 60; // 换行停顿
      glyphs.push({ pause: 60 });
      y += r.gap;
    }
  }
  function drawLetter(p) {
    lc.clearRect(0, 0, LW, LH);
    lc.fillStyle = '#fff'; lc.strokeStyle = '#fff'; lc.shadowColor = '#fff'; lc.shadowBlur = 3;
    lc.textBaseline = 'alphabetic'; lc.lineJoin = 'round'; lc.lineCap = 'round';
    const ink = (g) => { lc.lineWidth = g.lw; lc.fillText(g.ch, g.x, g.y); lc.strokeText(g.ch, g.x, g.y); };
    let left = p * total, tip = null;
    for (const g of glyphs) {
      if (g.pause) { left -= g.pause; if (left <= 0) break; continue; }
      lc.font = g.font;
      if (left >= g.w) { ink(g); left -= g.w; tip = { u: (g.x + g.w) / LW, v: (g.y - g.size * 0.35) / LH }; continue; }
      if (left > 0) {
        lc.save(); lc.beginPath(); lc.rect(g.x - 30, g.y - g.size * 1.3, left + 30, g.size * 1.8); lc.clip();
        ink(g); lc.restore();
        tip = { u: (g.x + left) / LW, v: (g.y - g.size * 0.35) / LH };
      }
      left = 0; break;
    }
    return tip;
  }

  /* ———— 开场：用指尖擦开玻璃上的雾（和雾上写字共用这张蒙版：白的地方就没有雾）———— */
  let wipeLast = null;
  function wipeReset() { lc.clearRect(0, 0, LW, LH); wipeLast = null; }
  function dab(x, y, r) {
    const g = lc.createRadialGradient(x, y, 0, x, y, r);
    g.addColorStop(0, 'rgba(255,255,255,.95)'); g.addColorStop(.55, 'rgba(255,255,255,.78)'); g.addColorStop(1, 'rgba(255,255,255,0)');
    lc.fillStyle = g; lc.beginPath(); lc.arc(x, y, r, 0, TAU); lc.fill();
  }
  /* u、v 是蒙版上的位置（0~1），r 是笔刷半径（蒙版像素）；和上一个点之间补满，划得快也不断 */
  function wipeTo(u, v, r) {
    const x = u * LW, y = v * LH;
    lc.shadowBlur = 0;
    if (!wipeLast) dab(x, y, r);
    else {
      const dx = x - wipeLast[0], dy = y - wipeLast[1], n = Math.ceil(Math.hypot(dx, dy) / (r * 0.22));
      for (let i = 1; i <= n; i++) dab(wipeLast[0] + dx * i / n, wipeLast[1] + dy * i / n, r);
    }
    wipeLast = [x, y, r];
  }
  /* 一笔擦完：擦痕下沿常会挂下一两道水痕 */
  function wipeEnd() {
    if (!wipeLast) return;
    const [x, y, r] = wipeLast;
    for (let k = 0; k < 2; k++) {
      if (Math.random() > 0.6) continue;
      const dx = x + (Math.random() - 0.5) * r * 1.1, dy = y + r * 0.55, len = r * (0.7 + Math.random() * 1.8), w = Math.max(2.5, r * 0.06);
      const g = lc.createLinearGradient(0, dy, 0, dy + len);
      g.addColorStop(0, 'rgba(255,255,255,.8)'); g.addColorStop(.8, 'rgba(255,255,255,.55)'); g.addColorStop(1, 'rgba(255,255,255,0)');
      lc.fillStyle = g; lc.fillRect(dx - w / 2, dy, w, len);
      lc.fillStyle = 'rgba(255,255,255,.7)'; lc.beginPath(); lc.arc(dx, dy + len * 0.86, w * 0.95, 0, TAU); lc.fill();
    }
    wipeLast = null;
  }
  function fontsReady(text) {
    if (!document.fonts || !document.fonts.load) return Promise.resolve();
    const all = Promise.all([
      document.fonts.load(`80px "Great Vibes"`, 'Merry Christmas A Winter in Glass'),
      document.fonts.load(`56px "Long Cang"`, text + '致：——，。'),
      document.fonts.load(`500 24px "Noto Serif SC"`, '星光邮局邮玻璃球冬同行的还有0123456789·' + text),
    ]).catch(() => {});
    return Promise.race([all, new Promise((r) => setTimeout(r, 2500))]);
  }

  /* ———— 终幕的纪念品：一张明信片（上半是此刻的画面，下半是写给 TA 的话、邮票和邮戳）———— */
  function wrapCtx(c, text, maxW, maxLines) {
    const out = []; let line = '';
    for (const ch of Array.from(text)) {
      if (c.measureText(line + ch).width > maxW && line) { out.push(line); line = ch; } else line += ch;
    }
    if (line) out.push(line);
    if (out.length > maxLines) { out.length = maxLines; out[maxLines - 1] = out[maxLines - 1].replace(/.$/, '…'); }
    return out;
  }
  function postcard({ shot, to, msg, from, found, total, greet }) {
    const W = 1080, H = 1440, c2 = document.createElement('canvas'); c2.width = W; c2.height = H;
    const c = c2.getContext('2d'), R = rng(99);
    // 纸
    c.fillStyle = '#f4ead6'; c.fillRect(0, 0, W, H);
    dabs(c, R, W / 2, H / 2, W / 2, H / 2, 900, '#e6d6b8', 1, 4, 0.22);
    c.strokeStyle = 'rgba(160,40,52,.55)'; c.lineWidth = 3; c.strokeRect(26, 26, W - 52, H - 52);
    c.strokeStyle = 'rgba(190,150,80,.5)'; c.lineWidth = 1.5; c.strokeRect(36, 36, W - 72, H - 72);
    // 画面
    const px = 64, py = 64, pw = W - 128, ph = 760;
    c.save();
    c.beginPath(); c.roundRect ? c.roundRect(px, py, pw, ph, 18) : c.rect(px, py, pw, ph); c.clip();
    c.fillStyle = '#0b0809'; c.fillRect(px, py, pw, ph);
    if (shot && shot.width) {
      const s = Math.max(pw / shot.width, ph / shot.height), sw = pw / s, sh = ph / s;
      c.drawImage(shot, (shot.width - sw) / 2, (shot.height - sh) / 2, sw, sh, px, py, pw, ph);
    }
    const vg = c.createLinearGradient(0, py + ph - 140, 0, py + ph); vg.addColorStop(0, 'rgba(0,0,0,0)'); vg.addColorStop(1, 'rgba(0,0,0,.35)');
    c.fillStyle = vg; c.fillRect(px, py, pw, ph);
    c.restore();
    c.font = `72px ${FONT_SCRIPT}`; c.textAlign = 'left'; c.textBaseline = 'alphabetic';
    c.fillStyle = 'rgba(255,242,246,.95)'; c.shadowColor = 'rgba(0,0,0,.5)'; c.shadowBlur = 12;
    c.fillText('Merry Christmas', px + 36, py + ph - 38); c.shadowBlur = 0;
    // 邮票
    c.save(); c.translate(W - 230, py + ph + 40);
    c.fillStyle = '#fffaf0'; c.shadowColor = 'rgba(0,0,0,.18)'; c.shadowBlur = 8; c.fillRect(0, 0, 150, 180); c.shadowBlur = 0;
    for (let i = 0; i <= 10; i++) { c.fillStyle = '#f4ead6'; c.beginPath(); c.arc(i * 15, 0, 5, 0, TAU); c.arc(i * 15, 180, 5, 0, TAU); c.fill(); }
    for (let i = 0; i <= 12; i++) { c.beginPath(); c.arc(0, i * 15, 5, 0, TAU); c.arc(150, i * 15, 5, 0, TAU); c.fill(); }
    const sg = c.createLinearGradient(0, 12, 0, 168); sg.addColorStop(0, '#2b2140'); sg.addColorStop(1, '#5a2b44');
    c.fillStyle = sg; c.fillRect(12, 12, 126, 156);
    radial(c, 75, 72, 44, [[0, 'rgba(255,226,236,.95)'], [.8, 'rgba(255,190,214,.35)'], [1, 'rgba(255,190,214,0)']]);
    c.fillStyle = '#f08fb2'; c.beginPath(); c.moveTo(75, 40); c.lineTo(98, 96); c.lineTo(52, 96); c.closePath(); c.fill();
    c.fillStyle = '#ffe39a'; c.beginPath(); c.arc(75, 38, 5, 0, TAU); c.fill();
    c.fillStyle = '#c42d3a'; c.fillRect(44, 112, 62, 18);
    c.fillStyle = '#fff3e0'; c.font = `500 22px ${FONT_SERIF}`; c.textAlign = 'center'; c.fillText('冬', 75, 156);
    c.restore();
    // 邮戳（盖在邮票左下角）
    c.save(); c.translate(W - 245, py + ph + 200); c.rotate(-0.2);
    c.strokeStyle = 'rgba(190,36,52,.82)'; c.fillStyle = 'rgba(190,36,52,.82)';
    c.lineWidth = 5; c.beginPath(); c.arc(0, 0, 74, 0, TAU); c.stroke();
    c.lineWidth = 2.5; c.beginPath(); c.arc(0, 0, 60, 0, TAU); c.stroke();
    c.textAlign = 'center'; c.textBaseline = 'middle';
    const d = new Date();
    c.font = `500 20px ${FONT_SERIF}`; c.fillText('星光邮局', 0, -28);
    c.font = `500 30px ${FONT_SERIF}`; c.fillText(`${d.getMonth() + 1}·${String(d.getDate()).padStart(2, '0')}`, 0, 8);
    c.font = `500 17px ${FONT_SERIF}`; c.fillText(String(d.getFullYear()), 0, 38);
    c.lineWidth = 3;
    for (let k = 0; k < 3; k++) { c.beginPath(); for (let x = 80; x < 190; x += 6) c.lineTo(x, -24 + k * 22 + Math.sin(x * 0.08) * 5); c.stroke(); }
    c.restore();
    // 文字：手写的称呼、正文、署名
    const tx = 96;
    let y = py + ph + 104;
    c.textAlign = 'left'; c.textBaseline = 'alphabetic'; c.fillStyle = '#7a2430';
    let fs = 64; c.font = `${fs}px ${FONT_HAND}`;
    const head = to && to !== '你' ? `${to}：` : '给你：';
    while (fs > 36 && c.measureText(head).width > 640) { fs -= 4; c.font = `${fs}px ${FONT_HAND}`; }
    c.fillText(head, tx, y);
    y += 24;
    c.strokeStyle = 'rgba(160,40,52,.22)'; c.lineWidth = 2;
    c.fillStyle = '#3f2e2a'; c.font = `52px ${FONT_HAND}`;
    for (const line of wrapCtx(c, msg, 640, 3)) {
      y += 76; c.fillText(line, tx, y);
      c.beginPath(); c.moveTo(tx, y + 16); c.lineTo(tx + 660, y + 16); c.stroke();
    }
    if (from) { y += 84; c.textAlign = 'right'; c.font = `48px ${FONT_HAND}`; c.fillStyle = '#5e3832'; c.fillText(`—— ${from}`, tx + 660, y); c.textAlign = 'left'; }
    // 一路遇见的（只在找到过时写上）
    if (found.length) {
      c.font = `400 24px ${FONT_SERIF}`; c.fillStyle = '#8a6a55';
      if ('letterSpacing' in c) c.letterSpacing = '2px';
      let fy = H - 200;
      for (const line of wrapCtx(c, `同行的还有：${found.join('、')}`, W - 200, 2)) { c.fillText(line, tx, fy); fy += 38; }
      if ('letterSpacing' in c) c.letterSpacing = '0px';
    }
    c.textAlign = 'center'; c.fillStyle = '#a0783e';
    c.font = `44px ${FONT_SCRIPT}`; c.fillText('A Winter in Glass', W / 2, H - 62);
    c.font = `400 22px ${FONT_SERIF}`; c.fillStyle = '#9a7a5e';
    if ('letterSpacing' in c) c.letterSpacing = '6px';
    c.fillText(`${greet} · 玻璃球里的冬天`, W / 2 + 3, H - 112);
    if ('letterSpacing' in c) c.letterSpacing = '0px';
    return c2;
  }
  const FONT_UIC = '-apple-system, BlinkMacSystemFont, "PingFang SC", "Hiragino Sans GB", "Microsoft YaHei", sans-serif';

  return { buildAtlas, setLetter, drawLetter, letterCanvas: lcv, fontsReady, setPersona, postcard, wipeReset, wipeTo, wipeEnd };
})();
