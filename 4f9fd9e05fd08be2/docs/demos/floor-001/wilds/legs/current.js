// 整層分成幾段路，一次載入一段。網址的 ?leg= 決定是哪一段。
// 每一段一個資料夾：map.js 是地圖（純數字，測試和動物都讀它），scene.js 是那裡有什麼、住著誰。
export const LEGS = {
  'outer-town': '外城：便門到西北門',
  'river-road': '外城：北門到南端的望臺',
  meadow: '西北門到霍倫卡',
  'east-road': '霍倫卡到美黛',
  'west-wood': '西林',
  marsh: '美黛到谷口村',
  'north-road': '北門到美黛',
  'hill-trail': '森丘險徑',
  barrens: '荒野',
  'rim-road': '外緣環路',
  'valley-road': '谷口村到托爾巴納',
  'tower-road': '托爾巴納到塔門',
};
const DEFAULT = 'meadow';

export let LEG_ID = DEFAULT;
export let MAP = null;

// 跟著地圖算出來的東西：寫在 onLeg 裡，載入時算一次，換到另一段路時照登記的順序再算一次。
// 寫法：export let ROAD; onLeg(() => { ROAD = buildRoad(); });  引用的人拿到的永遠是現在這一段的
const computed = [];
export function onLeg(compute) {
  computed.push(compute);
  if (MAP) compute();
}

// 每一段路各記各的東西（登記過的座位、算過的獸徑）：const seats = perLeg(() => []);  用的時候 seats()
export function perLeg(make) {
  const kept = new Map();
  return () => {
    if (!kept.has(LEG_ID)) kept.set(LEG_ID, make());
    return kept.get(LEG_ID);
  };
}

// 其他檔案一載入就讀 MAP，所以要先等這個做完，再載入它們。頁面由 boot.js 叫。
// 不在這個檔的最外層 await：舊的 Safari 遇到「很多檔案同時引用一個還在等的檔案」，會讓它們先跑，讀到空的地圖。
export async function loadMap(wanted) {
  const leg = Object.hasOwn(LEGS, wanted ?? '') ? wanted : DEFAULT;
  const { MAP: map } = await import(`./${leg}/map.js`);
  [LEG_ID, MAP] = [leg, map];
  for (const compute of computed) compute();
}
