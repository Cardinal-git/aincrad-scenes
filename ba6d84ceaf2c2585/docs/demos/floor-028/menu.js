// 第 028 層「狼之原」：選單對話框（左側圓鈕列＋面板），照第 1 層 town-ui.js 的結構與樣式重做。
// AI-assisted（Claude），human_curator: @clktease。
// 樣式來自 ../floor-001/interface.css（index.html 以 <link> 引用）；技能頁直接用第 1 層的 createPractice。
// 用與 town-ui.js 相同的 URL（含 ?v=）import，確保與 palette.js 共用同一份模組實例（快捷欄配置才會同步）。
import { LANG, LANGS, LANG_NAME, setLang } from './i18n.js';
import { QUALITY, QUALITIES, QUALITY_NAMES, needsReload, setQuality } from './quality.js';
import { createPractice } from '../floor-001/practice.js?v=2';

const $ = (id) => document.getElementById(id);
// 圖示路徑（與第 1 層選單同一套線條語彙）
const paths = {
  seal: 'M12 1 20 12 12 23 4 12Z M12 7 15 12 12 17 9 12Z M1 12h5m12 0h5',
  profile: 'M12 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8ZM4 21v-2c0-7 16-7 16 0v2',
  skills: 'M14 2 4 14h7l-1 8 10-13h-7Z',
  journal: 'M5 3h14v18H5zM9 3v18M12 8h4m-4 4h4',
  settings: 'M4 6h3m4 0h9M4 12h9m4 0h3M4 18h3m4 0h9M7 4h4v4H7zM13 10h4v4h-4zM7 16h4v4H7z',
  wind: 'M3 8h11a3 3 0 1 0-3-3M3 12h16a3 3 0 1 1-3 3M3 16h8',
  close: 'M6 6l12 12M18 6 6 18',
  check: 'M4 12l5 5L20 6',
  next: 'm9 5 7 7-7 7',
  tower: 'M3 20h18M5 16h14L16 6H8zM12 2v4M4 11h16M9 20v-4m6 4v-4',
  bag: 'M8 7V5a4 4 0 0 1 8 0v2M5 7h14l1 14H4ZM9 12h6',
  map: 'M3 6l6-3 6 3 6-3v15l-6 3-6-3-6 3ZM9 3v15m6-12v15'
};
export const icon = (k) => `<svg aria-hidden="true" viewBox="0 0 24 24"><path d="${paths[k]}"/></svg>`;

// 快捷鍵（照第 1 層 town-ui.js 的做法：同一頁再按一次就關）；地圖不是選單頁，而是全畫面大地圖（M）
const HOTKEYS = { KeyB: 'bag', KeyK: 'skills', KeyJ: 'journal', KeyI: 'profile', KeyM: 'map' };
const tabs = {
  profile: ['角色', 'STATUS'], bag: ['背包', 'ITEMS'], map: ['地圖', 'MAP'], skills: ['技能', 'SKILLS'], journal: ['說明', 'GUIDE'], settings: ['設定', 'SYSTEM']
};

/**
 * opts: { play(action), motion(), status() → {name, lv, hp, maxHp, scent, kills, downs, surface, combat},
 *         prefs: {muted}, onToggle(key), onDemo(id), onRestart(), onBlock(bool),
 *         bag() → {weapon, mats, gear, buffs}（背包頁）, onBag(action) → 提示字串, onMap()（開大地圖） }
 */
export function createMenu(opts) {
  const sheet = $('window'), ask = $('confirm');
  let page = null, lastFocus = null, afterYes = null;
  const practice = createPractice(opts.play, opts.motion, question, (id) => { close(); opts.onDemo(id); });

  const row = (action, name, sub = '', mark = 'next') =>
    `<button class="row" data-action="${action}"><span>${name}${sub ? `<small>${sub}</small>` : ''}</span>${icon(mark)}</button>`;
  const toggle = (k, title, on) =>
    `<button class="row" role="switch" aria-checked="${on}" data-action="toggle-${k}">${title}<i class="switch"></i></button>`;

  function content(id) {
    const st = opts.status();
    if (id === 'profile') {
      const hpPct = Math.round(st.hp / st.maxHp * 100);
      return `<div class="label">LEVEL　${st.lv}　/　建議 Lv.42–46</div>
        <h3>${st.name}</h3>
        <div class="meter"><b style="width:${hpPct}%"></b></div>HP　${Math.round(st.hp)} / ${st.maxHp}
        <div class="meter xp"><b style="width:${Math.round(st.scent)}%"></b></div>嗅跡　${Math.round(st.scent)} / 100
        <p>${st.surface}　·　${st.combat ? '戰鬥中（+3/s）' : '非戰鬥'}　·　擊倒血狼 ${st.kills}　·　倒下 ${st.downs}</p>
        ${row('skills', '技能配置', '水平斬／斜斬／垂直斬登錄到快捷欄', 'skills')}
        ${row('journal', '狼之原守則', '氣味、風向、戰鬥與暴風雨', 'journal')}`;
    }
    if (id === 'bag') {
      const b = opts.bag();
      const chip = (on) => `<em class="bag-chip${on ? ' on' : ''}">${on ? '裝備中' : '未裝備'}</em>`;
      const w = b.weapon;
      const wpn = w.crafted
        ? `<button class="row" role="switch" aria-checked="${w.equipped}" data-action="bag-sword"><span>${w.equipped ? w.name : '直劍'}<small>${w.equipped ? w.note : `已鍛造「${w.name}」，點一下換上`}</small></span>${chip(true)}</button>`
        : `<p class="bag-line"><b>直劍</b><small>${w.hint}</small></p>`;
      const mats = b.mats.map((m) => `<div class="bag-mat"><i style="background:${m.color}"></i><span>${m.name}</span><b>${m.n}</b>${m.need ? `<small>${Math.min(m.n, m.need)}/${m.need}</small>` : ''}${m.stash ? `<small>寄物箱 ${m.stash}</small>` : ''}</div>`).join('');
      const gear = b.gear.length
        ? b.gear.map((g) => `<button class="row" role="switch" aria-checked="${g.worn}" data-action="bag-wear-${g.k}"><span>${g.name}<small>${g.note}</small></span>${chip(g.worn)}</button>`).join('')
        : '<p class="bag-line"><small>還沒有防具。素材可以到黑鋼甲冑找薇拉換（F）。</small></p>';
      return `<div class="label">武器</div>${wpn}
        <div class="label">素材${b.need ? `<small>　逆鬃需求 ${b.need}</small>` : ''}</div><div class="bag-mats">${mats}</div>
        <div class="label">防具</div>${gear}
        ${b.buffs.length ? `<div class="label">效果中</div><p class="bag-line">${b.buffs.join('　·　')}</p>` : ''}
        <p class="bag-line" id="bagMsg"><small>B 開關背包・M 開地圖。寄物箱在旅店房間裡。</small></p>`;
    }
    if (id === 'skills') return practice.markup();
    if (id === 'journal') {
      return `<h3>移動與視角</h3><p>WASD 移動，Shift 奔跑。拖曳轉動視角，滾輪縮放。B 背包，M 地圖（或點小地圖），I 角色，K 技能，J 本頁，N 靜音。</p>
        <h3>攻擊</h3><p>滑鼠左鍵（點一下，不拖曳）揮劍＝普通斬。技能欄預設 1、2、3：水平斬（170° 橫掃）、斜斬（強擊退）、垂直斬（直劈、擊倒 2 秒）。按 K 開啟本頁的技能配置，點欄位登錄，下拉選單改鍵；設定與第 1 層共用。</p>
        <h3>氣味的代價</h3><p>戰鬥中（最近 5 秒內打中或被咬）每秒 +3 氣味，取代走路的累積；每損失 10% 最大 HP 再 +10。打得越久，上風處的狼群越容易循跡而來。</p>
        <h3>觸控</h3><p>${opts.prefs.left == null ? '左半邊拖動行走，右半邊點一下揮劍、拖曳轉向。點技能圖示發動，長按管理。' : '一手拖曳走路，推到底是跑；另一手按技能鈕，空白處拖曳轉鏡頭。攻擊按著不放會連續揮劍。設定裡可以左右對調。'}</p>`;
    }
    if (id === 'settings') {
      return `<div class="row lang" data-i18n-skip><span>🌐 語言 Language</span><span class="langs">${LANGS.map((l) =>
          `<button data-action="lang-${l}" aria-pressed="${l === LANG}" lang="${l === 'zh' ? 'zh-Hant' : l}">${LANG_NAME[l]}</button>`).join('')}</span></div>
        <div class="row lang"><span>🖥 畫質</span><span class="langs">${QUALITIES.map((q) =>
          `<button data-action="q-${q}" aria-pressed="${q === QUALITY}">${QUALITY_NAMES[q]}</button>`).join('')}</span></div>
        ${opts.prefs.left == null ? '' : toggle('left', '左右對調（左手攻擊）', opts.prefs.left)}
        ${toggle('muted', '靜音', opts.prefs.muted)}
        ${toggle('info', opts.embedded ? '數值來源、音樂作者與授權' : '顯示數值來源表', opts.prefs.info)}
        ${row('restart', '重新開始', '路標、計時與狼群全部重置', 'seal')}
        ${opts.embedded ? '' : row('home', '返回百層觀測塔', '', 'tower')}`;
    }
    return '';
  }

  function show(id, update = false) {
    if (id === 'map') { if (sheet.open) close(); opts.onMap?.(); return; }
    const first = !sheet.open;
    if (!first && !update && page === id) return;
    if (first) lastFocus = document.activeElement;
    practice.stop();
    page = id;
    const [name, en] = tabs[id];
    sheet.classList.toggle('changing', !first);
    sheet.innerHTML = `<nav aria-label="主選單">${Object.entries(tabs).filter(([k]) => k !== 'map' || opts.onMap).map(([k, [label]]) =>
      `<button aria-label="${label}" data-action="${k}" aria-pressed="${k === id}">${icon(k)}<span>${label}</span></button>`).join('')}</nav>
      <section class="panel">
        <header><h2 id="heading">${name}<small>${en}</small></h2>
          <button data-action="close" aria-label="關閉">${icon('close')}</button></header>
        <div id="body-panel">${content(id)}</div>
        <footer>${icon('seal')} AINCRAD　/　28 <span>狼之原</span></footer>
      </section>`;
    if (id === 'skills') practice.bind();
    if (first) sheet.showModal();
    opts.onBlock(true);
    (sheet.querySelector('nav [aria-pressed=true]') || sheet.querySelector('[data-action=close]')).focus({ preventScroll: true });
    if (!update) {
      opts.play(first ? 'open' : 'select');
      if (!first && opts.motion()) $('body-panel').animate([{ opacity: 0.3, transform: 'translateX(-7px)' }, { opacity: 1, transform: 'none' }], { duration: 160, easing: 'ease-out' });
    }
  }
  function close() {
    if (!sheet.open) return;
    practice.stop();
    sheet.close();
    opts.onBlock(ask.open);
    if (lastFocus?.isConnected) lastFocus.focus({ preventScroll: true });
    opts.play('back');
  }
  function question(text, desc, yes) {
    afterYes = yes;
    ask.innerHTML = `<div class="panel"><small>CONFIRMATION</small><h2 id="question"></h2><p></p>
      <div class="choice"><button data-action="yes">${icon('check')}確認</button>
      <button autofocus data-action="no">${icon('close')}取消</button></div></div>`;
    $('question').textContent = text;
    ask.querySelector('p').textContent = desc;
    ask.showModal();
    opts.onBlock(true);
    opts.play('open');
  }
  function answer(ok) {
    const done = afterYes;
    afterYes = null;
    ask.close();
    opts.onBlock(sheet.open);
    opts.play(ok ? 'confirm' : 'back');
    if (ok) done?.();
  }
  for (const d of [sheet, ask]) {
    d.addEventListener('cancel', (e) => { e.preventDefault(); if (ask.open) answer(false); else close(); });
    d.addEventListener('click', (e) => {
      if (e.target === d) { if (d === ask) answer(false); else close(); return; }
      const el = e.target.closest('[data-action]');
      if (el) use(el.dataset.action);
    });
  }
  function use(action) {
    if (action === 'yes' || action === 'no') return answer(action === 'yes');
    if (ask.open) return;
    if (action === 'close') return close();
    if (tabs[action]) return show(action);
    if (action.startsWith('lang-')) {
      const l = action.slice(5);
      if (l === LANG) return;
      return question('切換語言並重新載入？', '回到上次在旅店休息時的進度。', () => setLang(l));
    }
    if (action.startsWith('q-')) {
      const q = action.slice(2);
      if (q === QUALITY) return;
      if (!needsReload(q)) { setQuality(q); return show('settings', true); }   // 自動↔精細：只換解析度，即時生效
      return question(q === 'smooth' ? '切換成流暢畫質並重新載入？' : '離開流暢畫質並重新載入？',
        q === 'smooth' ? '降低解析度、陰影、草量、視距與粒子；回到上次在旅店休息時的進度。' : '恢復完整的解析度、陰影、草量、視距與後製；回到上次在旅店休息時的進度。', () => setQuality(q));
    }
    if (action === 'restart') return question('重新開始？', '路標、計時、HP 與狼群都會重置。', () => { close(); opts.onRestart(); });
    if (action === 'home') return question('返回百層觀測塔？', '本頁的試玩進度不會保留。', () => location.assign('../../'));
    if (action.startsWith('bag-')) {
      const msg = opts.onBag?.(action.slice(4)) || '';
      show('bag', true);
      if (msg) $('bagMsg').textContent = msg;
      opts.play('select');
      return;
    }
    if (action.startsWith('toggle-')) {
      const k = action.slice(7);
      opts.onToggle(k);
      sheet.querySelector(`[data-action="${action}"]`).setAttribute('aria-checked', String(!!opts.prefs[k]));
      opts.play('select');
    }
  }
  addEventListener('keydown', (e) => {
    if (e.target.matches?.('select')) return;
    const hk = HOTKEYS[/^[a-z]$/i.test(e.key || '') ? 'Key' + e.key.toUpperCase() : e.code];
    if (sheet.open && !ask.open && hk && (hk !== 'map' || opts.onMap) && !e.repeat && !e.ctrlKey && !e.altKey && !e.metaKey && !e.target.matches?.('input, textarea')) {
      e.preventDefault();
      if (page === hk) close(); else show(hk);
      return;
    }
    if (sheet.open && !ask.open && page === 'skills' && e.code === 'Space') {
      e.preventDefault();
      if (!e.repeat) $('beat').click();
      return;
    }
    if (sheet.open && e.target.closest?.('nav') && ['ArrowUp', 'ArrowLeft', 'ArrowDown', 'ArrowRight'].includes(e.code)) {
      e.preventDefault();
      const keys = Object.keys(tabs).filter((k) => k !== 'map');
      const step = ['ArrowLeft', 'ArrowUp'].includes(e.code) ? -1 : 1;
      show(keys[(keys.indexOf(page) + step + keys.length) % keys.length]);
    }
  });

  return {
    show, close, question, practice,
    isOpen: () => sheet.open || ask.open,
    get page() { return sheet.open ? page : null; }
  };
}
