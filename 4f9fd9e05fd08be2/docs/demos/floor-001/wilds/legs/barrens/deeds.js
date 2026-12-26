// 荒野可以順手做的小事：幫甲蟲推一把、趴下來聽水、看木尺、把枴杖插進桶裡，或是反過來帶一支回去。
import { distance } from '../../lib/math.js';
import { Deeds } from '../../play/deeds.js';
import { HandStick } from '../../play/hand-stick.js';
import { SPOTS } from '../../terrain/land.js';
import { Carrier } from '../hill-trail/carrier.js';
import { GAUGE, JETTY, LISTEN, STUCK, onJetty } from './plan.js';

const REACH = 2.2;
const SITS_AT = { ...onJetty(JETTY.long - 0.4, -0.55) };

export class BarrensDeeds extends Deeds {
  constructor({ scene, fauna, ...shared }) {
    super(shared);
    this.fauna = fauna;
    this.stick = new HandStick(scene);
    this.carrier = new Carrier({ scene, townsfolk: this.townsfolk, missing: () => this.done.has('stick-back') });
    if (this.done.has('push')) fauna.beetles.free();
    this.waterIn = 1;
  }

  get hasStick() {
    return this.done.has('stick') || this.done.has('stick-home');
  }

  get pose() {
    return this.busy?.pose ?? (this.hasStick ? 'lamp' : 'stand');
  }

  onFrame(dt, player, now) {
    this.stick.update(player, this.hasStick && !this.busy);
    this.carrier.update(dt, now);
    this.waterIn -= dt;
    if (this.waterIn < 0) {
      this.waterIn = 2.6 + 2 * Math.random();
      // 站著只聽得到一點點；貼在地上才清楚
      if (distance(player, LISTEN) < (this.busy?.pose === 'sleep' ? 9 : 16)) this.sound.at('underground', LISTEN);
    }
  }

  findOffer(player, { hour }) {
    const near = (spot, reach = REACH) => distance(player, spot) < reach;
    const { nearest } = this.townsfolk;
    if (nearest?.met === 0) return null; // 旁邊有還沒說過話的人，先打招呼
    const { beetles } = this.fauna;
    if (!beetles.pushed && near(STUCK, 2.6) && hour > 6.4 && hour < 19.2) {
      return {
        text: '幫牠推一把',
        act: () =>
          this.doFor('brace', 3, () => {
            beetles.free();
            this.done.add('push');
            this.sound.at('rolling', STUCK);
            this.say('', '球翻過去了。牠停了一下，摸了摸球，又摸了摸你的鞋子，倒著走了。', 6);
          }),
      };
    }
    if (near(LISTEN, 2) && !this.done.has('under-water')) {
      return {
        text: '把耳朵貼在地上',
        act: () =>
          this.doFor('tend', 6, () => {
            this.done.add('under-water');
            this.sound.at('underground', LISTEN);
            this.say('', '水在走。很深，不急，往南邊去。你抬起頭，四周還是乾的。', 6.5);
          }),
      };
    }
    if (near(GAUGE, 2.1) && !this.done.has('gauge')) {
      return {
        text: '看木尺',
        act: () => {
          this.done.add('gauge');
          this.say('', '最下面那一格旁邊刻著一個字：「等」。離地還有一個人那麼高。', 5.5);
        },
      };
    }
    if (near(SITS_AT, 1.8) && !this.done.has('jetty-sit')) {
      return {
        text: '坐下來，腳垂出去',
        act: () =>
          this.doFor(
            'sit',
            9,
            () => {
              this.done.add('jetty-sit');
              this.say('', '風吹過來的時候，乾掉的地面一層一層地亮。有一下子，看起來真的像水。', 6.5);
            },
            SITS_AT,
          ),
      };
    }
    return this.#atBarrel(near);
  }

  #atBarrel(near) {
    if (!near(SPOTS.sticks, 2.3)) return null;
    if (this.done.has('stick'))
      return {
        text: '把枴杖插進桶裡',
        act: () => {
          this.done.delete('stick');
          this.sound.at('knock', SPOTS.sticks, { count: 1, pitch: 240 });
          this.sayBy(
            'vera',
            '走完了？……好走嗎？（她沒有等你回答，把它跟另外十一支綁在一起。）',
            '插不太下。你往旁邊靠了靠，它跟其他二十幾支靠在一起。',
            6,
          );
        },
      };
    if (this.done.has('stick-home')) return { text: '把枴杖放回去', act: () => this.done.delete('stick-home') };
    if (this.done.has('stick-back')) return null;
    return {
      text: '帶一支回霍倫卡',
      act: () => {
        this.done.add('stick-home');
        this.sound.at('knock', SPOTS.sticks, { count: 1, pitch: 260 });
        this.sayBy(
          'vera',
          '你要往回走？……沒有人這樣。（她挑了一支，握的地方磨得最亮。）這支認得路。',
          '你抽了一支出來。桶子看起來沒有什麼差別。',
          6,
        );
      },
    };
  }
}
