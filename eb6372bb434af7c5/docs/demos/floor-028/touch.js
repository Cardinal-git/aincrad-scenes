// 第 028 層的拇指操作（手機、平板）：左手浮動搖桿、右手攻擊與三招劍技、閃避、旁邊能做的事。共用模組：docs/shared/touch-controls。
// 只在用手指的裝置上載入（main.js）；用滑鼠與鍵盤時這支與它的樣式都不下載。樓層頁、Boss 頁、The Seed 的外殼裡都是同一套。
// AI-assisted；第 28 層原作者：@clktease。human_reviewed: false

import { LANG } from './i18n.js';
import { createTouchControls } from '../../shared/touch-controls/touch-controls.js';

const $ = (id) => document.getElementById(id);
const svg = (d, more = '') => `<svg viewBox="0 0 40 40" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${more}<path d="${d}"/></svg>`;
const SWORD = svg('M11 23 17 29M8 32 14 26M7 33l2 2', '<path d="M14 26 13 21 30 5 35 5 35 10 19 27Z" fill="currentColor" fill-opacity=".3"/>');
const STEP = svg('M20 9 31 20 20 31M10 9 21 20 10 31M3 14h4M2 20h7M3 26h4');

/** 樣式都到了。有一個拿不到就不要用這一套：沒有排版的鈕比沒有鈕更糟，main.js 會退回原本的觸控。 */
export const ready = Promise.all(['../../shared/touch-controls/touch-controls.css', './touch.css'].map((path) => new Promise((ok, no) => {
  const link = Object.assign(document.createElement('link'), { rel: 'stylesheet', href: new URL(path, import.meta.url).href });
  link.onload = ok; link.onerror = () => no(new Error(`沒有拿到 ${path}`)); document.head.append(link);
})));

/** 提示框（「E 進洞・狼王舊巢　往下約三十步到岔路」）裡要做的那件事：去掉按鍵與小字；太長就只留動作。 */
export function wordOf(box) {
  let out = '';
  let begun = false;
  for (const n of box.childNodes) {
    if (n.nodeName === 'KBD') { if (begun) break; begun = true; continue; }
    if (n.nodeName !== 'SPAN') out += n.textContent;
  }
  out = out.trim();
  const talk = out.match(/^交談・(.+)$/);
  if (talk) return `跟${talk[1]}說話`;
  return [...out].length > 8 && out.includes('・') ? out.split('・')[0] : out;
}

/**
 * main.js 給的：touchMove（走路吃的那一份）、look(dx, dy)、attack(招, 安靜)、dodge()、P、skills（數值）、dodgeCd、lessons 與 slot(i)（技能欄第 i 格現在是哪一招）、
 * manage()（空的格子：打開技能配置）、settings()（打開設定）、can()、walking()、fighting()、talk()、act()、gather()、craft、seed()（The Seed 的外殼，沒有就 null）。
 */
export function createThumbs({ touchMove, look, attack, dodge, P, skills, dodgeCd, lessons, slot, manage, settings, can, walking, fighting, talk, act, gather, craft, seed }) {
  const { body } = document;
  const skill = (i) => ({
    look() { const id = slot(i), b = $('skill-bar')?.querySelector(`button[data-slot="${i}"] svg`); return id === null ? { label: '空欄：選一招', text: '空欄', icon: svg('M20 11v18M11 20h18') } : { label: lessons[id][1], ...(LANG === 'en' ? { text: lessons[id][0] } : {}), accent: lessons[id][5], icon: b?.outerHTML ?? '' }; },
    act() { const id = slot(i); if (id === null) { manage(); return true; } return attack(id, true); },
    state() { const id = slot(i); return id === null ? {} : { left: P.cds[id], of: skills[id].cd, lit: P.atk?.key === id }; }
  });
  const cards = [...document.querySelectorAll('.overlay')];       // 說明卡、結算、倒下、店與旅店的面板
  const pad = createTouchControls({
    canvas: document.querySelector('#app canvas'),
    main: { label: '攻擊', icon: SWORD, repeat: true, act: () => attack('basic', true), state: () => ({ left: P.cds.basic, of: skills.basic.cd, lit: P.atk?.key === 'basic' }) },
    acts: [{ label: '閃避', icon: STEP, act: dodge, state: () => ({ left: P.dodgeCd, of: dodgeCd }) }, skill(0), skill(1), skill(2)],
    /** 走：推多遠走多快；推到底才跑。updatePlayer 把長度超過 0.95 的當成跑，所以走的時候壓在下面。 */
    move({ x, y, push, run, on }) { const k = push > 0 ? (run ? 1 : Math.min(0.94, push)) / push : 0; Object.assign(touchMove, on ? { id: 'thumb', x: x * k, y: -y * k } : { id: null, x: 0, y: 0 }); },
    look, stick: walking,
    /** 有卡片蓋著就不能動：鈕藏起來還不夠，另一指推著的搖桿也要放開，不然人會在卡片後面繼續走。 */
    can: () => can() && !cards.some((c) => c.classList.contains('show')),
    shows: walking, at: near,
    safe: () => seed()?.safe ?? (seed() ? {} : null),
    changed(L) {
      const far = Math.max(200, 2 * (innerWidth / 2 - Math.max(L.box.x1 < innerWidth ? L.box.x1 : 0, L.box.x0 > 0 ? innerWidth - L.box.x0 : 0) - 14));
      body.dataset.thumbs = L.kind;
      const s = seed()?.safe ?? {};
      for (const [k, v] of Object.entries({ mid: L.kind === 'tall' ? innerWidth - 28 : far, top: s.top ?? 0, right: s.right ?? 0, bottom: s.bottom ?? 0, left: s.left ?? 0 })) body.style.setProperty(`--thumb-${k}`, `${Math.round(v)}px`);
    }
  });
  body.classList.add('thumbs');
  // 沒有鍵盤：鈕上不寫按鍵，才排得成一行
  for (const [id, text] of [['menuBtn', '☰ 選單'], ['mapBtn', '🗺 地圖'], ['bagBtn', '🎒 背包'], ['cleanBtn', '淨景'], ['helpToggle', '? 操作']]) if ($(id)) $(id).textContent = text;
  // 外殼裡的 Boss 頁：右上角已經有一個選單，這一顆說清楚是這一層的設定
  if (body.classList.contains('in-shell') && body.dataset.page === 'boss') Object.assign($('menuBtn'), { textContent: '⚙ 設定', onclick: settings });
  $('questBox')?.classList.add('q-min');                       // 任務先收成一行，點一下打開
  // 換了招或改了技能欄：鈕跟著換（palette.js 會整列重畫）
  const bar = $('skill-bar');
  if (bar) new MutationObserver(() => pad.dress()).observe(bar, { childList: true });
  pad.dress();

  const said = new Map();
  /** 提示框現在寫什麼；沒有出現就 null。字沒變就不重讀。 */
  function read(id) {
    const box = $(id);
    if (!box || box.hidden) return null;
    const all = box.textContent, was = said.get(id);
    if (was?.all === all) return was;
    const now = { all, text: wordOf(box), note: box.querySelector('span')?.textContent ?? '' };
    said.set(id, now);
    return now;
  }
  /** 旁邊能做的事，最想做的在前：說話、門與床與布告、店主的鈕、採集。 */
  function near() {
    const out = [], who = seed()?.hail ?? null, told = read('npcTalk') !== null;
    body.classList.toggle('thumbs-told', told && !fighting());     // 對方在說話：那一塊字佔著下面，動作鈕先收起來
    if (fighting()) { const a = read('actPrompt'); return a ? [{ key: 'act', text: a.text, go: act }] : []; }      // 打架時只留門（逃得進去）：說話、訂製就在技能上面，按錯會打開一整頁
    if (who) out.push({ key: 'talk', text: who.state === 'thinking' ? `等${who.name}回答` : who.state === 'owed' ? `聽${who.name}說` : `跟${who.name}說話`, go: talk });
    else if (told) out.push({ key: 'talk', text: '下一句', go: talk });
    else { const p = read('npcPrompt'); if (p) out.push({ key: 'talk', text: p.text, go: talk }); }
    const a = read('actPrompt'); if (a) out.push({ key: 'act', text: a.text, go: act });
    const c = craft(); if (c) out.push({ key: 'craft', text: c.text, go: c.go });
    const g = read('gatherPrompt'); if (g) { const empty = !$('gatherPrompt').querySelector('kbd'); out.push({ key: 'gather', text: empty ? '已採空' : g.text, note: empty ? '' : g.note, off: empty, go: gather }); }
    return out;
  }
  return pad;
}
