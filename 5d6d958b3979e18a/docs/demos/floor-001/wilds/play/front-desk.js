// 第一次來的人看到的東西：進場說明、作者頁、太慢時的提議、效能數字。都不碰遊戲本身。
import { SITE } from '../site.js';
import { STOPS } from '../terrain/land.js';
import { LIGHTER } from '../view/quality.js';
import { goTo } from './place-in-address.js';
import { stopIfTrouble } from './trouble.js';

const find = selector => document.querySelector(selector);

// 這一段路叫什麼、要走多久
export function introduce({ title, howLong }) {
  document.title = `第 1 層：${title}（試作）`;
  find('#welcome-title').textContent = title;
  find('#how-long').textContent = howLong;
  find('#leads-to').textContent = STOPS.at(-1).name;
  for (const row of document.querySelectorAll('.leads')) row.hidden = !STOPS.at(-1).name;
  find('#view').setAttribute('aria-label', `第 1 層：${title}`);
}

export async function showProgress(text) {
  stopIfTrouble();
  find('#enter').textContent = text;
  SITE.host?.progress(text);
  await new Promise(resolve => setTimeout(resolve)); // 讓字先畫出來
  stopIfTrouble();
}

// 都做好了：開門。在外殼裡由外殼讓人進來
export function openDoor(onEnter) {
  stopIfTrouble();
  find('#welcome').classList.add('ready');
  return SITE.host ? SITE.host.gate(onEnter) : openGate(onEnter);
}

// 門開了。回傳一個函式：直接進去（檢查用）
function openGate(onEnter) {
  const welcome = find('#welcome');
  const button = find('#enter');
  const enter = () => {
    if (welcome.hidden) return;
    welcome.classList.add('off');
    welcome.inert = true;
    setTimeout(() => {
      welcome.hidden = true;
    }, 900);
    onEnter();
  };
  button.textContent = '走進去';
  button.disabled = false;
  button.addEventListener('click', enter, { once: true });
  button.focus({ preventScroll: true });
  return enter;
}

// 作者頁開著
export const isReading = () => find('#credits').open;

export function setUpAbout() {
  const credits = find('#credits');
  find('#credits-open').addEventListener('click', () => credits.showModal());
  find('#credits-close').addEventListener('click', () => credits.close());
  if (!SITE.feedbackUrl) return;
  const link = find('#feedback');
  link.href = SITE.feedbackUrl;
  link.hidden = false;
}

// 縮到底還是慢：還在門口就直接換一檔重開；已經在走，先問過
export function handleTooSlow(quality, { isWaiting, getPlace }) {
  // 已經是最輕的一檔，就連最後的調色也關掉；再下去就沒有了
  const lighter = LIGHTER[quality.name] ? { quality: LIGHTER[quality.name] } : quality.usesFinish ? { plain: '' } : null;
  if (!lighter) return;
  if (isWaiting()) {
    goTo(lighter);
    return;
  }
  const offer = find('#slow');
  offer.hidden = false;
  find('#slow-stay').onclick = () => {
    offer.hidden = true;
  };
  find('#slow-switch').onclick = () => goTo({ ...getPlace(), ...lighter });
}

// 網址加 ?perf 才有：手機上不用開主控台也看得到數字
export function createPerfPanel(getNumbers) {
  const panel = find('#perf');
  panel.hidden = false;
  setInterval(() => {
    const n = getNumbers();
    panel.textContent = [
      `${n.quality}　畫布 ${n.canvas}`,
      `每格 平均 ${n.average}　中位 ${n.ms50}　95% ${n.ms95} ms`,
      `超過 50／100／250 ms：${n.over50}／${n.over100}／${n.over250}（共 ${n.frames} 格）`,
      `最長 ${n.worst} ms，${n.worstAt}`,
      `${(n.triangles / 1e4).toFixed(1)} 萬面　繪製 ${n.calls}　貼圖 ${n.textures} 張`,
      `開場後才編的著色器 ${n.latePrograms}　備妥 ${n.ready} ms`,
    ].join('\n');
  }, 500);
}
