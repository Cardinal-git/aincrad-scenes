// 灰狼：白天在狼丘睡，傍晚站上坡線嚎叫，夜裡跟著野豬。外形見 wolf-model.js，動作見 wolf-body.js。
import * as THREE from '../../../../../../vendor/three/build/three.module.js';
import { distance, easeFactor, hash, smoothstep, wrapAngle } from '../../lib/math.js';
import { SPOTS, STOP_AT, pointOnRoad, skylinePoint } from '../../terrain/land.js';
import { FightingWolf, hasOneFallen } from '../../beasts/fighting-wolf.js';
import { groundUnder, standOnGround } from '../../beasts/footing.js';
import { createFurMaterial } from '../../beasts/fur.js';
import { isLeftAlone } from '../../play/life-table.js';
import { groupCentre, pointOnTrail, trailBetween } from '../../beasts/trails.js';
import { WolfBody } from '../../beasts/wolf-body.js';

const SIZES = [1.46, 1.14, 1.06, 1.18]; // 肩高約 0.9～1.1 公尺；帶頭的那隻最大
const CHASERS = 3;
const ANGER_SECONDS = 14;
const GROWL_SECONDS = 2;
const CHASE_SPEED = 5.8; // 比跑的慢一點：下定決心跑就甩得掉
const GIVE_UP_BEYOND = 125;

// 傍晚四隻狼站的位置：從這個里程往左看，天際線上的四個角度
export const HOWL_SEEN_FROM = STOP_AT.wolf - 104;
const SKYLINE_ANGLES = [0.62, 0.51, 0.74, 0.88];

// 靠多近會惹到牠們，看牠們當時在做什麼。留在路上，牠們只看著
const PROVOKED_WITHIN = { howl: 21, stalk: 12 };
const PROVOKED_DEFAULT = 15;
const PROVOKED_FROM_ROAD = 5;
const WAKES_WITHIN = 40; // 趴著的狼抬起頭
const GETS_UP_WITHIN = 18;
const ON_ROAD = 3.6;

const headingTo = (from, to) => Math.atan2(to.y - from.y, to.x - from.x);
const crest = SPOTS['wolf-crest'];

class Wolf extends FightingWolf {
  constructor(index, simple, material, scene, eyeMesh) {
    super(index);
    this.body = new WolfBody({ simple, material, size: SIZES[index], seed: hash(index, 6), isLeader: index === 0 });
    this.object = this.body.mesh;
    this.object.visible = false;
    this.eyes = [-1, 1].map(side => {
      const eye = eyeMesh.clone();
      eye.userData.side = side;
      eye.visible = false;
      scene.add(eye);
      return eye;
    });
    scene.add(this.object);
    Object.assign(this, { walking: false, howlSeconds: 0, howlLength: 5 });
  }

  startHowl(seconds) {
    this.howlSeconds = seconds;
    this.howlLength = seconds;
  }
}

export class WolfPack {
  constructor({ scene, quality, sound, hurtPlayer }) {
    Object.assign(this, { quality, sound, hurtPlayer });
    const eyeMesh = new THREE.Mesh(
      new THREE.SphereGeometry(0.018, 5, 4),
      new THREE.MeshBasicMaterial({ color: '#ffe08a', fog: false }),
    );
    const { material } = createFurMaterial();
    const count = quality.name === 'phone' ? 3 : 4;
    this.wolves = Array.from({ length: count }, (_, i) => new Wolf(i, quality.name !== 'desktop', material, scene, eyeMesh));
    this.anger = 0;
    this.struckAt = null; // 被砍的時候在哪；沒被砍是 null
    this.coolDown = 0;
    this.sinceBite = Infinity; // 輪流撲，見 fighting-wolf.js
    this.howlSpots = SKYLINE_ANGLES.map(angle => skylinePoint(HOWL_SEEN_FROM, angle));
  }

  get isAngry() {
    return this.anger > 0 || this.struckAt !== null;
  }

  // 劍打得到的
  get targets() {
    return this.wolves.filter(wolf => wolf.awake && wolf.object.visible);
  }

  sleepAll() {
    for (const wolf of this.wolves) wolf.awake = false;
  }

  // 讓第 index 隻抬頭嚎叫；回傳牠的位置，聲音從那裡來。被打倒了就是 null，那一聲不叫
  howl(index, seconds) {
    const wolf = this.wolves[index] ?? this.wolves[0];
    if (wolf.isGone) return null;
    wolf.startHowl(seconds);
    return wolf;
  }

  update(dt, group, player, clock, night) {
    this.sinceBite += dt;
    this.#feel(dt, group, player);
    const visibleWithin = this.quality.beasts.simulateWithin;
    for (const wolf of this.wolves) {
      if (wolf.stayAway(dt, player)) {
        wolf.object.visible = false;
        this.#shineEyes(wolf, player, clock, 0);
        continue;
      }
      const isFar = distance(groupCentre(group), player) > visibleWithin && distance(wolf, player) > 200;
      const goal = this.#goalOf(wolf, group, clock);
      if (!wolf.awake || isFar) this.#putInPlace(wolf, goal, !isFar);
      else this.#live(wolf, group, goal, player, dt);
      wolf.object.visible = !isFar;
      this.#shineEyes(wolf, player, clock, isFar ? 0 : night);
    }
  }

  #putInPlace(wolf, goal, awake) {
    wolf.calmDown();
    Object.assign(wolf, { awake, x: goal.x, y: goal.y, heading: goal.heading, speed: 0 });
    for (let i = 0; i < 8; i++) wolf.body.update(0.3, 0, goal.lies ? 'sleep' : 'stand'); // 直接擺好姿勢
  }

  // 有一隻被砍了：整群都上，不必先低吼；最後一刀過了一陣子、人跑遠了就算了。回傳 true：這一格由這裡決定
  #rememberBlows(dt, player) {
    const alive = this.wolves.filter(wolf => !wolf.isGone);
    if (hasOneFallen(this.wolves)) for (const wolf of alive) wolf.anger = wolf.angryFor;
    for (const wolf of alive) wolf.anger = Math.max(0, wolf.anger - dt);
    const struck = alive.find(wolf => wolf.isAngry);
    if (!struck && !this.struckAt) return false;
    if (struck && !this.struckAt) {
      this.struckAt = { x: struck.x, y: struck.y }; // 追多遠從這裡量：雨天、夜裡牠們不在狼丘
      this.sound.at('growl', struck);
    }
    const anger = Math.max(0, ...alive.map(wolf => wolf.anger));
    for (const wolf of alive) wolf.anger = anger; // 砍一隻，整群都記得；打倒了那一隻也一樣
    if (!anger || player.isSafe || isLeftAlone(player) || distance(this.struckAt, player) > GIVE_UP_BEYOND) this.#giveUp();
    return true;
  }

  #giveUp() {
    Object.assign(this, { anger: 0, struckAt: null, coolDown: 6 });
    for (const wolf of this.wolves) Object.assign(wolf, { anger: 0 }).calmDown();
  }

  #feel(dt, group, player) {
    if (this.#rememberBlows(dt, player)) return;
    if (this.anger > 0) {
      this.anger -= dt;
      const nearKiln = player.along > STOP_AT.kiln - 30;
      if (this.anger <= 0 || distance(crest, player) > GIVE_UP_BEYOND || nearKiln || player.isSafe || isLeftAlone(player)) this.#giveUp();
      return;
    }
    this.coolDown -= dt;
    if (this.coolDown > 0 || player.isSafe || isLeftAlone(player) || group.doing === 'cower') return; // 縮在城牆下的狼不咬人
    const nearest = Math.min(...this.wolves.filter(wolf => wolf.awake && !wolf.isGone).map(wolf => distance(wolf, player)));
    let provokedWithin = PROVOKED_WITHIN[group.doing] ?? PROVOKED_DEFAULT;
    if (player.offRoad < ON_ROAD) provokedWithin = PROVOKED_FROM_ROAD;
    if (player.speed > 5.5) provokedWithin *= 1.3;
    if (nearest < provokedWithin) {
      this.anger = ANGER_SECONDS;
      this.sound.at('growl', { x: player.x + 2, y: player.y });
    }
  }

  #goalOf(wolf, group, clock) {
    const { index } = wolf;
    if (group.doing === 'travel') {
      const trail = trailBetween(group.from, group.at);
      return pointOnTrail(trail, group.progress * trail.length - index * 3);
    }
    if (group.doing === 'howl') {
      const spot = this.howlSpots[index];
      const sideways = Math.atan2(crest.ty, crest.tx) + Math.PI;
      return { x: spot.x, y: spot.y, heading: sideways + (hash(index, 2, 77) - 0.5) * 1.1 };
    }
    if (group.doing === 'sleep' && index === 0) { // 白天放哨的那一隻：站在坡線上，面向路
      const { x, y } = this.howlSpots[2];
      return { x, y, heading: headingTo({ x, y }, pointOnRoad(STOP_AT.wolf - 70)) };
    }
    if (group.doing === 'sleep') { // 其他的趴在窩口
      const den = SPOTS['wolf-den'];
      const along = [0, -4.2, 3.6, 7.4][index];
      const x = den.x + den.tx * along + den.ty * 3.4;
      const y = den.y + den.ty * along - den.tx * 3.4;
      return { x, y, heading: Math.atan2(den.ty, den.tx) + index * 1.9, lies: true };
    }
    const centre = SPOTS[group.at];
    if (group.doing === 'stalk') {
      const angle = index * 1.1 + clock * 0.008;
      return { x: centre.x + Math.cos(angle) * 11, y: centre.y + Math.sin(angle) * 11, heading: headingTo(centre, SPOTS.field) };
    }
    const angle = index * 2.1;
    const lies = index % 2 === 1;
    return { x: centre.x + Math.cos(angle) * 3.3, y: centre.y + Math.sin(angle) * 3, heading: angle + 1.4, lies };
  }

  #live(wolf, group, goal, player, dt) {
    const near = distance(wolf, player);
    const intent = wolf.backOff(player) ?? (this.struckAt || (this.anger > 0 && wolf.index < CHASERS)
      ? this.#chase(wolf, player, dt)
      : this.#rest(wolf, group, goal, player, near));
    wolf.follow(dt, intent, { turns: 4, ease: easeFactor(dt, 4) });
    this.#animate(wolf, group, intent, dt);
    const casts = near < (this.quality.shadows?.radius ?? 0);
    wolf.object.castShadow = casts;
  }

  #chase(wolf, player, dt) {
    wolf.howlSeconds = 0;
    if (!this.struckAt && this.anger > ANGER_SECONDS - GROWL_SECONDS) return { heading: headingTo(wolf, player), speed: 0, pose: 'growl' }; // 先警告
    return wolf.hunt(dt, player, { pack: this, runs: CHASE_SPEED, hurtPlayer: this.hurtPlayer });
  }

  #rest(wolf, group, goal, player, near) {
    const away = distance(wolf, goal);
    wolf.walking = away > (wolf.walking ? 0.3 : 1.2);
    if (wolf.walking) return { heading: headingTo(wolf, goal), speed: away > 12 ? 5.5 : 1.7 };
    const lies = goal.lies && near > GETS_UP_WITHIN;
    const facesPlayer = !lies && near < 34 && group.doing !== 'howl';
    return {
      heading: facesPlayer ? headingTo(wolf, player) : goal.heading,
      speed: 0,
      lies,
      isAsleep: lies && near > WAKES_WITHIN,
    };
  }

  #animate(wolf, group, intent, dt) {
    wolf.howlSeconds = Math.max(0, wolf.howlSeconds - dt);
    const isHowling = group.doing === 'howl' && wolf.howlSeconds > 0.4;
    const atRest = isHowling ? 'howl' : intent.isAsleep ? 'sleep' : intent.lies ? 'lie' : wolf.speed > 3 ? 'run' : 'stand';
    const pose = intent.pose ?? atRest; // 有寫姿勢的是在打
    standOnGround(wolf.object, wolf, { tilt: pose === 'sleep' || pose === 'lie' ? 0.9 : 0.6 });
    wolf.body.update(dt, Math.abs(wolf.speed), pose, groundUnder(wolf.object));
  }

  // 夜裡只看得到眼睛
  #shineEyes(wolf, player, clock, night) {
    const near = distance(wolf, player);
    const toPlayer = headingTo(wolf, player);
    const facesPlayer = Math.cos(wrapAngle(toPlayer - wolf.heading)) > 0.1;
    const blinks = Math.sin(clock * 0.7 + wolf.index * 2) < -0.96;
    const shines = night > 0.7 && near > 7 && near < 90 && facesPlayer && !blinks;
    for (const eye of wolf.eyes) {
      eye.visible = shines;
      if (!shines) continue;
      const { side } = eye.userData;
      wolf.body.bones.head.getWorldPosition(eye.position);
      eye.position.x += Math.cos(toPlayer) * 0.13 - Math.sin(toPlayer) * 0.045 * side;
      eye.position.y += 0.02;
      eye.position.z -= Math.sin(toPlayer) * 0.13 + Math.cos(toPlayer) * 0.045 * side;
      eye.scale.setScalar(1 + near * 0.035);
    }
  }
}
