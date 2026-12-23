// 第 028 層嵌在 The Seed 的外殼頁裡時（網址有 ?shell=），從第一個畫面就是對的樣子：手機一開始就是手機的排法，蓋好之前只有
// 載入畫面與進度（樣式在 style.css 的 body.seed-boot）。直接打開這一層時，這支什麼都不做。
// 放在 <body> 的最前面、一般的 script：要在瀏覽器畫出任何東西之前跑完。
// AI-assisted；第 28 層原作者：@clktease。human_reviewed: false
(function () {
  if (!new URLSearchParams(location.search).get('shell')) return;
  var body = document.body, index = body.dataset.page !== 'boss';
  body.classList.add('in-shell', 'seed-boot');
  if (index && matchMedia('(hover: none) and (pointer: coarse)').matches) body.classList.add('pocket');
  function link(rel, href, more) { var l = document.createElement('link'); l.rel = rel; l.href = href; for (var k in more) l.setAttribute(k, more[k]); document.head.appendChild(l); }
  link('stylesheet', './seed-link.css');
  ['./seed-lite.js', './npc-bodies.js', './seed-link.js', './seed-screen.js', '../../shared/seed-port/scene-port.js'].forEach(function (u) { link('modulepreload', u); });
  // 蓋場景之前就用得到、或蓋好馬上要用的大檔案：程式還在下載時先開始拿（網址要和之後讀的一字不差）
  if (index) ['./models/npc-bodies.bin', '../floor-001/models/player_swordsman.glb?v=18', '../floor-001/models/weapon_straight_sword.glb?v=18', '../floor-001/textures/pbr/aincrad_sky_1k.hdr', './models/north-cliff.glb']
    .forEach(function (u) { link('preload', u, { as: 'fetch', crossorigin: 'anonymous' }); });
  // （interactive：整頁都解析好了，程式還沒開始跑）
  document.addEventListener('readystatechange', function once() {
    document.removeEventListener('readystatechange', once);
    var box = document.getElementById('loading');
    box.textContent = '下載第 28 層……';
    // 收掉「載入中」就是蓋好了。一直沒好（網路斷了、哪裡出錯）就說出來，不露出沒蓋好的畫面；之後蓋好了照樣打開
    var done = function () { body.classList.remove('seed-boot'); };
    new MutationObserver(function (_, o) { if (box.classList.contains('hide')) { o.disconnect(); done(); } }).observe(box, { attributes: true, attributeFilter: ['class'] });
    setTimeout(function () { if (body.classList.contains('seed-boot')) box.textContent = '還沒有載入完成。可以再等一下，或重新整理這一頁；下面的文字版照常。'; }, 90000);
  });
}());
