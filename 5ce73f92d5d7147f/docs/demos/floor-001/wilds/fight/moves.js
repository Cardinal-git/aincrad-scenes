// 每一招多快、多遠、多痛，和判定。只有數字和計算，不碰畫面。
// 出處：第 28 層的 scent-rules.js 與 main.js（@clktease，MIT）。手感的數字照搬，兩層之間不用重學；
// 只有「多痛」換成這一層的血量，roll 改成這裡的方向（負的是右上往左下）。
import { clamp, distance, wrapAngle } from '../lib/math.js';

export const FULL_LIFE = 615; // 玩家的血。player.life 是 0～100，畫面上寫的數字照這個換算
export const POWER = 40; // 起始那把劍的攻擊

const DEGREE = Math.PI / 180;

// share 是攻擊力的幾倍；range 幾公尺、arc 幾度打得到；lasts 一招幾秒、rest 幾秒後才能再出；push 推多遠
export const MOVES = {
  basic: { name: '攻擊', share: 0.5, range: 2.5, arc: 100, lasts: 0.42, rest: 0.45, push: 2.5, roll: -20, tint: '#cfe9ff' },
  0: { skill: true, name: '水平斬', share: 1.08, range: 2.9, arc: 170, lasts: 0.55, rest: 1.8, push: 5, roll: 0, tint: '#63edff' },
  1: { skill: true, name: '斜斬', share: 1.29, range: 3.0, arc: 110, lasts: 0.46, rest: 1.3, push: 7, roll: -38, tint: '#ffbb55' },
  2: { skill: true, name: '垂直斬', share: 2, range: 3.4, arc: 55, shownArc: 140, lasts: 0.7, rest: 2.4, push: 2, roll: -90, tint: '#b7a0ff', floors: true },
};
export const SKILLS = [0, 1, 2];
export const DODGE = { far: 4.5, lasts: 0.32, untouchable: 0.28, rest: 0.8 };

export const SHINES_AT = 0.18; // 一招的第幾成：劍光出來
export const LANDS_AT = 0.45; // 打到
export const CHAINS_AT = 0.7; // 劍技可以接在上一招的尾巴
export const SLOWS_TO = 0.35; // 揮劍時走多慢
const TURNS_FOR = 2.5; // 比打得到再遠這麼多的，也會轉過去面向牠
const BODY = 0.8; // 對方身體有多大
const LEEWAY = 0.25;

// power：招式倍率的基數，1 倍砍掉這種怪多少血（各招幾倍在上面的 share，普攻是一半）。沒登入、伺服器沒說，就照起始那把劍
export const damageOf = (move, power = POWER) => Math.round(power * move.share);
export const shownLife = life => Math.ceil((clamp(life, 0, 100) / 100) * FULL_LIFE);

const offTo = (from, at) => Math.abs(wrapAngle(Math.atan2(at.y - from.y, at.x - from.x) - from.heading));

// 前方最近的一隻：出招時轉過去面向牠
export function nearestAhead(player, foes, move) {
  let best = null;
  let near = move.range + TURNS_FOR;
  for (const foe of foes) {
    const away = distance(foe, player);
    if (away >= near || Math.cos(offTo(player, foe)) <= -0.5) continue;
    [best, near] = [foe, away];
  }
  return best;
}

export const isInArc = (player, foe, { range, arc }) => distance(foe, player) <= range + BODY && offTo(player, foe) <= (arc * DEGREE) / 2 + LEEWAY;

// 閃避往前滑：開頭快、後面慢。share 是做到第幾成，回傳每秒幾公尺
export const dodgeSpeed = share => (DODGE.far / DODGE.lasts) * 2 * (1 - share);
