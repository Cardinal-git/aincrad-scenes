// 塔前可以順手做的小事：站著讓巡邏的過去、鋪一塊石頭、看那張地圖、在老樹下躺一下、踢緊門擋、往塔裡照一下。
import { distance } from '../../lib/math.js';
import { offsetFrom } from '../../lib/offset.js';
import { Deeds } from '../../play/deeds.js';
import { HandLamp } from '../../play/hand-lamp.js';
import { SPOTS } from '../../terrain/land.js';
import { CLAPPER_TREES, DOOR, MAP_SHEET, WEDGE } from './plan.js';

const REACH = 2.2;
const LETS_PASS = 4; // 站著讓牠們走過去，幾秒算數
const DOORSTEP = { x: DOOR.x, y: DOOR.y - 3.4 };

export class TowerDeeds extends Deeds {
  constructor({ scene, fauna, ...shared }) {
    super(shared);
    this.fauna = fauna;
    this.lamp = new HandLamp(scene);
  }

  get hasLamp() {
    return this.done.has('tower-lamp');
  }

  // 提著艾妲的燈
  get pose() {
    return this.busy?.pose ?? (this.hasLamp ? 'lamp' : 'stand');
  }

  get lampAt() {
    return this.lamp.at;
  }

  onFrame(dt, player) {
    this.lamp.update(player, this.hasLamp);
    if (this.done.has('peek')) this.#sayGoodbye(); // 照過了、話還沒說就重新整理：再說一次
    if (this.done.has('patrol') || !this.fauna.patrols.some(({ passedBy }) => passedBy > LETS_PASS)) return;
    this.done.add('patrol');
    this.say('', '三隻從你旁邊走過去。最後面那隻轉頭看了你一眼，跟上前面的。', 6);
  }

  // 走到盡頭的人：說清楚這裡就是最後，接下來可以做什麼。只說一次
  #sayGoodbye(after = 5) {
    if (this.done.has('road-end') || this.isLeaving) return;
    this.isLeaving = true;
    this.later(after, () => {
      this.done.add('road-end'); // 真的說出口了才算
      this.say('', '能走的路到這裡為止，從便門算起十五公里。左上角可以告訴我們哪裡怪。往回走也行，晚上的鎮不一樣。', 9);
    });
  }

  findOffer(player, { hour }) {
    const near = (spot, reach = REACH) => distance(player, spot) < reach;
    const { nearest } = this.townsfolk;
    if (nearest?.met === 0) return null; // 旁邊有還沒說過話的人，先打招呼
    if (near(CLAPPER_TREES[1], 2.6) && !this.done.has('clapper')) {
      return {
        text: '輕輕碰一下木片',
        act: () => {
          this.done.add('clapper');
          this.sound.at('clappers', CLAPPER_TREES[1]);
          this.say('', '一片碰一片，一路響到另外一棵樹。過了一會兒，林子深處有東西停下腳步，又走了。', 6);
        },
      };
    }
    if (near(offsetFrom(SPOTS.mender, -0.4, 1.6), 2.6) && !this.done.has('paving')) {
      return {
        text: '鋪一塊石頭',
        act: () =>
          this.doFor('lay', 3.6, () => {
            this.done.add('paving');
            this.sound.at('thud', SPOTS.mender);
            this.say('', '踩一踩，沒有晃。以後走過去的人不會知道。', 5);
          }),
      };
    }
    if (near(offsetFrom(MAP_SHEET, -1.4, 0), 2.6) && !this.done.has('map')) {
      return {
        text: '看那張地圖',
        act: () => {
          this.done.add('map');
          this.say('', '十三座樓梯，四種顏色的墨水。最底下有一行小字：「門在南邊。這個大家都同意。」', 6.5);
        },
      };
    }
    if (near(SPOTS.moss, 3.6) && !this.done.has('moss-nap')) {
      return {
        text: '在軟的草上躺一下',
        act: () =>
          this.doFor(
            'sleep',
            7,
            () => {
              this.done.add('moss-nap');
              this.say('', '醒過來的時候，影子沒有動多少。身上蓋著幾片很小的花瓣。', 5.5);
            },
            { ...offsetFrom(SPOTS.moss, 0.6, 2.4), heading: 1.2, lift: -0.1 },
          ),
      };
    }
    if (near(WEDGE, 2.2) && !this.done.has('wedge')) {
      return {
        text: '把門擋踢緊一點',
        act: () =>
          this.doFor('scrape', 1.6, () => {
            this.done.add('wedge');
            this.sound.at('thud', WEDGE);
            this.say('', '一塊普通的木頭，店裡用的那種。上面寫著「歡迎光臨」。', 5.5);
          }),
      };
    }
    if (near(DOORSTEP, 3.4) && !this.done.has('peek')) {
      if (!this.hasLamp)
        return {
          text: '往門裡看',
          act: () => {
            this.say('', '什麼也看不見。鎮上北門那邊，有燈可以借。', 4.5);
            this.#sayGoodbye();
          },
        };
      return {
        text: '提燈往裡面照',
        act: () =>
          this.doFor('lamp', 3, () => {
            this.sound.at('knock', { x: 0, y: DOOR.y + 40 }, { count: 2, pitch: 90 });
            this.say('', '光走了十幾步就沒有了。地上有很多鞋印，往裡面的，和往外面的。你數了一下，差七個。', 7);
            this.#sayGoodbye(7.5);
            this.done.add('peek');
          }),
      };
    }
    if (near(DOORSTEP, 3.4) && this.done.has('peek') && hour > 0) {
      return {
        text: '走進去',
        act: () => this.say('', '裡面的路還沒有好。今天，先把燈拿回去還吧。', 5.5),
      };
    }
    return null;
  }
}
