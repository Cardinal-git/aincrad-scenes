// 玩家走到哪、做過什麼，只記在網址和這一頁的記憶裡，不存在裝置上。
// 重新整理、切出去太久被系統收回、畫面中斷、換畫質，都從網址接回來。
let latest = {};
let isLeaving = false;

export function rememberPlace(place) {
  latest = place;
}

// changes 裡值是 null 的參數會拿掉。只換問號後面，路徑不動
export function addressWith(changes = {}) {
  const params = new URLSearchParams(location.search);
  for (const [key, value] of Object.entries({ ...latest, ...changes })) {
    if (value === null) params.delete(key);
    else params.set(key, value);
  }
  return `?${params}`;
}

// 換一頁。之後就不再改寫網址，免得和換頁搶
export function goTo(changes) {
  isLeaving = true;
  location.replace(addressWith(changes));
}

export function writeAddress(changes) {
  if (!isLeaving) history.replaceState(null, '', addressWith(changes));
}
