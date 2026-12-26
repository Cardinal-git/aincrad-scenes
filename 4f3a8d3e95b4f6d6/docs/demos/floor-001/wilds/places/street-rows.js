// 沿著路蓋一整排房子：哪裡放一間、多大、什麼樣子。只有數字，不引用 three.js。
// 起點之鎮的外城兩段路都用這個，見 legs/outer-town/plan.js、legs/river-road/plan.js。
import { hash } from '../lib/math.js';
import { nearestOnRoad, pointOnRoad } from '../terrain/land.js';
import { footingOf } from './floors.js';
import { dressHouse } from './house-styles.js';

export const TALL = { width: 6.6, depth: 7.4, wall: 5.6, rise: 2.8, storeys: 2 };
export const LOW = { width: 6.4, depth: 7.0, wall: 3.0, rise: 2.7 };

// 門朝路；setback：房子正面離路中央幾公尺，side：1 右邊、-1 左邊
function facingRoad(along, side, setback, depth) {
  const p = pointOnRoad(along, side * (setback + depth / 2));
  const turn = side > 0 ? Math.atan2(-p.ty, -p.tx) : Math.atan2(p.ty, p.tx);
  return { x: p.x, y: p.y, turn };
}

export class StreetBuilder {
  houses = [];
  built = 0; // 蓋到第幾間：相鄰的兩間不會一樣

  // first：補空位的房子從幾號開始編，前面留給有名字的；isClear(房子)：這裡能不能蓋
  constructor({ place, first, isClear = () => true }) {
    Object.assign(this, { place, next: first, isClear });
  }

  #isFree(one) {
    return (
      this.houses.every(other => Math.hypot(one.x - other.x, one.y - other.y) > (one.width + other.width) / 2 + 0.2) &&
      nearestOnRoad(one.x, one.y).distance > one.depth / 2 + 3.5 &&
      this.isClear(one)
    );
  }

  add(kind, along, side, setback, i, extra = {}, own = {}) {
    const width = kind.width * (0.94 + 0.14 * hash(i, 132));
    const depth = kind.depth * (0.95 + 0.12 * hash(i, 133));
    const plain = {
      name: '',
      ...kind,
      width,
      depth,
      ...facingRoad(along, side, setback, depth),
      along,
      seed: i,
      sill: 0.24 * (hash(i, 143) - 0.4), // 窗高高低低
      ...extra,
    };
    if (!plain.name && !this.#isFree(plain)) return null;
    const house = dressHouse(this.place, plain, this.built++, own);
    this.houses.push(house);
    return house;
  }

  // 有名字的房子：先放好，別間再補進空位。own 是這一戶自己的蓋法
  addNamed(named) {
    named.forEach(({ name, along, side, setback, own, ...kind }, i) => this.add(kind, along, side, setback, i, { name }, own));
  }

  // 一整排的街屋：從 from 到 to；tall 兩層樓的有幾成；gap 房子之間空多少
  addRow({ from, to, setback, tall, gap, sides = [-1, 1] }) {
    for (const side of sides) {
      for (let along = from; along < to;) {
        const i = this.next++;
        const kind = hash(i, 136) < tall ? TALL : LOW;
        const yard = hash(i, 137) < 0.22 ? 2.6 : 0; // 有的退進去，門口圍一個小院子
        const house = this.add(kind, along + kind.width / 2, side, setback + yard + 0.9 * hash(i, 138), i, { yard });
        along += house ? house.width + gap[0] + (gap[1] - gap[0]) * hash(i, 139) : 1.6;
      }
    }
  }

  // 後面那一排只從屋頂縫裡看得到，做得簡單
  addBackRow({ from, to, setback, every, sides = [-1, 1] }) {
    for (const side of sides) {
      for (let along = from; along < to; along += every) {
        const i = this.next++;
        this.add(hash(i, 136) < 0.6 ? TALL : LOW, along + 6 * hash(i, 140), side, setback + 9 * hash(i, 141), i, { isPlain: true });
      }
    }
  }
}

export function doorsOf(houses) {
  const houseNamed = name => houses.find(house => house.name === name);
  return {
    houseNamed,

    // 某間房子門前 out 公尺、往旁邊 side 公尺的地方，臉朝外；facesIn 臉朝屋子
    atDoorOf(name, out = 1.4, side = 0, facesIn = false) {
      const { x, y, turn, depth } = houseNamed(name);
      const pz = depth / 2 + out;
      return {
        x: x + side * Math.cos(turn) + pz * Math.sin(turn),
        y: y + side * Math.sin(turn) - pz * Math.cos(turn),
        turn,
        heading: Math.atan2(-Math.cos(turn), Math.sin(turn)) + (facesIn ? Math.PI : 0),
      };
    },

    // 屋脊上，從中間往門口 forward 公尺的地方
    onRidge(name, forward) {
      const house = houseNamed(name);
      const { x, y, turn, wall, rise } = house;
      return {
        x: x + forward * Math.sin(turn),
        y: y - forward * Math.cos(turn),
        height: footingOf(house).high + 0.12 + 0.2 + wall + rise + 0.19,
        heading: Math.atan2(-Math.cos(turn), Math.sin(turn)),
      };
    },
  };
}
