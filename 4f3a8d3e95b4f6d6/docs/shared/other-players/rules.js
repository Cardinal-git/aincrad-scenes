// 看得到其他玩家時，畫面上怎麼擺：站在同一點的人怎麼錯開、誰在跟誰揮手、誰擋住了鏡頭、面數怎麼分。
// 只有計算，不碰畫面、不需要 three。位置都是平面上的 { x, y }：y 用樓層自己的另一個水平座標（z 或 -z 都可以，前後一致就好）。
// 用法見 README.md。AI-assisted；human_reviewed: false
//
// SPDX-License-Identifier: MIT

const TAU = Math.PI * 2;
export const ROOM = 0.95;                                      // 站著的人之間至少這麼遠（公尺）
const RINGS = 4;                                               // 最多讓到第幾圈
const WAVES_WITHIN = 25, BESIDE = 2.5, FACES = 0.45;           // 揮手：多遠以內；這麼近就不看方向；差幾弧度以內算面向著
const LINE = 0.8;                                              // 離鏡頭和自己的連線這麼近，就是擋住了

export const NOWHERE = Object.freeze({ x: 0, y: 0 });
export const apart = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
export const wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a));
export const isFree = (spot, taken, room = ROOM) => taken.every((one) => apart(one, spot) >= room);

/**
 * 站在同一點的人（剛進場、從同一個門出來），畫面上各讓開一點；真的位置不動。回傳讓開多少。
 * taken：已經有人的位置。isOpen(x, y)：那裡站不站得住。turn：從哪個方向找起（弧度），每個人不同才不會排成一列。
 */
export function standApart(spot, taken, isOpen, turn = 0) {
  if (isFree(spot, taken)) return NOWHERE;
  for (let ring = 1; ring <= RINGS; ring++) for (let i = 0; i < 6 * ring; i++) {
    const a = turn + TAU * i / (6 * ring), at = { x: spot.x + Math.cos(a) * ring * ROOM * 1.05, y: spot.y + Math.sin(a) * ring * ROOM * 1.05 };
    if (isFree(at, taken) && isOpen(at.x, at.y)) return { x: at.x - spot.x, y: at.y - spot.y };
  }
  return NOWHERE;                                              // 四圈都站不下：疊著也比站進牆裡好
}

/**
 * 他在跟誰揮手，沒有對著誰就是 null。站著揮手的人會先轉向最近的那一位，所以最近的、又正好面向著的，就是他。
 * waver：{ x, y, heading }，在 others 裡的同一個物件會跳過。bearing(from, to)：這一層的方向怎麼算。
 */
export function waveTarget(waver, others, bearing = (a, b) => Math.atan2(b.y - a.y, b.x - a.x)) {
  let best = null;
  for (const one of others) if (one !== waver && (!best || apart(one, waver) < apart(best, waver))) best = one;
  if (!best || apart(best, waver) > WAVES_WITHIN) return null;
  return apart(best, waver) < BESIDE || Math.abs(wrap(bearing(waver, best) - waver.heading)) < FACES ? best : null;
}

/** 站在 one 的人是不是擋在鏡頭（eye）和自己（me）中間。 */
export function isBetween(eye, me, one) {
  const dx = me.x - eye.x, dy = me.y - eye.y, k = ((one.x - eye.x) * dx + (one.y - eye.y) * dy) / (dx * dx + dy * dy || 1);
  return k > 0 && k < 0.95 && Math.hypot(one.x - eye.x - dx * k, one.y - eye.y - dy * k) < LINE;
}

/**
 * 還畫得下 room 個三角形，由近到遠每個人用第幾種細節（0 最細），畫不下的是 null。
 * people：[{ costs: [最細, …, 最粗], finest: 這麼遠最細可以用第幾種 }]。先讓每個人都有最粗的，剩下的從最近的開始補。
 */
export function shareTriangles(people, room) {
  const tiers = people.map(() => null);
  for (const [i, { costs }] of people.entries()) {
    if (costs.at(-1) > room) break;
    tiers[i] = costs.length - 1; room -= costs.at(-1);
  }
  for (const [i, { costs, finest }] of people.entries()) {
    if (tiers[i] === null) break;
    const tier = costs.findIndex((c, k) => k >= finest && c - costs.at(-1) <= room);
    tiers[i] = tier; room -= costs[tier] - costs.at(-1);
  }
  return tiers;
}
