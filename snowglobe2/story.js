'use strict';
/* story.js —— 剧情与界面：
   片头 → ①摇一摇（雪花聚成树）→ ②走进水晶球 → ③点树挂彩球（每下一个《铃儿响叮当》的音）→ ④点亮星星（绿→粉）
   → ⑤星星落下一粒星光，带你穿出玻璃：外面是一整片冰湖（spill）
   → ⑥冰湖星路：点亮五盏灯笼，每盏一句祝福，天上的五颗星连成一封信（lake）
   → ⑦星光邮局：把星光送进窗，小镇一盏盏亮起；邮筒里取出寄给 TA 的信，盖上邮戳寄回玻璃球（village）
   → ⑧镜头掠过冰湖飞回水晶球，玻璃起雾，雾上写字（letter）→ 终幕：自由欣赏、收下明信片、写给 TA
   一路上还藏着 7 个小发现。调试：?scene=shake|grow|enter|decorate|bloom|spill|lake|village|letter|finale */

(() => {
  const S = E.S, P = E.PARAM, LK = E.LK, LY = E.LY, $ = (id) => document.getElementById(id);
  const clean = (v, n) => (v || '').replace(/\s+/g, ' ').trim().slice(0, n);
  const TO = clean(P.get('to'), 16) || '你';
  const FROM = clean(P.get('from'), 16);
  const MSG = clean(P.get('msg'), 60) || '愿你的冬天有光，也有人陪';
  const KEYS = !E.COARSE; // 有键盘的设备，提示里顺带说一句按键

  const SHOT = {
    far: { target: [0, 3.2, 0], fitH: 16.6, fitW: 14.6, pitch: 0.1, fov: 46 },
    globe: { target: [0, 3.9, 0], fitH: 14.6, fitW: 13, pitch: 0.12, fov: 46 },
    inside: { target: [0.6, 6.4, -1], fitH: 6.4, fitW: 4.8, pitch: 0.06, fov: 62, inside: true },
    letter: { target: [0, 5.2, 0], fitH: 12.4, fitW: 12.2, pitch: 0.05, fov: 44 },
    finale: { target: [0, 3.2, 0], fitH: 16, fitW: 13.6, pitch: 0.08, fov: 46, free: true },
    // 冰湖亮起来以后的终幕：球放低一点，头顶留出信封星座
    finaleWide: { target: [0, 5.6, 0], fitH: 18.2, fitW: 14.6, pitch: 0.1, fov: 46, free: true },
  };
  const shot = (k, o = {}) => Object.assign({}, SHOT[k], o);

  /* —— 祝福与小发现 —— */
  const BLESS = [
    `第一盏灯：愿${TO}走夜路时，总有光`,
    '第二盏灯：愿你的手心，一直是暖的',
    '第三盏灯：愿想见的人，都在下一个路口',
    '第四盏灯：愿所有的等待，都有回音',
    `第五盏灯：愿${TO}被这个世界温柔接住`,
  ];
  const SECRETS = { cats: '围同一条围巾的猫', snowman: '会蹦的雪人', gift: '会开盖的礼物', fish: '冰下的小鱼', hare: '雪堆边的兔子', meteor: '一颗流星', heart: '烟囱里冒出的心' };
  const TOTAL = Object.keys(SECRETS).length;
  const found = new Set();
  function greet() {
    const d = new Date(), m = d.getMonth() + 1, day = d.getDate();
    if (m === 12 && day === 24) return '平安夜快乐';
    if (m === 12 && day <= 25) return '圣诞快乐';
    if ((m === 12 && day > 25) || (m === 1 && day <= 10)) return '新年快乐';
    return '冬天快乐';
  }

  let token = 0, act = 'boot', energy = 0, taps = 0, wasInside = false;
  let lakeIdx = 0, lakeBusy = false, vstep = 0, vBusy = false, smokeOn = false, pokeT = 0, smokeT = 0, sparkT = 0, hareBusy = false;
  const L = { p: 0, on: false, glyph: 0 };

  /* —— 提示、字幕与小发现的提示条 —— */
  const hintEl = $('hint'), subEl = $('sub'), toastEl = $('toast');
  let hintTimer = 0;
  function hint(text, delay = 0, dur = 0) {
    clearTimeout(hintTimer);
    hintEl.classList.remove('on', 'pulse');
    hintTimer = setTimeout(() => {
      hintEl.textContent = text; hintEl.classList.add('on');
      if (dur) hintTimer = setTimeout(() => hintEl.classList.remove('on'), dur * 1000);
    }, delay * 1000);
  }
  function hideHint() { clearTimeout(hintTimer); hintEl.classList.remove('on', 'pulse'); }
  function pulseHint() { hintEl.classList.remove('pulse'); void hintEl.offsetWidth; hintEl.classList.add('pulse'); }
  let subTimer = 0;
  function sub(text, dur = 4) {
    clearTimeout(subTimer);
    subEl.textContent = text; subEl.classList.add('on');
    subTimer = setTimeout(() => subEl.classList.remove('on'), dur * 1000);
  }
  let toastTimer = 0;
  function discover(k) {
    if (found.has(k)) return;
    found.add(k);
    toastEl.textContent = `✦ 小发现 ${found.size}/${TOTAL} · ${SECRETS[k]}`;
    toastEl.classList.add('on');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => toastEl.classList.remove('on'), 3400);
  }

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
    return { pos: [Lt[0] + side, LY + 5.4, Lt[2] + 15.5], look: [Lt[0] * 0.35, LY + 9, Lt[2] - 42], fov: 55 };
  }
  function hoverPt(k) { const Lt = LK.lanterns[k], side = sidePad(); return [Lt[0] * 0.55 + side * 0.45, LY + 4.4, Lt[2] + 7.5]; }
  function villagePose() {
    const d = Math.max(30, E.fitDist(9.2, 9.5, 55));
    return { pos: [1.5, LY + 6.4, LK.po[2] + d], look: [1.5, LY + 6.2, LK.po[2]], fov: 55 };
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
    S.theme = 0; S.starPower = 0; S.starCall = 0; S.frost = 0; S.letterA = 0; S.tip = null; S.tipGlow = 0;
    S.bloom = 0.5; S.aurora = 0.55; S.giftOpen = 0; S.flash = 0;
    S.ornaments = S.ornaments.filter((o) => o.preset);
    E.cam.user.yaw = E.cam.user.pitch = 0; E.cam.user.zoom = 1; E.cam.user.vy = E.cam.user.vp = 0;
    L.on = false; taps = 0; energy = 0;
    resetLake();
    Art.setLetter({ to: TO, msg: MSG, from: FROM }); Art.drawLetter(0); E.letterChanged();
  }
  function lakeDone() { // 冰湖与小镇都走完了的样子
    for (const i of [8, 9, 10, 11]) S.prog[i] = 1;
    S.lakeVis = 1; S.away = 0; S.constA = 0.6; S.call = -1;
    for (let i = 0; i < 5; i++) { S.lit[i] = 1; S.stars[i] = 1; }
    S.vil.po = 1; S.vil.mailCall = 0; for (let i = 0; i < 4; i++) S.vil.h[i] = 1;
    S.spirit.a = 0; S.env.a = 0;
    lakeIdx = 5; lakeBusy = false; vstep = 3; vBusy = false; smokeOn = true; flights.length = 0;
  }
  function allDone() {
    E.killTweens();
    for (const i of [2, 3, 4, 6, 7]) S.prog[i] = 1;
    S.prog[5] = 1; S.theme = 1; S.starPower = 1; S.bloom = 0.7; S.aurora = 0.95;
    S.frost = 0.76; S.letterA = 1; S.tip = null; S.tipGlow = 0; S.starCall = 0; S.flash = 0;
    L.on = false;
    lakeDone();
    Art.setLetter({ to: TO, msg: MSG, from: FROM }); Art.drawLetter(1); E.letterChanged();
    Sound.setLevel(2);
  }

  async function go(name) {
    const tok = ++token; act = name; S.act = name; document.body.dataset.act = name;
    const alive = () => tok === token;
    hideHint();
    pokeT = S.t;
    $('skipBtn').hidden = !['shake', 'grow', 'enter', 'dive', 'decorate', 'bloom', 'spill', 'lake', 'village', 'letter'].includes(name);
    $('dock').hidden = name !== 'finale';

    if (name === 'intro') {
      E.orbit(shot('far', { yaw: 0.55 })); E.snapCam();
      E.orbit(shot('far', { yaw: 0, k: 0.5 }));
      E.tween(S.prog, 5, 1, 7, E.easeOut, 0.4);
    }

    if (name === 'shake') {
      energy = 0;
      E.orbit(shot('globe'));
      hint((E.COARSE ? '左右拖动，摇一摇水晶球\n（也可以直接摇摇手机）' : '按住左右拖动，摇一摇水晶球') + (KEYS ? '\n（键盘：← →）' : ''), 0.8);
      await E.wait(9); if (!alive()) return;
      pulseHint(); E.shake(0.9); await E.wait(0.45); E.shake(-0.9);
      await E.wait(9); if (!alive()) return;
      go('grow');
    }

    if (name === 'grow') {
      sub('雪花落下来，变成了一棵树', 4.6);
      Sound.grow(); Sound.setLevel(1);
      E.shake(0.4);
      E.gatherSnow(2.6);
      E.tween(S.prog, 7, 1, 1.2, E.easeOut, 0.3);
      E.tween(S.prog, 2, 1, 5.2, E.ease, 0.6);
      E.tween(S.prog, 6, 1, 4.5, E.ease, 1.8);
      E.tween(S.prog, 3, 1, 2.4, E.ease, 4.6);
      E.tween(S, 'aurora', 0.7, 4);
      E.orbit(shot('globe', { fitH: 13.8, fitW: 12.2, yaw: 0.22, k: 1.1 }));
      await E.wait(6.6); if (!alive()) return;
      go('enter');
    }

    if (name === 'enter') {
      E.orbit(shot('globe', { fitH: 14, fitW: 12.4 }));
      hint('点一下水晶球，走进去看看' + (KEYS ? '\n（回车键也可以）' : ''), 0.2);
      await E.wait(9); if (!alive()) return;
      pulseHint();
      await E.wait(8); if (!alive()) return;
      go('dive');
    }

    if (name === 'dive') {
      const end = E.pose(shot('inside'));
      E.path({ pts: [[0, 6.4, 17], [0.4, 6.8, 12.2], end.pos], looks: [[0, 5.2, 0], [0.4, 6, -0.6], end.look], dur: 2.9, fov: 62 });
      Sound.whoosh(2.4, 0.1, 250, 2200);
      await E.wait(3.0); if (!alive()) return;
      go('decorate');
    }

    if (name === 'decorate') {
      taps = 0;
      E.orbit(shot('inside', { free: true }));
      hint('轻点圣诞树，挂上彩球\n每一下都是一个音符 ♪' + (KEYS ? '\n（键盘：空格挂彩球）' : ''), 0.4);
      await E.wait(18); if (!alive()) return;
      callStar();
      await E.wait(25); if (!alive()) return;
      go('bloom');
    }

    if (name === 'bloom') {
      E.tween(S, 'starCall', 0, 0.3);
      Sound.bloom(); Sound.setLevel(2);
      E.tween(S, 'starPower', 1, 2.6, E.ease);
      E.flash(0.32, 1.1);
      E.burst(E.STAR, { n: 46, speed: 4.2, size: 0.55, life: 1.9, names: ['spark4', 'star5', 'glow'], cols: [[1, .95, .8], [1, .82, .92], [1, 1, 1]], front: true });
      E.tween(S, 'bloom', 0.7, 2);
      E.orbit(shot('inside', { yaw: 0.8, pitch: 0.2, k: 0.8 }));
      await E.wait(1.3); if (!alive()) return;
      sub('樱粉色的光，从树底一路开上去', 4);
      E.tween(S, 'theme', 1, 3.8, E.ease);
      E.tween(S.prog, 4, 1, 3, E.ease, 1.4);
      E.tween(S, 'aurora', 0.95, 3);
      for (let i = 0; i < 9; i++) {
        await E.wait(0.42); if (!alive()) return;
        const p = World.onTree(Math.min(0.95, i / 9 + 0.05), Math.random() * 6.28, 1);
        E.burst(p, { n: 8, speed: 1.6, size: 0.4, names: ['glow', 'star5'], cols: [[1, .75, .88], [1, 1, 1]] });
        Sound.chime(0.06);
      }
      await E.wait(1.2); if (!alive()) return;
      go('spill');
    }

    if (name === 'spill') {
      // 树顶落下一粒星光，带着镜头从球的背面穿出玻璃；冰湖从球脚下一圈圈画开
      const sp = S.spirit;
      sp.p = E.toGlobe(E.STAR); sp.a = 0; sp.size = 0.6;
      E.tween(sp, 'a', 1, 0.6); E.tween(sp, 'size', 1, 1.4);
      Sound.star();
      sub('树顶的星星，落下了一粒星光', 3.4);
      const end = stationPose(0);
      E.path({ pts: [[5.2, 12.2, 3.2], [1.6, 10.6, -5.5], [0.2, 4.6, -15.2], end.pos], looks: [[0.6, 11, -1], [0.4, 8.6, -14], [-0.6, 0.5, -48], end.look], dur: 7.6, fov: 55 });
      fly(sp, [[2.4, 10.6, -3.5], [0.6, 7.4, -9.5], [0.2, 4, -15.5], hoverPt(0)], 7.2);
      await E.wait(3.0); if (!alive()) return;
      revealLake(5.5);
      Sound.whoosh(3, 0.06, 300, 1800);
      await E.wait(1.6); if (!alive()) return;
      sub('玻璃外面，是一整片结了冰的湖', 3.4);
      await E.wait(3.6); if (!alive()) return;
      sub('湖的那一头，小邮局的灯还没亮', 3.6);
      await E.wait(2.2); if (!alive()) return;
      go('lake');
    }

    if (name === 'lake') {
      lakeBusy = false;
      if (lakeIdx >= 5) { go('village'); return; }
      S.call = lakeIdx;
      E.rig(Object.assign(stationPose(lakeIdx), { k: 1.1 }));
      if (S.spirit.a < 0.5) { S.spirit.p = hoverPt(lakeIdx); S.spirit.size = 1; E.tween(S.spirit, 'a', 1, 0.6); }
      hint('轻点前面那盏灯笼\n把星光引过去' + (KEYS ? '（空格键）' : ''), 0.6);
      idleLoop(tok, () => lakeBusy, () => hint('轻点下一盏灯笼' + (KEYS ? '（空格键）' : ''), 0), lightNext, 22);
    }

    if (name === 'village') {
      vBusy = false;
      const v = villagePose();
      E.rig({ pos: v.pos, look: v.look, fov: 55, k: 0.5 });
      E.tween(S, 'constA', 0.6, 3);
      if (vstep === 0) {
        E.tween(S.prog, 10, 1, 4.5, E.ease, 0.8);
        if (S.spirit.a < 0.5) { S.spirit.p = hoverPt(4); E.tween(S.spirit, 'a', 1, 0.6); }
        fly(S.spirit, [[2, LY + 5.5, -128], doorPt()], 4.6);
        sub('湖的这一头，是星光邮局', 3.6);
        await E.wait(4.8); if (!alive()) return;
        hint('把星光送进邮局的窗' + (KEYS ? '（空格键）' : ''), 0);
      } else if (vstep === 1) hint(`邮筒里，有一封寄给${TO}的信` + (KEYS ? '（空格键）' : ''), 0.6);
      else if (vstep === 2) hint('轻点信封，把它寄回玻璃球' + (KEYS ? '（空格键）' : ''), 0.6);
      pokeT = S.t;
      idleLoop(tok, () => vBusy, () => { if (vstep === 0) hint('轻点小邮局，把星光送进去', 0); else if (vstep === 1) hint('轻点亮着的邮筒', 0); else hint('轻点信封', 0); }, villageAdvance, 24);
    }

    if (name === 'letter') {
      const end = E.pose(shot('letter'));
      if (S.away > 0.5 || E.cam.pos[2] < -25) {
        // 倒着飞回去：一直望着冰湖、灯笼和小镇，从玻璃球头顶越过，落到球前
        const c = E.cam.pos;
        E.path({ pts: [[c[0], c[1] + 14, c[2] + 6], [0, 24, -70], [0, 27, -24], [0, 18, 20], end.pos], looks: [[0, 2, c[2] - 30], [0, -8, -95], [0, -2, -40], [0, 4, 0], end.look], dur: 8.2, fov: 44 });
        E.tween(S, 'away', 0, 3, E.ease, 4.6);
        E.tween(S.prog, 5, 1, 2.4, E.ease, 6.2);
        E.tween(S, 'constA', 0.6, 2);
        E.tween(S.env, 'a', 0, 0.4);
        await E.wait(1.2); if (!alive()) return;
        sub('信，被寄回了玻璃球', 3.2);
        await E.wait(7.1); if (!alive()) return;
      } else {
        E.path({ pts: [[3, 9.6, 7.5], [1.4, 8.6, 13.8], end.pos], looks: [[0.6, 7, -1], [0.3, 6.2, 0], end.look], dur: 3.6, fov: 44 });
        await E.wait(3.7); if (!alive()) return;
      }
      E.orbit(shot('letter'));
      Art.setLetter({ to: TO, msg: MSG, from: FROM });
      Art.drawLetter(0); E.letterChanged();
      sub('玻璃上起了一层雾……', 2.6);
      Sound.whoosh(1.8, 0.05, 2200, 500);
      await E.tween(S, 'frost', 0.76, 1.8, E.easeOut); if (!alive()) return;
      await E.wait(0.4); if (!alive()) return;
      S.letterA = 1; L.p = 0; L.on = true; L.glyph = -1;
      E.tween(S, 'tipGlow', 0.75, 0.4);
      const dur = 3.2 + Math.min(10, (TO.length + MSG.length + FROM.length) * 0.16);
      await E.tween(L, 'p', 1, dur, (t) => t); if (!alive()) return;
      L.on = false; S.tip = null; E.tween(S, 'tipGlow', 0, 0.5);
      await E.wait(2.6); if (!alive()) return;
      go('finale');
    }

    if (name === 'finale') {
      const wide = S.lakeVis > 0.5, asp = E.size.w / E.size.h;
      E.orbit(shot(wide ? 'finaleWide' : 'finale', wide ? { yaw: asp > 1 ? 0.38 : 0.1 } : {}));
      $('themeBtn').textContent = S.theme > 0.5 ? '换成松绿' : '换成樱粉';
      if (wide) sub(TO === '你' ? `${greet()}！` : `${TO}，${greet()}`, 4.2);
      hint(E.COARSE ? '拖动看看湖面 · 点点灯笼和星空 · 摇手机会下雪' : '拖动看看湖面 · 点点灯笼和星空 · 甩一甩会下雪', 1.6, 7);
    }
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

  function callStar() {
    if (S.starCall > 0 || act !== 'decorate') return;
    E.tween(S, 'starCall', 1, 0.8);
    hint('点亮树顶的星星 ✦' + (KEYS ? '（回车键）' : ''), 0.2);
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
    Sound.lantern(i);
    E.tween(S.prog, 10, LK.trailT(i), 2.4, E.ease);
    lakeIdx = i + 1;
    await E.wait(0.6); if (tok !== token) return;
    E.tween(S.stars, i, 1, 1, E.easeOut); Sound.star();
    if (i >= 1) E.tween(S.prog, 11, LK.constT(i - 1), 1.8, E.ease, 0.1);
    sub(BLESS[i], 4.4);
    await E.wait(1.4); if (tok !== token) return;
    if (lakeIdx < 5) {
      E.rig(Object.assign(stationPose(lakeIdx), { k: 0.9 }));
      fly(sp, [hoverPt(lakeIdx)], 2.2);
      S.call = lakeIdx;
      if (lakeIdx === 1) hint('抬头看看，天上也亮了一颗星', 2.6, 4);
      lakeBusy = false; pokeT = S.t;
    } else {
      await E.wait(1.4); if (tok !== token) return;
      // 五颗星连成一封信：镜头抬头看，补上最后两笔
      const st = stationPose(4);
      E.rig({ pos: st.pos, look: [0, 86, -330], fov: 55, k: 0.8 });
      await E.wait(1.4); if (tok !== token) return;
      E.tween(S.prog, 11, 1, 2.6, E.ease);
      E.tween(S, 'constA', 1, 2.4, E.ease);
      Sound.constellation();
      await E.wait(1.6); if (tok !== token) return;
      sub('五颗星，连成了一封信 ✉', 3.8);
      E.tween(S, 'aurora', 1.05, 3);
      await E.wait(3.4); if (tok !== token) return;
      go('village');
    }
  }

  /* —— 星光邮局 —— */
  function villageAdvance() { if (vstep === 0) deliver(); else if (vstep === 1) openMail(); else if (vstep === 2) sendEnvelope(); }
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
    Sound.warm();
    smokeOn = true;
    await E.wait(1.5); if (tok !== token) return;
    for (let h = 0; h < 4; h++) {
      await E.wait(0.5); if (tok !== token) return;
      E.tween(S.vil.h, h, 1, 0.9, E.easeOut); Sound.chime(0.07);
    }
    sub('暖意一盏传一盏，整个小镇都亮了', 3.8);
    await E.wait(1.6); if (tok !== token) return;
    vstep = 1; E.tween(S.vil, 'mailCall', 1, 0.6);
    vBusy = false; pokeT = S.t;
    hint(`邮筒里，有一封寄给${TO}的信` + (KEYS ? '（空格键）' : ''), 0.6);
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
    Sound.stamp();
    E.burst(en.p, { n: 10, speed: 1.2, size: 0.16, life: 0.9, names: ['spark4'], cols: [[1, .82, .82]], inGlobe: false, front: true });
    sub(`星光邮局 · 寄给${TO}`, 3.8);
    vstep = 2; vBusy = false; pokeT = S.t;
    hint('轻点信封，把它寄回玻璃球' + (KEYS ? '（空格键）' : ''), 1.4);
  }
  async function sendEnvelope() {
    if (act !== 'village' || vBusy || vstep !== 2) return;
    vBusy = true; hideHint();
    const tok = token, en = S.env, p = en.p.slice();
    Sound.whoosh(1.6, 0.08, 400, 3200);
    fly(en, [[p[0], p[1] + 2.5, p[2] + 1], [p[0], p[1] + 9, p[2] + 14]], 1.8);
    E.tween(en, 'size', en.size * 0.4, 1.8); E.tween(en, 'a', 0, 0.6, E.ease, 1.2); E.tween(en, 'rot', 0.5, 1.8);
    vstep = 3;
    await E.wait(1.6); if (tok !== token) return;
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

  /* —— 冰湖和小镇里的小发现 —— */
  function chimneyHeart() {
    const p = chimneyPt();
    E.floater(p, 'heart', { size: 1.6, max: 2.6, v: [0.3, 2.2, 0], inGlobe: false, lake: true, col: [1, .72, .82] });
    for (let k = 0; k < 3; k++) E.floater([p[0] + (Math.random() - 0.5), p[1] - 0.3, p[2]], 'cloud', { size: 1.3 + k * 0.4, max: 2.4, v: [0.4, 1.5 + k * 0.2, 0], inGlobe: false, lake: true, col: [.82, .78, .86], alpha: 0.45 });
    Sound.doorbell();
    discover('heart');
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
    if (S.vil.po > 0.5 && E.hitWorld(x, y, E.PO_B, LK.poH, 0.9, 0)) { chimneyHeart(); return true; }
    const p = E.hitPlane(x, y, LY), c = E.cam.pos;
    const dist = p ? Math.hypot(p[0] - c[0], p[2] - c[2]) : Infinity;
    if (p && dist < 170 && LK.inLake(p[0], p[2])) { E.ripple(p); Sound.ice(); return true; }
    if (dist > 280) {
      E.meteor(x, y); Sound.meteor();
      if (!found.has('meteor')) { discover('meteor'); sub('对着流星，悄悄许了一个愿', 3.2); }
      return true;
    }
    Sound.chime(0.05);
    return true;
  }

  /* —— 水晶球里的互动 —— */
  const KA = ['baubleR', 'baubleB', 'goldstar', 'baubleR', 'baubleB'], KB = ['pearl', 'rose', 'star5', 'bow', 'pearl'];
  function joy(key, dur) {
    if (S.joy[key] > 0) return false;
    S.joy[key] = 0.001;
    E.tween(S.joy, key, 1, dur, (t) => t).then(() => { S.joy[key] = 0; });
    return true;
  }
  function tapProps(x, y) {
    const pr = E.PROPS;
    if (E.hitProp(x, y, pr.cats, 2.2, 1.33)) {
      if (joy('cats', 1.4)) {
        Sound.meow(); discover('cats');
        E.floater([pr.cats[0] + 0.3, pr.cats[1] + 2.4, pr.cats[2]], 'meow', { size: 0.7, max: 1.6, v: [0, 0.8, 0] });
        E.floater([pr.cats[0] + 0.2, pr.cats[1] + 1.9, pr.cats[2]], 'heart', { size: 0.4, max: 1.8, v: [0.3, 1.1, 0] });
      }
      return true;
    }
    if (E.hitProp(x, y, pr.snowman, 3.3, 0.73)) {
      if (joy('snowman', 1.1)) {
        Sound.boop(); discover('snowman');
        E.burst([pr.snowman[0], pr.snowman[1] + 3.2, pr.snowman[2]], { n: 8, speed: 1.4, size: 0.35, names: ['flake', 'glow'], cols: [[.8, .95, 1], [1, 1, 1]] });
      }
      return true;
    }
    if (E.hitProp(x, y, pr.gift, 1.7, 1.15)) {
      if (S.giftOpen < 0.05) {
        Sound.pop(); discover('gift');
        E.tween(S, 'giftOpen', 1, 0.5, (t) => { const c = 1.7; return 1 + (c + 1) * Math.pow(t - 1, 3) + c * Math.pow(t - 1, 2); });
        const top = [pr.gift[0], pr.gift[1] + 1.3, pr.gift[2]];
        E.burst(top, { n: 22, speed: 2.6, up: 2.2, g: 2.4, size: 0.22, life: 1.8, names: ['confetti', 'spark4', 'star5'], cols: [[.95, .25, .3], [1, .85, .4], [.4, .55, 1], [1, 1, 1]] });
        E.tween(S, 'giftOpen', 0, 0.6, E.ease, 3.2);
      }
      return true;
    }
    return false;
  }
  function hang(p) {
    const i = taps % KA.length;
    S.ornaments.push({ p, a: KA[i], b: KB[i], size: 0.5 + Math.random() * 0.12, born: S.t });
    E.burst(p, { n: 10, speed: 1.6, size: 0.28, names: ['spark4', 'glow'], cols: [[1, .9, .6], [1, 1, 1]] });
    E.floater([p[0], p[1] + 0.5, p[2]], 'note', { size: 0.5, col: [1, .93, .7], v: [0.2, 1, 0] });
    Sound.jingle();
    taps++;
    if (taps === 6) callStar();
  }
  function hangRandom() { // 键盘挂彩球：挂在朝向镜头的那一面
    const c = E.cam.pos, yaw = Math.atan2(c[0] - E.T.x, c[2] - E.T.z);
    const th = Math.atan2(Math.cos(yaw), Math.sin(yaw)) + (Math.random() - 0.5) * 1.6;
    hang(World.onTree(0.12 + Math.random() * 0.7, th, 0.92));
  }
  function onTap(x, y) {
    if (act === 'intro' || act === 'boot') return;
    pokeT = S.t;
    if (act === 'enter') {
      if (E.hitGlobe(x, y)) { go('dive'); return; }
      tapProps(x, y) || Sound.chime(0.06);
      return;
    }
    if (act === 'decorate') {
      if (E.nearScreen(x, y, E.STAR, S.starCall ? 60 : 42)) { go('bloom'); return; }
      if (tapProps(x, y)) return;
      const p = E.hitTree(x, y);
      if (p) hang(p); else Sound.chime(0.05);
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
      if (vstep === 2 && envHit(x, y)) { sendEnvelope(); return; }
      if (vBusy) return;
      tapLakeThings(x, y);
      return;
    }
    if (act === 'finale' || act === 'shake' || act === 'grow') {
      if (tapProps(x, y)) return;
      const g = E.hitGlobe(x, y);
      if (g) {
        E.burst(g, { n: 10, speed: 1.4, size: 0.3, names: ['spark4', 'glow'], cols: [[1, .92, .8], [1, .8, .9]], inGlobe: false, front: true });
        E.shake((Math.random() - 0.5) * 0.5);
        Sound.chime(0.1);
      } else if (S.lakeVis > 0.5) tapLakeThings(x, y);
      else {
        const r = E.ray(x, y), p = [r.o[0] + r.d[0] * 40, r.o[1] + r.d[1] * 40, r.o[2] + r.d[2] * 40];
        E.floater(p, 'spark4', { size: 2.2, max: 1.1, v: [-14, -7, 0], inGlobe: false, col: [1, .95, .85] });
        E.burst(p, { n: 6, speed: 2, size: 0.8, names: ['glow'], cols: [[1, .9, .7]], inGlobe: false, front: true });
        Sound.chime(0.08);
      }
    }
  }
  function onDrag(dx, dy) {
    const u = E.cam.user;
    pokeT = S.t;
    if (['intro', 'shake', 'grow', 'enter'].includes(act)) {
      E.shake(dx * 0.006);
      u.yaw -= dx * 0.0012;
      if (S.globe.swirl > 0.5) Sound.tinkle(S.globe.swirl);
      if (act === 'shake') {
        energy += Math.abs(dx) / 650;
        if (energy >= 1) go('grow');
      }
    } else if (act === 'decorate' || act === 'finale') {
      u.yaw -= dx * 0.0058; u.pitch += dy * 0.0035;
    } else if (act === 'lake' || act === 'village') {
      u.yaw -= dx * 0.003; u.pitch += dy * 0.0024;
    }
  }
  function onRelease(vx, vy) {
    const u = E.cam.user;
    if (act === 'decorate' || act === 'finale') {
      u.vy = -vx * 0.0058 * 0.35; u.vp = vy * 0.0035 * 0.2;
      if (act === 'finale' && Math.abs(vx) > 900) { E.shake(Math.sign(vx) * 0.5); Sound.tinkle(1.2); }
    } else if (act === 'lake' || act === 'village') {
      u.vy = -vx * 0.003 * 0.25; u.vp = vy * 0.0024 * 0.15;
    }
  }
  function onDeviceShake(ix, iz, m) {
    if (['dive', 'letter', 'boot', 'spill', 'lake', 'village'].includes(act)) return;
    E.shake(ix, iz);
    Sound.tinkle(m / 10);
    if (act === 'shake') { energy += m / 45; if (energy >= 1) go('grow'); }
  }
  let keyDir = 1;
  function keyShake(d) {
    if (!d) { keyDir = -keyDir; d = keyDir; }
    E.shake(0.55 * d); E.cam.user.yaw -= d * 0.03;
    Sound.tinkle(1);
    energy += 0.2;
    if (energy >= 1) go('grow');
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
    if (L.on) {
      S.tip = Art.drawLetter(L.p); E.letterChanged();
      const g = Math.floor(L.p * 40);
      if (g !== L.glyph) { L.glyph = g; Sound.tick(); }
    }
    for (let i = flights.length - 1; i >= 0; i--) {
      const f = flights[i], k = E.clamp((S.t - f.t0) / f.dur);
      f.obj.p = E.crom(f.pts, f.ez(k));
      if (k >= 1) { flights.splice(i, 1); f.res(); }
    }
    // 小星光拖着一点点光尾；信封飞走时撒一路星屑
    sparkT += dt;
    if (sparkT > (E.REDUCED ? 0.22 : 0.08)) {
      sparkT = 0;
      const sp = S.spirit;
      if (sp.a > 0.3 && (flying(sp) || Math.random() < 0.3)) {
        const gc = E.toGlobe(E.G.c), inG = Math.hypot(sp.p[0] - gc[0], sp.p[1] - gc[1], sp.p[2] - gc[2]) < E.G.r;
        E.burst(sp.p, { n: 1, speed: 0.35, size: 0.24, life: 0.9, names: ['glow'], cols: [[1, .85, .55]], inGlobe: false, lake: !inG });
      }
      if (S.env.a > 0.3 && flying(S.env) && vstep === 3) E.burst(S.env.p, { n: 2, speed: 0.6, size: 0.18, life: 1, names: ['spark4', 'glow'], cols: [[1, .9, .7]], inGlobe: false, front: true });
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
    try { if (window.DeviceMotionEvent && DeviceMotionEvent.requestPermission) DeviceMotionEvent.requestPermission().catch(() => {}); } catch (e) { /* 忽略 */ }
    $('intro').classList.add('gone');
    setTimeout(() => { $('intro').hidden = true; }, 1200);
    go('shake');
  }
  let soundOff = false;
  function setSoundUI() { $('soundBtn').setAttribute('aria-pressed', String(!soundOff)); $('soundBtn').textContent = soundOff ? '声音：关' : '声音：开'; }
  $('soundBtn').addEventListener('click', () => { soundOff = !soundOff; Sound.setMuted(soundOff); setSoundUI(); });
  $('startBtn').addEventListener('click', startShow);
  $('skipBtn').addEventListener('click', () => { allDone(); go('finale'); });
  $('replayBtn').addEventListener('click', () => { closeOverlays(); resetWorld(); Sound.setLevel(0); go('shake'); });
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
      hideHint();
      const shotCv = await E.snapshot();
      await Art.fontsReady(TO + MSG + FROM + Object.values(SECRETS).join('') + '致这个冬天里你还找到了玻璃球藏着个小秘密下次再来找找星光邮局冬' + greet());
      const card = Art.postcard({ shot: shotCv, to: TO, msg: MSG, from: FROM, found: [...found].map((k) => SECRETS[k]), total: TOTAL, greet: greet() });
      const url = await new Promise((res) => {
        if (card.toBlob) card.toBlob((b) => res(b ? URL.createObjectURL(b) : card.toDataURL('image/jpeg', 0.9)), 'image/jpeg', 0.92);
        else res(card.toDataURL('image/jpeg', 0.9));
      });
      if (keepURL && keepURL.startsWith('blob:')) URL.revokeObjectURL(keepURL);
      keepURL = url;
      $('keepImg').src = url; $('keepImg').alt = `明信片：致 ${TO}。${MSG}${FROM ? ' —— ' + FROM : ''}`;
      $('keepSave').href = url;
      keepEl.hidden = false; $('keepSave').focus();
      Sound.stamp();
    } catch (e) { console.error(e); }
    btn.textContent = label; keepBusy = false;
  });
  $('keepClose').addEventListener('click', closeOverlays);
  keepEl.addEventListener('click', (e) => { if (e.target === keepEl) closeOverlays(); });

  /* —— 键盘：每一幕的主要操作都能用键盘完成 —— */
  addEventListener('keydown', (e) => {
    if (e.altKey || e.ctrlKey || e.metaKey) return;
    if (!panel.hidden || !keepEl.hidden) { if (e.key === 'Escape') { e.preventDefault(); closeOverlays(); } return; }
    const tag = e.target && e.target.tagName;
    if (tag === 'INPUT' || tag === 'TEXTAREA') return;
    const k = e.key, prim = k === ' ' || k === 'Enter' || k === 'Spacebar';
    if (prim && (tag === 'BUTTON' || tag === 'A')) return; // 焦点在按钮上时让按钮自己响应
    const turn = k === 'ArrowLeft' ? 1 : k === 'ArrowRight' ? -1 : 0;
    let used = true;
    if (act === 'intro' && prim) startShow();
    else if (act === 'shake' && (prim || turn)) keyShake(-turn);
    else if (act === 'enter' && prim) go('dive');
    else if (act === 'decorate' && k === 'Enter' && (taps >= 1 || S.starCall > 0)) go('bloom');
    else if (act === 'decorate' && prim) hangRandom();
    else if ((act === 'decorate' || act === 'finale') && turn) E.cam.user.vy += turn * 0.9;
    else if (act === 'lake' && (prim || k === 'ArrowUp')) lightNext();
    else if (act === 'village' && prim) villageAdvance();
    else if (act === 'finale' && k === ' ') { E.shake((Math.random() - 0.5) * 0.9); Sound.tinkle(1.2); }
    else used = false;
    if (used) { e.preventDefault(); pokeT = S.t; }
  });

  /* —— 启动 —— */
  if (P.get('to')) { $('forLine').textContent = `给 ${TO}`; $('forLine').hidden = false; }
  setSoundUI();
  Art.setPersona({ to: TO, from: FROM });
  Art.fontsReady(TO + MSG + FROM + '喵～').then(async () => {
    const ok = await E.start($('stage'), update);
    if (!ok) { $('nogl').hidden = false; $('intro').hidden = true; return; }
    E.setHandlers({ tap: onTap, drag: onDrag, release: onRelease, deviceShake: onDeviceShake });
    resetWorld();
    document.body.classList.add('ready');
    const scene = P.get('scene');
    const SCENES = ['shake', 'grow', 'enter', 'decorate', 'bloom', 'spill', 'lake', 'village', 'letter', 'finale'];
    if (scene && SCENES.includes(scene)) {
      $('intro').hidden = true;
      Sound.setLevel(2);
      S.prog[5] = 1;
      if (['enter', 'decorate', 'bloom', 'spill', 'lake', 'village', 'letter'].includes(scene)) { for (const i of [2, 3, 6, 7]) S.prog[i] = 1; }
      if (['spill', 'lake', 'village', 'letter'].includes(scene)) { S.prog[3] = S.prog[4] = 1; S.theme = 1; S.starPower = 1; S.bloom = 0.7; S.aurora = 0.95; }
      if (scene === 'finale') allDone();
      if (scene === 'lake' || scene === 'village') {
        revealLake(0);
        if (scene === 'village') {
          for (let i = 0; i < 5; i++) { S.lit[i] = 1; S.stars[i] = 1; }
          S.prog[10] = LK.trailT(4); S.prog[11] = 1; S.constA = 0.6; lakeIdx = 5;
          const v = villagePose(); E.rig(v); S.spirit.p = hoverPt(4);
        } else { E.rig(stationPose(0)); S.spirit.p = hoverPt(0); }
        S.spirit.a = 1;
        E.snapCam();
      } else if (scene === 'decorate' || scene === 'bloom') { E.orbit(shot('inside')); E.snapCam(); wasInside = true; }
      else if (scene === 'letter' || scene === 'spill') { E.orbit(shot('inside', { yaw: 0.8, pitch: 0.2 })); E.snapCam(); wasInside = true; }
      else { E.orbit(shot(scene === 'finale' ? 'finaleWide' : 'globe')); E.snapCam(); }
      go(scene);
    } else {
      go('intro');
      $('startBtn').focus({ preventScroll: true });
    }
  });
})();
