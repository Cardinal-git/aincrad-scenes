// 往美黛路上的動物：林子裡會走路的草、林鹿、牧人的羊、泥炭田的沼蟹。
import { Crabs } from '../../beasts/crabs.js';
import { Walkers } from '../../beasts/walkers.js';
import { DeerBody } from '../../beasts/deer-body.js';
import { createFurMaterial } from '../../beasts/fur.js';
import { groundUnder, standOnGround } from '../../beasts/footing.js';
import { Flock, scatterOn } from '../../beasts/flock.js';
import { GoatBody } from '../../beasts/goat-body.js';
import { whereabouts } from '../../beasts/routine.js';
import { TAU, clamp, distance, easeFactor, hash, wrapAngle } from '../../lib/math.js';
import { offsetFrom } from '../../places/prop-batch.js';
import { SPOTS } from '../../terrain/land.js';

// 會走路的草各自的地盤：[路上第幾公尺, 右邊幾公尺]。輕的裝置只放前面幾株
const WALKER_HOMES = [
  [470, 27],
  [905, 31],
  [1085, -30],
  [560, -33],
  [1275, 34],
  [660, 36],
  [985, -40],
  [1340, -36],
];

const headingTo = (from, to) => Math.atan2(to.y - from.y, to.x - from.x);

// 鹿清晨來舔鹽，白天躲在林子裡，傍晚到林子邊上吃草
export const DEER_TABLE = {
  periods: { dawn: 5, day: 8.5, dusk: 16, night: 20 },
  groups: [
    {
      id: 'deer',
      kind: 'deer',
      name: '鹿',
      count: 5,
      pace: 0,
      plan: [
        { from: 4.6, at: 'salt', doing: 'lick', say: '有東西在舔石頭。很輕，一下一下的。' },
        { from: 9, at: 'thicket', doing: 'rest', say: '' },
        { from: 15.8, at: 'edge', doing: 'graze', say: '湖就在前面。林子邊上有幾頭鹿在吃草。' },
        { from: 20.5, at: 'thicket', doing: 'sleep', say: '' },
      ],
      rain: [{ from: 0, at: 'thicket', doing: 'rest', say: '' }],
    },
  ],
};
const ALARM = { armed: 17, running: 26, bare: 4.2 }; // 帶著劍、用跑的、空著手慢慢走
const WARY_SECONDS = 40;
const FLEE = { speed: 8.6, seconds: 5.5 };

// 走向 goal、轉身、站好。鹿和羊共用
function walk(beast, { goal, wanted, speed, turnRate, ease = 4 }, dt) {
  const maxTurn = turnRate * dt;
  beast.heading = wrapAngle(beast.heading + clamp(wrapAngle((wanted ?? goal.heading) - beast.heading), -maxTurn, maxTurn));
  beast.speed += (speed - beast.speed) * easeFactor(dt, ease);
  beast.x += Math.cos(beast.heading) * beast.speed * dt;
  beast.y += Math.sin(beast.heading) * beast.speed * dt;
}

class DeerHerd {
  constructor({ scene, quality }) {
    this.quality = quality;
    const { material } = createFurMaterial();
    const simple = quality.name !== 'desktop';
    this.deer = Array.from({ length: { desktop: 5, laptop: 3, phone: 2 }[quality.name] }, (_, i) => {
      const body = new DeerBody({ simple, material, seed: hash(i, 621), size: i ? 0.9 + 0.12 * hash(i, 622) : 1.1, isStag: i === 0 });
      body.mesh.visible = false;
      scene.add(body.mesh);
      return { body, index: i, x: 0, y: 0, heading: 0, speed: 0, awake: false };
    });
    this.fleeing = 0;
    this.wary = 0;
    this.clock = 0;
  }

  // 最近的一頭離玩家多遠
  nearest = Infinity;

  #goalOf({ index }, { at, doing }) {
    const spot = SPOTS[at];
    const turn = Math.floor(this.clock / 19 + index * 0.41);
    if (doing === 'lick') {
      const angle = Math.atan2(spot.ty, spot.tx) - 1.9 + index * 0.95; // 圍著石頭低的那一面
      const isWatching = index === 0 || hash(turn, index, 623) > 0.72;
      return {
        x: spot.x + Math.cos(angle) * 2.5,
        y: spot.y + Math.sin(angle) * 2.5,
        heading: angle + Math.PI + (index === 0 ? 1.4 : 0),
        pose: isWatching ? 'look' : 'lick',
      };
    }
    const angle = index * 1.9 + (doing === 'sleep' ? 0 : hash(turn, index, 624));
    const away = 3 + (doing === 'graze' ? 9 : 4) * hash(doing === 'sleep' ? 1 : turn, index, 625);
    const pose = { graze: hash(turn, index, 626) > 0.75 ? 'look' : 'graze', rest: index % 2 ? 'lie' : 'stand', sleep: 'lie' }[doing];
    return { x: spot.x + Math.cos(angle) * away, y: spot.y + Math.sin(angle) * away, heading: hash(turn, index, 627) * TAU, pose };
  }

  update(dt, player, group, { isArmed, snap }) {
    this.clock += dt;
    const spot = SPOTS[group.at];
    const isNear = distance(spot, player) < Math.min(280, this.quality.beasts.simulateWithin);
    this.nearest = Infinity;
    if (snap) Object.assign(this, { fleeing: 0, wary: 0 });
    this.fleeing = Math.max(0, this.fleeing - dt);
    if (this.fleeing === 0) this.wary = Math.max(0, this.wary - dt);
    const alarm = player.speed > 5.5 ? ALARM.running : isArmed ? ALARM.armed : ALARM.bare;
    for (const deer of this.deer) {
      const { body } = deer;
      body.mesh.visible = isNear;
      if (!isNear) {
        deer.awake = false;
        continue;
      }
      const goal = this.#goalOf(deer, group);
      if (!deer.awake || snap) Object.assign(deer, { x: goal.x, y: goal.y, heading: goal.heading, speed: 0, awake: true });
      const near = distance(deer, player);
      this.nearest = Math.min(this.nearest, near);
      if (near < alarm && this.fleeing === 0) Object.assign(this, { fleeing: FLEE.seconds, wary: WARY_SECONDS }); // 一頭跑，全都跑
      let pose = goal.pose;
      if (this.fleeing > 0) {
        const away = headingTo(player, deer) + (hash(deer.index, 628) - 0.5) * 0.7;
        walk(deer, { goal, wanted: away, speed: FLEE.speed, turnRate: 6 }, dt);
        pose = 'stand';
      } else if (this.wary > 0) {
        walk(deer, { goal, wanted: headingTo(deer, player), speed: 0, turnRate: 2 }, dt);
        pose = 'look';
      } else {
        const left = distance(deer, goal);
        const isWalking = left > 0.7;
        walk(
          deer,
          { goal, wanted: isWalking ? headingTo(deer, goal) : null, speed: isWalking ? (left > 9 ? 2.2 : 1) : 0, turnRate: 2 },
          dt,
        );
        if (isWalking) pose = 'stand';
        else if (near < alarm * 1.7) pose = 'look';
      }
      standOnGround(body.mesh, deer, { tilt: 0.7 });
      body.update(dt, deer.speed, pose, near < 30 ? groundUnder(body.mesh) : null);
      body.mesh.castShadow = near < (this.quality.shadows?.radius ?? 0);
    }
  }
}

// 羊：白天散在坡上，晚上靠著石圈躺一排
function createSheep({ scene, quality, sound }) {
  const { material } = createFurMaterial();
  const pasture = offsetFrom(SPOTS.ring, -19, 12);
  return new Flock({
    scene,
    quality,
    centre: SPOTS.ring,
    count: { desktop: 8, laptop: 5, phone: 3 }[quality.name],
    makeBody: i =>
      new GoatBody({ simple: quality.name !== 'desktop', material, seed: hash(i, 631), size: 1.12 + 0.2 * hash(i, 632), kind: 3 }),
    onVoice: sheep => sound.at('bleat', sheep),
    goalOf(i, { hour, clock }) {
      if (hour < 19 && hour > 5.8) return scatterOn(pasture, i, clock, { salt: 632 });
      const angle = 2.2 + i * 0.36;
      return { ...offsetFrom(SPOTS.ring, Math.cos(angle) * 8, Math.sin(angle) * 8), heading: i * 1.1, pose: 'lie' };
    },
  });
}

export async function createFauna(shared) {
  const walkers = new Walkers(shared, { homes: WALKER_HOMES, bloomAt: SPOTS.glade });
  const herd = new DeerHerd(shared);
  const flock = createSheep(shared);
  const crabs = new Crabs(shared, offsetFrom(SPOTS.peat, 0, -2.5), 12);
  let groups = {};
  return {
    walkers,
    herd,
    flock,
    crabs,
    hasSmoke: false, // 玩家提著煙籠
    isArmed: true, // 玩家身上有劍
    get groups() {
      return groups;
    },
    get isThreatening() {
      return walkers.isChasing;
    },
    update(dt, player, now) {
      const [deer] = whereabouts(DEER_TABLE, { hour: now.hour, rain: now.rain });
      groups = { deer };
      walkers.update(dt, player, { hasSmoke: this.hasSmoke, hour: now.hour, snap: now.snap });
      herd.update(dt, player, deer, { isArmed: this.isArmed, snap: now.snap });
      flock.update(dt, player, now);
      crabs.update(dt, player);
    },
  };
}
