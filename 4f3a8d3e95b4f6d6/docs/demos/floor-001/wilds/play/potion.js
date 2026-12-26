// 喝藥水：1.5 秒的動作，走路減半、不能攻擊；挨打或閃避就斷，瓶子還在。喝完才扣，扣到了才回血。
// 瓶子有兩種：世界記著的（外殼說 left），喝完問它扣到沒有；沒登入、沒有外殼的，自己的兩瓶，只在這一頁裡。
import { FULL_LIFE } from '../fight/moves.js';
import { POTION } from './life-table.js';

const UNCORKS = 0.45; // 前幾秒在拔塞子

export class Potion {
  // canAct()：現在能不能動手；ask(n)：跟世界說第 n 次喝完了，之後它會叫 answer；onDone(喝到了沒)
  constructor({ player, fight, sound, canAct, onDone = () => {}, own = POTION.own }) {
    Object.assign(this, { player, fight, sound, canAct, onDone, own });
    this.world = null; // { left, heals, ask }：世界記著的。null 就用自己的
    this.time = null; // 喝到第幾秒；沒在喝是 null
    this.rest = 0;
    this.asked = 0;
    this.waits = null; // 還沒聽到回答的那一次
    this.owed = null; // 那時候世界說有幾瓶。換了一頁就聽不到回答，看瓶子有沒有真的少一瓶
  }

  get left() {
    if (!this.world) return this.own;
    return this.owed === null ? this.world.left : Math.min(this.world.left, this.owed - 1); // 喝完先收起來，世界晚一點才說
  }

  get isDrinking() {
    return this.time !== null;
  }

  // 身體擺什麼姿勢（people/poses.js）；沒在喝是 null
  get pose() {
    if (!this.isDrinking) return null;
    return `${this.player.seat ? 'sit' : ''}${this.time < UNCORKS ? 'uncork' : 'drink'}`;
  }

  // 還要幾秒才能再喝，給鈕畫圈用。waits：在等世界回答，還不能喝
  get state() {
    return { left: this.isDrinking ? 0 : this.rest, of: POTION.rest, lit: this.isDrinking, off: !this.left && !this.isDrinking, waits: this.owed !== null };
  }

  // 真的開始喝才回傳 true
  drink() {
    const { player, fight } = this;
    if (this.isDrinking || this.rest > 0 || this.owed !== null || !this.left || player.life >= 100) return false;
    if (!this.canAct() || fight.move || fight.slide || fight.hurtFor > 0) return false;
    this.time = 0;
    player.isDrinking = true;
    fight.sheathe();
    this.sound.at('cork', player);
    return true;
  }

  stop() {
    this.time = null;
    this.player.isDrinking = false;
  }

  update(dt) {
    this.rest = Math.max(0, this.rest - dt);
    this.#settle();
    if (!this.isDrinking) return;
    const { player, fight } = this;
    if (player.isDown || fight.slide || fight.wantsDodge || player.secondsSinceHurt < this.time || !this.canAct()) return void this.stop();
    const before = this.time;
    this.time += dt;
    if (before < UNCORKS && this.time >= UNCORKS) this.sound.at('gulp', player);
    if (this.time < POTION.drinks) return;
    this.stop();
    this.rest = POTION.rest;
    if (!this.world) {
      this.own--;
      this.#heal(POTION.heals);
    } else {
      this.owed = this.world.left;
      this.waits = ++this.asked;
      this.world.ask(this.waits);
    }
  }

  // 世界回答了：多晚都算，沒扣到就不回血，也不用等二十秒
  answer(n, isGone) {
    if (n !== this.waits) return;
    this.waits = this.owed = null;
    if (isGone) this.#heal(this.world?.heals ?? POTION.heals);
    else {
      this.rest = 0;
      this.onDone(false);
    }
  }

  // 上一頁喝完、沒聽到回答的那一瓶：真的少了就補回那瓶的血。不再送一次。等完冷卻還沒少，就當沒喝到
  #settle() {
    if (this.owed === null || this.waits !== null || !this.world) return;
    const isGone = this.world.left < this.owed;
    if (!isGone && this.rest > 0) return;
    this.owed = null;
    if (isGone) this.#heal(this.world.heals);
  }

  #heal(shown) {
    const left = (shown / FULL_LIFE) * 100;
    this.player.heals.push({ left, rate: left / POTION.over });
    this.onDone(true);
  }

  // 到火堆、進村子
  refill() {
    this.own = Math.max(this.own, POTION.own);
  }
}
