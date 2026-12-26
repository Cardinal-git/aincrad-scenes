// 玩家旁邊有誰、誰能打字說話，以及說話、等回答的時候讓那個人留在原地。
// 借用居民原本的「差事」（errand，見 people/townsfolk.js）：掛著差事的人不看作息，拿掉就照行程走回去。
import { distance, easeFactor, wrapAngle } from '../lib/math.js';
import { POSES } from '../people/poses.js';
import { TALKS_WITHIN, staysPut } from '../people/townsfolk.js';

const STAYS = 600; // 等玩家回來聽，最多留這麼多秒
const SWITCHES_AT = 0.4; // 兩個人差不多近的時候不要換來換去
const TURNS = 3.2;

// 一手抵著下巴，另一手托著手肘。這個動作只有等伺服器回答時用得到
POSES.think = t => ({
  sway: 1,
  ArmUpperR: [-0.12, -1.72, 0],
  ArmLowerR: [-2.4 + 0.02 * Math.sin(t * 2.2), 0, 0],
  ArmUpperL: [-0.45, -2.2, 0],
  ArmLowerL: [-1.2, 0, 0],
  head: [0.08, 0.1 * Math.sin(t * 0.7), 0.04],
});

export class Company {
  constructor({ townsfolk, player }) {
    Object.assign(this, { townsfolk, player });
    this.near = null;
    this.waits = new Map(); // 留著的人 → 還留多久、原本在做什麼
  }

  of(id) {
    return this.townsfolk.people.find(({ info }) => info.id === id) ?? null;
  }

  // 睡著的、正在駕車或跟著東西走的：說話的內容會和畫面對不上，讓他們說原本的台詞
  #canChat(person) {
    if (person.isHome || person.isOff) return false;
    if (this.waits.has(person)) return true;
    return person.pose !== 'sleep' && person.pose !== 'drive' && !(person.errand?.speed > 0.2);
  }

  // 現在站在誰旁邊；present：外殼接手的人
  look(present) {
    const { player } = this;
    const reach = person => (person.info.reach ?? TALKS_WITHIN) + (person === this.near ? SWITCHES_AT / 2 : 0);
    const isRiding = Boolean(player.seat?.moves);
    const here = isRiding || player.isDown ? [] : this.townsfolk.people.filter(person => present.has(person.info.id) && this.#canChat(person) && distance(person, player) < reach(person));
    const score = person => distance(person, player) - (person === this.near ? SWITCHES_AT : 0);
    this.near = here.sort((a, b) => score(a) - score(b))[0] ?? null;
    return this.near;
  }

  // talking：正在跟誰說話；quiet：在想、有回答還沒聽的人（代號）；acts：代號 → 等回答時的動作
  hold(dt, { talking, quiet, acts }) {
    const wanted = new Set([talking, ...[...quiet].map(id => this.of(id))].filter(Boolean));
    for (const [person, stay] of this.waits) {
      stay.left = person === talking ? STAYS : stay.left - dt;
      if (wanted.has(person) && stay.left > 0) continue;
      if (person.errand === stay.errand) person.errand = null;
      if (!wanted.has(person)) this.waits.delete(person); // 時間到但還沒聽的，留著記錄，不再攔他
    }
    for (const person of wanted) {
      if (!this.waits.has(person)) {
        if (person.isHome) continue;
        this.waits.set(person, this.#stop(person));
      }
      const stay = this.waits.get(person);
      if (stay.left <= 0) continue;
      person.errand = stay.errand;
      const { errand, pose } = stay;
      const listens = person === talking && (!staysPut(pose) || pose === 'hop'); // 跳格子的停下來聽，說完再跳
      const isThinking = acts.get(person.info.id) === 'think';
      errand.pose = !listens ? pose : isThinking ? 'think' : 'stand';
      const facing = listens ? Math.atan2(this.player.y - person.y, this.player.x - person.x) : stay.heading;
      errand.at.heading = wrapAngle(errand.at.heading + wrapAngle(facing - errand.at.heading) * easeFactor(dt, TURNS));
    }
  }

  // 停在現在的位置，手上的事照舊；還在路上的人就站著
  #stop(person) {
    const { x, y, heading, goal, seatedOn, isSettled, sitsOnGround } = person;
    const isThere = isSettled || Boolean(seatedOn);
    const pose = isThere ? person.pose : 'stand';
    const at = { ...(isThere ? goal : { height: goal?.height }), x, y, heading };
    return { left: STAYS, heading, pose, errand: { at, pose, seat: seatedOn, onGround: isThere && sitsOnGround && !seatedOn && !at.sits } };
  }
}
