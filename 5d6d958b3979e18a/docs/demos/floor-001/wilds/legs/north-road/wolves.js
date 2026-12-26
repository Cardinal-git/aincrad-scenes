// 北草原的三隻狼。牠們在路的東邊跟著人走，隔一段距離，走多快跟多快。
// 有人跑起來，牠們就追；停下來用走的，牠們也停下來。被砍了就不管走還是跑，一直追到氣消。
import { createFurMaterial } from '../../beasts/fur.js';
import { groundUnder, standOnGround } from '../../beasts/footing.js';
import { FightingWolf, hasOneFallen } from '../../beasts/fighting-wolf.js';
import { WolfBody } from '../../beasts/wolf-body.js';
import { isLeftAlone } from '../../play/life-table.js';
import { TAU, clamp, distance, easeFactor, hash } from '../../lib/math.js';
import { SPOTS, STOP_AT, nearestOnRoad, pointOnRoad } from '../../terrain/land.js';

const SIZES = [1.4, 1.12, 1.18];
const RANGE = [STOP_AT.hill + 120, STOP_AT.medai - 130]; // 牠們只在這一段路旁邊
const FOLLOWS_WITHIN = 46;
const KEEPS_AWAY = 17;
const RUNNING = 4.6;
const RUNS_FOR = 2.2; // 連著跑這麼久，牠們才起身追
const CHASE_SPEED = 7.2; // 跑不贏
const CALMS_AFTER = 1.6; // 停下來用走的，這麼久以後牠們就算了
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
      return Object.assign(new FightingWolf(index), { body, reaction: 'north', x: SPOTS.pack.x + index * 3, y: SPOTS.pack.y - index * 2 });
    });
    this.ranFor = 0;
    this.walkedFor = 0;
    this.isChasing = false;
    this.followed = 0; // 並排走了幾秒
    this.clock = 0;
    this.sinceBite = Infinity; // 輪流撲，見 fighting-wolf.js
  }

  // 劍打得到的
  get targets() {
    return this.wolves.filter(wolf => !wolf.isGone && wolf.body.mesh.visible);
  }

  update(dt, player, { snap }) {
    this.clock += dt;
    this.sinceBite += dt;
    const { along } = nearestOnRoad(player.x, player.y);
    const isHere = along > RANGE[0] && along < RANGE[1] && !player.isSafe && !isLeftAlone(player);
    const nearest = Math.min(Infinity, ...this.wolves.filter(wolf => !wolf.isGone).map(wolf => distance(wolf, player)));
    const isRunning = player.speed > RUNNING;
    this.ranFor = isRunning && isHere && nearest < FOLLOWS_WITHIN ? this.ranFor + dt : 0;
    this.walkedFor = isRunning ? 0 : this.walkedFor + dt;
    for (const wolf of this.wolves) wolf.anger = isHere ? Math.max(0, wolf.anger - dt) : 0;
    if (hasOneFallen(this.wolves) && isHere) for (const wolf of this.wolves) if (!wolf.isGone) wolf.anger = wolf.angryFor;
    const struck = this.wolves.find(wolf => wolf.isAngry && !wolf.isGone);
    if (struck) for (const wolf of this.wolves) if (!wolf.isGone) wolf.anger = Math.max(wolf.anger, struck.anger); // 砍一隻，三隻都記得
    if (!this.isChasing && (struck || this.ranFor > RUNS_FOR)) {
      this.isChasing = true;
      this.sound.at('growl', struck ?? this.wolves[0]);
    }
    if (this.isChasing && !struck && (this.walkedFor > CALMS_AFTER || !isHere)) {
      this.isChasing = false;
      for (const wolf of this.wolves) wolf.calmDown();
    }
    const follows = isHere && nearest < FOLLOWS_WITHIN + 20;
    this.followed =
      follows && !this.isChasing && player.speed > 0.6 && player.speed < RUNNING
        ? this.followed + dt
        : this.followed * (follows ? 1 : 0);
    const within = Math.min(210, this.quality.beasts.simulateWithin);
    for (const wolf of this.wolves) {
      if (wolf.stayAway(dt, player)) {
        wolf.body.mesh.visible = false;
        continue;
      }
      const isShown = distance(wolf, player) < within || distance(SPOTS.pack, player) < within;
      wolf.body.mesh.visible = wolf.awake = isShown;
      const goal = this.#goalOf(wolf, player, { follows, along });
      if (!isShown || snap) Object.assign(wolf, { x: goal.x, y: goal.y, heading: goal.heading, speed: 0 });
      if (isShown) this.#live(wolf, goal, player, dt);
    }
  }

  #goalOf({ index }, player, { follows, along }) {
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
    const near = distance(wolf, player);
    const intent = wolf.backOff(player) ?? (this.isChasing ? wolf.hunt(dt, player, { pack: this, runs: CHASE_SPEED, hurtPlayer: this.hurtPlayer }) : this.#stroll(wolf, goal, player, near));
    wolf.follow(dt, intent, { turns: this.isChasing ? 5 : 3, ease: easeFactor(dt, 3.5) });
    const pose = intent.pose ?? (wolf.speed > 3 ? 'run' : 'stand');
    standOnGround(wolf.body.mesh, wolf, { tilt: pose === 'lie' ? 0.9 : 0.6 });
    wolf.body.update(dt, Math.abs(wolf.speed), pose, near < 40 ? groundUnder(wolf.body.mesh) : null);
    wolf.body.mesh.castShadow = near < (this.quality.shadows?.radius ?? 0);
  }

  // 沒在追：跟著走，或待在自己的地方
  #stroll(wolf, goal, player, near) {
    const left = distance(wolf, goal);
    if (left > 0.9) return { heading: headingTo(wolf, goal), speed: Math.min(goal.speed, 0.6 + left * 0.55), pose: null };
    return { heading: near < 40 ? headingTo(wolf, player) : goal.heading, speed: 0, pose: goal.pose ?? 'look' };
  }
}
