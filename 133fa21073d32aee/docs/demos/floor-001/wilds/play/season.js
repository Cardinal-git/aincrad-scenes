// 一年只有一次的事。看真的日曆（台灣時間），不看遊戲裡的時鐘，所以全世界的人看到的是同一天。
// 會開花的樹：十二月三十日那一整天，遊戲裡只要是夜裡就開著；前兩週，五個地方的居民會各說一句。
import { hash } from '../lib/math.js';

const TAIPEI = 8 * 3600e3;
const BLOOM = { month: 12, day: 30 };
const RUMOUR_DAYS = 15;

// 好天氣：一年五天，風、溫度、灰塵、小蟲全部剛好。哪五天看年份算，兩次之間至少隔五十天，不說為什麼
const FINE_DAYS = 5;
const EVERY = 73;
export const fineDaysOf = year => Array.from({ length: FINE_DAYS }, (_, k) => k * EVERY + 9 + Math.floor(21 * hash(year, k, 1301)));
const dayOfYear = local =>
  Math.floor(
    (Date.UTC(local.getUTCFullYear(), local.getUTCMonth(), local.getUTCDate()) - Date.UTC(local.getUTCFullYear(), 0, 1)) / 86400e3,
  ) + 1;

export function seasonAt(date) {
  const local = new Date(date.getTime() + TAIPEI);
  const [month, day] = [local.getUTCMonth() + 1, local.getUTCDate()];
  const isDecember = month === BLOOM.month;
  return {
    isFine: fineDaysOf(local.getUTCFullYear()).includes(dayOfYear(local)),
    isRumour: isDecember && day >= BLOOM.day - RUMOUR_DAYS && day <= BLOOM.day,
    isBloomDay: isDecember && day === BLOOM.day,
    isDayAfter: isDecember && day === BLOOM.day + 1,
  };
}

// 花開到幾成：天黑以後慢慢開，天亮以前謝
export function bloomShare(hour) {
  const since = (hour - 18.4 + 24) % 24; // 天黑起過了幾小時
  if (since > 11.4) return 0;
  return Math.min(1, since / 1.1, (11.4 - since) / 0.5);
}

// 〈鐘不能敲〉走到第幾段（1～5），平常是 0。等伺服器把世界的事告訴頁面以前，只有網址加 ?bell=1～5 看得到
export function bellStageOf(params) {
  const stage = Number(params.get('bell'));
  return Number.isInteger(stage) && stage >= 1 && stage <= 5 ? stage : 0;
}
export const BELL_STAGE = bellStageOf(new URLSearchParams(globalThis.location?.search ?? ''));

// 這一趟聽得到哪幾座報時：第三、四段霍倫卡的塔鐘包起來了；第五段拆了皮套，襯裡忘在裡面，悶一點
export function chimesOn(stage, chimes) {
  if (stage === 3 || stage === 4) return chimes.filter(([town]) => town !== 'horunka');
  return stage === 5 ? chimes.map(([town, spot]) => [town === 'horunka' ? 'horunka-dull' : town, spot]) : chimes;
}
