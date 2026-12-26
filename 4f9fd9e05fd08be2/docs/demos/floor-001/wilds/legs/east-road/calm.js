// 沒有風的窪地：走進去風就小了；站著不動，所有的聲音都退開。
import { distance, easeFactor, smoothstep } from '../../lib/math.js';
import { SPOTS } from '../../terrain/land.js';

const RADIUS = 95;
export class WindlessHollow {
  hush = 0;
  isDone = true;

  // stillness 由 deeds 算，主程式不知道它；所以由 scene.js 接起來
  constructor() {
    this.stillness = () => 0;
  }

  update(dt, { player }) {
    const inside = 1 - smoothstep(RADIUS * 0.45, RADIUS, distance(player, SPOTS.hollow));
    const wanted = inside * (0.55 + 0.25 * this.stillness()); // 全退開的話，像聲音突然斷掉
    this.hush += (wanted - this.hush) * easeFactor(dt, 0.5);
  }

  reset() {
    this.hush = 0;
  }
}
