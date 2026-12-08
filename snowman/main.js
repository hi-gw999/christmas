/* main.js —— 读取链接参数、片头与控件、写信生成专属链接、启动放映
   链接参数：?to=收信人&from=署名&msg=正文（调试用：&scene=build|letter|storm|stars|window|finale 直接跳到某一幕） */
(() => {
  'use strict';
  const $ = (id) => document.getElementById(id);
  const DEFAULT_MSG = '愿你的冬天有热可可和暖气片，愿你许下的心愿都被雪人听见。圣诞快乐，新的一年也要闪闪发光。';
  const clean = (s, n) => Array.from((s || '').replace(/\s+/g, ' ').trim()).slice(0, n).join('');

  let qs;
  try { qs = new URLSearchParams(location.search); } catch (e) { qs = new URLSearchParams(''); }
  E.data.to = clean(qs.get('to'), 10) || '亲爱的你';
  E.data.from = clean(qs.get('from'), 12) || '一个记挂你的人';
  E.data.msg = clean(qs.get('msg'), 120) || DEFAULT_MSG;

  /* 中文书信落款：日期用汉字写 */
  const now = new Date();
  E.data.year = now.getMonth() === 0 ? now.getFullYear() - 1 : now.getFullYear();
  function cnDate(y, m, d) {
    const D = ['〇', '一', '二', '三', '四', '五', '六', '七', '八', '九', '十'];
    const n2 = (n) => (n <= 10 ? D[n] : n < 20 ? '十' + D[n - 10] : D[Math.floor(n / 10)] + '十' + (n % 10 ? D[n % 10] : ''));
    return String(y).split('').map((c) => D[+c]).join('') + '年' + n2(m) + '月' + n2(d) + '日';
  }
  $('lTo').textContent = E.data.to;
  $('lFrom').textContent = E.data.from;
  $('lMsg').textContent = E.data.msg;
  $('lDate').textContent = cnDate(E.data.year, 12, 24) + ' 平安夜';
  if (qs.get('to')) {
    const d = $('dedication');
    d.textContent = '本片献给 ' + E.data.to;
    d.hidden = false;
  }

  /* ---------- 片头与放映控件 ---------- */
  $('playBtn').addEventListener('click', () => {
    E.Au.init();
    $('titleScreen').classList.add('gone');
    E.go('build');
  });
  const muteBtn = $('muteBtn');
  muteBtn.addEventListener('click', () => {
    const on = !E.Au.muted;
    E.Au.mute(on);
    muteBtn.setAttribute('aria-pressed', String(on));
    muteBtn.textContent = on ? '声音：关' : '声音：开';
  });
  $('skipBtn').addEventListener('click', () => E.next());
  $('replayBtn').addEventListener('click', () => E.go('build'));

  /* ---------- 写一封信，生成专属链接 ---------- */
  const composer = $('composer');
  $('writeBtn').addEventListener('click', () => {
    $('cTo').value = '';
    $('cFrom').value = '';
    $('cMsg').value = DEFAULT_MSG;
    $('linkBox').hidden = true;
    composer.hidden = false;
    $('cTo').focus();
  });
  $('cClose').addEventListener('click', () => { composer.hidden = true; });
  $('composerForm').addEventListener('submit', (e) => {
    e.preventDefault();
    const to = clean($('cTo').value, 10), from = clean($('cFrom').value, 12), msg = clean($('cMsg').value, 120);
    if (!to) { E.toast('先写上收信人吧'); $('cTo').focus(); return; }
    const p = new URLSearchParams();
    p.set('to', to);
    if (from) p.set('from', from);
    if (msg && msg !== DEFAULT_MSG) p.set('msg', msg);
    const url = location.href.split(/[?#]/)[0] + '?' + p.toString();
    $('cLink').value = url;
    $('cPreview').href = url;
    $('linkBox').hidden = false;
    if (location.protocol === 'file:') E.toast('现在是本地文件，这个链接只能在本机打开；放到网上后再生成，就能发给别人了', 4800);
    else E.toast('专属链接已生成');
  });
  $('cCopy').addEventListener('click', () => {
    const v = $('cLink').value;
    const ok = () => E.toast('链接已复制，发给 TA 吧');
    const fallback = () => { $('cLink').select(); E.toast('已选中链接，按 Ctrl+C 或长按复制'); };
    try {
      if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(v).then(ok, fallback);
      else fallback();
    } catch (err) { fallback(); }
  });

  /* ---------- 启动 ---------- */
  const jump = qs.get('scene');
  const begin = () => {
    if (jump && E.ORDER.indexOf(jump) > 0) {
      $('titleScreen').classList.add('gone');
      E.start(jump);
    } else E.start('title');
  };
  Promise.race([Art.ready, new Promise((r) => setTimeout(r, 3000))]).then(begin);
})();
