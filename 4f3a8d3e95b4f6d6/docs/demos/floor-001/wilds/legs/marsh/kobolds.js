// 沼地的三隻狗頭人。霧起的時候躲在近路旁邊，白天在蘆葦窩裡睡。
// 三隻裡有一隻手上是空的：牠會丟鉤繩，把劍捲走。另外兩隻只看著那把劍，有人彎腰去撿才動手。
// 身上沒有劍的人，牠們不理。醒著的時候打得倒：砍一隻，三隻都會還手，怎麼打見 beasts/brawler.js。白天在窩裡睡，砍不動。
import * as THREE from '../../../../../../vendor/three/build/three.module.js';
import { Brawler } from '../../beasts/brawler.js';
import { hookKobold, koboldOf } from '../../beasts/brawlers.js';
import { groundUnder } from '../../beasts/footing.js';
import { clamp, distance, easeFactor, hash, lerp, smoothstep, wrapAngle } from '../../lib/math.js';
import { offsetFrom } from '../../lib/offset.js';
import { Person } from '../../people/person.js';
import { isLeftAlone } from '../../play/life-table.js';
import { SPOTS, groundHeight } from '../../terrain/land.js';
import { LEVEL, hidingPlaces } from './plan.js';

const HOOK = 0; // 第 0 隻手上是空的
const NOTICES_WITHIN = 17;
const THROWS_WITHIN = 11;
const WARNS_FOR = 2.6; // 先站起來這麼久，讓人看清楚誰的手是空的
const THROW_SECONDS = 0.55;
const WAITS_FOR = 7; // 劍掉在水裡，等這麼久就過去撿
const GIVES_UP = 34; // 打起來以後，離窩和躲的地方都這麼遠就算了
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
  constructor({ scene, quality, sound, hurtPlayer, canStandAt }) {
    Object.assign(this, { quality, sound, hurtPlayer, canStandAt });
    this.all = ['kobold-hook', 'kobold-guard', 'kobold-guard'].map((name, index) => {
      const body = new Person(name, { detail: quality.people.detail, name: 'kobold', size: index === 2 ? 1.06 : 1, seed: 0.3 + index * 0.41 });
      body.getReady(['club', 'spoon']);
      scene.add(body.mesh);
      const place = hidingPlaces[index];
      return Object.assign(new Brawler(index, index === HOOK ? hookKobold() : koboldOf('marsh')), { body, x: place.x, y: place.y, heading: hash(index, 841) * 6, pose: 'sleep' });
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
    this.sinceBite = Infinity; // 輪流打
  }

  // 出事的時候要讓外面知道：onWarn、onHook、onTaken
  on = {};

  get isThreatening() {
    return ['warning', 'throwing', 'pulled'].includes(this.state) || this.isFighting;
  }

  // 正在打：有人從窩裡拿東西，或砍了其中一隻
  get isFighting() {
    return this.isAngry || this.wolves.some(({ isAngry }) => isAngry);
  }

  // brawler.js 叫牠們 wolves：同一群、輪流出手的
  get wolves() {
    return this.all.filter(({ isGone }) => !isGone);
  }

  // 劍打得到的。睡著的、抱著劍跑的不算
  get targets() {
    return this.wolves.filter(({ pose, body }) => body.mesh.visible && pose !== 'sleep' && (this.state !== 'taken' || this.isFighting));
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
    this.sinceBite += dt;
    this.#remember(dt, player);
    const isAwake = AWAKE(hour);
    const near = distance(player, snare);
    if (snap) {
      this.#goTo(this.state === 'taken' ? 'taken' : 'hiding');
      this.isAngry = false;
    }
    this.#plot(dt, player, { near, isAwake, isArmed });
    for (const one of this.all) {
      if (one.stayAway(dt, player)) {
        one.body.mesh.visible = false;
        continue;
      }
      one.awake = true;
      const goal = this.#goalOf(one, player, { hour, isAwake, isBending });
      const isShown = distance(one, player) < Math.min(130, this.quality.beasts.simulateWithin);
      one.body.mesh.visible = isShown;
      if ((snap || !isShown) && !goal.fights) // 正在打的沒有「該站的地方」，留在原地
        Object.assign(one, { x: goal.x, y: goal.y, heading: goal.heading ?? one.heading, speed: 0, pose: goal.pose });
      if (isShown) this.#live(one, goal, player, dt);
    }
    this.#drawRope(dt);
  }

  // 砍了一隻，或打倒了一隻：三隻都記得。離開牠們的地方就算了
  #remember(dt, player) {
    const isOver = player.isSafe || isLeftAlone(player) || Math.min(distance(player, nest), distance(player, snare)) > GIVES_UP;
    const struck = this.all.find(one => one.isAngry || one.hasJustFallen);
    for (const one of this.all) {
      one.anger = isOver ? 0 : Math.max(0, one.anger - dt);
      if (struck && !isOver && !one.isGone) one.anger = Math.max(one.anger, struck.hasJustFallen ? one.angryFor : struck.anger);
    }
    for (const one of this.all) one.hasJustFallen = false;
    const fights = this.isFighting;
    if (fights && ['warning', 'throwing'].includes(this.state)) this.#goTo('hiding'); // 打起來了，不玩捲劍那一套
    if (this.wasFighting && !fights) for (const one of this.all) one.calmDown();
    this.wasFighting = fights;
  }

  #plot(dt, player, { near, isAwake, isArmed }) {
    const hook = this.all[HOOK];
    if (this.isFighting) return;
    if ((hook.isGone && ['hiding', 'warning', 'throwing'].includes(this.state)) || (isLeftAlone(player) && ['warning', 'throwing'].includes(this.state))) {
      this.#goTo('hiding'); // 丟鉤繩的那隻倒了；或人倒下了、剛坐起來
      return;
    }
    if (this.state === 'hiding') {
      if (isAwake && isArmed && !isLeftAlone(player) && near < NOTICES_WITHIN && this.clock > this.restsUntil) {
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
    if (this.isFighting && (one.isAngry || distance(player, nest) < 22)) return { fights: true };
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
    const isInBed = goal.pose === 'sleep' && distance(one, goal) < 0.5;
    const back = isInBed || this.state === 'taken' ? null : one.backOff(player, this.canStandAt); // 人剛倒下、剛坐起來
    if (back) return this.#go(one, player, dt, { ...back, pose: 'stand' });
    if (goal.fights && isLeftAlone(player)) return this.#go(one, player, dt, { heading: headingTo(one, player), speed: 0, pose: 'stand' });
    if (goal.fights) return this.#fight(one, player, dt);
    const left = distance(one, goal);
    const stop = goal.hits ? 1.27 : 0.35;
    const isWalking = left > stop;
    const wanted = isWalking ? headingTo(one, goal) : (goal.heading ?? headingTo(one, player));
    one.heading = wrapAngle(one.heading + wrapAngle(wanted - one.heading) * easeFactor(dt, 6));
    one.speed += ((isWalking ? (goal.speed ?? SPEED.walk) : 0) - one.speed) * easeFactor(dt, 5);
    one.x += Math.cos(one.heading) * one.speed * dt;
    one.y += Math.sin(one.heading) * one.speed * dt;
    one.pose = goal.pose;
    one.slideBack(dt);
    if (goal.hits && left < 1.7 && this.clock > (one.hitAgain ?? 0)) {
      one.hitAgain = this.clock + 1.5; // 彎腰撿劍的時候敲一下
      this.sound.at('hit', one);
      this.hurtPlayer(13, one, one.name);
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

  #fight(one, player, dt) {
    this.#go(one, player, dt, one.hunt(dt, player, { pack: this, runs: SPEED.rush, hurtPlayer: this.hurtPlayer, sound: this.sound }));
  }

  #go(one, player, dt, intent) {
    one.follow(dt, intent, { turns: 5, ease: easeFactor(dt, 5) });
    one.pose = intent.pose ?? 'stand';
    const { mesh } = one.body;
    mesh.position.set(one.x, Math.max(groundHeight(one.x, one.y), LEVEL - 0.45), -one.y);
    mesh.rotation.y = one.heading + Math.PI / 2;
    one.body.glance = { yaw: 0, tilt: 0 };
    one.body.hold(one.index === HOOK ? null : 'club');
    one.body.update(dt, Math.abs(one.speed), one.pose, { groundUnder: groundUnder(mesh) });
    mesh.castShadow = distance(one, player) < this.quality.people.shadowWithin;
  }

  // 打架的時候先在頭上轉圈；撐住了就轉得更快、更大
  #twirl(dt) {
    const hook = this.all[HOOK];
    const spins = !hook.isGone && hook.isAngry && hook.chargesIn !== null && hook.body.mesh.visible;
    if (!spins) return false;
    this.turned = (this.turned ?? 0) + dt * (hook.isSteady ? 30 : 13);
    const hand = hook.body.handAt(new THREE.Vector3());
    const wide = hook.isSteady ? 0.95 : 0.65;
    this.#stretch(hand, hand.clone().add(new THREE.Vector3(Math.cos(this.turned) * wide, 0.16, Math.sin(this.turned) * wide)));
    return (this.rope.visible = true);
  }

  // 打架的時候甩出來的那一段
  get #isTossing() {
    const { bite, isGone } = this.all[HOOK];
    return !isGone && bite && bite.seconds > bite.attack.tells && bite.seconds < bite.attack.tells + bite.attack.swings + 0.25;
  }

  // 繩子從牠手上飛出去；鉤到以後繃著，另一頭在劍上
  #drawRope(dt) {
    if (this.#twirl(dt)) return;
    const tosses = this.#isTossing;
    const isOut = tosses || this.state === 'throwing' || (this.state === 'pulled' && this.since < 1.6);
    this.rope.visible = isOut && this.all[HOOK].body.mesh.visible;
    if (!this.rope.visible) return;
    const hand = this.all[HOOK].body.handAt(new THREE.Vector3());
    const target = tosses || this.state === 'throwing' ? this.aimAt : new THREE.Vector3(this.dropped.x, LEVEL + 0.05, -this.dropped.y);
    const reach = tosses ? 1 : this.state === 'throwing' ? clamp(this.since / THROW_SECONDS, 0.02, 1) : 1;
    const end = hand.clone().lerp(target, reach);
    this.#stretch(hand, end);
  }

  #stretch(hand, end) {
    this.rope.position.copy(hand);
    this.rope.scale.set(1, hand.distanceTo(end), 1);
    this.rope.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), end.clone().sub(hand).normalize());
  }

  // 鉤子瞄準玩家腰上的劍；由外面每格更新
  aimAt = new THREE.Vector3();
}
