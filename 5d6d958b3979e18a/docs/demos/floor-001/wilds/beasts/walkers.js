// 林子裡會走路的草怎麼過日子。沒有眼睛，靠氣味。平常一株一株慢慢晃；聞到人就鼓起來，再靠近就追；聞到煙會往後縮。
// 白天打得倒（怎麼打見 brawler.js），天黑收了根就打不動。頭上開花的那一種從來不追人，也打不動。天黑以後把根收起來；有 nightRing 的地方會走回去圍成一圈。
// homes：[路上第幾公尺, 右邊幾公尺]；bloomAt：開花的那一株在哪；nightRing：{ x, y, radius }
import { WalkerBody, createWalkerMaterial } from './walker-body.js';
import { Brawler } from './brawler.js';
import { WEED } from './brawlers.js';
import { spitAcid } from './lone-weeds.js';
import { standOnGround } from './footing.js';
import { TAU, clamp, distance, easeFactor, hash, wrapAngle } from '../lib/math.js';
import { isLeftAlone } from '../play/life-table.js';
import { pointOnRoad } from '../terrain/land.js';
import { trunksNear } from '../terrain/planting.js';

const WANDER = 9;
const SMELLS_WITHIN = 14;
const SMOKE_WITHIN = 8.5;
const WARNS_FOR = 2.2; // 先鼓起來這麼久，人還不走才追
const CHASE_SPEED = 4.4; // 比走的快、比跑的慢
const ROADSIDE = 3.4;
const GIVES_UP = { fromHome: 46, fromPlayer: 27 };

const headingTo = (from, to) => Math.atan2(to.y - from.y, to.x - from.x);

export class Walkers {
  constructor({ scene, quality, sound, puffs, hurtPlayer, canStandAt }, { homes, bloomAt = null, size = 0.92, nightRing = null }) {
    Object.assign(this, { quality, sound, puffs, hurtPlayer, canStandAt, nightRing });
    const material = createWalkerMaterial();
    const simple = quality.name !== 'desktop';
    const count = Math.ceil(homes.length * { desktop: 1, laptop: 0.72, phone: 0.5 }[quality.name]);
    const make = (home, i, blooms) => {
      const body = new WalkerBody({ simple, material, seed: hash(i, 601), kind: i % 3, blooms, size: size * (1 + 0.32 * hash(i, 602)) });
      body.mesh.visible = false;
      scene.add(body.mesh);
      return Object.assign(new Brawler(i, WEED), { home, body, blooms, x: home.x, y: home.y, heading: hash(i, 603) * TAU, mood: 'calm', warned: 0 });
    };
    this.plants = homes.slice(0, count).map(([along, right], i) => make(pointOnRoad(along, right), i, false));
    this.bloom = bloomAt && make(bloomAt, 20, true);
    if (this.bloom) this.plants.push(this.bloom);
    this.clock = 0;
    this.sinceBite = Infinity; // 輪流打
  }

  // brawler.js 叫牠們 wolves：輪流出手的
  get wolves() {
    return this.plants;
  }

  // 劍打得到的
  get targets() {
    return this.isNight ? [] : this.plants.filter(plant => !plant.blooms && !plant.isGone && plant.body.mesh.visible);
  }

  get isChasing() {
    return this.plants.some(({ mood }) => mood === 'chase');
  }

  // hasSmoke：玩家手上提著煙籠；smellsLikeThem：身上有牠們的味道，不躲也不追
  update(dt, player, { hasSmoke = false, smellsLikeThem = false, hour = 12, snap }) {
    this.clock += dt;
    this.sinceBite += dt;
    this.isNight = hour > 20 || hour < 5.4;
    this.isIgnored = smellsLikeThem;
    const within = this.quality.name === 'desktop' ? 200 : 95;
    for (const plant of this.plants) {
      if (plant.stayAway(dt, player)) {
        plant.body.mesh.visible = false;
        continue;
      }
      plant.awake = true;
      plant.anger = player.isSafe || isLeftAlone(player) ? 0 : Math.max(0, plant.anger - dt);
      const near = distance(plant, player);
      const isNear = Math.min(near, distance(plant.home, player)) < within;
      plant.body.mesh.visible = isNear;
      if (!isNear || snap) plant.calmDown(); // 出招到一半的先收掉，不然別株都輪不到
      if (!isNear || snap) Object.assign(plant, { ...this.#restingPlace(plant), mood: 'calm', warned: 0, speed: 0 });
      if (isNear) this.#live(plant, near, player, hasSmoke, dt);
    }
  }

  // 這個時候牠該在哪：白天在自己那一帶，晚上回去圍成一圈
  #restingPlace({ home, index, blooms }) {
    if (!this.isNight || !this.nightRing) return { x: home.x, y: home.y };
    const { x, y, radius } = this.nightRing;
    const angle = ((index % 20) / this.plants.length) * TAU + (blooms ? 0.3 : 0);
    return { x: x + Math.cos(angle) * radius, y: y + Math.sin(angle) * radius };
  }

  #moodOf(plant, near, player, hasSmoke, dt) {
    if (plant.blooms) return this.isNight ? 'rest' : near < 7 ? 'look' : 'calm';
    if (plant.isAngry && !this.isNight && near < GIVES_UP.fromPlayer) return 'chase'; // 是人先動手的
    if (hasSmoke && near < SMOKE_WITHIN) return 'recoil';
    if (player.offRoad < ROADSIDE) return this.isNight ? 'rest' : 'calm'; // 走在路上不會被追；追到路邊就停
    if (hasSmoke || this.isIgnored || this.isNight || player.isSafe || isLeftAlone(player)) return this.isNight ? 'rest' : 'calm';
    if (plant.mood === 'chase') {
      return near > GIVES_UP.fromPlayer || distance(plant, plant.home) > GIVES_UP.fromHome ? 'calm' : 'chase';
    }
    if (near > SMELLS_WITHIN * (player.speed > 5 ? 1.35 : 1)) return 'calm';
    if (plant.mood !== 'alert') this.sound.at('hiss', plant);
    plant.warned += dt;
    return plant.warned > WARNS_FOR ? 'chase' : 'alert';
  }

  #live(plant, near, player, hasSmoke, dt) {
    const before = plant.mood;
    plant.mood = this.#moodOf(plant, near, player, hasSmoke, dt);
    if (plant.mood === 'calm') plant.warned = Math.max(0, plant.warned - dt * 0.5);
    if (plant.mood === 'chase' && before !== 'chase') this.sound.at('rustle', plant);
    if (before === 'chase' && plant.mood !== 'chase') plant.calmDown();
    if (plant.mood === 'chase') return this.#fight(plant, near, player, dt);
    const back = this.isNight || plant.blooms ? null : plant.backOff(player, this.canStandAt); // 人剛倒下、剛坐起來
    if (back) {
      plant.follow(dt, back, { turns: 4.5, ease: easeFactor(dt, 3) });
      return this.#show(plant, near, dt, 'calm');
    }

    let wanted = plant.heading;
    let speed = 0;
    if (plant.mood === 'recoil') {
      wanted = headingTo(plant, player);
      speed = -1.3;
    } else if (plant.mood === 'alert' || plant.mood === 'look') wanted = headingTo(plant, player);
    else if (plant.mood === 'rest') {
      const place = this.#restingPlace(plant);
      const left = distance(plant, place);
      wanted = left > 0.6 ? headingTo(plant, place) : this.nightRing ? headingTo(plant, this.nightRing) : plant.heading;
      speed = left > 0.6 ? 0.8 : 0;
    } else {
      const turn = Math.floor(this.clock / 15 + plant.index * 0.37);
      const angle = hash(turn, plant.index, 604) * TAU;
      const away = WANDER * (plant.blooms ? 0.35 : 1) * hash(turn, plant.index, 605);
      const goal = { x: plant.home.x + Math.cos(angle) * away, y: plant.home.y + Math.sin(angle) * away };
      const left = distance(plant, goal);
      if (left > 0.8) {
        wanted = headingTo(plant, goal);
        speed = left > 14 ? 1.7 : 0.5;
      }
      if (Math.random() < dt * 0.05 && near < 40) this.sound.at('rustle', plant);
    }
    const maxTurn = 1.3 * dt;
    plant.heading = wrapAngle(plant.heading + clamp(wrapAngle(wanted - plant.heading), -maxTurn, maxTurn));
    plant.speed += (speed - plant.speed) * easeFactor(dt, 2);
    plant.x += Math.cos(plant.heading) * plant.speed * dt;
    plant.y += Math.sin(plant.heading) * plant.speed * dt;
    plant.slideBack(dt);
    this.#show(plant, near, dt, plant.mood === 'look' || (plant.mood === 'rest' && speed > 0) ? 'calm' : plant.mood);
  }

  #fight(plant, near, player, dt) {
    const intent = plant.hunt(dt, player, { pack: this, runs: CHASE_SPEED, hurtPlayer: this.hurtPlayer, sound: this.sound, hits: ({ id }) => id === 'spit' && spitAcid(this.puffs, plant) });
    plant.follow(dt, intent, { turns: 4.5, ease: easeFactor(dt, 3) });
    this.#show(plant, near, dt, intent.pose ?? 'chase');
  }

  #show(plant, near, dt, mood) {
    for (const trunk of trunksNear(plant.x, plant.y)) {
      const away = distance(plant, trunk);
      const reach = trunk.radius + 0.4;
      if (away >= reach || away < 0.001) continue;
      plant.x = trunk.x + ((plant.x - trunk.x) / away) * reach;
      plant.y = trunk.y + ((plant.y - trunk.y) / away) * reach;
    }
    const { body } = plant;
    standOnGround(body.mesh, plant, { tilt: 0.5 });
    body.update(dt, Math.abs(plant.speed), mood);
    body.mesh.castShadow = near < (this.quality.shadows?.radius ?? 0);
  }
}
