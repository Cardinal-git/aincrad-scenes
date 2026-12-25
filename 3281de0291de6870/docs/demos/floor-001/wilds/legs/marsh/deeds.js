// 沼堤、近路、谷口村可以順手做的小事。做不做都沒有損失，也不列成清單。
import { distance, lerp, wrapAngle } from '../../lib/math.js';
import { offsetFrom } from '../../lib/offset.js';
import { BELLS, CELLAR, SPRING, atDoorOf } from '../../places/valley-plan.js';
import { Deeds } from '../../play/deeds.js';
import { SPOTS, groundHeight } from '../../terrain/land.js';
import { alongWay, herdProgress } from './fauna.js';
import { BANKS, BUTTON, DAMP_SPOT, EARTH_HEAP, HOARD, HOP_ORDER, LEVEL, ROOFS, SPARE_SWORD, STONES, STONE_TOP, TILE } from './plan.js';
import { HERDSMAN } from './residents.js';

const REACH = 2.2;
const HOP_SECONDS = 0.55;
const HOP_REACH = 4.2;
const WAITS_FOR_COWS = 5;

export class MarshDeeds extends Deeds {
  constructor({ fauna, places, scene, carries, ...shared }) {
    super(shared);
    Object.assign(this, { fauna, places });
    this.standsOn = null; // 站在哪一塊踏石上
    this.hop = null; // 正在跳：{ from, to, t, stone }
    this.trodden = []; // 踩過的順序
    this.carries = ['earth', 'tile'].includes(carries) ? carries : null;
    places.tile.visible = !this.carries && !this.done.has('tile');
    places.button.visible = !this.hasButton && !this.done.has('button');
    places.hoardButton.visible = this.done.has('button');
    this.waited = 0;
    this.herdsmanSeen = null;
    scene.add(places.stones.group, places.spareSword);
    this.lostSword = places.lostSword;
    this.lostSword.visible = false;
    scene.add(this.lostSword);
    this.hoardSword = places.hoardSword; // 相馬的劍：在那一排東西旁邊
    this.hoardSword.visible = !this.done.has('souma-sword');
    this.ownSword = places.ownSword; // 自己的，被捲走以後也在那裡
    this.ownSword.visible = this.done.has('sword-taken') && !this.hasSword;
    scene.add(this.hoardSword, this.ownSword);
    places.spareSword.visible = !this.done.has('borrowed');
    const { kobolds } = fauna;
    kobolds.on = {
      warn: () => this.say('', '霧裡站起三個影子。兩個手上有東西，一個手上是空的。', 5),
      hook: at => {
        this.setSword(false);
        this.done.add('sword-taken'); // 沒撿就走遠，最後也是被收進那一排
        this.lostSword.position.set(at.x, Math.max(LEVEL, groundHeight(at.x, at.y)) + 0.03, -at.y);
        this.lostSword.visible = true;
        this.say('', '手上忽然輕了。劍掉在前面的水裡，牠們都沒有動，看著你。', 6);
      },
      taken: () => {
        this.lostSword.visible = false;
        this.ownSword.visible = true;
        this.say('', '手上是空的那一隻把劍抱起來，用披肩擦了擦，走進蘆葦裡。', 6);
      },
    };
  }

  get burden() {
    if (!this.carries) return null;
    return { id: this.carries, name: this.carries === 'earth' ? '那籃土' : '那片瓦' };
  }

  // 扣子放在口袋裡，走到哪都帶著
  get hasButton() {
    return this.done.has('button-held');
  }

  get pose() {
    if (this.hop) return 'hop';
    return this.busy?.pose ?? (this.carries ? 'basket' : 'stand');
  }

  onFrame(dt, player, { hour }) {
    const { fauna, places } = this;
    fauna.isArmed = this.hasSword;
    fauna.isBending = this.busy?.isBending ?? false;
    fauna.kobolds.aimAt.set(player.x, player.height + 0.85, -player.y);
    if (!this.standsOn && !this.hop) this.#findFooting(player);
    this.#jump(dt, player);
    this.#settleStones(dt, places.stones.pieces);
    this.#walkHerdsman(hour);
    this.#waitForCows(dt, player, hour);
    if (this.standsOn && !this.hop && distance(player, this.standsOn) > 1.2) this.standsOn = null;
  }

  // ---- 踏石

  #settleStones(dt, pieces) {
    STONES.forEach((stone, i) => {
      const isWrong = stone.isSinking;
      stone.sink += ((isWrong ? 1.1 : 0) - stone.sink) * Math.min(1, dt * (isWrong ? 1.5 : 0.7));
      if (isWrong && stone.sink > 1.0) stone.isSinking = false;
      pieces[i].position.y = LEVEL + STONE_TOP - stone.sink;
    });
  }

  // 站在石頭上重新整理：認出腳下是哪一塊、踩到第幾步，不然會困在上面。從哪一岸出發記在 done 裡
  #findFooting(player) {
    const stone = STONES.find(one => distance(player, one) < one.radius);
    if (!stone) return;
    this.standsOn = stone;
    // 舊的網址沒有記：看臉朝哪一頭
    const northward = Math.atan2(BANKS.north.y - BANKS.south.y, BANKS.north.x - BANKS.south.x);
    const facesSouth = Math.cos(player.heading - northward) < -0.3;
    this.fromNorth = this.done.has('hops-from-north') || (!this.done.has('hops-from-south') && facesSouth);
    const order = this.fromNorth ? [...HOP_ORDER].reverse() : HOP_ORDER;
    this.trodden = order.slice(0, order.indexOf(stone.number) + 1);
  }

  // 到目前為止踩的順序對不對。從南邊來是 HOP_ORDER，從北邊來倒過來
  get #isOnTrack() {
    const matches = order => this.trodden.every((number, i) => number === order[i]);
    return matches(this.fromNorth ? [...HOP_ORDER].reverse() : HOP_ORDER);
  }

  #hopTo(player, to, stone) {
    this.hop = {
      from: { x: player.x, y: player.y, up: player.height },
      to,
      t: 0,
      stone,
      heading: Math.atan2(to.y - player.y, to.x - player.x),
    };
  }

  #jump(dt, player) {
    const { hop } = this;
    if (!hop) return;
    hop.t = Math.min(1, hop.t + dt / HOP_SECONDS);
    const x = lerp(hop.from.x, hop.to.x, hop.t);
    const y = lerp(hop.from.y, hop.to.y, hop.t);
    const ends = hop.stone ? LEVEL + STONE_TOP - hop.stone.sink : Math.max(groundHeight(hop.to.x, hop.to.y), LEVEL - 0.1);
    const up = lerp(hop.from.up, ends, hop.t) + 0.62 * Math.sin(hop.t * Math.PI);
    player.seat = { x, y, heading: hop.heading, moves: true, height: up };
    player.speed = 0;
    if (hop.t < 1) return;
    this.hop = null;
    player.seat = null;
    Object.assign(player, { x: hop.to.x, y: hop.to.y });
    this.sound.at('step', player, hop.stone ? 'road' : 'water');
    if (hop.stone) this.#landOn(hop.stone);
    else this.#landAshore();
  }

  #landOn(stone) {
    this.standsOn = stone;
    this.trodden.push(stone.number);
    if (this.#isOnTrack) return;
    stone.isSinking = true;
    this.sound.at('splash', stone);
    this.say('', '石頭往下沉。', 2.5);
    this.doFor('stand', 0.7, () => {
      const back = this.fromNorth ? BANKS.north : BANKS.south;
      this.trodden = [];
      this.#hopTo(this.player, back, null);
      this.fellIn = true;
    });
  }

  #landAshore() {
    this.standsOn = null;
    if (this.fellIn) {
      this.fellIn = false;
      this.say('', '半身都是泥。石頭又慢慢浮上來了。', 4.5);
      return;
    }
    if (this.trodden.length === STONES.length && !this.done.has('stones')) {
      this.done.add('stones');
      this.say('', '一、三、二、五，再回四。腳踩到乾的地方，後面的石頭一塊也沒有動。', 6);
    }
    this.trodden = [];
  }

  #atStones(player) {
    if (this.hop) return null;
    if (!this.standsOn) {
      const isSouth = distance(player, BANKS.south) < 2.6;
      const isNorth = distance(player, BANKS.north) < 2.6;
      if (!isSouth && !isNorth) return null;
      const first = this.#facing(player, STONES);
      return (
        first && {
          text: `跳到${this.#nameOf(first)}的那塊石頭`,
          act: () => {
            this.fromNorth = isNorth;
            this.done.delete(isNorth ? 'hops-from-south' : 'hops-from-north');
            this.done.add(isNorth ? 'hops-from-north' : 'hops-from-south');
            this.trodden = [];
            this.#hopTo(player, first, first);
          },
        }
      );
    }
    const next = this.#facing(player, [
      ...STONES.filter(stone => stone !== this.standsOn),
      { ...BANKS.south, isBank: true },
      { ...BANKS.north, isBank: true },
    ]);
    if (!next) return null;
    if (next.isBank) return { text: '跳上岸', act: () => this.#hopTo(player, next, null) };
    return { text: `跳到${this.#nameOf(next)}的那塊`, act: () => this.#hopTo(player, next, next) };
  }

  #nameOf({ number }) {
    return `刻著${['', '一', '兩', '三', '四', '五'][number]}點`;
  }

  // 面前最近的一塊
  #facing(player, options) {
    const yaw = this.places.lookYaw();
    let best = null;
    for (const one of options) {
      const away = distance(player, one);
      if (away > HOP_REACH || away < 0.5) continue;
      const turn = Math.abs(wrapAngle(Math.atan2(one.y - player.y, one.x - player.x) - yaw));
      if (turn > 1.0) continue;
      const score = turn * 3 + away * 0.35;
      if (!best || score < best.score) best = { one, score };
    }
    return best?.one ?? null;
  }

  // ---- 牛

  #walkHerdsman(hour) {
    const walked = herdProgress(hour);
    if (walked === null) return;
    const isOut = hour < 12;
    const share = isOut ? walked * 1.25 - 0.31 : 1 - ((1 - walked) * 1.25 - 0.31);
    const at = alongWay(share);
    Object.assign(HERDSMAN, { x: at.x, y: at.y, heading: at.heading + (isOut ? 0 : Math.PI) });
  }

  #waitForCows(dt, player, hour) {
    if (this.done.has('cows-first') || herdProgress(hour) === null) return;
    const near = this.fauna.cows.beasts.filter(cow => cow.awake && distance(cow, player) < 16);
    this.waited = near.length && player.speed < 0.6 ? this.waited + dt : 0;
    if (this.waited < WAITS_FOR_COWS) return;
    this.done.add('cows-first');
    this.say('', '帶頭的那隻走過去，看了你一眼。鈴聲一個接一個，從你面前過完。', 6);
  }

  // ----

  findOffer(player, now) {
    if (this.hop) return null;
    const near = (spot, reach = REACH) => distance(player, spot) < reach;
    return (
      this.#atStones(player) ??
      this.#aboutSwords(near) ??
      this.#onDyke(near) ??
      this.#onShortcut(near) ??
      this.#atNest(near, now) ??
      this.#inValley(near, now)
    );
  }

  #aboutSwords(near) {
    const { kobolds } = this.fauna;
    if (kobolds.dropped && near(kobolds.dropped, 2)) {
      return {
        text: '彎腰撿劍',
        act: () => {
          this.doFor('tend', 2.4, () => {
            this.lostSword.visible = false;
            this.done.delete('sword-taken');
            this.setSword(true);
            kobolds.letGo();
            this.say('', '手伸到水底，摸到劍柄。旁邊的兩隻退了一步。', 5);
          });
          this.busy.isBending = true;
        },
      };
    }
    if (near(SPARE_SWORD, 2)) {
      if (!this.hasSword && !this.done.has('borrowed'))
        return {
          text: '借那把劍',
          act: () => {
            this.done.add('borrowed');
            this.places.spareSword.visible = false;
            this.setSword(true);
            this.say('', '劍柄被很多人握過。每個人都還了。', 4.5);
          },
        };
      if (this.done.has('borrowed') && this.hasSword)
        return {
          text: '把劍插回去',
          act: () => {
            this.done.delete('borrowed');
            this.done.add('returned-sword');
            this.places.spareSword.visible = true;
            this.setSword(!this.done.has('sword-taken')); // 自己的已經找回來，還完身上還有一把
            this.say('', '剛好插進原來那條縫。', 4);
          },
        };
    }
    return null;
  }

  #onDyke(near) {
    const winch = offsetFrom(SPOTS.sluice, 1.0, 2.6);
    if (near(winch, 1.7) && !this.done.has('sluice')) {
      return {
        text: '轉一圈絞盤',
        act: () =>
          this.doFor('haul', 3, () => {
            this.done.add('sluice');
            this.sound.at('creak', winch);
            this.say('', '閘門往上提了一指。底下的水聲大了一點。', 4.5);
          }),
      };
    }
    if (near(SPOTS.well, 2.4) && !this.done.has('well')) {
      return {
        text: '往井裡看',
        act: () => {
          this.done.add('well');
          this.say('', '什麼也沒有。連回聲都沒有。', 4.5);
        },
      };
    }
    if (!this.carries && near(EARTH_HEAP, 2.6) && !this.done.has('dyke')) {
      return {
        text: '裝一籃土',
        act: () =>
          this.doFor('tend', 2.2, () => {
            this.carries = 'earth';
            this.sayBy('ruben', '往前十七步，顏色最深的那裡。倒下去，踩三下。', '前面十七步，有一塊土顏色特別深。');
          }),
      };
    }
    if (this.carries === 'earth' && near(DAMP_SPOT, 2.4)) {
      return {
        text: '倒下去，踩三下',
        act: () =>
          this.doFor('hop', 1.9, () => {
            this.carries = null;
            this.done.add('dyke');
            this.sound.at('thud', DAMP_SPOT);
            this.say('', '腳底下的土軟軟的，第三下就硬了。', 4.5);
          }),
      };
    }
    if (near(SPOTS.half, 1.9) && !this.done.has('half-stone')) {
      return {
        text: '看石頭的另一面',
        act: () => {
          this.done.add('half-stone');
          this.say('', '另一面也刻著：「還有一半。」', 4.5);
        },
      };
    }
    return null;
  }

  #onShortcut(near) {
    if (!this.carries && !this.done.has('tile') && near(TILE, 1.6)) {
      return {
        text: '撿起漂過來的瓦',
        act: () => {
          this.carries = 'tile';
          this.places.tile.visible = false;
        },
      };
    }
    if (this.carries === 'tile' && near(ROOFS[0], 7.2)) {
      return {
        text: '把瓦遞上屋頂',
        act: () =>
          this.doFor('ring', 1.6, () => {
            this.carries = null;
            this.done.add('tile');
            this.talk('tile');
          }),
      };
    }
    if (!this.hasButton && !this.done.has('button') && near(BUTTON, 1.5)) {
      return {
        text: '撿起那顆扣子',
        act: () => {
          this.done.add('button-held');
          this.places.button.visible = false;
          this.say('', '一顆普通的扣子，擦得很亮。有人一路抱著東西走，掉了這一顆。', 5.5);
        },
      };
    }
    return null;
  }

  // 蘆葦窩：白天牠們在睡。把扣子放回那一排空著的地方，才拿得走別的
  #atNest(near, { hour }) {
    if (!near(HOARD, 2.1)) return null;
    if (this.hasButton) {
      return {
        text: '把扣子放回空著的那一格',
        act: () =>
          this.doFor('tend', 2, () => {
            this.done.delete('button-held');
            this.done.add('button');
            this.places.hoardButton.visible = true;
            this.say(
              '',
              hour > 8.6 && hour < 16.8 ? '草堆裡有一隻眼睛睜開，看了看那一排，又閉上了。' : '遠遠的蘆葦裡，有人停下來看。',
              5.5,
            );
          }),
      };
    }
    if (this.done.has('button')) {
      if (this.ownSword.visible)
        return {
          text: '拿回自己的劍',
          act: () => {
            this.ownSword.visible = false;
            this.done.delete('sword-taken');
            this.setSword(true);
            this.say('', '劍身照得出自己的臉。離開手以前沒有這麼亮。', 5);
          },
        };
      if (this.hoardSword.visible)
        return {
          text: '拿起那把短了兩指的劍',
          act: () => {
            this.hoardSword.visible = false;
            this.done.add('souma-sword');
            this.say('', '最便宜的那一種。擦得比新的還亮。', 5);
          },
        };
    }
    if (this.ownSword.visible || this.hoardSword.visible) {
      return {
        text: '伸手拿那一排東西',
        act: () => {
          this.fauna.kobolds.isAngry = true;
          this.sound.at('growl', HOARD);
          this.say('', '三隻同時坐起來。', 3);
          setTimeout(() => {
            this.fauna.kobolds.isAngry = false;
          }, 9000);
        },
      };
    }
    return null;
  }

  #inValley(near, { hour }) {
    const { nearest } = this.townsfolk;
    const who = nearest?.met > 0 ? nearest.info.id : null;
    if (who === 'britta' && nearest.pose === 'churn' && !this.done.has('butter')) {
      return {
        text: '換手攪一會兒',
        act: () =>
          this.doFor('churn', 6, () => {
            this.done.add('butter');
            this.sound.at('churn', atDoorOf('dairy', 1.15, 1.5));
            this.talk('butter');
          }),
      };
    }
    if (who === 'kurata' && !this.done.has('told') && (this.done.has('beside') || this.done.has('souma-sword'))) {
      return {
        text: '告訴他，相馬還坐在渡口',
        act: () => {
          this.done.add('told');
          this.talk('told');
        },
      };
    }
    if (nearest?.met === 0) return null; // 旁邊有還沒說過話的人，先打招呼
    if (near(SPRING, 3.4) && !this.done.has('spring')) {
      return {
        text: '把手放進水裡',
        act: () =>
          this.doFor('tend', 2.2, () => {
            this.done.add('spring');
            this.sound.at('plop', SPRING);
            this.say('', '冰得手一縮。底下十一個罐子，蓋子上都壓著一顆小石頭。', 5);
          }),
      };
    }
    if (near(CELLAR, 3.4) && !this.done.has('cats')) {
      return {
        text: '數一數有幾隻貓',
        act: () =>
          this.doFor('stand', 3, () => {
            this.done.add('cats');
            this.sound.at('purr', CELLAR);
            this.say('', '七隻。……剛才是六隻。', 4.5);
          }),
      };
    }
    if (near(BELLS, 2.4) && !this.done.has('bell-small') && hour > 6 && hour < 21) {
      return {
        text: '碰一下最小的那個鈴',
        act: () => {
          this.done.add('bell-small');
          this.sound.at('cowbell', BELLS);
          this.say('', '牛欄那邊有一隻抬起頭，走了兩步，發現不是真的，又停下來。', 5.5);
        },
      };
    }
    return null;
  }
}
