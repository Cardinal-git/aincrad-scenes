// 森丘可以順手做的小事：拿一支枴杖、聽牆說話、在石桌上換一樣東西、照著偵察兵比一次、替下一個人劈柴、在本子上留一句。
import { distance } from '../../lib/math.js';
import { Deeds } from '../../play/deeds.js';
import { HandStick } from '../../play/hand-stick.js';
import { SPOTS } from '../../terrain/land.js';
import { Carrier } from './carrier.js';
import { CHOPPING, HALL, LISTENS_AT, NOTEBOOK, TABLE, WALL } from './plan.js';

const REACH = 2.2;
const LEARNS_IN = 5; // 站著看偵察兵講話，看幾秒看得懂
const WHISPER_WITHIN = 46;
const NOTES = [
  '「柴是乾的。謝謝劈的人。」',
  '「從這裡到谷口村，我一個人都沒有遇到。很好。」',
  '「昨天晚上有誰敲門，敲三下就走了。早上門口有一顆很圓的石頭。」',
  '「上面那位：那是地精。牠覺得你欠牠，或是牠欠你。」',
  '「我的枴杖忘在這裡。不用還，借給需要的人。」',
];

export class HillDeeds extends Deeds {
  constructor({ scene, places, fauna, ...shared }) {
    super(shared);
    Object.assign(this, { places, fauna });
    this.stick = new HandStick(scene);
    this.carrier = new Carrier({ scene, townsfolk: this.townsfolk, missing: () => this.done.has('stick-back') });
    this.whisperIn = 1;
    this.readNote = 0;
    this.#hideTaken();
    fauna.goblins.onTrade = () => this.#traded();
    // 重新整理以後，牠們也記得
    const { done } = this;
    fauna.goblins.gift = done.has('gave-stone') && !done.has('traded');
    fauna.goblins.owed = done.has('boot') && !done.has('traded');
    fauna.scouts.trusts = done.has('signs-back');
  }

  // 往上走的人拿的；從谷口村往回帶的也算手上有一支
  get hasStick() {
    return this.done.has('stick') || this.done.has('stick-home');
  }

  get pose() {
    return this.busy?.pose ?? (this.hasStick ? 'lamp' : 'stand');
  }

  onFrame(dt, player, now) {
    this.stick.update(player, this.hasStick && !this.busy);
    this.carrier.update(dt, now);
    const { scouts } = this.fauna;
    if (scouts.watched > LEARNS_IN && !this.done.has('signs-seen')) {
      this.done.add('signs-seen');
      this.say('', '左手，右手，兩手一起。這邊比完，那邊的也比一次。', 5.5);
    }
    this.whisperIn -= dt;
    if (this.whisperIn < 0) {
      this.whisperIn = 1.6 + 3.2 * Math.random();
      if (distance(player, WALL) < WHISPER_WITHIN) this.sound.at('whisper', WALL);
    }
  }

  #hideTaken() {
    const { things } = this.places;
    for (const mesh of things.boot) mesh.userData.isTaken = this.done.has('boot') || this.done.has('boot-home');
  }

  #traded() {
    this.say('', '一隻手從石桌後面伸上來，把石頭拿走，舉起來從洞裡看了看你。桌上那隻靴子，往你這邊推了一點。', 7);
    this.done.add('traded');
    this.fauna.goblins.owed = false;
  }

  findOffer(player, { hour }) {
    const near = (spot, reach = REACH) => distance(player, spot) < reach;
    const { nearest } = this.townsfolk;
    if (nearest?.met === 0) return null; // 旁邊有還沒說過話的人，先打招呼
    return this.#atBarrel(near) ?? this.#atWall(near, player) ?? this.#atTable(near) ?? this.#nearScouts() ?? this.#atHut(near, hour);
  }

  #atBarrel(near) {
    if (!near(SPOTS.sticks, 2)) return null;
    if (this.done.has('stick-home'))
      return {
        text: '把枴杖插回桶裡',
        act: () => {
          this.done.delete('stick-home');
          this.done.add('stick-back');
          this.sound.at('knock', SPOTS.sticks, { count: 1, pitch: 240 });
          this.sayBy('vera', '（她看著桶子，數了一次，又數了一次。）四支。', '桶裡有四支了。你走了四公里半，把它帶回來。', 6);
        },
      };
    if (this.done.has('stick')) return { text: '把枴杖放回去', act: () => this.done.delete('stick') };
    return {
      text: '拿一支枴杖',
      act: () => {
        this.done.add('stick');
        this.sound.at('knock', SPOTS.sticks, { count: 1, pitch: 260 });
        this.say('', '握的地方已經被很多人磨圓了。', 4);
      },
    };
  }

  #atWall(near, player) {
    if (near(LISTENS_AT, 2.2) && !this.done.has('listened')) {
      return {
        text: '坐下來聽',
        act: () =>
          this.doFor(
            'sit',
            8,
            () => {
              this.done.add('listened');
              this.say('', '有一句很長的，中間換了兩次氣。最後兩個字，好像是「過來」，也可能是「回來」。', 6.5);
            },
            LISTENS_AT,
          ),
      };
    }
    if (!near(WALL, 9) || distance(player, LISTENS_AT) < 2.2 || this.done.has('hole-stone')) return null;
    return {
      text: '撿一顆有洞的石頭',
      act: () => {
        this.done.add('hole-stone');
        this.say('', '從牆上掉下來的，中間一個圓圓的洞。拿起來看，什麼東西放進洞裡都變得像一幅畫。', 6);
      },
    };
  }

  #atTable(near) {
    if (!near(TABLE, 2.7)) return near(HALL, 3) && !this.done.has('mosaic') ? this.#readMosaic() : null;
    const { goblins } = this.fauna;
    const hasStone = this.done.has('hole-stone') && !this.done.has('gave-stone');
    if (hasStone)
      return {
        text: '把有洞的石頭放上去',
        act: () => {
          this.done.add('gave-stone');
          goblins.gift = true;
          this.sound.at('thud', TABLE);
          this.say('', '矮牆後面的嘀咕停了。往後退幾步吧，牠們在等。', 5);
        },
      };
    if (goblins.gift || this.done.has('boot') || this.done.has('boot-home')) return null;
    const isFair = this.done.has('traded');
    return {
      text: isFair ? '拿那隻靴子' : '拿走那隻靴子',
      act: () => {
        this.done.add('boot');
        this.#hideTaken();
        if (!isFair) goblins.owed = true;
        this.sound.at('chitter', goblins.all[0]);
        this.say(
          '',
          isFair
            ? '左腳的，鞋底黏著乾掉的泥。霍倫卡敲鐘的那個人，有一次只穿著一隻靴子走回來。'
            : '你拿了，桌上空了一塊。後面有很輕的腳步聲，跟你隔著十步。',
          6.5,
        );
      },
    };
  }

  #readMosaic() {
    return {
      text: '看地上的圖',
      act: () => {
        this.done.add('mosaic');
        this.say('', '圓圓的一整層。上面是塔，下面是城。中間偏北，有一塊藍的。你在想那是哪裡。', 6.5);
      },
    };
  }

  #nearScouts() {
    const { scouts } = this.fauna;
    if (!scouts.isAsking || !this.done.has('signs-seen')) return null;
    return {
      text: '照著比一次',
      act: () =>
        this.doFor('signs', 5.2, () => {
          scouts.answer();
          this.done.add('signs-back');
          this.sound.at('tap', scouts.all[0]);
          this.say('', '牠看了你一會兒，坐下了。遠的那隻也坐下。你不知道自己剛剛說了什麼，不過看起來是一句好話。', 7);
        }),
    };
  }

  #atHut(near, hour) {
    if (near(CHOPPING, 1.9) && !this.done.has('kindling')) {
      return {
        text: '替下一個人劈一根柴',
        act: () =>
          this.doFor('hammer', 4.4, () => {
            this.done.add('kindling');
            this.sound.at('knock', CHOPPING, { count: 1, pitch: 130 });
            this.say('', '有點歪。你把它放在最上面，這樣下一個人第一根就會拿到。', 5.5);
          }),
      };
    }
    if (!near(NOTEBOOK, 1.7)) return null;
    if (this.readNote >= NOTES.length && !this.done.has('note')) {
      return {
        text: '在本子上寫一句',
        act: () =>
          this.doFor('lay', 3, () => {
            this.done.add('note');
            this.say(
              '',
              hour > 19 ? '筆是短的，要捏著寫。寫完你把本子合上，放回去。' : '你寫了一句。前面那麼多行，沒有一個人寫名字。',
              5.5,
            );
          }),
      };
    }
    return {
      text: '翻留言本',
      act: () => {
        this.say('', NOTES[this.readNote % NOTES.length], 5.5);
        this.readNote++;
      },
    };
  }
}
