// 沼地和谷口的動物：狗頭人、霧鷺、奧圖家的牛。
import { CowBody } from '../../beasts/cow-body.js';
import { createFurMaterial } from '../../beasts/fur.js';
import { Flock, scatterOn } from '../../beasts/flock.js';
import { Herons } from '../../beasts/heron.js';
import { distance, hash, lerp } from '../../lib/math.js';
import { offsetFrom } from '../../lib/offset.js';
import { SPOTS, STOP_AT, pointOnRoad, waterDepth } from '../../terrain/land.js';
import { Kobolds } from './kobolds.js';

const { corral, heronry, nest, pasture, pool, snare } = SPOTS;

// 牛早上出去、傍晚回來，都從「牛先走」那塊牌子前面過馬路。一隻接一隻，不趕
export const COW_WALKS = { out: [6.6, 7.7], back: [16.6, 17.7] };
const CROSSING = pointOnRoad(STOP_AT.cows - 18, 0);
const WAY = [
  corral,
  pointOnRoad(STOP_AT.cows + 90, -8),
  pointOnRoad(STOP_AT.cows + 14, -7),
  CROSSING,
  pointOnRoad(STOP_AT.cows - 34, 10),
  pasture,
];
const LENGTHS = WAY.slice(1).map((p, i) => distance(p, WAY[i]));
const TOTAL = LENGTHS.reduce((sum, length) => sum + length, 0);
export function alongWay(share) {
  let left = Math.min(1, Math.max(0, share)) * TOTAL;
  for (let i = 0; i < LENGTHS.length; i++) {
    if (left <= LENGTHS[i] || i === LENGTHS.length - 1) {
      const t = left / LENGTHS[i];
      return {
        x: lerp(WAY[i].x, WAY[i + 1].x, t),
        y: lerp(WAY[i].y, WAY[i + 1].y, t),
        heading: Math.atan2(WAY[i + 1].y - WAY[i].y, WAY[i + 1].x - WAY[i].x),
      };
    }
    left -= LENGTHS[i];
  }
  return WAY.at(-1);
}
// 這群牛走到哪了：0 在牛欄、1 在草地；null 表示沒有在走
export function herdProgress(hour) {
  const { out, back } = COW_WALKS;
  if (hour >= out[0] && hour < out[1]) return (hour - out[0]) / (out[1] - out[0]);
  if (hour >= back[0] && hour < back[1]) return 1 - (hour - back[0]) / (back[1] - back[0]);
  return null;
}

function createCows({ scene, quality, sound }) {
  const { material } = createFurMaterial();
  const count = { desktop: 7, laptop: 5, phone: 3 }[quality.name];
  const herd = new Flock({
    scene,
    quality,
    count,
    centre: offsetFrom(pasture, -20, 120),
    near: 330,
    shyWithin: 2.4,
    makeBody: i =>
      new CowBody({
        simple: quality.name !== 'desktop',
        material,
        seed: hash(i, 851),
        size: 0.95 + 0.12 * hash(i, 852),
        kind: [0, 1, 0, 2, 3, 0, 1][i],
      }),
    onVoice: cow => sound.at(hash(cow.index, Math.floor(cow.x)) > 0.6 ? 'moo' : 'cowbell', cow),
    voiceEvery: 24,
    goalOf(i, { hour, clock }) {
      const walked = herdProgress(hour);
      if (walked !== null) {
        const isOut = hour < 12;
        const lag = i * 0.034;
        const share = isOut ? walked * 1.25 - lag : 1 - ((1 - walked) * 1.25 - lag);
        const at = alongWay(share);
        const aside = (hash(i, 853) - 0.5) * 1.6;
        return {
          x: at.x - Math.sin(at.heading) * aside,
          y: at.y + Math.cos(at.heading) * aside,
          heading: at.heading + (isOut ? 0 : Math.PI),
          pose: 'stand',
          pace: 1.15,
        };
      }
      if (hour > COW_WALKS.out[1] && hour < COW_WALKS.back[0])
        return scatterOn(pasture, i, clock, { reach: 17, every: 34, salt: 854, lies: 0.3 });
      const angle = i * 0.9;
      return {
        x: corral.x + Math.cos(angle) * (2.5 + 1.9 * (i % 3)),
        y: corral.y + Math.sin(angle) * (2.5 + 1.9 * (i % 3)),
        heading: i * 1.7,
        pose: i % 3 ? 'lie' : 'stand',
      };
    },
  });
  return herd;
}

// 鷺站在水只到膝蓋的地方
function findShallows() {
  const spots = [];
  const around = [
    heronry,
    offsetFrom(pool, -26, -4),
    offsetFrom(snare, 26, -20),
    offsetFrom(nest, 30, 26),
    { x: 330, y: 620 },
    { x: 470, y: 900 },
    { x: 420, y: 1120 },
    { x: 300, y: 700 },
  ];
  around.forEach((centre, n) => {
    for (let i = 0; i < 90; i++) {
      const at = { x: centre.x + (hash(i, n, 861) - 0.5) * 44, y: centre.y + (hash(i, n, 862) - 0.5) * 44 };
      const deep = waterDepth(at.x, at.y);
      if (deep > 0.08 && deep < 0.32) {
        spots.push(at);
        return;
      }
    }
  });
  return spots;
}

export async function createFauna(shared) {
  const kobolds = new Kobolds(shared);
  const herons = new Herons(shared, findShallows());
  const cows = createCows(shared);
  return {
    kobolds,
    herons,
    cows,
    groups: {},
    isBending: false, // 玩家正彎腰去撿劍；由 deeds 設定
    isArmed: true,
    get isThreatening() {
      return kobolds.isThreatening;
    },
    update(dt, player, now) {
      kobolds.update(dt, player, { hour: now.hour, snap: now.snap, isArmed: this.isArmed, isBending: this.isBending });
      herons.update(dt, player);
      cows.update(dt, player, now);
    },
  };
}
