// 現在怎麼回血。只有計算；數字在 life-table.js。
import { MENDS, RESTED, TOGETHER } from './life-table.js';

// sits：坐著；byFire：坐在火堆旁；inTown：城裡、村子；isRested：在旅店住過；hasCompany：旁邊有人也坐著
export function mendingFor({ sits, byFire, inTown, isRested, hasCompany }) {
  if (sits && byFire) return MENDS.fire;
  if (inTown) return MENDS.town;
  if (sits) return hasCompany ? { ...MENDS.ground, rate: MENDS.ground.rate * TOGETHER.times } : MENDS.ground;
  return isRested ? { ...MENDS.field, most: Math.max(MENDS.field.most, RESTED.most) } : MENDS.field;
}

// 過了 dt 秒，血變多少。quiet：多久沒挨打；isFighting：正在打
export function mend(life, dt, { wait, rate, most }, { quiet, isFighting }) {
  if (life >= most || quiet < wait || isFighting) return life;
  return Math.min(most, life + rate * dt);
}
