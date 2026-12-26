// 塔前林子裡的動物：巡邏的狗頭人。鳥只到塔影線為止。
import { Patrol } from './patrol.js';

export async function createFauna(shared) {
  const isPhone = shared.quality.name === 'phone';
  const patrols = [
    new Patrol(shared, { from: 0.62, count: isPhone ? 2 : 3 }),
    new Patrol(shared, { from: 0.12, count: isPhone ? 1 : 2 }),
  ];
  return {
    patrols,
    groups: {},
    get isThreatening() {
      return patrols.some(({ isChasing }) => isChasing);
    },
    update(dt, player, now) {
      for (const patrol of patrols) patrol.update(dt, player, now);
    },
  };
}
