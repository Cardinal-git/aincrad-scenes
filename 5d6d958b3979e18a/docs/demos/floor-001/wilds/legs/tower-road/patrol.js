// 狗頭人的巡邏隊：兩隊，各自排成一列，照同一圈走，隔著半圈。經過掛木片的樹，木片會響。
// 站著不動，牠們就走過去；在牠們面前跑，就會追。下雨和正午躲在岩洞裡。打得倒：砍一隻，整隊都會還手；怎麼打見 beasts/brawler.js。
import * as THREE from '../../../../../../vendor/three/build/three.module.js';
import { Brawler } from '../../beasts/brawler.js';
import { koboldOf } from '../../beasts/brawlers.js';
import { showKobold } from '../../beasts/lone-kobolds.js';
import { distance, easeFactor, wrapAngle } from '../../lib/math.js';
import { Person } from '../../people/person.js';
import { isLeftAlone } from '../../play/life-table.js';
import { SPOTS } from '../../terrain/land.js';
import { CLAPPER_TREES, LOOP_LENGTH, onLoop } from './plan.js';

const PACE = 1.55;
const APART = 2.3;
const RUSH = 5.4;
const SEES = { still: 3.2, walking: 9, running: 19 }; // 多遠會注意到：站著、走、跑
const GIVES_UP = { fromLoop: 36, fromPlayer: 26 };
const HEARS_CLAPPERS = 95;
const ROADSIDE = 3.4; // 白天，好好走在路上的人牠們不追；離開路、用跑的才追。夜裡不管
const RUNNING = 4.6;

export class Patrol {
  // from：從圈上的哪裡開始走，0～1；count：幾隻
  constructor({ scene, quality, sound, hurtPlayer, canStandAt }, { from, count }) {
    Object.assign(this, { quality, sound, hurtPlayer, canStandAt });
    this.along = LOOP_LENGTH * from;
    this.all = Array.from({ length: count }, (_, index) => {
      const body = new Person('kobold-guard', {
        detail: quality.people.detail,
        name: 'kobold',
        size: 1 + 0.05 * index,
        seed: 0.2 + index * 0.33,
      });
      body.getReady(['club']);
      body.mesh.visible = false;
      scene.add(body.mesh);
      return Object.assign(new Brawler(index, koboldOf('tower-road')), { body, isPlaced: false });
    });
    // 天黑以後帶頭的那隻舉火把
    this.torch = new THREE.Mesh(
      new THREE.SphereGeometry(0.13, 8, 6).scale(1, 1.5, 1),
      new THREE.MeshBasicMaterial({ color: '#ffb35c' }),
    );
    this.torch.visible = false;
    scene.add(this.torch);
    this.isChasing = false;
    this.sinceBite = Infinity; // 輪流打
    this.clapIn = 0;
    this.passedBy = 0; // 玩家站著，讓牠們從旁邊走過去了多久
  }

  get lead() {
    return this.all.find(({ isGone }) => !isGone) ?? this.all[0];
  }

  // brawler.js 叫牠們 wolves：同一群、輪流出手的
  get wolves() {
    return this.all.filter(({ isGone }) => !isGone);
  }

  // 劍打得到的
  get targets() {
    return this.wolves.filter(({ isPlaced, body }) => isPlaced && body.mesh.visible);
  }

  update(dt, player, { hour, rain, snap }) {
    const isInside = rain || (hour > 11.6 && hour < 13.4);
    this.sinceBite += dt;
    if (!this.isChasing && !isInside) this.along += PACE * dt;
    const { lead } = this;
    const near = Math.min(Infinity, ...this.wolves.map(one => (one.isPlaced ? distance(one, player) : Infinity)));
    this.isNight = hour >= 18.7 || hour < 5.5;
    this.#remember(dt, player);
    this.#decide(player, near, isInside);
    this.#clap(dt, player, isInside);
    const isShown = distance(onLoop(this.along), player) < Math.max(90, this.quality.people.simulateWithin) || this.isChasing;
    for (const one of this.all) {
      if (one.stayAway(dt, player)) {
        Object.assign(one, { isPlaced: false });
        one.body.mesh.visible = false;
        continue;
      }
      one.awake = true;
      const goal = this.#goalOf(one, player, isInside);
      one.body.mesh.visible = isShown && !(isInside && !this.isChasing && distance(one, SPOTS.cave) < 5); // 正在打的不躲進去
      if (!isShown || snap || !one.isPlaced) {
        Object.assign(one, { x: goal.x, y: goal.y, heading: goal.heading, speed: 0, isPlaced: true });
        if (!isShown) continue;
      }
      this.#live(one, goal, player, dt, isInside);
    }
    const isStill = player.speed < 0.6;
    if (!this.isChasing && isStill && near < 13 && !isInside) this.passedBy += dt;
    this.torch.visible = !lead.isGone && lead.body.mesh.visible && (hour > 18 || hour < 6);
    if (this.torch.visible) {
      lead.body.handAt(this.torch.position);
      this.torch.position.y += 0.5;
    }
  }

  // 砍了一隻，或打倒了一隻：整隊都記得，打完才算
  #remember(dt, player) {
    const isOver = player.isSafe || isLeftAlone(player);
    const struck = this.all.find(one => one.isAngry || one.hasJustFallen);
    for (const one of this.all) {
      one.anger = isOver ? 0 : Math.max(0, one.anger - dt);
      if (struck && !isOver && !one.isGone) one.anger = Math.max(one.anger, struck.hasJustFallen ? one.angryFor : struck.anger);
    }
    for (const one of this.all) one.hasJustFallen = false;
    this.isStruck = this.wolves.some(({ isAngry }) => isAngry);
    if (this.isStruck && !this.isChasing) {
      this.isChasing = true;
      this.passedBy = 0;
      this.sound.at('growl', this.lead);
    }
  }

  #decide(player, near, isInside) {
    if (this.isStruck) return;
    const isOnRoad = !this.isNight && player.offRoad < ROADSIDE && player.speed < RUNNING;
    if (this.isChasing) {
      const home = distance(onLoop(this.along), player);
      if (isInside || isOnRoad || home > GIVES_UP.fromLoop || near > GIVES_UP.fromPlayer || player.isSafe || isLeftAlone(player)) this.#calm();
      return;
    }
    if (isInside || isOnRoad || player.isSafe || isLeftAlone(player)) return;
    const sees = player.speed < 0.6 ? SEES.still : player.speed < RUNNING ? SEES.walking : SEES.running;
    if (near > sees) return;
    this.isChasing = true;
    this.passedBy = 0;
    this.sound.at('growl', this.lead);
  }

  #calm() {
    this.isChasing = false;
    for (const one of this.all) one.calmDown();
  }

  // 木片：巡邏的走到樹旁邊才響，離得遠也聽得到
  #clap(dt, player, isInside) {
    this.clapIn -= dt;
    const at = CLAPPER_TREES[1];
    if (isInside || this.clapIn > 0 || distance(onLoop(this.along), at) > 11 || distance(player, at) > HEARS_CLAPPERS) return;
    this.clapIn = 0.9 + 0.5 * Math.random();
    this.sound.at('clappers', at);
  }

  #goalOf({ index }, player, isInside) {
    if (isInside) return { ...SPOTS.cave, heading: 0, speed: PACE * 1.4 };
    return { ...onLoop(this.along - index * APART), speed: PACE * 1.25 };
  }

  #live(one, goal, player, dt, isInside) {
    const near = distance(one, player);
    const back = isInside ? null : one.backOff(player, this.canStandAt); // 人剛倒下、剛坐起來
    if (back || this.isChasing) {
      const intent = back ? { ...back, pose: 'stand' } : one.hunt(dt, player, { pack: this, runs: RUSH - 0.3 * one.index, hurtPlayer: this.hurtPlayer, sound: this.sound });
      one.follow(dt, intent, { turns: 5, ease: easeFactor(dt, 4) });
      showKobold(one, intent.pose, dt, near, this.quality);
      return;
    }
    const left = distance(one, goal);
    const isWalking = left > 0.25;
    const wanted = isWalking ? Math.atan2(goal.y - one.y, goal.x - one.x) : goal.heading;
    one.heading = wrapAngle(one.heading + wrapAngle(wanted - one.heading) * easeFactor(dt, 5));
    one.speed += ((isWalking ? Math.min(goal.speed, 0.6 + left * 1.4) : 0) - one.speed) * easeFactor(dt, 4);
    one.x += Math.cos(one.heading) * one.speed * dt;
    one.y += Math.sin(one.heading) * one.speed * dt;
    one.slideBack(dt);
    showKobold(one, 'stand', dt, near, this.quality);
  }
}
