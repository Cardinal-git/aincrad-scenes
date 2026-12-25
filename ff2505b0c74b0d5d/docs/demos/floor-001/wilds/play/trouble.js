// 出事時蓋住畫面的說明。不引用 three.js，所以其他東西載不到的時候它也還在。
import { SITE } from '../site.js';
import { LIGHTER } from '../view/quality.js';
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

// 斷過一次就降一檔再開。最輕的一檔還會斷，連最後的調色也關掉
export function lighterPicture() {
  const lighter = LIGHTER[document.documentElement.dataset.quality];
  return lighter ? { quality: lighter } : { quality: 'phone', plain: '' };
}
export function showLost() {
  showTrouble('畫面中斷', '關閉其他分頁，再用較低的畫質接著走。', { retryWith: lighterPicture() });
}
// 畫布一斷，著色器那邊可能比「斷了」的通知先出錯
const hasLostView = () => 'quality' in document.documentElement.dataset && Boolean(find('#view').getContext('webgl2')?.isContextLost());

// 開場的每一步都先問這個：說明已經蓋上（畫面斷了、有東西沒載到），就不再往下，也不能說「好了」。
// 斷了的通知會晚一點才到，所以也直接問畫布
export function stopIfTrouble() {
  if (hasLostView()) showLost();
  if (!find('#trouble').hidden) throw new Error('開場停下了：說明已經蓋上');
}

export function explain(error) {
  console.error(error);
  if (hasLostView()) {
    showLost();
    return;
  }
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
