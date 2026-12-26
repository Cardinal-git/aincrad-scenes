// 西林的動物，全都是草：林子裡走動的、苗圃裡剛會走的、站在最裡面不走的那一株。
import { standOnGround } from '../../beasts/footing.js';
import { WalkerBody, createWalkerMaterial } from '../../beasts/walker-body.js';
import { Walkers } from '../../beasts/walkers.js';
import { offsetFrom } from '../../lib/offset.js';
import { TAU, distance, easeFactor, hash, lerp, wrapAngle } from '../../lib/math.js';
import { SPOTS } from '../../terrain/land.js';

const HOMES = [
  [560, 24],
  [640, -30],
  [860, 26],
  [930, -28],
  [985, 30],
  [500, -40],
  [800, -44],
  [1010, -34],
  [430, 46],
];
const RING = { ...SPOTS.old, radius: 7.6 };
const OLD_SIZE = 3.3;
const STEP = 0.75; // 小株前後隔多遠
const headingTo = (from, to) => Math.atan2(to.y - from.y, to.x - from.x);

// 剛會走的小株：排成一列跟在圍裙後面。沒有圍裙可以跟就在畦上曬太陽
class Seedlings {
  constructor({ scene, quality, sound }) {
    Object.assign(this, { quality, sound });
    const material = createWalkerMaterial();
    const count = { desktop: 5, laptop: 4, phone: 3 }[quality.name];
    this.all = Array.from({ length: count }, (_, i) => {
      const body = new WalkerBody({
        simple: quality.name !== 'desktop',
        material,
        seed: hash(i, 661),
        kind: i % 3,
        size: 0.24 + 0.09 * hash(i, 662),
      });
      body.mesh.visible = false;
      scene.add(body.mesh);
      const bed = offsetFrom(SPOTS.nursery, -1.8 + (i % 4) * 1.6, 0.2 + 1.1 * (i % 3));
      return { body, index: i, bed, x: bed.x, y: bed.y, heading: hash(i, 663) * TAU, speed: 0 };
    });
    this.clock = 0;
  }

  // 在圍裙後面排好的位置
  #inLine({ x, y, heading }, i) {
    const back = 1.15 + i * STEP;
    return { x: x - Math.cos(heading) * back, y: y - Math.sin(heading) * back, heading };
  }

  // leader：穿著圍裙的人；follows：跟著玩家的有幾株
  update(dt, player, { leader, hasApron, isNight, snap }) {
    this.clock += dt;
    const isNear = distance(SPOTS.nursery, player) < Math.min(150, this.quality.beasts.simulateWithin);
    let ahead = { player, leader };
    this.all.forEach((small, i) => {
      small.body.mesh.visible = isNear && !isNight;
      if (!small.body.mesh.visible) {
        Object.assign(small, small.bed);
        return;
      }
      if (snap) Object.assign(small, leader ? this.#inLine(leader, i) : small.bed);
      const isMine = hasApron && i < 2 && distance(player, SPOTS.nursery) < 60;
      const chief = isMine ? player : leader;
      const key = isMine ? 'player' : 'leader';
      const target = chief ? ahead[key] : small.bed;
      const left = distance(small, target);
      const gap = target === chief ? 1.15 : chief ? STEP : 0.2;
      const wants = left > gap ? Math.min(2.6, (left - gap) * 1.6) : 0;
      small.heading = wrapAngle(
        small.heading + wrapAngle(headingTo(small, target) - small.heading) * easeFactor(dt, 3) * (left > 0.3 ? 1 : 0),
      );
      small.speed += (wants - small.speed) * easeFactor(dt, 5);
      small.x += Math.cos(small.heading) * small.speed * dt;
      small.y += Math.sin(small.heading) * small.speed * dt;
      standOnGround(small.body.mesh, small, { tilt: 0.5 });
      small.body.update(dt * 1.5, small.speed * 2.2, 'calm'); // 腿短，步子快
      small.body.mesh.castShadow = Boolean(this.quality.shadows);
      if (chief) ahead = { ...ahead, [key]: small };
      if (Math.random() < dt * 0.12 && distance(small, player) < 14) this.sound.at('peep', small);
    });
  }
}

export async function createFauna(shared) {
  const { scene, quality } = shared;
  const walkers = new Walkers(shared, { homes: HOMES, size: 1.18, nightRing: RING });
  const seedlings = new Seedlings(shared);
  const old = new WalkerBody({
    simple: quality.name === 'phone',
    material: createWalkerMaterial(),
    seed: 0.4,
    kind: 1,
    size: OLD_SIZE,
  });
  let dusk = 0;
  scene.add(old.mesh);
  standOnGround(old.mesh, { ...SPOTS.old, heading: 0 }, { tilt: 0.3 });
  return {
    walkers,
    seedlings,
    old,
    hasApron: false, // 玩家身上有圍裙的一角
    tilda: null, // 蒂爾達這個人，由 deeds 接上
    groups: {},
    get isThreatening() {
      return walkers.isChasing;
    },
    update(dt, player, now) {
      const isNight = now.hour > 20 || now.hour < 5.4;
      walkers.update(dt, player, { smellsLikeThem: this.hasApron, hour: now.hour, snap: now.snap });
      const tilda = this.tilda && !this.tilda.isHome ? this.tilda : null;
      seedlings.update(dt, player, { leader: tilda, hasApron: this.hasApron, isNight, snap: now.snap });
      const away = distance(SPOTS.old, player);
      old.mesh.visible = away < Math.min(260, quality.beasts.simulateWithin);
      if (!old.mesh.visible) return;
      // 跟著太陽慢慢轉：早上朝東，傍晚朝西，夜裡朝下
      const sun = ((now.hour - 6) / 12) * Math.PI;
      old.mesh.rotation.y = (isNight ? 0 : -sun) + Math.PI / 2;
      old.update(dt * 0.38, 0, isNight ? 'rest' : away < 7 ? 'alert' : 'calm');
      // 夜裡站得比白天高，暗得只剩輪廓：認得出來的是圍著牠的那一圈
      dusk += ((isNight ? 1 : 0) - dusk) * (now.snap ? 1 : easeFactor(dt, 0.25));
      old.mesh.scale.setScalar(OLD_SIZE * lerp(1, 1.24, dusk));
      old.mesh.material.color.setScalar(lerp(1, 0.09, dusk));
      old.mesh.castShadow = Boolean(quality.shadows) && away < quality.shadows.radius;
    },
  };
}
