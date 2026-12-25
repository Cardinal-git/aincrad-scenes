// 灰狼：白天在狼丘睡，傍晚站上坡線嚎叫，夜裡跟著野豬。外形見 wolf-model.js，動作見 wolf-body.js。
import * as THREE from '../../../../../../vendor/three/build/three.module.js';
import { clamp, distance, easeFactor, hash, smoothstep, wrapAngle } from '../../lib/math.js';
import { SPOTS, STOP_AT, pointOnRoad, skylinePoint } from '../../terrain/land.js';
import { groundUnder, standOnGround } from '../../beasts/footing.js';
import { createFurMaterial } from '../../beasts/fur.js';
import { groupCentre, pointOnTrail, trailBetween } from '../../beasts/trails.js';
import { WolfBody } from '../../beasts/wolf-body.js';

const SIZES = [1.46, 1.14, 1.06, 1.18]; // 肩高約 0.9～1.1 公尺；帶頭的那隻最大
const CHASERS = 3;
const ANGER_SECONDS = 14;
const GROWL_SECONDS = 2;
const CHASE_SPEED = 5.8; // 比跑的慢一點：下定決心跑就甩得掉
const BITE_SECONDS = 1.3;
const BITE_DAMAGE = 11;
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

class Wolf {
  constructor(index, simple, material, scene, eyeMesh) {
    this.index = index;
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
    Object.assign(this, {
      x: 0, y: 0, heading: 0, speed: 0, awake: false, walking: false,
      howlSeconds: 0, howlLength: 5, biteSeconds: 0, hasBitten: false,
    });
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
    this.coolDown = 0;
    this.howlSpots = SKYLINE_ANGLES.map(angle => skylinePoint(HOWL_SEEN_FROM, angle));
  }

  get isAngry() {
    return this.anger > 0;
  }

  sleepAll() {
    for (const wolf of this.wolves) wolf.awake = false;
  }

  // 讓第 index 隻抬頭嚎叫；回傳牠的位置，聲音從那裡來
  howl(index, seconds) {
    const wolf = this.wolves[index] ?? this.wolves[0];
    wolf.startHowl(seconds);
    return wolf;
  }

  update(dt, group, player, clock, night) {
    this.#feel(dt, group, player);
    const visibleWithin = this.quality.beasts.simulateWithin;
    for (const wolf of this.wolves) {
      const isFar = distance(groupCentre(group), player) > visibleWithin && distance(wolf, player) > 200;
      const goal = this.#goalOf(wolf, group, clock);
      if (!wolf.awake || isFar) this.#putInPlace(wolf, goal, !isFar);
      else this.#live(wolf, group, goal, player, dt);
      wolf.object.visible = !isFar;
      this.#shineEyes(wolf, player, clock, isFar ? 0 : night);
    }
  }

  #putInPlace(wolf, goal, awake) {
    Object.assign(wolf, { awake, x: goal.x, y: goal.y, heading: goal.heading, speed: 0 });
    for (let i = 0; i < 8; i++) wolf.body.update(0.3, 0, goal.lies ? 'sleep' : 'stand'); // 直接擺好姿勢
  }

  #feel(dt, group, player) {
    if (this.anger > 0) {
      this.anger -= dt;
      const nearKiln = player.along > STOP_AT.kiln - 30;
      if (distance(crest, player) > GIVE_UP_BEYOND || nearKiln || player.isSafe) this.anger = 0;
      if (this.anger <= 0) this.coolDown = 6;
      return;
    }
    this.coolDown -= dt;
    if (this.coolDown > 0 || player.isSafe || group.doing === 'cower') return; // 縮在城牆下的狼不咬人
    const nearest = Math.min(...this.wolves.filter(wolf => wolf.awake).map(wolf => distance(wolf, player)));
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
    const intent = this.anger > 0 && wolf.index < CHASERS
      ? this.#chase(wolf, player, near, dt)
      : this.#rest(wolf, group, goal, player, near);
    const maxTurn = 4 * dt;
    wolf.heading = wrapAngle(wolf.heading + clamp(wrapAngle(intent.heading - wolf.heading), -maxTurn, maxTurn));
    wolf.speed += (intent.speed - wolf.speed) * easeFactor(dt, 4);
    wolf.x += Math.cos(wolf.heading) * wolf.speed * dt;
    wolf.y += Math.sin(wolf.heading) * wolf.speed * dt;
    this.#animate(wolf, group, intent, dt);
    const casts = near < (this.quality.shadows?.radius ?? 0);
    wolf.object.castShadow = casts;
  }

  #chase(wolf, player, near, dt) {
    const toPlayer = headingTo(wolf, player);
    if (this.anger > ANGER_SECONDS - GROWL_SECONDS) return { heading: toPlayer, speed: 0, clip: 'growl' }; // 先警告
    if (wolf.biteSeconds > 0) {
      wolf.biteSeconds -= dt;
      if (wolf.biteSeconds < 0.85 && !wolf.hasBitten) {
        wolf.hasBitten = true;
        if (near < 2.3) this.hurtPlayer(BITE_DAMAGE, wolf, '灰狼');
      }
      return { heading: toPlayer, speed: 0, clip: 'bite' };
    }
    if (near < 1.9) {
      wolf.biteSeconds = BITE_SECONDS;
      wolf.hasBitten = false;
    }
    const spread = wolf.index * 2.1; // 不擠在同一點
    const target = { x: player.x + Math.cos(spread) * 1.2, y: player.y + Math.sin(spread) * 1.2 };
    return { heading: headingTo(wolf, target), speed: near > 2 ? CHASE_SPEED : 0, clip: 'idle' };
  }

  #rest(wolf, group, goal, player, near) {
    const away = distance(wolf, goal);
    wolf.walking = away > (wolf.walking ? 0.3 : 1.2);
    if (wolf.walking) return { heading: headingTo(wolf, goal), speed: away > 12 ? 5.5 : 1.7, clip: 'idle' };
    const lies = goal.lies && near > GETS_UP_WITHIN;
    const facesPlayer = !lies && near < 34 && group.doing !== 'howl';
    return {
      heading: facesPlayer ? headingTo(wolf, player) : goal.heading,
      speed: 0,
      clip: 'idle',
      lies,
      isAsleep: lies && near > WAKES_WITHIN,
    };
  }

  #animate(wolf, group, intent, dt) {
    wolf.howlSeconds = Math.max(0, wolf.howlSeconds - dt);
    let pose = { growl: 'growl', bite: 'bite' }[intent.clip] ?? 'stand';
    if (group.doing === 'howl' && wolf.howlSeconds > 0.4) pose = 'howl';
    else if (intent.isAsleep) pose = 'sleep';
    else if (intent.lies) pose = 'lie';
    else if (wolf.speed > 3) pose = 'run';
    standOnGround(wolf.object, wolf, { tilt: pose === 'sleep' || pose === 'lie' ? 0.9 : 0.6 });
    wolf.body.update(dt, wolf.speed, pose, groundUnder(wolf.object));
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
