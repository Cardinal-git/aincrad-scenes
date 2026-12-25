// 三隻地精，躲在矮牆後面。有人在石桌上放東西、退開，牠們就出來拿，走的時候桌上會少一樣、多一樣。
// 拿了不放的人，牠們一直跟在後面，隔十步，停下來就躲。不打人。
import { groundUnder } from '../../beasts/footing.js';
import { clamp, distance, easeFactor, hash, wrapAngle } from '../../lib/math.js';
import { Person } from '../../people/person.js';
import { groundHeight } from '../../terrain/land.js';
import { HIDEOUTS, TABLE } from './plan.js';

const SHY = 11; // 人在石桌這麼近的時候，牠們不出來
const PEEKS_WITHIN = 34;
const TRADES_WITHIN = 70; // 放了石頭就走遠的人，等他回來再換
const FOLLOWS_AT = 9;
const FOLLOWS_WITHIN = 170; // 離石桌太遠就不跟了
const SPEED = { sneak: 1.5, scurry: 4.2 };
const headingTo = (from, to) => Math.atan2(to.y - from.y, to.x - from.x);

export class Goblins {
  constructor({ scene, quality, sound }) {
    Object.assign(this, { quality, sound });
    const count = quality.name === 'phone' ? 2 : 3;
    this.all = Array.from({ length: count }, (_, index) => {
      const body = new Person('goblin', {
        detail: quality.people.detail,
        name: 'goblin',
        size: 0.94 + 0.09 * index,
        seed: 0.15 + index * 0.31,
      });
      body.mesh.visible = false;
      scene.add(body.mesh);
      const home = HIDEOUTS[index];
      return { index, body, home, x: home.x, y: home.y, heading: hash(index, 996) * 6, speed: 0 };
    });
    this.clock = 0;
    this.gift = false; // 桌上放了一樣給牠們的
    this.owed = false; // 有人拿了沒放
    this.chatterIn = 2;
    this.onTrade = null;
  }

  update(dt, player, { snap }) {
    this.clock += dt;
    const away = distance(player, TABLE);
    const isStill = player.speed < 0.5;
    for (const one of this.all) {
      const goal = this.#goalOf(one, player, { away, isStill });
      const isShown = distance(one, player) < Math.min(95, this.quality.beasts.simulateWithin);
      one.body.mesh.visible = isShown;
      if (snap || !isShown) Object.assign(one, { x: goal.x, y: goal.y, speed: 0 });
      if (isShown) this.#live(one, goal, player, dt);
    }
    // 牠們一直在講話，人一走近就停
    this.chatterIn -= dt;
    if (this.chatterIn < 0 && away < 60 && away > SHY && !player.isDown) {
      this.chatterIn = 3 + 5 * Math.random();
      this.sound.at('chitter', this.all[Math.floor(Math.random() * this.all.length)]);
    }
  }

  #goalOf(one, player, { away, isStill }) {
    const { index, home } = one;
    if (this.gift && away > SHY && away < TRADES_WITHIN) {
      // 帶頭的去拿，其他兩隻從矮牆上看
      if (index === 0) {
        const at = { x: TABLE.x + Math.cos(headingTo(TABLE, home)) * 1.55, y: TABLE.y + Math.sin(headingTo(TABLE, home)) * 1.55 };
        if (distance(one, at) < 0.3) {
          this.gift = false;
          this.sound.at('chitter', one);
          this.onTrade?.();
        }
        return { ...at, heading: headingTo(at, TABLE), speed: SPEED.scurry, pose: 'stand' };
      }
      return { ...home, heading: headingTo(home, TABLE), speed: SPEED.sneak, pose: 'stand' };
    }
    if (this.owed && away < FOLLOWS_WITHIN && away > 14 && index < 2) {
      // 跟在後面。回頭看，牠們就蹲下來，以為看不到
      const back = player.heading + Math.PI + (index ? 0.5 : -0.35);
      const at = { x: player.x + Math.cos(back) * (FOLLOWS_AT + index * 2), y: player.y + Math.sin(back) * (FOLLOWS_AT + index * 2) };
      return { ...at, heading: headingTo(one, player), speed: Math.min(6.4, player.speed + 1.4), pose: isStill ? 'crouch' : 'stand' };
    }
    const peeks = away < PEEKS_WITHIN && Math.sin(this.clock * 0.7 + index * 2.1) > 0.15;
    return { ...home, heading: headingTo(home, player), speed: SPEED.scurry, pose: peeks && away > SHY * 0.6 ? 'stand' : 'crouch' };
  }

  #live(one, goal, player, dt) {
    const left = distance(one, goal);
    const isWalking = left > 0.28;
    const wanted = isWalking ? headingTo(one, goal) : goal.heading;
    one.heading = wrapAngle(one.heading + wrapAngle(wanted - one.heading) * easeFactor(dt, 7));
    one.speed += ((isWalking ? Math.min(goal.speed, 0.6 + left * 2) : 0) - one.speed) * easeFactor(dt, 6);
    one.x += Math.cos(one.heading) * Math.min(left, one.speed * dt);
    one.y += Math.sin(one.heading) * Math.min(left, one.speed * dt);
    const { mesh } = one.body;
    mesh.position.set(one.x, groundHeight(one.x, one.y), -one.y);
    mesh.rotation.y = one.heading + Math.PI / 2;
    one.body.glance = { yaw: isWalking ? 0 : clamp(wrapAngle(headingTo(one, player) - one.heading), -1, 1), tilt: 0 };
    one.body.update(dt, one.speed, isWalking ? 'stand' : goal.pose, { groundUnder: groundUnder(mesh) });
    mesh.castShadow = distance(one, player) < this.quality.people.shadowWithin;
  }
}
