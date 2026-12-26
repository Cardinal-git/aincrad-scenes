// 走丟的時候說一聲路在哪邊。只說方向，不畫箭頭；在路上、在有事可做的地方都不出聲。
import { distance, wrapAngle } from '../lib/math.js';
import { ROAD_LENGTH, SPOTS, STOPS, pointOnRoad } from '../terrain/land.js';

const OFF_ROAD = 24; // 離路這麼遠才算走開
const NEAR_SOMETHING = 34; // 離有名字的地方這麼近，就是自己想來看的
const LOST_AFTER = 11; // 走開這麼久才提
const AGAIN_AFTER = 70;
const OPENING_AFTER = 6.5; // 進場後，地名那一行淡掉才說

const AT_THE_END = 45; // 路的最後這幾公尺，也就是走到村子裡了
const ASKS_AFTER = 12; // 到了以後先讓人看看，這麼久才說接下來往哪

const sideOf = turn => {
  if (Math.abs(turn) < 0.6) return '前面';
  if (Math.abs(turn) > 2.5) return '後面';
  return turn > 0 ? '左邊' : '右邊';
};

export class WayFinder {
  // isNew：剛從頭開始走的人，開場多說一句；exits：這一段的出口，isOnward(做過的事, 玩家) 是主線往前的那一個
  // waits()：現在有更要緊的話（第一課），開場那句晚一點說
  constructor({ hud, exits, done, isNew, waits = () => false }) {
    Object.assign(this, { hud, exits, done, waits, openingIn: isNew ? OPENING_AFTER : -1, away: 0, arrivedFor: 0, quietFor: 0 });
  }

  update(dt, player, yaw) {
    this.quietFor -= dt;
    if (this.openingIn > 0 && !this.waits()) {
      this.openingIn -= dt;
      const next = STOPS.find(stop => stop.along > player.along + 12);
      if (this.openingIn <= 0 && next) this.hud.sayIfIdle(`沿路走到${next.name}。`, 5);
    }
    if (this.#pointOnward(dt, player, yaw)) return; // 已經走到了：說接下來往哪，不說路在哪
    const isAway = player.offRoad > OFF_ROAD && !Object.values(SPOTS).some(spot => distance(spot, player) < NEAR_SOMETHING);
    this.away = isAway ? this.away + dt : 0;
    if (this.away < LOST_AFTER || this.quietFor > 0) return;
    this.hud.sayIfIdle(`路在${this.#sideTo(pointOnRoad(player.along), player, yaw)}。`, 4);
    this.quietFor = AGAIN_AFTER;
  }

  #sideTo(spot, player, yaw) {
    return sideOf(wrapAngle(Math.atan2(spot.y - player.y, spot.x - player.x) - yaw));
  }

  // 走到村子裡，不知道下一段從哪個口出去。回傳是不是已經走到了
  #pointOnward(dt, player, yaw) {
    const onward = this.exits.find(exit => exit.isOnward?.(this.done, player));
    if (!onward || player.along < ROAD_LENGTH - AT_THE_END) return false;
    const away = distance(onward.spot, player);
    this.arrivedFor += dt;
    if (this.arrivedFor < ASKS_AFTER || this.quietFor > 0 || away < onward.reach + 8) return true;
    const steps = Math.max(10, Math.round(away / 0.75 / 10) * 10);
    this.hud.sayIfIdle(`${onward.text}，${this.#sideTo(onward.spot, player, yaw)}約 ${steps} 步。`, 5.5);
    this.quietFor = AGAIN_AFTER;
    return true;
  }
}
