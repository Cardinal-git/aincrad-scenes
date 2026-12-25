// 最先執行的一段：確認裝置畫得動，再載入其他程式。出事時要說得出原因，不能一片黑。
// 這個檔不引用 three.js，所以就算其他東西載不到，它也還在。
import { LEGS, LEG_ID, loadMap } from './legs/current.js';
import { explain, listenForTrouble, showTrouble } from './play/trouble.js';
import { LIGHTER } from './view/quality.js';

const SLOW_NETWORK_AFTER = 20000;
const find = selector => document.querySelector(selector);

const canDraw = () => {
  const gl = document.createElement('canvas').getContext('webgl2');
  gl?.getExtension('WEBGL_lose_context')?.loseContext(); // 只是試一下，馬上還回去
  return Boolean(gl);
};
// 這幾樣少一樣就跑不起來。大約是 2022 年春天以後的瀏覽器才都有
const isTooOld = () => !(Array.prototype.at && Array.prototype.findLast && Object.hasOwn && window.HTMLDialogElement);

// 顯示卡把畫布收走：多半是記憶體不夠。最輕的一檔還會斷，就連最後的調色也關掉
find('#view').addEventListener('webglcontextlost', event => {
  event.preventDefault();
  const lighter = LIGHTER[document.documentElement.dataset.quality];
  showTrouble('畫面中斷', '關閉其他分頁，再用較低的畫質接著走。', {
    retryWith: lighter ? { quality: lighter } : { quality: 'phone', plain: '' },
  });
});

listenForTrouble();

async function start() {
  if (isTooOld()) {
    showTrouble('瀏覽器太舊', '請更新系統或瀏覽器。iPhone 要 iOS 15.4 以上。');
    return;
  }
  if (!canDraw()) {
    showTrouble('畫不出來', '請更新瀏覽器、開啟硬體加速，或換一台裝置。（需要 WebGL 2）');
    return;
  }
  const slowNetwork = setTimeout(() => {
    find('#enter').textContent = '下載中';
  }, SLOW_NETWORK_AFTER);
  try {
    await loadMap(new URLSearchParams(location.search).get('leg')); // 地圖先到，其他檔案才讀得到
    // 還在下載的時候，標題就先寫對
    document.title = `第 1 層：${LEGS[LEG_ID]}（試作）`;
    find('#welcome-title').textContent = LEGS[LEG_ID];
    await import('./main.js');
  } catch (error) {
    explain(error);
  } finally {
    clearTimeout(slowNetwork);
  }
}
start();
