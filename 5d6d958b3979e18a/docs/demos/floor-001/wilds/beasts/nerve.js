// 撐不撐得住：預備衝撞、撲咬的時候挨了一刀普攻，是縮回去重來，還是照樣過來。數字和樣子照 Cardinal 定的。
// 每一刀重新擲，每一頭各擲各的；被打斷一次，下一次撐住的機會多一點，沒有第幾次一定撐住。撐住以後預備從頭走完一次才出招，看得到、閃得掉。
// 劍技一律打得斷，不擲，也不算次數。真的衝出來、撲出來以後，次數歸零。
// 數字都在這張表。first：第一次就撐住的機會；more：每被打斷一次多多少；most：最多到多少；winds：撐住那一次預備幾秒，沒寫就和平常一樣
export const NERVE = {
  boar: { first: 0.05, more: 0.05, most: 0.5 }, // 她定每次加 0.03；試算少三成多，照她說的調這一格
  'old-boar': { first: 0.05, more: 0.05, most: 0.6, winds: 1.1 },
  wolf: { first: 0.03, more: 0.03, most: 0.5 },
  north: { first: 0.05, more: 0.05, most: 0.6 }, // 北狼。和 fight/feel.js 的 reactions 同一個名字
  // 照「預兆 → 出手」輪著打的（brawler.js）。撐住什麼樣子寫在 brawlers.js 的 braced
  weed: { first: 0.03, more: 0.03, most: 0.4 },
  'marsh-kobold': { first: 0.05, more: 0.03, most: 0.5 },
  'ruins-kobold': { first: 0.05, more: 0.05, most: 0.6 },
  'patrol-kobold': { first: 0.08, more: 0.05, most: 0.6 },
  wasp: { first: 0, more: 0, most: 0 }, // 不撐：一窩輪流來，本來就連按不死
};

export const nameOf = ({ nerve, reaction, kind }) => nerve ?? reaction ?? kind;
export const chanceOf = (foe, broken) => {
  const { first, more, most } = NERVE[nameOf(foe)];
  return Math.min(most, first + more * broken);
};

// 樣子。要在 0.15 秒內看得出來，身體不往後退。秒、弧度、模型公尺
export const LOOK = {
  comes: 24, // 每秒擺成那個樣子的比例
  // 青野豬：頭用力甩一下
  shake: { seconds: 0.42, turn: 0.85, tilt: 0.4, beats: 2.7 },
  // 老野豬：前半身整個抬起來，兩隻前腳離地，再一起跺下去；頭壓得更低
  stamp: { up: 0.15, down: 0.25, holds: 0.5, high: 0.52, hips: 0.36, chest: 0.2, neck: 0.22, head: 0.14 },
  // 狼：身體斜過來，頭從人的旁邊露出來，手機直拿才不會被自己擋住；一直看著人，壓得更低
  wolf: { turn: 0.6, low: 0.05, ear: 0.2, jaw: 0.5 },
  hackles: { up: 0.1, wide: 0.12, tall: 0.45, tail: 0.5 },
  onPhone: 1.7, // 手機的畫面小，氣和土大這麼多倍
};

const facing = heading => [{ x: Math.cos(heading), y: Math.sin(heading) }, { x: -Math.sin(heading), y: Math.cos(heading) }];

// 鼻子前面兩道白氣。reach：鼻子在身體前面多遠
export function breathOut(puffs, { x, y, height, tall, heading }, reach, isPhone) {
  const [ahead, aside] = facing(heading);
  const big = isPhone ? LOOK.onPhone : 1;
  for (let i = 0; i < 8; i++) {
    const side = i % 2 ? 1 : -1;
    const pace = 1 + Math.random() * 1.2;
    puffs?.emit?.({ x: x + ahead.x * reach + aside.x * side * 0.08, y: height + tall * 0.45, z: -(y + ahead.y * reach + aside.y * side * 0.08) }, {
      vx: ahead.x * pace + aside.x * side * 0.7, vy: -0.1 + Math.random() * 0.3, vz: -(ahead.y * pace + aside.y * side * 0.7),
      radius: 0.06 * big, grow: 0.34 * big, opacity: 0.6, color: [0.93, 0.95, 0.97], life: 0.55,
    });
  }
}

// 前腳一跺，土往兩邊和後面噴，揚起一片深色的灰
export function kickSoil(puffs, { x, y, height, heading }, reach, isPhone) {
  const [ahead, aside] = facing(heading);
  const big = isPhone ? LOOK.onPhone : 1;
  const at = side => ({ x: x + ahead.x * reach + aside.x * side, y: height + 0.1, z: -(y + ahead.y * reach + aside.y * side) });
  for (let i = 0; i < 34; i++) {
    const side = (i % 2 ? 1 : -1) * (0.14 + Math.random() * 0.3);
    const pace = 1.4 + Math.random() * 2.4;
    puffs?.emit?.(at(side), {
      vx: -ahead.x * pace + aside.x * side * 7, vy: 2.2 + Math.random() * 2.6, vz: ahead.y * pace - aside.y * side * 7, gravity: 9,
      radius: (0.09 + Math.random() * 0.12) * big, grow: 0, opacity: 0.97, color: [0.1, 0.064, 0.036], life: 0.8,
    });
  }
  for (let i = 0; i < 10; i++) {
    const side = (i % 2 ? 1 : -1) * (0.2 + Math.random() * 0.35);
    puffs?.emit?.(at(side), {
      vx: -ahead.x * 0.7 + aside.x * side * 4, vy: 0.7, vz: ahead.y * 0.7 - aside.y * side * 4,
      radius: 0.2 * big, grow: 1.1 * big, opacity: 0.55, color: [0.24, 0.17, 0.11], life: 0.85,
    });
  }
}
