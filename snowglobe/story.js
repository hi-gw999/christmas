'use strict';
/* story.js —— 剧情与界面：
   片头 → ①摇一摇（雪花聚成树）→ ②走进水晶球 → ③点树挂彩球（每下一个《铃儿响叮当》的音）→ ④点亮星星（绿→粉）
   → ⑤退出玻璃、起雾、雾上写字 → 终幕自由欣赏。调试：?scene=shake|grow|enter|decorate|bloom|letter|finale */

(() => {
  const S = E.S, P = E.PARAM, $ = (id) => document.getElementById(id);
  const clean = (v, n) => (v || '').replace(/\s+/g, ' ').trim().slice(0, n);
  const TO = clean(P.get('to'), 16) || '你';
  const FROM = clean(P.get('from'), 16);
  const MSG = clean(P.get('msg'), 60) || '愿你的冬天有光，也有人陪';

  const SHOT = {
    far: { target: [0, 3.2, 0], fitH: 16.6, fitW: 14.6, pitch: 0.1, fov: 46 },
    globe: { target: [0, 3.9, 0], fitH: 14.6, fitW: 13, pitch: 0.12, fov: 46 },
    inside: { target: [0.6, 6.4, -1], fitH: 6.4, fitW: 4.8, pitch: 0.06, fov: 62, inside: true },
    letter: { target: [0, 5.2, 0], fitH: 12.4, fitW: 12.2, pitch: 0.05, fov: 44 },
    finale: { target: [0, 3.2, 0], fitH: 16, fitW: 13.6, pitch: 0.08, fov: 46, free: true },
  };
  const shot = (k, o = {}) => Object.assign({}, SHOT[k], o);

  let token = 0, act = 'boot', energy = 0, taps = 0, wasInside = false;
  const L = { p: 0, on: false, glyph: 0 };

  /* —— 提示与字幕 —— */
  const hintEl = $('hint'), subEl = $('sub');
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

  /* —— 幕 —— */
  function resetWorld() {
    E.killTweens();
    for (const i of [2, 3, 4, 6, 7]) S.prog[i] = 0;
    S.prog[0] = S.prog[1] = 1;
    S.theme = 0; S.starPower = 0; S.starCall = 0; S.frost = 0; S.letterA = 0; S.tip = null; S.tipGlow = 0;
    S.bloom = 0.5; S.aurora = 0.55; S.giftOpen = 0; S.flash = 0;
    S.ornaments = S.ornaments.filter((o) => o.preset);
    E.cam.user.yaw = E.cam.user.pitch = 0; E.cam.user.zoom = 1; E.cam.user.vy = E.cam.user.vp = 0;
    L.on = false; taps = 0; energy = 0;
    Art.setLetter({ to: TO, msg: MSG, from: FROM }); Art.drawLetter(0); E.letterChanged();
  }
  function allDone() {
    for (const i of [2, 3, 4, 6, 7]) S.prog[i] = 1;
    S.prog[5] = 1; S.theme = 1; S.starPower = 1; S.bloom = 0.7; S.aurora = 0.95;
    S.frost = 0.76; S.letterA = 1; S.tip = null; S.tipGlow = 0; S.starCall = 0;
    Art.setLetter({ to: TO, msg: MSG, from: FROM }); Art.drawLetter(1); E.letterChanged();
    Sound.setLevel(2);
  }

  async function go(name) {
    const tok = ++token; act = name; S.act = name; document.body.dataset.act = name;
    const alive = () => tok === token;
    hideHint();
    $('skipBtn').hidden = !['shake', 'grow', 'enter', 'dive', 'decorate', 'bloom', 'letter'].includes(name);
    $('dock').hidden = name !== 'finale';

    if (name === 'intro') {
      E.orbit(shot('far', { yaw: 0.55 })); E.snapCam();
      E.orbit(shot('far', { yaw: 0, k: 0.5 }));
      E.tween(S.prog, 5, 1, 7, E.easeOut, 0.4);
    }

    if (name === 'shake') {
      energy = 0;
      E.orbit(shot('globe'));
      hint(E.COARSE ? '左右拖动，摇一摇水晶球\n（也可以直接摇摇手机）' : '按住左右拖动，摇一摇水晶球', 0.8);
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
      hint('点一下水晶球，走进去看看', 0.2);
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
      hint('轻点圣诞树，挂上彩球\n每一下都是一个音符 ♪', 0.4);
      await E.wait(18); if (!alive()) return;
      callStar();
      await E.wait(25); if (!alive()) return;
      go('bloom');
    }

    if (name === 'bloom') {
      E.tween(S, 'starCall', 0, 0.3);
      Sound.bloom(); Sound.setLevel(2);
      E.tween(S, 'starPower', 1, 2.6, E.ease);
      S.flash = 0.32; E.tween(S, 'flash', 0, 1.1, E.easeOut);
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
      go('letter');
    }

    if (name === 'letter') {
      const end = E.pose(shot('letter'));
      E.path({ pts: [[3, 9.6, 7.5], [1.4, 8.6, 13.8], end.pos], looks: [[0.6, 7, -1], [0.3, 6.2, 0], end.look], dur: 3.6, fov: 44 });
      await E.wait(3.7); if (!alive()) return;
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
      E.orbit(shot('finale'));
      $('themeBtn').textContent = S.theme > 0.5 ? '换成松绿' : '换成樱粉';
      hint(E.COARSE ? '拖动旋转 · 点点水晶球 · 摇手机会下雪' : '拖动旋转 · 点点水晶球 · 甩一甩会下雪', 1.2, 7);
    }
  }

  function callStar() {
    if (S.starCall > 0 || act !== 'decorate') return;
    E.tween(S, 'starCall', 1, 0.8);
    hint('点亮树顶的星星 ✦', 0.2);
  }

  /* —— 互动 —— */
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
        Sound.meow();
        E.floater([pr.cats[0] + 0.3, pr.cats[1] + 2.4, pr.cats[2]], 'meow', { size: 0.7, max: 1.6, v: [0, 0.8, 0] });
        E.floater([pr.cats[0] + 0.2, pr.cats[1] + 1.9, pr.cats[2]], 'heart', { size: 0.4, max: 1.8, v: [0.3, 1.1, 0] });
      }
      return true;
    }
    if (E.hitProp(x, y, pr.snowman, 3.3, 0.73)) {
      if (joy('snowman', 1.1)) {
        Sound.boop();
        E.burst([pr.snowman[0], pr.snowman[1] + 3.2, pr.snowman[2]], { n: 8, speed: 1.4, size: 0.35, names: ['flake', 'glow'], cols: [[.8, .95, 1], [1, 1, 1]] });
      }
      return true;
    }
    if (E.hitProp(x, y, pr.gift, 1.7, 1.15)) {
      if (S.giftOpen < 0.05) {
        Sound.pop();
        E.tween(S, 'giftOpen', 1, 0.5, (t) => { const c = 1.7; return 1 + (c + 1) * Math.pow(t - 1, 3) + c * Math.pow(t - 1, 2); });
        const top = [pr.gift[0], pr.gift[1] + 1.3, pr.gift[2]];
        E.burst(top, { n: 22, speed: 2.6, up: 2.2, g: 2.4, size: 0.22, life: 1.8, names: ['confetti', 'spark4', 'star5'], cols: [[.95, .25, .3], [1, .85, .4], [.4, .55, 1], [1, 1, 1]] });
        E.tween(S, 'giftOpen', 0, 0.6, E.ease, 3.2);
      }
      return true;
    }
    return false;
  }
  function onTap(x, y) {
    if (act === 'intro' || act === 'boot') return;
    if (act === 'enter') {
      if (E.hitGlobe(x, y)) { go('dive'); return; }
      tapProps(x, y) || Sound.chime(0.06);
      return;
    }
    if (act === 'decorate') {
      if (E.nearScreen(x, y, E.STAR, S.starCall ? 60 : 42)) { go('bloom'); return; }
      if (tapProps(x, y)) return;
      const p = E.hitTree(x, y);
      if (p) {
        const i = taps % KA.length;
        S.ornaments.push({ p, a: KA[i], b: KB[i], size: 0.5 + Math.random() * 0.12, born: S.t });
        E.burst(p, { n: 10, speed: 1.6, size: 0.28, names: ['spark4', 'glow'], cols: [[1, .9, .6], [1, 1, 1]] });
        E.floater([p[0], p[1] + 0.5, p[2]], 'note', { size: 0.5, col: [1, .93, .7], v: [0.2, 1, 0] });
        Sound.jingle();
        taps++;
        if (taps === 6) callStar();
      } else Sound.chime(0.05);
      return;
    }
    if (act === 'finale' || act === 'shake' || act === 'grow') {
      if (tapProps(x, y)) return;
      const g = E.hitGlobe(x, y);
      if (g) {
        E.burst(g, { n: 10, speed: 1.4, size: 0.3, names: ['spark4', 'glow'], cols: [[1, .92, .8], [1, .8, .9]], inGlobe: false, front: true });
        E.shake((Math.random() - 0.5) * 0.5);
        Sound.chime(0.1);
      } else {
        const r = E.ray(x, y), p = [r.o[0] + r.d[0] * 40, r.o[1] + r.d[1] * 40, r.o[2] + r.d[2] * 40];
        E.floater(p, 'spark4', { size: 2.2, max: 1.1, v: [-14, -7, 0], inGlobe: false, col: [1, .95, .85] });
        E.burst(p, { n: 6, speed: 2, size: 0.8, names: ['glow'], cols: [[1, .9, .7]], inGlobe: false, front: true });
        Sound.chime(0.08);
      }
    }
  }
  function onDrag(dx, dy, vx) {
    const u = E.cam.user;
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
    }
  }
  function onRelease(vx, vy) {
    const u = E.cam.user;
    if (act === 'decorate' || act === 'finale') {
      u.vy = -vx * 0.0058 * 0.35; u.vp = vy * 0.0035 * 0.2;
      if (act === 'finale' && Math.abs(vx) > 900) { E.shake(Math.sign(vx) * 0.5); Sound.tinkle(1.2); }
    }
  }
  function onDeviceShake(ix, iz, m) {
    if (['dive', 'letter', 'boot'].includes(act)) return;
    E.shake(ix, iz);
    Sound.tinkle(m / 10);
    if (act === 'shake') { energy += m / 45; if (energy >= 1) go('grow'); }
  }

  /* —— 每帧 —— */
  function update() {
    const c = E.cam.pos, d = Math.hypot(c[0] - E.G.c[0], c[1] - E.G.c[1], c[2] - E.G.c[2]);
    const inside = d < E.G.r;
    if (inside !== wasInside && S.act !== 'boot') {
      wasInside = inside;
      S.flash = Math.max(S.flash, 0.45); E.tween(S, 'flash', 0, 0.7, E.easeOut);
      Sound.glass();
    }
    if (L.on) {
      S.tip = Art.drawLetter(L.p); E.letterChanged();
      const g = Math.floor(L.p * 40);
      if (g !== L.glyph) { L.glyph = g; Sound.tick(); }
    }
  }

  /* —— 界面按钮 —— */
  function startShow() {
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
  $('replayBtn').addEventListener('click', () => { resetWorld(); Sound.setLevel(0); go('shake'); });
  $('themeBtn').addEventListener('click', () => {
    const to = S.theme > 0.5 ? 0 : 1;
    E.tween(S, 'theme', to, 3.4, E.ease);
    $('themeBtn').textContent = to ? '换成松绿' : '换成樱粉';
    Sound.grow();
  });

  /* —— 写给 TA：生成专属链接 —— */
  const panel = $('panel');
  $('sendBtn').addEventListener('click', () => {
    $('fTo').value = P.get('to') || ''; $('fFrom').value = FROM; $('fMsg').value = P.get('msg') || '';
    makeLink(); panel.hidden = false; $('fTo').focus();
  });
  $('closePanel').addEventListener('click', () => { panel.hidden = true; });
  panel.addEventListener('click', (e) => { if (e.target === panel) panel.hidden = true; });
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

  /* —— 启动 —— */
  if (P.get('to')) { $('forLine').textContent = `给 ${TO}`; $('forLine').hidden = false; }
  setSoundUI();
  Art.fontsReady(TO + MSG + FROM + '喵～').then(async () => {
    const ok = await E.start($('stage'), update);
    if (!ok) { $('nogl').hidden = false; $('intro').hidden = true; return; }
    E.setHandlers({ tap: onTap, drag: onDrag, release: onRelease, deviceShake: onDeviceShake });
    resetWorld();
    document.body.classList.add('ready');
    const scene = P.get('scene');
    if (scene && ['shake', 'grow', 'enter', 'decorate', 'bloom', 'letter', 'finale'].includes(scene)) {
      $('intro').hidden = true;
      S.prog[5] = 1;
      if (['enter', 'decorate', 'bloom', 'letter'].includes(scene)) { for (const i of [2, 3, 6, 7]) S.prog[i] = 1; }
      if (scene === 'letter') { S.prog[3] = S.prog[4] = 1; S.theme = 1; S.starPower = 1; S.bloom = 0.7; S.aurora = 0.95; }
      if (scene === 'finale') allDone();
      if (scene === 'decorate' || scene === 'bloom') { E.orbit(shot('inside')); E.snapCam(); wasInside = true; }
      else if (scene === 'letter') { E.orbit(shot('inside', { yaw: 0.8, pitch: 0.2 })); E.snapCam(); wasInside = true; }
      else { E.orbit(shot(scene === 'finale' ? 'finale' : 'globe')); E.snapCam(); }
      go(scene);
    } else go('intro');
  });
})();
