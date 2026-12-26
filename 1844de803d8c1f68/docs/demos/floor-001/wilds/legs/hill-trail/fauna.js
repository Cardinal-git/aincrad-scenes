// 森丘裡的動物：兩隻比手勢的偵察兵、三隻換東西的地精。
import { Goblins } from './goblins.js';
import { Scouts } from './scouts.js';

export async function createFauna(shared) {
  const scouts = new Scouts(shared);
  const goblins = new Goblins(shared);
  return {
    scouts,
    goblins,
    groups: {},
    get isThreatening() {
      return scouts.isChasing;
    },
    update(dt, player, now) {
      scouts.update(dt, player, now);
      goblins.update(dt, player, now);
    },
  };
}
