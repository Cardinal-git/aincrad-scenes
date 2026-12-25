// 北大路上幾樣東西的位置，和海因的貨車幾點走到哪。只有數字，不引用 three.js。
import { lerp } from '../../lib/math.js';
import { IS_AFTER } from '../../play/era.js';
import { ROAD_LENGTH, STOP_AT, pointOnRoad } from '../../terrain/land.js';

// 六塊很矮的牌子（頭目倒下以後，前兩塊被人拿去當紀念，換了新的）：高度只到小腿，走得慢才看得完
export const SIGNS = [
  { along: STOP_AT.signs, right: 2.7, text: IS_AFTER ? '上面也有路。' : '走這麼快，' },
  { along: STOP_AT.signs + 62, right: 2.7, text: IS_AFTER ? '一樣要用走的。' : '前面又不會少。' },
  { along: STOP_AT.signs + 214, right: 2.7, text: '你剛剛跑過一朵花。' },
  { along: STOP_AT.signs + 272, right: 2.7, text: '（真的有。在前面右邊。）' },
  { along: STOP_AT.watched - 96, right: 2.7, text: '狼也喜歡快的。' },
  { along: STOP_AT.medai - 64, right: 2.7, text: '到了。沒有很久吧？' },
].map(sign => ({ ...sign, ...pointOnRoad(sign.along, sign.right) }));

export const BREAKS_AT = STOP_AT.hill + 14; // 輪子每天都壞在這裡
const HOME = ROAD_LENGTH - 26;
const TOWN = STOP_AT.party + 26;
// [幾點, 第幾公尺]：早上從美黛往城裡，輪子壞一次；下午回來。靠右走，所以兩頭都要在路上繞半圈掉頭
const TURNING = 0.0135; // 掉頭花多久：時鐘快六倍，玩家看起來大約八秒
const TIMETABLE = [
  [7.4 - TURNING, HOME],
  [7.4, HOME],
  [9.3, BREAKS_AT],
  [10.6, BREAKS_AT],
  [11.8, TOWN],
  [13.65, TOWN], // 海因先上車
  [13.65 + TURNING, TOWN],
  [16.6, HOME],
];
const [LEAVES, RETURNS] = [0, 5]; // 時刻表上掉頭的那兩段
const KEEPS_RIGHT = 1.9; // 離路中間多遠

// 貨車此刻在哪。isMoving 走著；isBroken 輪子掉了；right 在路的哪一邊；turn 車頭比「朝美黛」多轉了多少
export function wagonAt(hour) {
  const at = TIMETABLE.findIndex(([from], i) => hour >= from && hour < (TIMETABLE[i + 1]?.[0] ?? from));
  const [from, start] = TIMETABLE[at] ?? [hour, HOME];
  const [to, end] = TIMETABLE[at + 1] ?? [hour + 1, HOME];
  const share = (hour - from) / (to - from);
  const isTurning = at === LEAVES || at === RETURNS;
  // 朝城裡是 1，朝美黛是 0。兩頭都往左繞半個圓，中間那一下會比停的地方多出去一點
  const toTown = at < 0 ? 0 : at === LEAVES ? share : at === RETURNS ? 1 - share : at < RETURNS ? 1 : 0;
  const swing = Math.sin(Math.PI * toTown) * KEEPS_RIGHT;
  return {
    along: lerp(start, end, share) + (at === RETURNS ? -swing : swing),
    right: Math.cos(Math.PI * toTown) * KEEPS_RIGHT,
    turn: at === RETURNS ? -Math.PI * toTown : Math.PI * toTown,
    isMoving: start !== end || isTurning,
    isBroken: start === BREAKS_AT && end === BREAKS_AT,
  };
}
