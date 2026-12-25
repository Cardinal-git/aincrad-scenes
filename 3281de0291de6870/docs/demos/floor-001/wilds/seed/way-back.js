// 畫面中斷後，外殼會把這一頁重新載入，用的是原本的網址：走到哪、做過什麼都不在上面。
// 所以中斷的那一刻把網址問號後面那一串另外存著，重新載入時最先接回來。
// 外殼的框裡，localStorage 只到離開場景為止（scene-storage.js），不會留在裝置上。
const KEY = 'f001-way-back';
const THEIRS = 'shell'; // 外殼自己加的那一項，照新的

// 存不了就當作沒有：回到這一段的起點，不能因此開不了場
function storage(use) {
  try {
    return use(localStorage) ?? null;
  } catch {
    return null;
  }
}
export const hasWayBack = () => storage(kept => kept.getItem(KEY)) !== null;
export const dropWayBack = () => storage(kept => kept.removeItem(KEY));
export function keepWayBack(query) {
  const params = new URLSearchParams(query);
  params.delete(THEIRS);
  storage(kept => kept.setItem(KEY, params));
}

// 同一段路才接：外殼可能已經要去別段了。真的走進去以前先不丟，這次又斷了還接得回來
export function takeWayBack() {
  const kept = new URLSearchParams(storage(all => all.getItem(KEY)) ?? '');
  const now = new URLSearchParams(location.search);
  if (!kept.has('leg') || kept.get('leg') !== now.get('leg')) return;
  kept.set(THEIRS, now.get(THEIRS));
  history.replaceState(null, '', `?${kept}`);
}
