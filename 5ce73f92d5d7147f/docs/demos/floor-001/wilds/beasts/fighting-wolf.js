// 會跟人打的狼：壓低、撲上來咬、退開喘一下；被砍會縮。草原的狼群和北大路的那三隻都用這一支，平常的日子各過各的。
// 節奏照第 28 層的狼（wolves.js、scent-rules.js，@clktease）：咬之前先壓低，咬完隔 1.4～1.9 秒，被打會中斷。
// 不同的地方：壓低久一點、頭上有提示，一次只有一隻撲，第一次拿劍的人才躲得開。
import { FEEL } from '../fight/feel.js';
import { clamp, distance, smoothstep, wrapAngle } from '../lib/math.js';
import { Foe } from './foe.js';

const LIFE = 240;
const COMES_BACK = 180;
const ANGRY_FOR = 14;
const CROUCHES = 0.6; // 撲之前壓低幾秒
const LEAPS = 0.24;
const LEAP_SPEED = 9; // 人在跑的話再快一點，見 #leap
const LANDS = 0.5; // 咬完站穩
const REACH = 2.6; // 這麼近才撲
const BITES_WITHIN = 1.5;
const FACES = 0.7; // 撲的方向和人差這麼多弧度以內才咬得到
const RESTS = [1.4, 1.9];
const BETWEEN = 1.1; // 一隻咬完，另一隻至少隔這麼久
const FLINCHES = 0.4;
const LIES_FOR = 1.6;
const DAMAGE = 11;
const KEEPS_AWAY = 2.1; // 還沒輪到的，圍在這麼遠

const headingTo = (from, to) => Math.atan2(to.y - from.y, to.x - from.x);

// 剛有一隻倒下：一刀就倒的來不及生氣，別隻要替牠記得。問過就不再算
export function hasOneFallen(wolves) {
  const fallen = wolves.find(wolf => wolf.hasJustFallen);
  if (fallen) fallen.hasJustFallen = false;
  return Boolean(fallen);
}

export class FightingWolf extends Foe {
  constructor(index) {
    super({ kind: 'wolf', name: '灰狼', life: LIFE, tall: 1.2, comesBack: COMES_BACK, angryFor: ANGRY_FOR });
    Object.assign(this, { index, bite: null, restFor: 0.5 * index, hurtFor: 0, liesFor: 0, isHunting: false });
  }

  // 正衝著人來
  get isComing() {
    return this.isHunting && !this.isGone;
  }

  // 壓低了：幾秒後撲過來。沒有就是 null
  get chargesIn() {
    return this.bite && this.bite.seconds < CROUCHES ? CROUCHES - this.bite.seconds : null;
  }

  flinch({ floors }) {
    this.bite = null;
    this.hurtFor = FLINCHES;
    if (floors) this.liesFor = LIES_FOR;
    this.restFor = Math.max(this.restFor, 0.5);
  }

  calmDown() {
    Object.assign(this, { bite: null, hurtFor: 0, liesFor: 0, isHunting: false });
  }

  // 追著人打的這一格：面向哪、走多快、擺什麼姿勢。speed 之外有 rushes 的，速度直接到位，不慢慢加
  // pack：{ wolves, sinceBite }，輪流用；runs：追多快；hurtPlayer：咬到了
  hunt(dt, player, { pack, runs, hurtPlayer }) {
    const near = distance(this, player);
    const toPlayer = headingTo(this, player);
    this.isHunting = true;
    this.restFor -= dt;
    this.hurtFor = Math.max(0, this.hurtFor - dt);
    this.liesFor = Math.max(0, this.liesFor - dt);
    if (this.liesFor) return { heading: this.heading, speed: 0, pose: 'lie' };
    if (this.hurtFor) return { heading: toPlayer, speed: 0, pose: 'growl' };
    if (this.bite) return this.#leap(dt, player, { near, toPlayer, pack, runs, hurtPlayer });
    const isFree = pack.sinceBite > BETWEEN && pack.wolves.every(({ bite }) => !bite);
    if (near < REACH && this.restFor <= 0 && isFree && !player.isDown) {
      this.bite = { seconds: 0 };
      return { heading: toPlayer, speed: 0, pose: 'growl' };
    }
    if (near < KEEPS_AWAY - 0.5) return { heading: toPlayer, speed: -1.4, pose: 'stand' }; // 貼太近，退一步
    if (near < KEEPS_AWAY + 0.2) return { heading: toPlayer, speed: 0, pose: 'look' };
    const spread = this.index * 2.1; // 不擠在同一點
    const spot = { x: player.x + Math.cos(spread) * KEEPS_AWAY, y: player.y + Math.sin(spread) * KEEPS_AWAY };
    return { heading: near < 4 ? headingTo(this, spot) : toPlayer, speed: Math.min(runs, player.speed + 1.5 + (near - KEEPS_AWAY) * 2), pose: null }; // 人在跑，就要跑得比他快
  }

  #leap(dt, player, { near, toPlayer, pack, runs, hurtPlayer }) {
    const { bite } = this;
    const before = bite.seconds;
    bite.seconds += dt;
    if (bite.seconds < CROUCHES) return { heading: toPlayer, speed: near > BITES_WITHIN ? Math.min(runs, player.speed) : 0, pose: 'growl' }; // 人在跑，邊追邊壓低
    bite.way ??= this.heading; // 撲出去就不轉彎，往旁邊讓就躲得開
    if (bite.seconds < CROUCHES + LEAPS) {
      const isClose = near < BITES_WITHIN;
      if (isClose && !bite.isDone && Math.abs(wrapAngle(toPlayer - bite.way)) < FACES) {
        bite.isDone = true;
        pack.sinceBite = 0; // 從咬中起算：咬完馬上被砍、被打倒，下一隻一樣要等
        bite.isHalted = Boolean(hurtPlayer(this.damage ?? DAMAGE, this, this.name)); // 閃掉的照樣撲過去
        if (bite.isHalted) this.rebound(player);
      }
      return { heading: bite.way, speed: bite.isHalted || (isClose && near < 0.9) ? 0 : LEAP_SPEED + player.speed * 0.4, pose: 'bite', rushes: true };
    }
    if (before < CROUCHES + LEAPS) pack.sinceBite = 0;
    if (bite.seconds > CROUCHES + LEAPS + LANDS) {
      this.bite = null;
      this.restFor = RESTS[0] + Math.random() * (RESTS[1] - RESTS[0]);
    }
    return { heading: bite.way, speed: 0, pose: 'bite', rushes: true };
  }

  // 照 hunt 說的走這一格
  follow(dt, { heading, speed, rushes }, { turns, ease }) {
    this.heading = wrapAngle(this.heading + clamp(wrapAngle(heading - this.heading), -turns * dt, turns * dt));
    this.speed = rushes ? speed : this.speed + (speed - this.speed) * ease;
    this.x += Math.cos(this.heading) * this.speed * dt;
    this.y += Math.sin(this.heading) * this.speed * dt;
    this.slideBack(dt);
    // 撲出去張嘴，碰到人立刻合口；撲空也只咬一次。
    if (this.body) this.body.snap = !this.bite || this.bite.isDone ? 0 :
      1 - smoothstep(LEAPS - FEEL.jaw.settle, LEAPS, this.bite.seconds - CROUCHES);
  }
}
