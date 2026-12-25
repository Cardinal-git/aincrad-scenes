// 林子裡會走路的草怎麼過日子。沒有眼睛，靠氣味。平常一株一株慢慢晃；聞到人就鼓起來，再靠近就追；聞到煙會往後縮。
// 頭上開花的那一種從來不追人。天黑以後把根收起來；有 nightRing 的地方會走回去圍成一圈。
// homes：[路上第幾公尺, 右邊幾公尺]；bloomAt：開花的那一株在哪；nightRing：{ x, y, radius }
import { WalkerBody, createWalkerMaterial } from './walker-body.js';
import { standOnGround } from './footing.js';
import { TAU, clamp, distance, easeFactor, hash, wrapAngle } from '../lib/math.js';
import { groundHeight, pointOnRoad } from '../terrain/land.js';
import { trunksNear } from '../terrain/planting.js';

const WANDER = 9;
const SMELLS_WITHIN = 14;
const SMOKE_WITHIN = 8.5;
const WARNS_FOR = 2.2; // 先鼓起來這麼久，人還不走才追
const CHASE_SPEED = 4.4; // 比走的快、比跑的慢
const GIVES_UP = { fromHome: 46, fromPlayer: 27 };
const REACH = 1.9;
const HIT = { damage: 13, every: 1.35 };

const headingTo = (from, to) => Math.atan2(to.y - from.y, to.x - from.x);

export class Walkers {
  constructor({ scene, quality, sound, puffs, hurtPlayer }, { homes, bloomAt = null, size = 0.92, nightRing = null }) {
    Object.assign(this, { quality, sound, puffs, hurtPlayer, nightRing });
    const material = createWalkerMaterial();
    const simple = quality.name !== 'desktop';
    const count = Math.ceil(homes.length * { desktop: 1, laptop: 0.72, phone: 0.5 }[quality.name]);
    const make = (home, i, blooms) => {
      const body = new WalkerBody({ simple, material, seed: hash(i, 601), kind: i % 3, blooms, size: size * (1 + 0.32 * hash(i, 602)) });
      body.mesh.visible = false;
      scene.add(body.mesh);
      return {
        home,
        body,
        blooms,
        index: i,
        x: home.x,
        y: home.y,
        heading: hash(i, 603) * TAU,
        speed: 0,
        awake: false,
        mood: 'calm',
        warned: 0,
        hitIn: 0,
      };
    };
    this.plants = homes.slice(0, count).map(([along, right], i) => make(pointOnRoad(along, right), i, false));
    this.bloom = bloomAt && make(bloomAt, 20, true);
    if (this.bloom) this.plants.push(this.bloom);
    this.clock = 0;
  }

  get isChasing() {
    return this.plants.some(({ mood }) => mood === 'chase');
  }

  // hasSmoke：玩家手上提著煙籠；smellsLikeThem：身上有牠們的味道，不躲也不追
  update(dt, player, { hasSmoke = false, smellsLikeThem = false, hour = 12, snap }) {
    this.clock += dt;
    this.isNight = hour > 20 || hour < 5.4;
    this.isIgnored = smellsLikeThem;
    const within = this.quality.name === 'desktop' ? 200 : 95;
    for (const plant of this.plants) {
      const near = distance(plant, player);
      const isNear = Math.min(near, distance(plant.home, player)) < within;
      plant.body.mesh.visible = isNear;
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
    if (hasSmoke && near < SMOKE_WITHIN) return 'recoil';
    if (hasSmoke || this.isIgnored || this.isNight || player.isSafe || player.isDown) return this.isNight ? 'rest' : 'calm';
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

    let wanted = plant.heading;
    let speed = 0;
    if (plant.mood === 'chase') {
      wanted = headingTo(plant, player);
      speed = near > REACH * 0.8 ? CHASE_SPEED : 0;
      this.#strike(plant, near, dt);
    } else if (plant.mood === 'recoil') {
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
    const maxTurn = (plant.mood === 'chase' ? 4.5 : 1.3) * dt;
    plant.heading = wrapAngle(plant.heading + clamp(wrapAngle(wanted - plant.heading), -maxTurn, maxTurn));
    plant.speed += (speed - plant.speed) * easeFactor(dt, plant.mood === 'chase' ? 3 : 2);
    plant.x += Math.cos(plant.heading) * plant.speed * dt;
    plant.y += Math.sin(plant.heading) * plant.speed * dt;
    for (const trunk of trunksNear(plant.x, plant.y)) {
      const away = distance(plant, trunk);
      const reach = trunk.radius + 0.4;
      if (away >= reach || away < 0.001) continue;
      plant.x = trunk.x + ((plant.x - trunk.x) / away) * reach;
      plant.y = trunk.y + ((plant.y - trunk.y) / away) * reach;
    }
    const { body } = plant;
    standOnGround(body.mesh, plant, { tilt: 0.5 });
    body.update(dt, Math.abs(plant.speed), plant.mood === 'look' || (plant.mood === 'rest' && speed > 0) ? 'calm' : plant.mood);
    body.mesh.castShadow = near < (this.quality.shadows?.radius ?? 0);
  }

  #strike(plant, near, dt) {
    plant.hitIn -= dt;
    if (near > REACH || plant.hitIn > 0) return;
    plant.hitIn = HIT.every;
    this.sound.at('lash', plant);
    this.hurtPlayer(HIT.damage, plant, '會走路的草');
    this.puffs.emit(
      { x: plant.x, y: groundHeight(plant.x, plant.y) + 0.9, z: -plant.y },
      { vy: 0.6, radius: 0.1, grow: 0.5, opacity: 0.3, color: [0.62, 0.66, 0.42], life: 0.8 },
    );
  }
}
