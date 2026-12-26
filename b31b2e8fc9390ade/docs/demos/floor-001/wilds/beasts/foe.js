// 打得倒的野獸共用的部分：血量、挨打、倒下、過一陣子再回來。怎麼還手由各自的檔決定（boars.js、fighting-wolf.js）。
// fight/fight.js 只認這裡有的東西：life、fullLife、name、tall、height、isAngry、isComing、chargesIn、strike()。
import { distance } from '../lib/math.js';
import { groundHeight } from '../terrain/land.js';

const OUT_OF_SIGHT = 45; // 不在人面前憑空冒出來

export class Foe {
  // kind：外殼的清單裡叫什麼（seed/make-list.mjs 的 FOES）；life：血；tall：身體多高；comesBack：倒下幾秒後再出現；angryFor：被打之後氣多久
  constructor({ kind, name, life, tall, comesBack, angryFor }) {
    Object.assign(this, { kind, name, life, fullLife: life, ownLife: life, tall, comesBack, angryFor });
    Object.assign(this, { x: 0, y: 0, heading: 0, speed: 0, awake: false, anger: 0, push: { x: 0, y: 0 }, isGone: false });
  }

  get isAngry() {
    return this.anger > 0;
  }

  get height() {
    return groundHeight(this.x, this.y);
  }

  // 被劍打到。回傳 true 就是倒了
  strike(damage, from, move) {
    const away = distance(this, from) || 1;
    const pace = 2.8 + move.push * 0.5;
    this.push = { x: ((this.x - from.x) / away) * pace, y: ((this.y - from.y) / away) * pace };
    this.life = Math.max(0, this.life - damage);
    this.anger = this.angryFor;
    this.isStruck = true; // 是人先動手的
    this.sinceHit = 0;
    this.flinch(move);
    if (this.life > 0) return false;
    this.calmDown(); // 可能正衝到一半、咬到一半
    Object.assign(this, { isGone: true, awake: false, backIn: this.comesBack, anger: 0, speed: 0, push: { x: 0, y: 0 }, hasJustFallen: true });
    return true;
  }

  // 倒下的還沒回來就回傳 true，那一格什麼都不用做
  stayAway(dt, player) {
    if (!this.isGone) return false;
    this.backIn -= dt;
    if (this.backIn > 0 || distance(this, player) < OUT_OF_SIGHT) return true;
    Object.assign(this, { isGone: false, life: this.fullLife, awake: false, sinceHit: Infinity });
    return false;
  }

  // 世界說牠有多少血（seed/host.js）；沒說就照牠自己的。打到一半的不改
  hasLife(life = this.ownLife) {
    if (this.life === this.fullLife) this.life = this.fullLife = life;
  }

  // 被推開的那一段。回傳 true 就是真的被推動了
  slideBack(dt) {
    const { push } = this;
    this.x += push.x * dt;
    this.y += push.y * dt;
    const isPushed = Math.hypot(push.x, push.y) > 0.1;
    push.x *= Math.exp(-dt * 6);
    push.y *= Math.exp(-dt * 6);
    return isPushed;
  }
}
