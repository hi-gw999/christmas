/* art.js —— 画面素材
   1) 雪人：把参考稿 snowman.html 的 SVG 拆成身体 / 纽扣 / 脑袋 / 表情 / 围巾 / 帽子几层，分别转成图片，
      这样「堆雪人」时可以一层层出现，动画时还能单独换表情、晃帽子。
   2) 场景：夜空、山坡、松树、小屋、路灯、灯笼、信封、雪球等 canvas 绘制函数。
   所有坐标都是「虚拟坐标」：画面高固定 800，宽随屏幕比例变化。 */
window.Art = (() => {
  'use strict';
  const TAU = Math.PI * 2;

  /* ---------------- 雪人分层 SVG ---------------- */
  const DEFS =
    '<filter id="gt" x="-60%" y="-60%" width="220%" height="220%"><feGaussianBlur stdDeviation="3.2" result="b"/><feMerge><feMergeNode in="b"/><feMergeNode in="SourceGraphic"/></feMerge></filter>' +
    '<filter id="gs" x="-30%" y="-30%" width="160%" height="160%"><feGaussianBlur stdDeviation="4" result="b"/><feMerge><feMergeNode in="b"/><feMergeNode in="SourceGraphic"/></feMerge></filter>' +
    '<filter id="ba" x="-40%" y="-40%" width="180%" height="180%"><feGaussianBlur stdDeviation="6"/></filter>' +
    '<radialGradient id="sh" cx="38%" cy="28%" r="72%"><stop offset="0%" stop-color="#fff"/><stop offset="46%" stop-color="#f3efff"/><stop offset="82%" stop-color="#d2cff9"/><stop offset="100%" stop-color="#a9a9eb"/></radialGradient>' +
    '<radialGradient id="sb" cx="36%" cy="32%" r="74%"><stop offset="0%" stop-color="#fff"/><stop offset="42%" stop-color="#efeaff"/><stop offset="78%" stop-color="#c8c6f6"/><stop offset="100%" stop-color="#9c9be0"/></radialGradient>' +
    '<linearGradient id="sg" x1="0%" y1="0%" x2="100%" y2="100%"><stop offset="0%" stop-color="#fff" stop-opacity=".68"/><stop offset="100%" stop-color="#dfe8ff" stop-opacity="0"/></linearGradient>' +
    '<linearGradient id="pv" x1="8%" y1="0%" x2="94%" y2="100%"><stop offset="0%" stop-color="#ff9be3"/><stop offset="46%" stop-color="#ff65a3"/><stop offset="100%" stop-color="#c83576"/></linearGradient>' +
    '<linearGradient id="sw" x1="0%" y1="0%" x2="100%" y2="25%"><stop offset="0%" stop-color="#ff9ce3"/><stop offset="32%" stop-color="#ff6aa8"/><stop offset="78%" stop-color="#e5498b"/><stop offset="100%" stop-color="#b83272"/></linearGradient>' +
    '<radialGradient id="fl" cx="35%" cy="30%" r="72%"><stop offset="0%" stop-color="#fff"/><stop offset="58%" stop-color="#f6f1ff"/><stop offset="100%" stop-color="#cbc5f2"/></radialGradient>' +
    '<linearGradient id="ts" x1="0%" y1="0%" x2="0%" y2="100%"><stop offset="0%" stop-color="#ffb2e8"/><stop offset="100%" stop-color="#ffe29a"/></linearGradient>' +
    '<radialGradient id="ck" cx="50%" cy="50%" r="50%"><stop offset="0%" stop-color="#ff7ad9" stop-opacity=".86"/><stop offset="58%" stop-color="#ff8ed8" stop-opacity=".42"/><stop offset="100%" stop-color="#ff7ad9" stop-opacity="0"/></radialGradient>' +
    '<linearGradient id="ri" x1="0%" y1="0%" x2="100%" y2="100%"><stop offset="0%" stop-color="#fff" stop-opacity=".95"/><stop offset="50%" stop-color="#bfefff" stop-opacity=".78"/><stop offset="100%" stop-color="#d7c2ff" stop-opacity=".85"/></linearGradient>' +
    '<linearGradient id="rp" x1="0%" y1="0%" x2="100%" y2="100%"><stop offset="0%" stop-color="#fff0fb" stop-opacity=".95"/><stop offset="55%" stop-color="#ffa8e6" stop-opacity=".8"/><stop offset="100%" stop-color="#ffd59e" stop-opacity=".68"/></linearGradient>';

  const BODY_D = 'M104,202 C70,242 74,300 116,320 C146,335 202,335 232,320 C274,300 278,242 244,202 Z';
  const HEAD_D = 'M106,192 C88,166 90,114 120,90 C146,70 202,70 228,90 C258,114 260,166 242,192 Z';
  const TAIL_D = 'M109,212 C107,232 108,248 112,262 Q137,262 162,255 C158,241 155,227 153,214 Z';
  const WRAP_D = 'M102,184 Q174,199 246,184 C257,192 257,212 246,220 Q174,234 102,220 C91,212 91,192 102,184 Z';
  const HAT_D = 'M160,74 C172,44 202,36 228,44 C248,50 260,64 265,78 C254,78 245,86 240,102 Z';
  const BRIM_D = 'M148,70 C162,62 196,67 224,81 C239,89 249,100 253,112 C256,121 249,130 241,123 C226,105 204,92 174,85 C158,81 147,82 145,78 C143,74 145,71 148,70 Z';

  const plus = (y, c1, c2) =>
    `<g stroke="${c1}" stroke-width="6.4" stroke-linecap="round" opacity=".45"><line x1="175" y1="${y - 9}" x2="175" y2="${y + 9}"/><line x1="166" y1="${y}" x2="184" y2="${y}"/></g>` +
    `<g stroke="${c2}" stroke-width="3.2" stroke-linecap="round"><line x1="175" y1="${y - 9}" x2="175" y2="${y + 9}"/><line x1="166" y1="${y}" x2="184" y2="${y}"/></g>`;
  const cheeks = (op) => `<ellipse cx="122" cy="160" rx="14.5" ry="11" fill="url(#ck)" opacity="${op}"/><ellipse cx="226" cy="160" rx="14.5" ry="11" fill="url(#ck)" opacity="${op}"/>`;
  const ink = 'fill="none" stroke="#302352" stroke-linecap="round"';
  const MOUTH = `<path d="M166,159 Q174,168.5 182,159" ${ink} stroke-width="3.9"/>`;
  const eye = (x) => `<circle cx="${x}" cy="152" r="5.8" fill="#271d44"/><circle cx="${x - 1.8}" cy="150" r="1.9" fill="#fff" opacity=".95"/><circle cx="${x + 2.2}" cy="154.2" r=".9" fill="#9af3ff" opacity=".85"/>`;

  const LAYERS = {
    body:
      `<path d="${BODY_D}" fill="none" stroke="#9af3ff" stroke-opacity=".28" stroke-width="8" filter="url(#ba)"/>` +
      `<path d="${BODY_D}" fill="url(#sb)" stroke="url(#ri)" stroke-width="2.4" stroke-linejoin="round"/>` +
      '<path d="M106,232 C92,254 94,284 114,302 C102,282 103,254 116,234 Z" fill="url(#sg)" opacity=".65"/>',
    btnOff: plus(248, '#c9c3f0', '#b3acea') + plus(293, '#c9c3f0', '#b3acea'),
    btnOn: `<g filter="url(#gt)">${plus(248, '#7af0ff', '#e6fbff')}${plus(293, '#7af0ff', '#e6fbff')}</g>`,
    head:
      `<path d="${HEAD_D}" fill="none" stroke="#c8b6ff" stroke-opacity=".3" stroke-width="8" filter="url(#ba)"/>` +
      `<path d="${HEAD_D}" fill="url(#sh)" stroke="url(#ri)" stroke-width="2.4" stroke-linejoin="round"/>` +
      '<ellipse cx="136" cy="112" rx="22" ry="11" transform="rotate(-26 136 112)" fill="url(#sg)" opacity=".75"/>',
    faceOpen: cheeks(.92) + eye(144) + eye(204) + MOUTH,
    faceHappy: cheeks(1) +
      `<path d="M137,154 Q144,145.5 151,154" ${ink} stroke-width="4.2"/><path d="M197,154 Q204,145.5 211,154" ${ink} stroke-width="4.2"/>` + MOUTH,
    faceClosed: cheeks(.55) +
      `<path d="M137,151 Q144,158 151,151" ${ink} stroke-width="3.4"/><path d="M197,151 Q204,158 211,151" ${ink} stroke-width="3.4"/>` +
      `<path d="M169,163 Q174,166 179,163" ${ink} stroke-width="3"/>`,
    faceWorry: cheeks(.7) + eye(144) + eye(204) +
      `<path d="M134,140 L152,135" ${ink} stroke-width="3"/><path d="M196,135 L214,140" ${ink} stroke-width="3"/>` +
      `<path d="M166,164 Q174,159 182,164" ${ink} stroke-width="3.6"/>`,
    scarf:
      '<g stroke="url(#ts)" stroke-width="4.2" stroke-linecap="round" filter="url(#gt)"><line x1="115" y1="259" x2="117" y2="277"/><line x1="130" y1="260" x2="133" y2="278"/><line x1="145" y1="258" x2="149" y2="276"/><line x1="159" y1="255" x2="165" y2="272"/></g>' +
      `<path d="${TAIL_D}" fill="none" stroke="#ff7ad9" stroke-opacity=".35" stroke-width="6" filter="url(#ba)"/>` +
      `<path d="${TAIL_D}" fill="url(#pv)"/>` +
      '<path d="M116,217 C114,233 115,246 118,258" fill="none" stroke="#fff2fb" stroke-width="5.5" stroke-linecap="round" opacity=".58"/>' +
      `<path d="${TAIL_D}" fill="none" stroke="url(#rp)" stroke-width="2.2" stroke-linejoin="round"/>` +
      `<path d="${WRAP_D}" fill="none" stroke="#ff7ad9" stroke-opacity=".38" stroke-width="7" filter="url(#ba)"/>` +
      `<path d="${WRAP_D}" fill="url(#sw)"/>` +
      '<path d="M105,190 C100,198 100,208 105,216" fill="none" stroke="#fff3fc" stroke-width="7" stroke-linecap="round" opacity=".62"/>' +
      `<path d="${WRAP_D}" fill="none" stroke="url(#rp)" stroke-width="2.3" stroke-linejoin="round"/>`,
    hat:
      `<path d="${HAT_D}" fill="none" stroke="#ff7ad9" stroke-opacity=".42" stroke-width="7" filter="url(#ba)"/>` +
      `<path d="${HAT_D}" fill="url(#pv)"/>` +
      '<path d="M171,71 C180,53 197,47 215,49" fill="none" stroke="#fff2fb" stroke-width="5.2" stroke-linecap="round" opacity=".56"/>' +
      `<path d="${HAT_D}" fill="none" stroke="url(#rp)" stroke-width="2.2" stroke-linejoin="round"/>` +
      `<path d="${BRIM_D}" fill="url(#fl)" stroke="url(#ri)" stroke-width="2.2" stroke-linejoin="round" filter="url(#gs)"/>` +
      '<circle cx="269" cy="84" r="16" fill="#ffe29a" fill-opacity=".22" filter="url(#ba)"/>' +
      '<circle cx="269" cy="84" r="13.8" fill="url(#fl)" stroke="#fff" stroke-opacity=".9" stroke-width="2"/>' +
      '<circle cx="265" cy="79" r="3.4" fill="#fff" opacity=".8"/>'
  };

  const IMG = {};
  function svgDoc(inner) {
    return '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 360 360" width="720" height="720"><defs>' + DEFS + '</defs>' + inner + '</svg>';
  }
  const ready = Promise.all(Object.keys(LAYERS).map((k) => new Promise((res) => {
    const img = new Image();
    img.onload = () => { IMG[k] = img; res(); };
    img.onerror = () => res();
    img.src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svgDoc(LAYERS[k]));
  })));

  /* ---------------- 通用小工具 ---------------- */
  function glow(ctx, x, y, r, rgb, a) {
    if (r <= 0 || a <= 0) return;
    const g = ctx.createRadialGradient(x, y, 0, x, y, r);
    g.addColorStop(0, 'rgba(' + rgb + ',' + a + ')');
    g.addColorStop(1, 'rgba(' + rgb + ',0)');
    ctx.fillStyle = g;
    ctx.beginPath(); ctx.arc(x, y, r, 0, TAU); ctx.fill();
  }
  function star4(ctx, x, y, s, color) {
    const q = s * 0.28;
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.moveTo(x, y - s); ctx.lineTo(x + q, y - q); ctx.lineTo(x + s, y); ctx.lineTo(x + q, y + q);
    ctx.lineTo(x, y + s); ctx.lineTo(x - q, y + q); ctx.lineTo(x - s, y); ctx.lineTo(x - q, y - q);
    ctx.closePath(); ctx.fill();
  }
  function rng(seed) {
    let t = seed >>> 0;
    return () => {
      t += 0x6D2B79F5;
      let r = Math.imul(t ^ (t >>> 15), 1 | t);
      r ^= r + Math.imul(r ^ (r >>> 7), 61 | r);
      return ((r ^ (r >>> 14)) >>> 0) / 4294967296;
    };
  }
  function hash(i) { const x = Math.sin(i * 127.1 + 311.7) * 43758.5453; return x - Math.floor(x); }
  function ease(u) { return u < 0.5 ? 4 * u * u * u : 1 - Math.pow(-2 * u + 2, 3) / 2; }

  /* ---------------- 天空与地面 ---------------- */
  function sky(ctx, w, stops) {
    const g = ctx.createLinearGradient(0, 0, 0, 800);
    stops.forEach(([o, c]) => g.addColorStop(o, c));
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, w, 800);
  }
  function makeStars(w, h, n, seed) {
    const r = rng(seed);
    const out = [];
    for (let i = 0; i < n; i++) {
      const c = r();
      out.push({ x: r() * w, y: r() * h, s: Math.pow(r(), 3) * 1.8 + 0.5, a: 0.25 + r() * 0.7, tw: 0.5 + r() * 2, ph: r() * TAU, c: c < 0.12 ? '#ffe29a' : c < 0.3 ? '#bff6ff' : '#eef0ff' });
    }
    return out;
  }
  function stars(ctx, list, T, mul) {
    if (mul <= 0) return;
    for (const s of list) {
      ctx.globalAlpha = s.a * mul * (0.6 + 0.4 * Math.sin(T * s.tw + s.ph));
      if (s.s > 1.9) star4(ctx, s.x, s.y, s.s * 1.6, s.c);
      else { ctx.fillStyle = s.c; ctx.fillRect(s.x - s.s / 2, s.y - s.s / 2, s.s, s.s); }
    }
    ctx.globalAlpha = 1;
  }
  function moon(ctx, x, y, r) {
    glow(ctx, x, y, r * 5, '190,180,255', 0.22);
    glow(ctx, x, y, r * 1.8, '240,236,255', 0.35);
    ctx.fillStyle = '#f6f2ff';
    ctx.beginPath(); ctx.arc(x, y, r, 0, TAU); ctx.fill();
    ctx.fillStyle = 'rgba(200,192,240,.55)';
    [[-0.3, -0.2, 0.22], [0.25, 0.15, 0.16], [-0.05, 0.38, 0.12], [0.35, -0.35, 0.1]].forEach(([a, b, c]) => {
      ctx.beginPath(); ctx.arc(x + a * r, y + b * r, c * r, 0, TAU); ctx.fill();
    });
  }
  /* 起伏的山脊 / 雪坡：base 为平均高度，off 为视差偏移 */
  function ridge(ctx, w, base, amp, f, off, top, bot, ph) {
    ctx.beginPath();
    ctx.moveTo(-10, 810);
    for (let x = -10; x <= w + 10; x += 8) {
      const X = x + off;
      ctx.lineTo(x, base + Math.sin(X * f + ph) * amp + Math.sin(X * f * 2.7 + ph * 2.1) * amp * 0.35);
    }
    ctx.lineTo(w + 10, 810);
    ctx.closePath();
    const g = ctx.createLinearGradient(0, base - amp, 0, 800);
    g.addColorStop(0, top);
    g.addColorStop(1, bot);
    ctx.fillStyle = g;
    ctx.fill();
  }
  function ridgeY(x, base, amp, f, off, ph) {
    const X = x + off;
    return base + Math.sin(X * f + ph) * amp + Math.sin(X * f * 2.7 + ph * 2.1) * amp * 0.35;
  }

  /* ---------------- 松树 ---------------- */
  const TIERS = [[0.62, 0.1, 0.34], [0.82, 0.32, 0.27], [1, 0.55, 0.2]];
  function pine(ctx, x, y, h, body, snow) {
    ctx.fillStyle = '#21162e';
    ctx.fillRect(x - h * 0.035, y - h * 0.13, h * 0.07, h * 0.13);
    for (const [ap, bs, hw] of TIERS) {
      ctx.fillStyle = body;
      ctx.beginPath();
      ctx.moveTo(x, y - ap * h); ctx.lineTo(x - hw * h, y - bs * h); ctx.lineTo(x + hw * h, y - bs * h);
      ctx.closePath(); ctx.fill();
      const cut = ap - (ap - bs) * 0.42, chw = hw * 0.42;
      ctx.fillStyle = snow;
      ctx.beginPath();
      ctx.moveTo(x, y - ap * h);
      ctx.lineTo(x - chw * h, y - cut * h);
      ctx.quadraticCurveTo(x - chw * h * 0.4, y - (cut - 0.04) * h, x, y - (cut + 0.01) * h);
      ctx.quadraticCurveTo(x + chw * h * 0.4, y - (cut - 0.04) * h, x + chw * h, y - cut * h);
      ctx.closePath(); ctx.fill();
      ctx.beginPath();
      ctx.ellipse(x - hw * h * 0.55, y - bs * h - 1, hw * h * 0.35, h * 0.018, 0, 0, TAU);
      ctx.ellipse(x + hw * h * 0.5, y - bs * h - 1, hw * h * 0.3, h * 0.016, 0, 0, TAU);
      ctx.fill();
    }
  }

  /* ---------------- 小屋（邮局 / 收信人的家） ---------------- */
  function house(ctx, x, y, w, o, T) {
    o = o || {};
    const h = w * 0.62, roofH = w * 0.42, L = x - w / 2, top = y - h;
    const lit = o.lit || 0;
    if (lit > 0) {
      ctx.save(); ctx.globalAlpha = lit;
      ctx.fillStyle = 'rgba(255,200,120,.18)';
      ctx.beginPath(); ctx.ellipse(x - w * 0.1, y + 10, w * 0.75, w * 0.12, 0, 0, TAU); ctx.fill();
      ctx.restore();
    }
    // 烟囱
    ctx.fillStyle = '#3b2a5e';
    ctx.fillRect(x + w * 0.18, top - roofH * 0.85, w * 0.12, roofH * 0.6);
    ctx.fillStyle = '#f2eeff';
    ctx.fillRect(x + w * 0.165, top - roofH * 0.88, w * 0.15, w * 0.035);
    if (o.smoke && T != null) {
      for (let i = 0; i < 5; i++) {
        const u = ((T * 0.25 + i / 5) % 1);
        glow(ctx, x + w * 0.24 + Math.sin(u * 5 + i) * 10 * u - u * 30, top - roofH * 0.9 - u * 120, 10 + u * 26, '200,195,240', 0.22 * (1 - u));
      }
    }
    // 墙
    const g = ctx.createLinearGradient(0, top, 0, y);
    g.addColorStop(0, o.wall || '#33275f');
    g.addColorStop(1, o.wall2 || '#221a46');
    ctx.fillStyle = g;
    ctx.fillRect(L, top, w, h);
    ctx.strokeStyle = 'rgba(255,255,255,.05)';
    ctx.lineWidth = 1.5;
    for (let yy = top + h * 0.14; yy < y; yy += h * 0.14) { ctx.beginPath(); ctx.moveTo(L, yy); ctx.lineTo(L + w, yy); ctx.stroke(); }
    // 屋顶 + 厚雪
    ctx.fillStyle = '#2a1f4a';
    ctx.beginPath(); ctx.moveTo(L - w * 0.1, top + 2); ctx.lineTo(x, top - roofH); ctx.lineTo(L + w * 1.1, top + 2); ctx.closePath(); ctx.fill();
    ctx.strokeStyle = '#f3f0ff';
    ctx.lineCap = 'round'; ctx.lineJoin = 'round';
    ctx.lineWidth = w * 0.07;
    ctx.beginPath(); ctx.moveTo(L - w * 0.08, top - w * 0.01); ctx.lineTo(x, top - roofH - w * 0.02); ctx.lineTo(L + w * 1.08, top - w * 0.01); ctx.stroke();
    ctx.fillStyle = '#f3f0ff';
    for (let i = 0; i < 6; i++) {
      ctx.beginPath(); ctx.arc(L - w * 0.06 + i * w * 0.24, top + w * 0.015, w * 0.03, 0, TAU); ctx.fill();
    }
    // 窗
    const wx = x - w * 0.36, wy = top + h * 0.2, ww = w * 0.3, wh = h * 0.36;
    if (lit > 0) glow(ctx, wx + ww / 2, wy + wh / 2, w * 0.5, '255,190,110', 0.35 * lit);
    ctx.fillStyle = '#151030';
    ctx.fillRect(wx, wy, ww, wh);
    if (lit > 0) {
      ctx.globalAlpha = lit;
      const wg = ctx.createLinearGradient(0, wy, 0, wy + wh);
      wg.addColorStop(0, '#ffe3a3'); wg.addColorStop(1, '#ffb563');
      ctx.fillStyle = wg; ctx.fillRect(wx, wy, ww, wh);
      ctx.globalAlpha = 1;
    }
    ctx.strokeStyle = '#4a3672'; ctx.lineWidth = w * 0.018;
    ctx.strokeRect(wx, wy, ww, wh);
    ctx.beginPath(); ctx.moveTo(wx + ww / 2, wy); ctx.lineTo(wx + ww / 2, wy + wh); ctx.moveTo(wx, wy + wh / 2); ctx.lineTo(wx + ww, wy + wh / 2); ctx.stroke();
    ctx.fillStyle = '#f3f0ff'; ctx.fillRect(wx - w * 0.02, wy + wh, ww + w * 0.04, w * 0.03);
    // 门
    const dx = x + w * 0.06, dw = w * 0.24, dh = h * 0.62;
    ctx.fillStyle = '#4b2f5c'; ctx.fillRect(dx, y - dh, dw, dh);
    ctx.strokeStyle = '#6b4a7c'; ctx.lineWidth = w * 0.012; ctx.strokeRect(dx, y - dh, dw, dh);
    ctx.fillStyle = '#ffe29a'; ctx.beginPath(); ctx.arc(dx + dw * 0.8, y - dh * 0.45, w * 0.013, 0, TAU); ctx.fill();
    if (o.wreath) {
      ctx.strokeStyle = '#3f8f6a'; ctx.lineWidth = w * 0.025;
      ctx.beginPath(); ctx.arc(dx + dw / 2, y - dh * 0.72, w * 0.05, 0, TAU); ctx.stroke();
      ctx.fillStyle = '#ff6aa8'; ctx.beginPath(); ctx.arc(dx + dw / 2, y - dh * 0.72 + w * 0.05, w * 0.016, 0, TAU); ctx.fill();
    }
    // 招牌
    if (o.sign) {
      const sw = w * 0.56, sh = w * 0.13, sx = x - sw / 2, sy = top - w * 0.02 - sh * 0.2;
      ctx.fillStyle = '#efe6ff'; ctx.fillRect(sx, sy, sw, sh);
      ctx.strokeStyle = '#c83576'; ctx.lineWidth = w * 0.01; ctx.strokeRect(sx, sy, sw, sh);
      ctx.fillStyle = '#5a2a6a';
      ctx.font = Math.round(sh * 0.62) + 'px "Kaiti SC", STKaiti, KaiTi, serif';
      ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.fillText(o.sign, x, sy + sh / 2 + 1);
    }
    // 信箱
    if (o.mailbox) {
      const mx = L - w * 0.16;
      ctx.fillStyle = '#2a1f3c'; ctx.fillRect(mx - 2, y - h * 0.5, 4, h * 0.5);
      ctx.fillStyle = '#e5498b'; ctx.fillRect(mx - w * 0.07, y - h * 0.62, w * 0.14, h * 0.16);
      ctx.fillStyle = '#f3f0ff'; ctx.fillRect(mx - w * 0.08, y - h * 0.64, w * 0.16, w * 0.025);
    }
    // 墙脚积雪
    ctx.fillStyle = '#e9e5ff';
    ctx.beginPath(); ctx.ellipse(x, y, w * 0.62, w * 0.05, 0, Math.PI, TAU); ctx.fill();
  }

  /* ---------------- 路灯 / 灯笼 / 信封 / 雪球 ---------------- */
  function lampPost(ctx, x, y, h, lit) {
    ctx.fillStyle = '#1d1533';
    ctx.fillRect(x - 3, y - h, 6, h);
    ctx.fillRect(x - 10, y - h - 4, 20, 6);
    if (lit > 0) { glow(ctx, x, y - h - 16, 80, '255,210,140', 0.4 * lit); glow(ctx, x, y + 2, 70, '255,210,140', 0.12 * lit); }
    ctx.fillStyle = lit > 0 ? 'rgba(255,226,154,' + (0.35 + 0.65 * lit) + ')' : '#2c2350';
    ctx.fillRect(x - 8, y - h - 26, 16, 22);
    ctx.fillStyle = '#f0ecff'; ctx.fillRect(x - 11, y - h - 30, 22, 5);
  }
  function lantern(ctx, x, y, s, flame, T) {
    ctx.save();
    ctx.translate(x, y);
    ctx.scale(s, s);
    if (flame > 0) glow(ctx, 0, 32, 90, '255,196,120', 0.5 * flame);
    ctx.strokeStyle = '#d6b066'; ctx.lineWidth = 2.6;
    ctx.beginPath(); ctx.arc(0, 8, 8, Math.PI, 0); ctx.stroke();
    ctx.fillStyle = '#3a2a58';
    ctx.beginPath(); ctx.moveTo(-11, 8); ctx.lineTo(11, 8); ctx.lineTo(15, 15); ctx.lineTo(-15, 15); ctx.closePath(); ctx.fill();
    const g = ctx.createLinearGradient(0, 15, 0, 48);
    if (flame > 0) { g.addColorStop(0, 'rgba(255,240,190,' + (0.3 + 0.6 * flame) + ')'); g.addColorStop(1, 'rgba(255,180,90,' + (0.3 + 0.6 * flame) + ')'); }
    else { g.addColorStop(0, 'rgba(160,160,210,.28)'); g.addColorStop(1, 'rgba(110,110,170,.28)'); }
    ctx.fillStyle = g;
    ctx.fillRect(-12, 15, 24, 33);
    ctx.strokeStyle = '#d6b066'; ctx.lineWidth = 1.8;
    ctx.strokeRect(-12, 15, 24, 33);
    ctx.beginPath(); ctx.moveTo(0, 15); ctx.lineTo(0, 48); ctx.stroke();
    if (flame > 0) {
      const f = flame * (0.85 + 0.15 * Math.sin(T * 23) * Math.sin(T * 7));
      ctx.fillStyle = '#ffa53a';
      ctx.beginPath(); ctx.moveTo(0, 43); ctx.quadraticCurveTo(8, 36, 0, 43 - 17 * f); ctx.quadraticCurveTo(-8, 36, 0, 43); ctx.fill();
      ctx.fillStyle = '#fff6cf';
      ctx.beginPath(); ctx.moveTo(0, 43); ctx.quadraticCurveTo(4, 39, 0, 43 - 9 * f); ctx.quadraticCurveTo(-4, 39, 0, 43); ctx.fill();
    }
    ctx.fillStyle = '#3a2a58'; ctx.fillRect(-15, 48, 30, 6);
    ctx.restore();
  }
  function envelope(ctx, x, y, w, rot, alpha) {
    const h = w * 0.64;
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(rot || 0);
    ctx.globalAlpha *= alpha == null ? 1 : alpha;
    glow(ctx, 0, 0, w * 1.1, '255,226,154', 0.25);
    ctx.fillStyle = '#f7f1ff';
    ctx.fillRect(-w / 2, -h / 2, w, h);
    ctx.strokeStyle = 'rgba(120,90,170,.6)';
    ctx.lineWidth = Math.max(1, w * 0.025);
    ctx.strokeRect(-w / 2, -h / 2, w, h);
    ctx.beginPath(); ctx.moveTo(-w / 2, -h / 2); ctx.lineTo(0, h * 0.1); ctx.lineTo(w / 2, -h / 2); ctx.stroke();
    ctx.fillStyle = '#e5498b';
    ctx.beginPath(); ctx.arc(0, h * 0.1, w * 0.1, 0, TAU); ctx.fill();
    star4(ctx, 0, h * 0.1, w * 0.06, '#ffe29a');
    ctx.restore();
  }
  function snowball(ctx, x, y, r, rot) {
    ctx.fillStyle = 'rgba(20,10,60,.3)';
    ctx.beginPath(); ctx.ellipse(x, y + r * 0.95, r * 0.95, r * 0.18, 0, 0, TAU); ctx.fill();
    const g = ctx.createRadialGradient(x - r * 0.35, y - r * 0.4, r * 0.1, x, y, r);
    g.addColorStop(0, '#ffffff'); g.addColorStop(0.42, '#efeaff'); g.addColorStop(0.8, '#c8c6f6'); g.addColorStop(1, '#9c9be0');
    ctx.fillStyle = g;
    ctx.beginPath(); ctx.arc(x, y, r, 0, TAU); ctx.fill();
    ctx.strokeStyle = 'rgba(191,239,255,.75)'; ctx.lineWidth = Math.max(1, r * 0.03); ctx.stroke();
    ctx.fillStyle = 'rgba(150,140,215,.35)';
    for (let i = 0; i < 7; i++) {
      const a = rot + i * 0.9, d = r * (0.3 + (i % 3) * 0.2);
      const px = x + Math.cos(a) * d, py = y + Math.sin(a) * d * 0.9;
      ctx.beginPath(); ctx.arc(px, py, r * 0.05, 0, TAU); ctx.fill();
    }
  }

  /* ---------------- 雪人 ---------------- */
  const SH_L = [100, 238], SH_R = [248, 238], ARM = 74;
  const ALL = { body: 1, head: 1, scarf: 1, hat: 1 };
  const PART_C = { scarf: [174, 222], hat: [212, 82] };
  function handSvg(side, a, s) {
    const sh = side < 0 ? SH_L : SH_R;
    return [sh[0] + side * Math.cos(a) * ARM * s, sh[1] - Math.sin(a) * ARM * s];
  }
  function drawArms(ctx, o, s) {
    ctx.strokeStyle = '#6a4636';
    ctx.lineCap = 'round';
    for (const side of [-1, 1]) {
      const a = side < 0 ? (o.aL == null ? -0.5 : o.aL) : (o.aR == null ? -0.5 : o.aR);
      const sh = side < 0 ? SH_L : SH_R;
      const [hx, hy] = handSvg(side, a, s);
      ctx.lineWidth = 6;
      ctx.beginPath(); ctx.moveTo(sh[0], sh[1]); ctx.lineTo(hx, hy); ctx.stroke();
      const mx = sh[0] + (hx - sh[0]) * 0.6, my = sh[1] + (hy - sh[1]) * 0.6;
      ctx.lineWidth = 4;
      ctx.beginPath(); ctx.moveTo(mx, my); ctx.lineTo(mx + side * Math.cos(a + 0.7) * 18 * s, my - Math.sin(a + 0.7) * 18 * s); ctx.stroke();
      ctx.lineWidth = 3;
      for (const f of [-0.55, 0, 0.55]) {
        ctx.beginPath(); ctx.moveTo(hx, hy); ctx.lineTo(hx + side * Math.cos(a + f) * 10 * s, hy - Math.sin(a + f) * 10 * s); ctx.stroke();
      }
    }
  }
  /* o: {x, y(脚底), size, sy, rot, jump, alpha, face, parts, lit, arms, aL, aR, headDy, hatDy, hatRot, lantern(火苗0~1), letter, shadow} */
  function snowman(ctx, o, T) {
    const k = o.size / 360;
    const p = o.parts || ALL;
    const sy = o.sy == null ? 1 : o.sy;
    const sx = 1 / Math.sqrt(sy);
    const img = (name) => { const im = IMG[name]; if (im) ctx.drawImage(im, 0, 0, 360, 360); };
    ctx.save();
    ctx.globalAlpha *= o.alpha == null ? 1 : o.alpha;
    if (o.shadow !== false && p.body) {
      ctx.fillStyle = 'rgba(16,8,48,.32)';
      ctx.beginPath(); ctx.ellipse(o.x, o.y, o.size * 0.3, o.size * 0.045, 0, 0, TAU); ctx.fill();
    }
    ctx.translate(o.x, o.y + (o.jump || 0));
    ctx.rotate(o.rot || 0);
    ctx.scale(sx, sy);
    ctx.scale(k, k);
    ctx.translate(-175, -332);
    const arms = o.arms == null ? 1 : o.arms;
    if (arms > 0 && p.body) drawArms(ctx, o, arms);
    if (p.body) {
      img('body');
      img('btnOff');
      const lit = o.lit == null ? 1 : o.lit;
      if (lit > 0) { ctx.save(); ctx.globalAlpha *= lit; img('btnOn'); ctx.restore(); }
    }
    const hd = o.headDy || 0;
    if (p.head) { ctx.save(); ctx.translate(0, hd); img('head'); ctx.restore(); }
    if (p.scarf) img('scarf');
    if (p.hat) {
      ctx.save();
      ctx.translate(212, 82 + hd + (o.hatDy || 0));
      ctx.rotate(o.hatRot || 0);
      ctx.translate(-212, -82);
      img('hat');
      ctx.restore();
    }
    if (p.head) {
      ctx.save(); ctx.translate(0, hd);
      img({ open: 'faceOpen', happy: 'faceHappy', closed: 'faceClosed', worry: 'faceWorry' }[o.face || 'open']);
      ctx.restore();
    }
    if (arms > 0 && p.body && o.lantern != null) {
      const [hx, hy] = handSvg(1, o.aR == null ? -0.5 : o.aR, arms);
      lantern(ctx, hx, hy - 6, 1.05, o.lantern, T || 0);
    }
    if (arms > 0 && p.body && o.letter) {
      const [hx, hy] = handSvg(-1, o.aL == null ? -0.5 : o.aL, arms);
      envelope(ctx, hx - 4, hy + 6, 52, -0.25, 1);
    }
    ctx.restore();
  }
  /* 在雪人之外单独画一层（围巾/帽子飞过来时用），(x,y) 为该部件中心 */
  function part(ctx, name, x, y, size, rot, alpha) {
    const im = IMG[name];
    if (!im) return;
    const k = size / 360, c = PART_C[name];
    ctx.save();
    ctx.globalAlpha *= alpha == null ? 1 : alpha;
    ctx.translate(x, y); ctx.rotate(rot || 0); ctx.scale(k, k); ctx.translate(-c[0], -c[1]);
    ctx.drawImage(im, 0, 0, 360, 360);
    ctx.restore();
  }
  /* 把雪人身上的 SVG 坐标换算成画面坐标（忽略旋转和挤压，够用来对齐特效） */
  function at(o, sxv, syv) {
    const k = o.size / 360;
    return [o.x + (sxv - 175) * k, o.y + (o.jump || 0) + (syv - 332) * k];
  }
  function partAt(o, name) { const c = PART_C[name]; return at(o, c[0], c[1]); }
  function handAt(o, side) {
    const a = side < 0 ? (o.aL == null ? -0.5 : o.aL) : (o.aR == null ? -0.5 : o.aR);
    const h = handSvg(side, a, o.arms == null ? 1 : o.arms);
    return at(o, h[0], h[1]);
  }

  return {
    TAU, ready, glow, star4, rng, hash, ease,
    sky, makeStars, stars, moon, ridge, ridgeY, pine, house, lampPost, lantern, envelope, snowball,
    snowman, part, at, partAt, handAt
  };
})();
