// 換一段路、重新整理的時候，血、藥水、倒下帶到下一頁。都寫在網址裡（main.js 的 getPlace），沒有事的那幾項不寫。
import { STOPS } from '../terrain/land.js';
import { FALL, POTION } from './life-table.js';

const HERE = 'here'; // 倒下以後在原地坐起來

const now = () => Date.now() / 1000;

export function lifeInAddress(player, potion) {
  const { life, fellAt, heals, truceFor, isDown, wakesAt } = player;
  return {
    life: life < 100 ? Math.max(1, Math.round(life)) : null, // 換一段路、重新整理都不會變滿
    fell: now() - fellAt < FALL.again ? Math.round(fellAt) : null,
    down: isDown ? (wakesAt?.id ?? HERE) : null, // 還躺著，會在哪裡起來
    peace: truceFor > 0 ? truceFor.toFixed(1) : null,
    heals: heals.map(({ left, rate }) => `${left.toFixed(1)}_${rate.toFixed(2)}`).join('-') || null, // 每一瓶還會回多少、多快
    potions: potion.own < POTION.own ? potion.own : null,
    rest: potion.rest > 0 ? Math.ceil(now() + potion.rest) : null, // 什麼時候才能再喝
    owed: potion.owed ?? null,
  };
}

// 躺著的人先照樣躺著，走進去以後 main.js 再讓他起來
export function takeLife(params, player, potion) {
  const read = (name, fallback, low, high) => {
    const value = Number(params.get(name) ?? NaN);
    return Number.isFinite(value) ? Math.min(high, Math.max(low, value)) : fallback;
  };
  player.life = read('life', 100, 1, 100);
  player.fellAt = read('fell', -Infinity, 0, now());
  player.truceFor = read('peace', 0, 0, FALL.peace);
  player.heals = (params.get('heals') ?? '')
    .split('-')
    .map(one => one.split('_').map(Number))
    .filter(([left, rate]) => left > 0 && left <= 100 && rate > 0)
    .map(([left, rate]) => ({ left, rate }));
  if (params.has('down')) Object.assign(player, { life: 0, isDown: true, wakesAt: STOPS.find(({ id }) => id === params.get('down')) ?? null });
  potion.own = read('potions', potion.own, 0, 9);
  potion.rest = Math.min(POTION.rest, Math.max(0, read('rest', 0, 0, Infinity) - now()));
  potion.owed = params.has('owed') ? read('owed', null, 1, Infinity) : null;
}
