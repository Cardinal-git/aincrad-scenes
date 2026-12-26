// 沼地的三隻狗頭人。霧起的時候躲在近路旁邊，白天在蘆葦窩裡睡。
// 三隻裡有一隻手上是空的：牠會丟鉤繩，把劍捲走。另外兩隻只看著那把劍，有人彎腰去撿才動手。
// 身上沒有劍的人，牠們不理。
import * as THREE from '../../../../../../vendor/three/build/three.module.js';
import { groundUnder } from '../../beasts/footing.js';
import { clamp, distance, easeFactor, hash, lerp, smoothstep, wrapAngle } from '../../lib/math.js';
import { offsetFrom } from '../../lib/offset.js';
import { Person } from '../../people/person.js';
import { SPOTS, groundHeight } from '../../terrain/land.js';
import { LEVEL, hidingPlaces } from './plan.js';

const HOOK = 0; // 第 0 隻手上是空的
const NOTICES_WITHIN = 17;
const THROWS_WITHIN = 11;
const WARNS_FOR = 2.6; // 先站起來這麼久，讓人看清楚誰的手是空的
const THROW_SECONDS = 0.55;
const WAITS_FOR = 7; // 劍掉在水裡，等這麼久就過去撿
const HIT = { damage: 13, every: 1.5, reach: 1.7 };
const SPEED = { walk: 1.2, rush: 4.6, flee: 5.0 };
const AWAKE = hour => hour < 8.6 || hour > 16.8;
const headingTo = (from, to) => Math.atan2(to.y - from.y, to.x - from.x);

const { nest, snare } = SPOTS;
const BEDS = [
  [-0.2, 2.8],
  [2.2, 1.6],
  [2.6, -1.2],
].map(([right, forward]) => offsetFrom(nest, right, forward));
const WORKBENCH = offsetFrom(nest, -2.3, 1.35); // 手上是空的那隻，早上會先坐在這裡把東西擦一遍

export class Kobolds {
  constructor({ scene, quality, sound, hurtPlayer }) {
    Object.assign(this, { quality, sound, hurtPlayer });
    this.all = ['kobold-hook', 'kobold-guard', 'kobold-guard'].map((name, index) => {
      const body = new Person(name, { detail: quality.people.detail, name: 'kobold', size: index === 2 ? 1.06 : 1, seed: 0.3 + index * 0.41 });
      body.getReady(['club', 'spoon']);
      scene.add(body.mesh);
      const place = hidingPlaces[index];
      return {
        index,
        body,
        x: place.x,
        y: place.y,
        heading: hash(index, 841) * 6,
        speed: 0,
        pose: 'sleep',
        hitIn: 0,
      };
    });
    this.rope = new THREE.Mesh(
      new THREE.CylinderGeometry(0.012, 0.012, 1, 5).translate(0, 0.5, 0),
      new THREE.MeshStandardMaterial({ color: '#a5905f', roughness: 0.9 }),
    );
    this.rope.name = 'hook-rope';
    this.rope.visible = false;
    scene.add(this.rope);
    this.state = 'hiding'; // hiding → warning → throwing → pulled（劍在水裡）→ taken（帶回窩）
    this.since = 0;
    this.dropped = null; // 劍掉在哪裡
    this.restsUntil = 0; // 得手以後這麼久不再出手
    this.clock = 0;
    this.isAngry = false; // 有人從窩裡拿東西又不還
  }

  // 出事的時候要讓外面知道：onWarn、onHook、onTaken
  on = {};

  get isThreatening() {
    return ['warning', 'throwing', 'pulled'].includes(this.state) || this.isAngry;
  }

  get isAsleep() {
    return this.all.every(({ pose }) => pose === 'sleep');
  }

  #goTo(state) {
    this.state = state;
    this.since = 0;
  }

  // isBending：玩家正彎腰去撿劍
  update(dt, player, { hour, snap, isArmed, isBending }) {
    this.clock += dt;
    this.since += dt;
    const isAwake = AWAKE(hour);
    const near = distance(player, snare);
    if (snap) {
      this.#goTo(this.state === 'taken' ? 'taken' : 'hiding');
      this.isAngry = false;
    }
    this.#plot(dt, player, { near, isAwake, isArmed });
    for (const one of this.all) {
      const goal = this.#goalOf(one, player, { hour, isAwake, isBending });
      const isShown = distance(one, player) < Math.min(130, this.quality.beasts.simulateWithin);
      one.body.mesh.visible = isShown;
      if (snap || !isShown)
        Object.assign(one, { x: goal.x, y: goal.y, heading: goal.heading ?? one.heading, speed: 0, pose: goal.pose });
      if (isShown) this.#live(one, goal, player, dt);
    }
    this.#drawRope();
  }

  #plot(dt, player, { near, isAwake, isArmed }) {
    const hook = this.all[HOOK];
    if (this.state === 'hiding') {
      if (isAwake && isArmed && !player.isDown && near < NOTICES_WITHIN && this.clock > this.restsUntil) {
        this.#goTo('warning');
        this.on.warn?.();
      }
    } else if (this.state === 'warning') {
      if (near > NOTICES_WITHIN + 9) this.#goTo('hiding');
      else if (!isArmed)
        this.#goTo('hiding'); // 把劍放下了
      else if (this.since > WARNS_FOR && distance(hook, player) < THROWS_WITHIN) {
        this.#goTo('throwing');
        this.sound.at('whirl', hook);
      }
    } else if (this.state === 'throwing' && this.since > THROW_SECONDS) {
      const away = distance(hook, player) || 1;
      const t = Math.min(0.55, 3.4 / away);
      this.dropped = { x: lerp(player.x, hook.x, t), y: lerp(player.y, hook.y, t) };
      this.#goTo('pulled');
      this.sound.at('splash', this.dropped);
      this.on.hook?.(this.dropped);
    } else if (this.state === 'pulled' && this.since > WAITS_FOR && distance(hook, this.dropped) < 0.8) {
      this.#goTo('taken');
      this.dropped = null;
      this.restsUntil = this.clock + 240;
      this.on.taken?.();
    } else if (this.state === 'taken' && this.since > 60) this.#goTo('hiding');
  }

  // 玩家把劍撿回來了：牠們散開，過一陣子才會再試
  letGo() {
    this.dropped = null;
    this.restsUntil = this.clock + 150;
    this.#goTo('taken');
  }

  #goalOf(one, player, { hour, isAwake, isBending }) {
    const { index } = one;
    if (this.isAngry && distance(player, nest) < 22) return { x: player.x, y: player.y, speed: SPEED.rush, pose: 'stand', hits: true };
    if (this.state === 'pulled' && this.dropped) {
      if (index === HOOK)
        return this.since > WAITS_FOR
          ? { ...this.dropped, speed: SPEED.rush, pose: 'stand' }
          : { ...hidingPlaces[HOOK], heading: headingTo(one, player), pose: 'tie' };
      if (isBending) return { x: player.x, y: player.y, speed: SPEED.rush, pose: 'stand', hits: true };
      const side = index === 1 ? 1 : -1;
      const angle = headingTo(this.dropped, player) + side * 1.9;
      const at = { x: this.dropped.x + Math.cos(angle) * 4.2, y: this.dropped.y + Math.sin(angle) * 4.2 };
      return { ...at, heading: headingTo(at, this.dropped), speed: SPEED.walk * 1.6, pose: 'club' };
    }
    if (this.state === 'taken' || (!isAwake && !(index === HOOK && hour < 10.4))) {
      return { ...BEDS[index], heading: index * 2.1, speed: this.state === 'taken' ? SPEED.flee : SPEED.walk, pose: 'sleep' };
    }
    if (!isAwake) return { ...WORKBENCH, heading: Math.atan2(nest.ty, nest.tx) + 1.9, speed: SPEED.walk, pose: 'polish' };
    if (index === HOOK && this.state === 'warning' && this.since > 1.4) {
      // 舉著空手慢慢走近，走到丟得到的地方
      const angle = headingTo(player, one);
      return {
        x: player.x + Math.cos(angle) * (THROWS_WITHIN - 2),
        y: player.y + Math.sin(angle) * (THROWS_WITHIN - 2),
        heading: angle + Math.PI,
        speed: SPEED.walk * 1.7,
        pose: 'empty',
      };
    }
    const place = hidingPlaces[index];
    const isUp = this.state !== 'hiding';
    const throws = index === HOOK && this.state === 'throwing';
    return {
      ...place,
      heading: isUp ? headingTo(one, player) : headingTo(place, snare),
      speed: SPEED.walk,
      pose: throws ? 'throw' : isUp ? (index === HOOK ? 'empty' : 'club') : 'crouch',
    };
  }

  #live(one, goal, player, dt) {
    const left = distance(one, goal);
    const stop = goal.hits ? HIT.reach * 0.75 : 0.35;
    const isWalking = left > stop;
    const wanted = isWalking ? headingTo(one, goal) : (goal.heading ?? headingTo(one, player));
    one.heading = wrapAngle(one.heading + wrapAngle(wanted - one.heading) * easeFactor(dt, 6));
    one.speed += ((isWalking ? (goal.speed ?? SPEED.walk) : 0) - one.speed) * easeFactor(dt, 5);
    one.x += Math.cos(one.heading) * one.speed * dt;
    one.y += Math.sin(one.heading) * one.speed * dt;
    one.pose = goal.pose;
    one.hitIn -= dt;
    if (goal.hits && left < HIT.reach && one.hitIn < 0) {
      one.hitIn = HIT.every;
      this.sound.at('hit', one);
      this.hurtPlayer(HIT.damage, one, '沼地狗頭人');
    }
    const { mesh } = one.body;
    mesh.position.set(one.x, Math.max(groundHeight(one.x, one.y), LEVEL - 0.45), -one.y);
    mesh.rotation.y = one.heading + Math.PI / 2;
    const isBusy = !isWalking;
    one.body.glance = {
      yaw:
        isBusy && goal.pose !== 'sleep'
          ? clamp(wrapAngle(headingTo(one, player) - one.heading), -1, 1) * smoothstep(20, 9, distance(one, player))
          : 0,
      tilt: 0,
    };
    one.body.hold(goal.pose === 'polish' && isBusy ? 'spoon' : one.index !== HOOK && goal.pose !== 'sleep' ? 'club' : null);
    one.body.update(dt, one.speed, isBusy ? goal.pose : 'stand', { groundUnder: groundUnder(mesh) });
    mesh.castShadow = distance(one, player) < this.quality.people.shadowWithin;
    if (goal.pose === 'polish' && isBusy && Math.random() < dt * 0.5) this.sound.at('squeak', one);
  }

  // 繩子從牠手上飛出去；鉤到以後繃著，另一頭在劍上
  #drawRope() {
    const isOut = this.state === 'throwing' || (this.state === 'pulled' && this.since < 1.6);
    this.rope.visible = isOut && this.all[HOOK].body.mesh.visible;
    if (!this.rope.visible) return;
    const hand = this.all[HOOK].body.handAt(new THREE.Vector3());
    const target = this.state === 'throwing' ? this.aimAt : new THREE.Vector3(this.dropped.x, LEVEL + 0.05, -this.dropped.y);
    const reach = this.state === 'throwing' ? clamp(this.since / THROW_SECONDS, 0.02, 1) : 1;
    const end = hand.clone().lerp(target, reach);
    this.rope.position.copy(hand);
    this.rope.scale.set(1, hand.distanceTo(end), 1);
    this.rope.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), end.sub(hand).normalize());
  }

  // 鉤子瞄準玩家腰上的劍；由外面每格更新
  aimAt = new THREE.Vector3();
}
