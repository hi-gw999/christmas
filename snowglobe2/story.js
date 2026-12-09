'use strict';
/* story.js —— 剧情与界面：
   片头 → ①玻璃起了雾，用指尖擦开（wipe），擦干净时一道亮光扫过玻璃 → 雪聚成一棵树（grow）
   → ②轻触玻璃（或双指放大）走进去（enter → dive）
   → ③按住这棵树：一道暖光从指尖沿着树往上爬，小灯一路亮起，八音盒一个音一个音往上走（light）
   → ④光爬到树顶，星星自己亮了，镜头退远看整棵树；樱粉色从星星往下流，两只猫靠在一起（bloom）
   → ⑤在球里随便玩：拖动转、双指缩放、点树荡开一圈光（不同高度不同的音）、点雪地扬起雪；星星落下一粒星光，点它跟它走（play）
   → ⑥星光带你穿出玻璃（spill）→ 冰湖：点亮五盏灯，每盏浮现一句情话，五颗星连成一封信（lake）
   → ⑦星光邮局：把光送进邮局，小镇一盏盏亮；邮筒里有你的信，拆开它（village）
   → ⑧镜头飞回水晶球，雾重新起来，信上的话一笔一笔写在雾上（letter）
   → ⑨读完了，用指尖把雾擦掉，玻璃被擦得透亮（polish）→ 终幕：可以旋转缩放、再走进球里、收下明信片、写给 TA（finale / roam）
   调试：?scene=wipe|grow|enter|light|bloom|play|spill|lake|village|letter|polish|finale|roam（旧名 shake / decorate 也认） */

(() => {
  const S = E.S, P = E.PARAM, LK = E.LK, LY = E.LY, $ = (id) => document.getElementById(id);
  const clean = (v, n) => (v || '').replace(/\s+/g, ' ').trim().slice(0, n);
  const TO = clean(P.get('to'), 16) || '你';
  const NAMED = TO !== '你';
  const FROM = clean(P.get('from'), 16);
  const MSG = clean(P.get('msg'), 60) || '冬天很长，我想和你慢慢过';
  const KEYS = !E.COARSE; // 有键盘的设备，提示后面顺带一个小小的按键说明

  const SHOT = {
    far: { target: [0, 3.2, 0], fitH: 16.6, fitW: 14.6, pitch: 0.1, fov: 46, drift: 0.04 },
    globe: { target: [0, 3.9, 0], fitH: 14.6, fitW: 13, pitch: 0.12, fov: 46 },
    inside: { target: [0.6, 6.4, -1], fitH: 6.4, fitW: 4.8, pitch: 0.06, fov: 62, inside: true },
    // 球里看树：从玻璃边稍高处往下看（脚下的猫、礼物出画），按住时镜头跟着暖光一路抬到树冠
    tree: { target: [0.6, 4.2, -1], fitH: 9, fitW: 6, pitch: 0.22, fov: 64, inside: true },
    // 星星亮了以后：退到玻璃边、镜头放广，整棵树连星星一起看见（竖屏更广一点）
    wide: { target: [0.6, 6.6, -1], fitH: 7, fitW: 5.4, pitch: 0.1, fov: 64, inside: true },
    letter: { target: [0, 5.2, 0], fitH: 12.4, fitW: 12.2, pitch: 0.05, fov: 44 },
    finale: { target: [0, 3.2, 0], fitH: 16, fitW: 13.6, pitch: 0.08, fov: 46, free: true, drift: 0.045 },
    // 冰湖亮起来以后的终幕：球放低一点，头顶留出信封星座
    finaleWide: { target: [0, 5.6, 0], fitH: 18.2, fitW: 14.6, pitch: 0.1, fov: 46, free: true, drift: 0.045 },
  };
  const shot = (k, o = {}) => Object.assign({}, SHOT[k], o);
  const wideFov = () => (E.size.w / E.size.h < 1 ? 76 : 62);
  const wide = (o = {}) => shot('wide', Object.assign({ fov: wideFov() }, o));

  /* —— 一路上的情话：五盏灯各亮一句，五颗星连成信的时候整首出现 —— */
  const VERSE = [
    '下雪的时候，第一个想到的是你',
    '想牵着你，慢慢走到所有的灯都亮',
    '每亮一盏灯，就是我想你一次',
    '想了这么多次，路就亮到了你身边',
    NAMED ? `${TO}，以后每个冬天，我都陪你过` : '以后每个冬天，我都陪你过',
  ];
  const HINT = {
    wipe: '擦一擦、点一点，里面有给你的冬天',
    enter: E.COARSE ? '轻触玻璃，或者双指放大，走进来' : '轻触玻璃，走进来',
    light: '按住这棵树，把你的温度给它',
    lightAgain: '别松手，光在往上走',
    play: E.COARSE ? '转一转、捏一捏，到处点点看' : '拖动旋转 · 滚轮缩放 · 到处点点看',
    spark: '轻点那粒星光，跟它走',
    polish: '轻点一下，或者擦一擦，把玻璃擦亮',
    finale: E.COARSE ? '转一转、捏一捏，还能走进球里' : '拖动旋转 · 滚轮缩放 · 还可以走进球里',
  };
  /* 一路上小小的遇见：不弹提示、不计数，只在明信片上记一笔 */
  const SECRETS = { cats: '两只共围一条围巾的猫', snowman: '雪人', gift: '一份礼物', fish: '冰下的鱼', hare: '雪兔', meteor: '一颗流星', smoke: '邮局的炊烟' };
  const found = new Set();
  const discover = (k) => found.add(k);
  function greet() {
    const d = new Date(), m = d.getMonth() + 1, day = d.getDate();
    if (m === 12 && day === 24) return '平安夜快乐';
    if (m === 12 && day <= 25) return '圣诞快乐';
    if ((m === 12 && day > 25) || (m === 1 && day <= 10)) return '新年快乐';
    return '冬天快乐';
  }
  /* 手机上轻轻震一下（支持的才震；减少动态效果时不震） */
  function buzz(ms) { if (E.REDUCED) return; try { navigator.vibrate && navigator.vibrate(ms); } catch (e) { /* 忽略 */ } }

  let token = 0, act = 'boot', pokeT = 0, wasInside = false;
  let wiping = false, wipeDone = false, wipeLastUV = null, tipGoal = 0, autoBusy = false;
  let holding = false, holdP = null, autoHold = false, ignited = false, riseK = 0, streamT = 0, bandT = 0;
  let pulseT = 0, finaleSeen = false, swallow = false; // swallow：擦干净那一下手指还没抬起，这一笔剩下的拖动不拿来转视角
  let lakeIdx = 0, lakeBusy = false, vstep = 0, vBusy = false, smokeOn = false, smokeT = 0, sparkT = 0, hareBusy = false;
  const L = { p: 0, on: false, glyph: 0, speed: 0.1 };

  /* —— 提示（一句短话）与诗（宋体，一个字一个字浮出来）—— */
  const hintEl = $('hint'), verseEl = $('verse');
  let hintTimer = 0;
  function hint(text, delay = 0, dur = 0, key = '') {
    clearTimeout(hintTimer);
    hintEl.classList.remove('on', 'pulse');
    hintTimer = setTimeout(() => {
      hintEl.textContent = text;
      if (KEYS && key) hintEl.dataset.key = key; else delete hintEl.dataset.key;
      hintEl.classList.add('on');
      if (dur) hintTimer = setTimeout(() => hintEl.classList.remove('on'), dur * 1000);
    }, delay * 1000);
  }
  function hideHint() { clearTimeout(hintTimer); hintEl.classList.remove('on', 'pulse'); }
  function pulseHint() { hintEl.classList.remove('pulse'); void hintEl.offsetWidth; hintEl.classList.add('pulse'); }
  let verseTimer = 0;
  /* 窄屏上一句太长：在最靠近中间的逗号处断成两行，不让最后两三个字孤零零掉下去 */
  function splitLong(line) {
    const ch = Array.from(line);
    if (ch.length <= 13 || innerWidth > 480) return [line];
    let best = -1;
    ch.forEach((c, i) => { if (/[，,、]/.test(c) && i < ch.length - 2 && (best < 0 || Math.abs(i - ch.length / 2) < Math.abs(best - ch.length / 2))) best = i; });
    return best < 0 ? [line] : [ch.slice(0, best + 1).join(''), ch.slice(best + 1).join('')];
  }
  function verse(lines, dur = 5, stanza = false) {
    lines = [].concat(lines);
    const said = lines.join('，');
    if (!stanza) lines = lines.flatMap(splitLong);
    clearTimeout(verseTimer);
    verseEl.classList.remove('play', 'out');
    verseEl.classList.toggle('stanza', stanza);
    verseEl.textContent = '';
    const sr = document.createElement('span'); sr.className = 'sr'; sr.textContent = said;
    verseEl.appendChild(sr);
    let k = 0;
    lines.forEach((line, li) => {
      const row = document.createElement('span'); row.className = 'line'; row.setAttribute('aria-hidden', 'true');
      Array.from(line).forEach((ch, ci) => {
        const s = document.createElement('span'); s.className = 'ch'; s.textContent = ch;
        s.style.animationDelay = (stanza ? li * 0.75 + ci * 0.04 : k * 0.085).toFixed(3) + 's';
        row.appendChild(s); k++;
      });
      verseEl.appendChild(row);
    });
    void verseEl.offsetWidth;
    verseEl.classList.add('play');
    if (dur) verseTimer = setTimeout(() => verseEl.classList.add('out'), dur * 1000);
  }
  function hideVerse() { clearTimeout(verseTimer); verseEl.classList.add('out'); }

  /* —— 让东西沿曲线飞（小星光、信封）—— */
  const flights = [];
  function fly(obj, pts, dur, ez = E.ease) {
    for (let i = flights.length - 1; i >= 0; i--) if (flights[i].obj === obj) { flights[i].res(); flights.splice(i, 1); }
    return new Promise((res) => flights.push({ obj, pts: [obj.p.slice()].concat(pts), t0: S.t, dur: Math.max(0.01, dur), ez, res }));
  }
  const flying = (obj) => flights.some((f) => f.obj === obj);

  /* —— 冰湖上的机位 —— */
  function sidePad() { const s = E.size; return E.clamp((s.w / s.h - 0.7) / 0.9) * 2.8; }
  function stationPose(k) {
    const Lt = LK.lanterns[k], side = sidePad();
    return { pos: [Lt[0] + side, LY + 5.4, Lt[2] + 15.5], look: [Lt[0] * 0.35, LY + 9, Lt[2] - 42], fov: 55, zoomable: true };
  }
  function hoverPt(k) { const Lt = LK.lanterns[k], side = sidePad(); return [Lt[0] * 0.55 + side * 0.45, LY + 4.4, Lt[2] + 7.5]; }
  function villagePose() {
    const d = Math.max(30, E.fitDist(9.2, 9.5, 55));
    return { pos: [1.5, LY + 6.4, LK.po[2] + d], look: [1.5, LY + 6.2, LK.po[2]], fov: 55, zoomable: true };
  }
  /* 公告板（始终转向镜头）上的一点：dx 向右、dy 向上 */
  function boardPt(base, dx, dy) {
    const c = E.cam.pos, tx = c[0] - base[0], tz = c[2] - base[2], l = Math.hypot(tx, tz) || 1;
    return [base[0] + tz / l * dx, base[1] + dy, base[2] - tx / l * dx];
  }
  const windowPt = () => boardPt(E.PO_B, -3.2, 4.0);
  const doorPt = () => { const p = boardPt(E.PO_B, 0, 2.8); return [p[0], p[1], p[2] + 2.5]; };
  const chimneyPt = () => boardPt(E.PO_B, 3.2, 12.6);
  function revealLake(d) {
    if (d <= 0) { S.prog[8] = S.prog[9] = 1; S.lakeVis = 1; S.prog[5] = 0; S.away = 1; return; }
    E.tween(S, 'lakeVis', 1, d * 0.8, E.ease);
    E.tween(S.prog, 8, 1, d, E.ease);
    E.tween(S.prog, 9, 1, d * 1.1, E.ease, d * 0.25);
    E.tween(S.prog, 5, 0, d * 0.6, E.ease);
    E.tween(S, 'away', 1, d * 0.6, E.ease);
  }

  /* —— 擦雾（开场擦开、结尾擦亮）：屏幕上的点 → 玻璃上的点 → 雾面蒙版上的位置（与 gl.js 的 tuv 一致）—— */
  const WG = { cols: 18, rows: 11, ok: null, hit: null, valid: 0, n: 0 };
  function wipeGridReset() {
    WG.ok = new Uint8Array(WG.cols * WG.rows); WG.hit = new Uint8Array(WG.cols * WG.rows); WG.valid = 0; WG.n = 0;
    for (let j = 0; j < WG.rows; j++) for (let i = 0; i < WG.cols; i++) {
      const nx = ((i + 0.5) / WG.cols - 0.5) * 1.62, ny = 0.1 + (0.5 - (j + 0.5) / WG.rows) * 1.62 / 1.6;
      if (nx * nx + ny * ny < 0.86) { WG.ok[j * WG.cols + i] = 1; WG.valid++; }
    }
  }
  const wipeAct = () => act === 'wipe' || act === 'polish';
  function glassUV(x, y) {
    const p = E.hitGlobe(x, y); if (!p) return null;
    const c = E.toGlobe(E.G.c), r = E.G.r, n = [(p[0] - c[0]) / r, (p[1] - c[1]) / r, (p[2] - c[2]) / r];
    if (n[2] < 0.12 || n[1] < -0.62) return null;
    const u = n[0] / 1.62 + 0.5, v = 0.5 - (n[1] - 0.1) * 1.6 / 1.62;
    return u > 0 && u < 1 && v > 0 && v < 1 ? { u, v } : null;
  }
  /* 蒙版上的位置 → 玻璃上的点（擦亮时在玻璃上撒一点光） */
  function glassPt(u, v) {
    const nx = (u - 0.5) * 1.62, ny = 0.1 + (0.5 - v) * 1.62 / 1.6, nz = Math.sqrt(Math.max(0, 1 - nx * nx - ny * ny));
    const c = E.toGlobe(E.G.c), r = E.G.r * 1.01;
    return [c[0] + nx * r, c[1] + ny * r, c[2] + nz * r];
  }
  // 笔刷按球的大小算（蒙版上球半径 = 632 像素）：手机上约一指宽，电脑上鼠标擦得宽一点，哪儿都是三四笔擦开
  const brushR = () => (E.COARSE ? 96 : 88);
  function markGrid(u, v, r) {
    const x = u * 1024, y = v * 640, rr = r * 0.65;
    for (let j = 0; j < WG.rows; j++) for (let i = 0; i < WG.cols; i++) {
      const k = j * WG.cols + i;
      if (!WG.ok[k] || WG.hit[k]) continue;
      if (Math.hypot((i + 0.5) / WG.cols * 1024 - x, (j + 0.5) / WG.rows * 640 - y) < rr) { WG.hit[k] = 1; WG.n++; }
    }
  }
  function wipeUV(u, v, r) {
    Art.wipeTo(u, v, r); E.letterChanged();
    S.tip = { u, v }; tipGoal = 0.55;
    const a = wipeLastUV || [u, v], steps = Math.max(1, Math.ceil(Math.hypot((u - a[0]) * 1024, (v - a[1]) * 640) / (r * 0.5)));
    for (let s = 1; s <= steps; s++) markGrid(a[0] + (u - a[0]) * s / steps, a[1] + (v - a[1]) * s / steps, r);
    wipeLastUV = [u, v];
    S.globe.swirl = Math.min(1.1, S.globe.swirl + 0.035); // 指尖下的雪也跟着轻轻扬起来
    if (!wipeDone && WG.n >= WG.valid * (act === 'polish' ? 0.14 : 0.35)) finishWipe(); // 开场擦三笔左右、结尾随手一笔，雾就自己散了
  }
  function wipeAt(x, y, speed = 0) {
    const q = glassUV(x, y);
    if (!q) { if (wipeLastUV) { Art.wipeEnd(); E.letterChanged(); wipeLastUV = null; } return; }
    wipeUV(q.u, q.v, brushR());
    if (speed) Sound.wipe(speed);
  }
  function endStroke() { Art.wipeEnd(); E.letterChanged(); wipeLastUV = null; tipGoal = 0; }
  /* 键盘或久等不动时：替你斜着擦一笔 */
  async function autoStroke(tok) {
    if (autoBusy) return;
    autoBusy = true;
    const v0 = 0.3 + Math.random() * 0.42, dir = Math.random() < 0.5 ? 1 : -1;
    for (let k = 0; k <= 26; k++) {
      if (tok !== token || wipeDone) break;
      const t = k / 26;
      wipeUV(0.5 + dir * (t - 0.5) * 0.92, v0 + Math.sin(t * Math.PI * 1.4) * 0.12, 92);
      if (k % 3 === 0) Sound.wipe(500);
      await E.wait(0.028);
    }
    if (!wipeDone) endStroke();
    autoBusy = false;
  }
  async function autoWipe(tok) { while (tok === token && !wipeDone) { await autoStroke(tok); await E.wait(0.15); } }
  /* 擦干净了：一道亮光斜着扫过玻璃，玻璃上撒下一点点光 */
  function shine() {
    E.killKey(S, 'shine'); S.shine = 0;
    E.tween(S, 'shine', 1, 1.4, E.ease).then(() => { S.shine = -1; });
    for (let k = 0; k < 14; k++) {
      const p = glassPt(0.15 + Math.random() * 0.7, 0.12 + Math.random() * 0.7);
      E.burst(p, { n: 2, speed: 0.5, up: 0.8, size: 0.32, life: 1.8, names: ['spark4', 'glow'], cols: [[1, .95, .98], [1, 1, 1]], inGlobe: false, front: true });
    }
    Sound.glass(); buzz(15);
  }
  function finishWipe() {
    if (wipeDone || !wipeAct()) return;
    if (wiping) swallow = true;
    wipeDone = true; wiping = false;
    endStroke();
    hideHint();
    shine();
    go(act === 'wipe' ? 'grow' : 'finale');
  }

  /* —— 按住树：暖光的起点 —— */
  function treeFront(t) { // 树上正对镜头、高度比例为 t 的一点
    const c = E.cam.pos, yaw = Math.atan2(c[0] - E.T.x, c[2] - E.T.z);
    const th = Math.atan2(Math.cos(yaw), Math.sin(yaw)) + (Math.random() - 0.5) * 0.7;
    return World.onTree(E.clamp(t, 0.06, 0.88), th, 0.95);
  }
  function boost(p) { // 轻点一下：光往上走一小段
    S.warm = Math.min(1, S.warm + 0.07);
    S.ember.p = p; S.ember.a = Math.max(S.ember.a, 0.85);
    E.burst(p, { n: 10, speed: 1.4, size: 0.3, life: 1, names: ['spark4', 'glow'], cols: [[1, .86, .6], [1, 1, 1]] });
  }

  /* —— 球里随便玩：点树荡开一圈光、点雪地扬起雪、点空中撒一点光 —— */
  function treeRipple(p) {
    const h = E.clamp((p[1] - E.T.y0) / E.T.h);
    S.pulses.push({ h, t0: S.t });
    for (let k = 0; k < 12; k++) {
      const q = World.onTree(h, k / 12 * Math.PI * 2, 1.04);
      E.burst(q, { n: 1, speed: 0.5, size: 0.3, life: 1.1, names: ['spark4', 'glow'], cols: [S.theme > 0.5 ? [1, .8, .9] : [1, .9, .62], [1, 1, 1]] });
    }
    E.burst(p, { n: 8, speed: 1.4, size: 0.34, life: 1.1, names: ['star5', 'glow'], cols: [[1, .92, .8], [1, .8, .9]] });
    Sound.rise(Math.round(h * 13)); // 越高的地方音越高：树也是一件乐器
  }
  function hitSnow(x, y) {
    const r = E.ray(x, y);
    if (r.d[1] > -0.02) return null;
    const t = (0.42 - r.o[1]) / r.d[1];
    if (t <= 0) return null;
    const px = r.o[0] + r.d[0] * t, pz = r.o[2] + r.d[2] * t;
    return Math.hypot(px, pz) < 10 ? [px, World.groundY(px, pz), pz] : null;
  }
  function snowPuff(p) {
    E.puff(p, 2.6, 1);
    E.burst([p[0], p[1] + 0.1, p[2]], { n: 18, speed: 1.3, up: 1.9, g: 1.7, size: 0.15, life: 1.7, drag: 1.2, names: ['dot'], cols: [[1, 1, 1], [.88, .94, 1]] });
    E.ripple([p[0], p[1] + 0.06, p[2]], [1, 1, 1], { inGlobe: true, size: 0.5, grow: 4, max: 1.2, alpha: 0.5 });
    S.globe.swirl = Math.min(1.4, S.globe.swirl + 0.25);
    Sound.tinkle(0.7);
  }
  function airSparkle(x, y) {
    const r = E.ray(x, y), inG = Math.hypot(E.cam.pos[0] - E.G.c[0], E.cam.pos[1] - E.G.c[1], E.cam.pos[2] - E.G.c[2]) < E.G.r;
    const d = inG ? 5 + Math.random() * 2 : 16 + Math.random() * 6, k = inG ? 1 : 2.6, p = [r.o[0] + r.d[0] * d, r.o[1] + r.d[1] * d, r.o[2] + r.d[2] * d];
    E.burst(p, { n: 9, speed: 1.2 * k, size: 0.32 * k, life: 1.3, names: ['spark4', 'glow', 'flake'], cols: [[1, .95, .9], [.85, .95, 1]], inGlobe: false, front: true });
    S.globe.swirl = Math.min(1.4, S.globe.swirl + 0.3);
    Sound.chime(0.07);
  }
  function showSpark() { // 星星落下一粒星光，停在树冠边上等你
    const sp = S.spirit;
    sp.p = E.toGlobe(E.STAR); sp.size = 0.5; sp.a = 0;
    E.tween(sp, 'a', 1, 0.6); E.tween(sp, 'size', 0.95, 1.2);
    fly(sp, [E.toGlobe([E.STAR[0] + 1.6, E.STAR[1] - 1.2, E.STAR[2] + 2.2])], 1.6);
    E.burst(E.STAR, { n: 14, speed: 1.8, size: 0.36, life: 1.4, names: ['spark4', 'glow'], cols: [[1, .92, .78]], front: true });
    Sound.star();
  }

  /* —— 幕 —— */
  function resetLake() {
    for (const i of [8, 9, 10, 11]) S.prog[i] = 0;
    S.lakeVis = 0; S.away = 0; S.constA = 0; S.call = -1;
    for (let i = 0; i < 5; i++) { S.lit[i] = 0; S.stars[i] = 0; S.flick[i] = 0; }
    S.vil.po = 0; S.vil.mailCall = 0; for (let i = 0; i < 4; i++) S.vil.h[i] = 0;
    S.spirit.a = 0; S.env.a = 0; S.env.stamp = 0;
    S.hare.p = LK.hare.slice(); S.hare.arc = 0; S.hare.hop = null; hareBusy = false;
    lakeIdx = 0; lakeBusy = false; vstep = 0; vBusy = false; smokeOn = false; flights.length = 0;
  }
  function resetWorld() {
    E.killTweens();
    for (const i of [2, 3, 4, 6, 7]) S.prog[i] = 0;
    S.prog[0] = S.prog[1] = 1;
    S.theme = 0; S.starPower = 0; S.starCall = 0; S.frost = 1; S.letterA = 0; S.tip = null; S.tipGlow = 0; S.shine = -1;
    S.bloom = 0.5; S.aurora = 0.55; S.giftOpen = 0; S.flash = 0; S.warm = 0; S.ember.a = 0; S.pulses.length = 0;
    S.ornaments = S.ornaments.filter((o) => o.preset);
    L.on = false;
    wiping = false; wipeDone = false; wipeLastUV = null; tipGoal = 0;
    holding = false; autoHold = false; ignited = false; riseK = 0; finaleSeen = false;
    resetLake();
    Art.setLetter({ to: TO, msg: MSG, from: FROM }); Art.wipeReset(); E.letterChanged();
    wipeGridReset();
    hideVerse();
  }
  function lakeDone() { // 冰湖与小镇都走完了的样子
    for (const i of [8, 9, 10, 11]) S.prog[i] = 1;
    S.lakeVis = 1; S.away = 0; S.constA = 0.6; S.call = -1;
    for (let i = 0; i < 5; i++) { S.lit[i] = 1; S.stars[i] = 1; }
    S.vil.po = 1; S.vil.mailCall = 0; for (let i = 0; i < 4; i++) S.vil.h[i] = 1;
    S.spirit.a = 0; S.env.a = 0;
    lakeIdx = 5; lakeBusy = false; vstep = 3; vBusy = false; smokeOn = true; flights.length = 0;
  }
  function allDone() { // 跳到结尾：所有东西都完成了、玻璃是透亮的
    E.killTweens();
    for (const i of [2, 3, 4, 6, 7]) S.prog[i] = 1;
    S.prog[5] = 1; S.theme = 1; S.starPower = 1; S.warm = 1; S.ember.a = 0; S.bloom = 0.55; S.aurora = 0.95;
    S.frost = 0; S.letterA = 0; S.tip = null; S.tipGlow = 0; S.starCall = 0; S.flash = 0; S.shine = -1;
    L.on = false; wipeDone = true; holding = false; autoHold = false; ignited = true;
    lakeDone();
    Art.wipeReset(); E.letterChanged();
    Sound.setLevel(2);
  }

  async function go(name) {
    const tok = ++token; act = name; S.act = name; document.body.dataset.act = name;
    const alive = () => tok === token;
    hideHint();
    pokeT = S.t;
    const u = E.cam.user; u.yaw = u.pitch = u.vy = u.vp = 0; u.zoom = 1; u.idle = 0; // 每一幕都从正面、原始远近开始
    S.balloon.show = ['intro', 'enter', 'grow', 'finale'].includes(name);
    // 竖屏时气球挪到球的右前方、小一点，别被屏幕边裁掉
    { const bl = S.balloon, narrow = E.size.w / E.size.h < 1; bl.home = narrow ? [6.6, -1.2, 10] : [10.4, -1.6, 7.2]; bl.size = narrow ? 6.6 : 8.4; if (!bl.free && bl.a < 0.05) bl.p = bl.home.slice(); }
    $('skipBtn').hidden = !['wipe', 'grow', 'enter', 'dive', 'light', 'bloom', 'play', 'spill', 'lake', 'village', 'letter', 'polish'].includes(name);
    $('dock').hidden = name !== 'finale';
    $('replayBtn').hidden = name !== 'finale' && name !== 'roam';
    $('outBtn').hidden = name !== 'roam';

    if (name === 'intro') {
      E.orbit(shot('far', { yaw: 0.55 })); E.snapCam();
      E.orbit(shot('far', { yaw: 0, k: 0.5 }));
      E.tween(S.prog, 5, 1, 7, E.easeOut, 0.4);
    }

    if (name === 'wipe' || name === 'polish') {
      // 开场：擦开雾；结尾：读完雾上的字，再把玻璃擦亮
      if (name === 'wipe') { E.orbit(shot('globe')); S.frost = Math.max(S.frost, 1); }
      wipeDone = false; wiping = false; wipeLastUV = null; wipeGridReset();
      S.letterA = 1;
      const say = HINT[name];
      hint(say, name === 'wipe' ? 1 : 0.2, 0, '空格');
      idleLoop(tok, () => wiping || autoBusy, () => hint(say, 0, 0, '空格'), () => autoWipe(tok), name === 'wipe' ? 26 : 16);
    }

    if (name === 'grow') {
      // 雾散开，球里的雪沿着螺旋聚成一棵树（可以拖动转着看）
      Sound.grow(); Sound.setLevel(1);
      E.tween(S, 'frost', 0, 2.6, E.ease);
      E.tween(S, 'tipGlow', 0, 0.5);
      E.tween(S, 'letterA', 0, 2.6, E.ease);
      E.gatherSnow(2.6);
      E.tween(S.prog, 7, 1, 1.2, E.easeOut, 0.6);
      E.tween(S.prog, 2, 1, 5.2, E.ease, 0.9);
      E.tween(S.prog, 6, 1, 4.5, E.ease, 2.1);
      E.tween(S.prog, 3, 1, 2.4, E.ease, 4.9);
      E.tween(S, 'aurora', 0.7, 4);
      E.orbit(shot('globe', { fitH: 13.8, fitW: 12.2, yaw: 0.22, k: 1.1, free: true, drift: 0.07 }));
      await E.wait(2.8); if (!alive()) return;
      Art.wipeReset(); E.letterChanged(); S.tip = null;
      await waitOrTap(4.4, 1.5); if (!alive()) return;
      go('enter');
    }

    if (name === 'enter') {
      E.orbit(shot('globe', { fitH: 14, fitW: 12.4, free: true, drift: 0.05 }));
      hint(HINT.enter, 0.4, 0, '回车');
      await E.wait(10); if (!alive()) return;
      pulseHint();
      await E.wait(10); if (!alive()) return;
      go('dive');
    }

    if (name === 'dive') {
      const end = E.pose(shot('tree'));
      E.path({ pts: [[0, 6.4, 17], [0.4, 6.4, 12.4], end.pos], looks: [[0, 5.2, 0], [0.4, 5.4, -0.6], end.look], dur: 2.9, fov: 64 });
      Sound.whoosh(2.4, 0.1, 250, 2200);
      await E.wait(3.0); if (!alive()) return;
      go('light');
    }

    if (name === 'light') {
      E.orbit(shot('tree', { free: true }));
      holding = false; autoHold = false; ignited = false;
      riseK = Math.floor(S.warm * 14);
      hint(HINT.light, 0.6, 0, '按住空格');
      idleLoop(tok, () => holding, () => hint(HINT.lightAgain, 0, 0, '按住空格'),
        () => { autoHold = true; holding = true; holdP = treeFront(Math.max(0.1, S.warm)); S.ember.p = holdP; hideHint(); }, 26);
    }

    if (name === 'bloom') {
      // 光爬到树顶：星星亮了，镜头退到玻璃边看整棵树；樱粉色从星星往下流
      holding = false; autoHold = false; ignited = true;
      E.tween(S.ember, 'a', 0, 0.6);
      E.tween(S, 'warm', 1, 0.4);
      E.orbit(wide({ k: 1.1, free: true }));
      Sound.ignite(); Sound.setLevel(2); buzz(30);
      E.flash(0.28, 1.3);
      E.tween(S, 'starPower', 1, 1.4, E.easeOut);
      E.burst(E.STAR, { n: 56, speed: 4.6, size: 0.55, life: 2.1, names: ['spark4', 'star5', 'glow'], cols: [[1, .95, .8], [1, .85, .6], [1, 1, 1]], front: true });
      E.tween(S, 'bloom', 0.6, 2);
      await E.wait(1.5); if (!alive()) return;
      Sound.bloom();
      E.tween(S, 'theme', 1, 4.4, E.ease);
      E.tween(S.prog, 4, 1, 2.6, E.ease, 2.6);
      E.tween(S, 'aurora', 0.95, 3);
      E.tween(S, 'bloom', 0.5, 3, E.ease, 1.6);
      E.orbit(wide({ yaw: 0.5, k: 0.45, free: true, drift: 0.1 }));
      for (let i = 0; i < 9; i++) {
        await E.wait(0.45); if (!alive()) return;
        const p = World.onTree(Math.max(0.05, 0.9 - i / 9), Math.random() * 6.28, 1);
        E.burst(p, { n: 8, speed: 1.6, size: 0.4, names: ['glow', 'star5'], cols: [[1, .75, .88], [1, 1, 1]] });
        Sound.chime(0.05);
      }
      // 树下的两只猫，靠在了一起
      await E.wait(0.6); if (!alive()) return;
      catsLean();
      await E.wait(1.6); if (!alive()) return;
      go('play');
    }

    if (name === 'play' || name === 'roam') {
      // 在球里随便玩；play 之后星星会落下一粒星光带你出去，roam 是终幕里再走进来
      if (name === 'roam') {
        const end = E.pose(wide());
        E.path({ pts: [[0, 7.4, 20], [0.4, 6.8, 12.8], end.pos], looks: [[0, 5, 0], [0.4, 5.8, -0.6], end.look], dur: 3, fov: wideFov() });
        Sound.whoosh(2.4, 0.1, 250, 2200);
        await E.wait(3.1); if (!alive()) return;
      }
      E.orbit(wide({ free: true, k: 1.6, drift: 0.06 }));
      hint(HINT.play, 0.6, 7);
      if (name === 'play') {
        await E.wait(8); if (!alive()) return;
        showSpark();
        hint(HINT.spark, 1.4, 0, '回车');
        idleLoop(tok, () => false, () => hint(HINT.spark, 0, 0, '回车'), () => go('spill'), 26);
      }
    }

    if (name === 'spill') {
      // 那粒星光带着镜头从球的背面穿出玻璃；冰湖从球脚下一圈圈画开
      const sp = S.spirit;
      if (sp.a < 0.5) { sp.p = E.toGlobe(E.STAR); sp.a = 0; sp.size = 0.6; E.tween(sp, 'a', 1, 0.6); Sound.star(); }
      E.tween(sp, 'size', 1, 1.4);
      const end = stationPose(0);
      E.path({ pts: [[5.2, 12.2, 3.2], [1.6, 10.6, -5.5], [0.2, 4.6, -15.2], end.pos], looks: [[0.6, 11, -1], [0.4, 8.6, -14], [-0.6, 0.5, -48], end.look], dur: 7.6, fov: 55 });
      fly(sp, [[2.4, 10.6, -3.5], [0.6, 7.4, -9.5], [0.2, 4, -15.5], hoverPt(0)], 7.2);
      await E.wait(3.0); if (!alive()) return;
      revealLake(5.5);
      Sound.whoosh(3, 0.06, 300, 1800);
      await E.wait(7.4); if (!alive()) return;
      go('lake');
    }

    if (name === 'lake') {
      lakeBusy = false;
      if (lakeIdx >= 5) { go('village'); return; }
      S.call = lakeIdx;
      E.rig(Object.assign(stationPose(lakeIdx), { k: 1.1 }));
      if (S.spirit.a < 0.5) { S.spirit.p = hoverPt(lakeIdx); S.spirit.size = 1; E.tween(S.spirit, 'a', 1, 0.6); }
      if (lakeIdx === 0) hint('点亮前面的灯', 0.8, 0, '空格');
      idleLoop(tok, () => lakeBusy, () => hint(lakeIdx ? '点亮下一盏灯' : '点亮前面的灯', 0, 0, '空格'), lightNext, 22);
    }

    if (name === 'village') {
      vBusy = false;
      const v = villagePose();
      E.rig({ pos: v.pos, look: v.look, fov: 55, k: 0.5, zoomable: true });
      E.tween(S, 'constA', 0.6, 3);
      if (vstep === 0) {
        E.tween(S.prog, 10, 1, 4.5, E.ease, 0.8);
        if (S.spirit.a < 0.5) { S.spirit.p = hoverPt(4); E.tween(S.spirit, 'a', 1, 0.6); }
        fly(S.spirit, [[2, LY + 5.5, -128], doorPt()], 4.6);
        await E.wait(4.8); if (!alive()) return;
        hint('把光送进邮局', 0, 0, '空格');
      } else if (vstep === 1) hint('邮筒里，有你的信', 0.6, 0, '空格');
      else if (vstep === 2) hint('拆开它', 0.6, 0, '空格');
      pokeT = S.t;
      idleLoop(tok, () => vBusy, () => hint(['轻点邮局', '轻点邮筒', '轻点信封'][Math.min(2, vstep)], 0, 0, '空格'), villageAdvance, 24);
    }

    if (name === 'letter') {
      const end = E.pose(shot('letter'));
      if (S.away > 0.5 || E.cam.pos[2] < -25) {
        // 倒着飞回去：一直望着冰湖、灯和小镇，从玻璃球头顶越过，落到球前
        const c = E.cam.pos;
        E.path({ pts: [[c[0], c[1] + 14, c[2] + 6], [0, 24, -70], [0, 27, -24], [0, 18, 20], end.pos], looks: [[0, 2, c[2] - 30], [0, -8, -95], [0, -2, -40], [0, 4, 0], end.look], dur: 8.2, fov: 44 });
        E.tween(S, 'away', 0, 3, E.ease, 4.6);
        E.tween(S.prog, 5, 1, 2.4, E.ease, 6.2);
        E.tween(S, 'constA', 0.6, 2);
        E.tween(S.env, 'a', 0, 0.4);
        await E.wait(8.3); if (!alive()) return;
      } else {
        E.path({ pts: [[3, 9.6, 7.5], [1.4, 8.6, 13.8], end.pos], looks: [[0.6, 7, -1], [0.3, 6.2, 0], end.look], dur: 3.6, fov: 44 });
        await E.wait(3.7); if (!alive()) return;
      }
      // 雾重新起来，信上的话一笔一笔写在雾上
      E.orbit(shot('letter', { free: true }));
      Art.setLetter({ to: TO, msg: MSG, from: FROM });
      Art.drawLetter(0); E.letterChanged();
      Sound.whoosh(1.8, 0.05, 2200, 500);
      await E.tween(S, 'frost', 0.76, 1.8, E.easeOut); if (!alive()) return;
      await E.wait(0.4); if (!alive()) return;
      S.letterA = 1; L.p = 0; L.on = true; L.glyph = -1;
      L.speed = 1 / (3.2 + Math.min(10, (TO.length + MSG.length + FROM.length) * 0.16));
      E.tween(S, 'tipGlow', 0.75, 0.4);
      while (L.p < 1) { await E.wait(0.05); if (!alive()) return; } // 点一下屏幕，字就一口气写完
      L.on = false; S.tip = null; E.tween(S, 'tipGlow', 0, 0.5);
      await waitOrTap(1.4, 0); if (!alive()) return;
      go('polish');
    }

    if (name === 'finale') {
      // 终幕：玻璃透亮，可以转、可以缩放、可以再走进球里
      const isWide = S.lakeVis > 0.5, asp = E.size.w / E.size.h;
      E.orbit(shot(isWide ? 'finaleWide' : 'finale', isWide ? { yaw: asp > 1 ? 0.38 : 0 } : {}));
      if (S.frost > 0.01 || S.letterA > 0.01) {
        E.tween(S, 'frost', 0, 2.2, E.ease); E.tween(S, 'letterA', 0, 2.2, E.ease); E.tween(S, 'tipGlow', 0, 0.4);
        E.wait(2.4).then(() => { if (S.frost < 0.02) { Art.wipeReset(); E.letterChanged(); S.tip = null; } });
      }
      $('themeBtn').textContent = S.theme > 0.5 ? '换成松绿' : '换成樱粉';
      if (!finaleSeen) { finaleSeen = true; verse([NAMED ? `${TO}，${greet()}` : greet(), '谢谢你，来到我的冬天'], 6.5); }
      hint(HINT.finale, 2.4, 7);
    }
  }

  /* 等一会儿，但轻点屏幕就不等了（minSec 之前的点击不算，免得一进来就被跳过） */
  let tapWake = null;
  function waitOrTap(sec, minSec = 1) {
    return new Promise((res) => {
      const t0 = S.t;
      const done = () => { tapWake = null; res(); };
      tapWake = () => { if (S.t - t0 >= minSec) done(); };
      E.wait(sec).then(done);
    });
  }
  /* 没人操作时：过一会儿再提示一次，再久一点就自己往下走（不会卡住） */
  async function idleLoop(tok, busy, remind, advance, after) {
    let reminded = false;
    while (tok === token) {
      await E.wait(1); if (tok !== token) return;
      if (busy()) { pokeT = S.t; reminded = false; continue; }
      const idle = S.t - pokeT;
      if (idle > after * 0.45 && !reminded) { reminded = true; remind(); pulseHint(); }
      if (idle > after) { pokeT = S.t; reminded = false; advance(); }
    }
  }

  /* —— 冰湖：点灯 —— */
  async function lightNext() {
    if (act !== 'lake' || lakeBusy || lakeIdx >= 5) return;
    lakeBusy = true; hideHint(); pokeT = S.t;
    const tok = token, i = lakeIdx, head = E.lantHead(i), sp = S.spirit;
    S.call = -1;
    Sound.whoosh(0.7, 0.05, 700, 2600);
    await fly(sp, [[(sp.p[0] + head[0]) / 2, head[1] + 1.6, (sp.p[2] + head[2]) / 2], [head[0], head[1] + 0.35, head[2]]], 0.95);
    if (tok !== token) return;
    E.tween(S.lit, i, 1, 0.7, E.easeOut);
    E.flash(0.06, 0.6);
    E.burst(head, { n: 18, speed: 2.4, size: 0.5, life: 1.4, names: ['spark4', 'glow', 'star5'], cols: [[1, .85, .55], [1, .95, .8], [1, 1, 1]], inGlobe: false, lake: true });
    E.ripple([head[0], LY + 0.03, head[2]], [1, .85, .6]);
    Sound.lantern(i); buzz(12);
    E.tween(S.prog, 10, LK.trailT(i), 2.4, E.ease);
    lakeIdx = i + 1;
    verse(VERSE[i], 4.8);
    await E.wait(0.6); if (tok !== token) return;
    E.tween(S.stars, i, 1, 1, E.easeOut); Sound.star();
    if (i >= 1) E.tween(S.prog, 11, LK.constT(i - 1), 1.8, E.ease, 0.1);
    await E.wait(1.4); if (tok !== token) return;
    if (lakeIdx < 5) {
      E.rig(Object.assign(stationPose(lakeIdx), { k: 0.9 }));
      fly(sp, [hoverPt(lakeIdx)], 2.2);
      S.call = lakeIdx;
      lakeBusy = false; pokeT = S.t;
    } else {
      await E.wait(1.4); if (tok !== token) return;
      // 五颗星连成一封信：镜头抬头看，补上最后两笔，整首一起浮现
      const st = stationPose(4);
      E.rig({ pos: st.pos, look: [0, 86, -330], fov: 55, k: 0.8, zoomable: true });
      await E.wait(1.4); if (tok !== token) return;
      E.tween(S.prog, 11, 1, 2.6, E.ease);
      E.tween(S, 'constA', 1, 2.4, E.ease);
      Sound.constellation();
      await E.wait(1.8); if (tok !== token) return;
      verse(VERSE, 8, true);
      E.tween(S, 'aurora', 1.05, 3);
      await waitOrTap(9, 2.5); if (tok !== token) return;
      hideVerse();
      go('village');
    }
  }

  /* —— 星光邮局 —— */
  function villageAdvance() { if (vstep === 0) deliver(); else if (vstep === 1) openMail(); else if (vstep === 2) openEnvelope(); }
  async function deliver() {
    if (act !== 'village' || vBusy || vstep !== 0) return;
    vBusy = true; hideHint(); pokeT = S.t;
    const tok = token, win = windowPt();
    await fly(S.spirit, [[win[0] + 1.5, win[1] + 2, win[2] + 3], win], 1.1);
    if (tok !== token) return;
    E.tween(S.spirit, 'a', 0, 0.5);
    E.tween(S.vil, 'po', 1, 1.3, E.easeOut);
    E.flash(0.14, 1);
    E.burst(win, { n: 22, speed: 2.6, size: 0.6, life: 1.6, names: ['spark4', 'glow', 'star5'], cols: [[1, .85, .55], [1, .95, .8]], inGlobe: false, lake: true });
    Sound.warm(); buzz(12);
    smokeOn = true;
    await E.wait(1.5); if (tok !== token) return;
    for (let h = 0; h < 4; h++) {
      await E.wait(0.5); if (tok !== token) return;
      E.tween(S.vil.h, h, 1, 0.9, E.easeOut); Sound.chime(0.07);
    }
    await E.wait(1.8); if (tok !== token) return;
    vstep = 1; E.tween(S.vil, 'mailCall', 1, 0.6);
    vBusy = false; pokeT = S.t;
    hint('邮筒里，有你的信', 0.4, 0, '空格');
  }
  async function openMail() {
    if (act !== 'village' || vBusy || vstep !== 1) return;
    vBusy = true; hideHint(); pokeT = S.t;
    const tok = token, en = S.env;
    E.tween(S.vil, 'mailCall', 0, 0.4);
    Sound.pop();
    const slot = [E.MB_B[0], E.MB_B[1] + E.MB_H * 0.55, E.MB_B[2] + 0.4];
    en.p = slot; en.size = 0.5; en.a = 0; en.stamp = 0; en.rot = -0.5;
    E.tween(en, 'a', 1, 0.3);
    const front = E.ahead(6.2, -0.1), size = Math.min(2.9, 3.4 * E.size.w / E.size.h);
    await Promise.all([
      fly(en, [[slot[0] + 0.5, slot[1] + 2.2, slot[2] + 4], front], 1.5),
      E.tween(en, 'size', size, 1.5, E.easeOut),
      E.tween(en, 'rot', 0, 1.5, E.ease),
    ]);
    if (tok !== token) return;
    await E.wait(0.35); if (tok !== token) return;
    E.tween(en, 'stamp', 1, 0.22, E.easeOut);
    Sound.stamp(); buzz(20);
    E.burst(en.p, { n: 10, speed: 1.2, size: 0.16, life: 0.9, names: ['spark4'], cols: [[1, .82, .82]], inGlobe: false, front: true });
    vstep = 2; vBusy = false; pokeT = S.t;
    hint('拆开它', 1.2, 0, '空格');
  }
  /* 拆开信：信封化成一团光，飞回身后的玻璃球；信上的话会写在球的雾上 */
  async function openEnvelope() {
    if (act !== 'village' || vBusy || vstep !== 2) return;
    vBusy = true; hideHint();
    const tok = token, en = S.env, p = en.p.slice(), c = E.cam.pos.slice(), sp = S.spirit;
    Sound.whoosh(1.2, 0.06, 1400, 4200); Sound.chime(0.12);
    E.burst(p, { n: 30, speed: 2.4, size: 0.2, life: 1.7, names: ['spark4', 'glow', 'dot'], cols: [[1, .9, .7], [1, .82, .88], [1, 1, 1]], inGlobe: false, front: true });
    E.tween(en, 'a', 0, 0.7, E.ease); E.tween(en, 'size', en.size * 1.12, 0.7, E.easeOut);
    sp.p = p; sp.size = 0.7; E.killKey(sp, 'a'); E.tween(sp, 'a', 1, 0.25);
    fly(sp, [[p[0], p[1] + 2.5, p[2] + 1.5], [c[0], c[1] + 9, c[2] + 14]], 2);
    E.tween(sp, 'a', 0, 0.5, E.ease, 1.5);
    vstep = 3;
    await E.wait(1.5); if (tok !== token) return;
    go('letter');
  }
  function envHit(x, y) {
    const en = S.env, a = E.project(en.p), u = E.up;
    if (en.a < 0.5 || !a) return false;
    const b = E.project([en.p[0] + u[0] * en.size / 2, en.p[1] + u[1] * en.size / 2, en.p[2] + u[2] * en.size / 2]);
    if (!b) return false;
    const hh = Math.abs(a.y - b.y) + 20, hw = Math.abs(a.y - b.y) * 1.45 + 20;
    return Math.abs(x - a.x) < hw && Math.abs(y - a.y) < hh;
  }

  /* —— 冰湖和小镇里的小东西 —— */
  function chimneyPuff() {
    const p = chimneyPt();
    for (let k = 0; k < 4; k++) E.floater([p[0] + (Math.random() - 0.5), p[1] - 0.3, p[2]], 'cloud', { size: 1.2 + k * 0.45, max: 2.8, v: [0.4, 1.6 + k * 0.25, 0], inGlobe: false, lake: true, col: [.86, .8, .84], alpha: 0.5 });
    E.floater([p[0] + 0.3, p[1] + 0.6, p[2]], 'heart', { size: 1.4, max: 2.6, v: [0.3, 2, 0], inGlobe: false, lake: true, col: [1, .74, .84] });
    Sound.doorbell();
    discover('smoke');
  }
  async function hareHop() {
    if (hareBusy) return;
    hareBusy = true;
    discover('hare');
    const h = S.hare, dir = h.p[0] < 3 ? 1 : -1;
    for (let k = 0; k < 3; k++) {
      Sound.hop();
      const a = h.p.slice(), b = [a[0] + dir * 2.2, LY, a[2] - dir * 1.2];
      h.hop = { a, b, t0: S.t, dur: 0.42 };
      await E.wait(0.48);
    }
    hareBusy = false;
  }
  function fishDash() {
    const f = S.fish;
    f.dash = 1;
    E.ripple(f.p, [1, .85, .75]);
    E.burst([f.p[0], LY + 0.1, f.p[2]], { n: 8, speed: 0.6, up: 1.2, size: 0.2, life: 1.2, names: ['dot', 'glow'], cols: [[.9, .95, 1], [1, .9, .8]], inGlobe: false, lake: true });
    Sound.bubbles(); Sound.ice();
    discover('fish');
  }
  function tapLakeThings(x, y) {
    const h = S.hare;
    if (E.hitWorld(x, y, [h.p[0], h.p[1] + h.arc, h.p[2]], 1.45, 1.14, 18)) { hareHop(); return true; }
    if (E.nearWorld(x, y, S.fish.p, 60)) { fishDash(); return true; }
    for (let i = 0; i < 5; i++) {
      if (S.lit[i] > 0.5 && E.hitWorld(x, y, LK.lanterns[i], E.LANT_H, 0.43, 10)) {
        S.flick[i] = 1; Sound.lantern(i);
        E.burst(E.lantHead(i), { n: 8, speed: 1.6, size: 0.35, names: ['spark4', 'glow'], cols: [[1, .88, .6]], inGlobe: false, lake: true });
        return true;
      }
    }
    if (S.vil.po > 0.5 && E.hitWorld(x, y, E.PO_B, LK.poH, 0.9, 0)) { chimneyPuff(); return true; }
    const p = E.hitPlane(x, y, LY), c = E.cam.pos;
    const dist = p ? Math.hypot(p[0] - c[0], p[2] - c[2]) : Infinity;
    if (p && dist < 170 && LK.inLake(p[0], p[2])) { E.ripple(p); Sound.ice(); return true; }
    if (dist > 280) { E.meteor(x, y); Sound.meteor(); discover('meteor'); return true; }
    Sound.chime(0.05);
    return true;
  }

  /* —— 水晶球里的小东西（猫、雪人、礼物）—— */
  function joy(key, dur) {
    if (S.joy[key] > 0) return false;
    S.joy[key] = 0.001;
    E.tween(S.joy, key, 1, dur, (t) => t).then(() => { S.joy[key] = 0; });
    return true;
  }
  function catsLean() { // 两只共围一条围巾的猫靠在一起，冒出两颗小小的心
    const c = E.PROPS.cats;
    if (!joy('cats', 2.2)) return;
    Sound.meow();
    E.floater([c[0] - 0.2, c[1] + 2.1, c[2]], 'heart', { size: 0.42, max: 2.2, v: [-0.15, 0.9, 0] });
    E.floater([c[0] + 0.35, c[1] + 2.3, c[2]], 'heart', { size: 0.32, max: 2, v: [0.2, 1.1, 0] });
    discover('cats');
  }
  function propAt(x, y) {
    const pr = E.PROPS;
    if (E.hitProp(x, y, pr.cats, 2.2, 1.33)) return 'cats';
    if (E.hitProp(x, y, pr.snowman, 3.3, 0.73)) return 'snowman';
    if (E.hitProp(x, y, pr.gift, 1.7, 1.15)) return 'gift';
    return null;
  }
  function tapProps(x, y) {
    const pr = E.PROPS, k = propAt(x, y);
    if (!k) return false;
    if (k === 'cats') catsLean();
    if (k === 'snowman' && joy('snowman', 1.1)) {
      Sound.boop(); discover('snowman');
      E.burst([pr.snowman[0], pr.snowman[1] + 3.2, pr.snowman[2]], { n: 8, speed: 1.4, size: 0.35, names: ['flake', 'glow'], cols: [[.8, .95, 1], [1, 1, 1]] });
      E.puff(pr.snowman, 2.2, 0.8);
    }
    if (k === 'gift' && S.giftOpen < 0.05) {
      Sound.pop(); discover('gift');
      E.tween(S, 'giftOpen', 1, 0.5, (t) => { const c = 1.7; return 1 + (c + 1) * Math.pow(t - 1, 3) + c * Math.pow(t - 1, 2); });
      const top = [pr.gift[0], pr.gift[1] + 1.3, pr.gift[2]];
      E.burst(top, { n: 16, speed: 2.2, up: 2, g: 2.2, size: 0.24, life: 1.8, names: ['spark4', 'star5', 'glow'], cols: [[1, .85, .5], [1, .95, .8], [1, 1, 1]] });
      // 盒子里飞出一群小小的光，慢慢往树上飘
      E.burst(top, { n: 10, speed: 0.6, up: 2.4, drag: 0.45, size: 0.3, life: 3.4, names: ['glow'], cols: [[1, .9, .62], [1, .8, .9]] });
      E.tween(S, 'giftOpen', 0, 0.6, E.ease, 3.2);
    }
    return true;
  }

  /* —— 输入 —— */
  const freeAct = () => ['intro', 'enter', 'grow', 'light', 'bloom', 'play', 'roam', 'finale', 'letter', 'dive', 'spill', 'lake', 'village'].includes(act);
  function onPress(x, y) {
    swallow = false;
    if (wipeAct() && !wipeDone) { wiping = true; pokeT = S.t; wipeAt(x, y); return; }
    if (act === 'light' && !ignited) {
      if (propAt(x, y)) return;
      const p = E.hitTree(x, y);
      if (!p) return; // 按在树外：当作拖动转视角
      holding = true; autoHold = false; pokeT = S.t;
      holdP = p; S.ember.p = p;
      hideHint();
    }
  }
  function onLift() {
    if (wiping) { wiping = false; endStroke(); }
    if (act === 'light' && !autoHold && !keyHold) holding = false;
  }
  function onTap(x, y) {
    if (act === 'intro' || act === 'boot') return;
    pokeT = S.t;
    if (tapWake) tapWake();
    // 写着名字的心形气球：点一下，它就飘上天去
    if (S.balloon.show && E.balloonHit(x, y)) {
      E.releaseBalloon(); Sound.star(); buzz(10);
      for (let k = 0; k < 3; k++) E.floater([S.balloon.p[0] + (Math.random() - 0.5) * 2, S.balloon.p[1] + 6 + k, S.balloon.p[2]], 'heart', { size: 0.9 + Math.random() * 0.6, max: 2.2, v: [(Math.random() - 0.5) * 1.5, 2.4, 0], inGlobe: false });
      return;
    }
    // 擦雾：点一下就擦开一小片；结尾那层雾点一下直接散开
    if (act === 'wipe') { const q = glassUV(x, y); if (q && !wipeDone) { wipeUV(q.u, q.v, 150); endStroke(); Sound.wipe(600); } else airSparkle(x, y); return; }
    if (act === 'polish') { if (!wipeDone) finishWipe(); return; }
    if (act === 'letter') {
      if (L.on) { L.speed = Math.max(L.speed, 1 / 0.7); return; }
      airSparkle(x, y);
      return;
    }
    if (act === 'dive' || act === 'spill') { airSparkle(x, y); return; }
    if (act === 'enter') {
      if (E.hitGlobe(x, y)) { go('dive'); return; }
      tapProps(x, y) || Sound.chime(0.06);
      return;
    }
    if (act === 'light') {
      if (tapProps(x, y) || ignited) return;
      boost(E.hitTree(x, y) || treeFront(Math.max(0.1, S.warm)));
      return;
    }
    if (act === 'play' || act === 'roam' || act === 'bloom') {
      if (act === 'play' && S.spirit.a > 0.5 && E.nearWorld(x, y, S.spirit.p, 64)) { go('spill'); return; }
      if (tapProps(x, y)) return;
      const tp = E.hitTree(x, y);
      if (tp) { treeRipple(tp); return; }
      const gp = hitSnow(x, y);
      if (gp) { snowPuff(gp); return; }
      airSparkle(x, y);
      return;
    }
    if (act === 'lake') {
      if (lakeIdx < 5 && !lakeBusy && (E.hitWorld(x, y, LK.lanterns[lakeIdx], E.LANT_H, 0.43, 26) || E.nearWorld(x, y, S.spirit.p, 70))) { lightNext(); return; }
      tapLakeThings(x, y);
      return;
    }
    if (act === 'village') {
      if (vstep === 0 && (E.hitWorld(x, y, E.PO_B, LK.poH, 0.9, 10) || E.nearWorld(x, y, S.spirit.p, 70))) { deliver(); return; }
      if (vstep === 1 && E.hitWorld(x, y, E.MB_B, E.MB_H, 0.56, 30)) { openMail(); return; }
      if (vstep === 2 && envHit(x, y)) { openEnvelope(); return; }
      if (vBusy) return;
      tapLakeThings(x, y);
      return;
    }
    if (act === 'finale' || act === 'grow') {
      if (tapProps(x, y)) return;
      const g = E.hitGlobe(x, y);
      if (g) {
        E.burst(g, { n: 10, speed: 1.4, size: 0.3, names: ['spark4', 'glow'], cols: [[1, .92, .8], [1, .8, .9]], inGlobe: false, front: true });
        E.shake((Math.random() - 0.5) * 0.4);
        Sound.chime(0.1);
      } else if (S.lakeVis > 0.5) tapLakeThings(x, y);
      else Sound.chime(0.06);
    }
  }
  function onDrag(dx, dy, vx, vy, x, y) {
    const u = E.cam.user;
    pokeT = S.t;
    if (wipeAct()) { if (wiping) wipeAt(x, y, Math.hypot(vx, vy)); return; }
    if (swallow) return;
    if (act === 'light' && holding) {
      if (!autoHold) { const p = E.hitTree(x, y); if (p) { holdP = p; S.ember.p = p; } }
      return;
    }
    // 任何一幕都能拖动：环绕机位是绕着转，定点/飞行中的镜头是环顾四周（松手慢慢回正）
    const m = E.cam.mode, orb = m && m.type === 'orbit';
    u.yaw -= dx * (orb ? 0.0058 : 0.003); u.pitch += dy * (orb ? 0.0035 : 0.0024);
    // 在球里转视角，雪也跟着被搅起来
    if (act === 'play' || act === 'roam' || act === 'bloom') S.globe.swirl = Math.min(1.6, S.globe.swirl + Math.hypot(vx, vy) * 0.00012);
  }
  function onRelease(vx, vy) {
    const u = E.cam.user;
    if (swallow) { swallow = false; return; }
    if (wipeAct() || (act === 'light' && holding)) return;
    const m = E.cam.mode, orb = m && m.type === 'orbit';
    if (orb) { u.vy = -vx * 0.0058 * 0.35; u.vp = vy * 0.0035 * 0.2; }
    else { u.vy = -vx * 0.003 * 0.25; u.vp = vy * 0.0024 * 0.15; }
    if (act === 'finale' && Math.abs(vx) > 900) { E.shake(Math.sign(vx) * 0.5); Sound.tinkle(1.2); }
  }
  function onDeviceShake(ix, iz, m) {
    if (act !== 'finale' && act !== 'roam' && act !== 'play') return; // 摇摇手机，球里会下一阵雪
    if (act === 'finale') E.shake(ix, iz); else S.globe.swirl = Math.min(2, S.globe.swirl + m / 20);
    Sound.tinkle(m / 10);
  }

  /* —— 每帧 —— */
  function update(dt) {
    const c = E.cam.pos, d = Math.hypot(c[0] - E.G.c[0], c[1] - E.G.c[1], c[2] - E.G.c[2]);
    const inside = d < E.G.r;
    if (inside !== wasInside && S.act !== 'boot') {
      wasInside = inside;
      E.flash(0.45, 0.7);
      Sound.glass();
    }
    // 擦雾：指尖下一点微光，停手就慢慢熄
    if (wipeAct()) {
      S.tipGlow += (tipGoal - S.tipGlow) * Math.min(1, dt * 10);
      tipGoal *= Math.exp(-dt * 2.5);
    }
    // 双指放大到一定程度，就直接走进球里
    if (act === 'enter' && E.cam.user.zoom < 0.68) go('dive');
    // 树亮了以后，每隔一会儿从树底往上走一道光
    if (['play', 'roam', 'finale'].includes(act)) {
      pulseT += dt;
      if (pulseT > 4.4) { pulseT = 0; S.pulses.push({ h: -0.04, t0: S.t }); }
    }
    // 按住树：暖光一路往上爬
    if (act === 'light' && !ignited) {
      const em = S.ember;
      if (holding) {
        S.warm = Math.min(1, S.warm + dt / (autoHold ? 3.2 : 4));
        em.a = Math.min(1, em.a + dt * 5);
        streamT += dt;
        if (streamT > (E.REDUCED ? 0.12 : 0.045) && holdP) {
          streamT = 0;
          E.burst(holdP, { n: 1, speed: 0.45, up: 2.4, drag: 0.7, size: 0.26, life: 1.4, names: ['glow', 'spark4'], cols: [[1, .84, .52], [1, .96, .86]] });
        }
      } else em.a = Math.max(0, em.a - dt * 1.8);
      bandT += dt;
      if (S.warm > 0.02 && bandT > (holding ? 0.05 : 0.22)) {
        bandT = 0;
        const p = World.onTree(Math.min(0.95, S.warm * 0.96), Math.random() * 6.283, 0.98);
        E.burst(p, { n: 1, speed: 0.35, size: 0.32, life: 0.9, names: ['spark4', 'glow'], cols: [[1, .9, .68], [1, 1, 1]] });
      }
      const k = Math.min(14, Math.floor(S.warm * 14 + 1e-6));
      while (riseK < k) { Sound.rise(riseK); riseK++; }
      const cm = E.cam.mode;
      if (cm && cm.type === 'orbit') cm.target = [0.6, 4.2 + S.warm * 4.4, -1];
      S.bloom = 0.5 + S.warm * 0.14;
      if (S.warm >= 1) { ignited = true; holding = false; go('bloom'); }
    }
    if (L.on) {
      L.p = Math.min(1, L.p + dt * L.speed);
      S.tip = Art.drawLetter(L.p); E.letterChanged();
      const g = Math.floor(L.p * 40);
      if (g !== L.glyph) { L.glyph = g; Sound.tick(); }
    }
    for (let i = flights.length - 1; i >= 0; i--) {
      const f = flights[i], k = E.clamp((S.t - f.t0) / f.dur);
      f.obj.p = E.crom(f.pts, f.ez(k));
      if (k >= 1) { flights.splice(i, 1); f.res(); }
    }
    // 小星光拖着一点点光尾
    sparkT += dt;
    if (sparkT > (E.REDUCED ? 0.22 : 0.08)) {
      sparkT = 0;
      const sp = S.spirit;
      if (sp.a > 0.3 && (flying(sp) || Math.random() < 0.3)) {
        const gc = E.toGlobe(E.G.c), inG = Math.hypot(sp.p[0] - gc[0], sp.p[1] - gc[1], sp.p[2] - gc[2]) < E.G.r;
        E.burst(sp.p, { n: 1, speed: 0.35, size: 0.24, life: 0.9, names: ['glow'], cols: [[1, .85, .55]], inGlobe: false, lake: !inG });
      }
    }
    // 雪兔一跳一跳
    const h = S.hare;
    if (h.hop) {
      const k = E.clamp((S.t - h.hop.t0) / h.hop.dur);
      h.p = [E.lerp(h.hop.a[0], h.hop.b[0], k), LY, E.lerp(h.hop.a[2], h.hop.b[2], k)];
      h.arc = Math.sin(Math.PI * k) * 1.1;
      if (k >= 1) { h.hop = null; h.arc = 0; }
    }
    // 邮局亮了以后，烟囱一直冒着烟
    if (smokeOn && S.vil.po > 0.5 && S.lakeVis > 0.5) {
      smokeT += dt;
      if (smokeT > (E.REDUCED ? 1.1 : 0.6)) {
        smokeT = 0;
        const p = chimneyPt();
        E.floater(p, 'cloud', { size: 1.1 + Math.random() * 0.8, max: 3.6, v: [0.35 + Math.random() * 0.2, 1.2, 0], inGlobe: false, lake: true, front: false, col: [.72, .68, .78], alpha: 0.32 });
      }
    }
  }

  /* —— 界面按钮 —— */
  function startShow() {
    if (act !== 'intro') return;
    Sound.init(); Sound.setMuted(soundOff); Sound.music(true); Sound.setLevel(0);
    $('intro').classList.add('gone');
    setTimeout(() => { $('intro').hidden = true; }, 1200);
    go('wipe');
  }
  let soundOff = false;
  function setSoundUI() { $('soundBtn').setAttribute('aria-pressed', String(!soundOff)); $('soundBtn').textContent = soundOff ? '声音：关' : '声音：开'; }
  $('soundBtn').addEventListener('click', () => { soundOff = !soundOff; Sound.setMuted(soundOff); setSoundUI(); });
  $('startBtn').addEventListener('click', startShow);
  $('skipBtn').addEventListener('click', () => { hideVerse(); allDone(); go('finale'); });
  $('replayBtn').addEventListener('click', () => { closeOverlays(); resetWorld(); Sound.setLevel(0); go('wipe'); });
  $('roamBtn').addEventListener('click', () => { hideVerse(); go('roam'); });
  $('outBtn').addEventListener('click', () => go('finale'));
  $('themeBtn').addEventListener('click', () => {
    const to = S.theme > 0.5 ? 0 : 1;
    E.tween(S, 'theme', to, 3.4, E.ease);
    $('themeBtn').textContent = to ? '换成松绿' : '换成樱粉';
    Sound.grow();
  });

  /* —— 写给 TA：生成专属链接 —— */
  const panel = $('panel'), keepEl = $('keep');
  let lastFocus = null;
  function closeOverlays() {
    const was = !panel.hidden || !keepEl.hidden;
    panel.hidden = true; keepEl.hidden = true;
    if (was && lastFocus && lastFocus.focus) lastFocus.focus();
  }
  $('sendBtn').addEventListener('click', () => {
    lastFocus = $('sendBtn');
    $('fTo').value = P.get('to') || ''; $('fFrom').value = FROM; $('fMsg').value = P.get('msg') || '';
    makeLink(); panel.hidden = false; $('fTo').focus();
  });
  $('closePanel').addEventListener('click', closeOverlays);
  panel.addEventListener('click', (e) => { if (e.target === panel) closeOverlays(); });
  function makeLink() {
    const q = new URLSearchParams();
    const t = clean($('fTo').value, 16), f = clean($('fFrom').value, 16), m = clean($('fMsg').value, 60);
    if (t) q.set('to', t); if (f) q.set('from', f); if (m) q.set('msg', m);
    const s = q.toString();
    $('fLink').value = location.origin + location.pathname + (s ? '?' + s : '');
    $('copyState').textContent = '';
  }
  ['fTo', 'fFrom', 'fMsg'].forEach((id) => $(id).addEventListener('input', makeLink));
  $('copyBtn').addEventListener('click', async () => {
    makeLink();
    const v = $('fLink').value;
    try { await navigator.clipboard.writeText(v); $('copyState').textContent = '已复制，发给 TA 吧'; }
    catch (e) { $('fLink').select(); document.execCommand && document.execCommand('copy'); $('copyState').textContent = '已选中链接，长按复制即可'; }
  });
  $('previewBtn').addEventListener('click', () => { makeLink(); location.href = $('fLink').value; });

  /* —— 收下明信片：把此刻的画面和写给 TA 的话做成一张图 —— */
  let keepURL = '', keepBusy = false;
  $('keepBtn').addEventListener('click', async () => {
    if (keepBusy) return;
    keepBusy = true; lastFocus = $('keepBtn');
    const btn = $('keepBtn'), label = btn.textContent;
    btn.textContent = '正在冲印…';
    try {
      hideHint(); hideVerse();
      const shotCv = await E.snapshot();
      await Art.fontsReady(TO + MSG + FROM + Object.values(SECRETS).join('') + '给你：同行的还有、' + greet());
      const card = Art.postcard({ shot: shotCv, to: TO, msg: MSG, from: FROM, found: [...found].map((k) => SECRETS[k]), greet: greet() });
      const url = await new Promise((res) => {
        if (card.toBlob) card.toBlob((b) => res(b ? URL.createObjectURL(b) : card.toDataURL('image/jpeg', 0.9)), 'image/jpeg', 0.92);
        else res(card.toDataURL('image/jpeg', 0.9));
      });
      if (keepURL && keepURL.startsWith('blob:')) URL.revokeObjectURL(keepURL);
      keepURL = url;
      $('keepImg').src = url; $('keepImg').alt = `明信片：${NAMED ? TO + '：' : ''}${MSG}${FROM ? ' —— ' + FROM : ''}`;
      $('keepSave').href = url;
      keepEl.hidden = false; $('keepSave').focus();
      Sound.stamp(); buzz(20);
    } catch (e) { console.error(e); }
    btn.textContent = label; keepBusy = false;
  });
  $('keepClose').addEventListener('click', closeOverlays);
  keepEl.addEventListener('click', (e) => { if (e.target === keepEl) closeOverlays(); });

  /* —— 键盘：每一幕的主要操作都能用键盘完成 —— */
  let keyHold = false;
  addEventListener('keydown', (e) => {
    if (e.altKey || e.ctrlKey || e.metaKey) return;
    if (!panel.hidden || !keepEl.hidden) { if (e.key === 'Escape') { e.preventDefault(); closeOverlays(); } return; }
    const tag = e.target && e.target.tagName;
    if (tag === 'INPUT' || tag === 'TEXTAREA') return;
    const k = e.key, space = k === ' ' || k === 'Spacebar', prim = space || k === 'Enter';
    if (prim && (tag === 'BUTTON' || tag === 'A')) return; // 焦点在按钮上时让按钮自己响应
    const turn = k === 'ArrowLeft' ? 1 : k === 'ArrowRight' ? -1 : 0;
    const zoom = k === '+' || k === '=' ? -1 : k === '-' || k === '_' ? 1 : 0;
    let used = true;
    if (act === 'intro' && prim) startShow();
    else if (act === 'polish' && prim) { if (!wipeDone) finishWipe(); }
    else if (act === 'letter' && prim && L.on) L.speed = Math.max(L.speed, 1 / 0.7);
    else if (wipeAct() && (prim || turn)) autoStroke(token);
    else if (act === 'enter' && prim) go('dive');
    else if (act === 'light' && space) {
      if (!holding && !ignited) { keyHold = true; holding = true; holdP = treeFront(Math.max(0.1, S.warm)); S.ember.p = holdP; hideHint(); }
    }
    else if (act === 'light' && k === 'Enter') { if (!ignited) boost(treeFront(Math.max(0.1, S.warm))); }
    else if (act === 'play' && k === 'Enter' && S.spirit.a > 0.5) go('spill');
    else if ((act === 'play' || act === 'roam') && space) treeRipple(treeFront(0.15 + Math.random() * 0.7));
    else if (act === 'roam' && k === 'Escape') go('finale');
    else if (freeAct() && turn) E.cam.user.vy += turn * 0.9;
    else if (freeAct() && zoom) E.cam.user.zoom = E.clamp(E.cam.user.zoom * (zoom > 0 ? 1.12 : 0.89), 0.5, 1.5);
    else if (act === 'lake' && (prim || k === 'ArrowUp')) lightNext();
    else if (act === 'village' && prim) villageAdvance();
    else if (act === 'finale' && space) { E.shake((Math.random() - 0.5) * 0.9); Sound.tinkle(1.2); }
    else used = false;
    if (used) { e.preventDefault(); pokeT = S.t; E.cam.user.idle = 0; if (tapWake && prim) tapWake(); }
  });
  addEventListener('keyup', (e) => {
    if ((e.key === ' ' || e.key === 'Spacebar') && keyHold) { keyHold = false; if (act === 'light' && !autoHold) holding = false; }
  });

  /* —— 启动 —— */
  if (NAMED) { $('forLine').textContent = `写给 ${TO}`; $('forLine').hidden = false; }
  setSoundUI();
  Art.setPersona({ to: TO, from: FROM });
  Art.fontsReady(TO + MSG + FROM + VERSE.join('') + Object.values(HINT).join('')).then(async () => {
    const ok = await E.start($('stage'), update);
    if (!ok) { $('nogl').hidden = false; $('intro').hidden = true; return; }
    E.setHandlers({ tap: onTap, drag: onDrag, release: onRelease, deviceShake: onDeviceShake, press: onPress, lift: onLift });
    resetWorld();
    document.body.classList.add('ready');
    const ALIAS = { shake: 'wipe', decorate: 'light' };
    const scene = ALIAS[P.get('scene')] || P.get('scene');
    const SCENES = ['wipe', 'grow', 'enter', 'light', 'bloom', 'play', 'spill', 'lake', 'village', 'letter', 'polish', 'finale', 'roam'];
    if (scene && SCENES.includes(scene)) {
      $('intro').hidden = true;
      Sound.setLevel(2);
      S.prog[5] = 1;
      if (scene !== 'wipe') S.frost = 0;
      if (scene !== 'wipe' && scene !== 'grow') { for (const i of [2, 3, 6, 7]) S.prog[i] = 1; }
      if (scene === 'bloom') S.warm = 0.97;
      if (['play', 'spill', 'lake', 'village', 'letter', 'polish'].includes(scene)) { S.prog[3] = S.prog[4] = 1; S.theme = 1; S.starPower = 1; S.warm = 1; S.bloom = 0.55; S.aurora = 0.95; ignited = true; }
      if (scene === 'finale' || scene === 'roam') allDone();
      if (scene === 'polish') { lakeDone(); Art.drawLetter(1); E.letterChanged(); S.frost = 0.76; E.orbit(shot('letter')); E.snapCam(); }
      if (scene === 'lake' || scene === 'village') {
        revealLake(0);
        if (scene === 'village') {
          for (let i = 0; i < 5; i++) { S.lit[i] = 1; S.stars[i] = 1; }
          S.prog[10] = LK.trailT(4); S.prog[11] = 1; S.constA = 0.6; lakeIdx = 5;
          const v = villagePose(); E.rig(v); S.spirit.p = hoverPt(4);
        } else { E.rig(stationPose(0)); S.spirit.p = hoverPt(0); }
        S.spirit.a = 1;
        E.snapCam();
      } else if (['light', 'bloom', 'play'].includes(scene)) { E.orbit(shot('tree')); E.snapCam(); wasInside = true; }
      else if (scene === 'letter' || scene === 'spill') { E.orbit(shot('inside', { yaw: 0.8, pitch: 0.2 })); E.snapCam(); wasInside = true; }
      else if (scene !== 'polish') { E.orbit(shot(scene === 'finale' || scene === 'roam' ? 'finaleWide' : 'globe')); E.snapCam(); }
      go(scene);
    } else {
      go('intro');
      $('startBtn').focus({ preventScroll: true });
    }
  });
})();
