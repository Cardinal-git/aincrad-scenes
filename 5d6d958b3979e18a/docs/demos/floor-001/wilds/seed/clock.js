// 跟著世界的時段走。外殼只說現在是哪個時段、早中後哪一段（舊的外殼沒有），也不會先說接下來是什麼。
// 時段的界線是 The Seed 的預設值，剛好就是這裡的幾點到幾點。鐘在時段裡照世界的速度走，
// 走到底就停著等；世界換了時段，再用半分鐘接過去，天色和人都不會一下子跳。
import { smoothstep } from '../lib/math.js';

const PHASES = { morning: [6, 12], afternoon: [12, 17], evening: [17, 20], night: [20, 30] };
const PACE = 24 / (4.4 * 3600); // 世界的一天是 4.4 小時：每秒走幾小時
const TURNS_IN = 30; // 接到下一個時段要幾秒
const NEARLY = 0.02; // 停在時段結束前這麼一點，不敲下一個整點
// 差這麼多小時（離開很久才回來）就不慢慢接，直接換過去。知道早中後段時，鐘最多只會差兩個多小時
const TOO_FAR = 6;
const TOO_FAR_IN_PARTS = 3;
const GOES_BACK = 3; // 只超過幾小時就往回，不要多繞一整天

export const RAINS = { gentle_shower: true, clear_sky: false, passing_clouds: false };

const after = (from, to) => (((to - from) % 24) + 24) % 24; // 從 from 往後走幾小時會到 to
const isWithin = (hour, [from, to]) => after(from, hour) < to - from;
// part：0 早段、1 中段、2 後段。知道的話，鐘就只在那三分之一裡走
function rangeOf(phase, part) {
  const [from, to] = PHASES[phase];
  if (part === null) return [from, to];
  const third = (to - from) / 3;
  return [from + third * part, from + third * (part + 1)];
}

export class WorldClock {
  constructor() {
    this.phase = null; // null：不知道，鐘自己走
    this.part = null;
    this.range = null;
    this.turning = null; // { from, way, share }
  }

  get isLed() {
    return this.phase !== null;
  }

  // hour：現在幾點；isSeen：玩家已經在走了。回傳現在該是幾點；和 hour 不同就是要直接換過去
  hear(phase, part, hour, isSeen) {
    const next = Object.hasOwn(PHASES, phase ?? '') ? phase : null;
    const third = next !== null && [0, 1, 2].includes(part) ? part : null;
    if (next === this.phase && third === this.part) return hour;
    const isFirst = this.phase === null; // 先進場逛、之後才登入：原本的時刻是這一層自己的，和世界無關
    Object.assign(this, { phase: next, part: third, turning: null, range: next && rangeOf(next, third) });
    if (next === null || isWithin(hour, this.range)) return hour;
    const [from, to] = this.range;
    const past = after(to, hour); // 已經超過那個時段多久
    const way = past < GOES_BACK ? -past - NEARLY : after(hour, from) + NEARLY;
    if (!isSeen || isFirst || way > (third === null ? TOO_FAR : TOO_FAR_IN_PARTS)) return (from + (to - from) / 3) % 24; // 不知道過了多久：猜三分之一
    this.turning = { from: hour, way, share: 0 };
    return hour;
  }

  // 只在 isLed 的時候叫。seconds：真的過了幾秒
  update(seconds, hour) {
    const { turning } = this;
    if (turning) {
      turning.share = Math.min(1, turning.share + seconds / TURNS_IN);
      const now = (turning.from + turning.way * smoothstep(0, 1, turning.share) + 24) % 24;
      if (turning.share === 1) this.turning = null;
      return now;
    }
    const [from, to] = this.range;
    return (from + Math.min(to - from - NEARLY, after(from, hour) + seconds * PACE)) % 24;
  }
}
