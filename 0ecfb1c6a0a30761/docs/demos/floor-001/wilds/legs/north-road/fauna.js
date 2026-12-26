// 北大路旁邊的動物：只有那三隻狼。
import { RoadWolves } from './wolves.js';

export async function createFauna(shared) {
  const pack = new RoadWolves(shared);
  return {
    pack,
    groups: {},
    get isThreatening() {
      return pack.isChasing;
    },
    update(dt, player, now) {
      pack.update(dt, player, now);
    },
  };
}
