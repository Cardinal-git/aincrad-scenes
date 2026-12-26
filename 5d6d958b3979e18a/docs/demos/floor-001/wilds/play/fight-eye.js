// 打鬥的鏡頭：看著正在打的那一隻、人和牠一起放進畫面；玩家一轉鏡頭就聽玩家的。畫面外有東西要撲過來，說是哪一邊。
// 只有計算，不碰畫面。擺鏡頭的是 follow-camera.js，畫面邊緣的光和按鍵在 fight-watch.js。
import { clamp, distance, easeFactor, lerp, smoothstep, wrapAngle } from '../lib/math.js';

// 所有的數字都在這裡。長度公尺、角度弧度、時間秒
export const EYE = {
  // 擺在哪。away 離人多遠；shoulder 偏右多少；beside 再繞到旁邊幾度，牠才不會被自己的背擋住；tilt 往下看多少；
  // zoom 最多拉近幾倍；foeAt 牠在畫面的哪裡（-1～1，右和上是正的）
  // far：牠離自己超過 beyond 公尺，鏡頭就退回平常的距離，最多只拉近 zoom 倍；靠過來再拉近
  // sky：畫面最上面留幾成給天空和遠處的樹，看得到地平線
  // self：自己先保住，再擺牠。頭頂不出畫面；身上 height 公尺高的地方不能低於畫面的 low。自己在畫面多左邊，只看 shoulder 和 beside，見 selfAt
  wide: { away: 3.1, shoulder: 0.5, beside: 0.27, tilt: 0.2, zoom: 1.6, foeAt: [0.1, 0.12], far: { beyond: 5, zoom: 1.2 }, self: { height: 0.75, low: -0.88 } },
  square: { away: 3.2, shoulder: 0.48, beside: 0.25, tilt: 0.24, zoom: 1.6, foeAt: [0.12, 0.12], far: { beyond: 5, zoom: 1.2 }, self: { height: 0.75, low: -0.8 } },
  // 直拿的手機：腰要在搖桿上面，看得到自己出招和閃開；牠要在右手那排鈕上面，小一點沒關係。轉得慢一點
  tall: { away: 3.3, shoulder: 0.19, beside: 0.08, tilt: 0.22, zoom: 1.6, foeAt: [0.2, 0.3], sky: 0.1, self: { height: 0.95, low: -0.3 }, fills: 0.41, slower: 1.15 },
  comesIn: 2.4, // 每秒靠近的比例
  zoomPace: 2,
  widens: { over: 2.5, to: 1, pace: 7 }, // 鏡頭轉得比這快的時候先看寬一點，早點看到牠
  fills: 0.33, // 想讓牠佔畫面高度的幾成，拉近幾倍照這個算
  bulk: { wolf: 2.1 }, // 連毛帶角看起來幾公尺高。沒寫的：身高乘 1.45
  backs: 0.35, // 比野豬大的，每多一公尺鏡頭退開幾成
  perFoe: 0.5, // 每多一隻退幾公尺
  mostBack: 1.5,
  backPace: 1, // 退開慢慢來
  inPace: 2.2, // 靠回去快一點，牠已經衝過來了
  crown: 1.8, // 頭頂多高
  farOver: 1, // 前後各半公尺慢慢換，不會在五公尺上下來回跳
  // 背後是牆，鏡頭快貼到自己身上（不到 cramped 公尺）：從旁邊挑一個看得到自己的角度，每隔 picksEvery 秒看一次；背後空了就回來
  cramped: 1.7,
  opens: 2.4,
  picksEvery: 0.35,
  sidePace: 2.5,
  sides: [-0.4, 0.4, -0.8, 0.8, -1.2, 1.2, -1.6, 1.6],
  // 什麼時候轉、轉多久。牠還在畫面裡就不動；快出去了，或偏出 off 這麼多，才一次轉到位，頭尾緩、中間快
  off: (50 * Math.PI) / 180,
  slack: { away: 0.6, self: 0.35 }, // 往外、往自己背後各容許到畫面半邊的幾成
  anew: 0.25, // 轉到一半，牠又動了這麼多就重新起算
  turns: { short: 0.42, half: 0.5, whole: 0.8 }, // 差一點、差 90 度、差 180 度各轉幾秒
  quick: { short: 0.36, half: 0.45, whole: 0.5 }, // 另一種：再遠都半秒內。拍片比較用，沒有在用
  foresees: 0.12, // 衝過來的，看牠幾秒後會到的地方
  nods: 5, // 上下跟著牠的快慢
  // 誰
  lingers: 0.7, // 打倒的那一刻先不動，這麼多秒後才看下一隻
  within: 15, // 這麼近、正在打的才看
  lets: 20, // 這麼遠就放手
  recent: 6, // 打過牠幾秒內都算在打
  yields: 1, // 玩家轉過鏡頭之後，幾秒內不去帶
  meant: 0.03, // 轉了這麼多才算玩家要轉，點一下滑鼠的抖動不算
  picks: 0.35, // 玩家自己轉到誰面前（差這麼多以內），就改看誰
  tooClose: 1, // 貼在身上的時候方向亂跳，先不跟
  flees: { speed: 3, off: 1.9, quiet: 1.2 }, // 背對著牠跑、也沒在出招：不把人轉回去
  steers: { eases: 6, holds: 1.1, anew: 0.6 }, // 鏡頭自己轉的時候，按著的方向不跟著變，見 steer
  warnWithin: 16,
  knows: 2, // 打倒過幾隻以後，不必再寫驚嘆號：看身體就知道
};

const BOAR = 1.3;
export const bulkOf = foe => EYE.bulk[foe.alike ?? foe.kind] ?? foe.tall * 1.45;
// 牠在 away 公尺外、畫面在 1 公尺外看得到 sees 公尺高：拉近幾倍
export const zoomFor = (foe, away, sees, { zoom, fills = EYE.fills, far }, farShare = 0) => clamp((fills * away * sees) / bulkOf(foe), 1, far ? lerp(zoom, far.zoom, farShare) : zoom);
// 牠算多遠：0 在身邊，1 遠了
export const farShareOf = ({ far }, away) => (far ? smoothstep(far.beyond - EYE.farOver / 2, far.beyond + EYE.farOver / 2, away) : 0);
// 牠越大、來得越多，站得越遠
export const awayFor = (rig, foe, count = 1) => rig.away * (1 + EYE.backs * Math.max(0, bulkOf(foe) - BOAR)) + Math.min(EYE.mostBack, EYE.perFoe * (count - 1));

export const shapeOf = aspect => (aspect < 0.8 ? 'tall' : aspect < 1.55 ? 'square' : 'wide');

const bearing = (from, to) => Math.atan2(to.y - from.y, to.x - from.x);
const isHostile = foe => !foe.isGone && foe.awake !== false && (foe.isAngry || foe.isComing || (foe.sinceHit ?? Infinity) < EYE.recent);
// 馬上要衝、正在衝、正在撲
const isStriking = foe => foe.chargesIn !== null || (foe.mood === 'charge' && !foe.isHalted) || Boolean(foe.bite);

// 正在衝的，下一刻會在哪
const ahead = foe => {
  const far = isStriking(foe) && foe.chargesIn === null ? foe.speed * EYE.foresees : 0;
  return { x: foe.x + Math.cos(foe.heading) * far, y: foe.y + Math.sin(foe.heading) * far };
};

// 鏡頭朝 yaw 的時候在哪裡
export function lensAt(player, yaw, { away, shoulder, beside, tilt }) {
  const back = away * Math.cos(tilt);
  return {
    x: player.x + Math.sin(yaw) * shoulder - Math.cos(yaw + beside) * back,
    y: player.y - Math.cos(yaw) * shoulder - Math.sin(yaw + beside) * back,
  };
}

// 鏡頭看的是人前面 LOOKS_AHEAD 公尺的那一點，所以繞到旁邊時，視線比 yaw 再偏這麼多
export const LOOKS_AHEAD = 2;
export const slantOf = ({ away, beside, tilt }) => {
  const back = away * Math.cos(tilt);
  return Math.atan2(back * Math.sin(beside), back * Math.cos(beside) + LOOKS_AHEAD);
};

// 自己在畫面中間往左幾弧度。轉鏡頭是繞著自己轉，所以永遠一樣
export const selfAt = rig => rig.beside + Math.atan(rig.shoulder / (rig.away * Math.cos(rig.tilt))) - slantOf(rig);

// 朝哪裡看，牠才會在畫面的 foeAt 那裡。half：畫面左右各看得到幾弧度
export function yawFor(player, foe, rig, half) {
  let yaw = bearing(player, foe);
  for (let i = 0; i < 4; i++) {
    yaw = bearing(lensAt(player, yaw, rig), foe) + half * rig.foeAt[0] - slantOf(rig);
  }
  return wrapAngle(yaw);
}

// 差 off 弧度要轉幾秒
export function secondsFor(off, { short, half, whole } = EYE.turns, slower = 1) {
  const share = Math.abs(off) / (Math.PI / 2);
  return slower * (share < 1 ? lerp(short, half, share) : lerp(half, whole, Math.min(1, share - 1)));
}

// 轉到一半的時候轉了幾成（of）、原本的速度還剩多少（kept）。頭尾緩、中間快；接得上轉之前的速度
const glide = u => ({ of: u * u * (3 - 2 * u), kept: u * (1 - u) * (1 - u) });

export class FightEye {
  constructor({ isOn = true } = {}) {
    this.isOn = isOn;
    this.target = null;
    this.isLeading = false;
    this.pace = 0; // 鏡頭現在每秒轉多少
    this.turn = null; // 正在轉的這一次：{ wanted 起算時要朝哪, whole 那時差多少, to 現在要轉多少, at 轉了多少, pace 開始時的速度, seconds 轉幾秒, done 過了幾秒 }
    this.turns = EYE.turns;
    this.sinceTurned = Infinity;
    this.meant = 0;
    this.beaten = 0;
    this.known = new Set();
    this.foes = [];
    this.threats = { left: 0, right: 0, behind: 0 };
    this.steerYaw = null;
    this.refuses = false; // 該轉過去卻沒轉：還沒開打
    this.blows = new WeakMap(); // 每一隻：上次看的時候，被打到之後過了幾秒
  }

  // 換了地方：剛才在看誰、往哪邊走都不算了
  letGo() {
    Object.assign(this, { target: null, isLeading: false, refuses: false, turn: null, pace: 0, wanted: undefined, steerYaw: null });
  }

  // 玩家自己轉了多少（每一格都說，沒轉就是 0）；isHeld：拖著還沒放開
  turned(amount, dt, isHeld = false) {
    if (isHeld) {
      this.sinceTurned = 0;
      return;
    }
    this.meant = Math.max(0, this.meant - dt * 0.15) + amount;
    if (this.meant < EYE.meant) {
      this.sinceTurned += dt;
      return;
    }
    this.meant = Math.min(this.meant, EYE.meant * 1.5);
    this.sinceTurned = amount > 0 ? 0 : this.sinceTurned + dt;
  }

  // 每一格一次。view：{ yaw }；half：畫面左右各看得到幾弧度；rig：EYE 裡的一種；mayPlay：現在能打
  // 回傳這一格鏡頭該自己轉幾弧度
  update(dt, { player, foes, yaw, half, rig, fight, mayPlay }) {
    this.#countBeaten(foes);
    this.foes = mayPlay ? foes.filter(foe => isHostile(foe) && distance(foe, player) < EYE.within) : [];
    this.#choose(dt, player, foes, yaw, mayPlay);
    const { target } = this;
    let step = 0;
    this.isLeading = Boolean(target) && this.isOn && this.sinceTurned > EYE.yields && !this.#isFleeing(player, target, fight);
    if (this.isLeading) {
      if (distance(player, ahead(target)) > EYE.tooClose || this.wanted === undefined) this.wanted = yawFor(player, ahead(target), rig, half);
      step = this.#turnTo(this.wanted, yaw, dt, { half, rig, mayWhip: fight.isDrawn });
    } else {
      this.refuses = false;
      this.pace = 0;
      this.turn = null;
      this.wanted = undefined;
    }
    this.#watchOut(dt, player, yaw + step, half, rig, foes);
    return step;
  }

  #turnTo(wanted, yaw, dt, { half, rig, mayWhip }) {
    const off = wrapAngle(wanted - yaw);
    this.refuses = !this.turn && !mayWhip && Math.abs(off) > EYE.off; // 還沒開打，不要突然把人轉過去：邊緣的光會說
    if (this.refuses) return 0;
    if (!this.turn) {
      this.pace = 0;
      const slack = Math.min(EYE.off, half * (off > 0 ? EYE.slack.self : EYE.slack.away)); // 自己在左邊：牠往左跑會躲到自己背後
      if (Math.abs(off) < slack) return 0;
      this.#startTurn(yaw, off, rig);
    }
    const moved = wrapAngle(wanted - this.turn.wanted); // 轉的時候牠還在動：動得多就從現在的速度重新算，才不會突然甩過去
    if (this.target !== this.turn.target || Math.abs(moved) > EYE.anew) this.#startTurn(yaw, off, rig);
    else this.turn.to = this.turn.whole + moved;
    return this.#keepTurning(yaw, dt);
  }

  #startTurn(yaw, off, { slower }) {
    const isBackwards = Math.abs(off) > 2 && Math.abs(this.pace) > 1 && Math.sign(off) !== Math.sign(this.pace);
    if (isBackwards) off += Math.sign(this.pace) * Math.PI * 2; // 已經往這邊轉了，不要中途折返
    this.turn = { target: this.target, wanted: yaw + off, at: 0, whole: off, to: off, pace: this.pace, seconds: secondsFor(off, this.turns, slower), done: 0 };
  }

  #keepTurning(yaw, dt) {
    const { turn } = this;
    turn.done = Math.min(turn.seconds, turn.done + dt);
    const { of, kept } = glide(turn.done / turn.seconds);
    const at = turn.to * of + turn.pace * turn.seconds * kept;
    const step = at - turn.at;
    turn.at = at;
    this.pace = dt ? step / dt : 0;
    if (turn.done >= turn.seconds) this.turn = null;
    return step;
  }

  // 看誰：一直看同一隻，直到牠倒下、走遠、不打了。剛被我打到的別隻、玩家自己轉過去看的那隻，換成牠
  #choose(dt, player, foes, yaw, mayPlay) {
    this.lingersFor = this.target?.isGone ? EYE.lingers : Math.max(0, (this.lingersFor ?? 0) - dt);
    const isFresh = foe => foe.sinceHit < 0.05 && foe.sinceHit < (this.blows.get(foe) ?? Infinity); // 每打到一次只算一次：停頓的時候秒數不走
    const struck = this.foes.find(foe => foe !== this.target && isFresh(foe) && !((this.target?.sinceHit ?? Infinity) < 0.05));
    for (const foe of foes) this.blows.set(foe, foe.sinceHit ?? Infinity);
    if (this.target && (!mayPlay || !foes.includes(this.target) || !isHostile(this.target) || distance(this.target, player) > EYE.lets)) this.target = null;
    if (!mayPlay) return;
    if (struck) this.target = struck;
    if (this.sinceTurned > 0.2 && this.wasTurning) {
      const off = foe => Math.abs(wrapAngle(bearing(player, foe) - yaw));
      const [faced] = this.foes.filter(foe => off(foe) < EYE.picks).sort((a, b) => off(a) - off(b));
      if (faced) this.target = faced;
    }
    this.wasTurning = this.sinceTurned <= 0.2;
    if (!this.lingersFor) this.target ??= this.foes.reduce((best, foe) => (!best || distance(foe, player) < distance(best, player) ? foe : best), null);
  }

  // 換一隻：從現在這隻往右數
  next(player) {
    const { foes, target } = this;
    if (foes.length < 2 || !target) return false;
    const from = bearing(player, target);
    const turnTo = foe => (foe === target ? Infinity : (((from - bearing(player, foe)) % (Math.PI * 2)) + Math.PI * 2) % (Math.PI * 2));
    this.target = foes.reduce((best, foe) => (turnTo(foe) < turnTo(best) ? foe : best));
    this.sinceTurned = Infinity;
    this.wasTurning = false;
    return true;
  }

  #isFleeing(player, target, fight) {
    const { speed, off, quiet } = EYE.flees;
    return player.speed > speed && !(fight.sinceSwing < quiet) && !fight.slide && Math.abs(wrapAngle(bearing(player, target) - player.heading)) > off;
  }

  // 按著的方向是朝哪裡走。鏡頭自己轉的時候，已經按著的不跟著變，不然跑著跑著會自己掉頭；放開再按，才照新的鏡頭
  steer(dt, { forward, right }, player, yaw) {
    const { eases, holds, anew } = EYE.steers;
    const goal = this.isLeading && !this.refuses && distance(player, this.target) > EYE.tooClose ? bearing(player, this.target) : yaw;
    const isMoving = Math.hypot(forward, right) > 0.08;
    const pushed = Math.atan2(-right, forward);
    if (!isMoving || this.steerYaw === null || this.sinceTurned === 0 || Math.abs(wrapAngle(pushed - this.pushed)) > anew) {
      this.steerYaw = goal;
      this.pushed = pushed;
    } else {
      const off = wrapAngle(goal - this.steerYaw);
      if (!this.target && Math.abs(off) < holds) this.steerYaw = goal;
      else if (Math.abs(off) < holds) this.steerYaw += off * easeFactor(dt, eases);
    }
    return this.steerYaw;
  }

  // 看不到、又要撲過來的在哪一邊。0～1，慢慢亮、慢慢暗
  #watchOut(dt, player, yaw, half, rig, foes) {
    const now = { left: 0, right: 0, behind: 0 };
    const lens = lensAt(player, yaw, rig);
    for (const foe of foes) {
      if (foe.isGone || foe.awake === false || !isStriking(foe) || distance(foe, player) > EYE.warnWithin) continue;
      const off = wrapAngle(bearing(lens, foe) - yaw - slantOf(rig));
      if (Math.abs(off) < half * 0.95) continue;
      now[Math.abs(off) > 2.4 ? 'behind' : off > 0 ? 'left' : 'right'] = 1;
    }
    for (const side of Object.keys(now)) this.threats[side] += (now[side] - this.threats[side]) * easeFactor(dt, now[side] ? 14 : 5);
  }

  #countBeaten(foes) {
    for (const foe of foes) {
      if (foe.isGone) this.beaten += Number(this.known.delete(foe));
      else if (isHostile(foe)) this.known.add(foe);
    }
  }

  // 打過幾隻的人，看牠低頭刨地就懂了
  get knowsThem() {
    return this.beaten >= EYE.knows;
  }
}
