// 北大路上可以順手做的小事：看完六塊牌子、扶車子、搭便車、算一個人頭、跟狼走一段。
import { distance } from '../../lib/math.js';
import { placeNow } from '../../people/townsfolk.js';
import { Deeds } from '../../play/deeds.js';
import { SPOTS, nearestOnRoad, pointOnRoad } from '../../terrain/land.js';
import { SIGNS } from './plan.js';
import { DRIVER } from './residents.js';
import { Wagon } from './wagon.js';

const READS_BELOW = 4.0; // 走得比這個慢才看得清楚
const WALKS_WITH_WOLVES = 9;
const TALK_EVERY = 26;
const WINDBREAK = pointOnRoad(1115, 8); // 夾著遠塔的石座，見 windbreak.js
const RIDE_TALK = [
  '左邊那條是河。它也不快，還是比誰都早到。',
  '這條路，跑的人走中間，我走邊邊。邊邊的草軟，驢子喜歡。',
  '你看那邊草叢。不要指。牠不喜歡人家指。',
  '到了叫你。沒到也叫你，如果有好看的。',
];

export class NorthRoadDeeds extends Deeds {
  constructor({ fauna, places, scene, ...shared }) {
    super(shared);
    this.fauna = fauna;
    this.wagon = new Wagon({ scene, quality: shared.quality, materials: places.materials });
    this.isRiding = false;
    this.readSigns = new Set();
    this.talkIn = 6;
    this.talked = 0;
    this.wasSlow = 0;
    this.besideFor = 0;
  }

  get pose() {
    if (this.isRiding) return 'sit';
    return this.busy?.pose ?? 'stand';
  }

  onFrame(dt, player, { hour, snap, hasJumped }) {
    this.wagon.update(dt, player, { hour, snap });
    this.#placeDriver(hour);
    if (hasJumped) this.#getOff(player, true); // 只是換時刻的話，跟著車到那個時刻的地方
    this.#ride(dt, player);
    this.#read(player);
    if (this.done.has('hat-back')) this.wagon.wearHat();
    // 讓到旁邊那條窄的，慢慢走一段
    const { along, distance: aside } = nearestOnRoad(player.x, player.y);
    const isBeside = along > 910 && along < 1190 && aside > 4.2 && aside < 6.8 && player.speed > 0.4 && player.speed < READS_BELOW;
    this.besideFor = isBeside ? this.besideFor + dt : 0;
    if (this.besideFor > 5 && !this.done.has('walkers-path')) {
      this.done.add('walkers-path');
      this.say('', '旁邊這一條只有一個腳掌寬，踩得比中間還深。走的人比較少，可是每天都來。', 6);
    }
    if (!this.done.has('no-wind') && player.speed < 0.6 && distance(player, WINDBREAK) < 3.2) {
      this.done.add('no-wind');
      this.say('', '石頭圍起來的地方，風停了。塔剛好放在兩塊石頭中間。', 6);
    }
    if (!this.done.has('wolf-walk') && this.fauna.pack.followed > WALKS_WITH_WOLVES) {
      this.done.add('wolf-walk');
      this.say('', '帶頭的那隻走在草裡，隔著一段路，跟你一樣快。走了一會兒，牠看你一眼，慢下來了。', 6);
    }
  }

  #placeDriver(hour) {
    const { wagon } = this;
    const isMending = wagon.state.isBroken && !wagon.isMended;
    Object.assign(DRIVER, { height: undefined }, isMending ? wagon.mendingSpot : wagon.driverSeat);
    const hein = this.townsfolk.people.find(({ info }) => info.id === 'hein');
    // 修好了就坐回車上，等著走
    hein.errand =
      wagon.state.isBroken && wagon.isMended
        ? { at: DRIVER, pose: 'drive' }
        : placeNow(hein.info.plan, hour).at === DRIVER
          ? { at: DRIVER, pose: isMending ? 'hammer' : 'drive' }
          : null;
  }

  // 牌子只到小腿高：用走的經過才看得完
  #read(player) {
    const sign = SIGNS.find((one, i) => !this.readSigns.has(i) && distance(player, one) < 4.6);
    if (!sign || (player.speed > READS_BELOW && !this.isRiding)) return;
    this.readSigns.add(SIGNS.indexOf(sign));
    this.say('', `「${sign.text}」`, 4);
    if (this.readSigns.size < SIGNS.length) return;
    this.done.add('signs');
    setTimeout(() => this.say('', '六塊都看完了。字很醜，每一塊下面都釘了兩根釘子，怕掉。', 5), 4200);
  }

  #ride(dt, player) {
    if (!this.isRiding) return;
    player.seat = this.wagon.seat;
    player.speed = 0;
    if (!this.wagon.state.isMoving) {
      this.#getOff(player);
      return;
    }
    this.talkIn -= dt;
    if (this.talkIn > 0 || this.talked >= RIDE_TALK.length) return;
    this.say('海因', RIDE_TALK[this.talked++], 5.5);
    this.talkIn = TALK_EVERY;
  }

  #getOff(player, hasJumped = false) {
    if (!this.isRiding) return;
    this.isRiding = false;
    player.seat = null;
    this.done.add('lift');
    if (hasJumped) return;
    const at = pointOnRoad(this.wagon.along, 0.1);
    Object.assign(player, { x: at.x, y: at.y, speed: 0 });
  }

  findOffer(player) {
    if (this.isRiding) return { text: '跳下車', act: () => this.#getOff(player) };
    const near = (spot, reach) => distance(player, spot) < reach;
    const { wagon } = this;
    const { nearest } = this.townsfolk;
    if (nearest?.met === 0) return null;
    // 外緣欄杆上那頂有兩個洞的帽子，裡面縫著「馬上」：是這匹驢的
    if (this.done.has('donkey-hat') && !this.done.has('hat-back') && near(wagon.place, 3.4)) {
      return {
        text: '把帽子還給「馬上」',
        act: () => {
          this.done.add('hat-back');
          this.say('海因', '（牠把頭低下來，耳朵從兩個洞裡伸出去。）……難怪。這兩個月牠一直走很慢，我以為牠在想事情。', 7);
        },
      };
    }
    if (wagon.state.isBroken && !wagon.isMended && near(wagon.place, 3.2)) {
      return {
        text: '幫他扶住車子',
        act: () =>
          this.doFor('brace', 4, () => {
            wagon.isMended = true;
            this.done.add('wheel');
            this.sound.at('tap', wagon.place);
            this.talk('wheel');
          }),
      };
    }
    if (wagon.state.isMoving && near(wagon.place, 3)) {
      return {
        text: '搭便車',
        act: () => {
          this.isRiding = true;
          this.talkIn = 5;
        },
      };
    }
    if (near(SPOTS.flower, 1.7) && !this.done.has('flower')) {
      return {
        text: '蹲下來看那朵花',
        act: () =>
          this.doFor('tend', 3, () => {
            this.done.add('flower');
            this.say('', '很普通的一朵。旁邊圍了一圈小石頭，有一顆是新的。', 5);
          }),
      };
    }
    if (nearest?.info.id === 'miura' && nearest.met > 0) {
      if (!this.done.has('counted'))
        return {
          text: '「算我一個」',
          act: () => {
            this.done.add('counted');
            this.say('三浦', '那就剩一個！再來一個！……（他數了數，臉色變了。）啊，我肚子有點痛。', 6);
          },
        };
      if (!this.done.has('asked'))
        return {
          text: '「剩下那一個，不是你嗎？」',
          act: () => {
            this.done.add('asked');
            this.talk('asked');
          },
        };
    }
    return null;
  }
}
