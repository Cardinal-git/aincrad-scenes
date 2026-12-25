// 北草原的三隻狼。牠們在路的東邊跟著人走，隔一段距離，走多快跟多快。
// 有人跑起來，牠們就追；停下來用走的，牠們也停下來。
import { createFurMaterial } from '../../beasts/fur.js';
import { groundUnder, standOnGround } from '../../beasts/footing.js';
import { WolfBody } from '../../beasts/wolf-body.js';
import { TAU, clamp, distance, easeFactor, hash, wrapAngle } from '../../lib/math.js';
import { SPOTS, STOP_AT, nearestOnRoad, pointOnRoad } from '../../terrain/land.js';

const SIZES = [1.4, 1.12, 1.18];
const RANGE = [STOP_AT.hill + 120, STOP_AT.medai - 130]; // 牠們只在這一段路旁邊
const FOLLOWS_WITHIN = 46;
const KEEPS_AWAY = 17;
const RUNNING = 4.6;
const RUNS_FOR = 2.2; // 連著跑這麼久，牠們才起身追
const CHASE_SPEED = 7.2; // 跑不贏
const CALMS_AFTER = 1.6; // 停下來用走的，這麼久以後牠們就算了
const BITE = { damage: 11, every: 1.7, reach: 1.9 };
const headingTo = (from, to) => Math.atan2(to.y - from.y, to.x - from.x);

export class RoadWolves {
  constructor({ scene, quality, sound, hurtPlayer }) {
    Object.assign(this, { quality, sound, hurtPlayer });
    const { material } = createFurMaterial();
    const count = quality.name === 'phone' ? 2 : 3;
    this.wolves = Array.from({ length: count }, (_, index) => {
      const body = new WolfBody({
        simple: quality.name !== 'desktop',
        material,
        size: SIZES[index],
        seed: hash(index, 871),
        isLeader: index === 0,
      });
      body.mesh.visible = false;
      scene.add(body.mesh);
      return { index, body, x: SPOTS.pack.x + index * 3, y: SPOTS.pack.y - index * 2, heading: 0, speed: 0, biteIn: 0 };
    });
    this.ranFor = 0;
    this.walkedFor = 0;
    this.isChasing = false;
    this.followed = 0; // 並排走了幾秒
    this.clock = 0;
  }

  update(dt, player, { snap }) {
    this.clock += dt;
    const { along } = nearestOnRoad(player.x, player.y);
    const isHere = along > RANGE[0] && along < RANGE[1] && !player.isSafe && !player.isDown;
    const nearest = Math.min(...this.wolves.map(wolf => distance(wolf, player)));
    const isRunning = player.speed > RUNNING;
    this.ranFor = isRunning && isHere && nearest < FOLLOWS_WITHIN ? this.ranFor + dt : 0;
    this.walkedFor = isRunning ? 0 : this.walkedFor + dt;
    if (!this.isChasing && this.ranFor > RUNS_FOR) {
      this.isChasing = true;
      this.sound.at('growl', this.wolves[0]);
    }
    if (this.isChasing && (this.walkedFor > CALMS_AFTER || !isHere)) this.isChasing = false;
    const follows = isHere && nearest < FOLLOWS_WITHIN + 20;
    this.followed =
      follows && !this.isChasing && player.speed > 0.6 && player.speed < RUNNING
        ? this.followed + dt
        : this.followed * (follows ? 1 : 0);
    const within = Math.min(210, this.quality.beasts.simulateWithin);
    for (const wolf of this.wolves) {
      const isShown = distance(wolf, player) < within || distance(SPOTS.pack, player) < within;
      wolf.body.mesh.visible = isShown;
      const goal = this.#goalOf(wolf, player, { follows, along });
      if (!isShown || snap) Object.assign(wolf, { x: goal.x, y: goal.y, heading: goal.heading, speed: 0 });
      if (isShown) this.#live(wolf, goal, player, dt);
    }
  }

  #goalOf({ index }, player, { follows, along }) {
    if (this.isChasing) {
      const spread = index * 2.1;
      return {
        x: player.x + Math.cos(spread) * 1.3,
        y: player.y + Math.sin(spread) * 1.3,
        heading: 0,
        speed: CHASE_SPEED,
        bites: true,
      };
    }
    if (!follows) {
      const angle = index * 2.2;
      const at = { x: SPOTS.pack.x + Math.cos(angle) * 3.4, y: SPOTS.pack.y + Math.sin(angle) * 3.4 };
      return {
        ...at,
        heading: index ? hash(index, 872) * TAU : headingTo(at, pointOnRoad(STOP_AT.watched - 60)),
        speed: 1.6,
        pose: index === 0 ? 'stand' : 'lie',
      };
    }
    // 走在玩家右前方的草裡，一隻在前、兩隻在後
    const ahead = clamp(along + [9, -4, -13][index], RANGE[0], RANGE[1]);
    const at = pointOnRoad(ahead, KEEPS_AWAY + [0, 5, 2][index]);
    return { x: at.x, y: at.y, heading: Math.atan2(at.ty, at.tx), speed: 4.8, pose: 'look' };
  }

  #live(wolf, goal, player, dt) {
    const left = distance(wolf, goal);
    const near = distance(wolf, player);
    const isWalking = left > (goal.bites ? 1.1 : 0.9);
    const wanted = isWalking ? headingTo(wolf, goal) : near < 40 ? headingTo(wolf, player) : goal.heading;
    const maxTurn = (goal.bites ? 5 : 3) * dt;
    wolf.heading = wrapAngle(wolf.heading + clamp(wrapAngle(wanted - wolf.heading), -maxTurn, maxTurn));
    const speed = isWalking ? Math.min(goal.speed, goal.bites ? goal.speed : 0.6 + left * 0.55) : 0;
    wolf.speed += (speed - wolf.speed) * easeFactor(dt, 3.5);
    wolf.x += Math.cos(wolf.heading) * wolf.speed * dt;
    wolf.y += Math.sin(wolf.heading) * wolf.speed * dt;
    wolf.biteIn -= dt;
    const isBiting = goal.bites && near < BITE.reach;
    if (isBiting && wolf.biteIn < 0) {
      wolf.biteIn = BITE.every;
      this.hurtPlayer(BITE.damage, wolf, '灰狼');
    }
    const pose = isBiting ? 'bite' : wolf.speed > 3 ? 'run' : isWalking ? 'stand' : (goal.pose ?? 'look');
    standOnGround(wolf.body.mesh, wolf, { tilt: pose === 'lie' ? 0.9 : 0.6 });
    wolf.body.update(dt, wolf.speed, pose, near < 40 ? groundUnder(wolf.body.mesh) : null);
    wolf.body.mesh.castShadow = near < (this.quality.shadows?.radius ?? 0);
  }
}
