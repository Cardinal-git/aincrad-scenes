// 不跟群的野豬：在路邊一小塊地方走走停停。站哪只由時間和編號決定，沒有狀態，和牧草地上那一群同一個寫法。
import { TAU, hash } from '../lib/math.js';
import { pointOnRoad } from '../terrain/land.js';

const MOVES_EVERY = 11; // 秒
const POSES = ['graze', 'root', 'graze', 'look'];
const TRIES = 6;

// rows：[{ along 在路上第幾公尺, right 路的右邊幾公尺（負的是左邊）, within 走動的範圍, count 幾頭 }]
export const straysFrom = rows => rows.flatMap(({ along, right, within, count, comesBack }, row) => Array.from({ length: count }, (_, i) => ({ ...pointOnRoad(along, right), within, comesBack, seed: row * 7 + i + 1 })));

// canStandAt(x, y)：站不站得住。找不到地方就站在正中間
export function strayPlace(home, clock, canStandAt) {
  const turn = Math.floor(clock / MOVES_EVERY + hash(home.seed, 3));
  if (home.turn !== turn) {
    home.turn = turn;
    home.goal = { x: home.x, y: home.y };
    for (let i = 0; i < TRIES; i++) {
      const [angle, away] = [hash(turn, home.seed, i) * TAU, home.within * Math.sqrt(hash(turn, home.seed, i + 20))];
      const spot = { x: home.x + Math.cos(angle) * away, y: home.y + Math.sin(angle) * away };
      if (!canStandAt(spot.x, spot.y)) continue;
      home.goal = spot;
      break;
    }
    Object.assign(home.goal, { heading: hash(turn, home.seed, 40) * TAU, pose: POSES[Math.floor(hash(turn, home.seed, 41) * POSES.length)] });
  }
  return home.goal;
}
