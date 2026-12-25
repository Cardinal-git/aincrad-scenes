// 第一趟路的時間跟著玩家走。
// 這段路最好的一刻在傍晚的狼丘。不管用走的、用跑的，還是一路停下來看，走到那裡都要是傍晚：
// 走到幾成，時鐘至少就到幾成，抵達時正好敲鐘；還沒遇到狼之前，太陽也不會下山。
// 只管單人的第一趟。玩家自己調過時刻就放手；多人共用的世界時鐘不能這樣用。
import { ROAD_LENGTH } from '../../terrain/land.js';

const ARRIVAL_HOUR = 17; // 用走的抵達霍倫卡的時刻，也是敲鐘的時刻
const ARRIVES_AT = ROAD_LENGTH - 60; // 看得見村口的地方
const DUSK_WAITS_AT = 17.35;

export class FirstJourney {
  constructor(startHour) {
    this.startHour = startHour;
    this.isOver = false;
  }

  restart() {
    this.isOver = false;
  }

  end() {
    this.isOver = true;
  }

  // 回傳這一刻該是幾點
  adjust(hour, along, hasMetWolves) {
    if (this.isOver) return hour;
    const progress = Math.min(1, along / ARRIVES_AT);
    const keepingPace = this.startHour + (ARRIVAL_HOUR - this.startHour) * progress;
    const atLeast = Math.max(hour, keepingPace);
    if (progress === 1) this.end();
    return hasMetWolves ? atLeast : Math.min(DUSK_WAITS_AT, atLeast);
  }
}
