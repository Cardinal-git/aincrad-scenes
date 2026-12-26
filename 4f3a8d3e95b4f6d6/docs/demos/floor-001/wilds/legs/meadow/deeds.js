// 西北草原上可以順手做的小事：放石子、扶欄杆、掛燈、刷靴子、看野豬。
// 每件事：在哪、什麼時候做得到、按下去發生什麼。做過的記在 townsfolk.deeds，居民之後會提起。
import * as THREE from '../../../../../../vendor/three/build/three.module.js';
import { distance } from '../../lib/math.js';
import { createLamp } from '../../play/hand-lamp.js';
import { BELL_STAGE, bloomShare } from '../../play/season.js';
import { Deeds } from '../../play/deeds.js';
import { BOWLS, BUCKET, CROOKED_TREE, FLAT_STONE, LAMP_STUMP, LAMP_TREE } from './lived-in.js';
import { CoalCart } from './coal-cart.js';
import { Counter } from './counter.js';
import { DeepOne } from './deep-one.js';
import { Hatch, KNOCKS_AT } from './hatch.js';
import { HerdWords } from './herd-words.js';
import { CART, HATCH, RUDI } from './loop-table.js';
import { placeNow } from '../../people/townsfolk.js';
import { PLOT } from './field-fence.js';
import { SIGN_LINE, STAGES } from './still-bell.js';
import { ROAD_LENGTH, SPOTS, STOP_AT, groundHeight, pointOnRoad } from '../../terrain/land.js';

const REACH = 2.4;
const LAMP_DAY = 'lamp-on-';
const LAMP_HOURS = [15.5, 21];

// 碗裡的石子：左邊總有幾顆別人的，加上玩家自己的一顆
function createPebbles(scene) {
  const geometry = new THREE.IcosahedronGeometry(0.026, 1).scale(1, 0.72, 1.2);
  const place = (bowl, i, color) => {
    const pebble = new THREE.Mesh(geometry, new THREE.MeshStandardMaterial({ color, roughness: 0.9 }));
    pebble.position.set(
      bowl.x + Math.cos(i * 2.3) * 0.06,
      groundHeight(bowl.x, bowl.y) + BOWLS.height + 0.01 * (i % 3),
      -bowl.y + Math.sin(i * 2.3) * 0.06,
    );
    pebble.rotation.y = i;
    scene.add(pebble);
    return pebble;
  };
  for (let i = 0; i < 5; i++) place(BOWLS.left, i, ['#8b8880', '#6f6c66', '#a39c8e', '#77716a', '#938a7c'][i]);
  const own = place(BOWLS.left, 7, '#c9bfa8');
  own.visible = false;
  return own;
}

export class MeadowDeeds extends Deeds {
  // jumpTo(change, 暗幾秒)：畫面暗下去、換地方、再亮起來；isFighting()：正在打；seesGoods(id)：玩家給他看過他要看的東西了；learned：做到過什麼；solids：擋路的圓
  constructor({ scene, places, fauna, carries, jumpTo, isFighting, seesGoods, learned, solids, ...shared }) {
    super(shared);
    Object.assign(this, { fauna, jumpTo, isFighting, seesGoods, learned });
    this.cart = new CoalCart({ scene, quality: shared.quality, materials: places.materials });
    solids.push(...this.cart.solids);
    this.counter = new Counter({ scene, sound: shared.sound });
    this.hatch = new Hatch({ scene, materials: places.materials });
    this.blossom = places.blossom;
    scene.add(this.blossom.group);
    this.lamp = createLamp();
    this.lamp.visible = false;
    scene.add(this.lamp);
    this.pebble = createPebbles(scene);
    this.places = places;
    this.#raiseRail(this.done.has('rail'));
    this.isCarryingLamp = carries === 'lamp';
    this.herdWords = new HerdWords({ fauna, done: this.done, say: this.say, isFighting });
    if (this.done.has('pebble-out')) this.pebble.visible = true; // 從別段路回來，自己放的那一顆還在
    if (this.done.has('pebble-back')) this.#movePebble();
    if (BELL_STAGE)
      this.deep = new DeepOne({ ...fauna.shared, stage: BELL_STAGE, materials: places.materials, say: shared.say, townsfolk: shared.townsfolk });
  }

  get burden() {
    return this.isCarryingLamp ? { id: 'lamp', name: '燈' } : null;
  }

  // 哪一天掛上去的，記成 lamp-on-0；沒掛過就是 null
  get #lampDeed() {
    return [...this.done].find(deed => deed.startsWith(LAMP_DAY)) ?? null;
  }

  get lampHungOn() {
    return this.#lampDeed && Number(this.#lampDeed.slice(LAMP_DAY.length));
  }

  get pose() {
    if (this.cart.isRiding) return 'sit';
    return this.busy?.pose ?? (this.isCarryingLamp ? 'lamp' : 'stand');
  }

  get lampAt() {
    return this.lamp.visible ? this.lamp.position : null;
  }

  onFrame(dt, player, { hour, day, night, season }) {
    const rolf = this.#person('rolf');
    this.#ride(dt, player);
    this.hatch.update(dt, player, rolf, !placeNow(rolf.info.plan, hour).at);
    this.counter.update(dt, player, rolf, this.learned.isKnown ? this.seesGoods('rolf') : null, this.wields);
    this.#openBlossom(dt, player, { hour, night, season });
    if (player.along > ROAD_LENGTH - 60) this.done.add('horunka');
    this.herdWords.update(dt, player);
    this.#placeLamp(player, hour, day);
    this.deep?.update(dt, player, { hour, done: this.done });
  }

  // 歪樹一年開一次花。開的那一夜走近了，旁白只說一句
  #openBlossom(dt, player, { hour, night, season }) {
    const share = season?.isBloomDay && distance(player, CROOKED_TREE) < 700 ? bloomShare(hour) : 0;
    this.blossom.update(dt, share, night);
    this.isBlooming = share > 0.5;
    if (!this.isBlooming || this.done.has('night-bloom') || distance(player, CROOKED_TREE) > 11) return;
    this.done.add('night-bloom');
    this.say('', '它開花了。', 6);
  }

  // 樹旁邊那塊平平的石頭，平常沒有人知道是做什麼的
  #offerFlatStone(isNear) {
    if (!this.isBlooming || !isNear(FLAT_STONE, 2.3) || this.done.has('bloom-sat')) return null;
    return {
      text: '坐在平石頭上',
      act: () =>
        this.doFor(
          'sit',
          12,
          () => {
            this.done.add('bloom-sat');
            this.say('', '原來這塊石頭是給人坐的。抬頭剛好看得到整棵樹。', 7);
          },
          {
            ...FLAT_STONE,
            heading: Math.atan2(CROOKED_TREE.y - FLAT_STONE.y, CROOKED_TREE.x - FLAT_STONE.x),
            sits: { height: groundHeight(FLAT_STONE.x, FLAT_STONE.y) + 0.29 },
          },
        ),
    };
  }

  #person(id) {
    return this.townsfolk.people.find(({ info }) => info.id === id);
  }

  // 炭車隨時都在。走近他先開口，沒坐就走開也說一句
  #ride(dt, player) {
    const { cart } = this;
    cart.update(dt, player);
    this.#person('rudi').errand = { at: cart.driverSeat, pose: 'drive' };
    this.#rememberWalk(player);
    if (this.isDark && (this.trotIn -= dt) < 0) {
      this.trotIn = 0.62;
      this.sound.at('trot', player);
    }
    if (cart.isRiding) {
      player.seat = cart.seat;
      player.speed = 0;
      if (!this.isDark && (player.wantsToMove || player.isDown)) this.#getOff(player);
      return;
    }
    const away = cart.isWaiting ? distance(cart.place, player) : Infinity;
    if (away < CART.hails && !this.hailed) {
      this.hailed = true;
      this.say('魯迪', RUDI.hail, 4);
    } else if (this.hailed && !this.answered && away > CART.gone) {
      this.answered = true;
      this.say('魯迪', RUDI.leaves, 4);
    }
  }

  // 自己走完過里程石到霍倫卡這一段的人（哪個方向都算），他記得
  #rememberWalk(player) {
    const end = Math.abs(player.along - STOP_AT.milestone) < 20 ? 'milestone' : player.along > ROAD_LENGTH - 60 ? 'horunka' : null;
    if (Math.abs(player.along - STOP_AT.wolf) < 40) this.passedWolf = true;
    if (!end) return;
    if (this.passedWolf && this.walkedFrom && this.walkedFrom !== end) this.learned.add('road');
    Object.assign(this, { walkedFrom: end, passedWolf: false });
  }

  async #board(player) {
    const { cart, learned } = this;
    const line = this.now.night > 0.5 ? RUDI.atNight : learned.has('road') && !learned.has('cart') ? RUDI.walkedIt : RUDI.board;
    this.say('魯迪', line, 4);
    Object.assign(this, { isDark: true, answered: true, hailed: true, trotIn: 1.4 });
    cart.isRiding = true;
    await this.jumpTo(() => {
      cart.comeToVillage();
      Object.assign(player, { x: cart.place.x, y: cart.place.y, heading: cart.seat.heading, seat: cart.seat });
    }, CART.dark);
    this.isDark = false;
    cart.rollIn();
    this.say('魯迪', this.#arrivalLine(), 5);
  }

  #arrivalLine() {
    const { learned } = this;
    const been = ['cart', 'cart-2'].findIndex(code => !learned.has(code));
    if (been < 0) return RUDI.later[(this.rides = (this.rides ?? Math.floor(Math.random() * 3)) + 1) % RUDI.later.length];
    learned.add(['cart', 'cart-2'][been]);
    return RUDI.arrivals[been];
  }

  #getOff(player) {
    const { x, y } = pointOnRoad(this.cart.along, 0);
    Object.assign(player, { seat: null, x, y });
    this.cart.isRiding = false;
  }

  #offerRide(isNear) {
    const { cart } = this;
    if (cart.isRiding) return this.isDark ? null : { text: '下車', act: () => this.#getOff(this.player) };
    if (!cart.isWaiting || !isNear(cart.place, CART.reach) || this.isFighting()) return null;
    return { text: '坐後面', act: () => this.#board(this.player) };
  }

  // 羅夫不在門口的時候：敲護窗板
  #offerKnock(player) {
    if (!this.hatch.canKnock(player)) return null;
    return {
      text: '敲護窗板',
      act: () => {
        this.sound.at('knock', KNOCKS_AT);
        this.doFor('knock', 1.3, () => {
          this.hatch.open(this.#person('rolf'));
          this.sound.at('creak', KNOCKS_AT);
          this.say('羅夫', HATCH.says, 3);
        });
      },
    };
  }

  findOffer(player, { hour, day }) {
    const isNear = (spot, reach = REACH) => distance(player, spot) < reach;
    if (this.cart.isRiding) return this.#offerRide(isNear);
    const first = this.#offerRide(isNear) ?? this.#offerKnock(player);
    if (first) return first;
    if (this.isCarryingLamp && isNear(LAMP_TREE, 3.2)) return { text: '掛上去', act: () => this.#hangLamp(day) };
    if (!this.isCarryingLamp && this.#isLampReady(hour, day) && isNear(LAMP_STUMP)) {
      return { text: '拿燈', act: () => this.#takeLamp() };
    }
    const bell = this.#offerBell(isNear);
    if (bell) return bell;
    const stone = this.#offerFlatStone(isNear);
    if (stone) return stone;
    const boot = this.#offerBoot();
    if (boot) return boot;
    if (isNear(BUCKET) && !this.done.has('boots')) {
      return { text: '刷靴子', act: () => this.doFor('scrape', 3, () => this.done.add('boots')) };
    }
    return this.#offerPebble(isNear) ?? this.#offerRail() ?? this.#offerCord();
  }

  // 〈鐘不能敲〉第四段：慢慢敲三下。敲太快牠聽得準，就不會把頭伸出來，要等它安靜了重來
  #offerBell(isNear) {
    const { deep } = this;
    if (BELL_STAGE !== STAGES.answer || !isNear(SPOTS.horunka, 3.4) || !deep.canRing) return null;
    return { text: ['敲一下', '再敲一下', '最後一下'][deep.strokes], act: () => this.doFor('ring', 1.6, () => deep.ring(this.done)) };
  }

  // 森丘石桌上那隻左腳的靴子，是葛蕾特的
  #offerBoot() {
    const { nearest } = this.townsfolk;
    if (nearest?.info.id !== 'gret' || !this.done.has('boot') || this.done.has('boot-home')) return null;
    return {
      text: '把左腳的靴子還她',
      act: () => {
        this.done.add('boot-home');
        nearest.met = Math.max(1, nearest.met);
        this.say('葛蕾特', '（她把腳上那隻脫下來，兩隻左腳擺在一起。）……等一下。那我這兩年，穿的是誰的？', 7);
      },
    };
  }

  // 扶過的欄杆就一直立著，也擋得住人
  #raiseRail(isRaised) {
    this.places.raiseRail(isRaised);
    if (isRaised && !this.places.walls.includes(PLOT.mendedWall)) this.places.walls.push(PLOT.mendedWall);
  }

  // 大槻在扶欄杆：幫他扶住
  #offerRail() {
    const { nearest } = this.townsfolk;
    if (nearest?.info.helpsWith !== 'rail' || nearest.pose !== 'brace' || this.done.has('rail')) return null;
    return {
      text: '幫忙扶住',
      act: () =>
        this.doFor('brace', 3.2, () => {
          this.done.add('rail');
          this.#raiseRail(true);
          this.sound?.at('thud', nearest);
          nearest.met = Math.max(1, nearest.met);
          this.talk('rail');
        }),
    };
  }

  // 瑪爾特把每一種結都打在一條繩子上：帶去美黛給她妹妹
  #offerCord() {
    const { nearest } = this.townsfolk;
    if (nearest?.info.id !== 'marthe' || nearest.met < 2 || this.done.has('cord-taken')) return null;
    return {
      text: '接下那條打滿結的繩子',
      act: () => {
        this.done.add('cord-taken');
        this.say('瑪爾特', '往東，過了河就是美黛。給洛特。……不用說是我給的，她看結就知道。', 6);
      },
    };
  }

  // 出城放一顆、摸到里程石、回來自己移
  #offerPebble(isNear) {
    const { done } = this;
    if (isNear(BOWLS.left, 1.7) && !done.has('pebble-out')) {
      return {
        text: '放一顆石子',
        act: () => {
          done.add('pebble-out');
          this.pebble.visible = true;
        },
      };
    }
    if (isNear(BOWLS.left, 1.9) && done.has('milestone') && done.has('pebble-out') && !done.has('pebble-back')) {
      return {
        text: '移到右邊的碗',
        act: () => {
          done.add('pebble-back');
          this.#movePebble();
          this.sayBy('emil', '石頭頂上，是什麼樣子？', '右邊的碗，一天比一天滿。');
        },
      };
    }
    if (isNear(SPOTS.milestone, 2.6) && !done.has('milestone')) {
      return {
        text: '摸一下頂端',
        act: () => {
          done.add('milestone');
          this.say('', '又滑又亮，中間凹下去一點。很多人摸過。', 5);
        },
      };
    }
    return null;
  }

  #movePebble() {
    const { right } = BOWLS;
    this.pebble.position.set(right.x, groundHeight(right.x, right.y) + BOWLS.height, -right.y);
  }

  #isLampReady(hour, day) {
    return hour > LAMP_HOURS[0] && hour < LAMP_HOURS[1] && this.lampHungOn !== day;
  }

  #takeLamp() {
    this.isCarryingLamp = true;
    this.sayBy('udo', '岔林，有刀痕的那棵。天黑前。', '燈座上刻了一行小字：「岔林，有刀痕的那棵。」');
  }

  #hangLamp(day) {
    this.isCarryingLamp = false;
    this.done.delete(this.#lampDeed);
    this.done.add(`${LAMP_DAY}${day}`);
    this.done.add('lamp');
    this.sound.at('step', LAMP_TREE, 'wood');
    this.say('', '樹枝上有一截磨得發亮的鐵鉤。燈掛上去，剛剛好。', 4.5);
  }

  #placeLamp(player, hour, day) {
    const { position } = this.lamp;
    if (this.isCarryingLamp) {
      this.lamp.visible = true;
      player.figure.handAt(position);
      position.y -= 0.36;
    } else if (this.lampHungOn === day) {
      this.lamp.visible = true;
      position.set(LAMP_TREE.x + 0.35, groundHeight(LAMP_TREE.x, LAMP_TREE.y) + 2.0, -LAMP_TREE.y + 0.2);
    } else if (this.#isLampReady(hour, day)) {
      this.lamp.visible = true;
      position.set(LAMP_STUMP.x, groundHeight(LAMP_STUMP.x, LAMP_STUMP.y) + 0.46, -LAMP_STUMP.y);
    } else {
      this.lamp.visible = false;
    }
  }
}

// 門外那塊牌子，每天的一句：看昨晚和今天的天氣、動物在哪
export function signLine({ isRaining, hour, day }) {
  if (SIGN_LINE[BELL_STAGE]) return SIGN_LINE[BELL_STAGE];
  if (isRaining) return '蟲丘的土今天是濕的。繞遠一點。';
  if (hour < 7.6) return '橋頭早上有一群。等一等。';
  const lines = [
    '落單的那頭在路中間。牠不咬人。',
    '狼傍晚才下來。白天只有一隻在看。',
    '蜂樹那邊，先聽再走。',
    '靜草坡什麼都沒有。真的。',
  ];
  return lines[day % lines.length];
}
