// 照「預兆 → 出手 → 露出破綻」輪著打的怪：狗頭人、會走路的草、草原蜂。各自有哪幾招寫在 brawlers.js，這裡只管怎麼打。
// 和狼（fighting-wolf.js）同一套規矩：一群裡一次只有一隻出手；出手的方向在預兆結束時就定了，往旁邊讓就躲得開；被打會中斷。
import { clamp, distance, wrapAngle } from '../lib/math.js';
import { Foe } from './foe.js';

const BETWEEN = 1.1; // 一隻打完，另一隻至少隔這麼久
const FLINCHES = 0.4;
const LIES_FOR = 1.6;
const STEPS_IN = 0.6; // 撐住的時候，這麼遠也出得了招：預兆的同時往前逼近
const HALF_STEP = { seconds: 0.2, pace: 2.6 }; // 撐住的時候往前踏半步（巡邏的）
const RECOVERS = 0.5; // 被砍之後，最快幾秒再出預兆
const DEGREE = Math.PI / 180;
const headingTo = (from, to) => Math.atan2(to.y - from.y, to.x - from.x);

export class Brawler extends Foe {
  // surface：砍下去是什麼聲音（手感那條線的）
  // attacks：[{ id, often 幾次裡佔幾次, tells 預兆幾秒, swings 出手幾秒, stuck 之後幾秒露出破綻, reach 幾公尺, arc 左右各幾度,
  //            damage（玩家的血是 100）, poses: [預兆, 出手], braced 撐住時的預兆, leaps 出手時往前衝多快, touch 衝的時候碰到多近才算, sound, begins }]
  // nerve：撐不撐得住照 nerve.js 的哪一列；holdsWith：撐住的那一聲；stepsIn：撐住就往前踏半步
  constructor(index, { nerve, holdsWith, stepsIn = false, kind, name, life, tall, attacks, waits = 'stand', hurts = 'stand', lies = 'stand', keeps = 2, surface = 'fur', comesBack = 360, angryFor = 16 }) {
    super({ kind, name, life, tall, comesBack, angryFor });
    Object.assign(this, { nerve, holdsWith, stepsIn, index, attacks, waits, hurts, lies, keeps, surface, bite: null, restFor: 0.6 * index, hurtFor: 0, liesFor: 0, isHunting: false, turn: index });
    this.order = attacks.flatMap(attack => Array(attack.often).fill(attack));
  }

  // 正衝著人來
  get isComing() {
    return this.isHunting && !this.isGone;
  }

  // 幾秒後出手；沒有就是 null
  get chargesIn() {
    return this.bite && this.bite.seconds < this.bite.attack.tells ? this.bite.attack.tells - this.bite.seconds : null;
  }

  get next() {
    return this.order[this.turn % this.order.length];
  }

  get #isFree() {
    const { pack } = this;
    return pack.sinceBite > BETWEEN && pack.wolves.every(one => one === this || !one.bite);
  }

  // 預兆的時候、輪到牠的時候挨了普攻，撐不撐得住見 nerve.js。只算預兆的話，連砍的時候牠永遠輪不到，所以輪到牠的那一刻也算。撐住：預兆從頭走一次
  flinch(move) {
    if (this.isSteady && !move.skill) return;
    const attack = this.bite?.attack ?? this.next;
    const isSwinging = this.bite && this.bite.seconds >= attack.tells;
    if (!move.skill && this.isHunting && !this.liesFor && !isSwinging && this.near < attack.reach + STEPS_IN && this.#isFree && this.holds()) {
      if (!this.bite) this.turn++;
      Object.assign(this, { bite: { seconds: 0, attack }, hurtFor: 0, restFor: 0 });
      return;
    }
    this.isSteady = false;
    this.bite = null;
    this.hurtFor = FLINCHES;
    if (move.floors) this.liesFor = LIES_FOR;
    this.restFor = Math.max(this.restFor, RECOVERS);
  }

  calmDown() {
    Object.assign(this, { bite: null, hurtFor: 0, liesFor: 0, isHunting: false, isSteady: false, broken: 0 });
  }

  // 追著人打的這一格：面向哪、走多快、擺什麼姿勢。pack：{ wolves 同一群, sinceBite }，輪流用；hits(這一招)：出手的那一刻，不管打不打得到
  hunt(dt, player, { pack, runs, hurtPlayer, sound, hits }) {
    const near = distance(this, player);
    const toPlayer = headingTo(this, player);
    Object.assign(this, { isHunting: true, pack, near });
    if (this.tookHold() && this.holdsWith) sound?.at(this.holdsWith, this);
    this.restFor -= dt;
    this.hurtFor = Math.max(0, this.hurtFor - dt);
    this.liesFor = Math.max(0, this.liesFor - dt);
    if (this.liesFor) return { heading: this.heading, speed: 0, pose: this.lies };
    if (this.hurtFor) return { heading: toPlayer, speed: 0, pose: this.hurts };
    if (this.bite) return this.#strike(dt, player, { near, toPlayer, pack, hurtPlayer, sound, hits });
    const attack = this.next;
    const isMyTurn = this.restFor <= 0 && this.#isFree && !player.isDown;
    if (isMyTurn && near < attack.reach * 0.88) {
      this.bite = { seconds: 0, attack };
      this.turn++;
      if (attack.begins) sound?.at(attack.begins, this);
      return { heading: toPlayer, speed: 0, pose: attack.poses[0] };
    }
    if (near < this.keeps - 0.6) return { heading: toPlayer, speed: -1.2, pose: null }; // 貼太近，退一步
    // 還沒輪到的站開一點，不擠在同一點
    const spread = this.index * 2.1 + 0.6;
    const spot = { x: player.x + Math.cos(spread) * this.keeps, y: player.y + Math.sin(spread) * this.keeps };
    if (isMyTurn && near < 5) return { heading: toPlayer, speed: Math.min(runs, player.speed + 1.8), pose: null }; // 輪到牠了：再靠近一點
    if (near < this.keeps + 0.4) return { heading: toPlayer, speed: 0, pose: this.waits };
    return { heading: near < 4 ? headingTo(this, spot) : toPlayer, speed: Math.min(runs, player.speed + 1.4 + (near - this.keeps) * 2), pose: null };
  }

  #strike(dt, player, { near, toPlayer, pack, hurtPlayer, sound, hits }) {
    const { bite } = this;
    const { attack } = bite;
    const before = bite.seconds;
    bite.seconds += dt;
    if (bite.seconds < attack.tells) {
      if (!this.isSteady) return { heading: toPlayer, speed: 0, pose: attack.poses[0] };
      const pose = attack.braced ?? attack.poses[0];
      if (this.stepsIn && bite.seconds < HALF_STEP.seconds) return { heading: toPlayer, speed: near > 1.1 ? HALF_STEP.pace : 0, pose, rushes: true };
      return { heading: toPlayer, speed: near > attack.reach * 0.75 ? 1.8 : 0, pose };
    }
    bite.way ??= this.heading; // 定了就不轉彎，往旁邊讓就躲得開
    if (before < attack.tells) {
      this.broken = 0; // 真的出手了，從頭算
      pack.sinceBite = 0;
      if (attack.sound) sound?.at(attack.sound, this);
      hits?.(attack);
    }
    if (bite.seconds < attack.tells + attack.swings) {
      const isInFront = Math.abs(wrapAngle(toPlayer - bite.way)) < attack.arc * DEGREE;
      if (!bite.isDone && near < (attack.touch ?? attack.reach) && isInFront) {
        bite.isDone = true;
        bite.isHalted = Boolean(hurtPlayer(attack.damage, this, this.name)); // 真的打到才停住彈開，閃掉的照樣衝過去
        if (bite.isHalted) this.rebound(player);
      }
      return { heading: bite.way, speed: attack.leaps && !bite.isHalted && near > 0.8 ? attack.leaps : 0, pose: attack.poses[1], rushes: true };
    }
    this.isSteady = false;
    if (bite.seconds > attack.tells + attack.swings + attack.stuck) {
      this.bite = null;
      this.restFor = 0.7 + Math.random() * 0.5;
    }
    return { heading: bite.way, speed: 0, pose: attack.poses[2] ?? attack.poses[1] };
  }

  // 照 hunt 說的走這一格
  follow(dt, { heading, speed, rushes }, { turns, ease }) {
    this.heading = wrapAngle(this.heading + clamp(wrapAngle(heading - this.heading), -turns * dt, turns * dt));
    this.speed = rushes ? speed : this.speed + (speed - this.speed) * ease;
    this.x += Math.cos(this.heading) * this.speed * dt;
    this.y += Math.sin(this.heading) * this.speed * dt;
    this.slideBack(dt);
  }
}
