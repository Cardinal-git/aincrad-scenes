// 外城西半可以順手做的小事：喝湯、把鹽罐放回桌上、教皮普唱、跳格子、口袋、背帶、砌石頭、移橡實。
import * as THREE from '../../../../../../vendor/three/build/three.module.js';
import { distance } from '../../lib/math.js';
import { Deeds } from '../../play/deeds.js';
import { floorHeight } from '../../places/floors.js';
import { SPOTS, groundHeight, pointOnRoad } from '../../terrain/land.js';
import { Cart } from './cart.js';
import { atDoorOf, onRidge } from './plan.js';
import { WALL_GAP } from './map.js';

const REACH = 2.2;
const BAND_HEARD_WITHIN = 62;
const BAND_HOURS = [8, 20];
const LISTEN_SECONDS = 5;

// 長椅朝西，看得到落日和缺了一段的牆
const benchSeat = () => {
  const { x, y, tx, ty } = SPOTS.bench;
  return { x, y, heading: Math.atan2(tx, -ty) };
};

function simpleMesh(geometry, color) {
  const mesh = new THREE.Mesh(geometry, new THREE.MeshStandardMaterial({ color, roughness: 0.85 }));
  mesh.visible = false;
  mesh.castShadow = true;
  return mesh;
}
function createSaltJar() {
  const profile = [[0.01, 0], [0.055, 0.004], [0.07, 0.06], [0.05, 0.115], [0.055, 0.13], [0.045, 0.13], [0.01, 0.10]];
  return simpleMesh(new THREE.LatheGeometry(profile.map(([r, h]) => new THREE.Vector2(r, h)), 14), '#7f95a0');
}

export class OuterTownDeeds extends Deeds {
  constructor({ scene, fauna, places, carries, ...shared }) {
    super(shared);
    const { quality } = shared;
    this.fauna = fauna;
    this.cart = new Cart({ scene, quality, materials: places.materials });
    this.cart.bridge = places.bridge;
    this.talked = 0; // 約斯特講到第幾句
    this.hasAcorns = carries === 'acorns';
    this.bandSeconds = 0;
    this.underWheat = 0;
    this.jar = createSaltJar();
    this.ownStone = simpleMesh(new THREE.BoxGeometry(0.9, 0.42, 0.62), '#ded8ca');
    this.heap = simpleMesh(new THREE.SphereGeometry(0.62, 14, 7, 0, 7, 0, 1.4).scale(1, 0.42, 1), '#8a6235');
    scene.add(this.jar, this.ownStone, this.heap);
    this.#restore();
  }

  // 從別段路回來：做過的事，東西還在
  #restore() {
    if (this.done.has('salt')) this.#putJarOnTable();
    if (this.done.has('stone')) this.#showOwnStone();
    if (this.done.has('acorns')) this.#pourAcorns();
  }

  get burden() {
    return this.hasAcorns ? { id: 'acorns', name: '籃子' } : null;
  }

  // 小罐子放得進口袋，走到哪都帶著
  get hasSalt() {
    return this.done.has('salt-held');
  }

  get pose() {
    if (this.cart.isRiding) return 'sit';
    return this.busy?.pose ?? (this.hasAcorns ? 'basket' : 'stand');
  }

  onFrame(dt, player, { hour }) {
    this.#ride(dt, player);
    const canHearBand = hour > BAND_HOURS[0] && hour < BAND_HOURS[1] && distance(player, SPOTS.postern) < BAND_HEARD_WITHIN;
    this.bandSeconds += canHearBand ? dt : 0;
    if (this.bandSeconds > LISTEN_SECONDS) this.done.add('band');
    const roof = onRidge('goat-roof', 3.55);
    this.underWheat = distance(player, roof) < 13 && player.speed < 1 ? this.underWheat + dt : 0;
    if (this.underWheat > 1.6 && !this.done.has('wheat')) {
      this.done.add('wheat');
      this.say('', '屋脊上站著一隻羊，正低頭看你。', 4);
    }
  }

  get #jost() {
    return this.townsfolk.people.find(({ info }) => info.id === 'jost');
  }

  // 坐在車上：人跟著車走，一路聽約斯特講
  #ride(dt, player) {
    const { cart } = this;
    cart.update(dt, player);
    if (!cart.isRiding) {
      // 車回到便門外，他又開始綁貨；還停在半路就坐在車上等
      this.#jost.errand = cart.along < 40 ? null : { at: cart.driverSeat, pose: 'drive' };
      return;
    }
    player.seat = { ...cart.seat, moves: true };
    this.#jost.errand = { at: cart.driverSeat, pose: 'drive' };
    player.speed = 0;
    const next = Cart.talkAt[this.talked];
    if (next && cart.along > next[0]) {
      this.talked++;
      this.say('約斯特', next[1], 5.5);
    }
    if (cart.hasArrived && cart.speed < 0.6) this.#getOff(player);
  }

  #getOff(player) {
    const { cart } = this;
    const { x, y, tx, ty } = pointOnRoad(cart.along, cart.right + 1.7);
    cart.leave();
    Object.assign(player, { seat: null, x, y, heading: Math.atan2(ty, tx), speed: 0 });
    this.done.add('cart-ride');
    if (cart.hasArrived) this.say('約斯特', '到了！梯子那段下次講。', 5);
  }

  findOffer(player, now) {
    if (this.cart.isRiding) return { text: '下車', act: () => this.#getOff(player) };
    if (this.cart.along < 40 && now.hour > 7 && now.hour < 19 && distance(player, this.cart.place) < 2.6) {
      return { text: '坐車到西北門', act: () => {
        this.talked = 0;
        this.cart.board();
        this.say('約斯特', '坐穩了！想下車喊一聲。', 4);
      } };
    }
    const near = (spot, reach = REACH) => distance(player, spot) < reach;
    return this.#atSoupShop(near) ?? this.#atCrates(near) ?? this.#atWell(near)
      ?? this.#atWorkshops(near) ?? this.#onGreen(near) ?? this.#atField(near, now) ?? this.#atWall(near);
  }

  #atSoupShop(near) {
    const seat = atDoorOf('soup', 2.35, 1.0);
    if (!near(seat, 1.7)) return null;
    if (this.hasSalt) return { text: '放在那圈印子上', act: () => {
      this.done.delete('salt-held');
      this.done.add('salt');
      this.#putJarOnTable();
      this.say('', '柏木伸手拿過去，灑了一點，遞給旁邊的人。旁邊的人又往下遞。', 6);
    } };
    if (!this.done.has('soup')) return { text: '喝一碗湯', act: () => this.doFor('eat', 5.5, () => {
      this.done.add('soup');
      this.say('', '熱的。少了一味，說不上來是什麼。', 5);
    }, atDoorOf('soup', 1.98, 1.75, true)) };
    return null;
  }

  #putJarOnTable() {
    const at = atDoorOf('soup', 1.35, 0.55);
    this.jar.position.set(at.x, floorHeight(at.x, at.y) + 0.785, -at.y);
    this.jar.visible = true;
  }

  #atCrates(near) {
    const { crates } = SPOTS;
    if (!near(crates, 3.4)) return null;
    if (this.done.has('soup') && !this.hasSalt && !this.done.has('salt')) {
      return { text: '看看空箱子裡的小罐子', act: () => {
        this.done.add('salt-held');
        this.sayBy('pip', '鹽罐啊，沒人要的。箱子底下滾出來的，你拿去。', '一個小鹽罐，從箱子底下滾出來的。沒有人來找過。');
      } };
    }
    const pip = this.townsfolk.nearest;
    if (pip?.info.id === 'pip' && this.done.has('band') && !this.done.has('tune')) {
      return { text: '告訴他第四個音要高上去', act: () => this.doFor('stand', 2.4, () => {
        this.done.add('tune');
        this.sound.tune(crates, { pitch: 392, beat: 0.6, wave: 'sine', volume: 0.12 });
        this.say('皮普', '啦、啦啦，啦——喔！是這樣高上去的啊。', 5);
      }) };
    }
    return null;
  }

  #atWell(near) {
    if (!near(SPOTS.hopscotch, 2.4) || this.done.has('hop')) return null;
    return { text: '跳一次', act: () => this.doFor('hop', 4.3, () => {
      this.done.add('hop');
      this.sayBy('lulu', '踩線了！不過最後一格有輕輕的，算你過。', '跳完了。最後一格要輕輕的。');
    }) };
  }

  #atWorkshops(near) {
    if (near(atDoorOf('leather', 2.2, 2.0), 1.5) && !this.done.has('strap')) {
      return { text: '看最邊上那一條', act: () => {
        this.done.add('strap');
        this.say('', '比別條都舊，油卻上得最勤。扣子背面刻著兩個字，磨得快看不見了。', 6);
      } };
    }
    const mizuno = this.townsfolk.nearest;
    if (mizuno?.info.id === 'mizuno' && mizuno.met > 0 && !this.done.has('pocket')) {
      return { text: '讓她縫那條線頭', act: () => this.doFor('stand', 3.4, () => {
        this.done.add('pocket');
        this.say('', '線頭不見了。右邊多了一個口袋，是空的。', 5);
      }) };
    }
    return null;
  }

  #onGreen(near) {
    if (!near(SPOTS.bench, 1.8)) return null;
    return { text: '坐一下', act: () => this.doFor('sit', 600, () => {}, benchSeat()) };
  }

  // 橡實在橡樹下；野豬是為了它來的。移到牆的缺口，牠們就不必走進田裡
  #atField(near) {
    if (this.done.has('acorns')) return null;
    if (!this.hasAcorns && near(SPOTS.oak, 4.5)) {
      return { text: '把橡實掃進籃子', act: () => this.doFor('tend', 3.6, () => {
        this.hasAcorns = true;
        this.say('', '沉甸甸的一籃。樹根被磨得發亮，是很多年的事了。', 5);
      }) };
    }
    if (this.hasAcorns && near(SPOTS.gap, 9)) {
      return { text: '倒在缺口這裡', act: () => this.doFor('lay', 1.6, () => {
        this.hasAcorns = false;
        this.done.add('acorns');
        this.#pourAcorns();
        this.say('', '橡實滾了一地。天黑以後就知道了。', 5);
      }) };
    }
    return null;
  }

  #pourAcorns() {
    const { gap } = SPOTS;
    this.heap.position.set(gap.x, groundHeight(gap.x, gap.y) - 0.04, -gap.y);
    this.heap.visible = true;
    this.fauna.acornsMoved = true;
  }

  #atWall(near) {
    const { mason } = SPOTS;
    const pile = { x: mason.x + 2.2 * mason.ty - 3 * mason.tx, y: mason.y - 2.2 * mason.tx - 3 * mason.ty };
    if (this.done.has('stone') || !near(pile, 3.2)) return null;
    return { text: '挑一塊石頭砌上去', act: () => this.doFor('lay', 4, () => {
      this.done.add('stone');
      this.#showOwnStone();
      this.sound.at('thud', mason);
      this.sayBy('walle', '嗯。今天的放好了。', '石頭放穩了。明天早上，他會看見多了一塊。', 4);
    }) };
  }

  #showOwnStone() {
    const [near, far] = WALL_GAP;
    const length = Math.hypot(far.x - near.x, far.y - near.y);
    const at = { x: near.x + ((far.x - near.x) / length) * 21.4, y: near.y + ((far.y - near.y) / length) * 21.4 };
    this.ownStone.position.set(at.x, groundHeight(at.x, at.y) + 0.98, -at.y);
    this.ownStone.rotation.y = 0.78;
    this.ownStone.visible = true;
  }
}
