// 西林裡可以順手做的小事：往水桶裡放吃的、澆水、借圍裙的一角、撿舊藤、坐到天黑。
import { distance } from '../../lib/math.js';
import { offsetFrom } from '../../lib/offset.js';
import { Deeds } from '../../play/deeds.js';
import { SPOTS, STOP_AT } from '../../terrain/land.js';
import { BUCKET, SEEDBED } from './plan.js';
import { STROLL } from './residents.js';

const SIT_AT = offsetFrom(SPOTS.old, 5.4, -4.2);
const NIGHT = [20.6, 5.2];
const WATCH_SECONDS = 6;

export class WestWoodDeeds extends Deeds {
  constructor({ fauna, ...shared }) {
    super(shared);
    this.fauna = fauna;
    this.watched = 0;
    this.pause = 0;
    this.leg = 0;
    fauna.tilda = this.townsfolk.people.find(({ info }) => info.id === 'tilda');
    fauna.hasApron = this.done.has('apron');
  }

  // 走到一頭，停一下，再走回去
  #stroll(dt) {
    const { tilda } = this.fauna;
    if (tilda.goal !== STROLL.at) return;
    this.pause = distance(tilda, STROLL.at) < 0.6 ? this.pause + dt : 0;
    if (this.pause < 6) return;
    this.leg = 1 - this.leg;
    Object.assign(STROLL.at, STROLL.ends[this.leg]);
  }

  onFrame(dt, player, { hour }) {
    this.#stroll(dt);
    const isNight = hour > NIGHT[0] || hour < NIGHT[1];
    const isWatching = isNight && player.speed < 0.6 && distance(player, SPOTS.old) < 15;
    this.watched = isWatching ? this.watched + dt : 0;
    if (this.watched > WATCH_SECONDS && !this.done.has('ring')) {
      this.done.add('ring');
      this.say('', '牠們一株一株走回來，圍成一圈，把根收好。最大的那一株沒有動。一直都沒有動。', 7);
    }
  }

  findOffer(player, { hour }) {
    const near = (spot, reach) => distance(player, spot) < reach;
    if (near(BUCKET, 1.9) && !this.done.has('bucket') && this.townsfolk.people[0].met > 0) {
      return { text: '在水桶裡放一塊麵包', act: () => {
        this.done.add('bucket');
        this.sound.at('creak', BUCKET);
        this.townsfolk.silence = 0;
        this.talk('bucket');
      } };
    }
    if (near(SEEDBED, 3.4) && !this.done.has('seedbed') && hour > 5 && hour < 19) {
      return { text: '幫忙澆水', act: () => this.doFor('stir', 4.4, () => {
        this.done.add('seedbed');
        this.sound.at('peep', SEEDBED);
        this.say('', '一排小小的蓋子掀開，又一起闔上。', 4.5);
      }) };
    }
    const { nearest } = this.townsfolk;
    if (nearest?.info.id === 'tilda' && !nearest.isOff && nearest.met > 1 && !this.done.has('apron')) {
      return { text: '借圍裙的一角', act: () => {
        this.done.add('apron');
        this.fauna.hasApron = true;
        this.talk('apron');
      } };
    }
    if (near(SPOTS.old, 9) && !this.done.has('vine')) {
      return { text: '撿一截掉下來的舊藤', act: () => this.doFor('tend', 2.6, () => {
        this.done.add('vine');
        this.say('', '很輕，已經乾了。斷口是平的，是牠自己放掉的。', 5);
      }) };
    }
    if (near(SPOTS.old, 13) && player.along > STOP_AT.nursery) {
      return { text: '坐下來', act: () => this.doFor('sit', 600, () => {}, {
        ...SIT_AT, heading: Math.atan2(SPOTS.old.y - SIT_AT.y, SPOTS.old.x - SIT_AT.x), onGround: true, // 直接坐在苔上
      }) };
    }
    return null;
  }
}
