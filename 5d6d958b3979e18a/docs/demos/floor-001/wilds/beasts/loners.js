// 落單的：在自己那一小塊地方走走停停，看到人就抬頭。會過來的先出聲，再追；人回到路上、跑遠了就算了。狼、狗頭人、會走路的草共用。
// 站哪裡、會不會過來由 roam.js 決定；追上以後怎麼打由各自的 hunt() 決定（fighting-wolf.js、brawler.js）。
import { distance, easeFactor } from '../lib/math.js';
import { isLeftAlone } from '../play/life-table.js';
import { strayPlace } from './strays.js';

const LOOKS_WITHIN = 26;
const LEASH = 45; // 離自己的地方這麼遠就回頭
const LOSES = 32;
const RESTS = 15; // 算了以後，這麼多秒不再追
const headingTo = (from, to) => Math.atan2(to.y - from.y, to.x - from.x);

export class Loners {
  // make(第幾隻)：做一隻，要有 body.mesh；about：{ comes 多近會過來, warns 出聲幾秒才動身, warnPose, warnSound, runs 追多快, strolls, idles }
  // show(這一隻, 這一格怎麼動, dt, 離玩家多遠)：擺到畫面上
  constructor({ scene, quality, sound, hurtPlayer, canStandAt }, count, { make, show, hits, ...about }) {
    Object.assign(this, { quality, sound, hurtPlayer, canStandAt, about, show, hits });
    this.sinceBite = Infinity; // 輪流打
    this.wolves = Array.from({ length: count }, (_, index) => {
      const one = Object.assign(make(index), { roams: true, isOut: false, home: null, growls: 0, tired: 0 });
      one.body.mesh.visible = false;
      scene.add(one.body.mesh);
      return one;
    });
  }

  // 劍打得到的
  get targets() {
    return this.wolves.filter(one => one.isOut && !one.isGone && one.awake && !one.isResting);
  }

  get isChasing() {
    return this.targets.some(one => one.isAngry);
  }

  // mood(這一隻, 離多遠)：現在有別的事，回傳 { pose, speed, heading, isResting }；沒有就是 null（草聞到煙、天黑）
  update(dt, player, clock, mood = null) {
    this.sinceBite += dt;
    for (const one of this.wolves) {
      if (!one.isOut || one.isGone) {
        one.body.mesh.visible = false;
        continue;
      }
      if (one.rises > 0) one.rises -= dt;
      if (!one.awake) Object.assign(one, { awake: true, x: one.home.x, y: one.home.y, speed: 0, growls: 0, tired: 0 });
      this.#live(one, player, dt, clock, mood);
    }
  }

  #live(one, player, dt, clock, moodOf) {
    const { about } = this;
    const near = distance(one, player);
    const mood = one.isStruck && one.isAngry ? null : (moodOf?.(one, near) ?? null);
    one.isResting = Boolean(mood?.isResting);
    this.#feel(one, player, near, dt, Boolean(mood));
    const back = one.isResting ? null : one.backOff(player, this.canStandAt); // 人剛倒下、剛坐起來
    let intent;
    if (back) {
      one.growls = 0;
      intent = { ...back, pose: back.pose && about.idles.look };
    } else if (mood) intent = { heading: mood.heading ?? one.heading, speed: mood.speed ?? 0, pose: mood.pose };
    else if (one.growls > 0) intent = { heading: headingTo(one, player), speed: 0, pose: about.warnPose };
    else if (one.isAngry) intent = one.hunt(dt, player, { pack: this, runs: about.runs, hurtPlayer: this.hurtPlayer, sound: this.sound, hits: attack => this.hits?.(one, attack) });
    else intent = this.#stroll(one, player, near, clock);
    one.follow(dt, intent, { turns: one.isAngry ? 5 : 2.6, ease: easeFactor(dt, 3.5) });
    const { mesh } = one.body;
    mesh.visible = near < this.quality.beasts.simulateWithin;
    if (mesh.visible) this.show(one, intent, dt, near);
  }

  #feel(one, player, near, dt, isBusy) {
    const { about } = this;
    one.growls = Math.max(0, one.growls - dt);
    one.tired = Math.max(0, one.tired - dt);
    one.anger = player.isSafe || isLeftAlone(player) ? 0 : Math.max(0, one.anger - dt);
    if (!one.isStruck) {
      const may = one.isBold && !isBusy && one.mayCome(player) && !(one.rises > 0);
      if (!one.isAngry && may && near < about.comes && !one.tired && distance(one, one.home) < LEASH / 2) {
        one.growls = about.warns;
        one.anger = one.angryFor;
        this.sound.at(about.warnSound, one);
      } else if (one.isAngry && (!may || near > LOSES || distance(one, one.home) > LEASH)) Object.assign(one, { anger: 0, tired: RESTS });
      else if (one.isAngry) one.anger = one.angryFor; // 還追得到
    }
    if (one.isAngry) return;
    one.isStruck = false;
    one.growls = 0;
    if (one.isHunting) one.calmDown();
  }

  #stroll(one, player, near, clock) {
    const { idles, strolls = 1.3 } = this.about;
    if (one.rises > 0) return { heading: one.heading, speed: 0, pose: idles.lie };
    const goal = strayPlace(one.home, clock, this.canStandAt);
    const left = distance(one, goal);
    if (near < LOOKS_WITHIN && left < 12) return { heading: headingTo(one, player), speed: 0, pose: idles.look };
    if (left > 0.8) return { heading: headingTo(one, goal), speed: Math.min(left > 8 ? strolls * 2.3 : strolls, 0.4 + left), pose: null };
    return { heading: goal.heading, speed: 0, pose: idles[goal.pose] ?? idles.look };
  }
}
