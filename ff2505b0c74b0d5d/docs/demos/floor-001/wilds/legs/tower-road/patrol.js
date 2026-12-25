// 狗頭人的巡邏隊：兩隊，各自排成一列，照同一圈走，隔著半圈。經過掛木片的樹，木片會響。
// 站著不動，牠們就走過去；在牠們面前跑，就會追。下雨和正午躲在岩洞裡。
import * as THREE from '../../../../../../vendor/three/build/three.module.js';
import { groundUnder } from '../../beasts/footing.js';
import { distance, easeFactor, wrapAngle } from '../../lib/math.js';
import { Person } from '../../people/person.js';
import { SPOTS, groundHeight } from '../../terrain/land.js';
import { CLAPPER_TREES, LOOP_LENGTH, onLoop } from './plan.js';

const PACE = 1.55;
const APART = 2.3;
const RUSH = 5.4;
const SEES = { still: 3.2, walking: 9, running: 19 }; // 多遠會注意到：站著、走、跑
const GIVES_UP = { fromLoop: 36, fromPlayer: 26 };
const HIT = { damage: 12, every: 1.3, reach: 1.7 };
const HEARS_CLAPPERS = 95;

export class Patrol {
  // from：從圈上的哪裡開始走，0～1；count：幾隻
  constructor({ scene, quality, sound, hurtPlayer }, { from, count }) {
    Object.assign(this, { quality, sound, hurtPlayer });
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
      return { index, body, x: 0, y: 0, heading: 0, speed: 0, hitIn: 0, isPlaced: false };
    });
    // 天黑以後帶頭的那隻舉火把
    this.torch = new THREE.Mesh(
      new THREE.SphereGeometry(0.13, 8, 6).scale(1, 1.5, 1),
      new THREE.MeshBasicMaterial({ color: '#ffb35c' }),
    );
    this.torch.visible = false;
    scene.add(this.torch);
    this.isChasing = false;
    this.clapIn = 0;
    this.passedBy = 0; // 玩家站著，讓牠們從旁邊走過去了多久
  }

  get lead() {
    return this.all[0];
  }

  update(dt, player, { hour, rain, snap }) {
    const isInside = rain || (hour > 11.6 && hour < 13.4);
    if (!this.isChasing && !isInside) this.along += PACE * dt;
    const { lead } = this;
    const near = Math.min(...this.all.map(one => (one.isPlaced ? distance(one, player) : Infinity)));
    this.#decide(player, near, isInside);
    this.#clap(dt, player, isInside);
    const isShown = distance(onLoop(this.along), player) < Math.max(90, this.quality.people.simulateWithin) || this.isChasing;
    for (const one of this.all) {
      const goal = this.#goalOf(one, player, isInside);
      one.body.mesh.visible = isShown && !(isInside && distance(one, SPOTS.cave) < 5);
      if (!isShown || snap || !one.isPlaced) {
        Object.assign(one, { x: goal.x, y: goal.y, heading: goal.heading, speed: 0, isPlaced: true });
        if (!isShown) continue;
      }
      this.#live(one, goal, player, dt);
    }
    const isStill = player.speed < 0.6;
    if (!this.isChasing && isStill && near < 13 && !isInside) this.passedBy += dt;
    this.torch.visible = lead.body.mesh.visible && (hour > 18 || hour < 6);
    if (this.torch.visible) {
      lead.body.handAt(this.torch.position);
      this.torch.position.y += 0.5;
    }
  }

  #decide(player, near, isInside) {
    if (this.isChasing) {
      const home = distance(onLoop(this.along), player);
      if (home > GIVES_UP.fromLoop || near > GIVES_UP.fromPlayer || player.isSafe || player.isDown) this.isChasing = false;
      return;
    }
    if (isInside || player.isSafe || player.isDown) return;
    const sees = player.speed < 0.6 ? SEES.still : player.speed < 4.6 ? SEES.walking : SEES.running;
    if (near > sees) return;
    this.isChasing = true;
    this.passedBy = 0;
    this.sound.at('growl', this.lead);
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
    if (this.isChasing) return { x: player.x, y: player.y, heading: 0, speed: RUSH - 0.3 * index, hits: true };
    if (isInside) return { ...SPOTS.cave, heading: 0, speed: PACE * 1.4 };
    return { ...onLoop(this.along - index * APART), speed: PACE * 1.25 };
  }

  #live(one, goal, player, dt) {
    const left = distance(one, goal);
    const isWalking = left > (goal.hits ? HIT.reach * 0.75 : 0.25);
    const wanted = isWalking ? Math.atan2(goal.y - one.y, goal.x - one.x) : goal.heading;
    one.heading = wrapAngle(one.heading + wrapAngle(wanted - one.heading) * easeFactor(dt, 5));
    one.speed += ((isWalking ? Math.min(goal.speed, goal.hits ? goal.speed : 0.6 + left * 1.4) : 0) - one.speed) * easeFactor(dt, 4);
    one.x += Math.cos(one.heading) * one.speed * dt;
    one.y += Math.sin(one.heading) * one.speed * dt;
    one.hitIn -= dt;
    if (goal.hits && left < HIT.reach && one.hitIn < 0) {
      one.hitIn = HIT.every;
      this.sound.at('hit', one);
      this.hurtPlayer(HIT.damage, one, '巡邏的狗頭人');
    }
    const { mesh } = one.body;
    mesh.position.set(one.x, groundHeight(one.x, one.y), -one.y);
    mesh.rotation.y = one.heading + Math.PI / 2;
    one.body.hold('club');
    one.body.update(dt, one.speed, 'stand', { groundUnder: groundUnder(mesh) });
    mesh.castShadow = distance(one, player) < this.quality.people.shadowWithin;
  }
}
