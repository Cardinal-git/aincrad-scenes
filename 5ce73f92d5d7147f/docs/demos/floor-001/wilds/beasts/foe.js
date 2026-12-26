// 打得倒的野獸共用的部分：血量、挨打、倒下、過一陣子再回來。怎麼還手由各自的檔決定（boars.js、fighting-wolf.js）。
// fight/fight.js 只認這裡有的東西：life、fullLife、name、tall、height、isAngry、isComing、chargesIn、strike()。
import { FEEL, advanceStep, reactionOf, struckPose } from '../fight/feel.js';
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

  // 避免衝過人。碰到就停，原本的出招與喘息時間照算。deep：已經擠進去多少，彈開時一起退出來
  rebound(player, deep = 0) {
    this.speed = 0;
    const pose = { ...FEEL.beast, ...reactionOf(this) };
    this.recoil(player, { ...pose, distance: pose.bounce + deep, side: 1, biting: pose.bites });
  }

  recoil(from, pose) {
    const way = Math.atan2(this.y - from.y, this.x - from.x);
    this.impact = { ...pose, time: 0, way };
  }

  // 被劍打到。回傳 true 就是倒了
  strike(damage, from, move) {
    const rushing = this.mood === 'charge' && !this.isHalted && !move.floors;
    if (!rushing) this.speed = 0;
    this.recoil(from, struckPose(this, move.skill, move.mirrored ? -1 : 1, rushing, move.floors));
    this.life = Math.max(0, this.life - damage);
    this.anger = this.angryFor;
    this.isStruck = true; // 是人先動手的
    this.sinceHit = 0;
    this.flinch(move);
    if (this.life > 0) return false;
    this.impact = null;
    if (this.body) this.body.impact = null;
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
    const hit = this.impact;
    if (hit) {
      const by = advanceStep(hit, dt);
      this.x += Math.cos(hit.way) * by;
      this.y += Math.sin(hit.way) * by;
      hit.ahead = Math.cos(hit.way - this.heading);
      if (hit.time >= hit.seconds) this.impact = null;
    }
    if (this.body) this.body.impact = this.impact;
    const { push } = this;
    this.x += push.x * dt;
    this.y += push.y * dt;
    const isPushed = Math.hypot(push.x, push.y) > 0.1;
    push.x *= Math.exp(-dt * 6);
    push.y *= Math.exp(-dt * 6);
    return isPushed || Boolean(hit);
  }
}
