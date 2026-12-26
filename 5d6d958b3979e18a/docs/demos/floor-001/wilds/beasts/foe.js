// 打得倒的野獸共用的部分：血量、挨打、倒下、過一陣子再回來。怎麼還手由各自的檔決定（boars.js、fighting-wolf.js）。
// fight/fight.js 只認這裡有的東西：life、fullLife、name、tall、height、isAngry、isComing、chargesIn、strike()。
import { FEEL, advanceStep, reactionOf, struckPose } from '../fight/feel.js';
import { distance, wrapAngle } from '../lib/math.js';
import { FALL, isLeftAlone } from '../play/life-table.js';
import { groundHeight } from '../terrain/land.js';
import { chanceOf, nameOf } from './nerve.js';

const OUT_OF_SIGHT = 45; // 不在人面前憑空冒出來
const BACKS_OFF = 4.4; // 退開時每秒幾公尺
const AROUND = [0, 0.5, -0.5, 1, -1, 1.5, -1.5];

export class Foe {
  // kind：外殼的清單裡叫什麼（seed/make-list.mjs 的 FOES）；life：血；tall：身體多高；comesBack：倒下幾秒後再出現；angryFor：被打之後氣多久
  constructor({ kind, name, life, tall, comesBack, angryFor }) {
    Object.assign(this, { kind, name, life, fullLife: life, ownLife: life, tall, comesBack, angryFor });
    Object.assign(this, { x: 0, y: 0, heading: 0, speed: 0, awake: false, anger: 0, push: { x: 0, y: 0 }, isGone: false });
    this.broken = 0; // 這一場被打斷幾次了
    this.isSteady = false; // 撐住了：這一次預備和出招，普攻打不斷
    this.dice = Math.random;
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

  // 預備的時候挨了一刀：撐不撐得住，見 nerve.js。撐住就回傳 true，那一種自己把預備從頭走一次
  holds() {
    this.isSteady = this.justHeld = this.dice() < chanceOf(this, this.broken);
    if (!this.isSteady) this.broken++;
    else if (this.body) Object.assign(this.body, { manner: nameOf(this), bracedFor: 0 });
    return this.isSteady;
  }

  // 剛撐住的那一格，問一次就沒了：噴氣和聲音由各自的總管出
  tookHold() {
    const { justHeld } = this;
    this.justHeld = false;
    return Boolean(justHeld);
  }

  // 被劍打到。回傳 true 就是倒了
  strike(damage, from, move) {
    const rushing = this.mood === 'charge' && !this.isHalted && !move.floors;
    if (!rushing) this.speed = 0;
    this.life = Math.max(0, this.life - damage);
    this.anger = this.angryFor;
    this.isStruck = true; // 是人先動手的
    this.sinceHit = 0;
    if (this.life > 0) this.flinch(move);
    if (!this.isSteady || !this.life) this.recoil(from, struckPose(this, move.skill, move.mirrored ? -1 : 1, rushing, move.floors)); // 撐住的不縮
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
    if (this.backIn > 0 || distance(this, player) < OUT_OF_SIGHT || player.sees?.(this.home ?? this)) return true;
    Object.assign(this, { isGone: false, life: this.fullLife, awake: false, sinceHit: Infinity });
    return false;
  }

  // 人剛倒下、剛坐起來：消了氣，退到 FALL.clears 公尺外，再回頭看著人。回傳往哪走、走多快；不關牠的事就是 null
  backOff(player, canStandAt = () => true) {
    if (!isLeftAlone(player)) {
      this.hasBacked = false;
      return null;
    }
    if (this.anger || this.isStruck || this.isHunting) {
      Object.assign(this, { anger: 0, isStruck: false });
      this.calmDown();
    }
    const away = Math.atan2(this.y - player.y, this.x - player.x);
    if (distance(this, player) >= FALL.clears) return this.hasBacked ? { heading: wrapAngle(away + Math.PI), speed: 0, pose: 'look' } : null; // 退夠了，回頭看著
    this.hasBacked = true;
    const turn = AROUND.find(one => canStandAt(this.x + 3 * Math.cos(away + one), this.y + 3 * Math.sin(away + one))) ?? 0;
    return { heading: wrapAngle(away + turn), speed: BACKS_OFF, pose: null };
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
    if (this.body) Object.assign(this.body, { impact: this.impact, isBraced: this.isSteady && this.chargesIn !== null });
    const { push } = this;
    this.x += push.x * dt;
    this.y += push.y * dt;
    const isPushed = Math.hypot(push.x, push.y) > 0.1;
    push.x *= Math.exp(-dt * 6);
    push.y *= Math.exp(-dt * 6);
    return isPushed || Boolean(hit);
  }
}
