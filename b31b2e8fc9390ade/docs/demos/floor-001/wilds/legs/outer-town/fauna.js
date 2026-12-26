// 外城的動物：公有草地上約斯特家的羊、屋頂上的豆子，和夜裡從牆的缺口走進來的野豬。
import { Pets } from '../../beasts/pets.js';
import { houseNamed as homeOf, atDoorOf as porchOf } from './plan.js';
import { STOP_AT } from '../../terrain/land.js';
import { BoarHerds } from '../../beasts/boars.js';
import { createFurMaterial } from '../../beasts/fur.js';
import { groundUnder, standOnGround } from '../../beasts/footing.js';
import { GoatBody } from '../../beasts/goat-body.js';
import { whereabouts } from '../../beasts/routine.js';
import { TAU, clamp, distance, easeFactor, hash, wrapAngle } from '../../lib/math.js';
import { createWall } from '../../lib/walls.js';
import { SPOTS } from '../../terrain/land.js';
import { SAFE_LINE } from './line.js';
import { onRidge } from './plan.js';

const headingTo = (from, to) => Math.atan2(to.y - from.y, to.x - from.x);

// 野豬天黑才進來，直直走到橡樹下；橡實被人移到缺口的話，就停在缺口
export const BOAR_TABLE = {
  periods: { dawn: 5, day: 8, dusk: 16.5, night: 18.7 },
  groups: [
    {
      id: 'boars',
      kind: 'boar',
      name: '野豬',
      count: 4,
      pace: 0,
      plan: [
        { from: 4.6, at: 'outside-gap', doing: 'graze', say: '白石頭外面，土又被翻過了。蹄印往牆那邊去。' },
        { from: 20.2, at: 'oak', doing: 'acorns', say: '橡樹下有拱土聲，和喀啦喀啦咬碎東西的聲音。' },
      ],
      rain: [{ from: 0, at: 'outside-gap', doing: 'graze', say: '下雨。牠們沒有來。' }],
    },
  ],
};

function placeBoar(group, i, clock) {
  const spot = SPOTS[group.at];
  const angle = i * 1.7 + 0.6;
  const turn = Math.floor(clock / 11 + hash(i, 8));
  const away = group.doing === 'acorns' ? 1.7 + 1.6 * hash(turn, i, 9) : 4 + 5 * hash(turn, i, 9);
  const pose = group.doing === 'acorns' ? 'root' : hash(turn, i, 12) > 0.7 ? 'look' : 'graze';
  return {
    x: spot.x + Math.cos(angle) * away,
    y: spot.y + Math.sin(angle) * away,
    heading: angle + Math.PI + (hash(turn, i, 11) - 0.5),
    pose,
  };
}

const GOATS = 5;
const RUNS_FROM = 3.2; // 有人這麼近就讓開
const LAMP = { night: [19.2, 5.8] };

class GoatFlock {
  constructor({ scene, quality, sound }) {
    Object.assign(this, { quality, sound });
    const { material } = createFurMaterial();
    const simple = quality.name !== 'desktop';
    const make = (index, kind, size) => {
      const body = new GoatBody({ simple, material, size, seed: hash(index, 21), kind });
      body.mesh.visible = false;
      scene.add(body.mesh);
      return { index, body, x: 0, y: 0, heading: 0, speed: 0, awake: false };
    };
    this.goats = Array.from({ length: quality.name === 'phone' ? 3 : GOATS }, (_, i) =>
      make(i, [0, 1, 2, 0, 1][i], 0.95 + 0.2 * hash(i, 22)),
    );
    this.wheat = { ...make(9, 0, 1.0), ...onRidge('goat-roof', 3.55) };
    this.wheat.home = this.wheat.heading;
  }

  #goalOf({ index }, hour, clock) {
    const isNight = hour > LAMP.night[0] || hour < LAMP.night[1];
    const { green } = SPOTS;
    if (isNight) {
      const pen = { x: green.x - 17 * green.ty - 9 * green.tx, y: green.y + 17 * green.tx - 9 * green.ty };
      return { x: pen.x + (index % 3) * 1.1 - 1.1, y: pen.y + Math.floor(index / 3) * 1.2 - 0.5, heading: index * 1.3, pose: 'lie' };
    }
    const turn = Math.floor(clock / 17 + index * 0.31);
    const angle = index * 2.4 + hash(turn, index, 23) * 0.7;
    const away = 5 + 9 * hash(turn, index, 24);
    const idle = hash(turn, index, 25);
    return {
      x: green.x + Math.cos(angle) * away,
      y: green.y + Math.sin(angle) * away,
      heading: hash(turn, index, 26) * TAU,
      pose: idle > 0.86 ? 'lie' : idle > 0.7 ? 'look' : 'graze',
    };
  }

  update(dt, player, { hour, snap }, clock) {
    const within = Math.min(260, this.quality.beasts.simulateWithin);
    const isNear = distance(SPOTS.green, player) < within;
    for (const goat of this.goats) {
      goat.body.mesh.visible = isNear;
      if (!isNear) {
        goat.awake = false;
        continue;
      }
      const goal = this.#goalOf(goat, hour, clock);
      if (!goat.awake || snap) Object.assign(goat, { x: goal.x, y: goal.y, heading: goal.heading, speed: 0, awake: true });
      this.#live(goat, goal, player, dt);
    }
    this.#keepWheat(dt, player);
  }

  #live(goat, goal, player, dt) {
    const near = distance(goat, player);
    const isShy = near < RUNS_FROM * (player.speed > 5 ? 1.8 : 1) && player.speed > 1.2;
    const left = distance(goat, goal);
    let wanted = goal.heading;
    let speed = 0;
    if (isShy) {
      wanted = headingTo(player, goat);
      speed = 3.4;
    } else if (left > 0.6) {
      wanted = headingTo(goat, goal);
      speed = left > 6 ? 1.6 : 0.8;
    }
    const maxTurn = (isShy ? 6 : 1.8) * dt;
    goat.heading = wrapAngle(goat.heading + clamp(wrapAngle(wanted - goat.heading), -maxTurn, maxTurn));
    goat.speed += (speed - goat.speed) * easeFactor(dt, 4);
    goat.x += Math.cos(goat.heading) * goat.speed * dt;
    goat.y += Math.sin(goat.heading) * goat.speed * dt;
    const { body } = goat;
    standOnGround(body.mesh, goat, { tilt: 0.7 });
    body.update(dt, goat.speed, speed ? 'stand' : goal.pose, near < 30 ? groundUnder(body.mesh) : null);
    body.mesh.castShadow = near < (this.quality.shadows?.radius ?? 0);
    if (near < 50 && Math.random() < dt * 0.035) this.sound.at('bleat', goat);
  }

  // 豆子站在屋脊上。有人在底下，牠就低頭看
  #keepWheat(dt, player) {
    const { wheat } = this;
    const near = distance(wheat, player);
    const { mesh } = wheat.body;
    mesh.visible = near < 220;
    if (!mesh.visible) return;
    const wanted = near < 22 ? headingTo(wheat, player) : wheat.home;
    const turn = clamp(wrapAngle(wanted - wheat.home), -0.9, 0.9); // 屋脊很窄，只轉一點
    wheat.heading += wrapAngle(wheat.home + turn - wheat.heading) * easeFactor(dt, 1.5);
    mesh.position.set(wheat.x, wheat.height, -wheat.y);
    mesh.rotation.y = wheat.heading + Math.PI / 2;
    mesh.castShadow = near < (this.quality.shadows?.radius ?? 0);
    wheat.body.update(dt, 0, near < 22 ? 'look' : 'stand');
    if (near < 45 && Math.random() < dt * 0.05) this.sound.at('bleat', wheat);
  }
}

export async function createFauna(shared) {
  const pets = new Pets(shared, {
    house: homeOf('farmhouse'), porch: (out, side) => porchOf('farmhouse', out, side), along: STOP_AT.farmhouse, side: -2.704, town: true,
  });
  const herds = new BoarHerds({
    ...shared,
    groups: BOAR_TABLE.groups,
    placeInHerd: placeBoar,
    walls: SAFE_LINE.slice(1).map((to, i) => createWall(SAFE_LINE[i], to)), // 牠們過不了白石頭
  });
  const flock = new GoatFlock(shared);
  let clock = 0;
  let groups = {};
  return {
    pets,
    herds,
    flock,
    acornsMoved: false, // 橡實倒在缺口了
    get groups() {
      return groups;
    },
    get isThreatening() {
      return herds.anyAngry;
    },
    update(dt, player, now) {
      pets.update(dt, player, now);
      clock += dt;
      const [boars] = whereabouts(BOAR_TABLE, { hour: now.hour, rain: now.rain });
      if (this.acornsMoved && boars.doing === 'acorns')
        Object.assign(boars, { at: 'gap', say: '缺口那邊喀啦喀啦響。田裡什麼聲音也沒有。' });
      groups = { boars };
      if (now.snap) herds.sleepAll();
      herds.update(dt, groups, player, clock, now.snap);
      flock.update(dt, player, now, clock);
    },
  };
}
