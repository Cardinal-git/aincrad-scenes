// 吃草的野豬群：站著看牠們、打倒一頭以後，旁白各說什麼
import { distance } from '../../lib/math.js';

const HERD_WITHIN = 24;
const WATCH_SECONDS = 2.5;

export class HerdWords {
  // say(名字, 話, 幾秒, 還對不對)；done：做過的事；isFighting()：正在打
  constructor({ fauna, done, say, isFighting }) {
    Object.assign(this, { fauna, done, say, isFighting, watching: 0, toldEmptied: 0 });
  }

  update(dt, player) {
    if (this.fauna.herds.isShy) this.#tellEmptied();
    else this.#watch(dt, player);
  }

  // 站著看一會兒，才算看見牠們在做什麼。落單的（有 home）不算
  #watch(dt, player) {
    if (this.done.has('herd')) return;
    const { herds } = this.fauna;
    const isWatching = !this.isFighting() && player.speed < 1 && herds.boars.some(boar => boar.awake && !boar.home && distance(boar, player) < HERD_WITHIN);
    this.watching = isWatching ? this.watching + dt : 0;
    if (this.watching < WATCH_SECONDS) return;
    this.done.add('herd');
    this.say('', '一頭先抬起頭看你，然後繼續做自己的事。', 4, () => !herds.isShy);
  }

  // 打倒一頭，其他的跑開、停下來以後說一次。在泥塘、菜田那邊打的不說：那裡不是草地
  #tellEmptied() {
    const { herds, groups } = this.fauna;
    const count = herds.onlookers;
    this.watching = 0;
    if (!count || this.toldEmptied === herds.scatterings || groups.boars?.doing !== 'graze') return;
    this.toldEmptied = herds.scatterings;
    this.say('', count > 1 ? '草地空了一塊。牠們停在遠處，都看著你。' : '草地空了一塊。牠停在遠處，看著你。', 5, () => herds.onlookers === count);
  }
}
