// 兩隻偵察兵，各站一塊石頭，用手勢說話：一隻比完三下，另外一隻也比三下。
// 有人走近，近的那隻會轉過來比一次。照著比回去，牠們就坐下；用走的經過，牠們只是看著；用跑的就下來追。
import { isLeftAlone } from '../../play/life-table.js';
import { groundUnder } from '../../beasts/footing.js';
import { clamp, distance, easeFactor, wrapAngle } from '../../lib/math.js';
import { Person } from '../../people/person.js';
import { groundHeight } from '../../terrain/land.js';
import { LOOKOUTS } from './plan.js';

const SIGN_SECONDS = 5.4; // 跟 poses.js 的 signs 一輪一樣長
const TALK_EVERY = SIGN_SECONDS * 2 + 3;
const ASKS_WITHIN = 24;
const ASKS_FOR = 14;
const SEES_RUNNING = 30;
const RUSH = 5.2;
const GIVES_UP = 58;
const HIT = { damage: 12, every: 1.3, reach: 1.7 };
const headingTo = (from, to) => Math.atan2(to.y - from.y, to.x - from.x);

export class Scouts {
  constructor({ scene, quality, sound, hurtPlayer }) {
    Object.assign(this, { quality, sound, hurtPlayer });
    this.all = LOOKOUTS.map((rock, index) => {
      const body = new Person('kobold-guard', {
        detail: quality.people.detail,
        name: 'kobold',
        size: 1.02 + 0.05 * index,
        seed: 0.25 + index * 0.4,
      });
      body.mesh.visible = false;
      scene.add(body.mesh);
      return { index, rock, body, x: rock.x, y: rock.y, heading: 0, speed: 0, hitIn: 0, isUp: true, climb: 1 };
    });
    this.clock = 0;
    this.watched = 0; // 玩家站著看牠們講話，看了幾秒
    this.asking = null; // 正在問玩家的那一隻
    this.askedFor = 0;
    this.trusts = false; // 照著比過了：今天都坐著
    this.isChasing = false;
  }

  get isAsking() {
    return this.asking !== null;
  }

  // 玩家照著比了一次
  answer() {
    this.trusts = true;
    this.asking = null;
  }

  update(dt, player, { snap }) {
    if (!player.isDown) this.clock += dt;
    if (snap) Object.assign(this, { isChasing: false, asking: null });
    const near = this.all.reduce((best, one) => (distance(one, player) < distance(best, player) ? one : best));
    const away = distance(near, player);
    this.#decide(dt, player, near, away);
    for (const one of this.all) {
      const isShown = distance(one, player) < Math.max(110, this.quality.people.simulateWithin);
      one.body.mesh.visible = isShown;
      if (!isShown || snap) {
        Object.assign(one, { x: one.rock.x, y: one.rock.y, climb: 1, speed: 0 });
        if (!isShown) continue;
      }
      this.#live(one, player, dt);
    }
  }

  #decide(dt, player, near, away) {
    const isStill = player.speed < 0.7;
    if (this.isChasing) {
      if (distance(near.rock, player) > GIVES_UP || player.isSafe || isLeftAlone(player)) this.isChasing = false;
      return;
    }
    if (isStill && away < 70 && away > 6) this.watched += dt;
    if (this.trusts || player.isSafe || isLeftAlone(player)) return;
    if (away > 75) this.askedFor = 0; // 走遠了，下次再問
    if (player.speed > 4.6 && away < SEES_RUNNING) {
      this.isChasing = true;
      this.asking = null;
      this.sound.at('growl', near);
      return;
    }
    if (this.asking) {
      this.askedFor += dt;
      if (this.askedFor > ASKS_FOR || away > ASKS_WITHIN + 10) this.asking = null;
      return;
    }
    if (away < ASKS_WITHIN && this.askedFor === 0) {
      this.asking = near;
      this.askedFor = 0.01;
      this.sound.at('tap', near);
    }
  }

  // 平常輪流比：前半是近的，後半是遠的
  #isSigning({ index }) {
    const at = this.clock % TALK_EVERY;
    return index === 0 ? at < SIGN_SECONDS : at > SIGN_SECONDS + 1 && at < SIGN_SECONDS * 2 + 1;
  }

  #live(one, player, dt) {
    const chases = this.isChasing && one.index === 0;
    const goal = chases ? player : one.rock;
    const left = distance(one, goal);
    const isWalking = left > (chases ? HIT.reach * 0.75 : 0.12);
    const other = this.all[1 - one.index];
    const looksAt = chases || this.asking === one || distance(one, player) < 14 ? player : other;
    const wanted = isWalking ? headingTo(one, goal) : headingTo(one, looksAt);
    one.heading = wrapAngle(one.heading + wrapAngle(wanted - one.heading) * easeFactor(dt, 5));
    one.speed += ((isWalking ? (chases ? RUSH : Math.min(2.4, 0.4 + left)) : 0) - one.speed) * easeFactor(dt, 4);
    const step = Math.min(left, one.speed * dt);
    if (isWalking) {
      one.x += Math.cos(headingTo(one, goal)) * step;
      one.y += Math.sin(headingTo(one, goal)) * step;
    }
    one.hitIn -= dt;
    if (chases && left < HIT.reach && one.hitIn < 0) {
      one.hitIn = HIT.every;
      this.sound.at('hit', one);
      this.hurtPlayer(HIT.damage, one, '瞭望的狗頭人');
    }
    // 站在石頭上：離石頭中間多近，就站多高
    const onRock = clamp((2.6 - distance(one, one.rock)) / 1.3, 0, 1);
    one.climb += (onRock - one.climb) * easeFactor(dt, 7);
    const ground = groundHeight(one.x, one.y);
    const { mesh } = one.body;
    mesh.position.set(one.x, ground + (groundHeight(one.rock.x, one.rock.y) + one.rock.height - ground) * one.climb, -one.y);
    mesh.rotation.y = one.heading + Math.PI / 2;
    const isTop = one.climb > 0.96 && !isWalking;
    const signs = isTop && (this.asking === one || (!this.asking && !this.trusts && this.#isSigning(one)));
    const pose = signs ? 'signs' : isTop && this.trusts ? 'squat' : 'stand';
    one.body.hold(chases ? 'club' : null);
    one.body.update(dt, isWalking ? one.speed : 0, pose, {
      groundUnder: groundUnder(mesh, one.climb > 0.5 ? () => mesh.position.y : undefined),
    });
    mesh.castShadow = distance(one, player) < this.quality.people.shadowWithin;
  }
}
