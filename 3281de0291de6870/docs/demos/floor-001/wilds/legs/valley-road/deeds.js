// 谷道和托爾巴納可以順手做的小事：對岩壁喊話、放風箏、綁第七袋麵粉、舉手發問、把第四個位子還給人、騎一匹不聽話的驢。
import * as THREE from '../../../../../../vendor/three/build/three.module.js';
import { distance } from '../../lib/math.js';
import { BARE_MILL, FOUNTAIN, GREAT_MILL, LAMP_RACK, SPRINGS, TABLE, THEATRE, atDoorOf, seatAt } from '../../places/tolbana-plan.js';
import { Deeds } from '../../play/deeds.js';
import { HandLamp } from '../../play/hand-lamp.js';
import { IS_AFTER } from '../../play/era.js';
import { SPOTS, STOP_AT, groundHeight } from '../../terrain/land.js';
import { Donkey } from './donkey.js';
import { FIRST_MILL, HITCH, RIM, SEATS } from './plan.js';
import { Kite, roofOf } from './places.js';
import { FOURTH_SEAT } from './residents.js';

const REACH = 2.2;
const KITE_HOURS = [7, 18];
const MEETING = [17.2, 19.6];
// 喊出去的，和一秒多以後回來的。最後一句，就是鎮上那句話的由來
const SHOUTS = [
  ['有人嗎', '「有……人……」'],
  ['我要去托爾巴納', '「我……要……巴……拿……」'],
  ['城裡沒麵包嗎', '「城裡……沒……麵包……」'],
];
const ECHO_AFTER = 1.7;

export class ValleyDeeds extends Deeds {
  constructor({ scene, fauna, places, ...shared }) {
    super(shared);
    Object.assign(this, { fauna, places });
    this.kite = new Kite(scene, { x: BARE_MILL.x, y: BARE_MILL.y, height: roofOf(BARE_MILL) });
    // 頭目倒下以後，天上有兩只：低的、飛得比較差的那一只是米羅的
    if (IS_AFTER)
      this.second = new Kite(
        scene,
        { x: BARE_MILL.x + 7, y: BARE_MILL.y - 5, height: groundHeight(BARE_MILL.x + 7, BARE_MILL.y - 5) + 1.3 },
        { color: '#d9a531', size: 1.3, reach: 0.55, wild: 1.7 },
      );
    this.donkey = new Donkey({ scene, quality: shared.quality });
    this.lamp = new HandLamp(scene);
    this.isRiding = false;
    this.pulls = 0; // 玩家正拉著風箏線
    this.shouts = 0;
    this.stillAtPass = 0;
    this.hand = new THREE.Vector3();
  }

  get pose() {
    if (this.isRiding) return 'sit';
    return this.busy?.pose ?? (this.done.has('tower-lamp') ? 'lamp' : 'stand');
  }

  get lampAt() {
    return this.lamp.at;
  }

  // 認得這個人了沒有
  knows(id) {
    return this.townsfolk.known.has(id);
  }

  onFrame(dt, player, { hour, hasJumped }) {
    this.lamp.update(player, this.done.has('tower-lamp') && !this.isRiding && !this.busy);
    const isPulling = this.busy?.isKite ?? false;
    this.pulls += ((isPulling ? 1 : 0) - this.pulls) * Math.min(1, dt * 3);
    this.kite.update(dt, {
      isOut: hour > KITE_HOURS[0] && hour < KITE_HOURS[1],
      pull: this.pulls,
      hand: isPulling ? player.figure.handAt(this.hand) : null,
    });
    this.second?.update(dt, { isOut: hour > KITE_HOURS[0] + 1 && hour < KITE_HOURS[1], pull: 0, hand: null });
    if (hasJumped) this.#getOff(player, true);
    this.#ride(dt, player);
    this.#lookUp(dt, player);
    this.#seatTheFourth(hour);
  }

  // 站在谷口最窄的地方不動，會有小石子滾下來
  #lookUp(dt, player) {
    if (this.done.has('look-up')) return;
    const isStill = player.speed < 0.6 && Math.abs(player.along - STOP_AT.pass) < 26 && player.offRoad < 12;
    this.stillAtPass = isStill ? this.stillAtPass + dt : 0;
    if (this.stillAtPass < 2.5) return;
    this.done.add('look-up');
    this.sound.at('tap', player);
    this.say('', '幾顆小石子滾下來。抬頭看，崖上一隻羊低著頭，也在看你。', 6);
  }

  // 說開了以後，仁科傍晚就坐到桌子那邊去
  #seatTheFourth(hour) {
    const nishina = this.townsfolk.people.find(({ info }) => info.id === 'nishina');
    const sits = this.done.has('fourth') && (hour > MEETING[1] - 0.4 || (hour > 11.9 && hour < 13.5)) && hour < 22;
    nishina.errand = sits ? { at: FOURTH_SEAT, pose: 'eat' } : null;
  }

  // ---- 驢子

  #ride(dt, player) {
    const { donkey } = this;
    const says = donkey.update(dt, player);
    if (!this.isRiding) {
      if (donkey.isOut && distance(donkey, player) > 90) donkey.goHome(); // 牠自己會回去
      return;
    }
    player.seat = donkey.seat;
    player.speed = 0;
    if (says) {
      this.say('', says, 5.5);
      if (says.includes('岩壁')) for (const after of [0.2, 1.9, 3.4]) this.later(after, () => this.sound.at('bray', donkey));
    }
    if (!donkey.hasArrived || donkey.speed > 0.4) return;
    this.#getOff(player);
    this.done.add('donkey-ride');
    this.say('', '牠停在村口，不走了。這一次，剛好停對地方。', 5.5);
  }

  #getOff(player, hasJumped = false) {
    if (!this.isRiding) return;
    this.isRiding = false;
    player.seat = null;
    if (hasJumped) {
      this.donkey.goHome();
      return;
    }
    const { x, y, heading } = this.donkey;
    Object.assign(player, { x: x + 1.1 * Math.sin(heading), y: y - 1.1 * Math.cos(heading), speed: 0 });
    this.sound.at('step', player, 'road');
  }

  // ----

  findOffer(player, now) {
    if (this.isRiding) return { text: '下來用走的', act: () => this.#getOff(player) };
    const near = (spot, reach = REACH) => distance(player, spot) < reach;
    return this.#inValley(near) ?? this.#aboutLamp(near) ?? this.#inTown(near, now) ?? this.#atFarm(near, now);
  }

  #inValley(near) {
    if (near(SPOTS.scratch, 3) && !this.done.has('scratch')) {
      return {
        text: '摸一下那幾道抓痕',
        act: () =>
          this.doFor('sniff', 1.8, () => {
            this.done.add('scratch');
            this.say('', '比手掌寬。最深的那一道，塞得進半條手臂。邊緣已經長了青苔。', 5.5);
          }),
      };
    }
    if (near(SPOTS.echo, 3.2) && this.shouts < SHOUTS.length) {
      const [shout, reply] = SHOUTS[this.shouts];
      return {
        text: `對著岩壁喊：${shout}`,
        act: () => {
          this.shouts++;
          this.sound.at('shout', this.player, { syllables: shout.length });
          this.doFor('greet', ECHO_AFTER + 0.4, () => {});
          this.later(ECHO_AFTER, () => {
            this.sound.at(
              'shout',
              { x: SPOTS.echo.x + SPOTS.echo.ty * 30, y: SPOTS.echo.y - SPOTS.echo.tx * 30 },
              { syllables: shout.length, isEcho: true },
            );
            this.say('', reply, 4.5);
          });
          if (this.shouts < SHOUTS.length) return;
          this.done.add('echo');
          this.later(ECHO_AFTER + 4.6, () => this.say('', '……有一個字，風沒有帶回來。', 4.5));
        },
      };
    }
    if (near(FIRST_MILL, FIRST_MILL.base + 2) && !this.done.has('sail-tied')) {
      return {
        text: '把鬆掉的帆布綁緊',
        act: () =>
          this.doFor('tie', 3.2, () => {
            this.done.add('sail-tied');
            this.sound.at('creak', FIRST_MILL);
            this.say('', '布不再啪啪響了。葉片轉過去，順了一點。', 4.5);
          }),
      };
    }
    return null;
  }

  // 北門的提燈：進塔的人拿一盞，回來掛回去
  #aboutLamp(near) {
    if (!near(LAMP_RACK, 2.6) || !this.knows('ada')) return null;
    if (this.done.has('tower-lamp')) {
      return {
        text: '把燈掛回去',
        act: () => {
          this.done.delete('tower-lamp');
          this.done.add('lamp-returned');
          this.sound.at('tap', LAMP_RACK);
          this.sayBy('ada', '（她把燈掛回去，往左撥了一點，對齊。）好。七個。', '燈掛回去，輕輕晃了兩下。空著的鉤子，又是七個。');
        },
      };
    }
    return {
      text: '借一盞燈',
      act: () => {
        this.done.add('tower-lamp');
        this.done.delete('lamp-returned');
        this.sayBy('ada', '第二十四個鉤子。記好，是最右邊下面那個。', '最右邊下面那個鉤子，現在空了。');
      },
    };
  }

  #inTown(near, { hour }) {
    const { nearest } = this.townsfolk;
    const who = nearest?.met > 0 ? nearest.info.id : null;
    // ---- 第四個位子
    if (who === 'nishina' && this.knows('kuga') && !this.done.has('fourth')) {
      return {
        text: '告訴他，桌上每次都點四碗',
        act: () => {
          this.done.add('fourth');
          this.talk('fourth');
        },
      };
    }
    if (nearest?.met === 0) return null; // 旁邊有還沒說過話的人，先打招呼
    if (near(TABLE, 2.4) && !this.done.has('fourth-seat') && !this.done.has('fourth')) {
      return {
        text: '在空著的位子坐下',
        act: () =>
          this.doFor(
            'sit',
            6,
            () => {
              this.done.add('fourth-seat');
              this.sayBy(
                'kuga',
                '……那個有人。（停了一下。）不過他還沒到。你先坐，幫我們把它坐熱。',
                '桌上有四個碗的印子。第四個比較淺。',
                6,
              );
            },
            FOURTH_SEAT,
          ),
      };
    }
    // ---- 會場
    if (hour > MEETING[0] && hour < MEETING[1] && near(THEATRE, 13) && !this.done.has('hand')) {
      const seat = seatAt(2, 0.62);
      return {
        text: '坐下來，舉手',
        act: () => {
          this.sayBy('itakura', '……以上。那麼，有沒有問題？', '「有沒有問題？」沒有人說話。', 3.4);
          this.doFor(
            'greet',
            4.2,
            () => {
              this.done.add('hand');
              this.say('你', '大家吃過了嗎？', 3);
              this.later(3.2, () =>
                this.sayBy('itakura', '……（他翻了四頁，沒有找到。）散會。先去吃飯。', '石階上一個接一個站起來。有人笑了。', 6),
              );
            },
            { x: seat.x, y: seat.y, heading: seat.heading },
          );
        },
      };
    }
    // ---- 麵包店
    if (near(atDoorOf('bakery', 1.4, 2.8), 1.9) && this.knows('rosalin') && !this.done.has('seventh-sack')) {
      return {
        text: '幫她把第七袋綁起來',
        act: () =>
          this.doFor('tie', 3.4, () => {
            this.done.add('seventh-sack');
            this.townsfolk.known.add('rosalin_seventh-sack');
            this.sayBy('rosalin', '你綁的結比我的牢。那邊拆的人要罵你了。', '紅繩子綁好了。比旁邊那六個結都牢。');
          }),
      };
    }
    if (who === 'rosalin' && this.done.has('seventh-sack') && !this.done.has('city-bread')) {
      return {
        text: '告訴她，城裡有麵包',
        act: () => {
          this.done.add('city-bread');
          this.talk('city-bread');
        },
      };
    }
    if (near(atDoorOf('bakery', 1.3, -1.6), 1.9) && !this.done.has('bread-held') && !this.done.has('bread')) {
      return {
        text: '買一個黑麵包（一柯爾）',
        act: () => {
          this.done.add('bread-held');
          this.sound.at('tap', this.player);
          this.sayBy('rosalin', '泉水不用錢。哪一口都一樣甜。', '你把一柯爾放在架子上，拿了一個。', 4.5);
        },
      };
    }
    if (this.done.has('bread-held') && (SPRINGS.some(spring => near(spring, 2.1)) || near(FOUNTAIN, FOUNTAIN.radius + 1.2))) {
      return {
        text: '麵包沾一點水，坐下來吃',
        act: () =>
          this.doFor('eat', 6, () => {
            this.done.delete('bread-held');
            this.done.add('bread');
            this.say('', '硬的地方變軟了，嚼起來有一點點甜。吃完之前，沒有想起別的事。', 6);
          }),
      };
    }
    // ---- 噴水池
    if (near(FOUNTAIN, FOUNTAIN.radius + 1.3) && !this.done.has('rim')) {
      return {
        text: '站到池緣上',
        act: () =>
          this.doFor(
            'stand',
            6,
            () => {
              this.done.add('rim');
              this.say('', '看得到每一個人的頭頂。也有好幾個人看著你，等你說話。你下來了。', 5.5);
            },
            RIM,
          ),
      };
    }
    // ---- 風車
    if (near(GREAT_MILL, GREAT_MILL.base + 1.6) && !this.done.has('tremble')) {
      return {
        text: '把手放在牆上',
        act: () =>
          this.doFor('sniff', 2.6, () => {
            this.done.add('tremble');
            this.sound.at('rumble', GREAT_MILL);
            this.say('', '整座磨坊在抖。抖得很勻，像一個很大的東西醒著，沒有要睡。', 5.5);
          }),
      };
    }
    if (who === 'hedwig' && nearest.pose === 'ring' && !this.done.has('kite')) {
      return {
        text: '接過線',
        act: () => {
          this.doFor('ring', 7, () => {
            this.done.add('kite');
            this.talk('kite');
          });
          this.busy.isKite = true;
          this.say('', '線在手裡一直往外跑。那一頭有東西很想走。', 4.5);
        },
      };
    }
    return null;
  }

  #atFarm(near, { hour }) {
    if (!near(HITCH, 2.6) || this.donkey.isOut || hour < 5.5 || hour > 20 || !this.knows('milo')) return null;
    return {
      text: '騎上去，回谷口村',
      act: () => {
        this.isRiding = true;
        this.donkey.isOut = true;
        this.sayBy('milo', '不要拉繩子喔！', '牠看了你一眼，自己走了起來。', 4);
      },
    };
  }
}
