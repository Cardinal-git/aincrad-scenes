// 第 028 層・畫質設定：沿用第 1 層與共用選單（shared/aincrad-ui/menu.js）的三檔「自動／精細／流暢」。
// AI-assisted（Claude），human_curator: @clktease。
// - 渲染解析度交給第 1 層的 frame-budget.js（createBudget）：自動＝依幀時間動態降到 ×0.76、精細＝不降、流暢＝×0.74。
//   自動↔精細 即時切換（只改解析度）。
// - 流暢另外在載入時減量（陰影、後製、草量、視距、粒子），所以進出流暢要重新載入，和換語言一樣。
// 選擇：網址 ?q=auto|detail|smooth（舊的 ?q=low／high 等同 smooth／detail，會記住）＞ localStorage f028-quality ＞ auto。
import { quality as QUALITY_NAMES } from '../../shared/aincrad-ui/menu.js?v=1';

const KEY = 'f028-quality';
export { QUALITY_NAMES };
export const QUALITIES = Object.keys(QUALITY_NAMES);            // ['auto', 'detail', 'smooth']
const ALIAS = { low: 'smooth', high: 'detail' };
const norm = (q) => (QUALITIES.includes(q) ? q : ALIAS[q] || null);

export let QUALITY = (() => {
  try {
    const q = norm(typeof location !== 'undefined' ? new URLSearchParams(location.search).get('q') : null);
    if (q) { localStorage.setItem(KEY, q); return q; }
    return norm(localStorage.getItem(KEY)) || 'auto';
  } catch { return 'auto'; }   // 沒有 location／localStorage（node 測試、無痕）
})();
/** 流暢（低畫質）：載入時就決定的減量項目。 */
export const LOW = QUALITY === 'smooth';
export const Q = LOW
  ? { shadowMap: 1024, shadowRange: 32, post: false, grass: 0.35, far: 420, fog: 1.45, rain: 2, rays: false, ferns: 0.5, tufts: 0.5 }
  : { shadowMap: 2048, shadowRange: 45, post: true, grass: 1, far: 900, fog: 1, rain: 3, rays: true, ferns: 1, tufts: 1 };

let budget = null;
/** main.js 建好 createBudget 後交給這裡，套用目前的檔位。 */
export function bindBudget(b) { budget = b; b.choose(QUALITY); }

/** 換檔：只動解析度的（自動↔精細）即時套用並回傳 true；進出流暢要重新載入（呼叫端先問玩家）。 */
export const needsReload = (q) => (q === 'smooth') !== LOW;
export function setQuality(q) {
  q = norm(q);
  if (!q) return false;
  try { localStorage.setItem(KEY, q); } catch { /* 無痕 */ }
  if (!needsReload(q)) {
    QUALITY = q; budget?.choose(q);
    const u = new URL(location.href);   // 網址上舊的 ?q= 跟著換，重新整理後才不會又蓋回去
    if (u.searchParams.has('q')) { u.searchParams.set('q', q); history.replaceState(history.state, '', u.href); }
    return true;
  }
  const u = new URL(location.href);
  u.searchParams.set('q', q);
  location.replace(u.href);
  return false;
}
