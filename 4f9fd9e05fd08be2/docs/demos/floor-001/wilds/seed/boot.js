// 第 1 層放進 The Seed 的網站時，這一頁（seed.html）最先執行的一段：接上外面的外殼，再照平常的樣子開場。
// 登入、打字、伺服器的每一個字都在外殼那一邊，這裡拿不到，也不需要。接法見 docs/shared/seed-port/README.md。
// 直接打開第 1 層的是 index.html，不會載入這個資料夾的任何檔案；直接打開這一頁，只有一句話告訴人從哪裡進來。
import { SITE } from '../site.js';
import { LEGS } from '../legs/current.js';
import { CAST } from './cast.js';
import { Host } from './host.js';
import { takeWayBack } from './way-back.js';

if (new URLSearchParams(location.search).has('shell')) takeWayBack();
const params = new URLSearchParams(location.search);
const wanted = params.get('leg') ?? '';
const leg = Object.hasOwn(LEGS, wanted) ? wanted : 'meadow';
const host = new Host({ leg, npcs: CAST[leg], hasArrived: params.has('enter') });

if (host.isConnected) {
  Object.assign(SITE, { host, feedbackUrl: null, hasInspector: params.has('debug') });
  await import('../boot.js');
} else {
  // 沒有外殼，這一頁玩不了。場景站上也沒有 index.html 可以轉過去
  const panel = document.querySelector('#trouble');
  panel.querySelector('h1').textContent = '請從封測站進來';
  panel.querySelector('p').textContent = '這一頁不能單獨打開。';
  panel.querySelector('.row').hidden = true;
  panel.hidden = false;
  for (const id of ['welcome', 'dial']) document.querySelector(`#${id}`).hidden = true;
}
