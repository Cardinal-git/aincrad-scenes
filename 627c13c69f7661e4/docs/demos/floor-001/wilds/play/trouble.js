// 出事時蓋住畫面的說明。不引用 three.js，所以其他東西載不到的時候它也還在。
import { SITE } from '../site.js';
import { goTo } from './place-in-address.js';

const find = selector => document.querySelector(selector);

export function showTrouble(title, text, { retryWith = {} } = {}) {
  find('#welcome').hidden = true;
  const panel = find('#trouble');
  if (!panel.hidden) return; // 第一個說明最接近原因
  SITE.host?.failed();
  panel.querySelector('h1').textContent = title;
  panel.querySelector('p').textContent = text;
  panel.hidden = false;
  find('#trouble-retry').onclick = () => goTo(retryWith);
  const report = find('#trouble-report');
  report.hidden = !SITE.feedbackUrl;
  if (SITE.feedbackUrl) report.href = SITE.feedbackUrl;
}

// 圖沒載到時，丟出來的不是錯誤，是 <img> 的事件，裡面沒有文字
const isMissingPicture = error => error?.type === 'error' && error.target?.tagName === 'IMG';
const isNetworkError = error => isMissingPicture(error) || /fetch|load|import|network|dynamically/i.test(String(error?.message ?? error?.type ?? error));

export function explain(error) {
  console.error(error);
  if (isNetworkError(error)) showTrouble('載入失敗', '請檢查網路。');
  else showTrouble('出了錯', '重試還是不行的話，請回報裝置和瀏覽器。');
}

// 還沒走進去：任何錯都要說明，不然就是一片黑。
// 走進去以後：散落的小錯（外掛、來電打斷聲音）只記在主控台，不打斷人。真的畫不下去時 main.js 會直接叫 explain。
let isWalking = false;
export function startWalking() {
  isWalking = true;
}
export function listenForTrouble() {
  addEventListener('error', event => { if (event.error && !isWalking) explain(event.error); });
  addEventListener('unhandledrejection', event => {
    if (isWalking) console.warn(event.reason);
    else explain(event.reason);
  });
}
