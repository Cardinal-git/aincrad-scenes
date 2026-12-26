// 落單的狼：在自己那一小塊地方走走停停，看到人就抬頭。會過來的那幾隻先低吼，再追；人回到路上、跑遠了就算了。
// 站哪裡、會不會過來由 roam.js 決定；追上以後怎麼撲和狼群一樣，見 fighting-wolf.js。
import { distance, easeFactor, hash } from '../lib/math.js';
import { FightingWolf } from './fighting-wolf.js';
import { groundUnder, standOnGround } from './footing.js';
import { createFurMaterial } from './fur.js';
import { strayPlace } from './strays.js';
import { WolfBody } from './wolf-body.js';

const LOOKS_WITHIN = 26;
const COMES_WITHIN = 19;
const GROWLS = 1.3; // 低吼這麼久才動身
const CHASE_SPEED = 5.6; // 人用跑的甩得掉
const LEASH = 45; // 離自己的地方這麼遠就回頭
const LOSES = 32;
const RESTS = 15; // 算了以後，這麼多秒不再追
const POSES = { graze: 'stand', root: 'sniff', look: 'look', lie: 'lie' };
// 北大路的比較兇（F001_WILD_FOES.md 第 4 節）
const NORTH = { name: '北狼', life: 250, damage: 12 };
const headingTo = (from, to) => Math.atan2(to.y - from.y, to.x - from.x);

export class LoneWolves {
  constructor({ scene, quality, sound, hurtPlayer, canStandAt }, count, leg) {
    Object.assign(this, { quality, sound, hurtPlayer, canStandAt });
    const { material } = createFurMaterial();
    this.sinceBite = Infinity; // 輪流撲，見 fighting-wolf.js
    this.wolves = Array.from({ length: count }, (_, index) => {
      const body = new WolfBody({ simple: quality.name !== 'desktop', material, size: 1.1 + 0.12 * hash(index, 652), seed: hash(index, 653) });
      body.mesh.visible = false;
      scene.add(body.mesh);
      const wolf = Object.assign(new FightingWolf(index), { body, roams: true, isOut: false, home: null, growls: 0 });
      if (leg === 'north-road') Object.assign(wolf, { reaction: 'north', name: NORTH.name, life: NORTH.life, fullLife: NORTH.life, ownLife: NORTH.life, damage: NORTH.damage });
      return wolf;
    });
  }

  // 劍打得到的
  get targets() {
    return this.wolves.filter(wolf => wolf.isOut && !wolf.isGone && wolf.awake);
  }

  get isChasing() {
    return this.targets.some(wolf => wolf.isAngry);
  }

  update(dt, player, clock) {
    this.sinceBite += dt;
    for (const wolf of this.wolves) {
      if (!wolf.isOut || wolf.isGone) {
        wolf.body.mesh.visible = false;
        continue;
      }
      if (wolf.rises > 0) wolf.rises -= dt;
      if (!wolf.awake) Object.assign(wolf, { awake: true, x: wolf.home.x, y: wolf.home.y, speed: 0, growls: 0, tired: 0 });
      this.#live(wolf, player, dt, clock);
    }
  }

  #live(wolf, player, dt, clock) {
    const near = distance(wolf, player);
    this.#feel(wolf, player, near, dt);
    let intent;
    if (wolf.growls > 0) intent = { heading: headingTo(wolf, player), speed: 0, pose: 'growl' };
    else if (wolf.isAngry) intent = wolf.hunt(dt, player, { pack: this, runs: CHASE_SPEED, hurtPlayer: this.hurtPlayer });
    else intent = this.#stroll(wolf, player, near, clock);
    wolf.follow(dt, intent, { turns: wolf.isAngry ? 5 : 2.6, ease: easeFactor(dt, 3.5) });
    const { mesh } = wolf.body;
    const pose = intent.pose ?? (wolf.speed > 3 ? 'run' : 'stand');
    mesh.visible = near < this.quality.beasts.simulateWithin;
    if (!mesh.visible) return;
    mesh.castShadow = near < (this.quality.shadows?.radius ?? 0);
    standOnGround(mesh, wolf, { tilt: pose === 'lie' ? 0.9 : 0.6 });
    wolf.body.update(dt, Math.abs(wolf.speed), pose, near < 30 ? groundUnder(mesh) : null);
  }

  #feel(wolf, player, near, dt) {
    wolf.growls = Math.max(0, wolf.growls - dt);
    wolf.tired = Math.max(0, (wolf.tired ?? 0) - dt);
    wolf.anger = player.isSafe || player.isDown ? 0 : Math.max(0, wolf.anger - dt);
    if (!wolf.isStruck) {
      const may = wolf.isBold && wolf.mayCome(player) && !(wolf.rises > 0);
      if (!wolf.isAngry && may && near < COMES_WITHIN && !wolf.tired && distance(wolf, wolf.home) < LEASH / 2) {
        wolf.growls = GROWLS;
        wolf.anger = wolf.angryFor;
        this.sound.at('growl', wolf);
      } else if (wolf.isAngry && (!may || near > LOSES || distance(wolf, wolf.home) > LEASH)) Object.assign(wolf, { anger: 0, tired: RESTS });
      else if (wolf.isAngry) wolf.anger = wolf.angryFor; // 還追得到
    }
    if (wolf.isAngry) return;
    wolf.isStruck = false;
    wolf.growls = 0;
    if (wolf.isHunting) wolf.calmDown();
  }

  #stroll(wolf, player, near, clock) {
    if (wolf.rises > 0) return { heading: wolf.heading, speed: 0, pose: 'lie' };
    const goal = strayPlace(wolf.home, clock, this.canStandAt);
    const left = distance(wolf, goal);
    if (near < LOOKS_WITHIN && left < 12) return { heading: headingTo(wolf, player), speed: 0, pose: 'look' };
    if (left > 0.8) return { heading: headingTo(wolf, goal), speed: Math.min(left > 8 ? 3 : 1.3, 0.4 + left), pose: null };
    return { heading: goal.heading, speed: 0, pose: POSES[goal.pose] ?? 'stand' };
  }
}
